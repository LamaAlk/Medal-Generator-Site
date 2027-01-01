// قاعدة تلوين جلد التمساح: نأخذ درجة الإضاءة من الخامة الأصلية (السوداء) ونوزعها على ثلاث درجات من اللون
// (ظل الشقوق → جسم الحرشفة → أعلاها). النتوء والخشونة من الأصل بدون أي تغيير، فتبقى النقشة واللمعة مثل ما هي.
export const CROCO = [['', 'أصلي'], ['brown', 'بني', ['#1c0d06', '#5b301a', '#96603a']], ['green', 'أخضر', ['#06140d', '#1c4a31', '#4d8262']],
  ['oudi', 'عودي', ['#11030a', '#43101c', '#7a2f3a']], ['pink', 'وردي فاتح', ['#9c5c66', '#e3a9b3', '#f8d8dd']]];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const LO = 2, HI = 38, MID = .56;      // مدى إضاءة الخامة الأصلية (من 0 إلى 255) وموضع اللون الأساسي داخله
const ramp = stops => { const [a, b, c] = stops.map(rgb); return Array.from({ length: 256 }, (_, L) => { const t = Math.min(1, Math.max(0, (L - LO) / (HI - LO))), [p, q, k] = t < MID ? [a, b, t / MID] : [b, c, (t - MID) / (1 - MID)]; return p.map((v, i) => Math.round(v + (q[i] - v) * k)); }); };

export function makeCroco({ THREE, std, maps, books, ani, wake }) {
  const ref = books[1].mt.leather, made = new Map();      // books[1] = الأصل اللي تاخذ منه دفاتر التمساح جلدها
  let src = null, now = ''; try { now = localStorage['lama-croco'] ?? ''; } catch {}
  const original = () => src ??= new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { src = null; no(new Error('ما تحمّلت خامة التمساح')); }; i.src = maps.map.userData.src; });
  async function build(name) {
    const im = await original(), c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, c.width, c.height), a = d.data, T = ramp(CROCO.find(q => q[0] === name)[2]);
    for (let i = 0; i < a.length; i += 4) { const v = T[Math.round(.2126 * a[i] + .7152 * a[i + 1] + .0722 * a[i + 2])]; a[i] = v[0]; a[i + 1] = v[1]; a[i + 2] = v[2]; }
    g.putImageData(d, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = maps.map.wrapS; t.wrapT = maps.map.wrapT; t.anisotropy = ani;
    const m = std({ ...maps, map: t }); Object.assign(m.userData, { lrA: ref.userData.lrA, lrOn: ref.userData.lrOn, lrGl: ref.userData.lrGl }); return m;
  }
  const mat = name => { if (!name) return Promise.resolve(ref); if (!made.has(name)) made.set(name, build(name).catch(e => { made.delete(name); throw e; })); return made.get(name); };
  const isCroco = (b, i) => !b.dead && (b.rec ? b.rec.cfg.skin === 'croco' : i === 1);
  async function set(name) {
    if (!CROCO.some(q => q[0] === name)) name = '';
    const m = await mat(name); now = name; try { localStorage['lama-croco'] = name; } catch {}
    books.forEach((b, i) => { if (!isCroco(b, i)) return; b.mt.leather = m; if (!b.kitM) b.outer.material = m; wake(); });
  }
  return { list: CROCO, set, get now() { return now; }, start: () => now ? set(now).catch(e => console.warn(e)) : null };
}
