import * as THREE from 'three';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/* Particle Study, copied from github.com/Naveen77qwerty/Particle-Study and fitted into the portfolio's
   Settings page. Changes from the original page are marked "PORTFOLIO" (the picture lives in a box on the page
   instead of the whole window, the hover help is a hint line, paper = the site's theme, no size slider). */
const $ = id => document.getElementById(id) || document.createElement('i');   // PORTFOLIO: controls this page does not have become throw-away elements
const stage = document.querySelector('[data-stage]'), root = document.documentElement;
const glc = $('gl'), hud = $('hud'), hx = hud.getContext('2d');
const coarse = matchMedia('(pointer: coarse)').matches;
const W = 1024; let H = coarse ? 256 : 512, N = W * H;
function fail(msg) { const el = $('err'); el.style.display = 'grid'; el.style.zIndex = 50; el.style.background = 'rgba(0,0,0,.85)'; el.style.color = '#f1eee6';
  el.innerHTML = 'THE SAND COULD NOT START ON THIS BROWSER<br><br><span style="font-size:12px;opacity:.75">' + String(msg).replace(/[<>&]/g, '').slice(0, 300) + '</span>'; }
addEventListener('error', e => { if (!/ResizeObserver/.test(e.message || '')) fail(e.message || 'script error'); });
addEventListener('unhandledrejection', e => fail((e.reason && e.reason.message) || e.reason || 'promise error'));
const LIGHTS = [['Bone', '#ffe9c4'], ['Ice', '#d4e6ff'], ['Amber', '#ffa63d'], ['Ember', '#ff5a3a'], ['Jade', '#3fe0b5'], ['Violet', '#9b85ff']];
const S = { pic: 0, white: root.dataset.theme === 'light', trueWhite: false, melt: 0, light: false, lightCol: LIGHTS[0][1], track: true, links: true, scan: false, trails: false, marks: true, guide: true, nTrack: 11, speed: 1, fade: 0.052 };
let settingsReady = false;   // PORTFOLIO: false while the saved settings are being put back, so that is not mistaken for a change
function markChanged() { if (settingsReady) { try { sessionStorage.setItem('portfolio-changed', '1'); } catch (e) {} } }   // read by src/scripts/notify.ts on the page you go back to
const LINE = { x: 0.42, y: 0.0, a: Math.PI / 2 - 0.12, side: -1 };   // a: direction of the line; side: which side fades
Object.assign(LINE, window.__settings.sand.line);   // PORTFOLIO: remembered between visits

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: false, preserveDrawingBuffer: true, powerPreference: 'default' });
  if (!renderer.extensions.has('EXT_color_buffer_float')) throw new Error('float');
} catch (e) { fail(e && e.message === 'float' ? 'WebGL 2 is on, but float textures are not supported here.' : 'WebGL 2 is not available. In Chrome, turn on Settings > System > Use graphics acceleration, then relaunch.'); throw e; }
glc.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The graphics card dropped the drawing (WebGL context lost). Reload the page.'); });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.debug.onShaderError = (gl, program, vs, fs) => {
  const log = (gl.getProgramInfoLog(program) || '') + ' ' + (gl.getShaderInfoLog(vs) || '') + ' ' + (gl.getShaderInfoLog(fs) || '');
  fail('A shader would not compile on this graphics card: ' + log.trim());
};
renderer.autoClear = false;
$('meta').innerHTML = `WEIGHING THE SAND<br>${N.toLocaleString('en-US')} POINTS`;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
camera.position.set(0, 0, 4);
const controls = new OrbitControls(camera, glc);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.07, enablePan: false, enableZoom: false, minDistance: 1.4, maxDistance: 10, rotateSpeed: 0.55 });
/* PORTFOLIO: scrolling over the picture scrolls the page; zoom is for full screen */
document.addEventListener('fullscreenchange', () => { controls.enableZoom = document.fullscreenElement === stage; });

/* trails: only moving grains are drawn into a float buffer that fades to black each frame; it is laid on the paper and the sharp picture is drawn on top, so the picture keeps its normal contrast.
   A float buffer fades all the way out; the old 8-bit screen left grey ghosts behind once trails got long. */
const fadeScene = new THREE.Scene(), blitScene = new THREE.Scene(), fadeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quadV = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const fadeMat = new THREE.ShaderMaterial({ vertexShader: quadV, fragmentShader: `uniform vec3 uBg; uniform float uFade; void main(){ gl_FragColor = vec4(uBg, uFade); }`,
  uniforms: { uBg: { value: new THREE.Vector3(0, 0, 0) }, uFade: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false });
const trailRT = new THREE.WebGLRenderTarget(4, 4, { type: renderer.extensions.has('EXT_float_blend') ? THREE.FloatType : THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const blitMat = new THREE.ShaderMaterial({ vertexShader: quadV, fragmentShader: `uniform sampler2D tMap; uniform vec3 uBg; uniform float uWhite; varying vec2 vUv;
  void main(){ vec3 t = texture2D(tMap, vUv).rgb; gl_FragColor = vec4(clamp(mix(uBg + t, uBg - t, uWhite), 0.0, 1.0), 1.0); }`,
  uniforms: { tMap: { value: trailRT.texture }, uBg: { value: new THREE.Vector3(5 / 255, 5 / 255, 6 / 255) }, uWhite: { value: 0 } }, depthTest: false, depthWrite: false });
for (const [sc, mt] of [[fadeScene, fadeMat], [blitScene, blitMat]]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mt); q.frustumCulled = false; sc.add(q); }
let trailReset = true, baseAlpha = 0.27, paperMix = 0;
// PORTFOLIO: the paper is exactly the page's colour: three.js dims an sRGB clear colour, so these are given as linear values.
const raw = hex => new THREE.Color().setRGB(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255, THREE.LinearSRGBColorSpace);
const PAPER_DARK = raw(0x050506), PAPER_LIGHT = raw(0xf2f1ed), PAPER_BG = new THREE.Color();
/* Adaptive detail. When frames run long the cloud sheds grains and draws the rest larger, so it keeps
   its weight. Measured on the reference: 524,288 points at size 1.300, then 262,144 at 1.609, then
   131,072 at 2.276. It only ever stepped down, so neither does this. */
const LOD_KEEP = [1, 0.5, 0.25], LOD_SIZE = [1, 1.238, 1.751];
let lod = 0, slowFrames = 0;
/* and its view sways in azimuth. Recovered from the reference's view-projection matrix:
   uVP[8]/uVP[0] = tan(theta) gives theta = +/-0.1598 rad (9.15 deg); uVP[0] = S*cos(theta) folds
   the period in half, so the 13.66 s seen there is a 27.3 s sway. */
const SWAY_W = 2 * Math.PI / 27.3, SWAY_A = 0.1598, SWAY_AXIS = new THREE.Vector3(0, 1, 0);
let swayPrev = 0;

/* ---------- stand-in pictures, until real ones are dropped in ---------- */
function sample(k) {
  const c = document.createElement('canvas'); c.width = 960; c.height = 600;
  const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 960, 600);
  if (k === 1) {
    const g = x.createRadialGradient(390, 230, 10, 480, 300, 250);
    g.addColorStop(0, '#fff'); g.addColorStop(0.45, '#c4c4c4'); g.addColorStop(0.9, '#262626'); g.addColorStop(1, '#0b0b0b');
    x.fillStyle = g; x.beginPath(); x.arc(480, 300, 250, 0, 7); x.fill();
    for (let i = 0; i < 300; i++) { const cx = 230 + Math.random() * 500, cy = 50 + Math.random() * 500, rr = 3 + Math.random() ** 2 * 40; x.fillStyle = `rgba(0,0,0,${0.12 + Math.random() * 0.3})`; x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,255,255,.18)'; x.lineWidth = 1.5; x.beginPath(); x.arc(cx - 1, cy - 1, rr, 3.4, 5.4); x.stroke(); }
    x.globalCompositeOperation = 'destination-in'; x.beginPath(); x.arc(480, 300, 250, 0, 7); x.fill();
  } else if (k === 2) {
    x.strokeStyle = '#fff'; x.lineCap = 'round';
    for (let r = 0; r < 5; r++) {
      x.beginPath();
      for (let t = 0; t < 44; t += 0.02) { const rad = 6 + t * 5.9 + r * 2.2, px = 480 + Math.cos(t + r * 0.35) * rad, py = 300 + Math.sin(t + r * 0.35) * rad * 0.94; t ? x.lineTo(px, py) : x.moveTo(px, py); }
      x.lineWidth = 4 - r * 0.7; x.globalAlpha = 1 - r * 0.16; x.stroke();
    }
  } else {
    const d = x.createImageData(960, 600);
    for (let j = 0; j < 600; j++) for (let i = 0; i < 960; i++) {
      const a = Math.hypot(i - 380, j - 260), b = Math.hypot(i - 600, j - 350), m = Math.hypot(i - 480, j - 300);
      const v = (Math.sin(a * 0.07) + Math.sin(b * 0.07)) * 0.25 + 0.5, mask = Math.max(0, 1 - m / 280);
      const o = (j * 960 + i) * 4; d.data[o] = d.data[o + 1] = d.data[o + 2] = 255 * v * Math.min(1, mask * 2.2); d.data[o + 3] = 255;
    }
    x.putImageData(d, 0, 0);
  }
  return c;
}

/* ---------- weighing: a picture becomes 524k grains, with a guessed depth and its slope ---------- */
function weigh(src, flip) {
  const sc = Math.min(1, 520 / Math.max(src.width, src.height));
  const w = Math.max(4, Math.round(src.width * sc)), h = Math.max(4, Math.round(src.height * sc));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, n = w * h, L = new Float32Array(n), Al = new Float32Array(n);
  let mean = 0, ws = 0, colorWeight = 0;
  for (let i = 0; i < n; i++) {
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
    Al[i] = d[i * 4 + 3] / 255; L[i] = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; mean += L[i] * Al[i]; ws += Al[i];
    if (Math.max(r, g, b) - Math.min(r, g, b) > 12) colorWeight += Al[i];
  }
  const colorImage = ws > 0 && colorWeight / ws > 0.01;
  const ink = ws > 0 && mean / ws > 0.55;           // dark ink on light paper
  const inv = ink !== flip;
  const T = new Float32Array(n), Wt = new Float32Array(n);
  for (let i = 0; i < n; i++) { const v = (inv ? 1 - L[i] : L[i]) * Al[i]; T[i] = v; Wt[i] = v < 0.035 ? 0 : Math.pow(v, 1.2); }
  /* depth: a soft dome under every bright area, plus the fine tone */
  const g = document.createElement('canvas'); g.width = w; g.height = h; const gx = g.getContext('2d', { willReadFrequently: true });
  const id = gx.createImageData(w, h); for (let i = 0; i < n; i++) { const v = Math.round(T[i] * 255); id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
  gx.putImageData(id, 0, 0);
  const b = document.createElement('canvas'); b.width = w; b.height = h; const bx = b.getContext('2d', { willReadFrequently: true });
  bx.fillStyle = '#000'; bx.fillRect(0, 0, w, h); bx.filter = `blur(${Math.round(Math.max(w, h) * 0.035)}px)`; bx.drawImage(g, 0, 0); bx.filter = 'none';
  const bd = bx.getImageData(0, 0, w, h).data; let bmax = 1e-3; const Bl = new Float32Array(n);
  for (let i = 0; i < n; i++) { Bl[i] = bd[i * 4] / 255; if (Bl[i] > bmax) bmax = Bl[i]; }
  const D = new Float32Array(n); for (let i = 0; i < n; i++) D[i] = 0.68 * (Bl[i] / bmax) + 0.32 * T[i];
  const cdf = new Float32Array(n); let acc = 0; for (let i = 0; i < n; i++) { acc += Wt[i]; cdf[i] = acc; }
  const asp = w / h, X = Math.min(1.25, 0.82 * asp), Y = X / asp, slope = Math.max(w, h) / 34;
  const A = new Float32Array(N * 4), B = new Float32Array(N * 4), C = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) {
    let px, py, k;
    if (acc > 0) { const u = Math.random() * acc; let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < u) lo = m + 1; else hi = m; } k = lo; px = (k % w) + Math.random(); py = Math.floor(k / w) + Math.random(); }
    else { px = Math.random() * w; py = Math.random() * h; k = Math.floor(py) * w + Math.floor(px); }
    const cx = k % w, cy = Math.floor(k / w);
    const dl = D[cy * w + Math.max(0, cx - 1)], dr = D[cy * w + Math.min(w - 1, cx + 1)], du = D[Math.max(0, cy - 1) * w + cx], dd = D[Math.min(h - 1, cy + 1) * w + cx];
    A[i * 4] = (px / w - 0.5) * 2 * X; A[i * 4 + 1] = -(py / h - 0.5) * 2 * Y; A[i * 4 + 2] = D[k] + (Math.random() - 0.5) * 0.02; A[i * 4 + 3] = T[k];
    B[i * 4] = -(dr - dl) * slope; B[i * 4 + 1] = (dd - du) * slope; B[i * 4 + 2] = Math.random(); B[i * 4 + 3] = 1;
    C[i * 4] = d[k * 4]; C[i * 4 + 1] = d[k * 4 + 1]; C[i * 4 + 2] = d[k * 4 + 2]; C[i * 4 + 3] = 255;
  }
  return { A, B, C, colorImage };
}

/* ---------- the sand, on the GPU ---------- */
const COMMON = `
uniform sampler2D tA;
uniform float uTime, uDt, uTravelTime, uTravelChange, uHang, uMelt, uSplash, uDrift, uDepth, uMouseOn, uKick;
uniform vec3 uMouse; uniform vec2 uMouseVel, uKickPos, uLineP, uLineN;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 flow(vec3 p, float t){
  return vec3(sin(p.y * 1.9 + cos(p.z * 2.7 + t * 0.4)) + 0.5 * sin(p.z * 3.1 - t * 0.3),
              sin(p.z * 2.1 + cos(p.x * 2.3 - t * 0.33)) + 0.5 * sin(p.x * 2.9 + t * 0.25),
              sin(p.x * 1.7 + cos(p.y * 2.5 + t * 0.27)));
}
float gatherAmt(float s1){ float since = uTravelTime - uTravelChange; float delay = s1 * uHang; return smoothstep(delay, delay + 0.35 + uHang * 0.6, since); }
float isBlower(vec2 home, float s3, float g){ float sd = dot(home - uLineP, uLineN); return step(s3, smoothstep(0.0, 0.6, sd) * uDrift * 0.9) * step(0.98, g); }
float lifeRate(float s2){ return (0.16 + 0.42 * s2) * (0.35 + uDrift); }
`;
const velShader = COMMON + `
void main(){
  vec2 uv = gl_FragCoord.xy / resolution.xy;
  vec4 P = texture2D(texturePosition, uv);
  vec3 p = P.xyz, v = texture2D(textureVelocity, uv).xyz;
  vec4 A = texture2D(tA, uv);
  float s1 = hash(uv * 91.7), s2 = hash(uv * 13.3 + 4.1), s3 = hash(uv * 57.1 + 9.7);
  vec3 home = vec3(A.x, A.y, (A.z - 0.5) * uDepth);
  float g = gatherAmt(s1);
  vec3 fl = flow(p * 1.6, uTime);
  vec3 swarm = fl * 2.4 - p * 0.32;
  vec3 melt = vec3((home.x - p.x) * 1.4, -2.6 + (home.y - p.y) * 0.3, -p.z * 1.2);
  float k = mix(0.5, 24.0, g) * (0.7 + 0.6 * s2);
  vec3 acc = mix(mix(swarm, melt, uMelt), (home - p) * k + fl * 0.1, g);
  float life = P.w;
  if (isBlower(home.xy, s3, g) > 0.5) {
    float rel = smoothstep(0.0, 0.12, life);
    acc -= (home - p) * k * rel;
    acc += (vec3(uLineN, 0.0) * 1.5 + fl * 0.9 + vec3(0.0, 0.2, 0.0)) * (1.5 + 8.0 * uDrift) * rel;
    if (life + lifeRate(s2) * uDt >= 1.0) v = vec3(0.0);
  }
  vec2 dm = p.xy - uMouse.xy; float r = length(dm); float R = mix(0.36, 0.22, uSplash);
  if (uMouseOn > 0.5 && r < R) {
    float f = 1.0 - r / R; f *= f;
    float spd = length(uMouseVel);
    vec3 dir = normalize(vec3(dm / (r + 1e-4) + uMouseVel * 0.35, (s1 - 0.5) * 1.4));
    acc += dir * f * mix(9.0, 75.0, uSplash) * (0.2 + min(spd, 4.0));
  }
  if (uKick > 0.001) {
    vec2 dk = p.xy - uKickPos; float rk = length(dk);
    if (rk < 0.65) { float f = 1.0 - rk / 0.65; acc += normalize(vec3(dk, (s2 - 0.5) * 1.2) + 1e-4) * f * f * uKick * mix(50.0, 220.0, uSplash); }
  }
  v += acc * uDt;
  v *= exp(-uDt * mix(1.3, 5.2, uSplash));
  gl_FragColor = vec4(v, 1.0);
}`;
const posShader = COMMON + `
void main(){
  vec2 uv = gl_FragCoord.xy / resolution.xy;
  vec4 P = texture2D(texturePosition, uv);
  vec3 v = texture2D(textureVelocity, uv).xyz;
  vec4 A = texture2D(tA, uv);
  float s1 = hash(uv * 91.7), s2 = hash(uv * 13.3 + 4.1), s3 = hash(uv * 57.1 + 9.7);
  vec3 home = vec3(A.x, A.y, (A.z - 0.5) * uDepth);
  float g = gatherAmt(s1);
  float life = P.w;
  if (isBlower(home.xy, s3, g) > 0.5) {
    life += lifeRate(s2) * uDt;
    if (life >= 1.0) { gl_FragColor = vec4(home, 0.0); return; }
  } else {
    life = max(life - uDt * 1.5, 0.0);
  }
  gl_FragColor = vec4(P.xyz + v * uDt, life);
}`;
const ptsVert = `
uniform sampler2D tPos; uniform sampler2D tVel; uniform sampler2D tA; uniform sampler2D tB; uniform sampler2D tColor;
uniform float uSize, uCamZ, uScan, uLightOn, uBreath; uniform vec3 uLightPos; uniform vec2 uScanO; uniform float uScanW;
varying float vMove; varying float vWake;
attribute vec2 ref;
varying float vA; varying float vShade; varying float vScan; varying vec3 vColor;
void main(){
  vec4 P = texture2D(tPos, ref); vec4 A = texture2D(tA, ref); vec4 B = texture2D(tB, ref);
  vColor = texture2D(tColor, ref).rgb;
  float sp = length(texture2D(tVel, ref).xyz);
  vec3 bp = P.xyz;                                              // breathing: the whole picture, shallow and slow
  bp.xy *= 1.0 + 0.011 * uBreath;
  bp.z = bp.z * (1.0 + 0.1 * uBreath) + 0.014 * uBreath;
  vec4 mv = modelViewMatrix * vec4(bp, 1.0);
  gl_Position = projectionMatrix * mv;
  float fade = 1.0 - smoothstep(0.5, 1.0, P.w);
  vA = (0.2 + 0.8 * A.w) * fade * (1.0 + min(sp * 0.2, 0.7)) * (0.85 + 0.3 * B.z);
  vec3 n = normalize(vec3(B.xy, 1.0));
  vec3 L = normalize(uLightPos - bp);
  vShade = uLightOn * pow(max(dot(n, L), 0.0), 1.6);
  float dz = bp.z - uScan;                                      // the slice moves from the front of the picture to the back
  vScan = exp(-pow(dz * uScanW, 2.0));                          // grains at the slice's depth light up: contour lines
  vWake = dz > 0.0 ? exp(-dz * uScanW * 0.12) : 0.0;            // grains it has just passed dim for a moment
  vMove = smoothstep(0.08, 0.7, sp);
  gl_PointSize = uSize * (uCamZ / -mv.z) * (1.0 + vScan * 0.7);
}`;
const ptsFrag = `
uniform vec3 uColor; uniform vec3 uLight; uniform float uAlpha, uLightOn, uWhite, uTrail, uTrailGain, uColorImage;
varying float vMove; varying float vWake;
varying float vA; varying float vShade; varying float vScan; varying vec3 vColor;
void main(){
  vec2 c = gl_PointCoord - 0.5; if (dot(c, c) > 0.25) discard;
  vec3 col = mix(vColor, uLight * mix(1.2, 0.5, uWhite), clamp(vShade * 1.1, 0.0, 1.0) * uLightOn);
  col = mix(col, mix(vec3(0.0), vColor, uColorImage), uWhite);
  float a = uAlpha * vA * mix(1.0, 0.25 + 1.5 * vShade, uLightOn) * (1.0 + vScan * 3.0) * (1.0 - 0.55 * vWake * (1.0 - vScan));
  if (uTrail > 0.5) { gl_FragColor = vec4(mix(vec3(1.0) - col, col, uWhite), a * vMove * uTrailGain); return; }
  gl_FragColor = vec4(col, a);
}`;

const U = {
  tA: { value: null }, uTime: { value: 0 }, uDt: { value: 1 / 60 }, uTravelTime: { value: 0 }, uTravelChange: { value: 0 }, uHang: { value: 2 }, uMelt: { value: 0 },
  uSplash: { value: 0.7 }, uDrift: { value: 0.8 }, uDepth: { value: 0.6 }, uMouseOn: { value: 0 }, uKick: { value: 0 },
  uMouse: { value: new THREE.Vector3(9, 9, 0) }, uMouseVel: { value: new THREE.Vector2() }, uKickPos: { value: new THREE.Vector2(9, 9) },
  uLineP: { value: new THREE.Vector2() }, uLineN: { value: new THREE.Vector2(1, 0) }
};

let pictures = [], ownPics = false, packs = [], gpu, posVar, velVar, points, rowBuf = new Float32Array(W * 4);
function makeTex(arr) { const t = new THREE.DataTexture(arr, W, H, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }
function makeColorTex(arr) { const t = new THREE.DataTexture(arr, W, H, THREE.RGBAFormat, THREE.UnsignedByteType); t.needsUpdate = true; return t; }

function weighAll() {
  packs.forEach(p => { p.tA.dispose(); p.tB.dispose(); p.tColor.dispose(); });
  const flip = S.white && S.trueWhite;
  packs = pictures.map(src => { const w = weigh(src, flip); return { A: w.A, tA: makeTex(w.A), tB: makeTex(w.B), tColor: makeColorTex(w.C), colorImage: w.colorImage }; });
  S.pic = Math.min(S.pic, packs.length - 1);
}

function buildSim() {
  gpu = new GPUComputationRenderer(W, H, renderer);
  const p0 = gpu.createTexture(), v0 = gpu.createTexture(), P = p0.image.data, A = packs[S.pic].A;
  for (let i = 0; i < N; i++) {
    const r = 1.5 + Math.random() * 1.6, th = Math.random() * 6.283;
    P[i * 4] = A[i * 4] * 0.3 + Math.cos(th) * r; P[i * 4 + 1] = A[i * 4 + 1] * 0.3 + Math.sin(th) * r * 0.6; P[i * 4 + 2] = (Math.random() - 0.5) * 2.4; P[i * 4 + 3] = 0;
  }
  posVar = gpu.addVariable('texturePosition', posShader, p0);
  velVar = gpu.addVariable('textureVelocity', velShader, v0);
  gpu.setVariableDependencies(posVar, [posVar, velVar]);
  gpu.setVariableDependencies(velVar, [posVar, velVar]);
  Object.assign(posVar.material.uniforms, U); Object.assign(velVar.material.uniforms, U);
  const e = gpu.init(); if (e) throw new Error('shader: ' + e);

  const geo = new THREE.BufferGeometry(), ref = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { ref[i * 2] = ((i % W) + 0.5) / W; ref[i * 2 + 1] = (Math.floor(i / W) + 0.5) / H; }
  for (let i = N - 1; i > 0; i--) {            // shuffled, so the first n of them are still a fair sample of the whole picture
    const j = Math.floor(Math.random() * (i + 1)), x = ref[i * 2], y = ref[i * 2 + 1];
    ref[i * 2] = ref[j * 2]; ref[i * 2 + 1] = ref[j * 2 + 1]; ref[j * 2] = x; ref[j * 2 + 1] = y;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  geo.setAttribute('ref', new THREE.BufferAttribute(ref, 2));
  const mat = new THREE.ShaderMaterial({ vertexShader: ptsVert, fragmentShader: ptsFrag, transparent: true, depthWrite: false, depthTest: false,
    uniforms: { tPos: { value: null }, tVel: { value: null }, tA: U.tA, tB: { value: null }, tColor: { value: null }, uSize: { value: 1 }, uCamZ: { value: 4 }, uScan: { value: 99 }, uBreath: { value: 0 },
      uLightOn: { value: 0 }, uWhite: { value: 0 }, uColorImage: { value: 0 }, uTrail: { value: 0 }, uTrailGain: { value: 0.6 }, uScanO: { value: new THREE.Vector2() }, uScanW: { value: 60 }, uLightPos: { value: new THREE.Vector3(0, 0, 1) }, uColor: { value: new THREE.Color() }, uLight: { value: new THREE.Color() }, uAlpha: { value: 0.3 } } });
  points = new THREE.Points(geo, mat); points.frustumCulled = false; scene.add(points);
}

function setPic(i, travel) {
  S.pic = i; U.tA.value = packs[i].tA; points.material.uniforms.tB.value = packs[i].tB; points.material.uniforms.tColor.value = packs[i].tColor;
  points.material.uniforms.uColorImage.value = packs[i].colorImage ? 1 : 0;
  if (travel) U.uTravelChange.value = U.uTravelTime.value;
  pickTrackers(); thumbs(); meta(); size();   // PORTFOLIO: size() refits the frame to this picture's shape
  if (tipEl && !document.contains(tipEl)) hideTip();
}
function meta() { $('meta').innerHTML = `${String(S.pic + 1).padStart(2, '0')} / ${String(packs.length).padStart(2, '0')} · ${S.light ? 'LIT' : 'UNLIT'}<br>${Math.round(N * LOD_KEEP[lod]).toLocaleString('en-US')} POINTS`; }

function paint() {
  document.documentElement.classList.toggle('white', S.white);
  trailReset = true;
  const m = points.material;
  m.uniforms.uColor.value.set(S.white ? '#18181a' : '#f1eee6');
  m.uniforms.uLight.value.set(S.lightCol);
  m.uniforms.uSize.value = 1.05 * renderer.getPixelRatio() * LOD_SIZE[lod];
  m.needsUpdate = true;
  renderer.clear();
}

/* ---------- the drift line ---------- */
const lc = $('line'), lx = lc.getContext('2d');
let lineHover = false, lineGlow = 0;
function lineSync() {
  lineGlow = 1;
  window.__settings.sand.line = { x: LINE.x, y: LINE.y, a: LINE.a, side: LINE.side }; if (settingsReady) saveSand();   // PORTFOLIO: remembered, and flagged as a change
  const dx = Math.cos(LINE.a), dy = Math.sin(LINE.a);
  U.uLineP.value.set(LINE.x, LINE.y);
  U.uLineN.value.set(-dy * LINE.side, dx * LINE.side);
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
let lDrag = null;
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

/* ---------- trackers: real grains read back from the GPU ---------- */
let trackers = [];
/* scan: a slice of light passes through the picture's depth, front to back, then rests */
let scanR = 0, scanMax = 3, scanRestart = true, settled = true, scanT = 0, scanZ = 0, scanOn = false; const scanO = new THREE.Vector2(), scanRest = new THREE.Vector2();
function pickTrackers() { const born = performance.now(); trackers = Array.from({ length: S.nTrack }, () => ({ col: Math.floor(Math.random() * W), p: new THREE.Vector3(), away: 0, born })); }

/* ---------- input ---------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3(), prevHit = new THREE.Vector3();
let mx = -1, my = -1, hasPrev = false, lastMove = 0;
function toWorld(cx, cy) { const r = glc.getBoundingClientRect(); ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); return ray.ray.intersectPlane(plane, hit); }
glc.addEventListener('pointermove', e => {
  mx = e.clientX; my = e.clientY;
  if (!toWorld(e.clientX, e.clientY)) return;
  const t = performance.now(), dt = Math.max(8, t - lastMove) / 1000; lastMove = t;
  if (hasPrev) { const vx = (hit.x - prevHit.x) / dt, vy = (hit.y - prevHit.y) / dt; U.uMouseVel.value.lerp(new THREE.Vector2(vx, vy), 0.35); }
  prevHit.copy(hit); hasPrev = true; U.uMouse.value.copy(hit); U.uMouseOn.value = 1; scanRest.set(hit.x, hit.y); settled = false;
});
glc.addEventListener('pointerleave', () => { U.uMouseOn.value = 0; mx = -1; hasPrev = false; });
let downAt = 0, downX = 0, downY = 0;
glc.addEventListener('pointerdown', e => { downAt = performance.now(); downX = e.clientX; downY = e.clientY; });
glc.addEventListener('pointerup', e => {
  if (performance.now() - downAt < 260 && Math.hypot(e.clientX - downX, e.clientY - downY) < 6 && toWorld(e.clientX, e.clientY)) { U.uKickPos.value.set(hit.x, hit.y); U.uKick.value = 1; }
});

/* PORTFOLIO: the whole window became a box on the page. FRAME, the rectangle the rulers are drawn around, is that box's
   edge, and the camera is pulled back until the picture fits inside it, whatever the box's size or shape. */
let SW = 1, SH = 1, FRAME = { l: 0, r: 1, t: 0, b: 1 };
function pictureExtent() { const s = pictures[S.pic], asp = s ? s.width / s.height : 1.6, X = Math.min(1.25, 0.82 * asp); return { X, Y: X / asp }; }
function size() {
  const w = SW = Math.max(1, stage.clientWidth), h = SH = Math.max(1, stage.clientHeight);
  renderer.setSize(w, h, false); camera.aspect = w / h;
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), e = pictureExtent();
  const mx = Math.min(18, w * 0.04), my = Math.min(30, h * 0.1);       // room for the corner crosses and the labels
  FRAME = { l: mx, r: w - mx, t: my, b: h - my };                       // the rulers run along the edge of the box, whatever its size
  const fw = Math.max(30, FRAME.r - FRAME.l), fh = Math.max(30, FRAME.b - FRAME.t);
  camera.position.setLength(Math.max(e.Y * 1.1 * h / (fh * t), e.X * 1.08 * h / (fw * t)));   // the picture fits inside the frame
  camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const d = Math.min(devicePixelRatio, 2); hud.width = w * d; hud.height = h * d;
  const db = renderer.getDrawingBufferSize(new THREE.Vector2()); trailRT.setSize(db.x, db.y); trailReset = true; hx.setTransform(d, 0, 0, d, 0, 0);
  renderer.clear();
}
addEventListener('resize', size);
new ResizeObserver(size).observe(stage);

/* ---------- overlay ---------- */
const v3 = new THREE.Vector3();
const f2 = n => (n < 0 ? '−' : '+') + Math.abs(n).toFixed(2);
function overlay() {
  const w = SW, h = SH, ink = S.white ? 'rgba(18,18,20,' : 'rgba(233,232,228,';
  hx.clearRect(0, 0, w, h); hx.font = `800 11px ${getComputedStyle(root).getPropertyValue('--font-sans').trim() || 'sans-serif'}`; hx.textBaseline = 'middle';
  if ('letterSpacing' in hx) hx.letterSpacing = '1.5px';
  const F = FRAME;
  if (S.marks) {
    hx.strokeStyle = ink + '0.26)'; hx.lineWidth = 1; hx.beginPath();
    for (let x = F.l + 24, i = 0; x <= F.r - 24; x += 9, i++) { const L = i % 5 === 0 ? 10 : 5; hx.moveTo(x, F.t); hx.lineTo(x, F.t + L); hx.moveTo(x, F.b); hx.lineTo(x, F.b - L); }
    for (let y = F.t + 24, i = 0; y <= F.b - 24; y += 9, i++) { const L = i % 5 === 0 ? 10 : 5; hx.moveTo(F.l, y); hx.lineTo(F.l + L, y); hx.moveTo(F.r, y); hx.lineTo(F.r - L, y); }
    for (const [cx, cy] of [[F.l, F.t], [F.r, F.t], [F.l, F.b], [F.r, F.b]]) { hx.moveTo(cx - 16, cy); hx.lineTo(cx + 16, cy); hx.moveTo(cx, cy - 16); hx.lineTo(cx, cy + 16); }
    hx.stroke();
    hx.fillStyle = ink + '0.4)';
    hx.fillText(`DRIFT ${Math.round(U.uDrift.value * 100)}`, F.r - 70, F.t - 12);
    hx.fillText(`${String(S.pic + 1).padStart(2, '0')} / ${String(packs.length).padStart(2, '0')}`, F.l + 10, F.t - 12);
    hx.fillText(`${Math.round(N * LOD_KEEP[lod]).toLocaleString('en-US')} PTS`, F.l + 10, F.b + 16);
  }
  if (S.guide) {
    lineGlow = Math.max(lineHover || lDrag ? 1 : 0, lineGlow - 0.012);
    const g = lineGlow, dx = Math.cos(LINE.a), dy = Math.sin(LINE.a), nx = U.uLineN.value.x, ny = U.uLineN.value.y;
    const P = (wx, wy) => { v3.set(wx, wy, 0).project(camera); return v3.z < 1 ? [(v3.x + 1) / 2 * w, (1 - v3.y) / 2 * h] : null; };
    const E = 2.6, A = P(LINE.x - dx * E, LINE.y - dy * E), B = P(LINE.x + dx * E, LINE.y + dy * E), C = P(LINE.x, LINE.y);
    const A2 = P(LINE.x - dx * E + nx * 3, LINE.y - dy * E + ny * 3), B2 = P(LINE.x + dx * E + nx * 3, LINE.y + dy * E + ny * 3);
    if (A && B && C && A2 && B2) {
      hx.save(); hx.beginPath(); hx.rect(F.l, F.t, F.r - F.l, F.b - F.t); hx.clip();
      hx.fillStyle = ink + (0.02 + 0.05 * g).toFixed(3) + ')';
      hx.beginPath(); hx.moveTo(A[0], A[1]); hx.lineTo(B[0], B[1]); hx.lineTo(B2[0], B2[1]); hx.lineTo(A2[0], A2[1]); hx.closePath(); hx.fill();
      hx.strokeStyle = ink + (0.22 + 0.6 * g).toFixed(3) + ')'; hx.lineWidth = 1 + g * 0.5; hx.setLineDash([7, 6]);
      hx.beginPath(); hx.moveTo(A[0], A[1]); hx.lineTo(B[0], B[1]); hx.stroke(); hx.setLineDash([]);
      hx.beginPath();
      for (let t = -E; t <= E; t += 0.3) { const p = P(LINE.x + dx * t, LINE.y + dy * t), q = P(LINE.x + dx * t + nx * 0.07, LINE.y + dy * t + ny * 0.07); if (p && q) { hx.moveTo(p[0], p[1]); hx.lineTo(q[0], q[1]); } }
      hx.stroke();
      hx.beginPath(); hx.arc(C[0], C[1], 4 + g * 2, 0, 7); hx.stroke();
      hx.restore();
      if (g > 0.05) { hx.fillStyle = ink + (0.85 * g).toFixed(3) + ')'; hx.fillText(`DRIFT LINE · ${f2(LINE.x)} ${f2(LINE.y)}`, C[0] + 12, C[1] - 12); }
    }
  }
  if (S.scan) {   // a small depth gauge under the frame: front on the left, back on the right
    const gx = F.r - 170, gy = F.b + 16, gw = 60, zf = 0.5 * U.uDepth.value + 0.04;
    hx.strokeStyle = ink + '0.3)'; hx.lineWidth = 1; hx.beginPath();
    hx.moveTo(gx, gy); hx.lineTo(gx + gw, gy); hx.moveTo(gx, gy - 3); hx.lineTo(gx, gy + 3); hx.moveTo(gx + gw, gy - 3); hx.lineTo(gx + gw, gy + 3); hx.stroke();
    if (scanOn) { const px = gx + gw * (zf - scanZ) / (2 * zf); hx.strokeStyle = ink + '0.9)'; hx.beginPath(); hx.moveTo(px, gy - 5); hx.lineTo(px, gy + 5); hx.stroke(); }
    hx.fillStyle = ink + (scanOn ? '0.85)' : '0.4)');
    hx.fillText(scanOn ? `SCAN Z ${f2(scanZ)}` : 'SCAN', gx + gw + 10, gy);
  }
  if (!S.track && !S.links) return;
  const scr = trackers.map(t => { v3.copy(t.p).project(camera); return { x: (v3.x + 1) / 2 * w, y: (1 - v3.y) / 2 * h, t, on: v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1 }; });
  if (S.links) {
    hx.lineWidth = 1.5;
    scr.forEach((a, i) => {
      if (!a.on) return;
      const near = scr.map((b, j) => ({ j, d: b.on && j !== i ? Math.hypot(a.x - b.x, a.y - b.y) : 1e9 })).sort((p, q) => p.d - q.d).slice(0, 2);
      near.forEach(n => { if (n.j > i && n.d < 1e8) {
        hx.globalAlpha = Math.max(0, 1 - Math.max(a.t.away, scr[n.j].t.away));
        hx.strokeStyle = ink + '0.5)'; hx.beginPath(); hx.moveTo(a.x, a.y); hx.lineTo(scr[n.j].x, scr[n.j].y); hx.stroke();
      } });
    });
    hx.globalAlpha = 1;
  }
  if (S.track) {
    scr.forEach((s, i) => {
      if (!s.on) return;
      const age = Math.max(0, (performance.now() - s.t.born) / 1000), enter = Math.min(1, age / 0.12);
      const bounce = 1 + Math.exp(-8 * age) * Math.cos(16 * age) * 0.24;
      hx.save(); hx.globalAlpha = enter * Math.max(0, 1 - s.t.away); hx.translate(s.x, s.y); hx.scale(bounce, bounce);
      const b = 9; hx.strokeStyle = ink + '0.9)'; hx.lineWidth = 1.1; hx.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { hx.moveTo(sx * b, sy * (b - 4)); hx.lineTo(sx * b, sy * b); hx.lineTo(sx * (b - 4), sy * b); }
      hx.moveTo(-2.5, 0); hx.lineTo(2.5, 0); hx.moveTo(0, -2.5); hx.lineTo(0, 2.5); hx.stroke();
      const A = packs[S.pic].A, c = s.t.col * 4, p = s.t.p;
      const away = Math.hypot(p.x - A[c], p.y - A[c + 1]) > 0.06;
      hx.fillStyle = ink + (away ? '0.6)' : '0.92)');
      hx.fillText(`${String(i + 1).padStart(2, '0')}  ${away ? 'SEEK' : `${f2(p.x)} ${f2(p.y)} ${f2(p.z)}`}`, b + 6, 0); hx.restore();
    });
  }
}

/* ---------- loop ---------- */
const clock = new THREE.Clock(); let frame = 0, lightAng = 0;
const TRAVEL_RATE = 2; // SWARM / MELT transitions run at a fixed 2x rate, independent of SPEED
function loop() {
  requestAnimationFrame(loop);
  try { step(); } catch (e) {
    if (frame < 30) { console.warn('frame failed, trying fewer points', e); smaller(e); }
    else { fail(e.message || e); throw e; }
  }
}
const BREATH_W = 2 * Math.PI / 5.6;        // one slow breath every 5.6 s
function step() {
  const raw = clock.getDelta(), real = Math.min(raw, 1 / 30);
  paperMix += ((S.white ? 1 : 0) - paperMix) * (1 - Math.exp(-real * 7));
  PAPER_BG.copy(PAPER_DARK).lerp(PAPER_LIGHT, paperMix);
  renderer.setClearColor(PAPER_BG, 1);
  blitMat.uniforms.uBg.value.set(5 / 255 + (242 - 5) / 255 * paperMix, 5 / 255 + (241 - 5) / 255 * paperMix, 6 / 255 + (237 - 6) / 255 * paperMix);
  blitMat.uniforms.uWhite.value = paperMix;
  const mode = points.material;
  mode.blending = paperMix > 0.5 ? THREE.NormalBlending : THREE.AdditiveBlending;
  mode.uniforms.uWhite.value = paperMix;
  baseAlpha = (0.27 + 0.38 * paperMix) * Math.sqrt(524288 / (N * LOD_KEEP[lod]));
  mode.uniforms.uAlpha.value = baseAlpha;
  const travelDuration = 0.35 + 1.6 * U.uHang.value;
  const traveling = U.uTravelTime.value - U.uTravelChange.value < travelDuration;
  const dt = real * (traveling ? TRAVEL_RATE : S.speed);
  U.uDt.value = dt; U.uTime.value += real * S.speed; U.uTravelTime.value += real * TRAVEL_RATE;
  U.uKick.value *= Math.exp(-dt * 7); U.uMouseVel.value.multiplyScalar(Math.exp(-real * 6));
  const sway = SWAY_A * Math.sin(U.uTime.value * SWAY_W);                   // the view sways on its own; a drag still wins, the sway is only a delta
  camera.position.applyAxisAngle(SWAY_AXIS, sway - swayPrev); swayPrev = sway;
  controls.update();
  gpu.compute();
  const m = points.material.uniforms;
  m.tPos.value = gpu.getCurrentRenderTarget(posVar).texture;
  const bth = U.uTime.value * BREATH_W; m.uBreath.value = (Math.sin(bth) + 0.089 * Math.sin(2.0 * bth)) / 1.0153;
  if (raw > 1 / 40) slowFrames++; else slowFrames = 0;                      // a long frame, judged on the unclamped clock
  if (slowFrames > 45 && lod < LOD_KEEP.length - 1) {
    lod++; slowFrames = 0; points.geometry.setDrawRange(0, Math.round(N * LOD_KEEP[lod])); paint(); meta();
  }
  m.tVel.value = gpu.getCurrentRenderTarget(velVar).texture;
  m.uCamZ.value = camera.position.length();
  if (S.scan) {
    const zf = 0.5 * U.uDepth.value + 0.04, PASS = 1.1, REST = 2.4;    // a quick pass through the depth, then a pause
    if (scanRestart) { scanT = 0; scanRestart = false; }
    scanT = (scanT + dt) % (PASS + REST);
    const k = scanT / PASS; scanOn = k < 1;
    scanZ = zf - 2 * zf * k;                                          // front of the picture to the back
    m.uScan.value = scanOn ? scanZ : 99;
    m.uScanW.value = 1 / Math.max(0.005, 0.016 * U.uDepth.value / 0.6);  // thin contours, scaled with the depth
  } else { m.uScan.value = 99; scanOn = false; }
  m.uLightOn.value += ((S.light ? 1 : 0) - m.uLightOn.value) * 0.08;
  lightAng += dt * 0.4;
  if (U.uMouseOn.value > 0.5) m.uLightPos.value.set(U.uMouse.value.x, U.uMouse.value.y, 0.9);
  else m.uLightPos.value.set(Math.cos(lightAng) * 1.4, Math.sin(lightAng * 0.7) * 0.9, 0.9);
  if (frame % 3 === 0) {
    try { renderer.readRenderTargetPixels(gpu.getCurrentRenderTarget(posVar), 0, 0, W, 1, rowBuf); trackers.forEach(t => { const i = t.col * 4; t.p.set(rowBuf[i], rowBuf[i + 1], rowBuf[i + 2]); t.away = Math.max(0, Math.min(1, rowBuf[i + 3])); }); } catch (e) {}
  }
  if (S.trails) {
    const fEff = 1 - Math.pow(1 - S.fade, real * 60);              // same trail length at 60 Hz or 120 Hz
    m.uAlpha.value = baseAlpha;
    fadeMat.uniforms.uFade.value = trailReset ? 1 : fEff; trailReset = false;
    renderer.setRenderTarget(trailRT); renderer.render(fadeScene, fadeCam);           // old streaks fade towards black
    const pm = points.material, blend = pm.blending;
    pm.blending = THREE.AdditiveBlending; m.uTrail.value = 1;                           // only moving grains add to the streaks
    renderer.render(scene, camera);
    pm.blending = blend; m.uTrail.value = 0;
    renderer.setRenderTarget(null); renderer.render(blitScene, fadeCam);                // paper plus streaks
    renderer.render(scene, camera);                                                     // the sharp picture, at normal contrast, on top
  } else {
    m.uAlpha.value = baseAlpha; trailReset = true;
    renderer.clear(); renderer.render(scene, camera);
  }
  overlay(); frame++;
}

/* ---------- pictures rail ---------- */
function thumbs() {
  const nav = $('pics'); nav.innerHTML = '';
  pictures.forEach((src, i) => {
    const b = document.createElement('button'); b.className = 'pic'; b.type = 'button'; b.setAttribute('aria-pressed', String(i === S.pic)); b.setAttribute('aria-label', `Picture ${i + 1}`); b.dataset.tip = `Picture ${i + 1}|${i === S.pic ? 'This is the picture showing now.' : 'Gathers the sand into this picture.'}`;
    const c = document.createElement('canvas'); c.width = c.height = 84; const x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, 84, 84); const s = Math.max(84 / src.width, 84 / src.height) * 0.9;
    x.drawImage(src, (84 - src.width * s) / 2, (84 - src.height * s) / 2, src.width * s, src.height * s);
    const n = document.createElement('i'); n.textContent = String(i + 1);
    b.append(c, n); b.addEventListener('click', () => { if (i !== S.pic) setPic(i, true); }); nav.appendChild(b);
  });
  { const a = document.createElement('button'); a.className = 'add'; a.type = 'button'; a.textContent = '+'; a.setAttribute('aria-label', 'Add pictures'); a.dataset.tip = 'Add pictures|Choose any number of your own images. The first ones replace these; after that they are added to the rail. You can also drop them anywhere on the page.'; a.addEventListener('click', () => $('pick').click()); nav.appendChild(a); }
}

async function loadFiles(files) {
  const list = [...files].filter(f => /^image\//.test(f.type)); if (!list.length) return;
  $('meta').innerHTML = `WEIGHING YOUR PICTURES<br>${N.toLocaleString('en-US')} POINTS`;
  const imgs = []; for (const f of list) { try { imgs.push(await createImageBitmap(f)); } catch (e) {} }
  if (!imgs.length) { meta(); return; }
  await new Promise(r => setTimeout(r, 30));
  const first = ownPics ? pictures.length : 0;
  pictures = ownPics ? pictures.concat(imgs) : imgs; ownPics = true;
  weighAll(); setPic(first, true);
}

/* ---------- controls ---------- */
function next() { setPic((S.pic + 1) % packs.length, true); }
$('next').addEventListener('click', next);
$('addb').addEventListener('click', () => $('pick').click());
$('pick').addEventListener('change', e => { loadFiles(e.target.files); e.target.value = ''; });
function toggleLight() { S.light = !S.light; $('light').setAttribute('aria-pressed', String(S.light)); meta(); }
$('light').addEventListener('click', toggleLight);
addEventListener('keydown', e => {   // PORTFOLIO: keys never steal the page's own scrolling and button presses
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement || e.target === lc || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'Space' && document.fullscreenElement === stage) { e.preventDefault(); next(); }
  else if (e.key === 's' || e.key === 'S') toggleLight();
});
function owDim() { $('owRow').classList.toggle('dim', !S.white); }
function setPaper(white, fromSystem) { S.white = white; if (S.trueWhite) { weighAll(); setPic(S.pic, false); } paint(); lineSync(); owDim(); siteTheme(white, fromSystem); }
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
function setDraw(k, v) { S[k] = v; if (k in window.__settings.sand) { window.__settings.sand[k] = v; saveSand(); } if (k === 'scan' && v) scanRestart = true; const b = document.querySelector(`[data-d="${k}"]`); if (b) b.setAttribute('aria-pressed', String(v)); renderer.clear(); }
/* PORTFOLIO: the sand sliders are remembered, and the contribution graph on the other pages reads the same values */
const SAND = { sDrift: 'drift', sSplash: 'splash', sGather: 'gather', sSpeed: 'speed', sTrail: 'trail' };
function saveSand() { try { localStorage.setItem('portfolio-settings', JSON.stringify(window.__settings)); } catch (e) {} markChanged(); }
for (const id in SAND) $(id).value = window.__settings.sand[SAND[id]];
for (const id in sl) { const el = $(id); sl[id](el.value / 100); el.addEventListener('input', () => {
  sl[id](el.value / 100);
  if (SAND[id]) { window.__settings.sand[SAND[id]] = +el.value; saveSand(); }
  if (id === 'sTrail' && !S.trails) setDraw('trails', true);
}); }
document.querySelectorAll('[data-d]').forEach(b => b.addEventListener('click', () => setDraw(b.dataset.d, !S[b.dataset.d])));
document.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => { S.nTrack = +b.dataset.t; document.querySelectorAll('[data-t]').forEach(o => o.setAttribute('aria-pressed', String(o === b))); pickTrackers(); }));
document.querySelectorAll('[data-tr]').forEach(b => b.addEventListener('click', () => { U.uMelt.value = +b.dataset.tr; U.uTravelChange.value = U.uTravelTime.value; document.querySelectorAll('[data-tr]').forEach(o => o.setAttribute('aria-pressed', String(o === b))); }));
document.querySelectorAll('[data-ow]').forEach(b => b.addEventListener('click', () => {
  const t = b.dataset.ow === 'true'; document.querySelectorAll('[data-ow]').forEach(o => o.setAttribute('aria-pressed', String(o === b)));
  const changed = t !== S.trueWhite; S.trueWhite = t;
  if (!S.white) { setPaper(true); note('SWITCHED TO WHITE PAPER · THIS SETTING ONLY SHOWS ON WHITE'); }
  else if (changed) { weighAll(); setPic(S.pic, false); }
}));
const lightsRow = $('lights');
function swatches() {
  lightsRow.querySelectorAll('.sw').forEach(s => s.setAttribute('aria-pressed', String(s.dataset.c === S.lightCol)));
  if (points) points.material.uniforms.uLight.value.set(S.lightCol);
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

/* PORTFOLIO: hover help is the hint line under the picture (end of this file) */
let tipEl = null; const hideTip = () => {};

/* ---------- hiding the controls (H), also the fallback for blocked full screen ---------- */
let noteTimer = 0;
function note(t) { const n = $('note'); n.textContent = t; n.classList.add('on'); clearTimeout(noteTimer); noteTimer = setTimeout(() => n.classList.remove('on'), 3800); }
function setClean(on) { document.documentElement.classList.toggle('clean', on); hideTip(); if (on) note('CONTROLS HIDDEN · PRESS H OR ESC, OR CLICK SHOW CONTROLS, TO BRING THEM BACK'); }
$('show').addEventListener('click', () => setClean(false));

/* ---------- start ---------- */
size(); lineSync();
const fontReady = document.fonts ? document.fonts.load('800 300px "Urbanist Variable"').catch(() => {}) : Promise.resolve();
function teardown() {
  if (points) { scene.remove(points); points.geometry.dispose(); points.material.dispose(); points = null; }
  if (gpu) { try { gpu.dispose(); } catch (e) {} gpu = null; }
}
function boot() {
  pictures = pictures.length ? pictures : [sample(1)];   // PORTFOLIO: one standard picture
  weighAll(); buildSim(); paint(); swatches(); owDim(); setPic(0, true);
}
function smaller(err) {
  if (H <= 128) { fail(err && err.message ? err.message : err); return false; }
  teardown(); H = H / 2; N = W * H; frame = 0; lod = 0; slowFrames = 0;     // the rebuild is already lighter; start the ladder again
  try { boot(); return true; } catch (e) { return smaller(e); }
}
let started = false;
const go = () => { if (started) return; started = true;
  setTimeout(() => {
    try { boot(); } catch (e) { console.warn('falling back to fewer points', e); if (!smaller(e)) return; }
    loop();
  }, 20);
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
$('replay').addEventListener('click', () => { U.uTravelChange.value = U.uTravelTime.value; });
$('reset').addEventListener('click', () => { pictures = [sample(1)]; ownPics = false; weighAll(); setPic(0, true); });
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

/* PORTFOLIO: every other sand control is remembered too (the contribution graph on the other pages reads the same
   values); from here on, a saved change is flagged so the page you go back to can say so */
{
  const sand = window.__settings.sand;
  for (const k of ['track', 'links', 'scan', 'marks', 'guide', 'trails']) if (sand[k] !== S[k]) setDraw(k, sand[k]);
  document.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => { sand.nTrack = +b.dataset.t; saveSand(); }));
  if (sand.nTrack !== S.nTrack) document.querySelector(`[data-t="${sand.nTrack}"]`).click();
  document.querySelectorAll('[data-tr]').forEach(b => b.addEventListener('click', () => { sand.melt = +b.dataset.tr; saveSand(); }));
  if (sand.melt) { U.uMelt.value = 1; markGroup('[data-tr]', 'tr', '1'); }
  S.lightCol = sand.lightCol; ci.value = sand.lightCol; swatches();
  if (sand.light && !S.light) toggleLight();
  const keepLight = () => { sand.light = S.light; sand.lightCol = S.lightCol; saveSand(); };
  $('light').addEventListener('click', keepLight);
  lightsRow.addEventListener('click', keepLight);
  lightsRow.addEventListener('input', keepLight);

  settingsReady = true;
}
