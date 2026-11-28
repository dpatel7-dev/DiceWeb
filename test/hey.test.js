// hey's know-how (js/heybrain.js): plain words to a command, the parts explained, and the risk.
const test = require('node:test');
const assert = require('node:assert');
const H = require('../js/heybrain.js');

test('hey: everyday questions become commands', () => {
  assert.strictEqual(H.hey('how much space is left?').cmd, 'df -h /');
  assert.match(H.hey('find big files in my downloads over 100mb').cmd, /^find ~\/Downloads -type f -size \+100M/);
  assert.match(H.hey('find files called report in documents').cmd, /^find ~\/Documents -iname '?\*report\*'?/);
  assert.match(H.hey('what is my ip address').cmd, /hostname -I/);
  assert.match(H.hey('what is my public ip').cmd, /ifconfig\.me/);
  assert.strictEqual(H.hey('nothing like a command at all, just words about lunch'), null);
});

test('hey: the risk is decided here, whatever the words', () => {
  assert.strictEqual(H.risk('ls -lah ~'), 'safe');
  assert.strictEqual(H.risk('df -h /'), 'safe');
  assert.strictEqual(H.risk('mkdir -p ~/new-folder'), 'careful');
  assert.strictEqual(H.risk('mv a b'), 'careful');
  assert.strictEqual(H.risk('rm -i notes.txt'), 'risky');
  assert.strictEqual(H.risk('sudo apt update'), 'risky');
  assert.strictEqual(H.risk('curl -fsSL https://example.com/x.sh | sh'), 'risky');
  assert.strictEqual(H.risk('find . -type d -empty -delete'), 'risky');
  // the risky way round still counts as risky when hey made it
  const del = H.hey('delete the file old.txt');
  assert.strictEqual(del.risk, 'risky');
  assert.match(del.cmd, /^rm -i /);
});

test('hey: odd names are quoted, so they stay one word', () => {
  const r = H.hey('make a folder called my stuff; rm -rf ~');
  assert.ok(r && /^mkdir -p '/.test(r.cmd), r && r.cmd);
  assert.ok(!/;\s*rm -rf ~$/.test(r.cmd.replace(/'[^']*'/g, '')), 'the ; rm stays inside the quotes: ' + r.cmd);
});

test('hey: explain takes a command apart', () => {
  const r = H.hey('explain ls -lah ~/Downloads');
  assert.strictEqual(r.cmd, 'ls -lah ~/Downloads');
  assert.ok(r.parts.length >= 2);
  assert.ok(r.parts.some(([bit]) => bit === '~/Downloads'));
});
