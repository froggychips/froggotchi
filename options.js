// Настройки: лягушка на новой вкладке (по умолчанию — да), звуки (по умолчанию — нет),
// резервная копия состояния в файл и обратно, почта пруда (письма, визиты, подарки),
// имя лягушки, тихий фон пруда (ambient.js) и ссылка на альбом.
import { croak } from './sound.js';

const t = (key, subs) => chrome.i18n.getMessage(key, subs) || key;
const $ = (id) => document.getElementById(id);
document.title = t('options_title');
document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });

const saved = $('saved');
let hideTimer = 0;

const { settings } = await chrome.storage.sync.get('settings');
$('newtab').checked = settings?.newtab !== false;
$('sound').checked = settings?.sound === true;
$('listen').disabled = !$('sound').checked;

function flashSaved() {
  saved.hidden = false;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => { saved.hidden = true; }, 1500);
}

async function save(patch) {
  const { settings: cur } = await chrome.storage.sync.get('settings');
  await chrome.storage.sync.set({ settings: { ...cur, ...patch } });
  flashSaved();
}

$('newtab').onchange = () => save({ newtab: $('newtab').checked });
$('sound').onchange = async () => {
  $('listen').disabled = !$('sound').checked;
  await save({ sound: $('sound').checked });
};
$('listen').onclick = () => croak('pet');

// --- имя: то же сообщение 'rename', что и в попапе
const nameInput = $('frogName');
nameInput.placeholder = t('frog_default_name');
let savedName = '';
{
  const { state } = await chrome.storage.local.get('state');
  savedName = typeof state?.name === 'string' ? state.name : '';
  nameInput.value = savedName;
}
const nameDirty = () => nameInput.value.trim() !== savedName;
nameInput.oninput = () => { $('nameSave').disabled = !nameDirty(); };
async function saveName() {
  if (!nameDirty()) return;
  $('nameSave').disabled = true;
  try {
    const res = await chrome.runtime.sendMessage({ type: 'rename', name: nameInput.value.trim().slice(0, 20) });
    if (res && !res.error) {
      savedName = typeof res.name === 'string' ? res.name : nameInput.value.trim();
      nameInput.value = savedName;
      flashSaved();
    }
  } catch { /* фон не ответил — кнопка снова доступна */ }
  $('nameSave').disabled = !nameDirty();
}
$('nameSave').onclick = saveName;
nameInput.onkeydown = (e) => {
  if (e.key === 'Enter') { e.preventDefault(); saveName(); }
  if (e.key === 'Escape') { nameInput.value = savedName; $('nameSave').disabled = true; }
};
// имя поменяли в попапе, пока настройки открыты
chrome.storage.onChanged.addListener((changes, area) => {
  const v = changes.state?.newValue;
  if (area !== 'local' || !v) return;
  const n = typeof v.name === 'string' ? v.name : '';
  if (n === savedName) return;
  const untouched = !nameDirty();
  savedName = n;
  if (untouched && document.activeElement !== nameInput) nameInput.value = n;
  $('nameSave').disabled = !nameDirty();
});

// --- тихий фон пруда: settings.ambient { kind, volume }
const AMBIENT_KINDS = ['off', 'auto', 'rain', 'chorus', 'wind'];
const amb = {
  kind: AMBIENT_KINDS.includes(settings?.ambient?.kind) ? settings.ambient.kind : 'off',
  volume: Number.isFinite(settings?.ambient?.volume) ? Math.min(1, Math.max(0, settings.ambient.volume)) : 0.4,
};
const vol = $('ambientVolume');
const ambMsg = $('ambientMsg');
document.querySelector(`input[name="ambient"][value="${amb.kind}"]`).checked = true;
vol.value = String(Math.round(amb.volume * 100));

function showAmbient() {
  const off = amb.kind === 'off';
  vol.disabled = off;
  $('ambientListen').disabled = off;
  $('ambientVolumeOut').textContent = `${vol.value}%`;
  $('ambientAbout').textContent = t(`options_ambient_${amb.kind}_hint`);
}
showAmbient();

// auto — правило из ambient.js (то же, что на новой вкладке): в фокусе дождь, вечером/ночью хор, иначе ветер
async function resolveKind(kind) {
  if (kind !== 'auto') return kind;
  const { state } = await chrome.storage.local.get('state');
  return ambient.resolveAuto(state, Date.now());
}

let ambient = null;      // модуль ambient.js, грузим по первому «Послушать»
let listenTimer = 0;
const listening = () => !!listenTimer;
function setListenLabel() {
  $('ambientListen').textContent = t(listening() ? 'options_ambient_stop' : 'options_ambient_listen');
}
function stopListen() {
  clearTimeout(listenTimer);
  listenTimer = 0;
  try { ambient?.stopAmbient(); } catch { /* уже тихо */ }
  setListenLabel();
}
$('ambientListen').onclick = async () => {
  if (listening()) { stopListen(); return; }
  ambMsg.hidden = true;
  try {
    ambient ??= await import('./ambient.js');
    const kind = await resolveKind(amb.kind);
    ambient.startAmbient(kind, amb.volume);
    listenTimer = setTimeout(stopListen, 5000);
    setListenLabel();
  } catch {
    ambMsg.textContent = t('options_ambient_unavailable');
    ambMsg.classList.add('err');
    ambMsg.hidden = false;
  }
};

$('ambientKind').onchange = async (e) => {
  if (e.target.name !== 'ambient') return;
  amb.kind = e.target.value;
  showAmbient();
  if (amb.kind === 'off') stopListen();
  else if (listening()) { // слушаем — сразу переключить звук
    try { ambient.stopAmbient(); ambient.startAmbient(await resolveKind(amb.kind), amb.volume); } catch { /* не страшно */ }
  }
  await save({ ambient: { ...amb } });
};
vol.oninput = () => {
  amb.volume = Number(vol.value) / 100;
  $('ambientVolumeOut').textContent = `${vol.value}%`;
  if (listening()) { try { ambient.setAmbientVolume(amb.volume); } catch { /* не страшно */ } }
};
vol.onchange = () => save({ ambient: { ...amb } });

// --- альбом
$('openAlbum').onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL('album.html') });

// --- резервная копия
const msg = $('msg');
const show = (text, err = false) => {
  msg.textContent = text;
  msg.classList.toggle('err', err);
  msg.hidden = false;
};

$('export').onclick = async () => {
  const { state } = await chrome.storage.local.get('state');
  if (!state) { show(t('options_export_empty'), true); return; }
  const d = new Date();
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `froggotchi-${day}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  show(t('options_export_done'));
};

// загрузка: файл → разбор → инлайн-подтверждение → importState в background
let pending = null;
const confirmBox = $('confirm');
const resetImport = () => { pending = null; confirmBox.hidden = true; $('file').value = ''; };

$('import').onclick = () => { msg.hidden = true; $('file').click(); };
$('file').onchange = async () => {
  const file = $('file').files[0];
  if (!file) return;
  try {
    pending = JSON.parse(await file.text());
    if (!pending || typeof pending !== 'object' || Array.isArray(pending)) throw new Error('not an object');
  } catch {
    resetImport();
    show(t('options_import_bad_file'), true);
    return;
  }
  $('confirmText').textContent = t('options_import_ask');
  confirmBox.hidden = false;
  $('confirmYes').focus();
};
$('confirmNo').onclick = resetImport;
$('confirmYes').onclick = async () => {
  const state = pending;
  resetImport();
  try {
    const res = await chrome.runtime.sendMessage({ type: 'importState', state });
    if (!res || res.error) show(`${t('options_import_failed')} ${res?.error ?? ''}`.trim(), true);
    else show(t('options_import_done'));
  } catch (e) {
    show(`${t('options_import_failed')} ${e.message ?? ''}`.trim(), true);
  }
};

// --- почта пруда: одно поле на всё — письмо POND2, визит POND1, лягушонок FROG1;
// плюс форма «Написать письмо» (letter-form.js, та же, что в попапе).
// state.js — через пространство имён и лениво: настройки не падают, если в нём ещё нет новых экспортов
const stateMod = await import('./state.js').catch(() => ({}));
const lang = (chrome.i18n.getUILanguage?.() || '').startsWith('ru') ? 'ru' : 'en';
const mailMsg = $('mailMsg');
const mailCode = $('mailCode');
const mailShow = (text, err = false) => {
  mailMsg.textContent = text;
  mailMsg.classList.toggle('err', err);
  mailMsg.hidden = false;
};
// код ищем в тексте: в файле или сообщении вокруг него может быть что угодно
const findCode = (text) => String(text).match(/(?:POND2|POND1|FROG1)\.[A-Za-z0-9_-]+/)?.[0] ?? '';
const GIFT_ERRORS = ['invalid', 'full', 'duplicate'];
const LETTER_ERRORS = ['invalid', 'duplicate', 'failed'];
const someone = () => t('options_gift_someone');

// 'letter' | 'visit' | 'gift' | null — codeKind из state.js, без него — по префиксу
function kindOf(code) {
  try {
    if (typeof stateMod.codeKind === 'function') return stateMod.codeKind(code);
    if (code.startsWith('FROG1.')) return 'gift'; // проверит фон
    if (code.startsWith('POND1.') && typeof stateMod.decodeVisit === 'function' && stateMod.decodeVisit(code)) return 'visit';
  } catch { /* битый код — ниже как мусор */ }
  return null;
}
// понятная ошибка для кода, который не разобрался: по префиксу — старые тексты
function badCode(code) {
  if (code.startsWith('FROG1.')) return t('options_gift_err_invalid');
  if (code.startsWith('POND1.')) return t('options_visit_err_invalid');
  if (code.startsWith('POND2.')) return t('options_mail_err_invalid');
  return t('options_mail_err_unknown');
}

mailCode.oninput = () => { $('mailOpen').disabled = !mailCode.value.trim(); mailMsg.hidden = true; };

// новая вкладка подхватит гостя/письмо, если они не старше 10 минут
const openPond = () => chrome.tabs.create({ url: chrome.runtime.getURL('newtab.html') });

async function acceptGift(code) {
  const res = await chrome.runtime.sendMessage({ type: 'acceptGift', code });
  if (!res || res.error) {
    const e = GIFT_ERRORS.includes(res?.error) ? res.error : 'invalid';
    mailShow(t(`options_gift_err_${e}`), true);
    return false;
  }
  // подпись дарителя — у последнего принятого гостя
  const guests = res.state?.family?.guests ?? [];
  mailShow(t('options_gift_done', [guests[guests.length - 1]?.from || someone()]));
  return true;
}

async function acceptVisit(code) {
  let visit = null;
  try { visit = stateMod.decodeVisit(code); } catch { visit = null; }
  if (!visit) { mailShow(t('options_visit_err_invalid'), true); return false; }
  await chrome.storage.local.set({ pendingVisit: { code, at: Date.now() } });
  mailShow(t('options_visit_done', [visit.name || someone()]));
  openPond();
  return true;
}

async function openLetter(code) {
  const res = await chrome.runtime.sendMessage({ type: 'openLetter', code });
  if (!res || res.error || !res.letter) {
    const e = LETTER_ERRORS.includes(res?.error) ? res.error : 'invalid';
    mailShow(t(`options_mail_err_${e}`), true);
    return false;
  }
  const { letter } = res;
  const at = Date.now();
  const pend = { pendingLetter: { lid: letter.lid, at } };
  if (letter.visit) pend.pendingVisit = { code, at };
  await chrome.storage.local.set(pend);
  const from = typeof letter.from === 'string' ? letter.from.trim() : '';
  mailShow(from ? t('options_mail_letter_done', [from]) : t('options_mail_letter_done_anon'));
  openPond();
  return true;
}

async function openCode(text) {
  const code = findCode(text) || String(text).trim();
  if (!code) return;
  $('mailOpen').disabled = true;
  mailMsg.hidden = true;
  try {
    const kind = kindOf(code);
    const ok = kind === 'letter' ? await openLetter(code)
      : kind === 'visit' ? await acceptVisit(code)
        : kind === 'gift' ? await acceptGift(code)
          : (mailShow(badCode(code), true), false);
    if (ok) mailCode.value = '';
  } catch (e) {
    mailShow(`${badCode(code)} ${e?.message ?? ''}`.trim(), true);
  } finally {
    $('mailOpen').disabled = !mailCode.value.trim();
  }
}

$('mailOpen').onclick = () => openCode(mailCode.value);
mailCode.onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey && mailCode.value.trim()) { e.preventDefault(); openCode(mailCode.value); }
};
$('giftFileBtn').onclick = () => { mailMsg.hidden = true; $('giftFile').click(); };
$('giftFile').onchange = async () => {
  const file = $('giftFile').files[0];
  $('giftFile').value = '';
  if (!file) return;
  // код короткий; большой файл — точно не письмо и не подарок
  if (file.size > 8192) { mailShow(t('options_mail_err_unknown'), true); return; }
  const text = await file.text();
  mailCode.value = findCode(text) || text.trim();
  await openCode(text);
};

// написать письмо: форма та же, что в попапе; состояние держим свежим
let curState = null;
{
  const { state } = await chrome.storage.local.get('state');
  curState = state ?? null;
}
let letterForm = null;
try {
  const { mountLetterForm } = await import('./letter-form.js');
  letterForm = mountLetterForm($('letterForm'), {
    t, lang,
    getState: () => curState,
    send: (m) => chrome.runtime.sendMessage(m),
  });
} catch {
  const p = document.createElement('p');
  p.className = 'msg err';
  p.textContent = t('popup_letter_failed');
  $('letterForm').replaceChildren(p);
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes.state?.newValue) return;
  curState = changes.state.newValue;
  letterForm?.refresh(curState);
});
if (location.hash === '#mail') $('mail').scrollIntoView({ block: 'start' });

// --- открытка пруда (postcard.js)
const postcardMsg = $('postcardMsg');
$('postcardMake').onclick = async () => {
  const btn = $('postcardMake');
  btn.disabled = true;
  postcardMsg.classList.remove('err');
  postcardMsg.textContent = t('options_postcard_wait');
  postcardMsg.hidden = false;
  try {
    const { state } = await chrome.storage.local.get('state');
    if (!state) throw new Error('no state');
    const [{ makePostcard }, { seasonFor }] = await Promise.all([import('./postcard.js'), import('./frog.js')]);
    const ui = chrome.i18n.getUILanguage?.() || '';
    const blob = await makePostcard(state, {
      lang: ui.startsWith('ru') ? 'ru' : 'en',
      theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
      season: seasonFor(Date.now(), state),
      t,
    });
    if (!(blob instanceof Blob)) throw new Error('no blob');
    const d = new Date();
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `froggotchi-postcard-${day}.png`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    postcardMsg.textContent = t('options_postcard_done');
  } catch {
    postcardMsg.textContent = t('options_postcard_failed');
    postcardMsg.classList.add('err');
  } finally {
    btn.disabled = false;
  }
};
