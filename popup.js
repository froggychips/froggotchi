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
let reaction = null;   // { kind: 'happy'|'meh'|'annoyed', at }
const hearts = [];     // { at, x }
let lookTarget = 0;
let look = 0;

function show(s) {
  state = s;
  for (const k of ['satiety', 'mood', 'energy']) $(k).value = s[k];
  const annoyed = reaction?.kind === 'annoyed' && performance.now() - reaction.at < 3000;
  $('status').textContent = annoyed ? t('status_annoyed') : t(statusKey(s), [String(s.tabs), String(TAB_LIMIT)]);
  $('toggleSleep').textContent = t(s.asleep ? 'wake' : 'sleep');
  $('feed').disabled = $('pet').disabled = s.asleep;
  const days = Math.floor((Date.now() - s.born) / 86400000);
  $('stats').textContent = t('stats', [String(days), String(s.eaten)]);
}

async function send(type) {
  const s = await chrome.runtime.sendMessage({ type });
  show(s);
  return s;
}

async function pet() {
  if (!state || state.asleep) return;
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
canvas.onclick = pet;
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
    applyReaction(face, now);
    drawFrog(ctx, canvas.width, face);
    if (state.asleep) drawZ(now);
    drawHearts(now);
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

send('get');
requestAnimationFrame(frame);
