import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, randomInt } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { Game } from './game.js';
import { CAPTAIN, KITS, aim, pickWeapon } from './captain.js';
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
    for (const p of room.game.players) send(p.ws, { t: 'state', code: room.code, open: !!room.open, ...room.game.view(p) });
    captainTurn(room);
  }

  // ---------- kompyuterga qarshi o'yin: room.bot, natijasi hech qayerga yozilmaydi ----------
  const human = (room) => room.game.other(room.bot);

  function captainTurn(room) {
    const { game, bot } = room;
    if (!bot || room.timer || game.turn !== bot || !human(room)?.online) return;
    room.timer = setTimeout(() => {
      room.timer = null;
      // odam uzilib qolsa kutamiz, qaytganda broadcast yana chaqiradi
      if (game.turn !== bot || !human(room)?.online) return;
      const view = game.view(bot);
      const weapon = pickWeapon(view);
      if (!weapon || !game.use(bot, weapon)) {
        const { x, y } = aim(view.foe);
        game.shoot(bot, x, y);
      }
      if (game.phase === 'finished') captainReact(room, ['smug', 'salute'], 1);
      else if (game.last.result === 'sunk') captainReact(room, ['smug', 'laugh'], 0.35);
      broadcast(room);
    }, botMs * (1 + Math.random() * 0.6));
    room.timer.unref();
  }

  function captainPlace({ game, bot }) {
    const ships = randomFleet();
    const kit = KITS[randomInt(KITS.length)];
    game.place(bot, ships, kit, layMines(kit.mine, ships), layFlak(kit.flak));
  }

  function captainReact(room, moods, chance) {
    const now = Date.now();
    if (Math.random() >= chance || now - (room.bot.reactedAt ?? 0) < botMs * 3) return;
    room.bot.reactedAt = now;
    const i = REACTIONS.indexOf(moods[Math.floor(Math.random() * moods.length)]);
    setTimeout(() => send(human(room)?.ws, { t: 'react', i }), botMs).unref();
  }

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

  const publicMe = (p) => { if (!p) return null; const { id, ...rest } = p; return rest; };

  const modeOf = (m) => (m.mode === 'arsenal' ? 'arsenal' : 'classic');

  function newRoom(mode) {
    let code;
    do code = Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
    while (rooms.has(code));
    const room = { code, game: new Game(mode), touched: Date.now() };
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
    if (room.bot || p.online || p.left || !['placing', 'battle'].includes(game.phase)) return;
    p.away = setTimeout(() => {
      if (p.online || !game.players.includes(p) || !game.other(p)?.online) return;
      if (!['placing', 'battle'].includes(game.phase)) return;
      game.leave(p);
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
    const foe = room.game.other(p);
    if (foe && !foe.online) armAway(room, foe);
    send(ws, { t: 'joined', code: room.code, token: p.token });
    broadcast(room);
  }

  async function identity(ws, m, mode) {
    const user = ws.user ?? verifyInitData(m.initData, botToken);
    const p = user && (await attempt(async (s) => {
      const base = await s.login(user.id, cleanName(user.first_name) || 'Mehmon');
      return mode === 'arsenal' ? s.get(user.id, mode) : base;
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
  function openRoom(mode, who, except) {
    for (const room of rooms.values()) {
      if (!room.open || room === except || room.game.mode !== mode || room.game.phase !== 'waiting') continue;
      const [p, extra] = room.game.players.filter((q) => !q.left);
      if (!p?.online || extra || Date.now() - p.ws.heard > seekMs) continue;
      if (!who.tgId || p.tgId !== who.tgId) return room;
    }
    return null;
  }

  // Ikki kishi alohida ochiq xonalarda kutib qolgan bo'lsa (uzilish, raqib ketishi), bittaga yig'adi.
  function merge(ws) {
    const { room, player } = ws;
    if (!room?.open || room.game.phase !== 'waiting') return;
    const other = openRoom(room.game.mode, player, room);
    if (!other) return;
    const { tgId, name, avatar, rating } = player;
    handlers.leave(ws);
    enter(ws, other, { tgId, name, avatar, rating });
  }

  // O'yinchi yurishidan keyin; ok=false bo'lsa sahifani haqiqiy holatga qaytaramiz.
  function moved(ws, ok) {
    const { room, player } = ws, { bot, game } = room;
    if (!ok) return send(ws, { t: 'state', code: room.code, open: !!room.open, ...game.view(player) });
    if (bot && game.phase === 'finished') captainReact(room, ['salute'], 1);
    else if (bot && game.last.result === 'sunk') captainReact(room, ['angry', 'shock', 'cry'], 0.4);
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
      const id = ws.user?.id, mode = modeOf(m);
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
      const id = ws.user?.id, mode = modeOf(m);
      const data = await attempt(async (s) => ({ rows: await s.top(mode), me: id ? publicMe(await s.get(id, mode)) : null }));
      send(ws, {
        t: 'top', mode, me: data?.me ?? null,
        rows: data ? data.rows.map(({ id: pid, ...r }) => ({ ...r, mine: pid === id })) : null,
      });
    },
    async create(ws, m) {
      if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'error', code: 'busy' });
      const mode = modeOf(m);
      const who = await identity(ws, m, mode);
      if (ws.readyState !== 1) return;
      handlers.leave(ws);
      enter(ws, newRoom(mode), who);
    },
    async find(ws, m) {
      const mode = modeOf(m);
      const who = await identity(ws, m, mode);
      if (ws.readyState !== 1) return;
      handlers.leave(ws);
      let room = openRoom(mode, who);
      if (!room) {
        if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'error', code: 'busy' });
        room = newRoom(mode);
        room.open = true;
      }
      enter(ws, room, who);
    },
    async practice(ws, m) {
      if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'error', code: 'busy' });
      const mode = modeOf(m);
      const who = await identity(ws, m, mode);
      if (ws.readyState !== 1) return;
      handlers.leave(ws);
      const room = newRoom(mode);
      room.bot = room.game.add({ ...CAPTAIN, token: null, ws: null, online: true });
      enter(ws, room, who);
      captainPlace(room);
      broadcast(room);
    },
    async join(ws, m) {
      const code = String(m.code).toUpperCase();
      const who = await identity(ws, m, rooms.get(code)?.game.mode);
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
      if (ws.room && ws.room.game.place(ws.player, m.ships, m.kit, m.mines, m.flak)) broadcast(ws.room);
    },
    shoot(ws, m) {
      if (ws.room) moved(ws, ws.room.game.shoot(ws.player, m.x, m.y));
    },
    use(ws, m) {
      if (ws.room) moved(ws, ws.room.game.use(ws.player, m));
    },
    rematch(ws) {
      if (!ws.room) return;
      const { game, bot } = ws.room;
      if (bot) game.rematch(bot);
      if (!game.rematch(ws.player)) return;
      if (bot) captainPlace(ws.room);
      broadcast(ws.room);
    },
    react(ws, m) {
      const { room, player } = ws;
      if (!room || !Number.isInteger(m.i) || !REACTIONS[m.i]) return;
      const now = Date.now();
      // Tarmoq kechikishi oraliqni biroz qisqartirishi mumkin, shuning uchun 20% yon beramiz.
      if (now - (player.reactedAt ?? 0) < REACT_COOLDOWN * 0.8) return;
      player.reactedAt = now;
      send(room.game.other(player)?.ws, { t: 'react', i: m.i });
      if (room.bot) captainReact(room, ['salute', 'laugh', 'smug'], 0.6);
    },
    leave(ws) {
      const { room, player } = ws;
      if (!room) return;
      ws.room = ws.player = null;
      player.ws = null;
      player.online = false;
      clearTimeout(player.away);
      room.game.leave(player);
      if (room.bot) {
        clearTimeout(room.timer);
        return rooms.delete(room.code);
      }
      if (room.game.players.every((p) => p.left)) rooms.delete(room.code);
      else broadcast(room);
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
