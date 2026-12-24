import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, randomInt } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { Game } from './game.js';
import { CREW, KITS, aim, pickFoe, pickWeapon } from './captain.js';
import { BADGES, REACTIONS, REACT_COOLDOWN, layFlak, layMines, randomFleet } from '../docs/js/rules.js';
import { verifyInitData } from './telegram.js';
import { WEBHOOK_PATH, registerWebhook, replyTo, validSecret } from './bot.js';

const WEB = fileURLToPath(new URL('../docs', import.meta.url));
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg',
};
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // adashtiradigan 0/O, 1/I/L yo'q
const MAX_ROOMS = 2000;
const ROOM_TTL = 60 * 60_000; // hech kim ulanmagan xona shuncha turadi

const MIN_SHOTS = 10; // bundan oldin tashlab ketilgan o'yin hisobga olinmaydi

const cleanName = (raw) => {
  const name = (typeof raw === 'string' ? raw : '').replace(/[\p{C}\s]+/gu, ' ').trim();
  return [...name].slice(0, 20).join('');
};

export function createServer({ botToken = '', awayMs = 120_000, store = null, devLogin = false, botMs = 1300, seekMs = 12_000 } = {}) {
  const rooms = new Map();

  const server = http.createServer(async (req, res) => {
    let path;
    try {
      path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    } catch {
      return res.writeHead(400).end();
    }
    if (path === '/health') {
      return res.writeHead(200, { 'content-type': 'text/plain', 'access-control-allow-origin': '*' }).end('ok');
    }
    if (path === WEBHOOK_PATH) return webhook(req, res);
    const file = normalize(join(WEB, path === '/' ? 'index.html' : path));
    if (!file.startsWith(WEB + sep)) return res.writeHead(403).end();
    try {
      const body = await readFile(file);
      res.writeHead(200, {
        'content-type': MIME[extname(file)] ?? 'application/octet-stream',
        'cache-control': 'no-cache',
      }).end(body);
    } catch {
      res.writeHead(404).end('404');
    }
  });

  async function webhook(req, res) {
    if (req.method !== 'POST' || !botToken || !validSecret(botToken, req.headers['x-telegram-bot-api-secret-token'])) {
      return res.writeHead(403).end();
    }
    let reply = null;
    try {
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 1e6) return res.writeHead(413).end();
      }
      reply = replyTo(JSON.parse(body));
    } catch { /* yaroqsiz xabar: 200 qaytaramiz, Telegram qayta yubormasin */ }
    if (!reply) return res.writeHead(200).end();
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(reply));
  }

  const wss = new WebSocketServer({ server, maxPayload: 8192 });
  const send = (ws, msg) => ws?.readyState === 1 && ws.send(JSON.stringify(msg));

  function broadcast(room) {
    captainPlace(room);
    for (const p of room.game.players) send(p.ws, { t: 'state', code: room.code, open: !!room.open, ...room.game.view(p) });
    captainTurn(room);
  }

  // ---------- kompyuter raqiblar: p.bot. Ular bor o'yin natijasi hech qayerga yozilmaydi ----------
  const people = (room) => room.game.players.filter((p) => !p.bot && !p.left);

  function captainTurn(room) {
    const { game } = room;
    const ready = () => game.turn?.bot && people(room).some((p) => p.online);
    if (room.timer || !ready()) return;
    // odamlar yutqazib bo'lgan bo'lsa, kapitanlarning o'zaro jangini kutib o'tirmaymiz
    if (!game.alive().some((p) => !p.bot)) {
      const floats = (q) => q.ships.filter((s) => s.hits < s.len).length;
      game.finish(game.alive().sort((p, q) => floats(q) - floats(p))[0], 'sunk');
      return broadcast(room);
    }
    room.timer = setTimeout(() => {
      room.timer = null;
      // odam uzilib qolsa kutamiz, qaytganda broadcast yana chaqiradi
      if (!ready()) return;
      const bot = game.turn, view = game.view(bot), { me } = view, foe = game.teams ? view.foe : pickFoe(view.foes);
      const weapon = pickWeapon({ me, foe });
      if (!weapon || !game.use(bot, { ...weapon, at: foe.seat })) {
        const { x, y } = aim(foe);
        game.shoot(bot, x, y, foe.seat);
      }
      if (game.winner === bot || game.winner?.crew?.includes(bot)) captainReact(room, bot, ['smug', 'salute'], 1);
      else if (game.last.result === 'sunk') captainReact(room, bot, ['smug', 'laugh'], 0.35);
      broadcast(room);
    }, botMs * (1 + Math.random() * 0.6));
    room.timer.unref();
  }

  function captainPlace({ game }) {
    for (const bot of game.players) {
      if (!bot.bot || bot.ships || game.phase !== 'placing') continue;
      const ships = bot.draft?.ships ?? randomFleet();
      const kit = KITS[randomInt(KITS.length)];
      game.place(bot, ships, kit, layMines(kit.mine, ships, [], game.rows, game.teams && game.mate(bot).draft), layFlak(kit.flak, game.rows));
    }
  }

  // teams: mashqda Kapitan sherik bo'ladi, qolgan ikkisi raqib
  function seatBots({ game }, n = CREW.length, teams = []) {
    for (const [i, who] of CREW.slice(0, n).entries()) if (game.phase === 'waiting') game.add({ ...who, team: teams[i], token: null, ws: null, online: true });
  }

  function captainReact(room, bot, moods, chance) {
    const now = Date.now();
    if (Math.random() >= chance || now - (bot.reactedAt ?? 0) < botMs * 3) return;
    bot.reactedAt = now;
    const i = REACTIONS.indexOf(moods[Math.floor(Math.random() * moods.length)]);
    setTimeout(() => react(room, bot, i), botMs).unref();
  }
  const react = (room, from, i) => people(room).forEach((p) => p !== from && send(p.ws, { t: 'react', i, from: room.game.players.indexOf(from) }));

  // Baza ishlamay qolsa ham o'yin to'xtamasligi kerak.
  async function attempt(work) {
    if (!store) return null;
    try {
      return await work(store);
    } catch (e) {
      console.log('baza:', e.code ?? e.message);
      return null;
    }
  }

  // Tugagan o'yinni bir marta statistikaga yozadi. Faqat ikkala tomon ham Telegram orqali kirgan bo'lsa.
  async function settle(room) {
    const { game } = room;
    if (game.phase !== 'finished' || game.settled) return;
    game.settled = true;
    if (game.size > 2) return settleMany(room);
    const w = game.winner, l = game.other(w), { round, reason } = game;
    if (!w.tgId || !l.tgId || w.tgId === l.tgId) return;
    if (reason === 'left' && w.stats.shots + l.stats.shots < MIN_SHOTS) return;
    const res = await attempt((s) => s.record({ reason, mode: game.mode, winner: { id: w.tgId, ...w.stats }, loser: { id: l.tgId, ...l.stats } }));
    if (!res) return;
    w.rating = res.winnerRating;
    l.rating = res.loserRating;
    if (game.round !== round) return;
    w.delta = res.win;
    l.delta = res.lose;
    broadcast(room);
  }

  // 3 kishilik: o'rin tartibida; 2 vs 2: avval g'olib jamoa.
  async function settleMany(room) {
    const { game } = room, { round, teams, winner } = game;
    const order = teams ? [...winner.crew, ...teams[1 - winner.id].crew] : game.players.toSorted((a, b) => a.place - b.place);
    if (order.some((p) => !p.tgId) || new Set(order.map((p) => p.tgId)).size < game.size) return;
    if (order.some((p) => p.left) && order.reduce((n, p) => n + p.stats.shots, 0) < MIN_SHOTS) return;
    const res = await attempt((s) => s[teams ? 'recordTeam' : 'recordTrio']({ mode: game.mode, players: order.map((p) => ({ id: p.tgId, left: p.left, ...p.stats })) }));
    if (!res) return;
    order.forEach((p, i) => { p.rating = res[i].rating; if (game.round === round) p.delta = res[i].delta; });
    broadcast(room);
  }

  const publicMe = (p) => { if (!p) return null; const { id, ...rest } = p; return rest; };

  const modeOf = (m) => (m.mode === 'arsenal' ? 'arsenal' : 'classic');

  const sizeOf = (m) => (m.size === 3 || m.size === 4 ? m.size : 2);
  // Reyting jadvali: uch kishilik va 2 vs 2 da ikkala rejim bitta jadvalda.
  const boardOf = (mode, size) => ({ 3: 'trio', 4: 'team' }[size] ?? mode);
  const boardIn = (m) => (m.mode === 'trio' || m.mode === 'team' ? m.mode : modeOf(m));

  const boardFor = (room) => room && boardOf(room.game.mode, room.game.size);

  function newRoom(mode, size) {
    let code;
    do code = Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
    while (rooms.has(code));
    const room = { code, game: new Game(mode, size), touched: Date.now() };
    rooms.set(code, room);
    return room;
  }

  function detach(ws) {
    const { room, player } = ws;
    ws.room = ws.player = null;
    if (!room || player.ws !== ws) return;
    player.ws = null;
    player.online = false;
    armAway(room, player);
    broadcast(room);
  }

  // Aloqasi uzilgan o'yinchi qaytmasa, kutib turgan raqib abadiy qolib ketmaydi.
  function armAway(room, p) {
    clearTimeout(p.away);
    const { game } = room;
    if (p.bot || p.online || p.left || p.out || people(room).length < 2 || !['placing', 'battle'].includes(game.phase)) return;
    p.away = setTimeout(() => {
      if (p.online || p.left || p.out || !game.players.includes(p) || !people(room).some((q) => q.online)) return;
      if (!['placing', 'battle'].includes(game.phase)) return;
      game.leave(p);
      dropBots(room);
      broadcast(room);
      settle(room);
    }, awayMs);
    p.away.unref();
  }

  function attach(ws, room, p) {
    if (ws.player !== p) detach(ws);
    clearTimeout(p.away);
    const old = p.ws;
    Object.assign(p, { ws, online: true });
    ws.room = room;
    ws.player = p;
    if (old && old !== ws) {
      send(old, { t: 'error', code: 'replaced' });
      old.close();
    }
    for (const foe of people(room)) if (!foe.online) armAway(room, foe);
    send(ws, { t: 'joined', code: room.code, token: p.token });
    broadcast(room);
  }

  // Kimdir joylash paytida ketsa, uning o'rniga avval odam kutiladi: kapitanlar ham o'rnini bo'shatadi.
  function dropBots({ game }) {
    if (game.phase === 'waiting') game.players = game.players.filter((p) => !p.bot);
  }

  async function identity(ws, m, board) {
    const user = ws.user ?? verifyInitData(m.initData, botToken);
    const p = user && (await attempt(async (s) => {
      const base = await s.login(user.id, cleanName(user.first_name) || 'Mehmon');
      return board && board !== 'classic' ? s.get(user.id, board) : base;
    }));
    return {
      tgId: user?.id ?? null, name: p?.name ?? (cleanName(user?.first_name ?? m.name) || 'Mehmon'),
      avatar: p?.avatar ?? null, rating: p?.rating ?? null,
    };
  }

  const enter = (ws, room, who) => {
    const p = room.game.add({ ...who, token: randomBytes(18).toString('base64url'), ws: null, online: false });
    if (!p) return send(ws, { t: 'error', code: 'full' });
    attach(ws, room, p);
  };

  // ---------- tasodifiy raqib: room.open — egasi istalgan raqibni kutyapti ----------
  // Sahifasi ochiq turgan o'yinchi ping yuborib turadi; jim qolgani (ilovani yopgan) raqib qilib berilmaydi.
  const fresh = (p) => p.online && Date.now() - p.ws.heard <= seekMs;
  function openRoom(mode, size, who, except) {
    let best = null;
    for (const room of rooms.values()) {
      const { game } = room, { players } = game;
      if (!room.open || room === except || game.mode !== mode || game.size !== size || game.phase !== 'waiting') continue;
      if (!players.length || !players.every(fresh) || (who.tgId && players.some((p) => p.tgId === who.tgId))) continue;
      if (!best || players.length > best.game.players.length) best = room; // to'lishiga oz qolgani afzal
    }
    return best;
  }

  // Odamlar alohida ochiq xonalarda kutib qolgan bo'lsa (uzilish, raqib ketishi), bittaga yig'adi.
  function merge(ws) {
    const { room, player } = ws;
    if (!room?.open || room.game.phase !== 'waiting') return;
    const { game } = room, idle = game.players.filter((p) => p !== player && !fresh(p));
    for (const p of idle) {
      game.leave(p);
      if (p.ws) {
        send(p.ws, { t: 'error', code: 'no_session' }); // sahifa uyg'onsa, qidiruvni qaytadan boshlaydi
        p.ws.room = p.ws.player = null;
      }
    }
    const other = openRoom(game.mode, game.size, player, room);
    if (!other || other.game.players.length < game.players.length) return idle.length ? broadcast(room) : undefined;
    const { tgId, name, avatar, rating } = player;
    handlers.leave(ws);
    enter(ws, other, { tgId, name, avatar, rating });
  }

  // O'yinchi yurishidan keyin; ok=false bo'lsa sahifani haqiqiy holatga qaytaramiz.
  const refuse = (ws) => send(ws, { t: 'state', code: ws.room.code, open: !!ws.room.open, fix: true, ...ws.room.game.view(ws.player) });
  function moved(ws, ok) {
    const { room } = ws, { game } = room;
    if (!ok) return refuse(ws);
    const { to } = game.last, hurt = to.crew?.find((p) => p.bot) ?? to;
    if (hurt.bot && game.phase === 'finished') captainReact(room, hurt, ['salute'], 1);
    else if (hurt.bot && game.last.result === 'sunk') captainReact(room, hurt, ['angry', 'shock', 'cry'], 0.4);
    broadcast(room);
    settle(room);
  }

  const handlers = {
    ping(ws) {
      send(ws, { t: 'pong' });
      merge(ws);
    },
    async auth(ws, m) {
      ws.user = verifyInitData(m.initData, botToken);
      if (!ws.user && devLogin && Number.isSafeInteger(m.dev)) ws.user = { id: m.dev, first_name: m.name };
      const { user } = ws;
      const me = user && (await attempt((s) => s.login(user.id, cleanName(user.first_name) || 'Mehmon')));
      send(ws, { t: 'me', me: publicMe(me) });
    },
    async profile(ws, m) {
      const id = ws.user?.id, mode = boardIn(m);
      const data = id && (await attempt(async (s) => ({ me: publicMe(await s.get(id, mode)), recent: await s.recent(id, mode) })));
      send(ws, data ? { t: 'profile', mode, ...data } : { t: 'profile', mode, me: null });
    },
    async edit(ws, m) {
      const name = cleanName(m.name);
      if (!ws.user || !name || !BADGES.includes(m.avatar)) return;
      const me = await attempt((s) => s.edit(ws.user.id, { name, avatar: m.avatar }));
      send(ws, me ? { t: 'me', me: publicMe(me), saved: true } : { t: 'error', code: 'not_saved' });
    },
    async top(ws, m) {
      const id = ws.user?.id, mode = boardIn(m);
      const data = await attempt(async (s) => ({ rows: await s.top(mode), me: id ? publicMe(await s.get(id, mode)) : null }));
      send(ws, {
        t: 'top', mode, me: data?.me ?? null,
        rows: data ? data.rows.map(({ id: pid, ...r }) => ({ ...r, mine: pid === id })) : null,
      });
    },
    async create(ws, m) {
      if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'error', code: 'busy' });
      const mode = modeOf(m), size = sizeOf(m);
      const who = await identity(ws, m, boardOf(mode, size));
      if (ws.readyState !== 1) return;
      handlers.leave(ws);
      enter(ws, newRoom(mode, size), who);
    },
    async find(ws, m) {
      const mode = modeOf(m), size = sizeOf(m);
      const who = await identity(ws, m, boardOf(mode, size));
      if (ws.readyState !== 1) return;
      handlers.leave(ws);
      let room = openRoom(mode, size, who);
      if (!room) {
        if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'error', code: 'busy' });
        room = newRoom(mode, size);
        room.open = true;
      }
      enter(ws, room, who);
    },
    async practice(ws, m) {
      if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'error', code: 'busy' });
      const mode = modeOf(m), size = sizeOf(m);
      const who = await identity(ws, m, boardOf(mode, size));
      if (ws.readyState !== 1) return;
      handlers.leave(ws);
      const room = newRoom(mode, size);
      seatBots(room, size - 1, size === 4 ? [0, 1, 1] : []);
      enter(ws, room, who);
    },
    // 3 yoki 4 kishilik xonada bo'sh joylarga kapitanlarni o'tqazadi.
    fill({ room }) {
      if (!room || room.game.size < 3 || room.game.phase !== 'waiting') return;
      seatBots(room);
      broadcast(room);
    },
    side({ room, player }) {
      if (room && !room.open && room.game.swap(player)) broadcast(room);
    },
    async join(ws, m) {
      const code = String(m.code).toUpperCase();
      const who = await identity(ws, m, boardFor(rooms.get(code)));
      if (ws.readyState !== 1) return;
      const room = rooms.get(code); // kutish paytida yopilgan bo'lishi mumkin
      if (!room) return send(ws, { t: 'error', code: 'no_room' });
      if (ws.room === room) return;
      const same = who.tgId && room.game.players.find((p) => p.tgId === who.tgId && !p.left);
      if (same) return attach(ws, room, same);
      handlers.leave(ws);
      enter(ws, room, who);
    },
    resume(ws, m) {
      const room = rooms.get(String(m.code).toUpperCase());
      const p = room?.game.players.find((q) => !q.bot && q.token === m.token && !q.left);
      if (!p) return send(ws, { t: 'error', code: 'no_session' });
      attach(ws, room, p);
    },
    place(ws, m) {
      if (!ws.room) return;
      if (ws.room.game.place(ws.player, m.ships, m.kit, m.mines, m.flak)) broadcast(ws.room);
      else if (ws.room.game.teams) refuse(ws);
    },
    draft(ws, m) {
      if (!ws.room?.game.teams) return;
      const { game } = ws.room, mate = game.mate(ws.player);
      if (!game.draft(ws.player, m)) return refuse(ws);
      send(mate.ws, { t: 'state', code: ws.room.code, open: !!ws.room.open, ...game.view(mate) });
    },
    shoot(ws, m) {
      if (ws.room) moved(ws, ws.room.game.shoot(ws.player, m.x, m.y, m.at));
    },
    use(ws, m) {
      if (ws.room) moved(ws, ws.room.game.use(ws.player, m));
    },
    rematch(ws) {
      if (!ws.room) return;
      const { game } = ws.room;
      for (const p of game.players) if (p.bot) game.rematch(p);
      if (!game.rematch(ws.player)) return;
      broadcast(ws.room);
    },
    react(ws, m) {
      const { room, player } = ws;
      if (!room || !Number.isInteger(m.i) || !REACTIONS[m.i]) return;
      const now = Date.now();
      // Tarmoq kechikishi oraliqni biroz qisqartirishi mumkin, shuning uchun 20% yon beramiz.
      if (now - (player.reactedAt ?? 0) < REACT_COOLDOWN * 0.8) return;
      player.reactedAt = now;
      react(room, player, m.i);
      const bot = room.game.players.find((p) => p.bot);
      if (bot) captainReact(room, bot, ['salute', 'laugh', 'smug'], 0.6);
    },
    leave(ws) {
      const { room, player } = ws;
      if (!room) return;
      ws.room = ws.player = null;
      player.ws = null;
      player.online = false;
      clearTimeout(player.away);
      room.game.leave(player);
      dropBots(room);
      if (!people(room).length) {
        clearTimeout(room.timer);
        rooms.delete(room.code);
      } else broadcast(room);
      settle(room);
    },
  };

  wss.on('connection', (ws) => {
    ws.alive = true;
    ws.heard = Date.now();
    ws.room = ws.player = ws.user = null;
    let chain = Promise.resolve(); // xabarlar kelgan tartibida, bazani kutib bajariladi
    let budget = 30;
    let stamp = Date.now();
    ws.on('pong', () => (ws.alive = true));
    ws.on('error', () => {});
    ws.on('close', () => detach(ws));
    ws.on('message', (data) => {
      ws.alive = true;
      const now = ws.heard = Date.now();
      budget = Math.min(30, budget + ((now - stamp) / 1000) * 15);
      stamp = now;
      if (--budget < 0) return ws.close(1008, 'rate');
      let m;
      try {
        m = JSON.parse(data);
      } catch {
        return;
      }
      if (!m || typeof m !== 'object' || !Object.hasOwn(handlers, m.t)) return;
      if (ws.room) ws.room.touched = now;
      chain = chain.then(() => ws.readyState === 1 && handlers[m.t](ws, m)).catch((e) => console.log('xato:', e.message));
    });
  });

  const beat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) ws.terminate();
      else {
        ws.alive = false;
        ws.ping();
      }
    }
    for (const [code, room] of rooms) {
      if (room.game.players.some((p) => p.online && !p.bot)) room.touched = Date.now();
      else if (Date.now() - room.touched > ROOM_TTL) rooms.delete(code);
    }
  }, 30_000);
  server.on('close', () => clearInterval(beat));
  return { server, wss, rooms };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = process.env.PORT || 3000;
  const { BOT_TOKEN, RENDER_EXTERNAL_URL, DATABASE_URL } = process.env;
  const dev = process.argv.includes('--dev'); // lokal: baza .data/ ichida, Telegramsiz sinov o'yinchilari
  const { openPostgres, openLocal } = await import('./store.js');
  let store = null;
  try {
    if (dev) store = await openLocal(fileURLToPath(new URL('../.data', import.meta.url)));
    else if (DATABASE_URL) store = await openPostgres(DATABASE_URL);
  } catch (e) {
    console.log('baza ulanmadi, profilsiz ishlaymiz:', e.code ?? e.name);
  }
  createServer({ botToken: BOT_TOKEN, store, devLogin: dev }).server.listen(port, () => {
    console.log(`http://localhost:${port}`);
    if (BOT_TOKEN && RENDER_EXTERNAL_URL) registerWebhook(BOT_TOKEN, RENDER_EXTERNAL_URL);
  });
}
