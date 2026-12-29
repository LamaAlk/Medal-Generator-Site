// أنماط جاهزة للإضاءة: عشر استجابات للعناصر، وعشر استديوهات، وإعدادات لمى السابقة كما كانت
//                     يبدأ الظل، يكتمل، أغمق ظل، أقوى نور، اللمعان
const e = (id, name, a, b, lo, hi, gloss, cast = 1, recv = 1) => ({ id, name, c: { on: 1, a, b, lo, hi, gloss, cast, recv } });
export const RESPONSE = [
  e('matte', 'مطفي ناعم', 5, 110, 10, 92, 40), e('warm', 'جلد طبيعي', 12, 100, 5, 108, 120), e('polish', 'لامع مصقول', 8, 94, 3, 104, 260), e('velvet', 'مخملي', 25, 150, 22, 82, 25), e('metal', 'معدني', 18, 74, 2, 140, 400),
  e('soft', 'ظل طويل ناعم', 0, 165, 8, 106, 90), e('hard', 'ظل حاد', 52, 66, 12, 100, 70), e('drama', 'درامي', 5, 72, 0, 128, 130), e('glow', 'مضيء بلا ظل', 60, 180, 68, 104, 60, 1, 0), e('dim', 'خافت', 8, 105, 4, 46, 55)];

// E: قوة الضوء على سطح الطاولة. الشدة تنحسب من البُعد، فالأماكن تتغير والسطوع ثابت
const lamp = (id, name, pos, aim, E, color, src, o = {}) => { const d2 = pos.reduce((t, v, i) => t + (v - aim[i]) ** 2, 0); return { id, name, on: 1, color, pos, aim, type: 'spot', full: 1, panel: 1, soft: 100, blur: 12, angle: 58, shadow: 1, where: 'all', src, power: +(E * d2).toFixed(2), ...o }; };
const S = (id, name, lights, sky, ambient, exposure, bounce) => ({ id, name, s: { lights, sky: { type: 'blender', power: sky }, ambient, exposure, master: 100, bounce } });
const WARM = { color: '#ffedd3', ground: '#e0bc91' }, COOL = { color: '#dfeaff', ground: '#9aa7bd' };
// استديوهات منقولة من إضافة بلندر LightForge Studio Free (رخصة GPL-3.0): github.com/HoltrixStudios/lightforge-studio-free
// الصف: [الاسم، الاستدارة، الارتفاع، البعد، عرض المصدر، طوله، القوة، انتشار الشعاع، اللون الخطي] بأرقام الإضافة نفسها
const BEAM = [[30, 11], [38, 7.6], [52, 3.4], [65, 2.1], [90, 1.2], [120, .65], [180, .3]];
const beam = d => { let i = 1; while (i < BEAM.length - 1 && d > BEAM[i][0]) i++; const [a, x] = BEAM[i - 1], [b, y] = BEAM[i]; return x + (y - x) * Math.min(1, Math.max(0, (d - a) / (b - a))); };
const hex = c => '#' + c.map(v => Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055)).toString(16).padStart(2, '0')).join('');
const SPAN = 1.5, AIM = [.1, 0, 0];
// key = قوة المفتاح على الطاولة؛ الباقي يتبعه بنفس نسب الإضافة. والمفتاح وحده يرمي ظل عشان السرعة
const forge = (rows, key) => { const g = r => r[6] * beam(r[7]) / r[3] ** 2; return rows.map((r, i) => { const [name, az, el, dist, sx, sy, , , col] = r, a = az * Math.PI / 180, h = el * Math.PI / 180, R = dist * SPAN;
  const pos = [AIM[0] + R * Math.sin(a) * Math.cos(h), AIM[1] + R * Math.sin(h), AIM[2] + R * Math.cos(a) * Math.cos(h)].map(v => +v.toFixed(3));
  return lamp(i + 1, name, pos, AIM, key * g(r) / g(rows[0]), hex(col), +(Math.sqrt(sx * sy) * SPAN).toFixed(2), { angle: 39, shadow: i ? 0 : 1 }); }); };
const LUXURY = [['المفتاح الشريطي', -42, 40, 2.3, 1.05, 2.6, 62, 70, [1, .98, .95]], ['حافة باردة', 132, 22, 2.2, .62, 2.05, 74, 55, [.76, .89, 1]], ['شريط علوي', 12, 76, 2.4, 1.65, .35, 38, 70, [1, .97, .92]], ['لمسة خلفية', -135, 16, 2.5, .6, 1.6, 24, 60, [1, .86, .68]]];
const CLEAN = [['الصندوق الرئيسي', 55, 32, 2.6, 1.95, 1.65, 64, 125, [1, .99, .98]], ['صندوق التعبئة', -64, 46, 2.5, 1, 1.4, 8, 95, [.96, .98, 1]], ['من فوق', 0, 82, 2.6, 2.2, 2.2, 2, 130, [1, 1, 1]], ['حافة', 150, 28, 2.4, .5, 1.8, 2, 75, [1, 1, 1]]];
const SUN = [['الشمس', -88, 24, 2.6, .45, .45, 84, 45, [1, .78, .48]], ['تعبئة السماء', 116, 30, 2.7, 1.8, 2.2, 7, 125, [.72, .86, 1]], ['حافة دافية', 150, 20, 2.3, .6, 1.8, 45, 60, [1, .8, .52]], ['ارتداد واطي', -18, 24, 2.8, 1.2, 3, 2, 110, [1, .86, .7]]];
export const STUDIOS = [
  S('morning', 'نافذة الصباح', [lamp(1, 'النافذة', [-2.5, 1.45, .5], [.1, 0, 0], 8.2, '#fff4e4', .42), lamp(2, 'تعبئة', [2.4, 1.8, 1.8], [.3, .1, 0], .5, '#dfeaff', 2.4, { shadow: 0 })], 16, 10, 100, WARM),
  S('golden', 'ساعة الغروب', [lamp(1, 'الشمس', [2.9, .95, 1.1], [.1, 0, 0], 8.4, '#ffcb9c', .28), lamp(2, 'السماء', [-2, 2.2, 1.4], [.1, 0, 0], .5, '#b9c8ff', 2.4, { shadow: 0 })], 8, 6, 100, { color: '#ffd9ae', ground: '#c98f5c' }),
  S('softbox', 'سوفت بوكس', [lamp(1, 'الصندوق اليسار', [-1.5, 1.9, 1.3], [.1, 0, 0], 2.3, '#ffffff', 1.9), lamp(2, 'الصندوق اليمين', [1.8, 1.9, 1.3], [.1, 0, 0], 1.5, '#ffffff', 1.9)], 14, 12, 100, { color: '#ffffff', ground: '#cfc6ba' }),
  S('flatlay', 'تصوير من فوق', [lamp(1, 'فوق الطاولة', [.1, 2.35, .35], [.1, 0, 0], 4.3, '#ffffff', 1.3), lamp(2, 'تعبئة', [-2.2, 1.6, 1.6], [.1, .1, 0], .5, '#eef3ff', 2.4, { shadow: 0 })], 18, 14, 100, WARM),
  S('rembrandt', 'رمبرانت', [lamp(1, 'المفتاح', [-1.35, 1.35, .95], [.12, 0, .05], 4.8, '#ffe2bd', .35, { angle: 34 }), lamp(2, 'لمسة', [2.4, 1.4, 1.2], [.3, .1, 0], .14, '#cbd8ff', 2, { shadow: 0 })], 3, 2, 100, WARM),
  S('night', 'سهرة المكتب', [lamp(1, 'دائرة دافية', [.35, 1.5, .35], [.12, 0, .06], 3.6, '#ffd6a8', .16, { angle: 21, panel: 0, soft: 95, full: 0, src: undefined, blur: 14 }), lamp(2, 'ليل', [-2.4, 2, 1.2], [.1, 0, 0], .28, '#8fa8e8', 2, { shadow: 0 })], 3, 2, 100, { color: '#ffd9ae', ground: '#7a5a3c' }),
  S('candle', 'ضوء الشموع', [lamp(1, 'شمعة', [-.42, .5, .42], [.1, 0, 0], 2.1, '#ffbd85', .1, { type: 'point', full: 0, src: undefined, blur: 9 }), lamp(2, 'شمعة ثانية', [.78, .46, .4], [.1, 0, 0], 1.2, '#ffc28e', .1, { type: 'point', full: 0, src: undefined, shadow: 0 })], 2.5, 3, 100, { color: '#ffb877', ground: '#6b4426' }),
  S('moon', 'ضوء القمر', [lamp(1, 'القمر', [-2.1, 2.1, .4], [.1, 0, 0], 3.7, '#a9c4ff', .3), lamp(2, 'دفا بعيد', [2.3, .9, 1.4], [.5, .1, 0], .3, '#ffb27a', 1.6, { shadow: 0 })], 4, 3, 100, COOL),
  S('rose', 'وردي حالم', [lamp(1, 'وردي', [-1.7, 1.9, 1.2], [.1, 0, 0], 2.9, '#ffd3dd', 1.7), lamp(2, 'ليلكي', [2.1, 1.7, 1.2], [.2, 0, 0], 1.1, '#d9c9ff', 1.9)], 13, 10, 100, { color: '#ffdbe6', ground: '#d8a8b4' }),
  S('cinema', 'سينما', [lamp(1, 'برتقالي', [2, 1.25, .9], [.1, 0, 0], 4.8, '#ffc08e', .5), lamp(2, 'أزرق', [-2.1, 1.7, 1.1], [0, 0, 0], 2.6, '#5cbce0', 1.1)], 4, 4, 100, { color: '#ffd1a6', ground: '#4d7080' }),
  S('lfwatch', 'ساعة فاخرة', forge(LUXURY, 24), 8, 6, 100, COOL),
  S('lfad', 'إعلان تجاري أنيق', forge(CLEAN, 34), 22, 14, 100, { color: '#ffffff', ground: '#cfc6ba' }),
  S('lfsun', 'شمس الساعة الذهبية', forge(SUN, 40), 7, 5, 100, { color: '#ffd9ae', ground: '#c98f5c' })];

// اللي انحفظ من قبل ونُشر، بأرقامه نفسها
const key = p => ({ id: 1, name: 'ضوء الظل الطويل', on: 1, color: '#fff5e6', pos: [-3.2, 1.15, 1.6], shadow: 1, where: 'all', full: 1, type: 'spot', power: p, aim: [-1.0712, .385, .5356], angle: 39, soft: 100, panel: 1, src: 1.65, blur: 30 }), fill = p => ({ id: 2, name: 'ضوء التعبئة', on: 1, color: '#e5efff', pos: [2.8, 2.2, 1.8], shadow: 0, where: 'all', full: 1, type: 'spot', power: p, aim: [1.0456, .8215, .6722], angle: 80, soft: 100, panel: 1, src: 2.8, blur: 16.2 }), right = p => ({ id: 3, name: 'لمبة اليمين', on: 1, color: '#ffe9cf', pos: [2.4, 1.5, 1.5], shadow: 0, where: 'all', type: 'spot', power: p, aim: [.5, .1, 0], angle: 45, soft: 100, panel: 1, blur: 8, key: 'right' });
const P = (id, name, lights, power, ambient) => ({ id, name, past: 1, s: { lights, sky: { type: 'blender', power }, ambient, exposure: 100, master: 100, bounce: WARM } });
export const PAST = [
  P('p5', 'إضاءتك قبل التعديل', [key(54.53), fill(.507), right(9.1)], 11, 6.18),
  P('p4', 'إضاءتك 25 ديسمبر', [key(54.53), fill(.507), { ...right(8.5), pos: [2.28, 1.5, -.27] }], 11, 6.18),
  P('p3', 'لمبة اليمين القوية', [key(119.791), fill(1.114), right(20)], 11, 6.18),
  P('p2', 'نصف الإضاءة', [key(119.791), fill(1.114)], 11, 6.18),
  P('p1', 'أول إضاءة من بلندر', [key(239.583), fill(2.228)], 22, 12.35)];
