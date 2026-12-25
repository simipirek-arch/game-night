// Recipes for every sound in the game.
import { WEAPONS } from '../../shared/defs.js';
import { render, filter, normalize, seamless, seeded } from './synth.js';

/**
 * Gunshot = crack (bright noise burst) + body (low sweeping tone) + tail (dark noise decay).
 * [crackHz, crackDur, bodyFrom, bodyTo, bodyDur, tailHz, tailDur, loudness, extra layers]
 */
const SHOTS = {
  pistol: [2600, 0.04, 260, 80, 0.09, 1400, 0.22, 0.6],
  deagle: [1800, 0.07, 190, 45, 0.18, 900, 0.5, 0.85],
  revolver: [2200, 0.06, 220, 55, 0.16, 1100, 0.6, 0.85, [{ wave: 'sine', f: 2900, dur: 0.25, gain: 0.12 }]],
  autopistol: [3400, 0.025, 330, 130, 0.05, 2000, 0.1, 0.5],
  smg: [2900, 0.03, 240, 100, 0.06, 1600, 0.13, 0.5],
  uzi: [2400, 0.035, 200, 85, 0.07, 1250, 0.15, 0.55],
  double: [1100, 0.11, 150, 32, 0.26, 700, 0.75, 0.95],
  pump: [1300, 0.09, 165, 38, 0.22, 800, 0.55, 0.9, [
    { at: 0.3, bp: [1500, 3], dur: 0.07, gain: 0.3 }, { at: 0.42, bp: [1100, 3], dur: 0.08, gain: 0.3 }]],
  autoshot: [1500, 0.07, 175, 48, 0.16, 950, 0.34, 0.8],
  ak: [2100, 0.05, 210, 60, 0.12, 1050, 0.34, 0.75],
  m4: [1500, 0.03, 180, 90, 0.05, 900, 0.07, 0.25], // silenced
  burst: [2700, 0.045, 250, 75, 0.1, 1500, 0.26, 0.7],
  hunting: [1900, 0.08, 170, 36, 0.24, 850, 1.0, 0.9, [
    { at: 0.55, bp: [1800, 4], dur: 0.06, gain: 0.2 }, { at: 0.75, bp: [1300, 4], dur: 0.07, gain: 0.2 }]],
  awp: [1400, 0.12, 130, 24, 0.42, 650, 1.4, 1.0],
  dmr: [2300, 0.06, 200, 50, 0.16, 1200, 0.65, 0.8],
  minigun: [2000, 0.022, 160, 80, 0.045, 1100, 0.08, 0.55],
  lmg: [1600, 0.05, 140, 48, 0.13, 850, 0.3, 0.8],
  ducknade: [700, 0.05, 300, 70, 0.2, 500, 0.3, 0.7, [
    { wave: 'saw', f: [620, 340], dur: 0.17, at: 0.05, bp: [1100, 2], gain: 0.7, decay: 0.2 }]],
  lever: [2000, 0.07, 185, 42, 0.2, 950, 0.7, 0.85, [{ at: 0.24, bp: [1700, 4], dur: 0.06, gain: 0.25 }]],
  tommy: [2300, 0.04, 195, 70, 0.08, 1200, 0.2, 0.6],
  musket: [1000, 0.14, 120, 26, 0.38, 600, 1.2, 1.0],
  flamer: [900, 0.05, 90, 60, 0.12, 700, 0.16, 0.35],
  harpoon: [1200, 0.05, 240, 60, 0.18, 800, 0.3, 0.6],
  netgun: [900, 0.06, 260, 80, 0.16, 700, 0.25, 0.55],
};

/** Weapons whose sound is not a gunshot: crossbow, energy gun and everything thrown by hand. */
const swish = (from, to, dur) => ({ bp: [[from, to], 1.6], dur, gain: 0.8, attack: dur * 0.4, decay: dur });
const SPECIAL_SHOTS = {
  crossbow: { peak: 0.3, layers: [
    { wave: 'tri', f: [190, 120], dur: 0.14, vib: [55, 0.12], gain: 0.9 }, { hp: 3000, dur: 0.03, gain: 0.4 }, swish(1800, 600, 0.16)] },
  railgun: { peak: 0.9, layers: [
    { wave: 'saw', f: [2400, 90], dur: 0.5, gain: 0.7, drive: 2.5, decay: 0.2 }, { wave: 'sine', f: [120, 35], dur: 0.6, gain: 1 },
    { hp: 4000, dur: 0.35, am: [70, 1], gain: 0.6 }, { wave: 'square', f: [3600, 900], dur: 0.25, gain: 0.15 }] },
  dynamite: { peak: 0.5, layers: [swish(300, 1300, 0.28), { hp: 5000, at: 0.05, dur: 0.6, am: [37, 0.9], gain: 0.5, decay: 0.4 }] },
  egg: { peak: 0.45, layers: [swish(600, 2200, 0.2), { wave: 'sine', f: [900, 1700], dur: 0.12, at: 0.02, gain: 0.3 }] },
  mine: { peak: 0.45, layers: [swish(200, 600, 0.25), { wave: 'sine', f: [160, 60], at: 0.18, dur: 0.18, gain: 1 }, { lp: 700, at: 0.2, dur: 0.15, gain: 0.8 }] },
  c4: { peak: 0.45, layers: [swish(350, 900, 0.22), { wave: 'square', f: 1760, at: 0.24, dur: 0.07, gain: 0.3, decay: 0.2 }, { wave: 'square', f: 2350, at: 0.34, dur: 0.07, gain: 0.3, decay: 0.2 }] },
};

function shot(id, rate, seed) {
  const special = SPECIAL_SHOTS[id];
  if (special) return render(special.layers, rate, { peak: special.peak, seed });
  const [crack, crackDur, from, to, bodyDur, tailHz, tailDur, loud, extra = []] = SHOTS[id] ?? SHOTS.pistol;
  const silent = WEAPONS[id].silent;
  return render([
    silent ? { bp: [crack, 1.2], dur: crackDur, gain: 0.7 } : { hp: crack * 0.6, lp: crack * 4, dur: crackDur, gain: 1, drive: 2.5, attack: 0.0005 },
    { wave: 'sine', f: [from, to], dur: bodyDur, gain: 0.9, drive: 1.5 },
    { lp: tailHz, at: 0.008, dur: tailDur, gain: 0.55, attack: 0.006 },
    ...extra,
  ], rate, { peak: loud * 0.92, seed });
}

/** A duck voice: buzzy saw through two moving formants. */
function quackLayers(at, pitch, dur, gain = 1) {
  const voice = { wave: 'saw', f: [pitch * 1.25, pitch * 0.75], dur, at, attack: 0.012, decay: dur * 0.8, drive: 3, vib: [31, 0.05] };
  return [
    { ...voice, bp: [[pitch * 2.6, pitch * 4.2], 4], gain },
    { ...voice, bp: [[pitch * 7, pitch * 5], 6], gain: gain * 0.6 },
  ];
}

// Each variant is a little joke of its own.
const QUACKS = [
  quackLayers(0, 330, 0.24),
  [...quackLayers(0, 360, 0.13), ...quackLayers(0.17, 320, 0.13), ...quackLayers(0.34, 270, 0.3)],
  quackLayers(0, 210, 0.55), // the old drake
  [...quackLayers(0, 620, 0.09), ...quackLayers(0.12, 680, 0.09), ...quackLayers(0.24, 760, 0.09), ...quackLayers(0.36, 850, 0.16)], // panic
  [...quackLayers(0, 300, 0.12), { wave: 'saw', f: [400, 900], at: 0.14, dur: 0.3, bp: [1500, 3], vib: [12, 0.09], drive: 2, gain: 0.8, decay: 0.4 }], // "qua-eee?"
];

const tone = (f, at, dur, gain = 1, wave = 'tri') => ({ wave, f, at, dur, gain, decay: dur * 0.6, attack: 0.006 });
const thud = (from, to, dur, gain = 1) => ({ wave: 'sine', f: [from, to], dur, gain });
const clickAt = (at, freq, gain = 1) => ({ at, bp: [freq, 3], dur: 0.04, gain, attack: 0.0005 });

/** name -> [variants: layer lists], peak */
const EFFECTS = {
  reload: [[[clickAt(0, 1800), clickAt(0.16, 900), { at: 0.2, lp: 500, dur: 0.08, gain: 0.8 }, clickAt(0.42, 2600), clickAt(0.48, 2000)]], 0.45],
  empty: [[[clickAt(0, 3200), clickAt(0.05, 1500, 0.5)]], 0.3],
  hit: [[[tone([1500, 1100], 0, 0.07), { hp: 5000, dur: 0.02, gain: 0.3 }]], 0.45],
  headshot: [[[tone(2100, 0, 0.3, 1, 'sine'), tone(3150, 0, 0.25, 0.5, 'sine'), { hp: 4000, dur: 0.04, gain: 0.8 }]], 0.6],
  hurt: [[[{ wave: 'saw', f: [230, 110], dur: 0.22, lp: 900, gain: 1 }, { lp: 1200, dur: 0.1, gain: 0.7 }]], 0.6],
  kick: [[[thud(150, 50, 0.16), { bp: [900, 1], dur: 0.09, gain: 0.8 }]], 0.7],
  jump: [[[swish(250, 900, 0.14)]], 0.25],
  land: [[[thud(110, 45, 0.12), { lp: 800, dur: 0.1, gain: 0.6 }]], 0.45],
  slide: [[[{ bp: [[1600, 500], 0.8], dur: 0.6, attack: 0.05, decay: 0.45, am: [23, 0.4] }]], 0.3],
  boom: [[
    [{ lp: 2500, dur: 0.12, gain: 1, drive: 3 }, thud(95, 24, 1.1, 1.4), { lp: 420, dur: 1.8, gain: 1.2, decay: 0.55, drive: 2 }, { at: 0.2, hp: 2500, dur: 1.0, am: [29, 1], gain: 0.15 }],
    [{ lp: 1800, dur: 0.15, gain: 1, drive: 3 }, thud(75, 22, 1.3, 1.4), { lp: 300, dur: 2.0, gain: 1.2, decay: 0.65, drive: 2 }, { at: 0.3, hp: 3000, dur: 0.9, am: [19, 1], gain: 0.15 }],
  ], 0.98],
  quack: [QUACKS, 0.75],
  bite: [[[{ bp: [1700, 1.5], dur: 0.07, gain: 1 }, { at: 0.07, bp: [900, 2], dur: 0.1, gain: 0.9 }, thud(180, 90, 0.12, 0.6)]], 0.65],
  growl: [[[{ wave: 'saw', f: [95, 70], dur: 0.8, attack: 0.1, decay: 0.7, lp: 700, am: [27, 0.8], drive: 2 }, { bp: [350, 2], dur: 0.8, attack: 0.1, decay: 0.6, am: [27, 0.9], gain: 0.5 }]], 0.6],
  roar: [[[{ wave: 'saw', f: [150, 62], dur: 1.6, attack: 0.15, decay: 1.2, lp: 1100, am: [22, 0.55], drive: 3, vib: [6, 0.06] }, { bp: [[700, 300], 1.5], dur: 1.6, attack: 0.15, decay: 1.0, am: [31, 0.6], gain: 1.2 }]], 0.95],
  howl: [[[{ wave: 'tri', f: [330, 520], dur: 0.6, attack: 0.2, decay: 2, vib: [5, 0.025] }, { wave: 'tri', f: [520, 360], at: 0.55, dur: 1.1, attack: 0.08, decay: 0.8, vib: [5, 0.035] }]], 0.55],
  dig: [[[{ bp: [[700, 300], 1.2], dur: 0.32, am: [19, 0.8], attack: 0.03, decay: 0.3 }, thud(90, 50, 0.2, 0.5)], [{ bp: [[500, 900], 1.2], dur: 0.28, am: [23, 0.8], attack: 0.03, decay: 0.25 }]], 0.5],
  dive: [[[{ wave: 'sine', f: [1500, 420], dur: 0.8, attack: 0.05, decay: 1, vib: [9, 0.02], gain: 0.6 }, { bp: [[2600, 900], 1.2], dur: 0.8, attack: 0.15, decay: 0.8, gain: 0.6 }]], 0.45],
  tough: [[[thud(170, 70, 0.3, 1.2), tone(523, 0.02, 0.5, 0.5, 'square'), tone(784, 0.02, 0.45, 0.3, 'square'), { hp: 3000, dur: 0.08, gain: 0.4 }]], 0.6],
  clang: [[[tone([1250, 1190], 0, 0.22, 1, 'square'), tone(2780, 0, 0.16, 0.6, 'sine'), { hp: 4500, dur: 0.03, gain: 0.7 }]], 0.4],
  quake: [[[thud(85, 22, 1.2, 1.5), { lp: 900, dur: 0.2, gain: 1, drive: 3 }, { lp: 260, dur: 1.5, am: [17, 0.7], gain: 1.3, decay: 0.6, drive: 2 }]], 0.98],
  oink: [[
    [{ wave: 'saw', f: [190, 130], dur: 0.16, bp: [[600, 900], 3], drive: 3, am: [45, 0.7], attack: 0.02, decay: 0.2 }, { wave: 'saw', f: [230, 150], at: 0.2, dur: 0.22, bp: [[700, 1100], 3], drive: 3, am: [40, 0.7], attack: 0.02, decay: 0.2 }],
    [{ wave: 'saw', f: [380, 760], dur: 0.35, bp: [1400, 2], drive: 3, vib: [17, 0.08], attack: 0.03, decay: 0.3 }],
  ], 0.6],
  squeak: [[
    [tone([1300, 2300], 0, 0.11, 1, 'sine'), tone([2000, 1500], 0.13, 0.12, 0.8, 'sine')],
    [tone([2400, 1700], 0, 0.09, 1, 'sine'), tone([2500, 1800], 0.11, 0.09, 1, 'sine'), tone([2600, 1900], 0.22, 0.12, 1, 'sine')],
  ], 0.4],
  cash: [[[clickAt(0, 3000, 0.6), tone(1568, 0.04, 0.3, 0.8, 'sine'), tone(2093, 0.12, 0.45, 1, 'sine'), tone(4186, 0.12, 0.3, 0.25, 'sine')]], 0.55],
  buy: [[[clickAt(0, 1500), tone(660, 0.03, 0.1), tone(990, 0.11, 0.18)]], 0.45],
  denied: [[[tone(150, 0, 0.13, 1, 'square'), tone(110, 0.15, 0.22, 1, 'square')]], 0.35],
  throw: [[[swish(300, 1500, 0.24)]], 0.4],
  pickup: [[[{ lp: 900, dur: 0.14, gain: 0.8 }, thud(130, 70, 0.14, 0.8), tone([300, 520], 0.04, 0.12, 0.35, 'sine')]], 0.45],
  truck_hit: [[[thud(120, 40, 0.3, 1.2), { bp: [1300, 2], dur: 0.25, gain: 0.8 }, tone(437, 0, 0.35, 0.3, 'square'), tone(611, 0, 0.28, 0.2, 'square')]], 0.8],
  flip: [[[thud(90, 30, 0.5, 1.3), { bp: [800, 1], dur: 0.6, am: [14, 0.9], gain: 0.9 }, { at: 0.35, hp: 2500, dur: 0.5, am: [33, 1], gain: 0.4 }, tone(380, 0.2, 0.5, 0.25, 'square')]], 0.9],
  horn: [[[
    { wave: 'saw', f: 392, dur: 0.22, lp: 2200, decay: 2 }, { wave: 'saw', f: 311, dur: 0.22, lp: 2200, decay: 2 },
    { wave: 'saw', f: 392, at: 0.3, dur: 0.5, lp: 2200, decay: 2 }, { wave: 'saw', f: 311, at: 0.3, dur: 0.5, lp: 2200, decay: 2 },
  ]], 0.55],
  round_start: [[[...[[392, 0], [523, 0.14], [659, 0.28]].map(([f, at]) => ({ wave: 'saw', f, at, dur: 0.16, lp: 1800, decay: 0.5 })), { wave: 'saw', f: 784, at: 0.42, dur: 0.65, lp: 2400, decay: 0.6, vib: [6, 0.012] }]], 0.55],
  round_end: [[[tone(659, 0, 0.18), tone(523, 0.16, 0.18), tone(392, 0.32, 0.55)]], 0.5],
  win: [[[...[523, 659, 784, 1046].map((f, i) => tone(f, i * 0.12, 0.2)), tone(784, 0.55, 0.14), tone(1046, 0.7, 0.8), tone(523, 0.7, 0.8, 0.6)]], 0.6],
  lose: [[[{ wave: 'saw', f: [233, 225], dur: 0.35, lp: 1100, decay: 1 }, { wave: 'saw', f: [220, 210], at: 0.4, dur: 0.35, lp: 1100, decay: 1 }, { wave: 'saw', f: [207, 196], at: 0.8, dur: 0.35, lp: 1100, decay: 1 }, { wave: 'saw', f: [196, 130], at: 1.2, dur: 0.9, lp: 900, decay: 1, vib: [6, 0.04] }]], 0.55],
  down: [[[{ wave: 'saw', f: [330, 90], dur: 0.7, lp: 900, decay: 0.5 }, { at: 0.55, lp: 500, dur: 0.2, gain: 1 }]], 0.6],
  revive: [[[tone(440, 0, 0.14), tone(554, 0.09, 0.14), tone(659, 0.18, 0.14), tone(880, 0.27, 0.45)]], 0.5],
  tick: [[[tone(1800, 0, 0.04, 1, 'sine')]], 0.35],
  click: [[[clickAt(0, 2200)]], 0.3],
};

/** Footsteps per ground: [filter frequency, q, duration, extra layers] */
const STEPS = {
  grass: [2600, 0.8, 0.13], asphalt: [1500, 1.6, 0.07], concrete: [1500, 1.6, 0.07], stone: [2100, 2.5, 0.06],
  roof: [1100, 3, 0.09], dirt: [700, 1, 0.1], mud: [420, 2, 0.16], sand: [3800, 0.7, 0.14], gravel: [3000, 1.2, 0.12],
  snow: [1900, 0.6, 0.17], wood: [480, 4, 0.09], metal: [2900, 7, 0.12], water: [1100, 1.2, 0.24],
};

function stepVariants([freq, q, dur], ground) {
  return [0.9, 1, 1.12].map((k) => {
    const layers = [{ bp: [freq * k, q], dur, attack: 0.004 }, thud(120 * k, 60, 0.05, 0.25)];
    if (ground === 'water') layers.push({ wave: 'sine', f: [380 * k, 900], at: 0.05, dur: 0.1, gain: 0.3 });
    return layers;
  });
}

export const SOUND_NAMES = [
  ...Object.keys(WEAPONS).map((id) => `shot_${id}`),
  ...Object.keys(EFFECTS),
  ...Object.keys(STEPS).map((g) => `step_${g}`),
];

/** Renders every sound. Returns Map name -> array of Float32Array variants. */
export function renderAll(rate) {
  const bank = new Map();
  let seed = 7;
  for (const id of Object.keys(WEAPONS)) bank.set(`shot_${id}`, [shot(id, rate, seed++)]);
  for (const [name, [variants, peak]] of Object.entries(EFFECTS)) {
    bank.set(name, variants.map((layers) => render(layers, rate, { peak, seed: seed++ })));
  }
  for (const [ground, recipe] of Object.entries(STEPS)) {
    bank.set(`step_${ground}`, stepVariants(recipe, ground).map((layers) => render(layers, rate, { peak: 0.28, seed: seed++ })));
  }
  return bank;
}

/** One second of engine idle. All components have whole cycles so the loop is seamless. */
export function engineLoop(rate) {
  const random = seeded(99);
  const out = new Float32Array(rate);
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const firing = 0.65 + 0.35 * Math.sin(2 * Math.PI * 24 * t);
    let v = 0;
    for (const [f, a] of [[48, 1], [72, 0.55], [96, 0.4], [144, 0.2], [192, 0.1]]) v += a * Math.sin(2 * Math.PI * f * t);
    out[i] = Math.tanh(v * firing + (random() - 0.5) * 0.7 * firing);
  }
  return normalize(out, 0.6);
}

/** Looping background bed per map. */
export function ambientLoop(id, rate) {
  const random = seeded(id === 'city' ? 5 : 11);
  const length = Math.floor(rate * 8.5);
  const noise = () => Float32Array.from({ length }, () => random() * 2 - 1);
  const out = new Float32Array(length);
  if (id === 'city') {
    const wind = filter(noise(), rate, 'lp', (t) => 350 + 220 * Math.sin((2 * Math.PI * t) / 8), 0.9);
    for (let i = 0; i < length; i++) {
      const t = i / rate;
      out[i] = wind[i] * (0.7 + 0.3 * Math.sin((2 * Math.PI * t) / 4))
        + 0.035 * Math.sin(2 * Math.PI * 55 * t) + 0.02 * Math.sin(2 * Math.PI * 110 * t);
    }
  } else {
    const river = filter(noise(), rate, 'bp', 650, 0.5);
    const insects = filter(noise(), rate, 'bp', 5200, 9);
    for (let i = 0; i < length; i++) {
      const t = i / rate;
      const chirp = Math.max(0, Math.sin(2 * Math.PI * 14 * t)) * (0.5 + 0.5 * Math.sin((2 * Math.PI * t) / 2));
      out[i] = river[i] * 0.5 + insects[i] * chirp * 1.4 + 0.03 * Math.sin(2 * Math.PI * 4300 * t) * chirp;
    }
  }
  return normalize(seamless(out, rate), 0.4);
}

/** Occasional one-shot events on top of the ambient bed. */
export function ambientEvents(id, rate) {
  const peak = 0.3;
  const variants = id === 'city'
    ? [[0, 1.3], [0, 0.9, 1.8]].map((times) => times.flatMap((at) => [
      tone(523, at, 1.8, 0.6, 'sine'), tone(1244, at, 1.2, 0.25, 'sine'), tone(1570, at, 0.8, 0.15, 'sine')]))
    : [
      [0, 0.16, 0.32].map((at) => tone([2200, 3400], at, 0.11, 1, 'sine')),
      [tone([3200, 1900], 0, 0.35, 1, 'sine'), tone([1900, 2900], 0.45, 0.25, 0.8, 'sine')],
      [0, 0.22, 0.44, 0.66].map((at, i) => ({ ...tone(1100 + i * 60, at, 0.12, 0.8), vib: [40, 0.15] })),
    ];
  return variants.map((layers, i) => render(layers, rate, { peak, seed: 200 + i }));
}
