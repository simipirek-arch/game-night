// Hory: a snowy alpine valley. x grows to the east, z to the south; the land climbs some 40 m from the lakes in the south to the plateau in the north.
// The core (+-90 m) is the whole map of v2: base camp (shop) in the south-east by the gondola, ski slope above it, serpentine road in the middle, cave and
// village in the west. Around it a ring road through eight districts (see DISTRICTS); its spokes leave the core where the roads of the core ended or bent.

import { gadgetsOf } from './gadgets.js';
import { clamp, createKit, heightGrid, smooth, lerp } from './kit.js';
import { curve3 } from './parts.js';
import { createTown } from './town.js';
import { LANDMARKS } from './lots.js';
import { createWild, levels, nearestY, pad, routes, wayField } from './wild.js';

const HALF = 256, CORE = 90, PI = Math.PI, V = 2, TOP = 30; // height of the valley floor and of the upper plateau
const SHOP = { x: 69, z: 52 };
const LAKE = { x: 0, z: 52, rx: 27, rz: 15, y: 1.1 };
const LOOP = curve3([[44, 28, V], [52, 42, V], [50, 60, V], [36, 74, V], [8, 79, V], [-22, 78, V], [-44, 68, V], [-52, 50, V], [-44, 34, V], [-24, 28, V], [4, 26, V], [26, 27, V]], true);
const PASS = curve3([[26, 27, 2], [8, 14, 4.2], [-18, 9, 6.4], [-48, 8, 9], [-66, 3, 10.8], [-74, -5, 12], [-66, -14, 13.2], [-44, -17, 15], [-16, -17.5, 17], [8, -19, 18.8], [24, -24, 20.4], [31, -33, 21.8], [24, -42, 23.2], [4, -45, 24.6], [-20, -46, 26], [-44, -50, 27.4], [-58, -59, 28.8], [-52, -69, 29.6], [-30, -71, TOP], [0, -70, TOP], [26, -69, TOP], [46, -66, TOP], [56, -57, 28.8]], false);
const ROADS = [LOOP, PASS];
const LIFT = 77; // x of the cableway
const pisteX = (z) => 56 + 4 * Math.sin(z * 0.07);
const COTTAGES = [ // x, z, width, depth, ridge, eaves, colour, roof
  [-68, 50, 9, 8, 'z', 3.1, 0xa87747, 0xeef3fb], [-72, 66, 8, 9, 'x', 3.4, 0x8a5a38, 0xb0583c], [-60, 80, 10, 8, 'x', 3, 0xb98a55, 0xeef3fb], [-38, 50, 8, 8, 'x', 3.3, 0x96683e, 0xeef3fb],
  [38, 52, 8, 9, 'z', 3.1, 0xa87747, 0xeef3fb], [30, 12, 9, 7, 'x', 3.2, 0x8a5a38, 0xb0583c], [-26, 40, 7, 6, 'x', 2.6, 0xb98a55, 0xeef3fb],
];
const FLAT = [
  [SHOP.x, SHOP.z, 17, 6, V], [LIFT, 24, 7, 6, V], [-73, 26, 15, 6, 3], [-3, -78, 14, 7, TOP], [LIFT - 1, -66, 9, 7, TOP], [-59, -5.5, 4.4, 3, 11.8],
  ...COTTAGES.map(([x, z]) => [x, z, 6.4, 4, x === 30 ? 4 : V]),
];
const JUMPS = [[-38, 1.5], [-14, 1.7], [8, 1.3]]; // z of the lip and height of the jumps on the ski slope

// --- the land around the core ---

export const DISTRICTS = [ // id, name, x, z, r, shop x, z, quarter turns
  ['plan', 'Vysoká pláň', 5, -174, 98, 76, -172, 0], ['hreben', 'Hřeben U Zmrzlé kachny', 168, -170, 98, 196, -96, 1], ['svah', 'Kachní sjezdovka', 158, -22, 98, 160, 62, 0],
  ['dul', 'Starý důl Kvakoň', 160, 164, 98, 90, 180, 1], ['jezero', 'Zamrzlé jezero', 0, 156, 96, 0, 228, 2], ['strz', 'Vlčí strž', -160, 158, 98, -150, 226, 2],
  ['pila', 'Hluboký les', -174, -16, 98, -132, 46, 3], ['led', 'Ledové jeskyně', -166, -170, 98, -88, -158, 2],
];
const LAKE2 = { x: 0, z: 157, rx: 48, rz: 33, y: 1.1 };
const slalomX = (z) => 158 + 6 * Math.sin(z * 0.045);
const slalomY = (z) => { const t = clamp((66 - z) / 170, 0, 1); return 2.5 + 33.5 * (0.5 * t + 0.5 * smooth(0, 1, t)); };
const SLALOM_JUMPS = [[-72, 1.6], [-38, 1.4], [-6, 1.7], [22, 1.2]];
const RING = [
  [-30, -156], [2, -152], [40, -152], [76, -152], [104, -154], [134, -162], [172, -170], [204, -166], [216, -144], [215, -112], [214, -84], [196, -62], [214, -40], [226, -22], [206, -2], [198, 18], [218, 36], [214, 62], [204, 90],
  [206, 124], [212, 160], [206, 192], [180, 208], [140, 210], [104, 209], [60, 209], [24, 208], [0, 208], [-26, 208], [-58, 208], [-94, 206], [-126, 206], [-152, 206], [-174, 202], [-184, 184], [-184, 150], [-184, 124, 13.4], [-184, 84, 13.4], [-172, 66], [-151, 60],
  [-150, 46], [-150, 22], [-150, 0], [-150, -26], [-154, -46], [-124, -58], [-126, -74], [-158, -84], [-160, -104], [-142, -124], [-132, -146], [-134, -168], [-114, -176], [-88, -176], [-62, -174],
];
const WAYS = [
  [[-34, -71, 30], [-38, -92], [-34, -116], [-30, -138], [-30, -156]],                                      // the hut in the core - plateau
  [[26, -69, 30], [31, -82], [50, -101], [84, -126], [104, -154]],                                        // gondola - ridge
  [[36, 74, V], [48, 82], [70, 85], [94, 81], [130, 80], [160, 80], [186, 80], [204, 90]],                            // camp - ski slope
  [[8, 79, V], [10, 96], [30, 112], [54, 126], [64, 152], [60, 182], [60, 209]],                            // village - east bank of the lake
  [[-22, 78, V], [-30, 96], [-50, 116], [-62, 142], [-64, 172, 1.4], [-62, 192], [-58, 208]],               // west bank
  [[-50, 116], [-80, 108], [-116, 84], [-150, 78], [-184, 84, 13.4]],                                       // village - gorge
  [[-74, -5, 12], [-96, 2], [-124, 4], [-150, 0]],                                                          // chapel - sawmill
  [[-58, -59, 28.8], [-70, -51], [-83, -47], [-93, -57], [-94, -74], [-103, -94], [-122, -112], [-142, -124]],                                  // upper traverse - glacier
  [[-62, -174], [-66, -196], [-52, -218], [-20, -228], [20, -228], [56, -218], [92, -208], [120, -190], [134, -162]], // over the plateau
  [[104, 80], [106, 104], [108, 136], [108, 180], [104, 209]],                                              // mine, west side
  [[108, 164], [123, 164, 4], [194, 164, 4], [212, 160]],                                                // through the mine
];
const RIVER = curve3([[-214, -204, 33], [-220, -172, 32], [-218, -112, 28], [-214, -62, 18.5], [-219, -20, 13.6], [-214, 34, 11.4], [-219, 70, 9.6], [-206, 98, 8], [-184, 104, 6.2], [-150, 104, 4.8], [-132, 114, 3.4], [-128, 132, 2.5], [-128, 160, 2.2], [-127, 180, 2.1], [-112, 188, 1.9], [-84, 180, 1.6], [-62, 170, 1.4], [-44, 162, 1.1]], false, 4);

const MINE = { x: 130, z: 132, y: 4, rows: [
  '######.#########',
  '#....l.#####...#',
  '#.##.#.##..l.#.#',
  '#.##.#.##.##.#.#',
  '..l..#....##.c.#',
  '#.####.##.######',
  '#.#ooo.l#...b###',
  '......l.........',
  '..l......l...l..',
  '###.###.####.###',
  '#c..l##.#..l.#.#',
  '#.##.##.#.##.#..',
  '#....b..l.##...#',
  '####.###.#######'] };
const ICE = { x: -206, z: -226, y: 33.4, rows: [
  '##############',
  '#..l.###..i..#',
  '#.##.#...##c.#',
  '#.#c.l.#.###.#',
  '..##.###.l...#',
  '#.##.#ooo###.#',
  '#.i..looo.l...',
  '###.##ooo##.##',
  '#c..#.###.#.l#',
  '#.##..l.#...##',
  '#..i.##.c.##.#',
  '####.###.##..#'] };
const LOTS = [ // landmark, x, z, quarter turns, w, d, height
  ['ski_lift', 116, 40, 0, 24, 36], ['hut', 168, -196, 0, 24, 22], ['observatory', 0, -188, 0, 24, 24], ['sawmill', -178, 0, 1, 32, 24], ['bridge', -128, 158, 0, 36, 20, 2.2],
];
const CABINS = [ // x0, z0, x1, z1, options of t.shell
  [-28, -214, -18, -206, { doors: [['s', -23], ['e', -210]], inside: 'flat', sign: ['s', 'METEOSTANICE', '#23456b'] }],
  [26, -140, 38, -130, { doors: [['n', 31], ['s', 33]], inside: 'pub', sign: ['n', 'U PROMRZLÉHO PRSTU', '#5b3a1c', '#ffe7a8'] }],
  [-56, -136, -46, -128, { doors: [['e', -131], ['w', -133]], inside: 'store' }],
  [226, -196, 236, -186, { doors: [['w', -191], ['s', 231]], inside: 'flat', sign: ['w', 'BIVAK', '#c8372d', '#ffffff'] }],
  [128, -214, 138, -204, { doors: [['s', 133], ['n', 131]], inside: 'store' }],
  [178, -140, 190, -130, { doors: [['e', -135], ['w', -137]], inside: 'pub', sign: ['e', 'HORSKÁ SLUŽBA', '#c8372d', '#ffffff'] }],
  [111, -112, 125, -102, { doors: [['s', 113], ['n', 119], ['e', -107]], inside: 'hall', h: 3.6, sign: ['n', 'HORNÍ STANICE', '#c8372d', '#ffffff'] }],
  [180, -14, 190, -4, { doors: [['e', -9], ['w', -7]], inside: 'pub', sign: ['w', 'BUFET NA PŮLI CESTY', '#2f62a3', '#ffffff'] }],
  [228, 4, 238, 14, { doors: [['w', 9], ['s', 233]], inside: 'flat' }],
  [84, 100, 96, 110, { doors: [['e', 105], ['w', 107]], inside: 'hall', sign: ['e', 'CÁCHOVNA', '#3b3f46', '#ffd86b'] }],
  [114, 110, 124, 120, { doors: [['w', 115], ['s', 119]], inside: 'store', sign: ['w', 'SKLAD DYNAMITU', '#c8372d', '#ffffff'] }],
  [220, 122, 230, 132, { doors: [['w', 127], ['n', 225]], inside: 'flat' }],
  [142, 218, 154, 228, { doors: [['n', 147], ['s', 149]], inside: 'hall', sign: ['n', 'MUZEUM HORNÍKŮ', '#3b3f46', '#ffd86b'] }],
  [70, 134, 80, 142, { doors: [['w', 137], ['e', 139]], inside: 'pub', sign: ['w', 'SAUNA U LEDU', '#8a3a1c', '#ffe7a8'] }],
  [-88, 146, -78, 154, { doors: [['e', 149], ['n', -83]], inside: 'store', sign: ['e', 'RYBÁŘSKÉ POTŘEBY', '#24465c', '#fff4d8'] }],
  [34, 218, 46, 228, { doors: [['n', 39], ['s', 41]], inside: 'flat', sign: ['n', 'PENZION KAPR', '#24465c', '#fff4d8'] }],
  [-212, 132, -202, 142, { doors: [['e', 137], ['s', -207]], inside: 'flat', sign: ['e', 'HÁJOVNA NAD STRŽÍ', '#25522f'] }],
  [-216, 214, -206, 224, { doors: [['e', 219], ['n', -211]], inside: 'store' }],
  [-168, 84, -156, 92, { doors: [['n', -161], ['w', 87]], inside: 'pub', sign: ['n', 'MÝTNICE', '#5b3a1c', '#ffe7a8'] }],
  [-132, -24, -122, -14, { doors: [['w', -19], ['s', -127]], inside: 'flat', sign: ['w', 'U UHLÍŘE', '#3a2a1c', '#ffe7a8'] }],
  [-196, 36, -184, 46, { doors: [['e', 41], ['s', -189]], inside: 'store', sign: ['e', 'KLÁDOVÝ SKLAD', '#5b3a1c', '#ffe7a8'] }],
  [-186, -52, -176, -42, { doors: [['e', -47], ['w', -45]], inside: 'flat' }],
  [-106, -210, -94, -200, { doors: [['s', -101], ['n', -99]], inside: 'hall', sign: ['s', 'POLÁRNÍ STANICE KVAK', '#2f62a3', '#ffffff'] }],
];
const CAMP = [-228, -146, -196, -118]; // yard of the mammoth hunters
const FORT = [18, -210, 50, -184];     // snow fortress on the plateau

const main = (z) => V + 28 * smooth(1, 0, (z + 72) / 100);
/** The big shapes without roads and details. */
function base(x, z) {
  let h = main(z);
  h = lerp(h, V + (28 - z) * 0.285, 0.55 * smooth(30, 20, z) * smooth(-74, -60, z)) + 7 * smooth(-95, -190, z);
  const w = smooth(-92, -142, x), e = smooth(88, 136, x);
  if (w) h = lerp(h, z < -48 ? lerp(15, 32, smooth(-48, -124, z)) + 3 * smooth(-130, -220, z) : 15 - 1.8 * smooth(-30, 70, z), w);
  if (e) h = lerp(h, slalomY(z) + 7 * smooth(-112, -185, z) + 11 * smooth(395, 470, x + z), e);
  return h;
}

let field, roads, river, level, flat;
function terrain() {
  flat = levels(CORE + 6, FLAT.map(([x, z, r, b, y]) => [x, z, r, 0, b, y]));
  roads = [...ROADS, ...routes(base, [{ pts: RING, closed: true, seg: 4 }, ...WAYS.map((pts) => ({ pts, seg: 4, straight: pts.length < 5 && pts[1][2] === MINE.y }))])];
  field = wayField(HALF, CORE, roads);
  river = wayField(HALF, CORE, [RIVER], 4.6, 8.6, 1);
  const near = (x, z) => nearestY(roads, x, z, 9);
  level = levels(HALF, [
    [MINE.x + 32, MINE.z + 28, 34, 30, 8, MINE.y], [ICE.x + 28, ICE.z + 24, 30, 26, 8, ICE.y], pad(CAMP, 1, 7), pad(FORT, 2, 7),
    ...DISTRICTS.map(([, , , , , x, z, q]) => { const [dx, dz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][q]; return [x, z, q & 1 ? 15.5 : 13.5, q & 1 ? 13.5 : 15.5, 6, near(x + dx * 20, z + dz * 20)]; }),
    ...LOTS.map(([, x, z, q, w, d, y]) => [x, z, (q & 1 ? d : w) / 2 + 1.6, (q & 1 ? w : d) / 2 + 1.6, 6, y]),
    ...CABINS.map((c) => pad(c)),
  ], (x, z) => field.blend(x, z, base(x, z)));
}

function height(x, z) {
  const e = Math.max(Math.abs(x), Math.abs(z)), out = smooth(80, 125, e);
  // The big slope with some life on it, bulging in the middle and hollow at the lake
  let h = base(x, z);
  const rough = Math.max(smooth(30, 8, z), 0.75 * out);
  h += rough * (1.5 * Math.sin(x * 0.085 + 0.6) * Math.cos(z * 0.07) + 0.8 * Math.sin(x * 0.17 - z * 0.13));
  h += (1 - rough) * 0.5 * (1 + Math.sin(x * 0.11 + 2) * Math.cos(z * 0.13));
  if (out) h += out * 1.9 * Math.sin(x * 0.033 + 1) * Math.cos(z * 0.029 + 2);
  if (e > 236) h += 10 * smooth(236, 256, e);
  h = field.blend(x, z, h);
  if (e < CORE + 6) h = flat(x, z, h);
  // Ski slope: an even strip from the upper plateau to the valley
  const px = pisteX(z), pd = Math.abs(x - px);
  if (z > -60 && z < 30 && pd < 17) {
    let y = V + (TOP - 1 - V) * smooth(0, 1, (24 - z) / 82) * 0.5 + (TOP - 1 - V) * 0.5 * Math.min(1, Math.max(0, (24 - z) / 82));
    for (const [jz, a] of JUMPS) y += a * smooth(jz - 9, jz, z) * smooth(jz + 3, jz, z);
    h = lerp(h, y, smooth(17, 9.5, pd) * smooth(-60, -53, z) * smooth(30, 24, z));
  }
  const sd = Math.abs(x - slalomX(z));
  if (z > -112 && z < 54 && sd < 19) {
    let y = slalomY(z);
    for (const [jz, a] of SLALOM_JUMPS) y += a * smooth(jz - 9, jz, z) * smooth(jz + 3, jz, z);
    h = lerp(h, y, smooth(19, 10.5, sd) * smooth(-112, -104, z) * smooth(54, 46, z));
  }
  // The lakes lie in bowls, the frozen river in its bed
  h = river.blend(x, z, h);
  for (const l of [LAKE, LAKE2]) {
    const lx = (x - l.x) / l.rx, lz = (z - l.z) / l.rz, d = Math.sqrt(lx * lx + lz * lz);
    if (d < 1.3) h = lerp(l.y, h, smooth(1, l === LAKE ? 1.28 : 1.2, d));
  }
  return e > CORE - 10 ? level(x, z, h) : h;
}

export function build() {
  const k = createKit({ half: HALF, core: CORE, seed: 2407, baseType: 'snow' }), t = createTown(k), p = t;
  terrain();
  const heightAt = heightGrid(HALF, height, { core: CORE, step: 2 });
  k.setHeight(heightAt);

  const steep = (x, z) => {
    const a = heightAt(x + 0.7, z) - heightAt(x - 0.7, z), b = heightAt(x, z + 0.7) - heightAt(x, z - 0.7), g = a * a + b * b;
    return g > 1.21 && Math.sqrt(g) > 1.35 + 0.25 * Math.sin(x * 1.3) * Math.sin(z * 1.1);
  };
  k.fill(-CORE, -CORE, CORE, CORE, 'stone', steep);
  for (let x = -HALF; x < HALF; x += 2) for (let z = -HALF; z < HALF; z += 2) if ((x < -CORE || x >= CORE || z < -CORE || z >= CORE) && steep(x + 1, z + 1)) k.fill(x, z, x + 2, z + 2, 'stone');
  k.paint.push({ k: 'raster', types: ['stone'] });
  k.path(Array.from({ length: 21 }, (_, i) => { const z = -56 + i * 4; return [pisteX(z), z]; }), 18, 'snow', { soft: 2, c: 0xf8fbff });
  for (const [dx, w] of [[0, 26], [-13, 24], [13, 24]]) k.path([[LAKE.x + dx - 1, LAKE.z], [LAKE.x + dx + 1, LAKE.z]], w, 'stone', { soft: 1.4, c: 0xa9cfe4 });
  k.path([[-8, 47], [6, 55], [16, 50]], 0.5, 'stone', { soft: 0.4, c: 0xd9ecf6 }); k.path([[-20, 56], [-6, 58], [4, 62]], 0.4, 'stone', { soft: 0.4, c: 0xd9ecf6 });
  k.path(RIVER.map(([x, z]) => [x, z]), 9, 'stone', { soft: 1.4, c: 0xa9cfe4 });
  for (const dx of [-26, -9, 9, 26]) k.path([[LAKE2.x + dx - 1, LAKE2.z], [LAKE2.x + dx + 1, LAKE2.z]], Math.abs(dx) > 10 ? 42 : 60, 'stone', { soft: 1.4, c: 0xa9cfe4 });
  for (const [a, b] of [[[-30, 150], [22, 168]], [[-8, 176], [36, 158]], [[-14, 136], [6, 160]]]) k.path([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 5], b], 0.5, 'stone', { soft: 0.4, c: 0xd9ecf6 });
  k.path(Array.from({ length: 27 }, (_, i) => { const z = -104 + i * 6; return [slalomX(z), z]; }), 20, 'snow', { soft: 2, c: 0xf8fbff });
  for (const r of roads) k.path(r.map(([x, z]) => [x, z]), 7.6, 'dirt', { soft: 1, tracks: true });
  k.circle(SHOP.x, SHOP.z, 15, 'dirt', { soft: 1 }); k.circle(-3, -76, 9, 'stone', { soft: 1, tex: 'cobble' });

  const hunters = [[-9.6, 6], [-9.8, 2], [-9.8, -2], [-9.6, -6], [-11.3, 4], [-11.5, 0], [-11.3, -4], [-6, 9.6]].map(([x, z]) => ({ x: SHOP.x + x, z: SHOP.z + z, yaw: Math.atan2(x, z) }));
  const animals = [
    [-73, 26], [-58, 62], [-34, 60], [-52, 20], [-34, 18], [-12, 0], [-56, -28], [-82, -20], [-30, -28], [14, -32], [-30, -58], [4, -57], [-72, -66], [-70, -46],
    [16, -82], [36, -80], [40, -52], [-24, -83], [-48, -82], [68, -48], [44, -12], [-40, -4],
  ].map(([x, z], i) => ({ x, z, yaw: Math.atan2(x, z) + (i % 3 - 1) * 0.4 }));
  const wildlife = [
    [-4, 48], [12, 56], [-84, 50], [-84, 74], [-46, 84], [0, 86], [24, 84], [12, 36], [-6, 18], [14, 2], [-24, -4], [-40, 22], [-82, 4], [-84, -40], [-60, -40],
    [-26, -32], [6, -54], [-12, -60], [-80, -80], [-60, -76], [34, -56], [56, -76], [84, -30], [84, 4], [38, -30], [44, 4], [66, -10], [66, -76],
  ].map(([x, z]) => ({ x, z }));
  const truck = { x: SHOP.x - 2, z: SHOP.z + 3, yaw: 2.4 };
  k.keep.push(...hunters, ...animals, ...wildlife);
  for (const { p: a, to } of gadgetsOf('mountains', heightAt)) for (const q of [a, to ?? a]) k.keep.push({ x: q[0], z: q[2] });
  t.district('core', 'Vesnice pod Kvakem', 0, 0, 100);
  t.ownShop({ ...SHOP, r: 9, yaw: PI / 2, truck, hunters });

  camp(k, p); lift(k, p); village(k, p); cave(k, p); gallery(k, p); cliffs(k, p); summit(k, p); slope(k, p); lake(k, p);
  forest(k, p);
  const w = createWild(k, t, { snow: true, rock: ROCK, wood: W, dark: DARK, roofs: [0xeef3fb, 0xb0583c, 0xeef3fb, 0x6d7480], walls: [0xa87747, 0x8a5a38, 0xb98a55, 0x96683e], top: ['plain', 0xf4f8ff], dist: field.dist });
  districts(k, t, w);
  t.rim({ kind: 'alps', h: 9, y1: 90 });
  k.prop('backdrop', 0, 0, 0, 0, { kind: 'alps', half: HALF });
  wilderness(k, t, w);

  return {
    id: 'mountains', half: HALF, heightAt, groundType: k.groundType, waterLevel: null, ...t.finish('mountains', { hunters, animals, wildlife }),
    colliders: k.colliders, props: k.props, paint: k.paint, baseType: 'snow',
    truck, shop: { ...SHOP, r: 9, yaw: PI / 2 },
    env: {
      snow: true, air: 'city',
      sky: [0x2f77c4, 0xcfe4f6], fog: [0xcfdeee, 90, 460], sun: [0.55, 0.62, 0.5], sunColor: 0xfff3dc, sunI: 2.45,
      hemi: [0xd4e6ff, 0x9aa6bb, 1.5], ambientSound: 'mountains',
    },
  };
}

const ROCK = 0x858993, W = 0x9c6b3f, DARK = 0x6e4a2b;

function camp(k, p) {
  const { x, z } = SHOP;
  // Log lodge north of the sell zone; its roof is reached over the wood pile
  p.house(x - 8, z - 18, x + 4, z - 11.6, 3.2, 2.6, 'x', 0xa87747, { mat: 'logs', roofC: 0xeef3fb, y: V, snow: true });
  k.sign(x - 2, V + 3.15, z - 11.12, 2, 8, 0.95, 'VÝKUP ZVĚŘINY', '#24465c', '#fff4d8', { border: true });
  k.prop('door', x - 2, V, z - 11.56, PI, { c: 0x5b3a1c });
  k.box(x + 4.1, V, z - 17.4, x + 6.2, V + 1.5, z - 12.4, 'logs', 0xa87747, { top: ['plain', 0xf4f8ff] }); k.crate(x + 5.2, z - 14, 1.5, V + 1.5);
  k.prop('shredder', x + 12.2, V, z - 2, PI / 2); k.local(x + 12.2, z - 2, 1, -1.8, V, -1.4, 1.8, V + 2.3, 1.4, 'metal');
  k.prop('grill', x + 11.6, V, z + 4.5, PI / 2); k.local(x + 11.6, z + 4.5, 1, -1.1, V, -0.45, 1.1, V + 1, 0.45, 'metal');
  k.prop('campfire', x + 3, V, z + 12.4, 0);
  for (const [a, b, q] of [[3, 14.6, 0], [5.4, 12.4, 1], [0.6, 12.4, 1]]) { k.prop('log', x + a, V + 0.25, z + b, 0, { len: 1.8, r: 0.28, axis: q ? 'z' : 'x' }); k.local(x + a, z + b, q, -0.9, V, -0.25, 0.9, V + 0.5, 0.25, 'wood'); }
  p.thing('ratrak', x + 13.5, z + 11, 2, [2.9, 2.5, 4.6], 'metal', { c: 0xc8372d }, V);
  k.barrel(x + 11, z - 7.4, 0x3b6ea8); k.barrel(x + 11.8, z - 7, 0xb03a2e); k.crate(x + 9.4, z - 9.6, 1.3); k.crate(x - 10.6, z - 12.4, 1.2);
  k.lamp(x - 12.6, z - 8.8, 1); k.lamp(x + 8.4, z + 11.6, 0);
  k.garland([x - 12.6, V + 4.7, z - 8.8], [x - 7.9, V + 3.3, z - 11.6], 0.3); k.garland([x + 3.9, V + 3.3, z - 11.6], [x + 8.4, V + 4.7, z + 11.6], 1.6);
}

function lift(k, p) {
  // Two stations, pylons and hanging cabins
  const x = LIFT, z0 = 24, z1 = -66, ya = V + 6.6, yb = TOP + 6.6;
  for (const [z, y, s, name, top] of [[z0, V, 1, 'LANOVKA', 5.4], [z1, TOP, -1, 'HORNÍ STANICE', 5.4]]) {
    k.box(x - 6, y - 0.6, z - 5, x + 6, y + 0.25, z + 5, 'concrete', 0xa9adb4, { top: ['wood', 0xb58a58] });
    const b0 = z + s * 3.4, b1 = z + s * 5;
    k.box(x - 6, y + 0.25, Math.min(b0, b1), x + 6, y + top, Math.max(b0, b1), 'panel', 0xd8dfe6, { top: ['plain', 0xf4f8ff], seed: 1 });
    for (const px of [-5.6, 5.6]) k.box(x + px - 0.3, y + 0.25, z - s * 4.4 - 0.3, x + px + 0.3, y + top, z - s * 4.4 + 0.3, 'metal', 0xc8372d);
    k.box(x - 6.5, y + top, z - 5.5, x + 6.5, y + top + 0.4, z + 5.5, 'metal', 0xc8372d, { top: ['plain', 0xf4f8ff], tag: 'metal' });
    k.sign(x - 6.62, y + top - 0.75, z, 1, 7.5, 1, name, '#c8372d', '#ffffff', { border: true });
    p.thing('cabin', x + 2.6, z + s * 0.4, 0, [2, 2.5, 2.2], 'metal', { c: 0xe0a526, arm: 1.9 }, y + 0.75);
    k.prop('wheel2', x, y + top - 0.55, z + s * 2.2, 0, { r: 2.4 });
    k.ramp(x - 8.4, y, z - 2, x - 6, y + 0.25, z + 2, 'x+', 'wood', W);
  }
  const line = (z) => ya + (yb - ya) * (z0 - z) / (z0 - z1), tops = [[z0 - 5, V + 5]];
  for (const z of [4, -18, -42]) {
    const h = k.h(x, z), y = Math.max(line(z) + 3.4, h + 11);
    k.prop('pylon', x, h - 0.4, z, 0, { h: y - h + 0.4 }); k.cylinder(x, z, h - 0.4, y, 0.42, 'metal'); k.solid(x - 2.9, y - 0.35, z - 0.25, x + 2.9, y, z + 0.25, 'metal');
    tops.push([z, y + 0.1]);
  }
  tops.push([z1 + 5, TOP + 5]);
  for (const s of [-1, 1]) for (let i = 1; i < tops.length; i++) {
    const [a, ay] = tops[i - 1], [b, by] = tops[i];
    k.prop('cable', x + s * 2.4, ay, a, 0, { b: [x + s * 2.4, by, b], sag: 0.6 });
    for (const t of i % 2 ? [0.5] : [0.3, 0.72]) {
      const cy = ay + (by - ay) * t - 2.4 * t * (1 - t) - 4.4, cz = a + (b - a) * t;
      if (cy - k.h(x + s * 2.4, cz) < 3.2) continue; // nobody bumps into a cabin from the ground
      k.prop('cabin', x + s * 2.4, cy, cz, 0, { c: [0xc8372d, 0x2f62a3, 0xe0a526][(i + s + 3) % 3], arm: 1.9 }); k.solid(x + s * 2.4 - 0.95, cy, cz - 1.05, x + s * 2.4 + 0.95, cy + 2.15, cz + 1.05, 'metal');
    }
  }
}

function village(k, p) {
  COTTAGES.forEach(([x, z, w, d, ridge, eaves, c, rc], i) => {
    const y = i === 5 ? 4 : V;
    p.house(x - w / 2, z - d / 2, x + w / 2, z + d / 2, eaves, 2.5, ridge, c, { mat: 'logs', roofC: rc, y, over: 0.001, snow: true });
    const m = [ridge === 'x' ? x - w / 4 : x, ridge === 'x' ? z + (z > 70 ? -1 : 1) * d / 2 : z + (z > 70 ? -1 : 1) * d / 2];
    k.prop('door', m[0], y, m[1] + (z > 70 ? -0.02 : 0.02), z > 70 ? 0 : PI, { c: [0x2f5a7a, 0x7a2f2a, 0x2f6b46][i % 3] });
    k.prop('window2', m[0] + (ridge === 'x' ? w / 2 : 2.4), y + 1, m[1] + (z > 70 ? -0.02 : 0.02), z > 70 ? 0 : PI);
    // Wood pile as a step to the roof
    const s = x < 0 ? 1 : -1, wx = x + s * (w / 2 + 0.75);
    k.box(wx - 0.7, y - 0.2, z - 1.8, wx + 0.7, y + 1.35, z + 1.6, 'logs', 0xb98a55, { top: ['plain', 0xf4f8ff] });
  });
  k.sign(30, 7.3, 15.98, 2, 5, 0.8, 'LYŽAŘSKÁ ŠKOLA', '#2f62a3', '#ffffff', { border: true });
  k.sign(38, V + 2.75, 56.98, 2, 4.4, 0.75, 'U ZMRZLÉHO JEZERA', '#5b3a1c', '#ffe7a8', { border: true });
  // Chapel in the bend of the road
  const y = 11.8;
  p.house(-61.5, -8.5, -56.5, -3, 3.4, 2.4, 'z', 0xf0ece0, { mat: 'plaster', roofC: 0x6d7480, y, snow: true });
  k.box(-60, y, -10.3, -58, y + 7, -8.5, 'plaster', 0xf0ece0, { top: ['roof', 0x6d7480] }); k.prop('steeple', -59, y + 7, -9.4, 0); k.prop('cross', -59, y + 8.6, -9.4, 0, { s: 0.8 });
  k.prop('door', -59, y, -2.98, PI, { c: 0x5b3a1c });
  for (const [x, z, q] of [[-47, 28, 0], [-57, 57, 1], [-30, 73, 2], [16, 73, 2], [44, 66, 3], [20, 31, 0], [57, 33, 3]]) k.lamp(x, z, q);
  for (const [x, z, q] of [[-30, 33, 2], [-14, 73, 0], [22, 71.4, 0], [33, 45, 1]]) k.bench(x, z, q);
  for (const [x, z] of [[-34, 40], [32, 57], [-62, 60], [22, 34]]) { k.prop('snowman', x, k.h(x, z), z, k.range(0, 6)); k.cylinder(x, z, k.h(x, z), k.h(x, z) + 1.7, 0.5, 'snow'); }
  k.car(-60, 40, 0, 0x2f62a3); k.car(46.4, 47, 2, 0xb03a2e); k.car(24, 66.4, 1, 0xd8b04a); k.car(-37, 78.5, 3, 0x4d6b57, true);
  for (const [a, b, c, d] of [[-76, 58.4, -64, 58.4], [-76, 43, -62, 43], [-54, 74.5, -54, 84], [-46, 57, -34, 57], [33, 58, 43, 58]]) k.fence(a, b, c, d, 1, 0x8a6a48);
}

function cave(k, p) {
  // Massif over a flat floor: way in from the east, a chamber with crystals and a way out to the south; also wide enough for the truck
  const y = 3, roof = y + 4.4, o = { c: ROCK };
  p.crag(-87, 13, -60, 20, 10.5, o); p.crag(-87, 20, -80, 38.5, 11.6, o); p.crag(-68, 20, -60, 24, 9, o); p.crag(-68, 28.6, -60, 38.5, 9.2, o);
  p.crag(-80, 32, -76.4, 38.5, 9.2, o); p.crag(-71.8, 32, -68, 38.5, 8.6, o);
  p.crag(-80, 20, -68, 32, 9.6, { ...o, y0: roof, under: true }); p.crag(-68, 24, -60, 28.6, 9, { ...o, y0: roof, under: true }); p.crag(-76.4, 32, -71.8, 38.5, 8.6, { ...o, y0: roof, under: true });
  // Steps up to the roof and boulders at the mouth
  p.crag(-60, 13.5, -56.8, 17, 7.2, o); p.crag(-60, 31, -57.4, 36, 5.2, o); p.crag(-60, 28.6, -58.6, 31, 7.2, o); p.crag(-71.6, 38.5, -68.4, 41, 5, o);
  for (const [x, z, s, c] of [[-79, 21.4, 1.5, 0x6fd0ff], [-69.2, 31, 1.2, 0x8f8aff], [-79.2, 30.8, 1, 0x6fffd8], [-70, 21, 0.9, 0x6fd0ff], [-62, 24.6, 0.5, 0x8f8aff]]) { k.prop('crystal', x, y, z, x, { s, c }); k.cylinder(x, z, y, y + 1.5 * s, 0.5 * s, 'stone'); }
  k.prop('campfire', -73, y, 23.4, 0);
  for (let i = 0; i < 16; i++) k.prop('icicle', k.range(-79, -61), roof, k.range(24.4, 28.2), 0, { h: k.range(0.3, 1), r: k.range(0.06, 0.13) });
  k.sign(-59.9, 7.9, 26.3, 3, 4.4, 0.8, 'MEDVĚDÍ DÍRA', '#3a2a1c', '#ffe7a8', { border: true });
}

function gallery(k, p) {
  // Avalanche gallery over the middle traverse
  const x0 = -36, x1 = -12, n = -21.8, s = -12.8, roof = 21.4;
  p.crag(x0, n - 2.4, x1, n, roof, { c: ROCK });
  k.box(x0 - 0.6, roof, n - 2.6, x1 + 0.6, roof + 0.8, s + 0.9, 'concrete', 0xa2a7ae, { top: ['plain', 0xf4f8ff] });
  for (let x = x0; x <= x1; x += 6) k.box(x - 0.45, k.h(x, s) - 0.6, s - 0.4, x + 0.45, roof, s + 0.5, 'concrete', 0x8f949c);
  p.crag(-32, n - 5.6, -20, n - 2.4, 20.4, { c: ROCK }); p.crag(-28, n - 7.6, -23, n - 5.6, 19.4, { c: ROCK });
  for (const [x, q] of [[x0 - 0.7, 1], [x1 + 0.7, 3]]) k.sign(x, roof + 0.4, (n + s) / 2, q, 7, 0.9, 'POZOR LAVINY', '#e0a526', '#1d1d20', { border: true });
  for (let x = x0 + 3; x < x1; x += 6) k.prop('lampion', x, roof - 0.3, (n + s) / 2, 0, { c: 0xffd890 });
  for (let i = 0; i < 26; i++) k.prop('icicle', k.range(x0, x1), roof + 0.1, s + 0.86, 0, { h: k.range(0.3, 1.1), r: k.range(0.05, 0.11) });
}

function cliffs(k, p) {
  // Two rock towers joined by a rope bridge, with ledges to climb from below
  const top = 26, o = { c: ROCK }, z0 = -39, z1 = -30;
  p.crag(-48, z0, -37, z1, top, o); p.crag(-11, z0, 0, z1, top, o);
  k.prop('ropebridge', -37, top, -34.4, 0, { x1: -11, w: 1.8 }); k.solid(-37, top - 0.16, -35.3, -11, top, -33.5, 'wood');
  for (const x of [-37.3, -10.7]) for (const z of [-35.5, -33.3]) { k.cylinder(x, z, top, top + 1.5, 0.11, 'wood'); }
  for (const x of [-43, -6]) { const y = k.h(x, -42.4) - 0.2, base = p.low(x - 2, -42.6, x + 2, z0) - 0.4; k.ramp(x - 2, y, -42.6, x + 2, top, z0, 'z+', 'stone', ROCK, { steps: true }); if (base < y - 0.1) k.box(x - 2, base, -42.6, x + 2, y, z0, 'stone', ROCK); }
  for (const [cx, s] of [[-42.5, 1], [-5.5, -1]]) {
    const g = k.h(cx, z1 + 2);
    p.crag(cx - 5, z1, cx - 1.4, z1 + 3.4, g + 2, o); p.crag(cx - 1.4, z1, cx + 2, z1 + 2.6, g + 4, o); p.crag(cx + 2, z1, cx + 5.2, z1 + 2, g + 5.9, o);
    k.lamp(cx + s * 3.6, -37.8, 0);
  }
  k.sign(-42.5, top + 1.4, z1 + 0.6, 2, 4.6, 1, 'VYHLÍDKA', '#2f6b46', '#ffffff', { border: true, thick: 0.1 });
  for (const x of [-44.4, -40.6]) { k.prop('pole', x, top, z1 + 0.6, 0, { h: 1.9, r: 0.07, c: W }); k.cylinder(x, z1 + 0.6, top, top + 1.9, 0.07, 'wood'); }
  // Free crags on the slopes: cover, steps and walls to run along
  for (const [x0, z, x1, zz, h] of [[-4, -4, 4, -1, 3.4], [6, -7, 9, -1, 5], [-84, -34, -76, -28, 4], [-80, -28, -74, -25, 2], [34, -14, 40, -10, 3.6], [30, -10, 34, -7, 1.8], [-62, -36, -54, -33, 4.4], [-54, -36, -50, -32, 2.2], [10, -58, 18, -55, 3], [24, -56, 27, -48, 4.6], [-86, -60, -78, -54, 5], [66, -30, 70, -24, 3.6], [-28, 14, -20, 17, 3], [-38, -1, -30, 1.4, 3.2], [-50, -26, -44, -23.4, 2.4], [38, -40, 41, -32, 4.2], [-40, -64, -34, -61, 2.4]]) p.crag(x0, z, x1, zz, p.high(x0, z, x1, zz) + h - 0.6, o);
}

function summit(k, p) {
  // Hut with a terrace, flags and the best view
  p.house(-13, -87, 7, -79.6, 4.2, 3.4, 'x', 0x8a5a38, { mat: 'logs', roofC: 0xc8443a, y: TOP, snow: true });
  k.box(-13, TOP - 0.4, -79.6, 7, TOP + 0.9, -75.4, 'wood', 0xb58a58);
  k.ramp(-5, TOP, -75.4, -1, TOP + 0.9, -73.6, 'z-', 'wood', W, { steps: true }); k.ramp(7, TOP, -79, 9.4, TOP + 0.9, -76, 'x-', 'wood', W, { steps: true });
  k.box(-13, TOP + 0.9, -75.6, -5, TOP + 1.8, -75.4, 'wood', DARK); k.box(-1, TOP + 0.9, -75.6, 7, TOP + 1.8, -75.4, 'wood', DARK);
  k.sign(-3, TOP + 4.7, -79.1, 2, 9, 1.2, 'CHATA NA VRCHOLU', '#5b3a1c', '#ffe7a8', { border: true });
  k.prop('door', -3, TOP + 0.9, -79.56, PI, { c: 0x7a2f2a }); for (const x of [-10.5, -7.5, 1.6, 4.4]) k.prop('window2', x, TOP + 1.8, -79.58, PI);
  k.chimney(3, -82, TOP + 5, TOP + 8.6);
  for (const x of [-10, -7, 2, 5]) p.thing('table', x, -77.4, 0, [1.9, 0.8, 1.5], 'wood', {}, TOP + 0.9);
  k.crate(8.4, -84, 1.5, TOP); k.crate(8.5, -82.2, 1.7, TOP); k.box(7.1, TOP, -87, 9.6, TOP + 2.9, -84.9, 'crate', 0xc9935a);
  for (const [x, c] of [[-16, 0xc8372d], [-17.6, 0x2f62a3], [12, 0xe0a526]]) { k.prop('flag', x, TOP, -76, 0, { h: 6.5, c }); k.cylinder(x, -76, k.h(x, -76), TOP + 6.5, 0.08, 'metal'); }
  // Rows of avalanche barriers above the upper traverse
  for (const [x, z, L] of [[-36, -56.5, 9], [-24, -57.5, 9], [-12, -56.5, 9], [0, -58, 9], [-30, -62.4, 8], [-8, -63, 8], [32, -60, 8], [-74, -36, 8]]) {
    const y = p.low(x - L / 2, z - 0.2, x + L / 2, z + 0.2) - 0.2, t = p.high(x - L / 2, z, x + L / 2, z) + 2.1;
    k.prop('avalanche', x, y, z, 0, { len: L, h: t - y }); k.solid(x - L / 2, y, z - 0.15, x + L / 2, t, z + 0.15, 'metal');
  }
}

function slope(k, p) {
  // Start gate, flags along the piste, snow guns and a finish arch by the camp
  const gate = (z, y, text, h) => { const x = pisteX(z); for (const s of [-7, 7]) { k.box(x + s - 0.3, k.h(x + s, z) - 0.5, z - 0.3, x + s + 0.3, y + h, z + 0.3, 'metal', 0x2f62a3); } k.box(x - 7.3, y + h, z - 0.35, x + 7.3, y + h + 1.2, z + 0.35, 'metal', 0x2f62a3); for (const q of [0, 2]) k.sign(x, y + h + 0.6, z + (q ? 0.42 : -0.42), q, 11, 1, text, '#2f62a3', '#ffffff'); };
  gate(-50, k.h(pisteX(-50), -50), 'START', 4.2); gate(17, k.h(pisteX(17), 17), 'CÍL', 4.6);
  for (let z = -46; z < 14; z += 6) for (const s of [-1, 1]) { const x = pisteX(z) + s * 10.4; k.prop('piste', x, k.h(x, z), z, 0, { c: s > 0 ? 0xc8372d : 0x2f62a3 }); }
  for (const [x, z, q] of [[43, -28, 3], [69, 12, 1], [45, 16, 3]]) p.thing('snowgun', x, z, q, [1.3, 2.1, 1.5], 'metal');
  // Rails and boxes for tricks
  const r = (x, z) => { const y = k.h(x, z + 4) , a = k.h(x, z - 4); k.box(x - 0.6, y - 0.3, z - 4, x + 0.6, a + 0.7, z + 4, 'metal', 0xe0a526, { top: ['plain', 0xc8372d] }); };
  r(51, -24); r(64, -2);
  p.thing('ratrak', 47, -58, 1, [2.9, 2.5, 4.6], 'metal', { c: 0x2f62a3 });
  for (const [x, z, q] of [[24.6, 13, 1], [24.6, 10, 1], [69, 28, 1]]) p.thing('skis', x, z, q, [2.2, 1.7, 0.4], 'wood');
}

function lake(k, p) {
  const y = LAKE.y;
  // Ice fishing hut, holes, a jetty and an ice hockey goal
  p.house(-13, 47, -9.6, 50.4, 2.2, 1.1, 'x', 0xc8443a, { mat: 'wood', roofC: 0xeef3fb, y });
  for (const [x, z] of [[-6, 53], [3, 46], [14, 58]]) { k.prop('icehole', x, y, z, 0); p.thing('stool', x + 1.2, z, 0, [0.5, 0.5, 0.5], 'wood', {}, y); }
  k.box(-2, y - 0.2, 61.5, 0.2, V + 0.25, 70, 'wood', 0xa9794a); k.box(-3.6, y - 0.2, 59.6, 1.8, V + 0.25, 61.5, 'wood', 0xa9794a);
  for (const [x, q] of [[-20, 3], [20, 1]]) p.thing('goal', x, 52, q, [2.4, 1.3, 1], 'metal', {}, y);
  for (const [x, z, r, h] of [[24, 42, 1.6, 1.5], [-22, 62, 1.8, 1.7], [10, 65, 1.4, 1.2], [8, 41, 1.1, 1]]) k.rock(x, z, r, h);
}

function forest(k, p) {
  const all = [-CORE + 2, -CORE + 2, CORE - 2, CORE - 2];
  const open = (gap, r) => (x, z) => field.dist(x, z) > gap && !(Math.abs(x - pisteX(z)) < 12.5 && z < 30 && z > -62) && !(Math.abs(x - LIFT) < 4.5 && z < 24 && z > -66)
    && Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) > 1.12 && Math.hypot(x - SHOP.x, z - SHOP.z) > 16 && !(x < -56 && z > 13 && z < 41) && !(x > -38 && x < -10 && z > -38 && z < -10) && k.free(x, z, r);
  k.scatter(1300, all, open(5.6, 1.9), (x, z) => k.tree('fir', x, z, k.range(0.8, 1.55)));
  k.scatter(110, all, open(5.4, 1.5), (x, z) => { const r = k.range(0.5, 1.5); k.rock(x, z, r, r * k.range(0.7, 1.2)); });
  k.scatter(420, all, open(4.6, 0.6), (x, z) => k.bush(x, z, k.range(0.6, 1.1), k.pick(['dryGrass', 'dryGrass', 'snowBush'])));
}

// --- the eight districts ---

function districts(k, t, w) {
  for (const [id, name, x, z, r, sx, sz, q] of DISTRICTS) { t.district(id, name, x, z, r); w.shop(sx, sz, q); }
  for (const [, x, z, q, a, b] of LOTS) { t.lot('mountains', x, z, q, a, b); const v = q & 1; k.rect(x - (v ? b : a) / 2 + 1, z - (v ? a : b) / 2 + 1, x + (v ? b : a) / 2 - 1, z + (v ? a : b) / 2 - 1, 'dirt', { c: 0x9a8a78, soft: 1.5 }); }
  k.path(RIVER.slice(-32, -20).map(([x, z]) => [x, z]), 8, 'stone', { soft: 1.2, c: 0xa9cfe4 });
  for (const [x, z, name, q] of [
    [-64, -44, 'Pod závějí', 0], [-20, 36, 'Za chalupou', 2], [-66, -226, 'Závětří', 1], [54, -196, 'Pod pevností', 0], [150, -222, 'Pod hřebenem', 0], [236, -152, 'Orlí skála', 3], [84, -44, 'Pod můstkem', 0], [234, -56, 'Serpentiny', 3],
    [78, 122, 'Halda', 0], [226, 200, 'Větrací šachta', 3], [-34, 118, 'Rákosí', 0], [78, 160, 'Loděnice', 1], [-206, 166, 'Vlčí doupě', 1], [-104, 128, 'Dno strže', 1], [-200, -36, 'Pařez', 1], [-118, -222, 'Ledovec', 0],
  ]) t.burrow(x, z, name, q);
  t.landmarks('mountains', () => {}, orderOfLots());
  plateau(k, t, w); ridge(k, t, w); piste(k, t, w); mine(k, t, w); bigLake(k, t, w); gorge(k, t, w); sawmillWoods(k, t, w); glacier(k, t, w);
  for (const [x0, z0, x1, z1, o] of CABINS) w.cabin([x0, z0, x1, z1], o);
}
/** The landmarks in the order of the lots, so that each stands where the land was made for it. */
const orderOfLots = () => Object.fromEntries(LOTS.map(([id]) => [id, LANDMARKS[id]]));

function plateau(k, t, w) {
  // Snow fortress: walls with a gate on every side, corner towers and a mound in the middle
  const [a, b, c, d] = FORT, S = 0xd3dde9, o = { c: S }, y = k.h((a + c) / 2, (b + d) / 2);
  for (const [x0, z0, x1, z1, h] of [
    [a + 4, b, a + 13, b + 2, 3], [a + 17, b, c - 4, b + 2, 3], [a + 4, d - 2, a + 13, d, 3], [a + 17, d - 2, c - 4, d, 3], [a, b + 4, a + 2, b + 11, 3], [a, b + 15, a + 2, d - 4, 3], [c - 2, b + 4, c, b + 11, 3], [c - 2, b + 15, c, d - 4, 3],
    [a, b, a + 4, b + 4, 4.6], [c - 4, b, c, b + 4, 4.6], [a, d - 4, a + 4, d, 4.6], [c - 4, d - 4, c, d, 4.6], [a + 11, b + 9, a + 19, b + 17, 2.2], [a + 13, b + 11, a + 17, b + 15, 4], [a + 5, b + 6, a + 8, b + 8, 1.4], [c - 9, d - 8, c - 6, d - 6, 1.4],
  ]) t.crag(x0, z0, x1, z1, y + h, o);
  k.ramp(a + 4, y, b + 2, a + 9.4, y + 3, b + 3.8, 'x-', 'snow', 0xe6eef8); k.ramp(c - 9.4, y, d - 3.8, c - 4, y + 3, d - 2, 'x+', 'snow', 0xe6eef8); k.ramp(a + 7, y, b + 11.5, a + 11, y + 2.2, b + 14.5, 'x+', 'snow', 0xe6eef8);
  for (const [x, z, c2] of [[a + 2, b + 2, 0xc8372d], [c - 2, d - 2, 0x2f62a3], [a + 15, b + 13, 0xe0a526]]) { const g = y + (x === a + 15 ? 4 : 4.6); k.prop('flag', x, g, z, 0, { h: 4, c: c2 }); k.cylinder(x, z, g, g + 4, 0.08, 'metal'); }
  k.sign(a + 15, y + 2.2, d + 0.1, 2, 4, 0.9, 'PEVNOST SNĚŽNÁ', '#2f62a3', '#ffffff', { border: true });
  // Kvakhenge
  w.henge(-44, -194, 9, 11, 4, 0x9aa0aa); k.box(-53.8, k.h(-52, -198) + 3.9, -199.5, -51.4, k.h(-52, -198) + 4.8, -190.5, 'stone', 0x9aa0aa, SNOWY);
  k.sign(-36, k.h(-36, -182) + 1.5, -182, 2, 3.6, 0.8, 'KVAKHENGE', '#3a2a1c', '#ffe7a8'); w.crags([[-37.6, -181.9, -34.4, -181.3, 1.1]]);
  // Mast and instruments of the weather station
  t.thing('lm_radio_mast', -34, -210, 0, [1.9, 15, 1.9], 'metal', { h: 15 });
  for (const [x, z] of [[-14, -216], [-11, -213]]) { t.thing('snowgun', x, z, 0, [1.3, 2.1, 1.5], 'metal'); }
  // Wind-worn rocks and snow fences
  w.crags([[-16, -166, -8, -162, 3.4], [-8, -167, -5, -163, 1.8], [12, -172, 15, -166, 2.6], [52, -166, 56, -160, 3.8], [48, -165, 52, -162, 1.9], [56, -232, 64, -227, 3], [-6, -238, 4, -234, 4], [84, -222, 90, -217, 3.4], [80, -221, 84, -218, 1.7], [-78, -200, -72, -194, 3.6], [-72, -198, -69, -195, 1.7],
    [-16, -128, -8, -122, 3.6], [-8, -127, -5, -124, 1.8], [8, -112, 16, -106, 4.2], [4, -110, 8, -107, 2.1], [-62, -110, -54, -104, 3.4], [-54, -109, -51, -106, 1.7], [36, -106, 42, -100, 3], [-24, -100, -18, -95, 2.6], [58, -134, 64, -128, 3.4], [64, -132, 67, -129, 1.7]]);
  for (const [x, z, len] of [[-8, -142, 9], [14, -142, 9], [60, -144, 8], [-18, -238, 9], [34, -236, 9], [2, -124, 9], [24, -120, 9], [92, -110, 8]]) barrier(k, t, x, z, len);
  w.tower(66, -198, 2, 2, { sign: 'VYHLÍDKA' }); w.pile(-82, -224, 5, 1.2, 4); w.log(-6, -100, 9); w.log(46, -120, 9, 'z');
  for (const [x, z] of [[8, -160], [52, -176], [-24, -198]]) snowman(k, x, z);
}

const SNOWY = { top: ['plain', 0xf4f8ff] };
const snowman = (k, x, z) => { const y = k.h(x, z); k.prop('snowman', x, y, z, k.range(0, 6)); k.cylinder(x, z, y, y + 1.7, 0.5, 'snow'); };
function barrier(k, t, x, z, L) { const y = t.low(x - L / 2, z - 0.2, x + L / 2, z + 0.2) - 0.2, e = t.high(x - L / 2, z, x + L / 2, z) + 2.1; k.prop('avalanche', x, y, z, 0, { len: L, h: e - y }); k.solid(x - L / 2, y, z - 0.15, x + L / 2, e, z + 0.15, 'metal'); }

function ridge(k, t, w) {
  // Two rock towers with a rope bridge high over the ring road, the summit cross behind the hut
  const top = Math.max(t.high(140, -186, 150, -178), t.high(140, -158, 150, -150)) + 6.4;
  t.crag(139, -192, 151, -181, top, { c: ROCK }); t.crag(139, -156, 151, -145, top, { c: ROCK });
  w.ropes(-181, -156, 145, top, 2, 'z');
  for (const [z, s] of [[-192, -1], [-145, 1]]) { const g = k.h(145, z + s * 9), a = z, b = z + s * (top - g) * 1.5; k.ramp(142.5, g, Math.min(a, b), 147.5, top, Math.max(a, b), s < 0 ? 'z+' : 'z-', 'stone', ROCK, { steps: true }); }
  w.crags([[136, -188, 139, -184, 2.4], [151, -190, 154, -185, 3], [151, -154, 154, -149, 2.6]]);
  const c = w.pile(222, -222, 7, 1.25, 6); k.prop('cross', 222 + Math.cos(8.1) * 2, c, -222 + Math.sin(8.1) * 2, 0.4, { s: 1.6 });
  k.sign(206, k.h(206, -210) + 1.6, -210, 2, 4, 0.8, 'VRCHOL 2042 KACHEN', '#5b3a1c', '#ffe7a8'); w.crags([[204.4, -209.9, 207.6, -209.3, 1.2]]);
  w.crags([[196, -232, 206, -226, 5], [190, -231, 196, -227, 2.5], [184, -148, 190, -143, 3], [152, -132, 160, -127, 4], [160, -131, 163, -128, 2], [118, -150, 124, -144, 3], [100, -196, 106, -190, 3.4], [106, -195, 109, -192, 1.7], [232, -178, 240, -172, 4], [228, -176, 232, -173, 2], [118, -134, 126, -128, 4], [126, -133, 129, -130, 2],
    [228, -118, 236, -110, 5], [224, -116, 228, -112, 2.4], [170, -122, 176, -116, 2.6], [92, -172, 97, -167, 2.8], [192, -154, 198, -150, 2.2], [96, -230, 104, -224, 4], [166, -238, 176, -232, 3.4]]);
  for (const [x, z, len] of [[176, -152, 9], [160, -140, 8], [112, -172, 8], [226, -160, 8], [234, -96, 8], [200, -118, 8]]) barrier(k, t, x, z, len);
  for (const [x, z, c2] of [[152, -200, 0xc8372d], [184, -200, 0x2f62a3], [152, -192, 0xe0a526]]) { const y = k.h(x, z); k.prop('flag', x, y, z, 0, { h: 6, c: c2 }); k.cylinder(x, z, y, y + 6, 0.08, 'metal'); }
  w.log(210, -178, 8); w.stack(200, -184, 1); for (const [x, z] of [[186, -182], [160, -179]]) snowman(k, x, z);
}

function piste(k, t, w) {
  // Chair lift from the big station to the top of the slope
  const x = 116, z0 = 24, z1 = -98, top = k.h(118, -107) + 6.2, tops = [[z0 + 9, k.h(x, 40) + 8.4]];
  for (const z of [-6, -38, -70]) { const g = k.h(x, z), y = g + 11; t.thing('lm_lift_pylon', x, z, 0, [1.4, 11, 1.4], 'metal', { h: 11, w: 5.4 }, g - 0.1); tops.push([z, y]); }
  tops.push([z1 - 4, top]);
  for (const s of [-1, 1]) for (let i = 1; i < tops.length; i++) {
    const [a, ay] = tops[i - 1], [b, by] = tops[i];
    k.prop('cable', x + s * 2.4, ay, a, 0, { b: [x + s * 2.4, by, b], sag: 0.5 });
    for (const f of [0.25, 0.6]) k.prop('lm_chair', x + s * 2.4, ay + (by - ay) * f - 2 * f * (1 - f), a + (b - a) * f, s > 0 ? 0 : PI, { c: i % 2 ? 0xc8372d : 0x26547c });
  }
  k.prop('wheel2', x, top, z1 - 4, 0, { r: 2.4 }); k.cylinder(x, z1 - 4, k.h(x, z1 - 4), top + 0.3, 0.3, 'metal'); k.prop('pole', x, k.h(x, z1 - 4) - 0.3, z1 - 4, 0, { h: top - k.h(x, z1 - 4) + 0.4, r: 0.3, c: 0xc8372d });
  // Gates, flags, rails for tricks and cannons along the slalom
  const gate = (z, text, h) => { const m = slalomX(z), y = k.h(m, z); for (const s of [-7, 7]) k.box(m + s - 0.3, k.h(m + s, z) - 0.5, z - 0.3, m + s + 0.3, y + h, z + 0.3, 'metal', 0xc8372d); k.box(m - 7.3, y + h, z - 0.35, m + 7.3, y + h + 1.2, z + 0.35, 'metal', 0xc8372d, { bottom: true }); for (const q of [0, 2]) k.sign(m, y + h + 0.6, z + (q ? 0.42 : -0.42), q, 11, 1, text, '#c8372d', '#ffffff'); };
  gate(-98, 'START SLALOMU', 4.4); gate(43, 'CÍL – KACHNÍ SJEZDOVKA', 4.8);
  for (let z = -90, i = 0; z < 38; z += 9, i++) for (const d of [0, 3.4]) { const m = slalomX(z) + (i % 2 ? 2 : -5.4) + d, y = k.h(m, z); k.prop('flag', m, y, z, 0, { h: 2.1, c: i % 2 ? 0xc8372d : 0x2f62a3 }); }
  for (let z = -100; z < 44; z += 7) for (const s of [-1, 1]) { const m = slalomX(z) + s * 11; k.prop('piste', m, k.h(m, z), z, 0, { c: s > 0 ? 0xc8372d : 0x2f62a3 }); }
  for (const [m, z] of [[slalomX(-54) + 6, -54], [slalomX(8) - 6, 8]]) { const a = k.h(m, z - 4), y = k.h(m, z + 4); k.box(m - 0.6, y - 0.3, z - 4, m + 0.6, a + 0.7, z + 4, 'metal', 0xe0a526, { top: ['plain', 0xc8372d] }); }
  for (const [a, b, q] of [[140, -80, 3], [172, -46, 1], [140, -14, 3], [174, 24, 1]]) t.thing('snowgun', a, b, q, [1.3, 2.1, 1.5], 'metal');
  t.thing('ratrak', 176, -94, 1, [2.9, 2.5, 4.6], 'metal', { c: 0x2f62a3 }); t.thing('ratrak', 186, 60, 0, [2.9, 2.5, 4.6], 'metal', { c: 0xc8372d });
  // Ski jump: run down the ramp and fly over the lower slope
  const jx = 98, a = k.h(jx, -62) + 12, b = k.h(jx, -24) + 2.6;
  k.ramp(jx - 2.6, b, -60, jx + 2.6, a, -26, 'z-', 'wood', 0xb58a58, { side: ['wood', DARK] }); k.box(jx - 2.6, a - 0.3, -64, jx + 2.6, a, -60, 'wood', 0xb58a58);
  for (const z of [-62, -52, -42, -32]) for (const s of [-2.2, 2.2]) { const h = k.h(jx + s, z), y = z === -62 ? a - 0.3 : b; if (y > h) k.box(jx + s - 0.25, h - 0.6, z - 0.25, jx + s + 0.25, y, z + 0.25, 'wood', DARK); }
  k.box(jx - 2.6, b - 4, -43, jx + 2.6, b, -26, 'snow', 0xe6eef8, SNOWY); // no nook under the low end
  for (const s of [-2.75, 2.6]) k.ramp(jx + s, b + 0.4, -60, jx + s + 0.15, a + 0.7, -26, 'z-', 'wood', 0x8a5f38);
  { const g = k.h(jx, -66), n = Math.round((a - g) / 2.4), h = (a - g) / n; k.zigzag(jx - 1.5, -64.1 - 7.7 - (n % 2 ? 0 : 0), 0, n, h, 4.6, 1.5, 'wood', W, g); if (n % 2 === 0) k.box(jx - 1.5, a - 0.2, -73.3, jx + 1.5, a, -64, 'wood', W); else k.box(jx - 1.5, a - 0.2, -67.2, jx + 1.5, a, -64, 'wood', W); }
  k.sign(jx, a + 1.2, -64.1, 0, 5, 1, 'MŮSTEK K-90 (KACHEN)', '#2f62a3', '#ffffff', { border: true, thick: 0.1 });
  // Rock walls in the bends of the serpentines
  w.crags([[184, -76, 190, -68, 4], [182, -84, 186, -78, 2], [232, -34, 238, -24, 5], [228, -46, 236, -40, 3.4], [184, 4, 190, 12, 3.6], [192, -30, 200, -22, 4], [200, -30, 203, -26, 2], [226, 20, 232, 27, 4], [232, 22, 235, 26, 2], [200, 44, 206, 50, 3], [192, 28, 198, 34, 2.6], [128, -30, 136, -24, 3.4], [136, -28, 139, -25, 1.7], [130, -64, 137, -58, 4], [98, 4, 105, 10, 3.6], [105, 5, 108, 8, 1.8], [96, 56, 103, 62, 2.6], [230, 60, 238, 68, 4], [134, 6, 139, 12, 2.4], [230, -84, 238, -76, 4]]);
  for (const [q, z, len] of [[182, -58, 8], [134, -88, 9], [220, 0, 8], [214, -58, 8], [186, 44, 8]]) barrier(k, t, q, z, len);
  for (const [q, z, v] of [[128, -96, 0], [134, 48, 1], [176, -14, 3]]) t.thing('skis', q, z, v, [2.2, 1.7, 0.4], 'wood');
  w.tower(180, 38, 1, 2, { sign: 'ROZHODČÍ' }); w.stack(200, -78, 0); w.log(222, -8, 8, 'z'); w.log(90, 30, 8); k.stall(224, 45, 3, 0x2f62a3); k.bench(223.6, 40, 1); snowman(k, 176, 46); snowman(k, 104, -90);
}

function mine(k, t, w) {
  const { x, z, y, rows } = MINE;
  w.warren(x, z, rows, { y, h: 3.8, tops: [6.4, 9.6], c: 0x7c7670, floor: ['stone', 0x6b645c], crystals: [0xffb84a, 0x6fd0ff, 0xffd84a], lamp: 0xffc870, talus: 0.6 });
  // Rails and carts through the main gallery and along the west road
  for (const [a, b, m] of [[126, 198, 161.2]]) { k.prop('rails', (a + b) / 2, y, m, 0, { len: b - a }); }
  const cart = (cx, cz, load) => { k.box(cx - 1.1, y + 0.35, cz - 0.7, cx + 1.1, y + 1.25, cz + 0.7, 'metal', 0x5c6670, { top: ['stone', load], bottom: true }); for (const s of [-0.7, 0.7]) k.box(cx + s - 0.2, y + 0.05, cz - 0.6, cx + s + 0.2, y + 0.4, cz + 0.6, 'metal', 0x2c2f35, { noCol: true }); };
  cart(134.5, 161.2, 0x8d6a3a); cart(158, 161.2, 0x3a3634); cart(186, 161.2, 0x8d6a3a);
  // The massif is climbed on both sides; its top is a small mountain of its own
  k.ramp(150, y, 188, 153.6, y + 6.4, 198, 'z-', 'stone', 0x7c7670, { steps: true }); k.ramp(158, y, 122, 161.2, y + 6.4, 132, 'z+', 'stone', 0x7c7670, { steps: true });
  t.crag(150, 184, 156, 188, y + 6.5, { c: 0x7c7670 }); t.crag(158, 132, 164, 136, y + 6.5, { c: 0x7c7670 });
  for (const [a, b] of [[127.8, 164], [196.2, 164]]) { for (const s of [-4.3, 4.3]) k.box(a - 0.35, y - 0.4, b + s - 0.35, a + 0.35, y + 4.2, b + s + 0.35, 'wood', DARK); k.box(a - 0.4, y + 4.2, b - 4.9, a + 0.4, y + 4.9, b + 4.9, 'wood', DARK, SNOWY); k.sign(a + (a < 150 ? -0.46 : 0.46), y + 4.55, b, a < 150 ? 1 : 3, 5.4, 0.62, 'DŮL KVAKOŇ', '#3b3f46', '#ffd86b'); }
  // Headframe with its wheel on the yard in the south-west
  const hx = 122, hz = 196, g = k.h(hx, hz);
  for (const a of [-2.6, 2.6]) for (const b of [-2.6, 2.6]) k.box(hx + a - 0.3, g - 0.6, hz + b - 0.3, hx + a + 0.3, g + 13, hz + b + 0.3, 'metal', 0x8a4b38);
  for (const h of [4.4, 8.6, 12.8]) for (const [p, q, r, s] of [[-2.9, -2.9, 2.9, -2.6], [-2.9, 2.6, 2.9, 2.9], [-2.9, -2.6, -2.6, 2.6], [2.6, -2.6, 2.9, 2.6]]) k.box(hx + p, g + h, hz + q, hx + r, g + h + 0.35, hz + s, 'metal', 0x8a4b38, { bottom: true, noCol: h > 5 });
  k.box(hx - 2.9, g + 13.1, hz - 2.9, hx + 2.9, g + 13.4, hz + 2.9, 'metal', 0x5c6670, SNOWY); k.prop('lm_bullwheel', hx, g + 14.8, hz, 0, {}); k.box(hx - 1.6, g, hz - 1.6, hx + 1.6, g + 1.1, hz + 1.6, 'concrete', 0x9a9a98, SNOWY);
  k.prop('cable', hx, g + 14, hz, 0, { b: [146, k.h(147, 217) + 3.6, 217.6], sag: 0.4 });
  // Spoil heaps, containers, crates and drums
  w.pile(86, 128, 5, 1.2, 5, 0x6b645c); w.pile(224, 180, 5, 1.3, 4.6, 0x6b645c); w.pile(196, 224, 5, 1.2, 4.6, 0x6b645c);
  for (const [a, b, q, c] of [[90, 152, 0, 0xc8642d], [96, 156, 1, 0x2f62a3], [120, 142, 0, 0x4d6b57], [204, 140, 0, 0xc8642d], [168, 200, 1, 0x4d6b57]]) t.container(a, b, q, c);
  for (const [a, b, s] of [[118, 150, 1.3], [119.4, 151, 0.9], [122, 128, 1.2], [200, 172, 1.3], [134, 200, 1.3], [160, 214.5, 1.2]]) k.crate(a, b, s);
  w.crags([[82, 90, 90, 95, 2.8], [140, 100, 148, 106, 3.4], [148, 101, 151, 104, 1.7], [170, 104, 176, 110, 3], [222, 100, 230, 108, 4], [220, 146, 228, 152, 3.6], [180, 218, 188, 224, 3.4], [226, 220, 236, 230, 5], [94, 222, 102, 228, 3], [120, 222, 126, 226, 2.6]], { c: 0x7c7670 });
  for (const [a, b, l] of [[186, 112, 9], [130, 98, 8], [116, 226, 8]]) w.log(a, b, l); w.stack(152, 116, 0); w.tower(222, 162, 3, 2, { sign: 'HLÍDKA DOLU' }); snowman(k, 160, 96);
}

function bigLake(k, t, w) {
  const y = LAKE2.y;
  // Fishing huts one can hide in, holes, a rink with goals and boards, boats waiting for spring
  const hut = (x, z, q, c) => { const L = w.frame(x, z, q, y), o = { top: ['plain', 0xf4f8ff] }; L.box(-2, 0, -2, -1.85, 2.3, 2, 'wood', c); L.box(1.85, 0, -2, 2, 2.3, 2, 'wood', c); L.box(-1.85, 0, -2, 1.85, 2.3, -1.85, 'wood', c); L.box(-1.85, 0, 1.85, -0.75, 2.3, 2, 'wood', c); L.box(0.75, 0, 1.85, 1.85, 2.3, 2, 'wood', c); L.box(-2.2, 2.3, -2.2, 2.2, 2.5, 2.2, 'wood', DARK, { ...o, bottom: true }); L.prop('icehole', 0, 0, -0.6, 0); L.crate(-1.3, 0, -1.3, 0.7); };
  hut(-30, 146, 0, 0xc8443a); hut(-18, 172, 1, 0x2f62a3); hut(14, 176, 3, 0xe0a526); hut(32, 144, 2, 0x2f7d4f); hut(-36, 164, 1, 0xe0a526); hut(38, 162, 0, 0xc8443a);
  for (const [x, z] of [[-24, 156], [-10, 180], [22, 168], [26, 152], [-4, 134]]) { k.prop('icehole', x, y, z, 0); t.thing('stool', x + 1.2, z, 0, [0.5, 0.5, 0.5], 'wood', {}, y); }
  for (const [x, q] of [[-13, 3], [17, 1]]) t.thing('goal', x, 154, q, [2.4, 1.3, 1], 'metal', {}, y);
  for (const [a, b, c, d] of [[-14, 144, -4, 144], [6, 144, 18, 144], [-14, 164, 0, 164], [8, 164, 18, 164]]) k.wall(a, b, c, d, 1.1, 'plain', 0xe8edf4, 0.1, { top: ['plain', 0xc8372d] });
  k.box(-13, y - 0.02, 144, 17, y + 0.02, 164, 'plain', 0xc3e0ef, { noCol: true }); k.mark(1.8, 144, 2.2, 164, 0xc8372d);
  for (const [x, z, h] of [[2, 142, 0], [-22, 186, 0]]) k.sign(x, y + 2.5, z, 0, 5, 0.8, h ? '' : x === 2 ? 'KLUZIŠTĚ HC KVAK' : 'TENKÝ LED – JEN PRO KACHNY', '#24465c', '#fff4d8', { thick: 0.1 }), [-2, 2].forEach((s) => { k.prop('pole', x + s, y, z + 0.1, 0, { h: 2.9, r: 0.07, c: W }); k.cylinder(x + s, z + 0.1, y, y + 2.9, 0.07, 'wood'); });
  // Jetties and boats on the banks
  for (const [x, z, d] of [[-2, 184, 1], [44, 150, 0], [-46, 150, 0]]) { const g = y + 0.75; if (d) { k.box(x - 1.2, y - 0.3, z, x + 1.2, g, z + 12, 'wood', 0xa9794a); k.box(x - 3, y - 0.3, z - 2.4, x + 3, g, z, 'wood', 0xa9794a); k.ramp(x + 3, y, z - 2.4, x + 4.8, g, z, 'x-', 'wood', W); } else k.box(x - 6, y - 0.3, z - 1.1, x + 6, y + 0.5, z + 1.1, 'wood', 0xa9794a); }
  for (const [x, z, c, a] of [[-40, 186, 0x2f62a3, 0.4], [-37, 189, 0xc8642d, 0.1], [46, 184, 0x4d6b57, -0.5], [54, 146, 0x8a4b38, 0]]) { const g = k.h(x, z); k.prop('rowboat', x, g, z, a, { c }); k.solid(x - 1, g, z - 2, x + 1, g + 0.7, z + 2, 'wood'); }
  // Reeds, rocks and driftwood
  for (let i = 0; i < 46; i++) { const a = i / 46 * PI * 2 + k.range(-0.05, 0.05), r = k.range(1.02, 1.1), x = LAKE2.x + Math.cos(a) * LAKE2.rx * r, z = LAKE2.z + Math.sin(a) * LAKE2.rz * r; if (field.dist(x, z) > 5 && river.dist(x, z) > 7 && k.free(x, z, 0.4)) k.prop('plant', x, k.h(x, z) - 0.05, z, k.range(0, 6), { kind: 'dune', s: k.range(1.2, 1.9) }); }
  w.crags([[-60, 226, -52, 232, 3.6], [-52, 227, -49, 230, 1.8], [-24, 100, -16, 106, 3.2], [-16, 101, -13, 104, 1.6], [44, 100, 52, 106, 3.4], [20, 124, 25, 129, 2.4], [-46, 128, -40, 134, 2.8], [40, 194, 46, 199, 2.6], [-48, 196, -42, 201, 2.4], [58, 224, 66, 232, 4], [66, 226, 69, 229, 2], [-24, 234, -18, 240, 3], [80, 216, 85, 221, 2.6]]);
  for (const [x, z, r, h] of [[-38, 176, 1.8, 1.6], [28, 184, 1.6, 1.4], [-42, 142, 1.5, 1.3], [10, 130, 1.7, 1.5], [36, 134, 1.4, 1.3]]) k.rock(x, z, r, h);
  w.log(-20, 196, 9); w.log(22, 196, 9); w.log(38, 129, 8, 'z'); w.log(-14, 116, 9); w.tower(-32, 222, 2, 2, { sign: 'PLAVČÍK (V ZIMĚ SPÍ)' });
  for (const [x, z, q] of [[-6, 200.5, 0], [12, 200.5, 0], [58, 158, 1], [-58, 154, 3]]) k.bench(x, z, q);
  for (const [x, z] of [[-10, 199], [72, 126], [-70, 158]]) snowman(k, x, z);
  k.stall(-76, 214.5, 2, 0xc8372d); k.sign(-76, k.h(-76, 214.5) + 3.1, 213.2, 0, 3.4, 0.6, 'SVAŘÁK & RUM', '#c8372d', '#ffffff', { thick: 0.08 }); k.bench(-71, 214, 2);
  k.car(74, 146, 0, 0xd8b04a); k.car(-74, 158, 1, 0x2f62a3, true); k.car(50, 216, 1, 0xb03a2e);
}

function gorge(k, t, w) {
  // The wooden road bridge high over the river
  w.bridge('z', 91, 117, -184, 13.45, k.h(-184, 104), { wide: 8.4, piers: [0.28, 0.72] });
  // Rock walls: blocks along both banks, as high as the land behind them, open where one can climb out
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [x, z] = RIVER[i], [a, b] = RIVER[i + 1], l = Math.hypot(a - x, b - z), nx = -(b - z) / l, nz = (a - x) / l;
    if (z < 84 || z > 148 || x < -212 || x > -124 || 0) continue;
    for (const s of [-1, 1]) {
      const cx = Math.round(x + nx * s * 9.4), cz = Math.round(z + nz * s * 9.4), top = k.h(x + nx * s * 14, z + nz * s * 14);
      if (Math.abs(cx + 184) < 9 || top - k.h(x, z) < 4 || !k.free(cx, cz, 2, 9) || i % 7 === 3 && s > 0) continue;
      const ex = k.range(2, 3.2), ez = k.range(2, 3.2); t.crag(cx - ex, cz - ez, cx + ex, cz + ez, Math.max(top + k.range(-2.6, 1.6), t.high(cx - ex, cz - ez, cx + ex, cz + ez) + 0.4), { c: ROCK });
    }
  }
  // Stairs down to the ice on both sides of the road bridge, icefall upstream, boulders on the ice
  { const x = -170, a = k.h(x, 90), b = k.h(x, 100); k.ramp(x - 1.6, b - 0.1, 91, x + 1.6, a + 0.05, 91 + (a - b) * 1.35, 'z-', 'wood', W, { steps: true }); }
  { const x = -196, a = k.h(x, 116), b = k.h(x, 106); k.ramp(x - 1.6, b - 0.1, 117 - (a - b) * 1.35, x + 1.6, a + 0.05, 117, 'z+', 'wood', W, { steps: true }); }
  for (const [x, z, r, h] of [[-176, 106, 1.3, 1.6], [-158, 102, 1.5, 1.3], [-140, 108, 1.2, 1.5], [-126, 142, 1.1, 1.2], [-130, 172, 1.2, 1.4], [-202, 101, 1.3, 1.6]]) k.rock(x, z, r, h);
  // Rope bridge for those on foot
  { const x = -154, y = Math.max(k.h(x, 90), k.h(x, 118)) + 0.6; t.crag(x - 3, 88, x + 3, 95, y, { c: ROCK }); t.crag(x - 3, 113, x + 3, 120, y, { c: ROCK }); w.ropes(95, 113, x, y, 2, 'z'); }
  // Wolves' den: a stone circle with a lair in the south-west, ruin of a watchtower over the basin
  w.warren(-230, 174, ['###', '#.#', '#..', '###'], { h: 2.8, tops: [4.4, 6], talus: 0.4 });
  const R = 0x928e85, y = k.h(-160, 186);
  for (const [a, b, c, d, h] of [[-166, 180, -154, 181, 4.6], [-166, 181, -165, 192, 3.4], [-155, 181, -154, 187, 5.2], [-166, 191, -160, 192, 2]]) k.box(a, y - 0.8, b, c, y + h, d, 'stone', R, SNOWY);
  k.box(-164.8, y, 181.2, -162, y + 1.2, 184, 'stone', R, SNOWY); k.box(-162, y, 181.2, -158.6, y + 2.5, 183.4, 'stone', R, SNOWY); k.box(-158.6, y, 181.2, -155.2, y + 3.7, 183.4, 'stone', R, SNOWY);
  k.sign(-160, y + 3, 179.9, 0, 5, 0.8, 'HRÁDEK VLKOVICE', '#5b3a1c', '#ffe7a8');
  w.crags([[-206, 186, -198, 192, 4], [-198, 187, -195, 190, 2], [-170, 132, -162, 138, 3.8], [-162, 133, -159, 136, 1.9], [-226, 118, -218, 126, 4.6], [-110, 212, -102, 218, 3.4], [-102, 213, -99, 216, 1.7], [-176, 216, -170, 222, 2.8], [-92, 130, -86, 136, 3], [-112, 100, -104, 105, 3.2], [-104, 101, -101, 104, 1.6], [-120, 226, -112, 234, 4], [-88, 218, -82, 223, 2.4], [-236, 200, -230, 206, 3.4], [-150, 134, -144, 139, 2.6]]);
  w.tower(-196, 152, 1, 2, { sign: 'POSED VLČÍ OKO' }); w.log(-172, 160, 9); w.log(-160, 146, 8, 'z'); w.log(-100, 168, 9); w.log(-216, 158, 9, 'z'); w.stack(-196, 206, 0); w.stack(-142, 194, 1); snowman(k, -174, 176);
  for (const [x, z, q] of [[-190, 200, 1], [-116, 212, 0]]) k.bench(x, z, q);
}

function sawmillWoods(k, t, w) {
  // Yard of the sawmill: stacks as walls, a truck trailer of trunks, planks
  for (const [x, z, q, l, h] of [[-162, -14, 0, 5, 1.7], [-162, -10, 0, 5, 2.2], [-162, 14, 0, 6, 2.2], [-164, 19, 0, 5, 1.6], [-200, 14, 1, 6, 2.2], [-204, 14, 1, 6, 1.6], [-200, 24, 1, 5, 2.2], [-164, 30, 1, 6, 1.8], [-200, -18, 0, 6, 2], [-172, -24, 0, 5, 1.7], [-138, 14, 0, 5, 1.8], [-138, -34, 1, 5, 2], [-112, 12, 0, 5, 1.6], [-196, -62, 0, 5, 1.8]]) w.stack(x, z, q, l, h);
  for (const [x, z] of [[-168, 24], [-206, 4]]) { const y = k.h(x, z); for (let i = 0; i < 3; i++) k.box(x - 2, y + i * 0.6, z - 1 + (i % 2) * 0.1, x + 2, y + i * 0.6 + 0.5, z + 1, 'wood', 0xc99a5e, SNOWY); }
  // Charcoal kilns: smoking mounds of earth
  for (const [x, z] of [[-114, -28], [-108, -20]]) { const y = k.h(x, z); t.crag(x - 2.6, z - 2.6, x + 2.6, z + 2.6, y + 1.6, { c: 0x4a4038 }); t.crag(x - 1.5, z - 1.5, x + 1.5, z + 1.5, y + 2.7, { c: 0x4a4038 }); k.prop('campfire', x + 4.2, k.h(x + 4.2, z), z, 0); }
  // Tree houses joined by a bridge, a path of trunks over the river
  const y = Math.max(k.h(-196, -84), k.h(-180, -84)) + 5;
  for (const x of [-196, -180]) { k.slab(x - 3, -87, x + 3, -81, y - 0.25, y, [x - 0.7, -84.7, x + 0.7, -83.3], 'wood', W); k.tree('fir', x, -84, 1.9); for (const a of [-2.8, 2.8]) for (const b of [-2.8, 2.8]) { const g = k.h(x + a, -84 + b); k.box(x + a - 0.12, g - 0.4, -84 + b - 0.12, x + a + 0.12, y - 0.25, -84 + b + 0.12, 'wood', DARK); } k.box(x - 3, y, -87, x + 3, y + 0.9, -86.85, 'wood', W); }
  w.ropes(-193, -183, -82.4, y, 1.6); { const g = k.h(-174, -83); k.ramp(-177, g - 0.2, -84.6, -177 + (y - g) * 1.7, y, -83, 'x-', 'wood', W, { steps: true }); }
  w.log(-216, 2, 16, 'x', 0.8); w.log(-216, -44, 15, 'x', 0.75);
  for (const [x, z, l, a] of [[-140, -6, 9, 'z'], [-188, -30, 9, 'x'], [-206, -24, 8, 'z'], [-170, 52, 9, 'x'], [-118, 24, 9, 'x'], [-108, 44, 8, 'z'], [-104, -48, 9, 'x'], [-234, 20, 8, 'z'], [-172, -68, 9, 'x'], [-136, -96, 9, 'x'], [-196, 62, 9, 'x'], [-104, 66, 8, 'x']]) w.log(x, z, l, a, 0.65);
  w.crags([[-112, -80, -104, -74, 4], [-104, -79, -101, -76, 2], [-140, -70, -134, -65, 3], [-184, -100, -176, -94, 4], [-176, -99, -173, -96, 2], [-240, -56, -232, -48, 4.6], [-240, 44, -232, 52, 4], [-122, 30, -116, 36, 2.8], [-100, 20, -94, 26, 3], [-204, 52, -198, 57, 2.6], [-136, 66, -128, 71, 2.8], [-240, -8, -233, -1, 3.6]]);
  w.tower(-166, -56, 0, 3, { sign: 'POSED NAD PASEKOU' }); w.tower(-112, 58, 2, 2); w.pile(-226, -90, 5, 1.3, 4.4); k.car(-146, 30, 0, 0x4d6b57, true); snowman(k, -160, -34);
}

function glacier(k, t, w) {
  w.warren(ICE.x, ICE.z, ICE.rows, { y: ICE.y, h: 3.6, tops: [5.4, 9.4], c: 0x9cc6df, floor: ['stone', 0xa9cfe4], crystals: [0x6fd0ff, 0x8f8aff, 0x6fffd8], lamp: 0xbfe6ff, talus: 0.7 });
  const y = ICE.y, x = ICE.x, z = ICE.z;
  k.ramp(x + 38, y, z + 48, x + 41.6, y + 5.4, z + 57, 'z-', 'stone', 0xb8d8ea, { steps: true }); t.crag(x + 37, z + 44, x + 43, z + 48, y + 5.5, { c: 0x9cc6df });
  k.sign(x + 56.3, y + 4.6, z + 26, 3, 5, 0.9, 'LEDOVÉ JESKYNĚ', '#2f62a3', '#ffffff', { border: true, thick: 0.1 });
  k.prop('campfire', x + 30, y, z + 26, 0); k.solid(x + 29.4, y, z + 25.4, x + 30.6, y + 0.35, z + 26.6, 'stone');
  // Seracs: blocks of ice, a frozen fall over the edge of the glacier
  w.crags([[-140, -216, -134, -208, 5], [-134, -214, -131, -210, 2.6], [-124, -196, -118, -190, 4], [-118, -195, -115, -192, 2], [-146, -194, -141, -189, 3.4], [-176, -160, -168, -154, 4.4], [-168, -159, -165, -156, 2.2], [-150, -158, -145, -152, 3.2], [-202, -168, -196, -163, 3.4], [-186, -148, -180, -143, 3], [-134, -232, -126, -226, 4.6], [-80, -236, -72, -230, 4], [-112, -156, -107, -151, 2.6], [-236, -200, -228, -190, 6], [-236, -178, -229, -170, 4.4], [-118, -140, -112, -134, 3], [-168, -132, -161, -127, 3.4]], { c: 0xa6cde4 });
  for (const [px, pz, h] of [[-226, -106, 5], [-206, -106, 5.4], [-224, -86, 4.4], [-205, -84, 4]]) t.crag(px - 4, pz - 3, px + 4, pz + 3, t.high(px - 4, pz - 3, px + 4, pz + 3) + h - 1.4, { c: 0xa6cde4 });
  for (const [px, pz, q, c] of [[-122, -204, 1.2, 0x6fd0ff], [-170, -146, 1, 0x8f8aff], [-206, -158, 1.1, 0x6fffd8]]) { const g = k.h(px, pz); k.prop('crystal', px, g, pz, px, { s: q, c }); k.cylinder(px, pz, g, g + 1.5 * q, 0.5 * q, 'stone'); }
  // Camp of the mammoth hunters: palisade, bones, tents
  const [a, b, c, d] = CAMP, g = k.h((a + c) / 2, (b + d) / 2);
  w.camp([a + 12, b, c, d], 2, [['n', a + 22, a + 26], ['e', b + 12, b + 17], ['s', a + 18, a + 21], ['w', b + 4, d - 4]], 0x7b5a3a);
  for (const [px, pz, col] of [[c - 5, b + 5, 0x8a6a48], [c - 5, d - 5, 0x96683e]]) for (const s of [-1, 1]) k.ramp(s < 0 ? px - 2 : px, g, pz - 2.2, s < 0 ? px : px + 2, g + 2.7, pz + 2.2, s < 0 ? 'x+' : 'x-', 'cloth', col, { side: ['cloth', 0xe8d7b0] });
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const px = c - 13 + s * 1.7, pz = b + 9 + i * 2.2; k.prop('pole', px, g - 0.2, pz, 0, { h: 3 - Math.abs(i - 2) * 0.4, r: 0.13, c: 0xe9e2cf }); k.cylinder(px, pz, g, g + 2.4, 0.15, 'stone'); }
  k.prop('bone', c - 13, g + 0.45, b + 13.4, PI / 2, { s: 3.4, c: 0xe9e2cf }); k.solid(c - 13.8, g, b + 9.6, c - 12.2, g + 1.1, b + 17.2, 'stone'); k.prop('campfire', c - 7, g, d - 11, 0);
  k.sign(c + 0.2, g + 1.5, b + 9, 3, 4.4, 0.8, 'LOVCI MAMUTŮ', '#5b3a1c', '#ffe7a8');
  w.tower(-122, -154, 1, 2, { sign: 'LEDOVÁ HLÍDKA' }); w.log(-104, -126, 9); w.log(-130, -98, 8); w.pile(-100, -224, 5, 1.2, 4.2, 0xa6cde4); for (const [px, pz, l] of [[-90, -190, 9], [-110, -127, 8], [-76, -106, 8]]) barrier(k, t, px, pz, l);
  t.thing('ratrak', -110, -190, 1, [2.9, 2.5, 4.6], 'metal', { c: 0xe0a526 }); k.barrel(-92, -198.6, 0x3b6ea8); k.barrel(-91, -198.8, 0xb03a2e); snowman(k, -96, -186);
}

/** Forests outside of the core: dense in the west and at the edges, thin on the plateau, none on the slope and under the lift. */
function wilderness(k, t, w) {
  const open = (x, z) => (Math.abs(x - slalomX(z)) < 13 && z < 56 && z > -112) || (Math.abs(x - 116) < 6 && z < 24 && z > -106) || river.dist(x, z) < 7.6 || Math.hypot((x - LAKE2.x) / LAKE2.rx, (z - LAKE2.z) / LAKE2.rz) < 1.08 || Math.abs(x - 98) < 6 && z > -76 && z < -4;
  const dense = (x, z) => {
    const e = Math.max(Math.abs(x), Math.abs(z)), grove = Math.sin(x * 0.055 + 1) * Math.cos(z * 0.061) + 0.5 * Math.sin(x * 0.13 + z * 0.1);
    if (e > 240) return 1;
    if (x < -96 && z > -100 && z < 80) return 0.86;                    // the deep forest
    if (z < -150 && x > -110 && x < 100) return 0.05 + 0.28 * smooth(0.5, 0.9, grove); // the plateau
    if (x < -110 && z < -130) return 0.06 + 0.3 * smooth(0.4, 0.9, grove);             // the glacier
    if (z > 95 && Math.abs(x) < 80) return 0.1 + 0.5 * smooth(0.1, 0.7, grove);        // the lake
    return 0.16 + 0.62 * smooth(-0.1, 0.6, grove);
  };
  w.grow(5200, 5.8, 1.9, (x, z) => (!open(x, z) && k.rand() < dense(x, z) ? [k.rand() < 0.93 ? 'fir' : 'bare', k.range(0.85, 1.7)] : null));
  w.grow(420, 5.6, 1.6, (x, z) => (open(x, z) ? null : ['rock', k.range(0.5, 1.7)]));
  w.grow(1500, 4.6, 0.6, (x, z) => (open(x, z) ? null : [k.pick(['dryGrass', 'dryGrass', 'snowBush']), k.range(0.6, 1.2)]), { under: true });
}
