import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { Game } from '../server/game.js';
import { KITS, aim, pickWeapon } from '../server/captain.js';
import { createServer } from '../server/index.js';
import { openLocal } from '../server/store.js';
import { DEFAULT_KIT, layFlak, layMines, randomFleet, shipCells, validKit, validMines } from '../docs/js/rules.js';

const fleet = () => [
  { x: 0, y: 0, len: 4, h: true }, { x: 5, y: 0, len: 3, h: true }, { x: 0, y: 2, len: 3, h: true },
  { x: 4, y: 2, len: 2, h: true }, { x: 7, y: 2, len: 2, h: true }, { x: 0, y: 4, len: 2, h: true },
  { x: 3, y: 4, len: 1, h: true }, { x: 5, y: 4, len: 1, h: true }, { x: 7, y: 4, len: 1, h: true },
  { x: 9, y: 9, len: 1, h: true },
];
const NONE = { radar: 0, torpedo: 0, air: 0, jet: 0, mine: 0, flak: 0 };
const KIT = { ...NONE, radar: 2, torpedo: 1, mine: 3 };
function battle(kit = DEFAULT_KIT, mines = [{ x: 9, y: 4 }]) {
  const g = new Game('arsenal');
  const a = g.add({ name: 'A' }), b = g.add({ name: 'B' });
  g.nextFirst = a;
  assert.ok(g.place(a, fleet(), kit, layMines(kit.mine, fleet()), layFlak(kit.flak)));
  assert.ok(g.place(b, fleet(), { ...NONE, mine: mines.length }, mines));
  return { g, a, b };
}
const at = (p, x, y) => p.shots[y * 10 + x];

test('byudjet va minalar', () => {
  assert.ok(validKit(DEFAULT_KIT) && validKit(KIT) && KITS.every(validKit));
  assert.ok(!validKit({ ...NONE, jet: 2, radar: 1 }), 'byudjetdan oshgan');
  assert.ok(validKit({ ...NONE, jet: 2, mine: 1 }) && !validKit({ ...NONE, mine: 5 }) && !validKit({ ...NONE, radar: -1 }));
  assert.ok(!validKit(null) && !validKit({}) && !validKit({ ...DEFAULT_KIT, air: 0.5 }));
  assert.ok(!validMines([{ x: 0, y: 0 }], 1, fleet()), 'kema ustida');
  assert.ok(!validMines([{ x: 9, y: 5 }, { x: 9, y: 5 }], 2, fleet()), 'takror');
  assert.ok(!validMines([{ x: 10, y: 5 }], 1, fleet()) && !validMines([], 1, fleet()) && !validMines(null, 0, fleet()));
  const g = new Game('arsenal'), a = g.add({}); g.add({});
  assert.ok(!g.place(a, fleet()), 'to‘plamsiz bo‘lmaydi');
});

test('torpeda: birinchi kema, o‘tgan kataklar, mina himoyasi', () => {
  let { g, a, b } = battle();
  assert.ok(g.use(a, { w: 'torpedo', side: 'b', i: 3 })); // pastdan yuqoriga: (3,9)..(3,4)
  assert.deepEqual([g.last.result, g.last.x, g.last.y, a.kit.torpedo], ['sunk', 3, 4, 0]);
  assert.deepEqual([at(b, 3, 9), at(b, 3, 6), at(b, 3, 4), at(b, 3, 0)], ['-', '-', '#', '.']);
  assert.equal(g.turn, a, 'tekkach yana otadi');
  assert.ok(!g.use(a, { w: 'torpedo', side: 'l', i: 0 }), 'tugagan');

  ({ g, a, b } = battle());
  assert.ok(g.use(a, { w: 'torpedo', side: 'r', i: 4 }));
  assert.deepEqual([g.last.result, at(b, 9, 4), at(b, 7, 4), b.mines.length], ['mine', 'm', '.', 0]);
  assert.equal(g.turn, b, 'mina to‘xtatdi, navbat raqibga');

  ({ g, a, b } = battle());
  assert.ok(g.use(a, { w: 'torpedo', side: 'l', i: 7 }));
  assert.equal(g.last.result, 'miss');
  assert.equal(g.turn, b);
  assert.ok(b.shots.slice(70, 80).every((c) => c === '-'));
});

test('mina cho‘kkan kema yonida ham torpedani to‘xtatadi, oddiy o‘q uni yo‘q qiladi', () => {
  let { g, a, b } = battle(DEFAULT_KIT, [{ x: 8, y: 5 }]);
  g.shoot(a, 7, 4);
  assert.equal(at(b, 8, 5), '-');
  g.use(a, { w: 'torpedo', side: 'r', i: 5 });
  assert.deepEqual([g.last.result, g.last.x, at(b, 8, 5)], ['mine', 8, 'm']);
  ({ g, a, b } = battle());
  g.shoot(a, 9, 4);
  assert.deepEqual([g.last.result, b.mines.length, g.turn === b], ['mine', 0, true]);
});

test('aviazarba va radar', () => {
  const { g, a, b } = battle({ ...NONE, radar: 1, air: 2 });
  assert.ok(g.use(a, { w: 'radar', x: 4, y: 3 })); // (3..5, 2..4): (4,2),(5,2),(3,4),(5,4)
  assert.deepEqual([g.last.count, g.turn === a, g.view(a).foe.scans], [4, true, [{ x: 4, y: 3, n: 4, cells: [[4, 2], [5, 2], [3, 4], [5, 4]] }]]);
  assert.ok(!g.use(a, { w: 'radar', x: 4, y: 3 }));
  assert.ok(g.use(a, { w: 'air', x: 0, y: 0 }));
  assert.deepEqual([g.last.result, g.last.hits.map((h) => h.result).join()], ['hit', 'hit,hit,miss,miss']);
  assert.equal(g.turn, a);
  for (const bad of [{ x: 9, y: 0 }, { x: 0, y: -1 }, { x: '1', y: 1 }, {}]) assert.ok(!g.use(a, { w: 'air', ...bad }));
  assert.ok(!g.use(a, { w: 'mine', x: 1, y: 1 }) && !g.use(a, { w: 'constructor' }) && !g.use(a, {}));
  assert.ok(g.use(a, { w: 'air', x: 8, y: 6 }));
  assert.equal(g.turn, b);
});

test('qiruvchi: 4×2 va 2×4', () => {
  const { g, a, b } = battle({ ...NONE, jet: 2 });
  for (const bad of [{ x: 7, y: 0, h: true }, { x: 0, y: 7, h: false }, { x: 0, y: 0 }, { x: 0, y: 0, h: 1 }]) assert.ok(!g.use(a, { w: 'jet', ...bad }));
  assert.ok(g.use(a, { w: 'jet', x: 0, y: 0, h: true }));
  assert.deepEqual([g.last.result, g.last.h, a.stats.sunk, a.kit.jet, g.turn === a], ['sunk', true, 1, 1, true]);
  assert.ok(b.shots.slice(0, 4).every((c) => c === '#'));
  assert.ok(g.use(a, { w: 'jet', x: 8, y: 4, h: false })); // mina (9,4) ham shu yerda
  assert.deepEqual([g.last.hits.length, g.last.result, b.mines.length, g.turn === b], [8, 'mine', 0, true]);
});

test('zenit: joyiga kirgan birinchi samolyotni uradi', () => {
  const g = new Game('arsenal'), a = g.add({}), b = g.add({});
  g.nextFirst = a;
  g.place(a, fleet(), { ...NONE, air: 1, jet: 1 }, []);
  const guard = { ...NONE, flak: 1 };
  for (const bad of [null, undefined, { y: 7 }, { y: -1 }, { y: 0.5 }, {}]) assert.ok(!g.place(b, fleet(), guard, [], bad));
  assert.ok(!g.place(b, fleet(), NONE, [], { y: 0 }), 'sotib olinmagan');
  assert.ok(!validKit({ ...NONE, flak: 2 }), 'faqat bitta');
  assert.ok(g.place(b, fleet(), guard, [], { y: 1 }));
  const before = b.shots.join('');
  assert.ok(g.use(a, { w: 'jet', x: 0, y: 0, h: true })); // pastki qatori zonada
  assert.deepEqual([g.last.result, g.last.hits.length, b.shots.join(''), b.flak, a.kit.jet, g.turn === b], ['flak', 0, before, null, 0, true]);
  assert.ok(!('flak' in g.last) && g.view(a).foe.flak === null, 'joyi oshkor bo‘lmaydi');
  g.turn = a;
  assert.ok(g.use(a, { w: 'air', x: 3, y: 0 }));
  assert.equal(g.last.result, 'hit', 'sarflangan');
});

test('kapitan radar ko‘rgan kemaga otadi, bo‘sh kataklarga otmaydi', () => {
  for (let n = 0; n < 500; n++) {
    const { g, a, b } = battle({ ...NONE, radar: 1, torpedo: 2 });
    g.use(a, { w: 'radar', x: 4, y: 3 });
    const v = g.view(a), { x, y } = aim(v.foe);
    assert.equal(pickWeapon(v, () => 0), null);
    assert.ok(b.ships.some((s) => shipCells(s).some(([p, q]) => p === x && q === y)), `${x},${y}`);
  }
});

test('maxfiylik: minalar va raqib to‘plami ko‘rinmaydi', () => {
  const { g, a } = battle();
  const v = g.view(a);
  assert.deepEqual([v.foe.mines, 'kit' in v.foe, v.mode], [[], false, 'arsenal']);
  assert.equal(new Game().mode, 'classic');
  assert.ok(!new Game().use(a, { w: 'air', x: 0, y: 0 }));
});

test('kapitan arsenal bilan ham doim qonuniy yuradi', (t) => {
  let used = 0, moves = 0;
  for (let n = 0; n < 60; n++) {
    const g = new Game('arsenal'), ps = [g.add({}), g.add({})];
    for (const p of ps) { const ships = randomFleet(), kit = KITS[n % KITS.length]; assert.ok(g.place(p, ships, kit, layMines(kit.mine, ships), layFlak(kit.flak))); }
    while (g.phase === 'battle') {
      const p = g.turn, v = g.view(p), w = pickWeapon(v);
      if (w) { assert.ok(g.use(p, w), JSON.stringify(w)); used++; } else { const { x, y } = aim(v.foe); assert.ok(g.shoot(p, x, y)); }
      assert.ok(++moves < 60 * 250);
    }
  }
  t.diagnostic(`o'yiniga qurol: ${(used / 60).toFixed(1)}, yurish: ${(moves / 60).toFixed(0)}`);
  assert.ok(used > 60);
});

test('server: arsenal xonasi, alohida reyting', async (t) => {
  const store = await openLocal();
  const { server, wss, rooms } = createServer({ store, devLogin: true, botMs: 5 });
  await new Promise((r) => server.listen(0, r));
  t.after(() => { wss.clients.forEach((c) => c.terminate()); server.close(); });
  const client = async (dev, name) => {
    const ws = new WebSocket(`ws://localhost:${server.address().port}`);
    const c = { msgs: [], send: (m) => ws.send(JSON.stringify(m)) };
    ws.on('message', (d) => c.msgs.push(JSON.parse(d)));
    c.until = async (f) => {
      for (let i = 0; i < 500; i++) { const m = c.msgs.findLast(f); if (m) return m; await new Promise((r) => setTimeout(r, 10)); }
      throw new Error('xabar kelmadi: ' + f);
    };
    await new Promise((r) => ws.on('open', r));
    c.send({ t: 'auth', dev, name });
    return c;
  };
  const a = await client(1, 'Ali'), b = await client(2, 'Vali');
  a.send({ t: 'create', mode: 'arsenal' });
  const { code } = await a.until((m) => m.t === 'joined');
  b.send({ t: 'join', code });
  await b.until((m) => m.phase === 'placing' && m.mode === 'arsenal' && m.foe.rating === 1000);
  for (const c of [a, b]) { const ships = randomFleet(); c.send({ t: 'place', ships, kit: DEFAULT_KIT, mines: layMines(DEFAULT_KIT.mine, ships), flak: layFlak(DEFAULT_KIT.flak) }); }
  await a.until((m) => m.phase === 'battle');
  const { game } = rooms.get(code);
  game.turn = game.players[0];
  a.send({ t: 'use', w: 'radar', x: 5, y: 5 });
  assert.equal((await b.until((m) => m.last?.weapon === 'radar')).last.by, 'foe');
  for (const [x, y] of game.players[1].ships.flatMap(shipCells)) a.send({ t: 'shoot', x, y });
  assert.deepEqual((await a.until((m) => m.me?.delta)).me.rating, 1016);
  assert.deepEqual([(await store.get(1)).rating, (await store.get(1, 'arsenal')).rating, (await store.get(1, 'arsenal')).place], [1000, 1016, 1]);
  assert.deepEqual([(await store.top()).length, (await store.top('arsenal')).length], [0, 2]);
  assert.deepEqual([(await store.recent(1)).length, (await store.recent(1, 'arsenal')).length], [0, 1]);
  b.send({ t: 'top', mode: 'arsenal' });
  assert.equal((await b.until((m) => m.t === 'top')).rows[0].name, 'Ali');
  a.send({ t: 'practice', mode: 'arsenal' });
  assert.ok(await a.until((m) => m.foe?.bot && m.foe.ready && m.mode === 'arsenal'));
});
