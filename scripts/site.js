(() => {
  'use strict';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouch = window.matchMedia('(hover: none)').matches;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /* ------------------------------------------------------------
   * Hero: interactive particle lettering
   * ---------------------------------------------------------- */
  const particles = (() => {
    const canvas = $('#particles');
    const hero = $('.hero');
    if (!canvas || !hero) return { burst() {} };

    const ctx = canvas.getContext('2d');
    const palette = [];
    const stops = [[110, 231, 183], [167, 139, 250], [240, 171, 252]];
    const BUCKETS = 18;
    for (let i = 0; i < BUCKETS; i++) {
      const t = i / (BUCKETS - 1);
      const seg = t < 0.55 ? 0 : 1;
      const lt = seg === 0 ? t / 0.55 : (t - 0.55) / 0.45;
      const a = stops[seg], b = stops[seg + 1];
      const c = a.map((v, k) => Math.round(v + (b[k] - v) * lt));
      palette.push(`rgb(${c[0]},${c[1]},${c[2]})`);
    }

    let W = 0, H = 0, dpr = 1, size = 2;
    let n = 0, x, y, vx, vy, hx, hy, ph, buckets = [];
    let mx = -9999, my = -9999, radius = 110;
    let running = false, visible = true, raf = 0, t0 = performance.now();
    let cy = 0, wordSize = 0, solar = null, tSec = 0;
    const topEl = $('.hero-top'), botEl = $('.hero-bottom');

    function build() {
      const rect = hero.getBoundingClientRect();
      W = Math.max(1, Math.round(rect.width));
      H = Math.max(1, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const small = W < 720;
      const gap = small ? 4 : W > 1600 ? 6 : 5;
      size = small ? 2 : gap * 0.48;
      radius = small ? 80 : 120;

      const off = document.createElement('canvas');
      off.width = W; off.height = H;
      const o = off.getContext('2d', { willReadFrequently: true });
      // Fit the word into the free band between the top labels and the headline,
      // so it never sits on top of the text on short or narrow screens.
      const bandTop = topEl ? topEl.offsetTop + topEl.offsetHeight + 16 : H * 0.15;
      const bandBot = botEl ? botEl.offsetTop - 16 : H * 0.6;
      const band = Math.max(80, bandBot - bandTop);
      let fs = small ? W * 0.5 : Math.min(W * 0.32, H * 0.4);
      fs = Math.min(fs, band / 0.74);
      o.font = `700 ${fs}px Geist, ui-sans-serif, system-ui, sans-serif`;
      const tw = o.measureText('Bun').width;
      if (tw > W * 0.88) fs *= (W * 0.88) / tw;
      o.font = `700 ${fs}px Geist, ui-sans-serif, system-ui, sans-serif`;
      o.textAlign = 'center';
      o.textBaseline = 'alphabetic';
      o.fillStyle = '#fff';
      cy = bandTop + band / 2;
      // Geist's capitals run from 0.71em above the baseline to just below it.
      o.fillText('Bun', W / 2, cy + fs * 0.355);
      wordSize = fs;
      if (solar) solar.layout(W, H, W / 2, cy, wordSize, dpr);

      const data = o.getImageData(0, 0, W, H).data;
      const pts = [];
      let minX = W, maxX = 0;
      for (let py = 0; py < H; py += gap) {
        for (let px = 0; px < W; px += gap) {
          if (data[(py * W + px) * 4 + 3] > 140) {
            pts.push(px, py);
            if (px < minX) minX = px;
            if (px > maxX) maxX = px;
          }
        }
      }

      const prevN = n, px0 = x, py0 = y;
      n = pts.length / 2;
      x = new Float32Array(n); y = new Float32Array(n);
      vx = new Float32Array(n); vy = new Float32Array(n);
      hx = new Float32Array(n); hy = new Float32Array(n);
      ph = new Float32Array(n);
      buckets = Array.from({ length: BUCKETS }, () => []);
      const span = Math.max(1, maxX - minX);
      for (let i = 0; i < n; i++) {
        hx[i] = pts[i * 2];
        hy[i] = pts[i * 2 + 1];
        ph[i] = Math.random() * Math.PI * 2;
        if (prevN && i < prevN) { x[i] = px0[i]; y[i] = py0[i]; }
        else if (reduceMotion) { x[i] = hx[i]; y[i] = hy[i]; }
        else {
          const a = Math.random() * Math.PI * 2;
          const r = Math.max(W, H) * (0.4 + Math.random() * 0.5);
          x[i] = W / 2 + Math.cos(a) * r;
          y[i] = cy + Math.sin(a) * r;
        }
        const b = Math.min(BUCKETS - 1, Math.floor(((hx[i] - minX) / span) * BUCKETS));
        buckets[b].push(i);
      }
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      // The planets behind "Bun" go first, the ones in front of it go last.
      if (solar) solar.drawBack(ctx, tSec, reduceMotion);
      for (let b = 0; b < BUCKETS; b++) {
        const list = buckets[b];
        if (!list.length) continue;
        ctx.fillStyle = palette[b];
        ctx.beginPath();
        for (let j = 0; j < list.length; j++) {
          const i = list[j];
          ctx.rect(x[i], y[i], size, size);
        }
        ctx.fill();
      }
      if (solar) solar.drawFront(ctx);
    }

    function step(now) {
      tSec = (now - t0) / 1000;
      const t = (now - t0) * 0.0012;
      const r2 = radius * radius;
      for (let i = 0; i < n; i++) {
        const tx = hx[i] + Math.sin(t + ph[i]) * 0.7;
        const ty = hy[i] + Math.cos(t * 0.9 + ph[i]) * 0.7;
        let ax = (tx - x[i]) * 0.045;
        let ay = (ty - y[i]) * 0.045;
        const dx = x[i] - mx, dy = y[i] - my;
        const d2 = dx * dx + dy * dy;
        if (d2 < r2) {
          const d = Math.sqrt(d2) || 1;
          const f = (1 - d / radius) * 5.5;
          ax += (dx / d) * f;
          ay += (dy / d) * f;
        }
        vx[i] = (vx[i] + ax) * 0.84;
        vy[i] = (vy[i] + ay) * 0.84;
        x[i] += vx[i];
        y[i] += vy[i];
      }
      draw();
      raf = requestAnimationFrame(step);
    }

    function start() {
      if (running || reduceMotion || !visible || document.hidden) return;
      running = true;
      raf = requestAnimationFrame(step);
    }
    function stop() {
      running = false;
      cancelAnimationFrame(raf);
    }

    function setPointer(e) {
      const r = canvas.getBoundingClientRect();
      mx = e.clientX - r.left;
      my = e.clientY - r.top;
    }
    hero.addEventListener('pointermove', setPointer, { passive: true });
    hero.addEventListener('pointerdown', (e) => {
      setPointer(e);
      if (e.target.closest('a, button')) return;
      burst(mx, my);
    }, { passive: true });
    const clearPointer = () => { mx = my = -9999; };
    hero.addEventListener('pointerleave', clearPointer);
    hero.addEventListener('pointercancel', clearPointer);
    hero.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') setTimeout(() => { mx = my = -9999; }, 250); });

    function burst(bx = W / 2, by = cy, power = 26) {
      if (reduceMotion) return;
      for (let i = 0; i < n; i++) {
        const dx = x[i] - bx, dy = y[i] - by;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        const f = power * (0.4 + Math.random() * 0.8) * Math.max(0.15, 1 - d / 420);
        vx[i] += (dx / d) * f;
        vy[i] += (dy / d) * f;
      }
      start();
    }

    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      visible ? start() : stop();
    }).observe(hero);
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

    let lastW = 0, lastH = 0, rt = 0;
    window.addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(() => {
        const r = hero.getBoundingClientRect();
        if (Math.abs(r.width - lastW) < 2 && Math.abs(r.height - lastH) < 140) return;
        lastW = r.width; lastH = r.height;
        n = 0;
        build();
        if (reduceMotion) draw();
      }, 160);
    });

    function init() {
      const r = hero.getBoundingClientRect();
      lastW = r.width; lastH = r.height;
      build();
      draw();
      start();
    }
    const fontReady = document.fonts && document.fonts.load
      ? Promise.race([document.fonts.load('700 120px Geist'), new Promise((res) => setTimeout(res, 1200))])
      : Promise.resolve();
    fontReady.then(init, init);

    // The solar system is a bonus: load it after the page is up, so it never
    // holds back the first paint, and skip it quietly if it fails.
    function loadSolar() {
      const s = document.createElement('script');
      s.src = 'scripts/solar.js';
      s.async = true;
      s.onload = () => {
        if (!window.BunSolar) return;
        solar = window.BunSolar.create(() => { if (!running) draw(); });
        if (W) solar.layout(W, H, W / 2, cy, wordSize, dpr);
        if (!running) draw();
      };
      document.head.appendChild(s);
    }
    const later = window.requestIdleCallback || ((fn) => setTimeout(fn, 400));
    fontReady.then(() => later(loadSolar, { timeout: 1500 }));

    return { burst: () => burst(W / 2, cy, 34) };
  })();

  const hint = $('#hint-text');
  if (hint && isTouch) hint.textContent = 'Tap the letters';

  /* ------------------------------------------------------------
   * Scroll-lit statement
   * ---------------------------------------------------------- */
  (() => {
    const p = $('#lit');
    if (!p) return;
    let accent = false;
    const words = p.textContent.trim().split(/\s+/);
    p.textContent = '';
    words.forEach((w, i) => {
      let word = w;
      if (word.startsWith('*')) { accent = true; word = word.slice(1); }
      const closes = word.endsWith('*');
      if (closes) word = word.slice(0, -1);
      const span = document.createElement('span');
      span.className = accent ? 'w accent' : 'w';
      span.textContent = word;
      if (i) p.appendChild(document.createTextNode(' '));
      p.appendChild(span);
      if (closes) accent = false;
    });
    const spans = $$('.w', p);
    if (reduceMotion) { spans.forEach((s) => s.classList.add('on')); return; }
    let ticking = false;
    function update() {
      ticking = false;
      const r = p.getBoundingClientRect();
      const vh = window.innerHeight;
      const progress = (vh * 0.82 - r.top) / (r.height + vh * 0.25);
      const lit = Math.round(Math.max(0, Math.min(1, progress)) * spans.length);
      for (let i = 0; i < spans.length; i++) spans[i].classList.toggle('on', i < lit);
    }
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    update();
  })();

  /* ------------------------------------------------------------
   * Reveal on scroll + count-up
   * ---------------------------------------------------------- */
  const revealIO = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      revealIO.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  $$('.reveal').forEach((el) => revealIO.observe(el));

  const countIO = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      countIO.unobserve(e.target);
      const el = e.target;
      const target = Number(el.dataset.count);
      if (reduceMotion) { el.textContent = target; return; }
      const t0 = performance.now(), dur = 1400;
      const tick = (now) => {
        const k = Math.min(1, (now - t0) / dur);
        el.textContent = Math.round(target * (1 - Math.pow(1 - k, 4)));
        if (k < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }, { threshold: 0.6 });
  $$('[data-count]').forEach((el) => countIO.observe(el));

  /* ------------------------------------------------------------
   * Card spotlight
   * ---------------------------------------------------------- */
  if (!isTouch) {
    $$('.card').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${e.clientX - r.left}px`);
        card.style.setProperty('--my', `${e.clientY - r.top}px`);
      }, { passive: true });
    });
  }

  /* ------------------------------------------------------------
   * Terminal demo
   * ---------------------------------------------------------- */
  (() => {
    const el = $('#term');
    if (!el) return;
    const script = [
      { cmd: 'hnreader --source hn', out: ['<span class="o">Fetching the front page of Hacker News…</span>', '<span class="h">✓</span> Opened the top stories in your browser'] },
      { cmd: 'sqr ./app.db', out: ['<span class="o">tables  users · games · payments</span>', '<span class="o">? help   : sql   e edit   q quit</span>'] },
      { cmd: 'rl add https://example.com/great-read', out: ['<span class="h">✓</span> Saved to your read-later list'] },
    ];
    if (reduceMotion) {
      el.innerHTML = script.map((s) => `<span class="p">❯</span> ${s.cmd}\n${s.out.join('\n')}`).join('\n');
      return;
    }
    let started = false, idx = 0;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    async function run() {
      for (;;) {
        const s = script[idx % script.length];
        let typed = '';
        for (const ch of s.cmd) {
          typed += ch;
          el.innerHTML = `<span class="p">❯</span> ${typed}<span class="caret"></span>`;
          await wait(38 + Math.random() * 50);
        }
        await wait(350);
        let html = `<span class="p">❯</span> ${s.cmd}`;
        for (const line of s.out) {
          html += `\n${line}`;
          el.innerHTML = html;
          await wait(320);
        }
        el.innerHTML = `${html}\n<span class="p">❯</span> <span class="caret"></span>`;
        await wait(2200);
        idx++;
      }
    }
    new IntersectionObserver(([e], io) => {
      if (e.isIntersecting && !started) { started = true; io.disconnect(); run(); }
    }, { threshold: 0.3 }).observe(el);
  })();

  /* ------------------------------------------------------------
   * Soccer Draft: shuffle into fair teams
   * ---------------------------------------------------------- */
  (() => {
    const wrap = $('#teams');
    if (!wrap) return;
    wrap.style.position = 'relative';
    wrap.style.zIndex = '3';
    wrap.style.cursor = 'pointer';
    wrap.setAttribute('title', 'Shuffle');
    const [a, b] = $$('.team', wrap);
    const players = Array.from({ length: 14 }, (_, i) => i + 1);
    function shuffle() {
      for (let i = players.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [players[i], players[j]] = [players[j], players[i]];
      }
      const dot = (p) => `<span class="pl">${p}</span>`;
      a.innerHTML = players.slice(0, 7).map(dot).join('');
      b.innerHTML = players.slice(7).map(dot).join('');
      if (!reduceMotion) {
        $$('.pl', wrap).forEach((d, i) => {
          d.style.transform = 'scale(0)';
          setTimeout(() => { d.style.transform = 'none'; }, 30 + i * 35);
        });
      }
    }
    wrap.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); shuffle(); });
    shuffle();
    if (!reduceMotion) {
      let timer = 0;
      new IntersectionObserver(([e]) => {
        clearInterval(timer);
        if (e.isIntersecting) timer = setInterval(shuffle, 3200);
      }).observe(wrap);
    }
  })();

  /* ------------------------------------------------------------
   * Toast + copy email
   * ---------------------------------------------------------- */
  const toastEl = $('#toast');
  let toastTimer = 0;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }
  async function copyEmail() {
    const email = 'bunchhieng@gmail.com';
    try {
      await navigator.clipboard.writeText(email);
      toast('Email copied. Talk soon!');
      return true;
    } catch {
      window.location.href = `mailto:${email}`;
      return false;
    }
  }
  $$('.copy-btn').forEach((btn) => btn.addEventListener('click', async () => {
    if (await copyEmail()) {
      btn.classList.add('done');
      setTimeout(() => btn.classList.remove('done'), 2400);
    }
  }));

  /* ------------------------------------------------------------
   * Boston clock
   * ---------------------------------------------------------- */
  (() => {
    const el = $('#clock');
    if (!el) return;
    const fmt = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
    const tick = () => { el.textContent = fmt.format(new Date()); };
    tick();
    setInterval(tick, 30000);
  })();

  /* ------------------------------------------------------------
   * Command palette (⌘K / Ctrl+K / "/")
   * ---------------------------------------------------------- */
  (() => {
    const pal = $('#palette');
    const input = $('#pal-input');
    const list = $('#pal-list');
    const opener = $('#open-palette');
    if (!pal || !input || !list) return;

    const go = (hash) => () => { const t = $(hash); if (t) t.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' }); };
    const open = (url, blank = true) => () => { blank ? window.open(url, '_blank', 'noopener') : (window.location.href = url); };
    const items = [
      { label: 'Selected work', hint: 'Jump', run: go('#work') },
      { label: 'About me', hint: 'Jump', run: go('#about') },
      { label: 'Get in touch', hint: 'Jump', run: go('#contact') },
      { label: 'Copy my email', hint: 'Action', run: copyEmail },
      { label: 'Read the blog', hint: 'Page', run: open('blog.html', false) },
      { label: 'GitHub', hint: 'Link', run: open('https://github.com/Bunchhieng') },
      { label: 'LinkedIn', hint: 'Link', run: open('https://www.linkedin.com/in/bunchhieng/') },
      { label: 'GoPikup', hint: 'Link', run: open('https://gopikup.app') },
      { label: 'Scatter the letters', hint: 'Fun', run: () => { window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); setTimeout(() => particles.burst(), 350); } },
      { label: 'Open the browser-in-a-browser', hint: 'Easter egg', run: open('browser.html', false) },
      { label: 'Back to top', hint: 'Jump', run: () => window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }) },
    ];

    let filtered = items, sel = 0, lastFocus = null;
    function render() {
      list.innerHTML = filtered.map((it, i) =>
        `<li role="option" id="pal-opt-${i}" data-i="${i}" class="${i === sel ? 'sel' : ''}" aria-selected="${i === sel}">${it.label}<small>${it.hint}</small></li>`
      ).join('') || '<li>No matches. Try “work”.</li>';
      if (filtered.length) {
        input.setAttribute('aria-activedescendant', `pal-opt-${sel}`);
        const cur = $(`#pal-opt-${sel}`);
        if (cur) cur.scrollIntoView({ block: 'nearest' });
      } else {
        input.removeAttribute('aria-activedescendant');
      }
    }
    function filter() {
      const q = input.value.trim().toLowerCase();
      filtered = q ? items.filter((it) => (it.label + ' ' + it.hint).toLowerCase().includes(q)) : items;
      sel = 0;
      render();
    }
    function show() {
      lastFocus = document.activeElement;
      pal.hidden = false;
      pal.classList.add('open');
      document.body.classList.add('locked');
      opener && opener.setAttribute('aria-expanded', 'true');
      input.value = '';
      filter();
      setTimeout(() => input.focus(), 10);
    }
    function hide() {
      pal.classList.remove('open');
      pal.hidden = true;
      document.body.classList.remove('locked');
      opener && opener.setAttribute('aria-expanded', 'false');
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }
    function choose(i) {
      const it = filtered[i];
      if (!it) return;
      hide();
      it.run();
    }

    opener && opener.addEventListener('click', show);
    pal.addEventListener('click', (e) => {
      if (e.target === pal) return hide();
      const li = e.target.closest('li[data-i]');
      if (li) choose(Number(li.dataset.i));
    });
    input.addEventListener('input', filter);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % Math.max(1, filtered.length); render(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + filtered.length) % Math.max(1, filtered.length); render(); }
      else if (e.key === 'Enter') { e.preventDefault(); choose(sel); }
      else if (e.key === 'Tab') { e.preventDefault(); }
    });
    document.addEventListener('keydown', (e) => {
      const isOpen = pal.classList.contains('open');
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); isOpen ? hide() : show(); }
      else if (e.key === 'Escape' && isOpen) hide();
      else if (e.key === '/' && !isOpen && !/input|textarea/i.test(document.activeElement.tagName)) { e.preventDefault(); show(); }
    });
    const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    const lbl = $('.kbd-label');
    if (lbl && !mac) lbl.textContent = 'Ctrl K';
  })();

  /* Say hi to fellow devs */
  console.log('%cHey, you opened the console. 👋', 'font: 600 16px system-ui; color: #a78bfa');
  console.log('%cPress ⌘K (or Ctrl K) for the command menu. Then say hi: bunchhieng@gmail.com', 'font: 13px system-ui; color: #9a9aa8');
})();
