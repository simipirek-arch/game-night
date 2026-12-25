// The hunter's first-person arms and boot. One rigid-skinned mesh: two hands in several grips plus forearms.
import { Rig, memo } from '../rig.js';
import { buildRemote } from '../weapons/explosives.js';

const GLOVE = 0xb5442f, GLOVE_DARK = 0x8c3122, CUFF = 0xf1ede2, SLEEVE = 0x4c6b3c, SLEEVE_DARK = 0x3a5530;

/** Fist around a vertical grip at the bone's origin. s = +1 right hand, -1 left hand. */
function fist(b, s) {
  b.box([0.03, 0.098, 0.082], GLOVE, [s * 0.03, -0.004, 0.012], { bevel: 0.011 });
  b.box([0.052, 0.09, 0.034], GLOVE, [s * 0.012, -0.004, 0.044], { bevel: 0.012 });
  for (let i = 0; i < 4; i++) {
    const y = 0.03 - i * 0.0245;
    b.box([0.052, 0.0225, 0.026], GLOVE, [s * 0.008, y, -0.041], { bevel: 0.008, r: [0, s * 0.2, 0] });
    b.box([0.02, 0.021, 0.04], GLOVE_DARK, [-s * 0.028, y, -0.02], { bevel: 0.007 });
  }
  b.box([0.022, 0.024, 0.066], GLOVE, [-s * 0.026, 0.044, 0.004], { bevel: 0.009, r: [0.12, s * 0.12, 0] });
}

/** Open hand under a horizontal forend that runs along Z through the bone's origin. */
function cradle(b) {
  b.box([0.066, 0.026, 0.098], GLOVE, [-0.004, -0.04, 0.002], { bevel: 0.011 });
  for (let i = 0; i < 4; i++) {
    const z = -0.036 + i * 0.0245;
    b.box([0.024, 0.05, 0.0225], GLOVE, [0.036, -0.016, z], { bevel: 0.008, r: [0, 0, 0.12] });
    b.box([0.024, 0.02, 0.021], GLOVE_DARK, [0.029, 0.013, z], { bevel: 0.007 });
  }
  b.box([0.024, 0.062, 0.027], GLOVE, [-0.039, -0.01, 0.018], { bevel: 0.009, r: [-0.25, 0, -0.12] });
}

function forearm(b) { // from the wrist at the origin towards +Z
  b.tube(0.034, 0.036, 0.05, GLOVE_DARK, [0, 0, 0.0], { seg: 9 });
  b.tube(0.047, 0.05, 0.036, CUFF, [0, 0, 0.034], { seg: 10 });
  b.tube(0.045, 0.062, 0.2, SLEEVE, [0, 0, 0.14], { seg: 10 });
  b.tube(0.064, 0.064, 0.022, SLEEVE_DARK, [0, 0, 0.24], { seg: 10 });
  b.tube(0.062, 0.075, 0.26, SLEEVE, [0, 0, 0.37], { seg: 10 });
}

export const armsModel = memo(() => {
  const b = new Rig();
  b.bone('handR', 'root', [0, 0, 0]); fist(b, 1);
  b.bone('armR', 'root', [0, 0, 0]); forearm(b);
  b.bone('fistL', 'root', [0, 0, 0]); fist(b, -1);
  b.bone('remote', 'fistL', [0, 0, 0]); buildRemote(b);
  b.bone('cradleL', 'root', [0, 0, 0]); cradle(b);
  b.bone('armL', 'root', [0, 0, 0]); forearm(b);
  return b.build();
});

/** Boot with the sole towards -Z, the leg runs back and down. Origin = heel. */
export const bootModel = memo(() => {
  const b = new Rig();
  b.box([0.12, 0.27, 0.035], 0x2a2420, [0, 0.1, -0.06], { bevel: 0.012 });
  for (let i = 0; i < 5; i++) b.box([0.105, 0.022, 0.02], 0x17130f, [0, 0.005 + i * 0.05, -0.08]);
  b.box([0.112, 0.26, 0.1], 0x7a4a28, [0, 0.1, 0.0], { bevel: 0.03, taperY: [0.9, 0.7] });
  b.tube(0.062, 0.068, 0.16, 0x7a4a28, [0, 0.02, 0.11], { seg: 9 });
  b.tube(0.078, 0.078, 0.05, 0xf1ede2, [0, 0.02, 0.2], { seg: 10 });
  b.tube(0.075, 0.11, 0.6, 0x4a4238, [0, 0.0, 0.5], { seg: 9 });
  b.both((s) => b.box([0.05, 0.008, 0.008], 0xe9d9a8, [s * 0.022, 0.13, 0.055], { r: [0, 0, s * 0.5] }));
  return b.build();
});
