import { C, grip, trigger, irons, duckHead } from './parts.js';

export const pistols = {
  // Yellow slide with an orange bill for a muzzle.
  pistol: {
    hold: 'pistol', fore: [0, -0.012, -0.012], sight: 0.118, muzzle: [0, 0.079, -0.2], action: 'slide', reload: 'mag', magOut: [0, -0.2, 0.05],
    build(b) {
      grip(b, C.dark);
      trigger(b);
      b.box([0.028, 0.022, 0.165], C.dark, [0, 0.055, -0.075]);
      b.bone('slide', 'root', [0, 0, 0]);
      b.box([0.032, 0.034, 0.2], C.yellow, [0, 0.082, -0.07], { bevel: 0.006 });
      b.box([0.036, 0.013, 0.05], C.orange, [0, 0.088, -0.183], { taperZ: [1.1, 0.7] });
      b.box([0.034, 0.011, 0.04], 0xe06d1a, [0, 0.07, -0.178], { taperZ: [1.05, 0.7] });
      for (let i = 0; i < 4; i++) b.box([0.034, 0.024, 0.005], 0xc99a1c, [0, 0.082, 0.004 + i * 0.01]);
      b.both((s) => { b.ball(0.0085, C.white, [s * 0.016, 0.089, -0.135]); b.ball(0.0045, 0x111111, [s * 0.0225, 0.09, -0.138], { detail: 0 }); });
      irons(b, 0.118, 0.018, -0.15, 0);
      b.bone('mag', 'root', [0, 0, 0]);
      b.box([0.024, 0.02, 0.04], C.black, [0, -0.062, 0.014], { r: [-0.22, 0, 0] });
    },
  },
  // Oversized slab-sided hand cannon in desert colours.
  deagle: {
    hold: 'pistol', fore: [0, -0.014, -0.012], sight: 0.139, muzzle: [0, 0.095, -0.27], action: 'slide', reload: 'mag', magOut: [0, -0.2, 0.05],
    build(b) {
      grip(b, C.black, { w: 0.04, d: 0.056, h: 0.125 });
      trigger(b, 0.034, -0.052, C.sand);
      b.box([0.036, 0.03, 0.2], C.sand, [0, 0.062, -0.085]);
      b.box([0.03, 0.05, 0.12], C.sand, [0, 0.093, -0.2], { taperY: [0.55, 1], bevel: 0.008 });
      b.tube(0.013, 0.013, 0.02, C.black, [0, 0.092, -0.262]);
      b.bone('slide', 'root', [0, 0, 0]);
      b.box([0.042, 0.05, 0.17], 0xddc794, [0, 0.096, -0.055], { taperY: [0.7, 1], bevel: 0.007 });
      for (let i = 0; i < 5; i++) b.box([0.044, 0.026, 0.005], 0xa58c5c, [0, 0.09, -0.015 + i * 0.01]);
      b.box([0.044, 0.018, 0.045], C.black, [0, 0.105, -0.085]);
      irons(b, 0.139, 0.022, -0.235, 0, C.dotRed);
      b.bone('mag', 'root', [0, 0, 0]);
      b.box([0.03, 0.022, 0.048], C.gold, [0, -0.068, 0.015], { r: [-0.22, 0, 0] });
    },
  },
  // Six-shooter with a sheriff star on the wooden grip.
  revolver: {
    hold: 'pistol', fore: [0, -0.014, -0.012], sight: 0.138, muzzle: [0, 0.096, -0.29], action: 'drum', reload: 'drum',
    build(b) {
      b.profile([[-0.03, 0.05], [0.02, 0.055], [0.045, 0.02], [0.05, -0.04], [0.062, -0.075], [0.01, -0.085], [-0.012, -0.03]], 0.036, C.wood);
      b.post(0.013, 0.013, 0.04, C.gold, [0, -0.03, 0.02], { seg: 5, r: [0, 0, Math.PI / 2] });
      trigger(b, 0.032, -0.05, C.steel);
      b.profile([[-0.12, 0.045], [0.02, 0.05], [0.035, 0.085], [0.015, 0.115], [0.0, 0.127], [-0.12, 0.127], [-0.12, 0.116], [-0.015, 0.116], [-0.015, 0.058], [-0.12, 0.058]], 0.026, C.steel);
      b.box([0.012, 0.035, 0.016], C.light, [0, 0.12, 0.034], { r: [-0.6, 0, 0] });
      b.tube(0.0145, 0.0145, 0.18, C.steel, [0, 0.097, -0.2]);
      b.tube(0.017, 0.017, 0.015, C.light, [0, 0.097, -0.285]);
      b.tube(0.008, 0.008, 0.15, C.light, [0, 0.072, -0.19]);
      b.box([0.01, 0.014, 0.17], C.steel, [0, 0.118, -0.2]);
      irons(b, 0.138, 0.0, -0.275, 0, C.dotRed, 0.014);
      b.bone('drum', 'root', [0, 0.087, -0.067]);
      b.tube(0.034, 0.034, 0.088, C.light, [0, 0, 0], { seg: 12 });
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        b.tube(0.0085, 0.0085, 0.094, C.brass, [Math.cos(a) * 0.022, Math.sin(a) * 0.022, 0], { seg: 7 });
        b.tube(0.0075, 0.0075, 0.06, C.dark, [Math.cos(a + 0.52) * 0.034, Math.sin(a + 0.52) * 0.034, -0.017], { seg: 6 });
      }
    },
  },
  // Small machine pistol: extended magazine, front grip, red stripes and a yellow duck charm.
  autopistol: {
    hold: 'pistol', fore: [0, -0.012, -0.125], foreHand: 'grip', sight: 0.12, muzzle: [0, 0.08, -0.245], action: 'slide', reload: 'mag', magOut: [0, -0.26, 0.07],
    build(b) {
      grip(b, C.black);
      trigger(b);
      b.box([0.032, 0.024, 0.18], C.dark, [0, 0.055, -0.08]);
      b.box([0.022, 0.085, 0.026], C.redDark, [0, 0.0, -0.125], { bevel: 0.008 });
      b.bone('slide', 'root', [0, 0, 0]);
      b.box([0.034, 0.036, 0.19], C.steel, [0, 0.083, -0.065], { bevel: 0.005 });
      b.both((s) => b.box([0.003, 0.01, 0.15], C.red, [s * 0.0175, 0.085, -0.075]));
      for (let i = 0; i < 3; i++) b.box([0.036, 0.007, 0.012], C.black, [0, 0.1, -0.09 - i * 0.022]);
      b.tube(0.015, 0.015, 0.075, C.black, [0, 0.081, -0.195]);
      b.tube(0.018, 0.018, 0.014, C.red, [0, 0.081, -0.228]);
      irons(b, 0.12, 0.018, -0.145, 0);
      b.bone('mag', 'root', [0, 0, 0]);
      b.box([0.024, 0.15, 0.036], C.steel, [0, -0.115, 0.027], { r: [-0.22, 0, 0] });
      b.box([0.03, 0.016, 0.044], C.red, [0, -0.19, 0.044], { r: [-0.22, 0, 0] });
      b.on('root');
      b.post(0.0015, 0.0015, 0.045, C.brass, [0.018, 0.012, 0.03]);
      duckHead(b, [0.018, -0.018, 0.03], 0.011);
    },
  },
};
