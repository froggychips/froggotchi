import { drawFrog, faceFor } from './frog.js';
import { statusKey, TAB_LIMIT } from './state.js';

const t = (key, subs) => chrome.i18n.getMessage(key, subs) || key;
const $ = (id) => document.getElementById(id);

const canvas = $('frog');
const dpr = window.devicePixelRatio || 1;
canvas.width = 200 * dpr;
canvas.height = 200 * dpr;
const ctx = canvas.getContext('2d');

document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });

let state = null;
let eatingUntil = 0;
let nextBlink = performance.now() + 2000;
let lookTarget = 0;
let look = 0;

function show(s) {
  state = s;
  for (const k of ['satiety', 'mood', 'energy']) $(k).value = s[k];
  $('status').textContent = t(statusKey(s), [String(s.tabs), String(TAB_LIMIT)]);
  $('toggleSleep').textContent = t(s.asleep ? 'wake' : 'sleep');
  $('feed').disabled = $('pet').disabled = s.asleep;
  const days = Math.floor((Date.now() - s.born) / 86400000);
  $('stats').textContent = t('stats', [String(days), String(s.eaten)]);
}

async function send(type) {
  show(await chrome.runtime.sendMessage({ type }));
}

$('feed').onclick = () => { eatingUntil = performance.now() + 700; send('feed'); };
$('pet').onclick = () => send('pet');
$('toggleSleep').onclick = () => send('toggleSleep');
canvas.onclick = () => { if (state && !state.asleep) send('pet'); };
canvas.onmousemove = (e) => { lookTarget = (e.offsetX / 100 - 1); };
canvas.onmouseleave = () => { lookTarget = 0; };

function frame(now) {
  if (state) {
    const face = faceFor(state);
    face.breath = (Math.sin(now / (state.asleep ? 900 : 600)) + 1) / 2;
    look += (lookTarget - look) * 0.15;
    face.look = look;
    if (now < eatingUntil) {
      face.mouthOpen = Math.abs(Math.sin((eatingUntil - now) / 70));
    }
    if (!state.asleep && now > nextBlink) {
      const p = (now - nextBlink) / 160;
      if (p >= 1) nextBlink = now + 2500 + Math.random() * 3500;
      else face.lid = Math.max(face.lid, 1 - Math.abs(p * 2 - 1));
    }
    drawFrog(ctx, canvas.width, face);
    if (state.asleep) drawZ(now);
  }
  requestAnimationFrame(frame);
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

send('get');
requestAnimationFrame(frame);
