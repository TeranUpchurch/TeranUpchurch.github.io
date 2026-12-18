// Flow: the whole page scrolls as one smooth, weighted surface. Mouse wheels and trackpads set where
// the page is heading, and it eases there frame by frame, so steps become one continuous glide.
// Touch screens keep their own native momentum. Keyboard, scrollbar and find-in-page work as usual.
// Off in Plain view and for reduced motion.
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const page = document.querySelector('.page');
const root = document.documentElement;
const off = () => reduce.matches || page.dataset.mode === 'plain';
const maxY = () => root.scrollHeight - innerHeight;
const clamp = (v) => Math.max(0, Math.min(maxY(), v));

let target = scrollY, current = scrollY, raf = 0, last = 0, ours = false;

function frame(now) {
  const dt = Math.min(0.05, (now - (last || now)) / 1000 || 1 / 60);
  last = now;
  // Frame-rate independent easing: about 90% of the way in a third of a second.
  current += (target - current) * (1 - Math.exp(-dt * 7));
  if (Math.abs(target - current) < 0.5) current = target;
  ours = true;
  scrollTo({ top: current, behavior: 'instant' });
  if (current !== target) raf = requestAnimationFrame(frame);
  else { raf = 0; last = 0; root.classList.remove('flowing'); }
}
function go(y) {
  target = clamp(y);
  if (!raf) { current = scrollY; last = 0; root.classList.add('flowing'); raf = requestAnimationFrame(frame); }
}
function stop() {
  if (raf) cancelAnimationFrame(raf);
  raf = 0; last = 0; target = current = scrollY; root.classList.remove('flowing');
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
  const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1;
  go((raf ? target : scrollY) + e.deltaY * unit);
}, { passive: false });

// Anything else that moves the page (keys, scrollbar, touch, find) takes over cleanly.
addEventListener('scroll', () => {
  if (ours) { ours = false; return; }
  if (raf && Math.abs(scrollY - current) > 2) stop();
  else if (!raf) target = current = scrollY;
}, { passive: true });
for (const ev of ['touchstart', 'keydown', 'mousedown']) addEventListener(ev, () => raf && stop(), { passive: true });

// In-page links (the side index, the pill) flow to their section instead of jumping.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || off()) return;
  const el = document.getElementById(a.getAttribute('href').slice(1));
  if (!el) return;
  e.preventDefault();
  history.replaceState(null, '', a.getAttribute('href'));
  go(scrollY + el.getBoundingClientRect().top);
});
