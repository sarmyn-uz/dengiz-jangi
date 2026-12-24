# Dengiz jangi

Ikki kishilik Telegram Mini App.

## Lokal ishga tushirish

```
npm install
npm start      # http://localhost:3000
npm test
```

Sinash uchun ikkita brauzer oynasi oching: birida xona oching, ikkinchisida kodni kiriting.

## Tuzilishi

- `docs/` — sahifa (HTML, CSS, JS, Canvas). Yig'ish (build) kerak emas.
- `docs/js/rules.js` — kema joylash qoidalari, server ham shuni ishlatadi.
- `server/game.js` — o'yin mantig'i. `view()` o'yinchiga faqat ko'rishi mumkin bo'lgan holatni beradi.
- `server/index.js` — HTTP, WebSocket va xonalar (xotirada saqlanadi).

## Joylashtirish (bepul)

1. **GitHub**: ochiq (public) repo yarating, kodni `main` ga yuklang.
2. **Render** (server): New → Blueprint → shu repo. `BOT_TOKEN` ga BotFather bergan tokenni yozing.
   Tokenni hech qachon kodga yozmang.
3. **`docs/js/config.js`**: `SERVER_URL` ga `wss://<nom>.onrender.com`, `BOT_USERNAME` ga bot nomini yozing.
4. **GitHub Pages** (sahifa): Settings → Pages → Deploy from a branch → `main`, `/docs`.
5. **BotFather**: `/newapp` → botni tanlang → Web App URL: `https://<login>.github.io/<repo>/`.
   Berilgan qisqa nomni `config.js` dagi `APP_NAME` ga yozib, yana push qiling.

## Bepul Render cheklovlari

- 15 daqiqa so'rov bo'lmasa server uxlaydi, uyg'onishi bir daqiqacha. Sahifa buni ko'rsatadi va o'zi ulanadi.
- Server uxlasa yoki yangilansa, ochiq xonalar yo'qoladi.
