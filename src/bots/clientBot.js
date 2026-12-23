import { Telegraf, Markup } from 'telegraf';
import {
  checkTelegramSubscription,
  fmtMoney,
  notifyAdminsConsultation,
  notifyAdminsNewOrder
} from '../services/notifications.js';

const TEXTS = {
  uz: {
    btnCatalog: '🌿 Katalog & Ijara (Web)',
    btnOrders: '🛒 Buyurtmalarim',
    btnTerms: '🚜 Ijara shartlari',
    btnAgro: '👨‍🌾 Agronomga savol',
    btnDiscount: '🎁 2% Chegirma',
    btnContact: '📞 Aloqa',
    btnPhone: '📱 Telefon raqamni yuborish',
    btnLocation: '📍 Lokatsiyani yuborish',
    welcome:
      'Assalomu alaykum! *NamunAgro* agro-do‘koni va texnika ijarasi botiga xush kelibsiz.\n\nZaxmatkash dehqonlar bilan! 🌿',
    askPhone:
      'Buyurtma berish uchun avval *telefon raqamingizni* yuboring (tugmani bosing):',
    askLocation:
      'Rahmat! Endi *manzil/lokatsiyangizni* yuboring (lokatsiya tugmasi yoki matn shaklida):',
    profileReady: '✅ Ma’lumotlaringiz saqlandi! Endi bemalol buyurtma berishingiz mumkin.',
    noOrders: 'Sizda hali buyurtmalar yo‘q.',
    agroPrompt:
      '👨‍🌾 Ekin muammosini batafsil yozing yoki *rasm + izoh* yuboring. Agronom tez orada javob beradi.\n\nBekor qilish uchun /cancel yuboring.',
    agroSent: '✅ Savolingiz agronomga yuborildi! Javob shu yerda qaytadi.',
    cancelled: 'Bekor qilindi.',
    instaPrompt:
      'Instagram akkauntingiz username’ini yuboring (masalan: `@fermer_uz`):',
    instaSaved: '✅ Instagram username tasdiqlandi!',
    noPublicUrl:
      '⚠️ Web App havolasi hali sozlanmagan (public HTTPS URL kutilmoqda).'
  },
  ru: {
    btnCatalog: '🌿 Каталог и аренда (Web)',
    btnOrders: '🛒 Мои заказы',
    btnTerms: '🚜 Условия аренды',
    btnAgro: '👨‍🌾 Вопрос агроному',
    btnDiscount: '🎁 Скидка 2%',
    btnContact: '📞 Контакты',
    btnPhone: '📱 Отправить номер телефона',
    btnLocation: '📍 Отправить локацию',
    welcome:
      'Здравствуйте! Добро пожаловать в *NamunAgro* — агро-магазин и аренда техники.\n\nВместе с трудолюбивыми дехканами! 🌿',
    askPhone:
      'Перед оформлением заказа отправьте свой *номер телефона* (нажмите кнопку ниже):',
    askLocation:
      'Спасибо! Теперь отправьте *адрес/локацию* (кнопкой или текстом):',
    profileReady: '✅ Ваши данные сохранены! Теперь можно оформлять заказы.',
    noOrders: 'У вас пока нет заказов.',
    agroPrompt:
      '👨‍🌾 Опишите проблему или отправьте *фото + комментарий*. Агроном скоро ответит.\n\nДля отмены отправьте /cancel.',
    agroSent: '✅ Ваш вопрос отправлен агроному! Ответ придёт сюда.',
    cancelled: 'Отменено.',
    instaPrompt:
      'Отправьте ваш username в Instagram (например: `@fermer_uz`):',
    instaSaved: '✅ Instagram username подтверждён!',
    noPublicUrl:
      '⚠️ Ссылка на Web App ещё не настроена (требуется публичный HTTPS URL).'
  }
};

export function createClientBot({ config, repo, getAdminBot }) {
  const bot = new Telegraf(config.clientBotToken);
  // SQLite-persisted conversational state per user: 'phone' | 'location' | 'agro' | 'instagram'
  const userState = {
    get: (id) => repo.getBotState('client', id),
    set: (id, val) => repo.setBotState('client', id, val),
    delete: (id) => repo.deleteBotState('client', id)
  };

  const langOf = (ctx) => {
    const u = repo.getUser(ctx.from?.id);
    return u?.lang === 'ru' ? 'ru' : 'uz';
  };
  const tr = (ctx) => TEXTS[langOf(ctx)];

  const mainMenu = (lang) => {
    const t = TEXTS[lang === 'ru' ? 'ru' : 'uz'];
    const catalogBtn = config.hasPublicAppUrl
      ? Markup.button.webApp(t.btnCatalog, config.appUrl)
      : t.btnCatalog;
    return Markup.keyboard([
      [catalogBtn],
      [t.btnOrders, t.btnTerms],
      [t.btnAgro, t.btnDiscount],
      [t.btnContact]
    ]).resize();
  };

  const askLanguage = (ctx) =>
    ctx.reply(
      'Tilni tanlang / Выберите язык:',
      Markup.inlineKeyboard([
        [
          Markup.button.callback('🇺🇿 O‘zbekcha', 'lang:uz'),
          Markup.button.callback('🇷🇺 Русский', 'lang:ru')
        ]
      ])
    );

  const ensureProfileStep = async (ctx, nextAction) => {
    const user = repo.getUser(ctx.from.id);
    const t = tr(ctx);
    if (!user?.phone) {
      userState.set(ctx.from.id, 'phone');
      await ctx.reply(
        t.askPhone,
        {
          parse_mode: 'Markdown',
          ...Markup.keyboard([[Markup.button.contactRequest(t.btnPhone)]]).resize().oneTime()
        }
      );
      return false;
    }
    if (!user?.address && (user?.lat === null || user?.lat === undefined)) {
      userState.set(ctx.from.id, 'location');
      await ctx.reply(
        t.askLocation,
        {
          parse_mode: 'Markdown',
          ...Markup.keyboard([[Markup.button.locationRequest(t.btnLocation)]]).resize().oneTime()
        }
      );
      return false;
    }
    if (nextAction) await nextAction();
    return true;
  };

  const handleWebLogin = async (ctx, nonce = '') => {
    const user = repo.upsertUser(ctx.from.id, {
      firstName: ctx.from.first_name || '',
      username: ctx.from.username || ''
    });
    const token = signWebAuthToken(ctx.from, config.clientBotToken);
    if (nonce) {
      repo.completeWebAuthSession(nonce, ctx.from, token);
    }
    const lang = user?.lang === 'ru' ? 'ru' : 'uz';
    const loginUrl = config.hasPublicAppUrl
      ? `${config.appUrl}?tg_auth=${encodeURIComponent(token)}`
      : '';
    const msg =
      lang === 'ru'
        ? '✅ Вы успешно вошли на сайт! Вернитесь в браузер или нажмите кнопку ниже.'
        : '✅ Saytga muvaffaqiyatli kirdingiz! Brauzerga qayting yoki quyidagi tugmani bosing.';
    const extra = loginUrl
      ? Markup.inlineKeyboard([
          [Markup.button.url(lang === 'ru' ? '🌐 Открыть сайт' : '🌐 Saytga kirish', loginUrl)]
        ])
      : mainMenu(lang);
    await ctx.reply(msg, extra);
  };

  bot.start(async (ctx) => {
    const payload = String(ctx.startPayload || '').trim();
    if (payload.startsWith('web_')) {
      return handleWebLogin(ctx, payload);
    }
    repo.upsertUser(ctx.from.id, {
      firstName: ctx.from.first_name || '',
      username: ctx.from.username || ''
    });
    await askLanguage(ctx);
  });

  bot.command('login', (ctx) => handleWebLogin(ctx));

  bot.command('lang', askLanguage);

  bot.command('cancel', async (ctx) => {
    userState.delete(ctx.from.id);
    await ctx.reply(tr(ctx).cancelled, mainMenu(langOf(ctx)));
  });

  bot.action(/^lang:(uz|ru)$/, async (ctx) => {
    const lang = ctx.match[1];
    await ctx.answerCbQuery();
    const user = repo.upsertUser(ctx.from.id, {
      lang,
      firstName: ctx.from.first_name || '',
      username: ctx.from.username || ''
    });
    const t = TEXTS[lang];
    await ctx.reply(t.welcome, { parse_mode: 'Markdown', ...mainMenu(lang) });
    if (!user.phone) {
      await ensureProfileStep(ctx);
    }
  });

  // Fallback when public URL isn't set and user taps catalog button text
  bot.hears([TEXTS.uz.btnCatalog, TEXTS.ru.btnCatalog], async (ctx) => {
    if (config.hasPublicAppUrl) {
      return ctx.reply(
        langOf(ctx) === 'ru' ? 'Откройте каталог:' : 'Katalogni oching:',
        Markup.inlineKeyboard([[Markup.button.webApp(tr(ctx).btnCatalog, config.appUrl)]])
      );
    }
    return ctx.reply(tr(ctx).noPublicUrl, mainMenu(langOf(ctx)));
  });

  bot.hears([TEXTS.uz.btnOrders, TEXTS.ru.btnOrders], async (ctx) => {
    const lang = langOf(ctx);
    const orders = repo.listOrders({ telegramUserId: ctx.from.id, limit: 10 });
    if (!orders.length) return ctx.reply(tr(ctx).noOrders, mainMenu(lang));
    const lines = orders.map((o) => {
      const dep = o.depositTotal > 0 ? ` | Garov: ${fmtMoney(o.depositTotal)}` : '';
      const disc = o.discountAmount > 0 ? ` | −${fmtMoney(o.discountAmount)}` : '';
      return `• *#${o.id}* — ${o.status}\n  Jami: ${fmtMoney(o.grandTotal)}${disc}${dep}`;
    });
    await ctx.reply(lines.join('\n\n'), { parse_mode: 'Markdown', ...mainMenu(lang) });
  });

  const sendRentalTerms = async (ctx) => {
    const lang = langOf(ctx);
    const terms = repo.getRentalTerms();
    const text = lang === 'ru' ? terms.ru : terms.uz;
    const rents = repo.listProducts({ mode: 'rent' });
    const priceLines = rents.length
      ? '\n\n' +
        (lang === 'ru' ? '💰 Актуальные цены аренды:' : '💰 Joriy ijara narxlari:') +
        '\n' +
        rents
          .map(
            (p) =>
              `• ${lang === 'ru' ? (p.name_ru || p.name) : p.name}: ${fmtMoney(p.price)}/${p.unit} (${lang === 'ru' ? 'залог' : 'garov'}: ${fmtMoney(p.deposit)})`
          )
          .join('\n')
      : '';

    const fullText = `${text}${priceLines}`;
    const opts = config.isAdmin(ctx.from?.id)
      ? Markup.inlineKeyboard([
          [
            Markup.button.callback('✏️ Shartlarni o‘zgartirish (UZ)', 'adm_terms:uz'),
            Markup.button.callback('✏️ RU', 'adm_terms:ru')
          ],
          [Markup.button.callback('💰 Narx va Garovni o‘zgartirish', 'adm_prices')]
        ])
      : mainMenu(lang);

    try {
      await ctx.reply(fullText, { parse_mode: 'Markdown', ...opts });
    } catch {
      await ctx.reply(fullText.replace(/\*/g, ''), opts);
    }
  };

  bot.hears([TEXTS.uz.btnTerms, TEXTS.ru.btnTerms], sendRentalTerms);

  // Admin-only inline shortcuts inside Client Bot
  bot.action(/^adm_terms:(uz|ru)$/, async (ctx) => {
    if (!config.isAdmin(ctx.from?.id)) {
      return ctx.answerCbQuery('⛔ Faqat adminlar uchun!', { show_alert: true });
    }
    const targetLang = ctx.match[1];
    await ctx.answerCbQuery();
    userState.set(ctx.from.id, { type: 'adm_terms', lang: targetLang });
    const current = repo.getRentalTerms()[targetLang] || '';
    await ctx.reply(
      `✏️ ${targetLang.toUpperCase()} ijara shartlari uchun yangi matnni yuboring (bekor qilish: /cancel).\n\nHozirgi matn:\n${current}`
    );
  });

  bot.action('adm_prices', async (ctx) => {
    if (!config.isAdmin(ctx.from?.id)) {
      return ctx.answerCbQuery('⛔ Faqat adminlar uchun!', { show_alert: true });
    }
    await ctx.answerCbQuery();
    const items = repo.listProducts({ includeInactive: true });
    const buttons = items.map((p) => [
      Markup.button.callback(
        `${p.mode === 'rent' ? '🚜' : '🌿'} ${p.name} — ${fmtMoney(p.price)}${p.mode === 'rent' ? ` | Garov: ${fmtMoney(p.deposit)}` : ''}`,
        `adm_price:${p.id}`
      )
    ]);
    await ctx.reply('Narxini o‘zgartirish uchun mahsulot yoki texnikani tanlang:', Markup.inlineKeyboard(buttons));
  });

  bot.action(/^adm_price:(.+)$/, async (ctx) => {
    if (!config.isAdmin(ctx.from?.id)) {
      return ctx.answerCbQuery('⛔ Faqat adminlar uchun!', { show_alert: true });
    }
    const id = ctx.match[1];
    const p = repo.getProduct(id);
    if (!p) return ctx.answerCbQuery('Topilmadi', { show_alert: true });
    await ctx.answerCbQuery();
    userState.set(ctx.from.id, { type: 'adm_price', productId: id, mode: p.mode });
    const hint =
      p.mode === 'rent'
        ? `Yangi kunlik narx va garovni yuboring.\nMasalan: 200000 1200000`
        : `Yangi narxni yuboring.\nMasalan: 450000`;
    await ctx.reply(
      `${p.mode === 'rent' ? '🚜' : '🌿'} ${p.name}\nHozirgi narx: ${fmtMoney(p.price)}${p.mode === 'rent' ? `\nHozirgi garov: ${fmtMoney(p.deposit)}` : ''}\n\n${hint}\nBekor qilish: /cancel`
    );
  });

  bot.hears([TEXTS.uz.btnAgro, TEXTS.ru.btnAgro], async (ctx) => {
    userState.set(ctx.from.id, 'agro');
    await ctx.reply(tr(ctx).agroPrompt, {
      parse_mode: 'Markdown',
      ...Markup.removeKeyboard()
    });
  });

  const renderDiscountStatus = async (ctx) => {
    const lang = langOf(ctx);
    const isRu = lang === 'ru';
    const check = await checkTelegramSubscription({
      clientBot: bot,
      config,
      userId: ctx.from.id
    });
    const user = repo.upsertUser(ctx.from.id, { tgSubscribed: check.subscribed });
    const tgIcon = user.tgSubscribed ? '✅' : '❌';
    const igIcon = user.instagramVerified ? '✅' : '❌';

    let statusLine = '';
    if (user.discountUsed) {
      statusLine = isRu
        ? `ℹ️ *Вы уже использовали одноразовую скидку 2%*${user.discountUsedOrderId ? ` (заказ #${user.discountUsedOrderId})` : ''}.`
        : `ℹ️ *Siz 1 martalik 2% chegirmadan foydalangansiz*${user.discountUsedOrderId ? ` (buyurtma #${user.discountUsedOrderId})` : ''}.`;
    } else if (user.discountEligible) {
      statusLine = isRu
        ? '🎉 *Скидка 2% АКТИВНА!* (1 раз на заказ товаров и аренды, без залога)'
        : '🎉 *2% chegirma FAOL!* (1 martalik aksiya: faqat sotuv + ijara summasiga, garovsiz)';
    } else {
      statusLine = isRu
        ? 'Для получения *одноразовой* скидки 2% выполните оба условия:'
        : '*1 martalik* 2% chegirma olish uchun ikkala shartni bajaring:';
    }

    const adminHint = check.needsAdmin
      ? isRu
        ? '\n\n⚠️ _Бот ещё не добавлен админом в канал — проверка Telegram заработает сразу после добавления бота в администраторы канала._'
        : '\n\n⚠️ _Bot hali kanalda admin emas — `@namunaagrobot` ni kanalga admin qilib qo‘shilgach, obuna avtomatik tan olinadi._'
      : '';

    const text =
      `🎁 *2% ${isRu ? 'Одноразовая скидка' : '1 martalik obuna chegirmasi'}*\n\n` +
      `${tgIcon} Telegram: \`${config.telegramChannel}\`\n` +
      `${igIcon} Instagram: ${user.instagramUsername ? `\`@${user.instagramUsername}\`` : (isRu ? 'не указан' : 'kiritilmagan')}\n\n` +
      statusLine +
      adminHint;

    await ctx.reply(text, {
      parse_mode: 'Markdown',
      ...Markup.inlineKeyboard([
        [Markup.button.url('📢 Telegram kanal', config.telegramChannelUrl)],
        [Markup.button.url('📸 Instagram', config.instagramUrl)],
        [
          Markup.button.callback(
            isRu ? '🔄 Проверить Telegram' : '🔄 Telegramni tekshirish',
            'disc:check_tg'
          )
        ],
        [
          Markup.button.callback(
            isRu ? '✍️ Указать Instagram' : '✍️ Instagram kiritish',
            'disc:set_ig'
          )
        ]
      ])
    });
  };

  bot.hears([TEXTS.uz.btnDiscount, TEXTS.ru.btnDiscount], renderDiscountStatus);

  bot.action('disc:check_tg', async (ctx) => {
    await ctx.answerCbQuery();
    await renderDiscountStatus(ctx);
  });

  bot.action('disc:set_ig', async (ctx) => {
    await ctx.answerCbQuery();
    userState.set(ctx.from.id, 'instagram');
    await ctx.reply(tr(ctx).instaPrompt, { parse_mode: 'Markdown' });
  });

  bot.hears([TEXTS.uz.btnContact, TEXTS.ru.btnContact], async (ctx) => {
    const lang = langOf(ctx);
    const text =
      lang === 'ru'
        ? `📞 *Контакты NamunAgro*\n\n` +
          `Телефон: ${config.phone}\n` +
          `Время работы: ежедневно 08:00 – 19:00`
        : `📞 *NamunAgro aloqa*\n\n` +
          `Telefon: ${config.phone}\n` +
          `Ish vaqti: har kuni 08:00 – 19:00`;

    await ctx.reply(text, {
      parse_mode: 'Markdown',
      ...Markup.inlineKeyboard([
        [Markup.button.url('📍 Google Maps', config.googleMapsUrl)],
        [
          Markup.button.url('📢 Telegram', config.telegramChannelUrl),
          Markup.button.url('📸 Instagram', config.instagramUrl)
        ]
      ])
    });
  });

  // Contact handler
  bot.on('contact', async (ctx) => {
    const phone = ctx.message.contact?.phone_number || '';
    if (phone) {
      repo.upsertUser(ctx.from.id, {
        phone,
        firstName: ctx.from.first_name || '',
        username: ctx.from.username || ''
      });
    }
    const user = repo.getUser(ctx.from.id);
    if (!user?.address && (user?.lat === null || user?.lat === undefined)) {
      userState.set(ctx.from.id, 'location');
      return ctx.reply(tr(ctx).askLocation, {
        parse_mode: 'Markdown',
        ...Markup.keyboard([[Markup.button.locationRequest(tr(ctx).btnLocation)]]).resize().oneTime()
      });
    }
    userState.delete(ctx.from.id);
    return ctx.reply(tr(ctx).profileReady, mainMenu(langOf(ctx)));
  });

  // Location handler
  bot.on('location', async (ctx) => {
    const { latitude, longitude } = ctx.message.location || {};
    repo.upsertUser(ctx.from.id, {
      lat: latitude,
      lng: longitude,
      address: `GPS: ${Number(latitude).toFixed(5)}, ${Number(longitude).toFixed(5)}`
    });
    userState.delete(ctx.from.id);
    return ctx.reply(tr(ctx).profileReady, mainMenu(langOf(ctx)));
  });

  // WebApp sendData() + photo + text router
  bot.on(['web_app_data', 'text', 'photo'], async (ctx) => {
    const lang = langOf(ctx);

    // 1. Mini App sendData() -> writes to the exact same SQLite DB
    if (ctx.message?.web_app_data?.data) {
      let payload = {};
      try {
        payload = JSON.parse(ctx.message.web_app_data.data);
      } catch {
        return ctx.reply('Buyurtma ma’lumotlarini o‘qib bo‘lmadi.', mainMenu(lang));
      }

      const user = repo.getUser(ctx.from.id);
      const check = await checkTelegramSubscription({
        clientBot: bot,
        config,
        userId: ctx.from.id
      });
      repo.upsertUser(ctx.from.id, { tgSubscribed: check.subscribed });

      const order = repo.createOrder({
        telegramUserId: ctx.from.id,
        customerName: payload.customerName || user?.firstName || ctx.from.first_name || 'Mijoz',
        phone: payload.phone || user?.phone || '',
        address: payload.address || user?.address || '',
        lat: payload.lat ?? user?.lat ?? null,
        lng: payload.lng ?? user?.lng ?? null,
        deliveryType: payload.deliveryType || 'delivery',
        paymentType: payload.paymentType || 'cash',
        saleItems: payload.saleItems || [],
        rentalItems: payload.rentalItems || [],
        deliveryFee: Number(payload.deliveryFee || 0),
        notes: payload.notes || '',
        source: 'web_app_data'
      });

      await notifyAdminsNewOrder({
        adminBot: getAdminBot(),
        clientBot: bot,
        config,
        repo,
        order
      });

      return ctx.reply(
        `✅ Buyurtmangiz *#${order.id}* qabul qilindi!\n` +
          `Sotuv: ${fmtMoney(order.saleTotal)}\n` +
          `Ijara: ${fmtMoney(order.rentalTotal)}\n` +
          (order.discountAmount > 0 ? `2% Chegirma: −${fmtMoney(order.discountAmount)}\n` : '') +
          `Jami to‘lov: *${fmtMoney(order.grandTotal)}*` +
          (order.depositTotal > 0 ? `\nQaytariladigan garov: ${fmtMoney(order.depositTotal)}` : ''),
        { parse_mode: 'Markdown', ...mainMenu(lang) }
      );
    }

    const state = userState.get(ctx.from.id);

    // 1b. Admin-only quick edits inside Client Bot
    if (state?.type === 'adm_terms' && config.isAdmin(ctx.from.id) && ctx.message?.text) {
      repo.saveRentalTerms({ [state.lang]: ctx.message.text.trim() });
      userState.delete(ctx.from.id);
      await ctx.reply(`✅ ${state.lang.toUpperCase()} ijara shartlari yangilandi!`, mainMenu(lang));
      return sendRentalTerms(ctx);
    }

    if (state?.type === 'adm_price' && config.isAdmin(ctx.from.id) && ctx.message?.text) {
      const nums = ctx.message.text
        .replace(/[^\d\s,]/g, '')
        .split(/[\s,]+/)
        .filter(Boolean)
        .map(Number);
      if (!nums.length || nums.some((n) => Number.isNaN(n))) {
        return ctx.reply('Iltimos, to‘g‘ri raqam kiriting.');
      }
      const patch =
        state.mode === 'rent' && nums.length >= 2
          ? { price: nums[0], deposit: nums[1] }
          : { price: nums[0] };
      const updated = repo.updateProduct(state.productId, patch);
      userState.delete(ctx.from.id);
      if (!updated) return ctx.reply('Mahsulot topilmadi.', mainMenu(lang));
      return ctx.reply(
        `✅ Yangilandi: ${updated.name}\nNarx: ${fmtMoney(updated.price)}${updated.mode === 'rent' ? `\nGarov: ${fmtMoney(updated.deposit)}` : ''}`,
        mainMenu(lang)
      );
    }

    // 2. Manual address text during onboarding
    if (state === 'location' && ctx.message?.text) {
      repo.upsertUser(ctx.from.id, { address: ctx.message.text.trim() });
      userState.delete(ctx.from.id);
      return ctx.reply(tr(ctx).profileReady, mainMenu(lang));
    }

    // 3. Instagram username verification
    if (state === 'instagram' && ctx.message?.text) {
      const handle = ctx.message.text.trim().replace(/^@/, '');
      if (handle.length < 3 || /\s/.test(handle)) {
        return ctx.reply('Iltimos, to‘g‘ri Instagram username kiriting (masalan: @fermer_uz).');
      }
      const check = await checkTelegramSubscription({
        clientBot: bot,
        config,
        userId: ctx.from.id
      });
      repo.upsertUser(ctx.from.id, {
        tgSubscribed: check.subscribed,
        instagramUsername: handle,
        instagramVerified: true
      });
      userState.delete(ctx.from.id);
      await ctx.reply(tr(ctx).instaSaved, mainMenu(lang));
      return renderDiscountStatus(ctx);
    }

    // 4. Agronomist question (largest photo file_id + text)
    if (state === 'agro') {
      const photos = ctx.message?.photo || [];
      const largestPhotoId = photos.length ? photos[photos.length - 1].file_id : '';
      const text = ctx.message?.caption || ctx.message?.text || (largestPhotoId ? '[Rasm]' : '');
      const user = repo.getUser(ctx.from.id);
      const consultation = repo.createConsultation({
        telegramUserId: ctx.from.id,
        customerName: user?.firstName || ctx.from.first_name || 'Mijoz',
        phone: user?.phone || '',
        text,
        photoFileId: largestPhotoId
      });
      userState.delete(ctx.from.id);

      await notifyAdminsConsultation({
        adminBot: getAdminBot(),
        clientBot: bot,
        config,
        repo,
        consultation
      });
      return ctx.reply(tr(ctx).agroSent, mainMenu(lang));
    }
  });

  return bot;
}
