// background.js: вкладки-зомби, съеденные вкладки, импорт (под заглушками chrome.*).
import test from 'node:test';
import assert from 'node:assert/strict';
import { installChromeStub, freezeClock, sleep } from './helpers/chrome-stub.mjs';
import { at } from './helpers/time.mjs';

const NOW = at(2026, 12, 9, 12);
freezeClock(NOW);
const old = NOW - 9e8; // > 3 дней
const env = installChromeStub({ tabs: [
  { id: 1, active: true, lastAccessed: old },
  { id: 2, active: false, lastAccessed: old },
  { id: 3, active: false, lastAccessed: old },
  { id: 4, active: false, pinned: true, lastAccessed: old },
  { id: 5, active: false, lastAccessed: NOW - 1000 },
] });
await env.loadBackground();
const { send, store, L } = env;

test('зомби считаются, eatZombies закрывает их один раз', async () => {
  let s = await send({ type: 'get' });
  assert.equal(s.zombies, 2); assert.equal(s.tabs, 5);
  const e0 = s.eaten;
  s = await send({ type: 'eatZombies' });
  assert.equal(s.eaten, e0 + 2); assert.equal(s.zombies, 0); assert.equal(s.tabs, 3); assert.equal(s.reaction, 'happy');
  await sleep(900); // onRemoved от закрытых нами вкладок + анимация языка
  s = await send({ type: 'get' });
  assert.equal(s.eaten, e0 + 2, 'onRemoved не засчитал повторно');
  const today = Object.keys(s.log).at(-1); assert.equal(s.log[today].eaten, 2);
});

test('обычное закрытие вкладки — съедена; закрытие окна — нет', async () => {
  const e0 = (await send({ type: 'get' })).eaten;
  env.tabs = env.tabs.filter((t) => t.id !== 5); L.removed(5, { isWindowClosing: false });
  await sleep(900);
  assert.equal((await send({ type: 'get' })).eaten, e0 + 1);
  env.tabs = env.tabs.filter((t) => t.id !== 4); L.removed(4, { isWindowClosing: true });
  await sleep(50);
  const s = await send({ type: 'get' });
  assert.equal(s.eaten, e0 + 1); assert.equal(s.tabs, 1);
});

test('importState: мусор не трогает хранилище, валидное — заменяет', async () => {
  const before = JSON.stringify(store.state);
  assert.deepEqual(await send({ type: 'importState', state: { satiety: 'x' } }), { error: 'invalid' });
  assert.equal(JSON.stringify(store.state), before);
  const s = await send({ type: 'importState', state: { satiety: 10, mood: 20, energy: 30, born: NOW - 864e5, eaten: 77, focusUntil: NOW + 1e6 } });
  assert.equal(s.eaten, 77); assert.equal(s.focusUntil, null); assert.equal(store.state.eaten, 77);
});
