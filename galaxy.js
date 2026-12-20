// The Milky Way behind the intro: a soft band of light with dark dust lanes (a canvas texture),
// plus about 22,000 star dots that thin out where the dust is. Drawn in screen space behind the shapes.
// Its centre is the black hole mark, as Sagittarius A* is the Milky Way's: the bulge glows around it,
// and light passing close to the hole is bent outward (gravitational lensing), leaving a dark shadow.
// Galaxy coordinates: centred on the hole, in units of half the screen height.

const GW = 3.0, GH = 1.7; // the texture covers u in [-GW, GW], v in [-GH, GH]

// value noise + fBm (deterministic, so the stars and the glow agree on where the dust is)
function hash(x, y) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, oct = 5) {
  let s = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += amp * noise(x * f, y * f); f *= 2.03; amp *= 0.5; }
  return s / (1 - Math.pow(0.5, oct));
}

// The band runs from lower left to upper right, under the name and over the tagline; the bright core sits upper right.
const ANG = Math.atan(0.5), CA = Math.cos(ANG), SA = Math.sin(ANG);
const CORE = 0;
export function galaxyAt(u, v) {
  const s = u * CA + v * SA;                 // along the band
  const d = -u * SA + v * CA;                // across it
  const d0 = d - 0.09 * (fbm(s * 0.7 + 3.1, 1.7, 3) - 0.5) * 2;
  const near = Math.exp(-((s - CORE) ** 2) / 0.6);
  const w = 0.12 + 0.15 * near;
  const band = Math.exp(-((d0 / w) ** 2));
  const halo = Math.exp(-((d0 / (w * 3.2)) ** 2));
  const core = Math.exp(-((s - CORE) ** 2) / 0.22 - (d0 * d0) / 0.06);
  const clump = fbm(s * 3.2 + 11, d * 7.5 + 5, 5);
  // the Great Rift: a dark lane just off the centre line, ragged and broken
  const laneC = 0.025 + 0.05 * (fbm(s * 1.6 + 40, 2.2, 3) - 0.5);
  const lane = Math.exp(-(((d0 - laneC) / (0.03 + 0.025 * near)) ** 2)) * Math.min(1, Math.max(0, (fbm(s * 2.4 + 7, d * 3 + 9, 4) - 0.32) * 2.6));
  const patch = Math.min(1, Math.max(0, (fbm(s * 5 + 20, d * 11 + 3, 5) - 0.56) * 4)) * band;
  const dust = Math.min(1, 0.9 * lane + 0.55 * patch);
  const glow = (band * (0.35 + 0.85 * clump) + halo * 0.16 + core * 0.75) * (1 - 0.9 * dust);
  return { glow, dust, band, core, near };
}

// Filled a few rows at a time (see run() below), so building it never stalls the page.
function* makeTexture(THREE, out) {
  const W = 480, h = Math.round((W * GH) / GW);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = h;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(W, h), px = img.data;
  // moss band, cream core, sage at the edges (the page palette)
  for (let y = 0; y < h; y++) {
    const v = (1 - (2 * (y + 0.5)) / h) * GH;
    for (let x = 0; x < W; x++) {
      const u = (2 * (x + 0.5) / W - 1) * GW;
      const g = galaxyAt(u, v);
      const warm = Math.min(1, g.core * 1.4 + g.band * 0.25);
      const edge = Math.max(0, 1 - g.band) * 0.6;
      let r = 0.79 + (0.94 - 0.79) * warm, gg = 0.83 + (0.9 - 0.83) * warm, b = 0.72 + (0.78 - 0.72) * warm;
      r = r * (1 - edge) + 0.5 * edge; gg = gg * (1 - edge) + 0.66 * edge; b = b * (1 - edge) + 0.64 * edge;
      const k = Math.min(1, g.glow * 0.23);
      const i = (y * W + x) * 4;
      px[i] = r * k * 255; px[i + 1] = gg * k * 255; px[i + 2] = b * k * 255; px[i + 3] = 255;
    }
    yield;
  }
  ctx.putImageData(img, 0, 0);
  out.image = cv;
  out.needsUpdate = true;
}

// Shared: screen (NDC) -> galaxy coordinates, centred on the hole and turned by uRot (steeper on phones).
const toGal = /* glsl */ `
  uniform float uAspect, uRot, uR; uniform vec2 uHole, uOff;
  vec2 toGal(vec2 ndc) {
    vec2 p = vec2(ndc.x * uAspect, ndc.y) - uHole;
    float c = cos(uRot), s = sin(uRot);
    return vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
  }
  vec2 fromGal(vec2 g) {
    float c = cos(uRot), s = sin(uRot);
    vec2 p = vec2(c * g.x - s * g.y, s * g.x + c * g.y) + uHole;
    return vec2(p.x / uAspect, p.y);
  }
`;
const glowVertex = /* glsl */ `
  varying vec2 vNdc;
  void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
const glowFragment = /* glsl */ `
  ${toGal}
  uniform sampler2D uTex; uniform float uOn;
  varying vec2 vNdc;
  void main() {
    vec2 th = toGal(vNdc);                       // where we look, relative to the hole
    float r = length(th), RE = uR * 1.3;          // Einstein radius, just outside the photon ring
    // Thin-lens mapping: light seen at th came from the source point th - RE^2 th / |th|^2.
    vec2 src = th - RE * RE * th / max(r * r, 1e-5) - uOff * 0.4;
    vec2 uv = vec2(src.x / ${GW.toFixed(2)}, src.y / ${GH.toFixed(2)}) * 0.5 + 0.5;
    vec3 c = texture2D(uTex, uv).rgb;
    float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
    // edges of the texture fade out; the shadow is black; a thin lensed ring hugs the photon ring
    c *= inside * smoothstep(0.0, 0.08, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)));
    c *= smoothstep(uR * 0.9, uR * 1.05, r);
    c *= 1.0 + 0.35 * exp(-pow((r - RE) / (0.12 * uR), 2.0));
    gl_FragColor = vec4(c * uOn, 1.0);
  }
`;
const starVertex = /* glsl */ `
  ${toGal}
  uniform float uAnim, uOn, uPx;
  attribute vec3 aStar;                          // brightness, depth (parallax), twinkle seed
  attribute vec3 aCol;
  varying vec3 vC; varying float vSpike;
  void main() {
    vec2 g = position.xy + uOff * (0.25 + aStar.y);
    // Lensing: each star appears pushed out from the hole (the brighter, outer image of the thin-lens equation).
    float b0 = length(g), RE = uR * 1.3;
    float th = 0.5 * (b0 + sqrt(b0 * b0 + 4.0 * RE * RE));
    vec2 img = g * th / max(b0, 1e-5);
    gl_Position = vec4(fromGal(img), 0.0, 1.0);
    float mag = clamp(pow(th, 4.0) / max(pow(th, 4.0) - pow(RE, 4.0), 1e-4), 1.0, 3.0); // lensing brightens stars near the ring
    float tw = 0.78 + 0.22 * sin(uAnim * (0.6 + aStar.z * 2.2) + aStar.z * 91.0);
    float b = aStar.x;
    gl_PointSize = uPx * (1.1 + 4.2 * b * b);
    vC = aCol * (0.22 + 1.5 * b) * tw * mag * uOn;
    vSpike = smoothstep(0.75, 1.0, b);
  }
`;
const starFragment = /* glsl */ `
  varying vec3 vC; varying float vSpike;
  void main() {
    vec2 q = gl_PointCoord - 0.5;
    float r2 = dot(q, q);
    if (r2 > 0.25) discard;
    float a = exp(-r2 * 60.0) + 0.22 * exp(-r2 * 12.0);
    // the brightest stars get faint four-point diffraction spikes
    a += vSpike * 0.5 * (exp(-abs(q.x) * 70.0) + exp(-abs(q.y) * 70.0)) * (1.0 - smoothstep(0.0, 0.25, r2));
    gl_FragColor = vec4(vC * a, 1.0);
  }
`;

// Builds the layer. Returns { scene, camera, update(dt, ndc, aspect, visible), resize(px) }.
export function makeGalaxy(THREE, dpr, U) {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  const add = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending };
  const GU = { uAspect: { value: 1 }, uOff: { value: new THREE.Vector2() }, uOn: { value: 0 }, uAnim: U.uAnim, uPx: { value: dpr },
    uHole: { value: new THREE.Vector2() }, uR: { value: 0.1 }, uRot: { value: 0 } };

  const tex = new THREE.Texture();
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { ...GU, uTex: { value: tex } }, vertexShader: glowVertex, fragmentShader: glowFragment, ...add,
  }));
  quad.frustumCulled = false;
  scene.add(quad);

  // stars: 40% scattered across the sky, 60% in the band (denser toward the core), fewer where the dust is
  const NS = 22000, pos = new Float32Array(NS * 3), st = new Float32Array(NS * 3), col = new Float32Array(NS * 3);
  let rs = 20261219;
  const rnd = () => { rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0; return rs / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
  const palette = [[0.94, 0.9, 0.78], [0.79, 0.83, 0.72], [0.5, 0.66, 0.64], [0.98, 0.96, 0.9]];
  const geo = new THREE.BufferGeometry();
  function* makeStars() {
  for (let n = 0; n < NS; ) {
    let u, v;
    if (rnd() < 0.3) { u = (rnd() * 2 - 1) * GW; v = (rnd() * 2 - 1) * GH; }
    else {
      const s = rnd() < 0.3 ? CORE + gauss() * 0.5 : (rnd() * 2 - 1) * 3.3, d = gauss() * (0.12 + 0.14 * Math.exp(-((s - CORE) ** 2) / 0.6));
      u = s * CA - d * SA; v = s * SA + d * CA;
    }
    if (Math.abs(u) > GW || Math.abs(v) > GH) continue;
    const g = galaxyAt(u, v);
    if (rnd() < g.dust * 0.85) continue;
    const b = Math.pow(rnd(), 7) * (0.7 + 0.3 * rnd()) + (g.band > 0.3 ? 0.04 : 0);
    pos[n * 3] = u; pos[n * 3 + 1] = v;
    st[n * 3] = Math.min(1, b); st[n * 3 + 1] = rnd() * 0.8; st[n * 3 + 2] = rnd();
    const c = palette[rnd() < 0.06 ? 3 : rnd() < 0.55 ? 1 : rnd() < 0.6 ? 0 : 2];
    col.set(c, n * 3);
    n++;
    if (n % 400 === 0) yield;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aStar', new THREE.BufferAttribute(st, 3));
  geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  }
  const stars = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: GU, vertexShader: starVertex, fragmentShader: starFragment, ...add }));
  stars.frustumCulled = false;
  scene.add(stars);

  // Build the glow and the stars in ~8 ms slices between frames; the sky fades in once both exist.
  let ready = false;
  const jobs = [makeTexture(THREE, tex), makeStars()];
  stars.visible = false;
  (function run() {
    const end = performance.now() + 8;
    while (jobs.length && performance.now() < end) if (jobs[0].next().done) jobs.shift();
    if (jobs.length) setTimeout(run, 0);
    else { ready = true; stars.visible = true; }
  })();

  const off = new THREE.Vector2();
  return {
    scene, camera,
    get on() { return GU.uOn.value; },
    // visible: fade in on the intro, out elsewhere. The sky drifts a little against the pointer (parallax).
    // hole: the mark's centre (galaxy units) and its photon-ring radius; rot turns the band (steeper on phones).
    update(k, kOff, ndc, aspect, visible, hx, hy, hr, rot) {
      GU.uAspect.value = Math.max(aspect, 0.3);
      GU.uHole.value.set(hx, hy); GU.uR.value = hr; GU.uRot.value = rot;
      GU.uOn.value += ((visible && ready ? 1 : 0) - GU.uOn.value) * k;
      off.set(-ndc.x * 0.018, -ndc.y * 0.018);
      GU.uOff.value.lerp(off, kOff);
    },
    pixelRatio(px) { GU.uPx.value = px; },
  };
}
