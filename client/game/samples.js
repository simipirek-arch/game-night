// Recorded CC0 sounds (client/assets, see docs/CREDITS.md) under the game's sound names. Files are fetched after the
// first click; until a file is there the caller keeps using the synthesized sound.
import { SOUNDS } from '../assets/manifest.js';

const BASE = 'assets/';
const SPATIAL = 24, FLAT = 12;
export const LOUD = /^(boom|shot_|sawnoff|nail|roar|howl|quake|horn|flip|thunder|plane)/;
/** The volume slider at 100 % gives this gain; the limiter behind it takes care of the peaks. */
export const MASTER = 1;

/**
 * How a sound spreads: ref = metres within which it is at full volume, limit = metres beyond which it is not heard,
 * air = how slowly the highs get lost,
 * roll = how fast it gets quieter. Shots tell the direction across a map of 512 m, steps end at about 25 m.
 */
export function hearing(name) {
  if (name.startsWith('step_')) return STEP_HEARING;
  return LOUD.test(name) ? LOUD_HEARING : NEAR_HEARING;
}
const STEP_HEARING = { ref: 6, limit: 28, air: 20 }, LOUD_HEARING = { ref: 18, roll: 0.6, limit: 450, air: 40 }, NEAR_HEARING = { ref: 5, limit: 90, air: 14 };
/** Steps of others are louder than the own ones and fade out before their limit. */
export function stepLevel(name, distance, others) {
  if (!others || !name.startsWith('step_')) return 1;
  return 1.6 * Math.min(1, (STEP_HEARING.limit - distance) / 10);
}

/** Loudness = loudest 50 ms (RMS) of the synthesized sound each name replaces, so both kinds are equally loud. */
const r = (loudness, ...layers) => ({ loudness, layers });
// layer: [sample, playback rate, share of the loudness, delay in seconds]
export const RECIPES = {
  shot_pistol: r(0.164, ['shot_pistol']),
  shot_deagle: r(0.287, ['shot_revolver', 0.84], ['shot_pistol', 0.7, 0.4]),
  shot_revolver: r(0.283, ['shot_revolver']),
  shot_autopistol: r(0.114, ['shot_pistol', 1.22]),
  shot_smg: r(0.117, ['shot_smg']),
  shot_uzi: r(0.14, ['shot_smg', 0.85]),
  shot_tommy: r(0.15, ['shot_smg', 0.74], ['shot_pistol', 0.8, 0.35]),
  shot_double: r(0.335, ['shot_shotgun', 0.82]),
  shot_pump: r(0.317, ['shot_shotgun'], ['reload_rack', 1, 0.3, 0.32]),
  shot_autoshot: r(0.27, ['shot_shotgun', 1.18]),
  shot_sawnoff: r(0.34, ['shot_shotgun', 0.92], ['shot_revolver', 0.7, 0.35]),
  shot_musket: r(0.38, ['shot_shotgun', 0.68], ['explosion', 1.5, 0.35]),
  shot_ak: r(0.223, ['shot_rifle', 0.94]),
  shot_m4: r(0.075, ['shot_silenced']),
  shot_burst: r(0.194, ['shot_m4', 1.08]),
  shot_lever: r(0.28, ['shot_rifle', 1.14], ['reload_rack', 1.15, 0.35, 0.22]),
  shot_hunting: r(0.321, ['shot_sniper', 1.18], ['bolt_click', 0.9, 0.2, 0.6]),
  shot_awp: r(0.378, ['shot_sniper', 0.84]),
  shot_dmr: r(0.266, ['shot_sniper', 1.04], ['shot_m4', 0.9, 0.3]),
  shot_minigun: r(0.117, ['shot_minigun']),
  shot_lmg: r(0.254, ['shot_rifle', 0.78]),
  shot_flamer: r(0.09, ['explosion', 2.3]),
  shot_harpoon: r(0.13, ['shot_silenced', 0.6], ['swing', 0.6, 0.8]),
  shot_netgun: r(0.13, ['swing', 0.55], ['shot_silenced', 0.75, 0.6]),
  nail: r(0.1, ['shot_silenced', 1.5], ['hit_metal', 1.7, 0.3]),
  sawnoff: r(0.34, ['shot_shotgun', 0.92], ['shot_revolver', 0.7, 0.35]),
  reload: r(0.07, ['reload_mag']),
  reload_rifle: r(0.07, ['reload_rifle']),
  reload_shell: r(0.07, ['reload_shell'], ['reload_shell', 1.05, 1, 0.5], ['reload_rack', 1, 1, 1.05]),
  reload_bolt: r(0.07, ['bolt_click'], ['reload_shell', 1, 1, 0.4], ['bolt_click', 0.85, 1, 1.0]),
  empty: r(0.048, ['bolt_click', 1.2]),
  shell: r(0.04, ['shell_drop', 1, 1, 0.25]),
  cash: r(0.13, ['cash']),
  click: r(0.041, ['ui_click']),
  denied: r(0.11, ['ui_error']),
  boom: r(0.424, ['explosion']),
  throw: r(0.122, ['swing', 0.85]),
  whoosh: r(0.09, ['swing', 0.65]),
  swing_light: r(0.11, ['swing', 1.15]),
  swing_heavy: r(0.15, ['swing', 0.68]),
  hit_flesh: r(0.2, ['hit_flesh']),
  stab: r(0.2, ['hit_flesh', 1.3], ['hit_metal', 1.8, 0.2]),
  chop: r(0.23, ['hit_flesh', 0.76], ['step_wood', 0.6, 0.6]),
  bat_hit: r(0.23, ['hit_flesh', 0.85], ['step_wood', 0.75, 0.8]),
  kick: r(0.2, ['hit_flesh', 0.68]),
  clang: r(0.184, ['clang']),
  reflect: r(0.24, ['clang', 1.35], ['swing', 1, 0.5]),
  stun: r(0.16, ['clang', 0.72]),
  hit_metal: r(0.16, ['hit_metal']),
  ricochet: r(0.1, ['hit_metal', 1.7]),
  truck_hit: r(0.3, ['hit_metal', 0.6], ['explosion', 1.8, 0.5]),
  splash: r(0.15, ['splash']),
  wolf_growl: r(0.2, ['wolf_growl']),
  bear_growl: r(0.22, ['bear_growl']),
  roar: r(0.36, ['bear_growl', 0.8], ['bear_growl', 0.62, 0.7, 0.12]),
  oink: r(0.22, ['boar_grunt']),
  step_snow: r(0.074, ['step_snow']),
  step_stone: r(0.061, ['step_stone']),
  step_concrete: r(0.065, ['step_stone', 0.9]),
  step_asphalt: r(0.063, ['step_stone', 0.82]),
  step_gravel: r(0.066, ['step_stone', 1.15], ['step_dirt', 1.3, 0.6]),
  step_roof: r(0.072, ['step_stone', 1.3], ['step_wood', 0.8, 0.5]),
  step_dirt: r(0.062, ['step_dirt']),
  step_mud: r(0.083, ['step_dirt', 0.72], ['splash', 1.6, 0.25]),
  step_sand: r(0.069, ['step_dirt', 1.25]),
  step_grass: r(0.069, ['step_grass']),
  step_wood: r(0.081, ['step_wood']),
  step_metal: r(0.072, ['step_metal']),
  step_water: r(0.075, ['splash', 1.5]),
};

/** Looping beds per map: [sample, loudness]. */
export const AMBIENCE = {
  city: [['amb_city_traffic', 0.035], ['amb_winter_wind', 0.045]],
  jungle: [['amb_jungle_birds', 0.04], ['amb_jungle_bugs', 0.022]],
  mountains: [['amb_winter_wind', 0.06]],
  dogpark: [['amb_city_traffic', 0.02], ['amb_jungle_birds', 0.022]],
  bay: [['amb_winter_wind', 0.03], ['amb_jungle_birds', 0.018]],
};
const CREST = 2.5;             // recordings of shots have sharp peaks; above this many times their loudness they are rounded off

export function loudness(data, rate) {
  const size = Math.min(data.length, Math.floor(rate * 0.05));
  let best = 0;
  for (let from = 0; from + size <= data.length; from += size >> 1) {
    let sum = 0;
    for (let i = from; i < from + size; i++) sum += data[i] * data[i];
    best = Math.max(best, sum / size);
  }
  return Math.sqrt(best);
}

export function createSamples() {
  let ctx = null, out = null, listener = [0, 0, 0];
  const bank = new Map();    // sample -> [{buffer, norm, peak}], only when all variants are decoded
  const loading = new Map(); // sample -> Promise
  const queue = [];
  let running = 0;
  const pools = { spatial: [], flat: [] };
  let ambientId = null, ambient = null; // {loops}
  let motor = null;

  function next() {
    while (running < 4 && queue.length) {
      const job = queue.shift();
      running++;
      job().finally(() => { running--; next(); });
    }
  }
  async function decode(file) {
    const res = await fetch(BASE + file);
    if (!res.ok) throw new Error(`${res.status} ${file}`);
    const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
    const data = buffer.getChannelData(0), limit = CREST * loudness(data, buffer.sampleRate);
    let peak = 0;
    for (let i = 0; i < data.length; i++) {
      if (limit) data[i] = limit * Math.tanh(data[i] / limit);
      peak = Math.max(peak, Math.abs(data[i]));
    }
    return { buffer, peak: peak || 1, norm: 1 / (loudness(data, buffer.sampleRate) || 1) };
  }
  /** Resolves to true when the sample can be played. */
  function load(name) {
    if (!ctx || !SOUNDS[name]) return Promise.resolve(false);
    let job = loading.get(name);
    if (!job) {
      loading.set(name, job = new Promise((resolve) => {
        queue.push(() => Promise.all(SOUNDS[name].files.map(decode))
          .then((variants) => { bank.set(name, variants); resolve(true); })
          .catch((e) => { console.warn(`Sound ${name}: ${e.message}`); resolve(false); }));
      }));
      next();
    }
    return job;
  }

  const has = (name) => !!RECIPES[name]?.layers.every(([s]) => bank.has(s));

  function voice(spatial) {
    const pool = spatial ? pools.spatial : pools.flat, limit = spatial ? SPATIAL : FLAT, t = ctx.currentTime;
    let v = pool.find((x) => x.until <= t);
    if (!v && pool.length < limit) {
      v = { gain: ctx.createGain(), until: 0, source: null };
      if (spatial) {
        v.filter = ctx.createBiquadFilter();
        v.panner = ctx.createPanner();
        v.panner.panningModel = 'equalpower';
        v.panner.distanceModel = 'inverse';
        v.gain.connect(v.filter).connect(v.panner).connect(out);
      } else v.gain.connect(out);
      pool.push(v);
    }
    v ??= pool.reduce((a, b) => (b.until < a.until ? b : a));
    if (v.source) { v.source.onended = null; v.source.stop(); v.source.disconnect(); v.source = null; }
    return v;
  }

  function place(panner, pos) {
    if (panner.positionX) { panner.positionX.value = pos[0]; panner.positionY.value = pos[1]; panner.positionZ.value = pos[2]; } else panner.setPosition(...pos);
  }

  /** False when this name has no loaded sample. */
  function play(name, { pos, vol = 1, rate } = {}) {
    if (!ctx || !has(name)) return false;
    const recipe = RECIPES[name], { ref, limit, air, roll = 1 } = hearing(name);
    const distance = pos ? Math.hypot(pos[0] - listener[0], pos[2] - listener[2]) : 0;
    if (distance > limit) return true;
    vol *= stepLevel(name, distance, !!pos);
    const pitch = rate ?? 0.95 + Math.random() * 0.1;
    for (const [sample, speed = 1, share = 1, delay = 0] of recipe.layers) {
      const variants = bank.get(sample);
      const s = variants[Math.floor(Math.random() * variants.length)];
      const v = voice(!!pos), source = ctx.createBufferSource();
      source.buffer = s.buffer;
      source.playbackRate.value = speed * pitch;
      // Never above full scale, however quiet the recording is on average.
      v.gain.gain.value = Math.min(recipe.loudness * s.norm * share, 1 / s.peak) * vol;
      if (pos) {
        v.panner.refDistance = ref; v.panner.rolloffFactor = roll;
        place(v.panner, pos);
        v.filter.frequency.value = distance < 8 ? 20000 : Math.max(900, 20000 / (1 + (distance - 8) / air)); // the air swallows the highs
      }
      source.connect(v.gain);
      source.start(ctx.currentTime + delay);
      v.source = source;
      v.until = ctx.currentTime + delay + s.buffer.duration / source.playbackRate.value;
      source.onended = () => { source.disconnect(); if (v.source === source) { v.source = null; v.until = 0; } };
    }
    return true;
  }

  // --- loops ---
  function loop(sample, destination) {
    const s = bank.get(sample)[0], source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = s.buffer;
    source.loop = true;
    Object.assign(source, SOUNDS[sample].loop);
    gain.gain.value = 0;
    source.connect(gain).connect(destination);
    source.start(0, source.loopStart);
    return { source, gain, level: (v) => v * s.norm };
  }
  function stop({ source, gain }) {
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.stop(ctx.currentTime + 0.5);
  }

  /** onReady() is called when the recorded beds take over. */
  function setAmbient(id, onReady) {
    const want = AMBIENCE[id] ? id : null;
    if (want === ambientId) return;
    ambientId = want;
    ambient?.forEach(stop);
    ambient = null;
    if (want) startAmbient(onReady);
  }
  function startAmbient(onReady) {
    const id = ambientId, beds = AMBIENCE[id];
    Promise.all(beds.map(([s]) => load(s))).then((ok) => {
      if (ambientId !== id || ambient || !ok.every(Boolean)) return;
      ambient = beds.map(([sample, level]) => {
        const l = loop(sample, out);
        l.gain.gain.setTargetAtTime(l.level(level), ctx.currentTime, 0.8);
        return l;
      });
      onReady?.();
    });
  }

  const engineReady = () => bank.has('engine_idle') && bank.has('engine_drive');
  /** False while the files are not there. speed in m/s. */
  function engine(on, speed = 0, pos) {
    if (!ctx) return false;
    if (!on) {
      if (motor) { motor.loops.forEach(stop); motor.panner.disconnect(); motor = null; }
      return true;
    }
    if (!engineReady()) { load('engine_idle'); load('engine_drive'); load('engine_start'); return false; }
    if (!motor) {
      const panner = ctx.createPanner();
      panner.panningModel = 'equalpower';
      panner.distanceModel = 'inverse';
      panner.refDistance = 8;
      panner.connect(out);
      place(panner, pos ?? listener);
      motor = { panner, loops: [loop('engine_idle', panner), loop('engine_drive', panner)], pace: -1 };
      const start = bank.get('engine_start')?.[0];
      if (start) {
        const source = ctx.createBufferSource(), gain = ctx.createGain();
        source.buffer = start.buffer;
        gain.gain.value = 0.09 * start.norm;
        source.connect(gain).connect(panner);
        source.start();
      }
    }
    place(motor.panner, pos ?? listener);
    const pace = Math.min(1.2, Math.abs(speed) / 21);
    if (Math.abs(pace - motor.pace) > 0.02) { // called every frame: only schedule real changes
      motor.pace = pace;
      const [idle, drive] = motor.loops, mix = Math.min(1, pace * 2.5), t = ctx.currentTime;
      idle.gain.gain.setTargetAtTime(idle.level(0.05 * (1 - mix)), t, 0.12);
      drive.gain.gain.setTargetAtTime(drive.level((0.055 + pace * 0.035) * mix), t, 0.12);
      idle.source.playbackRate.setTargetAtTime(1 + pace * 0.8, t, 0.12);
      drive.source.playbackRate.setTargetAtTime(0.8 + pace * 0.8, t, 0.12);
    }
    return true;
  }

  const saws = new Map(); // owner -> {loop, panner, load}
  /** A chainsaw made of the engine recording, for an audio module without its own. */
  function saw(id, on, work = 0, pos) {
    let s = saws.get(id);
    if (!on) {
      if (s) { stop(s.loop); s.panner?.disconnect(); saws.delete(id); }
      return;
    }
    if (!ctx) return;
    if (!bank.has('engine_drive')) { load('engine_drive'); return; }
    if (!s) {
      let panner = null;
      if (pos) {
        panner = ctx.createPanner();
        panner.panningModel = 'equalpower';
        panner.distanceModel = 'inverse';
        panner.refDistance = 4;
        panner.connect(out);
      }
      saws.set(id, s = { panner, loop: loop('engine_drive', panner ?? out), work: -1 });
    }
    if (s.panner && pos) place(s.panner, pos);
    if (s.work === work) return;
    s.work = work;
    s.loop.gain.gain.setTargetAtTime(s.loop.level(0.11 + work * 0.07), ctx.currentTime, 0.05);
    s.loop.source.playbackRate.setTargetAtTime(2.6 - work * 0.7, ctx.currentTime, 0.08);
  }

  return {
    has, play, engine, setAmbient, saw, load,
    get context() { return ctx; },
    /** context and destination come from the owner; call once, from a user gesture. */
    attach(context, destination) {
      ctx = context;
      out = destination;
      for (const { layers } of Object.values(RECIPES)) for (const [name] of layers) load(name);
      if (ambientId) startAmbient(this.onAmbient);
    },
    setListener(pos) { listener = [pos[0], pos[1], pos[2]]; },
    onAmbient: null,
  };
}
