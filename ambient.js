// Тихий фон пруда без звуковых файлов: синтез через WebAudio.
// Три фона: дождь (розовый/коричневый шум + редкие капли), лягушачий хор
// (трели вдалеке через сгенерированный реверб, ночью — сверчки) и ветер
// (полосовой шум с медленной модуляцией и редкими порывами).
//
// API:
//   startAmbient(kind, volume?) — kind: 'rain'|'chorus'|'wind' ('auto' → по времени,
//     'off' → stopAmbient). Тот же kind повторно — no-op (только громкость, если передана).
//     Другой kind — кроссфейд 1.5 с. Возвращает Promise<boolean>: контекст запущен или нет
//     (resume без жеста пользователя ждём не дольше ~0.8 с).
//   stopAmbient(fade = 0.5) — плавно гасит и освобождает узлы, контекст усыпляет.
//   setAmbientVolume(v) — 0..1, плавно.
//   resolveAuto(state, now) — правило 'auto': фокус → rain, 19–06 → chorus, иначе wind.

const FADE_IN = 1.5;      // с
const FADE_OUT = 0.5;     // с, по умолчанию для stop
const MAX_GAIN = 0.32;    // громкость 1.0 = это усиление мастера: фон должен быть тихим
const HORIZON = 1.5;      // на сколько секунд вперёд расписываем случайные события
const TICK_MS = 250;      // как часто доливаем расписание

let ctx = null;           // один AudioContext на страницу
let master = null;        // мастер-громкость
let current = null;       // { kind, layer, gain }
let volume = 0.4;
let timer = null;
let sleepTimer = null;

const clamp01 = (v) => Math.min(1, Math.max(0, Number(v) || 0));
const rnd = (a, b) => a + Math.random() * (b - a);

function audio() {
  if (!ctx) {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = volume * MAX_GAIN;
    master.connect(ctx.destination);
  }
  return ctx;
}

// ---------- правило auto ----------

export function resolveAuto(state, now = Date.now()) {
  const ts = now instanceof Date ? now.getTime() : Number(now) || Date.now();
  if (state?.focusUntil && state.focusUntil > ts) return 'rain';
  const h = new Date(ts).getHours();
  if (h >= 19 || h < 6) return 'chorus';
  return 'wind';
}

// ---------- буферы шума (кэш на контекст) ----------

const bufCache = new WeakMap();

// Петля без шва: хвост вмешиваем в начало и обрезаем, конец переходит в начало плавно.
function seamless(d, fade) {
  const n = d.length - fade;
  for (let i = 0; i < fade; i++) {
    const w = i / fade;
    d[i] = d[i] * w + d[n + i] * (1 - w);
  }
  return n;
}

function noiseBuffers(ac) {
  let b = bufCache.get(ac);
  if (b) return b;
  const sr = ac.sampleRate;
  const len = Math.floor(sr * 4);
  const fade = Math.floor(sr * 0.1);
  const pink = ac.createBuffer(2, len - fade, sr);
  const brown = ac.createBuffer(2, len - fade, sr);
  const white = ac.createBuffer(1, Math.floor(sr * 0.25), sr);
  const tmp = new Float32Array(len);
  for (let ch = 0; ch < 2; ch++) {
    // розовый: фильтр Пола Келлета
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;    b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;    b5 = -0.7616 * b5 - w * 0.016898;
      tmp[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    pink.copyToChannel(tmp.subarray(0, seamless(tmp, fade)), ch);
    // коричневый: «протекающий» интегратор
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      tmp[i] = last * 3.5;
    }
    brown.copyToChannel(tmp.subarray(0, seamless(tmp, fade)), ch);
  }
  const wd = white.getChannelData(0);
  for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;
  b = { pink, brown, white };
  bufCache.set(ac, b);
  return b;
}

function loop(ac, buffer) {
  const s = ac.createBufferSource();
  s.buffer = buffer;
  s.loop = true;
  s.loopStart = 0;
  s.loopEnd = buffer.duration;
  return s;
}

// Реверб: стерео-шум с экспоненциальным затуханием и мягким «предэхо».
function impulse(ac, seconds = 2.6, decay = 2.8) {
  const sr = ac.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ac.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      lp = lp * 0.6 + (Math.random() * 2 - 1) * 0.4; // приглушить верх хвоста
      const attack = Math.min(1, i / (sr * 0.012));
      d[i] = lp * attack * Math.pow(1 - t, decay);
    }
  }
  return buf;
}

function panner(ac, pan) {
  if (ac.createStereoPanner) {
    const p = ac.createStereoPanner();
    p.pan.value = pan;
    return p;
  }
  return ac.createGain();
}

// ---------- слои ----------
// Каждый слой: build(ac, out, opts) → { pump(until), stop(at) }.
// pump расписывает случайные события до момента until (время контекста);
// stop(at) останавливает источники в момент at и отцепляет узлы чуть позже.

function makeLayer(ac) {
  const sources = [];
  const nodes = [];
  return {
    src(s) { sources.push(s); return s; },
    node(n) { nodes.push(n); return n; },
    stopAll(at) {
      for (const s of sources) { try { s.stop(at); } catch { /* уже остановлен */ } }
      const ms = Math.max(0, (at - ac.currentTime) * 1000) + 100;
      setTimeout(() => {
        for (const n of nodes) { try { n.disconnect(); } catch { /* */ } }
        for (const s of sources) { try { s.disconnect(); } catch { /* */ } }
        sources.length = 0; nodes.length = 0;
      }, ms);
    },
  };
}

// Разовые события (капли, трели, сверчки) отцепляются сами после окончания.
function oneShot(src, stopAt, ...chain) {
  src.stop(stopAt);
  src.onended = () => { for (const n of [src, ...chain]) { try { n.disconnect(); } catch { /* */ } } };
}

function buildRain(ac, out) {
  const L = makeLayer(ac);
  const { pink, brown, white } = noiseBuffers(ac);
  const t0 = ac.currentTime;

  // шелест: розовый шум, срезаем низ и самый верх
  const p = L.src(loop(ac, pink));
  p.start(t0, Math.random() * pink.duration);
  const hp = L.node(ac.createBiquadFilter()); hp.type = 'highpass'; hp.frequency.value = 450;
  const lp = L.node(ac.createBiquadFilter()); lp.type = 'lowpass'; lp.frequency.value = 5200;
  const pg = L.node(ac.createGain()); pg.gain.value = 0.55;
  p.connect(hp).connect(lp).connect(pg).connect(out);

  // гул: коричневый шум, только низ
  const b = L.src(loop(ac, brown));
  b.start(t0, Math.random() * brown.duration);
  const blp = L.node(ac.createBiquadFilter()); blp.type = 'lowpass'; blp.frequency.value = 320;
  const bg = L.node(ac.createGain()); bg.gain.value = 0.5;
  b.connect(blp).connect(bg).connect(out);

  // медленное «дыхание» интенсивности
  const lfo = L.src(ac.createOscillator()); lfo.frequency.value = 0.05;
  const lfoD = L.node(ac.createGain()); lfoD.gain.value = 0.12;
  lfo.connect(lfoD).connect(pg.gain);
  lfo.start(t0);

  let next = t0 + rnd(0.1, 0.5);
  function drop(t) {
    // «плинк»: синус с падающей высотой + щелчок шума
    const f = rnd(1500, 4200);
    const amp = rnd(0.05, 0.22);
    const pan = panner(ac, rnd(-0.8, 0.8));
    pan.connect(out);
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * rnd(0.45, 0.7), t + 0.03);
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0005, t + rnd(0.02, 0.045));
    o.connect(g).connect(pan);
    o.start(t); oneShot(o, t + 0.06, g);

    const n = ac.createBufferSource(); n.buffer = white;
    const nf = ac.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = f * 1.6; nf.Q.value = 2;
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0, t);
    ng.gain.linearRampToValueAtTime(amp * 0.6, t + 0.001);
    ng.gain.exponentialRampToValueAtTime(0.0005, t + 0.012);
    n.connect(nf).connect(ng).connect(pan);
    n.start(t, Math.random() * 0.2); oneShot(n, t + 0.02, nf, ng);
    setTimeout(() => { try { pan.disconnect(); } catch { /* */ } }, Math.max(0, (t - ac.currentTime) * 1000) + 300);
  }
  return {
    pump(until) {
      while (next < until) {
        drop(next);
        next += -Math.log(1 - Math.random()) / 3.5; // ~3.5 капли в секунду, пуассоновски
      }
    },
    stop(at) { L.stopAll(at); },
  };
}

function buildWind(ac, out) {
  const L = makeLayer(ac);
  const { pink } = noiseBuffers(ac);
  const t0 = ac.currentTime;
  const base = 520;

  const src = L.src(loop(ac, pink));
  src.start(t0, Math.random() * pink.duration);
  const bp = L.node(ac.createBiquadFilter()); bp.type = 'bandpass'; bp.Q.value = 1.4;
  bp.frequency.value = base;
  const bp2 = L.node(ac.createBiquadFilter()); bp2.type = 'bandpass'; bp2.Q.value = 6;
  bp2.frequency.value = base * 2.1; // тонкий «свист» поверх
  const g2 = L.node(ac.createGain()); g2.gain.value = 0.18;
  const amp = L.node(ac.createGain()); amp.gain.value = 1.4;
  const gust = L.node(ac.createGain()); gust.gain.value = 1;
  src.connect(bp).connect(amp);
  src.connect(bp2).connect(g2).connect(amp);
  amp.connect(gust).connect(out);

  // LFO частоты и громкости — медленные, не кратные
  const fl = L.src(ac.createOscillator()); fl.frequency.value = 0.067;
  const fd = L.node(ac.createGain()); fd.gain.value = 220;
  fl.connect(fd); fd.connect(bp.frequency); fd.connect(bp2.frequency);
  const al = L.src(ac.createOscillator()); al.frequency.value = 0.113;
  const ad = L.node(ac.createGain()); ad.gain.value = 0.5;
  al.connect(ad).connect(amp.gain);
  fl.start(t0); al.start(t0);

  let next = t0 + rnd(5, 12);
  return {
    pump(until) {
      while (next < until) {
        const t = next, up = rnd(1, 2), hold = rnd(0.5, 1.5), down = rnd(2, 4);
        const k = rnd(1.4, 2);
        gust.gain.setTargetAtTime(k, t, up / 3);
        gust.gain.setTargetAtTime(1, t + up + hold, down / 3);
        bp.frequency.setTargetAtTime(base * rnd(1.3, 1.7), t, up / 3);
        bp.frequency.setTargetAtTime(base, t + up + hold, down / 3);
        next = t + up + hold + down + rnd(6, 16);
      }
    },
    stop(at) { L.stopAll(at); },
  };
}

function buildChorus(ac, dest, { now = Date.now() } = {}) {
  const L = makeLayer(ac);
  const t0 = ac.currentTime;
  // трели узкополосные и прерывистые — подтягиваем к уровню шумовых фонов
  const out = L.node(ac.createGain()); out.gain.value = 9;
  out.connect(dest);

  // общий реверб: сухое тихо, мокрое — основная часть (лягушки вдалеке)
  const conv = L.node(ac.createConvolver());
  conv.buffer = impulse(ac);
  const wet = L.node(ac.createGain()); wet.gain.value = 0.9;
  conv.connect(wet).connect(out);
  const dry = L.node(ac.createGain()); dry.gain.value = 1;
  dry.connect(out);

  const n = 3 + Math.floor(Math.random() * 4); // 3–6 голосов
  const voices = [];
  for (let i = 0; i < n; i++) {
    const far = rnd(0.2, 1); // 0 — рядом, 1 — далеко
    const v = {
      f: rnd(380, 950) * (i % 2 ? 1 : 0.7), // разные «породы»
      rate: rnd(14, 30),                    // частота пульсов трели
      gain: 0.32 * (1 - far * 0.7),
      cutoff: 5200 - far * 3800,
      next: t0 + rnd(0.3, 4),
      bus: L.node(ac.createGain()),
    };
    const lp = L.node(ac.createBiquadFilter()); lp.type = 'lowpass'; lp.frequency.value = v.cutoff;
    const pan = L.node(panner(ac, rnd(-0.9, 0.9)));
    const send = L.node(ac.createGain()); send.gain.value = 0.35 + far * 0.6;
    const d = L.node(ac.createGain()); d.gain.value = 1 - far * 0.75;
    v.bus.connect(lp).connect(pan);
    pan.connect(d).connect(dry);
    pan.connect(send).connect(conv);
    voices.push(v);
  }

  function trill(v, t) {
    const pulses = 6 + Math.floor(Math.random() * 16);
    const period = 1 / (v.rate * rnd(0.9, 1.1));
    const on = period * 0.55;
    const f = v.f * rnd(0.97, 1.03);
    const o = ac.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f * 0.94, t);
    o.frequency.linearRampToValueAtTime(f, t + pulses * period * 0.3);
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3; bp.frequency.value = f * 2.2;
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t);
    for (let k = 0; k < pulses; k++) {
      const tk = t + k * period;
      const swell = Math.sin(Math.PI * (k + 0.5) / pulses) * 0.6 + 0.4; // трель нарастает и спадает
      g.gain.setValueAtTime(0, tk);
      g.gain.linearRampToValueAtTime(v.gain * swell, tk + on * 0.3);
      g.gain.linearRampToValueAtTime(0, tk + on);
    }
    o.connect(bp).connect(g).connect(v.bus);
    const end = t + pulses * period;
    o.start(t); oneShot(o, end + 0.02, bp, g);
    return end;
  }

  // сверчки — только вечером/ночью, совсем тихо
  const h = new Date(now instanceof Date ? now.getTime() : now).getHours();
  const crickets = [];
  if (h >= 21 || h < 5) {
    const cb = L.node(ac.createGain()); cb.gain.value = 0.035;
    cb.connect(dry); cb.connect(conv);
    for (let i = 0; i < 2; i++) {
      const pan = L.node(panner(ac, i ? 0.6 : -0.5));
      pan.connect(cb);
      crickets.push({ f: rnd(4200, 4900), pan, period: rnd(0.55, 0.9), next: t0 + rnd(0.2, 1) });
    }
  }
  function chirp(c, t) {
    const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = c.f;
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t);
    for (let k = 0; k < 3; k++) {
      const tk = t + k * 0.03;
      g.gain.setValueAtTime(0, tk);
      g.gain.linearRampToValueAtTime(1, tk + 0.005);
      g.gain.linearRampToValueAtTime(0, tk + 0.016);
    }
    o.connect(g).connect(c.pan);
    o.start(t); oneShot(o, t + 0.11, g);
  }

  return {
    pump(until) {
      for (const v of voices) {
        while (v.next < until) {
          const end = trill(v, v.next);
          // иногда отвечает сразу, чаще — пауза
          v.next = end + (Math.random() < 0.3 ? rnd(0.15, 0.5) : rnd(1.5, 6));
        }
      }
      for (const c of crickets) {
        while (c.next < until) {
          chirp(c, c.next);
          // сверчок поёт сериями с редкими паузами
          c.next += c.period * rnd(0.95, 1.05) + (Math.random() < 0.08 ? rnd(2, 5) : 0);
        }
      }
    },
    stop(at) { L.stopAll(at); },
  };
}

const BUILDERS = { rain: buildRain, chorus: buildChorus, wind: buildWind };

// ---------- управление ----------

function ramp(param, to, dur) {
  const t = ctx.currentTime;
  if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t);
  else { const v = param.value; param.cancelScheduledValues(t); param.setValueAtTime(v, t); }
  param.linearRampToValueAtTime(to, t + Math.max(0.01, dur));
}

function retire(entry, fade) {
  ramp(entry.gain.gain, 0, fade);
  const at = ctx.currentTime + fade + 0.05;
  entry.layer.stop(at);
  setTimeout(() => { try { entry.gain.disconnect(); } catch { /* */ } }, (fade + 0.3) * 1000);
}

const tick = () => current?.layer.pump(ctx.currentTime + HORIZON);

function wake(ac) {
  clearTimeout(sleepTimer); sleepTimer = null;
  if (ac.state !== 'suspended') return Promise.resolve(true);
  // без жеста пользователя resume может не случиться никогда — ждём недолго
  return Promise.race([
    ac.resume().then(() => true, () => false),
    new Promise((r) => setTimeout(() => r(false), 800)),
  ]).then((ok) => ok || ac.state === 'running');
}

export function startAmbient(kind, vol) {
  if (kind === 'off' || !kind) { stopAmbient(); return Promise.resolve(false); }
  if (kind === 'auto') kind = resolveAuto(null);
  if (!BUILDERS[kind]) return Promise.resolve(false);
  const ac = audio();
  if (!ac) return Promise.resolve(false);
  if (vol !== undefined) setAmbientVolume(vol);
  if (current?.kind === kind) return wake(ac);

  const woke = wake(ac);
  if (current) retire(current, FADE_IN); // смена фона — кроссфейд той же длины
  const gain = ac.createGain();
  gain.gain.value = 0;
  gain.connect(master);
  const layer = BUILDERS[kind](ac, gain, { now: Date.now() });
  current = { kind, layer, gain };
  ramp(gain.gain, 1, FADE_IN);
  tick();
  if (!timer) timer = setInterval(tick, TICK_MS);
  return woke;
}

export function stopAmbient(fade = FADE_OUT) {
  if (!ctx || !current) return;
  const f = Math.max(0.02, Number(fade) || 0);
  retire(current, f);
  current = null;
  clearInterval(timer); timer = null;
  // когда всё стихло — усыпить контекст, чтобы не жёг CPU
  clearTimeout(sleepTimer);
  sleepTimer = setTimeout(() => {
    sleepTimer = null;
    if (!current && ctx.state === 'running') ctx.suspend().catch(() => {});
  }, (f + 0.4) * 1000);
}

export function setAmbientVolume(v) {
  volume = clamp01(v);
  if (ctx && master) ramp(master.gain, volume * MAX_GAIN, 0.2);
}

export const getAmbientKind = () => current?.kind ?? null;

// Для тестов: построить слой в чужом (например, Offline) контексте и расписать до `until`.
// Громкость применяется так же, как мастер в живом режиме.
export function _buildAmbientForTest(ac, out, kind, { until = 5, now = Date.now(), vol = 0.4 } = {}) {
  const g = ac.createGain();
  g.gain.value = clamp01(vol) * MAX_GAIN;
  g.connect(out);
  const layer = BUILDERS[kind](ac, g, { now });
  layer.pump(until);
  return layer;
}
