// Hory: a snowy alpine valley. x grows to the east, z to the south; the slope climbs 28 m from the lake in the south to the hut in the north.
// Base camp (shop) in the south-east by the gondola, ski slope above it, serpentine road in the middle, cave and village in the west.

import { createKit, heightGrid, smooth, lerp } from './kit.js';
import { createParts, curve3, flatten, roadField } from './parts.js';

const HALF = 90, PI = Math.PI, V = 2, TOP = 30; // height of the valley floor and of the upper plateau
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

let field;
function height(x, z) {
  // The big slope with some life on it, bulging in the middle and hollow at the lake
  let h = V + 28 * smooth(1, 0, (z + 72) / 100);
  h = lerp(h, V + (28 - z) * 0.285, 0.55 * smooth(30, 20, z) * smooth(-74, -60, z));
  const rough = smooth(30, 8, z);
  h += rough * (1.5 * Math.sin(x * 0.085 + 0.6) * Math.cos(z * 0.07) + 0.8 * Math.sin(x * 0.17 - z * 0.13));
  h += (1 - rough) * 0.5 * (1 + Math.sin(x * 0.11 + 2) * Math.cos(z * 0.13));
  // Mountain walls around
  const e = Math.max(Math.abs(x), -z);
  h += 11 * smooth(72, 90, e) * smooth(70, -30, z) + 3.5 * smooth(80, 90, Math.max(Math.abs(x), z));
  h = field.blend(x, z, h);
  h = flatten(FLAT, x, z, h);
  // Ski slope: an even strip from the upper plateau to the valley
  const px = pisteX(z), pd = Math.abs(x - px);
  if (z > -60 && z < 30 && pd < 17) {
    let y = V + (TOP - 1 - V) * smooth(0, 1, (24 - z) / 82) * 0.5 + (TOP - 1 - V) * 0.5 * Math.min(1, Math.max(0, (24 - z) / 82));
    for (const [jz, a] of JUMPS) y += a * smooth(jz - 9, jz, z) * smooth(jz + 3, jz, z);
    h = lerp(h, y, smooth(17, 9.5, pd) * smooth(-60, -53, z) * smooth(30, 24, z));
  }
  // The lake lies in a bowl
  const d = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
  return d < 1.3 ? lerp(LAKE.y, h, smooth(1, 1.28, d)) : h;
}

export function build() {
  const k = createKit({ half: HALF, seed: 2407, baseType: 'snow' }), p = createParts(k);
  field = roadField(HALF, ROADS);
  const heightAt = heightGrid(HALF, height);
  k.setHeight(heightAt);

  k.fill(-HALF, -HALF, HALF, HALF, 'stone', (x, z) => Math.hypot(heightAt(x + 0.7, z) - heightAt(x - 0.7, z), heightAt(x, z + 0.7) - heightAt(x, z - 0.7)) > 1.35 + 0.25 * Math.sin(x * 1.3) * Math.sin(z * 1.1));
  k.paint.push({ k: 'raster', types: ['stone'] });
  k.path(Array.from({ length: 21 }, (_, i) => { const z = -56 + i * 4; return [pisteX(z), z]; }), 18, 'snow', { soft: 2, c: 0xf8fbff });
  for (const [dx, w] of [[0, 26], [-13, 24], [13, 24]]) k.path([[LAKE.x + dx - 1, LAKE.z], [LAKE.x + dx + 1, LAKE.z]], w, 'stone', { soft: 1.4, c: 0xa9cfe4 });
  k.path([[-8, 47], [6, 55], [16, 50]], 0.5, 'stone', { soft: 0.4, c: 0xd9ecf6 }); k.path([[-20, 56], [-6, 58], [4, 62]], 0.4, 'stone', { soft: 0.4, c: 0xd9ecf6 });
  for (const r of ROADS) k.path(r.map(([x, z]) => [x, z]), 7.6, 'dirt', { soft: 1, tracks: true });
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
  k.keep.push(...hunters, ...animals, ...wildlife);

  camp(k, p); lift(k, p); village(k, p); cave(k, p); gallery(k, p); cliffs(k, p); summit(k, p); slope(k, p); lake(k, p);
  p.rim({ kind: 'alps', h: 9, y1: 64 });
  k.prop('backdrop', 0, 0, 0, 0, { kind: 'alps', half: HALF });
  forest(k, p);

  return {
    id: 'mountains', half: HALF, heightAt, groundType: k.groundType, waterLevel: null,
    colliders: k.colliders, props: k.props, paint: k.paint, baseType: 'snow',
    spawns: { hunters, animals, wildlife }, truck: { x: SHOP.x - 2, z: SHOP.z + 3, yaw: 2.4 }, shop: { ...SHOP, r: 9, yaw: PI / 2 },
    env: {
      snow: true, air: 'city',
      sky: [0x2f77c4, 0xcfe4f6], fog: [0xcfdeee, 80, 330], sun: [0.55, 0.62, 0.5], sunColor: 0xfff3dc, sunI: 2.45,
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
  const all = [-HALF + 2, -HALF + 2, HALF - 2, HALF - 2];
  const open = (gap, r) => (x, z) => field.dist(x, z) > gap && !(Math.abs(x - pisteX(z)) < 12.5 && z < 30 && z > -62) && !(Math.abs(x - LIFT) < 4.5 && z < 24 && z > -66)
    && Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) > 1.12 && Math.hypot(x - SHOP.x, z - SHOP.z) > 16 && !(x < -56 && z > 13 && z < 41) && !(x > -38 && x < -10 && z > -38 && z < -10) && k.free(x, z, r);
  k.scatter(1300, all, open(5.6, 1.9), (x, z) => k.tree('fir', x, z, k.range(0.8, 1.55)));
  k.scatter(110, all, open(5.4, 1.5), (x, z) => { const r = k.range(0.5, 1.5); k.rock(x, z, r, r * k.range(0.7, 1.2)); });
  k.scatter(420, all, open(4.6, 0.6), (x, z) => k.bush(x, z, k.range(0.6, 1.1), k.pick(['dryGrass', 'dryGrass', 'snowBush'])));
}
