// Light of lamps, fires and crystals without real lights: a picture of the map from above that holds the colour of the light at every
// half metre and the height it comes from. Walls stop it. Rooms and caves without a lamp get a faint light, so that nobody stands in the dark.
import * as THREE from 'three';
import { lin } from './mesh.js';
import { roofRaster } from './props.js';

/** type -> [colour, height above the prop, radius, strength]; p.c = the prop brings its own colour. */
const SOURCES = {
  lm_lantern: [0xffc878, -0.3, 6.5, 0.9], lm_chandelier: [0xffc070, -0.8, 8, 1.2], lampion: [0xffb050, -0.2, 7.5, 1.1], crystal: ['c', 0.8, 6.5, 0.8], lm_cave_crystals: ['c', 0.9, 7, 0.9],
  campfire: [0xff8a30, 0.6, 7, 1.2], lm_campfire: [0xff8a30, 0.6, 7, 1.2], torch: [0xff9a38, 1.9, 6, 0.9], lm_torch: [0xff9438, 0.5, 6, 0.9], lm_fire_bowl: [0xff8a30, 1.2, 7, 1.1], lm_brazier: [0xff8a30, 1.1, 7, 1.1], lm_tiled_stove: [0xff9a48, 0.9, 6, 0.9],
  shopkit: [0xffc070, 1.9, 6, 0.9], shopfit: [0xffc070, 1.9, 6, 0.9], stall: [0xffc070, 1.9, 4.5, 0.7], busStop: [0xe8f0ff, 2.2, 4, 0.7], lm_mall_kiosk: [0xffd8a0, 2.4, 7, 1], lamp: [0xffb860, 4.6, 7, 0.45], lamp2: [0xffb860, 4.1, 7, 0.45], xmasTree: [0xffc060, 3, 12, 0.7],
};
const FALLBACK = [0xffd2a0, 5.5, 0.42]; // rooms without any light

export function createLightmap(map) {
  const n = Math.min(1024, map.half * 4), k = n / (map.half * 2), sum = new Float32Array(n * n * 4), roofed = roofRaster(map), at = (v) => Math.floor((v + map.half) * k), lights = [], weight = new Float32Array(n * n);
  for (const p of map.props) {
    const s = SOURCES[p.type]; if (!s) continue;
    if (p.type === 'shopkit' || p.type === 'shopfit') { const f = p.ry; lights.push([p.x + Math.sin(f) * 1.3, p.y + s[1], p.z + Math.cos(f) * 1.3, s[2], s[3], lin(s[0])]); continue; }
    lights.push([p.x, p.y + s[1], p.z, s[2], s[3], lin(s[0] === 'c' ? p.c ?? 0x4ef0a8 : s[0])]);
  }
  // Covered places far from all of these
  const cell = 6, near = new Set(), key = (x, z) => Math.floor(x / cell) * 4096 + Math.floor(z / cell);
  for (const [x, , z] of lights) near.add(key(x, z));
  for (let z = -map.half + 2; z < map.half; z += 4) for (let x = -map.half + 2; x < map.half; x += 4) {
    if (near.has(key(x, z)) || !roofed(x, z) || !roofed(x + 1, z + 1)) continue;
    const y = map.heightAt(x, z); near.add(key(x, z)); lights.push([x, y + 2, z, FALLBACK[1], FALLBACK[2], lin(FALLBACK[0])]);
  }
  // What stops light: boxes higher than a table, in buckets of 16 m
  const B = 16, walls = new Map(), bk = (i, j) => i * 512 + j, bi = (v) => Math.floor((v + map.half) / B);
  for (const c of map.colliders) if (c.min && c.max[1] - c.min[1] > 1.2) for (let i = bi(c.min[0]); i <= bi(c.max[0]); i++) for (let j = bi(c.min[2]); j <= bi(c.max[2]); j++) { const q = bk(i, j); if (!walls.has(q)) walls.set(q, []); walls.get(q).push(c); }
  for (const [x, y, z, R, power, col] of lights) {
    const w = Math.ceil(R * k), S = 2 * w + 1, ci = at(x), cj = at(z), solid = new Uint8Array(S * S), seen = new Set();
    for (let i = bi(x - R); i <= bi(x + R); i++) for (let j = bi(z - R); j <= bi(z + R); j++) for (const c of walls.get(bk(i, j)) ?? []) {
      if (seen.has(c) || c.min[1] > y - 0.4 || c.max[1] < y - 0.2) continue;
      seen.add(c);
      const i0 = Math.max(0, at(c.min[0] + 0.02) - ci + w), i1 = Math.min(S - 1, at(c.max[0] - 0.02) - ci + w), j0 = Math.max(0, at(c.min[2] + 0.02) - cj + w), j1 = Math.min(S - 1, at(c.max[2] - 0.02) - cj + w);
      for (let b = j0; b <= j1; b++) for (let a = i0; a <= i1; a++) solid[b * S + a] = 1;
    }
    for (let b = -w; b <= w; b++) for (let a = -w; a <= w; a++) {
      const i = ci + a, j = cj + b, d = Math.hypot(a, b) / k;
      if (d > R || i < 0 || j < 0 || i >= n || j >= n) continue;
      const steps = Math.max(Math.abs(a), Math.abs(b)); let free = true;
      for (let s = 1; s < steps && free; s++) { const u = Math.round((a * s) / steps), v = Math.round((b * s) / steps); if ((u || v) && solid[(v + w) * S + u + w] && Math.hypot(u, v) > 1.5) free = false; }
      if (!free) continue;
      const f = (1 - d / R) ** 1.6 * power, o = (j * n + i) * 4;
      sum[o] += col[0] * f; sum[o + 1] += col[1] * f; sum[o + 2] += col[2] * f; sum[o + 3] += y * f; // the height is weighted, see below
      weight[o >> 2] += f;
    }
  }
  const data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const f = weight[i];
    for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.min(255, Math.sqrt(sum[i * 4 + c] / 2) * 255);
    data[i * 4 + 3] = f > 0 ? Math.min(255, Math.max(0, (sum[i * 4 + 3] / f + 8) * 4)) : 0;
  }
  // Heights spread into the dark cells beside, or the filter would pull them down
  const y = data.slice();
  for (let i = n + 1; i < n * n - n - 1; i++) if (!y[i * 4 + 3]) data[i * 4 + 3] = Math.max(y[i * 4 - 1], y[i * 4 + 7], y[(i - n) * 4 + 3], y[(i + n) * 4 + 3]);
  const texture = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  texture.minFilter = texture.magFilter = THREE.LinearFilter; texture.needsUpdate = true;
  return { uniforms: { uLit: { value: texture }, uLitHalf: { value: map.half } }, count: lights.length, dispose() { texture.dispose(); } };
}
