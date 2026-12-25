// Hand-thrown explosives. The same shapes are used in the hand and in flight (origin = centre of the item).
import { C } from './parts.js';
import { glow } from '../rig.js';

export const explosives = {
  dynamite: {
    hold: 'throw', reload: 'throw', left: null, // left: what the other hand does
    build(b) {
      for (const [x, z] of [[-0.021, -0.012], [0.021, -0.012], [0, 0.024]]) {
        b.post(0.02, 0.02, 0.2, C.red, [x, 0.03, z], { seg: 9 });
        b.post(0.0205, 0.0205, 0.012, 0xe8d5a8, [x, 0.131, z], { seg: 9 });
      }
      for (const y of [-0.035, 0.09]) b.post(0.046, 0.046, 0.022, 0x3b2f2a, [0, y, 0], { seg: 9 });
      b.box([0.05, 0.05, 0.01], C.white, [0, 0.03, -0.034]);
      for (const y of [0.04, 0.02]) b.box([0.03, 0.006, 0.004], C.redDark, [0, y, -0.04]);
      b.post(0.004, 0.004, 0.06, 0xd9cfb4, [0.004, 0.16, 0.02], { r: [0, 0, -0.3], seg: 5 });
      b.post(0.004, 0.004, 0.05, 0xd9cfb4, [0.028, 0.2, 0.02], { r: [0, 0, -0.9], seg: 5 });
      b.bone('spark', 'root', [0.05, 0.215, 0.02]);
      b.ball(0.012, glow(0xffd23c), [0, 0, 0], { detail: 0 });
      for (let i = 0; i < 5; i++) b.box([0.004, 0.034, 0.004], glow(0xff8a1e), [Math.sin(i * 1.26) * 0.014, Math.cos(i * 1.26) * 0.014, 0], { r: [0, 0, -i * 1.26], bevel: 0 });
    },
  },
  egg: {
    hold: 'throw', reload: 'throw', left: null,
    build(b) {
      b.ball([0.052, 0.067, 0.052], 0xf6ead2, [0, 0.035, 0], { detail: 2, noise: 0.02 });
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, y = -0.6 + i * 0.15, r = Math.sqrt(1 - y * y);
        b.ball(0.0085, [C.red, C.orange, C.blue][i % 3], [Math.cos(a) * r * 0.05, 0.035 + y * 0.064, Math.sin(a) * r * 0.05], { detail: 0 });
      }
      b.post(0.014, 0.016, 0.018, C.steel, [0, 0.105, 0], { seg: 8 });
      b.box([0.012, 0.05, 0.008], C.light, [0.022, 0.095, 0], { r: [0, 0, 0.35] });
      b.ring(0.016, 0.003, C.brass, [-0.026, 0.108, 0], { seg: 9, tubeSeg: 4 });
    },
  },
  mine: {
    hold: 'throw', reload: 'throw', left: null, inHand: { pos: [-0.015, 0.075, -0.05], scale: 0.72 },
    build(b) {
      b.post(0.13, 0.15, 0.035, 0x5a3b1e, [0, 0.018, 0], { seg: 11 });
      b.post(0.095, 0.12, 0.034, 0x6d4925, [0.006, 0.048, 0.004], { seg: 10 });
      b.post(0.05, 0.085, 0.032, 0x7d5630, [-0.004, 0.078, 0], { seg: 9 });
      b.post(0.008, 0.045, 0.036, 0x8a6238, [0.004, 0.11, 0], { seg: 8 });
      for (let i = 0; i < 7; i++) b.box([0.004, 0.004, 0.05], 0xc8a94a, [Math.sin(i * 2.1) * 0.1, 0.05 + (i % 3) * 0.012, Math.cos(i * 2.1) * 0.1], { r: [0.4, i * 1.3, 0], bevel: 0 });
      b.post(0.02, 0.024, 0.016, C.steel, [0.07, 0.078, -0.055], { seg: 8 });
      b.ball(0.014, glow(0xff2b1e), [0.07, 0.09, -0.055]);
      b.both((s) => { // two flies
        b.ball([0.008, 0.007, 0.011], 0x1a1a1a, [s * 0.085, 0.14 + s * 0.02, 0.03 * s], { detail: 0 });
        b.box([0.022, 0.002, 0.009], 0xcfd8de, [s * 0.085, 0.147 + s * 0.02, 0.03 * s], { bevel: 0 });
      });
    },
  },
  c4: {
    hold: 'throw', reload: 'throw', left: 'remote', inHand: { pos: [-0.02, 0.07, -0.06], scale: 0.8 },
    build(b) {
      b.post(0.15, 0.15, 0.012, C.white, [0, 0.006, 0], { seg: 14 });
      b.post(0.125, 0.125, 0.075, C.pink, [0, 0.048, 0], { seg: 14 });
      b.post(0.127, 0.127, 0.016, 0x7a4526, [0, 0.05, 0], { seg: 14 });
      b.post(0.127, 0.118, 0.018, C.white, [0, 0.092, 0], { seg: 14 });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        b.ball(0.019, i % 2 ? C.white : 0xff6f91, [Math.cos(a) * 0.1, 0.108, Math.sin(a) * 0.1]);
        b.box([0.018, 0.03, 0.008], C.white, [Math.cos(a) * 0.122, 0.082, Math.sin(a) * 0.122], { r: [0, -a + Math.PI / 2, 0] });
      }
      for (const [x, z, color] of [[-0.035, 0.02, C.blue], [0.035, 0.02, C.yellow], [0, -0.035, C.green]]) {
        b.post(0.0065, 0.0065, 0.065, color, [x, 0.13, z], { seg: 6 });
        b.ball([0.007, 0.013, 0.007], glow(0xffb62e), [x, 0.174, z], { detail: 0 });
      }
      b.box([0.045, 0.02, 0.03], C.black, [0, 0.055, -0.125]);
      b.box([0.03, 0.01, 0.004], glow(0xff2b1e), [0, 0.056, -0.142], { bevel: 0 });
      b.post(0.0025, 0.0025, 0.12, C.dark, [0.02, 0.12, -0.115], { seg: 4 });
    },
  },
};

/** Remote control held in the left hand together with the cake. */
export function buildRemote(b) {
  b.box([0.05, 0.1, 0.024], C.dark, [0, 0.045, 0]);
  b.post(0.014, 0.014, 0.012, C.red, [0, 0.062, -0.017], { r: [Math.PI / 2, 0, 0], seg: 9 });
  b.box([0.03, 0.012, 0.004], C.coil, [0, 0.083, -0.013], { bevel: 0 });
  b.post(0.0025, 0.003, 0.1, C.light, [0.018, 0.14, 0], { seg: 5 });
  b.ball(0.006, C.red, [0.018, 0.19, 0], { detail: 0 });
}
