// The hunter's first-person arms and boot. One skinned mesh: two gloved hands in several grips plus forearms.
import { M } from '../materials.js';
import { blob, limb } from '../organic.js';
import { Rig, memo } from '../rig.js';
import { buildRemote } from '../weapons/explosives.js';
import { fist } from './hands.js';

const GLOVE = 0x9a5a32, GLOVE_DARK = 0x54301c, CUFF = 0xe6dfcc, SLEEVE = 0x4c5f36, SLEEVE_DARK = 0x35442a;

/** Leather glove with a padded back of the hand. */
const glove = (b, prims) => b.organic(prims, { cell: 0.0058 }, (p, n, prim, out) => { out.c.setHex(prim.pad ? GLOVE_DARK : GLOVE); out.m = M.leather; });

function closed(b, name, s) {
  glove(b, [...fist(name, s, { size: 1.02, thick: 0.0122 }), Object.assign(limb(name, [s * 0.044, 0.022, 0.018], [s * 0.044, -0.03, 0.018], 0.0085, 0.0085, { k: 0.004 }), { pad: true })]);
  b.on(name);
  for (let i = 0; i < 4; i++) b.ball([0.006, 0.0075, 0.007], GLOVE_DARK, [s * 0.0405, 0.034 - i * 0.0235, -0.014], { m: M.leather });
}

/** Open hand under a horizontal forend that runs along Z through the bone's origin. */
function cradle(b) {
  const prims = [blob('cradleL', [-0.003, -0.043, 0.004], [0.034, 0.018, 0.05], { k: 0.02 })];
  for (let i = 0; i < 4; i++) { const z = -0.036 + i * 0.0243; prims.push(limb('cradleL', [0.02, -0.044, z], [0.0395, -0.02, z - 0.001], 0.0128, 0.0122, { k: 0.006 }), limb('cradleL', [0.0395, -0.02, z - 0.001], [0.034, 0.012, z - 0.002], 0.0122, 0.0105, { k: 0.005 })); }
  prims.push(limb('cradleL', [-0.018, -0.044, 0.024], [-0.04, -0.018, 0.012], 0.0155, 0.0135, { k: 0.012 }), limb('cradleL', [-0.04, -0.018, 0.012], [-0.037, 0.013, -0.004], 0.0135, 0.0112, { k: 0.005 }));
  glove(b, prims);
}

function forearm(b, name) { // from the wrist at the origin towards +Z
  b.organic([limb(name, [0, 0, -0.012], [0, 0, 0.05], 0.03, 0.036), blob(name, [0, 0, 0.056], [0.042, 0.042, 0.014], { k: 0.01 })], { cell: 0.009 }, (p, n, prim, out) => { out.c.setHex(prim.c ? GLOVE_DARK : GLOVE); out.m = M.leather; });
  b.on(name).box([0.03, 0.007, 0.022], GLOVE_DARK, [0, 0.034, 0.022], { m: M.leather }); b.box([0.011, 0.005, 0.014], 0xd8a03a, [0.0, 0.0385, 0.022], { m: M.gold });
  b.loft([[0, 0, 0.058, 0.043, 0.043], [0, 0, 0.062, 0.05, 0.05], [0, 0, 0.09, 0.052, 0.052], [0, 0, 0.098, 0.048, 0.048]], CUFF, [0, 0, 0], { seg: 20, m: M.cloth });
  const folds = Array.from({ length: 15 }, (_, i) => { const z = 0.094 + i * 0.03, r = 0.046 + i * 0.0021 + Math.sin(i * 1.9) * 0.0034; return [Math.sin(i * 1.3) * 0.003, Math.cos(i * 1.7) * 0.003, z, r, r]; });
  b.loft(folds, SLEEVE, [0, 0, 0], { seg: 20, m: M.cloth });
  b.loft([[0, 0, 0.3, 0.05, 0.02], [0, 0.0, 0.33, 0.046, 0.022], [0, 0, 0.41, 0.046, 0.022], [0, 0, 0.42, 0.04, 0.02]], SLEEVE_DARK, [0, 0.045, 0], { seg: 14, m: M.leather }); // elbow patch
  b.axle(0.0045, 0.004, 0xd8a03a, [0.05, 0, 0.12], { m: M.gold });
}

export const armsModel = memo(() => {
  const b = new Rig();
  b.bone('handR', 'root', [0, 0, 0]); closed(b, 'handR', 1);
  b.bone('armR', 'root', [0, 0, 0]); forearm(b, 'armR');
  b.bone('fistL', 'root', [0, 0, 0]); closed(b, 'fistL', -1);
  b.bone('remote', 'fistL', [0, 0, 0]); buildRemote(b);
  b.bone('cradleL', 'root', [0, 0, 0]); cradle(b);
  b.bone('armL', 'root', [0, 0, 0]); forearm(b, 'armL');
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
