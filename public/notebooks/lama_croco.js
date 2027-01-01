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
  // تعديلاتها: l إضاءة اللون، s إشباعه، z حجم الخامة (اللون)، a حجم الألفا (النتوء واللمعة)
  const BASE = { l: 1, s: 1, z: 1, a: 1 }, adj = { ...BASE }; try { Object.assign(adj, JSON.parse(localStorage['lama-croco-adj'])); } catch {}
  adj.a = adj.z;   // حجم الخامة والألفا معيار واحد
  const plainAdj = () => Object.keys(BASE).every(k => adj[k] === BASE[k]);
  // تكبير وتصغير النقشة: النسخ المتجاورة معكوسة مثل المرايا، فالحرشف يكمل على بعضه بدون خط قص. زوايا الصورة السودا تنقص.
  // بخريطة النتوء ينعكس اتجاه الميل مع المرايا (الأحمر أفقي، الأخضر رأسي)
  const flips = (im, sx, sy, normal) => { const c = document.createElement('canvas'); c.width = sx; c.height = sy; const W = im.naturalWidth, H = im.naturalHeight, q = Math.round(H * .03);
    return [[0, 0], [1, 0], [0, 1], [1, 1]].map(([fx, fy]) => { const t = document.createElement('canvas'); t.width = sx; t.height = sy; const g = t.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.translate(fx ? sx : 0, fy ? sy : 0); g.scale(fx ? -1 : 1, fy ? -1 : 1); g.drawImage(im, q, q, W - 2 * q, H - 2 * q, 0, 0, sx, sy);
      if (normal && (fx || fy)) { const d = g.getImageData(0, 0, sx, sy), a = d.data; for (let i = 0; i < a.length; i += 4) { if (fx) a[i] = 255 - a[i]; if (fy) a[i + 1] = 255 - a[i + 1]; } g.putImageData(d, 0, 0); } return t; }); };
  const sized = (im, k, normal) => { if (k === 1) return im; const W = im.naturalWidth, H = im.naturalHeight, w = Math.round(W * k), h = Math.round(H * k), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); const T = flips(im, w, h, normal);
    const x0 = Math.round((W - w) / 2), y0 = Math.round((H - h) / 2), i0 = -Math.ceil(x0 / w), j0 = -Math.ceil(y0 / h);
    for (let j = j0; y0 + j * h < H; j++) for (let i = i0; x0 + i * w < W; i++) g.drawImage(T[(i & 1) + 2 * (j & 1)], x0 + i * w, y0 + j * h);
    c.naturalWidth = W; c.naturalHeight = H; return c; };
  const shade = (r, g, b) => { const y = .2126 * r + .7152 * g + .0722 * b; return [(y + (r - y) * adj.s) * adj.l, (y + (g - y) * adj.s) * adj.l, (y + (b - y) * adj.s) * adj.l]; };
  const pixels = (im, w = im.naturalWidth, h = im.naturalHeight) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h); return [c, g, g.getImageData(0, 0, w, h)]; };
  const soft = (im, k) => { const [s] = pixels(im, Math.round(im.naturalWidth / k), Math.round(im.naturalHeight / k)); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, c.width, c.height); return g.getImageData(0, 0, c.width, c.height).data; };
  const tex = (c, like, color) => { const t = new THREE.CanvasTexture(c); if (color) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = like.wrapS; t.wrapT = like.wrapT; t.anisotropy = ani; return t; };
  // وسط كل مربع أملس وشديد اللمعة: نعرفه من خريطة الخشونة (الوسط غامق فيها والشقوق فاتحة)
  async function build(name) {
    const gloss = GLOSS.includes(name), relief = adj.a !== 1 || gloss, [im0, nim0, rim0] = await Promise.all([load(maps.map), relief ? load(maps.normalMap) : null, relief ? load(maps.roughnessMap) : null]);
    const im = sized(im0, adj.z), nim = nim0 && sized(nim0, adj.a, true), rim = rim0 && sized(rim0, adj.a);
    const maskOf = src => { const r = soft(src, 6), m = new Float32Array(r.length / 4); for (let k = 0; k < m.length; k++) m[k] = Math.min(1, Math.max(0, (112 - r[k * 4 + 1]) / 42)); return m; };
    let mask = null, normalMap = maps.normalMap, roughnessMap = maps.roughnessMap;
    if (relief) { const flat = gloss ? maskOf(rim) : null;
      for (const [src, goal, like] of [[nim, [128, 128, 255], maps.normalMap], [rim, [18, 18, 18], maps.roughnessMap]]) { const [c, g, d] = pixels(src, im0.naturalWidth, im0.naturalHeight), a = d.data; if (flat) for (let k = 0; k < flat.length; k++) for (let q = 0; q < 3; q++) a[k * 4 + q] += (goal[q] - a[k * 4 + q]) * flat[k]; g.putImageData(d, 0, 0); if (like === maps.normalMap) normalMap = tex(c, like); else roughnessMap = tex(c, like); } }
    if (gloss) mask = maskOf(sized(rim0, adj.z));
    const [c, g, d] = pixels(im), a = d.data, T = name ? ramp(CROCO.find(q => q[0] === name)[2]) : null, calm = gloss ? soft(im, 16) : null, same = adj.l === 1 && adj.s === 1;
    for (let i = 0; i < a.length; i += 4) { let v = [a[i], a[i + 1], a[i + 2]]; if (T) { let L = .2126 * a[i] + .7152 * a[i + 1] + .0722 * a[i + 2]; if (calm) L += (.2126 * calm[i] + .7152 * calm[i + 1] + .0722 * calm[i + 2] - L) * mask[i / 4]; v = T[Math.round(L)]; } if (!same) v = shade(v[0], v[1], v[2]); a[i] = v[0]; a[i + 1] = v[1]; a[i + 2] = v[2]; }
    g.putImageData(d, 0, 0);
    const m = std({ ...maps, map: tex(c, maps.map, true), normalMap, roughnessMap }); Object.assign(m.userData, { lrA: ref.userData.lrA, lrOn: ref.userData.lrOn, lrGl: ref.userData.lrGl }); return m;
  }
  // الأصل بدون تعديل محفوظ لكل لون؛ المعدّل نحتفظ بآخر واحد بس ونمسح اللي قبله من الذاكرة
  let tuned = null;
  const drop = m => { for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k] !== maps[k]) m[k].dispose(); m.dispose(); };
  const mat = name => { if (plainAdj()) { if (!name) return Promise.resolve(ref); if (!made.has(name)) made.set(name, build(name).catch(e => { made.delete(name); throw e; })); return made.get(name); }
    const key = name + JSON.stringify(adj); if (tuned?.key !== key) { const old = tuned; tuned = { key, m: build(name).catch(e => { tuned = null; throw e; }) }; old?.m.then(m => setTimeout(() => drop(m), 500), () => {}); } return tuned.m; };
  // لون الخيط والبطانة والحافة من نفس لون الجلد: الخيط غامق للغاية
  const kits = new Map(), dress = name => { if (!kits.has(name + adj.l + '_' + adj.s)) { const s = CROCO.find(q => q[0] === name)[2], col = (h, k) => new THREE.Color('#' + (s ? shade(...rgb(h)).map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('') : h.slice(1))).multiplyScalar(k), mk = (color, roughness, extra) => { const m = std({ color, roughness, ...extra }); Object.assign(m.userData, { lrA: ref.userData.lrA, lrOn: ref.userData.lrOn, lrGl: ref.userData.lrGl }); return m; };
    kits.set(name + adj.l + '_' + adj.s, { thread: mk(s ? col(s[0], .6) : col('#060607', 1), .7, { normalMap: thread, normalScale: new THREE.Vector2(.45, .45) }), lining: s ? mk(col(s[1], 1), .8) : plain.lining, rim: s ? mk(col(s[1], .8), .55) : plain.rim }); } return kits.get(name + adj.l + '_' + adj.s); };
  const isCroco = (b, i) => !b.dead && (b.rec ? b.rec.cfg.skin === 'croco' : i === 1);
  async function set(name) {
    if (!CROCO.some(q => q[0] === name)) name = '';
    const m = await mat(name); now = name; try { localStorage['lama-croco'] = name; } catch {}
    const k = dress(name);
    books.forEach((b, i) => { if (!isCroco(b, i)) return; Object.assign(b.mt, { leather: m, ...k }); if (!b.kitM) { b.outer.material = m; b.inner.material = k.lining; b.rim.material = k.rim; } b.stitch.material = k.thread; b.dyeCords(k.thread); wake(); });
  }
  // تعديل واحد ثم إعادة تلوين اللون المختار؛ بدون مفتاح = رجوع للأصل
  const tune = (k, v) => { if (k === 'z') adj.z = adj.a = v; else if (k) adj[k] = v; else Object.assign(adj, BASE); try { localStorage['lama-croco-adj'] = JSON.stringify(adj); } catch {} return set(now); };
  return { list: CROCO, set, tune, get adj() { return { ...adj }; }, get now() { return now; }, start: () => set(now).catch(e => console.warn(e)) };
}
