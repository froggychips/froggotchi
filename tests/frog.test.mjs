// frog.js: стадии роста, сезоны и праздники, день рождения, палитры и косметика.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stageFor, seasonFor, PALETTES, COSMETICS, DEFAULT_FACE, drawFrog, faceFor } from '../frog.js';
import { PARTNER_PALETTES, newState } from '../state.js';
import { ctxStub } from './helpers/chrome-stub.mjs';
import { at, H } from './helpers/time.mjs';

test('stageFor: сутки головастиком, до 60 ч лягушонком, потом взрослая', () => {
  const born = at(2026, 12, 1, 12);
  assert.equal(stageFor({ born }, born), 'tadpole');
  assert.equal(stageFor({ born }, born + 24 * H - 1), 'tadpole');
  assert.equal(stageFor({ born }, born + 24 * H), 'froglet');
  assert.equal(stageFor({ born }, born + 60 * H - 1), 'froglet');
  assert.equal(stageFor({ born }, born + 60 * H), 'adult');
  assert.equal(stageFor({ born, grown: true }, born), 'adult'); // лягушка из версии до 0.3
  assert.equal(stageFor({}, born), 'adult');
  assert.equal(stageFor(null, born), 'adult');
  assert.equal(stageFor({ born: NaN }, born), 'adult');
  assert.equal(stageFor({ born: '5' }, born), 'adult');
});

test('seasonFor: сезоны по месяцам', () => {
  const season = (mo) => seasonFor(at(2026, mo, 15, 12)).season;
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(season),
    ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter']);
  assert.equal(seasonFor(at(2026, 2, 28, 23, 59)).season, 'winter');
  assert.equal(seasonFor(at(2026, 3, 1, 0, 0)).season, 'spring');
  assert.equal(seasonFor(at(2026, 11, 30, 23, 59)).season, 'autumn');
  assert.equal(seasonFor(at(2026, 12, 1, 0, 0)).season, 'winter');
});

test('seasonFor: границы праздников', () => {
  const hol = (y, mo, d, h = 12, mi = 0) => seasonFor(at(y, mo, d, h, mi)).holiday;
  // Новый год: 20 дек – 10 янв (по локальной дате, включительно)
  assert.equal(hol(2026, 12, 19, 23, 59), null);
  assert.equal(hol(2026, 12, 20, 0, 0), 'newyear');
  assert.equal(hol(2026, 12, 31), 'newyear');
  assert.equal(hol(2027, 1, 1, 0, 0), 'newyear');
  assert.equal(hol(2027, 1, 10, 23, 59), 'newyear');
  assert.equal(hol(2027, 1, 11, 0, 0), null);
  // Хэллоуин: 25 окт – 1 ноя
  assert.equal(hol(2026, 10, 24, 23, 59), null);
  assert.equal(hol(2026, 10, 25, 0, 0), 'halloween');
  assert.equal(hol(2026, 11, 1, 23, 59), 'halloween');
  assert.equal(hol(2026, 11, 2, 0, 0), null);
  // весна: весь март–май
  assert.equal(hol(2026, 3, 1, 0, 0), 'spring');
  assert.equal(hol(2026, 5, 31, 23, 59), 'spring');
  assert.equal(hol(2026, 6, 1, 0, 0), null);
  assert.equal(hol(2026, 7, 15), null);
  // без дня рождения — нет candles/birthdayUnit
  assert.deepEqual(seasonFor(at(2026, 7, 15, 12)), { season: 'summer', holiday: null });
  assert.deepEqual(seasonFor(at(2026, 7, 15, 12), null), { season: 'summer', holiday: null });
});

test('день рождения: первый год — каждый месяц, потом раз в год; сам день рождения — нет', () => {
  const born = at(2026, 3, 10, 9);
  const st = { born };
  const bd = (y, mo, d, h = 12) => seasonFor(at(y, mo, d, h), st);
  assert.equal(bd(2026, 3, 10).holiday, 'spring'); // день рождения — не праздник
  assert.deepEqual(bd(2026, 4, 10), { season: 'spring', holiday: 'birthday', candles: 1, birthdayUnit: 'month' });
  assert.equal(bd(2026, 4, 10, 0).holiday, 'birthday'); // с полуночи по локальному времени
  assert.equal(bd(2026, 4, 11, 0).holiday, 'spring');
  assert.equal(bd(2026, 4, 9, 23).holiday, 'spring');
  assert.deepEqual(bd(2027, 2, 10), { season: 'winter', holiday: 'birthday', candles: 11, birthdayUnit: 'month' });
  assert.deepEqual(bd(2027, 3, 10), { season: 'spring', holiday: 'birthday', candles: 1, birthdayUnit: 'year' });
  assert.equal(bd(2027, 4, 10).holiday, 'spring'); // 13 месяцев — уже не каждый месяц
  assert.equal(bd(2027, 9, 10).holiday, null);
  assert.deepEqual(bd(2028, 3, 10), { season: 'spring', holiday: 'birthday', candles: 2, birthdayUnit: 'year' });
  // день рождения важнее Нового года и Хэллоуина
  const dec = { born: at(2025, 12, 25, 10) };
  assert.equal(seasonFor(at(2026, 12, 25, 12), dec).holiday, 'birthday');
  assert.equal(seasonFor(at(2026, 12, 26, 12), dec).holiday, 'newyear');
  const oct = { born: at(2026, 9, 28, 10) };
  assert.equal(seasonFor(at(2026, 10, 28, 12), oct).holiday, 'birthday');
  // нет born / мусор — праздники как обычно
  assert.equal(seasonFor(at(2026, 12, 25, 12), {}).holiday, 'newyear');
  assert.equal(seasonFor(at(2026, 12, 25, 12), { born: 'x' }).holiday, 'newyear');
});

test('день рождения: в месяце нет такого дня → последний день месяца', () => {
  const jan31 = { born: at(2027, 1, 31, 10) };
  assert.equal(seasonFor(at(2027, 2, 28, 12), jan31).holiday, 'birthday'); // 2027 — невисокосный
  assert.equal(seasonFor(at(2027, 3, 31, 12), jan31).candles, 2);
  assert.equal(seasonFor(at(2027, 3, 28, 12), jan31).holiday, 'spring');
  assert.equal(seasonFor(at(2027, 4, 30, 12), jan31).candles, 3);
  const jan31leap = { born: at(2028, 1, 31, 10) };
  assert.equal(seasonFor(at(2028, 2, 28, 12), jan31leap).holiday, null); // 2028 — високосный: празднуем 29-го
  assert.equal(seasonFor(at(2028, 2, 29, 12), jan31leap).holiday, 'birthday');
  const feb29 = { born: at(2028, 2, 29, 10) };
  assert.deepEqual(seasonFor(at(2029, 2, 28, 12), feb29), { season: 'winter', holiday: 'birthday', candles: 1, birthdayUnit: 'year' });
  assert.equal(seasonFor(at(2029, 3, 1, 12), feb29).holiday, 'spring');
  assert.equal(seasonFor(at(2032, 2, 29, 12), feb29).candles, 4);
  assert.equal(seasonFor(at(2032, 2, 28, 12), feb29).holiday, null);
});

test('PALETTES: уникальные строки, green по умолчанию, палитры пар — из них', () => {
  assert.ok(PALETTES.length >= 2);
  assert.equal(new Set(PALETTES).size, PALETTES.length);
  assert.ok(PALETTES.every((p) => typeof p === 'string' && /^[a-z]+$/.test(p)));
  assert.equal(PALETTES[0], 'green');
  assert.ok(PALETTES.includes(DEFAULT_FACE.palette));
  assert.ok(PARTNER_PALETTES.every((p) => PALETTES.includes(p)));
});

test('COSMETICS: по возрастанию порога, уникальные ключи, есть hat/crown/glasses', () => {
  assert.ok(COSMETICS.length >= 3);
  for (const c of COSMETICS) {
    assert.deepEqual(Object.keys(c).sort(), ['at', 'key']);
    assert.ok(Number.isInteger(c.at) && c.at > 0);
    assert.match(c.key, /^[a-z]+$/);
  }
  assert.equal(new Set(COSMETICS.map((c) => c.key)).size, COSMETICS.length);
  assert.deepEqual(COSMETICS.map((c) => c.at), [...COSMETICS.map((c) => c.at)].sort((a, b) => a - b));
  for (const k of ['hat', 'crown', 'glasses']) assert.ok(COSMETICS.some((c) => c.key === k), k); // encodeVisit их ищет
});

test('drawFrog рисует все палитры, стадии и наряды без ошибок', () => {
  for (const palette of PALETTES) {
    for (const stage of ['tadpole', 'froglet', 'adult']) {
      drawFrog(ctxStub, 64, { ...DEFAULT_FACE, palette, stage });
      drawFrog(ctxStub, 16, { ...DEFAULT_FACE, palette, stage, hat: 'crown', glasses: true, scarf: true, partyHat: true, tongue: 1 });
    }
  }
  const now = at(2026, 12, 9, 12);
  const face = faceFor({ ...newState(now), eaten: 600 }, now);
  assert.equal(typeof face, 'object');
  drawFrog(ctxStub, 32, face);
});
