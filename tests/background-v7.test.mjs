// background.js v0.7: openLetter (invalid до очереди, duplicate), letterSent, seenNews, removeSouvenir, newsTick в update.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../state.js';
import { installChromeStub, freezeClock } from './helpers/chrome-stub.mjs';
import { at, H, D, ymd } from './helpers/time.mjs';

const now = at(2026, 12, 9, 12);
freezeClock(now);
// старое состояние v0.6 без полей почты; один лягушонок ушёл 4 дня назад
const old = { ...S.newState(now - 1000), grown: true, satiety: 70, mood: 70, energy: 70,
  family: { ...S.newFamily(), album: [{ id: 'r1', name: '', nameSeed: 2, palette: 'sky', born: now - 7 * D, at: now - 4 * D, kind: 'released' }] } };
for (const k of ['mail', 'shelf', 'buddy', 'news', 'newsSeenAt', 'newsAt']) delete old[k];
const env = installChromeStub({ state: old });
await env.loadBackground();
const { send, store } = env;

const friend = { ...S.newState(now), grown: true, born: now - 100 * D, name: 'Катя', log: { [ymd(now)]: { focus: 2 } } };
const code = S.encodeLetter(friend, now - H, 'ru', { note: 'Привет', souvenir: 'feather' });

test('старое состояние получает поля v0.7, newsTick в update', async () => {
  const s = await send({ type: 'get' });
  assert.deepEqual(s.mail, { received: [], seen: [], sent: 0 }); assert.deepEqual(s.shelf, []); assert.equal(s.buddy, null);
  assert.equal(s.news.length, 1); assert.equal(s.news[0].id, 'r1-w1'); assert.equal(s.news[0].at, now - D);
  assert.equal(s.newsAt, s.last);
});

test('openLetter: invalid до очереди, успех, duplicate', async () => {
  const before = store.state;
  assert.deepEqual(await send({ type: 'openLetter', code: 'POND2.мусор' }), { error: 'invalid' });
  assert.equal(store.state, before, 'мусор не трогает состояние');
  const r = await send({ type: 'openLetter', code });
  assert.ok(r.state && r.letter); assert.equal(r.letter.note, 'Привет'); assert.equal(r.letter.souvenir, 'feather');
  assert.equal(r.state.mail.received.length, 1); assert.equal(r.state.shelf[0].kind, 'feather');
  assert.equal(r.state.buddy.n, 2);
  assert.equal(S.statusKey(r.state, Date.now()), 'status_buddy');
  assert.deepEqual(await send({ type: 'openLetter', code }), { error: 'duplicate' });
});

test('letterSent, seenNews, removeSouvenir', async () => {
  let s = await send({ type: 'letterSent' }); assert.equal(s.mail.sent, 1);
  assert.equal(S.unreadNews(s).length, 1);
  s = await send({ type: 'seenNews' }); assert.ok(s.newsSeenAt >= now); assert.equal(S.unreadNews(s).length, 0);
  s = await send({ type: 'removeSouvenir', at: s.shelf[0].at }); assert.deepEqual(s.shelf, []);
  assert.equal(s.mail.received.length, 1, 'письмо в почте остаётся');
});

test('FROG1/POND1 по-прежнему: acceptGift', async () => {
  const gift = S.encodeGift({ id: 'zz-1', palette: 'sky', born: now - 2 * D, from: 'Петя' });
  const r = await send({ type: 'acceptGift', code: gift });
  assert.equal(r.state.family.guests[0].id, 'zz-1');
  assert.deepEqual(await send({ type: 'openLetter', code: gift }), { error: 'invalid' });
});
