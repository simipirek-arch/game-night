// Visual effects: what an explosion, a shot or a footstep looks like. The layers in ./fx/ draw it all in six draw calls,
// pooled and without allocation per frame. Colours of fire, sparks and tracers exceed 1, so they bloom with an HDR renderer.
import * as THREE from 'three';
import { createAtlas } from './fx/atlas.js';
import { Decals } from './fx/decals.js';
import { createLight, pick, random, read } from './fx/shared.js';
import * as S from './fx/sprites.js';
import * as B from './fx/solids.js';
import { LIVE } from './models/actor.js';

const { STREAK, FLAT, BOLT, Sprites } = S;
const UP = new THREE.Vector3(0, 1, 0);
const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _d = new THREE.Vector3(), _v = new THREE.Vector3(), _side = new THREE.Vector3(), _up = new THREE.Vector3(), _eye = new THREE.Vector3();
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Impact look per material: chip colours, dust colour and sprite, sparks, decal, chance of a ricochet at a flat angle.
const GROUND = {
  grass: { chips: [0x5f9a3c, 0x477a2c, 0x6a4a2c], dust: 0x8f8a5a, leaves: [0x6fae3f, 0x4b8a2c], decal: 'grass' },
  dirt: { chips: [0x6a4a2c, 0x4c351f], dust: 0x9a7c58, decal: 'dirt', plume: 3 },
  sand: { chips: [0xe0c890, 0xc8ad70], dust: 0xdcc894, decal: 'sand', plume: 4 },
  asphalt: { chips: [0x55585c, 0x3e4144], dust: 0x9a9a98, sparks: 5, decal: 'asphalt', ricochet: 0.45 },
  stone: { chips: [0x9a9a94, 0x74746f], dust: 0xb9b8b0, sparks: 5, decal: 'stone', ricochet: 0.5 },
  metal: { chips: [0x8a9096], dust: 0x909090, sparks: 14, decal: 'metal', ricochet: 0.7, thin: true },
  wood: { chips: [0xc08a52, 0x8a5a2f], dust: 0xc8a878, decal: 'wood', plume: 6 },
  snow: { chips: [0xffffff, 0xe4edf5], dust: 0xffffff, cloud: 'snow', decal: 'snow', plume: 6 },
  water: { splash: true },
};
const HOT = [0xffc05a, 0xff9a30, 0xff7a1c], SOOT = [0x6a6561, 0x7d7772, 0x595450], SMOKE = [0x8a8682, 0x9c9893, 0x77736f], DEBRIS = [0x3a3632, 0x5a4a38, 0x6f6a62];
const SNOW_DUST = [0xf4f8ff, 0xe2ebf6, 0xffffff];
const DIRT = [0x6b4a2c, 0x54391f, 0x80603c], DIRT_DUST = [0xb39a74, 0xc2ab86, 0x9c8460];
/** Cartridge cases: radius, length, colour. */
const SHELLS = { pistol: [0.0055, 0.022, 0xe0ac48], rifle: [0.0065, 0.044, 0xd9a441], heavy: [0.0085, 0.062, 0xcf9838], shotgun: [0.011, 0.056, 0xc4392b] };
/** What wheels and quick feet throw up. */
const SPRAY = { snow: ['snow', 0xffffff], grass: ['dust', 0x8b8455], dirt: ['dust', 0x9a7c58], sand: ['dust', 0xe0cc98], water: ['splash', 0xe6f6ff], asphalt: ['smoke', 0xc9c9cc], stone: ['smoke', 0xc4c2bd] };
/** What flies from a coat when somebody is hit. */
const COAT = { duck: [0x7a4a2c, 0x2f7a4a, 0xf4efe2], rabbit: [0xb9986f, 0xf6efe4, 0xa88560], wolf: [0x9aa2aa, 0xd9dde0, 0x6d757d], boar: [0x5a4030, 0x7d5c44, 0x3a2a20], bear: [0x8a5630, 0xb07a48, 0x5e3a20], hunter: [0xffffff, 0xf4ead8, 0xffffff] };
/** Footprints: colour and strength per ground; feet: [cell, size, stride, half the gait's width]. */
const PRINTS = { snow: [0x9db4d0, 0.9], sand: [0xa88c58, 0.75], dirt: [0x5a4128, 0.6] };
const FEET = { duck: ['paw', 0.13, 0.4, 0.07], rabbit: ['paw', 0.14, 0.75, 0.07], wolf: ['paw', 0.19, 0.6, 0.11], boar: ['paw', 0.18, 0.6, 0.13], bear: ['paw', 0.36, 0.95, 0.2], hunter: ['boot', 0.25, 0.75, 0.11] };
const NONE = [0xfff4dc, 0xffffff, 0xf0e2c8];
const CLOSE = 1.6, OWN_MUZZLE = 1.5; // metres from the camera
const GONE = 0.5;                    // seconds after which a trail id is forgotten

class Fx {
  #trauma = 0; #time = 0; #trails = new Map();
  #walk = { x: 0, z: 0, foot: 1, cold: true }; #coat = NONE;

  constructor(scene, camera) {
    this.camera = camera; this.scene = scene;
    this.atlas = createAtlas();
    this.light = createLight(scene);
    this.sprites = new Sprites(scene, this.atlas, this.light);
    this.chipPool = new B.Solids(scene, 'fx-chips', new THREE.BoxGeometry(1, 1, 1), 320, {});
    this.featherPool = new B.Solids(scene, 'fx-feathers', B.featherGeometry(), 200, { side: THREE.DoubleSide });
    this.shellPool = new B.Solids(scene, 'fx-shells', new THREE.CylinderGeometry(1, 1, 1, 7), 90, { roughness: 0.35, metalness: 0.45 });
    this.decals = new Decals(scene, this.atlas, this.light);
    this.layers = [this.chipPool, this.featherPool, this.shellPool, this.decals];
    /** One lamp for explosions and muzzle flashes; always there, because the number of lights is part of every shader. */
    this.lamp = new THREE.PointLight(0xffb060, 0, 22, 1.6);
    scene.add(this.lamp);
    /** Add x, y (metres) to the camera position and r (radians) to its roll. shakeScale is the player's setting. */
    this.shakeOffset = { x: 0, y: 0, r: 0 };
    this.shakeScale = 1;
  }

  update(dt) {
    this.#time += dt;
    this.#watch(dt);
    this.light.update(dt);
    this.camera.updateMatrixWorld();
    this.sprites.update(dt, this.camera);
    for (const layer of this.layers) layer.update(dt);
    this.lamp.intensity *= Math.exp(-dt * 13);
    this.#trauma = Math.max(0, this.#trauma - dt * 1.7);
    const k = this.#trauma * this.#trauma * this.shakeScale, t = this.#time * 38;
    this.shakeOffset.x = Math.sin(t) * Math.cos(t * 0.63) * k * 0.13;
    this.shakeOffset.y = Math.sin(t * 1.21 + 2) * Math.cos(t * 0.47) * k * 0.13;
    this.shakeOffset.r = Math.sin(t * 0.83 + 4) * k * 0.045;
  }

  /** Who fell, who got up again, who left a footprint. */
  #watch(dt) {
    const g = this.scene.userData.ground;
    for (let i = 0; i < LIVE.length; i++) {
      const a = LIVE[i], at = a.group.position, w = a.walk ??= { x: at.x, z: at.z, foot: 1, cold: true, lying: a.lying };
      if (w.lying !== a.lying) {
        if (a.group.visible && a.group.parent) { if (a.lying > w.lying && a.lying) this.#fall(a, a.lying === 2); else if (!a.lying && w.lying === 1) this.#rise(a); }
        w.lying = a.lying;
      }
      if (g && a.group.visible && !a.lying) this.#track(g, w, at.x, at.y, at.z, a.species ?? 'hunter', dt); else w.cold = true;
    }
    if (!g) return;
    const m = this.camera.matrixWorld.elements, high = m[13] - g.heightAt(m[12], m[14]); // one's own way: only as high as a hunter's eyes
    if (high > 1.35 && high < 1.75) this.#track(g, this.#walk, m[12], m[13] - high, m[14], 'hunter', dt); else this.#walk.cold = true;
  }
  #track(g, w, x, y, z, who, dt) {
    const f = FEET[who], dx = x - w.x, dz = z - w.z, l = Math.hypot(dx, dz);
    if (w.cold || l > 3) { w.x = x; w.z = z; w.cold = false; return; }
    if (!f || l < f[2]) return;
    w.x = x; w.z = z; w.foot = -w.foot;
    const type = g.typeAt(x, z), look = PRINTS[type], h = g.heightAt(x, z);
    if (!look || Math.abs(y - h) > 0.16 || (x - this.camera.matrixWorld.elements[12]) ** 2 + (z - this.camera.matrixWorld.elements[14]) ** 2 > 1600) return;
    _d.set(g.heightAt(x - 0.3, z) - g.heightAt(x + 0.3, z), 0.6, g.heightAt(x, z - 0.3) - g.heightAt(x, z + 0.3)).normalize();
    const c = dx / l, s = dz / l, o = w.foot * f[3];
    this.decals.step(x - s * o, h, z + c * o, _d, c, s, f[0], f[1], look[0], look[1]);
  }
  /** Somebody goes down: dust under him, fluff over him; for good: little stars as well. */
  #fall(a, dead) {
    _p.copy(a.group.position); _p.y += 0.35;
    const big = a.species === 'bear' ? 1.6 : a.species === 'duck' || a.species === 'rabbit' ? 0.6 : 1, coat = COAT[a.species ?? 'hunter'], snow = this.scene.userData.ground?.snow;
    for (let i = 0; i < 12; i++) { const t = i * 0.5236 + random(-0.2, 0.2), v = random(1.6, 3) * big; const o = this.#cloud(_p, snow ? 'snow' : 'dust', snow ? 0xf4f8ff : 0xb8a27c, random(0.25, 0.42) * big, random(0.6, 1.1), 0.6, Math.cos(t) * v, random(0.2, 0.9), Math.sin(t) * v); this.sprites.data[o + S.DRAG] = 3.6; }
    this.#feathers(_p, dead ? 9 : 4, 2.6 * big, coat[1]);
    if (!dead) return;
    for (let i = 0; i < 6; i++) { const o = this.#cloud(_p, 'fluff', coat[i % 3], random(0.2, 0.4) * big, random(0.6, 1.1), 0.95, random(-2, 2) * big, random(1, 3), random(-2, 2) * big); this.sprites.data[o + S.GRAVITY] = 1.4; }
    _p.y = a.group.position.y + a.headY + 0.25;
    for (let i = 0; i < 6; i++) { const t = i * 1.047, o = this.#glow(_p, 0.17, random(0.9, 1.3), 0xfff2b0, 0xffb52e, 1.6, 'star'); this.sprites.velocity(o, Math.cos(t) * 1.3, random(0.8, 1.5), Math.sin(t) * 1.3); this.sprites.data[o + S.DRAG] = 1.6; this.sprites.data[o + S.SPIN] = 5; }
    this.#flat(_p.copy(a.group.position).setY(a.group.position.y + 0.1), UP, 'ring', 1.5 * big, 0.45, 0xffffff, 0xffd68a, 0.6);
  }
  /** Back on his feet: a green ring and plus signs that rise around him. */
  #rise(a) {
    const { x, y, z } = a.group.position;
    this.#flat(_p.set(x, y + 0.1, z), UP, 'ring', 1.7, 0.6, 0xf0ffe8, 0x6be05a, 1.1);
    this.#glow(_p.set(x, y + 0.9, z), 1.5, 0.35, 0xd8ffb0, 0x58d848, 0.5);
    for (let i = 0; i < 12; i++) {
      const t = i * 0.5236, o = this.#glow(_p.set(x + Math.cos(t) * 0.55, y + random(0.1, 0.9), z + Math.sin(t) * 0.55), random(0.09, 0.16), random(0.8, 1.4), 0xd4ffb4, 0x5adf4a, 1.5, 'plus');
      this.sprites.velocity(o, Math.cos(t) * 0.3, random(0.9, 1.9), Math.sin(t) * 0.3); this.sprites.data[o + S.DRAG] = 0.8; this.sprites.data[o + S.ROT] = 0;
    }
  }
  /** The coat of whoever stands nearest to a hit, or null. */
  #coatAt(p) {
    let best = 6.5, coat = null;
    for (let i = 0; i < LIVE.length; i++) { const a = LIVE[i], g = a.group.position, d = (g.x - p.x) ** 2 + (g.z - p.z) ** 2 + ((g.y + a.headY * 0.6 - p.y) ** 2) * 0.5; if (a.group.parent && a.group.visible && d < best) { best = d; coat = COAT[a.species ?? 'hunter']; } }
    return coat;
  }

  shake(amount) { this.#trauma = clamp(this.#trauma + amount, 0, 1); }
  /** Light from the environment for smoke and marks; see fx/shared.js. Without a call it is read from the scene's lights. */
  setLight(values) { this.light.set(values); }

  // ---- Building blocks ----------------------------------------------------------------------------------------

  #distance(p) { return this.camera.getWorldPosition(_eye).distanceTo(p); }
  #glow(p, r, life, hot, warm, power, cell = 'glow') {
    const o = this.sprites.spawn(p, cell, life, r);
    this.sprites.light(o, hot, warm, power);
    return o;
  }
  #lamp(p, power, hex = 0xffb060) { if (power > this.lamp.intensity) { this.lamp.position.copy(p); this.lamp.color.setHex(hex); this.lamp.intensity = power; } }
  /** A lit cloud that swells and slows down. */
  #cloud(p, cell, hex, size, life, alpha, vx, vy, vz) {
    const s = this.sprites, d = s.data, o = s.spawn(p, cell, life, size);
    s.velocity(o, vx, vy, vz); s.matter(o, hex, alpha);
    d[o + S.GROW] = 1.4; d[o + S.DRAG] = 2.8; d[o + S.SPIN] = random(-1.2, 1.2); d[o + S.FADE_IN] = 0.06;
    return o;
  }
  #spark(p, vx, vy, vz, life, width, hot, warm, power) {
    const s = this.sprites, d = s.data, o = s.spawn(p, 'streak', life, width);
    s.velocity(o, vx, vy, vz); s.light(o, hot, warm, power);
    d[o + S.MODE] = STREAK; d[o + S.LENGTH] = 0.035; d[o + S.GRAVITY] = 13; d[o + S.DRAG] = 1.4;
    return o;
  }
  #chip(p, size, life, hex, vx, vy, vz, floor = -1e9) {
    const c = this.chipPool, o = c.spawn(p, life, size, size * random(0.5, 0.9), size * random(0.7, 1.2), hex);
    c.velocity(o, vx, vy, vz);
    c.data[o + B.GRAVITY] = 15; c.data[o + B.SPIN] = random(5, 20); c.data[o + B.FLOOR] = floor;
    return o;
  }
  #flat(p, normal, cell, r, life, hot, warm, power) {
    const o = this.#glow(p, r * 0.3, life, hot, warm, power, cell), d = this.sprites.data;
    this.sprites.direct(o, FLAT, normal);
    d[o + S.GROW] = (2 * 1.19 - 0.3) / 0.3; // the painted ring has 84 % of the sprite's half size
    return o;
  }
  #feathers(p, count, speed, hex) {
    for (let i = 0; i < count; i++) {
      const f = this.featherPool, size = random(0.16, 0.32), o = f.spawn(p, random(1.4, 3.2), size, size, size, i % 3 ? hex : 0xffffff), d = f.data;
      f.velocity(o, random(-1, 1) * speed, random(0.1, 1.1) * speed, random(-1, 1) * speed);
      d[o + B.DRAG] = 2.6; d[o + B.GRAVITY] = 2.8; d[o + B.SPIN] = random(-3, 3); d[o + B.FLUTTER] = 0.7;
    }
  }

  // ---- Shots --------------------------------------------------------------------------------------------------

  /** Bright bolt that flies from the muzzle to the hit point; `beam` draws the railgun beam instead. */
  tracer(from, to, beam = false) {
    if (beam) { this.beam(from, to); return; }
    read(_p, from); read(_q, to);
    const dist = _d.subVectors(_q, _p).length();
    if (dist < 1.5) return;
    _d.divideScalar(dist);
    const length = Math.min(dist * 0.45, 7), life = Math.max((dist - length) / 280, 0.02), s = this.sprites, o = s.spawn(_p, 'streak', life / 0.8, 0.055);
    s.direct(o, BOLT, _d, length);
    s.velocity(o, _d.x * 280, _d.y * 280, _d.z * 280);
    s.light(o, 0xffdf9a, 0xffae45, 3);
  }

  /** Railgun beam: a white core, a blue sleeve and a spiral of sparks. */
  beam(from, to) {
    read(_p, from); read(_q, to);
    const dist = _d.subVectors(_q, _p).length(), s = this.sprites;
    if (dist < 0.01) return;
    _d.divideScalar(dist);
    for (const [width, life, hot, warm, power] of BEAM_LAYERS) {
      const o = s.spawn(_p, 'glow', life, width);
      s.direct(o, BOLT, _d, dist); s.light(o, hot, warm, power);
    }
    _side.set(-_d.z, 0, _d.x);
    if (_side.lengthSq() < 0.001) _side.set(1, 0, 0);
    _side.normalize(); _up.crossVectors(_d, _side);
    const count = Math.min(80, Math.ceil(dist * 2.4));
    for (let i = 0; i < count; i++) {
      const at = (i / count) * dist, a = at * 1.6, c = Math.cos(a), n = Math.sin(a);
      _v.copy(_p).addScaledVector(_d, at).addScaledVector(_side, c * 0.17).addScaledVector(_up, n * 0.17);
      const o = this.#glow(_v, 0.09, random(0.35, 0.8), 0xbdf6ff, 0x2f8cff, 2.5);
      s.velocity(o, (_side.x * c + _up.x * n) * 0.6, (_side.y * c + _up.y * n) * 0.6, (_side.z * c + _up.z * n) * 0.6);
    }
    this.#sparks(_q, UP, 14, 7, 0xbdf6ff, 0x2f8cff);
    this.#lamp(_q, 30, 0x6fc8ff);
  }

  /** power about 1 for a rifle. The first-person model draws its own flash, so up close there is only light and smoke. */
  muzzle(pos, dir, power = 1) {
    read(_p, pos); read(_d, dir).normalize();
    const own = this.#distance(_p) < OWN_MUZZLE;
    this.#lamp(_p, 5 + power * 5);
    if (!own) {
      this.#glow(_p, 0.55 * power, 0.05, 0xffe9b0, 0xffa030, 3.5, 'star');
      this.#glow(_p, 0.9 * power, 0.06, 0xffa840, 0xff7a20, 0.8);
      const o = this.sprites.spawn(_p, 'fire', 0.05, 0.16 * power);
      this.sprites.direct(o, BOLT, _d, 0.5 * power); this.sprites.light(o, 0xffd070, 0xff8a28, 3);
    }
    _p.addScaledVector(_d, own ? 0.25 : 0.12);
    for (let i = 0; i < (own ? 1 : 3); i++) {
      const v = random(1.5, 4);
      this.#cloud(_p, 'smoke', 0xd2cfc8, (own ? 0.07 : 0.15) * power, random(0.3, 0.6), own ? 0.16 : 0.42, _d.x * v, _d.y * v + 0.5, _d.z * v);
    }
    const o = this.#cloud(_p, 'smoke', 0xc8c6c2, (own ? 0.045 : 0.1) * power, random(0.8, 1.4), own ? 0.1 : 0.26, _d.x * 0.9, _d.y * 0.9 + random(0.35, 0.7), _d.z * 0.9); // the wisp that stays behind
    this.sprites.data[o + S.GROW] = 3.4; this.sprites.data[o + S.GRAVITY] = -0.5;
    if (!own && power > 0.8) this.#sparks(_p, _d, 4, 6 * power, 0xffe2a0, 0xff8a1e);
  }

  /** dir = flight direction of the bullet; it decides about ricochets. Returns true when the bullet bounced off. */
  impact(point, normal, groundType, dir = null) {
    read(_p, point); read(_d, normal);
    const look = GROUND[groundType] ?? GROUND.stone;
    if (look.splash) { this.splash(point, 0.7); return false; }
    this.decals.mark(_p, _d, look.decal);
    const far = this.#distance(_p) > 45;
    for (let i = 0; i < (far ? 2 : 6); i++) {
      this.#chip(_p, random(0.018, 0.055), random(0.35, 0.8), pick(look.chips), _d.x * random(1, 4.5) + random(-1.7, 1.7), _d.y * random(1, 4.5) + random(0.4, 2.6), _d.z * random(1, 4.5) + random(-1.7, 1.7));
    }
    const cloud = look.cloud ?? 'dust', dense = look.thin ? 0.3 : 0.75;
    for (let i = 0; i < 3; i++) {
      const v = i === 0 ? 3.2 : random(0.6, 1.6); // one jet along the normal, the rest hangs around
      this.#cloud(_p, i ? cloud : 'smoke', look.dust, random(0.16, 0.3), random(0.45, 0.9), dense, _d.x * v + random(-0.5, 0.5), _d.y * v + random(0, 0.6), _d.z * v + random(-0.5, 0.5));
    }
    if (look.plume && !far) for (let i = 0; i < look.plume; i++) { // powder that spurts up and hangs in the air, or long splinters
      if (groundType === 'wood') { const o = this.#chip(_p, 0.014, random(0.5, 1), pick(look.chips), _d.x * random(1.5, 5) + random(-1.4, 1.4), _d.y * random(1.5, 5) + random(0.5, 2.4), _d.z * random(1.5, 5) + random(-1.4, 1.4)); this.chipPool.data[o + B.SZ] *= random(4, 9); }
      else this.#cloud(_p, cloud, look.dust, random(0.1, 0.26), random(0.5, 1.1), 0.85, _d.x * random(1, 4) + random(-0.8, 0.8), _d.y * random(1.5, 5) + random(0.4, 2), _d.z * random(1, 4) + random(-0.8, 0.8));
    }
    if (look.leaves) for (let i = 0; i < 3; i++) this.#leaf(_p, pick(look.leaves), 2);
    if (look.sparks) {
      this.#sparks(_p, _d, look.sparks, 7, 0xffe2a0, 0xff8a1e);
      this.#glow(_p, 0.3, 0.06, 0xffe0a0, 0xff9a3a, 2.5);
    }
    if (!dir || !look.ricochet) return false;
    read(_v, dir);
    const into = -_v.dot(_d);
    if (into > 0.45 || Math.random() > look.ricochet) return false;
    _v.addScaledVector(_d, into * 2).normalize();
    _v.x += random(-0.12, 0.12); _v.y += random(-0.05, 0.15); _v.z += random(-0.12, 0.12); _v.normalize();
    const o = this.sprites.spawn(_p, 'streak', random(0.12, 0.22), 0.045);
    this.sprites.direct(o, BOLT, _v, 2.2); this.sprites.velocity(o, _v.x * 95, _v.y * 95, _v.z * 95);
    this.sprites.light(o, 0xffd890, 0xff7a28, 3);
    return true;
  }

  /** A mark of its own: kind = a ground type, 'scorch' or 'cut'. */
  decal(point, normal, kind, scale = 1) { read(_p, point); read(_d, normal); this.decals.mark(_p, _d, kind, scale); }

  /** Cartridge case. kind 'pistol'|'rifle'|'heavy'|'shotgun', floor = height of the ground below. */
  shell(pos, vel, kind = 'rifle', floor = -1e9) {
    read(_p, pos); read(_v, vel);
    const [r, l, hex] = SHELLS[kind] ?? SHELLS.rifle, s = this.shellPool, o = s.spawn(_p, random(2.6, 3.6), r, l, r, hex), d = s.data;
    s.velocity(o, _v.x, _v.y, _v.z);
    d[o + B.GRAVITY] = 13; d[o + B.SPIN] = random(12, 26); d[o + B.FLOOR] = floor + r; d[o + B.BOUNCE] = 0.45;
  }

  #sparks(p, n, count, speed, hot, warm, power = 3) {
    for (let i = 0; i < count; i++) {
      const v = speed * random(0.35, 1.1);
      this.#spark(p, n.x * v * 0.7 + random(-1, 1) * v * 0.75, n.y * v * 0.7 + random(-0.4, 1) * v * 0.75, n.z * v * 0.7 + random(-1, 1) * v * 0.75, random(0.18, 0.55), random(0.02, 0.04), hot, warm, power);
    }
  }
  sparks(pos, normal, n = 10, speed = 7) {
    read(_p, pos); read(_d, normal);
    this.#sparks(_p, _d, n, speed, 0xffe2a0, 0xff8a1e);
    this.#glow(_p, 0.45, 0.08, 0xffe0a0, 0xff9a3a, 2);
  }

  // ---- Hits and blows -----------------------------------------------------------------------------------------

  /** A hit on somebody: fluff and feathers instead of blood. `color` tints the fluff. */
  blood(point, color = null) {
    read(_p, point);
    const coat = color === null ? this.#coatAt(_p) ?? NONE : NONE;
    this.#glow(_p, 0.5, 0.07, 0xffffff, 0xffe0b0, 0.7, 'star');
    for (let i = 0; i < 7; i++) {
      const o = this.#cloud(_p, 'fluff', color !== null && i % 2 ? color : coat[i % 3], random(0.14, 0.32), random(0.45, 0.95), 0.95, random(-2.2, 2.2), random(0, 2.8), random(-2.2, 2.2));
      this.sprites.data[o + S.GRAVITY] = 1.5;
    }
    if (coat === COAT.duck || coat === COAT.hunter || coat === NONE) this.#feathers(_p, 5, 2.4, color ?? coat[0]);
    else for (let i = 0; i < 8; i++) { const o = this.#chip(_p, random(0.012, 0.02), random(0.5, 1), coat[i % 3], random(-2, 2), random(0.5, 3), random(-2, 2)); this.chipPool.data[o + B.GRAVITY] = 6; } // tufts
  }

  /** Big burst of feathers, for example when a duck is shot down. */
  feathers(pos, color = null) {
    read(_p, pos); color ??= (this.#coatAt(_p) ?? NONE)[0];
    for (let i = 0; i < 12; i++) {
      const o = this.#cloud(_p, 'fluff', i % 2 ? color : 0xffffff, random(0.22, 0.5), random(0.6, 1.3), 0.95, random(-3, 3), random(0, 3.4), random(-3, 3));
      this.sprites.data[o + S.GRAVITY] = 1.2;
    }
    this.#feathers(_p, 26, 3.4, color);
  }

  /** The bright path of a blade from one point to another. */
  slash(from, to, color = 0xdfefff) {
    read(_p, from); read(_q, to);
    const l = _d.subVectors(_q, _p).length(), s = this.sprites;
    if (l < 0.05) return;
    _d.divideScalar(l);
    let o = s.spawn(_p, 'slash', 0.13, l * 0.42);
    s.direct(o, BOLT, _d, l); s.light(o, color, color, 1.6);
    o = s.spawn(_p, 'streak', 0.1, 0.09);
    s.direct(o, BOLT, _d, l); s.light(o, 0xffffff, color, 2.4);
  }

  /** Bits of whatever was hit. */
  chips(pos, color = 0xc08a52, n = 8) {
    read(_p, pos);
    for (let i = 0; i < n; i++) this.#chip(_p, random(0.025, 0.08), random(0.5, 1.1), color, random(-3, 3), random(0.5, 4.5), random(-3, 3));
  }

  // ---- Smoke, dust, water -------------------------------------------------------------------------------------

  smoke(pos) {
    read(_p, pos);
    this.#cloud(_p, 'smoke', pick(SMOKE), random(0.35, 0.6), random(1.1, 1.9), 0.6, random(-0.4, 0.4), random(1.4, 2.4), random(-0.4, 0.4));
  }

  dust(pos) {
    read(_p, pos);
    for (let i = 0; i < 2; i++) this.#cloud(_p, 'dust', 0xc2ab86, random(0.25, 0.45), random(0.5, 0.9), 0.55, random(-0.8, 0.8), random(0.3, 1), random(-0.8, 0.8));
  }

  /** Thrown up by a wheel or a foot on `ground`; vel = main direction, strength 0..1. */
  spray(pos, vel, ground, strength = 1) {
    const kind = SPRAY[ground] ?? SPRAY.dirt;
    read(_p, pos); read(_v, vel);
    const smoke = kind[0] === 'smoke', o = this.#cloud(_p, kind[0], kind[1], random(0.35, 0.65) * (0.6 + strength * 0.6), random(0.7, 1.3) * (smoke ? 1.4 : 1), (smoke ? 0.42 : 0.8) * strength,
      _v.x + random(-0.8, 0.8), _v.y + random(0.2, 1.4) * strength, _v.z + random(-0.8, 0.8));
    this.sprites.data[o + S.GROW] = 2.2;
    if (!smoke && Math.random() < 0.5 * strength) this.#chip(_p, random(0.03, 0.08), random(0.5, 0.9), kind[1], _v.x * 1.4 + random(-1, 1), _v.y + random(1.5, 4) * strength, _v.z * 1.4 + random(-1, 1));
  }

  /** Tyre track on the ground between two points. */
  skid(from, to, normal, width, ground, alpha = 0.6) {
    read(_p, from); read(_q, to); read(_d, normal);
    this.decals.skid(_p, _q, _d, width, ground === 'snow' ? 0x8fa3ba : ground === 'asphalt' || ground === 'stone' ? 0x141416 : 0x3d2c1a, alpha);
  }

  splash(pos, size = 1) {
    read(_p, pos);
    for (let i = 0; i < 6; i++) {
      const o = this.#cloud(_p, i % 2 ? 'splash' : 'snow', 0xe8f6ff, random(0.25, 0.5) * size, random(0.35, 0.7), 0.8, random(-1.4, 1.4) * size, random(2, 5) * size, random(-1.4, 1.4) * size);
      this.sprites.data[o + S.GRAVITY] = 11; this.sprites.data[o + S.DRAG] = 1;
    }
    for (let i = 0; i < 12; i++) {
      const o = this.sprites.spawn(_p, 'drop', random(0.4, 0.8), random(0.03, 0.08));
      this.sprites.velocity(o, random(-3, 3) * size, random(2, 7) * size, random(-3, 3) * size); this.sprites.matter(o, 0xeaf8ff, 0.9);
      this.sprites.data[o + S.GRAVITY] = 15;
    }
    _p.y += 0.04;
    for (let i = 0; i < 2; i++) this.#flat(_p, UP, 'ring', (0.8 + i * 0.7) * size, 0.7 + i * 0.35, 0xffffff, 0xcfeaff, 0.5);
  }

  #leaf(p, hex, speed) {
    const s = this.sprites, d = s.data, o = s.spawn(p, 'leaf', random(0.9, 1.9), random(0.07, 0.14));
    s.velocity(o, random(-1, 1) * speed, random(0.4, 1.4) * speed, random(-1, 1) * speed); s.matter(o, hex);
    d[o + S.GRAVITY] = 3; d[o + S.DRAG] = 2; d[o + S.SPIN] = random(-7, 7);
  }

  /** Dirt thrown up by something digging; amount 1 = the trail of a moving burrow, more = going in and out. */
  dig(pos, amount = 1, mine = false) {
    read(_p, pos);
    const own = mine || this.#distance(_p) < CLOSE; // no clouds in front of the digger's own eyes
    const x = _p.x, y = _p.y, z = _p.z, k = 0.8 + amount * 0.35;
    for (let i = 0; i < 2 * amount; i++) { // clods that stay lying for a while and mark the way
      _p.set(x + random(-0.3, 0.3), y, z + random(-0.3, 0.3));
      this.#chip(_p, random(0.06, 0.15) * (own ? 0.5 : 1), random(1.2, 2.6), pick(DIRT), random(-1, 1) * k, random(1.5, 2.6 + amount * 0.5), random(-1, 1) * k, y + 0.04);
    }
    for (let i = 0; i < amount && !own; i++) this.#cloud(_p, 'dust', pick(this.scene.userData.ground?.snow ? SNOW_DUST : DIRT_DUST), random(0.3, 0.5), random(0.6, 1.1), 0.7, random(-0.9, 0.9), random(0.5, 1.3), random(-0.9, 0.9));
  }

  /** A hard landing: a flat ring of dust. */
  slam(pos, mine = false) {
    read(_p, pos);
    const own = mine || this.#distance(_p) < CLOSE, x = _p.x, y = _p.y, z = _p.z, start = own ? 1.1 : 0.3;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.283 + random(-0.2, 0.2), v = random(3, 6), c = Math.cos(a), n = Math.sin(a);
      _p.set(x + c * start, y + 0.1, z + n * start);
      const o = this.#cloud(_p, 'dust', pick(this.scene.userData.ground?.snow ? SNOW_DUST : DIRT_DUST), random(0.3, 0.5) * (own ? 0.6 : 1), random(0.5, 1), 0.65, c * v, random(0.3, 1.4), n * v);
      this.sprites.data[o + S.DRAG] = 4;
    }
  }

  /** Shock ring on the ground that runs out to radius r. */
  ring(pos, r, color = 0xffe9c0, life = 0.45) {
    read(_p, pos); _p.y += 0.12;
    this.#flat(_p, UP, 'ring', r, life, 0xffffff, color, 0.9);
  }

  /** Path behind something that flies; call every frame with the same id. */
  trail(id, pos, color = 0xfff0d0, width = 0.12) {
    read(_q, pos);
    let t = this.#trails.get(id);
    if (!t || this.#time - t.at > GONE) {
      if (this.#trails.size > 40) for (const [k, old] of this.#trails) if (this.#time - old.at > GONE) this.#trails.delete(k);
      this.#trails.set(id, t = { p: new THREE.Vector3(), at: 0 });
      t.p.copy(_q); t.at = this.#time;
      return;
    }
    t.at = this.#time;
    const l = _d.subVectors(_q, t.p).length();
    if (l < 0.12) return;
    if (l < 8) {
      _d.divideScalar(l);
      const s = this.sprites, o = s.spawn(t.p, 'glow', 0.3, width);
      s.direct(o, BOLT, _d, l * 1.5); s.light(o, color, color, 0.55);
    }
    t.p.copy(_q);
  }

  // ---- Big ones -----------------------------------------------------------------------------------------------

  /** The bear's slam: shock rings out to r, a wall of dust and flying clods. */
  quake(pos, r) {
    read(_q, pos);
    const x = _q.x, y = _q.y, z = _q.z;
    this.shake(clamp(1.2 - this.#distance(_q) / (r * 4), 0, 0.9));
    for (const [share, life, color, height] of QUAKE_RINGS) { _p.set(x, y + height, z); this.#flat(_p, UP, 'ring', r * share, life, 0xffffff, color, 0.75); }
    for (let i = 0; i < 44; i++) { // stops at the edge of the dangerous circle
      const a = (i / 44) * 6.283 + random(-0.1, 0.1), v = r * random(2.4, 3.5);
      _p.set(x, y + 0.2, z);
      const o = this.#cloud(_p, 'dust', pick(this.scene.userData.ground?.snow ? SNOW_DUST : DIRT_DUST), random(0.45, 0.9), random(0.7, 1.3), 0.8, Math.cos(a) * v, random(0.5, 3), Math.sin(a) * v);
      this.sprites.data[o + S.DRAG] = 3.6;
    }
    for (let i = 0; i < 28; i++) {
      const a = random(0, 6.28), v = random(1.5, r);
      this.#chip(_p, random(0.08, 0.26), random(0.9, 1.8), pick(DIRT), Math.cos(a) * v, random(5, 11), Math.sin(a) * v, y + 0.04);
    }
  }

  /** Flash, fireball, soot, dust along the ground, burning debris and sparks. floor = ground below, for scorch and debris. */
  explosion(pos, r, floor = null) {
    read(_q, pos);
    const x = _q.x, y = _q.y, z = _q.z, size = r / 5, s = this.sprites, d = s.data, ground = floor ?? y, snowy = !!this.scene.userData.ground?.snow;
    this.shake(clamp(1.15 - this.#distance(_q) / (r * 6), 0, 0.95));
    this.#lamp(_v.set(x, y + 0.8, z), 60 + r * 40);

    let o = this.#glow(_q, r * 1.5, 0.11, 0xffffff, 0xffd9a0, 3);
    o = this.#glow(_q, r * 1.7, 0.09, 0xffffff, 0xffe0a0, 4, 'star');
    this.#glow(_q, r * 2.8, 0.4, 0xff9a40, 0xff4a10, 0.22);
    for (let i = 0; i < 30; i++) { // fireball that cools down to soot
      const a = random(0, 6.28), up = random(-0.05, 1), flat = Math.sqrt(1 - up * up), v = random(0.3, 1) * r * 2.5;
      o = s.spawn(_q, i % 3 ? 'fire' : 'smoke', random(0.75, 1.6), random(1.1, 2.3) * size);
      s.velocity(o, Math.cos(a) * flat * v, up * v, Math.sin(a) * flat * v);
      s.burning(o, pick(HOT), pick(SOOT), random(1.5, 2.7), random(0.55, 0.95));
      d[o + S.GROW] = 1.3; d[o + S.DRAG] = 4.6; d[o + S.GRAVITY] = -2.6; d[o + S.SPIN] = random(-1.6, 1.6);
    }
    for (let i = 0; i < 18; i++) { // rising column of smoke
      _p.set(x + random(-0.5, 0.5) * size, y + 0.3, z + random(-0.5, 0.5) * size);
      o = this.#cloud(_p, 'smoke', pick(SOOT), random(1.1, 2.1) * size, random(2, 4.4), 0.8, random(-0.8, 0.8), random(1.5, 5.5) * size, random(-0.8, 0.8));
      d[o + S.GROW] = 1.6; d[o + S.DRAG] = 1.3; d[o + S.FADE_IN] = 0.12;
    }
    if (y - ground < 1.5) {
      for (let i = 0; i < 18; i++) { // dust running along the ground
        const a = (i / 18) * 6.283 + random(-0.15, 0.15), v = r * random(2, 3);
        _p.set(x, ground + 0.15, z);
        o = this.#cloud(_p, snowy ? 'snow' : 'dust', snowy ? 0xf2f7ff : 0xcbb692, (snowy ? 1 : 0.75) * size, random(0.7, 1.3), 0.65, Math.cos(a) * v, random(0.2, 1), Math.sin(a) * v);
        d[o + S.GROW] = 2; d[o + S.DRAG] = 3.4;
      }
      _p.set(x, ground + 0.02, z);
      this.decals.mark(_p, UP, 'scorch', r * 0.85);
      _p.y += 0.1;
      for (const [share, life, power] of RING_LAYERS) this.#flat(_p, UP, 'ring', r * share, life, 0xffffff, 0xffb860, power);
    }
    for (let i = 0; i < 24; i++) { // debris
      const a = random(0, 6.28), v = random(2, 9);
      this.#chip(_q, random(0.05, 0.15) * size, random(1, 2.2), pick(DEBRIS), Math.cos(a) * v, random(5, 14), Math.sin(a) * v, ground + 0.04);
    }
    for (let i = 0; i < 8; i++) { // glowing pieces on long arcs
      const a = random(0, 6.28), v = random(4, 11);
      o = this.#spark(_q, Math.cos(a) * v, random(6, 13), Math.sin(a) * v, random(0.8, 1.5), 0.11 * size, 0xffd080, 0xff5a14, 3.5);
      d[o + S.DRAG] = 0.3; d[o + S.FLOOR] = ground + 0.05;
    }
    this.#sparks(_q, UP, 26, r * 3, 0xfff0a8, 0xff7a1e, 4);
  }

  dispose() {
    this.sprites.dispose();
    for (const layer of this.layers) layer.dispose();
    this.atlas.dispose();
    this.lamp.removeFromParent(); this.lamp.dispose();
  }
}

const QUAKE_RINGS = [[1, 0.5, 0xffffff, 0.15], [1, 0.75, 0xffd68a, 0.4], [0.6, 0.6, 0xffe9c0, 0.25]]; // [share of the radius, seconds, colour, height]
const BEAM_LAYERS = [[0.12, 0.5, 0xffffff, 0xaef0ff, 3], [0.5, 0.25, 0x5fdcff, 0x1f6cff, 1.6]];
const RING_LAYERS = [[1.15, 0.34, 0.9], [0.75, 0.5, 0.35]];

export const createFx = (scene, camera) => new Fx(scene, camera);
