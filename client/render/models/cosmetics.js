// Funny hats and accessories for hunters and all playable animal species.
// Shared memoized geometry (<= 900 tris, 1-2 draw calls; 3 for monocle), materials.js and BODY_LODS distance culling.
import * as THREE from 'three';
import { ANIMALS } from '../../../shared/defs.js';
import { setShown } from './anim.js';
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

/** Shared translucent glass material used only for the monocle pane. */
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

  /**
   * Surface of revolution around Y. rows = [[y, r, hex?, surf?], ...] from bottom to top.
   * When opts.hardColor is true, vertices are duplicated per quad so colour stripes stay crisp while normals stay smooth.
   */
  lathe(rows, color, pos = [0, 0, 0], opts = {}) {
    const seg = opts.seg ?? 14, m = opts.m ?? M.cloth, pwr = 2 / (opts.power ?? 2);
    const wave = opts.wave, colorFn = opts.colorFn, shadeFn = opts.shadeFn, hard = !!opts.hardColor;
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
    const sample = (i, j) => {
      const [y, rBase] = rows[i], [nr, ny] = rowN[i];
      const a = (j / seg) * TAU, sa = Math.sin(a), ca = Math.cos(a);
      const w = wave ? 1 + wave[0] * Math.cos(a * wave[1] + (wave[2] ?? 0) + i * (wave[3] ?? 0)) : 1;
      const r = rBase * w;
      return [
        Math.sign(sa) * Math.abs(sa) ** pwr * r,
        y,
        Math.sign(ca) * Math.abs(ca) ** pwr * r,
        rBase < 1e-6 ? 0 : sa * nr,
        rBase < 1e-6 ? (i === 0 ? -1 : 1) : ny,
        rBase < 1e-6 ? 0 : ca * nr,
      ];
    };
    if (hard) {
      for (let i = 0; i < nRows - 1; i++) {
        const r0 = rows[i][1], r1 = rows[i + 1][1];
        const s0 = 0.93 + 0.07 * (i / Math.max(1, nRows - 1));
        const s1 = 0.93 + 0.07 * ((i + 1) / Math.max(1, nRows - 1));
        const rSurf = rows[i][3] ?? m;
        for (let j = 0; j < seg; j++) {
          const j1 = (j + 1) % seg;
          const hex = colorFn ? colorFn(i, j, seg) : (rows[i][2] ?? color);
          const p00 = sample(i, j), p01 = sample(i, j1), p10 = sample(i + 1, j), p11 = sample(i + 1, j1);
          const a0 = this.#vert(...p00, hex, rSurf, opts.wear ?? 0, shadeFn ? shadeFn(i, j, seg) : s0);
          const b0 = this.#vert(...p01, hex, rSurf, opts.wear ?? 0, shadeFn ? shadeFn(i, j1, seg) : s0);
          const a1 = this.#vert(...p10, hex, rSurf, opts.wear ?? 0, shadeFn ? shadeFn(i + 1, j, seg) : s1);
          const b1 = this.#vert(...p11, hex, rSurf, opts.wear ?? 0, shadeFn ? shadeFn(i + 1, j1, seg) : s1);
          if (r0 > 1e-6) this.#tri(a0, b0, b1);
          if (r1 > 1e-6) this.#tri(a0, b1, a1);
        }
      }
      return this;
    }
    const base = this.count;
    for (let i = 0; i < nRows; i++) {
      const rHex = rows[i][2], rSurf = rows[i][3] ?? m;
      for (let j = 0; j < seg; j++) {
        const hex = colorFn ? colorFn(i, j, seg) : (rHex ?? color);
        const shade = shadeFn ? shadeFn(i, j, seg) : (0.93 + 0.07 * (i / Math.max(1, nRows - 1)));
        this.#vert(...sample(i, j), hex, rSurf, opts.wear ?? 0, shade);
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

  /** Torus lying in XZ plane (or XY plane when opts.xy is true). opts.hardColor gives crisp stripes around the ring. */
  ring(R, r, color, pos = [0, 0, 0], opts = {}) {
    const seg = opts.seg ?? 16, tubeSeg = opts.tubeSeg ?? 5, arc = opts.arc ?? TAU;
    const closed = arc >= TAU - 1e-4, m = opts.m ?? M.cloth, wave = opts.wave, colorFn = opts.colorFn;
    const xy = !!opts.xy, hard = !!opts.hardColor;
    this.#xform(pos, opts.r, opts.s);
    const point = (i, j) => {
      const u = (i / seg) * arc, cu = Math.cos(u), su = Math.sin(u);
      const w = wave ? wave[0] * Math.sin(u * wave[1] + (wave[2] ?? 0)) : 0;
      const rr = r * (1 + w * 0.5), dz = wave ? w * r * 0.6 : 0;
      const v = (j / tubeSeg) * TAU, cv = Math.cos(v), sv = Math.sin(v);
      const rad = R + cv * rr;
      return xy
        ? [cu * rad, su * rad, sv * rr + dz, cu * cv, su * cv, sv, 0.94 + 0.06 * su]
        : [cu * rad, sv * rr + dz, su * rad, cu * cv, sv, su * cv, 0.94 + 0.06 * sv];
    };
    if (hard) {
      for (let i = 0; i < seg; i++) {
        const i1 = closed ? (i + 1) % seg : i + 1;
        const hex = colorFn ? colorFn(i, 0, seg) : color;
        const o = this.count;
        for (let j = 0; j < tubeSeg; j++) {
          const p0 = point(i, j), p1 = point(i1, j);
          this.#vert(p0[0], p0[1], p0[2], p0[3], p0[4], p0[5], hex, m, opts.wear ?? 0, p0[6]);
          this.#vert(p1[0], p1[1], p1[2], p1[3], p1[4], p1[5], hex, m, opts.wear ?? 0, p1[6]);
        }
        for (let j = 0; j < tubeSeg; j++) {
          const j1 = (j + 1) % tubeSeg;
          const p00 = o + j * 2, p10 = o + j * 2 + 1, p01 = o + j1 * 2, p11 = o + j1 * 2 + 1;
          if (xy) { this.#tri(p00, p10, p11); this.#tri(p00, p11, p01); }
          else { this.#tri(p00, p01, p11); this.#tri(p00, p11, p10); }
        }
      }
      return this;
    }
    const rings = closed ? seg : seg + 1, base = this.count;
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < tubeSeg; j++) {
        const p = point(i, j);
        const hex = colorFn ? colorFn(i, j, seg) : color;
        this.#vert(p[0], p[1], p[2], p[3], p[4], p[5], hex, m, opts.wear ?? 0, p[6]);
      }
    }
    for (let i = 0; i < seg; i++) {
      const i1 = closed ? (i + 1) % seg : i + 1;
      for (let j = 0; j < tubeSeg; j++) {
        const j1 = (j + 1) % tubeSeg;
        const p00 = base + i * tubeSeg + j, p01 = base + i * tubeSeg + j1;
        const p10 = base + i1 * tubeSeg + j, p11 = base + i1 * tubeSeg + j1;
        if (xy) { this.#tri(p00, p10, p11); this.#tri(p00, p11, p01); }
        else { this.#tri(p00, p01, p11); this.#tri(p00, p11, p10); }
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

  /** Skin over oval cross-sections: rows = [[x, y, z, rx, ry, tilt?, hex?], ...]. opts.hardColor gives crisp stripes. */
  loft(rows, color, pos = [0, 0, 0], opts = {}) {
    const seg = opts.seg ?? 12, pwr = 2 / (opts.power ?? 2), m = opts.m ?? M.cloth;
    const capStart = opts.capStart ?? false, capEnd = opts.capEnd ?? true;
    const wave = opts.wave, colorFn = opts.colorFn, shadeFn = opts.shadeFn, hard = !!opts.hardColor;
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
    const quads = [];
    for (let i = 0; i < nRows - 1; i++) {
      for (let j = 0; j < seg; j++) {
        const j1 = (j + 1) % seg;
        const a = i * seg + j, b = i * seg + j1, c = (i + 1) * seg + j, d = (i + 1) * seg + j1;
        quads.push([i, j, a, b, c, d]);
        tris.push([a, c, b], [b, c, d]);
      }
    }
    const startCapIdx = capStart ? pts.length : -1;
    if (capStart) {
      pts.push([rows[0][0], rows[0][1], rows[0][2]]);
      for (let j = 0; j < seg; j++) tris.push([startCapIdx, j, (j + 1) % seg]);
    }
    const endCapIdx = capEnd ? pts.length : -1;
    if (capEnd) {
      const last = nRows - 1;
      pts.push([rows[last][0], rows[last][1], rows[last][2]]);
      for (let j = 0; j < seg; j++) tris.push([endCapIdx, last * seg + ((j + 1) % seg), last * seg + j]);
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
    const flipped = out < 0;
    if (flipped) {
      for (const t of tris) { const tmp = t[1]; t[1] = t[2]; t[2] = tmp; }
      accumulate();
    }
    if (hard) {
      for (const [i, j, a, b, c, d] of quads) {
        const hex = colorFn ? colorFn(i, j, seg) : (rows[i][6] ?? color);
        const s0 = shadeFn ? shadeFn(i, j, seg) : (0.93 + 0.07 * (i / Math.max(1, nRows - 1)));
        const s1 = shadeFn ? shadeFn(i + 1, j, seg) : (0.93 + 0.07 * ((i + 1) / Math.max(1, nRows - 1)));
        const va = this.#vert(...pts[a], ...norms[a], hex, m, opts.wear ?? 0, s0);
        const vb = this.#vert(...pts[b], ...norms[b], hex, m, opts.wear ?? 0, s0);
        const vc = this.#vert(...pts[c], ...norms[c], hex, m, opts.wear ?? 0, s1);
        const vd = this.#vert(...pts[d], ...norms[d], hex, m, opts.wear ?? 0, s1);
        if (flipped) { this.#tri(va, vb, vc); this.#tri(vb, vd, vc); }
        else { this.#tri(va, vc, vb); this.#tri(vb, vc, vd); }
      }
      if (capStart) {
        const hex = colorFn ? colorFn(0, 0, seg) : (rows[0][6] ?? color);
        const ci = this.#vert(...pts[startCapIdx], ...norms[startCapIdx], hex, m, 0, 0.93);
        const ring0 = [];
        for (let j = 0; j < seg; j++) ring0.push(this.#vert(...pts[j], ...norms[j], hex, m, 0, 0.93));
        for (let j = 0; j < seg; j++) {
          const j1 = (j + 1) % seg;
          if (flipped) this.#tri(ci, ring0[j1], ring0[j]); else this.#tri(ci, ring0[j], ring0[j1]);
        }
      }
      if (capEnd) {
        const last = nRows - 1;
        const hex = colorFn ? colorFn(Math.max(0, last - 1), 0, seg) : (rows[last][6] ?? color);
        const ci = this.#vert(...pts[endCapIdx], ...norms[endCapIdx], hex, m, 0, 1);
        const ringL = [];
        for (let j = 0; j < seg; j++) ringL.push(this.#vert(...pts[last * seg + j], ...norms[last * seg + j], hex, m, 0, 1));
        for (let j = 0; j < seg; j++) {
          const j1 = (j + 1) % seg;
          if (flipped) this.#tri(ci, ringL[j], ringL[j1]); else this.#tri(ci, ringL[j1], ringL[j]);
        }
      }
      return this;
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

  /**
   * Thickened two-sided cloth/brim/visor sheet from a grid of M rows x N columns of [x, y, z].
   * opts.wrapCols closes columns N-1 -> 0 (used for circular brims). opts.hardColor gives crisp stripes.
   */
  ribbon(grid, color, pos = [0, 0, 0], opts = {}) {
    const M_ = grid.length, N_ = grid[0].length, thick = opts.thick ?? 0.008, m = opts.m ?? M.cloth;
    const backColor = opts.backColor ?? color, colorFn = opts.colorFn, wrapCols = !!opts.wrapCols, hard = !!opts.hardColor;
    this.#xform(pos, opts.r, opts.s);
    const norms = Array.from({ length: M_ }, () => Array.from({ length: N_ }, () => [0, 1, 0]));
    for (let i = 0; i < M_; i++) {
      for (let j = 0; j < N_; j++) {
        const a = grid[Math.max(0, i - 1)][j], b = grid[Math.min(M_ - 1, i + 1)][j];
        const c = grid[i][wrapCols ? (j + N_ - 1) % N_ : Math.max(0, j - 1)];
        const d = grid[i][wrapCols ? (j + 1) % N_ : Math.min(N_ - 1, j + 1)];
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        const vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const l = Math.hypot(nx, ny, nz);
        if (l > 1e-8) { nx /= l; ny /= l; nz /= l; } else { nx = 0; ny = 1; nz = 0; }
        norms[i][j] = [nx, ny, nz];
      }
    }
    const h = thick * 0.5, cols = wrapCols ? N_ : N_ - 1;
    const fPt = (i, j) => { const p = grid[i][j], n = norms[i][j]; return [p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h, n[0], n[1], n[2]]; };
    const bPt = (i, j) => { const p = grid[i][j], n = norms[i][j]; return [p[0] - n[0] * h, p[1] - n[1] * h, p[2] - n[2] * h, -n[0], -n[1], -n[2]]; };
    const stitch = (f0, f1, b0, b1) => { this.#tri(f0, b1, b0); this.#tri(f0, f1, b1); };

    if (hard) {
      for (let i = 0; i < M_ - 1; i++) {
        const s0 = 0.92 + 0.08 * (1 - i / Math.max(1, M_ - 1));
        const s1 = 0.92 + 0.08 * (1 - (i + 1) / Math.max(1, M_ - 1));
        for (let j = 0; j < cols; j++) {
          const j1 = (j + 1) % N_;
          const cf = colorFn ? colorFn(i, j, false) : color;
          const cb = colorFn ? colorFn(i, j, true) : backColor;
          const f00 = this.#vert(...fPt(i, j), cf, m, 0, s0), f10 = this.#vert(...fPt(i + 1, j), cf, m, 0, s1);
          const f11 = this.#vert(...fPt(i + 1, j1), cf, m, 0, s1), f01 = this.#vert(...fPt(i, j1), cf, m, 0, s0);
          this.#tri(f00, f10, f11); this.#tri(f00, f11, f01);
          const b00 = this.#vert(...bPt(i, j), cb, m, 0, s0 * 0.88), b10 = this.#vert(...bPt(i + 1, j), cb, m, 0, s1 * 0.88);
          const b11 = this.#vert(...bPt(i + 1, j1), cb, m, 0, s1 * 0.88), b01 = this.#vert(...bPt(i, j1), cb, m, 0, s0 * 0.88);
          this.#tri(b00, b11, b10); this.#tri(b00, b01, b11);
          if (i === 0) stitch(f00, f01, b00, b01);
          if (i === M_ - 2) stitch(f11, f10, b11, b10);
          if (!wrapCols && j === 0) stitch(f10, f00, b10, b00);
          if (!wrapCols && j === cols - 1) stitch(f01, f11, b01, b11);
        }
      }
      return this;
    }

    const front = [], back = [];
    for (let i = 0; i < M_; i++) {
      front.push([]); back.push([]);
      const shade = 0.92 + 0.08 * (1 - i / Math.max(1, M_ - 1));
      for (let j = 0; j < N_; j++) {
        const cf = colorFn ? colorFn(i, j, false) : color;
        const cb = colorFn ? colorFn(i, j, true) : backColor;
        front[i].push(this.#vert(...fPt(i, j), cf, m, 0, shade));
        back[i].push(this.#vert(...bPt(i, j), cb, m, 0, shade * 0.88));
      }
    }
    for (let i = 0; i < M_ - 1; i++) {
      for (let j = 0; j < cols; j++) {
        const j1 = (j + 1) % N_;
        this.#tri(front[i][j], front[i + 1][j], front[i + 1][j1]);
        this.#tri(front[i][j], front[i + 1][j1], front[i][j1]);
        this.#tri(back[i][j], back[i + 1][j1], back[i + 1][j]);
        this.#tri(back[i][j], back[i][j1], back[i + 1][j1]);
      }
    }
    for (let j = 0; j < cols; j++) {
      const j1 = (j + 1) % N_;
      if (!wrapCols) stitch(front[0][j], front[0][j1], back[0][j], back[0][j1]);
      stitch(front[M_ - 1][j1], front[M_ - 1][j], back[M_ - 1][j1], back[M_ - 1][j]);
    }
    if (!wrapCols) {
      for (let i = 0; i < M_ - 1; i++) {
        stitch(front[i + 1][0], front[i][0], back[i + 1][0], back[i][0]);
        stitch(front[i][N_ - 1], front[i + 1][N_ - 1], back[i][N_ - 1], back[i + 1][N_ - 1]);
      }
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

  /** Flat single-sided polygon (fan) for crisp raised knit motifs or confetti dots. Auto-orients winding to match `norm`. */
  poly(pts, norm, color, pos = [0, 0, 0], opts = {}) {
    const m = opts.m ?? M.cloth;
    this.#xform(pos, opts.r, opts.s);
    const a = pts[0], b = pts[1], c = pts[2];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const dot = (uy * vz - uz * vy) * norm[0] + (uz * vx - ux * vz) * norm[1] + (ux * vy - uy * vx) * norm[2];
    const flip = dot < 0;
    const o = this.count;
    for (const p of pts) this.#vert(p[0], p[1], p[2], norm[0], norm[1], norm[2], color, m, 0, opts.shade ?? 0.97);
    for (let i = 1; i < pts.length - 1; i++) {
      if (flip) this.#tri(o, o + i + 1, o + i); else this.#tri(o, o + i, o + i + 1);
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

const WHITE = 0xf4f0e6, CREAM = 0xefe3c6, RED = 0xc42422, DARK_RED = 0x7c1416, GREEN = 0x1e6b34, PINE = 0x185c2b;
const GOLD = 0xe2ae36, WARM_GOLD = 0xf5a81c, BRASS = 0xc89532, BROWN = 0x5c3820, DARK_LEATHER = 0x2c1d14;
const NAVY = 0x243b5e, SLEEP_BLUE = 0x245cb0, ORANGE = 0xf26419, YELLOW = 0xf2c224;
const STEEL = 0xa8b2ba, DARK_METAL = 0x454c54, BLACK = 0x16171b;

/** Helper: point on the curved front of the Christmas jumper interpolated directly from its torso loft rows. */
const JUMPER_ROWS = [
  [0, 0.068, -0.020, 0.274, 0.224, HALF_PI],
  [0, 0.095, -0.020, 0.280, 0.228, HALF_PI],
  [0, 0.182, -0.022, 0.284, 0.230, HALF_PI],
  [0, 0.200, -0.022, 0.284, 0.230, HALF_PI],
  [0, 0.342, -0.020, 0.282, 0.228, HALF_PI],
  [0, 0.360, -0.018, 0.278, 0.222, HALF_PI],
  [0, 0.438, -0.014, 0.264, 0.206, HALF_PI],
  [0, 0.468, -0.008, 0.235, 0.185, HALF_PI],
  [0, 0.492, -0.002, 0.180, 0.150, HALF_PI],
];

function jumperSurf(x, y, dz = 0.004) {
  let i = 0;
  while (i < JUMPER_ROWS.length - 2 && y > JUMPER_ROWS[i + 1][1]) i++;
  const a = JUMPER_ROWS[i], b = JUMPER_ROWS[i + 1];
  const t = Math.max(0, Math.min(1, (y - a[1]) / Math.max(1e-6, b[1] - a[1])));
  const zc = a[2] + (b[2] - a[2]) * t;
  const rx = a[3] + (b[3] - a[3]) * t;
  const rz = a[4] + (b[4] - a[4]) * t;
  const pwr = 2.4;
  const u = Math.min(0.95, Math.abs(x) / rx);
  const v = Math.max(0, 1 - u ** pwr) ** (1 / pwr);
  const z = zc - rz * v - dz;
  const nx = Math.sign(x) * u * 0.45, nz = -1;
  const l = Math.hypot(nx, nz);
  return { p: [x, y, z], n: [nx / l, 0, nz / l] };
}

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
    return [{ geo: c.finish() }];
  },

  christmas_jumper() {
    const c = new Craft();
    // Generous torso knit shell covering hunter vest (rx<=0.255, front z>=-0.222, power=2.3) cleanly with crisp bands
    const bandColors = [GREEN, CREAM, GREEN, RED, GREEN, CREAM, RED, GREEN];
    c.loft(JUMPER_ROWS, RED, [0, 0, 0], {
      seg: 16, power: 2.4, capStart: false, capEnd: false, hardColor: true, m: M.cloth,
      colorFn: (band, j) => (band === 2 || band === 4 ? (j % 2 === 0 ? GREEN : WHITE) : bandColors[band] ?? GREEN),
    });
    // Chunky ribbed green collar & bottom hem welt
    c.ring(0.148, 0.032, GREEN, [0, 0.498, 0.000], { seg: 14, tubeSeg: 5, m: M.cloth, wave: [0.14, 14] });
    c.ring(0.246, 0.024, GREEN, [0, 0.066, -0.020], { seg: 14, tubeSeg: 4, s: [1.14, 1, 0.92], m: M.cloth, wave: [0.12, 14] });
    // Cozy knitted shoulder caps
    for (const side of [-1, 1]) {
      c.ball([0.095, 0.078, 0.105], GREEN, [side * 0.252, 0.432, -0.006], { lon: 8, lat: 4, m: M.cloth });
    }
    // Two crisp rows of knitted green fir trees (4 on lower cream band, 4 on upper cream band)
    const addFir = (cx, y0, h, w) => {
      const { n } = jumperSurf(cx, y0 + h * 0.5);
      const pt = (x, y, dz = 0.005) => jumperSurf(x, y, dz).p;
      // Trunk (2 tris)
      c.poly([pt(cx - w * 0.16, y0), pt(cx + w * 0.16, y0), pt(cx + w * 0.16, y0 + h * 0.24), pt(cx - w * 0.16, y0 + h * 0.24)], n, BROWN, [0, 0, 0], { m: M.cloth });
      // Three layered crisp pine tiers (3 tris, CCW facing -Z: left -> right -> top)
      c.poly([pt(cx - w * 0.52, y0 + h * 0.20, 0.006), pt(cx + w * 0.52, y0 + h * 0.20, 0.006), pt(cx, y0 + h * 0.62, 0.006)], n, PINE, [0, 0, 0], { m: M.cloth });
      c.poly([pt(cx - w * 0.42, y0 + h * 0.46, 0.007), pt(cx + w * 0.42, y0 + h * 0.46, 0.007), pt(cx, y0 + h * 0.84, 0.007)], n, PINE, [0, 0, 0], { m: M.cloth });
      c.poly([pt(cx - w * 0.30, y0 + h * 0.70, 0.008), pt(cx + w * 0.30, y0 + h * 0.70, 0.008), pt(cx, y0 + h * 1.02, 0.008)], n, GREEN, [0, 0, 0], { m: M.cloth });
    };
    for (const x of [-0.18, -0.06, 0.06, 0.18]) {
      addFir(x, 0.102, 0.072, 0.062); // lower row
      addFir(x, 0.364, 0.068, 0.058); // upper row
    }
    // Crisp knitted golden Christmas Duck right in the centre of the crimson chest band!
    const oval = (cx, cy, rx, ry, segs, col, dz = 0.006) => {
      const { n } = jumperSurf(cx, cy, dz);
      const pts = [];
      for (let i = 0; i < segs; i++) {
        const a = -(i / segs) * TAU; // CCW when viewed from -Z
        pts.push(jumperSurf(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, dz).p);
      }
      c.poly(pts, n, col, [0, 0, 0], { m: M.cloth });
    };
    oval(0.006, 0.246, 0.066, 0.036, 10, YELLOW, 0.006); // plump duck body
    oval(-0.042, 0.296, 0.034, 0.030, 8, YELLOW, 0.007); // duck head (facing left)
    oval(0.012, 0.248, 0.036, 0.018, 6, 0xd89d14, 0.009); // tucked wing
    const nFront = [0, 0, -1];
    // Tail tuft
    c.poly([jumperSurf(0.056, 0.244, 0.007).p, jumperSurf(0.088, 0.278, 0.007).p, jumperSurf(0.054, 0.272, 0.007).p], nFront, YELLOW, [0, 0, 0], { m: M.cloth });
    // Orange bill
    c.poly([jumperSurf(-0.070, 0.284, 0.008).p, jumperSurf(-0.070, 0.304, 0.008).p, jumperSurf(-0.104, 0.292, 0.008).p], nFront, ORANGE, [0, 0, 0], { m: M.cloth });
    // Crisp eye + tiny red-and-white Santa hat on the knitted duck!
    oval(-0.052, 0.304, 0.008, 0.008, 5, BLACK, 0.010);
    c.poly([jumperSurf(-0.066, 0.318, 0.009).p, jumperSurf(-0.018, 0.318, 0.009).p, jumperSurf(-0.032, 0.344, 0.009).p], nFront, RED, [0, 0, 0], { m: M.cloth });
    c.poly([jumperSurf(-0.068, 0.314, 0.010).p, jumperSurf(-0.016, 0.314, 0.010).p, jumperSurf(-0.016, 0.323, 0.010).p, jumperSurf(-0.068, 0.323, 0.010).p], nFront, WHITE, [0, 0, 0], { m: M.cloth });
    // Four crisp white snowflake diamonds flanking the duck
    for (const [sx, sy] of [[-0.165, 0.272], [0.165, 0.272], [-0.140, 0.222], [0.145, 0.222]]) {
      const { n } = jumperSurf(sx, sy, 0.006);
      c.poly([jumperSurf(sx, sy - 0.016, 0.006).p, jumperSurf(sx + 0.014, sy, 0.006).p, jumperSurf(sx, sy + 0.016, 0.006).p, jumperSurf(sx - 0.014, sy, 0.006).p], n, WHITE, [0, 0, 0], { m: M.cloth });
    }
    return [{ geo: c.finish() }];
  },

  sunglasses() {
    const c = new Craft();
    for (const s of [-1, 1]) {
      c.ring(0.038, 0.0065, BLACK, [s * 0.06, 0, -0.008], {
        xy: true, seg: 12, tubeSeg: 4, r: [0, -s * 0.16, 0], s: [1.18, 0.84, 1], m: M.plastic,
      });
      c.ball([0.043, 0.031, 0.007], 0x10141c, [s * 0.06, 0, -0.009], {
        lon: 10, lat: 4, r: [0, -s * 0.16, 0], m: G.glass,
      });
      c.tubePath([
        [s * 0.104, 0.008, 0.0],
        [s * 0.122, 0.010, 0.055],
        [s * 0.128, 0.008, 0.115],
        [s * 0.122, -0.014, 0.155],
      ], [0.0055, 0.004, 0.004, 0.0035], BLACK, [0, 0, 0], { seg: 4, m: M.plastic });
      c.ball(0.0055, GOLD, [s * 0.103, 0.014, -0.006], { lon: 4, lat: 3, m: M.gold });
    }
    c.tubePath([[-0.018, 0.006, -0.014], [0, 0.012, -0.018], [0.018, 0.006, -0.014]], 0.005, BLACK, [0, 0, 0], { seg: 4, m: M.plastic });
    return [{ geo: c.finish() }];
  },

  antlers() {
    const c = new Craft();
    // Horizontal leather brow band hugging forehead cleanly on bare hunter skull and animals
    c.ring(0.152, 0.013, DARK_LEATHER, [0, 0.012, 0], { seg: 16, tubeSeg: 5, m: M.leather });
    const boneColor = (i, _j, n) => (i === 0 ? 0x7c5a3c : i < n - 1 ? 0xcab084 : 0xefe3c8);
    for (const s of [-1, 1]) {
      // Base burr rosette resting at upper temples
      c.ring(0.022, 0.009, 0x7c5a3c, [s * 0.105, 0.052, -0.006], { seg: 8, tubeSeg: 4, r: [0.1, 0, -s * 0.45], m: M.ivory });
      // Sweeping main beam
      c.tubePath([
        [s * 0.105, 0.052, -0.006],
        [s * 0.148, 0.122, 0.016],
        [s * 0.200, 0.195, 0.026],
        [s * 0.236, 0.275, 0.012],
        [s * 0.222, 0.348, -0.020],
      ], [0.017, 0.015, 0.013, 0.010, 0.004], 0xcab084, [0, 0, 0], { seg: 6, m: M.ivory, colorFn: boneColor });
      // Brow tine curving forward
      c.tubePath([
        [s * 0.132, 0.098, 0.008],
        [s * 0.152, 0.138, -0.044],
        [s * 0.154, 0.184, -0.084],
      ], [0.011, 0.008, 0.003], 0xcab084, [0, 0, 0], { seg: 5, m: M.ivory, colorFn: boneColor });
      // Outer mid tine
      c.tubePath([
        [s * 0.185, 0.172, 0.022],
        [s * 0.256, 0.214, 0.015],
        [s * 0.296, 0.270, -0.012],
      ], [0.011, 0.008, 0.003], 0xcab084, [0, 0, 0], { seg: 5, m: M.ivory, colorFn: boneColor });
      // Upper crown fork
      c.tubePath([
        [s * 0.228, 0.255, 0.018],
        [s * 0.280, 0.308, 0.034],
        [s * 0.300, 0.352, 0.024],
      ], [0.009, 0.007, 0.003], 0xcab084, [0, 0, 0], { seg: 5, m: M.ivory, colorFn: boneColor });
    }
    return [{ geo: c.finish() }];
  },

  chef_hat() {
    const c = new Craft();
    c.lathe([
      [-0.010, 0.148, RED],
      [0.010, 0.151, WHITE],
      [0.075, 0.156, WHITE],
      [0.108, 0.168, WHITE],
    ], WHITE, [0, 0, 0], { seg: 16, hardColor: true, m: M.cloth, wave: [0.025, 16], colorFn: (band) => (band === 0 ? RED : WHITE) });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.25;
      c.ball([0.088, 0.082, 0.088], WHITE, [Math.cos(a) * 0.102, 0.165 + (i % 2) * 0.012, Math.sin(a) * 0.102], {
        lon: 8, lat: 5, m: M.cloth,
      });
    }
    c.ball([0.128, 0.102, 0.128], WHITE, [0, 0.212, 0], { lon: 10, lat: 6, m: M.cloth });
    return [{ geo: c.finish() }];
  },

  beer_helmet() {
    const helmet = new Craft();
    // Glossy hard-hat dome with top ridge
    helmet.lathe([
      [-0.012, 0.156],
      [0.020, 0.158],
      [0.075, 0.148],
      [0.122, 0.112],
      [0.148, 0.058],
      [0.156, 0],
    ], RED, [0, 0, 0], { seg: 16, m: M.glossy });
    helmet.tubePath([[0, 0.09, -0.135], [0, 0.152, -0.05], [0, 0.160, 0.02], [0, 0.12, 0.115]], [0.018, 0.016], RED, [0, 0, 0], { seg: 4, m: M.glossy });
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
    helmet.ribbon(brim, RED, [0, 0, 0], { thick: 0.008, m: M.glossy });
    // Two side beer cans + metal holder rings
    for (const s of [-1, 1]) {
      const cx = s * 0.192, cy = 0.068, cz = -0.008;
      helmet.ring(0.041, 0.006, DARK_METAL, [cx, cy, cz], { seg: 10, tubeSeg: 4, m: M.metal });
      helmet.box([0.048, 0.014, 0.018], DARK_METAL, [s * 0.155, cy, cz], { m: M.metal });
      helmet.lathe([
        [-0.052, 0, STEEL, M.chrome],
        [-0.052, 0.031, STEEL, M.chrome],
        [-0.044, 0.036, GREEN, M.glossy],
        [-0.010, 0.036, GOLD, M.glossy],
        [0.026, 0.036, GREEN, M.glossy],
        [0.044, 0.036, WHITE, M.glossy],
        [0.052, 0.030, STEEL, M.chrome],
        [0.052, 0, STEEL, M.chrome],
      ], GREEN, [cx, cy, cz], { seg: 10, hardColor: true, m: M.glossy });
    }
    // Second mesh (shares bodyMaterial): straws routed WIDE outside the eyes down to the mouth corners!
    // Pivot at y = 0.120 (can top) so attachCosmetic can scale drop height per species without detaching from cans.
    const straws = new Craft();
    for (const s of [-1, 1]) {
      straws.tubePath([
        [s * 0.192, 0.000, -0.008],
        [s * 0.212, 0.032, -0.022],
        [s * 0.214, -0.045, -0.055],
        [s * 0.194, -0.155, -0.095],
        [s * 0.145, -0.255, -0.135],
        [s * 0.062, -0.272, -0.155],
      ], 0.0058, WHITE, [0, 0, 0], {
        seg: 5, m: M.plastic,
        colorFn: (i) => (i % 2 === 0 ? WHITE : YELLOW),
      });
    }
    return [
      { geo: helmet.finish(), name: 'helmet' },
      { geo: straws.finish(), name: 'straws', pos: [0, 0.120, 0] },
    ];
  },

  crown() {
    const c = new Craft();
    c.lathe([
      [0.005, 0.132],
      [0.055, 0.128],
      [0.095, 0.096],
      [0.115, 0.042],
      [0.120, 0],
    ], DARK_RED, [0, 0, 0], { seg: 14, m: M.cloth });
    c.lathe([
      [-0.008, 0.145],
      [0.004, 0.154],
      [0.016, 0.148],
      [0.064, 0.158],
      [0.078, 0.168],
      [0.072, 0.150],
    ], GOLD, [0, 0, 0], { seg: 18, m: M.gold });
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
    return [{ geo: c.finish() }];
  },

  head_duck() {
    const c = new Craft();
    c.loft([
      [0, 0.048, 0.125, 0.032, 0.026],
      [0, 0.062, 0.075, 0.088, 0.064],
      [0, 0.068, 0.005, 0.108, 0.078],
      [0, 0.074, -0.062, 0.092, 0.068],
      [0, 0.082, -0.108, 0.048, 0.042],
    ], YELLOW, [0, 0, 0], { seg: 12, capStart: true, capEnd: true, m: M.glossy });
    c.loft([
      [0, 0.065, 0.102, 0.034, 0.022],
      [0, 0.105, 0.148, 0.022, 0.014],
      [0, 0.132, 0.168, 0.006, 0.005],
    ], YELLOW, [0, 0, 0], { seg: 8, capStart: false, capEnd: true, m: M.glossy });
    for (const s of [-1, 1]) {
      c.loft([
        [s * 0.096, 0.078, -0.045, 0.016, 0.024],
        [s * 0.114, 0.074, 0.010, 0.022, 0.036],
        [s * 0.102, 0.072, 0.068, 0.016, 0.028],
        [s * 0.074, 0.074, 0.108, 0.006, 0.012],
      ], 0xe2ae18, [0, 0, 0], { seg: 8, capStart: true, capEnd: true, m: M.glossy });
    }
    c.ball([0.072, 0.070, 0.074], YELLOW, [0, 0.165, -0.075], { lon: 10, lat: 6, m: M.glossy });
    c.loft([
      [0, 0.228, -0.068, 0.014, 0.010, HALF_PI],
      [0, 0.258, -0.052, 0.010, 0.008, HALF_PI - 0.5],
      [0, 0.272, -0.034, 0.003, 0.003, HALF_PI - 0.8],
    ], YELLOW, [0, 0, 0], { seg: 6, m: M.glossy });
    c.loft([
      [0, 0.154, -0.132, 0.036, 0.018],
      [0, 0.148, -0.168, 0.042, 0.015],
      [0, 0.146, -0.198, 0.032, 0.010],
      [0, 0.146, -0.208, 0.014, 0.005],
    ], ORANGE, [0, 0, 0], { seg: 10, capStart: true, capEnd: true, m: M.glossy });
    for (const s of [-1, 1]) {
      c.ball(0.014, BLACK, [s * 0.044, 0.180, -0.130], { lon: 6, lat: 4, m: M.wet });
      c.ball(0.0045, glow(0xffffff), [s * 0.048, 0.186, -0.141], { lon: 4, lat: 3 });
    }
    return [{ geo: c.finish() }];
  },

  scarf() {
    const coils = new Craft();
    const stripe = (i) => (Math.floor(i / 2) % 2 === 0 ? RED : CREAM);
    // Two soft, plush wool knit coils (canonical middle-line radius = 0.115, thicker tube r = 0.022/0.020)
    coils.ring(0.115, 0.022, RED, [0, -0.014, 0], { seg: 18, tubeSeg: 6, r: [0.04, 0, 0.02], hardColor: true, m: M.cloth, wave: [0.12, 9], colorFn: stripe });
    coils.ring(0.114, 0.020, CREAM, [0, 0.015, 0], { seg: 16, tubeSeg: 6, r: [-0.04, 0.3, -0.02], hardColor: true, m: M.cloth, wave: [0.12, 8], colorFn: (i) => stripe(i + 2) });
    // Separate hanging tail mesh (shares bodyMaterial), placed upright at the ring's front-lowest outer point
    const tail = new Craft();
    const grid = [];
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const y = -t * 0.135;
      const z = -Math.sin(t * Math.PI * 0.65) * 0.018 - t * 0.012;
      const w = 0.036 + t * 0.012;
      const row = [];
      for (let j = 0; j < 4; j++) {
        const u = (j / 3) * 2 - 1;
        row.push([0.020 + u * w, y, z + Math.cos(u * HALF_PI) * -0.006]);
      }
      grid.push(row);
    }
    const tailBands = [RED, CREAM, RED, GREEN, CREAM];
    tail.ribbon(grid, RED, [0, 0, 0], {
      thick: 0.011, hardColor: true, m: M.cloth,
      colorFn: (band) => tailBands[band] ?? RED,
    });
    for (let i = 0; i < 5; i++) {
      const x = 0.020 + ((i / 4) * 2 - 1) * 0.042;
      tail.tubePath([[x, -0.134, -0.024], [x + (i - 2) * 0.003, -0.166, -0.028]], [0.0055, 0.0028], i % 2 ? CREAM : GOLD, [0, 0, 0], { seg: 4, m: M.cloth });
    }
    return [
      { geo: coils.finish(), name: 'coils' },
      { geo: tail.finish(), name: 'tail', pos: [0, -0.008, -0.137] },
    ];
  },

  pirate_hat() {
    const c = new Craft();
    // Tall rounded dark-leather crown clearly visible above the three-sided folded brim
    c.lathe([
      [-0.006, 0.148],
      [0.055, 0.148],
      [0.115, 0.138],
      [0.156, 0.106],
      [0.180, 0.052],
      [0.188, 0],
    ], DARK_LEATHER, [0, 0, 0], { seg: 14, m: M.leather });
    // Real tricorne brim: folded sharply UP on three sides, meeting in a crisp front point (-Z) and two rear points!
    const N_ = 18;
    const brim = [[], [], []];
    const outerEdge = [];
    for (let j = 0; j < N_; j++) {
      const a = -HALF_PI + (j / N_) * TAU; // j=0 is dead front (-Z)
      const ca = Math.cos(a), sa = Math.sin(a);
      const tri = Math.cos(3 * (a + HALF_PI)); // +1 at 3 points (front, back-right, back-left), -1 at 3 cocked sides
      const rOut = 0.219 + 0.053 * tri;        // juts out to 0.272 at front prow & rear corners, stays outside dome (0.166) on sides
      const rMid = 0.188 + 0.032 * tri;
      const yOut = 0.106 - 0.036 * tri;        // cocked steeply UP to 0.142 on the 3 folded sides, sharp prow points at 0.070
      const yMid = 0.030 - 0.010 * tri;
      brim[0].push([ca * 0.144, 0.002, sa * 0.144]);
      brim[1].push([ca * rMid, yMid, sa * rMid]);
      const edgePt = [ca * rOut, yOut, sa * rOut];
      brim[2].push(edgePt);
      outerEdge.push(edgePt);
    }
    c.ribbon(brim, DARK_LEATHER, [0, 0, 0], { thick: 0.011, backColor: 0x3b2518, wrapCols: true, m: M.leather });
    // Crisp thin golden braided piping strictly along the outer edge (NO black-to-gold gradient!)
    c.tubePath(outerEdge, 0.006, GOLD, [0, 0, 0], { seg: 4, closed: true, m: M.gold });
    // Sweeping crimson feather plume rising from the left folded flap
    const plume = [];
    for (let i = 0; i < 5; i++) {
      const t = i / 4, w = Math.sin(t * Math.PI) * 0.034 + 0.005;
      const x = -0.148 - t * 0.068, y = 0.088 + t * 0.155 - t * t * 0.035, z = 0.005 + t * 0.140;
      plume.push([
        [x, y - w * 0.4, z - w],
        [x - 0.008, y, z],
        [x, y + w * 0.4, z + w],
      ]);
    }
    c.ribbon(plume, RED, [0, 0, 0], { thick: 0.006, backColor: DARK_RED, m: M.feather });
    // Ivory skull-and-crossbones emblem right on the front above the prow
    c.ball([0.026, 0.028, 0.016], CREAM, [0, 0.125, -0.152], { lon: 6, lat: 4, m: M.ivory });
    for (const s of [-1, 1]) {
      c.ball(0.0055, BLACK, [s * 0.0095, 0.129, -0.166], { lon: 4, lat: 3 });
      c.tubePath([[-0.034, 0.105 - s * 0.017, -0.152], [0.034, 0.105 + s * 0.017, -0.152]], 0.0052, CREAM, [0, 0, 0], { seg: 4, m: M.ivory });
    }
    return [{ geo: c.finish() }];
  },

  propeller_cap() {
    const c = new Craft();
    const panels = [RED, YELLOW, 0x2674d9, GREEN, ORANGE, 0x9b4dca];
    c.lathe([
      [-0.010, 0.154],
      [0.035, 0.155],
      [0.088, 0.136],
      [0.128, 0.092],
      [0.148, 0.038],
      [0.152, 0],
    ], RED, [0, 0, 0], {
      seg: 18, hardColor: true, m: M.cloth,
      colorFn: (_row, j) => panels[Math.floor(j / 3) % panels.length],
    });
    c.ring(0.154, 0.009, NAVY, [0, -0.006, 0], { seg: 14, tubeSeg: 4, m: M.cloth });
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
    c.lathe([
      [0.148, 0.020, GOLD, M.gold],
      [0.160, 0.010, GOLD, M.gold],
      [0.185, 0.009, GOLD, M.gold],
      [0.195, 0.018, RED, M.glossy],
      [0.210, 0, RED, M.glossy],
    ], GOLD, [0, 0, 0], { seg: 8, hardColor: true, m: M.gold });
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
    return [{ geo: c.finish() }];
  },

  traffic_cone() {
    const c = new Craft();
    const tilt = [0.06, 0.15, -0.09];
    c.lathe([
      [-0.010, 0.195],
      [0.010, 0.198],
      [0.022, 0.185],
      [0.024, 0.148],
    ], BLACK, [0, 0, 0], { seg: 16, power: 4.2, r: tilt, m: M.rubber });
    c.lathe([
      [0.020, 0.148, ORANGE, M.glossy],
      [0.090, 0.122, glow(0xe8eef2), M.glossy],
      [0.154, 0.097, ORANGE, M.glossy],
      [0.220, 0.073, glow(0xe8eef2), M.glossy],
      [0.272, 0.054, ORANGE, M.glossy],
      [0.335, 0.032, ORANGE, M.glossy],
      [0.342, 0.024, 0x99380b, M.plastic],
      [0.332, 0.018, 0x99380b, M.plastic],
    ], ORANGE, [0, 0, 0], { seg: 16, hardColor: true, r: tilt, m: M.glossy });
    return [{ geo: c.finish() }];
  },

  saucepan() {
    const c = new Craft();
    const tilt = [-0.07, 0.22, 0.08];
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
    c.tubePath([
      [0.148, 0.048, 0.0],
      [0.210, 0.058, 0.015],
      [0.305, 0.082, 0.038],
      [0.365, 0.096, 0.052],
    ], [[0.015, 0.011], [0.014, 0.010], [0.019, 0.013], [0.014, 0.010]], BROWN, [0, 0, 0], {
      seg: 7, r: tilt, m: M.wood,
      colorFn: (i) => (i === 0 ? DARK_METAL : BROWN),
    });
    for (const dz of [-0.018, 0.018]) {
      c.ball(0.008, STEEL, rotPt([0.154, 0.048, dz], tilt), { lon: 5, lat: 3, r: tilt, m: M.chrome });
    }
    c.tubePath([
      [-0.148, 0.052, -0.036],
      [-0.195, 0.062, -0.025],
      [-0.198, 0.064, 0.025],
      [-0.148, 0.052, 0.036],
    ], 0.007, STEEL, [0, 0, 0], { seg: 5, r: tilt, m: M.chrome });
    return [{ geo: c.finish() }];
  },

  party_hat() {
    const c = new Craft();
    const tilt = [-0.05, 0, -0.07];
    const palette = [0xff4d88, YELLOW, 0x36c2e8, 0x78d64b];
    const stripeCols = [0xff4d88, WHITE, 0x36c2e8, WHITE, YELLOW, 0x78d64b];
    // Tall glossy paper cone with crisp hard-edged stripes (duplicated vertices per band)
    c.lathe([
      [0.0, 0.144],
      [0.055, 0.120],
      [0.112, 0.095],
      [0.170, 0.070],
      [0.228, 0.045],
      [0.285, 0.020],
      [0.330, 0],
    ], 0xff4d88, [0, 0, 0], {
      seg: 16, hardColor: true, r: tilt, m: M.glossy,
      colorFn: (band) => stripeCols[band % stripeCols.length],
    });
    // Crisp raised colourful confetti spots on the white stripes
    for (const [yDot, rCone, count, colOff] of [[0.084, 0.109, 6, 0], [0.199, 0.059, 4, 2]]) {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + yDot * 4, sa = Math.sin(a), ca = Math.cos(a);
        const nr = 0.92, ny = 0.40, norm = [sa * nr, ny, ca * nr];
        const ux = ca, uz = -sa;
        const vx = -sa * ny, vy = nr, vz = -ca * ny;
        const cx = sa * (rCone + 0.003), cz = ca * (rCone + 0.003);
        const pts = [];
        for (let k = 0; k < 6; k++) {
          const t = (k / 6) * TAU, ct = Math.cos(t) * 0.015, st = Math.sin(t) * 0.015;
          pts.push([cx + ux * ct + vx * st, yDot + vy * st, cz + uz * ct + vz * st]);
        }
        c.poly(pts, norm, palette[(i + colOff) % palette.length], [0, 0, 0], { r: tilt, m: M.glossy });
      }
    }
    // Ruffled crepe-paper puff trim around the rim
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      c.ball([0.024, 0.020, 0.024], palette[i % palette.length], rotPt([Math.cos(a) * 0.144, 0.005, Math.sin(a) * 0.144], tilt), {
        lon: 5, lat: 3, r: tilt, m: M.cloth,
      });
    }
    c.ball(0.036, YELLOW, rotPt([0, 0.336, 0], tilt), { lon: 8, lat: 5, m: M.fur, bump: 0.18 });
    return [{ geo: c.finish() }];
  },

  halo() {
    const c = new Craft();
    // Sleek thin warm-gold metallic ring, 25% closer to the head (3D metallic shading, never pale/flat!)
    c.ring(0.145, 0.011, WARM_GOLD, [0, 0.142, 0.004], { seg: 24, tubeSeg: 7, r: [0.06, 0, -0.05], m: M.gold });
    // Four tiny warm-gold sparkles orbiting gently around the ring
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.45;
      const sx = Math.cos(a) * 0.172, sy = 0.152 + (i % 2 ? 0.014 : -0.010), sz = 0.004 + Math.sin(a) * 0.172;
      c.petal(0.014, 0.028, glow(0xffb420), [sx, sy - 0.014, sz], { r: [0, -a, 0], thick: 0.003 });
      c.petal(0.014, 0.028, glow(0xffb420), [sx, sy - 0.014, sz], { r: [0, -a + HALF_PI, 0], thick: 0.003 });
    }
    return [{ geo: c.finish() }];
  },

  bow_tie() {
    // Split into strap (canonical inner radius = 0.101) + upright bow at the front-lowest outer point of the ring.
    const strap = new Craft();
    strap.ring(0.108, 0.007, BLACK, [0, 0, 0], { seg: 16, tubeSeg: 4, m: M.cloth });

    const bow = new Craft();
    for (const s of [-1, 1]) {
      bow.loft([
        [0, 0, 0.010, 0.009, 0.015, 0],
        [0, 0, 0.044, 0.014, 0.034, 0],
        [0, 0, 0.084, 0.017, 0.048, 0],
        [0, 0, 0.108, 0.013, 0.042, 0],
        [0, 0, 0.116, 0.006, 0.020, 0],
      ], RED, [0, 0, 0], { seg: 10, capStart: true, capEnd: true, r: [0, s * HALF_PI, 0], m: M.cloth, wave: [0.14, 4] });
      bow.ball([0.0085, 0.0085, 0.004], WHITE, [s * 0.064, 0.015, -0.016], { lon: 4, lat: 3, m: M.cloth });
      bow.ball([0.0085, 0.0085, 0.004], WHITE, [s * 0.088, -0.014, -0.014], { lon: 4, lat: 3, m: M.cloth });
    }
    bow.loft([
      [0, -0.020, -0.002, 0.017, 0.013, HALF_PI],
      [0, 0, -0.005, 0.020, 0.016, HALF_PI],
      [0, 0.020, -0.002, 0.017, 0.013, HALF_PI],
    ], DARK_RED, [0, 0, 0], { seg: 10, capStart: true, capEnd: true, m: M.cloth });

    return [
      { geo: strap.finish(), name: 'strap' },
      { geo: bow.finish(), name: 'bow', pos: [0, 0, -0.122] },
    ];
  },

  winter_hat() {
    const c = new Craft();
    c.lathe([
      [-0.018, 0.156],
      [-0.005, 0.168],
      [0.042, 0.168],
      [0.058, 0.154],
    ], CREAM, [0, 0, 0], { seg: 20, m: M.cloth, wave: [0.045, 20] });
    c.loft([
      [0, 0.048, 0, 0.154, 0.158, HALF_PI],
      [0, 0.092, 0.006, 0.150, 0.154, HALF_PI],
      [0, 0.138, 0.016, 0.132, 0.136, HALF_PI - 0.1],
      [0, 0.180, 0.032, 0.096, 0.100, HALF_PI - 0.25],
      [0, 0.210, 0.046, 0.046, 0.048, HALF_PI - 0.35],
    ], NAVY, [0, 0, 0], {
      seg: 16, hardColor: true, m: M.cloth, wave: [0.025, 16],
      colorFn: (band, j) => (band === 1 ? (j % 2 === 0 ? RED : CREAM) : band === 2 ? NAVY : band === 3 ? CREAM : NAVY),
    });
    c.ball(0.052, RED, [0, 0.242, 0.056], { lon: 10, lat: 6, m: M.fur, bump: 0.18 });
    return [{ geo: c.finish() }];
  },

  viking_helmet() {
    const c = new Craft();
    c.lathe([
      [-0.010, 0.156],
      [0.035, 0.158],
      [0.095, 0.140],
      [0.140, 0.092],
      [0.162, 0.036],
      [0.166, 0],
    ], DARK_METAL, [0, 0, 0], { seg: 16, m: M.metal });
    c.ring(0.158, 0.014, BRASS, [0, 0.004, 0], { seg: 16, tubeSeg: 4, m: M.gold });
    c.tubePath([
      [0, 0.008, -0.162],
      [0, 0.098, -0.142],
      [0, 0.168, -0.045],
      [0, 0.172, 0.045],
      [0, 0.100, 0.142],
      [0, 0.008, 0.160],
    ], [0.016, 0.010], BRASS, [0, 0, 0], { seg: 4, m: M.gold });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.25;
      c.ball(0.009, GOLD, [Math.cos(a) * 0.168, 0.008, Math.sin(a) * 0.168], { lon: 4, lat: 3, m: M.gold });
    }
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
    return [{ geo: c.finish() }];
  },

  flower_crown() {
    const c = new Craft();
    c.ring(0.152, 0.016, 0x2e7d32, [0, 0.016, 0], { seg: 18, tubeSeg: 5, m: M.cloth, wave: [0.16, 9] });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.2;
      const ca = Math.cos(a), sa = Math.sin(a);
      c.petal(0.028, 0.056, i % 2 ? 0x3b8e3e : 0x55a846, [ca * 0.160, 0.016, sa * 0.160], {
        r: [0, -a + HALF_PI, (i % 2 ? 0.75 : -0.75)], m: M.cloth,
      });
    }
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
    return [{ geo: c.finish() }];
  },

  sleeping_cap() {
    const c = new Craft();
    // Soft ribbed white cuff
    c.ring(0.150, 0.026, WHITE, [0, 0.006, 0], { seg: 16, tubeSeg: 5, m: M.cloth, wave: [0.12, 16] });
    // Deep dreamy blue nightcap with crisp hard-edged white stripes (predominantly blue!)
    const stripes = [SLEEP_BLUE, SLEEP_BLUE, WHITE, SLEEP_BLUE, SLEEP_BLUE, WHITE, SLEEP_BLUE, SLEEP_BLUE];
    c.loft([
      [0, 0.012, 0, 0.148, 0.152, HALF_PI],
      [-0.004, 0.068, 0.008, 0.140, 0.144, HALF_PI + 0.05],
      [-0.022, 0.125, 0.022, 0.122, 0.126, HALF_PI + 0.22],
      [-0.062, 0.168, 0.044, 0.096, 0.100, HALF_PI + 0.55],
      [-0.125, 0.188, 0.072, 0.070, 0.074, HALF_PI + 1.05],
      [-0.188, 0.158, 0.096, 0.050, 0.052, HALF_PI + 1.55],
      [-0.226, 0.092, 0.106, 0.036, 0.038, HALF_PI + 1.98],
      [-0.236, 0.016, 0.100, 0.024, 0.024, HALF_PI + 2.25],
      [-0.226, -0.052, 0.088, 0.014, 0.014, HALF_PI + 2.45],
    ], SLEEP_BLUE, [0, 0, 0], {
      seg: 12, hardColor: true, m: M.cloth, wave: [0.04, 5, 0.5],
      colorFn: (band) => stripes[band] ?? SLEEP_BLUE,
    });
    c.ball(0.036, WHITE, [-0.220, -0.080, 0.084], { lon: 8, lat: 5, m: M.fur, bump: 0.16 });
    return [{ geo: c.finish() }];
  },

  ski_goggles() {
    const c = new Craft();
    const M_ = 4, N_ = 9;
    const visor = [], frameTop = [], frameBot = [];
    for (let i = 0; i < M_; i++) {
      const v = (i / (M_ - 1)) * 2 - 1;
      const row = [];
      for (let j = 0; j < N_; j++) {
        const u = (j / (N_ - 1)) * 2 - 1;
        const a = u * 0.72;
        const x = Math.sin(a) * 0.145;
        const z = 0.118 - Math.cos(a) * 0.142;
        const notch = v < 0 ? Math.max(0, 1 - Math.abs(u) * 3.5) * 0.016 : 0;
        const y = v * 0.038 + notch;
        row.push([x, y, z]);
        if (i === M_ - 1) frameTop.push([x, y + 0.008, z + 0.006]);
        if (i === 0) frameBot.push([x, y - 0.008, z + 0.006]);
      }
      visor.push(row);
    }
    c.ribbon(visor, 0x162438, [0, 0, 0], { thick: 0.008, backColor: BLACK, m: G.glass });
    c.tubePath(frameTop, 0.011, ORANGE, [0, 0, 0], { seg: 5, m: M.rubber });
    c.tubePath(frameBot, 0.010, ORANGE, [0, 0, 0], { seg: 5, m: M.rubber });
    for (const s of [-1, 1]) {
      const j = s > 0 ? N_ - 1 : 0;
      c.tubePath([frameBot[j], [frameBot[j][0] * 1.02, 0, frameBot[j][2] + 0.006], frameTop[j]], 0.011, BLACK, [0, 0, 0], { seg: 5, m: M.rubber });
      c.box([0.014, 0.032, 0.022], BLACK, [s * 0.106, 0, 0.025], { m: M.plastic });
    }
    const strap = [[], []];
    for (let j = 0; j < 11; j++) {
      const a = -2.32 + (j / 10) * 4.64;
      const x = Math.sin(a) * 0.145;
      const z = 0.125 + Math.cos(a) * 0.140;
      strap[0].push([x, -0.015, z]);
      strap[1].push([x, 0.015, z]);
    }
    c.ribbon(strap, NAVY, [0, 0, 0], {
      thick: 0.007, backColor: BLACK, hardColor: true, m: M.cloth,
      colorFn: (_r, j) => (j % 2 === 0 ? NAVY : ORANGE),
    });
    return [{ geo: c.finish() }];
  },

  bell_collar() {
    // Split into collar band (canonical middle-line radius = 0.115: inner 0.105, outer 0.125) + upright hanging bell
    const collar = new Craft();
    collar.lathe([
      [-0.018, 0.105],
      [-0.014, 0.125],
      [0.014, 0.125],
      [0.018, 0.105],
    ], RED, [0, 0, 0], { seg: 18, m: M.leather });
    collar.box([0.012, 0.036, 0.030], GOLD, [0.126, 0, 0], { m: M.gold });

    const bell = new Craft();
    bell.ring(0.015, 0.0045, GOLD, [0, -0.008, 0], { xy: true, seg: 10, tubeSeg: 4, m: M.gold });
    bell.lathe([
      [-0.086, 0.042],
      [-0.079, 0.046],
      [-0.064, 0.036],
      [-0.038, 0.028],
      [-0.024, 0.013],
      [-0.020, 0],
    ], GOLD, [0, 0, -0.006], { seg: 14, m: M.gold });
    bell.ball(0.013, BRASS, [0, -0.088, -0.006], { lon: 6, lat: 4, m: M.gold });

    return [
      { geo: collar.finish(), name: 'collar' },
      { geo: bell.finish(), name: 'bell', pos: [0, -0.012, -0.125] },
    ];
  },

  cape() {
    const c = new Craft();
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
      thick: 0.014, backColor: DARK_RED, hardColor: true, m: M.cloth,
      colorFn: (band, _j, back) => (band === M_ - 2 ? GOLD : back ? DARK_RED : RED),
    });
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
      thick: 0.011, backColor: DARK_RED, hardColor: true, m: M.cloth,
      colorFn: (band, _j, back) => (band === 1 ? GOLD : back ? DARK_RED : RED),
    });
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
    return [{ geo: c.finish() }];
  },

  monocle() {
    // 3 meshes (at most 3 draw calls): eye rim+chain (bodyMaterial), glass pane (lensMaterial), moustache (bodyMaterial, own per-species fit!)
    const rim = new Craft();
    rim.ring(0.036, 0.0055, GOLD, [0.060, 0, -0.010], { xy: true, seg: 16, tubeSeg: 5, m: M.gold });
    rim.tubePath([
      [0.096, 0.002, -0.010],
      [0.114, -0.028, 0.012],
      [0.126, -0.048, 0.048],
      [0.130, -0.034, 0.088],
      [0.126, -0.006, 0.118],
    ], 0.0032, GOLD, [0, 0, 0], { seg: 4, m: M.gold });

    const pane = new THREE.CircleGeometry(0.034, 14);
    pane.translate(0.060, 0, -0.010);
    pane.computeBoundingBox();
    pane.computeBoundingSphere();

    // Curled handlebar moustache centred at its own origin [0, 0, 0] for exact nose/mouth placement per species
    const stache = new Craft();
    stache.ball([0.016, 0.013, 0.013], BROWN, [0, 0, 0], { lon: 6, lat: 4, m: M.fur });
    for (const s of [-1, 1]) {
      stache.tubePath([
        [0, 0, 0],
        [s * 0.034, 0.002, -0.002],
        [s * 0.068, -0.008, 0.006],
        [s * 0.098, -0.010, 0.018],
        [s * 0.118, 0.008, 0.028],
        [s * 0.112, 0.028, 0.030],
      ], [0.015, 0.016, 0.014, 0.011, 0.007, 0.003], BROWN, [0, 0, 0], { seg: 6, m: M.fur });
    }
    return [
      { geo: rim.finish(), name: 'rim' },
      { geo: pane, name: 'lens', glass: true },
      { geo: stache.finish(), name: 'moustache', pos: [0, -0.072, -0.012] },
    ];
  },
};

const getParts = memo((id) => GEOMETRIES[id]());

function buildCosmetic(id, materials) {
  const parts = getParts(id);
  const bodyMat = resolveBodyMaterial(materials);
  const glassMat = materials?.lensMaterial ?? materials?.glassMaterial ?? lensMaterial;
  const group = new THREE.Group();
  group.name = `cosmetic:${id}`;
  for (const part of parts) {
    const mesh = attachLodHooks(new THREE.Mesh(part.geo, part.glass ? glassMat : bodyMat), !part.glass);
    if (part.name) mesh.name = part.name;
    if (part.pos) mesh.position.set(part.pos[0], part.pos[1], part.pos[2]);
    group.add(mesh);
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
 * Baked animal bandanas from animals.js (in neck-bone local coordinates: pos - BUILD[s].neck).
 * Every animal neck item derives its ring directly from these so inner radius stays ~4 % wider than bandana outer radius.
 */
const BANDANA = {
  duck:   { pos: [0,  0.050, -0.012], r: 0.106, h: 0.034, tilt:  0.10 },
  rabbit: { pos: [0, -0.005,  0.015], r: 0.108, h: 0.034, tilt: -0.50 },
  wolf:   { pos: [0,  0.030, -0.015], r: 0.212, h: 0.065, tilt: -0.75 },
  boar:   { pos: [0,  0.040, -0.010], r: 0.325, h: 0.085, tilt: -1.15 },
  bear:   { pos: [0,  0.040, -0.020], r: 0.400, h: 0.120, tilt: -0.85 },
};

/**
 * Computes ring transform from the species' baked bandana so the tube middle line equals bandana outer radius
 * (inner half sunk into fur, outer half visible) and the lower edge directly touches the bandana's head-side edge.
 */
function animalNeckFit(species) {
  const b = BANDANA[species];
  const rOut = b.r + b.h * 0.3;                 // bandana outer torus radius (= target middle line of ring tube)
  const sXZ = rOut / 0.115;                     // canonical middle-line radius of scarf and bell_collar is 0.115
  const sY = Math.min(sXZ, b.h / 0.036);        // proportional height along neck axis
  const ct = Math.cos(b.tilt), st = Math.sin(b.tilt);
  const topEdge = b.h * 0.62;                   // bandana head-side edge along neck +Y
  const posAt = (shift) => [b.pos[0], b.pos[1] + shift * ct, b.pos[2] + shift * st];
  const frontAt = (localRadius, shift) => {
    const r = localRadius * sXZ;
    return [b.pos[0], b.pos[1] + shift * ct + r * st, b.pos[2] + shift * st - r * ct];
  };
  return {
    pos: posAt(topEdge + 0.014 * sY),
    rot: [b.tilt, 0, 0],
    scale: [sXZ, sY, sXZ],
    shiftFor: (id) => topEdge + (id === 'scarf' ? 0.024 : 0.014) * sY,
    posAt,
    frontAt,
    // Front outer surface of the bandana itself (for bow_tie without strap)
    bandanaFront: [b.pos[0], b.pos[1] + rOut * st, b.pos[2] - rOut * ct],
  };
}

/**
 * Local transform { pos, rot, scale } relative to the target bone for each species.
 * Hunter head rim sits on the forehead just above the eyebrows (y = 0.245) now that baked HATS hide on bone 'hat'.
 */
const FIT = {
  head: {
    hunter: { pos: [0, 0.245, 0.008],  rot: [0, 0, 0],     scale: [1.04, 1.04, 1.04] },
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
    hunter: {
      pos: [0, 0.505, 0.004], rot: [0, 0, 0], scale: [1.10, 1.10, 1.10],
      shiftFor: () => 0,
      posAt: () => [0, 0.505, 0.004],
      frontAt: (localRadius) => [0, 0.505, 0.004 - localRadius * 1.10],
      bandanaFront: [0, 0.505, -0.124],
    },
    duck:   animalNeckFit('duck'),
    rabbit: animalNeckFit('rabbit'),
    wolf:   animalNeckFit('wolf'),
    boar:   animalNeckFit('boar'),
    bear:   animalNeckFit('bear'),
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

/** Small adjustments where anatomy differs from a generic cap (hunter's taller bare crown, kept hat under halo, deeper skull). */
const ITEM_TWEAK = {
  head_duck:   { hunter: { pos: [0, 0.055, 0] } },
  halo:        { hunter: { pos: [0, 0.052, 0] } },
  ski_goggles: { hunter: { scale: [1.06, 1.04, 1.22] } },
};

/** Moustache placement directly under the nose / over the mouth in head-bone local coordinates (duck: unbroken over top of bill under nostrils). */
const MOUSTACHE_FIT = {
  hunter: { pos: [0, 0.108, -0.188], rot: [0, 0, 0],    scale: 0.92 },
  duck:   { pos: [0, 0.041, -0.182], rot: [0.22, 0, 0], scale: 0.62 },
  rabbit: { pos: [0, -0.012, -0.166], rot: [0, 0, 0],   scale: 0.78 },
  wolf:   { pos: [0, -0.028, -0.332], rot: [0, 0, 0],   scale: 1.05 },
  boar:   { pos: [0, -0.170, -0.415], rot: [0, 0, 0],   scale: 1.45 },
  bear:   { pos: [0, -0.098, -0.485], rot: [0, 0, 0],   scale: 1.75 },
};

/** Uniform scale for gravity-hanging / upright front neck attachments (zero shear). */
const BOW_SCALE   = { hunter: 1.05, duck: 0.85, rabbit: 0.85, wolf: 1.15, boar: 1.45, bear: 1.90 };
const BELL_SCALE  = { duck: 0.95, rabbit: 0.95, wolf: 1.45, boar: 1.85, bear: 2.35 };
const TAIL_SCALE  = { hunter: 1.15, duck: 0.95, rabbit: 0.90, wolf: 1.45, boar: 1.45, bear: 2.10 };

/** Beer-helmet straw vertical drop scale (pivoted at can top) to reach each species' mouth corners outside the eyes. */
const STRAW_SCALE_Y = { hunter: 1.00, duck: 1.08, rabbit: 1.28, wolf: 1.20, boar: 1.40, bear: 1.32 };

function applyFit(obj, fit, dp = [0, 0, 0], ms = [1, 1, 1]) {
  obj.position.set(fit.pos[0] + dp[0], fit.pos[1] + dp[1], fit.pos[2] + dp[2]);
  obj.rotation.set(fit.rot[0], fit.rot[1], fit.rot[2]);
  obj.scale.set(fit.scale[0] * ms[0], fit.scale[1] * ms[1], fit.scale[2] * ms[2]);
}

function positionParts(group, id, kind, fit) {
  const tweak = ITEM_TWEAK[id]?.[kind];
  const dp = tweak?.pos ?? [0, 0, 0], ms = tweak?.scale ?? [1, 1, 1];

  if (id === 'monocle') {
    for (const child of group.children) {
      if (child.name === 'moustache') {
        const mf = MOUSTACHE_FIT[kind];
        child.position.set(mf.pos[0], mf.pos[1], mf.pos[2]);
        child.rotation.set(mf.rot[0], mf.rot[1], mf.rot[2]);
        child.scale.setScalar(mf.scale);
      } else {
        applyFit(child, fit, dp, ms);
      }
    }
    return;
  }

  // Neck items keep group at identity so rings can scale non-uniformly (sXZ vs sY) while bow/bell/tail stay upright without shear
  if (id === 'bow_tie' || id === 'scarf' || id === 'bell_collar') {
    const shift = fit.shiftFor(id);
    const ringPos = fit.posAt(shift);
    const frontR = id === 'scarf' ? 0.137 : 0.125;
    const fp = id === 'bow_tie' ? fit.bandanaFront : fit.frontAt(frontR, shift);
    for (const child of group.children) {
      if (child.name === 'strap' && kind !== 'hunter') {
        // Animals already wear the baked bandana: hide the strap completely
        child.visible = false;
        child.position.set(fp[0], fp[1], fp[2]);
        child.scale.setScalar(1e-4);
      } else if (child.name === 'bow') {
        const bs = BOW_SCALE[kind] ?? 1;
        child.position.set(fp[0], fp[1], fp[2] - 0.011 * bs);
        child.rotation.set(0, 0, 0);
        child.scale.setScalar(bs);
      } else if (child.name === 'tail') {
        const ts = TAIL_SCALE[kind] ?? 1;
        child.position.set(fp[0], fp[1], fp[2] - 0.006 * ts);
        child.rotation.set(0, 0, 0);
        child.scale.setScalar(ts);
      } else if (child.name === 'bell') {
        const bs = BELL_SCALE[kind] ?? 1;
        child.position.set(fp[0], fp[1], fp[2] - 0.008 * bs);
        child.rotation.set(0, 0, 0);
        child.scale.setScalar(bs);
      } else {
        child.visible = true;
        child.position.set(ringPos[0], ringPos[1], ringPos[2]);
        child.rotation.set(fit.rot[0], fit.rot[1], fit.rot[2]);
        child.scale.set(fit.scale[0], fit.scale[1], fit.scale[2]);
      }
    }
    return;
  }

  applyFit(group, fit, dp, ms);
  if (id === 'beer_helmet') {
    const straws = group.getObjectByName('straws');
    if (straws) straws.scale.set(1, STRAW_SCALE_Y[kind] ?? 1, 1);
  }
}

// ---- Attachment, baked hunter bone toggling & zero-leak lifecycle tracking --------------------------------------

const attached = new WeakMap(); // actor -> Map<slot, { id, group, dispose }>
const wrapped = new WeakSet();  // actors whose dispose() already clears cosmetics

/** Hides hunter's baked hat (except for halo), glasses, and neckwear while a cosmetic occupies that slot. */
function syncHunterBaked(actor, slots) {
  const { hat, glasses, neckwear } = actor.bones;
  if (hat) {
    const head = slots?.get('head');
    setShown(hat, !head || head.id === 'halo');
  }
  if (glasses) setShown(glasses, !slots?.has('eyes'));
  if (neckwear) setShown(neckwear, !slots?.has('neck'));
}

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
    syncHunterBaked(actor, null);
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
  positionParts(group, id, kind, fit);
  bone.add(group);

  let alive = true;
  const entry = {
    id,
    group,
    dispose() {
      if (!alive) return;
      alive = false;
      group.removeFromParent();
      if (slots.get(item.slot) === entry) slots.delete(item.slot);
      if (slots.size === 0 && attached.get(actor) === slots) attached.delete(actor);
      syncHunterBaked(actor, attached.get(actor));
    },
  };
  slots.set(item.slot, entry);
  syncHunterBaked(actor, slots);
  return entry;
}
