// The contribution graph as sand, driven by the same controls as the Settings page's Particle Study.
//
// Every day is a small pile of grains inside a faint square: more grains and brighter for busier days, with month
// names along the top and Mon/Wed/Fri down the side. When the graph scrolls into view the grains fly in from the
// screen edges and settle (Swarm) or rain down from the top (Melt); the pointer blows them aside and they spring back.
// The Settings page's controls apply here, all but Track:
//   Sand sliders   Drift (shimmer, and how much sand blows off the drift line), Splash, Gather, Speed, Trail
//   Travel         Swarm / Melt: where the grains arrive from
//   Draw           Links (thin lines joining a few grains to their nearest neighbours), Scan (a slice of light
//                  sweeps across), Trails (streaks), Marks (ruler ticks and corner crosses), Guide (the drift line)
//   Trackers       Sparse (11) or Dense (40): how many grains Links joins up
//   Light          the colour of every grain
// (Track, the brackets and read-outs on the followed grains, is not used here.)
// The squares and names are drawn on the graph's own canvas; the grains and effects live on a second, screen-sized
// canvas laid over the page, so they can come from, and be thrown, anywhere. Without motion everything is drawn,
// still, on the first canvas.
// One calendar year is shown at a time (January to December: never more than 12 months). The years beside the graph
// switch it; after the first entrance, the grains realign inside the graph to the selected year's contributions.
// Data arrives twice: a build-time snapshot in the page, then a fresh copy from the network, asked for again on every
// page load (never from the browser's cache). The grains wait for the fresh copy (up to 8 s; at once if the request
// fails) before they fly in, so the animation plays exactly once, with the latest numbers. A copy that arrives later
// than that is swapped in without replaying it.

type Day = [date: string, count: number, level: number];
type Sand = {
  drift: number; splash: number; gather: number; speed: number; trail: number;
  trails: boolean; melt: number; light: boolean; lightCol: string;
  links: boolean; scan: boolean; marks: boolean; guide: boolean; nTrack: number;
  line: { x: number; y: number; a: number; side: number };
};

const root = document.querySelector<HTMLElement>('[data-contrib]');
const canvas = root?.querySelector('canvas');
const live = root?.querySelector<HTMLElement>('[data-live]');
const box = root?.querySelector<HTMLElement>('[data-scroll]');

if (root && canvas && live && box) start(root, canvas, live, box);

function start(root: HTMLElement, canvas: HTMLCanvasElement, live: HTMLElement, box: HTMLElement) {
  const GAP = 3; // px between squares
  const LM = 38, TM = 16; // room for the day names on the left and the month names on top
  const MIN_CELL = 6; // squares are never smaller than this: if a year does not fit, the graph scrolls sideways
  const MAX_CELL = 10;
  const GRAINS = [1, 14, 24, 36, 50]; // per square, by level (a day with no contributions gets a single grain)
  const ALPHA_DARK = [0.3, 0.55, 0.72, 0.86, 1]; // grain opacity by level, on black paper
  const ALPHA_LIGHT = [0.5, 0.7, 0.84, 0.94, 1]; // on white paper dark grains need to be bolder to read
  const BASE = [0.07, 0.1, 0.13, 0.16, 0.2]; // square fill by level, under the grains
  const NAME_W = 26; // room a month name takes, px
  const MONTH = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const settings = (window as any).__settings as { motion: boolean; sand: Sand };

  // ---- the Settings page's sand controls, turned into numbers for this graph ----
  // Speed and Trail use the Particle Study's own formulas; Splash, Gather and Drift act on the same things here as
  // there (how hard and how tightly the pointer throws grains, how long they hang before gathering, how much
  // sand blows off the drift line).
  const speedOf = (v: number) => 0.1 * Math.pow(15, v);
  const fadeOf = (v: number) => 0.3 * Math.pow(0.02, v);
  const P = { speed: 1, radius: 30, force: 700, hang: 1, wobble: 0.38, trail: 0, drift: 0.8, light: '255,233,196' };
  let lightPaper = document.documentElement.dataset.theme === 'light';
  let lightRaw = [255, 233, 196];
  const readSand = () => {
    const a = settings.sand;
    P.speed = speedOf(a.speed / 100);
    P.radius = 40 - 14 * (a.splash / 100); // a harder splash is a tighter, sharper one
    P.force = 250 + 850 * (a.splash / 100);
    P.hang = 0.15 + Math.pow(1 - a.gather / 100, 1.6) * 5.5; // seconds a grain may hang in the air before it gathers
    P.drift = a.drift / 100;
    P.wobble = 0.6 * P.drift * P.drift;
    // streak length: the trail's fade time in seconds (as the slider read-out shows it), kept to a sensible length
    P.trail = a.trails ? Math.min(1, 3 / -Math.log(1 - fadeOf(a.trail / 100)) / 60) * 0.35 : 0;
    const hex = /^#[0-9a-f]{6}$/i.test(a.lightCol) ? a.lightCol.slice(1) : 'ffe9c4';
    lightRaw = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    tint();
  };
  // The light's colour as the grains use it: a pale colour on white paper (or a very dark one on black) would
  // vanish, so it is scaled to a visible brightness, keeping its hue.
  const tint = () => {
    const [r, g, b] = lightRaw;
    const L = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    let k = 1;
    if (lightPaper && L > 0.35) k = 0.35 / L;
    else if (!lightPaper && L < 0.4) k = 0.4 / Math.max(L, 0.05);
    P.light = [r, g, b].map((v) => Math.min(255, Math.round(v * k))).join(',');
  };
  readSand();

  const ctx = canvas.getContext('2d')!;
  const localToday = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const clipFuture = (list: Day[]) => {
    const today = localToday();
    return list.filter((d) => d[0] <= today);
  };
  let days: Day[] = clipFuture(JSON.parse(root.querySelector('[data-contrib-data]')!.textContent || 'null') ?? []);
  let weeks = 0, cell = 0, cols = 0, col0 = 0, firstDow = 0, dpr = 1, gs = 1;
  let cw = 0, ch = 0, gw = 0, gh = 0, BM = 0; // canvas size, grid size, bottom room (for the marks)
  let n = 0;
  let x = new Float32Array(0), y = new Float32Array(0), vx = new Float32Array(0), vy = new Float32Array(0);
  let hx = new Float32Array(0), hy = new Float32Array(0), ph = new Float32Array(0), delay = new Float32Array(0);
  let wave = new Float32Array(0), rnd = new Float32Array(0), blow = new Float32Array(0);
  let day = new Int32Array(0); // which day's square each grain belongs to (column * 7 + row)
  let lvl = new Uint8Array(0);
  let alpha = new Float32Array(0);
  type RetireGrain = { x: number; y: number; vx: number; vy: number; alpha: number; rate: number; ph: number };
  let retire: RetireGrain[] = [];
  let fading = false;
  let bucket = [0, 0, 0, 0, 0, 0]; // grains are stored level by level: bucket[l]..bucket[l+1]
  let ink = '233,232,228', mute = '123,122,118';
  let visible = false, started = false, armed = false, waiting = false, t0 = 0, last = 0, raf = 0, counter = 0;
  let px = -1e4, py = -1e4;
  let summary = '', liveText = '', total = 0, hovering = false;
  let linked: number[] = []; // the grains that Links joins up
  let squares: { x: number; y: number; l: number }[] = [];
  let padSquares: { x: number; y: number }[] = [];
  let year = Number(root.dataset.year);
  const cache = new Map<number, Day[]>(); // the years fetched so far
  let months: { x: number; sx: number; text: string; right: boolean }[] = [];
  let line = { x: 0, y: 0, dx: 0, dy: 0, nx: 0, ny: 0 }; // the drift line, in graph pixels
  let fx: HTMLCanvasElement | null = null; // the screen-sized sand layer, only made when motion is on
  let fxc: CanvasRenderingContext2D | null = null;
  const targetAlpha = (l: number) => (lightPaper ? ALPHA_LIGHT : ALPHA_DARK)[l];

  const rgb = () => {
    const css = getComputedStyle(document.documentElement);
    const parse = (name: string, fallback: string) => {
      const hex = css.getPropertyValue(name).trim().replace('#', '');
      return hex.length === 6 ? [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',') : fallback;
    };
    ink = parse('--color-ink', ink);
    mute = parse('--color-mute', mute);
    lightPaper = document.documentElement.dataset.theme === 'light';
    tint();
    if (!fading && !retire.length) {
      for (let i = 0; i < n; i++) alpha[i] = targetAlpha(lvl[i]);
    }
  };

  const setText = (text: string) => (live.textContent = text);
  const fmt = (v: number) => `${v.toLocaleString('en')} ${v === 1 ? 'contribution' : 'contributions'} in ${year}`;

  // The total counts up from 0 like a digital counter, in step with the grains settling.
  const countUp = (from = 0) => {
    cancelAnimationFrame(counter);
    const start = performance.now(), dur = 2200 / P.speed;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / dur);
      liveText = fmt(Math.round(from + (total - from) * (1 - (1 - p) ** 3)));
      if (!hovering) setText(liveText);
      if (p < 1) counter = requestAnimationFrame(tick);
    };
    tick(start);
  };

  // The drift line's place in the graph, and which grains sit on its blowing side (and so blow away now and then).
  const lineSetup = () => {
    const L = settings.sand.line;
    const clamp = (v: number) => Math.max(-1, Math.min(1, v / 1.4));
    line.x = LM + gw * (0.5 + clamp(L.x) / 2);
    line.y = TM + gh * (0.5 - clamp(L.y) / 2);
    line.dx = Math.cos(L.a);
    line.dy = -Math.sin(L.a);
    line.nx = -Math.sin(L.a) * L.side;
    line.ny = -Math.cos(L.a) * L.side;
    const smooth = (v: number) => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v));
    for (let i = 0; i < n; i++) {
      const sd = ((hx[i] - line.x) * line.nx + (hy[i] - line.y) * line.ny) / (0.21 * gw);
      blow[i] = ph[i] / 6.283 < smooth(sd) * P.drift * 0.9 ? 1 : 0;
    }
  };

  // The grains Links joins up: one grain from each of several different days, and only days that have contributions
  // (the grains are stored by level, so everything from bucket[1] on). Two grains of the same day are never both
  // picked, so a link always runs from one day to another.
  const pickLinked = () => {
    const want = settings.sand.nTrack, lo = bucket[1], used = new Set<number>();
    linked = [];
    if (n <= lo) return;
    for (let tries = 0; linked.length < want && tries < want * 40; tries++) {
      const i = lo + Math.floor(Math.random() * (n - lo));
      if (used.has(day[i])) continue;
      used.add(day[i]);
      linked.push(i);
    }
  };

  // Squares: weeks run left to right (Sunday first), days top to bottom.
  // keep: the grains already in the air or in their squares stay where they are and are given the new layout's squares
  // to settle into (switching year), instead of starting over at home.
  const build = (keep = false) => {
    const W = box.clientWidth;
    if (!days.length || !W) return;
    firstDow = new Date(days[0][0] + 'T00:00:00Z').getUTCDay();
    cols = Math.ceil((days.length + firstDow) / 7);
    weeks = cols; // the whole year, every time
    cell = Math.max(MIN_CELL, Math.min(MAX_CELL, (W - LM + GAP) / weeks - GAP));
    col0 = 0;
    gs = Math.max(1, Math.min(1.5, cell / 6)) * (lightPaper ? 1.15 : 1);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    gw = weeks * (cell + GAP) - GAP;
    gh = 7 * (cell + GAP) - GAP;
    BM = settings.sand.marks ? 24 : 0;
    root.style.setProperty('--grid-top', `${TM}px`);
    root.style.setProperty('--grid-h', `${gh}px`);
    cw = LM + gw;
    ch = TM + gh + BM;
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const shown = days.map((d, i) => ({ d, col: Math.floor((i + firstDow) / 7), row: (i + firstDow) % 7 })).filter((c) => c.col >= col0);
    squares = shown.map((c) => ({ x: LM + (c.col - col0) * (cell + GAP), y: TM + c.row * (cell + GAP), l: c.d[2] }));
    padSquares = [];
    for (let col = col0; col < cols; col++) {
      for (let row = 0; row < 7; row++) {
        const idx = col * 7 + row - firstDow;
        if (idx < 0 || idx >= days.length) {
          padSquares.push({ x: LM + (col - col0) * (cell + GAP), y: TM + row * (cell + GAP) });
        }
      }
    }

    // Month names: where a new month starts. One that would run off the right edge (the current month, when it
    // has only just begun) is right-aligned to it; a name too close to the next one gives way.
    months = [];
    let prev = -1;
    for (let col = col0; col < cols; col++) {
      const month = +days[Math.max(0, col * 7 - firstDow)][0].slice(5, 7) - 1;
      if (month === prev) continue;
      prev = month;
      const mx = LM + (col - col0) * (cell + GAP);
      const right = mx + NAME_W > cw;
      const sx = right ? cw - NAME_W : mx;
      if (months.length && sx - months[months.length - 1].sx < NAME_W + 6) months.pop();
      months.push({ x: right ? cw : mx, sx, text: MONTH[month], right });
    }

    const pool: { x: number; y: number; vx: number; vy: number; alpha: number; ph: number }[] = [];
    if (keep) {
      for (let i = 0; i < n; i++) {
        if (alpha[i] > 0.004) pool.push({ x: x[i], y: y[i], vx: vx[i], vy: vy[i], alpha: alpha[i], ph: ph[i] });
      }
      for (const r of retire) {
        if (r.alpha > 0.004) pool.push({ x: r.x, y: r.y, vx: r.vx, vy: r.vy, alpha: r.alpha, ph: r.ph });
      }
    }
    retire = [];
    fading = false;

    n = shown.reduce((s, c) => s + GRAINS[c.d[2]], 0);
    x = new Float32Array(n); y = new Float32Array(n); vx = new Float32Array(n); vy = new Float32Array(n);
    hx = new Float32Array(n); hy = new Float32Array(n); ph = new Float32Array(n); delay = new Float32Array(n);
    wave = new Float32Array(n); rnd = new Float32Array(n); blow = new Float32Array(n); day = new Int32Array(n);
    lvl = new Uint8Array(n); alpha = new Float32Array(n);
    bucket = [0, 0, 0, 0, 0, 0];
    let k = 0;
    for (let l = 0; l < 5; l++) {
      bucket[l] = k;
      const ta = targetAlpha(l);
      for (const c of shown) {
        if (c.d[2] !== l) continue;
        const ox = LM + (c.col - col0) * (cell + GAP), oy = TM + c.row * (cell + GAP);
        for (let g = 0; g < GRAINS[l]; g++, k++) {
          hx[k] = ox + Math.random() * (cell - gs);
          hy[k] = oy + Math.random() * (cell - gs);
          ph[k] = Math.random() * 6.283;
          day[k] = c.col * 7 + c.row;
          wave[k] = (c.col - col0) * 0.012; // a soft wave from left to right
          rnd[k] = Math.random();
          lvl[k] = l;
          alpha[k] = ta;
          x[k] = hx[k];
          y[k] = hy[k];
        }
      }
    }
    bucket[5] = k;
    if (keep) {
      const M = pool.length;
      if (M >= n) {
        // Fewer commits: reuse `n` grains evenly across the old pool and dim the surplus down to none.
        const used = new Uint8Array(M);
        for (let i = 0; i < n; i++) {
          const pIdx = Math.floor(((i + 0.5) * M) / n);
          used[pIdx] = 1;
          const p = pool[pIdx];
          x[i] = p.x;
          y[i] = p.y;
          vx[i] = p.vx;
          vy[i] = p.vy;
          alpha[i] = p.alpha;
          delay[i] = rnd[i] * 0.15;
        }
        for (let j = 0; j < M; j++) {
          if (used[j]) continue;
          const p = pool[j];
          const dur = 0.45 + 0.25 * Math.random();
          retire.push({ x: p.x, y: p.y, vx: p.vx * 0.4, vy: p.vy * 0.4, alpha: p.alpha, rate: p.alpha / dur, ph: p.ph });
        }
      } else {
        // More commits: new grains start invisible (alpha 0) and undim into view as they settle;
        // existing grains realign evenly into the new layout with continuous opacity.
        for (let i = 0; i < n; i++) {
          x[i] = hx[i] + (Math.random() - 0.5) * 14;
          y[i] = hy[i] + (Math.random() - 0.5) * 14;
          vx[i] = 0;
          vy[i] = 0;
          alpha[i] = 0;
          delay[i] = rnd[i] * 0.28;
        }
        for (let j = 0; j < M; j++) {
          const nIdx = Math.floor(((j + 0.5) * n) / M);
          const p = pool[j];
          x[nIdx] = p.x;
          y[nIdx] = p.y;
          vx[nIdx] = p.vx;
          vy[nIdx] = p.vy;
          alpha[nIdx] = p.alpha;
          delay[nIdx] = rnd[nIdx] * 0.15;
        }
      }
      fading = true;
      t0 = performance.now();
    }
    total = days.reduce((s, d) => s + d[1], 0);
    summary = fmt(total);
    liveText = summary;
    if (!hovering) setText(summary);
    canvas.setAttribute('aria-label', summary);
    lineSetup();
    pickLinked();
    paint();
    // If the year is wider than the box, start at its end (the latest weeks).
    box.scrollLeft = box.scrollWidth;
  };

  // ---------- drawing ----------

  // The squares and names: still, so drawn only when something changes.
  const paintBase = () => {
    ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
    const round = (ctx as any).roundRect ? cell * 0.18 : 0;
    for (let l = 0; l < 5; l++) {
      ctx.fillStyle = `rgba(${ink},${BASE[l]})`;
      ctx.beginPath();
      for (const q of squares) {
        if (q.l !== l) continue;
        if (round) ctx.roundRect(q.x, q.y, cell, cell, round);
        else ctx.rect(q.x, q.y, cell, cell);
      }
      if (l === 0) {
        for (const q of padSquares) {
          if (round) ctx.roundRect(q.x, q.y, cell, cell, round);
          else ctx.rect(q.x, q.y, cell, cell);
        }
      }
      ctx.fill();
    }
    // Month names along the top, Mon / Wed / Fri down the side.
    ctx.fillStyle = `rgba(${mute},1)`;
    ctx.font = `800 11px ${getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim() || 'system-ui, sans-serif'}`;
    (ctx as any).letterSpacing = '1px';
    ctx.textBaseline = 'alphabetic';
    for (const m of months) {
      ctx.textAlign = m.right ? 'right' : 'left';
      ctx.fillText(m.text, m.x, TM - 6);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ['MON', 'WED', 'FRI'].forEach((name, i) => ctx.fillText(name, LM - 7, TM + (1 + i * 2) * (cell + GAP) + cell / 2));

    // Marks: ruler ticks under the grid, crosses in the corners and two small read-outs.
    if (settings.sand.marks) {
      const base = TM + gh;
      ctx.strokeStyle = `rgba(${ink},0.26)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let xx = LM + 3, i = 0; xx <= cw - 3; xx += 9, i++) {
        ctx.moveTo(xx, base + 5);
        ctx.lineTo(xx, base + 5 + (i % 5 === 0 ? 6 : 3));
      }
      for (const [cx, cy] of [[5, 5], [cw - 5, 5], [5, ch - 5], [cw - 5, ch - 5]]) {
        ctx.moveTo(cx - 4, cy);
        ctx.lineTo(cx + 4, cy);
        ctx.moveTo(cx, cy - 4);
        ctx.lineTo(cx, cy + 4);
      }
      ctx.stroke();
      ctx.fillStyle = `rgba(${mute},0.8)`;
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.fillText(`${n.toLocaleString('en')} GRAINS`, LM, ch - 3);
      ctx.textAlign = 'right';
      ctx.fillText(`DRIFT ${Math.round(settings.sand.drift)}`, cw, ch - 3);
    }
  };

  // Everything that moves, drawn with the graph's top-left corner at (ox, oy) on `g`. t: seconds on the page's
  // clock; tt: seconds since the grains began to gather; still: draw it standing still (motion off).
  const paintMotion = (g: CanvasRenderingContext2D, ox: number, oy: number, t: number, tt: number, still: boolean, cl = -Infinity, cr = Infinity) => {
    const A = settings.sand;
    const blowK = still ? 0 : Math.max(0, Math.min(1, tt * P.speed - 2.5)); // sand starts blowing once settled
    const sand = A.light ? P.light : ink; // with Light on, every grain takes the light's colour

    // The grains. A grain on the drift line's blowing side now and then lifts off along the line's normal,
    // fading as it goes, and reforms where it started.
    const lift = 40 + 80 * P.drift;
    const perGrainAlpha = !still && (fading || retire.length > 0);
    if (perGrainAlpha) {
      g.fillStyle = `rgb(${sand})`;
      for (let i = 0; i < n; i++) {
        if (ox + hx[i] < cl || ox + hx[i] > cr || alpha[i] <= 0.002) continue;
        const w = Math.sin(t * 0.9 + ph[i]) * P.wobble;
        let gx = x[i] + w, gy = y[i] - w;
        let a = alpha[i];
        if (blowK > 0 && blow[i]) {
          const T = (6 + 6 * rnd[i]) / (0.35 + P.drift);
          const phase = ((t + ph[i] * 3) / T) % 1;
          if (phase > 0.6) {
            const q = (phase - 0.6) / 0.4;
            gx += line.nx * q * q * lift * blowK;
            gy += line.ny * q * q * lift * blowK;
            a *= 1 - q * blowK;
          }
        }
        g.globalAlpha = a;
        g.fillRect(ox + gx, oy + gy, gs, gs);
      }
      for (const r of retire) {
        if (ox + r.x < cl || ox + r.x > cr || r.alpha <= 0.002) continue;
        const w = Math.sin(t * 0.9 + r.ph) * P.wobble;
        g.globalAlpha = r.alpha;
        g.fillRect(ox + r.x + w, oy + r.y - w, gs, gs);
      }
      g.globalAlpha = 1;
      if (P.trail > 0) {
        for (let l = 0; l < 5; l++) {
          g.strokeStyle = `rgba(${sand},${targetAlpha(l)})`;
          g.lineWidth = gs;
          g.beginPath();
          for (let i = bucket[l]; i < bucket[l + 1]; i++) {
            if (alpha[i] <= 0.15 || vx[i] * vx[i] + vy[i] * vy[i] < 400 || ox + hx[i] < cl || ox + hx[i] > cr) continue;
            g.moveTo(ox + x[i] - vx[i] * P.trail, oy + y[i] - vy[i] * P.trail);
            g.lineTo(ox + x[i], oy + y[i]);
          }
          g.stroke();
        }
      }
    } else {
      for (let l = 0; l < 5; l++) {
        g.fillStyle = `rgba(${sand},${targetAlpha(l)})`;
        for (let i = bucket[l]; i < bucket[l + 1]; i++) {
          if (ox + hx[i] < cl || ox + hx[i] > cr) continue; // belongs to a part of the year scrolled out of view
          const w = still ? 0 : Math.sin(t * 0.9 + ph[i]) * P.wobble;
          let gx = x[i] + w, gy = y[i] - w;
          if (blowK > 0 && blow[i]) {
            const T = (6 + 6 * rnd[i]) / (0.35 + P.drift);
            const phase = ((t + ph[i] * 3) / T) % 1;
            if (phase > 0.6) {
              const q = (phase - 0.6) / 0.4;
              gx += line.nx * q * q * lift * blowK;
              gy += line.ny * q * q * lift * blowK;
              g.globalAlpha = 1 - q * blowK;
              g.fillRect(ox + gx, oy + gy, gs, gs);
              g.globalAlpha = 1;
              continue;
            }
          }
          g.fillRect(ox + gx, oy + gy, gs, gs);
        }
        if (P.trail > 0 && !still) {
          // Trails: a grain that is moving leaves a streak behind it; settled grains stay plain dots.
          g.strokeStyle = g.fillStyle;
          g.lineWidth = gs;
          g.beginPath();
          for (let i = bucket[l]; i < bucket[l + 1]; i++) {
            if (vx[i] * vx[i] + vy[i] * vy[i] < 400 || ox + hx[i] < cl || ox + hx[i] > cr) continue;
            g.moveTo(ox + x[i] - vx[i] * P.trail, oy + y[i] - vy[i] * P.trail);
            g.lineTo(ox + x[i], oy + y[i]);
          }
          g.stroke();
        }
      }
    }

    // Scan: a thin slice of light sweeps across now and then; grains in the slice flare.
    if (A.scan && !still) {
      const sp = (t % 7) / 2.4;
      if (sp < 1) {
        const xs = LM + gw * sp;
        g.fillStyle = `rgba(${sand},1)`;
        for (let i = 0; i < n; i++) {
          if (alpha[i] > 0.15 && Math.abs(x[i] - xs) < 11) g.fillRect(ox + x[i] - 0.4, oy + y[i] - 0.4, gs * 1.9, gs * 1.9);
        }
        g.strokeStyle = `rgba(${ink},0.4)`;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(ox + xs, oy + TM - 4);
        g.lineTo(ox + xs, oy + TM + gh + 4);
        g.stroke();
      }
    }

    // Guide: the drift line, with its blowing side lightly shaded.
    if (A.guide) {
      g.save();
      g.beginPath();
      g.rect(ox + LM, oy + TM, gw, gh);
      g.clip();
      const E = cw, S = Math.max(gw, gh);
      const ax = ox + line.x - line.dx * E, ay = oy + line.y - line.dy * E, bx = ox + line.x + line.dx * E, by = oy + line.y + line.dy * E;
      g.fillStyle = `rgba(${ink},0.035)`;
      g.beginPath();
      g.moveTo(ax, ay);
      g.lineTo(bx, by);
      g.lineTo(bx + line.nx * S, by + line.ny * S);
      g.lineTo(ax + line.nx * S, ay + line.ny * S);
      g.fill();
      g.strokeStyle = `rgba(${ink},0.3)`;
      g.lineWidth = 1;
      g.setLineDash([7, 6]);
      g.beginPath();
      g.moveTo(ax, ay);
      g.lineTo(bx, by);
      g.stroke();
      g.setLineDash([]);
      g.beginPath();
      for (let d = -E; d <= E; d += 40) {
        g.moveTo(ox + line.x + line.dx * d, oy + line.y + line.dy * d);
        g.lineTo(ox + line.x + line.dx * d + line.nx * 6, oy + line.y + line.dy * d + line.ny * 6);
      }
      g.stroke();
      g.beginPath();
      g.arc(ox + line.x, oy + line.y, 3, 0, 7);
      g.stroke();
      g.restore();
    }

    // Links: each followed grain is joined to its two nearest neighbours, each from another day (no brackets or
    // read-outs: that is Track).
    if (A.links && linked.length) {
      g.strokeStyle = `rgba(${sand},0.45)`;
      g.lineWidth = 1;
      g.beginPath();
      linked.forEach((a, i) => {
        const near = linked
          .map((b, j) => ({ j, d: j === i ? 1e9 : (x[a] - x[b]) ** 2 + (y[a] - y[b]) ** 2 }))
          .sort((p, q) => p.d - q.d)
          .slice(0, 2);
        for (const m of near) {
          if (m.j <= i) continue;
          g.moveTo(ox + x[a], oy + y[a]);
          g.lineTo(ox + x[linked[m.j]], oy + y[linked[m.j]]);
        }
      });
      g.stroke();
    }

  };

  // The whole picture, standing still: used when motion is off, and for repainting after any change.
  const paint = () => {
    paintBase();
    if (!settings.motion) paintMotion(ctx, 0, 0, 0, 0, true);
  };

  const layer = () => {
    if (!settings.motion) return;
    if (!fx) {
      fx = document.createElement('canvas');
      fx.setAttribute('aria-hidden', 'true');
      fx.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9';
      document.body.appendChild(fx);
      fxc = fx.getContext('2d')!;
    }
    fx.width = Math.round(innerWidth * dpr);
    fx.height = Math.round(innerHeight * dpr);
    fxc!.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  const clearLayer = () => fxc?.clearRect(0, 0, innerWidth, innerHeight);

  // Sends every grain to where it starts from: Swarm, a random spot just past the edge of the screen; Melt, a random
  // spot just above the top of it (the grains pour down). They then fly to their squares.
  const scatter = () => {
    const r = canvas.getBoundingClientRect();
    const w = innerWidth, h = innerHeight, out = 30, melt = settings.sand.melt === 1;
    for (let i = 0; i < n; i++) {
      const side = melt ? 0 : Math.floor(Math.random() * 4);
      const ex = side === 0 ? Math.random() * w : side === 1 ? w + out : side === 2 ? Math.random() * w : -out;
      const ey = side === 0 ? -out - (melt ? Math.random() * h * 0.4 : 0) : side === 1 ? Math.random() * h : side === 2 ? h + out : Math.random() * h;
      x[i] = ex - r.left;
      y[i] = ey - r.top;
      vx[i] = vy[i] = 0;
      delay[i] = wave[i] + rnd[i] * P.hang * 0.35;
    }
    t0 = performance.now();
  };

  const step = (now: number) => {
    raf = 0;
    const dt = Math.min(0.033, (now - last) / 1000) * P.speed;
    last = now;
    const t = (now - t0) / 1000;
    const R2 = P.radius * P.radius;
    let stillFading = false;
    for (let i = 0; i < n; i++) {
      if (t * P.speed < delay[i]) {
        if (fading) stillFading = true;
        continue; // not started yet: hangs in the air
      }
      const dx = x[i] - px, dy = y[i] - py, d2 = dx * dx + dy * dy;
      if (d2 < R2 && d2 > 0.01) {
        const d = Math.sqrt(d2), f = 1 - d / P.radius;
        vx[i] += (dx / d) * f * P.force * dt;
        vy[i] += (dy / d) * f * P.force * dt;
      }
      vx[i] += ((hx[i] - x[i]) * 7 - vx[i] * 5.3) * dt; // a soft, well-damped spring: the long flight in settles without bouncing
      vy[i] += ((hy[i] - y[i]) * 7 - vy[i] * 5.3) * dt;
      x[i] += vx[i] * dt;
      y[i] += vy[i] * dt;
      if (fading) {
        const ta = targetAlpha(lvl[i]);
        const diff = ta - alpha[i];
        if (Math.abs(diff) <= 0.004) alpha[i] = ta;
        else {
          alpha[i] += diff * Math.min(1, dt * 6);
          stillFading = true;
        }
      }
    }
    for (let j = retire.length - 1; j >= 0; j--) {
      const r = retire[j];
      const dx = r.x - px, dy = r.y - py, d2 = dx * dx + dy * dy;
      if (d2 < R2 && d2 > 0.01) {
        const d = Math.sqrt(d2), f = 1 - d / P.radius;
        r.vx += (dx / d) * f * P.force * dt;
        r.vy += (dy / d) * f * P.force * dt;
      }
      r.vx -= r.vx * Math.min(1, 5 * dt);
      r.vy -= r.vy * Math.min(1, 5 * dt);
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.alpha = Math.max(0, r.alpha - Math.max(r.rate * 0.6, r.alpha * 4.2) * dt);
      if (r.alpha <= 0.002) retire.splice(j, 1);
    }
    fading = stillFading;

    const r = canvas.getBoundingClientRect();
    fxc!.clearRect(0, 0, innerWidth, innerHeight);
    const view = box.getBoundingClientRect(); // grains of squares scrolled out of the box are not drawn
    paintMotion(fxc!, r.left, r.top, now / 1000, t, false, view.left - 2, view.right + 2);
    // The grains keep flying even if you scroll past the graph, until they have settled; only then does the loop stop
    // (and start again when the graph is next on screen).
    if (visible || fading || retire.length > 0 || t < (P.hang * 0.35 + 3.5) / P.speed) raf = requestAnimationFrame(step);
    else clearLayer();
  };

  const run = () => {
    if (!raf && armed && (visible || fading || retire.length > 0 || (performance.now() - t0) / 1000 < (P.hang * 0.35 + 3.5) / P.speed)) {
      last = performance.now();
      raf = requestAnimationFrame(step);
    }
  };

  // Pointer: blows grains aside, and the readout names the day under it.
  const dayAt = (cx: number, cy: number) => {
    if (cx < LM) return undefined;
    const col = Math.floor((cx - LM) / (cell + GAP)) + col0, row = Math.floor((cy - TM) / (cell + GAP));
    if (col < col0 || col >= cols || row < 0 || row >= 7) return undefined;
    const idx = col * 7 + row - firstDow;
    return idx >= 0 && idx < days.length ? days[idx] : undefined;
  };
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    px = e.clientX - r.left;
    py = e.clientY - r.top;
    const d = dayAt(px, py);
    hovering = !!d;
    if (d) {
      const when = new Date(d[0] + 'T00:00:00Z').toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
      setText(`${d[1]} ${d[1] === 1 ? 'contribution' : 'contributions'} · ${when}`);
    } else {
      setText(liveText);
    }
  });
  canvas.addEventListener('pointerleave', () => {
    px = py = -1e4;
    hovering = false;
    setText(liveText);
  });

  // Brings the grains in (or, with motion off, just shows the finished picture).
  const gather = () => {
    if (!days.length) return;
    if (!settings.motion) return paint();
    scatter();
    countUp();
    armed = true;
    run();
  };

  new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !started) {
        started = true;
        // If you have scrolled away while the fresh numbers were coming, the grains fly in when you get back.
        Promise.race([freshReady, new Promise((r) => setTimeout(r, 8000))]).then(() => (visible ? gather() : (waiting = true)));
      } else if (visible && waiting) {
        waiting = false;
        gather();
      } else if (visible && settings.motion) run();
    },
    { threshold: 0.3 },
  ).observe(box);

  // Rebuilt in place when the width changes (phone turned, window resized): no second gather.
  let lastW = box.clientWidth;
  new ResizeObserver(() => {
    if (box.clientWidth === lastW) return;
    lastW = box.clientWidth;
    build();
    layer();
  }).observe(box);

  // Light/dark switch is a data-theme change on <html>.
  new MutationObserver(() => {
    rgb();
    paint();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  addEventListener('pageshow', (e) => {
    // Back from the Settings page can restore this page as it was left; pick up whatever was changed meanwhile.
    if (!e.persisted) return;
    try {
      const saved = JSON.parse(localStorage.getItem('portfolio-settings') || '{}').sand;
      if (saved) Object.assign(settings.sand, saved);
    } catch {}
    readSand();
    if (days.length) {
      build();
      if (started) gather();
    }
  });

  rgb();
  document.fonts?.ready.then(() => days.length && paint()); // redraw the names once the font is in
  if (days.length) {
    cache.set(year, days);
    build();
  } else root.hidden = true;
  layer();
  addEventListener('resize', layer);

  // The years beside the graph. Three show; the arrow below opens a floating pop-down with all years.
  const yearBtns = [...root.querySelectorAll<HTMLButtonElement>('[data-year-btn]')];
  const yearsBox = root.querySelector<HTMLElement>('[data-years]');
  const yearsToggle = root.querySelector<HTMLButtonElement>('[data-years-toggle]');
  const yearsMenu = root.querySelector<HTMLElement>('[data-years-menu]');
  const menuBtns = yearsMenu ? [...yearsMenu.querySelectorAll<HTMLButtonElement>('[data-year-btn]')] : [];
  const setMenuOpen = (open: boolean) => {
    if (!yearsToggle || !yearsMenu) return;
    yearsToggle.setAttribute('aria-expanded', String(open));
    yearsToggle.setAttribute('aria-label', open ? 'Close older years' : 'Show older years');
    yearsMenu.setAttribute('aria-hidden', String(!open));
    if (open) yearsMenu.setAttribute('data-open', 'true');
    else yearsMenu.removeAttribute('data-open');
    menuBtns.forEach((b) => (b.tabIndex = open ? 0 : -1));
  };
  if (yearsToggle && yearsMenu) {
    yearsToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      setMenuOpen(yearsToggle.getAttribute('aria-expanded') !== 'true');
    });
    document.addEventListener('pointerdown', (e) => {
      if (yearsToggle.getAttribute('aria-expanded') === 'true' && !yearsBox?.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && yearsToggle.getAttribute('aria-expanded') === 'true') {
        setMenuOpen(false);
        yearsToggle.focus();
      }
    });
  }
  const mark = (y: number) => yearBtns.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.yearBtn) === y)));
  let picking = 0; // the latest pick, so a slow answer to an earlier one is ignored
  let pendingYear: number | null = null;
  const pick = async (y: number) => {
    if (y === pendingYear) return;
    if (y === year) {
      if (pendingYear === null) return;
      picking++;
      pendingYear = null;
      mark(year);
      hovering = false;
      setText(liveText);
      return;
    }
    const mine = ++picking;
    pendingYear = y;
    mark(y);
    let data = cache.get(y);
    if (!data) {
      hovering = false;
      setText(`Loading ${y}…`);
      try {
        const res = await fetch(`${root.dataset.url}?y=${y}`, { cache: 'no-store' });
        data = clipFuture((await res.json()).contributions.map((d: any) => [d.date, d.count, d.level]) as Day[]);
        cache.set(y, data);
      } catch {
        if (mine === picking) {
          pendingYear = null;
          mark(year);
          setText(liveText);
        }
        return;
      }
    }
    if (mine !== picking) return;
    pendingYear = null;
    const was = total;
    year = y;
    days = data;
    if (armed && settings.motion) {
      // Already gathered once: the grains stay and realign into this year's squares; no second flight from the edges.
      build(true);
      countUp(was);
      run();
    } else {
      build();
      if (started) gather();
    }
  };
  yearBtns.forEach((b) =>
    b.addEventListener('click', () => {
      setMenuOpen(false);
      pick(Number(b.dataset.yearBtn));
    }),
  );

  // Fresh copy. If it differs from the build snapshot it replaces it: normally before the grains start (they wait
  // for it, see the observer above); if it arrives later, the gathered grains realign inside the graph.
  const initialYear = year;
  const initialPicking = picking;
  const freshReady = fetch(`${root.dataset.url}?y=${initialYear}`, { cache: 'no-store' })
    .then((r) => r.json())
    .then((data) => {
      const fresh: Day[] = clipFuture(data.contributions.map((d: any) => [d.date, d.count, d.level]));
      if (year !== initialYear || pendingYear !== null || picking !== initialPicking) return;
      cache.set(initialYear, fresh);
      if (JSON.stringify(fresh) === JSON.stringify(days)) return;
      const was = total;
      days = fresh;
      root.hidden = false;
      lastW = box.clientWidth;
      if (armed && settings.motion) {
        build(true);
        countUp(was);
        run();
      } else build();
    })
    .catch(() => {});
}
