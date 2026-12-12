// Slide engine: steps, scene hooks, typing, counters, decrypt effect, HUD and byte-field background.
(() => {
  const stage = document.getElementById('stage');
  const slides = [...document.querySelectorAll('.slide')];
  const notes = document.getElementById('notes');
  const SECTIONS = ['the lock', 'the machine', 'the tape recorder', 'the new locks', 'the inventory', 'the wire', 'your clients', 'your endpoints'];
  const HEX = '0123456789abcdef';
  const GLYPHS = '0123456789abcdef#%&$@?!░▒▓';
  const NOTE_ICONS = { safe: '🔐', padlock: '🔓', paint: '🎨', 'house key': '🔑', envelope: '✉️', seal: '🔏', courier: '🚚', tape: '📼', eavesdropper: '🕵️', listener: '🕵️' };
  let cur = -1, step = 0, playToken = 0;
  // presenter window (?presenter) shows notes; both windows stay in sync over a BroadcastChannel
  const presenter = new URLSearchParams(location.search).has('presenter');
  if (presenter) document.body.classList.add('presenter', 'show-notes');
  const sync = new BroadcastChannel('pq-deck');
  let fromSync = false;
  sync.onmessage = e => { fromSync = true; go(e.data.i, e.data.k); fromSync = false; };

  // ---------- helpers exposed to scenes ----------
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const rhex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');

  function scramble(el, finalText, dur = 900) {
    const token = (el._scr = (el._scr || 0) + 1);
    const len = finalText.length, t0 = performance.now();
    return new Promise(res => {
      (function frame(t) {
        if (el._scr !== token) return res();
        const k = Math.min(1, (t - t0) / dur), done = Math.floor(k * len);
        let s = finalText.slice(0, done);
        for (let i = done; i < len; i++) s += finalText[i] === ' ' ? ' ' : GLYPHS[(Math.random() * GLYPHS.length) | 0];
        el.textContent = s;
        k < 1 ? requestAnimationFrame(frame) : res();
      })(t0);
    });
  }
  const cipherOf = txt => txt.replace(/[^\s]/g, () => HEX[(Math.random() * 16) | 0]);

  function countUp(el) {
    const from = +(el.dataset.from || 0), to = +el.dataset.to, dur = +(el.dataset.dur || 1400);
    const fmt = v => (el.dataset.raw ? String(Math.round(v)) : Math.round(v).toLocaleString('en-US')) + (el.dataset.suffix || '');
    const t0 = performance.now();
    (function frame(t) {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(frame);
    })(t0);
  }

  async function typeLine(el, token) {
    const n = el.textContent.length;
    el.getAnimations().forEach(a => a.cancel());
    el.classList.add('typing');
    const a = el.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: Math.min(1600, n * 24), easing: `steps(${Math.max(1, n)})`, fill: 'both' });
    await a.finished.catch(() => {});
    el.classList.remove('typing');
    if (token !== playToken) a.finish();
  }

  // decrypt targets keep their real text in data-plain
  document.querySelectorAll('.decrypt').forEach(el => { el.dataset.plain = el.textContent; });
  document.querySelectorAll('.ladder').forEach(l => {
    const now = +l.dataset.now;
    l.classList.add('stagger');
    l.innerHTML = SECTIONS.map((t, k) => `<div class="${k + 1 < now ? 'done' : k + 1 === now ? 'now' : ''}"><b>${String(k + 1).padStart(2, '0')}</b>${t}</div>`).join('');
  });
  document.querySelectorAll('.stagger').forEach(p => [...p.children].forEach((c, i) => c.style.setProperty('--i', i)));

  // ---------- HUD ----------
  const segs = document.getElementById('segs');
  segs.innerHTML = SECTIONS.map(() => '<i></i>').join('');
  const inherit = (i, key, dflt) => { for (let k = i; k >= 0; k--) if (slides[k].dataset[key]) return slides[k].dataset[key]; return dflt; };

  function hud(i) {
    const sec = +inherit(i, 'sec', '0');
    [...segs.children].forEach((s, k) => s.className = k + 1 < sec ? 'done' : k + 1 === sec ? 'now' : '');
    document.getElementById('hud-sec').textContent = sec ? `${String(sec).padStart(2, '0')} · ${SECTIONS[sec - 1]}` : 'intro';
    const st = inherit(i, 'status', 'classical');
    const chip = document.getElementById('hud-status');
    chip.textContent = st;
    chip.className = 'chip ' + ({ classical: 'amber', harvesting: 'red', broken: 'red', hybrid: '', verified: '', planning: 'gray' }[st] ?? 'gray');
    const kx = inherit(i, 'kx', 'X25519');
    const kc = document.getElementById('foot-kx');
    kc.textContent = kx;
    kc.className = 'chip ' + (kx.includes('MLKEM') ? '' : 'amber');
    document.getElementById('foot-n').textContent = `${i + 1} / ${slides.length}`;
    field.pq = i / (slides.length - 1);
  }

  // ---------- byte field background (amber = classical, green = post-quantum) ----------
  const field = { pq: 0 };
  (() => {
    const cv = document.getElementById('field'), ctx = cv.getContext('2d');
    const dpr = 2; cv.width = 1280 * dpr; cv.height = 720 * dpr; ctx.scale(dpr, dpr);
    const cells = [];
    for (let y = 70; y < 690; y += 26) for (let x = 14; x < 1280; x += 30) if (Math.random() < .42) cells.push({ x, y, b: rhex(1), r: Math.random() });
    let last = 0;
    (function draw(t) {
      requestAnimationFrame(draw);
      if (t - last < 140 || document.body.classList.contains('overview')) return;
      last = t;
      ctx.clearRect(0, 0, 1280, 720);
      ctx.font = '11px "JetBrains Mono", monospace';
      for (const c of cells) {
        if (Math.random() < .03) c.b = rhex(1);
        ctx.fillStyle = c.r < field.pq ? 'rgba(23,107,71,.16)' : c.r < field.pq + .25 ? 'rgba(201,138,26,.16)' : 'rgba(154,160,168,.14)';
        ctx.fillText(c.b, c.x, c.y);
      }
    })(0);
  })();

  // ---------- rendering ----------
  const maxStep = s => s._max ??= Math.max(+(s.dataset.steps || 0), ...[...s.querySelectorAll('[data-step]')].map(e => +e.dataset.step));

  function applySteps(s, k, animate) {
    const token = playToken;
    const fresh = [];
    for (let n = 1; n <= maxStep(s); n++) s.classList.toggle('at' + n, n <= k);
    s.querySelectorAll('[data-step]').forEach(el => {
      const on = +el.dataset.step <= k;
      if (on && !el.classList.contains('on')) fresh.push(el);
      el.classList.toggle('on', on);
      if (!on && el.classList.contains('decrypt')) el.textContent = cipherOf(el.dataset.plain);
    });
    if (!animate) return;
    // typing runs in order inside each terminal; everything else animates in parallel
    const byTerm = new Map();
    fresh.forEach(el => {
      const t = el.closest('.term');
      if (t) { if (!byTerm.has(t)) byTerm.set(t, []); byTerm.get(t).push(el); }
      else fx(el);
    });
    byTerm.forEach(async list => {
      list.forEach(el => el.style.visibility = 'hidden');
      for (const el of list) {
        if (token !== playToken) { list.forEach(e => e.style.visibility = ''); return; }
        el.style.visibility = '';
        if (el.classList.contains('cmd')) await typeLine(el, token);
        else await sleep(+(el.dataset.wait || 90));
        fx(el);
      }
    });
  }
  function fx(el) {
    if (el.classList.contains('decrypt')) scramble(el, el.dataset.plain, +(el.dataset.dur || 900));
    if (el.classList.contains('count')) countUp(el);
    el.querySelectorAll?.('.count').forEach(countUp);
  }

  function render(i, k, isNewSlide) {
    const s = slides[i];
    if (isNewSlide) {
      slides.forEach((x, n) => x.classList.toggle('active', n === i));
      s.querySelectorAll('.decrypt:not([data-step])').forEach(el => scramble(el, el.dataset.plain, +(el.dataset.dur || 1000)));
      s.querySelectorAll('.count:not([data-step]):not([data-step] .count)').forEach(countUp);
      hud(i);
    }
    applySteps(s, k, true);
    const sc = window.Scenes?.[s.dataset.scene];
    if (isNewSlide) sc?.enter?.(s, k);
    sc?.step?.(s, k);
    notes.textContent = (s.querySelector('aside.notes')?.textContent || '(no notes)').trim();
    // innerHTML of plain text is already escaped, so only the labels become markup
    notes.innerHTML = notes.innerHTML.replace(/^([A-Z][A-Z' ?]+:)/gm, '<b>$1</b>')
      .replace(/\b(safe|padlocks?|paint|house key|envelope|seal|courier|tape|eavesdropper|listener)\b/gi, m => `${NOTE_ICONS[m.toLowerCase().replace(/s$/, '')]} ${m}`);
    if (isNewSlide) notes.scrollTop = 0;
    history.replaceState(null, '', `#${i + 1}.${k}`);
  }

  function go(i, k = 0) {
    i = Math.max(0, Math.min(slides.length - 1, i));
    k = Math.max(0, Math.min(maxStep(slides[i]), k));
    const isNew = i !== cur;
    if (isNew && cur >= 0) {
      const old = slides[cur];
      window.Scenes?.[old.dataset.scene]?.leave?.(old);
      // reset steps so the slide replays next time it is entered
      old.querySelectorAll('[data-step]').forEach(el => el.classList.remove('on'));
    }
    playToken++;
    const prev = cur;
    cur = i; step = k;
    if (!fromSync) sync.postMessage({ i, k });
    if (isNew && prev >= 0 && document.startViewTransition && !document.body.classList.contains('overview')) {
      document.startViewTransition(() => render(i, k, true));
    } else render(i, k, isNew);
  }
  const next = () => step < maxStep(slides[cur]) ? go(cur, step + 1) : go(cur + 1, 0);
  const prev = () => step > 0 ? go(cur, step - 1) : go(cur - 1, maxStep(slides[Math.max(0, cur - 1)]));

  addEventListener('keydown', e => {
    if (e.target.closest('input,textarea,select')) return;
    const k = e.key;
    if (['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'Enter'].includes(k)) { e.preventDefault(); next(); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(k)) { e.preventDefault(); prev(); }
    else if (k === 'Home') go(0);
    else if (k === 'End') go(slides.length - 1);
    else if (k === 'n' || k === 'N') document.body.classList.toggle('show-notes');
    else if ((k === 'p' || k === 'P') && !presenter) open(`${location.pathname}?presenter${location.hash}`, 'pq-presenter', 'width=1200,height=800');
    else if (k === 'o' || k === 'O') { document.body.classList.toggle('overview'); fit(); slides[cur].scrollIntoView({ block: 'center' }); }
    else if (k === 'Escape' && document.body.classList.contains('overview')) { document.body.classList.remove('overview'); fit(); }
    else if (k === 'f' || k === 'F') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  });
  slides.forEach((s, n) => s.addEventListener('click', e => {
    if (!document.body.classList.contains('overview')) return;
    e.stopPropagation(); document.body.classList.remove('overview'); fit(); go(n, maxStep(s));
  }));
  addEventListener('click', e => {
    if (document.body.classList.contains('overview') || e.target.closest('#notes,input,button,canvas,a,.interactive')) return;
    e.clientX > innerWidth / 3 ? next() : prev();
  });

  function fit() {
    if (document.body.classList.contains('overview')) { stage.style.transform = ''; return; }
    const h = presenter ? innerHeight * .58 : innerHeight;
    const k = Math.min(innerWidth / 1280, h / 720);
    stage.style.top = presenter ? h / 2 + 'px' : '';
    stage.style.transform = `translate(-50%,-50%) scale(${k})`;
  }
  addEventListener('resize', fit);
  fit();

  window.Deck = { scramble, cipherOf, countUp, sleep, rhex, go, maxStep, get step() { return step; } };
  const [hi, hk] = location.hash.slice(1).split('.').map(Number);
  document.fonts.ready.then(() => go((hi || 1) - 1, hk || 0));
})();
