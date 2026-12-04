// Альбом: все, кто был в пруду — ушедшие лягушата, подаренные, гости, пары;
// почта пруда — полочка сувениров, весточки, счётчик писем; значки.
// Данные — state.family.album, state.shelf/mail/news (пишет background), страница только смотрит
// (кроме 'seenNews', когда весточки показались на экране).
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

// ---- значки: ACHIEVEMENTS (state.js) и state.badges { key: ms } ----

// эмодзи из ACHIEVEMENTS (если есть), иначе своя таблица; цвет круга — по номеру
const BADGE_ICON = {
  eaten_100: '\u{1F374}', eaten_1000: '\u{1F3C6}', flies_100: '\u{1FAB0}', focus_10: '\u{1F3AF}',
  focus_week: '\u{1F9D8}', night_owl: '\u{1F989}', early_bird: '\u{1F426}', partner: '\u{1F49E}',
  gifted_3: '\u{1F381}', released_10: '\u{1F30A}', todos_50: '✅', all_done_7: '\u{1FAB7}',
  fly_record_30: '⚡', birthday: '\u{1F382}', zombie_slayer: '\u{1F9DF}', names: '\u{1F3F7}️',
  letters_5: '\u2709\uFE0F', shelf_6: '\u{1F41A}', lineage: '\u{1F333}',
};
const BADGE_HUES = [95, 35, 200, 330, 160, 270, 15, 55];
const msg = (key, fallback = '') => chrome.i18n.getMessage(key) || fallback;

function badgeCard(a, i, at, fresh, prog) {
  const li = document.createElement('li');
  li.className = `bdg${at ? '' : ' locked'}${fresh ? ' fresh' : ''}`;
  li.style.setProperty('--h', String(BADGE_HUES[i % BADGE_HUES.length]));
  const medal = document.createElement('span');
  medal.className = 'medal';
  medal.setAttribute('aria-hidden', 'true');
  medal.textContent = (typeof a.icon === 'string' && a.icon) || (typeof a.emoji === 'string' && a.emoji) || BADGE_ICON[a.key] || '\u{1F3C5}';
  const h = document.createElement('h3');
  h.textContent = msg(`album_badges_name_${a.key}`, a.key.replace(/_/g, ' '));
  const p = document.createElement('p');
  if (at) {
    p.className = 'when';
    p.textContent = t('album_badges_got', [day(at)]);
  } else {
    p.className = 'how';
    p.textContent = msg(`album_badges_hint_${a.key}`, t('album_badges_locked'));
  }
  li.append(medal, h, p);
  // прогресс к неполученному (achievementProgress из state.js), если цель больше одного шага
  if (!at && prog && prog.goal > 1) {
    const bar = document.createElement('span');
    bar.className = 'prog';
    const fill = document.createElement('i');
    fill.style.width = `${Math.round((prog.value / prog.goal) * 100)}%`;
    bar.append(fill);
    const n = document.createElement('small');
    n.className = 'prog-n';
    n.textContent = `${prog.value} / ${prog.goal}`;
    li.append(bar, n);
  }
  li.title = `${h.textContent} — ${msg(`album_badges_hint_${a.key}`, '')}`.replace(/ — $/, '');
  return li;
}

let lastBadges = null;
function renderBadges(state) {
  const list = Array.isArray(stateMod.ACHIEVEMENTS) ? stateMod.ACHIEVEMENTS.filter((a) => a && typeof a.key === 'string') : [];
  const got = state?.badges && typeof state.badges === 'object' ? state.badges : {};
  let progress = [];
  try { progress = typeof stateMod.achievementProgress === 'function' ? stateMod.achievementProgress(state ?? {}, Date.now()) : []; } catch { progress = []; }
  const progOf = (k) => progress.find((x) => x?.key === k && Number.isFinite(x.goal) && Number.isFinite(x.value));
  const key = JSON.stringify([list.length, got, state?.newBadge ?? null, progress.map((x) => x?.value)]);
  if (key === lastBadges) return;
  lastBadges = key;
  $('badges').hidden = !list.length;
  if (!list.length) return;
  // полученные — первыми (свежие сверху), остальные — в порядке ACHIEVEMENTS
  const items = list.map((a, i) => ({ a, i, at: num(got[a.key]) ? got[a.key] : 0 }));
  items.sort((x, y) => (!!y.at - !!x.at) || (y.at - x.at) || (x.i - y.i));
  $('badgeGrid').replaceChildren(...items.map(({ a, i, at }) => badgeCard(a, i, at, a.key === state?.newBadge, progOf(a.key))));
  const n = items.filter((x) => x.at).length;
  $('badgesSub').textContent = t('album_badges_count', [String(n), String(list.length)]);
}

renderBadges(state);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.state?.newValue) renderBadges(changes.state.newValue);
});

// ---- почта пруда: полочка, весточки, счётчик писем ----
// souvenirs.js и letter-form.js — лениво: без них сувениры рисуются эмодзи
const [souvenirs, letterForm] = await Promise.all([
  import('./souvenirs.js').catch(() => null),
  import('./letter-form.js').catch(() => null),
]);
const SOUV_EMOJI = { shell: '\u{1F41A}', pebble: '\u{1FAA8}', feather: '\u{1FAB6}', acorn: '\u{1F330}', bottle: '\u{1F37E}', clover: '\u{1F340}' };
function souvIcon(kind, size) {
  if (letterForm?.souvenirIcon) return letterForm.souvenirIcon(kind, souvenirs, size);
  const span = document.createElement('span');
  span.className = 'souv-ico emoji';
  span.setAttribute('aria-hidden', 'true');
  span.textContent = SOUV_EMOJI[kind] || '\u{1F381}';
  return span;
}
const tt = (key, subs, fallback = '') => chrome.i18n.getMessage(key, subs) || fallback;
const arr = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);

function shelfCard(item, notes) {
  const li = document.createElement('li');
  li.className = 'shelf-item';
  const kind = str(item.kind);
  const icon = document.createElement('div');
  icon.className = 'shelf-icon';
  icon.append(souvIcon(kind, 40));
  const h = document.createElement('h4');
  h.textContent = tt(`letter_souvenir_${kind}`, undefined, kind);
  const from = document.createElement('p');
  from.className = 'from';
  const when = num(item.at) ? day(item.at) : '';
  from.textContent = str(item.from) ? t('album_shelf_from', [str(item.from), when]) : t('album_shelf_from_anon', [when]);
  li.append(icon, h, from);
  const note = notes.get(item.lid);
  if (note) {
    const q = document.createElement('p');
    q.className = 'note';
    q.textContent = note; // записка друга — только текстом
    li.append(q);
  }
  return li;
}

// текст весточки: wander — шаблон по номеру, lineage — по статусу (строки logic)
function newsText(n) {
  const name = str(nameOf(n)) || t('album_news_someone'); // имя может быть только в nameSeed
  if (n.kind === 'wander') return tt(`news_wander_${n.tpl}`, [name], t('album_news_wander', [name]));
  const friend = str(n.friend) || t('news_friend_anon');
  if (n.status === 'parent') {
    // $3 — готовая фраза: малыши, если есть, иначе икра
    const brood = num(n.kids) ? tt('news_lineage_kids', [String(n.kids)], String(n.kids)) : tt('news_lineage_eggs');
    return tt('news_lineage_parent', [name, friend, brood]);
  }
  return tt(n.status === 'partner' ? 'news_lineage_partner' : 'news_lineage_guest', [name, friend]);
}

let newsSeenOnOpen = null; // что было прочитано при открытии: «новые» подсвечены до перезагрузки
function newsItem(n) {
  const li = document.createElement('li');
  li.className = `news-item ${n.kind === 'lineage' ? 'lineage' : 'wander'}${n.at > newsSeenOnOpen ? ' fresh' : ''}`;
  const c = document.createElement('canvas');
  c.className = 'news-frog';
  c.width = c.height = Math.round(36 * dpr);
  c.setAttribute('aria-hidden', 'true');
  try {
    drawFrog(c.getContext('2d'), c.width, { lid: 0.3, brow: 0, mouth: 0.7, stage: n.kind === 'lineage' ? 'adult' : 'froglet', palette: n.palette });
  } catch { /* незнакомая палитра — без портрета */ }
  const body = document.createElement('div');
  body.className = 'news-body';
  const p = document.createElement('p');
  p.className = 'news-text';
  p.textContent = newsText(n);
  const meta = document.createElement('small');
  meta.className = 'news-meta';
  meta.textContent = n.kind === 'lineage' ? t('album_news_lineage', [day(n.at)]) : day(n.at);
  body.append(p, meta);
  li.append(c, body);
  return li;
}

let lastMail = null;
function renderMail(state) {
  const mail = state?.mail && typeof state.mail === 'object' ? state.mail : {};
  const received = arr(mail.received);
  const shelf = arr(state?.shelf);
  const news = arr(state?.news).filter((n) => num(n.at));
  const seenAt = num(state?.newsSeenAt) ? state.newsSeenAt : 0;
  newsSeenOnOpen ??= seenAt;
  const key = JSON.stringify([received.length, mail.sent ?? 0, shelf, news.map((n) => [n.id, n.at]), received.map((r) => r.lid)]);
  if (key === lastMail) return;
  lastMail = key;

  const sent = num(mail.sent) ? Math.floor(mail.sent) : 0;
  $('mailSub').textContent = t('album_mail_count', [String(received.length), String(sent)]);

  const notes = new Map(received.filter((r) => str(r.note) && r.lid).map((r) => [r.lid, str(r.note)]));
  const items = shelf.map((x, i) => ({ x, i })).sort((a, b) => (b.x.at ?? 0) - (a.x.at ?? 0) || b.i - a.i).map((o) => o.x);
  $('shelf').replaceChildren(...items.map((x) => shelfCard(x, notes)));
  $('shelf').hidden = !items.length;
  $('shelfEmpty').hidden = !!items.length;

  const list = [...news].sort((a, b) => b.at - a.at);
  $('news').replaceChildren(...list.map(newsItem));
  $('news').hidden = !list.length;
  $('newsEmpty').hidden = !!list.length;
  watchNews(list.some((n) => n.at > seenAt));
}

// весточки показались на экране — прочитаны (newtab перестанет показывать листок)
let newsObserver = null;
function watchNews(unread) {
  if (!unread || newsObserver || typeof IntersectionObserver !== 'function') return;
  newsObserver = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    newsObserver.disconnect();
    newsObserver = null;
    Promise.resolve(chrome.runtime.sendMessage({ type: 'seenNews' })).catch(() => {});
  }, { threshold: 0.3 });
  newsObserver.observe($('news'));
}

renderMail(state);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.state?.newValue) renderMail(changes.state.newValue);
});

const JUMP = { '#badges': 'badges', '#news': 'newsTitle', '#shelf': 'shelfTitle', '#mail': 'mail' };
if (JUMP[location.hash]) $(JUMP[location.hash]).scrollIntoView({ block: 'start' });
