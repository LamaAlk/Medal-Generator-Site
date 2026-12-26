// إضاءة المشهد: تلبس آخر إضاءة حفظتها لمى على جهازها
// الإعدادات كلها في كائن واحد: state. يُقرأ من studio.json ثم من الحفظ المحلي في جهازك.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { STUDIOS, PAST } from './lama_lights.js?v=2';

const KEY = 'lama-notebooks-studio', RAD = Math.PI / 180, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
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

export async function makeStudio({ R, S, C, cam, VP, els, hemi, roomEnv, fit, wallY, MID, PX = MID, books = [], names: titles = [], onPlace }) {
  const $ = i => document.getElementById(i), state = structuredClone(DEF);
  const old = el => { if (!el) return el; const { decor, ...q } = el; if (decor) for (const k of ['typewriter', 'phone', 'lamp']) q[k] ??= { ...decor }; if (q.book0) q.kit ??= { ...q.book0 }; return q; };      // أسماء العناصر قبل ما تنفصل
  const merge = o => { if (!o) return; if (o.el) o.el = old(o.el); if (o.lights) state.lights = o.lights; Object.assign(state.sky, o.sky); for (const k of ['ambient', 'exposure', 'master', 'el', 'lut', 'bounce', 'place', 'stamp']) if (o[k] !== undefined) state[k] = o[k]; };
  try { merge(await fetch('studio.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null)); } catch {}
  // حفظ لمى على جهازها يغلب دائماً، وما يلغيه أي نشر جديد. من النشر تجي الأماكن وألوان العرض فقط
  const published = structuredClone(state), glow = s => (s.master ?? 100) * (s.exposure ?? 100) * s.lights.reduce((a, l) => a + (l.on ? l.power : 0), 0), clean = o => { const { place, lut, stamp, bounce, ...q } = o; if (q.sky) { q.sky = { ...q.sky }; delete q.sky.src; } return q; };
  let mine = false, stash = null, draft = null; try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && (o.v === 2 || (o.stamp ?? 0) >= 1798105678100 && glow(o) < glow(state))) { merge(clean(o)); mine = true; for (const L of published.lights) if (L.key && !(o.had ?? []).includes(L.key) && state.lights.length < 6) { const k = state.lights.find(l => l.id === 1), k0 = published.lights.find(l => l.id === 1); state.lights.push({ ...structuredClone(L), id: Math.max(0, ...state.lights.map(l => l.id)) + 1, power: +(L.power * (k && k0 ? k.power / k0.power : 1)).toFixed(2) }); } } } catch {}
  // استرجاع لمرة وحدة طلبته لمى (25 ديسمبر): الإضاءة مثل صورتها، واللي قبلها ينحفظ في «المحفوظة»
  try { if (!localStorage.getItem(KEY + '-r1')) { localStorage.setItem(KEY + '-r1', '1'); if (mine) { stash = structuredClone(clean(state)); for (const k of ['lights', 'ambient', 'exposure']) state[k] = structuredClone(published[k]); Object.assign(state.sky, published.sky); state.master = 100; localStorage.setItem(KEY, JSON.stringify({ ...state, had: published.lights.map(l => l.key).filter(Boolean), v: 2 })); } } } catch {}
  try { draft = JSON.parse(localStorage.getItem(KEY + '-draft')); if (draft) merge(clean(draft)); } catch {}      // تعديل ما انحفظ قبل ما تطلعين: يرجع معك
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
  let beat = 0; function tick() { // كشاف الطاولة يهدأ عند الحائط وكشاف الحائط يشتغل هناك
    if (++beat % 24 === 0) for (const k in els) if (els[k].live && state.el[k] && els[k].mats.size) { const n = els[k].meshes.length; syncEl(k); if (els[k].meshes.length !== n) rev++; } const f = clamp(cam.y / wallY), M = state.master / 100; for (const d of state.lights) { const l = live.get(d.id)?.l; if (!l) continue; const p = d.on ? M * d.power * (d.where === 'table' ? 1 - .62 * f : d.where === 'wall' ? f : 1) : 0; l.intensity = p; l.visible = d.on > 0; }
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
  // يرجع العنصر لأصله تماماً
  function plainEl(k) { delete state.el[k]; syncEl(k); for (const o of els[k].meshes) { o.castShadow = o.userData.cast1 ?? o.userData.cast0; o.receiveShadow = o.userData.recv0 ?? true; } }
  S.traverse(o => { if (!o.isMesh) return; const ms = [].concat(o.material); for (const k in els) if (ms.some(m => els[k].mats.has(m))) { els[k].meshes.push(o); o.userData.cast1 ??= o.castShadow; o.userData.recv0 ??= o.receiveShadow; o.userData.cast0 ??= o.castShadow || k.startsWith('board'); } });
  const apply = () => { syncLights(); syncSky(); for (const k in els) syncEl(k); tick(); onPlace?.(state.place); };

  // ---------- الاستديوهات المحفوظة: قاعدة بيانات صغيرة على الجهاز، وكل حفظ جديد يدخلها بصورته ----------
  const DB = () => new Promise((r, j) => { const q = indexedDB.open('lama-lights', 1); q.onupgradeneeded = () => q.result.createObjectStore('s', { keyPath: 'id' }); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
  const db = async (m, f) => { const d = await DB(); try { return await new Promise((r, j) => { const t = d.transaction('s', m), q = f(t.objectStore('s')); t.oncomplete = () => r(q.result); t.onerror = () => j(t.error); }); } finally { d.close(); } };
  const pure = () => { const q = structuredClone(clean(state)); q.bounce = structuredClone(state.bounce); return q; }, sigOf = q => JSON.stringify([q.lights.map(({ key, ...l }) => l), q.sky?.type, q.sky?.power, q.ambient, q.exposure, q.master ?? 100, q.el ?? {}]), GONE = KEY + '-gone';
  let saves = [], gone = new Set(), back = null, chosen = null, trash = null; try { gone = new Set(JSON.parse(localStorage.getItem(GONE)) ?? []); } catch {}
  const list = () => [...saves, ...PAST.filter(p => !gone.has(p.id))], day = t => new Date(t).toLocaleString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
  const ready = (async () => { try { saves = (await db('readonly', s => s.getAll())).sort((a, b) => b.at - a.at); if (stash) await add('إضاءتي قبل الاسترجاع', stash, false); await rewind(); } catch (e) { console.warn(e); } })();
  // طلب لمى (25 ديسمبر، 11:46): الرجوع لإضاءة قبل ساعة ووضعها في المحفوظة. مرة وحدة على كل جهاز، واللي كان قبلها ينحفظ
  async function rewind() { if (localStorage.getItem(KEY + '-r2')) return; localStorage.setItem(KEY + '-r2', '1'); const q = saves.find(q => q.name === 'إضاءتي قبل الاسترجاع'), s = q?.s ?? PAST.find(p => p.id === 'p5').s, now = pure(), g = sigOf(now); if (!list().some(o => sigOf(o.s) === g)) await add('قبل الرجوع ' + day(Date.now()), now, false); if (q) { q.name = 'إضاءتي قبل ساعة'; await db('readwrite', o => o.put(q)); } wear(s, false); back = null; localStorage.setItem(KEY, JSON.stringify({ ...state, had: published.lights.map(l => l.key).filter(Boolean), v: 2 })); undraft(); mine = true; dirty = false; if (on) panel(); }
  async function add(name, s, pic = true) { const q = { id: 's' + Date.now(), name, at: Date.now(), s, pic: pic ? snap().toDataURL('image/png') : null }; saves.unshift(q); try { await db('readwrite', o => o.put(q)); } catch (e) { console.warn(e); } return q; }
  // يلبس الاستديو المختار. اللي قبله محفوظ في «تراجع»، واستجابة العناصر ما تتغير إلا إذا كانت محفوظة معه
  function wear(q, el = true) { const s = structuredClone(q); state.lights = s.lights; Object.assign(state.sky, { type: 'blender', power: 11, sun: 35, dir: 210 }, s.sky); if (!state.sky.src && state.sky.type === 'blender') state.sky.type = 'room'; for (const k of ['ambient', 'exposure']) state[k] = s[k] ?? published[k]; state.master = s.master ?? 100; state.bounce = s.bounce ?? structuredClone(published.bounce);
    if (el) { for (const k in state.el) if (els[k]) plainEl(k); state.el = old(s.el) ?? {}; for (const k in state.el) syncEl(k, true); } sel = state.lights[0]?.id; syncLights(); syncSky(); tick(); rev++; }
  const eyeC = new THREE.PerspectiveCamera(26, 1.6, .02, 6); eyeC.position.set(PX, Math.cos(.45) * 1.483, Math.sin(.45) * 1.483 - .0423); eyeC.rotation.x = .45 - Math.PI / 2;
  function snap(W = 480, H = 300) { const c = document.createElement('canvas'), k = R.getPixelRatio(), w = Math.min(W, innerWidth), h = w * H / W; c.width = W; c.height = H; R.setScissorTest(false); R.setViewport(0, 0, w, h); const v = sky.visible, f = SHARED.lamaFast.value; SHARED.lamaFast.value = -1; R.shadowMap.needsUpdate = true; R.render(S, eyeC); SHARED.lamaFast.value = f; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(R.domElement, 0, R.domElement.height - h * k, w * k, h * k, 0, 0, W, H); sky.visible = v; R.setViewport(VP.x, innerHeight - VP.y - VP.h, VP.w, VP.h); render(true); rev++; return c; }

  const render = (shadows = true) => { if (shadows) R.shadowMap.needsUpdate = true; R.render(S, C); };
  const undraft = () => { try { localStorage.removeItem(KEY + '-draft'); } catch {} }, panel = () => {};
  R.shadowMap.autoUpdate = false; apply(); if (first) await Promise.race([first, new Promise(r => setTimeout(r, 6000))]);
  return { state, wear, snap, STUDIOS, PAST, get rev() { return rev; }, tick, render, apply, live };
}
