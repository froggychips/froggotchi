// Открытка пруда: PNG 1200×800 — пруд, кувшинка, лягушка с семьёй, открытый декор,
// сезон/праздник и подпись. Ничего не анимирует и не трогает DOM, кроме canvas/OffscreenCanvas.
//
// makePostcard(state, { lang, theme, season, t, now }) → Promise<Blob> (image/png)
//   lang   'ru' | 'en' (по умолчанию en) — для имён по умолчанию и даты
//   theme  'light' | 'dark'
//   season строка сезона ('winter'|'spring'|'summer'|'autumn'), строка праздника
//          ('newyear'|'halloween'|'birthday'|'spring') или объект seasonFor(); по умолчанию — seasonFor(now, state)
//   t      (key, subs) → строка локали; если ключа нет (вернулся сам key или пусто) — встроенный текст
//   now    метка времени (по умолчанию Date.now())

import { drawFrog, drawEggs, drawCake, drawPumpkin, drawFlower, faceFor, seasonFor, stageFor, PALETTES } from './frog.js';
import { nameOf, broodStage, decorFor } from './state.js';

export const POSTCARD_W = 1200;
export const POSTCARD_H = 800;

const DAY = 24 * 3600 * 1000;
const SEASONS = ['winter', 'spring', 'summer', 'autumn'];
const HOLIDAY_SEASON = { newyear: 'winter', halloween: 'autumn', spring: 'spring' };

// сцена внутри «бумажной» рамки
const SX = 36, SY = 36, SW = 1128, SH = 592;

// встроенные строки на случай, если в локали ключа нет
const FALLBACK = {
  en: {
    postcard_greet_winter: 'Greetings from a frozen pond',
    postcard_greet_spring: 'Spring has reached the pond',
    postcard_greet_summer: 'Warm greetings from the pond',
    postcard_greet_autumn: 'Leaves are falling into the pond',
    postcard_greet_newyear: 'Happy New Year from the pond!',
    postcard_greet_halloween: 'Spooky croaks from the pond',
    postcard_greet_birthday: 'Birthday at the pond!',
    postcard_pair: '$1 & $2',
    postcard_days_one: 'Together for $1 day',
    postcard_days_other: 'Together for $1 days',
    postcard_eaten: 'Tabs eaten: $1',
    postcard_wish: 'Wish you were here. It’s a bit damp.',
  },
  ru: {
    postcard_greet_winter: 'Привет из замёрзшего пруда',
    postcard_greet_spring: 'В пруд пришла весна',
    postcard_greet_summer: 'Тёплый привет из пруда',
    postcard_greet_autumn: 'В пруд падают листья',
    postcard_greet_newyear: 'С Новым годом из пруда!',
    postcard_greet_halloween: 'Жуткое ква из пруда',
    postcard_greet_birthday: 'В пруду день рождения!',
    postcard_pair: '$1 и $2',
    postcard_days_one: 'Вместе $1 день',
    postcard_days_few: 'Вместе $1 дня',
    postcard_days_many: 'Вместе $1 дней',
    postcard_days_other: 'Вместе $1 дня',
    postcard_eaten: 'Съедено вкладок: $1',
    postcard_wish: 'Жаль, тебя тут нет. Тут слегка сыро.',
  },
};

function canvas(w, h) {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function toBlob(cv) {
  if (cv.convertToBlob) return cv.convertToBlob({ type: 'image/png' });
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), 'image/png'));
}

// детерминированный ГСЧ — открытка одного дня одинаковая
function prng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function resolveSeason(opt, state, now) {
  const real = seasonFor(now, state);
  if (opt && typeof opt === 'object' && SEASONS.includes(opt.season)) return { ...real, ...opt };
  if (typeof opt === 'string') {
    if (opt === 'birthday') {
      return { season: real.season, holiday: 'birthday', candles: real.candles ?? candlesFor(state, now), birthdayUnit: real.birthdayUnit };
    }
    if (HOLIDAY_SEASON[opt]) return { season: HOLIDAY_SEASON[opt], holiday: opt };
    if (SEASONS.includes(opt)) return opt === real.season ? real : { season: opt, holiday: opt === 'spring' ? 'spring' : null };
  }
  return real;
}

function candlesFor(state, now) {
  if (!Number.isFinite(state?.born)) return 1;
  const b = new Date(state.born), d = new Date(now);
  const months = (d.getFullYear() - b.getFullYear()) * 12 + d.getMonth() - b.getMonth();
  return months >= 12 ? Math.floor(months / 12) : Math.max(1, months);
}

// ---------- палитры ----------

function paletteFor(theme, season, holiday) {
  const dark = theme === 'dark';
  const winter = season === 'winter';
  const c = dark
    ? {
      paper: '#1a2124', paperEdge: '#10161a', ink: '#e3e8d6', muted: 'rgba(227,232,214,.62)',
      waterTop: winter ? '#08111a' : '#0d1a20', waterBottom: winter ? '#13263a' : '#1a3134',
      ring: 'rgba(170,200,215,', pad: winter ? ['#36503a', '#22352a'] : ['#3f5a35', '#2b4126'],
      vein: 'rgba(0,0,0,.28)', edge: '#15211a', snow: winter ? ['#e8eff5', '#aebdcb'] : null,
      glow: 'rgba(230,235,200,.08)', stamp: '#2a3439', post: 'rgba(205,215,235,.38)',
    }
    : {
      paper: '#f6f0e1', paperEdge: '#e5dcc6', ink: '#1d2616', muted: 'rgba(29,38,22,.6)',
      waterTop: winter ? '#d3e1ea' : season === 'autumn' ? '#e4e6cf' : '#dcebe0',
      waterBottom: winter ? '#7f9db0' : season === 'autumn' ? '#a7bfa3' : '#9cc2b2',
      ring: winter ? 'rgba(60,95,115,' : 'rgba(50,100,90,', pad: winter ? ['#7fa06a', '#557a4a'] : ['#8fb565', '#5f8a3e'],
      vein: 'rgba(40,60,20,.25)', edge: winter ? '#3a5236' : '#3d5a28', snow: winter ? ['#ffffff', '#d5e2ec'] : null,
      glow: 'rgba(255,255,255,.4)', stamp: '#fffaf0', post: 'rgba(70,60,110,.42)',
    };
  if (holiday === 'halloween' && !dark) { c.waterTop = '#d9dcc8'; c.waterBottom = '#8fa596'; }
  c.dark = dark;
  c.winter = winter;
  return c;
}

function reedColors(c, season) {
  const d = c.dark;
  if (season === 'winter') {
    return d ? { leaf: ['#6b5e45', '#5a4f3a'], stem: '#62573f', head: '#3e2e20', snow: '#cfd9e2' }
      : { leaf: ['#c2ab7a', '#a8915f'], stem: '#a99262', head: '#6a4a30', snow: '#ffffff' };
  }
  if (season === 'autumn') {
    return d ? { leaf: ['#6e6630', '#5a5a2c'], stem: '#5e5a2c', head: '#45301e' }
      : { leaf: ['#c9a944', '#9f9a46'], stem: '#a8973e', head: '#6e4526' };
  }
  return d ? { leaf: ['#3f6034', '#2f4c2a'], stem: '#3b5a2f', head: '#4a301d' }
    : { leaf: ['#6f9a48', '#4f7a34'], stem: '#5f8a3e', head: '#734828' };
}

// ---------- примитивы сцены ----------

function lilyPad(ctx, x, y, rx, ry, rot, c) {
  const notch = 0.32;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  ctx.rotate(rot);
  const g = ctx.createRadialGradient(-rx * 0.2, -rx * 0.2, rx * 0.1, 0, 0, rx);
  g.addColorStop(0, c.pad[0]);
  g.addColorStop(1, c.pad[1]);
  const shape = () => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, rx, notch / 2, Math.PI * 2 - notch / 2);
    ctx.closePath();
  };
  shape();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = Math.max(1, rx * 0.025);
  ctx.strokeStyle = c.edge;
  ctx.stroke();
  ctx.strokeStyle = c.vein;
  ctx.lineWidth = Math.max(0.8, rx * 0.012);
  for (let i = 1; i < 9; i++) {
    const a = notch / 2 + (i / 9) * (Math.PI * 2 - notch);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * rx * 0.92, Math.sin(a) * rx * 0.92); ctx.stroke();
  }
  if (c.snow) {
    ctx.save();
    shape(); ctx.clip();
    ctx.rotate(-rot);
    const sg = ctx.createRadialGradient(-rx * 0.15, -rx * 0.35, rx * 0.05, 0, -rx * 0.1, rx * 0.95);
    sg.addColorStop(0, c.snow[0]);
    sg.addColorStop(1, c.snow[1]);
    ctx.fillStyle = sg;
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const wob = 1 + Math.sin(a * 5 + rx) * 0.06 + Math.sin(a * 9) * 0.03;
      const px = Math.cos(a) * rx * 0.86 * wob, py = -rx * 0.08 + Math.sin(a) * rx * 0.8 * wob;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

// спрайт: frog.js рисует в квадрат и сам чистит его — рисуем в отдельный canvas и переносим
function sprite(size, draw) {
  const px = Math.max(8, Math.round(size));
  const cv = canvas(px, px);
  const cx = cv.getContext('2d');
  draw(cx, px);
  return cv;
}
// опора — середина нижнего края
function blitFrog(ctx, face, x, y, size) {
  ctx.drawImage(sprite(size * 2, (cx, px) => drawFrog(cx, px, face)), x - size / 2, y - size, size, size);
}
function blitWith(ctx, size, x, y, draw) {
  ctx.drawImage(sprite(size * 2, draw), x - size / 2, y - size, size, size);
}

function ripple(ctx, x, y, r, c, a = 0.35) {
  for (let k = 0; k < 2; k++) {
    const rad = r * (1 - k * 0.35);
    ctx.beginPath();
    ctx.ellipse(x, y, rad, rad * 0.35, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `${c.ring}${(a * (1 - k * 0.4)).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function drawReeds(ctx, c, season, rnd, groups) {
  const rc = reedColors(c, season);
  ctx.save();
  ctx.lineCap = 'round';
  const items = [];
  for (const g of groups) {
    for (let i = 0; i < g.n * 2; i++) {
      const leaf = i % 2 === 1;
      items.push({
        leaf, g,
        x: g.x + (rnd() - 0.5) * g.spread * 2,
        y: g.y + (rnd() - 0.5) * 10,
        h: g.h * (leaf ? 0.55 + rnd() * 0.45 : 0.7 + rnd() * 0.35),
        lean: g.lean + (rnd() - 0.5) * (leaf ? 0.5 : 0.18),
        w: leaf ? 7 + rnd() * 4 : 2.6 + rnd() * 1.2,
        cattail: !leaf && rnd() < 0.75,
        shade: rnd(),
      });
    }
  }
  items.sort((a, b) => a.y - b.y);
  let perch = null;
  for (const s of items) {
    const tipX = s.x + Math.sin(s.lean) * s.h, tipY = s.y - Math.cos(s.lean) * s.h;
    const cx = s.x + Math.sin(s.lean) * s.h * 0.35, cy = s.y - s.h * 0.55;
    if (s.leaf) {
      ctx.fillStyle = rc.leaf[s.shade < 0.5 ? 0 : 1];
      ctx.beginPath();
      ctx.moveTo(s.x - s.w / 2, s.y);
      ctx.quadraticCurveTo(cx - s.w * 0.3, cy, tipX, tipY);
      ctx.quadraticCurveTo(cx + s.w * 0.3, cy, s.x + s.w / 2, s.y);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.strokeStyle = rc.stem;
      ctx.lineWidth = s.w;
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.quadraticCurveTo(cx, cy, tipX, tipY); ctx.stroke();
      if (s.cattail) {
        const ang = s.lean;
        const hx = s.x + Math.sin(ang) * s.h * 0.86, hy = s.y - Math.cos(ang) * s.h * 0.86;
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(ang);
        ctx.fillStyle = rc.head;
        ctx.beginPath(); ctx.ellipse(0, 0, s.w * 2.2, s.h * 0.07, 0, 0, Math.PI * 2); ctx.fill();
        if (rc.snow) {
          ctx.fillStyle = rc.snow;
          ctx.beginPath(); ctx.ellipse(0, -s.h * 0.06, s.w * 2.3, s.w * 1.4, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
        if (s.g.perch && (!perch || s.h > perch.h)) perch = { x: tipX, y: tipY + s.h * 0.02, h: s.h };
      }
    }
  }
  ctx.restore();
  return perch;
}

function drawStone(ctx, c, x, y, rx, ry, seed) {
  const d = c.dark;
  ctx.save();
  ctx.strokeStyle = d ? 'rgba(170,200,215,.18)' : 'rgba(50,100,90,.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(x, y + ry * 0.55, rx * 1.25, ry * 0.45, 0, 0, Math.PI * 2); ctx.stroke();
  const g = ctx.createRadialGradient(x - rx * 0.35, y - ry * 0.5, rx * 0.1, x, y, rx * 1.1);
  g.addColorStop(0, d ? '#6d7470' : '#b9bcb2');
  g.addColorStop(1, d ? '#353b39' : '#7d8478');
  ctx.fillStyle = g;
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const wob = 1 + Math.sin(a * 3 + seed) * 0.06 + Math.sin(a * 5 + seed * 2) * 0.03;
    const py = y + Math.min(Math.sin(a) * ry * wob, ry * 0.55), px = x + Math.cos(a) * rx * wob;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = d ? 'rgba(0,0,0,.45)' : 'rgba(40,50,35,.45)';
  ctx.stroke();
  if (c.winter) {
    ctx.fillStyle = d ? '#cfd9e2' : '#ffffff';
    ctx.beginPath(); ctx.ellipse(x - rx * 0.05, y - ry * 0.72, rx * 0.72, ry * 0.32, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = d ? 'rgba(90,120,60,.5)' : 'rgba(110,150,70,.55)';
    ctx.beginPath(); ctx.ellipse(x + rx * 0.2, y - ry * 0.55, rx * 0.35, ry * 0.18, 0.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawLantern(ctx, c, x, y, h) {
  const w = h * 0.78;
  const lit = c.dark;
  ctx.save();
  const g = ctx.createRadialGradient(x, y - h * 0.55, 0, x, y - h * 0.55, h * 3.2);
  g.addColorStop(0, `rgba(255,190,90,${lit ? 0.45 : 0.18})`);
  g.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - h * 3.2, y - h * 3.8, h * 6.4, h * 6.4);
  const ink = lit ? '#1a1410' : '#2b2118';
  ctx.fillStyle = ink;
  ctx.fillRect(x - w * 0.32, y - h * 0.12, w * 0.64, h * 0.12);
  const body = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  if (lit) { body.addColorStop(0, '#e2552f'); body.addColorStop(0.5, '#ffcf7a'); body.addColorStop(1, '#e2552f'); }
  else { body.addColorStop(0, '#a8342a'); body.addColorStop(0.5, '#e0674a'); body.addColorStop(1, '#a8342a'); }
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(x, y - h * 0.55, w / 2, h * 0.43, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = Math.max(1, h * 0.04); ctx.stroke();
  ctx.strokeStyle = lit ? 'rgba(150,50,20,.5)' : 'rgba(60,15,10,.45)';
  for (const k of [-0.5, 0, 0.5]) {
    ctx.beginPath(); ctx.ellipse(x, y - h * 0.55, Math.abs(k) * w * 0.5 + 0.01, h * 0.43, 0, -Math.PI / 2, Math.PI / 2, k < 0); ctx.stroke();
  }
  ctx.fillStyle = ink;
  ctx.fillRect(x - w * 0.28, y - h * 1.02, w * 0.56, h * 0.1);
  ctx.strokeStyle = ink;
  ctx.beginPath(); ctx.arc(x, y - h * 1.02, w * 0.2, Math.PI, 0); ctx.stroke();
  ctx.restore();
}

function drawBloom(ctx, x, y, R) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,.12)';
  ctx.beginPath(); ctx.ellipse(R * 0.1, R * 0.2, R * 1.05, R * 0.38, 0, 0, Math.PI * 2); ctx.fill();
  const petal = (a, len, wid, fill, stroke) => {
    ctx.save(); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(wid, -len * 0.5, 0, -len);
    ctx.quadraticCurveTo(-wid, -len * 0.5, 0, 0);
    ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(0.8, R * 0.04); ctx.stroke();
    ctx.restore();
  };
  ctx.save(); ctx.scale(1, 0.42);
  for (let i = 0; i < 9; i++) petal((i / 9) * Math.PI * 2 + 0.2, R, R * 0.36, '#f8eef2', '#d89cb3');
  ctx.restore();
  for (let i = 0; i < 7; i++) {
    const a = -1.05 + (i / 6) * 2.1;
    petal(a, R * 0.85 * (1 - Math.abs(a) * 0.12), R * 0.3, i % 2 ? '#f6c9da' : '#fbe3ec', '#d48aa8');
  }
  for (let i = 0; i < 5; i++) petal(-0.6 + (i / 4) * 1.2, R * 0.55, R * 0.22, '#f2a9c4', '#c9759a');
  ctx.fillStyle = '#f2c94c';
  ctx.beginPath(); ctx.ellipse(0, -R * 0.08, R * 0.2, R * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawSnail(ctx, c, x, y, k) {
  ctx.save();
  ctx.translate(x, y);
  const ink = c.dark ? '#1a1612' : '#3a2c1c';
  ctx.lineWidth = Math.max(1, k * 0.18);
  ctx.strokeStyle = ink;
  ctx.fillStyle = c.dark ? '#9c9078' : '#d8c9a3';
  ctx.beginPath();
  ctx.moveTo(-k * 2.2, 0);
  ctx.quadraticCurveTo(-k * 2.4, -k * 0.6, -k * 1.2, -k * 0.7);
  ctx.lineTo(k * 1.6, -k * 0.8);
  ctx.quadraticCurveTo(k * 2.5, -k * 0.9, k * 2.4, -k * 0.1);
  ctx.lineTo(-k * 2.2, 0);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  for (const [dx, dy] of [[0.5, -2], [1.1, -1.8]]) {
    ctx.beginPath(); ctx.moveTo(k * 2, -k * 0.8); ctx.lineTo(k * 2 + k * dx, -k * 0.8 + k * dy); ctx.stroke();
    ctx.fillStyle = ink;
    ctx.beginPath(); ctx.arc(k * 2 + k * dx, -k * 0.8 + k * dy, k * 0.22, 0, Math.PI * 2); ctx.fill();
  }
  const g = ctx.createRadialGradient(-k * 0.3, -k * 2, k * 0.2, 0, -k * 1.6, k * 1.6);
  g.addColorStop(0, '#e0a96a'); g.addColorStop(1, '#9a5d2e');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, -k * 1.6, k * 1.45, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = i * 0.32, rr = k * 1.2 * (1 - i / 44);
    const px = Math.cos(a) * rr, py = -k * 1.6 + Math.sin(a) * rr;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
}

function drawFish(ctx, c, x, y, L) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = c.dark ? 0.5 : 0.3;
  ctx.fillStyle = c.dark ? '#000' : '#1e3a3a';
  ctx.beginPath(); ctx.ellipse(0, 0, L / 2, L * 0.17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-L * 0.42, 0); ctx.lineTo(-L * 0.72, -L * 0.2); ctx.lineTo(-L * 0.68, L * 0.14);
  ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = c.dark ? '#4d6f73' : '#3f6a6a';
  ctx.beginPath();
  ctx.moveTo(-L * 0.02, -L * 0.1);
  ctx.quadraticCurveTo(L * 0.02, -L * 0.3, -L * 0.14, -L * 0.34);
  ctx.lineTo(-L * 0.16, -L * 0.1);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ripple(ctx, x - L * 0.08, y - L * 0.1, L * 0.35, c, 0.3);
}

function drawDragonfly(ctx, c, x, y, k, rot = -0.12) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.rotate(rot);
  ctx.fillStyle = c.dark ? 'rgba(200,230,255,.3)' : 'rgba(255,255,255,.8)';
  ctx.strokeStyle = c.dark ? 'rgba(200,230,255,.6)' : 'rgba(40,70,90,.45)';
  ctx.lineWidth = 0.9;
  for (const [wx, sp] of [[-3, -0.25], [3, 0.25]]) {
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(wx + side * 11, -2, 11, 3, sp * side, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }
  ctx.strokeStyle = c.dark ? '#6fc7c0' : '#2f7f88';
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.8;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 22); ctx.stroke();
  ctx.fillStyle = ctx.strokeStyle;
  ctx.beginPath(); ctx.ellipse(0, -2, 2.8, 4.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = c.dark ? '#d8dccb' : '#1d2616';
  ctx.beginPath(); ctx.arc(-1.6, -6.8, 2.1, 0, Math.PI * 2); ctx.arc(1.6, -6.8, 2.1, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function heart(ctx, x, y, r, fill) {
  ctx.save();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.9);
  ctx.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.6, y - r * 1.4, x, y - r * 0.45);
  ctx.bezierCurveTo(x + r * 0.6, y - r * 1.4, x + r * 1.6, y - r * 0.2, x, y + r * 0.9);
  ctx.fill();
  ctx.restore();
}

function leafShape(ctx, x, y, s, rot, color) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-s, 0);
  ctx.quadraticCurveTo(0, -s * 0.75, s, 0);
  ctx.quadraticCurveTo(0, s * 0.75, -s, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(80,40,10,.35)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(-s, 0); ctx.lineTo(s, 0); ctx.stroke();
  ctx.restore();
}

function garland(ctx, c, w) {
  const BULBS = ['#e85d4a', '#f2c14e', '#5fb36b', '#4fa3d9', '#c46bd1'];
  const segs = 5, sw = w / segs;
  let bi = 0;
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = c.dark ? 'rgba(200,210,190,.5)' : 'rgba(29,38,22,.5)';
  for (let i = 0; i < segs; i++) {
    const x0 = i * sw, x1 = x0 + sw, cx = (x0 + x1) / 2, cy = 70;
    ctx.beginPath(); ctx.moveTo(x0, -2); ctx.quadraticCurveTo(cx, cy, x1, -2); ctx.stroke();
    for (const k of [0.2, 0.4, 0.6, 0.8]) {
      const u = 1 - k;
      const px = u * u * x0 + 2 * u * k * cx + k * k * x1, py = u * u * -2 + 2 * u * k * cy + k * k * -2;
      const color = BULBS[bi++ % BULBS.length];
      const g = ctx.createRadialGradient(px, py + 11, 0, px, py + 11, 30);
      g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = c.dark ? 0.6 : 0.4;
      ctx.fillStyle = g; ctx.fillRect(px - 30, py - 19, 60, 60);
      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.ellipse(px, py + 11, 5.5, 8.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c.dark ? '#5b6352' : '#3b4433';
      ctx.fillRect(px - 3.2, py, 6.4, 5);
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.beginPath(); ctx.arc(px - 1.6, py + 8, 1.7, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function bunting(ctx, c, w) {
  const FLAGS = ['#e8705f', '#f2c14e', '#6fb6c9', '#8cc070', '#d58fd0'];
  ctx.save();
  ctx.strokeStyle = c.dark ? 'rgba(220,220,200,.55)' : 'rgba(29,38,22,.45)';
  ctx.lineWidth = 2;
  const spans = [[0, w * 0.5], [w * 0.5, w]];
  let fi = 0;
  for (const [x0, x1] of spans) {
    const cx = (x0 + x1) / 2, cy = 80;
    ctx.beginPath(); ctx.moveTo(x0, 4); ctx.quadraticCurveTo(cx, cy, x1, 4); ctx.stroke();
    const n = 9;
    for (let i = 1; i < n; i++) {
      const k = i / n, u = 1 - k;
      const px = u * u * x0 + 2 * u * k * cx + k * k * x1, py = u * u * 4 + 2 * u * k * cy + k * k * 4;
      ctx.fillStyle = FLAGS[fi++ % FLAGS.length];
      ctx.beginPath(); ctx.moveTo(px - 15, py); ctx.lineTo(px + 15, py); ctx.lineTo(px, py + 30); ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

function bat(ctx, x, y, s, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.2);
  ctx.quadraticCurveTo(-s * 0.5, -s * 0.9, -s * 1.4, -s * 0.5);
  ctx.quadraticCurveTo(-s * 1.0, -s * 0.2, -s * 1.05, s * 0.15);
  ctx.quadraticCurveTo(-s * 0.7, -s * 0.1, -s * 0.5, s * 0.25);
  ctx.quadraticCurveTo(-s * 0.3, 0, 0, s * 0.35);
  ctx.quadraticCurveTo(s * 0.3, 0, s * 0.5, s * 0.25);
  ctx.quadraticCurveTo(s * 0.7, -s * 0.1, s * 1.05, s * 0.15);
  ctx.quadraticCurveTo(s * 1.0, -s * 0.2, s * 1.4, -s * 0.5);
  ctx.quadraticCurveTo(s * 0.5, -s * 0.9, 0, -s * 0.2);
  ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 0, s * 0.22, s * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// ---------- открытка ----------

export async function makePostcard(state, opts = {}) {
  const s = state && typeof state === 'object' ? state : {};
  const now = Number.isFinite(opts.now) ? opts.now : Date.now();
  const lang = String(opts.lang || 'en').toLowerCase().startsWith('ru') ? 'ru' : 'en';
  const theme = opts.theme === 'dark' ? 'dark' : 'light';
  const sea = resolveSeason(opts.season, s, now);
  const season = sea.season, holiday = sea.holiday ?? null;
  const tr = (key, subs) => {
    let v = '';
    try { v = typeof opts.t === 'function' ? opts.t(key, subs) : ''; } catch { v = ''; }
    if (v && v !== key) return v;
    let f = FALLBACK[lang][key] ?? FALLBACK.en[key] ?? '';
    [].concat(subs ?? []).forEach((x, i) => { f = f.split(`$${i + 1}`).join(String(x)); });
    return f;
  };

  const c = paletteFor(theme, season, holiday);
  const cv = canvas(POSTCARD_W, POSTCARD_H);
  const ctx = cv.getContext('2d');
  const rnd = prng((Number(s.born) || 7) ^ Math.floor(now / DAY));

  // ---- бумага
  ctx.fillStyle = c.paper;
  ctx.fillRect(0, 0, POSTCARD_W, POSTCARD_H);
  // зерно бумаги
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = c.dark ? `rgba(255,255,255,${0.015 + rnd() * 0.02})` : `rgba(120,90,40,${0.02 + rnd() * 0.03})`;
    ctx.fillRect(rnd() * POSTCARD_W, rnd() * POSTCARD_H, 1.5, 1.5);
  }
  ctx.strokeStyle = c.paperEdge;
  ctx.lineWidth = 2;
  ctx.strokeRect(12, 12, POSTCARD_W - 24, POSTCARD_H - 24);

  // ---- сцена
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.12)';
  roundRect(ctx, SX + 3, SY + 6, SW, SH, 24); ctx.fill();
  roundRect(ctx, SX, SY, SW, SH, 24);
  ctx.clip();
  ctx.translate(SX, SY);
  drawScene(ctx, s, { c, season, holiday, sea, rnd, lang, now });
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = c.dark ? 'rgba(227,232,214,.25)' : 'rgba(29,38,22,.35)';
  ctx.lineWidth = 2;
  roundRect(ctx, SX, SY, SW, SH, 24); ctx.stroke();
  ctx.restore();

  // ---- приветствие на сцене
  const greet = tr(`postcard_greet_${holiday && holiday !== 'spring' ? holiday : season}`);
  ctx.save();
  ctx.font = fit(ctx, greet, 'italic 600', 44, 640, '"Georgia", "Times New Roman", serif');
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = c.dark ? 'rgba(0,0,0,.45)' : 'rgba(255,255,255,.75)';
  ctx.fillText(greet, SX + 42, SY + 98 + 2);
  ctx.fillStyle = c.dark ? '#f1ecd8' : '#2a3a20';
  ctx.fillText(greet, SX + 40, SY + 98);
  ctx.restore();

  // ---- марка и штемпель
  drawStamp(ctx, c, s, now, lang);

  // ---- подпись
  const name = String(s.name || '').trim() || tr('frog_default_name') || (lang === 'ru' ? 'Лягушка' : 'Frog');
  const partner = s.family?.partner;
  const title = partner ? tr('postcard_pair', [name, nameOf(partner, lang)]) : name;
  const days = Math.max(1, Math.floor((now - (Number(s.born) || now)) / DAY) + 1);
  const eaten = Math.max(0, Math.floor(Number(s.eaten) || 0));
  const nf = (n) => n.toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US');
  const plural = (() => {
    try { return new Intl.PluralRules(lang).select(days); } catch { return days === 1 ? 'one' : 'other'; }
  })();
  let daysLine = tr(`postcard_days_${plural}`, [nf(days)]);
  if (!daysLine) daysLine = tr('postcard_days_other', [nf(days)]);
  const line2 = `${daysLine}  ·  ${tr('postcard_eaten', [nf(eaten)])}`;

  ctx.save();
  ctx.fillStyle = c.ink;
  ctx.textBaseline = 'alphabetic';
  ctx.font = fit(ctx, title, '700', 46, 700, 'system-ui, -apple-system, "Segoe UI", sans-serif');
  ctx.fillText(title, 64, 694);
  ctx.fillStyle = c.muted;
  ctx.font = fit(ctx, line2, '500', 23, 720, 'system-ui, -apple-system, "Segoe UI", sans-serif');
  ctx.fillText(line2, 64, 732);
  const wish = tr('postcard_wish');
  ctx.font = fit(ctx, wish, 'italic 400', 20, 720, '"Georgia", "Times New Roman", serif');
  ctx.fillText(wish, 64, 764);

  // логотип и дата справа
  ctx.textAlign = 'right';
  ctx.fillStyle = c.ink;
  ctx.font = '700 28px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText('Froggotchi \u{1F438}', POSTCARD_W - 64, 694);
  ctx.fillStyle = c.muted;
  ctx.font = '500 19px system-ui, -apple-system, "Segoe UI", sans-serif';
  let date = '';
  try { date = new Date(now).toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { date = new Date(now).toDateString(); }
  ctx.fillText(date, POSTCARD_W - 64, 730);
  ctx.restore();

  return toBlob(cv);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) { ctx.roundRect(x, y, w, h, r); return; }
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// шрифт, ужатый под ширину
function fit(ctx, text, weight, size, max, family) {
  let px = size;
  for (; px > 12; px -= 1) {
    ctx.font = `${weight} ${px}px ${family}`;
    if (ctx.measureText(text).width <= max) break;
  }
  return `${weight} ${px}px ${family}`;
}

function frogFace(state, now, sea, overrides = {}) {
  let base = {};
  try { base = faceFor(state, now); } catch { base = {}; }
  const f = { ...base, lid: 0.32, brow: 0.05, mouth: 0.6, mouthOpen: 0, look: 0.15, breath: 0.5, joy: 0, tongue: 0, yawn: 0, shiftX: 0 };
  f.scarf = sea.season === 'winter';
  f.partyHat = sea.holiday === 'newyear' || sea.holiday === 'birthday';
  f.holidayHat = sea.holiday === 'halloween' ? 'witch' : null;
  f.flower = sea.holiday === 'spring';
  if (f.partyHat || f.holidayHat) f.hat = null;
  return Object.assign(f, overrides);
}

function drawScene(ctx, s, { c, season, holiday, sea, rnd, lang, now }) {
  const W = SW, H = SH;
  const fam = s.family && typeof s.family === 'object' ? s.family : {};
  let decor = [];
  try { decor = decorFor(s); } catch { decor = []; }
  const has = (k) => decor.includes(k);

  // вода
  const wg = ctx.createLinearGradient(0, 0, 0, H);
  wg.addColorStop(0, c.waterTop);
  wg.addColorStop(1, c.waterBottom);
  ctx.fillStyle = wg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.68, H * 0.16, 0, W * 0.68, H * 0.16, W * 0.5);
  glow.addColorStop(0, c.glow);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // ночь: луна и звёзды (отражение на воде)
  if (c.dark) {
    for (let i = 0; i < 60; i++) {
      const x = rnd() * W, y = rnd() * H * 0.55, r = 0.6 + rnd() * 1.4;
      ctx.fillStyle = `rgba(235,240,220,${0.25 + rnd() * 0.5})`;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    const mx = W * 0.66, my = H * 0.2;
    const mg = ctx.createRadialGradient(mx, my, 10, mx, my, 120);
    mg.addColorStop(0, 'rgba(240,236,200,.35)'); mg.addColorStop(1, 'rgba(240,236,200,0)');
    ctx.fillStyle = mg; ctx.fillRect(mx - 120, my - 120, 240, 240);
    ctx.fillStyle = '#efe9c8';
    ctx.beginPath(); ctx.arc(mx, my, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(200,195,160,.5)';
    ctx.beginPath(); ctx.arc(mx - 8, my - 6, 6, 0, Math.PI * 2); ctx.arc(mx + 10, my + 8, 4, 0, Math.PI * 2); ctx.fill();
  }

  // рябь
  for (const [x, y, r] of [[0.2, 0.3, 70], [0.82, 0.42, 90], [0.6, 0.55, 50], [0.36, 0.62, 60], [0.92, 0.86, 70]]) ripple(ctx, x * W, y * H, r, c);

  if (has('fish')) drawFish(ctx, c, W * 0.28, H * 0.48, 110);

  // осень — листья на воде, весна — лепестки
  if (season === 'autumn' && holiday !== 'halloween') {
    const LEAF = ['#d9822b', '#c4512f', '#e2b23c', '#a86a2a'];
    for (let i = 0; i < 16; i++) leafShape(ctx, rnd() * W, H * 0.25 + rnd() * H * 0.72, 9 + rnd() * 7, rnd() * 6, LEAF[i % LEAF.length]);
  }
  if (holiday === 'spring') {
    const PET = ['#f7c6d9', '#fbe1ea', '#ffffff', '#f2a9c4'];
    for (let i = 0; i < 26; i++) {
      ctx.fillStyle = PET[i % PET.length];
      ctx.beginPath(); ctx.ellipse(rnd() * W, H * 0.2 + rnd() * H * 0.78, 5, 3, rnd() * 6, 0, Math.PI * 2); ctx.fill();
    }
  }

  // маленькие кувшинки
  const smallPads = [[0.15, 0.82, 52, 0.6], [0.83, 0.58, 40, 2.2], [0.74, 0.92, 56, 4.0], [0.2, 0.57, 40, 1.3]];
  const guests = (fam.guests ?? []).slice(0, 3);
  for (const [i, [x, y, r, a]] of smallPads.entries()) {
    if (i === 1 && guests.length) continue;
    lilyPad(ctx, x * W, y * H, r, r * 0.38, a, c);
  }
  if (has('snail')) drawSnail(ctx, c, smallPads[3][0] * W + 6, smallPads[3][1] * H - 1, 6.5);

  // головастики в воде (свои и гостевые)
  const brood = (fam.brood ?? []).map((m) => {
    let st = 'gone';
    try { st = broodStage(m, now); } catch { /* битая запись */ }
    return { m, st };
  }).filter((b) => b.st !== 'gone');
  const tads = brood.filter((b) => b.st === 'tadpole').slice(0, 4);
  const TAD_SPOTS = [[0.17, 0.4, -0.15], [0.79, 0.36, 0.2], [0.31, 0.3, -0.1], [0.63, 0.97, 0.25]];
  tads.forEach((b, i) => {
    const [x, y, rot] = TAD_SPOTS[i];
    ctx.save();
    ctx.translate(x * W, y * H);
    ctx.rotate(rot);
    ripple(ctx, 0, -4, 34, c, 0.25);
    blitFrog(ctx, { palette: safePal(b.m.palette), stage: 'tadpole', lid: 0.3, mouth: 0.5, brow: 0.15, breath: i % 2 ? 0.9 : 0.15, look: 0.3 }, 0, 18, 70);
    ctx.restore();
  });

  // большая кувшинка с лягушкой
  const stage = (() => { try { return stageFor(s, now); } catch { return 'adult'; } })();
  const partner = fam.partner && stage !== 'tadpole' ? fam.partner : null;
  const F = 340;
  const pad = { x: W * 0.47, y: H * 0.75, rx: partner ? 350 : 300, ry: partner ? 112 : 98 };
  ctx.fillStyle = 'rgba(0,0,0,.13)';
  ctx.beginPath(); ctx.ellipse(pad.x, pad.y + pad.ry * 0.25, pad.rx * 1.02, pad.ry * 1.05, 0, 0, Math.PI * 2); ctx.fill();
  lilyPad(ctx, pad.x, pad.y, pad.rx, pad.ry, -Math.PI / 2 + 0.9, c);

  const fx = partner ? pad.x - F * 0.3 : pad.x;
  const fy = pad.y + pad.ry * 0.12;
  const main = frogFace(s, now, sea, { palette: safePal(s.palette), stage, look: partner ? 0.35 : 0.1 });
  if (partner) {
    const P = Math.round(F * 0.78);
    const pf = frogFace(s, now, sea, { palette: safePal(partner.palette, 'rose'), stage: 'adult', hat: null, glasses: false, look: -0.6, mouth: 0.55, lid: 0.35 });
    blitFrog(ctx, pf, fx + F * 0.6, fy - 6, P);
  }
  blitFrog(ctx, main, fx, fy, stage === 'tadpole' ? F * 0.6 : F);
  if (partner) heart(ctx, fx + F * 0.37, fy - F * 0.9, 13, '#e0707f');

  // на кувшинке спереди: цветок, икра, торт/тыква
  if (has('bloom')) drawBloom(ctx, pad.x - pad.rx * 0.62, pad.y + pad.ry * 0.5, 36);
  if (fam.clutch && Number.isFinite(fam.clutch.size)) {
    blitWith(ctx, 92, pad.x - pad.rx * 0.36, pad.y + pad.ry * 0.95, (cx, px) => drawEggs(cx, px, { count: fam.clutch.size, t: 0 }));
  }
  const spot = { x: pad.x + pad.rx * (partner ? 0.5 : 0.56), y: pad.y + pad.ry * 0.72 };
  if (holiday === 'birthday') {
    const n = Math.max(1, Math.min(12, sea.candles ?? candlesFor(s, now)));
    blitWith(ctx, 150, partner ? pad.x + pad.rx * 0.04 : spot.x, spot.y + 14, (cx, px) => drawCake(cx, px, 0, n));
  } else if (holiday === 'halloween') {
    blitWith(ctx, 90, spot.x, spot.y, (cx, px) => drawPumpkin(cx, px, 0));
  }

  // лягушата на своих кувшинках
  const kids = brood.filter((b) => b.st === 'froglet' || b.st === 'leaving').slice(0, 5);
  const KID_SLOTS = [[0.14, 0.9], [0.84, 0.93], [0.25, 0.985], [0.73, 0.99], [0.93, 0.8]];
  kids.forEach((b, i) => {
    const [x, y] = KID_SLOTS[i];
    lilyPad(ctx, x * W, y * H, 46, 46 * 0.38, x * 11, c);
    blitFrog(ctx, frogFace(s, now, sea, { palette: safePal(b.m.palette), stage: 'froglet', hat: null, glasses: false, look: x < 0.5 ? 0.5 : -0.5, mouth: 0.5, lid: 0.28 }), x * W, y * H + 4, 96);
  });

  // гости — на своей кувшинке справа
  if (guests.length) {
    const gx = W * 0.87, gy = H * 0.6, gr = 50 + 14 * guests.length;
    lilyPad(ctx, gx, gy, gr, gr * 0.38, 2.2, c);
    guests.forEach((g, i) => {
      const age = now - (Number(g.born) || now);
      const st = age < DAY ? 'tadpole' : age < 60 * 3600 * 1000 ? 'froglet' : 'adult';
      const size = st === 'adult' ? 100 : 86;
      const off = guests.length > 1 ? (i / (guests.length - 1) - 0.5) * gr * 1.1 : 0;
      blitFrog(ctx, frogFace(s, now, sea, { palette: safePal(g.palette, 'sky'), stage: st, hat: null, glasses: false, look: -0.4, mouth: 0.45 }), gx + off, gy + 4, size);
    });
  }

  // камыш по берегам
  const groups = [
    { x: 18, y: H + 8, h: 230, n: 7, spread: 34, lean: 0.12 },
    { x: W - 18, y: H + 8, h: 215, n: 7, spread: 34, lean: -0.12, perch: true },
    { x: 14, y: H * 0.5, h: 120, n: 5, spread: 20, lean: 0.1 },
    { x: W - 10, y: H * 0.44, h: 105, n: 4, spread: 16, lean: -0.1 },
  ];
  if (has('reeds_more')) {
    groups.push({ x: 26, y: H * 0.76, h: 160, n: 6, spread: 20, lean: 0.12 });
    groups.push({ x: W - 30, y: H * 0.72, h: 120, n: 4, spread: 14, lean: -0.1 });
  }
  const perch = drawReeds(ctx, c, season, rnd, groups);

  // камни и фонарик слева
  const st = { x: W * 0.085, y: H * 0.66 };
  if (has('stones')) {
    drawStone(ctx, c, st.x + 42, st.y + 13, 22, 15, 4);
    drawStone(ctx, c, st.x, st.y, 38, 26, 1);
  } else if (has('lantern')) drawStone(ctx, c, st.x, st.y, 38, 26, 1);
  if (has('lantern')) drawLantern(ctx, c, st.x - 4, st.y - 16, 30);

  if (has('dragonfly_house') && season !== 'winter' && perch) drawDragonfly(ctx, c, perch.x, perch.y, 1.15);

  // праздники и сезоны поверх
  if (holiday === 'spring') {
    const FL = [[0.05, 0.995, 130, 'tulip'], [0.11, 0.99, 95, 'daisy'], [0.9, 0.995, 125, 'lily'], [0.95, 0.97, 90, 'tulip'], [0.035, 0.6, 85, 'daisy']];
    for (const [x, y, size, kind] of FL) blitWith(ctx, size, x * W, y * H, (cx, px) => drawFlower(cx, px, kind));
  }
  if (holiday === 'halloween') {
    blitWith(ctx, 110, W * 0.06, H * 0.995, (cx, px) => drawPumpkin(cx, px, 0));
    blitWith(ctx, 76, W * 0.9, H * 0.99, (cx, px) => drawPumpkin(cx, px, 900));
    const bc = c.dark ? '#0a0d12' : '#3a2c4a';
    bat(ctx, W * 0.6, H * 0.12, 20, bc);
    bat(ctx, W * 0.72, H * 0.22, 14, bc);
    bat(ctx, W * 0.53, H * 0.25, 11, bc);
  }
  if (season === 'summer' && !holiday) {
    if (c.dark) {
      for (let i = 0; i < 14; i++) {
        const x = rnd() * W, y = H * 0.2 + rnd() * H * 0.6;
        const g = ctx.createRadialGradient(x, y, 0, x, y, 14);
        g.addColorStop(0, 'rgba(240,250,150,.8)'); g.addColorStop(1, 'rgba(240,250,150,0)');
        ctx.fillStyle = g; ctx.fillRect(x - 14, y - 14, 28, 28);
      }
    } else {
      drawDragonfly(ctx, c, W * 0.62, H * 0.3, 1, 0.4);
    }
  }
  if (holiday === 'newyear') garland(ctx, c, W);
  if (holiday === 'birthday') {
    bunting(ctx, c, W);
    const CONF = ['#e8705f', '#f2c14e', '#6fb6c9', '#8cc070', '#d58fd0', '#ffffff'];
    for (let i = 0; i < 90; i++) {
      ctx.save();
      ctx.translate(rnd() * W, 60 + rnd() * H * 0.8);
      ctx.rotate(rnd() * 6);
      ctx.fillStyle = CONF[i % CONF.length];
      ctx.fillRect(-4, -2, 8, 4);
      ctx.restore();
    }
  }
  if (season === 'winter') {
    // снег в воздухе и иней по углам
    for (let i = 0; i < 110; i++) {
      const r = 1.2 + rnd() * 3;
      ctx.fillStyle = c.dark ? `rgba(220,232,245,${0.4 + rnd() * 0.5})` : `rgba(255,255,255,${0.6 + rnd() * 0.4})`;
      ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, r, 0, Math.PI * 2); ctx.fill();
    }
    for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H]]) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, 190);
      g.addColorStop(0, c.dark ? 'rgba(200,220,255,.22)' : 'rgba(255,255,255,.75)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(x - 190, y - 190, 380, 380);
    }
  }
}

const safePal = (p, def = 'green') => (PALETTES.includes(p) ? p : def);

function drawStamp(ctx, c, s, now, lang) {
  const x = POSTCARD_W - 186, y = 18, w = 132, h = 160;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(0.05);
  ctx.translate(-w / 2, -h / 2);
  ctx.shadowColor = 'rgba(0,0,0,.25)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = c.stamp;
  ctx.fillRect(0, 0, w, h);
  ctx.shadowColor = 'transparent';
  // перфорация
  ctx.fillStyle = c.paper;
  const hole = 5;
  for (let i = 0; i <= w; i += 13) { ctx.beginPath(); ctx.arc(i, 0, hole, 0, Math.PI * 2); ctx.arc(i, h, hole, 0, Math.PI * 2); ctx.fill(); }
  for (let i = 0; i <= h; i += 13) { ctx.beginPath(); ctx.arc(0, i, hole, 0, Math.PI * 2); ctx.arc(w, i, hole, 0, Math.PI * 2); ctx.fill(); }
  // картинка марки
  const ix = 12, iy = 12, iw = w - 24, ih = h - 44;
  const g = ctx.createLinearGradient(0, iy, 0, iy + ih);
  g.addColorStop(0, c.dark ? '#2c4a52' : '#cfe4d8');
  g.addColorStop(1, c.dark ? '#1a3036' : '#8fbaa6');
  ctx.fillStyle = g;
  ctx.fillRect(ix, iy, iw, ih);
  let face = {};
  try { face = faceFor(s, now); } catch { face = {}; }
  const sf = { ...face, palette: safePal(s.palette), stage: 'adult', lid: 0.4, mouth: 0.5, brow: 0.1, look: 0, breath: 0.5, scarf: false, partyHat: false, holidayHat: null, flower: false };
  ctx.save();
  ctx.beginPath(); ctx.rect(ix, iy, iw, ih); ctx.clip();
  ctx.drawImage(sprite(220, (cx, px) => drawFrog(cx, px, sf)), ix + 4, iy + 14, iw - 8, iw - 8);
  ctx.restore();
  ctx.fillStyle = c.dark ? '#e3e8d6' : '#2a3a20';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('FROG POST', ix, h - 14);
  ctx.textAlign = 'right';
  ctx.fillText('25', w - 12, h - 14);
  ctx.restore();

  // штемпель: кольцо с датой и волнистые линии
  ctx.save();
  ctx.translate(x - 34, y + 120);
  ctx.rotate(-0.18);
  ctx.strokeStyle = c.post;
  ctx.fillStyle = c.post;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, 50, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(0, 0, 42, 0, Math.PI * 2); ctx.stroke();
  const d = new Date(now);
  const pad2 = (n) => String(n).padStart(2, '0');
  ctx.font = '700 15px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`, 0, 2);
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText(lang === 'ru' ? 'ПРУД' : 'POND', 0, -20);
  ctx.fillText('\u2605 \u2605 \u2605', 0, 22);
  ctx.lineWidth = 3;
  for (let k = 0; k < 4; k++) {
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const px = 60 + i * 5, py = -24 + k * 16 + Math.sin(i * 0.7) * 4;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
}
