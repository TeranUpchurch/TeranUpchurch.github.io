// Flow: the whole page scrolls as one smooth, weighted surface. Mouse wheels and trackpads set where
// the page is heading, and a critically damped spring carries it there. The spring keeps its speed
// when the destination changes (another wheel notch, or gravity taking over), so there is never a
// stop-start: wheel steps, the glide and the pull into a section are one continuous motion.
// Touch screens keep their own native scrolling, untouched: no gravity after the finger lifts. Space, Page Up/Down, Home, End
// and the arrow keys ride the same spring, so a key press is one motion too. The scrollbar and find-in-page work as usual.
// Off in Plain view and for reduced motion.
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const page = document.querySelector('.page');
const root = document.documentElement;
const off = () => reduce.matches || page.dataset.mode === 'plain' || root.classList.contains('exploring');
const maxY = () => root.scrollHeight - innerHeight;
const clamp = (v) => Math.max(0, Math.min(maxY(), v));

let touching = false; // the last input was a finger
let target = scrollY, current = scrollY, vel = 0, omega = 9, raf = 0, last = 0, written = -1, dir = 1, idle = 0;

// Gravity: when the reader eases off near the start of a section, the page draws them the rest of the
// way in, and not before: a short look past the end of a section is left alone. Only section tops within reach pull, so the middle of a long section is never disturbed.
const scenes = [...document.querySelectorAll('section.scene')];
const REACH = 0.32, FREE = 0.24; // screens from a section's start where the pull begins; how far past a section one can roam freely
function wellFor(y) {
  const vh = innerHeight;
  let best = null;
  for (const s of scenes) {
    const d = s.getBoundingClientRect().top + scrollY - y; // section top relative to where we're headed
    // Mostly ahead in the direction of travel; only a section start just behind (a slight overshoot) pulls back.
    const near = dir > 0 ? d > -0.03 * vh && d < REACH * vh : d < 0.03 * vh && d > -REACH * vh;
    if (near && (best === null || Math.abs(d) < Math.abs(best))) best = d;
  }
  return best === null ? null : y + best;
}
// At rest between two sections, the dots are halfway between shapes. Carry on to the section ahead, slowly
// (or stay put if the reader has only peeked past the section they are on).
function betweenFor(y) {
  const vh = innerHeight;
  for (let i = 1; i < scenes.length; i++) {
    const p = scenes[i - 1].getBoundingClientRect(), hi = scenes[i].getBoundingClientRect().top + scrollY;
    const lo = p.top + scrollY + Math.max(0, p.height - vh);
    if (y <= lo + 2 || y >= hi - 2) continue;
    const f = (y - lo) / (hi - lo);
    return dir > 0 ? (f > FREE ? hi : null) : (f < 1 - FREE ? lo : null);
  }
  return null;
}
// Someone moving through the links with Tab must keep seeing the one they are on.
function hidesFocus(y) {
  const el = document.activeElement;
  if (!el || el === document.body || !el.matches(':focus-visible')) return false;
  const b = el.getBoundingClientRect(), top = b.top + scrollY - y;
  if (getComputedStyle(el).position === 'fixed' || el.closest('.topbar, .index, .logo')) return false;
  return b.bottom > 0 && b.top < innerHeight && (top < 60 || top + b.height > innerHeight - 10);
}
function pull() {
  if (off() || touching || held || !document.hasFocus() || !getSelection().isCollapsed) return; // (find-in-page has the focus while it scrolls)
  const y = raf ? target : scrollY;
  const w = wellFor(y);
  if (w !== null && hidesFocus(w)) return;
  if (w !== null && Math.abs(w - y) > 2) return go(w);
  // Farther out, wait a moment first: someone may be playing with the scroll.
  clearTimeout(idle);
  idle = setTimeout(() => { if (off() || touching || held) return; const b = betweenFor(raf ? target : scrollY); if (b !== null && !hidesFocus(b) && Math.abs(b - scrollY) > 2) go(b, 5.2); }, 620);
}

function frame(now) {
  const dt = Math.min(0.15, (now - (last || now)) / 1000 || 1 / 60);
  last = now;
  // Critically damped spring, in small steps so it takes the same time at any frame rate, slow computers included.
  const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
  for (let i = 0; i < n; i++) {
    vel += (omega * omega * (target - current) - 2 * omega * vel) * h;
    current += vel * h;
  }
  if (Math.abs(target - current) < 0.4 && Math.abs(vel) < 8) { current = target; vel = 0; }
  scrollTo({ top: current, behavior: 'instant' });
  written = scrollY;
  if (current !== target || vel) raf = requestAnimationFrame(frame);
  else { raf = 0; last = 0; root.classList.remove('flowing'); }
}
function go(y, w = 9) {
  target = clamp(y);
  omega = w;
  if (!raf) { current = scrollY; vel = 0; last = 0; root.classList.add('flowing'); raf = requestAnimationFrame(frame); }
}
function stop() {
  if (raf) cancelAnimationFrame(raf);
  raf = 0; last = 0; vel = 0; target = current = scrollY; root.classList.remove('flowing');
}

// Is this wheel event meant for an inner scroller (a code block, a wide diagram)?
function innerScroller(el, dy) {
  for (; el && el !== document.body; el = el.parentElement) {
    const s = getComputedStyle(el);
    if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight) {
      if ((dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) || (dy < 0 && el.scrollTop > 0)) return true;
    }
  }
  return false;
}

addEventListener('wheel', (e) => {
  if (off() || e.ctrlKey || e.defaultPrevented || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  if (innerScroller(e.target, e.deltaY)) return;
  e.preventDefault();
  touching = false;
  const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1;
  dir = e.deltaY > 0 ? 1 : -1;
  go((raf ? target : scrollY) + e.deltaY * unit);
  clearTimeout(idle);
  idle = setTimeout(pull, 190); // the wheel has gone quiet: gravity takes over mid-glide, without a pause
}, { passive: false });

// Anything else that moves the page (keys, scrollbar, touch, find) takes over cleanly.
let lastNative = scrollY, tabUntil = 0;
addEventListener('scroll', () => {
  if (Math.abs(scrollY - written) <= 1) return; // our own motion
  if (Math.abs(scrollY - lastNative) > 1) dir = scrollY > lastNative ? 1 : -1;
  lastNative = scrollY;
  // Touch, keys and the scrollbar: pull once their own motion has come to rest.
  if (!raf) { clearTimeout(idle); idle = setTimeout(pull, 'onscrollend' in window ? 450 : 200); }
  if (raf && Math.abs(scrollY - current) > 2) { if (performance.now() > tabUntil) stop(); } // (after Tab, the next frame puts it right)
  else if (!raf) target = current = scrollY;
}, { passive: true });
addEventListener('touchstart', () => { touching = true; clearTimeout(idle); if (raf) stop(); }, { passive: true });
let held = false; // a finger, a drag or the scrollbar is still holding the page
addEventListener('pointerdown', (e) => {
  held = true;
  if (e.pointerType !== 'mouse') return;
  touching = false;
  // Taking the scrollbar or the wheel button takes over. Any other click lets the page finish its glide.
  if (e.clientX >= root.clientWidth || e.button === 1) { clearTimeout(idle); if (raf) stop(); }
}, { passive: true });
const release = () => { if (held && !touching) { clearTimeout(idle); idle = setTimeout(pull, 400); } held = false; };
for (const ev of ['pointerup', 'pointercancel', 'touchend', 'blur']) addEventListener(ev, release, { passive: true });

// ---------- keys ----------
// Space and Page Up/Down go to the next thing to read: the rest of a section that is taller than the screen,
// otherwise the next section. They never aim between two sections, where the dots are halfway between shapes.
function nextStop(y, d) {
  const vh = innerHeight, S = scenes.map((s) => { const b = s.getBoundingClientRect(), top = b.top + scrollY; return { top, end: Math.min(maxY(), top + Math.max(0, b.height - vh)) }; });
  let i = 0;
  while (i + 1 < S.length && S[i + 1].top <= y + 3) i++;
  const s = S[i], step = 0.86 * vh, some = 0.12 * vh; // less than this left to see isn't worth a stop
  if (d > 0) {
    if (s.end - y > some) return Math.min(y + step, s.end);
    return i + 1 < S.length ? S[i + 1].top : maxY();
  }
  if (y > s.end + 3) return s.end - s.top > some ? s.end : s.top; // coming back from between two sections
  if (y - s.top > 3) return Math.max(y - step, s.top);
  if (!i) return 0;
  return S[i - 1].end - S[i - 1].top > some ? S[i - 1].end : S[i - 1].top;
}
addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || off()) return;
  const el = e.target, space = e.key === ' ';
  if (el.closest && el.closest('input, textarea, select, [contenteditable]')) return;
  if (space && el.closest && el.closest('button, summary, [role="button"]')) return; // Space presses these
  const d = e.key === 'PageDown' || (space && !e.shiftKey) || e.key === 'ArrowDown' || e.key === 'End' ? 1
    : e.key === 'PageUp' || space || e.key === 'ArrowUp' || e.key === 'Home' ? -1 : 0;
  if (!d || (e.shiftKey && !space)) return; // Shift with an arrow or Home/End extends a text selection
  e.preventDefault();
  touching = false; dir = d;
  clearTimeout(idle);
  const y = raf ? target : scrollY;
  if (e.key.startsWith('Arrow')) { go(y + d * (e.repeat ? 46 : 72), 11); idle = setTimeout(pull, 320); return; }
  if (e.repeat && raf && Math.abs(target - current) > innerHeight * 0.5) return; // held down: one stop at a time
  const to = clamp(e.key === 'Home' ? 0 : e.key === 'End' ? maxY() : nextStop(y, d));
  // Home and End go straight to that section's shape instead of flashing through the others on the way.
  if (e.key === 'Home' || e.key === 'End') { const n = e.key === 'Home' ? 0 : scenes.length - 1; setTimeout(() => dispatchEvent(new CustomEvent('sectionjump', { detail: { scene: n, y: to } })), 0); }
  go(to, 6.4);
});

// Tab: the browser jumps to a link that is out of view. Flow there instead, and come to rest on its section.
let tabFrom = -1;
addEventListener('keydown', (e) => { tabFrom = e.key === 'Tab' && !off() ? scrollY : -1; if (tabFrom >= 0) { touching = false; clearTimeout(idle); } }, { passive: true });
document.addEventListener('focusin', (e) => {
  if (tabFrom < 0) return;
  const el = e.target, sec = el.closest('section.scene'), from = tabFrom;
  tabFrom = -1;
  if (!sec || el.closest('.index, .topbar, .logo')) return;
  tabUntil = performance.now() + 150;
  let settled = false;
  const settle = () => {
    removeEventListener('scroll', settle);
    if (settled || off() || document.activeElement !== el) return;
    settled = true;
    clearTimeout(idle);
    const b = el.getBoundingClientRect(), y = b.top + scrollY, t = sec.getBoundingClientRect().top + scrollY, vh = innerHeight;
    const fits = y - t > 0 && y + b.height - t < vh - 16;
    const to = clamp(fits ? t : y - vh * 0.5);
    const now = raf ? current : from;
    scrollTo({ top: now, behavior: 'instant' }); // before the browser's own jump is ever drawn
    written = scrollY;
    if (Math.abs(to - now) > 2) { dir = to > now ? 1 : -1; go(to, 6.4); } else if (raf) target = to;
  };
  addEventListener('scroll', settle, { passive: true }); // the browser's jump: undo it in the same frame
  setTimeout(settle, 0);
});

// A reload can bring the page back halfway between two sections: rest on the nearer one, behind the loading screen.
addEventListener('load', () => requestAnimationFrame(() => {
  if (off() || touching || raf || page.dataset.phase === 'ready') return;
  const vh = innerHeight, y = scrollY;
  for (let i = 1; i < scenes.length; i++) {
    const p = scenes[i - 1].getBoundingClientRect(), hi = scenes[i].getBoundingClientRect().top + y, lo = p.top + y + Math.max(0, p.height - vh);
    if (y > lo + 0.1 * vh && y < hi - 2) { scrollTo({ top: y - lo < hi - y ? lo : hi, behavior: 'instant' }); written = target = current = scrollY; return; }
  }
}));

// ---------- a resized window stays on the section it was showing ----------
let spot = null, spotTimer = 0, wide = innerWidth;
const markSpot = () => {
  const y = scrollY;
  for (let i = scenes.length - 1; i >= 0; i--) { const b = scenes[i].getBoundingClientRect(); if (b.top <= 4) { spot = { i, f: Math.abs(b.top) < 5 ? 0 : -b.top / b.height, end: y > maxY() - 4 }; return; } }
};
addEventListener('scroll', () => { clearTimeout(spotTimer); spotTimer = setTimeout(markSpot, 160); }, { passive: true });
setTimeout(markSpot, 600);
addEventListener('resize', () => {
  if (innerWidth === wide && touching) return; // only the address bar moved
  wide = innerWidth;
  if (!spot || off()) return;
  clearTimeout(spotTimer); clearTimeout(idle);
  if (raf) stop();
  const at = spot, keep = () => {
    const b = scenes[at.i].getBoundingClientRect();
    scrollTo({ top: at.end ? maxY() : clamp(b.top + scrollY + at.f * b.height), behavior: 'instant' });
    written = target = current = scrollY;
  };
  keep();
  spotTimer = setTimeout(() => { keep(); setTimeout(markSpot, 60); }, 220); // once more when the text has found its new size
});

// In-page links (the side index, the pill) flow to their section instead of jumping.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || off()) return;
  const el = document.getElementById(a.getAttribute('href').slice(1));
  if (!el) return;
  e.preventDefault();
  history.replaceState(null, '', a.getAttribute('href'));
  const d = Math.abs(el.getBoundingClientRect().top);
  const to = clamp(scrollY + el.getBoundingClientRect().top);
  if (el.dataset.scene) dispatchEvent(new CustomEvent('sectionjump', { detail: { scene: +el.dataset.scene, y: to } }));
  go(to, d > innerHeight * 1.5 ? 5 : 7);
});
