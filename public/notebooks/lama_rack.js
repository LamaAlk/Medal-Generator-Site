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
.studio #where #rk-open{display:none}
@media(prefers-reduced-motion:reduce){#rack,#rack *{animation:none;transition:none}}
`;
const KEY = 'lama-shelf';
export function makeRack({ books, names, before, put, back }) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  const open = document.createElement('button'); open.id = 'rk-open'; open.title = 'رف الدفاتر'; open.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 19.5h18M5.5 19V6h3.5v13M9 19V4h3.5v15M14 18.6l2.3-12.8 3.3.6L17.4 19"/></svg><b></b>'; before.after(open);
  const el = document.createElement('section'); el.id = 'rack'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'رف الدفاتر');
  el.innerHTML = '<header><h2>رف الدفاتر</h2><button id="rk-x">رجوع للطاولة</button></header><div id="rk-shelf"><div id="rk-books"></div><div id="rk-plank"></div></div><div id="rk-out"></div>'; document.body.append(el);
  const $ = s => el.querySelector(s), on = new Set();
  try { for (const i of JSON.parse(localStorage.getItem(KEY)) ?? []) if (books[i]) on.add(i); } catch {}
  const btn = (i, label, big, fn) => { const b = document.createElement('button'); b.title = label; b.setAttribute('aria-label', label); b.innerHTML = `<img src="books/${big ? 'shelf' : 'cover'}_${i}.png" alt="" draggable="false">`; b.onclick = fn; return b; };
  function draw() {
    open.querySelector('b').textContent = on.size || ''; open.setAttribute('aria-label', 'رف الدفاتر، فيه ' + on.size); if (el.hidden) return;
    $('#rk-books').replaceChildren(...[...on].map(i => btn(i, 'رجّعي دفتر ' + names[i] + ' للطاولة', true, () => { set(i, false); hide(); back(books[i]); })));
    if (!on.size) { const p = document.createElement('p'); p.textContent = 'الرف فاضي. اضغطي على دفتر تحت وينحط هنا.'; $('#rk-books').append(p); }
    const out = books.filter(b => !on.has(b.i)); $('#rk-out').replaceChildren(); if (out.length) { const s = document.createElement('span'); s.textContent = 'على الطاولة'; $('#rk-out').append(s, ...out.map(b => btn(b.i, 'حطي دفتر ' + names[b.i] + ' بالرف', false, () => set(b.i, true)))); }
  }
  function set(i, v) { if (on.has(i) === v) return; v ? on.add(i) : on.delete(i); try { localStorage.setItem(KEY, JSON.stringify([...on])); } catch {} put(books[i], v); draw(); }
  const hide = () => { el.hidden = true; open.focus({ preventScroll: true }); };
  open.onclick = () => { el.hidden = false; draw(); $('#rk-x').focus({ preventScroll: true }); }; $('#rk-x').onclick = hide;
  addEventListener('keydown', e => { if (el.hidden) return; e.stopImmediatePropagation(); if (e.key === 'Escape') { e.preventDefault(); hide(); } }, true);
  const over = (x, y) => { const r = open.getBoundingClientRect(), m = 14; return r.width > 0 && x > r.left - m && x < r.right + m && y > r.top - m && y < r.bottom + m; };
  return { has: i => on.has(i), set, over, mark: v => open.classList.toggle('over', v), start() { for (const i of on) put(books[i], true); draw(); }, get open() { return !el.hidden; } };
}
