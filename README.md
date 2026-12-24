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

## Manzillar

- Bot: https://t.me/dengiz_jangi_oyin_bot (Mini App va menyu tugmasi BotFather'da sozlangan)
- Sahifa: https://sarmyn-uz.github.io/dengiz-jangi/ — GitHub Pages, `main` dagi `/docs`, push'dan keyin o'zi yangilanadi
- Server: https://dengiz-jangi.onrender.com — Render (free, Frankfurt)

`server/` yoki `docs/js/rules.js` o'zgarsa, Render'da qo'lda **Manual Deploy → Deploy latest commit** bosing:
repo ochiq havola orqali ulangan, shuning uchun server o'zi yangilanmaydi.

Render'da `BOT_TOKEN` o'zgaruvchisi kerak: server ishga tushganda botning `/start` javobini o'zi ulaydi
(`server/bot.js`) va o'yinchi ismini Telegram imzosi bilan tekshiradi. Tokenni hech qachon kodga yozmang.

## Bepul Render cheklovlari

- 15 daqiqa so'rov bo'lmasa server uxlaydi, uyg'onishi bir daqiqacha. Sahifa buni ko'rsatadi va o'zi ulanadi.
- Server uxlasa yoki yangilansa, ochiq xonalar yo'qoladi.

## Musiqa

`docs/audio/` dagi treklar: leohpaz, [Ocean music pack](https://opengameart.org/content/ocean-music-pack),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). O'zgartirildi: ovoz balandligi tenglashtirilgan,
takrorlash uchun chetlari ulangan va MP3 ga siqilgan. Muallif yozuvini olib tashlamang.
