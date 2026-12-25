// Model builder. Shapes are attached to bones and merged into ONE skinned geometry, so a whole animated model costs
// a single draw call. Hard parts follow one bone, organic parts (organic.js) blend between several.
import * as THREE from 'three';
import { GLOW_OFFSET, M } from './materials.js';
import { organic } from './organic.js';

const GLOW_FLAG = 0x1000000;
/** Marks a colour as unlit and glowing. */
export const glow = (hex) => hex | GLOW_FLAG;

/** What a colour of the palette is made of; the option `m` of a shape overrides it. */
const surfaces = new Map();
export const registerSurface = (hex, surface) => surfaces.set(hex, surface);

/** Bodies that differ only in their colours (option `key`) are worked out once. */
const surfaceCache = new Map();
function surface(prims, boneId, options) {
  if (!options.key) return organic(prims, boneId, options);
  if (!surfaceCache.has(options.key)) surfaceCache.set(options.key, organic(prims, boneId, options));
  return surfaceCache.get(options.key);
}

const _color = new THREE.Color();
const _matrix = new THREE.Matrix4(), _normalMatrix = new THREE.Matrix3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _pos = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();

function geometry(position, normal, wear) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  if (normal) geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  if (wear) geo.setAttribute('wear', new THREE.Float32BufferAttribute(wear, 1));
  return geo;
}

/**
 * Box with rounded edges, centred at the origin. `taperY` scales x/z at the top, `taperZ` scales x/y at the front (-Z).
 * The bevels take the normals of the faces beside them, so they shade like a curve.
 */
function roundBox([w, h, d], bevel, taperY, taperZ) {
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
  const signs = [-1, 1], out = [], normals = [], wear = [];
  const make = (ax, map) => { const s = [0, 0, 0]; for (const k in map) s[k] = map[k]; return { p: corner(ax, s), n: faces[ax * 2 + (s[ax] > 0 ? 1 : 0)] }; };
  const faces = [];
  for (let axis = 0; axis < 3; axis++) for (const s of signs) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3, at = (i, j) => { const g = [0, 0, 0]; g[axis] = s; g[u] = i; g[v] = j; return corner(axis, g); };
    _a.fromArray(at(1, 1)).sub(_c.fromArray(at(-1, -1))); _b.fromArray(at(-1, 1)).sub(_c.fromArray(at(1, -1)));
    _a.cross(_b).normalize().multiplyScalar(s);
    faces.push([_a.x, _a.y, _a.z]);
  }
  const tri = (p, q, r, edge) => {
    _a.fromArray(p.p); _b.fromArray(q.p).sub(_a); _c.fromArray(r.p).sub(_a);
    const n = _b.cross(_c), outward = n.x * (p.n[0] + q.n[0] + r.n[0]) + n.y * (p.n[1] + q.n[1] + r.n[1]) + n.z * (p.n[2] + q.n[2] + r.n[2]) > 0;
    for (const c of outward ? [p, q, r] : [p, r, q]) { out.push(...c.p); normals.push(...c.n); wear.push(edge); }
  };
  const quad = (p, q, r, s, edge) => { tri(p, q, r, edge); tri(p, r, s, edge); };
  for (let axis = 0; axis < 3; axis++) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3;
    for (const s of signs) {
      quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => make(axis, { [axis]: s, [u]: i, [v]: j })), 0);
      if (b > 0) for (const t of signs) {
        quad(make(axis, { [axis]: s, [u]: t, [v]: -1 }), make(axis, { [axis]: s, [u]: t, [v]: 1 }), make(u, { [axis]: s, [u]: t, [v]: 1 }), make(u, { [axis]: s, [u]: t, [v]: -1 }), 1);
      }
    }
  }
  if (b > 0) for (const x of signs) for (const y of signs) for (const z of signs) tri(...[0, 1, 2].map((ax) => make(ax, { 0: x, 1: y, 2: z })), 1);
  return geometry(out, normals, wear);
}

/** Solid of revolution along Y with rounded rims. rows = [y, radius] from the top down, `c` = size of the rounding. */
function turned(rTop, rBottom, height, seg, c) {
  const h = height / 2, slope = (rBottom - rTop) / height, l = Math.hypot(1, slope), side = [1 / l, slope / l], rows = [];
  const add = (y, r, nr, ny, edge = 0) => rows.push([y, r, nr, ny, edge]);
  if (rTop > 0.0025) { const k = Math.min(c, rTop * 0.4); add(h, 0, 0, 1); add(h, rTop - k, 0, 1, 0); add(h, rTop - k, 0, 1, 1); add(h - k, rTop + slope * k, ...side, 1); add(h - k, rTop + slope * k, ...side, 0); } else add(h, rTop, ...side);
  if (rBottom > 0.0025) { const k = Math.min(c, rBottom * 0.4); add(k - h, rBottom - slope * k, ...side, 0); add(k - h, rBottom - slope * k, ...side, 1); add(-h, rBottom - k, 0, -1, 1); add(-h, rBottom - k, 0, -1, 0); add(-h, 0, 0, -1); } else add(-h, rBottom, ...side);
  const position = [], normal = [], wear = [];
  const put = ([y, r, nr, ny, edge], a) => { const s = Math.sin(a), co = Math.cos(a); position.push(s * r, y, co * r); normal.push(s * nr, ny, co * nr); wear.push(edge); };
  for (let i = 0; i < rows.length - 1; i++) {
    const p = rows[i], q = rows[i + 1];
    if (p[0] === q[0] && p[1] === q[1]) continue;
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2, b = ((j + 1) / seg) * Math.PI * 2;
      if (q[1] > 0) { put(p, a); put(q, a); put(q, b); }
      if (p[1] > 0) { put(p, a); put(q, b); put(p, b); }
    }
  }
  return geometry(position, normal, wear);
}

/** Shading of an extruded silhouette: flat sides, walls smooth across gentle corners, bevels in between. */
function shadeProfile(geo) {
  geo.computeVertexNormals();
  const p = geo.attributes.position.array, n = geo.attributes.normal.array, out = n.slice(), wear = new Float32Array(p.length / 3);
  const key = (i) => `${Math.round(p[i + 1] * 4000)},${Math.round(p[i + 2] * 4000)}`, walls = new Map();
  let half = 0;
  for (let i = 0; i < p.length; i += 3) half = Math.max(half, Math.abs(p[i]));
  for (let i = 0; i < p.length; i += 3) if (Math.abs(n[i]) < 0.1) { const k = key(i); if (!walls.has(k)) walls.set(k, []); walls.get(k).push(i); }
  for (let i = 0; i < p.length; i += 3) {
    if (Math.abs(n[i]) > 0.95) continue;
    wear[i / 3] = Math.abs(n[i]) > 0.1 ? 1 : 0;
    if (Math.abs(p[i]) > half - 1e-5 && Math.abs(n[i]) > 0.1) { out[i] = Math.sign(p[i]); out[i + 1] = out[i + 2] = 0; continue; }
    let y = 0, z = 0;
    for (const j of walls.get(key(i)) ?? []) if (n[i + 1] * n[j + 1] + n[i + 2] * n[j + 2] > 0.55) { y += n[j + 1]; z += n[j + 2]; }
    const l = Math.hypot(y, z);
    if (l > 0) { out[i] = 0; out[i + 1] = y / l; out[i + 2] = z / l; }
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  geo.setAttribute('wear', new THREE.BufferAttribute(wear, 1));
  return geo;
}

export class Rig {
  constructor() {
    this.bones = [];
    this.index = new Map();
    this.position = []; this.normal = []; this.color = []; this.surf = []; this.skin = []; this.weight = []; this.triangles = [];
    this.fur = [];
    this.bone('root', null, [0, 0, 0]);
  }

  /** Adds a bone at a position relative to its parent and makes it current. */
  bone(name, parent, pos) {
    const p = parent === null ? -1 : this.id(parent);
    const abs = p < 0 ? pos : pos.map((v, i) => v + this.bones[p].abs[i]);
    this.index.set(name, this.bones.length);
    this.bones.push({ name, parent: p, pos, abs });
    return this.on(name);
  }
  /** The same with a position in model space. */
  joint(name, parent, abs) { const p = this.bones[this.id(parent)].abs; return this.bone(name, parent, abs.map((v, i) => v - p[i])); }

  /** Following shapes are attached to this bone, in its local coordinates. */
  on(name) { this.current = this.id(name); return this; }

  id(name) {
    const i = this.index.get(name);
    if (i === undefined) throw new Error(`Unknown bone ${name}`);
    return i;
  }

  /**
   * Adds any geometry. Options: r = Euler rotation, s = scale, m = surface (see M), belly = colour of the faces that point down,
   * back = colour of the faces that point up, noise = brightness variation, flat = facetted shading.
   */
  add(source, color, pos = [0, 0, 0], { r = [0, 0, 0], s, belly, back, noise = 0.04, flat = false, m, wear } = {}) {
    const geo = source.index ? source.toNonIndexed() : source;
    _matrix.compose(_pos.fromArray(pos), _quat.setFromEuler(_euler.set(...r)), s ? _a.set(...s) : _one);
    geo.applyMatrix4(_matrix);
    if (flat) geo.computeVertexNormals();
    const p = geo.attributes.position.array, n = geo.attributes.normal.array, edge = geo.attributes.wear?.array;
    const [ox, oy, oz] = this.bones[this.current].abs, shade = 1 + noise * (Math.abs(Math.sin(p.length * 12.9898 + p[0] * 311)) * 2 - 1);
    let last = -1, kind = 0, rough = 0, metal = 0;
    for (let i = 0; i < p.length; i += 9) {
      const up = (n[i + 1] + n[i + 4] + n[i + 7]) / 3;
      const hex = belly !== undefined && up < -0.35 ? belly : back !== undefined && up > 0.55 ? back : color;
      if (hex !== last) {
        last = hex; [kind, rough, metal] = m ?? this.surface ?? surfaces.get(hex) ?? M.plastic;
        _color.setHex(hex & 0xffffff);
        if (hex & GLOW_FLAG) _color.addScalar(GLOW_OFFSET); else _color.multiplyScalar(shade);
      }
      for (let v = 0; v < 9; v += 3) {
        this.#vertex(p[i + v] + ox, p[i + v + 1] + oy, p[i + v + 2] + oz, n[i + v], n[i + v + 1], n[i + v + 2], _color.r, _color.g, _color.b, kind, rough, metal, wear ?? edge?.[(i + v) / 3] ?? 0);
        this.skin.push(this.current, 0, 0, 0); this.weight.push(1, 0, 0, 0);
        this.triangles.push(this.triangles.length ? this.count - 1 : 0);
      }
    }
    return this;
  }

  get count() { return this.position.length / 3; }
  #vertex(x, y, z, nx, ny, nz, r, g, b, kind, rough, metal, wear) {
    this.position.push(x, y, z); this.normal.push(nx, ny, nz); this.color.push(r, g, b); this.surf.push(kind, rough * 255, metal * 255, wear * 255);
  }

  /**
   * Smooth body from primitives in model space. paint(p, n, bone, out) sets out.c (THREE.Color), out.m (surface) and
   * out.fur (length of the coat, 0 = bare).
   */
  organic(prims, options, paint) {
    const mesh = surface(prims, (name) => this.id(name), options), base = this.count, out = { c: _color, m: M.fur, fur: 0 }, p = [0, 0, 0], n = [0, 0, 0];
    const lengths = new Float32Array(mesh.ao.length);
    for (let v = 0; v < mesh.ao.length; v++) {
      for (let i = 0; i < 3; i++) { p[i] = mesh.position[v * 3 + i]; n[i] = mesh.normal[v * 3 + i]; }
      out.fur = 0; out.m = M.fur;
      paint(p, n, prims[mesh.near[v]], out);
      const ao = options.shade === false ? 1 : 0.42 + mesh.ao[v] * 0.62;
      this.#vertex(...p, ...n, _color.r * ao, _color.g * ao, _color.b * ao, ...out.m, 0);
      lengths[v] = out.fur;
      for (let i = 0; i < 4; i++) { this.skin.push(mesh.skin[v * 4 + i]); this.weight.push(mesh.weight[v * 4 + i]); }
    }
    for (const i of mesh.index) this.triangles.push(base + i);
    if (options.fur) this.fur.push({ base, index: mesh.index, lengths });
    return this;
  }

  box(size, color, pos, opts = {}) {
    return this.add(roundBox(size, opts.bevel ?? Math.min(...size) * 0.2, opts.taperY ?? [1, 1], opts.taperZ ?? [1, 1]), color, pos, opts);
  }

  /** Cylinder or cone along Z; the first radius is the front (-Z) end. */
  tube(rFront, rBack, length, color, pos, opts = {}) { return this.add(this.#round(rFront, rBack, length, opts, 10).rotateX(-Math.PI / 2), color, pos, opts); }

  /** Cylinder or cone along Y; the first radius is the top. */
  post(rTop, rBottom, height, color, pos, opts = {}) { return this.add(this.#round(rTop, rBottom, height, opts, 10), color, pos, opts); }

  /** Cylinder along X (axles, drums seen from the side). */
  axle(radius, length, color, pos, opts = {}) { return this.add(this.#round(radius, radius, length, opts, 12).rotateZ(Math.PI / 2), color, pos, opts); }

  #round(a, b, length, opts, fallback) {
    const asked = opts.seg ?? fallback, big = Math.max(a, b);
    if (opts.open) return new THREE.CylinderGeometry(a, b, length, Math.max(asked, 20), 1, true);
    if (asked <= 6 && (a !== b || asked < 6)) { opts.flat ??= asked <= 4; return new THREE.CylinderGeometry(a, b, length, asked); } // spikes, pyramids and nuts keep their corners
    return turned(a, b, length, big < 0.008 ? 8 : big < 0.02 ? 14 : big < 0.12 ? 20 : 28, Math.min(length * 0.25, big * 0.14, 0.02));
  }

  ball(radii, color, pos, opts = {}) {
    const [x, y, z] = typeof radii === 'number' ? [radii, radii, radii] : radii, size = Math.max(x, y, z);
    return this.add(new THREE.IcosahedronGeometry(1, size < 0.007 ? 1 : size < 0.03 ? 2 : (opts.detail ?? 1) * 2 + 1).scale(x, y, z), color, pos, opts);
  }

  ring(radius, thickness, color, pos, opts = {}) {
    const seg = opts.seg ?? 12;
    return this.add(new THREE.TorusGeometry(radius, thickness, Math.max(opts.tubeSeg ?? 5, 6), seg <= 6 ? seg : Math.max(seg, 22), opts.arc ?? Math.PI * 2), color, pos, opts);
  }

  /** Side silhouette given as [z, y] points, extruded across X. */
  profile(points, width, color, pos = [0, 0, 0], opts = {}) {
    const bevel = opts.bevel ?? Math.min(0.006, width * 0.2);
    const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: width - bevel * 2, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelOffset: -bevel * 0.8, bevelSegments: 1, bevelEnabled: bevel > 0, curveSegments: 4,
    });
    geo.translate(0, 0, -(width - bevel * 2) / 2).rotateY(-Math.PI / 2);
    return this.add(shadeProfile(geo), color, pos, opts);
  }

  /**
   * Skin over oval cross-sections: rows = [[x, y, z, rx, ry, tilt]...] along Z (or any path), closed at both ends.
   * Good for beaks, horns, straps and boots. `power` > 2 makes the ovals boxier.
   */
  loft(rows, color, pos = [0, 0, 0], opts = {}) {
    const seg = opts.seg ?? 12, power = 2 / (opts.power ?? 2), position = [], index = [];
    for (const [x, y, z, rx, ry, tilt = 0] of rows) for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), px = Math.sign(c) * Math.abs(c) ** power * rx, py = Math.sign(s) * Math.abs(s) ** power * ry;
      position.push(x + px, y + py * Math.cos(tilt), z + py * Math.sin(tilt));
    }
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < seg; i++) {
      const a = j * seg + i, b = j * seg + (i + 1) % seg;
      index.push(a, a + seg, b, b, a + seg, b + seg);
    }
    for (const [j, flip] of [[0, false], [rows.length - 1, true]]) {
      const c = position.length / 3; position.push(...rows[j].slice(0, 3));
      for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + (i + 1) % seg; if (flip) index.push(c, b, a); else index.push(c, a, b); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    // Rows may run towards -Z or +Z: turn the surface outwards.
    const n = geo.attributes.normal, mid = seg, r = rows[Math.floor(rows.length / 2)], at = Math.floor(rows.length / 2) * mid;
    let out = 0;
    for (let i = 0; i < seg; i++) out += n.getX(at + i) * (position[(at + i) * 3] - r[0]) + n.getY(at + i) * (position[(at + i) * 3 + 1] - r[1]) + n.getZ(at + i) * (position[(at + i) * 3 + 2] - r[2]);
    if (out < 0) { index.reverse(); geo.setIndex(index); geo.computeVertexNormals(); }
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
    const count = rig.count, geo = this.geometry = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(rig.position, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(rig.normal, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(rig.color, 3));
    geo.setAttribute('surf', new THREE.Uint8BufferAttribute(rig.surf.map((v) => Math.max(0, Math.min(255, Math.round(v)))), 4));
    geo.setIndex(new THREE.BufferAttribute(count > 65535 ? new Uint32Array(rig.triangles) : new Uint16Array(rig.triangles), 1));
    this.skin = new Uint8Array(rig.skin);
    this.weight = new Uint8Array(rig.weight.map((w) => Math.round(w * 255)));
    this.furParts = rig.fur;
    this.inverses = rig.bones.map(({ abs }) => new THREE.Matrix4().makeTranslation(-abs[0], -abs[1], -abs[2]));
    const sphere = new THREE.Sphere();
    geo.computeBoundingBox();
    geo.boundingBox.getBoundingSphere(sphere);
    sphere.radius *= 1.7; // room for the animation
    this.bounds = sphere;
    this.skinned = null;
  }

  /** Animated copy: `{ mesh, bones: {name: Bone} }`. */
  instance(material) {
    if (!this.skinned) {
      this.skinned = new THREE.BufferGeometry().setIndex(this.geometry.index); // shares everything with the still one
      for (const [name, attribute] of Object.entries(this.geometry.attributes)) this.skinned.setAttribute(name, attribute);
      this.skinned.setAttribute('skinIndex', new THREE.BufferAttribute(this.skin, 4));
      this.skinned.setAttribute('skinWeight', new THREE.BufferAttribute(this.weight, 4, true));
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

  /** The coat: the furry parts repeated in `layers` shells, drawn over the body and cut into hairs by the shader. */
  shells(layers) {
    if (this.coat !== undefined) return this.coat;
    if (!this.furParts.length) return (this.coat = null);
    const from = this.geometry.attributes, source = [], shell = [], index = [];
    for (let k = 1; k <= layers; k++) for (const { base, index: tris, lengths } of this.furParts) {
      const map = new Map(), get = (i) => { if (!map.has(i)) { map.set(i, source.length); source.push(base + i); shell.push(k / layers, lengths[i]); } return map.get(i); };
      for (let i = 0; i < tris.length; i += 3) if (lengths[tris[i]] + lengths[tris[i + 1]] + lengths[tris[i + 2]] > 0.008) index.push(get(tris[i]), get(tris[i + 1]), get(tris[i + 2]));
    }
    const geo = new THREE.BufferGeometry();
    const pick = (array, size, normalized) => {
      const out = new array.constructor(source.length * size);
      source.forEach((v, i) => { for (let j = 0; j < size; j++) out[i * size + j] = array[v * size + j]; });
      return new THREE.BufferAttribute(out, size, normalized);
    };
    for (const name of ['position', 'normal', 'color', 'surf']) geo.setAttribute(name, pick(from[name].array, from[name].itemSize));
    geo.setAttribute('skinIndex', pick(this.skin, 4)); geo.setAttribute('skinWeight', pick(this.weight, 4, true));
    geo.setAttribute('shell', new THREE.Float32BufferAttribute(shell, 2));
    geo.setIndex(index);
    return (this.coat = geo);
  }

  /** Average position of everything attached to a bone, in model space. */
  centre(name) {
    const bone = this.layout.findIndex((b) => b.name === name), p = this.geometry.attributes.position, sum = [0, 0, 0];
    let count = 0;
    for (let i = 0; i < p.count; i++) if (this.skin[i * 4] === bone) { sum[0] += p.getX(i); sum[1] += p.getY(i); sum[2] += p.getZ(i); count++; }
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
    const p = geo.attributes.position.array, n = geo.attributes.normal.array, blend = new Float64Array(16);
    for (let v = 0, i = 0; v < p.length; v += 3, i += 4) {
      let e = matrices[this.skin[i]].elements;
      if (this.weight[i] < 250) {
        blend.fill(0); e = blend;
        for (let j = 0; j < 4; j++) { const w = this.weight[i + j] / 255; if (w > 0) { const s = matrices[this.skin[i + j]].elements; for (let k = 0; k < 16; k++) blend[k] += s[k] * w; } }
      }
      const x = p[v], y = p[v + 1], z = p[v + 2], a = n[v], b = n[v + 1], c = n[v + 2];
      p[v] = e[0] * x + e[4] * y + e[8] * z + e[12]; p[v + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; p[v + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const nx = e[0] * a + e[4] * b + e[8] * c, ny = e[1] * a + e[5] * b + e[9] * c, nz = e[2] * a + e[6] * b + e[10] * c, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      n[v] = nx / l; n[v + 1] = ny / l; n[v + 2] = nz / l;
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
