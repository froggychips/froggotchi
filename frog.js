// Рисует лягушку на canvas. Координаты — в условной сетке 100×100,
// масштабируется под любой размер (иконка 16px, попап 200px).
//
// face:
//   lid       0..1   насколько прикрыты глаза (0 — открыты, 1 — закрыты)
//   brow     -1..1   брови: >0 — домиком (грусть/тревога), <0 — сдвинуты (злость)
//   mouth    -1..1   рот: <0 — грустный, >0 — ухмылка
//   mouthOpen 0..1   открытый рот (ест)
//   look     -1..1   куда смотрят зрачки по горизонтали
//   breath    0..1   фаза «дыхания» (лёгкое сплющивание; у головастика — виляние хвостом)
//   joy       0..1   >0.5 — зажмурилась от удовольствия (глаза ^ ^)
//   shiftX           сдвиг по горизонтали (мотает головой)
//   tongue    0..1   язык: 0 — во рту, 1 — выстрелил почти в правый верхний угол
//   yawn      0..1   зевок (рот вертикальным овалом, глаза прищурены)
//   hat       null | 'hat' | 'crown' — головной убор между бугорками глаз
//   glasses   bool   круглые очки
//   shades    bool   тёмные очки (загорает); поверх своих, если есть
//   stage     'tadpole' | 'froglet' | 'adult' — стадия роста
//   scarf     bool   вязаный шарф (зима; головастику не рисуется)
//   partyHat  bool   праздничный колпак (Новый год; вместо шляпы/короны)
//   palette   'green' | 'rose' | 'sky' | 'sand' — окрас кожи/век/горла (контур общий)
//   holidayHat null | 'witch' — праздничная шляпа (Хэллоуин; вместо шляпы/короны)
//   flower    bool   ромашка за «ухом» (весна)
//   --- безделье (idle.js); по умолчанию выключены ---
//   paw       0..1   левая лапка поднята к бугорку глаза (чешется); головастику не рисуется
//   sac       0..1   горловой мешок надут (квакает); головастику не рисуется
//   droplet   bool   капелька на макушке (вынырнула)
//   seaweed   bool   водоросль на голове — вместо шляпы/короны/колпака
//   stare     bool   «в упор»: зрачки по центру и чуть крупнее (look/lookY не действуют)
//   lookY    -1..1   взгляд по вертикали: <0 — вверх, >0 — вниз
//   bubble    0..1   пузырь у рта (размер)
//   На иконке (<40px) лапка, капелька и пузырь не рисуются, водоросль и мешок — упрощённо.

const INK = '#1d2616';
const EYE = '#e6e3a3';
const TONGUE = '#d9707f';
const HAT = '#2e3328';
const HAT_BAND = '#8c3b3b';
const GOLD = '#d4ad48';
const GOLD_DARK = '#a9822c';
const GEM = '#b8465a';
// Окрасы. top/bottom — градиент кожи, lid — веки, belly — горло;
// tad* — то же для головастика (он темнее), blush — румянец (null — только у лягушонка).
const SKINS = {
  green: {
    top: '#7f9d5a', bottom: '#557038', lid: '#6c8a4a', belly: '#a6b982', blush: null,
    tadTop: '#66733a', tadBottom: '#414c22', tadLid: '#5a6633', tadBelly: '#8a9560', tadTail: '#7b8848',
  },
  // оливковая с розовым отливом сверху и румянцем
  rose: {
    top: '#b08c74', bottom: '#69693c', lid: '#9c7a63', belly: '#e0bba8', blush: 'rgba(214,104,112,.42)',
    tadTop: '#8a7152', tadBottom: '#4e4828', tadLid: '#7a6148', tadBelly: '#bc9a88', tadTail: '#a2856a',
  },
  // голубовато-зелёная, «прудовая»
  sky: {
    top: '#6fa08c', bottom: '#40695a', lid: '#5d8c79', belly: '#aecbb6', blush: null,
    tadTop: '#4f7a6a', tadBottom: '#2f4c41', tadLid: '#466d5f', tadBelly: '#88a898', tadTail: '#67907f',
  },
  // песочно-зелёная, светлая
  sand: {
    top: '#aaa565', bottom: '#77723a', lid: '#969152', belly: '#d6cd98', blush: null,
    tadTop: '#99914e', tadBottom: '#5e582b', tadLid: '#878046', tadBelly: '#c2b884', tadTail: '#b0a764',
  },
  // ---- v0.8 ФроггиМаркет: окрасы главной лягушки, покупаются за золотых мух.
  // spots — пятна на голове: { color, r } (r — масштаб пятен; мелкие светлые у «ночной» — звёзды)
  // крабоядная (Fejervarya cancrivora) — единственная лягушка, что живёт в солоноватой воде
  crab: {
    top: '#8d8662', bottom: '#5a5236', lid: '#7b7452', belly: '#d2c9a2', blush: null, spots: { color: 'rgba(58,50,30,.55)', r: 1 },
    tadTop: '#746d4c', tadBottom: '#463f28', tadLid: '#665f42', tadBelly: '#aaa17c', tadTail: '#857d58',
  },
  tomato: {
    top: '#dc7a4c', bottom: '#a8452c', lid: '#c6673f', belly: '#f2c38e', blush: null,
    tadTop: '#b8603a', tadBottom: '#7c3220', tadLid: '#a65534', tadBelly: '#d8a272', tadTail: '#c86e46',
  },
  glass: {
    top: '#b9d78e', bottom: '#80ad5d', lid: '#a5c67c', belly: '#e6f1d2', blush: null,
    tadTop: '#9cbd72', tadBottom: '#638c46', tadLid: '#8cad66', tadBelly: '#c9deae', tadTail: '#a8c882',
  },
  dart: {
    top: '#4c88c9', bottom: '#2b5895', lid: '#4078b6', belly: '#a0c3e8', blush: null, spots: { color: 'rgba(14,24,44,.8)', r: 0.9 },
    tadTop: '#3c6ea6', tadBottom: '#1f416e', tadLid: '#336195', tadBelly: '#7ea2c8', tadTail: '#4a7cb4',
  },
  albino: {
    top: '#f1d9cb', bottom: '#d6aa98', lid: '#e3c4b4', belly: '#fcefe7', blush: 'rgba(226,120,132,.45)',
    tadTop: '#e2c2b2', tadBottom: '#b98c7c', tadLid: '#d2b1a1', tadBelly: '#f2ddd2', tadTail: '#d8b4a4',
  },
  night: {
    top: '#5d518f', bottom: '#2e2757', lid: '#4f457b', belly: '#9d92c7', blush: null, spots: { color: 'rgba(240,236,255,.85)', r: 0.35 },
    tadTop: '#4a4075', tadBottom: '#231d44', tadLid: '#40376a', tadBelly: '#7d73a8', tadTail: '#5a4f8a',
  },
  gold: {
    top: '#e4bc4c', bottom: '#b08023', lid: '#d0a740', belly: '#f6de9a', blush: null,
    tadTop: '#c9a23c', tadBottom: '#8a6418', tadLid: '#b89234', tadBelly: '#e2c47e', tadTail: '#d6ae48',
  },
};
// Окрасы для семьи (пара, лягушата, подарки, визиты) — только эти четыре.
export const PALETTES = ['green', 'rose', 'sky', 'sand'];
// ФроггиМаркет: что продаётся и почём (в золотых мухах). Зелёный — бесплатный, всегда есть.
export const SHOP_SKINS = [
  { key: 'rose', price: 10 }, { key: 'sky', price: 10 }, { key: 'sand', price: 10 },
  { key: 'crab', price: 25 }, { key: 'tomato', price: 30 }, { key: 'glass', price: 35 },
  { key: 'dart', price: 40 }, { key: 'albino', price: 45 }, { key: 'night', price: 50 }, { key: 'gold', price: 60 },
];
export const isSkin = (key) => key === 'green' || SHOP_SKINS.some((x) => x.key === key);
const skinOf = (name) => SKINS[name] ?? SKINS.green;
// икра
const EGG_JELLY = 'rgba(214,232,206,.42)';
const EGG_RIM = 'rgba(29,38,22,.55)';
const EGG_DOT = '#26301b';
// шарф и колпак
const SCARF_RED = '#c63c3c';
const SCARF_WHITE = '#f1ece0';
const PARTY_A = '#3d8ea3';
const PARTY_B = '#efc94c';
const POMPOM = '#f6f2e6';
// ведьминская шляпа
const WITCH = '#3a2c4a';
const WITCH_BAND = '#e08a2e';
// цветы
const PETAL = '#f7f3ea';
const DAISY_EYE = '#efbd3a';

const HOUR = 3600 * 1000;
const TADPOLE_UNTIL = 24 * HOUR;
const FROGLET_UNTIL = 60 * HOUR;

// косметика за съеденные вкладки
export const COSMETICS = [{ at: 50, key: 'hat' }, { at: 200, key: 'crown' }, { at: 500, key: 'glasses' }];

export const DEFAULT_FACE = {
  lid: 0.45, brow: 0.5, mouth: 0.35, mouthOpen: 0, look: 0, breath: 0, joy: 0, shiftX: 0, tongue: 0, yawn: 0,
  hat: null, glasses: false, stage: 'adult', scarf: false, partyHat: false, palette: 'green',
  holidayHat: null, flower: false,
  paw: 0, sac: 0, droplet: false, seaweed: false, stare: false, lookY: 0, bubble: 0,
};

// Стадия роста по возрасту: сутки головастиком, до 60 ч лягушонком, дальше взрослая.
export function stageFor(state, now = Date.now()) {
  const born = state?.born;
  if (state?.grown || !Number.isFinite(born)) return 'adult';
  const age = now - born;
  if (age < TADPOLE_UNTIL) return 'tadpole';
  if (age < FROGLET_UNTIL) return 'froglet';
  return 'adult';
}

// Сезон и праздник по локальной дате (state необязателен — нужен только для дня рождения).
// holiday: 'birthday' | 'newyear' (20 дек – 10 янв) | 'halloween' (25 окт – 1 ноя)
//          | 'spring' (весь март–май) | null; при совпадении — в этом порядке приоритета.
// В день рождения дополнительно: candles (1..) и birthdayUnit 'month' | 'year'.
export function seasonFor(now = Date.now(), state = null) {
  const d = new Date(now);
  const m = d.getMonth(); // 0 — январь
  const day = d.getDate();
  const season = m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn';
  const bday = birthdayOn(d, state?.born);
  let holiday = null;
  if (bday) holiday = 'birthday';
  else if ((m === 11 && day >= 20) || (m === 0 && day <= 10)) holiday = 'newyear';
  else if ((m === 9 && day >= 25) || (m === 10 && day === 1)) holiday = 'halloween';
  else if (season === 'spring') holiday = 'spring';
  const out = { season, holiday };
  if (bday) { out.candles = bday.n; out.birthdayUnit = bday.unit; }
  return out;
}

// День рождения: в первый год — каждый месяц в тот же день (1..11 мес.), потом — раз в год.
// Если в месяце нет такого дня (родился 31-го, 29 февраля и т.п.) — празднуем в последний день
// месяца: 31 янв → 28/29 фев, 30 апр…; 29 фев → 28 фев в невисокосный год. День самого
// рождения не праздник. Возвращает { n, unit } или null.
function birthdayOn(d, born) {
  if (!Number.isFinite(born)) return null;
  const b = new Date(born);
  const months = (d.getFullYear() - b.getFullYear()) * 12 + (d.getMonth() - b.getMonth());
  if (months < 1) return null;
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  if (d.getDate() !== Math.min(b.getDate(), last)) return null;
  if (months < 12) return { n: months, unit: 'month' };
  if (months % 12) return null;
  return { n: months / 12, unit: 'year' };
}

// Геометрия «лягушачьих» стадий; k — масштаб относительно взрослой (опора — низ картинки).
const ADULT = {
  k: 1, kTiny: 1,
  head: [50, 66, 45, 30], bumpR: 17, eyeR: 11, pupil: 5.5,
  mouth: [51, 74, 1], nostrilY: 58, stub: false, cheeks: false,
};
const FROGLET = {
  k: 0.8, kTiny: 0.88,
  head: [50, 67, 43, 31], bumpR: 18, eyeR: 12.3, pupil: 6.6,
  mouth: [50.5, 76, 0.8], nostrilY: 60, stub: true, cheeks: true,
};

export function drawFrog(ctx, size, face = {}) {
  const f = { ...DEFAULT_FACE, ...face };
  const tiny = size < 40;

  ctx.save();
  ctx.clearRect(0, 0, size, size);
  ctx.scale(size / 100, size / 100);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.translate(f.shiftX, 0);

  // дыхание: чуть шире и ниже, опора — низ картинки (головастик дышит хвостом)
  const b = f.breath * (f.stage === 'tadpole' ? 0.01 : 0.025);
  ctx.translate(50, 98);
  ctx.scale(1 + b, 1 - b);
  ctx.translate(-50, -98);

  const P = skinOf(f.palette);
  if (f.stage === 'tadpole') drawTadpole(ctx, f, tiny, P);
  else drawGrown(ctx, f, tiny, f.stage === 'froglet' ? FROGLET : ADULT, P);

  ctx.restore();
}

// Пятна по голове: фиксированная раскладка, чтобы лягушка не «мерцала» от кадра к кадру.
const SPOTS = [[-22, -6, 4.2], [-9, -13, 3], [7, -10, 4.6], [21, -4, 3.4], [-17, 6, 2.8], [15, 7, 3], [0, 1, 2.4], [-28, 2, 2.2], [28, 4, 2.4]];
function drawSpots(ctx, head, hx, hy, hry, { color, r }) {
  ctx.save();
  head(); ctx.clip();
  ctx.fillStyle = color;
  for (const [dx, dy, rr] of SPOTS) {
    ctx.beginPath();
    ctx.ellipse(hx + dx, hy + dy - hry * 0.15, rr * r * 1.15, rr * r, dx * 0.02, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Взрослая лягушка и лягушонок: одна схема, разные пропорции.
function drawGrown(ctx, f, tiny, G, P) {
  const k = tiny ? G.kTiny : G.k;
  const lw = (t, n) => (tiny ? t : n) / k; // толщина линий не худеет при уменьшении
  const [hx, hy, hrx, hry] = G.head;

  ctx.save();
  ctx.translate(50, 98);
  ctx.scale(k, k);
  ctx.translate(-50, -98);

  const head = () => { ctx.beginPath(); ctx.ellipse(hx, hy, hrx, hry, 0, 0, Math.PI * 2); };
  const bumpL = () => { ctx.beginPath(); ctx.arc(31, 40, G.bumpR, 0, Math.PI * 2); };
  const bumpR = () => { ctx.beginPath(); ctx.arc(69, 40, G.bumpR, 0, Math.PI * 2); };
  // под головным убором заливаем ложбинку между бугорками, иначе в ней просвечивает фон
  const bridge = () => { ctx.beginPath(); ctx.ellipse(50, 33, 10, 7, 0, 0, Math.PI * 2); };
  // хвостик-обрубок лягушонка торчит справа снизу
  const stub = () => { ctx.beginPath(); ctx.ellipse(86, 91, 8, 5.5, -0.45, 0, Math.PI * 2); };
  const body = [head, bumpL, bumpR];
  if (f.hat || f.partyHat || f.holidayHat || f.seaweed) body.push(bridge);
  if (G.stub) body.unshift(stub);

  // общий контур: сначала толстая обводка всех частей, потом заливка поверх
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw(9, 5);
  body.forEach((p) => { p(); ctx.stroke(); });
  const skin = ctx.createLinearGradient(0, 22, 0, 96);
  skin.addColorStop(0, P.top);
  skin.addColorStop(1, P.bottom);
  ctx.fillStyle = skin;
  body.forEach((p) => { p(); ctx.fill(); });

  // светлое горло
  ctx.save();
  head(); ctx.clip();
  ctx.fillStyle = P.belly;
  ctx.beginPath(); ctx.ellipse(50, hy + hry, 34, 16, 0, 0, Math.PI * 2); ctx.fill();
  if (!tiny) {
    ctx.strokeStyle = 'rgba(29,38,22,.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();

  // пятна (окрасы из ФроггиМаркета): по голове, под горлом не рисуем
  if (P.spots && !tiny) drawSpots(ctx, head, hx, hy, hry, P.spots);

  // блик на макушке
  if (!tiny) {
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    ctx.beginPath(); ctx.ellipse(40, hy - 14, 14, 5, -0.2, 0, Math.PI * 2); ctx.fill();
  }

  // румянец лягушонка (у розовой — и у взрослой)
  if ((G.cheeks || P.blush) && !tiny) {
    ctx.fillStyle = P.blush ?? 'rgba(222,120,128,.33)';
    for (const x of [21, 79]) { ctx.beginPath(); ctx.ellipse(x, 72, 6.5, 3.6, 0, 0, Math.PI * 2); ctx.fill(); }
  }

  drawEyes(ctx, f, tiny, lw, { eyes: [[31, -1], [69, 1]], cy: 41, r: G.eyeR, pupil: G.pupil, lidColor: P.lid, browK: 1 });

  // ноздри
  if (!tiny) {
    const y = G.nostrilY;
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw(2.2, 2.2);
    ctx.beginPath(); ctx.moveTo(43.5, y); ctx.lineTo(45, y + 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(56.5, y); ctx.lineTo(55, y + 2); ctx.stroke();
  }

  const [mx, my, ms] = G.mouth;
  drawMouth(ctx, f, tiny, lw, mx, my, ms);

  if (f.scarf) drawScarf(ctx, tiny, lw);
  if (f.sac > 0.02) drawSac(ctx, tiny, lw, P, clamp01(f.sac));
  if (f.paw > 0.02 && !tiny) drawPaw(ctx, lw, P, clamp01(f.paw));
  if (f.flower) drawEarFlower(ctx, tiny, lw, 83, 29, 1);
  if (f.glasses || f.shades) drawGlasses(ctx, tiny, lw, G.eyeR + 2.5, !!f.shades);
  if (f.seaweed) drawSeaweed(ctx, tiny, lw, 50, 30, 1);
  else if (f.partyHat) drawPartyHat(ctx, tiny, lw, 50, 27.5, 1);
  else if (f.holidayHat === 'witch') drawWitchHat(ctx, tiny, lw, 50, 27, 1);
  else if (f.hat === 'hat') drawHat(ctx, tiny, lw);
  else if (f.hat === 'crown') drawCrown(ctx, tiny, lw);
  if (f.droplet && !tiny) drawDroplet(ctx, lw, 26, 18.5, 1.3);
  if (f.bubble > 0.02 && !tiny) drawBubble(ctx, 30, 73, clamp01(f.bubble), 1);

  ctx.restore();

  // язык — в «мировых» координатах, чтобы всегда долетал до одного угла (там мухи)
  const tongue = clamp01(f.tongue);
  if (tongue > 0.02) {
    const sx = mx + 5 * ms;
    drawTongue(ctx, tongue, tiny, [50 + (sx - 50) * k, 98 + (my - 98) * k], 1);
  }
}

// Головастик: тёмно-оливковая голова-капля, глаза-бугорки сверху, хвост виляет по breath.
function drawTadpole(ctx, f, tiny, P) {
  const lw = (t, n) => (tiny ? t : n);
  const wag = (f.breath - 0.5) * 2; // -1..1

  // осевая линия хвоста: корень у головы, кончик справа; волна сильнее к кончику
  const N = 14;
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    const x = 58 + s * 35;
    const y = 70 - s * 6 + wag * (s * s * 11 - Math.sin(s * Math.PI) * 4);
    pts.push([x, y, s]);
  }
  const half = (s) => (tiny ? 11 : 9.5) * Math.pow(1 - s, 0.8) + (tiny ? 2 : 1.2);
  const side = (sign) => pts.map(([x, y, s], i) => {
    const a = pts[Math.max(0, i - 1)], c = pts[Math.min(N, i + 1)];
    const dx = c[0] - a[0], dy = c[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const w = half(s) * sign;
    return [x - (dy / len) * w, y + (dx / len) * w];
  });
  const upper = side(1), lower = side(-1).reverse();
  const tail = () => {
    ctx.beginPath();
    ctx.moveTo(upper[0][0], upper[0][1]);
    for (const [x, y] of upper.slice(1)) ctx.lineTo(x, y);
    const tip = pts[N];
    ctx.quadraticCurveTo(tip[0] + 3, tip[1], lower[0][0], lower[0][1]);
    for (const [x, y] of lower.slice(1)) ctx.lineTo(x, y);
    ctx.closePath();
  };

  const head = () => { ctx.beginPath(); ctx.ellipse(41, 69, 30, 26, -0.08, 0, Math.PI * 2); };
  const bumpL = () => { ctx.beginPath(); ctx.arc(28, 52, 12.5, 0, Math.PI * 2); };
  const bumpR = () => { ctx.beginPath(); ctx.arc(54, 52, 12.5, 0, Math.PI * 2); };
  const body = [tail, head, bumpL, bumpR];

  ctx.strokeStyle = INK;
  ctx.lineWidth = lw(9, 5);
  body.forEach((p) => { p(); ctx.stroke(); });
  // хвост светлее и полупрозрачный по краю — плавник
  ctx.fillStyle = P.tadTail;
  tail(); ctx.fill();
  if (!tiny) {
    // мышца по оси хвоста
    ctx.strokeStyle = P.tadTop;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (const [x, y] of pts.slice(1, N - 2)) ctx.lineTo(x, y);
    ctx.stroke();
  }
  const skin = ctx.createLinearGradient(0, 38, 0, 95);
  skin.addColorStop(0, P.tadTop);
  skin.addColorStop(1, P.tadBottom);
  ctx.fillStyle = skin;
  [head, bumpL, bumpR].forEach((p) => { p(); ctx.fill(); });

  // светлое брюшко
  ctx.save();
  head(); ctx.clip();
  ctx.fillStyle = P.tadBelly;
  ctx.beginPath(); ctx.ellipse(40, 96, 22, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (!tiny) {
    ctx.fillStyle = 'rgba(255,255,255,.13)';
    ctx.beginPath(); ctx.ellipse(28, 70, 9, 4, -0.5, 0, Math.PI * 2); ctx.fill();
  }

  if (P.blush && !tiny) {
    ctx.fillStyle = P.blush;
    for (const x of [19, 60]) { ctx.beginPath(); ctx.ellipse(x, 75, 4.5, 2.6, 0, 0, Math.PI * 2); ctx.fill(); }
  }

  drawEyes(ctx, f, tiny, lw, { eyes: [[28, -1], [54, 1]], cy: 52, r: 9.5, pupil: 5, lidColor: P.tadLid, browK: 0.55 });
  drawMouth(ctx, f, tiny, lw, 41, 78, tiny ? 0.65 : 0.5);

  if (f.flower && !tiny) drawEarFlower(ctx, tiny, lw, 63, 43, 0.65);
  if (f.seaweed) drawSeaweed(ctx, tiny, lw, 41, 44, 0.6);
  else if (f.partyHat) drawPartyHat(ctx, tiny, lw, 41, 42, tiny ? 0.75 : 0.6);
  else if (f.holidayHat === 'witch') drawWitchHat(ctx, tiny, lw, 41, 42, tiny ? 0.75 : 0.6);
  if (f.droplet && !tiny) drawDroplet(ctx, lw, 24, 36, 1);
  if (f.bubble > 0.02 && !tiny) drawBubble(ctx, 32, 78, clamp01(f.bubble), 0.75);

  const tongue = clamp01(f.tongue);
  if (tongue > 0.02) drawTongue(ctx, tongue, tiny, [43.5, 78], 0.75);
}

// Кладка икры: полупрозрачные шарики с тёмным зародышем, слегка покачиваются.
// Прозрачный фон, квадрат size; opts.count — сколько икринок (1..7), opts.t — время, мс.
const EGG_LAYOUT = {
  1: [[50, 56]],
  2: [[38, 58], [62, 54]],
  3: [[36, 62], [62, 64], [49, 40]],
  4: [[35, 46], [60, 38], [41, 70], [66, 63]],
  5: [[29, 50], [51, 37], [73, 50], [40, 72], [63, 74]],
  6: [[28, 44], [50, 33], [72, 44], [27, 69], [50, 61], [72, 70]],
  7: [[50, 54], [50, 30], [71, 42], [71, 66], [50, 78], [29, 66], [29, 42]],
};
const EGG_R = { 1: 20, 2: 17, 3: 15.5, 4: 14.5, 5: 13.5, 6: 12.5, 7: 11.5 };

export function drawEggs(ctx, size, opts = {}) {
  const count = Math.max(1, Math.min(7, Math.round(opts.count ?? 4)));
  const t = opts.t ?? 0;
  const tiny = size < 40;
  const R = EGG_R[count] + (tiny ? 1.5 : 0);
  const eggs = EGG_LAYOUT[count].map(([x, y], i) => [
    x + Math.sin(t / 1300 + i * 2.1) * 0.8,
    y + Math.sin(t / 950 + i * 1.7) * 1.3,
    i,
  ]);

  ctx.save();
  ctx.clearRect(0, 0, size, size);
  ctx.scale(size / 100, size / 100);
  ctx.lineJoin = 'round';

  // общая слизь, в которой лежит кладка
  ctx.fillStyle = 'rgba(214,232,206,.22)';
  for (const [x, y] of eggs) { ctx.beginPath(); ctx.arc(x, y, R + 4, 0, Math.PI * 2); ctx.fill(); }

  // сверху вниз: нижние икринки перекрывают верхние
  for (const [x, y, i] of [...eggs].sort((a, b) => a[1] - b[1])) {
    const g = ctx.createRadialGradient(x - R * 0.35, y - R * 0.4, R * 0.1, x, y, R);
    g.addColorStop(0, 'rgba(240,246,226,.75)');
    g.addColorStop(1, EGG_JELLY);
    ctx.fillStyle = tiny ? 'rgba(220,236,210,.7)' : g;
    ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = EGG_RIM;
    ctx.lineWidth = tiny ? 5 : 2.2;
    ctx.stroke();

    // зародыш: тёмная точка, чуть смещена и «дышит»
    const wob = Math.sin(t / 700 + i * 2.3);
    const dr = R * (tiny ? 0.5 : 0.38) * (1 + wob * 0.04);
    const dx = x + Math.sin(t / 1600 + i) * R * 0.08;
    const dy = y + R * 0.08;
    ctx.fillStyle = EGG_DOT;
    ctx.beginPath(); ctx.arc(dx, dy, dr, 0, Math.PI * 2); ctx.fill();
    if (!tiny) {
      // светлый бок зародыша и блик на оболочке
      ctx.fillStyle = 'rgba(166,185,130,.55)';
      ctx.beginPath(); ctx.arc(dx + dr * 0.3, dy + dr * 0.35, dr * 0.32, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.7)';
      ctx.beginPath(); ctx.ellipse(x - R * 0.42, y - R * 0.45, R * 0.2, R * 0.12, -0.7, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

// Глаза с веками и бровями. browK — размер/сила бровей (у головастика меньше).
function drawEyes(ctx, f, tiny, lw, { eyes, cy, r, pupil, lidColor, browK }) {
  const q = r / 11;
  for (const [cx, side] of eyes) {
    const joyful = f.joy > 0.5;
    const yawnLid = f.yawn > 0 ? 0.45 + f.yawn * 0.35 : 0;
    const lid = joyful ? 1 : Math.max(f.lid, yawnLid);
    const lidY = cy - r + clamp01(lid) * 2 * r;

    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = EYE; ctx.fill();
    ctx.clip();
    // «в упор» — зрачки по центру и крупнее; иначе look/lookY
    const px = f.stare ? cx : cx + f.look * 3.5 * q;
    const py = f.stare ? cy + 0.8 * q : cy + 3 * q + Math.max(-1, Math.min(1, f.lookY || 0)) * 3.2 * q;
    const pr = f.stare ? pupil * 1.22 : pupil;
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(px + 2 * q, py - 2 * q, 1.7 * q * (pr / 5.5 / q), 0, Math.PI * 2); ctx.fill();
    // веко
    ctx.fillStyle = lidColor;
    ctx.fillRect(cx - r - 1, cy - r - 1, 2 * r + 2, lidY - (cy - r) + 1);
    ctx.restore();

    ctx.strokeStyle = INK;
    ctx.lineWidth = lw(4, 2.2);
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();

    // край века
    const dy = lidY - cy;
    if (joyful) {
      ctx.beginPath();
      ctx.moveTo(cx - 7 * q, cy + 4 * q);
      ctx.quadraticCurveTo(cx, cy - 5 * q, cx + 7 * q, cy + 4 * q);
      ctx.stroke();
    } else if (lid >= 0.97) {
      ctx.beginPath();
      ctx.moveTo(cx - 7 * q, cy + 2 * q);
      ctx.quadraticCurveTo(cx, cy + 7 * q, cx + 7 * q, cy + 2 * q);
      ctx.stroke();
    } else if (lid > 0.03 && Math.abs(dy) < r) {
      const w = Math.sqrt(r * r - dy * dy);
      ctx.beginPath();
      ctx.moveTo(cx - w, lidY);
      ctx.quadraticCurveTo(cx, lidY + 1.5 * q, cx + w, lidY);
      ctx.stroke();
    }

    // бровь: внешний конец ниже, внутренний поднимается при тревоге
    const bq = q * (browK < 1 ? 0.85 : 1);
    const outerX = cx + side * 13 * bq;
    const innerX = cx - side * 11 * bq;
    const innerY = cy - 19 * q - f.brow * 6 * browK;
    const outerY = cy - 16 * q + f.brow * 2 * browK;
    ctx.lineWidth = lw(7, 4.5) * (browK < 1 ? 0.7 : 1);
    ctx.beginPath();
    ctx.moveTo(outerX, outerY);
    ctx.quadraticCurveTo(cx, Math.min(innerY, outerY) - 5 * browK, innerX, innerY);
    ctx.stroke();
  }
}

// Рот: улыбка/грусть, открытый (ест/язык), зевок. Рисуется в сетке взрослой
// с центром (51, 74) и переносится в (mx, my) с масштабом s.
function drawMouth(ctx, f, tiny, lw, mx, my, s) {
  ctx.save();
  ctx.translate(mx, my);
  ctx.scale(s, s);
  ctx.translate(-51, -74);
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw(5, 2.6) / s;
  const tongue = clamp01(f.tongue);
  const yawn = clamp01(f.yawn);
  const open = Math.max(f.mouthOpen, tongue > 0.02 ? 0.45 : 0);
  const oval = (cy, w, h) => {
    ctx.fillStyle = '#3b1f1a';
    ctx.beginPath(); ctx.ellipse(51, cy, w, h, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.ellipse(51, cy, w, h, 0, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#c8636a';
    ctx.beginPath(); ctx.ellipse(51, cy + h, w * 0.75, h * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };
  if (yawn > 0.05) {
    // зевок: овал вытягивается вертикально
    oval(74 + yawn * 1.5, 10 - yawn * 3, 3 + yawn * 9);
  } else if (open > 0.05) {
    oval(74, 11, 2 + open * 7);
  } else {
    const m = Math.max(-1, Math.min(1, f.mouth));
    ctx.beginPath();
    ctx.moveTo(31, 73);
    ctx.quadraticCurveTo(51, 73 + m * 9, 70, 72);
    if (m > 0.2) ctx.quadraticCurveTo(73, 71.5, 74, 68); // ухмылка загибается вверх
    ctx.stroke();
  }
  ctx.restore();
}

// Язык летит по кривой изо рта к правому верхнему углу; t — какая часть пути пройдена.
// p0 — откуда (рот текущей стадии), thick — толщина относительно взрослой.
function drawTongue(ctx, t, tiny, p0 = [56, 74], thick = 1) {
  const c = [99, 66], p1 = [90, 10];
  // де Кастельжо: обрезаем квадратичную кривую на параметре t
  const lerp = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const q0 = lerp(p0, c, t);
  const end = lerp(q0, lerp(c, p1, t), t);
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]);
    ctx.quadraticCurveTo(q0[0], q0[1], end[0], end[1]);
  };
  const w = (tiny ? 6 : 4.5) * thick;
  const r = (tiny ? 5.5 : 4.5) * (0.6 + 0.4 * t) * (0.4 + 0.6 * thick);
  ctx.strokeStyle = INK;
  ctx.lineWidth = w + (tiny ? 4 : 4.4);
  path(); ctx.stroke();
  ctx.beginPath(); ctx.arc(end[0], end[1], r, 0, Math.PI * 2);
  ctx.fillStyle = TONGUE; ctx.fill();
  ctx.lineWidth = tiny ? 3 : 2.2; ctx.stroke();
  ctx.strokeStyle = TONGUE;
  ctx.lineWidth = w;
  path(); ctx.stroke();
  // кругляш поверх стыка, чтобы конец был чистым
  ctx.beginPath(); ctx.arc(end[0], end[1], Math.max(0.5, r - (tiny ? 1.5 : 1.1)), 0, Math.PI * 2); ctx.fill();
  if (!tiny) {
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.beginPath(); ctx.arc(end[0] - 1.3, end[1] - 1.3, r * 0.3, 0, Math.PI * 2); ctx.fill();
  }
}

// --- безделье: лапка, горловой мешок, водоросль, капелька, пузырь ---

// Левая передняя лапка поднимается вдоль бока к бугорку глаза; t — насколько поднята.
function drawPaw(ctx, lw, P, t) {
  const e = smooth(t);
  const shoulder = [15, 90];
  const elbow = [15 - 11 * e, 89 - 20 * e];
  const hand = [14 - 1.5 * e, 92 - 44 * e];
  const limb = () => {
    ctx.beginPath();
    ctx.moveTo(...shoulder);
    ctx.quadraticCurveTo(elbow[0], elbow[1], hand[0], hand[1]);
  };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw(0, 11);
  limb(); ctx.stroke();
  ctx.strokeStyle = P.lid;
  ctx.lineWidth = lw(0, 6.2);
  limb(); ctx.stroke();
  // три пальца-подушечки веером вверх
  const toes = [[-4.2, -2.6], [-0.6, -4.8], [3.2, -3.4]];
  ctx.lineWidth = lw(0, 1.8);
  for (const [dx, dy] of toes) {
    ctx.fillStyle = P.lid;
    ctx.beginPath(); ctx.arc(hand[0] + dx, hand[1] + dy, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.stroke();
  }
  ctx.fillStyle = P.lid;
  ctx.beginPath(); ctx.arc(hand[0], hand[1], 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// Горловой мешок: светлый пузырь под ртом, растёт с s.
function drawSac(ctx, tiny, lw, P, s) {
  const cx = 51, cy = 86.5, rx = 5 + 15 * s, ry = 2 + 8.5 * s;
  ctx.save();
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw(4, 2.2);
  ctx.stroke();
  if (tiny) { ctx.fillStyle = P.belly; ctx.fill(); ctx.restore(); return; }
  const g = ctx.createRadialGradient(cx - rx * 0.3, cy - ry * 0.4, 1, cx, cy, rx);
  g.addColorStop(0, '#f4efd8');
  g.addColorStop(1, P.belly);
  ctx.fillStyle = g;
  ctx.fill();
  // складки растянутой кожи и блик
  ctx.strokeStyle = 'rgba(29,38,22,.25)';
  ctx.lineWidth = 1;
  for (const k of [-0.45, 0, 0.45]) {
    ctx.beginPath();
    ctx.moveTo(cx + rx * k, cy - ry * 0.75);
    ctx.quadraticCurveTo(cx + rx * k * 1.15, cy, cx + rx * k, cy + ry * 0.75);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  ctx.beginPath(); ctx.ellipse(cx - rx * 0.4, cy - ry * 0.35, rx * 0.18, ry * 0.18, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// Водоросль вместо головного убора: комок между бугорками и пряди, свисающие по бокам.
// (cx, top) — середина комка, s — масштаб.
function drawSeaweed(ctx, tiny, lw, cx, top, s) {
  const DARK = '#2f5d2c', LIGHT = '#4f8a3f';
  ctx.save();
  ctx.translate(cx, top);
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const strands = tiny
    ? [[[-14, 2], [-4, -8], [12, -4], [16, 6]]]
    : [
        [[-4, -2], [-14, -8], [-22, 2], [-27, 12]],
        [[2, -3], [10, -10], [22, -2], [28, 8]],
        [[0, -1], [4, 6], [-2, 10], [3, 17]],
        [[-6, -3], [-2, -14], [6, -16], [10, -11]],
      ];
  const path = (p) => { ctx.beginPath(); ctx.moveTo(...p[0]); ctx.bezierCurveTo(...p[1], ...p[2], ...p[3]); };
  const w = tiny ? 7 : 4.2;
  ctx.strokeStyle = INK;
  ctx.lineWidth = (w + lw(4, 2.4)) / s;
  for (const p of strands) { path(p); ctx.stroke(); }
  ctx.beginPath(); ctx.ellipse(0, -3, tiny ? 12 : 10, tiny ? 6 : 5, 0, 0, Math.PI * 2); ctx.stroke();
  strands.forEach((p, i) => { ctx.strokeStyle = i % 2 ? LIGHT : DARK; ctx.lineWidth = w / s; path(p); ctx.stroke(); });
  ctx.fillStyle = DARK;
  ctx.beginPath(); ctx.ellipse(0, -3, tiny ? 12 : 10, tiny ? 6 : 5, 0, 0, Math.PI * 2); ctx.fill();
  if (!tiny) {
    ctx.strokeStyle = LIGHT;
    ctx.lineWidth = 1.4 / s;
    ctx.beginPath(); ctx.moveTo(-7, -4); ctx.quadraticCurveTo(0, -7, 7, -3); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.beginPath(); ctx.ellipse(-4, -5.5, 2.4, 1, -0.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// Капелька остриём вверх, (x, y) — центр круглой части.
function drawDroplet(ctx, lw, x, y, s) {
  const r = 3.6 * s;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y - r * 2.3);
  ctx.quadraticCurveTo(x + r * 0.9, y - r * 0.9, x + r, y);
  ctx.arc(x, y, r, 0, Math.PI);
  ctx.quadraticCurveTo(x - r * 0.9, y - r * 0.9, x, y - r * 2.3);
  ctx.closePath();
  ctx.fillStyle = 'rgba(176,218,238,.92)';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw(0, 1.6);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.2, r * 0.28, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// Пузырь у левого уголка рта (mx, my); b — размер 0..1.
function drawBubble(ctx, mx, my, b, s) {
  const r = (2.5 + 9.5 * b) * s;
  const x = mx - r * 0.75, y = my - r * 0.15;
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(220,240,248,.5)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(29,38,22,.75)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.85)';
  ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(x, y, r * 0.65, -2.6, -1.7); ctx.stroke();
  ctx.restore();
}

// Котелок: компактный, сидит в ложбинке между бугорками глаз.
function drawHat(ctx, tiny, lw) {
  ctx.save();
  ctx.translate(50, 0);
  ctx.rotate(-0.08);
  ctx.translate(-50, 0);
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw(4, 2.6);
  ctx.fillStyle = HAT;
  // тулья
  const top = tiny ? 2 : 4;
  const crownPath = () => {
    ctx.beginPath();
    ctx.moveTo(39, 26);
    ctx.bezierCurveTo(37.5, top - 2, 62.5, top - 2, 61, 26);
    ctx.closePath();
  };
  crownPath(); ctx.fill(); ctx.stroke();
  // лента
  ctx.save();
  crownPath(); ctx.clip();
  ctx.fillStyle = HAT_BAND;
  ctx.fillRect(36, tiny ? 16 : 18, 28, tiny ? 7 : 5);
  ctx.restore();
  crownPath(); ctx.stroke();
  // поля
  ctx.beginPath();
  ctx.ellipse(50, 26.5, tiny ? 19 : 17, tiny ? 4.5 : 3.4, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  if (!tiny) {
    ctx.strokeStyle = 'rgba(255,255,255,.18)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(44, 9); ctx.quadraticCurveTo(42.5, 12.5, 43, 16); ctx.stroke();
  }
  ctx.restore();
}

// Корона: золотой обод с тремя зубцами и камнями.
function drawCrown(ctx, tiny, lw) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw(3.6, 2.4);
  const L = tiny ? 35 : 37, R = tiny ? 65 : 63, base = 28, rim = 22;
  const top = tiny ? 3 : 7;
  ctx.beginPath();
  ctx.moveTo(L, base);
  ctx.lineTo(L - 1, top + 6);
  ctx.lineTo(43.5, rim - 3);
  ctx.lineTo(50, top);
  ctx.lineTo(56.5, rim - 3);
  ctx.lineTo(R + 1, top + 6);
  ctx.lineTo(R, base);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, top, 0, base);
  g.addColorStop(0, GOLD);
  g.addColorStop(1, GOLD_DARK);
  ctx.fillStyle = tiny ? GOLD : g; // на иконке градиент мутнеет
  ctx.fill(); ctx.stroke();
  // обод
  ctx.beginPath();
  ctx.moveTo(L, rim); ctx.lineTo(R, rim);
  ctx.lineWidth = lw(2.6, 1.8);
  ctx.stroke();
  if (!tiny) {
    // шарики на зубцах и камень в ободе
    ctx.fillStyle = GOLD;
    ctx.lineWidth = lw(1.8, 1.8);
    for (const [x, y] of [[L - 1, top + 6], [50, top], [R + 1, top + 6]]) {
      ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = GEM;
    ctx.beginPath(); ctx.arc(50, 25, 2.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.3)';
    ctx.fillRect(40, 14, 1.8, 6);
  }
}

// Круглые очки поверх глаз с перемычкой.
function drawGlasses(ctx, tiny, lw, r = 13.5, shades = false) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw(3, 1.8);
  for (const cx of [31, 69]) {
    ctx.beginPath(); ctx.arc(cx, 41, r, 0, Math.PI * 2);
    if (shades) { ctx.fillStyle = 'rgba(24,30,22,.88)'; ctx.fill(); }
    else if (!tiny) { ctx.fillStyle = 'rgba(225,240,245,.1)'; ctx.fill(); }
    ctx.stroke();
    if (!tiny) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.lineWidth = lw(1.4, 1.4);
      ctx.beginPath(); ctx.arc(cx, 41, r - 3, -2.5, -1.9); ctx.stroke();
      ctx.restore();
    }
  }
  // перемычка
  ctx.beginPath();
  ctx.moveTo(31 + r, 40);
  ctx.quadraticCurveTo(50, 35, 69 - r, 40);
  ctx.stroke();
  // дужки к краям головы
  if (!tiny) {
    ctx.beginPath(); ctx.moveTo(31 - r, 40); ctx.lineTo(10, 43); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(69 + r, 40); ctx.lineTo(90, 43); ctx.stroke();
  }
}

// Праздничный колпак: конус в полоску с помпоном, чуть набок.
// (cx, base) — середина основания, s — масштаб.
function drawPartyHat(ctx, tiny, lw, cx, base, s) {
  ctx.save();
  ctx.translate(cx, base);
  ctx.scale(s, s);
  ctx.rotate(0.22);
  const H = tiny ? 24 : 20;
  const W = tiny ? 12 : 10;
  const cone = () => {
    ctx.beginPath();
    ctx.moveTo(-W, 0);
    ctx.lineTo(0, -H);
    ctx.lineTo(W, 0);
    ctx.quadraticCurveTo(0, 3.5, -W, 0);
    ctx.closePath();
  };
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw(4, 2.4) / s;
  ctx.fillStyle = PARTY_A;
  cone(); ctx.fill();
  // косые полосы
  ctx.save();
  cone(); ctx.clip();
  ctx.fillStyle = PARTY_B;
  const step = tiny ? 10 : 7.5;
  for (let y = -H - 4; y < 8; y += step) {
    ctx.beginPath();
    ctx.moveTo(-20, y + 5);
    ctx.lineTo(20, y - 3);
    ctx.lineTo(20, y - 3 + step / 2);
    ctx.lineTo(-20, y + 5 + step / 2);
    ctx.closePath();
    ctx.fill();
  }
  if (!tiny) {
    // объём: тень на правом боку
    ctx.fillStyle = 'rgba(0,0,0,.14)';
    ctx.beginPath(); ctx.moveTo(0, -H); ctx.lineTo(W, 0); ctx.lineTo(W * 0.35, 1.5); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  cone(); ctx.stroke();
  // помпон
  const pr = tiny ? 5 : 4.2;
  ctx.fillStyle = POMPOM;
  ctx.beginPath(); ctx.arc(0, -H - pr * 0.4, pr, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = lw(3, 1.8) / s;
  ctx.stroke();
  if (!tiny) {
    // пушистость
    ctx.fillStyle = 'rgba(190,180,160,.6)';
    for (const [dx, dy] of [[-1.5, 0.5], [1.4, -0.6], [0.2, 1.6]]) {
      ctx.beginPath(); ctx.arc(dx, -H - pr * 0.4 + dy, 0.8, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

// Вязаный шарф в красно-белую полоску на «шее», узел слева, концы свисают.
function drawScarf(ctx, tiny, lw) {
  ctx.save();
  ctx.translate(0, -3); // чуть выше, чтобы концы поместились в кадр
  const band = () => {
    ctx.beginPath();
    ctx.moveTo(9, 79);
    ctx.quadraticCurveTo(50, 93, 91, 79);
    ctx.quadraticCurveTo(93, 84, 90, 89);
    ctx.quadraticCurveTo(50, 102, 10, 89);
    ctx.quadraticCurveTo(7, 84, 9, 79);
    ctx.closePath();
  };
  const stripes = (x0, x1, y0, y1, step, width, slant) => {
    ctx.fillStyle = SCARF_WHITE;
    for (let x = x0; x < x1; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, y0); ctx.lineTo(x + width, y0);
      ctx.lineTo(x + width + slant, y1); ctx.lineTo(x + slant, y1);
      ctx.closePath(); ctx.fill();
    }
  };
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw(4, 2.4);

  // свисающие концы (рисуем первыми — узел их перекроет)
  const ends = [
    [[13, 86], [21, 88], [13, 99.5], [4.5, 97]],
    [[19, 88], [27, 89], [25, 100.5], [17, 100.5]],
  ];
  for (const e of ends) {
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(...e[0]); ctx.lineTo(...e[1]); ctx.lineTo(...e[2]); ctx.lineTo(...e[3]);
      ctx.closePath();
    };
    ctx.fillStyle = SCARF_RED;
    path(); ctx.fill();
    ctx.save();
    path(); ctx.clip();
    // поперечные полоски на концах
    ctx.fillStyle = SCARF_WHITE;
    for (const y of tiny ? [94] : [92, 96.5]) ctx.fillRect(0, y, 40, tiny ? 2.5 : 2);
    ctx.restore();
    path(); ctx.stroke();
    if (!tiny) {
      // бахрома
      ctx.lineWidth = lw(1.3, 1.3);
      const [a, b] = [e[3], e[2]];
      for (let k = 0.15; k < 0.95; k += 0.23) {
        const x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 0.5, y + 2.2); ctx.stroke();
      }
      ctx.lineWidth = lw(4, 2.4);
    }
  }

  // полоса вокруг шеи
  ctx.fillStyle = SCARF_RED;
  band(); ctx.fill();
  ctx.save();
  band(); ctx.clip();
  stripes(4, 100, 74, 104, tiny ? 15 : 10, tiny ? 5 : 4, -3);
  if (!tiny) {
    // вязка: ряд петелек по середине
    ctx.strokeStyle = 'rgba(60,20,20,.22)';
    ctx.lineWidth = lw(0.9, 0.9);
    for (let x = 14; x < 88; x += 3.2) {
      const y = 84 + 13 * (1 - Math.pow((x - 50) / 41, 2)) * 0.5;
      ctx.beginPath(); ctx.moveTo(x - 1, y - 1.2); ctx.lineTo(x, y + 0.6); ctx.lineTo(x + 1, y - 1.2); ctx.stroke();
    }
  }
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw(4, 2.4);
  band(); ctx.stroke();

  // узел
  ctx.fillStyle = SCARF_RED;
  ctx.beginPath(); ctx.ellipse(19, 87, 6, 5, -0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (!tiny) {
    // складка на узле
    ctx.lineWidth = lw(1.3, 1.3);
    ctx.beginPath(); ctx.moveTo(16, 84.5); ctx.quadraticCurveTo(19.5, 88, 23, 86.5); ctx.stroke();
  }
  ctx.restore();
}

// Ведьминская шляпа: широкие поля, конус с заломленной верхушкой, оранжевая лента с пряжкой.
// (cx, base) — середина полей, s — масштаб.
function drawWitchHat(ctx, tiny, lw, cx, base, s) {
  ctx.save();
  ctx.translate(cx, base);
  ctx.scale(s, s);
  ctx.rotate(-0.1);
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw(4, 2.4) / s;
  ctx.fillStyle = WITCH;
  // поля
  ctx.beginPath(); ctx.ellipse(0, 0, tiny ? 22 : 20, tiny ? 5 : 4.2, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  // конус: верхушка заломлена вправо
  const H = tiny ? 25 : 23;
  const cone = () => {
    ctx.beginPath();
    ctx.moveTo(-10, 0.5);
    ctx.quadraticCurveTo(-6.5, -H * 0.55, -0.5, -H * 0.88);
    ctx.quadraticCurveTo(5, -H * 1.12, 13, -H * 0.98);
    ctx.quadraticCurveTo(6.5, -H * 0.88, 5, -H * 0.62);
    ctx.quadraticCurveTo(7.5, -H * 0.3, 10, 0.5);
    ctx.quadraticCurveTo(0, 3, -10, 0.5);
    ctx.closePath();
  };
  cone(); ctx.fill();
  ctx.save();
  cone(); ctx.clip();
  ctx.fillStyle = WITCH_BAND;
  ctx.fillRect(-14, tiny ? -8 : -6.5, 28, tiny ? 6 : 4.5);
  if (!tiny) {
    // объём: светлый левый бок
    ctx.fillStyle = 'rgba(255,255,255,.1)';
    ctx.beginPath(); ctx.moveTo(-10, 0); ctx.quadraticCurveTo(-6.5, -H * 0.55, -0.5, -H * 0.88);
    ctx.lineTo(-4, -H * 0.4); ctx.lineTo(-6, 0); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  cone(); ctx.stroke();
  if (!tiny) {
    // пряжка
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1.3 / s;
    ctx.strokeRect(-2.6, -6.6, 5.2, 4.6);
    // звёздочка-заплатка
    ctx.fillStyle = GOLD;
    star(ctx, 5.5, -H * 0.62, 1.9, 0.8);
  }
  ctx.restore();
}

function star(ctx, x, y, R, r, n = 5) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    const rr = i % 2 ? r : R;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

// Головка ромашки: n лепестков вокруг жёлтой серединки радиуса r*0.36.
function daisyHead(ctx, x, y, r, n, line, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = INK;
  ctx.lineWidth = line;
  ctx.fillStyle = PETAL;
  const petal = (i) => {
    const a = (i / n) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.5, r * (n > 8 ? 0.2 : 0.27), a, 0, Math.PI * 2);
  };
  for (let i = 0; i < n; i++) { petal(i); ctx.stroke(); }
  for (let i = 0; i < n; i++) { petal(i); ctx.fill(); }
  ctx.fillStyle = DAISY_EYE;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (r > 6) {
    ctx.fillStyle = 'rgba(160,100,20,.45)';
    for (const [dx, dy] of [[-0.1, 0.1], [0.12, 0.02], [0, -0.13]]) {
      ctx.beginPath(); ctx.arc(dx * r, dy * r, r * 0.05, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

// Ромашка за «ухом» — у правого бугорка глаза, со стебельком к голове.
function drawEarFlower(ctx, tiny, lw, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  if (!tiny) {
    ctx.strokeStyle = '#4f6a2c';
    ctx.lineWidth = lw(2, 1.8) / s;
    ctx.beginPath(); ctx.moveTo(-1, 2); ctx.quadraticCurveTo(-4, 8, -9, 10); ctx.stroke();
  }
  if (tiny) daisyHead(ctx, 0, 0, 11, 5, lw(3, 3) / s, 0.3);
  else daisyHead(ctx, 0, 0, 10, 9, lw(2, 1.6) / s, 0.2);
  ctx.restore();
}

// --- Праздничные предметы для сцены ---
// Рисуют в квадрате 0..size от текущего начала координат (как drawEggs, сетка 100×100,
// опора — низ квадрата), но, в отличие от drawEggs, НЕ очищают canvas: их кладут в сцену.

// мерцание огонька: -1..1, phase разводит соседние огни
function flicker(t, phase = 0) {
  return 0.5 * Math.sin(t / 83 + phase) + 0.3 * Math.sin(t / 37 + phase * 2.3) + 0.2 * Math.sin(t / 151 + phase * 0.7);
}

// Тыква-фонарь: рёбра, черенок с завитком, вырезанное лицо светится и мерцает по t (мс).
export function drawPumpkin(ctx, size, t = 0) {
  const tiny = size < 40;
  const lw = tiny ? 5 : 2.6;
  const glow = 0.78 + 0.22 * flicker(t);
  ctx.save();
  ctx.scale(size / 100, size / 100);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // тёплый ореол
  if (!tiny) {
    const halo = ctx.createRadialGradient(50, 66, 8, 50, 66, 50);
    halo.addColorStop(0, `rgba(255,170,60,${0.22 * glow})`);
    halo.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 16, 100, 84);
  }
  // черенок
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  ctx.fillStyle = '#6b6a2e';
  ctx.beginPath();
  ctx.moveTo(46, 42); ctx.quadraticCurveTo(45, 32, 49, 27); ctx.lineTo(55, 29);
  ctx.quadraticCurveTo(52, 34, 54, 42); ctx.closePath();
  ctx.fill(); ctx.stroke();
  if (!tiny) {
    ctx.strokeStyle = '#5d7a35';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(54, 33); ctx.bezierCurveTo(62, 28, 66, 36, 61, 38); ctx.stroke();
  }
  // тело: дольки — внешние, потом средняя поверх
  const lobes = [[30, 66, 22, 26], [70, 66, 22, 26], [41, 67, 18, 27.5], [59, 67, 18, 27.5], [50, 67, 14, 28]];
  const body = ctx.createLinearGradient(0, 40, 0, 95);
  body.addColorStop(0, '#f09a3e');
  body.addColorStop(1, '#c8611c');
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  for (const [x, y, rx, ry] of lobes) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = tiny ? '#e07f2e' : body;
    ctx.fill(); ctx.stroke();
  }
  if (!tiny) {
    ctx.fillStyle = 'rgba(255,240,200,.18)';
    ctx.beginPath(); ctx.ellipse(33, 55, 4, 9, 0.3, 0, Math.PI * 2); ctx.fill();
  }
  // лицо: треугольные глаза, нос, зубастая улыбка
  const lit = `rgb(255,${Math.round(190 + 50 * glow)},${Math.round(70 + 60 * glow)})`;
  const face = () => {
    ctx.beginPath();
    ctx.moveTo(32, 64); ctx.lineTo(39, 52); ctx.lineTo(45, 64); ctx.closePath();
    ctx.moveTo(55, 64); ctx.lineTo(61, 52); ctx.lineTo(68, 64); ctx.closePath();
    if (!tiny) { ctx.moveTo(47.5, 70); ctx.lineTo(50, 66); ctx.lineTo(52.5, 70); ctx.closePath(); }
    // улыбка: верхний край — пологая дуга, нижний — глубже, с двумя зубами снизу и одним сверху
    ctx.moveTo(27, 72);
    if (tiny) {
      ctx.quadraticCurveTo(50, 80, 73, 72);
      ctx.quadraticCurveTo(50, 96, 27, 72);
    } else {
      ctx.quadraticCurveTo(38, 77, 46.5, 77.6);
      ctx.lineTo(50, 82); ctx.lineTo(53.5, 77.6); // зуб сверху
      ctx.quadraticCurveTo(62, 77, 73, 72);
      ctx.quadraticCurveTo(70, 82, 63, 86);
      ctx.lineTo(61, 81); ctx.lineTo(57, 87.6); // зуб снизу
      ctx.quadraticCurveTo(50, 89.5, 43, 87.6);
      ctx.lineTo(39, 81); ctx.lineTo(37, 86); // зуб снизу
      ctx.quadraticCurveTo(30, 82, 27, 72);
    }
    ctx.closePath();
  };
  ctx.fillStyle = '#3b1d0c';
  face(); ctx.fill();
  ctx.save();
  face(); ctx.clip();
  const inner = ctx.createRadialGradient(50, 70, 2, 50, 70, 28);
  inner.addColorStop(0, lit);
  inner.addColorStop(1, `rgba(240,140,40,${0.6 + 0.4 * glow})`);
  ctx.fillStyle = tiny ? lit : inner;
  ctx.fillRect(20, 46, 60, 50);
  ctx.restore();
  ctx.lineWidth = tiny ? 3 : 1.8;
  face(); ctx.stroke();
  ctx.restore();
}

// Тортик со свечками (1..12): глазурь с подтёками, клубника, огоньки дрожат по t (мс).
const CANDLE_COLORS = [['#7fb4d8', '#f5f1e6'], ['#e48aa0', '#f5f1e6'], ['#efc94c', '#f5f1e6'], ['#93c47d', '#f5f1e6']];

function candleSpots(n) {
  // до 5 — один ряд дугой; 6..12 — два ряда «в шахматку»: задний (выше, на 1 больше при нечётном)
  // и передний, чьи огоньки встают между задними свечами. Порядок — сзади вперёд.
  const cx = 50, cy = 56;
  const row = (k, span, y, bow, shift = 0) => Array.from({ length: k }, (_, i) => {
    const u = k === 1 ? 0 : i / (k - 1) - 0.5;
    return [cx + u * span + shift, y - bow * u * u];
  });
  if (n <= 5) return row(n, [0, 0, 22, 30, 40, 46][n], cy + 2.4, 10);
  const back = Math.ceil(n / 2), front = n - back;
  const gap = Math.min(10, 56 / back);
  const spanB = gap * (back - 1);
  const spanF = gap * (front - 1);
  // при чётном n задний ряд сдвинут на полшага, при нечётном передний короче и сам попадает в щели
  const shift = back === front ? gap / 4 : 0;
  return [...row(back, spanB, cy - 3.5, 4, -shift), ...row(front, spanF, cy + 4.5, 8, shift)];
}

export function drawCake(ctx, size, t = 0, candles = 1) {
  const n = Math.max(1, Math.min(12, Math.round(Number(candles) || 1)));
  const tiny = size < 40;
  const lw = tiny ? 5 : 2.4;
  ctx.save();
  ctx.scale(size / 100, size / 100);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;

  // тарелка
  ctx.fillStyle = '#e9e4d8';
  ctx.beginPath(); ctx.ellipse(50, 89, 42, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // бисквит
  const L = 18, R = 82, top = 56, bot = 86, ry = 9;
  const sides = () => {
    ctx.beginPath();
    ctx.moveTo(L, top); ctx.lineTo(L, bot);
    ctx.ellipse(50, bot, 32, ry, 0, Math.PI, 0, true);
    ctx.lineTo(R, top);
    ctx.closePath();
  };
  ctx.fillStyle = '#f3d9a8';
  sides(); ctx.fill();
  ctx.save();
  sides(); ctx.clip();
  if (!tiny) {
    // прослойка крема и тень справа
    ctx.fillStyle = '#f7efe2';
    ctx.beginPath(); ctx.ellipse(50, 73, 33, ry, 0, 0, Math.PI); ctx.lineTo(L - 2, 70); ctx.ellipse(50, 70, 33, ry, 0, Math.PI, 0, true); ctx.fill();
    ctx.fillStyle = 'rgba(120,70,20,.12)';
    ctx.fillRect(68, 50, 20, 50);
  }
  // глазурь с подтёками
  ctx.fillStyle = '#ef9fb4';
  ctx.beginPath();
  ctx.moveTo(L - 1, top);
  const drips = tiny ? [[24, 8], [40, 10], [58, 7], [74, 9]] : [[22, 6], [29, 11], [37, 7], [46, 13], [55, 8], [63, 12], [71, 7], [78, 10]];
  for (const [x, h] of drips) {
    const y0 = top + ry * Math.sqrt(Math.max(0, 1 - ((x - 50) / 32) ** 2));
    ctx.lineTo(x - 2.5, y0);
    ctx.quadraticCurveTo(x - 2.5, y0 + h, x, y0 + h);
    ctx.quadraticCurveTo(x + 2.5, y0 + h, x + 2.5, y0);
  }
  ctx.lineTo(R + 1, top);
  ctx.lineTo(R + 1, 30); ctx.lineTo(L - 1, 30);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  sides(); ctx.stroke();
  // верх
  ctx.fillStyle = '#f4b3c3';
  ctx.beginPath(); ctx.ellipse(50, top, 32, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // подтёки — контур поверх
  if (!tiny) {
    ctx.lineWidth = 1.5;
    for (const [x, h] of drips) {
      const y0 = top + ry * Math.sqrt(Math.max(0, 1 - ((x - 50) / 32) ** 2));
      ctx.beginPath();
      ctx.moveTo(x - 2.5, y0); ctx.quadraticCurveTo(x - 2.5, y0 + h, x, y0 + h); ctx.quadraticCurveTo(x + 2.5, y0 + h, x + 2.5, y0);
      ctx.stroke();
    }
    // посыпка
    const sprinkle = ['#7fb4d8', '#efc94c', '#93c47d', '#fff'];
    for (let i = 0; i < 14; i++) {
      const a = i * 2.39, r = 0.35 + ((i * 37) % 10) / 16;
      const x = 50 + Math.cos(a) * 28 * r, y = top + Math.sin(a) * 7 * r;
      ctx.fillStyle = sprinkle[i % 4];
      ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillRect(-1.2, -0.45, 2.4, 0.9); ctx.restore();
    }
    // клубника спереди
    for (const x of [30, 70]) {
      ctx.fillStyle = '#d84a55';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(x, 79, 3.6, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }

  // свечки
  const k = n > 8 ? 0.8 : 1;
  const cw = (tiny ? 5 : 3.6) * k, ch = (tiny ? 16 : 13) * k;
  candleSpots(n).forEach(([x, y], i) => {
    const [c1, c2] = CANDLE_COLORS[i % CANDLE_COLORS.length];
    const body = () => { ctx.beginPath(); ctx.rect(x - cw / 2, y - ch, cw, ch); };
    ctx.strokeStyle = INK;
    ctx.lineWidth = tiny ? 2.5 : 1.4;
    ctx.fillStyle = c1;
    body(); ctx.fill();
    if (!tiny) {
      ctx.save(); body(); ctx.clip();
      ctx.fillStyle = c2;
      for (let yy = y - ch - 4; yy < y + 2; yy += 4) {
        ctx.beginPath(); ctx.moveTo(x - cw, yy + 2); ctx.lineTo(x + cw, yy); ctx.lineTo(x + cw, yy + 1.4); ctx.lineTo(x - cw, yy + 3.4); ctx.fill();
      }
      ctx.restore();
    }
    body(); ctx.stroke();
    // фитиль
    const wy = y - ch;
    ctx.beginPath(); ctx.moveTo(x, wy); ctx.lineTo(x, wy - 1.6); ctx.stroke();
    // пламя: дрожит по высоте и наклону, у каждой свечи своя фаза
    const f = flicker(t, i * 1.9);
    const fh = (tiny ? 9 : 7.5) * k * (1 + 0.16 * f);
    const lean = 1.3 * flicker(t * 0.8, i * 3.1 + 1);
    const fx = x, fy = wy - 1.6;
    const fw = (tiny ? 3.4 : 2.5) * k;
    if (!tiny) {
      const g = ctx.createRadialGradient(fx, fy - fh * 0.45, 0.5, fx, fy - fh * 0.45, fh * 1.3);
      g.addColorStop(0, `rgba(255,220,120,${0.38 + 0.1 * f})`);
      g.addColorStop(1, 'rgba(255,220,120,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(fx, fy - fh * 0.45, fh * 1.3, 0, Math.PI * 2); ctx.fill();
    }
    const flame = (w, h) => {
      ctx.beginPath();
      ctx.moveTo(fx + lean * (h / fh), fy - h);
      ctx.bezierCurveTo(fx + w, fy - h * 0.45, fx + w, fy, fx, fy);
      ctx.bezierCurveTo(fx - w, fy, fx - w, fy - h * 0.45, fx + lean * (h / fh), fy - h);
      ctx.closePath();
    };
    ctx.fillStyle = '#f7a531';
    flame(fw, fh); ctx.fill();
    ctx.fillStyle = '#fff2b0';
    flame(fw * 0.5, fh * 0.6); ctx.fill();
  });
  ctx.restore();
}

// Цветок на стебле для сцены: 'daisy' — ромашка, 'tulip' — тюльпан, 'lily' — лилия.
export function drawFlower(ctx, size, kind = 'daisy') {
  const tiny = size < 40;
  const lw = tiny ? 5 : 2.4;
  ctx.save();
  ctx.scale(size / 100, size / 100);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;

  const head = kind === 'tulip' ? [50, 34] : kind === 'lily' ? [50, 36] : [50, 32];
  // стебель: обводка, потом зелёный
  const stem = () => { ctx.beginPath(); ctx.moveTo(50, 98); ctx.quadraticCurveTo(44, 70, head[0], head[1] + 6); };
  ctx.lineWidth = lw + (tiny ? 4 : 3);
  stem(); ctx.stroke();
  ctx.strokeStyle = '#5f8a3a';
  ctx.lineWidth = tiny ? 4 : 3;
  stem(); ctx.stroke();
  // листья
  ctx.strokeStyle = INK;
  ctx.lineWidth = tiny ? 3.5 : 1.8;
  ctx.fillStyle = '#6f9a45';
  const leaf = (x, y, len, ang, wd) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.5, -wd, len, 0);
    ctx.quadraticCurveTo(len * 0.5, wd, 0, 0);
    ctx.fill(); ctx.stroke(); ctx.restore();
  };
  if (kind === 'tulip' || kind === 'lily') {
    leaf(48, 94, 34, -1.95, 6);
    leaf(48, 90, 30, -1.05, 5.5);
  } else {
    leaf(46, 82, 18, -2.6, 5);
    leaf(47, 70, 16, -0.5, 4.5);
  }

  const [hx, hy] = head;
  if (kind === 'tulip') {
    const petal = (pts, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath(); ctx.moveTo(...pts[0]);
      for (let i = 1; i < pts.length; i += 2) ctx.quadraticCurveTo(...pts[i], ...pts[i + 1]);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    };
    ctx.lineWidth = lw;
    // боковые лепестки, потом передний
    petal([[hx - 4, hy + 12], [hx - 17, hy + 6], [hx - 12, hy - 16], [hx - 4, hy - 6], [hx + 2, hy - 13], [hx + 4, hy + 2], [hx - 4, hy + 12]], '#c94556');
    petal([[hx + 4, hy + 12], [hx + 17, hy + 6], [hx + 12, hy - 16], [hx + 4, hy - 6], [hx - 2, hy - 13], [hx - 4, hy + 2], [hx + 4, hy + 12]], '#c94556');
    petal([[hx, hy + 13], [hx - 12, hy + 6], [hx - 7, hy - 12], [hx, hy - 4], [hx + 7, hy - 12], [hx + 12, hy + 6], [hx, hy + 13]], '#e05c6c');
    if (!tiny) {
      ctx.fillStyle = 'rgba(255,255,255,.25)';
      ctx.beginPath(); ctx.ellipse(hx - 4, hy + 1, 1.8, 6, 0.2, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === 'lily') {
    ctx.lineWidth = tiny ? 3.5 : 1.8;
    // шесть заострённых лепестков: задние три, потом передние
    const pet = (a, len, wd, fill) => {
      ctx.save(); ctx.translate(hx, hy); ctx.rotate(a);
      ctx.fillStyle = fill;
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.45, -wd, len, 0);
      ctx.quadraticCurveTo(len * 0.45, wd, 0, 0);
      ctx.fill(); ctx.stroke();
      if (!tiny) {
        ctx.strokeStyle = 'rgba(200,110,130,.55)';
        ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(len * 0.55, 0); ctx.stroke();
        ctx.strokeStyle = INK;
      }
      ctx.restore();
    };
    for (let i = 0; i < 3; i++) pet(-Math.PI / 2 + Math.PI / 3 + (i * 2 * Math.PI) / 3, 20, 6, '#f1e6ea');
    for (let i = 0; i < 3; i++) pet(-Math.PI / 2 + (i * 2 * Math.PI) / 3, 23, 7, '#fbf6f2');
    // розовое сердце и тычинки
    ctx.fillStyle = 'rgba(226,128,150,.6)';
    ctx.beginPath(); ctx.arc(hx, hy, 5, 0, Math.PI * 2); ctx.fill();
    if (!tiny) {
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = '#7a8a3a';
      for (const a of [-2.2, -1.6, -1, -0.4]) {
        const ex = hx + Math.cos(a) * 11, ey = hy + Math.sin(a) * 11;
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.fillStyle = '#c4642a';
        ctx.beginPath(); ctx.ellipse(ex, ey, 1.8, 1, a, 0, Math.PI * 2); ctx.fill();
      }
    }
  } else {
    daisyHead(ctx, hx, hy, tiny ? 22 : 20, tiny ? 7 : 13, tiny ? 3.5 : 1.8, 0.1);
  }
  ctx.restore();
}

// Лицо из состояния питомца.
export function faceFor(state, now = Date.now()) {
  const face = baseFace(state, now);
  // окрас из ФроггиМаркета (неизвестный — зелёный)
  face.palette = isSkin(state?.palette) ? state.palette : 'green';
  // косметика по числу съеденных вкладок: корона заменяет шляпу, очки — к короне
  const has = (key) => (state.eaten ?? 0) >= COSMETICS.find((c) => c.key === key).at;
  face.hat = has('crown') ? 'crown' : has('hat') ? 'hat' : null;
  face.glasses = has('glasses');
  face.stage = stageFor(state, now);
  // сезонное: зимой шарф; на Новый год и день рождения колпак, на Хэллоуин ведьминская
  // шляпа — вместо шляпы/короны (очки остаются); весной ромашка за «ухом»
  const { season, holiday } = seasonFor(now, state);
  face.scarf = season === 'winter';
  face.partyHat = holiday === 'newyear' || holiday === 'birthday';
  face.holidayHat = holiday === 'halloween' ? 'witch' : null;
  face.flower = holiday === 'spring';
  if (face.partyHat || face.holidayHat) face.hat = null;
  return face;
}

function baseFace(state, now) {
  if (state.asleep) return { lid: 1, brow: 0.1, mouth: 0.15 };
  // укор: смотрит в упор, брови сдвинуты, рот вниз (сильнее фокуса)
  if (state.reproachUntil > now) return { lid: 0.12, brow: -0.8, mouth: -0.75 };
  // фокус: дремлет рядом, спокойная
  if (state.focusUntil > now) return { lid: 0.9, brow: 0.15, mouth: 0.2 };
  const tired = 1 - state.energy / 100;
  let lid = 0.3 + tired * 0.55;
  if (state.night) lid = Math.min(0.92, lid + 0.18);
  const mouth = ((state.mood - 50) / 50) * 0.8;
  let brow = 0.3;
  if (state.satiety < 30) brow += 0.4;
  if (state.mood < 40) brow += 0.4;
  if (state.mood > 80 && state.satiety > 60) brow = 0;
  return { lid, mouth, brow: Math.min(1, brow) };
}

// Idle-анимация: дыхание, моргание, зевки по ночам. now — часы анимации
// (performance.now() или Date.now(), лишь бы монотонно в пределах страницы).
const anim = { nextBlink: -1, nextYawn: -1, yawnAt: -1 };
const BLINK_MS = 160;
const YAWN_MS = 1500;

export function animateFace(face, state, now) {
  const wall = Date.now();
  const focus = state.focusUntil > wall;
  // у головастика breath — виляние хвостом, оно бодрее дыхания
  const tadpole = (face.stage ?? stageFor(state, wall)) === 'tadpole';
  const period = (state.asleep ? 900 : focus ? 750 : 600) / (tadpole ? 2.5 : 1);
  face.breath = (Math.sin(now / period) + 1) / 2;

  // зевок: ночью, не во сне, раз в 8–15 с
  const yawnNight = state.night && !state.asleep;
  if (!yawnNight) {
    anim.nextYawn = -1;
    anim.yawnAt = -1;
  } else {
    if (anim.nextYawn < 0 || anim.nextYawn - now > 20000) anim.nextYawn = now + 8000 + Math.random() * 7000;
    if (anim.yawnAt < 0 && now >= anim.nextYawn) anim.yawnAt = now;
    if (anim.yawnAt >= 0) {
      const p = (now - anim.yawnAt) / YAWN_MS;
      if (p >= 1) {
        anim.yawnAt = -1;
        anim.nextYawn = now + 8000 + Math.random() * 7000;
      } else {
        // быстро открывает, держит, медленно закрывает
        face.yawn = p < 0.3 ? smooth(p / 0.3) : p < 0.65 ? 1 : smooth((1 - p) / 0.35);
      }
    }
  }

  // моргание: не во сне, не в фокусе и не посреди зевка
  if (state.asleep || focus || face.yawn > 0) return face;
  if (anim.nextBlink < 0 || anim.nextBlink - now > 10000) anim.nextBlink = now + 2000;
  if (now > anim.nextBlink) {
    const p = (now - anim.nextBlink) / BLINK_MS;
    if (p >= 1) anim.nextBlink = now + 2500 + Math.random() * 3500;
    else face.lid = Math.max(face.lid ?? DEFAULT_FACE.lid, 1 - Math.abs(p * 2 - 1));
  }
  return face;
}

const smooth = (x) => x * x * (3 - 2 * x);
const clamp01 = (x) => Math.max(0, Math.min(1, x));

// ---- v0.9 Дела: значок дела в углу иконки (кружок со знаком), size — сторона иконки.
// Рисуется поверх лягушки; на 16 px — только самое главное.
export function drawErrandBadge(ctx, size, kind) {
  const r = size * 0.27, cx = size - r - size * 0.02, cy = r + size * 0.02;
  const lw = Math.max(1, size / 20);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.fillStyle = '#fbf6e4';
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  const k = r / 10; // знак в сетке ±10 вокруг центра
  const P = (x, y) => [cx + x * k, cy + y * k];
  const line = (pts, color, w = lw) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(...P(x, y)) : ctx.moveTo(...P(x, y)))); ctx.stroke(); };
  const blob = (x, y, rx, ry, color, rot = 0) => { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(...P(x, y), rx * k, ry * k, rot, 0, Math.PI * 2); ctx.fill(); };
  switch (kind) {
    case 'dragonflies': // стрекоза: тельце и две пары крыльев
      blob(-3.4, -2.6, 4, 1.8, '#7fb6d8', -0.5); blob(3.4, -2.6, 4, 1.8, '#7fb6d8', 0.5);
      blob(-3, 1.2, 3.4, 1.5, '#7fb6d8', 0.4); blob(3, 1.2, 3.4, 1.5, '#7fb6d8', -0.4);
      line([[0, -5], [0, 7]], '#2f5d7a', lw * 1.3);
      break;
    case 'shells': { // ракушка-гребешок
      ctx.fillStyle = '#e8a99a';
      ctx.beginPath(); ctx.moveTo(...P(0, 6)); ctx.arc(...P(0, 6), 10 * k, Math.PI * 1.15, Math.PI * 1.85); ctx.closePath(); ctx.fill();
      for (const x of [-3, 0, 3]) line([[0, 6], [x * 1.6, -2.5]], '#9a5a4c', lw * 0.8);
      break;
    }
    case 'visit': // сердечко — в гости
      ctx.fillStyle = '#d6606e';
      ctx.beginPath();
      ctx.moveTo(...P(0, 6));
      ctx.bezierCurveTo(...P(-9, 0), ...P(-5, -8), ...P(0, -3));
      ctx.bezierCurveTo(...P(5, -8), ...P(9, 0), ...P(0, 6));
      ctx.fill();
      break;
    case 'clouds': // облачко
      blob(-3.5, 1.5, 4, 3.2, '#9fb8cf'); blob(1, -1, 4.6, 4, '#9fb8cf'); blob(4.5, 2, 3.4, 2.8, '#9fb8cf'); blob(0, 3, 6, 2, '#9fb8cf');
      break;
    case 'dam': // веточка с листиком
      line([[-7, 5], [7, -5]], '#7a5636', lw * 1.6);
      blob(1.5, 2.5, 3.2, 1.6, '#6c8a4a', 0.6);
      break;
    case 'pearl': // жемчужина с бликом
      blob(0, 0, 5.5, 5.5, '#dfe3ea'); blob(-1.8, -1.8, 1.6, 1.3, '#ffffff');
      ctx.strokeStyle = '#8b93a3'; ctx.lineWidth = lw * 0.8; ctx.beginPath(); ctx.arc(...P(0, 0), 5.5 * k, 0, Math.PI * 2); ctx.stroke();
      break;
    case 'reeds': // нота — поёт в камышах
      line([[3, -7], [3, 4]], INK, lw * 1.2);
      line([[3, -7], [7, -5]], INK, lw * 1.2);
      blob(0.5, 4.5, 3, 2.2, INK, -0.4);
      break;
    default: break;
  }
  ctx.restore();
}
