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
  let ticking = false, scrolled = -1e9;
  const requestFrame = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const vh = window.innerHeight;
      for (const fn of frameFns) fn(vh);
    });
  };
  window.addEventListener('scroll', () => { scrolled = performance.now(); requestFrame(); }, { passive: true });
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
      const rand = rng(1663), again = rng(1610);
      bright = 0;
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
        const st = stars[i];
        if (st.s < 0.95) continue;
        // Chance puts bright stars in a row now and then, and a row reads as a flaw in the
        // picture. Such a star gets another place, the best of a few
        let best = inRow(st, 1e9);
        for (let k = 0; best > 1 && k < 24; k++) {
          const other = { r: Math.sqrt(again()) * maxR, a: again() * Math.PI * 2 }, n = inRow(other, best);
          if (n < best) { best = n; st.r = other.r; st.a = other.a; }
        }
        bx[bright] = Math.cos(st.a) * st.r; by[bright++] = Math.sin(st.a) * st.r;
      }
    }

    // How many bright stars already stand in one line with this place and any neighbor. It
    // stops counting at `enough`, where the place is no better than the one there is
    const bx = new Float32Array(5200), by = new Float32Array(5200), nx = new Float32Array(400), ny = new Float32Array(400);
    let bright = 0;
    function inRow(st, enough) {
      const x = Math.cos(st.a) * st.r, y = Math.sin(st.a) * st.r;
      let m = 0, most = 0;
      for (let i = 0; i < bright; i++) {
        const dx = bx[i] - x, dy = by[i] - y, d = dx * dx + dy * dy;
        if (d < 1300) return 99;
        if (d < 176400 && m < 400) { nx[m] = dx; ny[m++] = dy; }
      }
      for (let i = 0; i < m && most < enough; i++) {
        const ux = nx[i], uy = ny[i], wide = 10 * Math.sqrt(ux * ux + uy * uy);
        let n = 0;
        for (let j = 0; j < m; j++) { const off = ux * ny[j] - uy * nx[j]; if (off < wide && off > -wide) n++; }
        if (n > most) most = n;
      }
      return most;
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

    let last = -1e9, pace = 48, seen = 0;
    function loop(now) {
      // The stars turn so slowly that a few drawings a second look the same. A computer that
      // is behind gets fewer still, which leaves its time for the telescope
      const gap = now - seen; seen = now;
      if (gap < 400) { pace += ((speed.behind ? 400 : gap > 24 ? 160 : 48) - pace) * 0.05; speed.late = Math.max(0, speed.late + (gap > 24 ? 1 : -0.25)); if (speed.late > 30) speed.behind = true; }
      if (now - last >= pace && !(speed.behind && now - scrolled < 200)) { last = now; draw(now); }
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
  // Every picture comes in two sizes. The small ones arrive first and are always there to scrub
  // through. Pictures are unpacked in the background just before they are needed, because
  // unpacking one while drawing it stops the page for up to a tenth of a second on a slower
  // computer. A quick computer shows the large ones all the way; any other shows the large
  // one as soon as the scroll rests.
  const speed = { cost: 0, n: 0, late: 0, behind: false, quick: () => speed.n > 5 && speed.cost < 22 && !speed.behind && (navigator.hardwareConcurrency || 4) >= 4 };

  // Without a graphics chip to draw with, the processor paints every point of the screen itself
  function checkSpeed() {
    try {
      const gl = document.createElement('canvas').getContext('webgl', { failIfMajorPerformanceCaveat: true });
      if (!gl) speed.behind = true;
      else { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
    } catch (err) { /* the frame times will tell */ }
  }

  function createFilm(canvas, stage, sets, wake) {
    const ctx = canvas.getContext('2d'), unpack = 'createImageBitmap' in window;
    const KEEP = [64, 20], COARSE = 8;
    let set = null, turn = 0, loading = false, active = false, aim = 0, way = 1, shown = '', still = false, timer = 0;
    // One shelf for the small pictures and one for the large: files, unpacked pictures, and those on their way
    let lite, full;
    const shelf = (dir, keep) => ({ dir, keep, files: [], got: 0, ready: new Map(), busy: new Set(), bad: new Set(), asked: new Set() });

    const near = (i) => { const d = (i - aim) * way; return d < 0 ? -d * 3 : d; };
    const name = (sh, i) => `${sh.dir}${String(i).padStart(3, '0')}.webp`;

    function get(sh, i, then) {
      const mine = turn, src = name(sh, i);
      if (sh.asked.has(i)) { then(); return; }
      sh.asked.add(i);
      const done = (f) => {
        if (mine !== turn) return;
        sh.files[i] = f; sh.got++;
        if (!unpack) sh.ready.set(i, f);
        prepare(); wake(); then();
      };
      const lost = () => { if (mine === turn) then(); };
      if (unpack) fetch(src).then((r) => { if (!r.ok) throw new Error(src); return r.blob(); }).then(done).catch(lost);
      else { const im = new Image(); im.onload = () => done(im); im.onerror = lost; im.src = src; }
    }

    // Coarse frames first, so scrubbing works long before everything has arrived
    function load() {
      const mine = turn, order = [];
      if (set.first !== undefined) order.push(set.first);
      [8, 4, 2, 1].forEach((step) => { for (let i = 0; i < set.n; i += step) if (!order.includes(i)) order.push(i); });
      const large = order.slice();
      const next = (c) => {
        if (mine !== turn) return;
        if (order.length) get(lite, order.shift(), () => next(c));
        else if (c < 3 && large.length && speed.quick() && unpack) get(full, large.shift(), () => next(c));
      };
      for (let c = 0; c < 6; c++) next(c);
    }

    // Unpack the closest missing pictures, and let go of the ones furthest away
    function fill(sh, most, reach) {
      const spare = (i) => sh === lite && i % COARSE === 0;
      if (sh.ready.size > sh.keep) {
        const far = [...sh.ready.keys()].filter((i) => !spare(i)).sort((a, b) => near(b) - near(a));
        while (sh.ready.size > sh.keep && far.length) { const i = far.shift(); sh.ready.get(i).close(); sh.ready.delete(i); }
      }
      while (sh.busy.size < most) {
        let best = -1, cost = Infinity;
        for (let i = 0; i < set.n; i++) {
          if (!sh.files[i] || sh.ready.has(i) || sh.busy.has(i) || sh.bad.has(i)) continue;
          const c = near(i);
          if (c > reach && !spare(i)) continue;
          if (c < cost) { cost = c; best = i; }
        }
        if (best < 0) return;
        const mine = turn, i = best, t = performance.now();
        sh.busy.add(i);
        createImageBitmap(sh.files[i]).then((im) => {
          if (mine !== turn || !active) { im.close(); if (mine === turn) sh.busy.delete(i); return; }
          const ms = (performance.now() - t) / (im.width * im.height / 1e6);
          speed.cost += (ms - speed.cost) / Math.min(++speed.n, 12);
          sh.busy.delete(i); sh.ready.set(i, im);
          wake(); prepare();
        }, () => { if (mine === turn) { sh.busy.delete(i); sh.bad.add(i); prepare(); } });
      }
    }

    function prepare() {
      if (!unpack || !active) return;
      fill(lite, 2, 30);
      if (speed.quick()) fill(full, 2, 10);
      else if (still) { if (full.files[aim]) fill(full, 1, 0); else get(full, aim, () => {}); }
    }

    function drop() {
      if (unpack) [lite, full].forEach((sh) => { if (sh) { sh.ready.forEach((im) => im.close()); sh.ready.clear(); } });
      shown = '';
    }

    // The unpacked picture closest to i, never stepping back against the scroll
    function pick(sh, i) {
      let best = -1, gap = Infinity;
      sh.ready.forEach((im, j) => { const d = Math.abs(j - i); if (d < gap || (d === gap && (j - i) * way < 0)) { gap = d; best = j; } });
      return best;
    }

    return {
      start() { if (!loading) { loading = true; load(); } },
      share: () => lite.got / set.n,
      ready: () => lite.ready.size > 0,
      size: () => set,
      // Unpacked pictures take memory, so a film gives them back when it is far off the screen
      use(on) { if (on === active) return; active = on; if (on) prepare(); else drop(); },
      measure() {
        const W = stage.clientWidth, H = stage.clientHeight;
        const want = W / H < 1 ? sets.tall : sets.wide;
        if (want !== set) {
          drop(); turn++; set = want; aim = set.first || 0;
          lite = shelf(set.dir.replace('film/', 'film/lite/'), KEEP[0]); full = shelf(set.dir, KEEP[1]);
          if (loading) load();
        }
        shown = '';
        prepare();
      },
      paint(t, opacity) {
        const o = opacity.toFixed(3);
        if (canvas.style.opacity !== o) canvas.style.opacity = o;
        const i = Math.round(clamp(t) * (set.n - 1));
        if (i !== aim) {
          way = i > aim ? 1 : -1; aim = i; still = false;
          clearTimeout(timer); timer = setTimeout(() => { still = true; prepare(); wake(); }, 140);
          prepare();
        }
        if (opacity <= 0.01) return;
        let sh = full, j = pick(full, i);
        if (j < 0 || Math.abs(j - i) > (speed.quick() ? 1 : 0)) { sh = lite; j = pick(lite, i); }
        if (j < 0) return;
        const before = shown ? +shown.slice(1) : -1;
        if (sh === lite && j !== i && before >= 0 && (j - before) * way < 0 && Math.abs(before - i) < COARSE) return;
        const id = (sh === lite ? 'l' : 'f') + j;
        if (id === shown) return;
        const im = sh.ready.get(j), W = stage.clientWidth, H = stage.clientHeight;
        // A small picture on a slower computer also gets a small canvas: fewer points to fill
        const dpr = Math.min(window.devicePixelRatio || 1, 2), slow = sh === lite && !speed.quick();
        const k = Math.min(dpr, Math.max((slow ? im.width : set.w) / W, (slow ? im.height : set.h) / H));
        const cw = Math.round(W * k), ch = Math.round(H * k);
        if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; } else ctx.clearRect(0, 0, cw, ch);
        const f = Math.max(cw / set.w, ch / set.h), w = set.w * f, h = set.h * f;
        ctx.drawImage(im, (cw - w) / 2, (ch - h) / 2, w, h);
        shown = id;
      },
    };
  }

  /* ---------------------------------------------------------------------
     A pinned stage. The .key markers in its article say what it shows; each sets
     some values, and the rest carry over from the one before. Names in `linear` follow the
     scroll evenly; the others ease in and out of each marker
     --------------------------------------------------------------------- */
  function createStage(stage, start, onLoad, onPaint, onNear, linear = '') {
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
    let last = 0;
    function loop(t) {
      const ease = 1 - Math.pow(0.84, clamp((t - last) / 16.7, 0.2, 6));
      last = t;
      let moving = false;
      names.forEach((n) => {
        const gap = goal[n] - now[n];
        if (reduce || Math.abs(gap) < 0.0004) now[n] = goal[n];
        else { now[n] += gap * ease; moving = true; }
      });
      onPaint(now);
      raf = moving ? requestAnimationFrame(loop) : 0;
    }
    function wake() { if (!raf && near) { last = performance.now() - 16.7; raf = requestAnimationFrame(loop); } }

    frameFns.push((vh) => {
      const r = article.getBoundingClientRect();
      near = r.top < vh * 1.2 && r.bottom > -vh * 0.2;
      onNear(r.top < vh * 2 && r.bottom > -vh);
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
    }, () => { ready(); wake(); });
    // Where each named part is in the picture (percent), at even steps through the first quarter
    const AT = {
      wide: [
        { m2: [75.9, 11.4], tube: [72.5, 19.8], m1: [58.2, 44.3], az: [63.7, 62.2], pier: [63.7, 72.1], bridge: [52.1, 52.7] },
        { m2: [76.1, 11.1], tube: [72.7, 19.6], m1: [58.3, 44.2], az: [63.8, 62.2], pier: [63.8, 72.2], bridge: [52.2, 52.7] },
        { m2: [76.6, 10.1], tube: [73.1, 18.8], m1: [58.6, 44.0], az: [64.1, 62.3], pier: [64.1, 72.5], bridge: [52.3, 52.6] },
        { m2: [77.3, 8.6], tube: [73.8, 17.7], m1: [58.9, 43.6], az: [64.5, 62.5], pier: [64.5, 72.9], bridge: [52.6, 52.4] },
        { m2: [78.4, 6.6], tube: [74.7, 16.1], m1: [59.4, 43.1], az: [65.1, 62.4], pier: [65.1, 72.8], bridge: [52.9, 52.2] },
      ],
      tall: [
        { m2: [72.1, 16.4], tube: [66.7, 21.1], az: [52.3, 45.0] },
        { m2: [72.2, 16.3], tube: [66.8, 21.0], az: [52.3, 45.0] },
        { m2: [72.5, 15.9], tube: [67.1, 20.7], az: [52.4, 45.0] },
        { m2: [73.0, 15.3], tube: [67.4, 20.2], az: [52.5, 45.0] },
        { m2: [73.5, 14.5], tube: [67.9, 19.6], az: [52.6, 44.8] },
      ],
    };
    const RUN = { wide: { m2: 84, tube: 96, m1: 250, az: 190, pier: 150, bridge: -70 }, tall: { m2: -34, tube: -92, az: 84 } };
    const tags = $$('.tag', stage).map((p) => {
      const s = document.createElement('span');
      s.textContent = p.textContent; p.textContent = ''; p.appendChild(s);
      return { p, id: p.dataset.a };
    });
    let W = 0, H = 0, b = 0, show = 1, open = reduce ? 1 : 0, began = reduce, t0 = 0, length = 3600, raf = 0, shape = 'wide';
    let px = 0, py = 0, sx = 0, sy = 0, sway = speed.behind ? 0 : 1;
    if (reduce) $('#hero').classList.add('is-open');

    // It opens once half the pictures are here. On a slow connection it does not wait that long:
    // after a few seconds, or as soon as someone scrolls, every eighth picture is enough
    const born = performance.now();
    function ready() {
      if (began) return;
      const s = film.share();
      if (s > 0.5 || (s > 0.13 && (b > 0.01 || performance.now() - born > 3500))) { if (b > 0.01) length = 900; begin(); }
    }
    function begin() { began = true; t0 = performance.now(); $('#hero').classList.add('is-open'); run(); }
    function run() { if (!raf && !reduce) raf = requestAnimationFrame(tick); }
    function tick(now) {
      raf = 0;
      if (open < 1 && began) {
        const u = clamp((now - t0) / length);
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
      if (show <= 0) { tags.forEach(({ p }) => { p.style.opacity = 0; }); return; }
      // Adrift: a slow sway and a little parallax, gone by the time it is whole
      if (speed.behind) sway = sway < 0.01 ? 0 : sway * 0.96;
      sx += (px - sx) * 0.05; sy += (py - sy) * 0.05;
      const t = now / 1000, m = reduce ? 0 : apart * sway;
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
      use: film.use,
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
      paint(to, opacity) { b = to; show = opacity; ready(); draw(performance.now()); if (show > 0 && b < 1) run(); },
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
      at = v.b; share();
      const whole = v.b >= 0.9995 && film.ready();
      build.paint(v.b, !whole && v.b < 1 ? 1 : whole ? 0 : v.o);
      film.paint(v.t, whole ? v.o * (1 - smooth(0.4, 0.56, v.d)) : 0);
      // The rest of the pictures wait until the opening has what it needs
      if (!rest && (v.b > 0.3 || build.share() > 0.98)) {
        rest = true;
        $$('img[data-src]', stage).forEach((im) => { im.src = im.dataset.src; });
        film.start();
      }
      canvas.style.transform = v.d > 0 ? `translate3d(0,${(-smooth(0.22, 0.6, v.d) * 46).toFixed(2)}%,0)` : '';

      // Cutaway: the whole instrument stays in view while the light finds its way through
      optic.style.opacity = v.s.toFixed(3);
      if (v.s > 0.002) {
        // Five legs of the beam: in, off the primary, off the secondary, across the bridge, up into
        // the eyepiece. Each starts as the last one lands; the incoming light then dims so the cone reads
        beams.forEach((b, i) => {
          const p = clamp(v.r - i), [from, to] = [[0, 84], [28, 88], [24, 92], [50, 110], [77, 84]][i];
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

    // Each film holds its unpacked frames only while it is on or close to its turn
    let close = false, at = 0;
    const share = () => { build.use(close && at < 1); film.use(close && at > 0.6); };
    const near = (on) => { close = on; share(); };

    // The cutaway gets all the room its captions leave: beside them, or above them on an upright
    // screen, where each caption waits below the picture and fades as the next one takes its place
    const how = $('#bino-how'), copies = $$('.light__copy', how);
    const SHOWS = [0.185, 0.835]; // the part of the picture, from left to right, that has to be seen
    let pin = 0;
    function fit() {
      const upright = window.matchMedia('(max-aspect-ratio: 1/1)').matches, span = SHOWS[1] - SHOWS[0];
      const side = upright ? 8 : parseFloat(getComputedStyle(how).getPropertyValue('--gap')) || 24, top = 58;
      const room = upright ? W - side * 2 : how.clientWidth - copies[1].offsetWidth - parseFloat(getComputedStyle(copies[1].parentElement).paddingRight) - side * 2.2;
      const tall = upright ? H * 0.5 : Math.min(H, window.innerHeight) - top - 26;
      const bw = Math.min(room / span, tall / 0.44), y = upright ? top + Math.max(0, H - 900) * 0.3 : top + (tall - bw * 0.44) / 2;
      optic.style.transform = `translate3d(${(side + (room - span * bw) / 2 - SHOWS[0] * bw).toFixed(1)}px,${y.toFixed(1)}px,0) scale(${(bw / 1000).toFixed(4)})`;
      pin = upright ? Math.round(y + bw * 0.44 + 26) : 0;
      how.style.setProperty('--pin', `${pin}px`);
      if (!pin) copies.forEach((c) => { c.style.opacity = ''; });
    }
    frameFns.push(() => {
      if (!pin || !close) return;
      copies.forEach((c) => { const up = pin - c.getBoundingClientRect().top; c.style.opacity = up > 1 ? clamp(1 - up / 64).toFixed(3) : ''; });
    });

    const measure = () => { W = stage.clientWidth; H = stage.clientHeight; film.measure(); build.measure(); fit(); };
    measure();
    window.addEventListener('resize', () => { measure(); wake(); });
    wake = createStage(stage, { b: 0, t: 0, o: 1, s: 0, r: 0, d: 0 }, build.start, paint, near, 'db');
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
    wake = createStage(stage, { t: 0, o: 0 }, film.start, (v) => film.paint(v.t, v.o), film.use);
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
    safe(checkSpeed);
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
