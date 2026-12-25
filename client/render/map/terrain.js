// The ground as tiles with levels of detail in one vertex buffer. A tile is drawn with the coarsest grid that is less than about
// a pixel wrong from here; skirts around the tiles hide the seams between two levels.
import * as THREE from 'three';
import { ChunkMesh, zoomOf } from './chunks.js';

const TILE = 64, STEPS = [1, 2, 4, 8, 16, 64];

export function createTerrain(map, material) {
  const n = map.half * 2, v = n + 1, H = new Float32Array(v * v), tiles = [], size = n % TILE ? n / Math.round(n / TILE) : TILE, usable = size % 1 === 0 ? size : n;
  for (let j = 0, p = 0; j < v; j++) for (let i = 0; i < v; i++) H[p++] = map.heightAt(i - map.half, j - map.half);
  const count = n / usable, steps = STEPS.filter((s) => usable % s === 0), h = (i, j) => H[j * v + i], c = (a) => Math.max(0, Math.min(n, a));

  const rim = count * count * usable * 4, pos = new Float32Array((v * v + rim) * 3), nor = new Int8Array((v * v + rim) * 4), uv = new Float32Array((v * v + rim) * 2);
  const put = (k, i, j, down) => {
    pos[k * 3] = i - map.half; pos[k * 3 + 1] = h(i, j) - down; pos[k * 3 + 2] = j - map.half; uv[k * 2] = i / n; uv[k * 2 + 1] = 1 - j / n;
    const dx = (h(c(i + 1), j) - h(c(i - 1), j)) / (c(i + 1) - c(i - 1)), dz = (h(i, c(j + 1)) - h(i, c(j - 1))) / (c(j + 1) - c(j - 1)), l = 127 / Math.hypot(dx, 1, dz);
    nor[k * 4] = -dx * l; nor[k * 4 + 1] = l; nor[k * 4 + 2] = -dz * l;
  };
  for (let j = 0, k = 0; j < v; j++) for (let i = 0; i < v; i++) put(k++, i, j, 0);

  const idx = [];
  let next = v * v;
  for (let tj = 0; tj < count; tj++) for (let ti = 0; ti < count; ti++) {
    const i0 = ti * usable, j0 = tj * usable, tile = { b: [i0 - map.half, Infinity, j0 - map.half, i0 + usable - map.half, -Infinity, j0 + usable - map.half], lods: [] };
    for (let j = 0; j <= usable; j++) for (let i = 0; i <= usable; i++) { const y = h(i0 + i, j0 + j); if (y < tile.b[1]) tile.b[1] = y; if (y > tile.b[4]) tile.b[4] = y; }
    // The skirt: every metre of the outline once more, a little lower.
    const ring = [];
    for (let s = 0; s < usable; s++) ring.push([i0 + s, j0]);
    for (let s = 0; s < usable; s++) ring.push([i0 + usable, j0 + s]);
    for (let s = usable; s > 0; s--) ring.push([i0 + s, j0 + usable]);
    for (let s = usable; s > 0; s--) ring.push([i0, j0 + s]);
    const first = next, drop = Math.min(3, 0.25 + (tile.b[4] - tile.b[1]) * 0.2);
    for (const [i, j] of ring) put(next++, i, j, drop);
    for (const s of steps) {
      let err = 0;
      if (s > 1) for (let j = 0; j <= usable; j++) for (let i = 0; i <= usable; i++) {
        const a = Math.min(usable - s, Math.floor(i / s) * s), b = Math.min(usable - s, Math.floor(j / s) * s), fu = (i - a) / s, fv = (j - b) / s;
        const A = h(i0 + a, j0 + b), B = h(i0 + a + s, j0 + b), C = h(i0 + a, j0 + b + s), D = h(i0 + a + s, j0 + b + s);
        const y = fu + fv <= 1 ? A + (B - A) * fu + (C - A) * fv : D + (C - D) * (1 - fu) + (B - D) * (1 - fv);
        err = Math.max(err, Math.abs(y - h(i0 + i, j0 + j)));
      }
      if (err < 0.004 && tile.lods.length) tile.lods.pop(); // the finer grid shows nothing more
      const start = idx.length;
      for (let j = 0; j < usable; j += s) for (let i = 0; i < usable; i += s) {
        const a = (j0 + j) * v + i0 + i, b = a + s, d = a + s * v, e = d + s;
        idx.push(a, d, b, b, d, e);
      }
      for (let q = 0; q < ring.length; q += s) {
        const [ai, aj] = ring[q], [bi, bj] = ring[(q + s) % ring.length], a = aj * v + ai, b = bj * v + bi, al = first + q, bl = first + (q + s) % ring.length;
        idx.push(a, b, al, b, bl, al);
      }
      tile.lods.push({ err, start, count: idx.length - start });
    }
    tiles.push(tile);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));

  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), box = new THREE.Box3();
  let fine = 1;
  const mesh = new ChunkMesh(geo, material, tiles.length, (camera, shadow, push) => {
    const cam = shadow ?? camera, w = camera.matrixWorld.elements, zoom = zoomOf(camera) * fine;
    frustum.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const t of tiles) {
      const b = t.b;
      box.min.set(b[0], b[1] - 3, b[2]); box.max.set(b[3], b[4], b[5]);
      if (!frustum.intersectsBox(box)) continue;
      const d = Math.hypot(Math.max(b[0] - w[12], 0, w[12] - b[3]), Math.max(b[1] - w[13], 0, w[13] - b[4]), Math.max(b[2] - w[14], 0, w[14] - b[5])) / zoom, allowed = Math.max(0.012, d * 0.0022);
      let k = t.lods.length - 1;
      while (k > 0 && t.lods[k].err > allowed) k--;
      push(t.lods[k].start, t.lods[k].count);
    }
  });
  mesh.receiveShadow = true;
  return { mesh, setQuality(q) { fine = q === 'low' ? 0.4 : q === 'medium' ? 0.7 : 1; } };
}
