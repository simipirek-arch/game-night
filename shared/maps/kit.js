// Map building helpers. Every solid helper adds a collider together with the prop that shows it, so the two never drift apart.
// Quarter turns: q = 0..3 means rotation.y = q * 90 degrees. Unrotated props face -Z.

import { rng } from '../rng.js';

const Q = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // cos, sin
const round = (v) => Math.round(v * 1000) / 1000;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;

/** Height samples every metre with bilinear lookup. The client draws the terrain from the same samples. */
export function heightGrid(half, fn) {
  const n = half * 2 + 1;
  const data = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) data[j * n + i] = fn(i - half, j - half);
  const max = n - 1.0001;
  return (x, z) => {
    let u = x + half, v = z + half;
    u = u < 0 ? 0 : u > max ? max : u;
    v = v < 0 ? 0 : v > max ? max : v;
    const i = u | 0, j = v | 0, fu = u - i, fv = v - j, k = j * n + i;
    const a = data[k] + (data[k + 1] - data[k]) * fu;
    const b = data[k + n] + (data[k + n + 1] - data[k + n]) * fu;
    return a + (b - a) * fv;
  };
}

/** Hot in map building (every height sample), hence no destructuring. */
export function distToPath(pts, x, z) {
  let best = Infinity, a = pts[0], ax = a[0], az = a[1];
  for (let i = 1; i < pts.length; i++) {
    const b = pts[i], bx = b[0], bz = b[1];
    const dx = bx - ax, dz = bz - az;
    let t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = x - ax - dx * t, ez = z - az - dz * t;
    const d = ex * ex + ez * ez;
    if (d < best) best = d;
    ax = bx; az = bz;
  }
  return Math.sqrt(best);
}

/** Catmull-Rom curve through the points. */
export function curve(points, closed, seg = 8) {
  const n = points.length, out = [];
  const at = (i) => (closed ? points[(i + n) % n] : points[clamp(i, 0, n - 1)]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    for (let s = 0; s < seg; s++) {
      const t = s / seg, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((k) => round(0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3))));
    }
  }
  out.push(closed ? out[0].slice() : points[n - 1].slice());
  return out;
}

export function createKit({ half, seed, baseType }) {
  const colliders = [], props = [], paint = [];
  const rand = rng(seed);
  const range = (a, b) => a + (b - a) * rand();
  const pick = (list) => list[Math.floor(rand() * list.length)];
  let heightAt = () => 0;

  // Ground types on a half-metre raster; later shapes cover earlier ones.
  const gn = half * 4;
  const types = [baseType];
  const raster = new Uint8Array(gn * gn);
  const typeId = (t) => { let i = types.indexOf(t); if (i < 0) i = types.push(t) - 1; return i; };
  const gi = (v) => clamp(Math.floor((v + half) * 2), 0, gn - 1);
  function fill(x0, z0, x1, z1, type, inside) {
    const id = typeId(type);
    for (let j = gi(z0); j <= gi(z1 - 0.01); j++) for (let i = gi(x0); i <= gi(x1 - 0.01); i++) {
      if (!inside || inside((i + 0.5) / 2 - half, (j + 0.5) / 2 - half)) raster[j * gn + i] = id;
    }
  }
  const groundType = (x, z) => types[raster[gi(z) * gn + gi(x)]];

  const keep = []; // points that random placement must leave free
  const kit = {
    keep, half, rand, range, pick, colliders, props, paint, groundType, fill,
    setHeight(fn) { heightAt = fn; },
    h: (x, z) => heightAt(x, z),

    // Ground surfaces and markings
    rect(x0, z0, x1, z1, type, opt) { paint.push({ k: 'rect', x0, z0, x1, z1, type, ...opt }); fill(x0, z0, x1, z1, type); },
    circle(x, z, r, type, opt) { paint.push({ k: 'circle', x, z, r, type, ...opt }); fill(x - r, z - r, x + r, z + r, type, (a, b) => Math.hypot(a - x, b - z) < r); },
    path(pts, w, type, opt) {
      paint.push({ k: 'path', pts, w, type, ...opt });
      for (let s = 0; s < pts.length - 1; s++) {
        const p = [pts[s], pts[s + 1]], r = w / 2;
        fill(Math.min(p[0][0], p[1][0]) - r, Math.min(p[0][1], p[1][1]) - r, Math.max(p[0][0], p[1][0]) + r, Math.max(p[0][1], p[1][1]) + r, type, (a, b) => distToPath(p, a, b) < r);
      }
    },
    mark(x0, z0, x1, z1, c = 0xf2f2ee) { paint.push({ k: 'mark', x0, z0, x1, z1, c }); },
    dash(x0, z0, x1, z1, w = 0.16, c = 0xf2f2ee) { paint.push({ k: 'dash', x0, z0, x1, z1, w, c }); },

    prop(type, x, y, z, ry = 0, opt) { const p = { type, x: round(x), y: round(y), z: round(z), ry, s: 1, ...opt }; props.push(p); return p; },
    solid(x0, y0, z0, x1, y1, z1, tag) { colliders.push({ t: 'box', min: [round(x0), round(y0), round(z0)], max: [round(x1), round(y1), round(z1)], tag }); },
    cylinder(x, z, y0, y1, r, tag) { colliders.push({ t: 'cyl', x: round(x), z: round(z), y0: round(y0), y1: round(y1), r: round(r), tag }); },

    /** Solid box with a surface. opt: c colour, top [material, colour], snow, tag, noCol */
    box(x0, y0, z0, x1, y1, z1, mat, c, opt = {}) {
      props.push({ type: 'box', x: round((x0 + x1) / 2), y: round(y0), z: round((z0 + z1) / 2), ry: 0, s: 1, sx: round(x1 - x0), sy: round(y1 - y0), sz: round(z1 - z0), mat, c, ...opt });
      if (!opt.noCol) kit.solid(x0, y0, z0, x1, y1, z1, opt.tag || TAGS[mat]);
    },
    ramp(x0, y0, z0, x1, y1, z1, dir, mat, c, opt = {}) {
      props.push({ type: 'ramp', x: round((x0 + x1) / 2), y: round(y0), z: round((z0 + z1) / 2), ry: 0, s: 1, sx: round(x1 - x0), sy: round(y1 - y0), sz: round(z1 - z0), dir, mat, c, ...opt });
      colliders.push({ t: 'ramp', min: [x0, y0, z0].map(round), max: [x1, y1, z1].map(round), dir, tag: opt.tag || TAGS[mat] });
    },
    /** Collider box in the local frame of a prop turned by q quarter turns. */
    local(x, z, q, lx0, y0, lz0, lx1, y1, lz1, tag) {
      const [c, s] = Q[q & 3];
      const ax = x + lx0 * c + lz0 * s, az = z - lx0 * s + lz0 * c, bx = x + lx1 * c + lz1 * s, bz = z - lx1 * s + lz1 * c;
      kit.solid(Math.min(ax, bx), y0, Math.min(az, bz), Math.max(ax, bx), y1, Math.max(az, bz), tag);
    },

    // Single objects
    car(x, z, q, c, van) {
      const y = heightAt(x, z);
      kit.prop(van ? 'van' : 'car', x, y, z, q * Math.PI / 2, { c });
      if (van) kit.local(x, z, q, -0.95, y, -2.4, 0.95, y + 2.05, 2.4, 'metal');
      else { kit.local(x, z, q, -0.88, y, -2.05, 0.88, y + 0.86, 2.05, 'metal'); kit.local(x, z, q, -0.76, y + 0.86, -0.75, 0.76, y + 1.42, 1.5, 'metal'); }
    },
    dumpster(x, z, q, c) { const y = heightAt(x, z); kit.prop('dumpster', x, y, z, q * Math.PI / 2, { c }); kit.local(x, z, q, -0.95, y, -0.55, 0.95, y + 1.25, 0.55, 'metal'); },
    container(x, z, q, c, y = heightAt(x, z)) { kit.prop('container', x, y, z, q * Math.PI / 2, { c }); kit.local(x, z, q, -1.2, y, -3, 1.2, y + 2.6, 3, 'metal'); },
    wagon(x, z, q, c) { const y = heightAt(x, z); kit.prop('wagon', x, y, z, q * Math.PI / 2, { c }); kit.local(x, z, q, -1.4, y, -5.5, 1.4, y + 3.6, 5.5, 'metal'); },
    lamp(x, z, q) { const y = heightAt(x, z); kit.prop('lamp', x, y, z, q * Math.PI / 2); kit.cylinder(x, z, y, y + 5.2, 0.12, 'metal'); },
    bench(x, z, q) { const y = heightAt(x, z); kit.prop('bench', x, y, z, q * Math.PI / 2); kit.local(x, z, q, -0.9, y, -0.25, 0.9, y + 0.48, 0.25, 'wood'); },
    crate(x, z, s, y = heightAt(x, z)) { kit.box(x - s / 2, y, z - s / 2, x + s / 2, y + s, z + s / 2, 'crate', 0xc9935a, { tag: 'wood' }); },
    barrel(x, z, c = 0x3b6ea8, y = heightAt(x, z)) { kit.prop('barrel', x, y, z, 0, { c }); kit.cylinder(x, z, y, y + 0.95, 0.32, 'metal'); },
    rock(x, z, r, h, y = heightAt(x, z), c) { kit.prop('rock', x, y - 0.4, z, range(0, 6.28), { r, h: h + 0.4, v: Math.floor(rand() * 3), c }); kit.cylinder(x, z, y - 0.4, y + h, r, 'stone'); },
    /** kinds: fir, bare, kapok, palm. r = trunk radius */
    tree(kind, x, z, s = 1) {
      const y = heightAt(x, z), t = TREES[kind];
      kit.prop('tree', x, y - 0.15, z, range(0, 6.28), { kind, s: round(s), v: Math.floor(rand() * 2) });
      kit.cylinder(x, z, y - 0.15, y + t.h * s, t.r * s, 'wood');
    },
    bush(x, z, s = 1, kind = 'bush') { kit.prop('bush', x, heightAt(x, z) - 0.05, z, range(0, 6.28), { kind, s: round(s) }); },
    sign(x, y, z, q, w, h, text, bg = '#7c1f1f', fg = '#fff4d8', opt) { kit.prop('sign', x, y, z, q * Math.PI / 2, { w, h, text, bg, fg, ...opt }); },
    garland(a, b, sag = 0.8) { props.push({ type: 'garland', x: a[0], y: a[1], z: a[2], ry: 0, s: 1, b, sag }); },
    stall(x, z, q, c) {
      const y = heightAt(x, z);
      kit.prop('stall', x, y, z, q * Math.PI / 2, { c });
      kit.local(x, z, q, -1.5, y, -1, 1.5, y + 1.05, 1, 'wood');
      kit.local(x, z, q, -1.4, y + 1.05, 0.9, 1.4, y + 2.35, 0.98, 'wood');
      kit.local(x, z, q, -1.7, y + 2.35, -1.2, 1.7, y + 2.6, 1.2, 'wood');
    },
    /** Free-standing wall segment along an axis; t = half thickness. */
    wall(x0, z0, x1, z1, h, mat, c, t = 0.15, opt) {
      const y = Math.min(heightAt(x0, z0), heightAt(x1, z1)), v = x0 === x1;
      kit.box(v ? x0 - t : Math.min(x0, x1), y - 0.3, v ? Math.min(z0, z1) : z0 - t, v ? x0 + t : Math.max(x0, x1), y + h, v ? Math.max(z0, z1) : z0 + t, mat, c, opt);
    },
    fence(x0, z0, x1, z1, h = 1.1, c = 0x8a6a48) {
      const y = Math.min(heightAt(x0, z0), heightAt(x1, z1)), v = x0 === x1;
      kit.prop('fence', x0, y, z0, 0, { x1, z1, h, c });
      kit.solid(v ? x0 - 0.06 : Math.min(x0, x1), y, v ? Math.min(z0, z1) : z0 - 0.06, v ? x0 + 0.06 : Math.max(x0, x1), y + h, v ? Math.max(z0, z1) : z0 + 0.06, 'wood');
    },
    /** Gabled house. ridge: 'x' or 'z' is the ridge direction; roof 0 = flat with a low parapet. */
    house(x0, z0, x1, z1, eaves, roof, ridge, c, opt = {}) {
      const y = opt.y || 0, mat = opt.mat || 'house', rc = opt.roofC || 0xb0583c;
      kit.box(x0, y, z0, x1, y + eaves, z1, mat, c, { seed: Math.floor(rand() * 4), top: ['plain', 0xe9eef5], trim: true, floors: opt.floors });
      if (!roof) {
        const p = 0.4, t = 0.25, o = { top: ['plain', 0xf4f8ff] };
        kit.box(x0, y + eaves, z0, x1, y + eaves + p, z0 + t, 'plaster', c, o); kit.box(x0, y + eaves, z1 - t, x1, y + eaves + p, z1, 'plaster', c, o);
        kit.box(x0, y + eaves, z0 + t, x0 + t, y + eaves + p, z1 - t, 'plaster', c, o); kit.box(x1 - t, y + eaves, z0 + t, x1, y + eaves + p, z1 - t, 'plaster', c, o);
        return;
      }
      const a = y + eaves, b = a + roof, o = { side: ['plaster', c], tag: 'stone' };
      if (ridge === 'x') { const m = (z0 + z1) / 2; kit.ramp(x0, a, z0, x1, b, m, 'z+', 'roof', rc, o); kit.ramp(x0, a, m, x1, b, z1, 'z-', 'roof', rc, o); }
      else { const m = (x0 + x1) / 2; kit.ramp(x0, a, z0, m, b, z1, 'x+', 'roof', rc, o); kit.ramp(m, a, z0, x1, b, z1, 'x-', 'roof', rc, o); }
    },
    chimney(x, z, y0, y1) { kit.box(x - 0.4, y0, z - 0.4, x + 0.4, y1, z + 0.4, 'brick', 0xb5674f, { top: ['plain', 0xf4f8ff] }); },
    /** Slab with one rectangular hole. */
    slab(x0, z0, x1, z1, y0, y1, hole, mat, c, opt) {
      const [a, b, d, e] = hole;
      const add = (p, q, r, s) => { if (r - p > 0.01 && s - q > 0.01) kit.box(p, y0, q, r, y1, s, mat, c, opt); };
      add(x0, z0, x1, b); add(x0, e, x1, z1); add(x0, b, a, e); add(d, b, x1, e);
    },
    /** Switchback stairs. Local frame: two lanes of width w side by side along +lz, starting at lz = 0. */
    zigzag(x, z, q, levels, h, run, w, mat, c, y = 0) {
      const [co, si] = Q[q & 3];
      const world = (lx0, lz0, lx1, lz1) => {
        const ax = x + lx0 * co + lz0 * si, az = z - lx0 * si + lz0 * co, bx = x + lx1 * co + lz1 * si, bz = z - lx1 * si + lz1 * co;
        return [Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)];
      };
      const DIRS = ['z+', 'x+', 'z-', 'x-'];
      for (let i = 0; i < levels; i++) {
        const up = i % 2 === 0, y0 = y + i * h, y1 = y0 + h;
        const r = world(up ? 0 : w, 0, up ? w : 2 * w, run);
        kit.ramp(r[0], y0, r[1], r[2], y1, r[3], DIRS[(q + (up ? 0 : 2)) & 3], mat, c, { steps: true });
        const l = up ? world(0, run, 2 * w, run + w) : world(0, -w, 2 * w, 0);
        kit.box(l[0], y1 - 0.2, l[1], l[2], y1, l[3], mat, c, { top: ['plain', 0xb9bec6] });
      }
      const top = y + levels * h;
      for (const [lx, lz] of [[-0.08, run + w], [2 * w + 0.08, run + w], [-0.08, levels > 1 ? -w : 0], [2 * w + 0.08, levels > 1 ? -w : 0]]) {
        const px = x + lx * co + lz * si, pz = z - lx * si + lz * co;
        kit.prop('pole', px, y, pz, 0, { h: top - y, r: 0.08, c }); kit.cylinder(px, pz, y, top, 0.08, 'metal');
      }
    },

    /** True when a disc at (x, z) is clear of colliders near the ground. */
    free(x, z, r, h = 2) {
      const y = heightAt(x, z);
      for (const p of keep) if (Math.hypot(x - p.x, z - p.z) < r + 0.9) return false;
      for (const c of colliders) {
        if (c.t === 'cyl') { if (c.y0 < y + h && c.y1 > y + 0.05 && Math.hypot(x - c.x, z - c.z) < r + c.r) return false; continue; }
        if (c.min[1] > y + h || c.max[1] < y + 0.05) continue;
        const dx = x - clamp(x, c.min[0], c.max[0]), dz = z - clamp(z, c.min[2], c.max[2]);
        if (dx * dx + dz * dz < r * r) return false;
      }
      return true;
    },
    /** Random placement: tries n times inside the rectangle and calls put(x, z) where test passes. */
    scatter(n, [x0, z0, x1, z1], test, put) {
      for (let i = 0; i < n; i++) { const x = range(x0, x1), z = range(z0, z1); if (test(x, z)) put(x, z); }
    },
  };
  return kit;
}

const TAGS = { wood: 'wood', crate: 'wood', metal: 'metal', brick: 'stone', stone: 'stone', concrete: 'stone', plaster: 'stone', house: 'stone', panel: 'stone', roof: 'stone', plain: 'stone', snow: 'snow' };
// Trunk radius and collidable trunk height at scale 1.
export const TREES = { fir: { r: 0.22, h: 6 }, bare: { r: 0.2, h: 3.2 }, kapok: { r: 0.62, h: 11 }, palm: { r: 0.24, h: 7 } };
