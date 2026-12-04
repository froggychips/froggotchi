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

const INK = '#1d2616';
const SKIN_TOP = '#7f9d5a';
const SKIN_BOTTOM = '#557038';
const LID = '#6c8a4a';
const BELLY = '#a6b982';
const EYE = '#e6e3a3';

export const DEFAULT_FACE = { lid: 0.45, brow: 0.5, mouth: 0.35, mouthOpen: 0, look: 0, breath: 0, joy: 0, shiftX: 0 };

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
  const body = [head, bumpL, bumpR];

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
    const lid = joyful ? 1 : f.lid;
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
  if (f.mouthOpen > 0.05) {
    const h = 2 + f.mouthOpen * 7;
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

  ctx.restore();
}

// Лицо из состояния питомца.
export function faceFor(state) {
  if (state.asleep) return { lid: 1, brow: 0.1, mouth: 0.15 };
  const tired = 1 - state.energy / 100;
  const lid = 0.3 + tired * 0.55;
  const mouth = ((state.mood - 50) / 50) * 0.8;
  let brow = 0.3;
  if (state.satiety < 30) brow += 0.4;
  if (state.mood < 40) brow += 0.4;
  if (state.mood > 80 && state.satiety > 60) brow = 0;
  return { lid, mouth, brow: Math.min(1, brow) };
}
