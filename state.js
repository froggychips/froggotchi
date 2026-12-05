// Состояние питомца. Ничего не тикает в фоне: храним метку времени
// и при каждом обращении пересчитываем, сколько «прожито» с прошлого раза.
// Так устроен MV3 (service worker засыпает), и так же работал оригинальный тамагочи.

import { stageFor, PALETTES, seasonFor, COSMETICS, SHOP_SKINS, isSkin } from './frog.js';

const HOUR = 60 * 60 * 1000;

// изменение шкал в час
const RATES = {
  awake: { satiety: -5, mood: -3, energy: -4 },
  asleep: { satiety: -2, mood: 0, energy: +20 },
  focus: { satiety: -2, mood: 0, energy: +20 },   // дремлет рядом, пока ты работаешь
};

export const FOCUS_LEN = 25 * 60 * 1000;
const FOCUS_REWARD = 15;            // +настроения за доведённый до конца фокус
const REPROACH_LEN = 60 * 1000;     // столько смотрит с укором за новую вкладку
const FOCUS_DONE_SHOW = 2 * 60 * 1000;
const NIGHT_DRAIN = 1.5;            // ночью бодрствующая лягушка устаёт в 1.5 раза быстрее

// Ночь — 00:00–06:00 по локальному времени.
export const isNight = (now = Date.now()) => new Date(now).getHours() < 6;
const NIGHT_HOURS = 6;
const NIGHT_GRACE = 20 * 60 * 1000; // ночью засыпает, если её не трогали 20 минут

// Сколько мс из интервала [a, b) приходится на ночь.
function nightOverlap(a, b) {
  let total = 0;
  const d = new Date(a);
  d.setHours(0, 0, 0, 0);
  for (let m = d.getTime(); m < b; ) {
    const end = new Date(m);
    end.setHours(NIGHT_HOURS);
    total += Math.max(0, Math.min(b, end.getTime()) - Math.max(a, m));
    const next = new Date(m);
    next.setDate(next.getDate() + 1); // через setDate — без сбоев на переводе часов
    m = next.getTime();
  }
  return total;
}

export const TAB_LIMIT = 15;        // больше вкладок — лягушке душно
const TAB_PENALTY = 0.6;            // −настроения в час за каждую лишнюю вкладку
const FLOOR = 5;                    // ниже этого шкалы сами не падают — никто не умирает
const AWAY_AFTER = 8 * HOUR;        // долго не было — лягушка просто дремала
const AWAY_FLOOR = 25;

const PET_WINDOW = 60 * 1000;      // поглаживания чаще раза в минуту — «подряд»
const PET_ANNOYED = 4;             // столько подряд — и хватит

const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

export function newState(now = Date.now()) {
  return {
    satiety: 80, mood: 80, energy: 80,
    asleep: false, autoSleep: false,
    last: now, born: now,
    eaten: 0, tabs: 1,
    focusUntil: null, reproachUntil: null, focusDone: 0, focusDoneAt: null,
    night: isNight(now),
    grown: false,      // true — лягушка из версии до 0.3, растить её заново не надо
    zombies: 0, log: {},
    name: '',          // '' — UI показывает «Лягушка»/«Frog» из локали
    family: newFamily(),
    // v0.6
    todos: [],          // [{ id, text, createdAt, doneAt, rewarded }]
    todosRewarded: 0,   // всего награждённых задач (идёт в декор наравне с focusDone)
    bloomDay: null,     // 'YYYY-MM-DD' — день, когда закрыты все дела (кувшинка)
    focusTask: null,    // над какой задачей идёт фокус
    flyBest: 0,         // рекорд «Мухобойки»
    badges: {},         // { [key]: ms } — достижения, не снимаются
    newBadge: null,     // ключ последнего нового достижения, пока UI не покажет
    stats: newStats(),  // накопительные счётчики для достижений
    // v0.7 «Почта пруда»
    mail: newMail(),    // { received: [...], seen: [lid…], sent }
    shelf: [],          // [{ kind, from, at, lid }] — сувениры на полочке, новые в конец
    buddy: null,        // { name, palette, n, until } — лягушка друга дремлет рядом
    news: [],           // весточки: от ушедших лягушат и о подаренных (см. newsTick/openLetter)
    newsSeenAt: 0,      // всё с at <= newsSeenAt прочитано
    newsAt: null,       // до какого момента newsTick уже разобрал весточки (null — ещё ни разу)
    // v0.8 ФроггиМаркет
    goldFlies: 0,       // кошелёк: золотые мухи, пойманные в «Мухобойке»
    skins: [],          // купленные окрасы (ключи SHOP_SKINS)
    palette: 'green',   // надетый окрас ('green' или купленный)
    // v0.9 своя жизнь: дела в фоне (см. «Дела»)
    errands: [],        // журнал сделанных дел [{ id, kind, at, find, gold }], последние ERRANDS_LOG
    errandsAt: null,    // до какого момента errandsTick уже разобрал дела (null — ещё ни разу)
    errandCut: null,    // id дела, которое прервали (позвали домой или пропустили при открытой вкладке)
    errandsSeenAt: 0,   // всё с at <= errandsSeenAt новая вкладка уже показала
  };
}

// Накопительные счётчики (дневник хранит только 14 дней).
export function newStats() {
  return {
    flies: 0, zombiesEaten: 0, todosDone: 0, allDoneDays: 0,
    owlNights: 0, owlLast: null,     // ночи, когда не спала после 02:00
    earlyDays: 0, earlyLast: null,   // утра, когда её трогали в 05:00–07:59
  };
}
const STAT_COUNTERS = ['flies', 'zombiesEaten', 'todosDone', 'allDoneDays', 'owlNights', 'earlyDays'];
const statsOf = (s) => ({ ...newStats(), ...(s?.stats && typeof s.stats === 'object' ? s.stats : {}) });
const addStat = (s, k, n = 1) => { const st = statsOf(s); return { ...s, stats: { ...st, [k]: Math.max(0, (st[k] || 0) + n) } }; };

// ---- Вкладки-зомби: не открывали 3 дня. lastAccessed отдаётся без разрешения "tabs" (Chrome 121+).
export const ZOMBIE_AGE = 3 * 24 * HOUR;
export const isZombie = (tab, now = Date.now()) =>
  !tab.active && !tab.pinned && !tab.audible && !!tab.lastAccessed && now - tab.lastAccessed > ZOMBIE_AGE;

// ---- Дневник: s.log[YYYY-MM-DD] по локальной дате, храним LOG_DAYS дней.
const LOG_DAYS = 14;
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// дата на n дней раньше now (через setDate — без сбоев на переводе часов)
function dayKey(now, back = 0) {
  const d = new Date(now);
  d.setDate(d.getDate() - back);
  return ymd(d);
}
const emptyDay = () => ({ eaten: 0, flies: 0, focus: 0, petted: 0, released: 0, gifted: 0, sleptAt: null });
const DAY_COUNTERS = ['eaten', 'flies', 'focus', 'petted', 'released', 'gifted'];
// v0.6, необязательные (появляются в записи дня при первом использовании):
// todos — выполнено задач; todoRewards — из них награждено (лимит в день);
// games — сыграно в «Мухобойку»; flyRecord — лучший счёт дня.
const DAY_EXTRA = ['todos', 'todoRewards', 'games', 'flyRecord'];
const inc = (e, f, n = 1) => { e[f] = Math.max(0, (e[f] || 0) + n); };

function trimLog(log, now) {
  const oldest = dayKey(now, LOG_DAYS - 1);
  const out = {};
  for (const k of Object.keys(log)) if (k >= oldest) out[k] = log[k];
  return out;
}

// day — ключ даты, fn меняет копию записи
function withDay(s, now, day, fn) {
  const log = { ...(s.log ?? {}) };
  const entry = { ...emptyDay(), ...log[day] };
  fn(entry);
  log[day] = entry;
  return { ...s, log: trimLog(log, now) };
}

const bump = (s, field, n = 1, now = s.last) => withDay(s, now, dayKey(now), (e) => { e[field] += n; });

// Засыпание вечером/ночью (20:00–06:00) — отметка в запись «ночи»:
// после полуночи это ещё предыдущая дата. Пишется только первое засыпание.
export function markSleep(s, now = s.last) {
  const d = new Date(now);
  const h = d.getHours();
  if (h >= 6 && h < 20) return s;
  const day = dayKey(now, h < 6 ? 1 : 0);
  if (s.log?.[day]?.sleptAt) return s;
  return withDay(s, now, day, (e) => { e.sleptAt = `${pad(h)}:${pad(d.getMinutes())}`; });
}

// Сводка за 7 дней (сегодня и 6 предыдущих).
export function diarySummary(s, now = Date.now()) {
  // todos — выполнено задач за 7 дней, flyRecord — лучший счёт «Мухобойки» за 7 дней (v0.6)
  const sum = { days: 7, eaten: 0, flies: 0, focus: 0, petted: 0, released: 0, gifted: 0, todos: 0, flyRecord: 0, typicalSleep: null, best: null };
  const sleeps = [];
  for (let i = 0; i < 7; i++) {
    const date = dayKey(now, i);
    const e = s.log?.[date];
    if (!e) continue;
    for (const f of DAY_COUNTERS) sum[f] += e[f] || 0;
    sum.todos += num(e.todos) ? e.todos : 0;
    sum.flyRecord = Math.max(sum.flyRecord, num(e.flyRecord) ? e.flyRecord : 0);
    if ((e.eaten || 0) > (sum.best?.eaten ?? 0)) sum.best = { date, eaten: e.eaten };
    if (/^\d\d:\d\d$/.test(e.sleptAt ?? '')) sleeps.push(e.sleptAt);
  }
  sum.typicalSleep = medianTime(sleeps);
  return sum;
}

// Медиана времени засыпания: всё до полудня считаем «следующими сутками»,
// чтобы 23:50 и 00:20 дали 00:05, а не полдень.
export function medianTime(list) {
  if (!list.length) return null;
  const m = list
    .map((x) => { const [h, mm] = x.split(':').map(Number); return h * 60 + mm + (h < 12 ? 1440 : 0); })
    .sort((a, b) => a - b);
  const mid = m.length >> 1;
  const v = Math.round(m.length % 2 ? m[mid] : (m[mid - 1] + m[mid]) / 2) % 1440;
  return `${pad(Math.floor(v / 60))}:${pad(v % 60)}`;
}

// ---- Импорт состояния: проверка формы, приведение к дефолтам. null — мусор.
const num = (v) => typeof v === 'number' && Number.isFinite(v);
export function importState(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (!['satiety', 'mood', 'energy', 'born'].every((k) => num(raw[k]))) return null;
  const base = newState(now);
  const s = { ...base };
  // переносим только поля того же типа, что в дефолте, и известные необязательные
  for (const k of Object.keys(base)) {
    if (['log', 'family', 'todos', 'badges', 'stats', 'bloomDay', 'focusTask', 'newBadge',
      'mail', 'shelf', 'buddy', 'news', 'newsSeenAt', 'newsAt', 'goldFlies', 'skins', 'palette',
      'errands', 'errandsAt', 'errandCut', 'errandsSeenAt'].includes(k)) continue;
    if (base[k] === null ? num(raw[k]) : typeof raw[k] === typeof base[k] && (typeof raw[k] !== 'number' || num(raw[k]))) s[k] = raw[k];
  }
  for (const k of ['lastTouch', 'lastPet', 'petStreak']) if (num(raw[k])) s[k] = raw[k];
  if ([true, false, 'night'].includes(raw.autoSleep)) s.autoSleep = raw.autoSleep;
  s.satiety = clamp(s.satiety);
  s.mood = clamp(s.mood);
  s.energy = clamp(s.energy);
  s.born = Math.min(s.born, now);
  s.eaten = Math.max(0, Math.floor(s.eaten));
  s.focusDone = Math.max(0, Math.floor(s.focusDone));
  s.zombies = Math.max(0, Math.floor(s.zombies));
  s.tabs = Math.max(1, Math.floor(s.tabs));
  s.name = cleanName(s.name);
  s.flyBest = Math.max(0, Math.min(FLY_SCORE_MAX, Math.floor(s.flyBest)));
  s.todosRewarded = Math.max(0, Math.floor(s.todosRewarded));
  s.todos = cleanTodos(raw.todos, now);
  s.bloomDay = isDay(raw.bloomDay) ? raw.bloomDay : null;
  s.stats = cleanStats(raw.stats);
  s.badges = {};
  if (raw.badges && typeof raw.badges === 'object' && !Array.isArray(raw.badges)) {
    for (const a of ACHIEVEMENTS) {
      const v = raw.badges[a.key];
      if (num(v) && v > 0) s.badges[a.key] = Math.min(v, now);
    }
  }
  s.newBadge = typeof raw.newBadge === 'string' && s.badges[raw.newBadge] ? raw.newBadge : null;
  // дневник: только записи вида YYYY-MM-DD с числами
  if (raw.log && typeof raw.log === 'object' && !Array.isArray(raw.log)) {
    for (const [k, e] of Object.entries(raw.log)) {
      if (!/^\d{4}-\d\d-\d\d$/.test(k) || !e || typeof e !== 'object') continue;
      const d = emptyDay();
      for (const f of DAY_COUNTERS) if (num(e[f])) d[f] = Math.max(0, Math.floor(e[f]));
      for (const f of DAY_EXTRA) if (num(e[f])) d[f] = Math.max(0, Math.floor(e[f]));
      if (d.flyRecord != null) d.flyRecord = Math.min(d.flyRecord, FLY_SCORE_MAX);
      if (/^\d\d:\d\d$/.test(e.sleptAt ?? '')) d.sleptAt = e.sleptAt;
      s.log[k] = d;
    }
    s.log = trimLog(s.log, now);
  }
  s.family = cleanFamily(raw.family, now);
  Object.assign(s, cleanPost(raw, now));
  Object.assign(s, cleanMarket(raw));
  Object.assign(s, cleanErrands(raw, now));
  return { ...s, last: now, focusUntil: null, reproachUntil: null, reaction: null, focusTask: null };
}

export function advance(s, now = Date.now()) {
  const from = s.last;
  const to = Math.max(from, now);
  const dt = to - from;
  const extraTabs = Math.max(0, s.tabs - TAB_LIMIT);
  const floor = dt > AWAY_AFTER ? AWAY_FLOOR : FLOOR;
  const decay = (v, rate, h) => {
    const next = v + rate * h;
    return rate < 0 ? Math.max(Math.min(v, floor), next) : clamp(next);
  };
  // Интервал делим по концу фокуса: до него — фокусные скорости, после — обычные.
  const focusEnd = s.focusUntil ? Math.min(Math.max(s.focusUntil, from), to) : from;
  // Долгий промежуток без событий (браузер закрыт, никто не трогал): ночные часы из него
  // лягушка проспала. Короткие промежутки считаем как есть — там работает nightCheck.
  const slept = !s.asleep && to - focusEnd > NIGHT_GRACE ? nightOverlap(focusEnd, to) : 0;
  const parts = [
    [focusEnd - from, s.asleep ? RATES.asleep : RATES.focus],
    [slept, RATES.asleep],
    [to - focusEnd - slept, s.asleep ? RATES.asleep : nightly(RATES.awake, now)],
  ];
  let { satiety, mood, energy } = s;
  for (const [ms, r] of parts) {
    if (ms <= 0) continue;
    const h = ms / HOUR;
    satiety = decay(satiety, r.satiety, h);
    energy = decay(energy, r.energy, h);
    mood = decay(mood, r.mood - extraTabs * TAB_PENALTY, h);
  }
  return settleFocus({ ...s, satiety, mood, energy, last: to }, to);
}

function nightly(r, now) {
  return isNight(now) ? { ...r, energy: r.energy * NIGHT_DRAIN } : r;
}

// Фокус дошёл до конца — награда ровно один раз: focusUntil обнуляется здесь же.
export function settleFocus(s, now = Date.now()) {
  if (!s.focusUntil || s.focusUntil > now) return s;
  return bump({
    ...s,
    focusUntil: null,
    reproachUntil: null,
    focusTask: null,
    focusDone: (s.focusDone ?? 0) + 1,
    focusDoneAt: now,
    mood: clamp(s.mood + FOCUS_REWARD),
  }, 'focus', 1, now);
}

export const inFocus = (s, now = Date.now()) => !!s.focusUntil && s.focusUntil > now;

// Ночью засыпает сама (если не в фокусе и её давно не трогали), утром сама просыпается.
// autoSleep: true — уснула от блокировки экрана, 'night' — от ночи.
export function nightCheck(s, now = Date.now()) {
  if (isNight(now)) {
    if (!s.asleep && !inFocus(s, now) && now - (s.lastTouch ?? 0) > NIGHT_GRACE) {
      return markSleep({ ...s, asleep: true, autoSleep: 'night' }, now);
    }
  } else if (s.asleep && s.autoSleep === 'night') {
    return { ...s, asleep: false, autoSleep: false };
  }
  return s;
}

// любое действие пользователя откладывает ночной сон
const touched = (s) => ({ ...s, lastTouch: s.last });

export const actions = {
  feed(s) {
    if (s.asleep) return s;
    const overfed = s.satiety > 90;
    return touched({ ...s, satiety: clamp(s.satiety + 20), mood: clamp(s.mood + (overfed ? -6 : 4)) });
  },
  // Подряд (чаще раза в PET_WINDOW) каждое поглаживание даёт вдвое меньше,
  // а после PET_ANNOYED подряд лягушка начинает злиться.
  pet(s) {
    if (s.asleep) return s;
    const streak = s.last - (s.lastPet ?? 0) < PET_WINDOW ? (s.petStreak ?? 0) + 1 : 0;
    const annoyed = streak >= PET_ANNOYED;
    const gain = annoyed ? -4 : Math.round(10 / 2 ** streak);
    const next = touched({
      ...s,
      mood: clamp(s.mood + gain),
      energy: clamp(s.energy - 2),
      lastPet: s.last,
      petStreak: streak,
      reaction: annoyed ? 'annoyed' : gain >= 5 ? 'happy' : 'meh',
    });
    return annoyed ? next : bump(next, 'petted');
  },
  toggleSleep(s) {
    const next = touched({ ...s, asleep: !s.asleep, autoSleep: false });
    return next.asleep ? markSleep(next) : next;
  },
  // 25 минут фокуса; спящую сначала будим
  startFocus(s) {
    return touched({ ...s, asleep: false, autoSleep: false, focusUntil: s.last + FOCUS_LEN, reproachUntil: null, focusTask: null });
  },
  // сдался раньше — без награды
  stopFocus(s) {
    return { ...s, focusUntil: null, reproachUntil: null, focusTask: null };
  },
  // открыли новую вкладку посреди фокуса — укоризненный взгляд, фокус идёт дальше
  tabOpened(s) {
    return inFocus(s, s.last) ? { ...s, reproachUntil: s.last + REPROACH_LEN } : s;
  },
  // поймала муху на новой вкладке: немного еды и бодрости
  eatFly(s) {
    if (s.asleep) return s;
    return bump(addStat(touched({ ...s, satiety: clamp(s.satiety + 6), mood: clamp(s.mood + 2), energy: clamp(s.energy + 3) }), 'flies'), 'flies');
  },
  // закрыли вкладку — лягушка её съела
  eatTab(s) {
    return bump({ ...s, eaten: s.eaten + 1, satiety: clamp(s.satiety + 3), mood: clamp(s.mood + 1) }, 'eaten');
  },
  // съела n вкладок-зомби разом (закрывает их background)
  // имя основной лягушки: без управляющих/невидимых символов, до 20
  rename(s, name) {
    return { ...s, name: cleanName(name) };
  },
  eatZombies(s, n = 0) {
    if (!(n > 0)) return { ...s, reaction: null };
    return bump(addStat({
      ...s,
      eaten: s.eaten + n,
      satiety: clamp(s.satiety + 5 * n),
      mood: clamp(s.mood + 3 * n),
      zombies: Math.max(0, (s.zombies ?? 0) - n),
      reaction: 'happy',
    }, 'zombiesEaten', n), 'eaten', n);
  },
  // ---- дела (v0.6); msg — сообщение целиком ({ text } / { id } / { id, text })
  addTodo(s, { text } = {}) {
    const clean = cleanFrom(text, TODO_TEXT_MAX);
    const todos = todosOf(s);
    if (!clean || todos.filter((x) => x.doneAt == null).length >= TODO_OPEN_MAX) return s;
    const id = newTodoId(todos, s.last);
    return touched({ ...s, todos: [...todos, { id, text: clean, createdAt: s.last, doneAt: null, rewarded: false }] });
  },
  editTodo(s, { id, text } = {}) {
    const clean = cleanFrom(text, TODO_TEXT_MAX);
    const todos = todosOf(s);
    const i = todos.findIndex((x) => x.id === id);
    if (!clean || i < 0) return s;
    const next = [...todos];
    next[i] = { ...todos[i], text: clean };   // createdAt не трогаем — «возраст» задачи не сбрасывается
    return touched({ ...s, todos: next, focusTask: s.focusTask === todos[i].text && inFocus(s, s.last) ? clean : s.focusTask });
  },
  removeTodo(s, { id } = {}) {
    const todos = todosOf(s);
    if (!todos.some((x) => x.id === id)) return s;
    return bloomCheck(touched({ ...s, todos: todos.filter((x) => x.id !== id) }), s.last);
  },
  // Сделано ↔ не сделано. Награда — один раз за задачу, если она прожила TODO_MIN_AGE
  // и сегодня награждено меньше TODO_DAILY_REWARDS. Снятие галочки награду не отнимает.
  toggleTodo(s, { id } = {}) {
    const todos = todosOf(s);
    const i = todos.findIndex((x) => x.id === id);
    if (i < 0) return s;
    const now = s.last;
    const day = dayKey(now);
    const t = todos[i];
    const next = [...todos];
    if (t.doneAt != null) {
      // снова открыта: счётчики дня (если сделана сегодня) назад, награда остаётся
      next[i] = { ...t, doneAt: null };
      let out = touched({ ...s, todos: next, reaction: null });
      if (dayKey(t.doneAt) === day) {
        out = withDay(out, now, day, (e) => inc(e, 'todos', -1));
        out = addStat(out, 'todosDone', -1);
      }
      return out;
    }
    const today = s.log?.[day]?.todoRewards ?? 0;
    const reward = !t.rewarded && now - t.createdAt >= TODO_MIN_AGE && today < TODO_DAILY_REWARDS;
    next[i] = { ...t, doneAt: now, rewarded: t.rewarded || reward };
    let out = touched({ ...s, todos: next, reaction: null });
    if (reward) {
      out = {
        ...out,
        satiety: clamp(out.satiety + TODO_REWARD.satiety),
        mood: clamp(out.mood + TODO_REWARD.mood),
        energy: clamp(out.energy + TODO_REWARD.energy),
        todosRewarded: (out.todosRewarded ?? 0) + 1,
      };
    }
    out = withDay(out, now, day, (e) => { inc(e, 'todos'); if (reward) inc(e, 'todoRewards'); });
    out = addStat(out, 'todosDone', 1);
    return bloomCheck(out, now);
  },
  // фокус на задаче: обычный startFocus + название задачи
  focusTodo(s, { id } = {}) {
    const t = todosOf(s).find((x) => x.id === id && x.doneAt == null);
    if (!t) return s;
    return { ...actions.startFocus(s), focusTask: t.text };
  },
  // «Мухобойка»: рекорд дня и общий, награда — за первую игру дня
  // gold — золотые мухи, пойманные в доигранных раундах (в кошелёк ФроггиМаркета)
  gameScore(s, { score, gold } = {}) {
    if (!num(score) || score < 0) return s;
    const sc = Math.min(FLY_SCORE_MAX, Math.floor(score));
    const day = dayKey(s.last);
    const first = !(s.log?.[day]?.games > 0);
    const g = num(gold) && gold > 0 ? Math.min(GOLD_PER_GAME_MAX, Math.floor(gold)) : 0;
    const wallet = Math.min(GOLD_MAX, Math.max(0, Math.floor(s.goldFlies ?? 0)) + g);
    // раунд не доигран (счёт 0), но золотые мухи пойманы — только в кошелёк, игра дня не тратится
    if (sc === 0) return g > 0 ? touched({ ...s, goldFlies: wallet }) : s;
    let out = touched({ ...s, flyBest: Math.max(s.flyBest ?? 0, sc), goldFlies: wallet });
    if (first) out = { ...out, satiety: clamp(out.satiety + Math.min(sc, 10)), mood: clamp(out.mood + 5) };
    return withDay(out, s.last, day, (e) => { inc(e, 'games'); e.flyRecord = Math.max(e.flyRecord || 0, sc); });
  },
  // ФроггиМаркет: купить окрас (и сразу надеть). Не хватает мух / уже куплен / нет такого — без изменений.
  buySkin(s, { key } = {}) {
    const item = shopItem(key);
    if (!item || ownsSkin(s, key)) return s;
    const wallet = Math.max(0, Math.floor(s.goldFlies ?? 0));
    if (wallet < item.price) return s;
    return touched({ ...s, goldFlies: wallet - item.price, skins: [...ownedSkins(s), key], palette: key, mood: clamp((s.mood ?? 0) + 5) });
  },
  // надеть купленный окрас или вернуть зелёный
  wearSkin(s, { key } = {}) {
    if (!isSkin(key) || !ownsSkin(s, key) || s.palette === key) return s;
    return touched({ ...s, palette: key });
  },
  // UI показал новое достижение
  seenBadge(s, { key } = {}) {
    if (!s.newBadge || (key != null && key !== s.newBadge)) return s;
    return { ...s, newBadge: null };
  },
};

// Какую фразу показать (ключ из _locales).
export function statusKey(s, now = Date.now()) {
  if (s.asleep) return 'status_sleeping';
  if (seasonFor(now, s).holiday === 'birthday') return 'status_birthday';
  if (s.reproachUntil && s.reproachUntil > now) return 'status_reproach';
  if (inFocus(s, now)) return 'status_focus';
  const er = currentErrand(s, now);
  if (er) return `status_errand_${er.kind}`;
  if (s.focusDoneAt && now - s.focusDoneAt < FOCUS_DONE_SHOW && now >= s.focusDoneAt) return 'status_focus_done';
  if (s.night && new Date(now).getHours() >= 2) return 'status_night';
  if (s.satiety < 25) return 'status_hungry';
  if (s.tabs > TAB_LIMIT) return 'status_tabs';
  if (s.zombies > 0) return 'status_zombies';
  if (s.energy < 25) return 'status_tired';
  if (s.mood < 30) return 'status_sad';
  // лягушка друга дремлет рядом; без имени — «лягушка друга»
  if (buddyActive(s, now)) return cleanName(s.buddy.name) ? 'status_buddy' : 'status_buddy_anon';
  const fam = familyStatus(s, now);
  if (fam) return fam;
  if (todosOf(s).some((x) => todoStale(x, now))) return 'status_todo_stale';
  if (s.bloomDay && s.bloomDay === dayKey(now)) return 'status_all_done';
  if (s.mood > 80 && s.satiety > 60) return 'status_happy';
  return 'status_ok';
}

// Подстановки для фразы statusKey: UI зовёт t(statusKey(s, now), statusArgs(s, now)).
// status_tabs — [вкладок, предел]; status_buddy/status_buddy_anon — [имя лягушки друга, фокусов] (anon использует только $2).
export function statusArgs(s, now = Date.now()) {
  if (statusKey(s, now).startsWith('status_buddy')) return [cleanName(s.buddy.name), String(s.buddy.n)];
  const er = currentErrand(s, now);
  if (er && /^status_errand_/.test(statusKey(s, now))) return [String(Math.max(1, Math.ceil((er.end - now) / 60000)))];
  return [String(s.tabs), String(TAB_LIMIT)];
}

export function needsAttention(s) {
  return !s.asleep && (s.satiety < 25 || s.mood < 25 || s.energy < 15);
}

// ======================================================================
// ---- Семья (v0.4). Всё считается от меток времени, как и шкалы:
// familyTick проходит пропущенные события по порядку, поэтому неделя
// с закрытым браузером даёт тот же результат, что и неделя по часам.
//
// Таймлайн:
//   пара приплывает → +CLUTCH_AFTER икра (не чаще раза в CLUTCH_EVERY)
//   → +HATCH_AFTER головастики → +GROW_AFTER от вылупления лягушата
//   → LINGER сидят у края (их можно подарить) → уходят «в большой мир».
//
// Забота (care). Раз в сутки — при первом familyTick нового локального дня —
// смотрим ТЕКУЩИЕ шкалы (уже после advance, т.е. с учётом проспанной ночи):
// mood >= 60 и satiety >= 40 — день «в порядке», streak + 1; иначе streak = 0.
// Если между проверками пропущены целые дни (браузер был закрыт),
// серия начинается заново: streak = 1 или 0 — за пропущенные дни ручаться нельзя.
// Пара приплывает, когда основная лягушка взрослая и streak >= CARE_DAYS
// (arrivedAt = момент этой проверки). Раньше этого — гость, доросший до взрослого
// (GUEST_ADULT от рождения): он и становится парой, его arrivedAt — момент,
// когда он вырос. Пара не уходит никогда, даже если лягушку забросили;
// икра откладывается от времени, без оглядки на заботу — никого не наказываем.
// ======================================================================

export const CARE_DAYS = 3;
export const CARE_MOOD = 60;
export const CARE_SATIETY = 40;
export const CLUTCH_AFTER = 24 * HOUR;
export const CLUTCH_EVERY = 7 * 24 * HOUR;
export const HATCH_AFTER = 24 * HOUR;
export const GROW_AFTER = 48 * HOUR;
export const LINGER = 24 * HOUR;
export const LEAVING = 30 * 60 * 1000;      // последние полчаса LINGER — анимация ухода
export const GUEST_ADULT = 60 * HOUR;       // гость от рождения до взрослого
export const PARTNER_NEW = 12 * HOUR;       // столько показываем «к ней приплыли»
export const GUESTS_MAX = 3;
export const ACCEPTED_MAX = 50;
export const PARTNER_PALETTES = ['rose', 'sky', 'sand'];
export const GIFT_PREFIX = 'FROG1.';
const GIFT_MAX_LEN = 600;
const FROM_MAX = 24;
export const NAME_MAX = 20;
export const ALBUM_MAX = 200;
const ALBUM_KINDS = ['released', 'gifted', 'guest', 'partner'];
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;

export function newFamily() {
  return {
    care: { day: null, streak: 0 },
    partner: null, clutch: null, brood: [], guests: [],
    lastClutchAt: null, released: 0, gifted: 0, acceptedIds: [],
    album: [],
  };
}

// Детерминированный «случай»: целое из метки времени (без Math.random —
// повторный familyTick на тех же данных даёт тот же результат).
function mix(n) {
  let h = (Math.floor(n) ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

// Подпись дарителя: строка, без управляющих символов, до 24 символов.
export function cleanFrom(v, max = FROM_MAX) {
  if (typeof v !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return [...v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, '').trim()]
    .slice(0, max).join('').trim();
}
export const cleanName = (v) => cleanFrom(v, NAME_MAX);

// ---- Имена. Храним не строку, а nameSeed (число): UI берёт nameOf(member, lang),
// так имя одно и то же между перезапусками и переводится вместе с интерфейсом.
// name (строка) — только если имя пришло явно (например, в коде подарка).
export const NAMES = {
  ru: ['Бульк', 'Кваська', 'Пузырь', 'Тина', 'Ряска', 'Капелька', 'Лужок', 'Камыш', 'Листик', 'Пупырка',
    'Квак', 'Росинка', 'Тиша', 'Плюх', 'Шлёп', 'Ириска', 'Буся', 'Желудь', 'Кувшинка', 'Брызга',
    'Тучка', 'Мятка', 'Огурчик', 'Изюмка', 'Пушинка', 'Ватрушка', 'Бублик', 'Сырник', 'Шуршик', 'Кексик',
    'Мармелад', 'Фасолька', 'Горошинка', 'Тыковка', 'Пряник'],
  en: ['Bloop', 'Puddle', 'Ribbit', 'Moss', 'Pebble', 'Lily', 'Dewdrop', 'Splash', 'Twig', 'Clover',
    'Bubbles', 'Muddy', 'Sprout', 'Pickle', 'Noodle', 'Biscuit', 'Fern', 'Mochi', 'Beanie', 'Croak',
    'Wobble', 'Pip', 'Button', 'Marsh', 'Drizzle', 'Hopper', 'Nugget', 'Basil', 'Toffee', 'Squish',
    'Peanut', 'Reed', 'Minnow', 'Pudding', 'Waffle'],
};

// Детерминированное зерно имени из строки (id): FNV-1a + mix.
// id лягушонка одинаков у дарителя и получателя — и имя по умолчанию тоже.
export function seedFrom(str) {
  let h = 0x811c9dc5;
  for (const ch of String(str)) h = Math.imul(h ^ ch.codePointAt(0), 0x01000193) >>> 0;
  return mix(h);
}
const isSeed = (v) => Number.isInteger(v) && v >= 0 && v <= 0xffffffff;

export function nameOf(member, lang = 'en') {
  if (!member || typeof member !== 'object') return '';
  const own = cleanName(member.name);
  if (own) return own;
  const list = NAMES[String(lang).toLowerCase().startsWith('ru') ? 'ru' : 'en'];
  const seed = isSeed(member.nameSeed) ? member.nameSeed : seedFrom(member.id ?? member.arrivedAt ?? 0);
  return list[seed % list.length];
}

// ---- Альбом: кто был в пруду. Старые записи уходят первыми.
function albumEntry(kind, { id, name, nameSeed, palette, born, at, from, to }) {
  const e = { id, name: cleanName(name), nameSeed: isSeed(nameSeed) ? nameSeed : seedFrom(id), palette, born, at, kind };
  if (from) e.from = cleanFrom(from);
  if (to) e.to = cleanFrom(to);
  return e;
}
const addAlbum = (fam, entry) => [...(fam.album ?? []), entry].slice(-ALBUM_MAX);
const partnerAlbumId = (p) => `p-${Math.floor(p.arrivedAt).toString(36)}`;

// ---- Обживающийся пруд: декор за фокус и съеденные вкладки (любое из условий).
export const DECOR = [
  { key: 'stones', focus: 1 },
  { key: 'reeds_more', eaten: 30 },
  { key: 'bloom', focus: 5 },
  { key: 'snail', eaten: 100 },
  { key: 'fish', focus: 12 },
  { key: 'dragonfly_house', eaten: 250 },
  { key: 'lantern', focus: 25 },
];
// фокус и награждённые задачи считаются вместе
const decorOpen = (d, s) => (d.focus != null && (s?.focusDone ?? 0) + (s?.todosRewarded ?? 0) >= d.focus)
  || (d.eaten != null && (s?.eaten ?? 0) >= d.eaten);
export function decorFor(s) {
  return DECOR.filter((d) => decorOpen(d, s)).map((d) => d.key);
}

export function broodStage(m, now = Date.now()) {
  const age = now - m.hatchedAt;
  if (age < GROW_AFTER) return 'tadpole';
  if (age < GROW_AFTER + LINGER - LEAVING) return 'froglet';
  if (age < GROW_AFTER + LINGER) return 'leaving';
  return 'gone';
}

// Гость на маленькой кувшинке (не из контракта, но удобно для рисования).
const GUEST_TADPOLE = 24 * 60 * 60 * 1000;

export function guestStage(g, now = Date.now()) {
  const age = now - g.born;
  if (age < GUEST_TADPOLE) return 'tadpole';   // как у основной лягушки: сутки головастиком
  if (age < GUEST_ADULT) return 'froglet';
  return 'adult';
}

export const canGift = (m, now = Date.now()) => ['froglet', 'leaving'].includes(broodStage(m, now));

// ---- чистка family при импорте и при чтении старых/битых состояний
const isPalette = (p) => PALETTES.includes(p);
function cleanFamily(raw, now = Date.now()) {
  const f = newFamily();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return f;
  const time = (v) => num(v) && v > 0 && v <= now + HOUR;   // метки из будущего — мусор
  const c = raw.care;
  if (c && typeof c === 'object') {
    if (typeof c.day === 'string' && /^\d{4}-\d\d-\d\d$/.test(c.day)) f.care.day = c.day;
    if (num(c.streak)) f.care.streak = Math.max(0, Math.min(1000, Math.floor(c.streak)));
  }
  const p = raw.partner;
  if (p && typeof p === 'object' && time(p.arrivedAt) && isPalette(p.palette)) {
    const from = cleanFrom(p.from);
    f.partner = { arrivedAt: p.arrivedAt, palette: p.palette, from: from || null };
    keepName(f.partner, p);
    if (typeof p.origin === 'string' && ID_RE.test(p.origin)) f.partner.origin = p.origin;
  }
  const cl = raw.clutch;
  if (f.partner && cl && typeof cl === 'object' && time(cl.laidAt) && num(cl.size)) {
    f.clutch = { laidAt: cl.laidAt, size: Math.max(3, Math.min(5, Math.floor(cl.size))) };
  }
  const seen = new Set();
  const uniq = (id) => typeof id === 'string' && ID_RE.test(id) && !seen.has(id) && seen.add(id);
  if (Array.isArray(raw.brood)) {
    for (const m of raw.brood.slice(0, 20)) {
      if (m && typeof m === 'object' && time(m.hatchedAt) && isPalette(m.palette) && uniq(m.id)) {
        f.brood.push(keepName({ id: m.id, hatchedAt: m.hatchedAt, palette: m.palette }, m));
      }
    }
  }
  if (Array.isArray(raw.guests)) {
    for (const g of raw.guests) {
      if (f.guests.length >= GUESTS_MAX) break;
      if (g && typeof g === 'object' && time(g.arrivedAt) && num(g.born) && g.born > 0 && isPalette(g.palette) && uniq(g.id)) {
        f.guests.push(keepName({ id: g.id, arrivedAt: g.arrivedAt, palette: g.palette, from: cleanFrom(g.from), born: Math.min(g.born, g.arrivedAt) }, g));
      }
    }
  }
  if (time(raw.lastClutchAt)) f.lastClutchAt = raw.lastClutchAt;
  for (const k of ['released', 'gifted']) if (num(raw[k])) f[k] = Math.max(0, Math.floor(raw[k]));
  if (Array.isArray(raw.acceptedIds)) {
    f.acceptedIds = [...new Set(raw.acceptedIds.filter((id) => typeof id === 'string' && ID_RE.test(id)))].slice(-ACCEPTED_MAX);
  }
  if (Array.isArray(raw.album)) {
    for (const e of raw.album.slice(-ALBUM_MAX)) {
      if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !ID_RE.test(e.id) || !ALBUM_KINDS.includes(e.kind)) continue;
      if (!isPalette(e.palette) || !time(e.at) || !num(e.born) || e.born <= 0) continue;
      f.album.push(albumEntry(e.kind, { ...e, born: Math.min(e.born, e.at) }));
    }
  }
  return f;
}

// name/nameSeed переносим, только если они есть и годные (недостающие выдаст familyTick).
function keepName(dst, src) {
  if (isSeed(src.nameSeed)) dst.nameSeed = src.nameSeed;
  const name = cleanName(src.name);
  if (name || 'nameSeed' in dst) dst.name = name;
  return dst;
}

// Миграция: старым членам семьи без nameSeed — детерминированное зерно.
function withSeed(m, seed) {
  if (isSeed(m.nameSeed) && typeof m.name === 'string') return m;
  return { ...m, name: typeof m.name === 'string' ? m.name : '', nameSeed: isSeed(m.nameSeed) ? m.nameSeed : seed };
}

// Пропущенные дни между проверками заботы.
function daysBetween(a, b) {
  const [ya, ma, da] = a.split('-').map(Number);
  const [yb, mb, db] = b.split('-').map(Number);
  return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / (24 * HOUR));
}

// Ближайшее событие семьи после текущего состояния (или null).
function nextEvent(s, fam, now) {
  let best = null;
  const take = (at, kind, extra) => { if (at <= now && (!best || at < best.at)) best = { at, kind, ...extra }; };
  if (fam.partner) {
    if (fam.clutch) take(fam.clutch.laidAt + HATCH_AFTER, 'hatch');
    else {
      const at = Math.max(fam.partner.arrivedAt + CLUTCH_AFTER, fam.lastClutchAt != null ? fam.lastClutchAt + CLUTCH_EVERY : -Infinity);
      take(at, 'lay');
    }
  } else if (stageFor(s, now) === 'adult') {
    // гость дорос — становится парой (раньше всех — самый старший)
    fam.guests.forEach((g, i) => {
      let at = Math.max(g.born + GUEST_ADULT, g.arrivedAt);
      if (stageFor(s, at) !== 'adult') at = now;   // сама лягушка выросла позже гостя
      take(at, 'pair', { i });
    });
  }
  fam.brood.forEach((m) => take(m.hatchedAt + GROW_AFTER + LINGER, 'leave', { id: m.id }));
  return best;
}

export function familyTick(s, now = Date.now()) {
  let fam = { ...newFamily(), ...(s.family && typeof s.family === 'object' ? s.family : {}) };
  fam = { ...fam, care: { ...newFamily().care, ...fam.care }, brood: [...(fam.brood ?? [])], guests: [...(fam.guests ?? [])],
    album: Array.isArray(fam.album) ? fam.album : [] };
  // 0. имена: старым без nameSeed — выдаём (до событий: уходящие уносят имя в альбом)
  fam.brood = fam.brood.map((m) => withSeed(m, seedFrom(m.id)));
  fam.guests = fam.guests.map((g) => withSeed(g, seedFrom(g.id)));
  if (fam.partner) fam.partner = withSeed(fam.partner, mix(fam.partner.arrivedAt));
  let out = s;
  const before = JSON.stringify(s.family);

  // 1. события по меткам времени, по порядку (ограничитель — на случай битых данных)
  for (let guard = 0; guard < 500; guard++) {
    const ev = nextEvent(s, fam, now);
    if (!ev) break;
    if (ev.kind === 'pair') {
      const g = fam.guests[ev.i];
      fam.guests.splice(ev.i, 1);
      // origin — id лягушонка, из которого выросла пара: письма несут его в lineage.partner
      fam.partner = { arrivedAt: ev.at, palette: g.palette, from: g.from || null, name: g.name, nameSeed: g.nameSeed, origin: g.id };
      fam.album = addAlbum(fam, albumEntry('partner', { ...g, at: ev.at }));
    } else if (ev.kind === 'lay') {
      fam.clutch = { laidAt: ev.at, size: 3 + (mix(ev.at) % 3) };
    } else if (ev.kind === 'hatch') {
      const { laidAt, size } = fam.clutch;
      const hatchedAt = laidAt + HATCH_AFTER;
      for (let i = 0; i < size; i++) {
        // половина в маму, половина в папу — как выпадет
        const palette = mix(laidAt + i * 7919) % 2 ? fam.partner.palette : 'green';
        const id = `${laidAt.toString(36)}-${i}`;
        fam.brood.push({ id, hatchedAt, palette, name: '', nameSeed: seedFrom(id) });
      }
      fam.clutch = null;
      fam.lastClutchAt = laidAt;
    } else if (ev.kind === 'leave') {
      const m = fam.brood.find((x) => x.id === ev.id);
      fam.brood = fam.brood.filter((x) => x !== m);
      fam.released += 1;
      fam.album = addAlbum(fam, albumEntry('released', { ...m, born: m.hatchedAt, at: ev.at }));
      out = withDay(out, now, dayKey(ev.at), (e) => { e.released += 1; });
    }
  }

  // 2. забота: раз в день, по текущим шкалам
  const today = dayKey(now);
  if (fam.care.day !== today) {
    const ok = s.mood >= CARE_MOOD && s.satiety >= CARE_SATIETY;
    const cont = fam.care.day && daysBetween(fam.care.day, today) === 1;
    fam.care = { day: today, streak: ok ? (cont ? fam.care.streak : 0) + 1 : 0 };
  }

  // 3. пара за заботу
  if (!fam.partner && fam.care.streak >= CARE_DAYS && stageFor(s, now) === 'adult') {
    fam.partner = { arrivedAt: now, palette: PARTNER_PALETTES[mix(now) % PARTNER_PALETTES.length], from: null, name: '', nameSeed: mix(now) };
    fam.album = addAlbum(fam, albumEntry('partner', { ...fam.partner, id: partnerAlbumId(fam.partner), born: now, at: now }));
  }

  if (JSON.stringify(fam) === before && out === s) return s;
  return { ...out, family: fam };
}

// ---- Подарки: FROG1.<base64url(JSON)>. Без криптографии — только форма и длина.
function b64urlEncode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(str) {
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

// name — необязательное (до 20): без него получатель выведет то же имя из id.
export function encodeGift({ id, palette, born, from, name }) {
  const o = { v: 1, id, palette, born, from: cleanFrom(from) };
  const n = cleanName(name);
  if (n) o.name = n;
  return GIFT_PREFIX + b64urlEncode(JSON.stringify(o));
}

export function decodeGift(code) {
  try {
    if (typeof code !== 'string') return null;
    code = code.trim();
    if (code.length > GIFT_MAX_LEN || !code.startsWith(GIFT_PREFIX)) return null;
    const body = code.slice(GIFT_PREFIX.length);
    if (!/^[A-Za-z0-9_-]+$/.test(body)) return null;
    const o = JSON.parse(b64urlDecode(body));
    if (!o || typeof o !== 'object' || Array.isArray(o) || o.v !== 1) return null;
    if (typeof o.id !== 'string' || !ID_RE.test(o.id)) return null;
    if (!isPalette(o.palette) || !num(o.born) || o.born <= 0) return null;
    if (o.from != null && typeof o.from !== 'string') return null;
    if (o.name != null && typeof o.name !== 'string') return null;
    return { v: 1, id: o.id, palette: o.palette, born: o.born, from: cleanFrom(o.from), name: cleanName(o.name) };
  } catch {
    return null;
  }
}

// Подарить лягушонка из своего выводка. { state, gift } или { state, error }.
// to — необязательное «кому» (только для альбома, в код не попадает).
export function giftFroglet(s, id, from, now = Date.now(), to = '') {
  const fam = s.family ?? newFamily();
  const m = (fam.brood ?? []).find((x) => x.id === id);
  if (!m || !canGift(m, now)) return { state: s, error: 'not_giftable' };
  const gift = encodeGift({ id: m.id, palette: m.palette, born: m.hatchedAt, from, name: m.name });
  const entry = albumEntry('gifted', { ...m, born: m.hatchedAt, at: now, to: cleanFrom(to) });
  const state = withDay({
    ...s,
    family: { ...fam, brood: fam.brood.filter((x) => x !== m), gifted: (fam.gifted ?? 0) + 1, album: addAlbum(fam, entry) },
  }, now, dayKey(now), (e) => { e.gifted += 1; });
  return { state, gift };
}

// Принять подарок. { state } или { state, error: 'invalid'|'full'|'duplicate' }.
export function acceptGift(s, code, now = Date.now()) {
  const g = decodeGift(code);
  if (!g) return { state: s, error: 'invalid' };
  const fam = { ...newFamily(), ...s.family };
  const known = [...(fam.acceptedIds ?? []), ...(fam.guests ?? []).map((x) => x.id)];
  if (known.includes(g.id)) return { state: s, error: 'duplicate' };
  if ((fam.guests ?? []).length >= GUESTS_MAX) return { state: s, error: 'full' };
  const guest = { id: g.id, arrivedAt: now, palette: g.palette, from: g.from, born: Math.min(g.born, now), name: g.name, nameSeed: seedFrom(g.id) };
  const entry = albumEntry('guest', { ...guest, at: now });
  return {
    state: {
      ...s,
      family: { ...fam, guests: [...(fam.guests ?? []), guest], acceptedIds: [...(fam.acceptedIds ?? []), g.id].slice(-ACCEPTED_MAX),
        album: addAlbum(fam, entry) },
    },
  };
}

// Семейные статусы — ниже всех забот, выше ok/happy.
function familyStatus(s, now) {
  const fam = s.family;
  if (!fam) return null;
  if ((fam.brood ?? []).some((m) => canGift(m, now))) return 'status_froglets';
  if (fam.partner && now - fam.partner.arrivedAt < PARTNER_NEW && now >= fam.partner.arrivedAt) return 'status_partner_new';
  if (fam.clutch) return 'status_eggs';
  if ((fam.brood ?? []).some((m) => broodStage(m, now) === 'tadpole')) return 'status_tadpoles';
  return null;
}

// ======================================================================
// ---- Дела (v0.6). Живут, пока не сделаны; сделанные видны до конца
// локального дня, потом их убирает todosTick. Награда — «большая муха».
// ======================================================================
export const TODO_MIN_AGE = 10 * 60 * 1000;     // моложе — сделано, но без награды
export const TODO_DAILY_REWARDS = 5;            // награждённых задач в день
export const TODO_TEXT_MAX = 120;
export const TODO_OPEN_MAX = 100;
export const TODO_STALE = 7 * 24 * HOUR;        // столько открыта — лягушка вздыхает
export const TODO_REWARD = { satiety: 8, mood: 5, energy: 2 };
const TODO_KEEP_MAX = 200;                      // открытые + сделанные сегодня (при импорте)
export const FLY_SCORE_MAX = 999;

// ---- v0.8 ФроггиМаркет: золотые мухи из «Мухобойки» → окрасы лягушки. Только косметика.
// GOLD_PER_GAME_MAX — больше за одно закрытие игры не засчитываем (за раунд выходит 1–4).
export const GOLD_PER_GAME_MAX = 40;
export const GOLD_MAX = 9999;
const shopItem = (key) => SHOP_SKINS.find((x) => x.key === key);
const ownedSkins = (s) => (Array.isArray(s.skins) ? s.skins.filter((k) => shopItem(k)) : []);
export const ownsSkin = (s, key) => key === 'green' || ownedSkins(s).includes(key);
function cleanMarket(raw) {
  const skins = [...new Set(Array.isArray(raw.skins) ? raw.skins.filter((k) => typeof k === 'string' && shopItem(k)) : [])];
  const palette = raw.palette === 'green' || skins.includes(raw.palette) ? raw.palette : 'green';
  const g = num(raw.goldFlies) ? Math.floor(raw.goldFlies) : 0;
  return { skins, palette, goldFlies: Math.max(0, Math.min(GOLD_MAX, g)) };
}

const isDay = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v);
const todosOf = (s) => (Array.isArray(s?.todos) ? s.todos : []);

function newTodoId(todos, now) {
  const base = Math.floor(now).toString(36);
  const ids = new Set(todos.map((x) => x.id));
  for (let i = 0; ; i++) {
    const id = `t${base}${i ? `-${i}` : ''}`;
    if (!ids.has(id)) return id;
  }
}

export const todoStale = (todo, now = Date.now()) =>
  !!todo && todo.doneAt == null && num(todo.createdAt) && now - todo.createdAt >= TODO_STALE;

export function todosSummary(s, now = Date.now()) {
  const today = dayKey(now);
  let open = 0;
  let doneToday = 0;
  for (const x of todosOf(s)) {
    if (x.doneAt == null) open++;
    else if (dayKey(x.doneAt) === today) doneToday++;
  }
  return { open, doneToday, total: open + doneToday };
}

// Все дела дня закрыты (хотя бы одно сделано сегодня и открытых нет) — кувшинка и радость, раз в день.
function bloomCheck(s, now) {
  const today = dayKey(now);
  if (s.bloomDay === today) return s;
  const { open, doneToday } = todosSummary(s, now);
  if (open > 0 || doneToday < 1) return s;
  return addStat({ ...s, bloomDay: today, reaction: 'happy' }, 'allDoneDays');
}

// В update: сделанные вчера и раньше — убрать; фокус кончился — забыть задачу.
export function todosTick(s, now = Date.now()) {
  const today = dayKey(now);
  const todos = todosOf(s);
  const keep = todos.filter((x) => x.doneAt == null || dayKey(x.doneAt) >= today);
  const dropTask = s.focusTask != null && !inFocus(s, now);
  if (keep.length === todos.length && Array.isArray(s.todos) && !dropTask) return s;
  return { ...s, todos: keep, ...(dropTask ? { focusTask: null } : {}) };
}

function cleanTodos(raw, now) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  let open = 0;
  for (const t of raw) {
    if (out.length >= TODO_KEEP_MAX) break;
    if (!t || typeof t !== 'object' || typeof t.id !== 'string' || !ID_RE.test(t.id) || seen.has(t.id)) continue;
    const text = cleanFrom(t.text, TODO_TEXT_MAX);
    if (!text || !num(t.createdAt) || t.createdAt <= 0) continue;
    const createdAt = Math.min(t.createdAt, now);
    const doneAt = num(t.doneAt) && t.doneAt > 0 ? Math.min(Math.max(t.doneAt, createdAt), now) : null;
    if (doneAt == null && open >= TODO_OPEN_MAX) continue;
    if (doneAt == null) open++;
    seen.add(t.id);
    out.push({ id: t.id, text, createdAt, doneAt, rewarded: t.rewarded === true });
  }
  return out;
}

function cleanStats(raw) {
  const st = newStats();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return st;
  for (const k of STAT_COUNTERS) if (num(raw[k])) st[k] = Math.max(0, Math.floor(raw[k]));
  for (const k of ['owlLast', 'earlyLast']) if (isDay(raw[k])) st[k] = raw[k];
  return st;
}

// ======================================================================
// ---- В гости к пруду друга: POND1.<base64url(JSON)>. Только форма и длина.
// ======================================================================
export const VISIT_PREFIX = 'POND1.';
export const VISIT_MAX_LEN = 1200;
const VISIT_KIDS_MAX = 5;
const STAGES = ['tadpole', 'froglet', 'adult'];
const KID_STAGES = ['tadpole', 'froglet'];
const HATS = [null, 'hat', 'crown'];
const COUNT_MAX = 1e7;

// lang — необязательный: имя пары без своего имени выводится из nameSeed на этом языке.
export function encodeVisit(s, now = Date.now(), lang = 'en') {
  return VISIT_PREFIX + b64urlEncode(JSON.stringify(visitSnapshot(s, now, lang)));
}

// Снимок пруда (тело визита без префикса) — общий для POND1 и письма POND2.
function visitSnapshot(s, now, lang) {
  const eaten = Math.max(0, Math.floor(s.eaten ?? 0));
  const has = (key) => eaten >= COSMETICS.find((c) => c.key === key).at;
  const fam = s.family ?? {};
  const p = fam.partner;
  const kids = (fam.brood ?? [])
    .map((m) => ({ palette: m.palette, stage: broodStage(m, now) }))
    .filter((k) => isPalette(k.palette) && k.stage !== 'gone')
    .map((k) => ({ palette: k.palette, stage: k.stage === 'tadpole' ? 'tadpole' : 'froglet' }))
    .slice(0, VISIT_KIDS_MAX);
  const o = {
    v: 1,
    name: cleanName(s.name),
    palette: isPalette(s.palette) ? s.palette : 'green',
    // окрас из ФроггиМаркета; старые версии поле не знают и покажут palette
    ...(isSkin(s.palette) && !isPalette(s.palette) ? { skin: s.palette } : {}),
    stage: stageFor(s, now),
    hat: has('crown') ? 'crown' : has('hat') ? 'hat' : null,
    glasses: has('glasses'),
    partner: p && isPalette(p.palette) ? { name: nameOf(p, lang), palette: p.palette } : null,
    kids,
    days: Math.max(0, Math.min(COUNT_MAX, Math.floor((now - (s.born ?? now)) / (24 * HOUR)))),
    eaten: Math.min(COUNT_MAX, eaten),
  };
  return o;
}

export function decodeVisit(code) {
  try {
    if (typeof code !== 'string') return null;
    code = code.trim();
    if (code.length > VISIT_MAX_LEN || !code.startsWith(VISIT_PREFIX)) return null;
    const body = code.slice(VISIT_PREFIX.length);
    if (!/^[A-Za-z0-9_-]+$/.test(body)) return null;
    return cleanVisit(JSON.parse(b64urlDecode(body)));
  } catch {
    return null;
  }
}

// Проверка и нормализация снимка пруда; null — мусор.
function cleanVisit(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o) || o.v !== 1) return null;
  if (typeof o.name !== 'string' || !isPalette(o.palette) || !STAGES.includes(o.stage)) return null;
  if (!HATS.includes(o.hat) || typeof o.glasses !== 'boolean') return null;
  const count = (v) => num(v) && v >= 0 && v <= COUNT_MAX;
  if (!count(o.days) || !count(o.eaten)) return null;
  let partner = null;
  if (o.partner !== null) {
    const p = o.partner;
    if (!p || typeof p !== 'object' || Array.isArray(p) || typeof p.name !== 'string' || !isPalette(p.palette)) return null;
    partner = { name: cleanName(p.name), palette: p.palette };
  }
  if (!Array.isArray(o.kids) || o.kids.length > VISIT_KIDS_MAX) return null;
  const kids = [];
  for (const k of o.kids) {
    if (!k || typeof k !== 'object' || !isPalette(k.palette) || !KID_STAGES.includes(k.stage)) return null;
    kids.push({ palette: k.palette, stage: k.stage });
  }
  return {
    v: 1, name: cleanName(o.name), palette: o.palette, stage: o.stage, hat: o.hat, glasses: o.glasses,
    ...(isSkin(o.skin) && !isPalette(o.skin) ? { skin: o.skin } : {}),
    partner, kids, days: Math.floor(o.days), eaten: Math.floor(o.eaten),
  };
}

// ======================================================================
// ---- Достижения. value(s, now) — текущий прогресс, goal — цель.
// Выставляет badgesTick (в update), никогда не снимаются.
// ======================================================================
function focusStreak(s, now) {
  let n = 0;
  while (n < 30 && (s.log?.[dayKey(now, n)]?.focus ?? 0) > 0) n++;
  return n;
}
const named = (s) => !!cleanName(s.name) || [s.family?.partner, ...(s.family?.brood ?? []), ...(s.family?.guests ?? [])]
  .some((m) => m && !!cleanName(m.name));

export const ACHIEVEMENTS = [
  { key: 'eaten_100', icon: '🍽️', goal: 100, value: (s) => s.eaten ?? 0 },
  { key: 'eaten_1000', icon: '🏆', goal: 1000, value: (s) => s.eaten ?? 0 },
  { key: 'flies_100', icon: '🪰', goal: 100, value: (s) => statsOf(s).flies },
  { key: 'focus_10', icon: '🎯', goal: 10, value: (s) => s.focusDone ?? 0 },
  { key: 'focus_week', icon: '📅', goal: 7, value: (s, now) => focusStreak(s, now) },
  { key: 'night_owl', icon: '🦉', goal: 5, value: (s) => statsOf(s).owlNights },
  { key: 'early_bird', icon: '🌅', goal: 5, value: (s) => statsOf(s).earlyDays },
  { key: 'partner', icon: '💞', goal: 1, value: (s) => (s.family?.partner ? 1 : 0) },
  { key: 'gifted_3', icon: '🎁', goal: 3, value: (s) => s.family?.gifted ?? 0 },
  { key: 'released_10', icon: '🌊', goal: 10, value: (s) => s.family?.released ?? 0 },
  { key: 'todos_50', icon: '✅', goal: 50, value: (s) => statsOf(s).todosDone },
  { key: 'all_done_7', icon: '🪷', goal: 7, value: (s) => statsOf(s).allDoneDays },
  { key: 'fly_record_30', icon: '⚡', goal: 30, value: (s) => s.flyBest ?? 0 },
  { key: 'birthday', icon: '🎂', goal: 1, value: (s, now) => (seasonFor(now, s).holiday === 'birthday' ? 1 : 0) },
  { key: 'zombie_slayer', icon: '🧟', goal: 50, value: (s) => statsOf(s).zombiesEaten },
  { key: 'names', icon: '🏷️', goal: 1, value: (s) => (named(s) ? 1 : 0) },
  // v0.7
  { key: 'letters_5', icon: '✉️', goal: 5, value: (s) => receivedOf(s).length },
  { key: 'shelf_6', icon: '🐚', goal: 6, value: (s) => receivedOf(s).filter((r) => r.souvenir).length },
  { key: 'lineage', icon: '🌳', goal: 1, value: (s) => (newsOf(s).some((n) => n.kind === 'lineage') ? 1 : 0) },
];

// Для UI: [{ key, icon, goal, value (≤ goal), at: ms|null }]
export function achievementProgress(s, now = Date.now()) {
  return ACHIEVEMENTS.map((a) => ({
    key: a.key, icon: a.icon, goal: a.goal,
    value: Math.min(a.goal, Math.max(0, Math.floor(a.value(s, now) || 0))),
    at: s.badges?.[a.key] ?? null,
  }));
}

// Учёт для night_owl / early_bird (раз в ночь/утро) — вызывается из badgesTick.
function trackStats(s, now) {
  let st = statsOf(s);
  const h = new Date(now).getHours();
  // не спит после 02:00 — ночь считается по дате вечера
  if (!s.asleep && h >= 2 && h < 6) {
    const night = dayKey(now, 1);
    if (st.owlLast !== night) st = { ...st, owlNights: st.owlNights + 1, owlLast: night };
  }
  // её трогали в 05:00–07:59
  const lt = s.lastTouch;
  if (num(lt) && lt <= now) {
    const lh = new Date(lt).getHours();
    const day = dayKey(lt);
    if (lh >= 5 && lh < 8 && st.earlyLast !== day && day >= dayKey(now, 1)) {
      st = { ...st, earlyDays: st.earlyDays + 1, earlyLast: day };
    }
  }
  return JSON.stringify(st) === JSON.stringify(s.stats) ? s : { ...s, stats: st };
}

export function badgesTick(s, now = Date.now()) {
  let out = trackStats(s, now);
  const badges = { ...(out.badges && typeof out.badges === 'object' ? out.badges : {}) };
  let fresh = null;
  for (const a of ACHIEVEMENTS) {
    if (badges[a.key]) continue;
    if ((a.value(out, now) || 0) >= a.goal) { badges[a.key] = now; fresh = a.key; }
  }
  if (!fresh) return out;
  return { ...out, badges, newBadge: fresh };
}

// ======================================================================
// ---- Почта пруда (v0.7): письмо POND2.<base64url(JSON)>. Только форма и длина,
// как у подарков и визитов. Письмо ничего не даёт статам: записка и сувенир — на полочку,
// фокусы друга — его лягушка дремлет рядом, родословная — весточки о подаренных лягушатах.
// ======================================================================
export const LETTER_PREFIX = 'POND2.';
export const LETTER_MAX_LEN = 2000;
export const NOTE_MAX = 80;
export const SOUVENIRS = ['shell', 'pebble', 'feather', 'acorn', 'bottle', 'clover'];  // порядок фиксирован
export const SHELF_MAX = 12;           // хранится; новая вкладка показывает последние 6
export const BUDDY_FOR = 2 * HOUR;     // столько дремлет лягушка друга
export const BUDDY_FRESH = 36 * HOUR;  // письмо старше — фокусы уже не «сегодняшние»
export const FOCUS_IN_LETTER_MAX = 50;
export const WANDER_TPL = 16;          // шаблонов весточек news_wander_1..16
export const RECEIVED_MAX = 100;
export const SEEN_MAX = 300;
export const NEWS_MAX = 100;
const LINEAGE_GUESTS_MAX = 3;
const KIDS_MAX = 1000;
const WANDER_WINDOW = 10;              // весточки шлют последние 10 ушедших лягушат
const WANDER_FIRST = 3 * 24 * HOUR;    // первая — через 3 дня после ухода
const WANDER_GAP = 12 * 24 * HOUR;     // дальше — каждые 12–20 дней
const WANDER_SPREAD = 8 * 24 * HOUR;
const WANDER_PER = 5;                  // не больше 5 на лягушонка
const WANDER_PER_TICK = 3;             // за один тик — не больше 3 (самые свежие)
const NEWS_STATUSES = ['guest', 'partner', 'parent'];
const NEWS_ID_RE = /^[A-Za-z0-9_-]{1,60}$/;

export function newMail() {
  return { received: [], seen: [], sent: 0 };
}
const receivedOf = (s) => (Array.isArray(s?.mail?.received) ? s.mail.received : []);
const newsOf = (s) => (Array.isArray(s?.news) ? s.news : []);
const mailOf = (s) => {
  const m = s?.mail && typeof s.mail === 'object' ? s.mail : {};
  return { received: Array.isArray(m.received) ? m.received : [], seen: Array.isArray(m.seen) ? m.seen : [], sent: num(m.sent) ? m.sent : 0 };
};
const buddyActive = (s, now) => !!s.buddy && typeof s.buddy === 'object' && num(s.buddy.until) && s.buddy.until > now;
const intIn = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

// Записка: без управляющих и bidi-символов, все пробелы/переводы строк — один пробел, ≤ NOTE_MAX code points.
export function cleanNote(v) {
  if (typeof v !== 'string') return '';
  const flat = v.replace(/\s+/g, ' ')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, '')
    .replace(/ {2,}/g, ' ').trim();
  return [...flat].slice(0, NOTE_MAX).join('').trim();
}

// Что письмо рассказывает о семье отправителя (для весточек о подаренных лягушатах).
function lineageOf(s, now) {
  const fam = s.family ?? {};
  const origin = fam.partner?.origin;
  const brood = { tadpoles: 0, froglets: 0 };
  for (const m of fam.brood ?? []) {
    if (!num(m?.hatchedAt)) continue;
    const st = broodStage(m, now);
    if (st === 'tadpole') brood.tadpoles++;
    else if (st !== 'gone') brood.froglets++;
  }
  return {
    partner: typeof origin === 'string' && ID_RE.test(origin) ? origin : null,
    guests: (fam.guests ?? []).map((g) => g?.id).filter((id) => typeof id === 'string' && ID_RE.test(id)).slice(0, LINEAGE_GUESTS_MAX),
    brood,
    eggs: !!fam.clutch,
  };
}

// Собрать письмо. opts: { note, souvenir, pond = true (приложить снимок пруда), focus = true (приложить фокусы дня, если есть) }.
export function encodeLetter(s, now = Date.now(), lang = 'en', opts = {}) {
  const o = {
    v: 2,
    at: Math.floor(now),
    from: cleanName(s.name),
    palette: isPalette(s.palette) ? s.palette : 'green',
  };
  const note = cleanNote(opts.note);
  if (note) o.note = note;
  if (SOUVENIRS.includes(opts.souvenir)) o.souvenir = opts.souvenir;
  o.visit = opts.pond === false ? null : visitSnapshot(s, now, lang);
  const n = Math.floor(s.log?.[dayKey(now)]?.focus ?? 0);
  o.focus = opts.focus !== false && n > 0 ? { n: Math.min(FOCUS_IN_LETTER_MAX, n), day: dayKey(now) } : null;
  o.lineage = lineageOf(s, now);
  return LETTER_PREFIX + b64urlEncode(JSON.stringify(o));
}

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

// Разобрать письмо; null — мусор. lid детерминирован от метки и содержимого:
// то же письмо, открытое повторно, ловится как duplicate.
export function decodeLetter(code) {
  try {
    if (typeof code !== 'string') return null;
    code = code.trim();
    if (code.length > LETTER_MAX_LEN || !code.startsWith(LETTER_PREFIX)) return null;
    const body = code.slice(LETTER_PREFIX.length);
    if (!/^[A-Za-z0-9_-]+$/.test(body)) return null;
    const o = JSON.parse(b64urlDecode(body));
    if (!isObj(o) || o.v !== 2) return null;
    if (!num(o.at) || o.at <= 0) return null;
    if (o.from != null && typeof o.from !== 'string') return null;
    if (!isPalette(o.palette)) return null;
    if (o.note != null && typeof o.note !== 'string') return null;
    // незнакомый сувенир (из будущих версий) — просто без сувенира; не строка — мусор
    if (o.souvenir != null && typeof o.souvenir !== 'string') return null;
    let visit = null;
    if (o.visit != null) {
      visit = cleanVisit(o.visit);
      if (!visit) return null;
    }
    let focus = null;
    if (o.focus != null) {
      if (!isObj(o.focus) || !intIn(o.focus.n, 1, FOCUS_IN_LETTER_MAX) || !isDay(o.focus.day)) return null;
      focus = { n: o.focus.n, day: o.focus.day };
    }
    const lineage = { partner: null, guests: [], brood: { tadpoles: 0, froglets: 0 }, eggs: false };
    if (o.lineage != null) {
      const l = o.lineage;
      if (!isObj(l)) return null;
      if (l.partner != null && (typeof l.partner !== 'string' || !ID_RE.test(l.partner))) return null;
      lineage.partner = l.partner ?? null;
      if (l.guests != null) {
        if (!Array.isArray(l.guests) || l.guests.length > LINEAGE_GUESTS_MAX) return null;
        if (!l.guests.every((id) => typeof id === 'string' && ID_RE.test(id))) return null;
        lineage.guests = [...new Set(l.guests)];
      }
      if (l.brood != null) {
        if (!isObj(l.brood)) return null;
        for (const k of ['tadpoles', 'froglets']) {
          if (l.brood[k] == null) continue;
          if (!intIn(l.brood[k], 0, KIDS_MAX)) return null;
          lineage.brood[k] = l.brood[k];
        }
      }
      if (l.eggs != null && typeof l.eggs !== 'boolean') return null;
      lineage.eggs = l.eggs === true;
    }
    return {
      v: 2,
      lid: `l${Math.floor(o.at).toString(36)}-${seedFrom(body).toString(36)}`,
      at: o.at,
      from: cleanName(o.from),
      palette: o.palette,
      note: cleanNote(o.note),
      souvenir: SOUVENIRS.includes(o.souvenir) ? o.souvenir : null,
      visit,
      focus,
      lineage,
    };
  } catch {
    return null;
  }
}

// Что за код вставили в поле «Открыть письмо или подарок».
export function codeKind(code) {
  if (decodeLetter(code)) return 'letter';
  if (decodeVisit(code)) return 'visit';
  if (decodeGift(code)) return 'gift';
  return null;
}

// Визит из pendingVisit.code: и POND1, и POND2 (снимок пруда в письме). null — визита нет.
export function visitFromCode(code) {
  return decodeVisit(code) ?? decodeLetter(code)?.visit ?? null;
}

// Весточки о подаренных лягушатах из родословной письма.
function lineageNews(s, letter, now) {
  const album = s.family?.album ?? [];
  const gifted = new Map(album.filter((e) => e?.kind === 'gifted').map((e) => [e.id, e]));
  const { partner, guests, brood, eggs } = letter.lineage;
  const kids = brood.tadpoles + brood.froglets;
  const news = [...newsOf(s)];
  const rank = (st) => NEWS_STATUSES.indexOf(st);
  const consider = (id, status) => {
    const e = gifted.get(id);
    if (!e) return;
    // та же новость повторно не добавляется; «пара» после «родителей» — тоже (это шаг назад)
    if (news.some((n) => n.kind === 'lineage' && n.who === id && rank(n.status) >= rank(status))) return;
    news.push({
      id: `${id}-${status}`, at: now, kind: 'lineage', who: id, name: e.name ?? '', nameSeed: e.nameSeed, palette: e.palette,
      status, friend: letter.from, kids, eggs,
    });
  };
  if (partner) consider(partner, kids > 0 || eggs ? 'parent' : 'partner');
  for (const id of guests) if (id !== partner) consider(id, 'guest');
  return news.length === newsOf(s).length ? s : { ...s, news: news.slice(-NEWS_MAX) };
}

// Открыть письмо. { state, letter } или { state, error: 'invalid' | 'duplicate' }. Статы не меняются.
export function openLetter(s, code, now = Date.now()) {
  const letter = decodeLetter(code);
  if (!letter) return { state: s, error: 'invalid' };
  const mail = mailOf(s);
  if (mail.seen.includes(letter.lid)) return { state: s, error: 'duplicate' };
  const entry = {
    lid: letter.lid, at: now, sentAt: letter.at, from: letter.from, palette: letter.palette,
    note: letter.note, souvenir: letter.souvenir, focusN: letter.focus?.n ?? 0,
  };
  let out = {
    ...s,
    mail: { ...mail, received: [...mail.received, entry].slice(-RECEIVED_MAX), seen: [...mail.seen, letter.lid].slice(-SEEN_MAX) },
  };
  if (letter.souvenir) {
    const shelf = Array.isArray(s.shelf) ? s.shelf : [];
    out.shelf = [...shelf, { kind: letter.souvenir, from: letter.from, at: now, lid: letter.lid }].slice(-SHELF_MAX);
  }
  if (letter.focus && Math.abs(now - letter.at) <= BUDDY_FRESH) {
    out.buddy = { name: letter.from, palette: letter.palette, n: letter.focus.n, until: now + BUDDY_FOR };
  }
  out = lineageNews(out, letter, now);
  return { state: out, letter };
}

// Расписание весточек ушедшего лягушонка: [{ k, at, tpl }], k = 1..WANDER_PER.
function wanderPlan(e) {
  const seed = seedFrom(e.id);
  const out = [];
  let t = e.at + WANDER_FIRST;
  for (let k = 1; k <= WANDER_PER; k++) {
    if (k > 1) t += WANDER_GAP + (mix(seed + k * 7919) % WANDER_SPREAD);
    out.push({ k, at: t, tpl: 1 + (mix(seed ^ (k * 104729)) % WANDER_TPL) });
  }
  return out;
}

// В update (после todosTick): весточки от ушедших в большой мир лягушат.
// Пропущенные за время отсутствия добавляются с их настоящим at, но не больше WANDER_PER_TICK самых свежих за раз;
// newsAt — граница уже разобранного, чтобы отброшенные не всплыли следующим тиком.
export function newsTick(s, now = Date.now()) {
  const from = num(s.newsAt) ? s.newsAt : -Infinity;
  const news = newsOf(s);
  const have = new Set(news.map((n) => n.id));
  const fresh = [];
  const left = (s.family?.album ?? []).filter((e) => e?.kind === 'released' && num(e.at) && typeof e.id === 'string').slice(-WANDER_WINDOW);
  for (const e of left) {
    for (const p of wanderPlan(e)) {
      const id = `${e.id}-w${p.k}`;
      if (p.at > from && p.at <= now && !have.has(id)) {
        fresh.push({ id, at: p.at, kind: 'wander', who: e.id, name: e.name ?? '', nameSeed: e.nameSeed, palette: e.palette, tpl: p.tpl });
      }
    }
  }
  if (!fresh.length) return s.newsAt === now ? s : { ...s, newsAt: now };
  fresh.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  const add = fresh.slice(-WANDER_PER_TICK);
  const all = [...news, ...add].sort((a, b) => a.at - b.at);
  return { ...s, news: all.slice(-NEWS_MAX), newsAt: now };
}

// Есть ли непрочитанные весточки (для UI).
export const unreadNews = (s) => newsOf(s).filter((n) => n.at > (num(s.newsSeenAt) ? s.newsSeenAt : 0));

Object.assign(actions, {
  // UI собрал письмо и показал/скопировал код
  letterSent(s) {
    const mail = mailOf(s);
    return { ...s, mail: { ...mail, sent: mail.sent + 1 } };
  },
  seenNews(s) {
    return { ...s, newsSeenAt: s.last };
  },
  // убрать сувенир с полочки (по at; lid — необязательное уточнение)
  removeSouvenir(s, { at, lid } = {}) {
    const shelf = Array.isArray(s.shelf) ? s.shelf : [];
    const i = shelf.findIndex((x) => x.at === at && (lid == null || x.lid === lid));
    if (i < 0) return s;
    return { ...s, shelf: shelf.filter((_, j) => j !== i) };
  },
});

// ---- чистка полей почты при импорте
function cleanPost(raw, now) {
  const time = (v) => num(v) && v > 0 && v <= now + HOUR;
  const lidOk = (v) => typeof v === 'string' && ID_RE.test(v);
  const mail = newMail();
  const m = isObj(raw.mail) ? raw.mail : {};
  if (Array.isArray(m.received)) {
    for (const r of m.received.slice(-RECEIVED_MAX)) {
      if (!isObj(r) || !lidOk(r.lid) || !time(r.at) || !num(r.sentAt) || r.sentAt <= 0 || !isPalette(r.palette)) continue;
      mail.received.push({
        lid: r.lid, at: r.at, sentAt: r.sentAt, from: cleanName(r.from), palette: r.palette, note: cleanNote(r.note),
        souvenir: SOUVENIRS.includes(r.souvenir) ? r.souvenir : null, focusN: intIn(r.focusN, 0, FOCUS_IN_LETTER_MAX) ? r.focusN : 0,
      });
    }
  }
  if (Array.isArray(m.seen)) mail.seen = [...new Set(m.seen.filter(lidOk))].slice(-SEEN_MAX);
  if (num(m.sent)) mail.sent = Math.max(0, Math.floor(m.sent));
  const shelf = [];
  if (Array.isArray(raw.shelf)) {
    for (const x of raw.shelf.slice(-SHELF_MAX)) {
      if (isObj(x) && SOUVENIRS.includes(x.kind) && time(x.at) && lidOk(x.lid)) shelf.push({ kind: x.kind, from: cleanName(x.from), at: x.at, lid: x.lid });
    }
  }
  let buddy = null;
  const b = raw.buddy;
  if (isObj(b) && isPalette(b.palette) && intIn(b.n, 1, FOCUS_IN_LETTER_MAX) && num(b.until) && b.until > now && b.until <= now + BUDDY_FOR) {
    buddy = { name: cleanName(b.name), palette: b.palette, n: b.n, until: b.until };
  }
  const news = [];
  const ids = new Set();
  if (Array.isArray(raw.news)) {
    for (const n of raw.news.slice(-NEWS_MAX)) {
      if (!isObj(n) || typeof n.id !== 'string' || !NEWS_ID_RE.test(n.id) || ids.has(n.id) || !time(n.at)) continue;
      if (!lidOk(n.who) || !isPalette(n.palette)) continue;
      const e = { id: n.id, at: n.at, kind: n.kind, who: n.who, name: cleanName(n.name), nameSeed: isSeed(n.nameSeed) ? n.nameSeed : seedFrom(n.who), palette: n.palette };
      if (n.kind === 'lineage') {
        if (!NEWS_STATUSES.includes(n.status)) continue;
        Object.assign(e, { status: n.status, friend: cleanName(n.friend), kids: intIn(n.kids, 0, KIDS_MAX * 2) ? n.kids : 0, eggs: n.eggs === true });
      } else if (n.kind === 'wander') {
        if (!intIn(n.tpl, 1, WANDER_TPL)) continue;
        e.tpl = n.tpl;
      } else continue;
      ids.add(n.id);
      news.push(e);
    }
  }
  const clampT = (v) => (num(v) && v >= 0 ? Math.min(v, now) : null);
  return { mail, shelf, buddy, news, newsSeenAt: clampT(raw.newsSeenAt) ?? 0, newsAt: clampT(raw.newsAt) };
}

// ======================================================================
// ---- v0.9 Дела: своя жизнь, пока тебя нет. Ничего не тикает в фоне —
// расписание вычисляется из времени (как семья): в каждом часе (по эпохе) с
// вероятностью ~70 % у лягушки есть одно дело на 10–30 минут. Ночью, во сне и в
// фокусе дел нет. Открытая новая вкладка = лягушка дома: дело, начатое до её
// открытия, заканчивается возвращением (errandBack, с находкой), а начатое при
// открытой вкладке — пропускается (errandSkip).
// ======================================================================
export const ERRAND_KINDS = ['dragonflies', 'shells', 'visit', 'clouds', 'dam', 'pearl', 'reeds'];
const MIN = 60 * 1000;
export const ERRAND_SLOT = HOUR;
export const ERRANDS_LOG = 20;
const ERRAND_BACKLOG = 24 * HOUR;   // дальше назад не разбираем (браузер был закрыт — лягушка спала)
// что можно найти в каком деле (сувениры полочки)
const ERRAND_FINDS = {
  dragonflies: ['feather', 'clover'], shells: ['shell', 'pebble'], visit: ['clover', 'acorn'],
  clouds: ['feather'], dam: ['acorn', 'pebble'], pearl: ['shell', 'bottle'], reeds: ['feather', 'clover'],
};
const ERRAND_FIND_CHANCE = 25;      // % — сувенир
const ERRAND_GOLD_CHANCE = 10;      // % — золотая муха в кошелёк

// Дело в часовом слоте (детерминированно) или null.
export function errandInSlot(slot) {
  const h = mix(slot * 2654435761 + 0x51ed);
  if (h % 100 < 30) return null;
  const start = slot * ERRAND_SLOT + (8 + ((h >>> 7) % 22)) * MIN;   // конец — не позже 59-й минуты
  const end = start + (10 + ((h >>> 13) % 21)) * MIN;
  let kind = ERRAND_KINDS[(h >>> 19) % ERRAND_KINDS.length];
  // зимой стрекоз нет — вместо них сходила в гости
  if (kind === 'dragonflies' && seasonFor(start).season === 'winter') kind = 'visit';
  const r = mix(h);
  const finds = ERRAND_FINDS[kind];
  const find = r % 100 < ERRAND_FIND_CHANCE ? finds[(r >>> 8) % finds.length] : null;
  const gold = (r >>> 16) % 100 < ERRAND_GOLD_CHANCE ? 1 : 0;
  return { id: `er-${slot.toString(36)}`, kind, start, end, find, gold };
}

// Может ли лягушка уйти по делу в момент t (по тому, что знаем сейчас).
const errandOk = (s, t) => !s.asleep && !inFocus(s, t) && !isNight(t) && new Date(t).getHours() < 23 && stageFor(s, t) !== 'tadpole';

// Дело, которое идёт прямо сейчас (не прерванное), или null.
export function currentErrand(s, now = Date.now()) {
  const e = errandInSlot(Math.floor(now / ERRAND_SLOT));
  if (!e || now < e.start || now >= e.end || s.errandCut === e.id || !errandOk(s, e.start)) return null;
  return e;
}

const errandsOf = (s) => (Array.isArray(s.errands) ? s.errands : []);

// Записать дело в журнал и выдать находку (один раз на id).
function settleErrand(s, e, at) {
  if (errandsOf(s).some((x) => x.id === e.id)) return s;
  const entry = { id: e.id, kind: e.kind, at, find: e.find, gold: e.gold };
  let out = { ...s, errands: [...errandsOf(s), entry].slice(-ERRANDS_LOG), mood: clamp((s.mood ?? 0) + 2) };
  if (e.find) out.shelf = [...(Array.isArray(s.shelf) ? s.shelf : []), { kind: e.find, from: '', at, lid: e.id }].slice(-SHELF_MAX);
  if (e.gold) out.goldFlies = Math.min(GOLD_MAX, Math.max(0, Math.floor(s.goldFlies ?? 0)) + e.gold);
  return out;
}

// Разобрать дела, закончившиеся с прошлого раза (зовёт фон в update).
export function errandsTick(s, now = Date.now()) {
  if (!num(s.errandsAt)) return { ...s, errandsAt: now };   // первый запуск — без задним числом
  const from = Math.max(s.errandsAt, now - ERRAND_BACKLOG);
  let out = s;
  for (let slot = Math.floor(from / ERRAND_SLOT) - 1; slot <= Math.floor(now / ERRAND_SLOT); slot++) {
    const e = errandInSlot(slot);
    if (!e || e.end <= from || e.end > now || e.id === s.errandCut || !errandOk(s, e.start)) continue;
    out = settleErrand(out, e, e.end);
  }
  return out.errandsAt === now ? out : { ...out, errandsAt: now };
}

// Журнал для новой вкладки: что произошло с прошлого показа.
export const unseenErrands = (s) => errandsOf(s).filter((e) => e.at > (num(s.errandsSeenAt) ? s.errandsSeenAt : 0));

function cleanErrands(raw, now) {
  const errands = [];
  const ids = new Set();
  if (Array.isArray(raw.errands)) {
    for (const e of raw.errands.slice(-ERRANDS_LOG)) {
      if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !ID_RE.test(e.id) || ids.has(e.id)) continue;
      if (!ERRAND_KINDS.includes(e.kind) || !num(e.at) || e.at <= 0) continue;
      ids.add(e.id);
      errands.push({ id: e.id, kind: e.kind, at: Math.min(e.at, now), find: SOUVENIRS.includes(e.find) ? e.find : null, gold: e.gold === 1 ? 1 : 0 });
    }
  }
  return {
    errands,
    errandsAt: num(raw.errandsAt) ? Math.min(raw.errandsAt, now) : null,
    errandCut: typeof raw.errandCut === 'string' && ID_RE.test(raw.errandCut) ? raw.errandCut : null,
    errandsSeenAt: num(raw.errandsSeenAt) ? Math.min(raw.errandsSeenAt, now) : 0,
  };
}

Object.assign(actions, {
  // открыли новую вкладку, а лягушка по делам: возвращается — с находкой
  errandBack(s) {
    const e = currentErrand(s, s.last);
    if (!e) return s;
    return { ...settleErrand(s, e, s.last), errandCut: e.id };
  },
  // дело началось при открытой вкладке — лягушка остаётся дома, без находки
  errandSkip(s) {
    const e = currentErrand(s, s.last);
    return e ? { ...s, errandCut: e.id } : s;
  },
  seenErrands(s) {
    return { ...s, errandsSeenAt: s.last };
  },
});
