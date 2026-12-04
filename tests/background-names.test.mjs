// background.js: имена (v0.5) — rename, зерна имён у старого выводка, альбом при подарке/импорте.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../state.js';
import { installChromeStub, freezeClock } from './helpers/chrome-stub.mjs';
import { at, H } from './helpers/time.mjs';

const now = at(2026, 12, 9, 12);
freezeClock(now);
const env = installChromeStub({ state: S.newState(now - 1000) });
await env.loadBackground();
const { send, store } = env;

test('rename: чистка, обрезка до 20, мусор → пустое имя', async () => {
  let s = await send({ type: 'rename', name: '  Квася\u0007' + 'я'.repeat(30) });
  assert.equal(s.name, ('Квася' + 'я'.repeat(30)).slice(0, 20)); assert.equal(store.state.name, s.name);
  s = await send({ type: 'rename', name: {} }); assert.equal(s.name, '');
  s = await send({ type: 'rename', name: 'Жаба' }); assert.equal(s.name, 'Жаба');
  s = await send({ type: 'get' }); assert.equal(s.name, 'Жаба');
});

let code;
test('старый выводок без nameSeed получает зерно; подарок пишет альбом', async () => {
  store.state = { ...store.state, grown: true, family: { ...S.newFamily(), partner: { arrivedAt: now - 100 * H, palette: 'sky', from: null }, lastClutchAt: now - 74 * H,
    brood: [{ id: 'k1-0', hatchedAt: now - 50 * H, palette: 'sky' }, { id: 'k1-1', hatchedAt: now - 50 * H, palette: 'green' }] } };
  const s = await send({ type: 'get' });
  assert.equal(s.family.brood[0].nameSeed, S.seedFrom('k1-0')); assert.equal(typeof s.family.partner.nameSeed, 'number');
  const r = await send({ type: 'giftFroglet', id: 'k1-0', from: 'Ярик', to: 'Маше' });
  assert.ok(r.gift); assert.deepEqual(r.state.family.album.map((e) => [e.kind, e.id, e.to]), [['gifted', 'k1-0', 'Маше']]);
  code = r.gift;
});

test('acceptGift: гость с зерном/именем, альбом guest', async () => {
  store.state = { ...S.newState(now), grown: true };
  let r = await send({ type: 'acceptGift', code });
  assert.equal(r.state.family.guests[0].nameSeed, S.seedFrom('k1-0'));
  assert.deepEqual(r.state.family.album.map((e) => [e.kind, e.from]), [['guest', 'Ярик']]);
  r = await send({ type: 'acceptGift', code: S.encodeGift({ id: 'n1', palette: 'rose', born: now, from: 'q', name: 'Лупа' }) });
  assert.equal(r.state.family.guests[1].name, 'Лупа'); assert.equal(S.nameOf(r.state.family.guests[1], 'en'), 'Лупа');
});

test('importState с альбомом и именем', async () => {
  const s = await send({ type: 'importState', state: { satiety: 50, mood: 50, energy: 50, born: now - 1e9, name: 'Им‮порт',
    family: { album: [{ id: 'a', palette: 'sky', born: now - 9e7, at: now - 1e6, kind: 'released' }, { id: 'b', kind: 'x' }], brood: [{ id: 'z', hatchedAt: now - H, palette: 'sky' }] } } });
  assert.equal(s.name, 'Импорт'); assert.equal(s.family.album.length, 1); assert.equal(s.family.album[0].nameSeed, S.seedFrom('a'));
  assert.equal(s.family.brood[0].nameSeed, S.seedFrom('z'));
});
