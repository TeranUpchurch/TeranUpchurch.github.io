// Small responses in the page itself (dot view only): numbers count up as they arrive.
const page = document.querySelector('.page');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const plain = () => page.dataset.mode === 'plain';

// ---------- numbers count up, once ----------
// The real value is always in the HTML; only the digits are replaced while it runs, and it ends on the original text.
// countUp puts the starting value in place and returns the function that runs it.
function countUp(el) {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let node = null;
  while (walk.nextNode()) if (/\d/.test(walk.currentNode.data)) { node = walk.currentNode; break; }
  const m = node && node.data.match(/^(\D*)([\d,]*\.?\d+)([\s\S]*)$/);
  if (!m) return;
  const end = parseFloat(m[2].replace(/,/g, '')), dec = (m[2].split('.')[1] || '').length, full = node.data;
  if (end < 2) return;
  const start = m[1].includes('#') ? end * 4 : 0; // a rank climbs down to its place
  const fmt = (v) => { const s = v.toFixed(dec); return m[2].includes(',') ? Number(s).toLocaleString('en-US') : s; };
  let t0 = 0, done = false;
  const finish = () => { done = true; node.data = full; removeEventListener('beforeprint', finish); off.disconnect(); };
  const off = new MutationObserver(() => { if (plain()) finish(); });
  off.observe(page, { attributes: true, attributeFilter: ['data-mode'] });
  addEventListener('beforeprint', finish);
  const step = (now) => {
    if (done) return;
    const t = Math.min(1, Math.max(0, now - t0) / 900), e = 1 - Math.pow(1 - t, 3);
    if (t >= 1) return finish();
    node.data = m[1] + fmt(start + (end - start) * e) + m[3];
    requestAnimationFrame(step);
  };
  node.data = m[1] + fmt(start) + m[3]; // set while still below the screen, so the final number never shows first
  return () => { t0 = performance.now(); step(t0); };
}
if (!reduce && 'IntersectionObserver' in window) {
  const armed = new Map(), nums = document.querySelectorAll('.stats b');
  const near = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    near.unobserve(e.target);
    if (plain() || e.boundingClientRect.top < innerHeight) return; // already on screen, or reached from below: leave it
    const go = countUp(e.target);
    if (go) { armed.set(e.target, go); seen.observe(e.target); }
  }), { rootMargin: '0px 0px 60% 0px' });
  const seen = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    seen.unobserve(e.target);
    armed.get(e.target)();
  }), { rootMargin: '0px 0px -8% 0px', threshold: 0.5 });
  nums.forEach((d) => near.observe(d));
}

// ---------- titles arrive large, then settle ----------
// styles.css scales the title with the scroll; what follows it starts lower by the extra height, so nothing overlaps.
{
  const heads = [...document.querySelectorAll('.scene:not(.intro):not(.colophon) h2')];
  const measure = () => { const hs = heads.map((h) => h.offsetHeight); heads.forEach((h, i) => h.parentElement.style.setProperty('--title-h', hs[i] + 'px')); };
  measure();
  addEventListener('resize', measure);
  if (document.fonts) document.fonts.ready.then(measure);
}

// ---------- evidence that answers when pointed at (mouse, tap or keyboard) ----------
{
  const light = (detail) => dispatchEvent(new CustomEvent('shapelight', { detail }));
  const wire = (el, on, off) => {
    el.tabIndex = 0;
    el.addEventListener('pointerenter', on); el.addEventListener('focus', on);
    el.addEventListener('pointerleave', off); el.addEventListener('blur', off);
  };
  // SLAC: each before/after row lights an electron.
  document.querySelectorAll('#slac .ba-row').forEach((row, i) => { row.classList.add('play-row'); wire(row, () => light({ re: i < 3 ? '^Electron$' : '^Proton', n: i }), () => light({})); });
  // Math: each highlight lights part of the knot.
  document.querySelectorAll('#proofs .highlights li').forEach((li, i) => { li.classList.add('play-row'); wire(li, () => light({ re: ['^Crossing', '^Trefoil', '^A chiral', '^Crossing'][i] }), () => light({})); });
  // Nutrition: a step and its pin on the screenshot light together.
  const pins = document.querySelectorAll('#nutrition .pin');
  document.querySelectorAll('#nutrition .tour-list li').forEach((li, i) => {
    li.classList.add('play-row');
    wire(li, () => pins[i] && pins[i].classList.add('on'), () => pins[i] && pins[i].classList.remove('on'));
    if (pins[i]) { pins[i].addEventListener('pointerenter', () => { li.classList.add('on'); pins[i].classList.add('on'); }); pins[i].addEventListener('pointerleave', () => { li.classList.remove('on'); pins[i].classList.remove('on'); }); }
  });
  // Baseball: a year says what happened, in the chart key's place.
  const key = document.querySelector('#baseball .yr-key');
  if (key) {
    const say = document.createElement('span');
    say.className = 'say';
    key.appendChild(say);
    document.querySelectorAll('#baseball .yrs li').forEach((li) => {
      const year = li.querySelector('.yr-y').firstChild.data.trim(), chance = li.querySelector('.sr').textContent.replace(/\D/g, ''), n = li.querySelector('.yr-n').textContent.trim();
      wire(li, () => { say.textContent = `${year}: ${n} of 100 picks traded, ${chance} by chance`; key.classList.add('saying'); }, () => key.classList.remove('saying'));
    });
  }
}

// ---------- selecting text ----------
// A drag that starts on empty space (between columns, beside the shape) would highlight everything in between.
// So a selection may only start on words, or just beside them.
const nearWords = (e) => {
  const pos = document.caretPositionFromPoint ? document.caretPositionFromPoint(e.clientX, e.clientY) : null;
  const n = pos ? pos.offsetNode : (document.caretRangeFromPoint && document.caretRangeFromPoint(e.clientX, e.clientY) || {}).startContainer;
  if (!n || n.nodeType !== 3 || !n.data.trim()) return false;
  const q = document.createRange();
  q.selectNodeContents(n);
  return [...q.getClientRects()].some((b) => e.clientX > b.left - 22 && e.clientX < b.right + 22 && e.clientY > b.top - 5 && e.clientY < b.bottom + 5);
};
addEventListener('mousedown', (e) => {
  if (e.button || e.shiftKey || e.clientX >= document.documentElement.clientWidth) return;
  if (e.target.closest('a, button, summary, input, textarea, select, [contenteditable], .explore') || nearWords(e)) return;
  e.preventDefault(); // no selection starts here; an earlier one and any focus are let go, as a click elsewhere should
  getSelection().removeAllRanges();
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
});
