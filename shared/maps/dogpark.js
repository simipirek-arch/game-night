// Psí park: a city park for giant dogs on a late autumn afternoon. x grows to the east, z to the south.
// Dog monument in the middle with the avenue running under its belly, hedge maze in the north-west, agility course in the south-west,
// kennel village in the east, pond in the south-east, shop in the north-east. That is the core (+-80 m, the whole map of v2).
// Around it, between the ring R1 (+-150), the outer ring R2 (about +-226) and the hedges of the edge: vets' street (north), fair (north-east),
// allotments (east), lake with a beach (south-east), agility arena (south), hill of bones with a dig (south-west), scrapyard (west), dog hotel with a big maze (north-west).

import { createScenery, hills, level } from './coast.js';
import { gadgetsOf } from './gadgets.js';
import { createKit, heightGrid, smooth, lerp } from './kit.js';
import { createParts, curve3, flatten, roadField } from './parts.js';
import { createTown } from './town.js';
import { fitCore } from './shopkit.js';

const HALF = 256, CORE = 80, PI = Math.PI, G = 0.6, WATER = 0;
const SHOP = { x: 57, z: -53 };
const POND = { x: 31, z: 35, rx: 14, rz: 9 };
const at = (list) => list.map(([x, z]) => [x, z, G]);
const LOOP = curve3(at([[43, -43], [56, -31], [60, -8], [57, 16], [62, 38], [50, 57], [22, 60], [-8, 64], [-36, 58], [-57, 50], [-62, 24], [-58, 0], [-62, -24], [-52, -48], [-24, -56], [4, -52], [25, -53]]), true);
const AVENUE = curve3(at([[2, -52], [0, -34], [0, -14], [0, 12], [2, 30], [6, 46], [7, 61]]), false);
const CROSS = curve3(at([[-58, 1], [-36, 2], [-18, 8], [0, 14], [22, 10], [40, 3], [59, -2]]), false);
const ROADS = [LOOP, AVENUE, CROSS]; // of the core

// --- the wider park ---
const R1 = curve3(at([[-110, -149], [-60, -150], [3, -150], [60, -150], [110, -149], [140, -140], [149, -110], [150, -60], [150, 0], [150, 60], [149, 110], [140, 140], [110, 149], [60, 150], [0, 150], [-60, 150], [-110, 149], [-140, 140], [-149, 110], [-150, 60], [-150, 0], [-150, -60], [-149, -110], [-140, -140]]), true, 4);
const R2 = curve3(at([[-110, -228], [-40, -231], [30, -228], [100, -231], [170, -228], [213, -216], [228, -170], [223, -100], [229, -30], [222, 40], [226, 105], [230, 170], [228, 214], [212, 230], [170, 231], [110, 226], [50, 221], [-20, 227], [-90, 221], [-150, 227], [-206, 221], [-226, 180], [-220, 110], [-227, 40], [-220, -30], [-227, -90], [-224, -160], [-220, -208], [-204, -222], [-160, -226]]), true, 4);
const straight = (...pts) => pts.map(([x, z, y = G]) => [x, z, y]);
const WAYS = [
  R1, R2, straight([2, -52], [3, -90], [3, -229]), straight([-48, -51], [-48, -150]), straight([59, -2], [90, -2], [224, -2]), straight([56, -31], [90, -32], [150, -32]),
  straight([8, 60], [14, 68], [14, 72], [9, 81], [8.5, 90], [8.5, 224]), straight([42, 58], [42, 150]), straight([-32, 58], [-32, 150]), straight([-58, 0], [-90, 0], [-224, 0]),
  straight([-112, -149], [-112, -228]), straight([100, -149], [100, -231]), straight([150, -90], [223, -90]), straight([149, 105], [226, 105]), straight([110, 149], [110, 226]),
  straight([-60, 150], [-60, 223]), straight([-149, 105], [-220, 105]), straight([-150, -90], [-226, -90]),
  curve3([[-149, 112, G], [-156, 128, 1.4], [-168, 146, 4.2], [-190, 156, 6.2], [-210, 168, 7.8], [-215, 186, 7.8], [-206, 204, 6.4], [-182, 211, 4.6], [-160, 216, 2.2], [-152, 226, G]], false, 5), // over the hill of bones
];
const LAKE = { x: 188, z: 190, rx: 33, rz: 32 };
// Hills: [x, z, radius, height, flat part]
const HILLS = [[-184, 184, 50, 9, 0.42], [112, -112, 20, 3.4], [-106, 118, 25, 2.6, 0.6], [-122, 120, 26, 3, 0.7], [100, 24, 14, 2.4], [-112, -100, 16, 2.6], [30, 112, 15, 2.2], [126, 40, 12, 1.6], [-196, -140, 14, 2.2], [240, -60, 26, 4], [-242, 60, 26, 4], [60, 243, 28, 4], [-60, -246, 24, 3.4], [128, 206, 13, 2]];
// Level ground under houses, yards and lots: [x0, z0, x1, z1, y, blend]
const PADS = [
  [-66, -222, 66, -116, G], [-84, -112, -28, -86, G, 6], [12, -110, 66, -86, G, 6], [-216, -212, -112, -154, G], [-146, -146, -122, -112, G], [-100, -146, -74, -116, G], [68, -146, 92, -116, G],
  [108, -224, 214, -158, G], [156, -160, 216, -98, G], [117, -92, 146, -68, G], [86, -60, 146, -8, G, 6], [86, 42, 118, 100, G, 6], [156, -84, 216, 98, G], [117, 58, 146, 86, G],
  [74, 116, 100, 146, G], [104, 88, 144, 134, G, 6], [172, 116, 220, 154, G, 6], [-92, 116, -68, 146, G], [-64, 86, -36, 146, G, 6], [-24, 86, 4, 146, G, 6], [48, 86, 72, 146, G, 6], [-54, 156, 104, 216, G],
  [-146, 68, -117, 92, G, 6], [-140, 103, -99, 137, 0.5, 3.5], [-201, 171, -167, 197, 9, 9], [-216, -84, -156, -8, G], [-216, 8, -156, 98, G], [-146, -84, -117, -60, G], [-114, -84, -86, -8, G, 6], [-146, 8, -86, 60, G, 6],
  [122, 12, 146, 32, G, 6], [-140, 156, -118, 174, 0.95, 6], [-90, 196, -74, 210, 0.9, 6], [-218, -134, -189, -118, G, 5], [-136, -224, -120, -210, G, 5], [-106, -188, -88, -170, G, 6],
];

const FLAT = [[SHOP.x, SHOP.z, 17, 6, G], [0, 0, 26, 5, G], [-34, 29, 25, 5, G], [-36, -28, 21, 4, G], [38, -20, 19, 5, G], [38, 14, 9, 5, G], [-16, -69, 11, 5, G], [68, 8, 6, 4, G]];
const HUMPS = [[-60, 12, 0.7], [58.5, 4, 0.6], [61, 31, 0.6]]; // jumps on the straights running north to south

let field;
/** The hills of the core run out into the wider park. */
function land(x, z) {
  let h = 1.1 + 0.9 * Math.sin(x * 0.075 + 1) * Math.cos(z * 0.07 + 0.4) + 0.4 * Math.sin(x * 0.16 - z * 0.12);
  // Grassy hills in the corners
  for (const [hx, hz, r, a] of [[-71, 70, 22, 4.6], [71, 70, 20, 4], [-72, -68, 20, 3.6], [72, -20, 9, 2.2], [-74, -8, 9, 2.4], [30, 72, 10, 2]]) h += a * smooth(r, 0, Math.hypot(x - hx, z - hz));
  return h;
}
function height(x, z) {
  const m = Math.max(Math.abs(x), Math.abs(z));
  if (m > CORE) return outer(x, z, m);
  let h = flatten(FLAT, x, z, Math.max(land(x, z), 0.5));
  h = field.blend(x, z, h);
  for (const [hx, hz, a] of HUMPS) h += a * Math.exp(-((z - hz) ** 2) / 5) * smooth(6.5, 4, Math.abs(x - hx));
  const d = Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz) + 0.05 * Math.sin(Math.atan2(z - POND.z, x - POND.x) * 5);
  if (d < 1.35) h = lerp(-1.3 + 0.75 * smooth(0.3, 0.8, d), Math.max(h, 0.45), smooth(0.8, 1.35, d));
  return h;
}

/** Terrain outside of the core: rolling meadows, level districts, the hill of bones, the lake; it rises towards the edge. */
function outer(x, z, m) {
  let h = 0.9 + 0.5 * Math.sin(x * 0.045 + 2) * Math.cos(z * 0.041) + 0.25 * Math.sin(x * 0.11 - z * 0.09) + hills(HILLS, x, z);
  if (m < 104) h = lerp(flatten(FLAT, x, z, Math.max(land(x, z), 0.5)), h, smooth(CORE, 104, m));
  h = level(PADS, x, z, h);
  if (m > 236) h += 3.2 * smooth(236, 254, m);
  h = field.blend(x, z, h);
  const a = Math.atan2(z - LAKE.z, x - LAKE.x), d = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) + 0.05 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 7);
  if (d < 1.16) { // shallow for a good part of the way to the island, deep in the east
    const bed = lerp(-0.42, -1.9, smooth(0, 16, x - LAKE.x + 5)) * smooth(1.02, 0.82, d);
    h = lerp(Math.min(bed, 0.2), h, smooth(0.92, 1.16, d));
    const i = Math.hypot(x - LAKE.x - 2, z - LAKE.z + 2); if (i < 13) h = Math.max(h, lerp(1.1, -1.9, smooth(5, 13, i)));
  }
  return h;
}

export function build() {
  const k = createKit({ half: HALF, seed: 1909, baseType: 'grass' }), p = createParts(k);
  field = roadField(HALF, [...ROADS, ...WAYS], 4.4, 9);
  const heightAt = heightGrid(HALF, height, { core: CORE, step: 2 });
  k.setHeight(heightAt);

  for (const [x0, z0, x1, z1] of [[-CORE, -CORE, CORE, CORE], [LAKE.x - 50, LAKE.z - 50, LAKE.x + 50, LAKE.z + 50]]) {
    k.fill(x0, z0, x1, z1, 'sand', (x, z) => heightAt(x, z) < 0.22);
    k.fill(x0, z0, x1, z1, 'water', (x, z) => heightAt(x, z) < WATER);
  }
  k.paint.push({ k: 'raster', types: ['sand', 'water'] });
  k.rect(-54, 12, -14, 49, 'dirt', { soft: 1.2, c: 0xb8925c });
  k.rect(-51, -43, -21, -13, 'dirt', { soft: 1 });
  k.rect(24, -33, 53, -8, 'dirt', { soft: 1.4 });
  for (const r of ROADS) k.path(r.map(([x, z]) => [x, z]), 7.8, 'sand', { soft: 0.5 });
  k.circle(0, 0, 20, 'stone', { soft: 0.4, tex: 'cobble' }); k.circle(38, 14, 7, 'stone', { soft: 0.6, tex: 'cobble' }); k.circle(SHOP.x, SHOP.z, 15, 'sand', { soft: 1 });
  k.circle(13.5, -25, 6, 'stone', { soft: 0.4, tex: 'cobble' }); k.rect(-26, -65.6, -6, -60, 'stone', { soft: 0.4, tex: 'cobble' });

  const hunters = [[-9.6, 6], [-9.8, 2], [-9.8, -2], [-9.6, -6], [-11.3, 4], [-11.5, 0], [-11.3, -4], [-6, 9.6]].map(([x, z]) => ({ x: SHOP.x + x, z: SHOP.z + z, yaw: Math.atan2(x, z) }));
  const animals = [
    [-36, -32], [-70, -40], [-70, -14], [-24, -8], [-50, 8], [-72, 14], [-41, 34], [-20, 44], [-72, 40], [-66, 66], [-40, 70], [-14, 56], [-16, 74], [14, 72], [14, 26],
    [18, 50], [46, 48], [50, 68], [70, 54], [70, 24], [-8, 20], [-66, -66], [48, 28],
  ].map(([x, z], i) => ({ x, z, yaw: Math.atan2(x, z) + (i % 3 - 1) * 0.4 }));
  const wildlife = [
    [-74, -54], [-44, -70], [-34, -47.6], [-6, -42], [12, -66], [30, -70], [24, -40], [72, -10], [20, -4], [50, 20], [72, 38], [66, 68], [36, 70], [10, 40], [-2, 74],
    [-28, 66], [-54, 64], [-74, 56], [-72, 28], [-46, -2], [-26, 6], [-14, 30], [-16, -36], [-70, -26], [14, 4], [38, 52], [74, 4],
  ].map(([x, z]) => ({ x, z }));
  k.keep.push(...hunters, ...animals, ...wildlife);
  for (const { p: g, to } of gadgetsOf('dogpark', heightAt)) for (const q of [g, to ?? g]) if (Math.max(Math.abs(q[0]), Math.abs(q[2])) < CORE) k.keep.push({ x: q[0], z: q[2] });
  const t = createTown(k, { top: null }), s = createScenery(k, p, t), truck = { x: SHOP.x - 2, z: SHOP.z + 3, yaw: 2.4 };
  t.district('core', 'Psí park', 0, 0, 100);
  t.ownShop({ ...SHOP, r: 9, yaw: PI / 2, truck, hunters });
  for (const w of WAYS) s.trail(w, 7.6, 'dirt', { soft: 0.6, c: 0xc2a070 });

  camp(k, p); monument(k, p); maze(k, p); agility(k, p); kennels(k, p); pond(k, p); picnic(k, p); salon(k, p); toys(k, p);
  garden(k, p);
  around(k, p, t, s);

  return {
    id: 'dogpark', half: HALF, heightAt, groundType: k.groundType, waterLevel: WATER,
    ...t.finish('dogpark', { hunters, animals, wildlife }), colliders: k.colliders, props: k.props, paint: k.paint, baseType: 'grass',
    truck, shop: { ...SHOP, r: 9, yaw: PI / 2 },
    env: {
      sky: [0x4a80c0, 0xffca88], fog: [0xeec593, 80, 370], sun: [-0.62, 0.5, 0.42], sunColor: 0xffc67e, sunI: 2.9,
      hemi: [0xf6e6d2, 0x86764a, 1.45], ambientSound: 'dogpark',
    },
  };
}

const RED = 0xd1452f, BLUE = 0x2f72b8, YEL = 0xf0b92e, GREEN = 0x3f9a5a, W = 0xb07f4c, PURPLE = 0x8a5ab8;

/** Ramp with a bright contact zone at its foot, as on a real course. */
function zoned(k, x0, z0, x1, z1, y0, y1, dir, c) {
  const x = dir[0] === 'x', up = dir[1] === '+', t = 0.3, ym = y0 + (y1 - y0) * t, f = up ? t : 1 - t, mx = x0 + (x1 - x0) * f, mz = z0 + (z1 - z0) * f;
  const low = x ? (up ? [x0, z0, mx, z1] : [mx, z0, x1, z1]) : (up ? [x0, z0, x1, mz] : [x0, mz, x1, z1]), top = x ? (up ? [mx, z0, x1, z1] : [x0, z0, mx, z1]) : (up ? [x0, mz, x1, z1] : [x0, z0, x1, mz]);
  k.ramp(low[0], y0, low[1], low[2], ym, low[3], dir, 'wood', YEL); k.box(top[0], y0, top[1], top[2], ym, top[3], 'wood', shadeOf(c)); k.ramp(top[0], ym, top[1], top[2], y1, top[3], dir, 'wood', c);
}
const shadeOf = (c) => ((c >> 17 & 0x7f) << 16) | ((c >> 9 & 0x7f) << 8) | (c >> 1 & 0x7f);

function camp(k, p) {
  const { x, z } = SHOP;
  p.house(x - 8, z - 17.6, x + 4, z - 11.6, 3.2, 2.2, 'x', 0xe0b070, { mat: 'wood', roofC: RED, y: G, over: 0.3 });
  k.sign(x - 2, G + 2.75, z - 11.5, 2, 8, 0.8, 'VÝKUP ZVĚŘINY', '#7c1f1f', '#fff4d8', { border: true });
  k.prop('door', x - 2, G, z - 11.56, PI, { c: BLUE });
  fitCore(k, x - 2, G, z - 11.56, 0, { duck: [5.5, -3.04], joke: 'PES NENÍ ÚLOVEK. ANI SOUSEDŮV.' });
  k.crate(x + 5.2, z - 13, 1.5, G); k.crate(x + 5.2, z - 14.6, 1.6, G); k.box(x + 4.4, G, z - 17, x + 6.2, G + 2.6, z - 15.4, 'crate', 0xc9935a);
  k.prop('shredder', x + 12.2, G, z - 2, PI / 2); k.local(x + 12.2, z - 2, 1, -1.8, G, -1.4, 1.8, G + 2.3, 1.4, 'metal');
  k.prop('grill', x + 11.6, G, z + 4.5, PI / 2); k.local(x + 11.6, z + 4.5, 1, -1.1, G, -0.45, 1.1, G + 1, 0.45, 'metal');
  k.barrel(x + 10.4, z - 9.6, BLUE); k.barrel(x + 11.2, z - 9.2, RED); k.crate(x + 14, z - 9, 1.3);
  k.prop('bonesign', x + 11, G, z + 11.4, -0.8, {}); k.cylinder(x + 11, z + 11.4, G, G + 3.6, 0.16, 'wood');
  p.lamp(x - 12.6, z - 9.2); p.lamp(x + 13.4, z + 7.6);
  k.garland([x - 12.6, G + 4.6, z - 9.2], [x - 8, G + 3.3, z - 11.4], 0.3); k.garland([x + 4, G + 3.3, z - 11.4], [x + 13.4, G + 4.6, z + 7.6], 1.4);
}

function monument(k, p) {
  // Bronze dog, 14 m high, standing over the avenue and looking east. The tail is a stairway to its back.
  const B = 0x9a5c30, y = G, b = (x0, y0, z0, x1, y1, z1) => k.solid(x0, y0, z0, x1, y1, z1, 'metal');
  k.prop('dogstatue', 0, y, 0, 0, { c: B });
  for (const [x0, x1] of [[-8, -5.2], [5.2, 8]]) for (const s of [-1, 1]) { b(x0, y - 0.3, Math.min(s * 1.2, s * 3.4), x1, y + 5, Math.max(s * 1.2, s * 3.4)); b(x0 - 0.3, y - 0.3, Math.min(s * 1, s * 3.6), x1 + 0.9, y + 0.9, Math.max(s * 1, s * 3.6)); }
  b(-8.6, y + 5, -3.6, 8.6, y + 9, 3.6);          // body
  b(6, y + 9, -2.4, 9.6, y + 10.9, 2.4);          // collar
  b(6.6, y + 10.9, -2.9, 12.4, y + 14, 2.9);      // head
  b(12.4, y + 10.9, -1.6, 15.6, y + 12.8, 1.6);   // snout
  for (const s of [-1, 1]) b(7.4, y + 10.2, Math.min(s * 2.9, s * 3.7), 9.8, y + 13.8, Math.max(s * 2.9, s * 3.7)); // ears
  k.ramp(-26, y, -1.2, -8.6, y + 9, 1.2, 'x+', 'wood', W, { steps: true, tag: 'wood' });
  for (const s of [-1, 1]) k.colliders.push({ t: 'ramp', min: [-26, y + 0.7, s > 0 ? 1.2 : -1.35], max: [-8.6, y + 9.7, s > 0 ? 1.35 : -1.2], dir: 'x+', tag: 'metal' });
  k.prop('tailrail', -26, y, 0, 0, { len: 17.4, h: 9, c: B });
  // Food bowl as a cover, benches, lamps and the plaque
  k.prop('bowl', 14.5, y, 7.5, 0, { r: 2.3, text: true }); k.cylinder(14.5, 7.5, y, y + 1.1, 2.3, 'metal');
  k.box(9.4, y, -8.2, 12.8, y + 1.2, -7, 'stone', 0x9b9184); k.sign(11.1, y + 0.62, -6.93, 2, 3, 0.7, 'ALÍK · HODNÝ PES', '#5a4632', '#ffe7a8');
  for (const [x, z] of [[-14, -14], [14, -14], [-15, 14.6], [16, 16.6]]) p.lamp(x, z);
  for (const [x, z, q] of [[-15.6, -10, 1], [17.4, -9, 3], [-8, 17.4, 0], [9, -15.6, 2]]) k.bench(x, z, q);
  // Fountain and bandstand
  k.prop('fountain2', -14, y, -5.6, 0, {}); k.cylinder(-14, -5.6, y, y + 0.7, 2.6, 'stone'); k.cylinder(-14, -5.6, y + 0.7, y + 2.6, 0.5, 'stone');
  k.prop('bandstand', 13.5, y, -25, 0, {}); k.cylinder(13.5, -25, y, y + 0.9, 3.6, 'stone');
  for (let i = 0; i < 6; i++) { const a = (i + 0.5) * PI / 3; k.cylinder(13.5 + Math.cos(a) * 3.2, -25 - Math.sin(a) * 3.2, y + 0.9, y + 3.8, 0.12, 'metal'); }
  k.cylinder(13.5, -25, y + 3.8, y + 4.2, 3.8, 'wood'); k.ramp(8.4, y, -26, 10.2, y + 0.9, -24, 'x+', 'stone', 0xb9b3a8, { steps: true });
  k.crate(17.9, -27, 1.6, y);
}

function maze(k, p) {
  // 7 x 7 cells of 4 m, dug by a seeded walk; some walls are taken out again so that nobody is trapped in a dead end
  const n = 7, c = 4, X = -50, Z = -42, T = 0.42, E = [], S = []; // E[i][j]: wall east of a cell, S[i][j]: wall south of it
  for (let i = 0; i < n; i++) { E.push(Array(n).fill(true)); S.push(Array(n).fill(true)); }
  const seen = new Set(['3,3']), stack = [[3, 3]];
  while (stack.length) {
    const [i, j] = stack.at(-1), free = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => i + a >= 0 && j + b >= 0 && i + a < n && j + b < n && !seen.has(`${i + a},${j + b}`));
    if (!free.length) { stack.pop(); continue; }
    const [a, b] = k.pick(free);
    if (a) E[Math.min(i, i + a)][j] = false; else S[i][Math.min(j, j + b)] = false;
    seen.add(`${i + a},${j + b}`); stack.push([i + a, j + b]);
  }
  for (let q = 0; q < 16; q++) { const i = Math.floor(k.rand() * (n - 1)), j = Math.floor(k.rand() * (n - 1)); if (q % 2) E[i][j] = false; else S[i][j] = false; }
  E[2][3] = E[3][3] = S[3][2] = S[3][3] = false;
  const gate = (i) => i === 3; // a way in in the middle of each side
  // Walls are joined into long pieces
  const runs = (count, solid, put) => { let from = -1; for (let i = 0; i <= count; i++) { const on = i < count && solid(i); if (on && from < 0) from = i; if (!on && from >= 0) { put(from, i); from = -1; } } };
  for (let i = -1; i < n; i++) runs(n, (j) => (i < 0 || i === n - 1 ? !gate(j) : E[i][j]), (a, b) => p.hedge(X + (i + 1) * c - T, Z + a * c - T, X + (i + 1) * c + T, Z + b * c + T, 2.5));
  for (let j = -1; j < n; j++) runs(n, (i) => (j < 0 || j === n - 1 ? !gate(i) : S[i][j]), (a, b) => p.hedge(X + a * c + T, Z + (j + 1) * c - T, X + b * c - T, Z + (j + 1) * c + T, 2.46));
  // Golden bone in the middle
  k.box(-37.2, G, -29.2, -34.8, G + 0.8, -26.8, 'stone', 0xb9b3a8); k.prop('bone', -36, G + 1.3, -28, 0.4, { s: 1.1, c: 0xf0c040, glow: true }); k.solid(-37, G + 0.8, -28.4, -35, G + 1.7, -27.6, 'metal');
  k.sign(-36, G + 3, -13.2, 2, 5, 0.9, 'BLUDIŠTĚ', '#3a5a2a', '#fff4d8', { border: true, thick: 0.12 }); for (const x of [-38.3, -33.7]) { k.prop('pole', x, G, -13.2, 0, { h: 3.6, r: 0.1, c: W }); k.cylinder(x, -13.2, G, G + 3.6, 0.1, 'wood'); }
}

function agility(k, p) {
  const y = G;
  // Large A-frame and, behind it, a smaller one
  zoned(k, -53, 17, -45, 23, y, y + 4.2, 'x+', BLUE); zoned(k, -45, 17, -37, 23, y, y + 4.2, 'x-', BLUE);
  zoned(k, -20.5, 20, -16, 26, y, y + 2.3, 'x+', RED);
  k.box(-16, y, 20, -14.6, y + 2.3, 26, 'wood', RED);
  // Dog walk
  zoned(k, -51, 28, -45, 29.8, y, y + 2.8, 'x+', RED); zoned(k, -27, 28, -21, 29.8, y, y + 2.8, 'x-', RED);
  k.box(-45, y + 2.6, 28, -27, y + 2.8, 29.8, 'wood', YEL); for (const x of [-44, -36, -28]) k.box(x - 0.2, y, 28.2, x + 0.2, y + 2.6, 29.6, 'metal', RED);
  // Seesaw that points at a podium
  zoned(k, -36, 18, -26.4, 20.6, y, y + 2.5, 'x+', GREEN); k.box(-23.8, y, 17.4, -20.6, y + 3.3, 21.2, 'wood', PURPLE, { top: ['wood', YEL] });
  // Cloth tunnels: 2.6 m inside, also a way for a bear
  const tube = (x, z, len, axis, c) => {
    const e = len / 2, r = 1.5, h = y + 2.9, s = (a, b, d, f, y0, y1) => (axis === 'x' ? k.solid(x + a, y0, z + d, x + b, y1, z + f, 'cloth') : k.solid(x + d, y0, z + a, x + f, y1, z + b, 'cloth'));
    k.prop('tunnel', x, y, z, axis === 'x' ? PI / 2 : 0, { len, r, c });
    s(-e, e, -r - 0.1, -r + 0.14, y, h); s(-e, e, r - 0.14, r + 0.1, y, h); s(-e, e, -r + 0.14, r - 0.14, h - 0.3, h);
  };
  tube(-42, 41, 14, 'x', BLUE); tube(-18, 34.5, 11, 'z', PURPLE); tube(-33, 34.5, 8, 'x', YEL);
  // Hoops to jump through
  [[-31, 45.6, RED], [-26, 45.6, YEL], [-21, 45.6, BLUE]].forEach(([x, z, c]) => {
    k.prop('hoop', x, y, z, PI / 2, { c }); k.solid(x - 0.12, y, z - 1.75, x + 0.12, y + 0.75, z + 1.75, 'metal'); k.solid(x - 0.12, y + 3.75, z - 1.75, x + 0.12, y + 4.05, z + 1.75, 'metal'); for (const s of [-1, 1]) k.solid(x - 0.12, y + 0.75, z + (s > 0 ? 1.5 : -1.75), x + 0.12, y + 3.75, z + (s > 0 ? 1.75 : -1.5), 'metal');
  });
  for (let i = 0; i < 9; i++) { const x = -50 + i * 2.6; k.prop('pole', x, y, 14.2, 0, { h: 2.2, r: 0.09, c: i % 2 ? RED : 0xf4f0e4 }); k.cylinder(x, 14.2, y, y + 2.2, 0.09, 'wood'); }
  for (const [x, z, h] of [[-12.4, 40, 1], [-47, 34, 0.9], [-26, 24.6, 1.1], [-31, 24.6, 0.7]]) p.thing('hurdle', x, z, 1, [2.6, h, 0.3], 'wood', { h, c: BLUE }, y);
  k.sign(-34, y + 3.4, 50.2, 0, 9, 1.1, 'AGILITY · PŘEKÁŽKOVÁ DRÁHA', '#2f72b8', '#ffffff', { border: true, thick: 0.14 }); for (const x of [-38, -30]) { k.prop('pole', x, y, 50.2, 0, { h: 4.1, r: 0.11, c: 0xf4f0e4 }); k.cylinder(x, 50.2, y, y + 4.1, 0.11, 'wood'); }
  for (const [a, b, c, d] of [[-54, 12, -54, 21], [-54, 28, -54, 44], [-46, 50, -40, 50], [-28, 50, -18, 50], [-13, 24, -13, 31]]) p.fence(a, b, c, d, 1.1, 0xf0ece0);
  k.garland([-38, y + 4, 50.2], [-54, y + 1.2, 44], 0.6);
}

function kennels(k, p) {
  const y = G, C = [RED, BLUE, YEL, GREEN, PURPLE, 0xe07a3a, 0x3fa0a0];
  // Small kennels in lanes; big ones to run over
  let i = 0;
  for (const [x, z, q] of [[27, -29.6, 2], [30.6, -29.6, 2], [34.2, -29.6, 2], [27, -22, 0], [30.6, -22, 0], [27, -18.6, 2], [30.6, -18.6, 2], [48, -13, 1], [48, -16.4, 1], [48, -19.8, 1], [38, -11, 0], [41.6, -11, 0], [27.4, -11, 0], [31, -11, 0]]) { p.thing('doghouse', x, z, q, [1.9, 1.35, 2.1], 'wood', { c: C[i++ % 7] }, y); k.local(x, z, q, -0.6, y + 1.35, -1.1, 0.6, y + 1.95, 1.1, 'wood'); }
  for (const [x0, z0, x1, z1, e, r, ridge, c, rc] of [[37.4, -31.6, 44, -26.4, 3, 2.2, 'x', 0xf0d9a8, RED], [35.6, -22.4, 40.6, -15.8, 2.4, 1.9, 'z', 0xbfd7e6, BLUE], [47.4, -31, 52.4, -24.6, 3.4, 2, 'z', 0xe6c8a0, GREEN]]) {
    p.house(x0, z0, x1, z1, e, r, ridge, c, { mat: 'wood', roofC: rc, y, over: 0.35 });
    if (ridge === 'x') k.prop('hole', (x0 + x1) / 2, y, z1 + 0.02, PI, { s: 1.15 }); else k.prop('hole', (x0 + x1) / 2, y, z1 + 0.02, PI, { s: 1 });
  }
  k.sign(40.7, y + 2.55, -26.3, 2, 4, 0.6, 'BOUDA Č. 1', '#7c1f1f', '#fff4d8', { border: true });
  k.box(41.8, y, -23, 44.4, y + 1.2, -20.4, 'crate', 0xc9935a); k.box(44.4, y, -22.4, 46, y + 2.1, -20.8, 'crate', 0xb98350);
  for (const [a, b, c, d] of [[24, -33, 24, -26], [24, -20, 24, -9], [53.4, -24, 53.4, -14], [30, -33.6, 46, -33.6], [33.5, -8, 44, -8]]) p.fence(a, b, c, d, 1.2, 0xf0ece0);
  p.lamp(34, -25.4); p.lamp(45.6, -9.6);
}

function pond(k, p) {
  // Footbridge over the narrow part, a small island and duck houses
  const { x, z } = POND, y = 1.7;
  k.box(x - 1, y - 0.25, z - 7, x + 1, y, z + 7, 'wood', W); k.ramp(x - 1, 0.2, z - 13.4, x + 1, y, z - 7, 'z+', 'wood', W); k.ramp(x - 1, 0.2, z + 7, x + 1, y, z + 13.4, 'z-', 'wood', W);
  for (const s of [-1, 1]) { k.box(x + s * 0.95 - 0.06, y + 0.75, z - 7, x + s * 0.95 + 0.06, y + 0.88, z + 7, 'wood', RED); for (let q = -7; q <= 7; q += 3.5) k.box(x + s * 0.95 - 0.08, -1.6, z + q - 0.08, x + s * 0.95 + 0.08, y + 0.9, z + q + 0.08, 'wood', RED); }
  for (const [a, b, r, h] of [[20.4, 30, 1.2, 1], [22, 42.6, 1.5, 1.3], [41.6, 28.4, 1.3, 1.2], [43, 40.4, 1.6, 1.4], [37, 36, 1.9, 1.7], [25.4, 35.6, 1.3, 1.6]]) k.rock(a, b, r, h);
  p.thing('doghouse', 37, 36, 3, [1.9, 1.35, 2.1], 'wood', { c: YEL }, k.h(37, 36) + 1.7);
}

function picnic(k, p) {
  const y = G;
  // Kiosk with a counter, tables and parasols
  k.box(34, y, 11, 41, y + 3, 15.4, 'wood', 0xf0d9a8, { top: ['plain', RED] }); k.box(33.4, y + 3, 10, 41.6, y + 3.3, 16, 'plain', RED); k.box(34, y, 15.4, 41, y + 1.1, 16, 'wood', W);
  k.sign(37.5, y + 3.9, 15.7, 2, 6.4, 1.1, 'U ALÍKA', '#7c1f1f', '#ffe7a8', { border: true, thick: 0.14 });
  k.prop('shopfront2', 37.5, y + 1.1, 15.42, PI, { w: 6, h: 1.7 }); k.prop('hotdog', 40, y + 3.3, 12.6, 0.5, {}); k.cylinder(40, 12.6, y + 3.3, y + 4.4, 0.9, 'wood');
  k.crate(32.8, 12.6, 1.5, y); k.crate(42.2, 13, 1.3, y);
  for (const [x, z] of [[44.6, 17], [48.6, 13.6], [45, 10.6], [30, 18.4], [28.6, 14]]) { const h = k.h(x, z); p.thing('table', x, z, 0, [1.9, 0.8, 1.5], 'wood', {}, h); if (x > 40) { k.prop('parasol', x, h, z, 0, { c: [RED, BLUE, YEL][Math.round(x) % 3] }); k.cylinder(x, z, h + 0.8, h + 2.9, 0.06, 'metal'); } }
  for (const [x, z] of [[33.2, 17.4], [50, 17]]) { k.prop('bin', x, k.h(x, z), z, 0, { c: GREEN }); k.cylinder(x, z, k.h(x, z), k.h(x, z) + 1, 0.32, 'metal'); }
}

function salon(k, p) {
  const y = G;
  p.house(-26, -74, -8, -65.6, 4, 0, 'x', 0xf0b8c4, { mat: 'plaster', y, top: 0x9a8f86 });
  for (const [a, b, c, d] of [[-26, -74, -8, -73.6], [-26, -66, -8, -65.6], [-26, -73.6, -25.6, -66], [-8.4, -73.6, -8, -66]]) k.box(a, y + 4, b, c, y + 4.7, d, 'plaster', 0xe58ba0);
  k.sign(-17, y + 4.4, -65.45, 2, 11, 1.2, 'PSÍ SALON FIFI', '#b8446a', '#ffffff', { border: true });
  k.prop('shopfront2', -20.4, y + 0.3, -65.58, PI, { w: 8, h: 2.6 }); k.prop('door', -13.4, y, -65.58, PI, { c: 0xb8446a });
  k.prop('scissors', -17, y + 4, -70, 0, {}); k.cylinder(-17, -70, y + 4, y + 7.4, 0.5, 'metal');
  k.box(-8, y, -72, -5.4, y + 1.7, -69, 'crate', 0xc9935a); k.box(-8, y + 1.7, -72, -6.4, y + 3.1, -70.4, 'crate', 0xb98350);
  k.car(-31, -67, 0, 0xd8b04a); k.car(-3.4, -63.4, 1, BLUE, true);
  for (const x of [-25, -9.4]) p.lamp(x, -61.4);
}

function toys(k, p) {
  // Giant toys: tennis balls, bones and hydrants as cover
  for (const [x, z, r, c] of [[66, 60, 1.6, 0xc8e03a], [69, 63, 1.2, 0xc8e03a], [-66, 60, 1.7, 0xc8e03a], [-14, 50, 1.3, RED], [15, 34, 1.4, 0xc8e03a], [-68, -60, 1.5, BLUE], [70, -16, 1.4, 0xc8e03a], [36, 66, 1.4, RED]]) { const y = k.h(x, z); k.prop('ball2', x, y + r - 0.12, z, k.range(0, 6), { r, c }); k.cylinder(x, z, y - 0.3, y + r * 1.72, r * 0.86, 'cloth'); }
  for (const [x, z, s] of [[-26, -48.6, 1.5], [13, 52, 1.4], [-70, 30, 1.5], [66, 14, 1.5], [-8, 72, 1.6], [16, -46, 1.5]]) { const y = k.h(x, z); k.prop('bone', x, y + 0.42 * s, z, 0, { s, c: 0xf4ead0 }); k.solid(x - 1.35 * s, y - 0.2, z - 0.4 * s, x + 1.35 * s, y + 0.8 * s, z + 0.4 * s, 'wood'); }
  for (const [x, z] of [[-10, -32], [-56, -8], [52, 24], [-4, 40], [70, 44], [22, -62]]) { const y = k.h(x, z); k.prop('hydrant', x, y, z, k.range(0, 6), {}); k.cylinder(x, z, y - 0.2, y + 2.7, 0.75, 'metal'); }
  // Arches at the ends of the avenue
  for (const [z, text] of [[-45, 'PSÍ PARK'], [55, 'PSÍ PARK']]) { const x = z < 0 ? 1.2 : 6.7, y = k.h(x, z); for (const s of [-5.4, 5.4]) k.box(x + s - 0.4, y - 0.4, z - 0.4, x + s + 0.4, y + 4.4, z + 0.4, 'brick', 0xb5674f); k.box(x - 5.8, y + 4.4, z - 0.4, x + 5.8, y + 5.6, z + 0.4, 'wood', 0x7b5230); for (const q of [0, 2]) k.sign(x, y + 5, z + (q ? 0.47 : -0.47), q, 9, 1, text, '#3a5a2a', '#ffe7a8'); }
  for (const [x, z] of [[-54, -2.6], [-30, -2.4], [27, 13.6], [52, 4], [-5, 30], [11.6, 47], [-50, 56], [26, 54.4], [55, 46], [-55, -38], [-8, -49], [52, -20]]) if (k.free(x, z, 0.6)) p.lamp(x, z);
  for (const [x, z, q] of [[-42, -4, 0], [28, 15.6, 2], [8, 24, 3], [-3.6, 46, 1], [16, 55, 0], [54, 28, 3], [-55, 36, 1], [-16, -50, 2]]) if (k.free(x, z, 1)) k.bench(x, z, q);
}

function garden(k, p) {
  const all = [-CORE + 2, -CORE + 2, CORE - 2, CORE - 2];
  const inside = (x, z, m) => (x > -55 - m && x < -12 + m && z > 11 - m && z < 51 + m) || (x > -52 - m && x < -20 + m && z > -44 - m && z < -12 + m) || (x > 23 - m && x < 54 + m && z > -35 - m && z < -7 + m) || Math.hypot(x, z) < 21 + m || Math.hypot(x - SHOP.x, z - SHOP.z) < 15 + m || (x > 26 && x < 52 && z > 8 && z < 21);
  const open = (gap, r, m = 0) => (x, z) => field.dist(x, z) > gap && !inside(x, z, m) && k.h(x, z) > 0.3 && k.free(x, z, r);
  k.scatter(230, all, open(6, 2.7, 1), (x, z) => p.tree(k.pick(['autumn', 'autumn', 'gold', 'oak']), x, z, k.range(0.85, 1.3)));
  k.scatter(260, all, open(5.6, 1.4), (x, z) => p.tree(k.pick(['gold', 'autumn']), x, z, k.range(0.6, 0.85)));
  k.scatter(300, all, open(4.8, 0.9), (x, z) => p.plant(k.pick(['autumnBush', 'greenBush', 'greenBush']), x, z, k.range(0.7, 1.15)));
  k.scatter(420, all, (x, z) => k.h(x, z) > 0.3 && !(Math.abs(x) < 20 && Math.abs(z) < 20 && k.rand() < 0.6) && k.free(x, z, 0.3), (x, z) => p.plant('leaves', x, z, k.range(0.7, 1.5), k.h(x, z)));
  // Flower beds along the plaza and the paths, reeds around the pond
  for (let i = 0; i < 60; i++) { const a = i / 60 * 6.283, x = Math.cos(a) * 22.4, z = Math.sin(a) * 22.4; if (field.dist(x, z) > 4.6 && k.free(x, z, 0.4)) p.plant('flowers', x, z, 1.2); }
  k.scatter(260, all, (x, z) => { const d = field.dist(x, z); return d > 4.3 && d < 5.4 && !inside(x, z, 0) && k.free(x, z, 0.3); }, (x, z) => p.plant('flowers', x, z, k.range(0.8, 1.2)));
  k.scatter(420, [POND.x - 18, POND.z - 13, POND.x + 18, POND.z + 13], (x, z) => { const y = k.h(x, z); return y > -0.5 && y < 0.28 && Math.abs(x - POND.x) > 2; }, (x, z) => p.plant('reeds', x, z, k.range(0.6, 0.95)));
}

// --- the wider park: eight districts ---

const HOUSES = [0xe8c49a, 0xa9c4b0, 0xe0a184, 0xf0dca6, 0xa8c4d4, 0xe6b8a8, 0xc9d29a];
const TREES = ['autumn', 'autumn', 'gold', 'oak'];

function around(k, p, t, s) {
  t.district('ulice', 'Veterinární ulice', 0, -165, 98, { x: 80, z: -131, q: 2 });
  t.district('pout', 'Pouť', 160, -160, 98, { x: 132, z: -80, q: 1 });
  t.district('zahradky', 'Zahrádky', 165, 0, 98, { x: 132, z: 72, q: 1 });
  t.district('plaz', 'Psí pláž', 162, 162, 100, { x: 86, z: 131, q: 0 });
  t.district('arena', 'Agility aréna', 0, 165, 98, { x: -80, z: 131, q: 0 });
  t.district('kosti', 'Kostěný vrch', -162, 162, 100, { x: -132, z: 80, q: 3 });
  t.district('vrakoviste', 'Vrakoviště', -165, 0, 98, { x: -132, z: -72, q: 3 });
  t.district('hotel', 'Psí hotel', -160, -160, 98, { x: -86, z: -131, q: 2 });
  for (const [x, z, name, q] of [
    [-40, 8.6, 'U psí louky', 0], [36, -96, 'Hřiště štěňat', 0], [-34, -178, 'Zahrady ve dvoře', 0], [150, -181, 'Za kolotočem', 0], [118, -112, 'Balonový kopec', 2], [172, -62, 'Kompost', 0], [100, 26, 'Sad', 0],
    [198, 60, 'U včelína', 0], [116, 166, 'Na pláži', 1], [171, 145, 'Rákosí', 0], [64, 188, 'Cvičák', 0], [-46, 214, 'Kemp závodníků', 0], [-114, 120, 'Vykopávky', 0], [-150, 200, 'Pod Kostěným vrchem', 1], [-100, 34, 'Autokros', 0], [-206, -100, 'Zadní vrata', 0],
  ]) t.burrow(x, z, name, q);
  vets(k, p, t, s); fair(k, p, t, s); allotments(k, p, t, s); beachSide(k, p, t, s); arena(k, p, t, s); boneHill(k, p, t, s); scrapyard(k, p, t, s); hotel(k, p, t, s);
  coreRim(k, p, s);
  outerGrowth(k, p, t, s);
  p.rim({ kind: 'park', h: 4.4, y1: 40 });
  k.prop('backdrop', 0, 0, 0, 0, { kind: 'town', half: HALF });
}

/** The old edge of the park: an iron fence with a gap wherever a way or a path leads out. */
function coreRim(k, p, s) {
  const E = CORE + 1, C = 0x39423f;
  for (let a = -E, i = 0; a < E - 6; a += 19, i++) for (const side of 'nesw') {
    const b = Math.min(a + 12, E), v = side === 'e' || side === 'w', o = side === 'n' || side === 'w' ? -E : E;
    const ways = { n: [3, -48], e: [-2, -32], s: [8.5, 42, -32], w: [0] }[side];
    for (let [c, d] of ways.reduce((l, w) => l.flatMap(([u, q]) => (w + 5.5 <= u || w - 5.5 >= q ? [[u, q]] : [[u, w - 5.5], [w + 5.5, q]])), [[a, b]])) if (d - c > 2) { if (v) p.fence(o, c, o, d, 1.5, C, 'iron'); else p.fence(c, o, d, o, 1.5, C, 'iron'); }
  }
  for (const [x, z, q] of [[3, -81, 0], [8.5, 81, 0], [81, -2, 1], [-81, 0, 1]]) s.arch(x, z, q, 12, 'PSÍ PARK', '#3a5a2a');
}

function vets(k, p, t, s) {
  const y = G;
  t.roads([[-64, -200, 64, -200, 7], [-62, -200, -62, -150, 7], [62, -200, 62, -150, 7], [-66, -150, 66, -150, 8]], { lamps: 0, walk: 2.2, paveC: 0xb3a996 });
  k.rect(-0.8, -229, 6.8, -154, 'asphalt');
  s.landmark('dogpark', 'vet', 31, -176, 0);
  k.box(52, y, -180, 56, y + 1.2, -176, 'crate', 0xc9935a); k.car(53, -165, 0, 0xf0ece0, true);
  // Houses north of the street with gardens behind, a second row at the back lane
  t.row(-56, -170, 'x', [10, 8, 12, 8, 10], 12, { front: 's', colors: HOUSES, passage: 1, signs: [['GRANULE U REXE', '#8a5a1e'], null, ['VODÍTKA A OBOJKY', '#23456b'], null, ['PSÍ PEKÁRNA', '#b03a2e']] });
  t.row(-54, -218, 'x', [10, 10, 8, 10, 10], 11, { front: 's', colors: HOUSES.slice(3), passage: 3, up: [3, 6.2], signs: [['FOTO ŠTĚNĚ', '#4b2e83'], null, ['ČISTÍRNA DEK', '#1f6b45']] });
  t.row(12, -218, 'x', [10, 8, 10, 8, 10], 11, { front: 's', colors: HOUSES.slice(1), passage: 1, up: [3, 6.2], signs: [['HOSPODA U VOŘÍŠKA', '#3b2a1a', '#ffd86b'], null, ['ÚTULEK', '#25522f']] });
  for (const [a, b] of [[-56, -38], [-38, -26], [-26, -8]]) t.yard(a, -194, b, -172, { style: b === -26 ? 'hedge' : 'fence', h: b === -26 ? 1.6 : 1.2, c: b === -26 ? undefined : 0xf0ece0, gaps: [['n', a + 5, a + 8], ['s', a + 3, a + 6], ['e', -184, -181]] });
  for (const [x, z, q] of [[-50, -184, 0], [-34, -188, 2], [-14, -177, 1]]) p.thing('doghouse', x, z, q, [1.9, 1.35, 2.1], 'wood', { c: [RED, BLUE, YEL][q] }, y);
  s.bed(-54, -190, -50, -188.4); s.bed(-46, -178, -42, -176.4); s.bed(-20, -190, -16, -188.4); k.crate(-44, -188, 1.3); k.crate(-12, -190, 1.2);
  // South of the street: a small square with a fountain, a cafe, a row of shops
  k.rect(-42, -145, -3, -112, 'stone', { tex: 'cobble', soft: 0.4 });
  k.prop('fountain2', -22, y, -128, 0, {}); k.cylinder(-22, -128, y, y + 0.7, 2.6, 'stone'); k.cylinder(-22, -128, y + 0.7, y + 2.6, 0.5, 'stone');
  for (const [x, z, q] of [[-22, -122, 2], [-28, -128, 1], [-16, -128, 3]]) k.bench(x, z, q);
  for (const [x, z, q, c] of [[-36, -140, 2, RED], [-30, -140, 2, YEL], [-36, -116, 0, BLUE], [-8, -118, 0, GREEN]]) k.stall(x, z, q, c);
  t.shell(-20, -144, -8, -136, { h: 3.4, c: 0xf0dca6, up: 3, roof: 2.6, doors: [['s', -13], ['n', -15], ['w', -139]], inside: 'pub', sign: ['s', 'KAVÁRNA CHLUPÁČEK', '#7a2d4e'] });
  for (const [x, z] of [[-24, -134], [-28, -118], [-14, -122]]) { p.thing('table', x, z, 0, [1.9, 0.8, 1.5], 'wood', {}, y); k.prop('parasol', x, y, z, 0, { c: RED }); k.cylinder(x, z, y + 0.8, y + 2.9, 0.06, 'metal'); }
  k.garland([-36, y + 4, -136], [-22, y + 4.4, -136], 0.6); for (const x of [-41, -4]) for (const z of [-144, -113]) p.lamp(x, z);
  t.row(12, -142, 'x', [10, 8, 10, 8, 12], 12, { front: 'n', colors: HOUSES.slice(4), passage: 3, signs: [['OPTIKA ČMUCHAL', '#23456b'], null, ['HRAČKY PÍSKAČKY', '#b03a2e'], null, ['SALON DRÁPEK', '#1f6b45']] });
  t.yard(12, -130, 60, -114, { style: 'hedge', h: 1.5, gaps: [['s', 20, 24], ['s', 42, 46], ['w', -124, -120], ['e', -124, -120]] });
  for (const [x, z] of [[18, -118], [30, -120], [52, -119]]) k.crate(x, z, 1.3); s.bed(34, -118, 39, -116.4); s.bed(24, -127, 28, -125.4); k.dumpster(14, -128.6, 0, GREEN); k.dumpster(48, -128.6, 0, 0x2f6db0);
  // Playground for puppies
  k.rect(14, -108, 60, -88, 'dirt', { soft: 1, c: 0xb8925c });
  for (const [x, z, h] of [[22, -98, 0.8], [27, -94, 0.6]]) p.thing('hurdle', x, z, 1, [2.6, h, 0.3], 'wood', { h, c: BLUE }, y);
  k.prop('slide', 46, y, -101, 0); k.box(45.1, y, -102.5, 46.9, y + 1.5, -101, 'wood', RED); k.ramp(45.5, y, -101, 46.5, y + 1.5, -97.9, 'z-', 'metal', YEL);
  k.prop('swing', 54, y, -94, 0); for (const x of [52, 56]) k.cylinder(x, -94, y, y + 2.3, 0.08, 'metal');
  zoned(k, 16, -92, 20, -89, y, y + 1.8, 'x+', GREEN); zoned(k, 20, -92, 24, -89, y, y + 1.8, 'x-', GREEN);
  t.yard(12, -110, 62, -86.4, { style: 'fence', h: 1, c: 0xf0ece0, gaps: [['n', 34, 42], ['s', 30, 42], ['e', -101, -95], ['w', -101, -95]] });
  // West of the square: a corner house and its garden, statues in the small park
  t.shell(-72, -142, -56, -128, { h: 3.6, c: 0xa8c4d4, doors: [['n', -63], ['e', -133], ['s', -67]], inside: 'shop', stairs: 'w', sign: ['n', 'OPRAVNA MISEK', '#23456b'] });
  k.prop('bowl', -65, y + 3.9, -135, 0, { r: 1.8 }); k.cylinder(-65, -135, y + 3.9, y + 5, 1.8, 'metal');
  for (const [x, z, h] of [[-36, -98, 4], [-14, -96, 4]]) { k.box(x - 1.5, k.h(x, z) - 0.3, z - 1.5, x + 1.5, k.h(x, z) + 1.4, z + 1.5, 'stone', 0x9b9184); k.prop('hydrant', x, k.h(x, z) + 1.4, z, 0, {}); k.cylinder(x, z, k.h(x, z) + 1.4, k.h(x, z) + h, 0.75, 'metal'); }
  s.clutter([-44, -110, -4, -88], 7, ['rock', 'log', 'bush', 'bush']);
  s.grove([-44, -111, -4, -86], 22, { kinds: ['autumn', 'gold'] }); s.grove([-100, -196, -66, -156], 26); s.grove([68, -224, 92, -156], 26); s.clutter([68, -224, 92, -156], 6, ['rock', 'log', 'crate']);
}

/** Vertical wheel of cabins on two stands. */
function wheel(k, x, z, R) {
  const y = G, cy = y + R + 2.4, n = 12, C = [RED, BLUE, YEL, GREEN, PURPLE, 0xe07a3a], P = (i, r = R) => [x + Math.cos(i * 2 * PI / n) * r, cy + Math.sin(i * 2 * PI / n) * r];
  const line = (a, b) => k.prop('cable', ...a, 0, { b, sag: 0 });
  for (const s of [-1.3, 1.3]) for (let i = 0; i < n; i++) { const [a, b] = P(i), [c, d] = P(i + 1), [e, f] = P(i, R * 0.6), [g, h] = P(i + 1, R * 0.6); line([a, b, z + s], [c, d, z + s]); line([e, f, z + s], [g, h, z + s]); line([x, cy, z + s], [a, b, z + s]); }
  for (let i = 0; i < n; i++) { const [a, b] = P(i); line([a, b, z - 1.3], [a, b, z + 1.3]); k.box(a - 0.9, b - 2, z - 0.9, a + 0.9, b - 0.9, z + 0.9, 'plain', C[i % 6], { tag: 'metal', bottom: true }); k.box(a - 1.1, b - 0.15, z - 1.1, a + 1.1, b + 0.1, z + 1.1, 'plain', 0xf4f0e4, { tag: 'metal', bottom: true }); }
  for (const s of [-2.4, 2.4]) { for (const o of [-5, 5]) k.prop('cable', x + o, y, z + s, 0, { b: [x, cy, z + s], sag: 0 }); k.box(x - 0.35, y - 0.3, z + s - 0.35, x + 0.35, cy + 0.6, z + s + 0.35, 'metal', 0xf4f0e4); k.box(x - 5.4, y - 0.3, z + s - 0.5, x + 5.4, y + 0.5, z + s + 0.5, 'concrete', 0xa7a298); }
  k.box(x - 0.25, cy - 0.25, z - 2.4, x + 0.25, cy + 0.25, z + 2.4, 'metal', YEL);
  k.sign(x, y + 0.9 + 3, z - 2.85, 0, 7, 1, 'OBŘÍ KOLO', '#7c1f1f', '#ffe7a8', { thick: 0.12 }); k.solid(x - 3.5, y + 3.4, z - 2.95, x + 3.5, y + 4.4, z - 2.75, 'wood');
}

/** Roundabout with balls to ride on. */
function carousel(k, x, z, r, c) {
  const y = G;
  k.prop('pole', x, y - 0.1, z, 0.2, { h: 0.45, r, c: 0xb0793f }); k.cylinder(x, z, y - 0.1, y + 0.35, r * 0.95, 'wood');
  k.prop('pole', x, y, z, 0, { h: 4.2, r: 1.1, c }); k.cylinder(x, z, y, y + 4.2, 1.1, 'wood');
  k.prop('lm_oct_roof', x, y + 4, z, 0, { r: r + 0.6, h: 2.8, c, under: 0xf0d9a8 }); k.cylinder(x, z, y + 4, y + 5, r, 'wood'); k.cylinder(x, z, y + 5, y + 6.4, r * 0.5, 'wood');
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * PI / 4, px = x + Math.cos(a) * (r - 1.6), pz = z + Math.sin(a) * (r - 1.6); k.prop('pole', px, y + 0.3, pz, 0, { h: 3.8, r: 0.06, c: YEL }); k.cylinder(px, pz, y, y + 4, 0.08, 'metal');
    if (i % 2) { k.prop('ball2', px, y + 1.2, pz, a, { r: 0.65, c: [0xc8e03a, RED, BLUE, YEL][i >> 1] }); k.cylinder(px, pz, y + 0.5, y + 1.8, 0.6, 'wood'); } else { k.prop('bone', px, y + 1.2, pz, -a, { s: 0.8, c: 0xf4ead0 }); k.cylinder(px, pz, y + 0.8, y + 1.6, 0.5, 'wood'); }
  }
}

function fair(k, p, t, s) {
  const y = G;
  k.rect(110, -220, 208, -160, 'dirt', { soft: 1.2, c: 0xc9ab7c }); k.rect(158, -160, 214, -100, 'dirt', { soft: 1.2, c: 0xc9ab7c });
  s.arch(156, -150, 0, 9, 'POUŤ', '#7c1f1f'); s.arch(104, -190, 1, 9, 'POUŤ', '#7c1f1f');
  wheel(k, 178, -194, 11); carousel(k, 126, -180, 6.5, RED); carousel(k, 200, -112, 5, BLUE);
  // Helter-skelter: stairs up a tower, slides down from it
  { const [x, z, h] = [200, -184, 6]; k.box(x - 2, y + h - 0.3, z - 2, x + 2, y + h, z + 2, 'wood', YEL); for (const a of [-1.8, 1.8]) for (const b of [-1.8, 1.8]) k.box(x + a - 0.2, y - 0.3, z + b - 0.2, x + a + 0.2, y + h + 2.6, z + b + 0.2, 'wood', RED);
    k.prop('lm_oct_roof', x, y + h + 2.5, z, 0, { r: 3.1, h: 2.4, c: RED, under: YEL }); k.cylinder(x, z, y + h + 2.5, y + h + 3.6, 2.6, 'wood');
    k.zigzag(x - 2.02, z - 1.4 + 4.6, 2, 3, 2, 4, 1.5, 'wood', 0xb98d55, y); k.box(x - 3.6, y + h - 0.2, z - 2, x - 2, y + h, z + 0.6, 'wood', 0xb98d55);
    k.ramp(x - 0.9, y, z + 2, x + 0.9, y + h, z + 13, 'z-', 'plain', BLUE, { tag: 'metal' }); for (const a of [-1, 0.9]) k.box(x + a, y + h, z + 1.9, x + a + 0.1, y + h + 0.9, z + 2, 'plain', RED, { tag: 'metal' }); k.sign(x, y + h + 1.9, z - 2.1, 0, 3.6, 0.8, 'TOBOGAN', '#2f72b8', '#ffffff'); }
  // Circus tent: striped walls, four ways in, a ring with podiums
  { const [x0, z0, x1, z1] = [160, -148, 184, -128], h = 4.2, xm = 172, zm = -138, C = [0xd1452f, 0xf6efe0];
    k.rect(x0, z0, x1, z1, 'sand', { c: 0xd9b27a });
    for (let i = 0; i < 12; i++) for (const z of [z0, z1 - 0.3]) { const x = x0 + i * 2; if (i === 5 || i === 6) { k.box(x, y + 3, z, x + 2, y + h, z + 0.3, 'plain', C[i % 2], { tag: 'cloth', bottom: true }); continue; } k.box(x, y, z, x + 2, y + h, z + 0.3, 'plain', C[i % 2], { tag: 'cloth' }); }
    for (let i = 0; i < 10; i++) for (const x of [x0, x1 - 0.3]) { const z = z0 + i * 2; if (i === 4 || i === 5) { k.box(x, y + 3, z, x + 0.3, y + h, z + 2, 'plain', C[i % 2], { tag: 'cloth', bottom: true }); continue; } k.box(x, y, z, x + 0.3, y + h, z + 2, 'plain', C[i % 2], { tag: 'cloth' }); }
    const o = { side: ['plain', C[0]], tag: 'cloth' }; k.ramp(x0 - 0.5, y + h, z0 - 0.5, x1 + 0.5, y + h + 4, zm, 'z+', 'plain', C[0], o); k.ramp(x0 - 0.5, y + h, zm, x1 + 0.5, y + h + 4, z1 + 0.5, 'z-', 'plain', C[1], o); k.box(x0, y + h - 0.1, z0, x1, y + h, z1, 'plain', 0xe8c89a, { tag: 'cloth', bottom: true });
    for (const x of [165, 179]) { k.prop('pole', x, y, zm, 0, { h, r: 0.18, c: YEL }); k.cylinder(x, zm, y, y + h, 0.18, 'wood'); k.prop('flag', x, y + h + 4, zm, 0, { h: 3, c: BLUE }); }
    for (const [a, b, c, hh] of [[168, -143, RED, 1], [176, -143, BLUE, 1.4], [166, -132, YEL, 1.2], [178, -132, GREEN, 0.9]]) { k.prop('pole', a, y, b, 0, { h: hh, r: 0.9, c }); k.cylinder(a, b, y, y + hh, 0.85, 'wood'); } k.prop('hoop', xm, y - 0.4, zm, PI / 2, { c: RED });
    for (const z of [z0 - 0.1, z1 + 0.1]) k.sign(xm, y + 3.7, z, z < zm ? 0 : 2, 8, 0.9, 'CIRKUS HAFANO', '#23456b', '#ffe7a8'); }
  // Haunted castle: a dark maze of three rooms
  t.shell(192, -152, 212, -134, { h: 4.2, c: 0x5a5266, mat: 'stone', windows: false, doors: [['w', -143, 2.4], ['e', -147], ['s', 197], ['n', 207]], rim: '', stairs: 'n', floor: ['stone', 0x4a4450], sign: ['w', 'HRAD HRŮZY', '#1c1c1c', '#c8e03a'] });
  k.box(198.5, y, -151.7, 198.9, y + 4.2, -145, 'plaster', 0x6a4a5a); k.box(205, y, -147, 205.4, y + 4.2, -134.3, 'plaster', 0x4a5a6a); k.box(198.9, y, -141, 202, y + 4.2, -140.6, 'plaster', 0x5a4a6a); k.box(208, y, -141, 209.4, y + 1.3, -139, 'crate', 0x7a5a3a);
  for (let i = 0; i < 10; i++) for (const z of [-152, -134.6]) k.box(192 + i * 2, y + 4.5, z, 193 + i * 2, y + 5.5, z + 0.6, 'stone', 0x5a5266); for (const [a, b] of [[191.6, -152.4], [191.6, -133.6], [212.4, -133.6]]) { k.prop('pole', a, y, b, 0, { h: 7.4, r: 1.3, c: 0x4e4658 }); k.cylinder(a, b, y, y + 7.4, 1.25, 'stone'); }
  // Bumper cars under a roof
  { const [x0, z0, x1, z1] = [134, -212, 158, -198]; k.rect(x0, z0, x1, z1, 'asphalt', { c: 0x4f5668 }); k.box(x0, y + 4, z0, x1, y + 4.4, z1, 'plain', BLUE, { tag: 'metal', bottom: true }); for (const x of [x0, 145.7, x1 - 0.6]) for (const z of [z0, z1 - 0.6]) k.box(x, y, z, x + 0.6, y + 4, z + 0.6, 'metal', YEL);
    for (const [a, b, c, d] of [[x0 + 0.6, z0, 143, z0 + 0.3], [149, z0, x1 - 0.6, z0 + 0.3], [x0 + 0.6, z1 - 0.3, 143, z1], [149, z1 - 0.3, x1 - 0.6, z1]]) k.box(a, y, b, c, y + 0.8, d, 'plain', RED, { tag: 'wood' });
    for (const [x, z, q, c] of [[138, -208, 0, RED], [142, -203, 1, GREEN], [147, -207, 0, YEL], [152, -203, 1, PURPLE], [155, -208, 0, BLUE]]) { k.prop('lm_ball_pool', x, y, z, q * PI / 2, { w: 1.7, d: 2.2 }); k.local(x, z, q, -0.85, y, -1.1, 0.85, y + 0.65, 1.1, 'metal'); void c; }
    for (const z of [z0 - 0.1, z1 + 0.1]) k.sign(146, y + 4.2, z, z < -205 ? 0 : 2, 10, 0.8, 'AUTODROM', '#7c1f1f', '#ffe7a8'); }
  // Shooting gallery and a row of stalls, benches and tables in front of them
  t.shell(112, -216, 126, -206, { h: 3.4, c: 0xe6c8a0, mat: 'wood', open: 's', doors: [['n', 119], ['w', -211]], windows: false, inside: 'store', sign: ['s', 'STŘELNICE – NA KACHNY NE', '#7c1f1f'] });
  [[140, -166, 2, RED], [146, -166, 2, YEL], [152, -166, 2, BLUE], [160, -166, 2, GREEN], [186, -166, 2, PURPLE], [116, -164, 2, YEL], [164, -120, 0, RED], [170, -120, 0, GREEN], [184, -104, 0, YEL], [190, -122, 1, BLUE]].forEach(([x, z, q, c]) => k.stall(x, z, q, c));
  for (const [a, b] of [[[140, y + 4, -170], [160, y + 4, -170]], [[160, y + 4, -170], [178, y + 4.4, -178]], [[164, y + 4, -124], [190, y + 4, -124]], [[126, y + 6, -180], [140, y + 4, -170]]]) k.garland(a, b, 0.8);
  for (const [x, z] of [[140, -170], [160, -170], [190, -124.6], [164, -124.6], [112, -200], [206, -170], [160, -104], [212, -102]]) p.lamp(x, z);
  for (const [x, z] of [[144, -173], [152, -174], [166, -112], [176, -110], [134, -170]]) { p.thing('table', x, z, 0, [1.9, 0.8, 1.5], 'wood', {}, y); k.prop('parasol', x, y, z, 0, { c: x % 4 ? YEL : RED }); k.cylinder(x, z, y + 0.8, y + 2.9, 0.06, 'metal'); }
  for (const [x, z] of [[166, -206], [188, -210], [170, -214], [184, -206]]) k.crate(x, z, 1.4); s.tyres(134, -192, 3); s.tyres(150, -190, 4); k.prop('lm_ball_pool', 158, y, -184, 0, { w: 6, d: 5 }); for (const [a, b, c, d] of [[155, -186.5, 161, -186.2], [155, -181.8, 161, -181.5], [155, -186.2, 155.3, -181.8], [160.7, -186.2, 161, -181.8]]) k.solid(a, y, b, c, y + 0.62, d, 'cloth');
  // Caravans of the showmen
  for (const [x, z, q, c] of [[132, -222, 1, 0xf0dca6], [141, -222, 1, 0xa8c4d4], [196, -210, 1, 0xe6b8a8], [212, -166, 0, 0xc9d29a], [212, -178, 0, 0xf0dca6]]) k.car(x, z, q, c, true); p.container(206, -196, 0, RED); p.container(172, -222, 1, BLUE); p.container(172, -222, 1, YEL, y + 2.6); k.crate(177, -221, 1.4); k.crate(148, -222, 1.2);
  // Balloon on a hill
  { const [x, z] = [108, -118], b = k.h(x, z); k.prop('ball2', x, b + 14, z, 0, { r: 5.2, c: RED }); k.box(x - 1.3, b + 0.2, z - 1.3, x + 1.3, b + 1.3, z + 1.3, 'crate', 0xb98350); for (const [i, j] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) k.prop('cable', x + i, b + 1.3, z + j, 0, { b: [x + i * 2.4, b + 10.2, z + j * 2.4], sag: 0 }); for (const [i, j] of [[-6, 3], [6, 3], [0, -6]]) k.prop('cable', x + i, k.h(x + i, z + j), z + j, 0, { b: [x, b + 1.2, z], sag: 0 }); }
  s.clutter([88, -146, 142, -98], 14, ['rock', 'log', 'bale', 'bale', 'bush']); s.grove([88, -146, 143, -98], 34, { clear: (x, z) => Math.hypot(x - 108, z + 118) > 9 });
  s.grove([156, -86, 216, -86], 0);
}

function allotments(k, p, t, s) {
  const y = G, C = [0x8fae7a, 0xc98d5a, 0x7a9cb5, 0xc6b15a, 0xb07a6a, 0xd0b48a];
  // Plots of 14 x 15 m: [x, z, what]
  const plot = (x, z, i, w = 14, d = 15) => {
    const c = C[i % 6], left = i % 2, hx = left ? x + 1.4 : x + w - 7.4, hz = Math.floor((z + (i % 3 ? 1.6 : 7)) / 2) * 2, X = Math.round(hx / 2) * 2;
    t.shell(X, hz, X + 6, hz + 6, { h: 2.7, c, mat: 'wood', roof: 1.8, roofC: [0x6d5a4c, RED, 0x50606c][i % 3], doors: [[left ? 'e' : 'w', hz + 3], ['s', X + 3]], windows: false, inside: i % 2 ? 'store' : 'flat' });
    t.yard(x, z, x + w, z + d, { style: i % 3 ? 'fence' : 'hedge', h: i % 3 ? 1.1 : 1.6, c: i % 3 ? [0xf0ece0, 0x8a6a48][i % 2] : undefined, gaps: [['n', x + 5, x + 9], ['s', x + 5, x + 9], [left ? 'e' : 'w', z + 3, z + 7]] });
    const bx = left ? x + w - 5.6 : x + 1.2; for (let b = 0; b < 3; b++) if (Math.abs(z + 1.6 + b * 4.6 - z - 5) > 2.6 || b === 2) s.bed(bx, z + 1.4 + b * 4.6, bx + 4, z + 2.9 + b * 4.6, i % 4 ? 'flowers' : 'greenBush');
    k.barrel(left ? x + w - 1 : x + 1, z + d - 1.2, 0x3b6ea8);
  };
  k.rect(158, 8, 216, 56, 'dirt', { soft: 1, c: 0xb39a72 }); k.rect(158, -56, 216, -10, 'dirt', { soft: 1, c: 0xb39a72 });
  let i = 0;
  for (const z of [-54, -34]) for (const x of [158, 178, 198]) if (!(z === -34 && x === 178)) plot(x, z, i++);
  for (const z of [10, 30]) for (const x of [158, 178, 198]) if (!(z === 10 && x === 198)) plot(x, z, i++);
  for (const [x, z] of [[90, -26], [108, -26], [126, -26]]) plot(x, z, i++, 14, 17);
  // Clubhouse with a terrace, greenhouses, an orchard, beehives, giant pumpkins
  t.shell(178, -32, 194, -20, { h: 3.4, c: 0xf0dca6, mat: 'wood', roof: 3, roofC: RED, doors: [['n', 187, 2.4], ['s', 185], ['w', -25]], inside: 'pub', sign: ['s', 'KLUBOVNA ZAHRÁDKÁŘŮ', '#25522f'] });
  k.box(180, y, -20, 192, y + 0.3, -15.6, 'wood', 0xa87a48); for (const x of [182, 190]) p.thing('table', x, -17.6, 0, [1.9, 0.8, 1.5], 'wood', {}, y + 0.3);
  s.greenhouse(200, 11, 206, 25); s.greenhouse(208, 11, 214, 25);
  for (let a = 0; a < 5; a++) for (const z of [62, 68]) { const x = 184 + a * 4; k.box(x - 0.5, y, z - 0.5, x + 0.5, y + 1.1, z + 0.5, 'plain', [0xe8c46a, 0x8fb0c4, 0xe0a184][(a + z) % 3], { top: ['plain', 0x8a8d92], tag: 'wood' }); }
  for (const [x, z, r] of [[162, 66, 1.1], [166, 72, 0.8], [170, 64, 1.4], [175, 71, 1], [160, 76, 0.9], [170, 78, 1.2], [164, 84, 1.3], [176, 84, 0.8]]) { k.prop('ball2', x, y + r * 0.8, z, k.range(0, 6), { r, c: 0xe07a26 }); k.cylinder(x, z, y, y + r * 1.75, r * 0.85, 'wood'); }
  k.rect(158, 60, 180, 90, 'dirt', { soft: 1, c: 0x8f7048 }); t.yard(157, 59, 181, 91, { style: 'fence', h: 1, gaps: [['w', 70, 76], ['e', 72, 78], ['n', 166, 172], ['s', 164, 170]] }); k.sign(169, y + 2.4, 58.6, 0, 6, 0.9, 'DÝNĚ ROKU', '#e07a26', '#ffffff', { thick: 0.1 }); for (const x of [166.4, 171.6]) { k.prop('pole', x, y, 58.7, 0, { h: 2.9, r: 0.08, c: W }); k.cylinder(x, 58.7, y, y + 2.9, 0.08, 'wood'); }
  // Water tower one can climb
  { const [x, z] = [208, 82]; for (const a of [-2, 2]) for (const b of [-2, 2]) k.box(x + a - 0.2, y - 0.3, z + b - 0.2, x + a + 0.2, y + 7.2, z + b + 0.2, 'wood', 0x6e5236); k.box(x - 3, y + 7.2, z - 3, x + 3, y + 7.5, z + 3, 'wood', W); k.prop('pole', x, y + 7.5, z, 0, { h: 3.6, r: 2.1, c: 0x7a5a3a }); k.cylinder(x, z, y + 7.5, y + 11.1, 2.05, 'wood'); k.prop('lm_oct_roof', x, y + 11, z, 0, { r: 2.6, h: 1.4, c: RED, under: W }); k.zigzag(x + 3.02, z - 1.5, 0, 3, 2.5, 4.4, 1.5, 'wood', 0xb98d55, y); k.box(x + 3, y + 7.3, z + 1.4, x + 6, y + 7.5, z + 3, 'wood', 0xb98d55); }
  k.box(160, y, -78, 164, y + 1.4, -74, 'wood', 0x7b5230, { top: ['plain', 0x4a3a2a] }); k.box(165, y, -78, 169, y + 1.4, -74, 'wood', 0x7b5230, { top: ['plain', 0x5d6a34] }); s.wrecks(178, -74, 1, 1); k.crate(184, -76, 1.4); k.crate(185.6, -76, 1); s.tyres(190, -72, 3); k.box(200, y, -80, 212, y + 2.8, -73, 'wood', 0x9a6f45, { top: ['plain', 0x6d5a4c] }); k.ramp(194, y, -80, 200, y + 2.8, -77, 'x+', 'wood', W);
  // Between the core and the ring: orchard in rows, a shed for the truck
  for (let a = 0; a < 5; a++) for (let b = 0; b < 4; b++) { const x = 90 + a * 7, z = 10 + b * 7.4; if (k.free(x, z, 1.6)) p.tree(b % 2 ? 'gold' : 'autumn', x, z, 0.72); }
  t.shell(124, 14, 144, 30, { h: 4, c: 0x9a5a42, mat: 'wood', roof: 3.4, roofC: 0x6d5a4c, windows: false, doors: [['e', 23, 4.4], ['w', 21, 4.4], ['s', 131]], inside: 'hall', sign: ['e', 'MOŠTÁRNA', '#7c1f1f'] });
  for (const [x, z] of [[120, 12], [118, 34], [128, 36], [140, 38]]) k.box(x - 1.1, y, z - 0.8, x + 1.1, k.h(x, z) + 1.2, z + 0.8, 'crate', 0xc9935a); for (const [x, z] of [[122, 32], [123, 33.2], [121.4, 33.6]]) k.barrel(x, z, 0x7a4a2a);
  t.field(88, 46, 114, 80, { bales: 8 }); s.arch(154, -2, 1, 9, 'ZAHRÁDKY', '#25522f'); k.crate(118, 52, 1.4); k.crate(90, 86, 1.3);
  s.grove([88, -56, 146, -37], 20, { kinds: ['gold', 'autumn'] }); s.clutter([88, -58, 146, -38], 8, ['bale', 'log', 'rock', 'crate']); s.clutter([184, 60, 218, 100], 5, ['crate', 'bale']); s.grove([184, 74, 202, 100], 8); s.clutter([86, 36, 146, 58], 5, ['bale', 'crate', 'log']); s.grove([84, 84, 146, 100], 14);
}

function beachSide(k, p, t, s) {
  const { x: LX, z: LZ } = LAKE;
  k.rect(128, 154, 162, 224, 'sand', { soft: 1.6 }); k.circle(150, 160, 14, 'sand', { soft: 1.6 }); k.circle(158, 220, 12, 'sand', { soft: 1.6 });
  s.landmark('dogpark', 'pond', 196, 136, 0, { ground: 'stone', tex: 'cobble', c: 0xb0a48e });
  // Beach: parasols, towels, volleyball, cabins, a bar
  const D = [RED, BLUE, YEL, GREEN, 0xe07a3a];
  [[146, 168], [150, 176], [147, 184], [151, 192], [146, 200], [152, 208], [158, 216], [138, 176], [139, 192], [156, 158]].forEach(([x, z], i) => { const y = k.h(x, z); k.prop('parasol', x, y - 0.3, z, 0, { c: D[i % 5] }); k.cylinder(x, z, y, y + 1.9, 0.06, 'metal'); k.prop('towel', x + 1.4, y + 0.02, z + 0.6, 0.3, { c: D[(i + 2) % 5] }); k.prop('towel', x - 1.5, y + 0.02, z - 0.3, -0.2, { c: D[(i + 1) % 5] }); });
  p.thing('volley', 134, 184, 1, [6, 2.4, 0.2], 'cloth', {}); for (const [x, z] of [[142, 180], [144, 206], [148, 164]]) k.prop('sandcastle', x, k.h(x, z), z, 0, {});
  for (let i = 0; i < 6; i++) { const z = 196 + i * 3; k.box(128, k.h(128, z) - 0.3, z, 130.4, k.h(128, z) + 2.4, z + 2.4, 'wood', D[i % 5], { top: ['plain', 0xf4f0e4] }); k.prop('door', 130.44, k.h(128, z), z + 1.2, -PI / 2, { c: 0xf4f0e4 }); }
  t.shell(120, 178, 128, 192, { h: 3, c: 0xe8c878, mat: 'wood', open: 'e', doors: [['w', 185], ['n', 125], ['s', 125]], inside: 'pub', stairs: 'n', windows: false, sign: ['e', 'BAR U MOKRÉHO PSA', '#2f6a6a', '#ffe7a8'] });
  s.arch(121, 154, 0, 9, 'PSÍ PLÁŽ', '#2f72b8');
  // Pier with a diving tower, raft, island with the biggest duck of the lake
  s.pier(150, 188, 171, 191, 1); k.ramp(145.6, k.h(145, 189.5) - 0.1, 188, 150, 1, 191, 'x+', 'wood', W);
  { const x = 169, z = 193, y = 1; s.pier(167, 191, 171, 196, y); k.box(x - 1.5, y + 3.2, z - 0.5, x + 1.5, y + 3.4, z + 4.5, 'wood', YEL); for (const a of [-1.3, 1.3]) for (const b of [-0.3, 2.8]) k.box(x + a - 0.12, y, z + b - 0.12, x + a + 0.12, y + 4.3, z + b + 0.12, 'metal', 0xf4f0e4); k.ramp(x - 1.5, y, 185, x + 1.5, y + 3.4, 192.5, 'z+', 'wood', W, { steps: true }); s.pier(167.4, 184, 170.6, 188, y); }
  k.box(178, -0.2, 172, 184, 0.35, 178, 'wood', W); k.barrel(179, 173, BLUE, 0.35);
  { const x = LX + 2, z = LZ - 2, y = k.h(x, z); k.prop('ball2', x, y + 2, z, 0.6, { r: 2.3, c: 0xf0c040 }); k.cylinder(x, z, y, y + 4.2, 2.1, 'cloth'); k.rock(x - 5, z + 3, 1.3, 1.2); k.rock(x + 4, z - 4, 1.5, 1.5); p.thing('doghouse', x + 1, z + 5, 0, [1.9, 1.35, 2.1], 'wood', { c: RED }); k.prop('flag', x - 4, k.h(x - 4, z - 3), z - 3, 0, { h: 6, c: RED }); k.cylinder(x - 4, z - 3, y - 1, y + 5, 0.08, 'metal'); }
  for (const [x, z, q, c] of [[200, 174, 0, RED], [174, 206, 1, BLUE], [210, 202, 0, GREEN], [178, 164, 1, YEL]]) p.thing('rowboat', x, z, q, [1.7, 0.75, 4], 'wood', { c }, -0.3);
  // Anglers' huts in the reeds of the east bank, a jetty
  for (const [x, z, c] of [[214, 214, 0x8fae7a], [190, 224.5, 0xc98d5a]]) if (k.free(x, z, 2)) p.house(x - 2, z - 2, x + 2, z + 2, 2.5, 1.5, 'x', c, { mat: 'wood', roofC: 0x6d5a4c, over: 0.2 });
  s.pier(211, 186, 220, 188.4, 0.95); k.ramp(220, k.h(224, 187) - 0.2, 186, 223, 0.95, 188.4, 'x-', 'wood', W); s.pier(186, 212, 188.4, 221, 0.95);
  k.scatter(700, [LX - 40, LZ - 40, LX + 40, LZ + 40], (x, z) => { const y = k.h(x, z); return y > -0.5 && y < 0.35 && (x > 184 || z < 168) && k.free(x, z, 0.4); }, (x, z) => p.plant('reeds', x, z, k.range(0.6, 1)));
  for (const [x, z] of [[164, 170], [160, 206], [206, 166], [217, 202], [200, 218], [176, 160]]) k.rock(x, z, k.range(1, 1.7), k.range(0.8, 1.6));
  s.grove([198, 152, 226, 226], 26, { kinds: ['oak', 'gold', 'autumn'] }); s.grove([112, 196, 126, 224], 10); s.clutter([114, 156, 134, 174], 5, ['log', 'crate', 'table']);
  // Minigolf between the shop and the ring
  const y = G, lane = (x0, z0, x1, z1) => { k.rect(x0, z0, x1, z1, 'stone', { c: 0x4f8a4a }); for (const r of [[x0, z0, x1, z0 + 0.25], [x0, z1 - 0.25, x1, z1], x1 - x0 > z1 - z0 ? [x0, z0 + 0.25, x0 + 0.25, z1 - 0.25] : [x0, z0 + 0.25, x0 + 0.25, z1 - 0.25]]) k.box(r[0], y, r[1], r[2], y + 0.42, r[3], 'wood', RED); };
  lane(108, 92, 122, 95); lane(128, 92, 131, 106); lane(108, 102, 122, 105); lane(110, 112, 126, 115); lane(134, 112, 137, 126); lane(112, 122, 128, 125);
  { const [x, z] = [117, 98.6]; k.box(x - 1.6, y, z - 1.6, x + 1.6, y + 4, z + 1.6, 'plaster', 0xf4f0e4); k.prop('lm_oct_roof', x, y + 4, z, 0, { r: 2.6, h: 1.8, c: RED, under: W }); for (const [a, b] of [[4, 4], [-4, 4]]) k.prop('cable', x - a, y + 4.4 - b, z - 1.8, 0, { b: [x + a, y + 4.4 + b, z - 1.8], sag: 0 }); }
  for (const [x, z, r, c] of [[126, 99, 1.2, YEL], [120, 109, 1, RED], [131, 119, 1.3, BLUE], [106, 118, 0.9, 0xf4f0e4]]) { k.prop('ball2', x, y + r - 0.1, z, k.range(0, 6), { r, c }); k.cylinder(x, z, y, y + r * 1.8, r * 0.9, 'cloth'); }
  k.ramp(118, y, 116.5, 123, y + 1.6, 119.5, 'x+', 'wood', GREEN); k.box(123, y, 116.5, 125, y + 1.6, 119.5, 'wood', YEL); t.shell(136, 90, 144, 98, { h: 3, c: 0x8fb7c4, mat: 'wood', roof: 1.8, roofC: RED, doors: [['w', 93], ['s', 141]], inside: 'store', sign: ['w', 'MINIGOLF', '#25522f'] });
  t.yard(104, 88, 146, 130, { style: 'fence', h: 1, c: 0xf0ece0, gaps: [['n', 118, 126], ['s', 116, 124], ['w', 104, 110], ['e', 99, 110]] });
}

function arena(k, p, t, s) {
  const y = G;
  s.landmark('dogpark', 'agility', -26, 186, 0, { ground: 'dirt', c: 0xb8925c, tex: undefined });
  s.arch(8.5, 158, 0, 10, 'MISTROVSTVÍ PSŮ', '#2f72b8', '#ffffff');
  // Two training courses east of the way
  k.rect(18, 160, 52, 184, 'dirt', { soft: 1, c: 0xb8925c }); k.rect(60, 158, 100, 184, 'dirt', { soft: 1, c: 0xa8b060 });
  zoned(k, 24, 164, 31, 169, y, y + 3.4, 'x+', BLUE); zoned(k, 31, 164, 38, 169, y, y + 3.4, 'x-', BLUE);
  zoned(k, 22, 176, 27, 178, y, y + 2.4, 'x+', RED); k.box(27, y + 2.2, 176, 41, y + 2.4, 178, 'wood', YEL); for (const x of [28, 34, 40]) k.box(x - 0.2, y, 176.2, x + 0.2, y + 2.2, 177.8, 'metal', RED); zoned(k, 41, 176, 46, 178, y, y + 2.4, 'x-', RED);
  for (const [x, z, h] of [[46, 164, 1], [46, 170, 0.8], [66, 164, 1], [72, 164, 0.8], [78, 164, 1.1], [84, 164, 0.7]]) p.thing('hurdle', x, z, 1, [2.6, h, 0.3], 'wood', { h, c: x % 4 ? RED : BLUE }, y);
  for (const [x, z, len, c] of [[72, 176, 12, PURPLE], [90, 172, 9, YEL]]) { const e = len / 2, r = 1.5; k.prop('tunnel', x, y, z, PI / 2, { len, r, c }); for (const [a, b, u, v] of [[-r - 0.1, -r + 0.14, y, y + 2.9], [r - 0.14, r + 0.1, y, y + 2.9], [-r + 0.14, r - 0.14, y + 2.6, y + 2.9]]) k.solid(x - e, u, z + a, x + e, v, z + b, 'cloth'); }
  for (let i = 0; i < 9; i++) { const x = 62 + i * 2.6; k.prop('pole', x, y, 181, 0, { h: 2.2, r: 0.09, c: i % 2 ? RED : 0xf4f0e4 }); k.cylinder(x, 181, y, y + 2.2, 0.09, 'wood'); }
  t.yard(16, 157, 54, 186, { style: 'fence', h: 1, c: 0xf0ece0, gaps: [['w', 166, 176], ['s', 30, 38], ['n', 36, 42], ['e', 168, 174]] }); t.yard(58, 156, 102, 186, { style: 'fence', h: 1, c: 0xf0ece0, gaps: [['w', 168, 174], ['s', 76, 84], ['n', 76, 84], ['e', 166, 174]] });
  // Stand for the audience, podium, lights
  for (let i = 0; i < 5; i++) k.box(20, y, 189 + i * 1.3, 46, y + 0.42 * (i + 1), 190.3 + i * 1.3, 'wood', i % 2 ? BLUE : 0xf0ece0); k.box(20, y, 195.5, 46, y + 3.4, 196, 'wood', BLUE); k.sign(33, y + 2.7, 196.1, 2, 12, 1, 'TRIBUNA HLAFÍK', '#2f72b8', '#ffffff');
  k.box(20, y + 5, 188.4, 46, y + 5.3, 196.4, 'plain', RED, { tag: 'metal', bottom: true }); for (const x of [20.4, 33, 45.6]) for (const z of [188.8, 196.2]) { k.prop('pole', x, y, z, 0, { h: 5, r: 0.14, c: 0xf0ece0 }); k.cylinder(x, z, y, y + 5, 0.14, 'metal'); }
  for (const [x, h, c] of [[-24, 0.9, YEL], [-22, 0.45, 0xc9ced4], [-26, 0.35, 0xb87333]]) k.box(x - 1, y, 206, x + 1, y + h, 208, 'wood', c);
  for (const [x, z] of [[-48, 170], [-4, 170], [56, 160], [56, 184], [104, 158]]) if (k.free(x, z, 0.6)) { k.prop('lm_floodlight', x, y, z, 0, { h: 12 }); k.cylinder(x, z, y, y + 12, 0.4, 'metal'); }
  // Camp of the competitors in the south, on both sides of the way
  [[-52, 206, 0], [-40, 208, 1], [20, 204, 0], [28, 210, 1], [38, 204, 0], [58, 208, 0], [68, 204, 1], [78, 210, 0], [88, 206, 0]].forEach(([x, z, q], i) => s.tent(x, z, q, [0xe07a3a, 0x3f8a6a, 0x3b6ea8, 0xc8372d, 0xe0a526][i % 5], 3.4, 4.6, 2.2));
  for (const [x, z] of [[33, 206], [73, 210]]) { k.prop('lm_campfire', x, y, z, 0, {}); k.cylinder(x, z, y, y + 0.5, 0.7, 'stone'); for (const [a, b, q] of [[-2.6, 0, 1], [2.6, 0, 3]]) k.bench(x + a, z + b, q); }
  for (const [x, z, q, c] of [[48, 206, 0, 0xf0dca6], [96, 198, 1, 0xa8c4d4], [62, 196, 1, 0xe6b8a8], [80, 196, 1, 0xf0ece0]]) k.car(x, z, q, c, true); for (const [x, z] of [[52, 200], [90, 190], [70, 192]]) { p.thing('table', x, z, 0, [1.9, 0.8, 1.5], 'wood', {}, y); k.prop('parasol', x, y, z, 0, { c: YEL }); k.cylinder(x, z, y + 0.8, y + 2.9, 0.06, 'metal'); }
  // North of the ring: car park, kiosks, exhibition hall, warm-up meadow
  k.rect(-62, 88, -38, 144, 'asphalt', { c: 0x77787c }); const P = [0xb7372f, 0x2f62a3, 0xd9d9d9, 0x2f6b4d, 0xd8a12a, 0x8c5a9e];
  for (let i = 0; i < 14; i++) for (const [j, x] of [-58.6, -41.4].entries()) { const z = 91 + i * 3.8; k.mark(x - 2.4, z - 1.96, x + 2.4, z - 1.84); if ((i * 5 + j * 3) % 7 < 3) k.car(x, z, 1 + 2 * j, P[(i + j) % 6], i % 6 === 5); }
  t.shell(-24, 118, -2, 140, { h: 4.6, c: 0x5a7d9a, mat: 'metal', roof: 3, roofC: 0x6a6f76, windows: false, doors: [['s', -13, 4.4], ['n', -13, 4.4], ['w', 129], ['e', 127, 3]], inside: 'hall', sign: ['s', 'VÝSTAVA PSŮ', '#23456b'] });
  for (const [x, z, q, c] of [[-20, 112, 0, RED], [-12, 112, 0, YEL], [50, 128, 1, GREEN], [50, 136, 1, BLUE], [68, 128, 3, RED]]) k.stall(x, z, q, c); k.rect(-24, 92, 2, 116, 'stone', { tex: 'cobble', soft: 0.5 });
  k.prop('bandstand', -10, y, 101, 0, {}); k.cylinder(-10, 101, y, y + 0.9, 3.6, 'stone'); for (let i = 0; i < 6; i++) { const a = (i + 0.5) * PI / 3; k.cylinder(-10 + Math.cos(a) * 3.2, 101 - Math.sin(a) * 3.2, y + 0.9, y + 3.8, 0.12, 'metal'); } k.cylinder(-10, 101, y + 3.8, y + 4.2, 3.8, 'wood'); k.ramp(-15.1, y, 100, -13.3, y + 0.9, 102, 'x+', 'stone', 0xb9b3a8, { steps: true });
  for (const [x, z] of [[56, 100], [62, 106], [54, 114]]) { p.thing('table', x, z, 0, [1.9, 0.8, 1.5], 'wood', {}, y); k.prop('parasol', x, y, z, 0, { c: RED }); k.cylinder(x, z, y + 0.8, y + 2.9, 0.06, 'metal'); }
  t.shell(52, 86, 68, 96, { h: 3.2, c: 0xf0ece0, doors: [['s', 57], ['s', 65], ['w', 91], ['e', 91]], inside: 'shop', stairs: 'n', sign: ['s', 'REGISTRACE ŠTĚKÁNÍ', '#7c1f1f'] });
  s.lookout(30, 112, 0, 4.8); s.clutter([14, 86, 37, 144], 8, ['log', 'rock', 'bale', 'crate']); s.grove([14, 86, 37, 144], 20, { clear: (x, z) => Math.hypot(x - 30, z - 112) > 7 }); s.clutter([-62, 158, -48, 200], 4, ['bale', 'crate']); s.grove([-56, 210, 104, 219], 14);
}

function boneHill(k, p, t, s) {
  s.landmark('dogpark', 'bonepark', -184, 184, 0, { ground: 'dirt', c: 0xb39a72, tex: undefined });
  // Dig: a pit with giant bones, a crane, tents of the scientists
  const y = 0.5; k.rect(-141, 102, -97, 138, 'dirt', { soft: 1.4, c: 0xa87f52 });
  const bone = (x, z, sc, turned) => { k.prop('bone', x, k.h(x, z) + 0.4 * sc, z, turned ? PI / 2 : 0, { s: sc, c: 0xf0e6cc }); const [a, b] = turned ? [0.4, 1.35] : [1.35, 0.4]; k.solid(x - a * sc, y - 0.2, z - b * sc, x + a * sc, y + 0.8 * sc, z + b * sc, 'wood'); };
  bone(-130, 112, 2.6); bone(-109, 109, 2, true); bone(-122, 129, 2.2, true); bone(-106, 132, 2.2); bone(-112, 117, 1.4);
  for (let i = 0; i < 6; i++) { const x = -136 + i * 2.2, h = 3.4 - Math.abs(i - 2.4) * 0.45; for (const z of [119.4, 124.6]) k.box(x - 0.25, y - 0.2, z - 0.25, x + 0.25, y + h, z + 0.25, 'plain', 0xf0e6cc, { tag: 'wood' }); k.box(x - 0.25, y + h, 119.4, x + 0.25, y + h + 0.45, 124.6, 'plain', 0xf0e6cc, { tag: 'wood', bottom: true }); } // ribs
  k.ramp(-108, y, 122, -105, y + 1.4, 125, 'x+', 'wood', W); k.box(-105, y, 122, -101, y + 1.4, 125, 'wood', W); k.crate(-102, 123.5, 1.1, y + 1.4); k.crate(-116, 106, 1.3); k.crate(-117.4, 106.2, 0.9); k.crate(-101, 112, 1.4); k.barrel(-101, 115, BLUE);
  p.thing('lm_generator', -112, 126.5, 0, [2.5, 1.5, 1.45], 'metal', {}, y); s.tent(-126, 106, 1, 0xc9bc98, 4, 6, 2.6); s.tent(-101, 107, 0, 0xc9bc98, 4, 5, 2.6);
  t.yard(-143, 100, -95, 140, { style: 'fence', h: 1.1, gaps: [['e', 114, 124], ['w', 108, 116], ['s', -122, -112], ['n', -110, -102]] });
  k.sign(-117, k.h(-117, 142) + 3, 141.4, 2, 8, 1, 'VYKOPÁVKY – NEHRABAT!', '#7c1f1f', '#ffe7a8', { thick: 0.12 }); for (const x of [-120.6, -113.4]) { const b = k.h(x, 141.4); k.prop('pole', x, b, 141.4, 0, { h: 3.6, r: 0.1, c: W }); k.cylinder(x, 141.4, b, b + 3.6, 0.1, 'wood'); }
  // Museum at the foot, a camp fire place, a cave of logs, boulders on the slope
  t.shell(-138, 158, -120, 172, { y: k.h(-129, 165), h: 3.6, c: 0xd9b98a, doors: [['n', -129, 2.4], ['s', -125], ['e', 165]], inside: 'hall', roof: 3, roofC: 0x6d5a4c, sign: ['n', 'MUZEUM KOSTÍ', '#5a3a22'] });
  { const [x, z] = [-108, 190], b = k.h(x, z); k.prop('lm_campfire', x, b, z, 0, {}); k.cylinder(x, z, b, b + 0.5, 0.7, 'stone'); for (const [a, c, X] of [[0, -4, 1], [0, 4, 1], [-4.4, 0, 0], [4.4, 0, 0]]) { const l = 4; k.prop('log', x + a, k.h(x + a, z + c) + 0.4, z + c, 0, { len: l, r: 0.45, axis: X ? 'x' : 'z' }); const u = X ? l / 2 : 0.4, v = X ? 0.4 : l / 2; k.solid(x + a - u, b - 0.3, z + c - v, x + a + u, b + 0.8, z + c + v, 'wood'); } }
  s.lookout(-88, 176, 1, 7.2, { roof: 0x6d5a4c }); s.lookout(-206, 150, 2, 4.8);
  t.shell(-88, 198, -76, 208, { y: k.h(-82, 203), h: 3, c: 0x9a6f45, mat: 'wood', roof: 2.6, roofC: 0x6d5a4c, doors: [['w', 203], ['n', -81]], inside: 'flat', sign: ['w', 'HÁJOVNA', '#25522f'] });
  for (const [x, z, r, h] of [[-160, 180, 2.2, 2.4], [-164, 190, 1.6, 1.8], [-158, 172, 1.4, 1.5], [-184, 206, 2, 2.2], [-206, 196, 1.8, 2], [-190, 152, 2, 2.4], [-176, 162, 1.3, 1.2]]) if (k.free(x, z, r)) k.rock(x, z, r, h, k.h(x, z), 0x9a8f7c);
  const top = (x, z) => Math.hypot(x + 184, z - 184) > 22 && field.dist(x, z) > 5.6;
  s.clutter([-216, 112, -152, 220], 14, ['rock', 'log', 'bush', 'rock'], { clear: top }); s.grove([-217, 110, -66, 220], 130, { clear: top }); s.clutter([-146, 156, -66, 220], 12, ['rock', 'log', 'crate', 'bush']);
  s.grove([-146, 94, -84, 100], 4);
}

function scrapyard(k, p, t, s) {
  const y = G;
  k.rect(-215, -83, -157, -9, 'dirt', { soft: 1, c: 0x9a8468 }); k.rect(-215, 9, -157, 97, 'dirt', { soft: 1, c: 0x9a8468 });
  const wall = (x0, z0, x1, z1) => k.wall(x0, z0, x1, z1, 2.6, 'fencePanel', 0x8a7f74, 0.12);
  // Yard fence with gates for the truck on every side
  for (const [a, b, c, d] of [[-216, -84, -200, -84], [-192, -84, -174, -84], [-164, -84, -156, -84], [-216, -84, -216, -54], [-216, -44, -216, -8], [-156, -84, -156, -60], [-156, -48, -156, -26], [-156, -16, -156, -8], [-216, -8, -196, -8], [-186, -8, -168, -8], [-160, -8, -156, -8]]) wall(a, b, c, d);
  s.arch(-156, -54, 1, 11, 'ŠROTIŠTĚ U HAFANA', '#8a4b38', '#ffe7a8');
  // Rows of wrecks with lanes between them; the lanes along x = -190 and z = -50 are for the truck
  [[-210, -78, 1, 3], [-204, -78, 1, 2], [-184, -78, 1, 3], [-178, -78, 1, 2], [-210, -72, 1, 2], [-184, -72, 1, 1], [-208, -64, 1, 3], [-202, -64, 1, 1], [-182, -64, 1, 2], [-176, -64, 1, 3], [-208, -58, 1, 1], [-176, -58, 1, 1], [-170, -76, 0, 2], [-166, -76, 0, 3], [-162, -76, 0, 1], [-168, -64, 0, 2],
    [-208, -40, 1, 2], [-202, -40, 1, 3], [-208, -34, 1, 3], [-202, -34, 1, 1], [-210, -20, 0, 2], [-206, -20, 0, 1], [-202, -14, 1, 3], [-162, -40, 0, 1], [-162, -34, 0, 3], [-168, -14, 1, 2], [-180, -13, 1, 1]].forEach((w) => s.wrecks(...w));
  k.prop('crane', -176, y, -38, 0, { h: 22 }); k.box(-177, y, -39, -175, y + 1, -37, 'concrete', 0xb9b7b1); for (const a of [-0.45, 0.45]) for (const b of [-0.45, 0.45]) k.solid(-176 + a - 0.07, y + 1, -38 + b - 0.07, -176 + a + 0.07, y + 22, -38 + b + 0.07, 'metal');
  // Press hall, office on containers
  t.shell(-186, -34, -170, -18, { h: 5, c: 0x7f8b97, mat: 'metal', windows: false, doors: [['w', -27, 4.4], ['e', -27, 4.4], ['s', -175]], inside: 'store', stairs: 'n', sign: ['w', 'LIS', '#e0a526', '#1c1c1c'] });
  k.box(-180, y, -33.4, -175, y + 2, -30.4, 'metal', 0xe07a26); k.box(-179.4, y + 2, -32.8, -175.6, y + 2.8, -31, 'metal', 0x39423f);
  p.container(-160, -68, 0, 0x2f6db0); k.box(-162, y + 2.6, -72, -157, y + 5.2, -64, 'metal', 0xd8d0b8, { top: ['plain', 0x8a4b38] }); k.sign(-162.06, y + 4, -68, 1, 5, 0.9, 'KANCELÁŘ', '#23456b'); k.ramp(-164, y, -71, -162.4, y + 2.6, -66.4, 'z+', 'metal', 0x7f8b97, { steps: true }); k.box(-164, y + 2.4, -66.4, -162, y + 2.6, -64, 'metal', 0x7f8b97);
  for (const [x, z, n] of [[-196, -58, 4], [-197, -56.6, 3], [-196, -42, 3], [-170, -46, 4], [-171.4, -45.4, 2], [-212, -50, 3], [-188, -14, 3], [-172, -56, 3]]) s.tyres(x, z, n);
  for (const [x, z] of [[-198, -28], [-190, -40], [-164, -20]]) k.crate(x, z, 1.4); k.barrel(-189, -42, 0xb03a2e); k.barrel(-188.2, -42.4, 0x3b6ea8);
  // Yard of the guard dog
  t.yard(-214, 12, -180, 46, { style: 'iron', h: 2, gaps: [['e', 20, 28], ['s', -204, -196], ['w', 30, 36], ['n', -190, -184]] });
  p.house(-210, 16, -202, 26, 4, 2.6, 'z', 0xc98d5a, { mat: 'wood', roofC: RED, y, over: 0.4 }); k.prop('hole', -206, y, 26.03, PI, { s: 2.3 }); k.sign(-206, y + 3.7, 26.1, 2, 5, 0.8, 'BRUTUS', '#1c1c1c', '#ffd86b'); k.sign(-179.9, y + 1.4, 34, 3, 4, 0.8, 'POZOR ZLÝ PES', '#f0b429', '#1c1c1c');
  k.prop('bowl', -194, y, 20, 0, { r: 1.8, text: true }); k.cylinder(-194, 20, y, y + 1.1, 1.8, 'metal'); for (const [x, z, sc] of [[-190, 38, 1.6], [-208, 38, 1.4], [-196, 32, 1.2]]) { k.prop('bone', x, y + 0.4 * sc, z, 0, { s: sc, c: 0xf0e6cc }); k.solid(x - 1.35 * sc, y - 0.2, z - 0.4 * sc, x + 1.35 * sc, y + 0.8 * sc, z + 0.4 * sc, 'wood'); } p.thing('doghouse', -186, 16, 1, [1.9, 1.35, 2.1], 'wood', { c: BLUE }, y); s.wrecks(-184, 40, 0, 2);
  // Workshop and spare parts: shelves of containers with a way over them
  t.shell(-176, 14, -158, 34, { h: 4.6, c: 0xa9624c, mat: 'brick', doors: [['e', 23, 4.4], ['w', 25, 4.4], ['s', -167], ['n', -165]], inside: 'hall', stairs: 's', sign: ['e', 'AUTODÍLY A PSÍ BOUDY', '#1c1c1c', '#f0b429'] });
  const C = [0x8a4b38, 0x2f6db0, 0x4d6b57, 0xc8642d, 0x9c7a3a]; [[-210, 56, 0, 2], [-206, 56, 0, 1], [-198, 54, 1, 1], [-188, 54, 1, 2], [-210, 66, 0, 1], [-196, 66, 0, 2], [-186, 68, 1, 1], [-176, 56, 0, 2], [-168, 60, 0, 1], [-162, 60, 0, 2], [-206, 80, 1, 2], [-196, 80, 1, 1], [-180, 80, 0, 2], [-168, 78, 1, 1]].forEach(([x, z, q, n], i) => { for (let j = 0; j < n; j++) p.container(x, z, q, C[(i + j * 2) % 5], y + j * 2.6); });
  k.ramp(-203, y, 78.8, -199, y + 2.6, 81.2, 'x-', 'wood', W); k.ramp(-174, y, 45, -171, y + 2.2, 51, 'z+', 'wood', W); k.box(-174, y, 51, -171, y + 2.2, 53, 'crate', 0xc9935a);
  for (const [x, z, q, n] of [[-162, 88, 1, 2], [-170, 90, 1, 1], [-190, 90, 1, 3], [-202, 90, 1, 2], [-214, 88, 0, 1], [-158, 74, 0, 1], [-166, 44, 1, 1]]) s.wrecks(x, z, q, n); for (const [x, z] of [[-190, 60], [-182, 74], [-160, 50]]) s.tyres(x, z, 4);
  // Autocross between the core and the ring: a track of tyres and jumps
  const track = curve3([[-94, 20, G], [-116, 14, G], [-138, 20, G], [-140, 36, G], [-128, 44, G], [-114, 38, G], [-104, 50, G], [-91, 46, G], [-90, 32, G]], true, 5); k.path(track.map(([x, z]) => [x, z]), 7, 'dirt', { soft: 0.6, tracks: true, c: 0x9a7a54 }); s.reserve(track, 6);
  k.ramp(-131, y, 13.5, -127, y + 1.5, 19.5, 'x+', 'wood', YEL); k.ramp(-127, y, 13.5, -123, y + 1.5, 19.5, 'x-', 'wood', YEL);
  for (let i = 0; i < track.length - 1; i += 2) for (const d of [-4.6, 4.6]) { const [a, b] = track[i], [c, e] = track[i + 1], l = Math.hypot(c - a, e - b) || 1, x = a - (e - b) / l * d, z = b + (c - a) / l * d; if (k.free(x, z, 0.6) && track.every(([u, v]) => Math.hypot(u - x, v - z) > 4.2)) s.tyres(x, z, i % 4 ? 2 : 3); }
  k.box(-124, y, 26, -112, y + 1, 29, 'wood', 0xf0ece0); k.box(-124, y + 1, 27.5, -112, y + 2, 29, 'wood', RED); k.sign(-118, y + 1.5, 27.4, 0, 9, 0.8, 'AUTOKROS', '#1c1c1c', '#f0b429'); s.lookout(-104, 62, 0, 4.8, { roof: RED }); s.wrecks(-106, 26, 1, 1); s.wrecks(-126, 32, 0, 2);
  // Bus graveyard beside the shop
  for (const [x, z, q, c] of [[-108, -74, 0, 0xc8372d], [-103, -74, 0, 0xe0a526], [-94, -60, 1, 0x3f8a6a], [-96, -44, 0, 0x8a4b38]]) k.wagon(x, z, q, c); k.container(-108, -40, 0, 0x2f6db0); k.container(-108, -32, 0, 0xc8642d); k.container(-108, -36, 0, 0x2f7d4f, y + 2.6); s.wrecks(-92, -28, 1, 2); s.wrecks(-98, -18, 0, 1); s.tyres(-90, -20, 4); s.tyres(-106, -56, 3); s.tyres(-104.8, -55.6, 2); k.crate(-100, -34, 1.4); k.ramp(-104.6, y, -44, -102, y + 2.6, -38, 'z+', 'wood', W);
  s.clutter([-146, -54, -116, -8], 8, ['log', 'rock', 'crate', 'bale']); s.grove([-146, -56, -116, -6], 18); s.grove([-146, 62, -84, 68], 5);
}

function hotel(k, p, t, s) {
  const y = G;
  s.landmark('dogpark', 'kennel', -138, -192, 0, { ground: 'stone', c: 0xc0b49c });
  s.arch(-138, -156, 0, 8, 'HOTEL U ZLATÉ MISKY', '#7a2d4e', '#ffe7a8');
  // Parterre in front of the hotel
  k.rect(-160, -178, -118, -157, 'sand', { soft: 0.4, c: 0xd9c08c });
  for (const [a, b, c, d] of [[-158, -176, -144, -175], [-132, -176, -120, -175], [-158, -160, -144, -159], [-132, -160, -120, -159], [-158, -174, -157, -162], [-120, -174, -119, -162], [-152, -170, -146, -169], [-152, -166, -146, -165], [-130, -170, -124, -169], [-130, -166, -124, -165]]) p.hedge(a, b, c, d, 1.3, 0x7da044);
  k.prop('fountain2', -138, y, -168, 0, {}); k.cylinder(-138, -168, y, y + 0.7, 2.6, 'stone'); k.cylinder(-138, -168, y + 0.7, y + 2.6, 0.5, 'stone'); for (const [x, z] of [[-154, -172], [-154, -163], [-122, -172], [-122, -163]]) { k.box(x - 0.7, y, z - 0.7, x + 0.7, y + 1, z + 0.7, 'stone', 0xb9b3a8); k.prop('bone', x, y + 1.35, z, 0.4, { s: 0.7, c: 0xf0c040 }); k.solid(x - 0.9, y + 1, z - 0.4, x + 0.9, y + 1.6, z + 0.4, 'metal'); }
  for (let i = 0; i < 40; i++) for (const z of [-167.5]) { const x = -158 + i; if (Math.abs(x + 138) > 6 && k.free(x, z, 0.3)) p.plant('flowers', x, z, 1.1); }
  // The great maze with a lookout in its middle
  k.rect(-210, -208, -166, -160, 'dirt', { soft: 1, c: 0xc2a87a });
  const [mx, mz] = s.maze(-210, -206, 11, 11, { hole: 1, colour: 0x7da044 }); k.areas.pop();
  s.lookout(mx, mz, 0, 4.8, { size: 3.6, roof: RED }); s.arch(mx, -160.4, 0, 6, 'VELKÉ BLUDIŠTĚ', '#3a5a2a'); k.areas.push([-212, -208, -164, -160]);
  // Orangery with an open front, spa with pools
  t.shell(-216, -132, -192, -120, { h: 4, c: 0xf0ece0, open: 's', doors: [['n', -203], ['e', -127], ['w', -127]], inside: 'empty', stairs: 'e', sign: ['s', 'ORANŽERIE', '#25522f'] }); for (const x of [-212, -206, -200]) s.bed(x, -130, x + 3, -128.6, 'greenBush');
  t.shell(-146, -140, -124, -124, { h: 3.8, c: 0xa8c4d4, doors: [['n', -135, 2.4], ['s', -131], ['w', -131], ['e', -133]], inside: 'empty', stairs: 's', sign: ['n', 'LÁZNĚ PRO PSY', '#2f6db0', '#ffffff'] });
  for (const [x, z] of [[-142, -135.4], [-131, -135.4], [-139.6, -128]]) { k.box(x - 1.8, y, z - 1.8, x + 1.8, y + 0.7, z + 1.8, 'stone', 0xd8e4e8, { top: ['plain', 0x5aa8c8] }); }
  // Lanes of kennels west of the ring, a fountain garden inside of it
  for (let i = 0; i < 6; i++) for (const [j, x] of [-180, -172].entries()) p.thing('doghouse', x, -140 + i * 6, j ? 1 : 3, [1.9, 1.35, 2.1], 'wood', { c: [RED, BLUE, YEL, GREEN, PURPLE, 0xe07a3a][(i + j) % 6] }, k.h(x, -140 + i * 6)); t.yard(-186, -144, -166, -104, { style: 'fence', h: 1, c: 0xf0ece0, gaps: [['n', -179, -173], ['s', -179, -173], ['w', -126, -120], ['e', -128, -120]] });
  const gx = -112, gz = -100; k.prop('gazebo', gx, k.h(gx, gz) - 0.6, gz, 0); { const b = k.h(gx, gz); k.cylinder(gx, gz, b - 0.6, b + 0.25, 3.2, 'stone'); for (let j = 0; j < 6; j++) k.cylinder(gx + Math.cos(j * PI / 3) * 2.8, gz + Math.sin(j * PI / 3) * 2.8, b + 0.25, b + 2.9, 0.12, 'wood'); k.cylinder(gx, gz, b + 2.9, b + 3.25, 3.4, 'wood'); k.cylinder(gx, gz, b + 3.25, b + 5.2, 0.8, 'metal'); }
  t.shell(-134, -222, -122, -212, { h: 3.4, c: 0xe6c8a0, up: 3, roof: 2.6, doors: [['e', -217], ['s', -127]], inside: 'flat' }); k.car(-119, -213, 0, 0x2f62a3); k.car(-119, -205, 0, 0xf0ece0, true); k.crate(-146, -214, 1.3); k.dumpster(-150, -216, 0, GREEN);
  t.shell(-104, -186, -90, -172, { h: 3.6, c: 0xe0a184, up: 3, roof: 3, doors: [['w', -179, 2.4], ['s', -97], ['e', -177]], inside: 'pub', sign: ['w', 'RESTAURACE HLÍDAČ', '#3b2a1a', '#ffd86b'] }); for (const [x, z] of [[-98, -166], [-92, -164], [-100, -192]]) { p.thing('table', x, z, 0, [1.9, 0.8, 1.5], 'wood', {}); k.prop('parasol', x, k.h(x, z), z, 0, { c: BLUE }); k.cylinder(x, z, k.h(x, z) + 0.8, k.h(x, z) + 2.9, 0.06, 'metal'); }
  s.clutter([-216, -118, -188, -96], 5, ['rock', 'log', 'bush']); s.clutter([-146, -112, -56, -88], 9, ['rock', 'log', 'crate', 'bush']); s.grove([-162, -226, -84, -200], 16); s.grove([-218, -118, -186, -94], 14); s.grove([-146, -114, -54, -84], 34); s.grove([-164, -146, -152, -96], 8); s.clutter([-110, -224, -68, -198], 6, ['crate', 'log', 'rock']);
}

/** Trees along the roads and at the edge, meadows with leaves, flowers beside the ways, lamps. */
function outerGrowth(k, p, t, s) {
  const H = HALF - 2, off = (x, z) => field.dist(x, z) > 5.2;
  for (const r of [[-H, -H, H, -234], [-H, 234, H, H], [-H, -234, -233, 234], [234, -234, H, 234]]) s.grove(r, 190, { kinds: ['oak', 'autumn', 'gold', 'oak'], gap: 1.5, scale: [1, 1.6], undergrowth: 90, clear: off });
  for (const r of [[-150, -224, 150, -84], [-150, 84, 150, 224], [-224, -150, -84, 150], [84, -150, 224, 150]]) {
    s.grove(r, 60, { gap: 2.4, undergrowth: 90, clear: (x, z) => off(x, z) && Math.max(Math.abs(x), Math.abs(z)) > 84 });
    k.scatter(330, r, (x, z) => { const d = field.dist(x, z); return d > 4.4 && d < 6 && Math.max(Math.abs(x), Math.abs(z)) > 84 && k.h(x, z) > 0.3 && k.free(x, z, 0.3); }, (x, z) => p.plant('flowers', x, z, k.range(0.8, 1.2)));
    k.scatter(170, r, (x, z) => Math.max(Math.abs(x), Math.abs(z)) > 84 && k.h(x, z) > 0.3 && k.free(x, z, 0.3), (x, z) => p.plant('leaves', x, z, k.range(0.7, 1.5), k.h(x, z)));
  }
  for (const w of WAYS) s.lampsAlong(w, { every: 32, off: 5 });
  t.lamps.length = 0;
}
