// What an animal sees of itself. Camera space: the eye is at the origin and looks along -Z.
// Common bones: `snout` (moves on a bite), `jaw`, `limbR`, `limbL` (paws or wings).
import { Rig, memo } from '../rig.js';
import { FUR } from '../animals.js';

function paw(b, s, { fur, dark, claw, size, pos }) {
  b.bone(s > 0 ? 'limbR' : 'limbL', 'root', [s * pos[0], pos[1], pos[2]]);
  b.box([size, size * 0.62, size * 1.15], fur, [0, 0, 0], { bevel: size * 0.2, taperZ: [1.08, 0.8] });
  b.tube(size * 0.46, size * 0.6, size * 3.4, fur, [s * size * 0.25, -size * 0.55, size * 1.9], { seg: 9, r: [0.3, s * 0.16, 0], belly: dark });
  for (let i = -1; i <= 1; i++) {
    b.ball([size * 0.2, size * 0.22, size * 0.24], fur, [i * size * 0.33, -size * 0.04, -size * 0.6]);
    if (claw) b.tube(0.001, size * 0.075, size * claw, 0xf0e6cf, [i * size * 0.34, -size * 0.06, -size * (0.75 + claw / 2)], { seg: 5, r: [-0.35, 0, 0] });
  }
}

function teeth(b, y, z, w, n, h, dir) {
  for (let i = 0; i < n; i++) b.tube(0.001, h * 0.4, h, 0xfaf4e4, [(i / (n - 1) - 0.5) * w, y, z], { r: [dir * Math.PI / 2, 0, 0], seg: 4 });
}

/** Keeps the head attached to the viewer when it lunges into the picture. */
const neck = (b, color, r) => b.tube(r * 0.8, r, 0.42, color, [0, -0.235, -0.01], { r: [1.0, 0, 0], seg: 8 });

const BUILDERS = {
  duck(b) {
    const f = FUR.duck;
    b.bone('snout', 'root', [0, -0.12, -0.12]);
    neck(b, f.main, 0.07);
    b.box([0.12, 0.03, 0.26], f.beak, [0, -0.02, -0.23], { taperZ: [0.82, 0.55], bevel: 0.012 });
    b.box([0.135, 0.022, 0.05], f.beak, [0, -0.022, -0.35], { bevel: 0.01 });
    b.both((s) => b.box([0.008, 0.004, 0.028], 0x7c3a08, [s * 0.022, -0.002, -0.22], { r: [0.05, s * 0.2, 0] }));
    b.bone('jaw', 'snout', [0, -0.04, -0.1]);
    b.box([0.105, 0.018, 0.24], f.beakDark, [0, -0.005, -0.13], { taperZ: [0.85, 0.7] });
    b.both((s) => {
      b.bone(s > 0 ? 'limbR' : 'limbL', 'root', [s * 0.42, -0.3, -0.42]);
      b.box([0.3, 0.03, 0.2], f.wing, [s * 0.02, 0, 0], { r: [0, 0, s * 0.35] });
      for (let i = 0; i < 4; i++) b.box([0.22 - i * 0.025, 0.014, 0.055], i % 2 ? f.wingDark : f.wing, [s * (-0.1 + i * 0.015), 0.0, -0.1 + i * 0.055], { r: [0, s * (0.25 - i * 0.1), s * 0.35], bevel: 0.006 });
    });
  },
  rabbit(b) {
    const f = FUR.rabbit;
    b.bone('snout', 'root', [0, -0.155, -0.16]);
    neck(b, f.main, 0.08);
    b.ball([0.075, 0.05, 0.1], f.main, [0, -0.03, -0.1]);
    b.ball([0.02, 0.015, 0.014], f.nose, [0, -0.005, -0.2]);
    b.both((s) => { for (let i = 0; i < 3; i++) b.box([0.13, 0.0022, 0.0022], 0xf6f2ea, [s * 0.1, -0.018 + i * 0.012, -0.17], { r: [0, s * 0.25, s * (i - 1) * 0.16], bevel: 0 }); });
    b.both((s) => b.box([0.017, 0.032, 0.008], 0xffffff, [s * 0.0095, -0.052, -0.19], { bevel: 0.003 }));
    b.bone('jaw', 'snout', [0, -0.06, -0.08]);
    b.ball([0.05, 0.018, 0.06], f.belly, [0, -0.02, -0.04]);
    b.both((s) => paw(b, s, { fur: f.main, dark: f.belly, size: 0.062, pos: [0.15, -0.215, -0.5] }));
  },
  wolf(b) {
    const f = FUR.wolf;
    b.bone('snout', 'root', [0, -0.16, -0.16]);
    neck(b, f.dark, 0.09);
    b.box([0.1, 0.07, 0.28], f.main, [0, -0.01, -0.18], { taperZ: [0.62, 0.7], bevel: 0.02 });
    b.box([0.05, 0.012, 0.22], f.dark, [0, 0.022, -0.16], { r: [-0.04, 0, 0] });
    b.ball([0.026, 0.021, 0.024], 0x1b1b1f, [0, 0.008, -0.325]);
    teeth(b, -0.045, -0.29, 0.045, 3, 0.022, -1);
    b.both((s) => b.tube(0.001, 0.008, 0.036, 0xfaf4e4, [s * 0.034, -0.05, -0.26], { r: [-Math.PI / 2, 0, 0], seg: 5 }));
    b.bone('jaw', 'snout', [0, -0.05, -0.06]);
    b.box([0.07, 0.022, 0.24], f.belly, [0, -0.012, -0.12], { taperZ: [0.65, 0.8] });
    b.box([0.036, 0.01, 0.19], 0xe8707a, [0, 0.003, -0.13]);
    teeth(b, 0.012, -0.225, 0.034, 3, 0.02, 1);
    b.both((s) => paw(b, s, { fur: f.main, dark: f.dark, claw: 0.26, size: 0.085, pos: [0.22, -0.235, -0.52] }));
  },
  boar(b) {
    const f = FUR.boar;
    b.bone('snout', 'root', [0, -0.2, -0.16]);
    neck(b, f.main, 0.12);
    b.box([0.16, 0.12, 0.26], f.main, [0, -0.02, -0.16], { taperZ: [0.72, 0.72], bevel: 0.03 });
    b.tube(0.056, 0.05, 0.05, f.nose, [0, 0.0, -0.31], { seg: 10 });
    b.both((s) => b.ball([0.012, 0.016, 0.006], 0x6b2f33, [s * 0.021, 0.005, -0.337]));
    for (let i = 0; i < 5; i++) b.tube(0.001, 0.012, 0.06, f.dark, [(i % 2 - 0.5) * 0.03, 0.05, -0.04 - i * 0.03], { r: [1.1, 0, 0], seg: 4 });
    b.bone('jaw', 'snout', [0, -0.07, -0.1]);
    b.box([0.1, 0.03, 0.2], f.dark, [0, -0.015, -0.1], { taperZ: [0.7, 0.8] });
    b.both((s) => { // tusks curve outwards and up
      b.tube(0.016, 0.02, 0.07, 0xf6ecd2, [s * 0.07, 0.01, -0.17], { r: [0.7, -s * 0.75, 0], seg: 7 });
      b.tube(0.001, 0.0165, 0.1, 0xf6ecd2, [s * 0.098, 0.068, -0.195], { r: [1.25, -s * 0.2, 0], seg: 7 });
    });
    b.both((s) => paw(b, s, { fur: f.dark, dark: f.dark, size: 0.075, pos: [0.24, -0.27, -0.46] }));
  },
  bear(b) {
    const f = FUR.bear;
    b.bone('snout', 'root', [0, -0.18, -0.18]);
    b.box([0.12, 0.085, 0.2], f.muzzle, [0, -0.02, -0.13], { taperZ: [0.75, 0.75], bevel: 0.025 });
    b.ball([0.034, 0.025, 0.026], 0x1b1514, [0, 0.012, -0.235]);
    teeth(b, -0.062, -0.21, 0.06, 4, 0.026, -1);
    b.bone('jaw', 'snout', [0, -0.065, -0.04]);
    b.box([0.09, 0.026, 0.17], f.muzzle, [0, -0.015, -0.085], { taperZ: [0.75, 0.9] });
    b.box([0.05, 0.012, 0.13], 0xe8707a, [0, 0.002, -0.09]);
    b.both((s) => paw(b, s, { fur: f.main, dark: f.dark, claw: 0.48, size: 0.135, pos: [0.29, -0.23, -0.58] }));
  },
};

export const animalViewModel = memo((species) => {
  const b = new Rig();
  BUILDERS[species](b);
  return b.build();
});
