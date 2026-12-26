// Město: a small Czech town on a snowy afternoon. x grows to the east, z to the south.
// This file has the core (+-80 m, the whole map of v2) and puts the map together; the eight districts around it are in cityDistricts.js.
// Ring road at +-60, square in the middle, butcher's yard (shop) in the north-east,
// panel blocks in the south-west, construction site and park in the south-east.

import { WATER, districts, outerHeight, streets as roadsAround } from './cityDistricts.js';
import { gadgetsOf } from './gadgets.js';
import { createKit, heightGrid, smooth } from './kit.js';
import { createTown } from './town.js';
import { fitCore } from './shopkit.js';

const HALF = 256, CORE = 80;
const PI = Math.PI;
const SHOP = { x: 38, z: -38 };

// Road humps and small hills: [x, z, radiusX, radiusZ, height]
const BUMPS = [
  [-60, -26, 6, 5, 0.55], [-60, 30, 6, 5, 0.55], [60, 26, 6, 5, 0.55], [-30, 60, 5, 6, 0.55], [26, 60, 5, 6, 0.55], [-30, -60, 5, 6, 0.55],
  [41, 37, 11, 11, 2.4], [9, 23.5, 5, 4.5, 0.9],
];

function height(x, z) {
  let h = 0;
  for (const [bx, bz, rx, rz, a] of BUMPS) {
    const dx = (x - bx) / rx, dz = (z - bz) / rz;
    if (rx === rz && a > 1) { const d = Math.hypot(dx, dz); if (d < 1) h += a * smooth(1, 0.25, d) ; continue; }
    if (Math.abs(dx) < 1 && Math.abs(dz) < 1) {
      // A hump runs across the whole road and fades only along the driving direction and at the kerbs.
      h += a * (0.5 + 0.5 * Math.cos(PI * (rx < rz ? dx : dz))) * smooth(1, 0.7, Math.abs(rx < rz ? dz : dx));
    }
  }
  return h;
}

export function build() {
  const k = createKit({ half: HALF, seed: 1225, baseType: 'snow' });
  const heightAt = heightGrid(HALF, (x, z) => (Math.max(Math.abs(x), Math.abs(z)) <= CORE ? height(x, z) : outerHeight(x, z)), { core: CORE, step: 2 });
  k.setHeight(heightAt);
  const t = createTown(k), truck = { x: SHOP.x + 6, z: SHOP.z, yaw: -PI / 2 };

  const hunters = [[-6, 9.6], [-2, 9.8], [2, 9.8], [6, 9.6], [-8, 11.2], [-4, 11.4], [0, 11.4], [4, 11.4]].map(([x, z]) => ({ x: SHOP.x + x, z: SHOP.z + z, yaw: Math.atan2(x, z) })); // facing the shop and the truck
  const animals = [
    [-49, -35], [-36, -28], [-70, -44], [-70, -8], [-38, -8], [-50, 14], [-70, 36], [-39.5, 38], [-26, 36], [-16, 48], [-70, 70], [-24, 70],
    [9.5, 35], [22.7, 51], [10, 69], [34, 50], [50, 50], [46, 28], [70, 40], [70, 66], [-26, -52], [-4, 26],
  ].map(([x, z], i) => ({ x, z, yaw: Math.atan2(x, z) + (i % 3 - 1) * 0.4 }));
  const wildlife = [
    [-72, -70], [-45, -70], [-15, -70], [20, -70], [72, -70], [72, -20], [72, 10], [72, 52], [50, 70], [20, 70], [-10, 70], [-45, 70], [-72, 52],
    [-72, 14], [-72, -26], [-42, -26], [-9, -51], [14, -51], [-40, -1], [34, -2], [-28, 34], [36, 44], [48, 34], [30, 24], [14, 42], [0, -30],
  ].map(([x, z]) => ({ x, z }));

  k.keep.push(...hunters, ...animals, ...wildlife);
  for (const { p, to } of gadgetsOf('city', heightAt)) for (const q of [p, to ?? p]) if (Math.max(Math.abs(q[0]), Math.abs(q[2])) < CORE) k.keep.push({ x: q[0], z: q[2] });
  t.district('core', 'Náměstí', 0, 0, 100);
  t.ownShop({ ...SHOP, r: 9, yaw: PI, truck, hunters });

  ground(k);
  square(k);
  northWest(k);
  north(k);
  butcher(k);
  westAndEast(k);
  estate(k);
  construction(k);
  park(k);
  outskirts(k);
  streets(k);
  roadsAround(t, k);
  greenery(k);
  districts(t, k);

  return {
    id: 'city', half: HALF, heightAt, groundType: k.groundType, waterLevel: WATER, ...t.finish('city', { hunters, animals, wildlife }),
    colliders: k.colliders, props: k.props, paint: k.paint, baseType: 'snow',
    truck, shop: { ...SHOP, r: 9, yaw: PI },
    env: {
      sky: [0x3f68ae, 0xffc190], fog: [0xe8c3a6, 80, 340], sun: [-0.62, 0.5, 0.52], sunColor: 0xffcb92, sunI: 2.7,
      hemi: [0xc4d4f4, 0xa0949a, 1.6], ambientSound: 'city',
    },
  };
}

function ground(k) {
  const W = 0xd9dde2;
  // Pavements first, then the roads over them.
  const pave = [[-66, -66, 66, 66]];
  for (const r of pave) k.rect(...r, 'stone', { c: 0xb9b6b2, tex: 'slabs' });
  // Snowy yards inside the blocks
  for (const r of [[-54, -54, -5.5, -21.5], [5.5, -54, 54, -21.5], [-54, -11.5, -20, 6.5], [20, -10.5, 54, 6.5], [-54, 17.5, -13.5, 54], [-2.5, 17.5, 54, 54]]) k.rect(...r, 'snow');
  k.rect(-64, -64, 64, -56, 'asphalt'); k.rect(-64, 56, 64, 64, 'asphalt');
  k.rect(-64, -64, -56, 64, 'asphalt'); k.rect(56, -64, 64, 64, 'asphalt');
  k.rect(-56, 8, 56, 16, 'asphalt');
  k.rect(-12, 16, -4, 56, 'asphalt');
  k.rect(-56, -20.5, -20, -12.5, 'asphalt'); k.rect(20, -20.5, 56, -12.5, 'asphalt');
  k.rect(-20, -37, 20, 7, 'stone', { c: 0xa79c92, tex: 'cobble' });
  k.rect(-4, -56, 4, -37, 'stone', { c: 0x9c938b, tex: 'cobble' });
  // Centre lines
  for (const v of [-60, 60]) { k.dash(-54, v, 54, v); k.dash(v, -54, v, 54); }
  k.dash(-54, 12, 54, 12); k.dash(-8, 18, -8, 54); k.dash(-54, -16.5, -22, -16.5); k.dash(22, -16.5, 54, -16.5);
  // Edge lines
  for (const s of [-1, 1]) {
    for (const e of [56.3, 63.6]) { k.mark(-56, s * e - 0.07, 56, s * e + 0.07, W); k.mark(s * e - 0.07, -56, s * e + 0.07, 56, W); }
  }
  // Zebra crossings: [x, z, crossing runs along x?]
  for (const [x, z, along] of [[-60, 3, 1], [60, 3, 1], [-8, 19, 1], [0, 12, 0], [-24, 12, 0], [26, 12, 0], [0, -60, 0], [-60, -24.5, 1], [60, -24, 1], [18, 60, 0]]) {
    for (let i = -3; i <= 3; i++) if (along) k.mark(x + i * 1.1 - 0.28, z - 1.5, x + i * 1.1 + 0.28, z + 1.5); else k.mark(x - 1.5, z + i * 1.1 - 0.28, x + 1.5, z + i * 1.1 + 0.28);
  }
  // Warning stripes on the humps
  for (const [x, z, rx, rz, a] of BUMPS) if (a < 0.6) for (const s of [-1, 1]) for (let i = -3; i < 4; i += 2) {
    if (rx > rz) k.mark(x + i - 0.5, z + s * 2.6 - 0.3, x + i + 0.5, z + s * 2.6 + 0.3, 0xf0b429); else k.mark(x + s * 2.6 - 0.3, z + i - 0.5, x + s * 2.6 + 0.3, z + i + 0.5, 0xf0b429);
  }
}

function square(k) {
  const tx = -7, tz = -17;
  k.prop('xmasTree', tx, 0, tz, 0, { h: 15 });
  k.cylinder(tx, tz, 0, 9, 0.45, 'wood');
  k.circle(tx, tz, 4.6, 'snow');
  // Fountain with the town's duck
  k.prop('fountain', 9, 0, -17, 0);
  k.cylinder(9, -17, 0, 0.7, 3, 'stone'); k.cylinder(9, -17, 0.7, 2.4, 0.55, 'stone');
  const C = [0xc8372d, 0x2f7d4f, 0xe0a526, 0x2f6db0];
  [[-10, -27, 0], [-4, -27, 0], [3, -27, 0], [9, -27, 0], [-10, -6, 2], [-4, -6, 2], [3, -6, 2], [9, -6, 2]].forEach(([x, z, q], i) => k.stall(x, z, q, C[i % 4]));
  k.crate(12.4, -27, 1.1); k.crate(12.4, -28.4, 0.8); k.barrel(-13, -26.5, 0x7a4a2a); k.barrel(-13, -27.4, 0x7a4a2a); k.crate(-0.4, -5.6, 1);
  for (const [x, z, q] of [[-1, -13, 0], [-1, -21, 2], [14, -14, 1], [14, -20, 1]]) k.bench(x, z, q);
  // Light strings from the tree and across the square
  for (const [x, z] of [[-19, -36], [19, -36], [-19, 6], [19, 6]]) k.lamp(x, z, 0);
  const top = [tx, 13, tz];
  for (const p of [[-19, 5, -36], [19, 5, -36], [-19, 5, 6], [19, 5, 6]]) k.garland(top, p, 2.2);
  k.garland([-19, 5, -36], [-19, 5, 6], 1.6); k.garland([19, 5, -36], [19, 5, 6], 1.6);
  k.garland([-19, 5, 6], [19, 5, 6], 1.6);
}

function northWest(k) {
  // Church: nave, steep tower, scaffolding along the south wall up to the roof
  k.house(-51, -51, -35, -41, 7, 5.5, 'x', 0xefe3c8, { roofC: 0x8d4a3a, mat: 'church' });
  k.house(-35, -49.5, -28, -42.5, 17, 6, 'z', 0xf3e9d2, { roofC: 0x5b7f74, mat: 'church' });
  k.prop('clock', -31.5, 13, -42.45, PI); k.prop('clock', -27.95, 13, -46, -PI / 2);
  k.prop('cross', -31.5, 23, -46, 0);
  k.zigzag(-37, -37.7, 3, 3, 2.35, 5, 1.6, 'wood', 0xb98d55);
  k.box(-49, 4.55, -41, -44.5, 4.7, -39.2, 'wood', 0xb98d55); // scaffold deck
  k.box(-46.6, 6.85, -41, -40, 7.05, -37.7, 'wood', 0xb98d55);
  for (const x of [-48.9, -44.6]) { k.prop('pole', x, 0, -39.3, 0, { h: 4.6, r: 0.07, c: 0x9aa3ad }); k.cylinder(x, -39.3, 0, 4.6, 0.07, 'metal'); }
  // Houses on the west side of the square
  k.house(-30, -36, -21, -29, 6.4, 3.4, 'x', 0xe8b04a, { roofC: 0xb0583c });
  k.house(-30, -29, -21, -21.5, 9.6, 3, 'x', 0x86b7a4, { roofC: 0x9b4a35 });
  k.chimney(-27, -31, 7.5, 10.3); k.chimney(-24, -26.5, 11, 13);
  k.sign(-20.92, 3.35, -32.5, 3, 5, 0.75, 'CUKRÁRNA U ZAJÍCE', '#7a2d4e');
  k.sign(-20.92, 3.35, -25, 3, 5, 0.75, 'LÉKÁRNA', '#1f6b45');
  // Churchyard
  k.wall(-54, -22, -44, -22, 1.2, 'stone', 0xb7aea2, 0.2, { top: ['plain', 0xf4f8ff] });
  k.wall(-38, -22, -30, -22, 1.2, 'stone', 0xb7aea2, 0.2, { top: ['plain', 0xf4f8ff] });
  k.wall(-54, -52, -54, -22, 1.2, 'stone', 0xb7aea2, 0.2, { top: ['plain', 0xf4f8ff] });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) k.box(-51.4 + i * 2.6, 0, -27.2 + j * 2.4, -50.5 + i * 2.6, 0.95, -27 + j * 2.4, 'stone', 0x9a9a9a, { top: ['plain', 0xf4f8ff] });
}

function north(k) {
  k.house(-20, -47.5, -13, -38, 6.4, 3.2, 'z', 0xd9775a, {}); k.house(-13, -47.5, -5, -38, 9.6, 3.2, 'z', 0xf1dca7, { roofC: 0xa14e38 });
  k.house(5, -47.5, 12, -38, 9.6, 0, 'z', 0x9cc0d8); k.house(12, -47.5, 20, -38, 6.4, 3.4, 'z', 0xe9c46a, { roofC: 0x9b4a35 });
  k.sign(-9, 3.35, -37.92, 2, 6, 0.75, 'HOSPODA U KACHNY', '#3b2a1a', '#ffd86b');
  k.sign(-16.5, 3.35, -37.92, 2, 5, 0.7, 'KNIHY A MAPY', '#23456b'); k.sign(8.5, 3.35, -37.92, 2, 5, 0.75, 'ŘEZNICTVÍ', '#9b1c1c'); k.sign(16, 3.35, -37.92, 2, 5, 0.75, 'KVĚTINY', '#3f7d3a');
  // Bridge between roofs over the street, reached from the back stairs
  k.box(-5, 9.6, -44, 5, 9.85, -42.4, 'wood', 0xa87a48);
  k.zigzag(5.2, -47.6, 1, 4, 2.4, 5, 1.5, 'metal', 0x7f8b97);
  k.box(3.7, 9.4, -47.6, 5, 9.6, -44, 'metal', 0x7f8b97, { top: ['plain', 0xb9bec6] }); // walkway from the stairs to the bridge
  k.chimney(8.5, -45.6, 9.6, 11.2); k.chimney(-15, -44, 8, 10.4);
  k.box(6.4, 9.6, -41.6, 9, 10.9, -39.6, 'metal', 0xb9c0c8, { top: ['plain', 0xf4f8ff] });
  k.garland([-5, 6, -40], [5, 6, -40], 0.8); k.garland([-5, 6, -46], [5, 6, -46], 0.8);
  k.dumpster(-11, -49, 0, 0x2f7d4f); k.dumpster(-14, -49, 0, 0x2f7d4f); k.crate(-18, -49.2, 1.2); k.crate(-16.7, -49.2, 0.9);
  k.wall(-20, -53.7, -5.5, -53.7, 2, 'brick', 0xb87058, 0.15, { top: ['plain', 0xf4f8ff] });
  k.box(-22.5, 0, -45, -20, 0.5, -42, 'wood', 0xa87a48);
}

function butcher(k) {
  const { x, z } = SHOP, B = 0xa9624c, snow = { top: ['plain', 0xf4f8ff] };
  k.rect(23, -53, 55, -21, 'asphalt', { c: 0x6b6a6c }); k.rect(32, -23, 45, -20, 'asphalt', { c: 0x6b6a6c }); k.rect(54, -44, 57, -32, 'asphalt', { c: 0x6b6a6c });
  // Main hall on the north side with a flat, reachable roof
  k.house(28, -54, 50, -48.5, 4.8, 0, 'x', 0xf0e6da, { mat: 'plaster', roofC: 0x8a8f98 });
  k.sign(39, 4.1, -48.42, 2, 13, 1.35, 'VÝKUPNA ZVĚŘINY', '#8c1d18', '#fff2cf');
  k.prop('gate', 34, 0, -48.44, PI, { w: 4, h: 3 }); k.prop('gate', 44, 0, -48.44, PI, { w: 4, h: 3 });
  fitCore(k, 39, 0, -48.44, 0, { duck: [5.35, -0.3], joke: 'TREFILI JSTE VRATA? 50 Kč', hatches: [0], boards: [-2.25, 2.25], size: [1.2, 1.6] });
  // Yard walls; openings to the south (32..45) and to the east (-44..-32)
  k.wall(23, -53, 23, -21.5, 2.4, 'brick', B, 0.2, snow); k.wall(23, -53, 28, -53, 2.4, 'brick', B, 0.2, snow); k.wall(50, -53, 54, -53, 2.4, 'brick', B, 0.2, snow);
  k.wall(23, -21.5, 32, -21.5, 2.4, 'brick', B, 0.2, snow); k.wall(45, -21.5, 54, -21.5, 2.4, 'brick', B, 0.2, snow);
  k.wall(54, -53, 54, -44, 2.4, 'brick', B, 0.2, snow); k.wall(54, -32, 54, -21.5, 2.4, 'brick', B, 0.2, snow);
  // Shredder at the west wall, facing the sell zone
  k.prop('shredder', 26.2, 0, -38, -PI / 2); k.local(26.2, -38, 3, -1.8, 0, -1.4, 1.8, 2.3, 1.4, 'metal');
  k.container(51.5, -25, 0, 0x2f6db0); k.container(26, -25, 0, 0xc8642d); k.crate(26, -29.2, 1.3); k.crate(24.5, -29.4, 0.9);
  k.barrel(24.2, -43, 0x3b6ea8); k.barrel(24.2, -44, 0xb03a2e); k.barrel(25, -43.6, 0x3b6ea8);
  k.ramp(50.4, 0, -48.4, 53.6, 2.4, -45, 'z-', 'wood', 0xa87a48); k.box(50.4, 0, -51.6, 53.6, 2.4, -48.4, 'wood', 0xa87a48, snow); k.box(50.4, 2.4, -51.6, 53.6, 3.6, -50.4, 'crate', 0xc9935a, snow);
  k.garland([28.5, 4.6, -48.3], [49.5, 4.6, -48.3], 0.4);
  k.lamp(31, -22.6, 2); k.lamp(46, -22.6, 2);
}

function westAndEast(k) {
  // West: row facing the square with a covered passage, pub yard, garden houses
  k.house(-29, -11, -20.5, -4.5, 9.6, 3, 'x', 0xc96f6f, { roofC: 0x8f4632 }); k.house(-29, -0.5, -20.5, 6, 6.4, 3.4, 'x', 0xf0d58c);
  k.box(-28, 3.4, -4.5, -21.5, 6.4, -0.5, 'plaster', 0xe5cfa8, { top: ['plain', 0xf4f8ff] });
  k.sign(-20.42, 3.35, -7.7, 3, 4.6, 0.7, 'PEKAŘSTVÍ', '#8a5a1e'); k.sign(-20.42, 3.35, 2.8, 3, 4.6, 0.7, 'HODINÁŘSTVÍ', '#2d3a4f');
  k.house(-54, -11, -46, -3, 6.4, 3.2, 'z', 0xa9c48b); k.house(-54, -3, -46, 6, 6.4, 0, 'z', 0xd8b7a0);
  k.zigzag(-45.8, -9.5, 0, 3, 2.27, 4.6, 1.5, 'metal', 0x7f8b97, 0);
  k.box(-46, 6.6, -9.5, -45.8, 6.81, -3, 'metal', 0x7f8b97, snowTop());
  k.box(-41, 0, 1.5, -34, 2.8, 6, 'wood', 0x9a6f45, { top: ['plain', 0xf4f8ff] }); k.crate(-33.2, 4.6, 1.3); k.crate(-33.2, 3.2, 0.9);
  k.sign(-37.5, 2.2, 1.44, 0, 5, 0.6, 'PIVNÍ ZAHRÁDKA', '#25522f');
  k.barrel(-42, 5.2, 0x7a4a2a); k.barrel(-42, 4.3, 0x7a4a2a); k.dumpster(-30.3, -9.5, 1, 0x2f6db0);
  k.wall(-45, 6.3, -41, 6.3, 1.8, 'brick', 0xb87058, 0.15, snowTop());

  // East: town hall with an arcade, supermarket with a flat roof
  k.house(25, -10, 32, 6, 6.4, 3.6, 'z', 0xf3e2b3, { roofC: 0x8f4632 });
  k.box(20.5, 3.4, -10, 25, 6.4, 6, 'plaster', 0xf3e2b3, { top: ['plain', 0xf4f8ff] });
  for (let i = 0; i < 6; i++) k.box(20.5, 0, -10 + i * 3.08, 21.1, 3.4, -9.4 + i * 3.08, 'plaster', 0xe6d29a);
  k.sign(20.42, 5, -2, 1, 7, 1, 'RADNICE', '#5a1f1f', '#ffe7a8');
  k.garland([20.4, 6.4, -10], [20.4, 6.4, 6], 0.5);
  k.house(37, -7, 54, 6, 4.8, 0, 'x', 0xe9ebe6, { mat: 'plaster' });
  k.sign(45.5, 3.9, 6.08, 2, 11, 1.3, 'POTRAVINY U JELENA', '#1f6b2e', '#ffffff'); k.sign(54.08, 3.9, 0, 3, 8, 1.2, 'POTRAVINY', '#1f6b2e', '#ffffff');
  k.prop('shopfront', 45.5, 0, 6.05, PI, { w: 12, h: 2.8 });
  k.box(41, 4.8, -4, 44, 6.2, -1, 'metal', 0xb9c0c8, snowTop()); k.box(48, 4.8, 0, 50, 6, 3, 'metal', 0xb9c0c8, snowTop());
  k.container(35, -5.5, 0, 0xb03a2e); k.crate(35, -1.4, 1.2); k.crate(34.4, 0.1, 0.7);
  k.dumpster(39, -8.2, 0, 0x2f7d4f); k.dumpster(42, -8.2, 0, 0xe0a526);
  k.box(46, 0, -9.5, 53, 1.1, -7, 'concrete', 0xb5b5b5, snowTop()); k.ramp(42.9, 0, -9.5, 46, 1.1, -7, 'x+', 'concrete', 0xb5b5b5);
  k.box(51, 1.1, -9.2, 52.6, 2.4, -7.2, 'crate', 0xc9935a, snowTop()); k.box(52.6, 1.1, -9.2, 53.6, 3.6, -7.2, 'crate', 0xb9834a, snowTop());
  k.fence(33, 6.3, 36.8, 6.3, 1.4);
}

const snowTop = () => ({ top: ['plain', 0xf4f8ff] });

function estate(k) {
  // Panel blocks; the tall one has an outside staircase, the next roof is one brave jump away
  k.house(-53, 22, -42, 52, 14, 0, 'z', 0xe7cf9d, { mat: 'panel' });
  k.house(-37, 43, -17, 53, 11.2, 0, 'x', 0x9fc3cf, { mat: 'panel' });
  k.zigzag(-41.8, 24, 0, 5, 2.8, 4.6, 1.5, 'concrete', 0xb7b5b2);
  for (const [x, z] of [[-50, 28], [-46, 44]]) k.box(x - 1.5, 14, z - 1.5, x + 1.5, 16.4, z + 1.5, 'plaster', 0xd8d4cc, snowTop());
  k.box(-29, 11.2, 46, -26, 13.6, 49, 'plaster', 0xd8d4cc, snowTop());
  k.box(-16.8, 0, 44, -14, 1.2, 46, 'concrete', 0xb5b5b5, snowTop());
  for (let i = 0; i < 4; i++) k.prop('door', -41.95, 0, 34 + i * 5, -PI / 2, { c: [0xb03a2e, 0x2f6db0, 0x2f7d4f, 0xe0a526][i] });
  for (const x of [-32, -22]) k.prop('door', x, 0, 42.95, 0, { c: 0x2f6db0 });
  k.sign(-41.92, 12.4, 41, 3, 3.6, 1.4, 'BLOK 7', '#ffffff', '#b03a2e'); k.sign(-27, 9.7, 42.92, 0, 3.6, 1.4, 'BLOK 8', '#ffffff', '#2f6db0');
  // Car park
  k.rect(-37, 16, -14, 31, 'asphalt', { c: 0x77787c });
  for (let i = 0; i < 8; i++) for (const z of [18, 26]) k.mark(-36.5 + i * 3, z, -36.38 + i * 3, z + 4.6);
  const C = [0xb7372f, 0x2f62a3, 0xd9d9d9, 0x2f6b4d, 0xd8a12a, 0x4a4f57, 0x8c5a9e];
  [[0, 0], [1, 0], [3, 0], [6, 0], [0, 1], [2, 1], [3, 1], [5, 1]].forEach(([i, r], n) => k.car(-35 + i * 3, r ? 28.4 : 20.4, r ? 0 : 2, C[n % 7], n === 3));
  // Playground
  k.rect(-37, 32.5, -15, 41.5, 'sand', { c: 0xcbb894 });
  k.prop('slide', -33, 0, 35.5, 0); k.box(-33.9, 0, 34, -32.1, 1.5, 35.5, 'wood', 0xc8372d); k.ramp(-33.5, 0, 35.5, -32.5, 1.5, 38.6, 'z-', 'metal', 0xe0a526);
  k.prop('swing', -25, 0, 37, 0); for (const x of [-27, -23]) k.cylinder(x, 37, 0, 2.3, 0.08, 'metal');
  k.prop('snowman', -19, 0, 35, 0.5); k.cylinder(-19, 35, 0, 1.7, 0.5, 'snow');
  k.box(-22, 0, 38.5, -18.6, 0.3, 41, 'wood', 0xa87a48, { top: ['plain', 0xdcc9a0] });
  k.bench(-29, 41, 2); k.bench(-20.5, 32.8, 0);
}

function construction(k) {
  const x0 = 3, x1 = 21, z0 = 30, z1 = 48, C = 0xb9b7b1, S = 0xc9cacc;
  k.rect(-3, 17, 25.5, 54, 'dirt', { c: 0x8f7a63 });
  const top = ['plain', S];
  // Slabs with stair holes
  k.slab(x0, z0, x1, z1, 2.8, 3.05, [5, 37, 7.5, 44.5], 'concrete', C, { top });
  k.slab(x0, z0, x1, z1, 5.8, 6.05, [16.5, 33, 19, 40.5], 'concrete', C, { top });
  k.box(x0, 8.8, z0, x1, 9.05, 37, 'concrete', C, { top: ['plain', 0xf4f8ff] });
  k.ramp(5, 0, 37, 7.5, 3.05, 44.5, 'z-', 'concrete', C); k.ramp(16.5, 3.05, 33, 19, 6.05, 40.5, 'z+', 'concrete', C); k.ramp(5, 6.05, 37, 7.5, 9.05, 44.5, 'z-', 'concrete', C);
  for (let f = 0; f < 3; f++) for (const x of [3, 11.6, 20.5]) for (const z of [30, 38.6, 47.5]) {
    if (f === 2 && z > 37) { k.box(x, 6.05, z, x + 0.5, 7.2, z + 0.5, 'concrete', C); continue; }
    k.box(x, f * 3 + (f ? 0.05 : 0), z, x + 0.5, f * 3 + 2.8, z + 0.5, 'concrete', C);
  }
  // Unfinished walls: cover and wallruns
  k.box(12.1, 0, 47.6, 20.5, 2.8, 47.9, 'brick', 0xc27a5c); k.box(20.6, 0, 38.9, 20.9, 2.8, 47.5, 'brick', 0xc27a5c); k.box(3.5, 3.05, 30.1, 11.6, 5.8, 30.4, 'brick', 0xc27a5c);
  k.box(3.1, 3.05, 39.1, 3.4, 5.8, 47.5, 'brick', 0xc27a5c); k.box(12, 6.05, 47.6, 20.5, 7.4, 47.9, 'brick', 0xc27a5c); k.box(11.7, 0, 34, 12, 2.8, 38.6, 'brick', 0xc27a5c);
  // Jump ramp for the truck, dirt pile, materials, crane
  k.container(22.6, 26, 0, 0xe0a526); k.container(-0.6, 49.6, 0, 0x2f6db0); k.container(-0.6, 49.6, 0, 0xc8642d, 2.6);
  k.crate(0.8, 40, 1.3); k.crate(0.8, 41.6, 1); k.crate(9.5, 52, 1.4); k.crate(11.2, 52, 1);
  k.box(15, 0, 50.6, 19, 1, 52, 'brick', 0xc27a5c, snowTop()); k.box(-1.8, 0, 33, 0.4, 0.8, 37, 'wood', 0xb98d55, snowTop());
  k.prop('mixer', 0, 0, 29, 0.6); k.cylinder(0, 29, 0, 1.3, 0.6, 'metal');
  k.prop('crane', 23.6, 0, 42, 0, { h: 24 }); k.box(22.6, 0, 41, 24.6, 1, 43, 'concrete', C, snowTop()); for (const a of [-0.45, 0.45]) for (const b of [-0.45, 0.45]) k.solid(23.6 + a - 0.07, 1, 42 + b - 0.07, 23.6 + a + 0.07, 24, 42 + b + 0.07, 'metal');
  k.solid(22.85, 24, 41.25, 24.35, 25.8, 42.75, 'metal');
  // Hoarding with openings on the west (18..27) and east side
  const H = { top: ['plain', 0xf4f8ff] };
  k.wall(-3, 28.5, -3, 54, 2.2, 'wood', 0x4f86b8, 0.08, H); k.wall(-3, 54, 14, 54, 2.2, 'wood', 0x4f86b8, 0.08, H); k.wall(4, 17, 25, 17, 2.2, 'wood', 0x4f86b8, 0.08, H);
  k.sign(14, 1.3, 16.88, 0, 8, 1, 'STAVBA – VSTUP ZAKÁZÁN', '#f0b429', '#1c1c1c'); k.sign(-3.12, 1.3, 40, 1, 7, 1, 'STAVÍ KACHNA & SYN', '#ffffff', '#23456b');
}

function park(k) {
  k.path([[25, 22], [33, 24], [41, 23], [52, 26]], 4.4, 'dirt', { c: 0xa8967c, soft: 0.5 });
  k.path([[41, 23], [30, 33], [31, 45], [40, 51], [51, 46], [52, 26]], 3.4, 'dirt', { c: 0xa8967c, soft: 0.5 });
  k.path([[41, 51], [41, 37]], 2.4, 'dirt', { c: 0xa8967c, soft: 0.5 });
  const y = 2.4;
  // Bandstand on the hill with the golden duck on its roof
  k.cylinder(41, 37, y - 0.6, y + 0.25, 3.2, 'stone'); k.prop('gazebo', 41, y - 0.6, 37, 0);
  for (let i = 0; i < 6; i++) k.cylinder(41 + Math.cos(i * PI / 3) * 2.8, 37 + Math.sin(i * PI / 3) * 2.8, y + 0.25, y + 2.9, 0.12, 'wood');
  k.cylinder(41, 37, y + 2.9, y + 3.25, 3.4, 'wood'); k.cylinder(41, 37, y + 3.25, y + 5.2, 0.8, 'metal');
  for (const [x, z, q] of [[33, 26.5, 0], [48, 28, 0], [34, 41, 3], [48, 42, 1]]) k.bench(x, z, q);
  k.sign(27.5, 2.1, 19, 0, 3, 0.8, 'MĚSTSKÝ PARK', '#25522f'); k.prop('pole', 26.3, 0, 19.1, 0, { h: 2.5, r: 0.06, c: 0x5a4632 }); k.prop('pole', 28.7, 0, 19.1, 0, { h: 2.5, r: 0.06, c: 0x5a4632 });
  k.cylinder(26.3, 19.1, 0, 2.5, 0.06, 'wood'); k.cylinder(28.7, 19.1, 0, 2.5, 0.06, 'wood');
}

function outskirts(k) {
  // Railway with goods wagons along the south edge
  k.rect(-80, 71.2, 80, 76.8, 'dirt', { c: 0x86807a });
  k.prop('rails', 0, 0, 74, 0, { len: 160 });
  const W = [0x8a4b38, 0x4d6b57, 0x5c6670, 0x9c7a3a];
  [-62, -50, -30, 2, 14, 40, 52].forEach((x, i) => k.wagon(x, 74, 1, W[i % 4]));
  // Garages
  for (const [x, z, n, d] of [[-52, -78, 8, 1], [12, -78, 6, 1]]) {
    k.box(x, 0, z, x + n * 3.4, 2.7, z + 5.4, 'plaster', 0xc9c2b6, snowTop());
    for (let i = 0; i < n; i++) k.prop('gate', x + 1.7 + i * 3.4, 0, z + 5.44, PI * d, { w: 2.7, h: 2.2, c: [0x5a7d9a, 0x8a4b38, 0x4d6b57, 0x9c8a5a][i % 4] });
  }
  k.crate(-24, -76, 1.3); k.crate(33.4, -75, 1.3); k.dumpster(-55, -76, 1, 0x2f7d4f);
  // Allotments in the west
  for (const [z, c] of [[-52, 0x8fae7a], [-18, 0xc98d5a], [22, 0x7a9cb5], [46, 0xc6b15a]]) {
    k.house(-78, z, -73, z + 4.4, 2.6, 1.7, 'z', c, { mat: 'wood', roofC: 0x6d5a4c });
    k.fence(-79.5, z - 5, -68, z - 5); k.fence(-68, z - 5, -68, z + 1); k.crate(-72, z + 3.6, 0.9);
  }
  // East: tree sale, kiosk, billboards
  k.house(71, -8, 77, -3, 2.8, 0, 'x', 0xd8c06a, { mat: 'plaster' }); k.sign(70.92, 2.2, -5.5, 1, 4, 0.7, 'STROMKY', '#25522f');
  k.fence(69, -2, 69, 2); k.fence(69, 10, 69, 14); k.fence(69, 14, 79.5, 14); k.keep.push({ x: 71, z: 5 }, { x: 72, z: 7 }, { x: 74, z: 6 });
  for (const [z, t, b] of [[-52, 'VESELÉ VÁNOCE', '#a32020'], [30, 'KACHNOMOBIL – VEZE VŠECHNO', '#23456b']]) {
    k.sign(72, 4.3, z, 1, 9, 3, t, b, '#fff4d8', { thick: 0.3, border: true }); k.solid(71.85, 2.8, z - 4.5, 72.15, 5.8, z + 4.5, 'wood');
    for (const d of [-3, 3]) { k.prop('pole', 72.25, 0, z + d, 0, { h: 5.6, r: 0.14, c: 0x59616b }); k.cylinder(72.25, z + d, 0, 5.6, 0.14, 'metal'); }
  }
  // The old edge of the town: a concrete fence with gaps where roads, rails and paths lead out
  const G = { n: [[-10.6, 2.6], [8, 11], [45.4, 58.6], [-66, -62]], s: [[-15.6, -2.4], [-60, -56], [26, 30], [60, 64]], w: [[-7.6, 5.6], [53.4, 66.6], [70.4, 77.6], [-42, -38], [32, 36], [-70, -66]], e: [[-23.2, -9.8], [51.8, 65.2], [70.4, 77.6], [-62, -58], [20, 24], [38, 42]] };
  for (const [side, gaps] of Object.entries(G)) {
    let from = -CORE;
    for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0]).concat([[CORE, CORE]])) {
      const o = side === 'n' || side === 'w' ? -CORE - 0.4 : CORE;
      if (side === 'n' || side === 's') k.box(from, 0, o, a, 3, o + 0.4, 'fencePanel', 0xb4b2ad, { ...snowTop(), tag: 'stone' }); else k.box(o, 0, from, o + 0.4, 3, a, 'fencePanel', 0xb4b2ad, { ...snowTop(), tag: 'stone' });
      from = b;
    }
  }
}

function streets(k) {
  for (const v of [-44, -8, 30]) { k.lamp(-55, v, 1); k.lamp(55, v === -44 ? -29 : v, 3); }
  for (const v of [-44, -18, 14, 40]) { k.lamp(v, -55, 0); k.lamp(v, 55, 2); }
  for (const v of [-44, -16, 34, 50]) k.lamp(v, 7.3, 2);
  k.lamp(-12.7, 34, 3); k.lamp(-3.3, 26, 1); k.lamp(-40, -21.2, 2); k.lamp(-24, -21.1, 2);
  // Bus stop
  const x = 10, z = -67.5;
  k.prop('busStop', x, 0, z, PI);
  k.solid(x - 2.6, 2.4, z - 0.8, x + 2.6, 2.55, z + 0.9, 'metal'); k.solid(x - 2.5, 0, z - 0.75, x + 2.5, 2.4, z - 0.65, 'glass'); k.solid(x - 2.5, 0, z - 0.65, x - 2.4, 2.4, z + 0.5, 'glass'); k.solid(x - 1.6, 0, z - 0.6, x + 1.6, 0.48, z - 0.15, 'wood');
  k.sign(x, 2.95, z + 0.9, 2, 3.4, 0.6, 'ZASTÁVKA NÁMĚSTÍ', '#e7e7e7', '#a32020');
  // Parked cars at the kerbs outside the ring
  for (const [a, b, q, c, v] of [[-25, -68.2, 1, 0x2f62a3], [-16, -68.2, 1, 0xd8a12a], [42, -68.2, 1, 0xd9d9d9, 1], [68, -30, 0, 0xb7372f], [68, 22, 0, 0x4a4f57], [-68.2, 6, 0, 0x2f6b4d], [28, 68.2, 1, 0xb7372f], [-18, 68.2, 1, 0xd9d9d9], [-36, -10, 1, 0x8c5a9e]]) k.car(a, b, q, c, v);
}

function greenery(k) {
  const clear = (r) => (x, z) => { const t = k.groundType(x, z); return t === 'snow' && k.groundType(x + 1.4, z) === 'snow' && k.groundType(x - 1.4, z) === 'snow' && k.groundType(x, z + 1.4) === 'snow' && k.groundType(x, z - 1.4) === 'snow' && k.free(x, z, r); };
  const tree = (list) => (x, z) => k.tree(k.pick(list), x, z, k.range(0.85, 1.35));
  // Strips behind the ring, park, churchyard, gardens
  const strips = [[-79, -79, 79, -66], [-79, -66, -66, 70], [66, -66, 79, 70], [-79, 66, 79, 71]];
  for (const s of strips) { k.scatter(60, s, clear(1.6), tree(['fir', 'fir', 'bare'])); }
  k.scatter(60, [27, 19, 54, 54], clear(1.7), tree(['bare', 'bare', 'fir']));
  k.scatter(16, [-53, -39, -31, -23], clear(1.6), tree(['bare']));
  k.scatter(14, [70, -1, 79, 13], clear(0.9), (x, z) => k.tree('fir', x, z, 0.5));
  k.scatter(12, [-45, -10, -30, 1], clear(1.6), tree(['bare', 'fir']));
  const bush = (kind) => (x, z) => k.bush(x, z, k.range(0.8, 1.35), kind);
  for (const s of strips) k.scatter(95, s, clear(0.7), bush('snowBush'));
  k.scatter(150, [27, 19, 54, 54], clear(0.6), bush('snowBush'));
  k.scatter(60, [-53, -40, -31, -23], clear(0.6), bush('snowBush'));
  k.scatter(60, [-45, -10, -30, 6], clear(0.6), bush('snowBush'));
  k.scatter(70, [-54, 17.5, -13.5, 54], clear(0.6), bush('snowBush'));
  // Hedges along the estate and the park
  for (let z = 19; z < 54; z += 1.3) if (z < 23 || z > 29) k.bush(54.2, z, 1.05, 'hedge');
  for (let x = 28; x < 54; x += 1.3) if (x < 39 || x > 43) k.bush(x, 54.2, 1.05, 'hedge');
  for (let x = -37; x < -15; x += 1.3) if (Math.abs(x + 26) > 2) k.bush(x, 31.8, 0.85, 'hedge');
  for (let z = 19; z < 53; z += 1.3) k.bush(-54.3, z, 0.85, 'hedge');
  k.scatter(500, [-79, -79, 79, 70], (x, z) => k.groundType(x, z) === 'snow' && k.free(x, z, 0.3), (x, z) => k.bush(x, z, k.range(0.7, 1.3), 'dryGrass'));
}
