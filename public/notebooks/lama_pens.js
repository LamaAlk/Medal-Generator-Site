// علامة الكتاب «القلمين»: مجسم لمى نفسه. قلم على الغلاف وقلم بين الصفحات، وبينهم سلسلة تلفّ على راس الدفتر
import * as THREE from 'three';
import { loadGLB } from './lama_glb.js?v=2';
// بالمتر: طول القلم من طرفه لنص حلقته، والمسافة بين حلقات السلسلة
export const PEN = .1315, STEP = .0028;
const lay = new THREE.Matrix4().makeRotationX(-Math.PI / 2);      // نايم: وجهه فوق وراسه جهة راس الدفتر
let ready = null;
export const pens = (react = m => m, env = null) => ready ??= (async () => {
  const src = await loadGLB('charms/pens.glb?v=2', { split: true }), body = [], link = []; let gold = null;
  for (const o of src.children) { const n = o.userData.node, g = o.geometry; if (env) { o.material.envMap = env; o.material.envMapIntensity = o.material.metalness > .5 ? .8 : .5; } react(o.material);
    if (/chain/i.test(n)) { gold = o.material; const P = g.attributes.position.array, N = g.attributes.normal.array, I = [...g.index.array]; for (const k of [0, 1]) { const a = k * 84, y = 134.2 + k * 2.8, q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(P.slice(a * 3, a * 3 + 252), 3)); q.setAttribute('normal', new THREE.BufferAttribute(N.slice(a * 3, a * 3 + 252), 3)); q.setIndex(I.filter(v => v >= a && v < a + 84).map(v => v - a)); q.translate(0, -y / 1000, -.0135); link.push(q); } continue; }
    if (/^Inside/i.test(n)) continue; let q = g; if (/eyes/i.test(n)) { q = g.clone(); const P = q.attributes.position; q.setIndex([...q.index.array].filter((_, i, L) => { const t = i - i % 3; return P.getZ(L[t]) > 0; })); }
    q = q.clone().translate(0, -PEN, -.005).applyMatrix4(lay); body.push([q, o.material]); }
  return { body, link, gold }; })();
// القلم: الصفر عند حلقته، وجسمه ينزل على +z
export const pen = K => { const G = new THREE.Group(); for (const [g, m] of K.body) { const o = new THREE.Mesh(g.clone(), m); o.name = 'body'; o.castShadow = o.receiveShadow = true; G.add(o); } return G; };
// سلسلة على أي مسار نقاط: حلقة نايمة وحلقة واقفة بالتبادل
export function chain(K, P) { const V = P.map(p => new THREE.Vector3(...p)), L = [0]; for (let i = 1; i < V.length; i++) L.push(L[i - 1] + V[i].distanceTo(V[i - 1])); const len = L.at(-1), n = Math.max(1, Math.round(len / STEP)), pos = [], nor = [], idx = [], M = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), t = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), v = new THREE.Vector3(); let k = 1;
  for (let i = 0; i < n; i++) { const s = (i + .5) / n * len; while (k < V.length - 1 && L[k] < s) k++; const f = (s - L[k - 1]) / (L[k] - L[k - 1] || 1), p = V[k - 1].clone().lerp(V[k], f); t.subVectors(V[k], V[k - 1]).normalize(); x.crossVectors(t, up); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize(); y.crossVectors(x, t).normalize(); M.makeBasis(x, t, y).setPosition(p); const g = K.link[i & 1], a = g.attributes.position, b = g.attributes.normal, at = pos.length / 3; for (let q = 0; q < a.count; q++) { v.fromBufferAttribute(a, q).applyMatrix4(M).toArray(pos, pos.length); v.fromBufferAttribute(b, q).transformDirection(M).toArray(nor, nor.length); } for (const q of g.index.array) idx.push(q + at); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); const o = new THREE.Mesh(g, K.gold); o.name = 'chain'; o.castShadow = o.receiveShadow = true; return o; }
