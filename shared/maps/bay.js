// Záliv: a river runs through a harbour village into a warm evening bay. x grows to the east, z to the south (open sea).
// Village and quay in the middle, container dock in the east, beach and lighthouse in the west, wreck on a sandbank, shop in the north-east: the core (+-90 m, the whole map of v2).
// Around it, between the ring R1 (+-150, over two causeways in the south) and the outer way R2: the mill on the river (north), camp in the pines (north-east), fishing harbour (east),
// long beach (south-east), island with a fort and a stranded ship (south), cape with the big lighthouse and a smugglers' cave (south-west), dunes with bunkers (west), vineyards on terraces (north-west).

import { around } from './bayDistricts.js';
import { createScenery, hills, level } from './coast.js';
import { gadgetsOf } from './gadgets.js';
import { createKit, heightGrid, smooth, lerp } from './kit.js';
import { createParts, curve3, flatten, roadField } from './parts.js';
import { createTown } from './town.js';
import { fitCore } from './shopkit.js';

const HALF = 256, CORE = 90, PI = Math.PI, G = 1.4, WATER = 0;
const SHOP = { x: 63, z: -56 };
const LIGHT = { x: -65, z: 63, y: 4.2 };
/** Middle of the river; beyond the core it winds more. */
export const riverX = (z) => -24 + 6 * Math.sin(z * 0.05) + (z < -92 ? 4 * Math.sin((z + 92) * 0.042) * smooth(-92, -120, z) : 0);
const at = (list) => list.map(([x, z, y = G]) => [x, z, y]);
const MAIN = curve3(at([[45, -47], [57, -35], [62, -12], [60, 10], [44, 18], [20, 18], [4, 9], [-10, -8], [-26, -8.4], [-42, -8], [-58, -12], [-67, -26], [-65, -44], [-54, -56], [-38, -58], [-24, -58], [-6, -58], [16, -55], [30, -51]]), true);
const STREET = curve3(at([[15, -55], [14, -36], [13, -16], [8, 12]]), false);
const BEACH = curve3(at([[-52, -10], [-63, 4], [-64, 17], [-53, 24], [-40, 18], [-38, 4], [-41, -8]]), false);
const DOCK = curve3(at([[59, 12], [66, 26], [66, 44]]), false);
const ROADS = [MAIN, STREET, BEACH, DOCK];

// --- the wider bay ---
export const CAUSE = 1.7, CAPE = 7.4, TOP = 7.8; // heights of the causeways, of the cape and of the village above the vineyards
const R1 = curve3(at([[-110, -149], [-60, -150], [0, -150], [60, -150], [110, -149], [140, -140], [149, -110], [150, -60], [150, 0], [150, 60], [149, 110], [147, 146], [130, 164, 1.5], [108, 168, CAUSE], [84, 168, CAUSE], [50, 167], [10, 162], [-30, 166], [-62, 169], [-84, 168, CAUSE], [-112, 168, CAUSE], [-132, 163, 2.4], [-146, 146, 2.8], [-149, 110], [-150, 60], [-150, 0], [-150, -60], [-149, -110], [-140, -140]]), true, 4);
const R2 = curve3(at([[-146, 146, 2.8], [-158, 172, 5.4], [-168, 204, CAPE], [-190, 223, CAPE], [-220, 214, CAPE], [-229, 180, 7], [-226, 130, 3.4], [-221, 80], [-228, 20], [-222, -40], [-226, -84, 2], [-224, -130, 6.4], [-225, -180, TOP], [-218, -214, TOP], [-190, -228, TOP], [-150, -228, TOP], [-112, -228, 6.6], [-66, -229, 2], [-20, -227], [34, -228], [90, -231], [150, -227], [206, -222], [225, -200], [229, -150], [222, -100], [228, -40], [222, 20], [228, 80], [222, 130], [226, 170], [212, 202], [180, 208], [156, 196], [145, 172], [147, 146]]), false, 4);
const WAYS = [
  R1, R2, curve3(at([[14, -56], [9.5, -72], [15, -90], [32, -108], [34, -150], [34, -190], [34, -228]]), false, 5), curve3(at([[-61, -49], [-68, -70], [-66, -88], [-58, -112], [-60, -150]]), false, 5), at([[-60, -150], [-62, -190], [-66, -229, 2]]),
  curve3(at([[62, -12], [82, -20], [94, -28], [108, -34], [150, -34]]), false, 4), at([[150, -34], [224, -34]]), curve3(at([[61, -3], [82, -2], [101, 11], [116, 14], [150, 14]]), false, 4),
  curve3(at([[-67, -26], [-86, -24], [-112, -22], [-150, -22]]), false, 4), at([[-150, -22], [-224, -22]]), curve3(at([[-64, 17], [-84, 24], [-112, 32], [-150, 36]]), false, 4), at([[-150, 46], [-224, 46]]),
  at([[-112, -149], [-112, -176, 3.2], [-112, -208, 6.4], [-112, -228, 6.6]]), curve3(at([[-149, -112], [-166, -126, 2.8], [-181, -148, 5], [-188, -176, 6.8], [-188, -208, TOP]]), false, 5), at([[-222, -208, TOP], [-188, -208, TOP], [-140, -208, TOP], [-112, -208, 6.4]]),
  at([[100, -149], [100, -231]]), curve3(at([[148, -118], [170, -124], [196, -122], [223, -116]]), false, 4), at([[149, 104], [225, 106]]), curve3(at([[120, -149], [128, -170], [150, -178], [158, -200], [150, -227]]), false, 5),
];
/** Everything is worked out in metres from the shore line: s > 0 is water. */
const isle = (x, z) => { const a = Math.abs(x + 4) / 86, b = Math.abs(z - 168) / 47; return ((a * a * a + b * b * b) ** 0.3333 - 1) * 46 + 1.6 * Math.sin(x * 0.11) + 1.2 * Math.sin(z * 0.17 + 1); };
const west = (z) => lerp(-112 + 3 * Math.sin(z * 0.09), -141, smooth(160, 182, z)), east = (z) => lerp(137, lerp(105, 126, smooth(150, 200, z)), smooth(88, 109, z)) + 2 * Math.sin(z * 0.11);
export function offshore(x, z) {
  if ((x < -150 || x > 150) && z < 212) return -40;
  const s = Math.min(z - (x > 91 ? lerp(51.4, 81, smooth(93, 97, x)) : shore(x)), x - west(z), east(z) - x);
  return Math.min(Math.max(s, z - 238 - 3 * Math.sin(x * 0.06)), z < 104 || x < -108 || x > 100 ? 40 : isle(x, z));
}
const HILLS = [[-196, 200, 94, 6, 0.66], [110, -112, 22, 3.6], [104, -196, 20, 3], [-104, -112, 22, 3.4], [-20, -112, 12, 1.4], [188, 60, 26, 3.4], [186, 160, 24, 3.2, 0.2], [-100, 70, 12, 2.4], [240, -70, 24, 4], [236, 40, 20, 3], [66, -196, 14, 2.4], [-62, 150, 12, 1.6], [70, 186, 12, 1.8], [-88, -200, 13, 2]];
const BARS = [[2, 98, 17, 13, -0.22], [-4, 116, 15, 12, -0.15], [-125, 181, 14, 11, 0.75], [92, 120, 13, 9, 0.35], [-84, 116, 12, 9, 0.4], [40, 226, 14, 8, 0.4]]; // sandbanks one can wade over
const LAGOON = [-194, 72, 17, 13], POND = [194, -190, 19, 15];
// Level ground under houses, yards and lots: [x0, z0, x1, z1, y, blend]
const PADS = [
  [-94, -146, -66, -116, G], [-50, -146, 24, -114, G, 6], [-6, -207, 26, -177, 0.35, 4], [42, -222, 92, -156, G], [42, -146, 72, -114, G], [-58, -222, -40, -158, G, 6],
  [74, -146, 98, -116, G], [106, -222, 144, -184, G], [136, -172, 216, -132, G], [156, -112, 216, -60, G], [104, -142, 138, -128, G], [160, -222, 220, -208, G],
  [117, -96, 146, -65, G], [96, -56, 146, 45, G, 6], [156, -58, 216, 34, G], [95.6, 51.6, 132.4, 80.4, 0.06, 5.5], [160, 68, 184, 98, G],
  [105, 111, 145, 142, 1.05, 6], [158, 112, 216, 142, G], [160, 214, 226, 224, 1.2, 6],
  [46, 131, 74, 162, G, 6], [-30, 172, 24, 206, 1.6, 6], [-74.5, 181.5, -49.5, 218.5, 0.06, 7], [-56, 140, -30, 160, G, 5],
  [-147, 66, -116, 94, G, 6], [-147, 112, -122, 134, 1.75, 6], [-213, 180, -179, 212, CAPE], [-147, 186, -118, 216, 0.8, 3],
  [-146, -84, -117, -60, G], [-182, -98, -154, -70, G], [-216, -14, -196, 12, 2, 6], [-184, -14, -164, 6, 1.6, 6], [-146, -16, -100, 22, 1.6, 6], [-216, -66, -190, -34, 2, 6], [-182, -60, -160, -34, 1.8, 6], [-182, 54, -158, 84, 1.8, 6], [-142, -58, -118, -34, 1.8, 6],
  [-216, -224, -122, -192, TOP, 3], [-218, -186, -196, -120, TOP, 3],
  [198, 206, 214, 216, 1.35, 6], [164, 172, 182, 188, 2.6, 8], [-2, 136, 12, 150, 2.0, 6], [-218, 156, -175, 172, CAPE, 7], [-180, 110, -162, 126, 2.7, 8], [-106, -202, -88, -184, 5.35, 9], [-218, -114, -202, -100, 4.7, 6],
];

const FLAT = [[SHOP.x, SHOP.z, 17, 6, G], [30, -22, 21, 6, G], [-3, -34, 13, 5, G], [28, 26, 13, 4, G], [6, 26, 11, 4, G], [64, 34, 17, 5, G], [80, 30, 13, 4, G]];
const BANKS = [[14, 72, 15, 8, 0.55], [-24, 60, 13, 7, 0.45], [-44, 74, 11, 6, 0.4], [-2, 84, 12, 5, 0.3]]; // sandbanks: x, z, radii, height above the water

/** Coast line of the core: how far south the land goes. */
const shore = (x) => lerp(lerp(46 + 2.5 * Math.sin(x * 0.09), 33.4, smooth(-16, -10, x)), 51.4, smooth(42, 46, x));
const quay = (x) => smooth(-14, -8, x);

let field;
function height(x, z) {
  const m = Math.max(Math.abs(x), Math.abs(z));
  if (m <= CORE) return middle(x, z);
  let h = outer(x, z);
  if (m < 114) h = lerp(middle(x, z), h, smooth(CORE, 114, m));
  return finish(x, z, h, m);
}
function middle(x, z) {
  let h = 2.3 + 1.1 * Math.sin(x * 0.07 + 2) * Math.cos(z * 0.08) + 0.5 * Math.sin(x * 0.15 + z * 0.12);
  h += 3.4 * smooth(66, 88, Math.max(Math.abs(x), -z)) * smooth(40, 10, z) + 2.4 * smooth(16, 0, Math.hypot(x + 50, z + 30));
  // Down to the beach: dunes, wet sand, shallows
  h = lerp(h, G, smooth(14, 26, z));
  h = flatten(FLAT, x, z, h);
  h = field.blend(x, z, h);
  const s = z - shore(x), q = quay(x);
  const beach = s < 0 ? lerp(-0.15, h, smooth(0, -13, s)) : -0.15 - 0.85 * smooth(0, 16, s) - 1.5 * smooth(16, 40, s);
  const wall = s < 0 ? h : lerp(h, -1.7, smooth(0, 1.6, s)) - 0.8 * smooth(4, 30, s);
  h = lerp(beach, wall, q);
  for (const [bx, bz, rx, rz, a] of BANKS) { const d = Math.hypot((x - bx) / rx, (z - bz) / rz); if (d < 1.6) h = Math.max(h, lerp(a, -2.6, smooth(0.45, 1.6, d))); }
  // Headland with the lighthouse and the spit that leads to it
  h = Math.max(h, lerp(LIGHT.y, -2.6, smooth(9, 21, Math.hypot(x - LIGHT.x, z - LIGHT.z))), lerp(1.5 + 2.7 * smooth(40, 56, z), -2.6, smooth(3.4, 11, Math.abs(x + 68 - 4 * Math.sin(z * 0.1)))) - 7 * smooth(64, 74, z) - 4 * smooth(30, 24, z));
  // River bed with a ford in the north and a bar at the mouth
  if (z < 52) {
    const d = Math.abs(x - riverX(z)), ford = smooth(11, 5, Math.abs(z + 58)), bed = lerp(-1.4 - 0.3 * Math.sin(z * 0.2), -0.32, ford), w = smooth(4.4, lerp(10, 13, ford), d);
    h = lerp(Math.min(h, lerp(bed, -0.55, smooth(26, 40, z))), h, lerp(w, 1, smooth(40, 52, z)));
  }
  return h;
}

/** Terrain outside of the core: meadows, terraces, dunes, the cape, two arms of land around the bay and an island in it. */
function outer(x, z) {
  let h = 1.8 + 0.6 * Math.sin(x * 0.05 + 1) * Math.cos(z * 0.045) + 0.3 * Math.sin(x * 0.11 - z * 0.1) + hills(HILLS, x, z);
  if (x < -94) {
    if (z < -92) { // terraces above the ring road, four steps of 1.6 m
      const o = Math.max(-x - 156, -z - 156), f = smooth(-88, -112, x) * smooth(-98, -114, z);
      if (o > 2 && f > 0) h = lerp(h, G + 1.6 * (smooth(4, 6, o) + smooth(13, 15, o) + smooth(22, 24, o) + smooth(31, 33, o)), f);
    } else if (z < 104) h += (3.4 * (1 - Math.abs(Math.sin(x * 0.052 + 1.2 * Math.sin(z * 0.043)))) ** 1.5 + 0.7 * Math.sin(x * 0.17 + z * 0.13)) * smooth(-94, -108, x) * smooth(-92, -76, z) * smooth(104, 84, z);
  } else if (x > 150 && z > 100) h += 1.6 * (1 - Math.abs(Math.sin(z * 0.07 + Math.sin(x * 0.05)))) * smooth(100, 116, z);
  return h;
}
function finish(x, z, h, m) {
  if (z > 40 && (z > 204 || (x > -150 && x < 150))) { // down to the sea: a wide beach, or a cliff at the cape
    const s = offshore(x, z), cliff = smooth(-112, -136, x) * smooth(168, 184, z), sea = -0.12 - 0.5 * smooth(0, 14, s) - 0.5 * smooth(14, 34, s) - 1.2 * smooth(202, 232, z) * smooth(4, 24, s);
    const land = s < 0 ? lerp(-0.12, h, smooth(0, lerp(-13, -3.6, cliff), s)) : lerp(sea, h, m < 122 ? 1 - smooth(CORE, 112, m + 8 * Math.sin(x * 0.06) * Math.sin(z * 0.07 + 1) * smooth(CORE, 98, m)) : 0);
    h = land;
    for (let i = 0; i < BARS.length; i++) { const [bx, bz, rx, rz, a] = BARS[i], d = Math.hypot((x - bx) / rx, (z - bz) / rz); if (d < 1.5) h = Math.max(h, lerp(a, -1.6, smooth(0.6, 1.5, d))); }
  }
  h = level(PADS, x, z, h);
  if (m > 238 && z < 200) h += 3 * smooth(238, 254, m) * smooth(200, 180, z);
  h = field.blend(x, z, h);
  for (const [lx, lz, rx, rz] of [LAGOON, POND]) { const d = Math.hypot((x - lx) / rx, (z - lz) / rz) + 0.06 * Math.sin(Math.atan2(z - lz, x - lx) * 3 + lx); if (d < 1.3) h = lerp(-0.75 + 0.5 * smooth(0.4, 0.95, d), h, smooth(0.9, 1.3, d)); }
  if (z < -80) { const d = Math.abs(x - riverX(z)); if (d < 13) h = lerp(Math.min(h, -1.05 - 0.3 * Math.sin(z * 0.2)), h, smooth(4.4, 11.5, d)); }
  // Openings under the bridges of the two causeways
  if (z > 150 && z < 186) { const d = Math.min(Math.abs(x + 98), Math.abs(x - 96)); if (d < 9) h = Math.min(h, lerp(-1, CAUSE, smooth(4.5, 9, d))); }
  return h;
}

export function build() {
  const k = createKit({ half: HALF, seed: 715, baseType: 'grass', core: CORE }), p = createParts(k);
  field = roadField(HALF, [...ROADS, ...WAYS], 4.4, 10);
  const heightAt = heightGrid(HALF, height, { core: CORE, step: 2 });
  k.setHeight(heightAt);

  k.fill(-CORE, -CORE, CORE, CORE, 'sand', (x, z) => heightAt(x, z) < 0.75 || (z > shore(x) - 15 + 2.5 * Math.sin(x * 0.4) && x < -14 && Math.abs(x + 65) > 12) || (z > 66 && x > -50));
  k.fill(-CORE, -CORE, CORE, CORE, 'stone', (x, z) => Math.hypot(heightAt(x + 0.7, z) - heightAt(x - 0.7, z), heightAt(x, z + 0.7) - heightAt(x, z - 0.7)) > 1.05);
  k.fill(-CORE, -CORE, CORE, CORE, 'water', (x, z) => heightAt(x, z) < WATER - 0.1);
  // Beaches, dunes and rock outside
  const wavy = (x, z) => 3 * Math.sin(x * 0.13) + 3 * Math.sin(z * 0.11 + 2), out = (x, z) => Math.abs(x) > CORE || Math.abs(z) > CORE;
  k.fill(-HALF, 40, HALF, HALF, 'sand', (x, z) => out(x, z) && (heightAt(x, z) < 0.7 || (offshore(x, z) > -17 + wavy(x, z) && heightAt(x, z) < 3)));
  k.fill(-240, -78, -94, 98, 'sand', (x, z) => out(x, z) && x < -100 + wavy(x, z) && x > -236 + wavy(x, z) && z > -72 + wavy(x, z) && z < 92 + wavy(x, z));
  k.fill(156, 146, 236, HALF, 'sand', (x, z) => z > 152 + wavy(x, z) && x > 160 + 2 * wavy(z, x) && x < 230 + wavy(x, z));
  for (const r of [[-50, -HALF, 0, -CORE], [POND[0] - 26, POND[1] - 22, POND[0] + 26, POND[1] + 22]]) k.fill(...r, 'sand', (x, z) => heightAt(x, z) < 0.45);
  for (const r of [[-HALF, 150, -112, HALF], [-HALF, -240, -90, -96]]) k.fill(...r, 'stone', (x, z) => Math.hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) > 1.7);
  for (const r of [[-50, -HALF, 0, -CORE], [-HALF, 40, HALF, HALF], [POND[0] - 26, POND[1] - 22, POND[0] + 26, POND[1] + 22]]) k.fill(...r, 'water', (x, z) => out(x, z) && heightAt(x, z) < WATER - 0.1);
  k.paint.push({ k: 'raster', types: ['sand', 'stone', 'water'] });
  for (const r of ROADS) k.path(r.map(([x, z]) => [x, z]), 7.6, 'dirt', { soft: 0.8, tracks: true });
  k.rect(46, 21, 88, 51, 'asphalt', { c: 0x8a857d }); k.rect(-12, 22.4, 45, 33, 'stone', { soft: 0.3, tex: 'cobble' }); k.rect(19, -44, 34, -8, 'stone', { soft: 0.8, tex: 'cobble' });
  k.circle(SHOP.x, SHOP.z, 15, 'dirt', { soft: 1 }); k.circle(LIGHT.x, LIGHT.z, 8, 'stone', { soft: 0.8, tex: 'cobble' });
  for (const z of [27, 34, 41]) k.dash(48, z, 86, z, 0.2, 0xe0a526);

  const hunters = [[-9.6, 6], [-9.8, 2], [-9.8, -2], [-9.6, -6], [-11.3, 4], [-11.5, 0], [-11.3, -4], [-6, 9.6]].map(([x, z]) => ({ x: SHOP.x + x, z: SHOP.z + z, yaw: Math.atan2(x, z) }));
  const animals = [
    [-6, -12], [2, 28], [24, 12], [40, 28], [54, 47], [87, 34], [83, 47], [14, 72], [-24, 60], [-44, 74], [-36, 32], [-52, 34], [-50, 12], [-72, 40],
    [-71, 58], [-76, 8], [-76, -30], [-48, -36], [-48, -70], [-14, -72], [-76, -66], [-40, -22], [36, 8],
  ].map(([x, z], i) => ({ x, z, yaw: Math.atan2(x, z) + (i % 3 - 1) * 0.4 }));
  const wildlife = [
    [-80, -80], [-30, -80], [8, -76], [34, -72], [66, 47.6], [-10, -48], [-40, -46], [-56, -44], [-78, -48], [-80, -10], [-48, -16], [-30, 24], [-44, 30], [-78, 24], [-60, 48],
    [-20, 62], [14, 67], [18, 67.4], [-46, 72], [6, -2], [36, -2], [50, -20], [74, -10], [78, 8], [72, -34], [0, 32], [36, 30], [18, -30], [-56, 20],
  ].map(([x, z]) => ({ x, z }));
  k.keep.push(...hunters, ...animals, ...wildlife);
  for (const { p: g, to } of gadgetsOf('bay', heightAt)) for (const q of [g, to ?? g]) if (Math.max(Math.abs(q[0]), Math.abs(q[2])) < CORE) k.keep.push({ x: q[0], z: q[2] });

  const t = createTown(k, { top: null }), s = createScenery(k, p, t), truck = { x: SHOP.x - 2, z: SHOP.z + 3, yaw: 2.4 };
  t.district('core', 'Záliv', 0, 0, 100);
  t.ownShop({ ...SHOP, r: 9, yaw: PI / 2, truck, hunters });
  for (const w of WAYS) s.trail(w, 7.4, 'dirt', { soft: 0.7, tracks: true, c: 0xb99a6c });

  camp(k, p); bridge(k, p); lighthouse(k, p); village(k, p); harbour(k, p); boats(k, p); dock(k, p); wreck(k, p); beach(k, p);
  k.prop('backdrop', 0, 0, 0, 0, { kind: 'coast', half: HALF });
  p.rim({ kind: 'coast', h: 6, y1: 45, sides: 'new' });
  k.prop('sea', 0, WATER, 0, 0, { half: HALF });
  k.prop('buoys', 0, WATER, HALF - 0.8, 0, { half: HALF - 1 });
  growth(k, p);
  around({ k, p, t, s, field, riverX, offshore, WAYS, HALF, CORE, G, CAUSE, CAPE, TOP, LAGOON, POND });

  return {
    id: 'bay', half: HALF, heightAt, groundType: k.groundType, waterLevel: WATER,
    ...t.finish('bay', { hunters, animals, wildlife }), colliders: k.colliders, props: k.props, paint: k.paint, baseType: 'grass',
    truck, shop: { ...SHOP, r: 9, yaw: PI / 2 },
    env: {
      sky: [0x4463aa, 0xffae7e], fog: [0xf0b18e, 80, 420], sun: [-0.55, 0.42, 0.72], sunColor: 0xffb571, sunI: 2.9,
      hemi: [0xf4dcd6, 0x887c68, 1.5], ambientSound: 'bay',
    },
  };
}

const WOOD = 0xa9794a, STONE = 0xb0a48e, RED = 0xc8402f, BLUE = 0x2f6a9a, WHITE = 0xf3eee0;

function camp(k, p) {
  const { x, z } = SHOP;
  p.house(x - 8, z - 17.6, x + 4, z - 11.6, 3.3, 2.3, 'x', 0x9fc0c8, { mat: 'wood', roofC: 0x50606c, y: G, over: 0.3 });
  k.sign(x - 2, G + 2.85, z - 11.5, 2, 8, 0.85, 'VÝKUP ZVĚŘINY', '#24465c', '#ffe7a8', { border: true });
  k.prop('door', x - 2, G, z - 11.56, PI, { c: RED });
  fitCore(k, x - 2, G, z - 11.56, 2, { duck: [5.7, -3.04], joke: 'VÁŽÍME SI VÁS. I KACHNY.' });
  k.crate(x + 5.2, z - 13, 1.5, G); k.crate(x + 5.2, z - 14.6, 1.6, G); k.box(x + 4.4, G, z - 17, x + 6.2, G + 2.7, z - 15.4, 'crate', 0xc9935a);
  k.prop('shredder', x + 12.2, G, z - 2, PI / 2); k.local(x + 12.2, z - 2, 1, -1.8, G, -1.4, 1.8, G + 2.3, 1.4, 'metal');
  k.prop('grill', x + 11.6, G, z + 4.5, PI / 2); k.local(x + 11.6, z + 4.5, 1, -1.1, G, -0.45, 1.1, G + 1, 0.45, 'metal');
  p.thing('rowboat', x + 12, z + 10, 1, [1.7, 0.75, 4], 'wood', { c: RED, land: true }, G);
  k.barrel(x + 10.4, z - 9.6, BLUE); k.barrel(x + 11.2, z - 9.2, RED); k.crate(x + 14, z - 9, 1.3); p.thing('netrack', x + 4, z + 13.4, 0, [4, 1.9, 0.4], 'wood', {}, G);
  p.lamp(x - 12.6, z - 9.2); p.lamp(x + 13.4, z + 7);
  k.garland([x - 12.6, G + 4.6, z - 9.2], [x - 8, G + 3.4, z - 11.4], 0.3); k.garland([x + 4, G + 3.4, z - 11.4], [x + 13.4, G + 4.6, z + 7], 1.4);
}

function bridge(k, p) {
  // Stone bridge with a hump for the truck, and a log boom beside the ford
  const cx = riverX(-8), z = -8.2, w = 4.6, y = G + 1.2, c = STONE;
  k.box(cx - 5, y - 0.6, z - w, cx + 5, y, z + w, 'stone', c); k.ramp(cx - 12.5, G - 0.2, z - w, cx - 5, y, z + w, 'x+', 'stone', c); k.ramp(cx + 5, G - 0.2, z - w, cx + 12.5, y, z + w, 'x-', 'stone', c);
  for (const s of [-1, 1]) {
    k.box(cx + s * 5 - (s > 0 ? 0 : 7.5), -2, z - w, cx + s * 5 + (s > 0 ? 7.5 : 0), G - 0.2, z + w, 'stone', c);
    const e = z + s * (w - 0.25); k.box(cx - 5, y, e - 0.25, cx + 5, y + 0.8, e + 0.25, 'stone', 0xc4b8a0);
    for (const x of [-5.4, 5.4]) { k.box(cx + x - 0.5, y - 0.8, e - 0.4, cx + x + 0.5, y + 1.3, e + 0.4, 'stone', 0x9a8f7c); }
    p.lamp(cx + s * 13.6, z + s * (w + 0.6));
  }
  // Footbridge near the mouth
  const fz = 22, fx = riverX(fz);
  k.ramp(fx - 15.5, 0.6, fz - 0.9, fx - 9, 2, fz + 0.9, 'x+', 'wood', WOOD); k.box(fx - 9, 1.8, fz - 0.9, fx + 9, 2, fz + 0.9, 'wood', WOOD); k.ramp(fx + 9, 0.8, fz - 0.9, fx + 12.4, 2, fz + 0.9, 'x-', 'wood', WOOD);
  for (const q of [-8, -2.7, 2.7, 8]) for (const s of [-1, 1]) k.box(fx + q - 0.12, -2, fz + s * 0.85 - 0.12, fx + q + 0.12, 2.9, fz + s * 0.85 + 0.12, 'wood', 0x6e5236);
  for (const s of [-1, 1]) k.box(fx - 8, 2.75, fz + s * 0.85 - 0.06, fx + 8, 2.88, fz + s * 0.85 + 0.06, 'wood', 0x8a6540);
}

function lighthouse(k, p) {
  const { x, z, y } = LIGHT, r = 2.5, R = 4.5, rise = 2, n = 8, H = n * rise;
  k.prop('lighthouse', x, y - 0.3, z, 0, { r, h: H + 0.3 }); k.cylinder(x, z, y - 0.3, y + H, r, 'stone'); k.cylinder(x, z, y + H, y + H + 3.4, 1.45, 'metal');
  // Outside ramp around the tower: four flights per turn with landings in the corners
  const SIDES = [[-r, r, r, R, 'x+'], [r, -r, R, r, 'z-'], [-r, -R, r, -r, 'x-'], [-R, -r, -r, r, 'z+']], CORNER = [[r, r, R, R], [r, -R, R, -r], [-R, -R, -r, -r], [-R, r, -r, R]];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d, dir] = SIDES[i % 4], q = CORNER[i % 4], y0 = y + i * rise, y1 = y0 + rise;
    k.ramp(x + a, y0, z + b, x + c, y1, z + d, dir, 'wood', 0xb98d5c, { steps: true });
    k.box(x + q[0], y1 - 0.2, z + q[1], x + q[2], y1, z + q[3], 'wood', 0x9c7448);
  }
  for (const [a, b] of [[R, R], [R, -R], [-R, -R], [-R, R]]) { k.prop('pole', x + a * 0.985, y - 0.4, z + b * 0.985, 0, { h: H + 1.4, r: 0.11, c: 0x6e5236 }); k.cylinder(x + a * 0.985, z + b * 0.985, y - 0.4, y + H + 1, 0.11, 'wood'); }
  // Gallery at the top, open above the last two flights
  k.box(x - r, y + H - 0.2, z + r, x + r, y + H, z + R, 'wood', 0xb98d5c); k.box(x + r, y + H - 0.2, z - r, x + R, y + H, z + r, 'wood', 0xb98d5c); k.box(x + r, y + H - 0.2, z + r, x + R, y + H, z + R, 'wood', 0x9c7448); k.box(x + r, y + H - 0.2, z - R, x + R, y + H, z - r, 'wood', 0x9c7448);
  k.box(x + r, y + H, z - R, x + R, y + H + 0.95, z - R + 0.12, 'wood', WHITE); k.box(x + R - 0.12, y + H, z - R + 0.12, x + R, y + H + 0.95, z + R, 'wood', WHITE);
  // Keeper's house as a step up
  const hx = x + 8;
  p.house(hx - 2.6, z + 1, hx + 2.6, z + 6.4, 2.6, 1.7, 'z', WHITE, { mat: 'plaster', roofC: RED, y, over: 0.2 }); k.prop('door', hx, y, z + 0.98, 0, { c: BLUE });
  k.crate(hx - 3.5, z + 3, 1.4, y);
  k.prop('flag', x - 7, k.h(x - 7, z + 3), z + 3, 0, { h: 7, c: BLUE }); k.cylinder(x - 7, z + 3, k.h(x - 7, z + 3), k.h(x - 7, z + 3) + 7, 0.08, 'metal');
}

function village(k, p) {
  // Painted houses around the cobbled market street; x, z, width, depth, eaves, roof, ridge, colour, roof colour
  const H = [
    [0, -45, 9, 8, 5.8, 2.8, 'z', 0xe7a977, 0xa65a3e], [-9, -34, 8, 8, 3.2, 2.6, 'x', 0xf0dca6, 0xa65a3e], [2, -30, 9, 8, 6, 2.8, 'x', 0x8fb7c4, 0x7a4a3a], [-2, -18.6, 9, 7.6, 3.2, 2.6, 'x', 0xe08f7c, 0xa65a3e],
    [26, -41, 9, 8, 6, 2.8, 'x', 0xf3e6cf, 0xa65a3e], [38, -36, 8, 9, 3.2, 2.6, 'z', 0xc5d6a0, 0x7a4a3a], [39, -21, 9, 9, 6.2, 2.8, 'z', 0xe9b9a6, 0xa65a3e], [26, -12, 9, 8, 3.2, 2.6, 'x', 0x9cc3b8, 0x7a4a3a],
    [48, -6, 8, 8, 3.4, 2.6, 'z', 0xf0dca6, 0xa65a3e], [36, 3, 9, 7, 3.2, 2.4, 'x', 0xe7a977, 0x7a4a3a],
  ];
  H.forEach(([x, z, w, d, e, r, ridge, c, rc], i) => {
    const y = p.house(x - w / 2, z - d / 2, x + w / 2, z + d / 2, e, r, ridge, c, { roofC: rc, over: 0.25 });
    if (e > 4) { // outside stairs to a balcony, from which the roof is one ledge away
      const s = x < 13 ? -1 : 1, a = x + s * w / 2;
      k.ramp(Math.min(a, a + s * 1.5), y, z - d / 2 + 0.2, Math.max(a, a + s * 1.5), y + 3, z + d / 2 - 2, 'z+', 'wood', WOOD, { steps: true }); k.box(Math.min(a, a + s * 2), y + 2.8, z + d / 2 - 2, Math.max(a, a + s * 2), y + 3, z + d / 2, 'wood', WOOD); k.box(Math.min(a, a + s * 1), y + 3, z + d / 2 - 0.9, Math.max(a, a + s * 1), y + 4.2, z + d / 2, 'crate', 0xc9935a);
    } else k.crate(x + (i % 2 ? 1 : -1) * (w / 2 + 0.8), z + d / 4, 1.4);
  });
  // Fountain square with a few stalls
  k.box(20.4, G, -31, 32, G + 0.35, -21, 'stone', STONE); k.prop('fountain2', 26, G + 0.35, -26, 0, {}); k.cylinder(26, -26, G + 0.35, G + 1.05, 2.6, 'stone'); k.cylinder(26, -26, G + 1.05, G + 2.95, 0.5, 'stone');
  for (const [x, z, q, c] of [[21, -36, 1, RED], [31, -18.4, 0, BLUE], [21, -18.4, 0, 0xe0a526]]) k.stall(x, z, q, c);
  for (const [x, z] of [[18.6, -46], [18.6, -8], [33.4, -31.6], [8.4, -24], [53, -28], [-50, -2], [-60, -50], [-12, -64], [30, 13], [8, 20.6], [-46, 30]]) p.lamp(x, z);
  for (const [x, z, q] of [[29.6, -30.4, 0], [22.4, -30.4, 0], [8.6, -38, 3], [44, 12, 2], [-60.4, 27, 2]]) k.bench(x, z, q);
  k.car(9, -49, 2, BLUE); k.car(33.6, -46, 1, 0xd8b04a); k.car(46, -14.4, 1, 0x4d6b57, true); k.car(-49, 2, 0, RED);
  for (const [a, b, c, d] of [[-14, -40, -14, -28], [44, -40, 44, -30], [44.4, -1, 44.4, 4], [-74, -20, -74, -8], [-45, 8, -45, 15]]) p.fence(a, b, c, d, 1.1, WHITE);
}

function harbour(k, p) {
  // Quay wall, fish market under a roof on posts, piers and boathouses
  k.box(-10, -3, 32.4, 43.6, G + 0.05, 34.4, 'stone', STONE); k.box(43.6, -3, 34.4, 45.6, G + 0.05, 52.4, 'stone', STONE); k.box(45.6, -3, 50.4, 89.5, G + 0.05, 52.4, 'concrete', 0xa7a298);
  k.box(12.6, G + 4, 23.6, 33.4, G + 4.35, 31.4, 'metal', 0x4f8a86, { top: ['metal', 0x4f8a86] });
  for (const x of [13.2, 19.8, 26.2, 32.8]) for (const z of [24.2, 30.8]) k.box(x - 0.2, G, z - 0.2, x + 0.2, G + 4, z + 0.2, 'wood', WHITE);
  for (const [x, q, c] of [[16.4, 0, BLUE], [23, 0, RED], [29.6, 0, 0x4f8a86]]) k.stall(x, 28.6, q, c);
  k.sign(23, G + 4.9, 23.5, 0, 11, 1.1, 'RYBÍ TRH', '#24465c', '#fff4d8', { border: true, thick: 0.14 });
  k.crate(34.6, 25, 1.5, G); k.crate(34.8, 26.8, 1.7, G); k.box(34, G, 27.7, 36, G + 3, 29.6, 'crate', 0xb98350); k.crate(11, 30.6, 1.2, G);
  for (const [x, z] of [[37, 31], [9, 31], [-8, 31]]) { k.prop('barrel', x, G, z, 0, { c: BLUE }); k.cylinder(x, z, G, G + 0.95, 0.32, 'metal'); }
  p.thing('netrack', 40, 25, 1, [4, 1.9, 0.4], 'wood', {}, G); p.thing('netrack', 6, 26, 0, [4, 1.9, 0.4], 'wood', {}, G);
  // Piers: decks on piles
  const deck = (x0, z0, x1, z1) => { k.box(x0, G - 0.4, z0, x1, G - 0.15, z1, 'wood', WOOD); const nx = Math.max(1, Math.round((x1 - x0) / 5)), nz = Math.max(1, Math.round((z1 - z0) / 5)); for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { if (i % nx && j % nz) continue; const x = lerp(x0 + 0.15, x1 - 0.15, i / nx), z = lerp(z0 + 0.15, z1 - 0.15, j / nz); k.prop('pole', x, -3.2, z, 0, { h: 3.2 + G + 0.35, r: 0.16, c: 0x6e5236 }); k.cylinder(x, z, -3.2, G + 0.35, 0.16, 'wood'); } };
  deck(2, 34.4, 5, 60); deck(-3, 57, 2, 60); deck(24, 34.4, 27, 56); deck(27, 53, 35, 56);
  for (const [x, z] of [[4.4, 58.8], [34, 55]]) { k.prop('lamp2', x, G - 0.15, z, 0, { c: 0x39423f }); k.cylinder(x, z, G - 0.15, G + 4.4, 0.12, 'metal'); }
  k.crate(3, 52, 1.1, G - 0.15); k.crate(31, 53.8, 1.2, G - 0.15);
  // Boathouses on the bank of the mouth
  for (const [z, c, rc] of [[17.2, 0xc8402f, 0x50606c], [27.2, 0x2f6a9a, 0x50606c]]) { p.house(-10, z - 2.8, -3, z + 2.8, 2.8, 1.8, 'x', c, { mat: 'wood', roofC: rc, y: G, over: 0.2 }); k.prop('gate', -2.98, G, z, -PI / 2, { w: 3, h: 2.3, c: 0xf3eee0 }); }
  k.crate(-2.2, 18.6, 1.5, G);
}

function boats(k, p) {
  const big = (x, z, q, c) => { const y = -0.75; k.prop('trawler', x, y, z, q * PI / 2, { c }); const L = (a, b, d, e, f, g) => k.local(x, z, q, a, y + b, d, e, y + f, g, 'wood'); L(-1.8, 0, -3.4, 1.8, 1.75, 4.6); L(-1.1, 0, -5, 1.1, 2.05, -3.4); L(-1.2, 1.75, 0.4, 1.2, 4, 3); k.cylinder(x, z + (q === 2 ? 1.6 : q === 0 ? -1.6 : 0), y + 1.75, y + 6.4, 0.1, 'wood'); };
  big(9.2, 45, 0, 0x2f6a9a); big(18.8, 42.4, 2, 0xc8402f); big(31.4, 45, 0, 0x3f8a6a); big(-2.4, 50, 0, 0xe0a526);
  for (const [x, z, q, c] of [[7, 56, 0, RED], [22, 52, 0, BLUE], [38, 40, 1, WHITE], [-36, 53, 1, 0x3f8a6a]]) p.thing('rowboat', x, z, q, [1.7, 0.75, 4], 'wood', { c }, -0.3);
  for (const [x, z, q, c] of [[-32, 34, 1, BLUE], [-47, 38, 0, RED]]) p.thing('rowboat', x, z, q, [1.7, 0.75, 4], 'wood', { c, land: true });
}

function dock(k, p) {
  // Stacks of containers with lanes to run along, and a gantry crane that the truck fits under
  const C = [0xb5452f, 0x2f6a9a, 0xd9a02c, 0x3f8a6a, 0x8a8f96, 0xc86a2c], c = (i) => C[i % 6], h = 2.6;
  const stack = (x, z, q, n, i) => { for (let j = 0; j < n; j++) p.container(x, z, q, c(i + j * 2 + (j ? 1 : 0)), G + j * h); };
  [[74, 26, 0, 2], [74, 33.4, 0, 1], [79.4, 26, 0, 3], [79.4, 33.4, 0, 2], [84.8, 28.5, 0, 1], [74, 42, 0, 3], [79.4, 42, 0, 1], [79.4, 48, 0, 1], [85, 41, 0, 2], [52, 25.4, 1, 1], [58, 44.6, 1, 0], [51, 35, 1, 2], [51, 41.4, 1, 1], [57.2, 35, 1, 1]].forEach(([x, z, q, n], i) => stack(x, z, q, n, i));
  k.crate(76.4, 37.6, 1.4, G); k.crate(82.6, 44.6, 1.5, G); k.box(47.4, G, 38, 49.4, G + 1.5, 39.8, 'crate', 0xb98350); k.crate(55.8, 27.6, 1.5, G);
  const y = G + 11, g = 0x3f6f9a;
  for (const z of [30, 47]) for (const x of [61.4, 70.6]) { k.box(x - 0.45, G, z - 0.45, x + 0.45, y, z + 0.45, 'metal', g); k.box(x - 0.9, G, z - 1.3, x + 0.9, G + 0.7, z + 1.3, 'metal', 0x2f3a44); }
  for (const z of [30, 47]) k.box(60.8, y, z - 0.5, 71.2, y + 1, z + 0.5, 'metal', g);
  for (const x of [61.4, 70.6]) k.box(x - 0.5, y, 30.5, x + 0.5, y + 1, 46.5, 'metal', g);
  k.box(61.9, y + 1, 37, 70.1, y + 1.5, 40, 'metal', 0xe0a526); k.prop('hook', 66, y + 1, 38.5, 0, { l: 4 }); k.box(63, G + 5.1, 36, 69, G + 7.7, 38.4 + 2.6, 'metal', 0xb5452f, { bottom: true });
  k.sign(66, y + 0.5, 29.42, 0, 7, 0.9, 'PŘÍSTAV', '#24465c', '#fff4d8', { border: true });
  p.lamp(48, 22.4); p.lamp(87, 22.6); p.lamp(47.4, 48.6);
}

function wreck(k, p) {
  // Broken freighter on the sandbank; one can walk between the halves and climb to the bridge
  const x = 14, z = 72, y = -0.7, c = 0x7a4a38;
  k.prop('wreck', x, y, z, 0, { c });
  k.solid(x - 11, y, z - 2.8, x - 2.4, y + 3.4, z + 2.8, 'metal'); k.solid(x - 14, y, z - 1.5, x - 11, y + 4.4, z + 1.5, 'metal');   // bow
  k.solid(x + 1.4, y, z - 2.8, x + 11, y + 3, z + 2.8, 'metal'); k.solid(x + 5.6, y + 3, z - 2.2, x + 10, y + 5.4, z + 2.2, 'metal'); k.solid(x + 6.2, y + 5.4, z - 1.8, x + 9.4, y + 7.6, z + 1.8, 'metal'); // stern with the bridge
  k.cylinder(x + 7.8, z, y + 7.6, y + 10.4, 0.55, 'metal');
  k.ramp(x + 1.8, 0.2, z + 2.8, x + 6.4, y + 3, z + 4.1, 'x+', 'wood', WOOD); k.ramp(x - 9, 0.2, z - 4.1, x - 4, y + 3.4, z - 2.8, 'x-', 'wood', WOOD);
  k.crate(x + 4.4, z - 1.4, 1.2, y + 3); k.crate(x - 9.4, z + 1.2, 1.1, y + 3.4);
}

function beach(k, p) {
  for (const [x, z, c] of [[-34, 38, RED], [-42, 35, BLUE], [-49, 40, 0xe0a526], [-54, 36, RED], [-38, 30.6, 0x3f8a6a]]) { const y = k.h(x, z); k.prop('parasol', x, y - 0.7, z, 0, { c }); k.cylinder(x, z, y, y + 2.1, 0.06, 'metal'); k.prop('towel', x + 1.2, y + 0.03, z + 0.5, k.range(-0.4, 0.4), { c }); k.prop('towel', x - 1.3, y + 0.03, z + 0.3, k.range(-0.4, 0.4), { c: WHITE }); }
  // Bar on stilts with a lookout deck
  const y = k.h(-30, 31) + 0.9;
  k.box(-34.4, y - 0.25, 25.6, -26, y, 31, 'wood', WOOD); for (const x of [-34, -26.4]) for (const z of [26, 30.6]) { k.box(x - 0.15, y - 2.6, z - 0.15, x + 0.15, y + 3, z + 0.15, 'wood', 0x6e5236); }
  k.box(-34.8, y + 3, 25.2, -25.6, y + 3.3, 31.4, 'wood', 0xc9a45a); k.box(-33.6, y, 26, -30.4, y + 1.1, 27, 'wood', RED); k.ramp(-26, y - 1.2, 27.4, -23.4, y, 29.4, 'x-', 'wood', WOOD); k.sign(-30.2, y + 3.85, 31, 2, 6, 1, 'BAR U PELIKÁNA', '#2f6a6a', '#ffe7a8', { border: true, thick: 0.12 });
  k.crate(-35.4, 28, 1.6, k.h(-35.4, 28)); k.box(-37.6, k.h(-36.8, 26.4) - 0.2, 25.6, -36, y + 1.6, 27.2, 'crate', 0xb98350);
  p.thing('volley', -45, 42.4, 0, [6, 2.4, 0.2], 'cloth', {}, k.h(-45, 42.4)); for (const [x, z] of [[-52, 44], [-38, 42]]) k.prop('sandcastle', x, k.h(x, z), z, 0, {});
  for (const [x, z, r, h] of [[-58, 74, 2, 2.2], [-74, 72, 2.2, 2.6], [-79, 64, 2.4, 3], [-56, 70, 1.4, 1.5], [-72, 52, 1.8, 2], [-57, 54, 1.7, 1.6], [-80, 46, 2, 2.4], [42, 84, 2.6, 2.6], [47, 80, 2, 2], [52, 85, 2.6, 3], [60, 82, 2.2, 2.2], [68, 86, 2.8, 3.2], [77, 83, 2.4, 2.6], [84, 86, 3, 3.4], [40, 62, 1.6, 1.6], [56, 66, 1.8, 1.9], [-30, 82, 1.8, 1.7]]) k.rock(x, z, r, h + Math.max(0, -k.h(x, z)), k.h(x, z));
  // Giant driftwood
  for (const [x, z, len] of [[-24, 57.6, 8], [-56, 47, 7]]) { const y0 = k.h(x, z) + 0.4; k.prop('log', x, y0, z, 0, { len, r: 0.5, axis: 'x' }); k.solid(x - len / 2, y0 - 0.5, z - 0.42, x + len / 2, y0 + 0.46, z + 0.42, 'wood'); }
}

function growth(k, p) {
  const all = [-CORE + 2, -CORE + 2, CORE - 2, CORE - 2], river = (x, z) => Math.abs(x - riverX(z));
  const town = (x, z) => (x > -14 && x < 54 && z > -50 && z < 35) || (x > 44 && z > 18 && z < 53) || Math.hypot(x - SHOP.x, z - SHOP.z) < 16 || Math.hypot(x - LIGHT.x, z - LIGHT.z) < 12;
  const open = (gap, r) => (x, z) => field.dist(x, z) > gap && !town(x, z) && k.h(x, z) > 0.6 && river(x, z) > 9 && k.free(x, z, r);
  k.scatter(900, all, (x, z) => open(6, 2)(x, z) && z > 14 && x < -20, (x, z) => k.tree('palm', x, z, k.range(0.8, 1.2)));
  k.scatter(420, all, (x, z) => open(6, 2.2)(x, z) && z < 14, (x, z) => p.tree('pine', x, z, k.range(0.8, 1.3)));
  k.scatter(60, [-12, -48, 52, 16], (x, z) => field.dist(x, z) > 5.4 && k.free(x, z, 1.9), (x, z) => p.tree('oak', x, z, k.range(0.6, 0.85)));
  k.scatter(900, [-48, -88, -4, 46], (x, z) => { const d = river(x, z), y = k.h(x, z); return d > 6 && d < 12 && y > -0.7 && y < 0.7 && field.dist(x, z) > 6.5 && Math.abs(z - 22) > 2.6 && k.free(x, z, 1.5); }, (x, z) => p.tree('mangrove', x, z, k.range(0.75, 1.2)));
  k.scatter(1500, [-52, -88, 0, 46], (x, z) => { const y = k.h(x, z); return river(x, z) < 13 && y > -0.55 && y < 0.45 && field.dist(x, z) > 4.6 && k.free(x, z, 0.4); }, (x, z) => p.plant('reeds', x, z, k.range(0.7, 1.15)));
  k.scatter(500, [-88, 10, -14, 80], (x, z) => k.h(x, z) > 0.35 && field.dist(x, z) > 4.4 && k.free(x, z, 0.4), (x, z) => p.plant('dune', x, z, k.range(0.7, 1.3)));
  k.scatter(70, [-6, 62, 34, 86], (x, z) => k.h(x, z) > 0.2 && k.free(x, z, 0.5), (x, z) => p.plant('dune', x, z, k.range(0.7, 1.1)));
  k.scatter(260, all, open(4.8, 0.8), (x, z) => p.plant('greenBush', x, z, k.range(0.7, 1.2)));
  k.scatter(120, [-12, -50, 54, 16], (x, z) => field.dist(x, z) > 4.6 && k.free(x, z, 0.6), (x, z) => p.plant('flowers', x, z, k.range(0.8, 1.2)));
  k.scatter(60, all, open(5.6, 1.4), (x, z) => { const r = k.range(0.6, 1.5); k.rock(x, z, r, r * k.range(0.7, 1.2)); });
}
