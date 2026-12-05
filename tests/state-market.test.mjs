// ФроггиМаркет (v0.8): золотые мухи из «Мухобойки», покупка и выбор окраса.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../state.js';
import { SHOP_SKINS, isSkin, faceFor, PALETTES } from '../frog.js';
import { at, H, D } from './helpers/time.mjs';

const { newState, actions, importState, encodeVisit, decodeVisit, GOLD_PER_GAME_MAX, GOLD_MAX } = S;
const T0 = at(2026, 12, 9, 12);
const base = (now = T0) => ({ ...newState(now), grown: true, born: now - 30 * D, satiety: 50, mood: 50, energy: 50 });
const price = (k) => SHOP_SKINS.find((x) => x.key === k).price;

test('новая лягушка: пустой кошелёк, зелёная, ничего не куплено', () => {
  const s = newState(T0);
  assert.equal(s.goldFlies, 0);
  assert.deepEqual(s.skins, []);
  assert.equal(s.palette, 'green');
});

test('каталог: цены положительные, ключи уникальные, все окрасы рисуются', () => {
  const keys = SHOP_SKINS.map((x) => x.key);
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(!keys.includes('green'));
  for (const x of SHOP_SKINS) {
    assert.ok(Number.isInteger(x.price) && x.price > 0, x.key);
    assert.ok(isSkin(x.key));
  }
  assert.ok(isSkin('green'));
  assert.ok(!isSkin('purple') && !isSkin(undefined) && !isSkin('__proto__'));
});

test('gameScore: золотые мухи в кошелёк, с потолком за игру и общим', () => {
  let s = actions.gameScore(base(), { score: 12, gold: 3 });
  assert.equal(s.goldFlies, 3);
  s = actions.gameScore(s, { score: 5, gold: 2.9 });
  assert.equal(s.goldFlies, 5);
  s = actions.gameScore(s, { score: 5, gold: 1e6 });
  assert.equal(s.goldFlies, 5 + GOLD_PER_GAME_MAX);
  for (const gold of [-4, NaN, '7', null, undefined]) assert.equal(actions.gameScore(s, { score: 5, gold }).goldFlies, s.goldFlies);
  // без счёта — ничего, даже с золотом
  assert.equal(actions.gameScore(s, { gold: 5 }), s);
  // брошенный раунд: счёт 0, золото есть — только кошелёк, игра дня и награда не тратятся
  const b = base();
  const z = actions.gameScore(b, { score: 0, gold: 2 });
  assert.equal(z.goldFlies, 2);
  assert.equal(z.log?.[Object.keys(z.log ?? {})[0]]?.games, undefined);
  assert.equal(z.satiety, b.satiety);
  assert.equal(actions.gameScore(b, { score: 0, gold: 0 }), b);
  assert.equal(actions.gameScore({ ...s, goldFlies: GOLD_MAX - 1 }, { score: 9, gold: 10 }).goldFlies, GOLD_MAX);
  // старые сообщения без gold работают как раньше
  assert.equal(actions.gameScore(base(), { score: 7 }).goldFlies, 0);
});

test('buySkin: списывает мух, добавляет в купленное и надевает', () => {
  const s0 = { ...base(), goldFlies: 100 };
  const s = actions.buySkin(s0, { key: 'crab' });
  assert.equal(s.goldFlies, 100 - price('crab'));
  assert.deepEqual(s.skins, ['crab']);
  assert.equal(s.palette, 'crab');
  assert.ok(s.mood > s0.mood);
  // повторная покупка — без изменений
  assert.equal(actions.buySkin(s, { key: 'crab' }), s);
  // зелёный не продаётся, неизвестное — тоже
  assert.equal(actions.buySkin(s, { key: 'green' }), s);
  assert.equal(actions.buySkin(s, { key: 'purple' }), s);
  assert.equal(actions.buySkin(s, {}), s);
});

test('buySkin: не хватает мух — ничего не меняется', () => {
  const s = { ...base(), goldFlies: price('gold') - 1 };
  assert.equal(actions.buySkin(s, { key: 'gold' }), s);
  const ok = actions.buySkin({ ...s, goldFlies: price('gold') }, { key: 'gold' });
  assert.equal(ok.goldFlies, 0);
  assert.equal(ok.palette, 'gold');
});

test('wearSkin: только купленное или зелёный', () => {
  let s = actions.buySkin({ ...base(), goldFlies: 100 }, { key: 'dart' });
  s = actions.wearSkin(s, { key: 'green' });
  assert.equal(s.palette, 'green');
  s = actions.wearSkin(s, { key: 'dart' });
  assert.equal(s.palette, 'dart');
  assert.equal(actions.wearSkin(s, { key: 'gold' }), s);
  assert.equal(actions.wearSkin(s, { key: 'dart' }), s);
  assert.equal(actions.wearSkin(s, { key: 'nope' }), s);
});

test('faceFor: надетый окрас, мусор — зелёный', () => {
  assert.equal(faceFor({ ...base(), palette: 'night' }, T0).palette, 'night');
  assert.equal(faceFor({ ...base(), palette: 'purple' }, T0).palette, 'green');
  assert.equal(faceFor(base(), T0).palette, 'green');
});

test('importState: кошелёк, купленное и надетое чистятся', () => {
  const raw = { ...base(), goldFlies: 37.8, skins: ['crab', 'crab', 'purple', 5, 'gold'], palette: 'gold' };
  const s = importState(raw, T0);
  assert.equal(s.goldFlies, 37);
  assert.deepEqual(s.skins, ['crab', 'gold']);
  assert.equal(s.palette, 'gold');
  // надет некупленный — зелёный; кошелёк мусорный — 0
  const t = importState({ ...base(), goldFlies: -5, skins: 'crab', palette: 'night' }, T0);
  assert.equal(t.goldFlies, 0);
  assert.deepEqual(t.skins, []);
  assert.equal(t.palette, 'green');
  assert.equal(importState({ ...base(), goldFlies: 1e9 }, T0).goldFlies, GOLD_MAX);
  // старый бэкап без полей маркета
  const { goldFlies, skins, palette, ...old } = base();
  const o = importState(old, T0);
  assert.equal(o.goldFlies, 0); assert.deepEqual(o.skins, []); assert.equal(o.palette, 'green');
});

test('визит: окрас из маркета едет полем skin, palette остаётся совместимым', () => {
  const s = actions.buySkin({ ...base(), goldFlies: 100 }, { key: 'crab' });
  const v = decodeVisit(encodeVisit(s, T0 + H));
  assert.equal(v.palette, 'green'); // старые версии покажут зелёную
  assert.equal(v.skin, 'crab');
  // семейные окрасы идут как раньше, без skin
  const r = decodeVisit(encodeVisit(actions.buySkin({ ...base(), goldFlies: 100 }, { key: 'rose' }), T0 + H));
  assert.equal(r.palette, 'rose');
  assert.ok(!('skin' in r));
  assert.ok(PALETTES.includes(r.palette));
  // мусорный skin в коде — просто отбрасывается
  const enc = (o) => 'POND1.' + Buffer.from(JSON.stringify(o)).toString('base64url');
  const body = { v: 1, name: '', palette: 'green', stage: 'adult', hat: null, glasses: false, partner: null, kids: [], days: 1, eaten: 0 };
  assert.ok(!('skin' in decodeVisit(enc({ ...body, skin: 'purple' }))));
  assert.ok(!('skin' in decodeVisit(enc({ ...body, skin: 'green' }))));
  assert.equal(decodeVisit(enc({ ...body, skin: 'gold' })).skin, 'gold');
});
