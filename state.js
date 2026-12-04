// Состояние питомца. Ничего не тикает в фоне: храним метку времени
// и при каждом обращении пересчитываем, сколько «прожито» с прошлого раза.
// Так устроен MV3 (service worker засыпает), и так же работал оригинальный тамагочи.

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
  };
}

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
const emptyDay = () => ({ eaten: 0, flies: 0, focus: 0, petted: 0, sleptAt: null });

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
  const sum = { days: 7, eaten: 0, flies: 0, focus: 0, petted: 0, typicalSleep: null, best: null };
  const sleeps = [];
  for (let i = 0; i < 7; i++) {
    const date = dayKey(now, i);
    const e = s.log?.[date];
    if (!e) continue;
    for (const f of ['eaten', 'flies', 'focus', 'petted']) sum[f] += e[f] || 0;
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
    if (k === 'log') continue;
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
  // дневник: только записи вида YYYY-MM-DD с числами
  if (raw.log && typeof raw.log === 'object' && !Array.isArray(raw.log)) {
    for (const [k, e] of Object.entries(raw.log)) {
      if (!/^\d{4}-\d\d-\d\d$/.test(k) || !e || typeof e !== 'object') continue;
      const d = emptyDay();
      for (const f of ['eaten', 'flies', 'focus', 'petted']) if (num(e[f])) d[f] = Math.max(0, Math.floor(e[f]));
      if (/^\d\d:\d\d$/.test(e.sleptAt ?? '')) d.sleptAt = e.sleptAt;
      s.log[k] = d;
    }
    s.log = trimLog(s.log, now);
  }
  return { ...s, last: now, focusUntil: null, reproachUntil: null, reaction: null };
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
    return touched({ ...s, asleep: false, autoSleep: false, focusUntil: s.last + FOCUS_LEN, reproachUntil: null });
  },
  // сдался раньше — без награды
  stopFocus(s) {
    return { ...s, focusUntil: null, reproachUntil: null };
  },
  // открыли новую вкладку посреди фокуса — укоризненный взгляд, фокус идёт дальше
  tabOpened(s) {
    return inFocus(s, s.last) ? { ...s, reproachUntil: s.last + REPROACH_LEN } : s;
  },
  // поймала муху на новой вкладке: немного еды и бодрости
  eatFly(s) {
    if (s.asleep) return s;
    return bump(touched({ ...s, satiety: clamp(s.satiety + 6), mood: clamp(s.mood + 2), energy: clamp(s.energy + 3) }), 'flies');
  },
  // закрыли вкладку — лягушка её съела
  eatTab(s) {
    return bump({ ...s, eaten: s.eaten + 1, satiety: clamp(s.satiety + 3), mood: clamp(s.mood + 1) }, 'eaten');
  },
  // съела n вкладок-зомби разом (закрывает их background)
  eatZombies(s, n = 0) {
    if (!(n > 0)) return { ...s, reaction: null };
    return bump({
      ...s,
      eaten: s.eaten + n,
      satiety: clamp(s.satiety + 5 * n),
      mood: clamp(s.mood + 3 * n),
      zombies: Math.max(0, (s.zombies ?? 0) - n),
      reaction: 'happy',
    }, 'eaten', n);
  },
};

// Какую фразу показать (ключ из _locales).
export function statusKey(s, now = Date.now()) {
  if (s.asleep) return 'status_sleeping';
  if (s.reproachUntil && s.reproachUntil > now) return 'status_reproach';
  if (inFocus(s, now)) return 'status_focus';
  if (s.focusDoneAt && now - s.focusDoneAt < FOCUS_DONE_SHOW && now >= s.focusDoneAt) return 'status_focus_done';
  if (s.night && new Date(now).getHours() >= 2) return 'status_night';
  if (s.satiety < 25) return 'status_hungry';
  if (s.tabs > TAB_LIMIT) return 'status_tabs';
  if (s.zombies > 0) return 'status_zombies';
  if (s.energy < 25) return 'status_tired';
  if (s.mood < 30) return 'status_sad';
  if (s.mood > 80 && s.satiety > 60) return 'status_happy';
  return 'status_ok';
}

export function needsAttention(s) {
  return !s.asleep && (s.satiety < 25 || s.mood < 25 || s.energy < 15);
}
