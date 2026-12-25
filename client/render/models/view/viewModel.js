// First-person view model. Lives under the camera; see materials.js for the trick that keeps it out of walls.
import * as THREE from 'three';
import { WEAPONS } from '../../../../shared/defs.js';
import { toughViewMaterial, viewMaterial, VIEW_F } from '../materials.js';
import { glow, memo, Rig } from '../rig.js';
import { clamp, damp, lerp, plateau, pulse, setShown, smoothstep, Timers } from '../anim.js';
import { GUNS, gunModel, poseString } from '../weapons/index.js';
import { armsModel, bootModel } from './arms.js';
import { animalViewModel } from './animalHands.js';

// Resting place of the gun's grip in camera space, and its distance when aiming.
const HOLD = {
  pistol: { hip: [0.13, -0.165, -0.47], yaw: 0.05, aimZ: -0.46 },
  rifle: { hip: [0.15, -0.195, -0.4], yaw: 0.045, aimZ: -0.31 },
  heavy: { hip: [0.17, -0.33, -0.42], yaw: 0.05, aimZ: -0.5 },
  throw: { hip: [0.19, -0.17, -0.5], yaw: 0, aimZ: -0.5 },
};
const WRIST_R = new THREE.Vector3(0.018, -0.02, 0.066);
const ELBOW_R = new THREE.Vector3(0.14, -0.26, 0.36);
const ELBOW_L = new THREE.Vector3(-0.26, -0.34, 0.2);
const WRIST_L = { fistL: new THREE.Vector3(-0.018, -0.02, 0.06), cradleL: new THREE.Vector3(-0.035, -0.055, 0.05) };
const FORWARD = new THREE.Vector3(0, 0, 1);
const DEFAULT_TIME = { shoot: 0.12, attack: 0.38, ability: 0.8, special: 0.8, kick: 0.45, equip: 0.4, reload: 2 };

const flashModel = memo(() => {
  const b = new Rig();
  const yellow = glow(0xffd84a), white = glow(0xfff6d8), orange = glow(0xff8a1e);
  b.tube(0.001, 0.028, 0.15, yellow, [0, 0, -0.075], { seg: 6 });
  b.ball(0.026, white, [0, 0, -0.01], { detail: 0 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    b.post(0.001, 0.017, 0.085, i % 2 ? yellow : orange, [-Math.sin(a) * 0.045, Math.cos(a) * 0.045, -0.02], { r: [-0.35, 0, a], seg: 4 });
  }
  return b.build();
});

const _hand = new THREE.Vector3(), _mag = new THREE.Vector3(), _dir = new THREE.Vector3(), _wrist = new THREE.Vector3();

class ViewModel {
  #timers = new Timers();
  #guns = new Map();
  #animals = new Map();
  #sprint = 0; #slide = 0; #air = 0; #aim = 0;
  #swayX = 0; #swayY = 0;
  #bobPhase = 0; #bobSize = 0;
  #recoil = 0; #recoilRoll = 0; #flashTime = 0;
  #drumAngle = 0; #drumTarget = 0; #time = 0;
  #loaded = true;

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'viewmodel';
    this.pivot = new THREE.Group(); // gun space
    this.group.add(this.pivot);
    this.arms = armsModel().instance(viewMaterial);
    this.flash = flashModel().still(viewMaterial);
    this.boot = bootModel().still(viewMaterial);
    this.pivot.add(this.arms.mesh, this.flash);
    this.group.add(this.boot);
    for (const mesh of [this.arms.mesh, this.flash, this.boot]) { mesh.frustumCulled = false; mesh.receiveShadow = true; }
    this.weapon = null; this.gun = null; this.def = null;
    this.species = null; this.animal = null;
    this.#refresh();
  }

  #refresh() {
    this.pivot.visible = !!this.gun;
    this.flash.visible = this.boot.visible = false;
  }

  /** Shows a weapon (or nothing for null). loaded = false hides the bolt, duck or thrown item until a reload. */
  setWeapon(id, loaded = true) {
    if (id && this.weapon === id) { this.#loaded ||= loaded; return; }
    if (this.gun) this.gun.mesh.visible = false;
    this.weapon = id;
    this.gun = null;
    if (id) {
      this.setAnimal(null);
      if (!this.#guns.has(id)) {
        const gun = gunModel(id).instance(viewMaterial);
        gun.mesh.frustumCulled = false;
        gun.mesh.receiveShadow = true;
        gun.magCentre = new THREE.Vector3().fromArray(gun.bones.mag ? gunModel(id).centre('mag') : [0, 0, 0]);
        this.#guns.set(id, gun);
        this.pivot.add(gun.mesh);
      }
      this.gun = this.#guns.get(id);
      this.gun.mesh.visible = true;
      this.def = GUNS[id];
      this.#loaded = loaded;
      this.#recoil = 0; this.#drumAngle = this.#drumTarget = 0;
      for (const name of ['reload', 'shoot', 'cycle', 'attack']) this.#timers.stop(name);
      this.flash.position.fromArray(this.def.muzzle ?? [0, 0, 0]);
      this.trigger('equip');
    }
    this.#refresh();
  }

  setAnimal(species) {
    if (this.species === species) return;
    if (this.animal) this.animal.mesh.visible = false;
    this.species = species;
    this.animal = null;
    if (species) {
      this.setWeapon(null);
      if (!this.#animals.has(species)) {
        const animal = animalViewModel(species).instance(viewMaterial);
        animal.mesh.frustumCulled = false;
        animal.mesh.receiveShadow = true;
        animal.home = Object.fromEntries(Object.entries(animal.bones).map(([name, bone]) => [name, bone.position.clone()]));
        this.#animals.set(species, animal);
        this.group.add(animal.mesh);
      }
      this.animal = this.#animals.get(species);
      this.animal.mesh.visible = true;
      this.setTough(false);
      this.trigger('equip');
    }
  }

  /** Boar with a thick skin glows. */
  setTough(on) { if (this.animal) this.animal.mesh.material = on ? toughViewMaterial : viewMaterial; }

  trigger(name, duration) {
    const spec = this.weapon && WEAPONS[this.weapon];
    if (name === 'reload' && spec) duration ??= spec.reload;
    this.#timers.start(name, duration ?? DEFAULT_TIME[name] ?? 0.4);
    if (name !== 'shoot' || !spec) return;
    this.#timers.stop('reload');
    this.#recoil = Math.min(this.#recoil + 0.25 + spec.recoil[0] * 0.16, 1.5);
    this.#recoilRoll = (Math.random() - 0.5) * (0.3 + spec.recoil[1]);
    this.#drumTarget -= Math.PI / 3;
    if (this.def.action === 'pump') this.#timers.start('cycle', 0.65);
    if (this.def.action === 'bolt') this.#timers.start('cycle', 1.05);
    if (this.def.action === 'duck') this.#timers.start('cycle', 0.8);
    if (this.def.action === 'string' || this.def.hold === 'throw') this.#loaded = false;
    if (this.def.action !== 'string' && this.def.hold !== 'throw') {
      this.#flashTime = 0.045;
      this.flash.rotation.z = Math.random() * 6;
      this.flash.scale.setScalar(spec.silent ? 0.35 : clamp(0.75 + spec.recoil[0] * 0.12, 0.8, 1.6));
    }
  }

  /** sway = view change in this frame in radians, [right, up]. spin = minigun barrel speed 0..1. */
  update({ dt, speed = 0, aim = 0, grounded = true, sway = [0, 0], slide = false, sprint = false, spin = 0 }) {
    this.#time += dt;
    this.#timers.update(dt);
    const busy = this.#timers.get('reload') > 0 || this.#timers.get('shoot') > 0;
    this.#aim = aim;
    this.#sprint = damp(this.#sprint, sprint && !busy && aim < 0.3 ? 1 : 0, 11, dt);
    this.#slide = damp(this.#slide, slide ? 1 : 0, 10, dt);
    this.#air = damp(this.#air, grounded ? 0 : 1, 9, dt);
    const rate = 1 / Math.max(dt, 0.004);
    this.#swayX = damp(this.#swayX, clamp(sway[0] * rate * 0.012, -0.05, 0.05), 12, dt);
    this.#swayY = damp(this.#swayY, clamp(sway[1] * rate * 0.012, -0.05, 0.05), 12, dt);
    this.#bobPhase += dt * (3 + speed * 0.95);
    this.#bobSize = damp(this.#bobSize, grounded && !slide ? clamp(speed / 8, 0, 1.2) : 0, 8, dt);
    this.#recoil = damp(this.#recoil, 0, 11, dt);
    this.#flashTime -= dt;
    this.#updateBoot(this.#timers.get('kick'));
    if (this.gun) this.#updateGun(dt, spin);
    if (this.animal) this.#updateAnimal();
  }

  #updateBoot(t) {
    this.boot.visible = t > 0;
    if (!t) return;
    const k = pulse(t, 0.4);
    this.boot.position.set(0.06 - k * 0.04, lerp(-0.75, -0.16, k), lerp(-0.3, -0.72, k));
    this.boot.rotation.set(lerp(-1.1, 0.12, k), 0.08, 0.1);
  }

  #updateGun(dt, spin) {
    const { def, pivot } = this, hold = HOLD[def.hold], bones = this.gun.bones;
    const aim = def.hold === 'throw' ? 0 : smoothstep(this.#aim, 0, 1), hip = 1 - aim;
    const reload = this.#timers.get('reload'), equip = this.#timers.get('equip'), kick = pulse(this.#timers.get('kick'), 0.4);
    const bob = this.#bobSize * (0.12 + 0.88 * hip), phase = this.#bobPhase, sprint = this.#sprint;
    const drop = equip > 0 ? 1 - smoothstep(equip, 0, 0.85) : 0;
    const compact = def.hold === 'pistol' || def.hold === 'throw' ? 0.45 : 1;

    // The scope overlay replaces the rifle once it is fully raised.
    pivot.visible = !(WEAPONS[this.weapon].scope && this.#aim > 0.85);

    pivot.position.set(
      lerp(hold.hip[0], 0, aim) + Math.cos(phase) * 0.011 * bob - this.#swayX * hip * 0.7 - sprint * 0.03 - this.#slide * 0.03 * hip,
      lerp(hold.hip[1], -(def.sight ?? 0), aim) - Math.abs(Math.sin(phase)) * 0.013 * bob + Math.sin(this.#time * 1.6) * 0.0018 * hip
        - this.#swayY * hip * 0.5 - this.#air * 0.02 * hip - sprint * 0.035 * compact - drop * 0.34 - kick * 0.05 + this.#slide * 0.025 * hip,
      lerp(hold.hip[2], hold.aimZ, aim) + this.#recoil * (0.05 + 0.02 * hip) + sprint * 0.05,
    );
    pivot.rotation.set(
      this.#recoil * (0.05 + 0.09 * hip) - sprint * 0.3 * compact - drop * 0.9 - this.#swayY * 1.1 * hip - kick * 0.25,
      hold.yaw * hip + sprint * 0.62 * compact - this.#swayX * 1.3 * hip + kick * 0.3,
      this.#recoil * this.#recoilRoll * 0.12 + this.#slide * 0.32 * hip - this.#swayX * 1.2 * hip + Math.cos(phase) * 0.012 * bob,
    );

    this.flash.visible = this.#flashTime > 0;
    this.#poseHands(def, reload);
    this.#poseAction(def, bones, dt, spin);
    if (reload > 0) this.#poseReload(def, bones, reload);
    else if (bones.mag) this.#restMag(bones);
    this.#placeArms();
  }

  #restMag(bones) {
    bones.mag.rotation.set(0, 0, 0);
    bones.mag.position.fromArray(this.#magHome());
    setShown(bones.mag, true);
  }

  #magHome() { return gunModel(this.weapon).layout.find((b) => b.name === 'mag').pos; }

  /** Default hands: the right one on the grip, the left one on the forend. Later steps may move them. */
  #poseHands(def, reload) {
    const { handR, fistL, cradleL, remote } = this.arms.bones;
    handR.position.set(0, 0, 0);
    handR.rotation.set(0, 0, 0);
    const throwing = def.hold === 'throw';
    this.left = def.foreHand || def.hold === 'pistol' || throwing || (reload > 0.08 && reload < 0.9) ? fistL : cradleL;
    setShown(fistL, this.left === fistL);
    setShown(cradleL, this.left === cradleL);
    setShown(remote, def.left === 'remote');
    this.left.rotation.set(0, 0, 0);
    if (throwing) {
      const press = pulse(this.#timers.get('attack'), 0.3);
      if (def.left === 'remote') this.left.position.set(-0.32, 0.02 + press * 0.05, 0.02 - press * 0.05);
      else this.left.position.set(-0.5, -0.3, 0.1);
      this.left.rotation.set(press * 0.3, -0.25, 0);
    } else {
      this.left.position.fromArray(def.fore);
      if (def.foreHand === 'top') this.left.rotation.set(0, 0, -Math.PI / 2);
      if (def.hold === 'pistol' && !def.foreHand) this.left.position.x -= 0.006;
    }
  }

  #poseAction(def, bones, dt, spin) {
    const shot = this.#timers.get('shoot'), cycle = this.#timers.get('cycle'), hands = this.arms.bones;
    if (bones.slide) bones.slide.position.z = pulse(shot, 0.3) * 0.036;
    if (bones.barrels) bones.barrels.rotation.z -= spin * dt * 34;
    if (bones.drum) {
      this.#drumAngle = damp(this.#drumAngle, this.#drumTarget, 22, dt);
      bones.drum.rotation.set(0, 0, this.#drumAngle);
      bones.drum.position.x = 0;
    }
    if (bones.shell) setShown(bones.shell, false);
    if (bones.break) bones.break.rotation.x = 0;
    if (bones.coils) {
      bones.coils.rotation.z = this.#time * 1.5;
      const k = 1 + pulse(this.#timers.get('shoot'), 0.2) * 0.35;
      bones.coils.scale.set(k, k, 1);
    }
    if (bones.pump) {
      const back = pulse(clamp((cycle - 0.3) / 0.7, 0, 1), 0.45) * 0.1;
      bones.pump.position.z = -0.31 + back;
      this.left.position.z += back;
    }
    if (def.action === 'bolt') this.#poseBolt(bones, clamp((cycle - 0.25) / 0.75, 0, 1));
    if (def.action === 'string') {
      poseString(bones, this.#loaded ? 1 : 0);
      setShown(bones.bolt, this.#loaded);
      bones.bolt.position.set(0, 0.1, -0.2);
    }
    if (bones.duck) { // the next duck slides up from inside the tube
      const out = cycle > 0 ? smoothstep(cycle, 0.45, 0.95) : 1;
      bones.duck.position.set(0, 0.11, -0.37 + (1 - out) * 0.17);
      setShown(bones.duck, this.#loaded && (cycle === 0 || cycle > 0.4));
    }
    if (def.hold === 'throw') {
      const swing = pulse(shot, 0.55), root = bones.root, inHand = def.inHand;
      hands.handR.position.set(-swing * 0.1, swing * 0.1, -swing * 0.22);
      hands.handR.rotation.x = -swing * 0.9;
      root.position.copy(hands.handR.position);
      if (inHand) root.position.x += inHand.pos[0], root.position.y += inHand.pos[1], root.position.z += inHand.pos[2];
      root.rotation.set(hands.handR.rotation.x + (inHand ? 0.35 : 0), 0, inHand ? 0.12 : -0.12);
      root.scale.setScalar(this.#loaded || shot > 0 && shot < 0.35 ? inHand?.scale ?? 1 : 1e-4);
      if (bones.spark) bones.spark.scale.setScalar(0.8 + 0.4 * Math.abs(Math.sin(this.#time * 31)));
    }
  }

  /** k 0..1: lift the handle, pull back, push forward, close. The right hand follows the knob. */
  #poseBolt(bones, k) {
    const lift = plateau(k, 0.05, 0.98, 0.18), back = plateau(k, 0.22, 0.82, 0.2) * 0.085, hand = this.arms.bones.handR;
    bones.bolt.rotation.z = lift * 0.95;
    bones.bolt.position.z = 0.03 + back;
    const w = plateau(k, 0, 1, 0.14);
    hand.position.set(w * 0.085, w * (0.09 + lift * 0.03), w * (0.05 + back));
    hand.rotation.set(0, 0, -w * 0.9);
  }

  #poseReload(def, bones, t) {
    const { pivot, left } = this;
    const tilt = plateau(t, 0, 1, 0.14);
    const hand = left.position;
    const reach = (x, y, z, w) => hand.lerp(_hand.set(x, y, z), w);
    switch (def.reload) {
      case 'mag': {
        pivot.rotation.z += tilt * (def.hold === 'heavy' ? -0.12 : -0.3);
        pivot.rotation.x += tilt * 0.22;
        pivot.position.y += tilt * 0.035;
        const out = plateau(t, 0.12, 0.58, 0.17);
        _mag.fromArray(def.magOut).multiplyScalar(out);
        bones.mag.position.fromArray(this.#magHome()).add(_mag);
        bones.mag.rotation.set(out * 0.35, 0, out * 0.25);
        _mag.add(this.gun.magCentre);
        reach(_mag.x, _mag.y - 0.03, _mag.z, plateau(t, 0, 0.7, 0.12));
        const pull = pulse(clamp((t - 0.7) / 0.2, 0, 1), 0.5);
        if (bones.slide) {
          bones.slide.position.z = pull * 0.045;
          reach(-0.02, 0.105, 0.0 + pull * 0.045, plateau(t, 0.66, 0.96, 0.08));
        }
        pivot.position.y += pulse(clamp((t - 0.5) / 0.14, 0, 1), 0.4) * 0.018;
        break;
      }
      case 'drum': {
        const open = plateau(t, 0.08, 0.86, 0.1);
        pivot.rotation.x += tilt * 0.55;
        pivot.rotation.z += tilt * 0.25;
        pivot.position.y += tilt * 0.04;
        bones.drum.position.x = -open * 0.052;
        bones.drum.rotation.z = this.#drumAngle + smoothstep(t, 0.68, 0.98) * Math.PI * 6;
        const feed = Math.abs(Math.sin(clamp((t - 0.2) / 0.5, 0, 1) * Math.PI * 3));
        reach(-0.075 - feed * 0.03, 0.04 - feed * 0.14, 0.03 + feed * 0.05, plateau(t, 0.05, 0.8, 0.12));
        break;
      }
      case 'break': {
        const open = plateau(t, 0.08, 0.84, 0.12), load = smoothstep(t, 0.3, 0.6);
        pivot.rotation.x += tilt * 0.32;
        pivot.rotation.z += tilt * -0.22;
        bones.break.rotation.x = -open * 0.62;
        setShown(bones.shell, t > 0.24 && t < 0.66);
        bones.shell.position.set(lerp(-0.12, 0, load), lerp(-0.18, 0.105, load), lerp(0.12, -0.05, load));
        bones.shell.rotation.x = -0.62 * load;
        reach(bones.shell.position.x - 0.02, bones.shell.position.y - 0.02, bones.shell.position.z + 0.04, plateau(t, 0.14, 0.76, 0.1));
        break;
      }
      case 'shells': {
        pivot.rotation.x += tilt * 0.3;
        pivot.rotation.z += tilt * -0.4;
        pivot.position.y += tilt * 0.04;
        const u = clamp((t - 0.08) / 0.72, 0, 1), k = Math.abs(Math.sin(u * Math.PI * 4)), feeding = u > 0 && u < 1;
        setShown(bones.shell, feeding && Math.sin(u * Math.PI * 8) > 0);
        bones.shell.position.set(lerp(-0.08, 0, k), lerp(-0.16, 0.03, k), lerp(0.04, -0.07, k));
        reach(bones.shell.position.x, bones.shell.position.y - 0.035, bones.shell.position.z + 0.02, plateau(t, 0.02, 0.86, 0.08));
        const rack = pulse(clamp((t - 0.84) / 0.16, 0, 1), 0.5) * 0.1;
        bones.pump.position.z = -0.31 + rack;
        hand.z += rack;
        break;
      }
      case 'bolt': {
        pivot.rotation.x += tilt * 0.2;
        pivot.rotation.z += tilt * 0.28;
        this.#poseBolt(bones, t);
        const u = clamp((t - 0.25) / 0.45, 0, 1), k = Math.abs(Math.sin(u * Math.PI * 2.5));
        setShown(bones.shell, u > 0 && u < 1 && Math.sin(u * Math.PI * 5) > 0);
        bones.shell.position.set(lerp(-0.1, 0, k), lerp(0.02, 0.115, k), lerp(0.06, -0.02, k));
        reach(bones.shell.position.x - 0.03, bones.shell.position.y - 0.02, bones.shell.position.z + 0.02, plateau(t, 0.14, 0.8, 0.12));
        break;
      }
      case 'string': {
        const pulled = smoothstep(t, 0.18, 0.5), seat = smoothstep(t, 0.62, 0.82);
        pivot.rotation.x += tilt * -0.12;
        pivot.rotation.z += tilt * 0.12;
        poseString(bones, pulled);
        setShown(bones.bolt, t > 0.58);
        bones.bolt.position.set(lerp(-0.1, 0, seat), lerp(0.02, 0.1, seat), lerp(-0.05, -0.2, seat));
        if (t < 0.56) reach(-0.012, 0.12, -0.297 + pulled * 0.267, smoothstep(t, 0, 0.16));
        else reach(bones.bolt.position.x - 0.02, bones.bolt.position.y - 0.01, bones.bolt.position.z + 0.1, 1 - smoothstep(t, 0.86, 1));
        this.#loaded = t > 0.58;
        break;
      }
      case 'duck': {
        const push = smoothstep(t, 0.35, 0.72);
        pivot.rotation.x += tilt * 0.28;
        pivot.rotation.y += tilt * 0.35;
        setShown(bones.duck, t > 0.2);
        bones.duck.position.set(lerp(-0.22, 0, push), lerp(-0.2, 0.11, push), lerp(-0.42, -0.37, push) - Math.sin(push * Math.PI) * 0.12);
        reach(bones.duck.position.x - 0.01, bones.duck.position.y - 0.06, bones.duck.position.z - 0.02, plateau(t, 0.05, 0.9, 0.14));
        this.#loaded = true;
        break;
      }
      case 'throw': { // take the next one from the bag
        if (t > 0.35) this.#loaded = true;
        pivot.position.y -= (1 - smoothstep(Math.abs(t - 0.35), 0, 0.5)) * 0.32;
        break;
      }
    }
  }

  #placeArms() {
    const { handR, armR, armL } = this.arms.bones;
    _wrist.copy(WRIST_R).applyQuaternion(handR.quaternion).add(handR.position);
    this.#aimArm(armR, _wrist, ELBOW_R);
    _wrist.copy(WRIST_L[this.left.name]).applyQuaternion(this.left.quaternion).add(this.left.position);
    this.#aimArm(armL, _wrist, ELBOW_L);
  }

  #aimArm(arm, wrist, elbow) {
    arm.position.copy(wrist);
    arm.quaternion.setFromUnitVectors(FORWARD, _dir.copy(elbow).sub(wrist).normalize());
  }

  #updateAnimal() {
    const { mesh, bones, home } = this.animal, { snout, jaw, limbR, limbL } = bones;
    const phase = this.#bobPhase, size = this.#bobSize, equip = this.#timers.get('equip');
    const attack = pulse(this.#timers.get('attack'), 0.35), ability = pulse(this.#timers.get('ability'), 0.25), special = this.#timers.get('special');
    const flying = this.species === 'duck' ? this.#air : 0;
    mesh.position.set(-this.#swayX * 0.6, -this.#swayY * 0.5 - (equip > 0 ? (1 - smoothstep(equip, 0, 1)) * 0.3 : 0), 0);
    mesh.rotation.set(0, 0, -this.#swayX * 0.8 + this.#slide * 0.2);
    snout.position.copy(home.snout);
    snout.position.y -= Math.abs(Math.sin(phase)) * 0.012 * size;
    snout.rotation.set(0, 0, 0);
    jaw.rotation.x = -0.05;
    for (const [limb, s] of [[limbR, 1], [limbL, -1]]) {
      limb.position.copy(home[s > 0 ? 'limbR' : 'limbL']);
      const step = Math.sin(phase + (s > 0 ? 0 : Math.PI));
      limb.position.y += step * 0.035 * size - (1 - size) * 0.012 - this.#air * 0.02;
      limb.position.z += Math.cos(phase + (s > 0 ? 0 : Math.PI)) * 0.05 * size;
      limb.rotation.set(0, 0, 0);
      if (flying) {
        const flap = Math.sin(this.#time * 17);
        limb.rotation.z = s * flap * 0.6 * flying;
        limb.position.y += flying * (0.07 + flap * 0.05);
      }
    }
    if (special > 0) this.#poseSpecial(special);
    switch (this.species) {
      case 'bear': // right paw swipes across, the roar raises both
        limbR.position.x -= attack * 0.42; limbR.position.y += attack * 0.2; limbR.position.z -= attack * 0.12;
        limbR.rotation.set(attack * 0.5, attack * 0.7, attack * 0.7);
        limbR.position.y += ability * 0.26; limbL.position.y += ability * 0.26;
        limbR.rotation.x += ability * 0.9; limbL.rotation.x += ability * 0.9;
        jaw.rotation.x -= Math.max(ability * 0.75, attack * 0.3);
        snout.position.y += ability * 0.06;
        snout.rotation.x = ability * 0.3 + Math.sin(this.#time * 60) * ability * 0.02;
        break;
      case 'boar': // tusks jerk upwards; the charge lowers the head
        snout.position.y += attack * 0.055 + ability * 0.02;
        snout.position.z -= attack * 0.1 + ability * 0.1;
        snout.rotation.x = attack * 0.5 - ability * 0.12 + Math.sin(this.#time * 40) * ability * 0.04;
        break;
      case 'duck':
        snout.position.z -= attack * 0.13;
        snout.position.y += attack * 0.035;
        snout.rotation.x = attack * 0.06 - ability * 0.15;
        jaw.rotation.x -= Math.max(pulse(this.#timers.get('quack'), 0.3), ability * 0.6) * 0.45;
        break;
      default: // wolf and rabbit bite; their jump stretches the paws forward
        snout.position.z -= attack * 0.11;
        snout.position.y += attack * 0.05 + ability * 0.02;
        snout.rotation.x = attack * 0.15;
        jaw.rotation.x -= Math.max(attack, ability * 0.7) * 0.6;
        for (const limb of [limbR, limbL]) { limb.position.z -= ability * 0.16; limb.position.y += ability * 0.1; limb.position.x *= 1 - ability * 0.35; }
    }
  }

  #poseSpecial(t) {
    const { snout, jaw, limbR, limbL } = this.animal.bones, k = pulse(t, 0.3);
    if (this.species === 'bear') { // both paws up, then down on the ground
      const y = pulse(t, 0.4) * 0.34 - pulse(clamp((t - 0.42) / 0.58, 0, 1), 0.3) * 0.3;
      for (const limb of [limbR, limbL]) { limb.position.y += y; limb.rotation.x += y * 2.4; limb.position.z -= Math.max(0, -y) * 0.4; }
      jaw.rotation.x -= k * 0.5;
    } else if (this.species === 'wolf') { // muzzle to the sky
      snout.position.y += k * 0.09; snout.rotation.x += k * 0.75; jaw.rotation.x -= k * 0.4;
    } else if (this.species === 'boar') {
      snout.position.y += k * 0.04; snout.rotation.z += Math.sin(this.#time * 45) * k * 0.12;
    } else if (this.species === 'duck') for (const limb of [limbR, limbL]) { limb.position.z += k * 0.2; limb.position.y -= k * 0.06; }
  }

  /** World position of the muzzle as it appears on the screen (tracers start here). Works for animals too (mouth). */
  muzzle(out) {
    const camera = this.group.parent, muzzle = this.def?.muzzle;
    this.group.updateWorldMatrix(true, true);
    if (this.gun && muzzle) this.pivot.localToWorld(out.fromArray(muzzle));
    else if (this.gun) this.pivot.getWorldPosition(out);
    else this.group.localToWorld(out.set(0, -0.12, -0.5));
    if (!camera?.projectionMatrix) return out;
    // The view model has its own field of view: find the point that the camera shows in the same place.
    camera.worldToLocal(out);
    const k = VIEW_F / camera.projectionMatrix.elements[5];
    out.x *= k; out.y *= k;
    return camera.localToWorld(out);
  }
}

export const createViewModel = () => new ViewModel();
