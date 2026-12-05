// Планировщик безделья: лягушка на новой вкладке сама чем-то занята, пока её не трогают.
// Чистый модуль без DOM и chrome.*: newtab в каждом кадре зовёт update() и накладывает
// план на то, что рисует сам (лицо через applyFace, сдвиг — через cssTransform),
// а собственные мелочи модуля (мошка, снежинка, пузыри, брызги, облачка) рисует draw().
//
// Единицы: все координаты — в долях размера основной лягушки (FS, сторона её canvas)
// относительно «якоря» — середины нижнего края её canvas на своей кувшинке (без idle-сдвига).
// x вправо, y вниз. Голова взрослой — примерно от y=-0.77 (макушка) до 0, глаза на y≈-0.57.
//
// const idle = createIdle({ lang });
// idle.userActivity(now)  — мышь/клавиатура/клик/колесо (пауза ~3 с + сдвиг расписания)
// idle.setBusy(bool)       — открыта панель дел / подарок / игра / гости
// plan = idle.update(dt, now, world)
// idle.draw(ctx, { x, y, size }, { dark })  — свои частицы, в css px (ctx уже в css px)
// idle.current() → { name, phase } | null;  idle.play(name) — запустить вручную (отладка)

const IDLE_AFTER = 3000;          // столько мс после активности пользователя — ничего не начинаем
const STARE_AFTER = 20000;        // мышь не двигалась столько — можно «смотреть в упор»
const FADE_MS = 400;              // мягкое прерывание
const TONGUE_MS = 400;            // как в newtab
const TONGUE_TIP = { x: 0.37, y: -0.86 }; // куда долетает язык frog.js (90,10 в сетке 100)
const MOUTH = { adult: { x: -0.19, y: -0.27 }, froglet: { x: -0.15, y: -0.2 } };
const HEAD_TOP = { adult: -0.8, froglet: -0.66, tadpole: -0.5 };
const WATER = 0.32;
const BIG_BOOST = 3;              // множитель веса «больших» после отката
const URGENT_GAP = 8000;          // голодный взгляд на муху — не чаще, чем через столько после действия               // линия воды перед кувшинкой (доли FS от якоря)

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clamp01 = (x) => clamp(x, 0, 1);
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;
const ramp = (t, a, b) => clamp01((t - a) / (b - a));
// 0→1 за [a,b], держит, 1→0 за [c,d]
const bell = (t, a, b, c, d) => Math.min(smooth(ramp(t, a, b)), 1 - smooth(ramp(t, c, d)));
const env = (t, dur, i = 450, o = 550) => bell(t, 0, i, dur - o, dur);

// Поля лица, которые плавно смешиваются с тем, что уже насчитал newtab (вес — _w);
// остальные числовые (paw, sac, bubble, tongue, mouthOpen, joy, shiftX) задаются как есть.
const BLEND = new Set(['lid', 'brow', 'mouth', 'look', 'lookY']);
const FACE_BASE = { lid: 0.45, brow: 0.5, mouth: 0.35, look: 0, lookY: 0 };
const ABS = ['paw', 'sac', 'bubble', 'tongue', 'mouthOpen', 'joy', 'shiftX'];

// Накладывает частичное лицо плана на лицо newtab (мутирует и возвращает face).
export function applyFace(face, part) {
  if (!part) return face;
  const w = clamp01(part._w ?? 1);
  for (const k in part) {
    if (k === '_w') continue;
    const v = part[k];
    if (BLEND.has(k)) face[k] = lerp(face[k] ?? FACE_BASE[k], v, w);
    else if (k === 'tongue') face.tongue = Math.max(face.tongue ?? 0, v);
    else face[k] = v;
  }
  return face;
}

// CSS-трансформация для canvas лягушки (transform-origin: 50% 100%).
// unit — FS в css px; extraY — прежний сдвиг (покачивание кувшинки).
export function cssTransform(part, unit, extraY = 0) {
  const o = part?.offset ?? { x: 0, y: 0 };
  const tilt = part?.tilt ?? 0, scale = part?.scale ?? 1;
  return `translate(${(o.x * unit).toFixed(1)}px, ${(o.y * unit + extraY).toFixed(1)}px) rotate(${tilt.toFixed(4)}rad) scale(${scale.toFixed(4)})`;
}

// CSS clip-path для частичного погружения (part.clip — видимая доля сверху).
export function cssClip(part) {
  const c = part?.clip ?? 1;
  return c >= 0.999 ? '' : `inset(0 0 ${((1 - clamp01(c)) * 100).toFixed(1)}% 0)`;
}

const LABELS = { ru: { ask: 'ква?' }, en: { ask: 'ribbit?' } };

// ---------------------------------------------------------------- действия
// kind: small — мелочи; big — раз в пару минут (общий откат); stare — свой откат; focus — только в фокусе.
// quiet — разрешено при «меньше движения»; tadpole — разрешено головастику; firm — не прерывается
// мышью (иначе прыжок/нырок оборвётся на полпути), только сном.

export const ACTIONS = {
  // почесаться лапкой за бугорком глаза, довольно прищурившись
  scratch: {
    kind: 'small', quiet: true, weight: () => 3,
    start: (a, c, R) => { a.dur = 3000 + R() * 600; },
    frame(a, t, c, o, x) {
      const d = a.dur;
      const up = smooth(ramp(t, 0, 550)) * (1 - smooth(ramp(t, d - 700, d - 150)));
      const rub = t > 550 && t < d - 700 ? 0.1 * (0.5 + 0.5 * Math.sin((t - 550) / 1000 * Math.PI * 2 * 6.5)) : 0;
      const e = env(t, d);
      o.main.face = { _w: e, lid: 0.78, brow: 0, mouth: 0.65, look: -0.35, lookY: -0.25, paw: up * (1 - rub) };
      o.main.tilt = -0.05 * e;
      if (!c.reduced) x.once('ripple', t > d - 650, () => x.ripple(-0.3, 0.12, 0.18));
    },
  },

  // медленно глянула влево, потом вправо
  lookAround: {
    kind: 'small', quiet: true, tadpole: true, weight: () => 3,
    start: (a) => { a.dur = 4200; },
    frame(a, t, c, o) {
      const look = -0.9 * smooth(ramp(t, 0, 900)) + 1.8 * smooth(ramp(t, 1700, 2900)) - 0.9 * smooth(ramp(t, 3500, 4200));
      o.main.face = { _w: 1, look, lookY: -0.12 * env(t, a.dur) };
      if (!c.reduced && c.grown) o.main.face.shiftX = look * 1.4;
    },
  },

  // ловит пролетающую мошку; иногда мимо — и делает вид, что так и задумано
  catchGnat: {
    kind: 'small', ok: (c) => c.grown && c.season !== 'winter' && !c.reduced,
    weight: (c) => (c.satiety < 35 ? 6 : c.satiety < 60 ? 3 : 2),
    start(a, c, R) {
      a.miss = R() < 0.3;
      a.dur = a.miss ? 4600 : 3800;
      const side = R() < 0.5 ? -1 : 1;
      a.p0 = { x: side * 1.7, y: -1.25 - R() * 0.3 };
      a.p1 = { x: side * 0.7, y: -1.7 };
      a.obj = { kind: 'gnat', x: a.p0.x, y: a.p0.y, right: side < 0, show: true };
    },
    frame(a, t, c, o, x) {
      const HIT = 2200;
      const g = a.obj;
      if (t <= HIT || a.miss) {
        // квадратичная кривая к кончику языка + дрожание; промах — увёртывается вверх и улетает
        const q = Math.min(1, t / HIT);
        const u = 1 - q;
        g.x = u * u * a.p0.x + 2 * u * q * a.p1.x + q * q * TONGUE_TIP.x + Math.sin(t / 90) * 0.02;
        g.y = u * u * a.p0.y + 2 * u * q * a.p1.y + q * q * TONGUE_TIP.y + Math.sin(t / 70) * 0.025;
        if (a.miss && t > HIT - 120) {
          const k = (t - HIT + 120) / 1000;
          g.x = TONGUE_TIP.x + k * 1.6; g.y = TONGUE_TIP.y - k * 0.9 + Math.sin(t / 60) * 0.02;
          g.right = true;
        }
      } else g.show = false;
      const tongue = t > HIT - 200 && t < HIT + 200 ? Math.sin(((t - HIT + 200) / TONGUE_MS) * Math.PI) : 0;
      const e = env(t, a.dur, 300);
      const track = t < HIT + 150;
      const f = { _w: e, tongue };
      if (track) Object.assign(f, eyesOn(g), { lid: 0.2, brow: 0.1, mouth: 0.3 });
      else if (a.miss) Object.assign(f, { look: -0.75, lookY: -0.45, lid: 0.5, brow: -0.15, mouth: 0.55 }); // «так и задумано»
      else {
        const chew = t < HIT + 900 ? 0.5 + 0.5 * Math.sin((t - HIT) / 90) : 0;
        Object.assign(f, { look: 0, lookY: 0, lid: 0.45, brow: 0, mouth: 0.8, mouthOpen: chew * 0.35, joy: t > HIT + 900 && t < HIT + 1500 ? 1 : 0 });
      }
      o.main.face = f;
      x.once('snap', t > HIT - 200, () => { o.croak = a.miss ? null : 'fly'; });
    },
  },

  // квакнула: горловой мешок дважды надувается, по воде круги, звук — если включён
  croak: {
    kind: 'small', ok: (c) => c.grown && !c.reduced, weight: (c) => (c.night ? 1.5 : 2),
    start: (a) => { a.dur = 2600; },
    frame(a, t, c, o, x) {
      const sac = Math.max(bell(t, 250, 650, 900, 1200), bell(t, 1300, 1700, 1950, 2300));
      o.main.face = { _w: env(t, a.dur, 250, 300), sac, lid: 0.35, brow: 0, mouth: 0.15 };
      o.main.scale = 1 + sac * 0.015;
      x.once('croak', t > 250, () => { o.croak = 'pet'; });
      x.once('r1', t > 650, () => { x.ripple(0, 0.2, 0.55); x.ripple(0.05, 0.22, 0.35); });
      x.once('r2', t > 1700, () => x.ripple(0, 0.2, 0.6));
    },
  },

  // переступила лапками — кувшинка качнулась, по воде круги
  shuffle: {
    kind: 'small', ok: (c) => c.grown && !c.reduced, weight: () => 2,
    start: (a, c, R) => { a.dur = 1900; a.dir = R() < 0.5 ? -1 : 1; },
    frame(a, t, c, o, x) {
      const s1 = bell(t, 0, 250, 400, 650), s2 = bell(t, 700, 950, 1100, 1400);
      o.main.offset = { x: a.dir * 0.03 * (s1 - s2), y: -0.012 * (Math.sin(clamp01(t / 650) * Math.PI) + Math.sin(ramp(t, 700, 1400) * Math.PI)) };
      o.main.tilt = a.dir * 0.03 * (s1 - s2);
      o.padDy = 0.012 * Math.sin(t / 170) * (1 - ramp(t, 0, a.dur));
      o.main.face = { _w: env(t, a.dur, 200, 300), look: a.dir * -0.3, lookY: 0.35, lid: 0.35 };
      x.once('r1', t > 300, () => x.ripple(-0.5 * a.dir, 0.16, 0.28));
      x.once('r2', t > 1000, () => x.ripple(0.5 * a.dir, 0.16, 0.28));
    },
  },

  // нырнула: плюх, пузыри, выныривает с капелькой (иногда с водорослью вместо шляпы)
  dive: {
    kind: 'big', firm: true, ok: (c) => c.grown && !c.reduced && c.season !== 'winter',
    weight: () => 2,
    start: (a, c, R) => { a.dur = 6900; a.spot = { x: 0.08 + R() * 0.1, y: 1.42 }; a.weed = R() < 0.35; },
    frame(a, t, c, o, x) {
      const W = c.water, S = a.spot;
      const m = o.main;
      m.water = true;
      if (t < 500) { // присела
        const k = smooth(t / 500);
        m.offset = { x: 0, y: 0.025 * k }; m.scale = 1 - 0.03 * k;
        m.face = { _w: k, lid: 0.25, brow: -0.25, mouth: 0.2, lookY: 0.4 };
      } else if (t < 1150) { // прыжок в воду
        const q = (t - 500) / 650;
        m.offset = { x: S.x * q, y: S.y * q * q - 0.35 * Math.sin(q * Math.PI) };
        m.tilt = 0.25 * q;
        m.face = { _w: 1, lid: 0.9, brow: 0, mouth: 0.1 };
        x.once('splash', m.offset.y > W, () => { x.ripple(S.x, W, 0.7); x.ripple(S.x, W, 0.45); x.splash(S.x, W); });
      } else if (t < 3800) { // под водой — только пузыри
        m.offset = { x: S.x, y: S.y }; m.hidden = true;
        x.every('bub', 330, t, () => x.bubbleUp(S.x + (x.R() - 0.5) * 0.12, W));
        x.every('rip', 1100, t, () => x.ripple(S.x, W, 0.2));
      } else if (t < 4700) { // выныривает (видна голова)
        const q = smooth((t - 3800) / 900);
        m.offset = { x: S.x, y: lerp(S.y, 0.62, q) };
        m.face = { _w: 1, lid: 0.15, brow: 0.3, mouth: 0.3, look: 0, lookY: 0 };
        x.once('up', true, () => { x.ripple(S.x, W, 0.5); x.wear(a.weed); });
      } else if (t < 5500) { // отряхивается
        const q = (t - 4700) / 800;
        m.offset = { x: S.x, y: 0.62 + Math.sin(t / 300) * 0.01 };
        m.face = { _w: 1, lid: q > 0.45 && q < 0.6 ? 1 : 0.3, brow: 0.2, mouth: 0.45, shiftX: Math.sin(q * 40) * 2.2 * (1 - q) };
      } else if (t < 6250) { // обратно на кувшинку
        const q = (t - 5500) / 750;
        m.offset = { x: S.x * (1 - smooth(q)), y: 0.62 * (1 - q) - 0.4 * Math.sin(q * Math.PI) };
        m.tilt = -0.15 * Math.sin(q * Math.PI);
        m.face = { _w: 1, lid: 0.3, mouth: 0.5 };
        x.once('jump', true, () => x.ripple(S.x, W, 0.4));
      } else { // уселась
        const q = (t - 6250) / 650;
        m.offset = { x: 0, y: 0.02 * Math.sin(q * Math.PI) };
        m.face = { _w: 1 - q, mouth: 0.6, lid: 0.3 };
        o.padDy = 0.015 * Math.sin(q * Math.PI * 3) * (1 - q);
        x.once('land', true, () => { x.ripple(-0.45, 0.17, 0.35); x.ripple(0.45, 0.17, 0.35); });
      }
      m.onPad = t < 500 || t >= 6250 ? 'home' : t < 4700 || t >= 5500 ? 'air' : 'water';
    },
  },

  // прыжок на соседнюю свободную кувшинку и обратно
  hop: {
    kind: 'big', firm: true, ok: (c) => c.grown && !c.reduced && !!c.neighbor, weight: () => 2,
    start: (a, c, R) => { a.dur = 6000 + R() * 2500; a.to = { ...c.neighbor }; },
    frame(a, t, c, o, x) {
      const N = a.to, sN = N.scale ?? 0.5, d = a.dur, m = o.main;
      const jump = (q, from, to, s0, s1) => {
        const h = 0.45 * Math.max(s0, s1);
        m.offset = { x: lerp(from.x, to.x, smooth(q)), y: lerp(from.y, to.y, q) - h * Math.sin(q * Math.PI) };
        m.scale = lerp(s0, s1, q);
        m.tilt = Math.sign(to.x - from.x) * 0.18 * Math.sin(q * Math.PI);
      };
      const home = { x: 0, y: 0 };
      if (t < 400) { const k = smooth(t / 400); m.offset = { x: 0, y: 0.025 * k }; m.face = { _w: k, look: Math.sign(N.x) * 0.9, lid: 0.25 }; }
      else if (t < 1200) { jump((t - 400) / 800, home, N, 1, sN); m.face = { _w: 1, lid: 0.3, look: Math.sign(N.x) * 0.8 }; x.once('off', true, () => x.ripple(0, 0.16, 0.4)); }
      else if (t < d - 800) {
        m.offset = { x: N.x, y: N.y }; m.scale = sN;
        x.once('land', true, () => x.ripple(N.x, N.y + 0.04, 0.45 * sN + 0.1));
        const tt = t - 1200, L = d - 2000;
        const look = -0.7 * smooth(ramp(tt, L * 0.2, L * 0.35)) + 1.4 * smooth(ramp(tt, L * 0.5, L * 0.65)) - 0.7 * smooth(ramp(tt, L * 0.8, L * 0.95));
        m.face = { _w: 1, look, lid: 0.3, mouth: 0.55 };
      } else {
        jump((t - d + 800) / 800, N, home, sN, 1);
        m.face = { _w: 1, lid: 0.3, look: -Math.sign(N.x) * 0.8 };
        x.once('back', true, () => x.ripple(N.x, N.y + 0.04, 0.3 * sN + 0.1));
        x.once('home', t > d - 60, () => x.ripple(0, 0.16, 0.45));
      }
      m.onPad = t < 400 ? 'home' : t < 1200 || t >= d - 800 ? 'air' : 'neighbor';
    },
  },

  // задремала сидя: веки ползут вниз, голова клюёт носом, вздрагивает и просыпается
  doze: {
    kind: 'big', quiet: true, tadpole: true,
    weight: (c) => 1.5 * (c.night ? 4 : 1) * (c.energy < 35 ? 3 : c.energy < 60 ? 1.5 : 1),
    start: (a, c, R) => { a.dur = 8000 + R() * 4000; a.jolt = a.dur * 0.72; },
    frame(a, t, c, o) {
      const J = a.jolt, d = a.dur;
      const sleepy = smooth(ramp(t, 0, J * 0.8));
      const after = t > J;
      const settle = 1 - smooth(ramp(t, J + 300, d));
      const nod = !c.reduced && c.grown && !after ? Math.max(0, Math.sin(t / 900 * Math.PI)) ** 3 * sleepy : 0;
      if (!after) {
        o.main.face = { _w: 1, lid: lerp(0.5, 0.97, sleepy), brow: 0.15, mouth: 0.1, lookY: 0.4 * sleepy };
        o.main.face._w = smooth(ramp(t, 0, 600));
        o.main.offset = { x: 0, y: 0.018 * nod + 0.006 * sleepy };
        o.main.tilt = 0.03 * nod;
      } else {
        // вздрогнула: глаза настежь, брови вверх, лёгкий подскок, огляделась
        const k = (t - J) / 1000;
        o.main.face = { _w: settle, lid: 0.02, brow: 0.9, mouth: -0.1, lookY: -0.2, look: Math.sin(k * 7) * 0.6 * clamp01(1.4 - k) };
        if (!c.reduced && c.grown) {
          o.main.offset = { x: 0, y: -0.04 * Math.sin(clamp01(k * 3) * Math.PI) };
          o.main.face.shiftX = Math.sin(k * 45) * 1.5 * clamp01(1 - k * 2);
        }
      }
    },
  },

  // в фокусе — только дремота-покачивание (без вздрагиваний)
  sway: {
    kind: 'focus', ok: (c) => c.grown && !c.reduced, weight: () => 1,
    start: (a, c, R) => { a.dur = 7000 + R() * 3000; },
    frame(a, t, c, o) {
      const e = env(t, a.dur, 1200, 1500);
      o.main.tilt = Math.sin(t / 4000 * Math.PI * 2) * 0.035 * e;
      o.main.offset = { x: 0, y: (0.5 - 0.5 * Math.cos(t / 2000 * Math.PI * 2)) * 0.01 * e };
      o.main.face = { _w: e, lid: 0.95, lookY: 0.3 };
    },
  },

  // смотрит прямо на тебя, потом отводит глаза, будто не смотрела
  stare: {
    kind: 'stare', quiet: true, tadpole: true,
    ok: (c) => c.mouseIdle >= STARE_AFTER, weight: () => 3,
    start: (a) => { a.dur = 5200; },
    frame(a, t, c, o) {
      if (t < 3000) {
        o.main.face = { _w: smooth(ramp(t, 0, 450)), look: 0, lookY: 0, lid: 0.12, brow: 0.05, mouth: 0, stare: t > 350 };
        if (c.grown && !c.reduced) o.main.scale = 1 + 0.012 * smooth(ramp(t, 0, 600));
      } else {
        const k = smooth(ramp(t, 4300, 5200));
        o.main.face = { _w: 1 - k, look: -0.85, lookY: -0.55, lid: 0.4, brow: 0.2, mouth: 0.3 };
        if (c.grown && !c.reduced) {
          o.main.face.shiftX = -1.2 * (1 - k);
          o.main.scale = 1 + 0.012 * (1 - smooth(ramp(t, 3000, 3400)));
        }
      }
    },
  },

  // зимой ловит языком снежинку, весной — лепесток
  catchFlake: {
    kind: 'big', ok: (c) => c.grown && !c.reduced && (c.season === 'winter' || c.season === 'spring'),
    weight: () => 2.5,
    start(a, c, R) {
      a.dur = 5200;
      a.obj = { kind: c.season === 'winter' ? 'flake' : 'petal', x: 0, y: -2.3, rot: 0, show: true };
      a.x0 = TONGUE_TIP.x + (R() - 0.5) * 0.6; a.ph = R() * 6;
    },
    frame(a, t, c, o, x) {
      const HIT = 3400, g = a.obj;
      if (t < HIT) {
        const q = t / HIT;
        g.x = lerp(a.x0, TONGUE_TIP.x, smooth(q)) + Math.sin(q * 9 + a.ph) * 0.12 * (1 - q);
        g.y = lerp(-2.3, TONGUE_TIP.y, q);
        g.rot = t / 700;
      } else g.show = false;
      const tongue = t > HIT - 200 && t < HIT + 200 ? Math.sin(((t - HIT + 200) / TONGUE_MS) * Math.PI) : 0;
      const e = env(t, a.dur, 500, 600);
      const f = { _w: e, tongue };
      if (t < HIT) Object.assign(f, eyesOn(g), { lid: 0.15, brow: 0.2, mouth: 0.35 });
      else if (g.kind === 'flake') { // холодно!
        const k = (t - HIT) / 700;
        Object.assign(f, { lid: 0.7, brow: 0.7, mouth: -0.2, look: 0, lookY: 0, shiftX: k < 1 ? Math.sin(k * 60) * 1.4 * (1 - k) : 0 });
      } else Object.assign(f, { look: 0, lookY: 0, joy: t > HIT + 250 && t < HIT + 1100 ? 1 : 0, mouth: 0.85, brow: 0 });
      o.main.face = f;
    },
  },

  // голодная: выразительно, но лениво провожает взглядом муху
  hungryWatch: {
    kind: 'small', ok: (c) => c.satiety < 35 && !!c.fly && !c.reduced, tadpole: true, weight: () => 8,
    start: (a) => { a.dur = 6500; },
    frame(a, t, c, o) {
      // муха улетела — через полсекунды отпускаем взгляд
      if (!c.fly && a.gone == null) { a.gone = t; a.dur = Math.min(a.dur, t + 600); }
      if (c.fly) a.last = c.fly;
      const e = env(t, a.dur, 900, 600);
      const eyes = eyesOn(a.last ?? { x: 0, y: -1 });
      o.main.face = { _w: e * 0.85, ...eyes, lid: 0.55, brow: 0.75, mouth: -0.15, mouthOpen: 0.12 * e };
      if (c.grown) o.main.tilt = clamp((a.last?.x ?? 0) * 0.03, -0.04, 0.04) * e;
    },
  },

  // скучает: вздыхает, пускает пузырь
  sigh: {
    kind: 'small', ok: (c) => c.mood < 40 && !c.reduced, tadpole: true, weight: () => 5,
    start: (a) => { a.dur = 4400; },
    frame(a, t, c, o, x) {
      const inhale = smooth(ramp(t, 0, 1100)) * (1 - smooth(ramp(t, 1100, 1800)));
      const bub = t > 2000 && t < 3900 ? smooth(ramp(t, 2000, 3800)) : 0;
      o.main.face = { _w: env(t, a.dur, 500, 500), brow: 0.95, lid: 0.55, mouth: -0.3, lookY: 0.25, bubble: bub };
      if (c.grown) {
        o.main.scale = 1 + 0.025 * inhale - 0.01 * smooth(ramp(t, 1100, 1800)) * (1 - ramp(t, 3600, 4400));
        o.main.offset = { x: 0, y: 0.008 * smooth(ramp(t, 1100, 1800)) * (1 - ramp(t, 3600, 4400)) };
      }
      const mouth = MOUTH[c.stage];
      if (mouth) {
        x.once('puff', t > 1250, () => x.cloud('main', 'sigh', 1600, { x: mouth.x - 0.12, y: mouth.y - 0.02 }));
        x.once('pop', t > 3900, () => x.pop(mouth.x - 0.06, mouth.y));
      }
    },
  },

  // с парой: облачка-кваки друг другу
  chat: {
    kind: 'small', ok: (c) => c.grown && !!c.partner && !c.reduced, weight: () => 3,
    start: (a, c, R) => { a.dur = 5800; a.first = R() < 0.5 ? 'main' : 'partner'; },
    frame(a, t, c, o, x) {
      const e = env(t, a.dur, 500, 600);
      const other = a.first === 'main' ? 'partner' : 'main';
      o.main.face = { _w: e, look: 0.9, lookY: -0.05, mouth: 0.6, brow: 0.05, lid: 0.3 };
      o.partner = { face: { _w: e, look: -0.9, lookY: -0.05, mouth: 0.6, brow: 0.05, lid: 0.3 } };
      x.once('c1', t > 300, () => x.cloud(a.first, 'dots', 1700));
      x.once('c2', t > 2000, () => x.cloud(other, 'ask', 1700));
      x.once('c3', t > 3700, () => x.cloud(a.first, 'heart', 1700));
      const talk = (from) => (t > from && t < from + 600 ? 0.25 + 0.25 * Math.sin((t - from) / 70) : 0);
      const who = (w) => (w === 'main' ? o.main.face : o.partner.face);
      who(a.first).mouthOpen = Math.max(talk(300), talk(3700));
      who(other).mouthOpen = talk(2000);
    },
  },

  // с парой: одна кладёт голову на плечо другой
  lean: {
    kind: 'big', ok: (c) => c.grown && !!c.partner && !c.reduced, weight: () => 2.5,
    start: (a, c, R) => { a.dur = 7000 + R() * 2000; a.who = R() < 0.5 ? 'main' : 'partner'; },
    frame(a, t, c, o, x) {
      const e = env(t, a.dur, 1100, 1100);
      const happy = { _w: e, lid: 0.85, mouth: 0.75, brow: 0, lookY: 0.2 };
      const calm = { _w: e, lid: 0.55, mouth: 0.6, brow: 0 };
      // основная справа от себя видит пару (x>0), пара — слева
      const dx = c.partner.x;
      if (a.who === 'main') {
        o.main.tilt = 0.16 * e; o.main.offset = { x: dx * 0.12 * e, y: 0.01 * e };
        o.main.face = { ...happy, look: 0.4 };
        o.partner = { face: { ...calm, look: -0.5 }, tilt: -0.03 * e };
      } else {
        o.partner = { face: { ...happy, look: -0.4 }, tilt: -0.16 * e, offset: { x: -dx * 0.12 * e, y: 0.01 * e } };
        o.main.face = { ...calm, look: 0.5 };
        o.main.tilt = 0.03 * e;
      }
      x.once('heart', t > 1800, () => x.heart(dx / 2, HEAD_TOP.adult * 0.9));
    },
  },

  // с головастиками: «пересчитывает» — глаза прыгают по ним, потом довольный кивок
  countKids: {
    kind: 'small', ok: (c) => c.grown && c.kids.length > 0 && !c.reduced, weight: () => 2.5,
    start: (a, c, R) => {
      a.n = Math.min(6, c.kids.length);
      a.step = 650;
      a.order = c.kids.map((_, i) => i).sort(() => R() - 0.5).slice(0, a.n);
      a.dur = a.n * a.step + 1700;
    },
    frame(a, t, c, o) {
      const i = Math.floor(t / a.step);
      const e = env(t, a.dur, 300, 500);
      if (i < a.n) {
        const k = c.kids[a.order[i] % c.kids.length] ?? { x: 0, y: 0.3 };
        o.main.face = { _w: e, ...eyesOn(k), lid: 0.3, brow: 0.35, mouth: 0.2 };
        o.main.offset = { x: 0, y: (t % a.step) < 120 ? 0.004 : 0 };
      } else {
        const tt = t - a.n * a.step;
        o.main.face = { _w: e, look: 0, lookY: 0, lid: 0.35, brow: 0, mouth: 0.75 };
        o.main.offset = { x: 0, y: 0.015 * Math.max(0, Math.sin(clamp01(tt / 800) * Math.PI * 2)) };
      }
    },
  },

  // с головастиками: провожает одного взглядом
  watchKid: {
    kind: 'small', ok: (c) => c.grown && c.kids.length > 0 && !c.reduced, weight: () => 2,
    start: (a, c, R) => { a.i = Math.floor(R() * c.kids.length); a.dur = 4500 + R() * 2000; },
    frame(a, t, c, o) {
      const k = c.kids[a.i % c.kids.length] ?? { x: 0, y: 0.3 };
      o.main.face = { _w: env(t, a.dur, 700, 700), ...eyesOn(k), lid: 0.35, brow: 0.1, mouth: 0.55 };
    },
  },

  // ---------------- v0.9 занятия с тобой (kind 'play': только по кнопке, weight 0) ----------------
  // Получают клики через idle.signal({ x, y }) (доли FS от якоря) и курсор — через world.pointer.

  // мячик: клик по пруду — мячик летит туда, лягушка прыгает и отбивает его носом к тебе
  ball: {
    kind: 'play', firm: true, ok: (c) => c.grown && !c.reduced, weight: () => 0,
    start(a, c, R) {
      a.dur = 1e9; a.side = R() < 0.5 ? -1 : 1;
      a.obj = { kind: 'ball', x: 0.62 * a.side, y: 0.36, rot: 0, show: true, h: 0 };
      a.phase = 'wait'; a.since = 0; a.n = 0;
    },
    frame(a, t, c, o, x) {
      const b = a.obj, m = o.main, W = c.water ?? WATER;
      const sig = a.signals.shift();
      if (sig && (a.phase === 'wait' || a.phase === 'back')) {
        a.phase = 'throw'; a.at = t; a.n++;
        a.from = { x: b.x, y: b.y };
        a.to = { x: clamp(sig.x, -1.7, 1.7), y: clamp(Math.max(sig.y, W + 0.02), W + 0.02, 0.75) };
      }
      const arc = (q, P, Q, h) => ({ x: lerp(P.x, Q.x, q), y: lerp(P.y, Q.y, q) - h * Math.sin(q * Math.PI) });
      const T = t - (a.at ?? 0);
      if (a.phase === 'wait') {
        // ждёт броска: подпрыгивает от нетерпения, смотрит на мячик
        b.h = 0.01 * Math.sin(t / 300);
        m.offset = { x: 0, y: -0.02 * Math.max(0, Math.sin(t / 260)) };
        m.face = { _w: smooth(ramp(t, 0, 400)), ...eyesOn(b), lid: 0.2, brow: 0.6, mouth: 0.8 };
        if (t - a.since > 20000) a.dur = t + 600; // заскучала — игра кончилась
      } else if (a.phase === 'throw') { // мячик летит, лягушка следит
        const q = clamp01(T / 650);
        Object.assign(b, arc(q, a.from, a.to, 0.7)); b.rot += 0.25;
        m.face = { _w: 1, ...eyesOn(b), lid: 0.15, brow: 0.5, mouth: 0.6 };
        if (q >= 1) { x.ripple(b.x, b.y, 0.3); x.splash(b.x, b.y); a.phase = 'go'; a.at = t; a.dir = Math.sign(a.to.x) || 1; }
      } else if (a.phase === 'go') { // прыжок к мячику
        const q = clamp01(T / 750);
        const tgt = { x: a.to.x - 0.18 * a.dir, y: a.to.y + 0.2 };
        m.offset = arc(q, { x: 0, y: 0 }, tgt, 0.45);
        m.tilt = 0.18 * a.dir * Math.sin(q * Math.PI);
        m.water = q > 0.75;
        m.face = { _w: 1, ...eyesOn({ x: b.x - m.offset.x, y: b.y - m.offset.y }), lid: 0.2, mouth: 0.5 };
        b.h = 0.012 * Math.sin(t / 200);
        if (q >= 1) { x.ripple(tgt.x, W + 0.1, 0.4); a.phase = 'boop'; a.at = t; a.tgt = tgt; }
      } else if (a.phase === 'boop') { // носом — к тебе (к курсору) или к кувшинке
        m.water = true;
        m.offset = { x: a.tgt.x, y: a.tgt.y + 0.02 * Math.sin(T / 120) };
        const nod = Math.sin(clamp01(T / 350) * Math.PI);
        m.tilt = 0.12 * a.dir * nod;
        m.face = { _w: 1, lid: 0.25, mouth: 0.9, joy: T > 200 ? 1 : 0 };
        if (T > 250 && !a.kicked) {
          a.kicked = true; a.from = { x: b.x, y: b.y };
          const p = c.pointer;
          a.back = p ? { x: clamp(p.x, -1.5, 1.5), y: clamp(Math.max(p.y, W + 0.02), W + 0.02, 0.7) } : { x: 0.62 * -a.dir, y: 0.36 };
          o.croak = 'pet';
        }
        if (a.kicked) { const q = clamp01((T - 250) / 700); Object.assign(b, arc(q, a.from, a.back, 0.6)); b.rot -= 0.2; }
        if (T > 950) { x.ripple(b.x, b.y, 0.25); a.phase = 'home'; a.at = t; a.kicked = false; }
      } else if (a.phase === 'home') { // домой на кувшинку
        const q = clamp01(T / 700);
        m.offset = arc(q, a.tgt, { x: 0, y: 0 }, 0.4);
        m.water = q < 0.3;
        m.face = { _w: 1, lid: 0.3, mouth: 0.7 };
        b.h = 0.01 * Math.sin(t / 250);
        if (q >= 1) { x.ripple(0, 0.16, 0.35); a.phase = 'wait'; a.since = t; }
      }
      m.onPad = a.phase === 'wait' ? 'home' : a.phase === 'boop' ? 'water' : 'air';
    },
  },

  // прятки: ныряет и прячется за камышами, кувшинкой или камнем — ищи кликом
  seek: {
    kind: 'play', firm: true, ok: (c) => c.grown && !c.reduced, weight: () => 0,
    start(a, c, R) {
      a.dur = 1e9;
      a.objs = [
        { kind: 'reeds', x: -1.4, y: 0.2, show: true, shake: -1e9 },
        { kind: 'lilyHide', x: 1.35, y: 0.38, show: true, shake: -1e9 },
        { kind: 'rock', x: 0.35, y: 0.58, show: true, shake: -1e9 },
      ];
      a.spot = Math.floor(R() * 3);
      a.phase = 'hide'; a.wrong = 0; a.hint = 0;
    },
    frame(a, t, c, o, x) {
      const m = o.main, W = c.water ?? WATER, S = a.objs[a.spot];
      for (const p of a.objs) p.wob = Math.max(0, 1 - (t - p.shake) / 600);
      const sig = a.signals.shift();
      if (a.phase === 'hide') { // хихикает и ныряет
        if (t < 900) m.face = { _w: 1, lid: 0.25, mouth: 0.9, joy: 1, look: 0, lookY: 0 };
        else {
          const q = clamp01((t - 900) / 600);
          m.water = true;
          m.offset = { x: lerp(0, S.x * 0.4, q), y: lerp(0, 1.4, q * q) - 0.3 * Math.sin(q * Math.PI) };
          x.once('dive', m.offset.y > W, () => { x.ripple(m.offset.x, W, 0.5); x.splash(m.offset.x, W); });
          if (q >= 1) { a.phase = 'hidden'; a.at = t; }
        }
      } else if (a.phase === 'hidden') {
        m.hidden = true; m.offset = { x: S.x, y: 1.4 };
        const T = t - a.at;
        // подсказка: через 7 с и потом раз в 5 с укрытие хихикает
        if (T > 7000 && Math.floor((T - 7000) / 5000) >= a.hint) { a.hint++; S.shake = t; x.airBubble(S.x, S.y - 0.15); }
        if (sig) {
          let best = -1, bd = 0.42;
          a.objs.forEach((p, i) => { const d = Math.hypot(p.x - sig.x, p.y - sig.y); if (d < bd) { bd = d; best = i; } });
          if (best === a.spot) { a.phase = 'found'; a.at = t; a.self = false; }
          else if (best >= 0) { a.objs[best].shake = t; x.ripple(a.objs[best].x, a.objs[best].y, 0.2); if (++a.wrong >= 3) { a.phase = 'found'; a.at = t; a.self = true; } }
        }
        if (T > 30000) { a.phase = 'found'; a.at = t; a.self = true; }
      } else if (a.phase === 'found') { // выпрыгивает из укрытия
        const T = t - a.at;
        S.shake = Math.max(S.shake, a.at);
        // выныривает сбоку от укрытия, чтобы бутон/камень не лёг ей на морду
        const side = S.x > 0.6 ? -1 : S.x < -0.6 ? 1 : -1;
        const pos = { x: S.x + side * 0.42, y: S.y + 0.12 };
        if (T < 1600) {
          const k = smooth(clamp01(T / 350));
          m.water = true;
          m.offset = { x: pos.x, y: lerp(pos.y + 0.6, pos.y, k) - 0.05 * Math.sin(clamp01(T / 350) * Math.PI) };
          m.face = { _w: 1, lid: 0.2, mouth: 1, joy: 1, brow: 0, look: -Math.sign(S.x) * 0.5 };
          x.once('pop', true, () => { x.ripple(pos.x, W, 0.45); x.splash(pos.x, W); o.croak = 'pet'; });
          x.once('heart', T > 400, () => (a.self ? x.cloud('main', 'dots', 1300) : x.heart(pos.x, pos.y - 0.85)));
        } else { // домой
          const q = clamp01((T - 1600) / 700);
          m.offset = { x: pos.x * (1 - smooth(q)), y: pos.y * (1 - q) - 0.4 * Math.sin(q * Math.PI) };
          m.water = q < 0.3;
          m.face = { _w: 1, lid: 0.3, mouth: 0.8 };
          if (q >= 1) { x.ripple(0, 0.16, 0.35); a.dur = t + 500; a.phase = 'done'; }
        }
      } else m.face = { _w: 1, mouth: 0.8, lid: 0.3 };
      for (const p of a.objs) p.alpha = a.phase === 'done' ? 1 - clamp01((t - (a.dur - 500)) / 500) : smooth(clamp01(t / 500));
      m.onPad = a.phase === 'hidden' ? 'water' : a.phase === 'done' ? 'home' : 'air';
    },
  },

  // покорми с руки: муха у курсора; поднёс ко рту — ловит языком (до трёх мух)
  feed: {
    kind: 'play', firm: true, ok: (c) => c.grown, weight: () => 0,
    start(a) { a.dur = 1e9; a.obj = { kind: 'gnat', x: 0, y: -2, show: false, right: true }; a.n = 0; a.snap = null; a.lost = 0; },
    frame(a, t, c, o, x) {
      const g = a.obj, m = o.main, p = c.pointer;
      if (a.snap == null) {
        if (p) { g.show = true; g.x = p.x + 0.06; g.y = p.y - 0.04; g.right = p.x < 0; a.lost = t; }
        else g.show = false;
        const head = { x: 0.05, y: -0.55 };
        if (g.show && Math.hypot(g.x - head.x, g.y - head.y) < 0.55 && t > (a.next ?? 300)) { a.snap = t; a.from = { x: g.x, y: g.y }; }
        m.face = g.show ? { _w: 1, ...eyesOn(g), lid: 0.12, brow: 0.6, mouth: 0.45, mouthOpen: 0.08 } : { _w: 1, lid: 0.35, mouth: 0.4 };
        if (t - a.lost > 10000 || t > 40000) a.dur = t + 400;
      } else {
        const T = t - a.snap;
        if (T < 160) { const q = T / 160; g.x = lerp(a.from.x, TONGUE_TIP.x, q); g.y = lerp(a.from.y, TONGUE_TIP.y, q); }
        else g.show = false;
        const tongue = T < 400 ? Math.sin((T / 400) * Math.PI) : 0;
        m.face = { _w: 1, tongue, look: 0, lookY: 0, lid: 0.3, mouth: 0.9, joy: T > 300 && T < 1300 ? 1 : 0, sac: T > 350 && T < 800 ? 0.8 : 0 };
        x.once(`fed${a.n}`, T > 250, () => { o.events.push({ type: 'fed', x: TONGUE_TIP.x, y: TONGUE_TIP.y }); o.croak = 'fly'; });
        if (T > 1400) { a.snap = null; a.n++; a.next = t + 500; if (a.n >= 3) { a.dur = t + 900; } }
      }
    },
  },

  // дождик: тучка над прудом, капли и круги; лягушка ловит капли ртом
  rain: {
    // зимой из той же тучки идёт снег: хлопья медленные, на лёд падают без кругов
    kind: 'play', firm: true, ok: (c) => !c.reduced, tadpole: true, weight: () => 0,
    start(a, c) { a.snow = c.season === 'winter'; a.dur = 13000; a.obj = { kind: 'raincloud', x: -2.2, y: -1.18, show: true, snow: a.snow }; },
    frame(a, t, c, o, x) {
      const g = a.obj, W = c.water ?? WATER, d = a.dur;
      g.x = t < 1500 ? lerp(-2.2, 0.1, smooth(t / 1500)) : t > d - 1500 ? lerp(0.1, 2.4, smooth((t - d + 1500) / 1500)) : 0.1 + Math.sin(t / 2000) * 0.08;
      const raining = t > 1300 && t < d - 1200;
      if (raining) x.every('drop', a.snow ? 110 : 45, t, () => x.rainDrop(g.x + (x.R() - 0.5) * 2.2, g.y + 0.25, x.R() < 0.6 ? W + 0.02 + x.R() * 0.5 : -0.02, a.snow));
      const e = env(t, d, 800, 900);
      const gulp = raining && Math.floor(t / 1700) % 2 === 0 && (t % 1700) < 500;
      o.main.face = c.grown
        ? { _w: e, look: 0, lookY: -0.9, lid: raining ? 0.25 : 0.3, brow: 0.1, mouth: 0.85, mouthOpen: raining ? 0.35 : 0, joy: gulp ? 1 : 0, sac: gulp ? 0.5 : 0 }
        : { _w: e, lookY: -0.5, mouth: 0.8 };
      x.every('croak', 3400, t, () => { if (raining && c.grown) o.croak = 'pet'; });
      x.once('dry', t > d - 900, () => { if (c.grown && !a.snow) x.wear(false); });
    },
  },

  // ---------------- v0.9 своя жизнь: самостоятельные занятия ----------------

  // охота на стрекозу: выслеживает, приседает, язык — поймала или промахнулась и смутилась
  hunt: {
    kind: 'big', ok: (c) => c.grown && !c.reduced && c.season !== 'winter' && !c.night, weight: () => 2.5,
    start(a, c, R) {
      a.dur = 6400;
      a.hit = R() < 0.55;
      a.side = R() < 0.5 ? -1 : 1;
      a.obj = { kind: 'dragonfly', x: -1.6 * a.side, y: -1.5, rot: 0, show: true, right: a.side > 0 };
      a.ph = R() * 6;
    },
    frame(a, t, c, o, x) {
      const g = a.obj, HIT = 3300, m = o.main;
      if (t < HIT) { // кружит и подлетает ко рту
        const q = t / HIT;
        g.x = lerp(-1.6 * a.side, TONGUE_TIP.x, smooth(q)) + Math.sin(q * 11 + a.ph) * 0.25 * (1 - q);
        g.y = lerp(-1.5, TONGUE_TIP.y - 0.05, smooth(q)) + Math.cos(q * 8 + a.ph) * 0.12 * (1 - q);
        g.right = Math.cos(q * 11 + a.ph) > 0;
      } else if (a.hit) g.show = t < HIT + 150;
      else { // промах: стрекоза удирает вверх
        const q = (t - HIT) / 900;
        g.x = TONGUE_TIP.x + q * 1.4 * a.side; g.y = TONGUE_TIP.y - 0.05 - q * 1.3; g.right = a.side > 0;
        g.show = q < 1;
      }
      const tongue = t > HIT - 200 && t < HIT + 200 ? Math.sin(((t - HIT + 200) / TONGUE_MS) * Math.PI) : 0;
      const e = env(t, a.dur, 500, 700);
      const crouch = smooth(ramp(t, 2300, 3100)) * (1 - smooth(ramp(t, HIT, HIT + 300)));
      m.offset = { x: 0, y: 0.03 * crouch - 0.06 * Math.sin(clamp01((t - HIT) / 400) * Math.PI) };
      m.scale = 1 - 0.025 * crouch;
      if (t < HIT) m.face = { _w: e, tongue, ...eyesOn(g), lid: 0.12, brow: -0.35 * crouch + 0.2 * (1 - crouch), mouth: 0.2 };
      else if (a.hit) m.face = { _w: e, tongue, look: 0, lookY: 0, lid: 0.3, mouth: 0.9, brow: 0, joy: t > HIT + 300 && t < HIT + 1500 ? 1 : 0, sac: t > HIT + 300 && t < HIT + 800 ? 0.8 : 0 };
      else {
        const k = smooth(ramp(t, HIT + 700, HIT + 1300));
        m.face = { _w: e, tongue, ...(k < 0.5 ? eyesOn(g) : { look: -0.8 * a.side, lookY: 0.4 }), lid: 0.45, brow: 0.85, mouth: -0.15 };
        x.once('oops', t > HIT + 1300, () => x.cloud('main', 'dots', 1500));
      }
    },
  },

  // пускает пузыри и провожает их взглядом
  bubbles: {
    kind: 'small', ok: (c) => c.grown && !c.reduced, weight: () => 2.5,
    start(a, c, R) { a.n = 3 + Math.floor(R() * 3); a.dur = a.n * 650 + 2600; a.last = null; },
    frame(a, t, c, o, x) {
      const mouth = MOUTH[c.stage] ?? MOUTH.adult;
      const i = Math.floor(t / 650);
      const blowing = i < a.n;
      if (blowing) x.once(`b${i}`, (t % 650) > 250, () => { a.last = x.airBubble(mouth.x - 0.04, mouth.y - 0.02); });
      const puff = blowing ? Math.max(0, Math.sin(((t % 650) / 650) * Math.PI)) : 0;
      const lb = a.last;
      o.main.face = {
        _w: env(t, a.dur, 400, 600), mouth: 0.05, mouthOpen: 0.15 * puff, sac: 0.35 * puff, lid: 0.3, brow: 0.15,
        ...(lb ? eyesOn({ x: lb.x, y: lb.y }) : { look: -0.3, lookY: -0.2 }),
      };
    },
  },

  // загорает в тёмных очках, откинувшись назад
  sunbathe: {
    kind: 'big', quiet: true, ok: (c) => c.grown && !c.night && c.season !== 'winter' && c.mood > 40, weight: () => 1.8,
    start(a, c, R) { a.dur = 9000 + R() * 4000; },
    frame(a, t, c, o) {
      const e = env(t, a.dur, 900, 900);
      o.main.tilt = -0.07 * e;
      o.main.offset = { x: 0, y: 0.01 * e };
      o.main.face = { _w: e, lid: 0.85, brow: 0, mouth: 0.75, lookY: -0.3, shades: e > 0.35, look: 0 };
    },
  },

  // зарядка: приседания, капелька пота и гордая морда
  exercise: {
    kind: 'small', ok: (c) => c.grown && !c.reduced && c.energy > 45 && !c.night, weight: () => 1.6,
    start(a, c, R) { a.n = 3 + Math.floor(R() * 3); a.dur = a.n * 700 + 2200; },
    frame(a, t, c, o, x) {
      const rep = a.n * 700;
      const e = env(t, a.dur, 300, 500);
      if (t < rep) {
        const q = Math.abs(Math.sin((t / 700) * Math.PI));
        o.main.offset = { x: 0, y: 0.045 * q };
        o.main.scale = 1 - 0.03 * q;
        o.main.face = { _w: e, lid: 0.35, brow: -0.45, mouth: 0.1, mouthOpen: 0.12 * q, lookY: -0.1 };
      } else {
        x.once('sweat', true, () => x.wear(false));
        o.main.face = { _w: e, lid: 0.3, brow: 0, mouth: 0.85, joy: t < rep + 1200 ? 1 : 0 };
        o.main.offset = { x: 0, y: -0.01 * Math.sin(clamp01((t - rep) / 500) * Math.PI) };
      }
    },
  },

  // водомерка скользит по воде — следит и наклоняет голову
  strider: {
    kind: 'small', ok: (c) => c.grown && !c.reduced && c.season !== 'winter', weight: () => 2,
    start(a, c, R) {
      a.dur = 6500;
      a.dir = R() < 0.5 ? 1 : -1;
      a.y = (c.water ?? WATER) + 0.06 + R() * 0.06;
      a.obj = { kind: 'strider', x: -1.4 * a.dir, y: a.y, show: true, right: a.dir > 0 };
    },
    frame(a, t, c, o, x) {
      const g = a.obj;
      // рывками: скольжение — пауза
      const step = 900, k = Math.floor(t / step), f = (t % step) / step;
      const pos = (n) => -1.4 * a.dir + n * (2.8 / 7) * a.dir;
      g.x = lerp(pos(k), pos(k + 1), smooth(clamp01(f * 1.6)));
      g.show = t < a.dur - 200;
      x.every('dimple', step, t, () => x.ripple(g.x, g.y, 0.08));
      const e = env(t, a.dur, 600, 700);
      o.main.face = { _w: e, ...eyesOn(g), lid: 0.3, brow: 0.3, mouth: 0.45 };
      o.main.tilt = clamp(g.x * 0.06, -0.06, 0.06) * e;
    },
  },

  // рыбка выпрыгивает из воды — лягушка машет ей лапкой
  fishWave: {
    kind: 'small', ok: (c) => c.grown && !c.reduced && c.season !== 'winter', weight: () => 1.8,
    start(a, c, R) {
      a.dur = 5200;
      a.side = R() < 0.5 ? -1 : 1;
      a.x0 = 0.75 * a.side; a.x1 = 1.25 * a.side;
      a.obj = { kind: 'fish', x: a.x0, y: c.water ?? WATER, rot: 0, show: false, right: a.side > 0 };
    },
    frame(a, t, c, o, x) {
      const g = a.obj, W = c.water ?? WATER;
      x.once('notice', t > 600, () => x.ripple(a.x0, W, 0.25));
      if (t > 1300 && t < 2300) {
        const q = (t - 1300) / 1000;
        g.show = true;
        g.x = lerp(a.x0, a.x1, q);
        g.y = W - 0.42 * Math.sin(q * Math.PI);
        g.rot = (q - 0.5) * 2.2 * a.side;
        x.once('jump', true, () => { x.ripple(a.x0, W, 0.3); x.splash(a.x0, W); });
      } else g.show = false;
      x.once('land', t > 2300, () => { x.ripple(a.x1, W, 0.35); x.splash(a.x1, W); });
      const e = env(t, a.dur, 400, 600);
      const wave = t > 2300 && t < 4300 ? Math.sin(((t - 2300) / 2000) * Math.PI) : 0;
      o.main.face = {
        _w: e, ...eyesOn(t < 2400 ? { x: g.show ? g.x : a.x0, y: g.show ? g.y : W } : { x: a.x1, y: W }),
        lid: t > 1300 && t < 2300 ? 0.1 : 0.3, brow: 0.2, mouth: 0.8, paw: wave, joy: t > 1500 && t < 2300 ? 1 : 0,
      };
    },
  },

  // складывает башенку из камешков; верхний иногда скатывается в воду
  pebbles: {
    kind: 'big', ok: (c) => c.grown && !c.reduced, weight: () => 1.5,
    start(a, c, R) {
      a.dur = 7600;
      a.side = R() < 0.5 ? -1 : 1;
      a.fall = R() < 0.4;
      const bx = 0.52 * a.side;
      a.objs = [
        { kind: 'pebble', x: bx, y: 0.06, r: 0.055, show: false, tone: 0 },
        { kind: 'pebble', x: bx + 0.005, y: -0.03, r: 0.045, show: false, tone: 1 },
        { kind: 'pebble', x: bx - 0.004, y: -0.1, r: 0.034, show: false, tone: 2 },
      ];
    },
    frame(a, t, c, o, x) {
      const P = a.objs, W = c.water ?? WATER;
      P.forEach((p, i) => { p.show = t > 900 + i * 1300; x.once(`put${i}`, p.show, () => x.pop(p.x, p.y)); });
      const look = P[Math.min(2, Math.floor(Math.max(0, t - 600) / 1300))];
      const e = env(t, a.dur, 500, 600);
      const nod = (t > 900 && t < 4800) ? 0.012 * Math.max(0, Math.sin(((t - 900) % 1300) / 1300 * Math.PI * 2)) : 0;
      o.main.offset = { x: 0.04 * a.side * e, y: nod };
      if (t < 5000) o.main.face = { _w: e, ...eyesOn(look), lid: 0.3, brow: 0.35, mouth: 0.4 };
      else if (!a.fall) o.main.face = { _w: e, ...eyesOn(P[1]), lid: 0.35, brow: 0, mouth: 0.9, joy: t < 6200 ? 1 : 0 };
      else {
        const q = clamp01((t - 5200) / 700);
        const top = P[2];
        if (t > 5200) { top.x = P[1].x + 0.3 * a.side * q; top.y = lerp(-0.1, W + 0.02, q * q); top.show = q < 1; }
        x.once('plop', q >= 1, () => { x.ripple(top.x, W, 0.25); x.splash(top.x, W); });
        o.main.face = { _w: e, ...eyesOn(top), lid: t > 5300 && t < 5900 ? 0.05 : 0.4, brow: 0.85, mouth: q < 1 ? 0 : 0.35 };
      }
      // в конце камешки остаются, пока действие гаснет
      for (const p of P) p.alpha = 1 - smooth(ramp(t, a.dur - 700, a.dur));
    },
  },

  // вернулась по делам (newtab запускает при возвращении): приплывает с края и запрыгивает
  comeback: {
    kind: 'big', firm: true, ok: (c) => c.grown && !c.reduced, weight: () => 0,
    start(a, c, R) { a.dur = 4200; a.side = R() < 0.5 ? -1 : 1; },
    frame(a, t, c, o, x) {
      const m = o.main, W = c.water ?? WATER, S = { x: 0.38 * a.side, y: 0.6 };
      if (t < 1500) { // плывёт, видна голова
        const q = smooth(t / 1500);
        m.water = true;
        m.offset = { x: lerp(1.7 * a.side, S.x, q), y: S.y + Math.sin(t / 180) * 0.01 };
        m.face = { _w: 1, look: -0.5 * a.side, lid: 0.3, mouth: 0.6, brow: 0.1 };
        x.every('wake', 260, t, () => x.ripple(m.offset.x + 0.12 * a.side, W, 0.18));
        m.onPad = 'water';
      } else if (t < 2200) { // прыжок на кувшинку
        const q = (t - 1500) / 700;
        m.offset = { x: S.x * (1 - smooth(q)), y: S.y * (1 - q) - 0.4 * Math.sin(q * Math.PI) };
        m.tilt = -0.15 * a.side * Math.sin(q * Math.PI);
        m.face = { _w: 1, lid: 0.3, mouth: 0.5 };
        x.once('up', true, () => { x.ripple(S.x, W, 0.4); x.splash(S.x, W); });
        m.onPad = 'air';
      } else { // дома: радуется
        const q = (t - 2200) / 2000;
        m.offset = { x: 0, y: 0.02 * Math.sin(Math.min(1, q * 3) * Math.PI) };
        m.face = { _w: 1 - smooth(ramp(t, 3600, 4200)), lid: 0.3, mouth: 0.9, brow: 0, joy: q < 0.6 ? 1 : 0 };
        x.once('land', true, () => { x.ripple(-0.45, 0.17, 0.35); x.ripple(0.45, 0.17, 0.35); x.wear(false); });
        x.once('heart', t > 2500, () => x.cloud('main', 'heart', 1600));
        m.onPad = 'home';
      }
    },
  },
};

// направление взгляда на точку (доли FS от якоря): глаза примерно в (0, -0.57)
function eyesOn(p) {
  return { look: clamp(p.x * 1.8, -1, 1), lookY: clamp((p.y + 0.57) * 1.6, -1, 1) };
}

// ---------------------------------------------------------------- планировщик

export function createIdle({ random = Math.random, lang = 'en' } = {}) {
  const R = random;
  const rand = (a, b) => a + R() * (b - a);
  const labels = LABELS[lang] ?? LABELS.en;

  let act = null;            // текущее действие { name, def, start, dur, fade, fired, ... }
  let last = null;           // имя предыдущего действия (не повторяем подряд)
  let nextAt = null;         // когда выбирать следующее
  let bigAt = null;          // раньше этого — без «больших»
  let stareAt = 0;           // откат «смотрит в упор»
  let endAt = -Infinity;     // когда закончилось предыдущее действие
  let lastActivity = -Infinity;
  let busy = false;
  let lastNow = null;
  let forced = null;
  const wearing = { droplet: -1, seaweed: -1 }; // до какого момента (часы update)
  let parts = [];            // свои частицы и облачка
  let lastPlan = null;
  let ctxCache = null;

  function userActivity(now) {
    lastActivity = now;
    if (nextAt != null && nextAt < now + 4000) nextAt = now + 4000 + R() * 5000;
  }

  function setBusy(b) { busy = !!b; }

  function current() {
    if (!act) return null;
    return { name: act.name, phase: clamp01((lastNow - act.start) / act.dur) };
  }

  function play(name) { if (ACTIONS[name]) forced = name; }
  // занятия с тобой: клик по пруду (доли FS от якоря) — текущему действию
  function signal(data) { if (act?.def.kind === 'play' && data) act.signals.push(data); }
  // остановить текущее занятие (кнопка ещё раз, Esc) — плавно
  function stop() { if (act?.def.kind === 'play' && !act.fade) act.fade = lastNow ?? 0; }

  function makeCtx(world, now) {
    const s = world.state ?? {};
    const wall = world.wall ?? Date.now();
    const stage = world.stage ?? 'adult';
    return {
      now, world, stage, grown: stage !== 'tadpole',
      reduced: !!world.reducedMotion,
      focus: !!s.focusUntil && s.focusUntil > wall,
      angry: !!s.reproachUntil && s.reproachUntil > wall,
      asleep: !!s.asleep,
      night: !!s.night,
      energy: s.energy ?? 70, satiety: s.satiety ?? 70, mood: s.mood ?? 70,
      season: world.season ?? 'summer',
      partner: world.partner ?? null,
      neighbor: world.neighbor ?? null,
      kids: world.tadpoles ?? [],
      fly: world.fly ?? null,
      water: world.water ?? WATER,
      pointer: world.pointer ?? null,
      mouseIdle: now - lastActivity,
    };
  }

  function allowed(def, c) {
    if (c.focus) return def.kind === 'focus' && (!def.ok || def.ok(c));
    if (def.kind === 'focus') return false;
    if (c.reduced && !def.quiet) return false;
    if (!c.grown && !def.tadpole) return false;
    return !def.ok || def.ok(c);
  }

  function candidates(c, now, repeat = false) {
    const out = [];
    for (const [name, def] of Object.entries(ACTIONS)) {
      if (name === last && !repeat) continue;
      if (!allowed(def, c)) continue;
      if (def.kind === 'big' && now < bigAt) continue;
      if (def.kind === 'stare' && now < stareAt) continue;
      if (def.kind === 'play') continue; // занятия с тобой — только по кнопке
      // «большие» редкие из-за отката — когда откат прошёл, им заметно больше шансов
      const w = def.weight(c) * (def.kind === 'big' ? BIG_BOOST : 1);
      if (w > 0) out.push([name, w]);
    }
    return out;
  }

  function pick(c, now) {
    let list = candidates(c, now);
    // в фокусе есть только покачивание — ему можно и подряд
    if (!list.length && c.focus) list = candidates(c, now, true);
    let sum = list.reduce((a, [, w]) => a + w, 0);
    if (!sum) return null;
    let r = R() * sum;
    for (const [name, w] of list) { r -= w; if (r <= 0) return name; }
    return list[list.length - 1][0];
  }

  function begin(name, c, now) {
    const def = ACTIONS[name];
    act = { name, def, start: now, dur: 3000, fade: null, fired: new Set(), ticks: new Map(), signals: [] };
    def.start?.(act, c, R);
    last = name;
    if (def.kind === 'big') bigAt = now + rand(75000, 120000);
    if (def.kind === 'stare') stareAt = now + 180000;
    nextAt = Math.max(now + rand(15000, 40000), now + act.dur + 4000);
  }

  function blank() {
    return {
      action: null, animating: false,
      main: { face: null, offset: { x: 0, y: 0 }, tilt: 0, scale: 1, hidden: false, clip: 1, onPad: 'home' },
      partner: null, padDy: 0, events: [], croak: null,
    };
  }

  function update(dt, now, world = {}) {
    // после скрытой вкладки (кадров не было) — не наверстываем, а начинаем спокойно
    if (lastNow != null && now - lastNow > 1500) {
      if (nextAt != null) nextAt = Math.max(nextAt, now + rand(4000, 10000));
      if (act && !act.def.firm) act = null;
    }
    lastNow = now;
    if (lastActivity === -Infinity) lastActivity = now - IDLE_AFTER;
    if (nextAt == null) { nextAt = now + rand(12000, 30000); bigAt = now + rand(50000, 110000); }

    const c = makeCtx(world, now);
    ctxCache = c;
    const out = blank();

    const userBusy = busy || now - lastActivity < IDLE_AFTER;
    const blocked = c.asleep || c.angry || world.hidden;
    if (blocked) { act = null; forced = null; }
    else if (act && userBusy && !act.def.firm && !act.fade) act.fade = now;

    // принудительный запуск (отладка) — без весов и расписания, но с предусловиями
    if (forced && !blocked) {
      const def = ACTIONS[forced];
      if (!def.ok || def.ok(c) || def.kind === 'stare') begin(forced, c, now);
      forced = null;
    }

    if (!act && !blocked && !userBusy) {
      // голодная и пролетает муха — посмотреть сразу, не дожидаясь расписания
      const urgent = c.fly && c.satiety < 35 && last !== 'hungryWatch' && now - endAt > URGENT_GAP && allowed(ACTIONS.hungryWatch, c);
      if (urgent || now >= nextAt) {
        const name = urgent ? 'hungryWatch' : pick(c, now);
        if (name) begin(name, c, now);
        else nextAt = now + rand(15000, 40000);
      }
    }

    if (act) {
      const t = now - act.start;
      let mult = 1;
      if (act.fade != null) mult = 1 - (now - act.fade) / FADE_MS;
      if (t >= act.dur || mult <= 0) { act = null; endAt = now; }
      else {
        out.action = act.name;
        act.def.frame(act, t, c, out, api(act, c, now, out));
        if (mult < 1) dampen(out, mult);
      }
    }

    // носит после нырка: капелька ~8 с, водоросль — минуту
    if (wearing.droplet > now || wearing.seaweed > now) {
      out.main.face ??= {};
      if (wearing.droplet > now) out.main.face.droplet = true;
      if (wearing.seaweed > now) out.main.face.seaweed = true;
    }

    // клип по воде: всё, что ниже линии воды, не видно
    if (out.main.water) {
      const top = out.main.offset.y - (out.main.scale ?? 1);
      out.main.clip = clamp01((c.water - top) / (out.main.scale ?? 1));
      if (out.main.hidden || out.main.clip <= 0.01) { out.main.hidden = true; out.main.clip = 0; }
      delete out.main.water;
    }

    stepParticles(dt, now, out);
    out.animating = !!act || parts.length > 0;
    lastPlan = out;
    return out;
  }

  // плавное гашение прерванного действия
  function dampen(out, k) {
    const m = out.main;
    m.offset = { x: m.offset.x * k, y: m.offset.y * k };
    m.tilt *= k; m.scale = 1 + (m.scale - 1) * k;
    out.padDy *= k;
    for (const f of [m.face, out.partner?.face]) {
      if (!f) continue;
      f._w = (f._w ?? 1) * k;
      for (const a of ABS) if (typeof f[a] === 'number') f[a] *= k;
      if (k < 0.5) delete f.stare;
    }
    if (out.partner) out.partner.tilt = (out.partner.tilt ?? 0) * k;
  }

  // ---------- помощники для действий ----------

  function api(a, c, now, out) {
    return {
      R,
      once(key, cond, fn) { if (cond && !a.fired.has(key)) { a.fired.add(key); fn(); } },
      every(key, ms, t, fn) {
        const n = Math.floor(t / ms);
        if (a.ticks.get(key) !== n) { a.ticks.set(key, n); fn(); }
      },
      ripple(x, y, r) { if (!c.reduced) out.events.push({ type: 'ripple', x, y, r }); },
      heart(x, y) { out.events.push({ type: 'heart', x, y }); },
      splash(x, y) {
        for (let i = 0; i < 9; i++) {
          const ang = -Math.PI / 2 + (R() - 0.5) * 2.2;
          const v = 0.9 + R() * 0.9;
          parts.push({ type: 'drop', x: x + (R() - 0.5) * 0.15, y, vx: Math.cos(ang) * v * 0.7, vy: Math.sin(ang) * v, born: now, life: 900, r: 0.012 + R() * 0.012, floor: y });
        }
      },
      bubbleUp(x, y) {
        parts.push({ type: 'bubble', x, y: y + 0.05, vx: 0, vy: -0.12, born: now, life: 700 + R() * 400, r: 0.012 + R() * 0.014, top: y - 0.01 });
      },
      pop(x, y) {
        parts.push({ type: 'pop', x, y, born: now, life: 350 });
      },
      // капля дождя: падает до floor и там даёт кружок (если это вода)
      rainDrop(x, y, floor, snow = false) {
        if (snow) parts.push({ type: 'snowfall', x, y, vy: 0.42 + R() * 0.12, born: now, life: 9000, floor, r: 0.008 + R() * 0.008, ph: R() * 6 });
        else parts.push({ type: 'rain', x, y, vy: 3.4, born: now, life: 3000, floor, water: floor > (c.water ?? WATER) });
      },
      // пузырь в воздухе: всплывает, покачиваясь, и лопается (возвращает частицу — за ней можно следить)
      airBubble(x, y) {
        const p = { type: 'airbub', x, y, vx: (R() - 0.5) * 0.08, vy: -0.16 - R() * 0.08, born: now, life: 2000 + R() * 900, r: 0.022 + R() * 0.018 };
        parts.push(p);
        return p;
      },
      cloud(who, kind, life, at) {
        parts.push({ type: 'cloud', who, kind, born: now, life, at, text: kind === 'ask' ? labels.ask : null });
      },
      wear(weed) {
        wearing.droplet = now + 8000;
        if (weed) wearing.seaweed = now + 60000;
      },
    };
  }

  function stepParticles(dt, now, out) {
    const sec = Math.min(dt, 100) / 1000;
    // лопнувшие пузыри — хлопок на месте
    for (const p of parts) if (p.type === 'airbub' && now - p.born >= p.life) parts.push({ type: 'pop', x: p.x, y: p.y, born: now, life: 350 });
    parts = parts.filter((p) => now - p.born < p.life);
    for (const p of parts) {
      if (p.type === 'drop') {
        p.vy += 3.2 * sec;
        p.x += p.vx * sec; p.y += p.vy * sec;
      } else if (p.type === 'rain') {
        p.y += p.vy * sec;
        if (p.y >= p.floor) { p.life = 0; if (p.water) out.events.push({ type: 'ripple', x: p.x, y: p.floor, r: 0.06 }); }
      } else if (p.type === 'snowfall') {
        p.y += p.vy * sec;
        p.x += Math.sin((now - p.born) / 500 + p.ph) * 0.0015;
        if (p.y >= p.floor) p.life = 0;
      } else if (p.type === 'airbub') {
        p.y += p.vy * sec;
        p.x += p.vx * sec + Math.sin((now - p.born) / 260) * 0.0012;
      } else if (p.type === 'bubble') {
        p.y = Math.max(p.top, p.y + p.vy * sec);
        p.x += Math.sin((now - p.born) / 120) * 0.0015;
      }
    }
  }

  // ---------- рисование своих частиц ----------
  // anchor — якорь основной лягушки в css px и её размер: { x, y, size }.
  // Для головастика передавайте его текущее место (облачка/брызги у него не появляются).

  function draw(ctx, anchor, { dark = false } = {}) {
    if (!anchor || !(anchor.size > 0)) return;
    const U = anchor.size;
    const X = (x) => anchor.x + x * U, Y = (y) => anchor.y + y * U;
    const now = lastNow ?? 0;
    const ink = dark ? '#d8dccb' : '#1d2616';
    const plan = lastPlan;
    ctx.save();

    // мошка / снежинка / лепесток текущего действия
    for (const obj of [act?.obj, ...(act?.objs ?? [])]) {
      if (!obj?.show) continue;
      ctx.globalAlpha = obj.alpha ?? 1;
      if (obj.kind === 'gnat') drawGnat(ctx, X(obj.x), Y(obj.y), obj.right, now, dark, U / 300);
      else if (obj.kind === 'flake') drawSnowflake(ctx, X(obj.x), Y(obj.y), U * 0.028, obj.rot, dark);
      else if (obj.kind === 'dragonfly') drawDragonfly(ctx, X(obj.x), Y(obj.y), obj.right, now, U / 300);
      else if (obj.kind === 'strider') drawStrider(ctx, X(obj.x), Y(obj.y), obj.right, now, dark, U / 300);
      else if (obj.kind === 'fish') drawFish(ctx, X(obj.x), Y(obj.y), obj.rot, obj.right, U / 300);
      else if (obj.kind === 'pebble') drawPebble(ctx, X(obj.x), Y(obj.y), obj.r * U, obj.tone, dark);
      else if (obj.kind === 'ball') drawBall(ctx, X(obj.x), Y(obj.y - (obj.h ?? 0)), U * 0.06, obj.rot ?? 0);
      else if (obj.kind === 'raincloud') drawRainCloud(ctx, X(obj.x), Y(obj.y), U, dark, obj.snow);
      else if (obj.kind === 'reeds' || obj.kind === 'lilyHide' || obj.kind === 'rock') drawHide(ctx, obj.kind, X(obj.x), Y(obj.y), U, obj.wob ?? 0, now, dark);
      else drawPetal(ctx, X(obj.x), Y(obj.y), U * 0.03, obj.rot);
      ctx.globalAlpha = 1;
    }

    for (const p of parts) {
      const q = (now - p.born) / p.life;
      if (p.type === 'drop') {
        if (p.y > p.floor + 0.02) continue;
        ctx.globalAlpha = 1 - q * 0.6;
        ctx.fillStyle = dark ? 'rgba(170,205,225,.85)' : 'rgba(120,175,200,.9)';
        ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), p.r * U, 0, Math.PI * 2); ctx.fill();
      } else if (p.type === 'rain') {
        ctx.strokeStyle = dark ? 'rgba(190,215,235,.8)' : 'rgba(80,130,170,.75)';
        ctx.lineWidth = Math.max(1, U * 0.004);
        ctx.beginPath(); ctx.moveTo(X(p.x), Y(p.y)); ctx.lineTo(X(p.x - 0.01), Y(p.y - 0.05)); ctx.stroke();
      } else if (p.type === 'snowfall') {
        ctx.fillStyle = dark ? 'rgba(235,242,248,.9)' : 'rgba(255,255,255,.95)';
        ctx.strokeStyle = 'rgba(29,38,22,.35)';
        ctx.lineWidth = Math.max(1, U * 0.002);
        ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), p.r * U, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (p.type === 'bubble' || p.type === 'airbub') {
        ctx.globalAlpha = q > 0.85 ? (1 - q) / 0.15 : 1;
        const r = p.r * U;
        ctx.strokeStyle = dark ? 'rgba(210,230,240,.8)' : 'rgba(50,90,100,.7)';
        ctx.fillStyle = 'rgba(220,240,250,.25)';
        ctx.lineWidth = Math.max(1, U * 0.003);
        ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.8)';
        ctx.beginPath(); ctx.arc(X(p.x) - r * 0.35, Y(p.y) - r * 0.35, r * 0.25, 0, Math.PI * 2); ctx.fill();
      } else if (p.type === 'pop') {
        ctx.globalAlpha = 1 - q;
        ctx.strokeStyle = dark ? 'rgba(220,235,245,.9)' : 'rgba(40,70,80,.7)';
        ctx.lineWidth = Math.max(1, U * 0.004);
        const r0 = U * (0.02 + q * 0.03), r1 = r0 + U * 0.02;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(X(p.x) + Math.cos(a) * r0, Y(p.y) + Math.sin(a) * r0);
          ctx.lineTo(X(p.x) + Math.cos(a) * r1, Y(p.y) + Math.sin(a) * r1);
          ctx.stroke();
        }
      } else if (p.type === 'cloud') {
        const pos = cloudAt(p, plan);
        if (!pos) continue;
        ctx.globalAlpha = Math.min(1, q / 0.12, (1 - q) / 0.2);
        const rise = q * 0.04;
        if (p.kind === 'sigh') drawSigh(ctx, X(pos.x - q * 0.12), Y(pos.y - rise), U, q, ink);
        else drawCloud(ctx, X(pos.x), Y(pos.y - rise), U * (pos.k ?? 1), p, ink, dark);
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // где висит облачко: над головой того, кто «говорит» (с учётом его idle-сдвига)
  function cloudAt(p, plan) {
    if (p.at) return p.at;
    const c = ctxCache;
    if (!c || !c.grown) return null;
    if (p.who === 'partner') {
      const P = c.partner;
      if (!P) return null;
      const o = plan?.partner?.offset ?? { x: 0, y: 0 };
      return { x: P.x + o.x + 0.12 * (P.k ?? 0.78), y: P.y + o.y + HEAD_TOP.adult * (P.k ?? 0.78) - 0.12, k: 0.9 };
    }
    const o = plan?.main?.offset ?? { x: 0, y: 0 };
    const s = plan?.main?.scale ?? 1;
    return { x: o.x - 0.18 * s, y: o.y + HEAD_TOP[c.stage] * s - 0.12, k: s };
  }

  return { update, userActivity, setBusy, current, play, signal, stop, draw };
}

// ---------------------------------------------------------------- рисование мелочей

function drawGnat(ctx, x, y, right, now, dark, k) {
  const s = Math.max(0.9, k * 1.6);
  const flap = Math.sin(now / 16);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = dark ? 'rgba(220,235,255,.35)' : 'rgba(255,255,255,.75)';
  ctx.strokeStyle = dark ? 'rgba(220,235,255,.5)' : 'rgba(29,38,22,.35)';
  ctx.lineWidth = 0.8;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 3.5, -3.5 - flap * 1.2, 3.8, 2.2 + flap * 0.8, side * 0.5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = dark ? '#d8dccb' : '#1d2616';
  ctx.beginPath(); ctx.ellipse(0, 0, 3.6, 2.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(right ? 3.6 : -3.6, -0.4, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawSnowflake(ctx, x, y, r, rot, dark) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = dark ? '#eef4fa' : '#6d8aa0';
  ctx.lineWidth = Math.max(1.2, r * 0.18);
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -r * 0.55); ctx.lineTo(r * 0.28, -r * 0.8); ctx.moveTo(0, -r * 0.55); ctx.lineTo(-r * 0.28, -r * 0.8); ctx.stroke();
  }
  ctx.restore();
}

function drawPetal(ctx, x, y, r, rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = '#f4c6d0';
  ctx.strokeStyle = 'rgba(29,38,22,.55)';
  ctx.lineWidth = Math.max(1, r * 0.08);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.bezierCurveTo(r * 0.9, -r * 0.6, r * 0.7, r * 0.7, 0, r);
  ctx.bezierCurveTo(-r * 0.7, r * 0.7, -r * 0.9, -r * 0.6, 0, -r);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.5)';
  ctx.beginPath(); ctx.ellipse(-r * 0.2, -r * 0.2, r * 0.18, r * 0.4, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// облачко-реплика с хвостиком-кружками вниз; kind: dots | ask | heart
function drawCloud(ctx, x, y, U, p, ink, dark) {
  const w = U * (p.kind === 'ask' ? 0.3 : 0.2), h = U * 0.12;
  ctx.save();
  ctx.fillStyle = dark ? 'rgba(236,240,228,.95)' : 'rgba(255,255,250,.96)';
  ctx.strokeStyle = 'rgba(29,38,22,.75)';
  ctx.lineWidth = Math.max(1, U * 0.0045);
  const bumps = [[-0.32, 0.05, 0.42], [0, -0.12, 0.5], [0.3, 0.04, 0.44], [0, 0.18, 0.42]];
  const shape = () => {
    for (const [bx, by, br] of bumps) {
      ctx.moveTo(x + bx * w + br * h, y + by * h);
      ctx.ellipse(x + bx * w, y + by * h, br * h * 1.25, br * h, 0, 0, Math.PI * 2);
    }
  };
  ctx.beginPath(); shape(); ctx.stroke();
  ctx.beginPath(); shape(); ctx.fill();
  // хвостик
  for (const [dx, dy, r] of [[0.12, 0.75, 0.13], [0.22, 1.05, 0.08]]) {
    ctx.beginPath(); ctx.arc(x + dx * w, y + dy * h, r * h, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#1d2616';
  if (p.kind === 'dots') {
    for (const k of [-1, 0, 1]) { ctx.beginPath(); ctx.arc(x + k * w * 0.2, y + h * 0.05, h * 0.09, 0, Math.PI * 2); ctx.fill(); }
  } else if (p.kind === 'ask') {
    ctx.font = `600 ${Math.round(h * 0.62)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.text ?? '?', x, y + h * 0.06);
  } else if (p.kind === 'heart') {
    const s = h * 0.32;
    ctx.beginPath();
    ctx.moveTo(x, y + s * 1.1);
    ctx.bezierCurveTo(x - s * 1.6, y, x - s * 0.9, y - s * 1.2, x, y - s * 0.4);
    ctx.bezierCurveTo(x + s * 0.9, y - s * 1.2, x + s * 1.6, y, x, y + s * 1.1);
    ctx.fillStyle = '#e0607a';
    ctx.fill();
    ctx.lineWidth = Math.max(1, U * 0.004);
    ctx.stroke();
  }
  ctx.restore();
}

// вздох: завиток-облачко изо рта
function drawSigh(ctx, x, y, U, q, ink) {
  ctx.save();
  ctx.strokeStyle = ink;
  ctx.globalAlpha *= 0.55;
  ctx.lineWidth = Math.max(1, U * 0.005);
  ctx.lineCap = 'round';
  const r = U * (0.025 + q * 0.02);
  ctx.beginPath();
  ctx.arc(x, y, r, 0.3, Math.PI * 1.6);
  ctx.arc(x - r * 1.3, y - r * 0.2, r * 0.7, 0, Math.PI * 1.5);
  ctx.stroke();
  ctx.restore();
}

// ---- v0.9: стрекоза, водомерка, рыбка, камешек (k — масштаб от размера лягушки)

function drawDragonfly(ctx, x, y, right, now, k) {
  const s = Math.max(0.9, k * 1.7);
  const flap = Math.sin(now / 22);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(right ? s : -s, s);
  ctx.fillStyle = 'rgba(200,230,245,.55)';
  ctx.strokeStyle = 'rgba(40,80,100,.45)';
  ctx.lineWidth = 0.7;
  for (const [wx, wy, a] of [[-1, -1, -0.35], [-1, 1, 0.35], [2, -1, -0.2], [2, 1, 0.2]]) {
    ctx.beginPath();
    ctx.ellipse(wx, wy * (3.6 + flap * 1.4), 6, 1.7, a * wy, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#2f7f9a';
  ctx.beginPath(); ctx.ellipse(-5, 0, 7.5, 1.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1f5c72';
  ctx.beginPath(); ctx.ellipse(2.5, 0, 2.6, 1.9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(5.2, 0, 1.9, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawStrider(ctx, x, y, right, now, dark, k) {
  const s = Math.max(0.9, k * 1.5);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(right ? s : -s, s);
  ctx.strokeStyle = dark ? 'rgba(220,230,210,.85)' : 'rgba(29,38,22,.8)';
  ctx.lineWidth = 0.8;
  ctx.lineCap = 'round';
  for (const [ax, bx, by] of [[2, 9, -3], [2, 9, 3], [0, -3, -6], [0, -3, 6], [-1, -10, -4], [-1, -10, 4]]) {
    ctx.beginPath(); ctx.moveTo(ax, 0); ctx.quadraticCurveTo((ax + bx) / 2, by * 1.4, bx, by); ctx.stroke();
    // ямки на воде под лапками
    ctx.save(); ctx.globalAlpha *= 0.35;
    ctx.beginPath(); ctx.ellipse(bx, by + 0.6, 1.4, 0.5, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = dark ? '#c9cfbc' : '#2d3324';
  ctx.beginPath(); ctx.ellipse(0, 0, 4.5, 1.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawFish(ctx, x, y, rot, right, k) {
  const s = Math.max(1, k * 2);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(right ? s : -s, s);
  ctx.fillStyle = '#e8894a';
  ctx.strokeStyle = 'rgba(29,38,22,.75)';
  ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-10, -3.5); ctx.lineTo(-10, 3.5); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, 0, 7, 3.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fbf1e2';
  ctx.beginPath(); ctx.ellipse(1, 1.4, 4, 1.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1d2616';
  ctx.beginPath(); ctx.arc(4.2, -0.8, 0.8, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawPebble(ctx, x, y, r, tone, dark) {
  const fill = ['#9a9a8c', '#b5ab95', '#8c99a1'][tone % 3];
  ctx.save();
  ctx.fillStyle = fill;
  ctx.strokeStyle = dark ? 'rgba(220,225,210,.8)' : 'rgba(29,38,22,.8)';
  ctx.lineWidth = Math.max(1, r * 0.12);
  ctx.beginPath(); ctx.ellipse(x, y, r * 1.25, r * 0.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.35)';
  ctx.beginPath(); ctx.ellipse(x - r * 0.4, y - r * 0.3, r * 0.4, r * 0.18, -0.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// ---- v0.9 занятия: мячик, тучка, укрытия для пряток

function drawBall(ctx, x, y, r, rot) {
  ctx.save();
  ctx.fillStyle = 'rgba(20,40,50,.18)';
  ctx.beginPath(); ctx.ellipse(x, y + r * 0.95, r * 0.9, r * 0.25, 0, 0, Math.PI * 2); ctx.fill();
  ctx.translate(x, y);
  ctx.rotate(rot);
  const seg = ['#e05a4f', '#fbf6e4', '#4a86c8', '#fbf6e4', '#f2c14e', '#fbf6e4'];
  seg.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, (i / 6) * Math.PI * 2, ((i + 1) / 6) * Math.PI * 2); ctx.closePath(); ctx.fill();
  });
  ctx.strokeStyle = '#1d2616';
  ctx.lineWidth = Math.max(1, r * 0.1);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.45)';
  ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.4, r * 0.3, r * 0.16, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawRainCloud(ctx, x, y, U, dark, snow = false) {
  ctx.save();
  ctx.fillStyle = snow ? (dark ? 'rgba(190,200,212,.92)' : 'rgba(222,230,238,.96)') : dark ? 'rgba(120,135,150,.92)' : 'rgba(150,165,180,.95)';
  ctx.strokeStyle = 'rgba(29,38,22,.55)';
  ctx.lineWidth = Math.max(1, U * 0.004);
  const bumps = [[-0.8, 0.05, 0.22], [-0.45, -0.1, 0.3], [0, -0.17, 0.36], [0.45, -0.08, 0.3], [0.8, 0.06, 0.22], [0, 0.08, 0.3]];
  const shape = () => { for (const [bx, by, br] of bumps) { ctx.moveTo(x + (bx + br) * U, y + by * U); ctx.ellipse(x + bx * U, y + by * U, br * U, br * U * 0.75, 0, 0, Math.PI * 2); } };
  ctx.beginPath(); shape(); ctx.stroke();
  ctx.beginPath(); shape(); ctx.fill();
  ctx.restore();
}

// укрытия для пряток; wob 0..1 — подрагивание (подсказка / не тут)
function drawHide(ctx, kind, x, y, U, wob, now, dark) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(now / 40) * 0.08 * wob);
  const ink = 'rgba(29,38,22,.85)';
  ctx.lineWidth = Math.max(1, U * 0.006);
  ctx.strokeStyle = ink;
  if (kind === 'reeds') {
    for (const [dx, h, a] of [[-0.12, 0.62, -0.12], [-0.04, 0.78, -0.04], [0.05, 0.7, 0.06], [0.13, 0.55, 0.14], [0.0, 0.5, 0.0]]) {
      ctx.fillStyle = dark ? '#4f6b3c' : '#6c8a4a';
      ctx.beginPath();
      ctx.moveTo(dx * U - 0.025 * U, 0);
      ctx.quadraticCurveTo((dx + a * 0.5) * U, -h * 0.5 * U, (dx + a) * U, -h * U);
      ctx.quadraticCurveTo((dx + a * 0.5) * U + 0.02 * U, -h * 0.5 * U, dx * U + 0.025 * U, 0);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#7a5636';
    ctx.beginPath(); ctx.ellipse(-0.04 * U, -0.66 * U, 0.025 * U, 0.08 * U, -0.05, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (kind === 'lilyHide') {
    ctx.fillStyle = dark ? '#4a6a3a' : '#6f9550';
    ctx.beginPath(); ctx.ellipse(0, 0, 0.28 * U, 0.1 * U, 0, 0.25, Math.PI * 2 - 0.25); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    // бутон кувшинки — за ним и сидит
    ctx.fillStyle = '#f2c6d2';
    for (const a of [-0.5, 0, 0.5]) { ctx.beginPath(); ctx.ellipse(a * 0.12 * U, -0.1 * U, 0.06 * U, 0.14 * U, a * 0.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = '#f6de9a';
    ctx.beginPath(); ctx.arc(0, -0.06 * U, 0.035 * U, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = dark ? '#6f746b' : '#9a9a8c';
    ctx.beginPath();
    ctx.moveTo(-0.3 * U, 0.02 * U);
    ctx.quadraticCurveTo(-0.28 * U, -0.3 * U, 0, -0.34 * U);
    ctx.quadraticCurveTo(0.3 * U, -0.3 * U, 0.32 * U, 0.02 * U);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.25)';
    ctx.beginPath(); ctx.ellipse(-0.1 * U, -0.22 * U, 0.08 * U, 0.03 * U, -0.3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
