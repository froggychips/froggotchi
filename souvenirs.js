// Сувениры из писем пруда: ракушка, камешек, перо, жёлудь, бутылочка с запиской, клевер.
// Рисуются процедурно на canvas в стиле лягушки (frog.js): сначала толстая тёмная обводка всех
// частей, поверх — заливка мягкими цветами, тонкие детали тем же «чернилом». Без картинок.
//
// export function drawSouvenir(ctx, kind, x, y, size, { dark = false, t = 0 } = {})
//   центр (x, y), size — сторона квадрата в единицах ctx; t (мс) — лёгкое покачивание/блик,
//   0 — статичная картинка. dark — мягкий светлый ореол, чтобы контур читался на тёмной воде.
//   Неизвестный kind — ничего не рисует и возвращает false.
// export const SOUVENIR_EMOJI — фолбэк, если модуль не загрузился (album/popup грузят его лениво)
// export const SOUVENIR_KINDS — порядок как SOUVENIRS в state.js
// export function souvenirCanvas(kind, cssSize, opts) → <canvas> нужного размера с учётом devicePixelRatio

const INK = '#1d2616';

export const SOUVENIR_KINDS = ['shell', 'pebble', 'feather', 'acorn', 'bottle', 'clover'];
export const SOUVENIR_EMOJI = { shell: '🐚', pebble: '🪨', feather: '🪶', acorn: '🌰', bottle: '🍾', clover: '🍀' };

// Обводка + заливка: parts — [[pathFn, fill], …]; сначала все контуры, потом все заливки
function inked(ctx, parts, lw) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  for (const [p] of parts) { p(); ctx.stroke(); }
  for (const [p, fill] of parts) { p(); ctx.fillStyle = fill; ctx.fill(); }
}

function grad(ctx, x0, y0, x1, y1, a, b) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  return g;
}

function detail(ctx, w, alpha = 1) {
  ctx.strokeStyle = alpha < 1 ? `rgba(29,38,22,${alpha})` : INK;
  ctx.lineWidth = w;
}

function shine(ctx, x, y, rx, ry, rot = 0, a = 0.55) {
  ctx.fillStyle = `rgba(255,255,255,${a})`;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); ctx.fill();
}

// ---------- шесть предметов, сетка 100×100, центр (50, 50) ----------

// ракушка-гребешок: веер с волнистым краем, «ушки» у замка, рёбра
function shell(ctx, lw, small) {
  const N = 6, cx = 50, cy = 80, R = 40;
  const a0 = Math.PI * 1.1, a1 = Math.PI * 1.9;
  const fan = () => {
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy);
    for (let i = 0; i < N; i++) {
      const aa = a0 + ((a1 - a0) * i) / N, ab = a0 + ((a1 - a0) * (i + 1)) / N, am = (aa + ab) / 2;
      if (i === 0) ctx.lineTo(cx + Math.cos(aa) * R, cy + Math.sin(aa) * R);
      ctx.quadraticCurveTo(cx + Math.cos(am) * (R + 9), cy + Math.sin(am) * (R + 9), cx + Math.cos(ab) * R, cy + Math.sin(ab) * R);
    }
    ctx.lineTo(cx + 9, cy);
    ctx.closePath();
  };
  const ears = () => {
    ctx.beginPath();
    ctx.moveTo(cx - 17, cy - 6); ctx.lineTo(cx + 17, cy - 6); ctx.lineTo(cx + 12, cy + 7); ctx.lineTo(cx - 12, cy + 7); ctx.closePath();
  };
  inked(ctx, [[ears, '#e2a593'], [fan, grad(ctx, 0, 30, 0, 85, '#f8d6c4', '#e49f8d')]], lw);
  if (!small) {
    detail(ctx, 2.4, 0.55);
    for (let i = 1; i < N; i++) {
      const a = a0 + ((a1 - a0) * i) / N;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 7, cy + Math.sin(a) * 7); ctx.lineTo(cx + Math.cos(a) * (R - 3), cy + Math.sin(a) * (R - 3)); ctx.stroke();
    }
  }
  shine(ctx, 38, 50, 7, 3.5, -0.6, 0.5);
}

// камешек: плоская галька с белой полоской «на счастье»
function pebble(ctx, lw, small) {
  const body = () => { ctx.beginPath(); ctx.ellipse(50, 56, 36, 26, -0.18, 0, Math.PI * 2); };
  inked(ctx, [[body, grad(ctx, 0, 30, 0, 82, '#c5cdc8', '#8d9b96')]], lw);
  ctx.save();
  body(); ctx.clip();
  ctx.strokeStyle = '#f1eee2';
  ctx.lineWidth = small ? 7 : 6;
  ctx.beginPath(); ctx.moveTo(24, 40); ctx.bezierCurveTo(40, 60, 58, 50, 78, 74); ctx.stroke();
  if (!small) {
    ctx.fillStyle = 'rgba(29,38,22,.25)';
    for (const [x, y, r] of [[64, 44, 1.8], [36, 66, 1.5], [58, 70, 1.3], [44, 42, 1.2]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
  shine(ctx, 38, 42, 9, 4, -0.35, 0.55);
}

// перо: изогнутое опахало на стержне, пара «расщепов» по краю
function feather(ctx, lw, small) {
  const vane = () => {
    ctx.beginPath();
    ctx.moveTo(30, 80);
    ctx.bezierCurveTo(14, 58, 34, 22, 76, 12);
    ctx.lineTo(60, 32); ctx.lineTo(70, 30); // расщеп справа сверху
    ctx.bezierCurveTo(70, 52, 54, 70, 30, 80);
    ctx.closePath();
  };
  const quill = () => { ctx.beginPath(); ctx.moveTo(30, 79); ctx.lineTo(22, 92); };
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = lw + 3.5; quill(); ctx.stroke();
  inked(ctx, [[vane, grad(ctx, 70, 14, 30, 80, '#a9d2dc', '#6f9db4')]], lw);
  // светлый кончик
  ctx.save(); vane(); ctx.clip();
  ctx.fillStyle = '#eef0e2';
  ctx.beginPath(); ctx.ellipse(72, 16, 13, 10, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#f1eee2'; ctx.lineWidth = 3.2; quill(); ctx.stroke();
  detail(ctx, small ? 3.2 : 2.6);
  ctx.beginPath(); ctx.moveTo(30, 80); ctx.bezierCurveTo(40, 58, 52, 38, 72, 16); ctx.stroke();
  if (!small) {
    detail(ctx, 1.8, 0.45);
    for (const k of [0.3, 0.45, 0.6]) {
      const x = 30 + (72 - 30) * k, y = 80 + (16 - 80) * k;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 12, y - 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 7, y + 8); ctx.stroke();
    }
  }
}

// жёлудь: тёплый орешек, шапочка в «чешуйках», хвостик
function acorn(ctx, lw, small) {
  const nut = () => {
    ctx.beginPath();
    ctx.moveTo(27, 46);
    ctx.bezierCurveTo(25, 72, 42, 88, 50, 92);
    ctx.bezierCurveTo(58, 88, 75, 72, 73, 46);
    ctx.closePath();
  };
  const cap = () => {
    ctx.beginPath();
    ctx.moveTo(20, 50);
    ctx.bezierCurveTo(20, 24, 80, 24, 80, 50);
    ctx.quadraticCurveTo(50, 58, 20, 50);
    ctx.closePath();
  };
  const stem = () => { ctx.beginPath(); ctx.moveTo(50, 31); ctx.quadraticCurveTo(52, 20, 60, 15); };
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = lw + 4; stem(); ctx.stroke();
  inked(ctx, [[nut, grad(ctx, 0, 45, 0, 92, '#d9a066', '#a8693a')], [cap, grad(ctx, 0, 28, 0, 56, '#a3845a', '#7a5e3c')]], lw);
  ctx.strokeStyle = '#7a5e3c'; ctx.lineWidth = 4; stem(); ctx.stroke();
  if (!small) {
    ctx.save(); cap(); ctx.clip();
    detail(ctx, 1.8, 0.4);
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath(); ctx.moveTo(50 + i * 9 - 12, 30); ctx.lineTo(50 + i * 9 + 8, 56); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(50 + i * 9 + 12, 30); ctx.lineTo(50 + i * 9 - 8, 56); ctx.stroke();
    }
    ctx.restore();
    // кончик
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(50, 90, 2.6, 0, Math.PI * 2); ctx.fill();
  }
  shine(ctx, 38, 62, 5, 10, 0.2, 0.4);
}

// бутылочка с запиской: стекло, пробка, свёрнутый листок с красной ниткой
function bottle(ctx, lw, small, t) {
  ctx.save();
  ctx.translate(50, 52);
  ctx.rotate(-0.42 + (t ? Math.sin(t / 1400) * 0.05 : 0));
  ctx.translate(-50, -52);
  const body = () => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(31, 38, 38, 54, 13) : ctx.rect(31, 38, 38, 54); };
  const neck = () => {
    ctx.beginPath();
    ctx.moveTo(40, 42); ctx.quadraticCurveTo(41, 28, 43, 22); ctx.lineTo(57, 22); ctx.quadraticCurveTo(59, 28, 60, 42); ctx.closePath();
  };
  const cork = () => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(41.5, 9, 17, 16, 4) : ctx.rect(41.5, 9, 17, 16); };
  const glass = grad(ctx, 30, 0, 70, 0, 'rgba(170,215,200,.95)', 'rgba(110,170,160,.95)');
  inked(ctx, [[cork, '#c99a5e'], [neck, glass], [body, glass]], lw);
  // листок внутри
  ctx.save(); body(); ctx.clip();
  ctx.fillStyle = '#f6efd9';
  ctx.strokeStyle = 'rgba(29,38,22,.55)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(41, 50, 18, 32, 5) : ctx.rect(41, 50, 18, 32); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#c84a4a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(40, 66); ctx.lineTo(60, 66); ctx.stroke();
  ctx.restore();
  if (!small) {
    detail(ctx, 1.8, 0.45);
    ctx.beginPath(); ctx.moveTo(45, 13.5); ctx.lineTo(55, 13.5); ctx.moveTo(45, 19); ctx.lineTo(55, 19); ctx.stroke();
  }
  // блик на стекле, при t чуть «бегает»
  const g = t ? 0.45 + Math.sin(t / 900) * 0.15 : 0.55;
  ctx.fillStyle = `rgba(255,255,255,${g})`;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(35, 46, 5, 34, 2.5) : ctx.rect(35, 46, 5, 34); ctx.fill();
  ctx.restore();
}

// четырёхлистный клевер: четыре листка-сердечка и стебелёк
function clover(ctx, lw, small, t) {
  const cx = 50, cy = 44;
  const sway = t ? Math.sin(t / 1700) * 0.06 : 0;
  const leaf = (a) => () => {
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(a + sway);
    ctx.beginPath();
    // сердечко «острием» к центру
    ctx.moveTo(0, -2);
    ctx.bezierCurveTo(-4, -14, -24, -16, -20, -30);
    ctx.bezierCurveTo(-17, -40, -4, -38, 0, -30);
    ctx.bezierCurveTo(4, -38, 17, -40, 20, -30);
    ctx.bezierCurveTo(24, -16, 4, -14, 0, -2);
    ctx.closePath();
    ctx.restore();
  };
  const stem = () => { ctx.beginPath(); ctx.moveTo(cx, cy + 4); ctx.bezierCurveTo(cx + 4, cy + 22, cx + 16, cy + 34, cx + 22, cy + 46); };
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = lw + 4; stem(); ctx.stroke();
  const angles = [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4];
  const fill = grad(ctx, 0, 6, 0, 84, '#a8d07e', '#5f9a46');
  inked(ctx, angles.map((a) => [leaf(a), fill]), lw);
  ctx.strokeStyle = '#6fa64e'; ctx.lineWidth = 4; stem(); ctx.stroke();
  for (const a of angles) { ctx.save(); ctx.translate(cx, cy); ctx.rotate(a + sway); shine(ctx, -10, -28, 4, 2.4, -0.5, 0.45); ctx.restore(); }
  if (!small) {
    ctx.save();
    ctx.translate(cx, cy);
    detail(ctx, 1.8, 0.4);
    for (const a of angles) { ctx.save(); ctx.rotate(a + sway); ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, -26); ctx.stroke(); ctx.restore(); }
    ctx.restore();
  }
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(cx, cy, 3.2, 0, Math.PI * 2); ctx.fill();
}

const DRAW = { shell, pebble, feather, acorn, bottle, clover };

export function drawSouvenir(ctx, kind, x, y, size, { dark = false, t = 0 } = {}) {
  const fn = DRAW[kind];
  if (!fn || !ctx || !(size > 0)) return false;
  const small = size < 30;
  // толщина обводки в сетке 100: на мелких — толще, чтобы контур не худел (как у лягушки)
  const lw = small ? 10 : size < 60 ? 7 : 5.5;
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 100, size / 100);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (dark) {
    // мягкий ореол: тёмный контур не тонет в тёмной воде
    const g = ctx.createRadialGradient(50, 52, 10, 50, 52, 54);
    g.addColorStop(0, 'rgba(230,236,214,.22)');
    g.addColorStop(1, 'rgba(230,236,214,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-4, -4, 108, 108);
  }
  // мягкая тень снизу — «лежит» на поверхности
  ctx.fillStyle = 'rgba(0,0,0,.14)';
  ctx.beginPath(); ctx.ellipse(50, 94, 30, 5, 0, 0, Math.PI * 2); ctx.fill();
  try { fn(ctx, lw, small, t); } finally { ctx.restore(); }
  return true;
}

export function souvenirCanvas(kind, cssSize = 32, opts = {}) {
  const dpr = globalThis.devicePixelRatio || 1;
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.max(1, Math.round(cssSize * dpr));
  cv.style.width = cv.style.height = `${cssSize}px`;
  const ctx = cv.getContext('2d');
  drawSouvenir(ctx, kind, cv.width / 2, cv.height / 2, cv.width, opts);
  return cv;
}
