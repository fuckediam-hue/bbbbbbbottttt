import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { verifyInitDataAny } from './verifyInitData.js';
import {
  checkTelegramSubscription,
  notifyAdminsConsultation,
  notifyAdminsNewOrder,
  notifyClientOrderStatus
} from './services/notifications.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createServer({ config, repo, getClientBot, getAdminBot }) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '4mb' }));

  const publicDir = path.resolve(__dirname, '../public');
  app.use(express.static(publicDir, { index: false }));

  // Helpers
  const getVerifiedUser = (req) => {
    const initData = req.headers['x-telegram-init-data'] || '';
    return verifyInitDataAny(initData, config);
  };

  const requireAdmin = (req, res, next) => {
    const verified = getVerifiedUser(req);
    if (verified?.user?.id && config.isAdmin(verified.user.id)) {
      req.adminUser = verified.user;
      return next();
    }
    const pass = req.headers['x-admin-passcode'] || '';
    if (config.adminPasscode && pass && pass === config.adminPasscode) {
      req.adminUser = { id: 'passcode', first_name: 'Admin' };
      return next();
    }
    return res.status(403).json({ error: 'Faqat adminlar uchun ruxsat berilgan.' });
  };

  // Pages
  app.get('/', (_req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  app.get('/admin', (_req, res) => {
    res.sendFile(path.join(publicDir, 'admin.html'));
  });

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      appUrl: config.hasPublicAppUrl ? config.appUrl : null,
      publicUrlConfigured: config.hasPublicAppUrl,
      timestamp: new Date().toISOString()
    });
  });

  let cachedBotUsername = String(process.env.BOT_USERNAME || '').replace(/^@/, '').trim();
  const getBotUsername = async () => {
    if (cachedBotUsername) return cachedBotUsername;
    const bot = getClientBot?.();
    if (bot) {
      try {
        const me = await bot.telegram.getMe();
        if (me?.username) {
          cachedBotUsername = me.username;
          return cachedBotUsername;
        }
      } catch {}
    }
    return '';
  };

  // Web Auth via Telegram Bot Deep-Link
  app.post('/api/web-auth/start', async (_req, res) => {
    const nonce = `web_${crypto.randomBytes(12).toString('hex')}`;
    repo.createWebAuthSession(nonce);
    const botUsername = await getBotUsername();
    res.json({
      nonce,
      botUsername,
      deepLink: botUsername ? `https://t.me/${botUsername}?start=${nonce}` : ''
    });
  });

  app.get('/api/web-auth/status', (req, res) => {
    const nonce = String(req.query.nonce || '').trim();
    if (!nonce) return res.status(400).json({ error: 'nonce required' });
    const session = repo.getWebAuthSession(nonce);
    if (!session) return res.json({ status: 'expired' });
    if (session.status === 'verified' && session.token) {
      return res.json({
        status: 'verified',
        token: session.token,
        user: session.user
      });
    }
    return res.json({ status: session.status || 'pending' });
  });

  // Public Bootstrap
  app.get('/api/bootstrap', async (req, res) => {
    const verified = getVerifiedUser(req);
    const tgUserId = verified?.user?.id ? String(verified.user.id) : null;
    const profile = tgUserId ? repo.getUser(tgUserId) : null;
    const botUsername = await getBotUsername();

    res.json({
      products: repo.listProducts(),
      layout: repo.getLayout(),
      rentalTerms: repo.getRentalTerms(),
      contacts: {
        phone: config.phone,
        googleMapsUrl: config.googleMapsUrl,
        telegramChannelUrl: config.telegramChannelUrl,
        telegramChannel: config.telegramChannel,
        instagramUrl: config.instagramUrl
      },
      botUsername,
      user: profile || (verified?.user ? {
        telegram_id: String(verified.user.id),
        first_name: verified.user.first_name || '',
        username: verified.user.username || ''
      } : null),
      isAdmin: tgUserId ? config.isAdmin(tgUserId) : false,
      verified: Boolean(verified?.user?.id)
    });
  });

  // Products
  app.get('/api/products', (req, res) => {
    const { category, mode, q } = req.query;
    res.json(repo.listProducts({ category, mode, q }));
  });

  // Layout
  app.get('/api/layout', (_req, res) => {
    res.json(repo.getLayout());
  });

  app.put('/api/layout', requireAdmin, (req, res) => {
    const updated = repo.saveLayout(req.body || {});
    res.json(updated);
  });

  // Rental Terms
  app.get('/api/settings/rental-terms', (_req, res) => {
    res.json(repo.getRentalTerms());
  });

  app.put('/api/settings/rental-terms', requireAdmin, (req, res) => {
    const updated = repo.saveRentalTerms(req.body || {});
    res.json(updated);
  });

  // User profile sync (phone, address, lang)
  app.post('/api/profile', (req, res) => {
    const verified = getVerifiedUser(req);
    if (!verified?.user?.id) {
      return res.status(401).json({ error: 'Telegram initData talab qilinadi' });
    }
    const u = repo.upsertUser(verified.user.id, {
      firstName: verified.user.first_name || req.body.firstName,
      username: verified.user.username || '',
      lang: req.body.lang,
      phone: req.body.phone,
      address: req.body.address,
      lat: req.body.lat,
      lng: req.body.lng
    });
    res.json(u);
  });

  // Subscription status (1-time 2% discount)
  app.get('/api/subscription-status', async (req, res) => {
    const verified = getVerifiedUser(req);
    const tgUserId = verified?.user?.id || req.query.userId;
    if (!tgUserId) {
      return res.json({
        tgSubscribed: false,
        instagramUsername: '',
        instagramVerified: false,
        discountUsed: false,
        discountUsedOrderId: '',
        discountEligible: false,
        discountPercent: 0,
        needsBotAdmin: false,
        telegramChannelUrl: config.telegramChannelUrl,
        instagramUrl: config.instagramUrl
      });
    }

    const clientBot = getClientBot();
    const check = await checkTelegramSubscription({
      clientBot,
      config,
      userId: tgUserId
    });
    const user = repo.upsertUser(tgUserId, {
      firstName: verified?.user?.first_name,
      username: verified?.user?.username,
      tgSubscribed: check.subscribed
    });

    res.json({
      tgSubscribed: user.tgSubscribed,
      instagramUsername: user.instagramUsername,
      instagramVerified: user.instagramVerified,
      discountUsed: user.discountUsed,
      discountUsedOrderId: user.discountUsedOrderId,
      discountEligible: user.discountEligible,
      discountPercent: user.discountEligible ? 2 : 0,
      needsBotAdmin: Boolean(check.needsAdmin),
      telegramChannelUrl: config.telegramChannelUrl,
      instagramUrl: config.instagramUrl
    });
  });

  app.post('/api/subscription/instagram', async (req, res) => {
    const verified = getVerifiedUser(req);
    if (!verified?.user?.id) {
      return res.status(401).json({ error: 'Telegram orqali kiring' });
    }
    const raw = String(req.body.instagramUsername || '').trim().replace(/^@/, '');
    if (raw.length < 3 || /\s/.test(raw)) {
      return res.status(400).json({ error: 'To‘g‘ri Instagram username kiriting' });
    }
    const check = await checkTelegramSubscription({
      clientBot: getClientBot(),
      config,
      userId: verified.user.id
    });
    const user = repo.upsertUser(verified.user.id, {
      firstName: verified.user.first_name,
      username: verified.user.username,
      tgSubscribed: check.subscribed,
      instagramUsername: raw,
      instagramVerified: true
    });
    res.json({
      ...user,
      needsBotAdmin: Boolean(check.needsAdmin),
      discountPercent: user.discountEligible ? 2 : 0
    });
  });

  // Orders
  app.post('/api/orders', async (req, res) => {
    const verified = getVerifiedUser(req);
    const tgUserId = verified?.user?.id ? String(verified.user.id) : null;
    const existingUser = tgUserId ? repo.getUser(tgUserId) : null;

    const phone = String(req.body.phone || existingUser?.phone || '').trim();
    const address = String(req.body.address || existingUser?.address || '').trim();
    const saleItems = Array.isArray(req.body.saleItems) ? req.body.saleItems : [];
    const rentalItems = Array.isArray(req.body.rentalItems) ? req.body.rentalItems : [];

    if (!saleItems.length && !rentalItems.length) {
      return res.status(400).json({ error: 'Savat bo‘sh' });
    }
    if (!phone) {
      return res.status(400).json({ error: 'Telefon raqami majburiy' });
    }
    if (!address && req.body.deliveryType !== 'pickup') {
      return res.status(400).json({ error: 'Manzil yoki lokatsiya majburiy' });
    }

    if (tgUserId) {
      const check = await checkTelegramSubscription({
        clientBot: getClientBot(),
        config,
        userId: tgUserId
      });
      repo.upsertUser(tgUserId, {
        firstName: req.body.customerName || verified.user.first_name,
        username: verified.user.username || '',
        phone,
        address: address || existingUser?.address || '',
        lat: req.body.lat ?? existingUser?.lat ?? null,
        lng: req.body.lng ?? existingUser?.lng ?? null,
        tgSubscribed: check.subscribed
      });
    }

    const order = repo.createOrder({
      telegramUserId: tgUserId,
      customerName: req.body.customerName || verified?.user?.first_name || 'Mijoz',
      phone,
      address: address || (req.body.deliveryType === 'pickup' ? 'Do‘kondan olib ketish' : ''),
      lat: req.body.lat ?? existingUser?.lat ?? null,
      lng: req.body.lng ?? existingUser?.lng ?? null,
      deliveryType: req.body.deliveryType || 'delivery',
      paymentType: req.body.paymentType || 'cash',
      saleItems,
      rentalItems,
      deliveryFee: Number(req.body.deliveryFee || 0),
      notes: req.body.notes || '',
      source: 'webapp'
    });

    await notifyAdminsNewOrder({
      adminBot: getAdminBot(),
      clientBot: getClientBot(),
      config,
      repo,
      order
    });

    if (tgUserId && getClientBot()) {
      await getClientBot()
        .telegram.sendMessage(
          tgUserId,
          `✅ Buyurtmangiz *#${order.id}* qabul qilindi!\n` +
            `Sotuv: ${order.saleTotal.toLocaleString('uz-UZ')} so‘m\n` +
            `Ijara: ${order.rentalTotal.toLocaleString('uz-UZ')} so‘m\n` +
            (order.discountAmount > 0
              ? `2% Chegirma: −${order.discountAmount.toLocaleString('uz-UZ')} so‘m\n`
              : '') +
            `Jami to‘lov: *${order.grandTotal.toLocaleString('uz-UZ')} so‘m*` +
            (order.depositTotal > 0
              ? `\nQaytariladigan garov: ${order.depositTotal.toLocaleString('uz-UZ')} so‘m`
              : ''),
          { parse_mode: 'Markdown' }
        )
        .catch(() => {});
    }

    res.status(201).json(order);
  });

  app.get('/api/orders/me', (req, res) => {
    const verified = getVerifiedUser(req);
    if (!verified?.user?.id) {
      return res.status(401).json({ error: 'Telegram initData talab qilinadi' });
    }
    res.json(repo.listOrders({ telegramUserId: verified.user.id, limit: 50 }));
  });

  // Consultations
  app.post('/api/consultations', async (req, res) => {
    const verified = getVerifiedUser(req);
    const tgUserId = verified?.user?.id ? String(verified.user.id) : null;
    const text = String(req.body.text || '').trim();
    if (!text) {
      return res.status(400).json({ error: 'Savol matnini kiriting' });
    }
    const consultation = repo.createConsultation({
      telegramUserId: tgUserId,
      customerName: req.body.customerName || verified?.user?.first_name || 'Mijoz',
      phone: req.body.phone || (tgUserId ? repo.getUser(tgUserId)?.phone : '') || '',
      text,
      photoFileId: ''
    });

    await notifyAdminsConsultation({
      adminBot: getAdminBot(),
      clientBot: getClientBot(),
      config,
      repo,
      consultation
    });

    res.status(201).json(consultation);
  });

  // ================= ADMIN API =================
  app.get('/api/admin/state', requireAdmin, (_req, res) => {
    res.json({
      stats: repo.getStats(),
      orders: repo.listOrders({ limit: 150 }),
      products: repo.listProducts({ includeInactive: true }),
      consultations: repo.listConsultations(100),
      users: repo.listUsers(200),
      layout: repo.getLayout(),
      rentalTerms: repo.getRentalTerms(),
      admin: {
        isAdmin: true
      }
    });
  });

  app.get('/api/admin/orders', requireAdmin, (req, res) => {
    res.json(repo.listOrders({ status: req.query.status, limit: 200 }));
  });

  app.patch('/api/admin/orders/:id/status', requireAdmin, async (req, res) => {
    const order = repo.updateOrderStatus(req.params.id, req.body.status);
    if (!order) return res.status(404).json({ error: 'Buyurtma topilmadi' });
    await notifyClientOrderStatus({ clientBot: getClientBot(), repo, order });
    res.json(order);
  });

  app.post('/api/admin/products', requireAdmin, (req, res) => {
    const created = repo.createProduct(req.body || {});
    res.status(201).json(created);
  });

  app.put('/api/admin/products/:id', requireAdmin, (req, res) => {
    const updated = repo.updateProduct(req.params.id, req.body || {});
    if (!updated) return res.status(404).json({ error: 'Mahsulot topilmadi' });
    res.json(updated);
  });

  app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
    const ok = repo.deleteProduct(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Mahsulot topilmadi' });
    res.json({ deleted: true });
  });

  app.put('/api/admin/equipment/:id/pricing', requireAdmin, (req, res) => {
    const updated = repo.updateProduct(req.params.id, {
      price: req.body.price,
      deposit: req.body.deposit
    });
    if (!updated) return res.status(404).json({ error: 'Texnika topilmadi' });
    res.json(updated);
  });

  app.post('/api/admin/consultations/:id/reply', requireAdmin, async (req, res) => {
    const replyText = String(req.body.reply || '').trim();
    if (!replyText) return res.status(400).json({ error: 'Javob matni bo‘sh' });
    const updated = repo.replyConsultation(req.params.id, replyText, req.adminUser?.id || 'admin');
    if (!updated) return res.status(404).json({ error: 'Savol topilmadi' });
    if (updated.telegramUserId && getClientBot()) {
      await getClientBot()
        .telegram.sendMessage(
          updated.telegramUserId,
          `👨‍🌾 *Agronom javobi (#${updated.id}):*\n\n${replyText}`,
          { parse_mode: 'Markdown' }
        )
        .catch(() => {});
    }
    res.json(updated);
  });

  return app;
}
