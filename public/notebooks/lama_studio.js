// استديو الإضاءة: أربع شاشات (أعلى · أمامي · ثلاثي الأبعاد · الإعدادات)
// الإعدادات كلها في كائن واحد: state. يُقرأ من studio.json ثم من الحفظ المحلي في جهازك.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { RESPONSE, STUDIOS, PAST } from './lama_lights.js?v=5';

const KEY = 'lama-notebooks-studio', MINE = KEY + '-v4', RAD = Math.PI / 180, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const REACT = { on: 0, a: 15, b: 105, lo: 4, hi: 100, gloss: 100, cast: 1, recv: 1 };
const DEF = {
  lights: [
    { id: 1, type: 'spot', name: 'كشاف الطاولة', on: 1, color: '#fff7ec', power: 21, pos: [-1.3, 1.6, -.6], aim: [.152, 0, 0], angle: 32, soft: 70, blur: 11, shadow: 1, where: 'table' },
    { id: 2, type: 'spot', name: 'كشاف الحائط', on: 1, color: '#ffe9cc', power: 8.5, pos: [-.9, 1.5, .9], aim: [.4, .3, -.31], angle: 43, soft: 90, blur: 9, shadow: 1, where: 'wall' }],
  sky: { type: 'room', power: 16, sun: 35, dir: 210, open: 0 }, ambient: 42, exposure: 95, master: 100, el: {}
};

// منحنى ألوان بلندر (LUT) وانعكاس سمائه: قيم مشتركة بين كل الخامات
const lutTex = new THREE.Data3DTexture(new Uint8Array(33 ** 3 * 4), 33, 33, 33); Object.assign(lutTex, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true });
export const SHARED = { lamaLut: { value: lutTex }, envGloss: { value: 0 }, lamaFast: { value: 0 } };
// ---------- نموذج توزيع الضوء: قبل إنشاء أي خامة ----------
export function patchLight() {
  const C = THREE.ShaderChunk, nm = 'normalmap_pars_fragment', ns = 'return mat3( T * scale, B * scale, N );';
  // البروز بنفس قوته بالطول والعرض، حتى لو الصورة مستطيلة
  if (C[nm].includes(ns)) C[nm] = C[nm].replace(ns, 'return mat3( T * inversesqrt( max( dot( T, T ), 1e-30 ) ), B * inversesqrt( max( dot( B, B ), 1e-30 ) ), N );');
  const k = 'lights_physical_pars_fragment', a = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', at = C[k].indexOf('void RE_Direct_Physical'), i = C[k].indexOf(a, at);
  if (at < 0 || i < 0) return false;
  const g = 'iblIrradiance += getIBLIrradiance( geometryNormal );', t = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
  if (!C.lights_fragment_maps.includes(g) || !C.tonemapping_pars_fragment.includes(t)) return false;
  C.lights_fragment_maps = C.lights_fragment_maps.replace(g, 'iblIrradiance += ( 1. - envGloss ) * getIBLIrradiance( geometryNormal );');
  C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace(t, `uniform highp sampler3D lamaLut;
vec3 CustomToneMapping( vec3 color ) { vec3 x = clamp( ( log2( max( color * toneMappingExposure, vec3( 1e-6 ) ) ) + 12.5 ) / 18.5, 0., 1. ); vec3 s = texture( lamaLut, ( x * 32. + .5 ) / 33. ).rgb;
return mix( pow( ( s + .055 ) / 1.055, vec3( 2.4 ) ), s / 12.92, vec3( lessThanEqual( s, vec3( .04045 ) ) ) ); }`);
  const sp = 'return smoothstep( coneCosine, penumbraCosine, angleCosine );'; if (!C.lights_pars_begin.includes(sp)) return false;
  C.lights_pars_begin = C.lights_pars_begin.replace(sp, `if ( penumbraCosine < coneCosine ) { float a = max( angleCosine, 1e-3 ); return coneCosine < .2 ? max( angleCosine, 0. ) : a * max( 0., 1. - sqrt( 1. / ( a * a ) - 1. ) / sqrt( 1. / ( coneCosine * coneCosine ) - 1. ) ); }      // لوح ضوء: نفس انتشار Cycles
	`+ sp);
  C.roughnessmap_fragment += '\nif ( lrGl > 0. && lrGl != 1. ) roughnessFactor = clamp( roughnessFactor * lrGl, .04, 1. );\n';
  C[k] = `uniform vec4 lrA; uniform float lrOn, lrGl, envGloss;
float lrCurve( float c ) { float t = clamp( ( acos( clamp( c, -1., 1. ) ) - lrA.x ) / max( .01, lrA.y - lrA.x ), 0., 1. ); return mix( lrA.w, lrA.z, .5 - .5 * cos( 3.14159265 * t ) ); }
` + C[k].slice(0, i) + `reflectedLight.directDiffuse += ( lrOn > .5 ? lrCurve( dot( geometryNormal, directLight.direction ) ) * directLight.color : irradiance ) * BRDF_Lambert( material.diffuseColor );` + C[k].slice(i + a.length);
  return true;
}
export function react(m) {
  m.userData.lrA = { value: new THREE.Vector4(15 * RAD, 105 * RAD, .04, 1) }; m.userData.lrOn = { value: 0 }; m.userData.lrGl = { value: 1 };
  m.onBeforeCompile = function (s) { s.uniforms.lrA = this.userData.lrA; s.uniforms.lrOn = this.userData.lrOn; s.uniforms.lrGl = this.userData.lrGl; Object.assign(s.uniforms, SHARED); }.bind(m); m.customProgramCacheKey = () => 'lr'; return m;
}

// خامات تتولد وقت الشغل (جلد الأنماط، المشابك، الزينة): كلها تتشارك استجابة وحدة، والجديد ياخذها على طول
const GROUPS = {}; export const group = k => GROUPS[k] ??= { mats: new Set(), u: { lrA: { value: new THREE.Vector4(15 * RAD, 105 * RAD, .04, 1) }, lrOn: { value: 0 }, lrGl: { value: 1 } } };
export function join(k, m) { const g = group(k); Object.assign(m.userData, g.u); g.mats.add(m); m.addEventListener('dispose', () => g.mats.delete(m)); return m; }

export async function makeStudio({ R, S, C, cam, VP, els, hemi, roomEnv, fit, wallY, MID, PX = MID, books = [], names: titles = [], onPlace, wall, wallSize = [8, 3] }) {
  const $ = i => document.getElementById(i), state = structuredClone(DEF);
  const old = el => { if (!el) return el; const { decor, ...q } = el; if (decor) for (const k of ['typewriter', 'phone', 'lamp']) q[k] ??= { ...decor }; if (q.book0) q.kit ??= { ...q.book0 }; return q; };      // أسماء العناصر قبل ما تنفصل
  const merge = o => { if (!o) return; if (o.el) o.el = old(o.el); if (o.lights) state.lights = o.lights; Object.assign(state.sky, o.sky); for (const k of ['ambient', 'exposure', 'master', 'el', 'lut', 'bounce', 'place', 'stamp', 'wall']) if (o[k] !== undefined) state[k] = o[k]; };
  try { merge(await fetch('studio.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null)); } catch {}
  const published = structuredClone(state), clean = o => { const { place, lut, stamp, bounce, ...q } = o; if (q.sky) { q.sky = { ...q.sky }; delete q.sky.src; } return q; };
  // حفظ لمى على جهازها يغلب دائماً، وما يلغيه أي نشر جديد. من النشر تجي الأماكن وألوان العرض فقط
  // الغرفة تفتح على الإضاءة المعتمدة. اللي تحفظينه من الاستديو ينحفظ بمفتاح جديد، فالحفظ القديم ما يرجع يحرق الإضاءة، ونسخته في «المحفوظة»
  let mine = false, stash = null, draft = null; try { if (!localStorage.getItem(KEY + '-r3')) { const a = JSON.parse(localStorage.getItem(KEY)), b = JSON.parse(localStorage.getItem(KEY + '-draft')); if (a || b) stash = { ...clean(structuredClone(published)), ...clean(a ?? {}), ...clean(b ?? {}) }; } } catch {}
  // طلب لمى (28 ديسمبر): توزيع الإضاءة مثل نسخة 24 ديسمبر. حفظ الجهاز اللي قبل ما ينلبس، وتنحفظ نسخته في «المحفوظة»
  try { if (!localStorage.getItem(KEY + '-r4')) { const a = JSON.parse(localStorage.getItem(KEY + '-v3-draft')) ?? JSON.parse(localStorage.getItem(KEY + '-v3')); if (a) stash = { ...clean(structuredClone(published)), ...clean(a) }; } } catch {}
  try { const o = JSON.parse(localStorage.getItem(MINE)); if (o) { merge(clean(o)); mine = true; } } catch {}
  try { draft = JSON.parse(localStorage.getItem(MINE + '-draft')); if (draft) merge(clean(draft)); } catch {}      // تعديل ما انحفظ قبل ما تطلعين: يرجع معك
  let rev = 0, on = false, dirty = !!draft, tab = 'lights', sel = state.lights[0]?.id, elSel = null, note = '';

  // ---------- اللمبات ----------
  const live = new Map();
  function syncLights() {
    for (const [id, o] of live) if (!state.lights.some(l => l.id === id && l.type === o.type)) { S.remove(o.l, o.l.target ?? o.l); o.l.shadow?.map?.dispose(); o.l.dispose(); live.delete(id); }
    for (const d of state.lights) {
      let o = live.get(d.id);
      if (!o) { const l = d.type === 'spot' ? new THREE.SpotLight(0xffffff, 1, 0, .5, .5, 2) : new THREE.PointLight(0xffffff, 1, 0, 2); const n = d.type === 'spot' ? (d.id === 1 ? 4096 : 2048) : 1024; l.shadow.mapSize.set(n, n); S.add(l); if (l.target) S.add(l.target); o = { l, type: d.type }; live.set(d.id, o); }
      const l = o.l; l.color.set(d.color); l.position.set(...d.pos); l.castShadow = !!d.shadow; if (!d.shadow && l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; }      // خريطة الظل ما تبقى محجوزة
      l.shadow.radius = d.blur; l.shadow.bias = -.0003; l.shadow.normalBias = d.type === 'spot' ? .0016 : .004;
      if (l.target) { l.target.position.set(...d.aim); l.angle = d.angle * RAD; l.penumbra = d.panel ? -.05 : d.soft / 100; const q = l.position.distanceTo(l.target.position); l.shadow.camera.near = Math.max(.1, q - 1.4); l.shadow.camera.far = q + 2.4; if (d.full) { l.shadow.camera.near = .06; l.shadow.camera.far = 9; if (d.src) { l.shadow.radius = -d.src / 4 / Math.tan(d.angle * RAD); l.shadow.bias = -.0012 * .06 / (d.pos[0] ** 2 + d.pos[1] ** 2 + d.pos[2] ** 2); } } } else { l.shadow.camera.near = .08; l.shadow.camera.far = 5; }
      l.shadow.camera.updateProjectionMatrix();
    }
  }
  let beat = 0, stageS = ''; function tick() { if (on && tab === 'els' && beat % 20 === 10 && !document.querySelector('#st-body:active') && onStage().join('|') !== stageS) panel(); // كشاف الطاولة يهدأ عند الحائط وكشاف الحائط يشتغل هناك
    if (++beat % 24 === 0) for (const k in els) if (els[k].live && state.el[k] && els[k].mats.size) { const n = els[k].meshes.length; syncEl(k); if (els[k].meshes.length !== n) rev++; } const f = clamp(cam.y / wallY), M = state.master / 100; for (const d of state.lights) { const l = live.get(d.id)?.l; if (!l) continue; const p = d.on ? M * d.power * (d.where === 'table' ? 1 - .62 * f : d.where === 'wall' ? f : 1) : 0; l.intensity = p; l.visible = d.on > 0; if (!l.visible && l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; } }
  }
  // ---------- السماء ----------
  const sky = new Sky(), skyScene = new THREE.Scene(), sun = new THREE.Vector3(), pm = new THREE.PMREMGenerator(R); sky.scale.setScalar(5.5); sky.visible = false; S.add(sky); Object.assign(sky.material.uniforms, SHARED);
  Object.entries({ turbidity: 4, rayleigh: 1.6, mieCoefficient: .004, mieDirectionalG: .8 }).forEach(([k, v]) => sky.material.uniforms[k].value = v); let skyTex = null, skyKey = '';
  let first = null, envSrc = '', envTex = null, lutSrc = '';
  async function loadEnv(src) { envSrc = src; try { const t = await new THREE.TextureLoader().loadAsync(src); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; const n = pm.fromEquirectangular(t); t.dispose(); if (envSrc !== src) return n.dispose(); envTex?.dispose(); envTex = n; syncSky(); rev++; } catch { envSrc = ''; } }
  async function loadLut(src) { lutSrc = src; try { const b = new Uint8Array(await fetch(src).then(r => r.ok ? r.arrayBuffer() : Promise.reject())); if (lutSrc !== src || b.length !== lutTex.image.data.length) return; lutTex.image.data.set(b); lutTex.needsUpdate = true; R.toneMapping = THREE.CustomToneMapping; rev++; } catch { lutSrc = ''; } }
  function syncSky() {
    const s = state.sky, bl = s.type === 'blender'; SHARED.envGloss.value = bl && !s.diff ? 1 : 0; for (const m of els.gold.mats) { const e = bl ? null : roomEnv; if (m.envMap !== e) { m.envMap = e; m.needsUpdate = true; } }
    if (state.lut) { if (state.lut !== lutSrc) first = loadLut(state.lut); } else { lutSrc = ''; R.toneMapping = THREE.NeutralToneMapping; }
    hemi.color.set(state.bounce?.color ?? '#ffe6c4'); hemi.groundColor.set(state.bounce?.ground ?? '#8a6a48'); sky.visible = s.type === 'sky'; const M = state.master / 100; hemi.intensity = M * state.ambient / 100; R.toneMappingExposure = state.exposure / 100;
    if (bl) { if (s.src !== envSrc) loadEnv(s.src); S.environment = envTex?.texture ?? null; S.environmentIntensity = M * s.power / 100; }
    else if (s.type === 'sky') { sun.setFromSphericalCoords(1, (90 - s.sun) * RAD, s.dir * RAD); sky.material.uniforms.sunPosition.value.copy(sun); const k = s.sun + '|' + s.dir;
      if (k !== skyKey) { skyKey = k; const v = sky.visible, sc = sky.scale.x; sky.visible = true; sky.scale.setScalar(50); skyScene.add(sky); const t = pm.fromScene(skyScene, 0, .1, 100); S.add(sky); sky.visible = v; sky.scale.setScalar(sc); skyTex?.dispose(); skyTex = t; }
      S.environment = skyTex.texture; S.environmentIntensity = M * s.power / 100 * 1.2; }
    else { S.environment = s.type === 'room' ? roomEnv : null; S.environmentIntensity = M * s.power / 100; }
  }
  // ---------- تأثر العناصر ----------
  const conf = k => ({ ...REACT, ...state.el[k] });
  function syncEl(k, all) { const e = els[k], c = conf(k); if (!e) return;
    for (const m of e.mats) { m.userData.lrA.value.set(c.a * RAD, Math.max(c.a + 2, c.b) * RAD, c.lo / 100, c.hi / 100); m.userData.lrOn.value = c.on ? 1 : 0; m.userData.lrGl.value = 100 / Math.max(10, c.gloss); } if (e.live) { const g = GROUPS[k].u; g.lrA.value.set(c.a * RAD, Math.max(c.a + 2, c.b) * RAD, c.lo / 100, c.hi / 100); g.lrOn.value = c.on ? 1 : 0; g.lrGl.value = 100 / Math.max(10, c.gloss); e.meshes = liveOf(e); }
    if (state.el[k] || all) for (const o of e.meshes) { o.castShadow = !!c.cast && o.userData.cast0; o.receiveShadow = !!c.recv; } }
  const liveOf = e => { const L = []; S.traverse(o => { if (o.isMesh && [].concat(o.material).some(m => e.mats.has(m))) { o.userData.cast0 ??= o.castShadow; o.userData.recv0 ??= o.receiveShadow; L.push(o); } }); return L; };
  // العناصر الظاهرة في المشهد الحين بس: اللي بالرف أو منشال ما يطلع بالقائمة. والجلد يتسمى باسم الدفتر اللي لابسه
  function onStage() { const has = new Set(), wear = new Map(), of = new Map(); for (const k in els) for (const m of els[k].mats) of.set(m, k); S.traverseVisible(o => { if (!o.isMesh || !o.geometry?.attributes.position?.count) return; for (const m of [].concat(o.material)) { const k = of.get(m); if (k) has.add(k); } });
    for (const b of books) if (b.group.visible && !b.dead) b.group.traverseVisible(o => { if (o.isMesh) for (const m of [].concat(o.material)) { const k = of.get(m); if (k === 'kit' || /^book\d/.test(k ?? '')) (wear.get(k) ?? wear.set(k, new Set()).get(k)).add(titles[b.i]); } });
    const first = k => /^(book|kit)/.test(k) ? 0 : /^(medal|charms|clips|gold|strap|rope|pages|lining|papers)/.test(k) ? 1 : ['ipad', 'typewriter', 'phone', 'lamp', 'table'].includes(k) ? 2 : 3; return Object.keys(els).filter(k => has.has(k)).sort((a, b) => first(a) - first(b)).map(k => [k, wear.has(k) ? 'جلد ' + [...wear.get(k)].join(' و') : els[k].name]); }
  // يرجع العنصر لأصله تماماً
  function plainEl(k) { delete state.el[k]; syncEl(k); for (const o of els[k].meshes) { o.castShadow = o.userData.cast1 ?? o.userData.cast0; o.receiveShadow = o.userData.recv0 ?? true; } }
  S.traverse(o => { if (!o.isMesh) return; const ms = [].concat(o.material); for (const k in els) if (ms.some(m => els[k].mats.has(m))) { els[k].meshes.push(o); o.userData.cast1 ??= o.castShadow; o.userData.recv0 ??= o.receiveShadow; o.userData.cast0 ??= o.castShadow || k.startsWith('board'); } });
  // ---------- ما يصل من بلندر: كل جزء ينطبق فقط إذا تغيّر في بلندر ----------
  const last = {};
  function fromBlender(o) { let ch = false; for (const k in o) { const j = JSON.stringify(o[k]); if (last[k] === j) continue; last[k] = j; ch = true; if (k === 'sky') Object.assign(state.sky, o.sky); else state[k] = o[k]; if (k === 'el') for (const e in els) syncEl(e, true); }
    if (!ch) return; if (!state.lights.some(l => l.id === sel)) sel = state.lights[0]?.id; syncLights(); syncSky(); onPlace?.(state.place); paintWall(); tick(); rev++; if (on && !act) panel(); }
  // ---------- الجدار: لون أو صورة خامة. استقباله للضوء من «توزيع الضوء» مثل باقي العناصر ----------
  let wallSrc = '', wallTex = null;
  function paintWall() { if (!wall) return; const w = state.wall ?? {}, src = w.img ?? ''; wall.color.set(w.color ?? (src ? '#ffffff' : state.place?.wall ?? '#cfc4b4')); rev++;
    if (src === wallSrc) return; wallSrc = src; wallTex?.dispose(); wallTex = null; if (!src) { wall.map = null; wall.needsUpdate = true; return; }
    const im = new Image(); im.onload = () => { if (wallSrc !== src) return; const t = wallTex = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(wallSize[0] / 1.2, wallSize[1] / (1.2 * im.height / im.width)); t.needsUpdate = true; wall.map = t; wall.needsUpdate = true; rev++; }; im.src = src; }
  function pickWall() { const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*'; f.onchange = async () => { try { const b = await createImageBitmap(f.files[0]), k = Math.min(1, 1024 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); state.wall = { img: c.toDataURL('image/jpeg', .85), color: '#ffffff' }; paintWall(); touch(); panel(); } catch { note = 'ما قدرت أفتح الصورة'; foot(); } }; f.click(); }
  const apply = () => { syncLights(); syncSky(); for (const k in els) syncEl(k); tick(); onPlace?.(state.place); paintWall(); };

  // ---------- الاستديوهات المحفوظة: قاعدة بيانات صغيرة على الجهاز، وكل حفظ جديد يدخلها بصورته ----------
  const DB = () => new Promise((r, j) => { const q = indexedDB.open('lama-lights', 1); q.onupgradeneeded = () => q.result.createObjectStore('s', { keyPath: 'id' }); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
  const db = async (m, f) => { const d = await DB(); try { return await new Promise((r, j) => { const t = d.transaction('s', m), q = f(t.objectStore('s')); t.oncomplete = () => r(q.result); t.onerror = () => j(t.error); }); } finally { d.close(); } };
  const pure = () => { const q = structuredClone(clean(state)); q.bounce = structuredClone(state.bounce); return q; }, sigOf = q => JSON.stringify([q.lights.map(({ key, ...l }) => l), q.sky?.type, q.sky?.power, q.ambient, q.exposure, q.master ?? 100, q.el ?? {}]), GONE = KEY + '-gone';
  let saves = [], gone = new Set(), back = null, chosen = null, trash = null; try { gone = new Set(JSON.parse(localStorage.getItem(GONE)) ?? []); } catch {}
  const list = () => [...saves, ...PAST.filter(p => !gone.has(p.id))], day = t => new Date(t).toLocaleString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
  const ready = (async () => { try { saves = (await db('readonly', s => s.getAll())).sort((a, b) => b.at - a.at); if (stash) await add('قبل الرجوع لإضاءة ٢٤ ديسمبر', stash, false); localStorage.setItem(KEY + '-r4', '1'); localStorage.setItem(KEY + '-r3', '1'); localStorage.removeItem(KEY + '-draft'); } catch (e) { console.warn(e); } })();
  async function add(name, s, pic = true) { const q = { id: 's' + Date.now(), name, at: Date.now(), s, pic: pic ? snap().toDataURL('image/png') : null }; saves.unshift(q); try { await db('readwrite', o => o.put(q)); } catch (e) { console.warn(e); } if (tab === 'saved' && on) panel(); return q; }
  // يلبس الاستديو المختار. اللي قبله محفوظ في «تراجع»، واستجابة العناصر ما تتغير إلا إذا كانت محفوظة معه
  function wear(q, el = true) { const s = structuredClone(q); state.lights = s.lights; Object.assign(state.sky, { type: 'blender', power: 11, sun: 35, dir: 210 }, s.sky); if (!state.sky.src && state.sky.type === 'blender') state.sky.type = 'room'; for (const k of ['ambient', 'exposure']) state[k] = s[k] ?? published[k]; state.master = s.master ?? 100; if (s.wall) { state.wall = s.wall; paintWall(); } state.bounce = s.bounce ?? structuredClone(published.bounce);
    if (el) { for (const k in state.el) if (els[k]) plainEl(k); state.el = old(s.el) ?? {}; for (const k in state.el) syncEl(k, true); } sel = state.lights[0]?.id; syncLights(); syncSky(); tick(); rev++; }
  const take = (id, q, el) => { back = pure(); wear(q, el); touch(); chosen = id; panel(); };
  const eyeC = new THREE.PerspectiveCamera(26, 1.6, .02, 6); eyeC.position.set(PX, Math.cos(.45) * 1.483, Math.sin(.45) * 1.483 - .0423); eyeC.rotation.x = .45 - Math.PI / 2;
  function snap(W = 480, H = 300) { const c = document.createElement('canvas'), k = R.getPixelRatio(), w = Math.min(W, innerWidth), h = w * H / W; c.width = W; c.height = H; R.setScissorTest(false); R.setViewport(0, 0, w, h); const v = sky.visible, f = SHARED.lamaFast.value; SHARED.lamaFast.value = -1; R.shadowMap.needsUpdate = true; R.render(S, eyeC); SHARED.lamaFast.value = f; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(R.domElement, 0, R.domElement.height - h * k, w * k, h * k, 0, 0, W, H); sky.visible = v; R.setViewport(VP.x, innerHeight - VP.y - VP.h, VP.w, VP.h); render(true); rev++; return c; }

  // ---------- الشاشات ----------
  const top = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 8), front = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 8);
  top.up.set(0, 0, -1); top.position.set(MID, 1.95, .4); top.lookAt(MID, 0, .4); front.position.set(MID, .75, 1.6); front.lookAt(MID, .75, 0);
  const panes = { top: { cam: top, half: 1.2, ax: [0, 2], sg: 1, heat: true, name: 'أعلى' }, front: { cam: front, half: 1.05, ax: [0, 1], sg: -1, heat: false, name: 'أمامي' }, view: { cam: C, name: 'ثلاثي الأبعاد' }, set: {} };
  const heat = react(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }));
  heat.onBeforeCompile = s => { Object.assign(s.uniforms, SHARED); s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', `float L=clamp(dot(outgoingLight,vec3(.2126,.7152,.0722))/2.4,0.,1.); vec3 h=mix(vec3(.02,.02,.12),vec3(.10,.22,.75),smoothstep(0.,.12,L)); h=mix(h,vec3(.05,.70,.72),smoothstep(.12,.30,L)); h=mix(h,vec3(.25,.80,.25),smoothstep(.30,.48,L)); h=mix(h,vec3(.98,.86,.15),smoothstep(.48,.68,L)); h=mix(h,vec3(.95,.25,.10),smoothstep(.68,.88,L)); h=mix(h,vec3(1.),smoothstep(.90,1.,L)); gl_FragColor=vec4(h,1.);`); }; heat.customProgramCacheKey = () => 'heat';
  function layout() {
    rev++;
    const W = innerWidth, H = innerHeight, g = 6, r = (p, x, y, w, h) => Object.assign(panes[p], { x, y, w, h });
    if (W / H > 1.1) { const w = (W - g) / 2, h = (H - g) / 2; r('front', 0, 0, w, h); r('top', w + g, 0, w, h); r('set', 0, h + g, w, h); r('view', w + g, h + g, w, h); }
    else { const w = (W - g) / 2, a = H * .24, b = H * .3; r('front', 0, 0, w, a); r('top', w + g, 0, w, a); r('view', 0, a + g, W, b); r('set', 0, a + b + 2 * g, W, H - a - b - 2 * g); }
    for (const k of ['top', 'front']) { const p = panes[k], A = p.w / p.h, hh = Math.max(p.half, 1.6 / A) * (p.zoom ??= 1); Object.assign(p.cam, { left: -hh * A, right: hh * A, top: hh, bottom: -hh }); p.cam.updateProjectionMatrix(); p.px = p.h / 2 / hh; }
    const s = $('studio').style, q = panes.set; s.left = q.x + 'px'; s.top = q.y + 'px'; s.width = q.w + 'px'; s.height = q.h + 'px';
    const v = panes.view, st = document.documentElement.style; st.setProperty('--vx', v.x + 'px'); st.setProperty('--vy', v.y + 'px'); st.setProperty('--vw', v.w + 'px'); st.setProperty('--vb', H - v.y - v.h + 'px');
    for (const k of ['top', 'front']) { const b = $('heat-' + k).style; b.left = panes[k].x + 8 + 'px'; b.top = panes[k].y + panes[k].h - 44 + 'px'; }
    Object.assign(VP, { x: v.x, y: v.y, w: v.w, h: v.h });
  }
  const rect = p => { const y = innerHeight - p.y - p.h; R.setViewport(p.x, y, p.w, p.h); R.setScissor(p.x, y, p.w, p.h); };
  function render(shadows = true) {
    if (shadows) R.shadowMap.needsUpdate = true;
    if (!on) { R.render(S, C); return; }
    R.setScissorTest(true);
    for (const k of ['view', 'top', 'front']) { const p = panes[k]; rect(p); const v = sky.visible; if (p.heat) { S.overrideMaterial = heat; sky.visible = false; } R.render(S, p.cam); S.overrideMaterial = null; sky.visible = v; R.shadowMap.needsUpdate = false; }
    overlay();
  }
  // ---------- رسم اللمبات فوق شاشتي أعلى وأمامي ----------
  const to = (p, v) => [p.x + p.w / 2 + (v[0] - p.cam.position.x) * p.px, p.y + p.h / 2 + p.sg * (v[p.ax[1]] - p.cam.position.getComponent(p.ax[1])) * p.px];
  function overlay() {
    let o = ''; for (const k of ['front', 'top']) { const p = panes[k]; o += `<clipPath id="c${k}"><rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}"/></clipPath><g clip-path="url(#c${k})">`;
      const cp = C.position.toArray(), d = new THREE.Vector3(0, 0, -.28).applyQuaternion(C.quaternion).add(C.position).toArray(), [cx, cy] = to(p, cp), [dx, dy] = to(p, d);
      o += `<line x1="${cx}" y1="${cy}" x2="${dx}" y2="${dy}" stroke="#fff" stroke-width="2" stroke-dasharray="4 4"/><circle cx="${cx}" cy="${cy}" r="5" fill="#fff"/><text x="${cx + 9}" y="${cy + 4}" fill="#fff" font-size="12">الكاميرا</text>`;
      for (const l of state.lights) { const [x, y] = to(p, l.pos), s = l.id === sel, op = l.on ? 1 : .35;
        if (l.type === 'spot') { const [ax, ay] = to(p, l.aim), L = Math.hypot(ax - x, ay - y) || 1, ux = (ax - x) / L, uy = (ay - y) / L, w = Math.tan(l.angle * RAD) * Math.hypot(...l.pos.map((v, i) => v - l.aim[i])) * p.px;
          o += `<path d="M${x} ${y}L${ax - uy * w} ${ay + ux * w}L${ax + uy * w} ${ay - ux * w}Z" fill="${l.color}" fill-opacity="${s ? .16 : .06}"/><line x1="${x}" y1="${y}" x2="${ax}" y2="${ay}" stroke="${l.color}" stroke-opacity="${op}" stroke-width="${s ? 2.5 : 1.3}"/><circle cx="${ax}" cy="${ay}" r="${s ? 7 : 4}" fill="#1d130c" stroke="${l.color}" stroke-width="2.5" stroke-opacity="${op}"/>`; }
        else o += `<circle cx="${x}" cy="${y}" r="24" fill="${l.color}" fill-opacity="${s ? .22 : .1}"/>`;
        o += `<circle cx="${x}" cy="${y}" r="${s ? 12 : 9}" fill="${l.color}" fill-opacity="${op}" stroke="#1d130c" stroke-width="2"/><text x="${x}" y="${y - 17}" fill="#fff" font-size="12" text-anchor="middle" opacity="${op}">${l.name}</text>`; }
      o += `<text x="${p.x + p.w - 14}" y="${p.y + 26}" fill="#fff" font-size="16" font-weight="600" text-anchor="start" direction="rtl">${p.name}</text></g>`; }
    $('over').innerHTML = o;
  }
  // ---------- اللمس داخل شاشتي أعلى وأمامي ----------
  let act = null; const fingers = new Map(), inPane = e => ['top', 'front'].map(k => panes[k]).find(p => e.clientX >= p.x && e.clientX < p.x + p.w && e.clientY >= p.y && e.clientY < p.y + p.h), world = (p, dx) => dx / p.px;
  const ray = new THREE.Raycaster();
  function pickEl(p, e) { ray.setFromCamera(new THREE.Vector2((e.clientX - p.x) / p.w * 2 - 1, 1 - (e.clientY - p.y) / p.h * 2), p.cam); const h = ray.intersectObjects(S.children, true).find(h => h.object.isMesh && h.object.visible && h.object !== sky && h.face); if (!h) return; const m = [].concat(h.object.material)[h.face.materialIndex] ?? h.object.material; const k = Object.keys(els).find(k => els[k].mats.has(m)); if (k) { tab = 'els'; elSel = k; flash(k); panel(); } }
  function flash(k) { const L = [...els[k].mats].filter(m => m.emissive && !m.emissiveMap && !m.emissive.getHex()); for (const m of L) { m.userData.eI = m.emissiveIntensity; m.emissive.setHex(0x3a5f8a); m.emissiveIntensity = .5; } setTimeout(() => { for (const m of L) { m.emissive.setHex(0); m.emissiveIntensity = m.userData.eI; } rev++; }, 380); }
  addEventListener('pointerdown', e => { if (!on || e.target !== R.domElement) return; const p = inPane(e); if (!p) return; e.stopImmediatePropagation(); fingers.set(e.pointerId, e);
    if (fingers.size === 2) { const [a, b] = [...fingers.values()]; act = { k: 'pinch', p, d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) * p.zoom }; return; }
    let best = null, bd = 22; for (const l of state.lights) for (const t of l.type === 'spot' ? ['pos', 'aim'] : ['pos']) { const [x, y] = to(p, l[t]), d = Math.hypot(e.clientX - x, e.clientY - y) - (l.id === sel ? 4 : 0); if (d < bd) { bd = d; best = { l, t }; } }
    act = { k: best ? 'light' : 'pan', p, ...best, x: e.clientX, y: e.clientY, m: 0 }; if (best) { sel = best.l.id; tab = 'lights'; panel(); } }, true);
  addEventListener('pointermove', e => { if (!on || !act || !fingers.has(e.pointerId)) return; e.stopImmediatePropagation(); fingers.set(e.pointerId, e); const p = act.p;
    if (act.k === 'pinch') { const [a, b] = [...fingers.values()]; if (b) { p.zoom = clamp(act.d / Math.max(20, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)), .2, 1.6); layout(); } return; }
    const dx = world(p, e.clientX - act.x), dy = world(p, e.clientY - act.y) * p.sg; act.m += Math.abs(e.clientX - act.x) + Math.abs(e.clientY - act.y); act.x = e.clientX; act.y = e.clientY;
    if (act.k === 'light') { const v = act.l[act.t], j = p.ax[1]; v[0] = clamp(v[0] + dx, -3, 3); v[j] = clamp(v[j] + dy, j === 1 ? -.8 : -2, j === 1 ? 2.4 : 3); syncLights(); touch(); const s = $('s-y'); if (s && act.t === 'pos') { s.value = Math.round(v[1] * 100); s.oninput?.(1); } }
    else { rev++; p.cam.position.x = clamp(p.cam.position.x - dx, MID - 1.5, MID + 1.5); const j = p.ax[1]; p.cam.position.setComponent(j, clamp(p.cam.position.getComponent(j) - dy, j === 1 ? -.6 : -.8, 1.9)); } }, true);
  const up = e => { if (!on || !fingers.has(e.pointerId)) return; e.stopImmediatePropagation(); fingers.delete(e.pointerId); if (act?.k === 'pan' && act.m < 6 && e.type === 'pointerup') pickEl(act.p, e); if (!fingers.size) act = null; }; addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
  addEventListener('wheel', e => { if (!on || e.target !== R.domElement) return; const p = inPane(e); if (!p) return; e.stopImmediatePropagation(); e.preventDefault(); p.zoom = clamp(p.zoom * Math.exp(e.deltaY * .001), .2, 1.6); layout(); }, { capture: true, passive: false });

  // ---------- لوحة الإعدادات ----------
  let dT = 0; const touch = () => { rev++; dirty = true; chosen = null; note = ''; foot(); clearTimeout(dT); dT = setTimeout(() => { try { localStorage.setItem(MINE + '-draft', JSON.stringify(state)); } catch {} }, 400); }, undraft = () => { clearTimeout(dT); try { localStorage.removeItem(MINE + '-draft'); } catch {} }, foot = () => { $('st-save').textContent = note || (dirty ? 'حفظ' : 'محفوظ'); $('st-save').classList.toggle('on', dirty); $('st-pub').hidden = !mine && !dirty; $('st-undo').hidden = !back; };
  const chev = d => `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`, slider = (id, label, v, a, b, unit, step = 1) => `<div class="sl"><span>${label}</span><span class="st"><button type="button" class="nu" aria-label="${label}: ٠٫١ يمين">${chev('M9 6l6 6-6 6')}</button><input type="range" id="s-${id}" aria-label="${label}" min="${a}" max="${b}" step="0.1" data-step="${step}" value="${v}"><button type="button" class="nu" aria-label="${label}: ٠٫١ يسار">${chev('M15 6l-6 6 6 6')}</button></span><output>${v}${unit}</output></div>`;
  function bind(id, unit, f) { const i = $('s-' + id); if (!i) return; const paint = () => { i.style.setProperty('--p', (i.value - i.min) / (i.max - i.min) * 100 + '%'); i.parentElement.nextElementSibling.textContent = i.value + unit; }; paint(); i.oninput = q => { paint(); if (q !== 1) { f(+i.value); touch(); } }; fine(i); }
  // النقرة والسهم يمين/شمال يحركون ٠٫١ باتجاههم، والسحب يبقى بخطوته العادية
  function fine(i) { let x0 = null, moved = false; const rtl = () => getComputedStyle(i).direction === 'rtl', put = v => { v = Math.round(clamp(v, +i.min, +i.max) * 10) / 10; if (v === +i.value) return; i.value = v; i.oninput(); }, nudge = left => put(+i.value + (left === rtl() ? .1 : -.1));
    i.onpointerdown = e => { if (e.button) return; e.preventDefault(); i.focus(); try { i.setPointerCapture(e.pointerId); } catch {} x0 = e.clientX; moved = false; };
    i.onpointermove = e => { if (x0 === null) return; if (!moved && Math.abs(e.clientX - x0) < 5) return; moved = true; const r = i.getBoundingClientRect(), t = clamp((e.clientX - r.left - 11) / (r.width - 22)), b = +i.dataset.step; put(+i.min + Math.round((rtl() ? 1 - t : t) * (i.max - i.min) / b) * b); };
    i.onpointerup = e => { if (x0 === null) return; x0 = null; if (moved) return; const r = i.getBoundingClientRect(), t = (i.value - i.min) / (i.max - i.min), at = r.left + 11 + (rtl() ? 1 - t : t) * (r.width - 22); if (Math.abs(e.clientX - at) > 11) nudge(e.clientX < at); };
    i.onpointercancel = () => { x0 = null; };
    i.previousElementSibling.onclick = () => nudge(false); i.nextElementSibling.onclick = () => nudge(true);
    i.onkeydown = e => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault(); e.stopPropagation(); nudge(e.key === 'ArrowLeft'); }; }
  const seg = (id, items, v) => `<div class="seg" id="g-${id}">${items.map(([k, n]) => `<button data-v="${k}" class="${k === v ? 'on' : ''}">${n}</button>`).join('')}</div>`, onSeg = (id, f) => { for (const b of $('g-' + id).children) b.onclick = () => { f(b.dataset.v); touch(); panel(); }; };
  const check = (id, label, v) => `<button class="ck ${v ? 'on' : ''}" id="k-${id}" role="switch" aria-checked="${!!v}"><i></i>${label}</button>`, onCheck = (id, f) => { $('k-' + id).onclick = () => { f(); touch(); panel(); }; };
  const TABS = ['lights', 'sky', 'els', 'saved', 'ready'], esc = t => String(t).replace(/[&<"]/g, c => ({ '&': '&amp;', '<': '&lt;', '"': '&quot;' })[c]), X = '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg>';
  function panel() {
    rev++;
    for (const t of TABS) { $('t-' + t).classList.toggle('on', tab === t); $('t-' + t).setAttribute('aria-selected', tab === t); } const B = $('st-body'); B.className = tab;
    const all = `<div class="grid" id="all">${slider('master', 'إضاءة المشهد كاملة', state.master, 0, 200, '%')}</div>`, bindAll = () => bind('master', '%', v => { state.master = v; syncSky(); tick(); });
    if (tab === 'lights') { const l = state.lights.find(l => l.id === sel);
      B.innerHTML = all + `<div class="chips">${state.lights.map(x => `<button data-l="${x.id}" class="${x.id === sel ? 'on' : ''}" style="--c:${x.color}"><i></i>${x.name}</button><button data-x="${x.id}" class="x" title="حذف ${x.name}" aria-label="حذف ${x.name}"><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg></button>`).join('')}<button id="add-spot" class="add">+ كشاف</button><button id="add-point" class="add">+ ضوء</button></div>` + (l ? `<div class="grid">${slider('power', 'الشدة', +l.power.toFixed(1), 0, Math.max(60, Math.ceil(l.power * 2)), '', .5)}${slider('y', 'الارتفاع', Math.round(l.pos[1] * 100), -80, 240, ' سم')}${l.type === 'spot' ? slider('angle', 'الاتساع', l.angle, 4, 75, '°') + (l.panel ? '' : slider('soft', 'نعومة الحافة', l.soft, 0, 100, '%')) : ''}${l.src ? slider('src', 'نعومة الظل', Math.round(l.src * 100), 1, 300, ' سم') : slider('blur', 'نعومة الظل', l.blur, 0, 30, '')}<label class="sl"><span>اللون</span><input type="color" id="s-color" value="${l.color}"></label></div><div class="row">${check('on', 'شغّال', l.on)}${check('shadow', 'يرمي ظل', l.shadow)}${seg('where', [['all', 'دائماً'], ['table', 'للطاولة'], ['wall', 'للحائط']], l.where)}<button id="del" class="txt">حذف</button></div>` : '<p>أضيفي كشاف أو ضوء، واسحبيه في شاشة أعلى أو أمامي.</p>');
      bindAll(); for (const b of B.querySelectorAll('[data-l]')) b.onclick = () => { sel = +b.dataset.l; panel(); };
      for (const b of B.querySelectorAll('[data-x]')) b.onclick = () => { state.lights = state.lights.filter(x => x.id !== +b.dataset.x); if (!state.lights.some(x => x.id === sel)) sel = state.lights.at(-1)?.id; syncLights(); tick(); touch(); panel(); };
      const add = type => { if (state.lights.length >= 6) { note = 'الحد 6 لمبات'; foot(); return; } const id = Math.max(0, ...state.lights.map(l => l.id)) + 1, n = state.lights.filter(l => l.type === type).length + 1; state.lights.push({ id, type, name: (type === 'spot' ? 'كشاف ' : 'ضوء ') + n, on: 1, color: '#ffe2b8', power: type === 'spot' ? 8 : 1.5, pos: [MID + .4, type === 'spot' ? 1.2 : .5, .45], aim: [MID + .4, 0, 0], angle: 24, soft: 60, blur: 8, shadow: 1, where: 'all' }); sel = id; syncLights(); tick(); touch(); panel(); };
      $('add-spot').onclick = () => add('spot'); $('add-point').onclick = () => add('point');
      if (l) { const S1 = (k, u) => bind(k, u, v => { l[k] = v; syncLights(); }); S1('power', ''); S1('angle', '°'); S1('soft', '%'); S1('blur', ''); bind('src', ' سم', v => { l.src = v / 100; syncLights(); }); bind('y', ' سم', v => { l.pos[1] = v / 100; syncLights(); }); $('s-color').oninput = e => { l.color = e.target.value; syncLights(); touch(); B.querySelector(`[data-l="${l.id}"]`).style.setProperty('--c', l.color); };
        onCheck('on', () => l.on = l.on ? 0 : 1); onCheck('shadow', () => { l.shadow = l.shadow ? 0 : 1; syncLights(); }); onSeg('where', v => l.where = v); $('del').onclick = () => { state.lights = state.lights.filter(x => x !== l); sel = state.lights.at(-1)?.id; syncLights(); touch(); panel(); }; } }
    if (tab === 'sky') { const s = state.sky; B.innerHTML = all + `<div class="row">${seg('sky', [...(s.src ? [['blender', 'بلندر']] : []), ['room', 'استديو'], ['sky', 'سماء'], ['none', 'بدون']], s.type)}</div><div class="grid">${s.type !== 'none' ? slider('spower', 'شدة السماء', s.power, 0, 200, '%') : ''}${s.type === 'sky' ? slider('sun', 'ارتفاع الشمس', s.sun, -4, 90, '°') + slider('dir', 'اتجاه الشمس', s.dir, 0, 360, '°') : ''}${slider('amb', 'الإضاءة العامة', state.ambient, 0, 200, '%')}${slider('exp', 'سطوع الصورة', state.exposure, 20, 250, '%')}</div>`;
      bindAll(); onSeg('sky', v => { s.type = v; syncSky(); });  bind('spower', '%', v => { s.power = v; syncSky(); }); bind('sun', '°', v => { s.sun = v; syncSky(); }); bind('dir', '°', v => { s.dir = v; syncSky(); }); bind('amb', '%', v => { state.ambient = v; syncSky(); }); bind('exp', '%', v => { state.exposure = v; syncSky(); }); }
    if (tab === 'saved') { const L = list(), now = sigOf(pure());
      B.innerHTML = `<div class="row"><button id="sv-add" class="on">احفظي الإضاءة الحالية</button>${trash ? '<button id="sv-back">رجّعي المحذوف</button>' : ''}<span class="hint">المسي الاسم لتغييره</span></div><div class="tiles">${L.map(q => `<div class="tile ${chosen === q.id || !chosen && sigOf(q.s) === now ? 'on' : ''}"><button data-s="${q.id}" aria-label="${esc(q.name)}">${q.pic || q.past ? `<img src="${q.pic ?? `studios/${q.id}.png`}" alt="">` : '<i class="nopic"></i>'}</button><input value="${esc(q.name)}" data-n="${q.id}" aria-label="اسم الاستديو" maxlength="40" ${q.past ? 'readonly' : ''}><button data-d="${q.id}" class="del" aria-label="حذف ${esc(q.name)}">${X}</button></div>`).join('')}</div>`;
      $('sv-add').onclick = () => { add(day(Date.now()), pure()).then(q => { chosen = q.id; panel(); }); }; if (trash) $('sv-back').onclick = () => { const q = trash; trash = null; if (q.past) { gone.delete(q.id); try { localStorage.setItem(GONE, JSON.stringify([...gone])); } catch {} } else { saves.push(q); saves.sort((a, b) => b.at - a.at); db('readwrite', o => o.put(q)).catch(() => {}); } panel(); };
      for (const b of B.querySelectorAll('[data-s]')) b.onclick = () => { const q = L.find(q => q.id === b.dataset.s); take(q.id, q.s, !q.past); };
      for (const b of B.querySelectorAll('[data-d]')) b.onclick = () => { const q = L.find(q => q.id === b.dataset.d); trash = q; if (q.past) { gone.add(q.id); try { localStorage.setItem(GONE, JSON.stringify([...gone])); } catch {} } else { saves = saves.filter(o => o !== q); db('readwrite', o => o.delete(q.id)).catch(() => {}); } panel(); };
      for (const b of B.querySelectorAll('[data-n]')) { const q = saves.find(q => q.id === b.dataset.n); if (!q) continue; b.onchange = () => { q.name = b.value.trim() || q.name; b.value = q.name; db('readwrite', o => o.put(q)).catch(() => {}); }; b.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') b.blur(); }; } }
    if (tab === 'ready') { const now = sigOf(pure()); B.innerHTML = `<div class="tiles ten many">${STUDIOS.map(q => `<div class="tile ${chosen === q.id || !chosen && sigOf({ ...q.s, el: state.el }) === now ? 'on' : ''}"><button data-s="${q.id}"><img src="studios/${q.id}.png" alt=""><span>${q.name}</span></button></div>`).join('')}</div>`;
      for (const b of B.querySelectorAll('[data-s]')) b.onclick = () => { const q = STUDIOS.find(q => q.id === b.dataset.s); take(q.id, q.s, false); }; }
    if (tab === 'els') { const stage = onStage(), names = stage.map(q => q[0]), every = Object.keys(els).filter(k => els[k].mats.size); stageS = stage.join('|'); if (elSel !== '*' && !names.includes(elSel)) elSel = '*'; const k = elSel, many = k === '*' ? every : [k], one = k === '*' ? names[0] : k, conf = () => ({ ...REACT, ...state.el[one] }), put = c => { for (const q of many) { state.el[q] = { ...c }; syncEl(q); } }, c = conf(), top0 = B.querySelector('.els ul')?.scrollTop ?? 0, now = JSON.stringify(c), same = many.every(q => JSON.stringify({ ...REACT, ...state.el[q] }) === now);
      const set = (n, v) => { put({ ...conf(), [n]: v }); mark(); draw(); };
      B.innerHTML = `<div class="els"><ul>${[['*', 'كل العناصر'], ...stage].map(([q, n]) => `<li><button data-e="${q}" class="${q === k ? 'on' : ''} ${state.el[q] ? 'mod' : ''}">${n}</button></li>`).join('')}</ul><div class="side ${k === 'walls' ? 'wall' : ''}"><div class="looks">${RESPONSE.map(q => `<button data-r="${q.id}" class="${same && JSON.stringify({ ...REACT, ...q.c }) === now ? 'on' : ''}"><canvas width="96" height="96"></canvas>${q.name}</button>`).join('')}</div>
        <div class="react"><svg id="curve" viewBox="0 0 220 112"></svg><div class="grid">${slider('a', 'يبدأ الظل', c.a, 0, 120, '°')}${slider('b', 'يكتمل الظل', c.b, 20, 180, '°')}${slider('lo', 'أغمق ظل', c.lo, 0, 100, '%')}${slider('hi', 'أقوى نور', c.hi, 0, 200, '%')}${slider('gloss', 'اللمعان', c.gloss, 10, 400, '%')}</div></div><div class="row">${check('on', 'توزيع الضوء', c.on)}${check('cast', 'يرمي ظل', c.cast)}${check('recv', 'يستقبل ظل', c.recv)}<button id="el-reset" class="txt">رجوع للأصل</button></div>${k === 'walls' ? `<div class="row wl"><label>لون الجدار <input type="color" id="wl-c" value="${state.wall?.color ?? (state.wall?.img ? '#ffffff' : state.place?.wall ?? '#cfc4b4')}"></label><button id="wl-img" class="on">صورة خامة</button>${state.wall ? '<button id="wl-no" class="txt">رجوع للأصل</button>' : ''}</div>` : ''}</div></div>`;
      if (k === 'walls') { $('wl-c').oninput = e => { state.wall = { ...state.wall, color: e.target.value }; paintWall(); touch(); }; $('wl-img').onclick = pickWall; if ($('wl-no')) $('wl-no').onclick = () => { delete state.wall; paintWall(); touch(); panel(); }; } B.querySelector('.els ul').scrollTop = top0;
      for (const b of B.querySelectorAll('[data-e]')) b.onclick = () => { elSel = b.dataset.e; if (elSel !== '*') flash(elSel); panel(); };
      for (const b of B.querySelectorAll('[data-r]')) { const q = RESPONSE.find(q => q.id === b.dataset.r); ball(b.firstChild, q.c, k === '*' ? [.5, .4, .32] : tint(one)); b.onclick = () => { back = pure(); put({ ...REACT, ...q.c }); touch(); panel(); }; }
      const mark = () => { const n = JSON.stringify(conf()); for (const b of B.querySelectorAll('[data-r]')) b.classList.toggle('on', JSON.stringify({ ...REACT, ...RESPONSE.find(q => q.id === b.dataset.r).c }) === n); for (const b of B.querySelectorAll('[data-e]')) b.classList.toggle('mod', !!state.el[b.dataset.e]); };
      const auto = (n, v) => { const o = { ...conf(), [n]: v, on: 1 }; if (n === 'a') o.b = Math.max(v + 5, o.b); if (n === 'b') o.a = Math.min(v - 5, o.a); put(o); for (const q of ['a', 'b']) { const i = $('s-' + q); i.value = o[q]; i.oninput(1); } $('k-on').classList.add('on'); mark(); draw(); };
      for (const [n, u] of [['a', '°'], ['b', '°'], ['lo', '%'], ['hi', '%']]) bind(n, u, v => auto(n, v)); bind('gloss', '%', v => set('gloss', v)); onCheck('on', () => set('on', c.on ? 0 : 1)); onCheck('cast', () => set('cast', c.cast ? 0 : 1)); onCheck('recv', () => set('recv', c.recv ? 0 : 1));
      $('el-reset').onclick = () => { back = pure(); for (const q of many) plainEl(q); touch(); panel(); };
      const sv = $('curve'), PX = d => 14 + d / 180 * 196, Y = v => 92 - v / 200 * 80; let drag = null;
      function draw() { const c = conf(), f = d => { const t = clamp((d - c.a) / Math.max(1, c.b - c.a)); return c.hi + (c.lo - c.hi) * (.5 - .5 * Math.cos(Math.PI * t)); }; let p = '', q = ''; for (let d = 0; d <= 180; d += 3) { p += (d ? 'L' : 'M') + PX(d) + ' ' + Y(f(d)); q += (d ? 'L' : 'M') + PX(d) + ' ' + Y(100 * Math.max(0, Math.cos(d * RAD))); }
        sv.innerHTML = [0, 45, 90, 135, 180].map(d => `<line x1="${PX(d)}" y1="8" x2="${PX(d)}" y2="92" stroke="#fff" stroke-opacity=".16"/><text x="${PX(d)}" y="107" fill="#f6ead6" fill-opacity=".75" font-size="9.5" text-anchor="middle">${d}°</text>`).join('') + `<path d="${q}" fill="none" stroke="#fff" stroke-opacity=".45" stroke-dasharray="4 3" stroke-width="1.2"/><path d="${p}" fill="none" stroke="#35b3e6" stroke-width="3" stroke-opacity="${c.on ? 1 : .35}"/><circle cx="${PX(c.a)}" cy="${Y(c.hi)}" r="6.5" fill="#35b3e6"/><circle cx="${PX(c.b)}" cy="${Y(c.lo)}" r="6.5" fill="#35b3e6"/>`; }
      const pt = e => { const b = sv.getBoundingClientRect(), s = Math.min(b.width / 220, b.height / 112); return [((e.clientX - b.left - (b.width - 220 * s) / 2) / s - 14) / 196 * 180, (92 - (e.clientY - b.top - (b.height - 112 * s) / 2) / s) / 80 * 200]; };
      sv.onpointerdown = e => { try { sv.setPointerCapture(e.pointerId); } catch {} const [d, v] = pt(e), c = conf(); drag = Math.hypot(d - c.a, v - c.hi) < Math.hypot(d - c.b, v - c.lo) ? ['a', 'hi'] : ['b', 'lo']; }; sv.onpointermove = e => { if (!drag) return; const [d, v] = pt(e); for (const [n, x] of [[drag[0], d], [drag[1], v]]) { const i = $('s-' + n); i.value = Math.round(x); i.oninput(); } }; sv.onpointerup = sv.onpointercancel = () => drag = null; draw(); }
    foot();
  }
  // كورة صغيرة تبين كيف النمط يوزّع الضوء على لون العنصر
  function ball(cv, c, base) { const g = cv.getContext('2d'), n = cv.width, im = g.createImageData(n, n), L = [-.5, .55, .67], H = [-.27, .3, .92], w = 4 + c.gloss * .32, hs = c.gloss / 400; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = (x + .5) / n * 2 - 1, v = 1 - (y + .5) / n * 2, r = u * u + v * v; if (r > 1) continue; const z = Math.sqrt(1 - r), dt = u * L[0] + v * L[1] + z * L[2], t = clamp((Math.acos(clamp(dt, -1, 1)) / RAD - c.a) / Math.max(1, c.b - c.a)), e = (c.hi + (c.lo - c.hi) * (.5 - .5 * Math.cos(Math.PI * t))) / 100, sp = hs * 1.1 * Math.pow(Math.max(0, u * H[0] + v * H[1] + z * H[2]), w), i = (y * n + x) * 4; for (let j = 0; j < 3; j++) im.data[i + j] = 255 * Math.pow(Math.min(1, base[j] * e * 1.15 + sp), 1 / 2.2); im.data[i + 3] = 255 * clamp((1 - Math.sqrt(r)) * n / 2); } g.putImageData(im, 0, 0); }
  function tint(k) { const m = [...els[k].mats][0], o = m.color.toArray(); if (m.map?.image) { try { const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d'); g.drawImage(m.map.image, 0, 0, 8, 8); const d = g.getImageData(0, 0, 8, 8).data, s = [0, 0, 0]; let w = 0; for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; w += a; for (let j = 0; j < 3; j++) s[j] += Math.pow(d[i + j] / 255, 2.2) * a; } for (let j = 0; j < 3; j++) o[j] *= s[j] / w; } catch {} } const M = Math.max(...o, .001), g = Math.max(1, .5 / M); return o.map(x => x * g); }
  for (const t of TABS) $('t-' + t).onclick = () => { tab = t; panel(); if (t === 'saved') ready.then(() => { const L = saves.filter(q => !q.pic); if (L.length) { const now = pure(); for (const q of L) { wear(q.s); q.pic = snap().toDataURL('image/png'); db('readwrite', o => o.put(q)).catch(() => {}); } wear(now); } if (tab === 'saved') panel(); }); };
  $('st-undo').onclick = () => { const q = back; back = null; wear(q); touch(); panel(); };
  const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
  $('st-save').onclick = async () => { let ok = false;
    if (local && Object.keys(last).length) try { note = 'يحفظ في بلندر…'; foot(); ok = (await fetch('save', { method: 'POST', body: JSON.stringify(state) })).ok; } catch {}      // مربوط ببلندر: الحفظ يدخل بلندر وينتشر لكل أجهزتك
    if (ok) { state.master = 100; for (const k in last) delete last[k]; try { localStorage.removeItem(MINE); } catch {} dirty = false; undraft(); note = 'انحفظ في بلندر'; panel(); }
    else try { localStorage.setItem(MINE, JSON.stringify({ ...state, had: published.lights.map(l => l.key).filter(Boolean), v: 2 })); dirty = false; mine = true; undraft(); note = 'انحفظ'; const p = pure(), g = sigOf(p); ready.then(() => { if (!list().some(q => sigOf(q.s) === g)) add(day(Date.now()), p); }); } catch { note = 'المتصفح منع الحفظ'; }
    foot(); setTimeout(() => { note = ''; foot(); }, 1800); };
  $('st-pub').onclick = () => { try { localStorage.removeItem(MINE); } catch {} mine = false; back = pure(); wear(published); Object.assign(state.sky, published.sky); dirty = false; undraft(); chosen = null; panel(); };
  $('st-copy').onclick = async () => { const t = JSON.stringify(state); try { await navigator.clipboard.writeText(t); $('st-copy').textContent = 'انتسخ'; } catch { $('st-copy').textContent = 'تعذّر النسخ'; } setTimeout(() => $('st-copy').textContent = 'نسخ للنشر', 1600); };
  for (const k of ['top', 'front']) { const b = $('heat-' + k), show = () => b.classList.toggle('on', panes[k].heat); show(); b.onclick = () => { rev++; panes[k].heat = !panes[k].heat; show(); }; }
  const toggle = v => { on = v; document.body.classList.toggle('studio', on); R.setScissorTest(false); if (!on) { $('over').innerHTML = ''; Object.assign(VP, { x: 0, y: 0, w: innerWidth, h: innerHeight }); } fit(); if (on) panel(); };
  $('open-studio').onclick = () => toggle(true); $('st-exit').onclick = () => toggle(false);
  R.shadowMap.autoUpdate = false; apply(); if (first) await Promise.race([first, new Promise(r => setTimeout(r, 6000))]);
  return { state, wear, snap, STUDIOS, PAST, get rev() { return rev; }, tick, render, layout, apply, toggle, fromBlender, get on() { return on; }, live, panes };
}
