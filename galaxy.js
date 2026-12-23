// The Milky Way behind the intro, made only of dots: about 150,000 stars in a tilted spiral galaxy whose centre
// is the black hole mark, as Sagittarius A* is the centre of ours. The disk turns (inner stars faster), a dust
// lane darkens the near side of the midplane, and the galaxy turns gently toward the pointer with the black hole.
// Landmarks can be pointed at: the Sun with all eight planets ("you are here"), nearby stars such as Betelgeuse,
// nebulae, clusters and supernova remnants across the disk, and the neighbouring galaxies in their real directions.
// Scale: 1 unit = 13,000 light-years; the Sun is 2 units (26,000 ly) from the centre.

const NDISK = 112000, NSPUR = 6000, NBULGE = 24000, NFIELD = 6000;
const BASE_INC = -1.3;            // ~74°, seen from above its plane like the black hole's disk, which shares this tilt
const BASE_PA = Math.atan(0.5);   // the band climbs from lower left to upper right
const LY = 1 / 13000;
const HOME_SYS = [1.8, 1.7];      // how large the solar system is drawn on the front page: wide screens, phones
const SUN_R = 2.0, SUN_TH = -0.2;  // placeSun() turns the whole disk so that it starts near the middle of the screen
// Inner stars turn much faster than outer ones, so the core visibly swirls while the Sun drifts slowly.
const omega = (r) => 0.003 + 0.045 / Math.pow(1 + 3 * r, 1.3); // rad per unit of shape time (uAnim)

// Kinds: 0 disk, 1 bulge, 2 far sky, 3 landmark (galaxy scale), 4 near the Sun (drawn at a fixed size on screen),
// 5 neighbouring galaxies (they turn with the Sun, so they keep their true directions from it)
const vertex = /* glsl */ `
  uniform float uAnim, uOn, uPx, uAspect, uInc, uPA, uPtrOn, uPtrLit, uDist, uPhase, uMarkR, uGain, uSys, uZoom, uSky, uSkip;
  uniform vec2 uHole, uPtr, uRes, uHead, uFade;
  uniform vec3 uSun; uniform float uWSun;
  uniform mat3 uView;      // explore mode: how far the visitor has turned the galaxy, any way round
  mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
  mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
  attribute vec3 aG;     // radius, starting angle, height (far sky: x, y, z)
  attribute vec3 aS;     // kind, brightness, dustiness (kind 4: how flat the orbit is drawn)
  attribute vec3 aL;     // kind 4: offset radius in px, starting angle, angular speed
  attribute vec3 aC;
  varying vec3 vC; varying float vSpike, vRing;
  float wr(float r) { return 0.003 + 0.045 / pow(1.0 + 3.0 * r, 1.3); }
  vec3 place(vec3 g, float w) {
    float r = g.x, th = g.y + uPhase + uAnim * w;
    vec3 p = vec3(r * cos(th), r * sin(th), g.z);
    float ci = cos(uInc), si = sin(uInc);
    p = vec3(p.x, p.y * ci - p.z * si, p.y * si + p.z * ci);
    float cp = cos(uPA), sp = sin(uPA);
    p = vec3(p.x * cp - p.y * sp, p.x * sp + p.y * cp, p.z);
    return uView * (rotY(uHead.x) * (rotX(uHead.y) * p));  // turns exactly as the black hole does, so its disk stays in the plane
  }
  void main() {
    float kind = aS.x;
    vec3 p; float lane = 0.0;
    if (kind < 1.5 || kind > 2.5) {
      // kind 4 sits at the Sun (aG holds its ring offsets instead); kind 5 turns with the Sun
      p = kind > 4.5 ? place(aG, uWSun) : kind > 3.5 ? place(uSun, wr(uSun.x)) : place(aG, wr(aG.x));
      // Dust lane: stars near the midplane on the half nearer to us are dimmed (as in an edge-on galaxy).
      if (kind < 1.5) lane = exp(-pow(aG.z / 0.05, 2.0)) * smoothstep(0.0, 0.25, p.z) * smoothstep(0.3, 0.8, aG.x) * aS.z;
    } else {
      p = aG;
      p.xy -= uPtr * uPtrOn * 0.1;   // the far sky drifts a little against the pointer
    }
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_Position.xy += uHole * gl_Position.w;   // centred on the black hole mark
    if (kind > 3.5 && kind < 4.5) {
      // Planets and nearby stars sit at fixed pixel offsets around the Sun; planets go round (Kepler speeds).
      float a = aL.y + uAnim * aL.z;
      // the planets' orbits lie in one tipped plane that turns with the galaxy; the nearby stars stay spread out
      vec2 off = (aS.z > 0.9 ? vec2(cos(a), sin(a)) : (uView * vec3(cos(a), sin(a) * aS.z, -sin(a) * sqrt(1.0 - aS.z * aS.z))).xy) * aL.x;
      // a ring around a planet (Saturn's): aG = (angle on the ring, ring radius in px), tilted a little
      if (aG.y > 0.0) { vec2 ro = vec2(cos(aG.x), sin(aG.x) * 0.36) * aG.y; off += vec2(ro.x * 0.96 - ro.y * 0.28, ro.x * 0.28 + ro.y * 0.96); }
      off *= uPx * uSys;  // uSys: the diagram grows as you fly in
      gl_Position.xy += off / uRes * 2.0 * gl_Position.w;
    }

    float b = aS.y * (1.0 - 0.88 * lane) * uGain * (1.0 + 0.16 * log2(uZoom));  // flying in (explore mode) brightens the stars around you
    if (kind > 2.5 && kind < 4.5) b /= uGain;   // the solar system and the landmarks stay as clear on a phone
    if (kind > 0.5 && kind < 1.5) b *= mix(1.0, 0.3, clamp(log2(uZoom) / 2.5, 0.0, 1.0)); // but the dense bulge must not burn out
    // stars right behind the black hole fade a little, so the mark stays readable (a soft fade, not a hole)
    vec2 h = (gl_Position.xy / gl_Position.w - uFade) * vec2(uAspect, 1.0);
    if (kind < 1.5) b *= mix(0.35, 1.0, smoothstep(0.25 * uMarkR, 1.1 * uMarkR, length(h)));
    vec2 d = (gl_Position.xy / gl_Position.w - uPtr) * vec2(uAspect, 1.0);
    b *= 1.0 + 1.8 * uPtrLit * exp(-dot(d, d) / 0.03);   // the pointer is a light: stars near it brighten
    if (kind > 1.5 && kind < 2.5) b *= 0.8 + 0.2 * sin(uAnim * (0.7 + aS.z * 2.0) + aS.z * 91.0);
    if (kind > 3.5 && kind < 4.5 && aS.y < 0.5) b *= mix(0.5, 1.0, clamp((uSys - 1.0) / 1.5, 0.0, 1.0)); // orbits and belts: faint until you fly in
    float persp = clamp(uDist / max(-mv.z, 0.15), 0.6, 1.6 + 0.35 * log2(uZoom));
    if (kind > 0.5 && kind < 1.5) persp = min(persp, 1.6); // bulge stars stay fine-grained up close
    if (kind > 4.5) { persp = max(persp, 1.0); b *= 1.9; } // neighbouring galaxies: seen from far off, so keep their dots visible
    if (kind < 1.5) { float grow = persp / clamp(uDist / max(-mv.z, 0.15), 0.6, 1.6); b /= pow(grow, 0.85); } // bigger up close, but not brighter in sum: dense regions never burn out
    if (kind < 0.5) b *= mix(1.0, 0.55, clamp(log2(uZoom) / 3.0, 0.0, 1.0) * exp(-aG.x * aG.x / 0.8));
    gl_PointSize = kind > 2.5 && kind < 3.5 ? uPx * aL.x * persp : uPx * (1.5 + 2.6 * aS.y * aS.y + (kind > 4.5 ? 0.9 : 0.0)) * persp;
    if (kind > 3.5 && kind < 4.5) {
      // nearby stars as before; planets sized by aS.y (Jupiter largest); orbit dots, belt and rings small
      float s4 = aS.z > 0.9 ? (aS.y > 0.5 ? 5.0 : 3.0) : (aS.y > 0.5 ? 2.0 + 4.0 * aS.y : (aS.y < 0.25 ? 2.2 : 3.0));
      gl_PointSize = uPx * s4 * (1.0 + 0.25 * (uSys - 1.0));
    }
    if (uSkip > 0.0 && kind < 0.5) b *= smoothstep(uSkip, uSkip + 9000.0, float(gl_VertexID)) * (1.0 + 0.3 * uSkip / 112000.0);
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

// Landmarks at galaxy scale, placed from the Sun by galactic longitude l (0° = toward the centre), distance in the
// plane, and height (galactic north is -z here, so z = -distance × sin(latitude)).
const FAR = [
  ['Eta Carinae', 'A star system ~100 times the Sun’s mass, 7,500 light-years away in the Carina arm', 287.6, 7500, 0],
  ['Crab Nebula', 'Remains of a star seen exploding in 1054, 6,500 light-years away', 184.6, 6500, 0],
  ['Eagle Nebula', 'Home of the Pillars of Creation, 7,000 light-years away', 17, 7000, 0],
  ['Cygnus X-1', 'The first black hole ever identified, 7,200 light-years away', 71.3, 7200, 0],
  ['Omega Centauri', 'The largest globular cluster, about 10 million stars, 17,000 light-years away', 309.1, 16400, -4400],
  ['Lagoon Nebula', 'A glowing cloud where stars are forming, 4,100 light-years away toward the centre', 6.0, 4100, 0],
  ['Ring Nebula', 'The shell a dying Sun-like star puffed off, 2,300 light-years away', 63.2, 2300, 0],
  ['Cassiopeia A', 'The youngest known supernova remnant in our galaxy, 11,000 light-years away', 111.7, 11000, 0],
  ['Westerlund 1', 'The most massive young star cluster known in the Milky Way, 12,000 light-years away', 339.5, 12000, 0],
  ['Double Cluster', 'Two star clusters side by side in Perseus, 7,500 light-years away', 135, 7500, 0],
  ['Deneb', 'One of the most luminous stars known, ~2,600 light-years away in Cygnus', 84.3, 2600, 0],
  ['M13', 'The Great Globular Cluster in Hercules, 22,000 light-years away, high above the disk', 59, 16800, -14500],
  ['47 Tucanae', 'A dense globular cluster of millions of old stars, 14,700 light-years away', 305.9, 10400, 10400],
  ['Rosette Nebula', 'A rose-shaped cloud of glowing gas around a young star cluster, 5,200 light-years away', 206.3, 5200, 0],
  ['Tycho’s Supernova', 'Remains of a star seen exploding in 1572, recorded by Tycho Brahe, ~8,000 light-years away', 120.1, 8000, 0],
  ['Kepler’s Supernova', 'The last supernova seen in our galaxy with the naked eye (1604), ~17,000 light-years away', 4.5, 16500, -2000],
  ['Cat’s Eye Nebula', 'Intricate shells of gas shed by a dying star, ~3,300 light-years away', 96.5, 2860, -1650],
  ['NGC 3603', 'One of the densest clusters of massive young stars in the galaxy, ~20,000 light-years away', 291.6, 20000, 0],
  ['SS 433', 'A collapsed star firing twin jets at a quarter of the speed of light, ~18,000 light-years away', 39.7, 18000, 0],
  ['M22', 'One of the nearest globular clusters, ~10,600 light-years away', 9.9, 10500, 1400],
  ['Butterfly Nebula', 'A dying star’s wings of gas; its central star is one of the hottest known, ~3,400 light-years away', 349.5, 3400, 0],
  ['V838 Monocerotis', 'A star that flared to 600,000 times the Sun’s brightness in 2002, ~19,000 light-years away', 217.8, 19000, 0],
];
// Near the Sun: [label, detail, px from the Sun, angle, colour, bright]. Spread out on screen so each can be pointed at;
// neighbours in the sky (Orion, Taurus) are kept together.
const NEAR = [
  ['Arcturus', 'An orange giant 37 light-years away, the brightest star in the northern sky', 46, 0.1, [0.98, 0.78, 0.52], 1],
  ['Sirius', 'The brightest star in our night sky, 8.6 light-years away', 38, 0.5, [0.96, 0.97, 1.0], 1],
  ['Antares', 'Red supergiant at the heart of Scorpius, ~550 light-years away', 58, 0.85, [0.98, 0.6, 0.42], 1],
  ['Helix Nebula', 'The glowing shell of a dying star, one of the nearest of its kind, ~650 light-years away', 46, 1.2, [0.55, 0.8, 0.78], 0],
  ['Alpha Centauri', 'The nearest star system to the Sun, 4.4 light-years away', 37, 1.55, [0.98, 0.9, 0.72], 0],
  ['Vela Pulsar', 'A neutron star spinning 11 times a second, left by a supernova ~11,000 years ago, ~950 light-years away', 60, 1.75, [0.78, 0.86, 1.0], 0],
  ['Aldebaran', 'The orange eye of Taurus, a giant star 65 light-years away', 46, 1.95, [0.98, 0.72, 0.5], 1],
  ['Pleiades', 'The Seven Sisters: a young star cluster ~440 light-years away', 60, 2.25, [0.78, 0.88, 0.96], 0],
  ['Betelgeuse', 'Red supergiant in Orion, ~550 light-years from Earth. In place of the Sun, it would reach past Jupiter.', 44, 2.6, [0.98, 0.66, 0.46], 1],
  ['Orion Nebula', 'A nursery of new stars, ~1,340 light-years away', 60, 2.95, [0.62, 0.78, 0.74], 0],
  ['Rigel', 'Blue supergiant in Orion, ~860 light-years away', 48, 3.3, [0.78, 0.9, 0.98], 1],
  ['Horsehead Nebula', 'A dark cloud of dust shaped like a horse’s head, ~1,400 light-years away in Orion', 64, 3.6, [0.74, 0.64, 0.62], 0],
  ['Canopus', 'The second-brightest star in the night sky, ~310 light-years away', 50, 3.95, [0.98, 0.96, 0.88], 1],
  ['Vega', 'A bright blue-white star 25 light-years away; it was the North Star 12,000 years ago', 40, 4.35, [0.86, 0.93, 1.0], 1],
  ['TRAPPIST-1', 'A small red star 40 light-years away with seven Earth-sized planets', 60, 4.75, [0.95, 0.52, 0.42], 0],
  ['Polaris', 'The North Star, ~430 light-years away', 46, 5.25, [0.96, 0.93, 0.82], 0],
  ['Altair', 'A fast-spinning star 17 light-years away: it turns once every 9 hours', 40, 5.85, [0.92, 0.95, 1.0], 1],
];
// The solar system as a diagram around the Sun: [name, orbit px, colour, detail, size (and brightness), orbital period in years].
// Distances are squeezed to fit; the speeds keep their true ratios (Kepler's third law).
const PLANETS = [
  ['Mercury', 4.6, [0.8, 0.78, 0.72], 'The smallest planet and the closest to the Sun: a year there lasts 88 days', 0.62, 0.241],
  ['Venus', 6.8, [0.95, 0.88, 0.7], 'The hottest planet, under thick clouds of carbon dioxide and sulfuric acid', 0.8, 0.615],
  ['Earth', 9, [0.55, 0.8, 0.85], 'You are here: the third planet, 150 million km (1 AU) from the Sun', 0.8, 1],
  ['Mars', 11.6, [0.95, 0.62, 0.45], 'The red planet, home of Olympus Mons, the tallest volcano in the solar system', 0.7, 1.881],
  ['Jupiter', 17, [0.93, 0.82, 0.66], 'The largest planet: more than twice the mass of all the others combined', 1.0, 11.86],
  ['Saturn', 21.5, [0.95, 0.88, 0.66], 'Its rings are mostly water ice: about 280,000 km across, yet in most places less than a kilometre thick', 0.95, 29.46],
  ['Uranus', 25.8, [0.62, 0.86, 0.88], 'An ice giant tipped on its side: it rolls around the Sun', 0.78, 84.0],
  ['Neptune', 30, [0.45, 0.62, 0.95], 'The farthest planet, 30 times Earth’s distance from the Sun, with the fastest winds measured in the solar system', 0.78, 164.8],
];
// The neighbouring galaxies, in their true directions from the Sun: [label, detail, l°, b°, distance shown (ly), radius (ly), style, dots].
// The Magellanic Clouds and the Sagittarius Dwarf are at their true distances; Andromeda and Triangulum are 2.5 to 2.7 million
// light-years away, far past the edge of this view, so they are drawn about five times closer (and smaller to match).
const GALAXIES = [
  ['Large Magellanic Cloud', 'A satellite galaxy of the Milky Way, 163,000 light-years away, seen by the naked eye from the Southern Hemisphere. Supernova 1987A went off here.', 280.47, -32.89, 163000, 16000, 'lmc', 5200],
  ['Small Magellanic Cloud', 'A smaller satellite galaxy, 200,000 light-years away, joined to the Large Cloud by a bridge of gas', 302.8, -44.3, 200000, 9500, 'smc', 2600],
  ['Sagittarius Dwarf Galaxy', 'A small galaxy on the far side of the Milky Way, 65,000 light-years away, being torn apart by our galaxy’s gravity', 5.6, -14.2, 65000, 10000, 'sgr', 1100],
  ['Andromeda Galaxy', 'The nearest large spiral galaxy, 2.5 million light-years away (drawn much closer here). It is heading toward us at about 110 km/s.', 121.17, -21.57, 520000, 22000, 'm31', 9000],
  ['Triangulum Galaxy', 'The third-largest galaxy in our Local Group, 2.7 million light-years away (drawn much closer here): one of the farthest things the naked eye can see', 133.61, -31.33, 560000, 6500, 'm33', 3600],
];

export const galaxyShaders = () => ({ vertexShader: vertex, fragmentShader: fragment }); // so main.js can prepare them early

export function makeGalaxy(THREE, dpr, U) {
  let viewH = innerHeight;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const GU = {
    uAnim: U.uAnim, uHead: U.uHead, uOn: { value: 0 }, uSkip: { value: 0 }, uPx: { value: dpr }, uAspect: { value: 1 }, uDist: { value: 9 },
    uInc: { value: BASE_INC }, uPA: { value: BASE_PA }, uPtrOn: { value: 0 }, uPtrLit: { value: 0 }, uPhase: { value: 0 }, uMarkR: { value: 0.3 }, uGain: { value: 1 }, uSys: { value: 1 }, uZoom: { value: 1 }, uSky: { value: 0 }, uFade: { value: new THREE.Vector2() },
    uHole: { value: new THREE.Vector2() }, uPtr: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2(1, 1) },
    uView: U.uView, uSun: { value: new THREE.Vector3(SUN_R, SUN_TH, 0) }, uWSun: { value: omega(SUN_R) },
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
  // Planets: an orbit of faint dots, and the planet itself going round at its true relative speed (Earth: one lap
  // per 0.9 rad of shape time per year of period). Kind 4 dots all sit at the Sun; aG carries only ring offsets.
  const AT_SUN = [0, 0, 0];
  for (const [name, R, col, detail, size, years] of PLANETS) {
    const w = 0.9 / years, a0 = rnd() * Math.PI * 2, n = Math.round(R * 3.4);
    for (let k = 0; k < n; k++) put(AT_SUN, [4, 0.3, 0.45], [R, (k / n) * Math.PI * 2, 0], moss);
    put(AT_SUN, [4, size, 0.45], [R, a0, w], col);
    if (name === 'Saturn') for (let k = 0; k < 90; k++) put([rnd() * Math.PI * 2, 2.2 + 1.1 * Math.sqrt(rnd()), 0], [4, 0.2, 0.45], [R, a0, w], mix(cream, col, 0.5));
    marks.push({ label: name, detail, g: [SUN_R, SUN_TH, 0], px: R, ang: a0, w, flat: 0.45, cat: 'planet' });
  }
  // The asteroid belt between Mars and Jupiter: each rock at its own Kepler speed (2.2 to 3.3 AU: 3.3 to 6 years).
  for (let k = 0; k < 170; k++) {
    const u = rnd(), au = 2.2 + 1.1 * u;
    put(AT_SUN, [4, 0.16 + 0.08 * rnd(), 0.45], [13.4 + 2.4 * u + gauss() * 0.25, rnd() * Math.PI * 2, 0.9 / Math.pow(au, 1.5)], mix(moss, cream, rnd() * 0.5));
  }
  marks.push({ label: 'Asteroid belt', detail: 'Millions of rocky bodies between Mars and Jupiter, left over from when the planets formed', g: [SUN_R, SUN_TH, 0], px: 14.6, ang: 0.6, w: 0.9 / Math.pow(2.7, 1.5), flat: 0.45, cat: 'planet' });
  for (const [label, detail, R, ang, col, bright] of NEAR) {
    put(AT_SUN, [4, bright ? 0.95 : 0.7, 1], [R, ang, 0], col);
    marks.push({ label, detail: detail + ' (spaced out here so you can point at it)', g: [SUN_R, SUN_TH, 0], px: R, ang, w: 0, flat: 1, cat: 'near' });
  }

  // The neighbouring galaxies. Each is a cloud of dots shaped like the real one, placed in its true direction from the
  // Sun and turning with the Sun (kind 5), so that direction stays true as the disk turns.
  const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const vnorm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const SKY = { lmc: [35, 20], smc: [60, 45], sgr: [80, 100], m31: [77, 38], m33: [54, 22] }; // [inclination, position angle] in degrees
  const putGal = (q, b, c) => put([Math.hypot(q[0], q[1]), Math.atan2(q[1], q[0]), q[2]], [5, Math.min(1, b), 0], [0, 0, 0], c);
  for (const [label, detail, l, bLat, dShown, rLy, style, n] of GALAXIES) {
    const a = (l * Math.PI) / 180, bb = (bLat * Math.PI) / 180;
    const inPlane = [Math.cos(a) * toC[0] + Math.sin(a) * along[0], Math.cos(a) * toC[1] + Math.sin(a) * along[1]];
    const u = [Math.cos(bb) * inPlane[0], Math.cos(bb) * inPlane[1], -Math.sin(bb)]; // line of sight from the Sun
    const d = dShown * LY, R = rLy * LY;
    const P = [sun[0] + d * u[0], sun[1] + d * u[1], d * u[2]];
    // sky axes at the galaxy (e1: toward galactic north), then the disk: major axis in the sky, tipped by the inclination
    const e1 = vnorm(vsub([0, 0, -1], u.map((x) => x * vdot([0, 0, -1], u)))), e2 = vcross(u, e1);
    const [inc, pa] = SKY[style], ir = (inc * Math.PI) / 180, pr = (pa * Math.PI) / 180;
    const M = [0, 1, 2].map((i) => Math.cos(pr) * e1[i] + Math.sin(pr) * e2[i]);
    const sk = vcross(u, M);
    const K = [0, 1, 2].map((i) => Math.cos(ir) * sk[i] + Math.sin(ir) * u[i]);
    const Nn = vcross(M, K);
    const at = (x, y, h) => [P[0] + R * (x * M[0] + y * K[0] + h * Nn[0]), P[1] + R * (x * M[1] + y * K[1] + h * Nn[1]), P[2] + R * (x * M[2] + y * K[2] + h * Nn[2])];
    for (let i = 0; i < n; i++) {
      const v = rnd();
      if (style === 'm31' || style === 'm33') {
        const tight = style === 'm31';
        if (v < (tight ? 0.24 : 0.12)) { // bulge
          const r = Math.abs(gauss()) * (tight ? 0.1 : 0.07), t = rnd() * Math.PI * 2;
          putGal(at(r * Math.cos(t), r * Math.sin(t), gauss() * 0.05), 0.35 + 0.4 * rnd(), mix(cream, white, rnd() * 0.6));
        } else if (v < 0.72) { // two arms
          const r = 0.12 + Math.pow(rnd(), 0.8) * 0.9, arm = rnd() < 0.5 ? 0 : Math.PI;
          const t = arm + Math.log(r / 0.12) / Math.tan(((tight ? 11 : 24) * Math.PI) / 180) + gauss() * (tight ? 0.16 : 0.32);
          putGal(at(r * Math.cos(t), r * Math.sin(t), gauss() * 0.02), (0.18 + 0.3 * Math.pow(rnd(), 2)) * (1.2 - r * 0.6), mix(moss, sage, rnd() * (tight ? 0.4 : 0.8)));
        } else { // smooth disk
          const r = 0.08 - Math.log(1 - rnd() * 0.95) * 0.3, t = rnd() * Math.PI * 2;
          if (r > 1.05) { i--; continue; }
          putGal(at(r * Math.cos(t), r * Math.sin(t), gauss() * 0.025), 0.1 + 0.16 * rnd(), mix(moss, cream, rnd() * 0.5));
        }
      } else if (style === 'lmc') {
        if (v < 0.3) putGal(at(gauss() * 0.4, gauss() * 0.1, gauss() * 0.05), 0.32 + 0.36 * rnd(), mix(cream, moss, rnd() * 0.5)); // the bar
        else if (v < 0.38) putGal(at(0.42 + gauss() * 0.06, 0.32 + gauss() * 0.06, gauss() * 0.04), 0.3 + 0.4 * rnd(), mix(sage, [0.86, 0.72, 0.7], rnd() * 0.5)); // Tarantula Nebula
        else { const r = Math.abs(gauss()) * 0.5, t = rnd() * Math.PI * 2; putGal(at(r * Math.cos(t) + 0.08, r * Math.sin(t) * 0.85, gauss() * 0.06), 0.1 + 0.2 * rnd(), mix(moss, sage, rnd() * 0.6)); }
      } else if (style === 'smc') {
        const lump = rnd() < 0.3 ? [gauss() * 0.3, gauss() * 0.15] : [0, 0];
        putGal(at(gauss() * 0.5 + lump[0], gauss() * 0.24 + lump[1], gauss() * 0.15), 0.12 + 0.24 * rnd(), mix(moss, cream, rnd() * 0.5));
      } else { // the Sagittarius Dwarf: a stretched cloud
        putGal(at(gauss() * 0.6, gauss() * 0.16, gauss() * 0.14), 0.1 + 0.18 * rnd(), mix(cream, moss, rnd() * 0.6));
      }
    }
    if (style === 'sgr') {
      // its stream: stars pulled out along its orbit, which loops over the galaxy's poles
      const c1 = vnorm([P[0], P[1], 0]), c2 = [0, 0, 1], rad = Math.hypot(P[0], P[1], P[2]), psi0 = Math.atan2(P[2], Math.hypot(P[0], P[1]));
      for (let k = 0; k < 1100; k++) {
        const ds = gauss() * 1.4, psi = psi0 + ds, rr = rad * (1 + gauss() * 0.05);
        const q = [0, 1, 2].map((i) => rr * (Math.cos(psi) * c1[i] + Math.sin(psi) * c2[i]) + gauss() * 0.08);
        putGal(q, (0.05 + 0.08 * rnd()) * Math.exp(-ds * ds / 6), mix(moss, cream, rnd() * 0.5));
      }
    }
    marks.push({ label, detail, g: [Math.hypot(P[0], P[1]), Math.atan2(P[1], P[0]), P[2]], px: 0, ang: 0, cat: 'galaxy', rigid: true, size: R });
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
  // Past the intro only the far sky is lit; the far-sky stars are one block of the buffer, so draw just those.
  const FIELD0 = NDISK + NSPUR + NBULGE;
  let skyOnly = false, skipped = 0;

  // The black hole itself, so explore mode can fly to it.
  marks.push({ label: 'Sagittarius A*', detail: 'The black hole at the centre of the Milky Way: 4 million times the Sun’s mass, 26,000 light-years from Earth.', g: [0, 0, 0], px: 0, ang: 0, cat: 'centre' });

  // Same transform as place() in the shader, for the hover labels and the "you are here" tag.
  const v = new THREE.Vector3();
  const worldOf = (m, out = new THREE.Vector3()) => {
    const r = m.g[0], th = m.g[1] + GU.uPhase.value + GU.uAnim.value * (m.rigid ? omega(SUN_R) : omega(r));
    let x = r * Math.cos(th), y = r * Math.sin(th), z = m.g[2], t;
    const ci = Math.cos(GU.uInc.value), si = Math.sin(GU.uInc.value);
    t = y * ci - z * si; z = y * si + z * ci; y = t;
    const cp = Math.cos(GU.uPA.value), sp = Math.sin(GU.uPA.value);
    t = x * cp - y * sp; y = x * sp + y * cp; x = t;
    const hx = GU.uHead.value.x, hy = GU.uHead.value.y, chy = Math.cos(hy), shy = Math.sin(hy), chx = Math.cos(hx), shx = Math.sin(hx);
    t = chy * y - shy * z; z = shy * y + chy * z; y = t;
    t = chx * x + shx * z; z = -shx * x + chx * z; x = t;
    return out.set(x, y, z).applyMatrix3(GU.uView.value);
  };
  // Planets and nearby stars sit at a pixel offset from the Sun (CSS px, y down)
  const off = [0, 0];
  const pxOffset = (m) => {
    const a = m.ang + GU.uAnim.value * (m.w || 0), k = (m.px * GU.uPx.value * GU.uSys.value) / devicePixelRatio;
    const c = Math.cos(a), s = Math.sin(a);
    if (m.flat > 0.9) { off[0] = c * k; off[1] = -s * k; return off; }
    const V = GU.uView.value.elements, y = s * m.flat, z = -s * Math.sqrt(1 - m.flat * m.flat); // as in the shader
    off[0] = (V[0] * c + V[3] * y + V[6] * z) * k; off[1] = -(V[1] * c + V[4] * y + V[7] * z) * k;
    return off;
  };
  const screenOf = (m, out) => {
    worldOf(m, v).project(camera);
    let sx = ((v.x + GU.uHole.value.x + 1) / 2) * innerWidth, sy = ((1 - v.y - GU.uHole.value.y) / 2) * viewH;
    if (m.px) { pxOffset(m); sx += off[0]; sy += off[1]; }
    out[0] = sx; out[1] = sy;
    return v.z < 1;
  };

  const ptr = new THREE.Vector2(), xy = [0, 0];
  const sunMark = marks.find((m) => m.sun);
  // The turn of the whole disk. Any screen shape shows the Sun near the middle: try every turn, and keep the one
  // that puts the Sun closest to the centre of the screen, clear of the black hole and of the text.
  let phase0 = 0, sunWant = null;
  function placeSun(narrow, aspect, holeX, holeY, markPx, boxes, dist) {
    const W = innerWidth, H = viewH, f = 1 / Math.tan((15 * Math.PI) / 180);
    const ci = Math.cos(BASE_INC), si = Math.sin(BASE_INC), cp = Math.cos(BASE_PA), sp = Math.sin(BASE_PA);
    const mx = ((holeX + 1) / 2) * W, my = ((1 - holeY) / 2) * H, pad = 32 * HOME_SYS[narrow ? 1 : 0];
    markPx = Math.max(markPx, ((narrow ? 0.52 : 0.7) * H * f) / (2 * dist)); // clear of the bright middle, not only of the hole
    let best = 0, bs = Infinity;
    for (let i = 0; i < 180; i++) {
      const ph = (i / 180) * Math.PI * 2, th = SUN_TH + ph + GU.uAnim.value * omega(SUN_R);
      const x = SUN_R * Math.cos(th), y0 = SUN_R * Math.sin(th), y = y0 * ci, z = y0 * si;
      const X = x * cp - y * sp, Y = x * sp + y * cp, w = dist - z;
      const sx = (((X * f) / (w * aspect) + holeX + 1) / 2) * W, sy = ((1 - (Y * f) / w - holeY) / 2) * H;
      let s = Math.hypot(sx - W / 2, sy - H / 2) / Math.min(W, H);
      const dm = Math.hypot(sx - mx, sy - my) - markPx - 0.45 * pad;
      if (dm < 0) s -= (1.8 * dm) / markPx;
      if (sx > W - 112) s += 1.5; // the "you are here" tag needs room beside it
      if (z < 0) s += 0.35; // the near side of the disk: nothing in front of it
      if (sx < 30 || sx > W - 30 || sy < 60 + pad || sy > H - pad) s += 3;
      for (const b of boxes) if (b.width && sx > b.left - 0.6 * pad && sx < b.right + 0.6 * pad && sy > b.top - 0.5 * pad && sy < b.bottom + 0.5 * pad) s += 0.8;
      if (s < bs) { bs = s; best = ph; }
    }
    sunWant = best;
  }
  return {
    scene, camera,
    get on() { return Math.max(GU.uOn.value, GU.uSky.value); },
    get disk() { return GU.uOn.value; },
    sky: 0.55,
    // The canvas height in CSS px (taller than innerHeight on phones while the address bar shows).
    viewHeight(h) { viewH = h; },
    // k, kp: easing factors this frame (fade, pointer). visible: 0 to 1. hole: the mark's centre in screen coordinates.
    // view: null for the intro (camera fixed, centred on the mark), or explore mode's camera { tx, ty, tz, dist, tilt, spin }.
    update(k, kp, ndc, hasPointer, lit, aspect, visible, holeX, holeY, narrow, markR, view, fadeX, fadeY) {
      GU.uMarkR.value = markR; GU.uGain.value = this.land ? 0.26 : (narrow ? 0.62 : 1) * Math.min(1, Math.pow(viewH / 720, 1.6)); // short screens squeeze the same stars closer together
      const dist = view ? view.dist : this.homeDist(narrow);
      if (sunWant !== null) {
        const d = Math.atan2(Math.sin(sunWant - phase0), Math.cos(sunWant - phase0));
        phase0 += d * (GU.uOn.value < 0.02 ? 1 : k * 0.6); // out of sight it moves at once; in view it glides
      }
      GU.uPhase.value = phase0 + (view ? view.spin : 0);
      GU.uSys.value = Math.max(HOME_SYS[narrow ? 1 : 0], view ? Math.min(narrow ? 4.5 : 6, this.homeDist(narrow) / view.dist) : 1);
      if (camera.aspect !== aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); }
      if (view) { camera.position.set(view.tx, view.ty, view.tz + dist); camera.lookAt(view.tx, view.ty, view.tz); holeX = view.hx; holeY = view.hy; }
      else { camera.position.set(0, 0, dist); camera.lookAt(0, 0, 0); }
      GU.uFade.value.set(fadeX ?? holeX, fadeY ?? holeY);
      GU.uAspect.value = aspect; GU.uDist.value = this.homeDist(narrow);
      GU.uZoom.value = Math.max(1, this.homeDist(narrow) / dist);
      GU.uRes.value.set(innerWidth * devicePixelRatio, viewH * devicePixelRatio);
      GU.uOn.value += (visible - GU.uOn.value) * k;
      GU.uSky.value += ((1 - visible) * this.sky - GU.uSky.value) * k;
      const only = GU.uOn.value < 2e-4;
      // As the galaxy fades with the scroll, fewer and fewer of its disk stars are drawn (they are stored in random
      // order, so it thins evenly); once it is gone, only the far sky is.
      const f = Math.min(1, Math.max(0, (0.95 - GU.uOn.value) / 0.6)), skip = only || view ? 0 : Math.round(NDISK * 0.85 * f * f * (3 - 2 * f));
      if (only !== skyOnly || skip !== skipped) {
        skyOnly = only; skipped = skip; GU.uSkip.value = skip;
        if (only) geo.setDrawRange(FIELD0, NFIELD); else geo.setDrawRange(skip, Infinity);
      }
      GU.uHole.value.set(holeX, holeY);
      GU.uPtrOn.value += ((hasPointer ? 1 : 0) - GU.uPtrOn.value) * kp;
      GU.uPtrLit.value += ((hasPointer && lit ? 1 : 0) - GU.uPtrLit.value) * kp;
      if (hasPointer) ptr.copy(ndc);
      GU.uPtr.value.lerp(ptr, kp);
      // The galaxy turns toward the pointer with the black hole (uHead, shared with main.js).
    },
    pixelRatio(px) { GU.uPx.value = px; },
    land: false, // a phone on its side: a small picture, so it is drawn closer and dimmer
    homeDist(narrow) { return this.land ? 8.5 : narrow ? 11 : 5.6; },
    marks, worldOf, pxOffset, placeSun,
    // The spin that turns a neighbouring galaxy round to the near side of the Milky Way (a little off to one side),
    // so that flying there shows our galaxy behind it. Returns the value nearest cur.
    spinToFront(m, cur) {
      const want = -Math.PI / 2 + 0.3 - m.g[1] - phase0 - GU.uAnim.value * omega(SUN_R);
      return want + Math.round((cur - want) / (2 * Math.PI)) * 2 * Math.PI;
    },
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
