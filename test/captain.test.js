import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { Game } from '../server/game.js';
import { aim } from '../server/captain.js';
import { createServer } from '../server/index.js';
import { openLocal } from '../server/store.js';
import { randomFleet, shipCells } from '../docs/js/rules.js';

test('kapitan nishoni: doim qonuniy, yaralangan kemani tugatadi', (t) => {
  const counts = [];
  for (let n = 0; n < 200; n++) {
    const g = new Game();
    const bot = g.add({ name: 'k' }), p = g.add({ name: 'p' });
    g.place(bot, randomFleet());
    g.place(p, randomFleet());
    let shots = 0;
    while (g.phase === 'battle') {
      g.turn = bot;
      const foe = g.view(bot).foe;
      const { x, y } = aim(foe);
      const wounded = foe.shots.includes('x');
      assert.ok(g.shoot(bot, x, y), 'qonuniy otish');
      if (wounded) assert.ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => foe.shots[(y + b) * 10 + x + a] === 'x'));
      shots++;
    }
    counts.push(shots);
  }
  counts.sort((a, b) => a - b);
  t.diagnostic(`o'rtacha otishlar: ${counts.reduce((a, b) => a + b) / counts.length}, eng kam ${counts[0]}, eng ko'p ${counts.at(-1)}`);
  assert.ok(counts.at(-1) <= 100);
});

test('mashq o‘yini: oxirigacha, revansh, uzilish, reytingga yozilmaydi', async (t) => {
  const store = await openLocal();
  const { server, wss, rooms } = createServer({ store, devLogin: true, botMs: 5, awayMs: 30 });
  await new Promise((r) => server.listen(0, r));
  t.after(() => { wss.clients.forEach((c) => c.terminate()); server.close(); });
  const connect = async () => {
    const ws = new WebSocket(`ws://localhost:${server.address().port}`);
    const c = { ws, msgs: [], send: (m) => ws.send(JSON.stringify(m)) };
    ws.on('message', (d) => c.msgs.push(JSON.parse(d)));
    c.until = async (f) => {
      for (let i = 0; i < 500; i++) {
        const m = c.msgs.findLast((m) => m.t === 'state');
        if (m && f(m)) return m;
        await new Promise((r) => setTimeout(r, 10));
      }
      throw new Error('holat kelmadi: ' + f);
    };
    await new Promise((r) => ws.on('open', r));
    return c;
  };
  let c = await connect();
  c.send({ t: 'auth', dev: 7, name: 'Ali' });
  c.send({ t: 'practice' });
  let s = await c.until((m) => m.phase === 'placing' && m.foe.ready);
  assert.deepEqual([s.foe.name, s.foe.bot, s.foe.rating, s.foe.ships.length], ['Kapitan', true, null, 0]);
  const { token } = c.msgs.find((m) => m.t === 'joined');
  c.send({ t: 'place', ships: randomFleet() });
  await c.until((m) => m.phase === 'battle');
  const room = rooms.get(s.code), bot = room.game.players.find((p) => p.bot);

  // aloqa uzilsa kapitan kutadi, g'alaba yozib ketmaydi
  room.game.turn = bot;
  c.ws.terminate();
  await new Promise((r) => setTimeout(r, 40));
  const frozen = room.game.shotNo;
  await new Promise((r) => setTimeout(r, 120));
  assert.deepEqual([room.game.phase, room.game.shotNo], ['battle', frozen]);
  c = await connect();
  c.send({ t: 'auth', dev: 7, name: 'Ali' });
  c.send({ t: 'resume', code: s.code, token });
  await c.until((m) => m.last && m.last.no > frozen);

  const cells = room.game.players.find((p) => p === bot).ships.flatMap(shipCells);
  while (room.game.phase === 'battle') {
    if (room.game.turn !== bot) {
      const [x, y] = cells.find(([a, b]) => bot.shots[b * 10 + a] === '.');
      c.send({ t: 'shoot', x, y });
    }
    await new Promise((r) => setTimeout(r, 5));
  }
  s = await c.until((m) => m.phase === 'finished');
  assert.equal(s.me.delta, null);
  c.send({ t: 'rematch' });
  await c.until((m) => m.phase === 'placing' && m.foe.ready && !m.me.ready);
  assert.equal((await store.get(7)).games, 0);
  assert.equal((await store.top()).length, 0);
  c.send({ t: 'leave' });
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(rooms.size, 0, 'xona o‘chadi');
});
