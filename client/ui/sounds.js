// Recipes for every v1 + v2 sound in the game: richer guns (transient + body + mechanical click + reverb tail),
// animal melee/ranged/chainsaw sounds, heartbeat, impacts, whooshes, ambience and quiet playful music loops.
import { WEAPONS } from '../../shared/defs.js';
import { render, filter, normalize, seamless, seeded } from './synth.js';

const TAU = Math.PI * 2;
const clickAt = (at, freq, gain = 1) => ({ at, bp: [freq, 3.2], dur: 0.035, gain, attack: 0.0004 });
const tone = (f, at, dur, gain = 1, wave = 'tri') => ({ wave, f, at, dur, gain, decay: dur * 0.6, attack: 0.005 });
const thud = (from, to, dur, gain = 1) => ({ wave: 'sine', f: [from, to], dur, gain });
const swish = (from, to, dur, gain = 0.8) => ({ bp: [[from, to], 1.6], dur, gain, attack: dur * 0.38, decay: dur });

/**
 * Richer gunshot = ultra-fast transient snap + punchy body + mechanical action click + dark tail + generated reverb tail.
 * [crackHz, crackDur, bodyFrom, bodyTo, bodyDur, tailHz, tailDur, loudness, clickHz, extra layers]
 */
const SHOTS = {
  pistol:     [2700, 0.038, 270, 78, 0.09, 1450, 0.2,  0.62, 3400],
  deagle:     [1850, 0.068, 200, 44, 0.19, 920,  0.45, 0.86, 2600],
  revolver:   [2250, 0.058, 225, 54, 0.16, 1100, 0.52, 0.85, 3100, [{ wave: 'sine', f: 2950, dur: 0.22, gain: 0.13 }]],
  autopistol: [3450, 0.024, 335, 128, 0.05, 2000, 0.1, 0.52, 4200],
  smg:        [2950, 0.028, 245, 98, 0.06, 1600, 0.12, 0.52, 3900],
  uzi:        [2450, 0.032, 205, 84, 0.07, 1250, 0.14, 0.56, 3600],
  double:     [1120, 0.11,  155, 30, 0.27, 700,  0.65, 0.94, 2100],
  pump:       [1320, 0.09,  168, 36, 0.22, 800,  0.5,  0.9,  2300, [
    { at: 0.29, bp: [1550, 3], dur: 0.065, gain: 0.34 }, { at: 0.41, bp: [1120, 3], dur: 0.075, gain: 0.34 }]],
  autoshot:   [1520, 0.068, 178, 46, 0.16, 950,  0.32, 0.8,  2500],
  ak:         [2150, 0.048, 215, 58, 0.12, 1080, 0.3,  0.76, 3200],
  m4:         [1550, 0.028, 185, 92, 0.05, 900,  0.07, 0.3,  3800], // silenced
  burst:      [2750, 0.042, 255, 72, 0.1,  1500, 0.24, 0.72, 3500],
  hunting:    [1950, 0.08,  175, 34, 0.24, 860,  0.85, 0.9,  2800, [
    { at: 0.52, bp: [1850, 4], dur: 0.055, gain: 0.24 }, { at: 0.72, bp: [1320, 4], dur: 0.065, gain: 0.24 }]],
  awp:        [1420, 0.12,  135, 22, 0.42, 650,  1.2,  0.96, 2200],
  dmr:        [2350, 0.058, 205, 48, 0.16, 1200, 0.55, 0.8,  3000],
  minigun:    [2050, 0.022, 165, 80, 0.045, 1100, 0.08, 0.56, 3700],
  lmg:        [1650, 0.048, 148, 46, 0.13, 860,  0.28, 0.8,  2900],
  ducknade:   [720,  0.05,  300, 68, 0.2,  520,  0.28, 0.72, 2400, [
    { wave: 'saw', f: [620, 340], dur: 0.17, at: 0.05, bp: [1100, 2], gain: 0.72, decay: 0.2 }]],
  lever:      [2050, 0.068, 190, 40, 0.2,  950,  0.6,  0.86, 2700, [
    { at: 0.24, bp: [1700, 4], dur: 0.055, gain: 0.27 }, { at: 0.34, bp: [1250, 4], dur: 0.06, gain: 0.25 }]],
  tommy:      [2350, 0.038, 200, 68, 0.08, 1200, 0.18, 0.62, 3300],
  musket:     [1000, 0.14,  122, 24, 0.38, 600,  1.0,  0.98, 1800, [{ hp: 3500, dur: 0.12, gain: 0.35, decay: 0.08 }]],
  flamer:     [900,  0.05,  90,  58, 0.12, 700,  0.16, 0.36, 1500],
  harpoon:    [1250, 0.048, 245, 58, 0.18, 800,  0.28, 0.62, 1900, [swish(1500, 500, 0.2, 0.4)]],
  netgun:     [920,  0.06,  265, 78, 0.16, 700,  0.24, 0.56, 1700, [swish(400, 1600, 0.28, 0.5)]],
};

/** Weapons whose sound is not a conventional gunshot. */
const SPECIAL_SHOTS = {
  crossbow: { peak: 0.35, layers: [
    { wave: 'tri', f: [195, 118], dur: 0.14, vib: [55, 0.12], gain: 0.9 },
    clickAt(0, 3400, 0.55),
    swish(1800, 600, 0.16)] },
  railgun: { peak: 0.9, reverb: { wet: 0.25, tail: 0.3, lp: 2800 }, layers: [
    { wave: 'saw', f: [2500, 88], dur: 0.48, gain: 0.75, drive: 2.5, decay: 0.2 },
    { wave: 'sine', f: [125, 34], dur: 0.58, gain: 1 },
    { hp: 4000, dur: 0.32, am: [70, 1], gain: 0.6 },
    { wave: 'square', f: [3600, 900], dur: 0.24, gain: 0.15 }] },
  dynamite: { peak: 0.5, layers: [swish(300, 1300, 0.28), { hp: 5000, at: 0.05, dur: 0.55, am: [37, 0.9], gain: 0.5, decay: 0.4 }] },
  egg: { peak: 0.45, layers: [swish(600, 2200, 0.2), { wave: 'sine', f: [900, 1700], dur: 0.12, at: 0.02, gain: 0.3 }] },
  mine: { peak: 0.45, layers: [swish(200, 600, 0.25), { wave: 'sine', f: [160, 60], at: 0.18, dur: 0.18, gain: 1 }, { lp: 700, at: 0.2, dur: 0.15, gain: 0.8 }] },
  c4: { peak: 0.45, layers: [swish(350, 900, 0.22), { wave: 'square', f: 1760, at: 0.24, dur: 0.07, gain: 0.3, decay: 0.2 }, { wave: 'square', f: 2350, at: 0.34, dur: 0.07, gain: 0.3, decay: 0.2 }] },
};

function shot(id, rate, seed) {
  const special = SPECIAL_SHOTS[id];
  if (special) return render(special.layers, rate, { peak: special.peak, seed, reverb: special.reverb ?? null });
  const [crack, crackDur, from, to, bodyDur, tailHz, tailDur, loud, clickHz, extra = []] = SHOTS[id] ?? SHOTS.pistol; // a gun without its own recipe must not break the others
  const silent = WEAPONS[id].silent;
  const reverb = silent ? null : { wet: 0.18 + loud * 0.1, tail: Math.min(0.32, 0.14 + tailDur * 0.16), lp: 1800 + crack * 0.4 };
  return render([
    // 1. Sharp transient snap
    silent
      ? { bp: [crack, 1.3], dur: crackDur, gain: 0.72, attack: 0.0004 }
      : { hp: crack * 0.65, lp: crack * 4.2, dur: crackDur, gain: 1.05, drive: 2.6, attack: 0.00025 },
    // 2. Low-mid punchy body
    { wave: 'sine', f: [from, to], dur: bodyDur, gain: 0.92, drive: 1.6 },
    { wave: 'tri', f: [from * 1.6, to * 1.4], dur: bodyDur * 0.55, gain: silent ? 0.15 : 0.32 },
    // 3. Mechanical action click
    clickAt(silent ? 0.004 : 0.012, clickHz, silent ? 0.55 : 0.36),
    // 4. Filtered powder tail
    { lp: tailHz, at: 0.008, dur: tailDur, gain: 0.52, attack: 0.005 },
    ...extra,
  ], rate, { peak: loud * 0.92, seed, reverb });
}

/** A duck voice: buzzy saw through two moving formants. */
function quackLayers(at, pitch, dur, gain = 1) {
  const voice = { wave: 'saw', f: [pitch * 1.25, pitch * 0.75], dur, at, attack: 0.012, decay: dur * 0.8, drive: 3, vib: [31, 0.05] };
  return [
    { ...voice, bp: [[pitch * 2.6, pitch * 4.2], 4], gain },
    { ...voice, bp: [[pitch * 7, pitch * 5], 6], gain: gain * 0.6 },
  ];
}

const QUACKS = [
  quackLayers(0, 330, 0.24),
  [...quackLayers(0, 360, 0.13), ...quackLayers(0.17, 320, 0.13), ...quackLayers(0.34, 270, 0.3)],
  quackLayers(0, 210, 0.55),
  [...quackLayers(0, 620, 0.09), ...quackLayers(0.12, 680, 0.09), ...quackLayers(0.24, 760, 0.09), ...quackLayers(0.36, 850, 0.16)],
  [...quackLayers(0, 300, 0.12), { wave: 'saw', f: [400, 900], at: 0.14, dur: 0.3, bp: [1500, 3], vib: [12, 0.09], drive: 2, gain: 0.8, decay: 0.4 }],
];

/** name -> [variants: layer lists], peak, optional reverb */
const EFFECTS = {
  // --- v1 core effects ---
  reload: [[[clickAt(0, 1800), clickAt(0.16, 900), { at: 0.2, lp: 500, dur: 0.08, gain: 0.8 }, clickAt(0.42, 2600), clickAt(0.48, 2000)]], 0.45],
  empty: [[[clickAt(0, 3200), clickAt(0.05, 1500, 0.5)]], 0.32],
  hit: [[[tone([1500, 1100], 0, 0.07), { hp: 5000, dur: 0.02, gain: 0.35 }]], 0.46],
  headshot: [[[tone(2100, 0, 0.28, 1, 'sine'), tone(3150, 0, 0.24, 0.55, 'sine'), { hp: 4000, dur: 0.04, gain: 0.8 }]], 0.62],
  hurt: [[[{ wave: 'saw', f: [230, 110], dur: 0.22, lp: 900, gain: 1 }, { lp: 1200, dur: 0.1, gain: 0.7 }]], 0.6],
  kick: [[[thud(150, 50, 0.16), { bp: [900, 1], dur: 0.09, gain: 0.8 }]], 0.7],
  jump: [[[swish(250, 900, 0.14)]], 0.26],
  land: [[[thud(110, 45, 0.12), { lp: 800, dur: 0.1, gain: 0.6 }]], 0.45],
  slide: [[[{ bp: [[1600, 500], 0.8], dur: 0.6, attack: 0.05, decay: 0.45, am: [23, 0.4] }]], 0.3],
  boom: [[
    [{ lp: 2500, dur: 0.12, gain: 1, drive: 3 }, thud(95, 24, 1.05, 1.4), { lp: 420, dur: 1.6, gain: 1.2, decay: 0.55, drive: 2 }, { at: 0.2, hp: 2500, dur: 0.9, am: [29, 1], gain: 0.16 }],
    [{ lp: 1800, dur: 0.15, gain: 1, drive: 3 }, thud(75, 22, 1.2, 1.4), { lp: 300, dur: 1.8, gain: 1.2, decay: 0.65, drive: 2 }, { at: 0.3, hp: 3000, dur: 0.8, am: [19, 1], gain: 0.16 }],
  ], 0.95],
  quack: [QUACKS, 0.75],
  bite: [[[{ bp: [1700, 1.5], dur: 0.07, gain: 1 }, { at: 0.07, bp: [900, 2], dur: 0.1, gain: 0.9 }, thud(180, 90, 0.12, 0.6)]], 0.65],
  growl: [[[{ wave: 'saw', f: [95, 70], dur: 0.8, attack: 0.1, decay: 0.7, lp: 700, am: [27, 0.8], drive: 2 }, { bp: [350, 2], dur: 0.8, attack: 0.1, decay: 0.6, am: [27, 0.9], gain: 0.5 }]], 0.6],
  roar: [[[{ wave: 'saw', f: [150, 62], dur: 1.5, attack: 0.15, decay: 1.1, lp: 1100, am: [22, 0.55], drive: 3, vib: [6, 0.06] }, { bp: [[700, 300], 1.5], dur: 1.5, attack: 0.15, decay: 1.0, am: [31, 0.6], gain: 1.2 }]], 0.92],
  howl: [[[{ wave: 'tri', f: [330, 520], dur: 0.6, attack: 0.2, decay: 2, vib: [5, 0.025] }, { wave: 'tri', f: [520, 360], at: 0.55, dur: 1.1, attack: 0.08, decay: 0.8, vib: [5, 0.035] }]], 0.55],
  dig: [[[{ bp: [[700, 300], 1.2], dur: 0.32, am: [19, 0.8], attack: 0.03, decay: 0.3 }, thud(90, 50, 0.2, 0.5)], [{ bp: [[500, 900], 1.2], dur: 0.28, am: [23, 0.8], attack: 0.03, decay: 0.25 }]], 0.5],
  dive: [[[{ wave: 'sine', f: [1500, 420], dur: 0.8, attack: 0.05, decay: 1, vib: [9, 0.02], gain: 0.6 }, { bp: [[2600, 900], 1.2], dur: 0.8, attack: 0.15, decay: 0.8, gain: 0.6 }]], 0.45],
  tough: [[[thud(170, 70, 0.3, 1.2), tone(523, 0.02, 0.5, 0.5, 'square'), tone(784, 0.02, 0.45, 0.3, 'square'), { hp: 3000, dur: 0.08, gain: 0.4 }]], 0.6],
  // Iconic cast-iron frying pan CLANG! (inharmonic skillet partials + sharp snap)
  clang: [[
    [tone([590, 575], 0, 0.48, 0.95, 'tri'), tone([1275, 1250], 0, 0.38, 0.85, 'sine'), tone(2140, 0, 0.26, 0.55, 'sine'), tone(3380, 0, 0.15, 0.35, 'square'), { hp: 4200, dur: 0.028, gain: 0.9 }],
    [tone([640, 625], 0, 0.45, 0.95, 'tri'), tone([1390, 1365], 0, 0.35, 0.8, 'sine'), tone(2310, 0, 0.22, 0.5, 'sine'), { hp: 4600, dur: 0.025, gain: 0.85 }],
  ], 0.72, { wet: 0.18, tail: 0.16, lp: 3200 }],
  quake: [[[thud(85, 22, 1.2, 1.5), { lp: 900, dur: 0.2, gain: 1, drive: 3 }, { lp: 260, dur: 1.5, am: [17, 0.7], gain: 1.3, decay: 0.6, drive: 2 }]], 0.95],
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
  // --- random events ---
  thunder: [[
    [{ hp: 1500, dur: 0.12, gain: 1.1, drive: 3, attack: 0.0004 }, { at: 0.05, bp: [[2600, 500], 0.8], dur: 0.35, am: [31, 0.8], gain: 1, drive: 2.5 }, thud(92, 24, 1.1, 1.5), { at: 0.08, lp: 420, dur: 2.6, am: [6.5, 0.7], gain: 1.5, decay: 1.1, drive: 2 }],
    [{ hp: 1200, dur: 0.09, gain: 1, drive: 3, attack: 0.0004 }, { at: 0.12, hp: 900, dur: 0.16, gain: 0.8, drive: 3 }, thud(80, 22, 1.3, 1.4), { at: 0.1, lp: 360, dur: 3, am: [5, 0.75], gain: 1.6, decay: 1.3, drive: 2 }],
  ], 0.95],
  thunder_far: [[
    [{ lp: 210, dur: 3.2, am: [4.2, 0.75], gain: 1.4, attack: 0.25, decay: 1.5, drive: 2 }, { wave: 'sine', f: [52, 28], dur: 2.4, gain: 0.7, attack: 0.3 }],
    [{ lp: 170, dur: 3.6, am: [3.1, 0.8], gain: 1.4, attack: 0.4, decay: 1.7, drive: 2 }, { at: 0.9, lp: 260, dur: 1.8, am: [6, 0.7], gain: 0.8, attack: 0.2, decay: 0.8 }],
  ], 0.7],
  crackle: [[[{ hp: 3200, dur: 2.3, am: [27, 1], gain: 0.7, attack: 0.5, decay: 3 }, { wave: 'saw', f: [90, 260], dur: 2.3, lp: 1600, am: [50, 0.9], gain: 0.5, attack: 0.7, decay: 3 }, ...[0.2, 0.55, 0.8, 1.1, 1.3, 1.5, 1.7, 1.85, 2, 2.1].map((at) => clickAt(at, 3600, 1.2))]], 0.6],
  sparkle: [[
    [[2093, 0], [2637, 0.07], [3136, 0.14], [4186, 0.22]].map(([f, at]) => tone(f, at, 0.28, 0.7, 'sine')),
    [[3136, 0], [2637, 0.08], [3520, 0.16], [4699, 0.25]].map(([f, at]) => tone(f, at, 0.28, 0.7, 'sine')),
  ], 0.34],
  plane: [[[{ wave: 'saw', f: [104, 78], dur: 7, lp: 700, am: [23, 0.55], gain: 1, attack: 2.6, decay: 3.2, drive: 2 }, { wave: 'saw', f: [157, 117], dur: 7, lp: 900, am: [19, 0.5], gain: 0.5, attack: 2.8, decay: 3 }, { lp: 520, dur: 7, gain: 0.5, attack: 3, decay: 3 }]], 0.7],
  crate_open: [[[thud(150, 60, 0.18, 1), { bp: [1500, 2], dur: 0.12, gain: 0.8, drive: 2 }, { wave: 'saw', f: [210, 420], at: 0.1, dur: 0.22, lp: 1700, am: [38, 0.6], gain: 0.4 }, tone(784, 0.32, 0.16), tone(1175, 0.44, 0.4)]], 0.6],
  tick: [[[tone(1800, 0, 0.04, 1, 'sine')]], 0.35],
  click: [[[clickAt(0, 2200)]], 0.3],

  // --- v2 animal arsenal, impacts, whooshes and feedback ---
  swing_light: [[
    [swish(420, 1750, 0.16, 0.9), { hp: 2200, dur: 0.09, at: 0.04, gain: 0.28 }],
    [swish(520, 2050, 0.14, 0.9), { hp: 2500, dur: 0.08, at: 0.03, gain: 0.25 }],
  ], 0.42],
  swing_heavy: [[
    [swish(180, 920, 0.3, 1.0), thud(130, 62, 0.22, 0.35)],
    [swish(150, 820, 0.34, 1.0), thud(115, 55, 0.24, 0.4)],
  ], 0.58],
  hit_flesh: [[
    [thud(190, 58, 0.13, 1.1), { bp: [850, 1.2], dur: 0.085, gain: 0.95, drive: 2 }, { hp: 2800, dur: 0.03, gain: 0.45 }],
    [thud(165, 52, 0.14, 1.1), { bp: [720, 1.3], dur: 0.09, gain: 0.9, drive: 2.2 }, { hp: 2400, dur: 0.035, gain: 0.4 }],
  ], 0.72],
  hit_metal: [[
    [tone([1420, 1380], 0, 0.26, 0.85, 'square'), tone(2640, 0, 0.22, 0.65, 'sine'), { hp: 3800, dur: 0.04, gain: 0.9 }, thud(210, 95, 0.08, 0.5)],
    [tone([1680, 1620], 0, 0.24, 0.8, 'square'), tone(3120, 0, 0.19, 0.6, 'sine'), { hp: 4200, dur: 0.035, gain: 0.85 }],
  ], 0.62],
  bat_hit: [[
    [tone([420, 310], 0, 0.14, 1.0, 'tri'), tone(980, 0, 0.08, 0.7, 'sine'), { bp: [1650, 2.2], dur: 0.055, gain: 1.0, drive: 2.2 }, thud(170, 55, 0.15, 0.8)],
    [tone([470, 340], 0, 0.13, 1.0, 'tri'), tone(1090, 0, 0.075, 0.65, 'sine'), { bp: [1850, 2.4], dur: 0.05, gain: 1.0, drive: 2.2 }, thud(185, 60, 0.14, 0.75)],
  ], 0.8, { wet: 0.16, tail: 0.14, lp: 2400 }],
  saw_start: [[
    [{ bp: [1400, 2.5], dur: 0.16, am: [38, 0.85], gain: 0.7 },
      { wave: 'saw', f: [48, 128], at: 0.14, dur: 0.34, lp: 1500, drive: 3, am: [26, 0.55], gain: 0.95 },
      { at: 0.16, bp: [[600, 2200], 1.5], dur: 0.32, gain: 0.55 }],
  ], 0.74],
  saw_stop: [[
    [{ wave: 'saw', f: [115, 34], dur: 0.42, lp: 1200, drive: 2.6, am: [22, 0.65], gain: 0.9, decay: 0.25 },
      clickAt(0.36, 1100, 0.5)],
  ], 0.64],
  nail: [[
    [{ hp: 3200, dur: 0.025, gain: 1.0, drive: 2.4, attack: 0.0003 },
      { bp: [2100, 2.2], dur: 0.045, gain: 0.85 },
      thud(280, 105, 0.055, 0.75),
      clickAt(0.008, 4200, 0.5)],
  ], 0.65],
  sawnoff: [[
    [{ hp: 850, lp: 4600, dur: 0.1, gain: 1.05, drive: 2.8, attack: 0.0003 },
      thud(165, 32, 0.25, 1.1),
      clickAt(0.012, 2400, 0.45),
      { lp: 740, at: 0.008, dur: 0.52, gain: 0.6 }],
  ], 0.92, { wet: 0.24, tail: 0.24, lp: 2100 }],
  stab: [[
    [swish(700, 2600, 0.11, 0.8), { bp: [3200, 3], at: 0.03, dur: 0.06, gain: 0.8 }, thud(160, 75, 0.09, 0.65)],
  ], 0.58],
  chop: [[
    [thud(155, 38, 0.22, 1.25), { bp: [1100, 1.5], dur: 0.11, gain: 1.0, drive: 2.5 }, { hp: 3400, dur: 0.04, gain: 0.65 }, tone([320, 170], 0, 0.14, 0.6, 'saw')],
  ], 0.82, { wet: 0.14, tail: 0.14, lp: 1800 }],
  reflect: [[
    [tone([880, 1760], 0, 0.18, 0.9, 'sine'), tone(2640, 0.01, 0.22, 0.6, 'tri'), swish(600, 2800, 0.2, 0.75), clickAt(0, 3600, 0.7)],
  ], 0.72],
  stun: [[
    [tone(1046, 0, 0.32, 0.8, 'sine'), tone(1318, 0.08, 0.34, 0.75, 'sine'),
      { wave: 'tri', f: [920, 620], at: 0.16, dur: 0.42, vib: [14, 0.12], gain: 0.65 }],
  ], 0.55],
  kill_confirm: [[
    [clickAt(0, 3400, 0.45), tone(1318, 0, 0.11, 0.8, 'sine'), tone(1975, 0.055, 0.22, 1.0, 'sine'), tone(2637, 0.055, 0.18, 0.35, 'sine')],
  ], 0.58],
  low_hp: [[
    [thud(68, 36, 0.14, 1.0), { wave: 'sine', f: [58, 32], at: 0.19, dur: 0.16, gain: 0.82 }],
  ], 0.65],
  whoosh: [[
    [swish(280, 1450, 0.22, 0.95)],
    [swish(360, 1850, 0.18, 0.9)],
  ], 0.45],
  shell: [[
    [tone(4600, 0, 0.045, 0.7, 'sine'), tone(6100, 0.04, 0.038, 0.55, 'sine'), tone(5200, 0.095, 0.03, 0.35, 'sine')],
    [tone(5100, 0, 0.042, 0.7, 'sine'), tone(6500, 0.035, 0.035, 0.5, 'sine'), tone(4800, 0.085, 0.028, 0.32, 'sine')],
    [tone(4300, 0, 0.048, 0.7, 'sine'), tone(5750, 0.048, 0.036, 0.5, 'sine')],
  ], 0.28],
  ricochet: [[
    [{ wave: 'sine', f: [2600, 820], dur: 0.24, vib: [28, 0.07], gain: 0.9, attack: 0.002 }, clickAt(0, 4200, 0.6)],
    [{ wave: 'sine', f: [3100, 1150], dur: 0.2, vib: [34, 0.06], gain: 0.85, attack: 0.002 }, clickAt(0, 4600, 0.55)],
  ], 0.52],
  splash: [[
    [{ bp: [[1800, 520], 0.8], dur: 0.38, attack: 0.01, decay: 0.22, gain: 1.0 },
      thud(150, 60, 0.16, 0.6),
      tone([420, 980], 0.04, 0.09, 0.4, 'sine'),
      tone([580, 1320], 0.11, 0.08, 0.32, 'sine')],
  ], 0.58],
};

/** Footsteps per ground: [filter frequency, q, duration] */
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

export const MUSIC_NAMES = ['music_prep', 'music_live', 'music_last30'];

/** Quiet, playful synthesized hunting-lodge music loops (seamless 4-bar loops). */
export function musicLoop(id, rate) {
  const bpm = id === 'music_prep' ? 112 : id === 'music_last30' ? 144 : 124;
  const stepSec = 60 / bpm / 2; // eighth note
  const steps = 16; // 2 bars of 4/4, seamless whole cycles
  const length = Math.floor(steps * stepSec * rate);
  const out = new Float32Array(length);
  const random = seeded(id === 'music_prep' ? 301 : id === 'music_last30' ? 303 : 302);

  const midi = (n) => 440 * 2 ** ((n - 69) / 12);
  const addPluck = (startStep, note, durSteps, gain, bright = 0.35) => {
    if (!note) return;
    const f = midi(note);
    const start = Math.floor(startStep * stepSec * rate);
    const n = Math.floor(durSteps * stepSec * rate);
    const decay = durSteps * stepSec * 0.42;
    for (let i = 0; i < n; i++) {
      const idx = (start + i) % length;
      const t = i / rate;
      const env = (t < 0.006 ? t / 0.006 : Math.exp(-(t - 0.006) / decay)) * (i > n - 120 ? (n - i) / 120 : 1);
      const w = Math.sin(TAU * f * t) + bright * Math.sin(TAU * f * 2 * t) * Math.exp(-t * 14) + 0.12 * Math.sin(TAU * f * 3 * t) * Math.exp(-t * 22);
      out[idx] += w * env * gain;
    }
  };
  const addPerc = (startStep, kick, gain) => {
    const start = Math.floor(startStep * stepSec * rate);
    const n = Math.floor((kick ? 0.11 : 0.05) * rate);
    for (let i = 0; i < n; i++) {
      const idx = (start + i) % length;
      const t = i / rate;
      const env = Math.exp(-t / (kick ? 0.032 : 0.014));
      const v = kick ? Math.sin(TAU * (110 - 65 * (t / 0.11)) * t) : (random() * 2 - 1);
      out[idx] += v * env * gain;
    }
  };

  if (id === 'music_prep') {
    // Cheerful jaunty D-major lodge prep groove
    const bass = [50, 0, 57, 0, 52, 0, 57, 0, 55, 0, 57, 0, 50, 0, 45, 0];
    const lead = [74, 0, 78, 76, 74, 0, 69, 0, 71, 74, 76, 0, 74, 0, 0, 0];
    for (let s = 0; s < steps; s++) {
      addPluck(s, bass[s], 1.5, 0.5, 0.2);
      addPluck(s, lead[s], 1.1, 0.34, 0.45);
      if (s % 4 === 0) addPerc(s, true, 0.28);
      if (s % 4 === 2) addPerc(s, false, 0.12);
    }
  } else if (id === 'music_last30') {
    // Urgent double-time chase pulse in D minor
    const bass = [50, 50, 53, 50, 55, 50, 57, 55, 53, 53, 55, 53, 52, 50, 48, 45];
    const lead = [74, 0, 77, 0, 81, 0, 79, 77, 74, 0, 77, 81, 82, 0, 81, 0];
    for (let s = 0; s < steps; s++) {
      addPluck(s, bass[s], 0.9, 0.56, 0.35);
      addPluck(s, lead[s], 0.85, 0.38, 0.55);
      if (s % 2 === 0) addPerc(s, s % 4 === 0, s % 4 === 0 ? 0.42 : 0.18);
      else addPerc(s, false, 0.1);
    }
  } else {
    // Playful sneaky hunting-ground groove in D minor / Dorian
    const bass = [50, 0, 0, 50, 53, 0, 55, 0, 50, 0, 0, 53, 57, 0, 55, 0];
    const lead = [0, 0, 74, 0, 77, 0, 76, 74, 0, 0, 69, 0, 72, 74, 0, 0];
    for (let s = 0; s < steps; s++) {
      addPluck(s, bass[s], 1.6, 0.52, 0.25);
      addPluck(s, lead[s], 1.1, 0.3, 0.4);
      if (s % 4 === 0) addPerc(s, true, 0.3);
      if (s % 4 === 2 || s === 15) addPerc(s, false, 0.11);
    }
  }
  filter(out, rate, 'lp', id === 'music_last30' ? 3800 : 2800, 0.7);
  return normalize(out, 0.36);
}

export const SOUND_NAMES = [
  ...Object.keys(WEAPONS).map((id) => `shot_${id}`),
  'shot_nailgun',
  'shot_sawnoff',
  ...Object.keys(EFFECTS),
  ...Object.keys(STEPS).map((g) => `step_${g}`),
  ...MUSIC_NAMES,
];

/** Renders every sound. Returns Map name -> array of Float32Array variants. */
export function renderAll(rate) {
  const bank = new Map();
  let seed = 7;
  for (const id of Object.keys(WEAPONS)) bank.set(`shot_${id}`, [shot(id, rate, seed++)]);
  for (const [name, [variants, peak, reverb]] of Object.entries(EFFECTS)) {
    bank.set(name, variants.map((layers) => render(layers, rate, { peak, seed: seed++, reverb: reverb ?? null })));
  }
  bank.set('shot_nailgun', bank.get('nail'));
  bank.set('shot_sawnoff', bank.get('sawnoff'));
  for (const [ground, recipe] of Object.entries(STEPS)) {
    bank.set(`step_${ground}`, stepVariants(recipe, ground).map((layers) => render(layers, rate, { peak: 0.28, seed: seed++ })));
  }
  for (const m of MUSIC_NAMES) bank.set(m, [musicLoop(m, rate)]);
  return bank;
}

/** One second of truck engine idle. Whole cycles ensure a seamless loop. */
export function engineLoop(rate) {
  const random = seeded(99);
  const out = new Float32Array(rate);
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const firing = 0.65 + 0.35 * Math.sin(TAU * 24 * t);
    let v = 0;
    for (const [f, a] of [[48, 1], [72, 0.55], [96, 0.4], [144, 0.2], [192, 0.1]]) v += a * Math.sin(TAU * f * t);
    out[i] = Math.tanh(v * firing + (random() - 0.5) * 0.7 * firing);
  }
  return normalize(out, 0.6);
}

/** Seamless 2-stroke chainsaw loop (playbackRate + lowpass modulated for idle / rev / cutting load). */
export function sawLoop(rate) {
  const random = seeded(141);
  const len = Math.floor(rate * 0.6); // whole cycles at 50 Hz = 30 cycles
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / rate;
    const pulse = 0.62 + 0.38 * Math.sin(TAU * 50 * t);
    let v = 0;
    for (const [f, a] of [[50, 1.0], [100, 0.85], [150, 0.65], [200, 0.5], [300, 0.35], [450, 0.22]]) {
      v += a * Math.sin(TAU * f * t);
    }
    const chainRasp = (random() * 2 - 1) * 0.85 * pulse;
    out[i] = Math.tanh((v * 0.55 + chainRasp) * 1.9);
  }
  filter(out, rate, 'bp', 420, 0.55);
  return normalize(seamless(out, rate, 0.08), 0.65);
}

/** Six seconds of rain, blizzard or night, without a seam. */
export function weatherLoop(kind, rate) {
  const random = seeded(kind === 'rain' ? 61 : kind === 'night' ? 63 : 62), length = Math.floor(rate * 6), noise = () => Float32Array.from({ length }, () => random() * 2 - 1), out = new Float32Array(length);
  if (kind === 'night') { // crickets, two of them, and a little air
    const air = filter(noise(), rate, 'lp', () => 260, 0.8);
    for (let i = 0; i < length; i++) { const t = i / rate, a = (t * 1.5) % 1, b = (t * 1.1666667 + 0.4) % 1; out[i] = air[i] * 0.5 + (a < 0.3 ? 0.13 * Math.sin(TAU * 4300 * t) * Math.max(0, Math.sin(TAU * 30 * t)) * Math.sin(Math.PI * a / 0.3) : 0) + (b < 0.24 ? 0.08 * Math.sin(TAU * 3900 * t) * Math.max(0, Math.sin(TAU * 25 * t)) * Math.sin(Math.PI * b / 0.24) : 0); }
    return normalize(seamless(out, rate), 0.35);
  }
  const wind = filter(noise(), rate, 'lp', (t) => 420 + 260 * Math.sin((TAU * t) / 6) + (kind === 'blizzard' ? 260 : 0), 1.1), drops = filter(noise(), rate, 'hp', () => (kind === 'rain' ? 1700 : 3800), 0.7);
  for (let i = 0; i < length; i++) out[i] = wind[i] * (kind === 'rain' ? 0.7 : 1.5) * (0.7 + 0.3 * Math.sin(TAU * i / rate / 3)) + drops[i] * (kind === 'rain' ? 0.42 : 0.08);
  return normalize(seamless(out, rate), 0.6);
}
/** Seamless lub-dub low-HP heartbeat cycle (0.9 s). */
export function heartbeatLoop(rate) {
  const len = Math.floor(rate * 0.9);
  const out = new Float32Array(len);
  const beats = [[0.04, 62, 0.14, 1.0], [0.24, 52, 0.17, 0.76]];
  for (const [at, f0, dur, gain] of beats) {
    const start = Math.floor(at * rate);
    const n = Math.floor(dur * rate);
    for (let i = 0; i < n && start + i < len; i++) {
      const t = i / rate;
      const env = (t < 0.015 ? t / 0.015 : Math.exp(-(t - 0.015) / (dur * 0.34)));
      const freq = f0 * (1 - 0.42 * (t / dur));
      out[start + i] += Math.sin(TAU * freq * t) * env * gain;
    }
  }
  filter(out, rate, 'lp', 180, 0.8);
  return normalize(out, 0.72);
}

/** Looping background bed per map. */
export function ambientLoop(id, rate) {
  const random = seeded(id === 'city' ? 5 : 11);
  const length = Math.floor(rate * 8.5);
  const noise = () => Float32Array.from({ length }, () => random() * 2 - 1);
  const out = new Float32Array(length);
  if (id === 'city') {
    const wind = filter(noise(), rate, 'lp', (t) => 350 + 220 * Math.sin((TAU * t) / 8), 0.9);
    for (let i = 0; i < length; i++) {
      const t = i / rate;
      out[i] = wind[i] * (0.7 + 0.3 * Math.sin((TAU * t) / 4))
        + 0.035 * Math.sin(TAU * 55 * t) + 0.02 * Math.sin(TAU * 110 * t);
    }
  } else {
    const river = filter(noise(), rate, 'bp', 650, 0.5);
    const insects = filter(noise(), rate, 'bp', 5200, 9);
    for (let i = 0; i < length; i++) {
      const t = i / rate;
      const chirp = Math.max(0, Math.sin(TAU * 14 * t)) * (0.5 + 0.5 * Math.sin((TAU * t) / 2));
      out[i] = river[i] * 0.5 + insects[i] * chirp * 1.4 + 0.03 * Math.sin(TAU * 4300 * t) * chirp;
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
