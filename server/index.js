import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, randomInt } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { Game } from './game.js';
import { REACTIONS, REACT_COOLDOWN } from '../docs/js/rules.js';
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

export function createServer({ botToken = '', awayMs = 120_000 } = {}) {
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
    for (const p of room.game.players) send(p.ws, { t: 'state', code: room.code, ...room.game.view(p) });
  }

  function newRoom() {
    let code;
    do code = Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
    while (rooms.has(code));
    const room = { code, game: new Game(), touched: Date.now() };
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
    if (p.online || p.left || !['placing', 'battle'].includes(game.phase)) return;
    p.away = setTimeout(() => {
      if (p.online || !game.players.includes(p) || !game.other(p)?.online) return;
      if (!['placing', 'battle'].includes(game.phase)) return;
      game.leave(p);
      broadcast(room);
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

  function identity(m) {
    const user = verifyInitData(m.initData, botToken);
    const raw = user?.first_name ?? m.name;
    const name = (typeof raw === 'string' ? raw : '').replace(/\s+/g, ' ').trim();
    return { tgId: user?.id ?? null, name: [...name].slice(0, 20).join('') || 'Mehmon' };
  }

  const enter = (ws, room, who) => {
    const p = room.game.add({ ...who, token: randomBytes(18).toString('base64url'), ws: null, online: false });
    if (!p) return send(ws, { t: 'error', code: 'full' });
    attach(ws, room, p);
  };

  const handlers = {
    ping: (ws) => send(ws, { t: 'pong' }),
    create(ws, m) {
      if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'error', code: 'busy' });
      handlers.leave(ws);
      enter(ws, newRoom(), identity(m));
    },
    join(ws, m) {
      const room = rooms.get(String(m.code).toUpperCase());
      if (!room) return send(ws, { t: 'error', code: 'no_room' });
      if (ws.room === room) return;
      const who = identity(m);
      const same = who.tgId && room.game.players.find((p) => p.tgId === who.tgId && !p.left);
      if (same) return attach(ws, room, same);
      handlers.leave(ws);
      enter(ws, room, who);
    },
    resume(ws, m) {
      const room = rooms.get(String(m.code).toUpperCase());
      const p = room?.game.players.find((q) => q.token === m.token && !q.left);
      if (!p) return send(ws, { t: 'error', code: 'no_session' });
      attach(ws, room, p);
    },
    place(ws, m) {
      if (ws.room && ws.room.game.place(ws.player, m.ships)) broadcast(ws.room);
    },
    shoot(ws, m) {
      if (!ws.room) return;
      if (ws.room.game.shoot(ws.player, m.x, m.y)) broadcast(ws.room);
      else send(ws, { t: 'state', code: ws.room.code, ...ws.room.game.view(ws.player) });
    },
    rematch(ws) {
      if (ws.room?.game.rematch(ws.player)) broadcast(ws.room);
    },
    react(ws, m) {
      const { room, player } = ws;
      if (!room || !Number.isInteger(m.i) || !REACTIONS[m.i]) return;
      const now = Date.now();
      // Tarmoq kechikishi oraliqni biroz qisqartirishi mumkin, shuning uchun 20% yon beramiz.
      if (now - (player.reactedAt ?? 0) < REACT_COOLDOWN * 0.8) return;
      player.reactedAt = now;
      send(room.game.other(player)?.ws, { t: 'react', i: m.i });
    },
    leave(ws) {
      const { room, player } = ws;
      if (!room) return;
      ws.room = ws.player = null;
      player.ws = null;
      player.online = false;
      clearTimeout(player.away);
      room.game.leave(player);
      if (room.game.players.every((p) => p.left)) rooms.delete(room.code);
      else broadcast(room);
    },
  };

  wss.on('connection', (ws) => {
    ws.alive = true;
    ws.room = ws.player = null;
    let budget = 30;
    let stamp = Date.now();
    ws.on('pong', () => (ws.alive = true));
    ws.on('error', () => {});
    ws.on('close', () => detach(ws));
    ws.on('message', (data) => {
      ws.alive = true;
      const now = Date.now();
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
      handlers[m.t](ws, m);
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
      if (room.game.players.some((p) => p.online)) room.touched = Date.now();
      else if (Date.now() - room.touched > ROOM_TTL) rooms.delete(code);
    }
  }, 30_000);
  server.on('close', () => clearInterval(beat));
  return { server, wss, rooms };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = process.env.PORT || 3000;
  const { BOT_TOKEN, RENDER_EXTERNAL_URL } = process.env;
  createServer({ botToken: BOT_TOKEN }).server.listen(port, () => {
    console.log(`http://localhost:${port}`);
    if (BOT_TOKEN && RENDER_EXTERNAL_URL) registerWebhook(BOT_TOKEN, RENDER_EXTERNAL_URL);
  });
}
