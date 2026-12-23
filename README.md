# Namuna Agro — Mijoz boti, Admin boti, Web App va Admin panel

Node.js (ES Modules) + Telegraf + Express + SQLite (`sql.js`) asosida qurilgan agro do‘kon va texnika ijarasi tizimi.

## Tuzilishi

- `src/index.js` — Render / VPS uchun ishga tushirish (Express + Telegram botlar polling)
- `src/app.js` — Vercel serverless entrypoint (Express + Telegram webhooklar)
- `src/server.js` — REST API va Web App / Admin panel serveri
- `src/bots/clientBot.js` — Mijoz boti (`BOT_TOKEN`)
- `src/bots/adminBot.js` — Admin boti (`ADMIN_BOT_TOKEN`)
- `src/db/` — SQLite (`sql.js`) repository va boshlang‘ich ma’lumotlar (`seed.js`)
- `public/index.html` — Web App / Mini App (katalog, savat, ijara, buyurtmalar, Telegram orqali kirish)
- `public/admin.html` — Admin panel (`/admin`)

## Ishga tushirish

```bash
npm install
npm start
```

## Vercel’da bot webhooklarini ulash

Deploy’dan so‘ng bir marta `/api/telegram/setup-webhooks` manzilini oching (yoki avtomatik sozlanadi).
