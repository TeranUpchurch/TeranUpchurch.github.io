// Flow: the whole page scrolls as one smooth, weighted surface. Mouse wheels and trackpads set where
// the page is heading, and a critically damped spring carries it there. The spring keeps its speed
// when the destination changes (another wheel notch, or gravity taking over), so there is never a
// stop-start: wheel steps, the glide and the pull into a section are one continuous motion.
// Touch screens keep their own native scrolling, untouched: no gravity after the finger lifts. Keyboard, scrollbar and find-in-page work as usual.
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
function pull() {
  if (off() || touching) return;
  const y = raf ? target : scrollY;
  const w = wellFor(y);
  if (w !== null && Math.abs(w - y) > 2) return go(w);
  // Farther out, wait a moment first: someone may be playing with the scroll.
  clearTimeout(idle);
  idle = setTimeout(() => { if (off() || touching || held) return; const b = betweenFor(raf ? target : scrollY); if (b !== null && Math.abs(b - scrollY) > 2) go(b, 4.2); }, 620);
}

function frame(now) {
  const dt = Math.min(0.05, (now - (last || now)) / 1000 || 1 / 60);
  last = now;
  // Critically damped spring, in small steps so it stays smooth at any frame rate.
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
let lastNative = scrollY;
addEventListener('scroll', () => {
  if (Math.abs(scrollY - written) <= 1) return; // our own motion
  if (Math.abs(scrollY - lastNative) > 1) dir = scrollY > lastNative ? 1 : -1;
  lastNative = scrollY;
  // Touch, keys and the scrollbar: pull once their own motion has come to rest.
  if (!raf) { clearTimeout(idle); idle = setTimeout(() => !held && pull(), 'onscrollend' in window ? 450 : 200); }
  if (raf && Math.abs(scrollY - current) > 2) stop();
  else if (!raf) target = current = scrollY;
}, { passive: true });
addEventListener('touchstart', () => { touching = true; }, { passive: true });
for (const ev of ['keydown', 'mousedown']) addEventListener(ev, () => { touching = false; }, { passive: true });
for (const ev of ['touchstart', 'keydown', 'mousedown']) addEventListener(ev, () => { clearTimeout(idle); if (raf) stop(); }, { passive: true });
let held = false; // a finger or the scrollbar is still holding the page
addEventListener('pointerdown', () => { held = true; }, { passive: true });
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => { held = false; }, { passive: true });
addEventListener('touchend', () => { held = false; }, { passive: true });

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
