// Дела (v0.9): своя жизнь лягушки по расписанию из времени.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../state.js';
import { at, H, M } from './helpers/time.mjs';

const { newState, actions, importState, errandInSlot, currentErrand, errandsTick, unseenErrands, statusKey, statusArgs,
  ERRAND_KINDS, ERRAND_SLOT, ERRANDS_LOG, SOUVENIRS } = S;
const T0 = at(2026, 12, 9, 12);
const base = (now = T0) => ({ ...newState(now), grown: true, born: now - 45.5 * 24 * H, satiety: 70, mood: 70, energy: 70, last: now });
// первый час после T0, в котором есть дело
function nextErrand(from = T0) {
  for (let slot = Math.floor(from / ERRAND_SLOT); ; slot++) {
    const e = errandInSlot(slot);
    const h = e && new Date(e.start).getHours();
    if (e && e.start > from && h >= 8 && h < 22) return e;
  }
}

test('errandInSlot: детерминированно, в границах часа, 10–30 минут', () => {
  let n = 0;
  for (let slot = 0; slot < 2000; slot++) {
    const e = errandInSlot(slot);
    assert.deepEqual(e, errandInSlot(slot));
    if (!e) continue;
    n++;
    assert.ok(ERRAND_KINDS.includes(e.kind));
    assert.ok(e.start >= slot * ERRAND_SLOT && e.end <= (slot + 1) * ERRAND_SLOT);
    const len = (e.end - e.start) / M;
    assert.ok(len >= 10 && len <= 30, String(len));
    assert.ok(e.find === null || SOUVENIRS.includes(e.find));
    assert.ok(e.gold === 0 || e.gold === 1);
    assert.match(e.id, /^er-[a-z0-9]+$/);
  }
  assert.ok(n > 1100 && n < 1700, `дел ${n} из 2000`); // ~70 %
});

test('currentErrand: только во время дела, не во сне/фокусе/ночью и не прерванное', () => {
  const e = nextErrand();
  const mid = (e.start + e.end) / 2;
  const s = base(mid);
  assert.equal(currentErrand(s, mid)?.id, e.id);
  assert.equal(currentErrand(s, e.start - 1), null);
  assert.equal(currentErrand(s, e.end), null);
  assert.equal(currentErrand({ ...s, asleep: true }, mid), null);
  assert.equal(currentErrand({ ...s, focusUntil: mid + H }, mid), null);
  assert.equal(currentErrand({ ...s, errandCut: e.id }, mid), null);
  // головастик никуда не ходит
  assert.equal(currentErrand({ ...s, grown: false, born: mid - H }, mid), null);
  // ночью дел нет
  const night = at(2026, 12, 10, 3);
  for (let t = night; t < night + 2 * H; t += 5 * M) assert.equal(currentErrand(base(t), t), null);
});

test('statusKey/statusArgs: по делам — фраза дела и минуты до возвращения', () => {
  const e = nextErrand();
  const t = e.start + M;
  const s = { ...base(t), satiety: 70, mood: 70 };
  assert.equal(statusKey(s, t), `status_errand_${e.kind}`);
  assert.deepEqual(statusArgs(s, t), [String(Math.ceil((e.end - t) / M))]);
});

test('errandsTick: первый раз — без задним числом; потом закончившиеся дела в журнал с находками', () => {
  let s = errandsTick(base(T0), T0);
  assert.equal(s.errandsAt, T0);
  assert.deepEqual(s.errands, []);
  const later = T0 + 10 * H;
  s = errandsTick({ ...s, last: later }, later);
  assert.ok(s.errands.length > 0);
  assert.equal(s.errandsAt, later);
  for (const e of s.errands) {
    const h = new Date(e.at).getHours();
    assert.ok(e.at > T0 && e.at <= later && h >= 6);
  }
  // находки: сувениры на полочке с lid дела, золото в кошельке
  const finds = s.errands.filter((e) => e.find);
  for (const f of finds) assert.ok(s.shelf.some((x) => x.lid === f.id && x.kind === f.find && x.from === ''));
  assert.equal(s.goldFlies, s.errands.reduce((a, e) => a + e.gold, 0));
  // повторный тик ничего не дублирует
  const again = errandsTick({ ...s, errandsAt: T0 + H }, later);
  assert.equal(again.errands.length, s.errands.length);
  assert.equal(again.goldFlies, s.goldFlies);
});

test('errandsTick: во сне дела не засчитываются; журнал ограничен', () => {
  const s = errandsTick({ ...base(T0), errandsAt: T0, asleep: true }, T0 + 10 * H);
  assert.deepEqual(s.errands, []);
  const long = errandsTick({ ...base(T0), errandsAt: T0 - 30 * 24 * H }, T0 + 23 * H);
  assert.ok(long.errands.length <= ERRANDS_LOG);
});

test('errandBack: возвращается с находкой и больше это дело не идёт; errandSkip — без находки', () => {
  const e = nextErrand();
  const mid = e.start + M;
  const s = base(mid);
  const b = actions.errandBack(s);
  assert.equal(b.errandCut, e.id);
  assert.equal(b.errands.at(-1).id, e.id);
  assert.equal(currentErrand(b, mid), null);
  assert.equal(unseenErrands(b).length, 1);
  // после конца дела тик его не дублирует
  const t = errandsTick({ ...b, errandsAt: mid, last: e.end + M }, e.end + M);
  assert.equal(t.errands.filter((x) => x.id === e.id).length, 1);
  const k = actions.errandSkip(s);
  assert.equal(k.errandCut, e.id);
  assert.deepEqual(k.errands, []);
  const before = base(e.start - M);
  assert.equal(actions.errandBack(before), before);
  // seenErrands
  const seen = actions.seenErrands({ ...b, last: mid + M });
  assert.equal(unseenErrands(seen).length, 0);
});

test('importState: журнал дел чистится', () => {
  const raw = { ...base(), errands: [{ id: 'er-1', kind: 'shells', at: T0 - H, find: 'shell', gold: 1 }, { id: 'er-1', kind: 'shells', at: T0 }, { id: 'x', kind: 'nope', at: T0 },
    { id: 'er-2', kind: 'dam', at: T0 + 99 * H, find: 'lol', gold: 7 }], errandCut: 'er-9', errandsAt: T0 + 50 * H, errandsSeenAt: 'x' };
  const s = importState(raw, T0);
  assert.deepEqual(s.errands, [{ id: 'er-1', kind: 'shells', at: T0 - H, find: 'shell', gold: 1 }, { id: 'er-2', kind: 'dam', at: T0, find: null, gold: 0 }]);
  assert.equal(s.errandCut, 'er-9');
  assert.equal(s.errandsAt, T0);
  assert.equal(s.errandsSeenAt, 0);
});

test('зимой стрекоз не ловит', () => {
  const { errandInSlot, ERRAND_SLOT } = S;
  const jan = Math.floor(new Date(2027, 0, 10).getTime() / ERRAND_SLOT);
  const jul = Math.floor(new Date(2027, 6, 10).getTime() / ERRAND_SLOT);
  const kinds = (from) => Array.from({ length: 24 * 40 }, (_, i) => errandInSlot(from + i)?.kind).filter(Boolean);
  assert.ok(!kinds(jan).includes('dragonflies'));
  assert.ok(kinds(jul).includes('dragonflies'));
});
