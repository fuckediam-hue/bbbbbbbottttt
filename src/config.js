import 'dotenv/config';

const parseAdminIds = (raw) =>
  new Set(
    String(raw || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

export function loadConfig() {
  const clientBotToken = process.env.CLIENT_BOT_TOKEN || process.env.BOT_TOKEN || '';
  const adminBotToken = process.env.ADMIN_BOT_TOKEN || '';
  const adminUserIds = parseAdminIds(process.env.ADMIN_USER_IDS);
  const railwayDomain = String(process.env.RAILWAY_PUBLIC_DOMAIN || '').trim();
  const renderUrl = String(process.env.RENDER_EXTERNAL_URL || '').trim();
  const vercelProdUrl = String(process.env.VERCEL_PROJECT_PRODUCTION_URL || '').trim();
  const vercelUrl = String(process.env.VERCEL_URL || '').trim();
  const rawVercelUrl = vercelProdUrl
    ? `https://${vercelProdUrl}`
    : vercelUrl
      ? `https://${vercelUrl}`
      : '';
  const rawAppUrl = String(
    renderUrl ||
      rawVercelUrl ||
      process.env.APP_URL ||
      (railwayDomain ? `https://${railwayDomain}` : '') ||
      ''
  )
    .trim()
    .replace(/\/+$/, '');

  const isLocalUrl = (url) =>
    !url || /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/|$)/i.test(url);

  const defaultDbPath = process.env.VERCEL
    ? '/tmp/namunagro.sqlite'
    : './data/namunagro.sqlite';

  return {
    clientBotToken,
    adminBotToken,
    adminUserIds,
    adminChatId: String(process.env.ADMIN_CHAT_ID || '').trim(),
    adminPasscode: String(process.env.ADMIN_PASSCODE || '').trim(),
    port: Number(process.env.PORT || 3000),
    appUrl: rawAppUrl,
    hasPublicAppUrl: Boolean(rawAppUrl && rawAppUrl.startsWith('https://') && !isLocalUrl(rawAppUrl)),
    dbPath: process.env.DB_PATH || defaultDbPath,
    telegramChannel: process.env.TELEGRAM_CHANNEL || '@namuna_agro_N2',
    telegramChannelUrl: process.env.TELEGRAM_CHANNEL_URL || 'https://t.me/namuna_agro_N2',
    instagramUrl:
      process.env.INSTAGRAM_URL || 'https://www.instagram.com/namuna_agro_n?lqvp=bXl3MGM2bTVheTl6',
    phone: process.env.PHONE || '+998 95 141 29 20',
    googleMapsUrl: process.env.GOOGLE_MAPS_URL || 'https://maps.app.goo.gl/fPx5DxJCTvbnS1w6A',
    isAdmin(userId) {
      return userId !== undefined && userId !== null && adminUserIds.has(String(userId));
    },
    getAdminRecipients() {
      const list = [...adminUserIds];
      if (this.adminChatId && !list.includes(this.adminChatId)) {
        list.unshift(this.adminChatId);
      }
      return list;
    }
  };
}
