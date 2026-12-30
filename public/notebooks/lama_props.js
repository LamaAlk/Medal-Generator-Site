// إضاءات الغرفة: ثمانية عشر استديو من إضافة بلندر Pro Lighting Studio 1.2.2 (رخصة GPL-3.0-or-later)
// أماكن الأنوار وقوتها وألوانها وأحجامها من الإضافة نفسها، وتتقاس على الطاولة بقاعدتها: عرض الطاولة × 0.65
// اللي مختلف عن الإضافة: سطوع الصورة مضبوط لكل إضاءة، والشمس أهدأ (قوتها الأصلية تطمس باقي الأنوار)، والنور الأول وحده يرمي ظل عشان السرعة
// الصف: [المعرّف، الاسم، الأنوار [النوع، المكان، القوة، اللون، الحجم]، إضاءة عامة، السطوع]
const ROWS = [
  ["studio","استديو",[["a",[2.8,3.0,3.5],9.85,"#ffead7",1.4],["a",[-3.0,1.0,2.0],8.59,"#cee2ff",1.75],["a",[0.0,2.8,-3.0],14.46,"#ffffff",1.0],["a",[0,4.5,0],3.54,"#fff8ec",1.5]],127,40.1],
  ["cinematic","سينمائي",[["a",[3,2,3],16.28,"#ffa261",0.8],["a",[-3,0.5,2],3.89,"#5099ff",1.25],["a",[-1,2.5,-3],19.39,"#61b3ff",0.7],["a",[3,0.5,-2],7.57,"#ff6138",0.8]],123,29.9],
  ["neon","نيون",[["a",[2.5,1.5,2],16.04,"#ff27a0",0.55],["a",[-2.5,0.5,1.5],22.92,"#2789ff",0.55],["a",[0,2,-2.5],27.95,"#a03fff",0.45],["p",[0.0,2.5,1.0],1.48,"#ff27aa",0.4]],177,19.2],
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
  ["cyberpunk","سايبر بنك",[["a",[3,2,2.5],16.37,"#ff2190",0.65],["a",[-3,1.2,1.5],22.58,"#21d3ff",0.65],["a",[0,2.8,-3],20.41,"#a638ff",0.5],["p",[0.0,2.0,1.5],2.52,"#27e7ff",0.35],["a",[3,0.5,-2],10.81,"#ff503f",0.35]],195,17.4],
  ["sunset","غروب",[["s",[4.0,3.0,5.0],40.0,"#ffb87c",2.24],["a",[3,1.5,2],14.09,"#ffad76",1.1],["a",[-3,0.8,2],4.62,"#90adff",2.0],["a",[0,2.5,-3],16.91,"#ff8150",0.8]],205,19.3],
  ["youtube","يوتيوب",[["a",[2.2,2.4,3.0],14.62,"#ffefdd",1.3],["a",[-2.5,1.0,2.0],10.19,"#ddeaff",1.8],["a",[0,2.5,-2.8],18.3,"#b3d3ff",0.8],["a",[0,0.5,-1.8],28.73,"#ff7650",1.5],["a",[0,4.0,0],4.48,"#ffffff",1.2]],212,25.4]
];
const KEY = 'lama-pro-light', FIRST = 'studio', R = 1.275 * .65, AIM = [.102, 0, 0];
const FAR = 6;      // كل الأنوار على بُعد 6 متر من الطاولة، بنفس اتجاهها في الإضافة. القوة تتعوّض عشان ما تعتم الطاولة
const light = ([t, p, E, color, size], i) => { const n = Math.hypot(...p), pos = p.map((v, k) => +(AIM[k] + v / n * FAR).toFixed(3));
  return { id: i + 1, name: 'نور ' + (i + 1), on: 1, color, aim: AIM, pos, power: +(E * FAR * FAR).toFixed(2), blur: 12, shadow: i ? 0 : 1, where: 'all', soft: 100, ...(t === 'p' ? { type: 'point' } : i ? { type: 'spot', full: 1, panel: 1, angle: 80, src: +(size * R).toFixed(3) } : { type: 'spot', full: 1, panel: 0, soft: 25, angle: 27, src: +(size * R).toFixed(3) }) }; };
export const PROPS = ROWS.map(([id, name, lights, ambient, exposure]) => ({ id, name, s: { lights: lights.map(light), sky: { type: 'blender', power: +Math.max(4, ambient * .16).toFixed(1) }, ambient, exposure, master: 100, bounce: { color: '#ffffff', ground: '#b9b2a8' } } }));

const CSS = `#pl-btn{position:fixed;top:96px;inset-inline-start:22px;z-index:6;min-height:44px;padding:0 18px;border:0;border-radius:22px;background:#f6ead6;color:#2a1a10;font:inherit;font-weight:600;cursor:pointer}
#pl{position:fixed;inset:auto 0 0;z-index:12;padding:12px 16px 20px;background:#1d130cf2;color:#f6ead6;direction:rtl}#pl[hidden]{display:none}
#pl header{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;font-size:15px;font-weight:600}
#pl button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;padding:0}#pl-x{width:44px;height:44px;margin:-8px 0;display:grid;place-items:center}#pl-x svg{width:20px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round}
#pl-g{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:8px 10px}
#pl-g button{display:block;min-width:0;font-size:13px;line-height:1.3;opacity:.72;transition:opacity .2s}#pl-g button:hover,#pl-g .on{opacity:1}#pl-g .on span{background:#f6ead6;color:#2a1a10}
#pl-g img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:12px;background:#3a2a1d}#pl-g span{display:block;margin-top:4px;padding:1px 4px;border-radius:9px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:center}
@media(max-width:900px){#pl-g{grid-template-columns:repeat(6,minmax(0,1fr));gap:5px}#pl-g button{font-size:11px}#pl-g{grid-template-columns:repeat(5,minmax(0,1fr))}#pl-g span{white-space:normal}#pl-g img{aspect-ratio:16/8}#pl{padding:8px 10px 16px}}
body.making #pl-btn,body.making #pl{display:none!important}`;

export function makeProps({ studio }) {
  const all = PROPS; let now = FIRST;
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  const btn = document.createElement('button'), box = document.createElement('section'); btn.id = 'pl-btn'; btn.textContent = 'الإضاءة'; btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'pl'); box.id = 'pl'; box.hidden = true; box.setAttribute('aria-label', 'الإضاءات الجاهزة');
  box.innerHTML = `<header>الإضاءة<button id="pl-x" aria-label="إغلاق"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header><div id="pl-g"></div>`; document.body.append(btn, box); const grid = box.querySelector('#pl-g');
  const mark = () => { for (const b of grid.children) { const v = b.dataset.p === now; b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); } };
  function wear(id) { const q = all.find(q => q.id === id); if (!q) return; now = id; studio.wear(q.s, false); try { localStorage.setItem(KEY, id); } catch {} mark(); }
  const show = v => { if (v && !grid.childElementCount) { grid.innerHTML = all.map(q => `<button data-p="${q.id}"><img src="pro/${q.id}.webp?v=2" alt="" loading="lazy"><span>${q.name}</span></button>`).join(''); for (const b of grid.children) b.onclick = () => wear(b.dataset.p); mark(); } box.hidden = !v; btn.setAttribute('aria-expanded', v); };
  btn.onclick = () => show(box.hidden); box.querySelector('#pl-x').onclick = () => { show(false); btn.focus(); }; addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) { e.stopImmediatePropagation(); show(false); } }, true);
  let s0 = null; try { s0 = localStorage.getItem(KEY); } catch {}
  wear(all.some(q => q.id === s0) ? s0 : FIRST);
  return { wear, show, all, get now() { return now; } };
}
