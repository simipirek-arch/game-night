// Weapons of the animals: shapes and the way they are swung. Space of a weapon: origin in the right paw,
// blades: handle along +Y, cutting side (or the bottom of the pan) towards -Z. Tools with a trigger point to -Z.
import * as THREE from 'three';
import { ANIMAL_WEAPONS } from '../../../shared/defs.js';
import { clamp, setShown } from './anim.js';
import { M } from './materials.js';
import { Rig, glow, memo } from './rig.js';
import { C, grip, rail, screws, trigger } from './weapons/parts.js';

const STEEL = 0xb4bdc6, EDGE = 0xeef3f7, TAPE = 0x2a2c30, SAW = 0xf0561d, SAW_DARK = 0xb93a10;

const BUILDERS = {
  machete(b) {
    b.profile([[0.016, 0.075], [0.016, 0.5], [0.004, 0.565], [-0.026, 0.615], [-0.05, 0.6], [-0.058, 0.54], [-0.056, 0.42], [-0.034, 0.26], [-0.022, 0.13], [-0.022, 0.075]], 0.0062, STEEL, [0, 0, 0], { bevel: 0.0012, m: M.blade });
    b.profile([[-0.03, 0.605], [-0.05, 0.6], [-0.0605, 0.54], [-0.0585, 0.42], [-0.0365, 0.26], [-0.0245, 0.13], [-0.0165, 0.13], [-0.027, 0.26], [-0.047, 0.42], [-0.048, 0.54]], 0.0034, EDGE, [0, 0, 0], { bevel: 0.0014, m: M.chrome });
    b.box([0.0072, 0.3, 0.005], 0x59626c, [0, 0.32, 0.002], { m: M.dark });
    for (const [y, z] of [[0.31, -0.043], [0.46, -0.0615], [0.4, -0.059]]) b.box([0.008, 0.007, 0.007], 0x7d868f, [0, y, z], { r: [0.8, 0, 0], m: M.metal }); // nicks
    b.box([0.03, 0.012, 0.062], C.brass, [0, 0.072, -0.004], { bevel: 0.004 });
    b.loft([[0, -0.072, 0.012, 0.016, 0.02, Math.PI / 2], [0, -0.055, 0.008, 0.017, 0.023, Math.PI / 2], [0, -0.01, 0.0, 0.0145, 0.018, Math.PI / 2], [0, 0.04, -0.002, 0.016, 0.02, Math.PI / 2], [0, 0.068, -0.002, 0.0165, 0.021, Math.PI / 2]], C.woodDark, [0, 0, 0], { seg: 14 });
    for (const y of [-0.045, 0.005, 0.048]) b.axle(0.0045, 0.036, C.brass, [0, y, 0.001]);
    b.ring(0.012, 0.0028, 0x9a3324, [0, -0.082, 0.013], { r: [0, Math.PI / 2, 0], m: M.leather });
    b.box([0.004, 0.09, 0.01], 0x9a3324, [0, -0.135, 0.016], { r: [0.1, 0, 0.12], m: M.cloth });
  },
  bat(b) { // with a few nails, because somebody was bored
    b.post(0.022, 0.028, 0.014, C.woodDark, [0, -0.105, 0]);
    b.post(0.0125, 0.0135, 0.19, TAPE, [0, -0.005, 0], { m: M.cloth });
    for (let i = 0; i < 9; i++) b.ring(0.0135, 0.0018, 0x3d4046, [0, -0.09 + i * 0.021, 0], { r: [Math.PI / 2 + 0.18, 0, 0], m: M.cloth });
    b.post(0.0215, 0.0125, 0.2, C.woodLight, [0, 0.19, 0]); b.post(0.034, 0.0215, 0.2, C.woodLight, [0, 0.388, 0]); b.post(0.0335, 0.034, 0.2, C.woodLight, [0, 0.587, 0]);
    b.ball([0.0335, 0.016, 0.0335], C.woodLight, [0, 0.686, 0], { m: M.wood });
    b.post(0.0348, 0.0346, 0.018, C.redDark, [0, 0.4, 0]); b.post(0.0344, 0.0346, 0.01, C.redDark, [0, 0.43, 0]);
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4, y = 0.47 + (i % 6) * 0.036, s = Math.sin(a), c = Math.cos(a);
      b.box([0.0045, 0.0045, 0.062], STEEL, [s * 0.05, y, c * 0.05], { r: [0.25 * (i % 3 - 1), a, 0], m: M.metal, bevel: 0.0005 });
      b.box([0.011, 0.011, 0.003], STEEL, [s * 0.081, y + 0.0078 * (1 - i % 3), c * 0.081], { r: [0.25 * (i % 3 - 1), a, 0], m: M.metal });
    }
  },
  pan(b) {
    b.post(0.0145, 0.013, 0.17, 0x2b2320, [0, 0.0, 0], { m: M.wood }); b.ball([0.016, 0.014, 0.014], 0x2b2320, [0, -0.085, 0], { m: M.wood });
    b.ring(0.011, 0.003, C.steel, [0, -0.104, 0], { r: [0, Math.PI / 2, 0] });
    b.loft([[0, 0.08, 0, 0.012, 0.009, Math.PI / 2], [0, 0.13, -0.002, 0.011, 0.006, Math.PI / 2], [0, 0.18, -0.012, 0.018, 0.006, Math.PI / 2], [0, 0.205, -0.016, 0.024, 0.006, Math.PI / 2]], C.steel, [0, 0, 0], { m: M.dark });
    for (const x of [-0.009, 0.009]) b.ball(0.005, C.light, [x, 0.193, -0.006], { m: M.metal });
    const iron = 0x33363b; // bottom towards -Z, hollow side towards +Z
    b.tube(0.118, 0.12, 0.012, iron, [0, 0.33, -0.042], { m: M.dark });
    const wall = new THREE.LatheGeometry([[0.118, -0.004], [0.122, 0.004], [0.142, 0.046], [0.146, 0.05], [0.142, 0.052], [0.137, 0.047], [0.116, 0.008], [0.0, 0.006]].map(([x, y]) => new THREE.Vector2(x, y)), 30).rotateX(Math.PI / 2);
    wall.computeVertexNormals();
    b.add(wall, 0x3a3e44, [0, 0.33, -0.044], { m: M.dark });
    for (const r of [0.05, 0.08, 0.105]) b.ring(r, 0.0016, 0x53585f, [0, 0.33, -0.049], { m: M.metal });
    b.ball([0.062, 0.052, 0.006], 0xf7f3ea, [0.012, 0.325, -0.034], { m: M.wet }); b.ball([0.034, 0.03, 0.006], 0xf7f3ea, [-0.038, 0.35, -0.034], { m: M.wet }); // breakfast
    b.ball([0.021, 0.021, 0.014], 0xf7a41b, [0.014, 0.328, -0.028], { m: M.wet });
  },
  pitchfork(b) {
    b.post(0.0145, 0.016, 1.22, C.woodLight, [0, 0.12, 0]);
    for (const [y, c] of [[-0.1, TAPE], [0.36, TAPE]]) for (let i = 0; i < 5; i++) b.ring(0.0165, 0.0026, c, [0, y - 0.03 + i * 0.013, 0], { r: [Math.PI / 2 + 0.15, 0, 0], m: M.cloth });
    b.post(0.017, 0.021, 0.12, C.steel, [0, 0.72, 0]); b.axle(0.004, 0.05, C.light, [0, 0.7, 0]);
    b.axle(0.0115, 0.2, C.steel, [0, 0.79, 0], { m: M.dark });
    for (const x of [-0.1, -0.034, 0.034, 0.1]) {
      b.loft([[x, 0.785, 0, 0.0105, 0.0105, Math.PI / 2], [x * 1.04, 0.84, 0.016, 0.01, 0.01, Math.PI / 2], [x * 1.05, 0.93, 0.012, 0.0085, 0.0085, Math.PI / 2], [x * 1.0, 1.02, -0.008, 0.0065, 0.0065, Math.PI / 2], [x * 0.95, 1.08, -0.026, 0.001, 0.001, Math.PI / 2]], STEEL, [0, 0, 0], { seg: 8, m: M.metal });
    }
    b.ball([0.02, 0.016, 0.02], C.woodLight, [0, -0.49, 0], { m: M.wood });
    for (let i = 0; i < 6; i++) b.box([0.003, 0.11, 0.003], 0xd9b85a, [-0.03 + i * 0.013, 0.83 + (i % 3) * 0.02, 0.01], { r: [0.3 * (i % 2), 0, 0.9 - i * 0.37], bevel: 0 }); // straw
  },
  axe(b) {
    b.loft([[0, -0.14, 0.03, 0.017, 0.03, Math.PI / 2], [0, -0.115, 0.022, 0.016, 0.027, Math.PI / 2], [0, -0.05, 0.004, 0.0145, 0.02, Math.PI / 2], [0, 0.12, -0.006, 0.0145, 0.021, Math.PI / 2], [0, 0.32, 0.004, 0.0145, 0.022, Math.PI / 2], [0, 0.56, 0.0, 0.0145, 0.024, Math.PI / 2], [0, 0.655, 0.0, 0.0145, 0.026, Math.PI / 2]], C.wood, [0, 0, 0], { seg: 14 });
    for (let i = 0; i < 7; i++) b.ring(0.0205, 0.0026, 0x7a2f22, [0, -0.075 + i * 0.0165, 0.001], { r: [Math.PI / 2, 0, 0], s: [0.82, 1.15, 1], m: M.leather });
    b.profile([[0.075, 0.53], [0.075, 0.625], [0.03, 0.635], [-0.03, 0.64], [-0.11, 0.675], [-0.185, 0.715], [-0.2, 0.66], [-0.203, 0.585], [-0.19, 0.5], [-0.17, 0.445], [-0.11, 0.5], [-0.03, 0.535], [0.03, 0.535]], 0.046, 0xb02a20, [0, 0, 0], { bevel: 0.013, m: [6, 0.35, 0.3] });
    b.profile([[-0.128, 0.672], [-0.186, 0.72], [-0.206, 0.66], [-0.21, 0.585], [-0.196, 0.5], [-0.172, 0.44], [-0.128, 0.495], [-0.142, 0.585]], 0.02, STEEL, [0, 0, 0], { bevel: 0.0085, m: M.blade });
    b.profile([[-0.186, 0.72], [-0.206, 0.66], [-0.211, 0.585], [-0.197, 0.5], [-0.172, 0.44], [-0.186, 0.51], [-0.196, 0.585], [-0.192, 0.655]], 0.004, EDGE, [0, 0, 0], { bevel: 0.0015, m: M.chrome });
    b.box([0.05, 0.085, 0.022], C.steel, [0, 0.578, 0.077], { m: M.metal });
    b.box([0.012, 0.012, 0.045], C.light, [0, 0.653, 0]);
  },
  chainsaw(b) {
    b.surface = [5, 0.34, 0.08];
    // rear handle around the paw, engine, front handle
    b.loft([[0, -0.012, 0.075, 0.019, 0.03], [0, 0.0, 0.05, 0.0175, 0.02], [0, 0.004, 0.0, 0.0165, 0.019], [0, 0.004, -0.05, 0.018, 0.022], [0, 0.0, -0.085, 0.026, 0.045]], TAPE, [0, 0, 0], { m: M.rubber });
    b.box([0.034, 0.018, 0.16], TAPE, [0, -0.072, -0.01], { m: M.rubber }); b.box([0.034, 0.075, 0.022], TAPE, [0, -0.04, 0.074], { r: [-0.1, 0, 0], m: M.rubber });
    b.box([0.012, 0.014, 0.036], C.red, [0, -0.02, -0.028]);
    b.box([0.115, 0.135, 0.22], SAW, [0, 0.005, -0.19], { bevel: 0.026, taperY: [0.86, 0.92] });
    b.box([0.09, 0.055, 0.15], 0xf4efe4, [0, 0.082, -0.18], { bevel: 0.02, taperY: [0.8, 0.8] });
    for (let i = 0; i < 6; i++) b.box([0.072, 0.007, 0.007], TAPE, [0, 0.112, -0.235 + i * 0.02]);
    b.both((s) => { for (let i = 0; i < 5; i++) b.box([0.005, 0.008, 0.075], SAW_DARK, [s * 0.058, -0.035 + i * 0.015, -0.13]); });
    b.axle(0.047, 0.018, TAPE, [-0.062, 0.005, -0.2], { m: M.polymer }); b.axle(0.016, 0.024, C.red, [-0.066, 0.005, -0.2]); // starter
    b.box([0.012, 0.012, 0.045], C.red, [-0.072, 0.045, -0.13], { r: [0.4, 0, 0] });
    b.tube(0.019, 0.019, 0.03, TAPE, [-0.045, 0.045, -0.315]); b.tube(0.022, 0.022, 0.018, C.steel, [0.042, -0.02, -0.32]);
    b.box([0.055, 0.05, 0.055], C.steel, [-0.022, -0.02, -0.315], { m: M.dark }); for (let i = 0; i < 3; i++) b.box([0.004, 0.034, 0.045], 0x15171a, [-0.05, -0.02, -0.3 - i * 0.012]);
    b.box([0.022, 0.09, 0.15], C.steel, [0.058, -0.005, -0.265], { bevel: 0.008, m: M.metal }); // clutch cover with a shark's grin
    b.both((k) => b.axle(0.008, 0.012, C.light, [0.07, 0.0, -0.265 + k * 0.026], { seg: 6 }));
    for (let i = 0; i < 6; i++) b.tube(0.0005, 0.0095, 0.018, 0xffffff, [0.071, -0.028 + (i % 2) * 0.013, -0.222 - i * 0.015], { seg: 4, r: [i % 2 ? Math.PI / 2 : -Math.PI / 2, 0, 0], m: M.ivory });
    b.ball([0.005, 0.012, 0.014], 0xffffff, [0.069, 0.03, -0.235]); b.ball([0.004, 0.006, 0.006], 0x111111, [0.074, 0.03, -0.238]); b.box([0.005, 0.006, 0.036], 0x111111, [0.071, 0.045, -0.236], { r: [0.45, 0, 0] });
    b.both((s) => b.box([0.018, 0.2, 0.02], TAPE, [s * 0.075, 0.07, -0.275], { r: [0.18, 0, s * 0.1], bevel: 0.007, m: M.rubber }));
    b.axle(0.0125, 0.135, TAPE, [0, 0.166, -0.258], { m: M.rubber });
    b.box([0.13, 0.085, 0.012], TAPE, [0, 0.13, -0.34], { r: [-0.35, 0, 0], taperY: [0.8, 1], m: M.polymer }); // hand guard
    b.both((s) => b.tube(0.001, 0.009, 0.04, C.light, [0.03, 0.02 + s * 0.022, -0.355], { seg: 4 }));
    // guide bar
    b.profile([[-0.3, -0.034], [-0.82, -0.036], [-0.862, -0.022], [-0.878, 0.005], [-0.862, 0.032], [-0.82, 0.046], [-0.3, 0.044]], 0.0085, STEEL, [0.03, 0, 0], { bevel: 0.0015, m: M.blade });
    b.profile([[-0.4, -0.006], [-0.72, -0.006], [-0.735, 0.005], [-0.72, 0.016], [-0.4, 0.016]], 0.0094, SAW_DARK, [0.03, 0, 0], { bevel: 0.0008, m: M.polymer });
    for (const z of [-0.36, -0.78]) b.axle(0.007, 0.0104, 0x1a1c20, [0.03, 0.005, z]);
    // chain: the top runs forward, the bottom back, the nose turns
    const link = (y, z, up, r = 0) => {
      b.box([0.0125, 0.0085, 0.021], 0x4b525a, [0.03, y, z], { r: [r, 0, 0], bevel: 0.002, m: M.metal });
      b.box([0.0105, 0.0125, 0.0095], C.light, [0.03, y + up * 0.009 * Math.cos(r), z + up * 0.009 * Math.sin(r)], { r: [r, 0, 0], bevel: 0.0015, taperZ: [1, 0.55], m: M.chrome });
    };
    b.bone('chainTop', 'root', [0, 0, 0]); for (let i = 0; i < 20; i++) link(0.047, -0.335 - i * PITCH, 1);
    b.bone('chainBottom', 'root', [0, 0, 0]); for (let i = 0; i < 20; i++) link(-0.0375, -0.335 - i * PITCH, -1);
    b.bone('chainNose', 'root', [0, 0.005, -0.828]);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; b.box([0.0125, 0.0085, 0.021], 0x4b525a, [0.03, Math.cos(a) * 0.044, Math.sin(a) * 0.044], { r: [a, 0, 0], m: M.metal }); b.box([0.0105, 0.012, 0.0095], C.light, [0.03, Math.cos(a) * 0.053, Math.sin(a) * 0.053], { r: [a, 0, 0], m: M.chrome }); }
    b.on('root').box([0.056, 0.02, 0.006], 0x101214, [0, 0.062, -0.083], { m: M.polymer });
    b.bone('fuel', 'root', [-0.024, 0.062, -0.0795]); b.box([0.048, 0.011, 0.002], glow(0x5cff7a), [0.024, 0, 0], { bevel: 0 });
    for (let i = 0; i < 4; i++) { b.bone(`puff${i}`, 'root', [0.045, -0.02, -0.34]); b.ball(0.017, i % 2 ? 0x9a9ea3 : 0x7f8388, [0, 0, 0], { m: M.rubber }); }
    b.surface = null;
  },
  nailgun(b) {
    grip(b, TAPE, { h: 0.13, w: 0.038, d: 0.05, slant: 0.12, y: 0.0 }); trigger(b, 0.045, -0.045);
    b.box([0.064, 0.082, 0.21], C.yellow, [0, 0.105, -0.05], { bevel: 0.018, taperZ: [0.92, 0.9] });
    b.box([0.066, 0.03, 0.15], TAPE, [0, 0.105, -0.03], { bevel: 0.006 });
    b.box([0.046, 0.05, 0.08], C.dark, [0, 0.118, 0.075], { bevel: 0.014 });
    b.tube(0.02, 0.026, 0.06, C.steel, [0, 0.105, -0.178]); b.tube(0.0115, 0.0135, 0.05, C.light, [0, 0.105, -0.225]); b.tube(0.007, 0.007, 0.004, 0x050505, [0, 0.105, -0.251]);
    b.box([0.012, 0.045, 0.012], C.redDark, [0, 0.07, -0.225]);
    b.box([0.07, 0.045, 0.1], TAPE, [0, -0.08, 0.0], { bevel: 0.012 }); b.box([0.072, 0.012, 0.09], C.yellow, [0, -0.062, 0.0]);
    for (let i = 0; i < 3; i++) b.box([0.004, 0.006, 0.01], glow(0x7dff6a), [-0.036, -0.082, -0.02 + i * 0.016], { bevel: 0 });
    b.bone('mag', 'root', [0, 0, 0]);
    b.box([0.024, 0.036, 0.15], C.steel, [0, 0.022, -0.135], { r: [-0.35, 0, 0], bevel: 0.004 });
    for (let i = 0; i < 9; i++) b.box([0.027, 0.03, 0.0035], C.brass, [0, 0.0 + i * 0.0045, -0.075 - i * 0.0125], { r: [-0.35, 0, 0], bevel: 0.001 });
    b.on('root'); screws(b, 0.033, [[0.035, 0.135], [-0.12, 0.135], [-0.12, 0.08], [0.035, 0.08]]);
    b.box([0.02, 0.014, 0.02], TAPE, [0, 0.153, 0.02]); b.box([0.004, 0.018, 0.006], C.red, [0, 0.155, -0.13]);
  },
  sawnoff(b) {
    b.profile([[-0.035, 0.062], [-0.02, 0.022], [0.02, -0.02], [0.05, -0.07], [0.075, -0.088], [0.098, -0.07], [0.09, -0.03], [0.055, 0.035], [0.03, 0.095], [0.0, 0.105]], 0.042, C.woodDark, [0, 0, 0], { bevel: 0.012 });
    for (let i = 0; i < 5; i++) b.box([0.045, 0.011, 0.044], i % 2 ? 0x8d8f93 : 0x9a9ca1, [0, -0.045 + i * 0.012, 0.058 - i * 0.008], { r: [-0.55, 0, 0], bevel: 0.004, m: M.cloth }); // duct tape
    b.box([0.052, 0.062, 0.115], C.steel, [0, 0.08, -0.035], { bevel: 0.01 });
    b.both((s) => { b.box([0.011, 0.034, 0.014], C.dark, [s * 0.014, 0.12, 0.018], { r: [-0.55, 0, 0] }); b.axle(0.012, 0.004, C.brass, [s * 0.027, 0.078, -0.03]); });
    screws(b, 0.026, [[-0.075, 0.095], [-0.075, 0.062], [0.008, 0.095]]); trigger(b, 0.03, -0.045, C.steel);
    b.bone('break', 'root', [0, 0.06, -0.085]);
    b.both((s) => {
      b.tube(0.0185, 0.0195, 0.27, C.dark, [s * 0.019, 0.035, -0.135]); b.tube(0.02, 0.02, 0.012, C.light, [s * 0.019, 0.035, -0.266]);
      b.tube(0.0145, 0.0145, 0.003, 0x050506, [s * 0.019, 0.035, -0.2735], { m: M.rubber }); b.tube(0.0135, 0.0135, 0.012, C.brass, [s * 0.019, 0.035, 0.0]);
    });
    b.box([0.012, 0.006, 0.26], C.steel, [0, 0.053, -0.135]); b.ball(0.0055, C.dotRed, [0, 0.059, -0.262]);
    b.box([0.058, 0.036, 0.13], C.woodDark, [0, 0.01, -0.095], { bevel: 0.013, taperZ: [0.85, 0.8] });
    for (let i = 0; i < 3; i++) b.box([0.062, 0.05, 0.012], 0x9a9ca1, [0, 0.022, -0.125 + i * 0.013], { bevel: 0.006, m: M.cloth });
    b.bone('shell', 'root', [0, 0.02, 0.06]);
    b.both((s) => { b.tube(0.0125, 0.0125, 0.05, C.red, [s * 0.019, 0, 0]); b.tube(0.013, 0.013, 0.012, C.brass, [s * 0.019, 0, 0.028]); });
  },
};
const PITCH = 0.0246;
void rail;

export const armModel = memo((id) => { const b = new Rig(); BUILDERS[id](b); return b.build(); });

/** Resting animation of the moving parts. saw = 0..1 how fast the chain runs, time in seconds. */
export function animateArm(id, bones, { time, saw = 0, reload = 0, shot = 0, fuel = 1 }) {
  if (id === 'chainsaw') {
    bones.fuel.scale.x = Math.max(0.02, fuel);
    const run = saw > 0.02 ? (time * 2.7 % 1) * PITCH : 0;
    bones.chainTop.position.z = -run; bones.chainBottom.position.z = run; bones.chainNose.rotation.x = -(run / PITCH) * (Math.PI / 5);
    for (let i = 0; i < 4; i++) {
      const k = (time * 2.1 + i * 0.25) % 1, puff = bones[`puff${i}`];
      puff.scale.setScalar(saw > 0.1 ? Math.max(1e-4, Math.sin(k * Math.PI) * (0.35 + k * 0.9) * saw) : 1e-4);
      puff.position.set(0.06 + k * 0.1, -0.02 + k * k * 0.2, -0.34 + k * 0.16 + Math.sin(i * 7) * 0.02);
    }
  } else if (id === 'sawnoff') {
    const open = reload > 0 ? clamp(Math.min(reload / 0.14, (0.92 - reload) / 0.1), 0, 1) : 0;
    bones.break.rotation.x = -open * 0.7;
    setShown(bones.shell, reload > 0.25 && reload < 0.62);
    bones.shell.position.set(-0.1 * clamp((0.55 - reload) * 4, 0, 1), 0.085 - 0.2 * clamp((0.55 - reload) * 4, 0, 1), 0.0);
  } else if (id === 'nailgun') {
    const out = reload > 0 ? clamp(Math.min(reload / 0.15, (0.75 - reload) / 0.15), 0, 1) : 0;
    bones.mag.position.set(0, -out * 0.22, out * 0.05); bones.root.position.z = shot * 0.02;
  }
}

/** Geometry on the ground or in flight. */
export const armGeometry = memo((id) => {
  const model = armModel(id), still = model.instance();
  for (const name in still.bones) if (name.startsWith('puff') || name === 'shell') setShown(still.bones[name], false);
  const geo = model.bake(still);
  still.mesh.skeleton.dispose();
  return geo;
});

/**
 * two = where the left paw holds on, turn = how it is turned there; edge = the part that leaves a trail, [from, to] in weapon space.
 * Poses: p = place of the right paw, y and f = directions of the weapon's +Y and -Z.
 */
export const ARMS = {
  machete: { edge: [[0, 0.2, -0.03], [0, 0.62, -0.03]] },
  bat: { two: [0, -0.085, 0], edge: [[0, 0.35, 0], [0, 0.7, 0]] },
  pan: { edge: [[0, 0.2, -0.04], [0, 0.47, -0.04]] },
  pitchfork: { two: [0, 0.36, 0], edge: [[-0.05, 0.9, 0], [0.05, 1.08, 0]] },
  axe: { two: [0, 0.27, 0], edge: [[0, 0.44, -0.18], [0, 0.72, -0.19]] },
  chainsaw: { two: [0, 0.166, -0.258], turn: [0, 0, Math.PI / 2], elbow: new THREE.Vector3(-0.42, -1, 0.12), gun: true, muzzle: [0.03, 0, -0.6] },
  nailgun: { two: [0, 0.03, -0.14], turn: [-0.35, 0, 0], gun: true, muzzle: [0, 0.105, -0.26] },
  sawnoff: { two: [0, 0.055, -0.19], turn: [Math.PI / 2, 0, 0], gun: true, muzzle: [0, 0.095, -0.37] },
};

const pose = (p, y, f) => {
  const Y = new THREE.Vector3(...y).normalize(), Z = new THREE.Vector3(...f).negate(), q = new THREE.Quaternion();
  Z.addScaledVector(Y, -Z.dot(Y)).normalize();
  q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(Y, Z), Y, Z));
  return { p: new THREE.Vector3(...p), q };
};
const swing = (...keys) => keys.map((k) => pose(...k));

/** Third person: places are relative to the middle of the shoulders, in arm lengths. */
export const BODY_POSES = {
  machete: { idle: pose([0.5, -0.2, -0.62], [0.15, 0.85, -0.45], [0, -0.45, -0.85]), swings: [
    swing([[0.72, 0.5, -0.1], [0.55, 0.75, 0.4], [-0.4, 0.3, -0.85]], [[0.05, 0.0, -0.98], [-0.12, 0.1, -1], [-0.75, -0.6, 0]], [[-0.45, -0.45, -0.6], [-0.8, -0.5, -0.35], [-0.4, -0.8, 0.4]]),
    swing([[-0.35, 0.15, -0.55], [-0.85, 0.45, 0.2], [0.3, 0.2, -0.9]], [[0.15, 0.0, -0.98], [0.1, 0.05, -1], [1, 0, 0]], [[0.8, 0.0, -0.4], [0.9, 0.05, 0.35], [0.4, -0.2, 0.8]]),
    swing([[0.2, 0.9, 0.05], [0.05, 0.5, 0.85], [0, 0.9, -0.4]], [[0.05, 0.1, -0.98], [0, 0.2, -1], [0, -1, -0.2]], [[0, -0.65, -0.6], [0, -0.85, -0.5], [0, -0.5, 0.85]])] },
  bat: { idle: pose([0.4, -0.15, -0.5], [0.45, 0.85, 0.3], [-0.4, 0.2, -0.9]), swings: [
    swing([[0.62, 0.2, -0.2], [0.65, 0.5, 0.6], [-0.7, 0, -0.5]], [[0.05, -0.1, -0.85], [-0.1, 0.0, -1], [-1, 0, 0]], [[-0.55, 0.1, -0.45], [-0.85, 0.3, 0.4], [-0.3, 0, 1]])] },
  pan: { idle: pose([0.5, -0.15, -0.62], [0.2, 0.95, -0.2], [-0.2, 0, -1]), block: pose([0.12, -0.12, -0.8], [0.0, 1, 0.05], [0, 0, -1]), swings: [
    swing([[0.7, 0.6, 0.0], [0.45, 0.7, 0.6], [-0.2, 0.6, -0.8]], [[0.1, 0.1, -0.95], [-0.05, 0.4, -0.9], [-0.3, -0.85, -0.4]], [[-0.2, -0.55, -0.6], [-0.4, -0.6, -0.7], [-0.4, -0.7, 0.6]])] },
  pitchfork: { idle: pose([0.35, -0.5, -0.1], [-0.12, 0.35, -1], [0, -1, -0.3]), swings: [
    swing([[0.45, -0.2, 0.3], [-0.1, 0.02, -1], [0, -1, 0]], [[0.12, -0.12, -0.72], [0, 0.0, -1], [0, -1, 0]], [[0.16, -0.16, -0.6], [0, 0.04, -1], [0, -1, 0]])] },
  axe: { idle: pose([0.42, -0.5, -0.35], [-0.35, 0.9, -0.35], [-0.2, -0.3, -1]), swings: [
    swing([[0.15, 0.7, 0.05], [0.05, 0.6, 0.85], [0, 0.9, -0.5]], [[0.0, -0.2, -0.72], [0, 0.05, -1], [0, -1, 0]], [[0, -0.7, -0.5], [0, -0.6, -0.8], [0, -0.8, 0.6]])] },
  chainsaw: { idle: pose([0.3, -0.62, -0.2], [0.1, 1, 0.3], [-0.12, 0.3, -1]), active: pose([0.2, -0.3, -0.42], [0.3, 1, 0], [-0.08, 0.06, -1]) },
  nailgun: { idle: pose([0.25, -0.2, -0.72], [0, 1, 0], [-0.12, 0, -1]) },
  sawnoff: { idle: pose([0.25, -0.22, -0.62], [0, 1, 0], [-0.1, 0, -1]) },
};

/** First person: metres from the eye. */
export const VIEW_POSES = {
  machete: { idle: pose([0.25, -0.2, -0.5], [-0.12, 0.85, -0.5], [-0.35, -0.4, -0.85]), swings: [
    swing([[0.35, 0.0, -0.46], [0.5, 0.85, -0.05], [-0.4, 0.2, -0.9]], [[0.06, -0.1, -0.6], [-0.3, 0.45, -0.85], [-0.85, -0.5, 0]], [[-0.2, -0.21, -0.52], [-0.8, 0.12, -0.6], [-0.3, -0.8, 0.4]]),
    swing([[-0.15, -0.1, -0.5], [-0.75, 0.6, -0.25], [0.3, 0.2, -0.9]], [[0.08, -0.12, -0.6], [0.25, 0.45, -0.85], [1, -0.1, 0]], [[0.31, -0.15, -0.5], [0.8, 0.35, -0.45], [0.3, -0.4, 0.8]]),
    swing([[0.2, 0.03, -0.46], [0.1, 0.95, 0.25], [0, 0.6, -0.8]], [[0.06, -0.08, -0.64], [-0.1, 0.45, -0.9], [0, -0.9, -0.5]], [[0.02, -0.25, -0.56], [-0.12, 0.05, -1], [0, -1, -0.05]])] },
  bat: { idle: pose([0.25, -0.25, -0.5], [-0.08, 0.95, -0.3], [-0.4, 0.2, -0.9]), swings: [
    swing([[0.34, -0.11, -0.46], [0.62, 0.8, 0.05], [-0.7, 0, -0.5]], [[0.08, -0.13, -0.58], [-0.12, 0.42, -0.92], [-1, 0, 0]], [[-0.17, -0.13, -0.52], [-0.85, 0.42, -0.35], [-0.3, 0, 1]])] },
  pan: { idle: pose([0.25, -0.24, -0.46], [-0.12, 0.95, -0.25], [-0.25, 0, -1]), block: pose([0.05, -0.4, -0.5], [-0.08, 1, 0.02], [0, 0, -1]), swings: [
    swing([[0.33, -0.02, -0.44], [0.4, 0.9, 0.05], [-0.2, 0.6, -0.8]], [[0.1, -0.1, -0.6], [-0.15, 0.6, -0.75], [-0.4, -0.75, -0.5]], [[-0.04, -0.24, -0.56], [-0.42, 0.22, -0.9], [-0.4, -0.8, 0.2]])] },
  pitchfork: { idle: pose([0.24, -0.29, -0.26], [-0.2, 0.3, -1], [0, -1, -0.2]), swings: [
    swing([[0.27, -0.25, -0.12], [-0.17, 0.2, -1], [0, -1, 0]], [[0.09, -0.15, -0.74], [-0.03, 0.07, -1], [0, -1, 0]], [[0.12, -0.17, -0.64], [-0.05, 0.1, -1], [0, -1, 0]])] },
  axe: { idle: pose([0.27, -0.33, -0.44], [-0.32, 0.92, -0.2], [-0.35, -0.2, -0.9]), swings: [
    swing([[0.23, -0.12, -0.52], [0.2, 0.95, 0.12], [0, 0.5, -0.9]], [[0.05, -0.18, -0.6], [-0.05, 0.42, -0.9], [0, -0.9, -0.42]], [[0.03, -0.33, -0.58], [-0.08, 0.1, -1], [0, -1, -0.1]])] },
  chainsaw: { idle: pose([0.26, -0.36, -0.36], [0.1, 1, 0.5], [-0.36, 0.5, -1]), active: pose([0.22, -0.32, -0.42], [0.35, 1, 0.3], [-0.32, 0.36, -1]) },
  nailgun: { idle: pose([0.17, -0.22, -0.44], [0, 1, 0], [-0.06, 0.0, -1]) },
  sawnoff: { idle: pose([0.17, -0.22, -0.42], [0, 1, 0], [-0.05, 0.02, -1]) },
};

/** Share of a swing that passes before the contact: the server resolves the hit at exactly that moment. */
const windupShare = (id, dur) => clamp((ANIMAL_WEAPONS[id].windup ?? 0.1) / Math.max(dur, 0.1), 0.08, 0.6);

/** Place of a weapon at the time t (0..1) of a swing; out = {p, q}. */
export function sampleSwing(poses, id, combo, t, dur, out) {
  const set = poses[id], keys = set.swings?.[combo % set.swings.length];
  if (!keys || t <= 0 || t >= 1) { out.p.copy(set.idle.p); out.q.copy(set.idle.q); return out; }
  const w = windupShare(id, dur), a = w * 0.6, end = Math.min(w + 0.14, 0.85), rest = end + (1 - end) * 0.25;
  let from, to, k;
  if (t < a) { from = set.idle; to = keys[0]; k = 1 - (1 - t / a) ** 2; }
  else if (t < w) { from = keys[0]; to = keys[1]; k = ((t - a) / (w - a)) ** 1.6; }
  else if (t < end) { from = keys[1]; to = keys[2]; k = 1 - (1 - (t - w) / (end - w)) ** 2; }
  else if (t < rest) { from = to = keys[2]; k = 1; }
  else { from = keys[2]; to = set.idle; k = (t - rest) / (1 - rest); k = k * k * (3 - 2 * k); }
  out.p.lerpVectors(from.p, to.p, k); out.q.slerpQuaternions(from.q, to.q, k);
  return out;
}

const STEPS = 14, SPAN = 0.075; // seconds that the smear lasts
const _pose = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, _v = new THREE.Vector3();
/** Bright ribbon that the edge of a weapon draws in the air. */
export class Trail {
  constructor(material) {
    const geo = new THREE.BufferGeometry(), index = [];
    geo.setAttribute('position', new THREE.Float32BufferAttribute(STEPS * 6, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(STEPS * 6, 3));
    for (let i = 0; i < STEPS - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setIndex(index);
    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 6;
  }
  /** unit = length unit of the poses, size = scale of the weapon. */
  update(poses, id, combo, t, dur, unit, size) {
    const edge = ARMS[id]?.edge, w = edge && t > 0 ? windupShare(id, dur) : 0, start = w * 0.6;
    this.mesh.visible = !!edge && t > start && t < w + 0.14 + SPAN / dur;
    if (!this.mesh.visible) return;
    const { position, color } = this.mesh.geometry.attributes;
    for (let i = 0; i < STEPS; i++) {
      const age = i / (STEPS - 1), at = clamp(t - (age * SPAN) / dur, start, w + 0.14);
      sampleSwing(poses, id, combo, at, dur, _pose);
      for (let j = 0; j < 2; j++) {
        _v.fromArray(edge[j]).multiplyScalar(size).applyQuaternion(_pose.q).addScaledVector(_pose.p, unit);
        position.setXYZ(i * 2 + j, _v.x, _v.y, _v.z);
        const glare = (1 - age) ** 1.8 * (j ? 0.17 : 0);
        color.setXYZ(i * 2 + j, glare, glare * 0.97, glare * 0.88);
      }
    }
    position.needsUpdate = color.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); }
}
