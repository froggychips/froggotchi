// Настройки: показывать ли лягушку на новой вкладке (по умолчанию — да).
const t = (key) => chrome.i18n.getMessage(key) || key;
document.title = t('options_title');
document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });

const box = document.getElementById('newtab');
const saved = document.getElementById('saved');
let hideTimer = 0;

const { settings } = await chrome.storage.sync.get('settings');
box.checked = settings?.newtab !== false;

box.onchange = async () => {
  const { settings: cur } = await chrome.storage.sync.get('settings');
  await chrome.storage.sync.set({ settings: { ...cur, newtab: box.checked } });
  saved.hidden = false;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => { saved.hidden = true; }, 1500);
};
