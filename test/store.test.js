import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { PAIR_LIMIT, elo, openLocal } from '../server/store.js';
import { createServer } from '../server/index.js';
import { shipCells } from '../docs/js/rules.js';

const S = { shots: 30, hits: 20, sunk: 10 };

test('elo', () => {
  assert.deepEqual(elo(1000, 1000), { win: 16, lose: -16 });
  assert.ok(elo(1000, 1400).win > 28 && elo(1400, 1000).win < 4);
  assert.equal(elo(1000, 100).lose, -0);
});

test('profil, statistika, reyting va juftlik chegarasi', async () => {
  const s = await openLocal();
  await s.login(1, 'Ali');
  await s.login(2, 'Vali');
  await s.login(3, 'Kuzatuvchi');
  const r = await s.record({ reason: 'sunk', winner: { id: 1, ...S }, loser: { id: 2, shots: 10, hits: 4, sunk: 1 } });
  assert.deepEqual([r.win, r.lose, r.winnerRating, r.loserRating], [16, -16, 1016, 984]);
  let a = await s.get(1);
  assert.deepEqual([a.place, a.games, a.wins, a.hits, a.streak], [1, 1, 1, 20, 1]);
  assert.equal((await s.get(2)).place, 2);
  assert.equal((await s.get(3)).place, null, 'o‘ynamagan reytingda yo‘q');
  for (let i = 1; i < PAIR_LIMIT; i++) await s.record({ reason: 'sunk', winner: { id: 1, ...S }, loser: { id: 2, ...S } });
  const capped = await s.record({ reason: 'sunk', winner: { id: 1, ...S }, loser: { id: 2, ...S } });
  assert.equal(capped.win, 0);
  await s.record({ reason: 'left', winner: { id: 2, ...S }, loser: { id: 1, ...S } });
  a = await s.get(1);
  assert.deepEqual([a.games, a.streak, a.bestStreak], [PAIR_LIMIT + 2, 0, PAIR_LIMIT + 1]);
  assert.deepEqual((await s.top()).map((p) => p.name), ['Ali', 'Vali']);
  const [last] = await s.recent(1);
  assert.deepEqual([last.won, last.name], [false, 'Vali']);

  await s.edit(1, { name: 'Dengizchi', avatar: 'octopus' });
  assert.equal((await s.login(1, 'Ali')).name, 'Dengizchi', 'tanlangan ism saqlanadi');
  assert.equal((await s.login(2, 'Valijon')).name, 'Valijon', 'Telegram ismi yangilanadi');
});

test('server: o‘yin natijasi profilga yoziladi, id oshkor bo‘lmaydi', async (t) => {
  const store = await openLocal();
  const { server, wss, rooms } = createServer({ store, devLogin: true });
  await new Promise((r) => server.listen(0, r));
  t.after(() => { wss.clients.forEach((c) => c.terminate()); server.close(); });
  const client = async (dev, name) => {
    const ws = new WebSocket(`ws://localhost:${server.address().port}`);
    const c = { msgs: [], send: (m) => ws.send(JSON.stringify(m)) };
    ws.on('message', (d) => c.msgs.push(JSON.parse(d)));
    c.until = async (f) => {
      for (let i = 0; i < 400; i++) {
        const m = c.msgs.findLast(f);
        if (m) return m;
        await new Promise((r) => setTimeout(r, 10));
      }
      throw new Error('xabar kelmadi: ' + f);
    };
    await new Promise((r) => ws.on('open', r));
    if (dev) c.send({ t: 'auth', dev, name });
    return c;
  };
  const a = await client(987654321, 'Ali'), b = await client(987654322, 'Vali'), guest = await client();
  a.send({ t: 'edit', name: '  Yangi\u0000 ism ', avatar: 'wheel' });
  assert.equal((await a.until((m) => m.saved)).me.name, 'Yangi ism');
  a.send({ t: 'edit', name: 'X', avatar: 'yo‘q' });
  a.send({ t: 'create' });
  const { code } = await a.until((m) => m.t === 'joined');
  b.send({ t: 'join', code });
  await b.until((m) => m.phase === 'placing');
  const { randomFleet } = await import('../docs/js/rules.js');
  for (const c of [a, b]) c.send({ t: 'place', ships: randomFleet() });
  const st = await b.until((m) => m.phase === 'battle');
  assert.equal(st.foe.avatar, 'wheel');
  const { game } = rooms.get(code);
  game.turn = game.players[0];
  for (const s of game.players[1].ships) for (const [x, y] of shipCells(s)) a.send({ t: 'shoot', x, y });
  const end = await a.until((m) => m.phase === 'finished' && m.me.delta !== null);
  assert.deepEqual([end.me.delta, end.me.rating, end.foe.rating], [16, 1016, 984]);
  a.send({ t: 'profile' });
  const prof = await a.until((m) => m.t === 'profile');
  assert.deepEqual([prof.me.games, prof.me.wins, prof.me.shots, prof.me.sunk, prof.recent.length], [1, 1, 20, 10, 1]);
  guest.send({ t: 'top' });
  guest.send({ t: 'profile' });
  assert.deepEqual((await guest.until((m) => m.t === 'top')).rows.map((r) => r.name), ['Yangi ism', 'Vali']);
  assert.equal((await guest.until((m) => m.t === 'profile')).me, null);
  for (const c of [a, b, guest]) assert.ok(!JSON.stringify(c.msgs).includes('98765432'), 'Telegram id yuborilmaydi');
});
