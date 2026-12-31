// زينة المكتب: هاتف وأباجورة. ملفات لمى الأصلية كما هي، والأباجورة تشتغل بلمسة وقوتها بضغطة مطوّلة
import * as THREE from 'three';
import { loadGLB, gloss } from './lama_glb.js?v=2';

const KEY = 'lama-lamp', FULL = 1.35, WARM = 0xffbf82;
//            الملف          x      z      دوران
const SPOTS = [['lamp', .425, -.185, -.42]];      // التلفون منشال بطلب لمى. يرجع إذا رجع هذا السطر: ['phone', .5, .04, -.24]
const CSS = `#lamp{position:fixed;z-index:6;width:236px;padding:12px 18px 14px;border-radius:26px;background:#1d130cf2;color:#f6ead6;direction:rtl;transform:translate(-50%,-100%);animation:lampin .22s cubic-bezier(.22,1,.36,1);touch-action:none}#lamp[hidden]{display:none}@keyframes lampin{from{opacity:0;translate:0 10px}}
#lamp b{display:flex;justify-content:space-between;align-items:baseline;font-weight:400;font-size:15px}#lamp output{font:600 28px/36px "IBM Plex Sans Arabic",sans-serif;font-variant-numeric:tabular-nums;color:#ffb668}#lamp output small{font-size:14px;font-weight:400;color:#cdb898}
#lamp input{appearance:none;-webkit-appearance:none;width:100%;height:36px;margin:0;background:none;cursor:pointer;direction:rtl}#lamp input::-webkit-slider-runnable-track{height:6px;border-radius:3px;background:linear-gradient(to left,#ffb668 var(--p),#f6ead62e var(--p))}#lamp input::-webkit-slider-thumb{-webkit-appearance:none;width:26px;height:26px;margin-top:-10px;border-radius:50%;background:#fff3dc;box-shadow:0 0 14px #ffb668aa}#lamp input::-moz-range-track{height:6px;border-radius:3px;background:#f6ead62e}#lamp input::-moz-range-progress{height:6px;border-radius:3px;background:#ffb668}#lamp input::-moz-range-thumb{width:26px;height:26px;border:0;border-radius:50%;background:#fff3dc}
@media(prefers-reduced-motion:reduce){#lamp{animation:none}}`;

// تتحمّل قبل الاستديو عشان خاماتها تدخل معه. كل خامة قطعة وحدة، فالرسم خفيف
export async function loadDecor({ S, react, env, tableY, folder = 'decor/' }) {
  const out = { parts: {}, mats: [], of: {} };
  await Promise.all(SPOTS.map(async ([name, x, z, r]) => { try {
    const box = await loadGLB(`${folder}${name}.glb?v=2`, { react: m => { if (m.name === 'Polished dark copper') { m.envMap = env; m.envMapIntensity = 1; } return react(gloss(m, env)); } }); for (const o of box.children) { out.mats.push(o.material); (out.of[name] ??= []).push(o.material); }
    box.position.set(x, tableY + .0005, z); box.rotation.y = r; S.add(box); box.updateMatrixWorld(true); out.parts[name] = box; } catch (e) { console.warn('زينة ما تحمّلت: ' + name, e); } }));
  return out;
}

export function makeLamp({ box, S, C, cv, still, busy, wake, grab, touch }) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  const s = { on: true, p: 55 }; try { Object.assign(s, JSON.parse(localStorage.getItem(KEY))); } catch {}
  const l = new THREE.SpotLight(WARM, 0, 0, 1.12, .85, 2), glow = []; const place = () => { l.position.copy(box.localToWorld(new THREE.Vector3(.004, .318, .03))); l.target.position.copy(box.localToWorld(new THREE.Vector3(0, 0, .11))); l.target.updateMatrixWorld(); }; place(); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.radius = 5; l.shadow.bias = -.0006; l.shadow.normalBias = .0012; l.shadow.camera.near = .02; l.shadow.camera.far = 2.2; S.add(l, l.target); l.target.updateMatrixWorld();
  for (const o of box.children) if (o.material.emissive?.getHex()) glow.push([o.material, o.material.emissiveIntensity]);
  let k = s.on ? 1 : 0, rev = 0, muted = false; const want = () => s.on ? 1 : 0, set = () => { const p = k * s.p / 100; l.intensity = muted ? 0 : p * FULL; for (const [m, e] of glow) m.emissiveIntensity = e * p * (m.name.includes('bulb') ? 1.6 : 3); rev++; const dark = !(k * s.p > 0); l.shadow.autoUpdate = !dark; if (dark && l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; } } /* المطفأة ما ينرسم لها ظل ولا تحجز ذاكرة */, keep = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} }; set();
  const el = document.createElement('div'); el.id = 'lamp'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'قوة ضوء الأباجورة'); el.innerHTML = '<b><span>قوة الضوء</span><output></output></b><input type="range" min="0" max="100" step="1" aria-label="قوة الضوء من مية">'; document.body.append(el);
  const inp = el.querySelector('input'), num = el.querySelector('output'), show = () => { inp.value = s.p; inp.style.setProperty('--p', s.p + '%'); num.innerHTML = `${s.p}<small> من 100</small>`; }, power = v => { s.p = Math.round(Math.min(100, Math.max(0, v))); s.on = s.p > 0; k = want(); set(); show(); keep(); wake?.(); };
  const at = () => { const v = box.localToWorld(new THREE.Vector3(0, .1, 0)).project(C), x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight; el.style.left = Math.min(innerWidth - 130, Math.max(130, x - 250)) + 'px'; el.style.top = Math.min(innerHeight - 200, Math.max(120, y + 40)) + 'px'; }, open = () => { at(); show(); el.hidden = false; }, shut = () => { el.hidden = true; };
  inp.oninput = () => power(+inp.value);
  // لمسة: تشغيل وإطفاء. ضغطة مطوّلة: القوة، والسحب فوق وتحت يغيّرها وإصبعك ما زال عليها
  const ray = new THREE.Raycaster(), P = new THREE.Vector2(), hit = e => { P.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(P, C); const h = ray.intersectObject(box, true)[0]; if (!h) return false; const f = ray.intersectObjects(S.children.filter(o => o !== box && o.isGroup && o.visible), true)[0]; return !f || f.distance > h.distance; };
  let act = null; const stop = e => { e.stopImmediatePropagation(); e.preventDefault(); };
  addEventListener('pointerdown', e => { if (!el.hidden && !el.contains(e.target)) { shut(); } if (e.target !== cv || act || e.button || busy() || !hit(e)) return; stop(e); touch?.(); act = { id: e.pointerId, x: e.clientX, y: e.clientY, t: setTimeout(() => { if (!act) return; act.long = true; act.p = s.p; act.y = act.yy ?? act.y; open(); navigator.vibrate?.(12); }, 430) }; }, true);
  addEventListener('pointermove', e => { if (!act || e.pointerId !== act.id) { if (e.target === cv && e.pointerType === 'mouse' && !e.buttons && !busy()) { const h = hit(e); if (h !== hov) { hov = h; cv.style.cursor = h ? 'pointer' : ''; } } return; } stop(e); act.yy = e.clientY; if (act.long) power(act.p + (act.y - e.clientY) / 2); else if (Math.hypot(e.clientX - act.x, e.clientY - act.y) > 14) { clearTimeout(act.t); const a = act; act = null; if (grab) grab(e, a); } }, true); let hov = false;
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (!act || e.pointerId !== act.id) return; stop(e); clearTimeout(act.t); if (!act.long && !act.dead && n === 'pointerup') { s.on = !s.on; if (s.on && !s.p) s.p = 55; keep(); wake?.(); } act = null; }, true);
  cv.addEventListener('contextmenu', e => { if (act) e.preventDefault(); });
  return { light: l, place() { place(); rev++; }, get rev() { return rev; }, get state() { return s; }, power, toggle() { s.on = !s.on; keep(); }, mute(v) { muted = v; set(); }, step(dt) { const w = want(); if (k === w) return; k = still ? w : w > k ? Math.min(1, k + dt * 7) : Math.max(0, k - dt * 9); set(); } };
}
