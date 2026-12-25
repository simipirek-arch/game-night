// Pooled visual effects: six instanced meshes, one draw call each, no lights and no allocation per frame.
// Everything is opaque chunky low-poly, so there is no sorting and almost no overdraw.
import * as THREE from 'three';
import { GLOW_OFFSET, createInstanceMaterial } from './models/materials.js';
import { clamp } from './models/anim.js';

// Particle record in one Float32Array.
const PX = 0, PY = 1, PZ = 2, VX = 3, VY = 4, VZ = 5, AGE = 6, LIFE = 7, SX = 8, SY = 9, SZ = 10, GROW = 11, DRAG = 12, GRAVITY = 13,
  RX = 14, RY = 15, RZ = 16, SPIN = 17, FLOOR = 18, GLOW = 19, C0 = 20, C1 = 23, C2 = 26, FLUTTER = 29, STRIDE = 30;

const _matrix = new THREE.Matrix4(), _quat = new THREE.Quaternion(), _euler = new THREE.Euler(), _pos = new THREE.Vector3(), _scale = new THREE.Vector3();
const _from = new THREE.Vector3(), _to = new THREE.Vector3(), _dir = new THREE.Vector3(), _up = new THREE.Vector3(), _side = new THREE.Vector3();
const _color = new THREE.Color();
const Z_AXIS = new THREE.Vector3(0, 0, 1);

const random = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[(Math.random() * list.length) | 0];
/** Accepts THREE.Vector3 as well as [x, y, z]. */
const read = (out, p) => (Array.isArray(p) ? out.fromArray(p) : out.copy(p));

class Pool {
  constructor(scene, geometry, capacity, params) {
    this.data = new Float32Array(capacity * STRIDE);
    this.capacity = capacity;
    this.count = 0;
    this.cursor = 0;
    this.mesh = new THREE.InstancedMesh(geometry, createInstanceMaterial(params), capacity);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    for (const attribute of [this.mesh.instanceMatrix, this.mesh.instanceColor]) attribute.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  /** Starts a particle and returns its offset in `data`; when full, recycles the existing ones in turn. */
  spawn(p, life, sx, sy = sx, sz = sx) {
    const index = this.count < this.capacity ? this.count++ : this.cursor++ % this.capacity, o = index * STRIDE, d = this.data;
    d.fill(0, o, o + STRIDE);
    d[o + PX] = p.x; d[o + PY] = p.y; d[o + PZ] = p.z;
    d[o + LIFE] = life;
    d[o + SX] = sx; d[o + SY] = sy; d[o + SZ] = sz;
    d[o + RX] = random(0, 6.28); d[o + RY] = random(0, 6.28); d[o + RZ] = random(0, 6.28);
    d[o + FLOOR] = -1e9;
    return o;
  }

  velocity(o, x, y, z) { this.data[o + VX] = x; this.data[o + VY] = y; this.data[o + VZ] = z; }

  /** Glows from `hot` to `warm` during the first `glowPart` of its life, then shows `cold`. */
  colors(o, hot, warm = hot, cold = warm, glowPart = 0) {
    _color.setHex(hot).toArray(this.data, o + C0);
    _color.setHex(warm).toArray(this.data, o + C1);
    _color.setHex(cold).toArray(this.data, o + C2);
    this.data[o + GLOW] = glowPart;
  }

  /** Fixed orientation that points local +Z along a direction. */
  aim(o, dir) {
    _euler.setFromQuaternion(_quat.setFromUnitVectors(Z_AXIS, dir));
    this.data[o + RX] = _euler.x; this.data[o + RY] = _euler.y; this.data[o + RZ] = _euler.z;
  }

  update(dt) {
    const d = this.data, colors = this.mesh.instanceColor.array;
    for (let i = 0; i < this.count; i++) {
      let o = i * STRIDE;
      d[o + AGE] += dt;
      while (d[o + AGE] >= d[o + LIFE]) { // replace by the last living one
        this.count--;
        if (i >= this.count) break;
        d.copyWithin(o, this.count * STRIDE, (this.count + 1) * STRIDE);
        d[o + AGE] += dt;
      }
      if (i >= this.count) break;
      const t = d[o + AGE] / d[o + LIFE], slow = Math.exp(-d[o + DRAG] * dt);
      d[o + VX] *= slow; d[o + VZ] *= slow;
      d[o + VY] = d[o + VY] * slow - d[o + GRAVITY] * dt;
      d[o + PX] += d[o + VX] * dt; d[o + PY] += d[o + VY] * dt; d[o + PZ] += d[o + VZ] * dt;
      if (d[o + PY] < d[o + FLOOR]) { // bounce, then lie still
        d[o + PY] = d[o + FLOOR];
        d[o + VY] = Math.abs(d[o + VY]) * 0.35; d[o + VX] *= 0.6; d[o + VZ] *= 0.6; d[o + SPIN] *= 0.5;
      }
      const spin = d[o + SPIN] * dt, flutter = d[o + FLUTTER];
      d[o + RX] += spin; d[o + RY] += spin * 0.7;
      if (flutter) { d[o + PX] += Math.sin(d[o + AGE] * 5 + d[o + RY]) * flutter * dt; d[o + RZ] = Math.sin(d[o + AGE] * 5 + d[o + RY]) * 0.9; }
      // GROW > 0 swells first; everything shrinks away at the end.
      const size = (1 + d[o + GROW] * (1 - (1 - t) * (1 - t))) * Math.min(1, (1 - t) * 2.5);
      _pos.set(d[o + PX], d[o + PY], d[o + PZ]);
      _quat.setFromEuler(_euler.set(d[o + RX], d[o + RY], d[o + RZ]));
      this.shape(_scale, d, o, size, t);
      _matrix.compose(_pos, _quat, _scale).toArray(this.mesh.instanceMatrix.array, i * 16);
      const glowing = t < d[o + GLOW], k = glowing ? t / d[o + GLOW] : 0, a = o + (glowing ? C0 : C2), b = o + (glowing ? C1 : C2);
      for (let c = 0; c < 3; c++) colors[i * 3 + c] = d[a + c] + (d[b + c] - d[a + c]) * k + (glowing ? GLOW_OFFSET : 0);
    }
    this.mesh.count = this.count;
    for (const [attribute, size] of this.#uploads()) {
      attribute.clearUpdateRanges();
      if (this.count > 0) { attribute.addUpdateRange(0, this.count * size); attribute.needsUpdate = true; }
    }
  }

  #ranges = null;
  #uploads() { return (this.#ranges ??= [[this.mesh.instanceMatrix, 16], [this.mesh.instanceColor, 3]]); }

  shape(out, d, o, size) { out.set(d[o + SX] * size, d[o + SY] * size, d[o + SZ] * size); }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}

/** Tracers and beams: the length stays, only the thickness shrinks. */
class StreakPool extends Pool {
  shape(out, d, o, size, t) { const w = d[o + SX] * (1 - t * t); out.set(w, w, d[o + SZ]); }
}
/** Shock rings: the radius grows while the tube gets thinner. */
class RingPool extends Pool {
  shape(out, d, o, size, t) { const r = d[o + SX] * (1 - (1 - t) ** 3); out.set(r, r, d[o + SZ] * (1 - t)); }
}

function starGeometry() {
  const spikes = 7, points = [];
  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * Math.PI * 2, r = i % 2 ? 0.7 : 1, w = 0.24;
    const tip = [Math.cos(a) * r, Math.sin(a) * r, 0.15], l = [Math.cos(a + w * 1.6) * 0.3, Math.sin(a + w * 1.6) * 0.3, 0], q = [Math.cos(a - w * 1.6) * 0.3, Math.sin(a - w * 1.6) * 0.3, 0];
    points.push(...tip, ...l, 0, 0, 0.12, ...tip, 0, 0, 0.12, ...q);
  }
  points.push(-0.16, 0, 0, 0.16, 0, 0, 0, 0, 1.5, 0, -0.16, 0, 0, 0.16, 0, 0, 0, 1.5); // forward spike along +Z
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function featherGeometry() { // a bent leaf, about 1 unit long
  const p = [0, 0, -0.5, 0.24, 0.05, -0.1, 0, 0.0, 0, -0.24, 0.05, -0.1, 0.2, 0.12, 0.25, -0.2, 0.12, 0.25, 0, 0.18, 0.5];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3, 2, 1, 4, 2, 5, 3, 2, 4, 6, 2, 6, 5]);
  const flat = geometry.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}



// Impact look per ground type: chip colours, dust colour, sparks.
const GROUND = {
  grass: { chips: [0x5f9a3c, 0x477a2c, 0x7a5a38], dust: 0x8f8a5a },
  dirt: { chips: [0x7a5a38, 0x5c4127], dust: 0xa88a64 },
  sand: { chips: [0xe0c890, 0xc8ad70], dust: 0xe6d3a4 },
  asphalt: { chips: [0x55585c, 0x3e4144], dust: 0x9a9a98, sparks: 3 },
  stone: { chips: [0x9a9a94, 0x74746f], dust: 0xb9b8b0, sparks: 3 },
  metal: { chips: [0x8a9096], dust: 0xa0a0a0, sparks: 7 },
  wood: { chips: [0xb07a45, 0x8a5a2f], dust: 0xc8a878 },
  snow: { chips: [0xffffff, 0xe4edf5], dust: 0xffffff },
  water: { chips: [0xd8f0fa, 0x8cc8e4], dust: 0xe4f6fc, splash: true },
};

class Fx {
  #trauma = 0; #time = 0;

  constructor(scene, camera) {
    this.camera = camera;
    this.puffs = new Pool(scene, new THREE.IcosahedronGeometry(1, 1), 420, { flatShading: true });
    this.chips = new Pool(scene, new THREE.BoxGeometry(1, 1, 1), 320, {});
    this.feather = new Pool(scene, featherGeometry(), 200, { side: THREE.DoubleSide });
    this.streaks = new StreakPool(scene, new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), 96, {});
    this.stars = new Pool(scene, starGeometry(), 24, { side: THREE.DoubleSide });
    this.rings = new RingPool(scene, new THREE.TorusGeometry(1, 0.05, 5, 28), 24, {});
    this.pools = [this.puffs, this.chips, this.feather, this.streaks, this.stars, this.rings];
    /** Add x, y (metres) to the camera position and r (radians) to its roll. */
    this.shakeOffset = { x: 0, y: 0, r: 0 };
  }

  update(dt) {
    this.#time += dt;
    for (const pool of this.pools) pool.update(dt);
    this.#trauma = Math.max(0, this.#trauma - dt * 1.7);
    const k = this.#trauma * this.#trauma, t = this.#time * 38;
    this.shakeOffset.x = Math.sin(t) * Math.cos(t * 0.63) * k * 0.13;
    this.shakeOffset.y = Math.sin(t * 1.21 + 2) * Math.cos(t * 0.47) * k * 0.13;
    this.shakeOffset.r = Math.sin(t * 0.83 + 4) * k * 0.045;
  }

  shake(amount) { this.#trauma = clamp(this.#trauma + amount, 0, 1); }

  /** Bright bolt that flies from the muzzle to the hit point; `beam` draws the railgun beam instead. */
  tracer(from, to, beam = false) {
    if (beam) return this.beam(from, to);
    read(_from, from); read(_to, to);
    const dist = _dir.subVectors(_to, _from).length();
    if (dist < 1.5) return;
    _dir.divideScalar(dist);
    const length = Math.min(dist * 0.4, 5), life = Math.max((dist - length) / 260, 0.016), o = this.streaks.spawn(_from, life, 0.028, 0.028, length);
    this.streaks.aim(o, _dir);
    this.streaks.velocity(o, _dir.x * 260, _dir.y * 260, _dir.z * 260);
    this.streaks.colors(o, 0xffe08a, 0xffb040, 0xffb040, 1);
  }

  /** Railgun beam: a white core, a blue sleeve and a spiral of sparks. */
  beam(from, to) {
    read(_from, from); read(_to, to);
    const dist = _dir.subVectors(_to, _from).length();
    if (dist < 0.01) return;
    _dir.divideScalar(dist);
    for (const [width, life, hot, warm] of BEAM_LAYERS) {
      const o = this.streaks.spawn(_from, life, width, width, dist);
      this.streaks.aim(o, _dir);
      this.streaks.colors(o, hot, warm, warm, 1);
    }
    _side.set(-_dir.z, 0, _dir.x);
    if (_side.lengthSq() < 0.001) _side.set(1, 0, 0);
    _side.normalize();
    _up.crossVectors(_dir, _side);
    const count = Math.min(70, Math.ceil(dist * 2.2));
    for (let i = 0; i < count; i++) {
      const s = (i / count) * dist, a = s * 1.6, c = Math.cos(a), n = Math.sin(a);
      _pos.copy(_from).addScaledVector(_dir, s).addScaledVector(_side, c * 0.16).addScaledVector(_up, n * 0.16);
      const o = this.chips.spawn(_pos, random(0.35, 0.8), 0.045);
      this.chips.velocity(o, (_side.x * c + _up.x * n) * 0.6, (_side.y * c + _up.y * n) * 0.6, (_side.z * c + _up.z * n) * 0.6);
      this.chips.data[o + SPIN] = 8;
      this.chips.colors(o, 0xbdf6ff, 0x2f8cff, 0x2f8cff, 1);
    }
    this.#sparks(_to, 10, 7, 0xbdf6ff, 0x2f8cff);
  }

  muzzle(pos, dir) {
    read(_from, pos); read(_dir, dir).normalize();
    // The first-person model draws its own flash.
    if (!this.camera || this.camera.getWorldPosition(_to).distanceTo(_from) > OWN_MUZZLE) {
      const o = this.stars.spawn(_from, 0.055, random(0.2, 0.3));
      this.stars.aim(o, _dir);
      this.stars.colors(o, 0xfff2c0, 0xffa62e, 0xffa62e, 1);
    }
    const smoke = this.puffs.spawn(_from.addScaledVector(_dir, 0.15), random(0.25, 0.45), 0.035);
    this.puffs.velocity(smoke, _dir.x * 1.6, _dir.y * 1.6 + 0.5, _dir.z * 1.6);
    this.puffs.data[smoke + GROW] = 1.6; this.puffs.data[smoke + DRAG] = 3;
    this.puffs.colors(smoke, 0xd8d4cc);
  }

  impact(point, normal, groundType) {
    read(_from, point); read(_dir, normal);
    const look = GROUND[groundType] ?? GROUND.stone, count = look.splash ? 9 : 5;
    for (let i = 0; i < count; i++) {
      const o = this.chips.spawn(_from, random(0.3, 0.7), random(0.025, 0.07), random(0.02, 0.05), random(0.025, 0.07)), force = look.splash ? 1.5 : 1;
      this.chips.velocity(o, _dir.x * random(1, 4) + random(-1.6, 1.6), (_dir.y * random(1, 4) + random(0.5, 2.5)) * force, _dir.z * random(1, 4) + random(-1.6, 1.6));
      this.chips.data[o + GRAVITY] = 13; this.chips.data[o + SPIN] = random(5, 20);
      this.chips.colors(o, pick(look.chips));
    }
    for (let i = 0; i < 2; i++) this.#puff(_from, look.dust, random(0.04, 0.075), 0.45, _dir, 1.4);
    if (look.sparks) this.#sparks(_from, look.sparks, 5, 0xffe9a0, 0xff8a1e);
    if (look.splash) {
      const o = this.rings.spawn(_from, 0.5, 0.7, 0.7, 0.5);
      this.rings.data[o + RX] = Math.PI / 2; this.rings.data[o + RY] = 0;
      this.rings.colors(o, 0xe8f8ff);
    }
  }

  /** A hit on somebody: fluff and feathers instead of blood. `color` tints the fluff. */
  blood(point, color = 0xfff4dc) {
    read(_from, point);
    for (let i = 0; i < 4; i++) this.#puff(_from, i % 2 ? color : 0xffffff, random(0.06, 0.11), random(0.3, 0.5), UP, 1.2, 1.6);
    this.#feathers(_from, 6, 2.4, color);
  }

  /** Big burst of feathers, for example when a duck is shot down. */
  feathers(pos, color = 0xfff4dc) {
    read(_from, pos);
    for (let i = 0; i < 7; i++) this.#puff(_from, i % 2 ? color : 0xffffff, random(0.07, 0.13), random(0.5, 0.8), UP, 1.2, 1.8);
    this.#feathers(_from, 26, 3.4, color);
  }

  smoke(pos) {
    read(_from, pos);
    this.#puff(_from, pick(SMOKE), random(0.14, 0.24), random(0.9, 1.5), UP, 1.7, 0.4);
  }

  dust(pos) {
    read(_from, pos);
    for (let i = 0; i < 2; i++) this.#puff(_from, 0xc2ab86, random(0.1, 0.18), random(0.4, 0.8), UP, 0.8, 1);
  }

  /** Dirt thrown up by something digging; amount 1 = the trail of a moving burrow, more = going in and out. */
  dig(pos, amount = 1, mine = false) {
    read(_from, pos);
    const own = mine || this.#near(CLOSE); // no clouds in front of the digger's own eyes
    for (let i = 0; i < 2 * amount; i++) { // clods that stay lying for a while and mark the way
      const s = random(0.06, 0.15) * (own ? 0.5 : 1), o = this.chips.spawn(_from, random(1.2, 2.6), s, s * 0.7, s), d = this.chips.data;
      d[o + PX] += random(-0.3, 0.3); d[o + PZ] += random(-0.3, 0.3);
      this.chips.velocity(o, random(-1, 1) * (0.8 + amount * 0.35), random(1.5, 2.6 + amount * 0.5), random(-1, 1) * (0.8 + amount * 0.35));
      d[o + GRAVITY] = 14; d[o + SPIN] = random(4, 14); d[o + FLOOR] = _from.y + 0.04;
      this.chips.colors(o, pick(DIRT));
    }
    for (let i = 0; i < amount && !own; i++) this.#puff(_from, pick(DIRT_DUST), random(0.12, 0.2), random(0.5, 0.9), UP, 0.7, 0.9);
  }

  /** A hard landing: a flat ring of dust. */
  slam(pos, mine = false) {
    read(_from, pos);
    const own = mine || this.#near(CLOSE);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.283 + random(-0.2, 0.2), v = random(3, 6), start = own ? 1.1 : 0.3;
      _pos.set(_from.x + Math.cos(a) * start, _from.y, _from.z + Math.sin(a) * start);
      const o = this.puffs.spawn(_pos, random(0.5, 0.9), random(0.12, 0.2) * (own ? 0.5 : 1));
      this.puffs.velocity(o, Math.cos(a) * v, random(0.3, 1.6), Math.sin(a) * v);
      this.puffs.data[o + GROW] = 1.8; this.puffs.data[o + DRAG] = 4;
      this.puffs.colors(o, pick(DIRT_DUST));
    }
  }

  /** The bear's slam: shock rings out to r, a wall of dust and flying clods. */
  quake(pos, r) {
    read(_from, pos);
    const distance = this.camera ? this.camera.getWorldPosition(_to).distanceTo(_from) : 0;
    this.shake(clamp(1.2 - distance / (r * 4), 0, 0.9));
    for (const [radius, life, color, height] of QUAKE_RINGS) {
      _pos.copy(_from).setY(_from.y + height);
      const o = this.rings.spawn(_pos, life, r * radius, r * radius, r * 1.3);
      this.rings.data[o + RX] = Math.PI / 2; this.rings.data[o + RY] = 0;
      this.rings.colors(o, color, 0xffb14a, 0xffb14a, 1);
    }
    for (let i = 0; i < 40; i++) { // stops at the edge of the dangerous circle
      const a = (i / 40) * 6.283 + random(-0.1, 0.1), v = r * random(2.6, 3.7), o = this.puffs.spawn(_from, random(0.6, 1.1), random(0.14, 0.28));
      this.puffs.velocity(o, Math.cos(a) * v, random(0.5, 3), Math.sin(a) * v);
      this.puffs.data[o + GROW] = 1.9; this.puffs.data[o + DRAG] = 3.6;
      this.puffs.colors(o, pick(DIRT_DUST));
    }
    for (let i = 0; i < 26; i++) {
      const a = random(0, 6.28), v = random(1.5, r), s = random(0.08, 0.26), o = this.chips.spawn(_from, random(0.9, 1.8), s, s * 0.7, s);
      this.chips.velocity(o, Math.cos(a) * v, random(5, 11), Math.sin(a) * v);
      this.chips.data[o + GRAVITY] = 19; this.chips.data[o + SPIN] = random(6, 20); this.chips.data[o + FLOOR] = _from.y + 0.04;
      this.chips.colors(o, pick(DIRT));
    }
  }

  explosion(pos, r) {
    read(_from, pos);
    const distance = this.camera ? this.camera.getWorldPosition(_to).distanceTo(_from) : 0;
    this.shake(clamp(1.15 - distance / (r * 6), 0, 0.95));
    const { puffs, chips, stars, rings } = this, size = r / 5;

    let o = stars.spawn(_from, 0.1, r * 0.85, r * 0.85, r * 0.4);
    stars.aim(o, UP);
    stars.colors(o, 0xffffff, 0xffe48a, 0xffe48a, 1);
    o = puffs.spawn(_from, 0.14, r * 0.42); // white core
    puffs.colors(o, 0xffffff, 0xfff0b0, 0xfff0b0, 1);

    for (let i = 0; i < 26; i++) { // fireball that cools down to smoke
      const a = random(0, 6.28), up = random(0.05, 1), flat = Math.sqrt(1 - up * up), v = random(0.35, 1) * r * 2.6;
      o = puffs.spawn(_from, random(0.55, 1.15), random(0.28, 0.62) * size);
      puffs.velocity(o, Math.cos(a) * flat * v, up * v, Math.sin(a) * flat * v);
      puffs.data[o + GROW] = 1.5; puffs.data[o + DRAG] = 4.6; puffs.data[o + GRAVITY] = -2.4; puffs.data[o + SPIN] = random(-2, 2);
      puffs.colors(o, pick(HOT), pick(WARM), pick(SOOT), random(0.4, 0.75));
    }
    for (let i = 0; i < 12; i++) { // rising column of smoke
      _pos.set(_from.x + random(-0.4, 0.4) * size, _from.y + 0.3, _from.z + random(-0.4, 0.4) * size);
      o = puffs.spawn(_pos, random(1.4, 2.6), random(0.35, 0.6) * size);
      puffs.velocity(o, random(-0.8, 0.8), random(1.5, 5) * size, random(-0.8, 0.8));
      puffs.data[o + GROW] = 1.7; puffs.data[o + DRAG] = 1.3; puffs.data[o + SPIN] = random(-1, 1);
      puffs.colors(o, 0xff9a2e, 0xc2440f, pick(SOOT), random(0.08, 0.3));
    }
    for (let i = 0; i < 16; i++) { // dust running along the ground
      const a = (i / 16) * 6.283 + random(-0.15, 0.15), v = r * 2.6;
      o = puffs.spawn(_from, random(0.6, 1), 0.2 * size);
      puffs.velocity(o, Math.cos(a) * v, random(0.2, 1), Math.sin(a) * v);
      puffs.data[o + GROW] = 2.2; puffs.data[o + DRAG] = 3.4;
      puffs.colors(o, 0xcbb692);
    }
    for (let i = 0; i < 26; i++) { // debris
      const a = random(0, 6.28), v = random(2, 9);
      o = chips.spawn(_from, random(1, 2.2), random(0.07, 0.2) * size, random(0.05, 0.12) * size, random(0.07, 0.22) * size);
      chips.velocity(o, Math.cos(a) * v, random(5, 14), Math.sin(a) * v);
      chips.data[o + GRAVITY] = 19; chips.data[o + SPIN] = random(6, 22); chips.data[o + FLOOR] = _from.y + 0.04;
      chips.colors(o, 0xffb640, 0xff5a14, pick(DEBRIS), i % 3 ? 0 : 0.4);
    }
    this.#sparks(_from, 22, r * 2.6, 0xfff0a8, 0xff7a1e);
    for (const [radius, life, color] of RING_LAYERS) {
      _pos.copy(_from).setY(_from.y + 0.15);
      o = rings.spawn(_pos, life, r * radius, r * radius, r * 1.1);
      rings.data[o + RX] = Math.PI / 2; rings.data[o + RY] = 0;
      rings.colors(o, color, 0xffc46a, 0xffc46a, 1);
    }
  }

  /** Is the camera within d metres of _from? */
  #near(d) { return !!this.camera && this.camera.getWorldPosition(_to).distanceTo(_from) < d; }

  #puff(p, color, size, life, dir, speed, spread = 0.7) {
    const o = this.puffs.spawn(p, life, size), d = this.puffs.data;
    this.puffs.velocity(o, dir.x * speed + random(-spread, spread), dir.y * speed + random(-spread, spread) * 0.6 + 0.3, dir.z * speed + random(-spread, spread));
    d[o + GROW] = 1.1; d[o + DRAG] = 2.6; d[o + SPIN] = random(-2, 2);
    this.puffs.colors(o, color);
  }

  #sparks(p, count, speed, hot, warm) {
    for (let i = 0; i < count; i++) {
      const o = this.chips.spawn(p, random(0.2, 0.6), random(0.02, 0.045));
      this.chips.velocity(o, random(-1, 1) * speed, random(-0.2, 1.1) * speed, random(-1, 1) * speed);
      this.chips.data[o + GRAVITY] = 12; this.chips.data[o + DRAG] = 1.5;
      this.chips.colors(o, hot, warm, warm, 1);
    }
  }

  #feathers(p, count, speed, color) {
    for (let i = 0; i < count; i++) {
      const o = this.feather.spawn(p, random(1.1, 2.4), random(0.2, 0.36)), d = this.feather.data;
      this.feather.velocity(o, random(-1, 1) * speed, random(0.1, 1.1) * speed, random(-1, 1) * speed);
      d[o + DRAG] = 2.6; d[o + GRAVITY] = 2.6; d[o + SPIN] = random(-3, 3); d[o + FLUTTER] = 0.7;
      this.feather.colors(o, i % 3 ? color : 0xffffff);
    }
  }

  dispose() { for (const pool of this.pools) pool.dispose(); }
}

const CLOSE = 1.6;
const OWN_MUZZLE = 1.5; // metres from the camera
const UP = new THREE.Vector3(0, 1, 0);
const HOT = [0xfff2a0, 0xffd84a, 0xffc22e], WARM = [0xff8a1e, 0xff6a14, 0xe84a10], SOOT = [0x77716c, 0x8c8680, 0x625c58];
const SMOKE = [0x8a8682, 0x9c9893, 0x77736f], DEBRIS = [0x3a3632, 0x5a4a38, 0x6f6a62];
const DIRT = [0x6b4a2c, 0x54391f, 0x80603c], DIRT_DUST = [0xb39a74, 0xc2ab86, 0x9c8460];
const QUAKE_RINGS = [[1, 0.5, 0xffffff, 0.2], [1, 0.75, 0xffd68a, 0.45], [0.6, 0.6, 0xffe9c0, 0.3]]; // [share of the radius, seconds, colour, height]
const BEAM_LAYERS = [[0.05, 0.45, 0xffffff, 0xaef0ff], [0.12, 0.2, 0x5fdcff, 0x1f6cff]];
const RING_LAYERS = [[1.15, 0.38, 0xffffff], [0.75, 0.55, 0xffe0a0]];

export const createFx = (scene, camera) => new Fx(scene, camera);
