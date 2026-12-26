import * as THREE from 'three';
import { ANIMALS, F } from '../../../shared/defs.js';
import { Actor } from './actor.js';
import { animalModel, BUILD } from './animals.js';
import { ARMS, BODY_POSES, Trail, animateArm, armModel, sampleSwing } from './arsenal.js';
import { bodyMaterial, furFlashMaterial, furMaterial, furToughMaterial, toughMaterial, trailMaterial } from './materials.js';
import { clamp, damp, lerp, plateau, pulse, setShown, smoothstep, solveSoftLimb } from './anim.js';
import { memo } from './rig.js';
import { BODY_LODS, useLods } from './lod.js';

// stride: metres per full step cycle; lift: how high the paws go; hop: hind legs together.
const GAIT = {
  duck: { stride: 0.62, lift: 0.07, bob: 0.018 },
  rabbit: { stride: 1.7, lift: 0.12, bob: 0.13, hop: true },
  wolf: { stride: 1.9, lift: 0.2, bob: 0.07, hop: true },
  boar: { stride: 1.5, lift: 0.16, bob: 0.05 },
  bear: { stride: 2.5, lift: 0.26, bob: 0.08 },
};
const LEGS = [['FR', 1, 1, 0.5], ['FL', 1, -1, 0], ['BR', -1, 1, 0], ['BL', -1, -1, 0.5]]; // name, front, side, phase
// Half-width of the lying body, so that it rests on the ground.
const LYING_Y = { duck: 0.155, rabbit: 0.14, wolf: 0.18, boar: 0.3, bear: 0.42 };
const ARM_SCALE = { duck: 0.72, rabbit: 0.7, wolf: 0.95, boar: 1.05, bear: 1.5 };
const FUR_LAYERS = 4, FUR_DISTANCE = 9;
const TUMBLE = 0.5; // seconds until the carcass takes over

const _v = new THREE.Vector3(), _pole = new THREE.Vector3(), _target = new THREE.Vector3(), _hand = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _pelvis = new THREE.Matrix4(), _chest = new THREE.Matrix4(), _inverse = new THREE.Matrix4(), _m = new THREE.Matrix4(), _one = new THREE.Vector3(1, 1, 1);
const _pose = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
const X = new THREE.Vector3(1, 0, 0);

/** Lying on the right side with stiff legs, open mouth and crossed-out eyes. k = 0..1 blends in, roll = extra turns in the air. */
function poseDead(bones, species, k, roll = 0) {
  const s = BUILD[species], { pelvis, chest, neck, head, jaw, tail, tail2 } = bones;
  const mix = (bone, x, y, z) => { bone.rotation.set(lerp(bone.rotation.x, x, k), lerp(bone.rotation.y, y, k), lerp(bone.rotation.z, z, k)); };
  pelvis.position.set(0, lerp(pelvis.position.y, LYING_Y[species], k), lerp(pelvis.position.z, s.pelvis[2], k));
  mix(pelvis, 0, 0, -Math.PI / 2 + roll); mix(chest, 0.05, 0.06, 0); mix(neck, species === 'duck' ? 0.5 : 0.2, 0, -0.18); mix(head, 0.15, 0.1, -0.1); mix(jaw, -0.55, 0, 0);
  mix(tail, 0.3, 0.2, 0); mix(tail2, 0.2, 0, 0);
  for (const [n, front, side] of LEGS) {
    const leg = bones[`leg${n}`], knee = bones[`knee${n}`], paw = bones[`paw${n}`], upper = side < 0 ? 1 : 0;
    _q.setFromAxisAngle(X, 0); leg.quaternion.slerp(_q, k); knee.quaternion.slerp(_q, k); paw.quaternion.slerp(_q, k);
    if (species === 'duck' && front > 0) { leg.quaternion.slerp(_q.setFromEuler(new THREE.Euler(-1.15 + upper * 0.35, 0, upper * -0.55 + 0.12)), k); continue; }
    leg.quaternion.slerp(_q.setFromEuler(new THREE.Euler(front * 0.38 + upper * 0.12, 0, -upper * 0.2)), k);
    knee.quaternion.slerp(_q.setFromAxisAngle(X, front > 0 ? -0.55 : 0.5), k); paw.quaternion.slerp(_q.setFromAxisAngle(X, 0.5), k);
  }
  setShown(bones.eyes, k < 0.5); setShown(bones.lidR ?? bones.head, bones.lidR ? k < 0.5 : true); if (bones.lidL) setShown(bones.lidL, k < 0.5);
  setShown(bones.deadEyes, k >= 0.5);
}

class Animal extends Actor {
  #phase = Math.random(); #time = Math.random() * 10; #wink = 2 + Math.random() * 3;
  #run = 0; #air = 0; #crouch = 0; #dead = 0; #fly = 0; #ability = 0; #pitch = 0; #tilt = 0; #dive = 0; #tough = 0; #up = 0; #hold = 0; #saw = 0; #block = 0; #hit = 0; #squash = 0; #squashV = 0; #lastVy = 0; #wasAir = false;
  #tail = 0; #tailV = 0; #ear = 0; #earV = 0; #recoil = 0; #lean = 0;
  #arm = null; #combo = 0; #dur = 0.5; #tumble = -1; #spin = 1; #weapons = new Map();

  constructor(species, { color = null, name = '', gold = false } = {}) {
    const spec = ANIMALS[species], model = animalModel(`${species}|${name && color ? color : ''}|${gold ? 1 : ''}`);
    super(model, {
      name, color, headY: spec.eye, tagY: spec.height + 0.6,
      times: { attack: Math.min(spec.atk.cooldown * 0.9, 0.55), ability: { roar: 1.5, charge: 1.1, pounce: 0.7, leap: 0.7, poop: 0.5 }[spec.ability.type], special: { howl: 1.7, quake: 0.8, dive: 0.4, burrow: 0.3, tough: 0.6 }[spec.special.type], quack: 0.5, kick: 0.4, shoot: 0.2, reload: 1.8, swing: 0.5 },
    });
    this.species = species;
    this.gait = GAIT[species];
    this.build = BUILD[species];
    this.reach = this.build.arms[0] + this.build.arms[1];
    setShown(this.bones.deadEyes, false);
    const coat = model.shells(FUR_LAYERS);
    if (coat) { // drawn only near the camera
      const fur = this.fur = new THREE.SkinnedMesh(coat, furMaterial), lod = new THREE.LOD();
      fur.bind(this.mesh.skeleton, this.mesh.bindMatrix);
      fur.boundingSphere = this.mesh.boundingSphere.clone(); fur.receiveShadow = true;
      lod.addLevel(fur, 0); lod.addLevel(new THREE.Object3D(), FUR_DISTANCE);
      this.group.add(lod);
    }
    // The weapon hangs in a holder beside the skeleton; the paws reach for it.
    this.holder = new THREE.Group();
    this.holder.scale.setScalar(ARM_SCALE[species]);
    this.mesh.add(this.holder);
    this.shoulders = new THREE.Group();
    this.trail = new Trail(trailMaterial);
    this.shoulders.add(this.trail.mesh);
    this.mesh.add(this.shoulders);
  }

  trigger(name, options) {
    if (name === 'swing') { this.#combo = options?.combo ?? 0; this.#dur = options?.dur ?? 0.5; if (options?.arm) this.#take(options.arm); super.trigger('swing', this.#dur); return; }
    super.trigger(name, typeof options === 'number' ? options : options?.dur);
    if (name === 'shoot') this.#recoil = 1;
  }

  flash() { super.flash(); this.#hit = 1; if (this.fur) this.fur.material = furFlashMaterial; }

  /** Rolls over in the air for half a second and ends lying like the carcass. */
  ragdoll({ v = [0, 0, 0] } = {}) { this.#tumble = 0; this.#spin = (Math.random() < 0.5 ? 1 : -1) * (Math.hypot(v[0], v[2]) > 5 ? 2 : 1); this.#take(null); }

  #take(id) {
    if (this.#arm === id) return;
    const old = this.#weapons.get(this.#arm);
    if (old) old.mesh.visible = false;
    this.#arm = id;
    if (!id || !ARMS[id]) { this.#arm = null; return; }
    if (!this.#weapons.has(id)) {
      const weapon = armModel(id).instance(bodyMaterial);
      weapon.mesh.castShadow = weapon.mesh.receiveShadow = true;
      this.holder.add(weapon.mesh);
      this.#weapons.set(id, weapon);
    }
    this.#weapons.get(id).mesh.visible = true;
    this.holder.scale.setScalar(ARM_SCALE[this.species] * (ARMS[id].gun ? 1.15 : 1));
  }

  animate({ dt, speed = 0, vy = 0, flags = F.GROUND, pitch = 0, dead = false, arm = null, blocking = false, revving = false, move = 0 }) {
    const { species, gait, bones, build: s } = this, { pelvis, chest, neck, head, jaw, tail, tail2 } = bones, up = s.up;
    this.#time += dt;
    const time = this.#time, air = !(flags & F.GROUND), flying = species === 'duck' && air && !dead;
    this.#take(dead ? null : arm);
    const armed = this.#arm !== null, ease = (value, target, rate) => damp(value, target, rate, dt);
    this.#run = ease(this.#run, dead || air ? 0 : clamp(speed / ANIMALS[species].walk, 0, 1.6), 12);
    this.#air = ease(this.#air, air && !flying ? 1 : 0, 12);
    this.#fly = ease(this.#fly, flying ? 1 : 0, 10);
    this.#crouch = ease(this.#crouch, flags & (F.CROUCH | F.SLIDE) ? 1 : 0, 12);
    this.#pitch = ease(this.#pitch, clamp(pitch, -0.9, 0.9), 18);
    this.#tilt = ease(this.#tilt, clamp(vy * 0.06, -0.55, 0.55), 10);
    this.#dead = clamp(this.#dead + (dead ? dt * (this.#tumble >= 0 ? 1 / TUMBLE : 2.6) : -1), 0, 1);
    if (this.#tumble >= 0 && !dead) this.#tumble = -1;
    const abilityTimer = this.timers.get('ability'), special = this.timers.get('special');
    this.#ability = ease(this.#ability, flags & F.ABILITY || plateau(abilityTimer, 0, 1, 0.15) > 0.5 ? 1 : 0, 14);
    this.#phase = (this.#phase + (speed * dt * (Math.abs(move) > 2 ? -1 : 1)) / (gait.stride * (0.55 + 0.45 * Math.min(this.#run, 1.4))) + 1) % 1;
    this.#dive = ease(this.#dive, species === 'duck' && flags & F.ABILITY ? 1 : 0, 16);
    this.#hit = ease(this.#hit, 0, 9); this.#recoil = ease(this.#recoil, 0, 13);
    this.#saw = ease(this.#saw, armed && revving && this.#arm === 'chainsaw' ? 1 : 0, 12); this.#block = ease(this.#block, armed && blocking ? 1 : 0, 16);
    this.#hold = ease(this.#hold, armed ? 1 : 0, 14);
    // Landing squash: a spring kicked by the fall.
    if (this.#wasAir && !air) this.#squashV = clamp(this.#lastVy * 0.35, -3.4, 0);
    this.#wasAir = air; if (air) this.#lastVy = vy;
    for (let left = Math.min(dt, 0.05); left > 0; left -= 0.012) { const h = Math.min(left, 0.012); this.#squashV += (-this.#squash * 260 - this.#squashV * 17) * h; this.#squash = clamp(this.#squash + this.#squashV * h, -0.22, 0.12); }

    const tough = (flags & F.TOUGH) !== 0;
    this.#tough = ease(this.#tough, tough ? 1 : 0, 12);
    this.setSkin(tough ? toughMaterial : bodyMaterial);
    if (this.fur && !this.flashing) this.fur.material = tough ? furToughMaterial : furMaterial;
    const puff = 1 + this.#tough * (0.16 + Math.sin(time * 9) * 0.025), flat = this.#squash; // puffs itself up
    this.mesh.scale.set(puff * (1 - flat * 0.5), puff * (1 + flat), puff * (1 - flat * 0.5));

    const run = Math.min(this.#run, 1), angle = this.#phase * Math.PI * 2, attack = pulse(this.timers.get('attack'), 0.35);
    const bear = species === 'bear', duck = species === 'duck', roaring = bear ? this.#ability : 0, howling = species === 'wolf' ? plateau(special, 0, 1, 0.18) : 0;
    const slam = bear && special > 0 && special < 0.42 ? 1 : 0; // up on the hind legs, then down with everything
    const charge = species === 'boar' ? this.#ability : 0, quack = pulse(this.timers.get('quack'), 0.3);
    this.#up = ease(this.#up, dead ? 0 : Math.max(armed && !charge ? 1 : 0, slam, roaring, bear ? attack * 0.55 : 0), 13);
    const rise = duck ? this.#hold : this.#up, leap = species === 'wolf' || species === 'rabbit' ? Math.max(this.#air, this.#ability * 0.8) * (1 - rise) : this.#air * (1 - rise);
    const gallop = gait.hop ? (1 - rise) : 0, swinging = this.timers.get('swing');
    const punch = swinging > 0 ? pulse(swinging, 0.28) : 0, twist = armed && swinging > 0 ? this.#twist(swinging) : 0;

    // Trunk
    const bounce = Math.abs(Math.sin(gallop > 0.5 ? angle / 2 : angle)) * gait.bob * run * (rise > 0.5 && !duck ? 0.8 : 1), stride2 = 1 - this.#fly;
    pelvis.position.set(
      Math.sin(angle) * (duck ? 0.02 : 0.03 * s.pelvis[1]) * run * (rise > 0.5 || duck ? 1 : 0.3) * stride2,
      lerp(s.pelvis[1], up.y, rise) + bounce - this.#crouch * s.pelvis[1] * 0.28 + Math.sin(time * 2.2) * 0.005 * (1 + s.pelvis[1]) - this.#block * up.y * 0.08 - punch * up.y * 0.06,
      lerp(s.pelvis[2], up.z, rise) + punch * -0.05 * s.pelvis[1],
    );
    const lean = rise * run * 0.24; // runs bent forward
    pelvis.rotation.set(
      rise * (up.pitch - lean) + (gallop > 0 ? Math.cos(angle) * 0.16 * run * gallop : 0) + this.#tilt * leap + this.#fly * (this.#tilt * 0.8 - Math.min(speed, 12) * 0.015) - charge * 0.12 + howling * 0.16 + this.#hit * 0.12,
      Math.sin(angle) * 0.1 * run * rise + twist * 0.35,
      (duck ? Math.sin(angle) * 0.17 * run : Math.sin(angle) * 0.05 * run) * stride2,
    );
    if (this.#dive > 0.01) pelvis.rotation.x = lerp(pelvis.rotation.x, Math.atan2(vy, Math.max(speed, 1)), this.#dive);
    chest.position.set(s.chest[0] - s.pelvis[0], s.chest[1] - s.pelvis[1], s.chest[2] - s.pelvis[2]);
    chest.rotation.set(rise * up.chest + (gallop > 0 ? -Math.cos(angle) * 0.22 * run * gallop : 0) + Math.sin(time * 2.2) * 0.012, twist * 0.75 - this.#lean, -Math.sin(angle) * 0.05 * run * rise);
    const spine = pelvis.rotation.x + chest.rotation.x, bob = Math.sin(angle * 2 + 0.6) * 0.05 * run;
    neck.rotation.set(-spine * (duck ? 0.35 : 0.62) + (duck ? -Math.cos(angle * 2) * 0.12 * run * stride2 : 0) + howling * 0.35 + this.#pitch * 0.25 + roaring * 0.05 - this.#fly * 0.5 * (1 - this.#dive) - this.#block * 0.12, -twist * 0.5, 0);
    head.rotation.set(howling * 0.5 + this.#pitch * 0.45 - spine - neck.rotation.x + (duck ? 0 : 0.0) - charge * 0.45 + attack * (species === 'boar' ? 0.65 : 0.12) + quack * 0.3 + bob + this.#hit * 0.35 + punch * -0.08, -twist * 0.45 + Math.sin(time * 0.7) * 0.08 * (1 - run), roaring * Math.sin(time * 32) * 0.05 + Math.sin(time * 0.9) * 0.04 + this.#saw * Math.sin(time * 71) * 0.012);
    neck.position.set(s.neck[0] - s.chest[0], s.neck[1] - s.chest[1], s.neck[2] - s.chest[2] - (bear ? 0 : attack * s.pelvis[1] * 0.2));
    const rage = armed ? Math.max(punch * 0.7, this.#saw * (0.55 + Math.sin(time * 11) * 0.12), 0.08) : 0;
    jaw.rotation.x = -(duck ? 0.6 : 1) * Math.max(attack * 0.75, roaring * 0.85, quack * 0.6, rage, species === 'wolf' ? Math.max(this.#ability * 0.7, howling * 0.55) : 0, special > 0 && bear ? 0.6 : 0, this.#hit * 0.5) - 0.02;
    this.#blink(dt, attack + rage + roaring);

    // Tail and ears swing after the body.
    const spring = (value, speed_, goal, k, c) => { speed_ += ((goal - value) * k - speed_ * c) * Math.min(dt, 0.03); return [clamp(value + speed_ * Math.min(dt, 0.03), -1.5, 1.5), speed_]; };
    [this.#tail, this.#tailV] = spring(this.#tail, this.#tailV, -this.#air * 0.5 + run * 0.5 - rise * 0.5 + this.#fly * 0.1 + clamp(-vy * 0.05, -0.5, 0.5), 90, 9);
    [this.#ear, this.#earV] = spring(this.#ear, this.#earV, run * 0.45 + leap * 0.6 + charge * 0.5 + rage * 0.35 + this.#hit * 0.5 + bounce * 2, 120, 9);
    const wag = Math.sin(time * (3 + run * 8)) * (0.16 + run * 0.12);
    tail.rotation.set(this.#tail * 0.7, wag, 0); tail2.rotation.set(this.#tail * 0.6, Math.sin(time * (3 + run * 8) - 0.8) * 0.24, 0);
    if (duck) tail.rotation.x += this.#ability * Math.sin(time * 40) * 0.5;
    if (bones.earR) {
      const twitch = Math.max(0, Math.sin(time * 1.7) - 0.93) * 4;
      bones.earR.rotation.set(this.#ear + twitch, 0, 0); bones.earL.rotation.set(this.#ear * 1.1 + (species === 'rabbit' ? 0.25 : 0), 0, species === 'rabbit' ? 0.12 : 0);
    }

    pelvis.updateMatrix(); chest.updateMatrix();
    _pelvis.copy(pelvis.matrix); _chest.multiplyMatrices(_pelvis, chest.matrix);
    this.#poseLegs(angle, run, leap, rise, attack, slam, roaring);
    if (duck) this.#poseWings(run, attack);
    this.#poseWeapon(time, dead);
    if (this.#dead > 0 || dead) {
      const k = this.#dead, t = this.#tumble >= 0 ? k : 1;
      poseDead(bones, species, smoothstep(k, 0, 1), this.#tumble >= 0 ? (1 - smoothstep(t, 0, 1)) * Math.PI * 2 * this.#spin * Math.min(1, k * 4) : 0);
      if (this.#tumble >= 0) pelvis.rotation.x += Math.sin(t * Math.PI) * 0.45;
      pelvis.position.y += Math.sin(k * Math.PI) * (this.#tumble >= 0 ? 0.35 : 0.25) * s.pelvis[1];
    } else { setShown(bones.eyes, true); setShown(bones.deadEyes, false); for (const lid of [bones.lidR, bones.lidL]) if (lid) setShown(lid, true); }
  }

  /** The chest winds up against the blow and turns with it. */
  #twist(t) {
    const w = clamp(0.2, 0.05, 1), side = this.#combo % 3 === 1 ? 1 : -1, overhead = this.#arm === 'axe' || this.#arm === 'pitchfork' || this.#combo % 3 === 2 ? 0.4 : 1;
    return side * overhead * (t < w ? smoothstep(t, 0, w) * 0.7 : lerp(0.7, -0.75, smoothstep(t, w, w + 0.18)) * (1 - smoothstep(t, 0.6, 1)));
  }

  #blink(dt, rage) {
    const { lidR, lidL } = this.bones;
    if ((this.#wink -= dt) < -0.16) this.#wink = 1.5 + Math.random() * 4;
    const shut = this.#wink < 0 ? Math.sin((-this.#wink / 0.16) * Math.PI) : 0, squint = Math.max(shut, this.#hit * 0.8) * 1.5 + 0.05 + Math.min(rage, 1) * 0.12;
    if (lidR) lidR.rotation.x = -squint; if (lidL) lidL.rotation.x = -squint;
  }

  /** Places a limb so that its paw meets `_target` (in the space of the mesh). parent = matrix of pelvis or chest. */
  #reachFor(n, parent, l, pole) {
    _inverse.copy(parent).invert();
    _target.applyMatrix4(_inverse);
    _pole.copy(pole).transformDirection(_inverse);
    solveSoftLimb(this.bones[`leg${n}`], this.bones[`knee${n}`], l[0], l[1], _target, _pole);
  }
  /** Turns the paw to an orientation given in the space of the mesh. */
  #setPaw(n, parent, orientation) {
    _q2.setFromRotationMatrix(parent).multiply(this.bones[`leg${n}`].quaternion).multiply(this.bones[`knee${n}`].quaternion).invert();
    this.bones[`paw${n}`].quaternion.copy(_q2).multiply(orientation);
  }

  #poseLegs(angle, run, leap, rise, attack, slam, roaring) {
    const { gait, build: s, species } = this, duck = species === 'duck', amp = gait.stride * 0.2 * Math.min(this.#run, 1.35), size = s.pelvis[1];
    for (const [n, front, side, offset] of LEGS) {
      if (duck && front > 0) continue;
      const top = front > 0 ? s.shoulder : s.hip, l = front > 0 ? s.arms : s.legs, parent = front > 0 ? _chest : _pelvis;
      const paired = gait.hop && rise < 0.5 ? (front > 0 ? 0.42 : 0) + (side > 0 ? 0.1 : 0) : offset, a = angle + paired * Math.PI * 2;
      const swing = Math.cos(a), high = Math.max(0, Math.sin(a)) * Math.min(this.#run * 1.6, 1);
      let toe = -high * 0.9;
      _target.set(side * lerp(top[0], top[0] * s.up.wide, rise), s.paw + high * gait.lift, lerp(top[2], front > 0 ? top[2] : s.up.feet, rise) - swing * amp);
      if (leap > 0.01) { _v.set(side * top[0], s.pelvis[1] * (front > 0 ? 0.55 : 0.5) + this.#tilt * size * (front > 0 ? 0.5 : -0.4), top[2] - front * size * 0.62); _target.lerp(_v, leap); toe = lerp(toe, front > 0 ? 0.5 : -1.1, leap); }
      if (this.#air > 0.01 && leap < this.#air * 0.5) { _v.set(side * top[0], s.paw + size * (side > 0 ? 0.24 : 0.1), _target.z - side * size * 0.12); _target.lerp(_v, this.#air); }
      if (this.#fly > 0.01) { _v.set(side * top[0], s.pelvis[1] - 0.1, 0.32); _target.lerp(_v, this.#fly); toe = lerp(toe, -1.5, this.#fly); }
      if (front > 0 && rise > 0.01) { // paws in front of the chest, claws forward
        const swipe = side > 0 ? attack : 0, raise = Math.max(slam, roaring);
        _v.set(side * top[0] * (1.05 - swipe * 1.3), -this.reach * (0.42 - raise * 0.85) + swipe * this.reach * 0.35, -this.reach * (0.55 + swipe * 0.4)).add(_hand.setFromMatrixPosition(_chest)).setX(side * top[0] * (1.1 - swipe * 1.6 + raise * 0.3));
        _target.lerp(_v, rise); toe = lerp(toe, 0.3, rise);
      }
      _pole.set(side * 0.12, 0, front > 0 && rise < 0.5 ? 1 : front > 0 ? 0.2 : -1);
      if (front > 0 && rise > 0.5) _pole.set(side, -0.7, 0.4);
      this.#reachFor(n, parent, l, _pole.clone());
      this.#setPaw(n, parent, _q.setFromAxisAngle(X, toe));
    }
  }

  #poseWings(run, attack) {
    const { legFR, legFL, kneeFR, kneeFL, pawFR, pawFL, pelvis } = this.bones, fly = this.#fly * (1 - this.#dive * 0.7); // wings swept back in a dive
    const flap = this.#time * 21, beat = Math.sin(flap), flutter = (run * 0.16 + attack * 0.6 + this.#hit * 0.5) * Math.sin(this.#time * 26);
    for (const [wing, tip, hand, s] of [[legFR, kneeFR, pawFR, 1], [legFL, kneeFL, pawFL, -1]]) {
      // Folded back along the body on the ground, spread and beating in flight.
      _q.setFromEuler(new THREE.Euler(-1.18 - pelvis.rotation.x * 0.4, s * 0.1, s * (0.08 + Math.max(0, flutter)))); // folded
      _q2.setFromEuler(new THREE.Euler(0, s * (0.15 + this.#dive * 0.9), s * (Math.PI / 2 + beat * 0.75 + 0.1), 'YXZ'));
      wing.quaternion.slerpQuaternions(_q, _q2, fly);
      tip.quaternion.slerpQuaternions(_q.setFromAxisAngle(X, 0.1), _q2.setFromEuler(new THREE.Euler(0, 0, s * Math.sin(flap - 0.9) * 0.6)), fly);
      hand.quaternion.slerpQuaternions(_q.setFromAxisAngle(X, 0.12), _q2.setFromEuler(new THREE.Euler(0, 0, s * Math.sin(flap - 1.4) * 0.4)), fly);
    }
  }

  /** Puts the weapon where the current move wants it and lets the paws reach for it. */
  #poseWeapon(time, dead) {
    const id = this.#arm, { holder, shoulders, build: s, reach } = this;
    holder.visible = id !== null && !dead;
    if (!holder.visible) { this.trail.mesh.visible = false; return; }
    const spec = ARMS[id], set = BODY_POSES[id], scale = holder.scale.x, swing = this.timers.get('swing'), t = set.swings ? swing : 0, weapon = this.#weapons.get(id);
    sampleSwing(BODY_POSES, id, this.#combo, t, this.#dur, _pose);
    if (this.#saw > 0.01 && set.active) {
      _pose.p.lerp(set.active.p, this.#saw); _pose.q.slerp(set.active.q, this.#saw);
      _pose.p.x += Math.sin(time * 5) * 0.16 * this.#saw; _pose.p.y += Math.sin(time * 7.3) * 0.1 * this.#saw;
      _pose.q.multiply(_q.setFromEuler(new THREE.Euler(Math.sin(time * 7.3) * 0.16 * this.#saw, Math.sin(time * 5) * 0.22 * this.#saw, 0)));
      _pose.p.x += Math.sin(time * 190) * 0.012 * this.#saw; _pose.p.y += Math.cos(time * 170) * 0.012 * this.#saw;
    }
    if (this.#block > 0.01 && set.block) { _pose.p.lerp(set.block.p, this.#block); _pose.q.slerp(set.block.q, this.#block); }
    if (this.species === 'duck') { _pose.p.z = Math.min(_pose.p.z - 0.22, -0.6); _pose.p.x += 0.12; } // around the round breast
    if (this.species === 'boar') { _pose.p.x += 0.3 * (1 - this.#block); _pose.p.z -= 0.12; _pose.p.y -= 0.12 + this.#block * 0.4; } // past the long snout
    const reload = spec.gun ? this.timers.get('reload') : 0, tilt = reload > 0 ? plateau(reload, 0, 1, 0.15) : 0;
    _pose.p.y += Math.sin(this.#phase * Math.PI * 4) * 0.05 * Math.min(this.#run, 1) - tilt * 0.12; _pose.p.z += this.#recoil * 0.2; _pose.p.y += Math.sin(time * 2.2) * 0.012;
    _pose.q.multiply(_q.setFromEuler(new THREE.Euler(this.#recoil * 0.4 + tilt * 0.5, 0, tilt * 0.4)));
    // Middle of the shoulders, turned by the aim.
    _v.set(0, s.shoulder[1] - s.chest[1], s.shoulder[2] - s.chest[2]).applyMatrix4(_chest);
    shoulders.position.copy(_v);
    shoulders.quaternion.setFromAxisAngle(X, this.#pitch * (t > 0 && this.#arm !== 'pitchfork' ? 0.6 : 0.9));
    _hand.copy(_pose.p).multiplyScalar(reach).applyQuaternion(shoulders.quaternion).add(shoulders.position);
    _q3.copy(shoulders.quaternion).multiply(_pose.q);
    // Keep the grip within the reach of both arms.
    for (let pass = 0; pass < 3; pass++) for (const [n, grip] of [['FL', spec.two], ['FR', [0, 0, 0]]]) {
      if (!grip) continue;
      _v.copy(this.bones[`leg${n}`].position).applyMatrix4(_chest);
      _target.fromArray(grip).multiplyScalar(scale).applyQuaternion(_q3).add(_hand).sub(_v);
      const d = _target.length(), max = reach * 0.97 + s.hand * 0.6;
      if (d > max) _hand.addScaledVector(_target, -(d - max) / d);
    }
    holder.position.copy(_hand); holder.quaternion.copy(_q3);
    const two = spec.two && !(spec.gun && reload > 0.1 && reload < 0.85);
    for (const [n, side, grip] of [['FR', 1, [0, 0, 0]], ['FL', -1, two ? spec.two : null]]) {
      const bone = this.bones[`leg${n}`];
      _v.copy(bone.position).applyMatrix4(_chest); // the shoulder
      if (grip) _target.fromArray(grip).multiplyScalar(scale).applyQuaternion(_q3).add(_hand);
      else if (this.#block > 0.05 && id === 'pan') { _target.set(-0.03, 0.2, 0.05).multiplyScalar(scale).applyQuaternion(_q3).add(_hand); }
      else if (reload > 0) _target.set(-0.05, -0.12 - 0.12 * Math.sin(time * 9), -0.05).multiplyScalar(scale).applyQuaternion(_q3).add(_hand);
      else { const wave = Math.cos(this.#phase * Math.PI * 2) * 0.16 * Math.min(this.#run, 1); _target.set(-0.62 - (t > 0 ? 0.25 : 0), -0.5 + (t > 0 ? 0.35 : 0), -0.42 - wave).multiplyScalar(reach).add(shoulders.position); }
      const target = _target.clone(), away = _v.sub(target);
      _target.addScaledVector(away.normalize(), s.hand); // the wrist stops short, the paw closes around the grip
      _pole.set(side * 1, -0.85, 0.45);
      this.#reachFor(n, _chest, s.arms, _pole.clone());
      this.bones[`paw${n}`].quaternion.setFromAxisAngle(X, this.species === 'duck' ? (grip ? -0.5 : 0.1) : grip ? -1.05 : -0.6);
    }
    this.trail.update(BODY_POSES, id, this.#combo, t, this.#dur, reach, scale);
    animateArm(id, weapon.bones, { time, saw: id === 'chainsaw' ? Math.max(this.#saw, 0.001) : 0, reload, shot: pulse(this.timers.get('shoot'), 0.3) });
    if (this.#saw < 0.02 && id === 'chainsaw') animateArm(id, weapon.bones, { time: 0, saw: 0 });
  }

  dispose() {
    super.dispose();
    this.trail.dispose();
    for (const { mesh } of this.#weapons.values()) mesh.skeleton.dispose();
  }
}

export const createAnimal = (species, options) => new Animal(species, options);

// Big animals deflate a little, otherwise a single bear fills the whole truck bed.
const CARCASS_SCALE = { duck: 1, rabbit: 1, wolf: 0.95, boar: 0.88, bear: 0.76 };

const carcassGeometry = memo((key) => {
  const [species, gold] = key.split('|'), model = animalModel(`${species}||${gold}`), posed = model.instance(bodyMaterial);
  poseDead(posed.bones, species, 1);
  const geometry = model.bake(posed);
  posed.mesh.skeleton.dispose();
  geometry.scale(...Array(3).fill(CARCASS_SCALE[species]));
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  geometry.translate(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2);
  geometry.computeBoundingSphere();
  return geometry;
});

/** Where head, neck and chest are on a carcass, for what it wears. */
const carcassSpots = memo((species) => {
  const posed = animalModel(`${species}||`).instance(bodyMaterial), geometry = carcassGeometry(`${species}|`), k = CARCASS_SCALE[species];
  poseDead(posed.bones, species, 1);
  posed.mesh.updateMatrixWorld(true);
  const baked = animalModel(`${species}||`).bake(posed);
  baked.scale(k, k, k); baked.computeBoundingBox(); geometry.computeBoundingBox();
  const move = geometry.boundingBox.min.clone().sub(baked.boundingBox.min), into = posed.mesh.matrixWorld.clone().invert(), spots = {};
  for (const name of ['head', 'neck', 'chest']) if (posed.bones[name]) spots[name] = new THREE.Matrix4().makeTranslation(move).scale(new THREE.Vector3(k, k, k)).multiply(into).multiply(posed.bones[name].matrixWorld);
  posed.mesh.skeleton.dispose(); baked.dispose();
  return spots;
});
/** Something with bones like an actor, for attachCosmetic(): parts of the carcass `mesh`. */
export function carcassBones(mesh, species) {
  const bones = {};
  for (const [name, matrix] of Object.entries(carcassSpots(species))) { const o = bones[name] = new THREE.Object3D(); matrix.decompose(o.position, o.quaternion, o.scale); mesh.add(o); }
  return { species, bones };
}

/** Dead animal on its side; origin on the ground under its middle. All clones share one geometry. */
export function createCarcass(species, { gold = false } = {}) {
  const mesh = new THREE.Mesh(carcassGeometry(`${species}|${gold ? 1 : ''}`), bodyMaterial);
  mesh.castShadow = mesh.receiveShadow = true;
  return useLods(mesh, animalModel(`${species}||${gold ? 1 : ''}`), BODY_LODS);
}
