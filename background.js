import { newState, advance, actions, needsAttention } from './state.js';
import { drawFrog, faceFor } from './frog.js';

// Все записи состояния идут через эту очередь, чтобы закрытие вкладки
// и клик в попапе не затёрли друг друга.
let queue = Promise.resolve();
function update(fn) {
  const run = queue.then(async () => {
    const { state } = await chrome.storage.local.get('state');
    let s = advance(state ?? newState());
    s = (await fn(s)) ?? s;
    await chrome.storage.local.set({ state: s });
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

function iconData(s, size) {
  const c = new OffscreenCanvas(size, size);
  const ctx = c.getContext('2d');
  drawFrog(ctx, size, faceFor(s));
  return ctx.getImageData(0, 0, size, size);
}

async function render(s) {
  await chrome.action.setIcon({ imageData: { 16: iconData(s, 16), 32: iconData(s, 32) } });
  const alert = needsAttention(s);
  await chrome.action.setBadgeText({ text: s.asleep ? 'z' : alert ? '!' : '' });
  await chrome.action.setBadgeBackgroundColor({ color: s.asleep ? '#5b6b8c' : '#c0392b' });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('tick', { periodInMinutes: 5 });
  chrome.idle.setDetectionInterval(15 * 60);
  update(countTabs);
});
chrome.runtime.onStartup.addListener(() => update(countTabs));
chrome.alarms.onAlarm.addListener(() => update(countTabs));

chrome.tabs.onCreated.addListener(() => update(countTabs));
chrome.tabs.onRemoved.addListener((_id, info) => {
  // закрытие целого окна или браузера — не «еда»
  update(async (s) => countTabs(info.isWindowClosing ? s : actions.eatTab(s)));
});

// заблокировал экран — лягушка ложится спать, вернулся — просыпается
chrome.idle.onStateChanged.addListener((st) => {
  update((s) => {
    if (st === 'locked' && !s.asleep) return { ...s, asleep: true, autoSleep: true };
    if (st === 'active' && s.autoSleep) return { ...s, asleep: false, autoSleep: false };
  });
});

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  const act = actions[msg.type];
  update((s) => (act ? act(s) : countTabs(s))).then(reply);
  return true; // ответ асинхронный
});
