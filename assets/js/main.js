/* kfost.com — interactions and generated drawings. No dependencies. */
(() => {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const narrow = window.matchMedia('(max-width: 900px)');

  const el = (tag, attrs, parent, text) => {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  };

  // Small deterministic PRNG so generated art is identical on every load.
  const rng = (seed) => () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  /* ---------------------------------------------------------------------
     One scroll loop for everything that follows the page position
     --------------------------------------------------------------------- */
  const frameFns = [];
  let ticking = false;
  const requestFrame = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const vh = window.innerHeight;
      for (const fn of frameFns) fn(vh);
    });
  };
  window.addEventListener('scroll', requestFrame, { passive: true });
  window.addEventListener('resize', requestFrame);

  /* ---------------------------------------------------------------------
     Reveal on entry
     --------------------------------------------------------------------- */
  function initReveal() {
    const items = $$('.reveal, .plate');
    if (!('IntersectionObserver' in window)) {
      items.forEach((i) => i.classList.add('is-in'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      let n = 0;
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.style.setProperty('--d', `${n++ * 0.09}s`);
        e.target.classList.add('is-in');
        io.unobserve(e.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    items.forEach((i) => io.observe(i));
  }

  /* ---------------------------------------------------------------------
     "Why" paragraphs: words light up as they are read
     --------------------------------------------------------------------- */
  function initLit() {
    $$('.lit').forEach((p) => {
      const words = p.textContent.trim().split(/\s+/);
      p.textContent = '';
      const spans = words.map((w, i) => {
        const s = document.createElement('span');
        s.className = 'w';
        s.textContent = w;
        p.appendChild(s);
        if (i < words.length - 1) p.appendChild(document.createTextNode(' '));
        return s;
      });
      if (reduce) { spans.forEach((s) => s.classList.add('on')); return; }
      let last = -1;
      frameFns.push((vh) => {
        const r = p.getBoundingClientRect();
        if (r.top > vh * 1.2 || r.bottom < -vh * 0.5) return;
        const prog = clamp((vh * 0.86 - r.top) / (r.height + vh * 0.36));
        const n = Math.round(prog * spans.length);
        if (n === last) return;
        last = n;
        spans.forEach((s, i) => s.classList.toggle('on', i < n));
      });
    });
  }

  /* ---------------------------------------------------------------------
     Night sky: a slowly turning star field behind the binoscope
     --------------------------------------------------------------------- */
  function initSky() {
    const canvas = $('#sky');
    if (!canvas) return;
    const host = canvas.parentElement;
    const article = host.parentElement;
    const ctx = canvas.getContext('2d');
    const rand = rng(1663);
    let w = 0, h = 0, stars = [], pole = { x: 0, y: 0 }, visible = true, raf = 0, shift = 0;

    function build() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = host.clientWidth; h = host.clientHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      pole = { x: w * 0.8, y: -h * 0.35 };
      const maxR = Math.hypot(Math.max(pole.x, w - pole.x), h - pole.y) + 60;
      const target = Math.min(620, Math.round((w * h) / 2300));
      const total = Math.min(5200, Math.round(target * (Math.PI * maxR * maxR) / (w * h)));
      stars = [];
      for (let i = 0; i < total; i++) {
        const tint = rand();
        stars.push({
          r: Math.sqrt(rand()) * maxR,
          a: rand() * Math.PI * 2,
          s: 0.35 + Math.pow(rand(), 5) * 1.7,
          o: 0.25 + rand() * 0.75,
          tw: 0.4 + rand() * 1.6,
          ph: rand() * Math.PI * 2,
          c: tint < 0.14 ? '255,214,170' : tint < 0.34 ? '184,208,255' : '240,238,230',
        });
      }
    }

    function draw(now) {
      const t = now / 1000;
      const rot = reduce ? 0 : (t / 1700) * Math.PI * 2;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < stars.length; i++) {
        const st = stars[i];
        const ang = st.a + rot;
        const x = pole.x + Math.cos(ang) * st.r;
        const y = pole.y + Math.sin(ang) * st.r - shift;
        if (x < -4 || x > w + 4 || y < -4 || y > h + 4) continue;
        const tw = reduce ? 1 : 0.72 + 0.28 * Math.sin(t * st.tw + st.ph);
        const alpha = st.o * tw;
        if (st.s > 1.25) {
          ctx.fillStyle = `rgba(${st.c},${alpha * 0.12})`;
          ctx.beginPath(); ctx.arc(x, y, st.s * 3.4, 0, 6.2832); ctx.fill();
        }
        ctx.fillStyle = `rgba(${st.c},${alpha})`;
        ctx.beginPath(); ctx.arc(x, y, st.s, 0, 6.2832); ctx.fill();
      }
    }

    function loop(now) {
      draw(now);
      raf = visible && !reduce ? requestAnimationFrame(loop) : 0;
    }
    const start = () => { if (!raf) raf = requestAnimationFrame(loop); };

    build();
    start();
    let rt = 0;
    window.addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(() => {
        if (host.clientWidth === w && Math.abs(host.clientHeight - h) < 120) return;
        build(); if (reduce) draw(0); else start();
      }, 150);
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => {
        visible = e.isIntersecting;
        if (visible) start();
      }).observe(host);
    }
    frameFns.push((vh) => {
      const r = article.getBoundingClientRect();
      shift = clamp(-r.top / Math.max(1, r.height - vh)) * 90;
    });
  }

  // Diagrams use the full labelled sheet on wide screens and a tight crop on narrow ones.
  function fitDiagram(root, wide, tight) {
    const apply = () => root.setAttribute('viewBox', narrow.matches ? tight : wide);
    apply();
    if (narrow.addEventListener) narrow.addEventListener('change', apply);
    else if (narrow.addListener) narrow.addListener(apply);
  }

  /* ---------------------------------------------------------------------
     Opening question — a curve settling toward zero
     --------------------------------------------------------------------- */
  function buildAskArt(host) {
    const root = el('svg', { class: 'aa' }, host);
    const draw = () => {
      const w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      while (root.firstChild) root.removeChild(root.firstChild);
      root.setAttribute('viewBox', `0 0 ${w} ${h}`);
      const pad = Math.max(20, Math.min(56, w * 0.04));
      const y0 = Math.round(h * (w < 700 ? 0.46 : 0.4)), top = Math.max(84, h * 0.1);
      let d = '';
      for (let i = 0; i <= 120; i++) {
        const u = i / 120;
        const x = pad + u * (w - pad * 2);
        const y = y0 - 3 - (y0 - 3 - top) * Math.exp(-5.2 * u);
        d += `${i ? 'L' : 'M'} ${x.toFixed(1)} ${y.toFixed(1)} `;
      }
      el('line', { class: 'aa__zero', x1: pad, y1: y0, x2: w - pad, y2: y0 }, root);
      el('path', { class: 'aa__glow draw', d, pathLength: 1 }, root);
      el('path', { class: 'aa__curve draw', d, pathLength: 1 }, root);
      el('text', { class: 'aa__label', x: pad, y: y0 + 18 }, root, '0');
    };
    draw();
    let rt = 0, lw = host.clientWidth;
    window.addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(() => { if (host.clientWidth !== lw) { lw = host.clientWidth; draw(); } }, 150);
    });
  }

  /* ---------------------------------------------------------------------
     The stage: a ray-traced film of the binoscope, scrubbed by scrolling,
     then its cutaway, then the fall from orbit to the ground
     --------------------------------------------------------------------- */
  const FILM = {
    wide: { dir: 'assets/film/wide/', n: 120, w: 1600, h: 900 },
    tall: { dir: 'assets/film/tall/', n: 60, w: 720, h: 1200 },
  };

  function initStage() {
    const stage = $('#stage'), film = $('#film'), optic = $('#optic');
    const article = stage.parentElement;
    const [earth, air, day, sky] = ['.earth', '.air', '.day', '#sky'].map((q) => $(q, stage));
    const beams = $$('.beam', stage), clouds = $$('.cloud', stage), ctx = film.getContext('2d');
    const start = { t: 0, o: 0, s: 0, r: 0, fx: 0.5, m: 0.5, fy: 0.5, z: 1, d: 0 };
    const names = Object.keys(start);

    // Each marker sets some values; the rest carry over from the one before
    let prev = start;
    const keys = $$('.key', article).map((node) => {
      const v = { ...prev };
      names.forEach((n) => { if (node.dataset[n] !== undefined) v[n] = parseFloat(node.dataset[n]); });
      prev = v;
      return { node, v, end: node.dataset.end !== undefined };
    });

    const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
    let set = null, imgs = [], drawn = null, loading = false, W = 0, H = 0;
    let now = { ...start }, goal = { ...start }, raf = 0, near = false;

    // Coarse frames first, so scrubbing works long before everything has arrived
    function load() {
      const mine = set, list = imgs, order = [], seen = new Set();
      [8, 4, 2, 1].forEach((step) => {
        for (let i = 0; i < mine.n; i += step) if (!seen.has(i)) { seen.add(i); order.push(i); }
      });
      const next = () => {
        if (mine !== set || !order.length) return;
        const i = order.shift(), im = new Image();
        im.decoding = 'async';
        im.onload = () => { list[i] = im; wake(); next(); };
        im.onerror = next;
        im.src = `${mine.dir}${String(i).padStart(3, '0')}.webp`;
      };
      for (let c = 0; c < 6; c++) next();
    }

    function measure() {
      W = stage.clientWidth; H = stage.clientHeight;
      const want = W / H < 1 ? FILM.tall : FILM.wide;
      if (want !== set) { set = want; imgs = []; drawn = null; if (loading) load(); }
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const k = Math.min(dpr, Math.max(set.w / W, set.h / H));
      film.width = Math.round(W * k); film.height = Math.round(H * k);
      drawn = null;
    }

    function nearest(i) {
      for (let k = 0; k < set.n; k++) {
        if (imgs[i - k]) return imgs[i - k];
        if (imgs[i + k]) return imgs[i + k];
      }
      return null;
    }

    function paint(v) {
      // Instrument
      const im = nearest(Math.round(clamp(v.t) * (set.n - 1)));
      const gone = smooth(0.4, 0.56, v.d);
      film.style.opacity = (v.o * (1 - gone)).toFixed(3);
      film.style.transform = v.d > 0 ? `translate3d(0,${(-smooth(0.22, 0.6, v.d) * 46).toFixed(2)}%,0)` : '';
      if (im && im !== drawn && v.o > 0.01) {
        const k = Math.max(film.width / set.w, film.height / set.h);
        const w = set.w * k, h = set.h * k;
        ctx.clearRect(0, 0, film.width, film.height);
        ctx.drawImage(im, (film.width - w) / 2, (film.height - h) / 2, w, h);
        drawn = im;
      }

      // Cutaway: put the point (fx, fy) of the picture near the middle of the screen
      optic.style.opacity = v.s.toFixed(3);
      if (v.s > 0.002) {
        const tall = W < H, base = tall ? W * 1.12 : Math.min(W * 1.06, H * 1.62), bw = base * (tall ? v.z * 1.12 : v.z), fx = tall ? v.m : v.fx;
        optic.style.transform = `translate3d(${(W * 0.5 - fx * bw).toFixed(1)}px,${(H * (tall ? 0.34 : 0.42 + 0.08 * clamp((v.z - 1) * 2.5)) - v.fy * bw * 0.44).toFixed(1)}px,0) scale(${(bw / 1000).toFixed(4)})`;
        // Four legs of the beam: in, off the primary, off the secondary, across the bridge.
        // Each starts as the last one lands; the incoming light then dims so the cone reads.
        beams.forEach((b, i) => {
          const p = clamp(v.r - i), [from, to] = [[0, 84], [28, 88], [24, 92], [0, 112]][i];
          b.style.setProperty('--p', `${(from + p * (to - from)).toFixed(2)}%`);
          b.style.opacity = p <= 0 ? 0 : i ? 1 : 1 - 0.45 * clamp(v.r - 1);
        });
      }

      // Orbit → atmosphere → daylight
      const d = v.d, rise = smooth(0, 0.42, d), fall = smooth(0.36, 0.78, d);
      stage.classList.toggle('is-falling', d > 0.001);
      sky.style.opacity = (1 - smooth(0.34, 0.6, d)).toFixed(3);
      earth.style.transform = `translate3d(-50%,${((1 - rise) * 78 + 22 - fall * 50).toFixed(2)}vh,0) scale(${(1 + fall * 2.4).toFixed(4)})`;
      air.style.opacity = smooth(0.5, 0.76, d).toFixed(3);
      clouds.forEach((c, i) => {
        const u = clamp((d - (0.46 + i * 0.13)) / 0.36);
        c.style.opacity = u > 0 && u < 1 ? 1 : 0;
        c.style.transform = `translate3d(-50%,${(110 - u * 260).toFixed(2)}vh,0) scale(${(i ? -1 : 1) * (1 + u * 0.35)},${1 + u * 0.35})`;
      });
      day.style.opacity = smooth(0.8, 0.995, d).toFixed(3);
    }

    // Ease towards the scroll position so the camera glides instead of stepping
    function loop() {
      let moving = false;
      names.forEach((n) => {
        const gap = goal[n] - now[n];
        if (reduce || Math.abs(gap) < 0.0004) now[n] = goal[n];
        else { now[n] += gap * 0.16; moving = true; }
      });
      paint(now);
      raf = moving ? requestAnimationFrame(loop) : 0;
    }
    function wake() { if (!raf && near) raf = requestAnimationFrame(loop); }

    measure();
    window.addEventListener('resize', () => { measure(); wake(); });
    frameFns.push((vh) => {
      const r = article.getBoundingClientRect();
      near = r.top < vh * 1.2 && r.bottom > -vh * 0.2;
      if (!loading && r.top < vh * 3 && r.bottom > -vh) {
        loading = true;
        $$('img[data-src]', stage).forEach((im) => { im.src = im.dataset.src; });
        load();
      }
      if (!near) return;
      // A marker is reached when it crosses mid-screen (the last one, at the bottom edge)
      const y = keys.map((k) => k.node.getBoundingClientRect().top - (k.end ? vh : vh * 0.5));
      let i = 0;
      while (i < keys.length - 1 && y[i + 1] <= 0) i++;
      const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)];
      let u = a === b ? 0 : clamp(-y[i] / (y[i + 1] - y[i]));
      const e = reduce ? Math.round(u) : u * u * (3 - 2 * u);
      goal = {};
      names.forEach((n) => { goal[n] = a.v[n] + (b.v[n] - a.v[n]) * (n === 'd' ? u : e); });
      wake();
    });
  }

  /* ---------------------------------------------------------------------
     Hero art — dosing machine, front elevation
     --------------------------------------------------------------------- */
  function buildDoseHero(host) {
    const W = 1200, H = 470, ground = 450;
    const root = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'dh' }, host);
    const defs = el('defs', null, root);
    const fluids = ['var(--f1)', 'var(--f2)', 'var(--f3)', 'var(--f4)', 'var(--f5)'];
    const names = ['A', 'B', 'C', 'pH−', 'pH+'];
    const levels = [0.78, 0.52, 0.86, 0.4, 0.64];

    // Floor
    el('line', { class: 'ground', x1: 10, y1: ground, x2: W - 10, y2: ground }, root);
    for (let x = 30; x < W - 10; x += 22) el('line', { class: 'hatch', x1: x, y1: ground, x2: x - 10, y2: ground + 12 }, root);

    // Trough and outlet
    el('path', { class: 'trough', d: 'M 158 378 H 862 L 850 403 H 170 Z' }, root);
    el('path', { class: 's', d: `M 502 404 V ${ground} M 518 404 V ${ground}` }, root);

    // Reservoirs
    levels.forEach((lv, i) => {
      const cx = 210 + i * 150, top = 60, bot = 250, yl = bot - lv * (bot - top - 12);
      const g = el('g', { class: 'tk' }, root);
      el('rect', { class: 's', x: cx - 22, y: top - 11, width: 44, height: 11, rx: 2 }, g);
      el('rect', { class: 'tank', x: cx - 55, y: top, width: 110, height: bot - top, rx: 12 }, g);
      el('clipPath', { id: `dh-clip-${i}` }, defs).appendChild(el('rect', { x: cx - 53.5, y: top + 1.5, width: 107, height: bot - top - 3, rx: 10.5 }));
      const cl = el('g', { 'clip-path': `url(#dh-clip-${i})` }, g);
      let d = `M ${cx - 120} ${yl}`;
      for (let x = cx - 120; x < cx + 180; x += 60) d += ` q 15 -5 30 0 t 30 0`;
      d += ` V ${bot} H ${cx - 120} Z`;
      el('path', { class: 'fluid wave', d, fill: fluids[i] }, cl);
      for (let k = 0; k < 11; k++) {
        const y = top + 22 + k * 15.5;
        el('line', { class: 'grad', x1: cx + (k % 5 === 0 ? 34 : 42), y1: y, x2: cx + 50, y2: y }, g);
      }
      el('text', { x: cx - 42, y: top + 24 }, g, names[i]);

      // Valve, nozzle, falling drop
      el('path', { class: 's', d: `M ${cx} ${bot} V 292` }, g);
      el('rect', { class: 'valve', x: cx - 15, y: 292, width: 30, height: 24, rx: 3 }, g);
      el('circle', { class: 's', cx, cy: 304, r: 4.5 }, g);
      el('rect', { class: 'valve', x: cx + 15, y: 297, width: 13, height: 14, rx: 1.5 }, g);
      el('path', { class: 'valve', d: `M ${cx - 5} 316 H ${cx + 5} L ${cx + 2} 329 H ${cx - 2} Z` }, g);
      const drop = el('circle', { class: 'drop', cx, cy: 334, r: 3.3, fill: fluids[i] }, g);
      drop.style.animationDelay = `${(i * 0.37) % 1.6}s`;
      drop.style.animationDuration = `${1.3 + (i % 3) * 0.35}s`;
    });

    // Frame
    el('path', { class: 'frame', d: `M 120 30 V ${ground} M 900 30 V ${ground} M 120 30 H 900 M 120 250 H 900 M 120 404 H 900` }, root);
    el('path', { class: 's', d: `M 104 ${ground} H 136 M 884 ${ground} H 916 M 120 60 L 150 30 M 900 60 L 870 30` }, root);

    // Controller cabinet
    const cab = el('g', null, root);
    el('path', { class: 's', d: `M 978 420 V ${ground} M 1092 420 V ${ground} M 900 300 H 960` }, cab);
    el('rect', { class: 'cab', x: 960, y: 150, width: 150, height: 270, rx: 4 }, cab);
    el('rect', { class: 'screen', x: 978, y: 170, width: 114, height: 46, rx: 3 }, cab);
    el('text', { class: 'screen-text', x: 988, y: 190 }, cab, 'Dose  2.50 mL');
    el('text', { class: 'screen-text', x: 988, y: 206 }, cab, 'Cycle ready');
    ['var(--f1)', 'var(--f2)', 'var(--f4)'].forEach((c, i) => {
      const led = el('circle', { class: 'led', cx: 986 + i * 16, cy: 238, r: 4, fill: c }, cab);
      led.style.animationDelay = `${i * 0.6}s`;
    });
    el('circle', { class: 's', cx: 1072, cy: 250, r: 13 }, cab);
    el('circle', { cx: 1072, cy: 250, r: 7, fill: 'var(--accent)' }, cab);
    el('path', { class: 's', d: 'M 960 284 H 1110 M 1094 340 V 364' }, cab);
    for (let k = 0; k < 5; k++) el('line', { class: 'grad', x1: 982, y1: 308 + k * 9, x2: 1040, y2: 308 + k * 9 }, cab);
    el('rect', { class: 's', x: 982, y: 380, width: 70, height: 20, rx: 2 }, cab);
  }

  /* ---------------------------------------------------------------------
     Diagram — dosing machine process layout
     --------------------------------------------------------------------- */
  function buildDoseDiagram(host) {
    const W = 900, H = 900;
    const root = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'dg dg--dose', 'data-step': '0' }, host);
    const defs = el('defs', null, root);
    const ch = [
      { cx: 250, c: 'var(--f1)', n: 'A', lv: 0.8 },
      { cx: 400, c: 'var(--f2)', n: 'B', lv: 0.62 },
      { cx: 550, c: 'var(--f3)', n: 'pH', lv: 0.72 },
    ];
    const yTank = 100, yBot = 300, yValve = 430, yMan = 622, yOut = 790;

    // Frame
    const fr = el('g', { 'data-part': 'frame' }, root);
    el('path', { class: 'frame', d: 'M 150 70 V 850 M 650 70 V 850 M 150 70 H 650 M 150 310 H 650 M 150 520 H 650 M 150 800 H 650' }, fr);
    el('path', { class: 's', d: 'M 132 850 H 168 M 632 850 H 668 M 150 104 L 184 70 M 650 104 L 616 70 M 150 766 L 184 800 M 650 766 L 616 800' }, fr);
    [[150, 70], [650, 70], [150, 310], [650, 310], [150, 520], [650, 520], [150, 800], [650, 800]].forEach(([x, y], i) => {
      const j = el('circle', { class: 'joint', cx: x, cy: y, r: 5 }, fr);
      j.style.transitionDelay = `${i * 0.05}s`;
    });

    // Manifold and outlet
    const man = el('g', { 'data-part': 'manifold' }, root);
    el('path', { class: 'pipe', d: `M 250 ${yMan} H 550 M 400 ${yMan} V ${yOut}` }, man);
    el('path', { class: 's', d: `M 392 ${yOut + 22} L 400 ${yOut + 34} L 408 ${yOut + 22}` }, man);

    const flows = [];
    const valves = [];
    const fluidsEl = [];
    ch.forEach((c, i) => {
      const { cx } = c;
      // Reservoir
      const res = el('g', { 'data-part': 'reservoir' }, root);
      el('rect', { class: 's', x: cx - 22, y: yTank - 11, width: 44, height: 11, rx: 2 }, res);
      el('rect', { class: 'tank', x: cx - 55, y: yTank, width: 110, height: yBot - yTank, rx: 12 }, res);
      el('clipPath', { id: `dd-clip-${i}` }, defs).appendChild(el('rect', { x: cx - 53.5, y: yTank + 1.5, width: 107, height: yBot - yTank - 3, rx: 10.5 }));
      const cl = el('g', { 'clip-path': `url(#dd-clip-${i})` }, res);
      const y0 = yBot - c.lv * (yBot - yTank - 14);
      const fluid = el('rect', { class: 'fluid', x: cx - 56, y: y0, width: 112, height: 220, fill: c.c }, cl);
      fluidsEl.push({ fluid, y0 });
      for (let k = 0; k < 11; k++) {
        const y = yTank + 24 + k * 16;
        el('line', { class: 's s-faint', x1: cx + (k % 5 === 0 ? 34 : 42), y1: y, x2: cx + 50, y2: y }, res);
      }
      el('text', { x: cx - 42, y: yTank + 24 }, res, c.n);

      // Line
      const pl = el('g', null, root);
      el('path', { class: 'pipe', d: `M ${cx} ${yBot} V ${yMan}` }, pl);
      const d = cx === 400 ? `M ${cx} ${yBot} V ${yOut}` : `M ${cx} ${yBot} V ${yMan} H 400 V ${yOut}`;
      const flow = el('path', { class: 'flow', d, stroke: c.c }, root);
      const len = flow.getTotalLength() || ((yMan - yBot) + Math.abs(400 - cx) + (yOut - yMan));
      flow.style.strokeDasharray = `${len} ${len}`;
      flow.style.strokeDashoffset = len;
      flows.push({ flow, len, a: (yValve - 12 - yBot) / len });

      // Valve with solenoid
      const v = el('g', { 'data-part': 'valve' }, root);
      el('path', { class: 'valve', d: `M ${cx - 13} ${yValve - 13} H ${cx + 13} L ${cx} ${yValve} Z M ${cx - 13} ${yValve + 13} H ${cx + 13} L ${cx} ${yValve} Z` }, v);
      el('path', { class: 's', d: `M ${cx} ${yValve} H ${cx + 24}` }, v);
      el('rect', { class: 'valve', x: cx + 24, y: yValve - 11, width: 22, height: 22, rx: 2 }, v);
      el('text', { x: cx + 35, y: yValve + 4, 'text-anchor': 'middle', style: 'font-size:9px;letter-spacing:0' }, v, 'S');
      valves.push(v);
    });

    // Drops at the outlet
    const drops = el('g', null, root);
    ch.forEach((c, i) => {
      const dr = el('circle', { class: 'drop', cx: 400, cy: yOut + 40, r: 4, fill: c.c }, drops);
      dr.style.animationDelay = `${i * 0.37}s`;
    });

    // Controller and signal wiring
    const ctl = el('g', { 'data-part': 'control' }, root);
    el('path', { class: 'sig', d: `M 700 396 H 285 M 285 396 V ${yValve - 11} M 435 396 V ${yValve - 11} M 585 396 V ${yValve - 11}` }, ctl);
    el('rect', { class: 'cab', x: 700, y: 356, width: 150, height: 230, rx: 4 }, ctl);
    el('rect', { class: 'screen', x: 714, y: 372, width: 122, height: 44, rx: 3 }, ctl);
    const screen = el('text', { class: 'screen-text', x: 724, y: 399 }, ctl, 'Idle');
    for (let i = 0; i < 3; i++) el('circle', { class: 'led', cx: 722 + i * 16, cy: 438, r: 4 }, ctl);
    el('circle', { class: 's', cx: 814, cy: 448, r: 12 }, ctl);
    el('circle', { cx: 814, cy: 448, r: 6.5, fill: 'var(--accent)' }, ctl);
    el('path', { class: 's', d: 'M 700 476 H 850 M 834 510 V 534' }, ctl);
    for (let k = 0; k < 4; k++) el('line', { class: 's s-faint', x1: 716, y1: 500 + k * 9, x2: 770, y2: 500 + k * 9 }, ctl);

    // Labels
    const label = (part, lines, x, y, anchor, leader, dot) => {
      const g = el('g', { 'data-part': part, class: 'lbl' }, root);
      el('path', { class: 'leader', d: leader }, g);
      if (dot) el('circle', { class: 'leader-dot', cx: dot[0], cy: dot[1], r: 2.2 }, g);
      lines.forEach((t, i) => el('text', { x, y: y + i * 15, 'text-anchor': anchor, class: i ? 't-faint' : '' }, g, t));
    };
    label('reservoir', ['Reservoirs', 'Head height'], 10, 176, 'start', 'M 10 200 H 191', [195, 200]);
    label('valve', ['Solenoid', 'valves'], 10, yValve - 26, 'start', `M 10 ${yValve - 2} H 232`, [237, yValve - 2]);
    label('manifold', ['Manifold'], 10, yMan - 12, 'start', `M 10 ${yMan} H 240`, null);
    label('control', ['Controller', 'UL target'], W - 10, 316, 'end', `M ${W - 10} 340 H 800 V 356`, null);
    label('frame', ['Frame', '700+ parts'], 10, 754, 'start', 'M 10 778 H 146', [150, 778]);
    el('text', { x: 400, y: yOut + 100, 'text-anchor': 'middle', class: 't-faint lbl' }, root, 'To the crop');

    fitDiagram(root, `0 0 ${W} ${H}`, '118 56 746 846');

    const parts = $$('[data-part]', root);
    const stepParts = { 1: ['reservoir'], 2: ['valve', 'manifold'], 3: ['control', 'valve'], 4: ['frame'], 5: ['reservoir', 'valve', 'manifold', 'control', 'frame'] };
    const screens = { 0: 'Idle', 1: 'Head OK', 2: 'Dosing A·B·pH', 3: 'I/O check OK', 4: 'Parts 700+', 5: 'Cycle 000000' };
    let cycle = 0, timer = 0;

    return {
      root,
      step(n) {
        root.dataset.step = n;
        const on = stepParts[n] || [];
        parts.forEach((p) => p.classList.toggle('on', on.includes(p.dataset.part)));
        clearInterval(timer); timer = 0;
        screen.textContent = screens[n] || 'Idle';
        if (n === 5 && !reduce) {
          timer = setInterval(() => {
            cycle += 1;
            screen.textContent = `Cycle ${String(cycle).padStart(6, '0')}`;
          }, 110);
        }
      },
      progress(t) {
        flows.forEach((fl) => {
          const frac = t <= 1 ? fl.a * t : fl.a + (1 - fl.a) * clamp(t - 1);
          fl.flow.style.strokeDashoffset = fl.len * (1 - frac);
        });
        const open = t > 1.02;
        valves.forEach((v) => v.classList.toggle('is-open', open));
        root.classList.toggle('is-flowing', t >= 1.98);
        const drain = clamp(t - 1) * 16 + clamp((t - 2) / 3) * 22;
        fluidsEl.forEach((f) => f.fluid.setAttribute('y', (f.y0 + drain).toFixed(1)));
      },
    };
  }

  /* ---------------------------------------------------------------------
     Scrollytelling: steps drive a pinned figure
     --------------------------------------------------------------------- */
  function scrolly(section, api) {
    const steps = $$('.step', section);
    let active = -1, lastT = -1;
    frameFns.push((vh) => {
      const r = section.getBoundingClientRect();
      if (r.bottom < -vh * 0.5 || r.top > vh * 1.5) return;
      const m = narrow.matches;
      const focus = vh * (m ? 0.8 : 0.5), startAt = vh * (m ? 0.92 : 0.64), span = vh * (m ? 0.36 : 0.5);
      let t = 0, cur = 0;
      steps.forEach((s, i) => {
        const top = s.getBoundingClientRect().top;
        t += clamp((startAt - top) / span);
        if (top <= focus) cur = i + 1;
      });
      if (reduce) t = steps.length;
      if (cur !== active) {
        active = cur;
        steps.forEach((s, i) => s.classList.toggle('is-active', i === cur - 1));
        api.step(cur);
      }
      if (t !== lastT) { lastT = t; api.progress(t); }
    });
  }

  /* ---------------------------------------------------------------------
     Count-up numerals
     --------------------------------------------------------------------- */
  function initCounts() {
    $$('.count').forEach((node) => {
      const target = parseInt(node.dataset.count, 10);
      if (reduce || !('IntersectionObserver' in window)) return;
      const io = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        const t0 = performance.now(), dur = 1500;
        const tick = (now) => {
          const p = clamp((now - t0) / dur);
          node.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }, { threshold: 0.9 });
      io.observe(node);
    });
  }

  /* ---------------------------------------------------------------------
     Rail: progress through each project; hidden once the projects end
     --------------------------------------------------------------------- */
  function initRail() {
    const rail = $('.rail');
    const about = $('#about');
    const items = $$('.rail__item', rail).map((a) => ({ a, bar: $('.rail__bar', a), target: document.getElementById(a.dataset.target) }));
    frameFns.push((vh) => {
      items.forEach(({ a, bar, target }) => {
        const r = target.getBoundingClientRect();
        bar.style.setProperty('--p', clamp(-r.top / Math.max(1, r.height - vh)).toFixed(4));
        a.classList.toggle('is-current', r.top <= vh * 0.5 && r.bottom > vh * 0.5);
      });
      rail.classList.toggle('is-hidden', about.getBoundingClientRect().top < vh * 0.7);
    });
  }

  /* ---------------------------------------------------------------------
     Archive cards: tilt toward the pointer
     --------------------------------------------------------------------- */
  function initCards() {
    if (reduce || !window.matchMedia('(hover: hover)').matches) return;
    $$('.card').forEach((card) => {
      const inner = $('.card__inner', card);
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        card.classList.add('is-tilting');
        inner.style.setProperty('--ry', `${((x - 0.5) * 9).toFixed(2)}deg`);
        inner.style.setProperty('--rx', `${((0.5 - y) * 9).toFixed(2)}deg`);
        inner.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
        inner.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
      });
      card.addEventListener('pointerleave', () => {
        card.classList.remove('is-tilting');
        inner.style.setProperty('--rx', '0deg');
        inner.style.setProperty('--ry', '0deg');
      });
    });
  }

  /* ---------------------------------------------------------------------
     Boot
     --------------------------------------------------------------------- */
  function boot() {
    const safe = (fn) => { try { fn(); } catch (err) { console.error(err); } };
    safe(() => buildAskArt($('#ask-art')));
    safe(() => buildDoseHero($('#dose-hero')));
    safe(() => scrolly($('#dose-how'), buildDoseDiagram($('#dose-diagram'))));
    safe(initSky);
    safe(initStage);
    safe(initLit);
    safe(initCounts);
    safe(initRail);
    safe(initCards);
    safe(initReveal);
    const y = $('#year');
    if (y) y.textContent = new Date().getFullYear();
    requestFrame();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(requestFrame);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
