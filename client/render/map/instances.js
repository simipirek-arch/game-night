// Trees, bushes, rocks and grass: instances kept per cell of the map. Whenever the view changes, the cells in view are copied into the
// buffers of the right level of detail, so a forest costs a few draw calls per kind and nothing behind the camera is drawn.
import * as THREE from 'three';
import { Mesher } from './mesh.js';
import { zoomOf } from './chunks.js';

const CELL = 32, CAST = 11; // a tree this far beyond the edge of the picture may throw its shadow into it

/** Mesher for distant plants: fewer but larger leaf cards, thin twigs left out. lean = 1 or 2. */
class LeanMesher extends Mesher {
  constructor(lean) { super(); this.lean = lean; this.every = lean === 1 ? 3 : 7; this.nth = 0; }
  poly(mat, pts, uvs, cols, normals) {
    const card = uvs && !this.strip && (uvs[0][0] !== uvs[2][0] || uvs[0][1] !== uvs[2][1]) && pts.length === 4;
    if (card) {
      if (this.nth++ % this.every) return;
      const k = Math.sqrt(this.every) * 0.92, c = [0, 1, 2].map((i) => (pts[0][i] + pts[1][i] + pts[2][i] + pts[3][i]) / 4);
      pts = pts.map((p) => p.map((v, i) => c[i] + (v - c[i]) * k));
    }
    super.poly(mat, pts, uvs, cols, normals);
  }
  tube(mat, a, b, r0, r1, seg, color, opt) { if (Math.max(r0, r1) < 0.035 * this.lean) return; super.tube(mat, a, b, r0, r1, this.lean === 1 ? Math.min(seg, 5) : 3, color, opt); }
  ball(mat, x, y, z, r, color, sy, seg) { super.ball(mat, x, y, z, r, color, sy, this.lean === 1 ? 6 : 5); }
}
/** Three geometries of a plant, from near to far. build(mesher, random) is called with the same random numbers. */
export function plantLods(build, random, levels = 3) {
  return Array.from({ length: levels }, (_, i) => { const m = i ? new LeanMesher(i) : new Mesher(); build(m, random()); return m.geometry('leaf'); });
}

export function createInstances(half) {
  const group = new THREE.Group(), kinds = [], frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), seen = new Float64Array(16), box = new THREE.Box3();
  let share = 1, reachK = 1, stale = true;

  /**
   * One kind of plant. lods = geometries; far = distances at which the next one takes over; reach = drawn up to here;
   * items = [{matrix: Matrix4 as array of 16, color: [r, g, b], x, z}]; thin = fewer of them at lower quality.
   */
  function add({ lods, material, items, shadow = true, far = [34, 95], reach = Infinity, thin = false, height = 8 }) {
    const n = items.length, cells = new Map(), mats = new Float32Array(n * 16), cols = new Float32Array(n * 3);
    for (const it of items) { const key = `${Math.floor((it.x + half) / CELL)},${Math.floor((it.z + half) / CELL)}`; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(it); }
    const kind = { lods: [], cells: [], mats, cols, far, reach, thin, shadow };
    let at = 0;
    for (const list of cells.values()) {
      const c = { at, n: list.length, b: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], lod: -1 };
      for (const it of list) { mats.set(it.matrix, at * 16); cols.set(it.color, at * 3); at++; const y = it.matrix[13]; c.b[0] = Math.min(c.b[0], it.x); c.b[3] = Math.max(c.b[3], it.x); c.b[2] = Math.min(c.b[2], it.z); c.b[5] = Math.max(c.b[5], it.z); c.b[1] = Math.min(c.b[1], y); c.b[4] = Math.max(c.b[4], y); }
      const pad = height * 0.45; c.b[0] -= pad; c.b[2] -= pad; c.b[3] += pad; c.b[5] += pad; c.b[1] -= 1; c.b[4] += height * 1.5;
      kind.cells.push(c);
    }
    lods.forEach((geo, i) => {
      const mesh = new THREE.InstancedMesh(geo, material, n);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = shadow && i === 0;
      kind.lods.push(mesh); group.add(mesh);
    });
    kinds.push(kind); stale = true;
  }

  function update(camera) {
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const e = pv.elements;
    let same = !stale;
    for (let i = 0; i < 16; i++) if (Math.abs(seen[i] - e[i]) > 1e-4) { same = false; break; }
    if (same) return;
    for (let i = 0; i < 16; i++) seen[i] = e[i];
    frustum.setFromProjectionMatrix(pv);
    const w = camera.matrixWorld.elements, x = w[12], y = w[13], z = w[14], zoom = zoomOf(camera) * reachK;
    for (const kind of kinds) {
      let changed = stale;
      for (const c of kind.cells) {
        const b = c.b, dx = Math.max(b[0] - x, 0, x - b[3]), dy = Math.max(b[1] - y, 0, y - b[4]), dz = Math.max(b[2] - z, 0, z - b[5]), d = Math.hypot(dx, dy, dz) / zoom;
        let lod = -1;
        if (d < kind.reach) {
          lod = 0;
          while (lod < kind.lods.length - 1 && d > kind.far[lod]) lod++;
          const pad = lod || !kind.shadow ? 0 : CAST;
          box.min.set(b[0] - pad, b[1], b[2] - pad); box.max.set(b[3] + pad, b[4], b[5] + pad);
          if (!frustum.intersectsBox(box)) lod = -1;
        }
        if (lod !== c.lod) { c.lod = lod; changed = true; }
      }
      if (!changed) continue;
      kind.lods.forEach((mesh, i) => {
        let n = 0;
        const m = mesh.instanceMatrix.array, q = mesh.instanceColor.array;
        for (const c of kind.cells) {
          if (c.lod !== i) continue;
          const k = kind.thin ? Math.ceil(c.n * share) : c.n;
          m.set(kind.mats.subarray(c.at * 16, (c.at + k) * 16), n * 16); q.set(kind.cols.subarray(c.at * 3, (c.at + k) * 3), n * 3);
          n += k;
        }
        mesh.count = n; mesh.visible = n > 0;
        for (const [a, size] of [[mesh.instanceMatrix, 16], [mesh.instanceColor, 3]]) { a.clearUpdateRanges(); if (n) { a.addUpdateRange(0, n * size); a.needsUpdate = true; } }
      });
    }
    stale = false;
  }
  return {
    group, add, update,
    setQuality(q) { share = q === 'low' ? 0.35 : q === 'medium' ? 0.7 : 1; reachK = q === 'low' ? 0.5 : q === 'medium' ? 0.75 : q === 'ultra' ? 1.4 : 1; stale = true; },
    dispose() { for (const k of kinds) for (const m of k.lods) { m.geometry.dispose(); m.dispose(); } kinds.length = 0; },
  };
}

// ---- Grass around the player ----------------------------------------------------------------------------------

const PATCH = 16;
/** What stands on or hangs over the ground, in half metres: no grass grows there. */
export function coverRaster(map) {
  const n = map.half * 4, bits = new Uint8Array(n * n), at = (v) => Math.max(0, Math.min(n - 1, Math.floor((v + map.half) * 2)));
  for (const c of map.colliders) {
    const cyl = c.t === 'cyl', x0 = cyl ? c.x - c.r : c.min[0], x1 = cyl ? c.x + c.r : c.max[0], z0 = cyl ? c.z - c.r : c.min[2], z1 = cyl ? c.z + c.r : c.max[2], y0 = cyl ? c.y0 : c.min[1], y1 = cyl ? c.y1 : c.max[1];
    if (cyl && c.r < 0.25 || x1 < -map.half || x0 > map.half || z1 < -map.half || z0 > map.half) continue;
    const h = map.heightAt((x0 + x1) / 2, (z0 + z1) / 2);
    if (y1 < h + 0.01 || y0 > h + 14) continue;
    for (let j = at(z0 - 0.15), J = at(z1 + 0.15), i0 = at(x0 - 0.15), i1 = at(x1 + 0.15) + 1; j <= J; j++) bits.fill(1, j * n + i0, j * n + i1);
  }
  for (const p of map.props) { // floors without a collider
    if (p.type === 'in_floor') {
      const hw = (p.w ?? 0) / 2, hd = (p.d ?? 0) / 2;
      if (hw > 0 && hd > 0) for (let j = at(p.z - hd), J = at(p.z + hd), i0 = at(p.x - hw), i1 = at(p.x + hw) + 1; j <= J; j++) bits.fill(1, j * n + i0, j * n + i1);
      continue;
    }
    if (p.type !== 'box' || p.sy > 0.25 || p.sx * p.sz < 5 || p.y > map.heightAt(p.x, p.z) + 0.2) continue;
    for (let j = at(p.z - p.sz / 2), J = at(p.z + p.sz / 2), i0 = at(p.x - p.sx / 2), i1 = at(p.x + p.sx / 2) + 1; j <= J; j++) bits.fill(1, j * n + i0, j * n + i1);
  }
  return (x, z) => bits[at(z) * n + at(x)] === 1;
}

/**
 * layers = [{lods: [near, far], density (per m2), grows(x, z), scale: [from, to], tint}]. Every patch is made from its own random numbers
 * when the player comes near, so the grass is the same whenever one returns.
 */
export function createGrass(map, material, layers, random) {
  const group = new THREE.Group(), covered = coverRaster(map), patches = new Map(), NEAR = 26, FAR = 62, MOST = Math.ceil((FAR * 2) / PATCH + 2) ** 2;
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), box = new THREE.Box3(), wanted = [];
  let share = 1, reach = FAR, dirty = true;
  const seen = new Float64Array(16);
  for (const l of layers) {
    l.per = Math.ceil(PATCH * PATCH * l.density);
    l.meshes = l.lods.map((geo, i) => {
      const n = l.per * (i ? MOST >> 1 : 30), mesh = new THREE.InstancedMesh(geo, material, n);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.userData.most = n;
      group.add(mesh);
      return mesh;
    });
  }
  function grow(i, j) {
    const r = random(((i * 73856093) ^ (j * 19349663)) >>> 0), x0 = i * PATCH - map.half, z0 = j * PATCH - map.half, p = { i, j, sets: [], y0: Infinity, y1: -Infinity, near: 0 };
    for (const l of layers) {
      const m = new Float32Array(l.per * 16), c = new Float32Array(l.per * 3);
      let n = 0;
      for (let k = 0; k < l.per; k++) {
        const x = x0 + r() * PATCH, z = z0 + r() * PATCH, a = r() * 6.283, s = l.scale[0] + r() * r() * (l.scale[1] - l.scale[0]), b = 0.86 + r() * 0.26, g = r();
        if (covered(x, z) || !l.grows(x, z)) continue;
        const y = map.heightAt(x, z) - 0.04, co = Math.cos(a) * s, si = Math.sin(a) * s;
        m[n * 16] = co; m[n * 16 + 2] = -si; m[n * 16 + 5] = s; m[n * 16 + 8] = si; m[n * 16 + 10] = co; m[n * 16 + 12] = x; m[n * 16 + 13] = y; m[n * 16 + 14] = z; m[n * 16 + 15] = 1;
        c[n * 3] = b * (0.94 + g * 0.14) * l.tint[0]; c[n * 3 + 1] = b * l.tint[1]; c[n * 3 + 2] = b * (0.91 + g * 0.12) * l.tint[2];
        p.y0 = Math.min(p.y0, y); p.y1 = Math.max(p.y1, y); n++;
      }
      p.sets.push({ m: m.slice(0, n * 16), c: c.slice(0, n * 3), n });
    }
    return p;
  }
  const last = (map.half * 2) / PATCH - 1;
  function update(camera, budget = 2) {
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const e = pv.elements;
    if (!dirty && e.every((v, i) => Math.abs(v - seen[i]) < 1e-4)) return;
    e.forEach((v, i) => { seen[i] = v; });
    dirty = false;
    frustum.setFromProjectionMatrix(pv);
    const w = camera.matrixWorld.elements, x = w[12], z = w[14], ci = Math.floor((x + map.half) / PATCH), cj = Math.floor((z + map.half) / PATCH), R = Math.ceil(reach / PATCH);
    wanted.length = 0;
    for (let j = Math.max(0, cj - R); j <= Math.min(last, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(last, ci + R); i++) {
      const x0 = i * PATCH - map.half, z0 = j * PATCH - map.half, d = Math.hypot(Math.max(x0 - x, 0, x - x0 - PATCH), Math.max(z0 - z, 0, z - z0 - PATCH));
      if (d < reach) wanted.push([d, i, j]);
    }
    wanted.sort((a, b) => a[0] - b[0]);
    const counts = layers.map(() => [0, 0]);
    for (const [d, i, j] of wanted) {
      const key = j * 4096 + i;
      let p = patches.get(key);
      if (!p) { if (budget-- <= 0) { dirty = true; continue; } patches.set(key, p = grow(i, j)); }
      p.d = d;
      if (p.y0 === Infinity) continue;
      const x0 = i * PATCH - map.half, z0 = j * PATCH - map.half;
      box.min.set(x0 - 0.5, p.y0, z0 - 0.5); box.max.set(x0 + PATCH + 0.5, p.y1 + 1.4, z0 + PATCH + 0.5);
      if (!frustum.intersectsBox(box)) continue;
      const lod = d < NEAR ? 0 : 1, k = share * (d > reach * 0.72 ? 0.5 : 1);
      layers.forEach((l, q) => {
        const mesh = l.meshes[lod], s = p.sets[q]; if (!mesh) return; // things with one mesh are too small to be seen from afar
        const at = counts[q][lod], n = Math.min(Math.ceil(s.n * k), mesh.userData.most - at);
        if (n <= 0) return;
        mesh.instanceMatrix.array.set(s.m.subarray(0, n * 16), at * 16); mesh.instanceColor.array.set(s.c.subarray(0, n * 3), at * 3);
        counts[q][lod] = at + n;
      });
    }
    layers.forEach((l, q) => l.meshes.forEach((mesh, i) => {
      const n = mesh.count = counts[q][i]; mesh.visible = n > 0;
      for (const [a, size] of [[mesh.instanceMatrix, 16], [mesh.instanceColor, 3]]) { a.clearUpdateRanges(); if (n) { a.addUpdateRange(0, n * size); a.needsUpdate = true; } }
    }));
    if (patches.size > MOST * 2) for (const [key, p] of patches) if (Math.hypot(p.i * PATCH - map.half - x, p.j * PATCH - map.half - z) > FAR * 2) patches.delete(key);
  }
  return {
    group, update,
    setQuality(q) { share = q === 'low' ? 0.3 : q === 'medium' ? 0.65 : 1; reach = q === 'low' ? 30 : q === 'medium' ? 46 : FAR; dirty = true; },
    dispose() { patches.clear(); for (const l of layers) for (const m of l.meshes) { m.geometry.dispose(); m.dispose(); } },
  };
}
