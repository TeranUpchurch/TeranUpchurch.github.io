// Where the page is on its way through the shapes. Scrolling from one section to the next carries the dots from
// one shape to the next: this file turns the scroll position into "between scene a and scene b, this far along".
// The caller passes the sections' boxes (already read this frame), so nothing here touches layout.

const clamp01 = (x) => Math.min(1, Math.max(0, x));

// Phones: how far down the screen a shape is (0 top, 1 bottom), from the scroll position alone. It rides up with its
// section to REST, then drifts slowly down behind the text while the section is read, so when the next section comes up
// it is already there to meet it: one unhurried curve, never faster than the page itself.
export const REST = 0.225;       // where a shape sits when its section arrives
const MEET = 0.68, RAIN = 0.5;   // where the drift meets the next section; the code rain fills the screen instead
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
export function phonePath(boxes, vh, intro, count) {
  const top = (i) => boxes[i].top / vh;
  const place = (i) => {
    const t = top(i);
    if (i === 0) { // the black hole starts off with the page, slows, and sinks back a little
      const u = Math.max(0, -t), q = clamp01((u - 0.1) / 0.65);
      return intro - 0.08 * (1 - Math.exp(-u / 0.08)) + 0.14 * q * q * (3 - 2 * q);
    }
    const next = boxes[i + 1] ? top(i + 1) - t : 2, slope = (MEET - REST) / Math.max(0.5, next - (MEET - REST));
    return smax(REST + t, REST - slope * t, 0.06);
  };
  let i = 0;
  while (i < count - 1 && boxes[i + 1] && top(i + 1) <= 0) i++;
  if (i === count - 1) return RAIN;
  if (i === count - 2) { const y = place(i), q = clamp01((0.75 - top(i + 1)) / 0.7); return y + (RAIN - y) * q * q * (3 - 2 * q); }
  return smin(place(i), place(i + 1), 0.1);
}

export function makeJourney(count) {
  const want = { a: 0, b: 0, p: 1 };  // what the scroll position asks for
  const at = { a: 0, b: 0, p: 1 };    // what is drawn: follows, and only changes pair when a shape is whole
  let jump = null;                    // a click on a section link: go straight there, not through every shape
  let started = false;

  // boxes: [{ top, height }] per scene, relative to the viewport. narrow: phones.
  function read(boxes, vh, narrow, y) {
    if (jump) {
      const p = clamp01((y - jump.y0) / (jump.y1 - jump.y0 || 1));
      if (p >= 0.995 || performance.now() > jump.until) jump = null;
      else { want.a = jump.a; want.b = jump.b; want.p = p; return; }
    }
    // The next section's top, in screens, goes from `from` to `to` while its shape forms.
    const end = boxes[count - 1], left = end ? end.top + end.height - vh : 0; // how much page is left to scroll
    for (let i = count - 1; i > 0; i--) {
      const b = boxes[i], prev = boxes[i - 1];
      if (!b || !prev) continue;
      const top = b.top / vh, gap = (b.top - prev.top - prev.height) / vh;
      const from = narrow ? 0.7 : 0.8 + gap, to = Math.max(narrow ? 0.07 : 0.2, // the shape stays whole while someone only peeks past it
        (b.top - left) / vh + 0.03); // the last sections may never reach the top;
      // on phones the text covers the shape until then
      if (top >= from) continue;
      const p = (from - top) / (from - to);
      if (p >= 1) { want.a = want.b = i; want.p = 1; } else { want.a = i - 1; want.b = i; want.p = p; }
      return;
    }
    want.a = want.b = 0; want.p = 1;
  }

  // Follow the scroll. k: how much of the remaining distance to cover this frame; dt in seconds.
  // cap: the most it may change per second (phones: a flick crosses a whole transition in a few frames).
  function step(k, dt, cap = Infinity) {
    if (!started) { started = true; at.a = want.a; at.b = want.b; at.p = want.p; return; }
    // A finished shape can start any transition that leaves from it or arrives at it.
    if (at.a === at.b && want.a !== want.b) {
      if (want.a === at.a) { at.b = want.b; at.p = 0; }
      else if (want.b === at.a) { at.a = want.a; at.p = 1; }
      else { at.b = Math.abs(want.a - at.a) < Math.abs(want.b - at.a) ? want.a : want.b; at.p = 0; }
    } else if (at.a === at.b && want.a === want.b && want.a !== at.a) { at.b = want.a; at.p = 0; }
    if (at.a !== at.b) {
      const same = at.a === want.a && at.b === want.b;
      const goal = same ? want.p : want.a === want.b ? (want.a === at.b ? 1 : want.a === at.a ? 0 : at.p >= 0.5 ? 1 : 0)
        : want.a === at.b || want.b === at.b ? 1 : want.a === at.a || want.b === at.a ? 0 : at.p >= 0.5 ? 1 : 0;
      { const d = (goal - at.p) * k, m = cap * dt; at.p += Math.min(m, Math.max(-m, d)); }
      if (!same) { // the page has moved on: finish this shape quickly, then follow
        const d = goal - at.p, m = Math.max(dt * 2.2, 0);
        at.p = Math.abs(d) <= m ? goal : at.p + Math.sign(d) * m;
      }
      if (at.p < 0.0015 && goal < 0.0015) { at.b = at.a; at.p = 1; }
      else if (at.p > 0.9985 && goal > 0.9985) { at.a = at.b; at.p = 1; }
    }
  }

  return {
    at, want, read, step,
    get whole() { return at.a === at.b; },              // a finished shape, nothing in between
    get scene() { return at.p >= 0.5 ? at.b : at.a; },  // the nearer one
    jumpTo(i, y0, y1) { if (Math.abs(i - this.scene) > 1) jump = { a: this.scene, b: i, y0, y1, until: performance.now() + 4000 }; },
    cancelJump() { jump = null; },
    get jumping() { return !!jump; },
  };
}
