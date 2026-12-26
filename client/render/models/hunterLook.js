// What hunters look like: face, beard, glasses, hat and outfit follow from the player's name.
import * as THREE from 'three';
import { M } from './materials.js';
import { blob, limb } from './organic.js';
import { Rig, memo } from './rig.js';

export const HIP = 0.84, THIGH = 0.38, SHIN = 0.365, UPPER = 0.29, FORE = 0.28, SHOULDER = [0.265, 0.46]; // shoulder: side and height in torso space
const WHITE = 0xf1ede2, GOLD = 0xd8a03a, PINK = 0xd9785c, FLAT = Math.PI / 2;
const HAIR = [0x5e3a1f, 0x241c18, 0xa65f24, 0x8f8f8c, 0xc39a55, 0xe8e4da], SKIN = [0xeba67e, 0xd98f68, 0xf0b898, 0x9a6242, 0xe59a78];
const COATS = [[0x6b5136, 0x4b5538], [0x55613a, 0x5a4a36], [0x7a3028, 0x3c4654], [0x4a5564, 0x54462f]]; // coat, trousers
export const LOOKS = 12;

const HATS = {
  santa(b) {
    b.ring(0.142, 0.036, WHITE, [0, 0.248, 0.006], { r: [FLAT + 0.12, 0, 0], tubeSeg: 9, m: M.fur });
    b.loft([[0, 0.24, 0.006, 0.15, 0.155, FLAT], [0, 0.33, 0.014, 0.135, 0.135, FLAT], [0.02, 0.41, 0.03, 0.098, 0.1, 1.2], [0.07, 0.465, 0.055, 0.066, 0.07, 0.8], [0.13, 0.465, 0.085, 0.045, 0.045, 0.3], [0.178, 0.42, 0.1, 0.022, 0.022, 0]], 0xb8201f, [0, 0, 0], { seg: 18, m: M.cloth });
    b.ball(0.048, WHITE, [0.19, 0.385, 0.105], { m: M.fur });
  },
  ushanka(b) {
    b.loft([[0, 0.23, 0.01, 0.162, 0.17, FLAT], [0, 0.3, 0.012, 0.168, 0.172, FLAT], [0, 0.37, 0.012, 0.145, 0.15, FLAT], [0, 0.385, 0.012, 0.09, 0.095, FLAT]], 0x4d3a28, [0, 0, 0], { seg: 18, m: M.leather });
    b.ball([0.15, 0.062, 0.05], 0xa98a62, [0, 0.31, -0.152], { r: [0.12, 0, 0], m: M.fur });
    b.both((s) => { b.ball([0.034, 0.125, 0.085], 0xa98a62, [s * 0.165, 0.155, 0.02], { r: [0, 0, s * 0.16], m: M.fur }); b.tube(0.004, 0.004, 0.1, 0x33241a, [s * 0.185, 0.0, 0.01], { r: [FLAT, 0, 0] }); });
    b.tube(0.024, 0.024, 0.008, GOLD, [0, 0.318, -0.204], { m: M.gold });
  },
  beanie(b) {
    b.loft([[0, 0.225, 0.004, 0.158, 0.166, FLAT], [0, 0.29, 0.008, 0.155, 0.16, FLAT], [0, 0.36, 0.012, 0.118, 0.122, FLAT], [0, 0.4, 0.014, 0.05, 0.05, FLAT]], 0x2c5a6b, [0, 0, 0], { seg: 18, m: M.cloth });
    for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2; b.ball([0.0165, 0.03, 0.0165], i % 2 ? 0xdba23a : 0xe9dfc3, [Math.cos(a) * 0.158, 0.245, 0.004 + Math.sin(a) * 0.166], { m: M.cloth, detail: 0 }); }
    b.ball(0.05, 0xe9dfc3, [0, 0.43, 0.014], { m: M.fur });
  },
  cowboy(b) {
    b.loft([[0, 0.24, 0.005, 0.15, 0.158, FLAT], [0, 0.31, 0.005, 0.143, 0.15, FLAT], [0, 0.375, 0.005, 0.112, 0.135, FLAT], [0, 0.365, 0.005, 0.05, 0.09, FLAT]], 0x7a5228, [0, 0, 0], { seg: 18, m: M.leather });
    const brim = new THREE.TorusGeometry(0.205, 0.078, 8, 32).scale(1, 1.02, 0.1).rotateX(FLAT), at = brim.attributes.position;
    for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) + (at.getX(i) / 0.28) ** 2 * 0.085 - Math.abs(at.getZ(i)) * 0.06);
    brim.computeVertexNormals(); b.add(brim, 0x7a5228, [0, 0.24, 0.005], { m: M.leather });
    b.ring(0.147, 0.012, 0x2a1b12, [0, 0.262, 0.005], { r: [FLAT, 0, 0], m: M.leather });
    b.ball([0.012, 0.075, 0.02], 0x2f7d8a, [0.155, 0.32, 0.03], { r: [0.35, 0, -0.2], m: M.feather });
  },
  cap(b) {
    b.loft([[0, 0.222, 0.012, 0.154, 0.163, FLAT], [0, 0.29, 0.012, 0.15, 0.158, FLAT], [0, 0.345, 0.012, 0.112, 0.12, FLAT], [0, 0.365, 0.012, 0.03, 0.03, FLAT]], 0xd9541e, [0, 0, 0], { seg: 18, m: M.cloth });
    b.loft([[0, 0.245, -0.12, 0.128, 0.012], [0, 0.25, -0.17, 0.122, 0.009], [0, 0.243, -0.225, 0.1, 0.007], [0, 0.23, -0.262, 0.05, 0.005]], 0x26221e, [0, 0, 0], { seg: 16, m: M.cloth });
    b.box([0.085, 0.062, 0.012], WHITE, [0, 0.292, -0.139], { r: [0.12, 0, 0] }); b.ball([0.026, 0.016, 0.006], 0xe0a81c, [0.004, 0.286, -0.147]); b.ball([0.014, 0.014, 0.006], 0xe0a81c, [-0.018, 0.303, -0.147]); // duck badge
    b.ball(0.012, 0x26221e, [0, 0.368, 0.012]);
  },
  antlers(b) {
    HATS.ushanka(b);
    b.both((s) => {
      const horn = (a, c, r0, r1) => { const d = c.map((v, i) => v - a[i]), l = Math.hypot(...d), g = new THREE.CylinderGeometry(r1, r0, l, 9); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d).normalize())); b.add(g, 0xd6c19a, a.map((v, i) => (v + c[i]) / 2), { m: M.ivory }); b.ball(r1 * 1.05, 0xd6c19a, c, { m: M.ivory }); };
      horn([s * 0.09, 0.35, 0.02], [s * 0.2, 0.47, 0.05], 0.019, 0.016); horn([s * 0.2, 0.47, 0.05], [s * 0.24, 0.63, 0.02], 0.016, 0.008); horn([s * 0.2, 0.47, 0.05], [s * 0.31, 0.54, 0.0], 0.013, 0.006); horn([s * 0.14, 0.405, 0.03], [s * 0.17, 0.5, -0.05], 0.012, 0.005);
    });
  },
};
const HAT_LIST = ['santa', 'ushanka', 'cap', 'cowboy', 'beanie', 'antlers'];

const GLASSES = {
  round(b) { b.both((s) => { b.ring(0.037, 0.0042, GOLD, [s * 0.058, 0.18, -0.176], { m: M.gold }); b.box([0.004, 0.005, 0.16], GOLD, [s * 0.128, 0.187, -0.09], { r: [0, s * 0.18, 0], m: M.gold }); }); b.box([0.03, 0.005, 0.005], GOLD, [0, 0.185, -0.183], { m: M.gold }); },
  shades(b) { b.both((s) => { b.box([0.088, 0.055, 0.012], 0x0c0d10, [s * 0.056, 0.18, -0.176], { r: [0, -s * 0.2, 0], bevel: 0.005, taperY: [1.1, 1], m: M.wet }); b.box([0.007, 0.01, 0.17], 0x1b1b1e, [s * 0.133, 0.19, -0.085], { r: [0, s * 0.14, 0] }); }); b.box([0.04, 0.01, 0.01], 0x1b1b1e, [0, 0.196, -0.183]); },
  patch(b) { b.ball([0.042, 0.042, 0.014], 0x17120f, [-0.06, 0.18, -0.166], { m: M.leather }); b.ring(0.153, 0.0055, 0x17120f, [0, 0.2, 0.0], { r: [FLAT - 0.1, 0.25, 0], m: M.leather }); },
};
const GLASS_LIST = [null, 'shades', null, 'round', null, 'patch'];

function face(b, seed) {
  const hair = HAIR[(seed * 5 + 2) % HAIR.length], skin = SKIN[(seed * 3) % SKIN.length], beard = (seed * 7 + 1) % 5, Y = 1.45, at = (p) => [p[0], p[1] + Y, p[2]];
  const B = (c, r, o) => blob('head', at(c), r, o), L = (a, c, ra, rb, o) => limb('head', at(a), at(c), ra, rb, o);
  const prims = [limb('torso', [0, 1.37, 0.012], [0, 1.52, 0.006], 0.075, 0.07), B([0, 0.175, 0.008], [0.145, 0.158, 0.155]), B([0, 0.075, -0.03], [0.112, 0.082, 0.112]), L([-0.066, 0.222, -0.124], [0.066, 0.222, -0.124], 0.022, 0.022, { k: 0.03 }), L([0, 0.195, -0.145], [0, 0.138, -0.18], 0.017, 0.034, { k: 0.02, nose: true }), L([-0.024, 0.128, -0.166], [0.024, 0.128, -0.166], 0.02, 0.02, { k: 0.014, nose: true }), B([0, 0.032, -0.108], [0.042, 0.03, 0.034], { k: 0.03 })];
  for (const s of [-1, 1]) prims.push(B([s * 0.072, 0.115, -0.106], [0.046, 0.04, 0.036], { k: 0.03, cheek: true }), B([s * 0.15, 0.14, 0.012], [0.02, 0.043, 0.032], { k: 0.012, cheek: true }), B([s * 0.058, 0.182, -0.162], [0.036, 0.03, 0.026], { k: 0.024, cut: true }));
  prims.push(L([-0.045, 0.082, -0.15], [0.045, 0.082, -0.15], 0.0085, 0.0085, { k: 0.012, cut: true }));
  const pink = new THREE.Color(PINK), lip = new THREE.Color(0xa84f3e), stubble = new THREE.Color(hair).multiplyScalar(0.8);
  b.organic(prims, { cell: 0.0165, soft: 0.022, key: 'face' }, (p, n, prim, out) => {
    const y = p[1] - Y;
    out.c.setHex(skin); out.m = M.skin;
    if (prim.nose) out.c.lerp(pink, 0.5); else if (prim.cheek) out.c.lerp(pink, 0.3);
    if (Math.abs(y - 0.082) < 0.016 && Math.abs(p[0]) < 0.05 && p[2] < -0.12) out.c.lerp(lip, 0.75);
    else if (beard === 3 && y < 0.115 && !prim.nose && prim.bone === 'head') out.c.lerp(stubble, 0.38);
    if (p[2] > 0.015 - (y - 0.1) * 0.2 && y > 0.05 && !prim.cheek && prim.bone === 'head') { out.c.setHex(hair); out.m = M.fur; }
  });
  b.on('head');
  b.both((s) => {
    b.ball(0.0305, 0xf4f1ea, [s * 0.057, 0.181, -0.133], { m: M.wet }); b.ball([0.0135, 0.0135, 0.006], [0x3f6b8a, 0x4a7a3a, 0x5a3a1c][seed % 3], [s * 0.054, 0.181, -0.161], { m: M.wet }); b.ball([0.0072, 0.0072, 0.004], 0x060505, [s * 0.0535, 0.181, -0.1665], { m: M.wet });
    b.ball([0.0335, 0.018, 0.031], skin, [s * 0.057, 0.2, -0.134], { r: [0.25, 0, -s * (seed % 2 ? 0.28 : -0.08)], m: M.skin });
    const tilt = s * (seed % 2 ? 0.3 : -0.12);
    for (let i = 0; i < 4; i++) b.ball([0.018, 0.0115, 0.013], hair, [s * (0.03 + i * 0.02), 0.232 + Math.sin(i * 1.2) * 0.005 + (i * 0.02 - 0.03) * Math.tan(tilt) * s, -0.158 + i * 0.006], { r: [0, 0, tilt], m: M.fur, detail: 0 });
  });
  if (beard !== 3 && beard !== 4) { // moustache under the nose, with or without a beard
    const parts = [];
    for (const s of [-1, 1]) parts.push(L([s * 0.006, 0.108, -0.172], [s * 0.055, 0.094, -0.156], 0.019, 0.015, { k: 0.01 }), L([s * 0.055, 0.094, -0.156], [s * 0.098, beard === 1 ? 0.12 : 0.066, -0.125], 0.015, 0.005, { k: 0.01 }));
    if (beard !== 1) {
      const long = beard === 2 ? 0.13 : 0.03;
      for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.7, x = Math.sin(a) * 0.112, z = -0.03 - Math.cos(a) * 0.105, m = Math.cos(a) ** 2; parts.push(L([x, 0.055 + (1 - m) * 0.06, z], [x * (1 - m * 0.45), 0.018 - long * m, z - 0.012 * m], 0.032, 0.014, { k: 0.018 })); }
      parts.push(L([0, 0.045, -0.13], [0, -0.01 - long, -0.12], 0.034, 0.012, { k: 0.03 }));
    }
    b.organic(parts, { cell: 0.0145, key: `beard${beard}` }, (p, n, prim, out) => { out.c.setHex(hair).multiplyScalar(0.9 + (p[1] - Y) * 0.8); out.m = M.fur; });
  }
}

function clothes(b, coat, pants, team, seed) {
  const cloth = (prims, options, color) => b.organic(prims, options, (p, n, prim, out) => { out.c.setHex(prim.color ?? color); out.m = prim.m ?? M.cloth; });
  const leg = [blob('hips', [0, 0.855, 0], [0.19, 0.115, 0.145])];
  for (const [side, s] of [['R', 1], ['L', -1]]) leg.push(limb(`thigh${side}`, [s * 0.108, 0.8, 0], [s * 0.112, 0.47, 0], 0.112, 0.083), limb(`shin${side}`, [s * 0.112, 0.43, 0.004], [s * 0.112, 0.24, 0.006], 0.081, 0.085), blob(`shin${side}`, [s * 0.112, 0.43, -0.05], [0.062, 0.075, 0.042], { k: 0.025, color: 0x3a3226, m: M.leather }));
  cloth(leg, { cell: 0.028, soft: 0.05, key: 'legs' }, pants);
  cloth([blob('chest', [0, 0.955, 0], [0.222, 0.13, 0.17]), blob('chest', [0, 1.05, -0.02], [0.205, 0.16, 0.17]), blob('chest', [0, 1.2, 0], [0.215, 0.18, 0.16]), limb('chest', [-0.17, 1.34, 0.005], [0.17, 1.34, 0.005], 0.088)], { cell: 0.036, key: 'coat' }, coat);
  const sleeves = [];
  for (const [side, s] of [['R', 1], ['L', -1]]) { const x = s * SHOULDER[0]; sleeves.push(limb(`arm${side}`, [x - s * 0.02, 1.345, 0], [x, 1.1, 0], 0.09, 0.069), blob(`fore${side}`, [x, 1.07, 0.018], [0.066, 0.068, 0.062]), limb(`fore${side}`, [x, 1.05, 0], [x, 0.885, 0], 0.062, 0.066), blob(`arm${side}`, [x, 1.1, 0.045], [0.044, 0.07, 0.032], { k: 0.02, color: 0x33281f, m: M.leather })); }
  cloth(sleeves, { cell: 0.025, soft: 0.045, key: 'sleeves' }, coat);
  const hands = [], boots = [];
  for (const [side, s] of [['R', 1], ['L', -1]]) {
    const x = s * SHOULDER[0], n = `fore${side}`;
    hands.push(limb(n, [x, 0.87, 0], [x, 0.83, 0], 0.036, 0.04), blob(n, [x, 0.795, -0.004], [0.041, 0.047, 0.046], { k: 0.02 }), limb(n, [x - s * 0.034, 0.825, -0.026], [x - s * 0.034, 0.775, -0.05], 0.018, 0.016, { k: 0.008 }));
    for (let i = 0; i < 4; i++) hands.push(limb(n, [x + s * 0.022, 0.772, 0.036 - i * 0.026], [x - s * 0.022, 0.757, 0.034 - i * 0.026], 0.0165, 0.0145, { k: 0.005 }));
    const fx = s * 0.112;
    boots.push(limb(`shin${side}`, [fx, 0.245, 0.006], [fx, 0.12, 0.008], 0.088, 0.072), limb(`foot${side}`, [fx, 0.072, 0.045], [fx, 0.062, -0.09], 0.064, 0.056), blob(`foot${side}`, [fx, 0.062, -0.135], [0.068, 0.054, 0.07], { k: 0.02, color: 0x241b14 }));
  }
  b.organic(hands, { cell: 0.0145, key: 'hands' }, (p, n, prim, out) => { out.c.setHex(0x8a4a28); out.m = M.leather; });
  b.organic(boots, { cell: 0.022, key: 'boots' }, (p, n, prim, out) => { out.c.setHex(prim.color ?? 0x3f2c1d); out.m = M.leather; });

  // Quilted vest in the team colour; positions are local to the chest from here on.
  b.on('chest');
  const dark = team.clone().multiplyScalar(0.45).getHex(), rows = [];
  for (let i = 0; i <= 24; i++) { const t = i / 24, puff = Math.abs(Math.sin(t * Math.PI * 4)) * 0.017; rows.push([0, 0.075 + t * 0.385, -0.006, 0.226 + puff + Math.sin(t * Math.PI) * 0.012 - Math.max(0, t - 0.72) * 0.22, 0.172 + puff + (1 - t) * 0.014 - Math.max(0, t - 0.75) * 0.2, FLAT]); }
  b.loft(rows, team.getHex(), [0, 0, 0], { seg: 28, power: 2.3, m: [4, 0.62, 0] });
  b.box([0.014, 0.36, 0.012], GOLD, [0, 0.265, -0.203], { r: [-0.03, 0, 0], m: M.metal }); b.box([0.011, 0.03, 0.01], GOLD, [0, 0.4, -0.205], { m: M.gold });
  b.loft([[0, 0.03, 0, 0.23, 0.176, FLAT], [0, 0.055, 0, 0.236, 0.183, FLAT], [0, 0.08, 0, 0.23, 0.18, FLAT]], 0x2a1b12, [0, 0, 0], { seg: 26, m: M.leather }); b.box([0.075, 0.058, 0.02], GOLD, [0, 0.055, -0.184], { m: M.gold }); b.box([0.05, 0.034, 0.024], 0x2a1b12, [0, 0.055, -0.184]);
  b.both((s) => {
    b.box([0.12, 0.105, 0.042], dark, [s * 0.128, 0.19, -0.185], { r: [0, s * -0.32, 0], bevel: 0.016, m: M.cloth }); b.box([0.126, 0.036, 0.048], dark, [s * 0.128, 0.24, -0.186], { r: [0, s * -0.32, 0], bevel: 0.012, m: M.cloth }); b.ball(0.008, GOLD, [s * 0.13, 0.23, -0.213], { m: M.gold });
    for (let i = 0; i < 4; i++) { const x = s * (0.075 + i * 0.03), z = -0.187 + i * 0.011; b.post(0.0115, 0.0115, 0.05, 0xb8201f, [x, 0.345, z]); b.post(0.0125, 0.0125, 0.015, GOLD, [x, 0.375, z], { m: M.gold }); } b.box([0.125, 0.026, 0.03], dark, [s * 0.12, 0.332, -0.18], { r: [0, s * -0.32, 0], m: M.cloth });
    b.loft([[s * 0.13, 0.06, 0.18, 0.02, 0.008], [s * 0.15, 0.25, 0.2, 0.02, 0.01], [s * 0.15, 0.45, 0.13, 0.022, 0.012], [s * 0.15, 0.49, 0.02, 0.022, 0.012], [s * 0.15, 0.42, -0.15, 0.021, 0.01], [s * 0.165, 0.3, -0.2, 0.019, 0.008], [s * 0.19, 0.12, -0.16, 0.018, 0.007]], 0x54301c, [0, 0, 0], { seg: 8, m: M.leather });
  });
  // rucksack with a bedroll, a pot and something for the road
  b.box([0.31, 0.31, 0.15], 0x6b5c38, [0, 0.29, 0.255], { bevel: 0.055, taperY: [0.92, 0.85], m: M.cloth }); b.box([0.32, 0.09, 0.18], 0x54472a, [0, 0.43, 0.245], { bevel: 0.04, m: M.cloth }); b.box([0.21, 0.14, 0.06], 0x5c4e2e, [0, 0.225, 0.345], { bevel: 0.025, m: M.cloth });
  b.both((s) => { b.box([0.022, 0.2, 0.012], 0x54301c, [s * 0.085, 0.34, 0.334], { r: [-0.1, 0, 0], m: M.leather }); b.box([0.03, 0.024, 0.012], GOLD, [s * 0.085, 0.31, 0.342], { m: M.gold }); });
  b.axle(0.062, 0.4, [0x8a9a5a, 0xa8483a, 0x3f6b8a][seed % 3], [0, 0.525, 0.235], { m: M.cloth }); b.both((s) => { b.axle(0.066, 0.025, 0x54301c, [s * 0.11, 0.525, 0.235], { m: M.leather }); b.ring(0.032, 0.007, 0x5e683c, [s * 0.201, 0.525, 0.235], { r: [0, FLAT, 0] }); });
  if (seed % 3 === 0) { b.tube(0.058, 0.058, 0.07, 0x9aa2a8, [0.2, 0.19, 0.25], { r: [FLAT, 0, 0], m: M.metal }); b.ring(0.05, 0.004, 0x5a6167, [0.2, 0.25, 0.25], { m: M.metal }); }
  if (seed % 3 === 1) { b.post(0.028, 0.036, 0.13, 0x2d5a34, [0.2, 0.22, 0.25], { m: M.wet }); b.post(0.012, 0.016, 0.055, 0x2d5a34, [0.2, 0.31, 0.25], { m: M.wet }); b.post(0.014, 0.014, 0.02, 0xc8a878, [0.2, 0.343, 0.25]); b.post(0.0367, 0.0372, 0.05, WHITE, [0.2, 0.21, 0.25]); }
  if (seed % 3 === 2) { b.ball([0.05, 0.042, 0.07], 0xe0a81c, [0.02, 0.51, 0.31], { m: M.glossy }); b.ball(0.038, 0xe0a81c, [0.02, 0.575, 0.345], { m: M.glossy }); b.ball([0.022, 0.009, 0.022], 0xd8641c, [0.02, 0.572, 0.385]); b.both((s) => b.ball(0.006, 0x0a0908, [0.02 + s * 0.018, 0.588, 0.375], { m: M.wet })); }
  // scarf (own bone so neck cosmetics can hide it cleanly)
  b.on('neckwear');
  b.ring(0.088, 0.036, 0xa82a22, [0, 0.495, 0.004], { r: [FLAT - 0.12, 0, 0], tubeSeg: 10, m: M.cloth }); b.ring(0.09, 0.03, 0x8f211b, [0, 0.528, 0.0], { r: [FLAT + 0.08, 0.1, 0], tubeSeg: 9, m: M.cloth });
  b.loft([[-0.055, 0.49, -0.115, 0.03, 0.018, 1.2], [-0.075, 0.43, -0.2, 0.036, 0.014, FLAT], [-0.09, 0.34, -0.222, 0.041, 0.011, FLAT], [-0.1, 0.27, -0.222, 0.044, 0.009, FLAT]], 0xa82a22, [0, 0, 0], { seg: 12, m: M.cloth }); for (const y of [0.3, 0.325]) b.box([0.09, 0.011, 0.028], WHITE, [-0.096, y, -0.222], { r: [0, 0, -0.12], m: M.cloth });
  // holster and pouches on the belt
  b.on('chest');
  b.box([0.05, 0.13, 0.075], 0x54301c, [0.24, -0.01, 0.02], { bevel: 0.018, m: M.leather }); b.box([0.045, 0.085, 0.1], 0x4a3a22, [-0.238, 0.02, -0.01], { bevel: 0.018, m: M.leather });
}

export const hunterModel = memo((key) => {
  const [teamHex, look] = key.split('|'), seed = Number(look), team = new THREE.Color(teamHex), [coat, pants] = COATS[seed % COATS.length];
  const b = new Rig();
  b.bone('hips', 'root', [0, HIP, 0]).bone('torso', 'hips', [0, 0.06, 0]).bone('chest', 'torso', [0, 0, 0]).bone('neckwear', 'chest', [0, 0, 0]).bone('carry', 'chest', [0, 0.68, 0.18]).bone('head', 'torso', [0, 0.55, 0]).bone('hat', 'head', [0, 0, 0]).bone('glasses', 'head', [0, 0, 0]);
  b.bone('aim', 'torso', [0, 0.46, 0]).bone('gun', 'aim', [0, 0, 0]);
  b.both((s) => {
    const side = s > 0 ? 'R' : 'L';
    b.bone(`arm${side}`, 'torso', [s * SHOULDER[0], SHOULDER[1], 0]).bone(`fore${side}`, `arm${side}`, [0, -UPPER, 0]);
    b.bone(`thigh${side}`, 'hips', [s * 0.11, -0.03, 0]).bone(`shin${side}`, `thigh${side}`, [0, -THIGH, 0]).bone(`foot${side}`, `shin${side}`, [0, -SHIN, 0]);
  });
  face(b, seed); clothes(b, coat, pants, team, seed);
  b.on('hat'); HATS[HAT_LIST[seed % HAT_LIST.length]](b); b.on('glasses'); GLASSES[GLASS_LIST[(seed + (seed >> 2)) % GLASS_LIST.length]]?.(b);
  b.both((s) => {
    const side = s > 0 ? 'R' : 'L';
    b.on(`fore${side}`).loft([[0, -0.165, 0, 0.07, 0.07, FLAT], [0, -0.175, 0, 0.078, 0.078, FLAT], [0, -0.2, 0, 0.078, 0.078, FLAT], [0, -0.21, 0, 0.06, 0.06, FLAT]], 0xcbb894, [0, 0, 0], { seg: 16, m: M.fur });
    b.on(`shin${side}`).loft([[0, -0.17, 0.006, 0.092, 0.092, FLAT], [0, -0.185, 0.006, 0.104, 0.104, FLAT], [0, -0.215, 0.006, 0.104, 0.104, FLAT], [0, -0.23, 0.006, 0.088, 0.088, FLAT]], 0xa98a62, [0, 0, 0], { seg: 16, m: M.fur });
    b.on(`foot${side}`); b.box([0.122, 0.026, 0.262], 0x17120f, [0, -0.047, -0.045], { bevel: 0.01, m: M.rubber }); b.box([0.13, 0.03, 0.09], 0x17120f, [0, -0.042, 0.05], { m: M.rubber });
    for (let i = 0; i < 4; i++) b.box([0.062, 0.007, 0.007], 0xc9a25a, [0, 0.062 - i * 0.008, -0.03 - i * 0.021], { r: [0, i % 2 ? 0.2 : -0.2, 0], m: M.cloth });
  });
  // what the left hand brings while reloading
  b.bone('mag', 'foreL', [0, -FORE - 0.03, -0.05]); b.box([0.032, 0.12, 0.06], 0x26282c, [0, -0.01, 0], { m: M.dark }); b.box([0.02, 0.02, 0.05], GOLD, [0, 0.055, 0], { m: M.gold });
  b.bone('shell', 'foreL', [0, -FORE - 0.02, -0.055]); for (const x of [-0.016, 0.016]) { b.tube(0.0135, 0.0135, 0.06, 0xb8201f, [x, 0, -0.01]); b.tube(0.0145, 0.0145, 0.018, GOLD, [x, 0, 0.024], { m: M.gold }); }
  return b.build();
});
