// Instanced trees, bushes, grass and rocks. All leaves share one alpha-tested material with a wind patch.
import * as THREE from 'three';
import { rng } from '../../../shared/rng.js';
import { Mesher, lin, mix, shade } from './mesh.js';
import { CELL, leafAtlas } from './textures.js';
import { patchHeightFog } from './fog.js';

const SOLID = [CELL.solid, CELL.solid, CELL.solid, CELL.solid];
const WHITE = 0xf3f7ff;

/** Leaf card facing outwards from a centre, with a soft spherical normal. */
function card(m, p, center, size, cell, color, r) {
  const n = new THREE.Vector3(p[0] - center[0], p[1] - center[1], p[2] - center[2]).normalize();
  const f = n.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.1)).normalize();
  const u = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).cross(f).normalize(), v = f.clone().cross(u), h = size / 2;
  const at = (a, b) => [p[0] + (u.x * a + v.x * b) * h, p[1] + (u.y * a + v.y * b) * h, p[2] + (u.z * a + v.z * b) * h];
  const nn = [n.x, n.y * 0.8 + 0.25, n.z];
  m.poly('leaf', [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], [[cell[0], cell[1]], [cell[2], cell[1]], [cell[2], cell[3]], [cell[0], cell[3]]], color, [nn, nn, nn, nn]);
}
function cluster(m, r, [x, y, z], rad, sy, count, size, cell, low, high, core) {
  if (core) m.ball('leaf', x, y, z, rad * 0.72, core, sy, 8);
  for (let i = 0; i < count; i++) {
    const t = Math.acos(1 - 2 * ((i + 0.5) / count)), a = i * 2.39996 + r() * 0.5, d = rad * (0.72 + r() * 0.35);
    const p = [x + Math.sin(t) * Math.cos(a) * d, y + Math.cos(t) * d * sy, z + Math.sin(t) * Math.sin(a) * d];
    card(m, p, [x, y - rad * 0.3, z], size * (0.8 + r() * 0.45), cell, mix(low, high, Math.min(1, Math.max(0, 0.5 + Math.cos(t) * 0.55 + (r() - 0.5) * 0.35))), r);
  }
}
/** Curved blade of quads: fern fronds, palm leaves, big leaves. */
function frond(m, base, a, len, width, rise, droop, cell, c0, c1, segs = 4) {
  const dx = Math.cos(a), dz = Math.sin(a), P = [];
  for (let i = 0; i <= segs; i++) { const t = i / segs; P.push([base[0] + dx * len * t, base[1] + rise * t - droop * t * t, base[2] + dz * len * t]); }
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs, solid = cell === CELL.solid;
    const w0 = width * (solid ? Math.sin(Math.PI * (0.12 + t0 * 0.86)) : 1), w1 = width * (solid ? Math.sin(Math.PI * (0.12 + t1 * 0.88)) : 1);
    const q = (p, s, w) => [p[0] - dz * s * w, p[1] + (solid ? -Math.abs(s) * 0.0 : 0), p[2] + dx * s * w];
    const v0 = cell[1] + (cell[3] - cell[1]) * t0, v1 = cell[1] + (cell[3] - cell[1]) * t1, A = mix(c0, c1, t0), B = mix(c0, c1, t1), n = [dx * 0.25, 0.95, dz * 0.25], N = [n, n, n, n];
    m.poly('leaf', [q(P[i], -1, w0), q(P[i], 1, w0), q(P[i + 1], 1, w1), q(P[i + 1], -1, w1)], [[cell[0], v0], [cell[2], v0], [cell[2], v1], [cell[0], v1]], [A, A, B, B], N);
  }
}
function blades(m, r, n, h, w, lean, c0, c1) {
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = r() * 0.32, x = Math.cos(a) * d, z = Math.sin(a) * d, b = r() * 6.28, H = h * (0.6 + r() * 0.5), l = lean * (0.4 + r()), px = Math.cos(b) * w, pz = Math.sin(b) * w;
    m.poly('leaf', [[x - px, 0, z - pz], [x + px, 0, z + pz], [x + Math.cos(a) * l, H, z + Math.sin(a) * l]], SOLID, [lin(c0), lin(c0), lin(c1)], [[0, 1, 0], [0, 1, 0], [0, 1, 0]]);
  }
}
const tube = (m, a, b, r0, r1, seg, c, c2) => m.tube('leaf', a, b, r0, r1, seg, c, { caps: false, color2: c2 ?? c });

const BUILD = {
  fir(m, r) {
    tube(m, [0, 0, 0], [0, 5.6, 0], 0.22, 0.08, 6, 0x5d4636);
    let y = 1.0, R = 2.0;
    for (let i = 0; i < 5; i++) {
      const h = 2 - i * 0.18, n = 11, base = i * 1.3 + r();
      const ring = Array.from({ length: n * 2 + 1 }, (_, j) => { const a = base + (j % (n * 2)) * Math.PI / n, q = j % 2 ? R * 0.74 : R * (0.95 + r() * 0.1); return [Math.cos(a) * q, y - (j % 2 ? 0 : 0.22), -Math.sin(a) * q]; });
      ring[n * 2] = ring[0];
      const tip = [0, y + h, 0], mid = ring.map((p) => [p[0] * 0.55, y + h * 0.45 + 0.05, p[2] * 0.55]), G = shade(0x2f5b41, 0.9 + i * 0.09), D = shade(0x234634, 0.75);
      for (let j = 0; j < n * 2; j++) {
        m.poly('leaf', [ring[j], ring[j + 1], mid[j + 1], mid[j]], SOLID, [j % 2 ? D : mix(G, WHITE, 0.55), j % 2 ? mix(G, WHITE, 0.55) : D, G, G]);
        m.poly('leaf', [mid[j], mid[j + 1], tip], SOLID, [mix(G, WHITE, j % 4 < 2 ? 0.75 : 0.35), mix(G, WHITE, 0.6), lin(WHITE)]);
        m.poly('leaf', [ring[j + 1], ring[j], [0, y + 0.35, 0]], SOLID, D);
      }
      y += h * 0.56; R *= 0.79;
    }
  },
  bare(m, r) {
    const limb = (p, d, len, rad, depth) => {
      const q = [p[0] + d[0] * len, p[1] + d[1] * len, p[2] + d[2] * len];
      tube(m, p, q, rad, rad * 0.66, depth > 1 ? 6 : 4, depth > 2 ? 0x54433a : 0x6b584c, depth > 1 ? 0x6b584c : 0xb9b4b4);
      if (!depth) return;
      const n = depth > 2 ? 4 : 3;
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + r() * 1.2, s = 0.55 + r() * 0.35, e = new THREE.Vector3(d[0] + Math.cos(a) * s, d[1] * 0.8 + 0.25 + r() * 0.2, d[2] + Math.sin(a) * s).normalize(); limb(i ? q : q, [e.x, e.y, e.z], len * (0.62 + r() * 0.14), rad * 0.6, depth - 1); }
    };
    limb([0, 0, 0], [0, 1, 0], 2.3, 0.2, 3);
    for (let i = 0; i < 16; i++) { const a = r() * 6.28, d = 0.8 + r() * 1.2; card(m, [Math.cos(a) * d, 4.3 + r() * 1.6, Math.sin(a) * d], [0, 3.6, 0], 1.7, CELL.twig, mix(0x7a6a5e, WHITE, 0.25 + r() * 0.4), r); }
  },
  kapok(m, r) {
    const C = 0x7d6648, D = 0x5c4a34;
    tube(m, [0, 0, 0], [0, 6, 0], 0.64, 0.56, 10, D, C); tube(m, [0, 6, 0], [0.2, 11.4, 0.1], 0.56, 0.36, 9, C, 0x8c7552);
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + r() * 0.5, x = Math.cos(a), z = Math.sin(a), px = -z * 0.09, pz = x * 0.09; for (const s of [1, -1]) m.poly('leaf', s > 0 ? [[x * 0.5 + px, 0, z * 0.5 + pz], [x * 0.92 + px, 0, z * 0.92 + pz], [x * 0.55 + px, 2, z * 0.55 + pz]] : [[x * 0.92 - px, 0, z * 0.92 - pz], [x * 0.5 - px, 0, z * 0.5 - pz], [x * 0.55 - px, 2, z * 0.55 - pz]], SOLID, [lin(D), lin(D), lin(C)]); }
    const tops = [[0.2, 13, 0.1, 3.1]];
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + r(), d = 2.8 + r() * 1.1, y = 10.6 + r() * 2; tops.push([Math.cos(a) * d, y, Math.sin(a) * d, 2.3 + r() * 0.6]); tube(m, [0, 7.6 + r(), 0], [Math.cos(a) * d, y - 0.4, Math.sin(a) * d], 0.24, 0.12, 5, C); }
    for (const [x, y, z, R] of tops) cluster(m, r, [x, y, z], R, 0.6, 46, 2.1, CELL.leaf, 0x2f5a26, 0x9cba4a, 0x2b4d22);
    // Hanging lianas
    for (let i = 0; i < 5; i++) { const a = r() * 6.28, d = 1.4 + r() * 2.2, x = Math.cos(a) * d, z = Math.sin(a) * d; tube(m, [x, 10.5, z], [x * 1.05, 4 + r() * 3.5, z * 1.05], 0.035, 0.03, 3, 0x54702f); }
  },
  palm(m, r) {
    let p = [0, 0, 0];
    for (let i = 0; i < 7; i++) { const q = [Math.sin(i * 0.5) * 0.06, i + 1.05, Math.cos(i * 0.4) * 0.06 - 0.06]; tube(m, p, q, 0.25 - i * 0.01, 0.2 - i * 0.008, 7, i % 2 ? 0x8a7350 : 0x7a6444, 0x9b855e); p = q; }
    for (let i = 0; i < 11; i++) frond(m, p, i * 0.571 + r() * 0.3, 3.1 + r() * 0.7, 0.62, 1.5 - (i % 3) * 0.5, 2.6 + (i % 3) * 0.4, CELL.fern, 0x3f7030, 0xa3c155, 5);
    for (let i = 0; i < 4; i++) m.ball('leaf', Math.cos(i * 1.6) * 0.22, p[1] - 0.2, Math.sin(i * 1.6) * 0.22, 0.16, 0x7b5a2e, 1, 5);
  },
  bush(m, r) { cluster(m, r, [0, 0.6, 0], 0.8, 0.8, 24, 0.9, CELL.leaf, 0x33552c, 0x7ba04a); },
  snowBush(m, r) {
    for (const [x, z, s] of [[0, 0, 0.75], [0.6, 0.25, 0.52], [-0.5, 0.35, 0.5]]) cluster(m, r, [x, s * 0.75, z], s, 0.85, 20, 0.95, CELL.twig, 0x4b5a3e, WHITE);
    cluster(m, r, [0, 0.45, 0], 0.6, 0.8, 12, 0.8, CELL.leaf, 0x2f4a35, 0x8fa08a);
  },
  hedge(m, r) {
    cluster(m, r, [0, 0.62, 0], 0.72, 0.85, 34, 0.75, CELL.leaf, 0x22402c, 0x4c7a4c, 0x1f3a29);
    for (let i = 0; i < 8; i++) card(m, [(r() - 0.5) * 1.1, 1.18 + r() * 0.12, (r() - 0.5) * 1.1], [0, -1, 0], 0.6, CELL.leaf, lin(WHITE), r);
  },
  fern(m, r) { for (let i = 0; i < 9; i++) frond(m, [0, 0.08, 0], i * 0.698 + r() * 0.3, 1.05 + r() * 0.45, 0.3, 1.05 + r() * 0.3, 0.95 + r() * 0.3, CELL.fern, 0x33602a, 0x9ec356, 3); },
  bigleaf(m, r) { for (let i = 0; i < 8; i++) { const a = i * 0.785 + r() * 0.4, k = i % 2 ? 0.75 : 1.1; tube(m, [0, 0, 0], [Math.cos(a) * 0.3 * k, 0.75 * k, Math.sin(a) * 0.3 * k], 0.03, 0.02, 3, 0x5c8038); frond(m, [Math.cos(a) * 0.3 * k, 0.75 * k, Math.sin(a) * 0.3 * k], a, 0.95, 0.27, 0.6, 0.85, CELL.solid, 0x2f6b34, 0x86b84a, 4); } },
  jungleBush(m, r) { for (const [x, y, z, s] of [[0, 0.7, 0, 0.8], [0.6, 0.5, 0.3, 0.55], [-0.45, 0.45, 0.45, 0.5]]) cluster(m, r, [x, y, z], s, 0.85, 17, 0.9, CELL.leaf, 0x2a5426, 0x93b545); },
  grass(m, r) { blades(m, r, 9, 0.62, 0.04, 0.26, 0x4d7230, 0xb3c561); },
  reed(m, r) { blades(m, r, 14, 1.7, 0.035, 0.3, 0x5d7436, 0xc2b76a); for (let i = 0; i < 3; i++) { const x = (r() - 0.5) * 0.4, z = (r() - 0.5) * 0.4; tube(m, [x, 0, z], [x, 1.6, z], 0.015, 0.015, 3, 0x7a8a45); tube(m, [x, 1.4, z], [x, 1.75, z], 0.05, 0.05, 5, 0x6b452a); } },
  dryGrass(m, r) { blades(m, r, 10, 0.55, 0.022, 0.22, 0x8f7d58, 0xdcc894); },
};
const GRASSY = new Set(['grass', 'reed', 'dryGrass']);

function rockGeometry(seed, top) {
  const r = rng(seed), m = new Mesher(), seg = 9, rings = [[0, 1.0], [0.45, 1.03], [0.85, 0.96], [1, 0.74]];
  const P = rings.map(([y, R]) => Array.from({ length: seg }, (_, j) => { const a = (j / seg) * 6.283, q = R * (0.94 + r() * 0.11); return [Math.cos(a) * q, y - (y && y < 1 ? r() * 0.1 : 0), -Math.sin(a) * q]; }));
  const base = 0xffffff, dark = shade(base, 0.62), mid = shade(base, 0.86);
  for (let i = 0; i < 3; i++) for (let j = 0; j < seg; j++) { const k = (j + 1) % seg, a = i < 2 ? [i ? mid : dark, i ? mid : dark, lin(base), lin(base)] : [lin(base), lin(base), top, top]; m.poly('rock', [P[i][j], P[i][k], P[i + 1][k], P[i + 1][j]], null, a); }
  for (let j = 0; j < seg; j++) m.poly('rock', [P[3][j], P[3][(j + 1) % seg], [0, 1.0, 0]], null, top);
  return m.geometry('rock');
}

export function createFoliage(map, fogUniforms = null) {
  const group = new THREE.Group(), disposables = [], thin = [], wind = { value: 0 }, city = map.id === 'city';
  const atlas = leafAtlas();
  const leaf = new THREE.MeshLambertMaterial({ map: atlas, alphaTest: 0.45, vertexColors: true, side: THREE.DoubleSide });
  leaf.onBeforeCompile = (s) => {
    s.uniforms.uWind = wind;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec2 wp = instanceMatrix[3].xz; float wh = min(position.y, 14.); float amp = wh * (wh < 2.5 ? .035 : .012);
        transformed.x += sin(uWind * 1.4 + wp.x * .35 + position.y * .6) * amp + sin(uWind * 3.1 + position.x * 2. + position.z * 2.) * .012 * min(wh, 1.);
        transformed.z += cos(uWind * 1.1 + wp.y * .3 + position.y * .5) * amp;
      #endif`);
    // Keep the outward normal on both sides of a card so crowns stay evenly lit.
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  leaf.customProgramCacheKey = () => 'foliage-leaf';
  const rock = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  if (fogUniforms) {
    patchHeightFog(leaf, fogUniforms, 'leaf-hf');
    patchHeightFog(rock, fogUniforms, 'rock-hf');
  }
  disposables.push(atlas, leaf, rock);

  const groups = new Map(), add = (key, item) => { if (!groups.has(key)) groups.set(key, []); groups.get(key).push(item); };
  for (const p of map.props) if (p.type === 'tree' || p.type === 'bush') add(`${p.kind}:${p.v || 0}`, p); else if (p.type === 'rock') add(`rock:${p.v}`, p);
  const r = rng(11);
  // Grass is scenery only, so it is grown here instead of being part of the shared map data
  if (!city) for (let i = 0; i < 15000; i++) {
    const x = (r() * 2 - 1) * (map.half - 0.6), z = (r() * 2 - 1) * (map.half - 0.6);
    if (map.groundType(x, z) === 'grass' && map.groundType(x + 0.4, z) === 'grass' && map.groundType(x - 0.4, z) === 'grass') add(`grass:${i % 2}`, { x, y: map.heightAt(x, z) - 0.04, z, ry: r() * 6.28, s: 0.55 + r() * r() * 0.9 });
  }
  // Forest on top of the cliffs; scenery only
  if (!city) for (let i = 0; i < 130; i++) { const s = i % 4, a = -map.half - 8 + r() * (map.half * 2 + 16), o = map.half + 3 + r() * 16, k = r(); const p = s === 0 ? [a, -o] : s === 1 ? [a, o] : s === 2 ? [-o, a] : [o, a]; add(`${k < 0.7 ? 'kapok' : 'palm'}:${i % 2}`, { x: p[0], y: k < 0.7 ? 2 : 7.5, z: p[1], ry: r() * 6, s: 0.8 + r() * 0.5 }); }

  const M = new THREE.Matrix4(), Qt = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), col = new THREE.Color();
  for (const [key, list] of groups) {
    const [kind, v] = key.split(':'), isRock = kind === 'rock';
    let geo;
    if (isRock) geo = rockGeometry(40 + +v, lin(city ? WHITE : 0x8fa055));
    else { const m = new Mesher(); BUILD[kind](m, rng(100 + +v * 17 + kind.length)); geo = m.geometry('leaf'); }
    const mesh = new THREE.InstancedMesh(geo, isRock ? rock : leaf, list.length);
    list.forEach((p, i) => {
      Qt.setFromAxisAngle(Y, p.ry); P.set(p.x, p.y, p.z); if (isRock) S.set(p.r, p.h, p.r); else S.setScalar(p.s);
      mesh.setMatrixAt(i, M.compose(P, Qt, S));
      if (isRock) col.set(p.c ?? (city ? 0x9a9ca3 : 0x9a947c)).multiplyScalar(0.88 + r() * 0.24); else { const b = 0.84 + r() * 0.3; col.setRGB(b * (0.93 + r() * 0.16), b, b * (0.9 + r() * 0.12)); }
      mesh.setColorAt(i, col);
    });
    mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = !GRASSY.has(kind);
    if (GRASSY.has(kind)) thin.push([mesh, list.length]);
    group.add(mesh); disposables.push(geo, mesh);
  }
  return {
    group, update(t) { wind.value = t; },
    setQuality(q) { for (const [m, n] of thin) m.count = Math.ceil(n * (q === 'low' ? 0.35 : q === 'medium' ? 0.7 : 1)); },
    dispose() { disposables.forEach((d) => d.dispose()); },
  };
}
