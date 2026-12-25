// Pieces of the big dog park and the big bay on top of kit, parts and town: level ground, winding roads, tents, mazes, sheds, bridges, cliffs.
// Everything solid gets its collider together with its prop; heights are always taken from the ground below.

import { lerp, smooth } from './kit.js';
import { LANDMARKS } from './lots.js';

const PI = Math.PI;

// Both are asked for every sample of the terrain, hence plain loops without destructuring.
/** Level places [x0, z0, x1, z1, y, blend = 8] pulled out of the terrain h at (x, z); later ones win. */
export function level(list, x, z, h) {
  for (let i = 0; i < list.length; i++) {
    const r = list[i], b = r.length > 5 ? r[5] : 8, dx = x < r[0] ? r[0] - x : x > r[2] ? x - r[2] : 0;
    if (dx >= b) continue;
    const dz = z < r[1] ? r[1] - z : z > r[3] ? z - r[3] : 0;
    if (dz >= b) continue;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d < b) h = lerp(h, r[4], 1 - smooth(0, b, d));
  }
  return h;
}
/** Hills [x, z, radius, height, flat = part of the radius that stays level]. */
export function hills(list, x, z) {
  let h = 0;
  for (let i = 0; i < list.length; i++) {
    const a = list[i], r = a[2], dx = x - a[0], dz = z - a[1], d = dx * dx + dz * dz;
    if (d < r * r) h += a[3] * smooth(1, a.length > 4 ? a[4] : 0.1, Math.sqrt(d) / r);
  }
  return h;
}

export function createScenery(k, p, t) {
  const turn = (x, z, q, lx, lz) => { const c = [1, 0, -1, 0][q & 3], s = [0, 1, 0, -1][q & 3]; return [x + lx * c + lz * s, z - lx * s + lz * c]; };
  const s = {
    turn,
    /** Winding road along curve points [x, z, ...]; random placement keeps off it. */
    trail(pts, w = 7, type = 'dirt', opt = { soft: 0.6 }) {
      k.path(pts.map(([x, z]) => [x, z]), w, type, opt);
      s.reserve(pts, w);
    },
    reserve(pts, w) {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      const r = w / 2, put = () => k.areas.push([x0 - r, z0 - r, x1 + r, z1 + r]);
      for (let i = 0; i < pts.length; i++) { // boxes as long as they stay narrow
        const [x, z] = pts[i], a = Math.min(x0, x), b = Math.min(z0, z), c = Math.max(x1, x), d = Math.max(z1, z);
        if (i && Math.min(c - a, d - b) > 3) { put(); const [u, v] = pts[i - 1]; x0 = Math.min(u, x); z0 = Math.min(v, z); x1 = Math.max(u, x); z1 = Math.max(v, z); } else { x0 = a; z0 = b; x1 = c; z1 = d; }
      }
      put();
    },
    /** Lamps on alternating sides of a road, where there is room. */
    lampsAlong(pts, { every = 30, off = 4.8 } = {}) {
      let left = every / 2, side = 1;
      for (let i = 1; i < pts.length; i++) {
        const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az);
        for (; left < l; left += every) { const f = left / l, x = lerp(ax, bx, f) - (bz - az) / l * off * side, z = lerp(az, bz, f) + (bx - ax) / l * off * side; if (k.free(x, z, 0.35, 5)) p.lamp(x, z); side = -side; }
        left -= l;
      }
    },
    /** Landmark `name` on a reserved place of its own size (or w x d while it does not exist); other(lot) builds something simple instead. */
    landmark(id, name, x, z, q, { w = 40, d = 30, ground = 'stone', c, tex = 'slabs', other } = {}) {
      const L = LANDMARKS[name], lot = t.lot(id, x, z, q, L ? L.w : w, L ? L.d : d), W = (q & 1 ? lot.d : lot.w) / 2, D = (q & 1 ? lot.w : lot.d) / 2;
      if (ground) k.rect(x - W, z - D, x + W, z + D, ground, { c, tex, soft: 0.3 });
      if (L) { lot.landmark = name; L.build(k, x, z, q, lot.y); } else other?.(lot);
      return lot;
    },
    /** Ridge tent, solid, with a dark entrance; l long, w wide. */
    tent(x, z, q = 0, c = 0xc8643a, w = 3, l = 4, h = 2) {
      const y = k.h(x, z) - 0.05, along = q & 1, [a, b] = along ? [l / 2, w / 2] : [w / 2, l / 2], o = { side: ['plain', c], tag: 'cloth' };
      if (along) { k.ramp(x - a, y, z - b, x + a, y + h, z, 'z+', 'cloth', c, o); k.ramp(x - a, y, z, x + a, y + h, z + b, 'z-', 'cloth', c, o); } else { k.ramp(x - a, y, z - b, x, y + h, z + b, 'x+', 'cloth', c, o); k.ramp(x, y, z - b, x + a, y + h, z + b, 'x-', 'cloth', c, o); }
      const [ex, ez] = turn(x, z, q, 0, -l / 2 - 0.03); k.prop('hole', ex, y + 0.02, ez, q * PI / 2, { s: h * 0.36 });
    },
    /** Hedge maze of n x m cells of c metres with its north-west corner at (X, Z), a gate in the middle of each side and few dead ends. */
    maze(X, Z, n, m, { c = 4, h = 2.4, colour, extra = 0.35, hole } = {}) {
      const T = 0.42, E = [], S = [], seen = new Set(), ci = n >> 1, cj = m >> 1, stack = [[ci, cj]];
      for (let i = 0; i < n; i++) { E.push(Array(m).fill(true)); S.push(Array(m).fill(true)); }
      seen.add(`${ci},${cj}`);
      while (stack.length) {
        const [i, j] = stack.at(-1), free = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => i + a >= 0 && j + b >= 0 && i + a < n && j + b < m && !seen.has(`${i + a},${j + b}`));
        if (!free.length) { stack.pop(); continue; }
        const [a, b] = k.pick(free);
        if (a) E[Math.min(i, i + a)][j] = false; else S[i][Math.min(j, j + b)] = false;
        seen.add(`${i + a},${j + b}`); stack.push([i + a, j + b]);
      }
      for (let q = 0; q < n * m * extra; q++) { const i = Math.floor(k.rand() * (n - 1)), j = Math.floor(k.rand() * (m - 1)); if (q % 2) E[i][j] = false; else S[i][j] = false; }
      if (hole) for (let i = ci - hole; i <= ci + hole; i++) for (let j = cj - hole; j <= cj + hole; j++) { if (i < ci + hole) E[i][j] = false; if (j < cj + hole) S[i][j] = false; }
      const runs = (count, solid, put) => { let from = -1; for (let i = 0; i <= count; i++) { const on = i < count && solid(i); if (on && from < 0) from = i; if (!on && from >= 0) { put(from, i); from = -1; } } };
      for (let i = -1; i < n; i++) runs(m, (j) => (i < 0 || i === n - 1 ? j !== cj : E[i][j]), (a, b) => p.hedge(X + (i + 1) * c - T, Z + a * c - T, X + (i + 1) * c + T, Z + b * c + T, h, colour));
      for (let j = -1; j < m; j++) runs(n, (i) => (j < 0 || j === m - 1 ? i !== ci : S[i][j]), (a, b) => p.hedge(X + a * c + T, Z + (j + 1) * c - T, X + b * c - T, Z + (j + 1) * c + T, h - 0.05, colour));
      k.areas.push([X - 1, Z - 1, X + n * c + 1, Z + m * c + 1]);
      return [X + (ci + 0.5) * c, Z + (cj + 0.5) * c];
    },
    /** Wooden lookout with stairs and a roof: a deck of size x size metres, `h` metres up. */
    lookout(x, z, q = 0, h = 4.8, { size = 4, c = 0xa87a48, roof = 0xa65a3e } = {}) {
      const y = k.h(x, z), r = size / 2, box = (a, b, d, e, y0, y1, col) => { const [ax, az] = turn(x, z, q, a, b), [bx, bz] = turn(x, z, q, d, e); k.box(Math.min(ax, bx), y0, Math.min(az, bz), Math.max(ax, bx), y1, Math.max(az, bz), 'wood', col ?? c); };
      for (const a of [-r + 0.15, r - 0.15]) for (const b of [-r + 0.15, r - 0.15]) box(a - 0.15, b - 0.15, a + 0.15, b + 0.15, y - 0.3, y + h + 2.5, 0x6e5236);
      box(-r, -r, r, r, y + h - 0.25, y + h);
      box(-r, -r, r, -r + 0.12, y + h, y + h + 0.95); box(-r, -r + 0.12, -r + 0.12, r, y + h, y + h + 0.95); box(-r + 0.12, r - 0.12, r, r, y + h, y + h + 0.95);
      const e = r + 0.4, a = y + h + 2.4;
      for (const [d, dir] of [[-1, 'z+'], [1, 'z-']]) { k.prop('tileroof', x, a, z + d * e / 2, 0, { sx: e * 2, sy: 1.3, sz: e, dir, c: roof, side: c }); k.colliders.push({ t: 'ramp', min: [x - e, a, Math.min(z, z + d * e)], max: [x + e, a + 1.3, Math.max(z, z + d * e)], dir, tag: 'wood' }); }
      const levels = Math.max(1, Math.round(h / 2.4)), rise = h / levels, run = Math.max(3.6, rise * 1.7), [sx, sz] = turn(x, z, q, r + 0.02, levels % 2 ? -r - run + 1.6 : -r + 1.6);
      k.zigzag(sx, sz, q, levels, rise, run, 1.5, 'wood', 0xb98d55, y);
      return y + h;
    },
    /** Wooden or stone bridge along an axis: a deck between two ramps, with rails. Its ramps start on the ground at both ends. */
    bridge(x, z, axis, span, w, y, { ramp = 5, mat = 'wood', c = 0xa9794a, rail = 0x8a6540, bed = -2.6, piers = 3 } = {}) {
      const X = axis === 'x', e = span / 2, r = w / 2;
      const box = (a, b, d, f, y0, y1, m, col) => (X ? k.box(x + a, y0, z + b, x + d, y1, z + f, m, col) : k.box(x + b, y0, z + a, x + f, y1, z + d, m, col));
      box(-e, -r, e, r, y - 0.4, y, mat, c);
      for (const g of [-1, 1]) {
        const ex = X ? x + g * (e + ramp) : x, ez = X ? z : z + g * (e + ramp), y0 = Math.min(y - 0.2, k.h(ex, ez) - 0.12), a = g < 0 ? -e - ramp : e, b = g < 0 ? -e : e + ramp;
        if (X) k.ramp(x + a, y0, z - r, x + b, y, z + r, g < 0 ? 'x+' : 'x-', mat, c); else k.ramp(x - r, y0, z + a, x + r, y, z + b, g < 0 ? 'z+' : 'z-', mat, c);
        box(a, -r + 0.1, b, r - 0.1, bed, y0, mat === 'wood' ? 'stone' : mat, 0x9a8f7c);
        box(-e, g * r - 0.13, e, g * r + 0.13, y, y + 0.9, mat, rail);
      }
      for (let i = 0; i < piers; i++) { const a = lerp(-e, e, (i + 1) / (piers + 1)); box(a - 0.35, -r + 0.2, a + 0.35, r - 0.2, bed, y - 0.4, mat, rail); }
    },
    /** Deck on piles with an optional ladder ramp at the start: a pier. */
    pier(x0, z0, x1, z1, y = 1.1, { c = 0xa9794a, bed = -2.4 } = {}) {
      k.box(x0, y - 0.25, z0, x1, y, z1, 'wood', c);
      const nx = Math.max(1, Math.round((x1 - x0) / 5)), nz = Math.max(1, Math.round((z1 - z0) / 5));
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { if (i % nx && j % nz) continue; const a = lerp(x0 + 0.15, x1 - 0.15, i / nx), b = lerp(z0 + 0.15, z1 - 0.15, j / nz); k.box(a - 0.14, bed, b - 0.14, a + 0.14, y + ((i + j) % 2 ? 0.02 : 0.6), b + 0.14, 'wood', 0x6e5236); }
    },
    /** Glass house with a door at both ends (along z). */
    greenhouse(x0, z0, x1, z1) {
      const y = k.h((x0 + x1) / 2, (z0 + z1) / 2), m = Math.floor((x0 + x1) / 4) * 2 + 1, c = 0xb9d8d2, o = { tag: 'glass' };
      k.rect(x0, z0, x1, z1, 'dirt', { c: 0x8a6a4a });
      k.box(x0, y, z0, x0 + 0.15, y + 2.2, z1, 'plain', c, o); k.box(x1 - 0.15, y, z0, x1, y + 2.2, z1, 'plain', c, o);
      for (const z of [z0, z1 - 0.15]) { k.box(x0 + 0.15, y, z, m - 0.8, y + 2.2, z + 0.15, 'plain', c, o); k.box(m + 0.8, y, z, x1 - 0.15, y + 2.2, z + 0.15, 'plain', c, o); }
      const r = { side: ['plain', c], tag: 'glass' }; k.box(x0, y + 2.2, z0, x1, y + 2.35, z1, 'plain', 0xe8f2ee, o);
      k.ramp(x0, y + 2.35, z0, (x0 + x1) / 2, y + 3.3, z1, 'x+', 'plain', 0xcfe4de, r); k.ramp((x0 + x1) / 2, y + 2.35, z0, x1, y + 3.3, z1, 'x-', 'plain', 0xcfe4de, r);
      for (let z = z0 + 1; z < z1 - 1; z += 0.8) for (const x of [x0 + 0.9, x1 - 0.9]) p.plant('flowers', x, z, 0.9);
    },
    /** Vegetable bed. */
    bed(x0, z0, x1, z1, plant = 'flowers') {
      const y = k.h((x0 + x1) / 2, (z0 + z1) / 2);
      k.box(x0, y - 0.2, z0, x1, y + 0.32, z1, 'wood', 0x7b5230, { top: ['plain', 0x5a4030] });
      const X = x1 - x0 > z1 - z0, n = Math.max(2, Math.floor((X ? x1 - x0 : z1 - z0) / 0.9));
      for (let i = 0; i < n; i++) { const f = (i + 0.5) / n; p.plant(plant, X ? lerp(x0, x1, f) : (x0 + x1) / 2, X ? (z0 + z1) / 2 : lerp(z0, z1, f), 0.8, y + 0.28); }
    },
    /** Heap of car wrecks: n on top of each other. */
    wrecks(x, z, q, n, y = k.h(x, z)) {
      const C = [0x8a4b38, 0x6b6f76, 0x9a7a4a, 0x4d6b57, 0x7a3a34, 0x5a6d82, 0xa89a8a];
      for (let i = 0; i < n; i++) { k.prop('car', x + (i ? k.range(-0.15, 0.15) : 0), y + i * 1.12, z, q * PI / 2 + (i ? k.range(-0.09, 0.09) : 0) + (i % 2 ? PI : 0), { c: k.pick(C) }); }
      k.local(x, z, q, -0.95, y, -2.1, 0.95, y + (n - 1) * 1.12 + 0.86, 2.1, 'metal'); k.local(x, z, q, -0.76, y + (n - 1) * 1.12 + 0.86, -1.1, 0.76, y + (n - 1) * 1.12 + 1.4, 1.1, 'metal');
    },
    /** Pile of old tyres. */
    tyres(x, z, n = 3, y = k.h(x, z)) {
      for (let i = 0; i < n; i++) k.prop('pole', x + (i % 2 ? 0.06 : -0.05), y + i * 0.3, z, i, { h: 0.27, r: 0.55, c: 0x2c2d31 });
      k.cylinder(x, z, y, y + n * 0.3, 0.55, 'metal');
    },
    /** Something to hide behind, at random places of a rectangle: kinds of rock, crate, bush, log, barrel, bale, table. */
    clutter(rect, n, kinds, { clear = () => true, gap = 1.9, c } = {}) {
      k.scatter(n * 3, rect, (x, z) => n > 0 && clear(x, z) && k.free(x, z, gap), (x, z) => {
        const y = k.h(x, z), kind = k.pick(kinds); n--;
        if (kind === 'rock') { const r = k.range(0.8, 1.7); k.rock(x, z, r, r * k.range(0.7, 1.2), y, c); }
        else if (kind === 'crate') k.crate(x, z, k.range(0.9, 1.5));
        else if (kind === 'log') { const len = k.range(3, 5), X = k.rand() < 0.5; k.prop('log', x, y + 0.42, z, 0, { len, r: 0.45, axis: X ? 'x' : 'z' }); if (X) k.solid(x - len / 2, y - 0.2, z - 0.4, x + len / 2, y + 0.84, z + 0.4, 'wood'); else k.solid(x - 0.4, y - 0.2, z - len / 2, x + 0.4, y + 0.84, z + len / 2, 'wood'); }
        else if (kind === 'barrel') k.barrel(x, z, k.pick([0x7a4a2a, 0x3b6ea8, 0x4d6b57]));
        else if (kind === 'bale') k.box(x - 1.1, y - 0.1, z - 0.75, x + 1.1, y + 1.25, z + 0.75, 'crate', 0xd8b765, { tag: 'wood' });
        else if (kind === 'table') p.thing('table', x, z, 0, [1.9, 0.8, 1.5], 'wood', {}, y);
        else if (kind === 'bush') p.plant('greenBush', x, z, k.range(0.8, 1.3));
      });
    },
    /** Trees of parts.js (or k.tree with a leading #) and undergrowth in a rectangle. */
    grove(rect, n, { kinds = ['autumn', 'gold', 'oak'], gap = 1.9, scale = [0.85, 1.3], under = ['greenBush'], undergrowth = n, clear = () => true } = {}) {
      k.scatter(n, rect, (x, z) => clear(x, z) && k.h(x, z) > 0.35 && k.free(x, z, gap), (x, z) => { const kind = k.pick(kinds), f = k.range(...scale); if (kind[0] === '#') k.tree(kind.slice(1), x, z, f); else p.tree(kind, x, z, f); });
      if (under.length) k.scatter(undergrowth, rect, (x, z) => clear(x, z) && k.h(x, z) > 0.35 && k.free(x, z, 0.7), (x, z) => p.plant(k.pick(under), x, z, k.range(0.75, 1.25)));
    },
    /** Sign on two posts across a way of w metres (the way runs along z for q = 0). */
    arch(x, z, q, w, text, bg, fg = '#fff4d8', h = 4.6) {
      const y = k.h(x, z);
      for (const a of [-w / 2, w / 2]) { const [px, pz] = turn(x, z, q, a, 0); k.box(px - 0.35, y - 0.4, pz - 0.35, px + 0.35, y + h, pz + 0.35, 'brick', 0xb5674f); }
      const [ax, az] = turn(x, z, q, -w / 2 - 0.5, -0.3), [bx, bz] = turn(x, z, q, w / 2 + 0.5, 0.3);
      k.box(Math.min(ax, bx), y + h, Math.min(az, bz), Math.max(ax, bx), y + h + 1.3, Math.max(az, bz), 'wood', 0x7b5230);
      for (const [o, r] of [[-0.36, 0], [0.36, 2]]) { const [sx, sz] = turn(x, z, q, 0, o); k.sign(sx, y + h + 0.65, sz, (q + r) & 3, w * 0.85, 1, text, bg, fg); }
    },
  };
  return s;
}
