// Список дел в углу новой вкладки. Свёрнут до плашки «3 из 5», раскрывается кликом или T
// (на русской раскладке — «е», ловим по физической клавише), Esc — свернуть.
// Модуль ничего не хранит сам: состояние приходит через getState()/update(state),
// изменения уходят сообщениями send({ type: 'addTodo' | 'toggleTodo' | ... }).
import * as State from './state.js';

const DAY = 24 * 60 * 60 * 1000;
// state.js — источник правды; запасные значения на случай, если экспорт ещё не появился
const MIN_AGE = State.TODO_MIN_AGE ?? 10 * 60 * 1000;
const DAILY = State.TODO_DAILY_REWARDS ?? 5;
const TEXT_MAX = 120;
const OPEN_MAX = 100;
const HINT_MS = 4500;

const dayKey = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};
const isStale = (todo, now) => (State.todoStale ? State.todoStale(todo, now) : !todo.doneAt && now - todo.createdAt >= 7 * DAY);
const doneToday = (todo, now) => !!todo.doneAt && dayKey(todo.doneAt) === dayKey(now);
function summary(s, now) {
  if (State.todosSummary) return State.todosSummary(s, now);
  const list = s?.todos ?? [];
  const open = list.filter((x) => !x.doneAt).length;
  const done = list.filter((x) => doneToday(x, now)).length;
  return { open, doneToday: done, total: open + done };
}
const inField = (el) => !!el?.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]');

const SVG = 'http://www.w3.org/2000/svg';
function icon(paths, size = 16) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = paths;
  return svg;
}
// фокус: мишень-кувшинка; удалить: крестик; вздох: три завитка выдоха
const IC_FOCUS = '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/>';
const IC_DEL = '<path d="M7 7l10 10M17 7L7 17" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
const IC_SIGH = '<path d="M4 9c3-2 5 2 8 0s5-2 7 0M4 14c3-2 5 2 8 0s5-2 7 0M8 19c2-1.4 3.5 1.4 5.5 0" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>';
const IC_LIST = '<path d="M9 7h11M9 12h11M9 17h11" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="4.5" cy="7" r="1.4" fill="currentColor"/><circle cx="4.5" cy="12" r="1.4" fill="currentColor"/><circle cx="4.5" cy="17" r="1.4" fill="currentColor"/>';

function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids) if (k) n.append(k);
  return n;
}

let uid = 0;

/**
 * @param {HTMLElement} root
 * @param {{ getState: () => object, send: (msg) => Promise<object|void>, t: (key, subs?) => string,
 *           onDone?: (rect: DOMRect, todo: object) => void, reducedMotion?: boolean | (() => boolean) }} opts
 * @returns {{ update(state): void, destroy(): void }}
 */
export function mountTodoPanel(root, { getState, send, t, onDone, reducedMotion } = {}) {
  const id = `todo-${++uid}`;
  const reduced = () => (typeof reducedMotion === 'function' ? !!reducedMotion() : !!reducedMotion);

  let state = getState?.() ?? null;
  let open = false;
  let editing = null;     // { id, value }
  let confirming = null;  // id задачи, которую спрашиваем «удалить?»
  let busy = new Set();   // id, по которым ждём ответа — не даём жать дважды
  let hintTimer = 0;
  let rendering = false;  // перерисовка снимает фокус со строки правки — это не «ушли из поля»

  // ---- каркас ----
  const pill = el('button', { type: 'button', class: 'todo-pill', 'aria-expanded': 'false', 'aria-controls': `${id}-box`, 'aria-keyshortcuts': 'T' });
  const pillIcon = icon(IC_LIST, 14);
  const pillText = el('span', { class: 'todo-pill-text' });
  pill.append(pillIcon, pillText);

  const title = el('h2', { class: 'todo-title', id: `${id}-title`, text: t('todo_title') });
  const count = el('span', { class: 'todo-count', 'aria-hidden': 'true' });
  const close = el('button', { type: 'button', class: 'todo-close', 'aria-label': t('todo_collapse'), title: t('todo_collapse') });
  close.append(icon('<path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>', 16));
  const head = el('div', { class: 'todo-head' }, title, count, close);

  const input = el('input', {
    type: 'text', class: 'todo-input', maxlength: String(TEXT_MAX), autocomplete: 'off', spellcheck: 'false',
    placeholder: t('todo_placeholder'), 'aria-label': t('todo_add_label'),
  });
  const list = el('ul', { class: 'todo-list', 'aria-labelledby': `${id}-title` });
  const empty = el('p', { class: 'todo-empty' });
  const hint = el('p', { class: 'todo-hint', role: 'status', 'aria-live': 'polite' });
  const box = el('section', { class: 'todo-box', id: `${id}-box`, 'aria-labelledby': `${id}-title`, hidden: true }, head, input, list, empty, hint);

  const panel = el('div', { class: 'todo-panel' }, pill, box);
  root.append(panel);

  // ---- раскрытие ----
  function setOpen(v, { focus = true } = {}) {
    if (open === v) return;
    open = v;
    panel.classList.toggle('open', v);
    panel.classList.toggle('reduced', reduced());
    pill.setAttribute('aria-expanded', String(v));
    pill.hidden = v;
    box.hidden = !v;
    if (v) {
      render();
      if (focus) input.focus();
    } else {
      editing = null;
      confirming = null;
      if (focus && (panel.contains(document.activeElement) || document.activeElement === document.body)) pill.focus();
    }
  }
  pill.addEventListener('click', () => setOpen(true));
  close.addEventListener('click', () => setOpen(false));

  function onKey(e) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') {
      if (!open) return;
      if (editing) return; // Esc правки обрабатывает сама строка
      if (confirming) { e.preventDefault(); const cid = confirming; confirming = null; render({ focus: { id: cid, act: 'del' } }); return; }
      e.preventDefault();
      setOpen(false);
      return;
    }
    const isT = e.code === 'KeyT' || ['t', 'T', 'е', 'Е'].includes(e.key);
    if (!isT || e.repeat || inField(e.target)) return;
    e.preventDefault();
    setOpen(!open);
  }
  addEventListener('keydown', onKey);

  // ---- отправка ----
  async function act(msg, release) {
    try {
      const next = await send(msg);
      if (release != null) busy.delete(release);
      if (next && typeof next === 'object' && Array.isArray(next.todos)) update(next);
      return next;
    } catch {
      if (release != null) busy.delete(release);
      return null;
    }
  }

  input.addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    const text = input.value.trim().slice(0, TEXT_MAX);
    if (!text) return;
    input.value = '';
    await act({ type: 'addTodo', text });
  });

  function showHint(key) {
    clearTimeout(hintTimer);
    hint.textContent = key ? t(key) : '';
    hint.classList.toggle('on', !!key);
    if (key) hintTimer = setTimeout(() => showHint(null), HINT_MS);
  }

  // почему лягушка не наградила: задача прожила меньше 10 минут или 5 мух сегодня уже было
  function noRewardReason(todo, s, now) {
    if (!todo?.doneAt || todo.rewarded) return null;
    if (todo.doneAt - todo.createdAt < MIN_AGE) return 'todo_hint_fast';
    const given = (s?.todos ?? []).filter((x) => x.rewarded && doneToday(x, now)).length;
    if (given >= DAILY) return 'todo_hint_limit';
    return null;
  }

  async function toggle(todo, row) {
    if (busy.has(todo.id)) return;
    busy.add(todo.id);
    const wasRewarded = !!todo.rewarded;
    if (!todo.doneAt) {
      // муха вылетает из строки — до отправки, пока строка на месте
      try { onDone?.(row.getBoundingClientRect(), todo); } catch { /* полёт — украшение */ }
    }
    const next = await act({ type: 'toggleTodo', id: todo.id }, todo.id);
    render();
    const after = next?.todos?.find?.((x) => x.id === todo.id);
    if (after?.doneAt && !wasRewarded) showHint(noRewardReason(after, next, Date.now()));
    else if (!after?.doneAt) showHint(null);
  }

  function startEdit(todo) {
    if (todo.doneAt) return;
    editing = { id: todo.id, value: todo.text };
    confirming = null;
    render();
  }
  async function finishEdit(save) {
    if (!editing) return;
    const { id: tid, value } = editing;
    editing = null;
    const text = value.trim().slice(0, TEXT_MAX);
    const old = state?.todos?.find((x) => x.id === tid);
    render({ focus: { id: tid, act: 'text' } });
    if (save && old && text && text !== old.text) await act({ type: 'editTodo', id: tid, text });
  }

  // ---- отрисовка ----
  function row(todo, now) {
    const done = !!todo.doneAt;
    const textId = `${id}-t-${todo.id}`;
    const li = el('li', { class: `todo-item${done ? ' done' : ''}`, 'data-id': todo.id });

    const check = el('input', { type: 'checkbox', class: 'todo-check', 'aria-labelledby': textId, 'data-act': 'check' });
    check.checked = done;
    check.disabled = busy.has(todo.id);
    check.addEventListener('change', () => toggle(todo, li));

    if (confirming === todo.id) {
      const q = el('span', { class: 'todo-text', id: textId, text: todo.text });
      const yes = el('button', { type: 'button', class: 'todo-yes', 'data-act': 'yes', text: t('todo_yes') });
      const no = el('button', { type: 'button', class: 'todo-no', 'data-act': 'no', text: t('todo_no') });
      const ask = el('span', { class: 'todo-confirm', role: 'group', 'aria-label': t('todo_delete_confirm') },
        el('span', { class: 'todo-ask', text: t('todo_delete_confirm') }), yes, no);
      yes.addEventListener('click', async () => { confirming = null; li.classList.add('gone'); await act({ type: 'removeTodo', id: todo.id }); render(); });
      no.addEventListener('click', () => { confirming = null; render({ focus: { id: todo.id, act: 'del' } }); });
      ask.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); confirming = null; render({ focus: { id: todo.id, act: 'del' } }); }
      });
      li.classList.add('confirming');
      li.append(check, q, ask);
      return li;
    }

    if (editing?.id === todo.id) {
      const inp = el('input', { type: 'text', class: 'todo-edit', maxlength: String(TEXT_MAX), autocomplete: 'off', spellcheck: 'false', 'aria-label': t('todo_edit_label'), 'data-act': 'edit' });
      inp.value = editing.value;
      inp.addEventListener('input', () => { if (editing) editing.value = inp.value; });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); finishEdit(true); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finishEdit(false); }
      });
      inp.addEventListener('blur', () => { if (!rendering && editing?.id === todo.id) finishEdit(true); });
      li.classList.add('editing');
      li.append(check, inp);
      return li;
    }

    const text = el('span', {
      class: 'todo-text', id: textId, text: todo.text, 'data-act': 'text',
      tabindex: done ? null : '0', title: done ? null : t('todo_edit_hint'),
    });
    if (!done) {
      text.addEventListener('dblclick', () => startEdit(todo));
      text.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); startEdit(todo); } });
    }
    const body = el('span', { class: 'todo-body' }, text);
    if (!done && isStale(todo, now)) {
      const sigh = icon(IC_SIGH, 12);
      body.append(el('span', { class: 'todo-stale', title: t('todo_stale_sigh') }, sigh, el('span', { text: t('todo_stale') })));
    }
    li.append(check, body);

    if (!done) {
      const focusing = (state?.focusUntil ?? 0) > now && state?.focusTask === todo.text;
      const f = el('button', {
        type: 'button', class: `todo-btn todo-focus${focusing ? ' active' : ''}`, 'data-act': 'focus',
        'aria-label': `${t(focusing ? 'todo_focus_active' : 'todo_focus')}: ${todo.text}`,
        title: t(focusing ? 'todo_focus_active' : 'todo_focus'), 'aria-pressed': String(focusing),
      }, icon(IC_FOCUS, 15));
      f.disabled = focusing;
      f.addEventListener('click', () => act({ type: 'focusTodo', id: todo.id }));
      li.append(f);
    }
    const d = el('button', {
      type: 'button', class: 'todo-btn todo-del', 'data-act': 'del',
      'aria-label': `${t('todo_delete')}: ${todo.text}`, title: t('todo_delete'),
    }, icon(IC_DEL, 14));
    d.addEventListener('click', () => { confirming = todo.id; editing = null; render({ focus: { id: todo.id, act: 'no' } }); });
    li.append(d);
    return li;
  }

  function renderPill(sum) {
    const label = sum.total ? t('todo_pill', [String(sum.doneToday), String(sum.total)]) : t('todo_pill_empty');
    pillText.textContent = label;
    pill.setAttribute('aria-label', sum.total ? t('todo_pill_label', [String(sum.doneToday), String(sum.total)]) : t('todo_pill_empty'));
    pill.title = `${t('todo_title')} (T)`;
    pill.classList.toggle('all-done', sum.total > 0 && sum.open === 0);
    count.textContent = sum.total ? label : '';
  }

  function render({ focus } = {}) {
    const now = Date.now();
    const todos = state?.todos ?? [];
    const sum = summary(state, now);
    renderPill(sum);
    panel.classList.toggle('reduced', reduced());
    if (!open) return;

    // запомнить, где был фокус, чтобы перерисовка его не сбила
    const a = document.activeElement;
    const keep = focus ?? (list.contains(a) ? { id: a.closest('[data-id]')?.dataset.id, act: a.dataset.act } : null);

    const openList = todos.filter((x) => !x.doneAt).sort((x, y) => y.createdAt - x.createdAt);
    const doneList = todos.filter((x) => doneToday(x, now)).sort((x, y) => x.doneAt - y.doneAt);
    rendering = true;
    try { list.replaceChildren(...openList.map((x) => row(x, now)), ...doneList.map((x) => row(x, now))); } finally { rendering = false; }
    list.hidden = !openList.length && !doneList.length;

    empty.hidden = !!openList.length;
    empty.textContent = doneList.length ? t('todo_all_done') : t('todo_empty');

    const full = openList.length >= OPEN_MAX;
    input.disabled = full;
    input.placeholder = t(full ? 'todo_full' : 'todo_placeholder');

    if (keep?.id) {
      const li = [...list.children].find((n) => n.dataset.id === String(keep.id));
      const target = li?.querySelector(`[data-act="${keep.act}"]`) ?? li?.querySelector('[data-act="edit"], [data-act="no"], [data-act="text"], [data-act="check"]');
      if (target) {
        target.focus();
        if (target.dataset.act === 'edit') target.setSelectionRange(target.value.length, target.value.length);
      } else if (list.contains(a) || !a || a === document.body) input.focus();
    }
  }

  function update(next) {
    if (next) state = next;
    // редактируемую задачу удалили где-то ещё — выходим из правки
    if (editing && !state?.todos?.some((x) => x.id === editing.id && !x.doneAt)) editing = null;
    if (confirming && !state?.todos?.some((x) => x.id === confirming)) confirming = null;
    render();
  }

  render();

  return {
    update,
    destroy() {
      clearTimeout(hintTimer);
      removeEventListener('keydown', onKey);
      panel.remove();
    },
  };
}
