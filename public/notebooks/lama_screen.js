// ستارة اللوحة البيضاء: تنسحب من خشب السبورة، طبقة فيكتور (مربعات · نقاط · سادة) ورسم بالقلم،
// وحفظ اللوحات واستعادتها، وزر ملء الشاشة لكل عنصر
import * as THREE from 'three';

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
  const { S, C, R, cv, VP, books, still } = o;
  const X0 = .15, W = .704, TOP = .604, H = .448, Z = -.244, COLS = 3, PER = 6;
  R.localClippingEnabled = true;
  const clip = [new THREE.Plane(new THREE.Vector3(0, -1, 0), TOP)];
  const flat = (color, extra) => new THREE.MeshBasicMaterial({ color, toneMapped: false, side: THREE.DoubleSide, clippingPlanes: clip, ...extra });
  const rect = (w, h, m, x, y, z) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); q.position.set(x, y, z); return q; };

  // ---------- المجسم: قماش أبيض ينزل، وتحته عارضة وشريط سحب ----------
  const root = new THREE.Group(); S.add(root);
  const cloth = rect(W, 1, flat(0xfcfbf8), X0 + W / 2, TOP, Z); root.add(cloth);
  const layer = new THREE.Group(); root.add(layer);          // الرسم ملصوق بالقماش وينزل معه
  const hem = new THREE.Group(); root.add(hem);
  hem.add(rect(W + .008, .008, flat(0xd9d5cc, { clippingPlanes: null }), X0 + W / 2, 0, Z + .001));
  const tabM = flat(0xf4f1ea, { clippingPlanes: null });
  hem.add(rect(.022, .014, tabM, X0 + W / 2, -.01, Z + .001));
  const knob = new THREE.Mesh(new THREE.CircleGeometry(.011, 32), tabM); knob.position.set(X0 + W / 2, -.019, Z + .0012); hem.add(knob);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(.004, 24), flat(0x6b5a48, { clippingPlanes: null })); hole.position.set(X0 + W / 2, -.019, Z + .0014); hem.add(hole);

  // ---------- طبقة الفيكتور ----------
  const merged = (pos, color) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const m = new THREE.Mesh(g, flat(color)); m.frustumCulled = false; return m; };
  const quad = (P, ax, ay, bx, by, w, z) => { const l = Math.hypot(bx - ax, by - ay) || 1e-9, nx = -(by - ay) / l * w / 2, ny = (bx - ax) / l * w / 2; P.push(ax + nx, ay + ny, z, ax - nx, ay - ny, z, bx - nx, by - ny, z, ax + nx, ay + ny, z, bx - nx, by - ny, z, bx + nx, by + ny, z); };
  const disc = (P, x, y, r, z, n = 12) => { for (let k = 0; k < n; k++) { const a = k / n * 6.2831853, b = (k + 1) / n * 6.2831853; P.push(x, y, z, x + Math.cos(a) * r, y + Math.sin(a) * r, z, x + Math.cos(b) * r, y + Math.sin(b) * r, z); } };
  const STEP = .022, NX = Math.floor(W / STEP), NY = Math.floor(H / STEP), OX = X0 + (W - NX * STEP) / 2, OY = TOP - H + (H - NY * STEP) / 2;
  const patterns = {};
  { const P = []; for (let i = 0; i <= NX; i++) quad(P, OX + i * STEP, OY, OX + i * STEP, OY + NY * STEP, .0008, Z + .0004); for (let j = 0; j <= NY; j++) quad(P, OX, OY + j * STEP, OX + NX * STEP, OY + j * STEP, .0008, Z + .0004); patterns.grid = merged(P, 0xc3cdd6); }
  { const P = []; for (let i = 0; i <= NX; i++) for (let j = 0; j <= NY; j++) disc(P, OX + i * STEP, OY + j * STEP, .0012, Z + .0004, 10); patterns.dots = merged(P, 0x9aa0a8); }
  layer.add(patterns.grid, patterns.dots);
  const inkG = new THREE.Group(); layer.add(inkG);

  let pat = 'none', strokes = [], hist = [], rev = 0, p = 0, goal = 0, act = null, ink = INKS[0], erase = false;
  const dirty = () => { rev++; };
  const applyPat = () => { patterns.grid.visible = pat === 'grid'; patterns.dots.visible = pat === 'dots'; for (const b of el.querySelectorAll('.pat')) b.setAttribute('aria-pressed', b.dataset.p === pat); dirty(); };
  const world = ([u, v]) => [X0 + u * W, TOP - v * H];
  function strokeMesh(s, n) {
    const P = [], w = s.w, z = Z + .0008 + Math.min(n, 400) * 1e-6, pts = s.p.map(world);
    pts.forEach(([x, y], k) => { disc(P, x, y, w / 2, z, 10); if (k) quad(P, ...pts[k - 1], x, y, w, z); });
    const m = merged(P, s.c); m.renderOrder = 2 + n; return m;
  }
  const rebuild = () => { for (const m of inkG.children) { m.geometry.dispose(); m.material.dispose(); } inkG.clear(); strokes.forEach((s, n) => inkG.add(strokeMesh(s, n))); dirty(); };

  // ---------- التخزين على جهازك ----------
  let dbP = null; const DB = () => dbP ??= new Promise((r, j) => { const q = indexedDB.open('lama-screen', 1); q.onupgradeneeded = () => { q.result.createObjectStore('cur'); q.result.createObjectStore('saves', { keyPath: 'id' }); }; q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
  const req = async (store, mode, fn) => { const d = await DB(); return new Promise((r, j) => { const t = d.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => r(q.result); t.onerror = t.onabort = () => j(t.error); }); };
  const keepCur = () => req('cur', 'readwrite', s => s.put({ pat, strokes }, 'screen')).catch(() => {});
  const mark = () => { hist.push(JSON.stringify(strokes)); if (hist.length > 60) hist.shift(); };

  // ---------- الواجهة ----------
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const el = document.createElement('div'); el.id = 'ln';
  el.innerHTML = ['grid', 'dots', 'none'].map((k, i) => `<button class="pat" data-p="${k}" title="${['مربعات', 'نقاط', 'سادة'][i]}" aria-label="${['مربعات', 'نقاط', 'سادة'][i]}" aria-pressed="false" hidden>${svg(I[k])}</button>`).join('') +
    `<button class="pt fs" id="ln-saves" title="اللوحات المحفوظة" aria-label="اللوحات المحفوظة" hidden>${svg(I.saves)}</button><button class="pt fs" id="ln-wall" title="ملء الشاشة" aria-label="ملء الشاشة بالسبورة" hidden></button>` +
    books.map((b, i) => `<button class="pt fs bk" data-i="${i}" title="ملء الشاشة" aria-label="ملء الشاشة بدفتر ${o.names[i]}" hidden></button>`).join('') +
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

  // ---------- ملء الشاشة ----------
  $('#ln-wall').onclick = () => o.atWall() ? o.home() : o.wall();
  for (const b of el.querySelectorAll('.bk')) b.onclick = () => o.fill(+b.dataset.i);

  // ---------- الحفظ والاستعادة ----------
  let page = 0;
  const px = (x, y, z) => { const v = new THREE.Vector3(x, y, z).project(C); return [VP.x + (v.x + 1) / 2 * VP.w, VP.y + (1 - v.y) / 2 * VP.h, v.z]; };
  function shot() { // صورة مصغرة من نفس المشهد
    R.render(S, C); const k = cv.width / cv.clientWidth, [ax, ay] = px(X0, TOP, Z), [bx, by] = px(X0 + W, TOP - H, Z), x = clamp(ax, 0, innerWidth - 2), y = clamp(ay, 0, innerHeight - 2), w = Math.max(2, clamp(bx, 0, innerWidth) - x), h = Math.max(2, clamp(by, 0, innerHeight) - y), c = document.createElement('canvas');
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
    const kind = p > .5 ? 'screen' : 'cork', data = kind === 'screen' ? { pat, strokes: structuredClone(strokes) } : structuredClone(o.board().pack());
    try { await req('saves', 'readwrite', s => s.put({ id: Date.now(), kind, data, thumb: shot() })); page = 0; await list('انحفظت'); } catch { list('ما انحفظت: المتصفح منع الحفظ'); }
  }
  function restore(q) {
    box.hidden = true; if (!o.atWall()) o.wall();
    if (q.kind === 'screen') { mark(); pat = q.data.pat; strokes = structuredClone(q.data.strokes); applyPat(); rebuild(); keepCur(); goal = 1; }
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
    if (p < .02 && !onHem) return;              // الستارة مرفوعة: السبورة تحتها تشتغل عادي
    eat(e); if (act) return; try { cv.setPointerCapture(e.pointerId); } catch {}
    if (onHem) { act = { k: 'pull', id: e.pointerId, y: e.clientY, dy: q.y - h, was: goal, moved: false }; return; }
    if (p < .999 || q.y < TOP - H || q.y > TOP || q.x < X0 || q.x > X0 + W) return;
    if (erase) { act = { k: 'rub', id: e.pointerId }; rub(q); return; }
    mark(); const s = { c: ink, w: .0024, p: [uv(q)] }; strokes.push(s); act = { k: 'ink', id: e.pointerId, s, m: strokeMesh(s, strokes.length - 1) }; inkG.add(act.m); dirty();
  }, true);
  addEventListener('pointermove', e => {
    if (!act) { if (e.target === cv && o.live()) { const q = at(e), h = hemY(), tab = q && Math.abs(q.x - (X0 + W / 2)) < .045 && q.y < h + .008 && q.y > h - .045; if (tab || p > .02) { cv.style.cursor = tab ? 'ns-resize' : 'crosshair'; eat(e); } } return; }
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
  for (const t of ['wheel', 'contextmenu']) addEventListener(t, e => { if (e.target === cv && o.live() && p > .02) eat(e); }, { capture: true, passive: false });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) { eat(e); box.hidden = true; } else if (o.live() && p > .5) { if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { eat(e); $('[data-a=un]').click(); } else if (e.key === 'Escape') { eat(e); goal = 0; } } }, true);

  // ---------- كل إطار ----------
  const place = (b, x, y, show) => { b.hidden = !show; if (show) { b.style.left = x + 'px'; b.style.top = y + 'px'; } };
  const icon = (b, on) => { if (b.dataset.on !== String(on)) { b.dataset.on = on; b.innerHTML = svg(on ? I.back : I.full); } };
  const seen = ([x, y, z]) => z < 1 && x > 20 && y > 20 && x < innerWidth - 20 && y < innerHeight - 20;
  function tick(dt) {
    if (!act || act.k !== 'pull') { const d = goal - p; if (d) { p = still || Math.abs(d) < .002 ? goal : p + d * (1 - Math.exp(-dt * 7)); dirty(); } }
    const vis = o.shown(), wall = o.atWall(), off = o.off(); root.visible = vis;
    cloth.scale.y = Math.max(1e-4, p * H); cloth.position.y = TOP - p * H / 2; cloth.visible = layer.visible = p > .002; layer.position.y = (1 - p) * H; hem.position.y = hemY() - .004;
    if (!wall && goal && !act) goal = 0;                  // تطلع من السبورة فترتفع الستارة
    const down = wall && p > .02; document.body.classList.toggle('ln-down', down && !off); el.style.display = off ? 'none' : '';
    const full = wall && p > .98;
    const [ax, ay] = px(X0 + .032, TOP - .032, Z);
    el.querySelectorAll('.pat').forEach((b, i) => place(b, ax + i * 52, ay, full));
    bar.hidden = !full;
    const rail = px(X0 + W - .022, TOP + .016, -.259), show = vis && seen(rail);
    const sx = wall ? 128 : 0;      // عند السبورة نترك مكان للعنوان
    place($('#ln-saves'), rail[0] - sx, rail[1], show);
    place($('#ln-wall'), rail[0] - 46 - sx, rail[1], show && p < .02 || show && wall); icon($('#ln-wall'), wall);
    const level = o.level();
    el.querySelectorAll('.bk').forEach((b, i) => {
      const k = books[i], g = k.group.position, on = level === 4 && o.focus() === i, q = px(g.x + (k.want ? .247 : .171), .03, g.z - .083), x = clamp(q[0], 26, innerWidth - 26);      // الزاوية العلوية من الدفتر نفسه، مثل رسمة لمى
      place(b, x, q[1], !wall && k.group.visible && (level ? o.focus() === i : !k.want && seen(q))); icon(b, on);
    });
    if (off) box.hidden = true;
  }

  req('cur', 'readonly', s => s.get('screen')).then(d => { if (d && !strokes.length) { pat = d.pat ?? 'none'; strokes = d.strokes ?? []; rebuild(); } applyPat(); }, () => applyPat());
  tools(); applyPat();
  return { tick, get rev() { return rev; }, get covers() { return p > .02; }, get p() { return p; }, get pattern() { return pat; }, get strokes() { return strokes; }, pull: v => { goal = v; } };
}
