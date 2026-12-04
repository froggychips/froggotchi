// Дела (v0.6), кувшинка дня, фокус на задаче, декор, «Мухобойка».
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../state.js';
import { at, H, D, M } from './helpers/time.mjs';

const { newState, actions, todosTick, todosSummary, todoStale, TODO_MIN_AGE, TODO_DAILY_REWARDS, statusKey, decorFor, DECOR, diarySummary,
  encodeVisit, decodeVisit, ACHIEVEMENTS, badgesTick, achievementProgress, settleFocus, advance, FOCUS_LEN } = S;
const T0 = at(2026, 12, 9, 12);
const base = (now = T0) => ({ ...newState(now), grown: true, born: now - 300 * D + 5 * H, satiety: 50, mood: 50, energy: 50 });
const go = (s, now) => ({ ...s, last: now });
const add = (s, text, now) => actions.addTodo(go(s, now), { text });
const last = (s) => s.todos.at(-1);


test('addTodo: чистка текста, ≤120, пустое игнорируется, лимит 100 открытых', () => {
  let s = add(base(), '  Купить\u0007 молоко​ ', T0);
  assert.equal(s.todos.length, 1);
  assert.deepEqual(last(s), { id: last(s).id, text: 'Купить молоко', createdAt: T0, doneAt: null, rewarded: false });
  assert.match(last(s).id, /^[A-Za-z0-9_-]{1,40}$/);
  assert.equal(actions.addTodo(s, { text: '   ' }), s); assert.equal(actions.addTodo(s, { text: 42 }), s); assert.equal(actions.addTodo(s), s);
  s = add(s, 'я'.repeat(300), T0); assert.equal([...last(s).text].length, 120);
  assert.notEqual(s.todos[0].id, s.todos[1].id);
  for (let i = 0; i < 120; i++) s = add(s, `x${i}`, T0);
  assert.equal(s.todos.length, 100);
  assert.equal(new Set(s.todos.map((x) => x.id)).size, 100);
});

test('награда: моложе 10 мин — нет, старше — +8/+5/+2, todosRewarded, лог', () => {
  let s = add(base(), 'a', T0); s = add(s, 'b', T0);
  const [a, b] = s.todos;
  s = actions.toggleTodo(go(s, T0 + TODO_MIN_AGE - 1), { id: a.id });
  assert.equal(s.satiety, 50); assert.equal(s.todos[0].rewarded, false); assert.equal(s.todos[0].doneAt, T0 + TODO_MIN_AGE - 1);
  assert.equal(s.todosRewarded, 0); assert.equal(s.log['2026-12-09'].todos, 1);
  s = actions.toggleTodo(go(s, T0 + TODO_MIN_AGE), { id: b.id });
  assert.deepEqual([s.satiety, s.mood, s.energy], [58, 55, 52]); assert.equal(s.todosRewarded, 1);
  assert.equal(s.log['2026-12-09'].todos, 2); assert.equal(s.log['2026-12-09'].todoRewards, 1);
  assert.equal(s.stats.todosDone, 2);
});

test('переключение туда-обратно — без повторной награды, счётчики не раздуваются', () => {
  let s = add(base(), 'a', T0); s = add(s, 'b', T0);
  const id = s.todos[0].id; const now = T0 + H;
  s = actions.toggleTodo(go(s, now), { id });
  const sat = s.satiety;
  for (let i = 0; i < 5; i++) { s = actions.toggleTodo(s, { id }); s = actions.toggleTodo(s, { id }); }
  assert.equal(s.satiety, sat); assert.equal(s.todosRewarded, 1);
  assert.equal(s.log['2026-12-09'].todos, 1); assert.equal(s.log['2026-12-09'].todoRewards, 1); assert.equal(s.stats.todosDone, 1);
  s = actions.toggleTodo(s, { id }); // снова открыта
  assert.equal(s.todos[0].doneAt, null); assert.equal(s.todos[0].rewarded, true); assert.equal(s.log['2026-12-09'].todos, 0);
  // удалить и пересоздать — новая задача снова ждёт 10 минут
  s = actions.removeTodo(s, { id }); s = add(s, 'a', now);
  s = actions.toggleTodo(go(s, now + M), { id: last(s).id });
  assert.equal(s.todosRewarded, 1);
  assert.equal(actions.toggleTodo(s, { id: 'nope' }), s);
});

test('лимит 5 награждённых в день, на следующий день снова', () => {
  let s = base();
  for (let i = 0; i < 8; i++) s = add(s, `t${i}`, T0);
  const ids = s.todos.map((x) => x.id);
  for (const id of ids.slice(0, 7)) s = actions.toggleTodo(go(s, T0 + H), { id });
  assert.equal(TODO_DAILY_REWARDS, 5);
  assert.equal(s.todosRewarded, 5); assert.equal(s.todos.filter((x) => x.rewarded).length, 5);
  assert.equal(s.log['2026-12-09'].todos, 7);
  s = actions.toggleTodo(go(s, T0 + D), { id: ids[7] });
  assert.equal(s.todosRewarded, 6);
});

test('перенос: открытые живут, сделанные убираются на следующий день; todosSummary', () => {
  let s = add(base(), 'open', T0); s = add(s, 'done', T0);
  s = actions.toggleTodo(go(s, T0 + H), { id: s.todos[1].id });
  assert.deepEqual(todosSummary(s, T0 + H), { open: 1, doneToday: 1, total: 2 });
  assert.equal(todosTick(s, at(2026, 12, 9, 23, 59)), s); // до конца дня — видна
  const next = todosTick(s, at(2026, 12, 10, 0, 1));
  assert.deepEqual(next.todos.map((x) => x.text), ['open']);
  assert.deepEqual(todosSummary(next, at(2026, 12, 10, 0, 1)), { open: 1, doneToday: 0, total: 1 });
  assert.equal(diarySummary(next, at(2026, 12, 10, 1)).todos, 1); // в дневнике осталось
  // старое состояние без todos — не падает
  const old = { ...base() }; delete old.todos;
  assert.deepEqual(todosTick(old, T0).todos, []);
  assert.deepEqual(todosSummary(old, T0), { open: 0, doneToday: 0, total: 0 });
});

test('todoStale + статусы status_todo_stale / status_all_done', () => {
  let s = { ...add(base(), 'старая', T0), satiety: 70, mood: 70, energy: 70 };
  assert.equal(todoStale(s.todos[0], T0 + 7 * D - 1), false);
  assert.equal(todoStale(s.todos[0], T0 + 7 * D), true);
  assert.equal(statusKey(s, T0 + 8 * D), 'status_todo_stale');
  assert.equal(statusKey({ ...s, satiety: 10 }, T0 + 8 * D), 'status_hungry'); // ниже hungry
  assert.equal(statusKey(s, T0 + H), 'status_ok');
  s = actions.toggleTodo(go(s, T0 + H), { id: s.todos[0].id });
  assert.equal(statusKey({ ...s, mood: 90, satiety: 90 }, T0 + 2 * H), 'status_all_done'); // выше happy
  assert.equal(statusKey({ ...s, mood: 90, satiety: 90 }, T0 + D), 'status_happy');
});

test('bloomDay: все дела дня закрыты → кувшинка, happy, один раз за день', () => {
  let s = add(base(), 'a', T0); s = add(s, 'b', T0);
  const [a, b] = s.todos.map((x) => x.id);
  s = actions.toggleTodo(go(s, T0 + H), { id: a });
  assert.equal(s.bloomDay, null); assert.equal(s.reaction, null);
  s = actions.toggleTodo(s, { id: b });
  assert.equal(s.bloomDay, '2026-12-09'); assert.equal(s.reaction, 'happy'); assert.equal(s.stats.allDoneDays, 1);
  s = actions.toggleTodo(s, { id: b }); s = actions.toggleTodo(s, { id: b });
  assert.equal(s.stats.allDoneDays, 1); assert.equal(s.reaction, null);
  // через удаление последней открытой
  let r = add(base(), 'x', T0); r = add(r, 'y', T0);
  r = actions.toggleTodo(go(r, T0 + H), { id: r.todos[0].id });
  r = actions.removeTodo(r, { id: r.todos[1].id });
  assert.equal(r.bloomDay, '2026-12-09');
  // без сделанных сегодня — нет
  let e = add(base(), 'z', T0); e = actions.removeTodo(e, { id: e.todos[0].id });
  assert.equal(e.bloomDay, null);
});

test('editTodo/removeTodo: возраст не сбрасывается', () => {
  let s = add(base(), 'a', T0);
  const id = s.todos[0].id;
  s = actions.editTodo(go(s, T0 + H), { id, text: ' b\u0000 ' });
  assert.equal(s.todos[0].text, 'b'); assert.equal(s.todos[0].createdAt, T0);
  assert.equal(actions.editTodo(s, { id, text: '' }), s); assert.equal(actions.editTodo(s, { id: 'q', text: 'x' }), s);
  assert.equal(actions.removeTodo(s, { id: 'q' }), s);
  assert.equal(actions.removeTodo(s, { id }).todos.length, 0);
});

test('focusTodo: startFocus + focusTask, сбрасывается по концу/прерыванию', () => {
  let s = add({ ...base(), asleep: true }, 'Отчёт', T0);
  const id = s.todos[0].id;
  assert.equal(actions.focusTodo(s, { id: 'nope' }), s);
  let f = actions.focusTodo(go(s, T0 + M), { id });
  assert.equal(f.focusUntil, T0 + M + FOCUS_LEN); assert.equal(f.focusTask, 'Отчёт'); assert.equal(f.asleep, false);
  assert.equal(actions.stopFocus(f).focusTask, null);
  assert.equal(advance(f, T0 + M + FOCUS_LEN + 1).focusTask, null);
  assert.equal(actions.startFocus(f).focusTask, null);
  assert.equal(todosTick({ ...f, focusUntil: null }, T0 + 2 * M).focusTask, null);
  assert.equal(todosTick(f, T0 + 2 * M), f);
  // правка текста задачи в фокусе — обновляет focusTask
  assert.equal(actions.editTodo(f, { id, text: 'Отчёт v2' }).focusTask, 'Отчёт v2');
  // сделанную задачу в фокус не берём
  const d = actions.toggleTodo(go(s, T0 + H), { id });
  assert.equal(actions.focusTodo(d, { id }), d);
});

test('gameScore: рекорды и награда раз в день', () => {
  let s = go(base(), T0);
  s = actions.gameScore(s, { score: 7.9 });
  assert.equal(s.flyBest, 7); assert.equal(s.satiety, 57); assert.equal(s.mood, 55);
  assert.equal(s.log['2026-12-09'].flyRecord, 7); assert.equal(s.log['2026-12-09'].games, 1);
  s = actions.gameScore(s, { score: 25 });
  assert.equal(s.flyBest, 25); assert.equal(s.satiety, 57); assert.equal(s.log['2026-12-09'].flyRecord, 25);
  s = actions.gameScore(s, { score: 3 });
  assert.equal(s.flyBest, 25); assert.equal(s.log['2026-12-09'].flyRecord, 25);
  s = actions.gameScore(go(s, T0 + D), { score: 40 });
  assert.equal(s.satiety, 67); assert.equal(s.flyBest, 40);
  for (const bad of [-1, NaN, Infinity, '50', null, undefined]) assert.equal(actions.gameScore(s, { score: bad }), s);
  assert.equal(actions.gameScore(s, { score: 1e9 }).flyBest, 999);
  assert.equal(diarySummary(s, T0 + D).flyRecord, 40);
  assert.equal(diarySummary(s, T0 + 9 * D).flyRecord, 0);
});

test('decorFor: пороги DECOR; фокус и награждённые задачи считаются вместе', () => {
  assert.deepEqual(DECOR.map((d) => d.key), ['stones', 'reeds_more', 'bloom', 'snail', 'fish', 'dragonfly_house', 'lantern']);
  assert.deepEqual(decorFor(base()), []);
  assert.deepEqual(decorFor({}), []); assert.deepEqual(decorFor(null), []);
  assert.deepEqual(decorFor({ focusDone: 1, eaten: 0 }), ['stones']);
  assert.deepEqual(decorFor({ focusDone: 0, eaten: 30 }), ['reeds_more']);
  assert.deepEqual(decorFor({ focusDone: 5, eaten: 29 }), ['stones', 'bloom']);
  assert.deepEqual(decorFor({ focusDone: 12, eaten: 100 }), ['stones', 'reeds_more', 'bloom', 'snail', 'fish']);
  assert.deepEqual(decorFor({ focusDone: 25, eaten: 250 }), DECOR.map((d) => d.key));
  assert.deepEqual(decorFor({ focusDone: 24, eaten: 249 }), ['stones', 'reeds_more', 'bloom', 'snail', 'fish']);
  assert.deepEqual(decorFor({ ...base(), todosRewarded: 1 }), ['stones']);
  assert.deepEqual(decorFor({ ...base(), focusDone: 3, todosRewarded: 2 }), ['stones', 'bloom']);
  assert.deepEqual(decorFor({ focusDone: 1 }), ['stones']);
});
