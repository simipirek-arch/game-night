// Animal shapes: smooth bodies blended from simple volumes, with eyes, beaks, teeth, claws and clothes on top.
// Everything is described standing on straight legs and looking to -Z; animalActor.js bends it with inverse kinematics.
import * as THREE from 'three';
import { M } from './materials.js';
import { blob, limb } from './organic.js';
import { Rig, glow, memo } from './rig.js';

export const FUR = {
  duck: { main: 0x8d8478, belly: 0xc9c1b2, breast: 0x6b3a22, head: 0x0f5a3a, headBlue: 0x14506b, collar: 0xf3efe4, wing: 0x7a6a58, wingDark: 0x4b4038, blue: 0x2a52c8, beak: 0xf2a21d, beakDark: 0xc9740f, leg: 0xf07c18, tail: 0xe9e4d8 },
  rabbit: { main: 0xa4876a, belly: 0xf0e6d6, dark: 0x6f5742, nose: 0xe58896 },
  wolf: { main: 0x747c86, belly: 0xd8d4cb, dark: 0x33383f, rust: 0x8c7a67, nose: 0x141417 },
  boar: { main: 0x5b402f, belly: 0x3f2c22, dark: 0x231813, light: 0x8a6a4e, nose: 0xc78078 },
  bear: { main: 0x6e4122, belly: 0x8b5c34, dark: 0x38200f, muzzle: 0xb98c5c },
};
const TONGUE = 0xd8606c, MOUTH = 0x4a141a, TOOTH = 0xf6efdc;

/**
 * Joints in model space. hip/shoulder = top of the right limb, legs = [upper, lower] lengths, paw = height of the ankle.
 * up = pose on two legs: y of the pelvis, pitches of pelvis and chest, z of pelvis and feet, width of the feet.
 */
export const BUILD = {
  duck: { pelvis: [0, 0.3, 0.05], chest: [0, 0.34, -0.05], neck: [0, 0.45, -0.14], head: [0, 0.63, -0.17], jaw: [0, 0.622, -0.27], tail: [0, 0.38, 0.24], tail2: [0, 0.43, 0.34], carry: [0, 0.55, 0.1],
    hip: [0.075, 0.2, 0.04], shoulder: [0.165, 0.44, -0.06], legs: [0.1, 0.09], arms: [0.21, 0.2], paw: 0.02, hand: 0.06, up: { y: 0.33, z: 0.05, pitch: 0.42, chest: 0.1, feet: 0.0, wide: 1.15 } },
  rabbit: { pelvis: [0, 0.31, 0.15], chest: [0, 0.35, -0.03], neck: [0, 0.41, -0.15], head: [0, 0.5, -0.21], jaw: [0, 0.455, -0.29], tail: [0, 0.36, 0.33], tail2: [0, 0.4, 0.38], carry: [0, 0.5, 0.05],
    hip: [0.095, 0.27, 0.16], shoulder: [0.09, 0.31, -0.11], legs: [0.13, 0.12], arms: [0.15, 0.14], paw: 0.03, hand: 0.03, up: { y: 0.3, z: 0.1, pitch: 0.8, chest: 0.2, feet: 0.04, wide: 1.1 } },
  wolf: { pelvis: [0, 0.66, 0.32], chest: [0, 0.68, -0.05], neck: [0, 0.76, -0.36], head: [0, 0.95, -0.48], jaw: [0, 0.915, -0.6], tail: [0, 0.72, 0.52], tail2: [0, 0.54, 0.7], carry: [0, 0.95, 0.1],
    hip: [0.12, 0.6, 0.36], shoulder: [0.14, 0.62, -0.26], legs: [0.29, 0.26], arms: [0.3, 0.27], paw: 0.055, hand: 0.05, up: { y: 0.58, z: 0.2, pitch: 0.72, chest: 0.28, feet: 0.1, wide: 1.25 } },
  boar: { pelvis: [0, 0.68, 0.34], chest: [0, 0.72, -0.08], neck: [0, 0.76, -0.42], head: [0, 0.76, -0.6], jaw: [0, 0.6, -0.74], tail: [0, 0.8, 0.72], tail2: [0, 0.7, 0.8], carry: [0, 1.15, 0.1],
    hip: [0.18, 0.52, 0.4], shoulder: [0.2, 0.56, -0.26], legs: [0.25, 0.21], arms: [0.3, 0.27], paw: 0.06, hand: 0.05, up: { y: 0.66, z: 0.2, pitch: 0.7, chest: 0.24, feet: 0.12, wide: 1.2 } },
  bear: { pelvis: [0, 1.0, 0.52], chest: [0, 1.06, -0.12], neck: [0, 1.18, -0.6], head: [0, 1.36, -0.84], jaw: [0, 1.25, -1.04], tail: [0, 1.12, 0.96], tail2: [0, 1.1, 1.02], carry: [0, 1.65, 0.15],
    hip: [0.27, 0.84, 0.55], shoulder: [0.33, 0.9, -0.42], legs: [0.41, 0.34], arms: [0.48, 0.42], paw: 0.09, hand: 0.09, up: { y: 0.98, z: 0.28, pitch: 0.86, chest: 0.24, feet: 0.12, wide: 1.2 } },
};
/** Height of the body above the ground. */
export const BODY_Y = Object.fromEntries(Object.entries(BUILD).map(([id, s]) => [id, s.pelvis[1]]));

const _mix = new THREE.Color();
const paintMix = (out, a, b, t) => out.setHex(a).lerp(_mix.setHex(b), t < 0 ? 0 : t > 1 ? 1 : t);
const step = (v, a, b) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const near = (p, c, r) => 1 - step(Math.hypot(Math.abs(p[0]) - c[0], p[1] - c[1], p[2] - c[2]), r * 0.55, r);
const wobble = (p, f) => Math.sin(p[0] * f + 1.3) * Math.sin(p[1] * f * 1.1) * Math.sin(p[2] * f * 0.9 + 0.7);

/** Eyes with an iris and heavy lids, brows, and crossed-out eyes for the dead. */
function face(b, { x, y, z, r, iris, lid, brow, yaw = 0.35, tilt = 0.42, m = M.fur, patch = 0, scar = 0 }) {
  const head = b.bones[b.id('head')].abs, at = (dx = 0, dy = 0, dz = 0) => [x + dx - head[0], y + dy - head[1], z + dz - head[2]];
  const e = at();
  b.bone('eyes', 'head', [0, 0, 0]);
  b.both((s) => {
    if (s === patch) return;
    const out = (d, up = 0, side = 0) => [s * (e[0] + Math.sin(yaw) * d + side * Math.cos(yaw)), e[1] + up, e[2] - Math.cos(yaw) * d + side * Math.sin(yaw)];
    b.ball([r, r, r], 0xf8f4e8, out(0), { m: M.wet });
    b.ball([r * 0.66, r * 0.66, r * 0.3], iris, out(r * 0.77, -r * 0.05, -r * 0.1), { r: [0, -s * yaw, 0], m: M.wet });
    b.ball([r * 0.34, r * 0.4, r * 0.2], 0x080608, out(r * 0.95, -r * 0.05, -r * 0.12), { r: [0, -s * yaw, 0], m: M.wet });
    b.ball(r * 0.13, glow(0xffffff), out(r * 1.06, r * 0.22, r * 0.12));
  });
  b.both((s) => {
    if (s === patch) return;
    b.bone(s > 0 ? 'lidR' : 'lidL', 'head', [s * e[0], e[1], e[2]]);
    const dome = new THREE.SphereGeometry(r * 1.16, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
    b.add(dome, lid, [0, 0, 0], { r: [-0.08, -s * yaw, s * tilt], m });
    b.on('head');
    if (brow !== undefined) b.ball([r * 1.5, r * 0.36, r * 0.46], brow, [s * (e[0] + Math.sin(yaw) * r * 0.45), e[1] + r * 1.02, e[2] - Math.cos(yaw) * r * 0.6], { r: [0, -s * yaw, s * tilt * 0.9], m });
  });
  if (patch) {
    const p = [patch * (e[0] + Math.sin(yaw) * r * 0.6), e[1], e[2] - Math.cos(yaw) * r * 0.75];
    b.on('head').ball([r * 1.35, r * 1.25, r * 0.42], 0x16161a, p, { r: [0, -patch * yaw, 0], m: M.leather });
    b.ring(r * 1.3, r * 0.1, 0x3a3a40, p, { r: [0, -patch * yaw, 0], m: M.leather });
  }
  if (scar) for (const [dy, a] of [[-0.6, 0.35], [0.1, 0.25], [0.9, 0.35]]) b.box([r * 0.2, r * 1.3, r * 0.3], 0xd39a90, [scar * (e[0] + r * 0.25), e[1] + dy * r * 1.6, e[2] - r * (0.9 - Math.abs(dy - 0.1) * 0.35)], { r: [0.1, 0, -scar * a], m: M.skin });
  b.bone('deadEyes', 'head', [0, 0, 0]);
  b.both((s) => {
    const p = [s * (e[0] + Math.sin(yaw) * r * 0.55), e[1], e[2] - Math.cos(yaw) * r * 0.75];
    b.ball([r * 1.1, r * 1.1, r * 0.6], 0xf8f4e8, p, { r: [0, -s * yaw, 0], m: M.ivory });
    for (const a of [0.785, -0.785]) b.box([r * 1.9, r * 0.36, r * 0.4], 0x140f0c, [p[0] + s * Math.sin(yaw) * r * 0.5, p[1], p[2] - Math.cos(yaw) * r * 0.5], { r: [0, -s * yaw, a] });
  });
  b.on('head');
}

/** Neckerchief in the team colour: a band, a triangle in front and a knot with tails at the back. */
function bandana(b, color, { bone = 'neck', pos, r, h, tilt, drop = 1 }) {
  if (!color) return;
  b.on(bone);
  const o = b.bones[b.current].abs, p = pos.map((v, i) => v - o[i]), m = M.cloth, q = new THREE.Euler(tilt, 0, 0);
  const at = (x, y, z) => { const v = new THREE.Vector3(x, y, z).applyEuler(q); return [p[0] + v.x, p[1] + v.y, p[2] + v.z]; };
  for (let i = 0; i < 3; i++) b.add(new THREE.TorusGeometry(r * (1 - i * 0.03), h * 0.3, 8, 28), color, at(0, h * (0.32 - i * 0.32), 0), { r: [Math.PI / 2 + tilt, 0, 0], m, noise: 0.1 });
  const w = r * 0.95;
  b.loft([[0, 0, 0, w, h * 0.22], [0, -r * 0.3 * drop, -r * 0.24, w * 0.72, h * 0.24], [0, -r * 0.7 * drop, -r * 0.34, w * 0.36, h * 0.2], [0, -r * 1.05 * drop, -r * 0.28, w * 0.04, h * 0.1]].map(([x, y, z, a, c]) => [x, y, z, a, c, 0]), color, at(0, -h * 0.15, -r * 0.98), { r: [tilt * 0.4, 0, 0], m, seg: 14 });
  b.ball([h * 0.5, h * 0.42, h * 0.42], color, at(0, 0, r * 1.08), { m });
  b.both((s) => b.loft([[0, 0, 0, h * 0.18, h * 0.08], [s * h * 0.7, -h * 0.5, h * 0.7, h * 0.42, h * 0.08], [s * h * 1.1, -h * 1.5, h * 1.0, h * 0.5, h * 0.07], [s * h * 1.2, -h * 2.2, h * 0.9, h * 0.1, h * 0.03]], color, at(0, 0, r * 1.1), { m, seg: 8 }));
}

/** Band around the brow with two tails, for ducks and rabbits that mean it. */
function headband(b, color, { y, z, rx, rz, h }) {
  if (!color) return;
  b.on('head');
  const o = b.bones[b.current].abs;
  const ring = new THREE.CylinderGeometry(1, 1.04, h, 26, 1, true).scale(rx, 1, rz);
  b.add(ring, color, [0, y - o[1], z - o[2]], { r: [0.12, 0, 0], m: M.cloth, noise: 0 });
  b.both((s) => b.loft([[0, 0, 0, h * 0.3, h * 0.12], [s * h * 0.7, h * 0.1, h * 1.4, h * 0.45, h * 0.08], [s * h * 1.0, -h * 0.5, h * 2.8, h * 0.5, h * 0.07], [s * h * 1.1, -h * 1.1, h * 3.7, h * 0.12, h * 0.04]], color, [0, y - o[1] - h * 0.2, z - o[2] + rz], { m: M.cloth, seg: 8 }));
}

const cone = (b, r, l, color, pos, rx, m = M.ivory) => b.tube(0.0006, r, l, color, pos, { r: [rx, 0, 0], seg: 8, m });

/** Soft limbs with paws; claws and toes are hard parts. Returns the volumes of all four (or two) legs. */
function legVolumes(s, spec, { r, thigh, foot, only }) {
  const list = [];
  for (const [end, top, [l1, l2]] of [['F', spec.shoulder, spec.arms], ['B', spec.hip, spec.legs]]) {
    if (only && only !== end) continue;
    const ground = top[1] - l1 - l2, k = r[end] ?? r, t = thigh[end] ?? thigh;
    for (const side of [1, -1]) {
      const n = end + (side > 0 ? 'R' : 'L'), x = side * top[0], z = top[2];
      list.push(blob(`leg${n}`, [x, top[1] - l1 * 0.28, z + (end === 'B' ? 0.012 : 0)], t, { k: s * 0.09 }));
      list.push(limb(`leg${n}`, [x, top[1] - l1 * 0.3, z], [x, top[1] - l1, z], k * 1.25, k, { k: s * 0.05 }));
      list.push(limb(`knee${n}`, [x, top[1] - l1, z], [x, ground, z], k, k * 0.82, { k: s * 0.03 }));
      if (foot) list.push(blob(`paw${n}`, [x, Math.max(foot[1], ground - spec.paw + foot[1]), z - foot[2] * 0.35], foot, { k: s * 0.03 }));
    }
  }
  return list;
}

function skeleton(b, s) {
  b.joint('pelvis', 'root', s.pelvis); b.joint('chest', 'pelvis', s.chest); b.joint('neck', 'chest', s.neck); b.joint('head', 'neck', s.head); b.joint('jaw', 'head', s.jaw);
  b.joint('tail', 'pelvis', s.tail); b.joint('tail2', 'tail', s.tail2); b.joint('carry', 'chest', s.carry);
  for (const [end, parent, top, [l1, l2]] of [['F', 'chest', s.shoulder, s.arms], ['B', 'pelvis', s.hip, s.legs]]) b.both((k) => {
    const n = end + (k > 0 ? 'R' : 'L');
    b.joint(`leg${n}`, parent, [k * top[0], top[1], top[2]]); b.bone(`knee${n}`, `leg${n}`, [0, -l1, 0]); b.bone(`paw${n}`, `knee${n}`, [0, -l2, 0]);
  });
}

const toes = (b, { r, claw, spread, z, y, color, m = M.fur, ends = ['F', 'B'] }) => { for (const e of ends) b.both((s) => {
  b.on(`paw${e}${s > 0 ? 'R' : 'L'}`);
  for (let i = -1; i <= 1; i++) {
    b.ball([r, r * 0.9, r * 1.2], color, [i * spread, y, z + Math.abs(i) * r * 0.4], { m });
    if (claw) b.loft([[0, 0, 0, r * 0.42, r * 0.42], [0, r * 0.12, -claw * 0.5, r * 0.34, r * 0.34], [0, -r * 0.35, -claw, 0.0008, 0.0008]], 0x2b2522, [i * spread, y - r * 0.1, z - r * 0.8 + Math.abs(i) * r * 0.4], { seg: 7, m: M.glossy });
  }
}); };

const BUILDERS = {
  duck(b, s, team) {
    const f = FUR.duck;
    b.organic([
      blob('pelvis', [0, 0.325, 0.07], [0.165, 0.15, 0.24], { k: 0.1 }), blob('chest', [0, 0.355, -0.09], [0.155, 0.16, 0.165], { k: 0.12 }),
      limb('tail', [0, 0.37, 0.22], [0, 0.43, 0.33], 0.085, 0.05, { k: 0.06 }), limb('tail2', [0, 0.43, 0.32], [0, 0.49, 0.42], 0.045, 0.012, { k: 0.03 }),
      limb('neck', [0, 0.42, -0.14], [0, 0.57, -0.165], 0.095, 0.072, { k: 0.08 }), blob('head', [0, 0.655, -0.185], [0.103, 0.102, 0.122], { k: 0.05 }),
      blob('head', [0.05, 0.635, -0.215], [0.05, 0.045, 0.05], { k: 0.04 }), blob('head', [-0.05, 0.635, -0.215], [0.05, 0.045, 0.05], { k: 0.04 }),
      limb('head', [0, 0.72, -0.12], [0, 0.735, -0.06], 0.04, 0.008, { k: 0.04 }), // tuft
      ...[1, -1].map((k) => limb(`legB${k > 0 ? 'R' : 'L'}`, [k * 0.075, 0.22, 0.04], [k * 0.075, 0.13, 0.04], 0.05, 0.024, { k: 0.04 })),
    ], { cell: 0.0168, soft: 0.05, fur: true, key: 'animal0.0168' }, (p, n, prim, out) => {
      out.m = M.feather; out.fur = 0.011;
      const c = out.c, y = p[1];
      if (prim.bone === 'head' || prim.bone === 'neck' && y > 0.535) { paintMix(c, f.head, f.headBlue, step(y, 0.62, 0.72) * 0.8 + step(n[1], 0, 1) * 0.3); out.m = [9, 0.32, 0.35]; out.fur = 0.006; return; }
      if (y > 0.505 && p[2] < 0) { c.setHex(f.collar); return; }
      paintMix(c, f.main, f.belly, step(-n[1], 0.05, 0.7));
      if (p[2] < 0.02 && y > 0.22) paintMix(c, c.getHex(), f.breast, step(-p[2] + (y - 0.36) * 0.5, 0.02, 0.1));
      if (prim.bone.startsWith('tail')) paintMix(c, f.tail, f.dark ?? 0x1d1a18, step(n[1], 0.2, 0.7));
      if (n[1] > 0.4 && p[2] > 0.02) c.multiplyScalar(0.8);
    });
    b.on('tail2'); b.both((k) => b.loft([[k * 0.01, 0.03, 0.0, 0.012, 0.007], [k * 0.02, 0.075, 0.03, 0.01, 0.006], [k * 0.03, 0.095, 0.005, 0.004, 0.003]], 0x15181a, [0, 0, 0.02], { seg: 8, m: M.feather })); // drake's curl
    b.on('head');
    const bill = (rows, color, bone, m = [0, 0.33, 0]) => { b.on(bone); const o = b.bones[b.current].abs; b.loft(rows.map(([y, z, w, h]) => [0, y - o[1], z - o[2], w, h]), color, [0, 0, 0], { seg: 18, m }); };
    bill([[0.66, -0.262, 0.048, 0.043], [0.654, -0.3, 0.046, 0.034], [0.642, -0.35, 0.048, 0.021], [0.636, -0.4, 0.056, 0.014], [0.6355, -0.44, 0.054, 0.0125], [0.634, -0.466, 0.03, 0.008]], f.beak, 'head');
    b.both((k) => b.ball([0.004, 0.0045, 0.011], 0x3d1d05, [k * 0.0215, 0.67 - 0.63, -0.325 + 0.17], { r: [0.35, k * 0.2, 0] }));
    b.ball([0.016, 0.006, 0.012], 0x54310d, [0, 0.0105, -0.283]);
    b.ball([0.037, 0.03, 0.05], MOUTH, [0, 0.0, -0.075], { m: M.wet });
    for (let i = 0; i < 9; i++) b.both((k) => cone(b, 0.0034, 0.0095, TOOTH, [k * (0.047 + Math.min(i, 6) * 0.0008), 0.63 - 0.0105 - 0.63, -0.335 - i * 0.0125 + 0.17], -Math.PI / 2)); // yes, teeth
    bill([[0.624, -0.262, 0.04, 0.012], [0.617, -0.33, 0.043, 0.0095], [0.613, -0.4, 0.049, 0.008], [0.613, -0.44, 0.036, 0.006]], f.beakDark, 'jaw');
    b.box([0.055, 0.007, 0.13], TONGUE, [0, 0.0065, -0.085], { m: M.wet, taperZ: [0.6, 1] });
    face(b, { x: 0.063, y: 0.688, z: -0.262, r: 0.0285, iris: 0xe0301c, lid: 0x0b3f2b, brow: 0x072a1d, yaw: 0.5, tilt: 0.55, m: M.feather, scar: -1 });
    headband(b, team, { y: 0.722, z: -0.182, rx: 0.098, rz: 0.118, h: 0.03 });
    if (team) bandana(b, team, { pos: [0, 0.5, -0.152], r: 0.106, h: 0.034, tilt: 0.1, drop: 1.0 });
    b.both((k) => { // wings: feathers hang along -Y of each half
      const n = k > 0 ? 'R' : 'L', [l1, l2] = s.arms;
      const feather = (x, y, z, w, l, color, tilt = 0, lay = 0) => b.loft([[0, 0, 0, w * 0.35, 0.004], [0, -l * 0.3, 0, w * 0.52, 0.0062], [0, -l * 0.72, 0, w * 0.46, 0.005], [0, -l, 0, w * 0.1, 0.0016]].map(([a, c, d, e, g]) => [a, c, d, e, g, Math.PI / 2]), color, [x, y, z], { r: [tilt, Math.PI / 2, lay], seg: 8, m: M.feather, noise: 0.14 });
      b.on(`legF${n}`);
      b.loft([[0, 0.03, 0, 0.022, 0.05, Math.PI / 2], [0, -0.03, 0, 0.032, 0.062, Math.PI / 2], [0, -l1 * 0.7, 0, 0.026, 0.05, Math.PI / 2], [0, -l1, 0, 0.022, 0.04, Math.PI / 2]], f.wing, [0, 0, 0], { seg: 12, m: M.feather });
      for (let i = 0; i < 5; i++) feather(k * 0.012, -0.0 - i * 0.034, 0.045 + i * 0.004, 0.062, 0.13, i % 2 ? f.wing : f.main, -0.55);
      for (let i = 0; i < 4; i++) feather(k * 0.02, 0.0 - i * 0.042, 0.012, 0.066, 0.09, i % 2 ? f.main : f.wing, -0.3);
      b.on(`kneeF${n}`);
      b.loft([[0, 0.015, 0, 0.022, 0.04, Math.PI / 2], [0, -l2 * 0.5, 0, 0.02, 0.036, Math.PI / 2], [0, -l2, 0, 0.018, 0.028, Math.PI / 2]], f.wing, [0, 0, 0], { seg: 10, m: M.feather });
      for (let i = 0; i < 5; i++) feather(k * 0.008, -0.0 - i * 0.033, 0.04, 0.056, 0.12, i > 0 && i < 4 ? f.blue : f.wingDark, -0.5);
      for (let i = 0; i < 4; i++) feather(k * 0.017, 0.012 - i * 0.04, 0.008, 0.058, 0.085, f.wing, -0.25);
      b.on(`paw${n === 'R' ? 'FR' : 'FL'}`);
      b.ball([0.024, 0.034, 0.032], f.wing, [0, -0.01, 0], { m: M.feather });
      for (let i = 0; i < 4; i++) feather(0, -0.018, 0.024 - i * 0.017, 0.036, 0.115 - Math.abs(i - 1.2) * 0.012, i % 2 ? f.wingDark : 0x382f29, 0.22 - i * 0.16); // finger feathers
      feather(-k * 0.018, -0.004, -0.024, 0.03, 0.07, f.wingDark, 0.75, k * 0.5);
      b.on(`kneeB${n}`).post(0.0125, 0.011, s.legs[1], f.leg, [0, -s.legs[1] / 2, 0], { m: M.skin });
      b.ball(0.017, f.leg, [0, 0, 0], { m: M.skin });
      b.on(`pawB${n}`);
      b.loft([[0, 0.002, 0.03, 0.012, 0.01], [0, 0.0, -0.005, 0.02, 0.013], [0, -0.008, -0.06, 0.047, 0.007], [0, -0.01, -0.1, 0.058, 0.005], [0, -0.011, -0.107, 0.05, 0.003]], f.leg, [0, -0.004, 0], { m: M.skin, seg: 12 });
      for (let i = -1; i <= 1; i++) { b.loft([[0, 0, 0, 0.007, 0.007], [i * 0.024, -0.008, -0.07, 0.0065, 0.0065], [i * 0.042, -0.013, -0.12, 0.006, 0.005]], f.leg, [0, 0, 0], { seg: 7, m: M.skin }); cone(b, 0.0045, 0.018, 0x2b2522, [i * 0.0445, -0.013, -0.128], 0); }
    });
  },

  rabbit(b, s, team) {
    const f = FUR.rabbit, prims = [
      blob('pelvis', [0, 0.33, 0.15], [0.145, 0.15, 0.17], { k: 0.09 }), blob('chest', [0, 0.35, -0.04], [0.115, 0.125, 0.15], { k: 0.09 }),
      limb('neck', [0, 0.39, -0.12], [0, 0.46, -0.18], 0.085, 0.075, { k: 0.06 }), blob('head', [0, 0.525, -0.235], [0.105, 0.1, 0.125], { k: 0.05 }),
      blob('head', [0, 0.49, -0.325], [0.052, 0.045, 0.05], { k: 0.05 }), blob('head', [0.034, 0.482, -0.328], [0.035, 0.03, 0.035], { k: 0.02 }), blob('head', [-0.034, 0.482, -0.328], [0.035, 0.03, 0.035], { k: 0.02 }),
      blob('head', [0.06, 0.49, -0.26], [0.05, 0.05, 0.06], { k: 0.04 }), blob('head', [-0.06, 0.49, -0.26], [0.05, 0.05, 0.06], { k: 0.04 }),
      blob('tail', [0, 0.38, 0.35], [0.065, 0.065, 0.06], { k: 0.03 }),
      ...legVolumes(0.45, s, { r: { F: 0.026, B: 0.032 }, thigh: { F: [0.042, 0.075, 0.055], B: [0.062, 0.105, 0.11] }, foot: null }),
      ...[1, -1].flatMap((k) => [blob(`pawF${k > 0 ? 'R' : 'L'}`, [k * 0.09, 0.022, -0.125], [0.03, 0.025, 0.042], { k: 0.02 }), limb(`pawB${k > 0 ? 'R' : 'L'}`, [k * 0.095, 0.022, 0.18], [k * 0.1, 0.024, 0.04], 0.024, 0.032, { k: 0.02 })]),
    ];
    b.bone('earR', 'head', [0.045, 0.1, 0.0]); b.bone('earL', 'head', [-0.045, 0.1, 0.0]);
    b.organic(prims, { cell: 0.0162, soft: 0.045, fur: true, key: 'animal0.0162' }, (p, n, prim, out) => {
      const c = out.c; out.fur = 0.016;
      paintMix(c, f.main, f.belly, Math.max(step(-n[1], 0.05, 0.6) * (prim.bone === 'pelvis' || prim.bone === 'chest' ? 1 : 0.5), near(p, [0.03, 0.47, -0.35], 0.06), near(p, [0.063, 0.555, -0.3], 0.05) * 0.8));
      paintMix(c, c.getHex(), f.dark, step(n[1], 0.5, 1) * 0.4 + Math.max(0, wobble(p, 45)) * 0.35);
      if (prim.bone === 'tail') { c.setHex(0xfffaf0); out.fur = 0.03; }
      if (prim.bone.startsWith('paw')) { paintMix(c, f.main, f.belly, 0.7); out.fur = 0.007; }
      if (near(p, [0.063, 0.55, -0.32], 0.045) > 0.3 || p[2] < -0.34) out.fur = 0.003;
    });
    b.both((k) => { // ears; the left one has seen things
      b.on(k > 0 ? 'earR' : 'earL');
      const torn = k < 0, rows = [[0, -0.02, 0, 0.022, 0.014], [0, 0.06, 0.004, 0.036, 0.017], [0, 0.15, 0.004, 0.04, 0.015], [0, 0.23, -0.004, 0.03, 0.011], [0, torn ? 0.255 : 0.3, -0.012, torn ? 0.017 : 0.006, 0.004]].map((r) => [...r, Math.PI / 2]);
      b.loft(rows, f.main, [0, 0, 0], { r: [0.12, -k * 0.35, -k * 0.13], seg: 12, m: M.fur });
      b.loft(rows.map(([x, y, z, w, d, t]) => [x, y, z - d * 0.75, w * 0.62, d * 0.4, t]).slice(1), 0xd9929a, [0, 0, 0], { r: [0.12, -k * 0.35, -k * 0.13], seg: 10, m: M.skin });
      if (torn) { b.box([0.03, 0.034, 0.03], 0xe9dcc2, [0.026, 0.13, 0.0], { r: [0.1, 0.35, 0.6], m: M.cloth }); }
      else b.ring(0.011, 0.0024, 0xe6b437, [0.036, 0.09, 0.0], { m: M.gold, r: [0, 0.6, 0] });
    });
    b.on('head').ball([0.016, 0.0125, 0.012], f.nose, [0, 0.508 - 0.5, -0.374 + 0.21], { m: M.wet });
    b.both((k) => { for (let i = 0; i < 3; i++) b.box([0.12, 0.0013, 0.0013], 0xf6f2ea, [k * 0.09, -0.012 + i * 0.008, -0.145], { r: [0, k * 0.3, k * (i - 1) * 0.16], bevel: 0 }); });
    b.both((k) => b.box([0.0145, 0.033, 0.007], TOOTH, [k * 0.0078, 0.45 - 0.5, -0.352 + 0.21], { bevel: 0.003, m: M.ivory, r: [0.1, 0, k * 0.05] }));
    b.on('jaw').loft([[0, 0, 0.02, 0.04, 0.018], [0, -0.006, -0.03, 0.032, 0.015], [0, -0.004, -0.06, 0.014, 0.009]], f.belly, [0, 0, 0], { m: M.fur });
    b.box([0.034, 0.006, 0.055], MOUTH, [0, 0.0105, -0.025], { m: M.wet });
    face(b, { x: 0.067, y: 0.555, z: -0.297, r: 0.031, iris: 0xb8421c, lid: f.main, brow: f.dark, yaw: 0.55, tilt: 0.5 });
    headband(b, team, { y: 0.592, z: -0.228, rx: 0.097, rz: 0.118, h: 0.026 });
    bandana(b, team, { pos: [0, 0.405, -0.135], r: 0.108, h: 0.034, tilt: -0.5 });
    toes(b, { r: 0.0135, claw: 0.012, spread: 0.018, z: -0.052, y: -0.012, color: f.belly, ends: ['F'] });
    b.both((k) => { b.on(`pawB${k > 0 ? 'R' : 'L'}`); for (let i = -1; i <= 1; i++) b.ball([0.0135, 0.012, 0.018], f.belly, [k * 0.006 + i * 0.019, -0.012, -0.145], { m: M.fur }); });
  },

  wolf(b, s, team) {
    const f = FUR.wolf;
    b.bone('earR', 'head', [0.075, 0.09, 0.02]); b.bone('earL', 'head', [-0.075, 0.09, 0.02]);
    b.organic([
      blob('pelvis', [0, 0.67, 0.3], [0.155, 0.175, 0.24], { k: 0.14 }), blob('chest', [0, 0.665, -0.16], [0.185, 0.225, 0.3], { k: 0.16 }), limb('chest', [0, 0.67, 0.12], [0, 0.66, -0.05], 0.15, 0.17, { k: 0.12 }),
      limb('neck', [0, 0.75, -0.34], [0, 0.9, -0.44], 0.17, 0.135, { k: 0.12 }), blob('chest', [0, 0.66, -0.4], [0.12, 0.15, 0.1], { k: 0.12 }),
      blob('head', [0, 0.975, -0.52], [0.128, 0.115, 0.14], { k: 0.07 }), limb('head', [0, 0.955, -0.6], [0, 0.935, -0.775], 0.068, 0.043, { k: 0.05 }),
      ...[1, -1].flatMap((k) => [blob('head', [k * 0.1, 0.94, -0.49], [0.062, 0.075, 0.075], { k: 0.05 }), limb('head', [k * 0.03, 1.035, -0.625], [k * 0.1, 1.05, -0.565], 0.026, 0.03, { k: 0.035 }),
        limb(k > 0 ? 'earR' : 'earL', [k * 0.075, 1.04, -0.46], [k * 0.095, k > 0 ? 1.19 : 1.15, -0.43], 0.046, 0.009, { k: 0.03 }), blob('neck', [k * 0.13, 0.84, -0.4], [0.06, 0.1, 0.07], { k: 0.05 })]),
      limb('tail', [0, 0.74, 0.5], [0, 0.57, 0.68], 0.045, 0.078, { k: 0.05 }), limb('tail2', [0, 0.57, 0.68], [0, 0.43, 0.84], 0.08, 0.014, { k: 0.05 }),
      ...legVolumes(1, s, { r: { F: 0.045, B: 0.046 }, thigh: { F: [0.07, 0.15, 0.1], B: [0.078, 0.17, 0.125] }, foot: [0.056, 0.042, 0.078] }),
    ], { cell: 0.0305, soft: 0.05, fur: true, key: 'animal0.0305' }, (p, n, prim, out) => {
      const c = out.c, bone = prim.bone; out.fur = 0.036;
      paintMix(c, f.main, f.belly, step(-n[1] + (0.66 - p[1]) * 0.8, 0.1, 0.75));
      if (p[2] < -0.3 && p[2] > -0.5 && p[1] < 0.85 && n[2] < -0.1) paintMix(c, c.getHex(), f.belly, 0.75);
      paintMix(c, c.getHex(), f.dark, step(n[1] + wobble(p, 21) * 0.35, 0.35, 0.8) * (bone === 'head' ? 0.35 : 0.85));
      paintMix(c, c.getHex(), f.rust, Math.max(0, wobble(p, 15)) * 0.45);
      if (bone === 'head') { paintMix(c, c.getHex(), f.belly, Math.max(near(p, [0.12, 0.92, -0.56], 0.08), step(-p[1] + 0.935, 0, 0.03) * 0.9)); out.fur = p[2] < -0.57 ? 0.004 : 0.022; if (Math.abs(p[0]) < 0.022 && p[1] > 0.95 && p[2] < -0.57) paintMix(c, c.getHex(), f.dark, 0.7); }
      if (bone === 'neck') out.fur = 0.03;
      if (bone.startsWith('knee')) { paintMix(c, f.main, f.belly, 0.45); out.fur = 0.012; }
      if (bone.startsWith('paw')) { paintMix(c, f.belly, f.main, 0.3); out.fur = 0.006; }
      if (bone.startsWith('ear')) { paintMix(c, f.dark, 0xb99a92, n[2] < -0.45 ? 0.8 : 0); out.fur = 0.008; }
      if (bone === 'tail2') { paintMix(c, f.main, f.dark, step(p[2], 0.7, 0.8)); out.fur = 0.05; }
      if (near(p, [0.066, 1.005, -0.625], 0.05) > 0.2) out.fur = 0.003;
    });
    b.on('head').ball([0.029, 0.023, 0.024], f.nose, [0, -0.002, -0.33], { m: M.wet });
    b.both((k) => { b.ball([0.006, 0.004, 0.006], 0, [k * 0.012, -0.004, -0.352]); cone(b, 0.0085, 0.042, TOOTH, [k * 0.031, -0.066, -0.27], -Math.PI / 2 - 0.15); for (let i = 0; i < 4; i++) cone(b, 0.0055, 0.017, TOOTH, [k * (0.036 + i * 0.004), -0.058, -0.235 + i * 0.026], -Math.PI / 2); });
    b.box([0.058, 0.014, 0.15], MOUTH, [0, -0.052, -0.2], { m: M.wet, taperZ: [0.8, 1] });
    b.on('jaw').loft([[0, -0.008, 0.02, 0.05, 0.026], [0, -0.014, -0.06, 0.04, 0.019], [0, -0.01, -0.13, 0.03, 0.015], [0, -0.006, -0.165, 0.014, 0.008]], f.belly, [0, 0, 0], { m: M.fur });
    b.box([0.036, 0.009, 0.13], TONGUE, [0, 0.009, -0.08], { m: M.wet, taperZ: [0.7, 1] });
    b.both((k) => { cone(b, 0.0065, 0.032, TOOTH, [k * 0.022, 0.018, -0.145], Math.PI / 2); for (let i = 0; i < 3; i++) cone(b, 0.0048, 0.014, TOOTH, [k * (0.03 + i * 0.003), 0.012, -0.11 + i * 0.026], Math.PI / 2); });
    face(b, { x: 0.064, y: 1.0, z: -0.622, r: 0.035, iris: 0xffb81e, lid: f.dark, brow: f.dark, yaw: 0.5, tilt: 0.6, scar: 1 });
    bandana(b, team, { pos: [0, 0.79, -0.375], r: 0.212, h: 0.065, tilt: -0.75 });
    toes(b, { r: 0.021, claw: 0.026, spread: 0.032, z: -0.09, y: -0.03, color: f.belly });
  },

  boar(b, s, team) {
    const f = FUR.boar;
    b.bone('earR', 'head', [0.16, 0.16, 0.04]); b.bone('earL', 'head', [-0.16, 0.16, 0.04]);
    b.organic([
      blob('pelvis', [0, 0.7, 0.36], [0.27, 0.28, 0.34], { k: 0.2 }), blob('chest', [0, 0.74, -0.14], [0.31, 0.34, 0.4], { k: 0.2 }), blob('chest', [0, 0.95, -0.2], [0.17, 0.17, 0.32], { k: 0.2 }),
      limb('neck', [0, 0.8, -0.38], [0, 0.77, -0.56], 0.27, 0.22, { k: 0.12 }), blob('head', [0, 0.76, -0.64], [0.2, 0.19, 0.2], { k: 0.1 }),
      limb('head', [0, 0.72, -0.76], [0, 0.65, -0.98], 0.128, 0.08, { k: 0.08 }),
      ...[1, -1].flatMap((k) => [blob('head', [k * 0.13, 0.68, -0.68], [0.085, 0.095, 0.11], { k: 0.06 }), limb('head', [k * 0.05, 0.875, -0.765], [k * 0.15, 0.9, -0.7], 0.034, 0.04, { k: 0.05 }), limb(k > 0 ? 'earR' : 'earL', [k * 0.15, 0.9, -0.57], [k * 0.25, 1.03, -0.56], 0.06, 0.012, { k: 0.03 })]),
      limb('tail', [0, 0.82, 0.68], [0, 0.72, 0.78], 0.024, 0.016, { k: 0.03 }), limb('tail2', [0, 0.72, 0.78], [0, 0.6, 0.8], 0.018, 0.03, { k: 0.02 }),
      ...legVolumes(1.2, s, { r: { F: 0.06, B: 0.058 }, thigh: { F: [0.105, 0.17, 0.14], B: [0.115, 0.19, 0.18] }, foot: null }),
    ], { cell: 0.0365, soft: 0.07, fur: true, key: 'animal0.0365' }, (p, n, prim, out) => {
      const c = out.c, bone = prim.bone; out.fur = 0.034;
      paintMix(c, f.main, f.belly, step(-n[1], 0.0, 0.7));
      paintMix(c, c.getHex(), f.light, Math.max(0, wobble(p, 13)) * 0.5 + (bone === 'chest' ? 0.12 : 0));
      paintMix(c, c.getHex(), f.dark, step(n[1] - Math.abs(p[0]) * 3, 0.1, 0.8) * 0.8);
      if (bone === 'head') { out.fur = p[2] < -0.72 ? 0.004 : 0.022; paintMix(c, c.getHex(), f.light, step(-p[2], 0.72, 0.95) * 0.6); if (p[2] < -0.98) { c.setHex(f.nose); out.m = M.skin; } }
      if (bone.startsWith('knee')) { paintMix(c, f.main, f.dark, step(s.shoulder[1] - p[1], 0.3, 0.5)); out.fur = 0.01; }
      if (bone.startsWith('ear')) { paintMix(c, f.dark, f.nose, n[2] < -0.4 ? 0.45 : 0); out.fur = 0.01; }
      if (near(p, [0.115, 0.84, -0.77], 0.06) > 0.2) out.fur = 0.003;
    });
    const y0 = s.head[1], z0 = s.head[2];
    b.on('head').loft([[0, 0.66 - y0, -0.955 - z0, 0.084, 0.078, 0.2], [0, 0.65 - y0, -1.0 - z0, 0.1, 0.09, 0.2], [0, 0.645 - y0, -1.02 - z0, 0.098, 0.088, 0.2], [0, 0.643 - y0, -1.03 - z0, 0.08, 0.07, 0.2]], f.nose, [0, 0, 0], { seg: 18, m: M.skin });
    b.both((k) => b.ball([0.018, 0.026, 0.008], 0x35100f, [k * 0.036, 0.648 - y0, -1.03 - z0], { r: [0.2, 0, k * 0.25], m: M.wet }));
    b.ring(0.036, 0.0065, 0xd8b04a, [0, 0.605 - y0, -1.035 - z0], { r: [0.15, 0, 0], m: M.gold });
    b.both((k) => { // tusks, the left one broken
      const broken = k < 0, rows = [[0, 0, 0, 0.026, 0.026], [k * 0.05, 0.02, -0.025, 0.024, 0.024], [k * 0.085, 0.075, -0.035, 0.019, 0.019], [k * 0.085, 0.135, -0.02, 0.0125, 0.0125], [k * 0.068, 0.185, 0.005, 0.002, 0.002]].slice(0, broken ? 3 : 5);
      b.loft(rows.map(([x, y, z, r, q]) => [x, y, z, r, q, Math.PI / 2]), TOOTH, [k * 0.078, 0.6 - y0, -0.86 - z0], { seg: 10, m: M.ivory });
      if (!broken) b.post(0.0225, 0.023, 0.016, C_GOLD, [k * 0.155, 0.655 - y0, -0.893 - z0], { r: [0.2, 0, -k * 0.35], m: M.gold });
    });
    for (let i = 0; i < 15; i++) { // bristles along the spine
      const z = -0.52 + i * 0.062, bone = i < 2 ? 'neck' : i < 9 ? 'chest' : 'pelvis', top = 1.105 - Math.max(0, z + 0.18) ** 2 * 0.62 - Math.max(0, -z - 0.22) ** 2 * 1.9, o = b.bones[b.id(bone)].abs;
      b.on(bone);
      for (const k of [-1, 0, 1]) b.loft([[0, 0, 0, 0.017, 0.012], [0, 0.06, 0.02, 0.011, 0.007], [0, 0.135 - Math.abs(k) * 0.035, 0.06, 0.001, 0.001]].map((r) => [...r, Math.PI / 2]), i % 3 ? f.dark : 0x120c09, [k * 0.022 - o[0], top - 0.03 - o[1], z + k * k * 0.02 - o[2]], { r: [0.2, 0, -k * 0.42], seg: 6, m: M.fur });
    }
    b.on('jaw').loft([[0, 0.02, 0.06, 0.09, 0.04], [0, -0.005, -0.04, 0.075, 0.034], [0, 0.0, -0.14, 0.05, 0.024], [0, 0.005, -0.18, 0.026, 0.014]], f.main, [0, 0, 0], { m: M.fur });
    b.box([0.085, 0.012, 0.17], TONGUE, [0, 0.028, -0.06], { m: M.wet, taperZ: [0.6, 1] });
    face(b, { x: 0.112, y: 0.838, z: -0.775, r: 0.043, iris: 0xd23a16, lid: f.dark, brow: 0x120c09, yaw: 0.45, tilt: 0.55 });
    bandana(b, team, { pos: [0, 0.8, -0.43], r: 0.325, h: 0.085, tilt: -1.15, drop: 0.7 });
    for (const e of ['F', 'B']) b.both((k) => { // cloven hooves
      b.on(`paw${e}${k > 0 ? 'R' : 'L'}`);
      b.both((t) => b.loft([[t * 0.024, 0.012, 0.012, 0.03, 0.03, 0], [t * 0.026, -0.012, 0.0, 0.032, 0.036, 0], [t * 0.027, -0.03, -0.012, 0.034, 0.03, 0], [t * 0.027, -0.034, -0.07, 0.02, 0.018, 0], [t * 0.026, -0.04, -0.088, 0.008, 0.01, 0]], 0x1d1613, [0, 0, 0], { seg: 10, m: M.glossy }));
      b.post(0.056, 0.058, 0.03, f.dark, [0, 0.018, 0], { m: M.fur });
    });
  },

  bear(b, s, team) {
    const f = FUR.bear;
    b.bone('earR', 'head', [0.18, 0.2, 0.03]); b.bone('earL', 'head', [-0.18, 0.2, 0.03]);
    b.organic([
      blob('pelvis', [0, 1.0, 0.45], [0.4, 0.42, 0.5], { k: 0.3 }), blob('chest', [0, 1.05, -0.24], [0.42, 0.45, 0.5], { k: 0.3 }), blob('chest', [0, 1.38, -0.32], [0.24, 0.18, 0.28], { k: 0.2 }), blob('pelvis', [0, 0.82, 0.18], [0.33, 0.28, 0.36], { k: 0.2 }),
      limb('neck', [0, 1.2, -0.55], [0, 1.32, -0.76], 0.33, 0.25, { k: 0.2 }), blob('head', [0, 1.38, -0.88], [0.245, 0.225, 0.235], { k: 0.12 }),
      limb('head', [0, 1.33, -1.02], [0, 1.28, -1.24], 0.13, 0.085, { k: 0.08 }),
      ...[1, -1].flatMap((k) => [blob('head', [k * 0.17, 1.3, -0.88], [0.11, 0.12, 0.13], { k: 0.09 }), limb('head', [k * 0.05, 1.5, -1.06], [k * 0.17, 1.53, -0.98], 0.045, 0.05, { k: 0.06 }), blob(k > 0 ? 'earR' : 'earL', [k * 0.19, 1.58, -0.8], [0.082, 0.085, 0.045], { k: 0.04 }), blob('chest', [k * 0.28, 1.08, -0.4], [0.17, 0.25, 0.22], { k: 0.14 })]),
      blob('tail', [0, 1.12, 0.97], [0.075, 0.075, 0.08], { k: 0.05 }),
      ...legVolumes(2, s, { r: { F: 0.115, B: 0.12 }, thigh: { F: [0.165, 0.27, 0.2], B: [0.185, 0.29, 0.26] }, foot: [0.135, 0.085, 0.17] }),
    ], { cell: 0.0545, soft: 0.09, fur: true, key: 'animal0.0545' }, (p, n, prim, out) => {
      const c = out.c, bone = prim.bone; out.fur = 0.06;
      paintMix(c, f.main, f.belly, step(n[1], 0.2, 0.9) * 0.55 + Math.max(0, wobble(p, 8)) * 0.4);
      paintMix(c, c.getHex(), f.dark, step(-n[1], 0.0, 0.8) * 0.65 + (bone.startsWith('knee') || bone.startsWith('paw') ? 0.7 : 0));
      if (bone.startsWith('chest') && p[2] < -0.5 && p[1] < 1.12) paintMix(c, c.getHex(), 0xd9b380, near(p, [0.12, 1.02, -0.72], 0.16) * 0.9); // crescent
      if (bone === 'head') { const m = step(-p[2] - Math.max(0, p[1] - 1.34) * 1.6, 0.99, 1.08); paintMix(c, c.getHex(), f.muzzle, m); out.fur = m > 0.3 ? 0.006 : 0.036; }
      if (bone.startsWith('knee')) out.fur = 0.035;
      if (bone.startsWith('paw')) out.fur = 0.014;
      if (bone.startsWith('ear')) { paintMix(c, f.main, f.muzzle, n[2] < -0.5 && near(p, [0.19, 1.57, -0.84], 0.07) > 0.2 ? 0.8 : 0); out.fur = 0.02; }
      if (near(p, [0.11, 1.44, -1.07], 0.075) > 0.2) out.fur = 0.006;
    });
    const y0 = s.head[1], z0 = s.head[2];
    b.on('head').ball([0.058, 0.043, 0.042], 0x141010, [0, 1.315 - y0, -1.315 - z0], { m: M.wet });
    b.both((k) => {
      b.ball([0.012, 0.009, 0.01], 0, [k * 0.024, 1.312 - y0, -1.352 - z0]);
      cone(b, 0.0165, 0.085, TOOTH, [k * 0.062, 1.19 - y0, -1.25 - z0], -Math.PI / 2 - 0.1); for (let i = 0; i < 4; i++) cone(b, 0.0105, 0.032, TOOTH, [k * (0.074 + i * 0.008), 1.215 - y0, -1.2 + i * 0.045 - z0], -Math.PI / 2);
    });
    b.box([0.12, 0.03, 0.22], MOUTH, [0, 1.225 - y0, -1.14 - z0], { m: M.wet, taperZ: [0.8, 1] });
    b.on('jaw').loft([[0, -0.03, 0.06, 0.12, 0.055], [0, -0.04, -0.06, 0.09, 0.04], [0, -0.03, -0.18, 0.062, 0.03], [0, -0.02, -0.225, 0.034, 0.018]], f.muzzle, [0, 0, 0], { m: M.fur });
    b.box([0.08, 0.018, 0.2], TONGUE, [0, 0.008, -0.09], { m: M.wet, taperZ: [0.65, 1] });
    b.both((k) => { cone(b, 0.0135, 0.06, TOOTH, [k * 0.046, 0.022, -0.195], Math.PI / 2); for (let i = 0; i < 3; i++) cone(b, 0.009, 0.026, TOOTH, [k * (0.06 + i * 0.008), 0.012, -0.14 + i * 0.045], Math.PI / 2); });
    face(b, { x: 0.105, y: 1.44, z: -1.065, r: 0.056, iris: 0xe0951c, lid: f.dark, brow: 0x24140a, yaw: 0.4, tilt: 0.5, patch: team ? -1 : 0, scar: 1 });
    bandana(b, team, { pos: [0, 1.22, -0.62], r: 0.4, h: 0.12, tilt: -0.85, drop: 0.8 });
    toes(b, { r: 0.046, claw: 0.095, spread: 0.075, z: -0.19, y: -0.055, color: f.dark });
  },
};
const C_GOLD = 0xe6b437;

const GOLD = new THREE.Color(0xf2b632);
/** key = `species|#colour|gold`; the colour is empty for wildlife and carcasses. */
export const animalModel = memo((key) => {
  const [species, color, gold] = key.split('|');
  const b = new Rig(), s = BUILD[species];
  skeleton(b, s);
  BUILDERS[species](b, s, color ? new THREE.Color(color).getHex() : 0);
  if (gold) { // solid gold, only the pupils stay dark
    b.fur.length = 0;
    for (let i = 0; i < b.count; i++) {
      const r = b.color[i * 3], g = b.color[i * 3 + 1], l = r * 0.3 + g * 0.59 + b.color[i * 3 + 2] * 0.11;
      if (r > 1.9 || l < 0.004) continue;
      const k = 0.62 + Math.min(1, l * 1.6) * 0.5;
      b.color[i * 3] = GOLD.r * k; b.color[i * 3 + 1] = GOLD.g * k; b.color[i * 3 + 2] = GOLD.b * k;
      b.surf[i * 4] = 1; b.surf[i * 4 + 1] = 0.17 * 255; b.surf[i * 4 + 2] = 255;
    }
  }
  return b.build();
});
