// جلد الميدالية يتبع خامة الغلاف: البني اللي حول الرسمة ياخذ لون جلد دفترها (أي خامة كانت)، وملمسه وتفاصيله من صورته الأصلية.
// ألوان الرسمة نفسها (الخيل، العلم، السرج، عباية الفارس) ما تتغير
export function makeLeather({ react, books, edges, wake }) {
  const MEDAL = /medals\/(falcon|knight|horse)_c/, STRAP = /books\/strap_c/, mats = new Map(), pics = new Map(), probe = document.createElement('canvas'), tones = new WeakMap(); probe.width = probe.height = 16;
  const pg = probe.getContext('2d', { willReadFrequently: true });
  const pic = src => { let p = pics.get(src); if (!p) { p = { img: new Image() }; p.img.src = src; p.img.onload = () => { p.ok = true; }; pics.set(src, p); } return p.ok ? p.img : null; };
  // متوسط لون الغلاف (بدون الزوايا السودا)
  function toneOf(m) { const t = m.map, im = t?.image; if (!im) return t ? null : m.color.getHexString();
    let v = tones.get(im); if (!v) { pg.clearRect(0, 0, 16, 16); pg.drawImage(im, 0, 0, 16, 16); const d = pg.getImageData(1, 1, 14, 14).data; let r = 0, g = 0, b = 0, n = d.length / 4; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; } v = [r / n, g / n, b / n].map(x => Math.min(255, Math.round(x / 3) * 3)); tones.set(im, v); }
    return v.map(x => x.toString(16).padStart(2, '0')).join(''); }
  const rgb = h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  // قناع الجلد جاهز لكل ميدالية (أبيض = جلد، أسود = الرسمة)
  function paint(img, mask, hex) { const W = img.naturalWidth, H = img.naturalHeight, flip = im => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.translate(0, H); g.scale(1, -1); g.drawImage(im, 0, 0, W, H); return [c, g, g.getImageData(0, 0, W, H)]; };
    const [c, g, d] = flip(img), m = mask && flip(mask)[2].data, a = d.data, T = rgb(hex);
    // السير المعلقة فيه الميدالية كله جلد: ياخذ اللون ويبقى حبيبه
    let mean = 0; if (!m) { for (let i = 0; i < a.length; i += 64) mean += .2126 * a[i] + .7152 * a[i + 1] + .0722 * a[i + 2]; mean /= Math.ceil(a.length / 64); }
    for (let i = 0; i < a.length; i += 4) { const w = m ? m[i] / 255 : 1; if (!w) continue; const L = .2126 * a[i] + .7152 * a[i + 1] + .0722 * a[i + 2], k = m ? Math.min(1.5, .55 + L / 55) : Math.min(1.5, Math.max(.6, L / mean)); for (let q = 0; q < 3; q++) a[i + q] += (T[q] * k - a[i + q]) * w; }
    g.putImageData(d, 0, 0); return c; }
  function copy(orig) { const m = orig.clone(); react(m); for (const k of ['lrA', 'lrOn', 'lrGl']) if (orig.userData[k]) m.userData[k] = orig.userData[k]; return m; }
  function made(orig, hex) { const key = orig.uuid + hex; let m = mats.get(key); if (m) return m;
    let map = null; if (orig.map) { const src = orig.map.userData.src, img = pic(src), whole = STRAP.test(src), mask = whole ? null : pic(src.replace(/_c\.webp.*$/, '_m.png')); if (!img || (!whole && !mask)) return null; map = new orig.map.constructor(paint(img, mask, hex)); Object.assign(map, { colorSpace: orig.map.colorSpace, flipY: false, anisotropy: orig.map.anisotropy, wrapS: orig.map.wrapS, wrapT: orig.map.wrapT }); map.needsUpdate = true; }
    m = copy(orig); if (map) m.map = map; else { const [r, g, b] = rgb(hex).map(x => Math.round(x * .75)); m.color.setStyle(`rgb(${r},${g},${b})`); } m.userData.lamaBase = orig; mats.set(key, m); return m; }
  return function sync() { const used = new Set(); let changed = false;
    for (const book of books) { if (book.dead || !book.group.visible || !book.outer) continue; let hex;
      book.group.traverse(o => { if (!o.isMesh || Array.isArray(o.material)) return; const cur = o.material, orig = cur.userData.lamaBase ?? cur; const src = orig.map?.userData.src ?? ''; if (!MEDAL.test(src) && !STRAP.test(src) && !edges.has(orig)) return;
        hex ??= toneOf(book.outer.material); const m = hex && made(orig, hex); if (m) { used.add(m); if (m !== cur) { o.material = m; changed = true; } } else used.add(cur); }); }
    // الدفاتر المخفية تحتفظ بخامتها، والباقي غير المستعمل ينمسح من الذاكرة
    for (const book of books) if (!book.dead && !book.group.visible) book.group.traverse(o => { if (o.isMesh) used.add(o.material); });
    for (const [k, m] of mats) if (!used.has(m)) { m.map?.dispose(); m.dispose(); mats.delete(k); }
    if (changed) wake(); };
}
