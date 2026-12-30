// إضاءات إضافة بلندر Prop Light Studio 1.0.0 (Kaif Khan، رخصة GPL-3.0-or-later) منقولة للغرفة:
// أماكن الأنوار وقوتها وألوانها وأحجامها من الإضافة نفسها. قوة بلندر (واط على بُعد 2.5م) محوّلة لإضاءة على سطح الطاولة.
// النور الأول وحده يرمي ظل عشان السرعة، واللي تحت سطح الطاولة محذوف لأن الخشب يحجبه.
// سطوع الصورة مضبوط لكل إضاءة، لأن الأرقام الأصلية تحرق الأشياء الفاتحة.
// إضاءة لمى الأصلية ما تتغير ولا ينحفظ فوقها شي: ترجع من «إضاءتي».
// الصف: [النوع، الاستدارة، الارتفاع، البُعد، القوة، اللون، الحجم، الزاوية، نعومة الكشاف]
const ROWS = [
  ["soft_studio","استديو ناعم",[["a",-42.0,38.0,1.0,15.79,"#ffefe1",0.78,52,0],["a",58.0,18.0,1.25,3.67,"#faf6ff",1.13,57.5,0],["a",145.0,42.0,1.1,11.71,"#fff3e7",0.52,52,0],["a",0.0,82.0,1.15,4.84,"#fff6ed",1.1,52,0]],26.4,"#e1ebff","#636371",39],
  ["high_key","أبيض مشرق",[["a",-35.0,35.0,1.05,17.32,"#fff3e7",1.09,52,0],["a",50.0,22.0,1.15,12.22,"#fff9f2",1.18,60,0],["a",0.0,85.0,1.15,11.2,"#fff6ed",1.4,52.5,0],["a",-150.0,32.0,1.1,9.17,"#fff9f2",0.63,52,0]],154.9,"#f3f7ff","#bec1c9",54],
  ["low_key","خافت عميق",[["a",-58.0,32.0,0.95,15.79,"#ffe8d5",0.55,52,0],["a",68.0,14.0,1.3,1.63,"#e6ebff",0.94,52,0],["a",135.0,38.0,1.0,14.77,"#fffefa",0.41,52,0]],1.1,"#c7dcff","#6a6a80",31],
  ["three_point","ثلاث نقاط",[["a",-45.0,40.0,1.0,14.26,"#ffecdb",0.75,52,0],["a",48.0,20.0,1.2,4.33,"#fffffd",0.99,52.5,0],["a",138.0,46.0,1.05,12.22,"#fff3e7",0.47,52,0]],17.6,"#dae7ff","#6c6c7c",47],
  ["cinematic","سينمائي",[["a",-52.0,28.0,1.0,18.33,"#ffd7a2",0.57,52,0],["a",64.0,22.0,1.25,2.44,"#7ad9ff",1.01,52,0],["a",148.0,36.0,1.05,13.24,"#a0edff",0.44,52,0],["a",-135.0,18.0,1.1,5.6,"#ffbf81",0.31,52,0]],6.2,"#80d2ff","#445c75",34],
  ["dark_moody","غامض هادي",[["a",-48.0,56.0,1.0,15.28,"#ffdec3",0.6,52,0],["a",132.0,28.0,1.05,11.2,"#bcddff",0.44,52,0]],2.0,"#bccfff","#636378",28],
  ["cyberpunk","نيون",[["a",-55.0,26.0,0.95,14.26,"#38f1ff",0.56,52,0],["a",128.0,32.0,0.95,17.32,"#ff45c8",0.5,52,0],["a",-145.0,60.0,1.1,9.17,"#b876ff",0.6,52,0],["a",45.0,12.0,1.25,3.14,"#6f9dff",0.88,52,0]],7.0,"#af6aff","#4c4c80",23],
  ["golden_hour","الساعة الذهبية",[["s",-62.0,14.0,1.4,5.2,"#ffbb81",0.05,40,0],["a",75.0,48.0,1.3,4.84,"#aad7ff",1.5,60,0]],16.3,"#84baff","#776856",100],
  ["sunset","غروب",[["s",-78.0,8.0,1.4,3.4,"#ffad69",0.09,40,0],["a",82.0,42.0,1.25,5.19,"#c6aeff",1.45,60,0],["a",152.0,16.0,1.1,9.68,"#ff9e81",0.62,52,0]],28.7,"#c9a5ff","#89637e",107],
  ["blue_hour","الساعة الزرقاء",[["a",-35.0,55.0,1.15,11.2,"#90bfff",1.35,52,0],["a",65.0,22.0,1.25,5.15,"#86b8ff",1.08,57.5,0],["a",132.0,20.0,1.0,7.38,"#ffaa5f",0.47,52,0]],42.2,"#6398ff","#476398",49],
  ["warm_interior","بيت دافي",[["a",-40.0,32.0,0.95,12.73,"#ffb16e",0.8,52,0],["a",72.0,26.0,1.25,4.84,"#faf6ff",1.2,52,0],["a",145.0,40.0,1.1,7.38,"#ffaa5f",0.49,52,0]],8.8,"#ffdcbc","#92806a",67],
  ["cool_white_studio","أبيض بارد",[["a",-44.0,38.0,1.0,14.26,"#fffefa",0.79,52,0],["a",58.0,20.0,1.2,5.86,"#edefff",1.08,52.5,0],["a",10.0,78.0,1.1,7.13,"#fffefa",0.66,52,0],["a",-145.0,35.0,1.05,10.7,"#f3f2ff",0.46,52,0]],36.9,"#dceaff","#6a7580",47],
  ["jewelry_lighting","مجوهرات",[["a",-55.0,35.0,0.9,12.22,"#fff6ed",0.49,52,0],["a",55.0,28.0,0.95,9.17,"#fffefa",0.46,52,0],["a",0.0,82.0,0.95,10.7,"#ffefe1",0.65,52,0],["a",150.0,30.0,1.0,11.71,"#ffedde",0.3,52,0]],4.9,"#e3edff","#4e4e56",25],
  ["car_showcase","معرض",[["a",-18.0,74.0,1.1,13.24,"#fff6ed",0.65,52,0],["a",162.0,68.0,1.1,11.2,"#fffefa",0.65,52,0],["a",-78.0,16.0,1.15,9.17,"#ffefe1",0.56,52,0],["a",84.0,14.0,1.25,5.86,"#faf6ff",0.56,52,0]],5.7,"#d9e3ff","#4e4e5f",27],
  ["portrait_lighting","بورتريه",[["a",-38.0,32.0,0.95,12.73,"#ffe6d1",0.95,52,0],["a",152.0,52.0,1.05,9.93,"#ffe0c7",0.43,52,0]],11.0,"#eeeeff","#807575",63],
  ["ring_light","رينق لايت",[["a",-8.0,16.0,0.95,12.73,"#ffefe1",0.85,52,0],["a",-128.0,32.0,1.05,9.42,"#fff9f2",0.46,52,0],["a",128.0,32.0,1.05,8.4,"#fff9f2",0.46,52,0]],22.0,"#e7edff","#7c7c89",70],
  ["candlelight","ضوء شمعة",[["p",-32.0,10.0,0.75,2.04,"#ff8607",0.12,60,0],["a",-50.0,24.0,1.0,3.82,"#ff9732",0.55,52,0],["a",138.0,42.0,1.2,3.14,"#99bcff",0.55,52,0]],1.1,"#9cbcff","#71667c",111],
  ["noir","نوار",[["s",-62.0,38.0,1.15,5.35,"#ffefe1",0.12,21.0,0.25],["s",140.0,34.0,1.1,4.33,"#fffefa",0.1,19.0,0.3],["a",55.0,12.0,1.35,1.12,"#fffefa",0.84,52,0]],0.2,"#e7e7ff","#7c7c99",100],
  ["stage_spotlight","مسرح",[["s",-18.0,74.0,1.25,6.88,"#ffe0c7",0.24,18.0,0.38],["a",152.0,36.0,1.1,11.2,"#aad7ff",0.55,52,0],["a",35.0,18.0,1.25,2.44,"#fff6ed",0.9,52,0]],1.5,"#a5bcff","#596378",43],
  ["outdoor_overcast","يوم غيم",[["a",-36.0,58.0,1.25,14.26,"#fff9f2",1.65,57.5,0],["a",65.0,40.0,1.35,7.64,"#faf6ff",1.75,60,0]],131.2,"#ebf3ff","#87827e",69]
];
const KEY = 'lama-prop-light', DIST = 2.09 /* قاعدة الإضافة: نصف قطر الطاولة × 2.45 */, AIM = [.102, 0, 0], RAD = Math.PI / 180;
const light = ([t, az, el, dist, E, color, size, angle, blend], i) => { const d = dist * DIST, a = az * RAD, h = el * RAD;
  return { id: i + 1, name: 'نور ' + (i + 1), on: 1, color, aim: AIM, pos: [AIM[0] + d * Math.sin(a) * Math.cos(h), d * Math.sin(h), d * Math.cos(a) * Math.cos(h)].map(v => +v.toFixed(3)),
    power: +(E * d * d).toFixed(2), angle, blur: 12, shadow: i ? 0 : 1, where: 'all',
    ...(t === 'p' ? { type: 'point', soft: 100 } : { type: 'spot', full: 1, src: +(size * d).toFixed(2), panel: blend ? 0 : 1, soft: blend ? blend * 100 : 100 }) }; };
export const PROPS = ROWS.map(([id, name, lights, ambient, color, ground, exposure]) => ({ id, name, s: { lights: lights.map(light), sky: { type: 'blender', power: +Math.min(24, 2 + ambient * .3).toFixed(1) }, ambient, exposure, master: 100, bounce: { color, ground } } }));

const CSS = `#pl-btn{position:fixed;top:96px;inset-inline-start:22px;z-index:6;min-height:44px;padding:0 18px;border:0;border-radius:22px;background:#f6ead6;color:#2a1a10;font:inherit;font-weight:600;cursor:pointer}
#pl{position:fixed;inset:auto 0 0;z-index:12;padding:12px 16px 20px;background:#1d130cf2;color:#f6ead6;direction:rtl}#pl[hidden]{display:none}
#pl header{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;font-size:15px;font-weight:600}
#pl button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;padding:0}#pl-x{width:44px;height:44px;margin:-8px 0;display:grid;place-items:center}#pl-x svg{width:20px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round}
#pl-g{display:grid;grid-template-columns:repeat(11,minmax(0,1fr));gap:8px 10px}
#pl-g button{display:block;min-width:0;font-size:13px;line-height:1.3;opacity:.72;transition:opacity .2s}#pl-g button:hover,#pl-g .on{opacity:1}#pl-g .on span{background:#f6ead6;color:#2a1a10}
#pl-g img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:12px;background:#3a2a1d}#pl-g span{display:block;margin-top:4px;padding:1px 4px;border-radius:9px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:center}
@media(max-width:900px){#pl-g{grid-template-columns:repeat(6,minmax(0,1fr));gap:5px}#pl-g button{font-size:11px}#pl-g{grid-template-columns:repeat(5,minmax(0,1fr))}#pl-g span{white-space:normal}#pl-g img{aspect-ratio:16/8}#pl{padding:8px 10px 16px}}
body.making #pl-btn,body.making #pl{display:none!important}`;

export function makeProps({ studio }) {
  const mine = { id: 'mine', name: 'إضاءتي', s: structuredClone(studio.state) }, all = [mine, ...PROPS]; let now = 'mine';
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  const btn = document.createElement('button'), box = document.createElement('section'); btn.id = 'pl-btn'; btn.textContent = 'الإضاءة'; btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'pl'); box.id = 'pl'; box.hidden = true; box.setAttribute('aria-label', 'الإضاءات الجاهزة');
  box.innerHTML = `<header>الإضاءة<button id="pl-x" aria-label="إغلاق"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header><div id="pl-g"></div>`; document.body.append(btn, box); const grid = box.querySelector('#pl-g');
  const mark = () => { for (const b of grid.children) { const v = b.dataset.p === now; b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); } };
  function wear(id) { const q = all.find(q => q.id === id); if (!q) return; now = id; studio.wear(q.s, false); try { localStorage.setItem(KEY, id); } catch {} mark(); }
  const show = v => { if (v && !grid.childElementCount) { grid.innerHTML = all.map(q => `<button data-p="${q.id}"><img src="props/${q.id}.webp?v=4" alt="" loading="lazy"><span>${q.name}</span></button>`).join(''); for (const b of grid.children) b.onclick = () => wear(b.dataset.p); mark(); } box.hidden = !v; btn.setAttribute('aria-expanded', v); };
  btn.onclick = () => show(box.hidden); box.querySelector('#pl-x').onclick = () => { show(false); btn.focus(); }; addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) { e.stopImmediatePropagation(); show(false); } }, true);
  let s0 = null; try { s0 = localStorage.getItem(KEY); } catch {}
  if (s0 !== 'mine') wear(s0 && all.some(q => q.id === s0) ? s0 : 'soft_studio');      // تفتح على «استديو ناعم» عشان يبان لون الطاولة، إلا إذا اخترتي غيرها
  return { wear, show, all, get now() { return now; } };
}
