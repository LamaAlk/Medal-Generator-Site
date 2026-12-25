// مؤثرات الورق الحقيقي، نفسها في «مسطور فل فيو» وعلى سبورة الغرفة. الضوء من فوق يسار دايم.
// اللاصقة: شريط الصمغ فوق مسطّح، والثلث الأخير مرفوع عن السطح فيلقط الضوء ثم يعتم عند طرفه
export function noteLight(x, W, H) {
  const a = x.createLinearGradient(0, 0, 0, H); a.addColorStop(0, '#6a4a1a24'); a.addColorStop(.19, '#6a4a1a18'); a.addColorStop(.225, '#fffaf01f'); a.addColorStop(.27, '#fffaf000'); a.addColorStop(.6, '#fffaf000'); a.addColorStop(.8, '#fffaf02c'); a.addColorStop(.92, '#5a3a1a12'); a.addColorStop(1, '#4a2c1040'); x.fillStyle = a; x.fillRect(0, 0, W, H);
  for (const [cx, o] of [[0, '#fffaf038'], [W, '#3a200c33']]) { const q = x.createRadialGradient(cx, H, 0, cx, H, W * .42); q.addColorStop(0, o); q.addColorStop(1, o.slice(0, 7) + '00'); x.fillStyle = q; x.fillRect(0, 0, W, H); }
}
// ورقة انطوت من قبل: حد معتم وجنبه حد فاتح، والنصين يختلف ضوؤهم شوي
export function crease(x, W, H) {
  const y = H * .5, t = Math.max(1, H * .0022), f = W * .05; x.save(); x.globalCompositeOperation = 'source-atop'; const a = x.createLinearGradient(0, y - H * .12, 0, y + H * .12); a.addColorStop(0, '#4a2c1000'); a.addColorStop(.5, '#4a2c1017'); a.addColorStop(.501, '#fffaf026'); a.addColorStop(1, '#fffaf000'); x.fillStyle = a; x.fillRect(0, y - H * .12, W, H * .24);
  const g = c => { const q = x.createLinearGradient(0, 0, W, 0); q.addColorStop(0, c + '00'); q.addColorStop(f / W, c + '3c'); q.addColorStop(.5, c + '26'); q.addColorStop(1 - f / W, c + '3c'); q.addColorStop(1, c + '00'); return q; }; x.fillStyle = g('#2c1808'); x.fillRect(0, y - t, W, t); x.fillStyle = g('#fffaf0'); x.fillRect(0, y, W, t * 1.3); x.restore();
}
// ألياف الورق فوق الحبر: الكلام يصير داخل الورقة مو فوق زجاج
let L = null; export function fiber(x, W, H, grain, a = .24) {
  if (!grain) return; L ??= document.createElement('canvas'); L.width = W; L.height = H; const q = L.getContext('2d'); q.drawImage(grain, 0, 0, W, W); if (H > W) { q.save(); q.translate(0, 2 * W); q.scale(1, -1); q.drawImage(grain, 0, 0, W, W); q.restore(); } q.globalCompositeOperation = 'destination-in'; q.drawImage(x.canvas, 0, 0); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'multiply'; x.globalAlpha = a; x.drawImage(L, 0, 0); x.restore(); L.width = L.height = 1;
}
// ظل الورقة: خط تلامس رفيع لاصق فيها، وظل أبعد تحت زاويتينها السفلية المرفوعة. shape(q) ترسم شكلها بعرض w وطول h
export function paperShadow(w, h, m, shape, up = 1) {
  const s = document.createElement('canvas'); s.width = w + 2 * m; s.height = Math.round(h) + 2 * m; const q = s.getContext('2d'); q.shadowColor = '#000'; q.shadowOffsetX = 4000; const go = (b, a, c, d) => { q.save(); q.globalAlpha = a; q.shadowBlur = b; q.translate(m - 4000, m); q.transform(1, c, 0, d, 0, c < 0 ? -c * w : 0); shape(q); q.restore(); };
  go(5, .62, 0, 1); if (up) { go(17, .5, .05, .975); go(17, .5, -.05, .975); } else go(20, .7, 0, 1); return s;
}
