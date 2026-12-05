import {
  newState, advance, actions, needsAttention, isNight, inFocus, nightCheck, isZombie, markSleep, importState,
  familyTick, giftFroglet, acceptGift, decodeGift, todosTick, badgesTick,
  newsTick, openLetter, decodeLetter, errandsTick, currentErrand,
} from './state.js';
import { drawFrog, faceFor, drawErrandBadge } from './frog.js';

// Сообщения из попапа/новой вкладки, которые можно вызвать (остальное — просто 'get').
const MESSAGES = ['feed', 'pet', 'toggleSleep', 'startFocus', 'stopFocus', 'eatFly', 'eatZombies', 'importState', 'giftFroglet', 'acceptGift', 'rename',
  'addTodo', 'toggleTodo', 'editTodo', 'removeTodo', 'focusTodo', 'gameScore', 'seenBadge',
  'openLetter', 'letterSent', 'seenNews', 'removeSouvenir', 'buySkin', 'wearSkin',
  'errandBack', 'errandSkip', 'seenErrands'];
// v0.6: действия с параметрами — получают сообщение целиком, ответ — новое состояние
const WITH_ARGS = ['addTodo', 'toggleTodo', 'editTodo', 'removeTodo', 'focusTodo', 'gameScore', 'seenBadge',
  'letterSent', 'seenNews', 'removeSouvenir', 'buySkin', 'wearSkin'];

// Все записи состояния идут через эту очередь, чтобы закрытие вкладки
// и клик в попапе не затёрли друг друга.
let queue = Promise.resolve();
function update(fn) {
  const run = queue.then(async () => {
    const { state } = await chrome.storage.local.get('state');
    const now = Date.now();
    // advance сам начисляет награду за истёкший фокус (один раз — focusUntil тут же обнуляется)
    // лягушки, заведённые до появления роста (у них ещё нет дневника), остаются взрослыми
    const legacy = state && !('log' in state);
    let s = advance({ ...newState(now), ...state, ...(legacy ? { grown: true } : {}) }, now);
    s.night = isNight(now);
    s = nightCheck(s, now);
    // семья: пропущенные события (икра, вылупление, уход лягушат) — по меткам времени
    s = familyTick(s, now);
    // дела: сделанные вчера — убрать, кончился фокус — забыть задачу
    s = todosTick(s, now);
    // весточки от ушедших в большой мир лягушат — по меткам времени
    s = newsTick(s, now);
    // дела: закончившиеся, пока никто не смотрел, — в журнал, с находками
    s = errandsTick(s, now);
    s = (await fn(s)) ?? s;
    // достижения: учёт ночей/утр и новые значки (после действия — оно тоже считается)
    s = badgesTick(s, now);
    await chrome.storage.local.set({ state: s });
    await syncFocusAlarms(s);
    await render(s);
    return s;
  });
  queue = run.catch(() => {});
  return run;
}

async function countTabs(s) {
  const tabs = await chrome.tabs.query({}); // без разрешения "tabs" адреса страниц не видны — и не нужны
  const now = Date.now();
  return { ...s, tabs: tabs.length, zombies: tabs.filter((t) => isZombie(t, now)).length };
}

// Вкладки, которые закрыли мы сами в eatZombies: onRemoved не должен считать их второй раз.
const eatenIds = new Set();

async function eatZombies(s, out) {
  const now = Date.now();
  const ids = (await chrome.tabs.query({})).filter((t) => isZombie(t, now)).map((t) => t.id);
  ids.forEach((id) => eatenIds.add(id)); // до remove: onRemoved может прийти раньше, чем resolve
  const res = await Promise.allSettled(ids.map((id) => chrome.tabs.remove(id)));
  let n = 0;
  res.forEach((r, i) => (r.status === 'fulfilled' ? n++ : eatenIds.delete(ids[i])));
  out.n = n;
  return countTabs(actions.eatZombies(s, n));
}

// Будильники фокуса: 'focus-end' — на конец, 'focus-tick' — раз в минуту для бейджа.
// Живут только пока идёт фокус.
// Не трогаем будильники без нужды: чистим только существующие, создаём только недостающие/сдвинувшиеся.
const clearIfSet = async (name) => { if (await chrome.alarms.get(name)) await chrome.alarms.clear(name); };
async function syncFocusAlarms(s) {
  const now = Date.now();
  if (!inFocus(s, now)) {
    await Promise.all(['focus-end', 'focus-tick', 'reproach-end'].map(clearIfSet));
    return;
  }
  const end = await chrome.alarms.get('focus-end');
  if (end?.scheduledTime !== s.focusUntil) chrome.alarms.create('focus-end', { when: s.focusUntil });
  if (!(await chrome.alarms.get('focus-tick'))) {
    // тики на границах минут обратного отсчёта, чтобы цифра на бейдже менялась вовремя
    const left = s.focusUntil - now;
    chrome.alarms.create('focus-tick', { when: now + (left % 60000 || 60000), periodInMinutes: 1 });
  }
  if (s.reproachUntil > now) {
    const r = await chrome.alarms.get('reproach-end');
    if (r?.scheduledTime !== s.reproachUntil) chrome.alarms.create('reproach-end', { when: s.reproachUntil });
  }
}

function iconData(face, size) {
  const c = new OffscreenCanvas(size, size);
  const ctx = c.getContext('2d');
  drawFrog(ctx, size, face);
  // по делам: значок дела в углу (стрекоза, ракушка, облако…)
  if (face.errand) { try { drawErrandBadge(ctx, size, face.errand); } catch { /* без значка */ } }
  return ctx.getImageData(0, 0, size, size);
}
// лицо для иконки: по делам — смотрит в сторону значка, довольная
function iconFace(s, now) {
  const face = faceFor(s, now);
  const e = currentErrand(s, now);
  return e ? { ...face, errand: e.kind, look: 0.8, lookY: -0.3, lid: 0.25, mouth: 0.6, brow: 0.2 } : face;
}

// Экономия батареи: иконку перерисовываем, только если лицо изменилось заметно.
// Плавные параметры квантуем (на 16/32 px разница в 0.02 не видна) — рисуем то же, что в ключе.
const QUANT = 50;
function quantFace(face) {
  const q = {};
  for (const [k, v] of Object.entries(face)) q[k] = typeof v === 'number' ? Math.round(v * QUANT) / QUANT : v;
  return q;
}
let faceKey = null;
async function setFace(face) {
  const q = quantFace(face);
  const key = JSON.stringify(q);
  if (key === faceKey) return;
  faceKey = key;
  try {
    await chrome.action.setIcon({ imageData: { 16: iconData(q, 16), 32: iconData(q, 32) } });
  } catch (e) {
    faceKey = null;   // не вышло — в следующий раз попробуем снова
    throw e;
  }
}
let badgeKey = null;
async function setBadge(text, color) {
  const key = `${text}|${color}`;
  if (key === badgeKey) return;
  badgeKey = key;
  try {
    await chrome.action.setBadgeText({ text });
    await chrome.action.setBadgeBackgroundColor({ color });
  } catch (e) {
    badgeKey = null;
    throw e;
  }
}

// Иконку рисует либо render, либо анимация языка — не оба сразу.
let latest = null;      // последнее записанное состояние
let animating = false;

async function render(s) {
  latest = s;
  const now = Date.now();
  if (!animating) await setFace(iconFace(s, now));
  let text = '';
  let color = '#c0392b';
  if (inFocus(s, now)) {
    text = String(Math.ceil((s.focusUntil - now) / 60000));
    color = '#4f7a3a';
  } else if (s.asleep) {
    text = 'z';
    color = '#5b6b8c';
  } else if (needsAttention(s)) {
    text = '!';
  }
  await setBadge(text, color);
}

const TONGUE_FRAMES = 8;
const TONGUE_MS = 500;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Язык на иконке: 0→1→0. Пачка закрытий — одна анимация, остальные пропускаем.
async function tongue() {
  if (animating || !latest) return;
  animating = true;
  try {
    for (let i = 0; i <= TONGUE_FRAMES; i++) {
      const p = 1 - Math.abs(1 - (2 * i) / TONGUE_FRAMES);
      await setFace({ ...iconFace(latest, Date.now()), tongue: p });
      if (i < TONGUE_FRAMES) await wait(TONGUE_MS / TONGUE_FRAMES);
    }
  } finally {
    animating = false;
    // финальный кадр — обычное лицо из актуального состояния
    await setFace(iconFace(latest, Date.now())).catch(() => {});
  }
}

// 'tick' раз в 5 минут — пересоздаём, только если его нет (или период другой)
async function ensureTick() {
  const a = await chrome.alarms.get('tick');
  if (a?.periodInMinutes !== 5) chrome.alarms.create('tick', { periodInMinutes: 5 });
}
chrome.runtime.onInstalled.addListener(() => {
  ensureTick();
  chrome.idle.setDetectionInterval(15 * 60);
  update(countTabs);
});
chrome.runtime.onStartup.addListener(() => { ensureTick(); update(countTabs); });
// tick, focus-end, focus-tick, reproach-end: всё нужное делает update
// (завершение фокуса — внутри advance, бейдж и лицо — в render)
chrome.alarms.onAlarm.addListener(() => update(countTabs));

chrome.tabs.onCreated.addListener(() => update(async (s) => countTabs(actions.tabOpened(s))));
chrome.tabs.onRemoved.addListener((id, info) => {
  // уже засчитана в eatZombies
  if (eatenIds.delete(id)) return update(countTabs);
  // закрытие целого окна или браузера — не «еда»
  if (info.isWindowClosing) return update(countTabs);
  update(async (s) => countTabs(actions.eatTab(s))).then(tongue, () => {});
});

// заблокировал экран — лягушка ложится спать, вернулся — просыпается
chrome.idle.onStateChanged.addListener((st) => {
  update((s) => {
    if (st === 'locked' && !s.asleep) return markSleep({ ...s, asleep: true, autoSleep: true }, s.last);
    if (st === 'active' && s.autoSleep === true) return { ...s, asleep: false, autoSleep: false };
  });
});

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  const type = MESSAGES.includes(msg?.type) ? msg.type : 'get';
  if (type === 'importState') {
    // проверяем до очереди: мусор не трогает состояние
    if (!importState(msg.state)) {
      reply({ error: 'invalid' });
      return false;
    }
    update(() => {
      const now = Date.now();
      return countTabs(familyTick(importState(msg.state, now), now));
    }).then(reply, () => reply({ error: 'invalid' }));
    return true;
  }
  // подарки отвечают объектом { state, gift } / { state } / { error }, а не голым состоянием
  if (type === 'giftFroglet' || type === 'acceptGift') {
    if (type === 'acceptGift' && !decodeGift(msg.code)) {
      reply({ error: 'invalid' }); // мусор — до очереди, состояние не трогаем
      return false;
    }
    const out = {};
    update((s) => {
      const r = type === 'giftFroglet'
        ? giftFroglet(s, msg.id, msg.from, s.last, msg.to)
        : acceptGift(s, msg.code, s.last);
      Object.assign(out, r);
      return r.state;
    }).then(
      (state) => reply(out.error ? { error: out.error } : type === 'giftFroglet' ? { state, gift: out.gift } : { state }),
      () => reply({ error: 'failed' }),
    );
    return true;
  }
  // письмо: { state, letter } или { error: 'invalid' | 'duplicate' }
  if (type === 'openLetter') {
    if (!decodeLetter(msg.code)) {
      reply({ error: 'invalid' }); // мусор — до очереди, состояние не трогаем
      return false;
    }
    const out = {};
    update((s) => {
      const r = openLetter(s, msg.code, s.last);
      Object.assign(out, r);
      return r.state;
    }).then(
      (state) => reply(out.error ? { error: out.error } : { state, letter: out.letter }),
      () => reply({ error: 'failed' }),
    );
    return true;
  }
  if (type === 'eatZombies') {
    const out = { n: 0 };
    update((s) => eatZombies(s, out)).then((s) => {
      reply(s);
      if (out.n > 0) tongue(); // одна анимация на всю пачку
    });
    return true;
  }
  if (WITH_ARGS.includes(type)) {
    update((s) => actions[type](s, msg)).then(reply, () => reply({ error: 'failed' }));
    return true;
  }
  if (type === 'rename') {
    update((s) => actions.rename(s, msg.name)).then(reply);
    return true;
  }
  const act = type === 'get' ? null : actions[type];
  update((s) => (act ? act(s) : countTabs(s))).then(reply);
  return true; // ответ асинхронный
});
