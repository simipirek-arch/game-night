// Pictures of the things on the map (GADGETS): a few instanced meshes with vertex colours, and one still mesh for everything that never moves.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GADGETS } from '../../shared/defs.js';
import { patchTorch } from './torch.js';

const WOOD = 0x9a6a3c, WOOD_DARK = 0x6b4526, STEEL = 0x8d949b, IRON = 0x4b4f54, RED = 0xc02a1c, RED_DARK = 0x8a1a12, YELLOW = 0xf2b51d, BLACK = 0x1b1b1d, CREAM = 0xefe3c6, HAY = 0xd3ac48, BLUE = 0x2467b5;
const PI = Math.PI, _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3(), _w = new THREE.Quaternion();
const HIDDEN = new THREE.Matrix4().makeScale(1e-4, 1e-4, 1e-4);

/** Collects coloured pieces into one geometry. */
export class Pieces {
  list = [];
  add(geo, color, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0], shade = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    g.deleteAttribute('uv');
    g.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(1, 1, 1)));
    _c.setHex(color);
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 3) { // a little unevenness per triangle, darker towards the ground
      const k = 1 + (Math.sin(i * 12.9 + this.list.length * 7.7) * 0.5) * 0.07 - shade * Math.max(0, 0.5 - g.attributes.position.getY(i));
      for (let j = 0; j < 3; j++) { col[(i + j) * 3] = _c.r * k; col[(i + j) * 3 + 1] = _c.g * k; col[(i + j) * 3 + 2] = _c.b * k; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.list.push(g);
    return this;
  }
  box(w, h, d, color, at, rot, shade) { return this.add(new THREE.BoxGeometry(w, h, d), color, at, rot, shade); }
  tube(r0, r1, h, color, at, rot, seg = 18) { return this.add(new THREE.CylinderGeometry(r0, r1, h, seg), color, at, rot); }
  ring(r, t, color, at, rot = [PI / 2, 0, 0], seg = 24) { return this.add(new THREE.TorusGeometry(r, t, 7, seg), color, at, rot); }
  ball(r, color, at, w = 12, h = 8) { return this.add(new THREE.SphereGeometry(r, w, h), color, at); }
  /** A beam from a to b. */
  beam(a, b, r, color, seg = 7, end = r) {
    _n.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const l = _n.length(), g = new THREE.CylinderGeometry(end, r, l, seg), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, _n.divideScalar(l)));
    return this.add(g, color, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [e.x, e.y, e.z]);
  }
  /** Takes in the pieces of another model, standing at p and turned by yaw. */
  place(other, p, yaw) {
    for (const g of other.list) { const c = g.clone(); c.applyMatrix4(_m.compose(_p.set(...p), _q.setFromAxisAngle(UP, yaw), _s.set(1, 1, 1))); this.list.push(c); }
    return this;
  }
  build() { const g = mergeGeometries(this.list); for (const x of this.list) x.dispose(); g.computeBoundingSphere(); return g; }
}

function barrel() {
  const b = new Pieces();
  b.tube(0.3, 0.3, 0.94, RED, [0, 0.49, 0], undefined, 26);
  for (const y of [0.03, 0.34, 0.65, 0.95]) b.ring(0.302, 0.022, y === 0.03 || y === 0.95 ? IRON : RED_DARK, [0, y, 0], undefined, 28);
  b.tube(0.306, 0.306, 0.2, YELLOW, [0, 0.495, 0], undefined, 26);
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; b.box(0.05, 0.215, 0.012, BLACK, [Math.sin(a) * 0.303, 0.495, Math.cos(a) * 0.303], [0, a, 0.5]); }
  b.tube(0.28, 0.28, 0.02, RED_DARK, [0, 0.95, 0], undefined, 26).tube(0.045, 0.05, 0.05, STEEL, [0.14, 0.975, 0.06]).tube(0.025, 0.025, 0.04, STEEL, [-0.15, 0.97, -0.05]);
  for (const s of [1, -1]) { // a white label with a flame on both sides
    b.box(0.2, 0.19, 0.02, CREAM, [0, 0.8, s * 0.296]);
    b.add(new THREE.ConeGeometry(0.05, 0.14, 4), RED, [0, 0.815, s * 0.303]).ball(0.048, RED, [0, 0.76, s * 0.298], 8, 6);
  }
  return b.build();
}

function crate() {
  const b = new Pieces(), w = 0.86, h = 0.86;
  b.box(w - 0.08, h - 0.08, w - 0.08, WOOD_DARK, [0, h / 2, 0], undefined, 0.3);
  for (let i = 0; i < 5; i++) {
    const t = (i - 2) * 0.165;
    for (const s of [1, -1]) { b.box(0.15, h - 0.08, 0.05, WOOD, [t, h / 2, s * (w / 2 - 0.04)], [0, 0, 0], 0.25); b.box(0.05, h - 0.08, 0.15, WOOD, [s * (w / 2 - 0.04), h / 2, t], [0, 0, 0], 0.25); }
    b.box(0.15, 0.05, w - 0.06, i % 2 ? WOOD : 0xa97a48, [t, h - 0.03, 0]);
  }
  for (const x of [1, -1]) for (const z of [1, -1]) b.box(0.11, h, 0.11, 0x7d5630, [x * (w / 2 - 0.035), h / 2, z * (w / 2 - 0.035)], undefined, 0.3);
  for (const s of [1, -1]) {
    for (const y of [0.07, h - 0.07]) { b.box(w - 0.1, 0.11, 0.04, 0x7d5630, [0, y, s * (w / 2 + 0.005)]); b.box(0.04, 0.11, w - 0.1, 0x7d5630, [s * (w / 2 + 0.005), y, 0]); }
    b.box(0.95, 0.09, 0.03, 0x86602f, [0, h / 2, s * (w / 2)], [0, 0, 0.72]);
    b.box(0.03, 0.09, 0.95, 0x86602f, [s * (w / 2), h / 2, 0], [0.72, 0, 0]);
  }
  // a golden "loot" plate and a cross of straps on the lid
  b.box(w + 0.03, 0.02, 0.1, YELLOW, [0, h + 0.005, 0]).box(0.1, 0.022, w + 0.03, YELLOW, [0, h + 0.005, 0]);
  for (const s of [1, -1]) b.box(0.22, 0.2, 0.03, YELLOW, [0, h - 0.2, s * (w / 2 + 0.02)]).box(0.05, 0.08, 0.035, BLACK, [0, h - 0.21, s * (w / 2 + 0.024)]);
  return b.build();
}

/** open: the jaws lie flat; else they are shut. */
function trap(open) {
  const b = new Pieces(), R = 0.38;
  b.box(1.0, 0.03, 0.07, IRON, [0, 0.03, 0]).box(0.07, 0.03, 0.8, IRON, [0, 0.03, 0]);
  b.tube(0.13, 0.14, 0.03, 0xa3552d, [0, 0.055, 0], undefined, 14).ring(0.1, 0.012, STEEL, [0, 0.075, 0]);
  for (const s of [1, -1]) {
    b.tube(0.05, 0.05, 0.16, STEEL, [s * 0.45, 0.07, 0], [PI / 2, 0, 0], 10);
    const lift = open ? 0.12 : 1.38, N = 9;
    let last = null;
    for (let i = 0; i <= N; i++) {
      const a = i / N * PI, x = Math.cos(a) * R, out = Math.sin(a) * R, p = [x, 0.05 + out * Math.sin(lift), s * out * Math.cos(lift)];
      if (last) b.beam(last, p, 0.02, STEEL, 6);
      last = p;
      if (i > 0 && i < N) { const k = open ? 0.13 : 0.1; b.beam(p, open ? [p[0], p[1] + k, p[2] * 0.9] : [p[0], p[1] + k * 0.2, p[2] - s * k], 0.024, 0xc9ced2, 5, 0.002); }
    }
  }
  for (let i = 0; i < 6; i++) b.ring(0.035, 0.01, IRON, [0.55 + i * 0.055, 0.03, 0.02 * (i % 2)], [i % 2 ? PI / 2 : 0.5, 0, 0], 10); // chain
  return b.build();
}

function trampolineFrame() {
  const { r, h } = GADGETS.trampoline, b = new Pieces();
  b.ring(r - 0.05, 0.05, STEEL, [0, h, 0], undefined, 40);
  for (let i = 0; i < 24; i++) { // two-coloured padding around the edge
    const a = (i + 0.5) / 24 * PI * 2;
    b.box(0.37, 0.05, 0.26, i % 4 < 2 ? BLUE : YELLOW, [Math.sin(a) * (r - 0.09), h + 0.025, Math.cos(a) * (r - 0.09)], [0, a, 0]);
  }
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * PI * 2, x = Math.sin(a), z = Math.cos(a), n = r - 0.05;
    b.beam([x * n, 0.02, z * n], [x * n, h, z * n], 0.035, STEEL, 8);
    b.beam([x * n, 0.04, z * n], [Math.sin(a + PI / 3) * n, 0.04, Math.cos(a + PI / 3) * n], 0.025, STEEL, 6);
    b.ball(0.05, BLACK, [x * n, 0.03, z * n], 8, 6);
  }
  return b.build();
}
function trampolinePad() {
  const R = GADGETS.trampoline.r - 0.2, b = new Pieces();
  b.tube(R, R, 0.025, 0x22262c, [0, 0, 0], undefined, 32).ring(R * 0.45, 0.016, CREAM, [0, 0.014, 0], undefined, 28);
  for (let i = 0; i < 2; i++) b.box(R * 0.55, 0.01, 0.05, CREAM, [0, 0.014, 0], [0, PI / 4 + i * PI / 2, 0]);
  return b.build();
}

function stand() {
  const b = new Pieces();
  b.box(1.24, 0.7, 0.72, 0xd8422f, [0, 0.6, 0], undefined, 0.2);
  for (let i = 0; i < 5; i++) b.box(0.14, 0.66, 0.74, CREAM, [(i - 2) * 0.27, 0.6, 0]);
  b.box(1.36, 0.06, 0.86, WOOD, [0, 0.98, 0]).box(1.3, 0.05, 0.5, STEEL, [0, 1.03, -0.04]).box(0.62, 0.07, 0.42, IRON, [-0.28, 1.06, -0.04]);
  for (const s of [1, -1]) {
    b.ring(0.23, 0.035, BLACK, [s * 0.62, 0.25, 0.1], [0, PI / 2, 0], 20).tube(0.05, 0.05, 0.07, STEEL, [s * 0.62, 0.25, 0.1], [0, 0, PI / 2], 10);
    for (let i = 0; i < 4; i++) b.box(0.02, 0.42, 0.025, STEEL, [s * 0.62, 0.25, 0.1], [i * PI / 4, 0, 0]);
  }
  b.beam([0.48, 1.0, 0.22], [0.48, 2.2, 0.22], 0.025, CREAM, 8);
  for (let i = 0; i < 10; i++) { // parasol
    const g = new THREE.ConeGeometry(0.95, 0.42, 1, 1, true, i / 10 * PI * 2, PI / 5 + 0.01);
    b.add(g, i % 2 ? CREAM : 0xd8422f, [0.05, 2.32, 0.05]);
    const u = new THREE.ConeGeometry(0.94, 0.4, 1, 1, true, i / 10 * PI * 2, PI / 5 + 0.01).toNonIndexed(), a = u.attributes.position, n = u.attributes.normal;
    for (let t = 0; t < a.count; t += 3) for (const q of [a, n]) { const x = q.getX(t + 1), y = q.getY(t + 1), z = q.getZ(t + 1); q.setXYZ(t + 1, q.getX(t + 2), q.getY(t + 2), q.getZ(t + 2)); q.setXYZ(t + 2, x, y, z); }
    for (let t = 0; t < n.count; t++) n.setXYZ(t, -n.getX(t), -n.getY(t), -n.getZ(t));
    b.add(u, i % 2 ? 0xc9bfa6 : 0xa53325, [0.05, 2.32, 0.05]);
  }
  b.ball(0.05, YELLOW, [0.05, 2.55, 0.05]);
  // a huge hot dog on the front, readable from far away
  for (const s of [1, -1]) {
    const bun = new THREE.CapsuleGeometry(0.11, 0.5, 5, 12), dog = new THREE.CapsuleGeometry(0.065, 0.68, 5, 12);
    b.add(bun, 0xd99a4e, [0, 0.62, s * 0.4], [0, 0, PI / 2]).add(dog, 0xb2442a, [0, 0.67, s * 0.45], [0, 0, PI / 2]);
    for (let i = 0; i < 6; i++) b.box(0.12, 0.022, 0.03, YELLOW, [(i - 2.5) * 0.1, 0.68, s * 0.513], [0, 0, i % 2 ? 0.7 : -0.7]);
  }
  b.tube(0.04, 0.045, 0.16, RED, [0.38, 1.13, 0.1], undefined, 10).tube(0.012, 0.03, 0.06, RED, [0.38, 1.24, 0.1], undefined, 8).tube(0.04, 0.045, 0.16, YELLOW, [0.5, 1.13, 0.02], undefined, 10).tube(0.012, 0.03, 0.06, YELLOW, [0.5, 1.24, 0.02], undefined, 8);
  return b;
}
function sausages() {
  const b = new Pieces();
  for (let i = 0; i < 5; i++) b.add(new THREE.CapsuleGeometry(0.03, 0.22, 4, 9), i % 2 ? 0xb5482c : 0x9c3520, [-0.5 + i * 0.11, 1.125, -0.04], [PI / 2, 0, 0]);
  b.add(new THREE.CapsuleGeometry(0.055, 0.16, 4, 10), 0xd99a4e, [0.18, 1.1, -0.1], [PI / 2, 0, 0]).add(new THREE.CapsuleGeometry(0.03, 0.22, 4, 9), 0xb5482c, [0.18, 1.14, -0.1], [PI / 2, 0, 0]);
  return b.build();
}

function feeder() {
  const b = new Pieces();
  for (const x of [1, -1]) for (const z of [1, -1]) b.beam([x * 0.62, 0, z * 0.4], [x * 0.62, 1.42, z * 0.4], 0.05, WOOD_DARK, 8);
  for (const s of [1, -1]) {
    b.beam([-0.75, 1.36, s * 0.4], [0.75, 1.36, s * 0.4], 0.04, WOOD_DARK, 8).beam([-0.68, 0.45, s * 0.1], [0.68, 0.45, s * 0.1], 0.035, WOOD_DARK, 8).beam([-0.68, 1.08, s * 0.4], [0.68, 1.08, s * 0.4], 0.035, WOOD_DARK, 8);
    for (let i = 0; i < 9; i++) b.beam([-0.6 + i * 0.15, 0.45, s * 0.1], [-0.6 + i * 0.15, 1.08, s * 0.4], 0.018, WOOD, 6);
    for (let i = 0; i < 6; i++) b.box(0.29, 0.045, 0.72, i % 2 ? 0x7a5330 : 0x8a6038, [-0.72 + i * 0.288, 1.6, s * 0.3], [s * 0.58, 0, 0]);
  }
  b.beam([-0.9, 1.79, 0], [0.9, 1.79, 0], 0.045, WOOD_DARK, 8);
  b.box(1.3, 0.14, 0.4, WOOD_DARK, [0, 0.2, 0], undefined, 0.2).box(1.2, 0.03, 0.32, 0xb98a3c, [0, 0.275, 0]);
  for (const s of [1, -1]) b.ball(0.055, 0xe5762b, [s * 0.3, 0.31, 0.08], 8, 6).ball(0.05, 0xc23a26, [s * 0.12, 0.31, -0.07], 8, 6);
  return b;
}
function hay() {
  const b = new Pieces();
  for (let i = 0; i < 70; i++) {
    const t = i * 2.399, x = Math.sin(i * 7.13) * 0.56, y = 0.62 + (i % 14) / 14 * 0.62, w = 0.1 + (y - 0.5) * 0.36;
    b.box(0.3, 0.05, 0.07, i % 3 ? HAY : 0xb8913a, [x, y, Math.sin(i * 3.7) * w], [t, t * 1.7, t * 0.6]);
  }
  return b.build();
}

/** Two posts with a handle each and the rope between them. */
function zipline(b, a, z) {
  const H = GADGETS.zipline.height, flat = Math.hypot(z[0] - a[0], z[2] - a[2]), dx = (z[0] - a[0]) / flat, dz = (z[2] - a[2]) / flat, yaw = Math.atan2(dx, dz);
  b.beam(a, z, 0.022, 0x22252a, 6);
  for (const [p, k] of [[a, 1], [z, -1]]) {
    const y = p[1] - H, back = [p[0] - dx * k * 0.95, y, p[2] - dz * k * 0.95];
    b.beam([p[0], y - 0.3, p[2]], [p[0], p[1] + 0.12, p[2]], 0.12, WOOD, 10, 0.1);
    for (let i = 0; i < 3; i++) b.tube(0.128 - i * 0.004, 0.13 - i * 0.004, 0.16, i % 2 ? BLACK : YELLOW, [p[0], y + 1.1 + i * 0.16, p[2]], undefined, 12);
    b.beam([p[0], p[1] - 0.1, p[2]], back, 0.05, WOOD_DARK, 8); // brace away from the rope
    b.box(0.5, 0.09, 0.09, WOOD_DARK, [p[0], p[1] + 0.02, p[2]], [0, yaw, 0]).tube(0.16, 0.16, 0.04, YELLOW, [p[0], p[1] + 0.14, p[2]], undefined, 14).ball(0.07, RED, [p[0], p[1] + 0.2, p[2]]);
    // pulley with a bar to hold on to, a step in front of the post
    const q = k > 0 ? 0.8 / Math.hypot(flat, z[1] - a[1]) : 1 - 0.8 / Math.hypot(flat, z[1] - a[1]), g = [a[0] + (z[0] - a[0]) * q, a[1] + (z[1] - a[1]) * q, a[2] + (z[2] - a[2]) * q];
    b.ring(0.07, 0.022, STEEL, [g[0], g[1] - 0.05, g[2]], [0, yaw + PI / 2, 0], 14).beam([g[0], g[1] - 0.1, g[2]], [g[0], g[1] - 0.42, g[2]], 0.014, IRON, 6);
    b.box(0.46, 0.045, 0.045, RED, [g[0], g[1] - 0.43, g[2]], [0, yaw, 0]);
  }
}

const MAKERS = { barrel, crate, trap: () => trap(true), shut: () => trap(false), frame: trampolineFrame, pad: trampolinePad, sausages, hay };

/** list = map.gadgets, heightAt = ground, for things that lie on a slope. */
export function createGadgetView(scene, list, heightAt) {
  const group = new THREE.Group(), material = patchTorch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.12 }));
  const meshes = {}, slots = [], home = []; // slots[i] = [[mesh, index]...]
  const still = new Pieces();
  function instances(kind, things) {
    if (!things.length) return;
    const mesh = new THREE.InstancedMesh(MAKERS[kind](), material, things.length);
    mesh.castShadow = kind !== 'trap' && kind !== 'pad'; mesh.receiveShadow = true;
    things.forEach((x, n) => { (slots[x.i] ??= {})[kind] = n; mesh.setMatrixAt(n, home[x.i]); mesh.setColorAt(n, _c.setRGB(1, 1, 1)); });
    mesh.computeBoundingSphere();
    group.add(mesh);
    meshes[kind] = mesh;
  }
  const of = (type) => list.filter((x) => x.type === type);
  for (const x of list) {
    const [px, py, pz] = x.p, slope = x.type === 'trap' || x.type === 'crate';
    if (slope) _n.set(heightAt(px - 0.4, pz) - heightAt(px + 0.4, pz), 0.8, heightAt(px, pz - 0.4) - heightAt(px, pz + 0.4)).normalize(); else _n.copy(UP);
    _q.setFromUnitVectors(UP, _n).multiply(_w.setFromAxisAngle(UP, x.yaw));
    home[x.i] = new THREE.Matrix4().compose(_p.set(px, py - (x.type === 'trap' ? 0 : 0.02), pz), _q, _s.set(1, 1, 1));
  }
  const standModel = stand(), feederModel = feeder();
  for (const x of list) {
    if (x.type === 'zipline') zipline(still, x.p, x.to);
    else if (x.type === 'stand') still.place(standModel, x.p, x.yaw); else if (x.type === 'feeder') still.place(feederModel, x.p, x.yaw);
  }
  instances('barrel', of('barrel')); instances('crate', of('crate')); instances('trap', of('trap')); instances('shut', of('trap'));
  instances('frame', of('trampoline')); instances('pad', of('trampoline')); instances('sausages', of('stand')); instances('hay', of('feeder'));
  if (still.list.length) { const mesh = new THREE.Mesh(still.build(), material); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); }
  for (const m of [standModel, feederModel]) for (const g of m.list) g.dispose();
  scene.add(group);

  function show(i, kind, on, matrix = home[i]) {
    const n = slots[i]?.[kind];
    if (n === undefined) return;
    meshes[kind].setMatrixAt(n, on ? matrix : HIDDEN);
    meshes[kind].instanceMatrix.needsUpdate = true;
  }
  const PARTS = { barrel: 'barrel', crate: 'crate', stand: 'sausages', feeder: 'hay' };
  const view = {
    group,
    /** state as in server/gadgets.js: 0 ready, 1 burning, 2 used. */
    set(x, state) {
      if (x.type === 'trap') { show(x.i, 'trap', state !== 2); show(x.i, 'shut', state === 2); } else if (PARTS[x.type]) show(x.i, PARTS[x.type], state !== 2);
      if (x.type === 'barrel') view.glow(x, 0);
    },
    /** A lit barrel pulses. k = 0..1 */
    glow(x, k) {
      const mesh = meshes.barrel, n = slots[x.i].barrel;
      mesh.setColorAt(n, _c.setRGB(1 + k * 5, 1 + k * 2.2, 1 + k)); mesh.instanceColor.needsUpdate = true;
      if (k > 0) { _m.copy(home[x.i]); _m.elements[0] *= 1 + k * 0.12; _m.elements[10] *= 1 + k * 0.12; show(x.i, 'barrel', true, _m); }
    },
    /** The mat of a trampoline, `dip` metres below its frame. */
    pad(x, dip) { _m.copy(home[x.i]); _m.elements[13] += GADGETS.trampoline.h - dip; show(x.i, 'pad', true, _m); },
    dispose() { scene.remove(group); group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.dispose?.(); } }); material.dispose(); },
  };
  for (const x of list) { view.set(x, 0); if (x.type === 'trampoline') view.pad(x, 0); }
  return view;
}
