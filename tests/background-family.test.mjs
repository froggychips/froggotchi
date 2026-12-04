// background.js: семья — подарки, гости, миграция старого состояния (под заглушками chrome.*).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../state.js';
import { installChromeStub, freezeClock } from './helpers/chrome-stub.mjs';
import { at, H } from './helpers/time.mjs';

const now = at(2026, 12, 9, 12);
freezeClock(now);
// старое состояние без family (v0.3) — подхватывается
const old = S.newState(now - 1000); delete old.family;
const env = installChromeStub({ state: old });
await env.loadBackground();
const { send, store } = env;

test('старое состояние без family получает семью', async () => {
  const s = await send({ type: 'get' });
  assert.ok(s.family && Array.isArray(s.family.brood)); assert.equal(s.family.care.streak, 1);
});

let gift;
test('giftFroglet: только лягушата, код FROG1., подпись чистится', async () => {
  const s = store.state;
  store.state = { ...s, grown: true, family: { ...S.newFamily(), partner: { arrivedAt: now - 100 * H, palette: 'sky', from: null }, lastClutchAt: now - 74 * H,
    brood: [{ id: 'k1-0', hatchedAt: now - 50 * H, palette: 'sky' }, { id: 'k1-1', hatchedAt: now - 50 * H, palette: 'green' }, { id: 'k2-0', hatchedAt: now - 10 * H, palette: 'green' }] } };
  assert.deepEqual(await send({ type: 'giftFroglet', id: 'k2-0', from: 'x' }), { error: 'not_giftable' }); // головастик
  assert.ok((await send({ type: 'giftFroglet', id: 'nope' })).error);
  const before = JSON.stringify(store.state.family);
  const r = await send({ type: 'giftFroglet', id: 'k1-0', from: '  Ярик\u0007 ' + 'z'.repeat(40) });
  assert.ok(r.state && r.gift); assert.ok(r.gift.startsWith('FROG1.'));
  assert.equal(r.state.family.gifted, 1); assert.equal(r.state.family.brood.length, 2);
  assert.equal(store.state.family.gifted, 1);
  const g = S.decodeGift(r.gift); assert.equal(g.id, 'k1-0'); assert.equal(g.from.length, 24); assert.ok(g.from.startsWith('Ярик'));
  assert.notEqual(JSON.stringify(store.state.family), before);
  gift = r.gift;
});

test('acceptGift: мусор/дубликат/полный пруд', async () => {
  store.state = { ...S.newState(now), grown: true }; // «другой браузер»
  const snap = JSON.stringify(store.state);
  assert.deepEqual(await send({ type: 'acceptGift', code: 'мусор' }), { error: 'invalid' });
  assert.equal(JSON.stringify(store.state), snap, 'мусор не трогает состояние');
  const g = S.decodeGift(gift);
  const r = await send({ type: 'acceptGift', code: gift });
  assert.ok(r.state && !r.error && !('gift' in r)); assert.equal(r.state.family.guests.length, 1);
  assert.equal(r.state.family.guests[0].from, g.from);
  assert.deepEqual(await send({ type: 'acceptGift', code: S.encodeGift({ ...g }) }), { error: 'duplicate' });
  for (const id of ['a2', 'a3']) assert.ok((await send({ type: 'acceptGift', code: S.encodeGift({ id, palette: 'rose', born: now, from: 'q' }) })).state);
  assert.deepEqual(await send({ type: 'acceptGift', code: S.encodeGift({ id: 'a4', palette: 'rose', born: now, from: 'q' }) }), { error: 'full' });
});

test('остальные сообщения отвечают голым состоянием; importState чистит family', async () => {
  let s = await send({ type: 'feed' }); assert.ok(typeof s.satiety === 'number' && s.family);
  s = await send({ type: 'bogus' }); assert.ok(typeof s.satiety === 'number');
  s = await send({ type: 'importState', state: { satiety: 50, mood: 50, energy: 50, born: now - 1e9, family: { brood: 'x', partner: 5 } } });
  assert.deepEqual(s.family.brood, []); assert.equal(s.family.partner, null);
});
