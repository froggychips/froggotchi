// «В гости к пруду друга»: encodeVisit/decodeVisit (v0.6).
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

test('encodeVisit/decodeVisit', () => {
  const s = { ...base(), name: 'Квася', eaten: 230, family: { ...S.newFamily(),
    partner: { arrivedAt: T0 - 10 * D, palette: 'rose', from: null, name: '', nameSeed: 3 },
    brood: Array.from({ length: 7 }, (_, i) => ({ id: `k-${i}`, hatchedAt: T0 - (i < 2 ? H : 50 * H), palette: i % 2 ? 'sky' : 'green', name: '', nameSeed: i })) } };
  const code = encodeVisit(s, T0, 'ru');
  assert.ok(code.startsWith('POND1.')); assert.ok(code.length <= 1200);
  const v = decodeVisit(code);
  assert.deepEqual(v, { v: 1, name: 'Квася', palette: 'green', stage: 'adult', hat: 'crown', glasses: false,
    partner: { name: S.NAMES.ru[3], palette: 'rose' }, kids: [{ palette: 'green', stage: 'tadpole' }, { palette: 'sky', stage: 'tadpole' },
      { palette: 'green', stage: 'froglet' }, { palette: 'sky', stage: 'froglet' }, { palette: 'green', stage: 'froglet' }], days: 299, eaten: 230 });
  assert.equal(decodeVisit(encodeVisit(s, T0)).partner.name, S.NAMES.en[3]);
  assert.equal(decodeVisit(`  ${code}\n`).name, 'Квася');
  const lone = decodeVisit(encodeVisit({ ...newState(T0) }, T0 + H));
  assert.deepEqual(lone, { v: 1, name: '', palette: 'green', stage: 'tadpole', hat: null, glasses: false, partner: null, kids: [], days: 0, eaten: 0 });
  // длинное имя/мусорные символы в имени — режутся
  const enc = (o) => 'POND1.' + Buffer.from(JSON.stringify(o)).toString('base64url');
  const good = { v: 1, name: 'A‮B', palette: 'sky', stage: 'froglet', hat: 'hat', glasses: true, partner: null, kids: [], days: 3, eaten: 1 };
  assert.equal(decodeVisit(enc({ ...good, name: 'x'.repeat(50) })).name.length, 20);
  assert.equal(decodeVisit(enc(good)).name, 'AB');
  // мусор
  for (const bad of [null, 42, '', 'POND1.', 'FROG1.abc', 'POND1.!!!', 'POND1.' + 'A'.repeat(1300), code.replace('POND1.', 'POND2.'),
    enc({ ...good, v: 2 }), enc({ ...good, palette: 'red' }), enc({ ...good, stage: 'egg' }), enc({ ...good, hat: 'cap' }),
    enc({ ...good, glasses: 1 }), enc({ ...good, name: 5 }), enc({ ...good, days: -1 }), enc({ ...good, eaten: 'x' }),
    enc({ ...good, partner: { name: 'a', palette: 'nope' } }), enc({ ...good, partner: 'x' }), enc({ ...good, kids: {} }),
    enc({ ...good, kids: Array(6).fill({ palette: 'sky', stage: 'tadpole' }) }), enc({ ...good, kids: [{ palette: 'sky', stage: 'adult' }] }),
    enc([1, 2]), 'POND1.' + Buffer.from('not json').toString('base64url'), 'POND1.' + Buffer.from([0xff, 0xfe]).toString('base64url')]) {
    assert.equal(decodeVisit(bad), null, String(bad).slice(0, 60));
  }
});
