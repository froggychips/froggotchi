// Форма «Письмо другу» — общая для попапа и настроек.
// Собирает код POND2.… через encodeLetter (state.js) прямо на месте, без фона;
// после копирования шлёт фону 'letterSent' (счётчик отправленных).
// state.js и souvenirs.js грузим лениво: без них форма не падает, а честно пишет, что не вышло.
// Записку пользователя показываем только через value/textContent.

const FALLBACK_SOUVENIRS = ['shell', 'pebble', 'feather', 'acorn', 'bottle', 'clover'];
const FALLBACK_EMOJI = {
  shell: '\u{1F41A}', pebble: '\u{1FAA8}', feather: '\u{1FAB6}', acorn: '\u{1F330}', bottle: '\u{1F37E}', clover: '\u{1F340}',
};

let mods = null;
// { state, souvenirs } — один раз на страницу
export function loadLetterMods() {
  mods ??= Promise.all([
    import('./state.js').catch(() => ({})),
    import('./souvenirs.js').catch(() => null),
  ]).then(([state, souvenirs]) => ({ state, souvenirs }));
  return mods;
}

// эмодзи сувенира: из souvenirs.js, если он есть, иначе своя таблица
export function souvenirEmoji(kind, souvenirs) {
  return souvenirs?.SOUVENIR_EMOJI?.[kind] || FALLBACK_EMOJI[kind] || '\u{1F381}';
}

// иконка сувенира: canvas с drawSouvenir или эмодзи; size — CSS-пиксели
export function souvenirIcon(kind, souvenirs, size = 22) {
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  if (typeof souvenirs?.drawSouvenir === 'function') {
    try {
      const dpr = window.devicePixelRatio || 1;
      const c = document.createElement('canvas');
      c.width = c.height = Math.round(size * dpr);
      c.style.width = c.style.height = `${size}px`;
      c.className = 'souv-ico';
      c.setAttribute('aria-hidden', 'true');
      souvenirs.drawSouvenir(c.getContext('2d'), kind, c.width / 2, c.height / 2, c.width * 0.86, { dark, t: 0 });
      return c;
    } catch { /* ниже — эмодзи */ }
  }
  const span = document.createElement('span');
  span.className = 'souv-ico emoji';
  span.setAttribute('aria-hidden', 'true');
  span.style.fontSize = `${Math.round(size * 0.8)}px`;
  span.textContent = souvenirEmoji(kind, souvenirs);
  return span;
}

// фокусов сегодня: s.log по локальной дате (как dayKey в state.js)
function focusToday(s, now = Date.now()) {
  const d = new Date(now);
  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const n = s?.log?.[key]?.focus;
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

const el = (tag, cls, attrs = {}) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};

// root — пустой контейнер. t(key, subs) — перевод. getState() — текущее состояние (или null).
// send(msg) — chrome.runtime.sendMessage. lang — 'ru' | 'en'. compact — попап (меньше подписей).
export function mountLetterForm(root, { t, getState, send, lang = 'en', compact = false }) {
  let noteMax = 80;
  let kinds = FALLBACK_SOUVENIRS;
  let souvenir = null;
  let sentFor = '';  // код, за который уже сказали фону 'letterSent'

  root.classList.add('lf');
  if (compact) root.classList.add('lf-compact');

  if (!compact) {
    const about = el('small', 'lf-about');
    about.textContent = t('letter_about');
    root.append(about);
  }

  // записка
  const noteWrap = el('div', 'lf-note');
  const note = el('textarea', '', { rows: '2', spellcheck: 'true', autocomplete: 'off', maxlength: String(noteMax) });
  note.placeholder = t('letter_note_placeholder');
  note.setAttribute('aria-label', t('letter_note'));
  const counter = el('span', 'lf-count', { 'aria-hidden': 'true' });
  noteWrap.append(note, counter);

  // сувенир: «без сувенира» + шесть
  const souvLabel = el('div', 'lf-label');
  souvLabel.textContent = t('letter_souvenir');
  const souvRow = el('div', 'lf-souv', { role: 'radiogroup' });
  souvRow.setAttribute('aria-label', t('letter_souvenir'));

  // галочки
  const checks = el('div', 'lf-checks');
  const mkCheck = (key) => {
    const label = el('label', 'lf-check');
    const box = el('input', '', { type: 'checkbox' });
    box.checked = true;
    const span = el('span');
    span.textContent = t(key);
    label.append(box, span);
    return { label, box, span };
  };
  const pond = mkCheck('letter_pond');
  pond.label.title = t('letter_pond_hint');
  const focus = mkCheck('letter_focus');
  focus.label.title = t('letter_focus_hint');
  checks.append(pond.label, focus.label);

  const fold = el('button', 'lf-fold', { type: 'button' });
  fold.textContent = t('letter_fold');

  const box = el('div', 'lf-code', { hidden: '' });
  const code = el('textarea', '', { rows: compact ? '2' : '3', readonly: '', spellcheck: 'false' });
  code.setAttribute('aria-label', t('letter_code'));
  const copy = el('button', 'lf-copy', { type: 'button' });
  copy.textContent = t('letter_copy');
  box.append(code, copy);

  const msg = el('p', 'lf-msg', { role: 'status', hidden: '' });

  root.append(noteWrap, souvLabel, souvRow, checks, fold, box, msg);

  const say = (key, err = false, subs) => {
    msg.textContent = key ? t(key, subs) : '';
    msg.classList.toggle('err', err);
    msg.hidden = !key;
  };
  const stale = () => { box.hidden = true; code.value = ''; say(null); };

  function showCount() {
    const n = [...note.value].length;
    counter.textContent = `${n}/${noteMax}`;
    counter.classList.toggle('full', n >= noteMax);
  }
  note.oninput = () => {
    // по code points, как cleanNote: лишнее (эмодзи-пары на границе) отрезаем
    const cps = [...note.value];
    if (cps.length > noteMax) note.value = cps.slice(0, noteMax).join('');
    showCount();
    stale();
  };
  // записка — одна строка: Enter не переносит
  note.onkeydown = (e) => { if (e.key === 'Enter') e.preventDefault(); };
  pond.box.onchange = stale;
  focus.box.onchange = stale;

  function pick(kind) {
    souvenir = kind;
    for (const b of souvRow.children) b.setAttribute('aria-checked', String(b.dataset.kind === (kind ?? '')));
    stale();
  }

  function drawSouvenirs(souvenirs) {
    const btn = (kind) => {
      const b = el('button', 'lf-souv-btn', { type: 'button', role: 'radio', 'aria-checked': String(kind === souvenir) });
      b.dataset.kind = kind ?? '';
      const label = kind ? t(`letter_souvenir_${kind}`) : t('letter_souvenir_none');
      b.title = label;
      b.setAttribute('aria-label', label);
      if (kind) b.append(souvenirIcon(kind, souvenirs, compact ? 20 : 24));
      else {
        const x = el('span', 'souv-none', { 'aria-hidden': 'true' });
        x.textContent = '∅';
        b.append(x);
      }
      b.onclick = () => pick(kind);
      return b;
    };
    souvRow.replaceChildren(btn(null), ...kinds.map(btn));
    souvRow.firstChild.setAttribute('aria-checked', String(!souvenir));
  }
  // стрелки — по кругу, как у обычной группы радиокнопок
  souvRow.onkeydown = (e) => {
    const list = [...souvRow.children];
    const i = list.indexOf(document.activeElement);
    if (i < 0) return;
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = list[(i + d + list.length) % list.length];
    next.focus();
    next.click();
  };

  function refresh(s) {
    const n = focusToday(s);
    focus.label.hidden = n <= 0;
    focus.span.textContent = t('letter_focus', [String(n)]);
  }

  fold.onclick = async () => {
    const { state: S } = await loadLetterMods();
    const s = getState();
    if (!s) return;
    let c = '';
    try {
      c = typeof S.encodeLetter === 'function'
        ? S.encodeLetter(s, Date.now(), lang, {
          note: note.value,
          souvenir,
          pond: pond.box.checked,
          focus: !focus.label.hidden && focus.box.checked,
        })
        : '';
    } catch { c = ''; }
    if (typeof c !== 'string' || !c) { box.hidden = true; say('letter_failed', true); return; }
    code.value = c;
    box.hidden = false;
    say('letter_ready');
    code.focus();
    code.select();
  };
  code.onfocus = () => code.select();
  copy.onclick = async () => {
    const c = code.value;
    if (!c) return;
    try {
      await navigator.clipboard.writeText(c);
    } catch {
      code.select();
      document.execCommand?.('copy');
    }
    say('letter_copied');
    if (sentFor !== c) {
      sentFor = c;
      try { await send({ type: 'letterSent' }); } catch { /* фон спит — счётчик не главное */ }
    }
  };

  showCount();
  drawSouvenirs(null);
  refresh(getState());
  // константы и картинки сувениров — когда модули догрузятся
  loadLetterMods().then(({ state: S, souvenirs }) => {
    if (Number.isFinite(S.NOTE_MAX) && S.NOTE_MAX > 0) noteMax = S.NOTE_MAX;
    if (Array.isArray(S.SOUVENIRS) && S.SOUVENIRS.length) kinds = S.SOUVENIRS.filter((k) => typeof k === 'string');
    note.maxLength = noteMax;
    showCount();
    drawSouvenirs(souvenirs);
  });

  return {
    refresh,
    // свернули меню — забыть собранный код (записку оставляем: вдруг дописывали)
    reset: stale,
    focus: () => note.focus(),
  };
}
