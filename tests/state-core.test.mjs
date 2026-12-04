// Базовая логика state.js: зомби-вкладки, дневник, сон, фокус, статусы, импорт.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../state.js';
import { at, H, D } from './helpers/time.mjs';

const { isZombie, ZOMBIE_AGE, newState, actions, diarySummary, medianTime, markSleep, importState, nightCheck, settleFocus, statusKey, advance } = S;
const NOW = at(2026, 12, 10, 14);
// пустая запись дня (обязательные поля)
const day = (o = {}) => ({ eaten: 0, flies: 0, focus: 0, petted: 0, released: 0, gifted: 0, sleptAt: null, ...o });

test('isZombie: граничные случаи', () => {
  const base = { active: false, pinned: false, audible: false };
  assert.equal(ZOMBIE_AGE, 3 * 864e5);
  assert.equal(isZombie({ ...base, lastAccessed: NOW - ZOMBIE_AGE }, NOW), false); // ровно 3 дня — ещё нет
  assert.equal(isZombie({ ...base, lastAccessed: NOW - ZOMBIE_AGE - 1 }, NOW), true);
  assert.equal(isZombie({ ...base, active: true, lastAccessed: 1 }, NOW), false);
  assert.equal(isZombie({ ...base, pinned: true, lastAccessed: 1 }, NOW), false);
  assert.equal(isZombie({ ...base, audible: true, lastAccessed: 1 }, NOW), false);
  assert.equal(isZombie({ ...base }, NOW), false); // нет lastAccessed
  assert.equal(isZombie({ ...base, lastAccessed: 0 }, NOW), false);
});

test('дневник за несколько дней + обрезка до 14', () => {
  let s = newState(at(2026, 11, 20, 10));
  for (let d = 0; d < 20; d++) {
    const now = at(2026, 11, 20 + d, 12); // 20.11 … 09.12 (через смену месяца)
    s = { ...s, last: now };
    s = actions.eatTab(s); s = actions.eatTab(s);
    s = actions.eatFly(s);
    s = { ...s, lastPet: 0 }; s = actions.pet(s);
  }
  const keys = Object.keys(s.log).sort();
  assert.equal(keys.length, 14);
  assert.equal(keys[0], '2026-11-26'); assert.equal(keys.at(-1), '2026-12-09');
  assert.deepEqual(s.log['2026-12-01'], day({ eaten: 2, flies: 1, petted: 1 }));
  assert.equal(s.eaten, 40);
});

test('злое поглаживание не пишется в дневник', () => {
  let s = { ...newState(NOW), last: NOW };
  for (let i = 0; i < 6; i++) s = actions.pet({ ...s, last: NOW + i * 1000 });
  assert.equal(s.reaction, 'annoyed');
  assert.equal(s.log['2026-12-10'].petted, 4); // streak 0..3 — да, 4 и 5 — злые
});

test('фокус завершён → log.focus', () => {
  const s = settleFocus({ ...newState(NOW), focusUntil: NOW + 1000 }, NOW + 2000);
  assert.equal(s.log['2026-12-10'].focus, 1);
  const s2 = advance({ ...newState(NOW), focusUntil: NOW + 25 * 6e4 }, NOW + 30 * 6e4);
  assert.equal(s2.log['2026-12-10'].focus, 1);
});

test('sleptAt: вечер, после полуночи → предыдущая дата, днём — нет, только первое', () => {
  let s = newState(NOW);
  assert.equal(markSleep(s, at(2026, 12, 10, 15)), s);
  s = markSleep(s, at(2026, 12, 10, 23, 50));
  assert.equal(s.log['2026-12-10'].sleptAt, '23:50');
  s = markSleep(s, at(2026, 12, 11, 0, 40)); // второе засыпание той же ночью — не перезаписывает
  assert.equal(s.log['2026-12-10'].sleptAt, '23:50');
  s = markSleep(s, at(2026, 12, 12, 0, 20)); // ночь 11→12
  assert.equal(s.log['2026-12-11'].sleptAt, '00:20');
  assert.equal(s.log['2026-12-12'], undefined);
  // кнопка
  let k = actions.toggleSleep({ ...newState(NOW), last: at(2026, 12, 10, 21, 5) });
  assert.equal(k.log['2026-12-10'].sleptAt, '21:05');
  k = actions.toggleSleep(k); // проснулась — ничего не трогаем
  assert.equal(k.log['2026-12-10'].sleptAt, '21:05');
  // ночь сама
  const n = nightCheck({ ...newState(NOW), lastTouch: 0 }, at(2026, 12, 11, 1, 30));
  assert.equal(n.asleep, true); assert.equal(n.log['2026-12-10'].sleptAt, '01:30');
});

test('medianTime', () => {
  assert.equal(medianTime([]), null);
  assert.equal(medianTime(['23:50', '00:20']), '00:05');
  assert.equal(medianTime(['22:00', '23:00', '01:00']), '23:00');
  assert.equal(medianTime(['23:30', '00:30', '01:30', '23:00', '00:00']), '00:00');
  assert.equal(medianTime(['20:00', '21:00']), '20:30');
});

test('diarySummary: 7 дней, todos/flyRecord — обычные поля сводки', () => {
  const log = {
    '2026-12-02': { eaten: 99, flies: 9, focus: 9, petted: 9, sleptAt: '03:00', todos: 9, flyRecord: 90 }, // 8 дней назад — вне окна
    '2026-12-04': { eaten: 5, flies: 1, focus: 1, petted: 2, sleptAt: '23:50', todos: 2, flyRecord: 12 },
    '2026-12-07': { eaten: 12, flies: 0, focus: 2, petted: 0, sleptAt: '00:20', todos: 1 },
    '2026-12-10': day({ eaten: 3, flies: 2, petted: 1, flyRecord: 7 }),
  };
  assert.deepEqual(diarySummary({ log }, NOW), {
    days: 7, eaten: 20, flies: 3, focus: 3, petted: 3, released: 0, gifted: 0, todos: 3, flyRecord: 12,
    typicalSleep: '00:05', best: { date: '2026-12-07', eaten: 12 },
  });
  const empty = diarySummary({}, NOW);
  assert.deepEqual(empty, { days: 7, eaten: 0, flies: 0, focus: 0, petted: 0, released: 0, gifted: 0, todos: 0, flyRecord: 0, typicalSleep: null, best: null });
  assert.deepEqual(Object.keys(empty), ['days', 'eaten', 'flies', 'focus', 'petted', 'released', 'gifted', 'todos', 'flyRecord', 'typicalSleep', 'best']);
  // переживает JSON (поля перечисляемые)
  assert.deepEqual(JSON.parse(JSON.stringify(diarySummary({ log }, NOW))).todos, 3);
});

test('eatZombies', () => {
  const s = actions.eatZombies({ ...newState(NOW), satiety: 90, mood: 50, eaten: 7, zombies: 3 }, 3);
  assert.equal(s.eaten, 10); assert.equal(s.satiety, 100); assert.equal(s.mood, 59);
  assert.equal(s.reaction, 'happy'); assert.equal(s.log['2026-12-10'].eaten, 3); assert.equal(s.zombies, 0);
  assert.equal(s.stats.zombiesEaten, 3);
  assert.equal(actions.eatZombies({ ...newState(NOW), reaction: 'happy' }, 0).reaction, null);
});

test('statusKey: зомби ниже голода и вкладок', () => {
  assert.equal(statusKey({ ...newState(NOW), zombies: 2, mood: 60 }, NOW), 'status_zombies');
  assert.equal(statusKey({ ...newState(NOW), zombies: 2, satiety: 10 }, NOW), 'status_hungry');
});

test('importState: валидное состояние', () => {
  const r = importState({ satiety: 150, mood: -3, energy: 50.5, born: NOW + 1e9, eaten: 12.7, asleep: true,
    focusUntil: NOW + 1000, reproachUntil: NOW + 5, hacker: 'x', tabs: 'many',
    log: { '2026-12-09': { eaten: 4, flies: 'x', sleptAt: '23:10' }, 'bad': {}, '2026-01-01': { eaten: 1 } } }, NOW);
  assert.equal(r.satiety, 100); assert.equal(r.mood, 0); assert.equal(r.energy, 50.5);
  assert.equal(r.born, NOW); assert.equal(r.last, NOW); assert.equal(r.eaten, 12); assert.equal(r.asleep, true);
  assert.equal(r.focusUntil, null); assert.equal(r.reproachUntil, null);
  assert.equal(r.hacker, undefined); assert.equal(r.tabs, 1);
  assert.deepEqual(r.log, { '2026-12-09': day({ eaten: 4, sleptAt: '23:10' }) });
  // экспорт → импорт того же состояния
  const full = actions.eatTab({ ...newState(NOW - 5e8), last: NOW });
  const back = importState(JSON.parse(JSON.stringify(full)), NOW);
  assert.equal(back.eaten, 1); assert.deepEqual(back.log, full.log);
});

test('importState: мусор → null', () => {
  for (const bad of [null, undefined, 42, 'x', [], {}, { satiety: 1, mood: 1, energy: 1 },
    { satiety: '80', mood: 1, energy: 1, born: 1 }, { satiety: NaN, mood: 1, energy: 1, born: 1 },
    { satiety: 1, mood: 1, energy: Infinity, born: 1 }]) {
    assert.equal(importState(bad, NOW), null, JSON.stringify(bad));
  }
});

test('importState: поля v0.6 чистятся, старые состояния мигрируют', () => {
  const now = at(2026, 12, 9, 12);
  const raw = { satiety: 50, mood: 50, energy: 50, born: now - 9 * D, flyBest: 12.7, todosRewarded: 3, bloomDay: '2026-12-08', focusTask: 'x',
    newBadge: 'eaten_100', badges: { eaten_100: now - D, bogus: 5, focus_10: 'x', partner: now + 9 * D },
    stats: { flies: 4, owlNights: -3, owlLast: 'вчера', earlyLast: '2026-12-01', extra: 1 },
    todos: [{ id: 'a', text: ' ok ', createdAt: now - H, doneAt: null, rewarded: 'yes' }, { id: 'a', text: 'dup', createdAt: now }, { id: 'b', text: '', createdAt: now },
      { id: 'c!', text: 'bad id', createdAt: now }, { id: 'd', text: 'done', createdAt: now - H, doneAt: now - 2 * H, rewarded: true }, 'junk', { id: 'e', text: 'fut', createdAt: now + D }],
    log: { '2026-12-08': { eaten: 1, todos: 3, flyRecord: 5000, games: 'x' } } };
  const s = importState(raw, now);
  assert.equal(s.flyBest, 12); assert.equal(s.todosRewarded, 3); assert.equal(s.bloomDay, '2026-12-08'); assert.equal(s.focusTask, null);
  assert.deepEqual(s.badges, { eaten_100: now - D, partner: now }); assert.equal(s.newBadge, 'eaten_100');
  assert.deepEqual(s.stats, { ...S.newStats(), flies: 4, earlyLast: '2026-12-01' });
  assert.deepEqual(s.todos, [{ id: 'a', text: 'ok', createdAt: now - H, doneAt: null, rewarded: false },
    { id: 'd', text: 'done', createdAt: now - H, doneAt: now - H, rewarded: true }, { id: 'e', text: 'fut', createdAt: now, doneAt: null, rewarded: false }]);
  assert.deepEqual(s.log['2026-12-08'], day({ eaten: 1, todos: 3, flyRecord: 999 }));
  const bare = importState({ satiety: 50, mood: 50, energy: 50, born: now - D, todos: 'x', badges: [1], stats: null, bloomDay: 5, newBadge: 'zzz' }, now);
  assert.deepEqual([bare.todos, bare.badges, bare.stats, bare.bloomDay, bare.newBadge, bare.flyBest], [[], {}, S.newStats(), null, null, 0]);
  const many = importState({ satiety: 50, mood: 50, energy: 50, born: now - D, todos: Array.from({ length: 150 }, (_, i) => ({ id: `t${i}`, text: 'x', createdAt: now })) }, now);
  assert.equal(many.todos.length, 100);
});
