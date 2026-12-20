/* The Settings page: all the knobs for the sand, and a picture to try them on. The sand itself is
   src/scripts/sand-engine.js, the same engine that draws every picture on the site, so a knob moved here
   changes the pictures everywhere. Copied from github.com/Naveen77qwerty/Particle-Study and fitted into the
   portfolio; changes from the original page are marked "PORTFOLIO". */
import { createSandEngine, sample, LIGHTS } from './sand-engine.js';

const $ = id => document.getElementById(id) || document.createElement('i');   // PORTFOLIO: controls this page does not have become throw-away elements
const stage = document.querySelector('[data-stage]'), root = document.documentElement;
const glc = $('gl'), hud = $('hud');
const coarse = matchMedia('(pointer: coarse)').matches;
function fail(msg) { const el = $('err'); el.style.display = 'grid'; el.style.zIndex = 50; el.style.background = 'rgba(0,0,0,.85)'; el.style.color = '#f1eee6';
  el.innerHTML = 'THE SAND COULD NOT START ON THIS BROWSER<br><br><span style="font-size:12px;opacity:.75">' + String(msg).replace(/[<>&]/g, '').slice(0, 300) + '</span>'; }
addEventListener('error', e => { if (!/ResizeObserver/.test(e.message || '')) fail(e.message || 'script error'); });
addEventListener('unhandledrejection', e => fail((e.reason && e.reason.message) || e.reason || 'promise error'));

let settingsReady = false;   // PORTFOLIO: false while the saved settings are being put back, so that is not mistaken for a change
function markChanged() { if (settingsReady) { try { sessionStorage.setItem('portfolio-changed', '1'); } catch (e) {} } }   // read by src/scripts/notify.ts on the page you go back to

let lineHover = false, lDrag = null, lineGlow = 0;
const E = createSandEngine({
  canvas: glc, hud, host: stage, interactive: true, paperClass: true, height: coarse ? 256 : 512,
  onMeta: html => { $('meta').innerHTML = html; },
  onFail: fail,
  onPicked: () => thumbs(),
  // the drift line's own badge brightens while it is being pointed at or dragged
  lineGlow: () => (lineGlow = Math.max(lineHover || lDrag ? 1 : 0, lineGlow - 0.012)),
});
const { S, U, LINE } = E;
Object.assign(LINE, window.__settings.sand.line);   // PORTFOLIO: remembered between visits
let preferredTrackCount = window.__settings.sand.nTrack;
let preferredTrails = window.__settings.sand.trails;
$('meta').innerHTML = `WEIGHING THE SAND<br>${E.total.toLocaleString('en-US')} POINTS`;

/* PORTFOLIO: scrolling over the picture scrolls the page; zoom is for full screen */
document.addEventListener('fullscreenchange', () => { E.controls.enableZoom = document.fullscreenElement === stage; });

/* ---------- the drift line's widget ---------- */
const lc = $('line'), lx = lc.getContext('2d');
function lineSync() {
  lineGlow = 1;
  E.setLine({});
  window.__settings.sand.line = { x: LINE.x, y: LINE.y, a: LINE.a, side: LINE.side }; if (settingsReady) saveSand();   // PORTFOLIO: remembered, and flagged as a change
  const dx = Math.cos(LINE.a), dy = Math.sin(LINE.a);
  const d = Math.min(devicePixelRatio, 2); lc.width = 52 * d; lc.height = 52 * d; lx.setTransform(d, 0, 0, d, 0, 0);
  const sc = 52 / 2.8, cx = 26 + LINE.x * sc, cy = 26 - LINE.y * sc, ex = dx * 60, ey = -dy * 60;
  const nx = -dy * LINE.side, ny = -(dx * LINE.side);
  lx.clearRect(0, 0, 52, 52);
  lx.fillStyle = S.white ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.12)';
  lx.beginPath(); lx.moveTo(cx - ex, cy - ey); lx.lineTo(cx + ex, cy + ey); lx.lineTo(cx + ex + nx * 90, cy + ey + ny * 90); lx.lineTo(cx - ex + nx * 90, cy - ey + ny * 90); lx.fill();
  lx.strokeStyle = S.white ? '#121214' : '#e9e8e4'; lx.lineWidth = 1;
  lx.beginPath(); lx.moveTo(cx - ex, cy - ey); lx.lineTo(cx + ex, cy + ey); lx.stroke();
  lx.beginPath(); lx.arc(cx, cy, 3, 0, 7); lx.stroke();
  lx.fillStyle = lx.strokeStyle; lx.beginPath(); lx.arc(cx + nx * 9, cy + ny * 9, 1.6, 0, 7); lx.fill();
}
function lpos(e) { const r = lc.getBoundingClientRect(); return { x: (e.clientX - r.left - 26) / (52 / 2.8), y: -(e.clientY - r.top - 26) / (52 / 2.8) }; }
lc.addEventListener('pointerdown', e => {
  const p = lpos(e), dx = Math.cos(LINE.a), dy = Math.sin(LINE.a), rx = p.x - LINE.x, ry = p.y - LINE.y;
  const along = rx * dx + ry * dy, across = -rx * dy + ry * dx;
  if (Math.hypot(rx, ry) < 0.35) lDrag = 'move';
  else if (Math.abs(across) < 0.22) lDrag = 'turn';
  else { LINE.side = across * 1 > 0 ? 1 : -1; lDrag = null; lineSync(); return; }
  lc.setPointerCapture(e.pointerId);
});
lc.addEventListener('pointermove', e => {
  if (!lDrag) return; const p = lpos(e);
  if (lDrag === 'move') { LINE.x = Math.max(-1.3, Math.min(1.3, p.x)); LINE.y = Math.max(-1.3, Math.min(1.3, p.y)); }
  else LINE.a = Math.atan2(p.y - LINE.y, p.x - LINE.x);
  lineSync();
});
lc.addEventListener('pointerup', () => { lDrag = null; });
lc.addEventListener('pointerenter', () => { lineHover = true; }); lc.addEventListener('pointerleave', () => { lineHover = false; });
lc.addEventListener('focus', () => { lineHover = true; }); lc.addEventListener('blur', () => { lineHover = false; });
lc.addEventListener('keydown', e => {
  const k = e.key; let used = true;
  if (k === 'ArrowLeft') LINE.a += 0.06; else if (k === 'ArrowRight') LINE.a -= 0.06;
  else if (k === 'ArrowUp' || k === 'ArrowDown') { const s = k === 'ArrowUp' ? 0.05 : -0.05; LINE.x += -Math.sin(LINE.a) * s; LINE.y += Math.cos(LINE.a) * s; }
  else if (k === 'f' || k === 'F') LINE.side *= -1; else used = false;
  if (used) { e.preventDefault(); e.stopPropagation(); lineSync(); }
});

addEventListener('resize', E.size);
new ResizeObserver(E.size).observe(stage);

/* ---------- pictures rail ---------- */
let ownPics = false;
function thumbs() {
  const nav = $('pics'); nav.innerHTML = '';
  E.pictures.forEach((src, i) => {
    const b = document.createElement('button'); b.className = 'pic'; b.type = 'button'; b.setAttribute('aria-pressed', String(i === S.pic)); b.setAttribute('aria-label', `Picture ${i + 1}`); b.dataset.tip = `Picture ${i + 1}|${i === S.pic ? 'This is the picture showing now.' : 'Gathers the sand into this picture.'}`;
    const c = document.createElement('canvas'); c.width = c.height = 84; const x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, 84, 84); const s = Math.max(84 / src.width, 84 / src.height) * 0.9;
    x.drawImage(src, (84 - src.width * s) / 2, (84 - src.height * s) / 2, src.width * s, src.height * s);
    const n = document.createElement('i'); n.textContent = String(i + 1);
    b.append(c, n); b.addEventListener('click', () => { if (i !== S.pic) E.setPic(i, true); }); nav.appendChild(b);
  });
  { const a = document.createElement('button'); a.className = 'add'; a.type = 'button'; a.textContent = '+'; a.setAttribute('aria-label', 'Add pictures'); a.dataset.tip = 'Add pictures|Choose any number of your own images. The first ones replace these; after that they are added to the rail. You can also drop them anywhere on the page.'; a.addEventListener('click', () => $('pick').click()); nav.appendChild(a); }
}

async function loadFiles(files) {
  const list = [...files].filter(f => /^image\//.test(f.type)); if (!list.length) return;
  $('meta').innerHTML = `WEIGHING YOUR PICTURES<br>${E.total.toLocaleString('en-US')} POINTS`;
  const imgs = []; for (const f of list) { try { imgs.push(await createImageBitmap(f)); } catch (e) {} }
  if (!imgs.length) { E.meta(); return; }
  await new Promise(r => setTimeout(r, 30));
  const first = ownPics ? E.pictures.length : 0;
  E.setPictures(ownPics ? E.pictures.concat(imgs) : imgs, first, true); ownPics = true;
}

/* ---------- controls ---------- */
function next() { E.setPic((S.pic + 1) % E.count, true); }
$('next').addEventListener('click', next);
$('addb').addEventListener('click', () => $('pick').click());
$('pick').addEventListener('change', e => { loadFiles(e.target.files); e.target.value = ''; });
function toggleLight() { S.light = !S.light; $('light').setAttribute('aria-pressed', String(S.light)); E.meta(); }
$('light').addEventListener('click', toggleLight);
addEventListener('keydown', e => {   // PORTFOLIO: keys never steal the page's own scrolling and button presses
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement || e.target === lc || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'Space' && document.fullscreenElement === stage) { e.preventDefault(); next(); }
  else if (e.key === 's' || e.key === 'S') toggleLight();
});
function owDim() { $('owRow').classList.toggle('dim', !S.white); }
function setPaper(white, fromSystem) { S.white = white; if (S.trueWhite) E.reweigh(); E.paint(); lineSync(); owDim(); siteTheme(white, fromSystem); }
$('paper').addEventListener('click', () => setPaper(!S.white));
/* PORTFOLIO: full screen shows just the picture's box */
$('full').addEventListener('click', async () => {
  try { if (document.fullscreenElement) await document.exitFullscreen(); else await stage.requestFullscreen(); }
  catch (e) { note('THIS BROWSER BLOCKED FULL SCREEN'); }
});
$('cbtn').addEventListener('click', () => { const c = $('credits'); c.style.display = c.style.display === 'block' ? 'none' : 'block'; });
const speedOf = v => 0.1 * Math.pow(15, v), fadeOf = v => 0.3 * Math.pow(0.02, v);
const sl = { sDrift: v => U.uDrift.value = v, sSplash: v => U.uSplash.value = v, sGather: v => U.uHang.value = 0.15 + Math.pow(1 - v, 1.6) * 5.5, sDepth: v => U.uDepth.value = v * 0.75,
  sSpeed: v => S.speed = speedOf(v), sTrail: v => S.fade = fadeOf(v) };
function setDraw(k, v) { S[k] = v; if (k in window.__settings.sand) { window.__settings.sand[k] = v; if (k === 'trails') preferredTrails = v; saveSand(); } if (k === 'scan' && v) E.restartScan(); const b = document.querySelector(`[data-d="${k}"]`); if (b) b.setAttribute('aria-pressed', String(v)); E.clear(); }
/* PORTFOLIO: the sand sliders are remembered, and the pictures on the other pages read the same values */
const SAND = { sDrift: 'drift', sSplash: 'splash', sGather: 'gather', sDepth: 'depth', sSpeed: 'speed', sTrail: 'trail' };
function saveSand() { try { localStorage.setItem('portfolio-settings', JSON.stringify(window.__settings)); } catch (e) {} markChanged(); }
for (const id in SAND) $(id).value = window.__settings.sand[SAND[id]];
for (const id in sl) { const el = $(id); sl[id](el.value / 100); el.addEventListener('input', () => {
  sl[id](el.value / 100);
  if (SAND[id]) { window.__settings.sand[SAND[id]] = +el.value; saveSand(); }
  if (id === 'sTrail' && !S.trails) setDraw('trails', true);
}); }
document.querySelectorAll('[data-d]').forEach(b => b.addEventListener('click', () => setDraw(b.dataset.d, !S[b.dataset.d])));
document.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => { S.nTrack = preferredTrackCount = +b.dataset.t; document.querySelectorAll('[data-t]').forEach(o => o.setAttribute('aria-pressed', String(o === b))); E.pickTrackers(); }));
document.querySelectorAll('[data-tr]').forEach(b => b.addEventListener('click', () => { U.uMelt.value = +b.dataset.tr; E.replay(); document.querySelectorAll('[data-tr]').forEach(o => o.setAttribute('aria-pressed', String(o === b))); }));
document.querySelectorAll('[data-ow]').forEach(b => b.addEventListener('click', () => {
  const t = b.dataset.ow === 'true'; document.querySelectorAll('[data-ow]').forEach(o => o.setAttribute('aria-pressed', String(o === b)));
  window.__settings.sand.trueWhite = t; saveSand();   // PORTFOLIO
  const changed = t !== S.trueWhite; S.trueWhite = t;
  if (!S.white) { setPaper(true); note('SWITCHED TO WHITE PAPER · THIS SETTING ONLY SHOWS ON WHITE'); }
  else if (changed) E.reweigh();
}));
const lightsRow = $('lights');
function swatches() {
  lightsRow.querySelectorAll('.sw').forEach(s => s.setAttribute('aria-pressed', String(s.dataset.c === S.lightCol)));
  E.setLightColour(S.lightCol);
}
LIGHTS.forEach(([name, c]) => {
  const b = document.createElement('button'); b.className = 'sw'; b.type = 'button'; b.dataset.c = c; b.style.background = c; b.setAttribute('aria-label', name); b.dataset.tip = `Light colour: ${name}|Makes the light ${name.toLowerCase()} and switches it on.`;
  b.addEventListener('click', () => { S.lightCol = c; swatches(); if (!S.light) toggleLight(); }); lightsRow.appendChild(b);
});
const cu = document.createElement('label'); cu.className = 'cust'; cu.dataset.tip = 'Any colour|Pick any colour you like for the light. This also switches the light on.';
const ci = document.createElement('input'); ci.type = 'color'; ci.value = '#ffe9c4'; ci.setAttribute('aria-label', 'Any colour for the light');
ci.addEventListener('input', () => { S.lightCol = ci.value; swatches(); if (!S.light) toggleLight(); }); cu.appendChild(ci); lightsRow.appendChild(cu);

addEventListener('dragover', e => { e.preventDefault(); $('drop').style.display = 'grid'; });
addEventListener('dragleave', e => { if (!e.relatedTarget) $('drop').style.display = 'none'; });
addEventListener('drop', e => { e.preventDefault(); $('drop').style.display = 'none'; if (e.dataTransfer && e.dataTransfer.files) loadFiles(e.dataTransfer.files); });

/* ---------- hiding the controls (H), also the fallback for blocked full screen ---------- */
let noteTimer = 0;
function note(t) { const n = $('note'); n.textContent = t; n.classList.add('on'); clearTimeout(noteTimer); noteTimer = setTimeout(() => n.classList.remove('on'), 3800); }
function setClean(on) { document.documentElement.classList.toggle('clean', on); if (on) note('CONTROLS HIDDEN · PRESS H OR ESC, OR CLICK SHOW CONTROLS, TO BRING THEM BACK'); }
$('show').addEventListener('click', () => setClean(false));

/* ---------- start ---------- */
E.size(); lineSync();
const fontReady = document.fonts ? document.fonts.load('800 300px "Urbanist Variable"').catch(() => {}) : Promise.resolve();
let started = false;
const go = () => { if (started) return; started = true;
  setTimeout(() => { if (E.start()) { swatches(); owDim(); } }, 20);
};
fontReady.finally(go); setTimeout(go, 1500);


/* ---------- PORTFOLIO: the rest of the Settings page ---------- */
const site = window.__settings;
const saveSite = () => { try { localStorage.setItem('portfolio-settings', JSON.stringify(site)); } catch (e) {} markChanged(); };
const markGroup = (sel, key, value) => document.querySelectorAll(sel).forEach(b => b.setAttribute('aria-pressed', String(b.dataset[key] === value)));
const rangeFill = el => el.style.setProperty('--p', `${(el.value - el.min) / (el.max - el.min) * 100}%`);

/* paper is the site's theme: switching it here switches the whole site, and the other way round */
const themeChoice = () => site.themePinned ? site.theme : 'system';
function siteTheme(white, fromSystem) { if (!fromSystem) site.themePinned = true; site.theme = white ? 'light' : 'dark'; root.dataset.theme = site.theme; saveSite(); markGroup('[data-theme-btn]', 'themeBtn', themeChoice()); }
markGroup('[data-theme-btn]', 'themeBtn', themeChoice());
const systemLight = matchMedia('(prefers-color-scheme: light)');
systemLight.addEventListener('change', e => { if (!site.themePinned) setPaper(e.matches, true); });
document.querySelectorAll('[data-theme-btn]').forEach(b => b.addEventListener('click', () => {
  if (b.dataset.themeBtn === 'system') { site.themePinned = false; setPaper(systemLight.matches, true); }
  else setPaper(b.dataset.themeBtn === 'light');
}));

/* the text reveal on the site's other pages */
markGroup('[data-motion-btn]', 'motionBtn', site.motion ? 'on' : 'off');
document.querySelectorAll('[data-motion-btn]').forEach(b => b.addEventListener('click', () => { site.motion = b.dataset.motionBtn === 'on'; saveSite(); markGroup('[data-motion-btn]', 'motionBtn', b.dataset.motionBtn); }));
{
  const el = document.querySelector('[data-site-speed]'), out = document.querySelector('[data-out="reveal"]');
  el.value = site.speed;
  const paintReveal = () => { rangeFill(el); out.textContent = `${(+el.value).toFixed(2).replace(/0$/, '')}×`; };
  paintReveal(); el.addEventListener('input', () => { site.speed = +el.value; saveSite(); paintReveal(); });
}

/* slider read-outs */
const READOUT = { sDrift: v => String(v), sSplash: v => String(v), sGather: v => String(v), sDepth: v => String(v), sSpeed: v => `${speedOf(v / 100).toFixed(2)}×`, sTrail: v => `${(3 / -Math.log(1 - fadeOf(v / 100)) / 60).toFixed(1)} s` };
for (const id in READOUT) {
  const el = $(id), out = document.querySelector(`[data-out="${id}"]`);
  const paintOut = () => { rangeFill(el); out.textContent = READOUT[id](+el.value); };
  paintOut(); el.addEventListener('input', paintOut);
}

/* small extras: replay the trip, back to the standard picture, flip the drift line's side */
$('replay').addEventListener('click', () => E.replay());
$('reset').addEventListener('click', () => { ownPics = false; E.setPictures([sample()], 0, true); });
$('flip').addEventListener('click', () => { LINE.side *= -1; lineSync(); });

/* hover or focus any control to read what it does, in the hint line under the picture */
{
  const hint = document.querySelector('[data-hint]'), rail = document.querySelector('[data-rail]');
  const idle = matchMedia('(hover: none)').matches ? 'Touch to stir · tap to scatter · drag sideways to turn' : 'Move to stir · click to scatter · drag to turn · full screen to zoom';
  hint.textContent = idle;
  const say = t => { const el = t && t.closest && t.closest('[data-tip]'); if (!el) return; const [name, body] = el.dataset.tip.split('|'); hint.textContent = `${name} · ${body}`; };
  rail.addEventListener('pointerover', e => say(e.target));
  rail.addEventListener('focusin', e => say(e.target));
  rail.addEventListener('pointerleave', () => { hint.textContent = idle; });
}

/* PORTFOLIO: every other sand control is remembered too (the pictures on the other pages read the same values);
   from here on, a saved change is flagged so the page you go back to can say so */
{
  const sand = window.__settings.sand;
  for (const k of ['track', 'links', 'scan', 'marks', 'guide', 'trails']) if (sand[k] !== S[k]) setDraw(k, sand[k]);
  document.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => { sand.nTrack = +b.dataset.t; saveSand(); }));
  if (sand.nTrack !== S.nTrack) document.querySelector(`[data-t="${sand.nTrack}"]`).click();
  document.querySelectorAll('[data-tr]').forEach(b => b.addEventListener('click', () => { sand.melt = +b.dataset.tr; saveSand(); }));
  if (sand.trueWhite) { S.trueWhite = true; document.querySelectorAll('[data-ow]').forEach(o => o.setAttribute('aria-pressed', String(o.dataset.ow === 'true'))); if (S.white) E.reweigh(); }
  if (sand.melt) { U.uMelt.value = 1; markGroup('[data-tr]', 'tr', '1'); }
  S.lightCol = sand.lightCol; ci.value = sand.lightCol; swatches();
  if (sand.light && !S.light) toggleLight();
  const keepLight = () => { sand.light = S.light; sand.lightCol = S.lightCol; saveSand(); };
  $('light').addEventListener('click', keepLight);
  lightsRow.addEventListener('click', keepLight);
  lightsRow.addEventListener('input', keepLight);

  settingsReady = true;
}

const setWidthLimits = () => {
  const enabled = document.documentElement.clientWidth >= 1280;
  const dense = document.querySelector('[data-t="40"]');
  const trails = document.querySelector('[data-d="trails"]');
  const trailSlider = $('sTrail');
  for (const control of [dense, trails, trailSlider]) {
    if (!control) continue;
    control.disabled = !enabled;
    control.title = enabled ? '' : 'Available on wide screens (1280 px and above).';
  }
  const sand = window.__settings.sand;
  const trackCount = enabled ? preferredTrackCount : 11;
  if (S.nTrack !== trackCount) { S.nTrack = trackCount; E.pickTrackers(); }
  document.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.t === trackCount)));
  const trailsOn = enabled && preferredTrails;
  if (S.trails !== trailsOn) { S.trails = trailsOn; E.clear(); }
  trails?.setAttribute('aria-pressed', String(trailsOn));
};
setWidthLimits();
addEventListener('resize', setWidthLimits);
window.visualViewport?.addEventListener('resize', setWidthLimits);
