// السبورة مجسّمة (WebGL2): فلين بسماكة على جدار، أوراق منحنية ومطوية، دبابيس وخيوط مجسمة، ولمبة فوقها.
// وجه السبورة على z=0 وإسقاطه يطابق إحداثيات الشاشة المسطّحة تمامًا، فاللمس والتحديد يشتغلون كما هم.
// العمق يطلع من العين المزاحة تحت المركز: كل شي بارز عن السبورة يبان جنبه وتتحرك زاويته مع المؤشر.
const VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec2 t;
uniform vec4 cam; uniform vec2 eye, half_; uniform float D; out vec3 P, N; out vec2 T;
void main(){ float w = D - p.z; vec2 q = (eye - cam.xy) * w + (p.xy - eye) * D; gl_Position = vec4(q * cam.z / half_, -p.z * 4. * w, w); P = p; N = n; T = t; }`;
const FS = `#version 300 es
precision highp float; in vec3 P, N; in vec2 T; uniform sampler2D tex; uniform vec4 tint; uniform vec3 lamp; uniform vec2 eye; uniform float D, half0; uniform int mode; out vec4 o;
void main(){
  vec3 L = vec3(clamp(P.x, lamp.x - half0, lamp.x + half0), lamp.y, lamp.z) - P; float d = length(L); L /= d;
  float fall = 1. / (1. + pow(d / .34, 2.)); vec3 n = normalize(N); if (mode != 2 && n.z < 0.) n = -n;
  vec4 c = texture(tex, T) * tint;
  if (mode == 1) { o = c; return; }
  if (mode == 4) { o = vec4(vec3(1., .86, .56) * texture(tex, T).a * tint.a, 0.); return; }
  if (mode == 3) { o = vec4(vec3(1., .93, .74) * tint.a, tint.a); return; }
  vec3 light = vec3(.80, .79, .79) + vec3(.48, .39, .24) * fall;
  if (mode == 2) {
    vec3 V = normalize(vec3(eye, D) - P); float dif = max(dot(n, normalize(L + vec3(-.25, .35, .7))), 0.), sp = pow(max(dot(reflect(-L, n), V), 0.), 24.), sp2 = pow(max(dot(n, normalize(vec3(-.4, .5, .8))), 0.), 40.);
    o = vec4(c.rgb * (.38 + .72 * dif) + vec3(1., .96, .86) * (sp * .5 + sp2 * .45), 1.) * c.a; return;
  }
  float bend = dot(n, L) - L.z;
  o = vec4(c.rgb * light * (1. + .42 * bend), c.a);
}`;

export function make3d() {
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { alpha: false, antialias: true, premultipliedAlpha: true }); if (!gl) return null;
  const sh = (k, src) => { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; };
  let pr, U, buf, white, soft, twist, inkT = null, inkKey = '', inkRef = null, texs = new Map(), lost = false, frame = 0;
  const inkCv = document.createElement('canvas');
  const init = () => {
    pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
    U = Object.fromEntries(['cam', 'eye', 'half_', 'D', 'tex', 'tint', 'lamp', 'half0', 'mode'].map(k => [k, gl.getUniformLocation(pr, k)]));
    buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    for (const [i, n, off] of [[0, 3, 0], [1, 3, 12], [2, 2, 24]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, off); }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const c = document.createElement('canvas'); c.width = c.height = 4; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 4, 4); white = upload(null, c);
    const s = document.createElement('canvas'); s.width = s.height = 64; const y = s.getContext('2d'), g = y.createRadialGradient(32, 32, 4, 32, 32, 31); g.addColorStop(0, '#000'); g.addColorStop(.55, '#0009'); g.addColorStop(1, '#0000'); y.fillStyle = g; y.fillRect(0, 0, 64, 64); soft = upload(null, s);
    const r = document.createElement('canvas'); r.width = r.height = 64; const z = r.getContext('2d'); z.fillStyle = '#fff'; z.fillRect(0, 0, 64, 64); z.strokeStyle = '#8f8f8f'; z.lineWidth = 9; for (let k = -64; k < 128; k += 21) { z.beginPath(); z.moveTo(k, 0); z.lineTo(k + 42, 64); z.stroke(); } twist = upload(null, r, gl.REPEAT);
  };
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; });
  cv.addEventListener('webglcontextrestored', () => { texs = new Map(); inkT = null; inkKey = ''; init(); lost = false; });
  function upload(t, src, wrap = gl.CLAMP_TO_EDGE) {
    t ??= gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); return t;
  }
  // نسيج لكل لوحة رسم؛ ينرفع من جديد بس لما يتغير رقم نسخته
  const texOf = (src, ver = 0, wrap) => { let e = texs.get(src); if (!e) texs.set(src, e = { v: null, t: null }); const v = ver + ':' + src.width + 'x' + src.height; if (e.v !== v) { e.t = upload(e.t, src, wrap); e.v = v; } e.f = frame; return e.t; };
  const mesh = (V, t, tint = [1, 1, 1, 1], mode = 0) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform4fv(U.tint, tint); gl.uniform1i(U.mode, mode); gl.bufferData(gl.ARRAY_BUFFER, V instanceof Float32Array ? V : new Float32Array(V), gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLES, 0, V.length / 8); };
  // شبكة من دالة (u,v) → [x,y,z]؛ العمودي يتحسب من الجيران
  const grid = (us, vs, f) => { const P = vs.map(v => us.map(u => f(u, v))), V = [], at = (i, j) => P[j][i], nor = (i, j) => { const a = at(Math.max(0, i - 1), j), b = at(Math.min(us.length - 1, i + 1), j), c = at(i, Math.max(0, j - 1)), d = at(i, Math.min(vs.length - 1, j + 1)), x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]; return [y[1] * x[2] - y[2] * x[1], y[2] * x[0] - y[0] * x[2], y[0] * x[1] - y[1] * x[0]]; };
    const N = vs.map((_, j) => us.map((__, i) => nor(i, j)));
    for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < us.length - 1; i++) for (const [a, b] of [[i, j], [i + 1, j], [i, j + 1], [i, j + 1], [i + 1, j], [i + 1, j + 1]]) V.push(...P[b][a], ...N[b][a], us[a], vs[b]);
    return V; };
  const steps = (n, extra) => { const L = Array.from({ length: n + 1 }, (_, k) => k / n); if (extra !== undefined) L.push(extra - .001, extra + .001); return L.sort((a, b) => a - b); };
  const rect = (x0, y0, x1, y1, z, uv = [0, 0, 1, 1]) => { const [a, b, c, d] = uv, q = [[x0, y1, a, b], [x1, y1, c, b], [x0, y0, a, d], [x0, y0, a, d], [x1, y1, c, b], [x1, y0, c, d]]; return q.flatMap(([x, y, u, v]) => [x, y, z, 0, 0, 1, u, v]); };
  // جسم دوراني حول محور z (رأس الدبوس)
  const PROF = [[0, 1.02], [.28, .99], [.55, .88], [.76, .68], [.86, .45], [.92, .3], [1.08, .24], [1.1, .12], [.95, .06], [.6, .04]];
  const pinMesh = (x, y, r) => { const V = [], S = 24; for (let k = 0; k < PROF.length - 1; k++) { const [r0, z0] = PROF[k], [r1, z1] = PROF[k + 1], nr = z0 - z1, nz = r1 - r0, l = Math.hypot(nr, nz) || 1; for (let s = 0; s < S; s++) { const a = s / S * 6.2832, b = (s + 1) / S * 6.2832, v = (rr, zz, t) => [x + Math.cos(t) * rr * r, y + Math.sin(t) * rr * r, zz * r + .0008, Math.cos(t) * nr / l, Math.sin(t) * nr / l, nz / l, .5, .5]; V.push(...v(r0, z0, a), ...v(r1, z1, a), ...v(r0, z0, b), ...v(r0, z0, b), ...v(r1, z1, a), ...v(r1, z1, b)); } } return V; };
  // أنبوب على مسار: خيوط السبورة وأذرع اللمبة وغطاها
  const tube = (path, r, S = 8, arc = [0, 6.2832], uvLen = 0) => { const V = [], ring = path.map((p, k) => { const a = path[Math.max(0, k - 1)], b = path[Math.min(path.length - 1, k + 1)], t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), up = Math.abs(t[2]) > .9 ? [0, 1, 0] : [0, 0, 1], s = norm(cross(up, t)), u = cross(t, s); return Array.from({ length: S + 1 }, (_, i) => { const g = arc[0] + (arc[1] - arc[0]) * i / S, n = [u[0] * Math.cos(g) + s[0] * Math.sin(g), u[1] * Math.cos(g) + s[1] * Math.sin(g), u[2] * Math.cos(g) + s[2] * Math.sin(g)]; return [p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r, ...n, k * uvLen, i / S]; }); }); for (let k = 0; k < ring.length - 1; k++) for (let i = 0; i < S; i++) V.push(...ring[k][i], ...ring[k + 1][i], ...ring[k][i + 1], ...ring[k][i + 1], ...ring[k + 1][i], ...ring[k + 1][i + 1]); return V; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
  const solid = fn => { gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); fn(); gl.disable(gl.DEPTH_TEST); };
  const rgb = (c, a = 1) => [1, 3, 5].map(n => parseInt(c.slice(n, n + 2), 16) / 255 * a).concat(a);

  // انحناء الورقة وطيّتها: (u من اليسار، v من فوق) → ارتفاع وإزاحة
  const shape = (i, w, h) => { const curl = i.t === 'note' ? .0065 : i.t === 'paper' || i.t === 'photo' ? .0045 : i.t === 'cut' ? .0016 : 0, side = i.seed % 2 ? 1 : -1, f = i.t === 'note' ? i.fold : null;
    const lift = (u, v) => curl * (Math.pow(v, 2.4) * (.55 + .9 * Math.pow(side > 0 ? u : 1 - u, 2))) + curl * .12 * Math.sin(u * 3.14);
    if (!f) return { us: steps(14), vs: steps(16), at: (u, v) => [(u - .5) * w, (.5 - v) * h, lift(u, v)] };
    const hz = f.s === 'r' || f.s === 'l', far = f.s === 'r' || f.s === 'b', L = f.s === 'b' ? .46 : .28, o = far ? 1 - L : L, th = f.a * 1.7 * Math.PI / 180, S = hz ? w : h;
    return { us: steps(14, hz ? o : undefined), vs: steps(16, hz ? undefined : o), at: (u, v) => { let a = hz ? u : v; const d = far ? a - o : o - a; let z = lift(u, v) * .4; if (d > 0) { z += d * S * Math.sin(th); a = o + (far ? 1 : -1) * d * Math.cos(th); } return [((hz ? a : u) - .5) * w, (.5 - (hz ? v : a)) * h, z]; } }; };

  function draw(S) {
    if (lost) return false;
    frame++; const { VW, VH, DPR, view, R, items, ropes, size, cork, pins } = S, W = Math.round(VW * DPR), H = Math.round(VH * DPR);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const eye = [view.x + S.look[0] * .3, view.y - .42 - S.look[1] * .2], lamp = [R.x + R.w / 2, R.y + R.h + .02, .075], half0 = .15;
    gl.viewport(0, 0, W, H); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(.8, .77, .72, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform4f(U.cam, view.x, view.y, view.s, 0); gl.uniform2f(U.half_, VW / 2, VH / 2); gl.uniform2fv(U.eye, eye); gl.uniform1f(U.D, .9); gl.uniform3fv(U.lamp, lamp); gl.uniform1f(U.half0, half0);
    // الجدار
    const Z = -.014, hw = VW / view.s, hh = VH / view.s;
    mesh(grid(steps(24), steps(24), (u, v) => [view.x + (u - .5) * hw * 1.3, view.y + (.5 - v) * hh * 1.3, Z]), white, rgb('#d9d3c9'));
    // ظل السبورة على الجدار وأطرافها وسماكتها
    const x0 = R.x, x1 = R.x + R.w, y0 = R.y, y1 = R.y + R.h;
    for (const [g, a, dy] of [[.03, .2, .018], [.012, .28, .008]]) mesh(rect(x0 - g, y0 - g - dy, x1 + g, y1 + g - dy, Z), soft, [1, 1, 1, a], 1);
    mesh(rect(x0 + .004, y0 - .008, x1 - .004, y1 - .012, Z), white, [0, 0, 0, .22], 1);
    if (cork) { const t = texOf(cork, 0, gl.MIRRORED_REPEAT), uv = (x, y) => [(x - .15) / .704, (.6361 - y) / .5057];
      for (const [a, b, n] of [[[x0, y0], [x1, y0], [0, -1, 0]], [[x0, y1], [x1, y1], [0, 1, 0]], [[x0, y0], [x0, y1], [-1, 0, 0]], [[x1, y0], [x1, y1], [1, 0, 0]]]) {
        if (!((eye[0] - a[0]) * n[0] + (eye[1] - a[1]) * n[1] > 0)) continue; const p = (q, z, d) => [q[0], q[1], z, ...n, ...uv(q[0], q[1] + d)];
        gl.bindTexture(gl.TEXTURE_2D, t); mesh([...p(a, 0, 0), ...p(b, 0, 0), ...p(a, Z, .02), ...p(a, Z, .02), ...p(b, 0, 0), ...p(b, Z, .02)], t, [.68, .62, .55, 1], 1); }
      mesh(grid(steps(30), steps(20), (u, v) => [x0 + u * R.w, y1 - v * R.h, 0]).map((q, k) => k % 8 === 6 ? uv(x0 + q * R.w, 0)[0] : k % 8 === 7 ? (.6361 - y1 + q * R.h) / .5057 : q), t);
    }
    // رسم القلم الحر على السبورة
    if (S.ink.length) { const k = [S.ink.length, S.ink.at(-1).p.length].join(); if (S.ink !== inkRef || k !== inkKey || !inkT) { inkRef = S.ink; inkKey = k; const c = inkCv; c.width = 2048; c.height = Math.round(2048 * R.h / R.w); S.strokes(c.getContext('2d'), S.ink, c.width, c.height); inkT = upload(inkT, c); } mesh(rect(x0, y0, x1, y1, .0001), inkT); }
    const at = (i, x, y) => { const q = i.cur, c = Math.cos(q.r), s = Math.sin(q.r); return [q.x + (x * c - y * s) * q.k, q.y + (x * s + y * c) * q.k]; };
    const pinAt = (x, y, r, col) => { for (const [g, a] of [[1.7, .34], [1.15, .4]]) mesh(rect(x + r * .5 - r * g, y - r * 1.1 - r * g, x + r * .5 + r * g, y - r * 1.1 + r * g, .0007), soft, [1, 1, 1, a], 1); solid(() => mesh(pinMesh(x, y, r), white, rgb(col && col !== pins[0] ? col : '#cf9a3c'), 2)); };
    const wire = q => { const [w, h] = size(q); mesh(grid([0, 1], [0, 1], (u, v) => [...at(q, (u - .5) * w, (.5 - v) * h), .0004]), texOf(q.back)); };
    for (const i of items) {
      if (i === S.editing) continue; if (i.t === 'pin') { pinAt(i.cur.x, i.cur.y, .0052 * i.cur.k, i.pc); continue; }
      for (const b of S.back.get(i) ?? []) wire(b);
      if (!i.cv || i.cv.width < 2) continue;
      const [w, h] = size(i), q = i.cur, z = (q.z ?? 0) * .022, G = shape(i, w, h);
      const k = S.shade(i);
      if (i.sh && k) { const m = .17 * w, off = (i.t === 'cut' && !['slip', 'frame'].includes(i.o.kind) ? .0012 : .002) + z * .7;
        // ظل منحني: يبتعد عن الورقة كل ما ارتفع طرفها
        mesh(grid(steps(6), steps(8), (u, v) => { const x = -(w / 2 + m) + u * (w + 2 * m), y = h / 2 + m - v * (h + 2 * m), p = G.at(Math.min(1, Math.max(0, x / w + .5)), Math.min(1, Math.max(0, .5 - y / h))), l = p[2] * .9 + off, [X, Y] = at(i, x, y); return [X + l * .45, Y - l, .0002]; }), texOf(i.sh), [1, 1, 1, (.66 - (q.z ?? 0) * .2) * k], 1); }
      const mode = S.blend(i); if (mode === 'multiply') gl.blendFunc(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA); else if (mode === 'screen') gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      solid(() => mesh(grid(G.us, G.vs, (u, v) => { const p = G.at(u, v), [X, Y] = at(i, p[0], p[1]); return [X, Y, p[2] + z + .0005]; }), texOf(i.cv, i.ver)));
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (i.pin) { const [X, Y] = at(i, 0, h / 2 - .0085); pinAt(X, Y, .0052, i.pc); }
    }
    // الخيوط: حبل مفتول يقوس بعيد عن السبورة، وظله تحته
    const tied = new Set();
    for (const r of ropes) { const P = r.p; if (!P) continue; tied.add(r.a); tied.add(r.b); const n = P.length, path = [];
      for (let k = 0; k < n - 1; k++) { const a = P[Math.max(0, k - 1)], b = P[k], c = P[k + 1], d = P[Math.min(n - 1, k + 2)]; for (let s = 0; s < 3; s++) { const t = s / 3, cr = m => .5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t * t * t), f = (k + t) / (n - 1); path.push([cr('x'), cr('y'), .0045 + Math.sin(f * Math.PI) * .007]); } }
      path.push([P[n - 1].x, P[n - 1].y, .0045]);
      for (const [g, al, off] of [[2.2, .1, .006], [1.1, .18, .0045]]) mesh(tube(path.map(([x, y, z]) => [x + off * .5 + z * .2, y - off - z * .5, .0003]), .0006 * g, 2, [-1.5708, 1.5708]), white, [0, 0, 0, al], 1);
      const col = r.c === S.rope0 ? '#c79a66' : r.c; solid(() => mesh(tube(path, .00072, 8, [0, 6.2832], 1), twist, rgb(col), 0)); }
    for (const i of items) if (i !== S.editing && (i.pin || i.t === 'pin') && tied.has(i.id)) { const [x, y] = i.t === 'pin' ? [i.cur.x, i.cur.y] : at(i, 0, size(i)[1] / 2 - .0085); solid(() => mesh(pinMesh(x, y, .0046), white, rgb(i.pc && i.pc !== pins[0] ? i.pc : '#cf9a3c'), 2)); }
    lampDraw(R, lamp, half0);
    if (texs.size > 160) for (const [k, e] of texs) if (e.f !== frame) { gl.deleteTexture(e.t); texs.delete(k); }
    return true;
  }
  // لمبة اللوحات: قاعدة على الجدار، ذراعين نحاس، وغطا أسطواني مفتوح من تحت
  function lampDraw(R, [cx, ly, lz], half0) {
    const top = R.y + R.h, brass = rgb('#b98b3e'), bar = .17, path = x => [[x, top + .014, -.014], [x, top + .032, .018], [x, top + .036, .05], [x, ly + .012, lz]];
    for (const x of [cx - .07, cx + .07]) mesh(rect(x - .022, top - .05, x + .03, top + .01, .0002), soft, [1, 1, 1, .2], 1);
    solid(() => {
      for (const x of [cx - .07, cx + .07]) { mesh(tube(path(x), .0028, 10), white, brass, 2); mesh(pinMesh(x, top + .011, .0065), white, brass, 2); }
      const along = n => Array.from({ length: n + 1 }, (_, k) => [cx - bar + 2 * bar * k / n, ly + .012, lz]);
      mesh(tube(along(2), .0125, 24, [-1.95, 1.95]), white, brass, 2);       // الغطا من فوق
      mesh(tube(along(2), .0118, 24, [1.95, 4.333]), white, [1, .86, .6, 1], 1); // باطنه المضيء
      mesh(tube(along(2).map(p => [p[0], p[1] - .003, p[2]]), .0038, 12), white, [1, 1, 1, 1], 3); // اللمبة
      for (const x of [cx - bar, cx + bar]) mesh(tube([[x - .004, ly + .012, lz], [x + .004, ly + .012, lz]], .0133, 24), white, brass, 2);
    });
    for (const [w, h, a] of [[.24, .034, .34], [.19, .012, .55]]) mesh(rect(cx - w, ly - h - .006, cx + w, ly + h - .006, lz - .012), soft, [1, 1, 1, a], 4);   // هالة النور
  }
  init();
  return { canvas: cv, draw };
}
