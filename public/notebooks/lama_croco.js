// قاعدة تلوين جلد التمساح: نأخذ درجة الإضاءة من الخامة الأصلية (السوداء) ونوزعها على ثلاث درجات من اللون
// (ظل الشقوق → جسم الحرشفة → أعلاها). النتوء والخشونة من الأصل بدون أي تغيير، فتبقى النقشة واللمعة مثل ما هي.
export const CROCO = [['', 'أصلي'], ['brown', 'بني', ['#150b04', '#2a180f', '#43291d']], ['green', 'أخضر', ['#070b07', '#131a13', '#273025']],
  ['oudi', 'عودي', ['#080203', '#170709', '#2a1015']], ['pink', 'وردي فاتح', ['#9c5c66', '#e3a9b3', '#f8d8dd']]];
const GLOSS = ['oudi'];
// نفس القاعدة لكل أنواع الجلد. tone: مدى إضاءة الخامة الأصلية [أغمق، الوسط، أفتح]. crop: جزء نظيف من الصورة للتكرار لما تتصغر. shine: النعام بنفس لمعة التمساح
const BLACK = ['black', 'أسود', ['#050505', '#141416', '#2e2e31']];
export const SKINS = { croco: { name: 'جلد التمساح', tone: [2, null, 38] }, ostrich: { name: 'جلد النعام', tone: [66, 104, 180], crop: [.43, .03, .77, .97], shine: .3, bump: 1.6 }, j1: { name: 'ديب براون', tone: [10, 27, 51] }, shader: { name: 'بني سادة', tone: [14, 23, 30] } };
export const colours = skin => skin === 'croco' ? CROCO : [...CROCO, BLACK];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const MID = .56;      // موضع اللون الأساسي داخل مدى الإضاءة
const ramp = (stops, [lo, mid, hi]) => { const [a, b, c] = stops.map(rgb), cl = v => Math.min(1, Math.max(0, v)); return Array.from({ length: 256 }, (_, L) => { const t = mid == null ? cl((L - lo) / (hi - lo)) : L < mid ? cl((L - lo) / (mid - lo)) * MID : MID + cl((L - mid) / (hi - mid)) * (1 - MID), [p, q, k] = t < MID ? [a, b, t / MID] : [b, c, (t - MID) / (1 - MID)]; return p.map((v, i) => Math.round(v + (q[i] - v) * k)); }); };

export function makeCroco({ THREE, std, maps, books, skins, ani, wake, thread, ready }) {
  const imgs = {}, load = t => imgs[t.userData.src] ??= new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { delete imgs[t.userData.src]; no(new Error('ما تحمّلت خامة الجلد')); }; i.src = t.userData.src; });
  // أصل كل نوع جلد من أول دفتر أساسي فيه، ناخذه قبل أي تلوين
  const O = Object.fromEntries(Object.keys(SKINS).map(k => { const b = books[skins.indexOf(k)]; return [k, { leather: b.mt.leather, lining: b.mt.lining, rim: b.mt.rim, thread: b.mt.thread, stitch: b.stitch.material }]; }));
  for (const [k, S] of Object.entries(SKINS)) if (S.shine) books.forEach((b, i) => { if (skins[i] !== k) return; b.mt.leather.roughness = S.shine; b.mt.leather.normalScale.setScalar(S.bump); });
  // ---------- إعدادات كل دفتر لحاله ----------
  // l إضاءة اللون، s إشباعه، z حجم الخامة مع الألفا (1 = الحجم الفعلي، وأصغر شي 0.7)
  const KEY = 'lama-leather', DEF = { name: '', l: 1, s: 1, z: 1 }, fix = q => ({ ...q, z: Math.min(1, Math.max(.7, q.z)) });
  let saved = null; try { saved = JSON.parse(localStorage[KEY]); } catch {}
  const id = b => b.rec ? b.rec.id : 'b' + b.i;
  const state = b => { const q = saved?.[id(b)] ?? {}, skin = b.rec ? b.rec.cfg.skin : q.skin ?? skins[b.i]; return fix({ ...DEF, ...q, skin }); };
  const keep = (b, q) => { (saved ??= {})[id(b)] = q; try { localStorage[KEY] = JSON.stringify(saved); } catch {} };
  // أول مرة بعد التغيير: ألوانها السابقة (كانت على نوع الجلد كله) تنتقل لكل دفتر
  const adopt = () => { if (saved) return; saved = {}; for (const b of books) { if (b.dead) continue; const skin = b.rec ? b.rec.cfg.skin : skins[b.i], old = { ...DEF }; try { old.name = localStorage['lama-' + skin] ?? ''; const a = JSON.parse(localStorage['lama-' + skin + '-adj']); Object.assign(old, { l: a.l, s: a.s, z: a.z }); } catch {} keep(b, fix(old)); } };

  // ---------- تلوين الخامة ----------
  const shaderOf = (r, g, b, adj) => { const y = .2126 * r + .7152 * g + .0722 * b; return [(y + (r - y) * adj.s) * adj.l, (y + (g - y) * adj.s) * adj.l, (y + (b - y) * adj.s) * adj.l]; };
  const pixels = (im, w = im.naturalWidth, h = im.naturalHeight) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h); return [c, g, g.getImageData(0, 0, w, h)]; };
  const soft = (im, k) => { const [s] = pixels(im, Math.round(im.naturalWidth / k), Math.round(im.naturalHeight / k)); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, c.width, c.height); return g.getImageData(0, 0, c.width, c.height).data; };
  const tex = (c, like, color) => { const t = new THREE.CanvasTexture(c); if (color) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = like.wrapS; t.wrapT = like.wrapT; t.anisotropy = ani; return t; };
  const lit = (m, from) => { Object.assign(m.userData, { lrA: from.userData.lrA, lrOn: from.userData.lrOn, lrGl: from.userData.lrGl }); return m; };
  const flips = (S, im, sx, sy, normal) => { const c = document.createElement('canvas'); c.width = sx; c.height = sy; const W = im.naturalWidth, H = im.naturalHeight, q = Math.round(H * .03), [x0, y0, x1, y1] = S.crop ?? [q / W, q / H, 1 - q / W, 1 - q / H];
    return [[0, 0], [1, 0], [0, 1], [1, 1]].map(([fx, fy]) => { const t = document.createElement('canvas'); t.width = sx; t.height = sy; const g = t.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.translate(fx ? sx : 0, fy ? sy : 0); g.scale(fx ? -1 : 1, fy ? -1 : 1); g.drawImage(im, x0 * W, y0 * H, (x1 - x0) * W, (y1 - y0) * H, 0, 0, sx, sy);
      if (normal && (fx || fy)) { const d = g.getImageData(0, 0, sx, sy), a = d.data; for (let i = 0; i < a.length; i += 4) { if (fx) a[i] = 255 - a[i]; if (fy) a[i + 1] = 255 - a[i + 1]; } g.putImageData(d, 0, 0); } return t; }); };
  const sized = (S, im, k, normal) => { if (k === 1) return im; const W = im.naturalWidth, H = im.naturalHeight, w = Math.round(W * k * (S.crop ? S.crop[2] - S.crop[0] : 1)), h = Math.round(H * k * (S.crop ? S.crop[3] - S.crop[1] : 1)), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); const T = flips(S, im, w, h, normal);
    const x0 = Math.round((W - w) / 2), y0 = Math.round((H - h) / 2), i0 = -Math.ceil(x0 / w), j0 = -Math.ceil(y0 / h);
    for (let j = j0; y0 + j * h < H; j++) for (let i = i0; x0 + i * w < W; i++) g.drawImage(T[(i & 1) + 2 * (j & 1)], x0 + i * w, y0 + j * h);
    c.naturalWidth = W; c.naturalHeight = H; return c; };
  // وسط كل مربع أملس وشديد اللمعة: نعرفه من خريطة الخشونة (الوسط غامق فيها والشقوق فاتحة)
  async function build(skin, adj) {
    const S = SKINS[skin], M = maps[skin], ref = O[skin].leather, name = adj.name, list = colours(skin);
    const gloss = skin === 'croco' && GLOSS.includes(name), relief = adj.z !== 1 || gloss, [im0, nim0, rim0] = await Promise.all([load(M.map), relief ? load(M.normalMap) : null, relief && M.roughnessMap ? load(M.roughnessMap) : null]);
    const im = sized(S, im0, adj.z), nim = nim0 && sized(S, nim0, adj.z, true), rim = rim0 && sized(S, rim0, adj.z);
    const maskOf = src => { const r = soft(src, 6), m = new Float32Array(r.length / 4); for (let k = 0; k < m.length; k++) m[k] = Math.min(1, Math.max(0, (112 - r[k * 4 + 1]) / 42)); return m; };
    let mask = null, normalMap = M.normalMap, roughnessMap = M.roughnessMap;
    if (relief) { const flat = gloss ? maskOf(rim) : null;
      for (const [src, goal, like] of [[nim, [128, 128, 255], M.normalMap], [rim, [18, 18, 18], M.roughnessMap]]) { if (!src) continue; const [c, g, d] = pixels(src, im0.naturalWidth, im0.naturalHeight), a = d.data; if (flat) for (let k = 0; k < flat.length; k++) for (let q = 0; q < 3; q++) a[k * 4 + q] += (goal[q] - a[k * 4 + q]) * flat[k]; g.putImageData(d, 0, 0); if (like === M.normalMap) normalMap = tex(c, like); else roughnessMap = tex(c, like); } }
    if (gloss) mask = maskOf(sized(S, rim0, adj.z));
    const [c, g, d] = pixels(im), a = d.data, T = name ? ramp(list.find(q => q[0] === name)[2], S.tone) : null, calm = gloss ? soft(im, 16) : null, same = adj.l === 1 && adj.s === 1;
    for (let i = 0; i < a.length; i += 4) { let v = [a[i], a[i + 1], a[i + 2]]; if (T) { let L = .2126 * a[i] + .7152 * a[i + 1] + .0722 * a[i + 2]; if (calm) L += (.2126 * calm[i] + .7152 * calm[i + 1] + .0722 * calm[i + 2] - L) * mask[i / 4]; v = T[Math.round(L)]; } if (!same) v = shaderOf(v[0], v[1], v[2], adj); a[i] = v[0]; a[i + 1] = v[1]; a[i + 2] = v[2]; }
    g.putImageData(d, 0, 0);
    const m = std({ ...M, map: tex(c, M.map, true), normalMap, ...(roughnessMap ? { roughnessMap } : {}) }); if (S.shine) { m.roughness = S.shine; m.normalScale.setScalar(S.bump); } return lit(m, ref);
  }
  // نفس الإعدادات تعطي نفس الخامة؛ اللي ما عاد عليها دفتر تنمسح من الذاكرة
  const made = new Map(), sig = q => [q.skin, q.name, q.l, q.s, q.z].join('|'), plain = q => !q.name && q.l === 1 && q.s === 1 && q.z === 1;
  const mat = q => { if (plain(q)) return Promise.resolve(O[q.skin].leather); const k = sig(q); if (!made.has(k)) made.set(k, build(q.skin, q).catch(e => { made.delete(k); throw e; })); return made.get(k); };
  const sweep = () => setTimeout(() => { const used = new Set(books.filter(b => !b.dead).map(b => sig(state(b)))); for (const [k, p] of made) if (!used.has(k)) { made.delete(k); p.then(m => { const M = maps[k.split('|')[0]]; for (const n of ['map', 'normalMap', 'roughnessMap']) if (m[n] && m[n] !== M[n]) m[n].dispose(); m.dispose(); }, () => {}); } }, 800);
  // لون الخيط والبطانة والحافة من نفس لون الجلد: الخيط غامق للغاية
  const kits = new Map(), dress = q => { const key = [q.skin, q.name, q.l, q.s].join('|'); if (!kits.has(key)) { const o = O[q.skin], s = colours(q.skin).find(c => c[0] === q.name)?.[2], col = (h, k) => new THREE.Color('#' + shaderOf(...rgb(h), q).map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')).multiplyScalar(k), mk = (color, roughness, extra) => lit(std({ color, roughness, ...extra }), o.leather);
    kits.set(key, { thread: mk(s ? col(s[1], .45) : col('#060607', 1), .7, { normalMap: thread, normalScale: new THREE.Vector2(.45, .45) }), lining: s ? mk(col(s[1], 1), .8) : o.lining, rim: s ? mk(col(s[1], .8), .55) : o.rim }); } return kits.get(key); };
  async function apply(b) {
    if (b.dead) return;
    const q = state(b), turn = b.lqn = (b.lqn ?? 0) + 1, m = await mat(q);
    // الخامة الأصلية تتحمّل عند الطلب: لازم تكون جاهزة قبل ما ترجع على الدفتر، وإلا يطلع أسود مصمت بدون نقشة
    await Promise.all([m.map, m.normalMap, m.roughnessMap].filter(t => t?.userData.src && !t.image).map(ready));
    if (turn !== b.lqn || b.dead) return;
    const o = O[q.skin], back = !q.name && q.skin !== 'croco', k = back ? { lining: o.lining, rim: o.rim, thread: o.thread } : dress(q), st = back ? (o.stitch === o.leather ? m : o.stitch) : k.thread;
    Object.assign(b.mt, { leather: m, ...k }); if (!b.kitM) { b.outer.material = m; b.inner.material = k.lining; b.rim.material = k.rim; b.stitch.material = st; b.dyeCords(st); } wake(); sweep();
  }
  // تعديل دفتر واحد
  const set = (b, patch) => { const q = fix({ ...state(b), ...patch }); keep(b, q); return apply(b); };
  return { list: colours, state, apply, set, reset: b => set(b, DEF), start: () => { adopt(); return Promise.all(books.filter(b => !b.dead).map(b => apply(b).catch(e => console.warn(e)))); } };
}
