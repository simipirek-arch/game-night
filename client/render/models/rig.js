// Low-poly model builder. Shapes are attached to bones and merged into ONE rigidly skinned geometry,
// so a whole animated model costs a single draw call.
import * as THREE from 'three';
import { GLOW_OFFSET } from './materials.js';

const GLOW_FLAG = 0x1000000;
/** Marks a colour as unlit and glowing. */
export const glow = (hex) => hex | GLOW_FLAG;

const _color = new THREE.Color();
const _matrix = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _pos = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();

/** Box with chamfered edges, centred at the origin. `taperY` scales x/z at the top, `taperZ` scales x/y at the front (-Z). */
function chamferBox([w, h, d], bevel, taperY, taperZ) {
  const half = [w / 2, h / 2, d / 2];
  const b = Math.min(bevel, ...half.map((v) => v * 0.9));
  const corner = (axis, signs) => {
    const p = signs.map((s, i) => s * (i === axis ? half[i] : half[i] - b));
    const ty = (p[1] / h + 0.5), tz = 0.5 - p[2] / d;
    p[0] *= (1 + (taperY[0] - 1) * ty) * (1 + (taperZ[0] - 1) * tz);
    p[2] *= 1 + (taperY[1] - 1) * ty;
    p[1] *= 1 + (taperZ[1] - 1) * tz;
    return p;
  };
  const out = [];
  const tri = (p, q, r) => {
    _a.fromArray(p); _b.fromArray(q).sub(_a); _c.fromArray(r).sub(_a);
    const n = _b.cross(_c);
    const outward = n.x * (p[0] + q[0] + r[0]) + n.y * (p[1] + q[1] + r[1]) + n.z * (p[2] + q[2] + r[2]) > 0;
    out.push(...p, ...(outward ? q : r), ...(outward ? r : q));
  };
  const quad = (p, q, r, s) => { tri(p, q, r); tri(p, r, s); };
  const signs = [-1, 1];
  for (let axis = 0; axis < 3; axis++) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3;
    const make = (ax, map) => { const s = [0, 0, 0]; for (const k in map) s[k] = map[k]; return corner(ax, s); };
    for (const s of signs) {
      quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => make(axis, { [axis]: s, [u]: i, [v]: j })));
      for (const t of signs) { // bevel between the faces `axis` and `u`, running along v
        quad(make(axis, { [axis]: s, [u]: t, [v]: -1 }), make(axis, { [axis]: s, [u]: t, [v]: 1 }),
          make(u, { [axis]: s, [u]: t, [v]: 1 }), make(u, { [axis]: s, [u]: t, [v]: -1 }));
      }
    }
  }
  for (const x of signs) for (const y of signs) for (const z of signs) tri(corner(0, [x, y, z]), corner(1, [x, y, z]), corner(2, [x, y, z]));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  return geo;
}

export class Rig {
  constructor() {
    this.bones = [];
    this.index = new Map();
    this.position = []; this.normal = []; this.color = []; this.skin = [];
    this.bone('root', null, [0, 0, 0]);
  }

  /** Adds a bone at a position relative to its parent and makes it current. */
  bone(name, parent, pos) {
    const p = parent === null ? -1 : this.#find(parent);
    const abs = p < 0 ? pos : pos.map((v, i) => v + this.bones[p].abs[i]);
    this.index.set(name, this.bones.length);
    this.bones.push({ name, parent: p, pos, abs });
    return this.on(name);
  }

  /** Following shapes are attached to this bone, in its local coordinates. */
  on(name) { this.current = this.#find(name); return this; }

  #find(name) {
    const i = this.index.get(name);
    if (i === undefined) throw new Error(`Unknown bone ${name}`);
    return i;
  }

  /**
   * Adds any geometry. Options: r = Euler rotation, s = scale, belly = colour of the faces that point down,
   * back = colour of the faces that point up, noise = brightness variation between faces, raw = keep smooth normals.
   */
  add(geometry, color, pos = [0, 0, 0], { r = [0, 0, 0], s, belly, back, noise = 0.04, raw = false } = {}) {
    const geo = geometry.index ? geometry.toNonIndexed() : geometry;
    _matrix.compose(_pos.fromArray(pos), _quat.setFromEuler(_euler.set(...r)), s ? _a.set(...s) : _one);
    geo.applyMatrix4(_matrix);
    if (!raw) geo.computeVertexNormals();
    const p = geo.attributes.position.array, n = geo.attributes.normal.array;
    const [ox, oy, oz] = this.bones[this.current].abs;
    for (let i = 0; i < p.length; i += 9) {
      const up = (n[i + 1] + n[i + 4] + n[i + 7]) / 3;
      const hex = belly !== undefined && up < -0.35 ? belly : back !== undefined && up > 0.55 ? back : color;
      _color.setHex(hex & 0xffffff);
      if (hex & GLOW_FLAG) _color.addScalar(GLOW_OFFSET);
      else _color.multiplyScalar(1 + noise * (Math.abs(Math.sin(i * 12.9898 + p.length)) * 2 - 1));
      for (let v = 0; v < 9; v += 3) {
        this.position.push(p[i + v] + ox, p[i + v + 1] + oy, p[i + v + 2] + oz);
        this.normal.push(n[i + v], n[i + v + 1], n[i + v + 2]);
        this.color.push(_color.r, _color.g, _color.b);
        this.skin.push(this.current);
      }
    }
    return this;
  }

  box(size, color, pos, opts = {}) {
    return this.add(chamferBox(size, opts.bevel ?? Math.min(...size) * 0.16, opts.taperY ?? [1, 1], opts.taperZ ?? [1, 1]), color, pos, opts);
  }

  /** Cylinder or cone along Z; the first radius is the front (-Z) end. */
  tube(rFront, rBack, length, color, pos, opts = {}) {
    const geo = new THREE.CylinderGeometry(rFront, rBack, length, opts.seg ?? 10, 1, opts.open ?? false);
    return this.add(geo.rotateX(-Math.PI / 2), color, pos, opts);
  }

  /** Cylinder or cone along Y; the first radius is the top. */
  post(rTop, rBottom, height, color, pos, opts = {}) {
    return this.add(new THREE.CylinderGeometry(rTop, rBottom, height, opts.seg ?? 10), color, pos, opts);
  }

  /** Cylinder along X (axles, drums seen from the side). */
  axle(radius, length, color, pos, opts = {}) {
    return this.add(new THREE.CylinderGeometry(radius, radius, length, opts.seg ?? 12).rotateZ(Math.PI / 2), color, pos, opts);
  }

  ball(radii, color, pos, opts = {}) {
    const [x, y, z] = typeof radii === 'number' ? [radii, radii, radii] : radii;
    return this.add(new THREE.IcosahedronGeometry(1, opts.detail ?? 1).scale(x, y, z), color, pos, opts);
  }

  ring(radius, thickness, color, pos, opts = {}) {
    return this.add(new THREE.TorusGeometry(radius, thickness, opts.tubeSeg ?? 5, opts.seg ?? 12, opts.arc ?? Math.PI * 2), color, pos, opts);
  }

  /** Side silhouette given as [z, y] points, extruded across X. */
  profile(points, width, color, pos = [0, 0, 0], opts = {}) {
    const bevel = opts.bevel ?? Math.min(0.006, width * 0.2);
    const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: width - bevel * 2, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelOffset: -bevel * 0.8, bevelSegments: 1, bevelEnabled: bevel > 0, curveSegments: 4,
    });
    geo.translate(0, 0, -(width - bevel * 2) / 2).rotateY(-Math.PI / 2);
    return this.add(geo, color, pos, opts);
  }

  /** Runs `fn(side)` for the right (+1) and the left (-1) side. */
  both(fn) { fn(1); fn(-1); return this; }

  build() { return new Model(this); }
}

/** Immutable result of a Rig: shared geometry plus a bone layout, instantiated any number of times. */
export class Model {
  constructor(rig) {
    this.layout = rig.bones;
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.Float32BufferAttribute(rig.position, 3));
    this.geometry.setAttribute('normal', new THREE.Float32BufferAttribute(rig.normal, 3));
    this.geometry.setAttribute('color', new THREE.Float32BufferAttribute(rig.color, 3));
    this.skin = rig.skin;
    this.inverses = rig.bones.map(({ abs }) => new THREE.Matrix4().makeTranslation(-abs[0], -abs[1], -abs[2]));
    const sphere = new THREE.Sphere();
    this.geometry.computeBoundingBox();
    this.geometry.boundingBox.getBoundingSphere(sphere);
    sphere.radius *= 1.6; // room for the animation
    this.bounds = sphere;
    this.skinned = null;
  }

  /** Animated copy: `{ mesh, bones: {name: Bone} }`. */
  instance(material) {
    if (!this.skinned) {
      this.skinned = this.geometry.clone();
      const count = this.skin.length, index = new Uint8Array(count * 4), weight = new Uint8Array(count * 4);
      for (let i = 0; i < count; i++) { index[i * 4] = this.skin[i]; weight[i * 4] = 255; }
      this.skinned.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
      this.skinned.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4, true));
    }
    const bones = this.layout.map(({ name, pos }) => {
      const bone = new THREE.Bone();
      bone.name = name;
      bone.position.fromArray(pos);
      return bone;
    });
    this.layout.forEach(({ parent }, i) => { if (parent >= 0) bones[parent].add(bones[i]); });
    const mesh = new THREE.SkinnedMesh(this.skinned, material);
    mesh.boundingSphere = this.bounds.clone();
    mesh.add(bones[0]);
    mesh.bind(new THREE.Skeleton(bones, this.inverses), new THREE.Matrix4());
    return { mesh, bones: Object.fromEntries(bones.map((bone) => [bone.name, bone])) };
  }

  /** Average position of everything attached to a bone, in model space. */
  centre(name) {
    const bone = this.layout.findIndex((b) => b.name === name), p = this.geometry.attributes.position, sum = [0, 0, 0];
    let count = 0;
    this.skin.forEach((s, i) => { if (s === bone) { sum[0] += p.getX(i); sum[1] += p.getY(i); sum[2] += p.getZ(i); count++; } });
    return sum.map((v) => v / Math.max(count, 1));
  }

  /** Static mesh in the rest pose; shares the geometry. */
  still(material) { return new THREE.Mesh(this.geometry, material); }

  /** Freezes a posed instance into a plain geometry. */
  bake({ mesh }) {
    mesh.updateMatrixWorld(true);
    const geo = this.geometry.clone();
    const toLocal = mesh.matrixWorld.clone().invert();
    const matrices = mesh.skeleton.bones.map((bone, i) => toLocal.clone().multiply(bone.matrixWorld).multiply(this.inverses[i]));
    const p = geo.attributes.position, n = geo.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const m = matrices[this.skin[i]];
      _a.fromBufferAttribute(p, i).applyMatrix4(m); p.setXYZ(i, _a.x, _a.y, _a.z);
      _a.fromBufferAttribute(n, i).transformDirection(m); n.setXYZ(i, _a.x, _a.y, _a.z);
    }
    geo.computeBoundingSphere();
    return geo;
  }
}

/** Returns a function that builds a value once per key. */
export function memo(build) {
  const cache = new Map();
  return (key) => {
    if (!cache.has(key)) cache.set(key, build(key));
    return cache.get(key);
  };
}
