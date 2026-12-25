// Palette and parts shared by several guns.
// Gun space: origin = centre of the right hand's grip, barrel towards -Z, metres.
import { glow, registerSurface } from '../rig.js';
import { M } from '../materials.js';

export const C = {
  black: 0x23262b, dark: 0x343a42, steel: 0x59626d, light: 0x98a2ad, chrome: 0xc9d1d8,
  wood: 0x9a5f31, woodDark: 0x6b3d1f, woodLight: 0xc08a4e, brass: 0xd8a03a, gold: 0xe6b437,
  sand: 0xc9ae7c, olive: 0x5f6f3a, oliveDark: 0x46522c, green: 0x4f9d45, red: 0xc8372d, redDark: 0x8f231d,
  orange: 0xff8a2b, yellow: 0xf4c430, white: 0xf1ede2, blue: 0x3f7fc4, pink: 0xf29bb3,
  lens: glow(0x3a6a8c), dotRed: glow(0xff3b30), dotGreen: glow(0x7dff6a), coil: glow(0x37d6ff),
};

for (const [name, surface] of Object.entries({
  black: M.polymer, dark: M.dark, steel: M.metal, light: M.blade, chrome: M.chrome, wood: M.wood, woodDark: M.wood, woodLight: M.wood, brass: M.gold, gold: M.gold,
})) registerSurface(C[name], surface);
for (const name of ['sand', 'olive', 'oliveDark', 'green', 'red', 'redDark', 'orange', 'yellow', 'blue']) registerSurface(C[name], [5, 0.42, 0.12]); // painted
for (const name of ['white', 'pink']) registerSurface(C[name], M.ivory);

/** Slotted screw heads on both sides of a gun: x = half width, points = [z, y]. */
export function screws(b, x, points, r = 0.0042, color = C.light) {
  b.both((s) => points.forEach(([z, y], i) => {
    b.axle(r, 0.003, color, [s * (x + 0.0006), y, z]);
    b.box([0.0012, r * 0.42, r * 1.7], 0x0c0d0f, [s * (x + 0.0021), y, z], { r: [i * 1.1, 0, 0], bevel: 0 });
  }));
}
/** Picatinny rail between two z on the height y. */
export function rail(b, y, from, to, w = 0.02) {
  b.box([w * 0.62, 0.006, to - from], C.black, [0, y, (from + to) / 2], { bevel: 0.001 });
  for (let z = from + 0.004; z < to; z += 0.0105) b.box([w, 0.0048, 0.0062], C.black, [0, y + 0.0042, z], { bevel: 0.0012 });
}
/** Ejection port with the bolt behind it, on the right side. */
export function port(b, x, y, z, w = 0.05, h = 0.018) {
  b.box([0.004, h, w], 0x0a0b0d, [x, y, z], { bevel: 0.001 });
  b.axle(h * 0.36, 0.003, C.chrome, [x + 0.0008, y, z]);
  b.box([0.0044, h * 0.62, w * 0.62], C.light, [x, y, z + w * 0.12], { bevel: 0.0015 });
}
/** Grooves pressed into both sides. */
export function grooves(b, x, y, z, n, { step = 0.009, h = 0.026, w = 0.003, color = 0x101215, tilt = 0 } = {}) {
  for (let i = 0; i < n; i++) b.both((s) => b.box([0.002, h, w], color, [s * x, y, z + i * step], { r: [tilt, 0, 0], bevel: 0.0006 }));
}

/** Slanted pistol grip around the origin. */
export function grip(b, color, { h = 0.115, w = 0.034, d = 0.048, slant = 0.22, y = 0, z = 0 } = {}) {
  b.box([w, h, d], color, [0, y, z], { r: [-slant, 0, 0], bevel: 0.011, taperY: [1, 0.92] });
  const cos = Math.cos(slant), sin = Math.sin(slant), at = (u, v) => [y + u * cos + v * sin, z - u * sin + v * cos]; // along and across the grip
  b.both((s) => { // chequered panels with a screw
    for (let i = 0; i < 6; i++) { const [py, pz] = at(-h * 0.34 + i * h * 0.115, 0.001); b.box([0.0026, 0.0052, d * 0.62], color, [s * w * 0.505, py, pz], { r: [-slant, 0, 0], bevel: 0.0012 }); }
    const [sy, sz] = at(-h * 0.02, 0); b.axle(0.0042, 0.004, C.light, [s * w * 0.53, sy, sz]);
  });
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
