// Offline synthesis into Float32Array: every sound is a sum of "layers" (noise or oscillator
// with a pitch sweep, an envelope and filters). Rendering once and replaying buffers is cheap.

const TAU = Math.PI * 2;

export function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

const oscillators = {
  sine: (p) => Math.sin(TAU * p),
  saw: (p) => 2 * p - 1,
  square: (p) => (p < 0.5 ? 1 : -1),
  tri: (p) => 1 - 4 * Math.abs(p - 0.5),
};

/** RBJ biquad applied in place. type: 'lp' | 'hp' | 'bp'. freq may be a function of time. */
export function filter(data, rate, type, freq, q = 0.707) {
  let x1 = 0; let x2 = 0; let y1 = 0; let y2 = 0;
  let b0 = 0; let b1 = 0; let b2 = 0; let a1 = 0; let a2 = 0;
  const sweeping = typeof freq === 'function';
  for (let i = 0; i < data.length; i++) {
    if (i === 0 || (sweeping && i % 32 === 0)) {
      const f = Math.min(rate * 0.45, Math.max(10, sweeping ? freq(i / rate) : freq));
      const w = (TAU * f) / rate;
      const cos = Math.cos(w);
      const alpha = Math.sin(w) / (2 * q);
      const a0 = 1 + alpha;
      if (type === 'lp') [b0, b1, b2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
      else if (type === 'hp') [b0, b1, b2] = [(1 + cos) / 2, -1 - cos, (1 + cos) / 2];
      else [b0, b1, b2] = [alpha, 0, -alpha];
      b0 /= a0; b1 /= a0; b2 /= a0;
      a1 = (-2 * cos) / a0;
      a2 = (1 - alpha) / a0;
    }
    const x = data[i];
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    data[i] = y;
  }
  return data;
}

/**
 * One layer: { at, dur, gain, wave: 'noise'|'sine'|'saw'|'square'|'tri', f: Hz | [from, to],
 * attack, decay (exponential time constant), hp, lp, bp: [freq, q], vib: [rate, depth],
 * am: [rate, depth], drive }.
 */
function renderLayer(layer, rate, random) {
  const { wave = 'noise', f = 440, dur = 0.2, gain = 1, attack = 0.002, decay = dur / 3, vib, am, drive } = layer;
  const n = Math.max(1, Math.floor(dur * rate));
  const out = new Float32Array(n);
  const [from, to] = Array.isArray(f) ? f : [f, f];
  const ratio = to / from;
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    if (wave === 'noise') {
      out[i] = random() * 2 - 1;
    } else {
      let freq = from * ratio ** (t / dur);
      if (vib) freq *= 1 + vib[1] * Math.sin(TAU * vib[0] * t);
      phase = (phase + freq / rate) % 1;
      out[i] = oscillators[wave](phase);
    }
  }
  if (layer.hp) filter(out, rate, 'hp', layer.hp);
  if (layer.lp) filter(out, rate, 'lp', layer.lp);
  if (layer.bp) {
    const [freq, q] = layer.bp;
    filter(out, rate, 'bp', Array.isArray(freq) ? (t) => freq[0] * (freq[1] / freq[0]) ** (t / dur) : freq, q);
  }
  const release = Math.min(0.02, dur / 4);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    let env = t < attack ? t / attack : Math.exp(-(t - attack) / decay);
    if (t > dur - release) env *= (dur - t) / release;
    if (am) env *= 1 - am[1] * (0.5 + 0.5 * Math.sin(TAU * am[0] * t));
    let v = out[i] * env;
    if (drive) v = Math.tanh(v * drive);
    out[i] = v * gain;
  }
  return out;
}

/** Scales the data in place so its absolute peak equals `peak`. */
export function normalize(data, peak) {
  let max = 0;
  for (const v of data) max = Math.max(max, Math.abs(v));
  if (max > 0) {
    const k = peak / max;
    for (let i = 0; i < data.length; i++) data[i] *= k;
  }
  return data;
}

export function render(layers, rate, { peak = 0.8, seed = 1 } = {}) {
  const random = seeded(seed);
  const length = Math.max(...layers.map((l) => Math.floor(((l.at ?? 0) + (l.dur ?? 0.2)) * rate)));
  const out = new Float32Array(length);
  for (const layer of layers) {
    const data = renderLayer(layer, rate, random);
    const start = Math.floor((layer.at ?? 0) * rate);
    for (let i = 0; i < data.length && start + i < length; i++) out[start + i] += data[i];
  }
  return normalize(out, peak);
}

/** Turns a signal into a seamless loop by crossfading its tail into its head. */
export function seamless(data, rate, fade = 0.5) {
  const n = Math.floor(fade * rate);
  const out = data.slice(0, data.length - n);
  for (let i = 0; i < n; i++) {
    const k = i / n;
    out[i] = data[i] * Math.sqrt(k) + data[data.length - n + i] * Math.sqrt(1 - k);
  }
  return out;
}
