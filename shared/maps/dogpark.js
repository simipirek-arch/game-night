// Psí park: a city park for giant dogs on a late autumn afternoon. x grows to the east, z to the south.
// Dog monument in the middle with the avenue running under its belly, hedge maze in the north-west, agility course in the south-west,
// kennel village in the east, pond in the south-east, shop in the north-east.

import { createKit, heightGrid, smooth, lerp } from './kit.js';
import { createParts, curve3, flatten, roadField } from './parts.js';

const HALF = 80, PI = Math.PI, G = 0.6, WATER = 0;
const SHOP = { x: 57, z: -53 };
const POND = { x: 31, z: 35, rx: 14, rz: 9 };
const at = (list) => list.map(([x, z]) => [x, z, G]);
const LOOP = curve3(at([[43, -43], [56, -31], [60, -8], [57, 16], [62, 38], [50, 57], [22, 60], [-8, 64], [-36, 58], [-57, 50], [-62, 24], [-58, 0], [-62, -24], [-52, -48], [-24, -56], [4, -52], [25, -53]]), true);
const AVENUE = curve3(at([[2, -52], [0, -34], [0, -14], [0, 12], [2, 30], [6, 46], [7, 61]]), false);
const CROSS = curve3(at([[-58, 1], [-36, 2], [-18, 8], [0, 14], [22, 10], [40, 3], [59, -2]]), false);
const ROADS = [LOOP, AVENUE, CROSS];
const FLAT = [[SHOP.x, SHOP.z, 17, 6, G], [0, 0, 26, 5, G], [-34, 29, 25, 5, G], [-36, -28, 21, 4, G], [38, -20, 19, 5, G], [38, 14, 9, 5, G], [-16, -69, 11, 5, G], [68, 8, 6, 4, G]];
const HUMPS = [[-60, 12, 0.7], [58.5, 4, 0.6], [61, 31, 0.6]]; // jumps on the straights running north to south

let field;
function height(x, z) {
  let h = 1.1 + 0.9 * Math.sin(x * 0.075 + 1) * Math.cos(z * 0.07 + 0.4) + 0.4 * Math.sin(x * 0.16 - z * 0.12);
  // Grassy hills in the corners
  for (const [hx, hz, r, a] of [[-71, 70, 22, 4.6], [71, 70, 20, 4], [-72, -68, 20, 3.6], [72, -20, 9, 2.2], [-74, -8, 9, 2.4], [30, 72, 10, 2]]) h += a * smooth(r, 0, Math.hypot(x - hx, z - hz));
  h = flatten(FLAT, x, z, Math.max(h, 0.5));
  h = field.blend(x, z, h);
  for (const [hx, hz, a] of HUMPS) h += a * Math.exp(-((z - hz) ** 2) / 5) * smooth(6.5, 4, Math.abs(x - hx));
  const d = Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz) + 0.05 * Math.sin(Math.atan2(z - POND.z, x - POND.x) * 5);
  if (d < 1.35) h = lerp(-1.3 + 0.75 * smooth(0.3, 0.8, d), Math.max(h, 0.45), smooth(0.8, 1.35, d));
  return h;
}

export function build() {
  const k = createKit({ half: HALF, seed: 1909, baseType: 'grass' }), p = createParts(k);
  field = roadField(HALF, ROADS, 4.4, 9);
  const heightAt = heightGrid(HALF, height);
  k.setHeight(heightAt);

  k.fill(-HALF, -HALF, HALF, HALF, 'sand', (x, z) => heightAt(x, z) < 0.22);
  k.fill(-HALF, -HALF, HALF, HALF, 'water', (x, z) => heightAt(x, z) < WATER);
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

  camp(k, p); monument(k, p); maze(k, p); agility(k, p); kennels(k, p); pond(k, p); picnic(k, p); salon(k, p); toys(k, p);
  p.rim({ kind: 'park', h: 4.4, y1: 40 });
  k.prop('backdrop', 0, 0, 0, 0, { kind: 'town', half: HALF });
  garden(k, p);

  return {
    id: 'dogpark', half: HALF, heightAt, groundType: k.groundType, waterLevel: WATER,
    colliders: k.colliders, props: k.props, paint: k.paint, baseType: 'grass',
    spawns: { hunters, animals, wildlife }, truck: { x: SHOP.x - 2, z: SHOP.z + 3, yaw: 2.4 }, shop: { ...SHOP, r: 9, yaw: PI / 2 },
    env: {
      sky: [0x5a93c8, 0xffd9a0], fog: [0xf0d2a4, 60, 260], sun: [-0.62, 0.5, 0.42], sunColor: 0xffc67e, sunI: 2.9,
      hemi: [0xffe8c8, 0x8a7a4a, 1.55], ambientSound: 'dogpark',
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
  const n = 7, c = 4, X = -50, Z = -42, T = 0.5, E = [], S = []; // E[i][j]: wall east of a cell, S[i][j]: wall south of it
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
  const all = [-HALF + 2, -HALF + 2, HALF - 2, HALF - 2];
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
