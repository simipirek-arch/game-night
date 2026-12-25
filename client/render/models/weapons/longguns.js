import { C, grip, trigger, irons, scope } from './parts.js';

const shell = (b, pos, opts) => {
  b.tube(0.0105, 0.0105, 0.045, C.red, pos, { seg: 8, ...opts });
  b.tube(0.0112, 0.0112, 0.012, C.brass, [pos[0], pos[1], pos[2] + 0.028], { seg: 8 });
};

export const longguns = {
  // Grandpa's side-by-side: engraved receiver, two hammers, barrels break open.
  double: {
    hold: 'rifle', fore: [0, 0.052, -0.22], sight: 0.121, muzzle: [0, 0.095, -0.6], reload: 'break',
    build(b) {
      b.profile([[-0.03, 0.055], [-0.02, 0.02], [0.03, -0.03], [0.08, -0.03], [0.32, -0.075], [0.335, 0.05], [0.12, 0.055], [0.04, 0.1], [0.0, 0.105]], 0.04, C.wood, [0, 0, 0], { bevel: 0.009 });
      b.box([0.042, 0.13, 0.014], C.redDark, [0, -0.012, 0.335], { r: [0.1, 0, 0] });
      b.box([0.05, 0.062, 0.11], C.light, [0, 0.08, -0.03], { bevel: 0.01 });
      b.both((s) => {
        b.tube(0.014, 0.014, 0.004, C.gold, [s * 0.026, 0.078, -0.03], { r: [0, Math.PI / 2, 0], seg: 6 });
        b.box([0.01, 0.03, 0.014], C.steel, [s * 0.014, 0.12, 0.022], { r: [-0.5, 0, 0] });
      });
      trigger(b, 0.03, -0.045, C.steel);
      b.bone('break', 'root', [0, 0.06, -0.085]);
      b.both((s) => {
        b.tube(0.0165, 0.018, 0.5, C.dark, [s * 0.0172, 0.035, -0.255], { seg: 10 });
        b.tube(0.0175, 0.0175, 0.012, C.light, [s * 0.0172, 0.035, -0.5], { seg: 10 });
        b.tube(0.0125, 0.0125, 0.006, 0x08090a, [s * 0.0172, 0.035, -0.506], { seg: 10 });
        b.tube(0.0125, 0.0125, 0.012, C.brass, [s * 0.0172, 0.035, 0.0], { seg: 8 });
      });
      b.box([0.01, 0.006, 0.5], C.steel, [0, 0.052, -0.255]);
      b.ball(0.005, C.dotRed, [0, 0.058, -0.495]);
      b.box([0.054, 0.032, 0.2], C.wood, [0, 0.008, -0.12], { bevel: 0.012, taperZ: [0.8, 0.7] });
      b.bone('shell', 'root', [0, 0.02, 0.06]);
      b.both((s) => shell(b, [s * 0.017, 0, 0]));
    },
  },
  // Pump shotgun whose forend is the T-handle of a bicycle pump, with a pressure gauge.
  pump: {
    hold: 'rifle', fore: [0, 0.03, -0.31], sight: 0.135, muzzle: [0, 0.092, -0.66], action: 'pump', reload: 'shells',
    build(b) {
      grip(b, C.black, { slant: 0.35 });
      trigger(b, 0.03, -0.05);
      b.profile([[-0.13, 0.115], [-0.13, 0.05], [0.05, 0.045], [0.07, 0.07], [0.05, 0.115]], 0.042, C.dark);
      b.profile([[0.05, 0.1], [0.05, 0.05], [0.29, -0.03], [0.31, -0.03], [0.315, 0.085]], 0.038, C.black);
      b.box([0.004, 0.026, 0.07], C.brass, [0.021, 0.085, -0.03]);
      b.tube(0.0165, 0.0165, 0.52, C.steel, [0, 0.092, -0.39]);
      b.tube(0.02, 0.02, 0.014, C.light, [0, 0.092, -0.65]);
      b.tube(0.0155, 0.0155, 0.42, C.light, [0, 0.056, -0.33]);
      b.tube(0.02, 0.02, 0.03, C.red, [0, 0.056, -0.545]);
      b.tube(0.021, 0.021, 0.012, C.white, [-0.03, 0.1, -0.1], { r: [0, Math.PI / 2, 0], seg: 12 });
      b.tube(0.024, 0.024, 0.01, C.red, [-0.0275, 0.1, -0.1], { r: [0, Math.PI / 2, 0], seg: 12 });
      b.box([0.002, 0.016, 0.003], C.red, [-0.037, 0.105, -0.103], { r: [0.7, 0, 0] });
      irons(b, 0.135, -0.05, -0.62, 0.003, C.dotRed, 0.018);
      b.bone('pump', 'root', [0, 0.05, -0.31]);
      b.tube(0.029, 0.029, 0.13, C.red, [0, 0.003, 0], { seg: 10 });
      for (let i = 0; i < 5; i++) b.tube(0.032, 0.032, 0.012, C.redDark, [0, 0.003, -0.048 + i * 0.024], { seg: 10 });
      b.bone('shell', 'root', [0, 0.02, -0.06]);
      shell(b, [0, 0, 0]);
    },
  },
  // Full-auto shotgun fed from a cabbage.
  autoshot: {
    hold: 'rifle', fore: [0, 0.045, -0.29], sight: 0.158, muzzle: [0, 0.09, -0.56], action: 'slide', reload: 'mag', magOut: [0, -0.26, -0.05],
    build(b) {
      grip(b, C.black, { slant: 0.28 });
      trigger(b, 0.032, -0.05);
      b.box([0.054, 0.075, 0.3], C.oliveDark, [0, 0.085, -0.07], { bevel: 0.01 });
      b.box([0.02, 0.014, 0.24], C.black, [0, 0.128, -0.09]);
      b.box([0.05, 0.06, 0.16], C.woodLight, [0, 0.075, -0.29], { bevel: 0.014 });
      b.tube(0.021, 0.023, 0.2, C.dark, [0, 0.095, -0.44]);
      b.tube(0.03, 0.026, 0.05, C.black, [0, 0.095, -0.535], { seg: 8 });
      b.profile([[0.08, 0.115], [0.08, 0.06], [0.27, 0.01], [0.285, 0.11]], 0.034, C.black);
      // cleaver welded to the side
      b.box([0.005, 0.07, 0.15], C.chrome, [0.031, 0.075, -0.33], { taperZ: [1, 0.8] });
      b.tube(0.006, 0.006, 0.006, 0x222222, [0.031, 0.093, -0.385], { r: [0, Math.PI / 2, 0] });
      irons(b, 0.158, 0.02, -0.4, 0.024, C.dotGreen);
      b.bone('slide', 'root', [0, 0, 0]);
      b.box([0.03, 0.012, 0.016], C.light, [0.035, 0.108, -0.02]);
      b.bone('mag', 'root', [0, -0.045, -0.13]);
      b.ball([0.062, 0.074, 0.074], 0x9fce5a, [0, 0, 0], { detail: 1 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        b.ball([0.032, 0.05, 0.05], i % 2 ? 0x6fae3c : 0x86bf4b, [Math.sin(a) * 0.042, -0.018, Math.cos(a) * 0.05], { detail: 0 });
      }
      b.box([0.03, 0.05, 0.05], 0xdfe8b8, [0, 0.07, 0]);
    },
  },
  // Carved walnut bolt-action with a deer tag and leather wrap.
  hunting: {
    hold: 'rifle', fore: [0, 0.045, -0.29], sight: 0.158, muzzle: [0, 0.085, -0.82], action: 'bolt', reload: 'bolt',
    build(b) {
      b.profile([[-0.42, 0.075], [-0.41, 0.05], [-0.14, 0.04], [-0.05, 0.035], [-0.01, 0.0], [0.02, -0.045], [0.06, -0.05], [0.09, -0.015], [0.32, -0.06], [0.33, 0.065], [0.18, 0.085], [0.05, 0.06], [0.02, 0.085], [-0.2, 0.085]], 0.042, C.wood, [0, 0, 0], { bevel: 0.01 });
      b.box([0.044, 0.13, 0.014], C.black, [0, 0.002, 0.332]);
      b.tube(0.012, 0.012, 0.03, C.white, [0, 0.07, -0.42]);
      trigger(b, 0.02, -0.052, C.steel);
      b.tube(0.02, 0.02, 0.2, C.steel, [0, 0.092, -0.07]);
      b.tube(0.0105, 0.0145, 0.62, C.dark, [0, 0.088, -0.48]);
      b.tube(0.015, 0.015, 0.02, C.light, [0, 0.088, -0.79]);
      b.box([0.008, 0.02, 0.012], C.black, [0, 0.105, -0.76]);
      b.box([0.047, 0.055, 0.075], 0x7a4a2a, [0, 0.013, 0.21], { r: [0.1, 0, 0] });
      for (let i = 0; i < 4; i++) b.tube(0.0055, 0.007, 0.045, C.brass, [0.027, 0.018, 0.185 + i * 0.017], { r: [Math.PI / 2, 0, 0], seg: 6 });
      scope(b, 0.158, -0.06, { len: 0.25, bell: 0.03, color: 0x2c3a2c, mount: 0.02 });
      b.bone('bolt', 'root', [0, 0.095, 0.03]);
      b.tube(0.012, 0.012, 0.07, C.chrome, [0, 0, 0.02]);
      b.axle(0.005, 0.05, C.chrome, [0.034, -0.012, 0.012], { r: [0, 0, -0.4] });
      b.ball(0.012, C.chrome, [0.058, -0.023, 0.012]);
      b.bone('shell', 'root', [0.0, 0.14, 0.0]);
      b.tube(0.002, 0.007, 0.06, C.brass, [0, 0, 0], { seg: 7 });
    },
  },
  // Elephant gun: enormous green rifle with ivory tusks around the muzzle brake.
  awp: {
    hold: 'rifle', fore: [0, 0.04, -0.33], sight: 0.176, muzzle: [0, 0.088, -0.98], action: 'bolt', reload: 'bolt',
    build(b) {
      b.profile([[-0.42, 0.105], [-0.42, 0.045], [-0.12, 0.02], [-0.035, 0.03], [-0.02, -0.06], [0.03, -0.06], [0.045, -0.01], [0.09, -0.01], [0.13, -0.06], [0.36, -0.075], [0.37, 0.095], [0.16, 0.115], [0.02, 0.085], [-0.1, 0.105]], 0.052, 0x55803e, [0, 0, 0], { bevel: 0.011 });
      b.box([0.055, 0.17, 0.018], C.black, [0, 0.01, 0.372]);
      b.box([0.04, 0.03, 0.13], C.black, [0, 0.115, 0.23]);
      trigger(b, 0.022, -0.056);
      b.tube(0.024, 0.024, 0.24, C.dark, [0, 0.098, -0.1]);
      b.tube(0.0145, 0.019, 0.62, C.steel, [0, 0.092, -0.55]);
      b.box([0.05, 0.036, 0.075], C.black, [0, 0.092, -0.89], { bevel: 0.01 });
      b.box([0.052, 0.018, 0.012], C.light, [0, 0.092, -0.905]);
      b.box([0.052, 0.018, 0.012], C.light, [0, 0.092, -0.88]);
      b.tube(0.02, 0.02, 0.04, C.black, [0, 0.092, -0.945]);
      b.both((s) => { // tusks
        b.tube(0.013, 0.017, 0.08, C.white, [s * 0.036, 0.07, -0.82], { seg: 7, r: [0, -s * 0.35, 0] });
        b.tube(0.0015, 0.013, 0.09, C.white, [s * 0.056, 0.083, -0.9], { seg: 7, r: [0.32, -s * 0.12, 0] });
        b.box([0.008, 0.012, 0.2], C.steel, [s * 0.03, 0.035, -0.4]); // folded bipod
      });
      b.box([0.036, 0.055, 0.1], C.black, [0, 0.005, -0.11]);
      scope(b, 0.176, -0.07, { len: 0.32, r: 0.024, bell: 0.038, mount: 0.02 });
      b.bone('bolt', 'root', [0, 0.103, 0.03]);
      b.tube(0.014, 0.014, 0.08, C.chrome, [0, 0, 0.02]);
      b.axle(0.006, 0.06, C.chrome, [0.042, -0.014, 0.012], { r: [0, 0, -0.4] });
      b.ball(0.016, C.black, [0.072, -0.027, 0.012]);
      b.bone('shell', 'root', [0.0, 0.15, 0.0]);
      b.tube(0.003, 0.0105, 0.1, C.brass, [0, 0, 0], { seg: 8 });
    },
  },
  crossbow: {
    hold: 'rifle', fore: [0, 0.042, -0.22], sight: 0.142, muzzle: [0, 0.098, -0.45], action: 'string', reload: 'string',
    build(b) {
      grip(b, C.black, { slant: 0.28 });
      trigger(b, 0.032, -0.05);
      b.box([0.036, 0.042, 0.5], C.woodDark, [0, 0.068, -0.16], { bevel: 0.008 });
      b.box([0.014, 0.008, 0.36], C.black, [0, 0.091, -0.22]);
      b.profile([[0.08, 0.088], [0.08, 0.048], [0.2, 0.03], [0.24, -0.03], [0.27, -0.03], [0.275, 0.09]], 0.034, C.woodDark);
      b.box([0.05, 0.03, 0.04], C.green, [0, 0.07, -0.4]);
      b.both((s) => { // limbs bend back
        b.box([0.12, 0.022, 0.014], C.green, [s * 0.075, 0.075, -0.39], { r: [0, -s * 0.3, 0], taperY: [1, 0.8] });
        b.box([0.13, 0.017, 0.01], C.orange, [s * 0.185, 0.075, -0.335], { r: [0, -s * 0.62, 0] });
        b.ball(0.012, C.black, [s * 0.237, 0.075, -0.297]);
      });
      b.ring(0.032, 0.005, C.steel, [0, 0.07, -0.445], { r: [Math.PI / 2, 0, 0] });
      irons(b, 0.142, 0.03, -0.38, 0.03, C.dotGreen);
      b.box([0.02, 0.032, 0.02], C.black, [0, 0.108, 0.03]);
      for (let i = 0; i < 3; i++) { // spare bolts under the stock
        b.tube(0.003, 0.003, 0.17, C.woodLight, [0.026, 0.045 - i * 0.012, -0.3]);
        b.box([0.002, 0.012, 0.03], C.red, [0.026, 0.045 - i * 0.012, -0.225]);
      }
      // One bone per string half: aimed and stretched from the limb tip to the nut.
      for (const [name, s] of [['stringR', 1], ['stringL', -1]]) {
        b.bone(name, 'root', [s * 0.237, 0.088, -0.297]);
        b.tube(0.0022, 0.0022, 1, C.white, [0, 0, 0.5], { seg: 4 });
      }
      b.bone('bolt', 'root', [0, 0.1, -0.2]);
      b.tube(0.0045, 0.0045, 0.34, C.woodLight, [0, 0, 0], { seg: 6 });
      b.tube(0.0005, 0.011, 0.045, C.chrome, [0, 0, -0.19], { seg: 4 });
      b.box([0.022, 0.002, 0.05], C.red, [0, 0, 0.135]);
      b.box([0.002, 0.018, 0.05], C.yellow, [0, 0.008, 0.135]);
    },
  },
};
