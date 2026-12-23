import crypto from 'crypto';

/**
 * Verifies Telegram WebApp initData using HMAC-SHA256 per Telegram Bot API spec.
 * Returns { user, authDate, tokenKind } if valid, or null if invalid.
 */
export function verifyTelegramInitData(initData, botToken) {
  if (!initData || !botToken) return null;
  let params;
  try {
    params = new URLSearchParams(initData);
  } catch {
    return null;
  }

  const hash = params.get('hash');
  if (!hash) return null;

  params.delete('hash');
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  const secretKey = crypto
    .createHmac('sha256', 'WebAppData')
    .update(botToken)
    .digest();

  const computedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  const hashBuf = Buffer.from(hash, 'hex');
  const computedBuf = Buffer.from(computedHash, 'hex');
  if (hashBuf.length !== computedBuf.length) return null;
  if (!crypto.timingSafeEqual(hashBuf, computedBuf)) return null;

  const userRaw = params.get('user');
  let user = null;
  if (userRaw) {
    try {
      user = JSON.parse(userRaw);
    } catch {
      user = null;
    }
  }
  return {
    user,
    authDate: Number(params.get('auth_date') || 0),
    raw: initData
  };
}

/**
 * Verifies initData against either the Client Bot token or Admin Bot token.
 */
export function verifyInitDataAny(initData, config) {
  if (!initData) return null;
  const fromClient = verifyTelegramInitData(initData, config.clientBotToken);
  if (fromClient) return { ...fromClient, source: 'client_bot' };
  const fromAdmin = verifyTelegramInitData(initData, config.adminBotToken);
  if (fromAdmin) return { ...fromAdmin, source: 'admin_bot' };
  return null;
}
