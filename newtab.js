// Новая вкладка-пруд: большая лягушка на кувшинке, мимо пролетают мухи.
import * as Frog from './frog.js';
import { statusKey, TAB_LIMIT } from './state.js';

const t = (key, subs) => chrome.i18n.getMessage(key, subs) || key;
const $ = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rand = (a, b) => a + Math.random() * (b - a);

document.title = t('newtab_title');
document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
document.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });

const openOptions = (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage().catch(() => chrome.tabs.create({ url: chrome.runtime.getURL('options.html') }));
};
$('settings').onclick = openOptions;
$('off').querySelector('a').onclick = openOptions;

// ---------- настройки: лягушка выключена → отдаём обычную вкладку Chrome ----------

const { settings } = await chrome.storage.sync.get('settings');
if (settings?.newtab === false) {
  await giveBackNewTab();
} else {
  document.body.classList.remove('pending');
  start();
}

async function giveBackNewTab() {
  try {
    // страница расширения может сама уйти на встроенную новую вкладку; разрешение "tabs" не нужно
    const tab = await chrome.tabs.getCurrent();
    await chrome.tabs.update(tab.id, { url: 'chrome://new-tab-page/' });
  } catch {
    // не вышло — тихий пустой фон и ссылка на настройки
    document.body.classList.remove('pending');
    document.body.classList.add('off');
    $('off').hidden = false;
  }
}

// ---------- сцена ----------

function start() {
  const pond = $('pond');
  const frogCv = $('frog');
  const fx = $('fx');
  const pctx = pond.getContext('2d');
  const fctx = frogCv.getContext('2d');
  const xctx = fx.getContext('2d');
  const dark = matchMedia('(prefers-color-scheme: dark)');

  let W = 0, H = 0, dpr = 1;
  let S = 0;                 // размер лягушки, css px
  let frogX = 0, frogY = 0;  // левый верхний угол canvas лягушки
  let pad = { x: 0, y: 0, rx: 0, ry: 0 };

  function layout() {
    dpr = window.devicePixelRatio || 1;
    W = innerWidth; H = innerHeight;
    S = Math.round(Math.min(H, W) * 0.45);
    pad = { x: W / 2, y: H * 0.6, rx: S * 0.8, ry: S * 0.22 };
    frogX = Math.round(W / 2 - S / 2);
    frogY = Math.round(pad.y - S * 0.98 + pad.ry * 0.15);
    for (const cv of [pond, fx]) { cv.width = W * dpr; cv.height = H * dpr; }
    frogCv.width = frogCv.height = Math.round(S * dpr);
    Object.assign(frogCv.style, { left: `${frogX}px`, top: `${frogY}px`, width: `${S}px`, height: `${S}px` });
  }
  layout();
  addEventListener('resize', layout);

  // ---------- состояние ----------

  let state = null;
  // время событий берём из часов кадров, чтобы язык, «+» и сердечки шли в одной шкале с анимацией
  let frameNow = performance.now();
  let reaction = null;      // { kind, at } — реакция на поглаживание
  const hearts = [];        // { at, x, y } в css px
  const pluses = [];        // { at, x, y }

  function show(s) {
    if (!s) return;
    state = s;
    for (const k of ['satiety', 'mood', 'energy']) {
      const el = $(k);
      el.firstElementChild.style.width = `${clamp(s[k], 0, 100)}%`;
      el.classList.toggle('low', s[k] < 25);
      el.title = `${t(k)}: ${Math.round(s[k])}`;
    }
    tickClock(); // таймер фокуса — сразу, не ждём следующей секунды
  }

  function updateStatus() {
    if (!state) return;
    const now = Date.now();
    let text;
    if (reaction?.kind === 'annoyed' && frameNow - reaction.at < 3000) text = t('status_annoyed');
    else text = t(statusKey(state, now), [String(state.tabs), String(TAB_LIMIT)]);
    if ($('status').textContent !== text) $('status').textContent = text;
  }

  async function send(type) {
    const s = await chrome.runtime.sendMessage({ type });
    show(s);
    return s;
  }

  chrome.storage.onChanged.addListener((ch, area) => {
    if (area === 'local' && ch.state?.newValue) show(ch.state.newValue);
  });
  send('get');

  // ---------- часы и таймер фокуса ----------

  const two = (n) => String(n).padStart(2, '0');
  function tickClock() {
    const d = new Date();
    $('clock').textContent = `${two(d.getHours())}:${two(d.getMinutes())}`;
    const left = state?.focusUntil ? state.focusUntil - Date.now() : 0;
    const focus = $('focus');
    focus.hidden = left <= 0;
    if (left > 0) {
      const sec = Math.ceil(left / 1000);
      focus.textContent = `${two(Math.floor(sec / 60))}:${two(sec % 60)}`;
    }
    updateStatus();
  }
  tickClock();
  setInterval(tickClock, 1000);

  // ---------- взгляд, поглаживание, мухи ----------

  let lookTarget = 0, look = 0;
  addEventListener('mousemove', (e) => {
    lookTarget = clamp((e.clientX - W / 2) / (W / 2), -1, 1);
  });
  document.addEventListener('mouseleave', () => { lookTarget = 0; });

  let tongueAt = -1;            // когда выстрелил язык (часы кадров)
  const TONGUE_MS = 400;
  let fly = null;               // { born, dur, x0, x1, yBase, a1, a2, f1, f2, ph, x, y }
  let nextFly = performance.now() + rand(8000, 25000);

  function spawnFly(now) {
    const ltr = Math.random() < 0.5;
    const m = 40;
    fly = {
      born: now,
      dur: rand(6000, 10000),
      x0: ltr ? -m : W + m,
      x1: ltr ? W + m : -m,
      yBase: rand(H * 0.12, H * 0.55),
      a1: rand(30, 80), a2: rand(10, 30),
      f1: rand(1.5, 3), f2: rand(5, 9),
      ph: rand(0, Math.PI * 2),
      x: -100, y: -100,
    };
  }

  function moveFly(now) {
    if (!fly) return;
    const p = (now - fly.born) / fly.dur;
    if (p >= 1) { fly = null; nextFly = now + rand(8000, 25000); return; }
    // извилисто: основная волна + мелкое дрожание + чуть «зависает» в середине пути
    const e = p - Math.sin(p * Math.PI * 2) * 0.06;
    fly.x = fly.x0 + (fly.x1 - fly.x0) * e + Math.sin(p * 13 + fly.ph) * 18;
    fly.y = fly.yBase + Math.sin(p * Math.PI * fly.f1 + fly.ph) * fly.a1 + Math.sin(p * Math.PI * 2 * fly.f2) * fly.a2;
  }

  addEventListener('click', (e) => {
    const now = frameNow;
    if (fly && Math.hypot(e.clientX - fly.x, e.clientY - fly.y) < 30) {
      catchFly(now);
      return;
    }
    const inFrog = e.clientX >= frogX && e.clientX <= frogX + S && e.clientY >= frogY && e.clientY <= frogY + S;
    if (inFrog) pet(now);
    else if (e.target === pond) ripples.push({ x: e.clientX, y: e.clientY, at: now, r: rand(50, 80) });
  });

  function catchFly(now) {
    pluses.push({ at: now, x: fly.x, y: fly.y });
    fly = null;
    tongueAt = now;
    nextFly = now + rand(8000, 25000);
    send('eatFly');
  }

  async function pet(now) {
    if (!state || state.asleep) return;
    const s = await send('pet');
    const at = frameNow;
    reaction = { kind: s.reaction, at };
    const n = s.reaction === 'happy' ? 3 : s.reaction === 'meh' ? 1 : 0;
    for (let i = 0; i < n; i++) hearts.push({ at: at + i * 150, x: frogX + S * rand(0.35, 0.65), y: frogY + S * 0.3 });
    updateStatus();
  }

  function applyReaction(face, now) {
    if (!reaction) return;
    const age = now - reaction.at;
    if (reaction.kind === 'annoyed' && age < 1200) {
      face.brow = -0.9; face.mouth = -1; face.lid = 0.35;
      face.shiftX = age < 500 ? Math.sin(age / 35) * 3 * (1 - age / 500) : 0;
    } else if (reaction.kind !== 'annoyed' && age < 1000) {
      face.joy = 1; face.brow = 0; face.mouth = reaction.kind === 'happy' ? 1 : 0.6;
    }
  }

  // ---------- пруд ----------

  const ripples = [];   // { x, y, at, r }
  let nextRipple = 0;
  // несколько маленьких кувшинок вдали, в долях экрана
  const smallPads = [
    { x: 0.14, y: 0.78, r: 0.05, a: 0.6 },
    { x: 0.86, y: 0.7, r: 0.04, a: 2.2 },
    { x: 0.78, y: 0.88, r: 0.06, a: 4.0 },
    { x: 0.22, y: 0.42, r: 0.03, a: 1.3 },
  ];

  function colors() {
    return dark.matches
      ? { ring: 'rgba(170,200,215,', pad: ['#3f5a35', '#2b4126'], vein: 'rgba(0,0,0,.25)', edge: '#1a2614', glow: 'rgba(230,235,200,.06)' }
      : { ring: 'rgba(50,100,90,', pad: ['#8fb565', '#5f8a3e'], vein: 'rgba(40,60,20,.25)', edge: '#3d5a28', glow: 'rgba(255,255,255,.25)' };
  }

  function lilyPad(ctx, x, y, rx, ry, rot, c) {
    const notch = 0.32; // вырез
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.rotate(rot);
    const g = ctx.createRadialGradient(-rx * 0.2, -rx * 0.2, rx * 0.1, 0, 0, rx);
    g.addColorStop(0, c.pad[0]);
    g.addColorStop(1, c.pad[1]);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, rx, notch / 2, Math.PI * 2 - notch / 2);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = Math.max(1, rx * 0.025);
    ctx.strokeStyle = c.edge;
    ctx.stroke();
    // прожилки
    ctx.strokeStyle = c.vein;
    ctx.lineWidth = Math.max(0.8, rx * 0.012);
    for (let i = 1; i < 9; i++) {
      const a = notch / 2 + (i / 9) * (Math.PI * 2 - notch);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * rx * 0.92, Math.sin(a) * rx * 0.92);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPond(now) {
    const c = colors();
    pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pctx.clearRect(0, 0, W, H);

    // ночью — отражение луны, днём — блик неба
    const glow = pctx.createRadialGradient(W * 0.72, H * 0.18, 0, W * 0.72, H * 0.18, Math.max(W, H) * 0.45);
    glow.addColorStop(0, c.glow);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    pctx.fillStyle = glow;
    pctx.fillRect(0, 0, W, H);

    // круги на воде: сами по себе и иногда у кувшинки
    if (now > nextRipple) {
      const nearPad = Math.random() < 0.3;
      ripples.push(nearPad
        ? { x: pad.x + rand(-1, 1) * pad.rx, y: pad.y + rand(-0.3, 0.6) * pad.ry, at: now, r: rand(60, 110) }
        : { x: rand(0, W), y: rand(H * 0.1, H), at: now, r: rand(40, 120) });
      nextRipple = now + rand(900, 2200);
    }
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      const p = (now - r.at) / 4000;
      if (p >= 1) { ripples.splice(i, 1); continue; }
      for (let k = 0; k < 2; k++) {
        const q = p - k * 0.15;
        if (q <= 0) continue;
        const rad = r.r * Math.sqrt(q);
        pctx.beginPath();
        pctx.ellipse(r.x, r.y, rad, rad * 0.35, 0, 0, Math.PI * 2);
        pctx.strokeStyle = `${c.ring}${(0.45 * (1 - q) * (1 - q)).toFixed(3)})`;
        pctx.lineWidth = 1.5;
        pctx.stroke();
      }
    }

    const m = Math.min(W, H);
    for (const s of smallPads) {
      const bob = Math.sin(now / 2600 + s.a) * 2;
      lilyPad(pctx, s.x * W, s.y * H + bob, s.r * m, s.r * m * 0.38, s.a + now / 60000, c);
    }

    // большая кувшинка чуть покачивается
    const bob = Math.sin(now / 1900) * S * 0.004;
    pctx.fillStyle = 'rgba(0,0,0,.12)';
    pctx.beginPath(); pctx.ellipse(pad.x, pad.y + pad.ry * 0.25, pad.rx * 1.02, pad.ry * 1.05, 0, 0, Math.PI * 2); pctx.fill();
    lilyPad(pctx, pad.x, pad.y + bob, pad.rx, pad.ry, -Math.PI / 2 + 0.9, c);
    return bob;
  }

  // ---------- эффекты поверх ----------

  function drawFly(now) {
    if (!fly) return;
    const { x, y } = fly;
    const flap = Math.sin(now / 18);
    const ink = dark.matches ? '#d8dccb' : '#1d2616';
    xctx.save();
    xctx.translate(x, y);
    xctx.fillStyle = dark.matches ? 'rgba(220,235,255,.35)' : 'rgba(255,255,255,.75)';
    xctx.strokeStyle = dark.matches ? 'rgba(220,235,255,.5)' : 'rgba(29,38,22,.35)';
    xctx.lineWidth = 0.8;
    for (const side of [-1, 1]) {
      xctx.beginPath();
      xctx.ellipse(side * 4, -4 - flap * 1.5, 4.5, 2.6 + flap, side * 0.5, 0, Math.PI * 2);
      xctx.fill(); xctx.stroke();
    }
    xctx.fillStyle = ink;
    xctx.beginPath(); xctx.ellipse(0, 0, 4.5, 3.2, 0, 0, Math.PI * 2); xctx.fill();
    xctx.beginPath(); xctx.arc(fly.x1 > fly.x0 ? 4.5 : -4.5, -0.5, 2.2, 0, Math.PI * 2); xctx.fill();
    xctx.restore();
  }

  function heartPath(x, y, r) {
    xctx.beginPath();
    xctx.moveTo(x, y + r * 0.9);
    xctx.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.6, y - r * 1.3, x, y - r * 0.4);
    xctx.bezierCurveTo(x + r * 0.6, y - r * 1.3, x + r * 1.6, y - r * 0.2, x, y + r * 0.9);
  }

  function drawPopups(now) {
    const k = S / 100;
    for (let i = hearts.length - 1; i >= 0; i--) {
      const p = (now - hearts[i].at) / 1300;
      if (p < 0) continue;
      if (p >= 1) { hearts.splice(i, 1); continue; }
      xctx.save();
      xctx.globalAlpha = 1 - p * p;
      heartPath(hearts[i].x + Math.sin(p * 6 + i) * 3 * k, hearts[i].y - p * 28 * k, (3.5 + p * 2) * k);
      xctx.fillStyle = '#e0607a';
      xctx.strokeStyle = '#1d2616';
      xctx.lineWidth = 1.2 * k;
      xctx.fill(); xctx.stroke();
      xctx.restore();
    }
    for (let i = pluses.length - 1; i >= 0; i--) {
      const p = (now - pluses[i].at) / 900;
      if (p >= 1) { pluses.splice(i, 1); continue; }
      xctx.save();
      xctx.globalAlpha = 1 - p;
      xctx.fillStyle = dark.matches ? '#cfe6a8' : '#4b6b2e';
      xctx.font = `600 ${18 + p * 6}px system-ui, sans-serif`;
      xctx.textAlign = 'center';
      xctx.fillText('+', pluses[i].x, pluses[i].y - p * 30);
      xctx.restore();
    }
  }

  function drawZ(now) {
    xctx.save();
    xctx.fillStyle = getComputedStyle(document.body).color;
    const k = S / 100;
    for (let i = 0; i < 3; i++) {
      const p = ((now / 1800) + i / 3) % 1;
      xctx.globalAlpha = (1 - p) * 0.8;
      xctx.font = `bold ${(8 + p * 8) * k}px system-ui`;
      xctx.fillText('z', frogX + (80 + p * 10) * k, frogY + (22 - p * 18) * k);
    }
    xctx.restore();
  }

  // ---------- кадр ----------

  function frame(now) {
    frameNow = now;
    const bob = drawPond(now);
    frogCv.style.transform = `translateY(${bob}px)`;

    if (state) {
      const face = Frog.faceFor(state, Date.now());
      if (Frog.animateFace) Frog.animateFace(face, state, now);
      else face.breath = (Math.sin(now / (state.asleep ? 900 : 600)) + 1) / 2;
      look += (lookTarget - look) * 0.12;
      face.look = look;
      if (tongueAt >= 0) {
        const p = (now - tongueAt) / TONGUE_MS;
        if (p >= 1) tongueAt = -1;
        else face.tongue = Math.sin(p * Math.PI); // рот frog.js откроет сам
      }
      applyReaction(face, now);
      Frog.drawFrog(fctx, frogCv.width, face);

      // мухи не летают, пока лягушка спит
      if (!fly && !state.asleep && now > nextFly) spawnFly(now);
    }
    moveFly(now);

    xctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    xctx.clearRect(0, 0, W, H);
    drawFly(now);
    if (state?.asleep) drawZ(now);
    drawPopups(now);

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
