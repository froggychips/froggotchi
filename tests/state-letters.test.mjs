// «Почта пруда» (v0.7): письма POND2, полочка, лягушка друга, весточки (родословная и от ушедших).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../state.js';
import { at, H, D, ymd } from './helpers/time.mjs';

const { newState, familyTick, giftFroglet, acceptGift, encodeLetter, decodeLetter, codeKind, visitFromCode, openLetter, newsTick,
  cleanNote, statusKey, statusArgs, importState, encodeVisit, decodeVisit, encodeGift, badgesTick, actions,
  LETTER_PREFIX, NOTE_MAX, SOUVENIRS, SHELF_MAX, BUDDY_FOR, WANDER_TPL } = S;
const T0 = at(2026, 12, 9, 12);
const adult = (now = T0) => ({ ...newState(now), grown: true, born: now - 300 * D, satiety: 70, mood: 70, energy: 70, last: now });
const enc = (o) => LETTER_PREFIX + Buffer.from(JSON.stringify(o)).toString('base64url');
const stats = (s) => [s.satiety, s.mood, s.energy];

test('константы', () => {
  assert.equal(LETTER_PREFIX, 'POND2.'); assert.equal(NOTE_MAX, 80); assert.equal(SHELF_MAX, 12); assert.equal(BUDDY_FOR, 2 * H);
  assert.deepEqual(SOUVENIRS, ['shell', 'pebble', 'feather', 'acorn', 'bottle', 'clover']); assert.equal(WANDER_TPL, 16);
});

test('cleanNote: управляющие/bidi, пробелы, ≤ 80 code points', () => {
  assert.equal(cleanNote('  привет\n\n  пруд\t! '), 'привет пруд !');
  assert.equal(cleanNote('a‮b​c\u0007d⁦e'), 'abcde');
  assert.equal([...cleanNote('🐸'.repeat(100))].length, 80);
  assert.equal(cleanNote(5), ''); assert.equal(cleanNote(null), '');
});

test('encodeLetter/decodeLetter: round-trip, визит = encodeVisit, фокусы дня', () => {
  let s = { ...adult(), name: 'Квася', eaten: 230 };
  s.log = { [ymd(T0)]: { focus: 3 } };
  const code = encodeLetter(s, T0, 'ru', { note: ' Привет\nиз пруда ', souvenir: 'shell' });
  assert.ok(code.startsWith('POND2.')); assert.ok(code.length <= S.LETTER_MAX_LEN);
  const l = decodeLetter(code);
  assert.equal(l.v, 2); assert.equal(l.at, T0); assert.equal(l.from, 'Квася'); assert.equal(l.palette, 'green');
  assert.equal(l.note, 'Привет из пруда'); assert.equal(l.souvenir, 'shell');
  assert.deepEqual(l.visit, decodeVisit(encodeVisit(s, T0, 'ru')));
  assert.deepEqual(l.focus, { n: 3, day: ymd(T0) });
  assert.deepEqual(l.lineage, { partner: null, guests: [], brood: { tadpoles: 0, froglets: 0 }, eggs: false });
  assert.match(l.lid, /^[A-Za-z0-9_-]{1,40}$/);
  assert.equal(decodeLetter(`  ${code}\n`).lid, l.lid, 'lid детерминирован');
  assert.notEqual(decodeLetter(encodeLetter(s, T0, 'ru', { note: 'другое' })).lid, l.lid);
  assert.notEqual(decodeLetter(encodeLetter(s, T0 + 1, 'ru', { note: ' Привет\nиз пруда ', souvenir: 'shell' })).lid, l.lid);
  // опции: без пруда, без фокусов, без записки/сувенира
  const bare = decodeLetter(encodeLetter(s, T0, 'en', { pond: false, focus: false, souvenir: 'rock' }));
  assert.equal(bare.visit, null); assert.equal(bare.focus, null); assert.equal(bare.note, ''); assert.equal(bare.souvenir, null);
  // нет фокусов сегодня — focus: null; больше 50 — 50
  assert.equal(decodeLetter(encodeLetter({ ...s, log: {} }, T0)).focus, null);
  assert.equal(decodeLetter(encodeLetter({ ...s, log: { [ymd(T0)]: { focus: 99 } } }, T0)).focus.n, 50);
  // длинная записка режется
  assert.equal([...decodeLetter(encodeLetter(s, T0, 'en', { note: 'x'.repeat(300) })).note].length, 80);
});

test('decodeLetter: мусор, длина, чужие типы → null', () => {
  const good = { v: 2, at: T0, from: 'A', palette: 'sky', note: 'hi', souvenir: 'acorn', visit: null, focus: null, lineage: null };
  assert.ok(decodeLetter(enc(good)));
  // незнакомая строка-сувенир — без сувенира; записка/имя чистятся
  assert.equal(decodeLetter(enc({ ...good, souvenir: 'dragon' })).souvenir, null);
  assert.equal(decodeLetter(enc({ ...good, from: 'x‮'.repeat(40) })).from, 'x'.repeat(20));
  assert.equal(decodeLetter(enc({ ...good, from: undefined })).from, '');
  const visitCode = encodeVisit(adult(), T0);
  for (const bad of [null, 42, '', 'POND2.', 'POND2.!!!', 'POND2.' + 'A'.repeat(2100), visitCode, visitCode.replace('POND1.', 'POND2.'),
    'FROG1.abc', enc([1]), 'POND2.' + Buffer.from('nope').toString('base64url'), 'POND2.' + Buffer.from([0xff, 0xfe]).toString('base64url'),
    enc({ ...good, v: 1 }), enc({ ...good, at: -1 }), enc({ ...good, at: 'x' }), enc({ ...good, from: 5 }), enc({ ...good, palette: 'red' }),
    enc({ ...good, note: {} }), enc({ ...good, souvenir: 1 }), enc({ ...good, visit: { v: 1 } }), enc({ ...good, visit: 'x' }),
    enc({ ...good, focus: { n: 0, day: '2026-12-09' } }), enc({ ...good, focus: { n: 51, day: '2026-12-09' } }),
    enc({ ...good, focus: { n: 2.5, day: '2026-12-09' } }), enc({ ...good, focus: { n: 2, day: 'вчера' } }), enc({ ...good, focus: 3 }),
    enc({ ...good, lineage: [] }), enc({ ...good, lineage: { partner: 'bad id!' } }), enc({ ...good, lineage: { guests: ['a', 'b', 'c', 'd'] } }),
    enc({ ...good, lineage: { guests: [1] } }), enc({ ...good, lineage: { brood: { tadpoles: -1 } } }), enc({ ...good, lineage: { eggs: 'yes' } })]) {
    assert.equal(decodeLetter(bad), null, String(bad).slice(0, 80));
  }
});

test('codeKind / visitFromCode: POND2, POND1 и FROG1 по-прежнему', () => {
  const s = { ...adult(), name: 'Ква' };
  const letter = encodeLetter(s, T0);
  const visit = encodeVisit(s, T0);
  const gift = encodeGift({ id: 'abc-1', palette: 'sky', born: T0 - D, from: 'X' });
  assert.equal(codeKind(letter), 'letter'); assert.equal(codeKind(visit), 'visit'); assert.equal(codeKind(gift), 'gift');
  assert.equal(codeKind('POND2.zzz'), null); assert.equal(codeKind(''), null); assert.equal(codeKind(null), null);
  assert.deepEqual(visitFromCode(visit), decodeVisit(visit));
  assert.deepEqual(visitFromCode(letter), decodeVisit(visit));
  assert.equal(visitFromCode(encodeLetter(s, T0, 'en', { pond: false })), null);
  assert.equal(visitFromCode(gift), null);
  // FROG1 — старое поведение
  assert.equal(acceptGift(adult(), gift, T0).state.family.guests.length, 1);
});

test('openLetter: почта, полочка, duplicate, invalid; статы не меняются', () => {
  const friend = { ...adult(), name: 'Катя', log: { [ymd(T0)]: { focus: 4 } } };
  let s = adult(T0 + H);
  const r = openLetter(s, encodeLetter(friend, T0, 'ru', { note: 'Держи ракушку', souvenir: 'shell' }), T0 + H);
  assert.equal(r.error, undefined);
  s = r.state;
  assert.deepEqual(stats(s), stats(adult(T0 + H)));
  assert.equal(r.letter.from, 'Катя');
  assert.deepEqual(s.mail.received, [{ lid: r.letter.lid, at: T0 + H, sentAt: T0, from: 'Катя', palette: 'green', note: 'Держи ракушку', souvenir: 'shell', focusN: 4 }]);
  assert.deepEqual(s.mail.seen, [r.letter.lid]); assert.equal(s.mail.sent, 0);
  assert.deepEqual(s.shelf, [{ kind: 'shell', from: 'Катя', at: T0 + H, lid: r.letter.lid }]);
  // повтор того же кода
  const dup = openLetter(s, encodeLetter(friend, T0, 'ru', { note: 'Держи ракушку', souvenir: 'shell' }), T0 + 2 * H);
  assert.equal(dup.error, 'duplicate'); assert.equal(dup.state, s);
  assert.equal(openLetter(s, 'POND2.мусор', T0).error, 'invalid');
  // без сувенира — полочка не меняется; полочка ≤ 12, новые в конец
  s = openLetter(s, encodeLetter(friend, T0 + 1, 'ru', { pond: false }), T0 + 2 * H).state;
  assert.equal(s.shelf.length, 1); assert.equal(s.mail.received.length, 2);
  for (let i = 0; i < 15; i++) s = openLetter(s, encodeLetter(friend, T0 + 10 + i, 'en', { souvenir: SOUVENIRS[i % 6] }), T0 + 3 * H + i).state;
  assert.equal(s.shelf.length, SHELF_MAX); assert.equal(s.shelf.at(-1).at, T0 + 3 * H + 14);
  // значки letters_5, shelf_6 — по всем полученным
  s = badgesTick(s, T0 + 4 * H);
  assert.ok(s.badges.letters_5); assert.ok(s.badges.shelf_6); assert.ok(!s.badges.lineage);
  // removeSouvenir/letterSent/seenNews
  const n = s.shelf.length;
  s = actions.removeSouvenir(s, { at: s.shelf[0].at }); assert.equal(s.shelf.length, n - 1);
  assert.equal(actions.removeSouvenir(s, { at: 1 }), s);
  s = actions.letterSent(actions.letterSent(s)); assert.equal(s.mail.sent, 2);
  assert.equal(actions.seenNews({ ...s, last: T0 + 5 * H }).newsSeenAt, T0 + 5 * H);
});

test('лягушка друга: свежесть 36 ч, BUDDY_FOR, статус с подстановками', () => {
  const friend = { ...adult(), name: 'Катя', palette: 'sky', log: { [ymd(T0)]: { focus: 6 } } };
  const code = encodeLetter(friend, T0);
  const base = adult(T0 + 35 * H);
  const s = openLetter(base, code, T0 + 35 * H).state;
  assert.deepEqual(s.buddy, { name: 'Катя', palette: 'sky', n: 6, until: T0 + 35 * H + BUDDY_FOR });
  assert.deepEqual(stats(s), stats(base));
  assert.equal(openLetter(adult(T0 + 37 * H), code, T0 + 37 * H).state.buddy, null, 'старше 36 ч — не дремлет');
  assert.equal(openLetter(adult(), encodeLetter(friend, T0, 'en', { focus: false }), T0 + H).state.buddy, null);
  // статус: ниже забот, выше семьи/ok
  const now = T0 + 36 * H;
  assert.equal(statusKey(s, now), 'status_buddy');
  assert.deepEqual(statusArgs(s, now), ['Катя', '6']);
  assert.equal(statusKey({ ...s, satiety: 10 }, now), 'status_hungry');
  assert.deepEqual(statusArgs({ ...s, tabs: 20 }, now), ['20', String(S.TAB_LIMIT)], 'вкладки выше — их подстановки');
  assert.equal(statusKey({ ...s, buddy: { ...s.buddy, name: '' } }, now), 'status_buddy_anon');
  assert.deepEqual(statusArgs({ ...s, buddy: { ...s.buddy, name: '' } }, now), ['', '6']);
  assert.equal(statusKey(s, T0 + 38 * H), 'status_ok');
  assert.deepEqual(statusArgs({ ...s, tabs: 20 }, T0 + 38 * H), ['20', String(S.TAB_LIMIT)]);
});

test('родословная: guest → partner → parent, дедуп, только подаренные', () => {
  // я: лягушонок abc-1 подарен Пете
  let me = { ...adult(T0), family: { ...S.newFamily(), brood: [{ id: 'abc-1', hatchedAt: T0 - 50 * H, palette: 'sky', name: 'Мох', nameSeed: 1 },
    { id: 'abc-2', hatchedAt: T0 - 50 * H, palette: 'green', name: '', nameSeed: 2 }] } };
  const g = giftFroglet(me, 'abc-1', 'Я', T0, 'Петя');
  me = g.state;
  // друг принимает: abc-1 у него в гостях, abc-2 (не подаренный) тоже как будто гость
  let bob = { ...adult(T0), name: 'Катя' };
  bob = acceptGift(bob, g.gift, T0).state;
  bob.family.guests.push({ id: 'abc-2', arrivedAt: T0, palette: 'green', from: '', born: T0 - D, name: '', nameSeed: 2 });
  const l1 = decodeLetter(encodeLetter(bob, T0 + H));
  assert.deepEqual(l1.lineage.guests, ['abc-1', 'abc-2']); assert.equal(l1.lineage.partner, null);
  let r = openLetter(me, encodeLetter(bob, T0 + H), T0 + 2 * H);
  me = r.state;
  assert.deepEqual(me.news, [{ id: 'abc-1-guest', at: T0 + 2 * H, kind: 'lineage', who: 'abc-1', name: 'Мох', nameSeed: 1, palette: 'sky',
    status: 'guest', friend: 'Катя', kids: 0, eggs: false }]);
  assert.equal(openLetter(me, encodeLetter(bob, T0 + 90 * 60e3), T0 + 3 * H).state.news.length, 1, 'дедуп guest');
  // abc-1 вырос в пару у друга (origin)
  bob.family.guests = bob.family.guests.filter((x) => x.id === 'abc-1');
  bob = familyTick(bob, T0 + 11 * H);
  assert.equal(bob.family.partner.origin, 'abc-1');
  me = openLetter(me, encodeLetter(bob, T0 + 11 * H), T0 + 12 * H).state;
  assert.deepEqual(me.news.map((n) => n.id), ['abc-1-guest', 'abc-1-partner']);
  me = openLetter(me, encodeLetter(bob, T0 + 11 * H + 1), T0 + 12 * H).state;
  assert.equal(me.news.length, 2, 'дедуп partner');
  // икра → родители, поверх «пары»
  bob = familyTick(bob, T0 + 40 * H);
  assert.ok(bob.family.clutch);
  me = openLetter(me, encodeLetter({ ...bob, name: '' }, T0 + 40 * H), T0 + 41 * H).state;
  const parent = me.news.at(-1);
  assert.equal(parent.id, 'abc-1-parent'); assert.equal(parent.status, 'parent'); assert.equal(parent.eggs, true); assert.equal(parent.friend, '');
  // после «родителей» — «пара» уже не добавляется
  const noKids = { ...bob, family: { ...bob.family, clutch: null } };
  assert.equal(openLetter(me, encodeLetter(noKids, T0 + 42 * H), T0 + 43 * H).state.news.length, 3);
  me = badgesTick(me, T0 + 43 * H);
  assert.ok(me.badges.lineage);
  // письмо с чужими id — без весточек
  const stranger = openLetter(adult(), encodeLetter(bob, T0 + 50 * H), T0 + 50 * H).state;
  assert.deepEqual(stranger.news, []);
});

test('cleanFamily сохраняет partner.origin при ID_RE', () => {
  const p = { arrivedAt: T0 - D, palette: 'rose', from: null, name: '', nameSeed: 1 };
  const raw = { ...adult(), family: { partner: { ...p, origin: 'abc-1' } } };
  assert.equal(importState(raw, T0).family.partner.origin, 'abc-1');
  assert.equal(importState({ ...raw, family: { partner: { ...p, origin: 'плохой id' } } }, T0).family.partner.origin, undefined);
});

const released = (id, leftAt, extra = {}) => ({ id, name: '', nameSeed: 5, palette: 'sky', born: leftAt - 3 * D, at: leftAt, kind: 'released', ...extra });
const withAlbum = (album, now = T0) => ({ ...adult(now), family: { ...S.newFamily(), album } });

test('newsTick: первая через 3 дня, дальше 12–20 дней, ≤ 5, детерминизм', () => {
  let s = withAlbum([released('r1', T0)]);
  assert.equal(newsTick(s, T0 + 3 * D - 1).news.length, 0);
  // по дням — все 5 по одной
  for (let d = 0; d <= 120; d++) s = newsTick(s, T0 + d * D);
  assert.equal(s.news.length, 5);
  assert.equal(s.news[0].at, T0 + 3 * D); assert.equal(s.news[0].id, 'r1-w1');
  for (let i = 1; i < 5; i++) {
    const gap = s.news[i].at - s.news[i - 1].at;
    assert.ok(gap >= 12 * D && gap <= 20 * D, `gap ${gap / D}`);
  }
  for (const n of s.news) {
    assert.equal(n.kind, 'wander'); assert.equal(n.who, 'r1'); assert.equal(n.palette, 'sky'); assert.equal(n.nameSeed, 5);
    assert.ok(Number.isInteger(n.tpl) && n.tpl >= 1 && n.tpl <= WANDER_TPL);
  }
  // тот же результат одним прыжком (кроме лимита 3) и повторно
  const a = newsTick(withAlbum([released('r1', T0)]), T0 + 60 * D);
  const b = newsTick(withAlbum([released('r1', T0)]), T0 + 60 * D);
  assert.deepEqual(a, b);
  assert.deepEqual(a.news, s.news.filter((n) => n.at <= T0 + 60 * D).slice(-3));
  // повторный тик в тот же момент ничего не добавляет
  assert.deepEqual(newsTick(a, T0 + 60 * D).news, a.news);
  // статы не трогаются
  assert.deepEqual(stats(s), stats(adult()));
});

test('newsTick: пропущенные — с правильным at, не больше 3 за тик, отброшенные не всплывают', () => {
  const album = Array.from({ length: 4 }, (_, i) => released(`r${i}`, T0 + i * H));
  let s = withAlbum(album);
  s = newsTick(s, T0); // newsAt = T0
  s = newsTick(s, T0 + 10 * D); // у каждого по первой весточке — 4 штуки, добавятся 3 последние
  assert.deepEqual(s.news.map((n) => n.id), ['r1-w1', 'r2-w1', 'r3-w1']);
  assert.deepEqual(s.news.map((n) => n.at), [1, 2, 3].map((i) => T0 + i * H + 3 * D));
  s = newsTick(s, T0 + 11 * D);
  assert.equal(s.news.length, 3, 'r0-w1 не всплывает следующим тиком');
});

test('newsTick: только последние 10 ушедших, только released', () => {
  const album = [...Array.from({ length: 12 }, (_, i) => released(`r${i}`, T0 + i * 60e3)), { ...released('g1', T0), kind: 'gifted' }];
  let s = withAlbum(album);
  for (let t = T0 + 3 * D - H; t <= T0 + 3 * D + H; t += 30e3) s = newsTick(s, t);
  const who = new Set(s.news.map((n) => n.who));
  assert.equal(who.size, 10); assert.ok(!who.has('r0') && !who.has('r1') && !who.has('g1'));
});

test('importState: новые поля чистятся, старые состояния валидны', () => {
  const old = adult();
  for (const k of ['mail', 'shelf', 'buddy', 'news', 'newsSeenAt', 'newsAt']) delete old[k];
  const clean = importState(old, T0);
  assert.deepEqual(clean.mail, { received: [], seen: [], sent: 0 });
  assert.deepEqual(clean.shelf, []); assert.equal(clean.buddy, null); assert.deepEqual(clean.news, []); assert.equal(clean.newsSeenAt, 0);
  const rec = { lid: 'l1', at: T0 - H, sentAt: T0 - 2 * H, from: 'A‮', palette: 'sky', note: 'a\nb', souvenir: 'shell', focusN: 3 };
  const s = importState({ ...adult(),
    mail: { received: [rec, { ...rec, lid: 'bad lid' }, { ...rec, palette: 'x' }, { ...rec, souvenir: 'gem', focusN: 99 }, 5], seen: ['l1', 'l1', 'bad!', 3], sent: 2.7 },
    shelf: [{ kind: 'shell', from: 'A', at: T0 - H, lid: 'l1' }, { kind: 'gem', from: 'A', at: T0 - H, lid: 'l1' }, { kind: 'pebble', at: T0 + 9 * D, lid: 'l2' },
      { kind: 'acorn', from: 'B', at: T0 - H, lid: 'l3' }],
    buddy: { name: 'K', palette: 'rose', n: 2, until: T0 + H },
    news: [{ id: 'r1-w1', at: T0 - D, kind: 'wander', who: 'r1', name: 'Мох', nameSeed: 3, palette: 'sky', tpl: 4 },
      { id: 'r1-w1', at: T0 - D, kind: 'wander', who: 'r1', palette: 'sky', tpl: 4 },
      { id: 'r1-w2', at: T0 - D, kind: 'wander', who: 'r1', palette: 'sky', tpl: 17 },
      { id: 'x-guest', at: T0 - D, kind: 'lineage', who: 'x', palette: 'sky', status: 'guest', friend: 'K', kids: 2, eggs: 1 },
      { id: 'x-boss', at: T0 - D, kind: 'lineage', who: 'x', palette: 'sky', status: 'boss' },
      { id: 'y', at: T0 - D, kind: 'spam', who: 'y', palette: 'sky' }],
    newsSeenAt: T0 + 5 * D, newsAt: 'x' }, T0);
  assert.deepEqual(s.mail.received, [{ ...rec, from: 'A', note: 'a b' }, { ...rec, from: 'A', note: 'a b', souvenir: null, focusN: 0 }]);
  assert.deepEqual(s.mail.seen, ['l1']); assert.equal(s.mail.sent, 2);
  assert.deepEqual(s.shelf, [{ kind: 'shell', from: 'A', at: T0 - H, lid: 'l1' }, { kind: 'acorn', from: 'B', at: T0 - H, lid: 'l3' }]);
  assert.equal(importState({ ...adult(), shelf: Array(30).fill({ kind: 'acorn', from: 'B', at: T0 - H, lid: 'l3' }) }, T0).shelf.length, SHELF_MAX);
  assert.deepEqual(s.buddy, { name: 'K', palette: 'rose', n: 2, until: T0 + H });
  assert.equal(importState({ ...adult(), buddy: { name: 'K', palette: 'rose', n: 2, until: T0 - 1 } }, T0).buddy, null);
  assert.equal(importState({ ...adult(), buddy: { name: 'K', palette: 'rose', n: 2, until: T0 + 9 * D } }, T0).buddy, null);
  assert.deepEqual(s.news.map((n) => n.id), ['r1-w1', 'x-guest']);
  assert.equal(s.news[1].eggs, false); assert.equal(s.news[1].name, '');
  assert.equal(s.newsSeenAt, T0); assert.equal(s.newsAt, null);
  assert.equal(importState({ ...adult(), mail: 'x', shelf: {}, news: 'x' }, T0).mail.sent, 0);
});
