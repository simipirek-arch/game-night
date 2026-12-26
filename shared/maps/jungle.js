// Prales: an overgrown stepped temple between a river and a grove of giant trees, and the jungle around it.
// x grows to the east, z to the south. The core (+-82 m) is the whole map of v2: hunting camp (shop) in the north-east, ruins in the south-east.
// Around it a ring road through eight districts (jungleDistricts.js). The river rises under the waterfall in the north, runs through the core, spreads
// into the swamp in the south and leaves through a cave. All water lies at WATER.

import { gadgetsOf } from './gadgets.js';
import { createKit, heightGrid, smooth, lerp, curve, distToPath } from './kit.js';
import { createTown } from './town.js';
import { createWild, levels, nearestY, pad, routes, wayField } from './wild.js';
import { BAMBOO, CABINS, COURTS, DISTRICTS, LOTS, MASSIF, build as districts, wilderness } from './jungleDistricts.js';
import { fitCore } from './shopkit.js';

const HALF = 256, C = 82, CORE = 84;
const PI = Math.PI;
const G = 0.4; // height of flat ground (roads, temple, camp)
const WATER = -0.55;
const T = { x: -22, z: -6 }; // temple centre
const SHOP = { x: 55, z: -50 };

const riverX = (z) => 23 + 6 * Math.sin(z * 0.045);
const LOOP = curve([[48, -40], [58, -26], [62, -6], [60, 14], [70, 30], [66, 50], [50, 59], [36, 60], [18, 60], [2, 60], [-20, 50], [-44, 48], [-55, 34], [-57, 10], [-58, -16], [-50, -40], [-28, -52], [-4, -50], [8, -46], [18, -46], [32, -45]], true);
const INNER = curve([[60, 6], [48, 8], [36, 8], [10, 8], [5, 16], [-4, 25], [-22, 27], [-42, 24], [-57, 18]], false);
const NORTH = curve([[10, 8], [6, -8], [6, -26], [2, -38], [-6, -50]], false);
const ROADS = [LOOP, INNER, NORTH];
const HUMPS = [[-57, -2, 0.6], [61, 4, 0.5]];
const FLAT = [[T.x, T.z, 25, 6], [SHOP.x, SHOP.z, 17, 7], [52, 34, 15, 6], [-68, 34, 9, 6]]; // x, z, radius, blend

// --- the land around the core ---

const LAKE = { x: 18, z: -166, rx: 34, rz: 29 }, SWAMP = { x: 9, z: 164, rx: 49, rz: 38 };
const ISLANDS = [[-22, 150, 6], [4, 146, 7], [34, 158, 7], [-20, 180, 7], [22, 184, 6], [42, 140, 5]]; // dry places in the swamp: x, z, radius
const FORD = { x: 24, z: -118 };
const D = 1.2; // height of the two bridges for the truck
const RING = [
  [10, -118, 0.3], [38, -119, 0.3], [62, -123], [90, -124], [114, -131], [140, -127], [174, -119], [207, -110], [221, -82], [214, -46], [205, -5], [214, 40], [205, 84], [213, 124], [225, 164], [210, 204], [172, 222], [126, 222], [85, 216], [48, 222], [14, 222, D], [-14, 222, D],
  [-50, 218], [-94, 222], [-134, 215], [-180, 222], [-214, 204], [-223, 165], [-206, 125], [-215, 86], [-205, 45], [-216, 0], [-208, -45], [-219, -84], [-211, -125], [-223, -170], [-206, -211], [-160, -221], [-116, -205], [-93, -166], [-77, -130], [-36, -120],
];
const WAYS = [
  [[207, -110], [226, -160], [206, -212], [160, -229], [112, -216], [72, -229], [0, -234], [-60, -229], [-116, -205]],     // around the massif in the north
  [[-57.6, -1, G + 0.5], [-78, -2], [-98, 8], [-118, 9], [-141, 25], [-173, 33], [-205, 45]],                              // through Vetvov
  [[-50, -40, G], [-49, -62], [-61, -84], [-77, -130]],                                                                    // to the pyramid
  [[-28, -52, G], [-19, -70], [-20, -92], [-36, -120]],                                                                    // to the lake
  [[60, 14, G], [76, 9], [103, 4], [132, 18], [168, 28], [205, 18]],                                                       // through the research camp
  [[103, 4], [118, -38], [126, -84], [140, -127]],                                                                         // to the wreck
  [[66, 50, G], [80, 50], [98, 63], [116, 98], [113, 150], [120, 186], [126, 222]],                                        // to the lost city
  [[50, 59, G], [52, 80], [60, 110], [66, 150], [70, 186], [85, 216]],                                                     // east bank
  [[-30, 49.3, G], [-35, 72], [-38, 110], [-47, 150], [-51, 186], [-50, 218]],                                             // west bank
  [[-38, 110], [-6, 112], [6, 112, D], [30, 112, D], [60, 110]],                                                           // bridge over the river
  [[-38, 110], [-80, 112], [-122, 124], [-164, 122], [-206, 125]],                                                         // to the head of the god
];
const RIVER = curve([[18, -160], [20, -142], [FORD.x, FORD.z], [28, -101], ...Array.from({ length: 12 }, (_, i) => { const z = -88 + i * 16; return [riverX(z), z]; }), [18, 104], [18, 118], [12, 140], [16, 164], [6, 186], [0, 206], [0, 236], [-6, 262]], false, 5);

let field, stream, level, roads, paths;
/** Hills without roads and water. */
function hills(x, z) {
  const e = Math.max(Math.abs(x), Math.abs(z));
  let h = 1.5 + 1.5 * Math.sin(x * 0.071 + 1.3) * Math.cos(z * 0.083) + 0.9 * Math.sin(x * 0.13 - z * 0.11 + 2);
  if (e > CORE) h += smooth(CORE, 130, e) * (0.9 + 1.9 * Math.sin(x * 0.023 + 0.7) * Math.cos(z * 0.027 + 0.4));
  return h;
}
function terrain() {
  const base = (x, z) => Math.max(0.4, hills(x, z));
  roads = routes(base, [{ pts: RING, closed: true, seg: 4 }, ...WAYS.map((pts) => ({ pts, seg: 4 }))], { grade: 0.11 });
  field = wayField(HALF, CORE, roads, 4.2, 9.5);
  paths = wayField(CORE + 12, CORE, ROADS.map((r) => r.map(([x, z]) => [x, z, G])), 4.2, 9.5, 2);
  stream = wayField(HALF, CORE, [RIVER.map(([x, z]) => [x, z, 0])], 4.2, 14, 1);
  const near = (x, z) => nearestY(roads, x, z, 9), [mx, mz, mw, md] = MASSIF;
  level = levels(HALF, [
    [mx + mw / 2, mz + md / 2 - 2.5, mw / 2 + 3, md / 2 - 2, 3, 0.1], pad(BAMBOO, 1, 6), ...COURTS.map((r) => pad(r, 1.5, 7)),
    ...DISTRICTS.map(([, , , , , x, z, q]) => { const [dx, dz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][q]; return [x, z, q & 1 ? 15.5 : 13.5, q & 1 ? 13.5 : 15.5, 6, near(x + dx * 20, z + dz * 20)]; }),
    ...LOTS.map(([, x, z, q, w, d, y]) => [x, z, (q & 1 ? d : w) / 2 + 1.6, (q & 1 ? w : d) / 2 + 1.6, 7, y]),
    ...CABINS.map((c) => pad(c, 1.6, 5)),
  ], (x, z) => Math.max(0.4, field.blend(x, z, base(x, z))));
}
/** Distance to the middle of an ellipse as a share of its size, crooked at the edge. */
const oval = (o, x, z) => { const a = (x - o.x) / o.rx, b = (z - o.z) / o.rz, d = a * a + b * b; return d > 2 ? 2 : Math.sqrt(d) + 0.07 * Math.sin(x * 0.21) * Math.sin(z * 0.19 + 1); };

function coreHeight(x, z) {
  // Hills
  let h = 1.5 + 1.5 * Math.sin(x * 0.071 + 1.3) * Math.cos(z * 0.083) + 0.9 * Math.sin(x * 0.13 - z * 0.11 + 2) + 0.35 * Math.sin(x * 0.31) * Math.sin(z * 0.29 + 1);
  h = Math.max(h, 0.15);
  // Higher ground where the map of v2 ended
  h += 2.2 * smooth(64, 80, Math.max(Math.abs(x), Math.abs(z)));
  let flat = 1 - smooth(4.2, 9.5, paths.dist(x, z));
  for (let i = 0; i < FLAT.length; i++) { const f = FLAT[i], a = x - f[0], b = z - f[1], d = a * a + b * b; if (d < (f[2] + f[3]) ** 2) flat = Math.max(flat, 1 - smooth(f[2], f[2] + f[3], Math.sqrt(d))); }
  h = lerp(h, G, flat);
  // Humps on the long straights
  for (const [hx, hz, a] of HUMPS) if (Math.abs(x - hx) < 6.5) h += a * Math.exp(-((z - hz) ** 2) / 5) * (1 - smooth(4, 6.5, Math.abs(x - hx)));
  if (field.dist(x, z) < 9.5 && Math.max(Math.abs(x), Math.abs(z)) > 58) h = field.blend(x, z, h);
  // River bed; a shallow ford where the main loop crosses in the north
  const d = Math.abs(x - riverX(z));
  const ford = 1 - smooth(4.5, 9, Math.abs(z + 46)), pool = Math.exp(-((z + 14) ** 2) / 90) * 0.5;
  const w = lerp(8.6, 9.6, ford);
  return lerp(lerp(-1.25 - pool, -0.85, ford), h, smooth(4.2, w, d));
}

function height(x, z) {
  const e = Math.max(Math.abs(x), Math.abs(z));
  if (e <= C) return coreHeight(x, z);
  let h = Math.max(0.25, hills(x, z) + 0.35 * Math.sin(x * 0.31) * Math.sin(z * 0.29 + 1)) + 2.2 * smooth(116, 82, e);
  if (e > 240) h = lerp(h, 2.6, smooth(240, 256, e));
  h = field.blend(x, z, h);
  // The lake under the waterfall and the swamp with its islands
  const l = oval(LAKE, x, z);
  if (l < 1.3) h = lerp(-1.75, h, smooth(0.72, 1.2, l));
  const s = oval(SWAMP, x, z);
  if (s < 1.2) {
    let y = -0.95 + 1.5 * smooth(0.45, 0.95, Math.sin(x * 0.19 + 1) * Math.cos(z * 0.17 + 0.5) + 0.35 * Math.sin(x * 0.37 - z * 0.29));
    for (const [ix, iz, r] of ISLANDS) { const d = Math.hypot(x - ix, z - iz); if (d < r + 4) y = lerp(0.5, y, smooth(r - 0.5, r + 4, d)); }
    h = lerp(y, h, smooth(0.86, 1.14, s));
  }
  const d = stream.dist(x, z);
  if (d < 10) {
    const f = Math.hypot(x - FORD.x, z - FORD.z), ford = 1 - smooth(6, 11, f);
    h = lerp(lerp(-1.3, -0.85, ford), h, smooth(4.2, lerp(8.8, 9.8, ford), d));
  }
  return level(x, z, h);
}

export function build() {
  const k = createKit({ half: HALF, core: CORE, seed: 77, baseType: 'grass' }), t = createTown(k, { top: null });
  terrain();
  const heightAt = heightGrid(HALF, height, { core: CORE, step: 2 });
  k.setHeight(heightAt);

  // Ground types: steep = stone, river bed = water, banks = sand
  const near = Math.abs, inCore = (type, test) => k.fill(-C, -C, C, C, type, test);
  inCore('stone', (x, z) => { const a = heightAt(x + 0.7, z) - heightAt(x - 0.7, z), b = heightAt(x, z + 0.7) - heightAt(x, z - 0.7); return a * a + b * b > 1.5625; });
  inCore('sand', (x, z) => near(x - riverX(z)) < 11 && heightAt(x, z) < 0.05);
  for (let x = -HALF; x < HALF; x += 2) for (let z = -HALF; z < HALF; z += 2) {
    if (x >= -C && x < C && z >= -C && z < C) continue;
    const h = heightAt(x + 1, z + 1), a = heightAt(x + 1.7, z + 1) - heightAt(x + 0.3, z + 1), b = heightAt(x + 1, z + 1.7) - heightAt(x + 1, z + 0.3);
    if (h < 0.4) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const y = heightAt(x + i + 0.5, z + j + 0.5); if (y < 0.05) k.fill(x + i, z + j, x + i + 1, z + j + 1, y < WATER ? 'water' : 'sand'); }
    else if (a * a + b * b > 1.5625) k.fill(x, z, x + 2, z + 2, 'stone');
  }
  k.paint.push({ k: 'raster', types: ['stone', 'sand', 'water'] });
  for (const r of ROADS) k.path(r, 7.4, 'dirt', { soft: 1, tracks: true });
  for (const r of roads) k.path(r.map(([x, z]) => [x, z]), 7.4, 'dirt', { soft: 1, tracks: true });
  k.circle(SHOP.x, SHOP.z, 15, 'dirt', { soft: 1 });
  k.circle(T.x, T.z, 23, 'stone', { soft: 1.2, tex: 'cobble', c: 0x8f8b6c });
  k.circle(52, 34, 13, 'stone', { soft: 1.5, tex: 'cobble', c: 0x8f8b6c });
  inCore('water', (x, z) => near(x - riverX(z)) < 11 && heightAt(x, z) < WATER);
  k.fill(FORD.x - 12, FORD.z - 8, FORD.x + 12, FORD.z + 8, 'water', (x, z) => heightAt(x, z) < WATER);
  k.paint.push({ k: 'raster', types: ['water'] });

  const hunters = [[-9.6, 6], [-9.8, 2], [-9.8, -2], [-9.6, -6], [-11.3, 4], [-11.5, 0], [-11.3, -4], [-6, 9.6]].map(([x, z]) => ({ x: SHOP.x + x, z: SHOP.z + z, yaw: Math.atan2(x, z) })); // facing the shop and the truck
  const animals = [
    [-73, 20], [-70, 48], [-34, 40], [-10, 40], [6, 46], [36, 48], [52, 34], [72, 60], [40, 73], [-10, 70], [-44, 66], [-70, 68],
    [-70, -8], [-70, -34], [-68, -64], [-40, -66], [-22, -34], [-14, -66], [-14, -6], [38, 26], [-46, -4], [72, 18],
  ].map(([x, z], i) => ({ x, z, yaw: Math.atan2(x, z) + (i % 3 - 1) * 0.4 }));
  const wildlife = [
    [-74, 0], [-74, 40], [-74, -50], [-50, -60], [-30, -72], [0, -70], [-8, -40], [8, -31], [34, -20], [40, 20], [74, 40], [60, 72], [8, 72], [-26, 72],
    [-60, 60], [-30, 60], [10, 34], [-14, 34], [-48, 36], [-66, 6], [74, 0], [36, -4], [-66, -20], [44, 46], [-36, -40], [72, -20],
  ].map(([x, z]) => ({ x, z }));
  k.keep.push(...hunters, ...animals, ...wildlife);
  const truck = { x: SHOP.x - 2, z: SHOP.z + 3, yaw: 2.4 }, shop = { ...SHOP, r: 9, yaw: PI / 2 };
  t.district('core', 'Chrám v pralese', 0, 0, 100);
  t.ownShop({ ...shop, truck, hunters });

  temple(k);
  aqueduct(k);
  bridges(k);
  camp(k);
  ruins(k);
  treehouses(k);
  extras(k);
  for (let i = 0; i < 14; i++) k.rand(); // the rocks at the old edge took these numbers; the plants of the core stand where they stood
  plants(k);
  for (const { p: a, to } of gadgetsOf('jungle', heightAt)) for (const q of [a, to ?? a]) k.keep.push({ x: q[0], z: q[2] });

  const w = createWild(k, t, { snow: false, rock: 0x7e7c68, wood: 0xa9794a, dark: 0x6e4a2b, roofs: [0x7d8a4a, 0x9c7a45, 0x6f7d42, 0xa8874a], walls: [0xa87747, 0x8f6a42, 0xb98a55, 0x96683e], top: ['moss', 0xa9b27a], dist: field.dist });
  const site = { field, stream, WATER, D, ISLANDS, SWAMP, LAKE };
  districts(k, t, w, site);
  boundary(k);
  wilderness(k, t, w, site);

  return {
    id: 'jungle', half: HALF, heightAt, groundType: k.groundType, waterLevel: WATER, ...t.finish('jungle', { hunters, animals, wildlife }),
    colliders: k.colliders, props: k.props, paint: k.paint, baseType: 'grass',
    truck, shop,
    env: {
      sky: [0x37879e, 0xf5dc9a], fog: [0xc2cf98, 60, 350], sun: [0.45, 0.72, 0.4], sunColor: 0xffe2a0, sunI: 2.7,
      hemi: [0xdceecb, 0x827d50, 1.75], ambientSound: 'jungle',
    },
  };
}

const ST = [0xd0c6a2, 0xc3ba94, 0xdacfac];

function temple(k) {
  const { x, z } = T, c = ST[0], moss = { top: ['moss', 0xa9b27a] };
  const block = (x0, y0, z0, x1, y1, z1, col = c, opt = moss) => k.box(x + x0, y0, z + z0, x + x1, y1, z + z1, 'stone', col, opt);
  // Tier 1 (top 3.6) has cross corridors 4 m wide with a chamber in the middle
  const t1 = G + 3.2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    block(Math.min(sx * 2, sx * 20), 0, Math.min(sz * 5, sz * 20), Math.max(sx * 2, sx * 20), t1, Math.max(sz * 5, sz * 20));
    block(Math.min(sx * 5, sx * 20), 0, Math.min(sz * 2, sz * 5), Math.max(sx * 5, sx * 20), t1, Math.max(sz * 2, sz * 5));
  }
  const roof = [t1 - 0.5, t1];
  block(-20, roof[0], -2, 20, roof[1], 2); block(-2, roof[0], -20, 2, roof[1], -2); block(-2, roof[0], 2, 2, roof[1], 20);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) block(Math.min(sx * 2, sx * 5), roof[0], Math.min(sz * 2, sz * 5), Math.max(sx * 2, sx * 5), roof[1], Math.max(sz * 2, sz * 5));
  // Glowing idol in the chamber
  block(-0.8, G, -0.8, 0.8, G + 0.7, 0.8, ST[2]); k.prop('idol', x, G + 0.7, z, 0, { s: 0.8 }); k.cylinder(x, z, G + 0.7, G + 1.9, 0.45, 'stone');
  // Upper tiers
  const t2 = t1 + 2.7, t3 = t2 + 2.7, t4 = t3 + 2.4;
  block(-14, t1, -14, 14, t2, 14, ST[1]); block(-9, t2, -9, 9, t3, 9, ST[2]); block(-5, t3, -5, 5, t4, 5, ST[0]);
  // Main stairs south and north, side stairs east and west
  const stairs = { steps: true };
  k.ramp(x - 11, G, z + 20, x - 6, t1, z + 26, 'z-', 'stone', ST[2], stairs); k.ramp(x + 6, G, z + 20, x + 11, t1, z + 26, 'z-', 'stone', ST[2], stairs);
  k.ramp(x - 11, G, z - 26, x - 6, t1, z - 20, 'z+', 'stone', ST[2], stairs); k.ramp(x + 6, G, z - 26, x + 11, t1, z - 20, 'z+', 'stone', ST[2], stairs);
  k.ramp(x - 2.5, t1, z + 14, x + 2.5, t2, z + 18.5, 'z-', 'stone', ST[0], stairs); k.ramp(x - 2.5, t1, z - 18.5, x + 2.5, t2, z - 14, 'z+', 'stone', ST[0], stairs);
  k.ramp(x + 9, t2, z - 2, x + 12.4, t3, z + 2, 'x-', 'stone', ST[0], stairs); k.ramp(x - 12.4, t2, z - 2, x - 9, t3, z + 2, 'x+', 'stone', ST[0], stairs);
  k.ramp(x - 2, t3, z + 5, x + 2, t4, z + 7.9, 'z-', 'stone', ST[1], stairs);
  // Shrine on top
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) block(sx * 3.4 - 0.45, t4, sz * 3.4 - 0.45, sx * 3.4 + 0.45, t4 + 2.7, sz * 3.4 + 0.45, ST[2]);
  block(-4.4, t4 + 2.7, -4.4, 4.4, t4 + 3.3, 4.4, ST[1]); block(-2.6, t4 + 3.3, -2.6, 2.6, t4 + 4.3, 2.6, ST[0]);
  k.prop('idol', x, t4, z - 1, 0, { s: 1.35 }); k.cylinder(x, z - 1, t4, t4 + 2, 0.75, 'stone');
  // Corner blocks and broken parapets: cover on the terraces
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { block(sx * 18.6 - 1.2, t1, sz * 18.6 - 1.2, sx * 18.6 + 1.2, t1 + 1.7, sz * 18.6 + 1.2, ST[2]); block(sx * 12.8 - 0.9, t2, sz * 12.8 - 0.9, sx * 12.8 + 0.9, t2 + 1.4, sz * 12.8 + 0.9, ST[0]); }
  block(-19.8, t1, -9, -19.2, t1 + 1.1, -3); block(-19.8, t1, 4, -19.2, t1 + 1.1, 11); block(19.2, t1, 3, 19.8, t1 + 1.1, 12);
  // Banners and torches mark the main stairs
  for (const s of [-1, 1]) for (const bx of [-4.2, 4.2]) k.prop('banner', x + bx, t1 - 0.25, z + s * 20.02, s > 0 ? PI : 0, { w: 1.7, h: 2.1, c: 0xb23a2c });
  for (const s of [-1, 1]) for (const bx of [-3.6, 3.6]) { k.prop('torch', x + bx, t1, z + s * 19.4, 0); k.cylinder(x + bx, z + s * 19.4, t1, t1 + 1.8, 0.12, 'wood'); k.prop('banner', x + bx, t2 - 0.2, z + s * 14.02, s > 0 ? PI : 0, { w: 1.3, h: 1.6, c: 0x2f7d74 }); }
  // Wallrun wall beside the west face
  block(-24.4, 0, -13, -23.6, G + 5, 1, ST[1]); block(-24.4, 0, 5, -23.6, G + 3.6, 13, ST[1]);
  // Vines over the terrace edges
  for (let i = -18; i <= 18; i += 3) for (const [vx, vz, ry] of [[i, 20.03, PI], [i, -20.03, 0], [20.03, i, -PI / 2], [-20.03, i, PI / 2]]) {
    if (Math.abs(i) < 3 || (Math.abs(vz) > 19 && Math.abs(Math.abs(i) - 8.5) < 3.4) || k.rand() < 0.35) continue;
    k.prop('vine', x + vx, t1, z + vz, ry, { w: k.range(1.2, 2.2), h: k.range(1.4, 3) });
  }
}

function aqueduct(k) {
  // From the east bank over the river onto temple tier 1; the middle has fallen into the water
  const z0 = T.z - 9, z1 = z0 + 2.4, top = G + 3.2, c = ST[1], o = { top: ['moss', 0xa9b27a] };
  const deck = (a, b) => k.box(a, top - 0.6, z0, b, top, z1, 'stone', c, o);
  deck(-2, 9.6); deck(10, 20.2); deck(24.6, 34); deck(34, 44);
  for (const px of [1, 11, 18.6, 25.6, 34, 42.4]) k.box(px - 0.6, Math.min(k.h(px, z0), k.h(px, z1)) - 0.6, z0 + 0.3, px + 0.6, top - 0.6, z1 - 0.3, 'stone', ST[0]);
  k.ramp(44, G, z0, 51, top, z1, 'x-', 'stone', ST[2], { steps: true, base: true });
  k.box(44, -1, z0, 51, G, z1, 'stone', ST[2]);
  k.box(9.6, top - 0.6, z0, 10, top, z1, 'stone', c, o);
  k.box(21, -2, z0 + 0.2, 23.6, -0.1, z1 + 0.6, 'stone', ST[0], o);
  for (const vx of [4, 14, 28, 38]) { k.prop('vine', vx, top, z1 + 0.03, PI, { w: 2, h: 1.6 }); k.prop('vine', vx + 2, top, z0 - 0.03, 0, { w: 1.6, h: 1.9 }); }
}

function bridges(k) {
  // Humpbacked stone bridge in the middle, wooden bridge in the south; both throw a fast truck into the air
  const span = (cx, cz, w, mat, c, top) => {
    const y = G + 1.1, o = { top: [top, c] };
    k.box(cx - 6, y - 0.45, cz - w, cx + 6, y, cz + w, mat, c, o);
    k.ramp(cx - 12.5, G - 0.15, cz - w, cx - 6, y, cz + w, 'x+', mat, c); k.ramp(cx + 6, G - 0.15, cz - w, cx + 12.5, y, cz + w, 'x-', mat, c);
    for (const s of [-1, 1]) {
      k.box(cx + s * 6 - (s > 0 ? 0 : 6.5), -1.6, cz - w, cx + s * 6 + (s > 0 ? 6.5 : 0), G - 0.15, cz + w, mat, c);
      const e = cz + s * (w - 0.2);
      if (mat === 'stone') k.box(cx - 6, y, e - 0.2, cx + 6, y + 0.7, e + 0.2, mat, ST[2], { top: ['moss', 0xa9b27a] });
      else { k.box(cx - 6, y + 0.75, e - 0.07, cx + 6, y + 0.9, e + 0.07, mat, c); for (const p of [-5.8, -2, 2, 5.8]) k.box(cx + p - 0.1, y, e - 0.1, cx + p + 0.1, y + 1, e + 0.1, mat, c); }
    }
  };
  span(riverX(8), 8, 4.2, 'stone', ST[0], 'stone');
  span(riverX(60), 60, 4, 'wood', 0xa9794a, 'wood');
  // Footbridge: a fallen giant between the two
  const z = 34, x = riverX(z);
  k.prop('log', x, 1.1, z, 0, { len: 21, r: 0.75, axis: 'x' }); k.solid(x - 10.5, 0.45, z - 0.62, x + 10.5, 1.8, z + 0.62, 'wood');
  k.ramp(x - 13.5, 0.2, z - 0.6, x - 10.5, 1.8, z + 0.6, 'x+', 'wood', 0x8a6238); k.ramp(x + 10.5, 0.2, z - 0.6, x + 13.5, 1.8, z + 0.6, 'x-', 'wood', 0x8a6238);
}

function camp(k) {
  const { x, z } = SHOP, W = 0x9c6b3f;
  // Log cabin north of the sell zone with a big sign, roof reachable over crates
  k.house(x - 7, z - 17, x + 5, z - 11.5, 3.2, 2.2, 'x', 0xa87747, { mat: 'logs', roofC: 0x7d8a4a, y: G });
  k.sign(x - 1, G + 3.2, z - 11.42, 2, 8, 0.95, 'VÝKUP ZVĚŘINY', '#5b3a1c', '#ffe7a8', { border: true });
  k.prop('door', x - 1, G, z - 11.46, PI, { c: 0x5b3a1c });
  fitCore(k, x - 1, G, z - 11.46, 1, { duck: [5.5, -2.8], joke: 'PEŘÍ ÚČTUJEME ZVLÁŠŤ' });
  k.crate(x + 6, z - 13, 1.5, G); k.crate(x + 5.9, z - 14.6, 1.6, G); k.box(x + 5.1, G, z - 16.6, x + 6.7, G + 2.5, z - 15.4, 'crate', 0xc9935a);
  // Shredder and grill on the east side
  k.prop('shredder', x + 12.2, G, z - 2, PI / 2); k.local(x + 12.2, z - 2, 1, -1.8, G, -1.4, 1.8, G + 2.3, 1.4, 'metal');
  k.prop('grill', x + 11.6, G, z + 4.5, PI / 2); k.local(x + 11.6, z + 4.5, 1, -1.1, G, -0.45, 1.1, G + 1, 0.45, 'metal');
  k.prop('campfire', x + 6, G, z + 11.6, 0);
  for (const [a, b, q] of [[6, 13.6, 0], [8.2, 11.6, 1], [3.8, 11.6, 1]]) { k.prop('log', x + a, G + 0.25, z + b, 0, { len: 1.8, r: 0.28, axis: q ? 'z' : 'x' }); k.local(x + a, z + b, q, -0.9, G, -0.25, 0.9, G + 0.5, 0.25, 'wood'); }
  // Tents
  for (const [a, b, c] of [[13, 11, 0xc8743a], [17.5, 5, 0x6f8a4a]]) { const X = x + a, Z = z + b; k.ramp(X - 1.6, G, Z - 1.8, X, G + 2.2, Z + 1.8, 'x+', 'cloth', c, { side: ['cloth', 0xe8d7b0] }); k.ramp(X, G, Z - 1.8, X + 1.6, G + 2.2, Z + 1.8, 'x-', 'cloth', c, { side: ['cloth', 0xe8d7b0] }); }
  // Lookout tower with a zigzag climb
  k.zigzag(x - 19.8, z - 17.5, 0, 2, 2.4, 4.6, 1.5, 'wood', W, G);
  k.box(x - 16.8, G + 4.6, z - 19, x - 12.6, G + 4.8, z - 14.8, 'wood', W);
  for (const [a, b] of [[-13, -15.2], [-13, -18.6]]) k.box(x + a - 0.15, G - 0.5, z + b - 0.15, x + a + 0.15, G + 4.6, z + b + 0.15, 'wood', W);
  k.box(x - 16.8, G + 4.8, z - 19, x - 12.6, G + 5.7, z - 18.85, 'wood', W); k.box(x - 12.75, G + 4.8, z - 18.85, x - 12.6, G + 5.7, z - 14.8, 'wood', W);
  k.barrel(x + 9.5, z - 10.8, 0x3b6ea8); k.barrel(x + 10.3, z - 10.6, 0xb03a2e); k.barrel(x + 9.9, z - 11.5, 0x4d6b57); k.crate(x + 15.5, z - 8, 1.3); k.crate(x + 15.6, z - 9.6, 1);
  k.prop('pole', x + 12, G, z - 7, 0, { h: 3.4, r: 0.1, c: W }); k.cylinder(x + 12, z - 7, G, G + 3.4, 0.1, 'wood'); k.prop('pole', x + 10, G, z + 9, 0, { h: 3.4, r: 0.1, c: W }); k.cylinder(x + 10, z + 9, G, G + 3.4, 0.1, 'wood');
  k.garland([x + 12, G + 3.3, z - 7], [x + 10, G + 3.3, z + 9], 0.9); k.garland([x + 5, G + 3.1, z - 11.4], [x + 12, G + 3.3, z - 7], 0.5);
}

function ruins(k) {
  const x = 52, z = 34, o = { top: ['moss', 0xa9b27a] };
  const b = (x0, z0, x1, z1, h, c = ST[1], y = 0) => k.box(x + x0, y, z + z0, x + x1, h, z + z1, 'stone', c, o);
  // Parallel wallrun walls
  b(-10, -8, 1, -7.2, G + 5); b(-7, -3.4, 5, -2.6, G + 4.4, ST[0]); b(3.6, -8, 9, -7.2, G + 3.4); b(8.2, -7.2, 9, -1, G + 5, ST[2]);
  b(8.2, 3, 9, 10, G + 4.4); b(3.4, 4.6, 4.2, 11, G + 5, ST[0]); b(-10, 9.2, -2, 10, G + 3.2); b(-10.8, 1, -10, 10, G + 4.6, ST[2]);
  // Platforms joined by gaps
  b(-7, 3.6, -3, 7, G + 2.4, ST[2]); b(-1, 5, 2.4, 8, G + 3.4, ST[0]); b(-9.6, 1, -7.4, 3, G + 1.2, ST[0]);
  k.ramp(x - 3, G, z + 3.8, x + 1.8, G + 2.4, z + 5, 'x-', 'stone', ST[0], { steps: true });
  // Gate: two pillars and a lintel, high enough for the truck
  b(-14.6, -3.6, -13.2, -2.2, G + 4, ST[2]); b(-14.6, 2.6, -13.2, 4, G + 4, ST[2]); b(-14.8, -3.8, -13, 4.2, G + 4.8, ST[0], G + 4);
  for (const [a, c, h] of [[12, -4, 3.4], [12, 0.5, 1.6], [12, 5, 4], [0.5, -11, 2.6], [-5, -11, 1.2], [6, -11, 3.8], [1, 0.5, 1.1]]) { k.prop('column', x + a, 0, z + c, 0, { h: h + G, r: 0.5 }); k.cylinder(x + a, z + c, 0, h + G, 0.5, 'stone'); }
  k.prop('idol', x + 11.8, G, z + 9, -0.8, { s: 1.2 }); k.cylinder(x + 11.8, z + 9, G, G + 1.8, 0.65, 'stone');
  for (const [a, c, ry, h] of [[-5, -7.17, PI, 3.4], [-2, -3.43, 0, 2.6], [3.37, 8, PI / 2, 3], [-6, 9.17, 0, 2], [0, -8.03, 0, 3]]) k.prop('vine', x + a, G + h + 1, z + c, ry, { w: 2, h });
}

function treehouses(k) {
  const W = 0xa9794a, y = 4.8, spots = [[-68, 26], [-68, 42]];
  for (const [x, z] of spots) {
    k.tree('kapok', x, z, 1.45);
    k.slab(x - 3, z - 3, x + 3, z + 3, y - 0.25, y, [x - 0.85, z - 0.85, x + 0.85, z + 0.85], 'wood', W);
    for (const [a, b] of [[-2.8, -2.8], [2.8, -2.8], [-2.8, 2.8], [2.8, 2.8]]) { k.prop('pole', x + a, 0, z + b, 0, { h: y - 0.25, r: 0.1, c: W }); k.cylinder(x + a, z + b, 0, y - 0.25, 0.1, 'wood'); }
    k.box(x - 3, y, z - 3, x - 2.85, y + 0.9, z + 3, 'wood', W);
  }
  k.box(-68.8, y - 0.2, 29, -67.2, y, 39, 'wood', W); k.garland([-68.8, y + 0.9, 29], [-68.8, y + 0.9, 39], 0.4); k.garland([-67.2, y + 0.9, 29], [-67.2, y + 0.9, 39], 0.4);
  k.ramp(-65, 0.3, 40.8, -58.5, y, 42.3, 'x-', 'wood', W, { steps: true });
  k.ramp(-70.5, 0.3, 16.5, -69, y, 23, 'z+', 'wood', W, { steps: true });
  // Crow's nest over the road and a plank to it
  k.box(-65, y - 0.2, 25.2, -53, y, 26.4, 'wood', W);
  k.tree('kapok', -51, 25.8, 1.2); k.slab(-53, 23.6, -49, 28, y - 0.25, y, [-51.75, 25.05, -50.25, 26.55], 'wood', W);
}

function extras(k) {
  // Fallen logs
  for (const [x, z, len, axis, r] of [[-36, 38, 9, 'x', 0.6], [6, 38, 8, 'z', 0.55], [38, -22, 9, 'x', 0.6], [-68, -22, 9, 'z', 0.65], [-18, -62, 11, 'x', 0.65], [40, 70, 8, 'x', 0.55], [74, 24, 9, 'z', 0.6], [-46, 60, 9, 'x', 0.6]]) {
    const e = len / 2, hs = axis === 'x' ? [k.h(x - e, z), k.h(x, z), k.h(x + e, z)] : [k.h(x, z - e), k.h(x, z), k.h(x, z + e)];
    const y = Math.min(Math.max(...hs), Math.min(...hs) + r) + r * 0.7;
    k.prop('log', x, y, z, 0, { len, r, axis });
    const b = r * 0.84;
    if (axis === 'x') k.solid(x - e, y - r, z - b, x + e, y + r * 0.92, z + b, 'wood'); else k.solid(x - b, y - r, z - e, x + b, y + r * 0.92, z + e, 'wood');
  }
  // Terraced outcrop in the north-west: jumpable rock steps
  for (const [x, z, r, h] of [[-66, -48, 3.4, 1.2], [-70, -52, 3, 2.6], [-66, -56, 2.8, 4], [-60, -54, 2.6, 2.8], [-73, -44, 2.4, 1.8], [-26, -40, 2.2, 1.3], [-34, -42, 1.8, 2.2], [36, 40, 2, 1.8], [-8, 46, 2.2, 1.6], [-2, 34, 1.6, 1.2], [40, -8, 2.4, 1.7], [44, -4, 1.8, 2.8], [72, -8, 2.6, 2]]) k.rock(x, z, r, h);
}

function boundary(k) {
  // Cliff around the whole map; the river leaves through a cave in the south
  const H = HALF;
  k.prop('cave', RIVER.at(-1)[0] + 1.4, WATER - 0.9, H - 0.3, 0, { w: 10, h: 3.8 });
  k.prop('cliff', 0, 0, 0, 0, { half: H });
  for (const [a, b, c, d] of [[-H - 2, -H - 2, H + 2, -H], [-H - 2, H, H + 2, H + 2], [-H - 2, -H, -H, H], [H, -H, H + 2, H]]) k.solid(a, -6, b, c, 60, d, 'stone');
}

function plants(k) {
  const road = (x, z) => Math.min(distToPath(LOOP, x, z), distToPath(INNER, x, z), distToPath(NORTH, x, z));
  const flat = (x, z) => FLAT.some(([fx, fz, r], i) => i < 3 && Math.hypot(x - fx, z - fz) < r - (i === 1 ? 0 : 2));
  const inside = (x, z, r) => Math.abs(x) < C - r && Math.abs(z) < C - r;
  // Nothing on the ways that lead out of the core; the random numbers are taken all the same
  const put = (gap, n, fn) => (x, z) => { if (field.dist(x, z) < gap) for (let i = 0; i < n; i++) k.rand(); else fn(x, z); };
  const open = (gap, r) => (x, z) => inside(x, z, r) && !flat(x, z) && Math.abs(x - riverX(z)) > 9.5 && road(x, z) > gap && k.free(x, z, r);
  const all = [-C + 1.5, -C + 1.5, C - 1.5, C - 1.5];
  k.scatter(330, all, open(5.6, 2.3), put(6, 3, (x, z) => k.tree('kapok', x, z, k.range(0.75, 1.25))));
  k.scatter(300, all, open(5, 1.8), put(5.4, 3, (x, z) => k.tree('palm', x, z, k.range(0.8, 1.25))));
  k.scatter(120, all, open(5.4, 1.6), put(5.8, 4, (x, z) => { const r = k.range(0.5, 1.4); k.rock(x, z, r, r * k.range(0.6, 1.2)); }));
  // River stones
  k.scatter(60, [12, -80, 34, 80], (x, z) => { const d = Math.abs(x - riverX(z)); return d > 3 && d < 8 && road(x, z) > 6 && k.free(x, z, 1); }, (x, z) => k.rock(x, z, k.range(0.4, 0.9), k.range(0.5, 0.9)));
  const kinds = ['fern', 'fern', 'bigleaf', 'jungleBush', 'jungleBush'];
  k.scatter(1500, all, open(4.3, 0.5), put(4.6, 3, (x, z) => k.bush(x, z, k.range(0.75, 1.4), k.pick(kinds))));
  // Growth on the edges of the temple yard and the ruins
  k.scatter(260, [T.x - 25, T.z - 25, T.x + 25, T.z + 25], (x, z) => Math.max(Math.abs(x - T.x), Math.abs(z - T.z)) > 20.8 && road(x, z) > 4 && k.free(x, z, 0.4), (x, z) => k.bush(x, z, k.range(0.6, 1.1), k.pick(['fern', 'jungleBush', 'bigleaf'])));
  k.scatter(60, [38, 20, 66, 48], (x, z) => road(x, z) > 4.5 && k.free(x, z, 0.4), (x, z) => k.bush(x, z, k.range(0.6, 1), k.pick(['fern', 'jungleBush'])));
  k.scatter(160, [10, -80, 36, 80], (x, z) => { const d = Math.abs(x - riverX(z)); return d > 6 && d < 8.6 && road(x, z) > 5; }, (x, z) => k.bush(x, z, k.range(0.9, 1.4), 'reed'));
}
