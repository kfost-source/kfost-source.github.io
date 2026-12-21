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
     Chart — the price of a fixed level of intelligence, in constant
     dollars, against time since ChatGPT launched
     --------------------------------------------------------------------- */
  const PRICE_CHART = /*DATA*/{
    "launch": "2022-11-30",
    "asOf": "2026-12-21",
    "baseMonth": "2026-11",
    "title": "Price of intelligence · constant dollars per million output tokens",
    "xTitle": "Years since ChatGPT launched",
    "unitShort": "Nov 2026 dollars",
    "summary": "Line chart of the price of a fixed level of intelligence, in November 2026 dollars per million output tokens, against years since ChatGPT launched on 30 November 2022. ChatGPT-level intelligence fell from about $23 to $0.50. GPT-4-level, launched March 2023, fell from about $67 to $0.50. GPT-5-level, launched August 2025, fell from about $10 to $0.50. The two older levels were cheaper in 2024 and 2025 and have risen slightly since. Use the arrow keys to step through the data; full tables follow the chart.",
    "note": "Lowest list price for a model at or above each level, per 1M output tokens, from OpenAI, Google or Anthropic. Adjusted to November 2026 dollars with US CPI-U.",
    "linMax": 70,
    "linTicks": [
      0,
      20,
      40,
      60
    ],
    "logMin": 0.1,
    "logMax": 100,
    "logTicks": [
      0.1,
      1,
      10,
      100
    ],
    "cpi": {"2022-11": 297.711, "2022-12": 296.797, "2023-01": 299.17, "2023-02": 300.84, "2023-03": 301.836, "2023-04": 303.363, "2023-05": 304.127, "2023-06": 305.109, "2023-07": 305.691, "2023-08": 307.026, "2023-09": 307.789, "2023-10": 307.671, "2023-11": 307.051, "2023-12": 306.746, "2024-01": 308.417, "2024-02": 310.326, "2024-03": 312.332, "2024-04": 313.548, "2024-05": 314.069, "2024-06": 314.175, "2024-07": 314.54, "2024-08": 314.796, "2024-09": 315.301, "2024-10": 315.664, "2024-11": 315.493, "2024-12": 315.605, "2025-01": 317.671, "2025-02": 319.082, "2025-03": 319.799, "2025-04": 320.795, "2025-05": 321.465, "2025-06": 322.561, "2025-07": 323.048, "2025-08": 323.976, "2025-09": 324.8, "2025-11": 324.122, "2025-12": 324.054, "2026-01": 325.252, "2026-02": 326.785, "2026-03": 330.213, "2026-04": 333.02, "2026-05": 335.123, "2026-06": 333.952, "2026-07": 333.918, "2026-08": 334.98, "2026-09": 336.94, "2026-10": 337.511, "2026-11": 336.04},
    "tiers": [
      {
        "key": "gpt35",
        "color": "t1",
        "label": "ChatGPT-level intelligence",
        "short": "ChatGPT-level",
        "pts": [
          { "d": "2022-11-30", "m": "GPT-3.5 (text-davinci-003)", "v": 20 },
          { "d": "2023-03-01", "m": "GPT-3.5 Turbo", "v": 2 },
          { "d": "2024-02-01", "m": "GPT-3.5 Turbo", "v": 1.5 },
          { "d": "2024-03-13", "m": "Claude 3 Haiku", "v": 1.25 },
          { "d": "2024-05-23", "m": "Gemini 1.5 Flash", "v": 1.05 },
          { "d": "2024-07-18", "m": "GPT-4o mini", "v": 0.6 },
          { "d": "2024-08-12", "m": "Gemini 1.5 Flash", "v": 0.3 },
          { "d": "2024-10-03", "m": "Gemini 1.5 Flash-8B", "v": 0.15 },
          { "d": "2025-09-29", "m": "Gemini 2.0 Flash-Lite", "v": 0.3 },
          { "d": "2026-06-01", "m": "GPT-5 nano", "v": 0.4 },
          { "d": "2026-12-11", "m": "GPT-6 Luna, Claude Haiku 5.5", "v": 0.5 }
        ]
      },
      {
        "key": "gpt4",
        "color": "t2",
        "label": "GPT-4-level intelligence",
        "short": "GPT-4-level",
        "pts": [
          { "d": "2023-03-14", "m": "GPT-4", "v": 60 },
          { "d": "2023-11-06", "m": "GPT-4 Turbo", "v": 30 },
          { "d": "2024-05-13", "m": "GPT-4o", "v": 15 },
          { "d": "2024-05-23", "m": "Gemini 1.5 Flash", "v": 1.05 },
          { "d": "2024-07-18", "m": "GPT-4o mini", "v": 0.6 },
          { "d": "2024-08-12", "m": "Gemini 1.5 Flash", "v": 0.3 },
          { "d": "2025-09-29", "m": "Gemini 2.0 Flash-Lite", "v": 0.3 },
          { "d": "2026-06-01", "m": "GPT-5 nano", "v": 0.4 },
          { "d": "2026-12-11", "m": "GPT-6 Luna, Claude Haiku 5.5", "v": 0.5 }
        ]
      },
      {
        "key": "gpt5",
        "color": "t3",
        "label": "GPT-5-level intelligence",
        "short": "GPT-5-level",
        "pts": [
          { "d": "2025-08-07", "m": "GPT-5", "v": 10 },
          { "d": "2025-12-17", "m": "Gemini 3 Flash (preview)", "v": 3 },
          { "d": "2026-07-30", "m": "GPT-5.6 Luna", "v": 1.2 },
          { "d": "2026-09-22", "m": "GPT-6 Luna", "v": 0.5 }
        ]
      }
    ]
  }/*END*/;

  function buildPriceChart(host) {
    const D = PRICE_CHART;
    const T = (s) => Date.parse(`${s}T00:00:00Z`);
    const x0 = T(D.launch), x1 = T(D.asOf);
    const MONTH = (365.25 / 12) * 864e5;

    // Inflation adjustment: US CPI-U, re-based to D.baseMonth
    const cpiKeys = Object.keys(D.cpi).sort();
    const baseCpi = D.cpi[D.baseMonth];
    const cpiAt = (t) => {
      const d = new Date(t);
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      let use = cpiKeys[0];
      for (const k of cpiKeys) { if (k <= key) use = k; else break; }
      return D.cpi[use];
    };
    const real = (v, t) => (v * baseCpi) / cpiAt(t);

    const tiers = D.tiers.map((tier) => {
      const pts = tier.pts.map((p) => ({ ...p, t: T(p.d) }));
      pts.forEach((p) => { p.r = real(p.v, p.t); });
      const listAt = (t) => { let r = null; for (const p of pts) { if (p.t <= t) r = p; else break; } return r; };
      // A list price held flat still falls in real terms, so sample monthly
      const times = pts.map((p) => p.t);
      let c = new Date(pts[0].t);
      c = Date.UTC(c.getUTCFullYear(), c.getUTCMonth() + 1, 1);
      while (c < x1) { times.push(c); const n = new Date(c); c = Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + 1, 1); }
      times.push(x1);
      const verts = Array.from(new Set(times)).sort((a, b) => a - b).map((t) => ({ t, r: real(listAt(t).v, t) }));
      const at = (t) => { const p = listAt(t); return p ? { p, r: real(p.v, t) } : null; };
      return { ...tier, pts, verts, at, end: verts[verts.length - 1].r };
    });

    const fmtUsd = (v) => `$${v >= 10 ? v.toFixed(0) : v.toFixed(2)}`;
    const fmtDate = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
    const fmtSince = (t) => {
      const mo = Math.round((t - x0) / MONTH);
      if (mo <= 0) return 'Launch';
      const y = Math.floor(mo / 12), r = mo % 12;
      return `${y ? `${y} yr ` : ''}${r ? `${r} mo ` : ''}after ChatGPT`.replace('  ', ' ');
    };

    // Chrome (HTML): title, legend, plot, tooltip
    const mkDiv = (cls, parent, tag = 'div') => { const n = document.createElement(tag); if (cls) n.className = cls; parent.appendChild(n); return n; };
    const wrap = mkDiv('pc', host);
    mkDiv('pc__title', wrap, 'p').textContent = D.title;
    const legend = mkDiv('pc__legend', wrap, 'ul');
    tiers.forEach((tier) => {
      const li = mkDiv('pc__legend-item', legend, 'li');
      mkDiv('pc__key', li, 'i').style.background = `var(--${tier.color})`;
      mkDiv('pc__legend-name', li, 'span').textContent = tier.label;
      mkDiv('pc__legend-val', li, 'span').textContent = `${fmtUsd(tier.pts[0].r)} to ${fmtUsd(tier.end)}`;
    });
    const plot = mkDiv('pc__plot', wrap);
    plot.tabIndex = 0;
    plot.setAttribute('role', 'img');
    plot.setAttribute('aria-label', D.summary);
    const root = el('svg', { class: 'pc__svg', 'aria-hidden': 'true' }, plot);
    const tip = mkDiv('pc__tip', plot);
    tip.hidden = true;
    mkDiv('pc__note', wrap, 'p').textContent = D.note;

    let st = null;                        // geometry of the current render
    let prog = tiers.map(() => 0);        // how much of each line is drawn
    let k = 0;                            // 0 = linear dollar scale, 1 = log scale
    let hoverIdx = -1;

    const snaps = Array.from(new Set(tiers.flatMap((tier) => tier.pts.map((p) => p.t)).concat([x1]))).sort((a, b) => a - b);
    const L = { lo: Math.log10(D.logMin), hi: Math.log10(D.logMax) };

    function render() {
      const W = plot.clientWidth, H = plot.clientHeight;
      if (!W || !H) return;
      while (root.firstChild) root.removeChild(root.firstChild);
      root.setAttribute('viewBox', `0 0 ${W} ${H}`);
      const small = W < 560;
      const m = { l: small ? 40 : 50, r: small ? 58 : 84, t: 16, b: small ? 30 : 46 };
      const right = W - m.r, bottom = H - m.b;
      const px = (t) => m.l + ((t - x0) / (x1 - x0)) * (right - m.l);
      const py = (v) => {
        const lin = 1 - Math.min(v, D.linMax) / D.linMax;
        const log = (L.hi - Math.log10(Math.max(v, D.logMin))) / (L.hi - L.lo);
        return m.t + (lin * (1 - k) + log * k) * (bottom - m.t);
      };

      // Grid and axes: the linear ticks fade out as the log ticks fade in
      const grid = el('g', { class: 'pc__grid' }, root);
      const ticks = (vals, alpha, fmt) => {
        if (alpha < 0.02) return;
        vals.forEach((v) => {
          const y = py(v);
          el('line', { x1: m.l, y1: y, x2: right, y2: y, opacity: alpha }, grid);
          el('text', { class: 'pc__tick', x: m.l - 8, y: y + 3.5, 'text-anchor': 'end', opacity: alpha }, root, fmt(v));
        });
      };
      ticks(D.linTicks, 1 - k, (v) => `$${v}`);
      ticks(D.logTicks, k, (v) => `$${v < 1 ? v.toFixed(2) : v}`);
      el('text', { class: 'pc__scale', x: right, y: m.t - 4, 'text-anchor': 'end', opacity: 1 - k }, root, 'Linear scale');
      el('text', { class: 'pc__scale', x: right, y: m.t - 4, 'text-anchor': 'end', opacity: k }, root, 'Log scale');
      for (let yr = 0; x0 + yr * 12 * MONTH <= x1; yr++) {
        const x = px(x0 + yr * 12 * MONTH);
        el('line', { x1: x, y1: m.t, x2: x, y2: bottom + 5 }, grid);
        el('text', { class: 'pc__tick', x: x + (yr ? 0 : -2), y: bottom + 18, 'text-anchor': yr ? 'middle' : 'start' }, root, yr ? `${yr} yr` : 'Launch');
      }
      if (!small) el('text', { class: 'pc__axis', x: right, y: bottom + 36, 'text-anchor': 'end' }, root, D.xTitle);

      // Series, each revealed left to right by its own clip
      const defs = el('defs', null, root);
      const series = tiers.map((tier, i) => {
        const clip = el('rect', { x: 0, y: 0, width: 0, height: H }, el('clipPath', { id: `pc-clip-${i}` }, defs));
        const g = el('g', { class: 'pc__series', 'clip-path': `url(#pc-clip-${i})`, style: `--c: var(--${tier.color})` }, root);
        const v = tier.verts;
        let d = `M ${px(v[0].t).toFixed(1)} ${py(v[0].r).toFixed(1)}`;
        for (let j = 1; j < v.length; j++) d += ` H ${px(v[j].t).toFixed(1)} V ${py(v[j].r).toFixed(1)}`;
        el('path', { class: 'pc__line', d }, g);
        tier.pts.forEach((p) => el('circle', { class: 'pc__dot', cx: px(p.t), cy: py(p.r), r: small ? 3.2 : 4 }, g));
        // Each line is named where it starts, since the ends converge
        const lx = px(tier.pts[0].t), ly = py(tier.pts[0].r);
        const start = el('text', { class: 'pc__start', x: lx + 9, y: ly - 9 }, root, tier.short);
        return { clip, start, startX: lx + 8, endX: px(x1) };
      });

      // One value at the right edge: where the lowest line stands today
      const low = tiers.reduce((a, b) => (b.end < a.end ? b : a));
      const endG = el('g', { class: 'pc__end' }, root);
      el('text', { class: 'pc__end-val', x: right + 10, y: py(low.end) - 3 }, endG, fmtUsd(low.end));
      el('text', { class: 'pc__end-sub', x: right + 10, y: py(low.end) + 12 }, endG, 'today');

      // Hover layer
      const hov = el('g', { class: 'pc__hover', opacity: 0 }, root);
      const cross = el('line', { class: 'pc__cross', y1: m.t, y2: bottom }, hov);
      const rings = tiers.map((tier) => el('circle', { class: 'pc__ring', r: 6.5, style: `stroke: var(--${tier.color})` }, hov));

      st = { W, H, m, px, py, series, endG, hov, cross, rings, lowIdx: tiers.indexOf(low) };
      applyProgress();
      if (hoverIdx >= 0) showAt(hoverIdx);
    }

    function applyProgress() {
      if (!st) return;
      st.series.forEach((s, i) => {
        const p = prog[i];
        const wv = p <= 0 ? 0 : s.startX + p * (s.endX + 10 - s.startX);
        s.clip.setAttribute('width', wv.toFixed(1));
        s.revealX = p >= 1 ? Infinity : wv;
        s.start.style.opacity = p > 0 ? 1 : 0;
      });
      st.endG.style.opacity = clamp((prog[st.lowIdx] - 0.92) / 0.08);
    }

    function hide() {
      hoverIdx = -1;
      tip.hidden = true;
      if (st) st.hov.setAttribute('opacity', 0);
    }

    function showAt(idx) {
      if (!st) return;
      const t = snaps[idx], x = st.px(t);
      const vals = tiers.map((tier, i) => (x <= st.series[i].revealX + 1 ? tier.at(t) : null));
      if (!vals.some(Boolean)) { hide(); return; }
      hoverIdx = idx;
      st.hov.setAttribute('opacity', 1);
      st.cross.setAttribute('x1', x); st.cross.setAttribute('x2', x);
      tip.textContent = '';
      mkDiv('pc__tip-date', tip).textContent = `${fmtDate(t)} · ${fmtSince(t)}`;
      vals.forEach((val, i) => {
        st.rings[i].style.display = val ? '' : 'none';
        if (!val) return;
        st.rings[i].setAttribute('cx', x); st.rings[i].setAttribute('cy', st.py(val.r));
        const r = mkDiv('pc__tip-row', tip);
        mkDiv('pc__key', r, 'i').style.background = `var(--${tiers[i].color})`;
        mkDiv('pc__tip-val', r, 'strong').textContent = `${fmtUsd(val.r)} · ${tiers[i].short}`;
        mkDiv('pc__tip-label', r, 'span').textContent = `${val.p.m}, list price ${fmtUsd(val.p.v)}`;
      });
      tip.hidden = false;
      const tw = tip.offsetWidth, flip = x + 14 + tw > st.W - 4;
      tip.style.left = `${Math.max(4, flip ? x - 14 - tw : x + 14)}px`;
      tip.style.top = `${st.m.t + 4}px`;
    }

    plot.addEventListener('pointermove', (e) => {
      if (!st) return;
      const x = e.clientX - plot.getBoundingClientRect().left;
      let best = 0, bd = Infinity;
      snaps.forEach((t, j) => { const dd = Math.abs(st.px(t) - x); if (dd < bd) { bd = dd; best = j; } });
      showAt(best);
    });
    plot.addEventListener('pointerleave', hide);
    plot.addEventListener('focus', () => { if (hoverIdx < 0) showAt(snaps.length - 1); });
    plot.addEventListener('blur', hide);
    plot.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const cur = hoverIdx < 0 ? snaps.length - 1 : hoverIdx;
      showAt(clamp(cur + (e.key === 'ArrowLeft' ? -1 : 1), 0, snaps.length - 1));
    });

    render();
    if ('ResizeObserver' in window) {
      let lw = plot.clientWidth, lh = plot.clientHeight;
      new ResizeObserver(() => {
        if (plot.clientWidth === lw && plot.clientHeight === lh) return;
        lw = plot.clientWidth; lh = plot.clientHeight;
        render();
      }).observe(plot);
    }

    // The same figures as tables, for anyone who would rather read them
    const tableHost = $('#ask-table');
    if (tableHost) {
      tiers.forEach((tier) => {
        const tb = mkDiv('pc-table', tableHost, 'table');
        mkDiv('', tb, 'caption').textContent = tier.label;
        const hr = mkDiv('', mkDiv('', tb, 'thead'), 'tr');
        ['From', 'Cheapest model at this level', 'List price', D.unitShort].forEach((h) => { const th = mkDiv('', hr, 'th'); th.scope = 'col'; th.textContent = h; });
        const body = mkDiv('', tb, 'tbody');
        tier.pts.forEach((p) => {
          const tr = mkDiv('', body, 'tr');
          [fmtDate(p.t), p.m, fmtUsd(p.v), fmtUsd(p.r)].forEach((c) => { mkDiv('', tr, 'td').textContent = c; });
        });
        const tr = mkDiv('', body, 'tr');
        [`${fmtDate(x1)} (today)`, tier.pts[tier.pts.length - 1].m, fmtUsd(tier.pts[tier.pts.length - 1].v), fmtUsd(tier.end)].forEach((c) => { mkDiv('', tr, 'td').textContent = c; });
      });
    }

    const ease = (u) => u * u * (3 - 2 * u);
    return {
      step(n) { wrap.dataset.step = n; },
      progress(t) {
        // Step 1 draws the first line, step 2 the later ones, step 3 moves to a log scale
        prog = tiers.map((tier, i) => (i === 0 ? clamp(t) : clamp((t - 1) * (tiers.length - 1) - (i - 1) * 0.6)));
        const nk = ease(clamp((t - 2.05) / 0.8));
        if (Math.abs(nk - k) > 0.003 || (nk !== k && (nk === 0 || nk === 1))) { k = nk; render(); } else applyProgress();
        if (hoverIdx >= 0) showAt(hoverIdx);
      },
    };
  }

  /* ---------------------------------------------------------------------
     Hero art — binoscope, seen from the front
     --------------------------------------------------------------------- */
  function buildBinoHero(host) {
    const W = 1000, H = 600, cy = 262, R = 236, cxs = [258, 742];
    const root = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'bh' }, host);
    const defs = el('defs', null, root);
    const mg = el('radialGradient', { id: 'bh-mirror', cx: '0.36', cy: '0.3', r: '0.85' }, defs);
    el('stop', { offset: '0', 'stop-color': '#22345a' }, mg);
    el('stop', { offset: '0.5', 'stop-color': '#0c1426' }, mg);
    el('stop', { offset: '1', 'stop-color': '#05080f' }, mg);
    const sg = el('linearGradient', { id: 'bh-sheen', x1: '0', y1: '0', x2: '1', y2: '1' }, defs);
    el('stop', { offset: '0', 'stop-color': '#f2b866', 'stop-opacity': '0' }, sg);
    el('stop', { offset: '0.5', 'stop-color': '#ffe2b0', 'stop-opacity': '0.95' }, sg);
    el('stop', { offset: '1', 'stop-color': '#f2b866', 'stop-opacity': '0' }, sg);

    // Centre lines, as on a drawing
    el('line', { class: 'cl', x1: 0, y1: cy, x2: W, y2: cy }, root);

    const rand = rng(16);
    cxs.forEach((cx, idx) => {
      const g = el('g', { class: 'scope' }, root);
      el('line', { class: 'cl', x1: cx, y1: cy - R - 22, x2: cx, y2: cy + R + 22 }, g);
      el('clipPath', { id: `bh-clip-${idx}` }, defs).appendChild(el('circle', { cx, cy, r: 210 }));

      // Primary mirror, reflecting the sky
      el('circle', { cx, cy, r: 211, fill: 'url(#bh-mirror)' }, g);
      const refl = el('g', { 'clip-path': `url(#bh-clip-${idx})` }, g);
      const inner = el('g', { class: 'refl' }, refl);
      for (let i = 0; i < 46; i++) {
        const rr = Math.sqrt(rand()) * 225, a = rand() * Math.PI * 2;
        el('circle', {
          cx: (cx + Math.cos(a) * rr).toFixed(1), cy: (cy + Math.sin(a) * rr).toFixed(1),
          r: (0.5 + Math.pow(rand(), 3) * 1.5).toFixed(2), opacity: (0.25 + rand() * 0.6).toFixed(2),
        }, inner);
      }
      el('circle', { class: 'ring-thin', cx, cy, r: 211 }, g);

      // Slow travelling highlight on the mirror's edge
      const a0 = -150 * Math.PI / 180, a1 = -80 * Math.PI / 180, rs = 211;
      const sheen = el('path', {
        class: 'sheen',
        d: `M ${cx + rs * Math.cos(a0)} ${cy + rs * Math.sin(a0)} A ${rs} ${rs} 0 0 1 ${cx + rs * Math.cos(a1)} ${cy + rs * Math.sin(a1)}`,
      }, g);
      sheen.style.transformBox = 'view-box';
      sheen.style.transformOrigin = `${cx}px ${cy}px`;

      // Spider vanes and secondary housing
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + (k * Math.PI) / 2;
        el('line', {
          class: 'vane',
          x1: cx + Math.cos(a) * 38, y1: cy + Math.sin(a) * 38,
          x2: cx + Math.cos(a) * 227, y2: cy + Math.sin(a) * 227,
        }, g);
      }
      el('circle', { class: 'hub', cx, cy, r: 38 }, g);
      el('circle', { class: 'ring-thin', cx, cy, r: 30 }, g);

      // Tube
      el('circle', { class: 'ring draw', cx, cy, r: R, pathLength: 1, transform: `rotate(-90 ${cx} ${cy})` }, g);
      el('circle', { class: 'ring-thin', cx, cy, r: R - 8 }, g);
      for (let k = 0; k < 120; k++) {
        const a = (k / 120) * Math.PI * 2;
        const r1 = R + 5, r2 = R + (k % 5 === 0 ? 14 : 9);
        el('line', {
          class: 'tick',
          x1: (cx + Math.cos(a) * r1).toFixed(1), y1: (cy + Math.sin(a) * r1).toFixed(1),
          x2: (cx + Math.cos(a) * r2).toFixed(1), y2: (cy + Math.sin(a) * r2).toFixed(1),
        }, g);
      }
    });

    // One dimension, the one that matters
    const dim = el('g', { class: 'dim' }, root);
    const dy = cy - R - 34, x1 = cxs[0] - 211, x2 = cxs[0] + 211;
    el('path', { class: 's', d: `M ${x1} ${dy - 7} V ${dy + 7} M ${x2} ${dy - 7} V ${dy + 7} M ${x1} ${dy} H ${cxs[0] - 96} M ${cxs[0] + 96} ${dy} H ${x2}` }, dim);
    el('path', { class: 's', d: `M ${x1 + 9} ${dy - 4} L ${x1} ${dy} L ${x1 + 9} ${dy + 4} M ${x2 - 9} ${dy - 4} L ${x2} ${dy} L ${x2 - 9} ${dy + 4}` }, dim);
    el('text', { x: cxs[0], y: dy + 4, 'text-anchor': 'middle' }, dim, 'Ø 16 in · 406 mm');
    el('text', { x: cxs[1], y: dy + 4, 'text-anchor': 'middle' }, dim, '× 2');

    // Reflections drift against the pointer for a little depth
    if (!reduce && window.matchMedia('(hover: hover)').matches) {
      const plate = host.closest('.plate');
      plate.addEventListener('pointermove', (e) => {
        const r = plate.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width - 0.5, ny = (e.clientY - r.top) / r.height - 0.5;
        root.style.setProperty('--dx', `${(-nx * 26).toFixed(1)}px`);
        root.style.setProperty('--dy', `${(-ny * 20).toFixed(1)}px`);
      });
    }
  }

  /* ---------------------------------------------------------------------
     Diagram — binoscope optical layout, ray-traced from real geometry
     --------------------------------------------------------------------- */
  function buildBinoDiagram(host) {
    const W = 900, H = 900;
    const R = 100, f = 560, yV = 822, yF = yV - f, ySec = 172, yT = 640, b = 134, sag = 12;
    const tubes = [{ cx: 300, g: 1 }, { cx: 600, g: -1 }];
    const root = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'dg dg--bino', 'data-step': '0' }, host);

    // Geometry of one ray: sky → primary → (prime focus) → secondary → tertiary → eyepiece
    function trace(cx, g, d) {
      const p0 = [cx + d, 26];
      const p1 = [cx + d, yV - sag * (d / R) * (d / R)];
      const k = (p1[1] - ySec) / (p1[1] - yF);
      const p2 = [p1[0] + (cx - p1[0]) * k, ySec];
      const fv = [cx, yT + b];
      const u = (yT - p2[1] + g * (p2[0] - cx)) / (fv[1] - p2[1] + g * (p2[0] - cx));
      const p3 = [p2[0] + (fv[0] - p2[0]) * u, p2[1] + (fv[1] - p2[1]) * u];
      const p4 = [cx + g * b, yT];
      return [p0, p1, p2, p3, p4];
    }
    const dist = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1]);
    const pathOf = (pts) => 'M ' + pts.map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(' L ');

    function instrument(parent, live) {
      const rays = [];
      el('line', { class: 'cl', x1: 64, y1: yT, x2: W - 64, y2: yT }, parent);
      tubes.forEach(({ cx, g }) => {
        el('line', { class: 'cl', x1: cx, y1: 96, x2: cx, y2: 872 }, parent);

        // Truss and upper cage
        const st = el('g', null, parent);
        el('path', { class: 's s-faint', d: `M ${cx - 120} 792 L ${cx + 112} 226 M ${cx + 120} 792 L ${cx - 112} 226` }, st);
        el('path', { class: 's', d: `M ${cx - 120} 792 L ${cx - 112} 226 M ${cx + 120} 792 L ${cx + 112} 226` }, st);
        el('rect', { class: 's', x: cx - 112, y: 122, width: 224, height: 104, rx: 3 }, st);
        el('path', { class: 's s-faint', d: `M ${cx - 112} 130 H ${cx + 112} M ${cx - 112} 218 H ${cx + 112}` }, st);
        el('rect', { class: 's', x: cx - 120, y: 792, width: 240, height: 66, rx: 3 }, st);

        // Primary
        const pr = el('g', { 'data-part': 'primary' }, parent);
        el('path', { class: 'glass', d: `M ${cx - R} ${yV - sag} Q ${cx} ${yV + sag} ${cx + R} ${yV - sag} V ${yV + 22} H ${cx - R} Z` }, pr);
        el('path', { class: 'mirror', d: `M ${cx - R} ${yV - sag} Q ${cx} ${yV + sag} ${cx + R} ${yV - sag}` }, pr);

        // Secondary on its spider
        const sc = el('g', { 'data-part': 'secondary' }, parent);
        el('path', { class: 's s-faint', d: `M ${cx - 112} 158 H ${cx + 112}` }, sc);
        el('rect', { class: 's s-bg', x: cx - 22, y: 150, width: 44, height: 16, rx: 2 }, sc);
        el('path', { class: 'mirror', d: `M ${cx - 22} ${ySec + 3} Q ${cx} ${ySec - 3} ${cx + 22} ${ySec + 3}` }, sc);
        el('path', { class: 'focus', d: `M ${cx - 6} ${yF} H ${cx + 6} M ${cx} ${yF - 6} V ${yF + 6}` }, sc);

        // Tertiary flat
        const te = el('g', { 'data-part': 'tertiary' }, parent);
        el('path', { class: 'mirror', d: `M ${cx - g * 12} ${yT - 12} L ${cx + g * 12} ${yT + 12}` }, te);

        // Light
        [-92, -52, 52, 92].forEach((d) => {
          const pts = trace(cx, g, d);
          const dstr = pathOf(pts);
          if (!live) { el('path', { class: 'ray-static', d: dstr }, parent); return; }
          const glow = el('path', { class: 'ray-glow', d: dstr }, parent);
          const core = el('path', { class: 'ray', d: dstr }, parent);
          const head = el('circle', { class: 'photon', r: 2.4, opacity: 0 }, parent);
          const s01 = dist(pts[0], pts[1]), s12 = dist(pts[1], pts[2]), s23 = dist(pts[2], pts[3]), s34 = dist(pts[3], pts[4]);
          const toF = dist(pts[1], [cx, yF]);
          const len = s01 + s12 + s23 + s34;
          [glow, core].forEach((p) => { p.style.strokeDasharray = `${len} ${len}`; p.style.strokeDashoffset = len; });
          rays.push({ glow, core, head, len, m1: s01 + toF, m2: s01 + s12 + s23 * 0.5 });
        });
      });

      // Eyepieces
      const ey = el('g', { 'data-part': 'eyes' }, parent);
      el('rect', { class: 's s-bg', x: 416, y: 616, width: 68, height: 48, rx: 7 }, ey);
      tubes.forEach(({ cx, g }) => el('circle', { class: 'eye', cx: cx + g * b, cy: yT, r: 8 }, ey));
      return rays;
    }

    const rays = instrument(el('g', null, root), true);

    // Labels
    const label = (part, lines, x, y, anchor, leader, dot) => {
      const g = el('g', { 'data-part': part, class: 'lbl' }, root);
      el('path', { class: 'leader', d: leader }, g);
      if (dot) el('circle', { class: 'leader-dot', cx: dot[0], cy: dot[1], r: 2.2 }, g);
      lines.forEach((t, i) => el('text', { x, y: y + i * 15, 'text-anchor': anchor, class: i ? 't-faint' : '' }, g, t));
      return g;
    };
    const sl = el('g', { class: 'lbl' }, root);
    el('text', { x: 450, y: 44, 'text-anchor': 'middle', class: 't-faint' }, sl, 'Starlight');
    el('path', { class: 'leader', d: 'M 450 54 V 84 M 445 77 L 450 85 L 455 77' }, sl);
    label('primary', ['Primary mirror', '16 in · sub-f/3'], 14, yV - 26, 'start', `M 14 ${yV - 2} H 196`, [200, yV - 2]);
    label('secondary', ['Prime focus'], 14, yF - 10, 'start', `M 14 ${yF} H 286`, null);
    label('secondary', ['Gregorian secondary', 'Concave'], W - 14, ySec - 26, 'end', `M ${W - 14} ${ySec - 2} H 626`, [622, ySec - 2]);
    label('tertiary', ['Tertiary flat', 'Nasmyth fold'], W - 14, 574, 'end', `M ${W - 14} 598 H 654 L 616 632`, [614, 634]);
    label('eyes', ['Eyepieces'], 450, 716, 'middle', 'M 450 698 V 668', null);
    el('text', { x: W - 70, y: yT - 8, 'text-anchor': 'end', class: 't-faint lbl' }, root, 'Alt axis');

    // Aperture dimension
    const dim = el('g', { 'data-part': 'dim', class: 'dim' }, root);
    el('path', { class: 's', d: 'M 200 92 V 108 M 400 92 V 108 M 200 100 H 400 M 208 96 L 200 100 L 208 104 M 392 96 L 400 100 L 392 104' }, dim);
    el('text', { x: 300, y: 86, 'text-anchor': 'middle' }, dim, '16 in · 406 mm');

    // Scale model inset (step 5)
    const inset = el('g', { 'data-part': 'scale' }, root);
    el('rect', { class: 's s-bg', x: 730, y: 718, width: 158, height: 158, rx: 4 }, inset);
    const mini = el('g', { transform: 'translate(730 718) scale(0.1755)', style: '--k: 4.4' }, inset);
    instrument(mini, false);
    el('text', { x: 888, y: 708, 'text-anchor': 'end' }, inset, 'Scale model first');

    fitDiagram(root, `0 0 ${W} ${H}`, '164 14 572 868');

    const parts = $$('[data-part]', root);
    const stepParts = { 1: ['primary'], 2: ['secondary'], 3: ['tertiary'], 4: ['eyes'], 5: ['scale', 'dim', 'primary', 'secondary', 'tertiary', 'eyes'] };

    return {
      root,
      step(n) {
        root.dataset.step = n;
        const on = stepParts[n] || [];
        parts.forEach((p) => p.classList.toggle('on', on.includes(p.dataset.part)));
      },
      progress(t) {
        for (const r of rays) {
          const seg = t <= 1 ? r.m1 * t : t <= 2 ? r.m1 + (r.m2 - r.m1) * (t - 1) : r.m2 + (r.len - r.m2) * clamp(t - 2);
          const off = r.len - seg;
          r.core.style.strokeDashoffset = off;
          r.glow.style.strokeDashoffset = off;
          if (seg > 1 && seg < r.len - 1) {
            const pt = r.core.getPointAtLength(seg);
            r.head.setAttribute('cx', pt.x); r.head.setAttribute('cy', pt.y);
            r.head.setAttribute('opacity', 1);
          } else {
            r.head.setAttribute('opacity', 0);
          }
        }
      },
    };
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
    safe(() => scrolly($('#ask-chart'), buildPriceChart($('#ask-figure'))));
    safe(() => buildBinoHero($('#bino-hero')));
    safe(() => buildDoseHero($('#dose-hero')));
    safe(() => scrolly($('#bino-how'), buildBinoDiagram($('#bino-diagram'))));
    safe(() => scrolly($('#dose-how'), buildDoseDiagram($('#dose-diagram'))));
    safe(initSky);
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
