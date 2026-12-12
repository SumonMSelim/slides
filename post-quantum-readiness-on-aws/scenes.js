// Scene behaviors. Each scene: enter(slide, step), step(slide, step), leave(slide). Everything runs live in the browser.
(() => {
  const S = window.Scenes = {};
  const $ = (s, q) => s.querySelector(q);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const fmt = n => n.toLocaleString('en-US');
  const GREEN = '#176b47', BRIGHT = '#38c285', AMBER = '#c98a1a', RED = '#b42318', INK = '#15181c', FAINT = '#9aa0a8';

  // ---------- real RSA-size primes (Miller-Rabin on BigInt) ----------
  const SMALL = (() => { const out = [], sieve = new Uint8Array(3000); for (let i = 2; i < 3000; i++) if (!sieve[i]) { out.push(BigInt(i)); for (let j = i * i; j < 3000; j += i) sieve[j] = 1; } return out; })();
  function modpow(b, e, m) { let r = 1n; b %= m; while (e > 0n) { if (e & 1n) r = r * b % m; e >>= 1n; b = b * b % m; } return r; }
  function millerRabin(n) {
    let d = n - 1n, s = 0; while (!(d & 1n)) { d >>= 1n; s++; }
    for (const a of [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n]) {
      let x = modpow(a, d, n);
      if (x === 1n || x === n - 1n) continue;
      let ok = false;
      for (let i = 1; i < s; i++) { x = x * x % n; if (x === n - 1n) { ok = true; break; } }
      if (!ok) return false;
    }
    return true;
  }
  async function randomPrime(bits) {
    const bytes = crypto.getRandomValues(new Uint8Array(bits / 8));
    let n = BigInt('0x' + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''));
    n |= (3n << BigInt(bits - 2)) | 1n; // top two bits set so p*q has the full 2048 bits
    for (let i = 0; ; i++, n += 2n) {
      if (SMALL.some(p => n % p === 0n)) continue;
      if (millerRabin(n)) return n;
      if (i % 8 === 0) await sleep(0);
    }
  }
  const short = (s, a = 22, b = 6) => `${s.slice(0, a)}…${s.slice(-b)}`;

  // trial division on plain numbers (exact up to 2^53)
  const isPrimeSmall = n => { if (n < 2) return false; for (let d = 2; d * d <= n; d++) if (n % d === 0) return false; return true; };
  const nextPrime = n => { while (!isPrimeSmall(n)) n++; return n; };

  function fmtSeconds(log10s) {
    const s = Math.pow(10, log10s);
    if (log10s < -3) return '< 1 ms';
    if (s < 1) return `${(s * 1000).toFixed(0)} ms`;
    if (s < 60) return `${s.toFixed(1)} s`;
    if (s < 3600) return `${(s / 60).toFixed(0)} min`;
    if (s < 86400) return `${(s / 3600).toFixed(1)} hours`;
    const years = s / 3.156e7;
    if (years < 1) return `${(s / 86400).toFixed(0)} days`;
    if (years < 1e6) return `${fmt(Math.round(years))} years`;
    return `10<sup>${Math.floor(log10s - Math.log10(3.156e7))}</sup> years`;
  }

  S.factor = {
    enter(s) {
      s._run = (s._run || 0) + 1;
      s._gen ??= (async () => {
        const p = await randomPrime(1024), q = await randomPrime(1024);
        const t0 = performance.now(); let n; for (let i = 0; i < 2000; i++) n = p * q;
        return { p: p.toString(), q: q.toString(), n: n.toString(), ms: (performance.now() - t0) / 2000 };
      })();
    },
    async step(s, k) {
      const run = s._run;
      if (k >= 1 && !s._mul) {
        s._mul = true;
        const r = await s._gen; if (run !== s._run) return;
        $(s, '#f-p').textContent = `p = ${short(r.p)}  (${r.p.length} digits, prime)`;
        $(s, '#f-q').textContent = `q = ${short(r.q)}  (${r.q.length} digits, prime)`;
        Deck.scramble($(s, '#f-n'), `p × q = ${r.n}`, 1600);
        $(s, '#f-t').textContent = r.ms < 1 ? `${(r.ms * 1000).toFixed(1)} µs` : `${r.ms.toFixed(2)} ms`;
      }
      if (k >= 2 && !s._race) s._race = this.race(s, run);
      if (k >= 3 && !s._extra) {
        s._extra = true;
        const rate = await s._race; if (run !== s._run) return;
        const tb = $(s, '#f-race');
        for (const D of [24, 32, 40, 617]) {
          const lt = Math.log10(0.275) + D / 2, ls = lt - Math.log10(rate);
          const tr = document.createElement('tr');
          tr.className = D === 617 ? 'far uni' : 'far';
          tr.innerHTML = `<td>${D}</td><td>${D === 617 ? 'RSA-2048' : '≈ 10<sup>' + (D - 1) + '</sup>'}</td><td>10<sup>${Math.floor(lt)}</sup></td><td class="t">${fmtSeconds(ls)}${D === 617 ? ' <span class="xs">· universe: 1.4 × 10<sup>10</sup></span>' : ''}</td>`;
          tb.append(tr);
          tr.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 400 });
          await sleep(D === 40 ? 700 : 350);
        }
      }
    },
    async race(s, run) {
      const tb = $(s, '#f-race');
      let rate = 2e8;
      for (const D of [2, 8, 12, 16]) {
        const h = 10 ** (D / 2), p = nextPrime(Math.floor(0.55 * h)), q = nextPrime(Math.floor(0.85 * h)), n = p * q;
        const tr = document.createElement('tr');
        tr.innerHTML = `<td>${D}</td><td>${fmt(n)}</td><td class="tries">0</td><td class="t">…</td>`;
        tb.append(tr);
        let d = 3, tries = 0, busy = 0;
        if (n % 2 === 0) d = n;
        await new Promise(res => (function chunk() {
          if (run !== s._run) return res();
          const t0 = performance.now();
          for (let i = 0; i < 3e6 && n % d !== 0; i++) { d += 2; tries++; }
          busy += performance.now() - t0;
          $(tr, '.tries').textContent = fmt(tries);
          $(tr, '.t').textContent = busy < 1 ? '< 1 ms' : busy < 1000 ? `${busy.toFixed(0)} ms` : `${(busy / 1000).toFixed(2)} s`;
          if (n % d === 0) { tr.children[1].innerHTML = `${fmt(n)} <span class="green">= ${fmt(d)} × ${fmt(n / d)}</span>`; if (busy > 20) rate = tries / (busy / 1000); res(); }
          else requestAnimationFrame(chunk);
        })());
        await sleep(250);
      }
      return rate;
    },
    leave(s) { s._run++; s._mul = s._race = s._extra = null; $(s, '#f-race').innerHTML = ''; }
  };

  // ---------- Shor: interference, then the rhythm of 7^x mod 15 ----------
  S.shor = {
    enter(s, k) {
      const cv = $(s, '#shor-cv'), ctx = cv.getContext('2d');
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      const W = 1120, H = 280, wrong = [37, 53, 71, 89, 113, 131, 157];
      s._k = k; s._t1 = s._t2 = null;
      const loop = t => {
        s._raf = requestAnimationFrame(loop);
        if (s._k >= 1 && s._t1 == null) s._t1 = t;
        if (s._k >= 2 && s._t2 == null) s._t2 = t;
        ctx.clearRect(0, 0, W, H);
        if (s._k < 2) {
          const e = s._t1 == null ? 0 : Math.min(1, (t - s._t1) / 1800), ph = t / 600;
          wrong.forEach((per, i) => {
            ctx.strokeStyle = `rgba(154,160,168,${0.35 * (1 - e)})`; ctx.lineWidth = 1.2; ctx.beginPath();
            for (let x = 0; x <= W; x += 4) { const y = 140 + 34 * (1 - e) * Math.sin(x / per * 6.283 + ph * (1 + i * .13) + i); x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
            ctx.stroke();
          });
          ctx.strokeStyle = e > .5 ? GREEN : INK; ctx.lineWidth = 3; ctx.beginPath();
          for (let x = 0; x <= W; x += 3) {
            let y = 0; wrong.forEach((per, i) => y += 18 * (1 - e) * Math.sin(x / per * 6.283 + ph * (1 + i * .13) + i));
            y += (10 + 80 * e) * Math.sin(x / 140 * 6.283 + ph);
            x ? ctx.lineTo(x, 140 + y) : ctx.moveTo(x, 140 + y);
          }
          ctx.stroke();
          ctx.font = '600 15px "JetBrains Mono"'; ctx.fillStyle = e > .5 ? GREEN : FAINT;
          ctx.fillText(e > .5 ? 'wrong answers cancelled · one rhythm rings out' : 'every possible answer, as a wave', 16, 26);
        } else {
          const vals = Array.from({ length: 14 }, (_, x) => Number(modpow(7n, BigInt(x), 15n)));
          const shown = Math.min(vals.length, Math.floor((t - s._t2) / 140) + 1);
          const shades = [GREEN, BRIGHT, AMBER, INK];
          ctx.font = '600 15px "JetBrains Mono"'; ctx.fillStyle = INK; ctx.fillText('7^x mod 15', 16, 26);
          for (let x = 0; x < shown; x++) {
            const bx = 30 + x * 76, bh = vals[x] / 15 * 170;
            ctx.fillStyle = shades[x % 4]; ctx.fillRect(bx, 240 - bh, 46, bh);
            ctx.fillStyle = INK; ctx.font = '700 16px "JetBrains Mono"'; ctx.textAlign = 'center';
            ctx.fillText(vals[x], bx + 23, 232 - bh); ctx.fillStyle = FAINT; ctx.font = '13px "JetBrains Mono"'; ctx.fillText('x=' + x, bx + 23, 262);
            ctx.textAlign = 'left';
          }
          if (shown >= 8) {
            ctx.strokeStyle = GREEN; ctx.lineWidth = 2;
            for (let g = 0; g + 4 <= shown; g += 4) {
              const x0 = 30 + g * 76, x1 = 30 + (g + 4) * 76 - 30;
              ctx.beginPath(); ctx.moveTo(x0, 52); ctx.lineTo(x0, 44); ctx.lineTo(x1, 44); ctx.lineTo(x1, 52); ctx.stroke();
              ctx.fillStyle = GREEN; ctx.font = '700 14px "JetBrains Mono"'; ctx.fillText('r = 4', (x0 + x1) / 2 - 20, 38);
            }
          }
        }
      };
      cancelAnimationFrame(s._raf);
      s._raf = requestAnimationFrame(loop);
    },
    step(s, k) { s._k = k; if (k < 2) s._t2 = null; if (k < 1) s._t1 = null; },
    leave(s) { cancelAnimationFrame(s._raf); }
  };

  // ---------- Harvest now, decrypt later ----------
  S.harvest = {
    enter(s) {
      let gb = 0;
      clearInterval(s._iv);
      s._iv = setInterval(() => {
        if (Deck.step < 1) return;
        gb += Math.random() * 3.5;
        $(s, '#harv-n').textContent = gb < 1000 ? `${gb.toFixed(0)} GB` : `${(gb / 1000).toFixed(2)} TB`;
      }, 90);
    },
    leave(s) { clearInterval(s._iv); $(s, '#harv-n').textContent = '0 GB'; }
  };

  // ---------- Mosca's rule, live sliders ----------
  S.mosca = {
    enter(s) {
      const upd = () => {
        const X = +$(s, '#mx').value, Y = +$(s, '#my').value, Z = +$(s, '#mz').value, M = 45, pc = v => `${v / M * 100}%`;
        $(s, '#mx-v').textContent = X; $(s, '#my-v').textContent = Y; $(s, '#mz-v').textContent = Z;
        Object.assign($(s, '#m-x').style, { left: 0, width: pc(X) });
        Object.assign($(s, '#m-y').style, { left: pc(X), width: pc(Y) });
        Object.assign($(s, '#m-z').style, { left: pc(Z) });
        const exp = X + Y - Z;
        Object.assign($(s, '#m-exp').style, { left: pc(Math.min(Z, X + Y)), width: pc(Math.max(0, exp)), opacity: exp > 0 ? 1 : 0 });
        $(s, '#m-verdict').innerHTML = exp > 0
          ? `<span class="red">Exposed:</span> ${exp} year${exp > 1 ? 's' : ''} of today's data will be readable.`
          : `<span class="green">Safe</span>, with ${-exp} year${exp === -1 ? '' : 's'} to spare.`;
      };
      if (!s._bound) { s.querySelectorAll('input').forEach(i => i.addEventListener('input', upd)); s._bound = true; }
      upd();
    }
  };

  // ---------- Lattice: nearest point, then 768 dimensions ----------
  S.lattice = {
    enter(s, k) {
      const cv = $(s, '#lat-cv'), ctx = cv.getContext('2d'); ctx.setTransform(2, 0, 0, 2, 0, 0);
      const W = 580, H = 380, b1 = [72, -20], b2 = [28, -62], o = [290, 190], pts = [];
      for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) {
        const x = o[0] + i * b1[0] + j * b2[0], y = o[1] + i * b1[1] + j * b2[1];
        if (x > -30 && x < W + 30 && y > -30 && y < H + 30) pts.push({ x, y, s: Math.random() * 6.28 });
      }
      const fog = Array.from({ length: 420 }, () => ({ x: Math.random() * W, y: Math.random() * H, s: Math.random() * 6.28 }));
      let mouse = null, lastMove = -1e9;
      if (!s._bound) {
        cv.addEventListener('mousemove', e => { const r = cv.getBoundingClientRect(); s._mouse = [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; s._lastMove = performance.now(); });
        s._bound = true;
      }
      s._k = k; s._t1 = null;
      const loop = t => {
        s._raf = requestAnimationFrame(loop);
        if (s._k >= 1 && s._t1 == null) s._t1 = t;
        const chaos = s._t1 == null ? 0 : Math.min(1, (t - s._t1) / 2600);
        mouse = t - (s._lastMove || -1e9) < 2500 ? s._mouse : [W / 2 + 150 * Math.sin(t / 2100), H / 2 + 90 * Math.sin(t / 1300)];
        ctx.clearRect(0, 0, W, H);
        if (chaos > 0) fog.forEach(f => { ctx.fillStyle = `rgba(154,160,168,${0.25 * chaos})`; ctx.fillRect(f.x + 8 * Math.sin(t / 400 + f.s), f.y + 8 * Math.cos(t / 500 + f.s), 2, 2); });
        let best = null, bd = 1e9;
        pts.forEach(p => {
          const jx = p.x + chaos * 26 * Math.sin(t / 300 + p.s), jy = p.y + chaos * 26 * Math.cos(t / 370 + p.s * 1.7);
          p.jx = jx; p.jy = jy;
          ctx.fillStyle = `rgba(90,96,106,${1 - 0.6 * chaos})`; ctx.beginPath(); ctx.arc(jx, jy, 3.5, 0, 6.283); ctx.fill();
          const d = (jx - mouse[0]) ** 2 + (jy - mouse[1]) ** 2; if (d < bd) { bd = d; best = p; }
        });
        if (chaos < 0.3) {
          ctx.globalAlpha = 1 - chaos / 0.3;
          ctx.strokeStyle = GREEN; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(mouse[0], mouse[1]); ctx.lineTo(best.jx, best.jy); ctx.stroke();
          ctx.beginPath(); ctx.arc(best.jx, best.jy, 10, 0, 6.283); ctx.stroke();
          ctx.globalAlpha = 1;
        } else { ctx.fillStyle = RED; ctx.font = '700 28px "Space Grotesk"'; ctx.fillText('?', mouse[0] + 12, mouse[1] - 10); }
        ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(mouse[0], mouse[1], 6, 0, 6.283); ctx.fill();
      };
      cancelAnimationFrame(s._raf); s._raf = requestAnimationFrame(loop);
    },
    step(s, k) { s._k = k; if (k < 1) s._t1 = null; },
    leave(s) { cancelAnimationFrame(s._raf); }
  };

  // ---------- Keys: a real X25519 key next to ML-KEM size ----------
  S.keys = {
    async step(s, k) {
      if (k >= 1 && !s._x) {
        s._x = true;
        let hex;
        try {
          const kp = await crypto.subtle.generateKey({ name: 'X25519' }, true, ['deriveBits']);
          hex = Array.from(new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)), b => b.toString(16).padStart(2, '0'));
        } catch { hex = Deck.rhex(32).match(/../g); $(s, '#k-xlabel').textContent = 'X25519-size key · 32 bytes · random'; }
        Deck.scramble($(s, '#k-x'), hex.join(''), 900);
      }
      if (k >= 2 && !s._m) {
        s._m = true;
        const all = Deck.rhex(1184).match(/../g).join(''), el = $(s, '#k-m'), t0 = performance.now();
        (function grow(t) { const e = Math.min(1, (t - t0) / 1600); el.textContent = all.slice(0, Math.floor(all.length * e)); if (e < 1 && s._m) requestAnimationFrame(grow); })(t0);
      }
      s.querySelectorAll('.sizebar .b').forEach(b => b.style.width = k >= 3 ? `${b.dataset.w / 3309 * 100}%` : '0');
    },
    leave(s) { s._x = s._m = false; $(s, '#k-x').textContent = '…'; $(s, '#k-m').textContent = ''; }
  };

  // ---------- Inventory: re-sort by shelf life ----------
  S.inventory = {
    step(s, k) {
      const tb = $(s, '#inv'), rows = [...tb.children];
      const want = [...rows].sort((a, b) => k >= 2 ? b.dataset.shelf - a.dataset.shelf : a.dataset.shelf - b.dataset.shelf);
      if (want.every((r, i) => r === rows[i])) return;
      const apply = () => want.forEach(r => tb.append(r));
      document.startViewTransition && k >= 2 ? document.startViewTransition(apply) : apply();
    }
  };

  // ---------- Deadlines: live "today" and countdowns ----------
  S.deadlines = {
    enter(s) {
      const x = y => `${(y - 2026) / 10 * 100 * 0.84}%`;
      s.querySelectorAll('.ev').forEach(e => e.style.left = x(+e.dataset.y));
      const now = new Date(), yf = now.getFullYear() + (now - new Date(now.getFullYear(), 0, 1)) / 3.156e10;
      $(s, '#tl-today').style.left = x(yf);
      s.querySelectorAll('[data-until]').forEach(e => { e.textContent = `${fmt(Math.ceil((new Date(e.dataset.until) - now) / 864e5))} days left`; });
    }
  };

  // ---------- Close: traffic that stays noise ----------
  S.close = {
    enter(s) { clearInterval(s._iv); s._iv = setInterval(() => { $(s, '#close-noise').textContent = Deck.rhex(96).match(/.{2}/g).join(' '); }, 120); },
    step(s, k) { $(s, '#close-seal').style.fill = k >= 1 ? GREEN : AMBER; },
    leave(s) { clearInterval(s._iv); }
  };
})();
