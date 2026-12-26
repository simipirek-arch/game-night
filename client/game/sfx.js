// Sound of the game: recorded samples where they are loaded, else the synthesized sounds of the audio module.
// Also plays names that the audio module may not have yet: unknown ones are skipped or replaced, without a warning.
import { AMBIENCE, MASTER, createSamples } from './samples.js';

/** Sounds added in version 2 and what is heard while neither samples nor the audio module know them (null = nothing). */
const NEW = {
  swing_light: 'throw', swing_heavy: 'throw', hit_flesh: 'hit', hit_metal: 'clang', kill_confirm: 'headshot',
  whoosh: null, shell: null, ricochet: null, splash: null, mantle: 'land', skid: null, chop: 'hit', stab: 'hit',
  bat_hit: 'kick', saw_start: 'growl', saw_stop: null, nail: 'shot_m4', sawnoff: 'shot_double', reflect: 'kick', stun: 'clang',
};

export function createSfx(audio) {
  return function sfx(name, options) {
    if (!(name in NEW) || audio.has?.(name)) audio.play(name, options);
    else if (NEW[name]) audio.play(NEW[name], options);
  };
}

const RELOADS = {
  ak: 'reload_rifle', m4: 'reload_rifle', burst: 'reload_rifle', dmr: 'reload_rifle', lmg: 'reload_rifle', minigun: 'reload_rifle',
  double: 'reload_shell', pump: 'reload_shell', autoshot: 'reload_shell', sawnoff: 'reload_shell',
  hunting: 'reload_bolt', awp: 'reload_bolt', lever: 'reload_shell', musket: 'reload_bolt',
};

/** The sample that stands for a sound of the game. */
function sampleName(name, { weapon, species } = {}) {
  if (name === 'reload') return RELOADS[weapon] ?? 'reload';
  if (name === 'growl') return `${species === 'bear' || species === 'wolf' ? species : Math.random() < 0.5 ? 'bear' : 'wolf'}_growl`;
  return name;
}

/** An audio module with the same interface as the given one that prefers recorded sounds. */
export function withSamples(synth) {
  const samples = createSamples();
  let volume = 0.7, master = null, wantAmbient = null;
  // The synthesized side must never stop a frame of the game.
  const quietly = (fn) => { try { fn(); } catch (e) { console.warn('audio:', e.message); } };
  samples.onAmbient = () => quietly(() => synth.setAmbient(null));

  function open() {
    // Shares the context of the audio module if it shows it, else it gets its own with the same limiter.
    let ctx = synth.context, out = synth.master;
    if (!ctx || !out) {
      const Context = window.AudioContext ?? window.webkitAudioContext;
      if (!Context) return;
      ctx = new Context({ latencyHint: 'interactive' });
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -14;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.2;
      limiter.connect(ctx.destination);
      out = master = ctx.createGain();
      master.gain.value = volume * MASTER;
      master.connect(limiter);
    }
    samples.attach(ctx, out);
  }

  const audio = Object.assign(Object.create(synth), {
    samples,
    unlock() {
      quietly(() => synth.unlock());
      if (!samples.context) open();
      else if (samples.context.state === 'suspended') samples.context.resume();
    },
    has: (name) => samples.has(sampleName(name)) || !!synth.has?.(name),
    play(name, options) {
      if (!samples.play(sampleName(name, options), options)) quietly(() => synth.play(name, options));
    },
    engine(on, speed, pos) {
      if (!on) { samples.engine(false); quietly(() => synth.engine(false)); }
      else if (samples.engine(on, speed, pos)) quietly(() => synth.engine(false));
      else quietly(() => synth.engine(on, speed, pos));
    },
    setAmbient(id) {
      const next = Object.hasOwn(AMBIENCE, id ?? '') ? id : null;
      if (next === wantAmbient) return;
      wantAmbient = next;
      quietly(() => synth.setAmbient(next));
      samples.setAmbient(next, samples.onAmbient);
    },
    setListener(pos, yaw) {
      samples.setListener(pos);
      const own = master && samples.context;
      if (own) {
        const l = own.listener, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
        if (l.positionX) {
          l.positionX.value = pos[0]; l.positionY.value = pos[1]; l.positionZ.value = pos[2];
          l.forwardX.value = fx; l.forwardY.value = 0; l.forwardZ.value = fz;
        } else { l.setPosition(pos[0], pos[1], pos[2]); l.setOrientation(fx, 0, fz, 0, 1, 0); }
      }
      quietly(() => synth.setListener(pos, yaw));
    },
    setVolume(value) {
      volume = Math.min(1, Math.max(0, value));
      if (master) master.gain.setTargetAtTime(volume * MASTER, samples.context.currentTime, 0.02);
      quietly(() => synth.setVolume(value));
    },
  });
  if (!synth.saw) audio.saw = samples.saw;
  return audio;
}
