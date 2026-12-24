import { createHash, timingSafeEqual } from 'node:crypto';

export const WEBHOOK_PATH = '/tg/webhook';
const PAGE = 'https://sarmyn-uz.github.io/dengiz-jangi/';
const BOT_LINK = 'https://t.me/dengiz_jangi_oyin_bot';

const START_TEXT = `<b>Dengiz jangiga xush kelibsiz!</b>

Do‘stingiz bilan ikki kishilik o‘yin:

1. «O‘ynash» tugmasini bosing va xona oching.
2. Havolani do‘stingizga yuboring.
3. Kemalarni joylang va navbat bilan oting.

Nishonga tegsangiz, yana otasiz. Raqibning 10 ta kemasini birinchi bo‘lib cho‘ktirgan yutadi.

Uch kishi bo‘lib, 2 vs 2 jamoa bo‘lib yoki tasodifiy raqib bilan ham o‘ynash mumkin. Sherik topilmasa, Kapitan bilan mashq qiling.`;

const secretFor = (token) => createHash('sha256').update(`webhook:${token}`).digest('hex');

export function validSecret(token, header) {
  const a = Buffer.from(secretFor(token)), b = Buffer.from(String(header ?? ''));
  return a.length === b.length && timingSafeEqual(a, b);
}

// Telegram webhook javobining o'zida bitta metodni bajartirish mumkin, alohida so'rov kerak emas.
export function replyTo(update) {
  const msg = update?.message;
  if (msg?.chat?.type !== 'private' || !msg.text) return null;
  const share = `https://t.me/share/url?url=${encodeURIComponent(BOT_LINK)}&text=${encodeURIComponent('Dengiz jangi o‘ynaymizmi?')}`;
  return {
    method: 'sendPhoto',
    chat_id: msg.chat.id,
    photo: `${PAGE}img/start.jpg`,
    caption: START_TEXT,
    parse_mode: 'HTML',
    reply_markup: {
      inline_keyboard: [
        [{ text: 'O‘ynash', web_app: { url: PAGE } }],
        [{ text: 'Do‘stlarga ulashish', url: share }],
      ],
    },
  };
}

export async function registerWebhook(token, baseUrl) {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: baseUrl + WEBHOOK_PATH, secret_token: secretFor(token), allowed_updates: ['message'] }),
    });
    const { ok, description } = await res.json();
    console.log(`webhook: ${ok ? 'ulandi' : `xato: ${description}`}`);
  } catch (e) {
    console.log(`webhook: xato: ${e.name}`); // manzilda token bor, to'liq xatoni yozmaymiz
  }
}
