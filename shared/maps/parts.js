// Pieces shared by the later maps (mountains, dogpark, bay). Like the kit: whatever is solid gets its collider together with its prop.
// The props pushed here are drawn by client/render/map/props-maps.js and plants-maps.js.

import { smooth, lerp, clamp } from './kit.js';

/** Catmull-Rom curve through [x, z, y] points; the height comes along. */
export function curve3(points, closed, seg = 8) {
  const n = points.length, out = [];
  const at = (i) => (closed ? points[(i + n) % n] : points[clamp(i, 0, n - 1)]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    for (let s = 0; s < seg; s++) {
      const t = s / seg, t2 = t * t, t3 = t2 * t;
      out.push([0, 1, 2].map((k) => Math.round(500 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3)) / 1000));
    }
  }
  out.push(closed ? out[0].slice() : points[n - 1].slice());
  return out;
}

/**
 * Distance to and height of the roads for every whole metre, worked out segment by segment, so that a map with many roads stays cheap.
 * Returns blend(x, z, h): h pulled onto the roads (flat for `flat` metres from the middle, gone after `reach`), and dist(x, z).
 */
export function roadField(half, roads, flat = 4.3, reach = 11) {
  const n = half * 2 + 1, D = new Float32Array(n * n).fill(1e6), W = new Float32Array(n * n), Y = new Float32Array(n * n);
  const lim = (v) => clamp(Math.round(v + half), 0, n - 1);
  for (const pts of roads) for (let s = 1; s < pts.length; s++) {
    const [ax, az, ay] = pts[s - 1], [bx, bz, by] = pts[s], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, len = Math.sqrt(l2);
    const i1 = lim(Math.max(ax, bx) + reach), j1 = lim(Math.max(az, bz) + reach);
    for (let j = lim(Math.min(az, bz) - reach); j <= j1; j++) for (let i = lim(Math.min(ax, bx) - reach); i <= i1; i++) {
      const px = i - half - ax, pz = j - half - az, t = clamp((px * dx + pz * dz) / l2, 0, 1), ex = px - dx * t, ez = pz - dz * t, d2 = ex * ex + ez * ez;
      if (d2 > reach * reach) continue;
      const k = j * n + i, d = Math.sqrt(d2), f = 1 - d / reach, w = len * f * f / (d2 + 0.6);
      if (d < D[k]) D[k] = d;
      W[k] += w; Y[k] += w * (ay + (by - ay) * t);
    }
  }
  const at = (x, z) => lim(z) * n + lim(x);
  return {
    dist: (x, z) => D[at(x, z)],
    blend(x, z, h) { const k = at(x, z); return D[k] > reach || !W[k] ? h : lerp(h, Y[k] / W[k], 1 - smooth(flat, reach, D[k])); },
  };
}

/** Flat places: [x, z, radius, blend, y]. */
export function flatten(list, x, z, h) {
  for (const [fx, fz, r, b, y] of list) {
    const d = Math.hypot(x - fx, z - fz);
    if (d < r + b) h = lerp(h, y, 1 - smooth(r, r + b, d));
  }
  return h;
}

const TREE = { autumn: [0.3, 3.4], gold: [0.2, 4.2], oak: [0.4, 3.6], mangrove: [0.5, 2.4], pine: [0.26, 6.5] }; // trunk radius and height at scale 1

export function createParts(k) {
  const low = (x0, z0, x1, z1) => Math.min(k.h(x0, z0), k.h(x1, z0), k.h(x0, z1), k.h(x1, z1), k.h((x0 + x1) / 2, (z0 + z1) / 2));
  const high = (x0, z0, x1, z1) => Math.max(k.h(x0, z0), k.h(x1, z0), k.h(x0, z1), k.h(x1, z1), k.h((x0 + x1) / 2, (z0 + z1) / 2));
  const p = {
    low, high,
    /** Block of living rock (or hedge): a box collider with a rugged face. y0 is under the ground unless given. */
    crag(x0, z0, x1, z1, y1, opt = {}) {
      const y0 = opt.y0 ?? low(x0, z0, x1, z1) - 0.6;
      k.prop('crag', (x0 + x1) / 2, y0, (z0 + z1) / 2, 0, { sx: x1 - x0, sy: y1 - y0, sz: z1 - z0, seed: Math.floor(k.rand() * 1e6), ...opt });
      k.solid(x0, y0, z0, x1, y1, z1, opt.tag || 'stone');
    },
    hedge(x0, z0, x1, z1, h = 2.6, c = 0x5d7a35) { p.crag(x0, z0, x1, z1, high(x0, z0, x1, z1) + h, { c, top: 0x86a046, soft: true, tag: 'grass' }); },
    tree(kind, x, z, s = 1) {
      const y = k.h(x, z), [r, h] = TREE[kind];
      k.prop('plant', x, y - 0.12, z, k.range(0, 6.28), { kind, s: Math.round(s * 1000) / 1000, v: kind === 'oak' ? 0 : Math.floor(k.rand() * 2) });
      k.cylinder(x, z, y - 0.15, y + h * s, r * s, 'wood');
    },
    plant(kind, x, z, s = 1, y = k.h(x, z) - 0.05) { k.prop('plant', x, y, z, k.range(0, 6.28), { kind, s: Math.round(s * 1000) / 1000 }); },
    /** Gabled house without snow, or with a white roof. */
    house(x0, z0, x1, z1, eaves, roof, ridge, c, o = {}) {
      const y = o.y ?? high(x0, z0, x1, z1), a = y + eaves, b = a + roof, e = o.over ?? 0, rc = o.roofC ?? 0xa65a3e, base = low(x0, z0, x1, z1) - 0.4;
      if (base < y - 0.45) k.box(x0, base, z0, x1, y, z1, 'stone', 0x9a948a);
      k.box(x0, y, z0, x1, a, z1, o.mat || 'house', c, { seed: Math.floor(k.rand() * 4), top: ['plain', o.top ?? 0x8d8478], trim: true });
      const wedge = (ax, az, bx, bz, dir) => {
        k.prop('tileroof', (ax + bx) / 2, a, (az + bz) / 2, 0, { sx: bx - ax, sy: roof, sz: bz - az, dir, c: rc, side: c, mat: o.roofMat, snow: o.snow });
        k.colliders.push({ t: 'ramp', min: [ax, a, az], max: [bx, b, bz], dir, tag: 'stone' });
      };
      if (!roof) return y;
      if (ridge === 'x') { const m = (z0 + z1) / 2; wedge(x0 - e, z0 - e, x1 + e, m, 'z+'); wedge(x0 - e, m, x1 + e, z1 + e, 'z-'); }
      else { const m = (x0 + x1) / 2; wedge(x0 - e, z0 - e, m, z1 + e, 'x+'); wedge(m, z0 - e, x1 + e, z1 + e, 'x-'); }
      return y;
    },
    /** Prop with a box collider in its own frame. */
    thing(type, x, z, q, [lx, h, lz], tag, opt = {}, y = k.h(x, z)) {
      k.prop(type, x, y, z, q * Math.PI / 2, opt);
      k.local(x, z, q, -lx / 2, y, -lz / 2, lx / 2, y + h, lz / 2, tag);
    },
    container(x, z, q, c, y = k.h(x, z)) { p.thing('box2', x, z, q, [2.4, 2.6, 6], 'metal', { c }, y); },
    lamp(x, z, q = 0, c = 0x39423f) { const y = k.h(x, z); k.prop('lamp2', x, y, z, q * Math.PI / 2, { c }); k.cylinder(x, z, y, y + 4.6, 0.12, 'metal'); },
    fence(x0, z0, x1, z1, h = 1.1, c = 0x8a6a48, style = 'planks') {
      // Follows the ground in pieces of at most four metres
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / 8)), v = x0 === x1;
      for (let i = 0; i < n; i++) {
        const ax = lerp(x0, x1, i / n), az = lerp(z0, z1, i / n), bx = lerp(x0, x1, (i + 1) / n), bz = lerp(z0, z1, (i + 1) / n), y = Math.min(k.h(ax, az), k.h(bx, bz)) - 0.1, top = Math.max(k.h(ax, az), k.h(bx, bz)) + h;
        k.prop('fence2', ax, y, az, 0, { x1: bx, z1: bz, h: top - y, c, style });
        k.solid(v ? ax - 0.07 : Math.min(ax, bx), y, v ? Math.min(az, bz) : az - 0.07, v ? ax + 0.07 : Math.max(ax, bx), top, v ? Math.max(az, bz) : az + 0.07, style === 'iron' ? 'metal' : 'wood');
      }
    },
    /** Edge of the map: walls outside of the square and what one sees of them. sides: n, e, s, w that get a rock face. */
    rim({ kind, h = 8, y1 = 60, sides = 'nesw', skip }) {
      const H = k.half, step = 3, n = Math.ceil(H * 2 / step), ends = { n: (t) => [-H + t, -H], e: (t) => [H, -H + t], s: (t) => [H - t, H], w: (t) => [-H, H - t] };
      for (const s of sides) k.prop('rim', 0, 0, 0, 0, { side: s, half: H, kind, h, ys: Array.from({ length: n + 1 }, (_, i) => { const [x, z] = ends[s](Math.min(H * 2, i * step)); return Math.round(k.h(x, z) * 100) / 100; }), step, skip });
      for (const [a, b, c, d] of [[-H - 2, -H - 2, H + 2, -H], [-H - 2, H, H + 2, H + 2], [-H - 2, -H, -H, H], [H, -H, H + 2, H]]) k.solid(a, -6, b, c, y1, d, 'stone');
    },
  };
  return p;
}
