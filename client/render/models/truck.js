import * as THREE from 'three';
import { MOUNTED, TRUCK } from '../../../shared/defs.js';
import { createTintMaterial } from './materials.js';
import { clamp, damp, setShown } from './anim.js';
import { Rig, glow, memo, registerSurface } from './rig.js';
import { M } from './materials.js';
import { screws } from './weapons/parts.js';
import { fist } from './view/hands.js';
import { limb } from './organic.js';
import { TRUCK_LODS, useLods } from './lod.js';

const PAINT = 0x4fa39a, PAINT_DARK = 0x3a7f78, CREAM = 0xe9dfc3, RUST_DARK = 0x6f3518, CHROME = 0xb9c2c9, BLACK = 0x25272b, RUBBER = 0x2b2b2e, INSIDE = 0x6b5a48, LEATHER = 0x8a4b2c, WOOD = 0xa8763f;
for (const [color, surface] of [[PAINT, M.paint], [PAINT_DARK, M.paint], [CREAM, M.paint], [CHROME, M.chrome], [RUBBER, M.rubber], [INSIDE, M.cloth], [LEATHER, M.leather], [WOOD, M.wood], [0x94652f, M.wood], [0x7a5228, M.wood], [0x6a7178, [1, 0.5, 0.7]], [0x555c63, M.metal], [0x4a5450, [6, 0.6, 0.3]], [0x3d4643, M.metal]]) registerSurface(color, surface);
const FRONT = -TRUCK.wheelBase / 2 - 0.05, REAR = TRUCK.wheelBase / 2 - 0.05, R = TRUCK.wheelRadius;
const FLOOR = TRUCK.bed.floor;

function wheel(b, name, x, z, steered) {
  const s = Math.sign(x);
  if (steered) b.bone(`steer${name}`, 'root', [x, R, z]).bone(name, `steer${name}`, [0, 0, 0]);
  else b.bone(name, 'root', [x, R, z]);
  b.axle(R, 0.27, RUBBER, [0, 0, 0], { seg: 16 });
  b.axle(R * 0.8, 0.29, 0x1e1e21, [0, 0, 0], { seg: 16 });
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; b.box([0.25, 0.05, 0.052], 0x37373b, [0, Math.cos(a) * R * 0.97, Math.sin(a) * R * 0.97], { r: [a, 0, 0], bevel: 0.01 }); }
  b.both((k) => b.ring(R * 0.8, 0.045, RUBBER, [k * 0.115, 0, 0], { r: [0, Math.PI / 2, 0], seg: 28, tubeSeg: 9 }));
  b.ring(R * 0.7, 0.012, 0xd9d2bd, [s * 0.152, 0, 0], { r: [0, Math.PI / 2, 0], seg: 28, m: M.rubber });
  b.axle(R * 0.58, 0.3, CREAM, [0, 0, 0], { seg: 24 }); b.ring(R * 0.57, 0.016, CHROME, [s * 0.15, 0, 0], { r: [0, Math.PI / 2, 0], seg: 28 });
  b.axle(R * 0.24, 0.33, CHROME, [0, 0, 0], { seg: 16 }); b.ball([0.03, R * 0.2, R * 0.2], CHROME, [s * 0.165, 0, 0]);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; b.ball([0.012, 0.024, 0.024], 0x15151a, [s * 0.15, Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5], { m: M.rubber }); }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.box([0.02, 0.055, 0.055], RUST_DARK, [s * 0.15, Math.cos(a) * R * 0.41, Math.sin(a) * R * 0.41], { r: [a, 0, 0] }); }
}

/** Fender with a flat-topped arch over a wheel. */
function fender(b, s, z, color) {
  b.profile([[-0.62, 0.62], [-0.44, 1.0], [-0.3, 1.07], [0.34, 1.07], [0.5, 0.98], [0.66, 0.6], [0.52, 0.6], [0.4, 0.86], [0.28, 0.96], [-0.26, 0.96], [-0.38, 0.86], [-0.5, 0.62]], 0.34, color, [s * 0.94, 0, z], { bevel: 0.025 });
}

function buildNose(b) {
  b.box([1.36, 0.5, 1.5], PAINT, [0, 0.78, -1.8], { bevel: 0.06, taperZ: [0.94, 0.96] });
  b.both((s) => fender(b, s, FRONT, PAINT));
  b.box([1.3, 0.42, 0.08], BLACK, [0, 0.79, -2.52]);
  for (let i = 0; i < 7; i++) b.box([0.05, 0.36 - Math.abs(i - 3) * 0.02, 0.05], CREAM, [(i - 3) * 0.105, 0.79, -2.56]); // toothy grille
  b.both((s) => {
    b.tube(0.15, 0.15, 0.1, CHROME, [s * 0.55, 0.84, -2.54], { seg: 22 });
    b.tube(0.12, 0.12, 0.03, glow(0xffdf9a), [s * 0.55, 0.84, -2.585], { seg: 20 }); b.ring(0.132, 0.02, CHROME, [s * 0.55, 0.84, -2.592], { seg: 24, tubeSeg: 8 });
    b.both((k) => b.box([0.006, 0.22, 0.006], CHROME, [s * 0.55 + k * 0.045, 0.84, -2.606])); b.box([0.22, 0.006, 0.006], CHROME, [s * 0.55, 0.84, -2.606]);
    b.box([0.012, 0.03, 1.36], CHROME, [s * 0.672, 0.93, -1.82]); for (let i = 0; i < 6; i++) b.box([0.014, 0.17, 0.03], 0x16181a, [s * 0.675, 0.77, -1.42 - i * 0.06], { r: [0.2, 0, 0] });
    b.box([0.34, 0.09, 0.12], PAINT_DARK, [s * 0.54, 1.0, -2.55], { r: [0, 0, s * 0.32] }); // angry brows
    b.box([0.12, 0.07, 0.03], glow(0xff8a1e), [s * 0.96, 0.86, -2.17]);
  });
  b.bone('bumper', 'body', [0.9, 0.5, -2.55]);
  b.box([2.06, 0.17, 0.13], CHROME, [-0.9, 0, 0], { bevel: 0.04 });
  b.both((s) => { b.post(0.03, 0.045, 0.25, CHROME, [-0.9 + s * 0.42, 0.04, -0.07]); b.tube(0.055, 0.05, 0.05, CHROME, [-0.9 + s * 0.74, 0.02, -0.085]); b.tube(0.045, 0.045, 0.012, glow(0xffc46a), [-0.9 + s * 0.74, 0.02, -0.114]); });
  b.box([0.42, 0.13, 0.02], 0xf1ede2, [-0.9, 0.01, -0.075]);
  b.box([0.3, 0.05, 0.02], 0x2d4f8a, [-0.9, 0.01, -0.08]);
  b.bone('hood', 'body', [0, 1.02, -1.08]);
  b.box([1.34, 0.09, 1.42], PAINT, [0, 0.035, -0.71], { bevel: 0.035, taperZ: [0.94, 1] });
  b.box([0.5, 0.05, 1.2], PAINT_DARK, [0, 0.085, -0.68], { bevel: 0.02 }); b.box([0.03, 0.02, 1.2], CHROME, [0, 0.115, -0.7], { bevel: 0.008 });
  b.both((s) => { b.tube(0.012, 0.012, 0.05, CHROME, [s * 0.6, 0.085, -1.3]); for (let i = 0; i < 4; i++) b.box([0.05, 0.012, 0.13], 0x16181a, [s * 0.44, 0.082, -0.25 - i * 0.1], { r: [0, s * 0.5, 0] }); });
  // rubber-duck ornament
  b.ball([0.055, 0.042, 0.075], 0xf4c430, [0, 0.145, -1.28]);
  b.ball(0.042, 0xf4c430, [0, 0.21, -1.32]);
  b.box([0.04, 0.014, 0.04], 0xff8a2b, [0, 0.205, -1.37]);
}

function buildCab(b) {
  b.on('body');
  b.box([1.7, 0.1, 1.5], INSIDE, [0, 0.46, -0.32]);
  b.both((s) => {
    b.box([0.1, 0.66, 1.42], PAINT, [s * 0.95, 0.82, -0.33], { bevel: 0.03 });
    b.box([0.012, 0.44, 1.02], PAINT_DARK, [s * 1.0, 0.8, -0.33]);
    b.box([0.018, 0.14, 1.36], CREAM, [s * 1.0, 1.05, -0.33]);
    b.box([0.03, 0.04, 0.16], CHROME, [s * 1.015, 0.96, 0.08]);
    b.box([0.02, 0.36, 0.9], INSIDE, [s * 0.892, 0.86, -0.32]);
    b.box([0.26, 0.05, 1.2], BLACK, [s * 0.98, 0.45, -0.3]); // running board
    // pillars: slim at the front so that the driver sees out
    b.box([0.036, 0.8, 0.045], PAINT, [s * 0.905, 1.48, -0.83], { r: [0.5, 0, s * 0.06], bevel: 0.012 });
    b.box([0.07, 0.7, 0.12], PAINT, [s * 0.9, 1.48, 0.33], { bevel: 0.02, r: [0, 0, s * 0.06] });
    // side mirrors
    b.box([0.12, 0.025, 0.025], BLACK, [s * 1.02, 1.24, -0.92]);
    b.box([0.13, 0.19, 0.05], BLACK, [s * 1.12, 1.29, -0.92], { bevel: 0.02 });
    b.box([0.1, 0.15, 0.01], 0xbcd3df, [s * 1.12, 1.29, -0.892]);
  });
  b.box([1.78, 0.07, 1.06], PAINT, [0, 1.855, -0.13], { bevel: 0.03, taperY: [0.95, 0.95] });
  b.box([1.68, 0.02, 0.98], INSIDE, [0, 1.815, -0.13]);
  b.box([1.84, 0.62, 0.07], PAINT, [0, 0.84, 0.37]);
  b.box([1.74, 0.07, 0.06], PAINT, [0, 1.78, 0.36]);
  // dashboard and instruments
  b.box([1.8, 0.24, 0.3], INSIDE, [0, 1.0, -0.94], { bevel: 0.05 });
  b.box([1.8, 0.05, 0.2], PAINT_DARK, [0, 1.12, -1.0], { bevel: 0.02 });
  b.box([0.5, 0.17, 0.05], 0x1b1c1f, [-0.5, 1.075, -0.8], { bevel: 0.02 });
  for (const [x, r] of [[-0.5, 0.07], [-0.66, 0.04], [-0.34, 0.04]]) {
    b.ring(r, 0.007, CHROME, [x, 1.08, -0.772], { seg: 26 }); b.tube(r, r, 0.012, 0xf2e8c9, [x, 1.08, -0.777], { seg: 24, m: M.plastic });
    for (let i = 0; i < 9; i++) { const a = 2.2 - i * 0.55; b.box([0.003, r * 0.2, 0.002], i > 6 ? 0xc8372d : 0x1a1510, [x - Math.sin(a) * r * 0.82, 1.08 + Math.cos(a) * r * 0.82, -0.769], { r: [0, 0, a], bevel: 0 }); }
    if (r < 0.06) b.box([0.004, 0.032, 0.003], 0xc8372d, [x + 0.008, 1.09, -0.767], { r: [0, 0, -0.6], bevel: 0 });
  }
  b.box([0.28, 0.1, 0.02], BLACK, [0.02, 1.04, -0.79]);
  b.box([0.16, 0.03, 0.01], glow(0x86d96a), [0.02, 1.055, -0.778]);
  b.box([0.3, 0.12, 0.02], LEATHER, [0.52, 1.02, -0.79]);
  b.both((k) => b.tube(0.016, 0.016, 0.016, CHROME, [0.02 + k * 0.105, 1.045, -0.776]));
  for (const [x, c] of [[-0.58, 0x4ae06a], [-0.42, 0xff8a1e]]) b.ball(0.0065, glow(c), [x, 1.135, -0.775]);
  // bobbing duck on the dashboard
  b.ball([0.032, 0.026, 0.042], 0xf4c430, [0.12, 1.17, -0.95]);
  b.ball(0.025, 0xf4c430, [0.12, 1.212, -0.94]);
  b.box([0.022, 0.009, 0.026], 0xff8a2b, [0.12, 1.21, -0.91]);
  b.both((s) => { b.box([0.012, 0.012, 1.3], CHROME, [s * 1.012, 1.125, -0.33]); b.axle(0.02, 0.05, CHROME, [s * 0.885, 0.78, -0.55]); b.box([0.02, 0.09, 0.02], CHROME, [s * 0.86, 0.75, -0.55], { r: [0.5, 0, 0] }); b.box([0.02, 0.5, 0.012], 0x15161a, [s * 1.002, 0.8, 0.2]); b.box([0.02, 0.5, 0.012], 0x15161a, [s * 1.002, 0.8, -0.86]); screws(b, 1.004, [[0.12, 0.6], [-0.78, 0.6], [0.12, 0.99], [-0.78, 0.99]], 0.012); });
  for (let i = 0; i < 8; i++) { b.box([0.012, 0.012, 0.5], 0x5a2c18, [(i - 3.5) * 0.2, 0.742, -0.26], { m: M.leather }); b.box([0.012, 0.46, 0.012], 0x5a2c18, [(i - 3.5) * 0.2, 1.0, 0.18], { r: [0.12, 0, 0], m: M.leather }); }
  // bench
  b.box([1.66, 0.16, 0.56], LEATHER, [0, 0.66, -0.26], { bevel: 0.05 });
  b.box([1.66, 0.55, 0.13], LEATHER, [0, 1.0, 0.25], { bevel: 0.05, r: [0.12, 0, 0] });
  b.post(0.016, 0.02, 0.38, CHROME, [0.0, 0.78, -0.66], { r: [-0.25, 0, 0], seg: 6 });
  b.ball(0.036, 0xc8372d, [0.0, 0.97, -0.71]);
  // rear-view mirror high in the middle
  b.box([0.22, 0.06, 0.02], BLACK, [0, 1.75, -0.6]); b.box([0.2, 0.046, 0.004], 0xbcd3df, [0, 1.75, -0.588], { m: M.chrome });
  b.bone('dangle', 'body', [0, 1.725, -0.6]); // rubber duck on a string
  b.tube(0.0022, 0.0022, 0.1, 0x2a2018, [0, -0.05, 0], { r: [Math.PI / 2, 0, 0] }); b.ball([0.026, 0.022, 0.034], 0xf4c430, [0, -0.125, 0], { m: M.glossy }); b.ball(0.02, 0xf4c430, [0, -0.092, 0.014], { m: M.glossy }); b.ball([0.011, 0.005, 0.012], 0xff8a2b, [0, -0.093, 0.035]); b.both((s) => b.ball(0.0035, 0x0a0a0a, [s * 0.009, -0.086, 0.03], { m: M.wet }));
  b.bone('needle', 'body', [-0.5, 1.08, -0.765]); b.box([0.005, 0.058, 0.003], 0xd1281d, [0, 0.022, 0], { bevel: 0 }); b.ball([0.009, 0.009, 0.005], 0x15161a, [0, 0, 0.001]);
  b.on('body');
  // roof lamps
  b.box([1.2, 0.03, 0.06], BLACK, [0, 1.895, -0.42]);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.32;
    b.tube(0.075, 0.06, 0.08, BLACK, [x, 1.95, -0.42], { seg: 18 });
    b.tube(0.06, 0.06, 0.02, glow(0xfff0b8), [x, 1.95, -0.465], { seg: 18 });
  }
  b.bone('wheel', 'body', [-0.5, 1.2, -0.74]);
  b.ring(0.165, 0.017, BLACK, [0, 0, 0], { r: [-0.6, 0, 0], seg: 16, tubeSeg: 6 });
  b.box([0.3, 0.03, 0.02], BLACK, [0, 0, 0], { r: [-0.6, 0, 0] });
  b.box([0.03, 0.16, 0.02], BLACK, [0, -0.065, 0.045], { r: [-0.6, 0, 0] });
  b.tube(0.03, 0.034, 0.03, 0xf4c430, [0, 0.003, 0.004], { r: [-0.6, 0, 0], seg: 10 });
  // hands of the driver, shown only to the driver
  b.bone('hands', 'body', [-0.5, 1.2, -0.74]);
  for (const s of [-1, 1]) {
    const prims = fist('hands', s, { grip: 0.018, size: 1.15 }), tilt = 0.6, c = Math.cos(tilt), n = Math.sin(tilt), put = (p) => [-0.5 + s * 0.166 + p[0], 1.2 + p[1] * c - p[2] * n, -0.74 + p[1] * n + p[2] * c];
    for (const p of prims) { if (p.c) { p.c = put(p.c); p.rx = -tilt; } else { p.a = put(p.a); p.b = put(p.b); } }
    b.organic(prims, { cell: 0.0085 }, (p, q, prim, out) => { out.c.setHex(0x9a5a32); out.m = M.leather; });
    b.organic([limb('hands', put([s * 0.02, -0.02, 0.055]), put([s * 0.05, -0.2, 0.17]), 0.036, 0.048), limb('hands', put([s * 0.05, -0.2, 0.17]), put([s * 0.1, -0.34, 0.42]), 0.052, 0.06)], { cell: 0.018 }, (p, q, prim, out) => { out.c.setHex(0x4c5f36); out.m = M.cloth; });
  }
  b.on('body').tube(0.022, 0.022, 0.24, BLACK, [-0.5, 1.12, -0.84], { r: [-0.6, 0, 0], seg: 6 });
}

function buildBed(b) {
  const [x0, , z0] = TRUCK.bed.min, z1 = TRUCK.bed.max[2], mid = (z0 + z1) / 2, len = z1 - z0;
  b.on('body');
  b.box([1.9, 0.07, len + 0.04], 0x4a5450, [0, FLOOR - 0.035, mid + 0.02], { bevel: 0.01 });
  for (let i = 0; i < 6; i++) b.box([0.05, 0.012, len - 0.06], 0x3d4643, [(i - 2.5) * 0.3, FLOOR + 0.004, mid + 0.02], { bevel: 0.004 });
  b.both((s) => {
    b.box([0.09, 0.7, len + 0.06], PAINT, [s * (-x0 + 0.045), 0.94, mid + 0.02], { bevel: 0.025 });
    b.box([0.014, 0.13, len], CREAM, [s * (-x0 + 0.093), 1.05, mid + 0.02]);
    b.box([0.14, 0.05, len + 0.08], PAINT_DARK, [s * (-x0 + 0.045), 1.3, mid + 0.02], { bevel: 0.015 });
    fender(b, s, REAR, PAINT_DARK);
    b.box([0.12, 0.24, 0.03], CHROME, [s * 0.94, 0.83, z1 + 0.085], { bevel: 0.012 }); b.box([0.09, 0.11, 0.03], glow(0xd92418), [s * 0.94, 0.88, z1 + 0.1]); b.box([0.09, 0.05, 0.03], glow(0xff8a1e), [s * 0.94, 0.775, z1 + 0.1]);
    for (let i = 0; i < 6; i++) b.box([0.02, 0.5, 0.035], PAINT_DARK, [s * (-x0 + 0.092), 0.88, z0 + 0.2 + i * 0.36], { bevel: 0.008 });
    b.box([0.02, 0.36, 0.26], 0x1a1a1c, [s * 0.94, 0.42, z1 - 0.1], { r: [0, Math.PI / 2, 0], m: M.rubber });
    for (let i = 0; i < 8; i++) { // Christmas lights along the bed
      const z = z0 + 0.12 + i * 0.28;
      b.ball(0.026, glow([0xff4a3a, 0xffc93a, 0x4ae06a, 0x4aa8ff][i % 4]), [s * (-x0 + 0.12), 1.27 - (i % 2) * 0.035, z], { detail: 0 });
      b.box([0.006, 0.006, 0.28], 0x1f3a24, [s * (-x0 + 0.118), 1.285, z + 0.14], { r: [(i % 2 ? -1 : 1) * 0.13, 0, 0], bevel: 0 });
    }
  });
  b.box([1.86, 0.4, 0.07], PAINT, [0, 1.1, z0 + 0.0], { bevel: 0.02 });
  b.box([2.0, 0.16, 0.12], CHROME, [0, 0.55, z1 + 0.05], { bevel: 0.04 });
  b.box([0.95, 0.24, 1.9], BLACK, [0, 0.55, 1.3]); // chassis and tank
  b.box([1.0, 0.24, 1.7], BLACK, [0, 0.45, -1.7]);
  b.axle(0.06, 1.8, BLACK, [0, R, FRONT], { seg: 12 });
  b.axle(0.07, 1.8, BLACK, [0, R, REAR], { seg: 12 });
  b.tube(0.045, 0.045, 0.5, RUST_DARK, [0.6, 0.38, 2.35], { seg: 8 });
  b.bone('gate', 'body', [0, 0.92, z1 + 0.03]);
  b.box([1.86, 0.4, 0.07], PAINT, [0, 0.2, 0], { bevel: 0.02 });
  b.box([1.2, 0.18, 0.02], CREAM, [0, 0.2, 0.036]); b.box([0.2, 0.03, 0.03], CHROME, [0, 0.35, 0.05]); b.ball([0.09, 0.055, 0.012], 0xf4c430, [-0.03, 0.18, 0.048]); b.ball([0.045, 0.045, 0.012], 0xf4c430, [0.05, 0.245, 0.048]); b.ball([0.03, 0.012, 0.01], 0xff8a2b, [0.1, 0.24, 0.05]);
  b.on('body');
    
    
   
}

function buildUpgrades(b) {
  b.bone('engine1', 'hood', [0, 0.11, -0.72]); // supercharger through the hood; low enough to see over
  b.box([0.42, 0.08, 0.5], CHROME, [0, 0.02, 0], { bevel: 0.02 });
  b.box([0.34, 0.1, 0.42], BLACK, [0, 0.1, 0], { bevel: 0.02 });
  b.box([0.4, 0.09, 0.24], 0xc8372d, [0, 0.19, -0.05], { bevel: 0.03, taperZ: [1, 1.2] });
  for (const x of [-0.12, 0, 0.12]) b.box([0.09, 0.05, 0.02], 0x111111, [x, 0.195, -0.17]);
  b.bone('engine2', 'body', [0, 0, 0]); // side exhausts
  b.both((s) => {
    for (let i = 0; i < 3; i++) b.tube(0.042, 0.042, 0.3, CHROME, [s * 0.76, 0.98 - i * 0.02, -1.2 - i * 0.1], { r: [0, -s * 1.1, 0], seg: 8 });
    b.post(0.06, 0.06, 1.15, CHROME, [s * 1.02, 1.45, 0.42], { seg: 9 });
    b.post(0.075, 0.075, 0.5, 0x8c949b, [s * 1.02, 1.35, 0.42], { seg: 9 });
    b.post(0.062, 0.05, 0.1, BLACK, [s * 1.02, 2.05, 0.44], { r: [0.5, 0, 0], seg: 9 });
  });
  b.bone('armor1', 'body', [0, 0, 0]);
  b.both((s) => {
    b.box([0.05, 0.62, 1.2], 0x6a7178, [s * 1.04, 0.86, -0.32], { bevel: 0.015 });
    for (const y of [0.62, 1.1]) for (const z of [-0.84, -0.32, 0.2]) b.axle(0.03, 0.03, CHROME, [s * 1.07, y, z], { seg: 12 });
    b.box([0.05, 0.42, 0.85], 0x7d6a55, [s * 1.09, 0.98, 1.1], { bevel: 0.015, r: [0.05, 0, 0] });
  });
  b.bone('armor2', 'body', [0, 0, 0]); // ram bar with spikes and a spare door on the nose
  for (const y of [0.5, 0.78]) b.axle(0.055, 1.9, 0x555c63, [0, y, -2.76], { seg: 8 });
  b.both((s) => {
    b.box([0.08, 0.6, 0.08], 0x555c63, [s * 0.38, 0.68, -2.74]);
    b.box([0.07, 0.07, 0.3], 0x555c63, [s * 0.38, 0.55, -2.62]);
    for (const x of [0.2, 0.62, 0.88]) b.tube(0.002, 0.045, 0.2, CHROME, [s * x, 0.64, -2.86], { seg: 5 });
    b.box([0.04, 0.24, 0.95], 0x6a7178, [s * 1.12, 1.2, 1.75], { bevel: 0.012 });
    b.box([0.05, 0.3, 0.7], 0x6a7178, [s * 1.13, 0.98, -1.62], { bevel: 0.015 });
  });
  b.bone('rails', 'body', [0, 0, 0]);
  const z0 = TRUCK.bed.min[2], z1 = TRUCK.bed.max[2];
  b.both((s) => {
    for (let i = 0; i < 4; i++) b.box([0.07, 0.72, 0.09], 0x7a5228, [s * 1.0, 1.64, z0 + 0.14 + i * 0.62]);
    for (let i = 0; i < 3; i++) b.box([0.045, 0.15, z1 - z0], i % 2 ? 0x94652f : WOOD, [s * 0.965, 1.46 + i * 0.21, (z0 + z1) / 2 + 0.02], { bevel: 0.012 });
  });
  for (let i = 0; i < 3; i++) b.box([1.9, 0.15, 0.045], i % 2 ? 0x94652f : WOOD, [0, 1.46 + i * 0.21, z1 + 0.04], { bevel: 0.012 });
  b.both((s) => b.box([0.09, 0.72, 0.05], 0x7a5228, [s * 0.55, 1.64, z1 + 0.08]));
}

const GUN_ARM = 0.62; // metres from the middle of the ring to the pin of the gun
/** Machine gun on a ring around the left seat on the bed; the carriage with the gun turns around the gunner. */
function buildGun(b) {
  const [x, y, z] = MOUNTED.pivot, GUN = 0x34383d, OLIVE = 0x56603a, r = 0.47;
  b.bone('gun', 'body', [x, 0, z]);
  b.ring(r, 0.032, OLIVE, [0, y - 0.32, 0], { r: [Math.PI / 2, 0, 0], seg: 36, tubeSeg: 8 });
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, c = Math.cos(a) * r, s = Math.sin(a) * r; b.post(0.028, 0.034, y - 0.32 - FLOOR, OLIVE, [c, (y - 0.32 + FLOOR) / 2, s]); b.box([0.12, 0.02, 0.12], OLIVE, [c, FLOOR + 0.012, s]); }
  b.bone('gunYaw', 'gun', [0, y, 0]);
  b.box([0.16, 0.05, 0.14], GUN, [0, -0.28, -r]); b.post(0.026, 0.034, 0.24, GUN, [0, -0.17, -r]); // the carriage on the ring
  b.both((s) => b.box([0.016, 0.15, 0.09], OLIVE, [s * 0.062, -0.05, -r]));
  b.box([0.05, 0.05, 0.2], GUN, [0, -0.06, -r - 0.07]);
  b.bone('gunPitch', 'gunYaw', [0, 0, -GUN_ARM]);
  b.box([0.1, 0.13, 0.5], GUN, [0, 0.0, 0.06], { bevel: 0.015 }); b.box([0.085, 0.03, 0.44], OLIVE, [0, 0.075, 0.05], { bevel: 0.01 });
  b.tube(0.04, 0.04, 0.46, GUN, [0, 0.012, -0.4], { seg: 14 }); b.tube(0.019, 0.019, 0.8, 0x1e2023, [0, 0.012, -0.5], { seg: 12 }); b.tube(0.03, 0.026, 0.09, GUN, [0, 0.012, -0.87], { seg: 12 });
  for (let i = 0; i < 5; i++) b.ring(0.042, 0.006, 0x1e2023, [0, 0.012, -0.24 - i * 0.075], { seg: 14 });
  b.box([0.15, 0.16, 0.2], OLIVE, [-0.13, -0.05, 0.03], { bevel: 0.012 }); b.box([0.12, 0.012, 0.16], 0xf2b51d, [-0.13, 0.036, 0.03], { bevel: 0.004 }); // ammunition box
  for (let i = 0; i < 5; i++) b.tube(0.007, 0.007, 0.07, 0xc9973a, [-0.05 - i * 0.012, 0.055 - i * 0.004, 0.05], { seg: 6 });
  b.both((s) => { b.box([0.02, 0.1, 0.025], 0x1e2023, [s * 0.055, -0.005, 0.35], { r: [0.2, 0, 0], bevel: 0.006 }); b.box([0.012, 0.36, 0.38], OLIVE, [s * 0.27, 0.0, -0.12], { r: [0, s * 0.42, 0], bevel: 0.006 }); }); // grips and shields
  b.box([0.012, 0.045, 0.012], GUN, [0, 0.11, -0.62]); b.ring(0.018, 0.004, GUN, [0, 0.115, 0.2], { seg: 12 });
  b.on('body');
}
function buildNitro(b) {
  b.bone('nitro', 'body', [0, 0, 0]);
  for (const x of [0.28, 0.52]) { // blue bottles behind the cab, pipes to the exhausts
    b.post(0.1, 0.1, 0.52, 0x1d6fd1, [x, FLOOR + 0.3, 0.6], { seg: 18 }); b.ball([0.1, 0.07, 0.1], 0x1d6fd1, [x, FLOOR + 0.56, 0.6]); b.post(0.03, 0.03, 0.08, CHROME, [x, FLOOR + 0.65, 0.6]); b.ball(0.034, 0xc8372d, [x, FLOOR + 0.7, 0.6]);
    b.post(0.103, 0.103, 0.12, CREAM, [x, FLOOR + 0.34, 0.6], { seg: 18 });
  }
  b.box([0.56, 0.05, 0.05], 0x25272b, [0.4, FLOOR + 0.2, 0.71]);
  b.both((s) => { b.tube(0.062, 0.075, 0.42, CHROME, [s * 0.6, 0.38, 2.42], { seg: 16 }); b.tube(0.05, 0.06, 0.02, glow(0x3a1206), [s * 0.6, 0.38, 2.635], { seg: 14 }); });
  b.on('body');
}
function buildSpikes(b) {
  const BAR = 0x5b6068;
  b.bone('spikes', 'body', [0, 0, 0]);
  b.box([2.16, 0.2, 0.09], BAR, [0, 0.52, -2.92], { bevel: 0.02 }); b.box([2.0, 0.07, 0.07], BAR, [0, 0.86, -2.9], { bevel: 0.015 });
  b.both((s) => { b.box([0.08, 0.08, 0.42], BAR, [s * 0.62, 0.52, -2.72]); b.box([0.07, 0.4, 0.07], BAR, [s * 0.72, 0.7, -2.9]); b.box([0.07, 0.06, 0.4], BAR, [s * 0.72, 0.86, -2.74]); });
  for (let i = 0; i < 8; i++) { const x = (i - 3.5) * 0.28; b.tube(0.003, 0.058, 0.34, 0xd3d8dc, [x, 0.52, -3.13], { seg: 9 }); b.tube(0.062, 0.062, 0.03, i % 2 ? 0xf2b51d : 0x1e2023, [x, 0.52, -2.975], { seg: 12 }); }
  for (let i = 0; i < 5; i++) b.tube(0.003, 0.042, 0.22, 0xd3d8dc, [(i - 2) * 0.44, 0.86, -3.04], { seg: 9 });
  b.on('body');
}

const truckModel = memo(() => {
  const b = new Rig();
  b.bone('body', 'root', [0, 0, 0]);
  buildNose(b);
  buildCab(b);
  buildBed(b);
  buildUpgrades(b);
  buildGun(b); buildNitro(b); buildSpikes(b);
  wheel(b, 'wheelFR', 0.93, FRONT, true);
  wheel(b, 'wheelFL', -0.93, FRONT, true);
  wheel(b, 'wheelRR', 0.93, REAR, false);
  wheel(b, 'wheelRL', -0.93, REAR, false);
  return b.build();
});

// Pile of ten: four on the floor, three on top of them, then two and one.
const SLOTS = [
  [-0.46, 0, 2.0, 0.15], [0.46, 0, 2.0, -0.2], [-0.46, 0, 1.45, 2.9], [0.46, 0, 1.45, 3.3],
  [0, 0.34, 1.85, 1.4], [-0.36, 0.34, 1.6, 0.5], [0.4, 0.34, 1.7, 2.6],
  [-0.2, 0.66, 1.9, 0.9], [0.24, 0.66, 1.65, 4.0], [0, 0.95, 1.8, 2.0],
].map(([x, y, z, ry]) => ({ pos: [x, FLOOR + y, z], ry }));

const DAMAGED = new THREE.Color(0xa08c80), WHITE = new THREE.Color(0xffffff);

class Truck {
  #flip = 0; #steer = 0; #spin = 0; #speed = 0; #roll = 0; #time = 0; #near = false; #swing = { x: 0, z: 0, vx: 0, vz: 0 };

  #rest = []; #gunZ = -GUN_ARM;

  constructor() {
    this.group = new THREE.Group();
    this.material = createTintMaterial();
    const { mesh, bones } = truckModel().instance(this.material);
    mesh.castShadow = mesh.receiveShadow = true;
    this.mesh = mesh;
    this.bones = bones;
    this.group.add(mesh);
    for (const [at, name] of [[0, 'FR'], [1, 'FL'], [2, 'RR'], [3, 'RL']]) this.#rest[at] = bones[at < 2 ? `steerwheel${name}` : `wheel${name}`];
    mesh.onBeforeRender = (renderer, scene, camera) => { if (camera.isPerspectiveCamera) this.#near = mesh.worldToLocal(_eye.setFromMatrixPosition(camera.matrixWorld)).distanceTo(HEAD) < 0.7; };
    useLods(mesh, truckModel(), TRUCK_LODS);
    for (const name of ['engine1', 'engine2', 'armor1', 'armor2', 'rails', 'gun', 'nitro', 'spikes']) setShown(bones[name], false);
    bones.gunYaw.rotation.order = 'YXZ';
  }

  setState({ steer = 0, speed = 0, hpPct = 1, flipped = false, up = {}, dt, driver = false, sus = null, slip = 0 }) {
    const { bones, mesh } = this;
    this.#time += dt;
    this.#steer = damp(this.#steer, clamp(steer, -1, 1), 14, dt);
    this.#spin -= (speed * dt) / R;
    const accel = clamp((speed - this.#speed) / Math.max(dt, 0.004), -15, 15);
    this.#speed = speed;
    this.#roll = damp(this.#roll, clamp(this.#steer * speed * 0.0035, -0.04, 0.04), 6, dt);

    // Roll onto the roof; the model stays above the ground during the whole turn.
    this.#flip = damp(this.#flip, flipped ? 1 : 0, 5, dt);
    mesh.rotation.set(this.#flip * -0.22, 0, this.#flip * Math.PI); // resting on the roof and the nose
    mesh.position.y = this.#flip * (TRUCK.height + 0.18) + Math.sin(this.#flip * Math.PI) * 0.7;

    const shiver = driver && !flipped ? Math.sin(this.#time * 47) * 0.0025 : 0;
    bones.body.position.y = shiver;
    bones.body.rotation.set(damp(bones.body.rotation.x, accel * 0.0014, 7, dt), 0, this.#roll);
    for (const name of ['steerwheelFR', 'steerwheelFL']) bones[name].rotation.y = -this.#steer * 0.5;
    for (const name of ['wheelFR', 'wheelFL', 'wheelRR', 'wheelRL']) bones[name].rotation.x = this.#spin;
    bones.wheel.quaternion.setFromAxisAngle(STEERING_AXIS, -this.#steer * 2);
    setShown(bones.hands, driver && this.#near && !flipped);
    bones.hands.quaternion.setFromAxisAngle(STEERING_AXIS, -this.#steer * 0.8);
    // The whole truck moves with the suspension, so the wheels move against it and stay on the ground.
    for (let i = 0; i < 4; i++) { const x = i % 2 ? -0.93 : 0.93, z = i < 2 ? FRONT : REAR; this.#rest[i].position.y = R - (sus && !flipped ? clamp(sus.y - z * sus.pitch + x * sus.roll, -0.13, 0.13) : 0); }
    const target = clamp(Math.abs(speed) / 26, 0, 1.05) * 4.3, shake = Math.sin(this.#time * 31) * 0.02 * Math.min(1, Math.abs(speed));
    this.needle = damp(this.needle ?? 0, target, 9, dt); bones.needle.rotation.z = 2.15 - this.needle + shake;
    const w = this.#swing, h = Math.min(dt, 0.033);
    w.vx += (-w.x * 60 - w.vx * 1.8 + accel * 1.6 + Math.sin(this.#time * 13) * Math.min(4, Math.abs(speed) * 0.3)) * h; w.vz += (-w.z * 60 - w.vz * 1.8 + clamp(this.#steer * speed * 1.6 + slip * 2, -40, 40)) * h;
    w.x = clamp(w.x + w.vx * h, -1.1, 1.1); w.z = clamp(w.z + w.vz * h, -1.1, 1.1);
    bones.dangle.rotation.set(w.x, 0, w.z);

    setShown(bones.engine1, up.engine > 0);
    setShown(bones.engine2, up.engine > 1);
    setShown(bones.armor1, up.armor > 0);
    setShown(bones.armor2, up.armor > 1);
    setShown(bones.rails, up.rails > 0);
    for (const name of ['gun', 'nitro', 'spikes']) setShown(bones[name], up[name] > 0);
    this.kick = damp(this.kick ?? 0, 0, 22, dt); bones.gunPitch.position.z = this.#gunZ + this.kick;

    this.material.color.lerpColors(DAMAGED, WHITE, clamp(hpPct * 1.25, 0, 1));
    bones.bumper.rotation.z = hpPct < 0.55 ? 0.16 + Math.sin(this.#time * 9) * 0.01 * Math.min(Math.abs(speed), 5) : 0;
    bones.hood.rotation.x = hpPct < 0.3 ? 0.07 + Math.abs(Math.sin(this.#time * 11)) * 0.02 : 0;
    bones.gate.rotation.x = hpPct < 0.4 ? 0.25 : 0;
  }

  /** Points the machine gun on the bed; angles in the truck's own space. */
  aimGun(yaw, pitch) { this.bones.gunYaw.rotation.y = yaw; this.bones.gunPitch.rotation.x = clamp(pitch, -0.3, 1); }
  gunShot() { this.kick = 0.05; }
  gunMuzzle(out) { this.bones.gunPitch.updateWorldMatrix(true, false); return this.bones.gunPitch.localToWorld(out.set(0, 0.012, -0.94)); }

  /** Where carcass i lies, in the truck's local space. */
  bedSlot(i) { return SLOTS[i % SLOTS.length]; }

  dispose() { this.group.removeFromParent(); this.mesh.skeleton.dispose(); this.material.dispose(); }
}

const _eye = new THREE.Vector3(), HEAD = new THREE.Vector3(-0.5, 1.6, -0.3);
const STEERING_AXIS = new THREE.Vector3(0, Math.sin(0.6), Math.cos(0.6));

export const createTruck = () => new Truck();
