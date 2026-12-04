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
  };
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
  return {
    ...s,
    focusUntil: null,
    reproachUntil: null,
    focusDone: (s.focusDone ?? 0) + 1,
    focusDoneAt: now,
    mood: clamp(s.mood + FOCUS_REWARD),
  };
}

export const inFocus = (s, now = Date.now()) => !!s.focusUntil && s.focusUntil > now;

// Ночью засыпает сама (если не в фокусе и её давно не трогали), утром сама просыпается.
// autoSleep: true — уснула от блокировки экрана, 'night' — от ночи.
export function nightCheck(s, now = Date.now()) {
  if (isNight(now)) {
    if (!s.asleep && !inFocus(s, now) && now - (s.lastTouch ?? 0) > NIGHT_GRACE) {
      return { ...s, asleep: true, autoSleep: 'night' };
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
    return touched({
      ...s,
      mood: clamp(s.mood + gain),
      energy: clamp(s.energy - 2),
      lastPet: s.last,
      petStreak: streak,
      reaction: annoyed ? 'annoyed' : gain >= 5 ? 'happy' : 'meh',
    });
  },
  toggleSleep(s) {
    return touched({ ...s, asleep: !s.asleep, autoSleep: false });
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
    return touched({ ...s, satiety: clamp(s.satiety + 6), mood: clamp(s.mood + 2), energy: clamp(s.energy + 3) });
  },
  // закрыли вкладку — лягушка её съела
  eatTab(s) {
    return { ...s, eaten: s.eaten + 1, satiety: clamp(s.satiety + 3), mood: clamp(s.mood + 1) };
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
  if (s.energy < 25) return 'status_tired';
  if (s.mood < 30) return 'status_sad';
  if (s.mood > 80 && s.satiety > 60) return 'status_happy';
  return 'status_ok';
}

export function needsAttention(s) {
  return !s.asleep && (s.satiety < 25 || s.mood < 25 || s.energy < 15);
}
