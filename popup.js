import { drawFrog, faceFor, animateFace, COSMETICS } from './frog.js';
import { statusKey, TAB_LIMIT } from './state.js';

const t = (key, subs) => chrome.i18n.getMessage(key, subs) || key;
const $ = (id) => document.getElementById(id);

const dpr = window.devicePixelRatio || 1;
function setup(id) {
  const c = $(id);
  c.width = 200 * dpr;
  c.height = 200 * dpr;
  return c.getContext('2d');
}
const canvas = $('frog');
const ctx = setup('frog');
const wctx = setup('weather');

document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
document.querySelectorAll('[data-i18n-title]').forEach((el) => {
  el.title = t(el.dataset.i18nTitle);
  el.setAttribute('aria-label', el.title);
});

let state = null;
let eatingUntil = 0;
let reaction = null;   // { kind: 'happy'|'meh'|'annoyed', at }
const hearts = [];     // { at, x }
let lookTarget = 0;
let look = 0;

const inFocus = (s) => (s?.focusUntil ?? 0) > Date.now();

function show(s) {
  state = s;
  for (const k of ['satiety', 'mood', 'energy']) $(k).value = s[k];
  const annoyed = reaction?.kind === 'annoyed' && performance.now() - reaction.at < 3000;
  // укор, фокус и прочее statusKey решает сам
  $('status').textContent = annoyed ? t('status_annoyed') : t(statusKey(s), [String(s.tabs), String(TAB_LIMIT)]);
  $('toggleSleep').textContent = t(s.asleep ? 'wake' : 'sleep');
  $('feed').disabled = s.asleep;
  $('pet').disabled = s.asleep || inFocus(s); // в фокусе она дремлет — не трогаем
  canvas.classList.toggle('nopet', $('pet').disabled);
  const days = Math.floor((Date.now() - s.born) / 86400000);
  $('stats').textContent = t('stats', [String(days), String(s.eaten)]);
  showCosmetic(s);
  showFocus(s);
}

// следующий наряд за съеденные вкладки
function showCosmetic(s) {
  const next = COSMETICS.find((c) => (s.eaten ?? 0) < c.at);
  $('cosmetic').textContent = next
    ? t('popup_cosmetic_next', [t(`cosmetic_${next.key}`), String(next.at - (s.eaten ?? 0))])
    : t('popup_cosmetic_all');
}

function showFocus(s) {
  const left = (s.focusUntil ?? 0) - Date.now();
  const on = left > 0;
  $('startFocus').hidden = on;
  $('focusRun').hidden = !on;
  if (!on) return;
  const sec = Math.ceil(left / 1000);
  $('focusTimer').textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

// таймер фокуса и конец укора/фокуса без новых сообщений
setInterval(() => state && show(state), 1000);

async function send(type) {
  const s = await chrome.runtime.sendMessage({ type });
  show(s);
  return s;
}

// фон мог поменять состояние сам (вкладки, муха, конец фокуса)
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.state?.newValue) show(changes.state.newValue);
});

async function pet() {
  if (!state || state.asleep || inFocus(state)) return;
  const s = await send('pet');
  const now = performance.now();
  reaction = { kind: s.reaction, at: now };
  const n = s.reaction === 'happy' ? 3 : s.reaction === 'meh' ? 1 : 0;
  for (let i = 0; i < n; i++) hearts.push({ at: now + i * 150, x: 35 + Math.random() * 30 });
  show(s);
  setTimeout(() => state && show(state), 3100); // вернуть обычную фразу
}

$('feed').onclick = () => { eatingUntil = performance.now() + 700; send('feed'); };
$('pet').onclick = pet;
$('toggleSleep').onclick = () => send('toggleSleep');
$('startFocus').onclick = () => send('startFocus');
$('stopFocus').onclick = () => send('stopFocus');
// если Chrome не смог открыть страницу настроек штатно — открываем её напрямую
$('options').onclick = () => chrome.runtime.openOptionsPage().catch(() => chrome.tabs.create({ url: chrome.runtime.getURL('options.html') }));
canvas.onclick = pet;
canvas.onmousemove = (e) => { lookTarget = (e.offsetX / 100 - 1); };
canvas.onmouseleave = () => { lookTarget = 0; };

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(100, now - lastFrame);
  lastFrame = now;
  if (state) {
    const face = faceFor(state, Date.now());
    animateFace(face, state, now); // дыхание, моргание, зевки — общие с newtab
    look += (lookTarget - look) * 0.15;
    face.look = look;
    if (now < eatingUntil) {
      face.mouthOpen = Math.abs(Math.sin((eatingUntil - now) / 70));
    }
    applyReaction(face, now);
    drawFrog(ctx, canvas.width, face);
    if (state.asleep) drawZ(now);
    drawHearts(now);
    drawWeather(now, dt);
  }
  requestAnimationFrame(frame);
}

function applyReaction(face, now) {
  if (!reaction) return;
  const age = now - reaction.at;
  if (reaction.kind === 'annoyed' && age < 1200) {
    face.brow = -0.9;
    face.mouth = -1;
    face.lid = 0.35;
    face.shiftX = age < 500 ? Math.sin(age / 35) * 3 * (1 - age / 500) : 0; // мотает головой
  } else if (reaction.kind !== 'annoyed' && age < 1000) {
    face.joy = 1;
    face.brow = 0;
    face.mouth = reaction.kind === 'happy' ? 1 : 0.6;
  }
}

function heartPath(x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.9);
  ctx.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.6, y - r * 1.3, x, y - r * 0.4);
  ctx.bezierCurveTo(x + r * 0.6, y - r * 1.3, x + r * 1.6, y - r * 0.2, x, y + r * 0.9);
}

function drawHearts(now) {
  const s = canvas.width / 100;
  for (let i = hearts.length - 1; i >= 0; i--) {
    const p = (now - hearts[i].at) / 1300;
    if (p < 0) continue;
    if (p >= 1) { hearts.splice(i, 1); continue; }
    const x = hearts[i].x + Math.sin(p * 6 + i) * 3;
    const y = 30 - p * 28;
    ctx.save();
    ctx.scale(s, s);
    ctx.globalAlpha = 1 - p * p;
    heartPath(x, y, 3.5 + p * 2);
    ctx.fillStyle = '#e0607a';
    ctx.strokeStyle = '#1d2616';
    ctx.lineWidth = 1.2;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawZ(now) {
  const s = canvas.width / 100;
  ctx.save();
  ctx.fillStyle = getComputedStyle(document.body).color;
  for (let i = 0; i < 3; i++) {
    const p = ((now / 1800) + i / 3) % 1;
    ctx.globalAlpha = 1 - p;
    ctx.font = `bold ${(8 + p * 8) * s}px system-ui`;
    ctx.fillText('z', (80 + p * 10) * s, (22 - p * 18) * s);
  }
  ctx.restore();
}

// ---- погода от настроения: левый верхний угол, под лягушкой ----

const WEATHER_INK = 'rgba(29,38,22,.55)';
const sky = { rain: 0, cloud: 0, sun: 0, moon: 0 }; // текущая непрозрачность каждого слоя
let skyReady = false;

function weatherKind(s) {
  if (s.mood < 35) return 'rain';
  if (s.mood <= 75) return 'cloud';
  return s.night ? 'moon' : 'sun';
}

function drawWeather(now, dt) {
  const want = weatherKind(state);
  for (const k in sky) {
    const target = k === want ? 1 : 0;
    // при открытии попапа — сразу нужная погода, дальше кроссфейд ~1 с
    sky[k] = skyReady ? approach(sky[k], target, dt / 1000) : target;
  }
  skyReady = true;

  const s = wctx.canvas.width / 100;
  wctx.clearRect(0, 0, wctx.canvas.width, wctx.canvas.height);
  wctx.save();
  wctx.scale(s, s);
  wctx.lineCap = 'round';
  wctx.lineJoin = 'round';
  if (sky.sun > 0.01) layer(sky.sun, () => drawSun(now));
  if (sky.moon > 0.01) layer(sky.moon, () => drawMoon(now));
  if (sky.cloud > 0.01) layer(sky.cloud * 0.85, () => cloud(15, 13, 0.8, '#fbfaf2'));
  if (sky.rain > 0.01) layer(sky.rain, () => { drawRain(now); cloud(16, 12, 1, '#9aa0a6'); });
  wctx.restore();
}

function approach(v, target, step) {
  return v < target ? Math.min(target, v + step) : Math.max(target, v - step);
}

function layer(alpha, draw) {
  wctx.save();
  wctx.globalAlpha = alpha;
  draw();
  wctx.restore();
}

function cloud(x, y, k, fill) {
  wctx.save();
  wctx.translate(x, y);
  wctx.scale(k, k);
  wctx.beginPath();
  wctx.moveTo(-11, 4);
  wctx.arc(-7, 1, 4.5, Math.PI * 0.6, Math.PI * 1.5);
  wctx.arc(0, -2, 6.5, Math.PI * 1.1, Math.PI * 1.9);
  wctx.arc(7, 1, 4.5, Math.PI * 1.5, Math.PI * 0.4);
  wctx.closePath();
  wctx.fillStyle = fill;
  wctx.fill();
  wctx.strokeStyle = WEATHER_INK;
  wctx.lineWidth = 1.2;
  wctx.stroke();
  wctx.restore();
}

// капли — косые штрихи, падают из-под тучи и тают
function drawRain(now) {
  wctx.strokeStyle = 'rgba(90,130,170,.85)';
  wctx.lineWidth = 1.4;
  for (let i = 0; i < 7; i++) {
    const p = ((now / 800) + i * 0.37) % 1;
    const x = 6 + i * 2.6 - p * 2;
    const y = 17 + p * 20;
    wctx.save();
    wctx.globalAlpha *= 1 - p * p;
    wctx.beginPath();
    wctx.moveTo(x, y);
    wctx.lineTo(x - 1, y + 4);
    wctx.stroke();
    wctx.restore();
  }
}

function drawSun(now) {
  const x = 13, y = 13;
  wctx.save();
  wctx.translate(x, y);
  wctx.rotate(now / 6000); // лучики медленно крутятся
  wctx.strokeStyle = '#e0a83a';
  wctx.lineWidth = 1.6;
  for (let i = 0; i < 8; i++) {
    wctx.rotate(Math.PI / 4);
    wctx.beginPath();
    wctx.moveTo(8, 0);
    wctx.lineTo(i % 2 ? 10.5 : 12, 0);
    wctx.stroke();
  }
  wctx.restore();
  wctx.beginPath();
  wctx.arc(x, y, 5.8, 0, Math.PI * 2);
  wctx.fillStyle = '#f4c84a';
  wctx.fill();
  wctx.strokeStyle = WEATHER_INK;
  wctx.lineWidth = 1.2;
  wctx.stroke();
}

function drawMoon(now) {
  const x = 13, y = 13;
  // серп: круг минус смещённый круг
  wctx.beginPath();
  wctx.arc(x, y, 6.5, Math.PI * 0.35, Math.PI * 1.65);
  wctx.arc(x + 3.2, y - 1.2, 5.2, Math.PI * 1.45, Math.PI * 0.5, true);
  wctx.closePath();
  wctx.fillStyle = '#efe6b0';
  wctx.fill();
  wctx.strokeStyle = WEATHER_INK;
  wctx.lineWidth = 1.1;
  wctx.stroke();
  star(26, 7, 1.8, now, 0);
  star(6, 26, 1.4, now, 2);
  star(30, 19, 1.1, now, 4);
}

function star(x, y, r, now, phase) {
  const tw = 0.55 + 0.45 * Math.sin(now / 700 + phase); // мерцает
  wctx.save();
  wctx.globalAlpha *= tw;
  wctx.fillStyle = '#efe6b0';
  wctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rr = i % 2 ? r * 0.35 : r;
    wctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  wctx.closePath();
  wctx.fill();
  wctx.restore();
}

send('get');
requestAnimationFrame(frame);
