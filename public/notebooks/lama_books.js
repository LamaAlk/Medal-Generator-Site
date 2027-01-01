// دفاتر لمى الخفيفة — Three.js
// الغلاف: شبكة واحدة ~2700 مضلع تنتقل بين أوضاع الفتح المأخوذة من بلندر.
// الورق: كتلتان مسطحتان عليهما صورة حواف الورق، والورقة المقلوبة وحدها تنحني وقت الحركة ثم تختفي.
import * as THREE from 'three';
import { makeEdge } from './lama_edge.js?v=3';
import { bump, calm } from '../mastoor-full-view/bump.js?v=2';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = t => t * t * (3 - 2 * t);
const SHEETS = 240, SEG = 16;
// سماكة الغلاف ٣ ملم: الوجه الخارجي يطلع ١.١ ملم لبرّا والبطانة مكانها، وكل المثبت عليه يطلع معه
const EX = .0011;

export async function loadBooks(folder) {
  const [M, bin] = await Promise.all([fetch(folder + 'books.json?v=3').then(r => r.json()), fetch(folder + 'books.bin?v=3').then(r => r.arrayBuffer())]);
  M.f = ([o, n]) => new Float32Array(bin, o, n); M.u = ([o, n]) => new Uint16Array(bin, o, n);
  M.pos = M.cover.pos.map(M.f); M.nor = M.cover.nor.map(M.f); M.uv = M.f(M.cover.uv); M.pg = M.pages.pos.map(M.f);
  return M;
}

export class Notebook {
  constructor(M, spec, mats) {
    this.group = new THREE.Group(); this.t = -1; this.lift = 0; this.page = SHEETS / 2; this.flips = []; this.build(M, spec, mats);
  }
  // يتبدل محتوى الدفتر وهو في مكانه: نفس الصفحة ونفس وضع الفتح
  rebuild(M, spec, mats) {
    const t = Math.max(0, this.t); for (const f of this.flips) { if (f.dir < 0) this.page++; this.group.remove(f.m); f.m.geometry.dispose(); } this.flips = []; for (const o of this.made) { o.removeFromParent(); o.geometry.dispose(); } for (const m of this.pool) m.geometry.dispose(); this.group.remove(this.cords);
    this.swings = null; this.shell = null; this.build(M, spec, mats); if (t > 0) this.pose(t);
  }
  // ميدالية الدفتر الأصلية تنشال: 0 الأولى، ثم الثانية
  strip(gone) { this.goneN = gone ?? []; const L = [...(this.made.some(o => /BM_q1/.test(o.name)) ? ['BM_q1'] : []), ...['Charm_palm', 'Charm_swords'].filter(t => this.made.some(o => o.name.includes(t)))]; for (const o of this.made) { const n = L.findIndex(t => o.name.includes(t)); if (n >= 0) o.visible = !this.goneN.includes(n); } }
  // خيط الدفتر أو حزامه الأصلي يختفي إذا اختارت غيره
  cordless(v) { this.bareOn = !!v; for (const o of this.made) if (/cord|MK_Belt/i.test(o.name)) o.visible = !v; if (this.bridge) this.bridge.visible = !v && this.t === 0; }
  build(M, spec, mats) {
    this.M = M; this.spec = spec; this.made = []; this.cords = new THREE.Group(); this.group.add(this.cords); this.t = -1;
    const { a, b } = M, n = a * b;
    const F = r => ArrayBuffer.isView(r) ? r : M.f(r), U = r => ArrayBuffer.isView(r) ? r : M.u(r);
    this.kp = [F(spec.pos0), ...M.pos.slice(1)]; this.kn = [F(spec.nor0), ...M.nor.slice(1)]; this.kg = [M.f(spec.pages0), ...M.pg.slice(1)];
    this.P = new Float32Array(n * 3); this.N = new Float32Array(n * 3); this.T = new Float32Array(a * 2); this.G = new Float32Array(this.kg[0].length);
    // الوجه الخارجي
    const q = (i, j) => i * b + j, out = [], inn = [], rim = [], vi = M.inner_v;
    for (let i = 0; i < a - 1; i++) for (let j = 0; j < b - 1; j++) out.push(q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j), q(i + 1, j + 1), q(i, j + 1));
    for (let i = 0; i < a - 1; i++) for (let k = 0; k < vi.length - 1; k++) inn.push(q(i, vi[k]), q(i + 1, vi[k + 1]), q(i + 1, vi[k]), q(i, vi[k]), q(i, vi[k + 1]), q(i + 1, vi[k + 1]));
    this.flip = this.windingWrong(out); if (this.flip) for (const l of [out, inn]) for (let k = 0; k < l.length; k += 3) [l[k + 1], l[k + 2]] = [l[k + 2], l[k + 1]];
    const geo = (len, idx, uv) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(len * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(len * 3), 3)); if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); return g; };
    const mesh = (g, m, parent = this.group) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; parent.add(o); this.made.push(o); return o; };
    const E = this.edge = makeEdge(M, this.kp[0], M.uv, this.flip), probe = new Float32Array(E.count * 3); E.place(this.kp[0], this.kn[0], probe, new Float32Array(E.ring.length * 6), M.thick); E.orient(probe, this.kn[0]);
    this.outer = mesh(geo(E.count, E.idx, E.uv), mats.leather); this.outer.geometry.setDrawRange(0, E.first);
    // الخياطة: شبكة لحالها عشان يكون لها لون الخيط
    this.stitch = mesh(geo(E.count, E.idx.slice(E.first), E.uv), mats.thread ?? mats.leather); this.stitch.raycast = () => {}; this.stitch.castShadow = false; this.inner = mesh(geo(n, inn, M.uv), mats.lining);
    // الحافة: سماكة الجلد
    E.ring.forEach((_, k) => { const l = (k + 1) % E.ring.length; rim.push(2 * k, 2 * l, 2 * l + 1, 2 * k, 2 * l + 1, 2 * k + 1); });
    this.rim = mesh(geo(E.ring.length * 2, rim), mats.rim);
    // الورق
    this.blocks = [0, 1].map(h => this.makeBlock(h, mats, mesh));
    // كل ما هو مثبت على الغلاف
    this.bound = [];
    for (const e of spec.parts) {
      const g = new THREE.BufferGeometry(), uvs = F(e.uv), len = uvs.length / 2; g.setIndex(new THREE.BufferAttribute(U(e.idx), 1)); g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      const own = e.kind === 'cord'; g.setAttribute('position', new THREE.BufferAttribute(own ? this.lifted(M.f(e.pos)) : new Float32Array(len * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(own ? M.f(e.nor) : new Float32Array(len * 3), 3));
      const o = mesh(g, typeof e.mat === 'string' ? mats.part(e.mat) : e.mat, own ? this.cords : this.group); o.name = e.name;
      if (!own) this.bound.push({ name: e.name, mesh: o, g, cell: U(e.cell), f: F(e.f), off: F(e.off), nl: F(e.nor), len, flap: e.flap });
    }
    this.bridge = null; if (spec.bridge) { const g = spec.bridge.g.clone(); g.setAttribute('position', new THREE.BufferAttribute(this.lifted(g.attributes.position.array), 3)); this.bridge = mesh(g, spec.bridge.mat); }
    this.mats = mats; this.dyeCords(mats.thread);      // الحزام ملفوف على فم الدفتر وهو مقفول
    this.sheetMat = mats.sheet; this.pool = []; this.leaf = mats.leaf ?? null; this.show = mats.show ?? null;
    if (this.leaf) this.evenUV(); this.pose(0); this.rig(); if (this.bareOn) this.cordless(true); if (this.goneN?.length) this.strip(this.goneN);
  }
  // خيط الدفتر ولفّته ياخذون لون الخيط (بدون ما نلمس خيوط الزينة ولا الحزام الجلد)
  dyeCords(m) { if (!m) return; const rope = this.mats.part('rope'), is = x => x === 'rope' || x === rope, names = new Set(this.spec.parts.filter(e => is(e.mat) && /cord|MK_Belt/i.test(e.name)).map(e => e.name)); for (const o of this.made) if (names.has(o.name)) o.material = m; if (this.bridge && this.spec.bridge.mat === rope) this.bridge.material = m; }
  // نقاط ثابتة على الغلاف المقفول (الخيط والحزام) تطلع بمقدار زيادة السماكة
  lifted(src) { const P = this.kp[0], N = this.kn[0], out = Float32Array.from(src); for (let i = 0; i < out.length; i += 3) { let best = 0, d = 9; for (let v = 0; v < P.length; v += 3) { const q = (P[v] - out[i]) ** 2 + (P[v + 1] - out[i + 1]) ** 2 + (P[v + 2] - out[i + 2]) ** 2; if (q < d) { d = q; best = v; } } for (let c = 0; c < 3; c++) out[i + c] += N[best + c] * EX; } return out; }
  // صورة الصفحة تتوزع مثل ما تنشاف من فوق، فتطابق «مسطور فل فيو» في المكان والمقاس
  evenUV() { const { nx, ny } = this.M.pages, K = this.kg.at(-1); for (const b of this.blocks) { const face = b.h ? 0 : 1, at = i => (((b.h * 2 + face) * nx + i) * ny + 1) * 3, s = [0]; for (let i = 1; i < nx; i++) s.push(Math.abs(K[at(i)] - K[at(0)])); const uv = b.g.attributes.uv; for (let v = 0; v < nx * ny * 2; v++) uv.setX(v, s[Math.floor(v / ny) % nx] / s[nx - 1]); uv.needsUpdate = true; } }
  // طبقة رقيقة فوق وجه الغلاف: اللي ينلصق عليه في «مسطور فل فيو». الإسقاط من فوق والدفتر مقفول
  setShell(mat, R, belt) {
    if (this.shell) { this.shell.removeFromParent(); this.shell.geometry.dispose(); this.made = this.made.filter(o => o !== this.shell); this.shell = null; } if (!mat) return; const { a, b } = this.M, P = this.kp[0], N = this.kn[0], m = b >> 1, up = i => N[(i * b + m) * 3 + 1] > .34, X = i => P[(i * b + m) * 3], flap = a > 40 && up(a - 1) && a - 1 > 20 ? X(a - 1) : 9, L = [];
    for (let i = 0; i < a - 1; i++) { if (!up(i) || !up(i + 1)) continue; if (i < 19 && Math.min(X(i), X(i + 1)) > flap + .001) continue; for (let j = 0; j < b - 1; j++) L.push(i * b + j, (i + 1) * b + j, (i + 1) * b + j + 1, i * b + j, (i + 1) * b + j + 1, i * b + j + 1); }
    if (this.flip) for (let k = 0; k < L.length; k += 3) [L[k + 1], L[k + 2]] = [L[k + 2], L[k + 1]]; const n = a * b, uv = new Float32Array(n * 2); for (let v = 0; v < n; v++) { uv[v * 2] = (P[v * 3] + .0046 - R.x) / R.w; uv[v * 2 + 1] = (.0007 - P[v * 3 + 2] - R.y) / R.h; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(L); const o = this.shell = new THREE.Mesh(g, mat); o.receiveShadow = true; o.frustumCulled = false; o.renderOrder = 2; o.raycast = () => {}; this.group.add(o); this.made.push(o);
    this.lift = new Float32Array(n).fill(.0009); if (belt?.on) { const v = belt.d === 'v', c = (belt.p ?? .5), w = (belt.w ?? 14) / 2000 + .005; for (let k = 0; k < n; k++) if (Math.abs(v ? (uv[k * 2] - c) * R.w : (1 - uv[k * 2 + 1] - c) * R.h) < w) this.lift[k] = .0034; } this.dress();
  }
  dress() { const g = this.shell.geometry, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.array.length; i++) p.array[i] = this.P[i] + this.N[i] * this.lift[i / 3 | 0]; n.array.set(this.N); p.needsUpdate = n.needsUpdate = true; }
  windingWrong(idx) {
    const p = this.kp[0], n = this.kn[0]; let s = 0; const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3();
    for (let k = 0; k < idx.length; k += 3) { A.fromArray(p, idx[k] * 3); B.fromArray(p, idx[k + 1] * 3).sub(A); C.fromArray(p, idx[k + 2] * 3).sub(A); s += B.cross(C).dot(N.fromArray(n, idx[k] * 3)); }
    return s < 0;
  }
  makeBlock(h, mats, mesh) {
    const { nx, ny } = this.M.pages, at = (f, i, j) => ((h * 2 + f) * nx + i) * ny + j, src = [], uv = [], page = [], edge = [];
    const quad = (list, v, w) => { const o = src.length; v.forEach((s, k) => { src.push(s); uv.push(...w[k]); }); list.push(o, o + 1, o + 2, o, o + 2, o + 3); };
    const U = i => i / (nx - 1), V = j => j / (ny - 1);
    for (let f = 0; f < 2; f++) { const o = src.length; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { src.push(at(f, i, j)); uv.push(U(i), V(j)); }
      for (let i = 0; i < nx - 1; i++) for (let j = 0; j < ny - 1; j++) { const k = o + i * ny + j; page.push(k, k + ny, k + ny + 1, k, k + ny + 1, k + 1); } }
    for (const j of [0, ny - 1]) for (let i = 0; i < nx - 1; i++) quad(edge, [at(0, i, j), at(0, i + 1, j), at(1, i + 1, j), at(1, i, j)], [[U(i), 0], [U(i + 1), 0], [U(i + 1), .5], [U(i), .5]]);
    for (let j = 0; j < ny - 1; j++) quad(edge, [at(0, nx - 1, j), at(0, nx - 1, j + 1), at(1, nx - 1, j + 1), at(1, nx - 1, j)], [[V(j), 0], [V(j + 1), 0], [V(j + 1), .5], [V(j), .5]]);
    // كل مثلث وجهه للخارج: سطح الصفحات بعيد عن السطح المقابل، والحواف بعيدة عن مركز الكتلة
    const K = this.kg[0], c = [0, 0, 0], half = nx * ny * 2; for (let v = h * half; v < (h + 1) * half; v++) for (let q = 0; q < 3; q++) c[q] += K[v * 3 + q] / half;
    const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), E = new THREE.Vector3(...c), X = new THREE.Vector3(), flat = nx * ny;
    for (const l of [page, edge]) for (let k = 0; k < l.length; k += 3) { const P = [0, 1, 2].map(q => src[l[k + q]]); A.fromArray(K, P[0] * 3); B.fromArray(K, P[1] * 3).sub(A); D.fromArray(K, P[2] * 3).sub(A);
      if (l === page) { X.set(0, 0, 0); for (const v of P) { const o = Math.floor(v / flat) % 2 ? v - flat : v + flat; for (let q = 0; q < 3; q++) X.setComponent(q, X.getComponent(q) + K[v * 3 + q] - K[o * 3 + q]); } } else X.copy(A).sub(E);
      if (B.cross(D).dot(X) < 0) [l[k + 1], l[k + 2]] = [l[k + 2], l[k + 1]]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(src.length * 3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex([...page, ...edge]);
    g.addGroup(0, page.length, 0); g.addGroup(page.length, edge.length, 1);
    return { h, src, g, mesh: mesh(g, [Array.isArray(mats.page) ? mats.page[h] : mats.page, mats.edge]) };
  }
  // t: ‏0 مغلق، 1 مفتوح تماماً
  pose(t) {
    t = clamp(t); if (t === this.t) return; this.t = t; if (this.bridge) this.bridge.visible = t === 0 && !this.bareOn;
    const F = this.M.frames; let k = 0; while (k < F.length - 2 && t > F[k + 1]) k++;
    const h = F[k + 1] - F[k], s = (t - F[k]) / h, s2 = s * s, s3 = s2 * s, h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
    const mix = (K, out) => { const A = K[k], B = K[k + 1], Z = K[k - 1], Y = K[k + 2], d0 = Z ? h / (F[k + 1] - F[k - 1]) : 0, d1 = Y ? h / (F[k + 2] - F[k]) : 0;
      for (let i = 0; i < out.length; i++) out[i] = h00 * A[i] + h01 * B[i] + (Z ? h10 * d0 * (B[i] - Z[i]) : 0) + (Y ? h11 * d1 * (Y[i] - A[i]) : 0); };
    mix(this.kp, this.P); mix(this.kg, this.G);
    const n0 = this.kn[k], n1 = this.kn[k + 1], N = this.N; for (let i = 0; i < N.length; i += 3) { const x = n0[i] + (n1[i] - n0[i]) * s, y = n0[i + 1] + (n1[i + 1] - n0[i + 1]) * s, z = n0[i + 2] + (n1[i + 2] - n0[i + 2]) * s, l = Math.hypot(x, y, z) || 1; N[i] = x / l; N[i + 1] = y / l; N[i + 2] = z / l; }
    for (let i = 0; i < N.length; i++) this.P[i] += N[i] * EX;
    this.skin(); this.paper(); if (this.swings) for (const s of this.swings) Object.assign(s, { a: 0, v: 0, b: 0, w: 0, tilt: 0, hold: null, on: false });
  }
  skin() {
    const { a, b, thick } = this.M, { P, N, T } = this, up = g => { for (const n of ['position', 'normal']) g.attributes[n].needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere(); };
    const og = this.outer.geometry, ig = this.inner.geometry, rg = this.rim.geometry; 
    const ip = ig.attributes.position.array, inn = ig.attributes.normal.array; for (let i = 0; i < P.length; i++) { ip[i] = P[i] - N[i] * (thick + EX); inn[i] = -N[i]; }
    this.edge.place(P, N, og.attributes.position.array, rg.attributes.position.array, thick + EX);
    og.computeVertexNormals(); rg.computeVertexNormals(); const sg_ = this.stitch.geometry; for (const n of ['position', 'normal']) sg_.attributes[n].array.set(og.attributes[n].array); [og, ig, rg, sg_].forEach(up); if (this.shell) this.dress();
    // اتجاه الغلاف عند كل مقطع
    const j0 = Math.floor(b / 6), j1 = b - 1 - j0; let sg = 0;
    for (let i = 0; i < a; i++) { const p = Math.max(0, i - 1) * b, q = Math.min(a - 1, i + 1) * b, v = i * b + j0, x = P[(q + j0) * 3] + P[(q + j1) * 3] - P[(p + j0) * 3] - P[(p + j1) * 3], y = P[(q + j0) * 3 + 1] + P[(q + j1) * 3 + 1] - P[(p + j0) * 3 + 1] - P[(p + j1) * 3 + 1], l = Math.hypot(x, y) || 1; T[i * 2] = x / l; T[i * 2 + 1] = y / l; sg += y / l * N[v * 3] - x / l * N[v * 3 + 1]; }
    sg = Math.sign(sg);
    for (const e of this.bound) {
      const p = e.g.attributes.position.array, n = e.g.attributes.normal.array;
      for (let i = 0; i < e.len; i++) {
        const c = e.cell[i], u = e.f[i * 2], v = e.f[i * 2 + 1], w0 = (1 - u) * (1 - v), w1 = (1 - u) * v, w2 = u * (1 - v), w3 = u * v, c1 = c + 1, c2 = c + b, c3 = c + b + 1;
        const W = (X, s, o) => X[c * s + o] * w0 + X[c1 * s + o] * w1 + X[c2 * s + o] * w2 + X[c3 * s + o] * w3;
        const r = (c / b | 0) * 2; let tx = T[r] * (1 - u) + T[r + 2] * u, ty = T[r + 1] * (1 - u) + T[r + 3] * u; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; const nx = sg * ty, ny = -sg * tx, k = i * 3, o = e.off, m = e.nl;
        p[k] = W(P, 3, 0) + tx * o[k] + nx * o[k + 2]; p[k + 1] = W(P, 3, 1) + ty * o[k] + ny * o[k + 2]; p[k + 2] = W(P, 3, 2) - o[k + 1];
        if (e.flap && this.t > .97) p[k + 1] = Math.min(p[k + 1], this.M.table - .001);      // المعلّق على اللسان صار تحته
        n[k] = tx * m[k] + nx * m[k + 2]; n[k + 1] = ty * m[k] + ny * m[k + 2]; n[k + 2] = -m[k + 1];
      }
      up(e.g);
    }
  }
  // ---------- الميداليات: معلقة من أعلى الشريط، تلعبين فيها والمغناطيس يرجعها ----------
  rig() {
    const mk = (parts, joint, max) => { const s = { parts: parts.map(([e, link]) => ({ e, link, p: e.g.attributes.position.array.slice(), n: e.g.attributes.normal.array.slice() })), max, a: 0, v: 0, b: 0, w: 0, tilt: 0, hold: null, on: false }; const V = r => { const o = []; for (const q of s.parts) if (r(q)) for (let i = 0; i < q.p.length; i += 3) o.push([q.p[i], q.p[i + 1], q.p[i + 2]]); return o; }, mean = L => [0, 1, 2].map(c => L.reduce((t, v) => t + v[c], 0) / L.length);
      const T = V(q => joint ? q.link === 1 : true), z0 = Math.min(...T.map(v => v[2])); s.A = mean(T.filter(v => v[2] < z0 + .004)); s.J = joint ? mean(V(q => q.e.name.includes('rivet'))) : s.A;
      const B = V(q => q.link === 2), step = Math.max(1, Math.floor(B.length / 90)); s.probe = B.filter((_, i) => i % step === 0).map(v => [...v, v[1] - this.top(v[0], v[2])]); for (const q of s.parts) q.e.mesh.userData.swing = s; return s; };
    const of = t => this.bound.filter(e => e.name.includes(t)), m = of('BM_q1').filter(e => !e.name.includes('chain')); this.swings = [];
    if (m.length) this.swings.push(mk(m.map(e => [e, e.name.includes('strap') ? 1 : 2]), true, 1.15));
    for (const n of ['Charm_palm', 'Charm_swords']) { const c = of(n); if (c.length) this.swings.push(mk(c.map(e => [e, 2]), false, .16)); }      // مربوطة بالخيط من الطرفين: تهتز بس
  }
  top(x, z) { // ارتفاع سطح الغلاف المقفول تحت نقطة
    const { a, b } = this.M, P = this.kp[0], m = (a >> 1) * b; let j = 0; const up = P[(m + b - 1) * 3 + 2] > P[m * 3 + 2]; while (j < b - 2 && (up ? P[(m + j + 1) * 3 + 2] < z : P[(m + j + 1) * 3 + 2] > z)) j++; let y = this.M.table;
    for (let i = 0; i < a - 1; i++) { const p = (i * b + j) * 3, q = p + b * 3, x0 = P[p], x1 = P[q]; if ((x0 - x) * (x1 - x) <= 0 && x0 !== x1) y = Math.max(y, P[p + 1] + (P[q + 1] - P[p + 1]) * (x - x0) / (x1 - x0) + EX); } return y;
  }
  wag(dt, still) {
    let busy = false; if (this.t > 0) return busy;
    for (const s of this.swings) {
      if (!s.on && s.hold === null) continue; busy = true;
      if (still) { s.a = s.hold ?? 0; s.b = s.v = s.w = 0; } else for (let k = 0; k < 4; k++) { const h = dt / 4, v0 = s.v;
        s.v += (s.hold !== null ? (s.hold - s.a) * 900 - s.v * 55 : -s.a * 120 - s.v * 2.6) * h; s.a += s.v * h; if (Math.abs(s.a) > s.max) { s.a = Math.sign(s.a) * s.max; s.v *= -.35; }
        if (s.parts[0] && s.J !== s.A) { s.w += (-s.b * 210 - s.w * 5.5) * h - (s.v - v0) * .55; s.b += s.w * h; s.b = clamp(s.b, -.7, .7); } }
      if (s.hold === null && calm(s, dt)) { s.v = s.w = 0; s.on = false; } else if (s.hold === null && Math.abs(s.a) + Math.abs(s.b) < .0012 && Math.abs(s.v) + Math.abs(s.w) < .012) { s.a = s.b = s.v = s.w = s.tilt = 0; s.on = false; }
      const [ax, , az] = s.A, ca = Math.cos(s.a), sa = Math.sin(s.a), [jx, , jz] = s.J, dx = jx - ax, dz = jz - az, Jx = ax + dx * ca + dz * sa, Jz = az - dx * sa + dz * ca, cb = Math.cos(s.a + s.b), sb = Math.sin(s.a + s.b);
      const at = (link, x, z) => link === 1 ? [ax + (x - ax) * ca + (z - az) * sa, az - (x - ax) * sa + (z - az) * ca] : [Jx + (x - jx) * cb + (z - jz) * sb, Jz - (x - jx) * sb + (z - jz) * cb];
      let need = 0; if (s.on || s.hold !== null) for (const [x, y, z, c] of s.probe) { const [X, Z] = at(2, x, z), r = Math.hypot(X - ax, Z - az); if (r > .012) need = Math.max(need, (this.top(X, Z) + c - y) / r); } need += Math.min(.07, Math.abs(s.a) * .09) + (s.hold !== null ? .03 : 0); s.tilt = s.on || s.hold !== null ? Math.max(need, s.tilt + (need - s.tilt) * (1 - Math.exp(-dt * 12))) : 0;
      for (const q of s.parts) { const p = q.e.g.attributes.position.array, n = q.e.g.attributes.normal.array, c = q.link === 1 ? ca : cb, d = q.link === 1 ? sa : sb;
        for (let i = 0; i < p.length; i += 3) { const [X, Z] = at(q.link, q.p[i], q.p[i + 2]); p[i] = X; p[i + 1] = q.p[i + 1] + s.tilt * Math.hypot(X - ax, Z - az); p[i + 2] = Z; n[i] = q.n[i] * c + q.n[i + 2] * d; n[i + 1] = q.n[i + 1]; n[i + 2] = -q.n[i] * d + q.n[i + 2] * c; }
        q.e.g.attributes.position.needsUpdate = q.e.g.attributes.normal.needsUpdate = true; q.e.g.computeBoundingSphere(); }
    } if (busy) bump(this.swings, dt); return busy;
  }
  get wagSig() { return (this.charmN ?? 0) + this.swings.map(s => s.on || s.hold !== null || s.a ? s.a.toFixed(4) + s.b.toFixed(4) + s.tilt.toFixed(4) : '').join(); }
  // سماكة كل كتلة على قد عدد الأوراق اللي فيها
  paper() {
    const { nx, ny } = this.M.pages, half = nx * ny * 3, G = this.G, k = clamp((this.t - .8) / .2); this.V = G.slice();
    const left = clamp(this.page / ((this.total ?? SHEETS) / 2), .04, 1.96), right = clamp(2 - this.page / ((this.total ?? SHEETS) / 2), .04, 1.96);
    for (const [h, base, face, r] of [[0, 0, 1, right], [1, 1, 0, left]]) for (let i = 1; i < half; i += 3) { const B = (h * 2 + base) * half + i, S = (h * 2 + face) * half + i; this.V[S] = G[B] + (G[S] - G[B]) * (1 + (r - 1) * k); }
    for (const b of this.blocks) { const p = b.g.attributes.position; b.src.forEach((v, i) => { p.array[i * 3] = this.V[v * 3]; p.array[i * 3 + 1] = this.V[v * 3 + 1]; p.array[i * 3 + 2] = this.V[v * 3 + 2]; }); p.needsUpdate = true; b.g.computeVertexNormals(); b.g.computeBoundingSphere(); } this.show?.(this); this.mark?.(this); this.rings?.();
  }
  line(h, face, z) { const { nx, ny } = this.M.pages, r = []; for (let i = 0; i < nx; i++) { const v = (((h * 2 + face) * nx + i) * ny + z) * 3; r.push([this.V[v], this.V[v + 1], this.V[v + 2]]); } return r; }
  even(L) { // نقاط متساوية البعد على طول الصفحة
    const s = [0]; for (let i = 1; i < L.length; i++) s.push(s[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1])); const o = []; let k = 0;
    for (let i = 0; i <= SEG; i++) { const d = s.at(-1) * i / SEG; while (k < s.length - 2 && d > s[k + 1]) k++; const f = (d - s[k]) / (s[k + 1] - s[k]); o.push([L[k][0] + (L[k + 1][0] - L[k][0]) * f, L[k][1] + (L[k + 1][1] - L[k][1]) * f]); } return o;
  }
  get spread() { return this.page + this.flips.reduce((s, f) => s + (f.dir > 0 && f.goal && f.hold === null ? 1 : 0), 0); }
  // hold: الورقة تتبع الإصبع (0..1) بدل ما تكمل لوحدها، وترجع الورقة نفسها للتحكم فيها
  turn(dir, hold = false) {
    if (this.t < 1 || this.flips.length > 4) return null; const now = this.spread;
    if (dir > 0 && now >= (this.total ?? SHEETS) - 2 || dir < 0 && now <= 2 || this.flips.some(f => f.dir !== dir)) return null;
    let m = this.pool.pop(); if (!m) { const g = new THREE.PlaneGeometry(1, 1, SEG, 1); if (this.leaf) { const I = [...g.index.array], n = I.length; g.setIndex([...I, ...I]); g.clearGroups(); g.addGroup(0, n, 0); g.addGroup(n, n, 1); } m = new THREE.Mesh(g, this.leaf ? this.leaf() : this.sheetMat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData = this.group.userData; }
    const f = { dir, k: 0, m, s: dir > 0 ? this.page + this.flips.length : this.page - 1, hold: hold ? 0 : null, goal: 1 }; this.group.add(m); this.flips.push(f); if (dir < 0) { this.page--; this.paper(); } else this.show?.(this); return f;
  }
  tick(dt) {
    for (const f of this.flips) {
      if (f.hold !== null) f.k += (f.hold - f.k) * (1 - Math.exp(-dt * 22)); else f.k += (f.goal ? 1 : -1) * dt / .85;
      this.bend(f.m.geometry, clamp(f.dir > 0 ? f.k : 1 - f.k));
    }
    const end = f => f.hold === null && (f.goal ? f.k >= 1 : f.k <= 0), done = this.flips.filter(end); if (!done.length) return this.flips.length > 0;
    for (const f of done) { this.group.remove(f.m); this.pool.push(f.m); if (f.goal && f.dir > 0) this.page++; if (!f.goal && f.dir < 0) this.page++; }
    this.flips = this.flips.filter(f => !done.includes(f)); this.paper(); return true;
  }
  // الورقة من كتلة اليمين إلى اليسار: زاوية كل جزء تسبق أو تتأخر فتنحني الورقة
  bend(g, t) {
    const ny = this.M.pages.ny, R = this.even(this.line(0, 1, 1)), L = this.even(this.line(1, 0, 1)), z0 = this.line(0, 1, 0)[0][2], z1 = this.line(0, 1, ny - 1)[0][2], p = g.attributes.position.array, uv = g.attributes.uv.array, w = SEG + 1;
    let x = R[0][0] + (L[0][0] - R[0][0]) * t, y = R[0][1] + (L[0][1] - R[0][1]) * t + .0002;
    for (let i = 0; i <= SEG; i++) {
      if (i) { const u = i / SEG, e = ease(clamp(t + .17 * Math.sin(2 * Math.PI * t) * (u - .25) * 1.3)), rx = R[i][0] - R[i - 1][0], ry = R[i][1] - R[i - 1][1], lx = L[i][0] - L[i - 1][0], ly = L[i][1] - L[i - 1][1]; let aR = Math.atan2(ry, rx), aL = Math.atan2(ly, lx); if (aL < 0) aL += 2 * Math.PI; const A = aR + (aL - aR) * e, d = Math.hypot(rx, ry) * (1 - t) + Math.hypot(lx, ly) * t; x += Math.cos(A) * d; y += Math.sin(A) * d; }
      for (const [r, z] of [[0, z0], [1, z1]]) { const k = (r * w + i); p[k * 3] = x; p[k * 3 + 1] = y; p[k * 3 + 2] = z; uv[k * 2] = this.leaf ? (R[i][0] - R[0][0]) / (R[SEG][0] - R[0][0]) : i / SEG; uv[k * 2 + 1] = r; }
    }
    g.attributes.position.needsUpdate = g.attributes.uv.needsUpdate = true; g.computeVertexNormals();
  }
}
