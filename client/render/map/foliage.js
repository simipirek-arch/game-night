// Instanced trees (with lush leaf clusters, sunlit tips and subsurface translucency), layered wind-swept grass, ferns, and rocks.
import * as THREE from 'three';
import { rng } from '../../../shared/rng.js';
import { Mesher, lin, mix, shade } from './mesh.js';
import { CELL, leafAtlas } from './textures.js';
import { patchHeightFog } from './fog.js';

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
}

function blades(m, r, n, h, w, lean, c0, c1) {
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = r() * 0.36, x = Math.cos(a) * d, z = Math.sin(a) * d, b = r() * 6.28;
    const H = h * (0.62 + r() * 0.55), l = lean * (0.45 + r()), px = Math.cos(b) * w, pz = Math.sin(b) * w;
    m.poly('leaf', [[x - px, 0, z - pz], [x + px, 0, z + pz], [x + Math.cos(a) * l, H, z + Math.sin(a) * l]], SOLID, [lin(c0), lin(c0), lin(c1)], [[0, 1, 0], [0, 1, 0], [0, 1, 0]]);
  }
}
const tube = (m, a, b, r0, r1, seg, c, c2) => m.tube('leaf', a, b, r0, r1, seg, c, { caps: false, color2: c2 ?? c });

const BUILD = {
  fir(m, r) {
    tube(m, [0, 0, 0], [0, 5.6, 0], 0.22, 0.08, 6, 0x563f30, 0x6b523e);
    let y = 1.0, R = 2.05;
    for (let i = 0; i < 5; i++) {
      const h = 2.0 - i * 0.18, n = 11, base = i * 1.3 + r();
      const ring = Array.from({ length: n * 2 + 1 }, (_, j) => {
        const a = base + (j % (n * 2)) * Math.PI / n, q = j % 2 ? R * 0.76 : R * (0.95 + r() * 0.1);
        return [Math.cos(a) * q, y - (j % 2 ? 0 : 0.22), -Math.sin(a) * q];
      });
      ring[n * 2] = ring[0];
      const tip = [0, y + h, 0], mid = ring.map((p) => [p[0] * 0.55, y + h * 0.46 + 0.06, p[2] * 0.55]);
      const G = shade(0x346a4b, 0.94 + i * 0.08), D = shade(0x28523c, 0.85);
      for (let j = 0; j < n * 2; j++) {
        m.poly('leaf', [ring[j], ring[j + 1], mid[j + 1], mid[j]], SOLID, [j % 2 ? D : mix(G, WHITE, 0.58), j % 2 ? mix(G, WHITE, 0.58) : D, G, G]);
        m.poly('leaf', [mid[j], mid[j + 1], tip], SOLID, [mix(G, WHITE, j % 4 < 2 ? 0.82 : 0.42), mix(G, WHITE, 0.68), lin(WHITE)]);
        m.poly('leaf', [ring[j + 1], ring[j], [0, y + 0.35, 0]], SOLID, D);
      }
      // Extra frosted pine bough cards on outer tips for organic silhouette
      for (let j = 0; j < 6; j++) {
        const a = base + (j / 6) * 6.283 + r() * 0.3;
        card(m, [Math.cos(a) * R * 0.86, y + 0.22, -Math.sin(a) * R * 0.86], [0, y, 0], 1.15 - i * 0.12, CELL.twig, mix(0x3a6f50, WHITE, 0.48 + r() * 0.3), r);
      }
      y += h * 0.56; R *= 0.79;
    }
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
  fern(m, r) { for (let i = 0; i < 10; i++) frond(m, [0, 0.08, 0], i * 0.628 + r() * 0.28, 1.1 + r() * 0.48, 0.34, 1.08 + r() * 0.32, 0.92 + r() * 0.28, CELL.fern, 0x3b6e30, 0xb8da62, 3); },
  bigleaf(m, r) { for (let i = 0; i < 8; i++) { const a = i * 0.785 + r() * 0.4, k = i % 2 ? 0.78 : 1.12; tube(m, [0, 0, 0], [Math.cos(a) * 0.3 * k, 0.75 * k, Math.sin(a) * 0.3 * k], 0.03, 0.02, 3, 0x5c8038); frond(m, [Math.cos(a) * 0.3 * k, 0.75 * k, Math.sin(a) * 0.3 * k], a, 0.98, 0.29, 0.62, 0.85, CELL.solid, 0x377a3c, 0xa2cf58, 4); } },
  jungleBush(m, r) { for (const [x, y, z, s] of [[0, 0.72, 0, 0.84], [0.6, 0.5, 0.3, 0.58], [-0.45, 0.45, 0.45, 0.52]]) cluster(m, r, [x, y, z], s, 0.85, 16, 1.02, CELL.leaf, 0x346630, 0xb2d456); },
  grass(m, r) { blades(m, r, 10, 0.58, 0.044, 0.24, 0x4d7632, 0xb8cf66); },
  tallGrass(m, r) { blades(m, r, 7, 1.05, 0.038, 0.38, 0x456b2e, 0xd4dc74); },
  reed(m, r) { blades(m, r, 14, 1.7, 0.035, 0.3, 0x5d7436, 0xc2b76a); for (let i = 0; i < 3; i++) { const x = (r() - 0.5) * 0.4, z = (r() - 0.5) * 0.4; tube(m, [x, 0, z], [x, 1.6, z], 0.015, 0.015, 3, 0x7a8a45); tube(m, [x, 1.4, z], [x, 1.75, z], 0.05, 0.05, 5, 0x6b452a); } },
  dryGrass(m, r) { blades(m, r, 11, 0.58, 0.024, 0.24, 0x8f7d58, 0xe0cea0); },
};
const GRASSY = new Set(['grass', 'tallGrass', 'reed', 'dryGrass']);

// Craggy stepped rock geometry with semi-faceted normals and clean cylindrical UVs
// (makes tall waterfall pillars look like rugged natural cliff rocks instead of smooth capsules).
function rockGeometry(seed, top) {
  const r = rng(seed), m = new Mesher(), seg = 12;
  const rings = [[0, 1.06], [0.16, 0.96], [0.34, 1.07], [0.54, 0.89], [0.73, 0.97], [0.89, 0.82], [1.0, 0.58]];
  const R = rings.length;
  // Subtle asymmetric horizontal ledges per ring so tall rocks aren't symmetric cylinders
  const ox = rings.map(([y]) => (y > 0 && y < 1 ? (r() - 0.5) * 0.14 : 0));
  const oz = rings.map(([y]) => (y > 0 && y < 1 ? (r() - 0.5) * 0.14 : 0));
  const P = rings.map(([y, rad], ri) => Array.from({ length: seg }, (_, j) => {
    const a = (j / seg) * 6.283 + (ri % 2) * 0.11;
    const ridge = Math.sin(a * 3 + seed) * 0.08 + Math.cos(a * 5 - ri * 1.1) * 0.06;
    const q = rad * (0.86 + r() * 0.24 + ridge);
    const dy = y > 0 && y < 1 ? (r() - 0.5) * 0.065 : 0;
    return [ox[ri] + Math.cos(a) * q, y + dy, oz[ri] - Math.sin(a) * q];
  }));
  const RN = P.map((ring) => ring.map(([x, y, z]) => {
    const l = Math.hypot(x, y * 0.35 + 0.08, z) || 1;
    return [x / l, (y * 0.35 + 0.08) / l, z / l];
  }));
  const blendN = (a, b, c, rn) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
    let nx = fx * 0.68 + rn[0] * 0.32, ny = fy * 0.68 + rn[1] * 0.32, nz = fz * 0.68 + rn[2] * 0.32;
    const nl = Math.hypot(nx, ny, nz) || 1;
    return [nx / nl, ny / nl, nz / nl];
  };
  const base = 0xffffff, dark = shade(base, 0.72), mid = shade(base, 0.90), hi = lin(base);
  for (let i = 0; i < R - 1; i++) {
    const v0 = rings[i][0], v1 = rings[i + 1][0];
    const cLo = i === 0 ? dark : i === 1 ? mid : hi;
    const cHi = i === R - 2 ? top : (i === 0 ? mid : hi);
    for (let j = 0; j < seg; j++) {
      const k = (j + 1) % seg;
      const u0 = j / seg, u1 = (j + 1) / seg;
      const p0 = P[i][j], p1 = P[i][k], p2 = P[i + 1][k], p3 = P[i + 1][j];
      const n0 = blendN(p0, p1, p2, RN[i][j]), n1 = blendN(p0, p1, p2, RN[i][k]);
      const n2 = blendN(p0, p1, p2, RN[i + 1][k]), n3 = blendN(p0, p2, p3, RN[i + 1][j]);
      m.poly('rock', [p0, p1, p2], [[u0, v0], [u1, v0], [u1, v1]], [cLo, cLo, cHi], [n0, n1, n2]);
      m.poly('rock', [p0, p2, p3], [[u0, v0], [u1, v1], [u0, v1]], [cLo, cHi, cHi], [n0, n2, n3]);
    }
  }
  const topC = [ox[R - 1] * 0.4, 1.04, oz[R - 1] * 0.4];
  for (let j = 0; j < seg; j++) {
    const k = (j + 1) % seg;
    const p0 = P[R - 1][j], p1 = P[R - 1][k];
    const uv = [[0.5 + p0[0] * 0.4, 0.5 + p0[2] * 0.4], [0.5 + p1[0] * 0.4, 0.5 + p1[2] * 0.4], [0.5, 0.5]];
    m.poly('rock', [p0, p1, topC], uv, top, [blendN(p0, p1, topC, RN[R - 1][j]), blendN(p0, p1, topC, RN[R - 1][k]), [0, 1, 0]]);
  }
  return m.geometry('rock');
}

export function createFoliage(map, fogUniforms = null, rockTextures = null) {
  const group = new THREE.Group(), disposables = [], thin = [], wind = { value: 0 }, city = map.id === 'city';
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

  // Natural stratified cliffRock PBR material for jungle rocks & waterfall pillars (zero UV stretch via instance scale!)
  const rock = rockTextures
    ? new THREE.MeshStandardMaterial({
      map: rockTextures.map,
      normalMap: rockTextures.normalMap,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughnessMap: rockTextures.roughnessMap,
      roughness: 0.92,
      metalness: 0.02,
      vertexColors: true,
    })
    : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02 });
  if (rockTextures) {
    rock.onBeforeCompile = (s) => {
      s.uniforms.uMacroNoise = { value: rockTextures.macroNoise };
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRockWPos;\nvarying vec3 vRockWNrm;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          #ifdef USE_INSTANCING
            float instRad = length(instanceMatrix[0].xyz);
            float instH = length(instanceMatrix[1].xyz);
            vec2 rockUv = vec2(uv.x * max(instRad * 1.35, 0.9), uv.y * max(instH * 0.28, 0.45));
            #ifdef USE_MAP
              vMapUv = rockUv;
            #endif
            #ifdef USE_NORMALMAP
              vNormalMapUv = rockUv;
            #endif
            #ifdef USE_ROUGHNESSMAP
              vRoughnessMapUv = rockUv;
            #endif
          #endif`)
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
          #ifdef USE_INSTANCING
            mat3 rim = mat3(instanceMatrix);
            vec3 rn = objectNormal / vec3(dot(rim[0], rim[0]), dot(rim[1], rim[1]), dot(rim[2], rim[2]));
            vRockWNrm = normalize(mat3(modelMatrix) * (rim * rn));
            vRockWPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
          #else
            vRockWNrm = normalize(mat3(modelMatrix) * objectNormal);
            vRockWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          #endif`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uMacroNoise;\nvarying vec3 vRockWPos;\nvarying vec3 vRockWNrm;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 ruv = abs(vRockWNrm.y) > 0.65 ? vRockWPos.xz : vec2(vRockWPos.x + vRockWPos.z, vRockWPos.y);
          float rm1 = texture2D(uMacroNoise, ruv * 0.075).r;
          float rm2 = texture2D(uMacroNoise, ruv.yx * 0.19 + 0.31).r;
          diffuseColor.rgb *= mix(0.88, 1.10, rm1 * 0.6 + rm2 * 0.4);
          // Natural dark moss creeping on upward-facing rock ledges & tops (matches perimeter cliffs)
          float rUp = smoothstep(0.36, 0.80, vRockWNrm.y + (rm1 - 0.5) * 0.42);
          float rDet = clamp(dot(diffuseColor.rgb, vec3(0.35, 0.45, 0.20)) * 3.4, 0.50, 1.48);
          vec3 rMoss = mix(vec3(0.095, 0.145, 0.052), vec3(0.165, 0.225, 0.082), rm2) * rDet;
          diffuseColor.rgb = mix(diffuseColor.rgb, rMoss, rUp * 0.88);`);
    };
    rock.customProgramCacheKey = () => 'foliage-cliff-rock';
  }
  if (fogUniforms) {
    patchHeightFog(leaf, fogUniforms, 'leaf-hf');
    patchHeightFog(rock, fogUniforms, 'rock-hf');
  }
  disposables.push(atlas, leaf, rock);

  const groups = new Map(), add = (key, item) => { if (!groups.has(key)) groups.set(key, []); groups.get(key).push(item); };
  for (const p of map.props) if (p.type === 'tree' || p.type === 'bush') add(`${p.kind}:${p.v || 0}`, p); else if (p.type === 'rock') add(`rock:${p.v}`, p);
  const r = rng(11);

  // Layered grass & edge ferns (scenery only, no collider changes)
  if (!city) {
    // Layer 1: Dense lush grass carpet across meadows
    for (let i = 0; i < 15500; i++) {
      const x = (r() * 2 - 1) * (map.half - 0.6), z = (r() * 2 - 1) * (map.half - 0.6);
      if (map.groundType(x, z) === 'grass' && map.groundType(x + 0.4, z) === 'grass' && map.groundType(x - 0.4, z) === 'grass') {
        add(`grass:${i % 2}`, { x, y: map.heightAt(x, z) - 0.04, z, ry: r() * 6.28, s: 0.58 + r() * r() * 0.92 });
      }
    }
    // Layer 2: Taller swaying meadow grass tufts + grass & fern fringes around the dirt camp yard (fixes flat yard edges!)
    for (let i = 0; i < 3800; i++) {
      const x = (r() * 2 - 1) * (map.half - 0.8), z = (r() * 2 - 1) * (map.half - 0.8);
      const gt = map.groundType(x, z);
      if (gt === 'grass') {
        add(`tallGrass:${i % 2}`, { x, y: map.heightAt(x, z) - 0.04, z, ry: r() * 6.28, s: 0.72 + r() * 0.75 });
      }
    }
    // Grass tufts & ferns encroaching around the perimeter of the hunting camp yard
    const { x: sx, z: sz } = map.shop;
    for (let i = 0; i < 160; i++) {
      const a = r() * 6.283, dist = 11.2 + r() * 5.0;
      const gx = sx + Math.cos(a) * dist, gz = sz + Math.sin(a) * dist;
      if (Math.abs(gx) > map.half - 2 || Math.abs(gz) > map.half - 2) continue;
      const kind = r() < 0.25 ? 'fern' : (r() < 0.5 ? 'tallGrass' : 'grass');
      add(`${kind}:0`, { x: gx, y: map.heightAt(gx, gz) - 0.04, z: gz, ry: r() * 6.28, s: 0.65 + r() * 0.65 });
    }
    // Dense rainforest canopy covering all cliff tops & background slopes (fixes bare background hills!)
    for (let i = 0; i < 230; i++) {
      const s = i % 4, a = -map.half - 12 + r() * (map.half * 2 + 24), o = map.half + 2.5 + r() * 24, k = r();
      const p = s === 0 ? [a, -o] : s === 1 ? [a, o] : s === 2 ? [-o, a] : [o, a];
      add(`${k < 0.68 ? 'kapok' : 'palm'}:${i % 2}`, { x: p[0], y: k < 0.68 ? 2.2 : 7.8, z: p[1], ry: r() * 6.28, s: 0.85 + r() * 0.6 });
    }
    // Lush bushes & ferns along the top edge of the perimeter cliffs
    for (let i = 0; i < 180; i++) {
      const s = i % 4, a = -map.half - 4 + r() * (map.half * 2 + 8), o = map.half + 1.0 + r() * 9;
      const p = s === 0 ? [a, -o] : s === 1 ? [a, o] : s === 2 ? [-o, a] : [o, a];
      add(`${i % 2 ? 'jungleBush' : 'fern'}:0`, { x: p[0], y: 8.8 + r() * 1.4, z: p[1], ry: r() * 6.28, s: 1.2 + r() * 1.0 });
    }
  }

  const M = new THREE.Matrix4(), Qt = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), col = new THREE.Color();
  for (const [key, list] of groups) {
    const [kind, v] = key.split(':'), isRock = kind === 'rock';
    let geo;
    if (isRock) geo = rockGeometry(40 + +v, lin(city ? WHITE : 0xa6a290));
    else { const m = new Mesher(); BUILD[kind](m, rng(100 + +v * 17 + kind.length)); geo = m.geometry('leaf'); }
    const mesh = new THREE.InstancedMesh(geo, isRock ? rock : leaf, list.length);
    list.forEach((p, i) => {
      Qt.setFromAxisAngle(Y, p.ry); P.set(p.x, p.y, p.z); if (isRock) S.set(p.r, p.h, p.r); else S.setScalar(p.s);
      mesh.setMatrixAt(i, M.compose(P, Qt, S));
      if (isRock) col.set(p.c ?? (city ? 0x9a9ca3 : 0x948e76)).multiplyScalar(0.88 + r() * 0.24);
      else { const b = 0.88 + r() * 0.24; col.setRGB(b * (0.94 + r() * 0.14), b, b * (0.91 + r() * 0.12)); }
      mesh.setColorAt(i, col);
    });
    mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = !GRASSY.has(kind);
    if (GRASSY.has(kind)) thin.push([mesh, list.length]);
    group.add(mesh); disposables.push(geo, mesh);
  }
  return {
    group,
    update(t) { wind.value = t; },
    setQuality(q) { for (const [m, n] of thin) m.count = Math.ceil(n * (q === 'low' ? 0.35 : q === 'medium' ? 0.7 : 1)); },
    dispose() { disposables.forEach((d) => d.dispose()); },
  };
}
