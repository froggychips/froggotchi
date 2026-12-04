// Настройки: лягушка на новой вкладке (по умолчанию — да), звуки (по умолчанию — нет),
// резервная копия состояния в файл и обратно, приём лягушонка в подарок.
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

async function save(patch) {
  const { settings: cur } = await chrome.storage.sync.get('settings');
  await chrome.storage.sync.set({ settings: { ...cur, ...patch } });
  saved.hidden = false;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => { saved.hidden = true; }, 1500);
}

$('newtab').onchange = () => save({ newtab: $('newtab').checked });
$('sound').onchange = async () => {
  $('listen').disabled = !$('sound').checked;
  await save({ sound: $('sound').checked });
};
$('listen').onclick = () => croak('pet');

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
