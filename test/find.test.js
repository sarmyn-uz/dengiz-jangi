import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createServer } from '../server/index.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('tasodifiy raqib', async (t) => {
  const { server, wss, rooms } = createServer({ devLogin: true, seekMs: 250 });
  await new Promise((r) => server.listen(0, r));
  t.after(() => { wss.clients.forEach((c) => c.terminate()); server.close(); });
  const connect = async (dev) => {
    const ws = new WebSocket(`ws://localhost:${server.address().port}`), c = { ws, joined: 0, send: (m) => ws.send(JSON.stringify(m)) };
    ws.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'state') c.s = m; if (m.t === 'joined') { c.joined++; c.token = m.token; } });
    await new Promise((r) => ws.on('open', r));
    if (dev) c.send({ t: 'auth', dev, name: `o${dev}` });
    return c;
  };
  const [a, b, c, d, e] = await Promise.all([1, 2, 3, 4, 1].map(connect));

  a.send({ t: 'find' }); await wait(40);
  assert.deepEqual([a.s.phase, a.s.open], ['waiting', true]);
  e.send({ t: 'find' }); await wait(40);
  assert.equal(e.s.phase, 'waiting', 'o‘ziga o‘zi raqib bo‘lmaydi');
  e.send({ t: 'leave' });
  c.send({ t: 'find', mode: 'arsenal' }); await wait(40);
  assert.equal(c.s.phase, 'waiting', 'boshqa rejim');
  d.send({ t: 'create' }); await wait(40);
  assert.equal(d.s.open, false);
  a.send({ t: 'ping' }); // band kompyuterda ham jim sanalmasin
  b.send({ t: 'find' }); await wait(40);
  assert.deepEqual([a.s.phase, b.s.phase, a.s.foe.name, a.s.code === b.s.code], ['placing', 'placing', 'o2', true]);
  assert.equal(d.s.phase, 'waiting', 'do‘st uchun xonaga begona tushmaydi');

  // raqib ketdi: a yana qidiruvda. Jim qolgan (ping yubormagan) o'yinchi berilmaydi, ping kelgach birlashadi.
  b.send({ t: 'leave' }); await wait(300);
  assert.deepEqual([a.s.phase, a.s.open], ['waiting', true]);
  b.send({ t: 'find' }); await wait(40);
  assert.equal(b.s.phase, 'waiting', 'jim o‘yinchi berilmaydi');
  const before = rooms.size;
  a.send({ t: 'ping' }); await wait(40);
  assert.deepEqual([a.s.phase, b.s.phase, a.s.code === b.s.code, rooms.size], ['placing', 'placing', true, before - 1]);

  // qidiruvda uzilish: xona saqlanadi, qaytganda davom etadi
  c.ws.terminate(); await wait(40);
  const c2 = await connect(3); c2.send({ t: 'resume', code: c.s.code, token: c.token }); await wait(40);
  assert.deepEqual([c2.s.phase, c2.s.open], ['waiting', true]);
  d.send({ t: 'find', mode: 'arsenal' }); await wait(40);
  assert.deepEqual([c2.s.phase, d.s.phase, d.s.mode], ['placing', 'placing', 'arsenal']);

  // bir vaqtda 40 kishi: hammasi juft bo'ladi
  const all = await Promise.all(Array.from({ length: 40 }, (_, i) => connect(100 + i)));
  all.forEach((x) => x.send({ t: 'find' })); await wait(200);
  assert.ok(all.every((x) => x.s.phase === 'placing'));
  assert.equal(new Set(all.map((x) => x.s.code)).size, 20);
});
