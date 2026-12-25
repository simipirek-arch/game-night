// Plays sounds that the audio module may not have yet: unknown names are skipped or replaced, without a warning.

/** Sounds added in version 2 and what is heard while the audio module does not know them (null = nothing). */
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
