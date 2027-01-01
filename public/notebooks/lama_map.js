// خريطة الطاولة: رسم أبيض شفاف للقطع بأماكنها الحقيقية، وإطار يبين وين الشاشة وينسحب يمين ويسار
const LEN = 1.594, K = 100 / 2.2, W0 = 50 - LEN * K / 2, W1 = 50 + LEN * K / 2, n = v => +v.toFixed(2), NS = 'http://www.w3.org/2000/svg';
const R = (x, y, w, h, r = 0) => `<rect x="${n(x * K)}" y="${n(y * K)}" width="${n(w * K)}" height="${n(h * K)}" rx="${n(r * K)}"/>`, L = d => `<path d="${d.replace(/-?\d*\.\d+|-?\d+/g, v => n(v * K))}"/>`, C = (x, y, r) => `<circle cx="${n(x * K)}" cy="${n(y * K)}" r="${n(r * K)}"/>`;
const TOP = { lamp: C(0, 0, .094) + R(-.14, -.02, .28, .1, .03), phone: L('M-.075 -.075L.075 -.075L.095 .111L-.095 .111Z') + R(-.12, -.099, .24, .045, .022) + C(0, .03, .058), ipad: R(-.0892, -.1238, .1785, .2476, .0125) };
// من قدّام: صفر الارتفاع سطح الطاولة، وفوق سالب
const FRONT = { lamp: L('M-.09 0L-.05 -.05L.05 -.05L.09 0M0 -.05L.02 -.32') + R(-.13, -.38, .3, .07, .02), phone: L('M-.09 0L-.06 -.1L.06 -.1L.09 0') + R(-.11, -.15, .22, .04, .02), ipad: '' };
export function makeMap({ host, MID, BOARD, views, state, things, books, onX, onView, onWall }) {
  const el = document.createElement('div'); el.id = 'mini'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'خريطة الطاولة');
  const chev = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, btn = (l, s) => `<button aria-label="${l}" title="${l}">${s}</button>`, dots = views.slice(0, -1), last = views.at(-1);
  el.innerHTML = `<output></output><div>${btn('الحائط، زاوية 0', chev('M4 16l8-8 8 8'))}${dots.map(v => btn('زاوية ' + v.deg, '<i></i>')).join('')}${btn('زاوية ' + last.deg, chev('M4 8l8 8 8-8'))}</div>`; host.prepend(el);
  const bar = document.createElement('div'); bar.id = 'scrub'; bar.setAttribute('role', 'scrollbar'); bar.setAttribute('aria-orientation', 'horizontal'); bar.setAttribute('aria-label', 'تمرير يمين ويسار'); bar.innerHTML = '<i></i>'; host.append(bar); const thumb = bar.firstChild;
  const out = el.querySelector('output'), bs = [...el.querySelectorAll('button')], P = x => Math.min(1, Math.max(0, (x - MID) / LEN + .5));
  let sB = '', d = null;
  function tick() { const s = state(), w = s.wall, a = P(s.x0), b = P(s.x1), k = [a, b].map(v => v.toFixed(4)).join() + s.pct + s.view + w; if (k === sB) return; sB = k;
    thumb.style.left = a * 100 + '%'; thumb.style.width = Math.max(3, (b - a) * 100) + '%'; bar.setAttribute('aria-valuenow', Math.round((a + b) * 50)); out.textContent = s.pct + '%';
    bs.forEach((q, i) => q.setAttribute('aria-pressed', i ? !w && s.view === i - 1 : w)); }
  // السحب نسبي على طول الشريط كله فتطلع الحركة دقيقة، ونقرة على الفاضي تنقلك لمكانها
  bar.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); bar.setPointerCapture(e.pointerId); d = { x: e.clientX, m: 0, on: e.target === thumb }; };
  bar.onpointermove = e => { if (!d) return; const q = e.clientX - d.x; d.x = e.clientX; d.m += Math.abs(q); onX(q / bar.getBoundingClientRect().width * LEN, true); };
  bar.onpointerup = bar.onpointercancel = e => { if (d && !d.on && d.m < 3 && e.type === 'pointerup') { const r = bar.getBoundingClientRect(); onX((e.clientX - r.left) / r.width * LEN - LEN / 2 + MID); } d = null; };
  bs.forEach((q, i) => q.onclick = () => i ? onView(i - 1) : onWall());
  return { tick, el };
}
