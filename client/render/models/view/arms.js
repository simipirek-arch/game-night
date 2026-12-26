// The hunter's first-person arms and boot. One skinned mesh: two gloved hands in several grips plus forearms.
import { G, M } from '../materials.js';
import { blob, limb } from '../organic.js';
import { memo } from '../rig.js';
import { buildRemote } from '../weapons/explosives.js';
import { GunRig } from '../weapons/gunRig.js';
import { C } from '../weapons/parts.js';
import { fist, tips } from './hands.js';

const GLOVE = 0xb98a4a, PALM = 0x8a5f38, SKIN = 0xf0b48e, NAIL = 0xffdcc8, PAD = 0x33241b, CUFF = 0xddd3bb, SLEEVE = 0x6f8447, PATCH = 0x3b2a1e, THREAD = 0xd9b98a;
const PADDING = [14, 0.5, 0], WOOL = [16, 0.95, 0];

/** Fingerless leather glove: worn on the knuckles, a darker palm, padded back of the hand; the bare fingers tell the hand from the gun. */
const glove = (b, prims, s, palm) => b.organic(prims, { cell: 0.0082 }, (p, n, prim, out) => { if (prim.bare) { out.c.setHex(SKIN); out.m = M.skin; out.wear = 0; return; } const inside = prim.finger ? 0 : palm(n, s); out.c.setHex(prim.pad ? PAD : inside > 0.35 ? PALM : GLOVE); out.m = prim.pad ? PADDING : G.hide; out.wear = prim.pad ? 0.4 : 0.35; });
const stitches = (b, points) => b.fine(() => { for (let i = 0; i < points.length - 1; i++) { const p = points[i], q = points[i + 1]; for (let k = 0; k < 4; k++) { const at = (t) => p.map((v, j) => v + (q[j] - v) * t); b.path([at(k / 4), at(k / 4 + 0.15)], 0.0007, THREAD, [0, 0, 0], { sharp: true, m: G.cloth }); } } });

function closed(b, name, s, slant) {
  glove(b, [...fist(name, s, { size: 1.02, thick: 0.0122, slant, wrap: true }), Object.assign(limb(name, [s * 0.0435, 0.024, 0.02], [s * 0.0435, -0.028, 0.02], 0.0085, 0.0085, { k: 0.003 }), { pad: true })], s, (n) => -n[0] * s);
  b.on(name); b.ball([0.0024, 0.0058, 0.0074], NAIL, [-s * 0.0376, 0.0462, -0.0185], { m: M.skin });
  for (let i = 0; i < 4; i++) b.ball([0.0062, 0.0085, 0.0085], PAD, [s * 0.0402, 0.0345 - i * 0.0235, -0.0125], { m: PADDING }); // knuckle guards
  b.fine(() => { for (let i = 0; i < 4; i++) b.box([0.003, 0.0135, 0.012], PAD, [s * 0.0345, 0.034 - i * 0.0235, -0.028], { r: [0, s * 0.42, 0], bevel: 0.0012, m: PADDING }); });
  stitches(b, [[s * 0.0502, 0.027, 0.0152], [s * 0.0504, 0.0, 0.0152], [s * 0.0502, -0.031, 0.0152]]); stitches(b, [[s * 0.0502, 0.027, 0.0248], [s * 0.0504, 0.0, 0.0248], [s * 0.0502, -0.031, 0.0248]]);
}

/** Open hand under a horizontal forend that runs along Z through the bone's origin. */
function cradle(b) {
  const prims = [blob('cradleL', [-0.003, -0.043, 0.004], [0.034, 0.018, 0.05], { k: 0.02 }), Object.assign(blob('cradleL', [-0.012, -0.0595, 0.016], [0.018, 0.005, 0.026], { k: 0.003 }), { pad: true })];
  for (let i = 0; i < 4; i++) { const z = -0.036 + i * 0.0243; prims.push(limb('cradleL', [0.02, -0.044, z], [0.0395, -0.02, z - 0.001], 0.0128, 0.0122, { k: 0.006 }), ...tips(limb('cradleL', [0.0395, -0.02, z - 0.001], [0.034, 0.012, z - 0.002], 0.0122, 0.0105, { k: 0.004 }))); }
  prims.push(limb('cradleL', [-0.018, -0.044, 0.024], [-0.04, -0.018, 0.012], 0.0155, 0.0135, { k: 0.012 }), ...tips(limb('cradleL', [-0.04, -0.018, 0.012], [-0.037, 0.013, -0.004], 0.0135, 0.0112, { k: 0.005 })));
  b.on('cradleL'); b.ball([0.0024, 0.0072, 0.0062], NAIL, [-0.0475, 0.013, -0.004], { m: M.skin });
  glove(b, prims, 1, (n) => n[1]);
  b.on('cradleL'); b.fine(() => { for (let i = 0; i < 4; i++) b.ball([0.0045, 0.0085, 0.0085], PAD, [0.05, -0.021, -0.037 + i * 0.0243], { m: PADDING }); });
}

function forearm(b, name) { // from the wrist at the origin towards +Z
  b.organic([limb(name, [0, 0, -0.012], [0, 0, 0.05], 0.029, 0.034), blob(name, [0, 0, 0.056], [0.04, 0.04, 0.012], { k: 0.008 })], { cell: 0.012 }, (p, n, prim, out) => { out.c.setHex(prim.c ? PAD : GLOVE); out.m = G.hide; out.wear = 0.3; });
  b.on(name);
  b.path([0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = i * 0.7854; return [Math.cos(a) * 0.0345, Math.sin(a) * 0.0345, 0.022]; }), [0.019, 0.004], PAD, [0, 0, 0], { closed: true, steps: 3, across: [0, 0, 1], m: PADDING }); // strap with a buckle
  b.ring(0.0092, [0.0028, 0.0024], C.brass, [0.004, 0.0372, 0.022], { r: [Math.PI / 2, 0, 0], seg: 4 }); b.fine(() => { b.box([0.016, 0.0034, 0.015], PAD, [0.019, 0.0335, 0.022], { r: [0, 0, -0.5], bevel: 0.0012, m: PADDING }); b.ball([0.0026, 0.0014, 0.0026], C.brass, [0.0225, 0.0325, 0.022]); });
  b.lathe([[0.056, 0.03], [0.057, 0.0405], [0.061, 0.0455], [0.07, 0.0468], [0.083, 0.0465], [0.093, 0.0475], [0.099, 0.0445], [0.1, 0.038]], CUFF, [0, 0, 0], { m: WOOL }); b.fine(() => { for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283; b.box([0.0054, 0.0044, 0.032], CUFF, [Math.cos(a) * 0.0462, Math.sin(a) * 0.0462, 0.078], { r: [0, 0, a], bevel: 0.0017, m: WOOL }); } }); // knitted cuff
  const folds = Array.from({ length: 17 }, (_, i) => { const z = 0.093 + i * 0.026, r = 0.0425 + i * 0.0019 + Math.sin(i * 2.1) * 0.0042 * (1 - i / 24); return [Math.sin(i * 1.3) * 0.0034, Math.cos(i * 1.7) * 0.0034, z, r, r * (0.97 + 0.05 * Math.sin(i))]; });
  b.loft(folds, SLEEVE, [0, 0, 0], { seg: 16, m: G.plaid, steps: 1 });
  b.path([[-0.0, 0.0445, 0.1], [0, 0.0505, 0.2], [0, 0.0595, 0.32], [0, 0.069, 0.44]], [0.006, 0.0022], 0x4a582e, [0, 0, 0], { steps: 4, m: G.cloth }); // seam
  b.loft([[0, 0, 0.27, 0.03, 0.012], [0, 0.0, 0.285, 0.042, 0.021], [0, 0, 0.37, 0.044, 0.024], [0, 0, 0.385, 0.032, 0.013]], PATCH, [0, 0.042, 0], { seg: 18, m: G.hide }); // elbow patch
}

export const armsModel = memo(() => {
  const b = new GunRig();
  b.bone('handR', 'root', [0, 0, 0]); closed(b, 'handR', 1, 0.22);
  b.bone('armR', 'root', [0, 0, 0]); forearm(b, 'armR');
  b.bone('fistL', 'root', [0, 0, 0]); closed(b, 'fistL', -1, 0);
  b.bone('remote', 'fistL', [0, 0, 0]); buildRemote(b);
  b.bone('cradleL', 'root', [0, 0, 0]); cradle(b);
  b.bone('armL', 'root', [0, 0, 0]); forearm(b, 'armL');
  const model = b.build({ apart: true }), index = model.geometry.index, ids = Object.fromEntries(b.bones.map((q, i) => [q.name, i]));
  // Triangles in the order cradleL, right hand and forearms, fistL with the remote: whichever left hand is in use, one range of them is drawn.
  const parts = [[], [], []];
  for (let i = 0; i < index.count; i += 3) { const q = model.skin[index.getX(i) * 4]; parts[q === ids.cradleL ? 0 : q === ids.fistL || q === ids.remote ? 2 : 1].push(index.getX(i), index.getX(i + 1), index.getX(i + 2)); }
  const all = parts.flat();
  index.array.set(all); index.needsUpdate = true;
  model.ranges = { cradleL: [0, parts[0].length + parts[1].length], fistL: [parts[0].length, all.length - parts[0].length] };
  return model;
});

/** Boot with the sole towards -Z, the leg runs back and down. Origin = heel. */
export const bootModel = memo(() => {
  const b = new GunRig(), L = 0x6d4226, S = 0x1d1815;
  b.loft([[0, -0.036, -0.062, 0.05, 0.014, Math.PI / 2], [0, 0.0, -0.062, 0.058, 0.02, Math.PI / 2], [0, 0.06, -0.062, 0.052, 0.018, Math.PI / 2], [0, 0.15, -0.062, 0.061, 0.02, Math.PI / 2], [0, 0.215, -0.06, 0.05, 0.018, Math.PI / 2], [0, 0.236, -0.056, 0.028, 0.012, Math.PI / 2]], S, [0, 0, 0], { power: 3, seg: 22, m: G.rubber });
  for (let i = 0; i < 9; i++) b.both((s) => b.box([0.036, 0.015, 0.012], S, [s * 0.026, -0.015 + i * 0.0275, -0.082], { r: [0, 0, s * 0.45], bevel: 0.003, m: G.rubber }));
  b.loft([[0, -0.034, -0.012, 0.047, 0.045, Math.PI / 2], [0, 0.02, 0.006, 0.055, 0.06, Math.PI / 2], [0, 0.09, -0.002, 0.05, 0.05, Math.PI / 2], [0, 0.16, -0.022, 0.056, 0.036, Math.PI / 2], [0, 0.21, -0.03, 0.045, 0.026, Math.PI / 2], [0, 0.23, -0.036, 0.024, 0.014, Math.PI / 2]], L, [0, 0, 0], { power: 2.5, seg: 24, m: G.hide });
  b.lathe([[0.03, 0.05], [0.09, 0.056], [0.19, 0.064], [0.2, 0.06]], L, [0, 0.02, 0], { m: G.hide }); b.lathe([[0.185, 0.06], [0.19, 0.074], [0.215, 0.077], [0.232, 0.072], [0.234, 0.06]], CUFF, [0, 0.02, 0], { m: WOOL });
  b.lathe([[0.22, 0.064], [0.3, 0.078], [0.42, 0.09], [0.55, 0.098], [0.8, 0.112]], 0x4a4238, [0, 0.0, 0], { m: G.cloth });
  for (let i = 0; i < 6; i++) { const z = 0.03 + i * 0.026, y = 0.068 + i * 0.0035 - (i > 3 ? 0.002 * i : 0); b.path([[-0.026, y - 0.006, z], [0, y + 0.012, z + (i % 2 ? 0.006 : -0.006)], [0.026, y - 0.006, z]], 0.0032, 0xe0cf9a, [0, 0, 0], { steps: 4, m: G.cloth }); b.both((s) => b.ball(0.0046, C.brass, [s * 0.027, y - 0.006, z])); }
  return b.build();
});
