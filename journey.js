// Where the page is on its way through the shapes. Scrolling from one section to the next carries the dots from
// one shape to the next: this file turns the scroll position into "between scene a and scene b, this far along".
// The caller passes the sections' boxes (already read this frame), so nothing here touches layout.

const clamp01 = (x) => Math.min(1, Math.max(0, x));

// Phones: where the shape is on screen (0 top, 1 bottom) and how much of it shows, from the scroll position alone.
// It rests near the top above a section's title. While the section is read it is hidden behind the text and drifts
// down to MEET, so in the space before the next section it only ever makes one slow rise, about half as fast as the page.
export const REST = 0.235;
const MEET = 0.5, TURN = 0.7;    // the rise starts when the next section's top is TURN down the screen
const soft = (a, b, x) => { const q = clamp01((x - a) / (b - a)); return q * q * (3 - 2 * q); };
// boxes: [{ top, height, text, end }]: the section, and where its text starts and ends.
export function phoneView(boxes, vh, intro, count) {
  const top = (i) => boxes[i].top / vh;
  let i = 0;
  while (i < count - 1 && top(i + 1) <= TURN) i++;
  const rest = i ? REST : intro, t = top(i);
  let y = MEET;                                             // the code rain stays in the middle
  if (i < count - 1) {
    if (i && t > 0) y = REST + (MEET - REST) * soft(0, TURN, t);
    else { const to = Math.max(0.4, top(i + 1) - t - TURN - 0.15); y = rest + (MEET - rest) * soft(0.2, to, -t); }
  }
  // The whole shape fades as text reaches it, so a title never cuts across it.
  let show = 1;
  for (let j = 0; j < count - 1; j++) {
    const above = boxes[j].text / vh - y, below = y - boxes[j].end / vh;
    show = Math.min(show, Math.max(soft(j ? -0.05 : -0.16, 0.085, above), soft(-0.1, 0.02, below)));
  }
  return { y, show };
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
      const from = 0.8 + gap, to = Math.max(0.2, // the shape stays whole while someone only peeks past it
        (b.top - left) / vh + 0.03); // the last sections may never reach the top;
      if (narrow) { // phones: passing a line starts the change, and it plays to its end by itself (see step)
        const line = Math.max((want.a === want.b && want.a >= i) ? (i === 1 ? 0.54 : 0.62) : (i === 1 ? 0.48 : 0.56), to); // (the galaxy needs its black hole back sooner)
        if (top >= line) continue;
        want.a = want.b = i; want.p = 1;
        return;
      }
      if (top >= from) continue;
      const p = (from - top) / (from - to);
      if (p >= 1) { want.a = want.b = i; want.p = 1; } else { want.a = i - 1; want.b = i; want.p = p; }
      return;
    }
    want.a = want.b = 0; want.p = 1;
  }

  // Follow the scroll. k: how much of the remaining distance to cover this frame; dt in seconds.
  // cap: the most it may change per second. play: phones, seconds a change takes, whatever the scroll's speed.
  function step(k, dt, cap = Infinity, play = 0) {
    if (!started) { started = true; at.a = want.a; at.b = want.b; at.p = want.p; return; }
    // A finished shape can start any transition that leaves from it or arrives at it.
    if (at.a === at.b && want.a !== want.b) {
      if (want.a === at.a) { at.b = want.b; at.p = 0; }
      else if (want.b === at.a) { at.a = want.a; at.p = 1; }
      else { at.b = Math.abs(want.a - at.a) < Math.abs(want.b - at.a) ? want.a : want.b; at.p = 0; }
    } else if (at.a === at.b && want.a === want.b && want.a !== at.a) { at.b = want.a; at.p = 0; }
    if (at.a !== at.b) {
      if (play && !jump) { // on to the wanted shape, quicker if it is a different one again
        const goal = want.a === at.b ? 1 : want.a === at.a ? 0 : at.p >= 0.5 ? 1 : 0;
        const m = dt / (want.a === at.b || want.a === at.a ? play : play * 0.4), d = goal - at.p;
        at.p = Math.abs(d) <= m ? goal : at.p + Math.sign(d) * m;
        if (at.p === 0) { at.b = at.a; at.p = 1; } else if (at.p === 1) at.a = at.b;
        return;
      }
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
    get jumpP() { return jump ? want.p : 1; },
  };
}
