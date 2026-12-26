// Shared helpers for players and wildlife. Both have: id, pos, vel, yaw, flags, hp, st, species, role.
import { ANIMALS, BOSS, F, HUNTER } from '../shared/defs.js';

export const isHunter = (a) => a.role === 'hunter';
/** May a hurt b, and does it want to? By default whoever has the other role; a mode can say otherwise. */
export const isFoe = (g, a, b) => a !== b && (g.mode.foes ? g.mode.foes(a, b) : a.role !== b.role);
/** Whom the wildlife goes after. */
export const isPrey = (g, a) => !a.wild && (a.role === 'hunter' || g.mode.rules.wildHuntsAll === true);
export const specOf = (a) => (isHunter(a) ? HUNTER : a.boss ? BOSS : ANIMALS[a.species]);
/** On the map and able to act. Nobody (null) is not. */
export const isAlive = (a) => a != null && a.st === 'alive' && a.online;
/** On the map: alive or bleeding out. */
export const inPlay = (a) => (a.st === 'alive' || a.st === 'down') && a.online;
/** Rabbit under the ground: only explosions reach it. */
export const isBurrowed = (a) => a.special?.type === 'burrow' || a.travel != null;
export const isCrouched = (a) => (a.flags & (F.CROUCH | F.SLIDE)) !== 0;

export function heightOf(a) {
  return isHunter(a) && isCrouched(a) ? HUNTER.crouchHeight : specOf(a).height;
}
export function centre(a) {
  return [a.pos[0], a.pos[1] + heightOf(a) / 2, a.pos[2]];
}
export function eyeOf(a) {
  const s = specOf(a);
  return [a.pos[0], a.pos[1] + (isHunter(a) && isCrouched(a) ? s.crouchEye : s.eye), a.pos[2]];
}
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const dist2d = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
export const nameOf = (a) => a.name ?? specOf(a).name;
