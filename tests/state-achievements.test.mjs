// Достижения (v0.6): значки, учёт ночей/утр, newBadge/seenBadge.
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
const got = (s, now = T0) => badgesTick(s, now);
const has = (s, key, now = T0) => { const r = got(s, now); return !!r.badges[key] && r.newBadge != null; };


test('ACHIEVEMENTS: 12–16, уникальные ключи, есть icon/goal/value', () => {
  assert.ok(ACHIEVEMENTS.length >= 12 && ACHIEVEMENTS.length <= 16);
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.key)).size, ACHIEVEMENTS.length);
  for (const a of ACHIEVEMENTS) { assert.match(a.key, /^[a-z0-9_]+$/); assert.ok(a.icon && a.goal > 0 && typeof a.value === 'function'); }
  const s0 = base(); assert.equal(badgesTick(s0, T0), s0);
  const p = achievementProgress({ ...base(), eaten: 150, badges: { eaten_100: 5 } }, T0);
  assert.deepEqual(p.find((x) => x.key === 'eaten_100'), { key: 'eaten_100', icon: '🍽️', goal: 100, value: 100, at: 5 });
  assert.deepEqual(p.find((x) => x.key === 'eaten_1000').value, 150);
});

test('достижения: счётчики', () => {
  const b = base();
  assert.ok(!has(b, 'eaten_100')); assert.ok(has({ ...b, eaten: 100 }, 'eaten_100')); assert.ok(has({ ...b, eaten: 1000 }, 'eaten_1000'));
  assert.ok(has({ ...b, focusDone: 10 }, 'focus_10'));
  assert.ok(has({ ...b, flyBest: 30 }, 'fly_record_30'));
  assert.ok(has({ ...b, family: { ...S.newFamily(), partner: { arrivedAt: T0, palette: 'sky', from: null } } }, 'partner'));
  assert.ok(has({ ...b, family: { ...S.newFamily(), gifted: 3 } }, 'gifted_3'));
  assert.ok(has({ ...b, family: { ...S.newFamily(), released: 10 } }, 'released_10'));
  assert.ok(has({ ...b, name: 'Жаба' }, 'names'));
  assert.ok(has({ ...b, family: { ...S.newFamily(), brood: [{ id: 'q', hatchedAt: T0, palette: 'sky', name: 'Пуся' }] } }, 'names'));
  // flies_100 через eatFly
  let s = go(b, T0); for (let i = 0; i < 100; i++) s = actions.eatFly(s);
  assert.equal(s.stats.flies, 100); assert.ok(has(s, 'flies_100'));
  // zombie_slayer через eatZombies
  s = go(b, T0); for (let i = 0; i < 5; i++) s = actions.eatZombies(s, 10);
  assert.equal(s.stats.zombiesEaten, 50); assert.ok(has(s, 'zombie_slayer'));
  // todos_50
  s = go(b, T0); for (let i = 0; i < 50; i++) { s = add(s, `t${i}`, T0); s = actions.toggleTodo(s, { id: last(s).id }); }
  assert.equal(s.stats.todosDone, 50); assert.ok(has(s, 'todos_50'));
  // birthday (через год после рождения)
  assert.ok(has({ ...b, born: at(2025, 12, 9, 10) }, 'birthday'));
});

test('достижения: focus_week, all_done_7', () => {
  let s = base();
  for (let i = 0; i < 7; i++) {
    const day = at(2026, 12, 3 + i, 10);
    s = settleFocus({ ...s, last: day, focusUntil: day - 1 }, day);
    if (i < 6) assert.ok(!got(s, day).badges.focus_week, `day ${i}`);
  }
  assert.ok(has(s, 'focus_week', at(2026, 12, 9, 11)));
  // пропуск дня — серия рвётся
  const gap = { ...s, log: { ...s.log } }; delete gap.log['2026-12-06'];
  assert.ok(!got(gap, at(2026, 12, 9, 11)).badges.focus_week);
  // all_done_7: 7 дней «всё сделано»
  let r = base();
  for (let i = 0; i < 7; i++) {
    const day = at(2026, 12, 1 + i, 10);
    r = todosTick(add(r, `d${i}`, day), day);
    r = actions.toggleTodo(go(r, day + H), { id: last(r).id });
  }
  assert.equal(r.stats.allDoneDays, 7); assert.ok(has(r, 'all_done_7'));
});

test('достижения: night_owl (5 разных ночей после 02:00), early_bird', () => {
  let s = base();
  for (let i = 0; i < 5; i++) {
    const night = at(2026, 12, 1 + i, 2, 30);
    s = badgesTick({ ...s, asleep: false }, night);
    s = badgesTick(s, night + 30 * M); // та же ночь — не считается дважды
    s = badgesTick(s, at(2026, 12, 1 + i, 1, 30)); // до 02:00 — не считается
    s = badgesTick({ ...s, asleep: true }, night + H); // спит — не считается
  }
  assert.equal(s.stats.owlNights, 5); assert.ok(s.badges.night_owl);
  let e = base();
  for (let i = 0; i < 5; i++) {
    const morning = at(2026, 12, 1 + i, 6, 15);
    e = badgesTick({ ...e, lastTouch: morning }, morning + M);
    e = badgesTick({ ...e, lastTouch: morning + M }, morning + 2 * M);
    e = badgesTick({ ...e, lastTouch: at(2026, 12, 1 + i, 9) }, at(2026, 12, 1 + i, 9));
  }
  assert.equal(e.stats.earlyDays, 5); assert.ok(e.badges.early_bird);
});

test('badges не снимаются; newBadge и seenBadge', () => {
  let s = got({ ...base(), eaten: 100 });
  const when = s.badges.eaten_100;
  assert.equal(s.newBadge, 'eaten_100');
  s = got({ ...s, eaten: 0 }, T0 + D); assert.equal(s.badges.eaten_100, when);
  assert.equal(actions.seenBadge(s, { key: 'other' }), s);
  s = actions.seenBadge(s, { key: 'eaten_100' }); assert.equal(s.newBadge, null);
  assert.equal(actions.seenBadge(s, {}), s);
});
