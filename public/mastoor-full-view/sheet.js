// ورقة الدفتر: نفس الرسم تستخدمه صفحة التحرير والغرفة، فتطلع متطابقة
export const PH = 2048, PW = 1544, SHEET_H = .1915, SHEET_W = .1443;
const TONE = { cream: null, white: '#fbfaf6', kraft: '#cda97a' }, INK = { cream: '#8d7f6b', white: '#8f98a3', kraft: '#6e4d2c' };
export function drawSheet(g, c, page) { // الكعب على اليسار
  if (page) g.drawImage(page, 0, 0, PW, PH); else { g.fillStyle = '#efe4c9'; g.fillRect(0, 0, PW, PH); }
  if (TONE[c.tone]) { g.fillStyle = TONE[c.tone]; g.globalAlpha = .93; g.fillRect(0, 0, PW, PH); g.globalAlpha = 1; const s = g.createLinearGradient(0, 0, PW * .13, 0); s.addColorStop(0, '#0000004d'); s.addColorStop(1, '#00000000'); g.fillStyle = s; g.fillRect(0, 0, PW * .13, PH); }
  g.strokeStyle = g.fillStyle = INK[c.tone]; g.lineWidth = 2.4; const s = 74, x0 = 130, y0 = c.rule === 'lines' ? 250 : 120, x1 = PW - 96, y1 = PH - 110; g.globalAlpha = .62;
  if (c.rule === 'lines') { g.beginPath(); for (let y = y0; y <= y1; y += s) { g.moveTo(x0, y); g.lineTo(x1, y); } g.stroke(); }
  if (c.rule === 'grid') { const n = Math.floor((x1 - x0) / s), m = Math.floor((y1 - y0) / s); g.beginPath(); for (let i = 0; i <= n; i++) { g.moveTo(x0 + i * s, y0); g.lineTo(x0 + i * s, y0 + m * s); } for (let k = 0; k <= m; k++) { g.moveTo(x0, y0 + k * s); g.lineTo(x0 + n * s, y0 + k * s); } g.stroke(); }
  if (c.rule === 'dots') for (let y = y0; y <= y1; y += s) for (let x = x0; x <= x1; x += s) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); } g.globalAlpha = 1;
}
export function drawPhoto(g, q, im) { const w = q.w * PW, h = w * im.naturalHeight / im.naturalWidth, [px, pt, pb] = q.s === 'polaroid' ? [w * .055, w * .055, w * .17] : [0, 0, 0]; g.save(); g.imageSmoothingQuality = 'high'; g.translate(q.x * PW, q.y * PH); g.rotate(q.r); g.shadowColor = '#0000005c'; g.shadowBlur = 26; g.shadowOffsetX = 9; g.shadowOffsetY = 11; g.fillStyle = '#f8f6f0'; g.fillRect(-w / 2 - px, -h / 2 - pt, w + 2 * px, h + pt + pb); g.shadowColor = 'transparent'; g.drawImage(im, -w / 2, -h / 2, w, h); if (q.s === 'tape') { g.fillStyle = '#e9dcbbd0'; g.translate(0, -h / 2); g.rotate(-.04); g.fillRect(-w * .17, -34, w * .34, 68); } g.restore(); }
