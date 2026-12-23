// Every shape on the page is generated here, in the browser: no 3D model is downloaded.
// Each builder draws BUILD points, then keeps an even random N of them (so every shape keeps its
// proportions), each with a normal and an info vector
// (ridge, thin, part, 0). Parts: 0 body, 2 accent (catches the glint), 3 bright frame or rim, 4 sage,
// 6.x a dot that orbits at radius (part - 6) * 4 (the shader turns it; see main.js).

// One dot for every line of checker-verified Lean in the 19 accepted proofs.
export const N = 39739;
const BUILD = 66000;

export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dotp = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

function mul3(a, b) {
  const r = new Array(9);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  return r;
}

function rotMat(rx, ry, rz) {
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  const X = [1, 0, 0, 0, cx, -sx, 0, sx, cx];
  const Y = [cy, 0, sy, 0, 1, 0, -sy, 0, cy];
  const Z = [cz, -sz, 0, sz, cz, 0, 0, 0, 1];
  return mul3(Z, mul3(Y, X));
}

class Cloud {
  constructor(n) {
    this.cap = n;
    this.n = 0;
    this.pos = new Float32Array(n * 3);
    this.nrm = new Float32Array(n * 3);
    this.alt = new Float32Array(n * 3); // where each dot goes when the visitor plays with the shape (its trick)
    this.info = new Float32Array(n * 4);
    // Per dot: motion kind, motion parameter, hover group (see main.js).
    // Kinds: 0 still, 1 spins with the shape (param: a part of the atom), 2 electron k = param, 3 airflow (param = travel time), 4 spins + light along param.
    this.mot = new Float32Array(n * 3);
    this.mk = 0; this.mp = 0; this.mg = 0;
    this.groups = [null];
  }
  // A named part that the hover label can point at. Later dots belong to it until the next call.
  group(label, detail, extra) { this.groups.push({ label, detail, extra }); this.mg = this.groups.length - 1; return this.mg; }
  motion(kind, param = 0) { this.mk = kind; this.mp = param; }
  get left() {
    return this.cap - this.n;
  }
  add(x, y, z, nx, ny, nz, ridge = 0, thin = 0, part = 0) {
    if (this.n >= this.cap) return;
    const l = Math.hypot(nx, ny, nz) || 1;
    const i = this.n++;
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.alt[i * 3] = x; this.alt[i * 3 + 1] = y; this.alt[i * 3 + 2] = z;
    this.nrm[i * 3] = nx / l;
    this.nrm[i * 3 + 1] = ny / l;
    this.nrm[i * 3 + 2] = nz / l;
    this.info[i * 4] = clamp(ridge, -1, 1);
    this.info[i * 4 + 1] = clamp(thin, 0, 1);
    this.info[i * 4 + 2] = part;
    this.mot[i * 3] = this.mk; this.mot[i * 3 + 1] = this.mp; this.mot[i * 3 + 2] = this.mg;
  }
  // The dot just added moves by this much in the shape's trick.
  shift(dx, dy, dz) {
    const i = (this.n - 1) * 3;
    this.alt[i] = this.pos[i] + dx; this.alt[i + 1] = this.pos[i + 1] + dy; this.alt[i + 2] = this.pos[i + 2] + dz;
  }
  // Every dot from index `from` on moves by a function of its place.
  shiftFrom(from, f) {
    for (let i = from; i < this.n; i++) { const d = f(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]); for (let c = 0; c < 3; c++) this.alt[i * 3 + c] = this.pos[i * 3 + c] + d[c]; }
  }
  transform(m) {
    this.groups.forEach((g) => { if (g && g.extra) g.extra = g.extra.map((p) => applyM(m, p)); });
    for (const arr of [this.pos, this.nrm, this.alt]) {
      for (let i = 0; i < this.n; i++) {
        const x = arr[i * 3], y = arr[i * 3 + 1], z = arr[i * 3 + 2];
        arr[i * 3] = m[0] * x + m[1] * y + m[2] * z;
        arr[i * 3 + 1] = m[3] * x + m[4] * y + m[5] * z;
        arr[i * 3 + 2] = m[6] * x + m[7] * y + m[8] * z;
      }
    }
  }
  finish(rand) {
    if (this.n !== this.cap) throw new Error(`Shape has ${this.n} of ${this.cap} dots`);
    let { pos, nrm, info, mot, alt } = this;
    // Shuffle, so dot i of one shape flies to a random place in the next one, then keep the first N.
    for (let i = this.cap - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      for (let c = 0; c < 3; c++) {
        let t = pos[i * 3 + c]; pos[i * 3 + c] = pos[j * 3 + c]; pos[j * 3 + c] = t;
        t = nrm[i * 3 + c]; nrm[i * 3 + c] = nrm[j * 3 + c]; nrm[j * 3 + c] = t;
        t = alt[i * 3 + c]; alt[i * 3 + c] = alt[j * 3 + c]; alt[j * 3 + c] = t;
      }
      for (let c = 0; c < 4; c++) {
        const t = info[i * 4 + c]; info[i * 4 + c] = info[j * 4 + c]; info[j * 4 + c] = t;
      }
      for (let c = 0; c < 3; c++) {
        const t = mot[i * 3 + c]; mot[i * 3 + c] = mot[j * 3 + c]; mot[j * 3 + c] = t;
      }
    }
    pos = pos.slice(0, N * 3); nrm = nrm.slice(0, N * 3); info = info.slice(0, N * 4); mot = mot.slice(0, N * 3); alt = alt.slice(0, N * 3);
    // Local density (dots per 0.04 x 0.04 cell, seen from the front, in 66k-dot units so the shader's
    // thresholds hold). The shader dims crowded areas so nothing burns out under additive blending.
    const CELL = 0.04, K = BUILD / N;
    const SPAN = 512, cell = new Int32Array(N), counts = new Uint16Array(SPAN * SPAN); // cells from -10.24 to 10.24
    for (let i = 0; i < N; i++) {
      const cx = Math.floor(pos[i * 3] / CELL) + SPAN / 2, cy = Math.floor(pos[i * 3 + 1] / CELL) + SPAN / 2;
      counts[(cell[i] = clamp(cx, 0, SPAN - 1) * SPAN + clamp(cy, 0, SPAN - 1))]++;
    }
    for (let i = 0; i < N; i++) info[i * 4 + 3] = counts[cell[i]] * K;
    let accentMin = Infinity, accentMax = -Infinity;
    for (let i = 0; i < N; i++) {
      if (info[i * 4 + 2] >= 2) {
        accentMin = Math.min(accentMin, pos[i * 3]);
        accentMax = Math.max(accentMax, pos[i * 3]);
      }
    }
    // Hover: each group keeps up to 36 of its dots as sample points (plus any explicit extra points).
    const groups = this.groups.map((g) => g && { label: g.label, detail: g.detail, kind: 0, param: 0, pts: g.extra ? g.extra.flat() : [] });
    const seen = new Uint16Array(groups.length);
    for (let i = 0; i < N; i++) {
      const g = mot[i * 3 + 2];
      if (!g || !groups[g] || seen[g] >= 36) continue;
      if (!seen[g]) { groups[g].kind = mot[i * 3]; groups[g].param = mot[i * 3 + 1]; }
      seen[g]++;
      groups[g].pts.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    }
    return { alt, pos, nrm, info, mot, groups, accentMin, accentMax };
  }
}


// How far the black hole is turned on screen, to match the galaxy round it.
export const MARK_PA = Math.atan(0.5);
// ---------- shared pieces: spheres, thin tubes ----------

function sphere(c, rand, p, r, count, part = 0, ridge = 0.3) {
  for (let k = 0; k < count; k++) {
    const u = rand() * 2 - 1, ph = rand() * Math.PI * 2, q = Math.sqrt(1 - u * u);
    const n = [q * Math.cos(ph), q * Math.sin(ph), u];
    c.add(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r, n[0], n[1], n[2], ridge, 0, part);
  }
}


const applyM = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[3] * p[0] + m[4] * p[1] + m[5] * p[2], m[6] * p[0] + m[7] * p[1] + m[8] * p[2]];


// One dot on the surface of a thin tube around a curve; normals lean toward the viewer so lines never go dark.
function tubeDot(c, p, t, rad, rand, ridge, thin, part, face = 0.5) {
  const u = norm(cross(t, Math.abs(t[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  const v = cross(t, u);
  const a = rand() * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
  const n = [u[0] * ca + v[0] * sa, u[1] * ca + v[1] * sa, u[2] * ca + v[2] * sa];
  c.add(p[0] + n[0] * rad, p[1] + n[1] * rad, p[2] + n[2] * rad, n[0], n[1], n[2] + face, ridge, thin, part);
}


// ---------- SLAC section: an atom (nucleus, three orbits, three electrons) ----------
export function buildAtom(seed = 43) {
  const rand = mulberry32(seed);
  const c = new Cloud(BUILD);
  const R = 1.18, tilt = 1.2, tube = 0.016, M = rotMat(0.12, -0.25, 0);
  const turn = (k) => (k * Math.PI) / 3 + Math.PI / 2;
  const orbit = (k, u) => {
    // a circle tilted away from the viewer, then turned by k * 60° about the view axis
    const a = u * Math.PI * 2, x = Math.cos(a) * R, y0 = Math.sin(a) * R;
    const p = [x, y0 * Math.cos(tilt), y0 * Math.sin(tilt)];
    const r = turn(k), cr = Math.cos(r), sr = Math.sin(r);
    return [p[0] * cr - p[1] * sr, p[0] * sr + p[1] * cr, p[2]];
  };
  // each orbit's axis (its plane's normal), so the shader can carry its electron around it
  const axis = (k) => { const n = [0, -Math.sin(tilt), Math.cos(tilt)], r = turn(k); return [n[0] * Math.cos(r) - n[1] * Math.sin(r), n[0] * Math.sin(r) + n[1] * Math.cos(r), n[2]]; };
  // nucleus: protons (cream) and neutrons (sage) packed in a small cluster
  const nuc = [[0, 0, 0.1], [0.1, 0.05, 0.02], [-0.09, 0.06, 0.03], [0.02, -0.1, 0.04], [0.06, 0.1, -0.07], [-0.07, -0.07, -0.05], [0.1, -0.05, -0.06], [-0.1, 0.02, -0.1], [0, 0.02, -0.13]];
  // kind 1 with a parameter: 1 to 3 are the rings, 4 the nucleus. Each can be made larger on its own (uAtomK in main.js).
  c.motion(1, 4);
  nuc.forEach((p, i) => {
    if (i % 2) c.group('Neutron', 'No electric charge · one up quark and two down quarks');
    else c.group('Proton', 'Charge +1 · two up quarks and one down quark');
    const from = c.n;
    sphere(c, rand, p, 0.085, 1500, i % 2 ? 4 : 0, 0.55);
    c.shiftFrom(from, () => scale(p, 1.15)); // the nucleus' trick: its particles drift apart
  });
  // electrons, one per orbit, at different phases; kind 2 carries each around its orbit
  [0.08, 0.42, 0.74].forEach((u, k) => {
    c.group('Electron', "Charge −1 · SLAC's linear accelerator drives electrons to nearly the speed of light");
    c.motion(2, k);
    sphere(c, rand, orbit(k, u), 0.085, 3400, 2, 0.95);
  });
  // orbits
  const per = Math.floor(c.left / 3);
  for (let k = 0; k < 3; k++) {
    c.motion(1, k + 1);
    c.group('Electron orbit', 'The classic Bohr picture. Real electrons live in probability clouds called orbitals.', Array.from({ length: 72 }, (_, i) => orbit(k, i / 72)));
    const n = k === 2 ? c.left : per;
    for (let i = 0; i < n; i++) {
      const u = rand(), p = orbit(k, u), q = orbit(k, u + 0.001);
      tubeDot(c, p, norm(sub(q, p)), tube * (0.6 + 0.4 * Math.sqrt(rand())), rand, 0.35, 0.3, 0, 0.6);
    }
  }
  c.transform(M);
  const res = c.finish(rand);
  // electrons go round at slightly different speeds, all in the same sense
  res.orb = [0, 1, 2].map((k) => [...applyM(M, axis(k)), [0.95, 0.78, 1.15][k]]);
  // the whole atom turns slowly about its vertical axis; the electrons orbit inside it
  res.spin = { axis: [0.12, 0.99, 0.05], center: [0, 0, 0], omega: 0.16 };
  return res;
}

// ---------- 0: the mark: a black hole inside the loader's ring of beads ----------

const ORB = (r) => 6 + r / 4; // part code for a dot that orbits at radius r

// A turning accretion disk (inner gas orbits fastest, as Kepler says), the photon ring, and the
// far side of the disk, bent by gravity over the top of the shadow and under it. The shader adds
// Doppler beaming: gas moving toward the viewer glows brighter.
export function buildMark(seed = 7) {
  const rand = mulberry32(seed);
  const c = new Cloud(BUILD);
  // The disk lies in the Milky Way's plane (galaxy.js: tilt 1.3 rad, turned atan(0.5)), so the mark reads as its centre.
  const m = rotMat(0.27, 0, 0), turn = rotMat(0, 0, MARK_PA), rin = 0.44, rout = 1.12;
  const spots = Array.from({ length: 46 }, () => [rin + rand() * (rout - rin), rand() * Math.PI * 2, 0.4 + rand() * 0.6]);
  const DISK = 34000;
  let made = 0;
  c.group('Accretion disk', "Hot gas spiraling in. The inner gas orbits fastest (Kepler's law), and the side moving toward you looks brighter (Doppler beaming).");
  while (made < DISK) {
    const r = rin + (rout - rin) * Math.pow(rand(), 1.7), ph = rand() * Math.PI * 2;
    let hot = 0;
    for (const [sr, sp, w] of spots) {
      const near = (r - sr) ** 2 / 0.0012;
      if (near > 24) continue; // too far from this spot to feel it
      let d = Math.abs(ph - sp); d = Math.min(d, Math.PI * 2 - d);
      hot = Math.max(hot, w * Math.exp(-near - (r * d) ** 2 / 0.02));
    }
    if (rand() > 0.3 + 0.7 * hot) continue;
    const t = (r - rin) / (rout - rin);
    c.add(r * Math.cos(ph), (rand() - 0.5) * 0.012 * (1 + t), -r * Math.sin(ph), 0, 1, 0.2, 0.9 - 1.3 * t, 0.25, ORB(r));
    made++;
  }
  c.group('Inner edge of the disk', 'Closer than this, no stable orbit exists: gas plunges straight in');
  for (let k = 0; k < 3000; k++) { // a thin, hot inner rim
    const r = rin + Math.pow(rand(), 2) * 0.05, ph = rand() * Math.PI * 2;
    c.add(r * Math.cos(ph), (rand() - 0.5) * 0.006, -r * Math.sin(ph), 0, 1, 0.2, 1, 0.1, ORB(r));
  }
  c.group('Outer gas', 'Thin gas drifting at the edge of the disk');
  for (let k = 0; k < 2200; k++) { // sparse gas beyond the disk
    const r = rout + Math.pow(rand(), 1.5) * 0.12, ph = rand() * Math.PI * 2;
    c.add(r * Math.cos(ph), (rand() - 0.5) * 0.03, -r * Math.sin(ph), 0, 1, 0.2, -0.6, 0.8, ORB(r));
  }
  c.transform(m);
  // seen from here, in the screen plane: the photon ring and the lensed far side of the disk
  const ring = (n, r0, r1, a0, a1, part, ridge, thin) => {
    for (let k = 0; k < n; k++) {
      const a = a0 + rand() * (a1 - a0), r = r0 + (r1 - r0) * Math.pow(rand(), 1.4);
      c.add(r * Math.cos(a), r * Math.sin(a) + 0.02, -0.05, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 1, ridge, thin, part);
    }
  };
  // kind 6: bright spots race round the photon ring; kind 5: the lensed images of the far side flow with the disk (main.js)
  c.motion(6);
  c.group('Photon ring', 'Light that circled the black hole before escaping toward you. Hot spots of gas race around it.');
  ring(2800, 0.334, 0.339, 0, Math.PI * 2, 2, 1, 0.1);
  ring(1600, 0.31, 0.333, 0, Math.PI * 2, 0, -0.7, 0.9); // a faint glow just inside
  c.motion(5);
  c.group('Far side of the disk, from below', "Gravity bends this light under the hole, so you see the disk's underside");
  ring(2000, 0.36, 0.4, Math.PI + 0.3, Math.PI * 2 - 0.3, 0, -0.1, 0.5);
  c.group('Far side of the disk', 'The part behind the hole, bent up over the top by gravity (gravitational lensing)');
  ring(c.left, 0.355, 0.5, 0.08, Math.PI - 0.08, 0, 0.3, 0.45);
  c.motion(0);
  // nothing is drawn inside the photon ring; these points let the hover label find the shadow
  c.group('Shadow', "The event horizon's dark silhouette. Nothing, not even light, escapes from inside.", [[0, 0.02, 0], [0.13, 0.1, 0], [-0.13, 0.1, 0], [0.13, -0.08, 0], [-0.13, -0.08, 0], [0, 0.2, 0], [0, -0.16, 0], [0.22, 0.02, 0], [-0.22, 0.02, 0]]);
  c.mg = 0;
  c.transform(turn); // turn the whole picture (disk and lensed rings together) to match the galaxy
  const res = c.finish(rand);
  res.fx = { center: [0, 0, 0], axis: applyM(turn, applyM(m, [0, 1, 0])), omega: 0.55, r0: 0.5 };
  return res;
}


// ---------- 5: code rain: columns of 5x7 dot-matrix code glyphs (the shader runs the falling light) ----------

// A tiny 5x7 font of code characters, one string of 35 bits per glyph, read row by row.
const GLYPHS = [
  '01110100011001110101110011000101110', // 0
  '00100011000010000100001000010001110', // 1
  '01110100010000100010001000100011111', // 2
  '01000001000010000110010100100110001', // λ
  '10001100011111110001010100101000100', // ∀
  '00110010000100011000001000100000110', // {
  '01100000100010000011000100010001100', // }
  '00010001000100001000010000010000010', // (
  '01000001000001000010000100010001000', // )
  '00000000001111100000111110000000000', // =
  '01000001000001000001000100010001000', // >
  '00010001000100010000010000010000010', // <
  '00000011000110000000011000110001000', // ;
  '00000011000110000000011000110000000', // :
  '00000001000010011111001000010000000', // +
  '00000101010111011111011101010100000', // *
  '00001000010001000100010001000010000', // /
  '00000000001000101010001000101010001', // x
  '00110010000100011110010000100001000', // f
  '01010010101111101010111110101001010', // #
  '01110010000100001000010000100001110', // [
  '01110000100001000010000100001001110', // ]
  '00000000000000000000000000000011111', // _
  '00100001000010000100000000000000100', // !
];


// Code rain: scattered streaks of 5x7 code glyphs (no bounding block). The shader runs a light down
// each column at its own speed, and the glyphs glow as it passes.
export function buildRain(seed = 61, aspect = innerWidth / innerHeight) {
  const rand = mulberry32(seed);
  const c = new Cloud(BUILD);
  // It covers the whole screen; upright phones get fewer, larger characters.
  const tall = aspect < 0.9, half = Math.max(2.35, 1.7 / aspect), H = half * 2.08, W = Math.min(11.5, H * aspect * 1.02), PX = tall ? 0.021 : 0.0185;
  const cellW = PX * 6.6, cellH = PX * 8.4;
  const cols = Math.floor(W / cellW), rows = Math.floor(H / cellH);
  const lit = [];
  for (let ci = 0; ci < cols; ci++) {
    if (rand() < (tall ? 0.22 : 0.3)) continue; // some columns stay empty
    const colSeed = rand() * 0.98, z = (rand() - 0.5) * 0.9;
    const runs = 2 + (rand() < 0.5 ? 1 : 0);
    for (let r = 0; r < runs; r++) {
      const len = Math.min(rows - 1, 4 + Math.floor(rand() * rows * 0.42)), start = Math.floor(rand() * (rows - len));
      for (let ri = start; ri < start + len; ri++) {
        if (rand() < 0.12) continue;
        const g = GLYPHS[Math.floor(rand() * GLYPHS.length)];
        const x0 = -W / 2 + ci * cellW, y0 = H / 2 - ri * cellH;
        for (let k = 0; k < 35; k++) if (g[k] === '1') lit.push([x0 + (k % 5) * PX, y0 - Math.floor(k / 5) * PX, z, 7 + colSeed]);
      }
    }
  }
  const per = BUILD / lit.length;
  for (let i = 0; i < lit.length; i++) {
    const n = Math.floor((i + 1) * per) - Math.floor(i * per);
    const [x, y, z, part] = lit[i];
    for (let j = 0; j < n; j++) c.add(x + (rand() - 0.5) * PX * 0.25, y + (rand() - 0.5) * PX * 0.25, z, 0, 0, 1, 0, 0, part);
  }
  const res = c.finish(rand);
  res.rainH = H;
  return res;
}

// ---------- section shapes: glucose (Nutrition), Magnus effect (Baseball), trefoil knot (proofs) ----------
function seg(c, rand, a, b, n, rad, part, ridge = 0.35, thin = 0.3) {
  const t = norm(sub(b, a));
  for (let i = 0; i < n; i++) {
    const u = rand();
    tubeDot(c, add(a, scale(sub(b, a), u)), t, rad * (0.6 + 0.4 * Math.sqrt(rand())), rand, ridge, thin, part, 0.6);
  }
}
function poly(c, rand, pts, n, rad, part, ridge = 0.35, thin = 0.3, dash = 0) {
  const L = []; let tot = 0;
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(...sub(pts[i], pts[i - 1])); L.push(l); tot += l; }
  for (let k = 0; k < n; k++) {
    let s = rand() * tot, i = 0;
    while (i < L.length - 1 && s > L[i]) { s -= L[i]; i++; }
    if (dash) { let acc = 0; for (let j = 0; j < i; j++) acc += L[j]; if (((acc + s) / dash) % 1 > 0.55) { k--; continue; } }
    const a = pts[i], b = pts[i + 1], u = Math.min(1, s / (L[i] || 1));
    tubeDot(c, add(a, scale(sub(b, a), u)), norm(sub(b, a)), rad * (0.6 + 0.4 * Math.sqrt(rand())), rand, ridge, thin, part, 0.6);
  }
}


// Campus Nutrition: beta-D-glucose, ball and stick, ring seen at an angle.
export function buildGlucose(seed = 71) {
  const rand = mulberry32(seed);
  const c = new Cloud(BUILD);
  const R = 0.55, ring = [];
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + Math.PI / 6; ring.push([R * Math.cos(a), 0, R * Math.sin(a)]); }
  // ring[0] = O5, ring[1..5] = C1..C5. Substituents point up (+y) or down.
  const atoms = [], bonds = [];
  const ringInfo = [
    ['O5 · ring oxygen', 'Closes the six-membered pyranose ring'],
    ['C1 · anomeric carbon', 'Its OH points up, the same side as C6: that makes this β-glucose'],
    ['C2 · ring carbon', 'Carries a hydroxyl (OH) group'],
    ['C3 · ring carbon', 'Carries a hydroxyl (OH) group'],
    ['C4 · ring carbon', 'Carries a hydroxyl (OH) group'],
    ['C5 · ring carbon', 'Holds the CH₂OH side chain'],
  ];
  ring.forEach((p, i) => { atoms.push([p, i === 0 ? 'O' : 'C', ...ringInfo[i]]); });
  const name = (i) => ringInfo[i][0].split(' ')[0];
  ring.forEach((p, i) => bonds.push([p, ring[(i + 1) % 6], `${name(i)}–${name((i + 1) % 6)} bond`]));
  const out = (p, s) => { const d = norm([p[0], 0, p[2]]); return add(p, [d[0] * 0.16, s * 0.42, d[2] * 0.16]); };
  const oh = (i, s) => {
    const p = ring[i], o = out(p, s), on = 'O' + name(i).slice(1);
    atoms.push([o, 'O', `${on} · hydroxyl oxygen`, 'OH groups let glucose hydrogen-bond with water, so it dissolves easily']); bonds.push([p, o, `${name(i)}–${on} bond`]);
    const h = add(o, [o[0] * 0.25, s * 0.16, o[2] * 0.25]); atoms.push([h, 'H', 'Hydrogen · hydroxyl H', `Bonded to ${on}`]); bonds.push([o, h, `${on}–H bond`]);
  };
  const hh = (p, s, who) => { const h = out(p, s * 0.7); atoms.push([h, 'H', 'Hydrogen', `Bonded to ${who}`]); bonds.push([p, h, `${who}–H bond`]); };
  oh(1, 1); hh(ring[1], -1, 'C1');   // C1: beta OH up
  oh(2, -1); hh(ring[2], 1, 'C2');
  oh(3, 1); hh(ring[3], -1, 'C3');
  oh(4, -1); hh(ring[4], 1, 'C4');
  const c6 = out(ring[5], 1); atoms.push([c6, 'C', 'C6 · side-chain carbon', 'The carbon of CH₂OH, outside the ring']); bonds.push([ring[5], c6, 'C5–C6 bond']); hh(ring[5], -1, 'C5');
  const o6 = add(c6, [0.28, 0.24, 0]); atoms.push([o6, 'O', 'O6 · hydroxyl oxygen', 'The OH of the CH₂OH side chain']); bonds.push([c6, o6, 'C6–O6 bond']);
  const h6 = add(o6, [0.17, 0.08, 0]); atoms.push([h6, 'H', 'Hydrogen · hydroxyl H', 'Bonded to O6']); bonds.push([o6, h6, 'O6–H bond']);
  for (const off of [[-0.2, 0.12, 0.14], [-0.06, 0.16, -0.22]]) { const h = add(c6, off); atoms.push([h, 'H', 'Hydrogen', 'Bonded to C6']); bonds.push([c6, h, 'C6–H bond']); }
  c.motion(1);
  for (const [p, el, label, detail] of atoms) {
    c.group(label, detail + ' · glucose, C₆H₁₂O₆');
    if (el === 'C') sphere(c, rand, p, 0.115, 2300, 0, 0.55);
    else if (el === 'O') sphere(c, rand, p, 0.125, 2500, 4, 0.55);
    else sphere(c, rand, p, 0.06, 700, 2, 0.6);
  }
  const per = Math.floor(c.left / bonds.length);
  bonds.forEach(([a, b, label], i) => { c.group(label, 'A single covalent bond: two atoms sharing a pair of electrons'); seg(c, rand, a, b, i === bonds.length - 1 ? c.left : per, 0.022, 0, 0.35, 0.3); });
  c.transform(rotMat(0.62, 0.35, 0.08));
  for (let i = 0; i < c.n * 3; i++) c.pos[i] *= 1.45;
  for (let i = 0; i < c.n; i++) { c.pos[i * 3] -= 0.05; c.pos[i * 3 + 1] -= 0.1; }
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < c.n; i++) { cx += c.pos[i * 3]; cy += c.pos[i * 3 + 1]; cz += c.pos[i * 3 + 2]; }
  const res = c.finish(rand);
  // the molecule turns slowly about a vertical axis through its middle, so it reads as 3D
  res.spin = { axis: [0, 1, 0], center: [cx / c.n, cy / c.n, cz / c.n], omega: 0.32 };
  return res;
}


function ballInto(c, rand, ctr, Rr, count, rot, seamGroup = 0) {
  // A baseball: an evenly lit leather surface, the seam groove, and V-shaped double stitches along it.
  const a = 0.7, b = 0.3, k2 = 2 * Math.sqrt(a * b), STITCHES = 44;
  const seam = (t) => [a * Math.cos(t) + b * Math.cos(3 * t), a * Math.sin(t) - b * Math.sin(3 * t), k2 * Math.sin(2 * t)];
  const nStitch = Math.floor(count * 0.2), nGroove = Math.floor(count * 0.04);
  for (let i = 0; i < count; i++) {
    let q, isSeam = true;
    if (i < nStitch) {
      // each stitch is two short legs leaning back from the groove, one on each side: >>
      const k = Math.floor(rand() * STITCHES * 2), side = k % 2 ? 1 : -1, t = ((Math.floor(k / 2) + 0.5) / STITCHES) * Math.PI * 2;
      const p = seam(t), T = norm(sub(seam(t + 1e-3), p)), B = norm(cross(p, T)), v = rand();
      q = norm(add(add(p, scale(B, side * (0.035 + 0.075 * v))), scale(T, -0.05 * v + (rand() - 0.5) * 0.012)));
    } else if (i < nStitch + nGroove) {
      const t = rand() * Math.PI * 2;
      q = norm(seam(t));
    } else {
      const z = rand() * 2 - 1, ph = rand() * Math.PI * 2, r = Math.sqrt(1 - z * z);
      q = [r * Math.cos(ph), r * Math.sin(ph), z];
      isSeam = false;
    }
    q = applyM(rot, q);
    const g = c.mg; if (isSeam && seamGroup) c.mg = seamGroup;
    const lift = isSeam ? 1.012 : 1; // the stitches stand slightly proud of the leather
    c.add(ctr[0] + q[0] * Rr * lift, ctr[1] + q[1] * Rr * lift, ctr[2] + q[2] * Rr * lift, q[0], q[1], q[2], isSeam ? 0.95 : -0.35, isSeam ? 0.35 : 0, isSeam ? 3 : 0);
    c.mg = g;
  }
}

// Baseball Trends: the Magnus effect. A spinning ball, smooth streamlines bending around it and turned
// downward behind it, a faint turbulent wake, and the spin and lift arrows.
export function buildMagnus(seed = 83) {
  const rand = mulberry32(seed);
  const c = new Cloud(BUILD);
  // Potential flow past a spinning ball (a cylinder in this plane): free stream U to the right, circulation set by the spin.
  // G > 0 here is clockwise circulation: air speeds up over the top, slows underneath, and the pressure difference lifts the ball.
  const a = 0.5, U = 1, G = 2.2, M = rotMat(0.15, -0.35, 0);
  // The ball's surface moves at the speed that gives this circulation: omega * a = G / (2 * PI * a), in flow-time units.
  const omegaFlow = G / (2 * Math.PI * a * a), FLOW = 0.6; // FLOW: flow-time units per second on screen
  c.motion(1);
  c.group('Baseball with backspin', 'A spinning ball drags a layer of air around with it');
  const seamGroup = c.groups.length; c.groups.push({ label: 'Seams', detail: 'The raised stitches help the spinning ball grip the air' });
  ballInto(c, rand, [0, 0, 0], a * 0.98, 19000, rotMat(0.4, 0.6, 0.3), seamGroup);
  c.motion(0);
  const vel = (x, y) => { const r2 = x * x + y * y, r4 = r2 * r2; return [U * (1 - (a * a * (x * x - y * y)) / r4) + (G * y) / (2 * Math.PI * r2), (-U * 2 * a * a * x * y) / r4 - (G * x) / (2 * Math.PI * r2)]; };
  // A real ball leaves the air turned downward behind it (the reaction to the lift). Each line bends by an
  // amount set by its starting height, so lines never cross, and the bend grows smoothly from the ball's rear.
  const ss = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  const down = (x, y0) => (x <= 0 ? 0 : 0.24 * ss(x / 1.5) * Math.exp(-(y0 * y0) / 0.6));
  // Each streamline keeps its travel time, so the shader's glows move at the local flow speed.
  const vel0 = (x, y) => { const r4 = (x * x + y * y) ** 2; return [U * (1 - (a * a * (x * x - y * y)) / r4), (-U * 2 * a * a * x * y) / r4]; }; // the same air with no spin
  const lines = [];
  for (const y0 of [-1.06, -0.9, -0.74, -0.59, -0.45, -0.32, -0.2, 0.25, 0.38, 0.52, 0.67, 0.83, 0.99]) { // a clear lane over the ball for the spin arrow
    let x = -1.7, y = y0, tau = 0, hit = false; const pts = [[x, y, 0, 0]];
    for (let s = 0; s < 7000 && x < 1.7; s++) { const [u, v] = vel(x, y), m = Math.hypot(u, v) || 1; x += (u / m) * 0.004; y += (v / m) * 0.004; tau += 0.004 / m; if (Math.hypot(x, y) < a * 1.06) { hit = true; break; } if (s % 5 === 0) pts.push([x, y - down(x, y0), 0, tau]); }
    const still = []; // the same line with no spin: symmetric air, no downward bend
    for (let s = 0, X = -1.7, Y = y0; s < 7000 && X < 1.7; s++) { if (s % 5 === 0) still.push([X, Y]); const [u, v] = vel0(X, Y), m = Math.hypot(u, v) || 1; X += (u / m) * 0.004; Y += (v / m) * 0.004; }
    if (!hit && pts.length > 4) lines.push([pts, y0, still]);
  }
  // spin arrow: a long clockwise arc just outside the ball, in front of it, with a bold head. Its dots carry the
  // angle travelled so the shader can send pulses along it at the ball's turning rate (kind 8).
  c.group('Spin', 'On the fast side the ball’s surface moves the same way as the air flowing past it');
  const arrowFrom = c.n, AR = 0.63, T0 = 2.7, SPAN = 2.75, AZ = 0.3;
  const at = (t) => [AR * Math.cos(t), AR * Math.sin(t), AZ];
  for (let k = 0; k < 3200; k++) {
    const u = rand(), t = T0 - u * SPAN;
    c.motion(8, (u * SPAN) / omegaFlow);
    tubeDot(c, at(t), [Math.sin(t), -Math.cos(t), 0], 0.018 * (0.6 + 0.4 * Math.sqrt(rand())), rand, 0.6, 0.3, 2, 0.6);
  }
  const tE = T0 - SPAN, e = at(tE - 0.05), d = [Math.sin(tE), -Math.cos(tE), 0], side = [Math.cos(tE), Math.sin(tE), 0];
  const back = add(e, scale(d, -0.18));
  c.motion(8, SPAN / omegaFlow); // the head lights up as each pulse arrives
  for (let k = 0; k < 900; k++) {
    const u = Math.sqrt(rand()), w = (rand() * 2 - 1) * u;
    tubeDot(c, add(add(e, scale(sub(back, e), u)), scale(side, w * 0.09)), d, 0.011, rand, 0.6, 0.3, 2, 0.6);
  }
  c.shiftFrom(arrowFrom, (x, y, z) => [x * -0.3, y * -0.3, z * -0.6]); // with no spin the arrow sinks into the ball
  c.motion(0);
  // lift arrow: a bold shaft and a filled head, straight up from the ball, in front of the airflow
  c.group('Magnus force', 'Faster air above, slower air below: the pressure difference pushes the ball up');
  const LZ = 0.32, liftFrom = c.n;
  seg(c, rand, [0, 0.6, LZ], [0, 1.2, LZ], 2600, 0.022, 4, 0.7, 0.3);
  for (let k = 0; k < 1300; k++) {
    const u = Math.sqrt(rand()), w = (rand() * 2 - 1) * u; // u = 0 at the tip
    tubeDot(c, [w * 0.11, 1.36 - u * 0.2, LZ], [0, 1, 0], 0.012, rand, 0.7, 0.3, 4, 0.6);
  }
  c.shiftFrom(liftFrom, (x, y) => [0, 0.05 + 0.45 * ((y - 0.6) / 0.76) - y, -0.25]); // no spin, no lift: it shrinks into the ball
  // The airflow fades out in a soft oval around the ball (main.js applies the same fade to brightness), so the
  // streamlines dissolve into the background instead of ending at a box. Dots go mostly where the air is visible.
  const flowFade = (x, y) => { const r = Math.hypot(x, y * 1.25), t = Math.min(1, Math.max(0, (r - 0.7) / 0.92)); return 1 - t * t * (3 - 2 * t); };
  // the wake: a faint, slow, churning trail behind the ball, turned downward with the flow
  c.group('Wake', 'Behind the ball the air leaves turned downward; pushing air down pushes the ball up');
  for (let k = 0; k < 1500; k++) {
    const u = Math.pow(rand(), 0.8), x = 0.3 + u * 1.25, yc = -0.1 - 1.35 * down(x, -0.1), w = 0.15 + 0.34 * u;
    const y = yc + (rand() + rand() + rand() - 1.5) * w * 0.9 + 0.035 * Math.sin(x * 11 + rand() * 2);
    if (Math.hypot(x, y) < a * 1.08) { k--; continue; }
    c.motion(3, x / 0.42 + rand() * 0.18); // drifts at under half the free-stream speed, in soft puffs
    tubeDot(c, [x, y, (rand() - 0.5) * 0.1], [1, 0, 0], 0.005 + 0.003 * rand(), rand, -0.9, 0, 0, 2.5); // faint: a haze, not a spray
    c.shift(0, 0.1 + 1.35 * down(x, -0.1), 0);
  }
  const per = Math.floor(c.left / lines.length);
  lines.forEach(([pts, y0, still], li) => {
    if (y0 > 0) c.group('Airflow over the ball', 'Moving faster here, so the pressure is lower (Bernoulli)');
    else c.group('Airflow under the ball', 'Slowed by the spin, so the pressure is higher');
    const n = li === lines.length - 1 ? c.left : per;
    const L = []; let tot = 0;
    for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); L.push(l); tot += l; }
    for (let k = 0; k < n; k++) {
      let sArc, i, A, B, f;
      for (let tries = 0; ; tries++) {
        sArc = rand() * tot; i = 0;
        while (i < L.length - 1 && sArc > L[i]) { sArc -= L[i]; i++; }
        A = pts[i]; B = pts[i + 1]; f = Math.min(1, sArc / (L[i] || 1));
        const w = Math.max(0.3, Math.sqrt(flowFade(A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f)));
        if (tries > 20 || rand() < w) break;
      }
      c.motion(3, A[3] + (B[3] - A[3]) * f + li * 0.137);
      const p = [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, 0];
      // normals turned toward the viewer, so a line is lit evenly along its length instead of sparkling
      tubeDot(c, p, norm([B[0] - A[0], B[1] - A[1], 0]), 0.007 * (0.7 + 0.3 * Math.sqrt(rand())), rand, 0, 0.3, 3, 2.5);
      const q = still[Math.min(still.length - 1, Math.round(((i + f) / L.length) * (still.length - 1)))];
      c.shift(q[0] - p[0], q[1] - p[1], 0);
    }
  });
  c.motion(0);
  c.transform(M);
  const res = c.finish(rand);
  // clockwise in the flow plane = negative about the plane's normal
  res.spin = { axis: applyM(M, [0, 0, 1]), center: [0, 0, 0], omega: -omegaFlow * FLOW };
  res.flow = FLOW;
  res.flight = applyM(M, [1, 0, 0]); // the way the air flows past the ball
  res.flowM = M; // rows of M; read column-major by three.js this is M's transpose, which takes the shape back to the flow plane
  return res;
}


// Left to Solve: a trefoil knot, the simplest knot that cannot be untied.
export function buildTrefoil(seed = 139) {
  const rand = mulberry32(seed);
  const c = new Cloud(BUILD);
  const M = rotMat(0.3, 0.2, 0);
  const K = (t) => [(Math.sin(t) + 2 * Math.sin(2 * t)) * 0.36, (Math.cos(t) - 2 * Math.cos(2 * t)) * 0.36, -Math.sin(3 * t) * 0.36];
  const gKnot = c.group('Trefoil knot', 'The simplest knot that cannot be untied without cutting it');
  const gChiral = c.group('A chiral knot', 'It cannot be deformed into its own mirror image');
  const gCross = c.group('Crossing', 'One of its three crossings. No drawing of this knot has fewer than three');
  // Seen down its three-fold axis the strands cross where K(a) and K(b) meet: a = 0.2705, b = 3.9183 (found
  // numerically), and the same a third of a turn on. Dots within 0.07 of a crossing are labelled as one.
  const third = (Math.PI * 2) / 3, cross = [];
  for (let k = 0; k < 3; k++) cross.push(0.2705 + k * third, 3.9183 + k * third);
  const wrap = (x) => { x %= Math.PI * 2; return x < 0 ? x + Math.PI * 2 : x; };
  const passes = cross.map(wrap).sort((x, y) => x - y);
  const near = (t) => passes.some((q) => { const d = Math.abs(t - q); return Math.min(d, Math.PI * 2 - d) < 0.07; });
  // kind 4: the knot turns about its three-fold axis, and light runs along it (param = position along the knot)
  while (c.left > 0) {
    const u = rand(), t = u * Math.PI * 2, p = K(t), d = norm(sub(K(t + 1e-3), p));
    const arcIdx = passes.filter((q) => q < t).length % 2; // the six strands between crossings alternate labels
    c.mg = near(t) ? gCross : arcIdx ? gChiral : gKnot; c.motion(4, u);
    tubeDot(c, p, d, 0.13, rand, rand() < 0.12 ? 0.8 : -0.1, 0, rand() < 0.08 ? 3 : 0, 0);
    c.shift(p[0] * -0.25, p[1] * -0.25, p[2] * -0.2); // the trick: pulled tight (the rope keeps its thickness)
  }
  c.transform(M);
  const res = c.finish(rand);
  res.knotM = M; // for the thread that is pulled into this knot (main.js)
  res.spin = { axis: applyM(M, [0, 0, 1]), center: [0, 0, 0], omega: 0.16 };
  return res;
}



// A surface turned round an axis: prof(t) gives [radius, height]. Lines along it (ribs), round it (rings), and a dim fill.
function lathe(c, rand, O, axis, prof, n, { ribs = 0, rings = 0, fill = 0.4, hi = 0.5, lo = -0.4, part = 0 } = {}) {
  const ax = norm(axis), e1 = norm(cross(Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], ax)), e2 = cross(ax, e1), TAU = Math.PI * 2;
  let mr = 0;
  for (let i = 0; i <= 40; i++) mr = Math.max(mr, prof(i / 40)[0]);
  for (let i = 0; i < n; i++) {
    let t = rand(), a = rand() * TAU;
    const line = rand() > fill, rib = ribs && (!rings || rand() < ribs / (ribs + rings));
    if (line && rib) a = (Math.floor(rand() * ribs) / ribs) * TAU + (rand() - 0.5) * 0.02;
    else if (line && rings) t = Math.floor(rand() * (rings + 1)) / rings;
    for (let k = 0; k < 12 && !(line && !rib) && rand() * mr > prof(t)[0]; k++) t = rand();
    const [r, h] = prof(t), [r2, h2] = prof(Math.min(1, t + 0.004)), [r1, h1] = prof(Math.max(0, t - 0.004)), dr = r2 - r1, dh = h2 - h1;
    const rad = add(scale(e1, Math.cos(a)), scale(e2, Math.sin(a)));
    let nn = sub(scale(rad, Math.abs(dh)), scale(ax, dr * Math.sign(dh || 1)));
    if (Math.hypot(...nn) < 1e-6) nn = ax;
    c.add(...add(O, add(scale(ax, h), scale(rad, r))), ...norm(nn), line ? hi : lo, line ? 0.25 : 0.65, part);
  }
}

// Contact: Voyager 1 on its way past Saturn, with seven of its moons, some real small bodies and Earth far behind it.
// Everything that moves as one piece is a body (kind 7, param = its number); main.js moves the bodies each frame.
// Kind 9: ring particles, each on its own orbit. Kind 10: stars drifting by. Kind 11: the radio signal
// (param = how far along the way to Earth). Kind 12: the moons and their orbits (param = how fast they go round).
export function buildSpace(seed = 211) {
  const rand = mulberry32(seed), c = new Cloud(N), TAU = Math.PI * 2;
  const bodies = [], body = (type, at, more = {}) => { bodies.push({ type, c: at, ...more }); c.motion(7, bodies.length - 1); return at; };
  // Voyager flies away from Earth and the Sun, and its dish always points back at them. So one direction sets the
  // whole scene: where the signal goes, where the light comes from, and which way the rocks and stars drift past.
  const home = norm([-0.66, 0.42, 0.6]);

  // The picture is to scale the way a photograph is. At its closest, Voyager 1 was 126,000 km above Saturn's clouds,
  // so the planet filled 38 degrees of its sky. Here Saturn is 1.08 across, which puts the eye 1.56 away, and at
  // that distance the 3.7 m dish is as big as it would look from about 10 meters behind the spacecraft.
  // ---- Voyager 1
  const V = body('craft', [-0.86, 0.6, 0.55], { axis: home }), K = 0.52;
  const e1 = norm(cross(home, [0, 0, 1])), e2 = cross(home, e1);
  const at = (x, y, z) => add(V, scale(add(scale(e1, x), add(scale(home, y), scale(e2, z))), K));
  const F = 0.42, dishR = 0.56, bowl = (r) => 0.1 + (r * r) / (4 * F);
  c.group('High-gain antenna', 'A dish 3.7 meters across that always points back at Earth');
  lathe(c, rand, V, home, (t) => [dishR * t * K, bowl(dishR * t) * K], 2900, { ribs: 24, rings: 6, fill: 0.42, hi: 0.35, lo: -0.35 });
  lathe(c, rand, V, home, () => [dishR * K, bowl(dishR) * K], 620, { fill: 1, lo: 0.9 });
  for (let k = 0; k < 3; k++) { const a = (k * TAU) / 3 + 0.5; seg(c, rand, at(0.4 * Math.cos(a), bowl(0.4), 0.4 * Math.sin(a)), at(0, 0.5, 0), 95, 0.002, 0, 0.5, 0.3); }
  lathe(c, rand, at(0, 0.5, 0), home, (t) => [0.07 * t * K, 0.02 * t * K], 150, { fill: 1, lo: 0.8 });
  c.group('Voyager 1', 'Launched in 1977. In November 2026 it became the first spacecraft to be a full light-day from Earth.');
  for (let i = 0; i < 1500; i++) { // the ten-sided body
    const s = Math.floor(rand() * 10), q = rand(), a0 = (s / 10) * TAU, a1 = ((s + 1) / 10) * TAU, edge = rand() < 0.45;
    let u = rand(), y = rand();
    if (edge) { if (q < 0.5) u = 0; else y = q < 0.75 ? 0 : 1; }
    const x = 0.2 * (Math.cos(a0) * (1 - u) + Math.cos(a1) * u), z = 0.2 * (Math.sin(a0) * (1 - u) + Math.sin(a1) * u);
    c.add(...at(x, -0.1 + 0.17 * y, z), ...sub(at(x, 0, z), at(0, 0, 0)), edge ? 0.7 : -0.2, 0.3, 0);
  }
  const truss = (a, b, w, k, n) => {
    const d = norm(sub(b, a)), u = norm(cross(d, [0.1, 1, 0.2])), v = cross(d, u);
    const L = [0, 1, 2].map((i) => add(scale(u, w * Math.cos((i * TAU) / 3)), scale(v, w * Math.sin((i * TAU) / 3)))), p = (t) => add(a, scale(sub(b, a), t));
    for (const l of L) seg(c, rand, add(a, l), add(b, l), n, 0.002, 0, 0.4, 0.3);
    for (let i = 0; i < k; i++) for (let j = 0; j < 3; j++) seg(c, rand, add(p(i / k), L[j]), add(p((i + 1) / k), L[(j + 1) % 3]), Math.round(n / k), 0.002, 0, 0.1, 0.5);
  };
  c.group('Magnetometer boom', '13 meters long, to keep the instrument away from the spacecraft’s own magnetism');
  truss(at(-0.18, 0, 0), at(-1.3, -0.14, 0.2), 0.017, 20, 120);
  c.group('Science instruments', 'The cameras rode on this arm. They took the last picture of Earth from here, the Pale Blue Dot, in 1990.');
  truss(at(0, 0, -0.18), at(0.3, -0.3, -0.62), 0.016, 7, 63);
  sphere(c, rand, at(0.3, -0.3, -0.62), 0.06 * K, 220, 0, 0.5);
  c.group('Power source', 'Heat from decaying plutonium makes its electricity: this far out, sunlight is too weak');
  truss(at(0.18, 0, 0), at(0.62, -0.1, 0.06), 0.02, 6, 84);
  for (let k = 0; k < 3; k++) lathe(c, rand, at(0.62 + k * 0.17, -0.1 - k * 0.03, 0.06 + k * 0.02), sub(at(1, -0.18, 0.12), at(0, 0, 0)), (t) => [0.05, 0.13 * t * 0.87], 270, { ribs: 6, rings: 2, fill: 0.4, hi: 0.6 });
  c.group('Antennas', 'Two 10-meter antennas that listen to the thin gas between the stars');
  for (const z of [1, -1]) seg(c, rand, at(0, -0.1, 0.1 * z), at(-0.42, -0.55, 0.6 * z), 125, 0.002, 0, 0.4, 0.4);
  c.group('Golden Record', 'Greetings in 55 languages, music and sounds from Earth, for anyone who finds it (drawn larger than life)');
  const ra = 0.75, rn = norm(sub(at(Math.cos(ra), 0, Math.sin(ra)), at(0, 0, 0))), fr = add(at(0.2 * Math.cos(ra), -0.02, 0.2 * Math.sin(ra)), scale(rn, 0.012)), g1 = norm(cross(rn, home)), g2 = cross(rn, g1);
  for (let i = 0; i < 420; i++) { const r = 0.125 * K * Math.sqrt(rand()), k = rand() < 0.75 ? Math.round(r / 0.0085) * 0.0085 : r, a = rand() * TAU; c.add(...add(fr, add(scale(g1, k * Math.cos(a)), scale(g2, k * Math.sin(a)))), ...rn, k > 0.118 * K || k < 0.02 * K ? 1 : 0.6, 0.2, 5); }

  // ---- Saturn: flattened by a tenth, with soft bands and the six-sided jet stream round its north pole
  const PR = 0.54, axis = norm([0.3, 0.8, 0.5]), P = body('planet', [0.24, -0.24, -0.75], { axis }), GOLD = Math.PI * (3 - Math.sqrt(5));
  const p1 = norm(cross(axis, [0, 0, 1])), p2 = cross(axis, p1), about = (a) => add(scale(p1, Math.cos(a)), scale(p2, Math.sin(a))), ringAt = (r, a) => add(P, scale(about(a), PR * r));
  // extra places to point at, spread evenly over the planet and round its rings
  c.group('Saturn', 'Nine Earths wide, and flattened by its 10.6-hour day. Voyager 1 passed 124,000 km above its clouds in November 1980; it is drawn as big as it looked from there.', Array.from({ length: 90 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 90, q = Math.sqrt(1 - y * y), a = i * GOLD; return add(P, [PR * q * Math.cos(a), PR * y, PR * q * Math.sin(a)]); }));
  // [latitude, width, how bright]: a wide pale zone at the equator, then narrower belts
  const BANDS = [[0, 9, 0.75], [15, 3.4, -0.55], [22, 4, 0.35], [31, 3.6, -0.6], [39, 4, 0.4], [47, 3, -0.45], [54, 4, 0.3], [62, 3, -0.45], [69, 3.5, 0.2], [-15, 3.4, -0.55], [-23, 4, 0.35], [-32, 3.6, -0.6], [-41, 4, 0.4], [-51, 4, -0.4], [-61, 5, 0.25], [-75, 8, -0.4]];
  const FLAT = 0.902;
  for (let i = 0, m = 11200; i < m; i++) { // evenly spaced, so the bands and edges read cleanly
    const sl = clamp(1 - (2 * (i + 0.5 + (rand() - 0.5) * 60)) / m, -1, 1), la = Math.asin(sl), lo = (i * GOLD + (rand() - 0.5) * 0.02) % TAU, deg = (la * 180) / Math.PI, co = Math.sqrt(1 - sl * sl);
    let tone = 0;
    for (const [l, w, k] of BANDS) tone += k * Math.exp(-(((deg - l) / w) ** 2));
    if (deg > 71) { const side = (((lo * 180) / Math.PI) % 60) - 30, edge = (13.2 * Math.cos(Math.PI / 6)) / Math.cos((side * Math.PI) / 180), d = 90 - deg - edge; tone = Math.abs(d) < 1 ? 1 : d < 0 ? (90 - deg < 3 ? 0.4 : -0.75) : tone; }
    c.add(...add(P, add(scale(axis, sl * PR * FLAT), scale(about(lo), co * PR))), ...norm(add(scale(axis, sl / FLAT), scale(about(lo), co))), clamp(tone, -1, 1), 0.3, 0);
  }

  // ---- the rings, to their real proportions: dim C, bright B, the Cassini Division, A with its Encke Gap, thin F
  // Dots sit on ringlets, evenly spaced on each, so they stay even however long the rings turn.
  c.motion(9);
  c.group('Saturn’s rings', 'Mostly water ice, from dust grains to pieces the size of a house. Wider than two thirds of the way to the Moon, and in most places only about 10 meters thick.', [1.4, 1.75, 2.1].flatMap((r) => Array.from({ length: 34 }, (_, i) => ringAt(r, ((i + r) / 34) * TAU))));
  const glow = (r) => { // how bright the real rings are, by distance from Saturn's centre in planet radii
    const w = Math.sin(r * 190) * 0.5 + Math.sin(r * 83 + 1) * 0.5;
    if (r < 1.239) return 0;
    if (r < 1.527) return Math.abs(r - 1.452) < 0.008 ? 0 : 0.16 + 0.07 * w + 0.1 * (r - 1.239);
    if (r < 1.951) return clamp(0.72 + 0.75 * (r - 1.6) + 0.17 * w, 0.5, 1);
    if (r < 2.027) return r < 1.96 ? 0 : 0.1;
    if (r < 2.269) return Math.abs(r - 2.214) < 0.009 ? 0 : 0.6 + 0.06 * w - 0.25 * (r - 2.027);
    return 0;
  };
  const lets = [], RINGLETS = 78;
  for (let k = 0; k < RINGLETS; k++) { const r = 1.239 + ((k + 0.5) / RINGLETS) * 1.03, g = glow(r); if (g > 0) lets.push([r, g, r * (0.3 + 0.7 * g)]); }
  const lw = lets.reduce((q, l) => q + l[2], 0);
  lets.push([2.326, 0.3, (lw * 330) / 11100]);
  for (const [r, g, w] of lets) { const m = Math.round((11100 * w) / lw), a0 = rand() * TAU; for (let i = 0; i < m; i++) { const a = a0 + ((i + (rand() - 0.5) * 0.5) / m) * TAU; c.add(...ringAt(r, a), ...axis, clamp(g * 2.1 - 1.15, -1, 0.95), 0.5, 0); } }

  // ---- seven moons. Their order, their sizes next to each other and their speeds next to the rings' are the real
  // ones. Real distances would put Titan far off the screen, so the orbits are drawn closer in, all by the same rule.
  // [name, distance in Saturn radii, radius in km, where it starts, what to say]
  const MOONS = [
    ['Mimas', 3.08, 198, 0.55, '396 km wide. One crater, Herschel, is a third as wide as the whole moon. Goes round in 23 hours.'],
    ['Enceladus', 3.95, 252, 3.5, '504 km wide, with an ocean under its ice. Geysers at its south pole spray out the ice that makes Saturn’s faint E ring.'],
    ['Tethys', 4.89, 531, 5.35, '1,062 km wide and almost pure water ice, with a canyon that runs most of the way around it.'],
    ['Dione', 6.26, 561, 2.5, '1,123 km wide, crossed by bright cliffs of ice hundreds of meters high.'],
    ['Rhea', 8.74, 764, 1.35, '1,527 km wide: Saturn’s second-largest moon, a cratered ball of ice and rock. Goes round in 4.5 days.'],
    ['Titan', 20.3, 2575, 0.12, '5,150 km wide, bigger than Mercury, with a thick orange haze and lakes of liquid methane. Voyager 1’s path close past it is what sent the ship up and out of the plane of the planets.'],
    ['Iapetus', 59.1, 735, 4.45, '1,470 km wide. One side is as dark as coal, the other as bright as snow. Its orbit is tilted, and takes 79 days.'],
  ];
  const near = (r) => 2.27 * Math.pow(r / 2.27, 0.215);
  for (const [name, dist, km, a0, say] of MOONS) {
    const R = near(dist) * PR, r = (km / 60268) * PR * 2, up = name === 'Iapetus' ? 0.22 : 0, O = add(add(P, scale(about(a0), R * (up ? 0.94 : 1))), scale(axis, up));
    c.motion(12, 0.8 * Math.pow(dist / 1.5, -1.5));
    c.group(name, say);
    for (let i = 0, m = name === 'Titan' ? 300 : Math.round(26 + r * 3600); i < m; i++) { // Iapetus: its leading side is the dark one
      const y = 1 - (2 * (i + 0.5)) / m, q = Math.sqrt(1 - y * y), a = i * GOLD, n = [q * Math.cos(a), y, q * Math.sin(a)], lead = dotp(n, add(scale(p1, -Math.sin(a0)), scale(p2, Math.cos(a0))));
      c.add(...add(O, scale(n, r)), ...n, name === 'Iapetus' && lead > 0.1 ? -1 : 0.6, 1, name === 'Titan' ? 5 : 0);
    }
    if (name === 'Titan') for (let i = 0; i < 110; i++) { const a = rand() * TAU, y = rand() * 2 - 1, q = Math.sqrt(1 - y * y), n = [q * Math.cos(a), y, q * Math.sin(a)]; c.add(...add(O, scale(n, r * 1.16)), ...n, 0, 0.22, 5); }
    if (name === 'Enceladus') for (let i = 0; i < 70; i++) { const h = rand(), a = rand() * TAU; c.add(...add(O, add(scale(axis, -r - 0.04 * h), scale(about(a), 0.012 * h * Math.sqrt(rand())))), ...home, 0.4, 0.5 * (1 - h) + 0.08, 0); }
    if (up) continue;
    c.mg = 0; // the orbit: brightest just behind the moon, so it shows which way it is going
    for (let i = 0, m = name === 'Enceladus' ? 460 : Math.round(150 * R); i < m; i++) {
      const u = (i + 0.5) / m, back = 0.05 + u * (TAU - 0.1), w = name === 'Enceladus' ? (rand() + rand() - 1) * 0.05 : 0;
      c.add(...add(ringAt(near(dist), a0 - back), add(scale(about(a0 - back), w), scale(axis, w * 0.3 * (rand() - 0.5)))), ...axis, -0.2, 0.1 + 0.4 * Math.exp(-back * 1.5), 0);
    }
  }

  // ---- real small bodies, drawn close up as they drift past: two of Saturn's outer moons, two that orbit the Sun just
  // beyond it, and four small inner moons. sx: their real proportions. pits: how cratered. wall: a ridge round the waist.
  const ROCKS = [
    { at: [-1.2, -0.72, 0.45], r: 0.1, sx: [1.3, 0.96, 0.75], pits: 16, name: 'Hyperion', say: 'A moon of Saturn about 270 km wide, so light and so full of craters that it looks like a sponge. It tumbles with no fixed length of day.' },
    { at: [1.42, 0.98, 0.0], r: 0.075, sx: [1.02, 1, 0.95], pits: 9, name: 'Phoebe', say: 'A captured moon, 213 km wide, that goes round Saturn backwards.' },
    { at: [0.62, -1.06, 0.4], r: 0.062, sx: [1.15, 0.95, 0.85], pits: 6, name: 'Chiron', say: 'An icy body on its own path round the Sun, mostly between Saturn and Uranus. Found in 1977, the year Voyager 1 launched.' },
    { at: [-0.62, -1.02, 0.2], r: 0.05, sx: [1.15, 1.05, 0.8], pits: 5, rings: true, name: 'Chariklo', say: 'About 250 km wide, orbiting the Sun between Saturn and Uranus. It has two thin rings of its own, found in 2013.' },
    { at: [0.2, 1.08, 0.1], r: 0.052, sx: [1.13, 1.03, 0.85], pits: 7, name: 'Janus', say: 'A small inner moon that shares its orbit with Epimetheus. Every four years, the two swap places.' },
    { at: [0.52, 0.98, 0.05], r: 0.036, sx: [1.12, 0.98, 0.91], pits: 6, name: 'Epimetheus', say: 'It shares its orbit with Janus. Every four years, the two swap places.' },
    { at: [1.66, -0.62, 0.0], r: 0.034, sx: [1.2, 0.72, 1.1], pits: 2, wall: 0.5, name: 'Pan', say: 'It keeps the Encke Gap in Saturn’s outer ring clear. Ring dust piled up round its waist makes it look like ravioli.' },
    { at: [-1.62, 0.02, -0.2], r: 0.026, sx: [1.2, 0.95, 0.85], pits: 4, name: 'Siarnaq', say: 'One of the small captured moons on wide, tilted orbits that make up most of Saturn’s more than 270.' },
  ];
  const A2 = ROCKS.reduce((q, k) => q + k.r ** 1.5, 0);
  for (const { at: [x, y, z], r: r0, sx, pits, wall, rings, name, say } of ROCKS) {
    const O = body('drift', [x, y, z], { dir: norm(add(scale(home, 0.9), [(rand() - 0.5) * 0.5, (rand() - 0.5) * 0.4, -0.45])), len: 0.7 + rand() * 0.4, speed: 0.012 + rand() * 0.01, start: 0.34 + rand() * 0.3, rock: true, axis: norm(rings || wall ? [0.25, 0.9, 0.35] : [rand() - 0.5, rand() - 0.5, rand() - 0.5]), turn: (0.3 + rand() * 0.4) * (rand() < 0.5 ? -1 : 1) });
    c.group(name, say);
    const w = Array.from({ length: 6 }, (_, k) => [norm([rand() - 0.5, rand() - 0.5, rand() - 0.5]), 1.5 + k * 0.9, rand() * 6, (wall ? 0.05 : 0.11) / (1 + k * 0.55)]);
    const cr = Array.from({ length: pits }, () => [norm([rand() - 0.5, rand() - 0.5, rand() - 0.5]), 0.2 + rand() * (pits > 12 ? 0.22 : 0.3)]);
    const R = (n) => { let q = 1 + (wall ? wall * Math.exp(-((n[1] / 0.2) ** 2)) : 0); for (const [d, f, ph, a] of w) q += a * Math.sin(f * 2 * dotp(n, d) + ph); for (const [d, k] of cr) { const e = Math.acos(clamp(dotp(n, d), -1, 1)) / k; if (e < 1.4) q += e < 1 ? -0.32 * k * (1 - e * e) : 0.05 * (1.4 - e); } return q; };
    const at3 = (n) => { const q = R(n) * r0; return [n[0] * q * sx[0], n[1] * q * sx[1], n[2] * q * sx[2]]; };
    for (let i = 0, m = Math.round((3000 * r0 ** 1.5) / A2); i < m; i++) {
      const u = 1 - (2 * (i + 0.5)) / m, a = i * GOLD, q = Math.sqrt(1 - u * u), n = [q * Math.cos(a), q * Math.sin(a), u];
      const t1 = norm(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), t2 = cross(n, t1), p = at3(n);
      const nn = norm(cross(sub(at3(norm(add(n, scale(t1, 0.05)))), p), sub(at3(norm(add(n, scale(t2, 0.05)))), p)));
      let rim = 0;
      for (const [d, k] of cr) { const e = Math.acos(clamp(dotp(n, d), -1, 1)) / k; rim = Math.max(rim, Math.exp(-(((e - 1) / 0.16) ** 2))); if (e < 0.85) rim = Math.min(rim, 0) - 0.4; }
      c.add(...add(O, p), ...(dotp(nn, n) < 0 ? scale(nn, -1) : nn), clamp(rim, -0.8, 1), 0.25, 0);
    }
    if (rings) { const e = norm([0.25, 0.9, 0.35]), u1 = norm(cross(e, [0, 0, 1])), u2 = cross(e, u1); for (const [q, m] of [[3.1, 150], [3.35, 60]]) for (let i = 0; i < m; i++) { const a = ((i + 0.5) / m) * TAU; c.add(...add(O, add(scale(u1, q * r0 * 0.82 * Math.cos(a)), scale(u2, q * r0 * 0.82 * Math.sin(a)))), ...home, 0.2, 0.3, 0); } }
  }

  // ---- Earth, and the signal on its way there
  const L = 1.0, E = body('earth', add(V, scale(home, L)));
  c.group('Earth', 'A radio signal takes about 24 hours to get from here to Voyager 1');
  sphere(c, rand, E, 0.012, 260, 2, 1);
  c.motion(0);
  c.group('Radio signal', 'It travels at the speed of light, and still needs a full day to get home');
  for (let i = 0; i < 1550; i++) {
    const h = Math.pow(rand(), 0.8), a = rand() * TAU, r = (0.03 + 0.08 * Math.sin(Math.PI * Math.min(1, h * 1.02))) * (rand() < 0.5 ? 1 : Math.sqrt(rand())) * (h > 0.85 ? 1 - ((h - 0.85) / 0.15) * 0.75 : 1), q = 0.5 * K + h * (L - 0.5 * K - 0.015);
    c.motion(11, h);
    c.add(...add(V, add(scale(home, q - r * r * 2.2), add(scale(e1, r * Math.cos(a)), scale(e2, r * Math.sin(a))))), ...home, 0.3, 0.4, 4);
  }

  // ---- stars
  c.mg = 0;
  if (c.left < 500) throw new Error(`Only ${c.left} dots left for the stars`);
  while (c.left > 0) {
    const a = rand() * TAU, r = Math.sqrt(rand());
    c.motion(10, rand());
    c.add(1.75 * r * Math.cos(a), 1.35 * r * Math.sin(a), -2.1 + rand() * 0.8, 0, 0, 1, rand() < 0.1 ? 1 : 0, rand() ** 3, 0);
  }
  const res = c.finish(rand);
  res.space = { bodies, home, planet: [...P, PR], axis, dish: [K * bowl(dishR), K * dishR] };
  res.reach = { low: -1.32, far: 1.75 }; // where the caption goes: the rocks and booms never hang lower for long
  return res;
}
