// Every shape on the page is generated here, in the browser: no 3D model is downloaded.
// Each builder draws BUILD points, then keeps an even random N of them (so every shape keeps its
// proportions), each with a normal and an info vector
// (ridge, thin, part, 0). Parts: 0 body, 2 accent (catches the glint), 3 bright frame or rim, 4 sage,
// 6.x a dot that orbits at radius (part - 6) * 4 (the shader turns it; see main.js).

// One dot for every line of checker-verified Lean in the 15 accepted proofs.
export const N = 39605;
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
    this.info = new Float32Array(n * 4);
  }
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
    this.nrm[i * 3] = nx / l;
    this.nrm[i * 3 + 1] = ny / l;
    this.nrm[i * 3 + 2] = nz / l;
    this.info[i * 4] = clamp(ridge, -1, 1);
    this.info[i * 4 + 1] = clamp(thin, 0, 1);
    this.info[i * 4 + 2] = part;
  }
  transform(m) {
    for (const arr of [this.pos, this.nrm]) {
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
    let { pos, nrm, info } = this;
    // Shuffle, so dot i of one shape flies to a random place in the next one, then keep the first N.
    for (let i = this.cap - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      for (let c = 0; c < 3; c++) {
        let t = pos[i * 3 + c]; pos[i * 3 + c] = pos[j * 3 + c]; pos[j * 3 + c] = t;
        t = nrm[i * 3 + c]; nrm[i * 3 + c] = nrm[j * 3 + c]; nrm[j * 3 + c] = t;
      }
      for (let c = 0; c < 4; c++) {
        const t = info[i * 4 + c]; info[i * 4 + c] = info[j * 4 + c]; info[j * 4 + c] = t;
      }
    }
    pos = pos.slice(0, N * 3); nrm = nrm.slice(0, N * 3); info = info.slice(0, N * 4);
    // Local density (dots per 0.04 x 0.04 cell, seen from the front, in 66k-dot units so the shader's
    // thresholds hold). The shader dims crowded areas so nothing burns out under additive blending.
    const CELL = 0.04, K = BUILD / N;
    const key = (i) => Math.floor(pos[i * 3] / CELL) * 100003 + Math.floor(pos[i * 3 + 1] / CELL);
    const counts = new Map();
    for (let i = 0; i < N; i++) {
      const k = key(i);
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    for (let i = 0; i < N; i++) info[i * 4 + 3] = counts.get(key(i)) * K;
    let accentMin = Infinity, accentMax = -Infinity;
    for (let i = 0; i < N; i++) {
      if (info[i * 4 + 2] >= 2) {
        accentMin = Math.min(accentMin, pos[i * 3]);
        accentMax = Math.max(accentMax, pos[i * 3]);
      }
    }
    return { pos, nrm, info, accentMin, accentMax };
  }
}


// Radius of the bead ring in world units. index.html sizes the loader ring from the same value.
export const MARK_R = window.dotLoader?.mark.R ?? 1.25;

// ---------- 1: a phone showing the Campus Nutrition "Today" screen ----------


// ---------- 2: a baseball with its seam and 108 stitches ----------


// ---------- 3: the ∀ ("for all") with an end-of-proof ∎ ----------


// ---------- shared pieces: the bead ring, spheres, thin tubes ----------

function beadRing(c, rand, R, per = 170, br = 0.027, tilt = 0) {
  const ct = Math.cos(tilt), st = Math.sin(tilt);
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2 - Math.PI / 2;
    const cx = R * Math.cos(a), cy0 = -R * Math.sin(a);
    const cy = cy0 * ct, cz = cy0 * st; // tilt about x
    for (let k = 0; k < per; k++) {
      const u = rand() * 2 - 1, ph = rand() * Math.PI * 2, q = Math.sqrt(1 - u * u);
      const n = [q * Math.cos(ph), q * Math.sin(ph), u];
      c.add(cx + n[0] * br, cy + n[1] * br, cz + n[2] * br, n[0], n[1], n[2], 0.35, 0.1, 3);
    }
  }
}
function sphere(c, rand, p, r, count, part = 0, ridge = 0.3) {
  for (let k = 0; k < count; k++) {
    const u = rand() * 2 - 1, ph = rand() * Math.PI * 2, q = Math.sqrt(1 - u * u);
    const n = [q * Math.cos(ph), q * Math.sin(ph), u];
    c.add(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r, n[0], n[1], n[2], ridge, 0, part);
  }
}


const RING_DOTS = 96 * 150;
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
  const R = 1.18, tilt = 1.2, tube = 0.016;
  const orbit = (k, u) => {
    // a circle tilted away from the viewer, then turned by k * 60° about the view axis
    const a = u * Math.PI * 2, x = Math.cos(a) * R, y0 = Math.sin(a) * R;
    const p = [x, y0 * Math.cos(tilt), y0 * Math.sin(tilt)];
    const r = (k * Math.PI) / 3 + Math.PI / 2, cr = Math.cos(r), sr = Math.sin(r);
    return [p[0] * cr - p[1] * sr, p[0] * sr + p[1] * cr, p[2]];
  };
  // nucleus: protons (cream) and neutrons (sage) packed in a small cluster
  const nuc = [[0, 0, 0.1], [0.1, 0.05, 0.02], [-0.09, 0.06, 0.03], [0.02, -0.1, 0.04], [0.06, 0.1, -0.07], [-0.07, -0.07, -0.05], [0.1, -0.05, -0.06], [-0.1, 0.02, -0.1], [0, 0.02, -0.13]];
  nuc.forEach((p, i) => sphere(c, rand, p, 0.085, 1500, i % 2 ? 4 : 0, 0.55));
  // electrons, one per orbit, at different phases
  [0.08, 0.42, 0.74].forEach((u, k) => sphere(c, rand, orbit(k, u), 0.07, 2600, 2, 0.6));
  // orbits
  const per = Math.floor(c.left / 3);
  for (let k = 0; k < 3; k++) {
    const n = k === 2 ? c.left : per;
    for (let i = 0; i < n; i++) {
      const u = rand(), p = orbit(k, u), q = orbit(k, u + 0.001);
      tubeDot(c, p, norm(sub(q, p)), tube * (0.6 + 0.4 * Math.sqrt(rand())), rand, 0.35, 0.3, 0, 0.6);
    }
  }
  c.transform(rotMat(0.12, -0.25, 0));
  return c.finish(rand);
}

// ---------- 0: the mark: a black hole inside the loader's ring of beads ----------

const ORB = (r) => 6 + r / 4; // part code for a dot that orbits at radius r

// A turning accretion disk (inner gas orbits fastest, as Kepler says), the photon ring, and the
// far side of the disk, bent by gravity over the top of the shadow and under it. The shader adds
// Doppler beaming: gas moving toward the viewer glows brighter.
export function buildMark(seed = 7) {
  const rand = mulberry32(seed);
  const c = new Cloud(BUILD);
  const m = rotMat(0.2, 0, 0.12), rin = 0.44, rout = 1.12;
  const spots = Array.from({ length: 46 }, () => [rin + rand() * (rout - rin), rand() * Math.PI * 2, 0.4 + rand() * 0.6]);
  const DISK = 34000;
  let made = 0;
  while (made < DISK) {
    const r = rin + (rout - rin) * Math.pow(rand(), 1.7), ph = rand() * Math.PI * 2;
    let hot = 0;
    for (const [sr, sp, w] of spots) {
      let d = Math.abs(ph - sp); d = Math.min(d, Math.PI * 2 - d);
      hot = Math.max(hot, w * Math.exp(-((r - sr) ** 2) / 0.0012 - (r * d) ** 2 / 0.02));
    }
    if (rand() > 0.3 + 0.7 * hot) continue;
    const t = (r - rin) / (rout - rin);
    c.add(r * Math.cos(ph), (rand() - 0.5) * 0.012 * (1 + t), -r * Math.sin(ph), 0, 1, 0.2, 0.9 - 1.3 * t, 0.25, ORB(r));
    made++;
  }
  for (let k = 0; k < 3000; k++) { // a thin, hot inner rim
    const r = rin + Math.pow(rand(), 2) * 0.05, ph = rand() * Math.PI * 2;
    c.add(r * Math.cos(ph), (rand() - 0.5) * 0.006, -r * Math.sin(ph), 0, 1, 0.2, 1, 0.1, ORB(r));
  }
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
  ring(2800, 0.334, 0.339, 0, Math.PI * 2, 2, 1, 0.1);
  ring(1600, 0.31, 0.333, 0, Math.PI * 2, 0, -0.7, 0.9); // a faint glow just inside
  ring(2000, 0.36, 0.4, Math.PI + 0.3, Math.PI * 2 - 0.3, 0, -0.1, 0.5);
  ring(c.left - RING_DOTS, 0.355, 0.5, 0.08, Math.PI - 0.08, 0, 0.3, 0.45);
  beadRing(c, rand, MARK_R, 150);
  const res = c.finish(rand);
  res.fx = { center: applyM(m, [0, 0, 0]), axis: applyM(m, [0, 1, 0]), omega: 0.55, r0: 0.5 };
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
export function buildRain(seed = 61) {
  const rand = mulberry32(seed);
  const c = new Cloud(BUILD);
  const W = 4.4, H = 3.4, PX = 0.0145;
  const cellW = PX * 6.6, cellH = PX * 8.4;
  const cols = Math.floor(W / cellW), rows = Math.floor(H / cellH);
  const lit = [];
  for (let ci = 0; ci < cols; ci++) {
    if (rand() < 0.35) continue; // many columns stay empty
    const colSeed = rand() * 0.98, z = (rand() - 0.5) * 0.9;
    const runs = 1 + (rand() < 0.35 ? 1 : 0);
    for (let r = 0; r < runs; r++) {
      const len = 3 + Math.floor(rand() * 10), start = Math.floor(rand() * (rows - len));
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
  return c.finish(rand);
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
  // ring[0] = O5, ring[1..5] = C1..C5. Substituents up (+y) or down.
  const atoms = [], bonds = [];
  ring.forEach((p, i) => { atoms.push([p, i === 0 ? 'O' : 'C']); bonds.push([p, ring[(i + 1) % 6]]); });
  const out = (p, s) => { const d = norm([p[0], 0, p[2]]); return add(p, [d[0] * 0.16, s * 0.42, d[2] * 0.16]); };
  const oh = (p, s) => { const o = out(p, s); atoms.push([o, 'O']); bonds.push([p, o]); const h = add(o, [o[0] * 0.25, s * 0.16, o[2] * 0.25]); atoms.push([h, 'H']); bonds.push([o, h]); };
  const hh = (p, s) => { const h = out(p, s * 0.7); atoms.push([h, 'H']); bonds.push([p, h]); };
  oh(ring[1], 1); hh(ring[1], -1);   // C1: beta OH up
  oh(ring[2], -1); hh(ring[2], 1);  // C2
  oh(ring[3], 1); hh(ring[3], -1);  // C3
  oh(ring[4], -1); hh(ring[4], 1);  // C4
  const c6 = out(ring[5], 1); atoms.push([c6, 'C']); bonds.push([ring[5], c6]); hh(ring[5], -1);
  const o6 = add(c6, [0.28, 0.24, 0]); atoms.push([o6, 'O']); bonds.push([c6, o6]);
  const h6 = add(o6, [0.17, 0.08, 0]); atoms.push([h6, 'H']); bonds.push([o6, h6]);
  for (const [p, el] of atoms) {
    if (el === 'C') sphere(c, rand, p, 0.115, 2300, 0, 0.55);
    else if (el === 'O') sphere(c, rand, p, 0.125, 2500, 4, 0.55);
    else sphere(c, rand, p, 0.06, 700, 2, 0.6);
  }
  const per = Math.floor(c.left / bonds.length);
  bonds.forEach(([a, b], i) => seg(c, rand, a, b, i === bonds.length - 1 ? c.left : per, 0.022, 0, 0.35, 0.3));
  c.transform(rotMat(0.62, 0.35, 0.08));
  for (let i = 0; i < c.n * 3; i++) c.pos[i] *= 1.45;
  for (let i = 0; i < c.n; i++) { c.pos[i * 3] -= 0.05; c.pos[i * 3 + 1] -= 0.1; }
  return c.finish(rand);
}


function ballInto(c, rand, ctr, Rr, count, rot) {
  const a = 0.7, b = 0.3, k2 = 2 * Math.sqrt(a * b);
  const seam = (t) => [a * Math.cos(t) + b * Math.cos(3 * t), a * Math.sin(t) - b * Math.sin(3 * t), k2 * Math.sin(2 * t)];
  const ns = Math.floor(count * 0.28);
  for (let i = 0; i < count; i++) {
    let q;
    if (i < ns) { const t = rand() * Math.PI * 2, p = seam(t), T = norm(sub(seam(t + 1e-3), p)), B = norm(cross(p, T)); q = norm(add(p, scale(B, (rand() < 0.5 ? 1 : -1) * (0.07 + rand() * 0.03)))); }
    else { const z = rand() * 2 - 1, ph = rand() * Math.PI * 2, r = Math.sqrt(1 - z * z); q = [r * Math.cos(ph), r * Math.sin(ph), z]; }
    q = applyM(rot, q);
    c.add(ctr[0] + q[0] * Rr, ctr[1] + q[1] * Rr, ctr[2] + q[2] * Rr, q[0], q[1], q[2], i < ns ? 0.9 : -0.5, i < ns ? 0.35 : 0, i < ns ? 3 : 0);
  }
}

// Baseball Trends: the Magnus effect. A spinning ball, airflow streamlines bending around it, spin and lift arrows.
export function buildMagnus(seed = 83) {
  const rand = mulberry32(seed);
  const c = new Cloud(BUILD);
  const a = 0.5, U = 1, G = -2.2;
  ballInto(c, rand, [0, 0, 0], a * 0.98, 16000, rotMat(0.4, 0.6, 0.3));
  const vel = (x, y) => { const r2 = x * x + y * y, r4 = r2 * r2; return [U * (1 - (a * a * (x * x - y * y)) / r4) + (G * y) / (2 * Math.PI * r2), (-U * 2 * a * a * x * y) / r4 - (G * x) / (2 * Math.PI * r2)]; };
  const lines = [];
  for (const y0 of [-1.0, -0.78, -0.56, -0.36, -0.18, 0.18, 0.36, 0.56, 0.78, 1.0]) {
    let x = -1.6, y = y0; const pts = [[x, y, 0]];
    for (let s = 0; s < 4000 && x < 1.6; s++) { const [u, v] = vel(x, y), m = Math.hypot(u, v) || 1; x += (u / m) * 0.004; y += (v / m) * 0.004; if (Math.hypot(x, y) < a * 1.04) break; if (s % 6 === 0) pts.push([x, y, 0]); }
    if (pts.length > 4) lines.push(pts);
  }
  // spin arrow (arc in front of the ball) and lift arrow
  const arc = []; for (let i = 0; i <= 40; i++) { const t = 2.2 - (i / 40) * 2.0; arc.push([0.68 * Math.cos(t), 0.68 * Math.sin(t), 0.25]); }
  poly(c, rand, arc, 2200, 0.016, 2, 0.6, 0.3);
  const e = arc[arc.length - 1], d = norm(sub(e, arc[arc.length - 3]));
  const side = norm(cross(d, [0, 0, 1]));
  seg(c, rand, e, add(e, add(scale(d, -0.1), scale(side, 0.07))), 300, 0.014, 2);
  seg(c, rand, e, add(e, add(scale(d, -0.1), scale(side, -0.07))), 300, 0.014, 2);
  seg(c, rand, [0, 0.58, 0], [0, 1.12, 0], 1400, 0.018, 4, 0.6, 0.3);
  seg(c, rand, [0, 1.16, 0], [-0.07, 1.04, 0], 250, 0.014, 4); seg(c, rand, [0, 1.16, 0], [0.07, 1.04, 0], 250, 0.014, 4);
  const per = Math.floor(c.left / lines.length);
  lines.forEach((pts, i) => poly(c, rand, pts, i === lines.length - 1 ? c.left : per, 0.008, 3, 0.3, 0.3));
  c.transform(rotMat(0.15, -0.35, 0));
  return c.finish(rand);
}


// Left to Solve: a trefoil knot, the simplest knot that cannot be untied.
export function buildTrefoil(seed = 139) {
  const rand = mulberry32(seed);
  const c = new Cloud(BUILD);
  const K = (t) => [(Math.sin(t) + 2 * Math.sin(2 * t)) * 0.36, (Math.cos(t) - 2 * Math.cos(2 * t)) * 0.36, -Math.sin(3 * t) * 0.36];
  while (c.left > 0) { const t = rand() * Math.PI * 2, p = K(t), d = norm(sub(K(t + 1e-3), p)); tubeDot(c, p, d, 0.13, rand, rand() < 0.12 ? 0.8 : -0.1, 0, rand() < 0.08 ? 3 : 0, 0); }
  c.transform(rotMat(0.3, 0.2, 0));
  return c.finish(rand);
}


