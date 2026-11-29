// tidy and hey, the real ones, in a window.
//
// They're terminal apps, so inside Dice each gets a window that is a terminal running just that app: its own
// code (suite/<app>/bundle.json, copied unchanged from its repository by tools/sync-suite.js), run by
// js/noderun.js, drawn by Dice's terminal screen (js/vt.js). So tidy is Hazel and tidy's own colours and
// keys, and hey is Biscuit and hey's, exactly as in a terminal on a Mac. Their files are Dice's files.
// On DiceOS (a real computer) they run for real in Terminal instead, on your real files.
(function () {
  'use strict';
  const D = window.Dice;
  const APPS = { tidy: { argv: [] }, hey: { argv: [] } };
  const bundles = {};
  const getBundle = (id) => bundles[id] || (bundles[id] = fetch('suite/' + id + '/bundle.json').then((r) => { if (!r.ok) throw new Error(id + ' isn\'t in this copy of Dice.'); return r.json(); }).catch((e) => { delete bundles[id]; throw e; }));
  const real = () => D.sys && D.sys.info && !D.sys.info.emulated;
  // on DiceOS: the real app, in Terminal (installed first if it isn't yet, the way the website says)
  D.suiteReal = (id, args) => {
    const site = 'https://djp7.pythonanywhere.com';
    const cmd = 'command -v ' + id + ' >/dev/null 2>&1 || curl -fsSL ' + site + '/' + id + '/install.sh | sh; ' + id + (args ? ' ' + args : '');
    D.launch('terminal', { arg: 'run:' + cmd });
  };

  Object.keys(APPS).forEach((id) => D.register({ id, mount(root, ctx) {
    if (real() && !(ctx.arg && /^browser/.test(ctx.arg))) { setTimeout(() => { ctx.close(); D.suiteReal(id); }, 0); return {}; }
    root.classList.add('suite-term');
    root.innerHTML = '<div class="st-screen" tabindex="-1"></div><textarea class="st-keys" aria-label="' + id + ': type here" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false"></textarea><p class="st-wait">Starting ' + id + '…</p>';
    const box = root.querySelector('.st-screen'), keys = root.querySelector('textarea');
    let proc = null, cw = 8, chh = 17, gone = false;
    const vt = new DiceVT(box, { dark: () => true, onReply: (s) => { if (proc) proc.input(s); }, onTitle: () => {}, onColors: () => { root.style.background = getComputedStyle(box).getPropertyValue('--vt-bg') || ''; } });
    vt.focused = true;
    function measure() {
      const probe = document.createElement('span');
      probe.className = 'vt-probe'; probe.textContent = 'MMMMMMMMMM';
      box.appendChild(probe);
      const r = probe.getBoundingClientRect();
      cw = r.width / 10 || 8; chh = r.height || 17;
      probe.remove();
    }
    function fit() {
      if (!box.clientWidth) return;
      measure();
      const cols = Math.max(20, Math.floor((box.clientWidth - 4) / cw)), rows = Math.max(8, Math.floor((box.clientHeight - 4) / chh));
      if (vt.resize(cols, rows) && proc) proc.resize(vt.cols, vt.rows);
    }
    const ro = new ResizeObserver(() => { clearTimeout(fit.t); fit.t = setTimeout(fit, 50); });
    ro.observe(box);
    function start() {
      gone = false;
      vt.reset();
      fit();
      getBundle(id).then((b) => {
        root.querySelector('.st-wait').hidden = true;
        ctx.setTitle(id);
        proc = D.node.run(b, {
          term: { write: (s) => vt.write(s) }, argv: APPS[id].argv, cols: vt.cols, rows: vt.rows, cwd: D.home(),
          env: { DJP7_LOOK: D.night() ? 'dark' : 'light', HOME: D.home() },
          onExit: (code) => {
            proc = null; gone = true;
            if (!code) { ctx.close(); return; }
            vt.write('\r\n\x1b[2m[' + id + ' stopped. Press Enter to start it again.]\x1b[0m\r\n');
          },
        });
      }, (e) => { root.querySelector('.st-wait').textContent = e.message; });
    }
    keys.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'v' || e.key === 'V') && !e.shiftKey && !e.altKey) return; // paste
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'C' || e.key === 'c')) { e.preventDefault(); const t = getSelection().toString(); if (t && navigator.clipboard) navigator.clipboard.writeText(t).catch(() => {}); return; }
      if (gone) { if (e.key === 'Enter') { e.preventDefault(); start(); } return; }
      const b = vt.keyBytes(e);
      if (b !== null && proc) { e.preventDefault(); proc.input(b); }
    });
    keys.addEventListener('input', () => { if (keys.value && proc) { proc.input(keys.value); } keys.value = ''; });
    keys.addEventListener('paste', (e) => { e.preventDefault(); const t = (e.clipboardData || window.clipboardData).getData('text'); if (t && proc) proc.input(vt.paste ? '\x1b[200~' + t + '\x1b[201~' : t); });
    keys.addEventListener('focus', () => { vt.focused = true; vt.render(); D.keyHook = (e) => e.target === keys && !(e.ctrlKey && (e.key === '1' || e.key === '2')); });
    keys.addEventListener('blur', () => { vt.focused = false; vt.render(); if (D.keyHook) D.keyHook = null; });
    root.addEventListener('pointerup', () => { if (!getSelection().toString()) keys.focus({ preventScroll: true }); });
    setTimeout(() => { keys.focus({ preventScroll: true }); start(); }, 30);
    ctx.legend([]);
    return {
      resume() { setTimeout(() => keys.focus({ preventScroll: true }), 50); },
      resize: fit,
      onAction(a) { if (a === 'a') { keys.focus(); return true; } return a !== 'b' && a !== 'menu' && a !== 'quick'; },
      unmount() { ro.disconnect(); if (proc) proc.kill(); if (D.keyHook) D.keyHook = null; },
    };
  } }));
})();
