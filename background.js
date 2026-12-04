import { newState, advance, actions, needsAttention, isNight, inFocus, nightCheck } from './state.js';
import { drawFrog, faceFor } from './frog.js';

// Сообщения из попапа/новой вкладки, которые можно вызвать (остальное — просто 'get').
const MESSAGES = ['feed', 'pet', 'toggleSleep', 'startFocus', 'stopFocus', 'eatFly'];

// Все записи состояния идут через эту очередь, чтобы закрытие вкладки
// и клик в попапе не затёрли друг друга.
let queue = Promise.resolve();
function update(fn) {
  const run = queue.then(async () => {
    const { state } = await chrome.storage.local.get('state');
    const now = Date.now();
    // advance сам начисляет награду за истёкший фокус (один раз — focusUntil тут же обнуляется)
    let s = advance({ ...newState(now), ...state }, now);
    s.night = isNight(now);
    s = nightCheck(s, now);
    s = (await fn(s)) ?? s;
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
  return { ...s, tabs: tabs.length };
}

// Будильники фокуса: 'focus-end' — на конец, 'focus-tick' — раз в минуту для бейджа.
// Живут только пока идёт фокус.
async function syncFocusAlarms(s) {
  const now = Date.now();
  if (!inFocus(s, now)) {
    await Promise.all(['focus-end', 'focus-tick', 'reproach-end'].map((n) => chrome.alarms.clear(n)));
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
  return ctx.getImageData(0, 0, size, size);
}

const setFace = (face) =>
  chrome.action.setIcon({ imageData: { 16: iconData(face, 16), 32: iconData(face, 32) } });

// Иконку рисует либо render, либо анимация языка — не оба сразу.
let latest = null;      // последнее записанное состояние
let animating = false;

async function render(s) {
  latest = s;
  const now = Date.now();
  if (!animating) await setFace(faceFor(s, now));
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
  await chrome.action.setBadgeText({ text });
  await chrome.action.setBadgeBackgroundColor({ color });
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
      await setFace({ ...faceFor(latest, Date.now()), tongue: p });
      if (i < TONGUE_FRAMES) await wait(TONGUE_MS / TONGUE_FRAMES);
    }
  } finally {
    animating = false;
    // финальный кадр — обычное лицо из актуального состояния
    await setFace(faceFor(latest, Date.now())).catch(() => {});
  }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('tick', { periodInMinutes: 5 });
  chrome.idle.setDetectionInterval(15 * 60);
  update(countTabs);
});
chrome.runtime.onStartup.addListener(() => update(countTabs));
// tick, focus-end, focus-tick, reproach-end: всё нужное делает update
// (завершение фокуса — внутри advance, бейдж и лицо — в render)
chrome.alarms.onAlarm.addListener(() => update(countTabs));

chrome.tabs.onCreated.addListener(() => update(async (s) => countTabs(actions.tabOpened(s))));
chrome.tabs.onRemoved.addListener((_id, info) => {
  // закрытие целого окна или браузера — не «еда»
  if (info.isWindowClosing) return update(countTabs);
  update(async (s) => countTabs(actions.eatTab(s))).then(tongue, () => {});
});

// заблокировал экран — лягушка ложится спать, вернулся — просыпается
chrome.idle.onStateChanged.addListener((st) => {
  update((s) => {
    if (st === 'locked' && !s.asleep) return { ...s, asleep: true, autoSleep: true };
    if (st === 'active' && s.autoSleep === true) return { ...s, asleep: false, autoSleep: false };
  });
});

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  const act = MESSAGES.includes(msg?.type) ? actions[msg.type] : null;
  update((s) => (act ? act(s) : countTabs(s))).then(reply);
  return true; // ответ асинхронный
});
