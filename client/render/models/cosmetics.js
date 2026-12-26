// Funny hats and accessories for hunters and all playable animal species.
// Shared memoized geometry (<= 900 tris, 1-2 draw calls) using materials.js and BODY_LODS distance culling.
import * as THREE from 'three';
import { ANIMALS } from '../../../shared/defs.js';
import { BODY_LODS, distanceTo } from './lod.js';
import { G, GLOW_OFFSET, M, bodyMaterial } from './materials.js';
import { glow, memo } from './rig.js';

const GLOW_FLAG = 0x1000000;
const NEAR = BODY_LODS.far[0];
const FAR = BODY_LODS.far[1];
const TAU = Math.PI * 2;
const HALF_PI = Math.PI / 2;

const _col = new THREE.Color();
const _mat = new THREE.Matrix4();
const _nmat = new THREE.Matrix3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _pos = new THREE.Vector3();
const _scl = new THREE.Vector3();
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();

/** Rotates a point [x, y, z] by Euler [rx, ry, rz] (matches Craft's rotation around origin). */
function rotPt(p, r) {
  _v.set(p[0], p[1], p[2]).applyEuler(_e.set(r[0], r[1], r[2]));
  return [_v.x, _v.y, _v.z];
}

/** Shared translucent glass material used only for the monocle pane (2nd draw call). */
const lensMaterial = new THREE.MeshStandardMaterial({
  color: 0xbce6ff,
  roughness: 0.08,
  metalness: 0.12,
  transparent: true,
  opacity: 0.34,
  depthWrite: false,
  side: THREE.DoubleSide,
});

// ---- Lightweight merged-geometry builder (compatible with bodyMaterial) -----------------------------------------

class Craft {
  constructor() {
    this.position = [];
    this.normal = [];
    this.color = [];
    this.surf = [];
    this.index = [];
    this.count = 0;
  }

  #xform(pos, r, s) {
    _pos.set(pos[0], pos[1], pos[2]);
    _e.set(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0);
    _q.setFromEuler(_e);
    _scl.set(s ? s[0] : 1, s ? s[1] : 1, s ? s[2] : 1);
    _mat.compose(_pos, _q, _scl);
    _nmat.getNormalMatrix(_mat);
  }

  #vert(x, y, z, nx, ny, nz, hex, surf, wear = 0, shade = 1) {
    _v.set(x, y, z).applyMatrix4(_mat);
    _n.set(nx, ny, nz).applyMatrix3(_nmat);
    const l = _n.length();
    if (l > 1e-8) _n.divideScalar(l); else _n.set(0, 1, 0);
    const g = (hex & GLOW_FLAG) !== 0;
    _col.setHex(hex & 0xffffff);
    const k = g ? 1 : shade;
    this.position.push(_v.x, _v.y, _v.z);
    this.normal.push(_n.x, _n.y, _n.z);
    this.color.push(
      g ? _col.r + GLOW_OFFSET : _col.r * k,
      g ? _col.g + GLOW_OFFSET : _col.g * k,
      g ? _col.b + GLOW_OFFSET : _col.b * k,
    );
    const [kind, rough, metal] = surf ?? M.cloth;
    this.surf.push(kind, Math.round(rough * 255), Math.round(metal * 255), Math.round(wear * 255));
    return this.count++;
  }

  #tri(a, b, c) { this.index.push(a, b, c); }

  /** Surface of revolution around Y. rows = [[y, r, hex?, surf?], ...] from bottom to top. */
  lathe(rows, color, pos = [0, 0, 0], opts = {}) {
    const seg = opts.seg ?? 14, m = opts.m ?? M.cloth, pwr = 2 / (opts.power ?? 2);
    const wave = opts.wave, colorFn = opts.colorFn, shadeFn = opts.shadeFn;
    this.#xform(pos, opts.r, opts.s);
    const nRows = rows.length;
    const segN = [];
    for (let i = 0; i < nRows - 1; i++) {
      const dy = rows[i + 1][0] - rows[i][0], dr = rows[i + 1][1] - rows[i][1], l = Math.hypot(dy, dr) || 1;
      segN.push([dy / l, -dr / l]);
    }
    const rowN = [];
    for (let i = 0; i < nRows; i++) {
      const a = segN[i - 1], b = segN[i];
      if (a && b && a[0] * b[0] + a[1] * b[1] > 0.45) {
        const nr = a[0] + b[0], ny = a[1] + b[1], l = Math.hypot(nr, ny) || 1;
        rowN.push([nr / l, ny / l]);
      } else rowN.push(b ?? a ?? [1, 0]);
    }
    const base = this.count;
    for (let i = 0; i < nRows; i++) {
      const [y, rBase, rHex, rSurf] = rows[i];
      const [nr, ny] = rowN[i];
      for (let j = 0; j < seg; j++) {
        const a = (j / seg) * TAU, sa = Math.sin(a), ca = Math.cos(a);
        const w = wave ? 1 + wave[0] * Math.cos(a * wave[1] + (wave[2] ?? 0) + i * (wave[3] ?? 0)) : 1;
        const r = rBase * w;
        const px = Math.sign(sa) * Math.abs(sa) ** pwr * r;
        const pz = Math.sign(ca) * Math.abs(ca) ** pwr * r;
        const nx = rBase < 1e-6 ? 0 : sa * nr;
        const nz = rBase < 1e-6 ? 0 : ca * nr;
        const nny = rBase < 1e-6 ? (i === 0 ? -1 : 1) : ny;
        const hex = colorFn ? colorFn(i, j, seg) : (rHex ?? color);
        const shade = shadeFn ? shadeFn(i, j, seg) : (0.93 + 0.07 * (i / Math.max(1, nRows - 1)));
        this.#vert(px, y, pz, nx, nny, nz, hex, rSurf ?? m, opts.wear ?? 0, shade);
      }
    }
    for (let i = 0; i < nRows - 1; i++) {
      const r0 = rows[i][1], r1 = rows[i + 1][1];
      for (let j = 0; j < seg; j++) {
        const j1 = (j + 1) % seg;
        const a0 = base + i * seg + j, b0 = base + i * seg + j1;
        const a1 = base + (i + 1) * seg + j, b1 = base + (i + 1) * seg + j1;
        if (r0 > 1e-6) this.#tri(a0, b0, b1);
        if (r1 > 1e-6) this.#tri(a0, b1, a1);
      }
    }
    return this;
  }

  /** UV ellipsoid; bump adds gentle fluffy puffing for pompoms. */
  ball(radii, color, pos = [0, 0, 0], opts = {}) {
    const [rx, ry, rz] = typeof radii === 'number' ? [radii, radii, radii] : radii;
    const lon = opts.lon ?? 8, lat = opts.lat ?? 5, bump = opts.bump ?? 0;
    const rows = [];
    for (let i = 0; i <= lat; i++) {
      const t = i / lat, phi = (t - 0.5) * Math.PI;
      rows.push([Math.sin(phi), Math.cos(phi)]);
    }
    rows[0][1] = 0; rows[lat][1] = 0;
    const s = opts.s ? [opts.s[0] * rx, opts.s[1] * ry, opts.s[2] * rz] : [rx, ry, rz];
    return this.lathe(rows, color, pos, {
      ...opts, seg: lon, s,
      wave: bump ? [bump, 5, 0.4, 1.3] : opts.wave,
    });
  }

  /** Torus lying in XZ plane (or XY plane when opts.xy is true). */
  ring(R, r, color, pos = [0, 0, 0], opts = {}) {
    const seg = opts.seg ?? 16, tubeSeg = opts.tubeSeg ?? 5, arc = opts.arc ?? TAU;
    const closed = arc >= TAU - 1e-4, m = opts.m ?? M.cloth, wave = opts.wave, colorFn = opts.colorFn, xy = !!opts.xy;
    this.#xform(pos, opts.r, opts.s);
    const rings = closed ? seg : seg + 1, base = this.count;
    for (let i = 0; i < rings; i++) {
      const u = (i / seg) * arc, cu = Math.cos(u), su = Math.sin(u);
      const w = wave ? wave[0] * Math.sin(u * wave[1] + (wave[2] ?? 0)) : 0;
      const rr = r * (1 + w * 0.5), dz = wave ? w * r * 0.6 : 0;
      for (let j = 0; j < tubeSeg; j++) {
        const v = (j / tubeSeg) * TAU, cv = Math.cos(v), sv = Math.sin(v);
        const rad = R + cv * rr;
        const hex = colorFn ? colorFn(i, j, seg) : color;
        if (xy) {
          this.#vert(cu * rad, su * rad, sv * rr + dz, cu * cv, su * cv, sv, hex, m, opts.wear ?? 0, 0.94 + 0.06 * su);
        } else {
          this.#vert(cu * rad, sv * rr + dz, su * rad, cu * cv, sv, su * cv, hex, m, opts.wear ?? 0, 0.94 + 0.06 * sv);
        }
      }
    }
    for (let i = 0; i < seg; i++) {
      const i1 = closed ? (i + 1) % seg : i + 1;
      for (let j = 0; j < tubeSeg; j++) {
        const j1 = (j + 1) % tubeSeg;
        const p00 = base + i * tubeSeg + j, p01 = base + i * tubeSeg + j1;
        const p10 = base + i1 * tubeSeg + j, p11 = base + i1 * tubeSeg + j1;
        if (xy) {
          this.#tri(p00, p10, p11);
          this.#tri(p00, p11, p01);
        } else {
          this.#tri(p00, p01, p11);
          this.#tri(p00, p11, p10);
        }
      }
    }
    if (!closed) {
      for (const [end, flip] of [[0, true], [rings - 1, false]]) {
        const u = (end / seg) * arc, cu = Math.cos(u), su = Math.sin(u), sign = flip ? -1 : 1;
        const c = xy
          ? this.#vert(cu * R, su * R, 0, -su * sign, cu * sign, 0, color, m, 0, 0.95)
          : this.#vert(cu * R, 0, su * R, -su * sign, 0, cu * sign, color, m, 0, 0.95);
        for (let j = 0; j < tubeSeg; j++) {
          const a = base + end * tubeSeg + j, b = base + end * tubeSeg + ((j + 1) % tubeSeg);
          if (xy ? !flip : flip) this.#tri(c, b, a); else this.#tri(c, a, b);
        }
      }
    }
    return this;
  }

  /** Skin over oval cross-sections: rows = [[x, y, z, rx, ry, tilt?, hex?], ...]. */
  loft(rows, color, pos = [0, 0, 0], opts = {}) {
    const seg = opts.seg ?? 12, pwr = 2 / (opts.power ?? 2), m = opts.m ?? M.cloth;
    const capStart = opts.capStart ?? false, capEnd = opts.capEnd ?? true;
    const wave = opts.wave, colorFn = opts.colorFn, shadeFn = opts.shadeFn;
    this.#xform(pos, opts.r, opts.s);
    const nRows = rows.length, pts = [], tris = [];
    for (let i = 0; i < nRows; i++) {
      const [x, y, z, rx, ry, tilt = 0] = rows[i];
      const ct = Math.cos(tilt), st = Math.sin(tilt);
      for (let j = 0; j < seg; j++) {
        const a = (j / seg) * TAU, c = Math.cos(a), s = Math.sin(a);
        const w = wave ? 1 + wave[0] * Math.cos(a * wave[1] + i * (wave[2] ?? 0)) : 1;
        const px = Math.sign(c) * Math.abs(c) ** pwr * rx * w;
        const py = Math.sign(s) * Math.abs(s) ** pwr * ry * w;
        pts.push([x + px, y + py * ct, z + py * st]);
      }
    }
    for (let i = 0; i < nRows - 1; i++) {
      for (let j = 0; j < seg; j++) {
        const j1 = (j + 1) % seg;
        const a = i * seg + j, b = i * seg + j1, c = (i + 1) * seg + j, d = (i + 1) * seg + j1;
        tris.push([a, c, b], [b, c, d]);
      }
    }
    if (capStart) {
      const ci = pts.length; pts.push([rows[0][0], rows[0][1], rows[0][2]]);
      for (let j = 0; j < seg; j++) tris.push([ci, j, (j + 1) % seg]);
    }
    if (capEnd) {
      const ci = pts.length, last = nRows - 1; pts.push([rows[last][0], rows[last][1], rows[last][2]]);
      for (let j = 0; j < seg; j++) tris.push([ci, last * seg + ((j + 1) % seg), last * seg + j]);
    }
    const norms = Array.from({ length: pts.length }, () => [0, 0, 0]);
    const accumulate = () => {
      for (const n of norms) { n[0] = 0; n[1] = 0; n[2] = 0; }
      for (const [ia, ib, ic] of tris) {
        const a = pts[ia], b = pts[ib], c = pts[ic];
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        for (const k of [ia, ib, ic]) { norms[k][0] += nx; norms[k][1] += ny; norms[k][2] += nz; }
      }
    };
    accumulate();
    const mid = Math.floor(nRows / 2), mr = rows[mid];
    let out = 0;
    for (let j = 0; j < seg; j++) {
      const k = mid * seg + j;
      out += norms[k][0] * (pts[k][0] - mr[0]) + norms[k][1] * (pts[k][1] - mr[1]) + norms[k][2] * (pts[k][2] - mr[2]);
    }
    if (out < 0) {
      for (const t of tris) { const tmp = t[1]; t[1] = t[2]; t[2] = tmp; }
      accumulate();
    }
    const base = this.count, ringVerts = nRows * seg;
    for (let k = 0; k < pts.length; k++) {
      const i = k < ringVerts ? Math.floor(k / seg) : (capStart && k === ringVerts ? 0 : nRows - 1);
      const j = k < ringVerts ? k % seg : 0;
      const hex = colorFn ? colorFn(i, j, seg) : (rows[i][6] ?? color);
      const shade = shadeFn ? shadeFn(i, j, seg) : (0.93 + 0.07 * (i / Math.max(1, nRows - 1)));
      this.#vert(pts[k][0], pts[k][1], pts[k][2], norms[k][0], norms[k][1], norms[k][2], hex, m, opts.wear ?? 0, shade);
    }
    for (const [ia, ib, ic] of tris) this.#tri(base + ia, base + ib, base + ic);
    return this;
  }

  /** Smooth swept tube along a 3D polyline using parallel transport (no twist jumps). */
  tubePath(points, radii, color, pos = [0, 0, 0], opts = {}) {
    const seg = opts.seg ?? 6, m = opts.m ?? M.ivory, closed = !!opts.closed;
    const capStart = opts.capStart ?? !closed, capEnd = opts.capEnd ?? !closed, colorFn = opts.colorFn;
    this.#xform(pos, opts.r, opts.s);
    const n = points.length;
    const radAt = (i) => {
      const v = Array.isArray(radii) ? (typeof radii[0] === 'number' && radii.length === 2 && n > 2 ? radii : radii[i]) : radii;
      return Array.isArray(v) ? v : [v, v];
    };
    const tangents = [];
    for (let i = 0; i < n; i++) {
      const a = points[closed ? (i + n - 1) % n : Math.max(0, i - 1)];
      const b = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
      const l = Math.hypot(dx, dy, dz);
      if (l > 1e-8) { dx /= l; dy /= l; dz /= l; } else { dx = 0; dy = 1; dz = 0; }
      tangents.push([dx, dy, dz]);
    }
    // Initial frame perpendicular to tangents[0]
    const t0 = tangents[0];
    let ux = Math.abs(t0[1]) < 0.9 ? 0 : 1, uy = Math.abs(t0[1]) < 0.9 ? 1 : 0, uz = 0;
    const d0 = ux * t0[0] + uy * t0[1] + uz * t0[2];
    ux -= t0[0] * d0; uy -= t0[1] * d0; uz -= t0[2] * d0;
    const ul0 = Math.hypot(ux, uy, uz) || 1;
    ux /= ul0; uy /= ul0; uz /= ul0;
    const base = this.count;
    for (let i = 0; i < n; i++) {
      const t = tangents[i];
      if (i > 0) {
        const dot = ux * t[0] + uy * t[1] + uz * t[2];
        ux -= t[0] * dot; uy -= t[1] * dot; uz -= t[2] * dot;
        const ul = Math.hypot(ux, uy, uz);
        if (ul > 1e-6) { ux /= ul; uy /= ul; uz /= ul; }
      }
      // V = T x U -> U x V = T
      const vx = t[1] * uz - t[2] * uy, vy = t[2] * ux - t[0] * uz, vz = t[0] * uy - t[1] * ux;
      const [rx, ry] = radAt(i), p = points[i];
      for (let j = 0; j < seg; j++) {
        const a = (j / seg) * TAU, ca = Math.cos(a), sa = Math.sin(a);
        const nx = ux * ca + vx * sa, ny = uy * ca + vy * sa, nz = uz * ca + vz * sa;
        const hex = colorFn ? colorFn(i, j, n) : color;
        this.#vert(p[0] + ux * ca * rx + vx * sa * ry, p[1] + uy * ca * rx + vy * sa * ry, p[2] + uz * ca * rx + vz * sa * ry, nx, ny, nz, hex, m, opts.wear ?? 0, 0.92 + 0.08 * (i / Math.max(1, n - 1)));
      }
    }
    const steps = closed ? n : n - 1;
    for (let i = 0; i < steps; i++) {
      const i1 = (i + 1) % n;
      for (let j = 0; j < seg; j++) {
        const j1 = (j + 1) % seg;
        const p00 = base + i * seg + j, p01 = base + i * seg + j1;
        const p10 = base + i1 * seg + j, p11 = base + i1 * seg + j1;
        this.#tri(p00, p01, p11);
        this.#tri(p00, p11, p10);
      }
    }
    if (capStart) {
      const t = tangents[0], p = points[0], hex = colorFn ? colorFn(0, 0, n) : color;
      const c = this.#vert(p[0], p[1], p[2], -t[0], -t[1], -t[2], hex, m, 0, 0.92);
      for (let j = 0; j < seg; j++) this.#tri(c, base + ((j + 1) % seg), base + j);
    }
    if (capEnd) {
      const last = n - 1, t = tangents[last], p = points[last], hex = colorFn ? colorFn(last, 0, n) : color;
      const c = this.#vert(p[0], p[1], p[2], t[0], t[1], t[2], hex, m, 0, 1);
      for (let j = 0; j < seg; j++) this.#tri(c, base + last * seg + j, base + last * seg + ((j + 1) % seg));
    }
    return this;
  }

  /** Thickened two-sided cloth/brim/visor sheet from a grid of M rows x N columns of [x, y, z]. */
  ribbon(grid, color, pos = [0, 0, 0], opts = {}) {
    const M_ = grid.length, N_ = grid[0].length, thick = opts.thick ?? 0.008, m = opts.m ?? M.cloth;
    const backColor = opts.backColor ?? color, colorFn = opts.colorFn;
    this.#xform(pos, opts.r, opts.s);
    const norms = Array.from({ length: M_ }, () => Array.from({ length: N_ }, () => [0, 1, 0]));
    for (let i = 0; i < M_; i++) {
      for (let j = 0; j < N_; j++) {
        const a = grid[Math.max(0, i - 1)][j], b = grid[Math.min(M_ - 1, i + 1)][j];
        const c = grid[i][Math.max(0, j - 1)], d = grid[i][Math.min(N_ - 1, j + 1)];
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        const vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const l = Math.hypot(nx, ny, nz);
        if (l > 1e-8) { nx /= l; ny /= l; nz /= l; } else { nx = 0; ny = 1; nz = 0; }
        norms[i][j] = [nx, ny, nz];
      }
    }
    const front = [], back = [], h = thick * 0.5;
    for (let i = 0; i < M_; i++) {
      front.push([]); back.push([]);
      for (let j = 0; j < N_; j++) {
        const p = grid[i][j], n = norms[i][j];
        const cf = colorFn ? colorFn(i, j, false) : color;
        const cb = colorFn ? colorFn(i, j, true) : backColor;
        const shade = 0.92 + 0.08 * (1 - i / Math.max(1, M_ - 1));
        front[i].push(this.#vert(p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h, n[0], n[1], n[2], cf, m, 0, shade));
        back[i].push(this.#vert(p[0] - n[0] * h, p[1] - n[1] * h, p[2] - n[2] * h, -n[0], -n[1], -n[2], cb, m, 0, shade * 0.88));
      }
    }
    for (let i = 0; i < M_ - 1; i++) {
      for (let j = 0; j < N_ - 1; j++) {
        this.#tri(front[i][j], front[i + 1][j], front[i + 1][j + 1]);
        this.#tri(front[i][j], front[i + 1][j + 1], front[i][j + 1]);
        this.#tri(back[i][j], back[i + 1][j + 1], back[i + 1][j]);
        this.#tri(back[i][j], back[i][j + 1], back[i + 1][j + 1]);
      }
    }
    // Stitch boundary edges so the sheet has clean outward-facing closed rims
    const stitch = (f0, f1, b0, b1) => { this.#tri(f0, b1, b0); this.#tri(f0, f1, b1); };
    for (let j = 0; j < N_ - 1; j++) {
      stitch(front[0][j], front[0][j + 1], back[0][j], back[0][j + 1]);
      stitch(front[M_ - 1][j + 1], front[M_ - 1][j], back[M_ - 1][j + 1], back[M_ - 1][j]);
    }
    for (let i = 0; i < M_ - 1; i++) {
      stitch(front[i + 1][0], front[i][0], back[i + 1][0], back[i][0]);
      stitch(front[i][N_ - 1], front[i + 1][N_ - 1], back[i][N_ - 1], back[i + 1][N_ - 1]);
    }
    return this;
  }

  /** Crisp 12-triangle box for tiny buckles, rivets and clasps. */
  box(size, color, pos = [0, 0, 0], opts = {}) {
    const [hx, hy, hz] = [size[0] / 2, size[1] / 2, size[2] / 2], m = opts.m ?? M.metal;
    this.#xform(pos, opts.r, opts.s);
    const faces = [
      [[0, 0, 1], [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]]],
      [[0, 0, -1], [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]]],
      [[1, 0, 0], [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]]],
      [[-1, 0, 0], [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]]],
      [[0, 1, 0], [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]]],
      [[0, -1, 0], [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]]],
    ];
    for (const [n, corners] of faces) {
      const o = this.count;
      for (const c of corners) this.#vert(c[0], c[1], c[2], n[0], n[1], n[2], color, m, opts.wear ?? 0, 0.96);
      this.#tri(o, o + 1, o + 2); this.#tri(o, o + 2, o + 3);
    }
    return this;
  }

  /** Thin diamond leaf/petal oriented along +Y/+Z. */
  petal(w, l, color, pos, opts = {}) {
    const m = opts.m ?? M.cloth, t = opts.thick ?? 0.004;
    this.#xform(pos, opts.r, opts.s);
    const o = this.count;
    // 4-sided diamond puffed front & back (8 tris)
    const p = [
      [0, 0, 0, 0, -1, 0],
      [w * 0.5, l * 0.45, 0, 1, 0, 0],
      [0, l, 0.004, 0, 1, 0],
      [-w * 0.5, l * 0.45, 0, -1, 0, 0],
      [0, l * 0.45, t, 0, 0, 1],
      [0, l * 0.45, -t, 0, 0, -1],
    ];
    for (const v of p) this.#vert(v[0], v[1], v[2], v[3], v[4], v[5], color, m, 0, 0.96);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.#tri(o + 4, o + i, o + j);
      this.#tri(o + 5, o + j, o + i);
    }
    return this;
  }

  finish() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    geo.setAttribute('surf', new THREE.Uint8BufferAttribute(this.surf, 4));
    geo.setIndex(this.index);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }
}

// ---- Distance culling & near-only shadow hooks (matches lod.js BODY_LODS) ---------------------------------------

function attachLodHooks(mesh, castsShadow = true) {
  const geo = mesh.geometry;
  const full = geo.index ? geo.index.count : geo.attributes.position.count;
  mesh.castShadow = castsShadow;
  mesh.receiveShadow = castsShadow;
  mesh.onBeforeRender = function beforeCosmetic(_renderer, _scene, camera) {
    const d = distanceTo(this, camera);
    if (castsShadow) this.castShadow = d < NEAR;
    if (d >= FAR) geo.setDrawRange(0, 0);
    else geo.setDrawRange(0, full);
  };
  mesh.onAfterRender = function afterCosmetic() {
    geo.setDrawRange(0, full);
  };
  if (castsShadow) {
    mesh.onBeforeShadow = function beforeCosmeticShadow(_renderer, _object, camera) {
      if (distanceTo(this, camera) >= NEAR) geo.setDrawRange(0, 0);
      else geo.setDrawRange(0, full);
    };
    mesh.onAfterShadow = function afterCosmeticShadow() {
      geo.setDrawRange(0, full);
    };
  }
  return mesh;
}

const resolveBodyMaterial = (materials) => (
  materials?.bodyMaterial ?? materials?.body ?? (materials?.isMaterial ? materials : bodyMaterial)
);

// ---- 24 Cosmetic geometry builders (canonical slot coordinates) -------------------------------------------------

const WHITE = 0xf4f0e6, CREAM = 0xefe3c6, RED = 0xc42422, DARK_RED = 0x7c1416, GREEN = 0x206837;
const GOLD = 0xe2ae36, BRASS = 0xc89532, BROWN = 0x5c3820, DARK_LEATHER = 0x2c1d14, NAVY = 0x243b5e;
const ORANGE = 0xf26419, YELLOW = 0xf2c224, STEEL = 0xa8b2ba, DARK_METAL = 0x454c54, BLACK = 0x16171b;

const GEOMETRIES = {
  santa_hat() {
    const c = new Craft();
    // Fluffy scalloped white fur cuff
    c.ring(0.15, 0.036, WHITE, [0, 0.008, 0], { seg: 18, tubeSeg: 6, m: M.fur, wave: [0.22, 9] });
    // Bent crimson cloth cone with gentle fabric folds
    c.loft([
      [0, 0.012, 0, 0.148, 0.152, HALF_PI],
      [0.005, 0.09, 0.006, 0.132, 0.136, HALF_PI - 0.08],
      [0.032, 0.17, 0.02, 0.098, 0.102, HALF_PI - 0.35],
      [0.085, 0.225, 0.042, 0.066, 0.068, HALF_PI - 0.85],
      [0.145, 0.22, 0.065, 0.042, 0.044, HALF_PI - 1.35],
      [0.188, 0.175, 0.075, 0.022, 0.022, 0],
    ], RED, [0, 0, 0], { seg: 14, m: M.cloth, wave: [0.05, 5, 0.6] });
    // Gold stitching cord above cuff
    c.ring(0.149, 0.007, GOLD, [0, 0.042, 0], { seg: 14, tubeSeg: 4, m: M.gold });
    // Fluffy white fur pompom
    c.ball(0.046, WHITE, [0.198, 0.145, 0.078], { lon: 10, lat: 6, m: M.fur, bump: 0.16 });
    return [c.finish()];
  },

  christmas_jumper() {
    const c = new Craft();
    // Knitted torso shell in hunter chest local space (covers vest y=0.065..0.48, keeps rucksack clear)
    const rows = [
      [0, 0.065, -0.005, 0.244, 0.194, HALF_PI],
      [0, 0.105, -0.006, 0.252, 0.204, HALF_PI],
      [0, 0.155, -0.008, 0.256, 0.210, HALF_PI],
      [0, 0.210, -0.010, 0.258, 0.212, HALF_PI],
      [0, 0.265, -0.010, 0.256, 0.212, HALF_PI],
      [0, 0.320, -0.008, 0.252, 0.208, HALF_PI],
      [0, 0.375, -0.005, 0.246, 0.200, HALF_PI],
      [0, 0.425, -0.002, 0.228, 0.182, HALF_PI],
      [0, 0.468, 0.002, 0.175, 0.145, HALF_PI],
    ];
    c.loft(rows, RED, [0, 0, 0], {
      seg: 16, power: 2.2, capStart: false, capEnd: false, m: M.cloth,
      colorFn(row, j) {
        if (row === 0 || row === 8) return GREEN;
        if (row === 1 || row === 7) return j % 2 === 0 ? WHITE : GREEN;
        if (row === 4) return j % 2 === 0 ? WHITE : GOLD;
        if (row === 3 || row === 5) return j % 4 === 0 ? WHITE : RED;
        return RED;
      },
    });
    // Chunky ribbed collar & hem welt
    c.ring(0.145, 0.032, GREEN, [0, 0.478, 0.002], { seg: 14, tubeSeg: 5, m: M.cloth, wave: [0.14, 14] });
    c.ring(0.222, 0.022, GREEN, [0, 0.062, -0.005], { seg: 14, tubeSeg: 4, s: [1.1, 1, 0.88], m: M.cloth, wave: [0.12, 14] });
    // Cozy knitted shoulder caps
    for (const side of [-1, 1]) {
      c.ball([0.088, 0.072, 0.095], GREEN, [side * 0.235, 0.415, 0.002], { lon: 8, lat: 4, m: M.cloth });
    }
    // Two little festive gold bell buttons on chest
    for (const side of [-1, 1]) {
      c.ball(0.017, GOLD, [side * 0.075, 0.31, -0.214], { lon: 6, lat: 4, m: M.gold });
    }
    return [c.finish()];
  },

  sunglasses() {
    const c = new Craft();
    for (const s of [-1, 1]) {
      // Sleek sculpted dark frame rim
      c.ring(0.038, 0.0065, BLACK, [s * 0.06, 0, -0.008], {
        xy: true, seg: 12, tubeSeg: 4, r: [0, -s * 0.16, 0], s: [1.18, 0.84, 1], m: M.plastic,
      });
      // Coated reflective lens (G.glass)
      c.ball([0.043, 0.031, 0.007], 0x10141c, [s * 0.06, 0, -0.009], {
        lon: 10, lat: 4, r: [0, -s * 0.16, 0], m: G.glass,
      });
      // Curved temple arm wrapping back toward ear
      c.tubePath([
        [s * 0.104, 0.008, 0.0],
        [s * 0.122, 0.010, 0.055],
        [s * 0.128, 0.008, 0.115],
        [s * 0.122, -0.014, 0.155],
      ], [0.0055, 0.004, 0.004, 0.0035], BLACK, [0, 0, 0], { seg: 4, m: M.plastic });
      // Tiny golden corner rivet
      c.ball(0.0055, GOLD, [s * 0.103, 0.014, -0.006], { lon: 4, lat: 3, m: M.gold });
    }
    // Curved nose bridge
    c.tubePath([[-0.018, 0.006, -0.014], [0, 0.012, -0.018], [0.018, 0.006, -0.014]], 0.005, BLACK, [0, 0, 0], { seg: 4, m: M.plastic });
    return [c.finish()];
  },

  antlers() {
    const c = new Craft();
    // Stitched leather headband gripping crown
    c.tubePath([
      [-0.148, -0.025, 0.01],
      [-0.132, 0.015, 0.0],
      [-0.075, 0.042, -0.006],
      [0, 0.050, -0.008],
      [0.075, 0.042, -0.006],
      [0.132, 0.015, 0.0],
      [0.148, -0.025, 0.01],
    ], 0.015, DARK_LEATHER, [0, 0, 0], { seg: 6, m: M.leather });
    const boneColor = (i, _j, n) => (i === 0 ? 0x7c5a3c : i < n - 1 ? 0xcab084 : 0xefe3c8);
    for (const s of [-1, 1]) {
      // Base burr rosette
      c.ring(0.021, 0.009, 0x7c5a3c, [s * 0.072, 0.046, -0.005], { seg: 8, tubeSeg: 4, r: [0.1, 0, -s * 0.35], m: M.ivory });
      // Sweeping main beam
      c.tubePath([
        [s * 0.072, 0.046, -0.005],
        [s * 0.125, 0.115, 0.018],
        [s * 0.185, 0.185, 0.028],
        [s * 0.225, 0.265, 0.015],
        [s * 0.215, 0.340, -0.018],
      ], [0.017, 0.015, 0.013, 0.010, 0.004], 0xcab084, [0, 0, 0], { seg: 6, m: M.ivory, colorFn: boneColor });
      // Brow tine curving forward
      c.tubePath([
        [s * 0.105, 0.092, 0.010],
        [s * 0.128, 0.130, -0.042],
        [s * 0.132, 0.175, -0.082],
      ], [0.011, 0.008, 0.003], 0xcab084, [0, 0, 0], { seg: 5, m: M.ivory, colorFn: boneColor });
      // Outer mid tine
      c.tubePath([
        [s * 0.168, 0.165, 0.025],
        [s * 0.242, 0.205, 0.018],
        [s * 0.285, 0.262, -0.010],
      ], [0.011, 0.008, 0.003], 0xcab084, [0, 0, 0], { seg: 5, m: M.ivory, colorFn: boneColor });
      // Upper crown fork
      c.tubePath([
        [s * 0.218, 0.245, 0.020],
        [s * 0.270, 0.300, 0.036],
        [s * 0.292, 0.345, 0.026],
      ], [0.009, 0.007, 0.003], 0xcab084, [0, 0, 0], { seg: 5, m: M.ivory, colorFn: boneColor });
    }
    return [c.finish()];
  },

  chef_hat() {
    const c = new Craft();
    // Pleated starched white headband with red culinary trim stripe
    c.lathe([
      [-0.010, 0.146, RED],
      [0.006, 0.150, RED],
      [0.012, 0.150, WHITE],
      [0.075, 0.156, WHITE],
      [0.105, 0.166, WHITE],
    ], WHITE, [0, 0, 0], { seg: 16, m: M.cloth, wave: [0.025, 16] });
    // Billowy cloud toque made of 6 smooth rounded lobes + high center dome
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.25;
      c.ball([0.088, 0.082, 0.088], WHITE, [Math.cos(a) * 0.102, 0.165 + (i % 2) * 0.012, Math.sin(a) * 0.102], {
        lon: 8, lat: 5, m: M.cloth,
      });
    }
    c.ball([0.128, 0.102, 0.128], WHITE, [0, 0.212, 0], { lon: 10, lat: 6, m: M.cloth });
    return [c.finish()];
  },

  beer_helmet() {
    const c = new Craft();
    // Glossy hard-hat dome with top ridge
    c.lathe([
      [-0.012, 0.156],
      [0.020, 0.158],
      [0.075, 0.148],
      [0.122, 0.112],
      [0.148, 0.058],
      [0.156, 0],
    ], RED, [0, 0, 0], { seg: 16, m: M.glossy });
    // Top stiffening crest ridge
    c.tubePath([[0, 0.09, -0.135], [0, 0.152, -0.05], [0, 0.160, 0.02], [0, 0.12, 0.115]], [0.018, 0.016], RED, [0, 0, 0], { seg: 4, m: M.glossy });
    // Front helmet brim
    const brim = [];
    for (let i = 0; i < 3; i++) {
      const t = i / 2, r = 0.15 + t * 0.055, y = -0.008 - t * 0.012;
      const row = [];
      for (let j = 0; j < 5; j++) {
        const a = -HALF_PI - 0.85 + (j / 4) * 1.7;
        row.push([Math.cos(a) * r, y, Math.sin(a) * r]);
      }
      brim.push(row);
    }
    c.ribbon(brim, RED, [0, 0, 0], { thick: 0.008, m: M.glossy });
    // Two side beer cans + metal holder rings + drinking straws
    for (const s of [-1, 1]) {
      const cx = s * 0.192, cy = 0.068, cz = -0.008;
      // Holder cage ring
      c.ring(0.041, 0.006, DARK_METAL, [cx, cy, cz], { seg: 10, tubeSeg: 4, m: M.metal });
      c.box([0.048, 0.014, 0.018], DARK_METAL, [s * 0.155, cy, cz], { m: M.metal });
      // Beer can (green/gold pilsner livery with brushed aluminum rims)
      c.lathe([
        [-0.052, 0, STEEL, M.chrome],
        [-0.052, 0.031, STEEL, M.chrome],
        [-0.044, 0.036, GREEN, M.glossy],
        [-0.010, 0.036, GOLD, M.glossy],
        [0.026, 0.036, GREEN, M.glossy],
        [0.044, 0.036, WHITE, M.glossy],
        [0.052, 0.030, STEEL, M.chrome],
        [0.052, 0, STEEL, M.chrome],
      ], GREEN, [cx, cy, cz], { seg: 10, m: M.glossy });
      // Sweeping flexible drinking straw from can top to front mouthpiece
      c.tubePath([
        [cx, cy + 0.052, cz],
        [cx + s * 0.012, cy + 0.088, cz - 0.025],
        [s * 0.185, cy + 0.025, -0.105],
        [s * 0.125, -0.058, -0.168],
        [s * 0.012, -0.125, -0.185],
      ], 0.006, WHITE, [0, 0, 0], {
        seg: 5, m: M.plastic,
        colorFn: (i) => (i % 2 === 0 ? WHITE : YELLOW),
      });
    }
    // Central straw tee valve
    c.ball(0.012, RED, [0, -0.125, -0.185], { lon: 6, lat: 4, m: M.plastic });
    return [c.finish()];
  },

  crown() {
    const c = new Craft();
    // Plush royal crimson velvet cap nestled inside
    c.lathe([
      [0.005, 0.132],
      [0.055, 0.128],
      [0.095, 0.096],
      [0.115, 0.042],
      [0.120, 0],
    ], DARK_RED, [0, 0, 0], { seg: 14, m: M.cloth });
    // Sculpted flared golden circlet band
    c.lathe([
      [-0.008, 0.145],
      [0.004, 0.154],
      [0.016, 0.148],
      [0.064, 0.158],
      [0.078, 0.168],
      [0.072, 0.150],
    ], GOLD, [0, 0, 0], { seg: 18, m: M.gold });
    // 6 gothic crown spires topped with pearls + 6 embedded cabochon jewels
    const gems = [RED, 0x1d9b4a, 0x2462d4, RED, 0x1d9b4a, 0x2462d4];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU - HALF_PI;
      const ca = Math.cos(a), sa = Math.sin(a);
      c.loft([
        [0, 0.068, 0, 0.038, 0.012, HALF_PI],
        [0, 0.118, 0.008, 0.022, 0.010, HALF_PI],
        [0, 0.160, 0.016, 0.006, 0.006, HALF_PI],
      ], GOLD, [ca * 0.158, 0, sa * 0.158], { seg: 6, r: [0, -a + HALF_PI, 0], m: M.gold });
      c.ball(0.015, GOLD, [ca * 0.174, 0.168, sa * 0.174], { lon: 5, lat: 4, m: M.gold });
      const ga = a + Math.PI / 6;
      c.ball([0.016, 0.019, 0.010], gems[i], [Math.cos(ga) * 0.156, 0.040, Math.sin(ga) * 0.156], {
        lon: 5, lat: 4, r: [0, -ga + HALF_PI, 0], m: M.wet,
      });
    }
    return [c.finish()];
  },

  head_duck() {
    const c = new Craft();
    // Plump golden-yellow duck body perched right on the crown
    c.loft([
      [0, 0.048, 0.125, 0.032, 0.026],
      [0, 0.062, 0.075, 0.088, 0.064],
      [0, 0.068, 0.005, 0.108, 0.078],
      [0, 0.074, -0.062, 0.092, 0.068],
      [0, 0.082, -0.108, 0.048, 0.042],
    ], YELLOW, [0, 0, 0], { seg: 12, capStart: true, capEnd: true, m: M.glossy });
    // Cute upturned tail
    c.loft([
      [0, 0.065, 0.102, 0.034, 0.022],
      [0, 0.105, 0.148, 0.022, 0.014],
      [0, 0.132, 0.168, 0.006, 0.005],
    ], YELLOW, [0, 0, 0], { seg: 8, capStart: false, capEnd: true, m: M.glossy });
    // Tucked rounded wings on both sides
    for (const s of [-1, 1]) {
      c.loft([
        [s * 0.096, 0.078, -0.045, 0.016, 0.024],
        [s * 0.114, 0.074, 0.010, 0.022, 0.036],
        [s * 0.102, 0.072, 0.068, 0.016, 0.028],
        [s * 0.074, 0.074, 0.108, 0.006, 0.012],
      ], 0xe2ae18, [0, 0, 0], { seg: 8, capStart: true, capEnd: true, m: M.glossy });
    }
    // Round head & cheeky top feather tuft
    c.ball([0.072, 0.070, 0.074], YELLOW, [0, 0.165, -0.075], { lon: 10, lat: 6, m: M.glossy });
    c.loft([
      [0, 0.228, -0.068, 0.014, 0.010, HALF_PI],
      [0, 0.258, -0.052, 0.010, 0.008, HALF_PI - 0.5],
      [0, 0.272, -0.034, 0.003, 0.003, HALF_PI - 0.8],
    ], YELLOW, [0, 0, 0], { seg: 6, m: M.glossy });
    // Broad sculpted orange bill
    c.loft([
      [0, 0.154, -0.132, 0.036, 0.018],
      [0, 0.148, -0.168, 0.042, 0.015],
      [0, 0.146, -0.198, 0.032, 0.010],
      [0, 0.146, -0.208, 0.014, 0.005],
    ], ORANGE, [0, 0, 0], { seg: 10, capStart: true, capEnd: true, m: M.glossy });
    // Glossy eyes with tiny white sparkles
    for (const s of [-1, 1]) {
      c.ball(0.014, BLACK, [s * 0.044, 0.180, -0.130], { lon: 6, lat: 4, m: M.wet });
      c.ball(0.0045, glow(0xffffff), [s * 0.048, 0.186, -0.141], { lon: 4, lat: 3 });
    }
    return [c.finish()];
  },

  scarf() {
    const c = new Craft();
    const stripe = (i) => (Math.floor(i / 2) % 2 === 0 ? RED : CREAM);
    // Two cozy chunky knit coils wrapped around the neck
    c.ring(0.114, 0.034, RED, [0, -0.018, 0], { seg: 18, tubeSeg: 6, r: [0.08, 0, 0.05], m: M.cloth, wave: [0.16, 9], colorFn: stripe });
    c.ring(0.112, 0.030, CREAM, [0, 0.022, 0], { seg: 16, tubeSeg: 6, r: [-0.07, 0.3, -0.05], m: M.cloth, wave: [0.14, 8], colorFn: (i) => stripe(i + 2) });
    // Soft draped front tail hanging down the chest
    const tail = [];
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      const y = -0.015 - t * 0.145;
      const z = -0.132 - Math.sin(t * Math.PI * 0.7) * 0.028 - t * 0.015;
      const w = 0.042 + t * 0.014;
      const row = [];
      for (let j = 0; j < 4; j++) {
        const u = (j / 3) * 2 - 1;
        row.push([0.035 + u * w, y, z + Math.cos(u * HALF_PI) * -0.008]);
      }
      tail.push(row);
    }
    c.ribbon(tail, RED, [0, 0, 0], {
      thick: 0.012, m: M.cloth,
      colorFn: (row) => (row === 2 || row === 4 ? CREAM : RED),
    });
    // 5 knitted fringe tassels at bottom of tail
    for (let i = 0; i < 5; i++) {
      const x = 0.035 + ((i / 4) * 2 - 1) * 0.048;
      c.tubePath([[x, -0.158, -0.165], [x + (i - 2) * 0.004, -0.195, -0.172]], [0.006, 0.003], i % 2 ? CREAM : GOLD, [0, 0, 0], { seg: 4, m: M.cloth });
    }
    return [c.finish()];
  },

  pirate_hat() {
    const c = new Craft();
    // Dark weathered leather dome
    c.lathe([
      [-0.005, 0.148],
      [0.055, 0.144],
      [0.105, 0.115],
      [0.132, 0.055],
      [0.138, 0],
    ], DARK_LEATHER, [0, 0, 0], { seg: 14, m: M.leather });
    // Dramatic upturned wide bicorn/tricorn brim with gold trim along outer edge
    const brim = [];
    const M_ = 4, N_ = 13;
    for (let i = 0; i < M_; i++) {
      const t = i / (M_ - 1);
      const row = [];
      for (let j = 0; j < N_; j++) {
        const u = (j / (N_ - 1)) * 2 - 1; // -1 left wing .. 0 front peak .. +1 right wing
        const angle = -HALF_PI + u * Math.PI * 0.92;
        const flare = 0.150 + t * (0.095 + Math.abs(Math.sin(u * Math.PI)) * 0.085);
        const lift = t * t * (0.145 * Math.cos(u * Math.PI * 0.5) + 0.055);
        row.push([Math.cos(angle) * flare, -0.005 + lift, Math.sin(angle) * flare]);
      }
      brim.push(row);
    }
    c.ribbon(brim, DARK_LEATHER, [0, 0, 0], {
      thick: 0.011, backColor: 0x3b2619, m: M.leather,
      colorFn: (row) => (row === M_ - 1 ? GOLD : DARK_LEATHER),
    });
    // Sweeping crimson captain's feather plume tucked on left side
    const plume = [];
    for (let i = 0; i < 5; i++) {
      const t = i / 4, w = Math.sin(t * Math.PI) * 0.032 + 0.005;
      const x = -0.155 - t * 0.075, y = 0.065 + t * 0.155 - t * t * 0.035, z = -0.02 + t * 0.135;
      plume.push([
        [x, y - w * 0.4, z - w],
        [x - 0.008, y, z],
        [x, y + w * 0.4, z + w],
      ]);
    }
    c.ribbon(plume, RED, [0, 0, 0], { thick: 0.006, backColor: DARK_RED, m: M.feather });
    // Mini ivory skull-and-crossbones badge on front peak
    c.ball([0.026, 0.028, 0.016], CREAM, [0, 0.098, -0.222], { lon: 6, lat: 4, m: M.ivory });
    for (const s of [-1, 1]) {
      c.ball(0.006, BLACK, [s * 0.010, 0.102, -0.236], { lon: 4, lat: 3 });
      c.tubePath([[-0.034, 0.078 - s * 0.018, -0.222], [0.034, 0.078 + s * 0.018, -0.222]], 0.0055, CREAM, [0, 0, 0], { seg: 4, m: M.ivory });
    }
    return [c.finish()];
  },

  propeller_cap() {
    const c = new Craft();
    const panels = [RED, YELLOW, 0x2674d9, GREEN, ORANGE, 0x9b4dca];
    // 6-panel rainbow beanie dome (18 segments = 3 per panel)
    c.lathe([
      [-0.010, 0.154],
      [0.035, 0.155],
      [0.088, 0.136],
      [0.128, 0.092],
      [0.148, 0.038],
      [0.152, 0],
    ], RED, [0, 0, 0], {
      seg: 18, m: M.cloth,
      colorFn: (_row, j) => panels[Math.floor(j / 3) % panels.length],
    });
    // Snug base rim stitch
    c.ring(0.154, 0.009, NAVY, [0, -0.006, 0], { seg: 14, tubeSeg: 4, m: M.cloth });
    // Curved sporty visor
    const visor = [];
    for (let i = 0; i < 4; i++) {
      const t = i / 3, zOff = -0.125 - t * 0.128, y = 0.004 - t * t * 0.025, w = 0.128 * (1 - t * t * 0.35);
      const row = [];
      for (let j = 0; j < 5; j++) {
        const u = (j / 4) * 2 - 1;
        row.push([u * w, y - u * u * 0.018, zOff + u * u * 0.032]);
      }
      visor.push(row);
    }
    c.ribbon(visor, 0x2674d9, [0, 0, 0], { thick: 0.009, backColor: NAVY, m: M.cloth });
    // Brass spindle + bright red spinner cap
    c.lathe([
      [0.148, 0.020, GOLD, M.gold],
      [0.160, 0.010, GOLD, M.gold],
      [0.185, 0.009, GOLD, M.gold],
      [0.195, 0.018, RED, M.glossy],
      [0.210, 0, RED, M.glossy],
    ], GOLD, [0, 0, 0], { seg: 8, m: M.gold });
    // Two pitched aerodynamic propeller blades
    for (const s of [-1, 1]) {
      const blade = [];
      for (let i = 0; i < 4; i++) {
        const t = i / 3, x = s * (0.012 + t * 0.124), w = 0.007 + Math.sin(t * Math.PI * 0.85) * 0.016;
        const pitch = s * (0.28 + t * 0.15);
        blade.push([
          [x, 0.188 - w * Math.sin(pitch), -w * Math.cos(pitch)],
          [x, 0.188 + w * Math.sin(pitch), w * Math.cos(pitch)],
        ]);
      }
      c.ribbon(blade, YELLOW, [0, 0, 0], { thick: 0.005, r: [0, 0.25, 0], m: M.glossy });
    }
    return [c.finish()];
  },

  traffic_cone() {
    const c = new Craft();
    const tilt = [0.06, 0.15, -0.09]; // slightly jaunty roadwork angle
    // Heavy rounded square rubber base flange
    c.lathe([
      [-0.010, 0.195],
      [0.010, 0.198],
      [0.022, 0.185],
      [0.024, 0.148],
    ], BLACK, [0, 0, 0], { seg: 16, power: 4.2, r: tilt, m: M.rubber });
    // Tall tapered bright-orange safety cone with two crisp reflective white bands
    c.lathe([
      [0.020, 0.148, ORANGE, M.glossy],
      [0.085, 0.124, ORANGE, M.glossy],
      [0.092, 0.121, glow(0xe8eef2), M.glossy],
      [0.152, 0.098, glow(0xe8eef2), M.glossy],
      [0.158, 0.096, ORANGE, M.glossy],
      [0.215, 0.075, ORANGE, M.glossy],
      [0.222, 0.072, glow(0xe8eef2), M.glossy],
      [0.268, 0.055, glow(0xe8eef2), M.glossy],
      [0.274, 0.053, ORANGE, M.glossy],
      [0.335, 0.032, ORANGE, M.glossy],
      [0.342, 0.024, ORANGE, M.glossy],
      [0.332, 0.018, 0x99380b, M.plastic],
    ], ORANGE, [0, 0, 0], { seg: 16, r: tilt, m: M.glossy });
    return [c.finish()];
  },

  saucepan() {
    const c = new Craft();
    const tilt = [-0.07, 0.22, 0.08];
    // Upside-down stainless-steel saucepan with rolled lip & brushed copper base
    c.lathe([
      [-0.018, 0.156, STEEL, M.chrome],
      [-0.012, 0.174, STEEL, M.chrome],
      [0.002, 0.172, STEEL, M.chrome],
      [0.008, 0.156, STEEL, M.metal],
      [0.132, 0.150, STEEL, M.metal],
      [0.148, 0.138, 0xc87442, M.metal],
      [0.154, 0.118, 0xc87442, M.metal],
      [0.156, 0, 0xc87442, M.metal],
    ], STEEL, [0, 0, 0], { seg: 18, r: tilt, m: M.metal });
    // Long angled wooden/bakelite handle sticking out to the right-back
    c.tubePath([
      [0.148, 0.048, 0.0],
      [0.210, 0.058, 0.015],
      [0.305, 0.082, 0.038],
      [0.365, 0.096, 0.052],
    ], [[0.015, 0.011], [0.014, 0.010], [0.019, 0.013], [0.014, 0.010]], BROWN, [0, 0, 0], {
      seg: 7, r: tilt, m: M.wood,
      colorFn: (i) => (i === 0 ? DARK_METAL : BROWN),
    });
    // Handle rivets on pot wall
    for (const dz of [-0.018, 0.018]) {
      c.ball(0.008, STEEL, rotPt([0.154, 0.048, dz], tilt), { lon: 5, lat: 3, r: tilt, m: M.chrome });
    }
    // Opposite helper wire loop handle
    c.tubePath([
      [-0.148, 0.052, -0.036],
      [-0.195, 0.062, -0.025],
      [-0.198, 0.064, 0.025],
      [-0.148, 0.052, 0.036],
    ], 0.007, STEEL, [0, 0, 0], { seg: 5, r: tilt, m: M.chrome });
    return [c.finish()];
  },

  party_hat() {
    const c = new Craft();
    const tilt = [-0.05, 0, -0.07];
    // Tall festive polka-striped glossy paper cone
    const palette = [0xff4d88, YELLOW, 0x36c2e8, 0x78d64b];
    c.lathe([
      [0.0, 0.132],
      [0.055, 0.112],
      [0.115, 0.088],
      [0.175, 0.064],
      [0.235, 0.040],
      [0.295, 0.016],
      [0.325, 0],
    ], 0xff4d88, [0, 0, 0], {
      seg: 16, r: tilt, m: M.glossy,
      colorFn: (row, j) => (row % 2 === 0 ? palette[(row + Math.floor(j / 2)) % palette.length] : WHITE),
    });
    // Ruffled crepe-paper puff trim around the rim
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      c.ball([0.024, 0.020, 0.024], palette[i % palette.length], rotPt([Math.cos(a) * 0.132, 0.005, Math.sin(a) * 0.132], tilt), {
        lon: 5, lat: 3, r: tilt, m: M.cloth,
      });
    }
    // Fluffy yellow pompom on tip
    c.ball(0.036, YELLOW, rotPt([0, 0.332, 0], tilt), { lon: 8, lat: 5, m: M.fur, bump: 0.18 });
    return [c.finish()];
  },

  halo() {
    const c = new Craft();
    // Floating luminous golden ring hovering cleanly above the head
    c.ring(0.148, 0.021, glow(0xffe066), [0, 0.195, 0.006], { seg: 22, tubeSeg: 7, r: [0.08, 0, -0.06], m: M.gold });
    // Four tiny radiant 4-point sparkles orbiting the halo
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.45;
      const sx = Math.cos(a) * 0.188, sy = 0.215 + (i % 2 ? 0.018 : -0.014), sz = 0.006 + Math.sin(a) * 0.188;
      c.petal(0.018, 0.036, glow(0xfff4b8), [sx, sy - 0.018, sz], { r: [0, -a, 0], thick: 0.004 });
      c.petal(0.018, 0.036, glow(0xfff4b8), [sx, sy - 0.018, sz], { r: [0, -a + HALF_PI, 0], thick: 0.004 });
    }
    return [c.finish()];
  },

  bow_tie() {
    const c = new Craft();
    // Slim dark satin strap wrapping collar
    c.ring(0.112, 0.010, BLACK, [0, 0, 0], { seg: 16, tubeSeg: 4, m: M.cloth });
    // Sculpted pleated bow wings at the front of the throat (-Z), lofted along local +Z and turned ±90° to ±X
    for (const s of [-1, 1]) {
      c.loft([
        [0, 0, 0.012, 0.009, 0.016, 0],
        [0, 0, 0.046, 0.014, 0.036, 0],
        [0, 0, 0.088, 0.018, 0.052, 0],
        [0, 0, 0.114, 0.014, 0.044, 0],
        [0, 0, 0.122, 0.006, 0.022, 0],
      ], RED, [0, 0, -0.128], { seg: 10, capStart: true, capEnd: true, r: [0, s * HALF_PI, 0], m: M.cloth, wave: [0.14, 4] });
      // Crisp white polka dots on each wing
      c.ball([0.009, 0.009, 0.004], WHITE, [s * 0.068, 0.016, -0.145], { lon: 4, lat: 3, m: M.cloth });
      c.ball([0.009, 0.009, 0.004], WHITE, [s * 0.092, -0.015, -0.141], { lon: 4, lat: 3, m: M.cloth });
    }
    // Snug wrapped central knot
    c.loft([
      [0, -0.022, -0.130, 0.018, 0.014, HALF_PI],
      [0, 0, -0.134, 0.022, 0.018, HALF_PI],
      [0, 0.022, -0.130, 0.018, 0.014, HALF_PI],
    ], DARK_RED, [0, 0, 0], { seg: 10, capStart: true, capEnd: true, m: M.cloth });
    return [c.finish()];
  },

  winter_hat() {
    const c = new Craft();
    // Chunky vertically ribbed folded knit cuff
    c.lathe([
      [-0.018, 0.156],
      [-0.005, 0.168],
      [0.042, 0.168],
      [0.058, 0.154],
    ], CREAM, [0, 0, 0], { seg: 20, m: M.cloth, wave: [0.045, 20] });
    // Cozy slightly slouching Nordic-striped knitted dome
    c.loft([
      [0, 0.048, 0, 0.154, 0.158, HALF_PI],
      [0, 0.092, 0.006, 0.150, 0.154, HALF_PI],
      [0, 0.138, 0.016, 0.132, 0.136, HALF_PI - 0.1],
      [0, 0.180, 0.032, 0.096, 0.100, HALF_PI - 0.25],
      [0, 0.210, 0.046, 0.046, 0.048, HALF_PI - 0.35],
    ], NAVY, [0, 0, 0], {
      seg: 16, m: M.cloth, wave: [0.025, 16],
      colorFn: (row, j) => (row === 1 ? (j % 2 === 0 ? RED : CREAM) : row === 3 ? CREAM : NAVY),
    });
    // Big fluffy warm fur pompom on top
    c.ball(0.052, RED, [0, 0.242, 0.056], { lon: 10, lat: 6, m: M.fur, bump: 0.18 });
    return [c.finish()];
  },

  viking_helmet() {
    const c = new Craft();
    // Forged iron helmet dome
    c.lathe([
      [-0.010, 0.156],
      [0.035, 0.158],
      [0.095, 0.140],
      [0.140, 0.092],
      [0.162, 0.036],
      [0.166, 0],
    ], DARK_METAL, [0, 0, 0], { seg: 16, m: M.metal });
    // Bronze brow band + raised center spine strip
    c.ring(0.158, 0.014, BRASS, [0, 0.004, 0], { seg: 16, tubeSeg: 4, m: M.gold });
    c.tubePath([
      [0, 0.008, -0.162],
      [0, 0.098, -0.142],
      [0, 0.168, -0.045],
      [0, 0.172, 0.045],
      [0, 0.100, 0.142],
      [0, 0.008, 0.160],
    ], [0.016, 0.010], BRASS, [0, 0, 0], { seg: 4, m: M.gold });
    // Forged bronze rivets along brow
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.25;
      c.ball(0.009, GOLD, [Math.cos(a) * 0.168, 0.008, Math.sin(a) * 0.168], { lon: 4, lat: 3, m: M.gold });
    }
    // Sweeping curved ivory horns with bronze base collars
    const hornCol = (i, _j, n) => (i >= n - 2 ? 0x2c241d : i === 0 ? 0xcab58a : CREAM);
    for (const s of [-1, 1]) {
      c.ring(0.032, 0.010, BRASS, [s * 0.148, 0.072, -0.005], { seg: 8, tubeSeg: 4, r: [0, 0, s * HALF_PI], m: M.gold });
      c.tubePath([
        [s * 0.146, 0.072, -0.005],
        [s * 0.215, 0.078, -0.025],
        [s * 0.268, 0.115, -0.042],
        [s * 0.292, 0.178, -0.048],
        [s * 0.278, 0.242, -0.042],
        [s * 0.245, 0.282, -0.028],
      ], [0.030, 0.026, 0.022, 0.016, 0.010, 0.003], CREAM, [0, 0, 0], { seg: 7, m: M.ivory, colorFn: hornCol });
    }
    return [c.finish()];
  },

  flower_crown() {
    const c = new Craft();
    // Braided leafy green vine circlet
    c.ring(0.152, 0.016, 0x2e7d32, [0, 0.016, 0], { seg: 18, tubeSeg: 5, m: M.cloth, wave: [0.16, 9] });
    // Small meadow leaves tucked around the vine
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.2;
      const ca = Math.cos(a), sa = Math.sin(a);
      c.petal(0.028, 0.056, i % 2 ? 0x3b8e3e : 0x55a846, [ca * 0.160, 0.016, sa * 0.160], {
        r: [0, -a + HALF_PI, (i % 2 ? 0.75 : -0.75)], m: M.cloth,
      });
    }
    // 6 colorful 5-petal meadow blossoms (daisies, poppies, cornflowers, buttercups)
    const blooms = [
      [WHITE, YELLOW],
      [0xe63946, BLACK],
      [0x4a8fe7, YELLOW],
      [0xffca28, ORANGE],
      [0xf279b0, YELLOW],
      [WHITE, YELLOW],
    ];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU - HALF_PI;
      const ca = Math.cos(a), sa = Math.sin(a);
      const fx = ca * 0.164, fy = 0.032 + (i % 2 ? 0.008 : -0.004), fz = sa * 0.164;
      const [petalCol, coreCol] = blooms[i];
      c.ball([0.015, 0.015, 0.012], coreCol, [fx, fy, fz], { lon: 5, lat: 3, r: [0, -a + HALF_PI, 0], m: M.cloth });
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * TAU;
        c.petal(0.024, 0.038, petalCol, [fx, fy, fz], {
          r: [0, -a + HALF_PI, pa], m: M.cloth,
        });
      }
    }
    return [c.finish()];
  },

  sleeping_cap() {
    const c = new Craft();
    // Soft ribbed nightcap forehead cuff
    c.ring(0.150, 0.026, WHITE, [0, 0.006, 0], { seg: 16, tubeSeg: 5, m: M.cloth, wave: [0.12, 16] });
    // Long drooping pale-blue & white striped nightcap tail curving over left shoulder
    c.loft([
      [0, 0.012, 0, 0.148, 0.152, HALF_PI],
      [-0.008, 0.085, 0.012, 0.135, 0.140, HALF_PI + 0.08],
      [-0.045, 0.155, 0.036, 0.106, 0.110, HALF_PI + 0.35],
      [-0.112, 0.190, 0.068, 0.074, 0.078, HALF_PI + 0.85],
      [-0.185, 0.165, 0.095, 0.052, 0.054, HALF_PI + 1.45],
      [-0.228, 0.095, 0.108, 0.036, 0.038, HALF_PI + 1.95],
      [-0.236, 0.015, 0.102, 0.024, 0.024, HALF_PI + 2.25],
      [-0.226, -0.055, 0.088, 0.014, 0.014, HALF_PI + 2.45],
    ], 0x7ab4e0, [0, 0, 0], {
      seg: 12, m: M.cloth, wave: [0.05, 5, 0.5],
      colorFn: (row) => (row % 2 === 0 ? 0x6ea8d8 : WHITE),
    });
    // Fluffy dangling tassel pompom
    c.ball(0.036, WHITE, [-0.220, -0.082, 0.084], { lon: 8, lat: 5, m: M.fur, bump: 0.16 });
    return [c.finish()];
  },

  ski_goggles() {
    const c = new Craft();
    // Contoured wide wraparound ski-goggle frame + reflective G.glass curved visor
    const M_ = 4, N_ = 9;
    const visor = [], frameTop = [], frameBot = [];
    for (let i = 0; i < M_; i++) {
      const v = (i / (M_ - 1)) * 2 - 1; // -1 bottom .. +1 top
      const row = [];
      for (let j = 0; j < N_; j++) {
        const u = (j / (N_ - 1)) * 2 - 1; // -1 left .. +1 right
        const a = u * 0.72;
        const x = Math.sin(a) * 0.145;
        const z = 0.118 - Math.cos(a) * 0.142;
        // Subtle nose notch at bottom center
        const notch = v < 0 ? Math.max(0, 1 - Math.abs(u) * 3.5) * 0.016 : 0;
        const y = v * 0.038 + notch;
        row.push([x, y, z]);
        if (i === M_ - 1) frameTop.push([x, y + 0.008, z + 0.006]);
        if (i === 0) frameBot.push([x, y - 0.008, z + 0.006]);
      }
      visor.push(row);
    }
    c.ribbon(visor, 0x162438, [0, 0, 0], { thick: 0.008, backColor: BLACK, m: G.glass });
    // Chunky orange-black foam-padded frame border
    c.tubePath(frameTop, 0.011, ORANGE, [0, 0, 0], { seg: 5, m: M.rubber });
    c.tubePath(frameBot, 0.010, ORANGE, [0, 0, 0], { seg: 5, m: M.rubber });
    for (const s of [-1, 1]) {
      const j = s > 0 ? N_ - 1 : 0;
      c.tubePath([frameBot[j], [frameBot[j][0] * 1.02, 0, frameBot[j][2] + 0.006], frameTop[j]], 0.011, BLACK, [0, 0, 0], { seg: 5, m: M.rubber });
      c.box([0.014, 0.032, 0.022], BLACK, [s * 0.106, 0, 0.025], { m: M.plastic });
    }
    // Elastic striped strap wrapping cleanly around the back of the head (+Z)
    const strap = [[], []];
    for (let j = 0; j < 11; j++) {
      const a = -2.32 + (j / 10) * 4.64; // 0 = dead back (+Z), +-2.32 = side buckles
      const x = Math.sin(a) * 0.145;
      const z = 0.125 + Math.cos(a) * 0.140;
      strap[0].push([x, -0.015, z]);
      strap[1].push([x, 0.015, z]);
    }
    c.ribbon(strap, NAVY, [0, 0, 0], {
      thick: 0.007, backColor: BLACK, m: M.cloth,
      colorFn: (_r, j) => (j % 2 === 0 ? NAVY : ORANGE),
    });
    return [c.finish()];
  },

  bell_collar() {
    const c = new Craft();
    // Sturdy stitched red leather collar band
    c.lathe([
      [-0.024, 0.114],
      [-0.020, 0.124],
      [0.020, 0.124],
      [0.024, 0.114],
    ], RED, [0, 0, 0], { seg: 18, m: M.leather });
    // Brass buckle on right side
    c.box([0.014, 0.048, 0.038], GOLD, [0.126, 0, 0], { m: M.gold });
    // Brass D-ring hanging at the front (-Z)
    c.ring(0.018, 0.0055, GOLD, [0, -0.026, -0.128], { xy: true, seg: 10, tubeSeg: 4, m: M.gold });
    // Gleaming chunky golden bell dangling under the chin
    c.lathe([
      [-0.095, 0.044],
      [-0.088, 0.048],
      [-0.072, 0.038],
      [-0.044, 0.030],
      [-0.030, 0.014],
      [-0.026, 0],
    ], GOLD, [0, -0.006, -0.138], { seg: 14, r: [0.12, 0, 0], m: M.gold });
    // Brass clapper bead peeking out at bottom
    c.ball(0.014, BRASS, [0, -0.098, -0.148], { lon: 6, lat: 4, m: M.gold });
    return [c.finish()];
  },

  cape() {
    const c = new Craft();
    // Dramatic billowing crimson velvet cape (arches cleanly over hunter's rucksack and animals' backs)
    const M_ = 6, N_ = 7;
    const cloth = [];
    for (let i = 0; i < M_; i++) {
      const t = i / (M_ - 1);
      const y = 0.02 - t * 0.78;
      const z = 0.10 + Math.sin(t * HALF_PI) * 0.28 + t * 0.06;
      const w = 0.165 + t * 0.175;
      const row = [];
      for (let j = 0; j < N_; j++) {
        const u = (j / (N_ - 1)) * 2 - 1;
        const wave = Math.cos(u * Math.PI * 2.5) * 0.026 * t;
        row.push([u * w, y - Math.abs(u) * 0.03 * t, z + (1 - u * u) * 0.045 + wave]);
      }
      cloth.push(row);
    }
    c.ribbon(cloth, RED, [0, 0, 0], {
      thick: 0.014, backColor: DARK_RED, m: M.cloth,
      colorFn: (row, _j, back) => (row === M_ - 1 ? GOLD : back ? DARK_RED : RED),
    });
    // High upturned regal collar framing the neck
    const collar = [];
    for (let i = 0; i < 3; i++) {
      const t = i / 2;
      const row = [];
      for (let j = 0; j < 7; j++) {
        const u = (j / 6) * 2 - 1;
        const a = u * 1.45;
        const r = 0.132 + t * 0.032;
        row.push([Math.sin(a) * r, 0.005 + t * 0.095 * (1 - u * u * 0.35), Math.cos(a) * r]);
      }
      collar.push(row);
    }
    c.ribbon(collar, RED, [0, 0, 0], {
      thick: 0.011, backColor: GOLD, m: M.cloth,
      colorFn: (row, _j, back) => (row === 2 ? GOLD : back ? DARK_RED : RED),
    });
    // Golden shoulder medallions + front neck cord
    for (const s of [-1, 1]) {
      c.ball([0.024, 0.024, 0.010], GOLD, [s * 0.132, 0.015, -0.010], { lon: 6, lat: 4, m: M.gold });
    }
    c.tubePath([
      [-0.132, 0.015, -0.010],
      [-0.078, -0.012, -0.105],
      [0, -0.022, -0.132],
      [0.078, -0.012, -0.105],
      [0.132, 0.015, -0.010],
    ], 0.006, GOLD, [0, 0, 0], { seg: 4, m: M.gold });
    return [c.finish()];
  },

  monocle() {
    const c = new Craft();
    // Gleaming golden monocle rim over the right eye (+X, clears left-eye eyepatches!)
    c.ring(0.036, 0.0055, GOLD, [0.060, 0, -0.010], { xy: true, seg: 16, tubeSeg: 5, m: M.gold });
    // Tiny eyelet & delicate curved gold chain trailing gracefully to right temple
    c.tubePath([
      [0.096, 0.002, -0.010],
      [0.114, -0.028, 0.012],
      [0.126, -0.048, 0.048],
      [0.130, -0.034, 0.088],
      [0.126, -0.006, 0.118],
    ], 0.0032, GOLD, [0, 0, 0], { seg: 4, m: M.gold });
    // Magnificent curled handlebar moustache sitting beneath nose/muzzle
    c.ball([0.016, 0.013, 0.013], BROWN, [0, -0.056, -0.040], { lon: 6, lat: 4, m: M.fur });
    for (const s of [-1, 1]) {
      c.tubePath([
        [0, -0.056, -0.040],
        [s * 0.034, -0.054, -0.042],
        [s * 0.068, -0.064, -0.034],
        [s * 0.098, -0.066, -0.022],
        [s * 0.118, -0.048, -0.012],
        [s * 0.112, -0.028, -0.010],
      ], [0.015, 0.016, 0.014, 0.011, 0.007, 0.003], BROWN, [0, 0, 0], { seg: 6, m: M.fur });
    }
    // Second geometry (2nd draw call): translucent circular glass pane
    const pane = new THREE.CircleGeometry(0.034, 14);
    pane.translate(0.060, 0, -0.010);
    pane.computeBoundingBox();
    pane.computeBoundingSphere();
    return [c.finish(), pane];
  },
};

const getGeometries = memo((id) => GEOMETRIES[id]());

function buildCosmetic(id, materials) {
  const geos = getGeometries(id);
  const bodyMat = resolveBodyMaterial(materials);
  const group = new THREE.Group();
  group.name = `cosmetic:${id}`;
  group.add(attachLodHooks(new THREE.Mesh(geos[0], bodyMat), true));
  if (geos[1]) {
    const glassMat = materials?.lensMaterial ?? materials?.glassMaterial ?? lensMaterial;
    group.add(attachLodHooks(new THREE.Mesh(geos[1], glassMat), false));
  }
  return group;
}

// ---- Registry of all 24 cosmetics ------------------------------------------------------------------------------

const SPEC = [
  ['santa_hat',        'Santova čapka z výprodeje',   'both',   'head'],
  ['christmas_jumper', 'Svetr od babičky',            'hunter', 'body'],
  ['sunglasses',       'Sluneční brýle pro drsňáky',  'both',   'eyes'],
  ['antlers',          'Parohy po dědovi',            'both',   'head'],
  ['chef_hat',         'Čepice šéfkuchaře',           'both',   'head'],
  ['beer_helmet',      'Pivní helma na žízeň',        'both',   'head'],
  ['crown',            'Koruna krále lesa',           'both',   'head'],
  ['head_duck',        'Kachnička na hlavě',          'both',   'head'],
  ['scarf',            'Šála proti průvanu',          'both',   'neck'],
  ['pirate_hat',       'Klobouk kapitána Kváka',      'both',   'head'],
  ['propeller_cap',    'Kšiltovka s vrtulkou',        'both',   'head'],
  ['traffic_cone',     'Kužel ze stavby',             'both',   'head'],
  ['saucepan',         'Rendlík z kuchyně',           'both',   'head'],
  ['party_hat',        'Narozeninový kornout',        'both',   'head'],
  ['halo',             'Svatozář skoro svatého',      'both',   'head'],
  ['bow_tie',          'Motýlek do lesa',             'both',   'neck'],
  ['winter_hat',       'Kulich s bambulí',            'both',   'head'],
  ['viking_helmet',    'Vikinská přilba na kachny',   'both',   'head'],
  ['flower_crown',     'Věneček z louky',             'both',   'head'],
  ['sleeping_cap',     'Noční čepice pro spáče',      'both',   'head'],
  ['ski_goggles',      'Lyžařské brýle do vánice',    'both',   'eyes'],
  ['bell_collar',      'Rolnička proti tichému lovu', 'animal', 'neck'],
  ['cape',             'Plášť superhrdiny z lesa',    'both',   'back'],
  ['monocle',          'Monokl s knírem džentlmena',  'both',   'eyes'],
];

export const COSMETICS = SPEC.map(([id, name, who, slot]) => ({
  id,
  name,
  for: who,
  slot,
  build: (materials) => buildCosmetic(id, materials),
}));

const BY_ID = new Map(COSMETICS.map((c) => [c.id, c]));

/** Cosmetics allowed for 'hunter', 'animal', or any playable species key of ANIMALS. */
export const cosmeticsFor = (kind) => {
  const role = kind === 'hunter' ? 'hunter' : (kind === 'animal' || Object.hasOwn(ANIMALS, kind)) ? 'animal' : null;
  if (!role) return [];
  return COSMETICS.filter((c) => c.for === 'both' || c.for === role);
};

// ---- Per-species bone & fit tables (derived from hunterLook.js and animals.js) ----------------------------------

const SLOT_BONE = {
  head: (actor) => actor.bones.head,
  eyes: (actor) => actor.bones.head,
  neck: (actor) => actor.bones.neck ?? actor.bones.chest,
  back: (actor) => actor.bones.chest,
  body: (actor) => actor.bones.chest,
};

/**
 * Local transform { pos, rot, scale } relative to the target bone for each species.
 * Coordinates come directly from head blobs, eye centres, bandanas and torso lofts in hunterLook.js / animals.js.
 */
const FIT = {
  head: {
    hunter: { pos: [0, 0.305, 0.008],  rot: [0, 0, 0],     scale: [1.14, 1.14, 1.14] },
    duck:   { pos: [0, 0.108, -0.015], rot: [-0.06, 0, 0], scale: [0.64, 0.64, 0.64] },
    rabbit: { pos: [0, 0.108, -0.042], rot: [-0.12, 0, 0], scale: [0.62, 0.62, 0.62] },
    wolf:   { pos: [0, 0.126, -0.058], rot: [-0.08, 0, 0], scale: [0.76, 0.76, 0.76] },
    boar:   { pos: [0, 0.168, -0.068], rot: [-0.14, 0, 0], scale: [1.14, 1.14, 1.14] },
    bear:   { pos: [0, 0.222, -0.062], rot: [-0.08, 0, 0], scale: [1.34, 1.34, 1.34] },
  },
  eyes: {
    hunter: { pos: [0, 0.181, -0.178], rot: [0, 0, 0], scale: [1.02, 1.00, 1.06] },
    duck:   { pos: [0, 0.060, -0.124], rot: [0, 0, 0], scale: [1.02, 0.92, 0.90] },
    rabbit: { pos: [0, 0.056, -0.122], rot: [0, 0, 0], scale: [1.08, 0.98, 0.92] },
    wolf:   { pos: [0, 0.052, -0.180], rot: [0, 0, 0], scale: [1.10, 1.05, 1.05] },
    boar:   { pos: [0, 0.080, -0.224], rot: [0, 0, 0], scale: [1.80, 1.45, 1.40] },
    bear:   { pos: [0, 0.082, -0.288], rot: [0, 0, 0], scale: [1.78, 1.65, 1.65] },
  },
  neck: {
    hunter: { pos: [0, 0.505, 0.004],  rot: [0, 0, 0],     scale: [1.18, 1.15, 1.18] },
    duck:   { pos: [0, 0.052, -0.012], rot: [0.10, 0, 0],  scale: [0.98, 0.95, 0.98] },
    rabbit: { pos: [0, 0.005, 0.005],  rot: [-0.45, 0, 0], scale: [1.00, 0.95, 1.00] },
    wolf:   { pos: [0, 0.035, -0.020], rot: [-0.70, 0, 0], scale: [1.92, 1.75, 1.92] },
    boar:   { pos: [0, 0.035, -0.025], rot: [-1.10, 0, 0], scale: [2.85, 2.50, 2.85] },
    bear:   { pos: [0, 0.045, -0.030], rot: [-0.82, 0, 0], scale: [3.55, 3.10, 3.55] },
  },
  back: {
    hunter: { pos: [0, 0.505, 0.040],  rot: [0, 0, 0],     scale: [1.00, 1.00, 1.00] },
    duck:   { pos: [0, 0.165, -0.080], rot: [-0.90, 0, 0], scale: [0.46, 0.46, 0.46] },
    rabbit: { pos: [0, 0.135, -0.070], rot: [-0.92, 0, 0], scale: [0.45, 0.45, 0.45] },
    wolf:   { pos: [0, 0.215, -0.240], rot: [-0.88, 0, 0], scale: [0.80, 0.80, 0.80] },
    boar:   { pos: [0, 0.375, -0.260], rot: [-0.90, 0, 0], scale: [1.00, 1.00, 1.00] },
    bear:   { pos: [0, 0.470, -0.340], rot: [-0.90, 0, 0], scale: [1.32, 1.32, 1.32] },
  },
  body: {
    hunter: { pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1] },
  },
};

/** Small per-item adjustments so resting-on-top items sit above hunter LOOKS hats and straps hug deeper skulls. */
const ITEM_TWEAK = {
  head_duck:   { hunter: { pos: [0, 0.060, 0] } },
  crown:       { hunter: { pos: [0, 0.030, 0] } },
  flower_crown:{ hunter: { pos: [0, 0.020, 0] } },
  halo:        { hunter: { pos: [0, 0.035, 0] } },
  ski_goggles: { hunter: { scale: [1.06, 1.04, 1.22] } },
};

// ---- Attachment & zero-leak lifecycle tracking ------------------------------------------------------------------

const attached = new WeakMap(); // actor -> Map<slot, { id, group, dispose }>
const wrapped = new WeakSet();  // actors whose dispose() already clears cosmetics

/**
 * Attaches cosmetic `id` to the right bone of `actor` (hunter or animal), replacing any item in the same slot.
 * Passing `id === null` clears all cosmetics on `actor` and returns null.
 * Unknown `id` or wrong `for` returns null and leaves existing cosmetics untouched.
 */
export function attachCosmetic(actor, id) {
  if (!actor || !actor.bones) return null;
  if (id === null) {
    const slots = attached.get(actor);
    if (slots) {
      for (const entry of [...slots.values()]) entry.dispose();
      attached.delete(actor);
    }
    return null;
  }
  const item = BY_ID.get(id);
  if (!item) return null;
  const kind = actor.species ?? 'hunter';
  if (actor.species && !Object.hasOwn(ANIMALS, actor.species)) return null;
  const role = actor.species ? 'animal' : 'hunter';
  if (item.for !== 'both' && item.for !== role) return null;

  const bone = SLOT_BONE[item.slot]?.(actor);
  const fit = FIT[item.slot]?.[kind];
  if (!bone || !fit) return null;

  if (!wrapped.has(actor) && typeof actor.dispose === 'function') {
    wrapped.add(actor);
    const origDispose = actor.dispose;
    actor.dispose = function disposeWithCosmetics(...args) {
      attachCosmetic(this, null);
      return origDispose.apply(this, args);
    };
  }

  let slots = attached.get(actor);
  if (!slots) attached.set(actor, slots = new Map());
  if (slots.has(item.slot)) slots.get(item.slot).dispose();

  const group = item.build();
  const tweak = ITEM_TWEAK[id]?.[kind];
  const dp = tweak?.pos ?? [0, 0, 0];
  const ms = tweak?.scale ?? [1, 1, 1];
  group.position.set(fit.pos[0] + dp[0], fit.pos[1] + dp[1], fit.pos[2] + dp[2]);
  group.rotation.set(fit.rot[0], fit.rot[1], fit.rot[2]);
  group.scale.set(fit.scale[0] * ms[0], fit.scale[1] * ms[1], fit.scale[2] * ms[2]);
  bone.add(group);

  let alive = true;
  const entry = {
    group,
    dispose() {
      if (!alive) return;
      alive = false;
      group.removeFromParent();
      if (slots.get(item.slot) === entry) slots.delete(item.slot);
      if (slots.size === 0 && attached.get(actor) === slots) attached.delete(actor);
    },
  };
  slots.set(item.slot, entry);
  return entry;
}
