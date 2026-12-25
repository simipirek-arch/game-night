// Fast builder for the weapons. Same interface as Rig (rig.js), but it writes straight into typed arrays, knows more shapes
// (lathes with a real bore, stocks, swept bands, printed marks), darkens the creases (baked into the vertex colours) and
// builds every model twice: in full for the first person and, with low = true, on a triangle budget for everybody else.
import * as THREE from 'three';
import { G, GLOW_OFFSET, HOT, UPRIGHT } from '../materials.js';
import { organic } from '../organic.js';
import { Model } from '../rig.js';
import { DECALS } from './skins.js';

const GLOW_FLAG = 0x1000000, LOW_BUDGET = 1450, PLASTIC = [12, 0.5, 0];
const { ShapeUtils, Vector2 } = THREE;
const surfaces = new Map(), linear = new Map(), _color = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
/** What a colour of the palette is made of. */
export const finish = (hex, surface) => surfaces.set(hex, surface);
const rgb = (hex) => {
  if (!linear.has(hex)) { _color.setHex(hex & 0xffffff); const g = hex & GLOW_FLAG ? GLOW_OFFSET : 0; linear.set(hex, [_color.r + g, _color.g + g, _color.b + g]); }
  return linear.get(hex);
};
const grow = (a, n) => { const b = new a.constructor(Math.max(a.length * 2, n)); b.set(a); return b; };
let pool = null, cells = [new Float32Array(0), new Float32Array(0)];
const SEG = (r) => (r < 0.0035 ? 7 : r < 0.008 ? 10 : r < 0.016 ? 16 : r < 0.04 ? 22 : r < 0.09 ? 28 : 36);

/** Smooth curve through points of any dimension; the ends are kept. */
export function curve(points, steps, closed = false) {
  const n = points.length, out = [], at = (i) => points[closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i))];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    for (let k = 0; k < steps; k++) { const t = k / steps, t2 = t * t, t3 = t2 * t; out.push(b.map((v, j) => 0.5 * (2 * v + (c[j] - a[j]) * t + (2 * a[j] - 5 * v + 4 * c[j] - d[j]) * t2 + (3 * v - a[j] - 3 * c[j] + d[j]) * t3))); }
  }
  if (!closed) out.push(points[n - 1]);
  return out;
}

export class GunRig {
  constructor(low = false) {
    this.low = low;
    this.bones = []; this.index = new Map(); this.fur = [];
    const a = pool ?? { p: new Float32Array(98304), n: new Float32Array(98304), c: new Float32Array(98304), k: new Uint8Array(131072), b: new Uint8Array(32768), t: new Uint32Array(65536) }; pool = null; // given back by build()
    this.p = a.p; this.n = a.n; this.c = a.c; this.k = a.k; this.b = a.b; this.t = a.t; this.v = 0; this.i = 0; this.parts = [];
    this.bone('root', null, [0, 0, 0]);
  }
  bone(name, parent, pos) {
    const p = parent === null ? -1 : this.id(parent), abs = p < 0 ? pos : pos.map((v, i) => v + this.bones[p].abs[i]);
    this.index.set(name, this.bones.length); this.bones.push({ name, parent: p, pos, abs });
    return this.on(name);
  }
  on(name) { this.current = this.id(name); return this; }
  id(name) { const i = this.index.get(name); if (i === undefined) throw new Error(`Unknown bone ${name}`); return i; }
  both(fn) { fn(1); fn(-1); return this; }
  /** Details that only the first person sees. */
  fine(fn) { if (!this.low) fn(); return this; }

  // ---- writing -------------------------------------------------------------------------------------------------------
  /** Opens a part: colour, surface and place of everything until #end. */
  #begin(color, pos, { r, s, m, y = false, hot = false, noise = 0.03 } = {}, verts, tris) {
    if ((this.v + verts) * 4 > this.k.length) { const n = (this.v + verts) * 3; this.p = grow(this.p, n); this.n = grow(this.n, n); this.c = grow(this.c, n); this.k = grow(this.k, (this.v + verts) * 4); this.b = grow(this.b, this.v + verts); }
    if (this.i + tris * 3 > this.t.length) this.t = grow(this.t, this.i + tris * 3);
    const [kind, rough, metal] = m ?? surfaces.get(color) ?? PLASTIC, abs = this.bones[this.current].abs, col = rgb(color);
    const shade = color & GLOW_FLAG ? 1 : 1 + noise * (Math.abs(Math.sin(this.parts.length * 12.9898)) * 2 - 1);
    this.kind = kind + (kind >= 10 && kind < 20 ? (y ? UPRIGHT : 0) + (hot ? HOT : 0) : 0); this.rough = rough * 255; this.metal = metal * 255;
    this.r = col[0] * shade; this.g = col[1] * shade; this.bl = col[2] * shade;
    _m.makeRotationFromQuaternion(_q.setFromEuler(r ? _e.set(r[0], r[1], r[2]) : _e.set(0, 0, 0)));
    const e = _m.elements, [sx, sy, sz] = s ?? [1, 1, 1];
    this.mat = [e[0] * sx, e[4] * sy, e[8] * sz, pos[0] + abs[0], e[1] * sx, e[5] * sy, e[9] * sz, pos[1] + abs[1], e[2] * sx, e[6] * sy, e[10] * sz, pos[2] + abs[2]];
    this.nor = s ? [e[0] / sx, e[4] / sy, e[8] / sz, e[1] / sx, e[5] / sy, e[9] / sz, e[2] / sx, e[6] / sy, e[10] / sz] : [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]];
    this.v0 = this.v; this.i0 = this.i;
    return this;
  }
  #put(x, y, z, a, b, c, wear) {
    const m = this.mat, q = this.nor, v = this.v++, i = v * 3, k = v * 4;
    this.p[i] = m[0] * x + m[1] * y + m[2] * z + m[3]; this.p[i + 1] = m[4] * x + m[5] * y + m[6] * z + m[7]; this.p[i + 2] = m[8] * x + m[9] * y + m[10] * z + m[11];
    const nx = q[0] * a + q[1] * b + q[2] * c, ny = q[3] * a + q[4] * b + q[5] * c, nz = q[6] * a + q[7] * b + q[8] * c, l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
    this.n[i] = nx * l; this.n[i + 1] = ny * l; this.n[i + 2] = nz * l;
    this.c[i] = this.r; this.c[i + 1] = this.g; this.c[i + 2] = this.bl;
    this.k[k] = this.kind; this.k[k + 1] = this.rough; this.k[k + 2] = this.metal; this.k[k + 3] = wear * 255;
    this.b[v] = this.current;
    return v;
  }
  #tri(a, b, c) { this.t[this.i++] = a; this.t[this.i++] = b; this.t[this.i++] = c; }
  #quad(a, b, c, d, flip) { if (flip) { this.#tri(a, c, b); this.#tri(a, d, c); } else { this.#tri(a, b, c); this.#tri(a, c, d); } }
  #end(keep = false) {
    let area = 0;
    if (this.low) for (let i = this.i0; i < this.i; i += 3) area += this.#area(i);
    this.parts.push({ v0: this.v0, v1: this.v, i0: this.i0, i1: this.i, score: keep ? 1e9 : area / Math.max(this.i - this.i0, 1) });
    return this;
  }
  #area(i) {
    const p = this.p, a = this.t[i] * 3, b = this.t[i + 1] * 3, c = this.t[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  }

  // ---- shapes --------------------------------------------------------------------------------------------------------
  /** Box with rounded edges. `taperY` scales x/z at the top, `taperZ` scales x/y at the front (-Z), `lean` shifts the top along Z. */
  box(size, color, pos, opts = {}) {
    const low = this.low, h = [size[0] / 2, size[1] / 2, size[2] / 2], small = Math.min(...size), [ty0, ty1] = opts.taperY ?? [1, 1], [tz0, tz1] = opts.taperZ ?? [1, 1], lean = opts.lean ?? 0;
    if (low && Math.max(...size) < 0.009) return this;
    const b = low ? 0 : Math.min(opts.bevel ?? Math.min(small * 0.2, 0.004), h[0] * 0.9, h[1] * 0.9, h[2] * 0.9), seg = h.map((v) => (low ? 1 : Math.min(12, Math.max(1, Math.round(v * 2 / 0.042)))));
    this.#begin(color, pos, opts, 24 * (seg[0] + 1) * (seg[1] + 1) + 24 * (seg[1] + 1) * (seg[2] + 1) + 400, 4 * (seg[0] * seg[1] + seg[1] * seg[2] + seg[0] * seg[2]) + 8 * (seg[0] + seg[1] + seg[2]) + 8);
    const q = [0, 0, 0], normal = [], bend = () => {
      const u = q[1] / size[1] + 0.5, w = 0.5 - q[2] / size[2];
      q[0] *= (1 + (ty0 - 1) * u) * (1 + (tz0 - 1) * w); q[2] = q[2] * (1 + (ty1 - 1) * u) + lean * q[1]; q[1] *= 1 + (tz1 - 1) * w;
    };
    const worn = Math.min(1, 0.0036 / Math.max(b, 1e-4)) ** 1.5, put = (n, wear) => { bend(); return this.#put(q[0], q[1], q[2], n[0], n[1], n[2], wear); };
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      const u = (a + 1) % 3, v = (a + 2) % 3, c = [];
      for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { q[a] = s * h[a]; q[u] = i * (h[u] - b); q[v] = j * (h[v] - b); bend(); c.push(q.slice()); }
      const x = c[3].map((w, i) => w - c[0][i]), y = c[2].map((w, i) => w - c[1][i]), n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = s / (Math.hypot(...n) || 1);
      normal[a * 2 + (s > 0 ? 1 : 0)] = n.map((w) => w * l);
    }
    for (let a = 0; a < 3; a++) {
      const u = (a + 1) % 3, v = (a + 2) % 3, nu = seg[u], nv = seg[v];
      for (const s of [-1, 1]) {
        const n = normal[a * 2 + (s > 0 ? 1 : 0)], base = this.v;
        for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { q[a] = s * h[a]; q[u] = (i / nu * 2 - 1) * (h[u] - b); q[v] = (j / nv * 2 - 1) * (h[v] - b); put(n, 0); }
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const o = base + j * (nu + 1) + i; this.#quad(o, o + 1, o + nu + 2, o + nu + 1, s < 0); }
        if (b) for (const t of [-1, 1]) {
          const n2 = normal[u * 2 + (t > 0 ? 1 : 0)], from = this.v;
          for (let j = 0; j <= nv; j++) {
            const w = (j / nv * 2 - 1) * (h[v] - b);
            q[a] = s * h[a]; q[u] = t * (h[u] - b); q[v] = w; put(n, worn);
            q[a] = s * (h[a] - b); q[u] = t * h[u]; q[v] = w; put(n2, worn);
          }
          for (let j = 0; j < nv; j++) { const o = from + j * 2; this.#quad(o, o + 1, o + 3, o + 2, s * t < 0); }
        }
      }
    }
    if (b) for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      const o = this.v, S = [x, y, z];
      for (let a = 0; a < 3; a++) { for (let i = 0; i < 3; i++) q[i] = S[i] * (h[i] - (i === a ? 0 : b)); put(normal[a * 2 + (S[a] > 0 ? 1 : 0)], worn); }
      if (x * y * z > 0) this.#tri(o, o + 1, o + 2); else this.#tri(o, o + 2, o + 1);
    }
    return this.#end();
  }

  /**
   * Turned part along Z (axis: 'y' or 'x' for the other ways). rows = [z, radius, worn edge?] from the front end; the outline runs from the
   * middle of the front around the outside to the middle of the back. Starting inside gives a hole.
   */
  lathe(rows, color, pos = [0, 0, 0], opts = {}) {
    let big = 0; for (const r of rows) big = Math.max(big, r[1]);
    const low = this.low; if (low && big < 0.0028) return this;
    const seg = low ? Math.min(opts.seg ?? 99, big < 0.012 ? 5 : big < 0.05 ? 7 : 10) : opts.seg ?? SEG(big), list = [];
    for (let i = 0; i < rows.length - 1; i++) {
      const a = rows[i], b = rows[i + 1], dt = b[0] - a[0], dr = b[1] - a[1], l = Math.hypot(dt, dr);
      if (l < 1e-6) continue;
      const worn = Math.min(1, 0.0045 / l) ** 1.5; // only narrow edges get worn, wide bands stay clean
      const cuts = low || opts.s || Math.min(a[1], b[1]) < 0.004 || Math.abs(dt) < 0.03 ? 1 : Math.min(12, Math.max(1, Math.round(l / 0.04)));
      for (let k = 0; k < cuts; k++) list.push({ a: [a[0] + dt * k / cuts, a[1] + dr * k / cuts], b: [a[0] + dt * (k + 1) / cuts, a[1] + dr * (k + 1) / cuts], n: [-dr / l, dt / l], w: a[2] && b[2] ? worn : 0 });
    }
    const flat = opts.flat || seg <= 4, meet = (p, q) => (!p || !q || p.n[0] * q.n[0] + p.n[1] * q.n[1] < 0.6 ? null : p.w !== q.w ? (p.w ? q.n : p.n) : [p.n[0] + q.n[0], p.n[1] + q.n[1]]);
    this.#begin(color, pos, opts, list.length * (seg + 1) * 4, list.length * seg * 2);
    const axis = opts.axis, put = (t, r, sa, ca, nt, nr, w) => (axis === 'y' ? this.#put(sa * r, t, ca * r, sa * nr, nt, ca * nr, w) : axis === 'x' ? this.#put(t, ca * r, sa * r, nt, ca * nr, sa * nr, w) : this.#put(ca * r, sa * r, t, ca * nr, sa * nr, nt, w));
    list.forEach((s, i) => {
      const na = meet(list[i - 1], s) ?? s.n, nb = meet(s, list[i + 1]) ?? s.n;
      if (flat) {
        for (let j = 0; j < seg; j++) {
          const a0 = ((j + 0.5) / seg) * Math.PI * 2, a1 = ((j + 1.5) / seg) * Math.PI * 2, am = (a0 + a1) / 2, sm = Math.sin(am), cm = Math.cos(am), o = this.v, raw = (t, r, a) => { const S = Math.sin(a), Co = Math.cos(a), n = s.n; return axis === 'y' ? this.#put(S * r, t, Co * r, sm * n[1], n[0], cm * n[1], s.w) : axis === 'x' ? this.#put(t, Co * r, S * r, n[0], cm * n[1], sm * n[1], s.w) : this.#put(Co * r, S * r, t, cm * n[1], sm * n[1], n[0], s.w); };
          raw(s.a[0], s.a[1], a0); raw(s.a[0], s.a[1], a1); raw(s.b[0], s.b[1], a1); raw(s.b[0], s.b[1], a0); this.#quad(o, o + 1, o + 2, o + 3, false);
        }
        return;
      }
      const o = this.v;
      for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2, sa = Math.sin(a), ca = Math.cos(a); put(s.a[0], s.a[1], sa, ca, na[0], na[1], s.w); put(s.b[0], s.b[1], sa, ca, nb[0], nb[1], s.w); }
      for (let j = 0; j < seg; j++) { const p = o + j * 2; if (s.a[1] > 1e-6) this.#tri(p, p + 2, p + 3); if (s.b[1] > 1e-6) this.#tri(p, p + 3, p + 1); }
    });
    return this.#end();
  }
  #rod(a, b, l, color, pos, opts, axis) {
    const h = l / 2, c = this.low ? 0 : Math.min(opts.c ?? Math.min(l * 0.25, Math.max(a, b) * 0.16, 0.003), l * 0.45), bore = opts.bore, rows = [];
    const ka = Math.min(c, a * 0.45), kb = Math.min(c, b * 0.45);
    if (bore) rows.push([-h + (opts.deep ?? Math.min(l * 0.8, 0.05)), 0], [-h + (opts.deep ?? Math.min(l * 0.8, 0.05)), bore], [-h, bore]); else if (!opts.open) rows.push([-h, 0]);
    if (a > 0.001 && !(opts.open && !bore)) rows.push([-h, a - ka, 1], [-h + ka, a, 1]); else rows.push([-h, a]);
    if (b > 0.001 && !opts.open) rows.push([h - kb, b, 1], [h, b - kb, 1], [h, 0]); else rows.push([h, b]);
    return this.lathe(rows, color, pos, axis ? { ...opts, axis, y: opts.y ?? axis === 'y' } : opts);
  }
  /** Cylinder or cone along Z; the first radius is the front (-Z) end. bore = radius of the hole in the front, deep = its depth. */
  tube(a, b, l, color, pos, opts = {}) { return this.#rod(a, b, l, color, pos, opts); }
  /** The same along Y; the first radius is the top. */
  post(top, bottom, l, color, pos, opts = {}) { return this.#rod(bottom, top, l, color, pos, opts, 'y'); }
  axle(r, l, color, pos, opts = {}) { return this.#rod(r, r, l, color, pos, opts, 'x'); }
  ball(radii, color, pos, opts = {}) {
    const s = typeof radii === 'number' ? [radii, radii, radii] : radii, big = Math.max(...s), n = this.low ? 4 : opts.n ? opts.n : big < 0.0055 ? 4 : big < 0.01 ? 5 : big < 0.02 ? 7 : big < 0.06 ? 11 : 15, rows = [];
    if (this.low && big < 0.006) return this;
    for (let i = 0; i <= n; i++) rows.push([-Math.cos((i / n) * Math.PI), Math.sin((i / n) * Math.PI)]);
    rows[0][1] = rows[n][1] = 0;
    return this.lathe(rows, color, pos, { ...opts, s, seg: this.low ? 6 : n * 2 });
  }

  /** Band or wire along a path. size = radius or [width across X, thickness]. */
  path(points, size, color, pos = [0, 0, 0], opts = {}) {
    const low = this.low, closed = !!opts.closed, steps = low ? 1 : opts.steps ?? 4, list = opts.sharp || low && points.length > 4 ? points : curve(points, steps, closed), n = list.length;
    const flat = Array.isArray(size), across = opts.across ?? [1, 0, 0], seg = flat ? 8 : low ? 3 : size < 0.002 ? 5 : size < 0.006 ? 7 : 10, ring = [];
    if (low && !flat && size < 0.0024) return this;
    if (flat) { const [w, t] = [size[0] / 2, size[1] / 2], k = low ? 0 : Math.min(w, t) * 0.45; if (low) ring.push([w, -t, 1, -1], [w, t, 1, 1], [-w, t, -1, 1], [-w, -t, -1, -1]); else ring.push([w, -t + k, 1, 0], [w, t - k, 1, 0], [w - k, t, 0, 1], [-w + k, t, 0, 1], [-w, t - k, -1, 0], [-w, -t + k, -1, 0], [-w + k, -t, 0, -1], [w - k, -t, 0, -1]); }
    else for (let j = 0; j < seg; j++) { const a = (j / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); ring.push([c * size, s * size, c, s]); }
    const m = ring.length; this.#begin(color, pos, opts, (n + 1) * m + m * 2, (n + 1) * m * 2);
    const o = this.v; let px = across;
    for (let i = 0; i < n; i++) {
      const a = list[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = list[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, T = d.map((v) => v / l);
      const dot = px[0] * T[0] + px[1] * T[1] + px[2] * T[2]; let X = px.map((v, j) => v - T[j] * dot); const lx = Math.hypot(...X);
      if (lx < 0.05) X = [T[1], -T[0], 0.001]; const lq = Math.hypot(...X) || 1; X = X.map((v) => v / lq); if (!flat || opts.follow) px = X;
      const Y = [T[1] * X[2] - T[2] * X[1], T[2] * X[0] - T[0] * X[2], T[0] * X[1] - T[1] * X[0]], c = list[i], f = opts.width?.(i / (n - 1)) ?? 1;
      for (const [x, y, nx, ny] of ring) this.#put(c[0] + (X[0] * x + Y[0] * y) * f, c[1] + (X[1] * x + Y[1] * y) * f, c[2] + (X[2] * x + Y[2] * y) * f, X[0] * nx + Y[0] * ny, X[1] * nx + Y[1] * ny, X[2] * nx + Y[2] * ny, flat ? 0.6 : 0.2);
    }
    for (let i = 0; i < (closed ? n : n - 1); i++) for (let j = 0; j < m; j++) { const a = o + i * m + j, b = o + i * m + (j + 1) % m, c = o + ((i + 1) % n) * m + j, d = o + ((i + 1) % n) * m + (j + 1) % m; this.#quad(a, b, d, c, false); }
    if (!closed) for (const [e, flip] of [[0, true], [n - 1, false]]) for (let j = 1; j < m - 1; j++) { const a = o + e * m; if (flip) this.#tri(a, a + j + 1, a + j); else this.#tri(a, a + j, a + j + 1); }
    return this.#end();
  }
  ring(radius, thick, color, pos, opts = {}) {
    const n = this.low ? 8 : opts.seg && opts.seg <= 8 ? opts.seg : radius < 0.012 ? 14 : radius < 0.04 ? 22 : 30, arc = opts.arc ?? Math.PI * 2, closed = arc > 6.28, pts = [];
    for (let i = 0; i < (closed ? n : n + 1); i++) { const a = (i / n) * arc; pts.push([Math.cos(a) * radius, Math.sin(a) * radius, 0]); }
    return this.path(pts, thick, color, pos, { ...opts, closed, sharp: true, across: [0, 0, 1] });
  }

  /** Grid of points, closed around (rows of rings), capped at both ends. */
  #hull(rows, color, pos, opts) {
    const m = rows[0].length, n = rows.length, o0 = this.#begin(color, pos, opts, n * (m + 1) + 2 * m + 2, n * m * 2 + 2 * m).v;
    const at = (i, j) => rows[i][(j + m) % m]; let sign = 1;
    const normal = (i, j) => { const a = at(Math.max(0, i - 1), j), b = at(Math.min(n - 1, i + 1), j), c = at(i, j - 1), d = at(i, j + 1), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]; return [(u[1] * v[2] - u[2] * v[1]) * sign, (u[2] * v[0] - u[0] * v[2]) * sign, (u[0] * v[1] - u[1] * v[0]) * sign]; };
    const mid = n >> 1, cx = [0, 1, 2].map((k) => rows[mid].reduce((s, p) => s + p[k], 0) / m); let out = 0;
    for (let j = 0; j < m; j++) { const q = at(mid, j), w = normal(mid, j); out += w[0] * (q[0] - cx[0]) + w[1] * (q[1] - cx[1]) + w[2] * (q[2] - cx[2]); }
    if (out < 0) sign = -1;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const q = at(i, j), w = normal(i, j); this.#put(q[0], q[1], q[2], w[0], w[1], w[2], opts.wear ?? 0); }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < m; j++) { const a = o0 + i * m + j, b = o0 + i * m + (j + 1) % m; this.#quad(a, a + m, b + m, b, sign < 0); }
    for (const e of [0, n - 1]) {
      const r = rows[e], c = [0, 1, 2].map((k) => r.reduce((s, p) => s + p[k], 0) / m), in_ = rows[e ? n - 2 : 1], d = [0, 1, 2].map((k) => c[k] - in_.reduce((s, p) => s + p[k], 0) / m), base = this.v;
      for (const q of r) this.#put(q[0], q[1], q[2], d[0], d[1], d[2], 0);
      const hub = this.#put(c[0], c[1], c[2], d[0], d[1], d[2], 0);
      for (let j = 0; j < m; j++) { const a = base + j, b = base + (j + 1) % m; if ((e === 0) === (sign > 0)) this.#tri(hub, a, b); else this.#tri(hub, b, a); }
    }
    return this.#end();
  }
  /** Skin over oval cross-sections [x, y, z, rx, ry, tilt]; tilt = PI/2 for a path along Y. `power` > 2 makes the ovals boxier. */
  loft(rows, color, pos = [0, 0, 0], opts = {}) {
    const seg = this.low ? 6 : opts.seg ?? 16, k = 2 / (opts.power ?? 2), list = this.low || opts.steps === 0 ? rows : curve(rows.map((r) => (r.length > 5 ? r : [...r, 0])), opts.steps ?? 3);
    return this.#hull(list.map(([x, y, z, rx, ry, tilt = 0]) => Array.from({ length: seg }, (_, i) => { const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), px = Math.sign(c) * Math.abs(c) ** k * rx, py = Math.sign(s) * Math.abs(s) ** k * ry; return [x + px, y + py * Math.cos(tilt), z + py * Math.sin(tilt)]; })), color, pos, { y: rows[0][5] > 1, ...opts });
  }
  /** Shoulder stock and other carved wood along Z: rows = [z, bottom, top, width, power]. */
  carve(rows, color, opts = {}) {
    const seg = this.low ? 6 : 20, list = this.low ? rows : curve(rows.map((r) => [...r, 2.6].slice(0, 5)), opts.steps ?? 4);
    return this.#hull(list.map(([z, b, t, w, p = 2.6]) => Array.from({ length: seg }, (_, i) => { const a = ((i + 0.5) / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = 2 / p; return [Math.sign(c) * Math.abs(c) ** k * w / 2, (b + t) / 2 + Math.sign(s) * Math.abs(s) ** k * (t - b) / 2, z]; })), color, opts.at ?? [0, 0, 0], opts);
  }

  /** Side silhouette of [z, y, corner radius?] points, extruded across X. cr = radius of all corners. */
  profile(points, width, color, pos = [0, 0, 0], opts = {}) {
    const low = this.low; let outline = points.map((p) => [p[0], p[1], p[2] ?? opts.cr ?? 0]), area = 0;
    for (let i = 0; i < outline.length; i++) { const a = outline[i], b = outline[(i + 1) % outline.length]; area += a[0] * b[1] - b[0] * a[1]; }
    if (area < 0) outline.reverse();
    if (!low) outline = outline.flatMap((p, i, all) => {
      if (!p[2]) return [p];
      const a = all[(i + all.length - 1) % all.length], b = all[(i + 1) % all.length], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), u = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], v = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
      const turn = Math.PI - Math.acos(Math.min(1, Math.max(-1, u[0] * v[0] + u[1] * v[1]))); if (turn < 0.15) return [p];
      const d = Math.min(p[2] * Math.tan(turn / 2), la * 0.48, lb * 0.48), n = Math.max(2, Math.ceil(turn / 0.5)), out = [];
      for (let k = 0; k <= n; k++) { const t = k / n, w = 1 - t; out.push([p[0] + (u[0] * w * w + v[0] * t * t) * d, p[1] + (u[1] * w * w + v[1] * t * t) * d]); }
      return out;
    });
    const n = outline.length, b = low ? 0 : Math.min(opts.bevel ?? Math.min(0.004, width * 0.2), width * 0.45), edge = [], inset = [], smooth = [];
    for (let i = 0; i < n; i++) { const p = outline[i], q = outline[(i + 1) % n], dz = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dz, dy) || 1; edge.push([dy / l, -dz / l]); }
    for (let i = 0; i < n; i++) {
      const e = edge[(i + n - 1) % n], f = edge[i], dot = e[0] * f[0] + e[1] * f[1], k = b * 0.85 / Math.max(0.35, 1 + dot);
      inset.push(new Vector2(outline[i][0] - (e[0] + f[0]) * k, outline[i][1] - (e[1] + f[1]) * k)); smooth.push(dot > 0.72);
    }
    let faces; try { faces = ShapeUtils.triangulateShape(inset, []); } catch { faces = []; }
    this.#begin(color, pos, opts, n * 10, n * 8 + faces.length * 2);
    const x = width / 2, worn = Math.min(1, 0.0036 / Math.max(b, 1e-4)) ** 1.5;
    for (const s of [-1, 1]) {
      const o = this.v; for (const p of inset) this.#put(s * x, p.y, p.x, s, 0, 0, 0);
      for (const [a, c, d] of faces) if (s < 0) this.#tri(o + a, o + c, o + d); else this.#tri(o + a, o + d, o + c);
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, e = edge[i], na = smooth[i] ? [e[0] + edge[(i + n - 1) % n][0], e[1] + edge[(i + n - 1) % n][1]] : e, nb = smooth[j] ? [e[0] + edge[j][0], e[1] + edge[j][1]] : e, p = outline[i], q = outline[j];
      const w = this.v; this.#put(-x + b, p[1], p[0], 0, na[1], na[0], 0); this.#put(-x + b, q[1], q[0], 0, nb[1], nb[0], 0); this.#put(x - b, q[1], q[0], 0, nb[1], nb[0], 0); this.#put(x - b, p[1], p[0], 0, na[1], na[0], 0);
      this.#quad(w, w + 1, w + 2, w + 3, true);
      if (b) for (const s of [-1, 1]) { const o = this.v; this.#put(s * x, inset[i].y, inset[i].x, s, 0, 0, worn); this.#put(s * x, inset[j].y, inset[j].x, s, 0, 0, worn); this.#put(s * (x - b), q[1], q[0], 0, nb[1], nb[0], worn); this.#put(s * (x - b), p[1], p[0], 0, na[1], na[0], worn); this.#quad(o, o + 1, o + 2, o + 3, s < 0); }
    }
    return this.#end();
  }

  /** Sticker or print from the sheet in skins.js: h = height in metres, side = 1 right, -1 left, 'up'. tint colours a print. turn = radians. */
  decal(name, pos, h, { side = 1, tint = 0xffffff, turn = 0, rough = 0.5, tilt = 0, on } = {}) {
    if (this.low) return this;
    const [c, r, w, l, sticker] = DECALS[name], hw = h * w / l / 2, hh = h / 2, S = Math.sin(turn), Co = Math.cos(turn);
    this.#begin(tint, pos, { m: [sticker ? 20 : 21, 0, 0], noise: 0, r: on ?? (side === 'up' ? [-Math.PI / 2 + tilt, 0, 0] : [0, side * Math.PI / 2, 0]) }, 4, 2);
    if (tilt && side !== 'up' && !on) { _m.makeRotationFromEuler(_e.set(-tilt, side * Math.PI / 2, 0, 'YXZ')); const e = _m.elements; for (const [i, j] of [[0, 0], [1, 4], [2, 8], [4, 1], [5, 5], [6, 9], [8, 2], [9, 6], [10, 10]]) this.mat[i] = e[j]; this.nor = [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]]; }
    const o = this.v;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const v = this.#put((x * hw) * Co - (y * hh) * S, (x * hw) * S + (y * hh) * Co, 0, 0, 0, 1, rough) * 4;
      this.k[v + 1] = (c + (x > 0 ? w : 0)) * 5; this.k[v + 2] = 255 - (r + (y > 0 ? 0 : l)) * 5;
    }
    this.#quad(o, o + 1, o + 2, o + 3, false);
    return this.#end();
  }

  /** Soft body from the primitives of organic.js; every primitive follows one bone. paint as in rig.js. */
  organic(prims, options, paint) {
    const mesh = organic(prims, (name) => this.id(name), options), n = mesh.ao.length, out = { c: new THREE.Color(), m: G.hide, wear: 0 }, p = [0, 0, 0], q = [0, 0, 0], back = this.current;
    this.current = 0; this.#begin(0, [0, 0, 0], { m: G.hide }, n, mesh.index.length / 3);
    for (let v = 0; v < n; v++) {
      for (let i = 0; i < 3; i++) { p[i] = mesh.position[v * 3 + i]; q[i] = mesh.normal[v * 3 + i]; }
      const prim = prims[mesh.near[v]]; out.wear = 0; paint(p, q, prim, out);
      const ao = 0.5 + mesh.ao[v] * 0.55; this.r = out.c.r * ao; this.g = out.c.g * ao; this.bl = out.c.b * ao; this.kind = out.m[0]; this.rough = out.m[1] * 255; this.metal = out.m[2] * 255; this.current = mesh.skin[v * 4];
      this.#put(p[0], p[1], p[2], q[0], q[1], q[2], out.wear);
    }
    for (const i of mesh.index) this.t[this.i++] = this.v0 + i;
    this.current = back;
    return this.#end(true);
  }

  // ---- finishing -----------------------------------------------------------------------------------------------------
  /** apart = the bones lie on top of each other at rest: every bone is shaded alone. */
  build({ apart = false } = {}) {
    if (this.low) this.#thin();
    if (apart) for (let i = 1; i < this.bones.length; i++) this.#occlude(i); else this.#occlude(-1);
    const n = this.v, skin = new Uint8Array(n * 4), weight = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { skin[i * 4] = this.b[i]; weight[i * 4] = 1; }
    const model = new Model({ bones: this.bones, count: n, position: this.p.subarray(0, n * 3), normal: this.n.subarray(0, n * 3), color: this.c.subarray(0, n * 3), surf: this.k.subarray(0, n * 4), triangles: this.t.subarray(0, this.i), skin, weight, fur: this.fur });
    pool = { p: this.p, n: this.n, c: this.c, k: this.k, b: this.b, t: this.t };
    return model;
  }
  /** Leaves the least visible parts out until the budget fits. */
  #thin() {
    let count = this.i / 3; if (count <= LOW_BUDGET) return;
    const order = this.parts.slice().sort((a, b) => a.score - b.score), drop = new Set();
    for (const p of order) { if (count <= LOW_BUDGET) break; drop.add(p); count -= (p.i1 - p.i0) / 3; }
    let v = 0, i = 0;
    for (const p of this.parts) {
      if (drop.has(p)) continue;
      const by = p.v0 - v;
      for (let k = p.i0; k < p.i1; k++) this.t[i++] = this.t[k] - by;
      this.p.copyWithin(v * 3, p.v0 * 3, p.v1 * 3); this.n.copyWithin(v * 3, p.v0 * 3, p.v1 * 3); this.c.copyWithin(v * 3, p.v0 * 3, p.v1 * 3); this.k.copyWithin(v * 4, p.v0 * 4, p.v1 * 4); this.b.copyWithin(v, p.v0, p.v1);
      v += p.v1 - p.v0;
    }
    this.v = v; this.i = i;
  }
  /** Marks the cells that the surface passes through, blurs them and darkens every vertex by what lies just in front of it. */
  #occlude(only) {
    const { p, n, c, t, k } = this, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < this.v * 3; i += 3) if (only < 0 || this.b[i / 3] === only) for (let a = 0; a < 3; a++) { const v = p[i + a]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
    const long = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), cell = this.low ? Math.max(0.009, long / 60) : Math.min(0.011, Math.max(0.0056, long / 105)), f = 1 / cell;
    const X = Math.ceil((hi[0] - lo[0]) * f) + 7, Y = Math.ceil((hi[1] - lo[1]) * f) + 7, Z = Math.ceil((hi[2] - lo[2]) * f) + 7, XY = X * Y, ox = lo[0] - cell * 3, oy = lo[1] - cell * 3, oz = lo[2] - cell * 3;
    const size = XY * Z; if (cells[0].length < size) cells = [new Float32Array(size * 1.3 | 0), new Float32Array(size * 1.3 | 0)]; let [g, h] = cells; g.fill(0, 0, size); h.fill(0, 0, size);
    for (let i = 0; i < this.i; i += 3) {
      if (only >= 0 && this.b[t[i]] !== only) continue;
      const a = t[i] * 3, b = t[i + 1] * 3, d = t[i + 2] * 3, m = Math.max(Math.abs(p[b] - p[a]) + Math.abs(p[b + 1] - p[a + 1]) + Math.abs(p[b + 2] - p[a + 2]), Math.abs(p[d] - p[a]) + Math.abs(p[d + 1] - p[a + 1]) + Math.abs(p[d + 2] - p[a + 2])), s = Math.min(24, Math.ceil(m * f * 0.62)) || 1;
      for (let u = 0; u <= s; u++) for (let v = 0; v <= s - u; v++) { const w1 = u / s, w2 = v / s, w0 = 1 - w1 - w2; g[(((p[a] * w0 + p[b] * w1 + p[d] * w2 - ox) * f) | 0) + X * (((p[a + 1] * w0 + p[b + 1] * w1 + p[d + 1] * w2 - oy) * f) | 0) + XY * (((p[a + 2] * w0 + p[b + 2] * w1 + p[d + 2] * w2 - oz) * f) | 0)] = 1; }
    }
    for (const step of [1, X, XY]) { for (let i = step * 2, e = size - step * 2; i < e; i++) h[i] = (g[i - step * 2] + g[i + step * 2] + 2 * (g[i - step] + g[i + step]) + 3 * g[i]) * (1 / 9); [g, h] = [h, g]; }
    const reach = cell * 1.5;
    for (let v = 0; v < this.v; v++) {
      const i = v * 3; if (c[i] >= GLOW_OFFSET - 0.1 || only >= 0 && this.b[v] !== only) continue;
      const x = (p[i] + n[i] * reach - ox) * f - 0.5, y = (p[i + 1] + n[i + 1] * reach - oy) * f - 0.5, z = (p[i + 2] + n[i + 2] * reach - oz) * f - 0.5, x0 = x | 0, y0 = y | 0, z0 = z | 0, u = x - x0, w = y - y0, q = z - z0, o = x0 + X * y0 + XY * z0;
      const s = ((g[o] * (1 - u) + g[o + 1] * u) * (1 - w) + (g[o + X] * (1 - u) + g[o + X + 1] * u) * w) * (1 - q) + ((g[o + XY] * (1 - u) + g[o + XY + 1] * u) * (1 - w) + (g[o + XY + X] * (1 - u) + g[o + XY + X + 1] * u) * w) * q;
      const ao = Math.min(1, Math.max(0.3, 1.3 - s * 1.9)) * (0.93 + 0.07 * n[i + 1]);
      c[i] *= ao; c[i + 1] *= ao; c[i + 2] *= ao;
      if (ao < 0.75 && k[v * 4] < 20) k[v * 4 + 3] *= 0.4; // edges in a corner do not get worn
    }
  }
}
