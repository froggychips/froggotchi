// background.js v0.6: экономия батареи (кэш иконки/бейджа, будильники), дела, игра, значки.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../state.js';
import { installChromeStub, freezeClock, sleep } from './helpers/chrome-stub.mjs';
import { at, H } from './helpers/time.mjs';

const now = at(2026, 12, 9, 12);
freezeClock(now);
// старое состояние v0.5 без новых полей
const old = { ...S.newState(now - 1000), grown: true, satiety: 60, mood: 60, energy: 60 };
for (const k of ['todos', 'todosRewarded', 'bloomDay', 'focusTask', 'flyBest', 'badges', 'newBadge', 'stats']) delete old[k];
const env = installChromeStub({ state: old });
await env.loadBackground();
const { send, store, L, calls, alarms } = env;

test('старое состояние v0.5 получает поля v0.6', async () => {
  const s = await send({ type: 'get' });
  assert.deepEqual(s.todos, []); assert.deepEqual(s.badges, {}); assert.equal(s.flyBest, 0);
});

test('кэш иконки и бейджа: без изменений не перерисовываем', async () => {
  const icon1 = calls.setIcon; const badge1 = calls.badgeText;
  assert.equal(icon1, 1); assert.equal(badge1, 1);
  for (let i = 0; i < 10; i++) await send({ type: 'get' });
  assert.equal(calls.setIcon, icon1, 'setIcon не вызывается без изменения лица');
  assert.equal(calls.badgeText, badge1, 'setBadgeText не вызывается без изменения текста');
  await send({ type: 'toggleSleep' }); // лицо поменялось (уснула) — перерисовка
  assert.equal(calls.setIcon, icon1 + 1); assert.equal(calls.badgeText, badge1 + 1);
  await send({ type: 'toggleSleep' });
});

test('будильники: без фокуса не трогаем, tick не пересоздаём', async () => {
  assert.deepEqual(calls.clear, []); assert.deepEqual(calls.create, []);
  L.inst(); await sleep(20);
  assert.deepEqual(calls.create, ['tick']);
  L.start(); await sleep(20);
  assert.deepEqual(calls.create, ['tick'], 'tick не пересоздаётся');
});

let id;
test('дела: add/edit/focusTodo/stopFocus, будильники фокуса', async () => {
  let s = await send({ type: 'addTodo', text: '  Написать отчёт ' });
  assert.equal(s.todos.length, 1); assert.equal(s.todos[0].text, 'Написать отчёт');
  id = s.todos[0].id;
  s = await send({ type: 'editTodo', id, text: 'Отчёт' }); assert.equal(s.todos[0].text, 'Отчёт');
  s = await send({ type: 'focusTodo', id });
  assert.equal(s.focusTask, 'Отчёт'); assert.ok(s.focusUntil > now);
  assert.ok(alarms.has('focus-end') && alarms.has('focus-tick'));
  const creates = calls.create.length;
  await send({ type: 'get' });
  assert.equal(calls.create.length, creates, 'будильники фокуса не пересоздаются');
  s = await send({ type: 'stopFocus' });
  assert.equal(s.focusTask, null); assert.ok(!alarms.has('focus-end') && !alarms.has('focus-tick'));
});

test('toggleTodo: задача старше 10 минут → награда и кувшинка; removeTodo', async () => {
  store.state = { ...store.state, todos: [{ ...store.state.todos[0], createdAt: Date.now() - H }] };
  const sat = store.state.satiety;
  let s = await send({ type: 'toggleTodo', id });
  assert.ok(s.todos[0].rewarded); assert.equal(s.todosRewarded, 1); assert.ok(s.satiety > sat);
  assert.equal(s.bloomDay, S.todosSummary(s, Date.now()).doneToday ? s.bloomDay : null); assert.ok(s.bloomDay);
  s = await send({ type: 'removeTodo', id }); assert.equal(s.todos.length, 0);
});

test('gameScore → рекорд и значок; seenBadge', async () => {
  let s = await send({ type: 'gameScore', score: 31 });
  assert.equal(s.flyBest, 31); assert.ok(s.badges.fly_record_30); assert.equal(s.newBadge, 'fly_record_30');
  s = await send({ type: 'gameScore', score: 'x' }); assert.equal(s.flyBest, 31);
  s = await send({ type: 'seenBadge', key: 'fly_record_30' }); assert.equal(s.newBadge, null);
  assert.ok(s.badges.fly_record_30);
});

test('importState чистит поля v0.6', async () => {
  const s = await send({ type: 'importState', state: { satiety: 50, mood: 50, energy: 50, born: now - 9e8, todos: [{ id: 'q', text: 'x', createdAt: now - H }, 1], badges: { nope: 1 } } });
  assert.equal(s.todos.length, 1); assert.deepEqual(s.badges, {});
});
