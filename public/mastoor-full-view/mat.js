// ضبط الخامة: مقاس بتكرار، مكان، شفافية، حواف ناعمة، ونوع الدمج. نفسه للورق والقصاصات، بالمحرر وبالغرفة
export const LOOK = { z: 1, x: 0, y: 0, a: 1, f: 0, b: 'normal' }, BLENDS = [['normal', 'عادي'], ['multiply', 'غامق'], ['screen', 'فاتح'], ['overlay', 'تراكب'], ['soft-light', 'ناعم']];
export const lookOf = m => ({ ...LOOK, ...m }), isLook = m => !!m && Object.keys(LOOK).some(k => (m[k] ?? LOOK[k]) !== LOOK[k]), modeOf = b => !b || b === 'normal' ? 'source-over' : b;
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) }), cl = (x, a, b) => Math.min(b, Math.max(a, x));
const small = new WeakMap();      // نسخ مصغّرة جاهزة: السحب ما يعيد حسابها
// يعبّي المساحة بالصورة مكررة. flip: كل قطعة مقلوبة عن جارتها فما يبان خط اللحام
export function tileOn(x, im, r, W, H, w, h, cx, cy, flip) {
  const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, [rx, ry, rw, rh] = r ?? [0, 0, iw, ih]; w = Math.max(2, w); h = Math.max(2, h);
  let s = im, q = [rx, ry, rw, rh]; const L = r ? [] : small.get(im) ?? small.set(im, []).get(im); for (let k = w / rw, n = 0; k < .5 && n < 5; k *= 2, n++) { if (!L[n]) { const t = canvas(q[2] / 2, q[3] / 2), z = t.getContext('2d'); z.imageSmoothingQuality = 'high'; z.drawImage(s, ...q, 0, 0, t.width, t.height); L[n] = t; } s = L[n]; q = [0, 0, s.width, s.height]; }
  x.imageSmoothingQuality = 'high'; const x0 = cx - w / 2, y0 = cy - h / 2, e = flip ? .6 : 0; for (let i = Math.floor(-x0 / w); x0 + i * w < W; i++) for (let j = Math.floor(-y0 / h); y0 + j * h < H; j++) { const fx = flip && i & 1 ? -1 : 1, fy = flip && j & 1 ? -1 : 1; x.save(); x.translate(x0 + i * w + w / 2, y0 + j * h + h / 2); x.scale(fx, fy); x.drawImage(s, ...q, -w / 2 - e, -h / 2 - e, w + 2 * e, h + 2 * e); x.restore(); }
}
// يذوّب الحواف للداخل على شكل القطعة نفسها، مهما كان شكلها. بدون فلاتر، فتشتغل على الآيباد
export function soften(x, W, H, f, shape) {
  if (!f) return; const w = 160, h = Math.max(8, Math.round(w * H / W)), c = canvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); if (shape) g.drawImage(shape, 0, 0, w, h); else g.fillRect(0, 0, w, h);
  const im = g.getImageData(0, 0, w, h), a = im.data, D = new Float32Array(w * h), at = (i, j) => i < 0 || j < 0 || i >= w || j >= h ? 0 : D[j * w + i], R = Math.max(1.5, f * Math.min(w, h) * .5);
  for (let k = 0; k < D.length; k++) D[k] = a[k * 4 + 3] > 96 ? 1e4 : 0; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i; if (D[k]) D[k] = Math.min(D[k], at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + 1.414, at(i + 1, j - 1) + 1.414); } for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) { const k = j * w + i; if (D[k]) D[k] = Math.min(D[k], at(i + 1, j) + 1, at(i, j + 1) + 1, at(i + 1, j + 1) + 1.414, at(i - 1, j + 1) + 1.414); }
  for (let k = 0; k < D.length; k++) { const t = cl((D[k] - .5) / R, 0, 1); a[k * 4 + 3] = 255 * t * t * (3 - 2 * t); } g.putImageData(im, 0, 0); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'destination-in'; x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, W, H); x.restore();
}
// قطعة مرسومة (بشكلها الشفاف) ينعاد نقشها بالمقاس الجديد داخل نفس الشكل. whole: القطعة كلها تتكرر (ملصق)
export function relook(x, W, H, m0, kind) {
  const m = lookOf(m0), S = canvas(W, H); S.getContext('2d').drawImage(x.canvas, 0, 0); const moved = m.z !== 1 || m.x || m.y; x.save(); x.setTransform(1, 0, 0, 1, 0, 0);
  if (moved && kind) { const e = kind === 'whole' ? 0 : .22, w = W * (1 - 2 * e) * m.z, h = H * (1 - 2 * e) * m.z; x.clearRect(0, 0, W, H); tileOn(x, S, [W * e, H * e, W * (1 - 2 * e), H * (1 - 2 * e)], W, H, w, h, W / 2 + m.x / 100 * w, H / 2 - m.y / 100 * h, kind !== 'whole'); if (kind !== 'whole') { x.globalCompositeOperation = 'destination-in'; x.drawImage(S, 0, 0); } }
  x.restore(); soften(x, W, H, m.f, kind === 'whole' && moved ? null : S);
  if (m.a < 1) { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-in'; x.fillStyle = `rgba(0,0,0,${m.a})`; x.fillRect(0, 0, W, H); x.restore(); }
}
