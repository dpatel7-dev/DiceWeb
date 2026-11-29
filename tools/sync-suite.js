#!/usr/bin/env node
// Copy the suite's own pages into DiceWeb, so hum (and magpie's panel, and den) inside Dice are exactly
// the real ones: the same HTML, CSS and scripts, straight from each app's repository.
//
//   node tools/sync-suite.js [path to the folder holding the app repos]   (default: the folder next to DiceWeb)
//
// For each app: its web/ folder is copied into suite/<app>/, and index.html gets three small changes:
//   1. the light-or-dark lines every suite page has (from the app's own src/look.js), so it follows Dice
//   2. dice.js (Dice's own, kept in suite/<app>/) before anything else: it stands in for the app's server
//   3. the app's scripts wait for dice.js to say the background part (sw.js) is ready
// Files Dice keeps itself (dice.js, sw.js) are never overwritten.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FROM = path.resolve(process.argv[2] || path.join(ROOT, '..'));
const APPS = {
  hum: { files: ['hum.css', 'hum.js', 'garden.js', 'scene.js', 'favicon.svg'], config: { mac: false, panel: true, secret: 'dice', base: 'svc' } },
  magpie: { files: null, config: { mac: false, panel: true, secret: 'dice', base: 'svc' }, modules: { 'kinds.js': 'MagpieKinds' } },
  // den: its page is den.html and its scripts sit under static/ (as den's own server has them)
  den: { files: null, page: 'den.html', dir: 'static', config: '__CONFIG__', code: 'src/files.js' },
};
const OWN = new Set(['dice.js', 'sw.js', 'dice.css']);
// terminal apps: their code, as it is, for js/noderun.js to run (suite/<app>/bundle.json)
const TUI = { tidy: 'bin/tidy.js', hey: 'bin/hey.js' };

function bundle(id, main) {
  main = main || TUI[id];
  const src = path.join(FROM, id), out = path.join(ROOT, 'suite', id);
  if (!fs.existsSync(path.join(src, main))) { console.log(`  skip     ${id} (no ${main})`); return; }
  const pkg = JSON.parse(fs.readFileSync(path.join(src, 'package.json'), 'utf8'));
  const files = { '/app/package.json': fs.readFileSync(path.join(src, 'package.json'), 'utf8') };
  for (const dir of ['bin', 'src']) {
    if (!fs.existsSync(path.join(src, dir))) continue;
    for (const f of fs.readdirSync(path.join(src, dir)).sort()) if (/\.(js|json)$/.test(f)) files[`/app/${dir}/${f}`] = fs.readFileSync(path.join(src, dir, f), 'utf8');
  }
  const data = JSON.stringify({ name: id, version: pkg.version, main, from: `github.com/dpatel7-dev/${id}`, files });
  fs.mkdirSync(out, { recursive: true });
  const b = path.join(out, 'bundle.json');
  const same = fs.existsSync(b) && fs.readFileSync(b, 'utf8') === data;
  if (!same) fs.writeFileSync(b, data);
  console.log(`  ${same ? 'same    ' : 'updated '} ${id} ${pkg.version} (its code, ${Object.keys(files).length} files)`);
}

function sync(id) {
  const spec = APPS[id], src = path.join(FROM, id), web = path.join(src, 'web'), out = path.join(ROOT, 'suite', id);
  if (!fs.existsSync(path.join(web, spec.page || 'index.html'))) { console.log(`  skip     ${id} (no ${spec.page || 'index.html'} in ${web})`); return; }
  if (!fs.existsSync(path.join(out, 'dice.js'))) { console.log(`  skip     ${id} (suite/${id}/dice.js isn't written yet)`); return; }
  const pkg = JSON.parse(fs.readFileSync(path.join(src, 'package.json'), 'utf8'));
  const files = spec.files || fs.readdirSync(web).filter((f) => !f.endsWith('.html') && fs.statSync(path.join(web, f)).isFile());
  let n = 0;
  for (const f of files) {
    if (OWN.has(f)) continue;
    const a = path.join(web, f), b = path.join(out, spec.dir || '', f);
    if (spec.dir) fs.mkdirSync(path.join(out, spec.dir), { recursive: true });
    const data = fs.readFileSync(a);
    if (!fs.existsSync(b) || !fs.readFileSync(b).equals(data)) { fs.writeFileSync(b, data); n++; }
  }
  // modules Dice itself uses too (CommonJS, wrapped so a page can load them: window.<name>)
  for (const [f, name] of Object.entries(spec.modules || {})) {
    const code = fs.readFileSync(path.join(src, 'src', f), 'utf8');
    const wrapped = `// ${id}'s src/${f}, copied by DiceWeb's tools/sync-suite.js\n(function (module) {\n${code}\nwindow.${name} = module.exports;\n})({ exports: {} });\n`;
    const b = path.join(out, f);
    if (!fs.existsSync(b) || fs.readFileSync(b, 'utf8') !== wrapped) { fs.writeFileSync(b, wrapped); n++; }
  }
  // the pages
  for (const pageName of fs.readdirSync(web).filter((f) => f.endsWith('.html'))) {
  let html = fs.readFileSync(path.join(web, pageName), 'utf8');
  let look = '';
  try { look = require(path.join(src, 'src', 'look.js')).script('auto', 'svc/__look'); } catch (e) { look = ''; }
  // inside Dice, the page starts in Dice's own light or dark (and checks for a change more often)
  look = look.replace('var L="auto"', 'var L=(window.__diceLook&&window.__diceLook())||"auto"').replace('},4000)', '},1500)');
  const config = spec.config === '__CONFIG__' ? 'window.__denConfig()' : JSON.stringify(Object.assign({ version: pkg.version }, spec.config)).replace(/</g, '\\u003c');
  html = html.replace('__CONFIG__', config)
    .replace(/<script src="([^"]+\.js)"><\/script>/g, (m, f) => (f === 'dice.js' ? m : `<script type="dice/later" data-src="${f}"></script>`))
    .replace(/<head[^>]*>/i, (m) => `${m}\n<!-- ${id} ${pkg.version}, copied from github.com/dpatel7-dev/${id} by DiceWeb's tools/sync-suite.js -->\n<script src="dice.js"></script>\n${look}`);
  if (fs.existsSync(path.join(out, 'dice.css'))) html = html.replace('</head>', '<link rel="stylesheet" href="dice.css">\n</head>');
  const page = path.join(out, pageName === spec.page ? 'index.html' : pageName);
  if (!fs.existsSync(page) || fs.readFileSync(page, 'utf8') !== html) { fs.writeFileSync(page, html); n++; }
  }
  console.log(`  ${n ? 'updated ' : 'same    '} ${id} ${pkg.version}${n ? ` (${n} file${n === 1 ? '' : 's'})` : ''}`);
  if (spec.code) bundle(id, spec.code);
}

for (const id of process.argv[3] ? process.argv.slice(3) : Object.keys(APPS).concat(Object.keys(TUI))) (TUI[id] ? bundle : sync)(id);
