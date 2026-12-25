// WebAudio playback of the synthesized sounds: positional one-shots, engine loop and ambience.
import { renderAll, engineLoop, ambientLoop, ambientEvents } from './sounds.js';

const MAX_VOICES = 32;
const MAX_HEARING = 160; // metres
const RATE = 32000; // buffers are synthesized at this rate to keep unlock() short
const LOUD = /^(boom|shot_|roar|howl|quake|horn|flip)/;

export function createAudio() {
  let ctx = null;
  let master = null;
  let bank = null;
  let volume = 0.7;
  let listener = { pos: [0, 0, 0], yaw: 0 };
  let ambientId = null;
  let ambient = null; // { source, gain, timer }
  let motor = null; // { source, gain, panner, rate }
  const voices = [];
  const warned = new Set();

  const toBuffer = (data) => {
    const buffer = ctx.createBuffer(1, data.length, RATE);
    buffer.copyToChannel(data, 0);
    return buffer;
  };

  function createPanner(pos, loud) {
    const panner = ctx.createPanner();
    panner.panningModel = 'equalpower';
    panner.distanceModel = 'inverse';
    panner.refDistance = loud ? 12 : 4;
    panner.rolloffFactor = 1;
    place(panner, pos);
    panner.connect(master);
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

  function release(voice) {
    const index = voices.indexOf(voice);
    if (index >= 0) voices.splice(index, 1);
    voice.source.disconnect();
    voice.gain.disconnect();
    voice.panner?.disconnect();
  }

  function playBuffer(buffer, { pos, vol = 1, rate = 1, loud = false }) {
    if (voices.length >= MAX_VOICES) {
      const oldest = voices[0];
      oldest.source.onended = null;
      oldest.source.stop();
      release(oldest);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    const panner = pos ? createPanner(pos, loud) : null;
    source.connect(gain).connect(panner ?? master);
    const voice = { source, gain, panner };
    source.onended = () => release(voice);
    voices.push(voice);
    source.start();
  }

  function play(name, { pos, vol = 1, rate } = {}) {
    if (!ctx) return;
    const variants = bank.get(name);
    if (!variants) {
      if (!warned.has(name)) {
        warned.add(name);
        console.warn(`Unknown sound: ${name}`);
      }
      return;
    }
    const loud = LOUD.test(name);
    // Do not spend a voice on something too far away to hear.
    const limit = loud ? MAX_HEARING * 2 : MAX_HEARING / 2;
    if (pos && Math.hypot(pos[0] - listener.pos[0], pos[2] - listener.pos[2]) > limit) return;
    const buffer = variants[Math.floor(Math.random() * variants.length)];
    // A little pitch variation keeps repeated shots and steps from sounding mechanical.
    playBuffer(buffer, { pos, vol, loud, rate: rate ?? 0.96 + Math.random() * 0.08 });
  }

  function loopSource(data, gain, destination) {
    const source = ctx.createBufferSource();
    source.buffer = toBuffer(data);
    source.loop = true;
    source.connect(gain).connect(destination);
    source.start();
    return source;
  }

  function stopLoop(loop) {
    loop.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    loop.source.stop(ctx.currentTime + 0.5);
    loop.source.onended = () => {
      loop.source.disconnect();
      loop.gain.disconnect();
      loop.panner?.disconnect();
    };
  }

  function startAmbient() {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(0.35, ctx.currentTime, 0.8);
    const source = loopSource(ambientLoop(ambientId, RATE), gain, master);
    const events = ambientEvents(ambientId, RATE).map(toBuffer);
    const current = { source, gain, timer: 0 };
    const [min, spread] = ambientId === 'city' ? [14, 25] : [2, 6]; // seconds between events
    const schedule = () => {
      current.timer = setTimeout(() => {
        const angle = Math.random() * Math.PI * 2;
        const pos = [listener.pos[0] + Math.cos(angle) * 12, listener.pos[1] + 5, listener.pos[2] + Math.sin(angle) * 12];
        if (ctx.state === 'running') playBuffer(events[Math.floor(Math.random() * events.length)], { pos, vol: 0.5 });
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
      stopLoop(ambient);
      ambient = null;
    }
    if (next) startAmbient();
  }

  /** speed in m/s; pos is the truck position (omit for a non-positional engine). */
  function engine(on, speed = 0, pos) {
    if (!ctx) return;
    if (!on) {
      if (motor) {
        stopLoop(motor);
        motor = null;
      }
      return;
    }
    if (!motor) {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const panner = createPanner(pos ?? listener.pos, false);
      motor = { gain, panner, source: loopSource(engineLoop(RATE), gain, panner), rate: 0 };
    }
    place(motor.panner, pos ?? listener.pos);
    const pace = Math.min(1.2, Math.abs(speed) / 21);
    const rate = 0.8 + pace * 1.3;
    // Only schedule automation when the pitch changes noticeably; this is called every frame.
    if (Math.abs(rate - motor.rate) > 0.02) {
      motor.rate = rate;
      motor.source.playbackRate.setTargetAtTime(rate, ctx.currentTime, 0.12);
      motor.gain.gain.setTargetAtTime(0.35 + pace * 0.35, ctx.currentTime, 0.12);
    }
  }

  /** Call from a user gesture. Safe to call repeatedly. */
  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const Context = window.AudioContext ?? window.webkitAudioContext;
    if (!Context) return;
    ctx = new Context({ latencyHint: 'interactive' });
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.ratio.value = 8;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.2;
    compressor.connect(ctx.destination);
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(compressor);
    bank = new Map([...renderAll(RATE)].map(([name, variants]) => [name, variants.map(toBuffer)]));
    applyListener();
    if (ctx.state === 'suspended') ctx.resume();
    if (ambientId) startAmbient();
  }

  return {
    unlock,
    play,
    engine,
    setAmbient,
    setListener(pos, yaw) {
      listener = { pos: [pos[0], pos[1], pos[2]], yaw };
      if (ctx) applyListener();
    },
    setVolume(value) {
      volume = Math.min(1, Math.max(0, value));
      if (master) master.gain.setTargetAtTime(volume, ctx.currentTime, 0.02);
    },
  };
}
