// Настройки: лягушка на новой вкладке (по умолчанию — да), звуки (по умолчанию — нет),
// резервная копия состояния в файл и обратно, приём лягушонка в подарок,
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

// --- подарок от друга: код FROG1.… вставкой или файлом .froggo/.txt
const giftMsg = $('giftMsg');
const giftCode = $('giftCode');
const giftShow = (text, err = false) => {
  giftMsg.textContent = text;
  giftMsg.classList.toggle('err', err);
  giftMsg.hidden = false;
};
// код ищем в тексте: в файле или письме вокруг него может быть что угодно
const findCode = (text) => String(text).match(/FROG1\.[A-Za-z0-9_-]+/)?.[0] ?? '';
const GIFT_ERRORS = ['invalid', 'full', 'duplicate'];

giftCode.oninput = () => { $('giftAccept').disabled = !giftCode.value.trim(); giftMsg.hidden = true; };

async function acceptGift(text) {
  const code = findCode(text) || String(text).trim();
  if (!code) return;
  $('giftAccept').disabled = true;
  try {
    const res = await chrome.runtime.sendMessage({ type: 'acceptGift', code });
    if (!res || res.error) {
      const e = GIFT_ERRORS.includes(res?.error) ? res.error : 'invalid';
      giftShow(t(`options_gift_err_${e}`), true);
      return;
    }
    // подпись дарителя — у последнего принятого гостя
    const guests = res.state?.family?.guests ?? [];
    const from = guests[guests.length - 1]?.from || t('options_gift_someone');
    giftShow(t('options_gift_done', [from]));
    giftCode.value = '';
  } catch (e) {
    giftShow(`${t('options_gift_err_invalid')} ${e.message ?? ''}`.trim(), true);
  } finally {
    $('giftAccept').disabled = !giftCode.value.trim();
  }
}

$('giftAccept').onclick = () => acceptGift(giftCode.value);
$('giftFileBtn').onclick = () => { giftMsg.hidden = true; $('giftFile').click(); };
$('giftFile').onchange = async () => {
  const file = $('giftFile').files[0];
  $('giftFile').value = '';
  if (!file) return;
  // код короткий; большой файл — точно не подарок
  if (file.size > 4096) { giftShow(t('options_gift_err_invalid'), true); return; }
  const text = await file.text();
  giftCode.value = findCode(text) || text.trim();
  await acceptGift(text);
};

// --- в гости к пруду друга: код POND1.… (encodeVisit/decodeVisit — state.js)
// через пространство имён: настройки не падают, если в state.js их ещё нет
const stateMod = await import('./state.js').catch(() => ({}));
const visitMsg = $('visitMsg');
const visitShow = (text, err = false) => {
  visitMsg.textContent = text;
  visitMsg.classList.toggle('err', err);
  visitMsg.hidden = false;
};

$('inviteMake').onclick = async () => {
  visitMsg.hidden = true;
  const { state } = await chrome.storage.local.get('state');
  let code = '';
  try { code = state && typeof stateMod.encodeVisit === 'function' ? stateMod.encodeVisit(state, Date.now(), (chrome.i18n.getUILanguage?.() || '').startsWith('ru') ? 'ru' : 'en') : ''; } catch { code = ''; }
  if (!code) { $('inviteBox').hidden = true; visitShow(t('options_visit_invite_failed'), true); return; }
  $('inviteCode').value = code;
  $('inviteBox').hidden = false;
  $('inviteCode').select();
};
$('inviteCode').onfocus = () => $('inviteCode').select();
$('inviteCopy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('inviteCode').value);
  } catch {
    $('inviteCode').select();
    document.execCommand?.('copy');
  }
  visitShow(t('options_visit_copied'));
};

const visitCode = $('visitCode');
const findVisit = (text) => String(text).match(/POND1\.[A-Za-z0-9_-]+/)?.[0] ?? '';
visitCode.oninput = () => { $('visitAccept').disabled = !visitCode.value.trim(); visitMsg.hidden = true; };
$('visitAccept').onclick = async () => {
  const code = findVisit(visitCode.value) || visitCode.value.trim();
  let visit = null;
  try { visit = typeof stateMod.decodeVisit === 'function' ? stateMod.decodeVisit(code) : null; } catch { visit = null; }
  if (!visit) { visitShow(t('options_visit_err_invalid'), true); return; }
  // новая вкладка подхватит гостя, если он не старше 10 минут
  await chrome.storage.local.set({ pendingVisit: { code, at: Date.now() } });
  visitShow(t('options_visit_done', [visit.name || t('options_gift_someone')]));
  visitCode.value = '';
  $('visitAccept').disabled = true;
  chrome.tabs.create({});
};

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
