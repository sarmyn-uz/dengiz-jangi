# Dengiz jangi

Ikki kishilik Telegram Mini App.

## Lokal ishga tushirish

```
npm install
npm start      # http://localhost:3000
npm test
```

Sinash uchun ikkita brauzer oynasi oching: birida xona oching, ikkinchisida kodni kiriting.

Profil va reytingni lokal sinash: `npm run dev`, so'ng `http://localhost:3000/?dev=1&name=Ali` va
`http://localhost:3000/?dev=2&name=Vali`. Baza `.data/` papkasida bo'ladi, bu kirish faqat `--dev` bilan ishlaydi.

## Tuzilishi

- `docs/` — sahifa (HTML, CSS, JS, Canvas). Yig'ish (build) kerak emas.
- `docs/js/rules.js` — kema joylash qoidalari, server ham shuni ishlatadi.
- `server/game.js` — o'yin mantig'i. `view()` o'yinchiga faqat ko'rishi mumkin bo'lgan holatni beradi.
- `server/captain.js` — kompyuter raqib («Kapitan»). U faqat odam raqib ko'radigan ma'lumotdan foydalanadi, natija yozilmaydi.
- `server/store.js` — profil, statistika va reyting (Postgres). Jadvallar o'zi yaratiladi.
- `server/index.js` — HTTP, WebSocket va xonalar (xotirada saqlanadi).

## Manzillar

- Bot: https://t.me/dengiz_jangi_oyin_bot (Mini App va menyu tugmasi BotFather'da sozlangan)
- Sahifa: https://sarmyn-uz.github.io/dengiz-jangi/ — GitHub Pages, `main` dagi `/docs`, push'dan keyin o'zi yangilanadi
- Server: https://dengiz-jangi.onrender.com — Render (free, Frankfurt)

`server/` yoki `docs/js/rules.js` o'zgarsa, Render'da qo'lda **Manual Deploy → Deploy latest commit** bosing:
repo ochiq havola orqali ulangan, shuning uchun server o'zi yangilanmaydi.

Render'da `BOT_TOKEN` o'zgaruvchisi kerak: server ishga tushganda botning `/start` javobini o'zi ulaydi
(`server/bot.js`) va o'yinchi ismini Telegram imzosi bilan tekshiradi. Tokenni hech qachon kodga yozmang.

`DATABASE_URL` — Postgres (Neon) ulanish manzili, u ham faqat Render'da turadi. Usiz o'yin ishlaydi, lekin
profil va reyting bo'lmaydi.

## Tasodifiy raqib
`find` so'rovi shu rejimdagi ochiq xonani (`room.open`) topadi, bo'lmasa yangisini ochib kutadi. Qidirayotgan sahifa har 5 soniyada `ping` yuboradi; 12 soniya jim qolgan o'yinchi raqib qilib berilmaydi. O'yin do'st bilan o'ynagandek reytingga yoziladi.

## Uch kishilik
`Game(mode, 3)`: navbat aylana bo'ylab, nishonni o'yinchi tanlaydi (`at` — raqib o'rni), tegsa yana otadi. Otishlar hammaga ko'rinadi, radar natijasi faqat uni ishlatganga. Kemalari tugagan yoki chiqib ketgan o'yinchi 3-o'rinni oladi, qolgan ikkisi davom etadi. `fill` bo'sh joylarga kompyuter raqiblarni o'tqazadi (natija yozilmaydi). Reyting alohida: `trio` jadvali, har juftlik natijasi yarim ball beradi.

## 2 vs 2
`Game(mode, 4)`: jamoaga bitta dengiz, eni 10, bo'yi 14 (`TEAM_ROWS`), har kimga 7 ta kema (`TEAM_FLEET`). `game.teams[i]` nishon sifatida oddiy o'yinchi o'rnida turadi. Navbat doim jamoadan jamoaga o'tadi, jamoa ichida sheriklar almashadi. Joylash paytida har bir surish `draft` bo'lib serverga boradi va sherikka ko'rinadi; sherikniki bilan to'qnashsa server `fix` bilan qaytaradi. Kutish xonasida `side` jamoani almashtiradi. Reyting: `team` jadvali; jangni tashlab ketgan odam jamoasi yutsa ham ball olmaydi.

## Arsenal rejimi

Jangdan oldin 15 tangaga to'plam yig'iladi (`docs/js/rules.js`, `WEAPONS`):

- Radar (2): 3×3 joydagi ochilmagan kema kataklarini belgilab ko'rsatadi. Navbatni olmaydi.
- Torpeda (3): tanlangan chetdan suzadi, birinchi kema yoki minada portlaydi, o'tgan kataklari bo'sh deb ochiladi.
- Aviazarba (4): 2×2 joy.
- Qiruvchi (7): 4×2 yoki 2×4 joy, yo'nalishi buriladi.
- Zenit (3, bitta): o'yinchi belgilagan 10×4 joy (to'rt qator). Zarbasi shu joyga tekkan birinchi samolyotni bombasidan oldin urib tushiradi va sarflanadi.
- Mina (1): faqat o'z maydonida, torpedani to'xtatadi. Oddiy o'q ham uni yo'q qiladi.

Torpeda va bombalar tegsa yana otiladi, tegmasa navbat o'tadi. Raqib to'plami va minalari unga ko'rsatilmaydi.

## Reyting

Elo, boshlanishi 1000. Klassik va Arsenal reytinglari alohida (`arsenal` jadvali). Faqat ikkala o'yinchi ham Telegram orqali kirgan o'yinlar yoziladi. Bir juftlik kuniga
5 o'yingacha reyting oladi. 10 ta otishdan oldin tashlab ketilgan o'yin hisoblanmaydi.

## Bepul Render cheklovlari

- 15 daqiqa so'rov bo'lmasa server uxlaydi, uyg'onishi bir daqiqacha. Sahifa buni ko'rsatadi va o'zi ulanadi.
- Server uxlasa yoki yangilansa, ochiq xonalar yo'qoladi.

## Musiqa

`docs/audio/` dagi treklar: leohpaz, [Ocean music pack](https://opengameart.org/content/ocean-music-pack),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). O'zgartirildi: ovoz balandligi tenglashtirilgan,
takrorlash uchun chetlari ulangan va MP3 ga siqilgan. Muallif yozuvini olib tashlamang.
