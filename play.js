// Small responses in the page itself (dot view only): numbers count up as they arrive.
const page = document.querySelector('.page');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const plain = () => page.dataset.mode === 'plain';

// ---------- numbers count up, once ----------
// The real value is always in the HTML; only the digits are replaced while it runs, and it ends on the original text.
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
  const t0 = performance.now(), ms = 900;
  let done = false;
  const finish = () => { done = true; node.data = full; removeEventListener('beforeprint', finish); };
  addEventListener('beforeprint', finish);
  const step = (now) => {
    if (done) return;
    const t = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - t, 3);
    if (t >= 1 || plain()) return finish();
    node.data = m[1] + fmt(start + (end - start) * e) + m[3];
    requestAnimationFrame(step);
  };
  step(t0);
}
if (!reduce && 'IntersectionObserver' in window) {
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    if (!plain()) countUp(e.target);
  }), { rootMargin: '0px 0px -12% 0px', threshold: 1 });
  document.querySelectorAll('.stats dd').forEach((d) => io.observe(d));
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
