import { Markup } from 'telegraf';

export const ORDER_STATUSES = [
  'Yangi',
  'Tasdiqlandi',
  'Yetkazilmoqda',
  'Yakunlandi',
  'Bekor qilindi'
];

export function fmtMoney(num) {
  return `${Math.round(Number(num || 0)).toLocaleString('uz-UZ')} so‘m`;
}

export function formatOrderCard(order) {
  const lines = [
    `📦 *Buyurtma #${order.id}* (${order.status})`,
    `👤 Mijoz: ${order.customerName || '—'}`,
    `📞 Tel: ${order.phone || '—'}`,
    `📍 Manzil: ${order.address || '—'}${order.lat && order.lng ? ` (${Number(order.lat).toFixed(4)}, ${Number(order.lng).toFixed(4)})` : ''}`,
    `🚚 Turi: ${order.deliveryType === 'pickup' ? 'Do‘kondan olib ketish' : 'Yetkazib berish'} | 💳 ${order.paymentType}`
  ];

  if (order.saleItems?.length) {
    lines.push('', '🌿 *Sotuv (o‘g‘it / dori):*');
    for (const i of order.saleItems) {
      lines.push(`  • ${i.name} × ${i.qty} = ${fmtMoney(i.lineTotal ?? i.price * i.qty)}`);
    }
    lines.push(`  Jami sotuv: *${fmtMoney(order.saleTotal)}*`);
  }

  if (order.rentalItems?.length) {
    lines.push('', '🚜 *Ijara (texnika):*');
    for (const i of order.rentalItems) {
      const start = i.startDate ? ` (${i.startDate} dan)` : '';
      lines.push(
        `  • ${i.name} × ${i.qty} | ${i.days} kun${start} × ${fmtMoney(i.price)} = ${fmtMoney(i.lineTotal ?? i.price * i.days * i.qty)} | Garov: ${fmtMoney(i.depositLineTotal ?? (i.deposit || 0) * i.qty)}`
      );
    }
    lines.push(`  Jami ijara: *${fmtMoney(order.rentalTotal)}*`);
    lines.push(`  Garov (chegirmasiz): *${fmtMoney(order.depositTotal)}*`);
  }

  if (order.discountAmount > 0) {
    lines.push('', `🎁 *2% Chegirma (sotuv+ijara):* −${fmtMoney(order.discountAmount)}`);
  }
  if (order.deliveryFee > 0) {
    lines.push(`🚚 Yetkazib berish: ${fmtMoney(order.deliveryFee)}`);
  }
  lines.push('', `💰 *To‘lov (garovsiz): ${fmtMoney(order.grandTotal)}*`);
  if (order.depositTotal > 0) {
    lines.push(`🔒 *Qaytariladigan garov: ${fmtMoney(order.depositTotal)}*`);
  }
  if (order.notes) {
    lines.push(`📝 Izoh: ${order.notes}`);
  }
  return lines.join('\n');
}

export function orderStatusKeyboard(orderId) {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('✅ Tasdiqlash', `ord:${orderId}:Tasdiqlandi`),
      Markup.button.callback('🚚 Yetkazilmoqda', `ord:${orderId}:Yetkazilmoqda`)
    ],
    [
      Markup.button.callback('🏁 Yakunlandi', `ord:${orderId}:Yakunlandi`),
      Markup.button.callback('❌ Bekor', `ord:${orderId}:Bekor qilindi`)
    ]
  ]);
}

export async function notifyAdminsNewOrder({ adminBot, clientBot, config, repo, order }) {
  const text = formatOrderCard(order);
  const keyboard = orderStatusKeyboard(order.id);
  const sender = adminBot || clientBot;
  if (!sender) return;

  for (const recipient of config.getAdminRecipients()) {
    try {
      const sent = await sender.telegram.sendMessage(recipient, text, {
        parse_mode: 'Markdown',
        ...keyboard
      });
      if (sent?.message_id) {
        repo.saveMessageMap({
          chatId: recipient,
          messageId: sent.message_id,
          kind: 'order',
          refId: order.id,
          telegramUserId: order.telegramUserId
        });
      }
    } catch (err) {
      // Fallback via clientBot if recipient is a group where only clientBot is present
      if (sender !== clientBot && clientBot) {
        await clientBot.telegram
          .sendMessage(recipient, text, { parse_mode: 'Markdown', ...keyboard })
          .catch(() => {});
      }
      console.warn(`Order notify failed for ${recipient}:`, err?.message || err);
    }
  }
}

export async function notifyClientOrderStatus({ clientBot, repo, order }) {
  if (!clientBot || !order?.telegramUserId) return;
  const user = repo.getUser(order.telegramUserId);
  const isRu = user?.lang === 'ru';
  const msg = isRu
    ? `📦 Статус вашего заказа *#${order.id}* обновлён:\n👉 *${order.status}*\nСумма: ${fmtMoney(order.grandTotal)}`
    : `📦 Buyurtmangiz *#${order.id}* holati yangilandi:\n👉 *${order.status}*\nJami: ${fmtMoney(order.grandTotal)}`;
  await clientBot.telegram
    .sendMessage(order.telegramUserId, msg, { parse_mode: 'Markdown' })
    .catch((e) => console.warn('Client status notify error:', e?.message));
}

function escapeMd(str) {
  return String(str || '').replace(/([_*`\[])/g, '\\$1');
}

export async function notifyAdminsConsultation({ adminBot, clientBot, config, repo, consultation }) {
  const safeName = escapeMd(consultation.customerName || 'Mijoz');
  const safePhone = escapeMd(consultation.phone || '—');
  const safeText = escapeMd(consultation.text || '[Rasm]');
  const caption =
    `👨‍🌾 *Agronomga yangi savol #${consultation.id}*\n` +
    `👤 ${safeName} (ID: \`${consultation.telegramUserId || 'web'}\`)\n` +
    `📞 ${safePhone}\n\n` +
    `${safeText}\n\n` +
    `_Javob berish uchun ushbu xabarga Reply qiling yoki tugmani bosing._`;

  const plainCaption =
    `👨‍🌾 Agronomga yangi savol #${consultation.id}\n` +
    `👤 ${consultation.customerName || 'Mijoz'} (ID: ${consultation.telegramUserId || 'web'})\n` +
    `📞 ${consultation.phone || '—'}\n\n` +
    `${consultation.text || '[Rasm]'}\n\n` +
    `Javob berish uchun ushbu xabarga Reply qiling yoki tugmani bosing.`;

  const keyboard = Markup.inlineKeyboard([
    [Markup.button.callback('✍️ Javob yozish', `agro_reply:${consultation.id}:${consultation.telegramUserId || ''}`)]
  ]);

  let photoUrl = null;
  if (consultation.photoFileId && clientBot) {
    try {
      const link = await clientBot.telegram.getFileLink(consultation.photoFileId);
      photoUrl = link?.href || String(link);
    } catch {
      photoUrl = null;
    }
  }

  const targets = config.getAdminRecipients();
  await Promise.allSettled(
    targets.map(async (recipient) => {
      try {
        let sent = null;
        const sendWithMode = async (useMarkdown) => {
          const extra = useMarkdown ? { parse_mode: 'Markdown', ...keyboard } : { ...keyboard };
          const textBody = useMarkdown ? caption : plainCaption;
          if (photoUrl && adminBot) {
            return adminBot.telegram.sendPhoto(recipient, { url: photoUrl }, { caption: textBody, ...extra });
          }
          if (consultation.photoFileId && clientBot && !adminBot) {
            return clientBot.telegram.sendPhoto(recipient, consultation.photoFileId, { caption: textBody, ...extra });
          }
          if (adminBot) {
            return adminBot.telegram.sendMessage(recipient, textBody, extra);
          }
          if (clientBot) {
            return clientBot.telegram.sendMessage(recipient, textBody, extra);
          }
          return null;
        };

        try {
          sent = await sendWithMode(true);
        } catch {
          sent = await sendWithMode(false);
        }

        if (sent?.message_id) {
          repo.saveMessageMap({
            chatId: recipient,
            messageId: sent.message_id,
            kind: 'consultation',
            refId: consultation.id,
            telegramUserId: consultation.telegramUserId
          });
        }
      } catch (err) {
        console.warn(`Consultation notify failed for ${recipient}:`, err?.message || err);
      }
    })
  );
}

export async function checkTelegramSubscription({ clientBot, config, userId }) {
  if (!clientBot || !config.telegramChannel || !userId) {
    return { subscribed: false, needsAdmin: false, error: 'missing_config' };
  }
  try {
    const member = await clientBot.telegram.getChatMember(config.telegramChannel, Number(userId));
    const subscribed = ['member', 'administrator', 'creator'].includes(member?.status);
    return { subscribed, needsAdmin: false, status: member?.status || '', error: null };
  } catch (err) {
    const msg = String(err?.message || err);
    const needsAdmin = /member list is inaccessible|chat not found|not enough rights|administrator/i.test(msg);
    console.warn(`getChatMember check failed (${config.telegramChannel}, ${userId}):`, msg);
    return { subscribed: false, needsAdmin, error: msg };
  }
}
