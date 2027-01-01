// الكتاب يجي لعندك: ضغطتين على الدفتر، فيرتفع من الطاولة ويطير ويوقف مقابل الكاميرا، والغرفة وراه تصير ضباب
// الكاميرا ما تتحرك أبداً. منطق الدفتر (فتح، تقليب، سحب) يبقى على الطاولة كما هو، واللي يتغير مكان الرسم بس
import * as THREE from 'three';
const ez = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2, soft = t => t * t * (3 - 2 * t), cl = t => Math.min(1, Math.max(0, t)), V = (x, y, z) => new THREE.Vector3(x, y, z);
const SHOW = 4.2, GO = 1.9, BACK = 1.35, FILL = 1.09, LIVE = .45;      // ثواني المجي والرجوع، والهامش حول الكتاب، ولين أي حد يبقى ظله على الطاولة حي

export function makeFace({ R, S, C, studio, still, begin = () => {}, end = () => {}, full = () => 2 }) {
  let sp = -1, bare = false, b = null, k = 0, g = 0, stale = true, size = '', beat = 0;
  // ---- الضباب: صورة الغرفة تتصغّر للربع وتنعم أفقي وعمودي مرتين ----
  const qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; qs.add(quad);
  const sh = (u, f) => new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;' + f });
  const small = sh({ t: { value: null }, p: { value: new THREE.Vector2() } }, 'uniform sampler2D t;uniform vec2 p;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++)for(int j=0;j<4;j++)c+=pow(texture2D(t,v+(vec2(float(i),float(j))-1.5)*p).rgb,vec3(2.2));gl_FragColor=vec4(c/16.,1.);}');
  const blur = sh({ t: { value: null }, d: { value: new THREE.Vector2() } }, 'uniform sampler2D t;uniform vec2 d;void main(){vec3 c=vec3(0.);float w=0.;for(int i=-12;i<=12;i++){float x=float(i)/12.*2.6,q=exp(-.5*x*x);c+=texture2D(t,v+d*x).rgb*q;w+=q;}gl_FragColor=vec4(c/w,1.);}');
  const back = sh({ a: { value: null }, b: { value: null }, m: { value: 0 }, z: { value: 1 } }, 'uniform sampler2D a,b;uniform float m,z;void main(){vec2 u=(v-.5)/z+.5;vec3 f=pow(max(texture2D(b,u).rgb,0.),vec3(1./2.2));float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;gl_FragColor=vec4(mix(texture2D(a,u).rgb,f,m)+n/255.*m,1.);}');
  let shot = null, A = null, B = null; const rt = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const pass = (m, to) => { quad.material = m; R.setRenderTarget(to); R.render(qs, qc); R.setRenderTarget(null); };
  function room(sigma) {      // sigma بالبكسل على الصورة الكاملة
    const w = shot.image.width, h = shot.image.height; small.uniforms.t.value = shot; small.uniforms.p.value.set(1 / w, 1 / h); pass(small, A);
    for (const q of [.78, .6, .16]) { const s = sigma / 4 * q; blur.uniforms.t.value = A.texture; blur.uniforms.d.value.set(s / A.width, 0); pass(blur, B); blur.uniforms.t.value = B.texture; blur.uniforms.d.value.set(0, s / A.height); pass(blur, A); } }
  function fit() { const q = R.getDrawingBufferSize(new THREE.Vector2()), id = q.x + 'x' + q.y; if (id === size) return; size = id; stale = true; shot?.dispose(); A?.dispose(); B?.dispose(); shot = new THREE.FramebufferTexture(q.x, q.y); shot.minFilter = shot.magFilter = THREE.LinearFilter; const w = Math.max(1, q.x >> 2), h = Math.max(1, q.y >> 2); A = rt(w, h); B = rt(w, h); }
  // ---- المكان: من الطاولة قوس لفوق ثم لقدام وجهك ----
  const UP = V(0, 0, 0), MIDX = -.03, M0 = new THREE.Matrix4(), M1 = new THREE.Matrix4(), one = V(1, 1, 1), BIG = V(1, 1, 1), FLIP = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2), Q = new THREE.Quaternion(), RO = new THREE.Quaternion(), Z = V(0, 0, 1);
  function pose() { const G = b.group, z = G.scale.x, o = soft(cl(b.open)), nf = b.flapped === false, mix = (x, y) => x + (y - x) * o, f = Math.tan(C.fov * Math.PI / 360);
    const c = V(mix(.102, nf ? -.0045 : .0465), .012, mix(-.007, 0)), w = mix(.178, nf ? .345 : .441), h = mix(.224, .206), w1 = w * z, h1 = h * z, d = Math.max(h1 / 2 / f, w1 / 2 / f / C.aspect) * FILL; BIG.copy(G.scale);
    M0.compose(G.position, G.quaternion, BIG); const p0 = c.clone().applyMatrix4(M0), p1 = V(0, 0, -d).applyQuaternion(C.quaternion).add(C.position), t = ez(k), u = 1 - t;
    const p = p0.clone().multiplyScalar(u * u).addScaledVector(p0.clone().lerp(p1, .3).add(V(0, .13, 0)), 2 * u * t).addScaledVector(p1, t * t);
    const r = soft(cl((k - .12) / .82)); Q.copy(C.quaternion).multiply(FLIP); Q.copy(G.quaternion.clone().slerp(Q, r)); const lean = Math.sin(Math.PI * r) * (1 - r * .4) * .16 * (p0.x > C.position.x ? 1 : -1); Q.premultiply(RO.setFromAxisAngle(Z.set(0, 0, 1).applyQuaternion(C.quaternion), lean));
    // استعراض: لفة كاملة يوري ظهره، ومعها ميلة لقدام وورا وتمايل، ويرجع مقابلك
    if (sp > 0) { const u = soft(sp), turn = (ax, an) => Q.premultiply(RO.setFromAxisAngle(ax.applyQuaternion(C.quaternion), an)); turn(V(0, 1, 0), u * Math.PI * 2); turn(V(1, 0, 0), Math.sin(u * Math.PI * 2) * .42); turn(V(0, 0, 1), Math.sin(u * Math.PI * 4) * .14); }
         // ميلة خفيفة بنص الطريق وتروح
    M1.compose(p.sub(c.multiplyScalar(z).applyQuaternion(Q)), Q, BIG); return UP.set((MIDX - p1.x) * t, (.3 - p1.y) * t, (.12 - p1.z) * t); }      // وين ما كانت الكاميرا، الكتاب ينضاء كأنه مرفوع فوق نص الطاولة
  const at = f => { const G = b.group, p = G.position.clone(), q = G.quaternion.clone(); M1.decompose(G.position, G.quaternion, V(0, 0, 0)); try { return f(G); } finally { G.position.copy(p); G.quaternion.copy(q); G.updateMatrixWorld(true); } };
  const lit = o => { let y = false; o.traverse(q => { if (q.isLight) y = true; }); return y; };
  function draw(shadows) { if (!b) return; fit(); const up = pose(), e = soft(cl(k / .85)), H = shot.image.height, was = stale, live = stale || k < LIVE && ++beat % 3 === 0;
    if (live) { if (shadows || k < LIVE) at(() => { R.setScissorTest(true); R.setScissor(0, 0, 1, 1); studio.render(true); R.setScissorTest(false); });      // ظل الكتاب وهو يرتفع
      const v = b.group.visible; b.group.visible = false; studio.render(false); b.group.visible = v; R.copyFramebufferToTexture(shot); stale = false; }
    room(Math.max(.01, e * H * .055)); back.uniforms.a.value = shot; back.uniforms.b.value = A.texture; back.uniforms.m.value = soft(cl(e * 6)); back.uniforms.z.value = 1 + .035 * ez(k); pass(back, null);
    if (bare) return;      // المحرر فاتح فوقه: الضباب بس
    // الكتاب لحاله فوق الضباب، بنفس أنوار الغرفة
    const off = [], bg = S.background, ac = R.autoClear; for (const o of S.children) if (o.visible && o !== b.group && !lit(o)) { o.visible = false; off.push(o); }
    const back2 = () => { for (const o of off) o.visible = true; };
    if (!live && (shadows || k < 1 || g < 1 || sp >= 0) || was && k >= LIVE) { back2(); at(G => { G.position.add(up); R.setScissorTest(true); R.setScissor(0, 0, 1, 1); R.autoClear = false; studio.render(true); R.autoClear = ac; R.setScissorTest(false); }); for (const o of off) o.visible = false; }
    S.background = null; R.autoClear = false; R.clearDepth(); at(G => { G.position.add(up); C.position.add(up); C.updateMatrixWorld(); studio.render(false); C.position.sub(up); C.updateMatrixWorld(); });
    R.autoClear = ac; S.background = bg; back2(); }
  // وقت الطيران: دقة الشاشة الفعلية. واقف قدامك: الدقة الكاملة
  const crisp = v => { const q = v ? full() : Math.min(full(), Math.max(1, devicePixelRatio)); if (Math.abs(R.getPixelRatio() - q) > .01) R.setPixelRatio(q); };
  const Mi = new THREE.Matrix4();
  return {
    warm() { fit(); R.copyFramebufferToTexture(shot); room(4); },      // تجهيز المظللات من بدري عشان أول مرة ما تقطّع
    get bare() { return bare; }, set bare(v) { bare = v; },
    // مكانه على الشاشة للمحرر: وسطه بالمتر من كعب الصفحات، وكم بكسل المتر
    seat() { const f = Math.tan(C.fov * Math.PI / 360), z = b.group.scale.x, nf = b.flapped === false, s = (w, h) => { const d = Math.max(h * z / 2 / f, w * z / 2 / f / C.aspect) * FILL; return innerHeight / (2 * f * d) * z; }; return [(nf ? -.0045 : .0465) + .0046, .0007, s(nf ? .345 : .441, .206) * .958, .1041, .0072, s(.178, .224) * .98]; },
    get on() { return !!b; }, get book() { return b; }, get moving() { return !!b && (k !== g || sp >= 0); }, get spinning() { return sp >= 0; }, get k() { return k; }, draw,
    take(q, show) { if (b) return false; b = q; sp = show && !still ? 0 : -1; k = 0; g = 1; stale = true; begin(q); if (!still) crisp(false); return true; }, back() { if (b) { sp = -1; g = 0; if (!still) crisp(false); } }, stop() { if (!b) return; crisp(true); const q = b; b = null; sp = -1; k = g = 0; bare = false; end(q); },
    step(dt) { if (!b) return; if (!b.group.visible) return this.stop(); const w = k; k = still ? g : cl(k + (g ? dt / GO : -dt / BACK)); if (k === 1 && w < 1) crisp(true); if (sp >= 0 && k > .55) { sp += dt / SHOW; if (sp >= 1) sp = -1; } if (!g && k === 0) this.stop(); },
    ray(r) { if (!b) return; pose(); r.applyMatrix4(Mi.copy(M0).multiply(M1.clone().invert())); } };      // لمسة على الكتاب قدامك = نفس اللمسة عليه وهو على الطاولة
}
