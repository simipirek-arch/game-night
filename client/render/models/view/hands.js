// Closed hands for first person: palm, fingers and thumb blended around a handle that runs along Y through the origin.
import { blob, limb } from '../organic.js';

/**
 * bone = bone to attach to, s = +1 right hand, -1 left hand. grip = radius of the handle, size = scale of the hand,
 * fingers = how many, thick = radius of a finger. slant = lean of the handle, whose lower end is further back (radians).
 * wrap = the fingers go all the way round and end flat on the near side of the handle, all in leather (marked `finger`).
 */
export function fist(bone, s, { grip = 0.017, size = 1, fingers = 4, thick = 0.0125, thumb = true, slant = 0, wrap = false, at = [0, 0, 0] } = {}) {
  const p = (x, y, z) => [at[0] + s * x * size, at[1] + y * size, at[2] + z * size], g = grip / size, t = thick, list = [];
  list.push(blob(bone, p(0.012, -0.004, g + 0.024), [0.031 * size, 0.047 * size, 0.024 * size], { k: 0.02 * size }), blob(bone, p(g + 0.014, -0.002, 0.012), [0.017 * size, 0.045 * size, 0.032 * size], { k: 0.02 * size }));
  const gap = 0.092 / fingers;
  for (let i = 0; i < fingers; i++) {
    if (wrap) { list.push(...wrapped(bone, p, g, t * size, i, gap, slant, size)); continue; }
    const y = 0.0345 - i * gap, r = t * size * (i === fingers - 1 ? 0.88 : 1), k = 0.006 * size;
    list.push(limb(bone, p(g + 0.016, y, 0.004), p(g + 0.01, y - 0.001, -g - 0.012), r * 1.08, r * 1.04, { k }), ...tips(limb(bone, p(g + 0.009, y - 0.001, -g - 0.012), p(-g * 0.55, y - 0.002, -g - 0.013), r * 1.04, r, { k }), limb(bone, p(-g * 0.55, y - 0.002, -g - 0.013), p(-g - 0.011, y - 0.002, -g * 0.1), r, r * 0.86, { k })));
  }
  if (thumb) list.push(limb(bone, p(0.0, 0.034, g + 0.024), p(-g - 0.014, 0.046, g * 0.6), t * size * 1.25, t * size * 1.1, { k: 0.012 * size }), ...tips(limb(bone, p(-g - 0.014, 0.046, g * 0.6), p(-g - 0.009, 0.044, -g - 0.004), t * size * 1.08, t * size * 0.92, { k: 0.005 * size })));
  return list;
}
/** One finger from the knuckle round the front of the handle and back along its side; the longest one is the second. */
function wrapped(bone, p, g, r, i, gap, slant, size) {
  const [y, back, reach] = wrapRow(i, gap, slant), k = 0.007 * size, q = r * [1, 1.02, 0.98, 0.88][i];
  const a = p(g + 0.016, y + 0.001, 0.004 + back), b = p(g + 0.008, y, -g - 0.0115 + back), c = p(-g * 0.62, y - 0.001, -g - 0.0115 + back), d = p(-g - 0.0088, y - 0.002, -g * 0.55 + back), e = p(-g - 0.0068, y - 0.004, reach + back);
  return [limb(bone, a, b, q * 1.08, q * 1.05, { k }), limb(bone, b, c, q * 1.05, q * 1.02, { k }), limb(bone, c, d, q * 1.02, q, { k }), limb(bone, d, e, q, q * 0.84, { k: 0.005 * size })].map((v) => Object.assign(v, { finger: true }));
}
const wrapRow = (i, gap, slant) => { const y = 0.0345 - i * gap; return [y, -y * Math.tan(slant), [0.008, 0.0125, 0.011, 0.006][i]]; };

/** Marks what sticks out of a fingerless glove. */
export const tips = (...prims) => prims.map((q) => Object.assign(q, { bare: true }));

/** Where the claws of such a hand grow: [x, y, z] of the finger tips. */
export const fingerTips = (s, { grip = 0.017, size = 1, fingers = 4 }) => Array.from({ length: fingers }, (_, i) => [-s * (grip + 0.0105 * size), (0.0325 - i * (0.092 / fingers)) * size, 0.006 * size]);
