import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { WebSocket } from 'ws';
import { Game } from '../server/game.js';
import { createServer } from '../server/index.js';
import { verifyInitData } from '../server/telegram.js';
import { randomFleet, shipCells, validFleet } from '../docs/js/rules.js';

const fleet = () => [
  { x: 0, y: 0, len: 4, h: true }, { x: 5, y: 0, len: 3, h: true }, { x: 0, y: 2, len: 3, h: true },
  { x: 4, y: 2, len: 2, h: true }, { x: 7, y: 2, len: 2, h: true }, { x: 0, y: 4, len: 2, h: true },
  { x: 3, y: 4, len: 1, h: true }, { x: 5, y: 4, len: 1, h: true }, { x: 7, y: 4, len: 1, h: true },
  { x: 9, y: 9, len: 1, h: true },
];

function battle() {
  const g = new Game();
  const a = g.add({ name: 'A' }), b = g.add({ name: 'B' });
  g.nextFirst = a;
  assert.ok(g.place(a, fleet()) && g.place(b, fleet()));
  return { g, a, b };
}

test('flot tekshiruvi', () => {
  for (let i = 0; i < 200; i++) assert.ok(validFleet(randomFleet()));
  const change = (i, patch) => fleet().map((s, k) => (k === i ? { ...s, ...patch } : s));
  assert.ok(validFleet(fleet()));
  assert.ok(!validFleet(change(1, { x: 4 })), 'yonma-yon');
  assert.ok(!validFleet(change(9, { x: 4, y: 1 })), 'burchak bilan tegish');
  assert.ok(!validFleet(change(1, { x: 8 })), 'chegaradan tashqari');
  assert.ok(!validFleet(change(0, { len: 3 })), "noto'g'ri tarkib");
  assert.ok(!validFleet(change(0, { x: 0.5 })));
  assert.ok(!validFleet([null]) && !validFleet('x') && !validFleet(fleet().slice(1)));
});

test('navbat, tegish va cho‘kish', () => {
  const { g, a, b } = battle();
  assert.ok(!g.shoot(b, 0, 0), 'navbati emas');
  assert.ok(g.shoot(a, 3, 4));
  assert.equal(g.last.result, 'sunk');
  assert.equal(g.turn, a, 'tekkach yana otadi');
  assert.equal(b.shots[3 * 10 + 2], '-');
  assert.ok(!g.shoot(a, 2, 3), 'atrofi yopilgan');
  assert.ok(!g.shoot(a, 3, 4), 'takroriy');
  assert.ok(!g.shoot(a, 10, 0) && !g.shoot(a, '1', 0));
  g.shoot(a, 0, 0);
  assert.equal(g.last.result, 'hit');
  g.shoot(a, 9, 7);
  assert.equal(g.turn, b, 'xatodan keyin navbat o‘tadi');
});

test('raqib kemalari oshkor bo‘lmaydi', () => {
  const { g, a } = battle();
  g.shoot(a, 0, 0);
  assert.deepEqual(g.view(a).foe.ships, []);
  assert.ok(!JSON.stringify(g.view(a).last).includes('len'));
  g.shoot(a, 3, 4);
  assert.equal(g.view(a).foe.ships.length, 1);
});

test('g‘alaba va revansh', () => {
  const { g, a, b } = battle();
  for (const s of fleet()) for (const [x, y] of shipCells(s)) assert.ok(g.shoot(a, x, y));
  assert.equal(g.phase, 'finished');
  assert.equal(g.view(b).winner, 'foe');
  g.rematch(a);
  g.rematch(b);
  assert.equal(g.phase, 'placing');
  g.place(a, fleet());
  g.place(b, fleet());
  assert.equal(g.turn, b, 'yutqazgan boshlaydi');
});

test('initData imzosi', () => {
  const sign = (o, token) => {
    const s = Object.entries(o).map(([k, v]) => `${k}=${v}`).sort().join('\n');
    const key = createHmac('sha256', 'WebAppData').update(token).digest();
    return new URLSearchParams({ ...o, hash: createHmac('sha256', key).update(s).digest('hex') }).toString();
  };
  const data = { auth_date: Math.floor(Date.now() / 1000), user: '{"id":7,"first_name":"Ali"}' };
  assert.equal(verifyInitData(sign(data, 'T'), 'T').id, 7);
  assert.equal(verifyInitData(sign(data, 'X'), 'T'), null);
  assert.equal(verifyInitData(sign({ ...data, auth_date: 1 }, 'T'), 'T'), null);
  assert.equal(verifyInitData('axlat', 'T'), null);
});

test('WebSocket orqali to‘liq o‘yin, qayta ulanish, uzilish', async (t) => {
  const { server, wss, rooms } = createServer({ awayMs: 1000 });
  await new Promise((r) => server.listen(0, r));
  t.after(() => { wss.clients.forEach((c) => c.terminate()); server.close(); });
  const client = async () => {
    const ws = new WebSocket(`ws://localhost:${server.address().port}`);
    const c = { ws, msgs: [], send: (m) => ws.send(JSON.stringify(m)) };
    ws.on('message', (d) => c.msgs.push(JSON.parse(d)));
    c.until = async (f) => {
      for (let i = 0; i < 300; i++) {
        const m = c.msgs.findLast(f);
        if (m) return m;
        await new Promise((r) => setTimeout(r, 10));
      }
      throw new Error('kutilgan xabar kelmadi: ' + f);
    };
    await new Promise((r) => ws.on('open', r));
    return c;
  };
  const a = await client();
  let b = await client();
  a.ws.send('{yaroqsiz');
  a.send({ t: 'constructor' });
  a.send({ t: 'create', name: 'Ali' });
  const { code } = await a.until((m) => m.t === 'joined');
  b.send({ t: 'join', code: code.toLowerCase(), name: 'Vali' });
  const { token } = await b.until((m) => m.t === 'joined');
  const c = await client();
  c.send({ t: 'join', code });
  assert.equal((await c.until((m) => m.t === 'error')).code, 'full');
  c.send({ t: 'resume', code, token: 'xato' });
  await c.until((m) => m.code === 'no_session');

  a.send({ t: 'place', ships: fleet() });
  b.send({ t: 'place', ships: fleet() });
  await b.until((m) => m.phase === 'battle');

  a.send({ t: 'react', i: 1 });
  a.send({ t: 'react', i: 2 }); // juda tez
  for (const i of [99, -1, '0', null]) b.send({ t: 'react', i });
  b.send({ t: 'react', i: 5 });
  assert.equal((await a.until((m) => m.t === 'react')).i, 5);
  assert.deepEqual(b.msgs.filter((m) => m.t === 'react'), [{ t: 'react', i: 1, from: 0 }]);
  assert.equal(a.msgs.filter((m) => m.t === 'react').length, 1);

  b.ws.close();
  await a.until((m) => m.phase === 'battle' && !m.foe.online);
  b = await client();
  b.send({ t: 'resume', code, token });
  const back = await b.until((m) => m.t === 'state');
  assert.equal(back.me.ships.length, 10);
  assert.deepEqual(back.foe.ships, []);

  await new Promise((r) => setTimeout(r, 1200));
  assert.equal(rooms.get(code).game.phase, 'battle', 'qaytgan o‘yinchi mag‘lub bo‘lmaydi');
  b.ws.close();
  const end = await a.until((m) => m.phase === 'finished');
  assert.equal(end.winner, 'me');
  assert.equal(end.reason, 'left');
  assert.equal(end.foe.ships.length, 10);
});
