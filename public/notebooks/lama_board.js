// السبورة في الغرفة: عرض فقط (أوراق ودبابيس وخيوط). التحرير كله في «مسطور فل فيو»
import * as THREE from 'three';
import { holed } from './lama_flat.js?v=3';
import { noteLight, crease, fiber } from '../mastoor-full-view/real.js?v=1';
import { strokes as brushOn, loadBrushes } from '../mastoor-full-view/brush.js?v=2';
import { inkColor, inkLayer } from '../mastoor-full-view/ink.js?v=3';
import { TONE, TEX } from '../mastoor-full-view/sheet.js?v=12';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), rnd = s => { let t = s * 2654435761 >>> 0; return () => ((t = Math.imul(t ^ t >>> 15, 2246822519) + 0x9e3779b9 >>> 0) / 4294967296); };
const COLORS = ['#f1e8d2', '#f2d583', '#eba765', '#e79c8d', '#d3b4d2', '#b6cd9f', '#a7c6d6', '#fbfaf6'], INKS = ['#17178f', '#8f2f22', '#1f4a6b', '#2f5a37', '#b5651d', '#f6efe0'], ROPES = ['#ffffff', '#ff9a3d', '#e0523f', '#6fa8c9', '#8fb573', '#f0e2bf'];
const FONT = '"Lama Hand",cursive', AR = /[\u0590-\u08ff]/;
const SIZE = { note: [.078, .078], paper: [.128, .151], photo: [.105, .128], text: [.17, .1] };

export function makeBoard(o) {
  const { S, paper, polaroid, rope, react, still } = o, R = o.rect, Z = -.30;
  const root = new THREE.Group(); S.add(root); let items = [], ropes = [], ink = [], rev = 0, srev = 0, nid = 1, seedN = 7;
  const std = p => { const m = react(new THREE.MeshStandardMaterial(p)); m.shadowSide = THREE.DoubleSide; return m; }, dirty = (sh = true) => { rev++; if (sh) srev++; };

  // ---------- الحفظ: على جهازك فقط ----------
  const DB = () => new Promise((r, j) => { const q = indexedDB.open('lama-board', 1); q.onupgradeneeded = () => q.result.createObjectStore('s'); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
  const pack = () => ({ v: 1, items: items.map(({ g, cur, cv, tex, mat, mesh, pm, im, fim, z, ...keep }) => keep), ropes: ropes.map(({ a, b, sl, c }) => ({ a, b, sl, c })), ink });
  let saveT = 0; const store = () => { clearTimeout(saveT); saveT = setTimeout(async () => { try { const d = await DB(); d.transaction('s', 'readwrite').objectStore('s').put(pack(), 'board'); } catch (e) { console.warn('ما انحفظت السبورة', e); } }, 350); };
  async function load() { let d = null; try { const b = await DB(); d = await new Promise(r => { const q = b.transaction('s').objectStore('s').get('board'); q.onsuccess = () => r(q.result); q.onerror = () => r(null); }); } catch {} if (!d) try { d = await fetch('board/items.json').then(r => r.ok ? r.json() : null); } catch {} if (d) restore(d); }
  function restore(d) { ready = new Map(items.filter(i => i.im).map(i => [i.img, i.im])); for (const i of items) drop3(i); for (const r of ropes) dropRope(r); items = []; ropes = []; ink = d.ink ?? []; for (const i of d.items) add(i); for (const r of d.ropes) addRope(r); nid = Math.max(0, ...items.map(i => i.id)) + 1; ready.clear(); drawInk(); order(); for (const i of items) { i.cur.z = i.z; put(i); } for (const r of ropes) wake(r, true); dirty(); }
  let ready = new Map();      // صور مفكوكة ترجع بدون تحميل من جديد

  // ---------- الرسم على الورق ----------
  const lines = s => (s ?? '').split('\n');
  function layout(x, s, w, h, max, min) { // أكبر خط يكفي، ويصغر كل ما طال الكلام
    let out; for (let f = max; ; f *= .93) { x.font = `${f}px ${FONT}`; const lh = f * 1.2; out = { f, lh, L: [] }; let ok = true, off = 0;
      for (const raw of lines(s)) { const m = raw.match(/^\[( |x)\] ?/), box = m ? (m[1] === 'x' ? 2 : 1) : 0, body = raw.slice(m ? m[0].length : 0), pad = box ? f * 1.05 : 0, rtl = AR.test(body || s), head = off, skip = m ? m[0].length : 0; let cur = '', st = 0;
        const push = (t, a, first) => out.L.push({ t, a: head + skip + a, box: first ? box : 0, pad, rtl, raw: head });
        let first = true; for (const w1 of body.split(/(?<= )/)) { if (cur && x.measureText((cur + w1).trimEnd()).width > w - pad) { push(cur, st, first); first = false; st += cur.length; cur = w1; } else cur += w1; if (x.measureText(w1.trimEnd()).width > w - pad) ok = false; }
        push(cur, st, first); off += raw.length + 1; }
      if ((ok && out.L.length * lh <= h) || f <= min) return out; } }
  const grain = (() => { const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d'); x.drawImage(paper, paper.width * .2, paper.height * .12, paper.width * .6, paper.width * .6, 0, 0, 1024, 1024); const d = x.getImageData(0, 0, 1024, 1024), a = d.data; let m = 0; for (let i = 0; i < a.length; i += 16) m += a[i + 1]; m /= a.length / 16; for (let i = 0; i < a.length; i += 4) { const v = clamp(128 + (a[i + 1] - m) * 1.5, 0, 255) * 1.9; a[i] = a[i + 1] = a[i + 2] = clamp(v, 0, 255); } x.putImageData(d, 0, 0); return c; })();
  const strokes = (x, st, W, H) => brushOn(x, st, W, H);
  function area(i) { return i.t === 'paper' ? [.13, i.pin ? .105 : .06, .8, i.pin ? .83 : .87] : i.t === 'photo' ? [.08, .815, .84, .135] : i.t === 'text' ? [.02, .02, .96, .96] : [.09, .1, .82, .8]; }
  // حواف مستقيمة وأركان ناعمة
  const clean = (x, W, H) => { const e = W * .012; x.beginPath(); x.roundRect(e, e, W - 2 * e, H - 2 * e, W * .014); };
  const TXI = {}, texture = k => { if (!TXI[k]) { const m = TXI[k] = new Image(); m.onload = () => { items.forEach(draw); dirty(); }; m.src = new URL(`../mastoor-full-view/lib/paper_${k}.png`, import.meta.url).href; } return TXI[k].complete && TXI[k].naturalWidth ? TXI[k] : null; };
  function ruleOn(x, W, H, w, rl) { if (!rl || rl === 'plain') return; const mm = W / (w * 1000), gap = 6.92 * mm, m = gap * .6; x.save(); x.globalAlpha = .5; x.strokeStyle = x.fillStyle = '#6f6a66'; x.lineWidth = Math.max(1, .22 * mm); x.beginPath(); if (rl === 'dots') { for (let Y = gap; Y < H - m; Y += gap) for (let X = m; X <= W - m; X += gap) { x.moveTo(X + mm * .3, Y); x.arc(X, Y, mm * .3, 0, 7); } x.fill(); } else { for (let Y = gap; Y < H - m; Y += gap) { x.moveTo(m, Y); x.lineTo(W - m, Y); } if (rl === 'grid') for (let X = m; X <= W - m; X += gap) { x.moveTo(X, m); x.lineTo(X, H - m); } x.stroke(); } x.restore(); }
  // ورقة ملاحظات جديدة من نافذة الورق
  function addNote({ c, tx, sq, fold, rl }) { const n = items.filter(i => i.t === 'note').length, i = add({ t: 'note', x: R.x + R.w * (.2 + (n * .23) % .62), y: R.y + R.h * (.3 + (n * .17) % .4), r: ((n % 3) - 1) * .04, c, pin: 1, s: '', wh: [.078, sq ? .078 : .104], ...(tx ? { tx } : {}), ...(rl !== 'plain' ? { rl } : {}), ...(fold ? { fold: { ...fold } } : {}) }); order(); i.cur.z = i.z; put(i); dirty(); store(); }
  // طيّة الورقة (يمين، يسار، فوق، السفلي) بدرجة ١٠ / ٢٠ / ٣٠
  function foldNote(x, c, W, H, f) { const src = document.createElement('canvas'); src.width = W; src.height = H; src.getContext('2d').drawImage(c, 0, 0); const h = f.s === 'r' || f.s === 'l', far = f.s === 'r' || f.s === 'b', S = h ? W : H, C = h ? H : W, L = Math.round(S * (f.s === 'b' ? .46 : .28)), o = far ? S - L : L, th = f.a * 1.7 * Math.PI / 180, N = 48, d = far ? 1 : -1;
    if (h) x.clearRect(far ? o : 0, 0, L, H); else x.clearRect(0, far ? o : 0, W, L);
    for (let k = 0; k < N; k++) { const t = k * L / N, w = L / N, s0 = far ? o + t : o - t - w, a = o + d * t * Math.cos(th), b = o + d * (t + w) * Math.cos(th), at = Math.min(a, b), len = Math.abs(b - a) + .8, q = 1 - .16 * (f.a / 30) * (k + 1) / N, off = C * (1 - q) / 2; if (h) x.drawImage(src, s0, 0, w, H, at, off, len, H * q); else x.drawImage(src, 0, s0, W, w, off, at, W * q, len); }
    const end = o + d * L * Math.cos(th), g = h ? x.createLinearGradient(o, 0, end, 0) : x.createLinearGradient(0, o, 0, end), v = f.a / 30;
    if (far) { g.addColorStop(0, `rgba(40,22,8,${.12 + .26 * v})`); g.addColorStop(.35, `rgba(40,22,8,${.06 + .14 * v})`); g.addColorStop(1, `rgba(255,255,255,${.1 * v})`); } else { g.addColorStop(0, `rgba(255,255,255,${.2 + .4 * v})`); g.addColorStop(.6, `rgba(255,255,255,${.1 * v})`); g.addColorStop(1, `rgba(40,22,8,${.08 + .14 * v})`); }
    x.save(); x.globalCompositeOperation = 'source-atop'; x.fillStyle = g; const lo = Math.min(o, end); if (h) x.fillRect(lo, 0, Math.abs(end - o), H); else x.fillRect(0, lo, W, Math.abs(end - o));
    const lw = Math.max(1.5, S * .006); for (const [col, p] of [[`rgba(60,35,10,${.22 + .2 * v})`, o - (far ? 0 : lw)], ['rgba(255,255,255,.7)', o - (far ? lw : 0)]]) { x.fillStyle = col; if (h) x.fillRect(p, 0, lw, H); else x.fillRect(0, p, W, lw); } x.restore(); }
  function draw(i) {
    if (i.t === 'pin') return; if (i.flat) { if (!i.fim) { i.fim = new Image(); i.fim.onload = () => { draw(i); dirty(); }; i.fim.src = i.flat; } const m = i.fim; if (m.complete && m.naturalWidth) { i.cv.width = m.naturalWidth; i.cv.height = m.naturalHeight; i.tex.dispose(); i.cv.getContext('2d').drawImage(m, 0, 0); i.tex.needsUpdate = true; } return; } if (i.t === 'cut') return; const [w, h] = size(i), W = i.t === 'photo' && i.im ? Math.round(clamp(i.im.width / .872, 1280, 2048)) : 704, H = Math.round(W * h / w), c = i.cv; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; i.tex.dispose(); } const x = c.getContext('2d'); x.clearRect(0, 0, W, H);
    if (i.t === 'note') { x.save(); clean(x, W, H); x.clip(); x.fillStyle = i.tx ? TONE[i.tx] ?? '#efe4c9' : i.c; x.fillRect(0, 0, W, H); const t = i.tx && TEX.includes(i.tx) && texture(i.tx); if (t) { const q = Math.max(W / t.naturalWidth, H / t.naturalHeight); x.drawImage(t, (W - t.naturalWidth * q) / 2, (H - t.naturalHeight * q) / 2, t.naturalWidth * q, t.naturalHeight * q); } else { x.globalCompositeOperation = 'multiply'; x.drawImage(grain, 0, 0, W, H); x.globalCompositeOperation = 'source-over'; } noteLight(x, W, H); ruleOn(x, W, H, w, i.rl); x.restore(); }
    if (i.t === 'paper') { x.save(); clean(x, W, H); x.clip(); x.drawImage(paper, paper.width * .14, paper.height * .12, paper.width * .72, paper.height * .76, 0, 0, W, H); if (i.c !== COLORS[0]) { x.globalCompositeOperation = 'source-atop'; x.globalAlpha = .55; x.fillStyle = i.c; x.fillRect(0, 0, W, H); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; } crease(x, W, H); x.restore(); }
    if (i.t === 'photo') { x.drawImage(polaroid, 0, 0, W, H); if (i.im) { const bx = W * .066, by = H * .061, bw = W * .872, bh = H * .735, q = Math.max(bw / i.im.width, bh / i.im.height); x.save(); x.beginPath(); x.rect(bx, by, bw, bh); x.clip(); x.drawImage(i.im, bx + (bw - i.im.width * q) / 2, by + (bh - i.im.height * q) / 2, i.im.width * q, i.im.height * q); x.restore(); } }
    if (i.st?.length) { const l = document.createElement('canvas'); l.width = W; l.height = H; strokes(l.getContext('2d'), i.st, W, H); x.drawImage(l, 0, 0); l.width = l.height = 0; }
    const [ax, ay, aw, ah] = area(i), bx = ax * W, by = ay * H, bw = aw * W, bh = ah * H, one = i.t === 'photo', T = layout(x, i.s, bw, bh, i.t === 'note' ? W * .2 : i.t === 'text' ? W * .15 : one ? bh * .8 : W * .092, W * .026);
    x.fillStyle = x.strokeStyle = inkColor(i.ic); x.textBaseline = 'alphabetic'; const inked = []; const y0 = by + (one ? (bh - T.L.length * T.lh) / 2 : i.t === 'note' ? Math.max(0, Math.min(bh * .12, (bh - T.L.length * T.lh) / 2)) : 0);
    T.L.forEach((l, n) => { const y = y0 + n * T.lh, base = y + T.f * .84, right = bx + bw; x.font = `${T.f}px ${FONT}`; x.direction = l.rtl ? 'rtl' : 'ltr'; x.textAlign = one ? 'center' : l.rtl ? 'right' : 'left'; const X = one ? bx + bw / 2 : l.rtl ? right - l.pad : bx + l.pad; inked.push({ t: l.t, x: X, y: base, align: x.textAlign, rtl: l.rtl, o: l.box === 2 ? .55 : 1 });
      if (l.box) { const s = T.f * .58, qx = l.rtl ? right - s : bx, qy = base - s * .98; x.lineWidth = T.f * .055; x.strokeRect(qx, qy, s, s); if (l.box === 2) { x.lineWidth = T.f * .09; x.beginPath(); x.moveTo(qx + s * .15, qy + s * .5); x.lineTo(qx + s * .42, qy + s * .8); x.lineTo(qx + s * 1.05, qy - s * .12); x.stroke(); } } });
    if (inked.length) x.drawImage(inkLayer(W, H, inked, T.f, FONT, i.ic, undefined, i.seed), 0, 0);
    if (i.t === 'note' || i.t === 'paper') fiber(x, W, H, grain);
    if (i.t === 'note' && i.fold) foldNote(x, c, W, H, i.fold);
    i.tex.needsUpdate = true;
  }
  const size = i => i.wh ? i.wh : i.t === 'photo' ? SIZE.photo : i.t === 'text' ? SIZE.text : SIZE[i.t] ?? [.02, .02];

  // ---------- الدبوس: نحاس، محوره للأمام ----------
  const pinG = new THREE.LatheGeometry([[0, 0], [.0006, .0005], [.0006, .007], [.0034, .0072], [.0042, .0078], [.0042, .0086], [.0026, .0094], [.0022, .0125], [.0028, .0142], [.0046, .0152], [.0052, .0162], [.0051, .0172], [.0042, .0181], [.0022, .0187], [0, .0188]].map(p => new THREE.Vector2(...p)), 36); pinG.rotateX(Math.PI / 2);
  const pinMat = std({ color: '#e3ad45', metalness: .42, roughness: .27 }), pinMesh = () => { const m = new THREE.Mesh(pinG, pinMat); m.castShadow = m.receiveShadow = true; m.scale.setScalar(.92); return m; };
  function sheetGeo(i) { const [w, h] = size(i), g = new THREE.PlaneGeometry(w, h, 18, 18), p = g.attributes.position, r = rnd(i.seed + 3), a = [r(), r(), r(), r()], f = i.t === 'text' ? 0 : i.t === 'photo' || i.t === 'cut' ? .5 : 1; for (let k = 0; k < p.count; k++) { const u = p.getX(k) / w * 2, v = p.getY(k) / h * 2, e = (s, t, q) => q * Math.pow(clamp((u * s + v * t) / 2 + .18), 3); p.setZ(k, f * (.0008 + .0062 * (e(-1, -1, a[0]) + e(1, -1, .4 + a[1] * .6)) + .003 * (e(-1, 1, a[2]) + e(1, 1, a[3])) + .0012 * (1 - v) / 2)); } g.computeVertexNormals(); return g; }
  function add(d) {
    const i = { r: 0, k: 1, c: COLORS[0], ic: INKS[0], s: '', pin: d.t === 'note' || d.t === 'text' ? 0 : 1, st: [], seed: ++seedN * 31 % 997, id: nid++, ...d }; i.st ??= []; i.g = new THREE.Group(); i.cur = { x: i.x, y: i.y, z: Z, r: i.r, k: i.k };
    if (i.t === 'pin') { i.g.add(i.pm = pinMesh()); }
    else { i.cv = document.createElement('canvas'); i.tex = new THREE.CanvasTexture(i.cv); i.tex.colorSpace = THREE.SRGBColorSpace; i.tex.anisotropy = o.ani; const tx = i.t === 'text' || !!i.mx; i.mat = std({ map: i.tex, roughness: .9, side: tx ? THREE.FrontSide : THREE.DoubleSide, ...(tx ? { transparent: true, depthWrite: false } : { alphaTest: .5, alphaToCoverage: true }) }); if (!tx) holed(i.mat); i.mesh = new THREE.Mesh(sheetGeo(i), i.mat); i.mesh.castShadow = !tx || !!i.mx && (i.mx.a ?? 1) > .6 && !(i.mx.f > .1); i.mesh.receiveShadow = true; i.g.add(i.mesh); i.pm = pinMesh(); i.pm.position.set(0, size(i)[1] / 2 - .0085, .001); i.pm.visible = !!i.pin; i.g.add(i.pm); if (i.img && ready.has(i.img)) i.im = ready.get(i.img); else if (i.img) { const im = new Image(); im.onload = () => { i.im = im; draw(i); dirty(); }; im.src = i.img; } }
    root.add(i.g); items.push(i); put(i); draw(i); return i;
  }
  const drop3 = i => { root.remove(i.g); i.mesh?.geometry.dispose(); i.mat?.dispose(); i.tex?.dispose(); if (i.cv) i.cv.width = i.cv.height = 0; };
  const order = () => items.forEach((i, n) => { i.z = Z + .0004 + (i.t === 'text' ? .0002 : i.t === 'pin' ? 0 : n * Math.min(.0007, .005 / items.length)); });
  function put(i) { const q = i.cur; i.g.position.set(q.x, q.y, q.z); i.g.rotation.z = q.r; i.g.scale.setScalar(q.k); i.g.visible = i.x > R.x && i.x < R.x + R.w && i.y > R.y && i.y < R.y + R.h; if (i.pm && i.t !== 'pin') i.pm.scale.setScalar(.92 / q.k); }

  // ---------- الخيوط ----------
  const ropeMats = {}, ropeMat = c => ropeMats[c] ??= std({ map: c === ROPES[0] ? rope[0] : null, color: c === ROPES[0] ? '#d8b48a' : c, normalMap: rope[1], normalScale: new THREE.Vector2(.6, .6), roughness: .85 });
  const anchor = i => { const h = i.t === 'pin' ? 0 : size(i)[1] / 2 - .0085, q = i.cur; return new THREE.Vector3(q.x - Math.sin(q.r) * h * q.k, q.y + Math.cos(q.r) * h * q.k, q.z + (i.pin || i.t === 'pin' ? .0112 : .0098)); };
  const byId = id => items.find(i => i.id === id), N = 22;
  function addRope(d) { const r = { sl: .1, c: ROPES[0], ...d }; r.m = new THREE.Mesh(new THREE.BufferGeometry(), ropeMat(r.c)); r.m.castShadow = r.m.receiveShadow = true; root.add(r.m); ropes.push(r); r.m.visible = [r.a, r.b].every(id => byId(id)?.g.visible); wake(r, true); return r; }
  const dropRope = r => { root.remove(r.m); r.m.geometry.dispose(); };
  function wake(r, reset) { r.hot = 1.6; if (reset || !r.p) { const a = anchor(byId(r.a)), b = anchor(byId(r.b)); r.p = Array.from({ length: N }, (_, k) => a.clone().lerp(b, k / (N - 1))); r.q = r.p.map(p => p.clone()); } }
  function simRope(r, dt) { if (r.hot <= 0) return false; r.hot -= dt; const A = anchor(byId(r.a)), B = anchor(byId(r.b)), d = A.distanceTo(B), L = Math.max(.004, d * (1 + r.sl)) / (N - 1), n = still ? 40 : 3;
    for (let it = 0; it < n; it++) { const g = 6 * (1 / 180) ** 2; for (let k = 1; k < N - 1; k++) { const p = r.p[k], q = r.q[k], vx = (p.x - q.x) * .955, vy = (p.y - q.y) * .955; q.copy(p); p.x += vx; p.y += vy - g; } for (let s = 0; s < 26; s++) { r.p[0].copy(A); r.p[N - 1].copy(B); for (let k = 0; k < N - 1; k++) { const a = r.p[k], b = r.p[k + 1], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1e-6, f = (l - L) / l * .5; a.x += dx * f; a.y += dy * f; b.x -= dx * f; b.y -= dy * f; } } r.p[0].copy(A); r.p[N - 1].copy(B); for (let k = 1; k < N - 1; k++) { const t = k / (N - 1); r.p[k].z = Math.max(A.z + (B.z - A.z) * t - Math.sin(t * Math.PI) * .001, Z + .0098); } }
    const c = new THREE.CatmullRomCurve3(r.p), len = c.getLength(), old = r.m.geometry; r.m.geometry = new THREE.TubeGeometry(c, 60, .00095, 7); const uv = r.m.geometry.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * len / .006); old.dispose(); return true; }

  // ---------- الحبر على اللوحة مباشرة ----------
  let inkM = null; const drawInk = () => { if (!ink.length) { if (inkM) { root.remove(inkM); inkM.geometry.dispose(); inkM.material.map.dispose(); inkM.material.dispose(); inkM = null; } return; }
    if (!inkM) { const c = document.createElement('canvas'); c.width = 4096; c.height = Math.round(4096 * R.h / R.w); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = o.ani; inkM = new THREE.Mesh(new THREE.PlaneGeometry(R.w, R.h), std({ map: t, transparent: true, depthWrite: false, roughness: .95 })); inkM.position.set(R.x + R.w / 2, R.y + R.h / 2, Z + .0003); inkM.receiveShadow = true; root.add(inkM); }
    const t = inkM.material.map, c = t.image, x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); strokes(x, ink, c.width, c.height); t.needsUpdate = true; };

  // ---------- كل إطار: الأوراق ثابتة، والخيوط تتأرجح لين تهدأ ----------
  function tick(dt, pos, vis) { root.position.set(...pos); root.visible = vis; for (const r of ropes) if (simRope(r, dt)) dirty(); }
  Promise.all([document.fonts?.load('40px "Lama Hand"', 'لمى Abc')].map(p => Promise.resolve(p).catch(() => {}))).then(() => { items.forEach(draw); dirty(); }); load(); loadBrushes().then(m => { if (m.size) { items.forEach(draw); drawInk(); dirty(); } });
  return { tick, addNote, reload: load, get rev() { return rev; }, get srev() { return srev; }, get items() { return items; }, root, pack, load: d => { restore(d); store(); } };
}
