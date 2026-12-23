import path from 'path';
import { SqliteCompat } from './sqliteCompat.js';
import { DEFAULT_PRODUCTS, DEFAULT_LAYOUT, DEFAULT_RENTAL_TERMS } from './seed.js';

export class NamunAgroRepository {
  constructor(dbPath = './data/namunagro.sqlite') {
    const resolved = path.resolve(dbPath);
    this.db = new SqliteCompat(resolved);
    try {
      this.db.exec('PRAGMA journal_mode = WAL;');
    } catch {}
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.migrate();
    this.seedDefaults();
  }

  migrate() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        telegram_id TEXT PRIMARY KEY,
        lang TEXT NOT NULL DEFAULT 'uz',
        first_name TEXT DEFAULT '',
        username TEXT DEFAULT '',
        phone TEXT DEFAULT '',
        address TEXT DEFAULT '',
        lat REAL,
        lng REAL,
        tg_subscribed INTEGER NOT NULL DEFAULT 0,
        instagram_username TEXT DEFAULT '',
        instagram_verified INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        name_ru TEXT DEFAULT '',
        category TEXT NOT NULL,
        mode TEXT NOT NULL DEFAULT 'sale',
        pack TEXT DEFAULT '1 dona',
        price INTEGER NOT NULL DEFAULT 0,
        deposit INTEGER NOT NULL DEFAULT 0,
        stock INTEGER NOT NULL DEFAULT 0,
        unit TEXT DEFAULT 'dona',
        image TEXT DEFAULT '',
        description TEXT DEFAULT '',
        description_ru TEXT DEFAULT '',
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        telegram_user_id TEXT,
        customer_name TEXT DEFAULT '',
        phone TEXT DEFAULT '',
        address TEXT DEFAULT '',
        lat REAL,
        lng REAL,
        delivery_type TEXT DEFAULT 'delivery',
        payment_type TEXT DEFAULT 'cash',
        sale_items TEXT NOT NULL DEFAULT '[]',
        rental_items TEXT NOT NULL DEFAULT '[]',
        sale_total INTEGER NOT NULL DEFAULT 0,
        rental_total INTEGER NOT NULL DEFAULT 0,
        deposit_total INTEGER NOT NULL DEFAULT 0,
        discount_percent REAL NOT NULL DEFAULT 0,
        discount_amount INTEGER NOT NULL DEFAULT 0,
        delivery_fee INTEGER NOT NULL DEFAULT 0,
        grand_total INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'Yangi',
        notes TEXT DEFAULT '',
        source TEXT DEFAULT 'webapp',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS consultations (
        id TEXT PRIMARY KEY,
        telegram_user_id TEXT,
        customer_name TEXT DEFAULT '',
        phone TEXT DEFAULT '',
        text TEXT DEFAULT '',
        photo_file_id TEXT DEFAULT '',
        status TEXT NOT NULL DEFAULT 'Yangi',
        admin_reply TEXT DEFAULT '',
        replied_by TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        replied_at TEXT
      );

      CREATE TABLE IF NOT EXISTS admin_message_map (
        chat_id TEXT NOT NULL,
        message_id INTEGER NOT NULL,
        kind TEXT NOT NULL,
        ref_id TEXT NOT NULL,
        telegram_user_id TEXT,
        created_at TEXT NOT NULL,
        PRIMARY KEY (chat_id, message_id)
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS web_auth_sessions (
        nonce TEXT PRIMARY KEY,
        status TEXT NOT NULL DEFAULT 'pending',
        telegram_id TEXT DEFAULT '',
        first_name TEXT DEFAULT '',
        username TEXT DEFAULT '',
        token TEXT DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS bot_states (
        bot_kind TEXT NOT NULL,
        user_id TEXT NOT NULL,
        state_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (bot_kind, user_id)
      );
    `);

    // Safe additive migrations for existing databases
    const userCols = this.db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
    if (!userCols.includes('discount_used')) {
      this.db.exec('ALTER TABLE users ADD COLUMN discount_used INTEGER NOT NULL DEFAULT 0;');
    }
    if (!userCols.includes('discount_used_order_id')) {
      this.db.exec("ALTER TABLE users ADD COLUMN discount_used_order_id TEXT DEFAULT '';");
    }
  }

  seedDefaults() {
    const now = new Date().toISOString();
    const countRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM products').get();
    if (!countRow || Number(countRow.cnt) === 0) {
      const stmt = this.db.prepare(`
        INSERT INTO products (id, name, name_ru, category, mode, pack, price, deposit, stock, unit, image, description, description_ru, active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      `);
      for (const p of DEFAULT_PRODUCTS) {
        stmt.run(
          p.id,
          p.name,
          p.name_ru || '',
          p.category,
          p.mode,
          p.pack,
          p.price,
          p.deposit || 0,
          p.stock || 0,
          p.unit || 'dona',
          p.image || '',
          p.description || '',
          p.description_ru || '',
          now,
          now
        );
      }
    }

    if (!this.getSetting('layout')) {
      this.setSetting('layout', DEFAULT_LAYOUT);
    }
    if (!this.getSetting('rental_terms')) {
      this.setSetting('rental_terms', DEFAULT_RENTAL_TERMS);
    }
  }

  // ---------- Settings ----------
  getSetting(key) {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    if (!row) return null;
    try {
      return JSON.parse(row.value);
    } catch {
      return null;
    }
  }

  setSetting(key, value) {
    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO settings (key, value, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
      `)
      .run(key, JSON.stringify(value), now);
    return value;
  }

  getLayout() {
    return this.getSetting('layout') || DEFAULT_LAYOUT;
  }

  saveLayout(patch) {
    const current = this.getLayout();
    const next = {
      ...current,
      ...patch,
      version: Number(current.version || 1) + 1,
      status: patch.status === 'draft' ? 'draft' : 'published'
    };
    return this.setSetting('layout', next);
  }

  getRentalTerms() {
    return this.getSetting('rental_terms') || DEFAULT_RENTAL_TERMS;
  }

  saveRentalTerms(patch) {
    const current = this.getRentalTerms();
    const next = {
      uz: typeof patch.uz === 'string' ? patch.uz : current.uz,
      ru: typeof patch.ru === 'string' ? patch.ru : current.ru
    };
    return this.setSetting('rental_terms', next);
  }

  // ---------- Users ----------
  _formatUser(row) {
    if (!row) return null;
    const tgSubscribed = Boolean(row.tg_subscribed);
    const instagramVerified = Boolean(row.instagram_verified);
    const discountUsed = Boolean(row.discount_used);
    return {
      telegramId: row.telegram_id,
      lang: row.lang || 'uz',
      firstName: row.first_name || '',
      username: row.username || '',
      phone: row.phone || '',
      address: row.address || '',
      lat: row.lat ?? null,
      lng: row.lng ?? null,
      tgSubscribed,
      instagramUsername: row.instagram_username || '',
      instagramVerified,
      discountUsed,
      discountUsedOrderId: row.discount_used_order_id || '',
      discountEligible: tgSubscribed && instagramVerified && !discountUsed,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  getUser(telegramId) {
    if (!telegramId) return null;
    const row = this.db
      .prepare('SELECT * FROM users WHERE telegram_id = ?')
      .get(String(telegramId));
    return this._formatUser(row);
  }

  upsertUser(telegramId, fields = {}) {
    const id = String(telegramId);
    const now = new Date().toISOString();
    const existing = this.getUser(id);
    if (!existing) {
      this.db
        .prepare(`
          INSERT INTO users (telegram_id, lang, first_name, username, phone, address, lat, lng, tg_subscribed, instagram_username, instagram_verified, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          id,
          fields.lang || 'uz',
          fields.firstName || '',
          fields.username || '',
          fields.phone || '',
          fields.address || '',
          fields.lat ?? null,
          fields.lng ?? null,
          fields.tgSubscribed ? 1 : 0,
          fields.instagramUsername || '',
          fields.instagramVerified ? 1 : 0,
          now,
          now
        );
    } else {
      this.db
        .prepare(`
          UPDATE users SET
            lang = ?,
            first_name = ?,
            username = ?,
            phone = ?,
            address = ?,
            lat = ?,
            lng = ?,
            tg_subscribed = ?,
            instagram_username = ?,
            instagram_verified = ?,
            updated_at = ?
          WHERE telegram_id = ?
        `)
        .run(
          fields.lang !== undefined ? fields.lang : existing.lang,
          fields.firstName !== undefined ? fields.firstName : existing.firstName,
          fields.username !== undefined ? fields.username : existing.username,
          fields.phone !== undefined ? fields.phone : existing.phone,
          fields.address !== undefined ? fields.address : existing.address,
          fields.lat !== undefined ? fields.lat : existing.lat,
          fields.lng !== undefined ? fields.lng : existing.lng,
          fields.tgSubscribed !== undefined ? (fields.tgSubscribed ? 1 : 0) : existing.tgSubscribed ? 1 : 0,
          fields.instagramUsername !== undefined ? fields.instagramUsername : existing.instagramUsername,
          fields.instagramVerified !== undefined
            ? fields.instagramVerified
              ? 1
              : 0
            : existing.instagramVerified
              ? 1
              : 0,
          now,
          id
        );
    }
    return this.getUser(id);
  }

  listUsers(limit = 200) {
    const rows = this.db
      .prepare('SELECT * FROM users ORDER BY updated_at DESC LIMIT ?')
      .all(Number(limit));
    return rows.map((r) => this._formatUser(r));
  }

  // ---------- Products ----------
  _formatProduct(row) {
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      name_ru: row.name_ru || row.name,
      category: row.category,
      mode: row.mode,
      pack: row.pack,
      price: Number(row.price),
      deposit: Number(row.deposit || 0),
      stock: Number(row.stock || 0),
      unit: row.unit || 'dona',
      image: row.image || '',
      description: row.description || '',
      description_ru: row.description_ru || row.description || '',
      active: Boolean(row.active),
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  listProducts({ category, mode, q, includeInactive = false } = {}) {
    const clauses = [];
    const params = [];
    if (!includeInactive) {
      clauses.push('active = 1');
    }
    if (category && category !== 'all') {
      clauses.push('category = ?');
      params.push(String(category));
    }
    if (mode && mode !== 'all') {
      clauses.push('mode = ?');
      params.push(String(mode));
    }
    if (q) {
      clauses.push('(LOWER(name) LIKE ? OR LOWER(name_ru) LIKE ? OR LOWER(id) LIKE ?)');
      const s = `%${String(q).toLowerCase()}%`;
      params.push(s, s, s);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`SELECT * FROM products ${where} ORDER BY created_at DESC`)
      .all(...params);
    return rows.map((r) => this._formatProduct(r));
  }

  getProduct(id) {
    const row = this.db.prepare('SELECT * FROM products WHERE id = ?').get(String(id));
    return this._formatProduct(row);
  }

  createProduct(data) {
    const now = new Date().toISOString();
    const id = String(data.id || `SKU-${Date.now().toString().slice(-6)}`).trim();
    const mode = data.mode === 'rent' || data.category === 'equipment_rent' ? 'rent' : 'sale';
    this.db
      .prepare(`
        INSERT INTO products (id, name, name_ru, category, mode, pack, price, deposit, stock, unit, image, description, description_ru, active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      `)
      .run(
        id,
        String(data.name || 'Yangi mahsulot'),
        String(data.name_ru || data.name || ''),
        String(data.category || (mode === 'rent' ? 'equipment_rent' : 'fertilizer')),
        mode,
        String(data.pack || (mode === 'rent' ? 'kunlik' : '1 dona')),
        Math.max(0, Number(data.price || 0)),
        Math.max(0, Number(data.deposit || 0)),
        Math.max(0, Number(data.stock ?? 0)),
        String(data.unit || (mode === 'rent' ? 'kun' : 'dona')),
        String(
          data.image ||
            'https://images.unsplash.com/photo-1625246333195-78d9c38ad449?auto=format&fit=crop&w=900&q=80'
        ),
        String(data.description || ''),
        String(data.description_ru || data.description || ''),
        now,
        now
      );
    return this.getProduct(id);
  }

  updateProduct(id, patch) {
    const existing = this.getProduct(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    const category = patch.category !== undefined ? String(patch.category) : existing.category;
    const mode =
      patch.mode !== undefined
        ? patch.mode === 'rent'
          ? 'rent'
          : 'sale'
        : category === 'equipment_rent'
          ? 'rent'
          : existing.mode;
    this.db
      .prepare(`
        UPDATE products SET
          name = ?, name_ru = ?, category = ?, mode = ?, pack = ?,
          price = ?, deposit = ?, stock = ?, unit = ?, image = ?,
          description = ?, description_ru = ?, active = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        patch.name !== undefined ? String(patch.name) : existing.name,
        patch.name_ru !== undefined ? String(patch.name_ru) : existing.name_ru,
        category,
        mode,
        patch.pack !== undefined ? String(patch.pack) : existing.pack,
        patch.price !== undefined ? Math.max(0, Number(patch.price)) : existing.price,
        patch.deposit !== undefined ? Math.max(0, Number(patch.deposit)) : existing.deposit,
        patch.stock !== undefined ? Math.max(0, Number(patch.stock)) : existing.stock,
        patch.unit !== undefined ? String(patch.unit) : existing.unit,
        patch.image !== undefined ? String(patch.image) : existing.image,
        patch.description !== undefined ? String(patch.description) : existing.description,
        patch.description_ru !== undefined ? String(patch.description_ru) : existing.description_ru,
        patch.active !== undefined ? (patch.active ? 1 : 0) : existing.active ? 1 : 0,
        now,
        String(id)
      );
    return this.getProduct(id);
  }

  deleteProduct(id) {
    const res = this.db.prepare('DELETE FROM products WHERE id = ?').run(String(id));
    return res.changes > 0;
  }

  // ---------- Orders ----------
  _formatOrder(row) {
    if (!row) return null;
    let saleItems = [];
    let rentalItems = [];
    try { saleItems = JSON.parse(row.sale_items || '[]'); } catch {}
    try { rentalItems = JSON.parse(row.rental_items || '[]'); } catch {}
    return {
      id: row.id,
      telegramUserId: row.telegram_user_id || null,
      customerName: row.customer_name || '',
      phone: row.phone || '',
      address: row.address || '',
      lat: row.lat ?? null,
      lng: row.lng ?? null,
      deliveryType: row.delivery_type || 'delivery',
      paymentType: row.payment_type || 'cash',
      saleItems,
      rentalItems,
      saleTotal: Number(row.sale_total || 0),
      rentalTotal: Number(row.rental_total || 0),
      depositTotal: Number(row.deposit_total || 0),
      discountPercent: Number(row.discount_percent || 0),
      discountAmount: Number(row.discount_amount || 0),
      deliveryFee: Number(row.delivery_fee || 0),
      grandTotal: Number(row.grand_total || 0),
      status: row.status || 'Yangi',
      notes: row.notes || '',
      source: row.source || 'webapp',
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  generateOrderId() {
    const rand = Math.floor(1000 + Math.random() * 9000);
    const id = `NA-${rand}`;
    const exists = this.db.prepare('SELECT 1 FROM orders WHERE id = ?').get(id);
    if (exists) return `NA-${Date.now().toString().slice(-5)}`;
    return id;
  }

  createOrder(data) {
    const now = new Date().toISOString();
    const id = data.id || this.generateOrderId();

    const saleItems = Array.isArray(data.saleItems) ? data.saleItems : [];
    const rentalItems = Array.isArray(data.rentalItems) ? data.rentalItems : [];

    // Recompute totals authoritatively from products table when IDs exist
    const normalizedSale = saleItems.map((item) => {
      const p = item.id ? this.getProduct(item.id) : null;
      const qty = Math.max(1, Number(item.qty || 1));
      const price = p ? p.price : Math.max(0, Number(item.price || 0));
      return {
        id: item.id || '',
        name: p ? p.name : item.name || 'Mahsulot',
        pack: p ? p.pack : item.pack || '',
        qty,
        price,
        lineTotal: price * qty
      };
    });

    const normalizedRental = rentalItems.map((item) => {
      const p = item.id ? this.getProduct(item.id) : null;
      const qty = Math.max(1, Number(item.qty || 1));
      const days = Math.max(1, Number(item.days || 1));
      const price = p ? p.price : Math.max(0, Number(item.price || 0));
      const deposit = p ? p.deposit : Math.max(0, Number(item.deposit || 0));
      return {
        id: item.id || '',
        name: p ? p.name : item.name || 'Texnika',
        qty,
        days,
        startDate: item.startDate || '',
        price,
        deposit,
        lineTotal: price * days * qty,
        depositLineTotal: deposit * qty
      };
    });

    const saleTotal = normalizedSale.reduce((s, i) => s + i.lineTotal, 0);
    const rentalTotal = normalizedRental.reduce((s, i) => s + i.lineTotal, 0);
    const depositTotal = normalizedRental.reduce((s, i) => s + i.depositLineTotal, 0);

    // 2% discount applies ONLY to sale + rental (NEVER to deposit)
    const user = data.telegramUserId ? this.getUser(data.telegramUserId) : null;
    const discountPercent = user && user.discountEligible ? 2 : 0;
    const discountAmount = Math.round(((saleTotal + rentalTotal) * discountPercent) / 100);
    const deliveryFee = Math.max(0, Number(data.deliveryFee || 0));
    const grandTotal = Math.max(0, saleTotal + rentalTotal - discountAmount + deliveryFee);

    this.db
      .prepare(`
        INSERT INTO orders (
          id, telegram_user_id, customer_name, phone, address, lat, lng,
          delivery_type, payment_type, sale_items, rental_items,
          sale_total, rental_total, deposit_total, discount_percent, discount_amount,
          delivery_fee, grand_total, status, notes, source, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Yangi', ?, ?, ?, ?)
      `)
      .run(
        id,
        data.telegramUserId ? String(data.telegramUserId) : null,
        String(data.customerName || user?.firstName || 'Mijoz'),
        String(data.phone || user?.phone || ''),
        String(data.address || user?.address || ''),
        data.lat ?? user?.lat ?? null,
        data.lng ?? user?.lng ?? null,
        String(data.deliveryType || 'delivery'),
        String(data.paymentType || 'cash'),
        JSON.stringify(normalizedSale),
        JSON.stringify(normalizedRental),
        saleTotal,
        rentalTotal,
        depositTotal,
        discountPercent,
        discountAmount,
        deliveryFee,
        grandTotal,
        String(data.notes || ''),
        String(data.source || 'webapp'),
        now,
        now
      );

    if (data.telegramUserId && discountAmount > 0) {
      this.db
        .prepare('UPDATE users SET discount_used = 1, discount_used_order_id = ?, updated_at = ? WHERE telegram_id = ?')
        .run(id, now, String(data.telegramUserId));
    }

    return this.getOrder(id);
  }

  getOrder(id) {
    const row = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(String(id));
    return this._formatOrder(row);
  }

  listOrders({ telegramUserId, status, limit = 100 } = {}) {
    const clauses = [];
    const params = [];
    if (telegramUserId) {
      clauses.push('telegram_user_id = ?');
      params.push(String(telegramUserId));
    }
    if (status && status !== 'all') {
      clauses.push('status = ?');
      params.push(String(status));
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    params.push(Number(limit));
    const rows = this.db
      .prepare(`SELECT * FROM orders ${where} ORDER BY created_at DESC LIMIT ?`)
      .all(...params);
    return rows.map((r) => this._formatOrder(r));
  }

  updateOrderStatus(id, status) {
    const now = new Date().toISOString();
    const res = this.db
      .prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?')
      .run(String(status), now, String(id));
    if (res.changes === 0) return null;
    return this.getOrder(id);
  }

  // ---------- Consultations ----------
  _formatConsultation(row) {
    if (!row) return null;
    return {
      id: row.id,
      telegramUserId: row.telegram_user_id || null,
      customerName: row.customer_name || '',
      phone: row.phone || '',
      text: row.text || '',
      photoFileId: row.photo_file_id || '',
      status: row.status || 'Yangi',
      adminReply: row.admin_reply || '',
      repliedBy: row.replied_by || '',
      createdAt: row.created_at,
      repliedAt: row.replied_at || null
    };
  }

  createConsultation(data) {
    const now = new Date().toISOString();
    const id = `AG-${Math.floor(1000 + Math.random() * 9000)}`;
    this.db
      .prepare(`
        INSERT INTO consultations (id, telegram_user_id, customer_name, phone, text, photo_file_id, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'Yangi', ?)
      `)
      .run(
        id,
        data.telegramUserId ? String(data.telegramUserId) : null,
        String(data.customerName || 'Mijoz'),
        String(data.phone || ''),
        String(data.text || ''),
        String(data.photoFileId || ''),
        now
      );
    return this.getConsultation(id);
  }

  getConsultation(id) {
    const row = this.db.prepare('SELECT * FROM consultations WHERE id = ?').get(String(id));
    return this._formatConsultation(row);
  }

  listConsultations(limit = 50) {
    const rows = this.db
      .prepare('SELECT * FROM consultations ORDER BY created_at DESC LIMIT ?')
      .all(Number(limit));
    return rows.map((r) => this._formatConsultation(r));
  }

  replyConsultation(id, replyText, repliedBy = '') {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(`
        UPDATE consultations
        SET admin_reply = ?, replied_by = ?, status = 'Javob berildi', replied_at = ?
        WHERE id = ?
      `)
      .run(String(replyText), String(repliedBy), now, String(id));
    if (res.changes === 0) return null;
    return this.getConsultation(id);
  }

  // ---------- Admin reply mapping ----------
  saveMessageMap({ chatId, messageId, kind, refId, telegramUserId }) {
    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT OR REPLACE INTO admin_message_map (chat_id, message_id, kind, ref_id, telegram_user_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      .run(String(chatId), Number(messageId), String(kind), String(refId), String(telegramUserId || ''), now);
  }

  getMessageMap(chatId, messageId) {
    return (
      this.db
        .prepare('SELECT * FROM admin_message_map WHERE chat_id = ? AND message_id = ?')
        .get(String(chatId), Number(messageId)) || null
    );
  }

  // ---------- Stats ----------
  getStats() {
    const orders = this.listOrders({ limit: 1000 });
    const users = this.db.prepare('SELECT COUNT(*) AS cnt FROM users').get();
    const products = this.db.prepare('SELECT COUNT(*) AS cnt FROM products WHERE active = 1').get();
    const pendingConsults = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM consultations WHERE status != 'Javob berildi'")
      .get();

    const activeOrders = orders.filter((o) => o.status !== 'Bekor qilindi');
    return {
      totalOrders: orders.length,
      newOrders: orders.filter((o) => o.status === 'Yangi').length,
      saleRevenue: activeOrders.reduce((s, o) => s + o.saleTotal, 0),
      rentalRevenue: activeOrders.reduce((s, o) => s + o.rentalTotal, 0),
      depositTotal: activeOrders.reduce((s, o) => s + o.depositTotal, 0),
      discountGiven: activeOrders.reduce((s, o) => s + o.discountAmount, 0),
      totalUsers: Number(users?.cnt || 0),
      totalProducts: Number(products?.cnt || 0),
      pendingConsultations: Number(pendingConsults?.cnt || 0)
    };
  }

  // ---------- Web Auth Sessions ----------
  createWebAuthSession(nonce) {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT OR REPLACE INTO web_auth_sessions (nonce, status, telegram_id, first_name, username, token, created_at)
         VALUES (?, 'pending', '', '', '', '', ?)`
      )
      .run(String(nonce), now);
    return { nonce, status: 'pending', createdAt: now };
  }

  completeWebAuthSession(nonce, user, token) {
    const existing = this.getWebAuthSession(nonce);
    const now = new Date().toISOString();
    if (!existing) {
      this.db
        .prepare(
          `INSERT INTO web_auth_sessions (nonce, status, telegram_id, first_name, username, token, created_at)
           VALUES (?, 'verified', ?, ?, ?, ?, ?)`
        )
        .run(
          String(nonce),
          String(user.id),
          String(user.first_name || ''),
          String(user.username || ''),
          String(token || ''),
          now
        );
      return;
    }
    this.db
      .prepare(
        `UPDATE web_auth_sessions
         SET status = 'verified', telegram_id = ?, first_name = ?, username = ?, token = ?
         WHERE nonce = ?`
      )
      .run(
        String(user.id),
        String(user.first_name || ''),
        String(user.username || ''),
        String(token || ''),
        String(nonce)
      );
  }

  getWebAuthSession(nonce) {
    if (!nonce) return null;
    const row = this.db
      .prepare('SELECT * FROM web_auth_sessions WHERE nonce = ?')
      .get(String(nonce));
    if (!row) return null;
    return {
      nonce: row.nonce,
      status: row.status,
      token: row.token || '',
      user: row.telegram_id
        ? {
            id: Number(row.telegram_id),
            first_name: row.first_name || '',
            username: row.username || ''
          }
        : null,
      createdAt: row.created_at
    };
  }

  // ---------- Persistent Bot States ----------
  getBotState(botKind, userId) {
    if (!userId) return undefined;
    const row = this.db
      .prepare('SELECT state_json FROM bot_states WHERE bot_kind = ? AND user_id = ?')
      .get(String(botKind), String(userId));
    if (!row?.state_json) return undefined;
    try {
      return JSON.parse(row.state_json);
    } catch {
      return undefined;
    }
  }

  setBotState(botKind, userId, value) {
    if (!userId) return;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT OR REPLACE INTO bot_states (bot_kind, user_id, state_json, updated_at)
         VALUES (?, ?, ?, ?)`
      )
      .run(String(botKind), String(userId), JSON.stringify(value), now);
  }

  deleteBotState(botKind, userId) {
    if (!userId) return;
    this.db
      .prepare('DELETE FROM bot_states WHERE bot_kind = ? AND user_id = ?')
      .run(String(botKind), String(userId));
  }
}
