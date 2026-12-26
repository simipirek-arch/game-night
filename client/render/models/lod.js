// Levels of detail of the skinned models. A level is only another list of triangles over the same vertices, kept behind the full one in the same
// index buffer, so it costs next to no memory and the mesh, its bones and its material stay as they are. Hooks of the mesh choose the part to draw.
import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';

export const lodsReady = MeshoptSimplifier.supported ? MeshoptSimplifier.ready.catch(() => {}) : Promise.resolve();
let ready = false;
lodsReady.then(() => { ready = MeshoptSimplifier.supported; });

/** Body: up to `far` metres; triangles about `size`. The shadow of a near body is drawn with level 1, the others with the last one. */
export const BODY_LODS = { far: [8, 30], size: [4200, 1200] };
export const TRUCK_LODS = { far: [10, 40], size: [15000, 5000] };
const ERRORS = [0.002, 0.004, 0.008, 0.014, 0.022, 0.034, 0.05, 0.075, 0.11, 0.16]; // metres; tried until few enough are left
const FOV = 1 / Math.tan(THREE.MathUtils.degToRad(37.5)); // the distances are meant for this field of view; a scope brings things nearer

const shapes = new Map(); // bodies that differ only in colour have the same triangles

/** Rigid parts are simplified one by one: a part can be hidden (armour, dead eyes), so it must not grow together with others. */
function partsOf(index, skin, weight) {
  const parts = new Map();
  for (let i = 0; i < index.length; i += 3) {
    let part = -1;
    if (weight[index[i] * 4] > 250 && weight[index[i + 1] * 4] > 250 && weight[index[i + 2] * 4] > 250) part = skin[index[i] * 4];
    if (!parts.has(part)) parts.set(part, []);
    parts.get(part).push(index[i], index[i + 1], index[i + 2]);
  }
  return [...parts.values()].map((list) => new Uint32Array(list));
}

function simplify(model, sizes) {
  const { index, attributes: { position, normal, color } } = model.geometry, count = position.count, look = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) for (let j = 0; j < 3; j++) { look[i * 6 + j] = normal.array[i * 3 + j]; look[i * 6 + 3 + j] = color.array[i * 3 + j]; }
  let parts = partsOf(index.array, model.skin, model.weight), step = 0;
  const levels = [], total = () => parts.reduce((n, p) => n + p.length / 3, 0);
  for (const size of sizes) {
    for (; step < ERRORS.length && total() > size; step++) {
      const e = ERRORS[step];
      parts = parts.map((p) => (p.length ? MeshoptSimplifier.simplifyWithAttributes(p, position.array, 3, look, 6, [e * 0.7, e * 0.7, e * 0.7, e, e, e], null, 0, e, ['ErrorAbsolute', 'Prune', 'Permissive', 'Sparse'])[0] : p));
    }
    const out = new Uint32Array(total() * 3);
    let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    levels.push(out);
  }
  return levels;
}

/** Lists of triangles for the given sizes, or null while the simplifier is still loading. */
export function levelsOf(model, { size }) {
  if (model.levels) return model.levels;
  if (!ready) return null;
  const p = model.geometry.attributes.position.array;
  let key = p.length;
  for (let i = 0; i < p.length; i += 7) key = (Math.imul(key, 31) + Math.round(p[i] * 1e5)) | 0;
  key = `${key}|${p.length}|${size}`;
  if (!shapes.has(key)) shapes.set(key, simplify(model, size));
  return (model.levels = shapes.get(key));
}

/** Appends the levels to the index of a geometry that has the triangles of the model. */
function extend(geometry, levels) {
  if (geometry.userData.ranges) return geometry.userData.ranges;
  const full = geometry.index.array, out = new full.constructor(full.length + levels.reduce((n, l) => n + l.length, 0)), ranges = [[0, full.length]];
  out.set(full);
  let at = full.length;
  for (const l of levels) { out.set(l, at); ranges.push([at, l.length]); at += l.length; }
  geometry.setIndex(new THREE.BufferAttribute(out, 1));
  geometry.setDrawRange(0, full.length);
  return (geometry.userData.ranges = ranges);
}

const _eye = new THREE.Vector3(), _at = new THREE.Vector3();
export function distanceTo(mesh, camera) {
  const d = _eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(_at.setFromMatrixPosition(mesh.matrixWorld));
  return camera.isPerspectiveCamera ? d * FOV / camera.projectionMatrix.elements[5] : 0;
}

/** Lets a mesh made of `model` (a copy of it, or its baked pose) choose its level by the distance to the camera. */
export function useLods(mesh, model, plan) {
  const { geometry } = mesh, before = mesh.onBeforeRender;
  const attach = () => {
    const levels = levelsOf(model, plan);
    if (!levels || !geometry.index) return;
    const ranges = extend(geometry, levels), last = ranges.length - 1;
    const level = (camera) => { const d = distanceTo(mesh, camera), i = plan.far.findIndex((far) => d < far); return i < 0 ? last : i; };
    const use = (i) => geometry.setDrawRange(...ranges[i]), all = () => geometry.setDrawRange(...ranges[0]);
    mesh.onBeforeRender = function hook(renderer, scene, camera, ...rest) { before.call(mesh, renderer, scene, camera, ...rest); use(level(camera)); };
    mesh.onAfterRender = all;
    mesh.onBeforeShadow = (renderer, object, camera) => use(level(camera) === 0 ? 1 : last);
    mesh.onAfterShadow = all;
  };
  if (ready) attach(); else lodsReady.then(attach);
  return mesh;
}
