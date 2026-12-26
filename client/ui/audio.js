// WebAudio playback v2: positional one-shots with distance lowpass, explosion ducking,
// voice limit, compressor (no clipping), truck engine, chainsaw idle/rev/load loops, heartbeat and playful music loops.
import { LOUD, MASTER, hearing, loudness, stepLevel } from '../game/samples.js';
import { renderAll, engineLoop, sawLoop, heartbeatLoop, ambientLoop, ambientEvents, weatherLoop, MUSIC_NAMES, SOUND_NAMES } from './sounds.js';

const MAX_VOICES = 32;
const RATE = 24000; // fast synthesis (< 200 ms unlock) while preserving crisp transients up to 12 kHz
/** Loudness (RMS of the loudest 50 ms) of what is only synthesized, next to shots of 0.12 (submachine gun) to 0.38 (big rifle). */
const LEVELS = {
  boom: 0.42, quake: 0.36, flip: 0.28, roar: 0.36, howl: 0.24, growl: 0.2, horn: 0.2, truck_hit: 0.26,
  shot_railgun: 0.3, shot_ducknade: 0.2, shot_crossbow: 0.09, shot_c4: 0.1, shot_mine: 0.1, shot_egg: 0.1, shot_dynamite: 0.1, shot_flamer: 0.09,
  saw_start: 0.13, saw_stop: 0.1, dive: 0.16, tough: 0.16, dig: 0.13, squeak: 0.15, quack: 0.18, oink: 0.18, bite: 0.17, kick: 0.2, stun: 0.16, splash: 0.15,
  hurt: 0.17, down: 0.17, revive: 0.13, low_hp: 0.13, hit: 0.13, headshot: 0.15, kill_confirm: 0.14,
  round_start: 0.15, round_end: 0.14, win: 0.15, lose: 0.14, buy: 0.11, cash: 0.13, denied: 0.11, pickup: 0.11, land: 0.12,
  thunder: 0.4, thunder_far: 0.2, crackle: 0.12, sparkle: 0.09, plane: 0.2, crate_open: 0.16, jump: 0.05, slide: 0.07, tick: 0.09,
};
const MAKEUP = 0.846, CLIP_RANGE = 4; // measured for the settings in createLimiter()
const DUCKING = /^(boom|quake)$/;
const MUSIC_SET = new Set(MUSIC_NAMES);
const NAMES = new Set(SOUND_NAMES);

/**
 * Keeps the sum of all sounds under full scale: a compressor that touches loud moments only, and behind it a curve that
 * rounds off what is too fast for the compressor. Returns the node to connect to.
 */
export function createLimiter(ctx) {
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -4;
  compressor.knee.value = 4;
  compressor.ratio.value = 12;
  compressor.attack.value = 0.002;
  compressor.release.value = 0.16;
  // Browsers make a compressed signal louder again by a fixed amount (0.6 of the reduction at full scale): take that back.
  const even = ctx.createGain();
  even.gain.value = MAKEUP;
  const clip = ctx.createWaveShaper(), curve = new Float32Array(4097), knee = 0.8, top = 0.97;
  for (let i = 0; i < curve.length; i++) {
    const x = (i / 2048 - 1) * CLIP_RANGE, a = Math.abs(x);
    curve[i] = Math.sign(x) * (a < knee ? a : knee + (top - knee) * Math.tanh((a - knee) / (top - knee)));
  }
  clip.curve = curve;
  // The curve covers -1..1: scale larger peaks into it.
  even.gain.value /= CLIP_RANGE;
  compressor.connect(even).connect(clip).connect(ctx.destination);
  return compressor;
}

export function createAudio() {
  let ctx = null;
  let master = null;
  let duckBus = null;
  let musicGain = null;
  let bank = null;
  let sawBuffer = null;
  let heartBuffer = null;

  let volume = 0.7;
  let musicVolume = 0.35;
  let listener = { pos: [0, 0, 0], yaw: 0 };
  let ambientId = null;
  let ambient = null; // { source, gain, timer }
  let weatherId = null, sky = null; // { source, gain }: rain, a snow storm, a night
  let musicId = null;
  let music = null; // { source, gain }
  let motor = null; // { source, gain, panner, rate }
  let heart = null; // { source, gain, rate, intensity }
  const saws = new Map(); // id -> { source, filter, gain, panner, load }
  const voices = [];
  const warned = new Set();

  const toBuffer = (data) => {
    const buffer = ctx.createBuffer(1, data.length, RATE);
    buffer.copyToChannel(data, 0);
    return buffer;
  };

  function createPanner(pos, ref, destination, roll = 1) {
    const panner = ctx.createPanner();
    panner.panningModel = 'equalpower';
    panner.distanceModel = 'inverse';
    panner.refDistance = ref;
    panner.rolloffFactor = roll;
    place(panner, pos);
    panner.connect(destination);
    return panner;
  }

  function place(panner, pos) {
    if (panner.positionX) {
      panner.positionX.value = pos[0];
      panner.positionY.value = pos[1];
      panner.positionZ.value = pos[2];
    } else {
      panner.setPosition(pos[0], pos[1], pos[2]);
    }
  }

  function applyListener() {
    const { pos, yaw } = listener;
    const l = ctx.listener;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    if (l.positionX) {
      l.positionX.value = pos[0];
      l.positionY.value = pos[1];
      l.positionZ.value = pos[2];
      l.forwardX.value = fx;
      l.forwardY.value = 0;
      l.forwardZ.value = fz;
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    } else {
      l.setPosition(pos[0], pos[1], pos[2]);
      l.setOrientation(fx, 0, fz, 0, 1, 0);
    }
  }

  /** Briefly dips music, ambience and quieter SFX under nearby explosions so booms punch without clipping. */
  function duckUnder(dist) {
    if (!duckBus || !ctx) return;
    const proximity = Math.max(0, 1 - dist / 65);
    if (proximity <= 0.05) return;
    const target = Math.max(0.28, 1 - proximity * 0.68);
    const now = ctx.currentTime;
    duckBus.gain.cancelScheduledValues(now);
    duckBus.gain.setTargetAtTime(target, now, 0.015);
    duckBus.gain.setTargetAtTime(1, now + 0.14, 0.32);
  }

  function release(voice) {
    const index = voices.indexOf(voice);
    if (index >= 0) voices.splice(index, 1);
    voice.source.disconnect();
    voice.gain.disconnect();
    voice.filter?.disconnect();
    voice.panner?.disconnect();
  }

  function playBuffer(buffer, { pos, vol = 1, rate = 1, ref = 4, roll = 1, dist = 0, air = 14, bypassDuck = false }) {
    if (voices.length >= MAX_VOICES) {
      const oldest = voices[0];
      oldest.source.onended = null;
      try { oldest.source.stop(); } catch { /* already stopped */ }
      release(oldest);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = Math.min(1.5, Math.max(0, vol));

    const bus = bypassDuck ? master : duckBus;
    let last = source;
    let lpFilter = null;
    // Distance lowpass: air absorbs highs as sounds get farther away.
    if (pos && dist > 14) {
      lpFilter = ctx.createBiquadFilter();
      lpFilter.type = 'lowpass';
      lpFilter.frequency.value = Math.max(900, 20000 / (1 + (dist - 8) / air));
      lpFilter.Q.value = 0.7;
      last.connect(lpFilter);
      last = lpFilter;
    }
    last.connect(gain);
    const panner = pos ? createPanner(pos, ref, bus, roll) : null;
    gain.connect(panner ?? bus);

    const voice = { source, gain, filter: lpFilter, panner };
    source.onended = () => release(voice);
    voices.push(voice);
    source.start();
  }

  function play(name, { pos, vol = 1, rate } = {}) {
    if (MUSIC_SET.has(name)) {
      setMusic(name);
      return;
    }
    if (!ctx) return;
    const variants = bank.get(name);
    if (!variants) {
      if (!warned.has(name)) {
        warned.add(name);
        console.warn(`Unknown sound: ${name}`);
      }
      return;
    }
    const { ref, limit, air, roll } = hearing(name);
    const dist = pos ? Math.hypot(pos[0] - listener.pos[0], pos[1] - listener.pos[1], pos[2] - listener.pos[2]) : 0;
    if (pos && dist > limit) return;
    const isExplosion = DUCKING.test(name);
    if (isExplosion) duckUnder(dist);
    const buffer = variants[Math.floor(Math.random() * variants.length)];
    playBuffer(buffer, {
      pos, vol: vol * buffer.level * stepLevel(name, dist, !!pos), ref, dist, air, roll,
      bypassDuck: isExplosion,
      rate: rate ?? 0.96 + Math.random() * 0.08,
    });
  }

  function loopSource(buffer, gain, destination) {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain).connect(destination);
    source.start();
    return source;
  }

  function stopLoop(loop, fade = 0.1) {
    if (!ctx || !loop) return;
    const now = ctx.currentTime;
    loop.gain.gain.setTargetAtTime(0, now, fade);
    try { loop.source.stop(now + fade * 4.5); } catch { /* ignore */ }
    loop.source.onended = () => {
      loop.source.disconnect();
      loop.filter?.disconnect();
      loop.gain.disconnect();
      loop.panner?.disconnect();
    };
  }

  function startAmbient() {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(0.32, ctx.currentTime, 0.8);
    const source = loopSource(toBuffer(ambientLoop(ambientId, RATE)), gain, duckBus);
    const events = ambientEvents(ambientId, RATE).map(toBuffer);
    const current = { source, gain, timer: 0 };
    const [min, spread] = ambientId === 'city' ? [14, 25] : [2, 6];
    const schedule = () => {
      current.timer = setTimeout(() => {
        const angle = Math.random() * Math.PI * 2;
        const pos = [listener.pos[0] + Math.cos(angle) * 12, listener.pos[1] + 5, listener.pos[2] + Math.sin(angle) * 12];
        if (ctx.state === 'running') playBuffer(events[Math.floor(Math.random() * events.length)], { pos, vol: 0.45, dist: 12 });
        schedule();
      }, (min + Math.random() * spread) * 1000);
    };
    schedule();
    ambient = current;
  }

  function setAmbient(id) {
    const next = id === 'city' || id === 'jungle' ? id : null;
    if (next === ambientId) return;
    ambientId = next;
    if (!ctx) return;
    if (ambient) {
      clearTimeout(ambient.timer);
      stopLoop(ambient, 0.12);
      ambient = null;
    }
    if (next) startAmbient();
  }

  function startWeather() {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(weatherId === 'night' ? 0.12 : 0.24, ctx.currentTime, 1);
    sky = { gain, source: loopSource(toBuffer(weatherLoop(weatherId, RATE)), gain, duckBus) };
  }
  /** 'rain' | 'blizzard' | 'night' | null, over the sounds of the place. */
  function weather(id) {
    if ((id ?? null) === weatherId) return;
    weatherId = id ?? null;
    if (!ctx) return;
    if (sky) { stopLoop(sky, 0.6); sky = null; }
    if (weatherId) startWeather();
  }

  function startMusic(id) {
    const variants = bank?.get(id);
    if (!variants?.length) return;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(1, ctx.currentTime, 0.45);
    const source = loopSource(variants[0], gain, musicGain);
    music = { source, gain };
  }

  /** id: 'music_prep' | 'music_live' | 'music_last30' | 'prep' | 'live' | 'last30' | null */
  function setMusic(id) {
    const norm = !id ? null : (MUSIC_SET.has(id) ? id : MUSIC_SET.has(`music_${id}`) ? `music_${id}` : null);
    if (norm === musicId) return;
    musicId = norm;
    if (!ctx) return;
    if (music) {
      stopLoop(music, 0.25);
      music = null;
    }
    if (norm) startMusic(norm);
  }

  /** Truck engine loop. speed in m/s; pos is truck position. */
  function engine(on, speed = 0, pos) {
    if (!ctx) return;
    if (!on) {
      if (motor) {
        stopLoop(motor, 0.1);
        motor = null;
      }
      return;
    }
    if (!motor) {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const panner = createPanner(pos ?? listener.pos, 8, duckBus);
      motor = { gain, panner, source: loopSource(toBuffer(engineLoop(RATE)), gain, panner), rate: 0 };
    }
    place(motor.panner, pos ?? listener.pos);
    const pace = Math.min(1.2, Math.abs(speed) / 21);
    const rate = 0.8 + pace * 1.3;
    if (Math.abs(rate - motor.rate) > 0.02) {
      motor.rate = rate;
      motor.source.playbackRate.setTargetAtTime(rate, ctx.currentTime, 0.12);
      motor.gain.gain.setTargetAtTime(0.11 + pace * 0.09, ctx.currentTime, 0.12);
    }
  }

  /** Chainsaw continuous loop per actor id: idle (load=0), rev (0.1..0.6), cutting load (0.6..1). */
  function saw(id, on, load = 0, pos) {
    if (!ctx) return;
    const key = id ?? 'self';
    if (!on) {
      const existing = saws.get(key);
      if (existing) {
        stopLoop(existing, 0.06);
        saws.delete(key);
      }
      return;
    }
    let entry = saws.get(key);
    if (!entry) {
      sawBuffer ??= toBuffer(sawLoop(RATE));
      const source = ctx.createBufferSource();
      source.buffer = sawBuffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1200;
      filter.Q.value = 1.1;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const panner = pos ? createPanner(pos, 6, duckBus) : null;
      source.connect(filter).connect(gain).connect(panner ?? duckBus);
      source.start();
      entry = { source, filter, gain, panner, load: -1 };
      saws.set(key, entry);
    }
    if (entry.panner && pos) place(entry.panner, pos);
    const clamped = Math.min(1, Math.max(0, Number(load) || 0));
    if (Math.abs(clamped - entry.load) > 0.02) {
      entry.load = clamped;
      const now = ctx.currentTime;
      const rate = 0.78 + clamped * 0.72;
      const cutoff = 1100 + clamped * 3700;
      const vol = 0.18 + clamped * 0.24; // heard for minutes: under the shots, over the ambience
      entry.source.playbackRate.setTargetAtTime(rate, now, 0.07);
      entry.filter.frequency.setTargetAtTime(cutoff, now, 0.07);
      entry.gain.gain.setTargetAtTime(vol, now, 0.07);
    }
  }

  /** Low-HP heartbeat loop; intensity 0..1 (0 stops it). */
  function heartbeat(intensity = 0) {
    if (!ctx) return;
    const clamped = Math.min(1, Math.max(0, Number(intensity) || 0));
    if (clamped <= 0.05) {
      if (heart) {
        stopLoop(heart, 0.15);
        heart = null;
      }
      return;
    }
    if (!heart) {
      heartBuffer ??= toBuffer(heartbeatLoop(RATE));
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const source = loopSource(heartBuffer, gain, master);
      heart = { source, gain, intensity: -1 };
    }
    if (Math.abs(clamped - heart.intensity) > 0.03) {
      heart.intensity = clamped;
      const now = ctx.currentTime;
      heart.gain.gain.setTargetAtTime(0.08 + clamped * 0.2, now, 0.14);
      heart.source.playbackRate.setTargetAtTime(0.86 + clamped * 0.48, now, 0.18);
    }
  }

  /** Call from a user gesture. Safe to call repeatedly. Runs well under 1 s. */
  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const Context = window.AudioContext ?? window.webkitAudioContext;
    if (!Context) return;
    ctx = new Context({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = volume * MASTER;
    master.connect(createLimiter(ctx));

    duckBus = ctx.createGain();
    duckBus.gain.value = 1;
    duckBus.connect(master);

    musicGain = ctx.createGain();
    musicGain.gain.value = musicVolume * 0.6;
    musicGain.connect(duckBus);

    bank = new Map([...renderAll(RATE)].map(([name, variants]) => [name, variants.map((data) => {
      const buffer = toBuffer(data), want = LEVELS[name];
      buffer.level = want ? want / (loudness(data, RATE) || 1) : 1;
      return buffer;
    })]));
    applyListener();
    if (ctx.state === 'suspended') ctx.resume();
    if (ambientId) startAmbient();
    if (musicId) startMusic(musicId);
    if (weatherId) startWeather();
  }

  return {
    /** The audio graph after unlock(), for sounds from elsewhere (recorded samples). */
    get context() { return ctx; },
    get master() { return master; },
    has: (name) => NAMES.has(name),
    unlock,
    play,
    engine,
    saw,
    heartbeat,
    weather,
    setAmbient,
    setMusic,
    setListener(pos, yaw) {
      listener = { pos: [pos[0], pos[1], pos[2]], yaw };
      if (ctx) applyListener();
    },
    setVolume(value) {
      volume = Math.min(1, Math.max(0, Number(value) || 0));
      if (master) master.gain.setTargetAtTime(volume * MASTER, ctx.currentTime, 0.02);
    },
    setMusicVolume(value) {
      musicVolume = Math.min(1, Math.max(0, Number(value) || 0));
      if (musicGain) musicGain.gain.setTargetAtTime(musicVolume * 0.6, ctx.currentTime, 0.04);
    },
  };
}
