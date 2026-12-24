import { createHmac, timingSafeEqual } from 'node:crypto';

// Telegram initData imzosini tekshiradi. To'g'ri bo'lsa user obyektini qaytaradi.
export function verifyInitData(initData, botToken, maxAgeSec = 86400) {
  if (!botToken || typeof initData !== 'string' || !initData) return null;
  try {
    const params = new URLSearchParams(initData);
    const hash = Buffer.from(params.get('hash') ?? '', 'hex');
    params.delete('hash');
    const check = [...params].map(([k, v]) => `${k}=${v}`).sort().join('\n');
    const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
    const expected = createHmac('sha256', secret).update(check).digest();
    if (hash.length !== expected.length || !timingSafeEqual(hash, expected)) return null;
    if (Date.now() / 1000 - Number(params.get('auth_date')) > maxAgeSec) return null;
    return JSON.parse(params.get('user'));
  } catch {
    return null;
  }
}
