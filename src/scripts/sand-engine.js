/* The sand itself: the Particle Study simulation, lifted out of the Settings page so that every picture on the
   site is made of the same grains and obeys the same controls.
     - src/scripts/particle-study.js  the Settings page: all the knobs, a picture you can drag and drop
     - src/scripts/sand-image.ts      every <SandImage> on the site: the same sand, behind the words
   A picture is weighed into 262,144 or 524,288 grains, each with a depth guessed from the picture's own
   brightness; where they go is worked out on the GPU every frame. Copied from
   github.com/Naveen77qwerty/Particle-Study. */
import * as THREE from 'three';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const LIGHTS = [['Bone', '#ffe9c4'], ['Ice', '#d4e6ff'], ['Amber', '#ffa63d'], ['Ember', '#ff5a3a'], ['Jade', '#3fe0b5'], ['Violet', '#9b85ff']];

/* ---------- the standard picture, until real ones are dropped in ---------- */
export function sample() {
  const c = document.createElement('canvas'); c.width = 960; c.height = 600;
  const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 960, 600);
  const g = x.createRadialGradient(390, 230, 10, 480, 300, 250);
  g.addColorStop(0, '#fff'); g.addColorStop(0.45, '#c4c4c4'); g.addColorStop(0.9, '#262626'); g.addColorStop(1, '#0b0b0b');
  x.fillStyle = g; x.beginPath(); x.arc(480, 300, 250, 0, 7); x.fill();
  for (let i = 0; i < 300; i++) { const cx = 230 + Math.random() * 500, cy = 50 + Math.random() * 500, rr = 3 + Math.random() ** 2 * 40; x.fillStyle = `rgba(0,0,0,${0.12 + Math.random() * 0.3})`; x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,255,255,.18)'; x.lineWidth = 1.5; x.beginPath(); x.arc(cx - 1, cy - 1, rr, 3.4, 5.4); x.stroke(); }
  x.globalCompositeOperation = 'destination-in'; x.beginPath(); x.arc(480, 300, 250, 0, 7); x.fill();
  return c;
}

/* ---------- the sand, on the GPU ---------- */
const COMMON = `
uniform sampler2D tA;
uniform float uTime, uDt, uTravelTime, uTravelChange, uHang, uMelt, uSplash, uDrift, uDepth, uMouseOn, uKick, uRest;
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
float grainRest(vec2 home, vec2 p){
  if (uRest < 1.0) return uRest;
  float movement = uMouseOn * smoothstep(0.02, 0.15, length(uMouseVel));
  float mouseDist = min(distance(home, uMouse.xy), distance(p, uMouse.xy));
  float kickDist = min(distance(home, uKickPos), distance(p, uKickPos));
  float mouse = movement * (1.0 - smoothstep(0.22, 0.42, mouseDist));
  float kick = smoothstep(0.001, 0.01, uKick) * (1.0 - smoothstep(0.65, 0.85, kickDist));
  return 1.0 - max(mouse, kick);
}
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
  gl_FragColor = vec4(v * (1.0 - grainRest(home.xy, p.xy)), 1.0);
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
  float rest = grainRest(home.xy, P.xy);
  gl_FragColor = vec4(mix(P.xyz + v * uDt, home, rest), life * (1.0 - rest));
}`;
const ptsVert = `
uniform sampler2D tPos; uniform sampler2D tVel; uniform sampler2D tA; uniform sampler2D tB; uniform sampler2D tColor;
uniform float uSize, uCamZ, uScan, uLightOn, uBreath, uFlat; uniform vec3 uLightPos; uniform vec2 uScanO; uniform float uScanW;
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
  float aBase = (0.2 + 0.8 * A.w) * fade * (1.0 + min(sp * 0.2, 0.7)) * (0.85 + 0.3 * B.z);
  // a cloud that is being read as a picture wants none of that weighting: each grain, its own colour, full strength
  vA = mix(aBase, fade, uFlat);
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
uniform float uPremul, uMaskOn; uniform vec2 uRes; uniform sampler2D uMask;
varying float vMove; varying float vWake;
varying float vA; varying float vShade; varying float vScan; varying vec3 vColor;
void main(){
  vec2 c = gl_PointCoord - 0.5; if (dot(c, c) > 0.25) discard;
  vec3 col = mix(vColor, uLight * mix(1.2, 0.5, uWhite), clamp(vShade * 1.1, 0.0, 1.0) * uLightOn);
  col = mix(col, mix(vec3(0.0), vColor, uColorImage), uWhite);
  float a = uAlpha * vA * mix(1.0, 0.25 + 1.5 * vShade, uLightOn) * (1.0 + vScan * 3.0) * (1.0 - 0.55 * vWake * (1.0 - vScan));
  // the words on the page keep their own space: the grains give way under them
  if (uMaskOn > 0.5) a *= 1.0 - texture2D(uMask, vec2(gl_FragCoord.x / uRes.x, 1.0 - gl_FragCoord.y / uRes.y)).a;
  if (uTrail > 0.5) { float ta = a * vMove * uTrailGain; vec3 tc = mix(vec3(1.0) - col, col, uWhite); gl_FragColor = vec4(tc * mix(1.0, ta, uPremul), ta); return; }
  gl_FragColor = vec4(col * mix(1.0, a, uPremul), a);
}`;

/* ---------- weighing: a picture becomes N grains, with a guessed depth and its slope ---------- */
const PHOTO_CORNER = 0.045; // fraction of the photo's shorter edge
function weigh(src, flip, N, even, rounded) {
  const sc = Math.min(1, 520 / Math.max(src.width, src.height));
  const w = Math.max(4, Math.round(src.width * sc)), h = Math.max(4, Math.round(src.height * sc));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  if (rounded) {
    x.beginPath();
    x.roundRect(0, 0, w, h, Math.min(w, h) * PHOTO_CORNER);
    x.clip();
  }
  x.drawImage(src, 0, 0, w, h);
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
  /* Where the grains go. Normally they crowd into the bright half of the tones and leave the paper to be the
     dark half: that is what makes a cloud read as a picture, but it also means the paper is half the picture,
     so the picture changes when the paper does. A picture that has to keep its own colours (`even`) cannot
     borrow the paper like that — the grains spread over every pixel alike, each paints the colour it was
     sampled with, and the photograph is the same photograph on black paper or bone. */
  for (let i = 0; i < n; i++) { const v = (inv ? 1 - L[i] : L[i]) * Al[i]; T[i] = v; Wt[i] = even ? Al[i] : v < 0.035 ? 0 : Math.pow(v, 1.2); }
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

/* Adaptive detail. When frames run long the cloud sheds grains and draws the rest larger, so it keeps
   its weight. Measured on the reference: 524,288 points at size 1.300, then 262,144 at 1.609, then
   131,072 at 2.276. It only ever stepped down, so neither does this. */
const LOD_KEEP = [1, 0.5, 0.25], LOD_SIZE = [1, 1.238, 1.751];
/* and its view sways in azimuth. Recovered from the reference's view-projection matrix:
   uVP[8]/uVP[0] = tan(theta) gives theta = +/-0.1598 rad (9.15 deg); uVP[0] = S*cos(theta) folds
   the period in half, so the 13.66 s seen there is a 27.3 s sway. */
const SWAY_W = 2 * Math.PI / 27.3, SWAY_A = 0.1598, SWAY_AXIS = new THREE.Vector3(0, 1, 0);
const BREATH_W = 2 * Math.PI / 5.6;        // one slow breath every 5.6 s
const TRAVEL_RATE = 2;                     // SWARM / MELT transitions run at a fixed 2x rate, independent of SPEED
const quadV = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
// three.js dims an sRGB clear colour, so the paper is given as linear values.
const raw = hex => new THREE.Color().setRGB(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255, THREE.LinearSRGBColorSpace);
const PAPER_DARK = raw(0x050506), PAPER_LIGHT = raw(0xf2f1ed);

/**
 * One cloud of sand on one canvas.
 * @param {object} o
 *   canvas, hud        the WebGL canvas and the 2D canvas the rulers and trackers are drawn on
 *   host               the element whose size the canvas follows
 *   frameOf()          the box the picture is drawn in, in CSS pixels inside the canvas; the default is the whole
 *                      canvas less a margin, which is what the Settings page wants
 *   interactive        drag to turn the view, and the canvas takes the pointer itself
 *   transparent        no paper: the page shows through, and the grains are drawn premultiplied
 *   height             rows of the grain texture: 512 is 524,288 grains, 256 is half that
 *   maskOf()           a canvas, the size of the drawing buffer, white where words must stay legible
 *   cover              fill the box and spill over its edges, instead of fitting the whole picture inside it
 *   trueColour         the picture keeps its own colours whatever the page's colour settings say
 *   roundPhoto         round the source photo before sampling grains
 *   onMeta, onFail, onPicked
 *   afterFrame()       runs after a frame is drawn
 */
export function createSandEngine(o) {
  const root = document.documentElement;
  const W = 1024;
  let H = o.height || 512, N = W * H;
  /* trueColour: this cloud is the photograph's own colours and nothing else. The paper may turn from black to
     bone and the lamp may be lit, and the grains still carry the colour they were sampled with, weighed from the
     same tones every time. A picture asked for by its own colours should not be re-coloured by a page setting. */
  const S = { pic: 0, white: root.dataset.theme === 'light', trueWhite: false, trueColour: !!o.trueColour, melt: 0, light: false, lightCol: LIGHTS[0][1],
    track: true, links: true, scan: false, trails: false, marks: true, guide: true, nTrack: 11, speed: 1, fade: 0.052, strength: 1,
    /* How solidly the cloud is drawn, apart from how strong it is. At 1 the grains are the airy haze the Settings
       page shows; raised together they close up until the picture itself is what the grains are, which is what a
       picture coming into focus on the page does. `hud` fades the rulers and trackers out from over it. */
    gain: 1, grainSize: 1, hud: 1, flat: 0 };
  const U = {
    tA: { value: null }, uTime: { value: 0 }, uDt: { value: 1 / 60 }, uTravelTime: { value: 0 }, uTravelChange: { value: 0 }, uHang: { value: 2 }, uMelt: { value: 0 },
    uSplash: { value: 0.7 }, uDrift: { value: 0.8 }, uDepth: { value: 0.6 }, uMouseOn: { value: 0 }, uKick: { value: 0 }, uRest: { value: 0 },
    uMouse: { value: new THREE.Vector3(9, 9, 0) }, uMouseVel: { value: new THREE.Vector2() }, uKickPos: { value: new THREE.Vector2(9, 9) },
    uLineP: { value: new THREE.Vector2() }, uLineN: { value: new THREE.Vector2(1, 0) },
  };
  const fail = o.onFail || (() => {});
  const glc = o.canvas, hud = o.hud, hx = hud.getContext('2d');

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: false, alpha: !!o.transparent, preserveDrawingBuffer: true, powerPreference: 'default' });
    if (!renderer.extensions.has('EXT_color_buffer_float')) throw new Error('float');
  } catch (e) { fail(e && e.message === 'float' ? 'WebGL 2 is on, but float textures are not supported here.' : 'WebGL 2 is not available. In Chrome, turn on Settings > System > Use graphics acceleration, then relaunch.'); throw e; }
  glc.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The graphics card dropped the drawing (WebGL context lost). Reload the page.'); });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    const log = (gl.getProgramInfoLog(program) || '') + ' ' + (gl.getShaderInfoLog(vs) || '') + ' ' + (gl.getShaderInfoLog(fs) || '');
    fail('A shader would not compile on this graphics card: ' + log.trim());
  };
  renderer.autoClear = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
  camera.position.set(0, 0, 4);
  let controls = null;
  if (o.interactive) {
    controls = new OrbitControls(camera, o.orbitOn || glc);
    Object.assign(controls, { enableDamping: true, dampingFactor: 0.07, enablePan: false, enableZoom: false, minDistance: 1.4, maxDistance: 10, rotateSpeed: 0.55 });
  }

  /* trails: only moving grains are drawn into a float buffer that fades to black each frame; it is laid on the paper and the sharp picture is drawn on top, so the picture keeps its normal contrast.
     A float buffer fades all the way out; the old 8-bit screen left grey ghosts behind once trails got long. */
  const fadeScene = new THREE.Scene(), blitScene = new THREE.Scene(), fadeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const fadeMat = new THREE.ShaderMaterial({ vertexShader: quadV, fragmentShader: `uniform vec3 uBg; uniform float uFade; void main(){ gl_FragColor = vec4(uBg, uFade); }`,
    uniforms: { uBg: { value: new THREE.Vector3(0, 0, 0) }, uFade: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false });
  const trailRT = new THREE.WebGLRenderTarget(4, 4, { type: renderer.extensions.has('EXT_float_blend') ? THREE.FloatType : THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const blitMat = new THREE.ShaderMaterial({ vertexShader: quadV, fragmentShader: `uniform sampler2D tMap; uniform vec3 uBg; uniform float uWhite, uClear, uOwn; varying vec2 vUv;
    void main(){ vec3 t = texture2D(tMap, vUv).rgb;
      if (uClear > 0.5) { float a = clamp(max(max(t.r, t.g), t.b), 0.0, 1.0); gl_FragColor = vec4(mix(t, vec3(0.0), uWhite * (1.0 - uOwn)) * step(0.001, a), a); return; }
      gl_FragColor = vec4(clamp(mix(uBg + t, uBg - t, uWhite), 0.0, 1.0), 1.0); }`,
    uniforms: { tMap: { value: trailRT.texture }, uBg: { value: new THREE.Vector3(5 / 255, 5 / 255, 6 / 255) }, uWhite: { value: 0 }, uClear: { value: o.transparent ? 1 : 0 }, uOwn: { value: o.trueColour ? 1 : 0 } },
    transparent: !!o.transparent, depthTest: false, depthWrite: false });
  for (const [sc, mt] of [[fadeScene, fadeMat], [blitScene, blitMat]]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mt); q.frustumCulled = false; sc.add(q); }
  // snapPaper: start on the paper the page is already using, instead of fading to it from black
  let trailReset = true, baseAlpha = 0.27, baseSize = 1, paperMix = o.snapPaper && S.white ? 1 : 0, lod = 0, slowFrames = 0, swayPrev = 0;
  const PAPER_BG = new THREE.Color();

  let pictures = [], packs = [], gpu, posVar, velVar, points, rowBuf = new Float32Array(W * 4);
  const makeTex = arr => { const t = new THREE.DataTexture(arr, W, H, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
  const makeColorTex = arr => { const t = new THREE.DataTexture(arr, W, H, THREE.RGBAFormat, THREE.UnsignedByteType); t.needsUpdate = true; return t; };
  let maskTex = null;

  function weighAll() {
    packs.forEach(p => { p.tA.dispose(); p.tB.dispose(); p.tColor.dispose(); });
    const flip = S.white && S.trueWhite && !S.trueColour;
    packs = pictures.map(src => { const w = weigh(src, flip, N, S.trueColour, o.roundPhoto); return { A: w.A, tA: makeTex(w.A), tB: makeTex(w.B), tColor: makeColorTex(w.C), colorImage: w.colorImage }; });
    S.pic = Math.max(0, Math.min(S.pic, packs.length - 1));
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
      uniforms: { tPos: { value: null }, tVel: { value: null }, tA: U.tA, tB: { value: null }, tColor: { value: null }, uSize: { value: 1 }, uCamZ: { value: 4 }, uScan: { value: 99 }, uBreath: { value: 0 }, uFlat: { value: 0 },
        uLightOn: { value: 0 }, uWhite: { value: 0 }, uColorImage: { value: 0 }, uTrail: { value: 0 }, uTrailGain: { value: 0.6 }, uScanO: { value: new THREE.Vector2() }, uScanW: { value: 60 }, uLightPos: { value: new THREE.Vector3(0, 0, 1) }, uColor: { value: new THREE.Color() }, uLight: { value: new THREE.Color() }, uAlpha: { value: 0.3 },
        uPremul: { value: o.transparent ? 1 : 0 }, uMaskOn: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uMask: { value: null } } });
    points = new THREE.Points(geo, mat); points.frustumCulled = false; scene.add(points);
  }

  function setPic(i, travel) {
    S.pic = i; U.tA.value = packs[i].tA; points.material.uniforms.tB.value = packs[i].tB; points.material.uniforms.tColor.value = packs[i].tColor;
    points.material.uniforms.uColorImage.value = S.trueColour || packs[i].colorImage ? 1 : 0;
    if (travel) U.uTravelChange.value = U.uTravelTime.value;
    pickTrackers(); o.onPicked && o.onPicked(i); meta(); size();
  }
  const pointsNow = () => Math.round(N * LOD_KEEP[lod]);
  function meta() { o.onMeta && o.onMeta(`${String(S.pic + 1).padStart(2, '0')} / ${String(packs.length).padStart(2, '0')} · ${S.light ? 'LIT' : 'UNLIT'}<br>${pointsNow().toLocaleString('en-US')} POINTS`); }

  function paint() {
    if (o.paperClass) root.classList.toggle('white', S.white);
    trailReset = true;
    const m = points.material;
    m.uniforms.uColor.value.set(S.white ? '#18181a' : '#f1eee6');
    m.uniforms.uLight.value.set(S.lightCol);
    baseSize = 1.05 * renderer.getPixelRatio() * LOD_SIZE[lod];
    m.uniforms.uSize.value = baseSize * S.grainSize;
    m.needsUpdate = true;
    renderer.clear();
  }

  /* ---------- trackers: real grains read back from the GPU ---------- */
  let trackers = [];
  /* scan: a slice of light passes through the picture's depth, front to back, then rests */
  let scanRestart = true, scanT = 0, scanZ = 0, scanOn = false;
  function pickTrackers() { const born = performance.now(); trackers = Array.from({ length: S.nTrack }, () => ({ col: Math.floor(Math.random() * W), p: new THREE.Vector3(), away: 0, born })); }

  /* ---------- input ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3(), prevHit = new THREE.Vector3();
  let hasPrev = false, lastMove = 0;
  function toWorld(cx, cy) {
    const r = glc.getBoundingClientRect();
    ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera); return ray.ray.intersectPlane(plane, hit);
  }
  function pointerAt(cx, cy) {
    if (!toWorld(cx, cy)) return;
    const t = performance.now(), dt = Math.max(8, t - lastMove) / 1000; lastMove = t;
    if (hasPrev) { const vx = (hit.x - prevHit.x) / dt, vy = (hit.y - prevHit.y) / dt; U.uMouseVel.value.lerp(new THREE.Vector2(vx, vy), 0.35); }
    prevHit.copy(hit); hasPrev = true; U.uMouse.value.copy(hit); U.uMouseOn.value = 1;
  }
  const pointerOff = () => { U.uMouseOn.value = 0; hasPrev = false; };
  function kickAt(cx, cy) { if (toWorld(cx, cy)) { U.uKickPos.value.set(hit.x, hit.y); U.uKick.value = 1; } }
  if (o.interactive) {
    let downAt = 0, downX = 0, downY = 0;
    glc.addEventListener('pointermove', e => pointerAt(e.clientX, e.clientY));
    glc.addEventListener('pointerleave', pointerOff);
    glc.addEventListener('pointerdown', e => { downAt = performance.now(); downX = e.clientX; downY = e.clientY; });
    glc.addEventListener('pointerup', e => { if (performance.now() - downAt < 260 && Math.hypot(e.clientX - downX, e.clientY - downY) < 6) kickAt(e.clientX, e.clientY); });
  }

  /* The window became a box on the page. FRAME, the rectangle the rulers are drawn around, is that box's edge, and
     the camera is pulled back until the picture fits inside it, whatever the box's size or shape. */
  let SW = 1, SH = 1, FRAME = { l: 0, r: 1, t: 0, b: 1 };
  function pictureExtent() { const s = pictures[S.pic], asp = s ? s.width / s.height : 1.6, X = Math.min(1.25, 0.82 * asp); return { X, Y: X / asp }; }
  function reframe() {
    const w = SW, h = SH;
    camera.aspect = w / h;
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), e = pictureExtent();
    const mx = Math.min(18, w * 0.04), my = Math.min(30, h * 0.1);       // room for the corner crosses and the labels
    FRAME = (o.frameOf && o.frameOf(w, h)) || { l: mx, r: w - mx, t: my, b: h - my };
    const fw = Math.max(30, FRAME.r - FRAME.l), fh = Math.max(30, FRAME.b - FRAME.t);
    // `cover`: the box is filled edge to edge and whatever does not fit falls outside it, the way a background
    // photograph fills its section at any shape of screen; otherwise the picture is fitted inside the box
    // About photos share this frame with a contained original, so they use the full fit without camera padding.
    const padY = o.fitFrame ? 1 : 1.1, padX = o.fitFrame ? 1 : 1.08;
    camera.position.setLength(Math[o.cover ? 'min' : 'max'](e.Y * padY * h / (fh * t), e.X * padX * h / (fw * t)));
    const cx = (FRAME.l + FRAME.r) / 2, cy = (FRAME.t + FRAME.b) / 2;    // a box off the middle of the canvas tilts the lens instead of
    if (Math.abs(cx - w / 2) > 0.5 || Math.abs(cy - h / 2) > 0.5) camera.setViewOffset(w, h, w / 2 - cx, h / 2 - cy, w, h);
    else camera.clearViewOffset();                                       // cropping it, so grains still swarm in from outside the box
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }
  function size() {
    const host = o.host || glc;
    const w = SW = Math.max(1, host.clientWidth), h = SH = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false);
    reframe();
    const d = Math.min(devicePixelRatio, 2); hud.width = w * d; hud.height = h * d;
    const db = renderer.getDrawingBufferSize(new THREE.Vector2()); trailRT.setSize(db.x, db.y); trailReset = true; hx.setTransform(d, 0, 0, d, 0, 0);
    if (points) points.material.uniforms.uRes.value.set(db.x, db.y);
    renderer.clear();
  }
  /* ---------- overlay ---------- */
  const v3 = new THREE.Vector3();
  const f2 = n => (n < 0 ? '−' : '+') + Math.abs(n).toFixed(2);
  const project = (wx, wy) => { v3.set(wx, wy, 0).project(camera); return v3.z < 1 ? [(v3.x + 1) / 2 * SW, (1 - v3.y) / 2 * SH] : null; };
  const photoMatrix = new THREE.Matrix4(), photoPlane = new THREE.Matrix4();
  function photoTransform({ left, top, width, height }) {
    if (!width || !height) return { transform: '', clipPath: '' };
    const { X, Y } = pictureExtent();
    // Map the CSS background's contained pixels onto the same plane as the settled sand.
    const scale = Math.max(2 * X / width, 2 * Y / height);
    photoPlane.set(
      scale, 0, 0, -width * scale / 2,
      0, -scale, 0, height * scale / 2,
      0, 0, 1, 0,
      0, 0, 0, 1,
    );
    photoMatrix.set(
      SW / 2, 0, 0, SW / 2 - left,
      0, -SH / 2, 0, SH / 2 - top,
      0, 0, 1, 0,
      0, 0, 0, 1,
    ).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse).multiply(photoPlane);
    const photoWidth = 2 * X / scale, photoHeight = 2 * Y / scale;
    const insetX = Math.max(0, (width - photoWidth) / 2);
    const insetY = Math.max(0, (height - photoHeight) / 2);
    const radius = o.roundPhoto ? Math.min(photoWidth, photoHeight) * PHOTO_CORNER : 0;
    return {
      transform: `matrix3d(${photoMatrix.elements.map(value => value.toFixed(8)).join(',')})`,
      clipPath: `inset(${insetY.toFixed(2)}px ${insetX.toFixed(2)}px round ${radius.toFixed(2)}px)`,
    };
  }
  function overlay() {
    const hudA = S.strength * S.hud;
    const ink = S.white ? 'rgba(18,18,20,' : 'rgba(233,232,228,';
    hx.clearRect(0, 0, SW, SH);
    hx.globalAlpha = hudA;
    hx.font = `800 11px ${getComputedStyle(root).getPropertyValue('--font-sans').trim() || 'sans-serif'}`; hx.textBaseline = 'middle';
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
      hx.fillText(`${pointsNow().toLocaleString('en-US')} PTS`, F.l + 10, F.b + 16);
    }
    if (S.guide) {
      const g = o.lineGlow ? o.lineGlow() : 0, dx = Math.cos(LINE.a), dy = Math.sin(LINE.a), nx = U.uLineN.value.x, ny = U.uLineN.value.y;
      const E = 2.6, A = project(LINE.x - dx * E, LINE.y - dy * E), B = project(LINE.x + dx * E, LINE.y + dy * E), C = project(LINE.x, LINE.y);
      const A2 = project(LINE.x - dx * E + nx * 3, LINE.y - dy * E + ny * 3), B2 = project(LINE.x + dx * E + nx * 3, LINE.y + dy * E + ny * 3);
      if (A && B && C && A2 && B2) {
        hx.save(); hx.beginPath(); hx.rect(F.l, F.t, F.r - F.l, F.b - F.t); hx.clip();
        hx.fillStyle = ink + (0.02 + 0.05 * g).toFixed(3) + ')';
        hx.beginPath(); hx.moveTo(A[0], A[1]); hx.lineTo(B[0], B[1]); hx.lineTo(B2[0], B2[1]); hx.lineTo(A2[0], A2[1]); hx.closePath(); hx.fill();
        hx.strokeStyle = ink + (0.22 + 0.6 * g).toFixed(3) + ')'; hx.lineWidth = 1 + g * 0.5; hx.setLineDash([7, 6]);
        hx.beginPath(); hx.moveTo(A[0], A[1]); hx.lineTo(B[0], B[1]); hx.stroke(); hx.setLineDash([]);
        hx.beginPath();
        for (let t = -E; t <= E; t += 0.3) { const p = project(LINE.x + dx * t, LINE.y + dy * t), q = project(LINE.x + dx * t + nx * 0.07, LINE.y + dy * t + ny * 0.07); if (p && q) { hx.moveTo(p[0], p[1]); hx.lineTo(q[0], q[1]); } }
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
    if (S.track || S.links) {
      // the grain is projected where it really is, depth and all, not flattened onto the picture plane
      const scr = trackers.map(t => { v3.copy(t.p).project(camera); return { x: (v3.x + 1) / 2 * SW, y: (1 - v3.y) / 2 * SH, t, on: v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1 }; });
      if (S.links) {
        hx.lineWidth = 1.5;
        scr.forEach((a, i) => {
          if (!a.on) return;
          const near = scr.map((b, j) => ({ j, d: b.on && j !== i ? Math.hypot(a.x - b.x, a.y - b.y) : 1e9 })).sort((p, q) => p.d - q.d).slice(0, 2);
          near.forEach(n => { if (n.j > i && n.d < 1e8) {
            hx.globalAlpha = hudA * Math.max(0, 1 - Math.max(a.t.away, scr[n.j].t.away));
            hx.strokeStyle = ink + '0.5)'; hx.beginPath(); hx.moveTo(a.x, a.y); hx.lineTo(scr[n.j].x, scr[n.j].y); hx.stroke();
          } });
        });
        hx.globalAlpha = hudA;
      }
      if (S.track) {
        scr.forEach((s, i) => {
          if (!s.on) return;
          const age = Math.max(0, (performance.now() - s.t.born) / 1000), enter = Math.min(1, age / 0.12);
          const bounce = 1 + Math.exp(-8 * age) * Math.cos(16 * age) * 0.24;
          hx.save(); hx.globalAlpha = hudA * enter * Math.max(0, 1 - s.t.away); hx.translate(s.x, s.y); hx.scale(bounce, bounce);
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
    // the words give way nothing: the rulers and read-outs are rubbed out under them
    const mask = o.maskOf && o.maskOf();
    if (mask) { hx.save(); hx.globalCompositeOperation = 'destination-out'; hx.globalAlpha = 1; hx.drawImage(mask, 0, 0, SW, SH); hx.restore(); }
    hx.globalAlpha = 1;
  }

  /* ---------- the drift line ---------- */
  const LINE = { x: 0.42, y: 0.0, a: Math.PI / 2 - 0.12, side: -1 };
  function setLine(next) {
    Object.assign(LINE, next);
    const dx = Math.cos(LINE.a), dy = Math.sin(LINE.a);
    U.uLineP.value.set(LINE.x, LINE.y);
    U.uLineN.value.set(-dy * LINE.side, dx * LINE.side);
  }
  setLine({});

  /* ---------- loop ---------- */
  const clock = new THREE.Clock(); let frame = 0, lightAng = 0, raf = 0, running = false, forcedDt = 0;
  const isGathering = () => U.uTravelTime.value - U.uTravelChange.value < 0.35 + 1.6 * U.uHang.value;
  function step() {
    const rawDt = forcedDt || clock.getDelta(), real = Math.min(rawDt, 1 / 30);
    paperMix += ((S.white ? 1 : 0) - paperMix) * (1 - Math.exp(-real * 7));
    PAPER_BG.copy(PAPER_DARK).lerp(PAPER_LIGHT, paperMix);
    renderer.setClearColor(PAPER_BG, o.transparent ? 0 : 1);
    blitMat.uniforms.uBg.value.set(5 / 255 + (242 - 5) / 255 * paperMix, 5 / 255 + (241 - 5) / 255 * paperMix, 6 / 255 + (237 - 6) / 255 * paperMix);
    blitMat.uniforms.uWhite.value = paperMix;
    const mode = points.material;
    mode.blending = o.transparent || paperMix > 0.5 ? THREE.NormalBlending : THREE.AdditiveBlending;
    mode.uniforms.uWhite.value = paperMix;
    baseAlpha = (0.27 + 0.38 * Math.max(paperMix, o.transparent ? 0.5 : 0)) * Math.sqrt(524288 / (N * LOD_KEEP[lod])) * S.strength * S.gain;
    mode.uniforms.uAlpha.value = baseAlpha;
    mode.uniforms.uSize.value = baseSize * S.grainSize;
    const traveling = isGathering();
    const dt = real * (traveling ? TRAVEL_RATE : S.speed);
    U.uDt.value = dt; U.uTime.value += real * S.speed; U.uTravelTime.value += real * TRAVEL_RATE;
    U.uKick.value *= Math.exp(-dt * 7); U.uMouseVel.value.multiplyScalar(Math.exp(-real * 6));
    const sway = o.sway === false ? 0 : SWAY_A * Math.sin(U.uTime.value * SWAY_W);   // the view sways on its own; a drag still wins, the sway is only a delta
    camera.position.applyAxisAngle(SWAY_AXIS, sway - swayPrev); swayPrev = sway;
    if (controls) controls.update();
    if (o.beforeFrame) o.beforeFrame();
    gpu.compute();
    const m = points.material.uniforms;
    m.tPos.value = gpu.getCurrentRenderTarget(posVar).texture;
    const bth = U.uTime.value * BREATH_W; m.uBreath.value = (Math.sin(bth) + 0.089 * Math.sin(2.0 * bth)) / 1.0153 * (1 - S.flat);
    m.uFlat.value = S.flat;
    if (rawDt > 1 / 40) slowFrames++; else slowFrames = 0;                    // a long frame, judged on the unclamped clock
    if (slowFrames > 45 && lod < LOD_KEEP.length - 1 && U.uRest.value < 1) {
      lod++; slowFrames = 0; points.geometry.setDrawRange(0, pointsNow()); paint(); meta();
    }
    m.tVel.value = gpu.getCurrentRenderTarget(velVar).texture;
    m.uCamZ.value = camera.position.length();
    if (S.scan && U.uRest.value < 1) {
      const zf = 0.5 * U.uDepth.value + 0.04, PASS = 1.1, REST = 2.4;    // a quick pass through the depth, then a pause
      if (scanRestart) { scanT = 0; scanRestart = false; }
      scanT = (scanT + dt) % (PASS + REST);
      const k = scanT / PASS; scanOn = k < 1;
      scanZ = zf - 2 * zf * k;                                          // front of the picture to the back
      m.uScan.value = scanOn ? scanZ : 99;
      m.uScanW.value = 1 / Math.max(0.005, 0.016 * U.uDepth.value / 0.6);  // thin contours, scaled with the depth
    } else { m.uScan.value = 99; scanOn = false; }
    m.uLightOn.value += ((S.light && !S.trueColour ? 1 : 0) - m.uLightOn.value) * 0.08;
    lightAng += dt * 0.4;
    if (U.uMouseOn.value > 0.5) m.uLightPos.value.set(U.uMouse.value.x, U.uMouse.value.y, 0.9);
    else m.uLightPos.value.set(Math.cos(lightAng) * 1.4, Math.sin(lightAng * 0.7) * 0.9, 0.9);
    if (frame % 3 === 0) {
      try { renderer.readRenderTargetPixels(gpu.getCurrentRenderTarget(posVar), 0, 0, W, 1, rowBuf); trackers.forEach(t => { const i = t.col * 4; t.p.set(rowBuf[i], rowBuf[i + 1], rowBuf[i + 2]); t.away = Math.max(0, Math.min(1, rowBuf[i + 3])); }); } catch (e) {}
    }
    // the grains give way under the words
    const mask = o.maskOf && o.maskOf();
    if (mask) {
      // flipY off: the shader already turns gl_FragCoord the right way up for a canvas drawn top-down
      if (!maskTex) { maskTex = new THREE.Texture(); maskTex.minFilter = maskTex.magFilter = THREE.LinearFilter; maskTex.flipY = false; }
      maskTex.image = mask; maskTex.needsUpdate = true; m.uMask.value = maskTex; m.uMaskOn.value = 1;
    } else m.uMaskOn.value = 0;
    const disturbed = U.uKick.value > 0.001 || (U.uMouseOn.value > 0.5 && U.uMouseVel.value.lengthSq() > 0.0004);
    if (S.trails && (U.uRest.value < 1 || disturbed)) {
      const fEff = 1 - Math.pow(1 - S.fade, real * 60);              // same trail length at 60 Hz or 120 Hz
      m.uAlpha.value = baseAlpha;
      fadeMat.uniforms.uFade.value = trailReset ? 1 : fEff; trailReset = false;
      renderer.setRenderTarget(trailRT); renderer.render(fadeScene, fadeCam);           // old streaks fade towards black
      const pm = points.material, blend = pm.blending;
      pm.blending = THREE.AdditiveBlending; m.uTrail.value = 1;                           // only moving grains add to the streaks
      renderer.render(scene, camera);
      pm.blending = blend; m.uTrail.value = 0;
      renderer.setRenderTarget(null);
      if (o.transparent) renderer.clear();                                                 // no paper to cover the last frame
      renderer.render(blitScene, fadeCam);                                                 // paper plus streaks
      renderer.render(scene, camera);                                                     // the sharp picture, at normal contrast, on top
    } else {
      m.uAlpha.value = baseAlpha; trailReset = true;
      renderer.clear(); renderer.render(scene, camera);
    }
    overlay(); frame++;
    o.afterFrame?.();
  }
  function loop() {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    try { step(); } catch (e) {
      if (frame < 30) { console.warn('frame failed, trying fewer points', e); smaller(e); }
      else { running = false; fail(e.message || e); throw e; }
    }
  }

  function teardown() {
    if (points) { scene.remove(points); points.geometry.dispose(); points.material.dispose(); points = null; }
    if (gpu) { try { gpu.dispose(); } catch (e) {} gpu = null; }
  }
  function boot() {
    pictures = pictures.length ? pictures : [sample()];
    weighAll(); buildSim(); paint(); setPic(Math.min(S.pic, packs.length - 1), true);
  }
  function smaller(err) {
    if (H <= 128) { fail(err && err.message ? err.message : err); return false; }
    teardown(); H = H / 2; N = W * H; frame = 0; lod = 0; slowFrames = 0;     // the rebuild is already lighter; start the ladder again
    try { boot(); return true; } catch (e) { return smaller(e); }
  }

  return {
    S, U, LINE, setLine, size, reframe, paint, meta, pickTrackers, weighAll, setPic, controls, isGathering,
    get total() { return N; },
    get pictures() { return pictures; },
    get count() { return packs.length; },
    get frameBox() { return FRAME; },
    points: () => pointsNow(),
    project, photoTransform,
    clear: () => renderer.clear(),
    restartScan: () => { scanRestart = true; },
    replay: () => { U.uTravelChange.value = U.uTravelTime.value; },
    setLightColour: c => { S.lightCol = c; if (points) points.material.uniforms.uLight.value.set(c); },
    reweigh: () => { if (!packs.length) return; weighAll(); setPic(S.pic, false); },
    // the pictures to weigh when the sand first starts; nothing is built yet, so nothing is drawn
    prime(list) { pictures = list; },
    setPictures(list, index, travel) { pictures = list; weighAll(); setPic(Math.max(0, Math.min(index | 0, packs.length - 1)), travel !== false); },
    pointerAt, pointerOff, kickAt,
    start() {
      if (!points) { try { boot(); } catch (e) { console.warn('falling back to fewer points', e); if (!smaller(e)) return false; } }
      // the first frame is drawn at once, as it always was; only a restart after a pause resets the clock, so
      // that a picture scrolled back to does not jump forward by however long it was away
      if (!running) { running = true; if (frame > 0) clock.getDelta(); loop(); }
      return true;
    },
    stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
    // one frame, for when the page is still (motion off)
    // one frame by hand, for a page with motion turned off: stepped at a fixed rate so the picture can be run
    // forward to where it settles and then left alone
    once(dt) { if (!points) { try { boot(); } catch (e) { if (!smaller(e)) return; } } forcedDt = dt || 0; try { step(); } catch (e) {} forcedDt = 0; },
    dispose() { this.stop(); teardown(); packs.forEach(p => { p.tA.dispose(); p.tB.dispose(); p.tColor.dispose(); }); packs = []; trailRT.dispose(); renderer.dispose(); },
  };
}
