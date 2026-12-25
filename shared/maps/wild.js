// Building blocks of the wild big maps (mountains, jungle): terrain with roads that find their own height, level places, massifs with tunnels,
// towers, rope bridges, cabins and the shops of the districts. Like the kit: whatever is solid gets its collider together with its prop.

import { curve, lerp, smooth } from './kit.js';
import { fitShop } from './shopkit.js';
import { landmarkFrame } from './landmarks.js';

const PI = Math.PI;
const BUCKET = 32;

// --- terrain ---

/**
 * Roads [{ pts: [[x, z, y?], ...], closed?, seg? }] as [[x, z, y], ...] for `roadField` and `k.path`. A point without a height gets the one of base(x, z), then the
 * whole way is smoothed and no steeper than `grade`. An end within 7 m of an earlier road takes its height, so junctions are level.
 */
export function routes(base, defs, { grade = 0.15, rounds = 40 } = {}) {
  const done = [];
  for (const { pts, closed = false, seg = 6, straight = false } of defs) {
    const line = straight ? subdivide(pts, seg) : curve(pts.map(([x, z]) => [x, z]), closed, seg), n = line.length, pin = new Float64Array(n).fill(NaN), free = (i) => pin[i] !== pin[i];
    pts.forEach((p, i) => { if (p[2] !== undefined) pin[i * seg] = p[2]; });
    if (closed) pin[n - 1] = pin[0];
    if (!closed) for (const i of [0, n - 1]) if (free(i)) pin[i] = nearestY(done, ...line[i]) ?? NaN;
    const ys = line.map(([x, z], i) => (free(i) ? base(x, z) : pin[i])), d = line.map((p, i) => (i ? Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0));
    for (let r = 0; r < rounds; r++) {
      for (let i = 0; i < n; i++) {
        if (!free(i)) continue;
        const a = i ? ys[i - 1] : closed ? ys[n - 2] : ys[i], b = i < n - 1 ? ys[i + 1] : closed ? ys[1] : ys[i];
        ys[i] = ys[i] * 0.4 + (a + b) * 0.3;
      }
      for (let i = 1; i < n; i++) if (free(i)) ys[i] = limit(ys[i], ys[i - 1], d[i] * grade);
      for (let i = n - 2; i >= 0; i--) if (free(i)) ys[i] = limit(ys[i], ys[i + 1], d[i + 1] * grade);
      if (closed) ys[0] = ys[n - 1] = free(0) ? (ys[0] + ys[n - 1]) / 2 : pin[0];
    }
    done.push(line.map(([x, z], i) => [x, z, Math.round(ys[i] * 1000) / 1000]));
  }
  return done;
}
const limit = (v, o, d) => (v > o + d ? o + d : v < o - d ? o - d : v);
const subdivide = (pts, seg) => pts.flatMap(([x, z], i) => { const b = pts[i + 1]; return b ? Array.from({ length: seg }, (_, s) => [lerp(x, b[0], s / seg), lerp(z, b[1], s / seg)]) : [[x, z]]; });
export function nearestY(roads, x, z, within = 7) {
  let y = null, d = within;
  for (const r of roads) for (const p of r) { const l = Math.hypot(p[0] - x, p[1] - z); if (l < d) { d = l; y = p[2]; } }
  return y;
}

const POOL = []; // the grids of wayField, used again by the next map: three times a megabyte per slot
/**
 * `roadField` of parts.js for big maps: every whole metre inside of the core, every second one outside, as `heightGrid` with step 2 asks for them.
 * blend(x, z, h) pulls h onto the ways (flat for `flat` metres from the middle, gone after `reach`), dist(x, z) = metres to the next way.
 * Good until the next call with the same slot.
 */
export function wayField(half, core, ways, flat = 4.3, reach = 11, slot = 0) {
  const n = half * 2 + 1, [D, W, Y] = (POOL[slot] ??= [0, 0, 0].map(() => new Float32Array(n * n))), r2 = reach * reach, a0 = half - core, a1 = half + core;
  const lim = (v) => (v < -half ? 0 : v > half ? n - 1 : Math.round(v + half)), even = (v) => { const i = Math.round((v + half) / 2) * 2; return i < 0 ? 0 : i > n - 1 ? n - 1 : i; };
  const at = (x, z) => (x > -core && x < core && z > -core && z < core ? lim(z) * n + lim(x) : even(z) * n + even(x));
  D.fill(1e6); W.fill(0); Y.fill(0);
  for (const pts of ways) for (let s = 1; s < pts.length; s++) {
    const [ax, az, ay] = pts[s - 1], [bx, bz, by] = pts[s], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, len = Math.sqrt(l2);
    const i0 = lim(Math.min(ax, bx) - reach), j0 = lim(Math.min(az, bz) - reach), i1 = lim(Math.max(ax, bx) + reach), j1 = lim(Math.max(az, bz) + reach), out = i1 < a0 || i0 > a1 || j1 < a0 || j0 > a1, step = out ? 2 : 1;
    for (let j = out ? j0 + (j0 & 1) : j0; j <= j1; j += step) for (let i = out ? i0 + (i0 & 1) : i0; i <= i1; i += step) {
      const px = i - half - ax, pz = j - half - az, u = (px * dx + pz * dz) / l2, t = u < 0 ? 0 : u > 1 ? 1 : u, ex = px - dx * t, ez = pz - dz * t, d2 = ex * ex + ez * ez;
      if (d2 > r2) continue;
      const k = j * n + i, d = Math.sqrt(d2), f = 1 - d / reach, w = len * f * f / (d2 + 0.6);
      if (d < D[k]) D[k] = d;
      W[k] += w; Y[k] += w * (ay + (by - ay) * t);
    }
  }
  return {
    dist: (x, z) => D[at(x, z)],
    blend(x, z, h) { const k = at(x, z), d = D[k]; return d > reach || !W[k] ? h : lerp(h, Y[k] / W[k], 1 - smooth(flat, reach, d)); },
  };
}

/**
 * Level places [x, z, half width, half depth, blend, y?]; round ones have half depth 0. Without y a place lies as high as `raw` is in its middle.
 * Returns level(x, z, h). A grid of buckets keeps many places cheap.
 */
export function levels(half, list, raw) {
  const n = Math.ceil(half * 2 / BUCKET), cells = Array.from({ length: n * n }, () => []), c = (v) => Math.max(0, Math.min(n - 1, Math.floor((v + half) / BUCKET)));
  for (const [x, z, w, d, b, y = Math.round(raw(x, z) * 20) / 20] of list) {
    const rx = w + b, rz = (d || w) + b, p = { x, z, w, d, b, y };
    for (let i = c(x - rx); i <= c(x + rx); i++) for (let j = c(z - rz); j <= c(z + rz); j++) cells[i * n + j].push(p);
  }
  return (x, z, h) => {
    for (const p of cells[c(x) * n + c(z)]) {
      let e;
      if (p.d) { const a = Math.max(0, Math.abs(x - p.x) - p.w), b = Math.max(0, Math.abs(z - p.z) - p.d); e = Math.sqrt(a * a + b * b); } else { const a = x - p.x, b = z - p.z; e = Math.max(0, Math.sqrt(a * a + b * b) - p.w); }
      if (e < p.b) h = lerp(p.y, h, smooth(0, p.b, e));
    }
    return h;
  };
}

/** The level place under a rectangle [x0, z0, x1, z1] with `m` metres around it. */
export const pad = ([x0, z0, x1, z1], m = 1.6, b = 5, y) => [(x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2 + m, (z1 - z0) / 2 + m, b, y];

// --- things to build ---

/** look: snow (white tops), wood, wall and roof colours, rock = colour of the crags, top = [material, colour] of flat roofs. dist(x, z) = metres to the next road. */
export function createWild(k, t, { snow, rock, wood = 0x9c6b3f, dark = 0x6e4a2b, roofs, walls, top, dist }) {
  const lit = { top }, pick = (l, i) => l[i % l.length];
  let made = 0;
  const w = {
    frame: (x, z, q = 0, y = k.h(x, z)) => landmarkFrame(k, x, z, q, y),

    /** Shop of a district: log lodge, sell zone of 9 m, places for hunters and truck. Needs 26 x 29 m of level ground, its front (local +z) touches a road. */
    shop(x, z, q, ground = 'dirt') {
      const y = k.h(x, z), L = landmarkFrame(k, x, z, q, y), r = L.rect(-12, -15, 12, 14.5), [h0, h1, h2, h3] = L.rect(-6.4, -15.4, 6.4, -10.4), yaw = q * PI / 2, i = made++;
      k.rect(...r, ground, { soft: 1 });
      t.house(h0, h1, h2, h3, 3.3, 2.4, q & 1 ? 'z' : 'x', pick(walls, i), { mat: 'logs', roofC: pick(roofs, i), y, snow });
      L.sign(0, 2.93, -10.3, 2, 7.4, 0.7, 'VÝKUP ZVĚŘINY', '#5b3a1c', '#ffe7a8', { border: true });
      L.prop('door', -3.6, 0, -10.36, 2, { c: 0x5b3a1c }); L.prop('door', 3.6, 0, -10.36, 2, { c: 0x5b3a1c });
      for (const s of [-1.7, 1.7]) L.prop('window2', s, 0.95, -10.38, 2);
      L.thing('grill', 10.8, 0, -5.5, 1, [2.2, 1, 0.9], 'metal'); L.crate(9.4, 0, -11.6, 1.3); L.crate(9.6, 0, -13.2, 1); L.barrel(-9.4, 0, -11.2, 0x3b6ea8); L.barrel(-10.2, 0, -10.8, 0xb03a2e);
      L.box(-10.6, 0, -14.6, -7.4, 1.4, -12.6, 'logs', pick(walls, i), lit);
      for (const s of [-11.5, 11.5]) { const [a, b] = L.pt(s, 10); if (snow) k.lamp(a, b, q); else t.lamp(a, b, q); }
      if (snow) L.garland([-11.5, 4.6, 10], [-6.3, 3.5, -10.3], 1); L.garland([11.5, snow ? 4.6 : 4.3, 10], [6.3, 3.5, -10.3], 1);
      fitShop(k, x, z, q, t.map.shops.length, { front: -10.4, half: 6.4, back: -15.4, eaves: 3.3, roof: [5.8, -12.9], snow });
      k.areas.push(r);
      const truck = L.pt(6, 0), place = ([lx, lz]) => { const p = L.pt(lx, lz); return { x: p[0], z: p[1], yaw: yaw + Math.atan2(lx, lz) }; };
      t.map.shops.push({ x, z, r: 9, yaw: yaw + PI, truck: { x: truck[0], z: truck[1], yaw: yaw - PI / 2 }, hunters: [[-6, 9.6], [-2, 9.8], [2, 9.8], [6, 9.6], [-8, 11.2], [-4, 11.4], [0, 11.4], [4, 11.4]].map(place) });
    },

    /** Log cabin to walk through: r = [x0, z0, x1, z1] on even metres, o as for `t.shell`. */
    cabin(r, o = {}) {
      const i = made++;
      t.shell(...r, { c: pick(walls, i), mat: 'logs', roof: 2.4, roofC: pick(roofs, i), floor: ['stone', 0x8f7657], windows: true, ...o });
      k.areas.push([r[0] - 1, r[1] - 1, r[2] + 1, r[3] + 1]);
    },

    /** Crags standing in the ground: [x0, z0, x1, z1, height above the highest ground under them, colour?] */
    crags(list, opt = {}) { for (const [x0, z0, x1, z1, h, c] of list) t.crag(x0, z0, x1, z1, t.high(x0, z0, x1, z1) + h, { c: c ?? rock, ...opt }); },
    /** Rock pile to climb: blocks in a spiral, each one step higher. Returns the height of the top. */
    pile(x, z, n = 5, step = 1.25, s = 4, c) {
      const y = k.h(x, z);
      for (let i = 0; i < n; i++) { const a = i * 1.35, d = s * (0.95 - i / n * 0.7), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, r = s * (0.62 - i * 0.03); t.crag(px - r, pz - r, px + r, pz + r, y + (i + 1) * step, { c: c ?? rock }); }
      return y + n * step;
    },

    /**
     * Massif with tunnels on level ground. rows = strings, a sign per cell of `cell` metres: # rock, . tunnel, o open yard, blank = nothing; in a tunnel also
     * l lamp, c crystal, b crates, i icicles. h = height of the tunnels, tops = lowest and highest top of the rock, low = [[x0, z0, x1, z1, height]] where stairs come up, bare = no boulders there. Openings are where a tunnel meets the outside.
     */
    warren(x0, z0, rows, { cell = 4, h = 3.6, tops = [6, 9], c = rock, y = k.h(x0 + rows[0].length * cell / 2, z0 + rows.length * cell / 2), floor = ['stone', 0x77736c], crystals = [0x6fd0ff], lamp = 0xffd890, talus = 0.5, big = 3, bare, low = [] } = {}) {
      const nx = rows[0].length, nz = rows.length, at = (i, j) => rows[j]?.[i] ?? ' ', rockAt = (i, j) => at(i, j) === '#', roofed = (i, j) => !'# o'.includes(at(i, j)), used = new Set(), X = (i) => x0 + i * cell, Z = (j) => z0 + j * cell;
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (at(i, j) !== ' ' && (!i || at(i - 1, j) === ' ')) { let e = i; while (e < nx && at(e, j) !== ' ') e++; k.rect(X(i), Z(j), X(e), Z(j + 1), floor[0], { c: floor[1] }); }
      const blocks = (test, put) => {
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
          if (!test(i, j) || used.has(j * 100 + i)) continue;
          let a = 1, b = 1;
          const fits = (p, q, r, s) => { for (let u = p; u < r; u++) for (let v = q; v < s; v++) if (!test(u, v) || used.has(v * 100 + u)) return false; return true; };
          while (a < big && fits(i, j, i + a + 1, j + b)) a++;
          while (b < big && fits(i, j, i + a, j + b + 1)) b++;
          for (let u = i; u < i + a; u++) for (let v = j; v < j + b; v++) used.add(v * 100 + u);
          put(X(i), Z(j), X(i + a), Z(j + b));
        }
      };
      blocks(rockAt, (a, b, d, e) => t.crag(a, b, d, e, y + Math.min(k.range(...tops), ...low.filter((r) => a < r[2] && d > r[0] && b < r[3] && e > r[1]).map((r) => r[4])), { c, y0: y - 1.6 }));
      blocks(roofed, (a, b, d, e) => t.crag(a, b, d, e, y + k.range(Math.max(h + 1.2, tops[0] - 0.6), tops[1] - 0.4), { c, y0: y + h, under: true }));
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const s = at(i, j), cx = X(i) + cell / 2, cz = Z(j) + cell / 2;
        if (s === 'l') { k.prop('lampion', cx, y + h - 0.02, cz, 0, { c: lamp }); }
        if (s === 'i') for (let n = 0; n < 7; n++) k.prop('icicle', cx + k.range(-1.8, 1.8), y + h, cz + k.range(-1.8, 1.8), 0, { h: k.range(0.3, 1.2), r: k.range(0.05, 0.13) });
        // Things stand in the corner next to a wall, never in the way
        const wx = rockAt(i - 1, j) ? -1 : rockAt(i + 1, j) ? 1 : 0, wz = rockAt(i, j - 1) ? -1 : rockAt(i, j + 1) ? 1 : 0;
        if (s === 'c') { const q = k.range(0.7, 1.1), px = cx + wx * (cell / 2 - 0.6), pz = cz + wz * (cell / 2 - 0.6); k.prop('crystal', px, y, pz, i + j, { s: q, c: pick(crystals, i + j) }); k.cylinder(px, pz, y, y + 1.4 * q, 0.45 * q, 'stone'); }
        if (s === 'b') { k.crate(cx + wx * (cell / 2 - 0.65), cz + wz * (cell / 2 - 0.65), 1.2, y); }
        // Boulders lean on the outside, except beside an opening
        if (s === '#') for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (at(i + di, j + dj) !== ' ' || k.rand() > talus) continue;
          if ([-1, 0, 1].some((q) => roofed(i + dj * q, j + di * q) || at(i + dj * q, j + di * q) === 'o')) continue;
          const d = k.range(0.8, 2.2), l = k.range(1.2, cell / 2), m = k.range(1.2, tops[0] * 0.75), ex = cx + di * cell / 2, ez = cz + dj * cell / 2;
          if (bare && ex > bare[0] && ex < bare[2] && ez > bare[1] && ez < bare[3]) continue;
          t.crag(di ? Math.min(ex, ex + di * d) : ex - l, dj ? Math.min(ez, ez + dj * d) : ez - l, di ? Math.max(ex, ex + di * d) : ex + l, dj ? Math.max(ez, ez + dj * d) : ez + l, y + m, { c, y0: y - 1.2 });
        }
      }
      k.areas.push([x0 - 1, z0 - 1, X(nx) + 1, Z(nz) + 1]);
      return y;
    },

    /** Stairs whose top end lies at (x, z) at height `top`; they come up towards dir and start wherever the ground is, `run` metres per metre of height. */
    stair(x, z, dir, top, wide = 3, run = 1.5, mat = 'stone', c = rock) {
      const v = dir[0] === 'z', s = dir[1] === '+' ? -1 : 1, foot = (l) => (v ? k.h(x, z + s * l) : k.h(x + s * l, z));
      let l = 4;
      for (let i = 0; i < 12; i++) l = Math.max(1.5, (l + (top - foot(l)) * run) / 2);
      const y = Math.min(foot(l), foot(l + 0.4)) - 0.12, a = v ? z : x, b = a + s * l, p = Math.min(a, b), q = Math.max(a, b);
      if (v) k.ramp(x - wide / 2, y, p, x + wide / 2, top, q, dir, mat, c, { steps: true }); else k.ramp(p, y, z - wide / 2, q, top, z + wide / 2, dir, mat, c, { steps: true });
      const r = v ? [x - wide / 2, p, x + wide / 2, q] : [p, z - wide / 2, q, z + wide / 2], under = t.low(...r) - 0.4;
      if (under < y - 0.4) k.box(r[0], under, r[1], r[2], y, r[3], mat, c);
    },

    /** Lookout tower: a zigzag of `n` flights (2.4 m each) and a platform with a roof on posts. Local footprint -3.8..3.8 x -3..6. Returns the height of the platform. */
    tower(x, z, q = 0, n = 2, { sign } = {}) {
      const [fx, fz] = landmarkFrame(k, x, z, q).pt(-3.05, -0.4), y = k.h(fx, fz) - 0.1, L = landmarkFrame(k, x, z, q, y), legs = t.low(x - 5, z - 5, x + 5, z + 5) - y - 0.5, H = n * 2.4, run = 4.6, s = 1.5, b = n % 2 ? run + s : 0, [zx, zz] = L.pt(-3.8, 0);
      k.zigzag(zx, zz, q, n, 2.4, run, s, 'wood', wood, y);
      if (legs < -0.6) for (const px of [-3.88, -0.72]) for (const pz of [run + s, n > 1 ? -s : 0]) { const [ax, az] = L.pt(px, pz), g = k.h(ax, az) - 0.3; if (g < y) k.prop('pole', ax, g, az, 0, { h: y - g, r: 0.08, c: wood }); }
      const z0 = b - 2.6, z1 = b + 1.6;
      L.box(-0.8, H - 0.2, z0, 3.6, H, z1, 'wood', wood);
      for (const px of [-0.65, 3.45]) for (const pz of [z0 + 0.15, z1 - 0.15]) L.box(px - 0.13, Math.min(-0.5, legs), pz - 0.13, px + 0.13, H + 2.5, pz + 0.13, 'wood', dark);
      L.box(-0.8, H, z0, 3.6, H + 0.9, z0 + 0.12, 'wood', wood); L.box(3.48, H, z0, 3.6, H + 0.9, z1, 'wood', wood); L.box(0.9, H, z1 - 0.12, 3.6, H + 0.9, z1, 'wood', wood);
      L.box(-1.2, H + 2.5, z0 - 0.4, 4, H + 2.7, z1 + 0.4, 'wood', dark, lit);
      if (sign) L.sign(1.4, H + 0.45, z0 - 0.06, 0, 3.6, 0.7, sign, '#5b3a1c', '#ffe7a8', { border: true });
      return y + H;
    },

    /** Rope bridge along x (or z) between two edges of the same height y. */
    ropes(a, b, at, y, wide = 1.8, axis = 'x') {
      if (axis === 'x') { k.prop('ropebridge', a, y, at, 0, { x1: b, w: wide }); k.solid(a, y - 0.16, at - wide / 2, b, y, at + wide / 2, 'wood'); }
      else { k.prop('lm_rope_bridge', at, y, a, PI, { l: b - a, h: 0, w: wide }); k.solid(at - wide / 2, y - 0.16, a, at + wide / 2, y, b, 'wood'); }
    },
    /** Fallen trunk to hide behind and to run along. */
    log(x, z, len = 9, axis = 'x', r = 0.6) {
      const e = len / 2, v = axis === 'x', hs = [-e, 0, e].map((d) => k.h(v ? x + d : x, v ? z : z + d)), y = Math.min(Math.max(...hs), Math.min(...hs) + r) + r * 0.7, b = r * 0.84;
      k.prop('log', x, y, z, 0, { len, r, axis });
      if (v) k.solid(x - e, y - r, z - b, x + e, y + r * 0.92, z + b, 'wood'); else k.solid(x - b, y - r, z - e, x + b, y + r * 0.92, z + e, 'wood');
    },
    /** Stack of trunks: a wall of 1.5 m to 2 m. */
    stack(x, z, q = 0, wide = 5, h = 1.6, d = 1.6) { t.thing('lm_log_stack', x, z, q, [wide, h, d], 'wood', { w: wide, h, d }, t.low(x - 1, z - 1, x + 1, z + 1)); },
    /** Bridge for the truck over a cut along `axis` from a to b (its ends lie on the banks), deck at height y. */
    bridge(axis, a, b, at, y, bed, { wide = 8, mat = 'wood', c = wood, rail = 1, piers = [0.33, 0.67] } = {}) {
      const box = (p0, y0, q0, p1, y1, q1, m, col, o) => (axis === 'x' ? k.box(p0, y0, q0, p1, y1, q1, m, col, o) : k.box(q0, y0, p0, q1, y1, p1, m, col, o)), h = wide / 2, l = b - a;
      box(a, y - 0.5, at - h, b, y, at + h, mat, c);
      for (const s of [-1, 1]) {
        const e = at + s * (h - 0.15);
        if (mat === 'stone') box(a + 1, y, e - 0.2, b - 1, y + 0.8, e + 0.2, mat, c, lit);
        else { box(a + 1, y + rail - 0.15, e - 0.08, b - 1, y + rail, e + 0.08, mat, c, { ...lit, bottom: true }); for (let p = a + 1.1; p < b; p += (l - 2.2) / Math.max(1, Math.round(l / 4))) box(p - 0.1, y, e - 0.1, p + 0.1, y + rail, e + 0.1, mat, c); }
      }
      for (const f of piers) { const p = a + l * f; for (const s of mat === 'stone' ? [0] : [-1, 1]) { const m = at + s * (h - 0.8), r = mat === 'stone' ? h - 0.6 : 0.35; box(p - 0.6, bed - 0.8, m - r, p + 0.6, y - 0.5, m + r, mat, mat === 'stone' ? c : dark); } }
    },
    /** Standing stones in a ring, joined by lintels here and there. */
    henge(x, z, r, n, h = 3.6, c = rock) {
      for (let i = 0; i < n; i++) {
        const a = i / n * PI * 2, px = Math.round(x + Math.cos(a) * r), pz = Math.round(z + Math.sin(a) * r), y = k.h(px, pz), hh = i % 4 === 3 ? h * 0.45 : h;
        k.box(px - 0.8, y - 0.5, pz - 0.8, px + 0.8, y + hh, pz + 0.8, 'stone', c, lit);
      }
      k.box(x - 1.6, k.h(x, z) - 0.3, z - 0.8, x + 1.6, k.h(x, z) + 0.9, z + 0.8, 'stone', c, lit);
    },
    /** Palisade or wall with gaps along the sides of a rectangle: gaps [[side, from, to]] */
    camp(r, h, gaps, c = wood) { t.yard(...r, { h, style: 'fence', c, gaps }); },

    /** Trees of many kinds over the whole map outside of the core. kinds(x, z) = [name, scale] | null. Names with a leading * are plants of parts.js. */
    grow(n, gap, room, kinds, { half = k.half - 2, core = 88, under = false } = {}) {
      for (let i = 0; i < n; i++) {
        const x = k.range(-half, half), z = k.range(-half, half);
        if (Math.abs(x) < core && Math.abs(z) < core || dist(x, z) < gap) continue;
        const kind = kinds(x, z);
        if (!kind || !k.free(x, z, room)) continue;
        const [name, s] = kind;
        if (under) { if (name[0] === '*') t.plant(name.slice(1), x, z, s); else k.bush(x, z, s, name); } else if (name === 'rock') k.rock(x, z, s, s * k.range(0.7, 1.3)); else if (name[0] === '*') t.tree(name.slice(1), x, z, s); else k.tree(name, x, z, s);
      }
    },
  };
  return w;
}
