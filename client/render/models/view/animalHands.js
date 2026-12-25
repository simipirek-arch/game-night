// What an animal sees of itself. Camera space: the eye is at the origin and looks along -Z.
// Bones: `snout` (moves on a bite), `jaw`, `limbR/L` (empty paws or wings), `gripR/L` (paws closed around a handle that runs
// along their Y) and `armR/L` (forearms from the wrist towards +Z).
import * as THREE from 'three';
import { FUR } from '../animals.js';
import { M } from '../materials.js';
import { blob, limb } from '../organic.js';
import { Rig, memo } from '../rig.js';
import { fingerTips, fist } from './hands.js';

const TOOTH = 0xf6efdc, HORN = 0x2b2522;
const step = (v, a, b) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const _mix = new THREE.Color();
const mix = (out, a, b, t) => out.setHex(a).lerp(_mix.setHex(b), Math.min(1, Math.max(0, t)));

const claw = (b, r, l, pos, rot, color = HORN) => b.loft([[0, 0, 0, r, r], [0, r * 0.5, -l * 0.5, r * 0.75, r * 0.75], [0, -r * 0.4, -l, 0.0005, 0.0005]], color, pos, { r: rot, seg: 7, m: M.glossy });
const tooth = (b, r, l, pos, down) => b.tube(0.0005, r, l, TOOTH, pos, { r: [down ? -Math.PI / 2 - 0.1 : Math.PI / 2, 0, 0], seg: 8, m: M.ivory });

const HAND = {
  duck: { size: 1.0, main: FUR.duck.wing, dark: FUR.duck.wingDark, light: FUR.duck.main },
  rabbit: { size: 0.86, fingers: 3, thick: 0.017, main: FUR.rabbit.main, dark: FUR.rabbit.dark, light: FUR.rabbit.belly, claw: 0.012, fur: 0.012 },
  wolf: { size: 1.02, fingers: 4, thick: 0.0145, main: FUR.wolf.main, dark: FUR.wolf.dark, light: FUR.wolf.belly, claw: 0.026, fur: 0.018 },
  boar: { size: 1.05, main: FUR.boar.main, dark: FUR.boar.dark, light: FUR.boar.light, fur: 0.016 },
  bear: { size: 1.42, fingers: 4, thick: 0.0145, main: FUR.bear.main, dark: FUR.bear.dark, light: FUR.bear.belly, claw: 0.05, fur: 0.024 },
};

const feather = (b, pos, rot, w, l, color, curl = 0) => b.loft([[0, 0, 0, w * 0.3, 0.003, curl * 0], [0, -curl * l * 0.12, -l * 0.35, w * 0.52, 0.0045], [0, -curl * l * 0.35, -l * 0.75, w * 0.46, 0.004], [0, -curl * l * 0.6, -l, w * 0.08, 0.001]], color, pos, { r: rot, seg: 8, m: M.feather, noise: 0.16 });

function hands(b, species) {
  const h = HAND[species], k = h.size;
  b.both((s) => {
    const n = s > 0 ? 'R' : 'L';
    b.bone(`limb${n}`, 'root', { duck: [s * 0.42, -0.3, -0.42], rabbit: [s * 0.15, -0.215, -0.5], wolf: [s * 0.22, -0.235, -0.52], boar: [s * 0.24, -0.27, -0.46], bear: [s * 0.29, -0.25, -0.58] }[species]);
    b.bone(`grip${n}`, 'root', [0, 0, 0]); b.bone(`arm${n}`, 'root', [0, 0, 0]);
  });
  if (species === 'duck') { wings(b, h); return; }
  const paint = (p, n, prim, out) => {
    const arm = prim.bone.startsWith('arm'), z = p[2];
    mix(out.c, h.main, h.dark, step(-n[1], 0.1, 0.9) * 0.5 + (Math.sin(p[2] * 31 + p[0] * 40) * Math.sin(p[1] * 37) + 0.2) * 0.35);
    if (species === 'rabbit' || species === 'wolf') mix(out.c, out.c.getHex(), h.light, arm ? step(0.12 - z, 0, 0.1) * 0.6 : 0.6); // socks
    if (species === 'boar' || species === 'bear') mix(out.c, out.c.getHex(), h.dark, arm ? step(0.14 - z, 0, 0.12) * 0.7 : 0.7);
    out.fur = arm ? h.fur : h.fur * 0.35;
  };
  for (const s of [1, -1]) {
    const o3 = b.bones[b.id(`limb${s > 0 ? 'R' : 'L'}`)].abs, place = (list) => list.map((v) => { const add = (q) => q.map((w, i) => w + o3[i]); return v.c ? { ...v, c: add(v.c) } : { ...v, a: add(v.a), b: add(v.b) }; });
    const n = s > 0 ? 'R' : 'L', arm = [limb(`arm${n}`, [0, 0, -0.012], [0, 0, 0.12], 0.033 * k, 0.042 * k), limb(`arm${n}`, [0, 0, 0.12], [0, 0, 0.46], 0.042 * k, 0.07 * k)];
    b.organic(arm, { cell: 0.017 * k, fur: true }, paint);
    if (species === 'boar') { // two halves of a hoof squeeze the handle
      b.on(`grip${n}`);
      for (const t of [1, -1]) b.loft([[0, 0, 0.062, 0.02, 0.026], [0, 0, 0.04, 0.026, 0.03], [t * 0.008, 0, 0.012, 0.022, 0.031], [t * 0.007, 0, -0.016, 0.02, 0.028], [-t * 0.0, 0, -0.045, 0.013, 0.02], [-t * 0.007, 0, -0.056, 0.004, 0.008]].map(([x, y, z, w, l]) => [x + t * 0.03 * step(0.07 - z, 0, 0.05), y, z, w * 0.75, l]), 0x231b17, [0, 0, 0], { seg: 12, m: M.glossy });
      b.organic([blob(`grip${n}`, [0, 0, 0.066], [0.042, 0.043, 0.034])], { cell: 0.014, fur: true }, paint);
      for (const t of [1, -1]) b.on(`grip${n}`).ball([0.012, 0.014, 0.012], 0x231b17, [t * 0.026, -0.04, 0.066], { m: M.glossy });
      b.organic(place([limb(`limb${n}`, [0, -0.01, 0.03], [s * 0.05, -0.14, 0.34], 0.046, 0.078)]), { cell: 0.019, fur: true }, paint);
      b.on(`limb${n}`); for (const t of [1, -1]) b.loft([[t * 0.02, 0, 0.03, 0.026, 0.036], [t * 0.021, 0, -0.01, 0.025, 0.034], [t * 0.022, -0.008, -0.055, 0.02, 0.025], [t * 0.02, -0.016, -0.09, 0.008, 0.009]], 0x231b17, [0, 0, 0], { seg: 12, m: M.glossy });
      continue;
    }
    const o = { size: k, fingers: h.fingers, thick: h.thick, grip: 0.0165 };
    b.organic(fist(`grip${n}`, s, o), { cell: 0.0078 * k, fur: true }, paint);
    b.on(`grip${n}`);
    for (const [x, y, z] of fingerTips(s, o)) claw(b, h.claw * 0.17 + 0.0018, h.claw, [x - s * 0.003 * k, y, z], [0.1, Math.PI - s * 0.35, 0]);
    // the open paw
    const q = k * 1.0, foot = [blob(`limb${n}`, [0, 0, 0], [0.05 * q, 0.032 * q, 0.056 * q]), limb(`limb${n}`, [0, -0.006, 0.03], [s * 0.035 * q, -0.13 * q, 0.36 * q], 0.037 * q, 0.07 * q, { k: 0.04 })];
    for (let i = -1; i <= 1; i++) foot.push(blob(`limb${n}`, [i * 0.031 * q, -0.006 * q, -0.05 * q + Math.abs(i) * 0.008], [0.0165 * q, 0.017 * q, 0.025 * q], { k: 0.012 }));
    b.organic(place(foot), { cell: 0.0135 * q, fur: true }, (p, m, prim, out) => { paint(p, m, prim, out); out.fur = h.fur * step(p[2] - b.bones[b.id(`limb${n}`)].abs[2], -0.05, 0.1); });
    b.on(`limb${n}`);
    for (let i = -1; i <= 1; i++) claw(b, h.claw * 0.17 + 0.002, h.claw * 1.15, [i * 0.032 * q, -0.008 * q, -0.07 * q + Math.abs(i) * 0.008], [-0.25, 0, 0]);
  }
}

function wings(b, h) {
  const f = FUR.duck;
  b.both((s) => {
    const n = s > 0 ? 'R' : 'L';
    b.organic(fist(`grip${n}`, s, { thick: 0.0138 }), { cell: 0.0076, fur: true }, (p, m, prim, out) => { // finger feathers around the handle
      out.c.setHex(prim.c ? h.main : Math.floor(p[1] * 42.5 + 20) % 2 ? h.dark : 0x4a3e34); out.m = M.feather; out.fur = 0.004;
    });
    b.on(`grip${n}`); for (let i = 0; i < 4; i++) feather(b, [-s * 0.024, 0.032 - i * 0.0235, 0.0], [0.06, s * (2.2 + i * 0.05) + (s < 0 ? 0 : 0), 0], 0.024, 0.045, i % 2 ? h.dark : 0x382f29);
    b.on(`arm${n}`);
    b.loft([[0, 0, -0.03, 0.02, 0.024], [0, 0, 0.05, 0.034, 0.03], [0, 0, 0.2, 0.05, 0.04], [0, 0, 0.5, 0.075, 0.06]], h.main, [0, 0, 0], { seg: 16, m: M.feather });
    const rows = [[0.0, 0.062, 0.15, [h.dark, 0x382f29]], [0.065, 0.066, 0.14, [f.blue, f.blue]], [0.075, 0.062, 0.1, [0xe9e4d8, 0xe9e4d8]], [0.13, 0.068, 0.13, [h.main, h.light]], [0.2, 0.074, 0.14, [h.light, h.main]], [0.29, 0.08, 0.15, [h.main, h.light]]];
    for (const [z, w, l, [a, c]] of rows) for (let i = 0; i < 5; i++) feather(b, [(i - 2) * 0.021 * (1 + z), 0.022 + z * 0.1 - Math.abs(i - 2) * 0.006, z + l * 0.5], [0.1, -(i - 2) * 0.09, -(i - 2) * 0.24], w * 0.72, l, i % 2 ? a : c);
    for (const [z, l] of [[0.05, 0.16], [0.12, 0.17], [0.2, 0.18], [0.29, 0.18]]) feather(b, [s * (0.032 + z * 0.12), -0.012, z], [Math.PI - 0.35, s * 0.3, s * 0.4], 0.07, l, h.dark); // trailing edge
    b.on(`limb${n}`); // open wing seen from above
    b.loft([[-s * 0.13, 0.02, -0.05, 0.02, 0.015], [-s * 0.02, 0.03, -0.045, 0.04, 0.02], [s * 0.14, 0.05, -0.02, 0.06, 0.025]].map(([x, y, z, w, t]) => [x, y, z, w, t]), h.main, [0, 0, 0], { seg: 8, m: M.feather });
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) feather(b, [s * (-0.14 + i * 0.05), 0.025 - r * 0.008 + i * 0.006, -0.045 + r * 0.022], [Math.PI, -s * (0.75 - i * 0.13), 0], 0.066, 0.16 + r * 0.045, r === 2 ? (i % 2 ? h.dark : 0x382f29) : r === 1 ? f.blue : i % 2 ? h.main : h.light);
  });
}

const FACES = {
  duck(b) {
    const f = FUR.duck, orange = [0, 0.33, 0];
    b.bone('snout', 'root', [0, -0.135, -0.12]);
    b.loft([[0, -0.01, -0.08, 0.05, 0.028], [0, -0.012, -0.17, 0.05, 0.02], [0, -0.02, -0.26, 0.056, 0.013], [0, -0.022, -0.32, 0.055, 0.011], [0, -0.024, -0.35, 0.028, 0.006]], f.beak, [0, 0, 0], { seg: 20, m: orange });
    b.both((s) => b.ball([0.0045, 0.004, 0.013], 0x3d1d05, [s * 0.02, 0.008, -0.155], { r: [0.2, s * 0.2, 0] }));
    b.ball([0.016, 0.005, 0.012], 0x54310d, [0, -0.012, -0.338]);
    b.bone('jaw', 'snout', [0, -0.035, -0.08]);
    b.loft([[0, 0, 0, 0.044, 0.01], [0, -0.003, -0.12, 0.05, 0.008], [0, -0.004, -0.24, 0.046, 0.007], [0, -0.004, -0.262, 0.024, 0.004]], f.beakDark, [0, 0, 0], { seg: 18, m: orange });
  },
  muzzle(b, { pos, main, nose, prims, noseBall, fur, jaw, teeth }) {
    b.bone('snout', 'root', pos);
    const at = (p) => p.map((v, i) => v + pos[i]);
    b.organic(prims.map((p) => (p.c ? { ...p, c: at(p.c) } : { ...p, a: at(p.a), b: at(p.b) })), { cell: 0.0125, fur: true }, (p, n, prim, out) => { mix(out.c, main[0], main[1], step(-n[1], 0, 0.7)); mix(out.c, out.c.getHex(), main[2] ?? main[0], step(0.03 - Math.abs(p[0]), 0, 0.02) * step(n[1], 0.2, 0.8) * 0.7); out.fur = fur * step(p[2] - pos[2], -0.2, 0); });
    b.on('snout'); noseBall(b, nose);
    b.bone('jaw', 'snout', jaw.pos);
    b.loft(jaw.rows, jaw.color ?? main[1], [0, 0, 0], { seg: 14, m: M.fur });
    b.box([jaw.w * 1.1, 0.008, jaw.l], 0xd8606c, [0, jaw.rows[1][4] * 0.8, -jaw.l * 0.5], { m: M.wet, taperZ: [0.65, 1] });
    for (const [x, y, z, r, l] of teeth) { b.on('snout'); b.both((s) => tooth(b, r, l, [s * x, y, z], true)); b.on('jaw'); b.both((s) => tooth(b, r * 0.85, l * 0.8, [s * x * 0.8, jaw.rows[1][4] + l * 0.3, z - jaw.pos[2] + 0.012], false)); }
  },
  rabbit(b) {
    const f = FUR.rabbit;
    FACES.muzzle(b, { pos: [0, -0.165, -0.16], main: [f.main, f.belly], nose: f.nose, fur: 0.012,
      prims: [blob('snout', [0, -0.03, -0.09], [0.07, 0.05, 0.1]), blob('snout', [0.026, -0.036, -0.165], [0.032, 0.026, 0.032], { k: 0.02 }), blob('snout', [-0.026, -0.036, -0.165], [0.032, 0.026, 0.032], { k: 0.02 })],
      noseBall: (r, c) => { r.ball([0.016, 0.012, 0.013], c, [0, -0.012, -0.196], { m: M.wet }); r.both((s) => { r.box([0.0125, 0.03, 0.007], TOOTH, [s * 0.0068, -0.068, -0.182], { m: M.ivory, bevel: 0.0025 }); for (let i = 0; i < 3; i++) r.box([0.13, 0.0014, 0.0014], 0xf6f2ea, [s * 0.1, -0.026 + i * 0.01, -0.17], { r: [0, s * 0.25, s * (i - 1) * 0.16], bevel: 0 }); }); },
      jaw: { pos: [0, -0.066, -0.08], rows: [[0, 0, 0.02, 0.044, 0.018], [0, -0.004, -0.04, 0.036, 0.016], [0, -0.002, -0.075, 0.014, 0.008]], w: 0.03, l: 0.06 }, teeth: [] });
  },
  wolf(b) {
    const f = FUR.wolf;
    FACES.muzzle(b, { pos: [0, -0.175, -0.16], main: [f.main, f.belly, f.dark], nose: f.nose, fur: 0.016,
      prims: [limb('snout', [0, -0.01, -0.02], [0, -0.012, -0.29], 0.058, 0.032), blob('snout', [0.02, -0.024, -0.27], [0.022, 0.02, 0.04], { k: 0.02 }), blob('snout', [-0.02, -0.024, -0.27], [0.022, 0.02, 0.04], { k: 0.02 })],
      noseBall: (r, c) => { r.ball([0.022, 0.017, 0.019], c, [0, 0.0, -0.322], { m: M.wet }); r.both((s) => r.ball([0.005, 0.004, 0.005], 0, [s * 0.01, 0.0, -0.339])); },
      jaw: { pos: [0, -0.058, -0.06], rows: [[0, 0, 0.02, 0.045, 0.02], [0, -0.004, -0.09, 0.033, 0.015], [0, -0.002, -0.2, 0.024, 0.011], [0, 0, -0.225, 0.01, 0.006]], w: 0.034, l: 0.17 },
      teeth: [[0.024, -0.055, -0.27, 0.0062, 0.034], [0.03, -0.046, -0.235, 0.004, 0.014], [0.033, -0.046, -0.21, 0.004, 0.013], [0.036, -0.046, -0.185, 0.004, 0.013]] });
  },
  boar(b) {
    const f = FUR.boar;
    FACES.muzzle(b, { pos: [0, -0.215, -0.16], main: [f.main, f.belly, f.dark], nose: f.nose, fur: 0.015,
      prims: [limb('snout', [0, -0.02, 0.0], [0, -0.004, -0.27], 0.088, 0.05), blob('snout', [0, 0.02, -0.06], [0.06, 0.05, 0.09])],
      noseBall: (r, c) => {
        r.loft([[0, 0, -0.265, 0.05, 0.046], [0, 0.002, -0.3, 0.06, 0.054], [0, 0.003, -0.318, 0.058, 0.052], [0, 0.003, -0.325, 0.046, 0.042]], c, [0, 0, 0], { seg: 18, m: M.skin });
        r.both((s) => { r.ball([0.012, 0.017, 0.006], 0x35100f, [s * 0.022, 0.004, -0.326], { m: M.wet });
          r.loft([[0, 0, 0, 0.016, 0.016], [s * 0.034, 0.014, -0.016, 0.015, 0.015], [s * 0.052, 0.055, -0.022, 0.011, 0.011], [s * 0.046, 0.1, -0.01, 0.001, 0.001]].slice(0, s > 0 ? 4 : 3).map((v) => [...v, Math.PI / 2]), TOOTH, [s * 0.05, -0.045, -0.2], { seg: 9, m: M.ivory }); });
        r.ring(0.024, 0.0045, 0xd8b04a, [0, -0.026, -0.332], { m: M.gold });
      },
      jaw: { pos: [0, -0.078, -0.08], rows: [[0, 0, 0.02, 0.06, 0.028], [0, -0.004, -0.08, 0.046, 0.02], [0, 0, -0.17, 0.022, 0.01]], w: 0.045, l: 0.13 }, teeth: [] });
  },
  bear(b) {
    const f = FUR.bear;
    FACES.muzzle(b, { pos: [0, -0.2, -0.18], main: [f.muzzle, f.muzzle, f.belly], nose: 0x141010, fur: 0.012,
      prims: [limb('snout', [0, -0.02, 0.0], [0, -0.016, -0.2], 0.074, 0.046), blob('snout', [0.026, -0.034, -0.19], [0.032, 0.028, 0.045], { k: 0.02 }), blob('snout', [-0.026, -0.034, -0.19], [0.032, 0.028, 0.045], { k: 0.02 })],
      noseBall: (r, c) => { r.ball([0.034, 0.025, 0.024], c, [0, 0.008, -0.236], { m: M.wet }); r.both((s) => r.ball([0.007, 0.005, 0.006], 0, [s * 0.014, 0.007, -0.257])); },
      jaw: { pos: [0, -0.072, -0.04], rows: [[0, 0, 0.02, 0.058, 0.024], [0, -0.006, -0.08, 0.043, 0.019], [0, -0.002, -0.17, 0.024, 0.011]], w: 0.045, l: 0.14 },
      teeth: [[0.036, -0.076, -0.21, 0.0085, 0.045], [0.042, -0.064, -0.17, 0.0055, 0.018], [0.045, -0.064, -0.14, 0.0055, 0.017]] });
  },
};

export const animalViewModel = memo((species) => {
  const b = new Rig();
  FACES[species](b);
  hands(b, species);
  return b.build();
});
