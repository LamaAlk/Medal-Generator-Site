// خطوط لمى وتعبئة الحبر: نفس الرسم يشتغل في معاينة الإعدادات وعلى الورقة
export const LAMA = ['Lama1', 'Lama2'].flatMap(n => [n, `${n} B`, `${n} T`, `${n} BT`]);
const OLD = { 'Lama Hand': 'Lama1', 'Lama 1': 'Lama1', 'Lama 2': 'Lama1 B', 'Lama 3': 'Lama1 T' };
export const canon = f => OLD[f] ?? f;      // أسماء الخطوط السابقة
export const HAND = [...LAMA, ...Object.keys(OLD)];
export const BLUE = '#17178f';
export const inkColor = c => c === '#33241a' ? BLUE : c;      // البني القديم الافتراضي صار حبر أزرق
export const INK0 = { thick: 10, pool: .8, skip: .3, grain: .45, wobble: .5 };
const rng = s => { let a = s >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = (t + Math.imul(t ^ t >>> 7, 61 | t)) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const at = (i, j, s) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 2246822519) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const noise = (cell, s) => (x, y) => { const fx = x / cell, fy = y / cell, i = fx | 0, j = fy | 0, a = fx - i, b = fy - j; return (at(i, j, s) * (1 - a) + at(i + 1, j, s) * a) * (1 - b) + (at(i, j + 1, s) * (1 - a) + at(i + 1, j + 1, s) * a) * b; };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// L: أسطر [{ t, x, y, align, rtl }] · يرجّع طبقة شفافة فيها الكتابة بالحبر
export function inkLayer(W, H, L, px, face, color, set, seed = 7) {
  const o = { ...INK0, ...set }, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }), R = rng(seed);
  g.font = `${px}px ${face}`; g.fillStyle = g.strokeStyle = inkColor(color); g.lineJoin = g.lineCap = 'round';
  for (const l of L) {
    g.save(); g.globalAlpha = l.o ?? 1; g.direction = l.rtl ? 'rtl' : 'ltr'; g.textAlign = l.align;
    const half = g.measureText(l.t).width / 2, cx = l.align === 'center' ? l.x : l.align === 'right' ? l.x - half : l.x + half;
    g.translate(cx + (R() - .5) * px * .25 * o.wobble, l.y + (R() - .5) * px * .1 * o.wobble); g.rotate((R() - .5) * .024 * o.wobble);
    g.fillText(l.t, l.x - cx, 0); if (o.thick > 0) { g.lineWidth = px * o.thick * .001; g.strokeText(l.t, l.x - cx, 0); }
    g.restore();
  }
  const base = [1, 3, 5].map(i => parseInt(g.fillStyle.slice(i, i + 2), 16)), deep = mix(base, [0, 0, 20], .5), light = mix(base, [150, 180, 255], .4);
  const im = g.getImageData(0, 0, W, H), d = im.data, slow = noise(Math.max(4, px * .55), 21), mid = noise(Math.max(3, px * .16), 5), fine = noise(Math.max(1, px * .022), 9), th = 1 - o.grain * .42, P = [];
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
    if (!d[i + 3]) continue;
    const k = Math.min(1, Math.max(0, .5 + o.pool * ((slow(x, y) - .5) * 1.5 + (mid(x, y) - .5) * .9))), col = k < .5 ? mix(light, base, k * 2) : mix(base, deep, (k - .5) * 2);
    d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2];
    if (d[i + 3] > 200 && x % 3 === 0 && y % 3 === 0) P.push(x, y);
    const n = fine(x, y); if (n > th) d[i + 3] *= Math.max(.15, 1 - (n - th) * 3.2);
  }
  g.putImageData(im, 0, 0);
  // شعيرات جفاف القلم: تنسحب باتجاه الجرّة وتتلاشى
  g.globalCompositeOperation = 'destination-out'; const q = rng(77);
  for (let s = 0, n = Math.round(o.skip * P.length / 2 / 38); s < n; s++) {
    const k = (q() * P.length / 2 | 0) * 2, x = P[k], y = P[k + 1], a = -.75 + (q() - .5) * 1.3, l = px * (.03 + .09 * q());
    g.strokeStyle = `rgba(0,0,0,${.25 + .5 * q()})`; g.lineWidth = Math.max(.6, px * .006 * (.5 + q())); g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * l / 2, y + Math.sin(a) * l / 2 + 1, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  return c;
}
