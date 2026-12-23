/* kfost.com — interactions and generated drawings. No dependencies. */
(() => {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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

  /* ---------------------------------------------------------------------
     Film: a ray-traced sequence painted on a canvas, one frame at a time
     --------------------------------------------------------------------- */
  function createFilm(canvas, stage, sets, wake) {
    const ctx = canvas.getContext('2d');
    let set = null, imgs = [], drawn = null, loading = false, got = 0;

    // Coarse frames first, so scrubbing works long before everything has arrived
    function load() {
      const mine = set, list = imgs, order = [], seen = new Set();
      if (mine.first !== undefined) { seen.add(mine.first); order.push(mine.first); }
      [8, 4, 2, 1].forEach((step) => {
        for (let i = 0; i < mine.n; i += step) if (!seen.has(i)) { seen.add(i); order.push(i); }
      });
      const next = () => {
        if (mine !== set || !order.length) return;
        const i = order.shift(), im = new Image();
        im.decoding = 'async';
        const keep = () => { list[i] = im; if (mine === set) got++; wake(); next(); };
        // The opening plays by itself, so its pictures are decoded before they are needed
        im.onload = () => { if (mine.first !== undefined && im.decode) im.decode().then(keep, keep); else keep(); };
        im.onerror = next;
        im.src = `${mine.dir}${String(i).padStart(3, '0')}.webp`;
      };
      for (let c = 0; c < 6; c++) next();
    }

    function nearest(i) {
      for (let k = 0; k < set.n; k++) {
        if (imgs[i - k]) return imgs[i - k];
        if (imgs[i + k]) return imgs[i + k];
      }
      return null;
    }

    return {
      start() { if (!loading) { loading = true; load(); } },
      share: () => got / set.n,
      size: () => set,
      measure() {
        const W = stage.clientWidth, H = stage.clientHeight;
        const want = W / H < 1 ? sets.tall : sets.wide;
        if (want !== set) { set = want; imgs = []; got = 0; if (loading) load(); }
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const k = Math.min(dpr, Math.max(set.w / W, set.h / H));
        canvas.width = Math.round(W * k); canvas.height = Math.round(H * k);
        drawn = null;
      },
      paint(t, opacity) {
        canvas.style.opacity = opacity.toFixed(3);
        const im = nearest(Math.round(clamp(t) * (set.n - 1)));
        if (!im || im === drawn || opacity <= 0.01) return;
        const k = Math.max(canvas.width / set.w, canvas.height / set.h);
        const w = set.w * k, h = set.h * k;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(im, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
        drawn = im;
      },
    };
  }

  /* ---------------------------------------------------------------------
     A pinned stage. The .key markers in its article say what it shows; each sets
     some values, and the rest carry over from the one before. Names in `linear` follow the
     scroll evenly; the others ease in and out of each marker
     --------------------------------------------------------------------- */
  function createStage(stage, start, onLoad, onPaint, linear = '') {
    const article = stage.parentElement, names = Object.keys(start);
    let prev = start;
    const keys = $$('.key', article).map((node) => {
      const v = { ...prev };
      names.forEach((n) => { if (node.dataset[n] !== undefined) v[n] = parseFloat(node.dataset[n]); });
      prev = v;
      return { node, v, end: node.dataset.end !== undefined };
    });
    let now = { ...start }, goal = { ...start }, raf = 0, near = false, loaded = false;

    // Ease towards the scroll position so the camera glides instead of stepping
    function loop() {
      let moving = false;
      names.forEach((n) => {
        const gap = goal[n] - now[n];
        if (reduce || Math.abs(gap) < 0.0004) now[n] = goal[n];
        else { now[n] += gap * 0.16; moving = true; }
      });
      onPaint(now);
      raf = moving ? requestAnimationFrame(loop) : 0;
    }
    function wake() { if (!raf && near) raf = requestAnimationFrame(loop); }

    frameFns.push((vh) => {
      const r = article.getBoundingClientRect();
      near = r.top < vh * 1.2 && r.bottom > -vh * 0.2;
      if (!loaded && r.top < vh * 3 && r.bottom > -vh) { loaded = true; onLoad(); }
      if (!near) return;
      // A marker is reached when it crosses mid-screen (the last one, at the bottom edge)
      const y = keys.map((k) => k.node.getBoundingClientRect().top - (k.end ? vh : vh * 0.5));
      let i = 0;
      while (i < keys.length - 1 && y[i + 1] <= 0) i++;
      const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)];
      const u = a === b ? 0 : clamp(-y[i] / (y[i + 1] - y[i]));
      const e = reduce ? Math.round(u) : u * u * (3 - 2 * u);
      goal = {};
      names.forEach((n) => { goal[n] = a.v[n] + (b.v[n] - a.v[n]) * (linear.includes(n) ? (reduce && n === 'b' ? e : u) : e); });
      wake();
    });
    return wake;
  }

  /* ---------------------------------------------------------------------
     Opening: the finished binoscope comes apart into its parts, then floats there
     until scrolling puts it back together
     --------------------------------------------------------------------- */
  function createBuild(stage, smooth, wake) {
    const host = $('#build'), glow = $('.glow', stage), count = $('#count'), total = +count.dataset.n;
    const film = createFilm($('.film', host), stage, {
      wide: { dir: 'assets/film/build-wide/', n: 96, w: 1600, h: 900, first: 95 },
      tall: { dir: 'assets/film/build-tall/', n: 48, w: 720, h: 1200, first: 47 },
    }, () => { if (!began && film.share() > 0.5) begin(); wake(); });
    // Where each named part is in the picture (percent), at even steps through the first quarter
    const AT = {
      wide: [
        { m2: [75.9, 14.0], tube: [70.3, 22.9], m1: [52.6, 47.8], az: [59.0, 71.6], pier: [59.0, 85.8], bridge: [38.9, 66.4] },
        { m2: [76.2, 13.7], tube: [70.5, 22.6], m1: [52.7, 47.6], az: [59.1, 71.6], pier: [59.1, 85.9], bridge: [39.0, 66.3] },
        { m2: [77.0, 12.6], tube: [71.2, 21.7], m1: [53.2, 47.2], az: [59.5, 71.6], pier: [59.5, 86.0], bridge: [39.3, 66.1] },
        { m2: [78.1, 11.0], tube: [72.2, 20.4], m1: [53.9, 46.6], az: [60.2, 71.4], pier: [60.2, 85.1], bridge: [39.9, 65.8] },
        { m2: [79.7, 8.8], tube: [73.6, 18.6], m1: [54.9, 45.9], az: [61.1, 70.6], pier: [61.1, 82.6], bridge: [40.6, 65.4] },
      ],
      tall: [
        { m2: [54.6, 16.8], tube: [47.6, 22.2], az: [48.9, 48.6] },
        { m2: [54.7, 16.7], tube: [47.6, 22.0], az: [49.0, 48.6] },
        { m2: [54.9, 16.2], tube: [47.8, 21.7], az: [49.1, 48.6] },
        { m2: [55.2, 15.5], tube: [47.9, 21.1], az: [49.3, 48.5] },
        { m2: [55.6, 14.5], tube: [48.2, 20.3], az: [49.6, 48.0] },
      ],
    };
    const RUN = { wide: { m2: 84, tube: 96, m1: 236, az: 190, pier: 150, bridge: -70 }, tall: { m2: -34, tube: -44, az: 84 } };
    const tags = $$('.tag', stage).map((p) => {
      const s = document.createElement('span');
      s.textContent = p.textContent; p.textContent = ''; p.appendChild(s);
      return { p, id: p.dataset.a };
    });
    let W = 0, H = 0, b = 0, show = 1, open = reduce ? 1 : 0, began = reduce, t0 = 0, raf = 0, shape = 'wide';
    let px = 0, py = 0, sx = 0, sy = 0;
    if (reduce) $('#hero').classList.add('is-open');

    function begin() { began = true; t0 = performance.now(); $('#hero').classList.add('is-open'); run(); }
    function run() { if (!raf && !reduce) raf = requestAnimationFrame(tick); }
    function tick(now) {
      raf = 0;
      if (open < 1 && began) {
        const u = clamp((now - t0) / 3600);
        open = u >= 1 ? 1 : 1 - Math.pow(1 - u * u * (3 - 2 * u), 1.9);
        count.textContent = Math.max(1, Math.round(total * open)).toLocaleString('en-US');
      }
      draw(now);
      if (show > 0 && b < 1 && stage.getBoundingClientRect().bottom > 0) run();
    }

    function draw(now) {
      const apart = open * (1 - b);
      film.paint(1 - apart, show);
      glow.style.opacity = (show * smooth(0, 1, apart)).toFixed(3);
      if (show <= 0) return;
      // Adrift: a slow sway and a little parallax, gone by the time it is whole
      sx += (px - sx) * 0.05; sy += (py - sy) * 0.05;
      const t = now / 1000, m = reduce ? 0 : apart;
      const dx = (sx * -18 + Math.sin(t * 0.31) * 7) * m, dy = (sy * -14 + Math.sin(t * 0.43) * 9) * m;
      const big = 1 + 0.03 * m, turn = Math.sin(t * 0.23) * 0.009 * m;
      host.style.transform = m > 0.001 ? `translate3d(${dx.toFixed(2)}px,${dy.toFixed(2)}px,0) scale(${big.toFixed(4)}) rotate(${turn.toFixed(5)}rad)` : '';
      const vis = smooth(0.86, 1, open) * (1 - smooth(0.05, 0.2, b));
      const set = film.size(), k = Math.max(W / set.w, H / set.h), w = set.w * k, h = set.h * k;
      const rows = AT[shape], f = clamp(b * 4) * (rows.length - 1), i = Math.min(rows.length - 2, Math.floor(f)), g = f - i;
      tags.forEach(({ p, id }, n) => {
        const at = rows[i][id], to = rows[i + 1][id];
        if (!at || vis <= 0) { p.style.opacity = 0; return; }
        // The names sway with their parts but stay level, so the text keeps sharp
        const u = ((at[0] + (to[0] - at[0]) * g) / 100 - 0.5) * w * big, v = ((at[1] + (to[1] - at[1]) * g) / 100 - 0.5) * h * big;
        const x = W / 2 + dx + u - v * turn, y = H / 2 + dy + v + u * turn;
        p.style.opacity = 1;
        p.style.setProperty('--in', clamp(vis * 1.8 - n * 0.14).toFixed(3));
        p.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
      });
    }

    if (!reduce && window.matchMedia('(pointer: fine)').matches) {
      window.addEventListener('pointermove', (e) => { px = e.clientX / window.innerWidth - 0.5; py = e.clientY / window.innerHeight - 0.5; }, { passive: true });
    }
    return {
      start: film.start,
      share: film.share,
      measure() {
        film.measure();
        W = stage.clientWidth; H = stage.clientHeight; shape = W / H < 1 ? 'tall' : 'wide';
        tags.forEach(({ p, id }) => {
          const r = RUN[shape][id];
          p.classList.toggle('tag--off', !r);
          p.classList.toggle('tag--left', r < 0);
          p.style.setProperty('--run', `${Math.abs(r || 0) * (shape === 'wide' ? clamp(W / 1440, 0.6, 1.3) : 1)}px`);
        });
      },
      paint(to, opacity) { b = to; show = opacity; draw(performance.now()); if (show > 0 && b < 1) run(); },
    };
  }

  /* ---------------------------------------------------------------------
     Binoscope: it assembles, then the film, then its cutaway, then the fall from orbit to the ground
     --------------------------------------------------------------------- */
  function initBinoStage() {
    const stage = $('#stage'), canvas = $('#film'), optic = $('#optic');
    const [earth, air, day, sky] = ['.earth', '.air', '.day', '#sky'].map((q) => $(q, stage));
    const beams = $$('.beam', stage), clouds = $$('.cloud', stage);
    const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
    let W = 0, H = 0, rest = false, wake = () => {};
    const film = createFilm(canvas, stage, {
      wide: { dir: 'assets/film/wide/', n: 120, w: 1600, h: 900 },
      tall: { dir: 'assets/film/tall/', n: 60, w: 720, h: 1200 },
    }, () => wake());
    const build = createBuild(stage, smooth, () => wake());

    function paint(v) {
      // Instrument: in pieces until b reaches 1, where both films hold the same picture
      const whole = v.b >= 0.9995 && film.share() > 0;
      build.paint(v.b, !whole && v.b < 1 ? 1 : whole ? 0 : v.o);
      film.paint(v.t, whole ? v.o * (1 - smooth(0.4, 0.56, v.d)) : 0);
      // The rest of the pictures wait until the opening has what it needs
      if (!rest && (v.b > 0.3 || build.share() > 0.98)) {
        rest = true;
        $$('img[data-src]', stage).forEach((im) => { im.src = im.dataset.src; });
        film.start();
      }
      canvas.style.transform = v.d > 0 ? `translate3d(0,${(-smooth(0.22, 0.6, v.d) * 46).toFixed(2)}%,0)` : '';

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

    const measure = () => { W = stage.clientWidth; H = stage.clientHeight; film.measure(); build.measure(); };
    measure();
    window.addEventListener('resize', () => { measure(); wake(); });
    wake = createStage(stage, { b: 0, t: 0, o: 1, s: 0, r: 0, fx: 0.5, m: 0.5, fy: 0.5, z: 1, d: 0 }, build.start, paint, 'db');
  }

  /* ---------------------------------------------------------------------
     Dosing machine: one film, from the closed cart to the liquid at the outlet
     --------------------------------------------------------------------- */
  function initDoseStage() {
    const stage = $('#dose-stage');
    let wake = () => {};
    const film = createFilm($('.film', stage), stage, {
      wide: { dir: 'assets/film/dose-wide/', n: 180, w: 1920, h: 1080 },
      tall: { dir: 'assets/film/dose-tall/', n: 90, w: 720, h: 1200 },
    }, () => wake());
    film.measure();
    window.addEventListener('resize', () => { film.measure(); wake(); });
    wake = createStage(stage, { t: 0, o: 0 }, film.start, (v) => film.paint(v.t, v.o));
  }

  /* ---------------------------------------------------------------------
     Rail: progress through each project; hidden once the projects end
     --------------------------------------------------------------------- */
  function initRail() {
    const rail = $('.rail');
    const about = $('#about'), hero = $('#hero');
    const items = $$('.rail__item', rail).map((a) => ({ a, bar: $('.rail__bar', a), target: document.getElementById(a.dataset.target) }));
    frameFns.push((vh) => {
      items.forEach(({ a, bar, target }) => {
        const r = target.getBoundingClientRect();
        bar.style.setProperty('--p', clamp(-r.top / Math.max(1, r.height - vh)).toFixed(4));
        a.classList.toggle('is-current', r.top <= vh * 0.5 && r.bottom > vh * 0.5);
      });
      rail.classList.toggle('is-hidden', about.getBoundingClientRect().top < vh * 0.7 || hero.getBoundingClientRect().bottom > vh * 0.45);
    });
  }

  /* ---------------------------------------------------------------------
     Boot
     --------------------------------------------------------------------- */
  function boot() {
    const safe = (fn) => { try { fn(); } catch (err) { console.error(err); } };
    safe(initSky);
    safe(initBinoStage);
    safe(initDoseStage);
    safe(initLit);
    safe(initRail);
    safe(initReveal);
    requestFrame();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(requestFrame);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
