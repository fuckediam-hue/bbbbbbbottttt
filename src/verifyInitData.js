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

export function signWebAuthToken(user, botToken, ttlSeconds = 60 * 60 * 24 * 30) {
  if (!user?.id || !botToken) return '';
  const payload = {
    id: Number(user.id),
    first_name: String(user.first_name || ''),
    username: String(user.username || ''),
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', `WebAuth:${botToken}`)
    .update(encoded)
    .digest('hex');
  return `web.${encoded}.${sig}`;
}

export function verifyWebAuthToken(token, botToken) {
  if (!token || !botToken || !String(token).startsWith('web.')) return null;
  const parts = String(token).split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expected = crypto
    .createHmac('sha256', `WebAuth:${botToken}`)
    .update(encoded)
    .digest('hex');

  const sigBuf = Buffer.from(sig, 'hex');
  const expBuf = Buffer.from(expected, 'hex');
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload?.id) return null;
    if (payload.exp && Math.floor(Date.now() / 1000) > Number(payload.exp)) return null;
    return {
      user: {
        id: Number(payload.id),
        first_name: payload.first_name || '',
        username: payload.username || ''
      },
      authDate: Number(payload.iat || 0),
      raw: token
    };
  } catch {
    return null;
  }
}

/**
 * Verifies initData against either the Client Bot token or Admin Bot token,
 * or verifies a signed web.<payload>.<sig> token issued by the bot.
 */
export function verifyInitDataAny(initData, config) {
  if (!initData) return null;
  if (String(initData).startsWith('web.')) {
    const fromWeb = verifyWebAuthToken(initData, config.clientBotToken);
    if (fromWeb) return { ...fromWeb, source: 'web_auth' };
    return null;
  }
  const fromClient = verifyTelegramInitData(initData, config.clientBotToken);
  if (fromClient) return { ...fromClient, source: 'client_bot' };
  const fromAdmin = verifyTelegramInitData(initData, config.adminBotToken);
  if (fromAdmin) return { ...fromAdmin, source: 'admin_bot' };
  return null;
}
