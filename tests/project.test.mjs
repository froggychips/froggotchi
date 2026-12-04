// Проект целиком: manifest.json, ссылки на файлы, синтаксис всех *.js корня.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const rootFiles = readdirSync(ROOT);
const JS = rootFiles.filter((f) => f.endsWith('.js')).sort();
const HTML = rootFiles.filter((f) => f.endsWith('.html')).sort();

test('manifest.json: валидный JSON MV3', () => {
  const m = JSON.parse(read('manifest.json'));
  assert.equal(m.manifest_version, 3);
  assert.match(m.version, /^\d+(\.\d+){0,3}$/);
  assert.equal(m.background.type, 'module');
  assert.ok(Array.isArray(m.permissions));
  assert.ok(existsSync(join(ROOT, '_locales', m.default_locale, 'messages.json')), 'default_locale');
});

test('manifest.json: все упомянутые файлы существуют', () => {
  const m = JSON.parse(read('manifest.json'));
  const files = [
    m.background?.service_worker, m.action?.default_popup, m.options_ui?.page,
    ...Object.values(m.chrome_url_overrides ?? {}),
    ...Object.values(m.icons ?? {}), ...Object.values(m.action?.default_icon ?? {}),
    ...(m.web_accessible_resources ?? []).flatMap((w) => w.resources),
    ...(m.content_scripts ?? []).flatMap((c) => [...(c.js ?? []), ...(c.css ?? [])]),
  ].filter(Boolean);
  assert.ok(files.length > 5);
  for (const f of files) assert.ok(existsSync(join(ROOT, f)), `нет файла ${f}`);
});

test('HTML: подключённые скрипты и стили существуют', () => {
  for (const h of HTML) {
    const src = read(h);
    for (const [, ref] of src.matchAll(/<(?:script[^>]*\ssrc|link[^>]*\shref)="([^"#?]+)"/g)) {
      if (/^[a-z]+:/i.test(ref)) continue;
      assert.ok(existsSync(join(ROOT, ref)), `${h}: нет файла ${ref}`);
    }
  }
});

test('JS: статические и динамические импорты ./x.js ведут на существующие файлы', () => {
  for (const f of JS) {
    const src = read(f);
    for (const [, ref] of src.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) {
      assert.ok(existsSync(join(ROOT, ref)), `${f}: нет модуля ${ref}`);
    }
  }
});

test('синтаксис: node --check для всех *.js корня', () => {
  assert.ok(JS.length >= 10, JS.join(','));
  for (const f of JS) {
    try {
      execFileSync(process.execPath, ['--check', join(ROOT, f)], { stdio: 'pipe' });
    } catch (e) {
      assert.fail(`${f}: ${String(e.stderr || e.message).trim()}`);
    }
  }
});
