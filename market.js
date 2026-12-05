// ФроггиМаркет (v0.8): окрасы лягушки за золотых мух из «Мухобойки». Только косметика —
// никаких бонусов к шкалам, скидок «только сегодня» и лимитов.
//
// openMarket(container, { state, drawFrog, t, reducedMotion, send }) → Promise<void>
//   Разрешается при закрытии (×, клик мимо карточки, Esc).
//   send(msg) → Promise<state> — 'buySkin' / 'wearSkin' в фон; ответ — новое состояние.
//   Стили — market.css (подключает страница).

import { SHOP_SKINS } from './frog.js';

const ITEMS = [{ key: 'green', price: 0 }, ...SHOP_SKINS];

export function openMarket(container, opts = {}) {
  const { drawFrog, send } = opts;
  let state = opts.state || {};
  const t = (key, subs) => {
    try { const v = opts.t?.(key, subs); if (v && v !== key) return v; } catch { /* без перевода */ }
    return key;
  };
  const root = container || document.body;
  const doc = root.ownerDocument || document;
  const win = doc.defaultView || window;
  const dpr = Math.min(2, win.devicePixelRatio || 1);
  const prevFocus = doc.activeElement;

  const el = (tag, cls, text) => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const frog = (palette, css, face = {}) => {
    const c = el('canvas');
    c.width = c.height = Math.round(css * dpr);
    c.style.width = c.style.height = `${css}px`;
    try { drawFrog?.(c.getContext('2d'), c.width, { palette, stage: 'adult', lid: 0.3, brow: 0, mouth: 0.6, ...face }); } catch { /* без картинки */ }
    return c;
  };
  const flyIcon = () => {
    const s = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 20 20');
    s.setAttribute('aria-hidden', 'true');
    s.classList.add('fm-fly');
    s.innerHTML = '<ellipse cx="6.2" cy="7" rx="4.2" ry="2.6" transform="rotate(-25 6.2 7)" fill="currentColor" opacity=".35"/>'
      + '<ellipse cx="13.8" cy="7" rx="4.2" ry="2.6" transform="rotate(25 13.8 7)" fill="currentColor" opacity=".35"/>'
      + '<ellipse cx="10" cy="11.5" rx="3.6" ry="4.6" fill="currentColor"/>';
    return s;
  };

  const wallet = () => Math.max(0, Math.floor(Number(state.goldFlies) || 0));
  const owns = (k) => k === 'green' || (Array.isArray(state.skins) && state.skins.includes(k));
  const worn = () => (ITEMS.some((x) => x.key === state.palette) ? state.palette : 'green');
  let selected = worn();
  let busy = false;
  let justBought = null;

  // ---------- DOM ----------
  const overlay = el('div', 'fm-overlay');
  if (opts.reducedMotion) overlay.classList.add('fm-rm');
  const card = el('div', 'fm-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-labelledby', 'fm-title');
  card.tabIndex = -1;
  const head = el('div', 'fm-head');
  const title = el('h2', null, t('market_title'));
  title.id = 'fm-title';
  const purse = el('div', 'fm-wallet');
  const close = el('button', 'fm-close', '×');
  close.type = 'button';
  close.setAttribute('aria-label', t('market_close'));
  head.append(title, purse, close);

  const body = el('div', 'fm-body');
  const detail = el('div', 'fm-detail');
  const grid = el('div', 'fm-grid');
  grid.setAttribute('role', 'listbox');
  grid.setAttribute('aria-label', t('market_title'));
  body.append(detail, grid);
  const hint = el('p', 'fm-hint', t('market_hint'));
  card.append(head, body, hint);
  overlay.append(card);
  root.append(overlay);

  function render() {
    purse.replaceChildren(flyIcon(), el('b', null, String(wallet())));
    purse.title = t('market_wallet', [String(wallet())]);

    // сетка
    const now = worn();
    grid.replaceChildren(...ITEMS.map((it) => {
      const b = el('button', 'fm-item');
      b.type = 'button';
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', String(it.key === selected));
      b.dataset.key = it.key;
      b.classList.toggle('sel', it.key === selected);
      b.classList.toggle('worn', it.key === now);
      b.classList.toggle('locked', !owns(it.key));
      b.classList.toggle('pop', it.key === justBought);
      const label = owns(it.key) ? (it.key === now ? t('market_worn_short') : t('market_owned_short')) : null;
      const price = el('span', 'fm-price');
      if (label) price.textContent = label;
      else price.append(flyIcon(), doc.createTextNode(String(it.price)));
      b.append(frog(it.key, 54), el('span', 'fm-name', t(`skin_${it.key}`)), price);
      b.title = t(`skin_${it.key}`);
      b.addEventListener('click', () => { selected = it.key; justBought = null; render(); });
      return b;
    }));

    // карточка выбранного
    const it = ITEMS.find((x) => x.key === selected) || ITEMS[0];
    const big = frog(it.key, 132, { mouth: 0.8, joy: it.key === justBought ? 1 : 0 });
    big.classList.add('fm-big');
    const name = el('h3', null, t(`skin_${it.key}`));
    const fact = el('p', 'fm-fact', t(`skin_${it.key}_fact`));
    const act = el('button', 'fm-act');
    act.type = 'button';
    const need = it.price - wallet();
    if (it.key === now) {
      act.textContent = t('market_worn');
      act.disabled = true;
    } else if (owns(it.key)) {
      act.textContent = t('market_wear');
      act.classList.add('primary');
      act.addEventListener('click', () => run({ type: 'wearSkin', key: it.key }));
    } else if (need > 0) {
      act.textContent = t('market_need', [String(need)]);
      act.disabled = true;
    } else {
      act.append(doc.createTextNode(t('market_buy') + ' · '), flyIcon(), doc.createTextNode(String(it.price)));
      act.classList.add('primary');
      act.addEventListener('click', () => run({ type: 'buySkin', key: it.key }, it.key));
    }
    if (busy) act.disabled = true;
    detail.replaceChildren(big, name, fact, act);
  }

  async function run(msg, bought = null) {
    if (busy || typeof send !== 'function') return;
    busy = true;
    render();
    try {
      const s = await send(msg);
      if (s && typeof s === 'object' && !s.error) {
        const had = owns(bought);
        state = s;
        if (bought && !had && owns(bought)) justBought = bought;
      }
    } catch { /* фон не ответил — остаёмся как были */ }
    busy = false;
    render();
    detail.querySelector('.fm-act')?.focus({ preventScroll: true });
  }

  // ---------- закрытие ----------
  let resolveFn;
  const done = new Promise((r) => { resolveFn = r; });
  let closed = false;
  function finish() {
    if (closed) return;
    closed = true;
    win.removeEventListener('keydown', onKey, true);
    overlay.classList.add('closing');
    setTimeout(() => {
      overlay.remove();
      try { prevFocus?.focus?.({ preventScroll: true }); } catch { /* фокус некуда вернуть */ }
      resolveFn();
    }, opts.reducedMotion ? 0 : 180);
  }
  function onKey(e) {
    // пока маркет открыт, клавиши страницы (T, M…) не срабатывают
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); finish(); return; }
    if (e.key === 'Tab') {
      const items = [...card.querySelectorAll('button:not([disabled])')];
      if (!items.length) return;
      const i = items.indexOf(doc.activeElement);
      e.preventDefault();
      items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus();
    }
  }
  overlay.addEventListener('click', (e) => { if (e.target === overlay) finish(); });
  close.addEventListener('click', finish);
  win.addEventListener('keydown', onKey, true);

  render();
  card.focus({ preventScroll: true });
  return done;
}
