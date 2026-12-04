// Альбом: все, кто был в пруду — ушедшие лягушата, подаренные, гости, пары.
// Данные — state.family.album (пишет background), страница только смотрит.
import { drawFrog } from './frog.js';
// nameOf берём через пространство имён: альбом не падает, если в state.js его ещё нет
import * as stateMod from './state.js';

const t = (key, subs) => chrome.i18n.getMessage(key, subs) || key;
const $ = (id) => document.getElementById(id);
const ui = chrome.i18n.getUILanguage?.() || '';
const lang = ui.startsWith('ru') ? 'ru' : 'en';
const dpr = window.devicePixelRatio || 1;

document.title = t('album_title');
document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });

const KINDS = ['released', 'gifted', 'guest', 'partner'];
// ушедшие и подаренные — лягушата; гости и пары — взрослые
const STAGE = { released: 'froglet', gifted: 'froglet', guest: 'adult', partner: 'adult' };
const FACE = { released: { lid: 0.3, mouth: 0.7 }, gifted: { lid: 0.25, mouth: 0.9 }, guest: { lid: 0.35, mouth: 0.5 }, partner: { lid: 0.3, mouth: 0.8 } };

const nameOf = (e) => {
  try {
    if (typeof stateMod.nameOf === 'function') return stateMod.nameOf(e, lang) || '';
  } catch { /* битая запись — без имени */ }
  return typeof e.name === 'string' ? e.name : '';
};

const num = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
const day = (ms) => new Date(ms).toLocaleDateString(ui || undefined, {
  day: 'numeric', month: 'short', ...(new Date(ms).getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}),
});
const str = (v) => (typeof v === 'string' ? v.trim() : '');

function caption(e) {
  const when = num(e.at) ? day(e.at) : '';
  const from = str(e.from);
  const to = str(e.to);
  switch (e.kind) {
    case 'gifted': return to ? t('album_gifted_to', [when, to]) : t('album_gifted', [when]);
    case 'guest': return from ? t('album_guest_from', [from, when]) : t('album_guest', [when]);
    case 'partner': return from ? t('album_partner_from', [from, when]) : t('album_partner', [when]);
    default: return t('album_released', [when]);
  }
}

function card(e) {
  const kind = KINDS.includes(e.kind) ? e.kind : 'released';
  const li = document.createElement('li');
  li.className = 'card';
  li.dataset.kind = kind;

  const badge = document.createElement('span');
  badge.className = 'badge';
  badge.textContent = t(`album_kind_${kind}`);

  const c = document.createElement('canvas');
  c.className = 'portrait';
  c.width = c.height = Math.round(72 * dpr);
  c.setAttribute('aria-hidden', 'true');
  try {
    drawFrog(c.getContext('2d'), c.width, { ...FACE[kind], brow: 0, stage: STAGE[kind], palette: e.palette });
  } catch { /* незнакомая палитра — без портрета */ }

  const h = document.createElement('h2');
  h.textContent = nameOf(e) || t(`album_kind_${kind}`);
  h.title = h.textContent;

  const what = document.createElement('p');
  what.className = 'what';
  what.textContent = caption(e);

  li.append(badge, c, h, what);
  // у пары born — момент прихода, «вылупился» тут врёт
  if (num(e.born) && kind !== 'partner') {
    const born = document.createElement('p');
    born.className = 'born';
    born.textContent = t('album_born', [day(e.born)]);
    li.append(born);
  }
  return li;
}

let lastKey = null;
function render(state) {
  // состояние пишется часто (вкладки, муха) — перерисовываем, только если альбом изменился
  const key = JSON.stringify(state?.family?.album ?? null);
  if (key === lastKey) return;
  lastKey = key;
  const list = Array.isArray(state?.family?.album) ? state.family.album.filter((e) => e && typeof e === 'object') : [];
  // новые сверху
  const items = list.map((e, i) => ({ e, i })).sort((a, b) => (b.e.at ?? 0) - (a.e.at ?? 0) || b.i - a.i).map((x) => x.e);
  $('grid').replaceChildren(...items.map(card));
  $('grid').hidden = !items.length;
  $('empty').hidden = !!items.length;
  $('sub').textContent = items.length ? t('album_count', [String(items.length)]) : t('album_subtitle');
  if (!items.length) drawEmpty();
}

let emptyDrawn = false;
function drawEmpty() {
  if (emptyDrawn) return;
  emptyDrawn = true;
  const c = $('emptyFrog');
  c.width = c.height = Math.round(96 * dpr);
  drawFrog(c.getContext('2d'), c.width, { lid: 1, brow: 0.1, mouth: 0.15 }); // дремлет над пустым альбомом
}

const { state } = await chrome.storage.local.get('state');
render(state);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.state?.newValue) render(changes.state.newValue);
});
