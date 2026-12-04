// Заглушки chrome.* и OffscreenCanvas для тестов background.js в node.
// background.js регистрирует слушателей при импорте и держит кэши на уровне модуля,
// поэтому один test-файл = один импорт background (node --test запускает файлы в отдельных процессах).

const noop = () => {};

// 2D-контекст, на котором можно «рисовать» что угодно
export const ctxStub = new Proxy({}, {
  get: (_, k) => {
    if (k === 'getImageData') return () => ({});
    if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => ({ addColorStop: noop });
    if (k === 'measureText') return () => ({ width: 10 });
    return noop;
  },
  set: () => true,
});

export function installCanvasStub() {
  globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return ctxStub; } };
}

// Фиксированные часы: Date.now() = start + реально прошедшее время.
// Так тест не зависит ни от времени суток (ночь, день рождения), ни от смены даты посреди прогона.
export function freezeClock(start) {
  const real = Date.now;
  const t0 = real();
  Date.now = () => start + (real() - t0);
  return () => { Date.now = real; };
}

/**
 * Ставит globalThis.chrome. Возвращает окружение:
 *   store — chrome.storage.local, L — слушатели по имени (msg, removed, created, alarm, inst, start, idle),
 *   calls — счётчики setIcon/setBadgeText/…, alarms — Map созданных будильников,
 *   tabs — текущие вкладки (можно менять), send(msg) — сообщение в background, ответ — Promise,
 *   loadBackground() — импорт background.js.
 */
export function installChromeStub({ tabs = [{ id: 1, active: true }], state } = {}) {
  installCanvasStub();
  const store = state === undefined ? {} : { state };
  const L = {};
  const calls = { setIcon: 0, badgeText: 0, badgeColor: 0, create: [], clear: [] };
  const alarms = new Map();
  const env = { store, L, calls, alarms, tabs: tabs.map((t) => ({ ...t })) };
  const on = (name) => ({ addListener: (f) => { L[name] = f; } });
  globalThis.chrome = {
    storage: { local: {
      get: async () => ({ state: store.state }),
      set: async (o) => { Object.assign(store, o); },
    } },
    alarms: {
      clear: async (n) => { calls.clear.push(n); alarms.delete(n); return true; },
      get: async (n) => alarms.get(n) ?? null,
      create: (n, o = {}) => { calls.create.push(n); alarms.set(n, { name: n, scheduledTime: o.when, periodInMinutes: o.periodInMinutes }); },
      onAlarm: on('alarm'),
    },
    action: {
      setIcon: async () => { calls.setIcon++; },
      setBadgeText: async () => { calls.badgeText++; },
      setBadgeBackgroundColor: async () => { calls.badgeColor++; },
    },
    idle: { setDetectionInterval: noop, onStateChanged: on('idle') },
    runtime: { onInstalled: on('inst'), onStartup: on('start'), onMessage: on('msg') },
    tabs: {
      query: async () => env.tabs.map((t) => ({ ...t })),
      // как в Chrome: после remove приходит onRemoved
      remove: async (id) => {
        env.tabs = env.tabs.filter((t) => t.id !== id);
        setTimeout(() => L.removed?.(id, { isWindowClosing: false }), 0);
      },
      onCreated: on('created'),
      onRemoved: on('removed'),
    },
  };
  env.send = (msg) => new Promise((resolve) => { L.msg(msg, {}, resolve); });
  env.loadBackground = () => import('../../background.js');
  return env;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
