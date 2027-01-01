// قاعدة تلوين جلد التمساح: نأخذ درجة الإضاءة من الخامة الأصلية (السوداء) ونوزعها على ثلاث درجات من اللون
// (ظل الشقوق → جسم الحرشفة → أعلاها). النتوء والخشونة من الأصل بدون أي تغيير، فتبقى النقشة واللمعة مثل ما هي.
export const CROCO = [['', 'أصلي'], ['brown', 'بني', ['#150b04', '#2a180f', '#43291d']], ['green', 'أخضر', ['#070b07', '#131a13', '#273025']],
  ['oudi', 'عودي', ['#080203', '#170709', '#2a1015']], ['pink', 'وردي فاتح', ['#9c5c66', '#e3a9b3', '#f8d8dd']]];
const GLOSS = ['oudi'];
// نفس القاعدة لكل أنواع الجلد. tone: مدى إضاءة الخامة الأصلية [أغمق، الوسط، أفتح]. crop: جزء نظيف من الصورة للتكرار لما تتصغر. shine: النعام بنفس لمعة التمساح
const BLACK = ['black', 'أسود', ['#050505', '#141416', '#2e2e31']];
export const SKINS = { croco: { name: 'جلد التمساح', tone: [2, null, 38] }, ostrich: { name: 'جلد النعام', tone: [66, 104, 180], crop: [.43, .03, .77, .97], shine: .47 }, j1: { name: 'ديب براون', tone: [10, 27, 51] }, shader: { name: 'بني سادة', tone: [14, 23, 30] } };
export const colours = skin => skin === 'croco' ? CROCO : [...CROCO, BLACK];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const MID = .56;      // موضع اللون الأساسي داخل مدى الإضاءة
const ramp = (stops, [lo, mid, hi]) => { const [a, b, c] = stops.map(rgb), cl = v => Math.min(1, Math.max(0, v)); return Array.from({ length: 256 }, (_, L) => { const t = mid == null ? cl((L - lo) / (hi - lo)) : L < mid ? cl((L - lo) / (mid - lo)) * MID : MID + cl((L - mid) / (hi - mid)) * (1 - MID), [p, q, k] = t < MID ? [a, b, t / MID] : [b, c, (t - MID) / (1 - MID)]; return p.map((v, i) => Math.round(v + (q[i] - v) * k)); }); };

export function makeCroco({ THREE, std, maps, books, skins, ani, wake, thread, ready }) {
  const parts = Object.fromEntries(Object.keys(SKINS).map(k => [k, make(k)]));
  return { list: colours, set: (skin, v) => parts[skin].set(v), tune: (skin, k, v) => parts[skin].tune(k, v), adj: skin => parts[skin].adj, now: skin => parts[skin].now,
    start: () => Promise.all(Object.values(parts).map(p => p.start())) };
  function make(skin) {
  const S = SKINS[skin], list = colours(skin), key = 'lama-' + skin, M = maps[skin], base = books[skins.indexOf(skin)];      // أول دفتر أساسي من هذا الجلد: دفاترك الجديدة تاخذ منه
  if (S.shine) for (const [i, b] of books.entries()) if (skins[i] === skin) b.mt.leather.roughness = S.shine;
  const ref = base.mt.leather, plain = { lining: base.mt.lining, rim: base.mt.rim, thread: base.mt.thread }, stitch0 = base.stitch.material, made = new Map();
  let now = '', dyed = false, cur = ref; try { now = localStorage[key] ?? ''; } catch {}
  const imgs = {}, load = t => imgs[t.userData.src] ??= new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { delete imgs[t.userData.src]; no(new Error('ما تحمّلت خامة الجلد')); }; i.src = t.userData.src; });
  // تعديلاتها: l إضاءة اللون، s إشباعه، z حجم الخامة (اللون)، a حجم الألفا (النتوء واللمعة)
  const BASE = { l: 1, s: 1, z: 1, a: 1 }, adj = { ...BASE }; try { Object.assign(adj, JSON.parse(localStorage[key + '-adj'])); } catch {}
  adj.a = adj.z;   // حجم الخامة والألفا معيار واحد
  const plainAdj = () => Object.keys(BASE).every(k => adj[k] === BASE[k]);
  // تكبير وتصغير النقشة: النسخ المتجاورة معكوسة مثل المرايا، فالحرشف يكمل على بعضه بدون خط قص. زوايا الصورة السودا تنقص.
  // بخريطة النتوء ينعكس اتجاه الميل مع المرايا (الأحمر أفقي، الأخضر رأسي)
  const flips = (im, sx, sy, normal) => { const c = document.createElement('canvas'); c.width = sx; c.height = sy; const W = im.naturalWidth, H = im.naturalHeight, q = Math.round(H * .03), [x0, y0, x1, y1] = S.crop ?? [q / W, q / H, 1 - q / W, 1 - q / H];
    return [[0, 0], [1, 0], [0, 1], [1, 1]].map(([fx, fy]) => { const t = document.createElement('canvas'); t.width = sx; t.height = sy; const g = t.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.translate(fx ? sx : 0, fy ? sy : 0); g.scale(fx ? -1 : 1, fy ? -1 : 1); g.drawImage(im, x0 * W, y0 * H, (x1 - x0) * W, (y1 - y0) * H, 0, 0, sx, sy);
      if (normal && (fx || fy)) { const d = g.getImageData(0, 0, sx, sy), a = d.data; for (let i = 0; i < a.length; i += 4) { if (fx) a[i] = 255 - a[i]; if (fy) a[i + 1] = 255 - a[i + 1]; } g.putImageData(d, 0, 0); } return t; }); };
  const sized = (im, k, normal) => { if (k === 1) return im; const W = im.naturalWidth, H = im.naturalHeight, w = Math.round(W * k * (S.crop ? S.crop[2] - S.crop[0] : 1)), h = Math.round(H * k * (S.crop ? S.crop[3] - S.crop[1] : 1)), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); const T = flips(im, w, h, normal);
    const x0 = Math.round((W - w) / 2), y0 = Math.round((H - h) / 2), i0 = -Math.ceil(x0 / w), j0 = -Math.ceil(y0 / h);
    for (let j = j0; y0 + j * h < H; j++) for (let i = i0; x0 + i * w < W; i++) g.drawImage(T[(i & 1) + 2 * (j & 1)], x0 + i * w, y0 + j * h);
    c.naturalWidth = W; c.naturalHeight = H; return c; };
  const shade = (r, g, b) => { const y = .2126 * r + .7152 * g + .0722 * b; return [(y + (r - y) * adj.s) * adj.l, (y + (g - y) * adj.s) * adj.l, (y + (b - y) * adj.s) * adj.l]; };
  const pixels = (im, w = im.naturalWidth, h = im.naturalHeight) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h); return [c, g, g.getImageData(0, 0, w, h)]; };
  const soft = (im, k) => { const [s] = pixels(im, Math.round(im.naturalWidth / k), Math.round(im.naturalHeight / k)); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, c.width, c.height); return g.getImageData(0, 0, c.width, c.height).data; };
  const tex = (c, like, color) => { const t = new THREE.CanvasTexture(c); if (color) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = like.wrapS; t.wrapT = like.wrapT; t.anisotropy = ani; return t; };
  // وسط كل مربع أملس وشديد اللمعة: نعرفه من خريطة الخشونة (الوسط غامق فيها والشقوق فاتحة)
  async function build(name) {
    const gloss = skin === 'croco' && GLOSS.includes(name), relief = adj.a !== 1 || gloss, [im0, nim0, rim0] = await Promise.all([load(M.map), relief ? load(M.normalMap) : null, relief && M.roughnessMap ? load(M.roughnessMap) : null]);
    const im = sized(im0, adj.z), nim = nim0 && sized(nim0, adj.a, true), rim = rim0 && sized(rim0, adj.a);
    const maskOf = src => { const r = soft(src, 6), m = new Float32Array(r.length / 4); for (let k = 0; k < m.length; k++) m[k] = Math.min(1, Math.max(0, (112 - r[k * 4 + 1]) / 42)); return m; };
    let mask = null, normalMap = M.normalMap, roughnessMap = M.roughnessMap;
    if (relief) { const flat = gloss ? maskOf(rim) : null;
      for (const [src, goal, like] of [[nim, [128, 128, 255], M.normalMap], [rim, [18, 18, 18], M.roughnessMap]]) { if (!src) continue; const [c, g, d] = pixels(src, im0.naturalWidth, im0.naturalHeight), a = d.data; if (flat) for (let k = 0; k < flat.length; k++) for (let q = 0; q < 3; q++) a[k * 4 + q] += (goal[q] - a[k * 4 + q]) * flat[k]; g.putImageData(d, 0, 0); if (like === M.normalMap) normalMap = tex(c, like); else roughnessMap = tex(c, like); } }
    if (gloss) mask = maskOf(sized(rim0, adj.z));
    const [c, g, d] = pixels(im), a = d.data, T = name ? ramp(list.find(q => q[0] === name)[2], S.tone) : null, calm = gloss ? soft(im, 16) : null, same = adj.l === 1 && adj.s === 1;
    for (let i = 0; i < a.length; i += 4) { let v = [a[i], a[i + 1], a[i + 2]]; if (T) { let L = .2126 * a[i] + .7152 * a[i + 1] + .0722 * a[i + 2]; if (calm) L += (.2126 * calm[i] + .7152 * calm[i + 1] + .0722 * calm[i + 2] - L) * mask[i / 4]; v = T[Math.round(L)]; } if (!same) v = shade(v[0], v[1], v[2]); a[i] = v[0]; a[i + 1] = v[1]; a[i + 2] = v[2]; }
    g.putImageData(d, 0, 0);
    const m = std({ ...M, map: tex(c, M.map, true), normalMap, ...(roughnessMap ? { roughnessMap } : {}) }); if (S.shine) m.roughness = S.shine; Object.assign(m.userData, { lrA: ref.userData.lrA, lrOn: ref.userData.lrOn, lrGl: ref.userData.lrGl }); return m;
  }
  // الأصل بدون تعديل محفوظ لكل لون؛ المعدّل نحتفظ بآخر واحد بس ونمسح اللي قبله من الذاكرة
  let tuned = null;
  const drop = m => { for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k] && m[k] !== M[k]) m[k].dispose(); m.dispose(); };
  const mat = name => { if (plainAdj()) { if (!name) return Promise.resolve(ref); if (!made.has(name)) made.set(name, build(name).catch(e => { made.delete(name); throw e; })); return made.get(name); }
    const key = name + JSON.stringify(adj); if (tuned?.key !== key) { const old = tuned; tuned = { key, m: build(name).catch(e => { tuned = null; throw e; }) }; old?.m.then(m => setTimeout(() => drop(m), 500), () => {}); } return tuned.m; };
  // لون الخيط والبطانة والحافة من نفس لون الجلد: الخيط غامق للغاية
  const kits = new Map(), dress = name => { if (!kits.has(name + adj.l + '_' + adj.s)) { const s = list.find(q => q[0] === name)?.[2], col = (h, k) => new THREE.Color('#' + shade(...rgb(h)).map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')).multiplyScalar(k), mk = (color, roughness, extra) => { const m = std({ color, roughness, ...extra }); Object.assign(m.userData, { lrA: ref.userData.lrA, lrOn: ref.userData.lrOn, lrGl: ref.userData.lrGl }); return m; };
    kits.set(name + adj.l + '_' + adj.s, { thread: mk(s ? col(s[1], .45) : col('#060607', 1), .7, { normalMap: thread, normalScale: new THREE.Vector2(.45, .45) }), lining: s ? mk(col(s[1], 1), .8) : plain.lining, rim: s ? mk(col(s[1], .8), .55) : plain.rim }); } return kits.get(name + adj.l + '_' + adj.s); };
  const mine = (b, i) => !b.dead && (b.rec ? b.rec.cfg.skin : skins[i]) === skin;
  async function set(name) {
    if (!list.some(q => q[0] === name)) name = '';
    const m = await mat(name);
    // الخامة الأصلية تتحمّل عند الطلب: لازم تكون جاهزة قبل ما ترجع على الدفتر، وإلا يطلع أسود مصمت بدون نقشة
    await Promise.all([m.map, m.normalMap, m.roughnessMap].filter(t => t?.userData.src && !t.image).map(ready));
    now = name; try { localStorage[key] = name; } catch {}
    // الأصلي (لغير التمساح): نرجّع البطانة والحافة والخيط مثل ما كانت
    const back = skin !== 'croco' && !name, k = back ? plain : dress(name); if (back && !dyed && m === cur) return; dyed = !back; cur = m;
    const st = back ? (stitch0 === ref ? m : stitch0) : k.thread;
    books.forEach((b, i) => { if (!mine(b, i)) return; Object.assign(b.mt, { leather: m, ...k }); if (!b.kitM) { b.outer.material = m; b.inner.material = k.lining; b.rim.material = k.rim; b.stitch.material = st; b.dyeCords(st); } wake(); });
  }
  // تعديل واحد ثم إعادة تلوين اللون المختار؛ بدون مفتاح = رجوع للأصل
  const tune = (k, v) => { if (k === 'z') adj.z = adj.a = v; else if (k) adj[k] = v; else Object.assign(adj, BASE); try { localStorage[key + '-adj'] = JSON.stringify(adj); } catch {} return set(k ? now : ''); };      // «رجّعي الأصل»: اللون الأصلي والتعديلات كلها
  return { set, tune, get adj() { return { ...adj }; }, get now() { return now; }, start: () => set(now).catch(e => console.warn(e)) };
  }
}
