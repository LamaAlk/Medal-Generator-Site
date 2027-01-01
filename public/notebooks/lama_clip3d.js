// مشابك الدفاتر الثلاثة على صور لمى: «الحلقة» و«العريض» و«المقبض». التصميم بالملم: u يمين، v لرأس المشبك، w لفوق عن الغلاف
// الخامة «Satin Brass» من BlenderKit بأرقامها (نويز ممدود يعطي خط التلميع، وسلّم ألوان، وخشونة .25-.45، وأنيزوتروبي .5)
import * as THREE from 'three';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lip = (d, R, H) => H * Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, d / R)) ** 2)), bell = (x, w) => Math.exp(-((x / w) ** 2));
export const SHAPES = [['mix', 'منوّع'], ['ring', 'الحلقة'], ['wide', 'العريض'], ['knob', 'المقبض']];
// «نحاس ساتان» = سلّم الخامة الأصلي كما هو، والباقي نفس الخامة بتلوين ثاني
export const FINISHES = [['gold', 'ذهبي', '#d8a631', [[.32, .165, .025], [.66, .39, .07], [.9, .6, .15]], 0],
  ['satin', 'نحاس ساتان', '#c9a972', [[.352, .2068, .0744], [.682, .4512, .1736], [.88, .6392, .279]], 0],
  ['bronze', 'برونزي', '#8a6230', [[.075, .038, .012], [.23, .128, .04], [.4, .245, .088]], .05],
  ['silver', 'فضي مسود', '#5d5d60', [[.035, .036, .04], [.13, .132, .14], [.3, .305, .32]], .03]];

// ---------- لوح معدن متناظر: حدوده [نصف العرض، v] من فوق لتحت، وفتحة [v، نصف القطر] ----------
function plate({ O, hole, rise, th = 1, N = 26, ds = .4 }) {
  const E = []; for (let i = 0; i < O.length - 1; i++) for (const s of [1, -1]) E.push([[s * O[i][0], O[i][1]], [s * O[i + 1][0], O[i + 1][1]]]); for (const q of [O[0], O.at(-1)]) E.push([[-q[0], q[1]], q]);
  const far = (x, y) => { let b = 1e9; for (const [p, q] of E) { const dx = q[0] - p[0], dy = q[1] - p[1], l = dx * dx + dy * dy, t = l ? clamp(((x - p[0]) * dx + (y - p[1]) * dy) / l) : 0; b = Math.min(b, Math.hypot(x - p[0] - dx * t, y - p[1] - dy * t)); } return b; };
  const at = v => { let k = 1; while (k < O.length - 1 && O[k][1] > v) k++; const t = (O[k - 1][1] - v) / (O[k - 1][1] - O[k][1] || 1); return O[k - 1][0] + (O[k][0] - O[k - 1][0]) * clamp(t); };
  const V = []; for (let i = 0; i < O.length - 1; i++) { const n = Math.max(1, Math.ceil(Math.hypot(O[i + 1][1] - O[i][1], (O[i + 1][0] - O[i][0]) * .3) / ds)); for (let k = 0; k < n; k++) V.push(O[i][1] + (O[i + 1][1] - O[i][1]) * k / n); } V.push(O.at(-1)[1]);
  if (hole) for (let a = 0; a <= 36; a++) V.push(hole[0] + Math.cos(a / 36 * Math.PI) * hole[1]); V.sort((a, b) => b - a);
  const P = [], I = [], add = (x, y, z) => (P.push(x, y, z), P.length / 3 - 1), key = new Map(), one = (x, y, z, s) => { const k = s + x.toFixed(3) + ',' + y.toFixed(3) + ',' + z.toFixed(3); if (!key.has(k)) key.set(k, add(x, y, z)); return key.get(k); };
  const rows = [[], []];
  V.forEach(y => { const w = at(y), dy = hole ? y - hole[0] : 9e9, c = hole && Math.abs(dy) < hole[1] ? Math.sqrt(hole[1] ** 2 - dy * dy) : 0;
    [1, -1].forEach((s, h) => { const F = [], B = []; for (let i = 0; i <= N; i++) { const t = i / N, x = c + Math.max(0, w - c) * ((.5 - .5 * Math.cos(t * Math.PI)) * .7 + t * .3), z = rise(s * x, y, far(s * x, y), hole ? Math.max(0, Math.hypot(x, dy) - hole[1]) : 9); F.push(one(s * x, y, z, 'f')); B.push(one(s * x, y, z - th, 'b')); } rows[h].push({ F, B, c, w }); }); });
  const quad = (a, b, c, d) => I.push(a, b, c, a, c, d);
  rows.forEach((R, h) => { const s = h ? -1 : 1; for (let r = 1; r < R.length; r++) { const p = R[r - 1], q = R[r]; for (let i = 1; i <= N; i++) { if (s > 0) { quad(p.F[i - 1], q.F[i - 1], q.F[i], p.F[i]); quad(p.B[i - 1], p.B[i], q.B[i], q.B[i - 1]); } else { quad(p.F[i - 1], p.F[i], q.F[i], q.F[i - 1]); quad(p.B[i - 1], q.B[i - 1], q.B[i], p.B[i]); } } } });
  // الحواف (سماكة المعدن): رؤوس مستقلة عشان تطلع الحافة واضحة
  const copy = k => add(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]), wall = (a, b, flip) => { for (let i = 1; i < a.length; i++) { const l = [copy(a[i - 1].F), copy(a[i - 1].B), copy(a[i].B), copy(a[i].F)]; if (flip) l.reverse(); quad(...l); } };
  rows.forEach((R, h) => { wall(R.map(r => ({ F: r.F[N], B: r.B[N] })), null, h === 1); if (hole) { let run = []; for (const r of [...R, { c: 0 }]) { if (r.c > 0) run.push({ F: r.F[0], B: r.B[0] }); else { if (run.length > 1) wall(run, null, h === 0); run = []; } } }
    for (const [r, f] of [[R[0], h === 0], [R.at(-1), h === 1]]) wall(r.F.map((F, i) => ({ F, B: r.B[i] })), null, f); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const circle = (cv, r, a0, a1, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [Math.max(0, Math.sin(a) * r), cv + Math.cos(a) * r]; });
// برشامة جانبية: أسطوانة بمحور أفقي ورأسها مقبّب
const rivet = (x, v, w, r) => [-1, 1].flatMap(s => { const L = new THREE.LatheGeometry([[0, 0], [r * .78, 0], [r * .8, .7], [r, .75], [r, 1.25], [r * .8, 1.75], [r * .35, 2.05], [0, 2.1]].map(p => new THREE.Vector2(...p)), 28).rotateZ(-s * Math.PI / 2).translate(s * x, v, w), c = new THREE.CylinderGeometry(r * .5, r * .5, 3.2, 20).rotateZ(Math.PI / 2).translate(s * (x - 1.5), v, w); return [L, c]; });
const torus = (R, t, x, v, w) => new THREE.TorusGeometry(R, t, 20, 64).translate(x, v, w);
// شفّة ملفوفة تحت: أسطوانة بطرفين مقبّبين
const roll = (half, v, w, r) => new THREE.CapsuleGeometry(r, half * 2 - r * 2, 8, 24).rotateZ(Math.PI / 2).translate(0, v, w);

const BUILD = {
  // ① الحلقة: لمّاع، رأسه حلقة بفتحة، ورقبة ضيقة، وقاعدة عريضة مقوّسة وتحتها لفّة
  ring() {
    const O = [...circle(29.8, 8.6, 0, 145), [4.7, 21.5], [4.6, 17], [5, 13.5], [6.2, 11.9], [8.6, 11.1], [12, 11], [24, 10.9], [25.3, 10.2], [25.9, 8.6], [26, 5], [26, 1]];
    const rise = (x, y, d, h) => { const bar = 1 - step(9.6, 12.4, y), head = step(21, 24, y), r = Math.hypot(x, y - 29.8);
      const B = 2 + 2.6 * Math.sin(Math.PI * clamp((y - 2.2) / 11, 0, 1)) ** .7 - .8 * bell(y - 3.1, .5), Nk = 5.2 + 1.5 * bell(x, 3.2), H = 5.4 + 1.25 * bell(r - 7.1, 1.15) + .75 * bell(r - 4.9, .8);
      return (B * bar + (Nk * (1 - head) + H * head) * (1 - bar)) - 1.1 + lip(d, 1.3, 1.1) * 1 - .5 * (1 - step(0, .6, h)); };
    return [plate({ O, hole: [29.8, 4.4], rise }), roll(26, 1.15, 1.9, 1.15), plate({ O: [[5.5, 21.5], [6.7, 19], [6.9, 12], [8, 9]], rise: (x, y, d) => .4 + lip(d, 1, .8), th: .8 }), ...rivet(6.6, 18.4, 2.1, 2.1)];
  },
  // ② العريض: لوح واطي طويل، قوس بالوسط فيه حلقة، وأذنين فيها فتحات براغي
  wide() {
    const O = [...circle(25, 8.3, 0, 82), [9.2, 22.4], [11, 21], [14.5, 20.2], [16.2, 19], [16.8, 15], [17.5, 12.5], [19.5, 10.4], [23, 9.3], [32, 8.6], [35.5, 7.6], [37, 5.5], [37.5, 2], [37.4, 0]];
    const rise = (x, y, d, h) => { const m = 1 - step(15.5, 19, Math.abs(x)), top = m * step(6, 10, y);
      return 1.5 + 1.1 * step(2.4, 3.6, y) + 2.6 * top + .9 * bell(Math.hypot(x, y - 25) - 4.9, .7) - .6 * (1 - step(0, .5, h)) + lip(d, 1.1, 1) - 1; };
    const ears = plate({ O: [[15, 14.2], [30.5, 13.9], [32.5, 12.6], [35.5, 5], [36, 1]], rise: (x, y, d) => .9 + lip(d, 1.1, 1), th: .9 });
    return [plate({ O, hole: [25, 4.5], rise }), ears, roll(37.4, .75, 1.3, .75), ...[-28, 28].flatMap(x => [torus(1.9, .55, x, 10.9, 2), torus(1, .45, x, 10.9, 1.7)]), ...rivet(17.2, 17, 2.6, 2)];
  },
  // ③ المقبض: رأس منفوخ على رقبة، وحلقة سلك تبين من وراه، وفك عريض مستوي
  knob() {
    const O = [[0, 39.6], [2.4, 39.3], [4.4, 38.3], [5.9, 36.6], [6.8, 34.4], [7.1, 32], [6.8, 29.4], [5.8, 26.4], [4.6, 22.6], [4, 19], [4.3, 16], [5.6, 13.9], [8, 12.4], [11, 11.8], [23, 11.6], [24.8, 11], [25.8, 9.6], [26, 7], [26, .8], [25.4, 0]];
    const rise = (x, y, d) => { const bar = 1 - step(9.5, 14.5, y), k = step(22, 30, y), w = at(y), dome = Math.sqrt(Math.max(0, 1 - (x / (w + .4)) ** 2));
      const Bw = 2.4 + .5 * Math.sin(Math.PI * clamp(y / 12)) + 3.2 * bell(x, 5.5) * step(2, 12, y), Hw = 3.6 + (2.6 + 2.2 * k) * dome;
      return Bw * bar + Hw * (1 - bar) + lip(d, 1.4, 1.1) - 1.1; };
    const at = v => { let i = 1; while (i < O.length - 1 && O[i][1] > v) i++; const t = clamp((O[i - 1][1] - v) / (O[i - 1][1] - O[i][1] || 1)); return O[i - 1][0] + (O[i][0] - O[i - 1][0]) * t; };
    return [plate({ O, rise }), torus(6.5, 1.15, 0, 36.9, 2.4), torus(4.9, .55, 0, 36.9, 1.8), plate({ O: [[5.4, 25], [6.3, 20], [6.5, 12], [9, 9]], rise: (x, y, d) => .5 + lip(d, 1, .8), th: .8 }), ...rivet(5.7, 23, 2.4, 1.6)];
  }
};
const made = new Map();
export function geoms(id) { if (!made.has(id)) made.set(id, BUILD[id]()); return made.get(id); }

// ---------- الخامة ----------
const P = new Uint8Array(512); { let s = 11; const a = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { s = s * 16807 % 2147483647; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } for (let i = 0; i < 512; i++) P[i] = a[i & 255]; }
const grad = (h, x, y) => [x + y, -x + y, x - y, -x - y, x, -x, y, -y][h & 7], fade = t => t * t * t * (t * (t * 6 - 15) + 10);
const perlin = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, h = (i, j) => P[P[(X + i) & 255] + ((Y + j) & 255)], a = grad(h(0, 0), u, v), b = grad(h(1, 0), u - 1, v), c = grad(h(0, 1), u, v - 1), d = grad(h(1, 1), u - 1, v - 1), s = fade(u), t = fade(v); return a + (b - a) * s + (c + (d - c) * s - a - (b - a) * s) * t; };
const fbm = (x, y, detail, rough) => { let s = 0, m = 0, a = 1, f = 1; for (let o = 0; o <= detail; o++) { s += perlin(x * f + o * 17.3, y * f + o * 5.1) * a; m += a; a *= rough; f *= 2; } return clamp(.5 + .5 * s / m); };
const srgb = c => c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055;
const TU = .1, TV = .05, W = 256, H = 512;      // قطعة الخامة: ١٠ سم بالعرض و٥ سم بالطول
let baked;
function bake() {
  if (baked) return baked; const f = new Float32Array(W * H), h = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const u = i / W * TU, v = j / H * TV; f[j * W + i] = fbm(u * 2.9615, v * 154, 6, .55); h[j * W + i] = fbm(u * 132, v * 132, 2, .5) * .00031 * .22 + f[j * W + i] * .00041 * .35; }
  return baked = { f, h };
}
const tex = (fill, color, ani) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), d = x.createImageData(W, H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = ((H - 1 - j) * W + i) * 4; const q = fill(i, j); d.data[k] = q[0] * 255; d.data[k + 1] = q[1] * 255; d.data[k + 2] = q[2] * 255; d.data[k + 3] = 255; } x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.repeat.set(1 / TU, 1 / TV); t.anisotropy = ani; if (color) t.colorSpace = THREE.SRGBColorSpace; return t; };

export function makeClip3d({ react = q => q, env = null, ani = 4, wake = () => {} } = {}) {
  const read = (k, d) => { try { return localStorage[k] || d; } catch { return d; } }, keep = (k, v) => { try { localStorage[k] = v; } catch { } };
  let shape = read('lama-clip-shape', 'mix'), fin = read('lama-clip-fin', 'gold');
  const mat = react(new THREE.MeshPhysicalMaterial({ metalness: 1, roughness: 1, anisotropy: .5, envMap: env, envMapIntensity: .7, side: THREE.DoubleSide }));
  const maps = new Map(); let shared;
  const common = () => { if (shared) return shared; const { f, h } = bake(), du = TU / W, dv = TV / H, H_ = (i, j) => h[clamp(j, 0, H - 1) * W + clamp(i, 0, W - 1)];
    return shared = { rough: tex((i, j) => { const r = .25 + .2 * f[j * W + i]; return [r, r, r]; }, false, ani), normal: tex((i, j) => { const nx = -(H_(i + 1, j) - H_(i - 1, j)) / (2 * du), ny = -(H_(i, j + 1) - H_(i, j - 1)) / (2 * dv), l = Math.hypot(nx, ny, 1); return [nx / l * .5 + .5, ny / l * .5 + .5, 1 / l * .5 + .5]; }, false, ani) }; };
  function paint() {
    const F = FINISHES.find(q => q[0] === fin) ?? FINISHES[0], [, , , ramp, extra] = F;
    if (!maps.has(F[0])) { const { f } = bake(), st = [.07, .54, .92]; maps.set(F[0], tex((i, j) => { const t = f[j * W + i], k = t < st[1] ? 0 : 1, u = clamp((t - st[k]) / (st[k + 1] - st[k])); return [0, 1, 2].map(c => srgb(ramp[k][c] + (ramp[k + 1][c] - ramp[k][c]) * u)); }, true, ani)); }
    const s = common(); mat.map = maps.get(F[0]); mat.roughnessMap = s.rough; mat.normalMap = s.normal; mat.roughness = 1 + extra; mat.needsUpdate = true; wake();
  }
  const shapeOf = i => shape === 'mix' ? ['ring', 'wide', 'knob'][i % 3] : shape;
  // القطعة بصيغة «المثبّت على الغلاف»: كلها على خلية وحدة عشان تبقى صلبة وتمشي مع الغلاف
  function part(M, base, id, name = 'LS_Clip') {
    const F = r => ArrayBuffer.isView(r) ? r : M.f(r), K = F(base.pos0), NK = F(base.nor0), { a, b } = M, EX = .0011, m = b >> 1, at = (i, c) => K[(i * b + m) * 3 + c] + NK[(i * b + m) * 3 + c] * EX;
    const cover = x => { let y = null; for (let i = 0; i < a - 1; i++) { if (NK[(i * b + m) * 3 + 1] < .3) continue; const x0 = at(i, 0), x1 = at(i + 1, 0); if ((x0 - x) * (x1 - x) <= 0 && x0 !== x1) y = Math.max(y ?? -1, at(i, 1) + (at(i + 1, 1) - at(i, 1)) * (x - x0) / (x1 - x0)); } return y; };
    const cx = .0744, zb = -.0822, y0 = cover(cx) ?? .023; let ai = 11, best = 9; for (let i = 0; i < a; i++) { if (NK[(i * b + m) * 3 + 1] < .5) continue; const d = Math.abs(at(i, 0) - cx); if (d < best) { best = d; ai = i; } }
    const row = i => { const p = Math.max(0, i - 1) * b, q = Math.min(a - 1, i + 1) * b, j0 = Math.floor(b / 6), j1 = b - 1 - j0, P_ = (v, c) => K[v * 3 + c] + NK[v * 3 + c] * EX, x = P_(q + j0, 0) + P_(q + j1, 0) - P_(p + j0, 0) - P_(p + j1, 0), y = P_(q + j0, 1) + P_(q + j1, 1) - P_(p + j0, 1) - P_(p + j1, 1), l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    const [tx, ty] = row(ai), sg = Math.sign(ty * NK[(ai * b + m) * 3] - tx * NK[(ai * b + m) * 3 + 1]) || 1, nx = sg * ty, ny = -sg * tx, ac = ai * b + m, A = [0, 1, 2].map(c => K[ac * 3 + c] + NK[ac * 3 + c] * EX);
    const L = geoms(id), len = L.reduce((s, g) => s + g.attributes.position.count, 0), off = new Float32Array(len * 3), nl = new Float32Array(len * 3), uv = new Float32Array(len * 2), idx = []; let o = 0;
    for (const g of L) { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++, o++) {
        const u = p.getX(i) * .001, v = p.getY(i) * .001, w = p.getZ(i) * .001, x = cx + u, on = 1 - step(.016, .022, v), yc = cover(x) ?? y0, y = (yc * on + y0 * (1 - on)) + .0011 + w, z = zb - v;
        const dx = x - A[0], dy = y - A[1]; off[o * 3] = dx * tx + dy * ty; off[o * 3 + 1] = A[2] - z; off[o * 3 + 2] = dx * nx + dy * ny;
        const X = n.getX(i), Y = n.getZ(i), Z = -n.getY(i); nl[o * 3] = X * tx + Y * ty; nl[o * 3 + 1] = -Z; nl[o * 3 + 2] = X * nx + Y * ny; uv[o * 2] = x; uv[o * 2 + 1] = v; }
      const base0 = o - p.count, I = g.index ? g.index.array : [...Array(p.count).keys()]; for (const k of I) idx.push(k + base0); }
    return { name, mat, uv, idx: new Uint32Array(idx), cell: new Uint32Array(len).fill(ac), f: new Float32Array(len * 2), off, nor: nl };
  }
  // دفاتر الأساس: مشبكها القديم يتبدل بالجديد
  let MM; const dress = M => (MM = M).books.forEach((s, k) => { s.parts = s.parts.map(e => /Clip/.test(e.name) ? part(M, s, shapeOf(k), e.name) : e); });
  // تبديل الشكل والدفاتر على الطاولة
  function swap(books) {
    const M = MM;
    books.forEach((bk, k) => { const e = bk.bound.find(q => /Clip/.test(q.name)); if (!e) return; const n = part(M, bk.spec, shapeOf(bk.i ?? k), e.name), g = new THREE.BufferGeometry(); g.setIndex(new THREE.BufferAttribute(n.idx, 1)); g.setAttribute('uv', new THREE.BufferAttribute(n.uv, 2));
      for (const q of ['position', 'normal']) g.setAttribute(q, new THREE.BufferAttribute(new Float32Array(n.off.length), 3)); e.mesh.geometry.dispose(); e.mesh.geometry = g; Object.assign(e, { g, cell: n.cell, f: n.f, off: n.off, nl: n.nor, len: n.cell.length }); bk.spec.parts = bk.spec.parts.map(q => q.name === e.name ? n : q); bk.skin(); }); wake();
  }
  paint();
  return { mat, part, dress, swap, shapeOf, get shape() { return shape; }, get fin() { return fin; }, setShape(v) { shape = v; keep('lama-clip-shape', v); }, setFin(v) { fin = v; keep('lama-clip-fin', v); paint(); } };
}
