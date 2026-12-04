// Состояние питомца. Ничего не тикает в фоне: храним метку времени
// и при каждом обращении пересчитываем, сколько «прожито» с прошлого раза.
// Так устроен MV3 (service worker засыпает), и так же работал оригинальный тамагочи.

const HOUR = 60 * 60 * 1000;

// изменение шкал в час
const RATES = {
  awake: { satiety: -5, mood: -3, energy: -4 },
  asleep: { satiety: -2, mood: 0, energy: +20 },
};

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
  };
}

export function advance(s, now = Date.now()) {
  const dt = Math.max(0, now - s.last);
  const h = dt / HOUR;
  const r = s.asleep ? RATES.asleep : RATES.awake;
  const extraTabs = Math.max(0, s.tabs - TAB_LIMIT);
  const floor = dt > AWAY_AFTER ? AWAY_FLOOR : FLOOR;
  const decay = (v, rate) => {
    const next = v + rate * h;
    return rate < 0 ? Math.max(Math.min(v, floor), next) : clamp(next);
  };
  return {
    ...s,
    satiety: decay(s.satiety, r.satiety),
    energy: decay(s.energy, r.energy),
    mood: decay(s.mood, r.mood - extraTabs * TAB_PENALTY),
    last: now,
  };
}

export const actions = {
  feed(s) {
    if (s.asleep) return s;
    const overfed = s.satiety > 90;
    return { ...s, satiety: clamp(s.satiety + 20), mood: clamp(s.mood + (overfed ? -6 : 4)) };
  },
  // Подряд (чаще раза в PET_WINDOW) каждое поглаживание даёт вдвое меньше,
  // а после PET_ANNOYED подряд лягушка начинает злиться.
  pet(s) {
    if (s.asleep) return s;
    const streak = s.last - (s.lastPet ?? 0) < PET_WINDOW ? (s.petStreak ?? 0) + 1 : 0;
    const annoyed = streak >= PET_ANNOYED;
    const gain = annoyed ? -4 : Math.round(10 / 2 ** streak);
    return {
      ...s,
      mood: clamp(s.mood + gain),
      energy: clamp(s.energy - 2),
      lastPet: s.last,
      petStreak: streak,
      reaction: annoyed ? 'annoyed' : gain >= 5 ? 'happy' : 'meh',
    };
  },
  toggleSleep(s) {
    return { ...s, asleep: !s.asleep, autoSleep: false };
  },
  // закрыли вкладку — лягушка её съела
  eatTab(s) {
    return { ...s, eaten: s.eaten + 1, satiety: clamp(s.satiety + 3), mood: clamp(s.mood + 1) };
  },
};

// Какую фразу показать (ключ из _locales).
export function statusKey(s) {
  if (s.asleep) return 'status_sleeping';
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
