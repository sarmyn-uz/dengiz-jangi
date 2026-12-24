import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { Game } from '../server/game.js';
import { aim } from '../server/captain.js';
import { PAIR_LIMIT, openLocal } from '../server/store.js';
import { createServer } from '../server/index.js';
import { DEFAULT_KIT, TEAM_FLEET, dealFleets, fitsMate, randomFleet, shipCells, torpedoPath, validFleet, weaponCells } from '../docs/js/rules.js';

const NONE = Object.fromEntries(Object.keys(DEFAULT_KIT).map((w) => [w, 0]));
const TOP = [[0, 0, 4], [5, 0, 3], [0, 2, 3], [4, 2, 2], [7, 2, 2], [0, 4, 1], [2, 4, 1]].map(([x, y, len]) => ({ x, y, len, h: true }));
const LOW = TOP.map((s) => ({ ...s, y: s.y + 8 }));
// a, b — 0-jamoa; c, d — 1-jamoa. Birinchi sherik tepada, ikkinchisi pastda.
function battle(mode, kit) {
  const g = new Game(mode, 4), ps = ['a', 'b', 'c', 'd'].map((name) => g.add({ name }));
  assert.deepEqual(ps.map((p) => p.team), [0, 0, 1, 1]);
  assert.equal(g.add({}), null);
  g.nextFirst = g.teams[0];
  for (const p of ps) p.draft = { ships: ps.indexOf(p) % 2 ? LOW : TOP, mines: [], flak: null };
  for (const p of ps) assert.ok(g.place(p, p.draft.ships, kit, [], null));
  return { g, ps };
}

test('2 vs 2: maydon 10x14 qoidalari', () => {
  for (let i = 0; i < 40; i++) {
    const [a, b] = dealFleets();
    assert.ok(validFleet(a, TEAM_FLEET, 14) && validFleet(b, TEAM_FLEET, 14) && fitsMate({ ships: a, mines: [] }, { ships: b, mines: [] }));
    const c = randomFleet(TEAM_FLEET, 14, { ships: a, mines: [{ x: 0, y: 0 }] });
    assert.ok(!c || fitsMate({ ships: c, mines: [] }, { ships: a, mines: [{ x: 0, y: 0 }] }));
  }
  assert.deepEqual([torpedoPath('t', 3, 14).length, torpedoPath('l', 13, 14).length, torpedoPath('b', 3, 14)[0], torpedoPath('r', 13, 14)[0]], [14, 10, [3, 13], [9, 13]]);
  assert.deepEqual(torpedoPath('b', 3)[0], [3, 9]);
  assert.ok(weaponCells({ w: 'air', x: 0, y: 12 }, 14) && !weaponCells({ w: 'air', x: 0, y: 12 }) && weaponCells({ w: 'torpedo', side: 'l', i: 13 }, 14) && !weaponCells({ w: 'torpedo', side: 't', i: 13 }, 14));
});

test('2 vs 2: navbat jamoadan jamoaga, umumiy dengiz, g‘alaba, revansh', () => {
  const { g, ps: [a, b, c, d] } = battle();
  const order = [];
  for (let i = 0; i < 5; i++) { order.push(g.turn.name); assert.ok(g.shoot(g.turn, 9, 4 + i)); }
  assert.deepEqual([order[0], order[2], order[4]].join('') === 'aba' && order[1] !== order[3], true, order.join());
  assert.ok(!g.shoot(a, 1, 1) || g.turn === a);
  g.turn = a;
  for (const s of [...TOP, ...LOW]) for (const [x, y] of shipCells(s)) assert.ok(g.shoot(a, x, y), `${x},${y}`);
  assert.deepEqual([g.phase, g.view(a).winner, g.view(b).winner, g.view(c).winner, a.wins, b.wins, c.wins], ['finished', 'me', 'me', 'foe', 1, 1, 0]);
  assert.ok([a, b, c].every((p) => g.rematch(p)) && g.phase === 'finished' && g.rematch(d) && g.phase === 'placing');
  assert.equal(g.teams[0].shots.length, 140);
});

test('2 vs 2: sheriklar bir-birini ko‘radi, raqib ko‘rmaydi', () => {
  const g = new Game('arsenal', 4), [a, b, c] = ['a', 'b', 'c', 'd'].map((name) => g.add({ name }));
  a.draft = { ships: TOP, mines: [], flak: null };
  b.draft = { ships: LOW, mines: [{ x: 9, y: 13 }], flak: null };
  assert.ok(!g.draft(a, { ships: LOW, mines: [], flak: null }), 'sherikniki ustiga');
  assert.ok(!g.draft(a, { ships: TOP, mines: [{ x: 9, y: 13 }], flak: null }), 'sherik minasi ustiga');
  assert.ok(!g.draft(a, { ships: TOP, mines: [{ x: 0, y: 0 }], flak: null }) && !g.draft(a, { ships: TOP, mines: null }) && !g.draft(a, { ships: TOP, mines: [], flak: { y: 11 } }));
  assert.ok(g.draft(a, { ships: TOP, mines: [{ x: 9, y: 6 }], flak: { y: 10 } }));
  assert.deepEqual([g.view(b).mate.mines, g.view(b).mate.flak], [[{ x: 9, y: 6 }], { y: 10 }]);
  assert.ok(((v) => !v.foe.ships.length && !v.foe.mines.length && !v.foe.flaks.length && !v.crew.concat(v.foes).some((q) => q.ships || q.mines || q.flak || q.draft))(g.view(c)), 'raqib joylashni ko‘rmaydi');
  assert.ok(!g.place(a, TOP, { ...NONE, mine: 1 }, [{ x: 9, y: 6 }], { y: 10 }), 'zenit to‘plamda yo‘q');
  assert.ok(g.place(a, TOP, { ...NONE, mine: 1, flak: 1 }, [{ x: 9, y: 6 }], { y: 10 }) && !g.draft(a, { ships: TOP, mines: [], flak: null }));
});

test('2 vs 2: arsenal — radar jamoaga, ikki zenit alohida, pastki qatorlar', () => {
  const { g, ps: [a, b, c, d] } = battle('arsenal', { ...NONE, radar: 1, torpedo: 1, jet: 1 });
  assert.ok(g.use(a, { w: 'radar', x: 1, y: 8 }) && g.turn === a);
  assert.deepEqual([g.view(b).last.count, g.view(c).last.count, g.view(b).foe.scans.length], [3, undefined, 1]);
  assert.ok(!JSON.stringify(g.view(c)).includes('cells'));
  g.teams[1].flaks = [{ y: 0 }, { y: 10 }];
  assert.ok(g.use(a, { w: 'jet', x: 0, y: 12, h: true }));
  assert.deepEqual([g.last.result, g.teams[1].flaks, g.turn.team], ['flak', [{ y: 0 }], 1]);
  g.turn = a;
  assert.ok(g.use(a, { w: 'torpedo', side: 'b', i: 0 }));
  assert.deepEqual([g.last.hits[0], g.turn], [{ x: 0, y: 12, result: 'sunk' }, a]);
  assert.deepEqual(g.view(b).foe.ships.map((s) => [s.x, s.y]), [[0, 12]]);
  assert.equal(g.view(d).me.ships.length, 14);
});

test('2 vs 2: chiqib ketish va jamoa almashtirish', () => {
  const { g, ps: [a, b, c, d] } = battle();
  assert.equal(g.turn, a);
  g.leave(a);
  assert.deepEqual([g.phase, g.turn === b], ['battle', true], 'sherigi davom etadi');
  g.shoot(b, 9, 9);
  g.shoot(g.turn, 9, 9);
  assert.equal(g.turn, b, 'jamoalar baribir almashib otadi');
  g.leave(b);
  assert.deepEqual([g.phase, g.reason, g.view(c).winner, g.rematch(d)], ['finished', 'left', 'me', false]);
  const w = new Game('classic', 4), x = w.add({}), y = w.add({});
  assert.ok(w.swap(y) && y.team === 1 && w.add({}).team === 0 && !w.swap(y) && w.swap(x));
  assert.deepEqual([w.add({}).team, w.phase], [0, 'placing']);
  w.leave(x);
  assert.deepEqual([w.phase, w.players.length, w.teams], ['waiting', 3, null]);
});

test('kapitan ikki yarador kemada ham adashmaydi, 14 qatorni taniydi', () => {
  const shots = Array(140).fill('.');
  for (const i of [0, 1, 135]) shots[i] = 'x';
  for (let i = 0; i < 200; i++) {
    const { x, y } = aim({ shots: shots.join(''), ships: [], scans: [] });
    assert.ok([2, 134, 136, 125].includes(y * 10 + x), `${x},${y}`);
  }
});

test('2 vs 2 reyting', async () => {
  const s = await openLocal(), S = { shots: 30, hits: 20, sunk: 10 };
  for (const id of [1, 2, 3, 4, 5]) await s.login(id, 'o' + id);
  const play = (ids, left) => s.recordTeam({ mode: 'arsenal', players: ids.map((id) => ({ id, left: id === left, ...S })) });
  assert.deepEqual((await play([1, 2, 3, 4])).map((x) => x.delta), [16, 16, -16, -16]);
  const [r] = await s.recent(3, 'team'), [w] = await s.recent(1, 'team');
  assert.deepEqual([r.won, r.delta, r.name, w.won, w.name], [false, -16, 'o1, o2', true, 'o3, o4']);
  assert.deepEqual([(await s.get(1, 'team')).wins, (await s.get(1)).games, (await s.top('team')).length], [1, 0, 4]);
  const gone = await play([1, 2, 3, 4], 2);
  assert.ok(gone[0].delta > 0 && gone[1].delta === 0 && (await s.get(2, 'team')).wins === 1);
  for (let i = 2; i < PAIR_LIMIT; i++) await play([1, 2, 3, 4]);
  assert.deepEqual((await play([1, 2, 3, 4])).map((x) => x.delta), [0, 0, 0, 0]);
  assert.ok((await play([1, 3, 2, 4]))[0].delta > 0, 'sheriklar raqib bo‘lsa alohida hisob');
});

test('2 vs 2 server orqali: qidiruv, joylash, reyting, kapitanlar', async (t) => {
  const store = await openLocal();
  const { server, wss, rooms } = createServer({ store, devLogin: true, botMs: 2, awayMs: 80 });
  await new Promise((r) => server.listen(0, r));
  t.after(() => { wss.clients.forEach((c) => c.terminate()); server.close(); });
  const connect = async (dev) => {
    const ws = new WebSocket(`ws://localhost:${server.address().port}`), c = { ws, send: (m) => ws.send(JSON.stringify(m)) };
    ws.on('message', (d) => { const m = JSON.parse(d); c[m.t] = m; });
    c.until = async (f) => { for (let i = 0; i < 600; i++) { if (c.state && f(c.state)) return c.state; await new Promise((r) => setTimeout(r, 10)); } throw new Error('kelmadi: ' + f); };
    await new Promise((r) => ws.on('open', r));
    c.send({ t: 'auth', dev, name: `o${dev}` });
    return c;
  };
  const P = await Promise.all([1, 2, 3, 4].map(connect)), [a, b, c, d] = P;
  for (const [i, p] of P.entries()) { p.send({ t: 'find', size: 4 }); await a.until((s) => s.crew?.length === i + 1); }
  const { code } = await a.until((s) => s.phase === 'placing');
  const { game } = rooms.get(code);
  await b.until((s) => s.mate?.ships?.length === 7);
  // sherikning surishi darhol yetadi, to'qnashsa rad etiladi
  const mine = a.state.me.ships, moved = randomFleet(TEAM_FLEET, 14, { ships: b.state.me.ships, mines: [] }) ?? mine;
  a.send({ t: 'draft', ships: moved, mines: [], flak: null });
  await b.until((s) => JSON.stringify(s.mate.ships) === JSON.stringify(moved));
  a.send({ t: 'draft', ships: b.state.me.ships, mines: [], flak: null });
  await a.until((s) => s.fix && JSON.stringify(s.me.ships) === JSON.stringify(moved));
  for (const p of P) p.send({ t: 'place', ships: (await p.until((s) => s.phase === 'placing')).me.ships });
  await a.until((s) => s.phase === 'battle');
  const [us, them] = [game.teams[game.players[0].team], game.teams[1 - game.players[0].team]];
  game.turn = us.crew[0];
  const cells = them.ships.flatMap(shipCells);
  for (const [x, y] of cells.slice(0, -1)) assert.ok(game.shoot(us.crew[0], x, y));
  const [x, y] = cells.at(-1);
  a.send({ t: 'shoot', x, y });
  const end = await d.until((s) => s.phase === 'finished' && s.me.delta !== null);
  assert.deepEqual([end.winner, end.me.delta, end.crew.map((q) => q.delta).sort((p, q) => p - q)], ['foe', -16, [-16, -16, 16, 16]]);

  // do'st xonasi: jamoa almashtirish, bo'sh joyga kapitanlar
  a.send({ t: 'create', size: 4, mode: 'arsenal' });
  const second = (await a.until((s) => s.phase === 'waiting')).code;
  c.send({ t: 'join', code: second });
  await c.until((s) => s.code === second && s.me.team === 0);
  c.send({ t: 'side' });
  await a.until((s) => s.crew.find((q) => q.side === 'foe'));
  a.send({ t: 'fill' });
  const st = await a.until((s) => s.phase === 'placing');
  assert.ok(st.mate.bot && st.mate.ready);
  c.send({ t: 'leave' });
  await a.until((s) => s.phase === 'waiting' && s.crew.length === 1);
  a.send({ t: 'leave' });

  // yolg'iz mashq: Kapitan sherik, o'yin oxirigacha boradi
  a.send({ t: 'practice', size: 4, mode: 'arsenal' });
  const p = await a.until((s) => s.phase === 'placing' && s.code !== second);
  assert.deepEqual([p.mate.name, p.foes.map((f) => f.name)], ['Kapitan', ['Qaroqchi', 'Mayoqchi']]);
  a.send({ t: 'place', ships: p.me.ships, kit: NONE, mines: [], flak: null });
  const g = rooms.get(p.code).game, me = g.players.find((q) => !q.bot);
  let sent = 0;
  for (let i = 0; i < 2500 && g.phase !== 'finished'; i++) {
    if (g.turn === me && a.state.turn === 'me' && (a.state.last?.no ?? 0) === g.shotNo && sent <= g.shotNo) { sent = g.shotNo + 1; a.send({ t: 'shoot', ...aim(a.state.foe) }); }
    await new Promise((r) => setTimeout(r, 5));
  }
  const fin = await a.until((s) => s.phase === 'finished');
  assert.deepEqual([fin.me.delta, fin.crew.length], [null, 4]);
  a.send({ t: 'rematch' });
  await a.until((s) => s.phase === 'placing' && s.crew.filter((q) => q.ready).length === 3);
});
