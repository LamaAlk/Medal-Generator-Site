// ستارة اللوحة البيضاء: تنسحب من خشب السبورة، طبقة فيكتور (مربعات · نقاط · سادة) ورسم بالقلم،
// وحفظ اللوحات واستعادتها، وزر ملء الشاشة لكل عنصر
import * as THREE from 'three';
import { strokes as brushOn, loadBrushes } from '../mastoor-full-view/brush.js?v=1';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const INKS = ['#1c1c1e', '#d33a2c', '#1f63c6', '#2f8a4a'];
const I = {
  grid: 'M4 4h16v16H4zM4 9.33h16M4 14.66h16M9.33 4v16M14.66 4v16',
  dots: 'M6 6h.01M12 6h.01M18 6h.01M6 12h.01M12 12h.01M18 12h.01M6 18h.01M12 18h.01M18 18h.01',
  none: '',
  full: 'M14 4h6v6M20 4L4 20M10 20H4v-6',
  back: 'M20 10h-6V4M14 10l7-7M4 14h6v6M10 14l-7 7',
  saves: 'M5 4h12l2 2v14H5zM8 4v5h7V4M8 20v-6h8v6',
  er: 'M7 20h12M4 15l9-10 7 7-7 8H9z',
  undo: 'M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6',
  clear: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
  up: 'M12 20V6M6 12l6-6 6 6',
  close: 'M6 6l12 12M18 6L6 18'
};
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

const CSS = `
#ln{position:fixed;inset:0;pointer-events:none;z-index:3;direction:rtl}
#ln button{pointer-events:auto;font:inherit;border:0;cursor:pointer;touch-action:manipulation}
#ln [hidden]{display:none!important}
#ln svg{width:22px;height:22px;display:block;margin:auto;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
#ln .pt{position:fixed;width:38px;height:38px;padding:0;border-radius:50%;background:#1d130cb8;color:#f6ead6;transform:translate(-50%,-50%)}
#ln .pt:hover{background:#4a3322}
#ln .fs,#ln .fs:hover{width:44px;height:44px;border-radius:0;background:none;color:#fff;filter:drop-shadow(0 1px 2px #000c)}#ln .fs svg{width:26px;height:26px;stroke-width:1.7;transition:transform .15s}#ln .fs:hover svg{transform:scale(1.15)}
#ln .pat{position:fixed;width:44px;height:44px;padding:0;border-radius:50%;background:#e9e7e2;color:#333;transform:translate(-50%,-50%)}
#ln .pat[data-p=dots] svg{stroke-width:2.8}
#ln .pat[aria-pressed=true]{background:#2a1a10;color:#fff}
#ln #ln-pct{position:fixed;width:58px;height:58px;padding:0;border-radius:50%;background:conic-gradient(#2a1a10 var(--p),#cfcac1 0);color:#2a1a10;font-size:14px;font-weight:600;transform:translate(-50%,-50%);cursor:ew-resize;touch-action:none;isolation:isolate}#ln #ln-pct:before{content:"";position:absolute;inset:5px;border-radius:50%;background:#e9e7e2;z-index:-1}
#ln-bar{position:fixed;left:50%;bottom:38px;transform:translateX(-50%);display:flex;gap:4px;padding:5px;border-radius:28px;background:#efede8;pointer-events:auto;direction:rtl}
#ln-bar button{width:42px;height:42px;padding:0;border-radius:50%;background:none;color:#222}
#ln-bar button:hover{background:#dedbd4}
#ln-bar button[aria-pressed=true]{background:#2a1a10;color:#fff}
#ln-bar i{display:block;width:22px;height:22px;margin:auto;border-radius:50%}
#ln-bar [data-c][aria-pressed=true]{background:#d8d4cc}
#ln-box{position:fixed;inset:0;display:grid;place-items:center;background:#0009;pointer-events:auto}
#ln-box>div{width:min(860px,94vw);max-height:94vh;padding:16px;border-radius:24px;background:#241910;color:#f6ead6;display:flex;flex-direction:column;gap:12px}
#ln-box header{display:flex;gap:8px;align-items:center}
#ln-box header b{flex:1;font:400 30px/1.2 "Lama Hand","IBM Plex Sans Arabic",sans-serif}
#ln-box header button,#ln-box footer button{min-height:40px;padding:0 16px;border-radius:20px;background:#3a2a1d;color:inherit}
#ln-box #ln-new{background:#f6ead6;color:#2a1a10;font-weight:600}
#ln-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
#ln-grid figure{margin:0;position:relative}
#ln-grid .open{display:block;width:100%;padding:0;border-radius:12px;overflow:hidden;background:#3a2a1d;color:inherit}
#ln-grid img{display:block;width:100%;aspect-ratio:8/5;max-height:22vh;object-fit:cover}
#ln-grid span{display:block;padding:4px;font-size:13px}
#ln-grid .del{position:absolute;top:6px;left:6px;min-width:32px;height:32px;padding:0 8px;border-radius:16px;background:#1d130cd9;color:#fff}
#ln-box footer{display:flex;gap:10px;justify-content:center;align-items:center}
@media(max-width:600px){#ln-grid{grid-template-columns:repeat(2,1fr)}}
body.ln-down #giz,body.ln-down #pad,body.ln-down #map,body.ln-down #open-studio,body.ln-down #where,body.ln-down #read,body.ln-down #bd-bar,body.ln-down #bd-marks{display:none}
`;

export function makeScreen(o) {
  const { S, C, R, cv, VP, books, still, std } = o;
  const X0 = .157, W = .69, TOP = .604, H = .428, Z = -.2446, LIP = .6023, COLS = 3, PER = 6;
  R.localClippingEnabled = true;
  const clip = [new THREE.Plane(new THREE.Vector3(0, -1, 0), TOP + .004), new THREE.Plane(new THREE.Vector3(1, 0, 0), -X0 + .0005), new THREE.Plane(new THREE.Vector3(-1, 0, 0), X0 + W + .0005)], view = o.view;      // الرسم اللي يطلع برا القماش ما يبان بالغرفة
  const lit = (color, extra) => std({ color, roughness: .95, side: THREE.DoubleSide, clippingPlanes: clip, clipShadows: true, ...extra });      // قماش وحبر يستقبلون الضوء والظل

  // ---------- راس الستارة: صندوق خشبي بكورنيش مقعّر وحبّة سفلية، والقماش ينزل من فتحة تحته (على طراز علب خرائط المدارس القديمة) ----------
  const arc = (cz, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cz + Math.cos(a) * r, cy + Math.sin(a) * r]; });
  const HEAD = [[-.31, .633], [-.2292, .633], ...arc(-.2292, .6322, .0008, 90, 0, 4), [-.2284, .6298], ...arc(-.2292, .6298, .0008, 0, -90, 4), [-.2306, .629], ...arc(-.2306, .6205, .0079, 90, 180, 12), [-.2385, .6085], [-.2374, .6085], ...arc(-.2374, .6047, .0036, 90, -90, 14), [-.2395, .6011], [-.2395, .6125], [-.2494, .6125], [-.2494, .6011], [-.31, .6011]];
  const SLAT = [[-.0036, 0], [.0026, 0], ...arc(.0026, -.001, .001, 90, 0, 3), [.0036, -.0032], ...arc(.0024, -.0072, .0036, 75, -90, 12), [-.0026, -.0108], ...arc(-.0026, -.0098, .001, -90, -180, 3)];
  function mould(prof, x0, x1, vScale = 33) { // مقطع مسحوب على الطول، بحواف حادة عند الزوايا وناعمة على الأقواس
    const P = [], N = [], U = [], I = [], n = prof.length, dir = prof.map(([z, y], i) => { const [z2, y2] = prof[(i + 1) % n], l = Math.hypot(z2 - z, y2 - y) || 1; return [-(y2 - y) / l, (z2 - z) / l, l]; }); let v = 1;
    const nor = (i, e) => { const a = dir[i], b = dir[(e + n) % n], d = a[0] * b[0] + a[1] * b[1]; if (d < .8) return a; const z = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(z, y); return [z / l, y / l]; };
    for (let i = 0; i < n; i++) { const A = prof[i], B = prof[(i + 1) % n], l = dir[i][2], na = nor(i, i - 1), nb = nor(i, i + 1), k = P.length / 3; if (l < 1e-6) continue;
      for (const [x, u] of [[x0, 0], [x1, 1]]) { P.push(x, A[1], A[0], x, B[1], B[0]); N.push(0, na[1], na[0], 0, nb[1], nb[0]); U.push(u, v, u, v - l * vScale); } I.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); v -= l * vScale; }
    for (const [x, s] of [[x0, -1], [x1, 1]]) { const k = P.length / 3; for (const [z, y] of prof) { P.push(x, y, z); N.push(s, 0, 0); U.push(z * 1.42, y * vScale); } for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(prof.map(([z, y]) => new THREE.Vector2(z, y)), [])) s < 0 ? I.push(k + a, k + b, k + c) : I.push(k + a, k + c, k + b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g; }
  o.crown.geometry.dispose(); o.crown.geometry = mould(HEAD, .148, .856);

  // ---------- القماش: ينزل من الفتحة، ظله من المشهد نفسه، وأعلاه معتم شوي تحت الصندوق ----------
  const root = new THREE.Group(); S.add(root);
  const CX = 72, DROP = [0, .002, .004, .006, .009, .013, .018, .025, .035, .05, .07, .1, .14, .19, .25, .31, .37, H], clothG = new THREE.PlaneGeometry(W, 1, CX, DROP.length - 1); clothG.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(clothG.attributes.position.count * 3), 3));
  const clothM = lit(0xffffff, { vertexColors: true }), cloth = new THREE.Mesh(clothG, clothM); cloth.position.set(X0 + W / 2, 0, Z); cloth.frustumCulled = false; cloth.receiveShadow = true; root.add(cloth);
  function hang() { // تموّج خفيف جداً بالإضاءة فقط: السطح يبقى مستوي للكتابة
    const q = clothG.attributes.position.array, n = clothG.attributes.normal.array, c = clothG.attributes.color.array; let k = 0;
    for (const d of DROP) { const y = Math.max(TOP - d, TOP - p * H), t = Math.max(0, LIP - y), s = p * H - (TOP - y), ao = 1 - .5 * Math.exp(-t / .006) - .16 * Math.exp(-t / .035);
      for (let i = 0; i <= CX; i++, k += 3) { const u = i / CX, e = Math.min(u, 1 - u) * W, nx = .02 * Math.sin(u * 19 + .9 * Math.sin(s * 9)) + (u < .5 ? -1 : 1) * .13 * Math.exp(-e / .006), ny = .014 * Math.sin(s * 34 + u * 2.4); q[k + 1] = y; n[k] = nx; n[k + 1] = ny; n[k + 2] = 1; c[k] = .985 * ao; c[k + 1] = .975 * ao; c[k + 2] = .95 * ao; } }
    for (const a of ['position', 'normal', 'color']) clothG.attributes[a].needsUpdate = true; }
  const layer = new THREE.Group(); root.add(layer);          // الرسم ملصوق بالقماش وينزل معه
  // عارضة بنفس خشب الصندوق وحبّته، وحلقة نحاس للسحب
  const hem = new THREE.Group(); hem.position.z = Z; root.add(hem); const MX = X0 + W / 2;
  const slat = new THREE.Mesh(mould(SLAT, X0 - .001, X0 + W + .001), o.wood), eye = new THREE.Mesh(new THREE.CylinderGeometry(.0013, .0017, .003, 20), o.brass), ring = new THREE.Mesh(new THREE.TorusGeometry(.0056, .00095, 16, 56), o.brass);
  eye.position.set(MX, -.0118, 0); ring.position.set(MX, -.0182, .0004); ring.rotation.y = .16; hem.add(slat, eye, ring); for (const m of hem.children) m.receiveShadow = true;

  // ---------- طبقة الفيكتور ----------
  const merged = (pos, color) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const N = new Float32Array(pos.length); for (let k = 2; k < N.length; k += 3) N[k] = 1; g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); const m = new THREE.Mesh(g, lit(color)); m.frustumCulled = false; m.receiveShadow = true; return m; };
  const quad = (P, ax, ay, bx, by, w, z) => { const l = Math.hypot(bx - ax, by - ay) || 1e-9, nx = -(by - ay) / l * w / 2, ny = (bx - ax) / l * w / 2; P.push(ax + nx, ay + ny, z, ax - nx, ay - ny, z, bx - nx, by - ny, z, ax + nx, ay + ny, z, bx - nx, by - ny, z, bx + nx, by + ny, z); };
  const disc = (P, x, y, r, z, n = 12) => { for (let k = 0; k < n; k++) { const a = k / n * 6.2831853, b = (k + 1) / n * 6.2831853; P.push(x, y, z, x + Math.cos(a) * r, y + Math.sin(a) * r, z, x + Math.cos(b) * r, y + Math.sin(b) * r, z); } };
  const STEP = .022, NX = Math.floor(W / STEP), NY = Math.floor(H / STEP), OX = X0 + (W - NX * STEP) / 2, OY = TOP - H + (H - NY * STEP) / 2;
  const mats = [clothM], patterns = {}, geo = {      // حجم النقط وسماكة المربعات حسب النسبة
    grid(k) { const P = [], w = .0006 * k; for (let i = 0; i <= NX; i++) quad(P, OX + i * STEP, OY, OX + i * STEP, OY + NY * STEP, w, Z + .0004); for (let j = 0; j <= NY; j++) quad(P, OX, OY + j * STEP, OX + NX * STEP, OY + j * STEP, w, Z + .0004); return P; },
    dots(k) { const P = []; for (let i = 0; i <= NX; i++) for (let j = 0; j <= NY; j++) disc(P, OX + i * STEP, OY + j * STEP, .0012 * k, Z + .0004, k > 1.6 ? 24 : 14); return P; } };
  patterns.grid = merged(geo.grid(1), 0xa9b5c0); patterns.dots = merged(geo.dots(1), 0x7f858d); mats.push(patterns.grid.material, patterns.dots.material);
  layer.add(patterns.grid, patterns.dots);
  const inkG = new THREE.Group(); layer.add(inkG);

  let pat = 'none', strokes = [], hist = [], rev = 0, size = 100, sized = 100, p = 0, goal = 0, act = null, ink = INKS[0], erase = false;
  const dirty = () => { rev++; };
  const applyPat = () => { patterns.grid.visible = pat === 'grid'; patterns.dots.visible = pat === 'dots'; for (const b of el.querySelectorAll('.pat')) b.setAttribute('aria-pressed', b.dataset.p === pat); if (sized !== size) { sized = size; for (const k in geo) { const m = merged(geo[k](size / 100), 0); m.material.dispose(); patterns[k].geometry.dispose(); patterns[k].geometry = m.geometry; } } const z = $('#ln-pct'); z.textContent = size + '%'; z.setAttribute('aria-valuenow', size); z.style.setProperty('--p', (size - 25) / 3.75 + '%'); dirty(); };
  const resize = v => { size = Math.round(clamp(v, 25, 400) / 5) * 5; applyPat(); };
  // لوحات انحفظت على مقاس الستارة القديم: تنتقل بنفس النسب بدون تمطيط
  const fresh = d => { if (!d.g) for (const s of d.strokes ?? []) s.p = s.p.map(([u, v]) => [+(.5 + (u - .5) * .704 * (H / .448) / W).toFixed(4), v]); return d; };
  const world = ([u, v]) => [X0 + u * W, TOP - v * H];
  function strokeMesh(s, n) {
    const P = [], w = s.w, z = Z + .0008 + Math.min(n, 400) * 1e-6, pts = s.p.map(world);
    pts.forEach(([x, y], k) => { disc(P, x, y, w / 2, z, 10); if (k) quad(P, ...pts[k - 1], x, y, w, z); });
    const m = merged(P, s.c); m.renderOrder = 2 + n; return m;
  }
  // أقلام مسطور (ضغط وميل وملمس) تنرسم صورة على القماش بنفس محرك الفرش
  let inkP = null; function paintInk() { if (!inkP) { const c = document.createElement('canvas'); c.width = 4096; c.height = Math.round(4096 * H / W); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = R.capabilities.getMaxAnisotropy(); inkP = new THREE.Mesh(new THREE.PlaneGeometry(W, H), lit(0xffffff, { map: t, transparent: true, depthWrite: false })); inkP.position.set(X0 + W / 2, TOP - H / 2, Z + .0008); inkP.renderOrder = 2; inkP.receiveShadow = true; inkP.cv = c; layer.add(inkP); } const c = inkP.cv, x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); brushOn(x, strokes.map(s => s.b ? s : { ...s, w: s.w / W }), c.width, c.height); inkP.material.map.needsUpdate = true; inkP.visible = true; }
  const rebuild = () => { for (const m of inkG.children) { m.geometry.dispose(); m.material.dispose(); } inkG.clear(); if (strokes.some(s => s.b)) paintInk(); else { if (inkP) inkP.visible = false; strokes.forEach((s, n) => inkG.add(strokeMesh(s, n))); } dirty(); };

  // ---------- التخزين على جهازك ----------
  let dbP = null; const DB = () => dbP ??= new Promise((r, j) => { const q = indexedDB.open('lama-screen', 1); q.onupgradeneeded = () => { q.result.createObjectStore('cur'); q.result.createObjectStore('saves', { keyPath: 'id' }); }; q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
  const req = async (store, mode, fn) => { const d = await DB(); return new Promise((r, j) => { const t = d.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => r(q.result); t.onerror = t.onabort = () => j(t.error); }); };
  const keepCur = () => req('cur', 'readwrite', s => s.put({ g: 2, pat, size, strokes }, 'screen')).catch(() => {});
  const mark = () => { hist.push(JSON.stringify(strokes)); if (hist.length > 60) hist.shift(); };

  // ---------- الواجهة ----------
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const el = document.createElement('div'); el.id = 'ln';
  el.innerHTML = ['grid', 'dots', 'none'].map((k, i) => `<button class="pat" data-p="${k}" title="${['مربعات', 'نقاط', 'سادة'][i]}" aria-label="${['مربعات', 'نقاط', 'سادة'][i]}" aria-pressed="false" hidden>${svg(I[k])}</button>`).join('') + `<button id="ln-pct" role="slider" aria-label="حجم النقاط" aria-valuemin="25" aria-valuemax="400" title="اسحبي يمين أو يسار لتكبير وتصغير النقاط · نقرتين ترجعها 100%" hidden></button>` +
    `<button class="pt fs" id="ln-saves" title="اللوحات المحفوظة" aria-label="اللوحات المحفوظة" hidden>${svg(I.saves)}</button><button class="pt fs" id="ln-wall" title="ملء الشاشة" aria-label="ملء الشاشة بالسبورة" hidden></button>` +
    `<div id="ln-bar" role="group" aria-label="أدوات اللوحة البيضاء" hidden>${INKS.map(c => `<button data-c="${c}" aria-label="قلم"><i style="background:${c}"></i></button>`).join('')}<button data-a="er" title="ممحاة" aria-label="ممحاة">${svg(I.er)}</button><button data-a="un" title="تراجع" aria-label="تراجع">${svg(I.undo)}</button><button data-a="cl" title="مسح الكل" aria-label="مسح الكل">${svg(I.clear)}</button><button data-a="up" title="رفع الستارة" aria-label="رفع الستارة">${svg(I.up)}</button></div><div id="ln-box" role="dialog" aria-label="اللوحات المحفوظة" hidden></div>`;
  document.body.append(el);
  const $ = s => el.querySelector(s), bar = $('#ln-bar'), box = $('#ln-box');
  const tools = () => { for (const b of bar.children) b.setAttribute('aria-pressed', b.dataset.c ? !erase && b.dataset.c === ink : b.dataset.a === 'er' && erase); };
  bar.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const a = b.dataset.a;
    if (b.dataset.c) { ink = b.dataset.c; erase = false; }
    if (a === 'er') erase = !erase;
    if (a === 'un' && hist.length) { strokes = JSON.parse(hist.pop()); rebuild(); keepCur(); }
    if (a === 'cl' && strokes.length) { mark(); strokes = []; rebuild(); keepCur(); }
    if (a === 'up') goal = 0;
    tools();
  };
  for (const b of el.querySelectorAll('.pat')) b.onclick = () => { pat = b.dataset.p; applyPat(); keepCur(); };

  // دائرة النسبة: سحب، عجلة، أسهم، ونقرتين ترجع 100%
  { const z = $('#ln-pct'); let g = null;
    z.onpointerdown = e => { z.setPointerCapture(e.pointerId); g = { x: e.clientX, y: e.clientY, s: size }; }; z.onpointermove = e => { if (g) resize(g.s * Math.exp((e.clientX - g.x - e.clientY + g.y) / 130)); }; z.onpointerup = z.onpointercancel = () => { if (g) { g = null; keepCur(); } };
    z.ondblclick = () => { resize(100); keepCur(); }; z.onwheel = e => { e.preventDefault(); e.stopPropagation(); resize(size + (e.deltaY < 0 ? 10 : -10)); keepCur(); };
    z.onkeydown = e => { const d = { ArrowUp: 10, ArrowRight: 10, ArrowDown: -10, ArrowLeft: -10 }[e.key]; if (d) { eat(e); resize(size + d); keepCur(); } }; }
  // ---------- ملء الشاشة ----------
  $('#ln-wall').onclick = () => view ? o.edit(p > .5) : o.atWall() ? o.home() : o.wall();

  // ---------- الحفظ والاستعادة ----------
  let page = 0;
  const px = (x, y, z) => { const v = new THREE.Vector3(x, y, z).project(C); return [VP.x + (v.x + 1) / 2 * VP.w, VP.y + (1 - v.y) / 2 * VP.h, v.z]; };
  function shot() { // صورة مصغرة من نفس المشهد
    o.flatOff?.(); R.render(S, C); const k = cv.width / cv.clientWidth, [ax, ay] = px(X0, TOP, Z), [bx, by] = px(X0 + W, TOP - H, Z), x = clamp(ax, 0, innerWidth - 2), y = clamp(ay, 0, innerHeight - 2), w = Math.max(2, clamp(bx, 0, innerWidth) - x), h = Math.max(2, clamp(by, 0, innerHeight) - y), c = document.createElement('canvas');
    c.width = 400; c.height = Math.round(400 * h / w); c.getContext('2d').drawImage(cv, x * k, y * k, w * k, h * k, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .82);
  }
  async function list(note) {
    let all = []; try { all = (await req('saves', 'readonly', s => s.getAll())).reverse(); } catch { note = 'المتصفح منع الحفظ'; }
    const pages = Math.max(1, Math.ceil(all.length / PER)); page = clamp(page, 0, pages - 1);
    box.innerHTML = `<div><header><b>اللوحات المحفوظة</b><button id="ln-new">حفظ ${p > .5 ? 'اللوحة البيضاء' : 'السبورة'}</button><button id="ln-x" aria-label="إغلاق">إغلاق</button></header><div id="ln-grid"></div><footer></footer></div>`;
    const grid = box.querySelector('#ln-grid'), foot = box.querySelector('footer');
    if (note) foot.append(note); else if (!all.length) foot.append('ما فيه لوحات محفوظة على هذا الجهاز');
    for (const q of all.slice(page * PER, page * PER + PER)) {
      const f = document.createElement('figure'), open = document.createElement('button'), img = new Image(), cap = document.createElement('span'), del = document.createElement('button');
      open.className = 'open'; img.src = q.thumb; img.alt = ''; cap.textContent = (q.kind === 'screen' ? 'بيضاء' : 'السبورة') + ' · ' + new Date(q.id).toLocaleString('ar-SA-u-ca-gregory-nu-latn', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); open.append(img, cap);
      open.onclick = () => restore(q);
      del.className = 'del'; del.textContent = '✕'; del.setAttribute('aria-label', 'حذف اللوحة');
      del.onclick = async () => { if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = 'حذف؟'; return; } await req('saves', 'readwrite', s => s.delete(q.id)); list(); };
      f.append(open, del); grid.append(f);
    }
    if (pages > 1) for (const [t, d] of [['السابق', -1], ['التالي', 1]]) { const b = document.createElement('button'); b.textContent = t; b.disabled = page + d < 0 || page + d >= pages; b.onclick = () => { page += d; list(); }; foot.append(b); }
    box.querySelector('#ln-x').onclick = () => box.hidden = true;
    box.querySelector('#ln-new').onclick = save;
    box.hidden = false;
  }
  async function save() {
    const kind = p > .5 ? 'screen' : 'cork', data = kind === 'screen' ? { g: 2, pat, size, strokes: structuredClone(strokes) } : structuredClone(o.board().pack());
    try { await req('saves', 'readwrite', s => s.put({ id: Date.now(), kind, data, thumb: shot() })); page = 0; await list('انحفظت'); } catch { list('ما انحفظت: المتصفح منع الحفظ'); }
  }
  function restore(q) {
    box.hidden = true; if (!o.atWall()) o.wall();
    if (q.kind === 'screen') { mark(); const d = fresh(structuredClone(q.data)); pat = d.pat; size = d.size ?? 100; strokes = d.strokes; applyPat(); rebuild(); keepCur(); goal = 1; }
    else { goal = 0; o.board().load(structuredClone(q.data)); }
  }
  $('#ln-saves').onclick = () => { page = 0; list(); };
  box.onclick = e => { if (e.target === box) box.hidden = true; };

  // ---------- اللمس: السحب والرسم ----------
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -Z), hp = new THREE.Vector3();
  const at = e => { v2.set((e.clientX - VP.x) / VP.w * 2 - 1, 1 - (e.clientY - VP.y) / VP.h * 2); ray.setFromCamera(v2, C); return ray.ray.intersectPlane(plane, hp) ? { x: hp.x, y: hp.y } : null; };
  const uv = q => [+clamp((q.x - X0) / W).toFixed(4), +clamp((TOP - q.y) / H).toFixed(4)];
  const hemY = () => TOP - p * H;
  const eat = e => { e.stopImmediatePropagation(); e.preventDefault(); };
  function rub(q) { // الممحاة تشيل الخط كامل
    const hit = s => { const P = s.p.map(world); return P.some(([x, y], k) => { const [bx, by] = P[k + 1] ?? [x, y], dx = bx - x, dy = by - y, t = clamp(((q.x - x) * dx + (q.y - y) * dy) / (dx * dx + dy * dy || 1)); return Math.hypot(q.x - x - dx * t, q.y - y - dy * t) < .008 + s.w / 2; }); };
    const n = strokes.filter(s => !hit(s)); if (n.length !== strokes.length) { if (!act.marked) { mark(); act.marked = true; } strokes = n; rebuild(); }
  }
  addEventListener('pointerdown', e => {
    if (e.target !== cv || !o.live()) return; const q = at(e); if (!q) return;
    const h = hemY(), onHem = Math.abs(q.x - (X0 + W / 2)) < W / 2 && q.y < h + .008 && q.y > h - (Math.abs(q.x - (X0 + W / 2)) < .045 ? .045 : p > .02 ? .016 : .006);
    if ((view || p < .02) && !onHem) return;              // الستارة مرفوعة: السبورة تحتها تشتغل عادي
    eat(e); if (act) return; try { cv.setPointerCapture(e.pointerId); } catch {}
    if (onHem) { act = { k: 'pull', id: e.pointerId, y: e.clientY, dy: q.y - h, was: goal, moved: false }; return; }
    if (p < .999 || q.y < TOP - H || q.y > TOP || q.x < X0 || q.x > X0 + W) return;
    if (erase) { act = { k: 'rub', id: e.pointerId }; rub(q); return; }
    mark(); const s = { c: ink, w: .0024, p: [uv(q)] }; strokes.push(s); act = { k: 'ink', id: e.pointerId, s, m: strokeMesh(s, strokes.length - 1) }; inkG.add(act.m); dirty();
  }, true);
  addEventListener('pointermove', e => {
    if (!act) { if (e.target === cv && o.live()) { const q = at(e), h = hemY(), tab = q && Math.abs(q.x - (X0 + W / 2)) < .045 && q.y < h + .008 && q.y > h - .045; if (tab || !view && p > .02) { cv.style.cursor = tab ? 'ns-resize' : 'crosshair'; eat(e); } } return; }
    if (e.pointerId !== act.id) return; eat(e); const q = at(e); if (!q) return;
    if (act.k === 'pull') { if (Math.abs(e.clientY - act.y) > 6) act.moved = true; if (act.moved) { p = goal = clamp((TOP - (q.y - act.dy)) / H); dirty(); } return; }
    if (act.k === 'rub') return rub(q);
    const n = uv(q), l = act.s.p.at(-1); if (Math.hypot((n[0] - l[0]) * W, (n[1] - l[1]) * H) < .0012) return; act.s.p.push(n);
    const at2 = inkG.children.indexOf(act.m); act.m.geometry.dispose(); act.m.material.dispose(); inkG.remove(act.m); act.m = strokeMesh(act.s, at2); inkG.add(act.m); dirty();
  }, true);
  const up = e => {
    if (!act || e.pointerId !== act.id) return; eat(e); const a = act; act = null;
    if (a.k === 'pull') goal = !a.moved ? (a.was > .5 ? 0 : 1) : a.was > .5 ? (p < .75 ? 0 : 1) : (p > .2 ? 1 : 0); else keepCur();
  };
  addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
  for (const t of ['wheel', 'contextmenu']) addEventListener(t, e => { if (e.target === cv && !view && o.live() && p > .02) eat(e); }, { capture: true, passive: false });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) { eat(e); box.hidden = true; } else if (o.live() && p > .5) { if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { eat(e); $('[data-a=un]').click(); } else if (e.key === 'Escape') { eat(e); goal = 0; } } }, true);

  // ---------- كل إطار ----------
  const place = (b, x, y, show) => { b.hidden = !show; if (show) { b.style.left = x + 'px'; b.style.top = y + 'px'; } };
  const icon = (b, on) => { if (b.dataset.on !== String(on)) { b.dataset.on = on; b.innerHTML = svg(on ? I.back : I.full); } };
  const seen = ([x, y, z]) => z < 1 && x > 20 && y > 20 && x < innerWidth - 20 && y < innerHeight - 20;
  let hung = -1, srev = 0;
  function tick(dt) {
    if (!act || act.k !== 'pull') { const d = goal - p; if (d) { p = still || Math.abs(d) < .002 ? goal : p + d * (1 - Math.exp(-dt * 7)); dirty(); } }
    const vis = o.shown(), wall = o.atWall(), off = o.off(); root.visible = vis;
    if (hung !== p) { hung = p; hang(); srev++; } const cast = o.cast(); if (cloth.castShadow !== cast) { srev++; for (const m of [cloth, ...hem.children]) m.castShadow = cast; }
    cloth.visible = layer.visible = p > .002; layer.position.y = (1 - p) * H; hem.position.y = hemY();
    if (!wall && goal && !act) goal = 0;                  // تطلع من السبورة فترتفع الستارة
    const down = !view && wall && p > .02; document.body.classList.toggle('ln-down', down && !off); el.style.display = off ? 'none' : '';
    const full = !view && wall && p > .98;
    const [ax, ay] = px(X0 + .032, TOP - .032, Z);
    el.querySelectorAll('.pat').forEach((b, i) => place(b, ax + i * 52, ay, full));
    place($('#ln-pct'), ax + 3 * 52 + 8, ay, full && pat !== 'none');
    bar.hidden = !full;
    const rail = px(X0 + W - .022, .6145, -.2385), show = vis && seen(rail);
    const sx = wall ? 128 : 0;      // عند السبورة نترك مكان للعنوان
    place($('#ln-saves'), rail[0] - sx, rail[1], show);
    place($('#ln-wall'), rail[0] - 46 - sx, rail[1], show); icon($('#ln-wall'), !view && wall);
    if (off) box.hidden = true;
  }

  const reload = () => req('cur', 'readonly', s => s.get('screen')).then(d => { if (d && (view || !strokes.length)) { fresh(d); pat = d.pat ?? 'none'; size = d.size ?? 100; strokes = d.strokes ?? []; rebuild(); if (strokes.some(s => s.b)) loadBrushes().then(rebuild); } applyPat(); }, () => applyPat()); reload(); if (view) { const b = $('#ln-wall'); b.title = 'تحرير السبورة'; b.setAttribute('aria-label', 'تحرير السبورة'); }
  tools(); applyPat();
  return { tick, reload, mats, resize, get size() { return size; }, get srev() { return srev; }, get rev() { return rev; }, get covers() { return p > .02; }, get p() { return p; }, get pattern() { return pat; }, get strokes() { return strokes; }, pull: v => { goal = v; } };
}
