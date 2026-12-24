import { CONFIG } from './config.js';
import { FLEET, randomFleet } from './rules.js';
import { ship as drawShip } from './sketch.js';
import { Board, scene } from './board.js';
import { hero, compass } from './scenes.js';
import { Net } from './net.js';
import * as sound from './sound.js';

const $ = (id) => document.getElementById(id);
const tg = window.Telegram?.WebApp;
const inTelegram = !!tg?.initData;

// ---------- Telegram ----------
if (inTelegram) {
  tg.ready();
  tg.expand();
  const can = (v) => tg.isVersionAtLeast(v);
  if (can('6.1')) { tg.setHeaderColor('#e8ebe6'); tg.setBackgroundColor('#e8ebe6'); }
  if (can('7.7')) tg.disableVerticalSwipes(); // kemani surganda ilova yopilib ketmasin
  const size = () => document.documentElement.style.setProperty('--vh', `${tg.viewportStableHeight || innerHeight}px`);
  tg.onEvent('viewportChanged', size);
  size();
}
const buzz = (kind) => {
  if (!inTelegram || !tg.isVersionAtLeast('6.1')) return;
  if (kind === 'win' || kind === 'lose') tg.HapticFeedback.notificationOccurred(kind === 'win' ? 'success' : 'error');
  else tg.HapticFeedback.impactOccurred(kind);
};

// ---------- holat ----------
// Oddiy brauzerda har bir oyna alohida o'yinchi (ikki oynada sinash uchun).
const store = inTelegram ? localStorage : sessionStorage;
const linkCode = (tg?.initDataUnsafe?.start_param || new URLSearchParams(location.search).get('room') || '').toUpperCase();
let session = JSON.parse(store.getItem('dj-session') || 'null'); // { code, token }
let pending = null; // ulanish tiklangach yuboriladigan so'rov
let state = null; // ekranda ko'rsatilgan oxirgi holat
let queue = Promise.resolve();
let epoch = 0; // xona almashsa eski animatsiyalar bekor bo'ladi

const saveSession = (s) => {
  session = s;
  if (s) store.setItem('dj-session', JSON.stringify(s));
  else store.removeItem('dj-session');
};
const hello = (m) => ({ ...m, name: tg?.initDataUnsafe?.user?.first_name, initData: tg?.initData || undefined });

if (/^[A-Z0-9]{6}$/.test(linkCode) && session?.code !== linkCode) {
  saveSession(null);
  pending = hello({ t: 'join', code: linkCode });
}

// ---------- ekranlar ----------
const foeBoard = new Board($('foeBoard'), { base: '#3a5563', deep: '16,34,46', light: '134,164,172' });
const myBoard = new Board($('myBoard'), { base: '#64909a', deep: '30,66,80', light: '196,217,215' });
const placeBoard = new Board($('placeBoard'), { base: '#64909a', deep: '30,66,80', light: '196,217,215' });
scene($('hero'), hero);
scene($('radar'), compass);

let screen = 'home';
function show(name) {
  if (screen !== name) scrollTo(0, 0);
  screen = document.body.dataset.screen = name;
  if (!inTelegram || !tg.isVersionAtLeast('6.2')) return;
  if (name === 'home') { tg.BackButton.hide(); tg.disableClosingConfirmation(); }
  else {
    tg.BackButton.show();
    if (name === 'waiting') tg.disableClosingConfirmation();
    else tg.enableClosingConfirmation();
  }
}

let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').hidden = true), 3500);
}

function goHome() {
  epoch++;
  saveSession(null);
  state = pending = null;
  $('confirm').close();
  show('home');
}

// ---------- tarmoq ----------
const net = new Net({
  onOpen() {
    if (session) net.send({ t: 'resume', ...session });
    else if (pending) net.send(pending);
  },
  onStatus(ok) {
    $('net').hidden = ok;
    $('net').textContent = state ? 'Aloqa uzildi, qayta ulanyapmiz…' : 'Server uyg‘onyapti, bir daqiqacha kuting…';
  },
  onMessage(m) {
    if (m.t === 'joined') {
      pending = null;
      saveSession({ code: m.code, token: m.token });
    } else if (m.t === 'state') {
      if (session?.code !== m.code) return;
      const mine = epoch;
      queue = queue.then(() => mine === epoch && render(m)).catch(console.error);
    } else if (m.t === 'error') onError(m.code);
  },
});

function onError(code) {
  if (code === 'no_session') {
    const was = session?.code;
    goHome();
    if (was && was === linkCode) request({ t: 'join', code: linkCode });
    else toast('Avvalgi xona yopilgan.');
    return;
  }
  goHome();
  toast({
    no_room: 'Bunday xona yo‘q. Kodni tekshiring yoki yangi xona oching.',
    full: 'Bu xonada ikki kishi o‘ynayapti. O‘zingiz xona oching.',
    busy: 'Server to‘lib ketdi. Birozdan keyin urinib ko‘ring.',
    replaced: 'O‘yin boshqa oynada ochildi.',
  }[code] ?? 'Xatolik yuz berdi. Qayta urinib ko‘ring.');
}

function request(m) {
  pending = hello(m);
  net.send(pending); // ulanmagan bo'lsa onOpen yuboradi
}

// ---------- holatni ko'rsatish ----------
async function render(s) {
  const prev = state;
  const mine = epoch;
  const fresh = s.last && prev?.last?.no !== s.last.no && prev?.phase === 'battle';
  state = s;

  if (s.phase === 'waiting') {
    $('roomCode').textContent = s.code;
    if (prev && prev.phase !== 'waiting') toast('Raqib chiqib ketdi. Boshqa do‘stingizni chaqiring.');
    return show('waiting');
  }
  if (s.phase === 'placing') return renderPlacing(s, prev);

  if (screen !== 'battle') {
    show('battle');
    $('toast').hidden = true;
    foeBoard.set({ lastShot: null, effects: [] });
    myBoard.set({ lastShot: null, effects: [] });
  }
  if (fresh) {
    const atFoe = s.last.by === 'me';
    const board = atFoe ? foeBoard : myBoard;
    foeBoard.set({ mode: 'view', aim: null });
    sound.play('fire');
    // Raqibning qolgan kemalari portlashdan keyin ochiladi.
    const ships = atFoe ? s.foe.ships.filter((x) => x.sunk) : s.me.ships;
    await board.strike(s.last, { shots: (atFoe ? s.foe : s.me).shots, ships }, () => {
      sound.play(s.last.result);
      buzz(s.last.result === 'miss' ? 'light' : 'heavy');
      $('status').textContent = { miss: 'Suvga tushdi', hit: 'Nishonga tegdi', sunk: 'Kema cho‘kdi' }[s.last.result];
    });
    if (mine !== epoch) return;
  }
  renderBattle(s, prev);
}

function renderPlacing(s, prev) {
  if (screen !== 'placing' || prev?.phase !== 'placing') {
    placeBoard.set({ ships: s.me.ships ?? randomFleet(), drag: null });
    show('placing');
    if (prev?.phase === 'waiting') { sound.play('pick'); buzz('medium'); }
  }
  const ready = s.me.ready;
  placeBoard.mode = ready ? 'view' : 'place';
  $('placeButtons').hidden = ready;
  $('placeTitle').textContent = ready ? 'Tayyorsiz!' : 'Kemalarni joylang';
  $('placeHint').textContent = !s.foe.online ? `${s.foe.name} aloqada emas, kutyapmiz…`
    : ready ? `${s.foe.name} kemalarini joylayapti…`
    : s.foe.ready ? `${s.foe.name} tayyor, sizni kutyapti.`
    : 'Suring yoki burish uchun ustiga bosing.';
}

function renderBattle(s, prev) {
  const myTurn = s.turn === 'me';
  const over = s.phase === 'finished';
  foeBoard.set({ ships: s.foe.ships, shots: s.foe.shots, mode: myTurn ? 'aim' : 'view' });
  myBoard.set({ ships: s.me.ships, shots: s.me.shots });
  $('foeBoard').classList.toggle('idle', !myTurn && !over);

  const won = s.winner === 'me';
  const status = $('status');
  status.className = 'status' + (over ? (won ? ' mine' : ' bad') : myTurn ? ' mine' : '');
  status.textContent = over
    ? (won ? (s.reason === 'left' ? 'Raqib qochdi, yutdingiz!' : 'Siz yutdingiz!') : 'Siz yutqazdingiz')
    : !s.foe.online ? 'Raqib aloqada emas…'
    : myTurn ? 'Sizning navbatingiz' : 'Raqib nishonga olyapti…';

  $('foeName').textContent = s.foe.name;
  $('fleetBox').hidden = over;
  $('resultBox').hidden = !over;
  renderFleet(s.foe.ships.filter((x) => x.sunk));

  if (over) {
    $('score').textContent = `${s.me.wins} : ${s.foe.wins}`;
    const btn = $('rematch');
    btn.hidden = s.foe.left;
    btn.disabled = s.me.rematch;
    btn.textContent = s.me.rematch ? 'Raqib kutilyapti…' : s.foe.rematch ? 'Qabul qilish' : 'Yana o‘ynash';
    if (s.foe.rematch && !prev?.foe?.rematch && !s.me.rematch) toast(`${s.foe.name} yana o‘ynamoqchi!`);
    if (s.foe.left && prev?.phase === 'finished' && !prev.foe.left) toast('Raqib chiqib ketdi.');
    if (prev && prev.phase !== 'finished') {
      sound.play(won ? 'win' : 'lose');
      buzz(won ? 'win' : 'lose');
      if (inTelegram && tg.isVersionAtLeast('6.2')) tg.disableClosingConfirmation();
    }
  }
}

function renderFleet(sunk) {
  const dead = {};
  for (const s of sunk) dead[s.len] = (dead[s.len] ?? 0) + 1;
  $('fleet').replaceChildren(...FLEET.map((len) => {
    const pip = document.createElement('canvas');
    const u = 17, d = Math.min(3, devicePixelRatio || 1);
    pip.width = len * u * d;
    pip.height = u * d;
    pip.style.width = `${len * u}px`;
    const c = pip.getContext('2d');
    c.scale(d, d);
    const gone = dead[len]-- > 0;
    drawShip(c, 0, 0, len, true, u, d, gone ? 'sunk' : 'ok');
    pip.className = gone ? 'dead' : '';
    return pip;
  }));
  $('fleet').setAttribute('role', 'img');
  $('fleet').setAttribute('aria-label', `Raqibning ${10 - sunk.length} ta kemasi qoldi`);
}

// ---------- tugmalar ----------
$('create').onclick = () => { request({ t: 'create' }); };
$('joinForm').onsubmit = (e) => {
  e.preventDefault();
  const code = $('code').value.trim().toUpperCase();
  if (code.length !== 6) return toast('Xona kodi 6 ta belgidan iborat.');
  $('code').blur();
  request({ t: 'join', code });
};

function roomLink() {
  if (CONFIG.BOT_USERNAME) {
    const app = CONFIG.APP_NAME ? `/${CONFIG.APP_NAME}` : '';
    return `https://t.me/${CONFIG.BOT_USERNAME}${app}?startapp=${session.code}`;
  }
  return `${location.origin}${location.pathname}?room=${session.code}`;
}
async function copyLink() {
  try {
    await navigator.clipboard.writeText(roomLink());
    toast('Havola nusxalandi.');
  } catch {
    toast(roomLink());
  }
}
$('copy').onclick = copyLink;
$('share').onclick = async () => {
  const text = 'Dengiz jangi o‘ynaymizmi? Kemalarim tayyor!';
  if (inTelegram) {
    tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(roomLink())}&text=${encodeURIComponent(text)}`);
  } else if (navigator.share) {
    try { await navigator.share({ text, url: roomLink() }); } catch { /* foydalanuvchi bekor qildi */ }
  } else copyLink();
};

placeBoard.onPlace = (ok) => {
  if (ok) { sound.play('pick'); buzz('light'); }
  else toast('Bu yerga sig‘maydi: kemalar orasida bo‘sh katak qolsin.');
};
$('shuffle').onclick = () => { placeBoard.set({ ships: randomFleet() }); sound.play('pick'); };
$('ready').onclick = () => {
  if (!net.send({ t: 'place', ships: placeBoard.ships.map(({ x, y, len, h }) => ({ x, y, len, h })) })) toast('Aloqa yo‘q, biroz kuting.');
};
foeBoard.onFire = ({ x, y }) => {
  if (net.send({ t: 'shoot', x, y })) foeBoard.set({ mode: 'view' }); // javob kelguncha qulf
  else toast('Aloqa yo‘q, biroz kuting.');
};
$('rematch').onclick = () => net.send({ t: 'rematch' });

function leave() {
  net.send({ t: 'leave' });
  goHome();
}
function askLeave() {
  if (state?.phase === 'battle') $('confirm').showModal();
  else leave();
}
$('leave').onclick = $('exit').onclick = askLeave;
$('confirm').onclose = () => {
  if ($('confirm').returnValue === 'yes') leave();
  $('confirm').returnValue = '';
};
if (inTelegram && tg.isVersionAtLeast('6.1')) tg.BackButton.onClick(() => screen !== 'home' && askLeave());

const soundUi = () => $('sound').setAttribute('aria-pressed', sound.enabled);
$('sound').onclick = () => { sound.toggle(); soundUi(); };
soundUi();
