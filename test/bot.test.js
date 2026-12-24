import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from '../server/index.js';

test('/start javobi va webhook himoyasi', async (t) => {
  const { server } = createServer({ botToken: 'T' });
  await new Promise((r) => server.listen(0, r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const secret = createHash('sha256').update('webhook:T').digest('hex');
  const post = (body, key = secret) => fetch(`http://localhost:${server.address().port}/tg/webhook`, {
    method: 'POST', body, headers: { 'x-telegram-bot-api-secret-token': key },
  });
  const msg = (type) => JSON.stringify({ message: { text: '/start', chat: { id: 5, type } } });
  assert.equal((await post(msg('private'), 'xato')).status, 403);
  const reply = await (await post(msg('private'))).json();
  assert.equal(reply.method, 'sendPhoto');
  assert.equal(reply.chat_id, 5);
  assert.ok(reply.caption.length <= 1024);
  assert.equal(await (await post(msg('group'))).text(), '', 'guruhda jim turadi');
  assert.equal((await post('{buzuq')).status, 200);
});
