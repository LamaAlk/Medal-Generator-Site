// خريطة الطاولة: رسم أبيض شفاف للقطع بأماكنها الحقيقية، وإطار يبين وين الشاشة وينسحب يمين ويسار
const LEN = 2.2, K = 100 / LEN, n = v => +v.toFixed(2), NS = 'http://www.w3.org/2000/svg';
const R = (x, y, w, h, r = 0) => `<rect x="${n(x * K)}" y="${n(y * K)}" width="${n(w * K)}" height="${n(h * K)}" rx="${n(r * K)}"/>`, L = d => `<path d="${d.replace(/-?\d*\.\d+|-?\d+/g, v => n(v * K))}"/>`, C = (x, y, r) => `<circle cx="${n(x * K)}" cy="${n(y * K)}" r="${n(r * K)}"/>`;
const TOP = { typewriter: R(-.158, -.075, .316, .216, .03) + R(-.085, -.16, .17, .085) + L('M-.18 -.075L.18 -.075M-.1 .03L.1 .03M-.1 .085L.1 .085'), lamp: C(0, 0, .094) + R(-.14, -.02, .28, .1, .03), phone: L('M-.075 -.075L.075 -.075L.095 .111L-.095 .111Z') + R(-.12, -.099, .24, .045, .022) + C(0, .03, .058), ipad: R(-.0892, -.1238, .1785, .2476, .0125) };
// من قدّام: صفر الارتفاع سطح الطاولة، وفوق سالب
const FRONT = { typewriter: L('M-.16 0L-.16 -.11L-.12 -.15L.12 -.15L.16 -.11L.16 0') + L('M-.09 -.15L-.09 -.34L.09 -.34L.09 -.15'), lamp: L('M-.09 0L-.05 -.05L.05 -.05L.09 0M0 -.05L.02 -.32') + R(-.13, -.38, .3, .07, .02), phone: L('M-.09 0L-.06 -.1L.06 -.1L.09 0') + R(-.11, -.15, .22, .04, .02), ipad: '' };
export function makeMap({ MID, BOARD, views, state, things, books, onX, onView, onWall }) {
  const el = document.createElement('div'); el.id = 'mini'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'خريطة الطاولة');
  const chev = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, btn = (l, s) => `<button aria-label="${l}" title="${l}">${s}</button>`, dots = views.slice(0, -1), last = views.at(-1);
  el.innerHTML = `<output></output><svg class="m" viewBox="0 0 100 40" aria-hidden="true"><g></g><rect rx="3.4"/></svg><div>${btn('الحائط، زاوية 0', chev('M4 16l8-8 8 8'))}${dots.map(v => btn('زاوية ' + v.deg, '<i></i>')).join('')}${btn('زاوية ' + last.deg, chev('M4 8l8 8 8-8'))}</div>`; document.body.append(el);
  const out = el.querySelector('output'), svg = el.querySelector('.m'), g = svg.querySelector('g'), box = svg.lastElementChild, bs = [...el.querySelectorAll('button')], X = x => (x - MID) * K + 50, Z = z => z * K + 20, Y = y => 37 - y * K;
  let sA = '', sB = '', shut = 0, d = null, beat = 0;
  const open = on => { clearTimeout(shut); if (on) el.classList.add('big'); else shut = setTimeout(() => el.classList.remove('big'), 350); };
  function tick() { const s = state(), w = s.wall;
    if (beat++ % 8 === 0) { const T = things(), B = books(), k = w + JSON.stringify([T, B]); if (k !== sA) { sA = k; const at = (x, y, r, q) => `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(-r * 57.29578)})">${q}</g>`;
      g.innerHTML = w ? `<g transform="translate(50 37)">` + R(BOARD.x - MID - BOARD.w / 2, -BOARD.y - BOARD.h / 2, BOARD.w, BOARD.h) + '</g>' + T.map(t => at(X(t.x), Y(0), 0, FRONT[t.name] ?? '')).join('') : T.map(t => at(X(t.x), Z(t.z), t.r, TOP[t.name] ?? '')).join('') + B.map(b => at(X(b.x), Z(b.z), b.r, R(-.075, -.105, b.open ? .3 : .15, .21, .01))).join(''); } }
    const a = Math.max(.8, X(s.x0)), b = Math.min(99.2, X(s.x1)), t = Math.max(.8, w ? Y(s.y1) : Z(s.z0)), u = Math.min(39.2, w ? Y(s.y0) : Z(s.z1)), k = [a, b, t, u].map(v => v.toFixed(1)).join() + s.pct + s.view + w; if (k === sB) return; sB = k;
    box.setAttribute('x', n(a)); box.setAttribute('width', n(Math.max(4, b - a))); box.setAttribute('y', n(t)); box.setAttribute('height', n(Math.max(4, u - t))); out.textContent = s.pct + '%';
    bs.forEach((q, i) => q.setAttribute('aria-pressed', i ? !w && s.view === i - 1 : w)); }
  svg.onpointerdown = e => { e.preventDefault(); svg.setPointerCapture(e.pointerId); open(true); d = { x: e.clientX, m: 0 }; };
  svg.onpointermove = e => { if (!d) return; const q = e.clientX - d.x; d.x = e.clientX; d.m += Math.abs(q); onX(q / svg.getBoundingClientRect().width * LEN, true); };
  svg.onpointerup = svg.onpointercancel = e => { if (d && d.m < 3 && e.type === 'pointerup') { const r = svg.getBoundingClientRect(); onX((e.clientX - r.left) / r.width * LEN - LEN / 2 + MID); } d = null; if (e.pointerType !== 'mouse') { clearTimeout(shut); shut = setTimeout(() => el.classList.remove('big'), 2500); } };
  // الأداة 20 بكسل وتكبر وقت الاستعمال فقط: أول لمسة على الأزرار تكبّرها، والثانية تختار
  let ready = true; const col = el.lastElementChild; col.addEventListener('pointerdown', e => { ready = e.pointerType === 'mouse' || el.classList.contains('big'); open(true); clearTimeout(shut); if (e.pointerType !== 'mouse') shut = setTimeout(() => el.classList.remove('big'), 2500); }, true);
  bs.forEach((q, i) => q.onclick = e => { if (!ready && e.detail) return; i ? onView(i - 1) : onWall(); });
  el.onpointerenter = e => e.pointerType === 'mouse' && open(true); el.onpointerleave = e => e.pointerType === 'mouse' && !d && open(false); el.onfocusin = e => e.target.matches(':focus-visible') && open(true); el.onfocusout = () => open(false);
  return { tick, el };
}
