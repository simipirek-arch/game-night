// Pooled solid bits (debris, feathers, cartridge cases), one instanced draw call per pool.
import * as THREE from 'three';
import { random } from './shared.js';

export const PX = 0, PY = 1, PZ = 2, VX = 3, VY = 4, VZ = 5, AGE = 6, LIFE = 7, SX = 8, SY = 9, SZ = 10, DRAG = 11, GRAVITY = 12,
  RX = 13, RY = 14, RZ = 15, SPIN = 16, FLOOR = 17, FLUTTER = 18, CR = 19, BOUNCE = 22;
const STRIDE = 23;
const _matrix = new THREE.Matrix4(), _quat = new THREE.Quaternion(), _euler = new THREE.Euler(), _pos = new THREE.Vector3(), _scale = new THREE.Vector3(), _color = new THREE.Color();

export class Solids {
  constructor(scene, name, geometry, capacity, params) {
    this.data = new Float32Array(capacity * STRIDE);
    this.capacity = capacity; this.count = 0; this.cursor = 0;
    this.mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...params }), capacity);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    for (const a of [this.mesh.instanceMatrix, this.mesh.instanceColor]) a.setUsage(THREE.DynamicDrawUsage);
    this.mesh.name = name; this.mesh.count = 0; this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  spawn(p, life, sx, sy, sz, hex) {
    const index = this.count < this.capacity ? this.count++ : this.cursor++ % this.capacity, o = index * STRIDE, d = this.data;
    d.fill(0, o, o + STRIDE);
    d[o + PX] = p.x; d[o + PY] = p.y; d[o + PZ] = p.z; d[o + LIFE] = life; d[o + SX] = sx; d[o + SY] = sy; d[o + SZ] = sz;
    d[o + RX] = random(0, 6.28); d[o + RY] = random(0, 6.28); d[o + RZ] = random(0, 6.28); d[o + FLOOR] = -1e9; d[o + BOUNCE] = 0.35;
    _color.setHex(hex).toArray(d, o + CR);
    return o;
  }
  velocity(o, x, y, z) { const d = this.data; d[o + VX] = x; d[o + VY] = y; d[o + VZ] = z; }

  update(dt) {
    const d = this.data, colors = this.mesh.instanceColor.array, matrices = this.mesh.instanceMatrix.array;
    for (let i = 0; i < this.count; i++) {
      const o = i * STRIDE;
      d[o + AGE] += dt;
      while (d[o + AGE] >= d[o + LIFE]) {
        this.count--;
        if (i >= this.count) break;
        d.copyWithin(o, this.count * STRIDE, (this.count + 1) * STRIDE);
        d[o + AGE] += dt;
      }
      if (i >= this.count) break;
      const t = d[o + AGE] / d[o + LIFE], slow = Math.exp(-d[o + DRAG] * dt), flutter = d[o + FLUTTER];
      d[o + VX] *= slow; d[o + VZ] *= slow; d[o + VY] = d[o + VY] * slow - d[o + GRAVITY] * dt;
      d[o + PX] += d[o + VX] * dt; d[o + PY] += d[o + VY] * dt; d[o + PZ] += d[o + VZ] * dt;
      if (d[o + PY] < d[o + FLOOR]) { // bounce, then lie still
        d[o + PY] = d[o + FLOOR];
        d[o + VY] = Math.abs(d[o + VY]) < 0.6 ? 0 : Math.abs(d[o + VY]) * d[o + BOUNCE]; d[o + VX] *= 0.6; d[o + VZ] *= 0.6; d[o + SPIN] *= 0.45;
      }
      d[o + RX] += d[o + SPIN] * dt; d[o + RY] += d[o + SPIN] * 0.7 * dt;
      if (flutter && d[o + PY] > d[o + FLOOR] + 0.03) {
        const s = Math.sin(d[o + AGE] * 5 + o);
        d[o + PX] += s * flutter * dt; d[o + RZ] = s * 0.9;
      }
      const size = Math.min(1, (1 - t) * 4);
      _matrix.compose(_pos.set(d[o], d[o + 1], d[o + 2]), _quat.setFromEuler(_euler.set(d[o + RX], d[o + RY], d[o + RZ])), _scale.set(d[o + SX] * size, d[o + SY] * size, d[o + SZ] * size));
      _matrix.toArray(matrices, i * 16);
      for (let c = 0; c < 3; c++) colors[i * 3 + c] = d[o + CR + c];
    }
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    this.#upload(this.mesh.instanceMatrix, 16); this.#upload(this.mesh.instanceColor, 3);
  }
  #upload(a, size) { a.clearUpdateRanges(); if (this.count > 0) { a.addUpdateRange(0, this.count * size); a.needsUpdate = true; } }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}

export function featherGeometry() { // a bent leaf, about 1 unit long
  const p = [0, 0, -0.5, 0.24, 0.05, -0.1, 0, 0.0, 0, -0.24, 0.05, -0.1, 0.2, 0.12, 0.25, -0.2, 0.12, 0.25, 0, 0.18, 0.5];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 2, 1, 4, 2, 5, 3, 2, 4, 6, 2, 6, 5]);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}
