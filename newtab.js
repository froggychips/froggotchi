// Новая вкладка-пруд: большая лягушка на кувшинке, мимо пролетают мухи.
// Сезоны по Frog.seasonFor: зима — лёд, снег и снежинки вместо мух, Новый год — гирлянда,
// осень — листья на воде, лето — иногда стрекоза. Головастик плавает у кувшинки.
//
// Отладка (только для визуальной проверки, в обычной работе параметров нет):
//   newtab.html?season=winter|newyear|autumn|spring|summer — подменяет сезон (newyear = зима + праздник)
//   newtab.html?stage=tadpole|froglet|adult — подменяет стадию лягушки
//   newtab.html?family=demo — демо-семья (пара, икра, 2 головастика, 2 лягушонка, гость) поверх
//     настоящего состояния; хранилище не меняется, «подарок» лягушонка только показывает код
//   newtab.html?family=arrive — то же, но пара каждый раз заново подплывает
//   newtab.html?decor=all — весь декор пруда сразу (камни, камыши, кувшинка, улитка, рыбка,
//     стрекоза, фонарик) с «искорками»; что уже видели (localStorage) — не меняется
//   newtab.html?holiday=halloween|spring|birthday|newyear — подменяет праздник (и сезон под него:
//     halloween → осень, spring → весна, newyear → зима, birthday — текущий); конфетти дня рождения
//     в отладке показывается каждый раз и не запоминается
//   newtab.html?todos=demo — демо-список дел (свежие, старая «7+ дней», одна сделанная): отметки,
//     правки и фокус работают по-настоящему на экране, но в хранилище и background ничего не уходит;
//     закрыть все — распустится кувшинка дня (тоже только на экране)
//   newtab.html?bloom=1 — кувшинка дня (как будто сегодня закрыты все дела) + радость каждый раз
//   newtab.html?visit=demo — демо-гости (лягушка с парой и детьми) без кода и без pendingVisit
//   newtab.html?reduced=1 — режим «меньше движения», как при prefers-reduced-motion: reduce
//   newtab.html?idle=croak|dive|hop|chat|lean|catchGnat|catchFlake|doze|… — через ~1 с запускает
//     действие безделья (idle.js); предусловия действия остаются (chat/lean — с парой, ?family=demo)
//   newtab.html?shelf=demo — полочка с шестью сувенирами (с записками в подсказках)
//   newtab.html?buddy=demo — лягушка друга дремлет на соседней кувшинке с табличкой
//   newtab.html?news=demo — бумажный листок с тремя весточками; «Прочитано» — только на экране
//   newtab.html?letter=demo — карточка письма с запиской и сувениром (ракушка улетает на полочку)
//   (параметры можно сочетать: ?todos=demo&reduced=1; демо почты в хранилище ничего не пишут)
//
// v0.7 «Почта пруда» (souvenirs.js — процедурные сувениры, грузится лениво, без него — эмодзи):
// полочка — коряга справа сверху под часами, последние 6 из state.shelf, наведение → «от кого ·
// дата» и записка из state.mail.received (по lid). Лягушка друга (state.buddy, пока until > сейчас)
// дремлет на свободной соседней кувшинке с табличкой «Имя · фокусов: N»; тогда безделью соседняя
// кувшинка не отдаётся (world.neighbor = null). Письмо: options/popup кладут pendingLetter { lid, at }
// (+ pendingVisit с кодом POND2, если в письме пруд) — сначала гости, потом карточка письма; сувенир
// с карточки улетает на полочку. Весточки (state.news с at > newsSeenAt) — бумажный листок у правого
// края, клик → до трёх последних, «Прочитано» → 'seenNews'. Записки и имена — только textContent.
//
// v0.6: список дел в левом верхнем углу (todo-panel.js) — «сделано» → муха вылетает из строки,
// летит к лягушке, та ловит её языком; все дела дня закрыты (state.bloomDay = сегодня) — в пруду
// большая кувшинка с цветком и короткая радость (раз в день). Угловой ряд справа внизу: открытка
// (postcard.js → PNG), «Мухобойка» (game.js → 'gameScore'), динамик, настройки. Гости из
// pendingVisit (pondvisit.js). Модули v0.6 грузятся лениво: нет файла или экспорта — нет и кнопки/панели.
// Безделье (idle.js): если её не трогать, лягушка сама чешется, квакает, ловит мошек, ныряет,
// прыгает на соседнюю кувшинку, болтает с парой; план кадра накладывается на лицо и canvas.
// «Меньше движения» (prefers-reduced-motion, на лету): без ряби, снега, листьев, лепестков, рыбки,
// мыши и конфетти, кувшинки не качаются, лягушка моргает, но не дышит, мухи реже и медленнее,
// время декора идёт в ~12 раз медленнее. Батарея: цикл кадров стоит, пока вкладка скрыта (и таймер
// часов тоже); когда двигаться нечему (меньше движения, никто не летит) — ~4 кадра в секунду.
//
// Обживающийся пруд: State.decorFor(state) — разблокированный декор, новое при первом показе
// подсвечивается искоркой (что видели — localStorage 'froggotchi.decorSeen').
// Праздники по Frog.seasonFor(now, state): Хеллоуин — тыквы и летучая мышь, весна — цветы по
// краям и лепестки на воде, день рождения — торт у лягушки и конфетти раз в день.
// Фон пруда (ambient.js): кнопка-динамик рядом с шестерёнкой, пока в настройках выбран фон;
// по умолчанию заглушено (chrome.storage.local 'ambientMuted'), клавиша M, играет только видимая вкладка.
// Имена: наведение на лягушку, пару, лягушат и гостей — подпись с именем (State.nameOf).
//
// Семья (state.family, см. state.js): пара сидит рядом на большой кувшинке и иногда переглядывается,
// икра — у края кувшинки, головастики плавают по пруду и расплываются от курсора, лягушата
// сидят на маленьких кувшинках внизу (наведение — «Подарить другу»), гости — на своей кувшинке.
// По краям пруда — камыши и рогоз, качаются от ветра, по сезону зелёные/желтеющие/сухие в снегу.
import * as Frog from './frog.js';
import * as State from './state.js';
import { croak } from './sound.js';

const t = (key, subs) => chrome.i18n.getMessage(key, subs) || key;
const $ = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rand = (a, b) => a + Math.random() * (b - a);
// звук не должен ронять страницу
const play = (kind) => { try { Promise.resolve(croak(kind)).catch(() => {}); } catch {} };
const smooth = (x) => x * x * (3 - 2 * x);
const { statusKey, TAB_LIMIT } = State;

const debug = new URLSearchParams(location.search);
const SEASONS = ['winter', 'spring', 'summer', 'autumn'];
const HOLIDAYS = ['newyear', 'halloween', 'spring', 'birthday'];
const debugHoliday = HOLIDAYS.includes(debug.get('holiday')) ? debug.get('holiday') : null;
const HOLIDAY_SEASON = { newyear: 'winter', halloween: 'autumn', spring: 'spring' };
function currentSeason(state) {
  const q = debug.get('season');
  let s;
  if (q === 'newyear') s = { season: 'winter', holiday: 'newyear' };
  else if (SEASONS.includes(q)) s = { season: q, holiday: null };
  else s = Frog.seasonFor(Date.now(), state ?? undefined);
  if (debugHoliday) s = { season: HOLIDAY_SEASON[debugHoliday] ?? s.season, holiday: debugHoliday };
  return s;
}
const debugDecor = debug.get('decor') === 'all';
const DECOR_KEYS = ['stones', 'reeds_more', 'bloom', 'snail', 'fish', 'dragonfly_house', 'lantern'];
const lang = (chrome.i18n.getUILanguage?.() || 'en').toLowerCase().startsWith('ru') ? 'ru' : 'en';
// имя члена семьи: своё или из списка по nameSeed (State.nameOf)
const nameOf = (m) => (m ? (State.nameOf ? State.nameOf(m, lang) : m.name) || '' : '');
// фон пруда грузим лениво: без него страница работает как раньше
let ambientMod = null;
const loadAmbient = () => (ambientMod ??= import('./ambient.js').catch(() => null));
const STAGES = ['tadpole', 'froglet', 'adult'];
const debugStage = STAGES.includes(debug.get('stage')) ? debug.get('stage') : null;
const familyDemo = ['demo', 'arrive'].includes(debug.get('family')) ? debug.get('family') : null;
const todosDemo = debug.get('todos') === 'demo';
const bloomDebug = debug.get('bloom') === '1';
const visitDemo = debug.get('visit') === 'demo';
const forceReduced = debug.get('reduced') === '1';
const debugIdle = debug.get('idle'); // ?idle=<действие из idle.js> — запустить через ~1 с
const shelfDemo = debug.get('shelf') === 'demo';
const buddyDemo = debug.get('buddy') === 'demo';
const newsDemo = debug.get('news') === 'demo';
const letterDemo = debug.get('letter') === 'demo';

// модули v0.6 пишутся отдельно: грузим лениво, без файла или экспорта страница живёт как раньше
const mods = new Map();
const loadMod = (name) => {
  if (!mods.has(name)) mods.set(name, import(`./${name}`).catch(() => null));
  return mods.get(name);
};
const cssLoads = new Map();
function loadCss(href) {
  if (!cssLoads.has(href)) {
    cssLoads.set(href, new Promise((resolve) => {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = href;
      l.onload = () => resolve(true);
      l.onerror = () => { l.remove(); cssLoads.delete(href); resolve(false); };
      document.head.append(l);
    }));
  }
  return cssLoads.get(href);
}
const pad2 = (n) => String(n).padStart(2, '0');
// локальная дата 'YYYY-MM-DD' — как дни в state.js (bloomDay, log)
const dayKey = (ms = Date.now()) => { const d = new Date(ms); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };

document.title = t('newtab_title');
document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
document.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); el.setAttribute('aria-label', el.title); });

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
  // «меньше движения»: системная настройка (следим на лету) или ?reduced=1
  const motionMq = matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = forceReduced || motionMq.matches;
  document.body.classList.toggle('reduced', reduced);
  const CALM = 0.08;         // во сколько раз медленнее идёт время декора при «меньше движения»
  let sceneT = performance.now(); // часы декора: = часы кадров, а при «меньше движения» — медленнее
  // безделье (idle.js): модуль грузится лениво, план кадра — в plan (null — модуля нет)
  let idleMod = null, idle = null, plan = null;
  let lastFace = null; // отладка: __froggotchi.face()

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
    // с парой основная лягушка чуть сдвигается влево, пара садится справа
    const shift = hasPartner && stage !== 'tadpole' ? Math.round(S * PARTNER_SHIFT) : 0;
    frogX = Math.round(W / 2 - S / 2 - shift);
    frogY = Math.round(pad.y - S * 0.98 + pad.ry * 0.15);
    for (const cv of [pond, fx]) { cv.width = W * dpr; cv.height = H * dpr; }
    frogCv.width = frogCv.height = Math.round(FS * dpr);
    Object.assign(frogCv.style, { left: `${frogX}px`, top: `${frogY}px`, width: `${FS}px`, height: `${FS}px`, transformOrigin: '50% 100%' });
    document.body.classList.toggle('tadpole', stage === 'tadpole');
    frost = null; // иней перерисуем под новый размер
    initParticles();
    buildReeds();
  }

  // ---------- сезон ----------

  function refreshSeason() {
    const next = currentSeason(state);
    const changed = next.season !== season.season || next.holiday !== season.holiday;
    const holidayChanged = next.holiday !== season.holiday;
    season = next;
    const b = document.body.classList;
    for (const s of SEASONS) b.toggle(s, s === season.season);
    for (const h of HOLIDAYS) b.toggle(h === 'spring' ? 'holiday-spring' : h, h === season.holiday);
    if (changed) { frost = null; initParticles(); buildReeds(); if (winter()) fly = fly?.kind === 'flake' ? fly : null; }
    if (holidayChanged && season.holiday === 'birthday') maybeConfetti();
  }

  // ---------- состояние ----------

  let state = null;          // состояние для сцены (с демо-делами поверх при ?todos=demo)
  // время событий берём из часов кадров, чтобы язык, «+» и сердечки шли в одной шкале с анимацией
  let frameNow = performance.now();
  let reaction = null;      // { kind, at } — реакция на поглаживание
  const hearts = [];        // { at, x, y } в css px
  const pluses = [];        // { at, x, y }

  function show(s) {
    if (!s || typeof s !== 'object' || s.error) return;
    s = view(s);
    state = s;
    setFamily(s);
    setDecor(s);
    refreshSeason(); // день рождения зависит от state.born
    ambient.sync();
    for (const k of ['satiety', 'mood', 'energy']) {
      const el = $(k);
      el.firstElementChild.style.width = `${clamp(s[k], 0, 100)}%`;
      el.classList.toggle('low', s[k] < 25);
      el.title = `${t(k)}: ${Math.round(s[k])}`;
    }
    tickClock(); // таймер фокуса — сразу, не ждём следующей секунды
    checkBloom();
    try { panel?.update(s); } catch {}
    try { mailShow(); } catch {}
    try { errandsShow(); } catch {}
    wake();
  }

  function updateStatus() {
    if (!state) return;
    const now = Date.now();
    let text;
    if (reaction?.kind === 'annoyed' && frameNow - reaction.at < 3000) text = t('status_annoyed');
    else {
      try {
        const args = typeof State.statusArgs === 'function' ? State.statusArgs(state, now) : null;
        text = t(statusKey(state, now), Array.isArray(args) ? args.map(String) : [String(state.tabs), String(TAB_LIMIT)]);
      } catch { text = t('status_ok'); }
    }
    if ($('status').textContent !== text) $('status').textContent = text;
  }

  // send('pet') или send({ type: 'toggleTodo', id }); ответ — новое состояние
  async function send(msg) {
    const m = typeof msg === 'string' ? { type: msg } : msg;
    if (demo && DEMO_TYPES.has(m.type)) return demoSend(m);
    const s = await chrome.runtime.sendMessage(m);
    show(s);
    return s && typeof s === 'object' && !s.error ? view(s) : s;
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
    mouse = { x: e.clientX, y: e.clientY };
    hoverFroglets(e);
    idle?.userActivity(performance.now());
    if (reduced) wake(); // в покое кадры редкие — взгляд и подпись имени обновим сразу
  });
  addEventListener('keydown', () => idle?.userActivity(performance.now()));
  addEventListener('wheel', () => idle?.userActivity(performance.now()), { passive: true });
  document.addEventListener('mouseleave', () => { lookTarget = 0; mouse = null; });

  let tongueAt = -1;            // когда выстрелил язык (часы кадров)
  const TONGUE_MS = 400;
  // fly.kind: 'fly' | 'dragon' (лето) | 'flake' (зимой — «снежинка-муха», падает сверху)
  let fly = null;
  // при «меньше движения» мухи прилетают вдвое реже
  const flyGap = () => rand(8000, 25000) * (reduced ? 2 : 1);
  let nextFly = performance.now() + flyGap();

  function spawnFly(now) {
    if (winter()) {
      fly = {
        kind: 'flake', born: now, dur: rand(9000, 13000) * (reduced ? 1.5 : 1), calm: reduced,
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
    // меньше движения: медленнее и без мелкого дрожания
    if (reduced) Object.assign(fly, { calm: true, dur: fly.dur * 1.6, a1: fly.a1 * 0.5, a2: 0 });
  }

  function moveFly(now) {
    if (!fly) return;
    const p = (now - fly.born) / fly.dur;
    if (p >= 1) { fly = null; nextFly = now + flyGap(); return; }
    if (fly.kind === 'flake') {
      // падает, покачиваясь, и тает у воды
      fly.x = fly.x0 + Math.sin(p * Math.PI * 2 * fly.f1 + fly.ph) * fly.a1;
      fly.y = fly.y0 + (fly.y1 - fly.y0) * p;
      return;
    }
    // извилисто: основная волна + мелкое дрожание + чуть «зависает» в середине пути
    const e = p - Math.sin(p * Math.PI * 2) * 0.06;
    fly.x = fly.x0 + (fly.x1 - fly.x0) * e + (fly.calm ? 0 : Math.sin(p * 13 + fly.ph) * 18);
    fly.y = fly.yBase + Math.sin(p * Math.PI * fly.f1 + fly.ph) * fly.a1 + Math.sin(p * Math.PI * 2 * fly.f2) * fly.a2;
  }

  const inFrog = (x, y) => x >= frogX && x <= frogX + FS && y >= frogY && y <= frogY + FS;

  addEventListener('click', (e) => {
    const now = frameNow;
    idle?.userActivity(performance.now());
    wake();
    if (giftEl.contains(e.target)) return;
    // свои панели и слои (дела, угловой ряд, гости, игра) — не пруд
    if (e.target?.closest?.('.todo-panel, #todos, #corner, #visit, #game, #shelf, #shelf-tip, #news, #letter, #errands, #market, #play-tray')) return;
    // занятия с тобой: клик по пруду — мячику или в прятки
    const playing = idle?.current?.()?.name;
    if (playing === 'ball' || playing === 'seek') {
      idle.signal({ x: (e.clientX - (frogX + FS / 2)) / FS, y: (e.clientY - (frogY + FS)) / FS });
      return;
    }
    if (playing === 'feed') return;
    const kid = frogletAt(e.clientX, e.clientY);
    if (kid) { openGift(kid, 'hover', true); return; }
    if (gift && gift.step !== 'code') closeGift();
    if (fly && Math.hypot(e.clientX - fly.x, e.clientY - fly.y) < 30) {
      catchFly(now);
      return;
    }
    if (inFrog(e.clientX, e.clientY)) pet(now);
    else if (inPartner(e.clientX, e.clientY)) {
      // пару можно погладить «просто так» — шкалы это не меняет
      if (!state?.asleep) {
        play('pet');
        for (let i = 0; i < 2; i++) hearts.push({ at: now + i * 150, x: partnerBox.x + partnerBox.w * rand(0.3, 0.7), y: partnerBox.y + partnerBox.h * 0.2 });
      }
    } else if (!reduced && (e.target === pond || e.target === frogCv)) ripples.push({ x: e.clientX, y: e.clientY, at: sceneT, r: rand(50, 80) });
  });

  function catchFly(now) {
    pluses.push({ at: now, x: fly.x, y: fly.y });
    fly = null;
    tongueAt = now;
    nextFly = now + flyGap();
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
    initPetals();
    if (!W || reduced) return; // меньше движения: без снега и листьев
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
    if (!reduced && now > nextRipple) {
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

    drawFish(now);
    if (leaves.length) drawLeaves(now, dt);
    if (petals.length) drawPetals(now, dt);

    const m = Math.min(W, H);
    const guestsHere = !!family?.guests?.length;
    const bspot = buddySpot();
    for (const s of smallPads) {
      if (s === smallPads[1] && guestsHere) continue; // на её месте — кувшинка гостей
      if (s === bspot?.sp) continue;                    // на её месте — кувшинка лягушки друга
      const bob = Math.sin(now / 2600 + s.a) * 2;
      lilyPad(pctx, s.x * W, s.y * H + bob, s.r * m, s.r * m * 0.38, s.a + now / 60000, c);
    }
    if (bspot && state) drawBuddy(now, bspot, c);
    else buddyBox = null;
    drawDayBloom(now, c);
    if (decor.has('snail')) drawSnail(now);

    // большая кувшинка чуть покачивается
    // + покачивание от безделья (лягушка переступила, приземлилась)
    const bob = Math.sin(now / 1900) * S * 0.004 + (plan?.padDy ?? 0) * FS;
    pctx.fillStyle = 'rgba(0,0,0,.12)';
    pctx.beginPath(); pctx.ellipse(pad.x, pad.y + pad.ry * 0.25, pad.rx * 1.02, pad.ry * 1.05, 0, 0, Math.PI * 2); pctx.fill();
    const wall = Date.now();
    if (family && state) drawSwimmers(now, dt, wall);
    lilyPad(pctx, pad.x, pad.y + bob, pad.rx, pad.ry, -Math.PI / 2 + 0.9, c);
    if (decor.has('bloom')) drawBloom(now, bob);
    if (family && state) {
      drawClutch(now);
      // подплывающая пара — поверх кувшинки гостей, сидящая — за лягушатами
      if (!arrive) drawPartner(now, bob);
      drawFroglets(now, wall, c);
      drawGuests(now, wall, c);
      if (arrive) drawPartner(now, bob);
    } else partnerBox = null;
    if (state) drawPadHoliday(now, bob);
    drawReeds(now);
    drawStones(now);
    if (decor.has('dragonfly_house') && !winter()) drawPerchedDragonfly(now); // зимой стрекозы спят
    drawBankHoliday(now);
    pruneSprites();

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
    drawBug(fly.x, fly.y, fly.x1 > fly.x0, now);
  }

  // муха: крылышки машут, голова — по направлению полёта
  function drawBug(x, y, right, now, scale = 1) {
    const flap = Math.sin(now / 18);
    const ink = dark.matches ? '#d8dccb' : '#1d2616';
    xctx.save();
    xctx.translate(x, y);
    if (scale !== 1) xctx.scale(scale, scale);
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
    xctx.beginPath(); xctx.arc(right ? 4.5 : -4.5, -0.5, 2.2, 0, Math.PI * 2); xctx.fill();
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

  // ---------- семья: пара, икра, головастики, лягушата, гости ----------

  const HOUR = 3600 * 1000;
  const PARTNER_K = 0.78;       // пара чуть меньше основной
  const PARTNER_SHIFT = 0.32;   // насколько основная сдвигается влево (доля S)
  const ARRIVE_SHOW = 12 * HOUR; // столько после прихода пары показываем, как она подплывает
  const ARRIVE_MS = 5200;
  const ARRIVE_KEY = 'froggotchi.partnerArrivalShown';
  const GLANCE_MS = 2800;
  // маленькие кувшинки лягушат у нижнего края (доли экрана); середину занимает HUD
  const FROGLET_SLOTS = [[0.12, 0.915], [0.22, 0.94], [0.31, 0.9], [0.7, 0.93], [0.8, 0.905]];
  const slotOf = [];            // slotOf[i] — id лягушонка на i-й кувшинке (место за ним закреплено)

  let family = null;            // state.family (или демо)
  let hasPartner = false;
  let mouse = null;             // курсор, css px; null — ушёл со страницы
  const deco = { scarf: false, partyHat: false, holidayHat: null, flower: false }; // сезонное — как у основной
  let glance = 0, glanceAt = -1;
  let nextGlance = performance.now() + rand(20000, 40000);
  let arrive = null;            // { at, ripple } — пара подплывает (часы кадров)
  let arriveChecked = null;     // arrivedAt, для которого уже решили, показывать ли
  let partnerBox = null;        // где нарисована пара — для клика

  // демо-семья для ?family=…: времена от момента открытия, в хранилище ничего не пишется
  const demoGone = new Set();
  const demoFam = familyDemo && (() => {
    const now = Date.now();
    return {
      care: { day: null, streak: 3 },
      partner: { arrivedAt: familyDemo === 'arrive' ? now - 60000 : now - 50 * HOUR, palette: 'rose', from: null, nameSeed: 5 },
      clutch: { laidAt: now - 3 * HOUR, size: 4 },
      brood: [
        { id: 'demo-t1', hatchedAt: now - 10 * HOUR, palette: 'green', nameSeed: 3 },
        { id: 'demo-t2', hatchedAt: now - 20 * HOUR, palette: 'rose', nameSeed: 8 },
        { id: 'demo-f1', hatchedAt: now - 50 * HOUR, palette: 'sky', nameSeed: 1 },
        { id: 'demo-f2', hatchedAt: now - 60 * HOUR, palette: 'sand', nameSeed: 14 },
      ],
      guests: [{ id: 'demo-g1', arrivedAt: now - 5 * HOUR, palette: 'sky', from: 'Аня', born: now - 40 * HOUR, nameSeed: 21 }],
      lastClutchAt: null, released: 2, gifted: 1,
    };
  })();

  function setFamily(s) {
    family = demoFam
      ? { ...demoFam, brood: demoFam.brood.filter((m) => !demoGone.has(m.id)), gifted: demoFam.gifted + demoGone.size }
      : s?.family ?? null;
    // без broodStage (старый state.js) семью не рисуем
    if (!State.broodStage) family = null;
    const p = family?.partner;
    if (p && arriveChecked !== p.arrivedAt) {
      arriveChecked = p.arrivedAt;
      // при «меньше движения» пара сразу сидит на месте
      if (shouldArrive(p) && !reduced) arrive = { at: null }; // начало — с первого кадра, где пара рисуется
    }
    if (!!p !== hasPartner) { hasPartner = !!p; layout(); }
    const out = family?.released ?? 0, given = family?.gifted ?? 0;
    const el = $('family-stats');
    el.hidden = !(out > 0 || given > 0);
    if (!el.hidden) el.textContent = t('newtab_family_stats', [String(out), String(given)]);
  }

  // Анимацию прихода показываем один раз (первая открытая вкладка в первые 12 ч)
  function shouldArrive(p) {
    if (familyDemo === 'arrive') return true;
    if (familyDemo || !(Date.now() - p.arrivedAt < ARRIVE_SHOW)) return false;
    try {
      if (localStorage.getItem(ARRIVE_KEY) === String(p.arrivedAt)) return false;
      localStorage.setItem(ARRIVE_KEY, String(p.arrivedAt));
      return true;
    } catch { return false; }
  }

  // «переглядываются» раз в 20–40 с
  function updateGlance(now) {
    if (reduced || !hasPartner || arrive || state?.asleep) { glance = 0; glanceAt = -1; return; }
    if (glanceAt < 0 && now >= nextGlance) glanceAt = now;
    if (glanceAt < 0) return;
    const p = (now - glanceAt) / GLANCE_MS;
    if (p >= 1) { glanceAt = -1; glance = 0; nextGlance = now + rand(20000, 40000); return; }
    glance = p < 0.2 ? smooth(p / 0.2) : p > 0.8 ? smooth((1 - p) / 0.2) : 1;
  }

  // Маленькие лягушки рисуются в свои offscreen-холсты и копируются на пруд.
  // Запись в sprites живёт, пока её ключ рисуется; остальное чистит pruneSprites.
  const sprites = new Map();
  const seen = new Set();

  function spriteFor(key, size) {
    let r = sprites.get(key);
    if (!r) {
      const cv = document.createElement('canvas');
      r = { cv, ctx: cv.getContext('2d'), nextBlink: sceneT + rand(500, 4000), ph: rand(0, Math.PI * 2) };
      sprites.set(key, r);
    }
    const px = Math.max(1, Math.round(size * dpr));
    if (r.cv.width !== px) r.cv.width = r.cv.height = px;
    seen.add(key);
    return r;
  }

  function pruneSprites() {
    for (const k of sprites.keys()) if (!seen.has(k)) sprites.delete(k);
    seen.clear();
  }

  // своё моргание у каждой: модульные таймеры animateFace — только для основной
  function blink(r, f, now) {
    if (now <= r.nextBlink) return;
    const p = (now - r.nextBlink) / 170;
    if (p >= 1) r.nextBlink = now + rand(2500, 6500);
    else f.lid = Math.max(f.lid, 1 - Math.abs(p * 2 - 1));
  }

  function kidFace(palette, stage, r, now, period = 620) {
    const f = {
      palette: palette || 'green', stage, lid: 0.3, brow: 0.15, mouth: 0.5, look: 0,
      scarf: deco.scarf && stage !== 'tadpole', partyHat: false,
      breath: (Math.sin(now / period + r.ph) + 1) / 2,
    };
    if (state?.asleep) { f.lid = 1; f.mouth = 0.2; } else blink(r, f, now);
    return f;
  }

  // низ-центр спрайта в (x, y)
  function blit(r, x, y, size) {
    pctx.drawImage(r.cv, x - size / 2, y - size, size, size);
  }

  const guestStage = (g, now) => {
    const age = now - g.born;
    return age < 24 * HOUR ? 'tadpole' : age < 60 * HOUR ? 'froglet' : 'adult';
  };

  function guestPad() {
    const m = Math.min(W, H);
    const n = family?.guests?.length ?? 0;
    return { x: W * 0.86, y: H * 0.7, r: m * (0.05 + 0.014 * Math.max(1, n)) };
  }

  // головастики: свои и гостевые, в воде (до большой кувшинки — уплывают под неё)
  function drawSwimmers(now, dt, wall) {
    const m = Math.min(W, H);
    const T = Math.round(m * 0.09);
    const pond = { x: W / 2, y: H * 0.66, rx: W * 0.4, ry: H * 0.2 };
    for (const b of family.brood ?? []) {
      if (State.broodStage(b, wall) === 'tadpole') swimmer(`t:${b.id}`, b.palette, pond, T, now, dt);
    }
    const gp = guestPad();
    const home = { x: gp.x - gp.r * 0.3, y: gp.y + gp.r * 0.6, rx: m * 0.11, ry: m * 0.06 };
    for (const g of family.guests ?? []) {
      if (guestStage(g, wall) === 'tadpole') swimmer(`gt:${g.id}`, g.palette, home, T * 0.85, now, dt);
    }
  }

  function swimmer(key, palette, home, size, now, dt) {
    const r = spriteFor(key, size);
    if (r.x == null) {
      const a = rand(0, Math.PI * 2), d = Math.sqrt(Math.random()) * 0.8;
      Object.assign(r, { x: home.x + Math.cos(a) * home.rx * d, y: home.y + Math.sin(a) * home.ry * d, vx: 0, vy: 0, w: rand(0, Math.PI * 2), dir: 1, tilt: 0 });
    }
    const sec = dt / 1000;
    // блуждание: желаемая скорость поворачивается понемногу
    r.w += rand(-1, 1) * 2.2 * sec;
    let dx = Math.cos(r.w) * 26, dy = Math.sin(r.w) * 14;
    // держится своего участка пруда
    const ex = (r.x - home.x) / home.rx, ey = (r.y - home.y) / home.ry;
    const d = Math.hypot(ex, ey);
    if (d > 0.75) {
      const k = (d - 0.75) * 120;
      dx -= (ex / d) * k; dy -= (ey / d) * k;
      r.w = Math.atan2(-ey, -ex) + rand(-0.5, 0.5) * sec; // разворачивается к дому
    }
    // расплывается от курсора
    let flee = 0;
    if (mouse) {
      const mx = r.x - mouse.x, my = r.y - mouse.y, md = Math.hypot(mx, my);
      const R = 150;
      if (md < R && md > 0.1) {
        flee = 1 - md / R;
        dx += (mx / md) * 220 * flee; dy += (my / md) * 150 * flee;
        r.w = Math.atan2(my, mx);
      }
    }
    const ease = Math.min(1, sec * (flee ? 6 : 1.6));
    r.vx += (dx - r.vx) * ease;
    r.vy += (dy - r.vy) * ease;
    r.x += r.vx * sec; r.y += r.vy * sec;
    if (Math.abs(r.vx) > 4) r.dir = r.vx > 0 ? 1 : -1;
    r.tilt += (clamp((r.vy / 60) * r.dir, -0.4, 0.4) - r.tilt) * 0.1;

    const speed = Math.hypot(r.vx, r.vy);
    const f = kidFace(palette, 'tadpole', r, now, 260 - Math.min(160, speed));
    f.look = -0.6; // смотрит вперёд (в frog.js головастик плывёт влево)
    Frog.drawFrog(r.ctx, r.cv.width, f);
    pctx.save();
    pctx.translate(r.x, r.y);
    pctx.rotate(r.tilt);
    pctx.scale(-r.dir, 1);
    pctx.drawImage(r.cv, -size / 2, -size * 0.6, size, size);
    pctx.restore();
  }

  // икра — в воде у переднего левого края кувшинки
  function drawClutch(now) {
    if (!family.clutch || !Frog.drawEggs) return;
    const E = Math.round(S * 0.36);
    const r = spriteFor('clutch', E);
    r.ctx.setTransform(1, 0, 0, 1, 0, 0);
    r.ctx.clearRect(0, 0, r.cv.width, r.cv.height);
    Frog.drawEggs(r.ctx, r.cv.width, { count: clamp(family.clutch.size | 0, 1, 9), t: now });
    pctx.drawImage(r.cv, pad.x - pad.rx * 1.02 - E / 2, pad.y + pad.ry * 0.95 - E / 2, E, E);
  }

  function drawPartner(now, bob) {
    const p = family.partner;
    if (!p) { partnerBox = null; return; }
    const P = Math.round(S * PARTNER_K);
    const r = spriteFor('partner', P);
    const asleep = !!state?.asleep;
    const f = {
      palette: p.palette || 'rose', stage: 'adult', lid: 0.35, brow: 0.2, mouth: 0.45,
      scarf: deco.scarf, partyHat: deco.partyHat, holidayHat: deco.holidayHat, flower: deco.flower,
      breath: (Math.sin(now / (asleep ? 950 : 650) + 1.7) + 1) / 2,
    };
    if (asleep) { f.lid = 1; f.mouth = 0.25; f.brow = 0.3; } else blink(r, f, now);
    // за курсором следит лениво, а при переглядывании — смотрит на основную (влево)
    f.look = look * 0.6 * (1 - glance) - 0.9 * glance;
    f.mouth += 0.3 * glance;
    const pp = arrive ? null : plan?.partner;
    if (pp && idleMod) idleMod.applyFace(f, pp.face);

    // место на кувшинке: справа и чуть дальше (выше) основной
    const tx = pad.x + S * 0.41, ty = pad.y - pad.ry * 0.1 + bob;
    let x = tx, y = ty, vis = 1;
    if (arrive) {
      arrive.at ??= now;
      const q = (now - arrive.at) / ARRIVE_MS;
      if (q >= 1) arrive = null;
      else {
        // подплывает из-за правого края (видна только голова над водой), потом запрыгивает
        const waterY = pad.y + pad.ry * 1.35 + Math.sin(now / 500) * 2;
        const sx = tx + P * 0.35;
        f.look = -0.8;
        if (q < 0.72) {
          const e = 1 - (1 - q / 0.72) ** 2;
          x = W + P * 0.6 + (sx - W - P * 0.6) * e;
          y = waterY + P * 0.4;
          vis = 0.6;
          if (now - (arrive.ripple ?? 0) > 450) {
            arrive.ripple = now;
            ripples.push({ x, y: waterY, at: now, r: rand(30, 50) });
          }
        } else {
          const h = (q - 0.72) / 0.28;
          x = sx + (tx - sx) * smooth(h);
          y = waterY + P * 0.4 + (ty - waterY - P * 0.4) * smooth(h) - Math.sin(h * Math.PI) * P * 0.35;
          vis = 0.6 + 0.4 * Math.min(1, h * 3);
        }
      }
    }
    Frog.drawFrog(r.ctx, r.cv.width, f);
    if (vis < 1) {
      // нижняя часть — под водой: рисуем только верх картинки
      pctx.drawImage(r.cv, 0, 0, r.cv.width, r.cv.height * vis, x - P / 2, y - P, P, P * vis);
    } else if (pp && (pp.offset || pp.tilt)) {
      // безделье: склонила голову к основной / качнулась — поворот вокруг низа-центра
      pctx.save();
      pctx.translate(x + (pp.offset?.x ?? 0) * S, y + (pp.offset?.y ?? 0) * S);
      pctx.rotate(pp.tilt ?? 0);
      pctx.drawImage(r.cv, -P / 2, -P, P, P);
      pctx.restore();
    } else blit(r, x, y, P);
    partnerBox = { x: x - P * 0.45, y: y - P * 0.85, w: P * 0.9, h: P * 0.85 };
  }

  const inPartner = (x, y) => !!partnerBox && !arrive &&
    x >= partnerBox.x && x <= partnerBox.x + partnerBox.w && y >= partnerBox.y && y <= partnerBox.y + partnerBox.h;

  // лягушата на маленьких кувшинках у нижнего края; 'leaving' — уходят прыжками за край
  function drawFroglets(now, wall, c) {
    const m = Math.min(W, H);
    const r0 = m * 0.045;
    const F = Math.round(m * 0.1);
    const kids = (family.brood ?? []).filter((b) => ['froglet', 'leaving'].includes(State.broodStage(b, wall)));
    // за каждым лягушонком закреплена своя кувшинка, чтобы после подарка соседи не перескакивали
    const ids = new Set(kids.map((b) => b.id));
    for (let i = 0; i < Math.max(FROGLET_SLOTS.length, slotOf.length); i++) if (!ids.has(slotOf[i])) slotOf[i] = null;
    while (slotOf.length > FROGLET_SLOTS.length && slotOf.at(-1) == null) slotOf.pop();
    for (const b of kids) {
      const st = State.broodStage(b, wall);
      let i = slotOf.indexOf(b.id);
      if (i < 0) { i = slotOf.indexOf(null); if (i < 0) i = FROGLET_SLOTS.length; slotOf[i] = b.id; }
      const [sx, sy] = FROGLET_SLOTS[i % FROGLET_SLOTS.length];
      const px = sx * W, py = sy * H;
      const pb = Math.sin(now / 2400 + sx * 9) * 1.5;
      lilyPad(pctx, px, py + pb, r0, r0 * 0.38, sx * 11 + now / 70000, c);
      const r = spriteFor(`f:${b.id}`, F);
      let x = px, y = py + pb + r0 * 0.08;
      r.hit = null;
      if (st === 'leaving') {
        r.leaveAt ??= now;
        const HOP = 560, REST = 220, len = m * 0.09;
        const k = (now - r.leaveAt) / (HOP + REST);
        const n = Math.floor(k);
        const fr = Math.min(1, ((k - n) * (HOP + REST)) / HOP);
        const dir = sx < 0.5 ? -1 : 1;
        x += dir * len * (n + smooth(fr));
        y -= Math.sin(fr * Math.PI) * len * 0.55;
        if (x < -F || x > W + F) continue; // ушёл в большой мир
      }
      const f = kidFace(b.palette, 'froglet', r, now);
      if (mouse && !state?.asleep) f.look = clamp((mouse.x - x) / 250, -1, 1) * 0.8;
      if (gift?.id === b.id) { f.mouth = 0.85; f.brow = 0; }
      Frog.drawFrog(r.ctx, r.cv.width, f);
      blit(r, x, y, F);
      if (st === 'froglet') r.hit = { id: b.id, member: b, x, y: y - F * 0.35, rad: F * 0.48, top: y - F * 0.75, below: py + pb + r0 * 0.38 + 6 };
    }
    // лягушонок, которому открыли подарок, ушёл (вырос/удалён) — закрываем окошко
    if (gift && gift.step !== 'code' && !sprites.get(`f:${gift.id}`)?.hit) closeGift();
  }

  // гости: своя кувшинка справа, подпись «от …»
  function drawGuests(now, wall, c) {
    const list = family.guests ?? [];
    if (!list.length) return;
    const gp = guestPad();
    const m = Math.min(W, H);
    const bobG = Math.sin(now / 2600 + 2.2) * 2;
    lilyPad(pctx, gp.x, gp.y + bobG, gp.r, gp.r * 0.38, 2.2 + now / 60000, c);
    const sitting = list.filter((g) => guestStage(g, wall) !== 'tadpole');
    sitting.forEach((g, i) => {
      const st = guestStage(g, wall);
      const size = Math.round(m * (st === 'adult' ? 0.12 : 0.1));
      const r = spriteFor(`g:${g.id}`, size);
      const off = sitting.length > 1 ? (i / (sitting.length - 1) - 0.5) * gp.r * 1.1 : 0;
      const f = kidFace(g.palette, st, r, now);
      if (mouse && !state?.asleep) f.look = clamp((mouse.x - gp.x) / 300, -1, 1) * 0.7;
      Frog.drawFrog(r.ctx, r.cv.width, f);
      const gx = gp.x + off, gy = gp.y + bobG + gp.r * 0.06;
      blit(r, gx, gy, size);
      r.nameHit = { member: g, key: `g:${g.id}`, x: gx - size * 0.4, y: gy - size * 0.85, w: size * 0.8, h: size * 0.85 };
    });
    const names = [...new Set(list.map((g) => (g.from || '').trim()).filter(Boolean))];
    const label = names.length ? t('newtab_family_from', [names.join(', ')]) : t('newtab_family_gift_anon');
    pctx.save();
    pctx.font = '11px system-ui, sans-serif';
    pctx.textAlign = 'center';
    pctx.fillStyle = dark.matches ? 'rgba(227,232,214,.6)' : 'rgba(29,38,22,.6)';
    pctx.fillText(label, gp.x, gp.y + gp.r * 0.38 + 16);
    pctx.restore();
  }

  // ---------- подарок лягушонка ----------

  const giftEl = $('gift');
  const giftCode = $('gift-code');
  const giftFrom = $('gift-from');
  const giftTo = $('gift-to');
  const giftErr = $('gift-error');
  let gift = null;              // { id, member, step: 'hover'|'form'|'confirm'|'code', pinned }
  let hideTimer = 0;

  function frogletAt(x, y) {
    for (const r of sprites.values()) {
      if (r.hit && Math.hypot(x - r.hit.x, y - r.hit.y) < r.hit.rad) return r.hit;
    }
    return null;
  }

  function hoverFroglets(e) {
    const kid = frogletAt(e.clientX, e.clientY);
    pond.style.cursor = kid ? 'pointer' : '';
    if (kid) {
      clearTimeout(hideTimer);
      if (!gift || (gift.step === 'hover' && gift.id !== kid.id && !gift.pinned)) openGift(kid, 'hover');
    } else if (gift?.step === 'hover' && !gift.pinned && !giftEl.contains(e.target)) {
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => { if (gift?.step === 'hover' && !gift.pinned) closeGift(); }, 350);
    }
  }
  giftEl.addEventListener('mouseenter', () => clearTimeout(hideTimer));

  function openGift(kid, step, pinned = false) {
    clearTimeout(hideTimer);
    gift = { id: kid.id, member: kid.member, step, pinned };
    const left = kid.member.hatchedAt + (State.GROW_AFTER ?? 48 * HOUR) + (State.LINGER ?? 24 * HOUR) - Date.now();
    $('gift-label').textContent = t('newtab_family_froglet', [String(Math.max(1, Math.ceil(left / HOUR)))]);
    giftFrom.value = '';
    giftTo.value = '';
    giftErr.hidden = true;
    setStep(step);
    giftEl.hidden = false;
    // над лягушонком, не вылезая за экран; растёт вверх
    const w = giftEl.offsetWidth || 240;
    giftEl.style.left = `${Math.round(clamp(kid.x - w / 2, 8, W - w - 8))}px`;
    giftEl.style.bottom = `${Math.round(H - kid.top + 4)}px`;
  }

  function setStep(step) {
    if (!gift) return;
    gift.step = step;
    if (step !== 'hover') gift.pinned = true;
    giftEl.dataset.step = step;
  }

  function closeGift() {
    clearTimeout(hideTimer);
    gift = null;
    giftEl.hidden = true;
    pond.style.cursor = '';
  }

  $('gift-open').onclick = () => { setStep('form'); giftFrom.focus(); };
  $('gift-create').onclick = () => setStep('confirm');
  giftFrom.addEventListener('keydown', (e) => { if (e.key === 'Enter') giftTo.focus(); });
  giftTo.addEventListener('keydown', (e) => { if (e.key === 'Enter') setStep('confirm'); });
  $('gift-no').onclick = closeGift;
  $('gift-yes').onclick = sendGift;
  $('gift-done').onclick = closeGift;
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && gift && gift.step !== 'code') closeGift(); });

  async function sendGift() {
    const g = gift;
    if (!g || g.busy) return;
    g.busy = true;
    $('gift-yes').disabled = true;
    const from = giftFrom.value.trim().slice(0, 24);
    const to = giftTo.value.trim().slice(0, 24); // «кому» — только для альбома
    let code = null;
    try {
      if (demoFam) {
        // демо: настоящий код, но в хранилище ничего не меняется
        code = State.encodeGift
          ? State.encodeGift({ v: 1, id: g.id, palette: g.member.palette, born: g.member.hatchedAt, from, name: nameOf(g.member) })
          : 'FROG1.demo';
        demoGone.add(g.id);
        setFamily(state);
      } else {
        const res = await chrome.runtime.sendMessage({ type: 'giftFroglet', id: g.id, from, to });
        if (res?.state) show(res.state);
        if (typeof res?.gift === 'string') code = res.gift;
      }
    } catch {}
    g.busy = false;
    $('gift-yes').disabled = false;
    if (gift !== g) return;
    if (!code) { giftErr.textContent = t('gift_error'); giftErr.hidden = false; return; }
    g.code = code;
    giftCode.value = code;
    setStep('code');
    giftCode.focus();
    giftCode.select();
  }

  $('gift-copy').onclick = async () => {
    if (!gift?.code) return;
    try { await navigator.clipboard.writeText(gift.code); }
    catch { giftCode.select(); document.execCommand('copy'); }
    const b = $('gift-copy');
    b.textContent = t('gift_copied');
    setTimeout(() => { b.textContent = t('gift_copy'); }, 1500);
  };

  $('gift-download').onclick = () => {
    if (!gift?.code) return;
    const url = URL.createObjectURL(new Blob([`${gift.code}\n`], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `froglet-${String(gift.id).replace(/[^\w-]/g, '').slice(0, 16) || 'gift'}.froggo`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  // ---------- камыши и рогоз по краям пруда ----------

  // Группы: два нижних угла (крупнее, ближе) и по бокам (мельче, дальше).
  // Стебли и листья строятся детерминированно при layout, каждый кадр — только кривые.
  let reeds = [];
  let perchPos = null;          // где сидит стрекоза (dragonfly_house)

  function buildReeds() {
    reeds = [];
    if (!W) return;
    const r = prng(7);
    const m = Math.min(W, H);
    const groups = [
      { x: 0.015, y: 1.0, h: 0.3, n: 7, spread: 0.06, lean: 0.12 },
      { x: 0.985, y: 1.0, h: 0.28, n: 7, spread: 0.06, lean: -0.12 },
      { x: 0.012, y: 0.56, h: 0.17, n: 5, spread: 0.035, lean: 0.1 },
      { x: 0.99, y: 0.48, h: 0.15, n: 4, spread: 0.03, lean: -0.1 },
    ];
    // обживающийся пруд: ещё одна группа слева пониже и пучок справа
    if (decor.has('reeds_more')) {
      groups.push({ x: 0.02, y: 0.8, h: 0.22, n: 6, spread: 0.035, lean: 0.12, more: true });
      groups.push({ x: 0.975, y: 0.76, h: 0.16, n: 4, spread: 0.025, lean: -0.1, more: true });
    }
    delete decorPos.reeds_more;
    if (decor.has('reeds_more')) decorPos.reeds_more = { x: W * 0.035, y: H * 0.8 - m * 0.1, r: m * 0.08 };
    for (const g of groups) {
      const items = [];
      for (let i = 0; i < g.n * 2; i++) {
        const leaf = i % 2 === 1;
        const h = m * g.h * (leaf ? 0.55 + r() * 0.45 : 0.7 + r() * 0.35);
        items.push({
          leaf,
          x: W * (g.x + (r() - 0.5) * g.spread * 2),
          y: H * g.y + (g.y < 1 ? (r() - 0.5) * m * 0.03 : m * 0.02),
          h,
          lean: g.lean + (r() - 0.5) * (leaf ? 0.5 : 0.18),
          w: m * (leaf ? 0.012 + r() * 0.006 : 0.004 + r() * 0.002),
          ph: r() * Math.PI * 2,
          f: 0.7 + r() * 0.6,
          amp: leaf ? 0.05 : 0.035,
          cattail: !leaf && r() < 0.75,
          shade: r(),
        });
      }
      // дальние сначала: выше база — дальше
      items.sort((a, b) => a.y - b.y);
      // стрекоза садится на самый высокий стебель правой нижней группы
      if (g === groups[1]) {
        const stem = items.filter((it) => !it.leaf).sort((a, b) => b.h - a.h)[0];
        if (stem) stem.perch = true;
      }
      reeds.push(...items);
    }
  }

  function reedColors() {
    const d = dark.matches;
    const s = season.season;
    if (s === 'winter') {
      return d
        ? { leaf: ['#6b5e45', '#5a4f3a'], stem: '#62573f', head: '#3e2e20', snow: '#cfd9e2' }
        : { leaf: ['#c2ab7a', '#a8915f'], stem: '#a99262', head: '#6a4a30', snow: '#ffffff' };
    }
    if (s === 'autumn') {
      return d
        ? { leaf: ['#6e6630', '#5a5a2c'], stem: '#5e5a2c', head: '#45301e' }
        : { leaf: ['#c9a944', '#9f9a46'], stem: '#a8973e', head: '#6e4526' };
    }
    return d
      ? { leaf: ['#3f6034', '#2f4c2a'], stem: '#3b5a2f', head: '#4a301d' }
      : { leaf: ['#6f9a48', '#4f7a34'], stem: '#5f8a3e', head: '#734828' };
  }

  // точка и касательная на квадратичной кривой
  const qpt = (u, x0, y0, cx, cy, x1, y1) => {
    const v = 1 - u;
    return [v * v * x0 + 2 * v * u * cx + u * u * x1, v * v * y0 + 2 * v * u * cy + u * u * y1,
      Math.atan2(2 * v * (cy - y0) + 2 * u * (y1 - cy), 2 * v * (cx - x0) + 2 * u * (x1 - cx))];
  };

  function drawReeds(now) {
    if (!reeds.length) return;
    const c = reedColors();
    const gust = Math.sin(now / 5200) * 0.5 + Math.sin(now / 2300 + 1) * 0.25;
    pctx.save();
    pctx.lineCap = 'round';
    for (const s of reeds) {
      const sway = (Math.sin((now / 1000) * s.f + s.ph) * 0.6 + gust * 0.6) * s.amp;
      const x1 = s.x + (s.lean + sway) * s.h, y1 = s.y - s.h;
      // изгиб: верх отклоняется сильнее основания
      const cx = s.x + (x1 - s.x) * 0.25, cy = s.y - s.h * 0.55;
      if (s.leaf) {
        // узкий лист: два края, сходящиеся к острию
        pctx.fillStyle = c.leaf[s.shade < 0.5 ? 0 : 1];
        pctx.beginPath();
        pctx.moveTo(s.x - s.w / 2, s.y);
        pctx.quadraticCurveTo(cx - s.w * 0.3, cy, x1, y1);
        pctx.quadraticCurveTo(cx + s.w * 0.7, cy, s.x + s.w / 2, s.y);
        pctx.closePath();
        pctx.fill();
        if (c.snow) {
          // снег лёг на середину листа
          const [sx, sy, a] = qpt(0.55, s.x, s.y, cx, cy, x1, y1);
          pctx.fillStyle = c.snow;
          pctx.beginPath(); pctx.ellipse(sx, sy, s.w * 0.9, s.w * 0.45, a + Math.PI / 2, 0, Math.PI * 2); pctx.fill();
        }
        continue;
      }
      pctx.strokeStyle = c.stem;
      pctx.lineWidth = s.w;
      pctx.beginPath();
      pctx.moveTo(s.x, s.y);
      pctx.quadraticCurveTo(cx, cy, x1, y1);
      pctx.stroke();
      if (s.perch) { const [px, py] = qpt(0.6, s.x, s.y, cx, cy, x1, y1); perchPos = { x: px, y: py }; }
      if (!s.cattail) continue;
      // початок рогоза: вытянутый бурый цилиндр под самой верхушкой, над ним тонкий шип
      const [hx, hy, a] = qpt(0.84, s.x, s.y, cx, cy, x1, y1);
      const len = s.h * 0.13, rad = s.w * 1.9;
      pctx.save();
      pctx.translate(hx, hy);
      pctx.rotate(a);
      pctx.fillStyle = c.head;
      pctx.beginPath();
      pctx.ellipse(0, 0, len / 2, rad, 0, 0, Math.PI * 2);
      pctx.fill();
      pctx.fillStyle = 'rgba(255,255,255,.12)';
      pctx.beginPath(); pctx.ellipse(0, -rad * 0.35, len * 0.42, rad * 0.35, 0, 0, Math.PI * 2); pctx.fill();
      if (c.snow) {
        // снежная шапка на верхнем конце початка
        pctx.fillStyle = c.snow;
        pctx.beginPath(); pctx.ellipse(len * 0.42, 0, rad * 1.3, rad * 1.15, 0, 0, Math.PI * 2); pctx.fill();
      }
      pctx.restore();
    }
    pctx.restore();
  }

  // ---------- обживающийся пруд: декор по State.decorFor ----------

  let decor = new Set();
  const decorPos = {};          // key → { x, y, r } — где нарисовано (для искорки)
  const sparkles = [];          // { key, at } — подсветка нового
  const DECOR_SEEN_KEY = 'froggotchi.decorSeen';
  const SPARKLE_MS = 2600;

  function setDecor(s) {
    const list = debugDecor ? (State.DECOR?.map((d) => d.key) ?? DECOR_KEYS) : (State.decorFor?.(s) ?? []);
    const next = new Set(list);
    if (next.size === decor.size && [...next].every((k) => decor.has(k))) return;
    const reedsChanged = next.has('reeds_more') !== decor.has('reeds_more');
    decor = next;
    if (reedsChanged) buildReeds();
    // новое — искорка при первом показе; увиденное запоминаем (в отладке — нет)
    let seen = [];
    try { seen = JSON.parse(localStorage.getItem(DECOR_SEEN_KEY) || '[]'); } catch {}
    if (!Array.isArray(seen)) seen = [];
    const fresh = debugDecor ? [...decor] : [...decor].filter((k) => !seen.includes(k));
    for (const key of fresh) if (!sparkles.some((sp) => sp.key === key)) sparkles.push({ key, at: null });
    if (fresh.length && !debugDecor) {
      try { localStorage.setItem(DECOR_SEEN_KEY, JSON.stringify([...new Set([...seen, ...fresh])])); } catch {}
    }
  }

  const lightsOn = () => dark.matches || new Date().getHours() >= 19 || new Date().getHours() < 6 || !!state?.night;

  // камни у левого берега; фонарик стоит на большом
  function stoneSpot() {
    const m = Math.min(W, H);
    return { x: W * 0.065, y: H * 0.68, m };
  }

  function drawStone(x, y, rx, ry, seed) {
    const d = dark.matches;
    pctx.save();
    // вода у камня
    pctx.strokeStyle = d ? 'rgba(170,200,215,.18)' : 'rgba(50,100,90,.22)';
    pctx.lineWidth = 1.2;
    pctx.beginPath(); pctx.ellipse(x, y + ry * 0.55, rx * 1.25, ry * 0.45, 0, 0, Math.PI * 2); pctx.stroke();
    const g = pctx.createRadialGradient(x - rx * 0.35, y - ry * 0.5, rx * 0.1, x, y, rx * 1.1);
    g.addColorStop(0, d ? '#6d7470' : '#b9bcb2');
    g.addColorStop(1, d ? '#353b39' : '#7d8478');
    pctx.fillStyle = g;
    pctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const wob = 1 + Math.sin(a * 3 + seed) * 0.06 + Math.sin(a * 5 + seed * 2) * 0.03;
      // низ срезан водой
      const py = y + Math.min(Math.sin(a) * ry * wob, ry * 0.55);
      const px = x + Math.cos(a) * rx * wob;
      if (i) pctx.lineTo(px, py); else pctx.moveTo(px, py);
    }
    pctx.closePath();
    pctx.fill();
    pctx.strokeStyle = d ? 'rgba(0,0,0,.45)' : 'rgba(40,50,35,.45)';
    pctx.lineWidth = 1.2;
    pctx.stroke();
    if (winter()) {
      pctx.fillStyle = d ? '#cfd9e2' : '#ffffff';
      pctx.beginPath(); pctx.ellipse(x - rx * 0.05, y - ry * 0.72, rx * 0.72, ry * 0.32, 0, 0, Math.PI * 2); pctx.fill();
    } else {
      // мох
      pctx.fillStyle = d ? 'rgba(90,120,60,.5)' : 'rgba(110,150,70,.55)';
      pctx.beginPath(); pctx.ellipse(x + rx * 0.2, y - ry * 0.55, rx * 0.35, ry * 0.18, 0.2, 0, Math.PI * 2); pctx.fill();
    }
    pctx.restore();
  }

  function drawStones(now) {
    const { x, y, m } = stoneSpot();
    const big = { rx: m * 0.05, ry: m * 0.034 };
    if (decor.has('stones')) {
      drawStone(x + m * 0.058, y + m * 0.018, m * 0.03, m * 0.02, 4);
      drawStone(x, y, big.rx, big.ry, 1);
      decorPos.stones = { x: x + m * 0.02, y: y - big.ry * 0.3, r: m * 0.07 };
    } else if (decor.has('lantern')) {
      drawStone(x, y, big.rx, big.ry, 1); // фонарику нужен хотя бы один камень
    }
    if (decor.has('lantern')) drawLantern(x - big.rx * 0.1, y - big.ry * 0.62, m * 0.034, now);
  }

  // бумажный фонарик: красная «бочка» с рёбрами, ночью и в тёмной теме — тёплый свет
  function drawLantern(x, y, h, now) {
    const w = h * 0.78;
    const lit = lightsOn();
    const fl = 0.85 + 0.15 * Math.sin(now / 130) * Math.sin(now / 370 + 1);
    pctx.save();
    if (lit) {
      const g = pctx.createRadialGradient(x, y - h * 0.55, 0, x, y - h * 0.55, h * 3.2);
      g.addColorStop(0, `rgba(255,190,90,${0.42 * fl})`);
      g.addColorStop(1, 'rgba(255,190,90,0)');
      pctx.fillStyle = g;
      pctx.fillRect(x - h * 3.2, y - h * 3.8, h * 6.4, h * 6.4);
    }
    const ink = dark.matches ? '#1a1410' : '#2b2118';
    // ножки-подставка
    pctx.fillStyle = ink;
    pctx.fillRect(x - w * 0.32, y - h * 0.12, w * 0.64, h * 0.12);
    // тело
    const body = pctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    if (lit) { body.addColorStop(0, '#e2552f'); body.addColorStop(0.5, '#ffcf7a'); body.addColorStop(1, '#e2552f'); }
    else { body.addColorStop(0, '#a8342a'); body.addColorStop(0.5, '#d9573f'); body.addColorStop(1, '#a8342a'); }
    pctx.fillStyle = body;
    pctx.beginPath(); pctx.ellipse(x, y - h * 0.55, w / 2, h * 0.43, 0, 0, Math.PI * 2); pctx.fill();
    pctx.strokeStyle = ink;
    pctx.lineWidth = Math.max(0.8, h * 0.04);
    pctx.stroke();
    // рёбра
    pctx.strokeStyle = lit ? 'rgba(150,50,20,.5)' : 'rgba(60,15,10,.45)';
    for (const k of [-0.5, 0, 0.5]) {
      pctx.beginPath(); pctx.ellipse(x, y - h * 0.55, Math.abs(k) * w * 0.5 + 0.01, h * 0.43, 0, -Math.PI / 2, Math.PI / 2, k < 0); pctx.stroke();
    }
    // крышка, ручка, кисточка
    pctx.fillStyle = ink;
    pctx.fillRect(x - w * 0.28, y - h * 1.02, w * 0.56, h * 0.1);
    pctx.strokeStyle = ink;
    pctx.beginPath(); pctx.arc(x, y - h * 1.02, w * 0.2, Math.PI, 0); pctx.stroke();
    pctx.restore();
    decorPos.lantern = { x, y: y - h * 0.6, r: h };
  }

  // большая кувшинка цветёт: розово-белый цветок у переднего левого края
  function drawBloom(now, bob) {
    const R = S * 0.1;
    const x = pad.x - pad.rx * 0.6, y = pad.y + pad.ry * 0.58 + bob;
    drawLilyFlower(x, y, R, 1 + Math.sin(now / 3000) * 0.02);
    decorPos.bloom = { x, y: y - R * 0.4, r: R * 1.2 };
  }

  // цветок кувшинки с тенью; низ-центр в (x, y), R — радиус лепестков, breathe — лёгкое «дыхание»
  function drawLilyFlower(x, y, R, breathe = 1) {
    pctx.save();
    pctx.translate(x, y);
    pctx.fillStyle = 'rgba(0,0,0,.12)';
    pctx.beginPath(); pctx.ellipse(R * 0.1, R * 0.2, R * 1.05, R * 0.38, 0, 0, Math.PI * 2); pctx.fill();
    const petal = (a, len, wid, fill, stroke) => {
      pctx.save();
      pctx.rotate(a);
      pctx.beginPath();
      pctx.moveTo(0, 0);
      pctx.quadraticCurveTo(wid, -len * 0.5, 0, -len);
      pctx.quadraticCurveTo(-wid, -len * 0.5, 0, 0);
      pctx.fillStyle = fill; pctx.fill();
      pctx.strokeStyle = stroke; pctx.lineWidth = Math.max(0.8, R * 0.04); pctx.stroke();
      pctx.restore();
    };
    // нижний ярус лежит (сплющен перспективой), верхний — торчит вверх веером
    pctx.save();
    pctx.scale(1, 0.42);
    for (let i = 0; i < 9; i++) petal((i / 9) * Math.PI * 2 + 0.2, R * breathe, R * 0.36, '#f8eef2', '#d89cb3');
    pctx.restore();
    for (let i = 0; i < 7; i++) {
      const a = -1.05 + (i / 6) * 2.1;
      petal(a, R * 0.85 * breathe * (1 - Math.abs(a) * 0.12), R * 0.3, i % 2 ? '#f6c9da' : '#fbe3ec', '#d48aa8');
    }
    for (let i = 0; i < 5; i++) petal(-0.6 + (i / 4) * 1.2, R * 0.55, R * 0.22, '#f2a9c4', '#c9759a');
    pctx.fillStyle = '#f2c94c';
    pctx.beginPath(); pctx.ellipse(0, -R * 0.08, R * 0.2, R * 0.1, 0, 0, Math.PI * 2); pctx.fill();
    pctx.restore();
  }

  // улитка медленно ползёт по маленькой кувшинке туда и обратно
  function drawSnail(now) {
    const s = smallPads[0];
    const m = Math.min(W, H);
    const rx = s.r * m;
    const cx = s.x * W, cy = s.y * H + Math.sin(now / 2600 + s.a) * 2;
    const ph = now / 30000;
    const x = cx + Math.sin(ph) * rx * 0.5;
    const dir = Math.cos(ph) >= 0 ? 1 : -1;
    const k = m * 0.0105;
    const stretch = 1 + Math.max(0, Math.sin(now / 900)) * 0.08; // «шажки» тела
    pctx.save();
    pctx.translate(x, cy - rx * 0.06);
    pctx.scale(dir, 1);
    const ink = dark.matches ? '#1a1612' : '#3a2c1c';
    pctx.lineWidth = Math.max(0.8, k * 0.18);
    pctx.strokeStyle = ink;
    // тело
    pctx.fillStyle = dark.matches ? '#9c9078' : '#d8c9a3';
    pctx.beginPath();
    pctx.moveTo(-k * 2.2, 0);
    pctx.quadraticCurveTo(-k * 2.4, -k * 0.6, -k * 1.2, -k * 0.7);
    pctx.lineTo(k * 1.6 * stretch, -k * 0.8);
    pctx.quadraticCurveTo(k * 2.5 * stretch, -k * 0.9, k * 2.4 * stretch, -k * 0.1);
    pctx.lineTo(-k * 2.2, 0);
    pctx.closePath(); pctx.fill(); pctx.stroke();
    // рожки
    const hx = k * 2 * stretch;
    for (const [dx, dy] of [[0.5, -2], [1.1, -1.8]]) {
      pctx.beginPath(); pctx.moveTo(hx, -k * 0.8); pctx.lineTo(hx + k * dx, -k * 0.8 + k * dy); pctx.stroke();
      pctx.fillStyle = ink;
      pctx.beginPath(); pctx.arc(hx + k * dx, -k * 0.8 + k * dy, k * 0.22, 0, Math.PI * 2); pctx.fill();
    }
    // раковина-спираль
    const g = pctx.createRadialGradient(-k * 0.3, -k * 2, k * 0.2, 0, -k * 1.6, k * 1.6);
    g.addColorStop(0, '#e0a96a'); g.addColorStop(1, '#9a5d2e');
    pctx.fillStyle = g;
    pctx.beginPath(); pctx.arc(0, -k * 1.6, k * 1.45, 0, Math.PI * 2); pctx.fill(); pctx.stroke();
    pctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = i * 0.32, rr = k * 1.2 * (1 - i / 44);
      const px = Math.cos(a) * rr, py = -k * 1.6 + Math.sin(a) * rr;
      if (i) pctx.lineTo(px, py); else pctx.moveTo(px, py);
    }
    pctx.stroke();
    pctx.restore();
    decorPos.snail = { x, y: cy - k * 1.5, r: k * 3 };
  }

  // рыбка: тень под водой проплывает раз в полминуты-минуту, плавник режет воду
  let fish = null;
  let nextFish = performance.now() + (debugDecor ? 300 : rand(8000, 25000));

  function drawFish(now) {
    if (!decor.has('fish') || reduced) { fish = null; return; }
    if (!fish && now > nextFish) {
      const ltr = Math.random() < 0.5;
      fish = { born: now, dur: rand(4500, 7000), ltr, y: rand(H * 0.3, H * 0.85), a: rand(10, 30), ph: rand(0, 6), lastRip: 0 };
    }
    if (!fish) return;
    const p = (now - fish.born) / fish.dur;
    if (p >= 1) { fish = null; nextFish = now + rand(25000, 60000); return; }
    const m = Math.min(W, H);
    const L = m * 0.09;
    const x = fish.ltr ? W * 0.08 + W * 0.84 * p : W * 0.92 - W * 0.84 * p;
    const y = fish.y + Math.sin(p * Math.PI * 2 + fish.ph) * fish.a;
    const vis = Math.sin(p * Math.PI);
    const wig = Math.sin(now / 140) * 0.25;
    pctx.save();
    pctx.translate(x, y);
    pctx.scale(fish.ltr ? 1 : -1, 1);
    pctx.globalAlpha = vis * (dark.matches ? 0.5 : 0.32);
    pctx.fillStyle = dark.matches ? '#000' : '#1e3a3a';
    pctx.beginPath(); pctx.ellipse(0, 0, L / 2, L * 0.17, 0, 0, Math.PI * 2); pctx.fill();
    pctx.beginPath();
    pctx.moveTo(-L * 0.42, 0);
    pctx.lineTo(-L * 0.72, -L * 0.17 + wig * L * 0.2);
    pctx.lineTo(-L * 0.68, L * 0.17 + wig * L * 0.2);
    pctx.closePath(); pctx.fill();
    // плавник над водой
    pctx.globalAlpha = vis * 0.85;
    pctx.fillStyle = dark.matches ? '#4d6f73' : '#3f6a6a';
    pctx.beginPath();
    pctx.moveTo(-L * 0.02, -L * 0.1);
    pctx.quadraticCurveTo(L * 0.02, -L * 0.3, -L * 0.14, -L * 0.34);
    pctx.lineTo(-L * 0.16, -L * 0.1);
    pctx.closePath(); pctx.fill();
    pctx.restore();
    if (now - fish.lastRip > 650 && vis > 0.3) {
      fish.lastRip = now;
      ripples.push({ x, y: y - L * 0.1, at: now, r: rand(18, 30) });
    }
    decorPos.fish = { x, y, r: L * 0.6 };
  }

  // стрекоза сидит на стебле камыша (крылья плоско в стороны, иногда вздрагивают)
  function drawPerchedDragonfly(now) {
    if (!perchPos) return;
    const { x, y } = perchPos;
    const k = Math.min(W, H) / 700;
    const shiver = Math.sin(now / 40) * (Math.sin(now / 2700) > 0.93 ? 1 : 0);
    pctx.save();
    pctx.translate(x, y);
    pctx.scale(k, k);
    pctx.rotate(-0.12);
    pctx.fillStyle = dark.matches ? 'rgba(200,230,255,.3)' : 'rgba(255,255,255,.75)';
    pctx.strokeStyle = dark.matches ? 'rgba(200,230,255,.6)' : 'rgba(40,70,90,.45)';
    pctx.lineWidth = 0.9;
    for (const [wx, sp] of [[-3, -0.25], [3, 0.25]]) {
      for (const side of [-1, 1]) {
        pctx.beginPath();
        pctx.ellipse(wx + side * 11, -2 + shiver * side, 11, 3, sp * side, 0, Math.PI * 2);
        pctx.fill(); pctx.stroke();
      }
    }
    pctx.strokeStyle = dark.matches ? '#6fc7c0' : '#2f7f88';
    pctx.lineCap = 'round';
    pctx.lineWidth = 2.8;
    pctx.beginPath(); pctx.moveTo(0, 0); pctx.lineTo(0, 22); pctx.stroke();
    pctx.fillStyle = pctx.strokeStyle;
    pctx.beginPath(); pctx.ellipse(0, -2, 2.8, 4.2, 0, 0, Math.PI * 2); pctx.fill();
    pctx.fillStyle = dark.matches ? '#d8dccb' : '#1d2616';
    pctx.beginPath(); pctx.arc(-1.6, -6.8, 2.1, 0, Math.PI * 2); pctx.arc(1.6, -6.8, 2.1, 0, Math.PI * 2); pctx.fill();
    pctx.restore();
    decorPos.dragonfly_house = { x, y: y + 4 * k, r: 26 * k };
  }

  // искорки над новым декором (поверх всего, на fx)
  function drawSparkles(now) {
    for (let i = sparkles.length - 1; i >= 0; i--) {
      const sp = sparkles[i];
      const pos = decorPos[sp.key];
      if (!pos || !decor.has(sp.key)) continue;
      sp.at ??= now;
      const p = (now - sp.at) / SPARKLE_MS;
      if (p >= 1) { sparkles.splice(i, 1); continue; }
      const fade = p < 0.15 ? p / 0.15 : 1 - smooth((p - 0.15) / 0.85);
      xctx.save();
      const g = xctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, pos.r * 1.6);
      g.addColorStop(0, `rgba(255,244,190,${0.45 * fade})`);
      g.addColorStop(1, 'rgba(255,244,190,0)');
      xctx.fillStyle = g;
      xctx.fillRect(pos.x - pos.r * 1.6, pos.y - pos.r * 1.6, pos.r * 3.2, pos.r * 3.2);
      for (let k = 0; k < 6; k++) {
        const a = k * 1.047 + sp.key.length + p * 1.2;
        const d = pos.r * (0.5 + 0.55 * ((k * 0.37) % 1)) * (0.8 + p * 0.5);
        const tw = Math.max(0, Math.sin(p * Math.PI * 3 + k * 1.7));
        const r = (3 + 3.5 * tw) * fade;
        if (r < 0.3) continue;
        const sx = pos.x + Math.cos(a) * d, sy = pos.y + Math.sin(a) * d * 0.7;
        xctx.fillStyle = '#fff6c8';
        xctx.strokeStyle = 'rgba(200,150,40,.6)';
        xctx.lineWidth = 0.8;
        xctx.beginPath();
        for (let j = 0; j < 8; j++) {
          const aa = (j * Math.PI) / 4, rr = j % 2 ? r * 0.3 : r;
          xctx.lineTo(sx + Math.cos(aa) * rr, sy + Math.sin(aa) * rr);
        }
        xctx.closePath(); xctx.fill(); xctx.stroke();
      }
      xctx.restore();
    }
  }

  // ---------- праздники на сцене ----------

  // проп из frog.js (сетка 100×100, опора — низ квадрата) в свой offscreen; низ-центр в (x, y)
  function prop(key, size, x, y, draw, still = false) {
    const r = spriteFor(key, size);
    if (!still || r.drawnAt !== r.cv.width) {
      r.ctx.setTransform(1, 0, 0, 1, 0, 0);
      r.ctx.clearRect(0, 0, r.cv.width, r.cv.height);
      draw(r.ctx, r.cv.width);
      r.drawnAt = r.cv.width;
    }
    blit(r, x, y, size);
  }

  // место рядом с лягушкой на кувшинке: справа спереди, а с парой — между ними
  const padSpot = (bob) => ({ x: pad.x + pad.rx * (hasPartner ? 0.04 : 0.56), y: pad.y + pad.ry * 0.62 + bob });

  function birthdayCandles() {
    if (season.candles) return season.candles;
    const born = state?.born;
    if (!Number.isFinite(born)) return 1;
    const b = new Date(born), d = new Date();
    const months = (d.getFullYear() - b.getFullYear()) * 12 + d.getMonth() - b.getMonth();
    return months >= 12 ? Math.floor(months / 12) : Math.max(1, months);
  }

  // на кувшинке, перед лягушкой: торт или тыква
  function drawPadHoliday(now, bob) {
    const h = season.holiday;
    if (stage === 'tadpole' && h !== 'birthday') return;
    const sp = padSpot(bob);
    if (h === 'birthday' && Frog.drawCake) {
      const n = birthdayCandles();
      prop('h:cake', Math.round(S * 0.34), sp.x, sp.y, (c, px) => Frog.drawCake(c, px, now, n));
    } else if (h === 'halloween' && Frog.drawPumpkin) {
      prop('h:pump-pad', Math.round(S * 0.24), sp.x, sp.y, (c, px) => Frog.drawPumpkin(c, px, now));
    }
  }

  // по берегам: тыквы-фонари (Хеллоуин) и цветы (весна)
  const SPRING_FLOWERS = [
    [0.06, 0.995, 0.17, 'tulip'], [0.115, 0.99, 0.12, 'daisy'], [0.035, 0.6, 0.11, 'daisy'],
    [0.885, 0.995, 0.16, 'lily'], [0.93, 0.965, 0.11, 'tulip'], [0.965, 0.52, 0.1, 'daisy'],
    [0.5 - 0.27, 0.995, 0.1, 'daisy'], [0.5 + 0.27, 0.995, 0.1, 'tulip'],
  ];

  function drawBankHoliday(now) {
    const h = season.holiday;
    const m = Math.min(W, H);
    if (h === 'halloween' && Frog.drawPumpkin) {
      prop('h:pump-bank', Math.round(m * 0.13), W * 0.055, H * 0.995, (c, px) => Frog.drawPumpkin(c, px, now));
      prop('h:pump-bank2', Math.round(m * 0.085), W * 0.885, H * 0.99, (c, px) => Frog.drawPumpkin(c, px, now + 900));
      const s = smallPads[3];
      prop('h:pump-small', Math.round(m * 0.06), s.x * W, s.y * H + Math.sin(now / 2600 + s.a) * 2, (c, px) => Frog.drawPumpkin(c, px, now + 400));
    } else if (h === 'spring' && Frog.drawFlower) {
      SPRING_FLOWERS.forEach(([fx, fy, fs, kind], i) => {
        const size = Math.round(m * fs);
        const sway = Math.sin(now / 1800 + i * 1.7) * 0.05;
        const x = W * fx, y = H * fy;
        const r = spriteFor(`h:flower${i}`, size);
        if (r.drawnAt !== r.cv.width) {
          r.ctx.setTransform(1, 0, 0, 1, 0, 0);
          r.ctx.clearRect(0, 0, r.cv.width, r.cv.height);
          Frog.drawFlower(r.ctx, r.cv.width, kind);
          r.drawnAt = r.cv.width;
        }
        // качается от ветра вокруг основания стебля
        pctx.save();
        pctx.translate(x, y);
        pctx.rotate(sway);
        pctx.drawImage(r.cv, -size / 2, -size, size, size);
        pctx.restore();
      });
    }
  }

  // весна: лепестки на воде
  let petals = [];
  const PETAL_COLORS = ['#f7c6d9', '#fbe1ea', '#ffffff', '#f2a9c4'];

  function initPetals() {
    petals = [];
    if (!W || reduced || season.holiday !== 'spring') return;
    const n = Math.round(clamp((W * H) / 45000, 14, 34));
    for (let i = 0; i < n; i++) {
      petals.push({
        x: rand(0, W), y: rand(H * 0.15, H * 0.98), vx: rand(3, 9) * (Math.random() < 0.5 ? -1 : 1), vy: rand(-1, 1),
        rot: rand(0, Math.PI * 2), vr: rand(-0.15, 0.15), s: rand(6, 10) * (0.8 + Math.min(W, H) / 2000),
        col: PETAL_COLORS[i % PETAL_COLORS.length], ph: rand(0, Math.PI * 2),
      });
    }
  }

  function drawPetals(now, dt) {
    const sec = dt / 1000;
    for (const p of petals) {
      p.x += p.vx * sec; p.y += p.vy * sec; p.rot += p.vr * sec;
      if (p.x < -20) p.x = W + 20; else if (p.x > W + 20) p.x = -20;
      if (p.y < H * 0.12) p.vy = Math.abs(p.vy); else if (p.y > H) p.vy = -Math.abs(p.vy);
      pctx.save();
      pctx.translate(p.x, p.y + Math.sin(now / 1500 + p.ph) * 1.2);
      pctx.scale(1, 0.7);
      pctx.rotate(p.rot);
      pctx.fillStyle = 'rgba(0,0,0,.1)';
      pctx.beginPath(); pctx.ellipse(1.5, 2, p.s, p.s * 0.6, 0, 0, Math.PI * 2); pctx.fill();
      pctx.fillStyle = p.col;
      pctx.beginPath();
      pctx.moveTo(-p.s, 0);
      pctx.quadraticCurveTo(0, -p.s * 0.9, p.s, -p.s * 0.15);
      pctx.lineTo(p.s * 0.75, 0.1);
      pctx.lineTo(p.s, p.s * 0.15);
      pctx.quadraticCurveTo(0, p.s * 0.9, -p.s, 0);
      pctx.fill();
      pctx.strokeStyle = 'rgba(190,100,140,.35)';
      pctx.lineWidth = 0.7;
      pctx.stroke();
      pctx.restore();
    }
  }

  // Хеллоуин: летучая мышь иногда пролетает в верхней части
  let bat = null;
  let nextBat = performance.now() + (debugHoliday ? 600 : rand(5000, 15000));

  function drawBat(now) {
    if (season.holiday !== 'halloween') { bat = null; return; }
    if (!bat && now > nextBat) {
      bat = { born: now, dur: rand(5500, 8000), ltr: Math.random() < 0.5, y: rand(H * 0.08, H * 0.32), a: rand(20, 45), ph: rand(0, 6) };
    }
    if (!bat) return;
    const p = (now - bat.born) / bat.dur;
    if (p >= 1) { bat = null; nextBat = now + rand(20000, 45000); return; }
    const x = bat.ltr ? -50 + (W + 100) * p : W + 50 - (W + 100) * p;
    const y = bat.y + Math.sin(p * Math.PI * 4 + bat.ph) * bat.a;
    const s = 11 * (0.8 + Math.min(W, H) / 1500);
    const flap = Math.sin(now / 65);
    const wy = flap * s * 0.7;
    xctx.save();
    xctx.translate(x, y);
    xctx.scale(bat.ltr ? 1 : -1, 1);
    xctx.fillStyle = dark.matches ? '#0d0a12' : '#2b2433';
    xctx.strokeStyle = dark.matches ? 'rgba(255,200,130,.45)' : 'rgba(0,0,0,.2)';
    xctx.lineWidth = 1;
    for (const side of [-1, 1]) {
      xctx.beginPath();
      xctx.moveTo(0, -s * 0.15);
      xctx.quadraticCurveTo(side * s * 0.7, -s * 0.7 - wy, side * s * 1.7, -s * 0.25 - wy);
      xctx.quadraticCurveTo(side * s * 1.35, -wy * 0.5, side * s * 1.12, s * 0.12 - wy * 0.35);
      xctx.quadraticCurveTo(side * s * 0.92, -wy * 0.3, side * s * 0.7, s * 0.22 - wy * 0.2);
      xctx.quadraticCurveTo(side * s * 0.45, s * 0.05, side * s * 0.18, s * 0.32);
      xctx.closePath();
      xctx.fill(); xctx.stroke();
    }
    xctx.beginPath(); xctx.ellipse(0, s * 0.08, s * 0.28, s * 0.42, 0, 0, Math.PI * 2); xctx.fill();
    xctx.beginPath(); xctx.arc(s * 0.05, -s * 0.38, s * 0.24, 0, Math.PI * 2); xctx.fill();
    xctx.beginPath();
    xctx.moveTo(-s * 0.12, -s * 0.52); xctx.lineTo(-s * 0.2, -s * 0.85); xctx.lineTo(0, -s * 0.58);
    xctx.lineTo(s * 0.18, -s * 0.85); xctx.lineTo(s * 0.24, -s * 0.5); xctx.closePath(); xctx.fill();
    xctx.fillStyle = '#ffd36b';
    xctx.beginPath(); xctx.arc(s * 0.0, -s * 0.4, s * 0.05, 0, Math.PI * 2); xctx.arc(s * 0.16, -s * 0.4, s * 0.05, 0, Math.PI * 2); xctx.fill();
    xctx.restore();
  }

  // день рождения: конфетти при первом открытии в этот день
  const CONFETTI_KEY = 'froggotchi.confettiDay';
  const CONFETTI_COLORS = ['#ff6b6b', '#ffd166', '#7bd88f', '#5ec8ff', '#d79bff', '#ff9ecf'];
  let confetti = [];
  let confettiPending = false;

  function maybeConfetti() {
    const d = new Date();
    const day = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    if (!debugHoliday) {
      try {
        if (localStorage.getItem(CONFETTI_KEY) === day) return;
        localStorage.setItem(CONFETTI_KEY, day);
      } catch { return; }
    }
    confettiPending = true;
  }

  function drawConfetti(now, dt) {
    if (confettiPending && W) {
      confettiPending = false;
      const n = Math.round(clamp(W / 8, 90, 220));
      for (let i = 0; i < n; i++) {
        confetti.push({
          x: rand(0, W), y: rand(-H * 0.6, -10), vx: rand(-25, 25), vy: rand(90, 170),
          rot: rand(0, 6.28), vr: rand(-6, 6), flip: rand(0, 6.28), vf: rand(5, 11),
          w: rand(5, 9), h: rand(3, 5), col: CONFETTI_COLORS[i % CONFETTI_COLORS.length], ph: rand(0, 6.28),
        });
      }
    }
    if (!confetti.length) return;
    const sec = dt / 1000;
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i];
      c.x += (c.vx + Math.sin(now / 400 + c.ph) * 30) * sec;
      c.y += c.vy * sec;
      c.rot += c.vr * sec; c.flip += c.vf * sec;
      if (c.y > H + 20) { confetti.splice(i, 1); continue; }
      xctx.save();
      xctx.translate(c.x, c.y);
      xctx.rotate(c.rot);
      xctx.scale(1, Math.cos(c.flip));
      xctx.fillStyle = c.col;
      xctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      xctx.restore();
    }
  }

  // ---------- имена: подпись при наведении ----------

  let nameTag = null; // { key, text, x, y, below, a }
  const mainName = () => (typeof state?.name === 'string' && state.name.trim()) || t('frog_default_name');

  function pickName() {
    if (!mouse || !state) return null;
    const { x, y } = mouse;
    const inBox = (b) => b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    for (const r of sprites.values()) {
      if (r.hit && Math.hypot(x - r.hit.x, y - r.hit.y) < r.hit.rad) {
        return { key: `f:${r.hit.id}`, text: nameOf(r.hit.member), x: r.hit.x, y: r.hit.below, below: true };
      }
      if (inBox(r.nameHit)) return { key: r.nameHit.key, text: nameOf(r.nameHit.member), x: r.nameHit.x + r.nameHit.w / 2, y: r.nameHit.y - 2 };
    }
    if (family?.partner && inPartner(x, y)) {
      return { key: 'partner', text: nameOf(family.partner), x: partnerBox.x + partnerBox.w / 2, y: partnerBox.y - partnerBox.h * 0.16 };
    }
    const body = stage === 'tadpole'
      ? { x: frogX + FS * 0.15, y: frogY + FS * 0.25, w: FS * 0.7, h: FS * 0.6 }
      : { x: frogX + FS * 0.18, y: frogY + FS * 0.3, w: FS * 0.64, h: FS * 0.66 };
    if (inBox(body)) return { key: 'main', text: mainName(), x: frogX + FS / 2, y: Math.max(26, frogY + FS * (stage === 'tadpole' ? 0.2 : 0)) };
    return null;
  }

  function drawNameTag() {
    const want = pickName();
    if (!want?.text) { nameTag = null; return; }
    // проявляется за ~8 кадров
    if (nameTag?.key !== want.key) nameTag = { ...want, a: 0 };
    else Object.assign(nameTag, want);
    const a = nameTag.a = Math.min(1, nameTag.a + 0.13);
    xctx.save();
    xctx.globalAlpha = a;
    xctx.font = '500 12px system-ui, sans-serif';
    const tw = xctx.measureText(nameTag.text).width;
    const w = tw + 18, h = 20;
    const x = clamp(nameTag.x - w / 2, 6, W - w - 6);
    const y = nameTag.below ? nameTag.y : nameTag.y - h;
    xctx.fillStyle = dark.matches ? 'rgba(16,28,30,.82)' : 'rgba(250,252,245,.9)';
    xctx.strokeStyle = dark.matches ? 'rgba(227,232,214,.18)' : 'rgba(29,38,22,.16)';
    xctx.lineWidth = 1;
    xctx.beginPath();
    xctx.roundRect ? xctx.roundRect(x, y, w, h, 10) : xctx.rect(x, y, w, h);
    xctx.fill(); xctx.stroke();
    xctx.fillStyle = dark.matches ? '#e3e8d6' : '#1d2616';
    xctx.textAlign = 'center';
    xctx.textBaseline = 'middle';
    xctx.fillText(nameTag.text, x + w / 2, y + h / 2 + 0.5);
    xctx.restore();
  }

  // ---------- фон пруда: кнопка-динамик ----------
  // Заглушено по умолчанию (chrome.storage.local 'ambientMuted' !== false), общее для всех вкладок.
  // Играет только видимая вкладка; запуск — по жесту (клик / M). Если контекст не запустился
  // (нет жеста) — кнопка показывает «заглушено», хранилище не трогаем.

  const ambient = (() => {
    const btn = $('ambient');
    let cfg = settings?.ambient ?? null;
    let stored = true;     // ambientMuted из хранилища
    let blocked = false;   // не запустилось без жеста
    let playing = null;    // kind, который сейчас играет (или запускается)
    let ticket = 0;
    const vol = () => clamp(Number.isFinite(cfg?.volume) ? cfg.volume : 0.4, 0, 1);
    const kind = () => (['rain', 'chorus', 'wind', 'auto'].includes(cfg?.kind) ? cfg.kind : 'off');

    function render() {
      const muted = stored || blocked;
      btn.hidden = kind() === 'off';
      btn.classList.toggle('muted', muted);
      btn.setAttribute('aria-pressed', String(!muted));
      const label = t(muted ? 'newtab_ambient_play' : 'newtab_ambient_mute');
      btn.title = label;
      btn.setAttribute('aria-label', label);
    }

    async function sync() {
      render();
      const k = kind();
      const active = k !== 'off' && !(stored || blocked) && document.visibilityState === 'visible';
      if (!active && !playing) return;
      const mod = await loadAmbient();
      if (!mod) return;
      const want = active ? (k === 'auto' ? mod.resolveAuto(state, Date.now()) : k) : null;
      if (want === playing) { if (want) mod.setAmbientVolume(vol()); return; }
      const my = ++ticket;
      playing = want;
      if (!want) { mod.stopAmbient(0.4); return; }
      const ok = await mod.startAmbient(want, vol()).catch(() => false);
      if (!ok && my === ticket) { blocked = true; playing = null; mod.stopAmbient(0); render(); }
    }

    function toggle() {
      const muted = stored || blocked;
      blocked = false;
      stored = !muted;
      chrome.storage.local.set({ ambientMuted: stored }).catch(() => {});
      sync();
    }

    btn.addEventListener('click', (e) => { e.stopPropagation(); toggle(); btn.blur(); });
    addEventListener('keydown', (e) => {
      if (e.code !== 'KeyM' && e.key?.toLowerCase() !== 'm') return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || btn.hidden) return;
      const el = e.target;
      if (el?.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return;
      e.preventDefault();
      toggle();
    });
    document.addEventListener('visibilitychange', sync);
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area === 'local' && 'ambientMuted' in ch) { stored = ch.ambientMuted.newValue !== false; if (stored) blocked = false; sync(); }
      if (area === 'sync' && ch.settings) { cfg = ch.settings.newValue?.ambient ?? null; sync(); }
    });
    chrome.storage.local.get('ambientMuted').then((v) => { stored = v?.ambientMuted !== false; sync(); }, () => {});
    if (kind() !== 'off') loadAmbient(); // модуль заранее — чтобы клик сразу запускал звук
    render();
    return { sync };
  })();

  // ---------- список дел (todo-panel.js) и демо-дела ----------

  const DEMO_TYPES = new Set(['addTodo', 'toggleTodo', 'editTodo', 'removeTodo', 'focusTodo']);
  // ?todos=demo: свой список в памяти поверх настоящего состояния, в хранилище ничего не пишется
  const demo = todosDemo && (() => {
    const now = Date.now(), MIN = 60000, DAY = 24 * 60 * MIN;
    const ru = lang === 'ru';
    const item = (id, text, age, done = null) => ({ id, text, createdAt: now - age, doneAt: done, rewarded: !!done });
    return {
      todos: [
        item('demo-1', ru ? 'Ответить на письмо про отпуск' : 'Reply to the vacation email', 3 * 60 * MIN),
        item('demo-2', ru ? 'Полить кактус (он не жалуется, но всё же)' : 'Water the cactus (it never complains, still)', 40 * MIN),
        item('demo-3', ru ? 'Разобрать папку «Загрузки»' : 'Clean up the Downloads folder', 9 * DAY),
        item('demo-4', ru ? 'Купить корм для рыбок' : 'Buy fish food', 2 * DAY),
        item('demo-5', ru ? 'Сделать зарядку' : 'Do the morning stretch', 5 * 60 * MIN, now - 30 * MIN),
      ],
      bloomDay: null, focusUntil: null, focusTask: null,
    };
  })();
  let raw = null;               // последнее состояние от background (без демо)
  function view(s) {
    raw = s;
    if (!s) return s;
    if (!demo) return pondView(s);
    const v = { ...s, todos: demo.todos.map((x) => ({ ...x })), bloomDay: demo.bloomDay ?? s.bloomDay };
    if (demo.focusUntil > Date.now()) Object.assign(v, { focusUntil: demo.focusUntil, focusTask: demo.focusTask });
    return pondView(v);
  }
  function demoSend(m) {
    const now = Date.now();
    const list = demo.todos;
    const i = list.findIndex((x) => x.id === m.id);
    const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (m.type === 'addTodo' && clean(m.text)) list.push({ id: `demo-${now}`, text: clean(m.text), createdAt: now, doneAt: null, rewarded: false });
    else if (m.type === 'toggleTodo' && i >= 0) {
      const x = list[i];
      list[i] = x.doneAt ? { ...x, doneAt: null } : { ...x, doneAt: now, rewarded: x.rewarded || now - x.createdAt >= 10 * 60000 };
      if (!list.some((t) => !t.doneAt) && list.some((t) => t.doneAt && dayKey(t.doneAt) === dayKey(now))) demo.bloomDay = dayKey(now);
    } else if (m.type === 'editTodo' && i >= 0 && clean(m.text)) list[i] = { ...list[i], text: clean(m.text) };
    else if (m.type === 'removeTodo' && i >= 0) list.splice(i, 1);
    else if (m.type === 'focusTodo' && i >= 0) Object.assign(demo, { focusUntil: now + (State.FOCUS_LEN ?? 25 * 60000), focusTask: list[i].text });
    if (raw) show(raw);
    return Promise.resolve(state);
  }

  let panel = null;
  loadMod('todo-panel.js').then((mod) => {
    if (typeof mod?.mountTodoPanel !== 'function') return;
    try {
      panel = mod.mountTodoPanel($('todos'), {
        getState: () => state,
        send,
        t,
        onDone: (rect) => launchTaskFly(rect),
        reducedMotion: () => reduced,
      });
      if (state) panel?.update?.(state);
    } catch { panel = null; }
  });

  // ---------- сделанная задача → муха летит к лягушке, та ловит её языком ----------

  const taskFlies = [];         // { born, dur, x0, y0, side, ph, x, y, tongued }
  let frogBob = 0;

  // куда долетает язык frog.js: точка (90, 10) сетки 100×100; головастик, плывущий вправо, отражён
  function tongueTip() {
    const fx = stage === 'tadpole' && swim.dir > 0 ? 0.1 : 0.9;
    return { x: frogX + FS * fx, y: frogY + FS * 0.1 + (stage === 'tadpole' ? 0 : frogBob) };
  }

  function launchTaskFly(rect) {
    if (!W) return;
    const x0 = rect && Number.isFinite(rect.left) ? rect.left + Math.min(rect.width * 0.5, 160) : W * 0.1;
    const y0 = rect && Number.isFinite(rect.top) ? rect.top + rect.height / 2 : H * 0.1;
    const tip = tongueTip();
    const dist = Math.hypot(tip.x - x0, tip.y - y0);
    taskFlies.push({
      born: performance.now(), x0, y0, x: x0, y: y0, ph: rand(0, Math.PI * 2), tongued: false,
      side: Math.random() < 0.5 ? -1 : 1,
      dur: clamp(dist * 1.6, 900, 1700) * (reduced ? 1.5 : 1),
    });
    wake();
  }

  function moveTaskFlies(now) {
    for (let i = taskFlies.length - 1; i >= 0; i--) {
      const f = taskFlies[i];
      const tip = tongueTip();
      const p = clamp((now - f.born) / f.dur, 0, 1);
      // язык выстреливает так, чтобы пик пришёлся на прилёт мухи
      if (!f.tongued && now >= f.born + f.dur - TONGUE_MS / 2) { f.tongued = true; tongueAt = now; }
      if (p >= 1) {
        taskFlies.splice(i, 1);
        // награда за дело больше мухи — и «+» побольше
        pluses.push({ at: now, x: tip.x, y: tip.y }, { at: now + 160, x: tip.x + 14, y: tip.y - 6 });
        play('fly');
        continue;
      }
      // дуга с изгибом вверх-вбок; без «меньше движения» — ещё и петляет
      const e = smooth(p);
      const mx = (f.x0 + tip.x) / 2 + f.side * 60, my = Math.min(f.y0, tip.y) - 80;
      const u = 1 - e;
      const wob = reduced ? 0 : Math.sin(p * Math.PI * 5 + f.ph) * 14 * (1 - p);
      f.x = u * u * f.x0 + 2 * u * e * mx + e * e * tip.x + wob;
      f.y = u * u * f.y0 + 2 * u * e * my + e * e * tip.y + wob * 0.5;
      f.right = tip.x >= f.x;
    }
  }

  function drawTaskFlies(now) {
    for (const f of taskFlies) drawBug(f.x, f.y, f.right, now, 1.25);
  }

  // ---------- кувшинка дня: все дела сегодня закрыты (state.bloomDay) ----------

  const BLOOM_KEY = 'froggotchi.bloomDay';
  const dayBloom = { on: false, at: null, grow: false };

  function checkBloom() {
    const today = dayKey();
    const on = bloomDebug || state?.bloomDay === today;
    if (!on) { dayBloom.on = false; return; }
    if (dayBloom.on) return;
    dayBloom.on = true;
    // радость и рост — один раз в день на все вкладки; в отладке — каждый раз
    // демо-дела (?todos=demo) тоже радуются каждый раз и ничего не запоминают
    let fresh = bloomDebug || demo?.bloomDay === today;
    if (!fresh) {
      try { fresh = localStorage.getItem(BLOOM_KEY) !== today; if (fresh) localStorage.setItem(BLOOM_KEY, today); } catch {}
    }
    dayBloom.grow = fresh && !reduced;
    dayBloom.at = null;
    if (fresh) {
      const at = frameNow;
      reaction = { kind: 'happy', at };
      if (!state?.asleep) {
        play('pet');
        for (let i = 0; i < 3; i++) hearts.push({ at: at + 300 + i * 180, x: frogX + FS * rand(0.35, 0.65), y: frogY + FS * 0.3 });
      }
    }
  }

  // слева в пруду: своя большая кувшинка и цветок на ней; распускается за ~1,6 с
  function drawDayBloom(now, c) {
    if (!dayBloom.on) return;
    dayBloom.at ??= now;
    const g = dayBloom.grow ? clamp((now - dayBloom.at) / 1600, 0, 1) : 1;
    if (g >= 1) dayBloom.grow = false;
    const m = Math.min(W, H);
    const r = m * 0.105;
    const x = W * 0.15, y = H * 0.6 + Math.sin(now / 2300 + 0.8) * 2;
    const pg = smooth(clamp(g / 0.6, 0, 1));
    if (pg <= 0.01) return;
    lilyPad(pctx, x, y, r * pg, r * 0.38 * pg, 0.4 + now / 80000, c);
    const fg = smooth(clamp((g - 0.35) / 0.65, 0, 1));
    if (fg > 0.01) drawLilyFlower(x - r * 0.08, y + r * 0.06, r * 0.62 * fg, 1 + Math.sin(now / 3000) * 0.02);
  }

  // ---------- угловой ряд: «Мухобойка» и открытка ----------

  const gameBtn = $('fly-game');
  const cardBtn = $('postcard');
  let paused = false;           // идёт мини-игра: пруд под оверлеем не рисуем

  function fail(btn) {
    btn.classList.add('fail');
    setTimeout(() => btn.classList.remove('fail'), 1200);
  }

  gameBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    gameBtn.blur();
    if (paused || !state) return;
    gameBtn.disabled = true;
    const [mod] = await Promise.all([loadMod('game.js'), loadCss('game.css')]);
    if (typeof mod?.startFlyGame !== 'function') { gameBtn.disabled = false; fail(gameBtn); return; }
    if (gift && gift.step !== 'code') closeGift();
    paused = true;
    halt();
    let res = 0;
    try {
      res = await mod.startFlyGame($('game'), { state, drawFrog: Frog.drawFrog, faceFor: Frog.faceFor, croak, t, reducedMotion: reduced });
    } catch {}
    $('game').replaceChildren(); // на случай, если игра что-то оставила
    paused = false;
    gameBtn.disabled = false;
    last = performance.now();
    wake();
    // игра до v0.8 отдавала число, теперь — { score, gold }
    const score = Math.max(0, Math.floor(Number(typeof res === 'object' ? res?.score : res) || 0));
    const gold = Math.max(0, Math.floor(Number(typeof res === 'object' ? res?.gold : 0) || 0));
    // нулевой счёт без золота не отправляем: награда за первую игру дня не должна сгорать впустую
    // (с золотом и нулевым счётом фон только пополнит кошелёк)
    if (score > 0 || gold > 0) chrome.runtime.sendMessage({ type: 'gameScore', score, gold }).then(show, () => {});
  });

  // ----- v0.9 занятия с тобой: корзинка игрушек в углу -----
  const playBtn = $('play-open');
  const playTray = $('play-tray');
  const PLAYS = ['ball', 'seek', 'feed', 'rain'];
  function trayOpen(v) {
    playTray.hidden = !v;
    playBtn.setAttribute('aria-expanded', String(v));
    if (v) {
      // зимой «Дождик» идёт снегом
      const rb = playTray.querySelector('[data-play="rain"]');
      if (rb) { rb.querySelector('span').textContent = winter() ? '🌨' : '🌧'; rb.querySelector('b').textContent = t(winter() ? 'play_snow' : 'play_rain'); }
      const cur = idle?.current?.()?.name;
      for (const b of playTray.querySelectorAll('button')) b.classList.toggle('on', b.dataset.play === cur);
    }
  }
  playBtn.addEventListener('click', (e) => { e.stopPropagation(); playBtn.blur(); trayOpen(playTray.hidden); });
  playTray.addEventListener('click', (e) => {
    e.stopPropagation();
    const b = e.target.closest('button[data-play]');
    if (!b || !idle || !state) return;
    const name = b.dataset.play;
    trayOpen(false);
    if (!PLAYS.includes(name)) return;
    if (state.asleep) return; // спит — не до игр
    if (idle.current?.()?.name === name) idle.stop();
    else { idle.stop(); idle.play(name); }
    idle.userActivity(performance.now());
    wake();
  });
  addEventListener('click', () => { if (!playTray.hidden) trayOpen(false); });
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!playTray.hidden) trayOpen(false);
    else if (PLAYS.includes(idle?.current?.()?.name)) idle.stop();
  });

  // ФроггиМаркет (v0.8): окрасы за золотых мух. Модуль ленивый, как «Мухобойка».
  const marketBtn = $('market-open');
  marketBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    marketBtn.blur();
    if (paused || !state) return;
    marketBtn.disabled = true;
    const [mod] = await Promise.all([loadMod('market.js'), loadCss('market.css')]);
    if (typeof mod?.openMarket !== 'function') { marketBtn.disabled = false; fail(marketBtn); return; }
    if (gift && gift.step !== 'code') closeGift();
    try {
      await mod.openMarket($('market'), {
        state, drawFrog: Frog.drawFrog, t, lang, reducedMotion: reduced,
        send: async (msg) => { const s = await chrome.runtime.sendMessage(msg); show(s); return s; },
      });
    } catch {}
    $('market').replaceChildren();
    marketBtn.disabled = false;
    wake();
  });

  cardBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    cardBtn.blur();
    if (cardBtn.disabled || !state) return;
    cardBtn.disabled = true;
    cardBtn.classList.add('busy');
    try {
      const mod = await loadMod('postcard.js');
      if (typeof mod?.makePostcard !== 'function') throw new Error('no postcard');
      const blob = await mod.makePostcard(state, { lang, theme: dark.matches ? 'dark' : 'light', season, t });
      if (!(blob instanceof Blob)) throw new Error('no blob');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `froggotchi-postcard-${dayKey()}.png`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch { fail(cardBtn); }
    cardBtn.classList.remove('busy');
    cardBtn.disabled = false;
  });

  // ---------- почта пруда (v0.7): полочка, лягушка друга, весточки, карточка письма ----------
  // Всё читается из state через ?. — старое состояние без этих полей (или state.js в процессе
  // обновления) просто ничего не показывает. Записки и имена — только textContent.

  const SHELF_SHOW = 6;
  const LETTER_FRESH = 10 * 60 * 1000;
  const SOUV_EMOJI = { shell: '🐚', pebble: '🪨', feather: '🪶', acorn: '🌰', bottle: '🍾', clover: '🍀' };
  const SOUV_KINDS = Object.keys(SOUV_EMOJI);
  const fmtDate = (ms) => {
    try { return new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }).format(new Date(ms)); } catch { return ''; }
  };
  const str = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
  const isPal = (p) => (Frog.PALETTES ?? ['green', 'rose', 'sky', 'sand']).includes(p);

  // демо почты: времена от момента открытия, в хранилище ничего не пишется
  let newsDemoSeen = false;
  const shelfLocal = [];        // сувениры, «прилетевшие» на экране (демо-письмо)
  const pondDemo = (shelfDemo || buddyDemo || newsDemo || letterDemo) && (() => {
    const now = Date.now(), D = 24 * HOUR;
    const ru = lang === 'ru';
    const names = ru ? ['Катя', 'Макс', 'Лена', 'Ося', 'Аня', 'Тина'] : ['Kate', 'Max', 'Lena', 'Ozzy', 'Ann', 'Tina'];
    const notes = ru
      ? ['Сегодня видела цаплю. Вспомнила тебя!', '', 'Нашла у реки — пусть живёт у тебя.', 'Квак. Держись там, ладно?', '', 'На счастье. Не теряй!']
      : ['Saw a heron today. Thought of you!', '', 'Found it by the river, it wanted to move in.', 'Ribbit. Hang in there, okay?', '', 'For luck. Don’t lose it!'];
    const pals = ['rose', 'sky', 'sand', 'green', 'rose', 'sky'];
    const received = SOUV_KINDS.map((k, i) => ({
      lid: `demo-l${i}`, at: now - (6 - i) * 2 * D, sentAt: now - (6 - i) * 2 * D - HOUR,
      from: names[i], palette: pals[i], note: notes[i], souvenir: k, focusN: 0,
    }));
    return {
      received,
      shelf: received.map((r) => ({ kind: r.souvenir, from: r.from, at: r.at, lid: r.lid })),
      buddy: { name: ru ? 'Тина' : 'Tina', palette: 'sky', n: 4, until: now + 2 * HOUR },
      news: [
        { id: 'demo-n1', at: now - 2 * HOUR, kind: 'lineage', who: 'demo-w1', name: ru ? 'Мох' : 'Moss', palette: 'green', status: 'parent', friend: ru ? 'Катя' : 'Kate', kids: 3, eggs: true },
        { id: 'demo-n2', at: now - 26 * HOUR, kind: 'wander', who: 'demo-w2', name: ru ? 'Капелька' : 'Droplet', palette: 'sky', tpl: 3 },
        { id: 'demo-n3', at: now - 50 * HOUR, kind: 'lineage', who: 'demo-w3', name: ru ? 'Ряска' : 'Duckweed', palette: 'rose', status: 'guest', friend: '', kids: 0, eggs: false },
        { id: 'demo-n4', at: now - 80 * HOUR, kind: 'wander', who: 'demo-w4', name: ru ? 'Кувшинка' : 'Lily', palette: 'sand', tpl: 7 },
      ],
      letter: {
        lid: 'demo-letter', from: ru ? 'Тина' : 'Tina', palette: 'sky', souvenir: 'shell', focusN: 4, sentAt: now - 20 * 60000,
        note: ru ? 'В пруду сегодня тихо-тихо. Держи ракушку — она шуршит морем.' : 'So quiet in the pond today. Here’s a shell — it hums like the sea.',
      },
    };
  })();

  // демо почты поверх состояния (зовётся из view)
  function pondView(v) {
    if (!pondDemo) return v;
    v = { ...v };
    if (shelfDemo) {
      v.shelf = pondDemo.shelf;
      v.mail = { ...(v.mail ?? {}), received: [...(Array.isArray(v.mail?.received) ? v.mail.received : []), ...pondDemo.received] };
    }
    if (buddyDemo) v.buddy = pondDemo.buddy;
    if (newsDemo) { v.news = pondDemo.news; v.newsSeenAt = newsDemoSeen ? Date.now() : 0; }
    return v;
  }

  // souvenirs.js грузится лениво: без него — эмодзи
  let souv = null;
  loadMod('souvenirs.js').then((mod) => {
    if (typeof mod?.drawSouvenir !== 'function') return;
    souv = mod;
    try { renderShelf(true); } catch {}
  });
  const souvName = (kind) => (SOUV_EMOJI[kind] ? t(`souvenir_${kind}`) : '');

  function souvIcon(kind, css) {
    if (souv) {
      try {
        const dpr = window.devicePixelRatio || 1;
        const cv = document.createElement('canvas');
        cv.width = cv.height = Math.round(css * dpr);
        cv.style.width = cv.style.height = `${css}px`;
        souv.drawSouvenir(cv.getContext('2d'), kind, cv.width / 2, cv.height / 2, cv.width, { dark: dark.matches });
        return cv;
      } catch {}
    }
    const el = document.createElement('span');
    el.className = 'souv-emoji';
    el.style.fontSize = `${Math.round(css * 0.72)}px`;
    el.textContent = SOUV_EMOJI[kind] ?? '🎁';
    return el;
  }

  // письмо по lid (для записки в подсказке и карточки)
  function receivedBy(lid) {
    const list = state?.mail?.received;
    return Array.isArray(list) && lid ? list.find((r) => r?.lid === lid) ?? null : null;
  }

  // ----- полочка: коряга справа сверху, последние 6 -----

  const shelfEl = $('shelf');
  const tipEl = $('shelf-tip');
  let shelfKey = '';
  let shelfHold = null;          // lid сувенира, который ещё летит с карточки письма
  let shelfShown = [];

  function shelfItems() {
    const list = [...(Array.isArray(state?.shelf) ? state.shelf : []), ...shelfLocal]
      .filter((it) => it && SOUV_EMOJI[it.kind] && (shelfHold == null || it.lid !== shelfHold));
    return list.slice(-SHELF_SHOW);
  }

  function tipLines(it) {
    const from = str(it.from, 40).trim();
    const date = fmtDate(Number(it.at) || Date.now());
    // находки из дел (lid er-…) — «нашла сама»
    const found = !from && /^er-/.test(String(it.lid ?? ''));
    const lines = [souvName(it.kind), from ? t('newtab_shelf_from', [from, date]) : t(found ? 'newtab_shelf_found' : 'newtab_shelf_anon', [date])];
    const note = str(receivedBy(it.lid)?.note, 120).trim();
    return { lines, note };
  }

  function renderShelf(force = false) {
    const items = shelfItems();
    const key = items.map((it) => `${it.kind}:${it.at}:${it.lid}`).join('|') + (dark.matches ? ':d' : ':l') + (souv ? ':m' : '');
    if (!force && key === shelfKey) return;
    shelfKey = key;
    shelfShown = items;
    hideTip();
    shelfEl.hidden = !items.length;
    shelfEl.replaceChildren(...items.map((it, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'souv';
      b.dataset.i = String(i);
      b.dataset.lid = str(it.lid, 40);
      const { lines, note } = tipLines(it);
      b.setAttribute('aria-label', [...lines, note].filter(Boolean).join('. '));
      b.append(souvIcon(it.kind, 34));
      return b;
    }));
  }

  function showTip(btn) {
    const it = shelfShown[Number(btn.dataset.i)];
    if (!it) return;
    const { lines, note } = tipLines(it);
    const nodes = lines.map((txt, i) => { const p = document.createElement('p'); p.className = i ? 'tip-from' : 'tip-name'; p.textContent = txt; return p; });
    if (note) { const p = document.createElement('p'); p.className = 'tip-note'; p.textContent = `“${note}”`; nodes.push(p); }
    tipEl.replaceChildren(...nodes);
    tipEl.hidden = false;
    const r = btn.getBoundingClientRect();
    const w = tipEl.offsetWidth || 220;
    tipEl.style.left = `${Math.round(clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8))}px`;
    tipEl.style.top = `${Math.round(r.bottom + 14)}px`;
  }
  function hideTip() { tipEl.hidden = true; }
  shelfEl.addEventListener('mouseover', (e) => { const b = e.target.closest?.('.souv'); if (b) showTip(b); });
  shelfEl.addEventListener('mouseleave', hideTip);
  shelfEl.addEventListener('focusin', (e) => { const b = e.target.closest?.('.souv'); if (b) showTip(b); });
  shelfEl.addEventListener('focusout', hideTip);
  // клик — только подпрыгнуть; никаких действий с состоянием
  shelfEl.addEventListener('click', (e) => {
    const b = e.target.closest?.('.souv');
    if (!b || reduced) return;
    b.classList.remove('land');
    void b.offsetWidth;
    b.classList.add('land');
  });

  // ----- лягушка друга: дремлет на свободной соседней кувшинке -----

  let buddyBox = null;           // где нарисована (для z-z), css px
  function buddyNow() {
    const b = state?.buddy;
    if (!b || typeof b !== 'object' || !(Number(b.until) > Date.now())) return null;
    return b;
  }
  // соседняя свободная кувшинка (как у безделья); нет — маленькая у правого края
  function buddySpot() {
    if (!buddyNow()) return null;
    const best = nearestFreePad();
    if (best) return { sp: best.sp, x: best.sp.x * W, y: best.sp.y * H, a: best.sp.a };
    return { sp: null, x: W * 0.93, y: H * 0.47, a: 3.1 };
  }

  function drawBuddy(now, spot, c) {
    const b = buddyNow();
    const m = Math.min(W, H);
    const pr = m * 0.052;
    const bob = Math.sin(now / 2600 + spot.a) * 2;
    const x = spot.x, y = spot.y + bob;
    lilyPad(pctx, x, y, pr, pr * 0.38, spot.a + now / 60000, c);
    const size = Math.round(m * 0.115);
    const r = spriteFor('buddy', size);
    const f = kidFace(isPal(b.palette) ? b.palette : 'green', 'adult', r, now, 1500);
    Object.assign(f, { lid: 1, mouth: 0.3, brow: 0, look: 0, scarf: deco.scarf });
    if (reduced) f.breath = 0;
    Frog.drawFrog(r.ctx, r.cv.width, f);
    blit(r, x, y + pr * 0.06, size);
    buddyBox = { x: x - size * 0.4, y: y - size * 0.85, w: size * 0.8, h: size * 0.85 };
    // табличка под кувшинкой: «Имя · фокусов: N»
    const name = str(b.name, 24).trim() || t('newtab_buddy_anon');
    const n = clamp(Math.floor(Number(b.n) || 0), 0, 99);
    const text = n > 0 ? t('newtab_buddy_sign', [name, String(n)]) : name;
    pctx.save();
    pctx.font = '600 11px system-ui, sans-serif';
    const w = pctx.measureText(text).width + 16, h = 19;
    const bx = clamp(x - w / 2, 6, W - w - 6), by = y + pr * 0.38 + 7;
    // колышек
    pctx.strokeStyle = '#1d2616';
    pctx.lineWidth = 2;
    pctx.beginPath(); pctx.moveTo(x, y + pr * 0.2); pctx.lineTo(x, by + 2); pctx.stroke();
    pctx.beginPath();
    pctx.roundRect ? pctx.roundRect(bx, by, w, h, 5) : pctx.rect(bx, by, w, h);
    pctx.fillStyle = dark.matches ? '#cdb184' : '#e6cc9c';
    pctx.fill();
    pctx.lineWidth = 1.8;
    pctx.stroke();
    pctx.fillStyle = '#1d2616';
    pctx.textAlign = 'center';
    pctx.textBaseline = 'middle';
    pctx.fillText(text, bx + w / 2, by + h / 2 + 0.5);
    pctx.restore();
  }

  // спит — маленькие z над головой
  function drawBuddyZ(now) {
    const bb = buddyBox;
    xctx.save();
    xctx.fillStyle = getComputedStyle(document.body).color;
    const k = bb.w / 80;
    for (let i = 0; i < 3; i++) {
      const p = ((now / 2100) + i / 3) % 1;
      xctx.globalAlpha = (1 - p) * 0.7;
      xctx.font = `bold ${(7 + p * 6) * k}px system-ui`;
      xctx.fillText('z', bb.x + bb.w * 0.85 + p * 8 * k, bb.y + bb.h * 0.15 - p * 18 * k);
    }
    xctx.restore();
  }

  // ----- весточки: бумажный листок у правого края -----

  const newsEl = $('news');
  let newsOpen = false;
  let newsKey = '';

  function unreadNews() {
    if (typeof State.unreadNews === 'function' && !newsDemo) {
      try { const l = State.unreadNews(state); if (Array.isArray(l)) return [...l].filter((n) => n && typeof n === 'object').sort((a, b) => b.at - a.at); } catch {}
    }
    const seen = Number(state?.newsSeenAt) || 0;
    const list = Array.isArray(state?.news) ? state.news : [];
    return list.filter((n) => n && typeof n === 'object' && Number(n.at) > seen).sort((a, b) => b.at - a.at);
  }

  function newsText(n) {
    // имя: в весточке может быть только nameSeed — через State.nameOf
    let name = '';
    try { name = str(State.nameOf ? State.nameOf(n, lang) : n.name, 24).trim(); } catch {}
    name ||= str(n.name, 24).trim() || t('frog_default_name');
    if (n.kind === 'wander') return t(`news_wander_${clamp(Math.floor(Number(n.tpl) || 1), 1, 99)}`, [name]);
    const friend = str(n.friend, 24).trim() || t('news_friend_anon');
    const status = ['guest', 'partner', 'parent'].includes(n.status) ? n.status : 'guest';
    const kids = Math.max(0, Math.floor(Number(n.kids) || 0));
    // $3 у parent — готовое предложение: малыши, иначе икра
    const third = status === 'parent' ? (kids > 0 ? t('news_lineage_kids', [String(kids)]) : t('news_lineage_eggs')) : '';
    return t(`news_lineage_${status}`, [name, friend, third]);
  }

  function frogFace(palette, css, opts = {}) {
    const dpr = window.devicePixelRatio || 1;
    const cv = document.createElement('canvas');
    cv.width = cv.height = Math.round(css * dpr);
    cv.style.width = cv.style.height = `${css}px`;
    try { Frog.drawFrog(cv.getContext('2d'), cv.width, { palette: isPal(palette) ? palette : 'green', stage: 'adult', lid: 0.25, mouth: 0.6, brow: 0, ...opts }); } catch {}
    return cv;
  }

  function renderNews(force = false) {
    const list = unreadNews();
    const key = `${list.map((n) => `${n.id}:${n.at}`).join('|')}:${newsOpen}:${dark.matches}`;
    if (!force && key === newsKey) return;
    newsKey = key;
    newsEl.hidden = !list.length;
    if (!list.length) { newsOpen = false; newsEl.classList.remove('open'); newsEl.replaceChildren(); return; }
    newsEl.classList.toggle('open', newsOpen);
    const head = document.createElement('button');
    head.type = 'button';
    head.className = 'news-head';
    head.setAttribute('aria-expanded', String(newsOpen));
    const title = document.createElement('span');
    title.textContent = t('newtab_news_title');
    head.append(title);
    if (list.length > 1) { const c = document.createElement('b'); c.textContent = String(list.length); head.append(c); }
    head.addEventListener('click', () => { newsOpen = !newsOpen; renderNews(); });
    const nodes = [head];
    if (newsOpen) {
      const ul = document.createElement('ul');
      for (const n of list.slice(0, 3)) {
        const li = document.createElement('li');
        if (n.kind === 'lineage') li.className = 'lineage';
        const p = document.createElement('p');
        p.textContent = newsText(n);
        const d = document.createElement('time');
        d.textContent = fmtDate(Number(n.at));
        const txt = document.createElement('div');
        txt.append(p, d);
        li.append(frogFace(n.palette, 30), txt);
        ul.append(li);
      }
      nodes.push(ul);
      if (list.length > 3) {
        const more = document.createElement('p');
        more.className = 'news-more';
        more.textContent = t('newtab_news_more', [String(list.length - 3)]);
        nodes.push(more);
      }
      const ok = document.createElement('button');
      ok.type = 'button';
      ok.className = 'news-read';
      ok.textContent = t('newtab_news_read');
      ok.addEventListener('click', () => {
        newsOpen = false;
        if (newsDemo) { newsDemoSeen = true; if (raw) show(raw); return; }
        send('seenNews').catch?.(() => {});
        renderNews(true);
      });
      nodes.push(ok);
    }
    newsEl.replaceChildren(...nodes);
  }

  // новое состояние → полочка и весточки (лягушку друга рисует кадр)
  function mailShow() {
    renderShelf();
    renderNews();
  }
  dark.addEventListener('change', () => { try { renderShelf(true); renderNews(true); } catch {} });

  // ----- карточка письма -----

  const letterEl = $('letter');
  let letterOpen = false;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function openLetterCard(L) {
    return new Promise((resolve) => {
      const from = str(L.from, 24).trim();
      const note = str(L.note, 120).trim();
      const kind = SOUV_EMOJI[L.souvenir] ? L.souvenir : null;
      const focusN = clamp(Math.floor(Number(L.focusN ?? L.focus?.n) || 0), 0, 99);
      const card = el('div', 'letter-card');
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-labelledby', 'letter-title');
      const top = el('div', 'letter-top');
      const who = el('div', 'letter-who');
      who.append(el('p', 'letter-kicker', t('newtab_letter_kicker')));
      const h = el('h2', null, from ? t('newtab_letter_from', [from]) : t('newtab_letter_anon'));
      h.id = 'letter-title';
      who.append(h);
      top.append(frogFace(L.palette, 56, { joy: 1, mouth: 0.9 }), who);
      card.append(top);
      if (note) card.append(el('p', 'letter-note', note));
      let gift = null;
      if (kind) {
        const g = el('div', 'letter-gift');
        gift = el('div', 'letter-stamp');
        gift.append(souvIcon(kind, 64));
        const cap = el('div');
        cap.append(el('p', 'letter-gift-name', souvName(kind)), el('p', 'letter-gift-hint', t('newtab_letter_gift_hint')));
        g.append(gift, cap);
        card.append(g);
      }
      const b = buddyNow();
      if (focusN > 0 && b) card.append(el('p', 'letter-buddy', t('newtab_letter_buddy', [from || t('newtab_buddy_anon'), String(focusN)])));
      card.append(el('p', 'letter-hint', t(kind ? 'newtab_letter_close_shelf' : 'newtab_letter_close')));
      letterEl.replaceChildren(card);
      letterEl.hidden = false;
      letterOpen = true;
      idle?.userActivity?.(performance.now());
      play('pet');

      let done = false;
      const close = (e) => {
        if (done) return;
        if (e?.type === 'keydown' && e.key !== 'Escape') return;
        done = true;
        e?.preventDefault?.();
        e?.stopPropagation?.();
        removeEventListener('keydown', close, true);
        letterEl.removeEventListener('click', close);
        const from = gift?.getBoundingClientRect();
        letterEl.classList.add('closing');
        setTimeout(() => {
          letterEl.hidden = true;
          letterEl.classList.remove('closing');
          letterEl.replaceChildren();
          letterOpen = false;
          wake();
        }, reduced ? 0 : 220);
        if (kind) dropSouvenir(L, kind, from).finally(resolve);
        else resolve();
      };
      addEventListener('keydown', close, true);
      letterEl.addEventListener('click', close);
    });
  }

  // сувенир с карточки летит на полочку (при «меньше движения» — сразу на месте)
  async function dropSouvenir(L, kind, fromRect) {
    if (L.lid === 'demo-letter' && !shelfLocal.some((x) => x.lid === L.lid)) {
      shelfLocal.push({ kind, from: L.from, at: Date.now(), lid: L.lid });
    }
    shelfHold = null;
    renderShelf(true);
    const target = [...shelfEl.querySelectorAll('.souv')].find((b) => b.dataset.lid === String(L.lid));
    if (!target) return;
    if (reduced || !fromRect || typeof target.animate !== 'function') { target.classList.add('land'); return; }
    const to = target.getBoundingClientRect();
    target.style.visibility = 'hidden';
    const fly = souvIcon(kind, 64);
    fly.classList.add('souv-fly');
    Object.assign(fly.style, { left: `${fromRect.left + fromRect.width / 2 - 32}px`, top: `${fromRect.top + fromRect.height / 2 - 32}px` });
    document.body.append(fly);
    const dx = to.left + to.width / 2 - (fromRect.left + fromRect.width / 2);
    const dy = to.top + to.height / 2 - (fromRect.top + fromRect.height / 2);
    const k = 34 / 64;
    try {
      await fly.animate([
        { transform: 'translate(0, 0) scale(1) rotate(0)' },
        { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 70}px) scale(.85) rotate(-25deg)`, offset: 0.45 },
        { transform: `translate(${dx}px, ${dy}px) scale(${k}) rotate(0)` },
      ], { duration: 950, easing: 'ease-in-out', fill: 'forwards' }).finished;
    } catch {}
    fly.remove();
    target.style.visibility = '';
    target.classList.add('land');
    play('pet');
  }

  // письмо из pendingLetter: ждём, пока background положит его в state.mail.received
  async function waitLetter(lid, ms = 4000) {
    const end = Date.now() + ms;
    for (;;) {
      const r = receivedBy(lid);
      if (r) return r;
      if (Date.now() > end) return null;
      await new Promise((res) => setTimeout(res, 150));
    }
  }

  const whenVisible = () => (document.hidden ? new Promise((r) => document.addEventListener('visibilitychange', function on() {
    if (!document.hidden) { document.removeEventListener('visibilitychange', on); r(); }
  })) : Promise.resolve());

  // приход: сначала гости (если в письме был пруд), потом карточка письма
  async function arrivals() {
    let pl = null;
    if (!letterDemo) {
      const got = await chrome.storage.local.get('pendingLetter').catch(() => null);
      pl = got?.pendingLetter ?? null;
      if (pl) {
        // забирает одна вкладка; старое просто выбрасываем
        await chrome.storage.local.remove('pendingLetter').catch(() => {});
        const age = Date.now() - Number(pl.at);
        if (!(age >= -60000 && age < LETTER_FRESH) || typeof pl.lid !== 'string' || !pl.lid) pl = null;
      }
      // сувенир этого письма появится на полочке, когда долетит с карточки
      if (pl) { shelfHold = pl.lid; try { renderShelf(true); } catch {} }
    }
    try { await maybeVisit(); } catch {}
    let L = null;
    if (letterDemo) L = pondDemo.letter;
    else if (pl) L = await waitLetter(pl.lid);
    if (!L) { shelfHold = null; try { renderShelf(true); } catch {} return; }
    await whenVisible();
    try { await openLetterCard(L); } catch { letterOpen = false; letterEl.hidden = true; shelfHold = null; renderShelf(true); }
  }

  // ---------- гости из pendingVisit (pondvisit.js) ----------

  const VISIT_FRESH = 10 * 60 * 1000;
  const DEMO_VISIT = {
    v: 1, name: lang === 'ru' ? 'Тина' : 'Tina', palette: 'sky', stage: 'adult', hat: 'hat', glasses: false,
    partner: { name: lang === 'ru' ? 'Ряска' : 'Duckweed', palette: 'sand' },
    kids: [{ palette: 'rose', stage: 'froglet' }, { palette: 'green', stage: 'tadpole' }],
    days: 42, eaten: 314,
  };

  async function maybeVisit() {
    // без модуля гостей приглашение не трогаем — пусть дождётся вкладки, которая его покажет
    const mod = await loadMod('pondvisit.js');
    if (typeof mod?.playPondVisit !== 'function') return;
    let visit = null;
    if (visitDemo) visit = DEMO_VISIT;
    else {
      const got = await chrome.storage.local.get('pendingVisit').catch(() => null);
      const pv = got?.pendingVisit;
      if (!pv) return;
      // забирает одна вкладка; старое (не дождалось 10 минут) просто выбрасываем
      await chrome.storage.local.remove('pendingVisit').catch(() => {});
      const age = Date.now() - Number(pv.at);
      if (!(age >= -60000 && age < VISIT_FRESH) || typeof pv.code !== 'string') return;
      // POND2 (письмо с прудом) и старый POND1; без visitFromCode (старый state.js) — только POND1
      try { visit = (State.visitFromCode ?? State.decodeVisit)?.(pv.code) ?? null; } catch { visit = null; }
    }
    if (!visit) return;
    // вкладка открыта в фоне — гости придут, когда на неё посмотрят
    if (document.hidden) await new Promise((r) => document.addEventListener('visibilitychange', function on() {
      if (!document.hidden) { document.removeEventListener('visibilitychange', on); r(); }
    }));
    try { await mod.playPondVisit($('visit'), visit, { drawFrog: Frog.drawFrog, lang, reducedMotion: () => reduced }); } catch {}
    $('visit').replaceChildren();
  }

  // ---------- безделье (idle.js) ----------

  loadMod('idle.js').then((mod) => {
    if (typeof mod?.createIdle !== 'function' || typeof mod.applyFace !== 'function') return;
    try { idle = mod.createIdle({ lang }); idleMod = mod; } catch { return; }
    if (debugIdle) setTimeout(() => { idle.play(debugIdle); wake(); }, 1000);
    wake();
  });

  // панель дел раскрыта — модуль сам ставит класс .open; следим без опроса в кадре
  let todosOpen = false;
  new MutationObserver(() => { todosOpen = !!$('todos').querySelector('.todo-panel.open'); })
    .observe($('todos'), { subtree: true, attributes: true, attributeFilter: ['class'], childList: true });

  // свободная маленькая кувшинка, ближайшая к большой: без гостей, улитки и праздничной тыквы
  function nearestFreePad() {
    const guestsHere = !!family?.guests?.length;
    let best = null;
    smallPads.forEach((sp, i) => {
      if (i === 1 && guestsHere) return;
      if (i === 0 && decor.has('snail')) return;
      if (i === 3 && season.holiday === 'halloween') return;
      const x = sp.x * W, y = sp.y * H + Math.sin(sceneT / 2600 + sp.a) * 2;
      const d = Math.hypot(x - pad.x, y - pad.y);
      if (!best || d < best.d) best = { d, i, sp, x, y };
    });
    return best;
  }

  // соседняя кувшинка для прыжка; занята лягушкой друга — прыгать некуда
  function neighborPad(rel) {
    if (buddyNow()) return null;
    const best = nearestFreePad();
    if (!best) return null;
    const m = Math.min(W, H);
    return { ...rel(best.x, best.y), scale: clamp((best.sp.r * m) / pad.rx * 1.6, 0.25, 0.5) };
  }

  function idleWorld(rel) {
    const tadpoles = [];
    for (const [k, r] of sprites) if (k.startsWith('t:') && r.x != null) tadpoles.push(rel(r.x, r.y));
    return {
      state, stage, reducedMotion: reduced, season: season.season, hidden: document.hidden,
      partner: family?.partner && !arrive && stage !== 'tadpole'
        ? { ...rel(pad.x + S * 0.41, pad.y - pad.ry * 0.1), k: PARTNER_K } : null,
      neighbor: stage !== 'tadpole' ? neighborPad(rel) : null,
      tadpoles,
      fly: fly && fly.kind !== 'flake' ? rel(fly.x, fly.y) : null,
      pointer: mouse ? rel(mouse.x, mouse.y) : null,   // для «покорми с руки» и мячика
    };
  }

  // ---------- меньше движения: на лету ----------

  function setReduced(v) {
    if (v === reduced) return;
    reduced = v;
    document.body.classList.toggle('reduced', v);
    sceneT = frameNow;
    if (v) { ripples.length = 0; confetti = []; confettiPending = false; sparkles.length = 0; bat = null; arrive = null; }
    if (fly) { fly = null; nextFly = frameNow + flyGap(); }
    initParticles();
    wake();
  }
  motionMq.addEventListener?.('change', () => setReduced(forceReduced || motionMq.matches));

  // моргание при «меньше движения» — своё: кадры редкие, и будим цикл точно к морганию
  const CALM_BLINK_MS = 180;
  let calmBlinkAt = performance.now() + 2500;
  function calmFace(face, now) {
    face.breath = 0; // не «дышит»
    if (state.asleep || state.focusUntil > Date.now()) return;
    if (now < calmBlinkAt) return;
    const p = (now - calmBlinkAt) / CALM_BLINK_MS;
    if (p >= 1) { calmBlinkAt = now + rand(3000, 6500); return; }
    face.lid = Math.max(face.lid ?? 0.45, 1 - Math.abs(p * 2 - 1));
  }

  // ---------- кадр ----------
  // Батарея: скрытая вкладка — ни кадров, ни таймеров; при «меньше движения», когда никто не
  // летит и ничего не всплывает, — ~4 кадра в секунду (setTimeout → rAF), остальное время — rAF.

  const IDLE_MS = 250;
  let last = performance.now();
  let frames = 0;
  let rafId = 0, idleTimer = 0;
  // для тестов: сколько кадров нарисовано и что сейчас запланировано
  globalThis.__froggotchi = { frames: () => frames, pending: () => (rafId ? 'raf' : idleTimer ? 'idle' : 'none'), idle: () => idle?.current?.() ?? null, face: () => lastFace, plan: () => plan };

  function busy(now) {
    return !!fly || taskFlies.length > 0 || tongueAt >= 0 || hearts.length > 0 || pluses.length > 0 ||
      (reaction && frameNow - reaction.at < 1300) || dayBloom.grow || !!arrive || !!plan?.animating ||
      (now >= calmBlinkAt && now - calmBlinkAt < CALM_BLINK_MS + 40);
  }

  function schedule(now) {
    if (document.hidden || paused) return;
    if (!reduced || busy(now)) { rafId = requestAnimationFrame(frame); return; }
    const wait = calmBlinkAt > now ? Math.min(IDLE_MS, calmBlinkAt - now) : IDLE_MS;
    idleTimer = setTimeout(() => { idleTimer = 0; if (!rafId) rafId = requestAnimationFrame(frame); }, Math.max(0, wait));
  }

  // разбудить цикл сейчас (событие, новое состояние, вернулись на вкладку)
  function wake() {
    if (document.hidden || paused || rafId) return;
    clearTimeout(idleTimer);
    idleTimer = 0;
    rafId = requestAnimationFrame(frame);
  }

  function halt() {
    cancelAnimationFrame(rafId);
    clearTimeout(idleTimer);
    rafId = idleTimer = 0;
  }

  function frame(now) {
    rafId = 0;
    if (document.hidden || paused) return;
    frames++;
    frameNow = now;
    const elapsed = now - last;
    const dt = clamp(elapsed, 0, 100); // после фоновой вкладки не телепортируем частицы
    last = now;
    // часы декора: при «меньше движения» идут в CALM раз медленнее
    sceneT = reduced ? sceneT + clamp(elapsed, 0, IDLE_MS + 50) * CALM : now;
    const sdt = reduced ? dt * CALM : dt;

    let face = null;
    if (state) {
      face = Frog.faceFor(state, Date.now());
      if (debugStage) face.stage = debugStage;
      // подмена сезона/праздника для отладки — шарф, колпак, шляпа ведьмы и цветок тоже по ней
      if (debug.has('season') || debugHoliday) {
        const h = season.holiday;
        face.scarf = winter();
        face.partyHat = h === 'newyear' || h === 'birthday';
        face.holidayHat = h === 'halloween' ? 'witch' : null;
        face.flower = h === 'spring';
        if (face.partyHat || face.holidayHat) face.hat = null;
      }
      const st = face.stage || 'adult';
      if (st !== stage) { stage = st; layout(); }
      deco.scarf = !!face.scarf; deco.partyHat = !!face.partyHat;
      deco.holidayHat = face.holidayHat ?? null; deco.flower = !!face.flower;
    }
    updateGlance(now);
    // безделье: координаты — доли FS от середины нижнего края canvas основной (без idle-сдвига)
    const ax = frogX + FS / 2, ay = frogY + FS;
    const rel = (x, y) => ({ x: (x - ax) / FS, y: (y - ay) / FS });
    if (idle && state) {
      idle.setBusy(todosOpen || !!gift || paused || $('visit').childElementCount > 0 || cardBtn.disabled || letterOpen);
      try { plan = idle.update(dt, now, idleWorld(rel)); } catch { plan = null; }
    } else plan = null;
    const bob = drawPond(sceneT, sdt);
    frogBob = bob;

    if (face) {
      if (reduced) calmFace(face, now);
      else if (Frog.animateFace) Frog.animateFace(face, state, now);
      else face.breath = (Math.sin(now / (state.asleep ? 900 : 600)) + 1) / 2;
      look = reduced ? lookTarget : look + (lookTarget - look) * 0.12;
      face.look = look;
      // переглядываются с парой: основная смотрит вправо, на неё
      if (glance > 0 && stage !== 'tadpole') {
        face.look = look * (1 - glance) + 0.9 * glance;
        face.mouth = clamp((face.mouth ?? 0.35) + 0.3 * glance, -1, 1);
      }
      if (stage === 'tadpole') {
        // смотрит туда, куда плывёт: в собственных координатах «вперёд» — влево
        placeTadpole(sceneT, sdt);
        face.look = -0.6;
        frogCv.style.clipPath = '';
        frogCv.style.visibility = '';
      } else {
        frogCv.classList.remove('under');
        // безделье двигает canvas: нырок, прыжок, наклон (поворот вокруг низа-центра)
        const m = plan?.main;
        frogCv.style.transform = idleMod && m ? idleMod.cssTransform(m, FS, bob) : `translateY(${bob}px)`;
        const clip = idleMod && m ? idleMod.cssClip(m) : '';
        if (frogCv.style.clipPath !== clip) frogCv.style.clipPath = clip;
        const vis = m?.hidden ? 'hidden' : '';
        if (frogCv.style.visibility !== vis) frogCv.style.visibility = vis;
      }
      if (idleMod && plan?.main?.face) idleMod.applyFace(face, plan.main.face);
      if (tongueAt >= 0) {
        const p = (now - tongueAt) / TONGUE_MS;
        if (p >= 1) tongueAt = -1;
        else face.tongue = Math.max(face.tongue ?? 0, Math.sin(p * Math.PI)); // рот frog.js откроет сам
      }
      applyReaction(face, now);
      lastFace = face;
      Frog.drawFrog(fctx, frogCv.width, face);

      // мухи (и снежинки) не летают, пока лягушка спит
      if (!fly && !state.asleep && now > nextFly) spawnFly(now);
    }
    moveFly(now);
    moveTaskFlies(now);
    if (plan) {
      for (const ev of plan.events ?? []) {
        if (ev.type === 'ripple' && !reduced) ripples.push({ x: ax + ev.x * FS, y: ay + ev.y * FS, at: sceneT, r: Math.max(8, ev.r * FS) });
        else if (ev.type === 'heart') hearts.push({ at: now, x: ax + ev.x * FS, y: ay + ev.y * FS });
        else if (ev.type === 'fed') { pluses.push({ at: now, x: ax + ev.x * FS, y: ay + ev.y * FS }); send('eatFly'); }
      }
      if (plan.croak) play(plan.croak);
    }

    xctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    xctx.clearRect(0, 0, W, H);
    if (snow.length) drawSnow(now, dt);
    drawFly(now);
    if (idle && state) { try { idle.draw(xctx, { x: ax, y: ay + bob, size: FS }, { dark: dark.matches }); } catch {} }
    drawTaskFlies(now);
    if (season.holiday === 'newyear') drawGarland(sceneT);
    if (state?.asleep) drawZ(reduced ? sceneT : now);
    if (buddyBox) drawBuddyZ(reduced ? sceneT : now);
    drawPopups(now);
    if (!reduced) {
      drawBat(now);
      drawConfetti(now, dt);
      drawSparkles(now);
    } else { confetti = []; confettiPending = false; sparkles.length = 0; }
    if (reduced && nameTag) nameTag.a = 1;
    drawNameTag();

    schedule(now);
  }

  // часы — раз в секунду, только пока вкладку видно
  let clockTimer = 0;
  function startClock() {
    if (clockTimer) return;
    tickClock();
    clockTimer = setInterval(() => {
      tickClock();
      // сезон, «auto»-фон и смена дня (кувшинка) — раз в минуту
      if (++seasonTick % 60 === 0) { refreshSeason(); ambient.sync(); checkBloom(); }
    }, 1000);
  }
  function stopClock() { clearInterval(clockTimer); clockTimer = 0; }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { halt(); stopClock(); return; }
    last = performance.now();
    refreshSeason();
    checkBloom();
    startClock();
    wake();
  });

  // ----- v0.9 дела: лягушка живёт своей жизнью, пока вкладка закрыта -----
  // Открытая вкладка = лягушка дома. Дело, начатое ДО того, как на неё посмотрели, —
  // возвращение с находкой (errandBack); начатое при открытой вкладке — пропуск (errandSkip).
  const errandsEl = $('errands');
  let visibleSince = document.hidden ? null : Date.now();
  let errandBusy = false;
  let errandsKey = '';
  let welcome = null;        // { kind, find, gold } — только что вернулась
  function errandCheck() {
    if (errandBusy || !state || document.hidden || typeof State.currentErrand !== 'function') return;
    let e = null;
    try { e = State.currentErrand(state, Date.now()); } catch {}
    if (!e) return;
    const back = visibleSince == null || e.start < visibleSince;
    errandBusy = true;
    chrome.runtime.sendMessage({ type: back ? 'errandBack' : 'errandSkip' }).then((s) => {
      errandBusy = false;
      if (back) { welcome = { kind: e.kind, find: e.find, gold: e.gold }; try { idle?.play?.('comeback'); } catch {} play('pet'); }
      show(s);
    }, () => { errandBusy = false; });
  }
  setInterval(errandCheck, 30000);
  document.addEventListener('visibilitychange', () => { visibleSince = document.hidden ? null : Date.now(); });

  function errandLine(e) {
    const p = el('p', null, t(`errand_${e.kind}`));
    if (e.find && SOUV_EMOJI[e.find]) p.append(' ', el('span', 'errands-find', t('newtab_errands_found', [souvName(e.find)])));
    if (e.gold) p.append(' ', el('span', 'errands-gold', t('newtab_errands_gold')));
    return p;
  }
  function errandsShow() {
    errandCheck();
    let list = [];
    try { list = typeof State.unseenErrands === 'function' ? State.unseenErrands(state) : []; } catch {}
    list = list.filter((e) => e && typeof e === 'object').sort((a, b) => b.at - a.at);
    const key = list.map((e) => e.id).join('|') + (welcome ? `:w${welcome.kind}` : '');
    if (key === errandsKey) return;
    errandsKey = key;
    if (!list.length) { errandsEl.hidden = true; errandsEl.replaceChildren(); return; }
    const card = el('div', 'errands-card');
    card.setAttribute('role', 'status');
    card.append(el('p', 'errands-title', t(welcome ? 'newtab_errands_back' : 'newtab_errands_title')));
    const ul = el('ul');
    for (const e of list.slice(0, 4)) {
      const li = el('li');
      li.append(errandLine(e), el('time', null, new Date(Number(e.at)).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })));
      ul.append(li);
    }
    card.append(ul);
    if (list.length > 4) card.append(el('p', 'errands-more', t('newtab_news_more', [String(list.length - 4)])));
    const ok = el('button', 'errands-ok', t('newtab_errands_ok'));
    ok.type = 'button';
    ok.addEventListener('click', () => {
      welcome = null;
      errandsEl.hidden = true;
      chrome.runtime.sendMessage({ type: 'seenErrands' }).then(show, () => {});
    });
    card.append(ok);
    errandsEl.replaceChildren(card);
    errandsEl.hidden = false;
  }

  refreshSeason();
  layout();
  addEventListener('resize', () => { layout(); wake(); });
  dark.addEventListener('change', () => { frost = null; wake(); });
  send('get');
  if (!document.hidden) startClock();
  else tickClock();
  wake();
  arrivals();
}
