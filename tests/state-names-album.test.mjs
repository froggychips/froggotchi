// Имена (v0.5), альбом, декор, день рождения в статусе.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../state.js';
import { seasonFor } from '../frog.js';
import { at, H, D } from './helpers/time.mjs';

const { newState, advance, nightCheck, familyTick, encodeGift, decodeGift, giftFroglet, acceptGift, importState, statusKey,
  NAMES, nameOf, seedFrom, decorFor, DECOR, actions, cleanName, CLUTCH_AFTER, HATCH_AFTER, GROW_AFTER, LINGER, ALBUM_MAX } = S;
const T0 = at(2026, 12, 1, 12);
const upd = (s, now, keep = true) => {
  s = advance({ ...newState(now), ...s }, now); s = nightCheck(s, now); s = familyTick(s, now);
  if (keep) s = { ...s, satiety: 80, mood: 80, energy: 80, asleep: false };
  return s;
};
const adult = (now) => ({ ...newState(now), grown: true, born: now - 300 * D + 5 * H }); // без дня рождения
const withPartner = (now) => ({ ...adult(now), last: now, family: { ...S.newFamily(), care: { day: '2026-12-01', streak: 3 }, partner: { arrivedAt: now, palette: 'sky', from: null } } });

test('NAMES: по 30+ уникальных, nameOf', () => {
  for (const l of ['ru', 'en']) { assert.ok(NAMES[l].length >= 30); assert.equal(new Set(NAMES[l]).size, NAMES[l].length); assert.ok(NAMES[l].every((n) => n && [...n].length <= 20)); }
  assert.equal(NAMES.ru.length, NAMES.en.length);
  const m = { id: 'abc-1', nameSeed: 7 };
  assert.equal(nameOf(m, 'ru'), NAMES.ru[7]); assert.equal(nameOf(m, 'en'), NAMES.en[7]);
  assert.equal(nameOf(m, 'ru-RU'), NAMES.ru[7]); assert.equal(nameOf(m, 'de'), NAMES.en[7]); assert.equal(nameOf(m), NAMES.en[7]);
  assert.equal(nameOf({ ...m, name: 'Жора' }, 'en'), 'Жора');
  assert.equal(nameOf({ id: 'abc-1' }, 'ru'), nameOf({ id: 'abc-1', nameSeed: seedFrom('abc-1') }, 'ru')); // без зерна — от id
  assert.equal(seedFrom('abc-1'), seedFrom('abc-1')); assert.notEqual(seedFrom('abc-1'), seedFrom('abc-2'));
  assert.equal(nameOf(null, 'ru'), '');
  // разброс: по 100 id попадает в много разных имён
  const used = new Set(Array.from({ length: 100 }, (_, i) => nameOf({ nameSeed: seedFrom(`k${i}-0`) }, 'en')));
  assert.ok(used.size > 20, used.size);
});

test('rename + state.name', () => {
  assert.equal(newState(T0).name, '');
  let s = actions.rename(newState(T0), '  Ква​\u0007ся‮ ');
  assert.equal(s.name, 'Квася');
  s = actions.rename(s, 'я'.repeat(50)); assert.equal([...s.name].length, 20);
  assert.equal(actions.rename(s, 42).name, '');
  assert.equal(actions.rename(s, '😀'.repeat(30)).name, '😀'.repeat(20));
  const imp = importState({ satiety: 50, mood: 50, energy: 50, born: T0 - D, name: 'Бу\u0000ля' + 'x'.repeat(40) }, T0);
  assert.equal(imp.name, ('Буля' + 'x'.repeat(40)).slice(0, 20));
  assert.equal(importState({ satiety: 50, mood: 50, energy: 50, born: T0 - D, name: 5 }, T0).name, '');
});

test('новые лягушата получают nameSeed от id; прыжок = по часам (с альбомом)', () => {
  const start = withPartner(T0);
  const one = upd(start, T0 + 4 * D, false);
  assert.ok(one.family.brood.length >= 3);
  for (const m of one.family.brood) { assert.equal(m.nameSeed, seedFrom(m.id)); assert.equal(m.name, ''); }
  assert.equal(typeof one.family.partner.nameSeed, 'number');
  for (const jump of [5 * D + 1, 12 * D, 20 * D]) {
    const j = upd(start, T0 + jump, false);
    let h = start; for (let n = T0; n <= T0 + jump; n += H) h = upd(h, n); h = upd(h, T0 + jump);
    assert.deepEqual(j.family.album, h.family.album, `album @${jump / D}d`);
    assert.deepEqual(j.family.brood, h.family.brood);
  }
  const s12 = upd(start, T0 + 12 * D, false).family;
  const rel = s12.album.filter((e) => e.kind === 'released');
  assert.equal(rel.length, s12.released);
  const leftAt = T0 + CLUTCH_AFTER + HATCH_AFTER + GROW_AFTER + LINGER;
  assert.ok(rel.filter((e) => e.at === leftAt).length >= 3, 'первый выводок в альбоме');
  for (const e of rel) {
    assert.equal(e.at - e.born, GROW_AFTER + LINGER);
    assert.equal(e.nameSeed, seedFrom(e.id)); assert.equal(e.name, ''); assert.ok(!('from' in e) && !('to' in e));
  }
  // идемпотентность
  assert.deepEqual(familyTick(upd(start, T0 + 12 * D, false), T0 + 12 * D).family, upd(start, T0 + 12 * D, false).family);
});

test('миграция: старые члены семьи без nameSeed', () => {
  const old = { ...adult(T0), last: T0, family: { ...S.newFamily(), care: { day: '2026-12-01', streak: 3 },
    partner: { arrivedAt: T0 - D, palette: 'rose', from: null },
    brood: [{ id: 'k1-0', hatchedAt: T0 - 50 * H, palette: 'sky' }, { id: 'k1-1', hatchedAt: T0 - 50 * H, palette: 'green', name: 'Зюзя' }],
    guests: [{ id: 'gg', arrivedAt: T0, palette: 'sand', from: 'a', born: T0 }] } };
  delete old.family.album; // совсем старое
  const s = familyTick(old, T0);
  assert.deepEqual(s.family.album, []);
  assert.equal(s.family.brood[0].nameSeed, seedFrom('k1-0')); assert.equal(s.family.brood[0].name, '');
  assert.equal(s.family.brood[1].name, 'Зюзя');
  assert.equal(s.family.guests[0].nameSeed, seedFrom('gg'));
  assert.equal(typeof s.family.partner.nameSeed, 'number'); assert.equal(s.family.partner.name, '');
  // детерминированно и стабильно
  assert.deepEqual(familyTick(old, T0 + H).family.partner, s.family.partner);
  assert.equal(familyTick(s, T0), s, 'повторно — без изменений (тот же объект)');
  // уходящий без зерна уносит имя в альбом
  const gone = familyTick(old, T0 + 30 * H);
  const e = gone.family.album.find((x) => x.id === 'k1-1');
  assert.equal(e.kind, 'released'); assert.equal(e.name, 'Зюзя'); assert.equal(e.at, T0 - 50 * H + GROW_AFTER + LINGER);
});

test('подарок: имя необязательно, гость получает имя; альбом gifted/guest', () => {
  let s = upd(withPartner(T0), T0 + 4 * D, false);
  const m = s.family.brood[0];
  // без имени — имя не кладётся в код, получатель выведет то же зерно из id
  let r = giftFroglet(s, m.id, 'Ярик', T0 + 4 * D, '  Маше\u0007 ');
  let g = decodeGift(r.gift); assert.equal(g.name, ''); assert.ok(!JSON.parse(Buffer.from(r.gift.slice(6), 'base64url')).name);
  const ga = r.state.family.album.at(-1);
  assert.deepEqual(ga, { id: m.id, name: '', nameSeed: m.nameSeed, palette: m.palette, born: m.hatchedAt, at: T0 + 4 * D, kind: 'gifted', to: 'Маше' });
  assert.ok(!('to' in giftFroglet(s, m.id, 'Я', T0 + 4 * D).state.family.album.at(-1)), 'без to — поля нет');
  let friend = adult(T0 + 4 * D);
  const a = acceptGift(friend, r.gift, T0 + 4 * D).state;
  const guest = a.family.guests[0];
  assert.equal(guest.nameSeed, m.nameSeed); assert.equal(nameOf(guest, 'ru'), nameOf(m, 'ru'));
  assert.deepEqual(a.family.album, [{ id: m.id, name: '', nameSeed: m.nameSeed, palette: m.palette, born: m.hatchedAt, at: T0 + 4 * D, kind: 'guest', from: 'Ярик' }]);
  // с именем
  s = { ...s, family: { ...s.family, brood: s.family.brood.map((x, i) => (i === 1 ? { ...x, name: 'Бульбулятор-Великолепный' } : x)) } };
  r = giftFroglet(s, s.family.brood[1].id, 'Я', T0 + 4 * D);
  g = decodeGift(r.gift); assert.equal(g.name, 'Бульбулятор-Великолеп'.slice(0, 20)); assert.equal([...g.name].length, 20);
  const a2 = acceptGift(adult(T0), r.gift, T0 + 4 * D).state;
  assert.equal(a2.family.guests[0].name, g.name); assert.equal(nameOf(a2.family.guests[0], 'en'), g.name);
  assert.equal(a2.family.album[0].name, g.name);
  // старый код без name и мусорный name
  const enc = (o) => 'FROG1.' + Buffer.from(JSON.stringify(o)).toString('base64url');
  assert.equal(decodeGift(enc({ v: 1, id: 'a', palette: 'sky', born: 5, from: 'x' })).name, '');
  assert.equal(decodeGift(enc({ v: 1, id: 'a', palette: 'sky', born: 5, name: null })).name, '');
  assert.equal(decodeGift(enc({ v: 1, id: 'a', palette: 'sky', born: 5, name: 7 })), null);
  assert.equal(decodeGift(enc({ v: 1, id: 'a', palette: 'sky', born: 5, name: 'Ты‮к' })).name, 'Тык');
  assert.equal(decodeGift(encodeGift({ id: 'a', palette: 'sky', born: 5, from: 'x', name: 'Пип' })).name, 'Пип');
});

test('альбом: partner (гость → пара, забота), лимит 200', () => {
  // пара за заботу
  let s = { ...adult(T0), last: T0 };
  for (let n = T0; n <= T0 + 3 * D; n += H) s = upd(s, n);
  const p = s.family.partner; assert.ok(p);
  const pe = s.family.album.filter((e) => e.kind === 'partner');
  assert.equal(pe.length, 1);
  assert.deepEqual(pe[0], { id: `p-${p.arrivedAt.toString(36)}`, name: '', nameSeed: p.nameSeed, palette: p.palette, born: p.arrivedAt, at: p.arrivedAt, kind: 'partner' });
  // гость → пара: с from и именем гостя
  let q = { ...adult(T0), last: T0 };
  q = acceptGift(q, encodeGift({ id: 'abc-1', palette: 'rose', born: T0 - 50 * H, from: 'Петя', name: 'Лупа' }), T0).state;
  q = upd(q, T0 + 3 * D, false);
  assert.equal(q.family.partner.name, 'Лупа');
  assert.deepEqual(q.family.album.map((e) => [e.kind, e.id, e.at, e.from, e.name]), [['guest', 'abc-1', T0, 'Петя', 'Лупа'], ['partner', 'abc-1', T0 + 10 * H, 'Петя', 'Лупа']]);
  assert.equal(nameOf(q.family.partner, 'ru'), 'Лупа');
  // лимит
  let z = adult(T0);
  for (let i = 0; i < 230; i++) { z = acceptGift(z, encodeGift({ id: 'n' + i, palette: 'sand', born: T0, from: 'a' }), T0).state; z.family.guests = []; }
  assert.equal(z.family.album.length, ALBUM_MAX); assert.equal(z.family.album[0].id, 'n30'); assert.equal(z.family.album.at(-1).id, 'n229');
});

test('importState/cleanFamily чистят album и имена', () => {
  const good = { id: 'k1-0', name: 'Бу', nameSeed: 5, palette: 'sky', born: T0 - 3 * D, at: T0 - D, kind: 'released' };
  const raw = { satiety: 50, mood: 50, energy: 50, born: T0 - 9 * D, family: {
    brood: [{ id: 'a', hatchedAt: T0 - H, palette: 'sky', name: 'X\u0007y', nameSeed: 3 }, { id: 'b', hatchedAt: T0 - H, palette: 'sky', nameSeed: -1, name: 5 }],
    partner: { arrivedAt: T0 - D, palette: 'rose', from: null, nameSeed: 1.5, name: 'P' },
    album: [good, { ...good, id: 'x', kind: 'bogus' }, { ...good, id: '../x' }, { ...good, id: 'y', palette: 'pink' }, { ...good, id: 'z', at: T0 + 9 * D },
      { ...good, id: 'w', born: 'x' }, null, 5, { ...good, id: 'v', kind: 'gifted', to: 'Ма\u0000ше', from: '', nameSeed: 'q', name: 'n'.repeat(40), extra: 1 },
      { ...good, id: 'u', born: T0 + 5 * D, kind: 'guest', from: 'Петя' }],
  } };
  const f = importState(raw, T0).family;
  assert.deepEqual(f.brood, [{ id: 'a', hatchedAt: T0 - H, palette: 'sky', nameSeed: 3, name: 'Xy' }, { id: 'b', hatchedAt: T0 - H, palette: 'sky' }]);
  assert.deepEqual(f.partner, { arrivedAt: T0 - D, palette: 'rose', from: null, name: 'P' });
  assert.deepEqual(f.album, [good,
    { id: 'v', name: 'n'.repeat(20), nameSeed: seedFrom('v'), palette: 'sky', born: T0 - 3 * D, at: T0 - D, kind: 'gifted', to: 'Маше' },
    { id: 'u', name: 'Бу', nameSeed: 5, palette: 'sky', born: T0 - D, at: T0 - D, kind: 'guest', from: 'Петя' }]);
  assert.deepEqual(importState({ ...raw, family: { album: 'x' } }, T0).family.album, []);
  const big = Array.from({ length: 300 }, (_, i) => ({ ...good, id: 'a' + i }));
  const fb = importState({ ...raw, family: { album: big } }, T0).family.album;
  assert.equal(fb.length, 200); assert.equal(fb[0].id, 'a100');
  // после familyTick все получают зерно
  const s = familyTick(importState(raw, T0), T0);
  assert.equal(s.family.brood[1].nameSeed, seedFrom('b')); assert.equal(s.family.brood[1].name, '');
  assert.equal(typeof s.family.partner.nameSeed, 'number'); assert.equal(s.family.partner.name, 'P');
});


test('statusKey: status_birthday после sleeping', () => {
  const now = at(2026, 12, 4, 12);
  const yr = { ...newState(now), born: at(2025, 12, 4, 9), satiety: 70, mood: 70, energy: 70 };
  assert.equal(seasonFor(now, yr).holiday, 'birthday');
  assert.equal(statusKey(yr, now), 'status_birthday');
  assert.equal(statusKey({ ...yr, asleep: true }, now), 'status_sleeping');
  assert.equal(statusKey({ ...yr, satiety: 5, tabs: 99 }, now), 'status_birthday');
  assert.equal(statusKey({ ...yr, focusUntil: now + 1000 }, now), 'status_birthday');
  assert.equal(statusKey(yr, at(2026, 12, 5, 12)), 'status_ok');
  // первый год — каждый месяц, но не в сам день рождения
  const mo = { ...yr, born: at(2026, 11, 4, 9) };
  assert.equal(statusKey(mo, now), 'status_birthday');
  assert.equal(statusKey({ ...yr, born: at(2026, 12, 4, 9) }, now), 'status_ok');
  // без state — как раньше
  const nob = { ...yr }; delete nob.born; assert.equal(statusKey(nob, now), 'status_ok');
});
