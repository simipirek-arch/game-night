import { C, grip, trigger, irons, duckHead } from './parts.js';

export const heavy = {
  // Six rotating barrels, a barbecue-yellow motor and an ammo crate.
  minigun: {
    hold: 'heavy', fore: [-0.075, 0.215, -0.2], foreHand: 'top', sight: 0.3, muzzle: [0, 0.075, -0.8], action: 'spin', reload: 'mag', magOut: [0.1, -0.35, 0.05],
    build(b) {
      grip(b, C.black, { slant: 0, h: 0.12 });
      trigger(b, 0.03, -0.05);
      b.box([0.1, 0.03, 0.14], C.dark, [0, 0.07, -0.02]);
      b.tube(0.085, 0.085, 0.17, C.yellow, [0, 0.085, -0.17], { seg: 12 });
      b.tube(0.09, 0.09, 0.03, C.black, [0, 0.085, -0.11], { seg: 12 });
      b.tube(0.09, 0.09, 0.03, C.black, [0, 0.085, -0.25], { seg: 12 });
      for (let i = 0; i < 6; i++) b.box([0.02, 0.006, 0.08], C.black, [Math.sin(i * 1.047) * 0.084, 0.085 + Math.cos(i * 1.047) * 0.084, -0.18], { r: [0, 0, -i * 1.047] });
      b.tube(0.055, 0.075, 0.08, C.steel, [0, 0.085, -0.05], { seg: 10 });
      // carrying handle on top
      b.both((s) => b.box([0.018, 0.09, 0.018], C.black, [s * 0.06, 0.18, -0.2], { r: [0, 0, s * 0.12] }));
      b.axle(0.016, 0.15, C.red, [0, 0.222, -0.2], { seg: 8 });
      b.bone('barrels', 'root', [0, 0.085, -0.27]);
      for (let i = 0; i < 6; i++) {
        const x = Math.cos(i * 1.047) * 0.042, y = Math.sin(i * 1.047) * 0.042;
        b.tube(0.0135, 0.0135, 0.5, C.steel, [x, y, -0.25], { seg: 7 });
        b.tube(0.0095, 0.0095, 0.004, 0x050505, [x, y, -0.501], { seg: 7 });
      }
      for (const z of [-0.04, -0.24, -0.44]) b.tube(0.066, 0.066, 0.025, z === -0.44 ? C.orange : C.light, [0, 0, z], { seg: 12 });
      b.tube(0.018, 0.018, 0.44, C.black, [0, 0, -0.23], { seg: 6 });
      b.bone('mag', 'root', [0.15, 0.0, -0.13]);
      b.box([0.12, 0.15, 0.2], C.olive, [0, 0, 0]);
      b.box([0.124, 0.02, 0.204], C.oliveDark, [0, 0.055, 0]);
      b.box([0.05, 0.004, 0.06], C.yellow, [0, 0.077, 0]);
      for (let i = 0; i < 5; i++) b.tube(0.007, 0.009, 0.06, C.brass, [-0.045 - i * 0.008, 0.09 + Math.sin(i * 0.7) * 0.02, -0.04], { r: [0, 0, 0], seg: 6 });
    },
  },
  // Belt-fed gun of a gentleman: top hat, moustache and monocle.
  lmg: {
    hold: 'rifle', fore: [0, 0.04, -0.33], sight: 0.166, muzzle: [0, 0.09, -0.8], action: 'slide', reload: 'mag', magOut: [-0.08, -0.25, 0.02],
    build(b) {
      grip(b, C.woodDark, { slant: 0.25 });
      trigger(b, 0.03, -0.05);
      b.box([0.056, 0.07, 0.33], C.dark, [0, 0.08, -0.08], { bevel: 0.008 });
      b.box([0.06, 0.022, 0.2], C.steel, [0, 0.125, -0.07], { bevel: 0.006 });
      b.profile([[0.085, 0.108], [0.085, 0.05], [0.31, -0.03], [0.33, -0.03], [0.335, 0.095]], 0.044, C.wood, [0, 0, 0], { bevel: 0.009 });
      b.tube(0.035, 0.035, 0.24, C.steel, [0, 0.09, -0.365], { seg: 10 });
      for (let i = 0; i < 4; i++) b.both((s) => b.box([0.006, 0.02, 0.03], C.black, [s * 0.033, 0.095, -0.29 - i * 0.05]));
      b.tube(0.014, 0.014, 0.28, C.dark, [0, 0.09, -0.62]);
      b.tube(0.024, 0.017, 0.07, C.black, [0, 0.09, -0.77], { seg: 8 });
      // the gentleman
      b.both((s) => {
        b.tube(0.004, 0.012, 0.06, 0x2a1b12, [s * 0.045, 0.093, -0.498], { r: [0, -s * 1.25, 0], seg: 6 });
        b.ball(0.009, C.white, [s * 0.017, 0.121, -0.492]);
        b.ball(0.005, 0x111111, [s * 0.017, 0.122, -0.499], { detail: 0 });
        b.both((k) => b.box([0.008, 0.17, 0.01], C.black, [s * (0.035 + 0.005 * k), 0.0, -0.45 + 0.006 * k], { r: [0.75, 0, s * 0.3] })); // bipod
      });
      b.ring(0.014, 0.002, C.gold, [0.017, 0.121, -0.5], { seg: 10, tubeSeg: 4 });
      b.post(0.024, 0.02, 0.03, C.black, [0, 0.139, -0.46], { seg: 9 });
      b.post(0.034, 0.034, 0.005, C.black, [0, 0.128, -0.46], { seg: 10 });
      b.post(0.0235, 0.0225, 0.007, C.red, [0, 0.133, -0.46], { seg: 9 });
      irons(b, 0.166, 0.015, -0.22, 0.012, C.dotRed);
      b.box([0.022, 0.018, 0.022], C.black, [0, 0.139, 0.015]);
      b.bone('slide', 'root', [0, 0, 0]);
      b.box([0.034, 0.012, 0.016], C.light, [0.04, 0.09, -0.02]);
      b.bone('mag', 'root', [-0.03, 0.0, -0.11]);
      b.box([0.1, 0.11, 0.11], C.olive, [-0.02, -0.02, 0]);
      b.box([0.104, 0.016, 0.114], C.oliveDark, [-0.02, 0.022, 0]);
      for (let i = 0; i < 6; i++) b.tube(0.004, 0.0065, 0.055, C.brass, [-0.045 + i * 0.011, 0.05 + i * 0.012, 0], { r: [0, 0, 0], seg: 6 });
    },
  },
  // Shoulder tube with a furious duck looking out.
  ducknade: {
    hold: 'rifle', fore: [0, 0.0, -0.23], foreHand: 'grip', sight: 0.215, muzzle: [0, 0.105, -0.5], action: 'duck', reload: 'duck',
    build(b) {
      grip(b, C.black, { slant: 0.2 });
      trigger(b, 0.032, -0.05);
      b.box([0.03, 0.09, 0.034], C.black, [0, 0.0, -0.23], { bevel: 0.01 });
      b.tube(0.062, 0.062, 0.64, C.oliveDark, [0, 0.11, -0.05], { seg: 12, open: true });
      b.tube(0.055, 0.055, 0.02, 0x0c0e0a, [0, 0.11, -0.17], { seg: 12 });
      b.tube(0.072, 0.066, 0.05, C.orange, [0, 0.11, -0.355], { seg: 12, open: true });
      b.ring(0.066, 0.009, C.orange, [0, 0.11, -0.38], { seg: 14 });
      b.tube(0.066, 0.066, 0.03, C.yellow, [0, 0.11, -0.12], { seg: 12 });
      b.tube(0.066, 0.066, 0.03, C.yellow, [0, 0.11, 0.1], { seg: 12 });
      b.tube(0.06, 0.09, 0.09, C.black, [0, 0.11, 0.3], { seg: 12 });
      b.box([0.05, 0.03, 0.12], C.woodDark, [0, 0.036, 0.15]);
      // flip-up sight
      b.box([0.008, 0.05, 0.02], C.black, [0, 0.185, -0.1]);
      b.ring(0.022, 0.004, C.black, [0, 0.215, -0.1]);
      b.ball(0.0028, C.dotRed, [0, 0.215, -0.1], { detail: 0 });
      b.bone('duck', 'root', [0, 0.11, -0.37]);
      duckHead(b, [0, 0.004, -0.02], 0.05, { open: 0.6 });
      b.ball([0.046, 0.046, 0.07], C.yellow, [0, -0.004, 0.06]);
    },
  },
  // Two rails, glowing coils and a capacitor pack.
  railgun: {
    hold: 'rifle', fore: [0, 0.035, -0.27], sight: 0.175, muzzle: [0, 0.095, -0.76], action: 'coils', reload: 'mag', magOut: [0, -0.2, 0.04],
    build(b) {
      grip(b, C.dark, { slant: 0.25 });
      trigger(b, 0.032, -0.05, C.light);
      b.profile([[-0.2, 0.125], [-0.22, 0.05], [-0.03, 0.045], [0.1, 0.035], [0.13, -0.02], [0.27, -0.03], [0.3, 0.09], [0.22, 0.135], [0.0, 0.135]], 0.062, C.white, [0, 0, 0], { bevel: 0.012 });
      b.box([0.066, 0.02, 0.3], C.dark, [0, 0.085, 0.05]);
      b.box([0.05, 0.05, 0.16], C.dark, [0, 0.055, -0.27], { bevel: 0.012 });
      b.both((s) => b.box([0.018, 0.034, 0.54], C.dark, [s * 0.026, 0.095, -0.47], { bevel: 0.005 }));
      b.both((s) => b.box([0.02, 0.012, 0.52], C.steel, [s * 0.026, 0.116, -0.47]));
      b.both((s) => b.box([0.018, 0.05, 0.05], C.orange, [s * 0.026, 0.095, -0.735], { taperZ: [0.8, 0.6] }));
      b.box([0.01, 0.012, 0.5], C.coil, [0, 0.095, -0.46]);
      for (let i = 0; i < 3; i++) b.ball(0.012, C.coil, [0.033, 0.112, 0.06 + i * 0.045]);
      b.both((s) => b.tube(0.005, 0.005, 0.2, C.orange, [s * 0.036, 0.055, -0.17], { seg: 5 }));
      // open holographic sight
      b.box([0.03, 0.014, 0.07], C.dark, [0, 0.14, -0.06]);
      b.ring(0.026, 0.0045, C.dark, [0, 0.175, -0.06], { seg: 6, r: [0, 0, Math.PI / 6] });
      b.ring(0.02, 0.0012, C.coil, [0, 0.175, -0.06], { seg: 12, tubeSeg: 3 });
      b.ball(0.0022, C.dotRed, [0, 0.175, -0.06], { detail: 0 });
      b.bone('coils', 'root', [0, 0.095, -0.45]);
      for (let i = 0; i < 5; i++) b.ring(0.045, 0.0085, i % 2 ? C.dark : C.coil, [0, 0, -0.16 + i * 0.085], { seg: 8 });
      b.bone('mag', 'root', [0, 0.02, 0.2]);
      b.tube(0.026, 0.026, 0.11, C.coil, [0, -0.04, 0], { r: [Math.PI / 2, 0, 0], seg: 8 });
      b.post(0.03, 0.03, 0.02, C.orange, [0, 0.015, 0], { seg: 8 });
      b.post(0.03, 0.03, 0.02, C.orange, [0, -0.095, 0], { seg: 8 });
    },
  },
};
