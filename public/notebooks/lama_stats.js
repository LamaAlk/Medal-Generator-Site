// شريط الأرقام تحت: كل المجسمات، والشغّال منها الحين، وحجم الخامات بذاكرة كرت الشاشة. ينحسب مرة كل ثانية ونص، ما يلمس الرسم
const nf = new Intl.NumberFormat('en-US'), mb = b => b >= 1e9 ? (b / 1073741824).toFixed(2) + ' GB' : (b / 1048576).toFixed(1) + ' MB';
const tris = o => { const g = o.geometry, n = g.index ? g.index.count : g.attributes.position?.count ?? 0; return Math.floor(Math.min(n, g.drawRange.count) / 3) * (o.isInstancedMesh ? o.count : 1); };
export function count(S, groups) { // تكرار نفس الصورة على خامتين ينحسب مرة وحدة
  const seen = new Set(), pics = new Map(), A = { n: 0, t: 0 }, B = { n: 0, t: 0 }; let top = null, sum = 0;
  const tex = (t, m) => { const d = t.source?.data ?? t.image, w = d?.naturalWidth || d?.videoWidth || d?.width, h = d?.naturalHeight || d?.videoHeight || d?.height; if (!w || !h || pics.has(t.source)) return; const px = d.data?.BYTES_PER_ELEMENT ? d.data.byteLength : w * h * 4, b = t.generateMipmaps || t.mipmaps?.length ? px * 4 / 3 : px, q = { b, w, h, name: name(t, d, m) }; pics.set(t.source, q); sum += b; if (!top || b > top.b) top = q; };
  const walk = (o, on) => { on &&= o.visible; if (o.isMesh && o.geometry && !seen.has(o)) { seen.add(o); const t = tris(o); A.n++; A.t += t; if (on) { B.n++; B.t += t; for (const m of [o.material].flat()) if (m && m.visible !== false) { for (const k in m) if (m[k]?.isTexture && !m[k].isRenderTargetTexture) tex(m[k], m); if (m.uniforms) for (const k in m.uniforms) if (m.uniforms[k].value?.isTexture && !m.uniforms[k].value.isRenderTargetTexture) tex(m.uniforms[k].value, m); } } } for (const c of o.children) walk(c, on); };
  walk(S, true); for (const g of groups) if (!g.parent) walk(g, false); return { all: A, on: B, sum, top, pics: pics.size };
}
const name = (t, d, m) => { const u = t.userData?.src ?? d.currentSrc ?? d.src ?? ''; return (u && !/^(blob|data):/.test(u) ? decodeURIComponent(u.split('?')[0].split('/').pop()) : t.name || m.name || 'صورة'); };
export function makeStats({ S, books }) {
  const bar = document.createElement('div'); bar.id = 'stats'; bar.setAttribute('aria-label', 'أرقام المشهد'); document.body.append(bar); let last = '';
  const draw = () => { if (document.hidden) return; const c = count(S, books.map(b => b.group)), T = [['كل المجسمات', nf.format(c.all.n)], ['كل البوليقونز', nf.format(c.all.t)], ['المفعّلة الحين', nf.format(c.on.n)], ['بوليقونز المفعّلة', nf.format(c.on.t)], ['خامات المشهد', mb(c.sum)], ...(c.top ? [['الأعلى حجم', `${c.top.name} ${c.top.w}×${c.top.h} ${mb(c.top.b)}`]] : [])], k = JSON.stringify(T); if (k === last) return; last = k; bar.replaceChildren(...T.map(([a, b]) => { const s = document.createElement('span'), v = document.createElement('bdi'); v.dir = 'ltr'; v.textContent = b; s.append(a + ' ', v); return s; })); };
  draw(); const id = setInterval(draw, 1500); return { draw, stop: () => clearInterval(id) };
}
