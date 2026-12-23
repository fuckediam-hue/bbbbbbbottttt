# NamunAgro — Mijoz boti, Admin boti, Mini App va Admin panel

Node.js (ES Modules) + Telegraf + Express + SQLite asosida qurilgan agro do‘kon va texnika ijarasi tizimi:

- **Mijoz boti** — `BOT_TOKEN` (`@namunaagrobot`): katalog, buyurtmalar, ijara shartlari, agronom savollari, 2% chegirma, aloqa.
- **Admin boti** — `ADMIN_BOT_TOKEN` (`@namunasupportbot`): faqat `ADMIN_USER_IDS` uchun; buyurtmalar, agronom savollari, ijara shartlari, texnikalar narxi, statistika, admin panel havolasi.
- **Mini App** — `public/index.html` (Telegram WebApp): katalog va savat, ijara kunlari/sanasi, chegirma, checkout’da telefon va joylashuv so‘rash (`requestContact`, `LocationManager` yoki qo‘lda kiritish), `sendData()` va REST orqali buyurtma. Telegram WebApp skripti lokal `/telegram-web-app.js` dan yuklanadi.
- **Admin panel** — `public/admin.html`, `/admin` manzilida: brauzerda parol (login gate), Telegram WebApp ichida admin `initData` orqali avtomatik kirish; barcha admin API’lar `x-admin-passcode` yoki admin `x-telegram-init-data` bilan himoyalangan.
- **SQLite** — `data/namunagro.db` (repository layer: `src/db.js`).
- **initData tekshiruvi** — HMAC-SHA256 (`src/initData.js`).

## 1. Ishga tushirish

```bash
npm install
# .env faylini to‘ldiring (.env.example dan nusxa oling)
npm start          # terminal ochiq bo‘lishi kerak (lokal rejim)
npm run stop       # fondagi server/tunnelni to‘xtatadi
```

Mini App dizaynini o‘zgartirgandan keyin CSS’ni qayta yig‘ish: `npm run build:css` (`tailwind.config.cjs`, `assets/tailwind.css` → `public/app.css`).

### Public HTTPS Web App rejimi (tavsiya etiladi)

```bash
npm run deploy     # server + HTTPS tunnel (TunnelMole) + Telegram menyu tugmalari
npm run stop       # serverni ham, tunnelni ham to‘xtatadi
```

`npm run deploy` nimalarni bajaradi:

- `TunnelMole` orqali HTTPS tunnel ochadi va tez ishlaydigan public URL oladi (`https://...tunnelmole.net`).
- `.env` dagi `APP_URL` ni shu HTTPS URL ga yangilaydi va serverni shu sozlama bilan qayta ishga tushiradi (`isHttps = true`).
- Telegram Bot API `setChatMenuButton` orqali:
  - `@namunaagrobot` menyu tugmasini `web_app` sifatida `APP_URL/` ga,
  - `@namunasupportbot` menyu tugmasini `web_app` sifatida `APP_URL/admin` ga o‘rnatadi.
- Server va tunnelni nazorat qiladi: uzilsa yoki URL o‘zgarsa avtomatik qayta ishga tushiradi va `APP_URL` + menyu tugmalarini yangilaydi.
- Holat: `logs/public-url.txt` (joriy URL), `logs/deploy.log`, `logs/tunnel.log`, `logs/server.err.log`.
- Tekshirish: `npm run check:public` (joriy public URL orqali `/`, `/app.css`, `/admin`, API va admin himoyasini tekshiradi).

### Doimiy ishlash (autostart + watchdog)

```bash
npm run autostart  # Windows Task Scheduler: logonda + har 5 daqiqada watchdog
npm run watchdog   # sog‘liqni qo‘lda bir marta tekshirish (logs/watchdog.log)
```

- `scripts/ensure-deploy.mjs` lokal server va public URL sog‘lig‘ini tekshiradi; muammo bo‘lsa `deploy --daemon` ni avtomatik qayta ishga tushiradi.
- Task Scheduler vazifasi `NamunaAgroWatchdog` (logonda + har 5 daqiqada) va `scripts/watchdog-launcher.vbs` yashirin rejimda ishlaydi.
- Kompyuter o‘chiq bo‘lmasligi, uxlab qolmasligi va internet uzilmasligi kerak. Tunnel uzilib qayta ulansa, bepul TunnelMole URL’i o‘zgarishi mumkin — supervisor `.env` va ikkala botning menyu tugmasini avtomatik yangilaydi. Foydalanuvchilar uchun doimiy kirish nuqtasi: `https://t.me/namunaagrobot`.
- Haqiqiy 24/7 mustaqil domen uchun loyihani HTTPS hosting/VPS’ga qo‘yib, `.env` dagi `APP_URL` ni o‘sha domenga o‘rnatish kifoya.

> Bot faqat server ishlab turganda javob beradi. Tunnel URL o‘zgarganda Telegram menyu tugmasi supervisor tomonidan yangilanadi.

`.env` asosiy o‘zgaruvchilari:

| O‘zgaruvchi | Tavsif |
|---|---|
| `BOT_TOKEN` | Mijoz bot tokeni (BotFather) |
| `ADMIN_BOT_TOKEN` | Admin bot tokeni (BotFather) |
| `ADMIN_USER_IDS` | Admin Telegram ID’lari, vergul bilan (masalan `7737948394,7638239133`) |
| `ADMIN_PASSCODE` | Admin panel va admin API’lar paroli (productionda albatta o‘zgartiring) |
| `PORT` | HTTP port (default `3000`) |
| `APP_URL` | Tashqi manzil. **Mini App web_app tugmasi uchun HTTPS shart**; `http://localhost:3000` bo‘lsa bot oddiy URL tugma qo‘yadi |
| `BOT_USERNAME` | Mijoz bot username’i (`@` belgisisiz) |
| `TELEGRAM_CHANNEL_USERNAME` | Kanal username’i (`@` belgisisiz, `namuna_agro_N2`) |
| `TELEGRAM_GROUP_USERNAME` | Guruh username’i (`namuna_agro_N2`) |
| `INSTAGRAM_USERNAME` / `INSTAGRAM_URL` | Instagram hisobi |
| `PHONE` | Aloqa telefoni (`+998 95 141 29 20`) |
| `MAPS_URL` | Google Maps havolasi |
| `ADMIN_CHAT_ID` | Bo‘sh bo‘lsa bildirishnomalar barcha `ADMIN_USER_IDS` ga yuboriladi; to‘ldirilsa faqat shu chatga |

## 2. Telegram’da majburiy sozlashlar

1. **`@namunaagrobot` botini `@namuna_agro_N2` kanaliga ADMIN qilib qo‘shing.**
   Kanal obunasini tekshirish `getChatMember` orqali ishlaydi; bot kanal admini bo‘lmasa Telegram
   `Bad Request: member list is inaccessible` qaytaradi va mijoz hech qachon Telegram obunasini
   tasdiqlangan deb hisoblamaydi (2% chegirma ishlamaydi).
2. **Mini App uchun HTTPS:** `APP_URL` https manzil bo‘lishi kerak (masalan, tunnel yoki server domeni).
   BotFather’da `/setmenubutton` yoki `/newapp` orqali WebApp URL sifatida `APP_URL` ni ko‘rsating.
   `APP_URL` http bo‘lsa, bot menyuda katalog tugmasini oddiy URL sifatida yuboradi; brauzerda
   ochilganda Telegram `initData` bo‘lmaydi, shuning uchun buyurtma berish ishlamaydi.
3. **Admin bot:** `ADMIN_USER_IDS` dagi har bir admin `@namunasupportbot` ga `/start` yozishi kerak —
   shundan keyin buyurtma/savol bildirishnomalari va boshqaruv tugmalari shu chatga keladi.
4. **Admin panel:** `APP_URL/admin` (yoki localda `http://localhost:3000/admin`). Parol — `ADMIN_PASSCODE`.

## 3. Mijoz boti

- `/start` — til tanlash (UZ/RU) (birinchi marta), keyin asosiy menyu.
- Asosiy reply menyu (skrinshotdagidek):
  - `🌿 Katalog & Ijara (Web)` — Mini App (HTTPS bo‘lsa `web_app`, aks holda `url`).
  - `🛒 Buyurtmalarim` — oxirgi buyurtmalar va holatlari.
  - `🚜 Ijara shartlari` — UZ/RU ijara shartlari (admin tahrirlaydi).
  - `👨‍🌾 Agronomga savol` — matn va/yoki rasm (eng katta `file_size` li rasm `file_id` si olinadi) admin botiga yuboriladi.
  - `🎁 2% Chegirma` — Telegram kanal + Instagram holati, kanal/Instagram havolalari, `🔄 Holatni tekshirish` va `📸 Instagram username yuborish`.
  - `📞 Aloqa` — telefon, guruh, Instagram, Google Maps.
- `/order` — bot orqali buyurtma uchun **telefon** (`request_contact`) va **manzil** (`request_location` yoki matn) saqlashning eski usuli; `❌ Bekor qilish` bilan bekor qilinadi. Mini App’da esa telefon va manzil **checkout ichida** so‘raladi (botga qaytish shart emas).
- `/language` — tilni almashtirish; `/help`, `/cancel`.
- Agronom javobi va buyurtma holati o‘zgarganda mijozga shu bot orqali xabar boradi.
- `web_app_data` (Mini App `sendData()`) `webapp_data` jadvaliga yoziladi va tasdiq javob qaytaradi.

### 2% chegirma mantiqi

- Chegirma faqat **sotuv + ijara** summasiga qo‘llanadi; **garov (depozit)**, yetkazish narxi hisobga olinmaydi.
- Shartlar ikkalasi bajarilganda: (1) mijoz `@namuna_agro_N2` kanaliga a’zo (`getChatMember`), (2) Instagram username admin tomonidan tasdiqlangan (`approved_instagram_users`).
- Admin tasdiqlashi: admin botda `✅ Tasdiqlash` inline tugmasi yoki `/ig <username>`. Tasdiqlangach foydalanuvchiga xabar boradi.

## 4. Admin boti (faqat `ADMIN_USER_IDS`)

- `/start` — menyu: `📦 Buyurtmalar`, `👨‍🌾 Agronom savollari`, `🚜 Ijara shartlari`, `💰 Texnikalar narxi`, `🛍 Katalog`, `🎁 Chegirma`, `📊 Statistika`, `🖥 Admin panel`.
- Buyurtmalar: ro‘yxat → `📋 #NA-...` tugmasi → batafsil ma’lumot + holat tugmalari. Yangi buyurtma bildirishnomasi va buyurtma kartasida manzil **xaritada ochiladigan havola** (`🗺 Xaritada ochish`) bilan keladi. Holat o‘zgarsa mijozga avtomatik xabar yuboriladi.
- Agronom savollari: ro‘yxat → savol egasiga matn yoki rasm bilan javob yuborish; javob `consultations.answer` ga yoziladi. Bildirishnomaga reply qilish orqali ham javob berish mumkin.
- Ijara shartlari: UZ va RU ni bot ichida tahrirlash; `/rentaluz <matn>`, `/rentalru <matn>`.
- Texnikalar narxi: kunlik narx va garov; `/tech <kunlik> <garov>`.
- Katalog va Mini App ma’lumotlari bot orqali:
  - `🛍 Katalog` / `/catalog` — mahsulotlar ro‘yxati; mahsulotni tanlab narx, nom, ombor, garovni tahrirlash yoki o‘chirish; `➕ Yangi mahsulot` wizard (nom → narx → turi → garov/kategoriya).
  - `/addproduct Nomi | kategoriya | turi | narx | garov | o‘ram` — yangi mahsulot qo‘shish.
  - `/setprice <ID> <narx>`, `/delproduct <ID>`.
  - `🎁 Chegirma` / `/discount <foiz>` — 2% chegirma foizini sozlash (sotuv + ijara summasiga, garovga emas).
  - `/hero <sarlavha>` — Mini App hero sarlavhasini o‘zgartirish.
- Buyruqlar: `/stats`, `/id`, `/ig <username>`, `/order <ID>`, `/discount`, `/catalog`, `/addproduct`, `/setprice`, `/delproduct`, `/hero`, `/cancel`.
- Admin panel: `🖥 Admin panel` → HTTPS rejimda `web_app` tugmasi (`APP_URL/admin`). Admin bot ichidan ochilganda `initData` `ADMIN_USER_IDS` bo‘yicha avtomatik kiritiladi; brauzerda `ADMIN_PASSCODE` so‘raladi.

Buyurtma holatlari: `Yangi`, `Tasdiqlangan`, `Tayyorlanmoqda`, `Yetkazilmoqda`, `Yetkazildi`, `Bekor qilindi`.

## 5. REST API

Auth:
- `x-telegram-init-data` — Telegram WebApp `initData` (HMAC-SHA256 tekshiriladi).
- `x-admin-passcode` — `ADMIN_PASSCODE` (admin API’lari va `PUT /api/layout`, `PUT /api/settings/rental-terms` uchun).

Public:
- `GET /api/bootstrap` — `{ products, layout, settings, links }`
- `GET /api/products?category=&mode=&q=`
- `GET /api/layout`
- `GET /api/settings/rental-terms` — `{ uz, ru }`
- `GET /` — Mini App; `GET /admin` — admin panel (login gate), `/admin.html` → `/admin` ga redirect

Telegram foydalanuvchisi (`x-telegram-init-data`):
- `POST /api/verify-init` — `{ initData }` tekshirish
- `GET /api/subscription-status` — `{ telegram, instagram, discountPercent, subscribed }`
- `GET /api/me/contact` — saqlangan `{ phone, location, mapUrl }`
- `PUT /api/me/contact` — `{ phone?, location? }` (telefon normalizatsiya qilinadi; koordinatalar `lat,lon` ko‘rinishida saqlanadi; manzil uchun `mapUrl` qaytadi)
- `POST /api/orders` — `{ saleItems: [{ productId, qty }], rentalItems: [{ productId, days, date }], phone?, location?, deliveryFee? }`. Narxlar va garov **serverda DB dan** olinadi; telefon/manzil body’dan yoki `user_contact` dan olinadi; `#NA-xxxxxx` chek; 201 qaytaradi va adminlarga xarita havolali inline tugmali xabar yuboradi.
- `GET /api/orders/me` — foydalanuvchining buyurtmalari (snake_case DB ustunlari)
- `POST /api/consultations` — `{ text, image_file_id? }` → 201 `{ id }` + adminlarga bildirishnoma
- `POST /api/data` — `sendData()` payloadini `webapp_data` ga yozadi

Admin (`x-admin-passcode` yoki `x-telegram-init-data` — `ADMIN_USER_IDS` dagi foydalanuvchi):
- `GET /api/admin/stats` — buyurtmalar, tushum, garovlar, holatlar, savollar, chegirma olganlar
- `GET /api/admin/orders` — barcha buyurtmalar
- `PATCH /api/admin/orders/:id/status` — `{ status }` (mijozga xabar yuboriladi)
- `GET /api/admin/consultations` — agronom savollari
- `GET /api/admin/products`, `POST /api/admin/products`, `PUT /api/admin/products/:id`, `DELETE /api/admin/products/:id`
- `GET /api/admin/rental-terms`, `PUT /api/admin/rental-terms` — `{ uz?, ru? }`
- `GET /api/admin/tech`, `PUT /api/admin/tech` — `{ dailyRate?, deposit? }`
- `GET /api/admin/discount`, `PUT /api/admin/discount` — `{ discountPercent }`
- `GET /api/admin/layout`, `PUT /api/admin/layout` — layout JSON (versiya oshadi)

Barcha `/api/admin/*` va yozish (PUT/POST/DELETE) admin yo‘nalishlari passcode bo‘lmasa `401` qaytaradi.

## 6. Testlar

```bash
npm test            # smoke (API) + bot-flow (botlar) testlari, har biri toza DB bilan ishlaydi
npm run test:api    # faqat REST API smoke test
npm run test:bot    # faqat bot oqimlari (Telegram mock qilingan)
node scripts/telegram-check.mjs  # real tokenlar, kanal va bot adminligini tekshirish
node scripts/runtime-check.mjs   # serverni 3100-portda ishga tushirib, botlar va HTTP ni tekshirish
```

`runtime-check.mjs` haqiqiy Telegram polling bilan 7 soniya ishlaydi — tugagach jarayonni o‘zi to‘xtatadi.

Testlar `data/namunagro.db` ni o‘chirib qayta yaratadi — production bazasida ishlatmang!
Toza (yangi seed qilingan) baza yaratish uchun: `npm run reset-db`.

## 7. Loyiha tuzilishi

```
src/
  index.js         # kirish nuqtasi: DB, ikkala bot, Express, graceful shutdown
  config.js        # .env → config, havolalar
  db.js            # SQLite sxema, seed (8 mahsulot/texnika), migratsiyalar
  bot.js           # mijoz boti
  adminBot.js      # admin boti
  server.js        # Express REST API + static + /admin
  subscriptions.js # obuna tekshiruvi, chegirma, buyurtma hisob-kitobi
  initData.js      # Telegram initData HMAC-SHA256
  contact.js       # telefon/manzil normalizatsiyasi va Google Maps havolasi
public/
  index.html       # Telegram Mini App
  admin.html       # Admin panel
  telegram-web-app.js # Lokal Telegram WebApp SDK (CDN’siz)
scripts/           # smoke.mjs, bot-flow-test.mjs, telegram-check.mjs, runtime-check.mjs, reset-db.mjs
data/namunagro.db  # SQLite (avtomatik yaratiladi)
```

## 8. Eslatmalar

- `data/namunagro.db` ni o‘chirsangiz, keyingi ishga tushirishda default 8 ta mahsulot/texnika va sozlamalar qayta seed qilinadi.
- Bitta foydalanuvchi uchun bir nechta buyurtma bo‘lishi mumkin; ID’lar `NA-xxxxxx` (6 raqam) formatida.
- `getChatMember` mijoz boti kanalga admin bo‘lgandagina ishlaydi (2-bandga qarang).
- Xavfsizlik: productionda `ADMIN_PASSCODE` ni kuchli parolga almashtiring va `.env` ni hech kimga bermang.
