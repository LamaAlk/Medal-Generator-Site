// فيزياء الميداليات: كل حبة تتأرجح حول نقطة تعليقها، تتصادم مع جاراتها، وهزّة وحدة تنتقل للباقي. نفسها بالمحرر وبالغرفة
// الجسم: {A:[x,_,z], a زاوية, v سرعة, hold, max, disks:[[x,z,r]] وهو معلّق بدون ميل}
const cl = (x, a, b) => Math.min(b, Math.max(a, x));
export function disksOf(cn, x0, z0, w, h, n = 48) { // شكل الحبة كدوائر، من شفافية صورتها
  const s = n / Math.max(cn.width, cn.height), W = Math.max(4, Math.round(cn.width * s)), H = Math.max(4, Math.round(cn.height * s)), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(cn, 0, 0, W, H); const a = g.getImageData(0, 0, W, H).data, D = new Float32Array(W * H), at = (i, j) => i < 0 || j < 0 || i >= W || j >= H ? 0 : D[j * W + i], q = Math.SQRT2;
  for (let k = 0; k < D.length; k++) D[k] = a[k * 4 + 3] > 110 ? 1e4 : 0; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (at(i, j)) D[j * W + i] = Math.min(at(i, j), at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + q, at(i + 1, j - 1) + q); for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) if (at(i, j)) D[j * W + i] = Math.min(at(i, j), at(i + 1, j) + 1, at(i, j + 1) + 1, at(i + 1, j + 1) + q, at(i - 1, j + 1) + q);
  const L = []; for (let t = 0; t < 14; t++) { let b = -1, m = 1.6; for (let k = 0; k < D.length; k++) if (D[k] > m) { m = D[k]; b = k; } if (b < 0) break; const x = b % W, y = b / W | 0; L.push([x, y, m]); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (Math.hypot(i - x, j - y) < m * .8) D[j * W + i] = 0; } const k = w / W; return L.map(([x, y, r]) => [x0 + (x + .5) * k, z0 + (y + .5) * h / H, (r - .3) * k]); }
export function body(s) { let I = 0; for (const [x, z, r] of s.disks ?? []) I += r * r * ((x - s.A[0]) ** 2 + (z - s.A[2]) ** 2); s.I = Math.max(1e-10, I); return s; }
const spot = s => { const c = Math.cos(s.a + (s.b ?? 0)), n = Math.sin(s.a + (s.b ?? 0)); return s.disks.map(([x, z, r]) => { const dx = x - s.A[0], dz = z - s.A[2]; return [s.A[0] + dx * c + dz * n, s.A[2] - dx * n + dz * c, r]; }); };
const hot = s => s.hold !== null || s.on && !(s.still > .3);      // الهادية ما تصحّي غيرها
export function bump(all, dt) {
  const L = all.filter(s => s.disks?.length); for (const s of L) s.touch = false; if (L.length < 2) return 0; let hard = 0;
  // الهزّة تمشي على الحزام أو طرف الغلاف: القريبة تهتز أكثر
  for (const s of L) if (Math.abs(s.v) > .6) for (const t of L) if (t !== s && t.hold === null) { t.v += s.v * dt * .8 * Math.exp(-Math.abs(s.A[0] - t.A[0]) / .035); if (Math.abs(s.v) > 1.6) t.on = true; }
  const P = L.map(spot); for (let it = 0; it < 6; it++) { let any = false; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { let pen = .00025, B = null; for (const p of P[i]) for (const q of P[j]) { const d = p[2] + q[2] - Math.hypot(p[0] - q[0], p[1] - q[1]); if (d > pen) { pen = d; B = [p, q]; } } if (!B) continue;
      const s = L[i], t = L[j], [p, q] = B; let nx = q[0] - p[0], nz = q[1] - p[1], l = Math.hypot(nx, nz); if (l < 1e-6) { nx = t.A[0] >= s.A[0] ? 1 : -1; nz = 0; l = 1; } nx /= l; nz /= l; const x = p[0] + nx * p[2], z = p[1] + nz * p[2], ci0 = nx * (z - s.A[2]) - nz * (x - s.A[0]), cj0 = nx * (z - t.A[2]) - nz * (x - t.A[0]), side = t.A[0] - s.A[0], wi = s.hold !== null ? .04 / s.I : 1 / s.I, wj = t.hold !== null ? .04 / t.I : 1 / t.I, d0 = Math.abs(side) > .001 ? Math.sign(side) : 0, ci = d0 ? d0 * Math.max(.004, Math.abs(ci0)) : ci0, cj = d0 ? d0 * Math.max(.004, Math.abs(cj0)) : cj0, K = ci * ci * wi + cj * cj * wj;      // اللي على اليسار تندفع يسار واللي على اليمين يمين: ما تتشابك
      if (K < 1e-9) continue; any = true; s.touch = t.touch = true;
      const vn = cj * t.v - ci * s.v; if (vn < 0) { const e = vn < -.1 && !it ? .55 : 0, J = -(1 + e) * vn / K; s.v -= J * ci * wi; t.v += J * cj * wj; if (!it) hard = Math.max(hard, -vn); if (vn < -.05) { if (hot(t)) s.on = true; if (hot(s)) t.on = true; } }
      const k = (pen - .0002) * .55 / K; s.a = cl(s.a - k * ci * wi, -s.max, s.max); t.a = cl(t.a + k * cj * wj, -t.max, t.max); if (Math.abs(k * ci * wi) > 1.5e-3 && hot(t)) s.on = true; if (Math.abs(k * cj * wj) > 1.5e-3 && hot(s)) t.on = true; P[i] = spot(s); P[j] = spot(t); } if (!any) break; }
  // حبة ساندة على جارتها تطيح لما تبتعد عنها
  const live = L.some(s => s.on && !(s.still > .05) || s.hold !== null); for (const s of L) if (!s.on && live && Math.abs(s.a) > .004) s.on = true;
  return hard;
}
// تهدأ: واقفة مستقيمة، أو ساندة على جارتها وما عاد تتحرك
export const calm = (s, dt) => { if (!(Math.abs(s.a - (s.ref ?? 9)) < .018) || Math.abs(s.w ?? 0) > .2) { s.ref = s.a; s.still = 0; } else s.still += dt; if (s.touch) s.v *= Math.exp(-dt * 5); return s.touch && s.still > .55; };
export function settle(L) { if (L.length < 2) return; for (const s of L) s.on = true; for (let k = 0; k < 420; k++) { for (const s of L) { s.v += (-s.a * 120 - s.v * 9) / 120; s.a = cl(s.a + s.v / 120, -s.max, s.max); } bump(L, 0); } for (const s of L) { s.v = 0; s.on = false; s.still = 0; s.ref = s.a; } }
