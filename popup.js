import { drawFrog, faceFor, animateFace, COSMETICS, stageFor, seasonFor } from './frog.js';
import { statusKey, TAB_LIMIT, diarySummary } from './state.js';
// семейные экспорты берём через пространство имён: так попап не падает, если их ещё нет
import * as stateMod from './state.js';
import { croak } from './sound.js';

const t = (key, subs) => chrome.i18n.getMessage(key, subs) || key;
const $ = (id) => document.getElementById(id);

const dpr = window.devicePixelRatio || 1;
function setup(id) {
  const c = $(id);
  c.width = 200 * dpr;
  c.height = 200 * dpr;
  return c.getContext('2d');
}
const canvas = $('frog');
const ctx = setup('frog');
const wctx = setup('weather');

document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
document.querySelectorAll('[data-i18n-title]').forEach((el) => {
  el.title = t(el.dataset.i18nTitle);
  if (!el.dataset.i18n) el.setAttribute('aria-label', el.title); // у кнопок с текстом подпись — сам текст
});

const HOUR = 3600000;
const lang = (chrome.i18n.getUILanguage?.() || '').startsWith('ru') ? 'ru' : 'en';
// имя члена семьи: nameOf из state.js; если его ещё нет — заданное имя или пусто
const nameOf = (m) => {
  if (!m) return '';
  try {
    if (typeof stateMod.nameOf === 'function') return stateMod.nameOf(m, lang) || '';
  } catch { /* старая форма записи — без имени */ }
  return typeof m.name === 'string' ? m.name : '';
};
const GROW_AT = { tadpole: 24 * HOUR, froglet: 60 * HOUR }; // по контракту: стадии от born

// звук — украшение: если что-то не так, попап не ломаем
const sound = (kind) => Promise.resolve().then(() => croak(kind)).catch(() => {});

let state = null;
let eatingUntil = 0;
let reaction = null;   // { kind: 'happy'|'meh'|'annoyed', at }
const hearts = [];     // { at, x }
let lookTarget = 0;
let look = 0;
let flash = null;      // { key, until } — временная строка статуса
let season = { season: null, holiday: null };

const inFocus = (s) => (s?.focusUntil ?? 0) > Date.now();

// меньше движения: погода замирает, лягушка не «дышит», кадров реже; следим на лету
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
let reducedMotion = motionQuery.matches;
motionQuery.addEventListener?.('change', (e) => { reducedMotion = e.matches; });

function show(s) {
  state = s;
  for (const k of ['satiety', 'mood', 'energy']) $(k).value = s[k];
  const annoyed = reaction?.kind === 'annoyed' && performance.now() - reaction.at < 3000;
  // укор, фокус и прочее statusKey решает сам
  $('status').textContent = flash && performance.now() < flash.until ? t(flash.key)
    : annoyed ? t('status_annoyed') : t(statusKey(s), statusSubs(s));
  season = seasonFor(Date.now(), s);
  showName(s);
  $('toggleSleep').textContent = t(s.asleep ? 'wake' : 'sleep');
  $('feed').disabled = s.asleep;
  $('pet').disabled = s.asleep || inFocus(s); // в фокусе она дремлет — не трогаем
  canvas.classList.toggle('nopet', $('pet').disabled);
  const days = Math.floor((Date.now() - s.born) / 86400000);
  $('stats').textContent = t('stats', [String(days), String(s.eaten)]);
  showCosmetic(s);
  showFamily(s);
  showFocus(s);
  showTodos(s);
  showBadgeToast(s);
  showZombies(s);
  showNews(s);
  letterForm?.refresh(s);
  if (!$('diary').hidden) showDiary(s);
}

// подстановки статуса: statusArgs из state.js (лягушка друга и пр.), иначе — как раньше, вкладки
function statusSubs(s) {
  if (typeof stateMod.statusArgs === 'function') {
    try {
      const a = stateMod.statusArgs(s, Date.now());
      // лягушка друга без имени — «лягушка друга»
      if (Array.isArray(a)) return a.map((v, i) => (i === 0 && v === '' ? t('popup_buddy_anon') : String(v)));
    } catch { /* ниже — по-старому */ }
  }
  return [String(s.tabs), String(TAB_LIMIT)];
}

// ---- весточки: непрочитанные — одна тихая строка в футере, клик — в альбом ----

function unreadNews(s) {
  if (typeof stateMod.unreadNews === 'function') {
    try {
      const l = stateMod.unreadNews(s, Date.now());
      if (Array.isArray(l)) return l.filter((n) => n && Number.isFinite(n.at)).sort((a, b) => b.at - a.at);
    } catch { /* ниже — сами */ }
  }
  const seen = Number.isFinite(s?.newsSeenAt) ? s.newsSeenAt : 0;
  return (Array.isArray(s?.news) ? s.news : [])
    .filter((n) => n && typeof n === 'object' && Number.isFinite(n.at) && n.at > seen)
    .sort((a, b) => b.at - a.at);
}

let newsKey = null;
function showNews(s) {
  const list = unreadNews(s);
  const key = list.map((n) => n.id ?? n.at).join(',');
  if (key === newsKey) return;
  newsKey = key;
  const btn = $('news');
  btn.hidden = !list.length;
  if (!list.length) return;
  const name = nameOf(list[0]).trim(); // в весточке может быть только nameSeed
  btn.textContent = name
    ? (list.length > 1 ? t('popup_news_more', [name, String(list.length - 1)]) : t('popup_news', [name]))
    : t('popup_news_anon');
}

$('news').onclick = () => {
  chrome.tabs.create({ url: `${chrome.runtime.getURL('album.html')}#news` });
  window.close();
};

// ---- имя: над статусом, клик — правка на месте ----

const frogName = (s) => (typeof s?.name === 'string' && s.name.trim()) || t('frog_default_name');
let editingName = false;

function showName(s) {
  if (editingName) return; // не перебивать набор ежесекундным show()
  $('frogName').textContent = frogName(s);
}

function startRename() {
  if (!state || editingName) return;
  editingName = true;
  const input = $('nameInput');
  input.value = state.name || '';
  input.placeholder = t('frog_default_name');
  $('frogName').hidden = true;
  input.hidden = false;
  input.focus();
  input.select();
}

async function endRename(save) {
  if (!editingName) return;
  editingName = false;
  const input = $('nameInput');
  const name = input.value.trim().slice(0, 20);
  input.hidden = true;
  $('frogName').hidden = false;
  if (save && state && name !== (state.name || '')) {
    $('frogName').textContent = name || t('frog_default_name'); // сразу, не дожидаясь фона
    try {
      const s = await chrome.runtime.sendMessage({ type: 'rename', name });
      if (s && !s.error) show(s);
    } catch { /* фон спит — имя придёт через storage.onChanged */ }
  }
  if (state) showName(state);
  $('frogName').focus({ preventScroll: true });
}

$('frogName').onclick = startRename;
$('nameInput').onkeydown = (e) => {
  if (e.key === 'Enter') { e.preventDefault(); endRename(true); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endRename(false); } // Esc не закрывает попап
};
// ушли из поля — как Esc: сохраняет только Enter
$('nameInput').onblur = () => endRename(false);

// вкладки-зомби: давно не открывались
function showZombies(s) {
  const n = s.zombies ?? 0;
  $('zombies').hidden = n <= 0;
  if (n > 0) $('zombiesText').textContent = t('popup_zombies', [String(n)]);
  $('eatZombies').disabled = s.asleep;
}

// следующий наряд за съеденные вкладки; головастику — сколько до лягушонка
function showCosmetic(s) {
  if (stageFor(s, Date.now()) === 'tadpole') {
    const h = Math.max(1, Math.ceil((s.born + GROW_AT.tadpole - Date.now()) / HOUR));
    $('cosmetic').textContent = t('popup_grow_in', [String(h)]);
    return;
  }
  const next = COSMETICS.find((c) => (s.eaten ?? 0) < c.at);
  $('cosmetic').textContent = next
    ? t('popup_cosmetic_next', [t(`cosmetic_${next.key}`), String(next.at - (s.eaten ?? 0))])
    : decorLine(s) || t('popup_cosmetic_all');
}

// все наряды собраны — что следующим появится в пруду (DECOR из state.js)
function decorLine(s) {
  const DECOR = stateMod.DECOR;
  if (!Array.isArray(DECOR) || !DECOR.length) return '';
  let have = [];
  try { have = typeof stateMod.decorFor === 'function' ? stateMod.decorFor(s) : []; } catch { have = []; }
  const next = DECOR.find((d) => !have.includes(d.key));
  if (!next) return t('popup_decor_all');
  const need = [];
  if (next.focus) need.push(t('popup_decor_need_focus', [String(Math.max(1, next.focus - (s.focusDone ?? 0)))]));
  if (next.eaten) need.push(t('popup_decor_need_eaten', [String(Math.max(1, next.eaten - (s.eaten ?? 0)))]));
  return t('popup_decor_next', [t(`decor_${next.key}`), need.join(t('popup_decor_or'))]);
}

// ---- семья: пара, икра, головастики, лягушата — одной строкой ----

const CARE_DAYS = stateMod.CARE_DAYS ?? 3;
const GROW_AFTER = 48 * HOUR; // запасной вариант, если в state.js ещё нет broodStage
const broodStage = (m, now) => (typeof stateMod.broodStage === 'function'
  ? stateMod.broodStage(m, now)
  : now - m.hatchedAt < GROW_AFTER ? 'tadpole' : 'froglet');

let partnerDrawn = null; // палитра, которой уже нарисована мини-иконка

function drawPartner(palette) {
  const c = $('partnerIcon');
  if (partnerDrawn === palette) return;
  partnerDrawn = palette;
  c.width = c.height = Math.round(20 * dpr);
  drawFrog(c.getContext('2d'), c.width, { palette, lid: 0.3, brow: 0, mouth: 0.6 });
}

function showFamily(s) {
  const now = Date.now();
  const fam = s.family ?? {};
  const brood = (fam.brood ?? []).map((m) => broodStage(m, now)).filter((st) => st !== 'gone');
  const tadpoles = brood.filter((st) => st === 'tadpole').length;
  const froglets = brood.length - tadpoles;
  const guests = fam.guests?.length ?? 0;
  const parts = [];
  if (fam.partner) {
    const pn = nameOf(fam.partner);
    if (pn) parts.push(fam.partner.from ? t('popup_family_partner_named_from', [pn, fam.partner.from]) : t('popup_family_partner_named', [pn]));
    else parts.push(fam.partner.from ? t('popup_family_partner_from', [fam.partner.from]) : t('popup_family_partner'));
  }
  if (fam.clutch) parts.push(t('popup_family_eggs'));
  // до трёх — по именам, больше — числом (строка одна и тихая)
  const named = (list, many, few) => {
    const names = list.map(nameOf).filter(Boolean);
    return list.length <= 3 && names.length === list.length ? t(few, [names.join(', ')]) : t(many, [String(list.length)]);
  };
  const alive = (fam.brood ?? []).filter((m) => broodStage(m, now) !== 'gone');
  if (tadpoles) parts.push(named(alive.filter((m) => broodStage(m, now) === 'tadpole'), 'popup_family_tadpoles', 'popup_family_tadpoles_named'));
  if (froglets) parts.push(named(alive.filter((m) => broodStage(m, now) !== 'tadpole'), 'popup_family_froglets', 'popup_family_froglets_named'));
  if (guests) parts.push(named(fam.guests, 'popup_family_guests', 'popup_family_guests_named'));

  let text = '';
  if (parts.length) text = parts.join(' · ');
  else if (stageFor(s, now) === 'adult') {
    // пары нет: подсказка, сколько ещё дней заботы
    const left = Math.max(1, CARE_DAYS - (fam.care?.streak ?? 0));
    text = t('popup_family_care', [String(left)]);
  }
  $('family').hidden = !text;
  $('familyText').textContent = text;
  $('familyLabel').hidden = !parts.length;
  $('partnerIcon').hidden = !fam.partner;
  if (fam.partner) drawPartner(fam.partner.palette);
  $('familyGift').hidden = !froglets;
}

// подарить лягушонка можно только с новой вкладки (там пруд)
$('familyGift').onclick = () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('newtab.html') });
  window.close();
};

function showFocus(s) {
  const left = (s.focusUntil ?? 0) - Date.now();
  const on = left > 0;
  $('startFocus').hidden = on;
  $('focusRun').hidden = !on;
  showFocusTask(s, on);
  if (!on) return;
  const sec = Math.ceil(left / 1000);
  $('focusTimer').textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

// над чем сидим: s.focusTask ставит 'focusTodo' (задача из списка дел)
function showFocusTask(s, on) {
  const task = on && typeof s.focusTask === 'string' ? s.focusTask.trim() : '';
  const el = $('focusTask');
  el.hidden = !task;
  if (!task) return;
  if (el.dataset.task === task) return;
  el.dataset.task = task;
  const b = document.createElement('b');
  b.textContent = task;
  el.replaceChildren(`${t('popup_focus_task')} `, b);
  el.title = task;
}

// ---- дела: только счётчик «Дела: 3 из 5», сам список — на новой вкладке ----

function todosCount(s) {
  const now = Date.now();
  if (typeof stateMod.todosSummary === 'function') {
    try { return stateMod.todosSummary(s, now); } catch { /* ниже — запасной подсчёт */ }
  }
  if (!Array.isArray(s.todos)) return null;
  const today = new Date(now).toDateString();
  const open = s.todos.filter((x) => x && !x.doneAt).length;
  const doneToday = s.todos.filter((x) => x?.doneAt && new Date(x.doneAt).toDateString() === today).length;
  return { open, doneToday, total: open + doneToday };
}

let todosKey = '';
function showTodos(s) {
  const sum = todosCount(s);
  const btn = $('todos');
  const key = sum ? `${sum.doneToday}/${sum.total}` : '';
  if (key === todosKey) return;
  todosKey = key;
  btn.hidden = !sum;
  if (!sum) return;
  const text = document.createElement('span');
  const bar = document.createElement('span');
  bar.className = 'todos-bar';
  const fill = document.createElement('i');
  const arrow = document.createElement('span');
  arrow.className = 'todos-arrow';
  arrow.textContent = '\u2192';
  if (sum.total > 0) {
    text.textContent = sum.open ? t('popup_todos', [String(sum.doneToday), String(sum.total)]) : t('popup_todos_all_done', [String(sum.total)]);
    fill.style.width = `${Math.round((sum.doneToday / sum.total) * 100)}%`;
    bar.append(fill);
    btn.replaceChildren(text, bar, arrow);
  } else {
    text.textContent = t('popup_todos_empty');
    btn.replaceChildren(text, arrow);
  }
}

$('todos').onclick = () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('newtab.html') });
  window.close();
};

// ---- новый значок: тост, клик — в альбом; фону сообщаем 'seenBadge' сразу ----

// иконки: эмодзи из ACHIEVEMENTS (если есть), иначе своя таблица; круг — цвет по номеру
const BADGE_ICON = {
  eaten_100: '\u{1F374}', eaten_1000: '\u{1F3C6}', flies_100: '\u{1FAB0}', focus_10: '\u{1F3AF}',
  focus_week: '\u{1F9D8}', night_owl: '\u{1F989}', early_bird: '\u{1F426}', partner: '\u{1F49E}',
  gifted_3: '\u{1F381}', released_10: '\u{1F30A}', todos_50: '\u2705', all_done_7: '\u{1FAB7}',
  fly_record_30: '\u26A1', birthday: '\u{1F382}', zombie_slayer: '\u{1F9DF}', names: '\u{1F3F7}\uFE0F',
  letters_5: '\u2709\uFE0F', shelf_6: '\u{1F41A}', lineage: '\u{1F333}',
};
const BADGE_HUES = [95, 35, 200, 330, 160, 270, 15, 55];
function badgeInfo(key) {
  const list = Array.isArray(stateMod.ACHIEVEMENTS) ? stateMod.ACHIEVEMENTS : [];
  const i = Math.max(0, list.findIndex((a) => a?.key === key));
  const a = list[i] ?? {};
  const icon = (typeof a.icon === 'string' && a.icon) || (typeof a.emoji === 'string' && a.emoji) || BADGE_ICON[key] || '\u{1F3C5}';
  const name = chrome.i18n.getMessage(`album_badges_name_${key}`) || key.replace(/_/g, ' ');
  return { icon, name, hue: BADGE_HUES[i % BADGE_HUES.length] };
}

let toastKey = null;
let toastTimer = 0;
function showBadgeToast(s) {
  const key = typeof s.newBadge === 'string' && s.newBadge ? s.newBadge : null;
  if (!key || key === toastKey) return;
  toastKey = key;
  const info = badgeInfo(key);
  $('toastIcon').textContent = info.icon;
  $('toastIcon').style.background = `hsl(${info.hue} 55% 78%)`;
  $('toastName').textContent = info.name;
  const toast = $('toast');
  toast.title = t('popup_badge_open');
  toast.classList.remove('out');
  toast.hidden = false;
  if (!reducedMotion) sound('pet');
  // увидели — значит, показан; повторно не всплывёт
  chrome.runtime.sendMessage({ type: 'seenBadge', key }).catch(() => {});
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 6000);
}
function hideToast() {
  clearTimeout(toastTimer);
  const toast = $('toast');
  if (toast.hidden) return;
  if (reducedMotion) { toast.hidden = true; return; }
  toast.classList.add('out');
  toastTimer = setTimeout(() => { toast.hidden = true; toast.classList.remove('out'); }, 300);
}
$('toast').onclick = () => {
  chrome.tabs.create({ url: `${chrome.runtime.getURL('album.html')}#badges` });
  window.close();
};

// ---- меню «…»: открытка и письмо другу ----

const moreMsg = (key, err = false) => {
  const el = $('moreMsg');
  el.textContent = key ? t(key) : '';
  el.classList.toggle('err', err);
  el.hidden = !key;
};

$('moreBtn').onclick = () => {
  const open = $('more').hidden;
  $('more').hidden = !open;
  $('moreBtn').setAttribute('aria-expanded', String(open));
  if (!open) { closeLetter(); moreMsg(null); }
};

const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

$('postcard').onclick = async () => {
  if (!state) return;
  const btn = $('postcard');
  btn.disabled = true;
  moreMsg('popup_postcard_wait');
  try {
    const { makePostcard } = await import('./postcard.js');
    const theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    const blob = await makePostcard(state, { lang, theme, season: seasonFor(Date.now(), state), t });
    if (!(blob instanceof Blob)) throw new Error('no blob');
    download(blob, `froggotchi-postcard-${ymd()}.png`);
    moreMsg('popup_postcard_done');
  } catch {
    moreMsg('popup_postcard_failed', true);
  } finally {
    btn.disabled = false;
  }
};

// письмо другу: форма из letter-form.js, грузим по первому клику —
// без модуля (или state.js без encodeLetter) попап живёт, пишет «не вышло»
let letterForm = null;
function closeLetter() {
  $('letterBox').hidden = true;
  $('letter').setAttribute('aria-expanded', 'false');
  letterForm?.reset();
}
$('letter').onclick = async () => {
  if (!$('letterBox').hidden) { closeLetter(); return; }
  moreMsg(null);
  try {
    if (!letterForm) {
      const { mountLetterForm } = await import('./letter-form.js');
      letterForm = mountLetterForm($('letterBox'), {
        t, lang, compact: true,
        getState: () => state,
        send: (msg) => chrome.runtime.sendMessage(msg),
      });
    }
  } catch {
    moreMsg('popup_letter_failed', true);
    return;
  }
  if (state) letterForm.refresh(state);
  $('letterBox').hidden = false;
  $('letter').setAttribute('aria-expanded', 'true');
  letterForm.focus();
};

// таймер фокуса и конец укора/фокуса без новых сообщений — раз в секунду из цикла кадров,
// без отдельного setInterval (попап живёт, только пока открыт)
let lastShow = 0;

async function send(type) {
  const s = await chrome.runtime.sendMessage({ type });
  show(s);
  return s;
}

function addHearts(n, delay = 0) {
  const now = performance.now() + delay;
  for (let i = 0; i < n; i++) hearts.push({ at: now + i * 150, x: 35 + Math.random() * 30 });
}

// ---- дневник за неделю ----

function showDiary(s) {
  const d = diarySummary(s, Date.now());
  $('dEaten').textContent = d.eaten;
  $('dFlies').textContent = d.flies;
  $('dFocus').textContent = d.focus;
  $('dPetted').textContent = d.petted;
  $('dSleep').textContent = d.typicalSleep ?? '—';
  $('dBest').textContent = d.best?.eaten ? t('diary_best_value', [dayName(d.best.date), String(d.best.eaten)]) : '—';
  const quiet = !d.eaten && !d.flies && !d.focus && !d.petted;
  $('diaryNote').textContent = quiet ? t('diary_empty') : '';
}

// 'YYYY-MM-DD' (локальная дата) → «1 дек.»
function dayName(ymd) {
  const [y, m, dd] = String(ymd).split('-').map(Number);
  if (!y || !m || !dd) return String(ymd);
  return new Date(y, m - 1, dd).toLocaleDateString(chrome.i18n.getUILanguage?.() || undefined, { day: 'numeric', month: 'short' });
}

function toggleDiary() {
  const open = $('diary').hidden;
  $('diary').hidden = !open;
  $('home').hidden = open;
  const btn = $('diaryBtn');
  btn.setAttribute('aria-pressed', String(open));
  btn.title = t(open ? 'popup_diary_back' : 'popup_diary');
  btn.setAttribute('aria-label', btn.title);
  if (open && state) showDiary(state);
}

// ---- лягушка в гости на текущую страницу ----

async function visit() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('no tab');
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['visit.js'] });
    window.close();
  } catch {
    // chrome://, магазин расширений и прочие служебные страницы — туда нельзя
    flash = { key: 'popup_visit_denied', until: performance.now() + 3000 };
    if (state) show(state);
    setTimeout(() => state && show(state), 3100);
  }
}

// фон мог поменять состояние сам (вкладки, муха, конец фокуса)
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.state?.newValue) show(changes.state.newValue);
});

async function pet() {
  if (!state || state.asleep || inFocus(state)) return;
  const s = await send('pet');
  reaction = { kind: s.reaction, at: performance.now() };
  addHearts(s.reaction === 'happy' ? 3 : s.reaction === 'meh' ? 1 : 0);
  if (s.reaction !== 'annoyed') sound('pet');
  show(s);
  setTimeout(() => state && show(state), 3100); // вернуть обычную фразу
}

$('feed').onclick = () => { eatingUntil = performance.now() + 700; sound('eat'); send('feed'); };
// съесть зомби: background закрывает вкладки, мы — жуём и радуемся
$('eatZombies').onclick = async () => {
  $('eatZombies').disabled = true;
  const s = await send('eatZombies');
  if (!s || s.error) return;
  eatingUntil = performance.now() + 1400;
  reaction = { kind: 'happy', at: performance.now() + 1400 }; // дожевала — улыбается
  sound('eat');
  addHearts(3, 1200);
};
$('diaryBtn').onclick = toggleDiary;
$('albumBtn').onclick = () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('album.html') });
  window.close();
};
$('visit').onclick = visit;
$('pet').onclick = pet;
$('toggleSleep').onclick = () => send('toggleSleep');
$('startFocus').onclick = () => send('startFocus');
$('stopFocus').onclick = () => send('stopFocus');
// если Chrome не смог открыть страницу настроек штатно — открываем её напрямую
$('options').onclick = () => chrome.runtime.openOptionsPage().catch(() => chrome.tabs.create({ url: chrome.runtime.getURL('options.html') }));
canvas.onclick = pet;
canvas.onmousemove = (e) => { lookTarget = (e.offsetX / 100 - 1); };
canvas.onmouseleave = () => { lookTarget = 0; };

let lastFrame = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  if (state && now - lastShow >= 1000) { lastShow = now; show(state); }
  // меньше движения: ~4 кадра в секунду, пока ничего не происходит
  const busy = now < eatingUntil || hearts.length || (reaction && now - reaction.at < 1200);
  if (reducedMotion && !busy && now - lastFrame < 250) return;
  const dt = Math.min(100, now - lastFrame);
  lastFrame = now;
  if (state) {
    const face = faceFor(state, Date.now());
    animateFace(face, state, now); // дыхание, моргание, зевки — общие с newtab
    if (reducedMotion) face.breath = 0;
    look += (lookTarget - look) * 0.15;
    face.look = look;
    if (now < eatingUntil) {
      face.mouthOpen = Math.abs(Math.sin((eatingUntil - now) / 70));
    }
    applyReaction(face, now);
    drawFrog(ctx, canvas.width, face);
    if (state.asleep) drawZ(now);
    drawHearts(now);
    drawWeather(reducedMotion ? 0 : now, dt);
  }
}

function applyReaction(face, now) {
  if (!reaction) return;
  const age = now - reaction.at;
  if (age < 0) return;
  if (reaction.kind === 'annoyed' && age < 1200) {
    face.brow = -0.9;
    face.mouth = -1;
    face.lid = 0.35;
    face.shiftX = age < 500 ? Math.sin(age / 35) * 3 * (1 - age / 500) : 0; // мотает головой
  } else if (reaction.kind !== 'annoyed' && age < 1000) {
    face.joy = 1;
    face.brow = 0;
    face.mouth = reaction.kind === 'happy' ? 1 : 0.6;
  }
}

function heartPath(x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.9);
  ctx.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.6, y - r * 1.3, x, y - r * 0.4);
  ctx.bezierCurveTo(x + r * 0.6, y - r * 1.3, x + r * 1.6, y - r * 0.2, x, y + r * 0.9);
}

function drawHearts(now) {
  const s = canvas.width / 100;
  for (let i = hearts.length - 1; i >= 0; i--) {
    const p = (now - hearts[i].at) / 1300;
    if (p < 0) continue;
    if (p >= 1) { hearts.splice(i, 1); continue; }
    const x = hearts[i].x + Math.sin(p * 6 + i) * 3;
    const y = 30 - p * 28;
    ctx.save();
    ctx.scale(s, s);
    ctx.globalAlpha = 1 - p * p;
    heartPath(x, y, 3.5 + p * 2);
    ctx.fillStyle = '#e0607a';
    ctx.strokeStyle = '#1d2616';
    ctx.lineWidth = 1.2;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawZ(now) {
  const s = canvas.width / 100;
  ctx.save();
  ctx.fillStyle = getComputedStyle(document.body).color;
  for (let i = 0; i < 3; i++) {
    const p = ((now / 1800) + i / 3) % 1;
    ctx.globalAlpha = 1 - p;
    ctx.font = `bold ${(8 + p * 8) * s}px system-ui`;
    ctx.fillText('z', (80 + p * 10) * s, (22 - p * 18) * s);
  }
  ctx.restore();
}

// ---- погода от настроения: левый верхний угол, под лягушкой ----

const WEATHER_INK = 'rgba(29,38,22,.55)';
const sky = { rain: 0, cloud: 0, sun: 0, moon: 0 }; // текущая непрозрачность каждого слоя
let skyReady = false;

function weatherKind(s) {
  if (s.mood < 35) return 'rain';
  if (s.mood <= 75) return 'cloud';
  return s.night ? 'moon' : 'sun';
}

function drawWeather(now, dt) {
  const want = weatherKind(state);
  for (const k in sky) {
    const target = k === want ? 1 : 0;
    // при открытии попапа — сразу нужная погода, дальше кроссфейд ~1 с
    sky[k] = skyReady ? approach(sky[k], target, dt / 1000) : target;
  }
  skyReady = true;

  const s = wctx.canvas.width / 100;
  wctx.clearRect(0, 0, wctx.canvas.width, wctx.canvas.height);
  wctx.save();
  wctx.scale(s, s);
  wctx.lineCap = 'round';
  wctx.lineJoin = 'round';
  if (sky.sun > 0.01) layer(sky.sun, () => drawSun(now));
  if (sky.moon > 0.01) layer(sky.moon, () => drawMoon(now));
  if (sky.cloud > 0.01) layer(sky.cloud * 0.85, () => cloud(15, 13, 0.8, '#fbfaf2'));
  const winter = season.season === 'winter';
  // зимой из тучи сыплет снег, а не дождь
  if (sky.rain > 0.01) layer(sky.rain, () => { winter ? drawCloudSnow(now) : drawRain(now); cloud(16, 12, 1, '#9aa0a6'); });
  if (winter) drawSnow(now);
  if (season.holiday === 'newyear') drawGarland(now);
  wctx.restore();
}

// снежинка — точка с мягким краем
function flake(x, y, r) {
  wctx.beginPath();
  wctx.arc(x, y, r, 0, Math.PI * 2);
  wctx.fill();
  wctx.stroke();
}

// редкий снег поверх всей сцены (за лягушкой)
function drawSnow(now) {
  wctx.save();
  wctx.fillStyle = '#fff';
  wctx.strokeStyle = 'rgba(29,38,22,.25)';
  wctx.lineWidth = 0.4;
  for (let i = 0; i < 9; i++) {
    const p = ((now / 9000) + i * 0.113 + (i % 3) * 0.29) % 1;
    const x = (i * 11.3 + 7 + Math.sin(now / 1300 + i * 2) * 2.5) % 100;
    wctx.globalAlpha = Math.min(1, (1 - p) * 3) * 0.9;
    flake(x, p * 104 - 2, 0.9 + (i % 3) * 0.35);
  }
  wctx.restore();
}

// снег из тучи — вместо капель
function drawCloudSnow(now) {
  wctx.fillStyle = '#fff';
  wctx.strokeStyle = 'rgba(90,110,130,.6)';
  wctx.lineWidth = 0.5;
  for (let i = 0; i < 7; i++) {
    const p = ((now / 1800) + i * 0.37) % 1;
    const x = 7 + i * 2.6 + Math.sin(now / 400 + i) * 0.8;
    wctx.save();
    wctx.globalAlpha *= 1 - p * p;
    flake(x, 17 + p * 18, 1);
    wctx.restore();
  }
}

// гирлянда по верхнему краю: провисший провод и мигающие огоньки
const BULBS = ['#e0607a', '#f4c84a', '#7cc27a', '#6aa8e0', '#e0607a', '#f4c84a'];
function drawGarland(now) {
  // между солнцем/тучей слева и кнопками справа: две провисающие дуги
  const X0 = 30, X1 = 76;
  const sag = (x) => 1.5 + Math.sin(((x - X0) / (X1 - X0)) * Math.PI * 2) ** 2 * 3;
  wctx.save();
  wctx.strokeStyle = WEATHER_INK;
  wctx.lineWidth = 0.6;
  wctx.beginPath();
  for (let x = X0; x <= X1; x += 1) wctx.lineTo(x, sag(x));
  wctx.stroke();
  BULBS.forEach((c, i) => {
    const x = X0 + 4 + i * 7.6;
    const on = Math.sin(now / 500 + i * 1.9) > -0.2;
    wctx.globalAlpha = on ? 1 : 0.3;
    wctx.fillStyle = c;
    wctx.beginPath();
    wctx.ellipse(x, sag(x) + 2, 1.3, 1.9, 0, 0, Math.PI * 2);
    wctx.fill();
    wctx.stroke();
    if (on) { // ореол
      wctx.globalAlpha = 0.25;
      wctx.beginPath();
      wctx.arc(x, sag(x) + 2, 3.2, 0, Math.PI * 2);
      wctx.fill();
    }
  });
  wctx.restore();
}

function approach(v, target, step) {
  return v < target ? Math.min(target, v + step) : Math.max(target, v - step);
}

function layer(alpha, draw) {
  wctx.save();
  wctx.globalAlpha = alpha;
  draw();
  wctx.restore();
}

function cloud(x, y, k, fill) {
  wctx.save();
  wctx.translate(x, y);
  wctx.scale(k, k);
  wctx.beginPath();
  wctx.moveTo(-11, 4);
  wctx.arc(-7, 1, 4.5, Math.PI * 0.6, Math.PI * 1.5);
  wctx.arc(0, -2, 6.5, Math.PI * 1.1, Math.PI * 1.9);
  wctx.arc(7, 1, 4.5, Math.PI * 1.5, Math.PI * 0.4);
  wctx.closePath();
  wctx.fillStyle = fill;
  wctx.fill();
  wctx.strokeStyle = WEATHER_INK;
  wctx.lineWidth = 1.2;
  wctx.stroke();
  wctx.restore();
}

// капли — косые штрихи, падают из-под тучи и тают
function drawRain(now) {
  wctx.strokeStyle = 'rgba(90,130,170,.85)';
  wctx.lineWidth = 1.4;
  for (let i = 0; i < 7; i++) {
    const p = ((now / 800) + i * 0.37) % 1;
    const x = 6 + i * 2.6 - p * 2;
    const y = 17 + p * 20;
    wctx.save();
    wctx.globalAlpha *= 1 - p * p;
    wctx.beginPath();
    wctx.moveTo(x, y);
    wctx.lineTo(x - 1, y + 4);
    wctx.stroke();
    wctx.restore();
  }
}

function drawSun(now) {
  const x = 13, y = 13;
  wctx.save();
  wctx.translate(x, y);
  wctx.rotate(now / 6000); // лучики медленно крутятся
  wctx.strokeStyle = '#e0a83a';
  wctx.lineWidth = 1.6;
  for (let i = 0; i < 8; i++) {
    wctx.rotate(Math.PI / 4);
    wctx.beginPath();
    wctx.moveTo(8, 0);
    wctx.lineTo(i % 2 ? 10.5 : 12, 0);
    wctx.stroke();
  }
  wctx.restore();
  wctx.beginPath();
  wctx.arc(x, y, 5.8, 0, Math.PI * 2);
  wctx.fillStyle = '#f4c84a';
  wctx.fill();
  wctx.strokeStyle = WEATHER_INK;
  wctx.lineWidth = 1.2;
  wctx.stroke();
}

function drawMoon(now) {
  const x = 13, y = 13;
  // серп: круг минус смещённый круг
  wctx.beginPath();
  wctx.arc(x, y, 6.5, Math.PI * 0.35, Math.PI * 1.65);
  wctx.arc(x + 3.2, y - 1.2, 5.2, Math.PI * 1.45, Math.PI * 0.5, true);
  wctx.closePath();
  wctx.fillStyle = '#efe6b0';
  wctx.fill();
  wctx.strokeStyle = WEATHER_INK;
  wctx.lineWidth = 1.1;
  wctx.stroke();
  star(26, 7, 1.8, now, 0);
  star(6, 26, 1.4, now, 2);
  star(30, 19, 1.1, now, 4);
}

function star(x, y, r, now, phase) {
  const tw = 0.55 + 0.45 * Math.sin(now / 700 + phase); // мерцает
  wctx.save();
  wctx.globalAlpha *= tw;
  wctx.fillStyle = '#efe6b0';
  wctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rr = i % 2 ? r * 0.35 : r;
    wctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  wctx.closePath();
  wctx.fill();
  wctx.restore();
}

send('get');
requestAnimationFrame(frame);
