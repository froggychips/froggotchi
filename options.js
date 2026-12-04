// Настройки: лягушка на новой вкладке (по умолчанию — да), звуки (по умолчанию — нет),
// резервная копия состояния в файл и обратно.
import { croak } from './sound.js';

const t = (key) => chrome.i18n.getMessage(key) || key;
const $ = (id) => document.getElementById(id);
document.title = t('options_title');
document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });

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
