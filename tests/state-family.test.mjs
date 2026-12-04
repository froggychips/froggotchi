// Семья (v0.4): забота, пара, икра, выводок, подарки, гости; прыжок во времени = по часам.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../state.js';
import { at, H, D } from './helpers/time.mjs';

const { newState, advance, nightCheck, familyTick, broodStage, encodeGift, decodeGift, giftFroglet, acceptGift, importState, statusKey,
  CARE_DAYS, CLUTCH_AFTER, CLUTCH_EVERY, HATCH_AFTER, GROW_AFTER, LINGER, GUEST_ADULT, diarySummary } = S;
const T0 = at(2026, 12, 1, 12);
// «как background.update»: advance → nightCheck → familyTick
const upd = (s, now, keep = true) => {
  s = advance({ ...newState(now), ...s }, now); s = nightCheck(s, now); s = familyTick(s, now);
  if (keep) s = { ...s, satiety: 80, mood: 80, energy: 80, asleep: false }; // хорошо заботятся
  return s;
};
const adult = (now) => ({ ...newState(now), grown: true });

test('старое состояние без family — дефолт, не падает', () => {
  const old = { ...newState(T0) }; delete old.family;
  const s = familyTick(old, T0);
  assert.equal(s.family.partner, null); assert.equal(s.family.care.streak, 1);
  assert.deepEqual(s.family.brood, []);
  const imp = importState({ satiety: 50, mood: 50, energy: 50, born: T0 - 1e6 }, T0);
  assert.deepEqual(imp.family, S.newFamily());
});

test('полный цикл по часам', () => {
  let s = adult(T0); s.last = T0;
  const seen = []; let partnerAt = null;
  const statuses = new Set();
  for (let now = T0; now <= T0 + 12 * D; now += H) {
    s = upd(s, now);
    const f = s.family;
    if (f.partner && !partnerAt) partnerAt = f.partner.arrivedAt;
    const k = `${f.partner ? 'P' : '-'}${f.clutch ? 'C' : '-'}${f.brood.map((m) => broodStage(m, now)[0]).join('')}`;
    if (seen.at(-1)?.k !== k) seen.push({ k, h: (now - T0) / H });
    statuses.add(statusKey(s, now));
  }
  // пара — на 3-й проверке дня (день 1, 2, 3 → 03.12 00:00)
  assert.equal(partnerAt, at(2026, 12, 3, 0));
  assert.ok(['rose', 'sky', 'sand'].includes(s.family.partner.palette));
  const f = s.family;
  assert.equal(f.lastClutchAt, partnerAt + CLUTCH_AFTER + CLUTCH_EVERY);
  assert.ok(f.released >= 3 && f.released <= 5, 'первый выводок ушёл');
  for (const st of ['status_partner_new', 'status_eggs', 'status_tadpoles', 'status_froglets']) assert.ok(statuses.has(st), st);
  assert.ok(seen.length > 5, seen.map((x) => `${x.h}h:${x.k}`).join(' '));
  const log = Object.values(s.log).reduce((a, e) => a + e.released, 0);
  assert.equal(log, f.released);
  assert.equal(diarySummary(s, T0 + 12 * D).released, f.released);
});

const withPartner = (now) => {
  const s = adult(now);
  return { ...s, last: now, family: { ...S.newFamily(), care: { day: '2026-12-01', streak: 3 }, partner: { arrivedAt: now, palette: 'sky', from: null } } };
};

test('прыжок через 5 дней одним advance = то же, что по часам', () => {
  const start = withPartner(T0);
  for (const jump of [3 * D + 2 * H, 4.5 * D, 5 * D + 1, 12 * D]) {
    const one = upd(start, T0 + jump, false);
    let h = start; for (let n = T0; n <= T0 + jump; n += H) h = upd(h, n); h = upd(h, T0 + jump);
    assert.deepEqual(one.family.brood, h.family.brood, `brood @${jump / H}h`);
    assert.equal(one.family.released, h.family.released);
    assert.deepEqual(one.family.clutch, h.family.clutch);
    assert.equal(one.family.lastClutchAt, h.family.lastClutchAt);
  }
  const s5 = upd(start, T0 + 4.5 * D, false).family;
  assert.equal(s5.clutch, null); assert.ok(s5.brood.length >= 3);
  assert.ok(s5.brood.every((m) => m.hatchedAt === T0 + CLUTCH_AFTER + HATCH_AFTER && broodStage(m, T0 + 4.5 * D) === 'froglet'));
  const s5b = upd(start, T0 + 5 * D + 1, false);
  assert.equal(s5b.family.brood.length, 0); assert.ok(s5b.family.released >= 3);
  // released записан в день ухода, а не в день открытия браузера
  const leftDay = new Date(T0 + CLUTCH_AFTER + HATCH_AFTER + GROW_AFTER + LINGER);
  const key = `${leftDay.getFullYear()}-${String(leftDay.getMonth() + 1).padStart(2, '0')}-${String(leftDay.getDate()).padStart(2, '0')}`;
  assert.equal(s5b.log[key].released, s5b.family.released);
  // 12 дней: первый выводок ушёл, вторая кладка уже вылупилась и подросла
  const s12 = upd(start, T0 + 12 * D, false).family;
  const laid2 = T0 + CLUTCH_AFTER + CLUTCH_EVERY;
  assert.equal(s12.lastClutchAt, laid2);
  assert.ok(s12.brood.every((m) => m.hatchedAt === laid2 + HATCH_AFTER));
  // идемпотентность
  const again = familyTick(upd(start, T0 + 12 * D, false), T0 + 12 * D);
  assert.deepEqual(again.family, upd(start, T0 + 12 * D, false).family);
});

test('broodStage границы', () => {
  const m = { hatchedAt: 0 };
  assert.equal(broodStage(m, GROW_AFTER - 1), 'tadpole');
  assert.equal(broodStage(m, GROW_AFTER), 'froglet');
  assert.equal(broodStage(m, GROW_AFTER + LINGER - 30 * 60e3 - 1), 'froglet');
  assert.equal(broodStage(m, GROW_AFTER + LINGER - 30 * 60e3), 'leaving');
  assert.equal(broodStage(m, GROW_AFTER + LINGER), 'gone');
});

test('CLUTCH_EVERY: следующая кладка не раньше чем через 7 дней', () => {
  let s = withPartner(T0);
  s.family.lastClutchAt = T0 - 2 * D; // недавно уже была
  s = upd(s, T0 + 2 * D, false);
  assert.equal(s.family.clutch, null);
  s = upd(s, T0 + 5 * D - 1, false); assert.equal(s.family.clutch, null);
  s = upd(s, T0 + 5 * D, false); assert.deepEqual(s.family.clutch?.laidAt, T0 + 5 * D);
  assert.ok(s.family.clutch.size >= 3 && s.family.clutch.size <= 5);
});

test('пара не уходит при плохом уходе; streak сбрасывается', () => {
  let s = withPartner(T0);
  s = { ...s, satiety: 10, mood: 10 };
  s = upd(s, T0 + 30 * D, false);
  assert.ok(s.family.partner); assert.equal(s.family.care.streak, 0);
});

test('нет пары у не-взрослой лягушки; пропуск дня обнуляет серию', () => {
  let s = { ...newState(T0), last: T0 };   // только что родилась
  for (let n = T0; n <= T0 + 59 * H; n += H) s = upd(s, n); // до 60 ч — ещё не взрослая
  assert.equal(s.family.care.streak, 3); assert.equal(s.family.partner, null);
  s = upd(s, T0 + 60 * H);                 // выросла — пара сразу (серия уже есть)
  assert.equal(s.family.partner.arrivedAt, T0 + 60 * H);
  let g = adult(T0); g.last = T0;
  g = familyTick(g, T0); g = familyTick(g, T0 + D); assert.equal(g.family.care.streak, 2);
  g = familyTick(g, T0 + 3 * D); // 03.12 пропущено (шкалы в порядке, но серия заново)
  assert.equal(g.family.care.streak, 1);
});

test('гость стал парой (приоритетнее заботы), arrivedAt = когда вырос', () => {
  let s = adult(T0); s.last = T0;
  const code = encodeGift({ id: 'abc-1', palette: 'rose', born: T0 - 50 * H, from: 'Петя' });
  const r = acceptGift(s, code, T0); assert.ok(!r.error);
  s = r.state; assert.equal(s.family.guests.length, 1);
  s = upd(s, T0 + 5 * H, false);
  assert.equal(s.family.partner, null);
  s = upd(s, T0 + 3 * D, false);
  assert.equal(s.family.guests.length, 0);
  // v5: пара наследует имя гостя (nameSeed из id гостя)
  assert.deepEqual(s.family.partner, { arrivedAt: T0 + 10 * H, palette: 'rose', from: 'Петя', name: '', nameSeed: S.seedFrom('abc-1'), origin: 'abc-1' });
  // и дальше по таймлайну от arrivedAt гостя
  assert.equal(s.family.lastClutchAt, T0 + 10 * H + CLUTCH_AFTER);
  // у неё уже есть пара — второй гость остаётся гостем
  const r2 = acceptGift(s, encodeGift({ id: 'zz', palette: 'sand', born: T0, from: 'x' }), T0 + 3 * D);
  const s2 = upd(r2.state, T0 + 10 * D, false);
  assert.equal(s2.family.guests.length, 1);
});

test('gift encode/decode + мусор', () => {
  const evil = 'Ва\u0000ся‮\n' + 'x'.repeat(100);
  const code = encodeGift({ id: 'q1-0', palette: 'sky', born: 1234567890123, from: evil });
  assert.ok(code.startsWith('FROG1.')); assert.match(code.slice(6), /^[A-Za-z0-9_-]+$/);
  const g = decodeGift('  ' + code + '\n');
  assert.equal(g.id, 'q1-0'); assert.equal(g.palette, 'sky'); assert.equal(g.born, 1234567890123);
  assert.equal(g.from, ('Вася' + 'x'.repeat(100)).slice(0, 24)); assert.equal([...g.from].length, 24);
  const enc = (o) => 'FROG1.' + Buffer.from(JSON.stringify(o)).toString('base64url');
  for (const bad of [null, 42, '', 'FROG1.', 'FROG2.' + code.slice(6), code + '!', 'FROG1.' + 'A'.repeat(700), 'FROG1.%%%', 'FROG1.bm9wZQ',
    enc([1]), enc({ v: 2, id: 'a', palette: 'sky', born: 1 }), enc({ v: 1, id: '../x', palette: 'sky', born: 1 }),
    enc({ v: 1, id: 'a', palette: 'pink', born: 1 }), enc({ v: 1, id: 'a', palette: 'sky', born: 'x' }), enc({ v: 1, id: 'a', palette: 'sky', born: -1 }),
    enc({ v: 1, id: 'a', palette: 'sky', born: 1, from: {} }), 'FROG1.' + Buffer.from([0xff, 0xfe]).toString('base64url')]) {
    assert.equal(decodeGift(bad), null, String(bad).slice(0, 40));
  }
  assert.equal(decodeGift(enc({ v: 1, id: 'a', palette: 'green', born: 5 })).from, '');
});

test('acceptGift full/duplicate/invalid', () => {
  let s = adult(T0);
  const c = (id) => encodeGift({ id, palette: 'sand', born: T0, from: 'a' });
  for (const id of ['g1', 'g2', 'g3']) { const r = acceptGift(s, c(id), T0); assert.ok(!r.error); s = r.state; }
  assert.equal(acceptGift(s, c('g4'), T0).error, 'full');
  assert.equal(acceptGift(s, c('g2'), T0).error, 'duplicate');
  assert.equal(acceptGift(s, 'junk', T0).error, 'invalid');
  // гость ушёл в пару — повторно его же принять нельзя
  s = upd(s, T0 + 4 * D, false);
  assert.equal(s.family.guests.length, 2);
  assert.equal(acceptGift(s, c('g1'), T0).error, 'duplicate');
  // acceptedIds не больше 50
  let z = adult(T0);
  for (let i = 0; i < 60; i++) { z = acceptGift(z, c('n' + i), T0).state; z.family.guests = []; }
  assert.equal(z.family.acceptedIds.length, 50); assert.equal(z.family.acceptedIds[0], 'n10');
});

test('giftFroglet: только froglet/leaving', () => {
  let s = upd(withPartner(T0), T0 + 3 * D, false); // головастики
  const id = s.family.brood[0].id;
  assert.equal(giftFroglet(s, id, 'a', T0 + 3 * D).error, 'not_giftable');
  assert.equal(giftFroglet(s, 'nope', 'a', T0 + 4 * D).error, 'not_giftable');
  s = upd(s, T0 + 4 * D, false);
  const n = s.family.brood.length;
  const r = giftFroglet(s, id, 'Я', T0 + 4 * D);
  assert.equal(r.state.family.brood.length, n - 1); assert.equal(r.state.family.gifted, 1);
  assert.equal(decodeGift(r.gift).id, id); assert.equal(decodeGift(r.gift).born, s.family.brood[0].hatchedAt);
  assert.equal(r.state.log['2026-12-05'].gifted, 1);
  // ушедших стало меньше на подаренного
  const fin = upd(r.state, T0 + 6 * D, false);
  assert.equal(fin.family.released, n - 1);
});

test('importState чистит family', () => {
  const raw = { satiety: 50, mood: 50, energy: 50, born: T0 - 9 * D, grown: true, family: {
    care: { day: 'bad', streak: 'x' }, partner: { arrivedAt: T0 - D, palette: 'rose', from: 'A\u0007B' },
    clutch: { laidAt: T0 - 2 * H, size: 99 },
    brood: [{ id: 'a', hatchedAt: T0 - H, palette: 'sky' }, { id: 'a', hatchedAt: T0, palette: 'sky' }, { id: 'b', hatchedAt: 'x', palette: 'sky' }, null, 5, { id: 'c', hatchedAt: T0 + 9 * D, palette: 'sky' }],
    guests: [{ id: 'g', arrivedAt: T0, palette: 'sand', from: 7, born: T0 + 5 }, { id: 'h', arrivedAt: T0, palette: 'nope', born: 1 }, 1, 2, 3, 4],
    lastClutchAt: 'x', released: -5, gifted: 3.7, acceptedIds: ['ok', '<x>', 'ok', 5], extra: 'drop' } };
  const s = importState(raw, T0);
  const f = s.family;
  assert.deepEqual(f.care, { day: null, streak: 0 });
  assert.deepEqual(f.partner, { arrivedAt: T0 - D, palette: 'rose', from: 'AB' });
  assert.equal(f.clutch.size, 5);
  assert.deepEqual(f.brood, [{ id: 'a', hatchedAt: T0 - H, palette: 'sky' }]);
  assert.deepEqual(f.guests, [{ id: 'g', arrivedAt: T0, palette: 'sand', from: '', born: T0 }]);
  assert.equal(f.lastClutchAt, null); assert.equal(f.released, 0); assert.equal(f.gifted, 3);
  assert.deepEqual(f.acceptedIds, ['ok']); assert.ok(!('extra' in f));
  for (const junk of [5, 'x', [], null, { brood: 'x', guests: {}, partner: [], care: 7 }]) {
    assert.deepEqual(importState({ ...raw, family: junk }, T0).family, S.newFamily());
  }
  // клад без пары — выкидываем
  assert.equal(importState({ ...raw, family: { clutch: { laidAt: T0, size: 4 } } }, T0).family.clutch, null);
  familyTick(s, T0 + 30 * D); // не падает
});

test('statusKey: семья ниже забот, выше ok/happy', () => {
  const now = T0 + 2 * H;
  let s = { ...withPartner(T0), satiety: 70, mood: 70, energy: 70 };
  assert.equal(statusKey(s, now), 'status_partner_new');
  assert.equal(statusKey({ ...s, satiety: 10 }, now), 'status_hungry');
  assert.equal(statusKey({ ...s, tabs: 99 }, now), 'status_tabs');
  assert.equal(statusKey({ ...s, mood: 90, satiety: 90 }, now), 'status_partner_new'); // выше happy
  assert.equal(statusKey(s, T0 + 13 * H), 'status_ok');
  s = { ...s, family: { ...s.family, clutch: { laidAt: T0, size: 4 } } };
  assert.equal(statusKey(s, T0 + 13 * H), 'status_eggs');
  s = { ...s, family: { ...s.family, clutch: null, brood: [{ id: 'a', hatchedAt: T0, palette: 'green' }] } };
  assert.equal(statusKey(s, T0 + 13 * H), 'status_tadpoles');
  assert.equal(statusKey(s, T0 + GROW_AFTER), 'status_froglets');
  assert.equal(statusKey(s, T0 + GROW_AFTER + LINGER), 'status_ok');
  const old = { ...newState(T0) }; delete old.family;
  assert.equal(statusKey(old, T0), 'status_ok');
});
