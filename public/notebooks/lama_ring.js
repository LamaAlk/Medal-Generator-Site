// سستة الدفتر في الغرفة: نصف حلقة لكل ثقب، تركب على كتلتي الورق وتتحرك معها وهو يفتح، وتختفي جوّا الجلد وهو مقفول
import * as THREE from 'three';
import { ringOf, ringYs, holeX, PAGE_H } from '../mastoor-full-view/ring.js?v=1';
const N = 22, S = 12, X0 = -.0046, Z0 = .0007;
let mats = null;
export function setRing(b, cfg, mk) {
  const r = ringOf(cfg), key = r ? JSON.stringify(r) : ''; if ((b.ringK ?? '') === key) return false; b.ringK = key;
  if (b.ringG) { b.ringG.removeFromParent(); b.ringG.traverse(o => o.geometry?.dispose()); b.ringG = null; } b.rings = null; if (!r) return true;
  mats ??= { steel: mk({ color: '#d6d2cb', metalness: 1, roughness: .22 }), base: mk({ color: '#7d7268', metalness: .9, roughness: .42 }) };
  const G = b.ringG = new THREE.Group(), ys = ringYs(r).ys, X = holeX(r) / 1000, w = r.wire / 2000, L = PAGE_H / 1000 - .003, add = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; G.add(o); return o; };
  const bw = Math.min(.0046, X - .0032), rw = Math.min(.0025, bw * .62), rail = new THREE.Group(); G.add(rail);
  const plate = add(new THREE.CapsuleGeometry(bw, L - 2 * bw, 4, 18), mats.base); plate.rotation.x = Math.PI / 2; plate.scale.z = .3; const rod = add(new THREE.CapsuleGeometry(rw, L - .002 - 2 * rw, 6, 20), mats.steel); rod.rotation.x = Math.PI / 2; rail.add(plate, rod);
  const g = new THREE.BufferGeometry(), P = new Float32Array((N + 1) * (S + 1) * 3), Q = new Float32Array(P.length), I = []; for (let i = 0; i < N; i++) for (let j = 0; j < S; j++) { const a = i * (S + 1) + j, c = a + S + 1; I.push(a, a + 1, c, a + 1, c + 1, c); } g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); g.setIndex(I);
  const M = new THREE.InstancedMesh(g, mats.steel, ys.length), m4 = new THREE.Matrix4(); ys.forEach((y, i) => M.setMatrixAt(i, m4.makeTranslation(0, 0, Z0 + y / 1000))); M.castShadow = M.receiveShadow = true; M.frustumCulled = false; M.raycast = () => {}; G.add(M); b.group.add(G); G.traverse(o => { o.userData.book = b; });
  // موضع الثقب من توزيع صورة الصفحة نفسه (evenUV): بُعد أفقي والدفتر مفتوح، فيطابق الثقب المرسوم أياً كانت كومة الورق
  const { nx, ny } = b.M.pages, K = b.kg.at(-1), U = [[0, 1], [1, 0]].map(([h, f]) => { const x = i => K[(((h * 2 + f) * nx + i) * ny + 1) * 3], s = Array.from({ length: nx }, (_, i) => Math.abs(x(i) - x(0))); return s.map(v => v / s[nx - 1] * .1443); });
  const on = (h, f) => { const q = b.line(h, f, ny >> 1), s = U[h], at = d => { let i = 1; while (i < nx - 1 && s[i] < d) i++; const k = (d - s[i - 1]) / (s[i] - s[i - 1] || 1); return [q[i - 1][0] + (q[i][0] - q[i - 1][0]) * k, q[i - 1][1] + (q[i][1] - q[i - 1][1]) * k]; }, p = at(X), u = at(X - .002), v = at(X + .002), l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return { x: p[0], y: p[1], tx: (v[0] - u[0]) / l, ty: (v[1] - u[1]) / l }; };
  // الحلقة تطلع عمودية من ثقب وتنزل عمودية في الثاني، مهما كانت كومة الورق مايلة
  b.rings = () => { const A = on(0, 1), B = on(1, 0), root = [b.line(0, 1, 1)[0], b.line(1, 0, 1)[0]], dx = B.x - A.x, dy = B.y - A.y, D = Math.hypot(dx, dy); G.visible = b.t > .5 && D > X * .7; if (!G.visible) return;
    const s = dx < 0 ? 1 : -1, ax = A.ty * -s, ay = A.tx * s, bx = B.ty * s, by = B.tx * -s, up = ay + by < 0 ? -1 : 1, L = Math.max(D * .667, X * .95), e = w * 1.5, vx = dy / D * s, vy = -dx / D * s, cy = (A.y + B.y) / 2;
    const P0 = [A.x - ax * up * e, A.y - ay * up * e], P3 = [B.x - bx * up * e, B.y - by * up * e], P1 = [A.x + ax * up * L, A.y + ay * up * L], P2 = [B.x + bx * up * L, B.y + by * up * L]; let k = 0;
    for (let i = 0; i <= N; i++) { const t = i / N, m = 1 - t, B0 = m * m * m, B1 = 3 * m * m * t, B2 = 3 * m * t * t, B3 = t * t * t, px = B0 * P0[0] + B1 * P1[0] + B2 * P2[0] + B3 * P3[0], py = B0 * P0[1] + B1 * P1[1] + B2 * P2[1] + B3 * P3[1], q = j => m * m * (P1[j] - P0[j]) + 2 * m * t * (P2[j] - P1[j]) + t * t * (P3[j] - P2[j]), tx = q(0), ty = q(1), l = Math.hypot(tx, ty) || 1, nx = ty / l * s, ny = -tx / l * s;
      for (let j = 0; j <= S; j++) { const q = j / S * Math.PI * 2, c = Math.cos(q), f = Math.sin(q); Q[k] = nx * c; Q[k + 1] = ny * c; Q[k + 2] = f; P[k] = px + nx * c * w; P[k + 1] = py + ny * c * w; P[k + 2] = f * w; k += 3; } }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; const gx = (root[0][0] + root[1][0]) / 2, gy = Math.max(root[0][1], root[1][1], cy - .0045); rail.position.set(gx, gy, Z0); rail.rotation.z = Math.atan2(vy, vx) - Math.PI / 2; plate.position.y = .0002; rod.position.y = .0012; };
  b.rings(); return true;
}
