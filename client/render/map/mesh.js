// Collects triangles per material and turns them into merged geometries, so a whole map is a handful of draw calls.
import * as THREE from 'three';

const tmp = new THREE.Color();
const cache = new Map();
/** Hex (sRGB) -> linear [r, g, b]. */
export function lin(c) {
  if (Array.isArray(c)) return c;
  let v = cache.get(c);
  if (!v) { tmp.set(c); cache.set(c, v = [tmp.r, tmp.g, tmp.b]); }
  return v;
}
export const shade = (c, k) => { const a = lin(c); return [a[0] * k, a[1] * k, a[2] * k]; };
export const mix = (a, b, t) => { a = lin(a); b = lin(b); return [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t); };

const ORIGIN = [0, 0], LEAF_SOLID = [0.63, 0.25]; // the opaque white cell of the foliage atlas
class Bucket { pos = []; nor = []; uv = []; col = []; }

// Metres per texture repeat; 0 = one repeat per face.
export const SCALE = { plain: 4, plaster: 5, brick: 2, roof: 2.4, stone: 4, cliffRock: 5, wood: 2, metal: 1.6, concrete: 5, ballast: 2, moss: 4, cloth: 2, logs: 2.4, fencePanel: 3, crate: 0 };
const FIT = { house: [3, 12.8], panel: [3, 11.2], church: [4, 34] }; // bay width, height of the whole texture (4 bays wide)

/** Crates: whole pictures, one per face, several beside each other on long ones. */
const whole = (w, h) => { const u = Math.max(1, Math.round(w / 1.6)), v = Math.max(1, Math.round(h / 1.6)); return [[0, 0], [u, 0], [u, v], [0, v]]; };

export class Mesher {
  buckets = new Map();
  ox = 0; oy = 0; oz = 0; c = 1; s = 0; k = 1;

  /** Sets the local frame of the following calls. */
  at(x = 0, y = 0, z = 0, ry = 0, scale = 1) { this.ox = x; this.oy = y; this.oz = z; this.c = Math.cos(ry); this.s = Math.sin(ry); this.k = scale; return this; }
  bucket(mat) { let b = this.buckets.get(mat); if (!b) this.buckets.set(mat, b = new Bucket()); return b; }
  world([x, y, z]) { const k = this.k; return [this.ox + (x * this.c + z * this.s) * k, this.oy + y * k, this.oz + (z * this.c - x * this.s) * k]; }

  /** Polygon (3 or 4 corners, counter-clockwise from outside) in the local frame. cols: one colour or one per corner. normals optional (world). */
  poly(mat, pts, uvs, cols, normals) {
    const none = mat === 'leaf' ? LEAF_SOLID : ORIGIN;
    const b = this.bucket(mat), w = pts.map((p) => this.world(p)), many = Array.isArray(cols) && Array.isArray(cols[0]);
    const [p, q, r] = w, ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    // Natural rock without its own coordinates is mapped from the side it faces, in world space, so that neighbours fit together.
    if (!uvs && mat === 'cliffRock') { const t = this.rockTile ?? 5; uvs = w.map((v) => (Math.abs(ny) > 0.7 ? [v[0] / t, v[2] / t] : [(Math.abs(nx) > Math.abs(nz) ? v[2] : v[0]) / t, v[1] / t])); }
    for (let t = 2; t < w.length; t++) for (const i of [0, t - 1, t]) {
      b.pos.push(w[i][0], w[i][1], w[i][2]);
      const n = normals && normals[i];
      if (n) b.nor.push(n[0], n[1], n[2]); else b.nor.push(nx, ny, nz);
      const t2 = uvs ? uvs[i] : none; b.uv.push(t2[0], t2[1]);
      const c = many ? cols[i] : cols;
      b.col.push(c[0], c[1], c[2]);
    }
  }

  /** Box standing on y0. opt: top [mat, colour], bottom (draw underside), seed, ao (darkening at the foot) */
  box(mat, x, y0, z, sx, sy, sz, color, opt = {}) {
    const X0 = x - sx / 2, X1 = x + sx / 2, Z0 = z - sz / 2, Z1 = z + sz / 2, y1 = y0 + sy;
    const grounded = y0 <= 0.35;
    const c = lin(color), d = shade(color, opt.ao ?? (grounded ? 0.76 : 0.88)), cols = [d, d, c, c];
    const side = (a, b, len, off) => this.poly(mat, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], this.sideUV(mat, len, sy, off, y0, opt), cols);
    side([X0, Z1], [X1, Z1], sx, X0); side([X1, Z0], [X0, Z0], sx, -X1); side([X1, Z1], [X1, Z0], sz, -Z1); side([X0, Z0], [X0, Z1], sz, Z0);
    const [tm, tc] = opt.top || [FIT[mat] ? 'plain' : mat, color];
    const k = SCALE[tm] ?? 4, uv = k ? [[X0 / k, -Z1 / k], [X1 / k, -Z1 / k], [X1 / k, -Z0 / k], [X0 / k, -Z0 / k]] : whole(sx, sz);
    this.poly(tm, [[X0, y1, Z1], [X1, y1, Z1], [X1, y1, Z0], [X0, y1, Z0]], uv, lin(tc));
    if (y0 > 0.3 || opt.bottom) this.poly(FIT[mat] ? 'plain' : mat, [[X0, y0, Z0], [X1, y0, Z0], [X1, y0, Z1], [X0, y0, Z1]], uv, shade(color, 0.62));
  }
  sideUV(mat, len, h, off, y0, opt) {
    const fit = FIT[mat];
    if (fit) { const n = Math.max(1, Math.round(len / fit[0])) / 4, u = (opt.seed || 0) / 4, w = opt.floor ? 0.25 : 0, v = w + h / fit[1]; return [[u, w], [u + n, w], [u + n, v], [u, v]]; } // floor: starts on the first floor, without doors
    const k = SCALE[mat] ?? 4;
    if (!k) return whole(len, h);
    return [[off / k, y0 / k], [(off + len) / k, y0 / k], [(off + len) / k, (y0 + h) / k], [off / k, (y0 + h) / k]];
  }

  /** Wedge like a ramp collider: rises from y0 to y0 + sy towards dir. */
  ramp(mat, x, y0, z, sx, sy, sz, dir, color, opt = {}) {
    // Work in a frame where the surface rises towards -z, then turn it.
    const turn = { 'z-': 0, 'x-': 1, 'z+': 2, 'x+': 3 }[dir], ry = turn * Math.PI / 2, along = turn % 2 ? sx : sz, w = turn % 2 ? sz : sx;
    const saved = [this.ox, this.oy, this.oz, this.c, this.s, this.k];
    const [wx, wy, wz] = this.world([x, y0, z]);
    this.at(wx, wy, wz, ry);
    const a = w / 2, b = along / 2, k = SCALE[mat] || 2, [sm, sc] = opt.side || [mat, color], sk = SCALE[sm] || 2, c = lin(color), side = lin(sc), low = shade(sc, 0.78);
    const uv = (p, q, m) => [p / m, q / m];
    this.poly(sm, [[a, 0, -b], [-a, 0, -b], [-a, sy, -b], [a, sy, -b]], [uv(0, 0, sk), uv(w, 0, sk), uv(w, sy, sk), uv(0, sy, sk)], [low, low, side, side]);
    if (y0 > 0.3) this.poly(sm, [[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b]], [uv(-a, -b, sk), uv(a, -b, sk), uv(a, b, sk), uv(-a, b, sk)], shade(sc, 0.65));
    if (opt.steps) {
      const n = Math.max(2, Math.round(sy / 0.24)), run = along / n, rise = sy / n;
      for (let i = 0; i < n; i++) {
        const zf = b - i * run, zb = zf - run, y = Math.min(sy, rise * (i + 0.5) + 0.02), yp = Math.max(0, rise * (i - 0.5) + 0.02), lit = shade(color, i % 2 ? 1 : 0.94);
        this.poly(mat, [[-a, y, zf], [a, y, zf], [a, y, zb], [-a, y, zb]], [uv(-a, zf, k), uv(a, zf, k), uv(a, zb, k), uv(-a, zb, k)], lit);
        this.poly(mat, [[-a, i ? yp : 0, zf], [a, i ? yp : 0, zf], [a, y, zf], [-a, y, zf]], [uv(-a, yp, k), uv(a, yp, k), uv(a, y, k), uv(-a, y, k)], shade(color, 0.72));
        this.poly(sm, [[a, 0, zf], [a, 0, zb], [a, y, zb], [a, y, zf]], [uv(-zf, 0, sk), uv(-zb, 0, sk), uv(-zb, y, sk), uv(-zf, y, sk)], [low, low, side, side]);
        this.poly(sm, [[-a, 0, zb], [-a, 0, zf], [-a, y, zf], [-a, y, zb]], [uv(zb, 0, sk), uv(zf, 0, sk), uv(zf, y, sk), uv(zb, y, sk)], [low, low, side, side]);
      }
    } else {
      const l = Math.hypot(along, sy);
      this.poly(mat, [[-a, 0, b], [a, 0, b], [a, sy, -b], [-a, sy, -b]], [uv(-a, 0, k), uv(a, 0, k), uv(a, l, k), uv(-a, l, k)], c);
      this.poly(sm, [[a, 0, b], [a, 0, -b], [a, sy, -b]], [uv(-b, 0, sk), uv(b, 0, sk), uv(b, sy, sk)], side);
      this.poly(sm, [[-a, 0, -b], [-a, 0, b], [-a, sy, -b]], [uv(-b, 0, sk), uv(b, 0, sk), uv(-b, sy, sk)], side);
    }
    [this.ox, this.oy, this.oz, this.c, this.s, this.k] = saved;
  }

  /** Tapered tube between two local points with smooth normals. */
  tube(mat, a, b, r0, r1, seg, color, { caps = true, color2 = color, uvk = SCALE[mat] || 2 } = {}) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1, n = d.map((v) => v / L);
    const h = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let u = [h[1] * n[2] - h[2] * n[1], h[2] * n[0] - h[0] * n[2], h[0] * n[1] - h[1] * n[0]];
    const ul = Math.hypot(...u); u = u.map((v) => v / ul);
    const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const c0 = lin(color), c1 = lin(color2), dirs = [], lo = [], hi = [], nr = [];
    for (let i = 0; i <= seg; i++) {
      const t = (i / seg) * Math.PI * 2, e = [0, 1, 2].map((j) => u[j] * Math.cos(t) + v[j] * Math.sin(t));
      dirs.push(e); lo.push(a.map((p, j) => p + e[j] * r0)); hi.push(b.map((p, j) => p + e[j] * r1));
      nr.push([e[0] * this.c + e[2] * this.s, e[1], e[2] * this.c - e[0] * this.s]);
    }
    const per = Math.PI * 2 * Math.max(r0, r1) / seg / uvk;
    for (let i = 0; i < seg; i++) {
      const U0 = i * per, U1 = U0 + per, V = L / uvk;
      if (r1 > 0.001) this.poly(mat, [lo[i], lo[i + 1], hi[i + 1], hi[i]], mat === 'leaf' ? null : [[U0, 0], [U1, 0], [U1, V], [U0, V]], [c0, c0, c1, c1], [nr[i], nr[i + 1], nr[i + 1], nr[i]]);
      else this.poly(mat, [lo[i], lo[i + 1], hi[i]], mat === 'leaf' ? null : [[U0, 0], [U1, 0], [U0, V]], [c0, c0, c1]);
      if (caps && r1 > 0.001) this.poly(mat, [b, hi[i], hi[i + 1]], [[0, 0], [r1 / uvk, 0], [0, r1 / uvk]], c1);
    }
  }
  cyl(mat, x, y0, z, r, h, color, seg = 12, r1 = r) {
    const aoColor = mat === 'glow' || y0 > 0.35 ? color : shade(color, 0.78);
    this.tube(mat, [x, y0, z], [x, y0 + h, z], r, r1, seg, aoColor, { color2: color });
  }

  ball(mat, x, y, z, r, color, sy = 1, seg = 8) {
    const rows = Math.max(3, seg >> 1), c = lin(color), emitUv = mat !== 'leaf';
    const at = (i, j) => { const t = (i / rows) * Math.PI, p = (j / seg) * Math.PI * 2; return [Math.sin(t) * Math.cos(p), Math.cos(t), -Math.sin(t) * Math.sin(p)]; };
    for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) {
      const n = [at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), at(i, j)], p = n.map((e) => [x + e[0] * r, y + e[1] * r * sy, z + e[2] * r]);
      const w = n.map((e) => [e[0] * this.c + e[2] * this.s, e[1], e[2] * this.c - e[0] * this.s]);
      const uv = emitUv ? [[j / seg, 1 - (i + 1) / rows], [(j + 1) / seg, 1 - (i + 1) / rows], [(j + 1) / seg, 1 - i / rows], [j / seg, 1 - i / rows]] : null;
      if (i === 0) this.poly(mat, [p[0], p[1], p[2]], uv ? [uv[0], uv[1], uv[2]] : null, c, [w[0], w[1], w[2]]);
      else if (i === rows - 1) this.poly(mat, [p[0], p[2], p[3]], uv ? [uv[0], uv[2], uv[3]] : null, c, [w[0], w[2], w[3]]);
      else this.poly(mat, p, uv, c, w);
    }
  }

  geometry(mat) {
    const b = this.buckets.get(mat), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    return g;
  }
}
