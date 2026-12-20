// The Milky Way behind the intro, made only of dots: about 150,000 stars in a tilted spiral galaxy whose centre
// is the black hole mark, as Sagittarius A* is the centre of ours. The disk turns (inner stars faster), a dust
// lane darkens the near side of the midplane, and the galaxy turns gently toward the pointer with the black hole.
// Landmarks can be pointed at: the Sun with its planets ("you are here"), nearby stars such as Betelgeuse,
// and nebulae and clusters across the disk.
// Scale: 1 unit = 13,000 light-years; the Sun is 2 units (26,000 ly) from the centre.

const NDISK = 112000, NSPUR = 6000, NBULGE = 24000, NFIELD = 6000;
const BASE_INC = -1.3;            // ~74°, seen from above its plane like the black hole's disk, which shares this tilt
const BASE_PA = Math.atan(0.5);   // the band climbs from lower left to upper right
const LY = 1 / 13000;
const PHONE_PHASE = 4.7;          // phones: the Sun starts just below the mark, where the narrow screen still shows it
const SUN_R = 2.0, SUN_TH = -0.2;  // starts near the band's upper-right end, clear of the text, and drifts slowly up and over
// Inner stars turn much faster than outer ones, so the core visibly swirls while the Sun drifts slowly.
const omega = (r) => 0.003 + 0.045 / Math.pow(1 + 3 * r, 1.3); // rad per unit of shape time (uAnim)

// Kinds: 0 disk, 1 bulge, 2 far sky, 3 landmark (galaxy scale), 4 near the Sun (drawn at a fixed size on screen)
const vertex = /* glsl */ `
  uniform float uAnim, uOn, uPx, uAspect, uInc, uPA, uPtrOn, uDist, uPhase, uMarkR, uGain, uSys, uZoom, uSky;
  uniform vec2 uHole, uPtr, uRes, uHead, uFade;
  mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
  mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
  attribute vec3 aG;     // radius, starting angle, height (far sky: x, y, z)
  attribute vec3 aS;     // kind, brightness, dustiness (kind 4: how flat the orbit is drawn)
  attribute vec3 aL;     // kind 4: offset radius in px, starting angle, angular speed
  attribute vec3 aC;
  varying vec3 vC; varying float vSpike, vRing;
  vec3 place(vec3 g) {
    float r = g.x, th = g.y + uPhase + uAnim * (0.003 + 0.045 / pow(1.0 + 3.0 * r, 1.3));
    vec3 p = vec3(r * cos(th), r * sin(th), g.z);
    float ci = cos(uInc), si = sin(uInc);
    p = vec3(p.x, p.y * ci - p.z * si, p.y * si + p.z * ci);
    float cp = cos(uPA), sp = sin(uPA);
    p = vec3(p.x * cp - p.y * sp, p.x * sp + p.y * cp, p.z);
    return rotY(uHead.x) * (rotX(uHead.y) * p);  // turns exactly as the black hole does, so its disk stays in the plane
  }
  void main() {
    float kind = aS.x;
    vec3 p; float lane = 0.0;
    if (kind < 1.5 || kind > 2.5) {
      p = place(aG);
      // Dust lane: stars near the midplane on the half nearer to us are dimmed (as in an edge-on galaxy).
      if (kind < 1.5) lane = exp(-pow(aG.z / 0.05, 2.0)) * smoothstep(0.0, 0.25, p.z) * smoothstep(0.3, 0.8, aG.x) * aS.z;
    } else {
      p = aG;
      p.xy -= uPtr * uPtrOn * 0.1;   // the far sky drifts a little against the pointer
    }
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_Position.xy += uHole * gl_Position.w;   // centred on the black hole mark
    if (kind > 3.5) {
      // Planets and nearby stars sit at fixed pixel offsets around the Sun; planets go round (Kepler speeds).
      float a = aL.y + uAnim * aL.z;
      vec2 off = vec2(cos(a), sin(a) * aS.z) * aL.x * uPx * uSys;  // uSys: the diagram grows as you fly in
      gl_Position.xy += off / uRes * 2.0 * gl_Position.w;
    }

    float b = aS.y * (1.0 - 0.88 * lane) * uGain * (1.0 + 0.16 * log2(uZoom));  // flying in (explore mode) brightens the stars around you
    if (kind > 0.5 && kind < 1.5) b *= mix(1.0, 0.3, clamp(log2(uZoom) / 2.5, 0.0, 1.0)); // but the dense bulge must not burn out
    // stars right behind the black hole fade a little, so the mark stays readable (a soft fade, not a hole)
    vec2 h = (gl_Position.xy / gl_Position.w - uFade) * vec2(uAspect, 1.0);
    if (kind < 1.5) b *= mix(0.35, 1.0, smoothstep(0.25 * uMarkR, 1.1 * uMarkR, length(h)));
    vec2 d = (gl_Position.xy / gl_Position.w - uPtr) * vec2(uAspect, 1.0);
    b *= 1.0 + 1.8 * uPtrOn * exp(-dot(d, d) / 0.03);   // the pointer is a light: stars near it brighten
    if (kind > 1.5 && kind < 2.5) b *= 0.8 + 0.2 * sin(uAnim * (0.7 + aS.z * 2.0) + aS.z * 91.0);
    float persp = clamp(uDist / max(-mv.z, 0.15), 0.6, 1.6 + 0.35 * log2(uZoom));
    if (kind > 0.5 && kind < 1.5) persp = min(persp, 1.6); // bulge stars stay fine-grained up close
    if (kind < 1.5) { float grow = persp / clamp(uDist / max(-mv.z, 0.15), 0.6, 1.6); b /= pow(grow, 0.85); } // bigger up close, but not brighter in sum: dense regions never burn out
    if (kind < 0.5) b *= mix(1.0, 0.55, clamp(log2(uZoom) / 3.0, 0.0, 1.0) * exp(-aG.x * aG.x / 0.8));
    gl_PointSize = kind > 2.5 ? uPx * aL.x * (kind > 3.5 ? 1.0 : persp) : uPx * (1.5 + 2.6 * aS.y * aS.y) * persp;
    if (kind > 3.5) gl_PointSize = uPx * (aS.y > 0.5 ? 5.0 : 3.0) * (1.0 + 0.25 * (uSys - 1.0));
    vC = aC * b * (kind > 1.5 && kind < 2.5 ? max(uOn, uSky) : uOn);  // the far sky stays, faintly, behind the later sections
    vSpike = kind < 2.5 ? smoothstep(0.72, 1.0, aS.y) * (kind > 1.5 ? 1.0 : 0.8) : 0.0;
    vRing = kind > 2.5 && kind < 3.5 ? 1.0 : 0.0;
  }
`;
const fragment = /* glsl */ `
  varying vec3 vC; varying float vSpike, vRing;
  void main() {
    vec2 q = gl_PointCoord - 0.5;
    float r2 = dot(q, q);
    if (r2 > 0.25) discard;
    float a = exp(-r2 * 40.0) + 0.18 * exp(-r2 * 10.0);
    a += vSpike * 0.5 * (exp(-abs(q.x) * 70.0) + exp(-abs(q.y) * 70.0)) * (1.0 - smoothstep(0.0, 0.25, r2));
    // landmarks: a bright point inside a thin ring, so they can be found
    if (vRing > 0.5) a = exp(-r2 * 220.0) * 1.4 + 0.55 * exp(-pow((sqrt(r2) - 0.38) / 0.04, 2.0));
    gl_FragColor = vec4(vC * a, 1.0);
  }
`;

// Landmarks at galaxy scale, placed from the Sun by galactic longitude l (0° = toward the centre) and distance.
const FAR = [
  ['Eta Carinae', 'A star system ~100 times the Sun’s mass, 7,500 light-years away in the Carina arm', 287.6, 7500, 0],
  ['Crab Nebula', 'Remains of a star seen exploding in 1054, 6,500 light-years away', 184.6, 6500, 0],
  ['Eagle Nebula', 'Home of the Pillars of Creation, 7,000 light-years away', 17, 7000, 0],
  ['Cygnus X-1', 'The first black hole ever identified, 7,200 light-years away', 71.3, 7200, 0],
  ['Omega Centauri', 'The largest globular cluster, about 10 million stars, 17,000 light-years away', 309.1, 17000, -4800],
  ['Lagoon Nebula', 'A glowing cloud where stars are forming, 4,100 light-years away toward the centre', 6.0, 4100, 0],
  ['Ring Nebula', 'The shell a dying Sun-like star puffed off, 2,300 light-years away', 63.2, 2300, 0],
  ['Cassiopeia A', 'The youngest known supernova remnant in our galaxy, 11,000 light-years away', 111.7, 11000, 0],
  ['Westerlund 1', 'The most massive young star cluster known in the Milky Way, 12,000 light-years away', 339.5, 12000, 0],
  ['Double Cluster', 'Two star clusters side by side in Perseus, 7,500 light-years away', 135, 7500, 0],
  ['Deneb', 'One of the most luminous stars known, ~2,600 light-years away in Cygnus', 84.3, 2600, 0],
  ['M13', 'The Great Globular Cluster in Hercules, 22,000 light-years away, high above the disk', 59, 22200, 16000],
  ['47 Tucanae', 'A dense globular cluster of millions of old stars, 14,700 light-years away', 305.9, 14700, -10000],
];
// Near the Sun: [label, detail, px from the Sun, angle, colour, bright]. Spread out on screen so each can be pointed at.
const NEAR = [
  ['Betelgeuse', 'Red supergiant in Orion, ~550 light-years from Earth. In place of the Sun, it would reach past Jupiter.', 44, 2.75, [0.98, 0.66, 0.46], 1],
  ['Rigel', 'Blue supergiant in Orion, ~860 light-years away', 52, 3.6, [0.78, 0.9, 0.98], 1],
  ['Orion Nebula', 'A nursery of new stars, ~1,340 light-years away', 60, 3.15, [0.62, 0.78, 0.74], 0],
  ['Sirius', 'The brightest star in our night sky, 8.6 light-years away', 36, 0.5, [0.96, 0.97, 1.0], 1],
  ['Polaris', 'The North Star, ~430 light-years away', 46, 5.5, [0.96, 0.93, 0.82], 0],
  ['Alpha Centauri', 'The nearest star system to the Sun, 4.4 light-years away', 34, 1.5, [0.98, 0.9, 0.72], 0],
  ['Vega', 'A bright blue-white star 25 light-years away; it was the North Star 12,000 years ago', 38, 4.3, [0.86, 0.93, 1.0], 1],
  ['Antares', 'Red supergiant at the heart of Scorpius, ~550 light-years away', 56, 0.95, [0.98, 0.6, 0.42], 1],
  ['Pleiades', 'The Seven Sisters: a young star cluster ~440 light-years away', 58, 2.2, [0.78, 0.88, 0.96], 0],
];
// The inner planets, drawn as a small diagram around the Sun: [name, orbit px, colour, detail]
const PLANETS = [
  ['Mercury', 8, [0.8, 0.78, 0.72], 'Closest planet to the Sun'],
  ['Venus', 12, [0.95, 0.88, 0.7], 'Second planet: the hottest, under thick clouds'],
  ['Earth', 17, [0.55, 0.8, 0.85], 'You are here: the third planet, 1 AU from the Sun'],
  ['Mars', 23, [0.95, 0.62, 0.45], 'Fourth planet, the red one'],
];

export function makeGalaxy(THREE, dpr, U) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const GU = {
    uAnim: U.uAnim, uHead: U.uHead, uOn: { value: 0 }, uPx: { value: dpr }, uAspect: { value: 1 }, uDist: { value: 9 },
    uInc: { value: BASE_INC }, uPA: { value: BASE_PA }, uPtrOn: { value: 0 }, uPhase: { value: 0 }, uMarkR: { value: 0.3 }, uGain: { value: 1 }, uSys: { value: 1 }, uZoom: { value: 1 }, uSky: { value: 0 }, uFade: { value: new THREE.Vector2() },
    uHole: { value: new THREE.Vector2() }, uPtr: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2(1, 1) },
  };

  let rs = 20261219;
  const rnd = () => { rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0; return rs / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
  const cream = [0.94, 0.9, 0.78], moss = [0.79, 0.83, 0.72], sage = [0.5, 0.68, 0.66], white = [0.98, 0.96, 0.9];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const G = [], S = [], L = [], C = [];
  const put = (g, s, l, c) => { G.push(...g); S.push(...s); L.push(...l); C.push(...c); };

  // Two main log-spiral arms, plus the short Orion Spur that the Sun sits in.
  const PITCH = 1 / Math.tan((14 * Math.PI) / 180);
  const armAt = (r, arm) => arm * Math.PI + Math.log(r / 0.35) * PITCH;
  const knots = Array.from({ length: 260 }, () => { const r = 0.6 + rnd() * 3.4, arm = rnd() < 0.5 ? 0 : 1; return [r, armAt(r, arm) + gauss() * 0.12]; });
  for (let i = 0; i < NDISK; i++) {
    let r, th;
    const kind = rnd();
    if (kind < 0.1) { const k = knots[Math.floor(rnd() * knots.length)]; r = k[0] + gauss() * 0.06; th = k[1] + (gauss() * 0.06) / k[0]; }
    else {
      r = 0.25 + -Math.log(1 - rnd() * 0.985) * 0.8;
      if (r > 4.6) r = 0.3 + rnd() * 4.3;
      th = kind < 0.68 ? armAt(r, rnd() < 0.5 ? 0 : 1) + gauss() * (0.22 + 0.05 * r) : rnd() * Math.PI * 2;
    }
    const young = kind < 0.68;
    let b = (0.26 + 0.42 * Math.pow(rnd(), 3)) * (1.3 - Math.min(r, 4.5) / 5.5);
    if (kind < 0.1) b *= 1.9;
    if (rnd() < 0.012) b = 0.7 + rnd() * 0.3; // bright giants scattered through the disk
    put([r, th, gauss() * (0.045 + 0.012 * r)], [0, Math.min(1, b), 0.5 + 0.5 * rnd()], [0, 0, 0], young ? mix(moss, sage, 0.25 + 0.55 * rnd()) : mix(moss, cream, rnd() * 0.6));
  }
  for (let i = 0; i < NSPUR; i++) {
    const t = gauss() * 0.5, r = SUN_R + t * 0.35 + gauss() * 0.05, th = SUN_TH + t * 0.32 + gauss() * 0.04;
    put([r, th, gauss() * 0.04], [0, 0.2 + 0.3 * Math.pow(rnd(), 3), 0.5 + 0.5 * rnd()], [0, 0, 0], mix(moss, sage, 0.3 + 0.5 * rnd()));
  }
  // Bulge: a dense, slightly flattened cloud of older, warmer stars around the centre.
  for (let i = 0; i < NBULGE; i++) {
    const x = gauss() * 0.44, y = gauss() * 0.44, z = gauss() * 0.26;
    // softer right at the centre, so the black hole mark stays readable in front of it
    const rr = Math.hypot(x, y, z);
    const b = (0.22 + 0.3 * Math.pow(rnd(), 2)) * Math.exp(-rr / 0.8) * (0.45 + 0.55 * Math.min(1, rr / 0.5));
    put([Math.max(0.02, Math.hypot(x, y)), Math.atan2(y, x), z], [1, b, 0], [0, 0, 0], mix(cream, white, rnd() * 0.5));
  }
  // The far sky: scattered stars well behind the galaxy, which twinkle and drift against the pointer.
  for (let i = 0; i < NFIELD; i++) {
    put([(rnd() * 2 - 1) * 16, (rnd() * 2 - 1) * 10, -8 - rnd() * 10], [2, 0.08 + 0.9 * Math.pow(rnd(), 9), rnd()], [0, 0, 0], [cream, moss, sage, white][Math.floor(rnd() * 4)]);
  }

  // Landmarks. Each is listed with the galaxy coordinates the shader turns, so the hover label can follow it.
  const marks = [];
  const sun = [SUN_R * Math.cos(SUN_TH), SUN_R * Math.sin(SUN_TH)];
  const toC = [-Math.cos(SUN_TH), -Math.sin(SUN_TH)], along = [-Math.sin(SUN_TH), Math.cos(SUN_TH)];
  for (const [label, detail, l, dist, zly] of FAR) {
    const a = (l * Math.PI) / 180, d = dist * LY;
    const x = sun[0] + d * (Math.cos(a) * toC[0] + Math.sin(a) * along[0]), y = sun[1] + d * (Math.cos(a) * toC[1] + Math.sin(a) * along[1]);
    const g = [Math.hypot(x, y), Math.atan2(y, x), zly * LY];
    // a small glowing cloud of dots around it: sage for nebulae and remnants, cream for clusters and stars
    const isCluster = /Cluster|Centauri|M13|Tucanae|Westerlund|Deneb|Carinae/.test(label);
    for (let k = 0; k < 220; k++) {
      const sx = x + gauss() * 0.045, sy = y + gauss() * 0.045;
      put([Math.hypot(sx, sy), Math.atan2(sy, sx), g[2] + gauss() * 0.025], [0, 0.22 + 0.4 * Math.pow(rnd(), 3), 0], [0, 0, 0], isCluster ? mix(cream, white, rnd()) : mix(sage, moss, rnd() * 0.5));
    }
    put(g, [3, 0.7, 0], [7, 0, 0], cream);
    marks.push({ label, detail, g, px: 0, ang: 0, cat: 'far' });
  }
  put([SUN_R, SUN_TH, 0], [3, 1.0, 0], [9, 0, 0], [0.98, 0.92, 0.72]);
  marks.push({ label: 'The Sun · you are here', detail: 'Our solar system, 26,000 light-years from the centre. One lap around the galaxy takes about 230 million years.', g: [SUN_R, SUN_TH, 0], px: 0, ang: 0, sun: true, cat: 'sun' });
  // Planets: an orbit ring of faint dots, and the planet itself moving at its Kepler speed (Earth: 0.9 rad per shape-second).
  for (const [name, R, col, detail] of PLANETS) {
    const w = 0.9 * Math.pow(R / 17, -1.5), a0 = rnd() * Math.PI * 2;
    for (let k = 0; k < 40; k++) put([SUN_R, SUN_TH, 0], [4, 0.3, 0.45], [R, (k / 28) * Math.PI * 2, 0], moss);
    put([SUN_R, SUN_TH, 0], [4, 0.9, 0.45], [R, a0, w], col);
    marks.push({ label: name, detail, g: [SUN_R, SUN_TH, 0], px: R, ang: a0, w, flat: 0.45, cat: 'planet' });
  }
  for (const [label, detail, R, ang, col, bright] of NEAR) {
    put([SUN_R, SUN_TH, 0], [4, bright ? 0.95 : 0.7, 1], [R, ang, 0], col);
    marks.push({ label, detail: detail + ' (spaced out here so you can point at it)', g: [SUN_R, SUN_TH, 0], px: R, ang, w: 0, flat: 1, cat: 'near' });
  }

  const NS = G.length / 3;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NS * 3), 3)); // unused, but three needs it
  geo.setAttribute('aG', new THREE.BufferAttribute(new Float32Array(G), 3));
  geo.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(S), 3));
  geo.setAttribute('aL', new THREE.BufferAttribute(new Float32Array(L), 3));
  geo.setAttribute('aC', new THREE.BufferAttribute(new Float32Array(C), 3));
  const stars = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: GU, vertexShader: vertex, fragmentShader: fragment,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  stars.frustumCulled = false;
  scene.add(stars);

  // The black hole itself, so explore mode can fly to it.
  marks.push({ label: 'Sagittarius A*', detail: 'The black hole at the centre of the Milky Way: 4 million times the Sun’s mass, 26,000 light-years from Earth.', g: [0, 0, 0], px: 0, ang: 0, cat: 'centre' });

  // Same transform as place() in the shader, for the hover labels and the "you are here" tag.
  const v = new THREE.Vector3();
  const worldOf = (m, out = new THREE.Vector3()) => {
    const r = m.g[0], th = m.g[1] + GU.uPhase.value + GU.uAnim.value * omega(r);
    let x = r * Math.cos(th), y = r * Math.sin(th), z = m.g[2];
    const ci = Math.cos(GU.uInc.value), si = Math.sin(GU.uInc.value);
    [y, z] = [y * ci - z * si, y * si + z * ci];
    const cp = Math.cos(GU.uPA.value), sp = Math.sin(GU.uPA.value);
    [x, y] = [x * cp - y * sp, x * sp + y * cp];
    const hx = GU.uHead.value.x, hy = GU.uHead.value.y;
    [y, z] = [Math.cos(hy) * y - Math.sin(hy) * z, Math.sin(hy) * y + Math.cos(hy) * z];
    [x, z] = [Math.cos(hx) * x + Math.sin(hx) * z, -Math.sin(hx) * x + Math.cos(hx) * z];
    return out.set(x, y, z);
  };
  const screenOf = (m, out) => {
    const r = m.g[0], th = m.g[1] + GU.uPhase.value + GU.uAnim.value * omega(r);
    let x = r * Math.cos(th), y = r * Math.sin(th), z = m.g[2];
    const ci = Math.cos(GU.uInc.value), si = Math.sin(GU.uInc.value);
    [y, z] = [y * ci - z * si, y * si + z * ci];
    const cp = Math.cos(GU.uPA.value), sp = Math.sin(GU.uPA.value);
    [x, y] = [x * cp - y * sp, x * sp + y * cp];
    const hx = GU.uHead.value.x, hy = GU.uHead.value.y;
    [y, z] = [Math.cos(hy) * y - Math.sin(hy) * z, Math.sin(hy) * y + Math.cos(hy) * z];
    [x, z] = [Math.cos(hx) * x + Math.sin(hx) * z, -Math.sin(hx) * x + Math.cos(hx) * z];
    v.set(x, y, z).project(camera);
    let sx = ((v.x + GU.uHole.value.x + 1) / 2) * innerWidth, sy = ((1 - v.y - GU.uHole.value.y) / 2) * innerHeight;
    if (m.px) {
      const a = m.ang + GU.uAnim.value * (m.w || 0);
      sx += Math.cos(a) * m.px * GU.uPx.value * GU.uSys.value / devicePixelRatio;
      sy -= Math.sin(a) * m.flat * m.px * GU.uPx.value * GU.uSys.value / devicePixelRatio;
    }
    out[0] = sx; out[1] = sy;
    return v.z < 1;
  };

  const ptr = new THREE.Vector2(), xy = [0, 0];
  const sunMark = marks.find((m) => m.sun);
  return {
    scene, camera,
    get on() { return Math.max(GU.uOn.value, GU.uSky.value); },
    get disk() { return GU.uOn.value; },
    sky: 0.55,
    // k, kp: easing factors this frame (fade, pointer). hole: the mark's centre in screen coordinates.
    // view: null for the intro (camera fixed, centred on the mark), or explore mode's camera { tx, ty, tz, dist, tilt, spin }.
    update(k, kp, ndc, hasPointer, aspect, visible, holeX, holeY, narrow, markR, view, fadeX, fadeY) {
      GU.uMarkR.value = markR; GU.uGain.value = narrow ? 0.62 : 1;
      const dist = view ? view.dist : this.homeDist(narrow);
      GU.uPhase.value = (narrow ? PHONE_PHASE : 0) + (view ? view.spin : 0); // on a phone the galaxy starts turned so the Sun is on screen
      GU.uInc.value = BASE_INC + (view ? view.tilt : 0);
      GU.uSys.value = view ? Math.min(4, Math.max(1, this.homeDist(narrow) / view.dist)) : 1;
      if (camera.aspect !== aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); }
      if (view) { camera.position.set(view.tx, view.ty, view.tz + dist); camera.lookAt(view.tx, view.ty, view.tz); holeX = 0; holeY = 0; }
      else { camera.position.set(0, 0, dist); camera.lookAt(0, 0, 0); }
      GU.uFade.value.set(fadeX ?? holeX, fadeY ?? holeY);
      GU.uAspect.value = aspect; GU.uDist.value = this.homeDist(narrow);
      GU.uZoom.value = Math.max(1, this.homeDist(narrow) / dist);
      GU.uRes.value.set(innerWidth * devicePixelRatio, innerHeight * devicePixelRatio);
      GU.uOn.value += ((visible ? 1 : 0) - GU.uOn.value) * k;
      GU.uSky.value += ((visible ? 0 : this.sky) - GU.uSky.value) * k;
      GU.uHole.value.set(holeX, holeY);
      GU.uPtrOn.value += ((hasPointer ? 1 : 0) - GU.uPtrOn.value) * kp;
      if (hasPointer) ptr.copy(ndc);
      GU.uPtr.value.lerp(ptr, kp);
      // The galaxy turns toward the pointer with the black hole (uHead, shared with main.js).
    },
    pixelRatio(px) { GU.uPx.value = px; },
    homeDist: (narrow) => (narrow ? 11 : 5.6),
    marks, worldOf,
    screenPos(m) { return screenOf(m, xy) ? [xy[0], xy[1]] : null; },
    // Where the Sun is on screen (CSS px), for the "you are here" tag.
    sunAt() { return screenOf(sunMark, xy) ? xy : null; },
    // The landmark nearest the pointer (within lim px), or null.
    pick(px, py, lim) {
      let best = null, bd = lim * lim;
      for (const m of marks) {
        if (!screenOf(m, xy)) continue;
        const d = (xy[0] - px) ** 2 + (xy[1] - py) ** 2;
        if (d < bd) { bd = d; best = m; }
      }
      return best;
    },
  };
}
