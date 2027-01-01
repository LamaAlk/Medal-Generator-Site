// حافة الغلاف مثل صناعة الجلد المكبوس: لفّة مدوّرة عند الطرف، بعدها خط مكبوس فيه خياطة، ثم البطن المنتفخ.
// الشبكة الأصلية خشنة (الأعمدة متباعدة ٢ سم)، فنبني فوقها شبكة أنعم عند الأطراف فقط وتتحرك معها في كل أوضاع الفتح.
const DEPTH = [[0, -.0009], [.0009, 0], [.0019, .00035], [.0032, 0], [.0048, -.00115], [.0064, -.00065], [.0085, .0001], [.012, .00045]];      // [البعد عن الطرف، الارتفاع] بالمتر
const KNOTS = [0, .0009, .0019, .0032, .0048, .0064, .0085, .012, .016, .02, .024];
const STITCH = { at: .0048, len: .0028, gap: .0016, w: .00075, rise: .0007, corner: .011 };
const smooth = t => t * t * (3 - 2 * t);
const depth = d => { let k = 1; while (k < DEPTH.length - 1 && d > DEPTH[k][0]) k++; const [a, x] = DEPTH[k - 1], [b, y] = DEPTH[k]; return x + (y - x) * smooth(Math.min(1, Math.max(0, (d - a) / (b - a)))); };

export function makeEdge(M, rest, uv, flip) {
  const { a, b } = M, mj = b >> 1, X = (i, j, c) => rest[(i * b + j) * 3 + c];
  const S = [0]; for (let i = 1; i < a; i++) S.push(S[i - 1] + Math.hypot(X(i, mj, 0) - X(i - 1, mj, 0), X(i, mj, 1) - X(i - 1, mj, 1)));
  const L = S[a - 1], mi = a >> 1, Z = [...Array(b)].map((_, j) => X(mi, j, 2)), up = Z[b - 1] > Z[0], W = Math.max(Math.abs(Z[0]), Math.abs(Z[b - 1]));
  const find = (list, x, rising) => { let k = 0; while (k < list.length - 2 && (rising ? list[k + 1] < x : list[k + 1] > x)) k++; return [k, Math.min(1, Math.max(0, (x - list[k]) / (list[k + 1] - list[k] || 1)))]; };
  // محيط الغلاف مفروداً: (طول، عرض)
  const line = []; for (let i = 0; i < a; i++) line.push([S[i], X(i, b - 1, 2)]); for (let j = b - 2; j > 0; j--) line.push([L, X(a - 1, j, 2)]); for (let i = a - 1; i >= 0; i--) line.push([S[i], X(i, 0, 2)]); for (let j = 1; j < b - 1; j++) line.push([0, X(0, j, 2)]);
  const toEdge = (s, z) => { let best = 9; for (let k = 0; k < line.length; k++) { const p = line[k], q = line[(k + 1) % line.length], dx = q[0] - p[0], dz = q[1] - p[1], t = Math.min(1, Math.max(0, ((s - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz || 1))); best = Math.min(best, Math.hypot(s - p[0] - dx * t, z - p[1] - dz * t)); } return best; };
  const uniq = L => L.sort((p, q) => p - q).filter((v, i, A) => !i || v - A[i - 1] > .00035);
  const rows = uniq([...S, ...KNOTS.flatMap(d => [d, L - d])]).map(s => find(S, s, true));
  const cols = uniq([...Z, ...KNOTS.flatMap(d => [W - d, d - W])]); if (!up) cols.reverse();
  const colAt = cols.map(z => find(Z, z, up));

  const V = [], tex = [], idx = [];
  const bil = (A, n, c, i, u, j, v) => (A[(i * b + j) * n + c] * (1 - v) + A[(i * b + j + 1) * n + c] * v) * (1 - u) + (A[((i + 1) * b + j) * n + c] * (1 - v) + A[((i + 1) * b + j + 1) * n + c] * v) * u;
  const vert = (i, u, j, v, h) => { V.push([i, u, j, v, h]); tex.push(bil(uv, 2, 0, i, u, j, v), bil(uv, 2, 1, i, u, j, v)); return V.length - 1; };
  const tri = (p, q, r) => flip ? idx.push(p, r, q) : idx.push(p, q, r);
  const nr = rows.length, nc = colAt.length;
  // الزاوية تنكبس مسطّحة: ما فيها انتفاخ
  const relief = (s, z) => { const d = toEdge(s, z), h = depth(d), c = Math.hypot(Math.min(s, L - s), W - Math.abs(z)); return d < .0064 || c > .024 ? h : Math.min(h, -.0007) + (h - Math.min(h, -.0007)) * smooth(Math.max(0, (c - .016) / .008)); };
  const flat = rest.map((x, k) => k % 3 ? x : S[k / 3 / b | 0]);
  for (const [i, u] of rows) for (const [j, v] of colAt) vert(i, u, j, v, relief(bil(flat, 3, 0, i, u, j, v), bil(rest, 3, 2, i, u, j, v)));
  for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nc - 1; j++) { const p = i * nc + j; tri(p, p + nc, p + nc + 1); tri(p, p + nc + 1, p + 1); }
  const ring = []; for (let i = 0; i < nr; i++) ring.push(i * nc); for (let j = 1; j < nc; j++) ring.push((nr - 1) * nc + j); for (let i = nr - 2; i >= 0; i--) ring.push(i * nc + nc - 1); for (let j = nc - 2; j > 0; j--) ring.push(j);

  // ---------- الخياطة: غرز صغيرة بارزة داخل الخط المكبوس ----------
  const D = STITCH.at, R = STITCH.corner - D, path = [], arc = (cs, cz, from) => { for (let k = 0; k <= 8; k++) { const t = from - k / 8 * Math.PI / 2; path.push([cs + R * Math.cos(t), cz + R * Math.sin(t)]); } };
  const zt = W - D, sl = D, sr = L - D; arc(sl + R, zt - R, Math.PI); arc(sr - R, zt - R, Math.PI / 2); arc(sr - R, -zt + R, 0); arc(sl + R, -zt + R, -Math.PI / 2); path.push(path[0]);
  const len = [0]; for (let k = 1; k < path.length; k++) len.push(len[k - 1] + Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]));
  const total = len.at(-1), at = d => { const [k, t] = find(len, d, true), p = path[k], q = path[k + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return { s: p[0] + (q[0] - p[0]) * t, z: p[1] + (q[1] - p[1]) * t, ns: -(q[1] - p[1]) / l, nz: (q[0] - p[0]) / l }; };
  const place = (s, z, h) => { const [i, u] = find(S, s, true), zr = [...Array(b)].map((_, j) => X(i, j, 2) * (1 - u) + X(i + 1, j, 2) * u), [j, v] = find(zr, z, up); return vert(i, u, j, v, h); };
  const n = Math.floor(total / (STITCH.len + STITCH.gap)), step = total / n, base = depth(D);
  for (let k = 0; k < n; k++) {
    const rings = [0, .18, .5, .82, 1].map(t => { const p = at((k * step + t * STITCH.len) % total), fat = t === 0 || t === 1 ? .25 : 1; return [-1, -.55, 0, .55, 1].map(e => place(p.s + p.ns * e * STITCH.w * fat, p.z + p.nz * e * STITCH.w * fat, base + (e === 0 ? 1 : Math.abs(e) < 1 ? .75 : 0) * STITCH.rise * fat)); });
    for (let r = 0; r < 4; r++) for (let e = 0; e < 4; e++) { const p = rings[r][e], q = rings[r + 1][e], s = rings[r + 1][e + 1], t = rings[r][e + 1]; idx.push(p, q, s, p, s, t); }
  }

  // اتجاه مثلثات الغرز لبرّا
  const first = (nr - 1) * (nc - 1) * 6, count = V.length;
  const at3 = (A, k, c) => bil(A, 3, c, V[k][0], V[k][1], V[k][2], V[k][3]), pt = (k, c) => at3(rest, k, c);
  return { count, first, uv: new Float32Array(tex), idx, ring,
    // الموضع: سطح الشبكة الأصلية + الارتفاع على اتجاهها
    place(P, N, out, inner, thick) {
      for (let k = 0; k < count; k++) { const [i, u, j, v, h] = V[k]; let x = 0, y = 0, z = 0; const nx = bil(N, 3, 0, i, u, j, v), ny = bil(N, 3, 1, i, u, j, v), nz = bil(N, 3, 2, i, u, j, v), l = Math.hypot(nx, ny, nz) || 1;
        x = bil(P, 3, 0, i, u, j, v); y = bil(P, 3, 1, i, u, j, v); z = bil(P, 3, 2, i, u, j, v); out[k * 3] = x + nx / l * h; out[k * 3 + 1] = y + ny / l * h; out[k * 3 + 2] = z + nz / l * h; }
      ring.forEach((k, r) => { const [i, u, j, v] = V[k]; for (let c = 0; c < 3; c++) { inner[r * 6 + c] = out[k * 3 + c]; inner[r * 6 + 3 + c] = bil(P, 3, c, i, u, j, v) - bil(N, 3, c, i, u, j, v) * thick; } });
    },
    orient(pos, normals) { const A = (k, c) => pos[k * 3 + c]; for (let t = first; t < idx.length; t += 3) { const p = idx[t], q = idx[t + 1], r = idx[t + 2], ux = A(q, 0) - A(p, 0), uy = A(q, 1) - A(p, 1), uz = A(q, 2) - A(p, 2), vx = A(r, 0) - A(p, 0), vy = A(r, 1) - A(p, 1), vz = A(r, 2) - A(p, 2), nx = bil(normals, 3, 0, V[p][0], V[p][1], V[p][2], V[p][3]), ny = bil(normals, 3, 1, V[p][0], V[p][1], V[p][2], V[p][3]), nz = bil(normals, 3, 2, V[p][0], V[p][1], V[p][2], V[p][3]); if ((uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz < 0) { idx[t + 1] = r; idx[t + 2] = q; } } },
  };
}
