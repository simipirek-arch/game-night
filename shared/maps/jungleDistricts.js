// The eight districts around the core of the jungle: waterfall lake, stepped temple, plane wreck, tree village, research camp, stone god with a bamboo maze,
// swamp and lost city. jungle.js makes the land for them from the lists on top; `build` puts everything on it, `wilderness` grows the forest between.

import { LANDMARKS } from './lots.js';
import { smooth } from './kit.js';

const PI = Math.PI;
const ST = [0xd0c6a2, 0xc3ba94, 0xdacfac], ROCK = 0x7e7c68, W = 0xa9794a, DARK = 0x6e4a2b, MOSS = { top: ['moss', 0xa9b27a] };

export const DISTRICTS = [ // id, name, x, z, r, shop x, z, quarter turns
  ['vodopad', 'Kvakvodopád', 10, -170, 98, 72, -209, 2], ['pyramida', 'Zapomenutá pyramida', -165, -165, 98, -71, -158, 3], ['vrak', 'Vrak letu KV-404', 168, -165, 98, 95, -143, 0],
  ['vetvov', 'Větvov', -170, 0, 98, -98, -11, 0], ['vyzkum', 'Výzkumný tábor', 170, -5, 98, 103, 23, 2], ['buh', 'Hlava boha Kvakotla', -165, 165, 98, -94, 203, 0],
  ['bazina', 'Bublavá bažina', 10, 165, 98, 85, 150, 3], ['mesto', 'Ztracené město', 165, 165, 98, 186, 84, 1],
];
export const LOTS = [ // landmark, x, z, quarter turns, w, d, height
  ['temple', -168, -170, 0, 32, 32, 2.4], ['plane', 172, -176, 0, 36, 28], ['treevillage', -172, 0, 0, 34, 30], ['camp', 168, -8, 0, 32, 26], ['idol', -165, 166, 0, 28, 30, 1.6],
];
export const MASSIF = [-14, -220, 64, 24]; // x, z, width and depth of the rock with the cave behind the waterfall
export const BAMBOO = [-144, 134, -100, 182];
export const CABINS = [ // x0, z0, x1, z1, options of t.shell, height of the ground
  [-46, -178, -36, -168, { doors: [['e', -173], ['n', -41]], inside: 'pub', sign: ['e', 'PŮJČOVNA PÁDEL', '#24465c', '#fff4d8'] }],
  [58, -164, 68, -154, { doors: [['w', -159], ['s', 63]], inside: 'flat', sign: ['w', 'U MOKRÉ VYDRY', '#5b3a1c', '#ffe7a8'] }],
  [-140, -114, -128, -104, { doors: [['n', -135], ['s', -133]], inside: 'hall', sign: ['n', 'ARCHEOLOGOVÉ', '#5b3a1c', '#ffe7a8'] }],
  [-202, -150, -192, -140, { doors: [['e', -145], ['w', -147]], inside: 'store' }],
  [186, -148, 196, -138, { doors: [['s', 191], ['n', 189]], inside: 'store', sign: ['s', 'ZTRÁTY A NÁLEZY', '#c8372d', '#ffffff'] }],
  [126, -220, 136, -210, { doors: [['s', 131], ['n', 129]], inside: 'flat' }],
  [-160, 44, -148, 54, { doors: [['n', -155], ['e', 49]], inside: 'pub', sign: ['n', 'U OPILÉHO LENOCHODA', '#5b3a1c', '#ffe7a8'] }],
  [-190, 46, -180, 56, { doors: [['n', -185], ['s', -187]], inside: 'flat', sign: ['n', 'ŠAMAN – BEZ OBJEDNÁNÍ', '#7a2f2a', '#ffe7a8'] }],
  [-128, -62, -118, -52, { doors: [['s', -123], ['e', -57]], inside: 'store' }],
  [138, -48, 150, -38, { doors: [['s', 145], ['n', 143]], inside: 'hall', c: 0xd8dfe6, mat: 'panel', sign: ['s', 'ÚSTAV KVAKOLOGIE', '#2f6b46', '#ffffff'] }],
  [180, 40, 190, 50, { doors: [['n', 185], ['s', 183]], inside: 'flat', sign: ['n', 'UBYTOVNA', '#2f6b46', '#ffffff'] }],
  [146, 42, 158, 52, { doors: [['n', 151], ['w', 47]], inside: 'pub', sign: ['n', 'JÍDELNA (DNES RÝŽE)', '#2f6b46', '#ffffff'] }],
  [-150, 192, -138, 202, { doors: [['s', -145], ['w', 197]], inside: 'shop', sign: ['s', 'SUVENÝRY KVAKOTL', '#7a2f2a', '#ffe7a8'] }],
  [-196, 98, -184, 108, { doors: [['s', -189], ['e', 103]], inside: 'pub', sign: ['s', 'POUTNÍ KRČMA', '#5b3a1c', '#ffe7a8'] }],
  [0, 142, 8, 150, { doors: [['s', 5], ['e', 147]], inside: 'flat', sign: ['s', 'BABA KVAGA', '#3a2a1c', '#ffe7a8'] }, 0.5],
  [30, 154, 38, 162, { doors: [['w', 157], ['n', 33]], inside: 'store', sign: ['w', 'BAHENNÍ LÁZNĚ', '#24465c', '#fff4d8'] }, 0.5],
  [-72, 160, -62, 170, { doors: [['e', 165], ['s', -67]], inside: 'pub', sign: ['e', 'RYBÁRNA U SUMCE', '#24465c', '#fff4d8'] }],
  [18, 232, 30, 242, { doors: [['n', 23], ['e', 237]], inside: 'hall', sign: ['n', 'MUZEUM KOMÁRŮ', '#2f6b46', '#ffffff'] }],
  [226, 60, 236, 70, { doors: [['w', 65], ['s', 231]], inside: 'flat' }],
];
const PLAZA = [150, 146, 182, 172];
export const COURTS = [PLAZA, [192, 140, 206, 154], [-187, -139, -153, -115], [135, 188, 161, 208], [117, -186, 131, -175]]; // more level places: the square, the palace, the ball court, the theatre, the tail of the plane
const SCAR = [[112, -182], [132, -178], [156, -176]]; // where the plane came down

export function build(k, t, w, site) {
  for (const [id, name, x, z, r, sx, sz, q] of DISTRICTS) { t.district(id, name, x, z, r); w.shop(sx, sz, q); }
  for (const [, x, z, q, a, b] of LOTS) { t.lot('jungle', x, z, q, a, b); k.rect(x - a / 2 + 0.6, z - b / 2 + 0.6, x + a / 2 - 0.6, z + b / 2 - 0.6, 'dirt', { c: 0x8d7a58, soft: 1.5 }); }
  for (const [x, z, name, q] of [
    [-44, -24, 'Za chrámem', 0], [40, 26, 'Pod ruinami', 0], [-28, -196, 'Za vodopádem', 1], [60, -138, 'Vydří nora', 0], [-150, -128, 'Pod hřištěm', 0], [-188, -200, 'Kněžská štola', 0], [206, -150, 'Pod křídlem', 3], [148, -146, 'Díra po motoru', 0],
    [-140, -44, 'Kořeny kapoku', 0], [-190, 70, 'Lenochodí nora', 0], [134, -62, 'Pod helipadem', 0], [196, 60, 'Únik z výběhu', 0], [-120, 108, 'Bambusová díra', 0], [-200, 178, 'Pod modlou', 1], [-34, 128, 'Bahenní díra', 0], [211, 169, 'Kanály města', 1],
  ]) t.burrow(x, z, name, q);
  t.landmarks('jungle', () => {}, Object.fromEntries(LOTS.map(([id]) => [id, LANDMARKS[id]])));
  for (const [x0, z0, x1, z1, o] of CABINS) w.cabin([x0, z0, x1, z1], o);
  const h = helpers(k, t, w);
  falls(k, t, w, h, site); pyramid(k, t, w, h); wreck(k, t, w, h); village(k, t, w, h); camp(k, t, w, h); god(k, t, w, h); swamp(k, t, w, h, site); city(k, t, w, h);
}

function helpers(k, t, w) {
  const h = {
    /** Wall of an old house along x (v = false) or z, broken into pieces of different height. gaps = [[from, to], ...] */
    broken(v, at, a, b, high, gaps = [], c = ST[1], y) {
      let p = a, i = 0;
      while (p < b - 0.4) {
        const g = gaps.find(([g0, g1]) => p >= g0 - 0.01 && p < g1);
        if (g) { p = g[1]; continue; }
        const e = Math.min(b, ...gaps.filter(([g0]) => g0 > p).map(([g0]) => g0), p + k.range(2.6, 4.6)), top = Math.max(0.5, high * [1, 0.72, 0.9, 0.42, 0.8][(i++ + Math.floor(k.rand() * 3)) % 5]);
        const lo = (v ? t.low(at - 0.4, p, at + 0.4, e) : t.low(p, at - 0.4, e, at + 0.4)) - 0.5, base = y ?? (v ? k.h(at, (p + e) / 2) : k.h((p + e) / 2, at));
        if (v) k.box(at - 0.4, lo, p, at + 0.4, base + top, e, 'stone', c, MOSS); else k.box(p, lo, at - 0.4, e, base + top, at + 0.4, 'stone', c, MOSS);
        if (top > 2.4 && k.rand() < 0.5) { const m = (p + e) / 2, s = k.rand() < 0.5 ? -1 : 1; if (v) k.prop('vine', at + s * 0.44, base + top, m, -s * PI / 2, { w: 1.8, h: top * 0.8 }); else k.prop('vine', m, base + top, at + s * 0.44, s > 0 ? PI : 0, { w: 1.8, h: top * 0.8 }); }
        p = e;
      }
    },
    /** Ruin of a house: four broken walls with doorways [side, from, to], a paved floor and a stump inside. */
    ruin(x0, z0, x1, z1, high, doors, c = ST[1]) {
      const on = (s) => doors.filter((d) => d[0] === s).map((d) => [d[1], d[2]]);
      k.rect(x0, z0, x1, z1, 'stone', { tex: 'cobble', c: 0x8f8b6c, soft: 0.5 });
      h.broken(false, z0, x0 - 0.4, x1 + 0.4, high, on('n'), c); h.broken(false, z1, x0 - 0.4, x1 + 0.4, high, on('s'), c); h.broken(true, x0, z0 + 0.4, z1 - 0.4, high, on('w'), c); h.broken(true, x1, z0 + 0.4, z1 - 0.4, high, on('e'), c);
      k.areas.push([x0 - 0.5, z0 - 0.5, x1 + 0.5, z1 + 0.5]);
    },
    column(x, z, high) { const y = k.h(x, z); k.prop('column', x, y - 0.3, z, 0, { h: high + 0.3, r: 0.5 }); k.cylinder(x, z, y - 0.3, y + high, 0.5, 'stone'); },
    idol(x, z, s, ry, plinth = 0.8) { const y = k.h(x, z), r = 0.62 * s + 0.25; k.box(x - r, y - 0.4, z - r, x + r, y + plinth, z + r, 'stone', ST[2], MOSS); k.prop('idol', x, y + plinth, z, ry, { s }); k.cylinder(x, z, y + plinth, y + plinth + 1.5 * s, 0.55 * s, 'stone'); },
    relic(kind, x, z, q = 0) { t.thing('lm_temple_ruin', x, z, q, { statue: [1.25, 2.4, 1.25], broken_col: [2.4, 1.4, 1.2], rubble: [2, 1.1, 1.2], offering: [1.4, 1.2, 0.9] }[kind], 'stone', { kind }); },
    tent(x, z, c) { const y = t.low(x - 1.8, z - 2, x + 1.8, z + 2) - 0.05, o = { side: ['cloth', 0xe8d7b0] }; k.ramp(x - 1.8, y, z - 2, x, y + 2.4, z + 2, 'x+', 'cloth', c, o); k.ramp(x, y, z - 2, x + 1.8, y + 2.4, z + 2, 'x-', 'cloth', c, o); },
    torch(x, z, high = 1.8) { const y = k.h(x, z); k.prop('torch', x, y, z, 0); k.cylinder(x, z, y, y + high, 0.12, 'wood'); },
    /** House tree: a giant tree through a platform of 6 x 6 m at height y, with railings on the sides `rails`. */
    nest(x, z, y, rails = 'nesw', s = 1.5) {
      k.tree('kapok', x, z, s);
      k.slab(x - 3, z - 3, x + 3, z + 3, y - 0.25, y, [x - 0.9, z - 0.9, x + 0.9, z + 0.9], 'wood', W);
      for (const a of [-2.8, 2.8]) for (const b of [-2.8, 2.8]) { const g = k.h(x + a, z + b); k.prop('pole', x + a, g - 0.3, z + b, 0, { h: y - 0.25 - g + 0.3, r: 0.12, c: DARK }); k.cylinder(x + a, z + b, g - 0.3, y - 0.25, 0.12, 'wood'); }
      for (const side of rails) { const r = { n: [-3, -3, 3, -2.86], s: [-3, 2.86, 3, 3], w: [-3, -3, -2.86, 3], e: [2.86, -3, 3, 3] }[side]; k.box(x + r[0], y, z + r[1], x + r[2], y + 0.9, z + r[3], 'wood', DARK); }
    },
    /** Steps from the ground up to height y: they start at (x, z) and rise towards dir over `run` metres, `wide` metres wide. */
    steps(x, z, dir, y, wide = 1.6, mat = 'wood', c = W, slope = 0.62) {
      const v = dir[0] === 'z', s = dir[1] === '+' ? 1 : -1, g0 = k.h(x, z) - 0.15, run = (y - g0) / slope, e = (v ? z : x) + s * run, a = Math.min(v ? z : x, e), b = Math.max(v ? z : x, e);
      if (v) k.ramp(x - wide / 2, g0, a, x + wide / 2, y, b, dir, mat, c, { steps: true }); else k.ramp(a, g0, z - wide / 2, b, y, z + wide / 2, dir, mat, c, { steps: true });
      return e;
    },
    /** Low footbridge over water along x or z. */
    plank(axis, a, b, at, y = 0.35, wide = 1.8) {
      if (axis === 'x') k.box(a, y - 0.2, at - wide / 2, b, y, at + wide / 2, 'wood', W); else k.box(at - wide / 2, y - 0.2, a, at + wide / 2, y, b, 'wood', W);
      for (let p = a + 1; p < b; p += 5) for (const s of [-1, 1]) { const x = axis === 'x' ? p : at + s * wide / 2, z = axis === 'x' ? at + s * wide / 2 : p, g = k.h(x, z); if (g < y - 0.4) { k.prop('pole', x, g - 0.4, z, 0, { h: y + 0.9 - g, r: 0.09, c: DARK }); } }
    },
  };
  return h;
}

function falls(k, t, w, h, { WATER, stream }) {
  const [x0, z0] = MASSIF, y = w.warren(x0, z0, [
    '################',
    '#..l..##..c..b.#',
    '...##....###..l.',
    '##.#.c.l..#..###',
    '##..b..l....c###',
    '#######..#######'], { h: 3.8, tops: [10.4, 11.8], c: ROCK, floor: ['stone', 0x6d6b58], crystals: [0x4ef0a8, 0x6fd0ff, 0x9fff8a], lamp: 0xffd890, talus: 0.75, bare: [21, -198, 52, -190] });
  // Peaks on top, the fall, wet rocks beside it
  for (const [a, b, c, d, e] of [[-6, -220, 6, -211, 14.4], [-2, -219, 4, -214, 16.6], [24, -220, 36, -210, 14], [28, -219, 34, -213, 16.2], [11.4, -201, 14, -195, 13.4], [22, -201, 24.6, -195, 13]]) t.crag(a, b, c, d, y + e, { c: ROCK, y0: y + 6 });
  for (const [a, b, c, d, e] of [[-15, -197.4, 13.8, -195.6, 1.4], [22.2, -197.4, 30, -195.6, 1.4], [-14.6, -196.4, -7, -192.6, 7.4], [-7, -196.4, 1, -193.6, 4.2], [1, -196.4, 7.4, -192, 6.2], [7.4, -196.4, 10.6, -193.4, 2.6]]) t.crag(a, b, c, d, y + e, { c: ROCK, y0: y - 3 });
  k.prop('waterfall', 18, WATER, -195.2, 0, { w: 8.6, h: 13.2 });
  k.box(13.6, y + 11.6, -204, 22.4, y + 11.9, -196, 'stone', 0x6f8f8a, { noCol: true });
  for (const [a, b, r, i] of [[12.4, -193.6, 1.2, 1], [23.8, -193.4, 1.3, 1.3], [9.6, -192.8, 0.8, 0.7], [27, -192.6, 0.9, 0.8]]) k.rock(a, b, r, i);
  // Stairs hewn into the rock on the right, up to the edge of the fall
  w.stair(30, -194.6, 'x-', y + 11.2, 2.8, 1.8, 'stone', ST[1]); k.box(24.8, y, -196, 30, y + 11.2, -193.2, 'stone', ROCK, MOSS);
  k.sign(54.6, k.h(54.6, -191) + 1.7, -191, 0, 4.4, 0.8, 'VYHLÍDKA SMOČENÝ KVAK', '#24465c', '#fff4d8'); w.crags([[52.6, -190.9, 56.6, -190.3, 1.3]]);
  for (const [a, b] of [[-17, -207], [-17, -213], [53, -207], [53, -213]]) h.torch(a, b);
  // Jetty, boats, stepping stones across the outlet, a rope bridge for the brave
  h.plank('x', -20, -4, -166, 0.3, 2.2); h.plank('z', -170, -162, -3, 0.3, 2.6);
  for (const [a, b, c, r] of [[-7, -162.6, 0x2f7d74, 0.3], [-8, -170, 0xc8642d, 1.4], [50, -170, 0xd8b04a, 0.8]]) { const g = Math.max(k.h(a, b), WATER - 0.15); k.prop('rowboat', a, g, b, r, { c }); k.solid(a - 1, g, b - 1.4, a + 1, g + 0.7, b + 1.4, 'wood'); }
  { const m = 21, a = k.h(8, -134), b = k.h(36, -134), top = Math.max(a, b) + 3; t.crag(5, -138, 10, -130, top, { c: ROCK }); t.crag(33, -138, 38, -130, top, { c: ROCK }); w.ropes(10, 33, -134, top, 2); h.steps(7.5, -124 - 0.2 - (top - k.h(7.5, -124)) * 0, 'z-', top, 2.4, 'stone', ST[1], (top - k.h(7.5, -124) + 0.15) / 6); h.steps(35.5, -124.2, 'z-', top, 2.4, 'stone', ST[1], (top - k.h(35.5, -124.2) + 0.15) / 5.8); k.sign(m, top + 1.1, -134.96, 0, 5, 0.6, 'HOUPE SE TO SCHVÁLNĚ', '#5b3a1c', '#ffe7a8', { thick: 0.06 }); }
  w.crags([[-30, -152, -24, -146, 3], [-24, -151, -21, -148, 1.5], [54, -184, 60, -178, 3.2], [-38, -206, -30, -200, 3.8], [-30, -205, -27, -202, 1.9], [48, -146, 53, -141, 2.4], [-52, -146, -46, -140, 3.4], [80, -178, 87, -172, 3], [34, -246, 44, -241, 4], [-34, -248, -26, -243, 3.4], [-60, -196, -54, -190, 3]]);
  w.pile(-34, -224, 5, 1.2, 4); w.log(-22, -180, 9, 'z'); w.log(56, -132, 9); w.log(-6, -106, 9); w.log(44, -104, 8, 'z'); w.log(-52, -118, 8); w.stack(-32, -164, 1, 5, 1.6); w.tower(-56, -178, 0, 2, { sign: 'PLAVČÍK' });
  for (const [a, b] of [[-22, -159], [-16, -186], [54, -150], [30, -128]]) h.relic(['statue', 'broken_col', 'rubble', 'offering'][Math.abs(a) % 4], a, b, 1);
  for (let i = 0; i < 70; i++) { const a = k.range(0, 6.28), r = k.range(0.96, 1.12), a1 = 18 + Math.cos(a) * 34 * r, b1 = -166 + Math.sin(a) * 29 * r; if (b1 > -190 && k.h(a1, b1) > -0.75 && stream.dist(a1, b1) > 5) k.bush(a1, b1, k.range(0.9, 1.5), 'reed'); }
}

function pyramid(k, t, w, h) {
  // Processional way from the road to the temple
  k.path([[-94, -170], [-150, -170]], 7, 'stone', { soft: 1, tex: 'cobble', c: 0x8f8b6c }); k.areas.push([-150, -175, -96, -165]);
  [-146, -138, -130, -122, -114, -106].forEach((x, i) => { for (const s of [-1, 1]) { const z = -170 + s * 5.6; if (i % 2) h.column(x, z, [3.6, 2.2, 3.2, 1.4][(i + s + 3) % 4]); else h.idol(x, z, 0.9, s < 0 ? PI : 0); } });
  { const g = k.h(-102, -170), y = g + 4.6; for (const s of [-1, 1]) k.box(-103, g - 0.6, -170 + s * 5 - 1, -101, y, -170 + s * 5 + 1, 'stone', ST[2]); k.box(-103.3, y, -176.4, -100.7, y + 0.9, -163.6, 'stone', ST[0], MOSS); k.sign(-100.64, y + 0.45, -170, 3, 6, 0.7, 'PYRAMIDA – VSTUP 2 BANÁNY', '#5b3a1c', '#ffe7a8'); }
  // Ball court: two long banks with sloping sides, rings of stone and posts for the judges
  const a = -186, b = -154, m = -127, y = Math.max(k.h(-170, m), 0.4);
  k.rect(a, m - 11, b, m + 11, 'stone', { tex: 'cobble', c: 0x9a9474, soft: 0.8 }); k.areas.push([a - 1, m - 12, b + 1, m + 12]);
  for (const s of [-1, 1]) {
    k.box(a + 2, y - 2, Math.min(m + s * 7.6, m + s * 10.4), b - 2, y + 3.4, Math.max(m + s * 7.6, m + s * 10.4), 'stone', ST[1], MOSS);
    k.ramp(a + 2, y - 2 + 1.6, Math.min(m + s * 4.4, m + s * 7.6), b - 2, y + 3.4, Math.max(m + s * 4.4, m + s * 7.6), s > 0 ? 'z+' : 'z-', 'stone', ST[0]);
    h.steps(s > 0 ? a + 8 : b - 8, m + s * 10.4 + s * 5.2, s > 0 ? 'z-' : 'z+', y + 3.4, 2.2, 'stone', ST[2], (y + 3.55 - k.h(s > 0 ? a + 8 : b - 8, m + s * 15.6)) / 5.2);
    for (const x of [-178, -162]) h.torch(x, m + s * 3.6);
  }
  h.idol(a + 0.6, m, 1.1, -PI / 2); h.idol(b - 0.6, m, 1.1, PI / 2); k.sign(-170, y + 4.3, m - 9, 2, 7, 1, 'KVAKBAL: DOMÁCÍ – HOSTÉ 3:0', '#7a2f2a', '#ffe7a8', { thick: 0.12 });
  // Quarters of the priests
  h.ruin(-150, -206, -136, -194, 3.8, [['s', -145, -142], ['w', -203, -200]]); h.ruin(-128, -152, -114, -140, 3.4, [['n', -123, -120], ['e', -148, -145], ['s', -120, -117]]); h.ruin(-206, -186, -194, -174, 4, [['e', -182, -178], ['s', -202, -199]]); h.ruin(-112, -196, -100, -186, 3, [['w', -193, -190], ['e', -192, -189]], ST[0]);
  for (const [a, b, c, d] of [[-148.6, -198, -145, -195], [-126.4, -150.4, -123.6, -147]]) k.box(a, t.low(a, b, c, d) - 0.3, b, c, t.high(a, b, c, d) + 1.2, d, 'stone', ST[0], MOSS);
  h.tent(-64, -218, 0xc8743a); h.tent(-58, -217, 0x6f8a4a); k.prop('campfire', -61, k.h(-61, -221.6), -221.6, 0); h.relic('statue', -70, -219); h.idol(-228, -98, 1.1, -PI / 2, 1.1); h.torch(-227, -94); h.torch(-227, -102); h.idol(-66, -76, 1, -PI / 2, 1); h.column(-68, -71, 2.6); h.column(-69, -80, 3.6); h.relic('rubble', -44, -78, 1);
  for (const [x, z, q, s] of [[-144, -152, 0, 'statue'], [-190, -154, 1, 'broken_col'], [-146, -186, 0, 'rubble'], [-188, -166, 1, 'offering'], [-160, -150, 0, 'broken_col'], [-104, -152, 1, 'rubble']]) h.relic(s, x, z, q);
  w.crags([[-212, -238, -204, -232, 4], [-176, -212, -168, -206, 3], [-168, -211, -165, -208, 1.5], [-238, -150, -231, -142, 4], [-120, -186, -115, -181, 2.2], [-238, -198, -232, -190, 3.4], [-128, -232, -120, -226, 3.6], [-196, -112, -190, -107, 2.8], [-104, -124, -98, -119, 2.8]]);
  w.pile(-184, -236, 5, 1.25, 4.4); w.pile(-108, -136, 4, 1.2, 3.6); w.log(-160, -96, 9); w.log(-212, -160, 9, 'z'); w.log(-88, -108, 8); w.tower(-196, -168 + 40, 1, 2); w.stack(-124, -108, 1);
  for (const x of [-92, -86]) h.tent(x + 2, -182, x === -92 ? 0xc8743a : 0x6f8a4a); k.prop('campfire', -85, k.h(-85, -176.6), -176.6, 0);
}

function wreck(k, t, w, h) {
  k.path(SCAR, 15, 'dirt', { soft: 2, c: 0x6d5438 }); k.path([[190, -176], [204, -178]], 9, 'dirt', { soft: 2, c: 0x4f4030 }); k.areas.push([110, -190, 154, -168]);
  // Tail of the plane to walk through; the rest lies on the lot
  const x = 118, z = -180, y = k.h(124, z), C = 0xe8e4da, R = 0xc8372d;
  for (const s of [-1, 1]) { k.box(x, y - 0.4, z + s * 2 - 0.15, x + 5, y + 2.9, z + s * 2 + 0.15, 'metal', C); k.box(x + 6.8, y - 0.4, z + s * 2 - 0.15, x + 12, y + 2.9, z + s * 2 + 0.15, 'metal', C); k.box(x + 5, y + 2.3, z + s * 2 - 0.15, x + 6.8, y + 2.9, z + s * 2 + 0.15, 'metal', C); k.box(x, y + 1.5, z + s * 2.17 - 0.02, x + 12, y + 1.8, z + s * 2.17 + 0.02, 'metal', R, { noCol: true }); }
  k.box(x - 0.2, y + 2.9, z - 2.3, x + 12, y + 3.2, z + 2.3, 'metal', C); k.box(x, y, z - 1.85, x + 12, y + 0.06, z + 1.85, 'metal', 0x5c6670, { noCol: true });
  k.ramp(x - 0.2, y + 3.2, z - 0.2, x + 4.6, y + 8.2, z + 0.2, 'x-', 'metal', R); k.box(x - 1, y + 3.1, z - 5.4, x + 2.4, y + 3.35, z + 5.4, 'metal', C); k.sign(x + 1.9, y + 5, z - 0.24, 0, 2.4, 0.8, 'KV-404', '#c8372d', '#ffffff');
  for (const [a, b] of [[1.4, -1.3], [8.6, 1.3], [10.6, -1.3]]) k.box(x + a, y, z + b - 0.45, x + a + 0.9, y + 1.1, z + b + 0.45, 'cloth', 0x2f5a7a);
  h.steps(x + 16.8, z + 1.2, 'x-', y + 3.2, 1.8, 'metal', 0xb9bec6, (y + 3.35 - k.h(x + 16.8, z + 1.2)) / 4.8);
  // Torn-off things along the scar: engine, wing tip, luggage, broken trunks lying the way the plane flew
  k.prop('lm_plane_engine', 146, k.h(146, -182) + 0.9, -182, 0.4, {}); k.solid(144.4, k.h(146, -182) - 0.2, -183.2, 147.6, k.h(146, -182) + 1.9, -180.8, 'metal'); k.prop('campfire', 148.6, k.h(148.6, -180), -180, 0);
  k.ramp(138, k.h(138, -170) - 0.3, -172.4, 146, k.h(138, -170) + 2.6, -168.6, 'x+', 'metal', C);
  for (const [a, b, l] of [[116, -192, 10], [130, -190, 11], [143, -190, 9], [122, -168, 10], [134, -165, 9], [148, -164, 9], [208, -188, 9], [204, -166, 9]]) w.log(a, b, l, 'x', 0.7);
  for (const [a, b, s, c] of [[136, -184, 0.8, 0xb03a2e], [137, -183.2, 0.6, 0x2f62a3], [140, -177.6, 0.7, 0xe0a526], [128.6, -173, 0.8, 0x4d6b57], [150, -173, 0.7, 0x8c5a9e], [133.5, -174, 0.6, 0xc8642d]]) { const g = k.h(a, b); k.box(a - s, g - 0.1, b - s * 0.5, a + s, g + s * 1.1, b + s * 0.5, 'plain', c, { tag: 'wood' }); }
  for (const [a, b, q, c] of [[196, -196, 0, 0xc8642d], [201, -196, 1, 0x2f62a3], [214, -172, 0, 0x4d6b57], [160, -204, 1, 0xd8b04a], [152, -132, 0, 0xc8642d], [204, -128, 1, 0x2f62a3]]) t.container(a, b, q, c, t.low(a - 1.5, b - 1.5, a + 1.5, b + 1.5));
  // Cargo that came down on parachutes
  for (const [a, b, r] of [[178, -140, 2.6], [118, -156, 2.4], [220, -200, 2.6], [176, -212, 2.4]]) { const g = k.h(a, b); k.crate(a, b, 1.6, g); k.crate(a + 1.7, b + 0.4, 1.1); k.prop('lm_parachute', a, g + 0.4, b, 0, { r, h: 2.3 }); }
  k.sign(108.5, k.h(108.5, -174) + 1.7, -174, 1, 5, 0.9, 'LETIŠTĚ PRALES – PŘÍLETY', '#23456b', '#fff4d8'); w.crags([[108.6, -176, 109.2, -172, 1.3]]);
  w.crags([[236, -186, 243, -178, 4], [148, -222 + 80, 155, -137, 2.8], [210, -232, 218, -226, 3.4], [140, -110, 148, -104, 3], [148, -109, 151, -106, 1.5], [188, -104, 196, -98, 3.6], [232, -128, 240, -120, 4], [160, -154, 166, -149, 2.4], [90, -190, 97, -184, 3.2], [97, -189, 100, -186, 1.6], [100, -236, 108, -231, 3.4]]);
  w.pile(196, -220, 5, 1.2, 4); w.tower(212, -136, 1, 2, { sign: 'ŘÍDÍCÍ VĚŽ' }); w.pile(120, -112, 4, 1.2, 3.6); w.log(168, -106, 9); w.log(236, -160, 9, 'z'); w.stack(142, -198, 0);
  h.tent(186, -160, 0xc8743a); h.tent(192, -158, 0x6f8a4a); k.prop('campfire', 189, k.h(189, -154), -154, 0);
}

function village(k, t, w, h) {
  // Three groups of tree houses joined by rope bridges, at one height each
  const group = (list, up, bridges, stair) => {
    const y = Math.max(...list.map(([x, z]) => t.high(x - 3, z - 3, x + 3, z + 3))) + up;
    for (const [x, z, rails] of list) h.nest(x, z, y, rails);
    for (const [axis, a, b, at] of bridges) w.ropes(a, b, at, y, 1.6, axis);
    for (const [x, z, dir] of stair) { const v = dir[0] === 'z', s = dir[1] === '+' ? -1 : 1, foot = 7.4, fx = v ? x : x + s * foot, fz = v ? z + s * foot : z; h.steps(fx, fz, dir, y, 1.5, 'wood', W, (y - k.h(fx, fz) + 0.15) / foot); }
    return y;
  };
  group([[-150, -34, 'n'], [-134, -34, 'ne'], [-134, -20, 'es']], 4.4, [['x', -147, -137, -36], ['z', -31, -23, -136]], [[-153, -33, 'x+']]);
  const y2 = group([[-196, -30, 'nw'], [-180, -36, 'n'], [-190, -48, 'ns']], 5, [['x', -193, -183, -32.4]], [[-196, -27, 'z-'], [-177, -36, 'x-'], [-187, -48.6, 'x-']]);
  w.ropes(-45, -39, -181.8, y2, 1.5, 'z'); w.ropes(-187, -178.9, -46, y2, 1.8); k.box(-183, y2 - 0.2, -46.6, -180.4, y2, -44.6, 'wood', W);
  group([[-134, 38, 'ne'], [-120, 38, 'es']], 4.6, [['x', -131, -123, 38]], [[-134, 41, 'z-']]);
  // Village green: stalls, fire, throne of the chief, drums
  for (const [x, z, q, c] of [[-150, 14, 1, 0xc8643a], [-150, 19, 1, 0x2f7d74], [-142, 6, 0, 0xd8b04a], [-136, 0, 1, 0x8c5a9e]]) k.stall(x, z, q, c);
  t.thing('lm_totem_throne', -146, -8, 2, [1.4, 2.2, 0.95], 'wood'); k.prop('campfire', -146, k.h(-146, -3), -3, 0);
  for (const [x, z] of [[-150, -4], [-142, -5]]) { k.barrel(x, z, 0x8a5a38); } for (const [x, z] of [[-153, 9], [-139, -9], [-160, 39], [-176, 40]]) h.torch(x, z);
  k.sign(-127, k.h(-127, 18) + 1.7, 18, 0, 5, 0.9, 'VĚTVOV – OBEC BEZ VÝTAHU', '#5b3a1c', '#ffe7a8'); w.crags([[-129.4, 18.1, -124.6, 18.7, 1.3]]);
  for (const [x, z, q, w2] of [[-206, 22, 1, 5], [-198, 12, 0, 5], [-112, 28, 0, 5], [-128, 54, 1, 5]]) w.stack(x, z, q, w2);
  // Fields of the villagers
  for (const [a, b, c, d] of [[-140, 62, -118, 78], [-176, 66, -158, 82]]) { k.rect(a, b, c, d, 'dirt', { soft: 0.6, c: 0x7a5c3a }); k.areas.push([a, b, c, d]); t.yard(a, b, c, d, { h: 1.1, style: 'fence', gaps: [['n', a + 6, a + 11], ['s', c - 11, c - 6], ['e', b + 5, b + 10]] }); for (let x = a + 3; x < c - 2; x += 4) for (let z = b + 3; z < d - 2; z += 2.6) k.bush(x, z, k.range(0.8, 1.1), 'bigleaf'); }
  w.crags([[-240, -30, -232, -22, 4], [-238, 24, -231, 32, 3.6], [-112, -46, -105, -40, 3.2], [-105, -45, -102, -42, 1.6], [-166, -62, -158, -56, 3.4], [-158, -61, -155, -58, 1.7], [-206, 74, -200, 80, 2.6], [-94, 30, -88, 35, 2.6], [-228, -62, -221, -55, 3.2], [-96, 52, -90, 57, 3], [-216, -24 + 90, -211, 71 , 2.4]]);
  w.pile(-236, 62, 5, 1.2, 4.2); w.pile(-104, -78, 5, 1.2, 4.2); w.log(-164, -26, 9); w.log(-200, 36, 8); w.log(-112, 52, 9, 'z'); w.log(-150, -76, 9); w.log(-190, -72, 9, 'z'); w.log(-88, 72, 9); w.tower(-232, 0 - 6, 1, 2, { sign: 'HLÁSKA' });
}

function camp(k, t, w, h) {
  // Helipad, containers, pens and tents around the main camp
  const hx = 184, hz = -54, g = k.h(hx, hz);
  k.box(hx - 7, t.low(hx - 7, hz - 7, hx + 7, hz + 7) - 0.4, hz - 7, hx + 7, g + 0.9, hz + 7, 'concrete', 0x8d9199, { top: ['concrete', 0x9da1a8] });
  for (const [a, b, c, d] of [[-2.6, -3, -1.8, 3], [1.8, -3, 2.6, 3], [-1.8, -0.4, 1.8, 0.4]]) k.box(hx + a, g + 0.9, hz + b, hx + c, g + 0.92, hz + d, 'plain', 0xf2f2ee, { noCol: true });
  for (const s of [-1, 1]) h.steps(hx + s * 9.6, hz, s > 0 ? 'x-' : 'x+', g + 0.9, 4, 'concrete', 0x9da1a8, (g + 1.05 - k.h(hx + s * 9.6, hz)) / 2.6);
  k.areas.push([hx - 10, hz - 8, hx + 10, hz + 8]); for (const a of [-6.6, 6.6]) for (const b of [-6.6, 6.6]) k.prop('lampion', hx + a, g + 1.35, hz + b, 0, { c: 0xffd84a });
  t.thing('lm_generator', 172, -50, 1, [2.5, 1.5, 1.45], 'metal'); k.barrel(171, -46, 0xb03a2e); k.barrel(172, -45.4, 0xb03a2e); k.barrel(172.2, -46.6, 0x3b6ea8);
  for (const [a, b, q, c] of [[124, -46, 0, 0xc8642d], [128, -46, 0, 0x2f6b46], [126, -52, 1, 0x2f62a3], [194, 0, 0, 0x2f6b46], [194, -10, 0, 0xd8b04a], [146, 24 - 44, 0, 0x4d6b57], [212, -66, 0, 0xc8642d], [170, 44, 0, 0x2f62a3]]) t.container(a, b, q, c, t.low(a - 1.5, b - 1.5, a + 1.5, b + 1.5));
  // Pens: number three is empty, and the fence shows why
  for (const [a, b, c, d, gaps, text] of [[124, -28, 140, -14, [['s', 130, 134], ['e', -24, -20]], 'VÝBĚH 3 (UTEKLO TO)'], [196, -36, 210, -24, [['w', -32, -28], ['s', 202, 206]], 'VÝBĚH 4 (NEKRMIT)'], [120, 46, 136, 60, [['n', 126, 130], ['e', 52, 56]], 'KVARANTÉNA']]) {
    k.rect(a, b, c, d, 'dirt', { soft: 0.6, c: 0x84704c }); t.yard(a, b, c, d, { h: 2.2, style: 'iron', gaps }); k.areas.push([a, b, c, d]); k.sign((a + c) / 2 - 2, k.h((a + c) / 2, b) + 2.5, b - 0.1, 0, 5, 0.8, text, '#c8372d', '#ffffff', { thick: 0.06 });
    k.crate(a + 2.4, d - 2.4, 1.3); h.relic('rubble', c - 3, b + 3);
  }
  for (const [a, b, c] of [[132, -4, 0x5c6e4b], [138, -4, 0xc9bc98], [144, 6, 0x5c6e4b], [204 - 8, 26, 0xc9bc98], [128, 34, 0x5c6e4b], [134, 36, 0xc8743a]]) h.tent(a, b, c);
  k.prop('campfire', 135, k.h(135, 1), 1, 0); t.thing('lm_map_board', 146, 14, 2, [2.4, 2.2, 0.4], 'wood', { w: 2.4, h: 1.45 }); t.thing('lm_specimen_table', 154, -30, 0, [2.3, 1.2, 0.85], 'metal', { w: 2.3 });
  k.car(158, 20, 1, 0x4d6b57, true); k.car(196, 10, 0, 0x8a7a4a); k.car(112, -10, 0, 0x4d6b57);
  w.crags([[232, -30, 240, -22, 4], [226, 10, 234, 18, 3.4], [150, -72, 157, -66, 3], [157, -71, 160, -68, 1.5], [206, 54, 211, 60, 2.6], [88, -28, 95, -22, 3.2], [95, -27, 98, -24, 1.6], [90, -66, 97, -60, 3.4], [136, 66, 143, 72, 3], [220, -60 + 98, 226, 44, 3], [166, 68, 174, 74, 3.4], [174, 69, 177, 72, 1.7], [100, -96, 107, -90, 3]]);
  w.pile(236, -4, 5, 1.2, 4.2); w.pile(148, 66, 4, 1.2, 3.6); w.tower(218, -40 + 14, 3, 2, { sign: 'POZOROVATELNA' }); w.log(160, -90, 9); w.log(88, -46, 9, 'z'); w.log(116, 40 + 32, 9); w.log(200, -84, 9); w.log(108, -60, 8, 'z'); w.stack(152, 32, 0); w.stack(178, 34, 0);
}

function god(k, t, w, h) {
  // Way of the pilgrims from the ring road to the mouth
  k.path([[-165, 180], [-165, 219]], 8, 'stone', { soft: 1, tex: 'cobble', c: 0x8f8b6c }); k.areas.push([-170, 180, -160, 220]);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const x = -165 + s * 6.4, z = 186 + i * 8; if (i % 2) h.torch(x, z); else h.idol(x, z, 1.1, -s * PI / 2, 1.1); }
  k.sign(-158, k.h(-158, 215) + 1.7, 215, 0, 4.6, 0.8, 'KVAKOTL VIDÍ VŠE', '#7a2f2a', '#ffe7a8'); w.crags([[-160.2, 215.1, -155.8, 215.7, 1.3]]);
  // Circle of offerings and a small shrine of skulls
  w.henge(-198, 200, 8, 9, 3.4, 0x9a9478); for (const [x, z] of [[-201, 197], [-195, 203]]) h.relic('offering', x, z);
  w.warren(-212, 140, ['####', '#c.#', '..l.', '#.b#', '#.##'], { h: 3, tops: [4.8, 6.2], c: ROCK, crystals: [0xff7a4a, 0x4ef0a8] });
  maze(k, t);
  h.ruin(-134, 100, -122, 110, 3.4, [['s', -130, -127], ['n', -128, -125]]); h.ruin(-190, 212 - 26, -180, 196, 2.8, [['e', 189, 192], ['n', -187, -184]]); h.ruin(-84, 138, -72, 150, 3.6, [['w', 142, 145], ['s', -79, -76], ['e', 144, 147]]);
  for (const [x, z, q, s] of [[-150, 184, 0, 'statue'], [-180, 146, 1, 'broken_col'], [-152, 142, 0, 'rubble'], [-184, 160, 0, 'statue'], [-96, 128, 1, 'broken_col'], [-90, 172, 0, 'statue']]) h.relic(s, x, z, q);
  w.crags([[-240, 180, -232, 188, 4], [-160, 100, -152, 106, 3.2], [-152, 101, -149, 104, 1.6], [-176, 132, -170, 138, 2.8], [-238, 110, -230, 118, 3.6], [-88, 112 - 20, -81, 98, 3], [-120, 230, -112, 236, 3.6], [-112, 231, -109, 234, 1.8], [-196, 232, -188, 239, 3.8], [-62, 196, -56, 202, 2.8], [-86, 124, -80, 130, 2.6], [-74, 230, -67, 236, 3.2], [-240, 220, -232, 228, 4]]);
  w.pile(-222, 236, 5, 1.2, 4.2); w.pile(-108, 96, 4, 1.2, 3.8); w.tower(-218, 98, 1, 2, { sign: 'STRÁŽ BOHA' }); w.log(-140, 232, 9); w.log(-214, 186, 9, 'z'); w.log(-172, 112, 9); w.log(-60, 126, 9); w.log(-70, 184, 8, 'z'); w.stack(-134, 206, 1);
}

/** Bamboo maze: green walls 3.4 m high with canes above them on a grid of 4 m, a clearing with an idol in the middle. */
function maze(k, t) {
  const [x0, z0, x1, z1] = BAMBOO, S = 4, nx = (x1 - x0) / S, nz = (z1 - z0) / S, seen = new Set(), open = new Set(), key = (i, j) => j * nx + i, wall = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  k.rect(x0 - 1, z0 - 1, x1 + 1, z1 + 1, 'dirt', { soft: 1, c: 0x86724a }); k.areas.push([x0 - 1.5, z0 - 1.5, x1 + 1.5, z1 + 1.5]);
  const go = (i, j) => {
    seen.add(key(i, j));
    const ways = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let n = 3; n > 0; n--) { const m = Math.floor(k.rand() * (n + 1)); [ways[n], ways[m]] = [ways[m], ways[n]]; }
    for (const [a, b] of ways) { const u = i + a, v = j + b; if (u >= 0 && v >= 0 && u < nx && v < nz && !seen.has(key(u, v))) { open.add(wall(key(i, j), key(u, v))); go(u, v); } }
  };
  go(0, 0);
  // Loops, so that nobody is caught in a dead end, and the clearing
  for (let i = 0; i < nx * nz * 0.42; i++) { const a = Math.floor(k.rand() * (nx - 1)), b = Math.floor(k.rand() * (nz - 1)); open.add(wall(key(a, b), k.rand() < 0.5 ? key(a + 1, b) : key(a, b + 1))); }
  const ci = nx >> 1, cj = nz >> 1, mid = (i, j) => Math.abs(i - ci) < 2 && Math.abs(j - cj) < 2;
  const gate = { n: [2, 8], s: [3, 9], w: [3, 8], e: [2, 9] };
  const line = (v, at, a, b) => { // one run of wall
    const y = k.h(v ? at : a, v ? a : at), r = v ? [at - 0.45, a - 0.45, at + 0.45, b + 0.45] : [a - 0.45, at - 0.45, b + 0.45, at + 0.45];
    t.crag(...r, y + 3.4, { c: 0x6f8f3a, top: 0x93b04c, soft: true, tag: 'grass' });
    for (let p = a; p <= b; p += 1.3) { const o = k.range(-0.25, 0.25), x = v ? at + o : p, z = v ? p : at + o; k.prop('pole', x, y + 0.2, z, 0, { h: k.range(4.4, 6.6), r: 0.07, c: k.pick([0x9fb548, 0x86a83c, 0xb5b85a]) }); }
  };
  for (const v of [true, false]) for (let m = 0; m <= (v ? nx : nz); m++) {
    const len = v ? nz : nx; let from = -1;
    for (let p = 0; p <= len; p++) {
      const edge = m === 0 || m === (v ? nx : nz), a = v ? [m - 1, p] : [p, m - 1], b = v ? [m, p] : [p, m];
      const shut = p < len && (edge ? !gate[v ? (m ? 'e' : 'w') : m ? 's' : 'n'].includes(p) : !open.has(wall(key(...a), key(...b))) && !(mid(...a) && mid(...b)));
      if (shut && from < 0) from = p;
      if (!shut && from >= 0) { line(v, (v ? x0 : z0) + m * S, (v ? z0 : x0) + from * S, (v ? z0 : x0) + p * S); from = -1; }
    }
  }
  const cx = x0 + (ci + 0.5) * S, cz = z0 + (cj + 0.5) * S, y = k.h(cx, cz);
  k.box(cx - 1.6, y - 0.3, cz - 1.6, cx + 1.6, y + 0.45, cz + 1.6, 'stone', ST[1], MOSS); k.box(cx - 0.9, y + 0.45, cz - 0.9, cx + 0.9, y + 1.1, cz + 0.9, 'stone', ST[2], MOSS); k.prop('idol', cx, y + 1.1, cz, 0, { s: 1.3 }); k.cylinder(cx, cz, y + 1.1, y + 3, 0.7, 'stone');
  for (const [px, q] of [[x0 + 2.5 * S, 0], [x0 + 3.5 * S, 2]]) k.sign(px + (q ? 6 : 6), k.h(px, q ? z1 : z0) + 2.4, q ? z1 + 0.6 : z0 - 0.6, q, 5.4, 0.9, q ? 'BLUDIŠTĚ (VÝCHOD?)' : 'BAMBUSOVÉ BLUDIŠTĚ', '#2f6b46', '#ffffff', { thick: 0.1 });
}

function swamp(k, t, w, h, { ISLANDS, SWAMP, WATER, D, stream, field }) {
  // Two bridges for the truck: wood in the middle of the map, stone on the ring road
  w.bridge('x', 6, 30, 112, D, -1.3, { wide: 8.2 }); w.bridge('x', -14, 14, 222, D, -1.3, { wide: 8.4, mat: 'stone', c: ST[0] });
  // Footbridges from bank to bank over the islands
  for (const [axis, a, b, at] of [['x', -44, -26, 150], ['x', -18, 0, 146.5], ['x', 8, 42, 146.5], ['x', 38, 58, 157], ['z', 162, 180, 35], ['x', 27, 35.9, 180], ['x', -15, 18, 182], ['z', 154, 175, -21], ['x', -46, -25, 178], ['z', 190, 204, 21], ['z', 128, 141, 5]]) h.plank(axis, a, b, at);
  for (const [x, z] of [[-26, 154], [-24, 146], [9, 141], [40, 152], [-15, 185], [27, 188], [46, 141]]) t.tree('mangrove', x, z, k.range(1.1, 1.5));
  for (let i = 0; i < 260; i++) { const x = k.range(-42, 60), z = k.range(126, 204), g = k.h(x, z); if (g > -0.85 && g < 0.35 && stream.dist(x, z) > 6 && field.dist(x, z) > 6 && k.free(x, z, 1.7)) { if (i % 6 === 0) t.tree('mangrove', x, z, k.range(0.9, 1.4)); else k.bush(x, z, k.range(0.9, 1.5), i % 3 ? 'reed' : 'bigleaf'); } }
  // Island of lanterns, boats, a tower on the south-eastern island, bones of something big
  for (const [x, z] of [[-20, 147], [2, 152], [40, 160], [-22, 184], [18, 187], [44, 137]]) { const y = k.h(x, z); k.prop('pole', x, y - 0.3, z, 0, { h: 2.7, r: 0.08, c: DARK }); k.cylinder(x, z, y - 0.3, y + 2.4, 0.08, 'wood'); k.prop('lampion', x, y + 2.3, z, 0, { c: 0x9fff8a }); }
  for (const [x, z, a, c] of [[-14, 143, 0.7, 0x4d6b57], [26, 150, 1.2, 0x8a4b38], [44, 176, 0.2, 0x2f7d74], [-32, 172, 2, 0xc8642d]]) { const g = Math.max(k.h(x, z), WATER - 0.2); k.prop('rowboat', x, g, z, a, { c }); k.solid(x - 0.9, g, z - 1.2, x + 0.9, g + 0.7, z + 1.2, 'wood'); }
  w.tower(22, 184, 2, 2, { sign: 'KOMÁŘÍ HLÍDKA' });
  { const x = -20, z = 180, y = k.h(x, z); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { k.prop('pole', x - 3 + i * 2.2, y - 0.2, z + s * 1.6, 0, { h: 2.6 - Math.abs(i - 1.5) * 0.4, r: 0.13, c: 0xe9e2cf }); k.cylinder(x - 3 + i * 2.2, z + s * 1.6, y, y + 2.2, 0.15, 'stone'); } k.prop('bone', x, y + 0.45, z, 0, { s: 3, c: 0xe9e2cf }); k.solid(x - 3, y, z - 0.6, x + 3, y + 1, z + 0.6, 'stone'); }
  k.sign(-52 + 10.4, k.h(-42, 142) + 1.7, 142, 3, 5, 0.8, 'NEVSTUPOVAT – BUBLÁ TO', '#c8372d', '#ffffff'); w.crags([[-42.4, 139.6, -41.7, 144.4, 1.3]]);
  w.crags([[-66, 146, -60, 152, 2.8], [50, 206, 56, 211, 2.6], [-30, 206, -24, 211, 2.8], [-24, 207, -21, 210, 1.4], [74, 122, 81, 128, 3.2], [-62, 236, -54, 242, 3.6], [44, 236, 52, 242, 3.4], [52, 237, 55, 240, 1.7], [-34, 98, -28, 103, 2.6], [40, 92, 46, 97, 2.6], [90, 176, 97, 182, 3], [80, 100, 86, 105, 2.6], [96, 118, 102, 123, 2.6]]);
  w.pile(-32, 238, 5, 1.2, 4.2); w.pile(84, 190, 4, 1.2, 3.6); w.log(34, 102, 9); w.log(-18, 104, 9); w.log(40, 212, 9); w.log(-40, 206, 8, 'z'); w.log(78, 106, 9, 'z'); w.log(94, 232, 9); w.stack(56, 124, 0); w.stack(-60, 178, 1); h.relic('statue', 48, 116); h.relic('broken_col', -14, 124); h.relic('rubble', 52, 194);
}

function city(k, t, w, h) {
  // Square with a dry fountain, four gates and the ruins of eight houses around it
  const [a, b, c, d] = PLAZA, mx = (a + c) / 2, mz = (b + d) / 2;
  k.rect(a - 4, b - 4, c + 4, d + 4, 'stone', { tex: 'cobble', c: 0x8f8b6c, soft: 1.5 }); k.areas.push([a - 2, b - 2, c + 2, d + 2]);
  for (const pts of [[[126, 159], [150, 159]], [[182, 159], [221, 159]], [[166, 172], [166, 218]], [[166, 146], [166, 112], [204, 104]]]) { k.path(pts, 6, 'stone', { soft: 1, tex: 'cobble', c: 0x8f8b6c }); for (let i = 1; i < pts.length; i++) { const [p, q] = [pts[i - 1], pts[i]]; k.areas.push([Math.min(p[0], q[0]) - 2.6, Math.min(p[1], q[1]) - 2.6, Math.max(p[0], q[0]) + 2.6, Math.max(p[1], q[1]) + 2.6].map((v, j) => (i === 2 ? [166, 106, 180, 112][j] : v))); } }
  { const y = k.h(mx, mz); k.box(mx - 3, y - 0.4, mz - 3, mx + 3, y + 0.7, mz + 3, 'stone', ST[1], MOSS); k.box(mx - 1.6, y + 0.7, mz - 1.6, mx + 1.6, y + 1.7, mz + 1.6, 'stone', ST[2], MOSS); k.prop('idol', mx, y + 1.7, mz, 0, { s: 2.2 }); k.cylinder(mx, mz, y + 1.7, y + 5, 1.2, 'stone'); }
  for (const [x, z] of [[a, b], [c, b], [a, d], [c, d]]) for (const [p, q, r] of [[0, 0, 4.4], [4, 0, 2.6], [0, 4, 3.6]]) h.column(x + (x === a ? p : -p), z + (z === b ? q : -q), r);
  for (const [x, z, v] of [[148, 159, 1], [186, 159, 1], [166, 143, 0], [166, 177, 0]]) { const y = k.h(x, z); for (const s of [-3.8, 3.8]) { const px = v ? x : x + s, pz = v ? z + s : z; k.box(px - 0.8, y - 0.8, pz - 0.8, px + 0.8, y + 4.4, pz + 0.8, 'stone', ST[2]); } if (v) k.box(x - 1, y + 4.4, z - 5, x + 1, y + 5.3, z + 5, 'stone', ST[0], MOSS); else k.box(x - 5, y + 4.4, z - 1, x + 5, y + 5.3, z + 1, 'stone', ST[0], MOSS); }
  k.sign(146.9, k.h(148, 159) + 4.85, 159, 1, 6.4, 0.7, 'KVAKTITLÁN – ZTRACENÉ MĚSTO', '#5b3a1c', '#ffe7a8');
  for (const r of [
    [130, 140, 144, 152, 4.2, [['e', 145, 148], ['s', 135, 138], ['w', 143, 146]]], [130, 164, 144, 176, 3.6, [['e', 169, 172], ['n', 134, 137]]], [192, 164, 206, 176, 4.4, [['w', 168, 171], ['s', 197, 200]]], [150, 122, 160, 136, 4, [['e', 127, 130], ['n', 153, 156]]],
    [174, 122, 186, 134, 3.6, [['w', 126, 129], ['s', 179, 182]]], [174, 184, 188, 196, 4.2, [['w', 188, 191], ['e', 190, 193], ['n', 180, 183]]], [194, 190, 206, 200, 3, [['n', 199, 202], ['w', 193, 196]], ST[0]], [130, 116, 142, 128, 3.2, [['s', 134, 137], ['e', 120, 123]], ST[2]],
  ]) h.ruin(...r);
  // Palace one can enter, with a terrace on its roof
  t.shell(192, 140, 206, 154, { h: 3.6, c: ST[1], mat: 'stone', doors: [['w', 147], ['s', 199], ['n', 197]], inside: 'hall', floor: ['stone', 0x8f8b6c], windows: true, stairs: 'e', sign: ['w', 'PALÁC (ZAVŘENO 900 LET)', '#5b3a1c', '#ffe7a8'] }); k.areas.push([190, 138, 210, 156]);
  // Theatre: five rows of steps around a stage
  const sx = 148, sz = 198, y = t.high(sx - 12, sz - 9, sx + 12, sz + 9), st = t.low(sx - 12, sz - 9, sx + 12, sz + 9) - 0.6;
  k.areas.push([sx - 13, sz - 10, sx + 13, sz + 10]);
  for (let i = 0; i < 5; i++) { const s = 5 + i * 1.5, e = s + 1.5, top = y + 0.35 + i * 0.42, col = ST[i % 3]; k.box(sx - e, st, sz - 7, sx - s, top, sz + 2 + i * 1.5, 'stone', col, MOSS); k.box(sx + s, st, sz - 7, sx + e, top, sz + 2 + i * 1.5, 'stone', col, MOSS); k.box(sx - e, st, sz + 2 + i * 1.5, sx + e, top, sz + 3.5 + i * 1.5, 'stone', col, MOSS); }
  k.box(sx - 4, st, sz - 8, sx + 4, y + 0.4, sz - 4.6, 'stone', ST[2], { top: ['stone', ST[0]] }); for (const s of [-3, 3]) h.column(sx + s, sz - 9, 3.4);
  // Aqueduct over the northern houses: a way along its top
  const at = 112, top = Math.max(...[128, 146, 178, 198].map((x) => k.h(x, at))) + 5.2;
  for (const [p, q] of [[128, 146], [146, 158], [172, 186], [186, 200]]) { k.box(p, top - 0.6, at - 1.3, q, top, at + 1.3, 'stone', ST[1], MOSS); for (const x of [p + 1, q - 1]) k.box(x - 0.7, t.low(x - 1, at - 1, x + 1, at + 1) - 0.6, at - 1.1, x + 0.7, top - 0.6, at + 1.1, 'stone', ST[0]); for (const s of [-1, 1]) if ((p + s) % 4) k.prop('vine', (p + q) / 2, top, at + s * 1.33, s > 0 ? PI : 0, { w: 2.4, h: 2.4 }); }
  h.steps(120.6, at, 'x+', top, 2.4, 'stone', ST[2], (top - k.h(120.6, at) + 0.15) / 7.4); h.steps(199, at + 1.3 + 8, 'z-', top, 2, 'stone', ST[2], (top - k.h(199, at + 9.3) + 0.15) / 8); w.ropes(158, 172, at, top, 1.8);
  for (const [x, z, q, s] of [[156, 180, 0, 'statue'], [176, 178, 1, 'broken_col'], [188, 180, 0, 'rubble'], [150, 140, 0, 'offering'], [188, 116, 1, 'statue'], [200, 128, 0, 'broken_col'], [128, 134, 1, 'statue'], [170, 206, 0, 'rubble'], [212, 182, 1, 'statue']]) h.relic(s, x, z, q);
  w.crags([[234, 130, 241, 138, 3.8], [236, 196, 243, 204, 4], [190, 206, 197, 211, 2.6], [130, 206, 136, 211, 2.4], [150, 232, 158, 238, 3.6], [158, 233, 161, 236, 1.8], [204, 228, 212, 234, 3.4], [100, 200, 107, 206, 3], [100, 164, 106, 170, 2.8], [140, 84, 147, 90, 3.2], [147, 85, 150, 88, 1.6], [226, 100, 233, 107, 3.4], [102, 80, 107, 85, 2.4]]);
  w.pile(224, 226, 5, 1.2, 4.2); w.pile(160, 92, 4, 1.2, 3.8); w.tower(234, 170, 3, 2, { sign: 'PRŮVODCE ZDARMA' }); w.log(176, 236, 9); w.log(104, 138, 9, 'z'); w.log(128, 90, 9); w.log(238, 90, 8, 'z'); w.stack(124, 192, 1); h.tent(136, 184, 0xc8743a); h.tent(200, 212, 0x6f8a4a); h.tent(240 - 12, 146, 0xc9bc98);
}

/** Forest outside of the core: giants and palms in groves, undergrowth everywhere, mangroves and reeds at the water. */
export function wilderness(k, t, w, { stream, WATER, LAKE, SWAMP }) {
  const wet = (x, z) => k.h(x, z) < 0.12 || stream.dist(x, z) < 9;
  const near = (o, x, z, m) => Math.hypot((x - o.x) / o.rx, (z - o.z) / o.rz) < m;
  const grove = (x, z) => Math.sin(x * 0.055 + 2) * Math.cos(z * 0.061 + 1) + 0.5 * Math.sin(x * 0.13 + z * 0.1);
  const dense = (x, z) => {
    if (Math.max(Math.abs(x), Math.abs(z)) > 238) return 1;
    if (x > 122 && z > 104 && x < 210 && z < 214) return 0.14; // the lost city
    if (x > 110 && z < -120 && x < 214) return 0.4;           // the clearing of the wreck
    return 0.3 + 0.6 * smooth(-0.3, 0.6, grove(x, z));
  };
  w.grow(4200, 5.8, 2.2, (x, z) => (wet(x, z) || k.rand() > dense(x, z) ? null : near(SWAMP, x, z, 1.35) ? ['*mangrove', k.range(1, 1.5)] : k.rand() < 0.5 ? ['kapok', k.range(0.8, 1.45)] : ['palm', k.range(0.85, 1.4)]), { core: 81 });
  w.grow(600, 5.6, 1.5, (x, z) => (wet(x, z) ? null : ['rock', k.range(0.5, 1.6)]), { core: 81 });
  w.grow(6500, 4.4, 0.5, (x, z) => { const y = k.h(x, z); return y < WATER - 0.1 ? null : y < 0.1 ? (k.rand() < 0.8 ? ['reed', k.range(0.9, 1.4)] : null) : [k.pick(['fern', 'fern', 'bigleaf', 'jungleBush', 'jungleBush']), k.range(0.75, 1.5)]; }, { core: 80, under: true });
}
