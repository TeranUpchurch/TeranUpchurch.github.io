import { makeGalaxy, galaxyShaders } from './galaxy.js?v=49a25959';
import { makeJourney, phoneView, REST } from './journey.js?v=26819971';
import { N, MARK_PA, buildMark, buildGlucose, buildMagnus, buildTrefoil, buildAtom, buildRain, buildSpace } from './shapes.js?v=75b28271';

// three.js is loaded only when the dots are shown, so Plain view never downloads it.
let THREE;

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const page = document.querySelector('.page');
const stage = document.querySelector('.stage');
const loader = window.dotLoader;
// Touch screens: the browser's address bar slides away as you scroll, which changes innerHeight mid-drag.
// The canvas is as tall as the screen without the bar (100lvh), so nothing resizes or moves when it does.
const touchFirst = matchMedia('(hover: none) and (pointer: coarse)').matches;
const lvhEl = document.createElement('div');
lvhEl.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100lvh;visibility:hidden;pointer-events:none';
page.appendChild(lvhEl);
let VH = innerHeight;
const measureVH = () => { VH = (touchFirst && lvhEl.offsetHeight) || innerHeight; };
measureVH();
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const MARK_S = loader.mark; // { desk, mob }: how large the mark is drawn in the intro
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
const vec = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

// Which shape each section shows, and where it sits. "side" = right half on desktop;
// "top" = upper part of the screen on phones.
const SCENES = [
  { shape: 0, desk: { x: 0, y: 0, s: MARK_S.desk }, mob: { x: 0, y: 0, s: MARK_S.mob } },
  { shape: 4, desk: { x: 'side', y: 0, s: 0.9 }, mob: { x: 0, y: 'top', s: 0.5 } },
  { shape: 1, desk: { x: 'side', y: 0, s: 0.95 }, mob: { x: 0, y: 'top', s: 0.5 } },
  { shape: 2, desk: { x: 'side', y: 0, s: 0.84 }, mob: { x: 0, y: 'top', s: 0.52 } },
  { shape: 3, desk: { x: 'side', y: 0, s: 0.95 }, mob: { x: 0, y: 'top', s: 0.52 } },
  { shape: 6, desk: { x: 'side', y: 0, s: 0.95 }, mob: { x: 0, y: 'top', s: 0.56 } },
  // The colophon's code rain fills the screen and dims behind the text.
  { shape: 5, desk: { x: 0, y: 0, s: 1, dim: 0.85 }, mob: { x: 0, y: 0, s: 1, dim: 0.9 } },
];

// ---------- sections: reveal text and pick the active shape ----------
let activeScene = 0;
let onScene = () => {};
let journeyOn = false; // once the dots are drawn, the scroll position decides (journey.js)
function setScene(i) {
  if (i === activeScene) return;
  activeScene = i;
  page.dataset.scene = String(i);
  onScene(i);
}
const sections = [...document.querySelectorAll('section[data-scene]')];
// Which way the page is being read: on phones the back-to-top button hides on the way down (styles.css).
let readAt = scrollY;
addEventListener('scroll', () => {
  const d = scrollY - readAt;
  if (scrollY + innerHeight > document.documentElement.scrollHeight - 60) { readAt = scrollY; delete page.dataset.down; return; } // the end of the page
  if (Math.abs(d) < 24) return;
  readAt = scrollY;
  if (d > 0) page.dataset.down = ''; else delete page.dataset.down;
}, { passive: true });
const io = new IntersectionObserver(
  (entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      const i = +en.target.dataset.scene;
      sections.forEach((s) => s.classList.toggle('is-active', s === en.target));
      if (!journeyOn) setScene(i);
    }
  },
  { rootMargin: '-50% 0px -50% 0px' },
);
sections.forEach((s) => io.observe(s));

// ---------- load: the counter tracks the real work ----------
// The first time a browser paints an effect (the title's sweep, the screenshots, the chart) the graphics card needs
// up to a quarter of a second to prepare it. Paint each once, all but invisibly, while the loading ring is up.
function warmPaint() {
  const w = document.createElement('div');
  w.className = 'warm';
  w.setAttribute('aria-hidden', 'true');
  w.inert = true;
  for (const sel of ['.tour', '.scorecard', '.shot', '.ba', '.highlights', '.links', '.award']) {
    const el = document.querySelector('.panel ' + sel);
    if (!el) continue;
    const c = el.cloneNode(true);
    c.querySelectorAll('img').forEach((i) => { i.loading = 'eager'; });
    w.appendChild(c);
  }
  const t = document.createElement('p');
  t.className = 'warm-title';
  t.textContent = 'Aa';
  w.appendChild(t);
  page.appendChild(w);
  setTimeout(() => w.remove(), 2600);
}
async function main() {
  loader.set(0.02);
  if (!reduce) warmPaint();
  THREE = await import('three');
  THREE.ColorManagement.enabled = false; // the hex colours below are used exactly as written
  loader.set(0.2);
  const gl = prepare(); // the graphics card starts on the effects now, while the shapes are being worked out
  const builders = [buildMark, buildGlucose, buildMagnus, buildTrefoil, buildAtom, buildRain, buildSpace];
  const shapes = [];
  for (let k = 0; k < builders.length; k++) {
    await nextFrame();
    shapes.push(builders[k]());
    loader.set(0.2 + (0.65 * (k + 1)) / builders.length);
  }
  // The text's final size decides where the galaxy sits, so wait for the fonts (the loading ring is still up).
  await Promise.all([gl.ready, document.fonts && Promise.race([document.fonts.ready, sleep(500)])]); // (a late font only moves things slightly: see fit)
  loader.set(1);
  if (!reduce) await sleep(140); // long enough to see the ring close
  start(shapes, gl.renderer);
}

// Plain view skips WebGL entirely; the dots start the first time dot view is shown.
// How fast the shapes move on their own, relative to real time. The morph between sections is unaffected.
const ANIM_SPEED = 0.55;
const isPlain = () => page.dataset.mode === 'plain';
let launched = false;
let resume = () => {};
function launch() {
  if (isPlain()) return;
  if (launched) return resume();
  launched = true;
  main().catch((err) => {
    console.error(err);
    loader.fail();
    page.dataset.phase = 'failed';
  });
}
addEventListener('modechange', launch);
launch();

// ---------- shaders ----------
const EASE = /* glsl */ `
  float easeIO(float t) { return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0; }
`;

const BODIES = 11; // in the Voyager scene (buildSpace in shapes.js)
const dotsVertex = /* glsl */ `
  #define DOTS ${N}.0
  #define BODIES ${BODIES}
  // uAnim: the shapes' own clock (orbits, airflow, spin, disk, code rain), slower than the dots' fly-in.
  uniform float uAnim;
  uniform float uTime, uAssemble, uMorph, uSize, uGlint, uShine, uScale, uRingRadius, uDim;
  uniform vec2 uHead;
  uniform vec3 uLight, uShift, uRingCenter;
  // Orbits: part 6.x dots turn about uFxA through uFxC at radius (part - 6) * 4, Kepler-fast near the middle.
  uniform float uFxO, uFxR;
  uniform vec3 uFxC, uFxA;
  // Motion (see shapes.js): how far the shape we come from / go to has spun, and about where; the electron orbits,
  // airflow speed, and the hovered part (uHi, 0 = none).
  uniform mat3 uSpunF, uSpunT, uOrbM0, uOrbM1, uOrbM2;
  uniform vec3 uSpinFC, uSpinTC;
  uniform float uHi, uFlow, uTurned;
  uniform mat3 uFlowM;  // shape space back to the airflow's plane
  // The Voyager scene: each body's place at rest, its place now (and how visible it is), and how it has turned.
  uniform vec3 uBC[BODIES];
  uniform vec4 uBP[BODIES];
  uniform mat3 uBR[BODIES];
  uniform vec4 uPla;          // Saturn: centre and radius
  uniform vec3 uPlaA, uHome;  // its axis; the direction of Earth and the Sun
  uniform vec2 uDish;         // the spacecraft's dish: how far its rim is from the middle, and its radius
  uniform vec3 uSpoke;        // a line of light laid across the rings: angle, age, strength
  uniform mat3 uView;  // explore mode turns the black hole with the galaxy
  uniform vec3 uLensV; // and its lensed images: turn on screen (cos, sin), and how edge-on the disk is seen (0 to 1)
  attribute vec3 aFromN, aTo, aToN, aFromM, aToM;
  attribute vec4 aFromI, aToI;
  // Play (see the tricks below): how far each dot is toward its other place, the visitor's own turn,
  // the pointer's glow (xy, strength) and a shockwave of light (xy, radius, strength).
  uniform float uAltK, uNoSpin;
  uniform vec3 uPin; // moves the baseball's push arrow into the plane of the ball's middle
  uniform vec4 uAtomK;        // the atom: how far each ring (x, y, z) has grown, and how far the nucleus (w) has come apart
  uniform vec3 uTri;          // the knot's three colors: where the painting began, how far round it is, how strong
  uniform vec3 uPlC, uPtr;
  uniform vec2 uPl;           // glucose: energy spreading along the bonds from uPlC (radius, strength)
  uniform int uMode;          // which section the dots are travelling to: each has its own way of arriving
  uniform float uKeep, uHiK;  // the share of dots drawn (phones draw fewer in mid-flight); how lit the hovered part is
  uniform mat3 uKnotM;
  uniform vec4 uRip;
  uniform vec2 uLap, uBurst;  // the knot's lap of light (place, strength); a radio message (how far it has gone, strength)
  uniform float uRainH;       // the code rain's height
  uniform vec4 uGap;          // where text sits over the rain (left, right, bottom, top): it dims there
  uniform float uGapDim;
  uniform mat3 uGrab;
  attribute vec3 aAlt;
  attribute float aRand, aOrder;
  varying float vB, vA, vShine, vGlint, vLens;
  varying vec4 vTint;
  ${EASE}
  mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
  mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
  const float PI = 3.14159265;
  vec3 rotA(vec3 v, vec3 A, float a) { float c = cos(a), s = sin(a); return v * c + cross(A, v) * s + A * dot(A, v) * (1.0 - c); }
  // Where a dot of motion kind m.x is now: spinning with its shape (1, 4) or carried round an electron orbit (2).
  vec3 onOrbit(vec3 v, float k) { return k < 0.5 ? uOrbM0 * v : (k < 1.5 ? uOrbM1 * v : uOrbM2 * v); }
  // Saturn's rings (kind 9): every particle is on its own orbit, faster nearer the planet (Kepler's third law).
  float ringRate(vec3 q) { return 0.8 * pow(max(length(q) / uPla.w, 0.5) / 1.5, -1.5); }
  // Stars (kind 10) drift past as the spacecraft flies on, nearer ones faster.
  float starAt(vec3 p, float seed) { return fract(seed + uAnim * 0.006 * (2.9 + p.z)); }
  vec3 moveP(vec3 p, vec3 m, mat3 spun, vec3 sc) {
    if (m.x > 6.5) {
      if (m.x > 11.5) return uPla.xyz + rotA(p - uPla.xyz, uPlaA, uAnim * m.y); // Saturn's moons, each at its real pace
      if (m.x < 7.5 || m.x > 10.5) { int k = m.x > 10.5 ? 0 : int(m.y + 0.5); return uBP[k].xyz + uBR[k] * (p - uBC[k]); }
      if (m.x > 9.5) return p + uHome * vec3(1.0, 1.0, 0.0) * (starAt(p, m.y) - 0.5) * 1.1;
      if (m.x > 8.5) { vec3 q = p - uPla.xyz; return uPla.xyz + rotA(q, uPlaA, uAnim * ringRate(q)); }
      return p;
    }
    if (m.x > 1.5 && m.x < 2.5) p = onOrbit(p, m.y);
    return (m.x > 0.5 && m.x < 2.5) || (m.x > 3.5 && m.x < 4.5) ? sc + spun * (p - sc) : p;
  }
  vec3 moveN(vec3 n, vec3 m, mat3 spun) {
    if (m.x > 6.5 && m.x < 7.5) return uBR[int(m.y + 0.5)] * n;
    if (m.x > 11.5) return rotA(n, uPlaA, uAnim * m.y); // they keep one side toward the planet
    if (m.x > 1.5 && m.x < 2.5) n = onOrbit(n, m.y);
    return (m.x > 0.5 && m.x < 2.5) || (m.x > 3.5 && m.x < 4.5) ? spun * n : n;
  }

  // The knot's centre line, and the straight end of thread (s < 0) that is still to be pulled into it.
  vec3 knotLine(float s) {
    float t = 2.0 * PI * max(s, 0.0), q = min(s, 0.0);
    return vec3(sin(t) + 2.0 * sin(2.0 * t), cos(t) - 2.0 * cos(2.0 * t), -sin(3.0 * t)) * 0.36 + vec3(2.1 * q, -0.55 * q * q, -1.2 * q);
  }
  // Between two shapes. Every section is reached in its own way, and always from uMorph alone (the scroll
  // position), so scrolling back plays it in reverse. Out: the place, how far the dot has changed from one shape's
  // kind to the other's (em), how much it takes the soft tone of a moving stream (path), and how visible it is.
  vec3 travel(vec3 pF, vec3 pT, float r2, out float em, out float path, out float seen) {
    seen = 1.0;
    vec3 p;
    if (uMode <= 1) {
      // Atom: everything spirals into the black hole, innermost first, and comes out again as one atom.
      float w = clamp((uMorph - (min(length(pF) / 1.3, 1.0) * 0.7 + r2 * 0.3) * 0.4) / 0.6, 0.0, 1.0);
      if (w < 0.5) { float f = w * 2.0; p = uFxC + rotA(pF - uFxC, uFxA, 4.5 * f * f) * (1.0 - 0.97 * f * f * (3.0 - 2.0 * f)); }
      else { float s = 1.0 - pow(2.0 - w * 2.0, 3.0); p = uFxC * (1.0 - s) + rotA(pT, vec3(0.0, 0.0, 1.0), 2.4 * (1.0 - s)) * (0.03 + 0.97 * s); }
      em = smoothstep(0.42, 0.62, w);
      path = smoothstep(0.05, 0.4, w) * (1.0 - smoothstep(0.62, 1.0, w));
      seen = mix(1.0, clamp(length(p - uFxC) / 0.5, 0.06, 1.0), path); // so many dots in one place would burn out
    } else if (uMode == 2) {
      // Glucose: the dots gather into loose atoms and bonds, which then join up, each piece in one move.
      float h = fract(sin(aToM.z * 12.9898) * 43758.5453), a = h * 6.2832, k = fract(h * 17.31);
      float s1 = smoothstep(0.0, 1.0, (uMorph - r2 * 0.22 - aOrder * 0.1) / 0.36);
      float s2 = smoothstep(0.48 + 0.18 * k, 0.8 + 0.2 * k, uMorph);
      vec3 piece = vec3(cos(a), sin(a) * 0.8, k - 0.5) * (0.4 + 0.45 * k);
      p = mix(rotA(pF, vec3(0.0, 0.0, 1.0), s1 * 1.2), pT + piece * (1.0 - s2), s1);
      em = smoothstep(0.3, 0.75, s1);
      path = 3.0 * s1 * (1.0 - s1);
    } else if (uMode == 3) {
      // Baseball: a gust carries the dots away downwind; then the air streams in from the left, and the ball
      // flies in against it, already spinning.
      vec3 fwd = vec3(uFlowM[0][0], uFlowM[1][0], uFlowM[2][0]);
      // Dots change over at different times, so the last are still leaving as the first arrive: never an empty screen.
      bool air = aToM.x > 2.5 && aToM.x < 3.5;
      float turn = 0.2 + 0.27 * (air ? r2 * 0.85 : 0.25 + 0.75 * r2);
      if (uMorph < turn) {
        float w = clamp((uMorph - turn + 0.2) / 0.2, 0.0, 1.0);
        p = pF + fwd * (2.2 * w * w); p.y += (sin(w * 5.0 + pF.y * 4.0) * 0.16 - pF.y * 0.25) * w;
        em = 0.0; path = 0.0; seen = (1.0 + 0.8 * w) * (1.0 - smoothstep(0.72, 1.0, w));
      } else {
        float o = air ? 1.0 - clamp((dot(pT, fwd) + 1.6) / 3.2, 0.0, 1.0) : 0.35 * r2 * r2;
        float w = clamp((uMorph - turn - o * 0.18) / 0.34, 0.0, 1.0), g = pow(1.0 - w, 2.4);
        p = pT + fwd * (air ? -1.9 : 2.3) * g;
        em = 1.0; path = 0.0; seen = smoothstep(0.0, 0.18, w) * (1.0 + 1.8 * (1.0 - w));
      }
    } else if (uMode == 4) {
      // Knot: the dots are wound off into one thread, and the thread is pulled along the knot's own line
      // until its two ends meet.
      float u = aToM.y, s = u - 1.0 + smoothstep(0.08, 1.0, uMorph);
      float e = smoothstep(0.0, 1.0, (uMorph - (1.0 - u) * 0.3 - r2 * 0.06) / 0.24);
      vec3 q = uKnotM * knotLine(s) + (aTo - uKnotM * knotLine(u)) * mix(0.32, 1.0, smoothstep(0.55, 1.0, uMorph));
      p = mix(rotA(pF, vec3(0.0, 0.0, 1.0), -2.2 * e), uSpinTC + uSpunT * (q - uSpinTC), e);
      em = smoothstep(0.25, 0.8, e);
      path = e * (1.0 - smoothstep(0.7, 1.0, uMorph));
      seen = mix(1.0, (1.0 - smoothstep(0.35, 0.85, -s)) * (s < 0.0 ? 0.45 : 1.0) * mix(0.34, 1.0, smoothstep(0.5, 1.0, uMorph)), e); // a thin thread is a crowded one: dimmer
    } else if (uMode == 5) {
      // Voyager: a jump through space. The knot's dots rush past us like stars, then the scene grows out of the
      // distance ahead, and the spacecraft overtakes us from behind.
      // Dots change over at different times, so stars are still rushing by when the first of the scene appears.
      float turn = 0.2 + 0.32 * r2;
      if (uMorph < turn) {
        float w = clamp((uMorph - turn + 0.26) / 0.26, 0.0, 1.0) * smoothstep(0.0, 0.1, uMorph), g = w * w * w;
        p = rotA(pF, vec3(0.0, 0.0, 1.0), 0.9 * w * w) * (1.0 + 2.2 * g) + vec3(0.0, 0.0, 2.0 * g);
        em = 0.0; path = 0.0; seen = (1.0 + 1.6 * w) * (1.0 - smoothstep(0.85, 1.0, w));
      } else {
        bool craft = aToM.x > 6.5 && aToM.x < 7.5 && aToM.y < 0.5;
        float w = clamp((uMorph - turn - (craft ? 0.06 : 0.0)) / 0.4, 0.0, 1.0), g = pow(1.0 - w, 3.0);
        if (craft) p = pT + vec3(-1.9, -1.0, 1.9) * g;
        else p = vec3(pT.xy * (1.0 - 0.96 * g) * (1.0 + 0.35 * r2 * g), pT.z - 5.0 * g * (0.6 + 0.4 * r2));
        em = 1.0; path = 0.0; seen = smoothstep(0.0, craft ? 0.2 : 0.35, w) * (1.0 + 0.8 * (1.0 - w));
      }
    } else {
      // Code rain: the scene lets go and falls; whole columns of code fall into place behind it.
      float col = fract(aToI.z), turn = 0.2 + 0.24 * fract(col * 91.7);
      if (uMorph < turn) {
        float w = clamp((uMorph - turn + 0.2) / 0.2, 0.0, 1.0);
        p = pF - vec3(0.0, 2.4 * w * w, 0.0);
        em = 0.0; seen = 1.0 - smoothstep(0.5, 1.0, w);
      } else {
        float w = clamp((uMorph - turn - fract(col * 57.31) * 0.2) / 0.34, 0.0, 1.0);
        p = pT + vec3(0.0, uRainH * 0.6 * (1.0 - w) * (1.0 - w), 0.0);
        em = 1.0; seen = smoothstep(0.0, 0.25, w);
      }
      path = 0.0;
    }
    return p;
  }

  // A ring of the atom and its electron, grown to a higher orbit (kind 2: electron k; kind 1, params 1 to 3: rings).
  vec3 grown(vec3 p, vec3 m) {
    if (m.x > 1.5 && m.x < 2.5) return p * (1.0 + 0.2 * (m.y < 0.5 ? uAtomK.x : (m.y < 1.5 ? uAtomK.y : uAtomK.z)));
    if (m.x > 0.5 && m.x < 1.5 && m.y > 0.5) return p * (1.0 + (m.y < 1.5 ? 0.2 * uAtomK.x : (m.y < 2.5 ? 0.2 * uAtomK.y : (m.y < 3.5 ? 0.2 * uAtomK.z : 0.0))));
    return p;
  }

  void main() {
    float r2 = fract(sin(aRand * 91.7) * 43758.5453);

    vec3 pT = moveP(grown(mix(aTo, aAlt, aToM.x > 0.5 && aToM.x < 1.5 && aToM.y > 3.5 ? uAtomK.w : uAltK), aToM), aToM, uSpunT, uSpinTC), local;
    if (aToM.x < 0.5 && aToI.z > 3.5 && aToI.z < 4.5) pT += uPin;
    local = pT;
    vec3 n = moveN(aToN, aToM, uSpunT);
    float em = 1.0, path = 0.0, seen = 1.0;
    if (uMorph < 1.0) { // a finished shape skips the work of the one it came from
      local = travel(moveP(grown(position, aFromM), aFromM, uSpunF, uSpinFC), pT, r2, em, path, seen);
      n = mix(moveN(aFromN, aFromM, uSpunF), n, em);
    }
    n = normalize(n + vec3(0.0, 0.0, 1e-4));
    // the knot's rope swells a little where the light passes
    if (uLap.y > 0.0 && aToM.x > 3.5 && aToM.x < 4.5 && uMorph >= 1.0) { float q = fract(uLap.x - aToM.y + 0.5) - 0.5; local += n * 0.05 * uLap.y * exp(-q * q * 700.0); }
    vec3 mot = em < 0.5 ? aFromM : aToM;
    vec4 info = mix(aFromI, aToI, em);
    float part = em < 0.5 ? aFromI.z : aToI.z;
    float ridge = info.x, thin = info.y;

    // Orbiting dots, with Doppler beaming: gas moving toward the viewer glows brighter.
    float beam = 0.0;
    float oF = (aFromI.z > 5.5 && aFromI.z < 6.5 ? 1.0 - em : 0.0) + (aToI.z > 5.5 && aToI.z < 6.5 ? em : 0.0);
    if (oF > 0.0) {
      float orbR = ((aToI.z > 5.5 && aToI.z < 6.5 ? aToI.z : aFromI.z) - 6.0) * 4.0;
      float a = uAnim * uFxO * pow(max(orbR, 0.05) / uFxR, -1.5);
      vec3 rel = local - uFxC;
      float hh = dot(rel, uFxA);
      vec3 rad = rel - hh * uFxA;
      vec3 turned = uFxC + hh * uFxA + rad * cos(a) + cross(uFxA, rad) * sin(a);
      local = mix(local, turned, oF);
      vec3 vel = cross(uFxA, turned - uFxC);
      beam = oF * dot(normalize(vel + vec3(1e-5)), vec3(0.0, 0.0, 1.0)) * smoothstep(0.0, 0.3, length(vel));
      n = normalize(mix(n, n * cos(a) + cross(uFxA, n) * sin(a) + uFxA * dot(uFxA, n) * (1.0 - cos(a)), oF));
    }

    // Turn toward the light, breathe along the normal, then move into place.
    mat3 R = uGrab * rotY(uHead.x) * rotX(uHead.y);
    vec3 lp = R * (local * uScale);
    n = normalize(R * n);
    // Explore mode: the disk turns with the galaxy. The lensed images (kinds 5, 6) always face us, as images do, and
    // only follow the disk's direction on screen.
    bool lensDot = mot.x > 4.5 && mot.x < 6.5;
    if (uTurned > 0.5) {
      if (lensDot) { mat2 T = mat2(uLensV.x, uLensV.y, -uLensV.y, uLensV.x); vec2 c0 = uFxC.xy * uScale; lp.xy = c0 + T * (lp.xy - c0); n.xy = T * n.xy; }
      else { lp = uView * lp; n = uView * n; }
    }
    lp += n * sin(uTime * 1.4 + aRand * 60.0) * 0.006;
    vec3 home = lp + uShift;
    // The dots around the pointer glow, and a click sends a small shockwave through them: a
    // bright front, and a slight shake as it passes. The pointer also parts them very slightly.
    float ripple = 0.0, glow = 0.0;
    if (uPtr.z > 0.001) { vec2 d = home.xy - uPtr.xy; float r = length(d) + 1e-4; glow = uPtr.z * exp(-r * r / 0.035); home.xy += d / r * uPtr.z * 0.013 * smoothstep(0.0, 0.12, r) * exp(-r * r / 0.05); }
    if (uRip.w > 0.001) { // a thin bright front with a short, fading tail behind it
      vec2 d = home.xy - uRip.xy; float r = length(d) + 1e-4, q = r - uRip.z;
      if (q < 0.0) home.xy += d / r * uRip.w * 0.016 * sin(-q * 20.0) * exp(q * 6.0) * smoothstep(0.0, 0.1, r);
      ripple = uRip.w * (q > 0.0 ? exp(-q * q * 900.0) : 0.6 * exp(-q * q * 220.0) + 0.4 * exp(q * 6.0));
    }

    // Entrance: leave the loader ring in the order it filled, arc forward, land.
    float e = easeIO(clamp((uAssemble - aRand * 0.45) / 0.55, 0.0, 1.0));
    float ang = aRand * 2.0 * PI;
    vec3 start = uRingCenter + vec3(sin(ang), cos(ang), 0.0) * uRingRadius * (1.0 + (r2 - 0.5) * 0.06);
    // Dots that land on the ring (the mark's beads) start where they land: the loader ring becomes the mark.
    float onRing = 1.0 - smoothstep(0.03, 0.06, abs(length(home.xy - uRingCenter.xy) / uRingRadius - 1.0));
    start = mix(start, home, onRing * step(2.5, part) * step(part, 3.5));
    vec3 pos = mix(start, home, e)
      + vec3(sin(aRand * 40.0 + uTime * 0.3), cos(aRand * 31.0), 0.9 + r2 * 1.4) * sin(e * PI) * 0.45;

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;

    vec3 toL = uLight - pos;
    float lit = max(dot(n, normalize(toL)), 0.0) / (1.0 + dot(toL, toL) * 0.32);
    float key = max(dot(n, normalize(vec3(-0.5, 0.6, 0.7))), 0.0);
    float facing = (mat3(viewMatrix) * n).z;
    float rim = pow(1.0 - abs(facing), 3.0);

    float b = 0.3 + key * 0.22 + lit * 1.5 + rim * 0.14;
    b *= mix(0.55, 1.0, smoothstep(-0.3, 0.25, facing));
    b *= ridge > 0.0 ? 1.0 + ridge * 0.7 : 1.0 + ridge * 0.5;
    b += thin * (0.26 + key * 0.3);

    float isLeaf = step(1.5, part) * step(part, 2.5);
    float isFrame = step(2.5, part) * step(part, 3.5);
    float isLens = step(3.5, part) * step(part, 4.5);
    b *= mix(1.0, 0.9, isLeaf);
    b *= mix(1.0, 0.78, isFrame);
    b *= mix(1.0, 0.7, isLens);
    b *= 0.7 + r2 * 0.5;
    // Dim crowded areas: about 14 dots per 0.04-unit cell (at full scale) is the reference tone.
    b *= pow(min(1.0, 14.0 * uScale * uScale / max(info.w, 1.0)), 0.8);
    b *= 1.0 + 0.6 * beam;

    // Airflow (kind 3): puffs travel along each streamline at the local flow speed (param = travel time).
    float flowW = (aFromM.x > 2.5 && aFromM.x < 3.5 ? 1.0 - em : 0.0) + (aToM.x > 2.5 && aToM.x < 3.5 ? em : 0.0);
    if (flowW > 0.0) {
      float g = fract((mot.y - uAnim * uFlow) / 0.42);
      // a soft oval fade: the streamlines dissolve into the background toward their ends and on the outermost lines
      vec3 fp = uFlowM * (aToM.x > 2.5 && aToM.x < 3.5 ? aTo : position);
      float fade = 1.0 - smoothstep(0.7, 1.62, length(vec2(fp.x, fp.y * 1.25)));
      b *= mix(1.0, (0.5 + 1.6 * pow(g, 3.0)) * fade, flowW); // a continuous line with long, soft glows riding along it
    }
    // Spin arrow (kind 8): pulses of light run along the arrow toward its head at the ball's own turning rate
    // (param = angle travelled / spin rate), so the direction of spin reads at a glance.
    float arrowW = (aFromM.x > 7.5 && aFromM.x < 8.5 ? 1.0 - em : 0.0) + (aToM.x > 7.5 && aToM.x < 8.5 ? em : 0.0);
    if (arrowW > 0.0) {
      float g = fract((mot.y - uAnim * uFlow) / 0.55);
      b *= mix(1.0, 1.05 + 1.9 * pow(g, 6.0), arrowW);
    }
    // With no spin there is no arrow and no lift (the ball's trick).
    if (uNoSpin > 0.0 && (arrowW > 0.5 || (isLens > 0.5 && mot.x < 0.5))) b *= 1.0 - uNoSpin;
    // Knot (kind 4): three soft lights run along the knot.
    vTint = vec4(0.0);
    float knotW = (aFromM.x > 3.5 && aFromM.x < 4.5 ? 1.0 - em : 0.0) + (aToM.x > 3.5 && aToM.x < 4.5 ? em : 0.0);
    if (knotW > 0.0) {
      float g = fract(mot.y * 3.0 - uAnim * 0.065);
      b *= mix(1.0, 0.75 + 1.7 * pow(g, 10.0), knotW);
      float q = fract(uLap.x - mot.y);                       // one light running a whole lap, with a tail behind it
      // Three colors, one for each stretch between the places where the rope passes under: the light paints them on as
      // it runs round. All three meet at every crossing, which is a proof that the knot cannot be untied.
      if (uTri.z > 0.001) {
        float done = smoothstep(0.0, 0.015, uTri.y * 1.02 - fract(mot.y - uTri.x)), arc = floor(fract(mot.y - 0.04305) * 3.0);
        vTint = vec4(arc < 0.5 ? vec3(0.36, 0.66, 0.95) : (arc < 1.5 ? vec3(0.97, 0.56, 0.34) : vec3(0.56, 0.86, 0.38)), done * uTri.z * knotW);
        b *= 1.0 + 0.5 * vTint.a;
      }
      b *= 1.0 + knotW * uLap.y * (3.2 * exp(-q * 16.0) + 2.0 * exp(-(1.0 - q) * 90.0));
    }
    // The Voyager scene (kinds 7, 9 to 12), lit by the Sun from the direction of Earth.
    float fine = 1.0, even = 0.0; // dot size (smaller dots draw finer detail), and dots of one even size and brightness, for smooth surfaces
    if (mot.x > 6.5 && mot.x < 12.5 && (mot.x < 7.5 || mot.x > 8.5)) {
      vec3 q = local - uPla.xyz;                               // from Saturn's centre, in the shape's own space
      vec3 v = lp - R * (uPla.xyz * uScale);                   // and as seen from here
      float k = mot.x < 7.5 ? floor(mot.y + 0.5) : -1.0, sun = dot(n, R * uHome), s = 1.0;
      if (k == 1.0) {                                          // Saturn: a day side, and the rings' shadow across it
        float h = -dot(q, uPlaA) / dot(uHome, uPlaA), rr = length(q + uHome * h) / uPla.w;
        s = smoothstep(-0.02, 0.12, facing) * (0.1 + 2.0 * smoothstep(-0.15, 0.8, sun)) * (h > 0.0 && rr > 1.527 && rr < 2.27 && abs(rr - 1.989) > 0.038 ? 0.34 : 1.0) * (0.7 + 0.55 * sqrt(clamp(facing, 0.0, 1.0))) * (1.0 + 0.45 * ridge);
        vTint = vec4(mix(vec3(0.86, 0.66, 0.42), vec3(1.0, 0.86, 0.6), 0.5 + 0.5 * ridge), 0.6);
      } else if (v.z < 0.0 && length(v.xy) < uPla.w * uScale) s = 0.0; // hidden behind the planet
      if (k > 1.5 || mot.x > 9.5 && (mot.x < 10.5 || mot.x > 11.5)) { // and the rings dim what is behind them
        vec3 w = vec3(0.0, 0.0, 1.0) * R; float t = -dot(q, uPlaA) / dot(w, uPlaA), rr = length(q + w * t) / uPla.w;
        if (t > 0.01 && rr > 1.5 && rr < 2.27) s *= 0.15;
      }
      if (k != 0.0 && (mot.x < 10.5 || mot.x > 11.5)) {                          // the dish is solid: it covers what is behind it
        vec3 w = vec3(0.0, 0.0, 1.0) * R, o = uBP[0].xyz + uHome * uDish.x - local;
        float t = dot(o, uHome) / dot(w, uHome);
        if (t > 0.0) s *= 0.06 + 0.94 * smoothstep(0.94, 1.02, length(w * t - o) / uDish.y);
      }
      if (mot.x > 8.5 && mot.x < 9.5) {
        float d = dot(q, uHome);
        if (d < 0.0 && length(q - uHome * d) < uPla.w) s *= 0.06;      // the planet's shadow falls on the rings
        s *= 0.95;
        vTint = vec4(0.98, 0.86, 0.66, 0.45);
        if (uSpoke.z > 0.001) {                                // the line of light winds up as the inner parts get ahead
          vec3 u1 = normalize(cross(uPlaA, vec3(0.0, 0.0, 1.0))), u2 = cross(uPlaA, u1);
          float da = atan(dot(q, u2), dot(q, u1)) - uSpoke.x - ringRate(q) * uSpoke.y;
          da = abs(fract(da / PI + 0.5) - 0.5) * PI;           // two spokes, opposite each other
          float hit = uSpoke.z * exp(-da * da * 90.0);
          s *= 1.0 + 3.6 * hit; b += 0.12 * hit;
        }
      } else if (mot.x > 11.5) {                               // a moon, or the line of its orbit
        float d = dot(q, uHome);
        if (thin > 0.9) s *= 0.5 + 2.6 * smoothstep(-0.3, 0.5, sun); else s *= thin * 1.9;
        if (d < 0.0 && length(q - uHome * d) < uPla.w) s *= 0.12;      // eclipsed by the planet
        vTint = part > 4.5 ? vec4(0.99, 0.68, 0.34, 0.75) : vec4(0.9, 0.93, 0.96, 0.4);
      } else if (mot.x > 10.5) {                               // the signal: pulses on their way home, and a message sent by a click
        float g = fract(mot.y * 3.2 - uAnim * 0.42), z = (mot.y - uBurst.x) / 0.05;
        s *= 0.06 + 2.4 * pow(g, 10.0) * (1.0 - 0.45 * mot.y) + uBurst.y * exp(-z * z);
      } else if (mot.x > 9.5) {
        float f = starAt(em < 0.5 ? position : aTo, mot.y);
        s *= smoothstep(0.0, 0.15, f) * smoothstep(1.0, 0.85, f) * (0.85 + 0.25 * sin(uTime * (0.6 + r2 * 1.6) + mot.y * 40.0)) * (0.18 + 0.8 * thin + 0.5 * ridge);
      } else if (k >= 0.0) {
        s *= uBP[int(k)].w;
        if (k == 0.0) { s *= 1.35; if (part > 4.5) vTint = vec4(1.0, 0.76, 0.32, 0.85); }
        else if (k > 1.5 && k < 9.5) s *= 0.3 + 1.15 * smoothstep(-0.1, 0.7, sun);
        else if (k > 9.5) { s *= 1.5 + 0.35 * sin(uTime * 1.7) + 2.5 * uBurst.y * smoothstep(0.9, 1.0, uBurst.x); vTint = vec4(0.5, 0.76, 1.0, 0.9); }
      }
      even = k == 1.0 || (mot.x > 8.5 && mot.x < 9.5) ? 0.85 : 0.0;
      fine = k == 0.0 ? 0.76 : (even > 0.0 ? 0.74 : mot.x > 11.5 ? (thin > 0.9 ? 0.8 : 0.62) : (mot.x > 9.5 && mot.x < 10.5 ? 0.6 + 0.35 * ridge : 0.85));
      b *= s * (k == 1.0 || mot.x > 8.5 ? 1.45 : 1.25) * mix(1.0, 0.95 / (0.7 + r2 * 0.5), even);
    }
    // Lensed light (kinds 5 and 6, the black hole). Each point of the arcs over and under the hole is an image of
    // the far side of the disk, at the same position along the disk's long axis; the clumps of hot gas there orbit
    // at the Kepler rate for their radius, so the pattern flows across the arcs with the disk, and the side
    // moving toward us is brighter (Doppler beaming). The photon ring shows the innermost gas: fast, racing spots.
    float lensW = (aFromM.x > 4.5 && aFromM.x < 6.5 ? 1.0 - em : 0.0) + (aToM.x > 4.5 && aToM.x < 6.5 ? em : 0.0);
    if (lensW > 0.0) {
      vec3 A = normalize(uFxA);
      vec3 maj = normalize(cross(A, vec3(0.0, 0.0, 1.0)));   // the disk's long axis on screen
      vec3 far = cross(A, maj);                               // toward the far side of the disk
      vec2 q = local.xy - uFxC.xy;
      float rho = length(q);
      float c = clamp(dot(q / max(rho, 1e-4), maj.xy), -1.0, 1.0);
      float lb;
      if (mot.x < 5.5) {
        float rd = mix(0.44, 1.12, clamp((rho - 0.355) / 0.145, 0.0, 1.0));
        float phi = acos(c);                                  // azimuth of the imaged point on the far side
        float sp = phi - uAnim * uFxO * pow(rd / uFxR, -1.5);
        float f = 0.8 * pow(0.5 + 0.5 * sin(3.0 * sp + 1.3), 6.0) + 0.7 * pow(0.5 + 0.5 * sin(5.0 * sp + 4.1), 8.0) + 0.55 * pow(0.5 + 0.5 * sin(8.0 * sp + 2.0), 10.0);
        vec3 P = rd * (c * maj + sqrt(1.0 - c * c) * far);
        float dop = normalize(cross(A, P)).z;
        lb = (0.45 + 1.35 * f) * (1.0 + 0.7 * dop);
        // seen more face-on (explore mode), the arcs over and under the hole fade: they belong to the edge-on view
        lb *= uLensV.z;
      } else {
        float psi = atan(q.y * maj.x - q.x * maj.y, dot(q, maj.xy)) * sign(A.z); // angle round the ring, in the disk's sense
        float sp = psi - uAnim * uFxO * 1.25;
        float g = pow(0.5 + 0.5 * cos(sp), 22.0) + 0.8 * pow(0.5 + 0.5 * cos(sp * 2.0 + 2.4), 30.0) + 0.6 * pow(0.5 + 0.5 * cos(sp * 3.0 + 0.7), 40.0);
        float flick = 0.88 + 0.12 * sin(uAnim * 7.0 + psi * 5.0);
        lb = (0.62 + 1.5 * g) * flick * (1.0 - 0.4 * c);       // the approaching side (−c) is brighter
      }
      b *= mix(1.0, lb, lensW);
    }

    // In flight: an even, soft tone, so a crowded stream doesn't burn out.
    if (path > 0.0) b = mix(b, (0.085 + 0.1 * r2 + lit * 0.04) * (0.5 + r2 * 0.9), path * 0.85);

    // The part under the cursor lights up.
    float hi = uHi > 0.5 && abs(mot.z - uHi) < 0.5 && em > 0.99 ? uHiK : 0.0;
    b *= 1.0 + hi * 1.1 + glow * 1.15 + ripple * 2.6;
    b += (glow * 0.05 + ripple * 0.16) * r2;
    if (uPl.y > 0.001) { float q = (length(aTo - uPlC) - uPl.x) / 0.16; b *= 1.0 + uPl.y * exp(-q * q); }

    // Code rain (part 7.x): each column's light falls at its own speed; glyphs glow as it passes.
    float rF = (aFromI.z > 6.9 ? 1.0 - em : 0.0) + (aToI.z > 6.9 ? em : 0.0);
    float rainHead = 0.0, rainTrail = 0.0;
    if (rF > 0.0) {
      float cs = fract(aToI.z > 6.9 ? aToI.z : aFromI.z);
      float ry = aToI.z > 6.9 ? aTo.y : position.y;
      float rb = 0.0;
      for (int h = 0; h < 2; h++) {
        float sp = 0.16 + fract(cs * 7.3 + float(h) * 0.37) * 0.22;
        float hy = uRainH * (0.54 - fract(uAnim * sp * 2.6 / uRainH + cs * 13.0 + float(h) * 0.5) * 1.3);
        float d = ry - hy;
        rainTrail = max(rainTrail, d >= 0.0 ? exp(-d * 2.6) : 0.0);
        rainHead = max(rainHead, exp(-d * d * 900.0));
      }
      float dens = pow(min(1.0, 14.0 * uScale * uScale / max(info.w, 1.0)), 0.8);
      float near = home.x - uPtr.x;                          // the columns under the cursor pour brighter
      near = exp(-near * near / 0.05) * uPtr.z;
      rb = (0.075 + rainTrail * (0.95 + 0.7 * near) + rainHead * 1.7 + lit * 0.22 + ripple * 1.3) * dens * 1.6 * (0.7 + r2 * 0.5);
      vec2 in0 = smoothstep(uGap.xz - 0.16, uGap.xz + 0.1, home.xy) * (1.0 - smoothstep(uGap.yw - 0.1, uGap.yw + 0.16, home.xy));
      rb *= mix(1.0, uGapDim, in0.x * in0.y);
      b = mix(b, rb, rF);
    }

    float glint = step(1.5, part) * step(part, 4.5) * smoothstep(0.16, 0.0, abs(home.x - uGlint));
    b += glint * 0.6 * mix(1.0, b, flowW); // on the airflow it follows the fade, so the faded ends stay dark
    float band = lp.y - lp.x * 0.5 - uShine;
    float shine = exp(-band * band * 7.0 / (uScale * uScale)); // a narrow sheen, in proportion to the shape
    b *= 1.0 + shine * 0.55; // brightens each dot in proportion, so dense parts don't flash white

    // Phones draw fewer dots in mid-flight; the last few fade out rather than vanish.
    if (uKeep < 1.0) seen *= smoothstep(uKeep, uKeep - 0.08, float(gl_VertexID) / DOTS) / sqrt(uKeep);
    vB = b * uDim * seen;
    vA = mix(0.75, 1.0, e);
    vShine = max(max(shine * 0.45, rainHead * rF), max(hi * 0.55, min(ripple, 1.0) * 0.8));
    vGlint = glint;
    vLens = max(max(isLens, rainTrail * rF * 0.8), arrowW * 0.8); // the spin arrow takes the blue tint too
    gl_PointSize = uSize * fine * mix(0.45 + r2 * r2 * 1.3, 0.88, even) * (1.0 + shine * 0.08) / -mv.z;
  }
`;

const dotsFragment = /* glsl */ `
  uniform vec3 uInk, uBlue, uCream;
  varying float vB, vA, vShine, vGlint, vLens;
  varying vec4 vTint;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c);
    if (r > 0.5) discard;
    float a = exp(-16.0 * r * r) * vA;
    vec3 ink = mix(uInk, uCream, vShine * 0.6);
    ink = mix(ink, uBlue, vLens * 0.6);
    ink = mix(ink, uBlue, vGlint * 0.45);
    ink = mix(ink, vTint.rgb, vTint.a);
    gl_FragColor = vec4(ink * vB * a, 1.0);
  }
`;

const lightVertex = /* glsl */ `
  uniform vec3 uLight; uniform float uOn, uSize;
  void main() {
    vec4 mv = modelViewMatrix * vec4(uLight, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * uOn / -mv.z;
  }
`;
const lightFragment = /* glsl */ `
  uniform float uOn;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    if (r > 1.0) discard;
    float v = smoothstep(0.14, 0.08, r) + exp(-4.0 * r) * 0.45 + exp(-12.0 * r) * 0.7;
    gl_FragColor = vec4(vec3(v * uOn), 1.0);
  }
`;

const dustVertex = /* glsl */ `
  uniform float uTime, uSize, uOn;
  attribute float aRand;
  varying float vA;
  void main() {
    vec3 p = position;
    p.y = mod(p.y + 6.0 + uTime * (0.03 + aRand * 0.05), 12.0) - 6.0;
    p.x += sin(uTime * 0.2 + aRand * 40.0) * 0.15;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * (0.5 + aRand) / -mv.z;
    vA = (0.1 + aRand * 0.18) * uOn;
  }
`;
const dustFragment = /* glsl */ `
  uniform vec3 uInk;
  varying float vA;
  void main() {
    float r = length(gl_PointCoord - 0.5);
    if (r > 0.5) discard;
    gl_FragColor = vec4(uInk * exp(-16.0 * r * r) * vA, 1.0);
  }
`;

// ---------- renderer ----------
// Turning the shaders into graphics card code takes a second or more on Windows. Asked for before the shapes are built,
// it happens meanwhile, and the page never freezes for it. start() makes its materials from the same code, so three.js
// reuses these.
const blend = () => ({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
function prepare() {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  // Reading back compiler messages makes the page wait for the compiler, so only do it while developing.
  renderer.debug.checkShaderErrors = /^(localhost|127\.)/.test(location.hostname);
  const gl = renderer.getContext(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
  for (const sh of [{ vertexShader: dotsVertex, fragmentShader: dotsFragment }, galaxyShaders(), { vertexShader: lightVertex, fragmentShader: lightFragment }, { vertexShader: dustVertex, fragmentShader: dustFragment }])
    scene.add(new THREE.Points(g, new THREE.ShaderMaterial({ ...sh, ...blend() })));
  let ready = null;
  if (gl.getExtension('KHR_parallel_shader_compile')) ready = Promise.race([renderer.compileAsync(scene, camera).catch(() => {}), sleep(8000)]);
  else { renderer.compile(scene, camera); gl.flush(); } // Firefox can't say when it is done, and only starts when flushed
  return { renderer, ready };
}

function start(shapes, renderer) {
  const dpr = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x0f110d, 1);
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const T15 = Math.tan((15 * Math.PI) / 180);
  const pointsOpts = blend();

  // The dots. "position" holds the shape we are morphing from; aTo the one we are morphing to.
  const rand = new Float32Array(N);
  for (let i = 0; i < N; i++) rand[i] = Math.random();
  const geo = new THREE.BufferGeometry();
  // One set of GPU buffers per shape. Changing shapes only points the geometry at another set.
  const sets = shapes.map((sh) => ({
    P: new THREE.BufferAttribute(sh.pos, 3), N: new THREE.BufferAttribute(sh.nrm, 3),
    I: new THREE.BufferAttribute(sh.info, 4), M: new THREE.BufferAttribute(sh.mot, 3), X: new THREE.BufferAttribute(sh.alt, 3),
  }));
  // The order the dots leave a shape in: from its top left, evenly spaced, so the stream has no clumps.
  for (const set of sets) {
    // (ranked by counting how many dots fall in each of 8192 thin slices: much quicker than sorting)
    const p = set.P.array, B = 8192, slice = new Uint16Array(N), at = new Uint32Array(B + 1), rank = new Float32Array(N);
    for (let i = 0; i < N; i++) { const v = p[i * 3] * 0.35 - p[i * 3 + 1] * 0.9; slice[i] = Math.min(B - 1, Math.max(0, ((v + 2.2) / 4.4) * B)); at[slice[i] + 1]++; }
    for (let k = 0; k < B; k++) at[k + 1] += at[k];
    for (let i = 0; i < N; i++) rank[i] = at[slice[i]]++ / N;
    set.O = new THREE.BufferAttribute(rank, 1);
  }
  const usePair = (f, t) => {
    const F = sets[f], T = sets[t];
    geo.setAttribute('position', F.P); geo.setAttribute('aFromN', F.N); geo.setAttribute('aFromI', F.I); geo.setAttribute('aFromM', F.M); geo.setAttribute('aOrder', F.O);
    geo.setAttribute('aTo', T.P); geo.setAttribute('aToN', T.N); geo.setAttribute('aToI', T.I); geo.setAttribute('aToM', T.M); geo.setAttribute('aAlt', T.X);
  };
  usePair(SCENES[activeScene].shape, SCENES[activeScene].shape);
  geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 1));

  const U = {
    uAnim: { value: 0 }, uTime: { value: 0 }, uAssemble: { value: reduce ? 1 : 0 }, uMorph: { value: 1 }, uAltK: { value: 0 }, uPin: { value: new THREE.Vector3() }, uAtomK: { value: new THREE.Vector4() }, uTri: { value: new THREE.Vector3() }, uMode: { value: 1 }, uKeep: { value: 1 }, uHiK: { value: 0 }, uKnotM: { value: new THREE.Matrix3() },  uNoSpin: { value: 0 }, uLap: { value: new THREE.Vector2() }, uBurst: { value: new THREE.Vector2() }, uRainH: { value: 4.8 }, uGap: { value: new THREE.Vector4(-9, -9, -9, -9) }, uGapDim: { value: 0.16 }, uPlC: { value: new THREE.Vector3() }, uPl: { value: new THREE.Vector2() },
    uPtr: { value: new THREE.Vector3() }, uRip: { value: new THREE.Vector4() }, uGrab: { value: new THREE.Matrix3() },
    uSize: { value: 30 * dpr }, uGlint: { value: -9 }, uShine: { value: 99 },
    uHead: { value: new THREE.Vector2() }, uLight: { value: new THREE.Vector3(0, 1.3, 2.6) },
    uShift: { value: new THREE.Vector3() }, uScale: { value: 1 }, uDim: { value: 1 },
    uRingCenter: { value: new THREE.Vector3() }, uRingRadius: { value: 1 },
    uFxO: { value: 0 }, uFxR: { value: 1 }, uFxC: { value: new THREE.Vector3() }, uFxA: { value: new THREE.Vector3(0, 1, 0) },
    uSpunF: { value: new THREE.Matrix3() }, uSpunT: { value: new THREE.Matrix3() }, uOrbM0: { value: new THREE.Matrix3() }, uOrbM1: { value: new THREE.Matrix3() }, uOrbM2: { value: new THREE.Matrix3() },
    // (axis and rad/s; the dots get the matrices above, worked out once a frame by setTurns)
    uSpinF: { value: new THREE.Vector4() }, uSpinT: { value: new THREE.Vector4() },
    uSpinFC: { value: new THREE.Vector3() }, uSpinTC: { value: new THREE.Vector3() },
    uOrb0: { value: new THREE.Vector4() }, uOrb1: { value: new THREE.Vector4() }, uOrb2: { value: new THREE.Vector4() },
    uHi: { value: 0 }, uFlow: { value: 0.8 }, uFlowM: { value: new THREE.Matrix3() }, uBC: { value: Array.from({ length: BODIES }, () => new THREE.Vector3()) }, uBP: { value: Array.from({ length: BODIES }, () => new THREE.Vector4()) }, uBR: { value: Array.from({ length: BODIES }, () => new THREE.Matrix3()) }, uPla: { value: new THREE.Vector4(0, 0, 0, 1) }, uPlaA: { value: new THREE.Vector3(0, 1, 0) }, uHome: { value: new THREE.Vector3(0, 0, 1) }, uSpoke: { value: new THREE.Vector3() }, uDish: { value: new THREE.Vector2() }, uTurned: { value: 0 }, uView: { value: new THREE.Matrix3() }, uLensV: { value: new THREE.Vector3(1, 0, 1) },
    uInk: { value: vec('#c9d4b8') }, uBlue: { value: vec('#7fa8a3') }, uCream: { value: vec('#f0e5c8') },
  };
  const atomShape = shapes.find((sh) => sh.orb);
  if (atomShape) atomShape.orb.forEach((o, k) => U['uOrb' + k].value.fromArray(o));
  const flowShape = shapes.find((sh) => sh.flow);
  if (flowShape) { U.uFlow.value = flowShape.flow; U.uFlowM.value.fromArray(flowShape.flowM); }
  const space = shapes.find((sh) => sh.space)?.space;
  const rainShape = shapes.find((sh) => sh.rainH);
  if (rainShape) U.uRainH.value = rainShape.rainH;
  const knotShape = shapes.find((sh) => sh.knotM);
  if (knotShape) U.uKnotM.value.set(...knotShape.knotM.flat());
  if (space) {
    if (space.bodies.length !== BODIES) throw new Error(`The Voyager scene has ${space.bodies.length} bodies, not ${BODIES}`);
    space.bodies.forEach((B, k) => { U.uBC.value[k].fromArray(B.c); B.kick = 0; B.ang = 0; });
    U.uPla.value.fromArray(space.planet); U.uPlaA.value.fromArray(space.axis); U.uHome.value.fromArray(space.home); U.uDish.value.fromArray(space.dish);
  }
  const turnM = new THREE.Matrix4(), turnA = new THREE.Vector3();
  const TURNS = [['uSpunF', 'uSpinF'], ['uSpunT', 'uSpinT'], ['uOrbM0', 'uOrb0'], ['uOrbM1', 'uOrb1'], ['uOrbM2', 'uOrb2']];
  function setTurns() {
    for (const [to, from] of TURNS) { const v = U[from].value; U[to].value.setFromMatrix4(turnM.makeRotationAxis(turnA.set(v.x, v.y, v.z), U.uAnim.value * v.w)); }
  }
  // Where every body of the Voyager scene is at time t. The spacecraft rolls slowly about its dish, which keeps
  // pointing at Earth; Saturn turns; the small bodies tumble and drift by, fading in and out at their ends.
  const spaceV = new THREE.Vector3(), spaceA = new THREE.Vector3(), spaceM = new THREE.Matrix4();
  function stepSpace(t, dt) {
    space.bodies.forEach((B, k) => {
      const P = U.uBP.value[k];
      let a = 0, w = 1;
      spaceV.fromArray(B.c);
      if (B.type === 'craft') { a = t * 0.13; spaceV.y += 0.022 * Math.sin(t * 0.7); spaceV.x += 0.014 * Math.sin(t * 0.43); }
      else if (B.type === 'planet') a = t * 0.24;
      else if (B.type === 'drift') {
        const u = (B.start + t * B.speed) % 1, d = (u - 0.5) * B.len;
        spaceV.x += B.dir[0] * d; spaceV.y += B.dir[1] * d; spaceV.z += B.dir[2] * d;
        w = smooth(0, 0.14, u) * (1 - smooth(0.86, 1, u));
        if (B.rock) { B.ang += dt * B.kick; a = t * B.turn + B.ang; }
      }
      P.set(spaceV.x, spaceV.y, spaceV.z, w);
      if (B.axis) U.uBR.value[k].setFromMatrix4(spaceM.makeRotationAxis(spaceA.fromArray(B.axis), a));
    });
  }
  if (space) stepSpace(0, 0);
  const dots = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: dotsVertex, fragmentShader: dotsFragment, ...pointsOpts }));
  dots.frustumCulled = false;
  scene.add(dots);
  // Send each shape's dots to the graphics card during the entrance, one per few frames, so no section starts with a hitch.
  const warm = sets.map((set) => {
    const g = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries({ position: set.P, aFromN: set.N, aFromI: set.I, aFromM: set.M, aTo: set.P, aToN: set.N, aToI: set.I, aToM: set.M, aAlt: set.X, aOrder: set.O, aRand: geo.getAttribute('aRand') })) g.setAttribute(n, a);
    g.setDrawRange(0, 1);
    const m = new THREE.Points(g, dots.material);
    m.frustumCulled = false;
    return m;
  });

  const LU = { uLight: U.uLight, uOn: { value: reduce ? 1 : 0 }, uSize: { value: 240 * dpr } };
  const lightGeo = new THREE.BufferGeometry();
  lightGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
  const light = new THREE.Points(lightGeo, new THREE.ShaderMaterial({ uniforms: LU, vertexShader: lightVertex, fragmentShader: lightFragment, ...pointsOpts }));
  light.frustumCulled = false;
  scene.add(light);

  const DUST = 900;
  const dp = new Float32Array(DUST * 3), dr = new Float32Array(DUST);
  for (let i = 0; i < DUST; i++) {
    dp[i * 3] = Math.random() * 18 - 9;
    dp[i * 3 + 1] = Math.random() * 12 - 6;
    dp[i * 3 + 2] = Math.random() * 8 - 6;
    dr[i] = Math.random();
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  dustGeo.setAttribute('aRand', new THREE.BufferAttribute(dr, 1));
  const DU = { uTime: U.uTime, uSize: { value: 22 * dpr }, uOn: { value: reduce ? 1 : 0 }, uInk: U.uInk };
  const dust = new THREE.Points(dustGeo, new THREE.ShaderMaterial({ uniforms: DU, vertexShader: dustVertex, fragmentShader: dustFragment, ...pointsOpts }));
  dust.frustumCulled = false;
  scene.add(dust);

  // The Milky Way behind the intro, centred on the black hole mark (drawn first, in screen space).
  const galaxy = makeGalaxy(THREE, dpr, U);
  renderer.autoClear = false;
  const here = document.createElement('div');
  here.className = 'here';
  here.setAttribute('aria-hidden', 'true');
  here.textContent = 'You are here';
  page.appendChild(here);
  // On touch screens there is no cursor light to move: the hint says what a finger can do.
  if (matchMedia('(hover: none)').matches) document.querySelector('.hint').textContent = 'Tap a part · Scroll';
  const textBoxes = [...document.querySelectorAll('.intro-id, .intro .tagline, .intro .glance a, .topbar, .hint, .pill, .index')];
  // Layout reads happen at the start of a frame, before any style is written, and only when something could
  // have moved (a scroll, a resize, or every 0.3 s for transitions); the rest of the frame uses these copies.
  const panelOf = SCENES.map((_, i) => document.querySelector(`section.scene[data-scene="${i}"] .panel`));
  const textOf = sections.map((el) => el.querySelector('.panel, .glance')); // phones: the shape fades where this text is
  let sunFor = '';
  let boxRects = [], panelRects = [], rectsFor = -1, rectsAt = -1e9, rectsDirty = true, sizesDirty = 0, sceneBoxes = [], introP = 0, introH = 1, galSeen = false; // introP: how far the intro has scrolled away, 0 to 1
  const introEl = sections.find((sc) => +sc.dataset.scene === 0);
  addEventListener('scroll', () => { rectsDirty = true; }, { passive: true });
  addEventListener('resize', () => { rectsDirty = true; sizesDirty++; probeW = 0; tagsMeasured = false; });
  function readRects(now) {
    if (!rectsDirty && rectsFor === activeScene && now - rectsAt < 300) return;
    rectsDirty = false; rectsFor = activeScene; rectsAt = now;
    boxRects = textBoxes.map((el) => el.getBoundingClientRect());
    sceneBoxes = sections.map((el, i) => {
      const r = el.getBoundingClientRect(), q = narrow && textOf[i] ? textOf[i].getBoundingClientRect() : r;
      return { top: r.top, height: r.height, text: q.top, end: q.bottom };
    });
    if (introEl) { const r = introEl.getBoundingClientRect(); introH = r.height; introP = Math.min(1, Math.max(0, -r.top / introH)); }
    const pn = panelOf[activeScene];
    panelRects = pn ? [...pn.children].map((el) => el.getBoundingClientRect()) : [];
  }

  // ---------- layout ----------
  let halfW = 1, halfH = 1, narrow = false, land = false, intro = { x: 0, y: 0, s: MARK_S.desk };
  const twoCol = SCENES.map((_, i) => !!sections.find((s) => +s.dataset.scene === i)?.querySelector('.panel > .evidence, .panel.split'));
  const layoutFor = (i) => {
    const sc = SCENES[i];
    if (i === 0) return intro; // placed with the loader ring (loader.markBox)
    // A phone on its side: the text takes the left, the shape sits in the right part of the screen.
    if (land && sc.mob.y === 'top') return { x: halfW * 0.5, y: -halfH * 0.04, s: sc.mob.s * 1.35 };
    if (narrow) return { x: 0, y: sc.mob.y === 'top' ? halfH * (1 - 2 * REST) : sc.mob.y, s: sc.mob.s };
    // Sections laid out in columns either side (an evidence column, or .split) center the shape between them on wide screens.
    const two = twoCol[i] && innerWidth >= 1180 && page.dataset.mode !== 'plain';
    if (sc.desk.x === 'side' && two) return { x: 0, y: sc.desk.y, s: sc.desk.s * 0.8 };
    return { x: sc.desk.x === 'side' ? halfW * 0.47 : sc.desk.x, y: sc.desk.y, s: sc.desk.s };
  };
  let sizedW = 0, sizedH = 0;
  function resize() {
    measureVH();
    if (touchFirst && innerWidth === sizedW && VH === sizedH) return; // only the address bar moved
    fit();
  }
  function fit() {
    const w = innerWidth, h = VH;
    sizedW = w; sizedH = h;
    galaxy.viewHeight(h);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    const dist = Math.max(2.35 / T15, 1.7 / (T15 * camera.aspect));
    camera.position.set(0, 0, dist);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    halfH = dist * T15;
    halfW = halfH * camera.aspect;
    narrow = w <= 900; // phones and tablets in portrait get the stacked layout (matches styles.css)
    land = narrow && w > h && h <= 520; // a phone on its side
    galaxy.land = land;
    // The loader's SVG ring is drawn where the mark's 96 beads land (see markBox in index.html).
    loader.place();
    const mb = loader.markBox(), px2w = (2 * halfH) / h;
    U.uRingRadius.value = mb.R * px2w;
    U.uRingCenter.value.set((mb.x - w / 2) * px2w, -(mb.y - h / 2) * px2w, 0);
    intro = { x: U.uRingCenter.value.x, y: U.uRingCenter.value.y, s: mb.R / (1.25 * Math.min(h / 4.7, w / 3.4)) };
  }
  resize();
  addEventListener('resize', resize);
  if (document.fonts) document.fonts.ready.then(fit); // the text's final size moves the gap the mark sits in
  const lay = layoutFor(activeScene);
  U.uShift.value.set(lay.x, lay.y, 0);
  U.uScale.value = lay.s;

  // ---------- morphing between shapes ----------
  let shapeNow = SCENES[activeScene].shape;
  let target = shapes[shapeNow];
  // A shape with orbits (fx) tells the shader where its axis is and how fast it turns.
  const setSpin = (v, c, t) => { if (t.spin) { v.set(...t.spin.axis, t.spin.omega); c.fromArray(t.spin.center); } else { v.set(0, 1, 0, 0); c.set(0, 0, 0); } };
  setSpin(U.uSpinF.value, U.uSpinFC.value, target);
  setSpin(U.uSpinT.value, U.uSpinTC.value, target);
  function applyFx(t) {
    if (!t.fx) return;
    U.uFxO.value = t.fx.omega; U.uFxR.value = t.fx.r0;
    U.uFxC.value.fromArray(t.fx.center); U.uFxA.value.fromArray(t.fx.axis);
  }
  applyFx(shapes.find((sh) => sh.fx) || {}); // only the black hole has orbits; its values are always ready
  // Each project tints its dots a little; the tint blends with the scroll.
  const TINT = 0.9; // how far each tint goes from the site's sage; styles.css uses the same number
  const baseInk = U.uInk.value.clone(), baseBlue = U.uBlue.value.clone();
  const tints = SCENES.map((_, i) => {
    const t = { 1: ['#b4cfe6', '#7fb0dc'], 2: ['#bfe09a', '#8cc06a'], 3: ['#edc6a4', '#dc9468'], 4: ['#cdc2ee', '#a894e0'] }[i];
    return t ? [baseInk.clone().lerp(vec(t[0]), TINT), baseBlue.clone().lerp(vec(t[1]), TINT)] : [baseInk, baseBlue];
  });
  // The pair of shapes on screen, chosen by the scroll position.
  const trip = makeJourney(SCENES.length);
  journeyOn = true;
  let pairA = activeScene, pairB = activeScene;
  function showPair(a, b, near) {
    if (a !== pairA || b !== pairB) {
      pairA = a; pairB = b;
      usePair(SCENES[a].shape, SCENES[b].shape);
      U.uMode.value = b;
      setSpin(U.uSpinF.value, U.uSpinFC.value, shapes[SCENES[a].shape]);
      setSpin(U.uSpinT.value, U.uSpinTC.value, shapes[SCENES[b].shape]);
    }
    shapeNow = SCENES[near].shape; target = shapes[shapeNow];
  }
  // A section link goes straight to its shape.
  addEventListener('sectionjump', (e) => { trip.jumpTo(e.detail.scene, scrollY, e.detail.y); });
  for (const ev of ['wheel', 'touchstart', 'keydown']) addEventListener(ev, () => trip.cancelJump(), { passive: true });

  // ---------- pointer ----------
  const ndc = new THREE.Vector2();
  let mode = 'none', touchAt = 0, px = 0, py = 0, overUI = false, lightSnap = false, lightHome = !touchFirst, // lightHome: a mouse that hasn't moved yet
    away = false, grip = 1; // away: the mouse has left the page; grip: how firmly the scene follows it (it takes hold again gently when it comes back)
  const onPointer = (e) => {
    ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / VH) * 2 + 1);
    px = e.clientX; py = e.clientY;
    overUI = !!(e.target && e.target.closest && e.target.closest('a, button, summary, input, .topbar, .probe'));
    if (e.pointerType === 'mouse') { if (mode !== 'mouse') { if (away) grip = 0; else lightSnap = true; away = lightHome = false; page.classList.add('has-mouse'); } mode = 'mouse'; }
    else {
      lightHome = away = false; mode = 'touch'; touchAt = performance.now(); }
  };
  // Where the mouse already was, if the browser has said so: it only reports the cursor once it moves, or once
  // something appears under it. Until then the ordinary cursor stays and no light is drawn.
  if (window.firstPointer) onPointer(window.firstPointer);
  window.pointerReady = true;
  for (const ev of ['pointerover', 'wheel']) addEventListener(ev, (e) => { if (mode === 'none' && (e.type === 'wheel' || e.pointerType === 'mouse')) onPointer({ clientX: e.clientX, clientY: e.clientY, target: e.target, pointerType: 'mouse' }); }, { passive: true });
  // A mouse steers all the time. A finger does so only with a tap or a clearly sideways drag: a finger that is
  // scrolling the page must not tilt the galaxy or open labels on its way.
  let tap = null;
  addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') onPointer(e);
    else tap = e.isPrimary ? { x: e.clientX, y: e.clientY, t: performance.now(), steer: false } : null;
  }, { passive: true });
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') { onPointer(e); return; }
    if (!tap || !e.isPrimary) return;
    const dx = Math.abs(e.clientX - tap.x), dy = Math.abs(e.clientY - tap.y);
    if (dx > 16 && dx > 2.5 * dy) tap.steer = true;
    if (tap.steer && !(play.down && play.down.moved)) onPointer(e);
  }, { passive: true });
  addEventListener('pointerup', (e) => {
    if (tap && !tap.steer && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10 && performance.now() - tap.t < 500) onPointer(e);
    tap = null;
  }, { passive: true });
  addEventListener('pointercancel', () => { tap = null; }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { if (mode === 'mouse') { mode = 'none'; away = true; } });

  // ---------- hover labels: name the part of the shape under the pointer ----------
  const probe = document.createElement('div');
  probe.className = 'probe';
  probe.setAttribute('aria-hidden', 'true'); // a visual extra: the same facts are in the text
  probe.innerHTML = '<b></b><span></span><em></em>';
  page.appendChild(probe);
  let shown = 0;
  const pv = new THREE.Vector3();
  // Every sample point of every part of the current shape, on screen (CSS px), moved exactly as the shader moves it.
  // Worked out once per frame and shared by the hover label and the figure callouts, without allocating.
  let frameNo = 0, sampAt = -1, sampOf = null, sampN = 0, sampG = null, sampI = null, sampXYZ = null;
  const RS = new Float64Array(9), RO = [new Float64Array(9), new Float64Array(9), new Float64Array(9)], VP = new THREE.Matrix4();
  const rotM = (M, ax, ay, az, a) => { // Rodrigues rotation about a unit axis, as a matrix (rotA in the shader)
    const c = Math.cos(a), s = Math.sin(a), t = 1 - c;
    M[0] = c + ax * ax * t; M[1] = -az * s + ax * ay * t; M[2] = ay * s + ax * az * t;
    M[3] = az * s + ay * ax * t; M[4] = c + ay * ay * t; M[5] = -ax * s + ay * az * t;
    M[6] = -ay * s + az * ax * t; M[7] = ax * s + az * ay * t; M[8] = c + az * az * t;
  };
  function sampleAll() {
    if (sampAt === frameNo && sampOf === target) return;
    const gs = target.groups;
    if (sampOf !== target) { // index this shape's sample points once
      sampOf = target;
      let n = 0;
      if (gs) for (let g = 1; g < gs.length; g++) if (gs[g]) n += gs[g].pts.length / 3;
      sampN = n; sampG = new Uint16Array(n); sampI = new Uint32Array(n); sampXYZ = new Float32Array(n * 3);
      let k = 0;
      if (gs) for (let g = 1; g < gs.length; g++) { const G = gs[g]; if (!G) continue; for (let i = 0; i < G.pts.length; i += 3) { sampG[k] = g; sampI[k] = i; k++; } }
    }
    sampAt = frameNo;
    if (!gs) return;
    const tm = U.uAnim.value, sp = U.uSpinT.value, sc = U.uSpinTC.value, S = U.uScale.value, sh = U.uShift.value;
    rotM(RS, sp.x, sp.y, sp.z, tm * sp.w);
    for (let o = 0; o < 3; o++) { const u = U['uOrb' + o]; if (u) rotM(RO[o], u.value.x, u.value.y, u.value.z, tm * u.value.w); }
    const hx = U.uHead.value.x, hy = U.uHead.value.y, cX = Math.cos(hy), sX = Math.sin(hy), cY = Math.cos(hx), sY = Math.sin(hx);
    const GR = U.uGrab.value.elements; // column-major
    VP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const e = VP.elements, W = innerWidth, H = VH, scx = sc.x, scy = sc.y, scz = sc.z;
    for (let k = 0; k < sampN; k++) {
      const G = gs[sampG[k]], P = G.pts, i = sampI[k], kind = G.kind;
      let x = P[i], y = P[i + 1], z = P[i + 2];
      const part = kind === 2 ? G.param : kind === 1 ? G.param - 1 : -1; // a ring of the atom (0 to 2), or its nucleus (3)
      if (part >= 0 && play.orbK[part] > 0.001) { const f = 1 + (part > 2 ? 1 : 0.2) * play.orbK[part]; x *= f; y *= f; z *= f; }
      if (kind === 2) { const M = RO[Math.round(G.param)], a = x, b = y, c = z; x = M[0] * a + M[1] * b + M[2] * c; y = M[3] * a + M[4] * b + M[5] * c; z = M[6] * a + M[7] * b + M[8] * c; }
      if (kind === 7 || kind === 11) { const b = kind === 7 ? G.param : 0, M = U.uBR.value[b].elements, C = U.uBC.value[b], Q = U.uBP.value[b], a = x - C.x, d = y - C.y, c = z - C.z; x = Q.x + M[0] * a + M[3] * d + M[6] * c; y = Q.y + M[1] * a + M[4] * d + M[7] * c; z = Q.z + M[2] * a + M[5] * d + M[8] * c; }
      if (kind === 12) { const L = U.uPla.value, A = U.uPlaA.value, w = tm * G.param, q0 = Math.cos(w), q1 = Math.sin(w), a = x - L.x, b = y - L.y, c = z - L.z, h = (A.x * a + A.y * b + A.z * c) * (1 - q0); x = L.x + a * q0 + (A.y * c - A.z * b) * q1 + A.x * h; y = L.y + b * q0 + (A.z * a - A.x * c) * q1 + A.y * h; z = L.z + c * q0 + (A.x * b - A.y * a) * q1 + A.z * h; }
      if (kind === 1 || kind === 2 || kind === 4) { const a = x - scx, b = y - scy, c = z - scz; x = RS[0] * a + RS[1] * b + RS[2] * c + scx; y = RS[3] * a + RS[4] * b + RS[5] * c + scy; z = RS[6] * a + RS[7] * b + RS[8] * c + scz; }
      // scale, turn toward the light (rotX, then rotY), shift, project
      x *= S; y *= S; z *= S;
      const y1 = cX * y - sX * z, z1 = sX * y + cX * z;
      const x2 = cY * x + sY * z1, z2 = -sY * x + cY * z1;
      const wx = GR[0] * x2 + GR[3] * y1 + GR[6] * z2 + sh.x, wy = GR[1] * x2 + GR[4] * y1 + GR[7] * z2 + sh.y, wz = GR[2] * x2 + GR[5] * y1 + GR[8] * z2 + sh.z;
      const iw = 1 / (e[3] * wx + e[7] * wy + e[11] * wz + e[15]);
      sampXYZ[k * 3] = (((e[0] * wx + e[4] * wy + e[8] * wz + e[12]) * iw + 1) / 2) * W;
      sampXYZ[k * 3 + 1] = ((1 - (e[1] * wx + e[5] * wy + e[9] * wz + e[13]) * iw) / 2) * H;
      sampXYZ[k * 3 + 2] = z2;
    }
  }
  function eachSample(fn) {
    sampleAll();
    const gs = target.groups;
    if (!gs) return;
    for (let k = 0; k < sampN; k++) { const g = sampG[k], G = gs[g]; if (G.kind === 7 && U.uBP.value[G.param].w < 0.3) continue; fn(g, G, sampXYZ[k * 3], sampXYZ[k * 3 + 1], sampXYZ[k * 3 + 2], G.pts, sampI[k]); }
  }
  function pick() {
    const lim = (narrow ? 30 : 24) ** 2;
    let best = 0, bd = lim;
    eachSample((g, G, x, y) => { const d = (x - px) ** 2 + (y - py) ** 2; if (d < bd) { bd = d; best = g; } });
    return best;
  }
  // g: a part of the current shape (highlighted too), or info: a landmark in the galaxy.
  let probeEm = '', probeW = 0, probeH = 0, hiWant = 0;
  function showProbe(g, info) {
    const key = info || g;
    if (key !== shown) {
      shown = key;
      const it = info || (g && target.groups[g]);
      if (it) { probe.children[0].textContent = it.label; probe.children[1].textContent = it.detail; }
      probe.classList.toggle('on', !!it);
      probeW = 0;
    }
    // On the intro, with a mouse: the black hole and the landmarks open explore mode.
    const em = key && !ex.active && activeScene === 0 && mode === 'mouse' && (info || shapeNow === 0) ? 'Click to explore the galaxy' : '';
    if (em !== probeEm) { probeEm = em; probe.children[2].textContent = em; probeW = 0; }
    if (key) {
      if (!probeW) { probeW = probe.offsetWidth; probeH = probe.offsetHeight; } // measured when its text changes
      const w = probeW, h = probeH;
      let x, y;
      if (mode === 'touch') { // above the finger, which would cover it
        x = px - w / 2;
        y = py - h - 34 >= 64 ? py - h - 34 : py + 40;
      } else {
        x = px + 18 + w > innerWidth - 8 ? px - 18 - w : px + 18;
        y = py + 16;
      }
      x = Math.min(innerWidth - w - 8, Math.max(8, x));
      y = Math.min(innerHeight - h - 8, Math.max(8, y));
      probe.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    }
    hiWant = info ? 0 : g;
  }

  // ---------- explore mode: the galaxy full screen, to turn, zoom and fly through ----------
  // Enter with the "Explore the galaxy" button, or by clicking the black hole or a landmark (mouse).
  // Leave with the close button, Esc, or the browser's back button (#galaxy is pushed to history).
  const root = document.documentElement;
  const T15e = Math.tan((15 * Math.PI) / 180);
  const exBtn = document.querySelector('.explore-btn');
  const touchUI = matchMedia('(hover: none)').matches;
  const ex = { active: false, closing: false, cur: null, to: null, follow: null, opener: null,
    q: new THREE.Quaternion(), qNow: new THREE.Quaternion(), vx: 0, vy: 0, atEdge: 0, over: 0 }; // q: how the galaxy is turned
  // hx, hy: where the galaxy's centre sits on screen (-1 to 1). The intro places it between the texts; exploring centres it.
  const homeView = () => { const l = layoutFor(0); return { tx: 0, ty: 0, tz: 0, dist: galaxy.homeDist(narrow), spin: 0, hx: l.x / halfW, hy: l.y / halfH }; };
  const exEl = document.createElement('div');
  exEl.className = 'explore';
  exEl.hidden = true;
  exEl.setAttribute('role', 'dialog');
  exEl.setAttribute('aria-modal', 'true');
  exEl.setAttribute('aria-label', 'Explore the Milky Way');
  exEl.innerHTML = `
    <button class="ex-close" type="button"><span aria-hidden="true">←</span> Back to the portfolio <kbd>Esc</kbd></button>
    <div class="ex-head"><b>The Milky Way</b><span>${touchUI ? 'Drag to turn any way · Pinch to zoom · Tap a landmark' : 'Drag to turn any way · Scroll to zoom · Click a landmark'}</span></div>
    <nav class="ex-list" aria-label="Landmarks"></nav>
    <div class="ex-card" aria-live="polite" hidden><b></b><span></span><button type="button" class="ex-card-x" aria-label="Hide details">×</button></div>
    <div class="ex-ctrls"><button type="button" data-z="0.7" aria-label="Zoom in">+</button><button type="button" data-z="1.4" aria-label="Zoom out">−</button><button type="button" class="ex-reset">Reset view</button></div>
    <div class="ex-reticle" aria-hidden="true"></div>
    <p class="ex-edge" aria-hidden="true">Keep zooming out to go back</p>
    <div class="ex-tags"></div>`;
  page.appendChild(exEl);
  const card = exEl.querySelector('.ex-card'), reticle = exEl.querySelector('.ex-reticle'), list = exEl.querySelector('.ex-list');
  // On-screen name tags for the landmarks in view; nearby stars and planets appear as you fly closer to the Sun.
  const tagsEl = exEl.querySelector('.ex-tags');
  const tagOrder = { centre: 0, sun: 1, galaxy: 2, far: 3, near: 4, planet: 5 };
  const tagMarks = galaxy.marks.filter((m) => m.cat in tagOrder).sort((a, b) => tagOrder[a.cat] - tagOrder[b.cat]);
  for (const m of tagMarks) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ex-tag';
    b.tabIndex = -1; // the list holds the keyboard route to every landmark
    b.textContent = m.cat === 'sun' ? 'The Sun' : m.label.replace(/ \(.*$/, '');
    b.addEventListener('click', () => flyTo(m));
    tagsEl.appendChild(b);
    m.tag = b;
  }
  let tagsMeasured = false;
  function measureTags() {
    tagsEl.classList.add('measure');
    for (const m of tagMarks) m.tagW = m.tag.offsetWidth || 80;
    tagsEl.classList.remove('measure');
    tagsMeasured = true;
  }
  const centreMark = galaxy.marks.find((m) => m.cat === 'centre');
  const GROUPS = [
    ['Centre', (m) => m.cat === 'centre'],
    ['The solar system', (m) => m.cat === 'sun' || m.cat === 'planet'],
    ['Nearby stars', (m) => m.cat === 'near'],
    ['Across the galaxy', (m) => m.cat === 'far'],
    ['Neighbouring galaxies', (m) => m.cat === 'galaxy'],
  ];
  for (const [name, f] of GROUPS) {
    const g = document.createElement('div');
    g.className = 'ex-group';
    const h = document.createElement('p');
    h.textContent = name;
    g.appendChild(h);
    for (const m of galaxy.marks.filter(f)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = m.cat === 'sun' ? 'The Sun · you are here' : m.label;
      b.addEventListener('click', () => flyTo(m));
      m.btn = b;
      g.appendChild(b);
    }
    list.appendChild(g);
  }

  function flyTo(m) {
    ex.follow = m;
    ex.flyAt = performance.now();
    ex.to.dist = (m.cat === 'galaxy' ? m.size * 11 : m.cat === 'far' ? 1.25 : m.cat === 'centre' ? 1.9 : 0.75) * (narrow ? 1.6 : 1);
    if (m.cat === 'galaxy') { ex.to.spin = galaxy.spinToFront(m, ex.to.spin); ex.q.set(0, 0, 0, 1); } // our galaxy shows behind it
    card.hidden = false;
    card.children[0].textContent = m.label;
    card.children[1].textContent = m.detail;
    for (const x of galaxy.marks) if (x.btn) x.btn.setAttribute('aria-current', x === m ? 'true' : 'false');
    if (m.btn) m.btn.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduce ? 'auto' : 'smooth' });
  }
  function resetView() {
    ex.flyAt = performance.now();
    ex.follow = null;
    card.hidden = true;
    for (const x of galaxy.marks) if (x.btn) x.btn.setAttribute('aria-current', 'false');
    ex.q.set(0, 0, 0, 1); ex.vx = ex.vy = 0;
    Object.assign(ex.to, homeView(), { dist: galaxy.homeDist(narrow) * 0.92, spin: ex.to.spin, hx: 0, hy: 0 });
  }
  function enterExplore(m) {
    if (ex.active || isPlain() || !ready) return;
    ex.active = true;
    ex.closing = false;
    ex.opener = document.activeElement !== document.body ? document.activeElement : exBtn;
    ex.cur = homeView();
    ex.to = { ...homeView(), dist: galaxy.homeDist(narrow) * 0.92, hx: 0, hy: 0 };
    ex.flyAt = performance.now();
    ex.q.set(0, 0, 0, 1); ex.qNow.copy(ex.q); ex.vx = ex.vy = 0; edgeZoom(0);
    page.dataset.explore = 'on';
    root.classList.add('exploring');
    exEl.hidden = false;
    measureTags();
    requestAnimationFrame(() => exEl.classList.add('on'));
    if (!history.state || !history.state.galaxy) history.pushState({ galaxy: true }, '', '#galaxy');
    exEl.querySelector('.ex-close').focus({ preventScroll: true });
    if (m) flyTo(m);
  }
  function exitExplore() {
    if (!ex.active || ex.closing) return;
    ex.closing = true;
    ex.follow = null;
    card.hidden = true;
    ex.q.set(0, 0, 0, 1); ex.vx = ex.vy = 0; edgeZoom(0);
    Object.assign(ex.to, homeView(), { spin: Math.round(ex.cur.spin / (2 * Math.PI)) * 2 * Math.PI });
    exEl.classList.remove('on');
    ex.closeAt = ex.flyAt = performance.now();
    page.dataset.explore = 'leaving';
    exEl.querySelector('.ex-close').blur();
  }
  function finishExit() {
    ex.active = false;
    ex.closing = false;
    if (ex.calmUntil) ex.calmUntil = performance.now() + 300;
    exEl.hidden = true;
    delete page.dataset.explore;
    root.classList.remove('exploring');
    ex.qNow.copy(ex.q); turnView();
    if (ex.opener && ex.opener.focus && document.contains(ex.opener)) ex.opener.focus({ preventScroll: true }); // focus returns where it was
  }
  const closeExplore = () => { if (history.state && history.state.galaxy) history.back(); else exitExplore(); };
  addEventListener('popstate', () => {
    if (ex.active && !(history.state && history.state.galaxy)) exitExplore();
    else if (!ex.active && history.state && history.state.galaxy && activeScene === 0) enterExplore();
  });
  exEl.querySelector('.ex-close').addEventListener('click', closeExplore);
  // The logo is the way home from anywhere, explore mode included: there it closes the galaxy view.
  const logoEl = document.querySelector('.logo');
  if (logoEl) logoEl.addEventListener('click', (e) => { if (ex.active) { e.preventDefault(); closeExplore(); } });
  exEl.querySelector('.ex-reset').addEventListener('click', resetView);
  for (const b of exEl.querySelectorAll('[data-z]')) b.addEventListener('click', () => zoomBy(+b.dataset.z));
  if (exBtn) exBtn.addEventListener('click', () => enterExplore());

  // Steering. Dragging sets where the view is heading and the view glides there in about 50 ms, so pointer
  // events (which arrive at the mouse's or trackpad's own rate, not the screen's) never show as uneven steps.
  // Buttons, keys and fly-to ease there more slowly.
  let lastTurn = -1e9, lastPinch = -1e9;
  // Turning works like rolling a ball: what is under the pointer moves with it, any way round, with no stops.
  const dqEx = new THREE.Quaternion(), axEx = new THREE.Vector3(), tEx = new THREE.Vector3();
  const turnBy = (dx, dy, direct) => {
    const len = Math.hypot(dx, dy);
    if (len < 1e-4) return;
    dqEx.setFromAxisAngle(axEx.set(dy / len, dx / len, 0), len * (narrow ? 0.009 : 0.006));
    ex.q.premultiply(dqEx).normalize();
    if (!ex.follow) { tEx.set(ex.to.tx, ex.to.ty, ex.to.tz).applyQuaternion(dqEx); ex.to.tx = tEx.x; ex.to.ty = tEx.y; ex.to.tz = tEx.z; }
    if (direct) lastTurn = performance.now();
  };
  const mEx = new THREE.Matrix4(), aEx = new THREE.Vector3();
  // Hand the turn to the shaders. The black hole's arcs are images of the disk's far side: they turn on screen with
  // the disk's direction and fade as it is seen more face-on, where they belong to the ring.
  function turnView() {
    U.uView.value.setFromMatrix4(mEx.makeRotationFromQuaternion(ex.qNow));
    const turned = Math.abs(ex.qNow.w) < 0.9999999;
    U.uTurned.value = turned ? 1 : 0;
    const A = U.uFxA.value;
    aEx.copy(A).normalize().applyQuaternion(ex.qNow);
    const d = turned ? Math.atan2(aEx.y, aEx.x) - Math.atan2(A.y, A.x) : 0;
    U.uLensV.value.set(Math.cos(d), Math.sin(d), 1 - smooth(0.45, 0.85, Math.abs(aEx.z)));
  }
  // Zoomed all the way out, carrying on (after a short pause, so a long flick doesn't do it) leaves the galaxy.
  const FAR_OUT = 30, edgeEl = exEl.querySelector('.ex-edge');
  function edgeZoom(amount) {
    const now = performance.now();
    if (!amount || ex.to.dist < FAR_OUT * 0.995) { ex.atEdge = 0; ex.over = 0; edgeEl.classList.remove('on'); return; }
    if (!ex.atEdge) { ex.atEdge = ex.edgeLast = now; ex.fresh = false; }
    edgeEl.classList.add('on');
    if (now - ex.edgeLast > 160) ex.fresh = true; // a new push, not the tail of the one that got here
    ex.edgeLast = now;
    if (ex.fresh && now - ex.atEdge > 350) ex.over += amount;
    if (ex.over > 1) { ex.fresh = false; ex.calmUntil = performance.now() + 2200; closeExplore(); }
  }
  function zoomBy(f, cx, cy) {
    const v = ex.to, nd = Math.min(FAR_OUT, Math.max(0.3, v.dist * f)); // out to 30: far enough to see the Magellanic Clouds
    if (cx != null && !ex.follow) {
      // keep the point under the pointer where it is
      const nx = (cx / innerWidth) * 2 - 1, ny = -(cy / VH) * 2 + 1, asp = innerWidth / VH;
      v.tx += nx * T15e * asp * (v.dist - nd);
      v.ty += ny * T15e * (v.dist - nd);
    }
    v.dist = nd;
    if (f < 1) edgeZoom(0);
  }
  function panBy(dx, dy) {
    ex.follow = null;
    const k = (2 * T15e * ex.to.dist) / VH;
    ex.to.tx -= dx * k;
    ex.to.ty += dy * k;
    lastPinch = performance.now();
  }
  const markPx = () => {
    const cx = ((U.uShift.value.x / halfW + 1) / 2) * innerWidth, cy = ((1 - U.uShift.value.y / halfH) / 2) * VH;
    return [cx, cy, ((1.12 * U.uScale.value) / halfH) * VH * 0.5];
  };
  const nearMark = (x, y) => { const [cx, cy, r] = markPx(); return Math.hypot(x - cx, y - cy) < r * 0.75; };

  addEventListener('wheel', (e) => {
    const now = performance.now();
    if (ex.active || !(now < ex.calmUntil)) return;
    e.preventDefault(); e.stopImmediatePropagation(); // the tail of the scroll that left the galaxy
    ex.calmUntil = now + 260;
  }, { passive: false, capture: true });
  const ptrs = new Map();
  let downAt = null, moved = 0, lastSpan = 0, lastMid = null, lastTap = null;
  card.querySelector('.ex-card-x').addEventListener('click', () => { card.hidden = true; });
  exEl.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, nav, .ex-card')) return;
    exEl.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptrs.size === 1) { downAt = [e.clientX, e.clientY, performance.now()]; moved = 0; ex.vx = ex.vy = 0; ex.moveAt = performance.now(); }
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      lastSpan = Math.hypot(a[0] - b[0], a[1] - b[1]);
      lastMid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    }
    exEl.classList.add('dragging');
  });
  exEl.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId)) return;
    const prev = ptrs.get(e.pointerId), dx = e.clientX - prev[0], dy = e.clientY - prev[1];
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptrs.size === 1) {
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 6) {
        turnBy(dx, dy, true);
        const now = performance.now(), h = Math.max(8, now - ex.moveAt); ex.moveAt = now;
        ex.vx += ((dx / h) * 1000 - ex.vx) * 0.35; ex.vy += ((dy / h) * 1000 - ex.vy) * 0.35;
      }
    } else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      const span = Math.hypot(a[0] - b[0], a[1] - b[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      zoomBy(lastSpan / Math.max(span, 1), mid[0], mid[1]);
      if (span < lastSpan) edgeZoom((lastSpan - span) / 90);
      panBy(mid[0] - lastMid[0], mid[1] - lastMid[1]);
      lastSpan = span; lastMid = mid; moved = 99;
    }
  });
  const ptrUp = (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (ptrs.size) return;
    exEl.classList.remove('dragging');
    if (reduce || performance.now() - ex.moveAt > 80 || moved > 98) ex.vx = ex.vy = 0; // held still before letting go: no coasting
    if (downAt && moved <= 6 && performance.now() - downAt[2] < 600) {
      const m = galaxy.pick(e.clientX, e.clientY, touchUI ? 32 : 16);
      const now = performance.now();
      if (m) { flyTo(m); lastTap = null; }
      else if (nearMark(e.clientX, e.clientY)) { flyTo(centreMark); lastTap = null; }
      else if (lastTap && now - lastTap[2] < 350 && Math.hypot(e.clientX - lastTap[0], e.clientY - lastTap[1]) < 40) {
        zoomBy(0.5, e.clientX, e.clientY); lastTap = null; // double-tap empty space: zoom in there
      } else lastTap = [e.clientX, e.clientY, now];
    }
    downAt = null;
  };
  exEl.addEventListener('pointerup', ptrUp);
  exEl.addEventListener('pointercancel', ptrUp);
  exEl.addEventListener('wheel', (e) => {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 0.05 : e.ctrlKey ? 0.01 : 0.0015; // ctrl+wheel: a trackpad pinch
    zoomBy(Math.exp(e.deltaY * unit), e.clientX, e.clientY);
    if (e.deltaY > 0) edgeZoom((e.deltaY * unit) / 0.45);
  }, { passive: false });
  addEventListener('keydown', (e) => {
    if (!ex.active || ex.closing) return;
    if (e.key === 'Escape') { e.preventDefault(); closeExplore(); return; }
    if (e.key === 'Tab') { // keep focus inside the dialog
      const f = [...exEl.querySelectorAll('button')].filter((b) => b.offsetParent);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      return;
    }
    if (e.target.closest && e.target.closest('button') && (e.key === 'Enter' || e.key === ' ')) return;
    const keys = { ArrowLeft: () => turnBy(-40, 0), ArrowRight: () => turnBy(40, 0), ArrowUp: () => turnBy(0, -40), ArrowDown: () => turnBy(0, 40),
      '+': () => zoomBy(0.75), '=': () => zoomBy(0.75), '-': () => zoomBy(1.33), '_': () => zoomBy(1.33), '0': resetView, Home: resetView };
    if (keys[e.key]) { e.preventDefault(); keys[e.key](); }
  });
  // On the intro, a mouse click on the black hole or a landmark opens explore mode (taps keep showing labels).
  addEventListener('click', (e) => {
    if (ex.active || activeScene !== 0 || !ready || isPlain() || mode !== 'mouse' || galaxy.on < 0.5) return;
    if (e.target.closest('a, button, summary, input, .topbar, .explore')) return;
    const m = galaxy.pick(e.clientX, e.clientY, 14);
    if (m || nearMark(e.clientX, e.clientY)) enterExplore(m);
  });

  const tmpV = new THREE.Vector3();
  function stepExplore(dt) {
    if (!ex.active) return;
    if (!ptrs.size && Math.abs(ex.vx) + Math.abs(ex.vy) > 4) { // let go mid-turn: it coasts to a stop
      turnBy(ex.vx * dt, ex.vy * dt, true);
      const f = Math.exp(-dt * 2.6); ex.vx *= f; ex.vy *= f;
    }
    if (ex.follow) {
      galaxy.worldOf(ex.follow, tmpV); ex.to.tx = tmpV.x; ex.to.ty = tmpV.y; ex.to.tz = tmpV.z;
      // planets and nearby stars are drawn at a pixel offset from the Sun: centre on the one picked, not on the Sun
      if (ex.follow.px) { const o = galaxy.pxOffset(ex.follow), k = (2 * T15e * ex.cur.dist) / VH; ex.to.tx += o[0] * k; ex.to.ty -= o[1] * k; }
    }
    const now = performance.now(), gently = smooth(-0.1, 0.55, (now - ex.flyAt) / 1000), // every flight starts softly, not at full speed
      slow = reduce ? 1 : ease(dt, (ex.closing ? 4.6 : 3.4) * gently), fast = reduce ? 1 : ease(dt, 18);
    const turning = !ex.closing && now - lastTurn < 450, pinching = !ex.closing && now - lastPinch < 450;
    for (const key in ex.cur) {
      const at = key === 'tx' || key === 'ty' || key === 'tz';
      const quick = (turning && at) || (pinching && (at || key === 'dist'));
      ex.cur[key] += (ex.to[key] - ex.cur[key]) * (quick ? fast : slow);
    }
    ex.qNow.slerp(ex.q, turning ? fast : slow);
    turnView();
    if (ex.closing) {
      const c = ex.cur, h = ex.to;
      const settled = Math.abs(c.dist - h.dist) < 0.01 && Math.abs(c.tx) + Math.abs(c.ty) + Math.abs(c.tz) < 0.005 && ex.qNow.angleTo(ex.q) < 0.004 && Math.abs(c.spin - h.spin) < 0.003 && Math.abs(c.hx - h.hx) + Math.abs(c.hy - h.hy) < 0.004;
      if (settled || performance.now() - ex.closeAt > 1600) { Object.assign(c, h); finishExit(); } // never strand the page on a slow device
    }
  }
  // While exploring, the black hole sits wherever the galaxy's centre is, sized by distance (gently, so it stays a mark).
  function placeMarkInGalaxy() {
    if (ex.active) {
      tmpV.set(0, 0, 0).project(galaxy.camera);
      U.uShift.value.set((tmpV.x + ex.cur.hx) * halfW, (tmpV.y + ex.cur.hy) * halfH, 0);
      // sized by distance, gently up close; seen from a neighbouring galaxy it shrinks with ours
      const D = Math.max(galaxy.camera.position.length(), 0.05);
      U.uScale.value = layoutFor(0).s * Math.pow(galaxy.homeDist(narrow) / D, 0.45) * (D > 14 ? Math.pow(14 / D, 0.6) : 1) * (tmpV.z > 1 ? 0 : 1);
    }
    // Name tags: most important first, skipping any that would overlap one already placed or sit under the panels.
    const showTags = ex.active && !ex.closing;
    tagsEl.classList.toggle('on', showTags);
    if (showTags) {
      const zoom = galaxy.homeDist(narrow) / ex.cur.dist, placed = [];
      const top = narrow ? 60 : 70, bottom = innerHeight - (narrow ? 130 : 70), left = narrow ? 8 : 250, right = innerWidth - (narrow ? 8 : ex.follow ? 310 : 20);
      for (const m of tagMarks) {
        let pos = null;
        const want = m === ex.follow || m.cat === 'centre' || m.cat === 'sun' || m.cat === 'far' || m.cat === 'galaxy' || (m.cat === 'near' && zoom > 1.8) || (m.cat === 'planet' && zoom > 3);
        if (want) pos = galaxy.screenPos(m);
        let ok = pos && pos[0] > left && pos[0] < right && pos[1] > top && pos[1] < bottom;
        if (ok) {
          if (!tagsMeasured) measureTags();
          const w = m.tagW;
          const x0 = pos[0] + 9, x1 = x0 + w, y0 = pos[1] - 8, y1 = pos[1] + 8;
          ok = !placed.some((r) => x0 < r[2] + 6 && x1 > r[0] - 6 && y0 < r[3] + 3 && y1 > r[1] - 3);
          if (ok) { placed.push([x0, y0, x1, y1]); m.tag.style.transform = `translate(${Math.round(pos[0] + 9)}px, ${Math.round(pos[1] - 8)}px)`; }
        }
        m.tag.classList.toggle('on', !!ok);
        m.tag.classList.toggle('sel', m === ex.follow);
      }
    }
    const sel = ex.active && !ex.closing && ex.follow ? galaxy.screenPos(ex.follow) : null;
    reticle.classList.toggle('on', !!sel);
    if (sel) reticle.style.transform = `translate(${Math.round(sel[0])}px, ${Math.round(sel[1])}px)`;
  }

  // ---------- figure callouts: each section's shape is labelled like a figure in a paper ----------
  // A few parts carry a name tag with a leader line to the nearest point of that part, plus a caption below.
  // They step back while the visitor points at the shape (the hover label takes over) and are off in Plain view.
  const CALLOUTS = {
    1: [['Electron', 'electron  e⁻', 30], ['Proton|Neutron', 'nucleus  p⁺ n⁰', 205], ['Electron orbit', 'orbit', 320]],
    2: [['ring oxygen', 'ring oxygen', 150], ['anomeric', 'C1  anomeric carbon', 330], ['hydroxyl oxygen', 'OH  hydroxyl', 35]],
    3: [['^Spin', 'spin  ω', 140], ['Magnus force', 'Magnus lift', 90], ['Airflow over', 'faster air · lower pressure', 28], ['Airflow under', 'slower air · higher pressure', 330]],
    4: [['^Crossing', 'crossing', 30], ['Trefoil knot', 'trefoil  3₁', 210]],
    5: [['^Earth', 'Earth  now 1 light-day', 118, 0.92], ['^Voyager 1', 'Voyager 1', 82, 0.72], ['^Saturn$', 'Saturn', 12], ['^Titan$', 'Titan', 316, 0.95]],
  };
  const figEl = document.createElement('div');
  figEl.className = 'figs';
  figEl.setAttribute('aria-hidden', 'true');
  figEl.innerHTML = '<svg></svg><div class="fig-tags"></div><p class="fig-cap"></p>';
  page.appendChild(figEl);
  const figSvg = figEl.querySelector('svg'), figTags = figEl.querySelector('.fig-tags'), figCap = figEl.querySelector('.fig-cap');
  const caps = {};
  for (const sec of document.querySelectorAll('section.scene[data-fig]')) caps[+sec.dataset.scene] = sec.dataset.fig;
  let figScene = -1, figItems = [], figOn = 0, figBlocked = false, capH = 0, figOp = '', figSizes = 0;
  // The leader lines and tags step aside while the visitor points at a part (the hover label takes over), but only
  // after a deliberate hover, and they come back a moment after the pointer moves on, so sweeping the mouse
  // across the shape never makes them flicker. The caption below the shape stays put throughout.
  let armsOn = 1, armsOp = '', hoverT0 = -1, armsHideUntil = 0;
  // The caption stays put while the shape turns: it sits under the lowest point the shape can ever reach
  // (each spinning dot sweeps a circle about the spin axis), worked out once per shape, in shape units.
  const capLow = new Map();
  function lowestReach(seen) {
    if (capLow.has(activeScene)) return capLow.get(activeScene);
    const gs = target.groups;
    if (!gs) return null;
    if (target.reach) return target.reach;
    const sp = U.uSpinT.value, sc = U.uSpinTC.value, spins = Math.abs(sp.w) > 1e-6;
    const A = [sp.x, sp.y, sp.z], off = Math.sqrt(Math.max(0, 1 - A[1] * A[1]));
    let low = Infinity, far = 0;
    for (let g = 1; g < gs.length; g++) {
      const G = gs[g];
      if (!G || G.kind === 2) continue; // electrons ride on the drawn orbits
      const P = G.pts;
      for (let i = 0; i < P.length; i += 3) {
        if (!seen(G, P, i)) continue;
        let y = P[i + 1];
        if (spins && (G.kind === 1 || G.kind === 4)) {
          const q0 = P[i] - sc.x, q1 = P[i + 1] - sc.y, q2 = P[i + 2] - sc.z, a = q0 * A[0] + q1 * A[1] + q2 * A[2];
          y = sc.y + a * A[1] - Math.hypot(q0 - a * A[0], q1 - a * A[1], q2 - a * A[2]) * off;
        }
        low = Math.min(low, y);
        far = Math.max(far, Math.hypot(P[i], P[i + 1], P[i + 2]));
      }
    }
    const r = { low, far };
    capLow.set(activeScene, r);
    return r;
  }
  function buildCap(i) {
    figCap.textContent = caps[i] || '';
    if (TRY[i] && !used.has(i) && !reduce && innerHeight >= 560) { const b = document.createElement('b'); b.textContent = TRY[i]; figCap.appendChild(b); }
    capH = 0;
  }
  function buildFigs(i) {
    figScene = i;
    figSvg.innerHTML = ''; figTags.innerHTML = '';
    figItems = (CALLOUTS[i] || []).map(([re, text, ang, near = 1]) => {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('r', '2');
      figSvg.append(line, dot);
      const tag = document.createElement('span');
      tag.textContent = text;
      figTags.appendChild(tag);
      return { re: new RegExp(re), near, ang: (ang * Math.PI) / 180, line, dot, tag, ex: null, ey: null, w: 0 };
    });
    buildCap(i);
    capH = 0;
  }
  // Airflow dots fade toward the ends (same oval as the shader): ignore the faint ones when placing tags.
  const FM = flowShape && flowShape.flowM;
  const seen = (G, P, i) => {
    if (G.kind !== 3 || !FM) return true;
    const q0 = P[i], q1 = P[i + 1], q2 = P[i + 2];
    const x = FM[0] * q0 + FM[3] * q1 + FM[6] * q2, y = FM[1] * q0 + FM[4] * q1 + FM[7] * q2;
    return Math.hypot(x, y * 1.25) < 1.15;
  };
  // The points used this frame (index into the samples), kept between frames so nothing is allocated.
  let figK = new Uint16Array(0), figN = 0, figOf = null, figSeen = null;
  function figPoints() {
    sampleAll();
    const gs = target.groups;
    if (figOf !== target) { // which points can be seen at all, and which belong to each tag: once per shape
      figOf = target;
      if (figK.length < sampN) figK = new Uint16Array(sampN);
      figSeen = new Uint8Array(sampN);
      for (let k = 0; k < sampN; k++) figSeen[k] = seen(gs[sampG[k]], gs[sampG[k]].pts, sampI[k]) ? 1 : 0;
      for (const it of figItems) it.groups = null;
    }
    figN = 0;
    for (let k = 0; k < sampN; k++) { if (!figSeen[k]) continue; const G = gs[sampG[k]]; if (G.kind === 7 && U.uBP.value[G.param].w < 0.3) continue; figK[figN++] = k; }
  }
  const put = (el, name, v) => { const c = el.__v || (el.__v = {}); if (c[name] !== v) { c[name] = v; if (name[0] === '-') el.style[name.slice(1)] = v; else el.setAttribute(name, v); } }; // write only what changed
  function stepFigs(dt) {
    const want = ready && !ex.active && !isPlain() && trip.whole && figScene === activeScene && CALLOUTS[activeScene] && !figBlocked && !(narrow && U.uDim.value < 0.6);
    figOn += ((want ? 1 : 0) - figOn) * (reduce ? 1 : ease(dt, want ? 2.2 : 6));
    if (activeScene !== figScene && figOn < 0.02) buildFigs(activeScene);
    const op = figOn.toFixed(3);
    if (op !== figOp) { figEl.style.opacity = op; figOp = op; }
    const nowMs = performance.now();
    if (shown) { if (hoverT0 < 0) hoverT0 = nowMs; if (nowMs - hoverT0 > 220) armsHideUntil = nowMs + 1100; } else hoverT0 = -1;
    const armsWant = nowMs >= armsHideUntil;
    armsOn += ((armsWant ? 1 : 0) - armsOn) * (reduce ? 1 : ease(dt, armsWant ? 2.6 : 7));
    const aop = armsOn.toFixed(3);
    if (aop !== armsOp) { figSvg.style.opacity = aop; figTags.style.opacity = aop; armsOp = aop; }
    if (figSizes !== sizesDirty) { figSizes = sizesDirty; capH = 0; for (const it of figItems) it.w = 0; }
    if ((figOn < 0.01 && !(figBlocked && figScene === activeScene && trip.whole)) || !figItems.length || !target.groups || (narrow && U.uDim.value < 0.3 && figOn < 0.01)) return; // while blocked, keep measuring so the tags come back
    // the shape's centre and extent on screen
    let cx = 0, cy = 0, R = 0;
    figPoints();
    if (!figN) return;
    for (let j = 0; j < figN; j++) { const k = figK[j] * 3; cx += sampXYZ[k]; cy += sampXYZ[k + 1]; }
    cx /= figN; cy /= figN;
    for (let j = 0; j < figN; j++) { const k = figK[j] * 3; R = Math.max(R, Math.hypot(sampXYZ[k] - cx, sampXYZ[k + 1] - cy)); }
    // keep tags in the gap between the text columns
    const panel = panelOf[activeScene];
    let L = 10, Rt = innerWidth - 10;
    if (panel && !narrow) for (const b of panelRects) {
      if (!b.width || b.bottom < 0 || b.top > innerHeight) continue;
      if (b.left + b.width / 2 < cx) L = Math.max(L, b.right + 24); else Rt = Math.min(Rt, b.left - 24);
    }
    // on a phone the text scrolls up beneath the shape: step aside before it gets there
    if (narrow && panel && panelRects.length) { const f = panelRects[0]; figBlocked = f.top < cy + R + 16; } else figBlocked = false;
    for (const it of (armsOn < 0.01 ? [] : figItems)) { // hidden while the visitor hovers: no need to move them
      const r = (R * 0.98 + (narrow ? 14 : 30)) * it.near;
      let tx = cx + Math.cos(it.ang) * r, ty = cy - Math.sin(it.ang) * r;
      const right = Math.cos(it.ang) >= 0;
      const w = it.w || (it.w = it.tag.offsetWidth);
      tx = right ? Math.min(tx, Rt - w) : Math.max(tx, L + w);
      ty = Math.max(70, Math.min(innerHeight - 40, ty));
      // nearest point of the named part to the tag
      if (!it.groups) it.groups = target.groups.map((G) => !!G && it.re.test(G.label));
      let best = -1, bd = 1e12;
      for (let j = 0; j < figN; j++) { const k = figK[j]; if (!it.groups[sampG[k]]) continue; const d = (sampXYZ[k * 3] - tx) ** 2 + (sampXYZ[k * 3 + 1] - ty) ** 2; if (d < bd) { bd = d; best = k * 3; } }
      const show = best >= 0;
      for (const el of [it.tag, it.line, it.dot]) put(el, '-display', show ? '' : 'none');
      if (!show) continue;
      const ex2 = tx + (right ? -4 : 4);
      // the line's end glides (rather than jumps) when a different point of the part becomes the nearest
      if (it.ex === null || figOn < 0.05 || armsOn < 0.05 || reduce) { it.ex = sampXYZ[best]; it.ey = sampXYZ[best + 1]; }
      else { const f = ease(dt, 9); it.ex += (sampXYZ[best] - it.ex) * f; it.ey += (sampXYZ[best + 1] - it.ey) * f; }
      put(it.line, 'x1', ex2.toFixed(1)); put(it.line, 'y1', ty.toFixed(1));
      put(it.line, 'x2', it.ex.toFixed(1)); put(it.line, 'y2', it.ey.toFixed(1));
      put(it.dot, 'cx', it.ex.toFixed(1)); put(it.dot, 'cy', it.ey.toFixed(1));
      put(it.tag, '-transform', `translate(${Math.round(right ? tx : tx - w)}px, ${Math.round(ty - 8)}px)`);
    }
    // caption under the shape, fixed in place: from the layout (not this frame's outline) and the columns' sides
    const low = lowestReach(seen);
    if (!low) return;
    let cL = 10, cR = innerWidth - 10;
    const S = U.uScale.value, sh = U.uShift.value;
    pv.set(sh.x, sh.y, sh.z).project(camera);
    const midX = ((pv.x + 1) / 2) * innerWidth;
    if (panel && !narrow) for (const b of panelRects) {
      if (!b.width) continue;
      if (b.left + b.width / 2 < midX) cL = Math.max(cL, b.right + 24); else cR = Math.min(cR, b.left - 24);
    }
    pv.set(sh.x, (activeScene === 3 ? layoutFor(3).y : sh.y) + low.low * (activeScene === 3 ? layoutFor(3).s : S), // (the ball can rise; its caption stays)
       sh.z + low.far * S).project(camera); // nearest depth: the lowest it can look
    const bottom = ((1 - pv.y) / 2) * VH;
    const cw = Math.max(180, Math.min(narrow ? innerWidth - 40 : 340, (cR - cL) - 20));
    if (figCap.style.width !== cw + 'px') { figCap.style.width = cw + 'px'; capH = 0; }
    if (!capH) capH = figCap.offsetHeight; // measured when its width or text changes
    const extra = activeScene === 3 && !narrow && innerHeight >= 560 ? 52 : 0; // room for the pitch's numbers
    capY = Math.min(innerHeight - capH - 38 - extra, bottom + (narrow ? 6 : 16));
    const capTf = `translate(${Math.round(Math.max(cL, Math.min(cR - cw, midX - cw / 2)))}px, ${Math.round(capY + 20 + extra)}px)`;
    if (figCap.style.transform !== capTf) figCap.style.transform = capTf;
  }

  // ---------- play: turn a shape, ripple its dots, and one trick each ----------
  // Every trick shows something true about the shape. They run only when asked, on a finished shape.
  const RPM = 2300; // about what a big-league four-seam fastball spins at
  const TRY = touchFirst
    ? { 1: 'Swipe to turn · tap a ring, or the nucleus', 2: 'Swipe it sideways to turn · tap an atom to light its bonds', 3: 'Swipe or tap to aim the push', 4: 'Tap to color it, again to undo · hold to tighten', 5: 'Tap the ship, a rock or the rings' }
    : { 1: 'Drag to turn it · click a ring, or the nucleus', 2: 'Drag to turn it · click an atom to light its bonds', 3: 'Drag the arrow anywhere around the ball', 4: 'Click to color it, again to undo · hold to pull it tight', 5: 'Drag to look around · click the ship, a rock or the rings' };
  const used = new Set();
  const play = {
    down: null, turn: new THREE.Quaternion(), vx: 0, vy: 0, last: -1e9, // the visitor's own turn, and its coasting speed
    k: 0, goal: 0, until: 0, spin: 1, orbT: [-1, -1, -1, -1], orbK: [0, 0, 0, 0], tri: -1, triK: 0, triFrom: 0, lap: -1, lapFrom: 0, burst: -1, spoke: -1,
    side: 0, yaw: 0, mx: 0, my: 1, gx: 0, gy: 1, aim: null, grip: null, // the baseball's push: right and up, 1 = a normal fastball's spin; its goal; where the pointer wants the arrow's tip
    pl: -1, rip: -1, ptr: 0, note: '', noteUntil: 0,
  };
  const phase = shapes.map(() => 0); // how far each shape has turned, so its speed can change without a jump
  const say = (text, ms = 3600) => { play.note = text; play.noteUntil = performance.now() + ms; };
  const markUsed = () => { if (!used.has(activeScene)) { used.add(activeScene); buildCap(activeScene); } };
  const playable = () => ready && !reduce && !isPlain() && !ex.active && trip.whole && activeScene >= 1 && activeScene <= 5;
  const world = (x, y) => [((x / innerWidth) * 2 - 1) * halfW, -((y / VH) * 2 - 1) * halfH];
  const onShape = (e) => {
    if (!playable() || !e.target.matches || !e.target.matches('.panel, .scene, .page, .stage, canvas, body, html')) return false;
    const [x, y] = world(e.clientX, e.clientY);
    return Math.hypot(x - U.uShift.value.x, y - U.uShift.value.y) < (e.pointerType !== 'mouse' ? 2.5 : activeScene === 5 ? 2.05 : 1.45) * U.uScale.value; // fingers need more room, and so do the small bodies round Saturn
  };
  // A shockwave of light: a thin ring that runs outward from a point, slowing and fading.
  const ring = (x, y, amp = 1, far = 1.05) => { U.uRip.value.set(x, y, 0.02, amp); play.rip = 0; play.ripAmp = amp; play.ripFar = far; };
  const F0 = flowShape ? new THREE.Vector3(...flowShape.flight).normalize() : new THREE.Vector3(1, 0, 0); // the way the air flows, at rest
  const FAZ = Math.atan2(-F0.z, F0.x), qw = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0), q3 = new THREE.Quaternion();
  // The arrow's tip goes where the pointer is: which way decides where the fast air is, and how far out decides the
  // spin. The first touch swings the view round behind the plate, and it stays there, so left on the screen is
  // always left and a small move is always a small change.
  const flow = { M: new THREE.Matrix3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), a: new THREE.Quaternion(), b: new THREE.Quaternion() };
  if (flowShape) flow.M.fromArray(flowShape.flowM).transpose(); // (rows to columns)
  const RMAX = 1.3, TIP0 = 0.5, TIP1 = 0.86; // the arrow's length without spin, and what one unit of spin adds
  const viewQ = (side, yaw, out) => out.setFromAxisAngle(RIGHT, 0.46 * yaw).multiply(flow.a.setFromAxisAngle(UP, (1.35 - FAZ) * yaw)).multiply(flow.b.setFromAxisAngle(F0, side));
  let pathY = null; // phones: the shape's height on its path, in the scene's units
  const windLay = () => { const l = layoutFor(3); return { x: l.x, y: (pathY ?? l.y) + (narrow ? 0.02 : 0.2), s: l.s * (land ? 0.86 : narrow ? 1.1 : 0.94) }; }; // room all round for the arrow
  // Where the tip is on the screen, for a push of k toward `side`, seen from where the view is (q) or will be.
  function tipAt(side, k, q, lay, hx, hy) {
    const v = flow.v.set(0, TIP0 + TIP1 * k, (0.07 + 0.25 * k) * (q ? 1 - play.yaw : 0)).applyMatrix3(flow.M).multiplyScalar(lay.s);
    const cX = Math.cos(hy), sX = Math.sin(hy), cY = Math.cos(hx), sY = Math.sin(hx), y1 = cX * v.y - sX * v.z, z1 = sX * v.y + cX * v.z;
    v.set(cY * v.x + sY * z1, y1, -sY * v.x + cY * z1).applyQuaternion(q || viewQ(side, 1, flow.q));
    v.x += lay.x; v.y += lay.y; v.project(camera);
    return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * VH];
  }
  // The other way round: which push puts the tip at this point of the screen.
  function pushAt(x, y) {
    const lay = windLay(), at = (a) => tipAt(a, 1, null, lay, 0, 0), H = Math.PI / 2, u = at(0), d = at(2 * H), rt = at(H), l = at(-H), L = 2 * (TIP0 + TIP1);
    const cx = (u[0] + d[0] + rt[0] + l[0]) / 4, cy = (u[1] + d[1] + rt[1] + l[1]) / 4;
    const ax = (rt[0] - l[0]) / L, ay = (rt[1] - l[1]) / L, bx = (u[0] - d[0]) / L, by = (u[1] - d[1]) / L, det = ax * by - bx * ay;
    const px = ((x - cx) * by - bx * (y - cy)) / det, py = (ax * (y - cy) - ay * (x - cx)) / det, len = Math.hypot(px, py);
    const k = Math.min(RMAX, Math.max(0, (len - TIP0) / TIP1));
    return len < 1e-4 ? [0, 0] : [(px / len) * k, (py / len) * k];
  }
  function windTo(x, y) {
    play.aim = [x, y]; play.last = performance.now(); play.wind = true;
    // close to a real pitch, the arrow settles on it
    let near = null, bd = narrow ? 15 : 13;
    for (const p of pitchMarks) { const d = Math.hypot(p.x - x, p.y - y); if (p.x && d < bd) { bd = d; near = p; } }
    [play.gx, play.gy] = near ? near.push : pushAt(x, y);
  }
  // How far that pushes a pitch. Lift coefficient from the spin factor S = r·ω/v (Alan Nathan's fit to
  // Hawk-Eye tracking data, 2021: 0.336 · (1 − e^(−6.041 S))), all of it useful spin, for a 94 mph fastball over the last 50 feet, as pitch-tracking systems report it.
  function breakInches(rpm) {
    if (rpm < 1) return 0;
    const v = 40.4, S = (0.0368 * rpm * 2 * Math.PI) / 60 / v, cl = 0.336 * (1 - Math.exp(-6.041 * S));
    const acc = (0.5 * 1.2 * 0.00426 * cl * v * v) / 0.1453, t = 14.8 / v;
    return (0.5 * acc * t * t) / 0.0254;
  }
  // The big-league pitch whose average break is nearest to this one. 2026 averages from Baseball Savant's pitch
  // movement leaderboard, weighted by pitches thrown: [name, horizontal, vertical] in inches for a right-hander, seen
  // from behind the plate (right positive). A left-hander's are the mirror image. Movement only: speed isn't compared.
  const PITCHES = [
    ['four-seam fastball', -7.9, 15.6], ['sinker', -15.1, 7.6], ['cutter', 2.5, 8.0], ['slider', 4.0, 1.4],
    ['sweeper', 13.6, 0.9], ['curveball', 8.9, -10.3], ['changeup', -14.1, 4.1], ['splitter', -11.1, 3.0],
  ];
  let like = null;
  // The same pitches as marks around the ball, each where the arrow's tip has to be to throw it.
  const marksEl = document.createElement('div');
  marksEl.className = 'marks';
  marksEl.setAttribute('aria-hidden', 'true');
  page.appendChild(marksEl);
  const pitchMarks = PITCHES.map(([name, h, v]) => {
    const want = Math.hypot(h, v);
    let lo = 0, hi = RMAX;
    for (let i = 0; i < 30; i++) { const q = (lo + hi) / 2; if (breakInches(q * RPM) < want) lo = q; else hi = q; }
    const el = document.createElement('span');
    el.innerHTML = '<i></i><b></b>';
    el.lastChild.textContent = name.replace(' fastball', '').replace(/^./, (c) => c.toUpperCase());
    if (h < 0) el.className = 'l';
    el.lastChild.style.marginTop = ({ sinker: -4, changeup: -4, splitter: 6 }[name] || 0) + 'px'; // these three sit close together
    marksEl.appendChild(el);
    return { name, el, push: [(h / want) * lo, (v / want) * lo], x: 0, y: 0, tf: '' };
  });
  const gripEl = document.createElement('i');
  gripEl.className = 'grip';
  page.appendChild(gripEl);
  let gripTf = '', gripOp = '', marksOn = false;
  function stepMarks() {
    const on = activeScene === 3 && trip.whole && !ex.active && !isPlain() && ready && !reduce, show = on && play.wind;
    if (show !== marksOn) { marksOn = show; marksEl.classList.toggle('on', show); gripOp = ''; }
    const op = on ? smooth(0.6, 0.95, U.uDim.value).toFixed(2) : '0'; // they fade with the shape when text scrolls over it
    if (op !== gripOp) { gripEl.style.opacity = op; marksEl.style.opacity = show ? op : ''; gripOp = op; }
    if (!on) return;
    const g = play.grip = tipAt(0, Math.hypot(play.mx, play.my), q2, { x: U.uShift.value.x, y: U.uShift.value.y, s: U.uScale.value }, U.uHead.value.x, U.uHead.value.y);
    const tf = `translate(${g[0].toFixed(1)}px, ${g[1].toFixed(1)}px)`;
    if (tf !== gripTf) { gripEl.style.transform = tf; gripTf = tf; }
    gripEl.classList.toggle('held', !!play.wind);
    const lay = windLay(), now = like && like.hand > 0 && play.spin > 0.11 ? like.name : '';
    for (const p of pitchMarks) {
      const [x, y] = tipAt(Math.atan2(p.push[0], p.push[1]), Math.hypot(...p.push), null, lay, 0, 0), t = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      p.x = x; p.y = y;
      if (t !== p.tf) { p.el.style.transform = t; p.tf = t; }
      p.el.classList.toggle('now', show && p.name === now);
    }
  }
  function closestPitch(hb, ivb) {
    let best = null, bd = Infinity;
    for (const hand of [1, -1]) for (const [name, h, v] of PITCHES) {
      // right-handers are more common: a left-hander's pitch must be clearly closer. And the last answer sticks a little.
      const d = Math.hypot(h * hand - hb, v - ivb) + (hand < 0 ? 1.5 : 0) - (like && like.name === name && like.hand === hand ? 0.6 : 0);
      if (d < bd) { bd = d; best = { name, hand, h: h * hand, v }; }
    }
    return (like = best);
  }
  const qd = new THREE.Quaternion(), qe = new THREE.Euler(), qm = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
  const turnShape = (dx, dy) => { qe.set(dy, dx, 0); play.turn.premultiply(qd.setFromEuler(qe)); };
  function trick(x, y) {
    markUsed();
    const now = performance.now(), c = U.uShift.value;
    // everywhere: a small shockwave of light from the click. Atom: its electron absorbs it and jumps
    { const [wx, wy] = world(x, y); ring(wx, wy, narrow ? 0.8 : 1); }
    if (activeScene === 1) {
      // the nearest part: a ring (or its electron), or the nucleus. Clicking a grown ring sends it back down.
      let part = 0, bd = Infinity;
      sampAt = -1;
      eachSample((g, G, sx, sy) => { const d = (sx - x) ** 2 + (sy - y) ** 2; if (d < bd && (G.kind === 2 || (G.kind === 1 && G.param))) { bd = d; part = G.kind === 2 ? G.param : G.param - 1; } });
      const T = play.orbT;
      if (part > 2) { T[3] = 0; say(narrow ? 'The strong force holds the nucleus together' : 'Protons push each other apart; the strong force pulls them back'); }
      else if (T[part] >= 0) T[part] = 99;
      else { T[part] = 0; say('The electron absorbs light and jumps to a higher orbit'); }
    }
    if (activeScene === 2) {
      // the nearest part of the molecule under the click, in the shape's own resting coordinates
      let best = null, bd = 60 ** 2;
      px = x; py = y; sampAt = -1;
      eachSample((g, G, sx, sy, z, pts, i) => { const d = (sx - x) ** 2 + (sy - y) ** 2; if (d < bd) { bd = d; best = [G.pts[i], G.pts[i + 1], G.pts[i + 2]]; } });
      if (best) {
        U.uPlC.value.fromArray(best);
        play.pl = 0; say(narrow ? 'Calories count the energy in these bonds' : 'Calories count the energy your body gets from bonds like these');
      }
    }
    if (activeScene === 3) {
      // a pitch's name works as well as its mark
      const p = play.wind && pitchMarks.find((q) => { const b = q.el.lastChild.getBoundingClientRect(); return x > b.left - 8 && x < b.right + 8 && y > b.top - 6 && y < b.bottom + 6; });
      if (p) windTo(p.x, p.y); else windTo(x, y);
    }
    if (activeScene === 4) {
      // knot: a light sets off from where it was clicked and comes back to where it started
      let best = null, bd = Infinity;
      px = x; py = y; sampAt = -1;
      eachSample((g, G, sx, sy, z, pts, i) => { const d = (sx - x) ** 2 + (sy - y) ** 2; if (d < bd) { bd = d; best = [pts[i], pts[i + 1], pts[i + 2]]; } });
      const P = target.pos, M = target.mot; let from = 0, nd = Infinity;
      if (best) for (let i = 0; i < N; i += 3) { const d = (P[i * 3] - best[0]) ** 2 + (P[i * 3 + 1] - best[1]) ** 2 + (P[i * 3 + 2] - best[2]) ** 2; if (d < nd) { nd = d; from = M[i * 3 + 1]; } }
      if (play.tri >= 0) { play.tri = play.lap = -1; say('Back to one color', 1600); return; } // a second click takes the colors off again
      play.lap = play.tri = 0; play.lapFrom = play.triFrom = from;
      say('One lap, back where it began: a knot is one closed loop', 2600);
    }
    // Voyager: the nearest thing decides. A rock spins faster for good; a line of light winds round the rings;
    // anything else sends a message home.
    if (activeScene === 5) {
      let hit = null, bd = (narrow ? 34 : 40) ** 2;
      sampAt = -1;
      eachSample((g, G, sx, sy) => { const d = (sx - x) ** 2 + (sy - y) ** 2; if (d < bd) { bd = d; hit = G; } });
      const B = hit && hit.kind === 7 ? space.bodies[hit.param] : null;
      if (B && B.rock) { B.kick = Math.max(-9, Math.min(9, B.kick + 3 * Math.sign(B.turn))); say(narrow ? 'Nothing out here will slow it down' : 'It keeps spinning: nothing out here will slow it down'); }
      else if (hit && (hit.kind === 9 || (B && B.type === 'planet'))) { play.spoke = 0; say(narrow ? 'The inner rings orbit faster' : 'The inner rings orbit faster, so a straight line winds up', 4600); }
      else { play.burst = 0; say(narrow ? 'Sent. Earth hears it tomorrow' : 'Sent. At the speed of light, it reaches Earth tomorrow', 4600); }
    }
  }
  addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button > 0 || !onShape(e)) return;
    play.down = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), moved: false, touch: e.pointerType !== 'mouse', id: e.pointerId };
    if (e.pointerType === 'mouse') document.documentElement.classList.add('grabbing');
  }, { passive: true });
  addEventListener('pointermove', (e) => {
    const d = play.down;
    if (!d || e.pointerId !== d.id) { if (e.pointerType === 'mouse' && !d) document.documentElement.classList.toggle('can-grab', onShape(e)); return; }
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved) {
      const ax = Math.abs(e.clientX - d.x0), ay = Math.abs(e.clientY - d.y0);
      if (d.touch ? !(ax > 12 && ax > 1.6 * ay) : ax + ay < 5) return; // a finger must go clearly sideways
      d.moved = true; markUsed();
      if (d.touch) touchAt = -1e9; // a swipe is not a request for a label
      // Grabbed near its tip, or with a finger (which would cover it), the arrow moves by as much as the hand does.
      if (activeScene === 3 && play.grip) {
        const g = play.wind ? play.grip : tipAt(0, 1, null, windLay(), 0, 0), ox = g[0] - d.x0, oy = g[1] - d.y0;
        d.off = d.touch || Math.hypot(play.grip[0] - d.x0, play.grip[1] - d.y0) < 34 ? [ox, oy] : [0, 0];
      }
    }
    d.x = e.clientX; d.y = e.clientY; play.last = performance.now();
    if (activeScene === 3) { const o = d.off || [0, 0]; if (!d.touch) { o[0] *= 0.93; o[1] *= 0.93; } windTo(e.clientX + o[0], e.clientY + o[1]); }
    else { const g = 0.0075; turnShape(dx * g, d.touch ? 0 : dy * g); play.vx = dx * g * 60; play.vy = d.touch ? 0 : dy * g * 60; }
  }, { passive: true });
  const letGo = (e) => {
    const d = play.down;
    if (!d || (e && e.pointerId !== d.id)) return;
    play.down = null;
    document.documentElement.classList.remove('grabbing');
    if (performance.now() - play.last > 90) play.vx = play.vy = 0;
    if (e && e.type === 'pointerup' && !d.moved && performance.now() - d.t < 400 && !(narrow && activeScene < 6 && U.uDim.value < 0.35)) trick(e.clientX, e.clientY);
  };
  addEventListener('click', (e) => {
    if (activeScene !== 6 || !trip.whole || reduce || isPlain() || ex.active || e.target.closest('a, button, summary, .topbar')) return;
    const w = world(e.clientX, e.clientY); ring(w[0], w[1], 1.6, 1.6);
  });
  addEventListener('pointerup', letGo, { passive: true });
  addEventListener('pointercancel', letGo, { passive: true });
  addEventListener('blur', () => letGo()); // the window lost the mouse: a shape must not stay stuck to it
  // The evidence beside a shape can light a part of it (play.js).
  let lit = 0;
  addEventListener('shapelight', (e) => {
    const { re, n = 0 } = e.detail || {};
    lit = 0;
    if (!re || !playable()) return;
    const ids = target.groups.map((g, i) => (g && new RegExp(re).test(g.label) ? i : 0)).filter(Boolean);
    lit = ids[n % ids.length] || 0;
  });
  const gapEls = [...document.querySelectorAll('#colophon .panel > *')]; let gapAt = -1, gapRects = [];
  function stepPlay(dt, now) {
    const d = play.down, whole = trip.whole && !ex.active;
    if (!whole && d) letGo();
    // turn: follows the hand, coasts, then eases back to its best angle
    if (!d) {
      if (Math.abs(play.vx) + Math.abs(play.vy) > 0.002) { turnShape(play.vx * dt, play.vy * dt); const f = Math.exp(-dt * 3.6); play.vx *= f; play.vy *= f; }
      const wait = whole ? 1400 : 0;
      if (now - play.last > wait) { play.turn.slerp(q1, ease(dt, whole ? 1.5 : 7)); if (!whole) play.vx = play.vy = 0; }
    }
    // baseball: the whole picture turns about the line of flight, so the fast air is where it was put; and the view
    // swings up and round behind the plate as the push goes sideways, or it would point into the screen
    if (activeScene === 3) {
      if (!d && now - play.last > 30000) { play.wind = false; play.aim = null; play.gx = 0; play.gy = 1; }
      // The push itself is eased, not its angle, so passing over the ball shrinks the arrow instead of whipping it round.
      const f = ease(dt, d ? 16 : 7);
      play.mx += (play.gx - play.mx) * f; play.my += (play.gy - play.my) * f;
      if (Math.hypot(play.mx, play.my) > 0.015) play.side = Math.atan2(play.mx, play.my);
      play.yaw += ((play.wind ? 1 : 0) - play.yaw) * ease(dt, play.wind ? 5 : 2.5);
      viewQ(play.side, play.yaw, q2);
      // seen from behind the plate, the arrow starts at the ball's middle (at rest it is drawn in front of the airflow)
      U.uPin.value.set(0, 0, -(0.07 + 0.25 * play.spin) * play.yaw).applyMatrix3(flow.M);
    } else { play.side = play.yaw = play.mx = play.gx = 0; play.my = play.gy = 1; play.aim = null; play.wind = false; U.uPin.value.set(0, 0, 0); q2.copy(play.turn); }
    U.uGrab.value.setFromMatrix4(qm.makeRotationFromQuaternion(q2));
    // knot: held
    if (d && !d.moved && activeScene === 4 && now - d.t > 180) { play.goal = 1; play.until = now + 250; markUsed(); say('Pulled tight, it still will not come undone', 2600); }
    let k = 0;
    if (activeScene === 4) { if (now > play.until) play.goal = 0; k = play.goal; }
    // atom: each ring grows, waits, then drops back with a flash of light; the nucleus comes apart and is pulled together
    for (let i = 0; i < 4; i++) {
      const T = play.orbT, stay = i > 2 ? 0.75 : 3.2;
      if (!whole) T[i] = -1;
      if (T[i] >= 0 && (T[i] += dt) > stay) {
        T[i] = -1;
        if (i < 3) { const c = U.uShift.value; ring(c.x, c.y, 1.1, 1.3); say('It drops back and gives the energy off as light'); }
      }
      play.orbK[i] += ((T[i] >= 0 ? 1 : 0) - play.orbK[i]) * ease(dt, whole ? (i > 2 && T[i] < 0 ? 7 : 4) : 12);
      if (play.orbK[i] < 0.0005) play.orbK[i] = 0;
    }
    U.uAtomK.value.fromArray(play.orbK);
    // baseball: the spin decides how the air bends
    if (activeScene === 3) {
      play.spin = Math.hypot(play.mx, play.my);
    } else play.spin += (1 - play.spin) * ease(dt, 6);
    if (!whole) { k = 0; play.lap = play.burst = play.spoke = play.tri = -1; play.goal = 0; play.noteUntil = Math.min(play.noteUntil, now); }
    play.k = play.k + (k - play.k) * ease(dt, whole ? 4 : 12);
    U.uAltK.value = shapeNow === SCENES[3].shape ? 1 - play.spin : play.k;
    U.uNoSpin.value = shapeNow === SCENES[3].shape ? smooth(0.25, 0.9, 1 - play.spin) : 0;
    // the lap of light round the knot, the message to Earth, and the line of light on the rings
    if (play.lap >= 0) { play.lap += dt / 2.6; if (play.lap > 1.25) play.lap = -1; }
    U.uLap.value.set(play.lapFrom + Math.min(1, Math.max(0, play.lap)), play.lap >= 0 ? smooth(0, 0.06, play.lap) * (1 - smooth(1, 1.25, play.lap)) : 0);
    if (play.burst >= 0) { play.burst += dt; if (play.burst > 2.8) play.burst = -1; }
    U.uBurst.value.set(Math.max(0, play.burst) * 0.52, play.burst >= 0 ? 3 * (1 - smooth(2.1, 2.8, play.burst)) : 0);
    if (play.spoke >= 0) { play.spoke += dt; if (play.spoke > 7) play.spoke = -1; }
    U.uSpoke.value.set(0.4, Math.max(0, play.spoke) * ANIM_SPEED, play.spoke >= 0 ? smooth(0, 0.3, play.spoke) * (1 - smooth(4.5, 7, play.spoke)) : 0);
    if (space && (trip.at.a === 5 || trip.at.b === 5)) stepSpace(U.uAnim.value, dt);
    // the knot's colors: painted on by the light in one lap, kept for a while, then they fade
    if (play.tri >= 0) {
      const was = play.tri; play.tri += dt;
      if (was < 2.6 && play.tri >= 2.6) say(narrow ? 'Three colors at every crossing:\nproof that it cannot be untied' : 'All three colors meet at every crossing: proof that it cannot be untied', 4600);
      U.uTri.value.set(play.triFrom, Math.min(1, play.tri / 2.6), 0);
    }
    play.triK += ((play.tri >= 0 ? 0.85 : 0) - play.triK) * ease(dt, whole ? (play.tri >= 0 ? 8 : 1.8) : 12);
    U.uTri.value.z = play.triK < 0.002 ? 0 : play.triK;
    if (Math.max(...play.orbK) > 0.05 || (play.triK > 0.3 && play.tri < 7) || Math.abs(U.uAltK.value) > 0.05 || play.yaw > 0.04) armsHideUntil = now + 500; // the labels wait until the shape is back
    // glucose: energy spreads along the bonds from the atom that was clicked
    if (play.pl >= 0) { play.pl += dt; if (play.pl > 2.4 || !whole) play.pl = -1; }
    U.uPl.value.set(Math.max(0, play.pl) * 1.15, play.pl >= 0 ? 1.7 * smooth(0, 0.15, play.pl) * (1 - smooth(1.2, 2.4, play.pl)) : 0);
    if (play.rip >= 0) { play.rip += dt; const R = U.uRip.value; R.z = 0.02 + play.ripFar * (1 - Math.exp(-play.rip * 1.9)); R.w = play.ripAmp * Math.exp(-play.rip * 1.9); if (R.w < 0.02) { R.w = 0; play.rip = -1; }
    }
    // the code rain dims where the text is
    if (trip.at.a === 6 || trip.at.b === 6) {
      if (gapAt !== rectsAt) { gapAt = rectsAt; gapRects = gapEls.map((el) => el.getBoundingClientRect()).filter((q) => q.bottom > 0 && q.top < VH); } // measured when the page moves
      const sec = gapRects, G = U.uGap.value;
      if (sec.length) { const a = world(Math.min(...sec.map((q) => q.left)), Math.max(...sec.map((q) => q.bottom))), b = world(Math.max(...sec.map((q) => q.right)), Math.min(...sec.map((q) => q.top))); G.set(a[0], b[0], a[1], b[1]); }
      else G.set(-9, -9, -9, -9);
    }
    // the dots around the pointer glow
    const P0 = U.uPtr.value, [wx, wy] = world(px, py), on = whole && mode === 'mouse' && !overUI ? 1 : 0;
    play.ptr += (on - play.ptr) * ease(dt, 5);
    const f = P0.z < 0.02 ? 1 : ease(dt, 14), P = P0; // out of sight it moves at once
    P.x += (wx - P.x) * f; P.y += (wy - P.y) * f; P.z = play.ptr;
    // each shape turns at its own (possibly changing) speed
    if (!reduce) {
      const an = Math.max(U.uAnim.value, 1e-3), ds = dt * ANIM_SPEED;
      for (const i of new Set([trip.at.a, trip.at.b])) {
        const s = SCENES[i].shape, sh = shapes[s];
        if (sh.spin) phase[s] += sh.spin.omega * ds * (i === 3 ? play.spin : 1);
      }
      const wOf = (i) => { const sh = shapes[SCENES[i].shape]; return sh.spin ? (phase[SCENES[i].shape] || sh.spin.omega * 1e-3) / an : 0; };
      U.uSpinF.value.w = wOf(trip.at.a); U.uSpinT.value.w = wOf(trip.at.b);
    }
  }

  // ---------- how big things are, and how far along the page is ----------
  // Meters across, and how that is said once the shape is whole. Between shapes the number runs from one to the next.
  const SIZES = [
    { m: 9.5e20 }, { m: 1e-10, say: 'About 0.1 nanometers across' }, { m: 9e-10, say: 'About 1 nanometer across' },
    { m: 0.074, say: '7.4 centimeters across' }, { m: null, say: 'No size: pure math' }, { m: 3.7, say: 'Its dish is 3.7 meters across' }, null,
  ];
  const UNITS = [[9.461e15, 'light-years'], [1e3, 'km'], [1, 'm'], [1e-2, 'cm'], [1e-3, 'mm'], [1e-6, 'micrometers'], [1e-9, 'nanometers']];
  const sayMeters = (m) => {
    const [u, name] = UNITS.find(([v]) => m >= v) || UNITS[UNITS.length - 1], v = m / u;
    return (v >= 1e6 ? v.toExponential(0).replace('e+', ' × 10^') : v >= 10 ? Math.round(v).toLocaleString('en-US') : v.toFixed(1)) + ' ' + name;
  };
  const scaleEl = document.createElement('p');
  scaleEl.className = 'scale';
  scaleEl.setAttribute('aria-hidden', 'true'); // a visual extra, like the hover labels
  page.appendChild(scaleEl);
  const pitchEl = document.createElement('div');
  pitchEl.className = 'pitch';
  pitchEl.setAttribute('aria-hidden', 'true');
  pitchEl.innerHTML = '<div><b></b><span>rpm of spin</span></div><div><b></b><span>vertical break (IVB)</span></div><div><b></b><span>horizontal break (HB)</span></div>';
  page.appendChild(pitchEl);
  const pitchB = [...pitchEl.querySelectorAll('b')], pitchS = [...pitchEl.querySelectorAll('span')];
  let ptText = '', ptTf = '', ptOp = '';
  // Spin and movement of the pitch drawn above, from the wind as it is this moment.
  const hbText = (side) => Math.abs(side) < 0.5 ? '0 in' : (side < 0 ? '← ' : '') + Math.round(Math.abs(side)) + ' in' + (side > 0 ? ' →' : '');
  function pitchNow() {
    const rpm = play.spin * RPM, tot = breakInches(rpm), up = tot * Math.cos(play.side), side = tot * Math.sin(play.side);
    const inches = (v) => (Math.abs(v) < 0.5 ? '0' : (v < 0 ? '−' : '') + Math.round(Math.abs(v))) + ' in';
    const p = rpm < 250 ? null : closestPitch(side, up);
    return { rpm, spin: (Math.round(rpm / 50) * 50).toLocaleString('en-US'), ivb: inches(up), hb: hbText(side),
      like: p ? 'Closest to a ' + (p.hand < 0 ? 'left-hander’s ' : '') + p.name : 'Almost no spin: a knuckleball',
      ivbAvg: play.wind && p ? `IVB · average ${inches(p.v)}` : 'vertical break (IVB)', hbAvg: play.wind && p ? `HB · average ${hbText(p.h)}` : 'horizontal break (HB)' };
  }
  function stepPitch() {
    stepMarks();
    const on = activeScene === 3 && trip.whole && !ex.active && !isPlain() && !narrow && innerHeight >= 560;
    const op = (on ? Math.min(1, figOn * 1.5) : 0).toFixed(2);
    if (op !== ptOp) { pitchEl.style.opacity = op; ptOp = op; }
    if (!on) return;
    const q = pitchNow(), t = q.spin + q.ivb + q.hb + q.ivbAvg + q.hbAvg;
    if (t !== ptText) { ptText = t; pitchB[0].textContent = q.spin; pitchB[1].textContent = q.ivb; pitchB[2].textContent = q.hb; pitchS[1].textContent = q.ivbAvg; pitchS[2].textContent = q.hbAvg; }
    const x = ((U.uShift.value.x / halfW + 1) / 2) * innerWidth, tf = `translate(-50%, 0) translate(${Math.round(x)}px, ${Math.round(capY + 22)}px)`;
    if (tf !== ptTf) { pitchEl.style.transform = tf; ptTf = tf; }
  }
  const indexEl = document.querySelector('.index'), indexLinks = [...indexEl.querySelectorAll('a')];
  let scText = '', scTf = '', scOp = '', goWas = '', toWas = -2, capY = 0;
  function stepScale() {
    if (activeScene === 3 && play.wind) {
      const q = pitchNow();
      say(narrow ? `${q.like}\n${q.spin} rpm · IVB ${q.ivb} · HB ${q.hb}` : q.like, 600);
    }
    stepPitch();
    const { a, b, p } = trip.at, A = SIZES[a], B = SIZES[b];
    let text = '', op = 0;
    const note = performance.now() < play.noteUntil;
    if (trip.whole) { text = (A && A.say) || ''; op = text && figOn > 0.02 ? Math.min(1, figOn * 1.5) : 0; }
    else if (A && B && !narrow) {
      const q = smooth(0.12, 0.88, p), near = p < 0.5 ? A : B;
      text = A.m && B.m ? sayMeters(Math.exp(Math.log(A.m) + (Math.log(B.m) - Math.log(A.m)) * q)) : near.m ? sayMeters(near.m) : near.say;
      op = smooth(0.05, 0.2, p) * (A.m && B.m ? 1 : Math.min(1, Math.abs(p - 0.5) * 6)) * (1 - 0.45 * smooth(0.9, 1, p));
    }
    if (innerHeight < 560) op = 0; // short screens: no room beside the caption
    if (note && trip.whole) { text = play.note; op = 1; }
    scaleEl.classList.toggle('note', note && trip.whole);
    if (ex.active) op = 0;
    if (text !== scText) { scText = text; if (text) scaleEl.textContent = text; }
    const o = op.toFixed(2);
    if (o !== scOp) { scaleEl.style.opacity = o; scOp = o; }
    if (op) {
      const x = ((U.uShift.value.x / halfW + 1) / 2) * innerWidth;
      const tf = `translate(-50%, 0) translate(${Math.round(x)}px, ${Math.round((capY || VH * 0.76) + (narrow && note && activeScene === 1 ? 18 : narrow && !land && play.wind ? 30 : 0))}px)`;
      if (tf !== scTf) { scaleEl.style.transform = tf; scTf = tf; }
    }
    // The side line fills as the page advances and names the section being travelled to.
    const go = (Math.min(5, a + (b - a) * (trip.whole ? 1 : p)) / 5).toFixed(3);
    if (go !== goWas) { indexEl.style.setProperty('--go', go); goWas = go; }
    const to = trip.whole || p < 0.06 || p > 0.62 ? -1 : Math.min(5, dirOf(a, b));
    if (to !== toWas) { indexLinks.forEach((l, i) => l.classList.toggle('to', i === to)); toWas = to; }
  }
  let lastP = 0, heading = 1;
  const dirOf = (a, b) => { const p = trip.at.p; if (Math.abs(p - lastP) > 1e-4) heading = p > lastP ? 1 : -1; lastP = p; return heading > 0 ? b : a; };

  // ---------- loop ----------
  const lightTarget = new THREE.Vector3();
  const head = new THREE.Vector2();
  const ray = new THREE.Vector3();
  const ease = (dt, rate) => 1 - Math.exp(-dt * rate);
  let t0 = null, last = 0, ready = false;
  let shineStart = reduce ? null : 2.34;
  let nextGlint = 4.6, glintStart = null, gMin = 0, gMax = 0;

  // Adaptive quality: if a device can't keep up (average frame over ~2 s slower than 36 fps),
  // first lower the pixel ratio, then draw 60% of the dots a little larger. The look holds. Phones step sooner and in
  // smaller steps: they are where a stutter shows most.
  let share = 1, tried = 0, level = 0, winStart = 0, winFrames = 0, winTime = 0;
  // On tall monitors the shapes are drawn larger, so their dots grow a little too and the shapes stay as solid.
  const bigK = () => Math.pow(Math.max(1, VH / 1100), 0.8);
  const sizes = () => { U.uSize.value = 30 * pr * bigK() * (share < 1 ? 1.22 : 1) * (land ? 0.72 : 1); LU.uSize.value = 240 * pr; DU.uSize.value = 22 * pr; galaxy.pixelRatio(pr); };
  let pr = dpr;
  sizes();
  addEventListener('resize', sizes);
  const STEPS = [...(dpr > 1.5 && touchFirst ? [[1.5, 1]] : []), ...(dpr > 1 ? [[touchFirst ? 1.25 : 1, 1]] : []), [touchFirst ? Math.min(dpr, 1.25) : 1, 0.6]]; // [pixel ratio, share of dots]
  function setLevel(n) {
    level = n;
    const [ratio, part] = n ? STEPS[n - 1] : [dpr, 1];
    share = part;
    if (pr !== ratio) { pr = ratio; renderer.setPixelRatio(pr); renderer.setSize(innerWidth, VH); }
    sizes();
  }
  function adapt(raw, now) {
    if (level >= STEPS.length || raw > 0.25 || U.uAssemble.value < 1) { winStart = now; winFrames = 0; winTime = 0; return; }
    winFrames++; winTime += raw;
    if (now - winStart < (touchFirst ? 1200 : 2000)) return;
    const avg = winTime / winFrames;
    winStart = now; winFrames = 0; winTime = 0;
    // If the last step didn't help, the screen itself is capped (a phone saving battery runs at 30): put it back and stop.
    if (tried && avg > tried * 0.93) { setLevel(level - 1); level = STEPS.length; return; }
    tried = 0;
    if (avg < 1 / (touchFirst ? 48 : 36)) return;
    tried = avg;
    setLevel(level + 1);
  }

  let running = true;
  resume = () => {
    if (running) return;
    running = true;
    requestAnimationFrame((now) => { last = now; frame(now); });
  };

  let warmed = null, gentleUntil = 0;
  const fpsEl = document.querySelector('.fps'); let fpsAt = 0, fpsN = 0;
  let hereTf = '', hereOp = '', hintOp = '';
  const hintEl = document.querySelector('.hint');
  function frame(now) {
    if (isPlain()) { running = false; showProbe(0); return; } // stop drawing; resume() restarts
    if (t0 === null) { t0 = now; last = now; }
    frameNo++;
    readRects(now);
    const raw = (now - last) / 1000;
    const dt = Math.min(raw, 0.05);
    last = now;
    adapt(raw, now);
    if (fpsEl) { fpsN++; if (now - fpsAt > 700) { if (activeScene === 6 && fpsAt) fpsEl.textContent = Math.round((fpsN * 1000) / (now - fpsAt)); fpsAt = now; fpsN = 0; } }
    const t = (now - t0) / 1000;

    const assemble = reduce ? 1 : Math.min(1, t / 2.6);
    U.uAssemble.value = assemble;
    U.uTime.value = reduce ? 0 : t;
    U.uAnim.value = reduce ? 0 : t * ANIM_SPEED;
    if (!ready && assemble > 0.35) {
      ready = true;
      page.dataset.phase = 'ready';
      // Once faded, take the finished progress bar out of the accessibility tree.
      setTimeout(() => { document.querySelector('.loader').hidden = true; }, 900);
      if (location.hash === '#galaxy') setTimeout(() => { history.replaceState({ galaxy: true }, ''); enterExplore(); }, 700);
    }
    if (reduce) LU.uOn.value = lightHome || ex.active ? 0 : 1;
    else {
      LU.uOn.value += ((ex.active || lightHome || away ? 0 : Math.min(1, 1.6 * assemble)) - LU.uOn.value) * ease(dt, 4); // no light in explore mode: the cursor is back
      DU.uOn.value += (1 - DU.uOn.value) * ease(dt, 0.8);
    }

    // The scroll position carries the dots between shapes; a soft shine passes over a shape once it is whole.
    if (!ex.active) {
      trip.read(sceneBoxes, VH, narrow, scrollY);
      const was = trip.whole ? trip.scene : -1;
      if (reduce) { const i = trip.want.p >= 0.5 ? trip.want.b : trip.want.a; trip.at.a = trip.at.b = i; trip.at.p = 1; }
      else trip.step(ease(dt, narrow ? 24 : 12), dt, narrow ? 2.4 : 4, narrow ? 0.85 : 0);
      const { a, b, p } = trip.at;
      showPair(a, b, trip.scene);
      setScene(trip.scene);
      U.uMorph.value = p;
      // Phones draw fewer dots while they travel (nobody can count them in flight), and all of them once a shape is whole.
      const keep = narrow && !trip.whole ? 1 - 0.45 * smooth(0.02, 0.22, p) * (1 - smooth(0.78, 0.98, p)) : 1;
      U.uKeep.value = keep;
      geo.setDrawRange(0, Math.round(N * Math.min(keep, share)));
      if (trip.whole && was !== trip.scene && !reduce) shineStart = t;
    }

    // Phones: the shape's height, and how much of it shows, follow the scroll (phoneView in journey.js), and the black
    // hole shrinks while the work list passes over it. Everywhere else a shape eases to its section's place.
    const scrub = narrow && !ex.active && !trip.jumping && introP > 0 && introP < 1 && activeScene <= 1 && trip.at.b <= 1;
    const mixP = smooth(0.15, 0.85, trip.at.p); // between two sections, the place and size change with the scroll too
    let L = layoutFor(activeScene);
    if (!trip.whole && !ex.active) {
      const a = layoutFor(trip.at.a), b = layoutFor(trip.at.b);
      L = { x: a.x + (b.x - a.x) * mixP, y: a.y + (b.y - a.y) * mixP, s: a.s + (b.s - a.s) * mixP };
    }
    if (scrub) {
      const a = layoutFor(0), b = layoutFor(1), q = smooth(0.05, 0.55, introP);
      L = { x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q, s: a.s + (b.s - a.s) * q };
    }
    const onPath = narrow && !land && !ex.active && !reduce && sceneBoxes.length === SCENES.length;
    let shown = 1;
    if (onPath) {
      const v = phoneView(sceneBoxes, VH, (1 - layoutFor(0).y / halfH) / 2, SCENES.length), j = trip.jumpP;
      shown = trip.jumping ? Math.min(v.show, 1 - smooth(0, 0.15, j) + smooth(0.7, 0.97, j)) : v.show; // a link passes over the sections between
      pathY = trip.jumping ? null : (L.y = (1 - 2 * v.y) * halfH);
    } else pathY = null;
    if (trip.jumping || play.wind) gentleUntil = now + 500; // a link, or the push arrow, moves the shape: ease there
    if (activeScene === 3 && trip.whole && play.wind) L = windLay(); // room for the arrow on every side
    const k = reduce ? 1 : ease(dt, onPath ? (now < gentleUntil ? 9 : 30) : scrub ? 30 : trip.whole ? (narrow ? 12 : 2.5) : narrow ? 24 : 9);
    U.uShift.value.x += (L.x - U.uShift.value.x) * k;
    U.uShift.value.y += (L.y - U.uShift.value.y) * k;
    U.uScale.value += (L.s - U.uScale.value) * k;
    const dimOf = (i) => (narrow ? SCENES[i].mob.dim : SCENES[i].desk.dim) ?? (i ? 1 : land ? 0.5 : Math.min(1, Math.pow(VH / 700, 1.4)));
    const dim = shown * (dimOf(trip.at.a) + (dimOf(trip.at.b) - dimOf(trip.at.a)) * mixP);
    U.uDim.value += (dim - U.uDim.value) * k;

    { const A = tints[trip.at.a], B = tints[trip.at.b], q = ex.active ? 0 : mixP; U.uInk.value.lerpVectors(A[0], B[0], q); U.uBlue.value.lerpVectors(A[1], B[1], q); }

    if (shineStart !== null) {
      const s = (t - shineStart) / 2.2;
      if (s < 0) U.uShine.value = 99;
      else if (s <= 1) U.uShine.value = 2.8 - (1 - (1 - s) * (1 - s)) * 7.4;
      else { U.uShine.value = 99; shineStart = null; }
    }

    if (!reduce && t >= nextGlint) {
      glintStart = t;
      nextGlint += 10;
      gMin = target.accentMin * U.uScale.value + U.uShift.value.x - 0.15;
      gMax = target.accentMax * U.uScale.value + U.uShift.value.x + 0.15;
    }
    if (glintStart !== null) {
      const g = (t - glintStart) / 1.8;
      if (g <= 1) U.uGlint.value = gMin + (gMax - gMin) * (g * g * (3 - 2 * g));
      else { U.uGlint.value = -9; glintStart = null; }
    }

    const lit = mode === 'mouse' || (mode === 'touch' && now - touchAt < 1500);
    const hasPointer = lit || away; // a mouse that has left the page: everything stays turned to where it went out
    grip = Math.min(1, grip + dt / 0.8);
    const hold = 0.12 + 0.88 * grip * grip;
    let hx, hy, hr;
    if (hasPointer) {
      ray.set(ndc.x, ndc.y, 0.5).unproject(camera).sub(camera.position).normalize();
      lightTarget.copy(camera.position).addScaledVector(ray, (2.6 - camera.position.z) / ray.z);
      // (the intro's black hole turns less, together with its galaxy)
      hx = 0.3 * ndc.x * (activeScene === 0 ? 0.5 : 1); hy = 0.11 * ndc.y * (activeScene === 0 ? 0.5 : 1); hr = 2.6 * hold;
      // The light stays right under the pointer (time constant ~45 ms); the head follows more slowly.
      const lk = reduce || lightSnap ? 1 : ease(dt, 22 * hold); // the first time, it appears right at the pointer
      lightSnap = false;
      U.uLight.value.lerp(lightTarget, lk);
    } else {
      const tt = reduce ? 0 : t;
      lightTarget.set(1.9 * Math.sin(0.45 * tt), 0.5 + 0.8 * Math.cos(0.33 * tt), 2.6);
      const calm = activeScene === 0 ? 0.3 : 1;
      hx = 0.35 * Math.sin(0.45 * tt) * calm; hy = 0.12 * Math.cos(0.33 * tt) * calm; hr = 1.5;
      U.uLight.value.lerp(lightTarget, reduce ? 1 : ease(dt, 5));
    }
    if (play.wind) { hx = 0; hy = 0; hr = 5; } // the ball holds still while the push is being set
    if (ex.active) { hx = 0; hy = 0; hr = 4; } // explore mode is steered by dragging instead
    if (!reduce) {
      head.x += (hx - head.x) * ease(dt, hr);
      head.y += (hy - head.y) * ease(dt, hr);
    }
    U.uHead.value.set(head.x, -head.y);
    stepPlay(dt, now);

    // Hover label: a mouse over the shape, or a recent tap; only once the shape has fully formed.
    const probing = ready && !(narrow && !ex.active && activeScene < 6 && U.uDim.value < 0.35) && !play.down && !play.wind && now > play.noteUntil && // (not over an effect that is running)
      Math.abs(U.uAltK.value) < 0.05 && trip.whole && !overUI && SCENES[activeScene].shape !== 5 && (mode === 'mouse' || (mode === 'touch' && now - touchAt < 2600));
    let hit = probing ? pick() : 0, sight = null;
    if (probing && !hit && activeScene === 0 && galaxy.on > 0.5) sight = galaxy.pick(px, py, narrow ? 22 : 14);
    showProbe(hit, sight);
    if (!hit && lit && trip.whole) hiWant = lit;
    // the lit part fades out before the next one fades in
    if (hiWant !== U.uHi.value) { U.uHiK.value *= 1 - ease(dt, 16); if (U.uHiK.value < 0.06 || !U.uHi.value) { U.uHi.value = hiWant; U.uHiK.value = 0; } }
    else U.uHiK.value += ((hiWant ? 1 : 0) - U.uHiK.value) * ease(dt, 7);
    // "You are here" follows the Sun round the galaxy.
    const sunXY = ready && galaxy.disk > 0.3 ? galaxy.sunAt() : null;
    let hereOn = !!sunXY;
    if (sunXY) {
      const tf = `translate(${Math.round(sunXY[0])}px, ${Math.round(sunXY[1])}px)`;
      if (tf !== hereTf) { here.style.transform = tf; hereTf = tf; }
      // above the Sun if that is clear of text, else below it, else hidden
      const clear = (y0, y1) => { const x0 = sunXY[0] + 10, x1 = x0 + 110; for (const r of boxRects) { if (r.width && x0 < r.right && x1 > r.left && y0 < r.bottom && y1 > r.top) return false; } return true; };
      const above = ex.active || clear(sunXY[1] - 40, sunXY[1]), below = !above && clear(sunXY[1] + 8, sunXY[1] + 34);
      here.classList.toggle('below', below);
      hereOn = above || below;
    }
    // Phones: the hint leaves as soon as the page starts to move.
    const ho = narrow && introP > 0 ? (1 - smooth(0.02, 0.18, introP)).toFixed(2) : '';
    if (ho !== hintOp) { hintEl.style.opacity = ho; hintOp = ho; page.toggleAttribute('data-off', narrow && introP > 0.1); }
    const hop = hereOn ? (Math.min(1, galaxy.disk) * smooth(0.55, 0.95, ex.active ? 1 : galaxy.on) * 0.85).toFixed(3) : '0';
    if (hop !== hereOp) { here.style.opacity = hop; hereOp = hop; }


    // Place the Sun near the middle, from where the intro's text really is: before the galaxy first shows, so it opens
    // in place, and again whenever the screen's shape changes.
    const sunKey = !ex.active ? `${innerWidth}x${VH}` : sunFor;
    if (sunKey !== sunFor) {
      sunFor = sunKey;
      const l0 = layoutFor(0);
      galaxy.placeSun(narrow, camera.aspect, l0.x / halfW, l0.y / halfH, ((1.12 * l0.s) / halfH) * VH * 0.5,
        boxRects.map((q, i) => (introEl && introEl.contains(textBoxes[i]) ? new DOMRect(q.x, q.y + introP * introH, q.width, q.height) : q)), galaxy.homeDist(narrow));
    }
    // The galaxy's centre is the black hole mark.
    stepExplore(dt);
    stepFigs(dt);
    stepScale();
    // How much of the galaxy shows: on phones it fades with the scroll position itself; on wide screens it
    // comes back once a good part of the intro is on screen, quicker than it leaves.
    const galWant = ex.active ? 1 : narrow ? 1 - smooth(0.05, 0.4, introP) : 1 - smooth(0.12, 0.62, introP);
    if (galaxy.on > 0.97) galSeen = true; // the first time, it fades in slowly
    const galK = reduce ? 1 : ease(dt, galSeen && !ex.active ? 12 : galWant && galaxy.on < 0.98 ? 3.2 : 1.4);
    galaxy.update(galK, reduce ? 1 : ease(dt, 4 * hold), ndc, hasPointer && !ex.active, lit, camera.aspect,
      galWant, U.uShift.value.x / halfW, U.uShift.value.y / halfH, narrow, (1.12 * U.uScale.value) / halfH,
      ex.active ? ex.cur : null, ex.active ? U.uShift.value.x / halfW : undefined, ex.active ? U.uShift.value.y / halfH : undefined);
    placeMarkInGalaxy();
    setTurns();
    dots.visible = U.uDim.value > 0.004; // phones: nothing to draw while the text covers the shape
    renderer.clear();
    if (warm.length && frameNo % 5 === 0) { scene.add(warm[0]); warmed = warm.shift(); }
    if (galaxy.on > 0.003) renderer.render(galaxy.scene, galaxy.camera);
    renderer.render(scene, camera);
    if (warmed) { scene.remove(warmed); warmed = null; }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// Grow the scorecard bars when they scroll into view (and right away without IntersectionObserver).
{
  const cards = document.querySelectorAll('.scorecard');
  if (!('IntersectionObserver' in window)) cards.forEach((c) => c.classList.add('in'));
  else {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.4 });
    cards.forEach((c) => io.observe(c));
  }
}
