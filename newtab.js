// Новая вкладка-пруд: большая лягушка на кувшинке, мимо пролетают мухи.
// Сезоны по Frog.seasonFor: зима — лёд, снег и снежинки вместо мух, Новый год — гирлянда,
// осень — листья на воде, лето — иногда стрекоза. Головастик плавает у кувшинки.
//
// Отладка (только для визуальной проверки, в обычной работе параметров нет):
//   newtab.html?season=winter|newyear|autumn|spring|summer — подменяет сезон (newyear = зима + праздник)
//   newtab.html?stage=tadpole|froglet|adult — подменяет стадию лягушки
import * as Frog from './frog.js';
import { statusKey, TAB_LIMIT } from './state.js';
import { croak } from './sound.js';

const t = (key, subs) => chrome.i18n.getMessage(key, subs) || key;
const $ = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rand = (a, b) => a + Math.random() * (b - a);
// звук не должен ронять страницу
const play = (kind) => { try { Promise.resolve(croak(kind)).catch(() => {}); } catch {} };

const debug = new URLSearchParams(location.search);
const SEASONS = ['winter', 'spring', 'summer', 'autumn'];
function currentSeason() {
  const q = debug.get('season');
  if (q === 'newyear') return { season: 'winter', holiday: 'newyear' };
  if (SEASONS.includes(q)) return { season: q, holiday: null };
  return Frog.seasonFor(Date.now());
}
const STAGES = ['tadpole', 'froglet', 'adult'];
const debugStage = STAGES.includes(debug.get('stage')) ? debug.get('stage') : null;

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
  let S = 0;                 // размер взрослой лягушки, css px (от него считается сцена)
  let FS = 0;                // текущий размер canvas лягушки (головастик меньше)
  let frogX = 0, frogY = 0;  // левый верхний угол canvas лягушки
  let pad = { x: 0, y: 0, rx: 0, ry: 0 };
  let stage = 'adult';
  let season = { season: 'spring', holiday: null };
  const winter = () => season.season === 'winter';

  function layout() {
    dpr = window.devicePixelRatio || 1;
    W = innerWidth; H = innerHeight;
    S = Math.round(Math.min(H, W) * 0.45);
    pad = { x: W / 2, y: H * 0.6, rx: S * 0.8, ry: S * 0.22 };
    // головастик — в воде и заметно мельче; позицию ставит кадр
    FS = stage === 'tadpole' ? Math.round(S * 0.5) : S;
    frogX = Math.round(W / 2 - S / 2);
    frogY = Math.round(pad.y - S * 0.98 + pad.ry * 0.15);
    for (const cv of [pond, fx]) { cv.width = W * dpr; cv.height = H * dpr; }
    frogCv.width = frogCv.height = Math.round(FS * dpr);
    Object.assign(frogCv.style, { left: `${frogX}px`, top: `${frogY}px`, width: `${FS}px`, height: `${FS}px` });
    document.body.classList.toggle('tadpole', stage === 'tadpole');
    frost = null; // иней перерисуем под новый размер
    initParticles();
  }

  // ---------- сезон ----------

  function refreshSeason() {
    const next = currentSeason();
    const changed = next.season !== season.season || next.holiday !== season.holiday;
    season = next;
    const b = document.body.classList;
    for (const s of SEASONS) b.toggle(s, s === season.season);
    b.toggle('newyear', season.holiday === 'newyear');
    if (changed) { frost = null; initParticles(); if (winter()) fly = fly?.kind === 'flake' ? fly : null; }
  }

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

  // ---------- часы и таймер фокуса ----------

  const two = (n) => String(n).padStart(2, '0');
  let seasonTick = 0;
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

  // ---------- взгляд, поглаживание, мухи ----------

  let lookTarget = 0, look = 0;
  addEventListener('mousemove', (e) => {
    lookTarget = clamp((e.clientX - W / 2) / (W / 2), -1, 1);
  });
  document.addEventListener('mouseleave', () => { lookTarget = 0; });

  let tongueAt = -1;            // когда выстрелил язык (часы кадров)
  const TONGUE_MS = 400;
  // fly.kind: 'fly' | 'dragon' (лето) | 'flake' (зимой — «снежинка-муха», падает сверху)
  let fly = null;
  let nextFly = performance.now() + rand(8000, 25000);

  function spawnFly(now) {
    if (winter()) {
      fly = {
        kind: 'flake', born: now, dur: rand(9000, 13000),
        x0: rand(W * 0.15, W * 0.85), y0: -20, y1: H * rand(0.55, 0.75),
        a1: rand(30, 70), f1: rand(1.5, 2.5), ph: rand(0, Math.PI * 2), x: -100, y: -100,
      };
      return;
    }
    const ltr = Math.random() < 0.5;
    const m = 40;
    fly = {
      kind: season.season === 'summer' && Math.random() < 0.5 ? 'dragon' : 'fly',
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
    // стрекоза летит ровнее и быстрее
    if (fly.kind === 'dragon') { fly.dur *= 0.75; fly.a2 *= 0.3; }
  }

  function moveFly(now) {
    if (!fly) return;
    const p = (now - fly.born) / fly.dur;
    if (p >= 1) { fly = null; nextFly = now + rand(8000, 25000); return; }
    if (fly.kind === 'flake') {
      // падает, покачиваясь, и тает у воды
      fly.x = fly.x0 + Math.sin(p * Math.PI * 2 * fly.f1 + fly.ph) * fly.a1;
      fly.y = fly.y0 + (fly.y1 - fly.y0) * p;
      return;
    }
    // извилисто: основная волна + мелкое дрожание + чуть «зависает» в середине пути
    const e = p - Math.sin(p * Math.PI * 2) * 0.06;
    fly.x = fly.x0 + (fly.x1 - fly.x0) * e + Math.sin(p * 13 + fly.ph) * 18;
    fly.y = fly.yBase + Math.sin(p * Math.PI * fly.f1 + fly.ph) * fly.a1 + Math.sin(p * Math.PI * 2 * fly.f2) * fly.a2;
  }

  const inFrog = (x, y) => x >= frogX && x <= frogX + FS && y >= frogY && y <= frogY + FS;

  addEventListener('click', (e) => {
    const now = frameNow;
    if (fly && Math.hypot(e.clientX - fly.x, e.clientY - fly.y) < 30) {
      catchFly(now);
      return;
    }
    if (inFrog(e.clientX, e.clientY)) pet(now);
    else if (e.target === pond || e.target === frogCv) ripples.push({ x: e.clientX, y: e.clientY, at: now, r: rand(50, 80) });
  });

  function catchFly(now) {
    pluses.push({ at: now, x: fly.x, y: fly.y });
    fly = null;
    tongueAt = now;
    nextFly = now + rand(8000, 25000);
    play('fly');
    send('eatFly');
  }

  async function pet(now) {
    if (!state || state.asleep) return;
    const s = await send('pet');
    const at = frameNow;
    reaction = { kind: s.reaction, at };
    if (s.reaction !== 'annoyed') play('pet');
    const n = s.reaction === 'happy' ? 3 : s.reaction === 'meh' ? 1 : 0;
    for (let i = 0; i < n; i++) hearts.push({ at: at + i * 150, x: frogX + FS * rand(0.35, 0.65), y: frogY + FS * 0.3 });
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

  // ---------- головастик: плавает по эллипсу вокруг кувшинки ----------

  let swim = { a: Math.PI / 2, dir: 1, tilt: 0 };

  function placeTadpole(now, dt) {
    // медленный дрейф: круг примерно за 45 с, скорость чуть дышит
    swim.a += dt * (Math.PI * 2 / 45000) * (0.8 + 0.4 * Math.sin(now / 7000));
    const cx = pad.x, cy = pad.y + pad.ry * 0.5;
    const rx = pad.rx * 1.2, ry = pad.ry * 2.3;
    const x = cx + Math.cos(swim.a) * rx;
    const y = cy + Math.sin(swim.a) * ry + Math.sin(now / 1300) * 3;
    // направление по горизонтали: производная cos — это −sin
    const vx = -Math.sin(swim.a), vy = Math.cos(swim.a) * (ry / rx);
    if (Math.abs(vx) > 0.15) swim.dir = vx > 0 ? 1 : -1;
    swim.tilt += (clamp(vy * swim.dir * 0.35, -0.3, 0.3) - swim.tilt) * 0.05;
    frogX = Math.round(x - FS / 2);
    frogY = Math.round(y - FS * 0.6);
    frogCv.style.left = `${frogX}px`;
    frogCv.style.top = `${frogY}px`;
    // за кувшинкой (верхняя половина пути) — под ней, спереди — поверх
    frogCv.classList.toggle('under', Math.sin(swim.a) < -0.1);
    // головастик в frog.js смотрит влево (хвост справа) — при движении вправо отражаем
    frogCv.style.transform = `rotate(${swim.tilt}rad) scaleX(${-swim.dir})`;
    return swim.dir;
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
    if (winter()) {
      return dark.matches
        ? { ring: 'rgba(170,200,225,', pad: ['#36503a', '#22352a'], vein: 'rgba(0,0,0,.25)', edge: '#15211a', glow: 'rgba(200,220,255,.07)', snow: ['#e8eff5', '#aebdcb'] }
        : { ring: 'rgba(60,95,115,', pad: ['#7fa06a', '#557a4a'], vein: 'rgba(40,60,20,.25)', edge: '#3a5236', glow: 'rgba(255,255,255,.3)', snow: ['#ffffff', '#d5e2ec'] };
    }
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
    // зимой — снежная шапка: комковатое пятно, обрезанное по листу и чуть сдвинутое к дальнему краю
    if (c.snow) {
      ctx.save();
      shape(); ctx.clip();
      ctx.rotate(-rot);
      const sg = ctx.createRadialGradient(-rx * 0.15, -rx * 0.35, rx * 0.05, 0, -rx * 0.1, rx * 0.95);
      sg.addColorStop(0, c.snow[0]);
      sg.addColorStop(1, c.snow[1]);
      ctx.fillStyle = sg;
      ctx.beginPath();
      // контур шапки — эллипс с волнистым краем
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        const wob = 1 + Math.sin(a * 5 + rx) * 0.06 + Math.sin(a * 9) * 0.03;
        const px = Math.cos(a) * rx * 0.86 * wob;
        const py = -rx * 0.08 + Math.sin(a) * rx * 0.8 * wob;
        if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      }
      ctx.fill();
      ctx.restore();
      // край шапки — тонкой линией по краю листа сверху
      ctx.save();
      ctx.rotate(-rot);
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.lineWidth = Math.max(1, rx * 0.03);
      ctx.beginPath(); ctx.arc(0, 0, rx * 0.985, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // ---------- зима: иней по краям (рисуется один раз в offscreen canvas) ----------

  let frost = null;

  // детерминированный ГСЧ, чтобы иней не «прыгал» при каждом ресайзе
  function prng(seed) {
    return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  }

  function buildFrost() {
    const cv = document.createElement('canvas');
    cv.width = W * dpr; cv.height = H * dpr;
    const c = cv.getContext('2d');
    c.scale(dpr, dpr);
    const r = prng(42);
    const m = Math.min(W, H);
    const ice = dark.matches ? [200, 220, 240] : [240, 248, 252];
    const col = (a) => `rgba(${ice[0]},${ice[1]},${ice[2]},${a})`;

    // мягкая морозная кромка со всех сторон
    const band = m * 0.09;
    const edges = [
      [0, 0, 0, band, 0, 0, W, band],
      [0, H, 0, H - band, 0, H - band, W, band],
      [0, 0, band, 0, 0, 0, band, H],
      [W, 0, W - band, 0, W - band, 0, band, H],
    ];
    for (const [x0, y0, x1, y1, rx, ry, rw, rh] of edges) {
      const g = c.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, col(dark.matches ? 0.22 : 0.5));
      g.addColorStop(1, col(0));
      c.fillStyle = g;
      c.fillRect(rx, ry, rw, rh);
    }

    // ледяная корка: рваный край по периметру, толще в нижних углах
    const per = [];
    const step = 14;
    const push = (x, y, nx, ny, k) => per.push({ x, y, nx, ny, k });
    for (let x = 0; x <= W; x += step) push(x, H, 0, -1, 0.4 + 1.2 * Math.max(0, Math.abs(x / W - 0.5) * 2 - 0.4));
    for (let y = H; y >= 0; y -= step) push(W, y, -1, 0, 0.25 + 1.0 * Math.max(0, y / H - 0.55));
    for (let x = W; x >= 0; x -= step) push(x, 0, 0, 1, 0.2);
    for (let y = 0; y <= H; y += step) push(0, y, 1, 0, 0.25 + 1.0 * Math.max(0, y / H - 0.55));
    c.beginPath();
    per.forEach((p, i) => {
      const d = m * 0.035 * p.k * (0.55 + r() * 0.9) + Math.sin(i * 0.7) * 3;
      const x = p.x + p.nx * d, y = p.y + p.ny * d;
      if (i) c.lineTo(x, y); else c.moveTo(x, y);
    });
    c.closePath();
    // внешний прямоугольник + внутренний рваный контур → заливаем только кромку (evenodd)
    c.rect(-2, -2, W + 4, H + 4);
    c.fillStyle = col(dark.matches ? 0.16 : 0.42);
    c.fill('evenodd');
    c.strokeStyle = col(dark.matches ? 0.3 : 0.75);
    c.lineWidth = 1.2;
    c.stroke();

    // кристаллы инея: звёздочки и веточки ближе к краям
    c.strokeStyle = col(dark.matches ? 0.35 : 0.8);
    c.lineCap = 'round';
    for (let i = 0; i < 70; i++) {
      const side = Math.floor(r() * 4);
      const depth = Math.pow(r(), 2) * m * 0.13;
      const along = r();
      const x = side === 2 ? depth : side === 3 ? W - depth : along * W;
      const y = side === 0 ? depth : side === 1 ? H - depth : along * H;
      const s = 2 + r() * 6;
      c.lineWidth = s > 5 ? 1.1 : 0.8;
      const rot = r() * Math.PI;
      for (let k = 0; k < 3; k++) {
        const a = rot + (k * Math.PI) / 3;
        c.beginPath();
        c.moveTo(x - Math.cos(a) * s, y - Math.sin(a) * s);
        c.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
        c.stroke();
      }
    }
    return cv;
  }

  // ---------- частицы: снег (зима) и листья (осень) ----------

  let snow = [];
  let leaves = [];
  const LEAF_COLORS = ['#e0a530', '#d9822b', '#c4562a', '#e8c14a', '#b8692c'];

  function initParticles() {
    snow = []; leaves = [];
    if (!W) return;
    if (winter()) {
      // 60–120 снежинок в зависимости от площади экрана
      const n = Math.round(clamp((W * H) / 14000, 60, 120));
      for (let i = 0; i < n; i++) {
        const z = Math.random(); // «глубина»: дальние мельче, медленнее и бледнее
        snow.push({
          x: rand(0, W), y: rand(-H, H), z,
          r: 1 + z * 2.4, vy: 14 + z * 30,
          sway: rand(8, 24), f: rand(0.3, 0.8), ph: rand(0, Math.PI * 2),
        });
      }
    } else if (season.season === 'autumn') {
      const n = Math.round(clamp((W * H) / 110000, 8, 14));
      for (let i = 0; i < n; i++) {
        leaves.push({
          x: rand(0, W), y: rand(H * 0.15, H * 0.97),
          vx: rand(4, 12) * (Math.random() < 0.5 ? -1 : 1), vy: rand(-1.5, 1.5),
          rot: rand(0, Math.PI * 2), vr: rand(-0.08, 0.08),
          s: rand(12, 21) * (0.8 + Math.min(W, H) / 2000), col: LEAF_COLORS[i % LEAF_COLORS.length],
          ph: rand(0, Math.PI * 2), maple: Math.random() < 0.35,
        });
      }
    }
  }

  function drawLeaves(now, dt) {
    const sec = dt / 1000;
    for (const l of leaves) {
      l.x += l.vx * sec; l.y += l.vy * sec; l.rot += l.vr * sec;
      const m = l.s * 2;
      if (l.x < -m) l.x = W + m; else if (l.x > W + m) l.x = -m;
      if (l.y < H * 0.12) l.vy = Math.abs(l.vy); else if (l.y > H) l.vy = -Math.abs(l.vy);
      const bob = Math.sin(now / 1700 + l.ph) * 1.5;
      const tilt = Math.sin(now / 2300 + l.ph) * 0.12;
      pctx.save();
      pctx.translate(l.x, l.y + bob);
      pctx.scale(1, 0.75); // лежит на воде — сплющен перспективой
      pctx.rotate(l.rot + tilt);
      // тень на воде
      pctx.fillStyle = 'rgba(0,0,0,.12)';
      leafPath(l, 2, 3); pctx.fill();
      pctx.fillStyle = l.col;
      leafPath(l, 0, 0); pctx.fill();
      pctx.strokeStyle = 'rgba(80,40,10,.45)';
      pctx.lineWidth = 0.9;
      pctx.stroke();
      // жилка и черешок
      pctx.beginPath();
      pctx.moveTo(-l.s * 1.3, 0); pctx.lineTo(l.s * 0.9, 0);
      pctx.stroke();
      pctx.restore();
    }
  }

  function leafPath(l, dx, dy) {
    const s = l.s;
    pctx.beginPath();
    if (l.maple) {
      // кленовый: пять лопастей
      for (let i = 0; i <= 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const rr = i % 2 ? s * 0.45 : s * (i === 0 || i === 10 ? 1 : 0.85);
        const x = dx + Math.cos(a) * rr, y = dy + Math.sin(a) * rr;
        if (i) pctx.lineTo(x, y); else pctx.moveTo(x, y);
      }
      pctx.closePath();
    } else {
      // обычный: заострённый овал
      pctx.moveTo(dx - s, dy);
      pctx.quadraticCurveTo(dx, dy - s * 1.05, dx + s, dy);
      pctx.quadraticCurveTo(dx, dy + s * 1.05, dx - s, dy);
    }
  }

  function drawSnow(now, dt) {
    const sec = dt / 1000;
    xctx.fillStyle = dark.matches ? 'rgba(225,235,245,1)' : '#ffffff';
    for (const f of snow) {
      f.y += f.vy * sec;
      if (f.y > H + 5) { f.y = -5; f.x = rand(0, W); }
      const x = f.x + Math.sin(now / 1000 * f.f + f.ph) * f.sway;
      xctx.globalAlpha = 0.35 + f.z * 0.55;
      xctx.beginPath();
      xctx.arc(x, f.y, f.r, 0, Math.PI * 2);
      xctx.fill();
    }
    xctx.globalAlpha = 1;
  }

  // ---------- Новый год: гирлянда по верху экрана ----------

  const BULBS = ['#ff6b6b', '#ffd166', '#7bd88f', '#5ec8ff', '#d79bff'];

  function drawGarland(now) {
    const segs = Math.max(3, Math.round(W / 240));
    const sw = W / segs;
    const y0 = -2;
    let bi = 0;
    xctx.save();
    xctx.lineWidth = 1.5;
    xctx.strokeStyle = dark.matches ? 'rgba(200,210,190,.45)' : 'rgba(29,38,22,.45)';
    for (let i = 0; i < segs; i++) {
      const x0 = i * sw, x1 = x0 + sw;
      // провис чуть покачивается
      const sag = 34 + Math.sin(now / 2400 + i * 1.3) * 3;
      const cx = (x0 + x1) / 2 + Math.sin(now / 3100 + i) * 6, cy = y0 + sag * 2;
      xctx.beginPath(); xctx.moveTo(x0, y0); xctx.quadraticCurveTo(cx, cy, x1, y0); xctx.stroke();
      for (const k of [0.2, 0.4, 0.6, 0.8]) {
        const u = 1 - k;
        const px = u * u * x0 + 2 * u * k * cx + k * k * x1;
        const py = u * u * y0 + 2 * u * k * cy + k * k * y0;
        // касательная → лампочка висит перпендикулярно проводу (почти вниз)
        const tx = 2 * u * (cx - x0) + 2 * k * (x1 - cx), ty = 2 * u * (cy - y0) + 2 * k * (y0 - cy);
        const ang = Math.atan2(ty, tx) * 0.35;
        const color = BULBS[bi % BULBS.length];
        // мягкое мигание: каждая лампочка в своей фазе
        const on = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(now / 1300 + bi * 2.17));
        bi++;
        xctx.save();
        xctx.translate(px, py);
        xctx.rotate(ang);
        const g = xctx.createRadialGradient(0, 9, 0, 0, 9, 22);
        g.addColorStop(0, color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        xctx.globalAlpha = on * (dark.matches ? 0.55 : 0.4);
        xctx.fillStyle = g;
        xctx.fillRect(-22, -13, 44, 44);
        xctx.globalAlpha = 0.55 + on * 0.45;
        xctx.fillStyle = color;
        xctx.beginPath(); xctx.ellipse(0, 9, 4.2, 6.5, 0, 0, Math.PI * 2); xctx.fill();
        xctx.globalAlpha = 1;
        xctx.fillStyle = dark.matches ? '#5b6352' : '#3b4433';
        xctx.fillRect(-2.5, 0, 5, 4);
        xctx.fillStyle = 'rgba(255,255,255,.5)';
        xctx.beginPath(); xctx.arc(-1.3, 7, 1.3, 0, Math.PI * 2); xctx.fill();
        xctx.restore();
      }
    }
    xctx.restore();
  }

  function drawPond(now, dt) {
    const c = colors();
    pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pctx.clearRect(0, 0, W, H);

    // ночью — отражение луны, днём — блик неба
    const glow = pctx.createRadialGradient(W * 0.72, H * 0.18, 0, W * 0.72, H * 0.18, Math.max(W, H) * 0.45);
    glow.addColorStop(0, c.glow);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    pctx.fillStyle = glow;
    pctx.fillRect(0, 0, W, H);

    // круги на воде: сами по себе и иногда у кувшинки (зимой реже — вода стылая)
    if (now > nextRipple) {
      const nearPad = Math.random() < 0.3;
      ripples.push(nearPad
        ? { x: pad.x + rand(-1, 1) * pad.rx, y: pad.y + rand(-0.3, 0.6) * pad.ry, at: now, r: rand(60, 110) }
        : { x: rand(0, W), y: rand(H * 0.1, H), at: now, r: rand(40, 120) });
      nextRipple = now + rand(900, 2200) * (winter() ? 2.5 : 1);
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

    if (leaves.length) drawLeaves(now, dt);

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

    if (winter()) {
      if (!frost) frost = buildFrost();
      pctx.setTransform(1, 0, 0, 1, 0, 0);
      pctx.drawImage(frost, 0, 0);
      pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    return bob;
  }

  // ---------- эффекты поверх ----------

  function drawFly(now) {
    if (!fly) return;
    if (fly.kind === 'flake') return drawFlake(now);
    if (fly.kind === 'dragon') return drawDragonfly(now);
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

  // стрекоза: длинное брюшко и две пары прозрачных крыльев
  function drawDragonfly(now) {
    const dir = fly.x1 > fly.x0 ? 1 : -1;
    const flap = Math.sin(now / 12);
    xctx.save();
    xctx.translate(fly.x, fly.y);
    xctx.scale(dir, 1);
    xctx.fillStyle = dark.matches ? 'rgba(200,230,255,.3)' : 'rgba(255,255,255,.7)';
    xctx.strokeStyle = dark.matches ? 'rgba(200,230,255,.55)' : 'rgba(40,70,90,.4)';
    xctx.lineWidth = 0.8;
    for (const [wx, ph] of [[2, 0], [-3, 1.2]]) {
      for (const side of [-1, 1]) {
        xctx.beginPath();
        xctx.ellipse(wx, side * (6 + flap * 1.5 * Math.cos(ph)), 2.6, 7.5, side * 0.25, 0, Math.PI * 2);
        xctx.fill(); xctx.stroke();
      }
    }
    xctx.strokeStyle = dark.matches ? '#6fc7c0' : '#2f7f88';
    xctx.lineCap = 'round';
    xctx.lineWidth = 2.6;
    xctx.beginPath(); xctx.moveTo(-1, 0); xctx.lineTo(-20, 1); xctx.stroke();
    xctx.fillStyle = xctx.strokeStyle;
    xctx.beginPath(); xctx.ellipse(1, 0, 4, 2.6, 0, 0, Math.PI * 2); xctx.fill();
    xctx.fillStyle = dark.matches ? '#d8dccb' : '#1d2616';
    xctx.beginPath(); xctx.arc(5.5, 0, 2.6, 0, Math.PI * 2); xctx.fill();
    xctx.restore();
  }

  // «снежинка-муха»: крупная шестилучевая, медленно вертится и мерцает
  function drawFlake(now) {
    const r = 9;
    xctx.save();
    xctx.translate(fly.x, fly.y);
    xctx.rotate(now / 2500);
    const g = xctx.createRadialGradient(0, 0, 0, 0, 0, r * 2.2);
    g.addColorStop(0, `rgba(255,255,255,${0.35 + 0.2 * Math.sin(now / 300)})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    xctx.fillStyle = g;
    xctx.beginPath(); xctx.arc(0, 0, r * 2.2, 0, Math.PI * 2); xctx.fill();
    xctx.lineCap = 'round';
    // тёмная подложка — чтобы снежинку было видно и на светлой воде
    for (const [w, col] of [[3.6, dark.matches ? 'rgba(20,40,60,.5)' : 'rgba(60,90,110,.55)'], [1.8, '#ffffff']]) {
      xctx.strokeStyle = col;
      xctx.lineWidth = w;
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        const ca = Math.cos(a), sa = Math.sin(a);
        xctx.beginPath();
        xctx.moveTo(0, 0); xctx.lineTo(ca * r, sa * r);
        // веточки
        for (const d of [0.55]) {
          const bx = ca * r * d, by = sa * r * d;
          for (const s of [-1, 1]) {
            const b = a + s * 0.8;
            xctx.moveTo(bx, by); xctx.lineTo(bx + Math.cos(b) * r * 0.35, by + Math.sin(b) * r * 0.35);
          }
        }
        xctx.stroke();
      }
    }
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
    const k = FS / 100;
    for (let i = 0; i < 3; i++) {
      const p = ((now / 1800) + i / 3) % 1;
      xctx.globalAlpha = (1 - p) * 0.8;
      xctx.font = `bold ${(8 + p * 8) * k}px system-ui`;
      xctx.fillText('z', frogX + (80 + p * 10) * k, frogY + (22 - p * 18) * k);
    }
    xctx.restore();
  }

  // ---------- кадр ----------

  let last = performance.now();

  function frame(now) {
    frameNow = now;
    const dt = clamp(now - last, 0, 100); // после фоновой вкладки не телепортируем частицы
    last = now;
    const bob = drawPond(now, dt);

    if (state) {
      const face = Frog.faceFor(state, Date.now());
      if (debugStage) face.stage = debugStage;
      // подмена сезона для отладки — шарф и колпак тоже по ней
      if (debug.has('season')) { face.scarf = winter(); face.partyHat = season.holiday === 'newyear'; }
      const st = face.stage || 'adult';
      if (st !== stage) { stage = st; layout(); }
      if (Frog.animateFace) Frog.animateFace(face, state, now);
      else face.breath = (Math.sin(now / (state.asleep ? 900 : 600)) + 1) / 2;
      look += (lookTarget - look) * 0.12;
      face.look = look;
      if (stage === 'tadpole') {
        // смотрит туда, куда плывёт: в собственных координатах «вперёд» — влево
        placeTadpole(now, dt);
        face.look = -0.6;
      } else {
        frogCv.classList.remove('under');
        frogCv.style.transform = `translateY(${bob}px)`;
      }
      if (tongueAt >= 0) {
        const p = (now - tongueAt) / TONGUE_MS;
        if (p >= 1) tongueAt = -1;
        else face.tongue = Math.sin(p * Math.PI); // рот frog.js откроет сам
      }
      applyReaction(face, now);
      Frog.drawFrog(fctx, frogCv.width, face);

      // мухи (и снежинки) не летают, пока лягушка спит
      if (!fly && !state.asleep && now > nextFly) spawnFly(now);
    }
    moveFly(now);

    xctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    xctx.clearRect(0, 0, W, H);
    if (snow.length) drawSnow(now, dt);
    drawFly(now);
    if (season.holiday === 'newyear') drawGarland(now);
    if (state?.asleep) drawZ(now);
    drawPopups(now);

    requestAnimationFrame(frame);
  }

  refreshSeason();
  layout();
  addEventListener('resize', layout);
  dark.addEventListener('change', () => { frost = null; });
  send('get');
  tickClock();
  setInterval(() => {
    tickClock();
    if (++seasonTick % 60 === 0) refreshSeason(); // сезон сверяем раз в минуту
  }, 1000);
  requestAnimationFrame(frame);
}
