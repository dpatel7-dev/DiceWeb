// Notes' formatting (js/markdown.js).
const test = require('node:test');
const assert = require('node:assert');
const MD = require('../js/markdown.js');

test('notes: Markdown comes out as tidy, safe HTML', () => {
  const html = MD.render('# Trip\n\nPack **light**, and *early*.\n\n- [ ] socks\n- [x] passport\n\n1. one\n2. two\n\n> keep calm\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\n```\n<b>not bold</b>\n```\n\nSee [[Packing list]] and #travel, or https://example.com/a.');
  assert.match(html, /<h1 class="md-h">Trip<\/h1>/);
  assert.match(html, /<b>light<\/b>/);
  assert.match(html, /<i>early<\/i>/);
  assert.match(html, /<li class="md-task"><input type="checkbox" data-line="4" aria-label="Done"> <span>socks/);
  assert.match(html, /<li class="md-task done"><input type="checkbox" data-line="5" checked/);
  assert.match(html, /<ol><li><span>one/);
  assert.match(html, /<blockquote><p>keep calm<\/p><\/blockquote>/);
  assert.match(html, /<table class="md-table"><thead><tr><th>a<\/th>/);
  assert.match(html, /<pre class="md-code"><code>&lt;b&gt;not bold&lt;\/b&gt;<\/code><\/pre>/);
  assert.match(html, /<a class="md-wiki" data-note="Packing list" href="#">Packing list<\/a>/);
  assert.match(html, /<a class="md-tag" data-tag="travel" href="#">#travel<\/a>/);
  assert.match(html, /<a href="https:\/\/example.com\/a\." target="_blank"/);
});

test('notes: nothing typed into a note can run', () => {
  const bad = MD.render('<img src=x onerror=alert(1)> [click](javascript:alert(1)) [[a" onmouseover="x]] **<script>**');
  assert.ok(!/<img|<script|href="javascript:|onmouseover="x/.test(bad), bad);
});

test('notes: checklists, tags, links and lists that carry on', () => {
  const t = 'Shopping\n- [ ] milk\n- [x] eggs\n  - [ ] bread #weekly\n`#notatag` [[Recipes]]';
  assert.deepStrictEqual(MD.tasks(t), { total: 3, done: 1 });
  assert.strictEqual(MD.toggle(t, 1).split('\n')[1], '- [x] milk');
  assert.strictEqual(MD.toggle(t, 2).split('\n')[2], '- [ ] eggs');
  assert.deepStrictEqual(MD.tags(t), ['weekly']);
  assert.deepStrictEqual(MD.links(t), ['Recipes']);
  assert.strictEqual(MD.enter('- [x] milk'), '- [ ] ');
  assert.strictEqual(MD.enter('  - socks'), '  - ');
  assert.strictEqual(MD.enter('3. three'), '4. ');
  assert.strictEqual(MD.enter('- '), '');
  assert.strictEqual(MD.enter('just words'), null);
  assert.strictEqual(MD.snippet('# Title\n- [ ] **milk** and [[eggs]]'), 'Title milk and eggs');
});
