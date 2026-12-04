// Рисует лягушку на canvas. Координаты — в условной сетке 100×100,
// масштабируется под любой размер (иконка 16px, попап 200px).
//
// face:
//   lid       0..1   насколько прикрыты глаза (0 — открыты, 1 — закрыты)
//   brow     -1..1   брови: >0 — домиком (грусть/тревога), <0 — сдвинуты (злость)
//   mouth    -1..1   рот: <0 — грустный, >0 — ухмылка
//   mouthOpen 0..1   открытый рот (ест)
//   look     -1..1   куда смотрят зрачки по горизонтали
//   breath    0..1   фаза «дыхания» (лёгкое сплющивание)
//   joy       0..1   >0.5 — зажмурилась от удовольствия (глаза ^ ^)
//   shiftX           сдвиг по горизонтали (мотает головой)
//   tongue    0..1   язык: 0 — во рту, 1 — выстрелил почти в правый верхний угол
//   yawn      0..1   зевок (рот вертикальным овалом, глаза прищурены)
//   hat       null | 'hat' | 'crown' — головной убор между бугорками глаз
//   glasses   bool   круглые очки

const INK = '#1d2616';
const SKIN_TOP = '#7f9d5a';
const SKIN_BOTTOM = '#557038';
const LID = '#6c8a4a';
const BELLY = '#a6b982';
const EYE = '#e6e3a3';
const TONGUE = '#d9707f';
const HAT = '#2e3328';
const HAT_BAND = '#8c3b3b';
const GOLD = '#d4ad48';
const GOLD_DARK = '#a9822c';
const GEM = '#b8465a';

// косметика за съеденные вкладки
export const COSMETICS = [{ at: 50, key: 'hat' }, { at: 200, key: 'crown' }, { at: 500, key: 'glasses' }];

export const DEFAULT_FACE = { lid: 0.45, brow: 0.5, mouth: 0.35, mouthOpen: 0, look: 0, breath: 0, joy: 0, shiftX: 0, tongue: 0, yawn: 0, hat: null, glasses: false };

export function drawFrog(ctx, size, face = {}) {
  const f = { ...DEFAULT_FACE, ...face };
  const tiny = size < 40;

  ctx.save();
  ctx.clearRect(0, 0, size, size);
  ctx.scale(size / 100, size / 100);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.translate(f.shiftX, 0);

  // дыхание: чуть шире и ниже, опора — низ картинки
  const b = f.breath * 0.025;
  ctx.translate(50, 98);
  ctx.scale(1 + b, 1 - b);
  ctx.translate(-50, -98);

  const head = () => { ctx.beginPath(); ctx.ellipse(50, 66, 45, 30, 0, 0, Math.PI * 2); };
  const bumpL = () => { ctx.beginPath(); ctx.arc(31, 40, 17, 0, Math.PI * 2); };
  const bumpR = () => { ctx.beginPath(); ctx.arc(69, 40, 17, 0, Math.PI * 2); };
  // под головным убором заливаем ложбинку между бугорками, иначе в ней просвечивает фон
  const bridge = () => { ctx.beginPath(); ctx.ellipse(50, 33, 10, 7, 0, 0, Math.PI * 2); };
  const body = f.hat ? [head, bumpL, bumpR, bridge] : [head, bumpL, bumpR];

  // общий контур: сначала толстая обводка всех частей, потом заливка поверх
  ctx.strokeStyle = INK;
  ctx.lineWidth = tiny ? 9 : 5;
  body.forEach((p) => { p(); ctx.stroke(); });
  const skin = ctx.createLinearGradient(0, 22, 0, 96);
  skin.addColorStop(0, SKIN_TOP);
  skin.addColorStop(1, SKIN_BOTTOM);
  ctx.fillStyle = skin;
  body.forEach((p) => { p(); ctx.fill(); });

  // светлое горло
  ctx.save();
  head(); ctx.clip();
  ctx.fillStyle = BELLY;
  ctx.beginPath(); ctx.ellipse(50, 96, 34, 16, 0, 0, Math.PI * 2); ctx.fill();
  if (!tiny) {
    ctx.strokeStyle = 'rgba(29,38,22,.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();

  // блик на макушке
  if (!tiny) {
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    ctx.beginPath(); ctx.ellipse(40, 52, 14, 5, -0.2, 0, Math.PI * 2); ctx.fill();
  }

  // глаза
  for (const [cx, side] of [[31, -1], [69, 1]]) {
    const cy = 41;
    const r = 11;
    const joyful = f.joy > 0.5;
    const yawnLid = f.yawn > 0 ? 0.45 + f.yawn * 0.35 : 0;
    const lid = joyful ? 1 : Math.max(f.lid, yawnLid);
    const lidY = cy - r + Math.min(1, Math.max(0, lid)) * 2 * r;

    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = EYE; ctx.fill();
    ctx.clip();
    const px = cx + f.look * 3.5;
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(px, cy + 3, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(px + 2, cy + 1, 1.7, 0, Math.PI * 2); ctx.fill();
    // веко
    ctx.fillStyle = LID;
    ctx.fillRect(cx - r - 1, cy - r - 1, 2 * r + 2, lidY - (cy - r) + 1);
    ctx.restore();

    ctx.strokeStyle = INK;
    ctx.lineWidth = tiny ? 4 : 2.2;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();

    // край века
    const dy = lidY - cy;
    if (joyful) {
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy + 4);
      ctx.quadraticCurveTo(cx, cy - 5, cx + 7, cy + 4);
      ctx.stroke();
    } else if (lid >= 0.97) {
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy + 2);
      ctx.quadraticCurveTo(cx, cy + 7, cx + 7, cy + 2);
      ctx.stroke();
    } else if (lid > 0.03 && Math.abs(dy) < r) {
      const w = Math.sqrt(r * r - dy * dy);
      ctx.beginPath();
      ctx.moveTo(cx - w, lidY);
      ctx.quadraticCurveTo(cx, lidY + 1.5, cx + w, lidY);
      ctx.stroke();
    }

    // бровь: внешний конец ниже, внутренний поднимается при тревоге
    const outerX = cx + side * 13;
    const innerX = cx - side * 11;
    const innerY = 22 - f.brow * 6;
    const outerY = 25 + f.brow * 2;
    ctx.lineWidth = tiny ? 7 : 4.5;
    ctx.beginPath();
    ctx.moveTo(outerX, outerY);
    ctx.quadraticCurveTo(cx, Math.min(innerY, outerY) - 5, innerX, innerY);
    ctx.stroke();
  }

  // ноздри
  if (!tiny) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(43, 58); ctx.lineTo(44.5, 60); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(57, 58); ctx.lineTo(55.5, 60); ctx.stroke();
  }

  // рот
  ctx.strokeStyle = INK;
  ctx.lineWidth = tiny ? 5 : 2.6;
  const tongue = Math.max(0, Math.min(1, f.tongue));
  const yawn = Math.max(0, Math.min(1, f.yawn));
  const open = Math.max(f.mouthOpen, tongue > 0.02 ? 0.45 : 0);
  if (yawn > 0.05) {
    // зевок: овал вытягивается вертикально
    const h = 3 + yawn * 9;
    const w = 10 - yawn * 3;
    const cy = 74 + yawn * 1.5;
    ctx.fillStyle = '#3b1f1a';
    ctx.beginPath(); ctx.ellipse(51, cy, w, h, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.ellipse(51, cy, w, h, 0, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#c8636a';
    ctx.beginPath(); ctx.ellipse(51, cy + h, w * 0.75, h * 0.45, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  } else if (open > 0.05) {
    const h = 2 + open * 7;
    ctx.fillStyle = '#3b1f1a';
    ctx.beginPath(); ctx.ellipse(51, 74, 11, h, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.ellipse(51, 74, 11, h, 0, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#c8636a';
    ctx.beginPath(); ctx.ellipse(51, 74 + h, 8, h * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  } else {
    const m = Math.max(-1, Math.min(1, f.mouth));
    ctx.beginPath();
    ctx.moveTo(31, 73);
    ctx.quadraticCurveTo(51, 73 + m * 9, 70, 72);
    if (m > 0.2) ctx.quadraticCurveTo(73, 71.5, 74, 68); // ухмылка загибается вверх
    ctx.stroke();
  }

  if (f.glasses) drawGlasses(ctx, tiny);
  if (f.hat === 'hat') drawHat(ctx, tiny);
  else if (f.hat === 'crown') drawCrown(ctx, tiny);
  if (tongue > 0.02) drawTongue(ctx, tongue, tiny);

  ctx.restore();
}

// Язык летит по кривой изо рта к правому верхнему углу; t — какая часть пути пройдена.
function drawTongue(ctx, t, tiny) {
  const p0 = [56, 74], c = [99, 66], p1 = [90, 10];
  // де Кастельжо: обрезаем квадратичную кривую на параметре t
  const lerp = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const q0 = lerp(p0, c, t);
  const end = lerp(q0, lerp(c, p1, t), t);
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]);
    ctx.quadraticCurveTo(q0[0], q0[1], end[0], end[1]);
  };
  const w = tiny ? 6 : 4.5;
  const r = (tiny ? 5.5 : 4.5) * (0.6 + 0.4 * t);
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
  ctx.beginPath(); ctx.arc(end[0], end[1], r - (tiny ? 1.5 : 1.1), 0, Math.PI * 2); ctx.fill();
  if (!tiny) {
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.beginPath(); ctx.arc(end[0] - 1.3, end[1] - 1.3, r * 0.3, 0, Math.PI * 2); ctx.fill();
  }
}

// Котелок: компактный, сидит в ложбинке между бугорками глаз.
function drawHat(ctx, tiny) {
  ctx.save();
  ctx.translate(50, 0);
  ctx.rotate(-0.08);
  ctx.translate(-50, 0);
  ctx.strokeStyle = INK;
  ctx.lineWidth = tiny ? 4 : 2.6;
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
function drawCrown(ctx, tiny) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = tiny ? 3.6 : 2.4;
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
  ctx.lineWidth = tiny ? 2.6 : 1.8;
  ctx.stroke();
  if (!tiny) {
    // шарики на зубцах и камень в ободе
    ctx.fillStyle = GOLD;
    ctx.lineWidth = 1.8;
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
function drawGlasses(ctx, tiny) {
  const r = 13.5;
  ctx.strokeStyle = INK;
  ctx.lineWidth = tiny ? 3 : 1.8;
  for (const cx of [31, 69]) {
    ctx.beginPath(); ctx.arc(cx, 41, r, 0, Math.PI * 2);
    if (!tiny) { ctx.fillStyle = 'rgba(225,240,245,.1)'; ctx.fill(); }
    ctx.stroke();
    if (!tiny) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.lineWidth = 1.4;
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

// Лицо из состояния питомца.
export function faceFor(state, now = Date.now()) {
  const face = baseFace(state, now);
  // косметика по числу съеденных вкладок: корона заменяет шляпу, очки — к короне
  const has = (key) => (state.eaten ?? 0) >= COSMETICS.find((c) => c.key === key).at;
  face.hat = has('crown') ? 'crown' : has('hat') ? 'hat' : null;
  face.glasses = has('glasses');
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
  face.breath = (Math.sin(now / (state.asleep ? 900 : focus ? 750 : 600)) + 1) / 2;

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
