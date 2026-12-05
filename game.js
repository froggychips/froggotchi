// Мини-игра «Мухобойка»: 30 секунд, мухи прилетают всё чаще и быстрее, клик по мухе —
// лягушка внизу по центру ловит её языком. Комбо за серию без промахов, золотая муха — ×3.
// Хитбокс щедрый: засчитывается ближайшая муха в радиусе ~40 px от клика.
//
// startFlyGame(container, { state, drawFrog, faceFor, croak, t, reducedMotion }) → Promise<{ score, gold }>
//   Промис разрешается при закрытии (кнопка «Закрыть», «×» или Esc): score — лучший счёт за
//   ЗАКОНЧЕННЫЕ раунды этой сессии (0 — если ни один раунд не доигран до конца), gold — сколько
//   золотых мух поймано за всю сессию, в том числе в брошенных раундах (кошелёк ФроггиМаркета):
//   пойманная муха не сгорает.
//   Стили — game.css (подключает страница). croak необязателен; reducedMotion — boolean,
//   если не передан — берётся из prefers-reduced-motion (и отслеживается на лету).

const ROUND_MS = 30000;
const COUNTDOWN_MS = 1800;
const COMBO_GAP = 2500;          // столько можно не ловить, не теряя серию
const GOLD_CHANCE = 0.07;
const FALLBACK = {
  en: {
    game_title: 'Fly swatter',
    game_score: 'Score',
    game_seconds: 's',
    game_combo: 'Combo $1',
    game_hint: 'Click the flies — the frog does the rest. Esc to leave.',
    game_go: 'Go!',
    game_miss: 'miss',
    game_result_0: 'Not a single fly. The frog is being polite about it.',
    game_result_1: 'A light snack. Better than nothing.',
    game_result_2: 'Lunch is served. The frog is pleased.',
    game_result_3: 'A feast! The frog may need a nap.',
    game_best: 'Best: $1',
    game_new_best: 'New record!',
    game_stats: 'Caught: $1 · Best combo: $2 · Accuracy: $3%',
    game_gold: '+$1 golden flies for the FroggyMarket',
    game_again: 'Again',
    game_close: 'Close',
  },
  ru: {
    game_title: 'Мухобойка',
    game_score: 'Счёт',
    game_seconds: 'с',
    game_combo: 'Комбо $1',
    game_hint: 'Кликай по мухам — остальное сделает лягушка. Esc — выйти.',
    game_go: 'Ловим!',
    game_miss: 'мимо',
    game_result_0: 'Ни одной мухи. Лягушка вежливо промолчит.',
    game_result_1: 'Лёгкий перекус. Уже что-то.',
    game_result_2: 'Обед подан. Лягушка довольна.',
    game_result_3: 'Пир! Лягушке, кажется, пора вздремнуть.',
    game_best: 'Рекорд: $1',
    game_new_best: 'Новый рекорд!',
    game_stats: 'Поймано: $1 · Лучшее комбо: $2 · Точность: $3%',
    game_gold: 'Золотые мухи для ФроггиМаркета: +$1',
    game_again: 'Ещё раз',
    game_close: 'Закрыть',
  },
};

const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rand = (a, b) => a + Math.random() * (b - a);
const smooth = (x) => x * x * (3 - 2 * x);
const TONGUE = '#d9707f';
const INK = '#1d2616';

export function startFlyGame(container, opts = {}) {
  const { state = {}, drawFrog, faceFor, croak } = opts;
  const root = container || document.body;
  const doc = root.ownerDocument || document;
  const win = doc.defaultView || window;
  const lang = String(opts.lang || doc.documentElement.lang || navigator.language || 'en').toLowerCase().startsWith('ru') ? 'ru' : 'en';
  const t = (key, subs) => {
    let v = '';
    try { v = typeof opts.t === 'function' ? opts.t(key, subs) : ''; } catch { v = ''; }
    if (v && v !== key) return v;
    let f = FALLBACK[lang][key] ?? FALLBACK.en[key] ?? '';
    [].concat(subs ?? []).forEach((x, i) => { f = f.split(`$${i + 1}`).join(String(x)); });
    return f;
  };

  // меньше движения: явный флаг или системная настройка (следим на лету)
  const mq = win.matchMedia?.('(prefers-reduced-motion: reduce)');
  const rmFixed = typeof opts.reducedMotion === 'boolean';
  let rm = rmFixed ? opts.reducedMotion : !!mq?.matches;
  const onMq = () => { if (!rmFixed) { rm = !!mq.matches; el.classList.toggle('fg-rm', rm); } };
  const dark = win.matchMedia?.('(prefers-color-scheme: dark)');

  // ---------- DOM ----------
  const el = doc.createElement('div');
  el.className = 'fg-overlay';
  el.tabIndex = -1;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', t('game_title'));
  el.classList.toggle('fg-rm', rm);
  el.innerHTML = `
    <canvas class="fg-canvas"></canvas>
    <div class="fg-hud">
      <div class="fg-score"><span></span><b>0</b></div>
      <div class="fg-time"><div class="fg-bar"><i></i></div><b>30</b><span></span></div>
      <div class="fg-combo" aria-live="polite"></div>
    </div>
    <button type="button" class="fg-close">×</button>
    <div class="fg-hint"></div>
    <div class="fg-count" aria-hidden="true"></div>
    <div class="fg-result" hidden>
      <h2></h2>
      <div class="fg-big">0</div>
      <div class="fg-big-label"></div>
      <div class="fg-record" hidden></div>
      <div class="fg-best"></div>
      <div class="fg-gold" hidden></div>
      <div class="fg-stats"></div>
      <div class="fg-buttons"><button type="button" class="primary fg-again"></button><button type="button" class="fg-done"></button></div>
    </div>`;
  const $ = (s) => el.querySelector(s);
  const cv = $('.fg-canvas');
  const ctx = cv.getContext('2d');
  const hud = $('.fg-hud'), scoreEl = $('.fg-score b'), barEl = $('.fg-bar i'), timeEl = $('.fg-time b');
  const comboEl = $('.fg-combo'), hintEl = $('.fg-hint'), countEl = $('.fg-count');
  const resEl = $('.fg-result');
  $('.fg-score span').textContent = t('game_score');
  $('.fg-time span').textContent = t('game_seconds');
  $('.fg-close').setAttribute('aria-label', t('game_close'));
  $('.fg-close').title = t('game_close');
  hintEl.textContent = t('game_hint');
  $('.fg-again').textContent = t('game_again');
  $('.fg-done').textContent = t('game_close');
  $('.fg-big-label').textContent = t('game_score');

  const prevFocus = doc.activeElement;
  root.appendChild(el);
  el.focus({ preventScroll: true });

  // ---------- геометрия ----------
  let W = 0, H = 0, dpr = 1, sc = 1, FS = 200;
  const frogCv = doc.createElement('canvas');
  const frogCtx = frogCv.getContext('2d');
  function layout() {
    dpr = win.devicePixelRatio || 1;
    W = el.clientWidth || win.innerWidth;
    H = el.clientHeight || win.innerHeight;
    sc = clamp(Math.min(W, H) / 800, 0.6, 1.5);
    FS = Math.round(clamp(Math.min(W, H) * 0.3, 150, 300));
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    frogCv.width = frogCv.height = Math.round(FS * dpr);
  }
  layout();

  // лицо лягушки: косметика и сезон — из faceFor, но в игре она бодрая
  const awake = { ...state, asleep: false, focusUntil: null, reproachUntil: null, energy: 90, mood: 85, satiety: 70, night: false };
  let baseFace = {};
  try { baseFace = typeof faceFor === 'function' ? faceFor(awake, Date.now()) : {}; } catch { baseFace = {}; }
  const stage = baseFace.stage || 'adult';
  // рот в координатах 100×100 спрайта (см. frog.js: взрослая 51,74; лягушонок — масштаб 0.8 от низа)
  const MOUTH = stage === 'tadpole' ? [43.5, 78] : stage === 'froglet' ? [50.5 + 4, 98 + (76 - 98) * 0.8] : [51 + 5, 74];
  const frogPos = () => ({ x: W / 2, bottom: H + FS * 0.04 });
  const mouthPos = () => {
    const p = frogPos();
    return { x: p.x - FS / 2 + (MOUTH[0] / 100) * FS, y: p.bottom - FS + (MOUTH[1] / 100) * FS };
  };

  // ---------- состояние игры ----------
  let phase = 'count';            // count | play | result | closed
  let gt = 0;                     // игровое время раунда, мс (с отсчётом: < 0)
  let vt = 0;                     // время анимаций: идёт и на экране результата
  let flies = [], popups = [], puffs = [], tongue = null;
  let score = 0, caught = 0, clicks = 0, combo = 0, bestCombo = 0, lastCatch = -1e9;
  let nextSpawn = 0, joyUntil = 0, missUntil = 0, lastCroak = 0;
  let sessionBest = 0;            // лучший законченный раунд
  let gold = 0, sessionGold = 0;  // золотые мухи: в раунде и за всю сессию
  let prevBest = Math.max(0, Math.floor(Number(state.flyBest) || 0));
  let lastTick = 0, raf = 0, lastCount = '';
  let resolveFn;
  const done = new Promise((r) => { resolveFn = r; });

  function resetRound() {
    phase = 'count';
    gt = -COUNTDOWN_MS;
    flies = []; popups = []; puffs = []; tongue = null;
    score = 0; caught = 0; clicks = 0; combo = 0; bestCombo = 0; lastCatch = -1e9; gold = 0;
    nextSpawn = 250; joyUntil = 0; missUntil = 0; lastCroak = -1e9; lastCount = '';
    resEl.hidden = true;
    hintEl.classList.remove('off');
    hud.classList.remove('fg-hurry');
    scoreEl.textContent = '0';
    updateCombo(false);
  }

  // ---------- мухи ----------
  function difficulty() {
    const p = clamp(gt / ROUND_MS, 0, 1);
    return {
      every: lerp(950, 360, p) * (rm ? 1.45 : 1),
      max: Math.round(lerp(3, 8, p) * (rm ? 0.75 : 1)),
      speed: lerp(120, 270, p) * sc * (rm ? 0.5 : 1),
    };
  }

  function spawnFly() {
    const d = difficulty();
    const gold = Math.random() < GOLD_CHANCE;
    const side = Math.floor(Math.random() * 3); // слева, справа, сверху
    const top = 90, bottom = H - FS * 0.95;      // мухи не лезут под HUD и в лягушку
    let x, y;
    if (side === 0) { x = -20; y = rand(top, bottom); }
    else if (side === 1) { x = W + 20; y = rand(top, bottom); }
    else { x = rand(W * 0.1, W * 0.9); y = -20; }
    const f = {
      x, y, vx: 0, vy: 0, gold,
      speed: d.speed * (gold ? 1.35 : rand(0.85, 1.15)),
      life: rand(4200, 6500) * (rm ? 1.4 : 1),
      age: 0, ph: rand(0, 6.28), dir: 1, tx: 0, ty: 0, caught: false,
    };
    pickTarget(f);
    flies.push(f);
  }

  function pickTarget(f) {
    const top = 100, bottom = Math.max(top + 40, H - FS * 1.05);
    f.tx = rand(W * 0.08, W * 0.92);
    f.ty = rand(top, bottom);
  }

  function moveFlies(dt) {
    for (let i = flies.length - 1; i >= 0; i--) {
      const f = flies[i];
      if (f.caught) continue;
      f.age += dt;
      const leaving = f.age > f.life || phase !== 'play';
      if (leaving && !f.exit) {
        // улетает к ближайшему краю
        f.exit = true;
        f.tx = f.x < W / 2 ? -80 : W + 80;
        f.ty = f.y - rand(40, 160);
      }
      const dx = f.tx - f.x, dy = f.ty - f.y;
      const dist = Math.hypot(dx, dy);
      if (!f.exit && dist < 24) pickTarget(f);
      const sp = f.speed * (f.exit ? 1.3 : 1) * (phase === 'play' || f.exit ? 1 : 0);
      // плавный поворот к цели
      const k = 1 - Math.exp(-dt / 260);
      f.vx += ((dx / (dist || 1)) * sp - f.vx) * k;
      f.vy += ((dy / (dist || 1)) * sp - f.vy) * k;
      // мельтешение — только без reduced motion
      const wob = rm ? 0 : Math.sin(f.age / 90 + f.ph) * 38 * sc;
      f.x += (f.vx * dt) / 1000;
      f.y += ((f.vy + wob) * dt) / 1000;
      if (Math.abs(f.vx) > 4) f.dir = f.vx > 0 ? 1 : -1;
      if (f.exit && (f.x < -60 || f.x > W + 60 || f.y < -60)) flies.splice(i, 1);
    }
  }

  function drawFly(f, now) {
    const s = 1.9 * sc * (f.gold ? 1.15 : 1);
    const flap = rm ? 0.4 : Math.sin(now / 16 + f.ph);
    const d = !!dark?.matches;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(s, s);
    if (f.gold) {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 16);
      g.addColorStop(0, 'rgba(255,215,90,.55)'); g.addColorStop(1, 'rgba(255,215,90,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-16, -16, 32, 32);
    }
    ctx.fillStyle = d ? 'rgba(220,235,255,.4)' : 'rgba(255,255,255,.8)';
    ctx.strokeStyle = d ? 'rgba(220,235,255,.55)' : 'rgba(29,38,22,.38)';
    ctx.lineWidth = 0.8;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * 4, -4 - flap * 1.5, 4.5, 2.6 + flap, side * 0.5, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = f.gold ? '#d9a81e' : d ? '#d8dccb' : INK;
    ctx.beginPath(); ctx.ellipse(0, 0, 4.5, 3.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(f.dir * 4.5, -0.5, 2.2, 0, Math.PI * 2); ctx.fill();
    if (f.gold) {
      ctx.fillStyle = 'rgba(255,255,255,.7)';
      ctx.beginPath(); ctx.arc(-1, -1.2, 1.1, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // ---------- клик: ловим ближайшую муху в щедром радиусе ----------
  function onPointer(e) {
    if (phase !== 'play' || e.button > 0) return;
    if (e.target !== cv) return;
    const r = el.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    clicks++;
    const R = Math.max(40, 36 * sc);
    let best = null, bd = Infinity;
    for (const f of flies) {
      if (f.caught) continue;
      const d = Math.hypot(f.x - x, f.y - y);
      if (d < R && d < bd) { best = f; bd = d; }
    }
    if (!best) {
      combo = 0;
      updateCombo(false);
      missUntil = vt + 350;
      popups.push({ x, y, text: t('game_miss'), at: vt, miss: true });
      return;
    }
    catchFly(best);
  }

  function catchFly(f) {
    f.caught = true;
    combo = gt - lastCatch <= COMBO_GAP ? combo + 1 : 1;
    lastCatch = gt;
    bestCombo = Math.max(bestCombo, combo);
    const mult = Math.min(5, 1 + Math.floor((combo - 1) / 4));
    const pts = (f.gold ? 3 : 1) * mult;
    score += pts;
    caught++;
    if (f.gold) { gold++; sessionGold++; }
    scoreEl.textContent = String(score);
    updateCombo(true, mult);
    joyUntil = vt + 600;
    popups.push({ x: f.x, y: f.y - 14, text: mult > 1 ? `+${pts} ×${mult}` : `+${pts}`, at: vt, gold: f.gold || mult > 1 });
    // язык: новый выстрел заменяет прежний (прежняя муха просто исчезает)
    if (tongue?.fly) dropFly(tongue.fly);
    tongue = { fly: f, at: vt, x: f.x, y: f.y };
    if (vt - lastCroak > 140) {
      lastCroak = vt;
      try { Promise.resolve(croak?.('fly')).catch(() => {}); } catch { /* звук необязателен */ }
    }
  }

  function dropFly(f) {
    const i = flies.indexOf(f);
    if (i >= 0) flies.splice(i, 1);
  }

  function updateCombo(bump, mult = 1) {
    const on = combo >= 2;
    comboEl.classList.toggle('on', on);
    if (on) comboEl.textContent = mult > 1 ? `${t('game_combo', [String(combo)])} · ×${mult}` : t('game_combo', [String(combo)]);
    if (bump && on && !rm) {
      comboEl.classList.remove('bump');
      void comboEl.offsetWidth;
      comboEl.classList.add('bump');
    }
  }

  // ---------- язык ----------
  const SHOOT = 90, BACK = 150;
  function drawTongue() {
    if (!tongue) return 0;
    const age = vt - tongue.at;
    const m = mouthPos();
    let k;
    if (age < SHOOT) k = smooth(age / SHOOT);
    else if (age < SHOOT + BACK) k = 1 - smooth((age - SHOOT) / BACK);
    else { dropFly(tongue.fly); tongue = null; return 0; }
    const ex = m.x + (tongue.x - m.x) * k, ey = m.y + (tongue.y - m.y) * k;
    // муха прилипла к кончику на обратном ходу
    if (age >= SHOOT) { tongue.fly.x = ex; tongue.fly.y = ey; }
    // лёгкий изгиб: середина чуть ниже прямой
    const mx = (m.x + ex) / 2, my = (m.y + ey) / 2 + Math.abs(ex - m.x) * 0.08 + 10 * sc;
    const w = Math.max(8, FS * 0.05);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = w + Math.max(5, FS * 0.025);
    ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
    ctx.strokeStyle = TONGUE;
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
    const r = w * 1.05;
    ctx.fillStyle = TONGUE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5 * sc;
    ctx.beginPath(); ctx.arc(ex, ey, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.4)';
    ctx.beginPath(); ctx.arc(ex - r * 0.3, ey - r * 0.3, r * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return k;
  }

  // ---------- лягушка ----------
  function drawFrogNow(now, tongueK) {
    const p = frogPos();
    // кувшинка под лягушкой
    const d = !!dark?.matches;
    ctx.save();
    ctx.translate(p.x, p.bottom - FS * 0.02);
    ctx.scale(1, 0.3);
    const g = ctx.createRadialGradient(-FS * 0.15, -FS * 0.15, FS * 0.05, 0, 0, FS * 0.75);
    g.addColorStop(0, d ? '#3f5a35' : '#8fb565');
    g.addColorStop(1, d ? '#2b4126' : '#5f8a3e');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, FS * 0.75, -Math.PI / 2 + 0.2, Math.PI * 1.5 - 0.2); ctx.closePath(); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = d ? '#1a2614' : '#3d5a28'; ctx.stroke();
    ctx.restore();

    if (typeof drawFrog !== 'function') return;
    // смотрит на ближайшую муху (или на язык)
    let look = 0;
    const target = tongue ? tongue : flies.find((f) => !f.caught && !f.exit);
    if (target) look = clamp((target.x - p.x) / (W * 0.3), -1, 1);
    const face = {
      ...baseFace,
      lid: 0.18, brow: 0.1, mouth: 0.45, look,
      breath: rm ? 0.5 : (Math.sin(now / 600) + 1) / 2,
      mouthOpen: tongue ? 0.75 : 0, tongue: 0, yawn: 0, joy: 0,
    };
    if (vt < joyUntil && !tongue) { face.mouth = 0.85; face.lid = 0.3; }
    if (vt < missUntil) { face.brow = 0.6; face.mouth = 0.1; }
    if (phase === 'result') {
      face.mouth = score > 0 ? 0.8 : 0;
      face.lid = score > 0 ? 0.35 : 0.5;
      face.joy = score >= 15 ? 1 : 0;
    }
    frogCtx.setTransform(1, 0, 0, 1, 0, 0);
    try { drawFrog(frogCtx, frogCv.width, face); } catch { return; }
    ctx.drawImage(frogCv, p.x - FS / 2, p.bottom - FS, FS, FS);
    return tongueK;
  }

  // ---------- всплывашки ----------
  function drawPopups() {
    const d = !!dark?.matches;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i];
      const q = (vt - p.at) / 800;
      if (q >= 1 || q < 0) { popups.splice(i, 1); continue; }
      ctx.globalAlpha = 1 - q * q;
      const dy = rm ? 0 : -q * 36 * sc;
      ctx.font = `${p.miss ? 500 : 800} ${Math.round((p.miss ? 14 : 22) * sc)}px system-ui, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = d ? 'rgba(10,20,22,.8)' : 'rgba(255,255,255,.85)';
      ctx.strokeText(p.text, p.x, p.y + dy);
      ctx.fillStyle = p.miss ? (d ? 'rgba(227,232,214,.6)' : 'rgba(29,38,22,.55)') : p.gold ? (d ? '#e6c25a' : '#b07f12') : (d ? '#e3e8d6' : '#1d2616');
      ctx.fillText(p.text, p.x, p.y + dy);
    }
    ctx.restore();
  }

  // ---------- кадр ----------
  function frame(now) {
    raf = 0;
    if (phase === 'closed') return;
    const dt = Math.min(50, lastTick ? now - lastTick : 16); // скрытая вкладка/лаг — время не идёт
    lastTick = now;
    vt += dt;
    if (phase !== 'result') gt += dt;

    if (phase === 'count') {
      const left = Math.ceil(-gt / (COUNTDOWN_MS / 3));
      const label = left > 0 ? String(left) : t('game_go');
      if (label !== lastCount) {
        lastCount = label;
        countEl.textContent = label;
        countEl.classList.remove('tick');
        if (!rm) { void countEl.offsetWidth; countEl.classList.add('tick'); }
      }
      if (gt >= 0) { phase = 'play'; nextSpawn = 0; }
    }
    if (phase === 'play') {
      if (gt > 500 && countEl.textContent) countEl.textContent = '';
      if (gt > 3500) hintEl.classList.add('off');
      const d = difficulty();
      if (gt >= nextSpawn) {
        if (flies.filter((f) => !f.caught && !f.exit).length < d.max) spawnFly();
        nextSpawn = gt + d.every * rand(0.7, 1.3);
      }
      if (combo && gt - lastCatch > COMBO_GAP) { combo = 0; updateCombo(false); }
      if (gt >= ROUND_MS) finish();
    }
    const left = clamp(ROUND_MS - Math.max(0, gt), 0, ROUND_MS);
    barEl.style.width = `${(left / ROUND_MS) * 100}%`;
    timeEl.textContent = String(Math.ceil(left / 1000));
    hud.classList.toggle('fg-hurry', phase === 'play' && left <= 5000);

    moveFlies(dt);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    for (const f of flies) if (!tongue || f !== tongue.fly) drawFly(f, now);
    drawFrogNow(now, 0);
    drawTongue();
    if (tongue) drawFly(tongue.fly, now);
    drawPopups();
    if (phase === 'result' && !flies.length && !popups.length && !tongue) return; // всё замерло — кадры не нужны
    raf = win.requestAnimationFrame(frame);
  }
  const kick = () => { if (!raf && phase !== 'closed' && !doc.hidden) { lastTick = 0; raf = win.requestAnimationFrame(frame); } };

  function finish() {
    phase = 'result';
    gt = ROUND_MS;
    hud.classList.remove('fg-hurry');
    const record = score > Math.max(prevBest, sessionBest) && score > 0;
    sessionBest = Math.max(sessionBest, score);
    const best = Math.max(prevBest, sessionBest);
    const tier = score === 0 ? 0 : score < 10 ? 1 : score < 25 ? 2 : 3;
    $('.fg-result h2').textContent = t(`game_result_${tier}`);
    $('.fg-big').textContent = String(score);
    const rec = $('.fg-record');
    rec.hidden = !record;
    rec.textContent = t('game_new_best');
    $('.fg-best').textContent = t('game_best', [String(best)]);
    const acc = clicks ? Math.round((caught / clicks) * 100) : 0;
    $('.fg-stats').textContent = t('game_stats', [String(caught), String(bestCombo), String(acc)]);
    const goldEl = $('.fg-gold');
    goldEl.hidden = gold === 0;
    goldEl.textContent = t('game_gold', [String(gold)]);
    resEl.hidden = false;
    hintEl.classList.add('off');
    updateCombo(false);
    comboEl.classList.remove('on');
    if (record) { try { Promise.resolve(croak?.('eat')).catch(() => {}); } catch { /* без звука */ } }
    $('.fg-again').focus({ preventScroll: true });
    kick();
  }

  function close() {
    if (phase === 'closed') return;
    phase = 'closed';
    if (raf) win.cancelAnimationFrame(raf);
    raf = 0;
    win.removeEventListener('keydown', onKey, true);
    win.removeEventListener('resize', onResize);
    doc.removeEventListener('visibilitychange', onVis);
    mq?.removeEventListener?.('change', onMq);
    el.remove();
    try { prevFocus?.focus?.({ preventScroll: true }); } catch { /* фокус некуда вернуть */ }
    resolveFn({ score: sessionBest, gold: sessionGold });
  }

  // ---------- события ----------
  function onKey(e) {
    // пока игра открыта, клавиши страницы (T, M…) не срабатывают
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === 'Tab') {
      // фокус не уходит из оверлея
      const items = [...el.querySelectorAll('button')].filter((b) => !b.closest('[hidden]'));
      if (!items.length) return;
      const i = items.indexOf(doc.activeElement);
      e.preventDefault();
      items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus();
    }
  }
  const onResize = () => { layout(); kick(); };
  const onVis = () => { if (doc.hidden) { if (raf) win.cancelAnimationFrame(raf); raf = 0; } else kick(); };

  el.addEventListener('pointerdown', onPointer);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  $('.fg-close').addEventListener('click', close);
  $('.fg-done').addEventListener('click', close);
  $('.fg-again').addEventListener('click', () => { resetRound(); el.focus({ preventScroll: true }); kick(); });
  win.addEventListener('keydown', onKey, true);
  win.addEventListener('resize', onResize);
  doc.addEventListener('visibilitychange', onVis);
  mq?.addEventListener?.('change', onMq);

  // крючок для тестов: позиции мух и перемотка игрового времени
  Object.defineProperty(el, 'flyGameDebug', {
    value: {
      flies: () => flies.filter((f) => !f.caught && !f.exit).map((f) => ({ x: f.x, y: f.y, gold: f.gold })),
      skip: (ms) => { gt += ms; },
      get phase() { return phase; },
      get score() { return score; },
      get gold() { return gold; },
    },
  });

  resetRound();
  kick();
  return done;
}
