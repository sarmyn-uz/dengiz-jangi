import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { Game } from '../server/game.js';
import { PAIR_LIMIT, openLocal } from '../server/store.js';
import { createServer } from '../server/index.js';
import { DEFAULT_KIT, randomFleet, shipCells } from '../docs/js/rules.js';

const fleet = () => [[0, 0, 4], [5, 0, 3], [0, 2, 3], [4, 2, 2], [7, 2, 2], [0, 4, 2], [3, 4, 1], [5, 4, 1], [7, 4, 1], [9, 9, 1]].map(([x, y, len]) => ({ x, y, len, h: true }));
const NONE = Object.fromEntries(Object.keys(DEFAULT_KIT).map((w) => [w, 0]));
function battle(mode, kit) {
  const g = new Game(mode, 3), ps = ['a', 'b', 'c'].map((name) => g.add({ name }));
  assert.equal(g.add({ name: 'd' }), null);
  g.nextFirst = ps[0];
  for (const p of ps) assert.ok(g.place(p, fleet(), kit, [], null));
  return { g, ps };
}
const sink = (g, p, foe, n = 10) => { for (const s of foe.ships.slice(0, n)) for (const [x, y] of shipCells(s)) assert.ok(g.shoot(p, x, y, g.players.indexOf(foe)), `${x},${y}`); };

test('uch kishi: navbat, nishon tanlash, o‘rinlar, revansh', () => {
  const { g, ps: [a, b, c] } = battle();
  for (const bad of [undefined, 0, 3, -1, '1']) assert.ok(!g.shoot(a, 9, 0, bad), String(bad));
  assert.ok(g.shoot(a, 9, 0, 2)); // xato: navbat b ga, nishon c bo'lsa ham
  assert.equal(g.turn, b);
  assert.ok(g.shoot(b, 0, 0, 2) && g.turn === b); // tegdi, yana otadi, boshqasiga ham mumkin
  assert.ok(g.shoot(b, 9, 0, 0) && g.turn === c);
  assert.ok(g.shoot(c, 9, 1, 0) && g.turn === a);
  // b yaralagan kemani a cho'ktira oladi
  for (const x of [1, 2, 3]) assert.ok(g.shoot(a, x, 0, 2));
  assert.deepEqual([g.last.result, a.stats.sunk], ['sunk', 1]);
  for (const s of c.ships.slice(1)) for (const [x, y] of shipCells(s)) assert.ok(g.shoot(a, x, y, 2));
  assert.deepEqual([c.out, c.place, g.phase, g.turn === a], [true, 3, 'battle', true]);
  assert.ok(!g.shoot(a, 5, 5, 2), 'chiqqan o‘yinchiga otib bo‘lmaydi');
  assert.ok(g.shoot(a, 9, 1, 1) && g.turn === b);
  assert.ok(g.shoot(b, 9, 3, 0) && g.turn === a, 'chiqqan o‘yinchi navbati o‘tkaziladi');
  sink(g, a, b);
  assert.deepEqual([g.phase, a.place, b.place, c.place, g.winner === a, a.wins], ['finished', 1, 2, 3, true, 1]);
  assert.ok(g.rematch(a) && g.rematch(b) && g.phase === 'finished');
  assert.ok(g.rematch(c));
  assert.deepEqual([g.phase, c.out, c.place, g.nextFirst === c], ['placing', false, null, true]);
});

test('uch kishi: tashlab ketish', () => {
  const { g, ps: [a, b, c] } = battle();
  g.leave(a);
  assert.deepEqual([g.phase, a.place, g.turn === b], ['battle', 3, true]);
  assert.ok(!g.shoot(b, 0, 0, 0));
  g.leave(c);
  assert.deepEqual([g.phase, g.winner === b, g.reason, c.place], ['finished', true, 'left', 2]);
  assert.ok(!g.rematch(b));

  const w = new Game('classic', 3), [x, y] = [w.add({}), w.add({})];
  w.add({});
  w.leave(y);
  assert.deepEqual([w.phase, w.players.length, w.players[0] === x], ['waiting', 2, true]);
});

test('uch kishi: otishlar hammaga ko‘rinadi, kemalar va radar sir', () => {
  const { g, ps: [a, b, c] } = battle('arsenal', { ...NONE, radar: 1, jet: 1 });
  assert.ok(!g.use(a, { w: 'radar', x: 1, y: 1 }), 'nishonsiz');
  assert.ok(g.use(a, { w: 'radar', x: 1, y: 1, at: 1 }));
  const of = (p, q) => g.view(p).foes.find((f) => f.seat === g.players.indexOf(q));
  assert.deepEqual([of(a, b).scans.length, of(c, b).scans.length, g.view(c).last.count, g.view(a).last.count, g.view(b).last.count], [1, 0, undefined, 6, 6]);
  assert.ok(!JSON.stringify(g.view(c)).includes('cells'));
  assert.ok(g.use(a, { w: 'jet', x: 0, y: 0, h: true, at: 1 }));
  assert.equal(of(c, b).shots, b.shots.join(''));
  assert.deepEqual(of(c, b).ships.map((s) => s.len), [4], 'faqat cho‘kkani');
  assert.deepEqual([g.view(c).last.from, g.view(c).last.to, g.view(c).turnSeat, g.view(c).foes.map((f) => f.seat)], [0, 1, 0, [0, 1]]);
});

test('uch kishilik reyting', async () => {
  const s = await openLocal(), S = { shots: 30, hits: 20, sunk: 10 };
  for (const [id, n] of [[1, 'Ali'], [2, 'Vali'], [3, 'Sami'], [4, 'Oy']]) await s.login(id, n);
  const play = (...ids) => s.recordTrio({ mode: 'classic', players: ids.map((id) => ({ id, ...S })) });
  assert.deepEqual(await play(2, 1, 3), [{ delta: 16, rating: 1016 }, { delta: 0, rating: 1000 }, { delta: -16, rating: 984 }]);
  assert.deepEqual([(await s.get(2, 'trio')).wins, (await s.get(1, 'trio')).games, (await s.get(1)).games], [1, 1, 0]);
  const [r] = await s.recent(3, 'trio');
  assert.deepEqual([r.place, r.won, r.delta, r.name, (await s.recent(3)).length], [3, false, -16, 'Vali, Ali', 0]);
  assert.deepEqual((await s.top('trio')).map((p) => p.name), ['Vali', 'Ali', 'Sami']);
  for (let i = 1; i < PAIR_LIMIT; i++) await play(2, 1, 3);
  assert.deepEqual((await play(2, 1, 3)).map((x) => x.delta), [0, 0, 0]);
  const mixed = await play(2, 1, 4); // 1–2 juftligi chegarada, 4 bilan hisoblanadi
  assert.ok(mixed[0].delta > 0 && mixed[1].delta > 0 && mixed[2].delta < 0);
});

test('uch kishi server orqali: qidiruv, reyting, kapitanlar', async (t) => {
  const store = await openLocal();
  const { server, wss, rooms } = createServer({ store, devLogin: true, botMs: 3, awayMs: 80 });
  await new Promise((r) => server.listen(0, r));
  t.after(() => { wss.clients.forEach((c) => c.terminate()); server.close(); });
  const connect = async (dev) => {
    const ws = new WebSocket(`ws://localhost:${server.address().port}`), c = { ws, send: (m) => ws.send(JSON.stringify(m)) };
    ws.on('message', (d) => { const m = JSON.parse(d); c[m.t] = m; });
    c.until = async (f) => { for (let i = 0; i < 600; i++) { if (c.state && f(c.state)) return c.state; await new Promise((r) => setTimeout(r, 10)); } throw new Error('kelmadi: ' + f); };
    await new Promise((r) => ws.on('open', r));
    if (dev) c.send({ t: 'auth', dev, name: `o${dev}` });
    return c;
  };
  const [a, b, c, d] = await Promise.all([1, 2, 3, 4].map(connect));
  d.send({ t: 'find' });
  await d.until((s) => s.phase === 'waiting' && s.size === 2);
  a.send({ t: 'find', size: 3 });
  await a.until((s) => s.phase === 'waiting' && s.size === 3);
  b.send({ t: 'find', size: 3 });
  await a.until((s) => s.foes.length === 1 && s.phase === 'waiting');
  c.send({ t: 'find', size: 3 });
  const st = await c.until((s) => s.phase === 'placing');
  assert.equal(d.state.phase, 'waiting', 'ikki kishilik navbat alohida');
  for (const p of [a, b, c]) p.send({ t: 'place', ships: randomFleet() });
  await a.until((s) => s.phase === 'battle');
  const { game } = rooms.get(st.code);
  game.turn = game.players[0];
  for (const at of [2, 1]) for (const s of game.players[at].ships) for (const [x, y] of shipCells(s)) game.shoot(game.players[0], x, y, at) || assert.fail();
  assert.equal(game.phase, 'finished');
  // oxirgi o'qni server orqali qayta yozdirish uchun natijani chiqib ketish bilan yakunlaymiz
  b.send({ t: 'leave' });
  const end = await a.until((s) => s.phase === 'finished' && s.me.delta !== null);
  assert.deepEqual([end.me.delta, end.me.place, end.foes.map((f) => [f.place, f.delta])], [16, 1, [[2, 0], [3, -16]]]);
  a.send({ t: 'top', mode: 'trio' });
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual([a.top.mode, a.top.rows.length, a.top.rows[0].mine], ['trio', 3, true]);

  // ikki odam + kapitan: joylashda biri ketsa, kapitan ham o'rnini bo'shatadi
  a.send({ t: 'create', size: 3, mode: 'arsenal' });
  const { code } = await a.until((s) => s.phase === 'waiting' && s.mode === 'arsenal');
  c.send({ t: 'join', code });
  await c.until((s) => s.code === code && s.foes.length === 1);
  a.send({ t: 'fill' });
  let s = await c.until((s) => s.phase === 'placing');
  assert.deepEqual(s.foes.map((f) => [f.bot, f.ready]).sort(), [[false, false], [true, true]].sort());
  c.send({ t: 'leave' });
  await a.until((s) => s.phase === 'waiting' && !s.foes.length);
  // yolg'iz: ikkita kapitan, odam yutqazgach ular darhol yakunlaydi
  a.send({ t: 'fill' });
  await a.until((s) => s.phase === 'placing' && s.foes.every((f) => f.bot && f.ready));
  a.send({ t: 'place', ships: randomFleet(), kit: { ...NONE }, mines: [], flak: null });
  await a.until((s) => s.phase === 'battle');
  const g2 = rooms.get(code).game;
  const human = g2.players.find((p) => !p.bot);
  for (let i = 0; i < 900 && g2.phase === 'battle'; i++) {
    if (g2.turn === human) {
      const f = a.state.turn === 'me' && a.state.foes.find((q) => !q.out);
      if (f) a.send({ t: 'shoot', ...((k) => ({ x: k % 10, y: Math.floor(k / 10) }))(f.shots.indexOf('.')), at: f.seat });
    }
    await new Promise((r) => setTimeout(r, 8));
  }
  s = await a.until((s) => s.phase === 'finished');
  assert.deepEqual([s.me, ...s.foes].map((p) => p.place).sort(), [1, 2, 3]);
  assert.equal(s.me.delta, null);
  a.send({ t: 'rematch' });
  await a.until((s) => s.phase === 'placing' && s.foes.every((f) => f.ready));
  a.send({ t: 'leave' });
  await new Promise((r) => setTimeout(r, 40));
  assert.ok(!rooms.has(code));

  // aloqasi uzilgan o'yinchi qaytmasa, qolgan ikkisi davom etadi
  a.send({ t: 'create', size: 3 });
  const second = (await a.until((s) => s.phase === 'waiting' && s.code !== code)).code;
  for (const p of [b, c]) p.send({ t: 'join', code: second });
  await a.until((s) => s.phase === 'placing');
  for (const p of [a, b, c]) p.send({ t: 'place', ships: randomFleet() });
  await a.until((s) => s.phase === 'battle' && s.code === second);
  c.ws.terminate();
  s = await a.until((s) => s.foes.some((f) => f.left));
  assert.deepEqual([s.phase, s.foes.find((f) => f.left).place], ['battle', 3]);
});
