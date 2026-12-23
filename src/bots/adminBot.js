import { Telegraf, Markup } from 'telegraf';
import {
  fmtMoney,
  formatOrderCard,
  notifyClientOrderStatus,
  orderStatusKeyboard
} from '../services/notifications.js';

export function createAdminBot({ config, repo, getClientBot }) {
  const bot = new Telegraf(config.adminBotToken);
  // Admin conversational state: Map<adminId, { type, refId, field }>
  const adminState = new Map();

  // Strictly lock Admin Bot to ADMIN_USER_IDS only
  bot.use(async (ctx, next) => {
    const userId = ctx.from?.id;
    if (!config.isAdmin(userId)) {
      if (ctx.callbackQuery) {
        return ctx.answerCbQuery('⛔ Ruxsat yo‘q. Faqat adminlar uchun!', { show_alert: true });
      }
      return ctx.reply('⛔ Ushbu bot faqat NamunAgro adminlari uchun yopiq.');
    }
    return next();
  });

  const adminMenu = () => {
    const rows = [
      ['📦 Buyurtmalar', '👨‍🌾 Agronom savollari'],
      ['🚜 Narx va Garov', '📝 Ijara shartlari'],
      ['📊 Statistika']
    ];
    if (config.hasPublicAppUrl) {
      rows.push([Markup.button.webApp('🛠 Admin Panel (Web)', `${config.appUrl}/admin`)]);
    }
    return Markup.keyboard(rows).resize();
  };

  bot.start(async (ctx) => {
    const urlNote = config.hasPublicAppUrl
      ? `🌐 WebApp: ${config.appUrl}/admin`
      : '⚠️ Public HTTPS APP_URL hali sozlanmagan (localhost ishlatilmaydi).';
    await ctx.reply(
      `🛠 *NamunAgro Admin Bot*\n\nXush kelibsiz, ${ctx.from.first_name || 'Admin'}!\n${urlNote}`,
      { parse_mode: 'Markdown', ...adminMenu() }
    );
  });

  bot.command('cancel', async (ctx) => {
    adminState.delete(ctx.from.id);
    await ctx.reply('Bekor qilindi.', adminMenu());
  });

  // Orders list
  bot.hears('📦 Buyurtmalar', async (ctx) => {
    const orders = repo.listOrders({ limit: 8 });
    if (!orders.length) return ctx.reply('Hozircha buyurtmalar yo‘q.', adminMenu());
    for (const o of orders) {
      await ctx.reply(formatOrderCard(o), {
        parse_mode: 'Markdown',
        ...orderStatusKeyboard(o.id)
      });
    }
  });

  // Inline order status change -> notifies customer automatically
  bot.action(/^ord:([^:]+):(.+)$/, async (ctx) => {
    const orderId = ctx.match[1];
    const newStatus = ctx.match[2];
    const updated = repo.updateOrderStatus(orderId, newStatus);
    if (!updated) return ctx.answerCbQuery('Buyurtma topilmadi', { show_alert: true });
    await ctx.answerCbQuery(`Holat: ${newStatus}`);
    await notifyClientOrderStatus({ clientBot: getClientBot(), repo, order: updated });
    try {
      await ctx.editMessageText(formatOrderCard(updated), {
        parse_mode: 'Markdown',
        ...orderStatusKeyboard(updated.id)
      });
    } catch {
      // Ignore if message unchanged
    }
  });

  // Agronomist consultations
  bot.hears('👨‍🌾 Agronom savollari', async (ctx) => {
    const items = repo.listConsultations(10);
    if (!items.length) return ctx.reply('Hozircha savollar yo‘q.', adminMenu());
    for (const c of items) {
      const statusBadge = c.status === 'Javob berildi' ? '✅' : '🟡';
      await ctx.reply(
        `${statusBadge} *#${c.id}* — ${c.customerName} (${c.phone || '—'})\n${c.text}` +
          (c.adminReply ? `\n\n_Javob:_ ${c.adminReply}` : ''),
        {
          parse_mode: 'Markdown',
          ...Markup.inlineKeyboard([
            [Markup.button.callback('✍️ Javob yozish', `agro_reply:${c.id}`)]
          ])
        }
      );
    }
  });

  bot.action(/^agro_reply:(.+)$/, async (ctx) => {
    const refId = ctx.match[1];
    await ctx.answerCbQuery();
    adminState.set(ctx.from.id, { type: 'agro_reply', refId });
    await ctx.reply(
      `✍️ *#${refId}* savoliga javobingizni yozing (bekor qilish: /cancel):`,
      { parse_mode: 'Markdown' }
    );
  });

  // Equipment daily price & deposit editor + all product prices
  bot.hears('🚜 Narx va Garov', async (ctx) => {
    const items = repo.listProducts({ includeInactive: true });
    if (!items.length) return ctx.reply('Mahsulotlar topilmadi.', adminMenu());
    const buttons = items.map((p) => [
      Markup.button.callback(
        `${p.mode === 'rent' ? '🚜' : '🌿'} ${p.name} — ${fmtMoney(p.price)}${p.mode === 'rent' ? ` | Garov: ${fmtMoney(p.deposit)}` : ''}`,
        `eq_edit:${p.id}`
      )
    ]);
    await ctx.reply('Tahrirlash uchun mahsulot yoki texnikani tanlang:', Markup.inlineKeyboard(buttons));
  });

  bot.action(/^eq_edit:(.+)$/, async (ctx) => {
    const id = ctx.match[1];
    const item = repo.getProduct(id);
    if (!item) return ctx.answerCbQuery('Topilmadi', { show_alert: true });
    await ctx.answerCbQuery();
    adminState.set(ctx.from.id, { type: 'eq_pricing', refId: id, mode: item.mode });
    const prompt =
      item.mode === 'rent'
        ? `🚜 *${item.name}*\nHozirgi narx: ${fmtMoney(item.price)}/kun\nHozirgi garov: ${fmtMoney(item.deposit)}\n\n` +
          `Yangi *kunlik narx* va *garov*ni vergul yoki bo‘sh joy bilan yuboring.\nMasalan: \`200000 1200000\`\nBekor qilish: /cancel`
        : `🌿 *${item.name}*\nHozirgi narx: ${fmtMoney(item.price)}/${item.unit}\n\n` +
          `Yangi *narx*ni yuboring.\nMasalan: \`450000\`\nBekor qilish: /cancel`;
    await ctx.reply(prompt, { parse_mode: 'Markdown' });
  });

  // Rental terms UZ/RU editor
  bot.hears('📝 Ijara shartlari', async (ctx) => {
    const terms = repo.getRentalTerms();
    const kb = Markup.inlineKeyboard([
      [
        Markup.button.callback('✏️ UZ tahrirlash', 'terms_edit:uz'),
        Markup.button.callback('✏️ RU tahrirlash', 'terms_edit:ru')
      ]
    ]);
    const body = `*O‘zbekcha:*\n${terms.uz}\n\n---\n\n*Русский:*\n${terms.ru}`;
    try {
      await ctx.reply(body, { parse_mode: 'Markdown', ...kb });
    } catch {
      await ctx.reply(body.replace(/\*/g, ''), kb);
    }
  });

  bot.action(/^terms_edit:(uz|ru)$/, async (ctx) => {
    const lang = ctx.match[1];
    await ctx.answerCbQuery();
    adminState.set(ctx.from.id, { type: 'terms_edit', field: lang });
    await ctx.reply(
      `📝 *${lang.toUpperCase()}* tilidagi yangi ijara shartlari matnini yuboring (bekor qilish: /cancel):`,
      { parse_mode: 'Markdown' }
    );
  });

  // Stats
  bot.hears('📊 Statistika', async (ctx) => {
    const s = repo.getStats();
    await ctx.reply(
      `📊 *NamunAgro statistika*\n\n` +
        `📦 Buyurtmalar: *${s.totalOrders}* (yangi: ${s.newOrders})\n` +
        `🌿 Sotuv tushumi: *${fmtMoney(s.saleRevenue)}*\n` +
        `🚜 Ijara tushumi: *${fmtMoney(s.rentalRevenue)}*\n` +
        `🔒 Garovlar (faol): *${fmtMoney(s.depositTotal)}*\n` +
        `🎁 Berilgan 2% chegirma: *${fmtMoney(s.discountGiven)}*\n` +
        `👥 Mijozlar: *${s.totalUsers}*\n` +
        `🛒 Mahsulotlar: *${s.totalProducts}*\n` +
        `👨‍🌾 Kutilayotgan savollar: *${s.pendingConsultations}*`,
      { parse_mode: 'Markdown', ...adminMenu() }
    );
  });

  // Handle direct text replies (stateful OR Telegram Reply to forwarded consultation)
  bot.on('text', async (ctx) => {
    const text = ctx.message.text.trim();
    const state = adminState.get(ctx.from.id);

    // Stateful flow
    if (state?.type === 'agro_reply') {
      const updated = repo.replyConsultation(state.refId, text, ctx.from.id);
      adminState.delete(ctx.from.id);
      if (updated?.telegramUserId && getClientBot()) {
        await getClientBot()
          .telegram.sendMessage(
            updated.telegramUserId,
            `👨‍🌾 *Agronom javobi (#${updated.id}):*\n\n${text}`,
            { parse_mode: 'Markdown' }
          )
          .catch(() => {});
      }
      return ctx.reply(`✅ Javob mijozga yuborildi (#${state.refId}).`, adminMenu());
    }

    if (state?.type === 'eq_pricing') {
      const nums = text.replace(/[^\d\s,]/g, '').split(/[\s,]+/).filter(Boolean).map(Number);
      if (state.mode === 'rent') {
        if (nums.length < 2 || nums.some((n) => Number.isNaN(n))) {
          return ctx.reply('Iltimos, ikkita raqam yuboring (narx va garov). Masalan: `200000 1200000`', { parse_mode: 'Markdown' });
        }
        const updated = repo.updateProduct(state.refId, { price: nums[0], deposit: nums[1] });
        adminState.delete(ctx.from.id);
        return ctx.reply(
          `✅ Yangilandi: *${updated.name}*\nKunlik narx: ${fmtMoney(updated.price)}\nGarov: ${fmtMoney(updated.deposit)}`,
          { parse_mode: 'Markdown', ...adminMenu() }
        );
      } else {
        if (!nums.length || Number.isNaN(nums[0])) {
          return ctx.reply('Iltimos, yangi narxni yuboring. Masalan: `450000`', { parse_mode: 'Markdown' });
        }
        const updated = repo.updateProduct(state.refId, { price: nums[0] });
        adminState.delete(ctx.from.id);
        return ctx.reply(
          `✅ Yangilandi: *${updated.name}*\nYangi narx: ${fmtMoney(updated.price)}`,
          { parse_mode: 'Markdown', ...adminMenu() }
        );
      }
    }

    if (state?.type === 'terms_edit') {
      repo.saveRentalTerms({ [state.field]: text });
      adminState.delete(ctx.from.id);
      return ctx.reply(
        `✅ ${state.field.toUpperCase()} ijara shartlari yangilandi!`,
        adminMenu()
      );
    }

    // Native Telegram Reply to a forwarded agronomist consultation message
    const replyToId = ctx.message?.reply_to_message?.message_id;
    if (replyToId) {
      const mapped = repo.getMessageMap(ctx.chat.id, replyToId);
      if (mapped?.kind === 'consultation') {
        const updated = repo.replyConsultation(mapped.ref_id, text, ctx.from.id);
        if (updated?.telegramUserId && getClientBot()) {
          await getClientBot()
            .telegram.sendMessage(
              updated.telegramUserId,
              `👨‍🌾 *Agronom javobi (#${updated.id}):*\n\n${text}`,
              { parse_mode: 'Markdown' }
            )
            .catch(() => {});
        }
        return ctx.reply(`✅ Javob mijozga yuborildi (#${mapped.ref_id}).`);
      }
    }
  });

  return bot;
}
