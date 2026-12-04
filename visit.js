// Лягушка в гостях: контент-скрипт (не модуль), внедряется из попапа через
// chrome.scripting.executeScript. Живёт ~минуту в правом нижнем углу страницы
// в закрытом Shadow DOM, прыгает вдоль нижнего края, ловит курсор языком и уходит.
// Ничего со страницы не читает и в сеть не ходит.
(async () => {
  const FLAG = '__froggotchiVisit';
  const HOST_ID = 'froggotchi-visit';
  if (window[FLAG] || document.getElementById(HOST_ID)) return; // уже в гостях
  window[FLAG] = true;

  const S = 120;             // размер лягушки, CSS px
  const STAY = 60000;        // сколько гостит
  const REACH = 120;         // курсор ближе — стреляет языком
  const t = (k) => { try { return chrome.i18n.getMessage(k) || ''; } catch { return ''; } };

  let host;
  try {
    const [frog, { state }] = await Promise.all([
      import(chrome.runtime.getURL('frog.js')),
      chrome.storage.local.get('state'),
    ]);
    const { drawFrog, faceFor, animateFace } = frog;
    // в гостях она точно не спит; недостающие шкалы — средние
    const pet = { satiety: 70, mood: 70, energy: 70, ...state, asleep: false };

    // хост на всю ширину нижней полосы; клики проходят насквозь, кроме лягушки
    host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = 'all:initial;position:fixed;left:0;right:0;bottom:0;height:' + (S + 60) +
      'px;z-index:2147483647;pointer-events:none;contain:layout style;';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>
      :host { all: initial; }
      .frog { position: absolute; left: 0; bottom: 0; width: ${S}px; height: ${S}px;
        pointer-events: auto; cursor: pointer; will-change: transform;
        filter: drop-shadow(0 4px 6px rgba(0,0,0,.25)); }
      canvas { width: 100%; height: 100%; display: block; }
      .bubble { position: absolute; bottom: ${S + 6}px; left: 0; max-width: 220px; padding: 6px 10px;
        font: 13px/1.35 system-ui, sans-serif; color: #1d2616; background: #f3f1e4;
        border: 2px solid #1d2616; border-radius: 12px; white-space: nowrap;
        opacity: 0; transition: opacity .25s; pointer-events: none; }
      .bubble.on { opacity: 1; }
    </style><div class="bubble"></div><div class="frog" role="img"><canvas></canvas></div>`;
    const el = root.querySelector('.frog');
    const bubble = root.querySelector('.bubble');
    const canvas = root.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = canvas.height = Math.round(S * dpr);
    el.setAttribute('aria-label', t('visit_label') || 'Froggotchi');
    (document.body || document.documentElement).appendChild(host);

    // --- состояние гостьи
    const vw = () => window.innerWidth || document.documentElement.clientWidth;
    const clampX = (x) => Math.max(8, Math.min(vw() - S - 24, x));
    let x = clampX(vw() - S - 24);
    let y = S + 20;            // смещение вниз (за краем экрана)
    let flip = false;          // true — смотрит влево (canvas отражён)
    let mouse = null;
    let phase = 'enter';
    let phaseAt = performance.now();
    let hop = null;            // { from, to, at }
    let nextHop = phaseAt + 5000 + Math.random() * 4000;
    let tongueAt = -1;
    let lastTongue = -1e9;
    let joyUntil = 0;
    const endAt = phaseAt + STAY;
    let bubbleTimer = 0;
    let raf = 0;

    const say = (key, ms = 2500) => {
      const text = t(key);
      if (!text) return;
      bubble.textContent = text;
      bubble.classList.add('on');
      clearTimeout(bubbleTimer);
      bubbleTimer = setTimeout(() => bubble.classList.remove('on'), ms);
    };
    const croak = (kind) => {
      import(chrome.runtime.getURL('sound.js')).then((m) => m.croak(kind)).catch(() => {});
    };

    const onMove = (e) => { mouse = { x: e.clientX, y: e.clientY }; };
    const onLeave = () => { mouse = null; };
    window.addEventListener('mousemove', onMove, { passive: true, capture: true });
    document.addEventListener('mouseleave', onLeave, { passive: true });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (phase !== 'idle') return;
      croak('pet');
      joyUntil = performance.now() + 900;
      say('visit_bye', 1600);
      setTimeout(leave, 900);
    });

    function leave() {
      if (phase === 'leave') return;
      phase = 'leave';
      phaseAt = performance.now();
      hop = null;
    }
    function cleanup() {
      cancelAnimationFrame(raf);
      clearTimeout(bubbleTimer);
      window.removeEventListener('mousemove', onMove, { capture: true });
      document.removeEventListener('mouseleave', onLeave);
      host.remove();
      window[FLAG] = false;
    }

    const ease = (p) => 1 - (1 - p) * (1 - p);

    function frame() {
      raf = requestAnimationFrame(frame);
      const now = performance.now(); // одна шкала времени с phaseAt/endAt
      let lift = 0;            // подпрыгивание, px вверх

      if (phase === 'enter') {
        // выпрыгивает снизу с небольшим перелётом
        const p = Math.min(1, (now - phaseAt) / 650);
        y = (1 - p) * (S + 20);
        lift = Math.sin(p * Math.PI) * 50;
        if (p >= 1) { phase = 'idle'; phaseAt = now; y = 0; say('visit_hello'); }
      } else if (phase === 'leave') {
        // подпрыгивает и ныряет за нижний край
        const p = Math.min(1, (now - phaseAt) / 600);
        lift = Math.sin(Math.min(1, p * 1.6) * Math.PI) * 40;
        y = p < 0.4 ? 0 : ((p - 0.4) / 0.6) * (S + 30);
        if (p >= 1) { cleanup(); return; }
      } else {
        if (now >= endAt) leave();
        // прыжок вдоль нижнего края
        if (!hop && tongueAt < 0 && now >= nextHop) {
          const dir = x > vw() / 2 ? -1 : Math.random() < 0.5 ? -1 : 1;
          const to = clampX(x + dir * (80 + Math.random() * 140));
          if (Math.abs(to - x) > 20) { hop = { from: x, to, at: now }; flip = to < x; }
          nextHop = now + 4000 + Math.random() * 5000;
        }
        if (hop) {
          const p = Math.min(1, (now - hop.at) / 520);
          x = hop.from + (hop.to - hop.from) * ease(p);
          lift = Math.sin(p * Math.PI) * 55;
          if (p >= 1) hop = null;
        }
      }

      // куда смотреть и не пора ли выстрелить языком
      const cx = x + S / 2, cy = window.innerHeight - S / 2 + y - lift;
      let look = 0;
      if (mouse && phase === 'idle') {
        const dx = mouse.x - cx, dy = mouse.y - cy;
        if (!hop && tongueAt < 0) flip = dx < 0;
        look = Math.max(-1, Math.min(1, dx / 250)) * (flip ? -1 : 1);
        if (!hop && tongueAt < 0 && now - lastTongue > 2500 && Math.hypot(dx, dy) < REACH) {
          tongueAt = now;
          lastTongue = now;
          croak('fly');
        }
      }
      let tongue = 0;
      if (tongueAt >= 0) {
        const p = (now - tongueAt) / 420;
        if (p >= 1) tongueAt = -1;
        else tongue = p < 0.4 ? ease(p / 0.4) : 1 - ease((p - 0.4) / 0.6);
      }

      el.style.transform = `translate(${x}px, ${y - lift}px)`;
      canvas.style.transform = flip ? 'scaleX(-1)' : '';
      bubble.style.transform = `translate(${Math.max(4, Math.min(vw() - 230, x))}px, ${y - lift}px)`;

      const face = animateFace(faceFor(pet, Date.now()), pet, now);
      face.look = look;
      if (mouse && phase === 'idle') face.lid = Math.min(face.lid ?? 0.4, 0.35); // любопытная
      if (tongue > 0) face.tongue = tongue;
      if (now < joyUntil) { face.joy = 1; face.mouth = 0.8; }
      drawFrog(ctx, canvas.width, face);
    }
    raf = requestAnimationFrame(frame);
  } catch (err) {
    // не вышло (нет доступа к ресурсам и т.п.) — тихо убираемся
    host?.remove();
    window[FLAG] = false;
    console.debug('[froggotchi] visit failed', err);
  }
})();
