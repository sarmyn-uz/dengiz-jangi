import { CONFIG } from './config.js';
import { BADGES, BUDGET, DEFAULT_KIT, FLEET, REACTIONS, REACT_COOLDOWN, SIZE, TEAM_FLEET, WEAPONS, kitCost, layFlak, layMines, randomFleet, rankOf, validKit } from './rules.js';
import { ship as drawShip } from './sketch.js';
import { Board, scene, wait } from './board.js';
import { hero, compass, modeArt } from './scenes.js';
import { face } from './faces.js';
import { badge } from './badges.js';
import { icon } from './weapons.js';
import { Net } from './net.js';
import * as sound from './sound.js';
import * as music from './music.js';

const $ = (id) => document.getElementById(id);
const tg = window.Telegram?.WebApp;
const inTelegram = !!tg?.initData;

// ---------- Telegram ----------
if (inTelegram) {
  tg.ready();
  tg.expand();
  const can = (v) => tg.isVersionAtLeast(v);
  if (can('6.1')) tg.setBackgroundColor('#e8ebe6');
  if (can('7.7')) tg.disableVerticalSwipes(); // kemani surganda ilova yopilib ketmasin
}
if (inTelegram && tg.isVersionAtLeast('8.0')) {
  tg.onEvent('deactivated', () => sound.background(true));
  tg.onEvent('activated', () => sound.background(false));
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
const query = new URLSearchParams(location.search);
// ?dev=1&name=Ali: faqat `npm run dev` serverida ishlaydigan sinov o'yinchisi
const dev = Number(query.get('dev')) || undefined;
let me = null; // profil: faqat Telegram orqali kirganda bo'ladi
const hello = (m) => ({ ...m, name: tg?.initDataUnsafe?.user?.first_name ?? query.get('name') ?? undefined, initData: tg?.initData || undefined });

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

// Telegram sarlavhasi: bosh sahifada shom osmoni, qolganlarida qog'oz rangida
const paintHeader = () => inTelegram && tg.isVersionAtLeast('6.1') && tg.setHeaderColor(screen === 'home' ? '#1b2d3a' : '#e8ebe6');
let screen = 'home';
paintHeader();
function show(name) {
  if (screen !== name) scrollTo(0, 0);
  screen = document.body.dataset.screen = name;
  paintHeader();
  music.play(name === 'battle' ? 'battle' : 'sea');
  if (!inTelegram || !tg.isVersionAtLeast('6.2')) return;
  if (name === 'home') { tg.BackButton.hide(); tg.disableClosingConfirmation(); }
  else {
    tg.BackButton.show();
    if (name === 'waiting') tg.disableClosingConfirmation();
    else if (['kit', 'placing', 'battle'].includes(name)) tg.enableClosingConfirmation();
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
  setReact(false);
  seek(false);
  $('confirm').close();
  show('home');
  if (me) net.send(hello({ t: 'auth', dev })); // o'yindan keyingi reyting
}

// ---------- tarmoq ----------
const net = new Net({
  onOpen() {
    if (inTelegram || dev) net.send(hello({ t: 'auth', dev }));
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
    } else if (m.t === 'react') {
      if (state?.foe && REACTIONS[m.i]) bubble(m.i, false, m.from);
    } else if (m.t === 'me') setMe(m);
    else if (m.t === 'profile') renderProfile(m);
    else if (m.t === 'top') renderTop(m);
    else if (m.t === 'error') onError(m.code);
  },
});

function onError(code) {
  if (code === 'not_saved') return toast('Saqlanmadi. Birozdan keyin urinib ko‘ring.');
  if (code === 'no_session') {
    const was = session?.code;
    const seeking = state?.open && state.phase === 'waiting' && { t: 'find', mode: state.mode, size: state.size };
    goHome();
    if (seeking) request(seeking); // server qayta ishga tushgan: qidiruv davom etadi
    else if (was && was === linkCode) request({ t: 'join', code: linkCode });
    else toast('Avvalgi xona yopilgan.');
    return;
  }
  goHome();
  toast({
    no_room: 'Bunday xona yo‘q. Kodni tekshiring yoki yangi xona oching.',
    full: 'Bu xona to‘lgan. O‘zingiz xona oching.',
    busy: 'Server to‘lib ketdi. Birozdan keyin urinib ko‘ring.',
    replaced: 'O‘yin boshqa oynada ochildi.',
  }[code] ?? 'Xatolik yuz berdi. Qayta urinib ko‘ring.');
}

function request(m) {
  pending = hello(m);
  net.send(pending); // ulanmagan bo'lsa onOpen yuboradi
}

// ---------- uch kishilik: katta maydonda bitta raqib ko'rinadi ----------
let shown = null; // katta maydondagi raqibning o'rni
let picked = null; // o'yinchi o'zi tanlagan nishon
let busy = false; // otish animatsiyasi ketyapti
const trio = (s) => s.size === 3;
const team = (s) => s.size === 4;
// Mendan boshqa hamma: 2 vs 2 da sherik ham.
const others = (s) => (team(s) ? s.crew.filter((p) => p.side !== 'me') : s.foes);
const alive = (f) => f && !f.out && !f.left;
const foeAt = (s, seat) => s.foes.find((f) => f.seat === seat);
const names = (list) => list.map((p) => p.name).join(', ');
// Tanlangan raqib chiqib ketgan bo'lsa, qolgani ko'rsatiladi.
function look(s, ...seats) {
  const f = seats.map((n) => foeAt(s, n)).find(alive) ?? s.foes.find(alive) ?? s.foes[0];
  s.foe = f ?? null;
  if (f?.seat === shown) return;
  shown = f?.seat ?? null;
  foeBoard.set({ lastShot: null, effects: [], aim: null });
}
function renderFoes(s) {
  const over = s.phase === 'finished';
  if (team(s)) return renderTeams(s);
  $('foesBox').hidden = !trio(s) || over;
  if (!trio(s) || over) return;
  $('foesBox').replaceChildren(...s.foes.map((f) => {
    const left = 10 - f.ships.filter((x) => x.sunk).length;
    const note = f.left ? 'Chiqib ketdi' : f.out ? `${f.place}-o‘rin` : !f.online ? 'Aloqada emas' : `${left} ta kema`;
    const b = make('button', `foe${s.turnSeat === f.seat ? ' turn' : ''}${alive(f) ? '' : ' dead'}`, badge(f.avatar ?? 'anchor', 32), make('div', 'who', make('b', '', f.name), make('span', '', note)));
    b.dataset.seat = f.seat;
    b.disabled = !alive(f);
    b.setAttribute('aria-pressed', f.seat === shown);
    b.onclick = () => {
      picked = f.seat;
      if (busy || state !== s) return;
      sound.play('pick');
      look(s, picked);
      renderBattle(s, s);
    };
    return b;
  }));
}

// 2 vs 2: ikki ustun — bizniki va raqibniki, navbatdagi odam hoshiyali.
function renderTeams(s) {
  $('foesBox').hidden = false;
  $('foesBox').replaceChildren(...[['Biz', s.me.left, ['me', 'mate']], ['Raqib', s.foe.left, ['foe']]].map(([title, left, sides]) => make('div', `squad ${sides[0] === 'me' ? 'us' : 'them'}`,
    make('h3', '', title, make('small', '', ` ${left} kema`)),
    ...s.crew.filter((p) => sides.includes(p.side)).map((p) => {
      const note = p.left ? 'ketdi' : !p.online ? 'uzildi' : typeof p.delta === 'number' ? signed(p.delta) : '';
      const el = make('p', `mate${s.turnSeat === p.seat ? ' turn' : ''}${p.left ? ' gone' : ''}`, badge(p.avatar ?? 'anchor', 26), make('b', '', p.side === 'me' ? 'Siz' : p.name), ...(note ? [make('small', '', note)] : []));
      el.dataset.seat = p.seat;
      return el;
    }))));
}

// ---------- holatni ko'rsatish ----------
async function render(s) {
  const prev = state;
  const mine = epoch;
  s.size ??= 2;
  s.foes ??= s.foe ? [s.foe] : [];
  const rows = s.rows ?? SIZE;
  for (const b of [foeBoard, myBoard, placeBoard]) if (b.rows !== rows) b.set({ rows, ships: [], mines: [], flak: null, mate: null, scans: [] });
  document.body.classList.toggle('team', team(s));
  const fresh = s.last && prev?.last?.no !== s.last.no && prev?.phase === 'battle';
  state = s;
  setReact(others(s).some((f) => !f.left));

  if (s.phase === 'waiting') {
    if (prev && prev.phase !== 'waiting') toast(`${s.size > 2 ? 'Bir o‘yinchi' : 'Raqib'} chiqib ketdi. ${s.open ? 'Boshqasini qidiryapmiz.' : 'Boshqa do‘stingizni chaqiring.'}`);
    const three = s.size > 2;
    if (prev?.phase === 'waiting' && others(s).length > others(prev).length) { sound.play('pick'); buzz('light'); }
    $('waitTitle').textContent = three ? (s.open ? (team(s) ? 'O‘yinchilar qidirilyapti' : 'Raqiblar qidirilyapti') : 'Do‘stlaringizni chaqiring') : s.open ? 'Raqib qidirilyapti' : 'Do‘stingizni chaqiring';
    $('crew').hidden = $('fill').hidden = !three;
    $('radar').hidden = three && !s.open;
    $('crew').classList.toggle('pairs', team(s));
    if (team(s)) $('crew').replaceChildren(...renderPairs(s));
    else if (three) $('crew').replaceChildren(...[s.me, ...s.foes, null, null].slice(0, 3).map((p) => (p
      ? make('li', '', badge(p.avatar ?? 'anchor', 48), make('span', '', p.name)) : make('li', 'empty', make('i', ''), make('span', '', 'Bo‘sh joy')))));
    $('roomCode').hidden = $('inviteBox').hidden = s.open;
    $('seekBox').hidden = !s.open;
    if (s.open) { seek(true); return show('waiting'); }
    $('roomCode').textContent = s.code;
    $('waitHint').textContent = three ? `${MODE_NAMES[s.mode]} o‘yini, ${others(s).length + 1}/${s.size} keldi.${team(s) ? ' Narigi jamoaga o‘tish uchun bo‘sh joyni bosing.' : ''}` : `U havolani ochishi bilan ${s.mode === 'arsenal' ? 'Arsenal o‘yini' : 'o‘yin'} boshlanadi.`;
    return show('waiting');
  }
  if (s.open && prev?.phase === 'waiting' && prev.open && s.foe) toast(`${team(s) ? 'O‘yinchilar' : trio(s) ? 'Raqiblar' : 'Raqib'} topildi: ${names(others(s))}`);
  seek(false);
  if (s.phase === 'placing') return renderPlacing(s, prev);

  if (screen !== 'battle') {
    show('battle');
    shown = picked = null;
    if (!team(s)) look(s);
    $('toast').hidden = true;
    if (team(s) && s.phase === 'battle') toast(`Sherigingiz: ${s.mate.name}`);
    if (trio(s) && s.phase === 'battle') toast('Kimga otishni pastdagi kartalardan tanlaysiz.');
    foeBoard.set({ lastShot: null, effects: [], weapon: null });
    myBoard.set({ lastShot: null, effects: [] });
  }
  if (fresh) {
    const target = s.last.to ?? (s.last.by === 'me' ? null : s.me.seat);
    const atFoe = team(s) ? target === 'foe' : trio(s) ? target !== s.me.seat : s.last.by === 'me';
    const shooter = s.last.by === 'me' ? null : others(s).find((f) => f.seat === s.last.from) ?? s.foes[0];
    busy = true;
    if (team(s)) {
      renderTeams({ ...s, turnSeat: s.last.from, me: { ...s.me, left: prev.me.left }, foe: { ...s.foe, left: prev.foe.left } });
      if (shooter) $('status').textContent = `${shooter.name} otdi`;
    } else if (trio(s)) {
      const before = foeAt(prev, target);
      s.foe = foeAt(s, atFoe ? target : shown) ?? s.foes[0];
      if (atFoe && shown !== target) {
        shown = target; // boshqa raqibga otildi: avval uning maydoniga o'tamiz
        foeBoard.set({ ships: before.ships, shots: before.shots, scans: before.scans, mines: [], flak: null, lastShot: null, effects: [], mode: 'view', aim: null });
        renderFoes(s);
        await wait(320);
        if (mine !== epoch) return;
      } else renderFoes(s);
      if (shooter) $('status').textContent = `${shooter.name} otdi`;
    }
    const board = atFoe ? foeBoard : myBoard;
    foeBoard.set({ mode: 'view', aim: null });
    arm(null);
    renderWeapons(s, true);
    if (s.last.weapon) $('status').textContent = !shooter ? WEAPON_INFO[s.last.weapon].name : `${s.size > 2 ? shooter.name : 'Raqib'}: ${WEAPON_INFO[s.last.weapon].name.toLowerCase()}`;
    sound.play(s.last.weapon ?? 'fire');
    // Raqibning qolgan kemalari portlashdan keyin ochiladi.
    const ships = atFoe ? s.foe.ships.filter((x) => x.sunk) : s.me.ships;
    const extra = atFoe ? { scans: s.foe.scans } : { mines: s.me.mines, ...guard(s.me) };
    await board.strike(s.last, { shots: (atFoe ? s.foe : s.me).shots, ships, ...extra }, () => {
      sound.play(s.last.result);
      buzz(s.last.result === 'miss' ? 'light' : 'heavy');
      $('status').textContent = {
        miss: 'Suvga tushdi', hit: 'Nishonga tegdi', sunk: 'Kema cho‘kdi', scan: s.last.count === undefined ? 'Radar ishladi' : `Radar: ${s.last.count} ta kema katagi`, flak: 'Zenit samolyotni urdi',
        mine: s.last.weapon === 'torpedo' ? 'Mina torpedani to‘xtatdi' : 'Mina portladi',
      }[s.last.result];
    });
    busy = false;
    if (mine !== epoch) return;
  }
  renderBattle(s, prev);
}

// Jamoada ikkita zenit bo'lishi mumkin.
const guard = ({ flak = null, flaks }) => (flaks ? { flak: flaks[0] ?? null, mate: flaks[1] ? { ships: [], mines: [], flak: flaks[1] } : null } : { flak, mate: null });

// Kutish xonasida ikki jamoa; narigi jamoadagi bo'sh joy bosilsa, o'sha yoqqa o'tiladi.
function renderPairs(s) {
  return [s.me.team, 1 - s.me.team].flatMap((t) => [0, 1].map((i) => {
    const p = s.crew.filter((q) => q.team === t)[i];
    if (p) return make('li', '', badge(p.avatar ?? 'anchor', 48), make('span', '', p.side === 'me' ? 'Siz' : p.name));
    const label = t === s.me.team ? 'Sherik' : 'Raqib';
    if (s.open || t === s.me.team) return make('li', 'empty', make('i', ''), make('span', '', label));
    const b = make('button', '', make('i', ''), make('span', '', label));
    b.setAttribute('aria-label', 'Narigi jamoaga o‘tish');
    b.onclick = () => { net.send({ t: 'side' }); };
    return make('li', 'empty', b);
  }));
}

// Tasodifiy raqib qidiruvi. Ping serverga "shu yerdaman" deydi: ilova fonda qotsa, raqib berilmaydi.
let seekTimer = null, seekFrom = 0;
function seek(on) {
  if (on === !!seekTimer) return;
  clearInterval(seekTimer);
  seekTimer = null;
  if (!on) return;
  seekFrom = Date.now();
  let n = 0;
  const tick = () => {
    const sec = Math.floor((Date.now() - seekFrom) / 1000);
    const late = sec >= 20;
    $('waitHint').textContent = `${MODE_NAMES[state.mode]} o‘yini, ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` + (late ? (others(state).length ? '. Bo‘sh joyga Kapitan tayyor.' : '. Hozircha hech kim yo‘q, Kapitan esa tayyor.') : '');
    $('seekBot').hidden = !late;
    if (n++ % 5 === 0 && !document.hidden) net.send({ t: 'ping' });
  };
  tick();
  seekTimer = setInterval(tick, 1000);
}

function renderPlacing(s, prev) {
  const arsenal = s.mode === 'arsenal';
  if (!['placing', 'kit'].includes(screen) || prev?.phase !== 'placing') {
    const ships = s.me.ships ?? randomFleet();
    placeBoard.set({ ships, drag: null, mines: s.me.ships ? s.me.mines : [], flak: s.me.ships ? s.me.flak ?? s.me.flaks?.[0] ?? null : null });
    if (arsenal && !s.me.ready) renderKit();
    show(arsenal && !s.me.ready ? 'kit' : 'placing');
    if (prev?.phase === 'waiting') { sound.play('pick'); buzz('medium'); }
  }
  const ready = s.me.ready;
  if (team(s)) {
    if (s.fix && !ready) {
      placeBoard.set({ ships: s.me.ships, mines: s.me.mines, flak: s.me.flaks[0] ?? placeBoard.flak, drag: null });
      toast('Sherigingiz bu joyni band qilib bo‘ldi.');
    }
    placeBoard.set({ mate: { ships: s.mate.ships, mines: s.mate.mines, flak: s.mate.flak } });
  }
  $('editKit').hidden = !arsenal;
  placeBoard.mode = ready ? 'view' : 'place';
  $('placeButtons').hidden = ready;
  $('placeTitle').textContent = ready ? 'Tayyorsiz!' : 'Kemalarni joylang';
  const away = others(s).filter((f) => !f.online), slow = others(s).filter((f) => !f.ready);
  $('placeHint').textContent = away.length ? `${names(away)} aloqada emas, kutyapmiz…`
    : ready ? `${names(slow)} kemalarini joylayapti…`
    : team(s) ? `Och rangdagilar ${s.mate.name}${s.mate.ready ? 'niki, u tayyor' : 'niki'}. Kemalaringizni suring, burish uchun bosing.`
    : arsenal && placeBoard.flak ? 'Zenit yo‘lagini ham suring.'
    : arsenal && placeBoard.mines.length ? 'Kema va minalarni suring, kemani burish uchun bosing.'
    : s.foes.some((f) => f.bot) ? 'Suring yoki burish uchun ustiga bosing. Mashq o‘yini reytingga ta’sir qilmaydi.'
    : !slow.length ? `${trio(s) ? 'Hamma' : s.foe.name} tayyor, sizni kutyapti.`
    : 'Suring yoki burish uchun ustiga bosing.';
}

function renderBattle(s, prev) {
  const myTurn = s.turn === 'me';
  const over = s.phase === 'finished', three = trio(s), four = team(s);
  if (four) {
    renderTeams(s);
    for (const f of others(s)) if (f.left && prev?.crew?.some((p) => p.seat === f.seat && !p.left)) toast(`${f.name} chiqib ketdi.${over ? '' : ' Jang davom etadi.'}`);
  } else if (three) {
    look(s, ...(myTurn ? [picked, shown] : [shown, picked]));
    renderFoes(s);
    for (const f of s.foes) {
      const was = prev && prev !== s && foeAt(prev, f.seat);
      if (!over && was && alive(was) && !alive(f)) toast(f.left ? `${f.name} chiqib ketdi. Jang davom etadi.` : `${f.name} yutqazdi. Ikki kishi qoldi.`);
    }
    if (!over && s.me.out && prev && !prev.me.out) toast('Kemalaringiz tugadi. Jangni kuzating yoki chiqing.');
  } else {
    s.foe = s.foes[0];
    $('foesBox').hidden = true; // oldingi 3 yoki 4 kishilik o'yindan qolmasin
  }
  foeBoard.set({ ships: s.foe.ships, shots: s.foe.shots, mode: myTurn ? 'aim' : 'view', scans: over ? [] : s.foe.scans ?? [], mines: s.foe.mines ?? [], ...guard(s.foe) });
  myBoard.set({ ships: s.me.ships, shots: s.me.shots, mines: s.me.mines ?? [], ...guard(s.me) });
  renderWeapons(s);
  $('foeBoard').classList.toggle('idle', !myTurn && !over);

  const won = s.winner === 'me';
  const status = $('status');
  status.className = 'status' + (over ? (won ? ' mine' : ' bad') : myTurn ? ' mine' : '');
  status.textContent = over
    ? four ? (won ? (s.reason === 'left' ? 'Raqiblar qochdi, yutdingiz!' : 'Jamoangiz yutdi!') : 'Jamoangiz yutqazdi')
    : (won ? (s.reason === 'left' ? (three ? 'Raqiblar qochdi, yutdingiz!' : 'Raqib qochdi, yutdingiz!') : 'Siz yutdingiz!') : three ? `Siz ${s.me.place}-o‘rindasiz` : 'Siz yutqazdingiz')
    : myTurn && (three || four || s.foe.online) ? 'Sizning navbatingiz'
    : three || four ? ((t) => (t.online ? `Navbat: ${t.name}` : `${t.name} aloqada emas…`))(others(s).find((f) => f.seat === s.turnSeat))
    : !s.foe.online ? 'Raqib aloqada emas…' : 'Raqib nishonga olyapti…';

  if (!four) {
    $('foeName').replaceChildren(...(s.foe.avatar ? [badge(s.foe.avatar, 30)] : []), s.foe.name);
    $('foeRank').textContent = s.foe.rating ? `${rankOf(s.foe.rating)}, ${s.foe.rating}` : '';
    $('foeRank').hidden = !s.foe.rating;
    renderFleet(s.foe.ships.filter((x) => x.sunk));
  }
  $('fleetBox').hidden = over || three || four;
  $('resultBox').hidden = !over;

  if (over) {
    music.play('sea');
    $('score').hidden = three || four;
    $('ranks').hidden = !three;
    $('score').textContent = `${s.me.wins} : ${s.foes[0].wins}`;
    if (three) $('ranks').replaceChildren(...[s.me, ...s.foes].sort((a, b) => a.place - b.place).map((p) => make('li', p === s.me ? 'me' : '',
      make('span', '', `${p.place}.`), make('b', '', p.name), ...(typeof p.delta === 'number' ? [make('span', p.delta < 0 ? 'down' : '', signed(p.delta))] : []))));
    const { delta, rating } = s.me;
    $('gain').hidden = three || four || delta === null || delta === undefined;
    $('gain').textContent = `Reyting ${rating} (${signed(delta)})`;
    const btn = $('rematch');
    btn.hidden = others(s).some((f) => f.left);
    btn.disabled = s.me.rematch;
    btn.textContent = s.me.rematch ? (three || four ? 'Kutyapmiz…' : 'Raqib kutilyapti…') : others(s).some((f) => f.rematch) ? 'Qabul qilish' : 'Yana o‘ynash';
    for (const f of others(s)) {
      const was = prev && others(prev).find((p) => p.seat === f.seat);
      if (f.rematch && !was?.rematch && !s.me.rematch && !f.bot) toast(`${f.name} yana o‘ynamoqchi!`);
      if (!four && f.left && prev?.phase === 'finished' && !was.left) toast(`${f.name} chiqib ketdi.`);
    }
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
$('create').onclick = () => { request({ t: 'create', mode, size }); };
$('fill').onclick = () => net.send({ t: 'fill' });
$('find').onclick = () => { request({ t: 'find', mode, size }); };
$('practice').onclick = () => { request({ t: 'practice', mode, size }); };
$('seekBot').onclick = () => {
  if (state.size > 2) net.send({ t: 'fill' }); // topilgan odam qoladi, bo'sh joyga kapitan o'tiradi
  else request({ t: 'practice', mode: state.mode });
};
$('seekStop').onclick = () => askLeave();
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

placeBoard.onPlace = (ok, mine) => {
  if (ok) { sound.play('pick'); buzz('light'); }
  else if (mine) toast('Mina faqat bo‘sh katakka qo‘yiladi.');
  else toast('Bu yerga sig‘maydi: kemalar orasida bo‘sh katak qolsin.');
};
// 2 vs 2: har bir surish sherikka ko'rinadi, to'qnashuvni server hal qiladi.
function sendDraft() {
  if (team(state) && state.phase === 'placing') net.send({ t: 'draft', ships: placeBoard.ships.map(({ x, y, len, h }) => ({ x, y, len, h })), mines: placeBoard.mines, flak: placeBoard.flak });
}
placeBoard.onChange = sendDraft;
$('shuffle').onclick = () => {
  const { rows, mate } = placeBoard, ships = team(state) ? randomFleet(TEAM_FLEET, rows, mate) : randomFleet();
  if (!ships) return toast('Boshqa joylashuv topilmadi, yana bosing.');
  placeBoard.set({ ships, mines: layMines(placeBoard.mines.length, ships, [], rows, mate) });
  sendDraft();
  sound.play('pick');
};

// ---------- arsenal ----------
const WEAPON_INFO = {
  radar: { name: 'Radar', text: '3×3 joyda kemani topadi.', hint: '3×3 joyni tanlang' },
  torpedo: { name: 'Torpeda', text: 'Chetdan suzib, yo‘lidagi birinchi kemaga tegadi.', hint: 'Chetdan yo‘l tanlang' },
  air: { name: 'Aviazarba', text: '2×2 joyni bombalaydi.', hint: '2×2 joyni tanlang' },
  jet: { name: 'Qiruvchi', text: '4×2 joyga zarba, buriladi.' },
  mine: { name: 'Mina', text: 'Torpedani to‘xtatadi.' },
  flak: { name: 'Zenit', text: '10×4 joyni qo‘riqlaydi.' },
};
let kit = JSON.parse(localStorage.getItem('dj-kit') || 'null');
if (kit) kit = { ...Object.fromEntries(Object.keys(WEAPONS).map((w) => [w, 0])), ...kit }; // yangi qurol qo'shilsa eski to'plam saqlanadi
if (!validKit(kit)) kit = { ...DEFAULT_KIT };

function stepper(w) {
  const info = WEAPON_INFO[w];
  const button = (sign, d) => {
    const b = make('button', 'step', sign);
    b.setAttribute('aria-label', `${info.name}: ${d > 0 ? 'qo‘shish' : 'kamaytirish'}`);
    b.disabled = kit[w] + d < 0 || !validKit({ ...kit, [w]: kit[w] + d });
    b.onclick = () => {
      kit = { ...kit, [w]: kit[w] + d };
      localStorage.setItem('dj-kit', JSON.stringify(kit));
      sound.play('pick');
      renderKit();
    };
    return b;
  };
  return make('li', '', icon(w, 46),
    make('div', 'about', make('b', '', info.name, make('small', '', ` ${WEAPONS[w].cost} tanga`)), make('span', '', info.text)),
    make('div', 'steps', button('−', -1), make('b', '', kit[w]), button('+', 1)));
}
function renderKit() {
  $('kitLeft').textContent = `Qolgan tanga: ${BUDGET - kitCost(kit)} / ${BUDGET}`;
  $('kitList').replaceChildren(...Object.keys(WEAPONS).map(stepper));
}
$('kitDone').onclick = () => {
  const { rows, mate } = placeBoard;
  placeBoard.set({ mines: layMines(kit.mine, placeBoard.ships, placeBoard.mines, rows, mate), flak: kit.flak ? placeBoard.flak ?? layFlak(1, rows) : null });
  sendDraft();
  show('placing');
  renderPlacing(state, state);
};
$('editKit').onclick = () => { renderKit(); show('kit'); };

// Qurolni qo'lga olish: keyingi nishon oddiy o'q emas, shu qurol bo'ladi.
function arm(w, flat = true) {
  foeBoard.set({ weapon: w, flat, aim: null });
  for (const b of $('weapons').children) b.setAttribute('aria-pressed', b.dataset.kind === w);
}
function renderWeapons(s, busy = false) {
  const on = s.mode === 'arsenal' && !!s.me.kit;
  document.body.classList.toggle('arsenal', on);
  $('weapons').hidden = !on;
  if (!on) return;
  const usable = !busy && s.turn === 'me';
  if (!usable || !s.me.kit[foeBoard.weapon]) foeBoard.weapon = null;
  $('weapons').replaceChildren(...Object.entries(s.me.kit).map(([w, n]) => {
    const b = make('button', '', icon(w, 36), make('b', '', n));
    b.dataset.kind = w;
    b.disabled = !usable || !n;
    b.setAttribute('aria-label', `${WEAPON_INFO[w].name}, ${n} ta`);
    b.setAttribute('aria-pressed', foeBoard.weapon === w);
    b.onclick = () => {
      // qiruvchi: yotiq, tik, bekor; qolganlari: tanlash, bekor
      const again = foeBoard.weapon === w;
      if (again && w === 'jet' && foeBoard.flat) arm(w, false);
      else arm(again ? null : w);
      b.classList.toggle('up', w === 'jet' && foeBoard.weapon === w && !foeBoard.flat);
      $('status').textContent = !foeBoard.weapon ? 'Sizning navbatingiz' : w === 'jet' ? (foeBoard.flat ? '4×2, burish: yana bosing' : '2×4 joyni tanlang') : WEAPON_INFO[w].hint;
      sound.play('pick');
    };
    return b;
  }));
}
$('ready').onclick = () => {
  if (!net.send({
    t: 'place', ships: placeBoard.ships.map(({ x, y, len, h }) => ({ x, y, len, h })),
    ...(state.mode === 'arsenal' && { kit, mines: placeBoard.mines, flak: placeBoard.flak }),
  })) toast('Aloqa yo‘q, biroz kuting.');
};
foeBoard.onFire = (target) => {
  if (net.send({ t: target.w ? 'use' : 'shoot', ...target, at: state.foe.seat })) foeBoard.set({ mode: 'view' }); // javob kelguncha qulf
  else toast('Aloqa yo‘q, biroz kuting.');
};
$('rematch').onclick = () => net.send({ t: 'rematch' });

// ---------- reaksiyalar ----------
const MOODS = { salute: 'Qoyil', laugh: 'Kulgi', shock: 'Hayrat', angry: 'Jahl', cry: 'Afsus', smug: 'Xotirjam' };
function setReact(on) {
  $('react').hidden = !on;
  if (!on) openTray(false);
}
function openTray(on) {
  $('tray').hidden = !on;
  $('react').setAttribute('aria-expanded', on);
}
// Raqibniki uning maydoni ustida, o'zimizniki kichikroq bo'lib o'z maydonimizda chiqadi.
function bubble(i, mine, from) {
  const early = screen === 'placing' || screen === 'kit';
  const card = !mine && screen === 'battle' && state.size > 2 && document.querySelector(`#foesBox [data-seat="${from}"]`);
  const place = (card || $(screen === 'kit' ? 'kitList' : early ? 'placeBoard' : mine ? 'myBoard' : 'foeBoard')).getBoundingClientRect();
  const el = document.createElement('div');
  document.querySelector(mine ? '.bubble.mine' : card ? `.bubble[data-from="${from}"]` : '.bubble:not(.mine)')?.remove();
  el.className = mine ? 'bubble mine' : card ? 'bubble small' : 'bubble';
  if (card) el.dataset.from = from;
  el.append(face(REACTIONS[i], mine || card ? 58 : 96));
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', MOODS[REACTIONS[i]]);
  el.style.left = `${place.left + (card ? place.width - 38 : place.width / 2)}px`;
  el.style.top = `${place.top + place.height * (card ? 0.5 : mine ? (early ? 0.85 : 0.5) : 0.2)}px`;
  document.body.append(el);
  setTimeout(() => el.remove(), 2000);
  if (!mine) { sound.play('pick'); buzz('light'); }
}
$('tray').append(...REACTIONS.map((mood, i) => {
  const b = document.createElement('button');
  b.append(face(mood, 46));
  b.setAttribute('aria-label', MOODS[mood]);
  b.onclick = () => {
    openTray(false);
    if (!net.send({ t: 'react', i })) return toast('Aloqa yo‘q, biroz kuting.');
    bubble(i, true);
    $('react').disabled = true;
    setTimeout(() => ($('react').disabled = false), REACT_COOLDOWN);
  };
  return b;
}));
$('react').onclick = () => openTray($('tray').hidden);
addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#tray, #react')) openTray(false);
});

// ---------- profil va reyting ----------
const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
const make = (tag, className, ...kids) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.append(...kids);
  return el;
};
const percent = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '0%');

// Bir nechta variantdan bittasi: rejim, odamlar soni, reyting jadvali.
const MODE_NAMES = { classic: 'Klassik', arsenal: 'Arsenal' };
const TABLES = { ...MODE_NAMES, trio: '3 kishi', team: '2 vs 2' };
const SIZES = { 2: '2 kishi', 3: '3 kishi', 4: '2 vs 2' };
function picker(id, options, onPick) {
  $(id).append(...Object.entries(options).map(([key, name]) => {
    const b = make('button', '', name);
    b.dataset.key = key;
    b.setAttribute('role', 'radio');
    b.onclick = () => { onPick(key); };
    return b;
  }));
}
const mark = (id, key) => { for (const b of $(id).children) b.setAttribute('aria-checked', b.dataset.key === String(key)); };
let mode = localStorage.getItem('dj-mode') === 'arsenal' ? 'arsenal' : 'classic';
let size = { 3: 3, 4: 4 }[localStorage.getItem('dj-size')] ?? 2;
let table = mode; // profil va reytingda ochiq turgan jadval
function setMode(m) { mode = m; localStorage.setItem('dj-mode', m); mark('homeMode', m); }
function setSize(n) {
  size = Number(n);
  localStorage.setItem('dj-size', size);
  mark('homeSize', size);
  $('create').textContent = size > 2 ? 'Do‘stlar bilan' : 'Do‘st bilan';
}
function setTable(m) { table = m; mark('cardMode', m); mark('topMode', m); }
picker('homeMode', MODE_NAMES, setMode);
picker('homeSize', SIZES, setSize);
const MODE_TEXT = { classic: 'Faqat to‘plar', arsenal: 'Maxsus qurollar' };
for (const b of $('homeMode').children) b.replaceChildren(modeArt(b.dataset.key), make('b', '', MODE_NAMES[b.dataset.key]), make('span', '', MODE_TEXT[b.dataset.key]));
$('practice').prepend(face('smug', 40));
$('openCode').onclick = () => {
  $('joinForm').hidden = false;
  $('foot').hidden = true;
  $('code').focus();
};
picker('cardMode', TABLES, (m) => { setTable(m); net.send({ t: 'profile', mode: table }); });
picker('topMode', TABLES, (m) => { setTable(m); net.send({ t: 'top', mode: table }); });
setMode(mode);
setSize(size);

let card = null; // profil sahifasida ko'rsatilgan statistika (tanlangan rejimniki)
function setMe({ me: next, saved }) {
  me = next;
  $('meChip').hidden = !me;
  if (!me) return;
  $('meChip').replaceChildren(badge(me.avatar, 40), make('b', '', me.name), make('span', '', me.rating));
  if (saved) { openEdit(false); toast('Saqlandi.'); }
  if (screen === 'profile' && card) { card = { ...card, name: me.name, avatar: me.avatar }; renderCard(); }
}

function renderCard() {
  const me = card;
  $('cardBadge').replaceChildren(badge(me.avatar, 120));
  $('cardName').textContent = me.name;
  $('cardRank').textContent = `${rankOf(me.rating)}, ${me.rating} ball` + (me.place ? `, ${me.place}-o‘rin` : '');
  const cells = [
    ['O‘yin', me.games], ['G‘alaba', me.wins], ['Yutish', percent(me.wins, me.games)],
    ['Aniqlik', percent(me.hits, me.shots)], ['Cho‘ktirgan', me.sunk], ['Eng uzun seriya', me.bestStreak],
  ];
  $('stats').replaceChildren(...cells.map(([name, value]) => make('div', '', make('dt', '', name), make('dd', '', value))));
}

function renderProfile(m) {
  if (screen !== 'profile' || (m.mode ?? 'classic') !== table) return;
  if (!m.me) return toast('Profil hozircha ochilmadi. Birozdan keyin urinib ko‘ring.');
  card = m.me;
  renderCard();
  $('recentTitle').hidden = !m.recent.length;
  $('recent').replaceChildren(...m.recent.map((g) => make('li', '',
    badge(g.avatar, 36),
    make('div', 'who', make('b', '', g.name), make('span', '', g.place ? `${g.place}-o‘rin` : g.won ? 'G‘alaba' : 'Mag‘lubiyat')),
    make('span', g.delta < 0 ? 'num down' : 'num', signed(g.delta)))));
}

function topRow(p, place, mine) {
  return make('li', mine ? 'mine' : '', make('span', 'place', place), badge(p.avatar, 40),
    make('div', 'who', make('b', '', p.name), make('span', '', `${rankOf(p.rating)}, ${p.wins} g‘alaba`)),
    make('span', 'num', p.rating));
}
function renderTop(m) {
  if (screen !== 'top' || (m.mode ?? 'classic') !== table) return;
  const { rows } = m;
  $('topNote').textContent = !rows ? 'Reyting hozircha ochilmadi. Birozdan keyin urinib ko‘ring.'
    : !rows.length ? 'Hali hech kim o‘ynamagan. Birinchi bo‘ling!'
    : m.me && !m.me.place ? 'Birinchi o‘yiningizdan keyin shu yerda ko‘rinasiz.' : '';
  $('topNote').hidden = !$('topNote').textContent;
  const list = (rows ?? []).map((p, i) => topRow(p, i + 1, p.mine));
  if (m.me?.place && !rows?.some((p) => p.mine)) list.push(topRow(m.me, m.me.place, true));
  $('topList').replaceChildren(...list);
}

let draft; // tahrirda tanlangan belgi
function openEdit(on) {
  $('card').hidden = on;
  $('editForm').hidden = !on;
  if (!on) return;
  $('nick').value = me.name;
  pickBadge(me.avatar);
}
function pickBadge(kind) {
  draft = kind;
  for (const b of $('badges').children) b.setAttribute('aria-checked', b.dataset.kind === kind);
}
const BADGE_NAMES = { anchor: 'Langar', wheel: 'Shturval', compass: 'Kompas', lighthouse: 'Mayoq', octopus: 'Sakkizoyoq', buoy: 'Qutqaruv halqasi', ship: 'Yelkanli kema', captain: 'Kapitan' };
$('badges').append(...BADGES.map((kind) => {
  const b = make('button', '', badge(kind, 60));
  b.type = 'button';
  b.dataset.kind = kind;
  b.setAttribute('role', 'radio');
  b.setAttribute('aria-label', BADGE_NAMES[kind]);
  b.onclick = () => pickBadge(kind);
  return b;
}));
$('meChip').onclick = () => {
  openEdit(false);
  $('recentTitle').hidden = true;
  $('recent').replaceChildren();
  show('profile');
  card = me;
  setTable({ 3: 'trio', 4: 'team' }[size] ?? mode);
  if (table === 'classic') renderCard();
  else card = { ...me, rating: 1000, place: null, games: 0, wins: 0, shots: 0, hits: 0, sunk: 0, bestStreak: 0 }, renderCard();
  net.send({ t: 'profile', mode: table });
};
$('openTop').onclick = () => {
  setTable({ 3: 'trio', 4: 'team' }[size] ?? mode);
  if (!net.send({ t: 'top', mode: table })) return toast('Aloqa yo‘q, biroz kuting.');
  $('topNote').hidden = false;
  $('topNote').textContent = 'Yuklanyapti…';
  $('topList').replaceChildren();
  show('top');
};
$('editMe').onclick = () => openEdit(true);
$('editCancel').onclick = () => openEdit(false);
$('editForm').onsubmit = (e) => {
  e.preventDefault();
  const name = $('nick').value.trim();
  if (!name) return toast('Ismingizni yozing.');
  $('nick').blur();
  if (!net.send({ t: 'edit', name, avatar: draft })) toast('Aloqa yo‘q, biroz kuting.');
};

function leave() {
  net.send({ t: 'leave' });
  goHome();
}
function askLeave() {
  if (screen === 'profile' || screen === 'top') show('home');
  else if (state?.phase === 'battle' && !state.me.out) {
    $('confirmText').textContent = state.foes.some((f) => f.bot) ? 'O‘yin tugamadi. Baribir chiqasizmi?' : team(state) ? 'Chiqsangiz, sherigingiz yolg‘iz qoladi.' : trio(state) ? 'Chiqsangiz, sizga oxirgi o‘rin yoziladi.' : 'Chiqsangiz, g‘alaba raqibga yoziladi.';
    $('confirm').showModal();
  }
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
const musicUi = () => $('music').setAttribute('aria-pressed', music.enabled);
$('music').onclick = () => { music.toggle(); musicUi(); };
musicUi();
