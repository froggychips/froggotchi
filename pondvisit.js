// В гости к пруду друга: лягушка друга (с парой и детьми) приплывает справа на своей кувшинке,
// сидит ~минуту, машет и переглядывается с нашей, потом уплывает. Код приглашения разбирает
// state.js (decodeVisit), сюда приходит уже проверенный объект:
//   { name, palette, stage, hat, glasses, partner: { name, palette } | null, kids: [{ palette, stage }], days, eaten }
// Модуль сам создаёт свой слой (canvas + плашка) внутри container и сам его убирает.
// export function playPondVisit(container, visit, { drawFrog, lang, reducedMotion }) → Promise<void>

const STAY = 60000;      // весь визит, мс (с приплытием и уходом)
const SWIM_IN = 4500;
const SWIM_OUT = 4200;
const BYE = 1600;        // помахать на прощание перед отплытием
const WAVE_EVERY = 7000; // «привет» раз в несколько секунд
const WAVE_LEN = 1500;
const INK = '#1d2616';
const SKIN = { green: '#7f9d5a', rose: '#b08c74', sky: '#6fa08c', sand: '#aaa565',
  crab: '#8d8662', tomato: '#dc7a4c', glass: '#b9d78e', dart: '#4c88c9', albino: '#f1d9cb', night: '#5d518f', gold: '#e4bc4c' };
const SKIN_DARK = { green: '#557038', rose: '#69693c', sky: '#40695a', sand: '#77723a',
  crab: '#5a5236', tomato: '#a8452c', glass: '#80ad5d', dart: '#2b5895', albino: '#d6aa98', night: '#2e2757', gold: '#b08023' };

const TEXT = {
  en: {
    visit_plate: 'Visiting: $1',
    visit_together: 'together $1 d. · ate $2 tabs',
    visit_with_partner: 'with $1',
    visit_with_kids: 'little ones: $1',
    visit_close: 'Swim home',
    visit_friend: "A friend's frog",
  },
  ru: {
    visit_plate: 'В гостях: $1',
    visit_together: 'вместе $1 дн. · съедено вкладок: $2',
    visit_with_partner: 'с парой: $1',
    visit_with_kids: 'малышей: $1',
    visit_close: 'Уплыть домой',
    visit_friend: 'Лягушка друга',
  },
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeOut = (x) => 1 - (1 - x) ** 3;
const easeIn = (x) => x ** 3;
const smooth = (x) => x * x * (3 - 2 * x);
const str = (v, max = 40) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const nat = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

export function playPondVisit(container, visit, opts = {}) {
  const { drawFrog } = opts;
  if (!container || !visit || typeof visit !== 'object' || typeof drawFrog !== 'function') return Promise.resolve();
  const lang = String(opts.lang ?? '').startsWith('ru') ? 'ru' : 'en';
  const reduced = () => (typeof opts.reducedMotion === 'function' ? !!opts.reducedMotion() : !!opts.reducedMotion);

  const tr = (key, subs = []) => {
    let msg = '';
    try { msg = globalThis.chrome?.i18n?.getMessage?.(key, subs.map(String)) || ''; } catch { msg = ''; }
    if (msg) return msg;
    return (TEXT[lang][key] ?? key).replace(/\$(\d)/g, (_, i) => String(subs[i - 1] ?? ''));
  };

  // ---- кто приплыл
  const stage = ['tadpole', 'froglet', 'adult'].includes(visit.stage) ? visit.stage : 'adult';
  const hat = ['hat', 'crown'].includes(visit.hat) ? visit.hat : null;
  const host = { role: 'host', palette: visit.skin || visit.palette, stage, hat, glasses: !!visit.glasses, cv: document.createElement('canvas'), seed: 0.3 };
  const members = [host];
  const partner = visit.partner && typeof visit.partner === 'object'
    ? { role: 'partner', palette: visit.partner.palette, stage: 'adult', cv: document.createElement('canvas'), seed: 1.7 } : null;
  if (partner) members.push(partner);
  const kids = (Array.isArray(visit.kids) ? visit.kids : []).slice(0, 5).map((k, i) => ({
    role: 'kid', palette: k?.palette, stage: k?.stage === 'tadpole' ? 'tadpole' : 'froglet', cv: document.createElement('canvas'), seed: 2.9 + i * 1.37, i,
  }));
  members.push(...kids);
  const froglets = kids.filter((k) => k.stage === 'froglet');
  const tadpoles = kids.filter((k) => k.stage === 'tadpole');
  froglets.forEach((k, i) => { k.slot = i; });
  tadpoles.forEach((k, i) => { k.slot = i; });

  const name = str(visit.name, 24) || tr('visit_friend');
  const partnerName = partner ? str(visit.partner.name, 24) : '';

  // ---- слой: canvas + плашка
  const fixed = container === document.body || container === document.documentElement;
  const layer = document.createElement('div');
  layer.className = 'pond-visit';
  layer.setAttribute('aria-live', 'polite');
  Object.assign(layer.style, {
    position: fixed ? 'fixed' : 'absolute', inset: '0', zIndex: '6', pointerEvents: 'none', overflow: 'hidden',
  });
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%' });
  const ctx = canvas.getContext('2d');

  const dark = matchMedia('(prefers-color-scheme: dark)');
  const plate = document.createElement('div');
  plate.setAttribute('role', 'status');
  const title = document.createElement('b');
  title.textContent = tr('visit_plate', [name]);
  const sub = document.createElement('span');
  const bits = [tr('visit_together', [nat(visit.days), nat(visit.eaten)])];
  const fam = [];
  if (partner) fam.push(tr('visit_with_partner', [partnerName || '♥']));
  if (kids.length) fam.push(tr('visit_with_kids', [kids.length]));
  sub.textContent = bits.join('');
  const famLine = document.createElement('span');
  famLine.textContent = fam.join(' · ');
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = '×';
  close.title = tr('visit_close');
  close.setAttribute('aria-label', close.title);
  plate.append(title, sub);
  if (fam.length) plate.append(famLine);
  plate.append(close);

  function stylePlate() {
    const d = dark.matches;
    Object.assign(plate.style, {
      position: 'absolute', left: '0', top: '0', pointerEvents: 'auto', boxSizing: 'border-box',
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1px', maxWidth: '260px',
      padding: '7px 30px 7px 14px', borderRadius: '14px', textAlign: 'center',
      font: '13px/1.3 system-ui, sans-serif', color: d ? '#e8ead9' : INK,
      background: d ? 'rgba(40,48,33,.92)' : 'rgba(251,250,242,.94)',
      border: `1.5px solid ${d ? '#8fae68' : '#6e8b4c'}`,
      boxShadow: '0 6px 18px rgba(0,0,0,.18)', whiteSpace: 'nowrap', willChange: 'transform',
    });
    title.style.cssText = 'font-size:14px;max-width:210px;overflow:hidden;text-overflow:ellipsis;';
    const muted = d ? '#a2a88e' : '#6b7259';
    sub.style.cssText = `font-size:11.5px;color:${muted};`;
    famLine.style.cssText = `font-size:11.5px;color:${muted};max-width:210px;overflow:hidden;text-overflow:ellipsis;`;
    Object.assign(close.style, {
      position: 'absolute', top: '4px', right: '5px', width: '22px', height: '22px', padding: '0',
      border: 'none', borderRadius: '50%', background: 'transparent', color: muted,
      font: '18px/22px system-ui, sans-serif', cursor: 'pointer',
    });
  }
  stylePlate();
  close.onmouseenter = () => { close.style.color = dark.matches ? '#e8ead9' : INK; };
  close.onmouseleave = stylePlate;

  layer.append(canvas, plate);
  container.append(layer);

  // ---- размеры: как сцена newtab (S — размер нашей лягушки)
  let W = 0, H = 0, dpr = 1, S = 0, VS = 0, pad = null;
  function layout() {
    dpr = window.devicePixelRatio || 1;
    W = layer.clientWidth || innerWidth;
    H = layer.clientHeight || innerHeight;
    S = Math.round(Math.min(W, H) * 0.45);
    VS = Math.round(S * 0.56); // гостья чуть дальше от нас — поменьше
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const rx = VS * (partner ? 1.05 : 0.88);
    const ry = rx * 0.27;
    const mainRight = W / 2 + S * 0.78; // наша лягушка (с парой — чуть левее, пара справа)
    const x = clamp(Math.max(mainRight + rx * 0.95, W * 0.82), 0, W - rx * 0.6);
    pad = { x, y: H * 0.6 - S * 0.1, rx, ry };
    for (const m of members) {
      m.size = m.role === 'host' ? (stage === 'tadpole' ? VS * 0.5 : VS)
        : m.role === 'partner' ? VS * 0.92
          : m.stage === 'tadpole' ? VS * 0.3 : VS * 0.4;
      m.cv.width = m.cv.height = Math.max(8, Math.round(m.size * dpr));
    }
  }
  layout();
  // смена размера чистит canvas — перерисовать сразу, не дожидаясь кадра (важно при ~4 fps)
  let drawnAt = -1;
  const ro = typeof ResizeObserver === 'function'
    ? new ResizeObserver(() => { layout(); if (drawnAt >= 0 && !done) draw(drawnAt); }) : null;
  ro?.observe(layer);

  // ---- время визита: копится по кадрам, поэтому в скрытой вкладке визит стоит на паузе
  let t = 0;
  let leaveAt = STAY - SWIM_OUT - BYE;
  let raf = 0;
  let last = performance.now();
  let lastDraw = -1e9;
  let done = false;
  const hearts = []; // { at, x, y }
  let nextWave = SWIM_IN + 600;
  let waveAt = -1e9;
  let waveWho = 'host';

  let finish;
  const promise = new Promise((res) => { finish = res; });

  function leave() {
    if (t < leaveAt) leaveAt = t; // ещё не доплыла — сразу разворот, иначе помашет и уплывёт
    close.disabled = true;
    plate.style.opacity = '.6';
  }
  close.onclick = (e) => { e.stopPropagation(); leave(); };

  function cleanup() {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    ro?.disconnect();
    dark.removeEventListener?.('change', stylePlate);
    layer.remove();
    finish();
  }
  dark.addEventListener?.('change', stylePlate);

  // положение кувшинки по оси x: приплыла справа → стоит → (машет) → уплывает вправо
  function padX() {
    const off = W + pad.rx * 1.9 - pad.x;
    if (reduced()) return t >= leaveAt + BYE ? pad.x + off : pad.x;
    if (t < SWIM_IN && leaveAt >= SWIM_IN) return pad.x + off * (1 - easeOut(t / SWIM_IN));
    if (leaveAt < SWIM_IN && t >= leaveAt) {
      // уплывает, не доплыв: от текущей точки
      const from = pad.x + off * (1 - easeOut(leaveAt / SWIM_IN));
      const p = clamp((t - leaveAt) / SWIM_OUT, 0, 1);
      return from + (pad.x + off - from) * easeIn(p);
    }
    const out = t - leaveAt - BYE;
    if (out > 0) return pad.x + off * easeIn(clamp(out / SWIM_OUT, 0, 1));
    return pad.x;
  }
  const endAt = () => (reduced() ? leaveAt + BYE : leaveAt < SWIM_IN ? leaveAt + SWIM_OUT : leaveAt + BYE + SWIM_OUT);
  const moving = () => !reduced() && ((t < SWIM_IN && leaveAt >= SWIM_IN) || t > leaveAt + (leaveAt < SWIM_IN ? 0 : BYE));
  const arrived = () => t >= (reduced() ? 0 : SWIM_IN) && t < leaveAt + BYE;

  // ---- рисование
  function padColors() {
    return dark.matches
      ? { pad: ['#4a6a3d', '#2f4a29'], edge: '#1a2614', vein: 'rgba(0,0,0,.25)', ring: 'rgba(170,200,215,', petal: ['#e8c3cf', '#b9879a'], shadow: 'rgba(0,0,0,.28)' }
      : { pad: ['#9cc46f', '#64924a'], edge: '#3d5a28', vein: 'rgba(40,60,20,.25)', ring: 'rgba(50,100,90,', petal: ['#fde8ee', '#eaa7bb'], shadow: 'rgba(20,50,40,.18)' };
  }

  function lilyPad(x, y, rx, ry, rot, c) {
    const notch = 0.34;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.rotate(rot);
    const g = ctx.createRadialGradient(-rx * 0.2, -rx * 0.2, rx * 0.1, 0, 0, rx);
    g.addColorStop(0, c.pad[0]);
    g.addColorStop(1, c.pad[1]);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, rx, notch / 2, Math.PI * 2 - notch / 2);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = Math.max(1, rx * 0.025);
    ctx.strokeStyle = c.edge;
    ctx.stroke();
    ctx.strokeStyle = c.vein;
    ctx.lineWidth = Math.max(0.8, rx * 0.012);
    for (let i = 1; i < 9; i++) {
      const a = notch / 2 + (i / 9) * (Math.PI * 2 - notch);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * rx * 0.92, Math.sin(a) * rx * 0.92);
      ctx.stroke();
    }
    ctx.restore();
  }

  // цветок кувшинки на краю листа — «своя» кувшинка, не перепутать с нашей
  function blossom(x, y, r, c) {
    ctx.save();
    ctx.translate(x, y);
    ctx.lineWidth = Math.max(1, r * 0.06);
    ctx.strokeStyle = 'rgba(29,38,22,.45)';
    const petal = (a, len, w) => {
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(w, -len * 0.55, 0, -len);
      ctx.quadraticCurveTo(-w, -len * 0.55, 0, 0);
      const g = ctx.createLinearGradient(0, 0, 0, -len);
      g.addColorStop(0, c.petal[1]);
      g.addColorStop(1, c.petal[0]);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    for (const a of [-1.25, 1.25, -0.8, 0.8]) petal(a, r * 0.95, r * 0.42);
    for (const a of [-0.38, 0.38, 0]) petal(a, r * 1.15, r * 0.4);
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.18, r * 0.2, r * 0.13, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#efbd3a';
    ctx.fill();
    ctx.restore();
  }

  function ripples(x, y, now, c) {
    if (reduced()) return;
    ctx.save();
    ctx.lineWidth = Math.max(1, VS * 0.006);
    for (let i = 0; i < 3; i++) {
      const p = ((now / 3600) + i / 3) % 1;
      ctx.strokeStyle = `${c.ring}${(0.22 * (1 - p)).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(x, y + pad.ry * 0.35, pad.rx * (1.02 + p * 0.45), pad.ry * (1.1 + p * 0.6), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // след на воде, пока плывёт: дужки позади
  function wake(x, y, dir, c) {
    ctx.save();
    ctx.lineWidth = Math.max(1, VS * 0.008);
    ctx.lineCap = 'round';
    for (let i = 1; i <= 4; i++) {
      const bx = x + dir * (pad.rx * 0.9 + i * pad.rx * 0.22);
      ctx.strokeStyle = `${c.ring}${(0.3 - i * 0.06).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(bx, y - pad.ry * (0.2 + i * 0.25));
      ctx.quadraticCurveTo(bx - dir * pad.rx * 0.12, y + pad.ry * 0.3, bx, y + pad.ry * (0.8 + i * 0.25));
      ctx.stroke();
    }
    ctx.restore();
  }

  // моргание каждые ~3–5 с, у каждого своё
  function blink(seed, now) {
    const period = 3200 + (seed * 997) % 1800;
    const p = ((now + seed * 1300) % period) / 160;
    return p < 1 ? 1 - Math.abs(p * 2 - 1) : 0;
  }

  function faceFor(m, now) {
    const calm = reduced();
    const f = {
      palette: m.palette, stage: m.stage, lid: 0.18, brow: 0, mouth: 0.75,
      breath: calm ? 0 : (Math.sin(now / (m.stage === 'tadpole' ? 240 : 620) + m.seed) + 1) / 2,
      look: 0, joy: 0,
    };
    if (m.role === 'host') { f.hat = m.hat; f.glasses = m.glasses; }
    // переглядываются: хозяйка — то на нас (влево), то на свою пару; пара — на неё
    const phase = Math.floor((t + m.seed * 900) / 2600) % 4;
    if (m.role === 'host') f.look = phase === 2 && partner ? 0.6 : -0.85;
    else if (m.role === 'partner') f.look = phase === 1 ? -0.9 : -0.5;
    else f.look = Math.sin(now / 1500 + m.seed * 3) * 0.8;
    // машет: радость на мордочке
    const w = waveLevel(m.role, now);
    if (w > 0) { f.joy = w; f.mouth = 1; f.lid = 0.15; }
    if (m.role === 'host' && !arrived() && !calm) { f.mouth = 0.8; }
    f.lid = Math.max(f.lid, blink(m.seed, now));
    return f;
  }

  // 0..1 — насколько сейчас машет; в прощании машут все взрослые
  function waveLevel(role, now) {
    if (role === 'kid') return 0;
    if (t >= leaveAt && t < leaveAt + BYE) return 1;
    return waveWho === 'both' || waveWho === role ? edge(now) : 0;
  }
  function edge(now) {
    const p = (now - waveAt) / WAVE_LEN;
    if (p < 0 || p > 1) return 0;
    return p < 0.15 ? p / 0.15 : p > 0.85 ? (1 - p) / 0.15 : 1;
  }

  // лапка: рука от бока (хозяйка — левой, к нам; пара — правой, чтобы не прятать её за хозяйкой),
  // качается; при «меньше движения» — просто поднята
  function paw(m, x, y, level, now) {
    if (level <= 0 || m.stage === 'tadpole') return;
    const side = m.role === 'partner' ? 1 : -1;
    const s = m.size;
    const k = m.stage === 'froglet' ? 0.8 : 1;
    const px = x + s * (0.5 + side * 0.38 * k);
    const py = y + s * (0.98 - 0.15 * k);
    const swing = reduced() ? 0 : Math.sin(now / 110 + m.seed) * 0.42;
    const a = -Math.PI / 2 + side * (0.62 + swing + (1 - level) * 1.2);
    const len = s * 0.27 * k;
    const hx = px + Math.cos(a) * len;
    const hy = py + Math.sin(a) * len;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = s * 0.085 * k;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.strokeStyle = SKIN_DARK[m.palette] ?? SKIN_DARK.green;
    ctx.lineWidth = s * 0.045 * k;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(hx, hy); ctx.stroke();
    // ладошка с тремя пальчиками
    const r = s * 0.04 * k;
    ctx.fillStyle = SKIN[m.palette] ?? SKIN.green;
    ctx.strokeStyle = INK;
    ctx.lineWidth = s * 0.012;
    for (const da of [-0.55, 0, 0.55]) {
      ctx.beginPath();
      ctx.arc(hx + Math.cos(a + da) * r * 1.5, hy + Math.sin(a + da) * r * 1.5, r * 0.62, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(hx, hy, r, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function heart(x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y + r * 0.9);
    ctx.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.6, y - r * 1.3, x, y - r * 0.4);
    ctx.bezierCurveTo(x + r * 0.6, y - r * 1.3, x + r * 1.6, y - r * 0.2, x, y + r * 0.9);
  }
  function drawHearts(now) {
    for (let i = hearts.length - 1; i >= 0; i--) {
      const h = hearts[i];
      const p = (now - h.at) / 1600;
      if (p < 0) continue;
      if (p >= 1) { hearts.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = 1 - p * p;
      heart(h.x + Math.sin(p * 6 + i) * VS * 0.03, h.y - p * VS * 0.35, VS * (0.03 + p * 0.015));
      ctx.fillStyle = '#e0607a';
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1, VS * 0.008);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function put(m, x, y, now) {
    try {
      drawFrog(m.cv.getContext('2d'), m.cv.width, faceFor(m, now));
    } catch { return; } // незнакомая палитра — без этой лягушки
    ctx.drawImage(m.cv, x, y, m.size, m.size);
    paw(m, x, y, waveLevel(m.role, now), now);
  }

  function draw(now) {
    drawnAt = now;
    const c = padColors();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const x = padX();
    const calm = reduced();
    const bob = calm ? 0 : Math.sin(now / 900) * pad.ry * 0.08;
    const tilt = calm ? 0 : Math.sin(now / 1400) * 0.03;
    const y = pad.y + bob;
    const surf = (mx) => y - pad.ry * 0.1 + (mx - x) * tilt * 0.3; // поверхность листа под лягушкой

    ripples(x, y, now, c);
    if (moving()) wake(x, y, t < SWIM_IN && leaveAt >= SWIM_IN ? 1 : -1, c);

    // головастики плавают вокруг листа (позади — те, что «сверху»)
    const tadPos = tadpoles.map((k) => {
      const a = (calm ? 0 : now / 2600) + k.slot * (Math.PI * 2 / Math.max(3, tadpoles.length)) + 0.6;
      return { k, px: x + Math.cos(a) * pad.rx * 1.15 - k.size / 2, py: y + Math.sin(a) * pad.ry * 1.5 - k.size * 0.75, back: Math.sin(a) < 0 };
    });
    for (const p of tadPos) if (p.back) put(p.k, p.px, p.py, now);

    // тень и лист
    ctx.fillStyle = c.shadow;
    ctx.beginPath();
    ctx.ellipse(x, y + pad.ry * 0.25, pad.rx * 1.02, pad.ry * 1.05, 0, 0, Math.PI * 2);
    ctx.fill();
    lilyPad(x, y, pad.rx, pad.ry, -Math.PI / 2 - 0.9 + tilt, c);
    blossom(x - pad.rx * 0.8, y - pad.ry * 0.15, VS * 0.14, c);

    // пара — правее и чуть дальше, хозяйка — ближе к нам (левее)
    const hx = partner ? x - pad.rx * 0.36 : x;
    if (partner) {
      const px = x + pad.rx * 0.33;
      put(partner, px - partner.size / 2, surf(px) - partner.size * 0.98 - pad.ry * 0.12, now);
    }
    if (stage === 'tadpole') put(host, hx - host.size / 2, y - host.size * 0.6, now);
    else put(host, hx - host.size / 2, surf(hx) - host.size * 0.98 + pad.ry * 0.15, now);

    // лягушата — на переднем краю листа
    froglets.forEach((k) => {
      const n = froglets.length;
      const kx = x + (n === 1 ? 0.15 : -0.55 + (1.1 * k.slot) / (n - 1)) * pad.rx * 0.9;
      const hop = calm ? 0 : Math.max(0, Math.sin(now / 380 + k.seed * 2)) ** 8 * k.size * 0.12;
      put(k, kx - k.size / 2, surf(kx) - k.size * 0.98 + pad.ry * 0.75 - hop, now);
    });
    for (const p of tadPos) if (!p.back) put(p.k, p.px, p.py, now);

    drawHearts(now);

    // плашка над гостьей
    const top = Math.max(8, y - VS * 1.3 - 46);
    const pw = plate.offsetWidth || 200;
    const left = clamp(hx - pw / 2 + (partner ? pad.rx * 0.18 : 0), 8, W - pw - 8);
    plate.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    plate.style.visibility = x > W + pad.rx * 0.2 ? 'hidden' : 'visible';
  }

  function frame(now) {
    if (done) return;
    raf = requestAnimationFrame(frame);
    const calm = reduced();
    // «меньше движения»: ~4 кадра в секунду, хватает на моргание
    if (calm && now - lastDraw < 240) return;
    const dt = Math.min(100, now - last);
    last = now;
    t += calm ? Math.min(400, now - lastDraw) : dt;
    lastDraw = now;
    if (t >= endAt()) { cleanup(); return; }

    // время помахать: по очереди хозяйка, пара, вместе
    if (arrived() && t >= nextWave && t < leaveAt - WAVE_LEN) {
      waveAt = now;
      const turn = Math.floor(nextWave / WAVE_EVERY) % 3;
      waveWho = !partner ? 'host' : turn === 0 ? 'host' : turn === 1 ? 'partner' : 'both';
      nextWave = t + WAVE_EVERY;
      if (!calm) {
        const hx = padX() - (partner ? pad.rx * 0.36 : 0);
        for (let i = 0; i < 2 + (waveWho === 'both'); i++) {
          hearts.push({ at: now + i * 220, x: hx - VS * 0.25 + i * VS * 0.18, y: pad.y - VS * 0.95 });
        }
      }
    }
    draw(now);
  }

  // плашка появляется вместе с кувшинкой
  plate.style.visibility = 'hidden';
  raf = requestAnimationFrame((now) => { last = now; lastDraw = now - 1000; frame(now); });

  return promise;
}
