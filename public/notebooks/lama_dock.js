// أقسام الشريط السفلي (كتاب، قلم، ملاحظات، ملصقات، أدوات): كل قسم يبدّل الشريط الجانبي، وكل زر جانبي يفتح نافذة بتبويبات
import { SETS, fresh, whole, tintsOf, colorUrl } from '../mastoor-full-view/kit.js?v=3';
import { INSIDE, TONES, TONE, TEX, RULES, insideOf } from '../mastoor-full-view/sheet.js?v=12';

const S = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const I = {
  book: 'M12 6c-2-1.500-5-2-8-1.500v14c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500v-14c-3-.5-6 0-8 1.500zM12 6v14',
  pen: 'M4 20l1.200-4.600L16.500 4.100a1.700 1.700 0 0 1 2.400 0l1 1a1.700 1.700 0 0 1 0 2.400L8.600 18.800zM14.300 6.300l3.400 3.400',
  note: 'M5 4h14v10l-6 6H5zM13 20v-6h6M8.500 8.500h7M8.500 11.500h5',
  stick: 'M12 3.500a8.500 8.500 0 1 0 8.500 8.500c-5 0-8.500-3.500-8.500-8.500zM12 3.500c5 .5 8 3.500 8.500 8.500',
  tool: 'M14.500 6.500a4 4 0 0 1 5-1.500l-2.800 2.800.5 2 2 .5 2.800-2.800a4 4 0 0 1-5.500 5L9 20a2 2 0 0 1-3-3l7.500-7.500a4 4 0 0 1 1-3z',
  plus: 'M12 5v14M5 12h14', cover: 'M6 3h12v18H6zM9 3v18', paper: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7', four: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  text: 'M5 6h14M12 6v13', brush: 'M20 4L10 14M10 14c-3 0-3.500 4-6 5 3 1.500 8 .5 8-3z', pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7', frame: 'M4 5h16v14H4zM4 16l5-5 4 4 2.500-2.500L20 17',
  light: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 11c.5.5.8 1 .8 2h5.400c0-1 .3-1.500.8-2A6 6 0 0 0 12 3z', shelf: 'M3 19.500h18M5.500 19V6H9v13M9 19V4h3.500v15M14 18.600l2.300-12.800 3.300.6L17.400 19', list: 'M9.500 6H20M9.500 12H20M9.500 18H20M4.500 6h.01M4.500 12h.01M4.500 18h.01', help: 'M9 9a3 3 0 1 1 4.500 2.600c-1 .6-1.500 1.200-1.500 2.400M12 18h.01', desk: 'M3 9h18M5 9v10M19 9v10',
};
const CSS = `
body #where #mk-new,body #where #bk-edit{display:none}
#where #dk-cats{order:3;display:flex;direction:rtl;gap:2px;flex:none}#where #dk-cats button{width:40px;height:40px;border-radius:20px;color:#2a1a10}#where #dk-cats button[aria-pressed=true]{background:#2a1a10;color:#fff}
#dk-side,#dk-win{position:fixed;z-index:9;background:#fff;color:#2a1a10;direction:rtl}#dk-side[hidden],#dk-win[hidden]{display:none}
#dk-side{left:16px;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:6px;padding:6px;border-radius:28px}
#dk-side button,#dk-win button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;padding:0}
#dk-side button{width:44px;height:44px;border-radius:22px}#dk-side button:hover{background:#2a1a1014}#dk-side button[aria-pressed=true]{background:#2a1a10;color:#fff}
#dk-side svg,#dk-win svg{width:22px;height:22px;display:block;margin:auto;fill:none;stroke:currentColor;stroke-width:1.2;stroke-linecap:round;stroke-linejoin:round}
#dk-win{right:50px;top:12px;bottom:100px;width:330px;max-width:calc(100vw - 90px);border-radius:24px;display:flex;flex-direction:column;gap:10px;padding:14px}
#dk-win header{display:flex;align-items:center;gap:6px}#dk-win header b{flex:1;font-size:17px}#dk-win header button{width:32px;height:32px;border-radius:16px;background:#2a1a100f}
#dk-win nav{display:flex;gap:4px;flex-wrap:wrap}#dk-win nav button{flex:1;min-height:34px;border-radius:17px;background:#2a1a100f;font-size:14px}#dk-win nav button[aria-current]{background:#2a1a10;color:#fff}
#dk-body{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:8px}#dk-body h4{margin:6px 0 0;font-size:14px}#dk-body p{margin:0;font-size:13px;line-height:1.8;color:#2a1a10aa}
#dk-body,#dk-body.split>div{scrollbar-width:none;overscroll-behavior:contain}#dk-body::-webkit-scrollbar,#dk-body.split>div::-webkit-scrollbar{display:none}
#dk-body .g{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}#dk-body .g button{display:flex;flex-direction:column;align-items:center;gap:4px;font-size:12px;line-height:1.35;border-radius:14px;padding:4px}#dk-body .g button[aria-checked=true]{background:#2a1a10;color:#fff}
#dk-body .g i{width:100%;aspect-ratio:1;border-radius:12px;background:#2a1a100f center/cover}
#dk-body .t{display:flex;flex-wrap:wrap;gap:8px;padding:5px}#dk-body .t button{padding:8px 14px;border:0;border-radius:16px;background:#f1f1f3;font:inherit;cursor:pointer}#dk-body .t button[aria-checked=true]{background:#1d1d1f;color:#fff}#dk-body .c{display:flex;flex-wrap:wrap;gap:8px;padding:5px}#dk-body .c button{width:34px;height:34px;border-radius:17px}#dk-body .c button[aria-checked=true]{transform:scale(1.22);box-shadow:0 3px 8px #0006}
#dk-body .r{display:flex;gap:6px;flex-wrap:wrap}#dk-body .r button,#dk-body .wide{min-height:38px;padding:0 14px;border-radius:19px;background:#2a1a100f;font-size:14px}#dk-body .r button[aria-checked=true],#dk-body .wide{background:#2a1a10;color:#fff}
#dk-body label{display:grid;grid-template-columns:70px 1fr;align-items:center;gap:8px;font-size:13px}#dk-body input{width:100%;accent-color:#2a1a10}#dk-body label.k{display:flex;justify-content:space-between}#dk-body label.k input{width:20px;height:20px}
#dk-body.split{overflow:hidden}#dk-body.split>div{flex:1 1 0;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:8px}#dk-body.split>div+div{background:#2a1a1008;border-radius:18px;padding:8px}#dk-body.split .g i{aspect-ratio:4/5}#dk-body.split.paper>div:first-child{flex:1.6 1 0}#dk-body.split:not(.paper)>div+div{flex:1.5 1 0}#dk-body .g.five{grid-template-columns:repeat(5,1fr);gap:6px}#dk-body .g.five button{padding:3px}#dk-body .g.five i{aspect-ratio:1}#dk-body.split .g.five i{aspect-ratio:1}
.studio #dk-side,.studio #dk-win,body.making #dk-side,body.making #dk-win,body.face #dk-side,body.face #dk-win,body.editing #dk-side,body.editing #dk-win{display:none}
@media(max-width:680px){#dk-win{right:8px;left:72px;width:auto;top:45%;bottom:226px}#dk-side{left:8px}}
`;

import { SHAPES, FINISHES } from './lama_clip3d.js?v=1';
export function makeDock({ books, maker, rack, focus, edit, busy, croco, clip3d, unpicked, board }) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  const $ = id => document.getElementById(id), el = (tag, id) => { const e = document.createElement(tag); e.id = id; return e; };
  const cats = el('div', 'dk-cats'), side = el('div', 'dk-side'), win = el('div', 'dk-win'); side.hidden = win.hidden = true; $('where').append(cats); document.body.append(side, win);
  let cat = 0, item = null, tab = 0, chosen = null, sel = null;      // sel: الدفتر المحدد على الطاولة
  // الدفتر اللي نعدّله: من صنع لمى فقط (الدفاتر الأساسية خاماتها ثابتة)
  const mine = () => books.filter(b => !b.dead && b.rec && !rack.has(b.i)), book = () => { const L = mine(); if (sel && !sel.dead) return L.includes(sel) ? sel : null; return L.find(b => b.want) ?? (L.includes(focus()) ? focus() : null) ?? (L.includes(chosen) ? chosen : L.at(-1)) ?? null; };
  const click = id => () => $(id)?.click();
  const newBook = async () => { busy('أجهّز دفترك الجديد…'); try { chosen = await maker.newBook(); busy(); } catch (e) { console.warn(e); busy('ما قدرت أضيف الدفتر'); setTimeout(() => busy(), 2600); } draw(); };

  // ---------- أجزاء النافذة ----------
  const pick = (cur, list, set, cls = 'g') => { const d = document.createElement('div'); d.className = cls; const tiles = cls.startsWith('g'); for (const [v, name, pic, color] of list) { const q = document.createElement('button'); q.setAttribute('role', 'radio'); q.setAttribute('aria-checked', cur === v); q.title = name; if (tiles) { const im = document.createElement('i'); if (pic) im.style.backgroundImage = `url("${pic}")`; if (color) im.style.backgroundColor = color; q.append(im); q.setAttribute('aria-label', name); } else if (cls === 'c') q.style.background = color; else q.textContent = name; q.onclick = () => set(v); d.append(q); } return d; };
  const tile = d => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40' fill='none' stroke='#6d5a45' stroke-width='1' stroke-linecap='round'>${d}</svg>`), PAGE = '#f4ecda';
  const path = d => `<path d='${d}'/>`, RL = { lines: path('M7 12H33M7 20H33M7 28H33'), dots: `<path stroke-width='2.4' d='${[10, 20, 30].flatMap(y => [10, 20, 30].map(x => `M${x} ${y}h.01`)).join('')}'/>`, grid: path('M7 13H33M7 20H33M7 27H33M13 7V33M20 7V33M27 7V33'), plain: '', table: path('M6 11H34M6 19H34M6 27H34M16 11V34M26 11V34') };
  const ruled = list => list.map(([k, n]) => [k, n, tile(RL[k] ?? ''), PAGE]);
  const box = (x, y, w, h) => `<rect x='${x}' y='${y}' width='${w}' height='${h}' rx='2' fill='${PAGE}'/>`;
  const SHAPE = [[true, 'مربعة', tile(box(8, 8, 24, 24))], [false, 'مستطيلة', tile(box(11, 4, 18, 32))]];
  const flap = d => `<path d='${d}' fill='#b9a585' stroke='none'/>`, FOLD = [['', 'بدون', ''], ['r', 'يمين', 'M32 22L32 32L22 32Z'], ['l', 'يسار', 'M8 22L8 32L18 32Z'], ['t', 'فوق', 'M22 8L32 8L32 18Z'], ['b', 'السفلي', 'M8 25H32V32H8Z']].map(([k, n, d]) => [k, n, tile(box(8, 8, 24, 24) + (d ? flap(d) : ''))]);
  const head = t => Object.assign(document.createElement('h4'), { textContent: t }), text = t => Object.assign(document.createElement('p'), { textContent: t });
  const btn = (t, f) => Object.assign(document.createElement('button'), { textContent: t, className: 'wide', onclick: f });
  const range = (name, v, a, b, step, set) => { const l = document.createElement('label'), i = Object.assign(document.createElement('input'), { type: 'range', min: a, max: b, step }); i.value = v; i.onchange = () => set(+i.value); l.append(name, i); return l; };
  const apply = fn => { const b = book(); if (!b) return; maker.setCfg(b, fn); draw(); };
  const editor = (note) => [text(note), btn('افتحي صفحة التحرير', edit)];
  const soon = L => [...L.map(t => text('• ' + t)), text('قريبًا — لسه ما انبنت.')];
  const img = n => `books/make/${n}.png`;
  const face = c => [head('إطارات الصور على الغلاف'), pick(c.face, [['none', 'بدون'], ['paper', 'ورقة', img('face_paper')], ['both', 'ورقة وصورة', img('face_both')], ['tape', 'صورة كبيرة', img('face_tape')]], v => apply(q => { q.face = v; }))];
  const clips = c => [head('شكل المشبك'), pick(clip3d.shape, SHAPES, v => { clip3d.setShape(v); clip3d.swap(books); draw(); }, 't'), head('لون المعدن'), pick(clip3d.fin, FINISHES.map(([v, n, col]) => [v, n, null, col]), v => { clip3d.setFin(v); draw(); }, 'c'), ...(c ? [head('على دفترك'), pick(c.clip === 'none' ? 'none' : 'brass', [['brass', 'بمشبك', img('clip_brass')], ['none', 'بدون']], v => apply(q => { q.clip = v; }))] : []), text('الدبابيس تنحط على السبورة من صفحة التحرير.')];

  // ---------- الغلاف ----------
  const tuning = async p => { busy('أعدّل الخامة…'); try { await p; busy(); } catch (e) { console.warn(e); busy('ما قدرت أعدّل الخامة'); setTimeout(() => busy(), 2600); } draw(); };
  // نوع الجلد فوق، وتحته ألوانه وتعديلاته (نفسها لكل الأنواع)
  const TYPES = [['croco', 'جلد التمساح'], ['ostrich', 'جلد النعام'], ['j1', 'ديب براون'], ['shader', 'بني سادة']], ORIG = { croco: '#151517', ostrich: '#95676d', j1: '#2a1a10', shader: '#25120c' };
  // الإعدادات للدفتر المحدد بس؛ لو ما حددتي شي: دفترك، وإلا أول دفتر على الطاولة
  const target = () => (sel && !sel.dead && !rack.has(sel.i) ? sel : null) ?? book() ?? books.find(b => !b.dead && !rack.has(b.i) && b.group.visible) ?? null;
  // الحجم: يسار الشريط = الحجم الفعلي، ويمينه أصغر بـ 30%
  const sizeRange = (z, set) => { const l = range('حجم الخامة والألفا', 1.7 - Math.min(1, Math.max(.7, z)), .7, 1, .01, v => set(+(1.7 - v).toFixed(2))); l.querySelector('input').dir = 'ltr'; return l; };
  const leather = () => { const b = target(); if (!b) return []; const q = croco.state(b), k = q.skin, worn = !!b.rec?.cfg.kit, own = fn => maker.setCfg(b, fn);
    const put = patch => { if (worn) own(c => { c.kit = null; }); tuning(croco.set(b, patch)); }, r = (n, key, lo, hi) => range(n, q[key], lo, hi, .05, v => put({ [key]: v }));
    return [head('نوع الجلد'), pick(worn ? null : k, TYPES.map(([v, n]) => [v, n, img('skin_' + v)]), v => { if (b.rec) { own(c => { c.skin = v; c.kit = null; }); draw(); } else tuning(croco.set(b, { skin: v })); }),
      head('لون ' + TYPES.find(t => t[0] === k)[1]), pick(worn ? null : q.name, croco.list(k).map(([v, n, h]) => [v, n, null, h?.[1] ?? ORIG[k]]), v => put({ name: v }), 'c'),
      ...(worn ? [] : [r('إضاءة اللون', 'l', .4, 4), r('الإشباع', 's', 0, 2), sizeRange(q.z, v => put({ z: v })), btn('رجّعي الأصل', () => tuning(croco.reset(b)))])]; };
  const kitOf = c => whole(c.kit ?? fresh()), setKit = f => apply(q => { const k = whole(q.kit ?? fresh()); f(k); q.kit = k; });
  const outer = c => { const k = c.kit && kitOf(c), set = k?.set ?? 'l1';
    const L = [...leather(), head('الخامات الجاهزة'), pick(k ? k.set : null, Object.entries(SETS).map(([id, s]) => [id, s.name, colorUrl(fresh(id, 1))]), v => setKit(q => { q.set = v; q.c = 1; })),
      head('لون الخامة'), pick(k?.c, tintsOf(set).map((n, i) => [i + 1, n, null, SETS[set].hex[i]]).filter(q => q[3]), v => setKit(q => { q.set = set; q.c = v; }), 'c')];
    if (k) L.push(head('تعديل اللون'), range('إضاءة اللون', k.M.l, .4, 1.8, .05, v => setKit(q => { q.M.l = v; })), range('الإشباع', k.M.s, 0, 2, .05, v => setKit(q => { q.M.s = v; })), range('الحرارة', k.M.t, -1, 1, .05, v => setKit(q => { q.M.t = v; })), sizeRange(k.M.z, v => setKit(q => { q.M.z = q.A.z = v; })));
    return L; };
  const inner = c => { if (!c.kit) return [text('بطانة الداخل تتلوّن مع الخامات الجاهزة. اختاري خامة من «خارجي» أول.')]; const k = kitOf(c), src = k.L.src, set = v => setKit(q => { q.L.src = v; });
    const same = document.createElement('label'), i = Object.assign(document.createElement('input'), { type: 'checkbox', checked: src === 'same' }); same.className = 'k'; same.append('انسخي الغلاف الخارجي للداخل', i); i.onchange = () => set(i.checked ? 'same' : 'own');
    return [same, head('أو خامة ثانية'), pick(src, [['own', 'أصل الدفتر'], ['black', 'أسود'], ['stone', 'حجر وردي'], ['ostrich', 'نعام وردي']], set, 'r'), head('جلد ملوّن'), pick(src, SETS.l1.hex.map((h, n) => ['t' + (n + 1), 'جلد ' + tintsOf('l1')[n], null, h]), set, 'c'), text('خامة الشامواه لسه ما هي موجودة.')]; };
  // ---------- الورق ----------
  const toneTab = c => [pick(insideOf(c).tone, Object.entries(TONES).filter(([k]) => TONE[k]).map(([k, n]) => [k, n, TEX.includes(k) ? `../mastoor-full-view/lib/paper_${k}.png` : null, TONE[k]]), v => apply(q => { q.tone = v; })), text('افتحي الدفتر تشوفين الورق.')];
  const ruleTab = c => [pick(insideOf(c).rule, ruled(Object.entries(RULES)), v => apply(q => { q.rule = v; }), 'g five'), text('افتحي الدفتر تشوفين التسطير.')];
  const ruleSet = c => { const o = insideOf(c), set = k => v => apply(q => { q[k] = v; });
    return [range('السُمك', o.lw, .08, .8, .02, set('lw')), range('التباعد', o.gap, 4, 12, .25, set('gap')), range('الشفافية', o.la, .1, 1, .02, set('la')), head('اللون'), pick(o.lc, [['', 'لون الورق', null, '#8d7f6b'], ...['#2a1a10', '#5b2927', '#d76489', '#3d6b8f', '#4f7a55', '#9a9a9a'].map(h => [h, h, null, h])], set('lc'), 'c'), btn('رجّعي الأصل', () => apply(q => { for (const k of ['lw', 'gap', 'la', 'lc']) q[k] = INSIDE[k]; }))]; };

  // نافذة الورق نصّين: فوق أنواع الورق، وتحت الخامة والتسطير
  const NOTE = { c: '#f1e8d2', tx: '', sq: true, fold: null, rl: 'plain' }; try { Object.assign(NOTE, JSON.parse(localStorage.getItem('lama-room-note'))); } catch {}
  const note = o => { Object.assign(NOTE, o); try { localStorage.setItem('lama-room-note', JSON.stringify(NOTE)); } catch {} draw(); };
  const texUrl = k => TEX.includes(k) ? `../mastoor-full-view/lib/t/paper_${k}.png` : null;
  // أنواع الورق ظاهرة دايم: لو ما فيه دفتر من صنعك ينضاف واحد أول ما تختارين
  const onPaper = async fn => { if (!book()) { if (sel) { sel = null; unpicked(); } await newBook(); } apply(fn); };
  const paperTab = c => { const o = insideOf(c ?? {});
    return [[...(c ? [] : [text('أول ما تختارين ورق ينضاف لك دفتر من صنعك بهذا الورق.')]), pick(c ? o.tone : null, Object.entries(TONES).map(([k, n]) => [k, n, texUrl(k), TONE[k] ?? '#efe4c9']), v => onPaper(q => { q.tone = v; }))],
      [head('التسطير'), pick(c ? o.rule : null, ruled(Object.entries(RULES)), v => onPaper(q => { q.rule = v; }), 'g five'), ...(c ? ruleSet(c) : [])]]; };
  const noteTab = () => [[head('الخامة'), pick(NOTE.tx, [['', 'سادة', null, NOTE.c], ...Object.entries(TONES).map(([k, n]) => [k, n, texUrl(k), TONE[k] ?? '#efe4c9'])], v => note({ tx: v })), head('اللون'), pick(NOTE.tx ? null : NOTE.c, ['#f1e8d2', '#f2d583', '#eba765', '#e79c8d', '#d3b4d2', '#b6cd9f', '#a7c6d6', '#fbfaf6'].map(h => [h, h, null, h]), v => note({ c: v, tx: '' }), 'c')],
    [head('الشكل'), pick(NOTE.sq, SHAPE, v => note({ sq: v }), 'g five'), head('الطيّة'), pick(NOTE.fold?.s ?? '', FOLD, v => note({ fold: v ? { s: v, a: NOTE.fold?.a ?? 20 } : null }), 'g five'),
      ...(NOTE.fold ? [pick(NOTE.fold.a, [[10, '10°'], [20, '20°'], [30, '30°']], v => note({ fold: { s: NOTE.fold.s, a: v } }), 'r')] : []), head('التسطير'), pick(NOTE.rl, ruled([['plain', 'سادة'], ...Object.entries(RULES).filter(([k]) => ['lines', 'dots', 'grid'].includes(k))]), v => note({ rl: v }), 'g five'), btn('أضيفيها على السبورة', () => board().addNote(NOTE))]];
  const PAPER_TABS = [['ورق', paperTab], ['ورق ملاحظات', noteTab]];

  // ---------- الأقسام ----------
  const CATS = [
    ['كتاب', 'book', [
      { name: 'دفتر جديد', icon: 'plus', run: newBook },
      { name: 'الغلاف', icon: 'cover', tabs: [['خارجي', outer], ['داخلي', inner]] },
      { name: 'الورق', icon: 'paper', split: 1, tabs: PAPER_TABS },
      { name: 'المخططات التفاعلية', icon: 'four', free: 1, tabs: [['أساسي', () => soon(['التقويم', 'تشيك ليست بمدة تاريخ', 'داشبورد الدفتر', 'جدول مستويات تقييمية'])], ['إضافي', () => soon(['عجلة الصحة النفسية', 'باقي العجلات'])]] }]],
    ['قلم', 'pen', [
      { name: 'إضافة نص', icon: 'text', free: 1, tabs: [['النص', () => editor('النص ينكتب على الصفحة من صفحة التحرير.')]] },
      { name: 'الأقلام', icon: 'pen', free: 1, tabs: [['الأقلام', () => editor('أنواع الأقلام كلها داخل صفحة التحرير.')]] },
      { name: 'الفرش', icon: 'brush', free: 1, tabs: [['الفرش', () => editor('الفرش داخل صفحة التحرير.')]] }]],
    ['ملاحظات', 'note', [
      { name: 'ورق الملاحظات', icon: 'note', split: 1, at: 1, tabs: PAPER_TABS },
      { name: 'الورق', icon: 'paper', split: 1, tabs: PAPER_TABS },
      { name: 'دبابيس ومشابك', icon: 'pin', tabs: [['دبابيس ومشابك', clips]] }]],
    ['ملصقات', 'stick', [
      { name: 'إطارات الصور', icon: 'frame', tabs: [['إطارات', face]] },
      { name: 'الملصقات', icon: 'stick', tabs: [
        ['ميداليات', c => [pick(c.medal, [['none', 'بدون'], ['falcon', 'الصقر', img('medal_falcon')], ['knight', 'الفارس', img('medal_knight')], ['horse', 'الخيل', img('medal_horse')]], v => apply(q => { q.medal = v; }))]],
        ['زينة الحزام', c => [head('نوع الحزام'), pick(c.belt, [['none', 'بدون'], ['rope', 'خيط', img('belt_rope')], ['rope2', 'خيطين', img('belt_rope2')], ['strap', 'حزام جلد', img('belt_strap')]], v => apply(q => { q.belt = v; })), head('الزينة (تحتاج حزام)'), pick(c.charm, [['none', 'بدون'], ['palm', 'نخلة', img('charm_palm')], ['swords', 'نخلة وسيفين', img('charm_swords')], ['both', 'الاثنين', img('charm_both')]], v => apply(q => { q.charm = v; if (v !== 'none' && q.belt === 'none') q.belt = 'rope'; }))]]] },
      { name: 'دبابيس ومشابك', icon: 'pin', tabs: [['دبابيس ومشابك', clips]] }]],
    ['أدوات', 'tool', [
      { name: 'الإضاءة', icon: 'light', run: click('open-studio') }, { name: 'المكتبة', icon: 'shelf', run: click('rk-open') }, { name: 'داخل المشهد', icon: 'list', run: click('rk-scene') },
      { name: 'الطاولة كاملة', icon: 'desk', run: click('whole') }, { name: 'التعليمات', icon: 'help', run: click('map') }]],
  ];

  const button = (name, icon, on, f) => { const q = document.createElement('button'); q.title = name; q.setAttribute('aria-label', name); q.setAttribute('aria-pressed', on); q.innerHTML = S(I[icon]); q.onclick = f; return q; };
  function draw() {
    cats.replaceChildren(...CATS.map(([n, ic], i) => button(n, ic, cat === i, () => { cat = i; item = null; tab = 0; draw(); })));
    side.hidden = cat === null; side.replaceChildren(...(CATS[cat]?.[2] ?? []).map((t, i) => button(t.name, t.icon, item === i, () => { if (t.run) { item = null; draw(); return t.run(); } item = item === i ? null : i; tab = t.at ?? 0; draw(); })));
    const t = CATS[cat]?.[2][item]; win.hidden = !t; if (!t) return;
    const keepAt = [...(win.querySelector('#dk-body.split')?.children ?? [])].map(d => d.scrollTop), old = win.querySelector('#dk-body'), top = old && win.dataset.at === `${cat}.${item}.${tab}` ? old.scrollTop : 0; win.dataset.at = `${cat}.${item}.${tab}`;
    const b = book(), h = document.createElement('header'), nav = document.createElement('nav'), body = el('div', 'dk-body'), L = mine();
    h.append(Object.assign(document.createElement('b'), { textContent: t.free || !b ? t.name : `${t.name} · ${b.rec.name}` }));
    if (!t.free && L.length > 1) h.append(btnIcon('دفتر ثاني', 'M9 6l6 6-6 6', () => { chosen = L[(L.indexOf(b) + 1) % L.length]; sel = null; unpicked(); draw(); }));
    h.append(btnIcon('إغلاق', 'M7 7l10 10M17 7L7 17', () => { item = null; clear(); }));
    if (t.tabs.length > 1) t.tabs.forEach(([n], i) => { const q = Object.assign(document.createElement('button'), { textContent: n, onclick: () => { tab = i; draw(); } }); if (i === tab) q.setAttribute('aria-current', 'true'); nav.append(q); });
    if (t.split) { body.className = tab === 1 ? 'split' : 'split paper'; const half = L => { const d = document.createElement('div'); d.append(...L); return d; }; body.append(...(tab === 1 ? noteTab() : paperTab(b?.rec.cfg)).map(half)); }
    else body.append(...(t.free ? t.tabs[tab][1]() : b ? t.tabs[tab][1](b.rec.cfg) : [...(t.name === 'الغلاف' ? leather() : t.name === 'دبابيس ومشابك' ? clips() : []), ...(sel || t.name === 'الغلاف' ? [] : [text('التعديل على دفتر من صنعك. أضيفي دفتر جديد أول.')]), btn('+ دفتر جديد', newBook)]));
    win.replaceChildren(h, nav, body); body.scrollTop = top; if (t.split) [...body.children].forEach((d, i) => { d.scrollTop = keepAt[i] ?? 0; });
  }
  const btnIcon = (name, d, f) => { const q = document.createElement('button'); q.title = name; q.setAttribute('aria-label', name); q.innerHTML = S(d); q.onclick = f; return q; };
  // التحديد من الطاولة: تنفتح النافذة على الغلاف (أو على اللي مختار من الشريط الجانبي)
  function select(b) { sel = b; if (cat === null || cat === 4 || cat === 1) { cat = 0; item = null; } item ??= [1, 0, 2, 0][cat]; tab = 0; draw(); }
  function clear() { sel = null; item = null; unpicked(); draw(); }
  draw();
  return { select, clear };
}
