// Hand-thrown explosives. The same shapes are used in the hand and in flight (origin = centre of the item).
import { G } from '../materials.js';
import { glow } from '../rig.js';
import { C } from './parts.js';

const PAPER = [12, 0.75, 0], ICING = [12, 0.3, 0], DUNG = [14, 0.8, 0];

export const explosives = {
  dynamite: {
    hold: 'throw', reload: 'throw', left: null, // left: what the other hand does
    build(b) {
      for (const [x, z, y] of [[-0.021, -0.012, 0.03], [0.021, -0.012, 0.034], [0, 0.024, 0.028]]) {
        b.lathe([[-0.1, 0], [-0.1, 0.0165, 1], [-0.097, 0.02, 1], [0.093, 0.02, 1], [0.096, 0.0172, 1], [0.094, 0.0135], [0.093, 0]], C.red, [x, y, z], { axis: 'y', y: true, m: PAPER });
        b.fine(() => { b.lathe([[0.0935, 0.0128], [0.0945, 0]], 0xd9c08a, [x, y, z], { axis: 'y', m: PAPER }); for (const d of [-0.082, 0.078]) b.lathe([[d - 0.003, 0.0203], [d + 0.003, 0.0203]], C.redDark, [x, y, z], { axis: 'y', m: PAPER }); });
      }
      for (const y of [-0.035, 0.09]) for (let i = 0; i < 2; i++) b.path([0, 1, 2, 3, 4, 5].map((k) => { const a = k * 1.047 + 0.0, r = k % 2 ? 0.0455 : 0.0375; return [Math.sin(a) * r, y + i * 0.009, -Math.cos(a) * r * 0.95 + 0.002]; }), [0.0095, 0.003], 0x3a3d42, [0, 0, 0], { closed: true, steps: 4, across: [0, 1, 0], m: G.cloth });
      b.decal('tnt', [0, 0.03, -0.0385], 0.046, { on: [0, Math.PI, 0] }); b.box([0.052, 0.036, 0.004], 0xe9dfc0, [0, 0.03, -0.0355], { m: PAPER });
      b.box([0.03, 0.046, 0.012], C.black, [0, 0.03, 0.046]); b.box([0.022, 0.014, 0.002], glow(0xff4a32), [0, 0.04, 0.0525], { bevel: 0 }); b.path([[0.01, 0.054, 0.046], [0.018, 0.12, 0.046], [0.006, 0.15, 0.03], [0, 0.126, 0.024]], 0.0018, C.yellow, [0, 0, 0], { steps: 4, m: G.rubber });
      b.path([[0, 0.12, 0.022], [0.002, 0.15, 0.021], [0.012, 0.178, 0.018], [0.03, 0.194, 0.02], [0.048, 0.212, 0.02]], 0.0036, 0xd9cfb4, [0, 0, 0], { steps: 4, m: G.cloth });
      b.bone('spark', 'root', [0.05, 0.215, 0.02]);
      b.ball(0.0085, glow(0xfff0b0), [0, 0, 0]);
      for (let i = 0; i < 9; i++) { const a = i * 2.4, u = Math.cos(i * 1.7), l = 0.014 + (i % 3) * 0.006; b.lathe([[0.004, 0.0024], [l, 0.0002]], i % 2 ? glow(0xffc23c) : glow(0xff7a1e), [0, 0, 0], { axis: 'y', r: [u * 1.3, a, a * 0.7], seg: 4 }); }
    },
  },
  egg: {
    hold: 'throw', reload: 'throw', left: null,
    build(b) {
      const rows = []; for (let i = 0; i <= (b.low ? 7 : 16); i++) { const a = (i / (b.low ? 7 : 16)) * Math.PI, y = -Math.cos(a); rows.push([y * 0.067, Math.sin(a) * 0.052 * (1 - y * 0.12)]); } rows[0][1] = rows[rows.length - 1][1] = 0;
      b.lathe(rows, 0xf2e2c2, [0, 0.035, 0], { axis: 'y', m: [12, 0.3, 0] });
      const at = (y) => 0.0524 * Math.sqrt(1 - (y / 0.067) ** 2) * (1 - (y / 0.067) * 0.12); // painted for Easter
      const stripe = (y0, y1, color) => b.lathe([0, 1, 2, 3].map((i) => { const y = y0 + (y1 - y0) * i / 3; return [y, at(y)]; }), color, [0, 0.035, 0], { axis: 'y', m: [12, 0.28, 0] }); stripe(-0.012, 0.012, C.red); b.fine(() => { stripe(0.017, 0.021, C.blue); stripe(-0.021, -0.017, C.blue); stripe(-0.038, -0.032, C.orange); });
      b.fine(() => { for (let i = 0; i < 12; i++) { const a = i * 0.5236; b.ball([0.0062, 0.0062, 0.0014], i % 2 ? C.yellow : 0xf6f0e0, [Math.sin(a) * at(0) * 1.0, 0.035, Math.cos(a) * at(0)], { r: [0, a, 0], m: [12, 0.28, 0] }); } });
      b.lathe([[0.096, 0.019], [0.098, 0.0215, 1], [0.105, 0.0205, 1], [0.108, 0.0145, 1], [0.12, 0.0135, 1], [0.123, 0.0105, 1], [0.123, 0]], C.gun, [0, 0, 0], { axis: 'y' });
      b.path([[0.0, 0.125, 0], [0.016, 0.127, 0], [0.032, 0.114, 0], [0.047, 0.088, 0], [0.056, 0.058, 0]], [0.013, 0.0032], C.steel, [0, 0, 0], { across: [0, 0, 1], steps: 4 }); b.axle(0.0024, 0.034, C.light, [0, 0.114, 0], { r: [0, Math.PI / 2, 0] });
      b.ring(0.0155, 0.0021, C.brass, [-0.005, 0.11, -0.03], { r: [0, Math.PI / 2 - 0.4, 0] }); b.decal('smile', [0, 0.066, -0.0405], 0.022, { on: [0.5, Math.PI, 0] });
    },
  },
  mine: {
    hold: 'throw', reload: 'throw', left: null, inHand: { pos: [-0.015, 0.075, -0.05], scale: 0.72 },
    build(b) {
      const coil = (r, y, thick, color, start, turns = 1) => b.path(Array.from({ length: b.low ? 8 : 16 }, (_, i) => { const a = start + (i / (b.low ? 8 : 16)) * 6.283 * turns; return [Math.cos(a) * r * (1 + 0.04 * Math.sin(a * 3)), y + Math.sin(a * 2 + r * 40) * 0.003, Math.sin(a) * r]; }), thick, color, [0, 0, 0], { closed: turns === 1, steps: 2, m: DUNG });
      b.lathe([[0, 0.12], [0.03, 0.115], [0.06, 0.075], [0.085, 0.0]].reverse().map(([y, r]) => [y, r]).reverse(), 0x5a3b1e, [0, 0, 0], { axis: 'y', m: DUNG });
      coil(0.112, 0.024, 0.03, 0x5f3f20, 0); coil(0.078, 0.056, 0.0275, 0x6d4925, 1); coil(0.043, 0.085, 0.0235, 0x7a5430, 2); b.loft([[0.018, 0.1, 0.0, 0.021, 0.021, Math.PI / 2], [0.004, 0.118, 0.004, 0.0165, 0.0165, Math.PI / 2], [-0.006, 0.134, 0, 0.0085, 0.0085, Math.PI / 2], [-0.013, 0.146, -0.004, 0.001, 0.001, Math.PI / 2]], 0x86602f, [0, 0, 0], { m: DUNG });
      b.fine(() => { for (let i = 0; i < 14; i++) b.box([0.0032, 0.0026, 0.036 + (i % 3) * 0.012], i % 2 ? 0xc8a94a : 0xa98c3a, [Math.sin(i * 2.1) * (0.09 + (i % 4) * 0.012), 0.044 + (i % 4) * 0.014, Math.cos(i * 2.1) * (0.09 + (i % 4) * 0.012)], { r: [0.4 - (i % 3) * 0.4, i * 1.3, 0], bevel: 0.0008, m: G.cloth }); for (let i = 0; i < 3; i++) b.ball([0.007, 0.005, 0.01], 0xe3b32c, [Math.cos(i * 2 + 1) * 0.095, 0.065, Math.sin(i * 2 + 1) * 0.095]); });
      b.lathe([[-0.012, 0.018], [-0.01, 0.0235, 1], [0.004, 0.0225, 1], [0.008, 0.017, 1], [0.008, 0]], C.gun, [0.07, 0.082, -0.055], { axis: 'y' }); b.fine(() => { for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.78; b.axle(0.002, 0.012, C.light, [0.07 + Math.cos(a) * 0.022, 0.082, -0.055 + Math.sin(a) * 0.022], { r: [0, -a, 0] }); } });
      b.ball([0.0135, 0.012, 0.0135], glow(0xff2b1e), [0.07, 0.091, -0.055]); b.path([[0.066, 0.09, -0.04], [0.05, 0.11, -0.02], [0.03, 0.1, -0.005]], 0.0026, C.red, [0, 0, 0], { steps: 4, m: G.rubber });
      b.both((s) => { // two flies
        const F = [s * 0.075, 0.142 + s * 0.012, 0.034 * s]; b.ball([0.0065, 0.006, 0.0095], 0x16191d, F, { m: [12, 0.2, 0.3] }); b.fine(() => { b.ball([0.0055, 0.005, 0.005], 0x7a1f16, [F[0], F[1] + 0.001, F[2] - 0.011], { m: G.gloss }); b.both((k) => b.box([0.018, 0.0008, 0.0085], 0xcfd8de, [F[0] + k * 0.0115, F[1] + 0.007, F[2] + 0.004], { r: [0, k * 0.5, k * 0.35], bevel: 0.0002, m: G.gloss })); });
      });
    },
  },
  c4: {
    hold: 'throw', reload: 'throw', left: 'remote', inHand: { pos: [-0.02, 0.07, -0.06], scale: 0.8 },
    build(b) {
      b.lathe([[0, 0], [0, 0.1], [0.006, 0.148, 1], [0.01, 0.152, 1], [0.012, 0.148, 1], [0.009, 0.12], [0.009, 0]].map(([y, r]) => [y, r]), C.white, [0, 0, 0], { axis: 'y' });
      b.lathe([[0.008, 0.124], [0.014, 0.126], [0.036, 0.1255], [0.0365, 0.1235], [0.049, 0.1235], [0.0495, 0.1255], [0.08, 0.1255], [0.086, 0.122], [0.0865, 0]], 0xe8a2b4, [0, 0, 0], { axis: 'y', m: ICING }); b.lathe([[0.037, 0.1238], [0.0485, 0.1238]], 0x6a3a20, [0, 0, 0], { axis: 'y', m: ICING });
      // icing on the top runs down the side
      b.lathe([[0.076, 0.1262], [0.08, 0.1292], [0.092, 0.1275], [0.1, 0.117], [0.1015, 0]], C.white, [0, 0, 0], { axis: 'y', m: ICING }); for (let i = 0; i < 14; i++) { const a = i * 0.4488, l = 0.012 + ((i * 7) % 5) * 0.005; b.loft([[0, 0.088, 0, 0.0125, 0.007, Math.PI / 2], [0, 0.08 - l * 0.6, 0.0008, 0.0082, 0.005, Math.PI / 2], [0, 0.078 - l, 0.001, 0.0088, 0.0058, Math.PI / 2], [0, 0.072 - l, 0, 0.003, 0.002, Math.PI / 2]], C.white, [Math.sin(a) * 0.1262, 0, Math.cos(a) * 0.1262], { r: [0, a, 0], seg: 10, m: ICING }); }
      for (let i = 0; i < 10; i++) { const a = i * 0.6283, x = Math.cos(a) * 0.098, z = Math.sin(a) * 0.098; b.lathe([[0, 0.0165], [0.005, 0.0175], [0.012, 0.0115], [0.015, 0.0125], [0.021, 0.005], [0.026, 0.0002]], i % 2 ? 0xf7d8e0 : C.white, [x, 0.099, z], { axis: 'y', m: ICING, seg: b.low ? 5 : 14 }); if (i % 2 === 0) b.ball(0.0085, 0xc2202c, [x, 0.127, z], { m: [12, 0.12, 0] }); }
      for (const [x, z, color] of [[-0.04, 0.025, C.blue], [0.04, 0.025, C.yellow], [0, -0.045, C.green]]) {
        b.lathe([[0.1, 0.0062], [0.16, 0.0062, 1], [0.163, 0.0045, 1], [0.163, 0]], color, [x, 0, z], { axis: 'y', m: ICING }); b.fine(() => { for (let i = 0; i < 5; i++) b.ring(0.0063, 0.0012, C.white, [x, 0.107 + i * 0.011, z], { r: [Math.PI / 2 + 0.3, 0, 0], m: ICING }); b.post(0.0009, 0.0009, 0.008, C.black, [x, 0.166, z]); });
        b.lathe([[-0.009, 0.001], [-0.004, 0.0062], [0.004, 0.0055], [0.016, 0.0003]], glow(0xffb62e), [x, 0.177, z], { axis: 'y' }); b.ball([0.003, 0.005, 0.003], glow(0xfff3c0), [x, 0.174, z]);
      }
      b.box([0.06, 0.034, 0.03], C.black, [0, 0.05, -0.128], { bevel: 0.004 }); b.fine(() => { b.box([0.038, 0.017, 0.003], 0x120606, [0, 0.053, -0.1435], { bevel: 0.001, m: G.gloss }); for (const [x, w] of [[-0.012, 0.0015], [-0.004, 0.0062], [0.007, 0.0062]]) { b.box([w, 0.0016, 0.001], glow(0xff2b1e), [x, 0.059, -0.1454], { bevel: 0 }); b.box([w, 0.0016, 0.001], glow(0xff2b1e), [x, 0.053, -0.1454], { bevel: 0 }); b.box([w, 0.0016, 0.001], glow(0xff2b1e), [x, 0.047, -0.1454], { bevel: 0 }); } }); b.box([0.03, 0.004, 0.0015], glow(0xff2b1e), [0, 0.0385, -0.1438], { bevel: 0 });
      b.path([[0.02, 0.066, -0.128], [0.03, 0.1, -0.13], [0.03, 0.118, -0.1], [0.02, 0.104, -0.07]], 0.0026, C.red, [0, 0, 0], { steps: 4, m: G.rubber }); b.path([[-0.02, 0.066, -0.128], [-0.034, 0.095, -0.134], [-0.036, 0.116, -0.104], [-0.026, 0.104, -0.075]], 0.0026, C.blue, [0, 0, 0], { steps: 4, m: G.rubber }); b.post(0.0018, 0.0022, 0.12, C.light, [0.024, 0.125, -0.128]); b.ball(0.0042, C.red, [0.024, 0.186, -0.128]);
      b.decal('love', [0, 0.1022, 0.045], 0.032, { side: 'up' });
    },
  },
};

/** Remote control held in the left hand together with the cake. `b` is a GunRig or a Rig. */
export function buildRemote(b) {
  b.box([0.05, 0.1, 0.024], C.black, [0, 0.045, 0], { bevel: 0.006 }); b.box([0.044, 0.03, 0.026], C.gun, [0, 0.075, 0], { bevel: 0.004 });
  b.post(0.0155, 0.0155, 0.006, C.yellow, [0, 0.048, -0.013], { r: [Math.PI / 2, 0, 0] }); b.post(0.0115, 0.0125, 0.012, C.red, [0, 0.048, -0.018], { r: [Math.PI / 2, 0, 0], m: G.gloss });
  b.box([0.03, 0.012, 0.004], C.coil, [0, 0.083, -0.013], { bevel: 0 }); for (const x of [-0.012, 0, 0.012]) b.ball([0.0036, 0.0036, 0.002], x ? C.dotGreen : C.dotRed, [x, 0.068, -0.0135]);
  b.post(0.002, 0.003, 0.1, C.light, [0.018, 0.14, 0]); b.ball(0.0055, C.red, [0.018, 0.19, 0]);
}
