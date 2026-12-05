// Локали: en и ru совпадают по ключам, все ключи из кода есть в en, placeholders валидны.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DECOR, ACHIEVEMENTS, ERRAND_KINDS } from '../state.js';
import { SHOP_SKINS } from '../frog.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const LOCALES = readdirSync(join(ROOT, '_locales')).sort();
const messages = Object.fromEntries(LOCALES.map((l) => [l, JSON.parse(read(`_locales/${l}/messages.json`))]));
const en = messages.en;
const rootFiles = readdirSync(ROOT);
const JS = rootFiles.filter((f) => f.endsWith('.js'));
const HTML = rootFiles.filter((f) => f.endsWith('.html'));
const CSS = rootFiles.filter((f) => f.endsWith('.css'));
const KEY_RE = /^[A-Za-z0-9_@]+$/;

// массив строк из исходника: const NAME = ['a', 'b'];
function constList(file, name) {
  const m = read(file).match(new RegExp(`const ${name}\\s*=\\s*\\[([^\\]]*)\\]`));
  assert.ok(m, `${file}: нет ${name}`);
  return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
}

// Все ключи, которые использует код: Map ключ → откуда (для отчёта).
function usedKeys() {
  const used = new Map();
  const use = (key, where) => { if (!used.has(key)) used.set(key, new Set()); used.get(key).add(where); };
  // t('…') / tr('…') / msg('…') / getMessage('…') с литеральным ключом (в т.ч. `…` без подстановок)
  const CALL = /\b(?:t|tr|msg|getMessage)\(\s*(?:'([A-Za-z0-9_@]+)'|"([A-Za-z0-9_@]+)"|`([A-Za-z0-9_@]+)`)/g;
  for (const f of JS) for (const m of read(f).matchAll(CALL)) use(m[1] || m[2] || m[3], f);
  // data-i18n="…", data-i18n-title="…", data-i18n-placeholder="…" и т.п.
  for (const f of HTML) for (const [, key] of read(f).matchAll(/data-i18n(?:-[a-z-]+)?="([^"]+)"/g)) use(key, f);
  // __MSG_key__ в manifest/html/css
  for (const f of ['manifest.json', ...HTML, ...CSS]) for (const [, key] of read(f).matchAll(/__MSG_([A-Za-z0-9_@]+)__/g)) use(key, f);
  // динамические ключи
  for (const d of DECOR) use(`decor_${d.key}`, 'DECOR (popup.js decor_<key>)');
  for (const k of ['green', ...SHOP_SKINS.map((x) => x.key)]) { use(`skin_${k}`, 'market.js skin_<key>'); use(`skin_${k}_fact`, 'market.js skin_<key>_fact'); }
  for (const a of ACHIEVEMENTS) {
    use(`album_badges_name_${a.key}`, 'ACHIEVEMENTS (album.js/popup.js album_badges_name_<key>)');
    use(`album_badges_hint_${a.key}`, 'ACHIEVEMENTS (album.js album_badges_hint_<key>)');
  }
  for (const [, key] of read('state.js').matchAll(/'(status_[a-z_]+)'/g)) use(key, 'state.js statusKey');
  for (const k of ERRAND_KINDS) { use(`status_errand_${k}`, 'state.js statusKey (дела)'); use(`errand_${k}`, 'newtab.js errand_<kind>'); }
  for (const k of ['released', 'gifted', 'guest', 'partner']) use(`album_kind_${k}`, 'album.js album_kind_<kind>');
  for (const e of constList('options.js', 'GIFT_ERRORS')) use(`options_gift_err_${e}`, 'options.js GIFT_ERRORS');
  for (const k of constList('options.js', 'AMBIENT_KINDS')) use(`options_ambient_${k}_hint`, 'options.js AMBIENT_KINDS');
  for (const k of ['birthday', 'newyear', 'halloween', 'winter', 'spring', 'summer', 'autumn']) {
    use(`postcard_greet_${k}`, 'postcard.js postcard_greet_<holiday|season>');
  }
  use('postcard_days_other', 'postcard.js postcard_days_<plural>');
  return used;
}

// Номера подстановок ($1…$9), которые реально попадают в строку.
function substitutions(entry) {
  const out = new Set();
  const msg = entry.message.replace(/\$\$/g, '');
  for (const [, n] of msg.matchAll(/\$(\d)/g)) out.add(n);
  const ph = Object.fromEntries(Object.entries(entry.placeholders ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
  for (const [, name] of msg.matchAll(/\$([A-Za-z0-9_@]+)\$/g)) {
    for (const [, n] of String(ph[name.toLowerCase()]?.content ?? '').matchAll(/\$(\d)/g)) out.add(n);
  }
  return [...out].sort();
}

test('локали: есть en и ru, одинаковые ключи', () => {
  assert.ok(LOCALES.includes('en') && LOCALES.includes('ru'), LOCALES.join(','));
  const a = Object.keys(en);
  for (const l of LOCALES) {
    const b = Object.keys(messages[l]);
    assert.deepEqual(b.filter((k) => !a.includes(k)), [], `${l}: лишние ключи (нет в en)`);
    assert.deepEqual(a.filter((k) => !b.includes(k)), [], `${l}: не хватает ключей из en`);
  }
});

test('локали: форма записей и placeholders валидны', () => {
  for (const [l, msgs] of Object.entries(messages)) {
    for (const [key, e] of Object.entries(msgs)) {
      const at = `${l}/${key}`;
      assert.match(key, KEY_RE, at);
      assert.ok(!key.startsWith('@@'), `${at}: @@ зарезервировано Chrome`);
      assert.ok(e && typeof e === 'object' && !Array.isArray(e), at);
      assert.equal(typeof e.message, 'string', `${at}: message`);
      assert.ok(e.message.trim(), `${at}: пустой message`);
      if ('description' in e) assert.equal(typeof e.description, 'string', `${at}: description`);
      const ph = e.placeholders ?? {};
      assert.ok(ph && typeof ph === 'object' && !Array.isArray(ph), `${at}: placeholders`);
      const names = new Set();
      for (const [name, p] of Object.entries(ph)) {
        assert.match(name, KEY_RE, `${at}: имя placeholder ${name}`);
        assert.ok(!names.has(name.toLowerCase()), `${at}: дубль placeholder ${name}`);
        names.add(name.toLowerCase());
        assert.equal(typeof p?.content, 'string', `${at}: placeholders.${name}.content`);
        for (const [, n] of p.content.matchAll(/\$(\d)/g)) assert.ok(n >= 1 && n <= 9, `${at}: $${n}`);
      }
      const text = e.message.replace(/\$\$/g, '');
      // $name$ в тексте — только объявленные placeholders
      for (const [, name] of text.matchAll(/\$([A-Za-z_@][A-Za-z0-9_@]*)\$/g)) {
        assert.ok(names.has(name.toLowerCase()), `${at}: $${name}$ не объявлен в placeholders`);
      }
      for (const [, n] of text.matchAll(/\$(\d)/g)) assert.ok(n >= 1 && n <= 9, `${at}: $${n}`);
    }
  }
});

test('локали: переводы используют те же подстановки, что en', () => {
  for (const [l, msgs] of Object.entries(messages)) {
    if (l === 'en') continue;
    for (const [key, e] of Object.entries(msgs)) {
      if (!en[key]) continue;
      assert.deepEqual(substitutions(e), substitutions(en[key]), `${l}/${key}: подстановки отличаются от en`);
    }
  }
});

test('локали: каждый ключ из кода есть в en', (t) => {
  const used = usedKeys();
  const missing = [...used.keys()].filter((k) => !(k in en)).sort();
  for (const k of missing) t.diagnostic(`нет в en: ${k}  <- ${[...used.get(k)].join(', ')}`);
  assert.deepEqual(missing, [], `не хватает ${missing.length} ключей в _locales/en/messages.json`);
});
