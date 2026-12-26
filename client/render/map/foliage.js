// Instanced trees (with lush leaf clusters, sunlit tips and subsurface translucency), layered wind-swept grass, ferns, and rocks.
import * as THREE from 'three';
import { rng } from '../../../shared/rng.js';
import { lin, mix, shade } from './mesh.js';
import { CELL, SNOWY, leafAtlas } from './textures.js';
import { patchHeightFog } from './fog.js';
import { lookOf } from './looks.js';
import { rubble } from './rocks.js';
import { roofRaster } from './props.js';
import { groundCover } from './litter.js';
import { createGrass, createInstances, plantLods } from './instances.js';

const SOLID = [CELL.solid, CELL.solid, CELL.solid, CELL.solid];
const WHITE = 0xf4f8ff;

/**
 * Leaf card facing outwards from a crown centre with upward-biased spherical normals
 * so canopies shade smoothly like painterly stylized foliage instead of dark noisy confetti.
 */
function card(m, p, center, size, cell, color, r) {
  const n = new THREE.Vector3(p[0] - center[0], p[1] - center[1], p[2] - center[2]).normalize();
  const f = n.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.85)).normalize();
  const u = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).cross(f).normalize();
  const v = f.clone().cross(u), h = size / 2;
  const at = (a, b) => [p[0] + (u.x * a + v.x * b) * h, p[1] + (u.y * a + v.y * b) * h, p[2] + (u.z * a + v.z * b) * h];
  // Smooth upward-biased normal keeps upper canopy bright and undersides softly shaded
  const nn = new THREE.Vector3(n.x * 0.72, n.y * 0.65 + 0.52, n.z * 0.72).normalize();
  const na = [nn.x, nn.y, nn.z];
  m.poly('leaf', [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], [[cell[0], cell[1]], [cell[2], cell[1]], [cell[2], cell[3]], [cell[0], cell[3]]], color, [na, na, na, na]);
}

function cluster(m, r, [x, y, z], rad, sy, count, size, cell, low, high, core) {
  // Soft inner foliage core keeps silhouettes cohesive without looking black inside
  if (core) m.ball('leaf', x, y, z, rad * 0.68, core, sy, 8);
  for (let i = 0; i < count; i++) {
    const t = Math.acos(1 - 2 * ((i + 0.5) / count)), a = i * 2.39996 + r() * 0.45, d = rad * (0.72 + r() * 0.34);
    const py = Math.cos(t);
    const p = [x + Math.sin(t) * Math.cos(a) * d, y + py * d * sy, z + Math.sin(t) * Math.sin(a) * d];
    // Stronger sunlit crown gradient: luminous warm-lit top tips, rich emerald mid, soft cool shade underneath
    const topK = Math.min(1, Math.max(0, 0.52 + py * 0.6 + (r() - 0.45) * 0.28));
    card(m, p, [x, y - rad * 0.35, z], size * (0.85 + r() * 0.42), cell, mix(low, high, topK), r);
  }
}

/** Curved blade of quads: fern fronds, palm leaves, big tropical leaves. */
function frond(m, base, a, len, width, rise, droop, cell, c0, c1, segs = 4) {
  if (m.lean) { // distant: fewer and wider ones with fewer joints
    m.fronds = (m.fronds ?? 0) + 1;
    if (m.fronds % (m.lean + 1)) return;
    segs = m.lean === 1 ? 3 : 2; width *= 1.45;
  }
  m.strip = true;
  const dx = Math.cos(a), dz = Math.sin(a), P = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    P.push([base[0] + dx * len * t, base[1] + rise * t - droop * t * t, base[2] + dz * len * t]);
  }
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs, solid = cell === CELL.solid;
    const w0 = width * (solid ? Math.sin(Math.PI * (0.12 + t0 * 0.86)) : 1);
    const w1 = width * (solid ? Math.sin(Math.PI * (0.12 + t1 * 0.88)) : 1);
    const q = (p, s, w) => [p[0] - dz * s * w, p[1], p[2] + dx * s * w];
    const v0 = cell[1] + (cell[3] - cell[1]) * t0, v1 = cell[1] + (cell[3] - cell[1]) * t1;
    const A = mix(c0, c1, t0), B = mix(c0, c1, t1), n = [dx * 0.22, 0.96, dz * 0.22], N = [n, n, n, n];
    m.poly('leaf', [q(P[i], -1, w0), q(P[i], 1, w0), q(P[i + 1], 1, w1), q(P[i + 1], -1, w1)], [[cell[0], v0], [cell[2], v0], [cell[2], v1], [cell[0], v1]], [A, A, B, B], N);
  }
  m.strip = false;
}

/** Fir bough from the trunk outwards, folded along its stem so that it is seen from the side too. */
function bough(m, r, y, a, len, width, slope, c, frost) {
  if (m.lean) { m.boughs = (m.boughs ?? 0) + 1; if (m.boughs % (m.lean + 1)) return; width *= m.lean === 1 ? 1.5 : 2; }
  m.strip = true;
  const dx = Math.cos(a), dz = -Math.sin(a), w = width / 2, U = CELL.bough, um = (U[0] + U[2]) / 2, segs = m.lean === 2 ? 1 : 2, dark = shade(c, 0.62), tip = mix(c, WHITE, frost), snow = mix(c, WHITE, Math.min(0.92, frost + 0.3));
  const at = (t, s) => { const d = len * t, drop = slope * len * (t * 0.75 + t * t * 0.45), fold = s ? 0.42 * w : 0; return [dx * d - dz * s * w, y - drop - fold, dz * d + dx * s * w]; };
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs, v0 = U[1] + (U[3] - U[1]) * t0, v1 = U[1] + (U[3] - U[1]) * t1, A = mix(dark, tip, t0), B = mix(dark, tip, t1), Am = mix(dark, snow, t0), Bm = mix(dark, snow, t1);
    for (const s of [-1, 1]) { const N = [dx * 0.45 - dz * s * 0.4, 0.8, dz * 0.45 + dx * s * 0.4]; m.poly('leaf', [at(t0, s), at(t0, 0), at(t1, 0), at(t1, s)], [[s < 0 ? U[0] : U[2], v0], [um, v0], [um, v1], [s < 0 ? U[0] : U[2], v1]], [A, Am, Bm, B], [N, N, N, N]); }
  }
  m.strip = false;
}
function blades(m, r, n, h, w, lean, c0, c1) {
  if (m.lean) { n = Math.ceil(n / (m.lean + 1.4)); w *= 1 + m.lean * 0.75; }
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = r() * 0.36, x = Math.cos(a) * d, z = Math.sin(a) * d, b = r() * 6.28;
    const H = h * (0.62 + r() * 0.55), l = lean * (0.45 + r()), px = Math.cos(b) * w, pz = Math.sin(b) * w;
    m.poly('leaf', [[x - px, 0, z - pz], [x + px, 0, z + pz], [x + Math.cos(a) * l, H, z + Math.sin(a) * l]], SOLID, [lin(c0), lin(c0), lin(c1)], [[0, 1, 0], [0, 1, 0], [0, 1, 0]]);
  }
}
const tube = (m, a, b, r0, r1, seg, c, c2) => m.tube('leaf', a, b, r0, r1, seg, c, { caps: false, color2: c2 ?? c });

const BUILD = {
fir(m, r) {
    tube(m, [0, 0, 0], [0, 6.2, 0], 0.2, 0.05, 7, 0x563f30, 0x6b523e);
    const rows = 10, green = (i) => shade(0x2f6a48, 0.8 + i * 0.045);
    for (let i = 0; i < rows; i++) {
      // Rows of boughs that hang down and carry snow at their tips; a dark cone keeps the tree closed
      const t = i / (rows - 1), y = 1.15 + 5.35 * t ** 0.94, R = 2.15 * (1 - t) ** 0.86 + 0.2, n = Math.max(5, Math.round(10 - t * 5)), a0 = i * 1.9 + r();
      if (i % 2 === 0) {
        const k = m.lean ? 6 : 9, h = 1.7 - t * 0.5, U = CELL.bough, ring = (j, q, d) => { const a = (j / k) * 6.283; return [Math.cos(a) * q, y - d, -Math.sin(a) * q]; };
        if (m.lean) { const q = R * 0.62, c = shade(0x24513a, 0.5 + t * 0.2), w = shade(0x2a5a42, 0.7 + t * 0.3); for (let j = 0; j < k; j++) m.poly('leaf', [ring(j, q, 0.42), ring(j + 1, q, 0.42), [0, y + h, 0]], SOLID, [c, c, w]); }
        else { // from near: a slim core and around it two skirts of hanging twigs, so that one looks into needles and not at a cone
          const c = shade(0x1c3f2e, 0.42), w = shade(0x234a37, 0.6); for (let j = 0; j < k; j++) m.poly('leaf', [ring(j, R * 0.3, 0.3), ring(j + 1, R * 0.3, 0.3), [0, y + h, 0]], SOLID, [c, c, w]);
          m.strip = true;
          for (const [q, up, down, g] of [[0.6, 0.62, 0.62, 0.62], [0.78, 0.34, 0.95, 0.86]]) for (let j = 0; j < k; j++) {
            const e = j + r() * 0.3, A = shade(0x23523a, g * (0.62 + r() * 0.2)), B = mix(shade(0x3a7a54, g * (0.95 + r() * 0.35)), WHITE, 0.05 + r() * 0.16), P = [ring(e, R * q * 0.45, -up), ring(e + 1.25, R * q * 0.45, -up), ring(e + 1.25, R * q, down * (0.7 + r() * 0.3)), ring(e, R * q, down * (0.7 + r() * 0.3))], a = ((e + 0.6) / k) * 6.283, N = [Math.cos(a) * 0.75, 0.62, -Math.sin(a) * 0.75];
            m.poly('leaf', P, [[U[0], U[1]], [U[2], U[1]], [U[2], U[3]], [U[0], U[3]]], [A, A, B, B], [N, N, N, N]);
          }
          m.strip = false;
        }
      }
      for (let j = 0; j < n; j++) bough(m, r, y + (r() - 0.5) * 0.24, a0 + ((j + (r() - 0.5) * 0.5) / n) * 6.283, R * (0.86 + r() * 0.26), 0.62 + R * 0.2, 0.34 + r() * 0.2, green(i), 0.35 + r() * 0.4);
    }
    // Between them shorter green ones without snow, only seen from near
    if (!m.lean) for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9, y = 0.9 + 5.1 * t ** 0.94, R = (2.15 * (1 - t) ** 0.86 + 0.2) * 0.86, n = Math.max(5, Math.round(9 - t * 4)), a0 = i * 2.3 + r(); for (let j = 0; j < n; j++) bough(m, r, y + (r() - 0.5) * 0.3, a0 + ((j + (r() - 0.5) * 0.6) / n) * 6.283, R * (0.85 + r() * 0.25), 0.75 + R * 0.24, 0.62 + r() * 0.3, shade(0x2c6344, 0.75 + t * 0.4 + r() * 0.15), 0.02); }
    for (let j = 0; j < 4; j++) bough(m, r, 6.5, j * 1.571, 0.34, 0.3, 1.1, green(9), 0.6);
    tube(m, [0, 6.1, 0], [0, 7.25, 0], 0.06, 0.012, 5, 0x3a6f50, WHITE);
  },
  bare(m, r) {
    const limb = (p, d, len, rad, depth) => {
      const q = [p[0] + d[0] * len, p[1] + d[1] * len, p[2] + d[2] * len];
      tube(m, p, q, rad, rad * 0.66, depth > 1 ? 6 : 4, depth > 2 ? 0x54433a : 0x6b584c, depth > 1 ? 0x6b584c : 0xc4c0c2);
      if (!depth) return;
      const n = depth > 2 ? 4 : 3;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.28 + r() * 1.2, s = 0.55 + r() * 0.35;
        const e = new THREE.Vector3(d[0] + Math.cos(a) * s, d[1] * 0.8 + 0.25 + r() * 0.2, d[2] + Math.sin(a) * s).normalize();
        limb(q, [e.x, e.y, e.z], len * (0.62 + r() * 0.14), rad * 0.6, depth - 1);
      }
    };
    limb([0, 0, 0], [0, 1, 0], 2.3, 0.2, 3);
    for (let i = 0; i < 18; i++) {
      const a = r() * 6.28, d = 0.8 + r() * 1.25;
      card(m, [Math.cos(a) * d, 4.3 + r() * 1.6, Math.sin(a) * d], [0, 3.6, 0], 1.85, CELL.twig, mix(0x7e6e62, WHITE, 0.35 + r() * 0.42), r);
    }
  },
  kapok(m, r) {
    const C = 0x7d6648, D = 0x5c4a34;
    tube(m, [0, 0, 0], [0, 6, 0], 0.64, 0.56, 10, D, C);
    tube(m, [0, 6, 0], [0.2, 11.4, 0.1], 0.56, 0.36, 9, C, 0x8c7552);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257 + r() * 0.5, x = Math.cos(a), z = Math.sin(a), px = -z * 0.09, pz = x * 0.09;
      for (const s of [1, -1]) m.poly('leaf', s > 0
        ? [[x * 0.5 + px, 0, z * 0.5 + pz], [x * 0.94 + px, 0, z * 0.94 + pz], [x * 0.55 + px, 2.2, z * 0.55 + pz]]
        : [[x * 0.94 - px, 0, z * 0.94 - pz], [x * 0.5 - px, 0, z * 0.5 - pz], [x * 0.55 - px, 2.2, z * 0.55 - pz]], SOLID, [lin(D), lin(D), lin(C)]);
    }
    const tops = [[0.2, 13.1, 0.1, 3.25]];
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + r(), d = 2.8 + r() * 1.1, y = 10.6 + r() * 2;
      tops.push([Math.cos(a) * d, y, Math.sin(a) * d, 2.45 + r() * 0.6]);
      tube(m, [0, 7.6 + r(), 0], [Math.cos(a) * d, y - 0.4, Math.sin(a) * d], 0.24, 0.12, 5, C);
    }
    // Brighter sunlit tips (0xc0db62) and rich emerald interiors (0x3e7434) instead of muddy dark black!
    for (const [x, y, z, R] of tops) cluster(m, r, [x, y, z], R, 0.62, 42, 2.45, CELL.leaf, 0x3b6e32, 0xc2dd64, 0x427536);
    // Hanging lianas
    for (let i = 0; i < 5; i++) {
      const a = r() * 6.28, d = 1.4 + r() * 2.2, x = Math.cos(a) * d, z = Math.sin(a) * d;
      tube(m, [x, 10.5, z], [x * 1.05, 4 + r() * 3.5, z * 1.05], 0.035, 0.03, 3, 0x5c7c34);
    }
  },
  palm(m, r) {
    let p = [0, 0, 0];
    for (let i = 0; i < 7; i++) {
      const q = [Math.sin(i * 0.5) * 0.06, i + 1.05, Math.cos(i * 0.4) * 0.06 - 0.06];
      tube(m, p, q, 0.25 - i * 0.01, 0.2 - i * 0.008, 7, i % 2 ? 0x8a7350 : 0x7a6444, 0x9b855e);
      p = q;
    }
    for (let i = 0; i < 12; i++) frond(m, p, i * 0.523 + r() * 0.28, 3.2 + r() * 0.7, 0.66, 1.55 - (i % 3) * 0.48, 2.55 + (i % 3) * 0.38, CELL.fern, 0x457c34, 0xbcd862, 5);
    for (let i = 0; i < 4; i++) m.ball('leaf', Math.cos(i * 1.6) * 0.22, p[1] - 0.2, Math.sin(i * 1.6) * 0.22, 0.16, 0x7b5a2e, 1, 5);
  },
  bush(m, r) { cluster(m, r, [0, 0.62, 0], 0.82, 0.8, 22, 1.02, CELL.leaf, 0x3b6932, 0xa2c858); },
  snowBush(m, r) {
    for (const [x, z, s] of [[0, 0, 0.75], [0.6, 0.25, 0.52], [-0.5, 0.35, 0.5]]) cluster(m, r, [x, s * 0.75, z], s, 0.85, 18, 1.0, CELL.twig, 0x4f6448, WHITE);
    cluster(m, r, [0, 0.45, 0], 0.6, 0.8, 12, 0.88, CELL.leaf, 0x36593e, 0x9eb29a);
  },
  hedge(m, r) {
    cluster(m, r, [0, 0.62, 0], 0.72, 0.85, 30, 0.82, CELL.leaf, 0x2b5438, 0x62965c, 0x2a4e36);
    for (let i = 0; i < 8; i++) card(m, [(r() - 0.5) * 1.1, 1.18 + r() * 0.12, (r() - 0.5) * 1.1], [0, -1, 0], 0.65, CELL.leaf, lin(WHITE), r);
  },
  crown(m, r) { cluster(m, r, [0, 0, 0], 1, 0.72, 30, 1.25, CELL.leaf, 0x3b6e32, 0xb4d25c, 0x427536); },
  clump(m, r) { cluster(m, r, [0, 0, 0], 0.4, 0.9, 13, 0.8, CELL.leaf, 0x4f6f36, 0x9dbb5c); },
  ivy(m, r) { for (let i = 0; i < 11; i++) { const x = (r() - 0.5) * 0.75, y = (r() - 0.5) * 0.75, s = 0.24 + r() * 0.12, z = 0.03 + r() * 0.12, a = r() * 6.28, u = Math.cos(a) * s, v = Math.sin(a) * s, n = [(r() - 0.5) * 0.7, 0.35 + r() * 0.3, 0.85], L = CELL.leaf, c = mix(0x3e4e34, 0x74824c, r()); m.poly('leaf', [[x - u + v, y - v - u, z], [x + u + v, y + v - u, z + 0.05], [x + u - v, y + v + u, z + 0.09], [x - u - v, y - v + u, z + 0.02]], [[L[0], L[1]], [L[2], L[1]], [L[2], L[3]], [L[0], L[3]]], c, [n, n, n, n]); } },
  fern(m, r) { for (let i = 0; i < 10; i++) frond(m, [0, 0.08, 0], i * 0.628 + r() * 0.28, 1.1 + r() * 0.48, 0.34, 1.08 + r() * 0.32, 0.92 + r() * 0.28, CELL.fern, 0x3b6e30, 0xb8da62, 3); },
  bigleaf(m, r) { for (let i = 0; i < 8; i++) { const a = i * 0.785 + r() * 0.4, k = i % 2 ? 0.78 : 1.12; tube(m, [0, 0, 0], [Math.cos(a) * 0.3 * k, 0.75 * k, Math.sin(a) * 0.3 * k], 0.03, 0.02, 3, 0x5c8038); frond(m, [Math.cos(a) * 0.3 * k, 0.75 * k, Math.sin(a) * 0.3 * k], a, 0.98, 0.29, 0.62, 0.85, CELL.solid, 0x377a3c, 0xa2cf58, 4); } },
  jungleBush(m, r) { for (const [x, y, z, s] of [[0, 0.72, 0, 0.84], [0.6, 0.5, 0.3, 0.58], [-0.45, 0.45, 0.45, 0.52]]) cluster(m, r, [x, y, z], s, 0.85, 16, 1.02, CELL.leaf, 0x346630, 0xb2d456); },
  grass(m, r) { blades(m, r, 10, 0.58, 0.044, 0.24, 0x4d7632, 0xb8cf66); },
  tallGrass(m, r) { blades(m, r, 7, 1.05, 0.038, 0.38, 0x456b2e, 0xd4dc74); },
  reed(m, r) { blades(m, r, 14, 1.7, 0.035, 0.3, 0x5d7436, 0xc2b76a); if (!m.lean) for (let i = 0; i < 3; i++) { const x = (r() - 0.5) * 0.4, z = (r() - 0.5) * 0.4; tube(m, [x, 0, z], [x, 1.6, z], 0.015, 0.015, 3, 0x7a8a45); tube(m, [x, 1.4, z], [x, 1.75, z], 0.05, 0.05, 5, 0x6b452a); } },
  dryGrass(m, r) { blades(m, r, 11, 0.58, 0.024, 0.24, 0x8f7d58, 0xe0cea0); },
};
const GRASSY = new Set(['grass', 'tallGrass', 'reed', 'dryGrass']);
const LOW = new Set(['grass', 'tallGrass', 'reed', 'dryGrass', 'bush', 'snowBush', 'hedge', 'fern', 'bigleaf', 'jungleBush', 'clump', 'ivy']);
const TALL = { fir: 9, bare: 8, kapok: 17, palm: 11 };

// Craggy stepped rock geometry with semi-faceted normals and clean cylindrical UVs
// (makes tall waterfall pillars look like rugged natural cliff rocks instead of smooth capsules).
/**
 * Boulder of radius and height 1 that widens under the ground and closes in a rounded, uneven cap.
 * The vertices are shared, so it is shaded smoothly; the texture brings the edges. Colour = darkening at the foot.
 */
function rockGeometry(seed, coarse = false) {
  const r = rng(seed), seg = coarse ? 7 : 14, rings = coarse ? [[0, 1.08], [0.45, 1], [0.85, 0.66]] : [[0, 1.08], [0.2, 1.04], [0.4, 1.02], [0.58, 0.95], [0.73, 0.84], [0.85, 0.66], [0.94, 0.42]];
  const pos = [], col = [], idx = [], lump = Array.from({ length: 5 }, (_, i) => [2 + i, r() * 6.283, 0.09 / (1 + i * 0.35)]);
  const cuts = Array.from({ length: 5 }, () => { const a = r() * 6.283; return [Math.cos(a), Math.sin(a), 0.78 + r() * 0.16]; }); // flat faces
  for (const [y, rad] of rings) for (let j = 0; j < seg; j++) {
    const a = (j / seg) * 6.283 + y * 0.5;
    let q = rad * (0.98 + (r() - 0.5) * 0.09);
    for (const [n, ph, k] of lump) q += rad * k * Math.sin(a * n + ph + y * 2.4);
    let x = Math.cos(a) * q, z = -Math.sin(a) * q;
    for (const [nx, nz, d] of cuts) { const over = x * nx + z * nz - d; if (over > 0) { x -= nx * over * 0.85; z -= nz * over * 0.85; } }
    pos.push(x, y ? y + (r() - 0.5) * 0.07 : 0, z);
    const v = Math.min(1, 0.55 + y * 1.1); col.push(v, v, v);
  }
  pos.push((r() - 0.5) * 0.2, 1.0, (r() - 0.5) * 0.2); col.push(1, 1, 1);
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) {
    const k = (j + 1) % seg, p = i * seg + j, q = i * seg + k;
    idx.push(p, q, q + seg, p, q + seg, p + seg);
  }
  const last = (rings.length - 1) * seg;
  for (let j = 0; j < seg; j++) idx.push(last + j, last + (j + 1) % seg, last + seg);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Stone textured from three sides in metres, so neither tall pillars nor flat slabs stretch it; moss or snow grows on what faces up. */
function createRockMaterial(tex, look) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  const top = (look.rock ?? SNOWY).map((v) => v.toFixed(3)), snow = look.snow;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uRockMap: { value: tex.map }, uRockNrm: { value: tex.normalMap }, uMacroNoise: { value: tex.macroNoise } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRP, vRN, vRX, vRZ; varying float vRoof;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vRoof = 0.;
        #ifdef USE_INSTANCING_COLOR // 4 on top of the red marks a stone under a roof
          vRoof = step(2.5, instanceColor.r); vColor.r *= 1. - 4. * vRoof / max(instanceColor.r, .001);
        #endif
        #ifdef USE_INSTANCING
          vec3 rs = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          vRP = position * rs + vec3(instanceMatrix[3].x * .37, 0., instanceMatrix[3].z * .53);
          vRN = normalize(normal / rs);
          vRX = normalize((modelViewMatrix * vec4(instanceMatrix[0].xyz, 0.)).xyz);
          vRZ = normalize((modelViewMatrix * vec4(instanceMatrix[2].xyz, 0.)).xyz);
        #endif`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uRockMap, uRockNrm, uMacroNoise;\nvarying vec3 vRP, vRN, vRX, vRZ; varying float vRoof;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 rn = normalize(vRN), rw = pow(abs(rn), vec3(5.)); rw /= rw.x + rw.y + rw.z;
        vec2 rx = vRP.zy * .3, ry = vRP.xz * .3, rz = vRP.xy * .3;
        vec3 rt = texture2D(uRockMap, rx).rgb * rw.x + texture2D(uRockMap, ry).rgb * rw.y + texture2D(uRockMap, rz).rgb * rw.z;
        float rm = texture2D(uMacroNoise, (vRP.xz + vRP.y) * .06).r, rm2 = texture2D(uMacroNoise, vRP.xz * .21 + .3).r;
        diffuseColor.rgb *= rt * mix(1.7, 2.4, rm);
        float grown = smoothstep(${snow ? '.42, .7' : '.5, .92'}, rn.y + (rm2 - .5) * ${snow ? '.3' : '.7'} + (rt.g - .5) * .35) * (1. - vRoof);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(${top.slice(0, 3)}), vec3(${top.slice(3)}), rm2) * (.75 + rt.g * .5), grown * ${snow ? '.96' : '.85'});`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec2 a = texture2D(uRockNrm, rx).xy * 2. - 1., b = texture2D(uRockNrm, ry).xy * 2. - 1., c = texture2D(uRockNrm, rz).xy * 2. - 1.;
          vec3 up = normalize(cross(vRZ, vRX));
          normal = normalize(normal + ((vRZ * a.x + up * a.y) * rw.x + (vRX * b.x - vRZ * b.y) * rw.y + (vRX * c.x + up * c.y) * rw.z) * (1. - grown * .6));
        }`);
  };
  mat.customProgramCacheKey = () => `foliage-rock-${snow ? 'snow' : 'moss'}-${top.join()}`;
  return mat;
}

/** Leaves over the blocks of hedges and rows of vines: clumps on the sides and the top. */
function hedgeLeaves(map) {
  const out = [], r = rng(17);
  for (const p of map.props) {
    const own = p.type === 'lm_hedge';
    if (!own && !(p.type === 'crag' && p.soft)) continue;
    const sx = own ? p.w ?? 3.4 : p.sx, sy = own ? p.h ?? 1.15 : p.sy, sz = own ? p.d ?? 0.9 : p.sz, co = Math.cos(p.ry), si = Math.sin(p.ry), base = own ? p.y : Math.max(p.y, map.heightAt(p.x, p.z) - 0.1), top = p.y + sy;
    const c = mix(p.c ?? 0x488736, 0x86805a, 0.4), put = (x, y, z) => { const v = 0.85 + r() * 0.3; out.push({ x: p.x + x * co + z * si, y, z: p.z + z * co - x * si, ry: r() * 6.283, s: 0.8 + r() * 0.35, v: r() < 0.5 ? 0 : 1, tint: c.map((q) => Math.min(1.6, q * 4 * v)) }); };
    const step = 0.7, nx = Math.max(1, Math.round(sx / step)), nz = Math.max(1, Math.round(sz / step)), ny = Math.max(1, Math.round((top - base) / step));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) put(((i + 0.5) / nx - 0.5) * sx, top - 0.16, ((j + 0.5) / nz - 0.5) * sz);
    for (let k = 0; k < ny; k++) { const y = base + ((k + 0.35) / ny) * (top - base); for (let i = 0; i < nx; i++) for (const s of [-1, 1]) put(((i + r()) / nx - 0.5) * sx, y, s * (sz / 2 - 0.2)); if (sz > 1.4) for (let j = 0; j < nz; j++) for (const s of [-1, 1]) put(s * (sx / 2 - 0.2), y, ((j + r()) / nz - 0.5) * sz); else for (const s of [-1, 1]) put(s * (sx / 2 - 0.2), y, 0); }
  }
  return out;
}

/** Leaves over the crowns of the giant trees of the jungle village, whose trunk and boughs are drawn by landmarks.js. */
function crowns(map) {
  const out = [], r = rng(41);
  for (const p of map.props) {
    if (p.type !== 'lm_giant_trunk') continue;
    const R = p.r ?? 1.55, h = p.h ?? 15.5, co = Math.cos(p.ry), si = Math.sin(p.ry), put = (x, y, z, s) => out.push({ x: p.x + x * co + z * si, y: p.y + y, z: p.z + z * co - x * si, ry: r() * 6.283, s: s * 1.22, v: out.length % 2 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.4, b = R * (2.6 + (i % 2) * 0.9), y = h - 1.5 + (i % 3) * 0.95, x = Math.cos(a) * b, z = Math.sin(a) * b; put(x, y + 0.45, z, R * (1.25 + (i % 2) * 0.2)); put(x * 0.72 + Math.sin(a) * 0.9, y + 1.25, z * 0.72 - Math.cos(a) * 0.9, R); }
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.8; put(Math.cos(a) * R * 1.35, h + 0.85 + (i % 2) * 0.55, Math.sin(a) * R * 1.35, R * 1.25); }
  }
  return out;
}

/** Ivy that climbs up the outer walls of houses, from a corner or from the middle. */
function ivy(map) {
  const out = [], r = rng(29), jungle = map.id === 'jungle', signs = map.props.filter((p) => p.type === 'sign' || p.type === 'shopfit');
  for (const p of map.props) {
    if (p.type !== 'box' || !p.trim || p.far || p.sy < 2.6 || p.y > map.heightAt(p.x, p.z) + 0.6) continue;
    for (let side = 0; side < 4; side++) {
      const x = side % 2 === 0, L = x ? p.sx : p.sz, d = (x ? p.sz : p.sx) / 2 + 0.06, f = side < 2 ? 1 : -1;
      if (L < 3 || r() > (jungle ? 0.5 : 0.26)) continue;
      const mid = (r() < 0.6 ? (r() < 0.5 ? -1 : 1) * (L / 2 - 0.6) : (r() - 0.5) * L * 0.6), wide = 0.9 + r() * 1.3, high = Math.min(p.sy - 0.2, 1.8 + r() * 4.5), n = Math.round(wide * high * 2.6), c = lin(jungle ? 0x5a8442 : map.id === 'dogpark' ? 0xa8642c : 0x5a7840);
      const near = signs.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) < 14 && (x ? Math.abs(q.z - (p.z + f * d)) : Math.abs(q.x - (p.x + f * d))) < 0.5);
      for (let i = 0; i < n; i++) {
        const v = r(), a = mid + (r() + r() - 1) * wide * (1 - v * 0.62), k = 0.8 + r() * 0.4;
        if (Math.abs(a) > L / 2) continue;
        const wx = p.x + (x ? a : f * d), wz = p.z + (x ? f * d : a); if (near.some((q) => Math.hypot(q.x - wx, q.z - wz) < (q.w ?? 8) / 2 + 0.45)) continue; // the writing stays readable
        out.push({ x: p.x + (x ? a : f * d), y: p.y + 0.15 + v * high, z: p.z + (x ? f * d : a), ry: x ? (f > 0 ? 0 : Math.PI) : f * Math.PI / 2, s: 0.75 + r() * 0.5, v: i % 2, tint: c.map((q) => q * 4.2 * k) });
      }
    }
  }
  return out;
}

export function createFoliage(map, fogUniforms = null, rockTextures = null) {
  const group = new THREE.Group(), disposables = [], wind = { value: 0 }, look = lookOf(map), bare = look.snow, jungle = map.id === 'jungle';
  const atlas = leafAtlas();
  const sunDir = new THREE.Vector3(...map.env.sun).normalize();
  const sunColor = new THREE.Color(map.env.sunColor);

  // PBR foliage material with traveling wind gusts + backlit subsurface translucency + sunlit crown tips
  const leaf = new THREE.MeshStandardMaterial({
    map: atlas,
    alphaTest: 0.42,
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.74,
    metalness: 0.0,
  });
  leaf.onBeforeCompile = (s) => {
    s.uniforms.uWind = wind;
    s.uniforms.uLeafSunDir = { value: sunDir };
    s.uniforms.uLeafSunCol = { value: sunColor };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;\nvarying float vLeafHeight;\nvarying vec3 vLeafWPos;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vLeafHeight = clamp(position.y, 0.0, 16.0);
      #ifdef USE_INSTANCING
        vec2 wp = instanceMatrix[3].xz;
        float wh = min(position.y, 14.0);
        float gust = 0.65 + 0.35 * sin(uWind * 1.05 + wp.x * 0.085 + wp.y * 0.072);
        float amp = wh * (wh < 2.2 ? 0.048 : 0.014) * gust;
        transformed.x += sin(uWind * 1.7 + wp.x * 0.35 + position.y * 0.65) * amp + sin(uWind * 3.4 + position.x * 2.2 + position.z * 2.2) * 0.015 * min(wh, 1.2);
        transformed.z += cos(uWind * 1.35 + wp.y * 0.32 + position.y * 0.55) * amp;
        vLeafWPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
      #else
        vLeafWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #endif`);
    // Keep outward spherical normal on both sides of leaf cards + warm backlit subsurface translucency
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uLeafSunDir;\nuniform vec3 uLeafSunCol;\nvarying float vLeafHeight;\nvarying vec3 vLeafWPos;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {
          vec3 lfV = normalize(cameraPosition - vLeafWPos);
          float backlit = pow(clamp(dot(-lfV, uLeafSunDir), 0.0, 1.0), 2.8);
          float tipMask = smoothstep(0.3, 4.5, vLeafHeight);
          // Warm golden-green subsurface transmission & gentle internal crown bounce (prevents dark muddy interiors)
          vec3 sss = diffuseColor.rgb * uLeafSunCol * (backlit * 0.62 + 0.16 * (0.4 + 0.6 * tipMask));
          reflectedLight.directDiffuse += sss * 0.85;
          reflectedLight.indirectDiffuse *= 1.18;
        }`);
  };
  leaf.customProgramCacheKey = () => 'foliage-leaf-sss';

  const rock = createRockMaterial(rockTextures, look);
  if (fogUniforms) {
    patchHeightFog(leaf, fogUniforms, 'leaf-hf');
    patchHeightFog(rock, fogUniforms, 'rock-hf');
  }
  disposables.push(atlas, leaf, rock);

  const groups = new Map(), add = (key, item) => { if (!groups.has(key)) groups.set(key, []); groups.get(key).push(item); };
  for (const p of map.props) if (p.type === 'tree' || p.type === 'bush') add(`${p.kind}:${p.v || 0}`, p); else if (p.type === 'rock') add(`rock:${p.v}`, p); else if (p.type === 'xmasTree') for (const k of [0, 1]) add(`fir:${k}`, { x: p.x, y: p.y, z: p.z, ry: k * 0.35, s: (p.h / 7.25) * (1 - k * 0.05) });
  for (const p of rubble(map)) add(`stone:${p.v}`, p);
  for (const p of hedgeLeaves(map)) add(`clump:${p.v}`, p);
  for (const p of crowns(map)) add(`crown:${p.v}`, p);
  if (!bare) for (const p of ivy(map)) add(`ivy:${p.v}`, p);
  const r = rng(11), around = map.half / 80;

  if (jungle) {
    // Dense canopy on the slopes behind the edge, bushes and ferns along its top
    for (let i = 0; i < 230 * around; i++) {
      const s = i % 4, a = -map.half - 12 + r() * (map.half * 2 + 24), o = map.half + 2.5 + r() * 24, k = r();
      const p = s === 0 ? [a, -o] : s === 1 ? [a, o] : s === 2 ? [-o, a] : [o, a];
      add(`${k < 0.68 ? 'kapok' : 'palm'}:${i % 2}`, { x: p[0], y: k < 0.68 ? 2.2 : 7.8, z: p[1], ry: r() * 6.28, s: 0.85 + r() * 0.6 });
    }
    for (let i = 0; i < 180 * around; i++) {
      const s = i % 4, a = -map.half - 4 + r() * (map.half * 2 + 8), o = map.half + 1.0 + r() * 9;
      const p = s === 0 ? [a, -o] : s === 1 ? [a, o] : s === 2 ? [-o, a] : [o, a];
      add(`${i % 2 ? 'jungleBush' : 'fern'}:0`, { x: p[0], y: 8.8 + r() * 1.4, z: p[1], ry: r() * 6.28, s: 1.2 + r() * 1.0 });
    }
  }

  // Slabs of rock overhead count as a roof too, whatever their height
  const slabs = bare ? map.colliders.filter((c) => c.min && c.max[0] - c.min[0] > 2.5 && c.max[2] - c.min[2] > 2.5) : [], underRock = (p) => slabs.some((c) => p.x > c.min[0] && p.x < c.max[0] && p.z > c.min[2] && p.z < c.max[2] && c.min[1] > p.y + 1.2 && c.min[1] < p.y + 14);
  const M = new THREE.Matrix4(), Qt = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), col = new THREE.Color();
  const instances = createInstances(map.half), roofed = bare ? roofRaster(map) : () => false;
  for (const [key, list] of groups) {
    const [kind, v] = key.split(':'), stone = kind === 'stone', isRock = kind === 'rock' || stone, flat = GRASSY.has(kind), low = LOW.has(kind);
    const lods = isRock ? [rockGeometry(40 + +v, stone)] : plantLods(BUILD[kind], () => rng(100 + +v * 17 + kind.length));
    instances.add({
      lods, material: isRock ? rock : leaf, shadow: !flat && kind !== 'clump' && kind !== 'ivy', thin: flat || stone, height: stone ? 1 : isRock ? 5 : TALL[kind] ?? 2, far: low ? [24, 60] : [36, 100], reach: flat || stone ? 80 : low ? 170 : Infinity,
      items: list.map((p) => {
        Qt.setFromAxisAngle(Y, p.ry); P.set(p.x, p.y, p.z); if (isRock) S.set(p.r, p.h, p.r); else S.setScalar(p.s);
        if (isRock) (Array.isArray(p.c) ? col.setRGB(...p.c).multiplyScalar(1.15) : col.set(p.c ?? (bare ? 0x9a9ca3 : 0x948e76))).multiplyScalar(0.88 + r() * 0.24);
        else { const b = 0.88 + r() * 0.24, t = p.tint ?? (flat && look.grass || [1, 1, 1]); col.setRGB(b * (0.94 + r() * 0.14) * t[0], b * t[1], b * (0.91 + r() * 0.12) * t[2]); }
        return { matrix: M.compose(P, Qt, S).toArray(), color: [col.r + (isRock && (roofed(p.x, p.z) || underRock(p)) ? 4 : 0), col.g, col.b], x: p.x, z: p.z };
      }),
    });
  }
  group.add(instances.group);

  // Grass wherever the player goes: thick on meadows, thin at their edges, dry stalks sticking out of the snow.
  const at = (x, z) => map.groundType(x, z), dry = (map.waterLevel ?? -99) + 0.1, tint = look.grass ?? [1, 1, 1];
  const meadow = (x, z) => at(x, z) === 'grass' && map.heightAt(x, z) > dry, edge = (x, z) => { const t = at(x, z); return t === 'grass' ? map.heightAt(x, z) > dry : t === 'dirt' && [[0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]].some(([a, b]) => at(x + a, z + b) === 'grass'); };
  const drift = (x, z) => at(x, z) === 'snow' && Math.sin(x * 0.11 + Math.sin(z * 0.07) * 2) + Math.sin(z * 0.13 + x * 0.05) > 0.25;
  const grassLods = (kind, v = 0) => plantLods(BUILD[kind], () => rng(100 + v * 17 + kind.length), 2);
  const things = groundCover(map, bare, (build, levels) => plantLods(build, () => rng(7), levels));
  const wet = map.waterLevel ?? -99, reedy = (x, z) => { const y = map.heightAt(x, z) - wet; return y > -0.4 && y < 0.12 && Math.sin(x * 0.13 + Math.sin(z * 0.09) * 2) + Math.sin(z * 0.15) > 0.1; };
  const grass = createGrass(map, leaf, [...things, ...(bare
    ? [{ lods: grassLods('dryGrass'), density: 0.34, grows: drift, scale: [0.4, 1.15], tint: [1.06, 1.04, 1.02] }]
    : [
      { lods: grassLods('grass'), density: 2.6, grows: meadow, scale: [0.55, 1.4], tint },
      { lods: grassLods('grass', 1), density: 1.1, grows: edge, scale: [0.5, 1.2], tint: tint.map((v) => v * 1.08) },
      { lods: grassLods('tallGrass'), density: 0.45, grows: edge, scale: [0.7, 1.4], tint },
      ...(wet > -50 ? [{ lods: grassLods('reed'), density: 0.6, grows: reedy, scale: [0.6, 1.15], tint }] : []),
    ])], rng);
  group.add(grass.group);
  return {
    tints: [sunColor],
    group,
    update(t, camera) { wind.value = t; if (camera) { instances.update(camera); grass.update(camera); } },
    setQuality(q) { instances.setQuality(q); grass.setQuality(q); },
    dispose() { instances.dispose(); grass.dispose(); disposables.forEach((d) => d.dispose()); },
  };
}
