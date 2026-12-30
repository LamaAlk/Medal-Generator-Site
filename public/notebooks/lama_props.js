// إضاءات الغرفة: خمسة عشر استديو من إضافة بلندر Pro Lighting Studio 1.2.2 (رخصة GPL-3.0-or-later)
// أماكن الأنوار وقوتها وألوانها وأحجامها من الإضافة نفسها، وتتقاس على الطاولة بقاعدتها: عرض الطاولة × 0.65
// اللي مختلف عن الإضافة: سطوع الصورة مضبوط لكل إضاءة، والشمس أهدأ (قوتها الأصلية تطمس باقي الأنوار)، والنور الأول وحده يرمي ظل عشان السرعة
// الصف: [المعرّف، الاسم، الأنوار [النوع، المكان، القوة، اللون، الحجم]، إضاءة عامة، السطوع]
import * as THREE from 'three';
const ROWS = [
  ["studio","استديو",[["a",[2.8,3.0,3.5],9.85,"#ffead7",1.4],["a",[-3.0,1.0,2.0],8.59,"#cee2ff",1.75],["a",[0.0,2.8,-3.0],14.46,"#ffffff",1.0],["a",[0,4.5,0],3.54,"#fff8ec",1.5]],127,40.1],
  ["outdoor","خارجي",[["s",[4.0,7.0,5.0],40.0,"#ffddad",1.994],["a",[-4,2,2],2.98,"#b8d7ff",2.5],["a",[-2,3,-4],5.43,"#ffa661",1.0]],203,25.2],
  ["product","تصوير منتج",[["a",[2,2.5,3],14.88,"#fff9ef",0.9],["a",[-2.5,0.8,2],9.21,"#e5efff",1.25],["a",[0,2,-2.5],25.15,"#ffffff",0.65],["a",[3,0.2,-1],9.99,"#daedff",0.301]],162,31.4],
  ["portrait","بورتريه",[["a",[1.8,2.2,3.2],15.64,"#ffe5d4",1.5],["a",[-2.4,0.8,2.5],7.25,"#ddeaff",2.0],["a",[0.5,2.4,-2.8],16.55,"#fff3e5",1.0],["a",[-2.0,2.8,-1.8],7.98,"#ffc8a2",0.65]],157,32.5],
  ["automotive","سيارات",[["a",[3.5,2.8,2.5],13.6,"#fff3e5",0.325],["a",[-3.5,1.8,1.5],12.92,"#cee5ff",0.347],["a",[0,4.0,-1.8],14.89,"#ffffff",0.301],["a",[0,1.8,-4.0],13.4,"#a0c8ff",0.368],["a",[0,0.5,4.0],5.29,"#ffddb8",0.8]],196,26.0],
  ["architecture","معماري",[["a",[3.5,4.5,3.0],6.9,"#fff1dd",2.5],["a",[-3.5,2.0,2.0],7.78,"#ddeaff",3.0],["a",[0,3.5,-4.0],8.62,"#cee5ff",2.0],["a",[0,5.0,0],4.58,"#fff9ef",2.5]],111,50.9],
  ["food","أكل",[["a",[2.0,3.0,2.5],14.88,"#ffddad",1.1],["a",[-2.5,1.0,1.8],7.65,"#fff1d7",1.6],["a",[0.5,2.0,-2.5],17.73,"#ffb881",0.8],["a",[0,4.0,0],5.37,"#fff3dd",1.0]],173,26.2],
  ["jewelry","مجوهرات",[["a",[2.0,2.5,2.5],19.1,"#fff8ea",0.233],["a",[-2.0,1.2,2.0],22.76,"#ddecff",0.246],["a",[0,2.5,-2.2],25.83,"#ffffff",0.275],["a",[0,4.0,0],8.06,"#fff1d7",0.5],["p",[-0.8,1.2,1.2],2.44,"#ffeabf",0.06]],298,17.1],
  ["luxury_watch","ساعة فاخرة",[["a",[2.2,2.8,2.6],16.95,"#fff6e5",0.22],["a",[-2.2,1.3,1.8],20.53,"#ddeaff",0.233],["a",[0,2.5,-2.4],23.85,"#ffffff",0.258],["a",[0,4.0,0],9.85,"#ffeac8",0.35],["p",[-0.7,1.0,1.0],2.88,"#fff3d7",0.04]],289,17.6],
  ["perfume","عطور",[["a",[2.5,2.5,3.0],13.32,"#fff3e5",0.55],["a",[0,2.2,-2.8],28.24,"#ffe5c4",0.45],["a",[-2.5,1.8,0],24.15,"#ddecff",0.258],["a",[2.5,1.8,-0.2],24.05,"#fff3e2",0.258],["a",[0,4.0,0],6.27,"#ffffff",0.7]],354,14.4],
  ["car_showroom","معرض سيارات",[["a",[4.0,3.0,3.0],11.37,"#fff6ea",0.301],["a",[-4.0,2.0,2.0],11.34,"#d3e5ff",0.325],["a",[0,5.0,-1.0],13.22,"#ffffff",0.291],["a",[0,2.0,-4.5],11.81,"#a0c8ff",0.347],["a",[0,0.8,4.5],6.17,"#ffe1bf",0.8],["a",[4.5,1.4,-0.5],8.29,"#e7f1ff",0.301]],191,26.7],
  ["fashion","أزياء",[["a",[2.0,2.8,3.5],11.89,"#ffeadd",1.4],["a",[-2.8,1.2,2.5],7.75,"#e5ecff",1.8],["a",[0,2.8,-3.0],17.01,"#fff3ea",0.8],["a",[-3.0,2.0,-1.0],6.55,"#c4d3ff",1.8],["a",[0,3.8,2.0],4.35,"#fff6ef",1.2]],169,30.2],
  ["glass","زجاج",[["a",[2.8,2.5,2.0],15.84,"#ffffff",0.233],["a",[-2.8,1.8,0],28.44,"#c4e5ff",0.246],["a",[2.8,1.8,-1.0],26.09,"#ffeace",0.246],["a",[0,2.2,-3.0],18.63,"#eaf3ff",0.55],["a",[0,4.0,0],6.27,"#ffffff",0.5]],333,15.3],
  ["sunset","غروب",[["s",[4.0,3.0,5.0],40.0,"#ffb87c",2.24],["a",[3,1.5,2],14.09,"#ffad76",1.1],["a",[-3,0.8,2],4.62,"#90adff",2.0],["a",[0,2.5,-3],16.91,"#ff8150",0.8]],205,19.3],
  ["youtube","يوتيوب",[["a",[2.2,2.4,3.0],14.62,"#ffefdd",1.3],["a",[-2.5,1.0,2.0],10.19,"#ddeaff",1.8],["a",[0,2.5,-2.8],18.3,"#b3d3ff",0.8],["a",[0,0.5,-1.8],28.73,"#ff7650",1.5],["a",[0,4.0,0],4.48,"#ffffff",1.2]],212,25.4]
];
const KEY = 'lama-pro-light', FIRST = 'studio', R = 1.275 * .65, AIM = [.102, 0, 0], RAD = Math.PI / 180, OWN = 'lama-pro-light-own';
// البُعد من الطاولة بالمتر، والمقلوب يمين/يسار عن الإضافة: النور من اليسار والظل يمين. القوة تتعوّض مع البُعد عشان ما تعتم الطاولة
// الأنوار اللي في النص (الخلفي واللي من فوق): 5 متر ومزاحة يسار شوي. الباقي 6 متر
const FAR = 6, mid = p => Math.abs(p[0]) / Math.hypot(...p) < .15;
const base = p => mid(p) ? { d: 5, x: -1.5, e: 100 } : { d: FAR, x: 0, e: 100 };
const light = ([t, p, E, color, size], i, own) => { const { d, x, e, off } = { ...base(p), ...own }, n = Math.hypot(...p), v = [-p[0] / n * FAR + x, p[1] / n * FAR, p[2] / n * FAR], m = Math.hypot(...v), pos = v.map((q, k) => +(AIM[k] + q / m * d).toFixed(3));
  return { id: i + 1, name: 'نور ' + (i + 1), on: 1, color, aim: AIM, pos, power: off ? 0 : +(E * e / 100 * d * d).toFixed(2), size: size * R, blur: 12, shadow: i ? 0 : 1, where: 'all', soft: 100, ...(t === 'p' ? { type: 'point' } : i ? { type: 'spot', full: 1, panel: 1, angle: 80, src: +(size * R).toFixed(3) } : { type: 'spot', full: 1, panel: 0, soft: 25, angle: +Math.max(27, Math.atan(2.6 / d) / RAD).toFixed(1), src: +(size * R).toFixed(3) }) }; };
const callIt = ([t, p], i) => i === 0 ? 'الرئيسي' : t === 'p' ? 'نقطة' : p[1] / Math.hypot(...p) > .9 ? 'من فوق' : p[2] < -1 ? 'الخلفي' : -p[0] < -1 ? 'اليسار' : -p[0] > 1 ? 'اليمين' : 'الأمامي';
const build = (row, own = {}) => { const [id, name, lights, ambient, exposure] = row, seen = {}; return { id, name, row, tags: lights.map((l, i) => { const n = callIt(l, i); seen[n] = (seen[n] ?? 0) + 1; return seen[n] > 1 ? n + ' ' + seen[n] : n; }),
  s: { lights: lights.map((l, i) => light(l, i, own[i])), sky: { type: 'blender', power: +Math.max(4, ambient * .16).toFixed(1) }, ambient, exposure, master: 100, bounce: { color: '#ffffff', ground: '#b9b2a8' } } }; };
export const PROPS = ROWS.map(r => build(r));

const CSS = `#pl-btn{position:fixed;top:96px;inset-inline-start:22px;z-index:6;min-height:44px;padding:0 18px;border:0;border-radius:22px;background:#f6ead6;color:#2a1a10;font:inherit;font-weight:600;cursor:pointer}
#pl{position:fixed;inset:auto 0 0;z-index:12;padding:12px 16px 20px;background:#1d130cf2;color:#f6ead6;direction:rtl}#pl[hidden]{display:none}
#pl header{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;font-size:15px;font-weight:600}
#pl button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;padding:0}#pl-x{width:44px;height:44px;margin:-8px 0;display:grid;place-items:center}#pl-x svg{width:20px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round}
#pl-g{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:8px 10px}
#pl-g button{display:block;min-width:0;font-size:13px;line-height:1.3;opacity:.72;transition:opacity .2s}#pl-g button:hover,#pl-g .on{opacity:1}#pl-g .on span{background:#f6ead6;color:#2a1a10}
#pl-g img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:12px;background:#3a2a1d}#pl-g span{display:block;margin-top:4px;padding:1px 4px;border-radius:9px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:center}
@media(max-width:900px){#pl-g{grid-template-columns:repeat(6,minmax(0,1fr));gap:5px}#pl-g button{font-size:11px}#pl-g{grid-template-columns:repeat(5,minmax(0,1fr))}#pl-g span{white-space:normal}#pl-g img{aspect-ratio:16/8}#pl{padding:8px 10px 16px}}
#pl-c{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px 26px;margin:0 0 12px}#pl-t{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
#pl-t button{min-height:38px;padding:0 14px;border-radius:19px;background:#3a2a1d;font-size:14px}#pl-t button:hover{background:#4c3828}#pl-t button.on,#pl-t button.on:hover{background:#f6ead6;color:#2a1a10}#pl-t button.off:not(.on){opacity:.5;text-decoration:line-through}#pl-t #pl-o{display:flex;align-items:center;gap:8px;background:none;margin-inline-start:8px}#pl-o i{width:38px;height:22px;border-radius:11px;background:radial-gradient(circle at 27px 50%,#f6ead6 8px,#55432f 8.5px)}#pl-o[aria-checked=true] i{background:radial-gradient(circle at 11px 50%,#10283f 8px,#9cc9ff 8.5px)}
#pl #pl-m{margin-inline-start:14px;margin-inline-end:auto;min-height:38px;padding:0 14px;border-radius:19px;background:#3a2a1d;font-size:14px;font-weight:500}#pl #pl-m[aria-pressed=true]{background:#f6ead6;color:#2a1a10}
#pl-v{position:fixed;top:0;left:0;width:42%;z-index:11;overflow:hidden;background:#2a2724;direction:rtl}#pl-v[hidden]{display:none}#pl-v canvas{position:absolute;inset:0;width:100%;height:100%}#pl-v div{position:absolute;inset:0;direction:ltr}#pl-v button{position:absolute;left:0;top:0;padding:3px 9px;border:0;border-radius:12px;background:#2a2724b3;color:#f6ead6;font:600 14px/1.3 inherit;font-family:inherit;white-space:nowrap;cursor:pointer;text-align:center;direction:rtl}#pl-v small{display:block;font-size:12.5px;font-weight:400;font-variant-numeric:tabular-nums}#pl-v button.on{background:#f6ead6;color:#2a1a10}#pl-v button.off{opacity:.55}
@media(max-width:900px){#pl-v{width:100%}}
#pl-t #pl-r{background:none;margin-inline-start:auto;text-decoration:underline;text-underline-offset:4px}#pl-r[hidden]{display:none}
#pl-c label{display:grid;grid-template-columns:auto minmax(0,1fr) 62px;align-items:center;gap:10px;min-height:40px;font-size:14px}#pl-c output{font-variant-numeric:tabular-nums;text-align:left}#pl-c input{width:100%;min-width:0;height:32px;margin:0;accent-color:#f6ead6;cursor:pointer}
@media(max-width:760px){#pl-c{grid-template-columns:1fr;gap:0}#pl-c label{grid-template-columns:78px minmax(0,1fr) 62px;min-height:36px}#pl-t button{padding:0 11px;font-size:13px}}
body.making #pl-btn,body.making #pl,body.making #pl-v{display:none!important}`;

export function makeProps({ studio, R: gl, S, VP, hide = () => [] }) {
  const all = PROPS; let now = FIRST;
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  const btn = document.createElement('button'), box = document.createElement('section'); btn.id = 'pl-btn'; btn.textContent = 'الإضاءة'; btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'pl'); box.id = 'pl'; box.hidden = true; box.setAttribute('aria-label', 'الإضاءات الجاهزة');
  box.innerHTML = `<header>الإضاءة<button id="pl-m" aria-pressed="false">شكل الأنوار</button><button id="pl-x" aria-label="إغلاق"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header><div id="pl-c"></div><div id="pl-g"></div>`; const view = document.createElement('div'); view.id = 'pl-v'; view.hidden = true; view.setAttribute('aria-label', 'أماكن الأنوار حول الطاولة'); view.innerHTML = '<canvas></canvas><div></div>'; document.body.append(btn, view, box); const grid = box.querySelector('#pl-g');
  const mark = () => { for (const b of grid.children) { const v = b.dataset.p === now; b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); } };
  // تحكم لمى بكل نور: البُعد والمكان والشدة. ينحفظ على الجهاز لكل إضاءة لحالها
  let own = {}, pick = '*'; try { own = JSON.parse(localStorage.getItem(OWN)) ?? {}; } catch {}
  const keep = () => { try { localStorage.setItem(OWN, JSON.stringify(own)); } catch {} }, row = () => all.find(q => q.id === now).row, val = i => ({ ...base(row()[2][i][1]), ...own[now]?.[i] });
  const put = () => { studio.wear(build(row(), own[now]).s, false); plot(); };
  function wear(id) { if (!all.some(q => q.id === id)) return; now = id; pick = '*'; put(); try { localStorage.setItem(KEY, id); } catch {} mark(); tools(); }
  const tune = box.querySelector('#pl-c'), SL = [['d', 'البُعد', 1.5, 8, .1, v => v.toFixed(1) + ' م'], ['x', 'المكان', -6, 6, .1, v => Math.abs(v) < .05 ? 'النص' : Math.abs(v).toFixed(1) + (v < 0 ? ' يسار' : ' يمين')], ['e', 'الشدة', 0, 300, 5, v => Math.round(v) + '%']];
  function tools() { const q = all.find(q => q.id === now), ids = q.tags.map((_, i) => i), sel = pick === '*' ? ids : [pick], avg = k => sel.reduce((a, i) => a + val(i)[k], 0) / sel.length;
    tune.innerHTML = `<div id="pl-t" role="group" aria-label="اختاري النور"><button data-i="*">كل الأنوار</button>${q.tags.map((n, i) => `<button data-i="${i}" ${val(i).off ? 'class="off"' : ''}>${n}</button>`).join('')}<button id="pl-o" role="switch" aria-checked="${sel.some(i => !val(i).off)}"><i></i>${sel.some(i => !val(i).off) ? 'شغال' : 'مطفي'}</button><button id="pl-r" ${own[now] ? '' : 'hidden'}>رجوع للأصل</button></div>` + SL.map(([k, n, a, b, st, f]) => `<label dir="rtl"><span>${n}</span><input dir="ltr" type="range" data-k="${k}" min="${a}" max="${b}" step="${st}" value="${avg(k)}"><output>${f(avg(k))}</output></label>`).join('');
    for (const b of tune.querySelectorAll('[data-i]')) { const i = b.dataset.i === '*' ? '*' : +b.dataset.i; b.classList.toggle('on', i === pick); b.setAttribute('aria-pressed', i === pick); b.onclick = () => { pick = i; tools(); plot(); }; }
    tune.querySelector('#pl-o').onclick = () => { const off = sel.some(i => !val(i).off) ? 1 : 0; for (const i of sel) ((own[now] ??= {})[i] ??= {}).off = off; keep(); put(); tools(); tune.querySelector('#pl-o').focus(); };
    tune.querySelector('#pl-r').onclick = () => { delete own[now]; keep(); put(); tools(); };
    for (const el of tune.querySelectorAll('input')) { const [k, , a, b, , f] = SL.find(q => q[0] === el.dataset.k), from = ids.map(i => val(i)[k]), v0 = +el.value;      // «كل الأنوار»: كلهم يتحركون بنفس المقدار، والفرق بينهم يبقى
      el.oninput = () => { const v = +el.value; el.parentElement.querySelector('output').textContent = f(v); for (const i of sel) ((own[now] ??= {})[i] ??= {})[k] = +Math.min(b, Math.max(a, pick === '*' ? from[i] + v - v0 : v)).toFixed(2); tune.querySelector('#pl-r').hidden = false; put(); keep(); };
      el.onkeydown = e => e.stopPropagation(); } }
  // رسم الأنوار حول الطاولة: المشهد نفسه من بعيد بدون الجدار، وكل نور بحجمه وبُعده الحقيقي. ينرسم بس لما يتغير شي
  const eye = new THREE.PerspectiveCamera(34, 1, .1, 80), cvs = view.querySelector('canvas'), tagBox = view.querySelector('div'), dark = new THREE.Color(0x2a2724), DISC = new THREE.CircleGeometry(.5, 64); let want = 0, seeing = false; try { const q = localStorage.getItem('lama-pro-light-view'); seeing = q === null ? innerWidth > 900 : q === '1'; } catch {}
  function plot() { if (want || view.hidden) return; want = requestAnimationFrame(() => { want = 0; draw(); }); }
  function draw() { if (view.hidden) return; view.style.bottom = box.offsetHeight + 'px'; const W = Math.min(view.clientWidth, innerWidth), H = Math.min(view.clientHeight, innerHeight); if (W < 60 || H < 60) return;
    const L = studio.state.lights, q = all.find(q => q.id === now), far = Math.ceil(Math.max(...L.map((_, i) => val(i).d))), t = Math.tan(17 * RAD), g = new THREE.Group(), a = new THREE.Vector3(...AIM);
    // الكاميرا تلم الأنوار والطاولة مع هامش للأسماء
    const pts = [...L.map(l => new THREE.Vector3(...l.pos)), new THREE.Vector3(-.6, -.8, .3), new THREE.Vector3(.8, .3, -.3)], dir = new THREE.Vector3(-.3, .16, 1).normalize(), aim = new THREE.Vector3(0, far / 2.4, 0), mx = 1 - 96 / W, my = 1 - 104 / H, X = new THREE.Vector3(), Y = new THREE.Vector3(); let D = far * 4; eye.aspect = W / H; eye.updateProjectionMatrix();
    for (let n = 0; n < 7; n++) { eye.position.copy(dir).multiplyScalar(D).add(aim); eye.lookAt(aim); eye.updateMatrixWorld(); const b = [9, -9, 9, -9]; for (const o of pts) { const v = o.clone().project(eye); b[0] = Math.min(b[0], v.x); b[1] = Math.max(b[1], v.x); b[2] = Math.min(b[2], v.y); b[3] = Math.max(b[3], v.y); }
      eye.matrixWorld.extractBasis(X, Y, new THREE.Vector3()); aim.addScaledVector(X, (b[0] + b[1]) / 2 * D * t * eye.aspect).addScaledVector(Y, (b[2] + b[3]) / 2 * D * t); D = Math.max(6, D * Math.max((b[1] - b[0]) / 2 / mx, (b[3] - b[2]) / 2 / my)); }
    const spots = L.map((l, i) => { const off = val(i).off, on = pick === '*' || pick === i, m = new THREE.Mesh(DISC, new THREE.MeshBasicMaterial({ color: off ? 0x77706a : l.color, side: THREE.DoubleSide, transparent: true, opacity: off ? .25 : on ? .95 : .55, toneMapped: false, depthWrite: false })); m.position.set(...l.pos); m.scale.setScalar(Math.max(.34, l.size)); m.lookAt(a); m.frustumCulled = false;
      g.add(m, new THREE.Line(new THREE.BufferGeometry().setFromPoints([m.position, a]), new THREE.LineBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: off ? .15 : on ? .8 : .35, toneMapped: false }))); const v = m.position.clone().project(eye); return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H, r: l.size / 2 / (D * t) * H / 2 }; });
    const gone = [], bg = S.background, k = gl.getPixelRatio(); for (const o of hide()) if (o.visible) { o.visible = false; gone.push(o); } S.add(g); S.background = dark; gl.setScissorTest(false); gl.setViewport(0, 0, W, H); gl.render(S, eye); S.remove(g); S.background = bg; for (const o of gone) o.visible = true;
    cvs.width = Math.round(W * k); cvs.height = Math.round(H * k); cvs.getContext('2d').drawImage(gl.domElement, 0, gl.domElement.height - H * k, W * k, H * k, 0, 0, cvs.width, cvs.height); g.traverse(o => { if (o.geometry && o.geometry !== DISC) o.geometry.dispose(); o.material?.dispose(); });
    gl.setViewport(VP.x, innerHeight - VP.y - VP.h, VP.w, VP.h); studio.render(false);
    // الأسماء: كل اسم جنب نوره، وإذا تزاحموا ينزاحون فوق بعض
    if (tagBox.childElementCount !== L.length) tagBox.replaceChildren(...L.map(() => document.createElement('button')));
    const placed = spots.map(q => { const m = Math.max(6, q.r * .75); return { X: q.x - m, Y: q.y - m, w: 2 * m, h: 2 * m }; }); [...tagBox.children].map((b, i) => { b.innerHTML = `${q.tags[i]}<small>${val(i).off ? 'مطفي' : val(i).d.toFixed(1) + ' م'}</small>`; b.className = (val(i).off ? 'off ' : '') + (pick === i ? 'on' : ''); b.onclick = () => { pick = i; tools(); plot(); }; return { b, i, s: spots[i], w: b.offsetWidth, h: b.offsetHeight }; }).sort((u, v) => u.s.y - v.s.y).forEach(o => {
      const lim = (v, m) => Math.min(m, Math.max(4, v)), { x, y, r } = o.s, hit = (X, Y) => placed.some(q => X < q.X + q.w + 4 && X + o.w + 4 > q.X && Y < q.Y + q.h + 2 && Y + o.h + 2 > q.Y); let best = null;
      for (const [X, Y] of [[x - o.w / 2, y - r - o.h - 6], [x + r + 8, y - o.h / 2], [x - r - o.w - 8, y - o.h / 2], [x - o.w / 2, y + r + 6], [x + r + 8, y - r - o.h], [x - r - o.w - 8, y - r - o.h], [x + r + 8, y + r + 4], [x - r - o.w - 8, y + r + 4]]) { const c = [lim(X, W - o.w - 4), lim(Y, H - o.h - 4)]; best ??= c; if (!hit(...c) && c[0] === X && c[1] === Y) { best = c; break; } }
      [o.X, o.Y] = best; o.b.style.transform = `translate(${o.X.toFixed(1)}px,${o.Y.toFixed(1)}px)`; placed.push(o); }); }
  const see = v => { view.hidden = !(v && !box.hidden); const b = box.querySelector('#pl-m'); b.setAttribute('aria-pressed', !!v); if (!view.hidden) draw(); };
  box.querySelector('#pl-m').onclick = () => { seeing = !seeing; try { localStorage.setItem('lama-pro-light-view', seeing ? '1' : '0'); } catch {} see(seeing); }; addEventListener('resize', () => see(seeing));
  const show = v => { if (v && !grid.childElementCount) { grid.innerHTML = all.map(q => `<button data-p="${q.id}"><img src="pro/${q.id}.webp?v=5" alt="" loading="lazy"><span>${q.name}</span></button>`).join(''); for (const b of grid.children) b.onclick = () => wear(b.dataset.p); mark(); tools(); } box.hidden = !v; btn.setAttribute('aria-expanded', v); see(seeing); };
  btn.onclick = () => show(box.hidden); box.querySelector('#pl-x').onclick = () => { show(false); btn.focus(); }; addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) { e.stopImmediatePropagation(); show(false); } }, true);
  let s0 = null; try { s0 = localStorage.getItem(KEY); } catch {}
  wear(all.some(q => q.id === s0) ? s0 : FIRST);
  return { wear, show, all, see, draw, get own() { return own; }, get now() { return now; } };
}
