import { makeGalaxy } from './galaxy.js';
import { N, buildMark, buildGlucose, buildMagnus, buildTrefoil, buildAtom, buildRain } from './shapes.js';

// three.js is loaded only when the dots are shown, so Plain view never downloads it.
let THREE;

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const page = document.querySelector('.page');
const stage = document.querySelector('.stage');
const loader = window.dotLoader;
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
  { shape: 0, desk: { x: 'side', y: 0, s: 0.74 }, mob: { x: 0, y: 'top', s: 0.42 } },
  // The colophon's code rain is a dim backdrop behind centered text.
  { shape: 5, desk: { x: 0, y: 0, s: 1.33, dim: 0.32 }, mob: { x: 0, y: 0, s: 0.95, dim: 0.26 } },
];

// ---------- sections: reveal text and pick the active shape ----------
let activeScene = 0;
let onScene = () => {};
const sections = [...document.querySelectorAll('section[data-scene]')];
const io = new IntersectionObserver(
  (entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      const i = +en.target.dataset.scene;
      sections.forEach((s) => s.classList.toggle('is-active', s === en.target));
      if (i !== activeScene) {
        activeScene = i;
        page.dataset.scene = String(i);
        onScene(i);
      }
    }
  },
  { rootMargin: '-50% 0px -50% 0px' },
);
sections.forEach((s) => io.observe(s));

// ---------- load: the counter tracks the real work ----------
async function main() {
  loader.set(0.02);
  THREE = await import('three');
  THREE.ColorManagement.enabled = false; // the hex colours below are used exactly as written
  loader.set(0.2);
    const builders = [buildMark, buildGlucose, buildMagnus, buildTrefoil, buildAtom, buildRain];
  const shapes = [];
  for (let k = 0; k < builders.length; k++) {
    await nextFrame();
    shapes.push(builders[k]());
    loader.set(0.2 + (0.8 * (k + 1)) / builders.length);
  }
  if (!reduce) await sleep(380);
  start(shapes);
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

const dotsVertex = /* glsl */ `
  // uAnim: the shapes' own clock (orbits, airflow, spin, disk, code rain), slower than the dots' fly-in.
  uniform float uAnim;
  uniform float uTime, uAssemble, uMorph, uSize, uGlint, uShine, uScale, uRingRadius, uDim;
  uniform vec2 uHead;
  uniform vec3 uLight, uShift, uRingCenter;
  // Orbits: part 6.x dots turn about uFxA through uFxC at radius (part - 6) * 4, Kepler-fast near the middle.
  uniform float uFxO, uFxR;
  uniform vec3 uFxC, uFxA;
  // Motion (see shapes.js): spin of the shape we come from / go to (axis xyz, rad/s in w; center), electron orbits,
  // airflow speed, and the hovered part (uHi, 0 = none).
  uniform vec4 uSpinF, uSpinT, uOrb0, uOrb1, uOrb2;
  uniform vec3 uSpinFC, uSpinTC;
  uniform float uHi, uFlow;
  attribute vec3 aFromN, aTo, aToN, aFromM, aToM;
  attribute vec4 aFromI, aToI;
  attribute float aRand;
  varying float vB, vA, vShine, vGlint, vLens;
  ${EASE}
  mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
  mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
  const float PI = 3.14159265;
  vec3 rotA(vec3 v, vec3 A, float a) { float c = cos(a), s = sin(a); return v * c + cross(A, v) * s + A * dot(A, v) * (1.0 - c); }
  // Where a dot of motion kind m.x is now: spinning with its shape (1, 4) or carried round an electron orbit (2).
  vec4 orbOf(float k) { return k < 0.5 ? uOrb0 : (k < 1.5 ? uOrb1 : uOrb2); }
  vec3 moveP(vec3 p, vec3 m, vec4 sp, vec3 sc) {
    if ((m.x > 0.5 && m.x < 1.5) || (m.x > 3.5 && m.x < 4.5)) return sc + rotA(p - sc, sp.xyz, uAnim * sp.w);
    if (m.x > 1.5 && m.x < 2.5) { vec4 o = orbOf(m.y); return rotA(p, o.xyz, uAnim * o.w); }
    return p;
  }
  vec3 moveN(vec3 n, vec3 m, vec4 sp) {
    if ((m.x > 0.5 && m.x < 1.5) || (m.x > 3.5 && m.x < 4.5)) return rotA(n, sp.xyz, uAnim * sp.w);
    if (m.x > 1.5 && m.x < 2.5) { vec4 o = orbOf(m.y); return rotA(n, o.xyz, uAnim * o.w); }
    return n;
  }

  void main() {
    float r2 = fract(sin(aRand * 91.7) * 43758.5453);

    // Morph from the previous shape (position) to the next (aTo), each dot on its own delay.
    float em = easeIO(clamp((uMorph - aRand * 0.35) / 0.65, 0.0, 1.0));
    vec3 local = mix(moveP(position, aFromM, uSpinF, uSpinFC), moveP(aTo, aToM, uSpinT, uSpinTC), em);
    vec3 n = normalize(mix(moveN(aFromN, aFromM, uSpinF), moveN(aToN, aToM, uSpinT), em) + vec3(0.0, 0.0, 1e-4));
    vec3 mot = em < 0.5 ? aFromM : aToM;
    vec4 info = mix(aFromI, aToI, em);
    float part = em < 0.5 ? aFromI.z : aToI.z;
    float ridge = info.x, thin = info.y;
    local += vec3(sin(aRand * 40.0 + uTime * 0.3), cos(aRand * 31.0), 0.9 + r2 * 1.4) * sin(em * PI) * 0.3;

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
    mat3 R = rotY(uHead.x) * rotX(uHead.y);
    vec3 lp = R * (local * uScale);
    n = normalize(R * n);
    lp += n * sin(uTime * 1.4 + aRand * 60.0) * 0.006;
    vec3 home = lp + uShift;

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
      b *= mix(1.0, 0.3 + 3.6 * pow(g, 7.0), flowW);
    }
    // Knot (kind 4): three soft lights run along the knot.
    float knotW = (aFromM.x > 3.5 && aFromM.x < 4.5 ? 1.0 - em : 0.0) + (aToM.x > 3.5 && aToM.x < 4.5 ? em : 0.0);
    if (knotW > 0.0) {
      float g = fract(mot.y * 3.0 - uAnim * 0.09);
      b *= mix(1.0, 0.75 + 1.7 * pow(g, 10.0), knotW);
    }
    // The part under the cursor lights up.
    float hi = uHi > 0.5 && abs(mot.z - uHi) < 0.5 && em > 0.99 ? 1.0 : 0.0;
    b *= 1.0 + hi * 1.3;

    // Code rain (part 7.x): each column's light falls at its own speed; glyphs glow as it passes.
    float rF = (aFromI.z > 6.9 ? 1.0 - em : 0.0) + (aToI.z > 6.9 ? em : 0.0);
    float rainHead = 0.0, rainTrail = 0.0;
    if (rF > 0.0) {
      float cs = fract(aToI.z > 6.9 ? aToI.z : aFromI.z);
      float ry = aToI.z > 6.9 ? aTo.y : position.y;
      float rb = 0.0;
      for (int h = 0; h < 2; h++) {
        float sp = 0.16 + fract(cs * 7.3 + float(h) * 0.37) * 0.22;
        float hy = 1.55 - fract(uAnim * sp + cs * 13.0 + float(h) * 0.5) * 4.2;
        float d = ry - hy;
        rainTrail = max(rainTrail, d >= 0.0 ? exp(-d * 2.6) : 0.0);
        rainHead = max(rainHead, exp(-d * d * 900.0));
      }
      float dens = pow(min(1.0, 14.0 * uScale * uScale / max(info.w, 1.0)), 0.8);
      rb = (0.035 + rainTrail * 0.85 + rainHead * 1.5 + lit * 0.3) * dens * 1.6 * (0.7 + r2 * 0.5);
      b = mix(b, rb, rF);
    }

    float glint = step(1.5, part) * step(part, 4.5) * smoothstep(0.16, 0.0, abs(home.x - uGlint));
    b += glint * 0.6;
    float band = lp.y - lp.x * 0.5 - uShine;
    float shine = exp(-band * band * 4.0);
    b += shine * 1.3;

    vB = b * uDim;
    vA = mix(0.75, 1.0, e);
    vShine = max(max(shine, rainHead * rF), hi * 0.55);
    vGlint = glint;
    vLens = max(isLens, rainTrail * rF * 0.8);
    gl_PointSize = uSize * (0.45 + r2 * r2 * 1.3) * (1.0 + shine * 0.6) / -mv.z;
  }
`;

const dotsFragment = /* glsl */ `
  uniform vec3 uInk, uBlue, uCream;
  varying float vB, vA, vShine, vGlint, vLens;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c);
    if (r > 0.5) discard;
    float a = exp(-16.0 * r * r) * vA;
    vec3 ink = mix(uInk, uCream, vShine * 0.6);
    ink = mix(ink, uBlue, vLens * 0.6);
    ink = mix(ink, uBlue, vGlint * 0.45);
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
function start(shapes) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  const dpr = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x0f110d, 1);
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const T15 = Math.tan((15 * Math.PI) / 180);
  const pointsOpts = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

  // The dots. "position" holds the shape we are morphing from; aTo the one we are morphing to.
  const rand = new Float32Array(N);
  for (let i = 0; i < N; i++) rand[i] = Math.random();
  const first = shapes[SCENES[activeScene].shape];
  const geo = new THREE.BufferGeometry();
  const attr = (arr, size) => new THREE.BufferAttribute(new Float32Array(arr), size);
  const A = {
    fromP: attr(first.pos, 3), fromN: attr(first.nrm, 3), fromI: attr(first.info, 4), fromM: attr(first.mot, 3),
    toP: attr(first.pos, 3), toN: attr(first.nrm, 3), toI: attr(first.info, 4), toM: attr(first.mot, 3),
  };
  geo.setAttribute('position', A.fromP);
  geo.setAttribute('aFromN', A.fromN);
  geo.setAttribute('aFromI', A.fromI);
  geo.setAttribute('aTo', A.toP);
  geo.setAttribute('aToN', A.toN);
  geo.setAttribute('aToI', A.toI);
  geo.setAttribute('aFromM', A.fromM);
  geo.setAttribute('aToM', A.toM);
  geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 1));

  const U = {
    uAnim: { value: 0 }, uTime: { value: 0 }, uAssemble: { value: reduce ? 1 : 0 }, uMorph: { value: 1 },
    uSize: { value: 30 * dpr }, uGlint: { value: -9 }, uShine: { value: 99 },
    uHead: { value: new THREE.Vector2() }, uLight: { value: new THREE.Vector3(-1.4, 1.2, 1.6) },
    uShift: { value: new THREE.Vector3() }, uScale: { value: 1 }, uDim: { value: 1 },
    uRingCenter: { value: new THREE.Vector3() }, uRingRadius: { value: 1 },
    uFxO: { value: 0 }, uFxR: { value: 1 }, uFxC: { value: new THREE.Vector3() }, uFxA: { value: new THREE.Vector3(0, 1, 0) },
    uSpinF: { value: new THREE.Vector4() }, uSpinT: { value: new THREE.Vector4() },
    uSpinFC: { value: new THREE.Vector3() }, uSpinTC: { value: new THREE.Vector3() },
    uOrb0: { value: new THREE.Vector4() }, uOrb1: { value: new THREE.Vector4() }, uOrb2: { value: new THREE.Vector4() },
    uHi: { value: 0 }, uFlow: { value: 0.8 },
    uInk: { value: vec('#c9d4b8') }, uBlue: { value: vec('#7fa8a3') }, uCream: { value: vec('#f0e5c8') },
  };
  const atomShape = shapes.find((sh) => sh.orb);
  if (atomShape) atomShape.orb.forEach((o, k) => U['uOrb' + k].value.fromArray(o));
  const flowShape = shapes.find((sh) => sh.flow);
  if (flowShape) U.uFlow.value = flowShape.flow;
  const dots = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: dotsVertex, fragmentShader: dotsFragment, ...pointsOpts }));
  dots.frustumCulled = false;
  scene.add(dots);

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
  const textBoxes = [...document.querySelectorAll('.intro-id, .intro .tagline, .intro .glance a, .topbar, .hint, .pill, .index')];

  // ---------- layout ----------
  let halfW = 1, halfH = 1, narrow = false;
  const layoutFor = (i) => {
    const sc = SCENES[i];
    if (narrow) return { x: 0, y: sc.mob.y === 'top' ? halfH * 0.6 : sc.mob.y, s: sc.mob.s };
    // Sections laid out in columns either side (an evidence column, or .split) center the shape between them on wide screens.
    const two = sections.find((s) => +s.dataset.scene === i)?.querySelector('.panel > .evidence, .panel.split') && innerWidth >= 1180 && page.dataset.mode !== 'plain';
    if (sc.desk.x === 'side' && two) return { x: 0, y: sc.desk.y, s: sc.desk.s * 0.8 };
    return { x: sc.desk.x === 'side' ? halfW * 0.47 : sc.desk.x, y: sc.desk.y, s: sc.desk.s };
  };
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    const dist = Math.max(2.35 / T15, 1.7 / (T15 * camera.aspect));
    camera.position.set(0, 0, dist);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    // The loader's SVG ring is drawn where the mark's 96 beads land (see ringPx in index.html).
    U.uRingRadius.value = (loader.ringPx() * 2 * dist * T15) / h;
    halfH = dist * T15;
    halfW = halfH * camera.aspect;
    narrow = w <= 760;
  }
  resize();
  addEventListener('resize', resize);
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
  applyFx(target);
  const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  function morphTo(k) {
    if (k === shapeNow) return;
    // Bake wherever each dot is right now into "from", so an interrupted morph doesn't jump.
    const m = U.uMorph.value;
    const fp = A.fromP.array, fn = A.fromN.array, fi = A.fromI.array;
    const tp = A.toP.array, tn = A.toN.array, ti = A.toI.array;
    const fm = A.fromM.array, tm = A.toM.array;
    for (let i = 0; i < N; i++) {
      const e = m >= 1 ? 1 : easeIO(Math.min(1, Math.max(0, (m - rand[i] * 0.35) / 0.65)));
      for (let c = 0; c < 3; c++) {
        fp[i * 3 + c] += (tp[i * 3 + c] - fp[i * 3 + c]) * e;
        fn[i * 3 + c] += (tn[i * 3 + c] - fn[i * 3 + c]) * e;
      }
      fi[i * 4] += (ti[i * 4] - fi[i * 4]) * e;
      fi[i * 4 + 1] += (ti[i * 4 + 1] - fi[i * 4 + 1]) * e;
      fi[i * 4 + 3] += (ti[i * 4 + 3] - fi[i * 4 + 3]) * e;
      if (e >= 0.5) { fi[i * 4 + 2] = ti[i * 4 + 2]; fm[i * 3] = tm[i * 3]; fm[i * 3 + 1] = tm[i * 3 + 1]; fm[i * 3 + 2] = tm[i * 3 + 2]; }
    }
    // the shape we leave keeps turning the way it was
    U.uSpinF.value.copy(U.uSpinT.value); U.uSpinFC.value.copy(U.uSpinTC.value);
    shapeNow = k;
    target = shapes[k];
    applyFx(target);
    setSpin(U.uSpinT.value, U.uSpinTC.value, target);
    tm.set(target.mot);
    tp.set(target.pos);
    tn.set(target.nrm);
    ti.set(target.info);
    if (reduce) {
      fp.set(target.pos);
      fn.set(target.nrm);
      fi.set(target.info);
      fm.set(target.mot);
    }
    for (const a of Object.values(A)) a.needsUpdate = true;
    U.uMorph.value = reduce ? 1 : 0;
  }
  onScene = (i) => morphTo(SCENES[i].shape);  onScene(activeScene);

  // ---------- pointer ----------
  const ndc = new THREE.Vector2();
  let mode = 'none', touchAt = 0, px = 0, py = 0, overUI = false;
  const onPointer = (e) => {
    ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    px = e.clientX; py = e.clientY;
    overUI = !!(e.target && e.target.closest && e.target.closest('a, button, summary, input, .topbar, .probe'));
    if (e.pointerType === 'mouse') mode = 'mouse';
    else { mode = 'touch'; touchAt = performance.now(); }
  };
  addEventListener('pointermove', onPointer, { passive: true });
  addEventListener('pointerdown', onPointer, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { if (mode === 'mouse') mode = 'none'; });

  // ---------- hover labels: name the part of the shape under the pointer ----------
  const probe = document.createElement('div');
  probe.className = 'probe';
  probe.setAttribute('aria-hidden', 'true'); // a visual extra: the same facts are in the text
  probe.innerHTML = '<b></b><span></span>';
  page.appendChild(probe);
  let shown = 0;
  const pv = new THREE.Vector3();
  const rot = (v, A, a) => { // Rodrigues, like rotA in the shader
    const c = Math.cos(a), s = Math.sin(a), d = A[0] * v[0] + A[1] * v[1] + A[2] * v[2];
    return [v[0] * c + (A[1] * v[2] - A[2] * v[1]) * s + A[0] * d * (1 - c), v[1] * c + (A[2] * v[0] - A[0] * v[2]) * s + A[1] * d * (1 - c), v[2] * c + (A[0] * v[1] - A[1] * v[0]) * s + A[2] * d * (1 - c)];
  };
  function pick() {
    const gs = target.groups;
    if (!gs) return 0;
    const tm = U.uAnim.value, sp = U.uSpinT.value, sc = U.uSpinTC.value, S = U.uScale.value, sh = U.uShift.value;
    const hx = U.uHead.value.x, hy = U.uHead.value.y, cX = Math.cos(hy), sX = Math.sin(hy), cY = Math.cos(hx), sY = Math.sin(hx);
    const lim = (narrow ? 30 : 24) ** 2;
    let best = 0, bd = lim;
    for (let g = 1; g < gs.length; g++) {
      const G = gs[g];
      if (!G) continue;
      const k = G.kind, P = G.pts;
      for (let i = 0; i < P.length; i += 3) {
        let q = [P[i], P[i + 1], P[i + 2]];
        if (k === 1 || k === 4) q = rot([q[0] - sc.x, q[1] - sc.y, q[2] - sc.z], [sp.x, sp.y, sp.z], tm * sp.w).map((v, j) => v + sc.getComponent(j));
        else if (k === 2) { const o = U['uOrb' + Math.round(G.param)].value; q = rot(q, [o.x, o.y, o.z], tm * o.w); }
        // scale, turn toward the light (rotX, then rotY), shift, project
        let x = q[0] * S, y = q[1] * S, z = q[2] * S;
        const y1 = cX * y - sX * z, z1 = sX * y + cX * z;
        const x2 = cY * x + sY * z1, z2 = -sY * x + cY * z1;
        pv.set(x2 + sh.x, y1 + sh.y, z2 + sh.z).project(camera);
        const dx = ((pv.x + 1) / 2) * innerWidth - px, dy = ((1 - pv.y) / 2) * innerHeight - py, d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = g; }
      }
    }
    return best;
  }
  // g: a part of the current shape (highlighted too), or info: a landmark in the galaxy.
  function showProbe(g, info) {
    const key = info || g;
    if (key !== shown) {
      shown = key;
      const it = info || (g && target.groups[g]);
      if (it) { probe.firstChild.textContent = it.label; probe.lastChild.textContent = it.detail; }
      probe.classList.toggle('on', !!it);
    }
    if (key) {
      const w = probe.offsetWidth, h = probe.offsetHeight;
      const x = px + 18 + w > innerWidth - 8 ? px - 18 - w : px + 18;
      const y = Math.min(innerHeight - h - 8, Math.max(8, py + 16));
      probe.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    }
    U.uHi.value = info ? 0 : g;
  }

  // ---------- loop ----------
  const lightTarget = new THREE.Vector3();
  const head = new THREE.Vector2();
  const ray = new THREE.Vector3();
  const ease = (dt, rate) => 1 - Math.exp(-dt * rate);
  let t0 = null, last = 0, ready = false;
  let shineStart = reduce ? null : 2.34;
  let nextGlint = 4.6, glintStart = null, gMin = 0, gMax = 0;

  // Adaptive quality: if a device can't keep up (average frame over ~2 s slower than 36 fps),
  // first drop to 1x pixel ratio, then draw 60% of the dots a little larger. The look holds.
  let level = 0, winStart = 0, winFrames = 0, winTime = 0;
  const sizes = () => { U.uSize.value = 30 * pr * (level >= 2 ? 1.22 : 1); LU.uSize.value = 240 * pr; DU.uSize.value = 22 * pr; galaxy.pixelRatio(pr); };
  let pr = dpr;
  function adapt(raw, now) {
    if (level >= 2 || raw > 0.25 || U.uAssemble.value < 1) { winStart = now; winFrames = 0; winTime = 0; return; }
    winFrames++; winTime += raw;
    if (now - winStart < 2000) return;
    const avg = winTime / winFrames;
    winStart = now; winFrames = 0; winTime = 0;
    if (avg < 1 / 36) return;
    level++;
    if (level === 1 && pr > 1) { pr = 1; renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight); }
    else { level = 2; geo.setDrawRange(0, Math.round(N * 0.6)); }
    sizes();
  }

  let running = true;
  resume = () => {
    if (running) return;
    running = true;
    requestAnimationFrame((now) => { last = now; frame(now); });
  };

  function frame(now) {
    if (isPlain()) { running = false; showProbe(0); return; } // stop drawing; resume() restarts
    if (t0 === null) { t0 = now; last = now; }
    const raw = (now - last) / 1000;
    const dt = Math.min(raw, 0.05);
    last = now;
    adapt(raw, now);
    const t = (now - t0) / 1000;

    const assemble = reduce ? 1 : Math.min(1, t / 2.6);
    U.uAssemble.value = assemble;
    U.uTime.value = reduce ? 0 : t;
    U.uAnim.value = reduce ? 0 : t * ANIM_SPEED;
    if (!ready && assemble > 0.55) {
      ready = true;
      page.dataset.phase = 'ready';
      // Once faded, take the finished progress bar out of the accessibility tree.
      setTimeout(() => { document.querySelector('.loader').hidden = true; }, 900);
    }
    if (!reduce) {
      LU.uOn.value += (Math.min(1, 1.6 * assemble) - LU.uOn.value) * ease(dt, 4);
      DU.uOn.value += (1 - DU.uOn.value) * ease(dt, 0.8);
    }

    // Morph, then let a soft shine pass over the new shape.
    if (U.uMorph.value < 1) {
      U.uMorph.value = Math.min(1, U.uMorph.value + dt / 1.8);
      if (U.uMorph.value >= 1 && !reduce) shineStart = t;
    }

    const L = layoutFor(activeScene);
    const k = reduce ? 1 : ease(dt, 2.5);
    U.uShift.value.x += (L.x - U.uShift.value.x) * k;
    U.uShift.value.y += (L.y - U.uShift.value.y) * k;
    U.uScale.value += (L.s - U.uScale.value) * k;
    const sc = SCENES[activeScene], dim = (narrow ? sc.mob.dim : sc.desk.dim) ?? 1;
    U.uDim.value += (dim - U.uDim.value) * k;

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

    const hasPointer = mode === 'mouse' || (mode === 'touch' && now - touchAt < 1500);
    let hx, hy, hr;
    if (hasPointer) {
      ray.set(ndc.x, ndc.y, 0.5).unproject(camera).sub(camera.position).normalize();
      lightTarget.copy(camera.position).addScaledVector(ray, (2.6 - camera.position.z) / ray.z);
      hx = 0.5 * ndc.x; hy = 0.18 * ndc.y; hr = 4.5;
      // The light stays right under the pointer (time constant ~45 ms); the head follows more slowly.
      const lk = reduce ? 1 : ease(dt, 22);
      U.uLight.value.lerp(lightTarget, lk);
    } else {
      const tt = reduce ? 0 : t;
      lightTarget.set(1.9 * Math.sin(0.45 * tt), 0.5 + 0.8 * Math.cos(0.33 * tt), 2.6);
      hx = 0.35 * Math.sin(0.45 * tt); hy = 0.12 * Math.cos(0.33 * tt); hr = 1.5;
      U.uLight.value.lerp(lightTarget, reduce ? 1 : ease(dt, 5));
    }
    if (!reduce) {
      head.x += (hx - head.x) * ease(dt, hr);
      head.y += (hy - head.y) * ease(dt, hr);
    }
    U.uHead.value.set(head.x, -head.y);

    // Hover label: a mouse over the shape, or a recent tap; only once the shape has fully formed.
    const probing = ready && U.uMorph.value >= 1 && !overUI && SCENES[activeScene].shape !== 5 && (mode === 'mouse' || (mode === 'touch' && now - touchAt < 2600));
    let hit = probing ? pick() : 0, land = null;
    if (probing && !hit && activeScene === 0 && galaxy.on > 0.5) land = galaxy.pick(px, py, narrow ? 22 : 14);
    showProbe(hit, land);
    // "You are here" follows the Sun round the galaxy.
    const sunXY = ready && galaxy.on > 0.3 ? galaxy.sunAt() : null;
    let hereOn = !!sunXY;
    if (sunXY) {
      here.style.transform = `translate(${Math.round(sunXY[0])}px, ${Math.round(sunXY[1])}px)`;
      // above the Sun if that is clear of text, else below it, else hidden
      const clear = (y0, y1) => { const x0 = sunXY[0] + 10, x1 = x0 + 110; for (const el of textBoxes) { const r = el.getBoundingClientRect(); if (r.width && x0 < r.right && x1 > r.left && y0 < r.bottom && y1 > r.top) return false; } return true; };
      const above = clear(sunXY[1] - 40, sunXY[1]), below = !above && clear(sunXY[1] + 8, sunXY[1] + 34);
      here.classList.toggle('below', below);
      hereOn = above || below;
    }
    here.style.opacity = hereOn ? Math.min(1, galaxy.on) * 0.85 : 0;


    // The galaxy's centre is the black hole mark.
    galaxy.update(reduce ? 1 : ease(dt, 1.4), reduce ? 1 : ease(dt, 4), ndc, hasPointer, camera.aspect,
      activeScene === 0, U.uShift.value.x / halfW, U.uShift.value.y / halfH, narrow, (1.12 * U.uScale.value) / halfH);
    renderer.clear();
    if (galaxy.on > 0.003) renderer.render(galaxy.scene, galaxy.camera);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// ---------- magnetic buttons: they lean a few pixels toward the pointer ----------
if (!reduce && matchMedia('(hover: hover) and (pointer: fine)').matches) {
  for (const b of document.querySelectorAll('.btn:not(.is-soon)')) {
    b.addEventListener('pointermove', (e) => {
      const r = b.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
      const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      b.style.translate = `${(dx * 4).toFixed(1)}px ${(dy * 3).toFixed(1)}px`;
    });
    b.addEventListener('pointerleave', () => { b.style.translate = ''; });
  }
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
