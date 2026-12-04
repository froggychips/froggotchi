// Кваканье без звуковых файлов: синтез через WebAudio.
// Слог «кв-а» = короткий шумовой щелчок («к») + пила с падающей частотой
// через два форманта и быстрым дрожанием громкости (лягушачья «трель»).

let ctx = null; // один AudioContext на страницу

function audio() {
  if (!ctx) {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  return ctx;
}

async function soundOn() {
  try {
    const { settings } = await chrome.storage.sync.get('settings');
    return settings?.sound === true;
  } catch {
    return false;
  }
}

let noiseBuf = null;
function noise(ac) {
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.2), ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ac.createBufferSource();
  src.buffer = noiseBuf;
  return src;
}

// Один слог. t — время начала, o — параметры вариации.
function kwa(ac, out, t, o) {
  const { f0 = 340, f1 = 210, dur = 0.22, gain = 0.5, trill = 34, bright = 1 } = o;

  // «к»: щелчок полосового шума
  const n = noise(ac);
  const nf = ac.createBiquadFilter();
  nf.type = 'bandpass'; nf.frequency.value = 2400 * bright; nf.Q.value = 1.2;
  const ng = ac.createGain();
  ng.gain.setValueAtTime(0, t);
  ng.gain.linearRampToValueAtTime(gain * 0.35, t + 0.004);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
  n.connect(nf).connect(ng).connect(out);
  n.start(t); n.stop(t + 0.05);

  // «ва»: пила с понижением частоты
  const s = t + 0.018;
  const osc = ac.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(f0, s);
  osc.frequency.exponentialRampToValueAtTime(f1, s + dur);

  // форманты «а»/«в»: первый уезжает вверх (в → а)
  const fa = ac.createBiquadFilter();
  fa.type = 'bandpass'; fa.Q.value = 4;
  fa.frequency.setValueAtTime(500 * bright, s);
  fa.frequency.linearRampToValueAtTime(850 * bright, s + dur * 0.5);
  const fb = ac.createBiquadFilter();
  fb.type = 'bandpass'; fb.Q.value = 6; fb.frequency.value = 1350 * bright;
  const fbg = ac.createGain(); fbg.gain.value = 0.45;

  // огибающая + трель
  const env = ac.createGain();
  env.gain.setValueAtTime(0, s);
  env.gain.linearRampToValueAtTime(gain, s + 0.02);
  env.gain.setValueAtTime(gain, s + dur * 0.55);
  env.gain.exponentialRampToValueAtTime(0.001, s + dur);
  const am = ac.createGain(); am.gain.value = 0.7;
  const lfo = ac.createOscillator(); lfo.frequency.value = trill;
  const lfoDepth = ac.createGain(); lfoDepth.gain.value = 0.3;
  lfo.connect(lfoDepth).connect(am.gain);

  osc.connect(fa).connect(am);
  osc.connect(fb).connect(fbg).connect(am);
  am.connect(env).connect(out);
  osc.start(s); osc.stop(s + dur + 0.02);
  lfo.start(s); lfo.stop(s + dur + 0.02);
  return s + dur;
}

// «Чмок»: синус, резко падающий вниз, — язык ловит муху.
function smack(ac, out, t) {
  const osc = ac.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(1100, t);
  osc.frequency.exponentialRampToValueAtTime(140, t + 0.05);
  const g = ac.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.6, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
  osc.connect(g).connect(out);
  osc.start(t); osc.stop(t + 0.08);
  return t + 0.07;
}

export async function croak(kind = 'pet') {
  if (!(await soundOn())) return;
  const ac = audio();
  if (!ac) return;
  // без жеста пользователя resume может так и не случиться — не ждём, просто просим
  if (ac.state === 'suspended') ac.resume().catch(() => {});

  // общая громкость скромная + лёгкая вариативность высоты
  const out = ac.createGain();
  out.gain.value = 0.14;
  out.connect(ac.destination);
  const k = 0.94 + Math.random() * 0.12;
  let t = ac.currentTime + 0.02;

  if (kind === 'fly') {
    t = smack(ac, out, t) + 0.06;
    kwa(ac, out, t, { f0: 380 * k, f1: 240 * k, dur: 0.15, gain: 0.5, trill: 40 });
  } else if (kind === 'eat') {
    // довольное: второй слог выше и тянется
    t = kwa(ac, out, t, { f0: 330 * k, f1: 220 * k, dur: 0.18, gain: 0.5 }) + 0.07;
    kwa(ac, out, t, { f0: 400 * k, f1: 250 * k, dur: 0.32, gain: 0.55, trill: 28 });
  } else {
    // pet: мягкое, ниже и темнее
    t = kwa(ac, out, t, { f0: 290 * k, f1: 200 * k, dur: 0.2, gain: 0.35, trill: 26, bright: 0.8 }) + 0.09;
    kwa(ac, out, t, { f0: 260 * k, f1: 170 * k, dur: 0.26, gain: 0.3, trill: 24, bright: 0.75 });
  }
}
