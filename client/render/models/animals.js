// Animal shapes. Bones shared by all: body, head, jaw, eyes, deadEyes, earR/L, tail, carry and four legs
// (legFR, legFL, legBR, legBL) with knees (kneeFR...). The duck has two legs and wings instead.
import * as THREE from 'three';
import { Rig, memo } from './rig.js';

export const FUR = {
  duck: { main: 0xf7d038, belly: 0xfff0a0, wing: 0xeebc22, wingDark: 0xc98f14, beak: 0xff8a1f, beakDark: 0xd96a0c, head: 0x2f8a4c },
  rabbit: { main: 0xb9a48c, belly: 0xf3e9da, dark: 0x8d7a65, nose: 0xf08a9c },
  wolf: { main: 0x7b8590, belly: 0xc9ced2, dark: 0x474e58, nose: 0x1b1b1f },
  boar: { main: 0x6b4a37, belly: 0x51372a, dark: 0x382720, nose: 0xd98d86 },
  bear: { main: 0x7d4d2a, belly: 0x9a6a40, dark: 0x4f2f1a, muzzle: 0xc79a66 },
};

/** Angry eyes, plus crossed-out eyes for the carcass. */
function face(b, { x, y, z, r, brow, tilt = 0.5, yaw = 0.35 }) {
  b.bone('eyes', 'head', [0, y, z]);
  b.both((s) => {
    b.ball([r, r, r * 0.7], 0xffffff, [s * x, 0, 0], { r: [0, -s * yaw, 0] });
    b.ball([r * 0.45, r * 0.5, r * 0.4], 0x140f0c, [s * x * 0.9, -r * 0.08, -r * 0.6], { detail: 0 });
    b.box([r * 2.6, r * 0.75, r * 1.1], brow, [s * x * 0.98, r * 0.85, -r * 0.35], { r: [0, -s * yaw, s * tilt] });
  });
  b.bone('deadEyes', 'head', [0, y, z]);
  b.both((s) => {
    b.ball([r * 1.1, r * 1.1, r * 0.6], 0xffffff, [s * x, 0, 0], { r: [0, -s * yaw, 0] });
    for (const a of [0.785, -0.785]) b.box([r * 2.1, r * 0.42, r * 0.4], 0x140f0c, [s * (x + r * 0.1), 0, -r * 0.6], { r: [0, -s * yaw, a] });
  });
}

/** Two-part legs. front/back = z of the hips; top = height of the hip joint. */
function legs(b, { x, front, back, top, r, color, foot, footColor, footLen = 1.4, thigh = 1.35, claws }) {
  for (const [end, z] of [['F', front], ['B', back]]) {
    b.both((s) => {
      const side = end + (s > 0 ? 'R' : 'L'), upper = top * 0.5, lower = top - upper;
      b.bone(`leg${side}`, 'body', [s * x, top - b.bodyY, z]);
      b.ball([r * thigh, upper * 0.75, r * thigh * (end === 'B' ? 1.5 : 1.25)], color, [0, -upper * 0.25, 0]);
      b.post(r * 1.15, r * 0.95, upper * 0.9, color, [0, -upper * 0.55, 0], { seg: 7 });
      b.bone(`knee${side}`, `leg${side}`, [0, -upper, 0]);
      b.ball(r * 0.98, color, [0, 0, 0], { detail: 0 });
      b.post(r * 0.95, r * 0.8, lower - foot * 0.5, footColor, [0, -(lower - foot * 0.5) / 2, 0], { seg: 7 });
      b.box([r * 2.3, foot, r * 2 * footLen], footColor, [0, -lower + foot / 2, -r * 0.45 * footLen], { bevel: foot * 0.3 });
      for (let i = -1; claws && i <= 1; i++) b.tube(0.001, r * 0.22, r * 0.8, claws, [i * r * 0.7, -lower + foot * 0.35, -r * (0.45 + footLen) - r * 0.2], { seg: 4 });
    });
  }
}

/** Scarf in the team colour with a fluttering tail; skipped for wildlife. */
function scarf(b, color, { pos, r, h, tilt, on = 'body' }) {
  if (!color) return;
  b.on(on);
  b.post(r, r * 1.06, h, color, pos, { r: [tilt, 0, 0], seg: 10 });
  b.box([r * 0.42, h * 1.7, h * 0.35], color, [pos[0] + r * 0.62, pos[1] - h * 0.9, pos[2] - r * 0.72], { r: [0.2, -0.5, 0.25] });
}

const BUILDERS = {
  duck(b, team) {
    const f = FUR.duck;
    b.ball([0.225, 0.2, 0.3], f.main, [0, 0, 0.02], { belly: f.belly, detail: 2 });
    b.ball([0.17, 0.17, 0.17], f.belly, [0, 0.0, -0.14], { detail: 1 });
    b.bone('tail', 'body', [0, 0.06, 0.26]);
    b.box([0.17, 0.05, 0.18], f.main, [0, 0.05, 0.05], { r: [0.75, 0, 0], taperZ: [1, 1] });
    b.box([0.1, 0.04, 0.16], f.wingDark, [0, 0.1, 0.06], { r: [1.05, 0, 0] });
    b.on('body');
    b.post(0.09, 0.13, 0.2, f.main, [0, 0.17, -0.15], { seg: 9 });
    scarf(b, team, { pos: [0, 0.215, -0.16], r: 0.122, h: 0.06, tilt: 0.1 });
    b.bone('head', 'body', [0, 0.27, -0.16]);
    b.ball([0.145, 0.14, 0.145], f.main, [0, 0.07, 0], { detail: 2 });
    b.box([0.13, 0.04, 0.17], f.beak, [0, 0.045, -0.195], { taperZ: [1.05, 0.6], bevel: 0.012 });
    b.both((s) => b.box([0.022, 0.07, 0.022], f.wingDark, [s * 0.022, 0.215, 0.02], { r: [0.4, 0, -s * 0.35] }));
    b.bone('jaw', 'head', [0, 0.02, -0.12]);
    b.box([0.11, 0.025, 0.14], f.beakDark, [0, -0.008, -0.06], { taperZ: [1.05, 0.7] });
    face(b, { x: 0.066, y: 0.115, z: -0.115, r: 0.037, brow: 0x5a3a08, tilt: 0.5 });
    b.both((s) => {
      const side = s > 0 ? 'R' : 'L';
      b.bone(`wing${side}`, 'body', [s * 0.19, 0.08, 0]);
      b.box([0.26, 0.045, 0.26], f.wing, [s * 0.12, 0, 0.03], { bevel: 0.018 });
      b.bone(`tip${side}`, `wing${side}`, [s * 0.24, 0, 0.03]);
      for (let i = 0; i < 4; i++) b.box([0.22 - i * 0.025, 0.026, 0.072], i % 2 ? f.wingDark : f.wing, [s * (0.1 - i * 0.012), 0, -0.085 + i * 0.064], { r: [0, -s * i * 0.12, 0] });
      b.bone(`legF${side}`, 'body', [s * 0.09, -0.16, 0.03]);
      b.post(0.02, 0.02, 0.21, f.beak, [0, -0.105, 0], { seg: 6 });
      b.bone(`kneeF${side}`, `legF${side}`, [0, -0.2, 0]);
      b.box([0.13, 0.024, 0.17], f.beak, [0, -0.008, -0.055], { taperZ: [1.35, 1] });
    });
    b.bone('carry', 'body', [0, 0.25, 0.1]);
  },

  rabbit(b, team) {
    const f = FUR.rabbit;
    b.ball([0.19, 0.2, 0.28], f.main, [0, 0, 0.06], { belly: f.belly, detail: 2 });
    b.ball([0.16, 0.17, 0.16], f.belly, [0, 0.0, -0.16]);
    b.bone('tail', 'body', [0, 0.07, 0.33]);
    b.ball(0.085, 0xffffff, [0, 0, 0.02]);
    scarf(b, team, { pos: [0, 0.13, -0.18], r: 0.135, h: 0.06, tilt: 0.35 });
    b.bone('head', 'body', [0, 0.17, -0.2]);
    b.ball([0.145, 0.14, 0.17], f.main, [0, 0.07, -0.04], { detail: 2 });
    b.both((s) => {
      b.ball([0.062, 0.05, 0.055], f.belly, [s * 0.042, 0.02, -0.18]);
      b.bone(s > 0 ? 'earR' : 'earL', 'head', [s * 0.065, 0.17, 0.02]);
      b.box([0.085, 0.32, 0.04], f.main, [s * 0.012, 0.15, 0], { r: [0, 0, -s * 0.1], bevel: 0.018, taperY: [0.6, 0.8] });
      b.box([0.045, 0.25, 0.014], f.nose, [s * 0.012, 0.145, -0.02], { r: [0, 0, -s * 0.1], taperY: [0.6, 1] });
      b.on('head');
      b.box([0.026, 0.055, 0.014], 0xffffff, [s * 0.0145, -0.022, -0.2], { bevel: 0.004 });
    });
    b.ball([0.026, 0.02, 0.02], f.nose, [0, 0.055, -0.225], { detail: 0 });
    b.bone('jaw', 'head', [0, -0.01, -0.1]);
    b.ball([0.05, 0.025, 0.06], f.belly, [0, -0.015, -0.05], { detail: 0 });
    face(b, { x: 0.08, y: 0.115, z: -0.155, r: 0.037, brow: f.dark, tilt: 0.5 });
    legs(b, { x: 0.115, front: -0.12, back: 0.16, top: 0.26, r: 0.046, color: f.main, foot: 0.055, footColor: f.belly, footLen: 1.8, thigh: 1.7 });
    b.bone('carry', 'body', [0, 0.25, 0.1]);
  },

  wolf(b, team) {
    const f = FUR.wolf;
    b.ball([0.24, 0.27, 0.34], f.main, [0, 0.03, -0.24], { belly: f.belly, back: f.dark, detail: 2 });
    b.ball([0.19, 0.21, 0.42], f.main, [0, 0, 0.18], { belly: f.belly, back: f.dark, detail: 2 });
    b.both((s) => { for (let i = 0; i < 3; i++) b.tube(0.01, 0.055, 0.17, f.main, [s * 0.19, 0.06 - i * 0.075, -0.08 + i * 0.02], { r: [0, Math.PI - s * 0.3, 0], seg: 4 }); });
    b.bone('tail', 'body', [0, 0.1, 0.55]);
    b.tube(0.05, 0.1, 0.22, f.main, [0, -0.03, 0.1], { r: [0.35, Math.PI, 0], seg: 7 });
    b.tube(0.1, 0.02, 0.26, f.dark, [0, -0.11, 0.29], { r: [0.4, 0, 0], seg: 7 });
    b.on('body').tube(0.15, 0.22, 0.32, f.main, [0, 0.17, -0.5], { r: [0.75, 0, 0], seg: 9 });
    scarf(b, team, { pos: [0, 0.22, -0.55], r: 0.19, h: 0.09, tilt: -0.75 });
    b.bone('head', 'body', [0, 0.32, -0.62]);
    b.box([0.29, 0.25, 0.27], f.main, [0, 0.03, -0.03], { bevel: 0.07 });
    b.both((s) => b.box([0.09, 0.17, 0.15], f.belly, [s * 0.13, -0.02, -0.02], { bevel: 0.03, r: [0, s * 0.3, s * 0.2] }));
    b.box([0.14, 0.11, 0.25], f.main, [0, -0.015, -0.27], { taperZ: [0.72, 0.75], bevel: 0.025 });
    b.box([0.06, 0.02, 0.2], f.dark, [0, 0.04, -0.26], { r: [-0.07, 0, 0] });
    b.ball([0.035, 0.028, 0.03], f.nose, [0, 0.025, -0.4]);
    b.both((s) => {
      b.tube(0.001, 0.011, 0.055, 0xfaf4e4, [s * 0.043, -0.085, -0.35], { r: [-Math.PI / 2, 0, 0], seg: 5 });
      b.bone(s > 0 ? 'earR' : 'earL', 'head', [s * 0.1, 0.14, 0.02]);
      b.post(0.003, 0.068, 0.17, f.dark, [0, 0.07, 0], { seg: 4, r: [0, 0, -s * 0.12] });
      b.on('head');
    });
    b.bone('jaw', 'head', [0, -0.075, -0.14]);
    b.box([0.105, 0.035, 0.23], f.belly, [0, -0.01, -0.12], { taperZ: [0.7, 0.8] });
    b.box([0.055, 0.012, 0.2], 0xe8707a, [0, 0.01, -0.13]);
    face(b, { x: 0.077, y: 0.075, z: -0.165, r: 0.035, brow: f.dark, tilt: 0.55 });
    legs(b, { x: 0.15, front: -0.3, back: 0.42, top: 0.56, r: 0.058, color: f.main, foot: 0.075, footColor: f.belly, claws: 0x2a2a2e });
    b.bone('carry', 'body', [0, 0.33, 0.1]);
  },

  boar(b, team) {
    const f = FUR.boar;
    b.ball([0.4, 0.42, 0.52], f.main, [0, 0.05, -0.18], { belly: f.belly, detail: 2 });
    b.ball([0.34, 0.35, 0.52], f.main, [0, -0.01, 0.26], { belly: f.belly, detail: 2 });
    for (let i = 0; i < 9; i++) b.post(0.004, 0.055, 0.2 - Math.abs(i - 3) * 0.012, f.dark, [((i % 2) - 0.5) * 0.05, 0.47 - Math.max(0, i - 2) * 0.022 - (i < 2 ? (2 - i) * 0.03 : 0), -0.5 + i * 0.125], { r: [0.5, 0, 0], seg: 4 });
    b.bone('tail', 'body', [0, 0.14, 0.76]);
    b.tube(0.02, 0.012, 0.14, f.dark, [0, 0.02, 0.06], { r: [-0.5, 0, 0], seg: 5 });
    b.ball(0.036, f.dark, [0, 0.055, 0.14], { detail: 0 });
    scarf(b, team, { pos: [0, 0.03, -0.56], r: 0.36, h: 0.11, tilt: -1.15 });
    b.bone('head', 'body', [0, 0.02, -0.66]);
    b.box([0.46, 0.46, 0.36], f.main, [0, 0.02, 0.02], { bevel: 0.12, taperZ: [0.8, 0.85] });
    b.box([0.27, 0.25, 0.3], f.main, [0, -0.06, -0.27], { taperZ: [0.72, 0.8], bevel: 0.05 });
    b.tube(0.112, 0.1, 0.075, f.nose, [0, -0.045, -0.44], { seg: 10 });
    b.both((s) => {
      b.ball([0.024, 0.034, 0.012], 0x6b2f33, [s * 0.042, -0.04, -0.478]);
      b.tube(0.03, 0.036, 0.1, 0xf6ecd2, [s * 0.14, -0.1, -0.33], { r: [0.4, -s * 0.8, 0], seg: 7 });
      b.tube(0.002, 0.031, 0.18, 0xf6ecd2, [s * 0.185, -0.01, -0.375], { r: [1.2, -s * 0.2, 0], seg: 7 });
      b.bone(s > 0 ? 'earR' : 'earL', 'head', [s * 0.19, 0.2, 0.04]);
      b.post(0.01, 0.085, 0.2, f.dark, [s * 0.04, 0.07, 0], { seg: 4, r: [-0.2, 0, -s * 0.6] });
      b.on('head');
    });
    b.bone('jaw', 'head', [0, -0.18, -0.14]);
    b.box([0.19, 0.06, 0.27], f.belly, [0, -0.005, -0.12], { taperZ: [0.7, 0.8] });
    face(b, { x: 0.12, y: 0.12, z: -0.175, r: 0.043, brow: f.dark, tilt: 0.55 });
    legs(b, { x: 0.22, front: -0.32, back: 0.44, top: 0.42, r: 0.08, color: f.main, foot: 0.08, footColor: f.dark, footLen: 1.1 });
    b.bone('carry', 'body', [0, 0.5, 0.1]);
  },

  bear(b, team) {
    const f = FUR.bear;
    b.ball([0.6, 0.62, 0.66], f.main, [0, 0.12, -0.36], { belly: f.belly, detail: 2 });
    b.ball([0.57, 0.58, 0.74], f.main, [0, 0.0, 0.34], { belly: f.belly, detail: 2 });
    b.bone('tail', 'body', [0, 0.2, 1.04]);
    b.ball(0.12, f.dark, [0, 0, 0]);
    scarf(b, team, { pos: [0, 0.34, -0.78], r: 0.44, h: 0.16, tilt: -0.85 });
    b.bone('head', 'body', [0, 0.52, -0.92]);
    b.box([0.6, 0.52, 0.5], f.main, [0, 0.04, -0.05], { bevel: 0.15 });
    b.box([0.31, 0.23, 0.3], f.muzzle, [0, -0.07, -0.4], { taperZ: [0.8, 0.8], bevel: 0.06 });
    b.ball([0.082, 0.06, 0.055], 0x1b1514, [0, 0.005, -0.55]);
    b.both((s) => {
      b.tube(0.001, 0.02, 0.09, 0xfaf4e4, [s * 0.085, -0.21, -0.5], { r: [-Math.PI / 2, 0, 0], seg: 5 });
      b.bone(s > 0 ? 'earR' : 'earL', 'head', [s * 0.24, 0.27, 0.02]);
      b.ball([0.12, 0.12, 0.07], f.main, [0, 0.03, 0]);
      b.ball([0.07, 0.07, 0.04], f.muzzle, [0, 0.03, -0.045]);
      b.on('head');
    });
    b.bone('jaw', 'head', [0, -0.18, -0.22]);
    b.box([0.24, 0.08, 0.3], f.muzzle, [0, -0.02, -0.14], { taperZ: [0.8, 0.85], bevel: 0.025 });
    b.box([0.13, 0.025, 0.24], 0xe8707a, [0, 0.025, -0.14]);
    face(b, { x: 0.135, y: 0.13, z: -0.3, r: 0.052, brow: f.dark, tilt: 0.45, yaw: 0.25 });
    legs(b, { x: 0.36, front: -0.52, back: 0.62, top: 0.8, r: 0.16, color: f.main, foot: 0.15, footColor: f.dark, footLen: 1.25, thigh: 1.3, claws: 0xf0e6cf });
    b.bone('carry', 'body', [0, 0.72, 0.2]);
  },
};

/** Height of the body bone above the ground. */
export const BODY_Y = { duck: 0.38, rabbit: 0.34, wolf: 0.64, boar: 0.62, bear: 1.02 };

/** key = `species|#colour`; the colour is empty for wildlife and carcasses. */
export const animalModel = memo((key) => {
  const [species, color] = key.split('|');
  const b = new Rig();
  b.bodyY = BODY_Y[species];
  b.bone('body', 'root', [0, b.bodyY, 0]);
  BUILDERS[species](b, color ? new THREE.Color(color).getHex() : 0);
  return b.build();
});
