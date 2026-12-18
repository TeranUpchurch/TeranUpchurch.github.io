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

// ---------- glyphs: raster mask -> distance field -> beveled height field ----------

function rasterField(W, H, draw) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.strokeStyle = '#fff';
  draw(g, W, H);
  const px = g.getImageData(0, 0, W, H).data;
  const inside = new Uint8Array(W * H);
  const d = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    inside[i] = px[i * 4 + 3] > 127 ? 1 : 0;
    d[i] = inside[i] ? 1e6 : 0;
  }
  const D2 = Math.SQRT2;
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : d[y * W + x]);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!d[i]) continue;
      d[i] = Math.min(d[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + D2, at(x + 1, y - 1) + D2);
    }
  for (let y = H - 1; y >= 0; y--)
    for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x;
      if (!d[i]) continue;
      d[i] = Math.min(d[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + D2, at(x - 1, y + 1) + D2);
    }
  return { W, H, inside, d };
}

function extrude(cloud, field, count, rand, o) {
  const { W, H, inside, d } = field;
  const { worldW, depth, bevel: B, ox = 0, oy = 0, frontFrac = 0.84, rimFrac = 0.2 } = o;
  const s = worldW / W;
  const z = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    if (!inside[i]) continue;
    const t = Math.min(Math.max(d[i] - 0.5, 0) / B, 1);
    z[i] = depth * (1 - (1 - t) * (1 - t));
  }
  const zAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : z[y * W + x]);

  // Local stroke half-width (max distance nearby): small for hairlines and serifs.
  const R = Math.ceil(B * 0.9);
  const tmp = new Float32Array(W * H), dm = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let m = 0;
      for (let k = -R; k <= R; k++) {
        const xx = x + k;
        if (xx >= 0 && xx < W) m = Math.max(m, d[y * W + xx]);
      }
      tmp[y * W + x] = m;
    }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!inside[y * W + x]) continue;
      let m = 0;
      for (let k = -R; k <= R; k++) {
        const yy = y + k;
        if (yy >= 0 && yy < H) m = Math.max(m, tmp[yy * W + x]);
      }
      dm[y * W + x] = m;
    }

  // Ridge: negative Laplacian of the height field (crests are proud, creases dark).
  const lap = new Float32Array(W * H);
  const list = [];
  const sample = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!inside[i]) continue;
      list.push(i);
      lap[i] = zAt(x + 1, y) + zAt(x - 1, y) + zAt(x, y + 1) + zAt(x, y - 1) - 4 * z[i];
      if (list.length % 7 === 0) sample.push(Math.abs(lap[i]));
    }
  sample.sort((a, b) => a - b);
  const p90 = sample[Math.floor(sample.length * 0.9)] || 1;

  for (let k = 0; k < count; k++) {
    const idx = list[(rand() * list.length) | 0];
    const x0 = idx % W, y0 = (idx / W) | 0;
    const fx = (zAt(x0 + 1, y0) - zAt(x0 - 1, y0)) / (2 * s);
    const fy = -(zAt(x0, y0 + 1) - zAt(x0, y0 - 1)) / (2 * s);
    const wx = (x0 + rand() - W / 2) * s + ox;
    const wy = (H / 2 - (y0 + rand())) * s + oy;
    const ridge = -lap[idx] / p90;
    const thin = (1 - dm[idx] / (B * 0.9)) * 0.9;
    if (rand() < frontFrac) {
      const part = d[idx] < B * rimFrac + 1 ? 3 : 0;
      cloud.add(wx, wy, z[idx], -fx, -fy, 1, ridge, thin, part);
    } else {
      cloud.add(wx, wy, -z[idx], -fx, -fy, -1, ridge, thin, 0);
    }
  }
}

// Radius of the bead ring in world units. index.html sizes the loader ring from the same value.
export const MARK_R = window.dotLoader?.mark.R ?? 1.25;

// ---------- 1: a phone showing the Campus Nutrition "Today" screen ----------

function rrInside(x, y, hw, hh, r) {
  const qx = Math.abs(x) - hw + r, qy = Math.abs(y) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r <= 0;
}

function rrPerim(hw, hh, r, u) {
  const sx = 2 * (hw - r), sy = 2 * (hh - r), arc = (Math.PI * r) / 2;
  let s = u * (2 * sx + 2 * sy + 4 * arc);
  let a;
  if (s < sx) return [-hw + r + s, hh, 0, 1];
  s -= sx;
  if (s < arc) { a = Math.PI / 2 - s / r; return [hw - r + r * Math.cos(a), hh - r + r * Math.sin(a), Math.cos(a), Math.sin(a)]; }
  s -= arc;
  if (s < sy) return [hw, hh - r - s, 1, 0];
  s -= sy;
  if (s < arc) { a = -s / r; return [hw - r + r * Math.cos(a), -hh + r + r * Math.sin(a), Math.cos(a), Math.sin(a)]; }
  s -= arc;
  if (s < sx) return [hw - r - s, -hh, 0, -1];
  s -= sx;
  if (s < arc) { a = -Math.PI / 2 - s / r; return [-hw + r + r * Math.cos(a), -hh + r + r * Math.sin(a), Math.cos(a), Math.sin(a)]; }
  s -= arc;
  if (s < sy) return [-hw, -hh + r + s, -1, 0];
  s -= sy;
  a = Math.PI - s / r;
  return [-hw + r + r * Math.cos(a), hh - r + r * Math.sin(a), Math.cos(a), Math.sin(a)];
}

export function buildPhone(seed = 11) {
  const rand = mulberry32(seed);
  const c = new Cloud(BUILD);
  const hw = 0.68, hh = 1.36, zf = 0.08, R = 0.22;
  const sw = hw - 0.06, sh = hh - 0.06, sr = R - 0.05;
  const zu = zf + 0.008;

  const fillRect = (n, cx, cy, w, h, z, part, ridge = 0.6, thin = 0.1) => {
    for (let k = 0; k < n; k++) c.add(cx + (rand() - 0.5) * w, cy + (rand() - 0.5) * h, z, 0, 0, 1, ridge, thin, part);
  };
  const fillDisc = (n, cx, cy, r, z, part, ridge = 0.6) => {
    for (let k = 0; k < n; k++) {
      const a = rand() * Math.PI * 2, rr = r * Math.sqrt(rand());
      c.add(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, z, 0, 0, 1, ridge, 0.15, part);
    }
  };
  const arc = (n, cx, cy, r, th, a0, a1, z, part, ridge = 0.8) => {
    for (let k = 0; k < n; k++) {
      const a = a0 + (a1 - a0) * rand(), rr = r + (rand() - 0.5) * th;
      c.add(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, z, 0, 0, 1, ridge, 0.1, part);
    }
  };
  const outline = (n, cx, cy, w, h, r, th, z, part) => {
    for (let k = 0; k < n; k++) {
      const [x, y, nx, ny] = rrPerim(w / 2, h / 2, r, rand());
      const j = (rand() - 0.5) * th;
      c.add(cx + x + nx * j, cy + y + ny * j, z, 0, 0, 1, 0.7, 0.2, part);
    }
  };

  // Header: leaf logo, app name, sign-in button.
  leafIcon(c, rand, 520, -0.44, 1.12, zu);
  fillRect(420, -0.12, 1.12, 0.38, 0.04, zu, 3);
  for (let k = 0; k < 520; k++) {
    const [x, y] = rrPerim(0.11, 0.035, 0.035, rand());
    const f = Math.sqrt(rand());
    c.add(0.38 + x * f, 1.12 + y * f, zu, 0, 0, 1, 0.6, 0.1, 3);
  }
  // Calories ring: a faint track and a bright 76% progress arc, as on the Today screen.
  arc(2200, 0, 0.5, 0.36, 0.065, 0, Math.PI * 2, zf + 0.003, 4, 0.3);
  arc(5200, 0, 0.5, 0.36, 0.065, Math.PI / 2 - Math.PI * 2 * 0.76, Math.PI / 2, zu, 3);
  fillRect(620, 0, 0.53, 0.2, 0.05, zu, 3);
  fillRect(300, 0, 0.43, 0.14, 0.024, zu, 3);
  // Protein, carbs and fat bars.
  const fills = [0.56, 0.16, 0.18];
  [-0.36, 0, 0.36].forEach((x, i) => {
    fillRect(220, x, 0.03, 0.12, 0.022, zu, 3);
    fillRect(360, x, -0.06, 0.26, 0.03, zf + 0.003, 4, 0.3);
    const f = fills[i];
    fillRect(Math.round(150 + 700 * f), x - 0.13 + 0.13 * f, -0.06, 0.26 * f, 0.03, zu, 3);
  });
  // Two meal cards with a + button each.
  [-0.44, -0.76].forEach((y) => {
    outline(1500, 0, y, 1.06, 0.25, 0.06, 0.012, zu, 3);
    outline(220, 0.4, y, 0.09, 0.09, 0.045, 0.01, zu, 3);
    fillRect(300, -0.22, y + 0.04, 0.4, 0.026, zu, 3);
    fillRect(200, -0.27, y - 0.04, 0.3, 0.02, zu, 3);
  });
  // Bottom navigation and the camera.
  [-0.44, -0.22, 0, 0.22, 0.44].forEach((x, i) => fillDisc(i === 0 ? 320 : 220, x, -1.13, i === 0 ? 0.045 : 0.035, zu, 3));
  fillDisc(120, 0, 1.27, 0.022, zf + 0.002, 0, 0.4);

  // Body: back, rounded sides and the bezel around the screen.
  for (let k = 0; k < 9000; ) {
    const x = (rand() * 2 - 1) * hw, y = (rand() * 2 - 1) * hh;
    if (!rrInside(x, y, hw, hh, R)) continue;
    c.add(x, y, -zf, 0, 0, -1, 0, 0, 0);
    k++;
  }
  for (let k = 0; k < 9000; k++) {
    const [x, y, nx, ny] = rrPerim(hw, hh, R, rand());
    const ez = rand() * 2 - 1;
    const tilt = Math.abs(ez) > 0.7 ? Math.sign(ez) * ((Math.abs(ez) - 0.7) / 0.3) * 1.2 : 0;
    c.add(x, y, ez * zf, nx, ny, tilt, Math.abs(ez) > 0.75 ? 0.7 : 0.1, 0, 0);
  }
  for (let k = 0; k < 5200; ) {
    const x = (rand() * 2 - 1) * hw, y = (rand() * 2 - 1) * hh;
    if (!rrInside(x, y, hw, hh, R) || rrInside(x, y, sw, sh, sr)) continue;
    c.add(x, y, zf, 0, 0, 1, 0.2, 0, 0);
    k++;
  }
  // Glass fills the rest: faint sage lens dots.
  while (c.left > 0) {
    const x = (rand() * 2 - 1) * sw, y = (rand() * 2 - 1) * sh;
    if (!rrInside(x, y, sw, sh, sr)) continue;
    c.add(x, y, zf - 0.004, 0, 0, 1, -0.15, 0, 4);
  }
  c.transform(rotMat(0.06, -0.32, 0.03));
  return c.finish(rand);
}

function leafIcon(c, rand, n, cx, cy, z) {
  // A small two-lobed leaf, like the app's logo.
  for (let k = 0; k < n; ) {
    const u = rand(), v = rand() * 2 - 1;
    const w = 0.045 * Math.pow(Math.sin(Math.PI * u), 0.8);
    if (rand() > w / 0.045) continue;
    const a = 0.8, L = 0.12;
    const lx = (u - 0.5) * L, ly = v * w;
    c.add(cx + lx * Math.cos(a) - ly * Math.sin(a), cy + lx * Math.sin(a) + ly * Math.cos(a), z, 0, 0, 1, Math.abs(v) < 0.12 ? 0.9 : 0.3, 0.3, 2);
    k++;
  }
}

// ---------- 2: a baseball with its seam and 108 stitches ----------

export function buildBaseball(seed = 23) {
  const rand = mulberry32(seed);
  const c = new Cloud(BUILD);
  const Rr = 1.1;
  const a = 0.7, b = 0.3, k2 = 2 * Math.sqrt(a * b);
  const seam = (t) => [a * Math.cos(t) + b * Math.cos(3 * t), a * Math.sin(t) - b * Math.sin(3 * t), k2 * Math.sin(2 * t)];
  const frame = (t) => {
    const p = seam(t);
    const T = norm(sub(seam(t + 1e-3), p));
    const B = norm(cross(p, T));
    return { p, T, B };
  };
  const STITCHES = 108, PER = 120;
  for (let i = 0; i < STITCHES; i++) {
    const { p, T, B } = frame(((i + 0.5) / STITCHES) * Math.PI * 2);
    for (let j = 0; j < PER; j++) {
      const side = j < PER / 2 ? 1 : -1;
      const u = rand();
      const sb = side * (0.085 + (0.012 - 0.085) * u);
      const st = 0.028 * u + (rand() - 0.5) * 0.012;
      const q = norm(add(add(p, scale(B, sb + (rand() - 0.5) * 0.006)), scale(T, st)));
      c.add(q[0] * Rr * 1.02, q[1] * Rr * 1.02, q[2] * Rr * 1.02, q[0], q[1], q[2], 0.9, 0.35, 3);
    }
  }
  for (const side of [1, -1]) {
    for (let k = 0; k < 3600; k++) {
      const { p, B } = frame(rand() * Math.PI * 2);
      const q = norm(add(p, scale(B, side * (0.1 + (rand() - 0.5) * 0.01))));
      c.add(q[0] * Rr * 0.996, q[1] * Rr * 0.996, q[2] * Rr * 0.996, q[0], q[1], q[2], -0.8, 0, 4);
    }
  }
  while (c.left > 0) {
    const z = rand() * 2 - 1, ph = rand() * Math.PI * 2, r = Math.sqrt(1 - z * z);
    const q = [r * Math.cos(ph), r * Math.sin(ph), z];
    // Leather sits darker than the raised stitches.
    c.add(q[0] * Rr, q[1] * Rr, q[2] * Rr, q[0], q[1], q[2], -0.55 + (rand() - 0.5) * 0.2, 0, 0);
  }
  c.transform(rotMat(0.35, 0.5, 0.55));
  return c.finish(rand);
}

// ---------- 3: the ∀ ("for all") with an end-of-proof ∎ ----------

export function buildForall(seed = 31) {
  const rand = mulberry32(seed);
  const c = new Cloud(BUILD);
  const W = 640, H = 640, worldW = 2.9;
  const top = 96, bot = 560, Lx = 150, Rx = 490, C = 320;
  const field = rasterField(W, H, (g) => {
    const line = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
    g.save();
    g.beginPath();
    g.rect(0, top, W, bot - top);
    g.clip();
    g.lineCap = 'butt';
    // Each stroke runs 40 px past the clip at both ends, so the clip cuts them flat.
    const ext = (x0, x1) => (40 * (x1 - x0)) / (bot - top);
    const er = ext(Rx - 4, C + 2), el = ext(Lx + 14, C - 6);
    // A turned upside down: its heavy right stroke becomes the heavy left one.
    g.lineWidth = 22;
    line(Rx - 4 - er, top - 40, C + 2 + er, bot + 40);
    g.lineWidth = 60;
    line(Lx + 14 - el, top - 40, C - 6 + el, bot + 40);
    g.restore();
    const yb = 262, f = (yb - top) / (bot - top);
    g.lineWidth = 20;
    line(Lx + (C - Lx) * f, yb, Rx - (Rx - C) * f, yb);
    g.lineWidth = 16;
    line(Lx - 56, top + 8, Lx + 44, top + 8);
    line(Rx - 76, top + 8, Rx + 36, top + 8);
  });
  const s = worldW / W;
  // ∎ sits at the lower right, like the end of a proof.
  const bx = (Rx - C) * s + 0.25, by = (H / 2 - bot) * s + 0.14, hs = 0.11;
  for (let k = 0; k < 3000; k++) {
    const f = (rand() * 6) | 0, u = rand() * 2 - 1, v = rand() * 2 - 1;
    const axis = f >> 1, sgn = f & 1 ? 1 : -1;
    const p = [0, 0, 0], n = [0, 0, 0];
    p[axis] = sgn;
    n[axis] = sgn;
    p[(axis + 1) % 3] = u;
    p[(axis + 2) % 3] = v;
    const edge = Math.max(Math.abs(u), Math.abs(v)) > 0.85 ? 0.6 : 0;
    c.add(bx + p[0] * hs, by + p[1] * hs, p[2] * hs * 0.6, n[0], n[1], n[2], edge, 0, 4);
  }
  extrude(c, field, c.left, rand, { worldW, depth: 0.15, bevel: 14, oy: 0.03 });
  return c.finish(rand);
}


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
