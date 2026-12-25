// مخصّص الدفتر: يركّب دفتر جديد من قطع لمى الموجودة (قالب، جلد، حزام وزينته، مشبك، ميدالية، ورق، صور) ويحفظه على الجهاز
import * as THREE from 'three';
import { Notebook } from './lama_books.js?v=7';
import { holed } from './lama_flat.js?v=1';
import { onTexture, drawSheet, drawPhoto, drawNum, insideOf, sheetKey, PW, PH } from '../mastoor-full-view/sheet.js?v=6';
import { pageBoxes, drawBox, weekStats, pageNo, whereText, DIV, RIB, LAST } from '../mastoor-full-view/plan.js?v=1';
import { COVER, markSpread } from '../mastoor-full-view/out.js?v=4';

const BASE = 2, MAX = 3, HOMES = [[.3309, .1226], [-.3309, -.1226], [-.3309, .1226]];
const cl = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ---------- الخيارات ----------
const T = (id, name, img) => ({ id, name, img });
const GROUPS = {
  flap: ['', [T(1, 'بطيّة', 'flap'), T(0, 'بدون طيّة', 'noflap')]],
  skin: ['', [T('j1', 'ديب براون', 'skin_j1'), T('ostrich', 'جلد النعامة', 'skin_ostrich'), T('shader', 'بني سادة', 'skin_shader'), T('croco', 'تمساح أسود', 'skin_croco')]],
  belt: ['نوع الحزام', [T('none', 'بدون'), T('rope', 'خيط', 'belt_rope'), T('rope2', 'خيطين', 'belt_rope2'), T('strap', 'حزام جلد', 'belt_strap')]],
  charm: ['زينة الحزام', [T('none', 'بدون'), T('palm', 'نخلة خضراء', 'charm_palm'), T('swords', 'نخلة وسيفين', 'charm_swords'), T('both', 'الاثنين', 'charm_both')]],
  clip: ['المشبك', [T('none', 'بدون'), T('brass', 'نحاسي', 'clip_brass'), T('gold', 'ذهبي', 'clip_gold')]],
  medal: ['الميدالية', [T('none', 'بدون'), T('falcon', 'الصقر', 'medal_falcon'), T('knight', 'الفارس', 'medal_knight'), T('horse', 'الخيل', 'medal_horse')]],
  rule: ['التسطير', [T('plain', 'سادة', 'rule_plain'), T('lines', 'مسطّر', 'rule_lines'), T('dots', 'نقاط', 'rule_dots'), T('grid', 'مربعات', 'rule_grid')]],
  tone: ['لون الورق', [T('cream', 'كريمي', 'tone_cream'), T('white', 'أبيض', 'tone_white'), T('kraft', 'كرافت', 'tone_kraft')]],
  face: ['وجه الغلاف', [T('none', 'بدون'), T('paper', 'ورقة', 'face_paper'), T('both', 'ورقة وصورة', 'face_both'), T('tape', 'صورة كبيرة', 'face_tape')]],
};
const P = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const STEPS = [
  { id: 'form', name: 'القالب', icon: 'M5 4h9v16H5zM14 6l5 1.5v9L14 18', view: 'book', g: ['flap'], note: 'المقاس 15 × 20 سم. وتقدرين تغيّرين اسم الدفتر من فوق.' },
  { id: 'skin', name: 'الجلد', icon: 'M6 4c2 1.4 3 1 6 1s4 .4 6-1c1.4 2.500 .6 4 1.600 7-1 2-.6 5-1.600 9-3-1.200-3.500-.8-6-.8s-3 0-6 .8c-1-4-.6-7-1.600-9C5.400 8 4.600 6.500 6 4z', view: 'skin', g: ['skin'] },
  { id: 'belt', name: 'الحزام', icon: 'M5 4h14v16H5zM5 10.500h14M5 13.500h14', view: 'belt', g: ['belt', 'charm'] },
  { id: 'metal', name: 'المشبك', icon: 'M7 10h10v3H7zM9.500 10V7a2.500 2.500 0 0 1 5 0v3M8 13v7M16 13v7', view: 'metal', g: ['clip', 'medal'] },
  { id: 'paper', name: 'الورق', icon: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7', view: 'pages', open: 1, g: ['rule', 'tone'] },
  { id: 'photo', name: 'الصور', icon: 'M4 5h16v14H4zM4 16l5-5 4 4 2.500-2.500L20 17M15.500 9h.01', view: 'face', g: ['face'] },
];
const BLANK = { flap: 0, skin: 'j1', belt: 'none', charm: 'none', clip: 'none', medal: 'none', rule: 'plain', tone: 'cream', face: 'none', cover: null, pages: {} };
export const PRESETS = [
  ['الرحّالة', { flap: 1, skin: 'j1', belt: 'rope', clip: 'brass', medal: 'horse', face: 'both', rule: 'dots' }],
  ['النعامة', { flap: 1, skin: 'ostrich', belt: 'rope2', charm: 'palm', clip: 'gold', rule: 'lines' }],
  ['الرسمي', { skin: 'shader', belt: 'strap', charm: 'swords', rule: 'lines', tone: 'white' }],
  ['الفارس', { skin: 'croco', belt: 'rope', clip: 'brass', medal: 'knight', face: 'tape', rule: 'grid' }],
  ['من الصفر', {}],
].map(([name, c]) => ({ name, cfg: { ...BLANK, ...c } }));

const CSS = `
#mk{position:fixed;inset:0 0 0 auto;z-index:6;width:392px;display:flex;flex-direction:column;gap:10px;padding:18px 20px;background:#1d130cf5;color:#f6ead6;direction:rtl;animation:mkin .26s ease-out}@keyframes mkin{from{transform:translateX(30px);opacity:0}}
#mk[hidden],#mk-start[hidden],#mk-bar[hidden],#mk [hidden]{display:none!important}
#mk button,#mk-start button,#mk-bar button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;padding:0}
#mk-start .mk-b{display:flex;gap:8px;justify-content:center}#mk-start .mk-b button{flex:1;max-width:none;min-height:46px;border-radius:23px;padding:0 14px;font-size:15px}#mk svg{width:22px;height:22px;display:block;margin:auto;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
#mk header{display:flex;align-items:center;gap:4px}#mk header button{width:44px;height:44px;border-radius:22px;flex:none}#mk header button:hover{background:#f6ead61f}#mk header button:disabled{opacity:.32;cursor:default;background:none}
#mk-name{flex:1;font:400 34px/1.3 "Lama Hand","IBM Plex Sans Arabic",sans-serif;color:inherit;background:none;border:0;padding:0 2px;outline:none;border-radius:8px}#mk-name:focus-visible{background:#f6ead61a}
#mk nav{display:grid;grid-template-columns:repeat(6,1fr);gap:2px}#mk nav button{padding:7px 0 6px;border-radius:14px;font-size:13px;opacity:.66}#mk nav button:hover{opacity:1}#mk nav button[aria-current]{background:#f6ead6;color:#2a1a10;opacity:1;font-weight:600}
#mk-body{flex:1;min-height:0;overflow:auto;scrollbar-width:none;display:flex;flex-direction:column;gap:6px;padding:4px 0}#mk-body h3{margin:8px 2px 2px;font-size:16px;font-weight:600}#mk-body p{margin:4px 2px;font-size:14px;line-height:1.7;color:#dccbb2}
#mk .mk-g{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}#mk .mk-g.big{grid-template-columns:1fr 1fr;gap:10px}
#mk .mk-g button{border-radius:16px;background:#f6ead614;font-size:13px;line-height:1.35;padding:0 0 8px;display:flex;flex-direction:column;align-items:center;gap:6px;transition:background .15s}
#mk .mk-g button:hover{background:#f6ead62b}#mk .mk-g button[aria-checked=true]{background:#f6ead6;color:#2a1a10;font-weight:600}
#mk .mk-g .im{width:100%;aspect-ratio:1;border-radius:16px;background:center/contain no-repeat;display:grid;place-items:center}#mk .mk-g.big .im{aspect-ratio:1.12}#mk .mk-g .full{background-size:cover}#mk .mk-g.big button{font-size:15px;padding-bottom:10px}
#mk .mk-b{display:flex;gap:8px;flex-wrap:wrap}#mk .mk-b button{flex:1 1 0;min-height:46px;padding:0 10px;border-radius:23px;background:#f6ead61f;font-size:14px;white-space:nowrap}#mk .mk-b button:hover{background:#f6ead63b}#mk .mk-b button[aria-checked=true]{background:#f6ead6;color:#2a1a10}#mk .mk-b .ic{flex:0 0 46px;padding:0}
#mk .mk-pg{display:flex;align-items:center;justify-content:space-between}#mk .mk-pg button{width:44px;height:44px;border-radius:22px;background:#f6ead61f}#mk .mk-pg span{font-variant-numeric:tabular-nums}
#mk footer{display:flex;gap:8px}#mk footer button{min-height:50px;border-radius:25px;padding:0 22px;background:#f6ead61f}#mk footer .main{flex:1;background:#f6ead6;color:#2a1a10;font-weight:600}#mk footer .main:hover{background:#fff}
body.making #pad,body.making #giz,body.making #where,body.making #map,body.making #open-studio,body.making #read,body.making #guide,body.making #ln,body.making #live{display:none!important}
#mk-start{position:fixed;inset:0;z-index:8;display:grid;place-items:center;background:#0008;direction:rtl;color:#f6ead6}#mk-start>div{width:min(980px,calc(100vw - 32px));padding:26px 28px 28px;border-radius:30px;background:#1d130c;animation:rkup .2s ease-out}
#mk-start h2{margin:0;font:400 44px/1.2 "Lama Hand","IBM Plex Sans Arabic",sans-serif}#mk-start p{margin:2px 0 18px;color:#dccbb2}#mk-start .row{display:flex;gap:14px;justify-content:center;flex-wrap:wrap}
#mk-start .row button{flex:1 1 150px;max-width:190px;border-radius:22px;padding:14px 8px 12px;background:#f6ead612;font-size:16px;transition:background .15s}#mk-start .row button:hover{background:#f6ead630}#mk-start img{display:block;height:190px;max-width:100%;object-fit:contain;margin:0 auto 10px;filter:brightness(.95) drop-shadow(8px 6px 9px #0009);transition:transform .2s cubic-bezier(.2,1.3,.5,1)}#mk-start .row button:hover img{transform:translateY(-6px)}
#mk-bar{position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:4;display:flex;gap:8px;direction:rtl}#mk-bar button{min-height:46px;padding:0 20px;border-radius:23px;background:#f6ead6;color:#2a1a10;font-weight:600}
@media(max-width:900px) and (orientation:portrait),(max-width:700px){#mk{inset:auto 0 0 0;width:auto;height:min(48vh,570px);padding:10px 18px 14px;gap:4px}#mk .mk-g .im{aspect-ratio:2.75}#mk .mk-g.big .im{aspect-ratio:3}#mk-start img{height:150px}#mk-start .row button{flex-basis:28%}}
@media(max-height:700px) and (orientation:landscape){#mk .mk-g .im{aspect-ratio:1.35}#mk .mk-g.big .im{aspect-ratio:1.8}#mk{gap:4px;padding:10px 20px}}
@media(prefers-reduced-motion:reduce){#mk,#mk-start>div{animation:none}}
`;

// ---------- الحفظ على الجهاز ----------
const DB = 'lama-mine'; let dbp = null;
const db = () => dbp ??= new Promise((ok, no) => { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => q.result.createObjectStore('books', { keyPath: 'id' }); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
const req = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('books', mode), r = fn(t.objectStore('books')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); };
const pagesDB = (mode, fn) => new Promise((ok, no) => { const q = indexedDB.open('lama-pages', 1); q.onupgradeneeded = () => q.result.createObjectStore('s'); q.onerror = () => no(q.error); q.onsuccess = () => { const d = q.result, t = d.transaction('s', mode), r = fn(t.objectStore('s')); t.oncomplete = () => { d.close(); ok(r.result); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; }; });
export async function loadMine() { try { return (await req('readonly', s => s.getAll())).sort((a, b) => a.at - b.at).slice(0, MAX); } catch { return []; } }

export function makeMaker(o) {
  const { M, S, C, R, cv, books, NAMES, HOME, std, react, SK, PAP, matsFor, base, images, metals, strap, rope, want, look, still, V, HALF } = o;
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  const F = r => ArrayBuffer.isView(r) ? r : M.f(r), U = r => ArrayBuffer.isView(r) ? r : M.u(r), spec0 = M.books[BASE], rows = M.b;

  // ---------- قالب بدون طيّة: ينقص من بعد الغلاف الخلفي، وزواياه تاخذ نفس استدارة الغلاف الأمامي ----------
  const COL = 28, RC = [5, 4, 3, 2, 1, 0]; let cut = null;
  function noFlap() {
    if (cut) return cut; const b = rows, open = M.pos.at(-1), px = i => open[i * b * 3], ed = RC.map(k => px(k) - px(0)), a = COL + RC.length, uvz = (i, j) => M.uv[(i * b + j) * 2 + 1];
    const pos = (K, nor) => { const Q = new Float32Array(a * b * 3); Q.set(K.subarray(0, COL * b * 3)); const p = COL - 1, q = COL;
      RC.forEach((k, n) => { const L = Math.abs(px(q) - px(p)), f = 1 - ed[n] / L; for (let j = 0; j < b; j++) { const A = (p * b + j) * 3, B = (q * b + j) * 3, D = ((COL + n) * b + j) * 3; for (let c = 0; c < 3; c++) Q[D + c] = K[A + c] + (K[B + c] - K[A + c]) * f; if (!nor) { const r = open[(k * b + j) * 3 + 2] - open[(5 * b + j) * 3 + 2]; Q[D + 2] += r; } } }); return Q; };
    const uv = new Float32Array(a * b * 2); uv.set(M.uv.subarray(0, COL * b * 2)); RC.forEach((k, n) => { const f = 1 - ed[n] / Math.abs(px(COL) - px(COL - 1)); for (let j = 0; j < b; j++) { const D = ((COL + n) * b + j) * 2, A = ((COL - 1) * b + j) * 2, B = (COL * b + j) * 2; uv[D] = M.uv[A] + (M.uv[B] - M.uv[A]) * f; uv[D + 1] = M.uv[A + 1] + uvz(k, j) - uvz(5, j); } });
    return cut = { M: { ...M, a, uv, pos: M.pos.map(K => pos(K)), nor: M.nor.map(K => pos(K, true)) }, pos0: pos(F(spec0.pos0)), nor0: pos(F(spec0.nor0), true) };
  }
  const frameOf = c => c.flap ? { M, pos0: spec0.pos0, nor0: spec0.nor0, a: M.a, end: 44.4 } : { ...noFlap(), a: noFlap().M.a, end: noFlap().M.a - 1.02 };

  // ---------- الحزام ----------
  const FACE = { none: 0, paper: .0026, both: .003, tape: .003 };
  function belt(kind, z0, c) {
    const fr = frameOf(c), K = F(fr.pos0), b = rows, from = c.flap ? 8.2 : .02, to = fr.end, W = .0066, H = .0015, pr = kind === 'strap' ? [[-W, 0, -1, 0], [-W, H - .0004, -1, 0], [-W, H - .0004, -.7, .7], [-W + .0005, H, -.7, .7], [-W + .0005, H, 0, 1], [W - .0005, H, 0, 1], [W - .0005, H, .7, .7], [W, H - .0004, .7, .7], [W, H - .0004, 1, 0], [W, 0, 1, 0]].reverse() : Array.from({ length: 11 }, (_, i) => { const a = Math.PI * 2 * i / 10; return [Math.cos(a) * .0017, .0017 + Math.sin(a) * .0017, Math.cos(a), Math.sin(a)]; });
    const S0 = [from]; for (let i = Math.ceil(from + .01); i <= to; i++) S0.push(i); S0.push(to); const st = []; for (let i = 0; i < S0.length - 1; i++) { const n = i > 0 && Math.floor(S0[i]) === 27 ? 10 : 3; for (let k = 0; k < n; k++) st.push(S0[i] + (S0[i + 1] - S0[i]) * k / n); } st.push(to);
    const at = (u, j) => { const i = Math.min(fr.a - 2, Math.floor(u)), f = u - i, A = (i * b + j) * 3, B = A + b * 3; return [0, 1, 2].map(q => K[A + q] + (K[B + q] - K[A + q]) * f); }; let j = 0; const g = at(14, 0)[2] > at(14, b - 1)[2] ? 1 : -1; while (j < b - 2 && (at(14, j + 1)[2] - z0) * g > 0) j++;
    const n = pr.length, cell = [], f = [], off = [], nor = [], uv = [], idx = []; let len = 0, prev = null;
    st.forEach((u, s) => { const i = Math.min(fr.a - 2, Math.floor(u)), p0 = at(u, j), p1 = at(u, j + 1), v = cl((z0 - p0[2]) / (p1[2] - p0[2]), 0, 1); if (prev) len += Math.hypot(p0[0] - prev[0], p0[1] - prev[1]); prev = p0;
      const lift = c.face === 'none' ? 0 : FACE[c.face] * smooth(6, 7.4, u) * (1 - smooth(13.7, 15.2, u));
      pr.forEach(([y, h, ny, nh], k) => { cell.push(i * b + j); f.push(u - i, v); off.push(0, y, h + lift); nor.push(0, ny, nh); uv.push(...(kind === 'strap' ? [k / (n - 1), len * 14] : [len * 82, k / (n - 1)])); if (s && k) { const A = (s - 1) * n + k - 1, B = s * n + k - 1; idx.push(A, B, B + 1, A, B + 1, A + 1); } }); });
    for (const s of [0, st.length - 1]) { const o0 = cell.length; for (let k = 0; k < n; k++) { const q = s * n + k; cell.push(cell[q]); f.push(f[q * 2], f[q * 2 + 1]); off.push(off[q * 3], off[q * 3 + 1], off[q * 3 + 2]); nor.push(s ? -1 : 1, 0, 0); uv.push(.5, .5); if (k > 1) idx.push(o0, o0 + (s ? k : k - 1), o0 + (s ? k - 1 : k)); } }
    const part = { name: 'MK_Belt', mat: kind === 'strap' ? strap : rope, kind: 'bound', idx: new Uint16Array(idx), uv: new Float32Array(uv), cell: new Uint16Array(cell), f: new Float32Array(f), off: new Float32Array(off), nor: new Float32Array(nor) };
    if (c.flap) return { part };
    // لفّة على فم الدفتر وهو مقفول
    const p0 = at(.02, j), p1 = at(to, j), Y = (p0[1] + p1[1]) / 2, ry = (p0[1] - p1[1]) / 2, x0 = Math.min(p0[0], p1[0]), rx = .0014, g2 = new THREE.BufferGeometry(), pp = [], nn = [], uu = [], ii = [], N = 22;
    for (let s = 0; s <= N; s++) { const a = Math.PI / 2 - Math.PI * s / N, ca = Math.max(0, Math.cos(a)) ** .7, sa = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** .8, nx = Math.cos(a), ny = Math.sin(a); pr.forEach(([y, h, wy, wh], k) => { pp.push(x0 + ca * rx + nx * h, Y + sa * ry + ny * h, z0 - y); nn.push(nx * wh, ny * wh, -wy); uu.push(...(kind === 'strap' ? [k / (n - 1), s / N * .5] : [s / N * 3.2, k / (n - 1)])); if (s && k) { const A = (s - 1) * n + k - 1, B = s * n + k - 1; ii.push(A, B, B + 1, A, B + 1, A + 1); } }); }
    g2.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); g2.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g2.setAttribute('uv', new THREE.Float32BufferAttribute(uu, 2)); g2.setIndex(ii); return { part, bridge: g2 };
  }
  const merge = L => { if (L.length < 2) return L[0] ?? null; const g = new THREE.BufferGeometry(); for (const [n, k] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(L.flatMap(q => [...q.attributes[n].array]), k)); let s = 0; g.setIndex(L.flatMap(q => { const r = [...q.index.array].map(v => v + s); s += q.attributes.position.count; return r; })); return g; };

  // ---------- زينة الحزام: على الطيّة، ولو ما فيه طيّة تنتقل لوجه الغلاف ----------
  function charms(c) {
    const XS = [.06, .144], src = M.books[3].parts.filter(e => e.name.includes('Charm_')), Z = { palm: c.charm === 'both' ? .0155 - .0335 : -.0335, swords: c.charm === 'both' ? -.021 + .032 : .032 }, up = c.belt === 'strap' ? .0009 : 0, P3 = F(M.books[3].pos0), N3 = F(M.books[3].nor0), b = rows, fr = frameOf(c), K = F(fr.pos0), KN = F(fr.nor0);
    const cx = .5 * (Math.min(...XS) + Math.max(...XS)); return src.filter(e => { const k = e.name.includes('palm') ? 'palm' : 'swords'; return c.charm === 'both' || c.charm === k; }).map(e => {
      const k = e.name.includes('palm') ? 'palm' : 'swords', cell = U(e.cell), f = F(e.f), off = F(e.off), nl = F(e.nor), n = cell.length;
      const ax = (Q, i, s) => { const p = Math.max(0, i - 1) * b, q = Math.min(M.a - 1, i + 1) * b, m = b >> 1, x = Q[(q + m) * 3] - Q[(p + m) * 3], y = Q[(q + m) * 3 + 1] - Q[(p + m) * 3 + 1], l = Math.hypot(x, y); return [x / l, y / l]; }, sg = Math.sign(ax(P3, 41)[1] * N3[(41 * b + 4) * 3] - ax(P3, 41)[0] * N3[(41 * b + 4) * 3 + 1]);
      const W = (i, u, v, q) => { const X = P3; return X[i * 3 + q] * (1 - u) * (1 - v) + X[(i + 1) * 3 + q] * (1 - u) * v + X[(i + b) * 3 + q] * u * (1 - v) + X[(i + b + 1) * 3 + q] * u * v; };
      // مكان كل نقطة فعلياً، ثم تتثبّت كقطعة وحدة على خلية وحدة من الغلاف الأمامي
      const small = c.medal !== 'none', k1 = small ? .66 : 1, ai = c.flap ? 40 : 7, aj = b >> 1, ac = ai * b + aj, A = [0, 1, 2].map(q => K[ac * 3 + q]), ta = ax(K, ai), fx = P3[(40 * b + aj) * 3], fy = P3[(40 * b + aj) * 3 + 1], dx = 0, dy = c.flap ? 0 : A[1] + (fx - A[0]) * ta[1] / ta[0] - fy, na = [sg * ta[1], -sg * ta[0]], mx = .139, zc = Z[k] + (k === 'palm' ? .0335 : -.032), O = new Float32Array(n * 3), NN = new Float32Array(n * 3), CC = new Uint16Array(n).fill(ac), FF = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) { const ci = cell[i], u = f[i * 2], v = f[i * 2 + 1], c0 = Math.floor(ci / b), t0 = ax(P3, c0), t1 = ax(P3, Math.min(M.a - 1, c0 + 1)); let tx = t0[0] * (1 - u) + t1[0] * u, ty = t0[1] * (1 - u) + t1[1] * u; const l = Math.hypot(tx, ty); tx /= l; ty /= l; const nx = sg * ty, ny = -sg * tx, q = i * 3, x9 = W(ci, u, v, 0) + tx * off[q] + nx * off[q + 2], y = W(ci, u, v, 1) + ty * off[q] + ny * off[q + 2] + dy + up + .0004, z9 = W(ci, u, v, 2) - off[q + 1] + Z[k], x = mx + (x9 - cx) * k1 + (small ? 0 : cx - mx), z = z9 * k1, X = tx * nl[q] + nx * nl[q + 2], Y = ty * nl[q] + ny * nl[q + 2];
        O[q] = (x - A[0]) * ta[0] + (y - A[1]) * ta[1]; O[q + 2] = (x - A[0]) * na[0] + (y - A[1]) * na[1]; O[q + 1] = A[2] - z; NN[q] = X * ta[0] + Y * ta[1]; NN[q + 2] = X * na[0] + Y * na[1]; NN[q + 1] = nl[q + 1]; }
      return { ...e, flap: 1, cell: CC, f: FF, off: O, nor: NN };
    });
  }
  function specOf(c, coverMat) {
    const pick = (k, t) => M.books[k].parts.filter(e => e.name.includes(t)), parts = [...pick(BASE, 'Grommets')], fr = frameOf(c), br = [];
    if (c.clip !== 'none') parts.push(...pick(BASE, 'Clip').map(e => ({ ...e, mat: c.clip })));
    if (c.face === 'paper' || c.face === 'both') parts.push(...pick(BASE, 'InsPaper')); if (c.face === 'both') parts.push(...pick(BASE, 'InsPhoto').map(e => ({ ...e, mat: coverMat ?? e.mat }))); if (c.face === 'tape') parts.push(...pick(1, 'InsPhoto').map(e => { const q = F(e.off).slice(), ce = U(e.cell); if (c.flap) for (let i = 0; i < ce.length; i++) if (ce[i] < 9 * rows) q[i * 3 + 2] = Math.min(q[i * 3 + 2], .0008); return { ...e, off: q, mat: coverMat ?? e.mat }; }));      // طرف الصورة يدخل تحت الطيّة
    if (c.medal !== 'none') parts.push(...pick({ falcon: 0, knight: 1, horse: 2 }[c.medal], 'BM_q1').map(e => { if (c.face !== 'tape' || c.medal === 'knight' || e.name.includes('chain')) return e; const q = F(e.off).slice(); for (let i = 2; i < q.length; i += 3) q[i] += .0021; return { ...e, off: q }; }));
    if (c.belt !== 'none') { for (const z of c.belt === 'rope2' ? [-.021, .0155] : [0]) { const q = belt(c.belt, z, c); parts.push(q.part); if (q.bridge) br.push(q.bridge); } if (c.charm !== 'none') parts.push(...charms(c)); }
    return { M: fr.M, spec: { ...spec0, skin: c.skin, pos0: fr.pos0, nor0: fr.nor0, parts, bridge: br.length ? { g: merge(br), mat: c.belt === 'strap' ? strap : rope } : null } };
  }

  // ---------- الورق وصوره ----------
  const blanks = new Map(), pics = new Map();
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const sheet = (g, c) => drawSheet(g, c, images.page), PLAIN = { rule: 'plain', tone: 'cream', pages: {} }, cfgOf = b => b.rec?.cfg ?? b.design ?? PLAIN;
  // اللي انكتب في «مسطور فل فيو»: صورة شفافة لكل صفحة تنحط فوق ورقتها
  const over = new Map(), keyOf = b => b.rec ? b.id : 'b' + b.i, side = n => n % 2 ? 'R' : 'L', layer = (b, n) => { const e = over.get(keyOf(b) + ':' + (n >> 1)); if (!e) return null; const k = side(n); if (e[k] === undefined) { e[k] = null; pagesDB('readonly', s => s.get(keyOf(b) + ':' + (n >> 1))).then(d => { e.pl = d?.pl; const u = d?.img?.[k]; if (!u) { if (e.pl) redraw(b, n); return; } const im = new Image(); im.onload = () => { e[k] = im; redraw(b, n); }; im.src = URL.createObjectURL(u); }).catch(() => {}); } return e; };
  async function syncPages() { let keys = []; try { keys = await pagesDB('readonly', s => s.getAllKeys()); } catch { return; } dashes.clear(); over.clear(); for (const k of keys) if (!/^(photo|design)/.test(k)) over.set(k, {}); const saved = await loadMine(); for (const b of books) { if (b.dead) continue; const D = 'design:' + keyOf(b), has = keys.some(k => k.startsWith(keyOf(b) + ':')) || keys.includes(D); if (b.rec) { const n = saved.find(q => q.id === b.id); if (n) { const t = insideOf(b.rec.cfg).tone, i = insideOf(n.cfg); Object.assign(b.rec.cfg, i); if (i.tone !== t) refresh(b); } } else b.design = keys.includes(D) ? { pages: {}, ...await pagesDB('readonly', s => s.get(D)) } : null; if (b.rec) { const n = saved.find(q => q.id === b.id); for (const k of ['plan', 'q0']) b.rec.cfg[k] = n?.cfg[k]; } b.total = cfgOf(b).plan ? LAST + 2 : undefined; if (b.total) { b.num0 = 3; b.page = Math.min(b.page, LAST); } else b.num0 = b.rec ? 3 : 0; dressCover(b, keys.includes(keyOf(b) + ':0')).catch(e => console.warn(e)); if (!b.rec) { if (!has && !b.pm) continue; adoptBase(b); } for (const e of b.tx.values()) e.t.dispose(); b.tx.clear(); show(b); } rev++; }
  onTexture(t => { for (const m of blanks.values()) m.dispose(); blanks.clear(); for (const b of books) if (!b.dead && insideOf(cfgOf(b)).tone === t) { for (const n of [...b.tx.keys()]) redraw(b, n); show(b); } rev++; });
  // الغلاف من برا والبوك مارك
  async function dressCover(b, has) { const d = has ? await pagesDB('readonly', s => s.get(keyOf(b) + ':0')) : null, u = d?.img?.C; b.skinT?.dispose(); b.skinT = null; if (u) { const im = await createImageBitmap(u), cn = canvas(im.width, im.height); cn.getContext('2d').drawImage(im, 0, 0); b.skinT = texture(cn); b.skinM = adopt(std({ map: b.skinT, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -900, roughness: .82 }), base[0].mt.page); } else b.skinM = null; b.beltO = d?.out?.belt; b.setShell(b.skinM, COVER, b.beltO); setMark(b, d?.out?.mark); rev++; }
  function strip(b, c, l, w, n) { const mt = adopt(std({ color: c, roughness: .6, side: THREE.DoubleSide }), base[0].mt.page), s = new THREE.Shape([[-w, 0], [w, 0], [w, -l], [0, -l + w * .9], [-w, -l]].map(p => new THREE.Vector2(...p))), ge = new THREE.ShapeGeometry(s), o = new THREE.Mesh(ge, mt); if (n) { const k = document.createElement('canvas'), x = k.getContext('2d'); k.width = 256; k.height = Math.round(256 * l / w / 2); x.fillStyle = c; x.fillRect(0, 0, k.width, k.height); x.fillStyle = '#fdf6e6'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '190px "Lama Hand",sans-serif'; x.fillText(n, 128, k.height * .52); const t = new THREE.CanvasTexture(k), u = ge.attributes.uv, q = ge.attributes.position; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; for (let i = 0; i < u.count; i++) u.setXY(i, q.getX(i) / w / 2 + .5, 1 + q.getY(i) / l); mt.map = t; mt.color.set('#fff'); } o.rotation.x = -Math.PI / 2; o.castShadow = o.receiveShadow = true; o.raycast = () => {}; b.group.add(o); return o; }
  const weekRibs = (b, F) => F.forEach((o, w) => { const L = DIV[w] <= b.page; o.visible = b.t === 0 || b.t === 1; if (b.t === 0) o.position.set(.1294 + w * .0155, -.002 + w * .0012, .0965); else o.position.set((L ? -1 : 1) * (.044 + (L ? 3 - w : w) * .018) - .0046, -.0085, .0945); });
  function setMark(b, m) { b.ribs?.forEach(q => { q.removeFromParent(); q.geometry.dispose(); }); b.ribs = null; b.mark = null; const plan = !!cfgOf(b).plan, F = []; if (plan) RIB.forEach((c, w) => F.push(strip(b, c, .018, .00525, w + 1))); if (plan && !m?.on) { b.ribs = F; b.mark = () => weekRibs(b, F); return b.mark(); } if (!m?.on) return; const at = markSpread(m, b.num0 ?? 0, plan), mt = adopt(std({ color: m.c ?? '#8f2f22', roughness: .55, side: THREE.DoubleSide }), base[0].mt.page), mk = (l, y) => { const w = .0031, s = new THREE.Shape([[-w, 0], [w, 0], [w, -l], [0, -l + .0034], [-w, -l]].map(p => new THREE.Vector2(...p))), o = new THREE.Mesh(new THREE.ShapeGeometry(s), mt); o.rotation.x = -Math.PI / 2; o.castShadow = o.receiveShadow = true; o.raycast = () => {}; b.group.add(o); return o; }; const tail = mk(.0165), full = mk(.2075); b.ribs = [tail, full, ...F]; tag(b);
    b.mark = () => { weekRibs(b, F); const t = b.t, p = b.page, here = t === 1 && p === at && !b.flips.length; full.visible = here; tail.visible = !here && (t === 0 || t === 1); full.position.set(.0164, -.0078, -.0962); if (t === 0) tail.position.set(.0314, -.002, .0975); else tail.position.set(p < at ? .0164 : -.0256, -.0078, .0945); }; b.mark(); }
  function adoptBase(b) { if (b.pm) return; const pg = b.mt.page, P = sd => { const m = adopt(std({ map: blank(PLAIN), roughness: .9, ...(sd === undefined ? {} : { side: sd }) }), pg); return sd === undefined ? holed(m) : m; }; b.tx = new Map(); b.pm = [P(), P()]; b.blocks.forEach((q, h) => { q.mesh.material = [b.pm[h], q.mesh.material[1]]; }); b.leaf = () => [P(THREE.FrontSide), P(THREE.BackSide)]; b.pool = []; b.evenUV(); b.show = show; }
  const texture = (cn, mirror) => { const t = new THREE.CanvasTexture(cn); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = R.capabilities.getMaxAnisotropy(); if (mirror) { t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; } return t; };
  function blank(c) { const k = sheetKey(c); if (blanks.size > 24 && !blanks.has(k)) blanks.clear(); if (!blanks.has(k)) { const cn = canvas(PW, PH); sheet(cn.getContext('2d'), c); blanks.set(k, texture(cn)); } return blanks.get(k); }
  const pic = (b, id) => { if (pics.has(id)) return pics.get(id); const im = new Image(), u = b.rec.blobs[id]; if (!u) return null; pics.set(id, im); im.onload = () => { if (b.rec.cfg.cover === id) refresh(b); for (const n in b.rec.cfg.pages) if (b.rec.cfg.pages[n].some(q => q.id === id)) redraw(b, +n); }; im.src = URL.createObjectURL(u); return im; };
  const size = (q, im) => { const w = q.w * PW, a = im.naturalHeight / im.naturalWidth || 1; return [w, w * a]; }, pad = (q, w) => q.s === 'polaroid' ? [w * .055, w * .055, w * .17] : [0, 0, 0];
  const dashes = new Map();
  function redraw(b, n) { // الصفحة n: الفردية يمين والزوجية يسار
    const L = cfgOf(b).pages[n] ?? [], ov = layer(b, n)?.[side(n)]; let e = b.tx.get(n); const num = insideOf(cfgOf(b)).num !== 'none'; const wrote = over.get(keyOf(b) + ':' + (n >> 1))?.pl, T = cfgOf(b).plan ? pageBoxes(n, cfgOf(b).q0 ?? 0).filter(q => !wrote || q.o.kind === 'dash') : []; for (const q of T) if (q.o.kind === 'dash') { const k = keyOf(b) + '|' + q.o.w; if (dashes.has(k)) q.o.data = dashes.get(k); else { dashes.set(k, null); weekStats(ks => Promise.all(ks.map(z => over.has(z) ? pagesDB('readonly', s => s.get(z)) : null)), keyOf(b), q.o.w).then(v => { dashes.set(k, v); redraw(b, n); }).catch(e => console.warn(e)); } } if (!L.length && !ov && !num && !T.length) { if (e) { e.t.dispose(); b.tx.delete(n); show(b); } return; }
    if (b.tx.size > 14) for (const [k, q] of b.tx) if (Math.abs(k / 2 - b.page) > 4 && k !== n) { q.t.dispose(); b.tx.delete(k); } if (!e) { const cn = canvas(PW, PH); e = { cn, t: texture(cn, n % 2 === 0) }; b.tx.set(n, e); } paint(b, n, e.cn, L, ov, T); e.t.needsUpdate = true; rev++; show(b);
  }
  // ترسم الصفحة بأي دقة: على خامة المجسم، أو على ورقة HTML بمقاس الشاشة من ملفك الأصلي مباشرة
  function paint(b, n, cn, L, ov, T) { if (!L) { L = cfgOf(b).pages[n] ?? []; ov = layer(b, n)?.[side(n)]; const wrote = over.get(keyOf(b) + ':' + (n >> 1))?.pl; T = cfgOf(b).plan ? pageBoxes(n, cfgOf(b).q0 ?? 0).filter(q => !wrote || q.o.kind === 'dash') : []; for (const q of T) if (q.o.kind === 'dash') q.o.data = dashes.get(keyOf(b) + '|' + q.o.w) ?? undefined; }
    const z = cn.height / PH, g = cn.getContext('2d'); g.setTransform(z, 0, 0, z, 0, 0); g.save(); if (n % 2 === 0) { g.translate(PW, 0); g.scale(-1, 1); } sheet(g, cfgOf(b)); g.restore(); drawNum(g, cfgOf(b), cfgOf(b).plan ? pageNo(n) : n - (b.num0 ?? 0), n % 2 === 1); g.imageSmoothingQuality = 'high';
    for (const q of L) { const im = pic(b, q.id); if (!im?.complete || !im.naturalWidth) continue; drawPhoto(g, q, im); if (on && sel?.q === q) { const [w, h] = size(q, im), [px, pt, pb] = pad(q, w); g.save(); g.translate(q.x * PW, q.y * PH); g.rotate(q.r); g.fillStyle = '#ffb668'; for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.beginPath(); g.arc(i * (w / 2 + px), j < 0 ? -h / 2 - pt : h / 2 + pb, 17, 0, 7); g.fill(); } g.restore(); } }
    for (const i of T) { const k = PH / .1915, w = i.wh[0] * k, h = i.wh[1] * k; g.save(); g.translate((i.x + (n % 2 ? 0 : .1443)) * k - w / 2, (.09575 - i.y) * k - h / 2); g.scale(1 / z, 1 / z); drawBox(g, i, Math.round(w * z), Math.round(h * z)); g.restore(); }
    if (ov) g.drawImage(ov, 0, 0, PW, PH);
  }
  const mapOf = (b, n) => { const has = cfgOf(b).pages[n]?.length || insideOf(cfgOf(b)).num !== 'none' || cfgOf(b).plan && n >= 4 || over.has(keyOf(b) + ':' + (n >> 1)); if (has && !b.tx.has(n)) { layer(b, n); redraw(b, n); } return b.tx.get(n)?.t ?? blank(cfgOf(b)); };
  let busy = false;
  function show(b) { if (busy || !b.pm) return; busy = true; const n = b.flips.length; b.pm[0].map = mapOf(b, 2 * (b.page + n) + 1); b.pm[1].map = mapOf(b, 2 * b.page); for (const f of b.flips) if (Array.isArray(f.m.material)) { f.m.material[0].map = mapOf(b, 2 * f.s + 1); f.m.material[1].map = mapOf(b, 2 * f.s + 2); } busy = false; }
  function coverMat(b) { // صورة الغلاف داخل إطارها الأصلي
    const c = b.rec.cfg, im = c.cover && pic(b, c.cover), src = c.face === 'tape' ? images.phototape : images.polaroid; if (!im?.complete || !im.naturalWidth || c.face !== 'tape' && c.face !== 'both') return null; const W = src.naturalWidth, H = src.naturalHeight, cn = canvas(W, H), g = cn.getContext('2d'); g.drawImage(src, 0, 0);
    const [x0, x1, y0, y1] = c.face === 'tape' ? [.047, .951, .1, .796] : [.0655, .9405, .0595, .796], w = (x1 - x0) * W, h = (y1 - y0) * H, k = Math.max(w / im.naturalWidth, h / im.naturalHeight), sw = w / k, sh = h / k; g.imageSmoothingQuality = 'high'; g.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, x0 * W, y0 * H, w, h);
    if (c.face === 'tape') g.drawImage(src, .262 * W, 0, .434 * W, .137 * H, .262 * W, 0, .434 * W, .137 * H); const p = base[0].mt.part('polaroid'), m = std({ map: texture(cn), alphaTest: .5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .85 }); return adopt(m, p);
  }
  const adopt = (m, from) => { m.userData.lrA = from.userData.lrA; m.userData.lrOn = from.userData.lrOn; return m; };

  // ---------- بناء دفتر ----------
  const KIN = { shader: 0, croco: 1, j1: 2, ostrich: 4 };
  function matsOf(b) {
    const c = b.rec.cfg, kin = base[KIN[c.skin]].mt, pg = base[0].mt.page, P = side => { const m = adopt(std({ map: blank(c), roughness: .9, ...(side === undefined ? {} : { side }) }), pg); return side === undefined ? holed(m) : m; }; b.pm = [P(), P()];
    const edge = c.tone === 'cream' ? kin.edge : adopt(std({ map: base[0].mt.edge.map, roughness: .9, color: { white: 0xffffff, recycled: 0xe0d8c8 }[c.tone] ?? 0xd8a878 }), pg);
    return { leather: kin.leather, lining: kin.lining, rim: kin.rim, page: b.pm, sheet: b.pm[0], edge, leaf: () => [P(THREE.FrontSide), P(THREE.BackSide)], show, part: n => n === 'rope' ? rope : n.startsWith('medal:') || n.startsWith('side:') || n.startsWith('edge:') ? base.map(q => q.own[n]).find(Boolean) : base[0].mt.part(n) };
  }
  const tag = b => b.group.traverse(q => q.userData.book = b);
  function create(rec) {
    const stub = { rec, tx: new Map(), page: 2, flips: [] }; const mt = matsOf(stub), q = specOf(rec.cfg, null); mt.show = null; const b = new Notebook(q.M, q.spec, mt); Object.assign(b, { rec, id: rec.id, tx: stub.tx, pm: stub.pm, mt, own: {}, page: 2, num0: 3, flapped: !!rec.cfg.flap }); b.show = show; b.paper(); tag(b);
    const n = books.length, used = new Set(books.filter(x => x.rec && !x.dead).map(x => x.slot)), slot = [0, 1, 2].find(i => !used.has(i)) ?? 0; b.slot = slot; b.i = n; b.home = V(HOMES[slot][0], 0, HOMES[slot][1]); b.pos = b.home.clone(); b.to = b.home.clone(); b.group.position.copy(b.home); b.open = 0; b.want = 0; b.hold = null; b.carry = 0; S.add(b.group); books.push(b); NAMES[n] = rec.name; b.thumb = rec.thumb ? URL.createObjectURL(rec.thumb) : 'books/start_4.png'; if (rec.cfg.cover) pic(b, rec.cfg.cover); return b;
  }
  function refresh(b) { const mt = matsOf(b), q = specOf(b.rec.cfg, coverMat(b)); b.flapped = !!b.rec.cfg.flap; b.mt = mt; b.rebuild(q.M, q.spec, mt); if (b.skinM) b.setShell(b.skinM, COVER, b.beltO); tag(b); show(b); rev++; }
  const save = async b => { b.rec.at ??= Date.now(); try { await req('readwrite', s => s.put({ ...b.rec, cfg: JSON.parse(JSON.stringify(b.rec.cfg)) })); } catch (e) { console.warn('ما انحفظ', e); say('ما قدرت أحفظ على هذا الجهاز'); } };

  // ---------- صورة الدفتر بخلفية شفافة ----------
  function snap(b, box = [.0995, -.0065, .2, .25], H = 900, only) {
    const [x, z, w, h] = box, W = Math.round(H * w / h), hid = [], g = b.group.position, cam = new THREE.PerspectiveCamera(2 * Math.atan(h / 2 / 1.7) * 180 / Math.PI, w / h, .1, 6), bg = S.background, hemi = o.hemi, envI = S.environmentIntensity, old = [hemi.intensity, hemi.color.clone(), hemi.groundColor.clone()], pr = R.getPixelRatio(), y = g.y; g.y = 0;
    for (const q of S.children) if (q !== b.group && q.visible && !q.isLight) { let l = false; q.traverse(k => l ||= k.isLight); if (!l) { q.visible = false; hid.push(q); } } if (only) for (const m of b.made) if (m.visible && !only(m)) { m.visible = false; hid.push(m); }
    cam.position.set(g.x + x, 1.72, g.z + z); cam.up.set(0, 0, -1); cam.lookAt(g.x + x, 0, g.z + z); cam.updateMatrixWorld(); b.group.updateMatrixWorld(true); S.background = null; R.setClearColor(0, 0); R.setPixelRatio(1); R.setSize(W, H, false); R.setViewport(0, 0, W, H); S.environmentIntensity = Math.max(envI, .7); hemi.intensity = 2.6; hemi.color.set(0xffffff); hemi.groundColor.set(0xbfb0a0); R.shadowMap.autoUpdate = true; R.shadowMap.needsUpdate = true; R.render(S, cam);
    const cn = canvas(W, H); cn.getContext('2d').drawImage(R.domElement, 0, 0); S.environmentIntensity = envI; hemi.intensity = old[0]; hemi.color.copy(old[1]); hemi.groundColor.copy(old[2]); S.background = bg; for (const q of hid) q.visible = true; g.y = y; R.setPixelRatio(pr); o.refit(); rev++; return cn;
  }
  // صورة الدفتر مفتوح من فوق بنفس إضاءة الغرفة وطاولتها: خلفية «مسطور فل فيو». kind: ‏'table' للطاولة لحالها
  function photo(b, kind = 'open', only) {
    const [w, h, k, cx, cz] = { open: [.48, .24, 8400, 0, 0], table: [1, .58, 3000, 0, 0] }[kind] ?? [.3, .28, 8400, .0533, -.0072], W = Math.round(w * k), H = Math.round(h * k), D = 5, X = .102, g = b.group, clear = kind !== 'table', old = { p: g.position.clone(), t: b.t, page: b.page, v: g.visible, f: b.flips, sh: b.show, bg: S.background }, hid = [], pr = R.getPixelRatio(), cam = new THREE.PerspectiveCamera(2 * Math.atan(h / 2 / D) * 180 / Math.PI, w / h, D - .5, D + .5), out = canvas(W, H), x = out.getContext('2d'), n = 2; o.shared.flatOff?.();
    for (const f of old.f) f.m.visible = false; b.flips = []; g.visible = true; g.position.set(X - .0462, 0, -.0007); for (const q of S.children) if (q !== g && q !== o.table && q.visible && !q.isLight) { let l = false; q.traverse(c => l ||= c.isLight); if (l) q.traverse(c => { if (c.isMesh && c.visible) { c.visible = false; hid.push(c); } }); else { q.visible = false; hid.push(q); } }
    b.show = null; b.t = -1; b.pose(kind === 'open' ? 1 : 0); b.page = kind === 'open' ? 120 : old.page; const sw = new Set(b.swings.flatMap(s => s.parts.map(q => q.e.mesh))); g.traverse(c => { if (c.isMesh && c.visible && (kind === 'medal' ? !only.includes(c) : kind === 'open' ? b.blocks.some(q => q.mesh === c) : sw.has(c))) { c.visible = false; hid.push(c); } }); if (clear) { o.table.visible = false; hid.push(o.table); S.background = null; R.setClearColor(0, 0); } b.paper(); const pm = b.pm ?? (b.rec ? b.mt.page : null); if (pm) for (const m of pm) m.map = blank(PLAIN); const hush = [b.shell, ...(b.ribs ?? [])].filter(q => q?.visible); for (const q of hush) { q.visible = false; hid.push(q); } if (kind === 'table') g.visible = false;
    cam.position.set(X + cx, o.table.position.y + .012 + D, cz); cam.up.set(0, 0, -1); cam.lookAt(X + cx, 0, cz); cam.updateMatrixWorld(); S.updateMatrixWorld(true); R.setPixelRatio(1); R.setSize(W / n, H / n, false); R.setViewport(0, 0, W / n, H / n); R.shadowMap.needsUpdate = true; const fast = o.shared.lamaFast.value; o.shared.lamaFast.value = -1;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { cam.setViewOffset(W, H, i * W / n, j * H / n, W / n, H / n); R.render(S, cam); x.drawImage(R.domElement, i * W / n, j * H / n); }
    for (const q of hid) q.visible = true; S.background = old.bg; o.shared.lamaFast.value = fast; g.position.copy(old.p); g.visible = old.v; b.t = -1; b.flips = old.f; for (const f of old.f) f.m.visible = true; b.page = old.page; b.show = old.sh; b.pose(old.t); b.paper(); R.setPixelRatio(pr); R.shadowMap.needsUpdate = true; o.refit(); rev++; return out;
  }
  // كل صور الدفتر: مفتوح ومقفول، والميدالية قطع شفافة لحالها عشان تتأرجح وهي مسطّحة
  function shots(b) { const box = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, W = c.width; let x0 = W, y0 = c.height, x1 = -1, y1 = -1; for (let i = 3, p = 0; i < d.length; i += 4, p++) if (d[i] > 6) { const x = p % W, y = p / W | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return x1 < 0 ? null : [x0, y0, x1 - x0 + 1, y1 - y0 + 1]; };
    const sw = b.swings.map(s => ({ A: s.A, J: s.J, max: s.max, joint: s.J !== s.A, parts: [2, 1].map(link => { const L = s.parts.filter(q => q.link === link).map(q => q.e.mesh); if (!L.length) return null; const c = photo(b, 'medal', L), B = box(c); if (!B) return null; const r = canvas(B[2], B[3]); r.getContext('2d').drawImage(c, -B[0], -B[1]); return { link, x: .0995 - .15 + B[0] / 8400, z: -.0065 - .14 + B[1] / 8400, w: B[2] / 8400, h: B[3] / 8400, img: r }; }).filter(Boolean) })).filter(s => s.parts.length);
    const mask = photo(b, 'mask'), mx = mask.getContext('2d'); mx.globalCompositeOperation = 'source-in'; mx.fillRect(0, 0, mask.width, mask.height); return { open: photo(b), closed: photo(b, 'closed'), mask, sw }; }
  const keep = async b => { const png = c => new Promise(r => c.toBlob(r, 'image/png')), d = { ...shots(b), table: photo(b, 'table') }; for (const k of ['open', 'closed', 'mask', 'table']) d[k] = await png(d[k]); for (const s of d.sw) for (const q of s.parts) q.img = await png(q.img); await pagesDB('readwrite', s => s.put(d, 'photo5:' + b.id)); };
  async function photos() { try { const keys = await pagesDB('readonly', s => s.getAllKeys()); for (const b of live()) if (!keys.includes('photo5:' + b.id)) await keep(b); } catch (e) { console.warn(e); } }
  const crop = cn => { const g = cn.getContext('2d'), d = g.getImageData(0, 0, cn.width, cn.height).data; let a = 1e9, b = -1, c = 1e9, e = -1; for (let y = 0; y < cn.height; y++) for (let x = 0; x < cn.width; x++) if (d[(y * cn.width + x) * 4 + 3] > 200) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); e = Math.max(e, y); } if (b < 0) return cn; const r = canvas(b - a + 1, e - c + 1); r.getContext('2d').drawImage(cn, -a, -c); return r; };

  // ---------- الواجهة ----------
  const el = document.createElement('section'); el.id = 'mk'; el.hidden = true; el.setAttribute('aria-label', 'تخصيص الدفتر'); el.innerHTML = `<header><input id="mk-name" aria-label="اسم الدفتر" maxlength="24" autocomplete="off"><button id="mk-undo" title="تراجع" aria-label="تراجع">${P('M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3')}</button><button id="mk-open" title="افتحي واقفلي الدفتر" aria-label="افتحي واقفلي الدفتر">${P('M12 6c-2-1.500-5-2-8-1.500v14c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500v-14c-3-.5-6 0-8 1.500zM12 6v14')}</button><button id="mk-del" title="حذف الدفتر" aria-label="حذف الدفتر">${P('M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13M10.500 11v5.500M13.500 11v5.500')}</button></header><nav></nav><div id="mk-body"></div><footer><button id="mk-prev">السابق</button><button id="mk-next" class="main"></button></footer><input type="file" id="mk-file" accept="image/*" hidden>`;
  const start = document.createElement('div'); start.id = 'mk-start'; start.hidden = true; start.setAttribute('role', 'dialog'); start.setAttribute('aria-modal', 'true'); start.setAttribute('aria-labelledby', 'mk-h');
  const bar = document.createElement('div'); bar.id = 'mk-bar'; bar.hidden = true; bar.innerHTML = '<button data-s="0">تخصيص الدفتر</button><button data-s="5">صور الصفحات</button>'; document.body.append(el, start, bar);
  const add = document.createElement('button'); add.id = 'mk-new'; add.title = 'دفتر جديد'; add.setAttribute('aria-label', 'دفتر جديد'); add.innerHTML = P('M12 5v14M5 12h14'); o.before.before(add);
  const $ = s => el.querySelector(s), nav = $('nav'), body = $('#mk-body'), file = $('#mk-file'); let on = null, step = 0, hist = [], sel = null, rev = 0, fresh = false, want0 = null, pickFor = null;
  STEPS.forEach((s, i) => { const b = document.createElement('button'); b.innerHTML = P(s.icon) + s.name; b.onclick = () => goStep(i); nav.append(b); });
  const live = () => books.filter(b => b.rec && !b.dead); const say = t => { const p = document.createElement('p'); p.setAttribute('role', 'status'); p.textContent = t; body.append(p); setTimeout(() => p.remove(), 4000); };

  function begin() {
    if (live().length >= MAX) { start.innerHTML = `<div><h2 id="mk-h">عندك ${MAX} دفاتر مخصصة</h2><p>احذفي واحد أو عدّلي عليه، عشان يبقى المشهد خفيف وسريع.</p><div class="row"></div></div>`; for (const b of live()) card(NAMES[b.i], b.thumb, () => { start.hidden = true; if (o.rack().has(b.i)) o.rack().set(b.i, false); enter(b, 0); }); }
    else { start.innerHTML = '<div><h2 id="mk-h">دفتر جديد</h2><p>ابدئي من تصميم جاهز وغيّري فيه اللي تبين، أو ابدئي من الصفر.</p><div class="row"></div></div>'; PRESETS.forEach((q, i) => card(q.name, `books/start_${i}.png`, () => { start.hidden = true; const b = create({ id: uid(), name: q.name === 'من الصفر' ? 'دفتري' : q.name, cfg: structuredClone(q.cfg), blobs: {}, thumb: null }); o.added(b); fresh = true; refresh(b); enter(b, 0); })); }
    start.hidden = false; start.querySelector('.row button').focus({ preventScroll: true });
  }
  const card = (n, src, fn) => { const b = document.createElement('button'); b.innerHTML = `<img alt="" draggable="false" src="${src}">`; b.append(n); b.onclick = fn; start.querySelector('.row').append(b); };
  start.onclick = e => { if (e.target === start) start.hidden = true; }; add.onclick = begin;

  function enter(b, s = 0) { on = b; hist = []; sel = null; document.body.classList.add('making'); el.hidden = false; bar.hidden = true; $('#mk-name').value = NAMES[b.i]; o.enter(b); want0 = null; goStep(s); }
  function leave() { const b = on; if (!b) return; pickPhoto(null); on = null; el.hidden = true; document.body.classList.remove('making'); C.clearViewOffset(); b.want = 0; b.open = 0; b.pose(0); b.page = 2; b.paper(); keep(b).catch(e => console.warn(e)); const cn = crop(snap(b)); cn.toBlob(t => { b.rec.thumb = t; b.thumb = URL.createObjectURL(t); o.thumbed(b); save(b); }); o.leave(b); fresh = false; }
  function change(fn, solid = true) { hist.push(JSON.stringify(on.rec.cfg)); if (hist.length > 60) hist.shift(); fn(on.rec.cfg); if (solid) { refresh(on); if (!still) on.hop = 1; } draw(); save(on); }
  $('#mk-undo').onclick = () => { const h = hist.pop(); if (!h) return; on.rec.cfg = JSON.parse(h); sel = null; for (const e of on.tx.values()) e.t.dispose(); on.tx.clear(); refresh(on); draw(); save(on); };
  $('#mk-open').onclick = () => { on.want = on.want ? 0 : 1; view(on.want ? 'pages' : STEPS[step].open ? 'book' : STEPS[step].view); };
  $('#mk-del').onclick = () => { start.innerHTML = `<div style="width:min(400px,calc(100vw - 32px));text-align:center"><h2 id="mk-h">تحذفين الدفتر؟</h2><p>دفتر ${NAMES[on.i].replace(/[<&]/g, '')} ينحذف مع صوره، وما يرجع.</p><div class="mk-b row"><button>خليه</button><button>نعم، احذفيه</button></div></div>`; const [n, y] = start.querySelectorAll('button'); n.onclick = () => { start.hidden = true; }; y.onclick = () => { start.hidden = true; const b = on; on = null; el.hidden = true; document.body.classList.remove('making'); C.clearViewOffset(); b.dead = true; b.shown = false; b.group.visible = false; for (const e of b.tx.values()) e.t.dispose(); o.leave(b); o.removed(b); req('readwrite', s => s.delete(b.id)).catch(() => {}); pagesDB('readwrite', s => s.delete(IDBKeyRange.bound(b.id + ':', b.id + ':~'))).catch(() => {}); pagesDB('readwrite', s => s.delete('photo5:' + b.id)).catch(() => {}); }; start.hidden = false; n.focus({ preventScroll: true }); };
  $('#mk-name').oninput = e => { NAMES[on.i] = on.rec.name = e.target.value.trim() || 'دفتري'; o.renamed(on); }; $('#mk-name').onchange = () => save(on);
  $('#mk-prev').onclick = () => goStep(step - 1); $('#mk-next').onclick = () => step === STEPS.length - 1 ? leave() : goStep(step + 1);
  bar.onclick = e => { const s = e.target.dataset.s; if (s !== undefined) { const b = o.focus(); if (b?.rec) { enter(b, +s); if (+s === 5) inside(true); } } };

  let within = false; // خطوة الصور: على الغلاف أو داخل الورق
  const inside = v => { within = v; on.want = v ? 1 : 0; view(v ? 'pages' : 'face'); draw(); };
  function goStep(i) { step = cl(i, 0, STEPS.length - 1); pickPhoto(null); within = false; const s = STEPS[step]; on.want = s.open ? 1 : 0; view(s.view); draw(); }
  function group(k) {
    const [title, L] = GROUPS[k], c = on.rec.cfg, big = L.length === 2 || k === 'skin'; if (title) { const h = document.createElement('h3'); h.textContent = title; body.append(h); }
    if (k === 'charm' && c.belt === 'none') { const p = document.createElement('p'); p.textContent = 'الزينة تتعلق بالحزام. اختاري حزام وتطلع لك.'; body.append(p); return; }
    const g = document.createElement('div'); g.className = 'mk-g' + (big ? ' big' : ''); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', title || STEPS[step].name);
    for (const q of L) { const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', c[k] === q.id); const full = /^(skin|belt|rule|tone)_/.test(q.img); b.innerHTML = q.img ? `<span class="im${full ? ' full' : ''}" style="background-image:url(books/make/${q.img}.png)"></span>${q.name}` : `<span class="im">${P('M6 18L18 6M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0z')}</span>${q.name}`; b.onclick = () => { if (c[k] === q.id) return; if (k === 'rule' || k === 'tone') for (const e of on.tx.values()) e.t.dispose(), on.tx.clear(); if (step === 5 && within) inside(false); change(z => { z[k] = q.id; }); }; g.append(b); } body.append(g);
  }
  const btns = (L, cls = 'mk-b') => { const d = document.createElement('div'); d.className = cls; for (const [t, fn, chk, label] of L) { const b = document.createElement('button'); if (t.startsWith('<')) { b.innerHTML = t; b.className = 'ic'; } else b.textContent = t; if (label) { b.title = label; b.setAttribute('aria-label', label); } if (chk !== undefined) b.setAttribute('aria-checked', chk); b.onclick = fn; d.append(b); } body.append(d); return d; };
  function draw() {
    if (!on) return; const s = STEPS[step], c = on.rec.cfg; [...nav.children].forEach((b, i) => i === step ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')); $('#mk-undo').disabled = !hist.length; $('#mk-prev').hidden = !step; $('#mk-next').textContent = step === STEPS.length - 1 ? 'خلّصت، حطيه على الطاولة' : 'التالي: ' + STEPS[step + 1].name;
    body.replaceChildren(); s.g.forEach(group); if (s.note) { const p = document.createElement('p'); p.textContent = s.note; body.append(p); }
    if (s.id === 'photo') {
      if (c.face === 'both' || c.face === 'tape') btns([[c.cover ? 'غيّري صورة الغلاف' : 'حطي صورتك بالغلاف', () => ask('cover')]]);
      const h = document.createElement('h3'); h.textContent = 'داخل الورق'; body.append(h);
      if (sel) { btns([[P('M5 12h14'), () => edit(q => { q.w = cl(q.w / 1.12, .15, .95); }), undefined, 'أصغر'], [P('M12 5v14M5 12h14'), () => edit(q => { q.w = cl(q.w * 1.12, .15, .95); }), undefined, 'أكبر'], [P('M20 11a8 8 0 1 0-2.300 6M20 5v6h-6'), () => edit(q => { q.r += Math.PI / 24; }), undefined, 'لفّيها'], [P('M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13'), () => { const { n, q } = sel; sel = null; change(z => { z.pages[n] = z.pages[n].filter(k => k.k !== q.k); }, false); redraw(on, n); }, undefined, 'احذفي الصورة'], ['تم', () => pickPhoto(null)]]);
        btns([['polaroid', 'بولارويد'], ['tape', 'شريط لاصق'], ['plain', 'بدون إطار']].map(([k, t]) => [t, () => edit(q => { q.s = k; }), sel.q.s === k])); }
      else if (within) { const p = on.spread * 2 - on.num0 + 0, d = document.createElement('div'); d.className = 'mk-pg'; const mk = (t, k, l) => { const b = document.createElement('button'); b.innerHTML = P(t); b.title = l; b.setAttribute('aria-label', l); b.onclick = () => { if (on.open === 1) { on.turn(k); draw(); } }; return b; }, sp = document.createElement('span'); sp.textContent = `صفحة ${p} و ${p + 1}`; d.append(mk('M9 5l7 7-7 7', 1, 'الصفحات التالية'), sp, mk('M15 5l-7 7 7 7', -1, 'الصفحات السابقة')); body.append(d); btns([['صورة على اليمين', () => ask('R')], ['صورة على اليسار', () => ask('L')]]); const t = document.createElement('p'); t.textContent = Object.values(c.pages).some(L => L.length) ? 'اضغطي أي صورة على الورق تحرّكينها وتكبّرينها.' : 'الصورة تنحط على الورقة نفسها، وبعدها تسحبينها لمكانها.'; body.append(t); }
      else btns([['افتحي الورق وحطي صور', () => inside(true)]]);
    }
  }
  const ask = k => { pickFor = k; file.value = ''; file.click(); };
  file.onchange = () => { const f = file.files[0]; if (!f || !on) return; const im = new Image(), u = URL.createObjectURL(f); im.onerror = () => say('ما قدرت أفتح هذي الصورة، جربي JPG أو PNG'); im.onload = () => put(f, im); im.src = u; };
  function put(f, im) { const b = on, id = uid(); if (!b) return; b.rec.blobs[id] = f; pics.set(id, im); if (pickFor === 'cover') return change(c => { c.cover = id; }); const n = 2 * b.spread + (pickFor === 'R' ? 1 : 0), a = im.naturalHeight / im.naturalWidth, q = { k: uid(), id, x: .5, y: .45, w: Math.min(.66, .72 * PH / PW / a), r: pickFor === 'R' ? .03 : -.03, s: 'polaroid' }; change(c => { (c.pages[n] ??= []).push(q); }, false); pickPhoto({ n, q }); }
  function pickPhoto(s) { const old = sel; sel = s; if (old && on) redraw(on, old.n); if (s) redraw(on, s.n); if (on && (old || s)) draw(); }
  const edit = fn => { const { n, q } = sel; change(() => fn(q), false); redraw(on, n); };

  // ---------- الكاميرا: القطعة اللي تختارينها تجي قدامك، بعيد عن اللوحة ----------
  const VIEW = { book: [.1, -.004, .225, .262, .3], skin: [.1, .0, .19, .2, .42], belt: [.1, .0, .2, .17, .34], metal: [.082, -.026, .17, .2, .24], face: [.09, -.018, .17, .19, .2], pages: [-.004, 0, .33, .222, 0] };
  function view(k) {
    if (!on) return; want0 = k; let [x, z, w, h, t] = VIEW[k]; if (k === 'pages' && on.flapped) { x = .02; w = .37; } const W = innerWidth, H = innerHeight, r = el.getBoundingClientRect(), low = r.width >= W - 2, vw = low ? W : W - r.width, vh = low ? H - r.height : H;
    C.aspect = W / H; C.setViewOffset(W, H, low ? 0 : r.width / 2, low ? r.height / 2 : 0, W, H); const f = HALF(); Object.assign(want, { x: on.home.x + x, y: .008, z: on.home.z + z, tilt: t, pt: t, d: Math.max(h / 2 / f * H / vh, w / 2 / f / C.aspect * W / vw) * 1.06 + .02 }); look(t);
  }
  addEventListener('resize', () => { if (on) setTimeout(() => view(want0)); });

  // ---------- اللمس: قطعة على الغلاف تفتح خطوتها، وصورة على الورق تنسحب ----------
  const ray = new THREE.Raycaster(), at = e => { const r = cv.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), C); };
  const page = e => { at(e); for (const [h, bl] of on.blocks.entries()) { const q = ray.intersectObject(bl.mesh)[0]; if (q?.uv && q.face.materialIndex === 0) return { h, n: 2 * on.page + (h ? 0 : 1), x: h ? 1 - q.uv.x : q.uv.x, y: 1 - q.uv.y }; } return null; };
  let drag = null; const eat = e => { e.stopImmediatePropagation(); };
  cv.addEventListener('pointerdown', e => { if (!on) return; eat(e); try { cv.setPointerCapture(e.pointerId); } catch {}
    if (step === 5 && on.open === 1 && !on.flips.length) { const p = page(e); if (!p) return; const L = on.rec.cfg.pages[p.n] ?? []; for (const q of [...L].reverse()) { const im = pic(on, q.id); if (!im?.naturalWidth) continue; const [w, h] = size(q, im), dx = (p.x - q.x) * PW, dy = (p.y - q.y) * PH, c = Math.cos(-q.r), s = Math.sin(-q.r), X = dx * c - dy * s, Y = dx * s + dy * c; if (Math.abs(X) < w / 2 + w * .06 && Math.abs(Y) < h / 2 + w * .1) { if (sel?.q !== q) pickPhoto({ n: p.n, q }); drag = { n: p.n, q, x: p.x - q.x, y: p.y - q.y, was: JSON.stringify(on.rec.cfg), moved: false }; return; } } pickPhoto(null); return; }
    if (on.open > 0) return; at(e); const h = ray.intersectObjects(on.made, false).find(q => q.object.visible)?.object.name ?? ''; const s = /BM_q1|Clip/.test(h) ? 3 : /Belt|Charm/.test(h) ? 2 : /Ins/.test(h) ? 5 : h ? 1 : -1; const hitAny = ray.intersectObjects(on.made, false).length; if (s >= 0) goStep(s); else if (hitAny) goStep(1); }, true);
  cv.addEventListener('pointermove', e => { if (!on) return; eat(e); if (!drag) return; const p = page(e); if (!p || p.n !== drag.n) return; drag.moved = true; drag.q.x = cl(p.x - drag.x, .04, .96); drag.q.y = cl(p.y - drag.y, .04, .96); redraw(on, drag.n); }, true);
  for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, e => { if (!on) return; eat(e); if (drag?.moved) { hist.push(drag.was); draw(); save(on); } drag = null; }, true);
  cv.addEventListener('wheel', e => { if (on) { eat(e); e.preventDefault(); if (sel) edit(q => { q.w = cl(q.w * (e.deltaY < 0 ? 1.05 : .95), .15, .95); }); } }, { capture: true, passive: false });
  addEventListener('keydown', e => { if (!start.hidden) { e.stopImmediatePropagation(); if (e.key === 'Escape') start.hidden = true; return; } if (!on) return; e.stopImmediatePropagation(); if (e.target.tagName === 'INPUT') return; if (e.key === 'Escape') sel ? pickPhoto(null) : leave(); if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); $('#mk-undo').click(); } if (sel && e.key === 'Delete') body.querySelector('[title="احذفي الصورة"]')?.click(); }, true);

  return { paint, pageText: b => cfgOf(b).plan ? whereText(b.spread) : null, photo, shots, photos, syncPages, keyOf, create, begin, enter, leave, snap, crop, refresh, goStep, put: (k, f, im) => { pickFor = k; put(f, im); }, inside, tick() { const f = o.focus(); bar.hidden = !!on || !document.body.classList.contains('editing') || !f?.rec; }, get on() { return on; }, get rev() { return rev; }, get step() { return step; }, get sel() { return sel; }, BLANK, PRESETS, draw, $ };
}
