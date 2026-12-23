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
     Welcome: a few still stars that thicken towards the first project,
     and a thread of light that follows the reader down to it
     --------------------------------------------------------------------- */
  function initWelcome() {
    const host = $('#welcome'), canvas = $('#welcome-stars');
    const cords = $$('.welcome__cord', host);
    let lw = 0, lh = 0;
    const draw = () => {
      const w = host.clientWidth, h = host.clientHeight;
      if (!w || (w === lw && Math.abs(h - lh) < 120)) return;
      lw = w; lh = h;
      const dpr = Math.min(window.devicePixelRatio || 1, 2), ctx = canvas.getContext('2d'), rand = rng(2016);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round((w * h) / 4200);
      for (let i = 0; i < n; i++) {
        const v = Math.pow(rand(), 0.42), size = 0.35 + Math.pow(rand(), 5) * 1.6, tint = rand();
        const c = tint < 0.14 ? '255,214,170' : tint < 0.34 ? '184,208,255' : '240,238,230';
        const x = rand() * w, y = v * h, o = (0.2 + rand() * 0.6) * (0.35 + 0.65 * v);
        if (size > 1.2) {
          ctx.fillStyle = `rgba(${c},${o * 0.12})`;
          ctx.beginPath(); ctx.arc(x, y, size * 3.4, 0, 6.2832); ctx.fill();
        }
        ctx.fillStyle = `rgba(${c},${o})`;
        ctx.beginPath(); ctx.arc(x, y, size, 0, 6.2832); ctx.fill();
      }
    };
    draw();
    window.addEventListener('resize', draw);
    frameFns.push((vh) => {
      cords.forEach((c) => {
        const r = c.getBoundingClientRect();
        c.style.setProperty('--p', reduce ? 1 : clamp((vh * 0.72 - r.top) / r.height).toFixed(4));
      });
    });
  }

  /* ---------------------------------------------------------------------
     Film: a ray-traced sequence painted on a canvas, one frame at a time
     --------------------------------------------------------------------- */
  function createFilm(canvas, stage, sets, wake) {
    const ctx = canvas.getContext('2d');
    let set = null, imgs = [], drawn = null, loading = false;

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

    function nearest(i) {
      for (let k = 0; k < set.n; k++) {
        if (imgs[i - k]) return imgs[i - k];
        if (imgs[i + k]) return imgs[i + k];
      }
      return null;
    }

    return {
      start() { if (!loading) { loading = true; load(); } },
      measure() {
        const W = stage.clientWidth, H = stage.clientHeight;
        const want = W / H < 1 ? sets.tall : sets.wide;
        if (want !== set) { set = want; imgs = []; if (loading) load(); }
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
     some values, and the rest carry over from the one before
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
      names.forEach((n) => { goal[n] = a.v[n] + (b.v[n] - a.v[n]) * (n === linear ? u : e); });
      wake();
    });
    return wake;
  }

  /* ---------------------------------------------------------------------
     Binoscope: the film, then its cutaway, then the fall from orbit to the ground
     --------------------------------------------------------------------- */
  function initBinoStage() {
    const stage = $('#stage'), canvas = $('#film'), optic = $('#optic');
    const [earth, air, day, sky] = ['.earth', '.air', '.day', '#sky'].map((q) => $(q, stage));
    const beams = $$('.beam', stage), clouds = $$('.cloud', stage);
    const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
    let W = 0, H = 0, wake = () => {};
    const film = createFilm(canvas, stage, {
      wide: { dir: 'assets/film/wide/', n: 120, w: 1600, h: 900 },
      tall: { dir: 'assets/film/tall/', n: 60, w: 720, h: 1200 },
    }, () => wake());

    function paint(v) {
      // Instrument
      film.paint(v.t, v.o * (1 - smooth(0.4, 0.56, v.d)));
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

    const measure = () => { W = stage.clientWidth; H = stage.clientHeight; film.measure(); };
    measure();
    window.addEventListener('resize', () => { measure(); wake(); });
    wake = createStage(stage, { t: 0, o: 0, s: 0, r: 0, fx: 0.5, m: 0.5, fy: 0.5, z: 1, d: 0 }, () => {
      $$('img[data-src]', stage).forEach((im) => { im.src = im.dataset.src; });
      film.start();
    }, paint, 'd');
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
    safe(initWelcome);
    safe(initSky);
    safe(initBinoStage);
    safe(initDoseStage);
    safe(initLit);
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
