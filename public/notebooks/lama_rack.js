// رف الدفاتر: شاشة غايبة عن المشهد. الدفتر اللي ينحط فيها يطلع من المشهد وينقفل وتتحرر ذاكرته، وتبقى صورته على الرف
const CSS = `
#rack{position:fixed;inset:0;z-index:7;display:flex;flex-direction:column;padding:20px 24px 24px;color:#f6ead6;direction:rtl;overflow:hidden;background:radial-gradient(90% 80% at 14% 12%,#a08d76 0,#6b5a49 38%,#33271d 100%);animation:rkin .28s ease-out}
#rack[hidden]{display:none}@keyframes rkin{from{transform:translateY(5%);opacity:0}}
#rack header{display:flex;align-items:center;gap:16px}#rack h2{flex:1;margin:0;font:400 44px/1.2 "Lama Hand","IBM Plex Sans Arabic",sans-serif}
#rack button{font:inherit;color:inherit;border:0;cursor:pointer;background:none;padding:0}
#rack #rk-x{min-height:44px;padding:0 20px;border-radius:22px;background:#f6ead6;color:#2a1a10;font-weight:600}
#rk-shelf{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:flex-end;position:relative}
#rk-books{display:flex;justify-content:center;align-items:flex-end;gap:clamp(8px,2.2vw,40px);height:min(100%,52vh);position:relative;z-index:1;margin-bottom:-7px}
#rk-books button{position:relative;height:100%;flex:0 1 auto;min-width:0;display:flex;align-items:flex-end;transform-origin:50% 100%;transition:transform .25s cubic-bezier(.2,1.3,.5,1)}
#rk-books button:hover{transform:translateY(-10px)}#rk-books button:active{transform:scale(.98)}
#rk-books img{display:block;max-height:100%;max-width:100%;object-fit:contain;object-position:50% 100%;filter:brightness(.86) drop-shadow(16px 5px 11px #0009)}
#rk-books p{align-self:center;margin:0;font-size:20px;text-align:center;text-wrap:balance}
#rk-plank{height:20px;margin:0 -24px;background:linear-gradient(#0003,#000a),url(wood.png) 0 0/1500px auto;position:relative}
#rk-plank:before{content:"";position:absolute;left:0;right:0;bottom:100%;height:22px;background:linear-gradient(#0008,#0002),url(wood.png) 0 60%/1500px auto;clip-path:polygon(2% 0,98% 0,100% 100%,0 100%)}
#rk-plank:after{content:"";position:absolute;left:0;right:0;top:100%;height:46px;background:linear-gradient(#0009,#0000)}
#rk-out{display:flex;justify-content:center;align-items:center;gap:14px;min-height:112px;margin-top:40px;position:relative;z-index:1}
#rk-out span{font-size:17px}#rk-out button{height:104px}#rk-out img{display:block;height:100%;transition:transform .2s}#rk-out button:hover img{transform:translateY(-5px)}
#where #rk-open{position:relative;width:56px;height:56px;margin-inline-start:6px}#where #rk-open.over{background:#f6ead6;color:#2a1a10;transform:scale(1.18)}
#rk-open b{position:absolute;top:2px;left:4px;min-width:20px;height:20px;border-radius:10px;background:#ffb668;color:#2a1a10;font:600 13px/20px "IBM Plex Sans Arabic",sans-serif}#rk-open b:empty{display:none}
#rk-ask{position:fixed;inset:0;z-index:8;display:grid;place-items:center;background:#0006;direction:rtl}#rk-ask[hidden]{display:none}#rk-ask>div{width:min(360px,calc(100vw - 32px));padding:22px;border-radius:26px;background:#1d130c;color:#f6ead6;text-align:center;animation:rkup .18s ease-out}#rk-ask img{height:120px}#rk-ask h3{margin:10px 0 4px;font-size:21px;font-weight:600}#rk-ask p{margin:0 0 18px;font-size:15px;line-height:1.7;color:#dccbb2}
#rk-ask button{font:inherit;color:inherit;border:0;cursor:pointer;min-height:46px;padding:0 20px;margin:0 4px;border-radius:23px;background:#f6ead624}#rk-ask .main{background:#f6ead6;color:#2a1a10;font-weight:600}
.studio #where #rk-open,.studio #where #rk-all,.studio #rk-pop,#where #rk-all[hidden],#rk-pop[hidden]{display:none}
#where #rk-all{width:56px;height:56px}#where #rk-open[aria-expanded=true]{background:#f6ead6;color:#2a1a10}
#rk-pop{position:fixed;z-index:6;bottom:112px;transform:translateX(-50%);max-width:calc(100vw - 24px);padding:14px 16px 12px;border-radius:24px;background:#1d130cf2;color:#f6ead6;direction:rtl;animation:rkup .18s ease-out}@keyframes rkup{from{translate:0 12px;opacity:0}}
#rk-pop button{font:inherit;color:inherit;border:0;cursor:pointer}
#rk-mini{display:flex;justify-content:center;align-items:flex-end;gap:clamp(4px,1vw,12px);padding:0 6px}#rk-mini button{flex:0 1 auto;min-width:0;padding:0;background:none;transition:transform .2s cubic-bezier(.2,1.3,.5,1)}#rk-mini button:hover{transform:translateY(-6px)}#rk-mini img{display:block;max-width:100%;max-height:min(150px,26vh);object-fit:contain;object-position:50% 100%}
#rk-mini:after{content:none}#rk-pop hr{height:9px;margin:-2px 0 12px;border:0;border-radius:2px;background:linear-gradient(#0000,#0007),url(wood.png) 0 0/900px auto}#rk-pop p{margin:4px 8px 14px;font-size:16px}
#rk-pop footer{display:flex;justify-content:center;gap:8px}#rk-pop footer button{min-height:44px;padding:0 18px;border-radius:22px;background:#f6ead624;white-space:nowrap}#rk-pop footer button:hover{background:#f6ead640}#rk-pop footer .main{background:#f6ead6;color:#2a1a10;font-weight:600}#rk-pop footer .main:hover{background:#fff}
#where #shelf{flex:none}@media(max-width:1100px){#where button.cv{width:47px}#where button.cv img{height:56px}#where #shelf{gap:3px;margin-inline-start:4px}#where #rk-open,#where #rk-all{width:48px;margin-inline-start:0}}
@media(min-width:561px) and (max-width:1000px) and (orientation:portrait){#where{bottom:180px!important;max-width:calc(100vw - 24px)!important}}
@media(prefers-reduced-motion:reduce){#rack,#rack *,#rk-pop,#rk-pop *{animation:none;transition:none}}
`;
const KEY = 'lama-shelf', ONE = 'lama-shelf-one', MAX = 4;      // على الطاولة لين أربع دفاتر عشان ينحطون فوق بعض، والباقي بالرف: المشهد يبقى خفيف
export function makeRack({ books, names, before, put, back }) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  const open = document.createElement('button'); open.id = 'rk-open'; open.title = 'رف الدفاتر'; open.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 19.5h18M5.5 19V6h3.5v13M9 19V4h3.5v15M14 18.6l2.3-12.8 3.3.6L17.4 19"/></svg><b></b>'; before.after(open);
  const all = document.createElement('button'); all.id = 'rk-all'; all.title = 'الكل للرف'; all.setAttribute('aria-label', 'حطي كل الدفاتر بالرف'); all.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20.5h18M12 3v11M7.5 9.8L12 14.3l4.5-4.5M5 16.5h14"/></svg>'; open.after(all);
  const pop = document.createElement('div'); pop.id = 'rk-pop'; pop.hidden = true; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'معاينة الرف'); document.body.append(pop); open.setAttribute('aria-expanded', 'false');
  const el = document.createElement('section'); el.id = 'rack'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'رف الدفاتر');
  el.innerHTML = '<header><h2>رف الدفاتر</h2><button id="rk-x">رجوع للطاولة</button></header><div id="rk-shelf"><div id="rk-books"></div><div id="rk-plank"></div></div><div id="rk-out"></div>'; document.body.append(el);
  const $ = s => el.querySelector(s), on = new Set(), key = i => books[i].id ?? i, live = () => books.filter(b => !b.dead), keep = () => { try { localStorage.setItem(KEY, JSON.stringify([...on].map(key))); } catch {} }, src = (i, big) => books[i].thumb ?? `books/${big ? 'shelf' : 'cover'}_${i}.png`;
  try { for (const k of JSON.parse(localStorage.getItem(KEY)) ?? []) { const i = books.findIndex(b => key(b.i) === k); if (i >= 0) on.add(i); } } catch {}
  // ترتيب طلبته لمى للرف: يطبّق مرة وحدة على كل جهاز، وبعدها الترتيب ترتيب الجهاز
  const SET = { v: '1', on: [0, 2, 3, 4] };
  try { if (localStorage.getItem(KEY + '-set') !== SET.v) { on.clear(); for (const i of SET.on) on.add(i); localStorage.setItem(KEY + '-set', SET.v); localStorage.setItem(KEY, JSON.stringify([...on])); } } catch {}
  const esc = t => String(t).replace(/[<&]/g, c => c === '<' ? '&lt;' : '&amp;');
  // نافذة التأكيد قبل الترحيل
  const box = document.createElement('div'); box.id = 'rk-ask'; box.hidden = true; box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'rk-q'); document.body.append(box);
  const ask = b => { peek(false); box.innerHTML = `<div><img src="${src(b.i)}" alt=""><h3 id="rk-q">هل أنتِ متأكدة؟</h3><p>دفتر ${esc(names[b.i])} بينقفل ويترحّل للمكتبة.</p><button class="main">نعم، للمكتبة</button><button>خليه هنا</button></div>`; const [y, n] = box.querySelectorAll('button'); y.onclick = () => { box.hidden = true; set(b.i, true); }; n.onclick = () => { box.hidden = true; }; box.hidden = false; n.focus({ preventScroll: true }); };
  box.onclick = e => { if (e.target === box) box.hidden = true; };
  const btn = (i, label, big, fn) => { const b = document.createElement('button'); b.title = label; b.setAttribute('aria-label', label); b.innerHTML = `<img src="${src(i, big)}" alt="" draggable="false">`; b.onclick = fn; return b; };
  function draw() {
    open.querySelector('b').textContent = on.size || ''; all.hidden = on.size === live().length; open.setAttribute('aria-label', 'رف الدفاتر، فيه ' + on.size); mini(); if (el.hidden) return;
    $('#rk-books').replaceChildren(...[...on].map(i => btn(i, 'رجّعي دفتر ' + names[i] + ' للطاولة', true, () => { set(i, false); hide(); back(books[i]); })));
    if (!on.size) { const p = document.createElement('p'); p.textContent = 'الرف فاضي. اضغطي على دفتر تحت وينحط هنا.'; $('#rk-books').append(p); }
    const out = live().filter(b => !on.has(b.i)); $('#rk-out').replaceChildren(); if (out.length) { const s = document.createElement('span'); s.textContent = 'على الطاولة'; $('#rk-out').append(s, ...out.map(b => btn(b.i, 'حطي دفتر ' + names[b.i] + ' بالرف', false, () => set(b.i, true)))); }
  }
  // معاينة سريعة فوق الشريط: ضغطة على الغلاف ترجّعه للطاولة
  function mini() {
    if (pop.hidden) return; pop.replaceChildren(); const foot = document.createElement('footer'), act = (t, cls, fn) => { const b = document.createElement('button'); b.textContent = t; b.className = cls; b.onclick = fn; foot.append(b); };
    if (on.size) { const m = document.createElement('div'); m.id = 'rk-mini'; m.append(...[...on].map(i => btn(i, 'رجّعي دفتر ' + names[i] + ' للطاولة', false, () => { set(i, false); if (!on.size) peek(false); }))); pop.append(m, document.createElement('hr')); }
    else { const p = document.createElement('p'); p.textContent = 'الرف فاضي'; pop.append(p); act('الكل للرف', 'main', () => many(true)); }
    act('افتحي الرف', '', () => { peek(false); el.hidden = false; draw(); $('#rk-x').focus({ preventScroll: true }); }); pop.append(foot); aim();
  }
  const aim = () => { const r = open.getBoundingClientRect(), w = pop.offsetWidth / 2 + 12; pop.style.left = Math.max(w, Math.min(innerWidth - w, r.left + r.width / 2)) + 'px'; pop.style.bottom = innerHeight - r.top + 22 + 'px'; };
  function peek(v) { pop.hidden = !v; open.setAttribute('aria-expanded', v); mini(); }
  const many = v => { for (const b of live()) set(b.i, v); };
  all.onclick = () => { many(true); peek(true); };
  addEventListener('pointerdown', e => { if (!pop.hidden && !pop.contains(e.target) && !open.contains(e.target) && !all.contains(e.target)) peek(false); }, true); addEventListener('resize', () => { if (!pop.hidden) aim(); });
  function only(i) { for (const b of live()) if (b.i !== i) set(b.i, true); try { localStorage.setItem(ONE, key(i)); } catch {} }
  function set(i, v) { if (on.has(i) === v) return; if (!v) { const out = live().filter(b => !on.has(b.i)); if (out.length >= MAX) set(out[0].i, true); } v ? on.add(i) : on.delete(i); keep(); put(books[i], v); draw(); }
  const hide = () => { el.hidden = true; open.focus({ preventScroll: true }); };
  open.onclick = () => peek(pop.hidden); $('#rk-x').onclick = hide;
  addEventListener('keydown', e => { if (!box.hidden) { e.stopImmediatePropagation(); if (e.key === 'Escape') box.hidden = true; return; } if (!pop.hidden && e.key === 'Escape') { e.stopImmediatePropagation(); peek(false); open.focus({ preventScroll: true }); return; } if (el.hidden) return; e.stopImmediatePropagation(); if (e.key === 'Escape') { e.preventDefault(); hide(); } }, true);
  const over = (x, y) => { const r = open.getBoundingClientRect(), m = 14; return r.width > 0 && x > r.left - m && x < r.right + m && y > r.top - m && y < r.bottom + m; };
  return { has: i => on.has(i), set, many, peek, ask, over, mark: v => open.classList.toggle('over', v), sync() { draw(); }, drop(i) { on.delete(i); keep(); draw(); }, only, start() { const out = live().filter(b => !on.has(b.i)); let many = 0; try { many = localStorage.getItem(KEY + '-many'); localStorage.setItem(KEY + '-many', 1); } catch {} if (out.length > (many ? MAX : 1)) { let k = null; try { k = localStorage.getItem(ONE); } catch {} const stay = out.find(b => String(key(b.i)) === k) ?? out[0]; for (const b of out.filter(b => b !== stay).slice(many ? MAX - 1 : 0)) on.add(b.i); keep(); } for (const i of on) put(books[i], true); draw(); }, get open() { return !el.hidden; } };
}
