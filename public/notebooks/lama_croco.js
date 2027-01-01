// قاعدة تلوين جلد التمساح: نأخذ درجة الإضاءة من الخامة الأصلية (السوداء) ونوزعها على ثلاث درجات من اللون
// (ظل الشقوق → جسم الحرشفة → أعلاها). النتوء والخشونة من الأصل بدون أي تغيير، فتبقى النقشة واللمعة مثل ما هي.
export const CROCO = [['', 'أصلي'], ['brown', 'بني', ['#150b04', '#2a180f', '#43291d']], ['green', 'أخضر', ['#070b07', '#131a13', '#273025']],
  ['oudi', 'عودي', ['#080203', '#170709', '#2a1015']], ['pink', 'وردي فاتح', ['#9c5c66', '#e3a9b3', '#f8d8dd']]];
const GLOSS = ['oudi'];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const LO = 2, HI = 38, MID = .56;      // مدى إضاءة الخامة الأصلية (من 0 إلى 255) وموضع اللون الأساسي داخله
const ramp = stops => { const [a, b, c] = stops.map(rgb); return Array.from({ length: 256 }, (_, L) => { const t = Math.min(1, Math.max(0, (L - LO) / (HI - LO))), [p, q, k] = t < MID ? [a, b, t / MID] : [b, c, (t - MID) / (1 - MID)]; return p.map((v, i) => Math.round(v + (q[i] - v) * k)); }); };

export function makeCroco({ THREE, std, maps, books, ani, wake, thread }) {
  const ref = books[1].mt.leather, plain = { lining: books[1].mt.lining, rim: books[1].mt.rim }, made = new Map();      // books[1] = الأصل اللي تاخذ منه دفاتر التمساح جلدها
  let src = null, now = ''; try { now = localStorage['lama-croco'] ?? ''; } catch {}
  const imgs = {}, load = t => imgs[t.userData.src] ??= new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { delete imgs[t.userData.src]; no(new Error('ما تحمّلت خامة التمساح')); }; i.src = t.userData.src; });
  const pixels = (im, w = im.naturalWidth, h = im.naturalHeight) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h); return [c, g, g.getImageData(0, 0, w, h)]; };
  const soft = (im, k) => { const [s] = pixels(im, Math.round(im.naturalWidth / k), Math.round(im.naturalHeight / k)); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, c.width, c.height); return g.getImageData(0, 0, c.width, c.height).data; };
  const tex = (c, like, color) => { const t = new THREE.CanvasTexture(c); if (color) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = like.wrapS; t.wrapT = like.wrapT; t.anisotropy = ani; return t; };
  // وسط كل مربع أملس وشديد اللمعة: نعرفه من خريطة الخشونة (الوسط غامق فيها والشقوق فاتحة)
  async function build(name) {
    const gloss = GLOSS.includes(name), [im, nim, rim] = await Promise.all([load(maps.map), gloss ? load(maps.normalMap) : null, gloss ? load(maps.roughnessMap) : null]);
    let mask = null, normalMap = maps.normalMap, roughnessMap = maps.roughnessMap;
    if (gloss) { const r = soft(rim, 6); mask = new Float32Array(r.length / 4); for (let k = 0; k < mask.length; k++) mask[k] = Math.min(1, Math.max(0, (112 - r[k * 4 + 1]) / 42));
      for (const [src, goal, like] of [[nim, [128, 128, 255], maps.normalMap], [rim, [18, 18, 18], maps.roughnessMap]]) { const [c, g, d] = pixels(src, im.naturalWidth, im.naturalHeight), a = d.data; for (let k = 0; k < mask.length; k++) for (let q = 0; q < 3; q++) a[k * 4 + q] += (goal[q] - a[k * 4 + q]) * mask[k]; g.putImageData(d, 0, 0); if (like === maps.normalMap) normalMap = tex(c, like); else roughnessMap = tex(c, like); } }
    const [c, g, d] = pixels(im), a = d.data, T = ramp(CROCO.find(q => q[0] === name)[2]), calm = gloss ? soft(im, 16) : null;
    for (let i = 0; i < a.length; i += 4) { let L = .2126 * a[i] + .7152 * a[i + 1] + .0722 * a[i + 2]; if (calm) L += (.2126 * calm[i] + .7152 * calm[i + 1] + .0722 * calm[i + 2] - L) * mask[i / 4]; const v = T[Math.round(L)]; a[i] = v[0]; a[i + 1] = v[1]; a[i + 2] = v[2]; }
    g.putImageData(d, 0, 0);
    const m = std({ ...maps, map: tex(c, maps.map, true), normalMap, roughnessMap }); Object.assign(m.userData, { lrA: ref.userData.lrA, lrOn: ref.userData.lrOn, lrGl: ref.userData.lrGl }); return m;
  }
  const mat = name => { if (!name) return Promise.resolve(ref); if (!made.has(name)) made.set(name, build(name).catch(e => { made.delete(name); throw e; })); return made.get(name); };
  // لون الخيط والبطانة والحافة من نفس لون الجلد: الخيط غامق للغاية
  const kits = new Map(), dress = name => { if (!kits.has(name)) { const s = CROCO.find(q => q[0] === name)[2], col = (h, k) => new THREE.Color(h).multiplyScalar(k), mk = (color, roughness, extra) => { const m = std({ color, roughness, ...extra }); Object.assign(m.userData, { lrA: ref.userData.lrA, lrOn: ref.userData.lrOn, lrGl: ref.userData.lrGl }); return m; };
    kits.set(name, { thread: mk(s ? col(s[0], .6) : col('#060607', 1), .7, { normalMap: thread, normalScale: new THREE.Vector2(.45, .45) }), lining: s ? mk(col(s[1], 1), .8) : plain.lining, rim: s ? mk(col(s[1], .8), .55) : plain.rim }); } return kits.get(name); };
  const isCroco = (b, i) => !b.dead && (b.rec ? b.rec.cfg.skin === 'croco' : i === 1);
  async function set(name) {
    if (!CROCO.some(q => q[0] === name)) name = '';
    const m = await mat(name); now = name; try { localStorage['lama-croco'] = name; } catch {}
    const k = dress(name);
    books.forEach((b, i) => { if (!isCroco(b, i)) return; Object.assign(b.mt, { leather: m, ...k }); if (!b.kitM) { b.outer.material = m; b.inner.material = k.lining; b.rim.material = k.rim; } b.stitch.material = k.thread; b.dyeCords(k.thread); wake(); });
  }
  return { list: CROCO, set, get now() { return now; }, start: () => set(now).catch(e => console.warn(e)) };
}
