/* Every picture on the site, drawn as sand by the same engine as the Settings page (src/scripts/sand-engine.js),
   so every control there changes the pictures here too.

   One cloud for the whole page. The canvas is fixed behind the words, and the picture sits in the block that is
   most on screen: scroll from one block to the next and the grains fly across and settle into the next picture,
   which is what changing picture does on the Settings page. Where words are, the grains and the rulers give way,
   so nothing on the page gets harder to read. */
import { createSandEngine } from './sand-engine.js';

type Crop = [number, number, number?, number?];
type Mark = { el: HTMLElement; key: string; src: string; crop: Crop | null; strength: number; pic: number; alternatePics?: number[] };

const settings = () => (window as any).__settings as { motion: boolean; sand: Record<string, any> };
// A block can be given a whole folder of pictures. Which one it is, is decided here, once, as the page loads:
// come back to the page and the sand settles into a different one.
const pickSrc = (el: HTMLElement) => {
  const all = el.dataset.srcs?.split('|').filter(Boolean);
  return all?.length ? all[Math.floor(Math.random() * all.length)] : el.dataset.src!;
};
const marks: Mark[] = [...document.querySelectorAll<HTMLElement>('[data-sand]')].map((el) => {
  const crop = el.dataset.phoneCrop ? (el.dataset.phoneCrop.split(',').map(Number) as Crop) : null;
  return { el, key: '', src: pickSrc(el), crop, strength: Number(el.dataset.strength || 1), pic: 0 };
});

// how much of the screen this block fills: the picture goes to whichever block is winning
const onScreen = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) * (r.width > 0 ? 1 : 0);
};

async function load(src: string, crop: Crop | null) {
  const img = new Image();
  img.src = src;
  await img.decode();
  if (!crop) return img;
  const [x, w, y = 0, h = 1] = crop;
  const sx = Math.round(img.naturalWidth * x), sw = Math.max(4, Math.round(img.naturalWidth * w));
  const sy = Math.round(img.naturalHeight * y), sh = Math.max(4, Math.round(img.naturalHeight * h));
  const c = document.createElement('canvas');
  c.width = sw; c.height = sh;
  c.getContext('2d')!.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  return c;
}

async function start(marks: Mark[]) {
  const root = document.documentElement;
  const narrow = innerWidth < 700;

  // turning the picture by hand is for a mouse: on a touch screen a drag is the page scrolling
  const turnable = matchMedia('(pointer: fine)').matches;

  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = 'position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden';
  const gl = document.createElement('canvas'), hud = document.createElement('canvas');
  for (const c of [gl, hud]) { c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'; layer.append(c); }
  document.body.prepend(layer);

  // two blocks showing the same picture are the same picture: it is weighed once, and no grain travels between them
  const wanted: { src: string; crop: Crop | null }[] = [];
  for (const m of marks) {
    m.key = `${m.src}|${narrow && m.crop ? m.crop.join(',') : ''}`;
    let i = wanted.findIndex((w, j) => `${w.src}|${narrow && w.crop ? w.crop.join(',') : ''}` === m.key);
    if (i < 0) { i = wanted.length; wanted.push({ src: m.src, crop: narrow ? m.crop : null }); }
    m.pic = i;
    m.alternatePics = (m.el.dataset.sandAlternateSrcs?.split('|').filter(Boolean) ?? []).map((src) => {
      wanted.push({ src, crop: null });
      return wanted.length - 1;
    });
  }
  const pictures = await Promise.all(wanted.map((w) => load(w.src, w.crop)));

  let active = marks[0];

  /* The About picture forms as it comes into view. The grains stop drifting, flatten, and close up until
     they form the photograph. The trackers withdraw as focus goes from 0 (sand) to 1 (photograph). */
  const focusSection = active.el.hasAttribute('data-original-on-focus') ? active.el.closest<HTMLElement>('#about') : null;
  const photoToggle = focusSection?.querySelector<HTMLButtonElement>('#about-photo-toggle');
  const originalPhoto = photoToggle?.querySelector('span');
  let lastPhotoTransform = '';
  let lastPhotoClip = '';
  let restProgress = 0;
  if (focusSection) {
    const photo = active.el;
    layer.style.transition = 'opacity 0ms ease-in-out';
    const syncOpacity = () => {
      layer.style.transitionDuration = photo.dataset.sandOriginalFade ?? '0ms';
      layer.style.opacity = photo.hasAttribute('data-sand-original-visible') ? '0' : '1';
    };
    new MutationObserver(syncOpacity).observe(photo, { attributes: true, attributeFilter: ['data-sand-original-fade', 'data-sand-original-visible'] });
    syncOpacity();
  }
  let focus = settings().motion ? 0 : 1;
  let baseDrift = 0, baseSplash = 0, baseHang = 0, baseDepth = 0;   // where the Settings page left the sand
  const ease = (t: number) => t * t * (3 - 2 * t);
  const span = (t: number, a: number, b: number) => ease(Math.min(1, Math.max(0, (t - a) / (b - a))));
  /* There are 524,288 grains and, at this screen's pixel ratio, about 131,000 pixels in the frame: four grains
     to a pixel. So a grain drawn large is what blurs the picture, not what sharpens it. These are sized just
     past one pixel, enough to close the gaps the weighted sampling leaves and no more, and `flat` then has each
     one paint its own true colour at full strength instead of the weighted haze the Settings page wants. */
  const GAIN = 1.7, SIZE = 1.45;
  const drawFocus = () => {
    if (!focusSection) return;
    const U = E.U, S = E.S;
    const live = settings().motion;
    // first the cloud stops moving: it comes out of depth and settles onto its home positions
    const still = live ? span(focus, 0, 0.55) : (focus > 0.5 ? 1 : 0);
    U.uDrift.value = baseDrift * (1 - still);
    U.uSplash.value = baseSplash * (1 - 0.85 * still);
    U.uHang.value = baseHang * (1 - 0.9 * still);
    U.uDepth.value = baseDepth * (1 - still);
    // then, over the whole run but mostly late, the grains grow and solidify until they close the picture up
    const solid = live ? span(focus, 0.15, 1) : (focus > 0.5 ? 1 : 0);
    S.gain = 1 + (GAIN - 1) * solid;
    S.grainSize = 1 + (SIZE - 1) * solid;
    S.flat = solid;
    // and the rulers get out of the way of a picture that is trying to be read as a picture
    S.hud = 1 - span(focus, 0, 0.45);
  };

  let frameHeight = active.el.getBoundingClientRect().height;
  let fromHeight = frameHeight, targetHeight = frameHeight, frameStarted = 0;
  const currentFrameHeight = () => {
    if (!frameStarted) return frameHeight;
    const t = Math.min(1, (performance.now() - frameStarted) / 220);
    const eased = 1 - (1 - t) ** 3;
    frameHeight = fromHeight + (targetHeight - fromHeight) * eased;
    if (t === 1) frameStarted = 0;
    return frameHeight;
  };
  const frameOf = (w: number, h: number) => {
    const r = active.el.getBoundingClientRect();
    // `flush` means the picture is given its block exactly, with no margin bled off it: the block has already
    // been shaped to the picture, so an inset here only shrinks it and throws grains away
    const tight = active.el.hasAttribute('data-flush') || active.el.hasAttribute('data-cover');
    const mx = tight ? 0 : Math.min(18, w * 0.04), my = tight ? 0 : Math.min(30, h * 0.1);
    const align = narrow ? active.el.dataset.phoneAlign || active.el.dataset.align : active.el.dataset.align;
    const left = r.left + (align === 'right' ? r.width * 0.35 : 0);
    return { l: left + mx, r: r.right - mx, t: r.top + my, b: r.top + currentFrameHeight() - my };
  };

  /* The words keep their space: the sand and the rulers thin out under them. Where the lines of text sit on the
     page is measured now and then, because that costs the browser a fresh layout; the clearing itself is drawn
     again every single frame from those positions, so it travels with the words exactly as the page scrolls
     instead of catching up with them a moment later.

     Only what the reader can actually see gets out of the way made for it. A great deal of this page has a box
     with nothing painted in it: a word still sunk inside its reveal mask, a panel folding shut, the preview card
     waiting invisibly for the pointer to reach the project list. A clearing over any of those is a dim patch in
     open sand, which is the one thing this is meant not to do, so a line counts only where it is really drawn:
     not faded out, not hidden, and only the part of it that its own clipping boxes still show.

     Text also comes two ways. Most of it is laid on the page and simply scrolls; some of it (the header, that
     same preview card once it appears) is pinned to the window and stays put while the page moves underneath.
     Mixing the two is what makes a clearing drift away from the words it belongs to, so they are kept apart. */
  const SCALE = 6;                    // the clearing is soft, so a sixth of the page's size is detail enough
  const mask = document.createElement('canvas');
  const mg = mask.getContext('2d')!;
  const sheet = document.createElement('canvas');
  const sg = sheet.getContext('2d')!;
  const canBlur = 'filter' in sg;     // one blur over the lot, rather than a soft shadow around each line
  type Line = { x: number; y: number; w: number; h: number };
  let lines: Line[] = [];       // down the page, so scrolling alone does not move them
  let pinned: Line[] = [];      // with the window: scrolling does not move these either, so both keep until something does
  let measuredAt = -1e9, moved = -1e9;

  /* What every box above a line does to it: how far its clipping boxes have closed in, and whether anything up
     there pins the lot to the window. Worked out once per element per measurement, because a page of split
     words shares the same handful of ancestors over and over. */
  type Box = { l: number; t: number; r: number; b: number };
  type Above = { clip: Box | null; pin: boolean };
  const FAR = 1e7;
  const above = new Map<Element, Above>();
  const aboveOf = (el: Element): Above => {
    const had = above.get(el);
    if (had) return had;
    const up: Above = el.parentElement ? aboveOf(el.parentElement) : { clip: null, pin: false };
    const s = getComputedStyle(el);
    let clip = up.clip;
    if (s.overflowX !== 'visible' || s.overflowY !== 'visible') {
      const r = el.getBoundingClientRect();
      const own: Box = {
        l: s.overflowX === 'visible' ? -FAR : r.left, r: s.overflowX === 'visible' ? FAR : r.right,
        t: s.overflowY === 'visible' ? -FAR : r.top, b: s.overflowY === 'visible' ? FAR : r.bottom,
      };
      clip = clip ? { l: Math.max(clip.l, own.l), t: Math.max(clip.t, own.t), r: Math.min(clip.r, own.r), b: Math.min(clip.b, own.b) } : own;
    }
    const rec: Above = { clip, pin: up.pin || s.position === 'fixed' || s.position === 'sticky' };
    above.set(el, rec);
    return rec;
  };
  // faded out, hidden, or in a collapsed box: the browser answers for the whole chain above it in one go
  const drawn = (el: Element) =>
    el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) ?? true;

  const measure = () => {
    above.clear();
    const page: Line[] = [], win: Line[] = [];
    const range = document.createRange();
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.textContent!.trim()) continue;
      const host = n.parentElement!;
      if (host.closest('.sr-only, script, style, [hidden]') || !drawn(host)) continue;
      const { clip, pin } = aboveOf(host);
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        const l = clip ? Math.max(r.left, clip.l) : r.left, t = clip ? Math.max(r.top, clip.t) : r.top;
        const right = clip ? Math.min(r.right, clip.r) : r.right, b = clip ? Math.min(r.bottom, clip.b) : r.bottom;
        if (right - l < 1 || b - t < 1) continue;     // clipped away to nothing: there is no word there to read
        (pin ? win : page).push({ x: l, y: pin ? t : t + scrollY, w: right - l, h: b - t });
      }
    }
    lines = page;
    pinned = win;
  };

  // anything that can move the words: while it is happening they are measured every frame, so the clearing
  // never arrives after them
  const stir = () => { moved = performance.now(); };
  addEventListener('resize', stir);
  new MutationObserver(stir).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
  document.fonts?.ready.then(stir);

  const paintMask = () => {
    const w = Math.max(1, Math.ceil(innerWidth / SCALE)), h = Math.max(1, Math.ceil(innerHeight / SCALE));
    if (mask.width !== w || mask.height !== h) { mask.width = sheet.width = w; mask.height = sheet.height = h; }
    sg.clearRect(0, 0, w, h);
    sg.fillStyle = '#fff';
    const put = (l: Line, top: number) => {
      if (top + l.h < -40 || top > innerHeight + 40) return;
      const x = (l.x - 7) / SCALE, y = (top - 5) / SCALE, lw = (l.w + 14) / SCALE, lh = (l.h + 10) / SCALE;
      sg.beginPath();
      sg.roundRect(x, y, lw, lh, Math.min(lw, lh) / 2);
      sg.fill();
    };
    for (const l of lines) put(l, l.y - scrollY);
    for (const l of pinned) put(l, l.y);
    mg.clearRect(0, 0, w, h);
    mg.globalAlpha = 0.8;             // not all the way: a little of the picture still shows through the words
    // the blur alone would wash a line of text away to nothing, so the halo is laid down first and the lines
    // themselves go on top of it
    if (canBlur) { mg.filter = `blur(${48 / SCALE}px)`; mg.drawImage(sheet, 0, 0); mg.filter = 'none'; }
    mg.drawImage(sheet, 0, 0);
    mg.globalAlpha = 1;
  };

  const E = createSandEngine({
    canvas: gl, hud, host: layer, interactive: turnable, orbitOn: document.body, sway: false, snapPaper: true, transparent: true,
    // a picture told to cover its block fills it at any shape of screen; and the one that resolves into the
    // photograph keeps the colours it was taken with, whatever the page's theme and colour controls say
    cover: active.el.hasAttribute('data-cover'),
    trueColour: active.el.hasAttribute('data-original-on-focus'),
    fitFrame: !!focusSection,
    roundPhoto: !!focusSection,
    frameOf,
    height: narrow ? 256 : 512,   // 524,288 grains; half of that on a phone
    maskOf: () => mask,
    beforeFrame: () => {
      const now = performance.now();
      if (now - moved < 400 || now - measuredAt > 400) { measuredAt = now; measure(); pick(); }
      E.reframe();
      paintMask();
      if (photoToggle) {
        const settled = started && focus === 1 && !E.isGathering() && !frameStarted && pictureOf(active) === E.S.pic;
        const live = settings().motion;
        restProgress = settled ? Math.min(1, restProgress + E.U.uDt.value / 0.55) : 0;
        E.U.uRest.value = settled && !live ? 1 : ease(restProgress);
        if (photoToggle.disabled) {
          E.pointerOff();
          E.U.uKick.value = 0;
        }
      }
    },
    afterFrame: photoToggle && (() => {
      const disabled = E.U.uRest.value !== 1;
      if (photoToggle.disabled !== disabled) photoToggle.disabled = disabled;
      if (originalPhoto?.style.backgroundImage) {
        const { transform, clipPath } = E.photoTransform(photoToggle.getBoundingClientRect());
        if (lastPhotoTransform !== transform) {
          lastPhotoTransform = transform;
          originalPhoto.style.transform = transform;
        }
        if (lastPhotoClip !== clipPath) {
          lastPhotoClip = clipPath;
          originalPhoto.style.clipPath = clipPath;
        }
      }
    }),
  });

  new ResizeObserver(([entry]) => {
    fromHeight = currentFrameHeight();
    targetHeight = entry.target.getBoundingClientRect().height;
    frameStarted = performance.now();
    if (!settings().motion) {
      const redrawFrame = () => {
        E.reframe();
        E.once(1 / 60);
        if (frameStarted) requestAnimationFrame(redrawFrame);
      };
      requestAnimationFrame(redrawFrame);
    }
  }).observe(active.el);

  /* every control on the Settings page, applied to the pictures here */
  const apply = () => {
    const a = settings().sand, S = E.S, U = E.U;
    baseDrift = a.drift / 100;
    baseSplash = a.splash / 100;
    baseHang = 0.15 + Math.pow(1 - a.gather / 100, 1.6) * 5.5;
    baseDepth = (a.depth / 100) * 0.75;
    U.uDrift.value = baseDrift;
    U.uSplash.value = baseSplash;
    U.uHang.value = baseHang;
    U.uDepth.value = baseDepth;
    U.uMelt.value = a.melt === 1 ? 1 : 0;
    S.speed = 0.1 * Math.pow(15, a.speed / 100);
    S.fade = 0.3 * Math.pow(0.02, a.trail / 100);
    S.trails = document.documentElement.clientWidth >= 1280 && !!a.trails; S.light = !!a.light; S.lightCol = a.lightCol;
    S.track = !!a.track; S.links = !!a.links; S.scan = !!a.scan; S.marks = !!a.marks; S.guide = !!a.guide;
    S.trueWhite = !!a.trueWhite;
    S.marks = false; S.guide = false;   // no grid and no drift line on the page itself, whatever Settings says
    const trackCount = document.documentElement.clientWidth >= 1280 ? a.nTrack : 11;
    if (S.nTrack !== trackCount) { S.nTrack = trackCount; E.pickTrackers(); }
    E.setLine(a.line);
    E.setLightColour(a.lightCol);
    drawFocus();              // a Settings change mid-transition lands without snapping the picture back
  };
  E.S.white = root.dataset.theme === 'light';
  apply();
  E.S.strength = active.strength;
  E.prime(pictures);

  const pictureOf = (mark: Mark) => mark.alternatePics?.[Number(mark.el.dataset.sandAlternateActive)] ?? mark.pic;

  // whichever block is most on screen owns the sand; a different picture flies across to it
  function pick() {
    let best = marks[0], score = -1;
    for (const m of marks) { const s = onScreen(m.el); if (s > score) { score = s; best = m; } }
    active = best;
    E.S.strength = best.strength;
    const picture = pictureOf(best);
    if (!started || picture === E.S.pic) return false;
    restProgress = 0;
    E.setPic(picture, settings().motion);
    return true;
  }
  let started = false;

  // the canvas lets the pointer through to the page, so the grains are stirred from the window
  addEventListener('pointermove', (e) => E.pointerAt(e.clientX, e.clientY), { passive: true });
  addEventListener('pointerdown', (e) => {
    if (photoToggle && e.composedPath().includes(photoToggle)) return;
    E.pointerAt(e.clientX, e.clientY); E.kickAt(e.clientX, e.clientY);
  }, { passive: true });
  document.addEventListener('mouseout', (e) => { if (!e.relatedTarget) E.pointerOff(); });
  addEventListener('blur', () => E.pointerOff());

  // drag the background to turn the picture, as on the Settings page. A drag that starts on words or a link
  // belongs to the page, so the sand only takes the ones that start on empty space.
  if (turnable) {
    document.body.style.touchAction = '';
    E.controls.enabled = false;
    let photoPress: { id: number; x: number; y: number; dragged: boolean } | undefined;
    let suppressPhotoClick = false;
    addEventListener('pointerdown', (e) => {
      const t = e.target as HTMLElement;
      const onPhoto = !!photoToggle && e.composedPath().includes(photoToggle);
      const rotatePhoto = onPhoto && !photoToggle.disabled && settings().motion && e.pointerType === 'mouse' && e.button === 0;
      suppressPhotoClick = rotatePhoto;
      if (rotatePhoto) photoPress = { id: e.pointerId, x: e.clientX, y: e.clientY, dragged: false };
      E.controls.enabled = e.button === 0 && (rotatePhoto || !t.closest('a, button, input, label, select, textarea, h1, h2, h3, p, li, dt, dd, span, b, svg, canvas'));
    }, true);
    addEventListener('pointermove', (e) => {
      if (photoPress?.id === e.pointerId && Math.hypot(e.clientX - photoPress.x, e.clientY - photoPress.y) > 5) {
        photoPress.dragged = true;
      }
    }, true);
    addEventListener('pointerup', (e) => {
      if (photoPress?.id !== e.pointerId) return;
      // OrbitControls captures the pointer on the body, so forward a stationary press to the button.
      if (!photoPress.dragged && Math.hypot(e.clientX - photoPress.x, e.clientY - photoPress.y) <= 5) photoToggle?.click();
      photoPress = undefined;
    }, true);
    addEventListener('pointercancel', (e) => {
      if (photoPress?.id === e.pointerId) photoPress = undefined;
    }, true);
    photoToggle?.addEventListener('click', (e) => {
      if (suppressPhotoClick && e.detail > 0) e.stopImmediatePropagation();
    }, true);
  }

  addEventListener('resize', () => { apply(); E.size(); });
  new MutationObserver(() => { E.S.white = root.dataset.theme === 'light'; E.paint(); })
    .observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  // back from the Settings page: pick up whatever was changed there
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    try { Object.assign(settings().sand, JSON.parse(localStorage.getItem('portfolio-settings') || '{}').sand); } catch {}
    apply();
    if (E.S.trueWhite) E.reweigh();
  });

  await (window as any).__loaderDone;
  pick();
  started = true;
  if (settings().motion) {
    E.start();
    if (pictureOf(active) !== E.S.pic) E.setPic(pictureOf(active), false);
    document.addEventListener('visibilitychange', () => (document.hidden ? E.stop() : E.start()));
    if (focusSection) {
      const observer = new IntersectionObserver(([entry]) => {
        if (entry.intersectionRatio < 0.2) return;
        observer.disconnect();
        const start = performance.now();
        const duration = 450 / ((settings() as any).speed || 1);
        const step = (now: number) => {
          focus = Math.min(1, Math.max(0, (now - start) / duration));
          drawFocus();
          if (focus < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }, { threshold: 0.2 });
      observer.observe(active.el);
    }
  } else {
    // motion off: the picture is simply there. It is run forward to where it settles, then left alone, and
    // redrawn only when the page moves under it.
    E.once(1 / 1000);
    if (pictureOf(active) !== E.S.pic) E.setPic(pictureOf(active), false);
    for (let i = 0; i < 110; i++) E.once(1 / 30);
    let queued = false;
    const redraw = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        measuredAt = -1e9;
        const changed = pick();
        E.size();
        if (changed) {
          for (let i = 0; i < 110; i++) E.once(1 / 30);
        } else {
          E.once(1 / 1000);
        }
      });
    };
    addEventListener('scroll', redraw, { passive: true });
    addEventListener('resize', redraw);
    new MutationObserver(redraw).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'class', 'style'] });
  }
}

for (const mark of marks) start([mark]);
