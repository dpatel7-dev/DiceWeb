// DiceOS's gossip speaks the same encryption as gossip in Terminal (src/e2e.js of dpatel7-dev/gossip).
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const C = require('../js/gossipcrypto.js');

test('ChaCha20-Poly1305 matches Node (OpenSSL)', () => {
  for (const n of [0, 1, 15, 16, 17, 63, 64, 65, 300]) {
    const key = crypto.randomBytes(32), nonce = crypto.randomBytes(12), aad = crypto.randomBytes(n % 40), pt = crypto.randomBytes(n);
    const c = crypto.createCipheriv('chacha20-poly1305', key, nonce, { authTagLength: 16 });
    c.setAAD(aad, { plaintextLength: pt.length });
    const want = Buffer.concat([c.update(pt), c.final(), c.getAuthTag()]);
    assert.deepStrictEqual(Buffer.from(C.aeadSeal(key, nonce, pt, aad)), want, 'seal ' + n);
    assert.deepStrictEqual(Buffer.from(C.aeadOpen(key, nonce, want, aad)), pt, 'open ' + n);
  }
  const key = crypto.randomBytes(32), nonce = crypto.randomBytes(12), boxed = C.aeadSeal(key, nonce, Buffer.from('hi'), Buffer.alloc(0));
  boxed[0] ^= 1;
  assert.throws(() => C.aeadOpen(key, nonce, boxed, Buffer.alloc(0)));
});

// gossip's own e2e.js, when its repo is next to this one
let E = null;
try { E = require('../../gossip/src/e2e.js'); } catch (e) { E = null; }
test('a message sealed here opens in gossip, and the other way round', { skip: !E && 'gossip repo not next to DiceWeb' }, async () => {
  const mine = await C.createIdentity(), theirs = E.createIdentity();
  assert.ok(E.validBundle(C.bundleOf(mine)), 'gossip accepts our keys');
  assert.ok(await C.validBundle(E.bundleOf(theirs)), 'we accept gossip\'s keys');
  const conv = C.dmConv('dice-me', 'friend');
  const env = await C.seal({ identity: mine, from: 'dice-me', conv, recipients: [{ name: 'friend', dhPub: theirs.dhPub }], payload: { text: 'hello from DiceOS' } });
  assert.deepStrictEqual(E.open({ identity: theirs, me: 'friend', env, senderSignPub: mine.signPub }), { text: 'hello from DiceOS' });
  const back = E.seal({ identity: theirs, from: 'friend', conv, recipients: [{ name: 'dice-me', dhPub: mine.dhPub }], payload: { text: 'hi back, from Terminal' } });
  assert.deepStrictEqual(await C.open({ identity: mine, me: 'dice-me', env: back, senderSignPub: theirs.signPub }), { text: 'hi back, from Terminal' });
  await assert.rejects(C.open({ identity: mine, me: 'dice-me', env: back, senderSignPub: mine.signPub }), /bad_signature/);
  assert.ok(E.checkAuthProof(mine.signPub, 'n0nce', 'dice-me', await C.authProof(mine, 'n0nce', 'dice-me')), 'sign-in proof');
  assert.strictEqual(await C.safetyNumber(mine.signPub, theirs.signPub), E.safetyNumber(mine.signPub, theirs.signPub));
});
