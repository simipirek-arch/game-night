// Město around the square: eight districts between the core (+-80, city.js) and the edge of the map (+-256).
// Roads: ring R1 at +-168, outer ring R2 at +-228 (on the far bank of the river in the east), spokes to the core and links between them.
// North: Staré Město. North-west: sídliště. West: nákupní centrum. South-west: zahrádky and a sledging hill. South: nádraží. South-east: pivovar.
// East: nábřeží with the river at x = 188..214. North-east: zámecký park with a frozen pond.

import { smooth } from './kit.js';

const PI = Math.PI;
const SNOW = { top: ['plain', 0xf4f8ff] };
export const WATER = -1.7;
const BED = -2.7;
const RIVER = [188, 214];
const POND = { x: 118, z: -126, r: 21 };
// [x, z, radius, height]
const HILLS = [[-198, 198, 23, 8.5], [96, -106, 13, 2.6], [146, -146, 12, 3], [-198, -198, 20, 3.6], [-100, 212, 11, 2]];

/** Terrain outside of the core. */
export function outerHeight(x, z) {
  if (x > RIVER[0] - 1 && x < RIVER[1] + 1) return BED * Math.min(smooth(RIVER[0], RIVER[0] + 5, x), smooth(RIVER[1], RIVER[1] - 5, x));
  let h = 0;
  for (const [hx, hz, r, a] of HILLS) { const d = Math.hypot(x - hx, z - hz) / r; if (d < 1) h += a * smooth(1, 0.15, d); }
  // Level ground under the heating plant (-186,-222..-172,-208) and outside its doors
  const pdx = x < -186.5 ? -186.5 - x : x > -170.5 ? x + 170.5 : 0;
  const pdz = z < -222.5 ? -222.5 - z : z > -206.5 ? z + 206.5 : 0;
  const pd = Math.hypot(pdx, pdz);
  if (pd < 6) h *= smooth(0, 6, pd);
  const e = Math.max(-x, x - 13, -z); // the land rises to the edge, except in the south, where the railway runs
  if (e > 240 && !(x > RIVER[0] - 12 && x < RIVER[1] + 12)) h += 3.4 * smooth(240, 256, e);
  return h;
}

export const CONNECT = [[-168, -1, -56, -1], [-168, 60, -60, 60], [60, -16.5, 236, -16.5], [60, 58.5, 168, 58.5], [-4, -228, -4, -60], [52, -168, 52, -60], [-9, 60, -9, 228]];
/** Before the core plants its trees: whatever crosses its rim. */
export function streets(t, k) {
  t.roads([
    [-168, -172, -168, 172, 10], [-172, -168, 172, -168, 10], [168, -172, 168, 172, 10], [-172, 168, 172, 168, 10],                     // R1
    [-228, -232, -228, 232], [-232, -228, 240, -228], [-232, 228, 240, 228], [236, -232, 236, 232],                                     // R2
    ...CONNECT, [-228, -1, -168, -1],
    [168, -120, 236, -120], [168, 110, 236, 110],                                                                                       // bridges
    [-120, -228, -120, -168], [-228, -120, -168, -120], [60, -228, 60, -168], [120, -228, 120, -168],                                   // links of the rings
    [-228, 120, -168, 120], [-120, 168, -120, 228], [60, 168, 60, 228], [120, 168, 120, 228],
    [-122, -168, -122, -72], [-168, -72, -122, -72], [120, -16.5, 120, 58.5], [100, 58.5, 100, 168], [100, 122, 168, 122], [-62, 92, 100, 92], [-62, 92, -62, 168],
  ]);
  t.roads([[-62, -168, -62, -110], [-62, -110, 52, -110]], { c: 0x9c938b, type: 'asphalt', line: false });
  t.roads([[52, -90, 168, -90, 6], [-110, 60, -110, 168, 6], [-168, 112, -110, 112, 6]], { type: 'dirt', c: 0xa8967c, walk: 0, line: false, lamps: 0 });
  // The railway goes on to the west and to the brewery in the east
  for (const [a, b] of [[-248, -80], [80, 160]]) { k.rect(a, 71.2, b, 76.8, 'dirt', { c: 0x86807a }); k.prop('rails', (a + b) / 2, 0, 74, 0, { len: b - a }); k.areas.push([a, 71, b, 77]); }
  // Where they cross, the road is on top
  for (const x of [-228, -168, -110]) k.rect(x - 4, 71, x + 4, 77, 'asphalt');
  k.rect(96, 71, 104, 77, 'asphalt');
}

export function districts(t, k) {
  t.district('stare', 'Staré Město', 0, -168, 98, { x: -88, z: -187, q: 0 });
  t.district('sidliste', 'Sídliště Severka', -126, -146, 98, { x: -187, z: -172, q: 1 });
  t.district('nakup', 'Nákupní centrum', -165, -5, 98, { x: -187, z: -72, q: 1 });
  t.district('zahradky', 'Zahrádky', -165, 162, 100, { x: -187, z: 93, q: 1 });
  t.district('nadrazi', 'Nádraží', 0, 165, 98, { x: -82, z: 187, q: 2 });
  t.district('pivovar', 'Pivovar', 150, 160, 100, { x: 80, z: 187, q: 2 });
  t.district('nabrezi', 'Nábřeží', 172, 8, 98, { x: 98, z: 40, q: 0 });
  t.district('park', 'Zámecký park', 130, -160, 100, { x: 149, z: -72, q: 1 });
  for (const [x, z, q] of [[30, -198, 0], [-198, -144, 0], [-198, 30, 1], [28, 198, 0], [150, 198, 0]]) t.lot('city', x, z, q, 40, 30);
  burrows(t);
  river(t, k);
  oldTown(t, k);
  estate(t, k);
  shopping(t, k);
  gardens(t, k);
  station(t, k);
  brewery(t, k);
  bank(t, k);
  park(t, k);
  t.landmarks('city', (l) => simple(k, l));
  outskirts(t, k);
}

function burrows(t) {
  for (const [x, z, name, q] of [
    [-52, -30.5, 'Hřbitov', 0], [45, 53, 'Městský park', 2], [-46, -134, 'Dvůr U sovy', 0], [35, -139, 'Horní náměstí', 0], [-139, -112, 'Sídliště', 1], [-209, -172, 'Kopeček', 0], [-86, -36, 'Za obchoďákem', 3], [-200, -100, 'Garáže', 0],
    [-135, 96, 'Kompost', 0], [-182, 214, 'Sáňkařský kopec', 1], [34, 128, 'Kolejiště', 0], [-38, 208, 'Skladiště', 0], [139, 145, 'Sladovna', 0], [133, 34, 'Nábřeží', 1], [222, 58, 'Druhý břeh', 1], [84, -142, 'Zámecký park', 0],
  ]) t.burrow(x, z, name, q);
}

/** Bench, lamp and an advertising pillar: something to look at and to hide behind on an empty lot. */
function simple(k, { x, z, i }) {
  k.rect(x - 12, z - 9, x + 12, z + 9, 'stone', { c: 0xa79c92, tex: 'cobble' });
  if (i % 2) { k.prop('gazebo', x, k.h(x, z) - 0.6, z, 0); k.cylinder(x, z, 0, 0.25, 3.2, 'stone'); for (let j = 0; j < 6; j++) k.cylinder(x + Math.cos(j * PI / 3) * 2.8, z + Math.sin(j * PI / 3) * 2.8, 0.25, 2.9, 0.12, 'wood'); k.cylinder(x, z, 2.9, 3.25, 3.4, 'wood'); } else { k.prop('fountain', x, 0, z, 0); k.cylinder(x, z, 0, 0.7, 3, 'stone'); k.cylinder(x, z, 0.7, 2.4, 0.55, 'stone'); }
  for (const [dx, dz, q] of [[-7, 0, 1], [7, 0, 3], [0, -6, 2], [0, 6, 0]]) k.bench(x + dx, z + dz, q);
  for (const [dx, dz] of [[-10, -7], [10, 7]]) k.lamp(x + dx, z + dz, 0);
  k.crate(x - 9, z + 6, 1.2); k.crate(x + 9, z - 6, 1.2);
}

function river(t, k) {
  k.rect(RIVER[0] + 1, -256, RIVER[1] - 1, 256, 'sand', { c: 0x5f7078 });
  for (const [a, b] of [[176, 188], [214, 218]]) k.rect(a, -256, b, 256, 'stone', { c: 0xb0aaa2, tex: 'slabs' });
  // Bridges: a deck on piers, parapets with a gap at both ends
  for (const [z, w, c] of [[-228, 8, 0xb9b7b1], [-120, 8, 0xa9624c], [-16.5, 8, 0xb7aea2], [110, 8, 0x7f8b97], [228, 8, 0xb9b7b1]]) {
    const a = z - w / 2 - 2, b = z + w / 2 + 2;
    k.box(186.4, -0.55, a, 215.6, 0.04, b, 'concrete', 0x9a9a98, { top: ['plain', 0x6d6f75] });
    for (const s of [a, b - 0.4]) k.box(187, 0.04, s, 215, 1.05, s + 0.4, c === 0x7f8b97 ? 'metal' : 'stone', c, SNOW);
    for (const x of [195.2, 205.6]) k.box(x, BED - 0.2, a + 0.6, x + 1.4, -0.55, b - 0.6, 'stone', c);
    for (const x of [190, 201, 212]) for (const s of [a + 0.2, b - 0.2]) { k.prop('lamp2', x, 1.05, s, 0, { c: 0x39423f }); k.cylinder(x, s, 1.05, 5.4, 0.12, 'metal'); }
  }
  // Railing with gaps where one can go down to the water
  for (const x of [187.4, 214.6]) for (let z = -250; z < 244; z += 16) {
    if ([-228, -120, -16.5, 110, 228].some((b) => b > z - 9 && b < z + 21)) continue;
    t.fence(x, z, x, z + 12, 1, 0x39423f, 'iron');
  }
  // Boats and ice floes, stones to hop over
  for (const [x, z, c] of [[193, -60, 0x8a4b38], [208, 30, 0x2f62a3], [194, 150, 0x4d6b57], [207, -170, 0xc8642d]]) { k.prop('rowboat', x, WATER - 0.15, z, 0.2, { c }); k.solid(x - 0.8, WATER - 0.9, z - 2, x + 0.8, WATER + 0.45, z + 2, 'wood'); }
  for (const z of [-84, 70, 186]) for (let i = 0; i < 6; i++) k.rock(192.5 + i * 3.4, z + (i % 2) * 1.6, 1.1, 1.35, BED + 0.4, 0x9aa3ad);
}

function oldTown(t, k) {
  const C = [0xe8b04a, 0x86b7a4, 0xd9775a, 0xf1dca7, 0x9cc0d8, 0xe9c46a, 0xc96f6f, 0xa9c48b];
  // Horní náměstí between the two streets, with arcades on its north and east side
  k.rect(0.5, -157, 47, -114, 'stone', { c: 0xa79c92, tex: 'cobble' });
  for (const [x, n, s] of [[8, 'KNÍŽKY', '#23456b'], [20, 'U ZLATÉHO JEŽKA', '#5a3a22'], [32, 'KLOBOUČNICTVÍ', '#7a2d4e']]) {
    k.box(x, 3.4, -152, x + 12, 9.8, -148, 'house', C[(x >> 2) % 8], { seed: 1, trim: true, ...SNOW });
    for (const px of [x, x + 6, x + 11.4]) k.box(px, 0, -148.6, px + 0.6, 3.4, -148, 'stone', 0xcfc4ae);
    t.shell(x, -158, x + 12, -152, { c: C[(x >> 2) % 8], up: 6.1, roof: 2.6, doors: [['s', x + 5], ['n', x + 7]], inside: 'shop' });
    k.sign(x + 6, 3.95, -147.9, 2, 6, 0.75, n, s);
  }
  // Clock tower in the square: passable below, a stair inside of the arcade to its gallery
  k.box(18, 5, -138, 26, 17, -130, 'church', 0xe9dcc0, { top: ['plain', 0x5b7f74] }); for (const [a, b] of [[18, -138], [24.8, -138], [18, -131.2], [24.8, -131.2]]) k.box(a, 0, b, a + 1.2, 5, b + 1.2, 'stone', 0xcfc4ae);
  k.ramp(18, 17, -138, 26, 21, -134, 'z+', 'roof', 0x5b7f74, { side: ['plaster', 0xe9dcc0] }); k.ramp(18, 17, -134, 26, 21, -130, 'z-', 'roof', 0x5b7f74, { side: ['plaster', 0xe9dcc0] });
  k.prop('clock', 22, 13, -129.95, PI); k.prop('clock', 22, 13, -138.05, 0); k.prop('clock', 17.95, 13, -134, PI / 2); k.prop('clock', 26.05, 13, -134, -PI / 2);
  k.box(16.4, 4.8, -140.5, 27.7, 5, -128.4, 'wood', 0xa87a48, { top: ['plain', 0xc9ced6] });
  k.zigzag(27.7, -139, 0, 2, 2.5, 4.8, 1.5, 'wood', 0xb98d55);
  for (const [x, z, q, c] of [[8, -124, 1, 0xc8372d], [8, -130, 1, 0x2f7d4f], [40, -124, 3, 0xe0a526], [40, -132, 3, 0x2f6db0], [16, -121, 2, 0xc8372d]]) k.stall(x, z, q, c);
  k.garland([18, 6, -130], [2, 5, -116], 1.4); k.garland([26, 6, -130], [46, 5, -116], 1.4); k.garland([18, 6, -138], [2, 5, -148], 1.4);
  for (const [x, z, q] of [[14, -142, 0], [34, -142, 0], [30, -119, 2]]) k.bench(x, z, q);
  // South of the square: a row with passages into the courtyards towards the core
  t.row(2, -102, 'x', [10, 10, 8, 12, 6], 12, { front: 'n', colors: C, passage: 3, signs: [['KAVÁRNA', '#4b2e83'], null, ['OPRAVA BRUSLÍ', '#1f6b45'], null, ['ČAJOVNA', '#8a5a1e']] });
  // West of the main street: two blocks around courtyards, an alley between them
  t.row(-54, -156, 'x', [10, 8, 10, 8, 8], 10, { front: 'n', colors: C.slice(2), passage: 1, signs: [['PEKÁRNA', '#8a5a1e'], null, ['HRAČKÁŘSTVÍ', '#b03a2e'], null, ['KNOFLÍKY', '#23456b']] });
  t.row(-54, -126, 'x', [8, 10, 8, 10, 8], 10, { front: 's', colors: C.slice(4), passage: 3, signs: [['KRÁM U SOVY', '#25522f'], null, ['ŠEVČÍK', '#5a3a22']] });
  t.yard(-54, -146, -10, -126, { h: 1.5, gaps: [['w', -139, -133], ['e', -139, -133]] });
  k.crate(-50, -143, 1.3); k.crate(-48.6, -143.3, 0.9); k.dumpster(-41, -128, 0, 0x2f7d4f); k.crate(-24, -129, 1.2); k.barrel(-14, -144, 0x7a4a2a); k.barrel(-14, -143, 0x7a4a2a); k.box(-34, 0, -140, -28, 2.6, -136, 'wood', 0x9a6f45, SNOW); k.bench(-20, -141, 0);
  // Row towards the core with an arch over the lane
  t.row(-56, -102, 'x', [12, 8, 12, 14], 12, { front: 'n', colors: C.slice(1), passage: 1, up: [6.2, 3], signs: [['PAPÍRNICTVÍ', '#23456b'], null, ['MUZEUM KNOFLÍKŮ', '#5a1f1f']] });
  // North of the ring: town wall with gates, houses inside
  for (const [a, b] of [[-58, -42], [-32, -12], [4, 10], [50, 54]]) k.box(a, 0, -180, b, 4.6, -178, 'stone', 0xb0a48f, SNOW);
  k.cylinder(-37, -176, 0, 0.1, 2.6, 'stone');
  t.shell(-58, -200, -42, -188, { c: 0xd9b98a, up: 3, roof: 3.4, doors: [['s', -50], ['n', -47], ['e', -193]], inside: 'pub', sign: ['s', 'NA HRADBÁCH', '#3b2a1a', '#ffd86b'] });
  t.shell(-34, -204, -14, -190, { c: 0xb8a58c, h: 4, doors: [['s', -25, 4], ['n', -21], ['w', -197]], inside: 'hall', stairs: 'e', sign: ['s', 'STARÁ TRŽNICE', '#25522f'] });
  k.house(-56, -220, -44, -210, 6.4, 3, 'x', 0x86b7a4); k.house(-32, -220, -20, -212, 6.4, 3, 'x', 0xe9c46a, { roofC: 0x9b4a35 }); k.car(-38, -214, 0, 0x2f62a3); k.car(-14, -214, 0, 0xd8a12a);
  // Chapel in the corner by the park
  k.house(68, -206, 76, -190, 6, 4.4, 'z', 0xefe3c8, { mat: 'church', roofC: 0x5b7f74 }); k.prop('cross', 72, 10.4, -190.4, 0);
  t.yard(66, -214, 81, -184, { style: 'iron', h: 1.5, gaps: [['s', 70, 76], ['n', 69, 75], ['w', -201, -197]] });
  for (let i = 0; i < 6; i++) k.box(78.4, 0, -210 + i * 4, 79.3, 1, -209.7 + i * 4, 'stone', 0x9a9a9a, SNOW);
  k.scatter(10, [-56, -146, -12, -128], (x, z) => k.free(x, z, 1.6), (x, z) => k.tree('bare', x, z, k.range(0.8, 1.1)));
}

function estate(t, k) {
  const C = [0xe7cf9d, 0x9fc3cf, 0xd9a58c, 0xb8c79a];
  const block = (x0, z0, x1, z1, floors, i, o = {}) => t.shell(x0, z0, x1, z1, { c: C[i % 4], up: floors * 2.8, upMat: 'panel', inside: 'flat', ...o });
  block(-158, -158, -146, -126, 4, 0, { doors: [['e', -151], ['e', -133], ['w', -141]], stairs: 'e' });
  block(-140, -158, -130, -128, 6, 1, { doors: [['w', -149], ['w', -135], ['e', -143]] });
  block(-158, -104, -146, -82, 5, 2, { doors: [['e', -97], ['e', -87], ['w', -93]] });
  k.sign(-145.94, 14, -141, 3, 3.6, 1.4, 'BLOK 12', '#ffffff', '#b03a2e'); k.sign(-145.94, 12, -93, 3, 3.6, 1.4, 'BLOK 13', '#ffffff', '#2f6db0');
  // Two long blocks east of the street with a passage between them
  block(-112, -158, -102, -124, 7, 3, { doors: [['w', -149], ['w', -133], ['e', -141]] });
  block(-112, -116, -102, -84, 4, 0, { doors: [['w', -107], ['w', -93], ['e', -99]], stairs: 'e' });
  // Playground and pergola between them
  k.rect(-96, -150, -84, -128, 'sand', { c: 0xcbb894 });
  k.prop('slide', -92, 0, -145, 0); k.box(-92.9, 0, -146.5, -91.1, 1.5, -145, 'wood', 0xc8372d); k.ramp(-92.5, 0, -145, -91.5, 1.5, -141.9, 'z-', 'metal', 0xe0a526);
  k.prop('swing', -90, 0, -134, 0); for (const x of [-92, -88]) k.cylinder(x, -134, 0, 2.3, 0.08, 'metal');
  k.prop('snowman', -86, 0, -148, 0.5); k.cylinder(-86, -148, 0, 1.7, 0.5, 'snow');
  t.yard(-98, -152, -82, -126, { style: 'fence', h: 1, gaps: [['w', -142, -136], ['s', -92, -88], ['n', -92, -88]] });
  t.shell(-98, -112, -84, -98, { c: 0xd8d4cc, doors: [['n', -91], ['s', -91], ['w', -105]], inside: 'shop', sign: ['n', 'SAMOOBSLUHA', '#1f6b2e', '#ffffff'], stairs: 'e' });
  // Courtyard of the west blocks
  k.rect(-145, -124, -129, -106, 'asphalt', { c: 0x77787c }); for (const [x, z, c] of [[-142, -120, 0xb7372f], [-139, -120, 0xd9d9d9], [-133, -120, 0x2f6b4d]]) k.car(x, z, 0, c);
  k.dumpster(-131, -108, 1, 0x2f7d4f); k.dumpster(-131, -105, 1, 0xe0a526); for (const [x, z, q] of [[-143, -152, 1], [-143, -138, 1]]) k.bench(x, z, q);
  // Garages: two rows and a yard between them
  for (const [z, d] of [[-114, 1], [-94, 0]]) {
    k.box(-218, 0, z, -180, 2.7, z + 6, 'plaster', 0xc9c2b6, SNOW);
    for (let i = 0; i < 11; i++) k.prop('gate', -216.2 + i * 3.4, 0, d ? z + 6.04 : z - 0.04, d ? PI : 0, { w: 2.7, h: 2.2, c: [0x5a7d9a, 0x8a4b38, 0x4d6b57, 0x9c8a5a][i % 4] });
  }
  k.rect(-222, -108, -176, -94, 'asphalt', { c: 0x77787c }); k.car(-210, -101, 1, 0x8c5a9e); k.crate(-190, -106, 1.2); k.ramp(-186, 0, -98, -180, 2.7, -94.4, 'x+', 'wood', 0xa87a48); k.box(-180, 0, -98, -177, 2.7, -94, 'crate', 0xc9935a, SNOW);
  // School at the foot of the hill
  t.shell(-160, -218, -132, -200, { h: 4, c: 0xe9cf8a, up: 3.4, doors: [['s', -147, 3], ['n', -151], ['e', -209], ['w', -207]], inside: 'hall', stairs: 'n', sign: ['s', 'ZÁKLADNÍ ŠKOLA', '#23456b'] });
  k.rect(-164, -198, -128, -176, 'asphalt', { c: 0x8a5f55 }); for (const x of [-160, -132]) { k.prop('goal', x, 0, -187, x < -140 ? PI / 2 : -PI / 2, {}); k.box(x - 0.5, 0, -188.2, x + 0.5, 1.2, -186, 'plain', 0xd8dde4, { noCol: false, tag: 'metal' }); }
  k.bench(-146, -177.6, 0); k.bench(-150, -196.6, 2); k.crate(-134, -196, 1.3);
  // Heating plant with its chimney
  t.shell(-186, -222, -172, -208, { h: 5, c: 0xa9624c, mat: 'brick', doors: [['s', -179, 3], ['e', -215]], inside: 'store' });
  k.cylinder(-190, -215, 0, 26, 1.3, 'stone'); k.prop('pole', -190, 0, -215, 0, { h: 26, r: 1.3, c: 0xb87058 });
  k.box(-216, 0, -184, -208, 1.2, -180, 'concrete', 0xb5b5b5, SNOW); k.scatter(26, [-222, -212, -176, -176], (x, z) => k.free(x, z, 1.7), (x, z) => k.tree(k.pick(['bare', 'fir']), x, z, k.range(0.9, 1.3)));
  t.wood([-129, -224, -122, -176], 10); t.wood([-160, -124, -128, -80], 14, { kinds: ['bare', 'bare', 'fir'] });
}

function shopping(t, k) {
  // Kaufhaus: a big hall with three entrances, racks inside and a car park on its roof, up a ramp the truck can take
  t.shell(-156, -62, -108, -14, { h: 5.4, c: 0xe9ebe6, doors: [['s', -141, 5], ['s', -121, 5], ['e', -39, 4], ['w', -45, 4], ['n', -131, 3]], inside: 'hall', windows: false, rim: 'nsw', sign: ['s', 'KVÁKO CENTRUM', '#b03a2e', '#ffffff'] });
  k.box(-108.25, 5.7, -56, -108, 6.1, -14.25, 'plaster', 0xe9ebe6, SNOW);
  k.ramp(-106, 0, -56, -100, 5.7, -34, 'z-', 'concrete', 0xb5b5b5); k.box(-108, 0, -66, -100, 5.7, -56, 'concrete', 0xb5b5b5, { top: ['plain', 0x8a8d92] });
  k.box(-100.4, 5.7, -65.6, -100, 6.7, -56, 'concrete', 0xb5b5b5); k.box(-108, 5.7, -66.4, -100, 6.7, -66, 'concrete', 0xb5b5b5);
  for (const [x, z, q, c] of [[-150, -52, 0, 0xb7372f], [-144, -52, 0, 0x2f62a3], [-132, -30, 0, 0xd9d9d9], [-126, -30, 2, 0x4a4f57]]) { k.prop('car', x, 5.7, z, q * PI / 2, { c }); k.local(x, z, q, -0.88, 5.7, -2.05, 0.88, 6.56, 2.05, 'metal'); }
  k.box(-140, 5.7, -44, -134, 8.3, -38, 'plaster', 0xd8d4cc, SNOW); k.box(-118, 5.7, -56, -114, 7.1, -50, 'metal', 0xb9c0c8, SNOW);
  t.stairs(-156, -62, -108, -14, 'w', 5.7);
  k.sign(-107.9, 4.4, -26, 3, 8, 1.4, 'PARKOVIŠTĚ NA STŘEŠE', '#23456b', '#ffffff');
  // Car park with rows of cars, trolleys and a snack bar
  k.rect(-158, 8, -90, 52, 'asphalt', { c: 0x6f7177 });
  const P = [0xb7372f, 0x2f62a3, 0xd9d9d9, 0x2f6b4d, 0xd8a12a, 0x4a4f57, 0x8c5a9e];
  for (let r = 0; r < 3; r++) for (let i = 0; i < 20; i++) { const x = -154 + i * 3, z = 14 + r * 14; k.mark(x - 1.56, z - 2.4, x - 1.44, z + 2.4); if ((i * 7 + r * 5) % 11 < 4 && i % 7 !== 3 && !(r === 2 && x > -108)) k.car(x, z, (i + r) % 2 * 2, P[(i + r * 3) % 7], (i + r) % 9 === 4); }
  for (const x of [-144, -114]) for (const z of [21, 35]) k.lamp(x, z, 0);
  t.shell(-104, 40, -92, 50, { c: 0xe0a526, doors: [['w', 45], ['n', -97], ['s', -99]], inside: 'pub', sign: ['w', 'BUFET NA CESTĚ', '#8c1d18'] });
  k.sign(-88, 6.4, 6.4, 0, 9, 3, 'KVÁKO: VŠE PRO LES I DŮM', '#a32020', '#fff4d8', { thick: 0.3, border: true }); k.solid(-92.5, 4.9, 6.2, -83.5, 7.9, 6.6, 'wood'); for (const x of [-91, -85]) { k.prop('pole', x, 0, 6.6, 0, { h: 7.6, r: 0.14, c: 0x59616b }); k.cylinder(x, 6.6, 0, 7.6, 0.14, 'metal'); }
  // Deliveries between the hall and the core
  for (const [x, z, q, c] of [[-92, -56, 0, 0x2f6db0], [-88, -56, 0, 0xc8642d], [-90, -24, 1, 0xb03a2e]]) k.container(x, z, q, c); k.container(-90, -56, 0, 0x2f7d4f, 2.6);
  k.crate(-94, -40, 1.3); k.crate(-92.6, -40.2, 0.9); k.dumpster(-86, -30, 1, 0x2f7d4f); k.crate(-86, -44, 1.2);
  // Petrol station west of the ring
  k.rect(-222, -58, -176, -10, 'asphalt', { c: 0x77787c });
  k.box(-206, 4.4, -40, -190, 5, -24, 'metal', 0xd8dde4, SNOW); for (const x of [-204, -192.6]) for (const z of [-38, -26.6]) k.box(x, 0, z, x + 0.6, 4.4, z + 0.6, 'metal', 0xc8372d);
  for (const z of [-36, -29]) { k.box(-199, 0, z, -197, 0.2, z + 3, 'concrete', 0xb5b5b5); k.box(-198.4, 0.2, z + 0.6, -197.6, 1.8, z + 2.4, 'metal', 0xc8372d, SNOW); }
  t.shell(-220, -40, -210, -26, { c: 0xf0e6da, doors: [['e', -33], ['n', -215], ['s', -215]], inside: 'shop', sign: ['e', 'BENZÍN A PÁRKY', '#1f6b2e', '#ffffff'], stairs: 'w' });
  k.car(-194, -33, 0, 0x2f6b4d); k.car(-186, -16, 1, 0xd9d9d9, true); k.box(-214, 0, -18, -206, 2.8, -12, 'plaster', 0xc9c2b6, SNOW); k.barrel(-205, -15, 0xb03a2e); k.barrel(-204, -14.4, 0x3b6ea8);
  // Furniture store south of the lots
  t.shell(-218, 56, -180, 68, { h: 5, c: 0x2f62a3, mat: 'metal', windows: false, doors: [['n', -199, 5], ['s', -209, 3], ['e', 61, 3]], inside: 'hall', stairs: 'n', sign: ['n', 'NÁBYTEK PAŘEZ', '#e0a526', '#1c1c1c'] });
}

function gardens(t, k) {
  // Allotments: small huts one can enter, hedges and beds. Lanes between them.
  const C = [0x8fae7a, 0xc98d5a, 0x7a9cb5, 0xc6b15a, 0xb07a6a];
  let i = 0;
  for (const [x, z] of [[-158, 84], [-140, 84], [-158, 122], [-140, 122], [-158, 144], [-140, 144], [-102, 84], [-102, 104], [-102, 124], [-102, 146]]) {
    const c = C[i % 5], hut = i % 2 ? [x + 2, z + 2, x + 8, z + 8] : [x + 6, z + 4, x + 12, z + 10];
    t.shell(...hut, { h: 2.7, c, mat: 'wood', roof: 1.8, roofC: 0x6d5a4c, doors: [[i % 2 ? 'e' : 'w', hut[1] + 3], ['s', hut[0] + 3]], windows: false, inside: 'store' });
    t.yard(x, z, x + 14, z + 16, { style: i % 3 ? 'fence' : 'hedge', h: i % 3 ? 1.1 : 1.5, gaps: [['n', x + 5, x + 9], ['s', x + 5, x + 9], [i % 2 ? 'e' : 'w', z + 9, z + 13]] });
    for (let b = 0; b < 2; b++) k.box(x + 1.4 + b * 6.4, 0, z + 12.6, x + 5 + b * 6.4, 0.35, z + 14.4, 'wood', 0x7b5230, { top: ['plain', 0xe8edf5] });
    k.barrel(x + 12.8, z + 1.4, 0x3b6ea8); i++;
  }
  k.crate(-122, 90, 1.2); k.crate(-119, 128, 1.3); t.field(-86, 84, -72, 118); t.field(-86, 124, -72, 158);
  // Farm with a barn at the outer ring
  t.shell(-222, 126, -204, 150, { h: 5, c: 0x9a5a42, mat: 'wood', roof: 4.4, ridge: 'z', roofC: 0x6d5a4c, windows: false, doors: [['e', 139, 5], ['w', 131], ['s', -213, 4]], inside: 'hall' });
  t.shell(-198, 128, -182, 140, { c: 0xe3c890, up: 3, roof: 3, doors: [['w', 135], ['s', -189], ['e', 133]], inside: 'flat', sign: ['s', 'STATEK U ZAJÍCE', '#5a3a22'] });
  t.yard(-222, 124, -176, 164, { style: 'fence', h: 1.2, gaps: [['e', 142, 150], ['w', 152, 158], ['s', -200, -194], ['n', -190, -184]] });
  k.box(-196, 0, 154, -190, 1.5, 158, 'crate', 0xd8b765, { tag: 'wood', ...SNOW }); k.box(-195, 1.5, 154.6, -191, 2.9, 157.4, 'crate', 0xd8b765, { tag: 'wood', ...SNOW }); k.crate(-186, 148, 1.2); k.barrel(-201, 146, 0x7a4a2a);
  // Sledging hill: a warm hut at its foot, a jump for the truck on the slope
  t.shell(-176, 178, -164, 188, { c: 0x9a6f45, mat: 'wood', roof: 3, roofC: 0x6d5a4c, doors: [['s', -169], ['w', 183]], inside: 'pub', sign: ['n', 'BOUDA POD KOPCEM', '#25522f'] });
  k.prop('gazebo', -198, k.h(-198, 198) - 0.6, 198, 0); { const y = k.h(-198, 198); k.cylinder(-198, 198, y - 0.6, y + 0.25, 3.2, 'stone'); for (let j = 0; j < 6; j++) k.cylinder(-198 + Math.cos(j * PI / 3) * 2.8, 198 + Math.sin(j * PI / 3) * 2.8, y + 0.25, y + 2.9, 0.12, 'wood'); k.cylinder(-198, 198, y + 2.9, y + 3.25, 3.4, 'wood'); }
  k.ramp(-150, 0, 192, -146, 1.8, 198, 'z-', 'wood', 0xa87a48); k.box(-150, 0, 189, -146, 1.8, 192, 'crate', 0xc9935a, SNOW); k.prop('snowman', -160, 0, 200, 1); k.cylinder(-160, 200, 0, 1.7, 0.5, 'snow');
  for (const [x, z] of [[-140, 206], [-134, 186], [-158, 212]]) k.box(x - 1.4, 0, z - 0.5, x + 1.4, 1.1, z + 0.5, 'snow', 0xf4f8ff, { tag: 'snow' });
  t.wood([-223, 176, -128, 223], 60, { clear: (x, z) => Math.hypot(x + 198, z - 198) > 16 && !(x > -156 && x < -140) }); t.wood([-223, 82, -205, 114], 14);
  t.wood([-112, 176, -96, 223], 14); t.wood([-160, 82, -92, 163], 22, { kinds: ['bare'], gap: 1.8 });
}

function station(t, k) {
  // Station building with a hall to walk through, right at the main street
  t.shell(4, 98, 50, 112, { h: 5, c: 0xd9b26a, up: 3.4, roof: 3.6, ridge: 'x', doors: [['n', 27, 4], ['s', 27, 4], ['s', 13], ['w', 105], ['e', 105]], inside: 'hall', sign: ['n', 'HLAVNÍ NÁDRAŽÍ', '#23456b'] });
  k.prop('clock', 27, 8, 97.9, 0);
  // Tracks and platforms
  for (const [i, z] of [118, 126, 138, 146, 154].entries()) { k.rect(-56, z - 2, 96, z + 2, 'dirt', { c: 0x86807a }); k.prop('rails', 20, 0, z, 0, { len: 152 }); void i; }
  for (const [a, b] of [[-54, -14], [-3, 60]]) {
    k.box(a, 0, 121, b, 0.42, 123.4, 'concrete', 0xb5b5b5, { top: ['plain', 0xd3d8df] });
    for (let x = a + 3; x < b - 2; x += 9) k.box(x, 0.42, 122, x + 0.4, 3.6, 122.4, 'metal', 0x39423f);
    k.box(a, 3.6, 120.4, b, 3.85, 124, 'metal', 0x5b7f74, SNOW);
    for (let x = a + 7; x < b - 4; x += 18) k.box(x, 0.42, 121.9, x + 1.8, 0.9, 122.5, 'wood', 0xa87a48);
  }
  const W = [0x8a4b38, 0x4d6b57, 0x5c6670, 0x9c7a3a];
  [[-46, 126], [-34, 126], [12, 126], [24, 126], [70, 126], [-40, 138], [4, 138], [16, 138], [46, 138], [58, 138], [-48, 146], [-22, 146], [30, 146], [74, 146], [-36, 154], [-24, 154], [12, 154], [46, 154], [82, 154], [82, 118]].forEach(([x, z], i) => k.wagon(x, z, 1, W[i % 4]));
  // Footbridge over the tracks
  k.box(62, 5, 114, 64.4, 5.25, 158, 'metal', 0x7f8b97, SNOW); for (const [x, a, b] of [[62, 114, 147.4], [62, 149, 158], [64.3, 114, 123], [64.3, 124.6, 158]]) k.box(x, 5.25, a, x + 0.1, 6.2, b, 'metal', 0x7f8b97);
  k.zigzag(64.5, 114, 0, 1, 5.25, 9, 1.6, 'metal', 0x7f8b97); k.box(64.4, 5, 123, 66.2, 5.25, 124.6, 'metal', 0x7f8b97); k.zigzag(61.9, 158, 2, 1, 5.25, 9, 1.6, 'metal', 0x7f8b97); k.box(60.2, 5, 147.4, 62, 5.25, 149, 'metal', 0x7f8b97);
  for (const z of [114.2, 134, 150, 157.4]) k.box(62.9, 0, z, 63.5, 5, z + 0.6, 'metal', 0x59616b);
  // Roundhouse and signal box west of the street
  t.shell(-54, 98, -18, 114, { h: 6, c: 0xa9624c, mat: 'brick', doors: [['e', 107, 5], ['w', 105, 5], ['s', -35, 5], ['n', -45, 3]], inside: 'store', stairs: 's', sign: ['n', 'DEPO', '#1c1c1c', '#f0b429'] });
  k.wagon(-36, 106, 1, 0x4a4f57); k.box(-28, 0, 131, -22, 5, 135, 'brick', 0xc27a5c, SNOW); k.box(-29, 5, 130, -21, 7.6, 136, 'plaster', 0xe9dcc0, SNOW);
  // Goods yard south of the ring: warehouses, containers, a crane
  for (const [x, c, q] of [[-56, 0x8a6f52, 'e'], [-30, 0x5a7d9a, 'w']]) t.shell(x, 180, x + 14, 220, { h: 5, c, mat: 'brick', windows: false, roof: 2.4, ridge: 'z', roofC: 0x6a6f76, doors: [['n', x + 7, 5], ['s', x + 7, 5], [q, 199, 5], [q === 'e' ? 'w' : 'e', 209]], inside: 'hall' });
  const B = [0x2f6db0, 0xc8642d, 0xb03a2e, 0x2f7d4f, 0xe0a526];
  [[72, 208, 1], [87, 216, 1], [98, 184, 0], [104, 184, 0], [98, 206, 0], [110, 214, 1], [108, 196, 1]].forEach(([x, z, q], i) => { k.container(x, z, q, B[i % 5]); if (i % 3 === 0) k.container(x, z, q, B[(i + 2) % 5], 2.6); });
  k.prop('crane', 90, 0, 206, 0, { h: 20 }); k.box(89, 0, 205, 91, 1, 207, 'concrete', 0xb9b7b1, SNOW); for (const a of [-0.45, 0.45]) for (const b of [-0.45, 0.45]) k.solid(90 + a - 0.07, 1, 206 + b - 0.07, 90 + a + 0.07, 20, 206 + b + 0.07, 'metal');
  k.crate(-38, 186, 1.3); k.crate(-38, 214, 1.2); k.crate(-36.6, 214, 0.9); k.barrel(-40, 204, 0x7a4a2a); k.crate(84, 200, 1.3); k.crate(104, 204, 1.2);
  t.wood([-54, 158, 96, 162], 8, { kinds: ['bare'] });
}

function brewery(t, k) {
  const B = 0xa9624c;
  // Brew house: a tall hall with vats, the malt house next to it with a stair to the roof, a bridge between both roofs
  t.shell(108, 128, 134, 146, { h: 6, c: B, mat: 'brick', up: 4, doors: [['n', 121, 5], ['s', 115, 3], ['e', 137, 3], ['w', 139]], inside: 'empty', sign: ['n', 'PIVOVAR U TŘÍ BOBRŮ', '#1f4d2e', '#ffd86b'] });
  for (const [x, z] of [[114, 134], [114, 141], [128, 134], [128, 141]]) { k.prop('pole', x, 0, z, 0, { h: 3.6, r: 1.7, c: 0xc87f3a }); k.cylinder(x, z, 0, 3.6, 1.7, 'metal'); }
  t.shell(144, 128, 160, 158, { h: 4, c: 0xc27a5c, mat: 'brick', up: 5.7, doors: [['w', 141, 4], ['e', 135], ['s', 151, 3], ['n', 151]], inside: 'hall', stairs: 'e' });
  k.box(134, 9.7, 134, 144, 10, 137, 'metal', 0x7f8b97, SNOW);
  k.cylinder(104.5, 156, 0, 30, 1.5, 'stone'); k.prop('pole', 104.5, 0, 156, 0, { h: 30, r: 1.5, c: 0xb5674f });
  for (const [x, z] of [[112, 154], [118, 154], [124, 154]]) { k.prop('pole', x, 0, z, 0, { h: 9, r: 2.2, c: 0xc9ced4 }); k.cylinder(x, z, 0, 9, 2.2, 'metal'); }
  // Yard with crates, barrels, a loading ramp
  k.rect(104.5, 126.5, 162, 162, 'stone', { c: 0x8f8a86, tex: 'cobble' });
  k.box(134.5, 0, 149, 141, 1.1, 157, 'concrete', 0xb5b5b5, SNOW); k.ramp(131, 0, 150, 134.5, 1.1, 156, 'x+', 'concrete', 0xb5b5b5);
  for (const [x, z] of [[137, 151], [138, 151.2], [139, 151], [137.5, 152]]) { k.prop('barrel', x, 1.1, z, 0, { c: 0x7a4a2a }); k.cylinder(x, z, 1.1, 2.05, 0.32, 'wood'); }
  k.crate(138, 128.6, 1.4); k.crate(139.6, 128.6, 1); k.crate(130, 149, 1.2); k.car(140, 140, 0, 0xd9d9d9, true);
  // North part: sidings with halls up to the railway
  t.shell(108, 96, 132, 112, { h: 5, c: 0x5c6670, mat: 'metal', windows: false, doors: [['n', 119, 5], ['s', 119, 5], ['w', 105], ['e', 103, 3]], inside: 'hall', stairs: 'n', sign: ['s', 'SKLAD SUDŮ', '#1c1c1c', '#f0b429'] });
  t.shell(140, 94, 160, 112, { h: 4, c: B, mat: 'brick', roof: 3, roofC: 0x6a6f76, doors: [['w', 103, 4], ['s', 151, 4], ['e', 101]], inside: 'store' });
  for (const [x, c] of [[112, 0x8a4b38], [126, 0x5c6670], [148, 0x9c7a3a]]) k.wagon(x, 74, 1, c);
  k.container(136, 84, 1, 0x2f6db0); k.container(112, 84, 1, 0xc8642d); k.crate(124, 84, 1.3); k.crate(152, 84, 1.2); k.dumpster(158, 86, 0, 0x2f7d4f);
  // South: hop poles and workers' houses
  for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) { const x = 172 + i * 3, z = 184 + j * 9; k.prop('pole', x, 0, z, 0, { h: 6, r: 0.1, c: 0x7b5230 }); k.cylinder(x, z, 0, 6, 0.1, 'wood'); }
  t.shell(68, 212, 80, 222, { c: 0xe9c46a, up: 3, roof: 3, doors: [['n', 73], ['s', 75], ['e', 217]], inside: 'flat' });
}

function bank(t, k) {
  const C = [0xe8b04a, 0x9cc0d8, 0xd9775a, 0xf1dca7, 0x86b7a4];
  // Tenement rows along the quay road and between the two spokes
  t.row(144, -6, 'z', [10, 8, 10, 8, 12], 12, { front: 'e', colors: C, passage: 1, up: [6.2, 9.3], signs: [['KAVÁRNA U ŘEKY', '#4b2e83'], null, ['LODNÍ POTŘEBY', '#23456b'], null, ['PŮJČOVNA BRUSLÍ', '#1f6b45']] });
  t.row(130, -52, 'x', [10, 8, 12], 12, { front: 's', colors: C.slice(2), passage: 1, up: [6.2, 3], signs: [['GALERIE', '#5a1f1f'], null, ['CUKRÁRNA', '#7a2d4e']] });
  t.shell(84, -56, 108, -36, { h: 4.4, c: 0xc9d2d8, up: 3.4, doors: [['s', 97, 4], ['w', -45], ['e', -47], ['n', 91]], inside: 'hall', stairs: 'n', sign: ['s', 'PLAVECKÁ HALA', '#2f6db0', '#ffffff'] });
  k.rect(84, -34, 112, -24, 'asphalt', { c: 0x77787c }); for (const [x, c] of [[88, 0xb7372f], [94, 0x2f62a3], [106, 0xd8a12a]]) k.car(x, -30, 0, c);
  // Small harbour square with an ice rink
  k.rect(130, 10, 142, 46, 'stone', { c: 0xb9d6e4 }); t.yard(130, 8, 142, 28, { h: 1, style: 'wall', c: 0xe9edf2, gaps: [['w', 16, 20], ['e', 16, 20], ['s', 134, 138]] });
  k.stall(133, 47, 0, 0xc8372d); k.stall(139, 47, 0, 0x2f7d4f); k.garland([130, 4, 8], [142, 4, 28], 0.8);
  t.shell(84, -8, 108, 8, { c: 0xb8c79a, up: 6.2, roof: 3.2, ridge: 'x', doors: [['n', 95], ['s', 97], ['w', 1], ['e', -1]], inside: 'pub', sign: ['n', 'HOTEL MODRÁ VOLAVKA', '#23456b'] });
  k.crate(88, 14, 1.3); k.crate(110, 12, 1.2); k.dumpster(86, 10.6, 1, 0x2f6db0); k.bench(112, 2, 3);
  // Promenade: benches, lamps, kiosks and moored cargo as cover
  for (let z = -206; z < 210; z += 26) { if ([-228, -120, -16.5, 110, 228].every((b) => Math.abs(b - z) > 11)) { k.bench(184, z, 3); k.lamp(184.8, z + 8, 3); } }
  for (const [z, s] of [[-48, 'LANGOŠE'], [44, 'SVAŘÁK'], [146, 'LÍSTKY NA LOĎ'], [-160, 'KAŠTANY']]) { k.house(178, z, 182, z + 4, 2.8, 0, 'x', 0xd8c06a, { mat: 'plaster' }); k.sign(177.9, 2.3, z + 2, 1, 3.4, 0.7, s, '#25522f'); }
  for (const [x, z, s] of [[181, -76, 1.3], [180, 14, 1.2], [181, 82, 1.3], [180, 182, 1.2], [180, -190, 1.3]]) { k.crate(x, z, s); k.barrel(x + 1.6, z + 0.6, 0x3b6ea8); }
  // Far bank: warehouses and houses under the hillside, with gardens in front
  const F = [[-214, 10], [-188, 12], [-160, 14], [-102, 12], [-76, 14], [-48, 10], [4, 14], [34, 10], [76, 14], [126, 12], [154, 14], [186, 12]];
  F.forEach(([z, w], i) => (i % 2 ? k.house(243, z, 252, z + w, 6.4, 3.2, 'z', C[i % 5], { roofC: i % 4 === 1 ? 0x9b4a35 : 0xb0583c }) : t.shell(242, z, 252, z + w, { c: C[i % 5], up: 3, roof: 3, ridge: 'z', roofC: 0x9b4a35, doors: [['w', z + 5], ['s', 247], ['n', 247]], inside: ['flat', 'store', 'shop'][(i >> 1) % 3], y: 0 })));
  for (const [z, c] of [[-196, 0x2f6db0], [-80, 0xc8642d], [66, 0xb03a2e], [140, 0x2f7d4f]]) k.container(224, z, 0, c);
  for (const [z, s] of [[-176, 1.3], [-60, 1.2], [20, 1.3], [90, 1.2], [160, 1.3]]) k.crate(222, z, s);
  t.shell(220, -48, 230, -30, { h: 4, c: 0x8a6f52, mat: 'brick', doors: [['e', -39, 4], ['w', -43], ['s', 225]], inside: 'store', stairs: 'n', sign: ['e', 'LODĚNICE', '#23456b'] });
}

function park(t, k) {
  // Frozen pond with an island, a boathouse and reeds
  k.circle(POND.x, POND.z, POND.r, 'stone', { c: 0xb4d3e3, soft: 0.5 });
  k.rock(POND.x + 3, POND.z - 2, 2.6, 0.9, 0, 0x8f959f); k.rock(POND.x + 5.6, POND.z, 1.5, 1.6, 0, 0x8f959f); k.areas.push([POND.x - 17, POND.z - 17, POND.x + 17, POND.z + 17]);
  t.shell(92, -132, 100, -122, { h: 2.9, c: 0x9a6f45, mat: 'wood', roof: 2, roofC: 0x6d5a4c, doors: [['e', -127], ['w', -127]], inside: 'store', sign: ['e', 'LODIČKY', '#23456b'] });
  k.box(100, 0, -128.4, 104, 0.3, -125.6, 'wood', 0xa87a48);
  // Château: a hall to walk through between two wings, terrace in front of it
  t.shell(82, -218, 98, -206, { c: 0xf3e2b3, up: 6.2, roof: 3.4, ridge: 'x', roofC: 0x8f4632, doors: [['s', 89], ['e', -211]], inside: 'flat' });
  t.shell(98, -220, 112, -204, { h: 5, c: 0xf0d9a0, up: 6.2, roof: 4, ridge: 'x', roofC: 0x5b7f74, doors: [['s', 105, 4], ['n', 105, 3]], inside: 'empty', sign: ['s', 'ZÁMEK', '#5a1f1f', '#ffe7a8'] });
  k.ramp(100, 0, -204, 110, 0.4, -202, 'z-', 'stone', 0xcfc4ae); t.shell(130, -218, 158, -204, { h: 4, c: 0xf3e2b3, up: 3.4, roof: 3.4, ridge: 'x', roofC: 0x8f4632, doors: [['s', 143, 4], ['w', -211], ['n', 149]], inside: 'hall', stairs: 'e', sign: ['s', 'ORANŽERIE', '#1f6b45'] });
  // Clipped hedges in front of the château: a small maze that never closes
  for (const [a, b, c, d] of [[92, -196, 102, -195], [106, -196, 114, -195], [92, -190, 93, -178], [98, -190, 114, -189], [98, -184, 104, -183], [108, -184, 114, -183], [130, -198, 131, -182], [136, -192, 150, -191], [136, -186, 137, -178], [144, -184, 158, -183], [156, -198, 157, -190]]) t.hedge(a, b, c, d, 1.9);
  // Paths, bandstand on the hill, statues
  t.lane([[76, -160], [92, -148], [96, -120], [110, -100], [134, -100], [146, -118], [142, -146], [120, -154], [92, -148]], 4, 'dirt', { c: 0xa8967c, soft: 0.5 }); t.lane([[146, -118], [160, -130]], 3.4, 'dirt', { c: 0xa8967c, soft: 0.5 });
  const y = k.h(146, -146); k.prop('gazebo', 146, y - 0.6, -146, 0); k.cylinder(146, -146, y - 0.6, y + 0.25, 3.2, 'stone'); for (let i = 0; i < 6; i++) k.cylinder(146 + Math.cos(i * PI / 3) * 2.8, -146 + Math.sin(i * PI / 3) * 2.8, y + 0.25, y + 2.9, 0.12, 'wood'); k.cylinder(146, -146, y + 2.9, y + 3.25, 3.4, 'wood');
  for (const [x, z] of [[76, -128], [152, -104], [132, -158], [104, -96]]) { k.box(x - 0.8, 0, z - 0.8, x + 0.8, 1.2, z + 0.8, 'stone', 0xb9b3a8, SNOW); k.box(x - 0.4, 1.2, z - 0.4, x + 0.4, 3, z + 0.4, 'stone', 0xcac4b8, SNOW); }
  for (const [x, z, q] of [[108, -152, 0], [146, -126, 1], [90, -138, 1], [120, -98.4, 0], [70, -132, 1]]) k.bench(x, z, q);
  for (const [x, z, r, h] of [[70, -146, 1.7, 1.5], [156, -152, 1.8, 1.6], [84, -114, 1.6, 1.3], [138, -112, 1.4, 1.2]]) k.rock(x, z, r, h);
  k.box(68, 0, -104, 76, 2.6, -98, 'wood', 0x9a6f45, SNOW); k.crate(78, -100, 1.2); k.sign(60, 2.1, -96, 1, 4, 0.8, 'ZÁMECKÝ PARK', '#25522f'); for (const z of [-97.6, -94.4]) { k.prop('pole', 60.1, 0, z, 0, { h: 2.5, r: 0.06, c: 0x5a4632 }); k.cylinder(60.1, z, 0, 2.5, 0.06, 'wood'); }
  t.wood([62, -159, 162, -94], 90, { kinds: ['bare', 'bare', 'fir'], gap: 1.8, undergrowth: 120 }); t.wood([84, -222, 162, -176], 26, { kinds: ['fir', 'bare'], gap: 1.8 }); t.wood([62, -86, 132, -62], 26, { gap: 1.8 });
}

function outskirts(t, k) {
  // Old city line between the core and the station: walls, sheds and gardens
  for (const [x, z, w, d, c] of [[-56, 82, 10, 6, 0x9a6f45], [16, 82, 10, 6, 0x8a6f52], [44, 82, 12, 6, 0x9a6f45], [70, 84, 8, 4, 0x5a7d9a]]) { k.box(x, 0, z, x + w, 2.8, z + d - 1, 'wood', c, SNOW); k.crate(x + w + 1, z + 1.4, 1.1); }
  t.wood([-222, -222, -176, -170], 12); t.wood([-54, -92, 46, -84], 10, { kinds: ['bare'] });
  for (const [x, z, c] of [[-176.5, -40, 0x2f62a3], [-176.5, 150, 0xb7372f], [-159.5, -112, 0xd9d9d9], [159.5, 88, 0x4a4f57], [70, -158.7, 0x8c5a9e], [-34, 158.6, 0x2f6b4d], [130, 176.6, 0xd8a12a]]) k.car(x, z, Math.abs(z) > 157 && Math.abs(z) < 180 ? 1 : 0, c);
  // Between the outer ring and the edge: woods in the north and west, sheds along the railway in the south
  for (const r of [[-246, -246, 180, -234], [-246, -232, -234, 232]]) t.wood(r, 170, { gap: 1.4, scale: [0.9, 1.5], undergrowth: 90 });
  for (let x = -240; x < 176; x += 26) { const s = Math.round(x / 26); if (s % 3 === 0) k.box(x, 0, 236, x + 9, 3, 242, s % 2 ? 'brick' : 'wood', s % 2 ? 0xa9624c : 0x9a6f45, SNOW); else if (s % 3 === 1) { k.container(x + 3, 239, 1, [0x2f6db0, 0xc8642d, 0x2f7d4f][Math.abs(s) % 3]); k.crate(x + 9, 238, 1.2); } else t.wood([x, 234, x + 24, 246], 12); }
  t.edge({ n: 'forest', w: 'forest', e: 'cliff', s: 'rail' }, { h: 8, inset: 8 });
  t.skyline('nesw');
  k.scatter(900, [-246, -246, 180, 240], (x, z) => Math.max(Math.abs(x), Math.abs(z)) > 82 && k.groundType(x, z) === 'snow' && k.free(x, z, 0.4), (x, z) => k.bush(x, z, k.range(0.8, 1.35), k.rand() < 0.4 ? 'snowBush' : 'dryGrass'));
  t.light();
}
