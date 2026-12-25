// Palette and parts shared by several guns.
// Gun space: origin = centre of the right hand's grip, barrel towards -Z, metres.
import { glow } from '../rig.js';

export const C = {
  black: 0x23262b, dark: 0x343a42, steel: 0x59626d, light: 0x98a2ad, chrome: 0xc9d1d8,
  wood: 0x9a5f31, woodDark: 0x6b3d1f, woodLight: 0xc08a4e, brass: 0xd8a03a, gold: 0xe6b437,
  sand: 0xc9ae7c, olive: 0x5f6f3a, oliveDark: 0x46522c, green: 0x4f9d45, red: 0xc8372d, redDark: 0x8f231d,
  orange: 0xff8a2b, yellow: 0xf4c430, white: 0xf1ede2, blue: 0x3f7fc4, pink: 0xf29bb3,
  lens: glow(0x3a6a8c), dotRed: glow(0xff3b30), dotGreen: glow(0x7dff6a), coil: glow(0x37d6ff),
};

/** Slanted pistol grip around the origin. */
export function grip(b, color, { h = 0.115, w = 0.034, d = 0.048, slant = 0.22, y = 0, z = 0 } = {}) {
  b.box([w, h, d], color, [0, y, z], { r: [-slant, 0, 0], bevel: 0.009, taperY: [1, 0.92] });
}

/** Trigger guard and trigger just in front of the grip. */
export function trigger(b, y = 0.032, z = -0.047, color = C.black) {
  b.ring(0.023, 0.0035, color, [0, y, z], { r: [0, Math.PI / 2, 0], seg: 10, tubeSeg: 4 });
  b.box([0.007, 0.026, 0.007], C.light, [0, y + 0.004, z + 0.005], { r: [0.25, 0, 0] });
}

/** Iron sights: rear notch and front post, both reaching `y`. */
export function irons(b, y, zRear, zFront, base, dot = C.dotGreen, h = 0.02) {
  b.both((s) => b.box([0.006, h, 0.008], C.black, [s * 0.0095, y - h / 2, zRear]));
  b.box([0.025, h * 0.5, 0.01], C.black, [0, y - h * 0.8, zRear]);
  b.box([0.005, h, 0.008], C.black, [0, y - h / 2, zFront]);
  b.box([0.0045, 0.0045, 0.002], dot, [0, y - 0.003, zFront + 0.005], { bevel: 0 });
  if (base) b.box([0.016, base, 0.02], C.black, [0, y - h - base / 2, zFront]);
}

/** Telescopic sight along Z, centre at y. */
export function scope(b, y, z, { len = 0.24, r = 0.021, bell = 0.03, color = C.black, mount = 0.03 } = {}) {
  b.tube(r, r, len, color, [0, y, z]);
  b.tube(bell, r, len * 0.22, color, [0, y, z - len * 0.55]);
  b.tube(bell, bell, len * 0.16, color, [0, y, z - len * 0.74]);
  b.tube(r, bell * 0.92, len * 0.14, color, [0, y, z + len * 0.52]);
  b.tube(bell * 0.92, bell * 0.92, len * 0.14, color, [0, y, z + len * 0.64]);
  b.tube(bell * 0.86, bell * 0.86, 0.004, C.lens, [0, y, z - len * 0.815]);
  b.tube(bell * 0.78, bell * 0.78, 0.004, C.lens, [0, y, z + len * 0.71]);
  b.post(r * 0.55, r * 0.6, r * 1.3, C.steel, [0, y + r * 1.3, z]);
  b.axle(r * 0.55, r * 1.3, C.steel, [r * 1.3, y, z]);
  for (const dz of [-0.28, 0.28]) {
    b.tube(r * 1.2, r * 1.2, 0.018, C.steel, [0, y, z + dz * len]);
    b.box([0.016, mount, 0.02], C.steel, [0, y - r - mount / 2, z + dz * len]);
  }
}

/** Angry little duck face, the brand of the arms factory. `size` is the head radius; it looks towards -Z. */
export function duckHead(b, pos, size, { color = C.yellow, open = 0 } = {}) {
  const at = (x, y, z) => [pos[0] + x * size, pos[1] + y * size, pos[2] + z * size];
  b.ball([size, size * 0.98, size], color, pos, { detail: 1 });
  b.box([size * 1.15, size * 0.26, size * 0.95], C.orange, at(0, -0.1 + open * 0.15, -1.25), { taperZ: [0.75, 0.7] });
  b.box([size * 1.0, size * 0.2, size * 0.8], 0xe06d1a, at(0, -0.36 - open * 0.3, -1.12), { taperZ: [0.75, 0.7], r: [-open * 0.5, 0, 0] });
  b.both((s) => {
    b.ball(size * 0.27, C.white, at(s * 0.5, 0.36, -0.72));
    b.ball(size * 0.14, 0x111111, at(s * 0.5, 0.36, -0.96), { detail: 0 });
    b.box([size * 0.62, size * 0.15, size * 0.16], 0x3a2a12, at(s * 0.48, 0.66, -0.86), { r: [0, 0, s * 0.45] });
  });
}
