// First-person view model. Lives under the camera; see materials.js for the trick that keeps it out of walls.
import * as THREE from 'three';
import { WEAPONS } from '../../../../shared/defs.js';
import { ARMS, Trail, VIEW_POSES, animateArm, armModel, sampleSwing } from '../arsenal.js';
import { toughViewFurMaterial, toughViewMaterial, trailViewMaterial, viewFurMaterial, viewHeat, viewMaterial, VIEW_F } from '../materials.js';
import { memo } from '../rig.js';
import { clamp, damp, lerp, plateau, pulse, setShown, smoothstep, Timers } from '../anim.js';
import { GUNS, gunModel, poseString } from '../weapons/index.js';
import { armsModel, bootModel } from './arms.js';
import { animalViewModel } from './animalHands.js';

// Resting place of the gun's grip in camera space, and its distance when aiming.
const HOLD = {
  pistol: { hip: [0.135, -0.172, -0.48], yaw: 0.05, aimZ: -0.46 },
  rifle: { hip: [0.15, -0.195, -0.4], yaw: 0.045, aimZ: -0.31 },
  heavy: { hip: [0.17, -0.33, -0.42], yaw: 0.05, aimZ: -0.5 },
  throw: { hip: [0.19, -0.17, -0.5], yaw: 0, aimZ: -0.5 },
};
const WRIST_R = new THREE.Vector3(0.018, -0.02, 0.066);
const ELBOW_R = new THREE.Vector3(0.14, -0.26, 0.36);
const ELBOW_L = new THREE.Vector3(-0.26, -0.34, 0.2);
const WRIST_L = { fistL: new THREE.Vector3(-0.018, -0.02, 0.06), cradleL: new THREE.Vector3(-0.035, -0.055, 0.05) };
const FORWARD = new THREE.Vector3(0, 0, 1);
const DEFAULT_TIME = { shoot: 0.12, attack: 0.38, ability: 0.8, special: 0.8, kick: 0.45, equip: 0.3, reload: 2, mantle: 0.5, swing: 0.5 };

/** Muzzle flash: petals, a tongue and a glow that fade out to black, drawn additively. */
const flashShape = memo(() => {
  const p = [], c = [], hot = [1, 0.86, 0.55], warm = [0.95, 0.42, 0.08], none = [0, 0, 0];
  const tri = (...points) => { for (const [v, k] of points) { p.push(...v); c.push(...k); } };
  for (let i = 0; i < 7; i++) { // petals, uneven and leaning forward
    const a = i * 0.8976 + (i % 2) * 0.2, l = 0.075 + (i * 5 % 4) * 0.017, w = 0.15 + (i % 3) * 0.05, at = (r, d, z) => [Math.sin(a + d) * r, Math.cos(a + d) * r, z], mid = at(l * 0.4, 0, -0.02), tip = at(l, 0, -0.035);
    for (const s of [-1, 1]) { tri([[0, 0, 0], hot], [mid, warm], [at(l * 0.36, s * w * 1.6, -0.012), none]); tri([mid, warm], [tip, none], [at(l * 0.36, s * w * 1.6, -0.012), none]); }
  }
  for (let i = 0; i < 3; i++) { // tongue
    const a = i * 1.047 + 0.3, x = Math.cos(a), y = Math.sin(a);
    for (const s of [-1, 1]) { tri([[0, 0, 0.01], hot], [[0, 0, -0.07], warm], [[x * s * 0.026, y * s * 0.026, -0.05], none]); tri([[0, 0, -0.07], warm], [[0, 0, -0.2], none], [[x * s * 0.026, y * s * 0.026, -0.05], none]); tri([[0, 0, 0.01], hot], [[x * s * 0.012, y * s * 0.012, 0.004], warm], [[x * s * 0.026, y * s * 0.026, -0.05], none]); }
  }
  for (let i = 0; i < 18; i++) { const at = (k, r) => [Math.cos(k * 0.349) * r, Math.sin(k * 0.349) * r, -0.004]; tri([[0, 0, -0.004], [1, 0.8, 0.42]], [at(i, 0.024), [0.7, 0.36, 0.1]], [at(i + 1, 0.024), [0.7, 0.36, 0.1]]); tri([at(i, 0.024), [0.7, 0.36, 0.1]], [at(i, 0.062), none], [at(i + 1, 0.062), none]); tri([at(i, 0.024), [0.7, 0.36, 0.1]], [at(i + 1, 0.062), none], [at(i + 1, 0.024), [0.7, 0.36, 0.1]]); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return geo;
});

const ELBOWS = { R: new THREE.Vector3(0.36, -0.56, 0.1), L: new THREE.Vector3(-0.42, -0.56, 0.06) };
const ARM_KICK = { nailgun: 0.35, sawnoff: 1.2 };
const _place = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, _q = new THREE.Quaternion(), _e = new THREE.Euler();

const _hand = new THREE.Vector3(), _mag = new THREE.Vector3(), _dir = new THREE.Vector3(), _wrist = new THREE.Vector3();

class ViewModel {
  #timers = new Timers();
  #guns = new Map();
  #hot = []; // the same guns as a list, their barrels cool down every frame
  #animals = new Map();
  #sprint = 0; #slide = 0; #air = 0; #aim = 0;
  #swayX = 0; #swayY = 0;
  #bobPhase = 0; #bobSize = 0;
  #recoil = 0; #recoilRoll = 0; #flashTime = 0;
  #drumAngle = 0; #drumTarget = 0; #time = 0;
  #loaded = true;
  #kickBack = 0; #kickSpeed = 0;
  #combo = 0; #swingTime = 0.5; #saw = 0; #block = 0; #tools = new Map();

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'viewmodel';
    this.pivot = new THREE.Group(); // gun space
    this.group.add(this.pivot);
    this.arms = armsModel().instance(viewMaterial);
    this.flash = new THREE.Mesh(flashShape(), trailViewMaterial);
    this.flash.renderOrder = 7;
    this.boot = bootModel().still(viewMaterial);
    this.pivot.add(this.arms.mesh, this.flash);
    this.group.add(this.boot);
    for (const mesh of [this.arms.mesh, this.flash, this.boot]) { mesh.frustumCulled = false; mesh.receiveShadow = true; }
    this.toolPivot = new THREE.Group(); // an animal's weapon
    this.trail = new Trail(trailViewMaterial);
    this.group.add(this.toolPivot, this.trail.mesh);
    this.arm = null; this.tool = null;
    this.weapon = null; this.gun = null; this.def = null;
    this.species = null; this.animal = null;
    this.#refresh();
  }

  #refresh() {
    this.pivot.visible = !!this.gun;
    if (this.gun) { this.toolPivot.visible = this.trail.mesh.visible = false; if (this.flash.parent !== this.pivot) this.pivot.add(this.flash); }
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
        gun.heat = 0;
        this.#hot.push(gun);
        this.#guns.set(id, gun);
        this.pivot.add(gun.mesh);
      }
      this.gun = this.#guns.get(id);
      this.gun.mesh.visible = true;
      this.def = GUNS[id];
      this.#loaded = loaded;
      this.#recoil = 0; this.#kickBack = this.#kickSpeed = 0; this.#drumAngle = this.#drumTarget = 0;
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
        const coat = animalViewModel(species).shells(3);
        if (coat) {
          const fur = animal.fur = new THREE.SkinnedMesh(coat, viewFurMaterial);
          fur.bind(animal.mesh.skeleton, animal.mesh.bindMatrix);
          fur.frustumCulled = false; fur.receiveShadow = true;
          animal.mesh.add(fur);
        }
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
  setTough(on) {
    if (!this.animal) return;
    this.animal.mesh.material = on ? toughViewMaterial : viewMaterial;
    if (this.animal.fur) this.animal.fur.material = on ? toughViewFurMaterial : viewFurMaterial;
  }

  /** Weapon in the paws of the animal, null = empty paws. Kept when the species changes. */
  setArm(id) {
    if (!ARMS[id]) id = null;
    if (id === this.arm) return;
    if (this.tool) this.tool.mesh.visible = false;
    this.arm = id;
    this.tool = null;
    this.#recoil = this.#kickBack = this.#kickSpeed = 0;
    for (const name of ['reload', 'shoot', 'swing', 'attack']) this.#timers.stop(name);
    this.trigger('equip');
    if (!id) return;
    if (!this.#tools.has(id)) {
      const tool = armModel(id).instance(viewMaterial);
      tool.mesh.frustumCulled = false; tool.mesh.receiveShadow = true;
      this.#tools.set(id, tool);
      this.toolPivot.add(tool.mesh);
    }
    this.tool = this.#tools.get(id);
    this.tool.mesh.visible = true;
    if (ARMS[id].muzzle && id !== 'chainsaw') this.flash.position.fromArray(ARMS[id].muzzle);
  }

  trigger(name, duration, options) {
    if (name === 'swing') { this.#combo = options?.combo ?? 0; this.#swingTime = duration ?? 0.5; }
    if (name === 'shoot' && this.animal && this.arm) this.#fireArm();
    const spec = this.weapon && WEAPONS[this.weapon];
    if (name === 'reload' && spec) duration ??= spec.reload;
    this.#timers.start(name, duration ?? DEFAULT_TIME[name] ?? 0.4);
    if (name !== 'shoot' || !spec) return;
    this.gun.heat = Math.min(1.25, this.gun.heat + (this.def.hot ?? 0.5) * 0.03);
    this.#timers.stop('reload');
    this.#recoil = Math.min(this.#recoil + 0.25 + spec.recoil[0] * 0.16, 1.5);
    this.#kickSpeed += Math.min(5 + spec.recoil[0] * 5, 24);
    this.#recoilRoll = (Math.random() - 0.5) * (0.3 + spec.recoil[1]);
    this.#drumTarget -= Math.PI / 3;
    if (this.def.action === 'pump') this.#timers.start('cycle', 0.65);
    if (this.def.action === 'lever') this.#timers.start('cycle', 0.42);
    if (this.def.action === 'spear' || this.def.action === 'net') this.#loaded = false;
    if (this.def.action === 'bolt') this.#timers.start('cycle', 1.05);
    if (this.def.action === 'duck') this.#timers.start('cycle', 0.8);
    if (this.def.action === 'string' || this.def.hold === 'throw') this.#loaded = false;
    if (this.def.action !== 'string' && this.def.hold !== 'throw' && this.def.action !== 'flame') {
      this.#flashTime = 0.045;
      this.flash.rotation.z = Math.random() * 6;
      this.flash.scale.setScalar(spec.silent || spec.kind === 'projectile' ? 0.35 : clamp(0.75 + spec.recoil[0] * 0.12, 0.8, 1.6));
    }
  }

  #fireArm() {
    this.#timers.stop('reload');
    this.#recoil = Math.min(this.#recoil + (ARM_KICK[this.arm] ?? 0), 1.6);
    this.#kickSpeed += 8 + (ARM_KICK[this.arm] ?? 0) * 12;
    this.#recoilRoll = (Math.random() - 0.5) * 1.2;
    if (this.flash.parent !== this.toolPivot) this.toolPivot.add(this.flash);
    this.#flashTime = 0.045;
    this.flash.rotation.z = Math.random() * 6;
    this.flash.scale.setScalar(this.arm === 'nailgun' ? 0.4 : 1.7);
  }

  /** sway = view change in this frame in radians, [right, up]. spin = minigun barrel speed 0..1. */
  update({ dt, speed = 0, aim = 0, grounded = true, sway = [0, 0], slide = false, sprint = false, spin = 0, revving = false, blocking = false, fuel = 1 }) {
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
    for (let left = Math.min(dt, 0.05); left > 0; left -= 0.008) { // spring behind the recoil: overshoots a little
      const h = Math.min(left, 0.008);
      this.#kickSpeed += (-this.#kickBack * 420 - this.#kickSpeed * 24) * h; this.#kickBack += this.#kickSpeed * h;
    }
    this.#saw = damp(this.#saw, revving && this.arm === 'chainsaw' ? 1 : 0, 12, dt);
    this.#block = damp(this.#block, blocking ? 1 : 0, 18, dt);
    this.#flashTime -= dt;
    this.#updateBoot(this.#timers.get('kick'));
    for (let i = 0; i < this.#hot.length; i++) this.#hot[i].heat = damp(this.#hot[i].heat, 0, this.#hot[i] === this.gun && busy ? 0.08 : 0.3, dt); // barrels also cool down on the back
    viewHeat.value = this.gun ? smoothstep(this.gun.heat, 0.3, 1.1) : 0;
    if (this.gun) this.#updateGun(dt, spin);
    if (this.animal) { this.#updateAnimal(); this.#updateTool(fuel); }
  }

  #updateBoot(t) {
    this.boot.visible = t > 0;
    if (!t) return;
    const k = pulse(t, 0.4);
    this.boot.position.set(0.06 - k * 0.04, lerp(-0.75, -0.16, k), lerp(-0.3, -0.72, k));
    this.boot.rotation.set(lerp(-1.1, 0.12, k), 0.08, 0.1);
  }

  #updateGun(dt, spin) {
    const { def, pivot } = this, hold = HOLD[def.hold], rest = def.hip ?? hold.hip, bones = this.gun.bones;
    const aim = def.hold === 'throw' ? 0 : smoothstep(this.#aim, 0, 1), hip = 1 - aim;
    const reload = this.#timers.get('reload'), equip = this.#timers.get('equip'), kick = pulse(this.#timers.get('kick'), 0.4);
    const bob = this.#bobSize * (0.12 + 0.88 * hip), phase = this.#bobPhase, sprint = this.#sprint;
    const drop = equip > 0 ? (1 - Math.min(equip / 0.8, 1)) ** 2.2 : 0, climb = pulse(this.#timers.get('mantle'), 0.35), spring = this.#kickBack;
    const compact = def.hold === 'pistol' || def.hold === 'throw' ? 0.45 : 1;

    // The scope overlay replaces the rifle once it is fully raised.
    pivot.visible = !(WEAPONS[this.weapon].scope && this.#aim > 0.85);

    pivot.position.set(
      lerp(rest[0], 0, aim) + Math.cos(phase) * 0.011 * bob - this.#swayX * hip * 0.7 - sprint * 0.03 - this.#slide * 0.03 * hip,
      lerp(rest[1], -(def.sight ?? 0), aim) - Math.abs(Math.sin(phase)) * 0.013 * bob + Math.sin(this.#time * 1.6) * 0.0018 * hip
        - this.#swayY * hip * 0.5 - this.#air * 0.02 * hip - sprint * 0.035 * compact - drop * 0.34 - kick * 0.05 - climb * 0.16 + this.#slide * 0.025 * hip,
      lerp(rest[2], hold.aimZ, aim) + this.#recoil * (0.022 + 0.012 * hip) + spring * (0.055 + 0.03 * hip) + sprint * 0.05,
    );
    pivot.rotation.set(
      this.#recoil * (0.03 + 0.05 * hip) + spring * (0.035 + 0.12 * hip) + climb * 0.5 - sprint * 0.3 * compact - drop * 0.9 - this.#swayY * 1.1 * hip - kick * 0.25,
      (def.yaw ?? hold.yaw) * hip + sprint * 0.62 * compact - this.#swayX * 1.3 * hip + kick * 0.3,
      this.#recoil * this.#recoilRoll * 0.12 + this.#slide * 0.32 * hip - this.#swayX * 1.2 * hip + Math.cos(phase) * 0.012 * bob + drop * 0.35 - climb * 0.3,
    );

    this.flash.visible = this.#flashTime > 0;
    this.#poseHands(def, reload);
    this.#poseAction(def, bones, dt, spin);
    if (reload > 0) this.#poseReload(def, bones, reload);
    else if (bones.mag) this.#restMag(bones);
    if (climb > 0 && def.hold !== 'throw') this.left.position.lerp(_hand.set(-0.34, 0.16 + climb * 0.1, -0.42), climb); // the free hand pushes off the edge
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
    this.arms.mesh.geometry.setDrawRange(...armsModel().ranges[this.left === fistL ? 'fistL' : 'cradleL']);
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
      if (def.hold === 'pistol' && !def.foreHand) { // from the hip with one hand; the other one comes up to aim and to reload
        const away = 1 - Math.max(smoothstep(this.#aim, 0.05, 0.8), reload > 0 ? plateau(reload, 0, 1, 0.12) : 0);
        this.left.position.x -= 0.006 + away * 0.2; this.left.position.y -= away * 0.3; this.left.position.z += away * 0.12;
      }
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
    if (bones.lever) { // down and forward, back up again; the right hand goes with it
      const down = pulse(clamp((cycle - 0.12) / 0.8, 0, 1), 0.42), hand = hands.handR;
      this.#swingLever(bones, down);
      hand.position.y -= down * 0.012; hand.rotation.x -= down * 0.45;
    }
    if (bones.trigger) bones.trigger.rotation.x = -0.38 * Math.max(pulse(shot, 0.25), spin > 0.2 ? 1 : 0);
    if (bones.hammer) bones.hammer.rotation.x = def.action === 'drum' ? (shot > 0 ? smoothstep(shot, 0.3, 1) - 1 : 0) * 0.55 : shot > 0 || !this.#loaded ? -0.75 : 0;
    if (bones.rod) { bones.rod.position.set(0, 0.053, -0.5); bones.rod.rotation.set(0, 0, 0); }
    if (bones.pilot) { const k = 1 + Math.sin(this.#time * 37) * 0.18; bones.pilot.scale.set(k, k, (shot > 0 ? 2.4 : 1) * (1 + Math.sin(this.#time * 53) * 0.25)); }
    if (bones.spear) { setShown(bones.spear, this.#loaded); bones.spear.position.set(0, 0.095, -0.5); }
    if (bones.net) { setShown(bones.net, this.#loaded); bones.net.position.set(0, 0.1, -0.355); }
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

  #swingLever(bones, down) { bones.lever.rotation.x = -down * 0.95; }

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
        { const [sx, sy, sz] = def.shellFrom ?? [0, 0.03, -0.07]; bones.shell.position.set(lerp(-0.08, sx, k), lerp(-0.16, sy, k), lerp(0.04, sz, k)); }
        reach(bones.shell.position.x, bones.shell.position.y - 0.035, bones.shell.position.z + 0.02, plateau(t, 0.02, 0.86, 0.08));
        const rack = pulse(clamp((t - 0.84) / 0.16, 0, 1), 0.5) * 0.1;
        if (bones.pump) { bones.pump.position.z = -0.31 + rack; hand.z += rack; } else if (bones.lever) this.#swingLever(bones, rack * 10);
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
      case 'ramrod': { // powder, ball, three pushes with the ramrod, cock the flint
        pivot.rotation.x += tilt * 0.75; pivot.rotation.z += tilt * 0.12;
        pivot.position.x -= tilt * 0.13; pivot.position.y -= tilt * 0.12; pivot.position.z += tilt * 0.36;
        const out = plateau(t, 0.24, 0.86, 0.1), ram = Math.abs(Math.sin(clamp((t - 0.36) / 0.38, 0, 1) * Math.PI * 3)) * plateau(t, 0.34, 0.76, 0.05);
        bones.rod.position.set(0, lerp(0.053, 0.09, out), lerp(-0.5, -1.33 + ram * 0.55, out));
        if (t < 0.24) reach(0.0, 0.1, -0.95, smoothstep(t, 0, 0.12)); else reach(bones.rod.position.x, bones.rod.position.y - 0.02, bones.rod.position.z - 0.12, 1 - smoothstep(t, 0.86, 0.96));
        const cock = plateau(t, 0.86, 1, 0.05);
        bones.hammer.rotation.x = t > 0.92 ? 0 : -0.75;
        this.arms.bones.handR.position.set(cock * 0.03, cock * 0.09, cock * 0.03);
        if (t > 0.92) this.#loaded = true;
        break;
      }
      case 'spear': {
        const push = smoothstep(t, 0.3, 0.68);
        pivot.rotation.x += tilt * 0.3; pivot.rotation.y += tilt * 0.3; pivot.rotation.z += tilt * 0.14;
        setShown(bones.spear, t > 0.16);
        bones.spear.position.set(lerp(-0.16, 0, push), lerp(-0.12, 0.095, push), lerp(-0.62, -0.5, push) - Math.sin(push * Math.PI) * 0.34);
        reach(bones.spear.position.x, bones.spear.position.y - 0.02, bones.spear.position.z - 0.1, plateau(t, 0.04, 0.84, 0.12));
        this.#loaded = true;
        break;
      }
      case 'net': {
        const push = smoothstep(t, 0.35, 0.7);
        pivot.rotation.x += tilt * 0.25; pivot.rotation.y += tilt * 0.32;
        setShown(bones.net, t > 0.18);
        bones.net.position.set(lerp(-0.24, 0, push), lerp(-0.22, 0.1, push), lerp(-0.4, -0.355, push) - Math.sin(push * Math.PI) * 0.12);
        reach(bones.net.position.x - 0.01, bones.net.position.y - 0.06, bones.net.position.z - 0.03, plateau(t, 0.05, 0.9, 0.14));
        this.#loaded = true;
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
    mesh.position.set(-this.#swayX * 0.6, (this.arm ? 0 : 0.05) - this.#swayY * 0.5 - (equip > 0 ? (1 - smoothstep(equip, 0, 1)) * 0.3 : 0), 0);
    mesh.rotation.set(0, 0, this.arm ? 0 : -this.#swayX * 0.8 + this.#slide * 0.2);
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
    setShown(limbR, !this.arm); setShown(limbL, !this.arm || !ARMS[this.arm].two && this.#block < 0.1);
    for (const n of ['R', 'L']) { const on = !!this.arm && (n === 'R' || !!ARMS[this.arm].two || this.#block >= 0.1); setShown(bones[`grip${n}`], on); setShown(bones[`arm${n}`], on); }
    if (this.arm) { snout.position.y -= this.species === 'duck' ? 0.05 : 0.12; snout.position.z += 0.03; } // the muzzle makes room for the weapon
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

  /** Weapon of the animal: swung along its arc, both paws stay on it. */
  #updateTool(fuel) {
    const id = this.arm, { toolPivot, tool } = this;
    toolPivot.visible = !!tool;
    if (!tool) { this.trail.mesh.visible = false; if (this.flash.parent === toolPivot) this.flash.visible = false; return; }
    const spec = ARMS[id], set = VIEW_POSES[id], t = set.swings ? this.#timers.get('swing') : 0, time = this.#time, bones = this.animal.bones, saw = this.#saw, moving = 1 - pulse(t, 0.3);
    sampleSwing(VIEW_POSES, id, this.#combo, t, this.#swingTime, _place);
    const { p, q } = _place, equip = this.#timers.get('equip'), drop = equip > 0 ? (1 - Math.min(equip / 0.85, 1)) ** 2.2 : 0;
    if (saw > 0.01 && set.active) { // it still fades out when another weapon is already in the paws
      p.lerp(set.active.p, saw); q.slerp(set.active.q, saw);
      p.x += (Math.sin(time * 6.1) * 0.016 + Math.sin(time * 187) * 0.0022) * saw; p.y += (Math.sin(time * 8.3) * 0.011 + Math.cos(time * 163) * 0.0022) * saw;
    }
    if (this.#block > 0.01 && set.block) { p.lerp(set.block.p, this.#block); q.slerp(set.block.q, this.#block); }
    const reload = spec.gun ? this.#timers.get('reload') : 0, tilt = reload > 0 ? plateau(reload, 0, 1, 0.15) : 0, phase = this.#bobPhase, bob = this.#bobSize * moving * (1 - this.#block * 0.6), sprint = this.#sprint * moving * (1 - saw);
    p.x += Math.cos(phase) * 0.013 * bob - this.#swayX * 0.8 - sprint * 0.03; p.z += this.#kickBack * 0.09 + this.#recoil * 0.02 + sprint * 0.05;
    p.y += 0.045 - Math.abs(Math.sin(phase)) * 0.016 * bob - this.#swayY * 0.6 - this.#air * 0.02 - drop * 0.4 - sprint * 0.05 + Math.sin(time * 1.7) * 0.002 - tilt * 0.02 ;
    _q.setFromEuler(_e.set(this.#kickBack * 0.2 + this.#recoil * 0.06 - this.#swayY - drop * 1.1 + tilt * 0.45 + sprint * 0.1, -this.#swayX * 1.4 + sprint * 0.35, this.#recoil * this.#recoilRoll * 0.12 - this.#swayX - tilt * 0.35 + this.#slide * 0.3 + Math.cos(phase) * 0.015 * bob));
    toolPivot.position.copy(p); toolPivot.quaternion.copy(_q).multiply(q);
    if (this.flash.parent === toolPivot) this.flash.visible = this.#flashTime > 0;
    animateArm(id, tool.bones, { time: saw > 0.02 ? time : 0, saw, reload, shot: pulse(this.#timers.get('shoot'), 0.3), fuel });
    if (id === 'chainsaw' && saw < 0.02) toolPivot.position.y += Math.sin(time * 95) * 0.0006; // idling
    const free = reload > 0.1 && reload < 0.86;
    for (const [n, s, on, turn] of [['R', 1, [0, 0, 0], null], ['L', -1, free ? null : spec.two ?? (this.#block >= 0.1 ? [0.0, 0.13, 0.0] : null), spec.turn]]) {
      const grip = bones[`grip${n}`], arm = bones[`arm${n}`];
      if (n === 'L' && !spec.two && this.#block < 0.1) continue;
      grip.quaternion.copy(toolPivot.quaternion);
      if (on) grip.position.fromArray(on); else grip.position.set(-0.05, -0.1 - 0.12 * Math.abs(Math.sin(reload * 9)), 0.02);
      grip.position.applyQuaternion(toolPivot.quaternion).add(toolPivot.position);
      if (turn && on) grip.quaternion.multiply(_q.setFromEuler(_e.set(...turn)));
      // Turn the fist around the handle until its back faces the elbow.
      const elbow = (s < 0 && spec.elbow) || ELBOWS[n];
      _dir.copy(elbow).sub(grip.position).applyQuaternion(_q.copy(grip.quaternion).invert());
      const around = Math.atan2(_dir.x, _dir.z), size = this.species === 'bear' ? 1.42 : 1;
      grip.quaternion.multiply(_q.setFromEuler(_e.set(0, clamp(around - s * 0.35, -2.4, 2.4), 0)));
      _wrist.set(s * 0.012, -0.008, 0.066 * size).applyQuaternion(grip.quaternion).add(grip.position);
      // Bones are children of the mesh, which carries the sway of the empty paws.
      arm.position.copy(_wrist);
      arm.quaternion.setFromUnitVectors(FORWARD, _dir.copy(elbow).sub(_wrist).normalize());
      for (const bone of [grip, arm]) { bone.position.sub(this.animal.mesh.position); }
    }
    this.trail.update(VIEW_POSES, id, this.#combo, t, this.#swingTime, 1, 1);
    this.trail.mesh.position.set(0, 0.045, 0);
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
    const muzzle = this.def?.muzzle;
    this.group.updateWorldMatrix(true, true);
    if (this.gun && muzzle) this.pivot.localToWorld(out.fromArray(muzzle));
    else if (this.gun) this.pivot.getWorldPosition(out);
    else if (this.animal && this.tool && ARMS[this.arm].muzzle) this.toolPivot.localToWorld(out.fromArray(ARMS[this.arm].muzzle));
    else this.group.localToWorld(out.set(0, -0.12, -0.5));
    return this.#onScreen(out);
  }

  /** World position of the ejection port as it appears on the screen: empty cases fly from here. */
  shellPort(out) {
    this.group.updateWorldMatrix(true, true);
    if (this.gun) { const { port, sight = 0.12 } = this.def; this.pivot.localToWorld(port ? out.fromArray(port) : out.set(0.03, sight - 0.045, -0.04)); }
    else if (this.tool) this.toolPivot.localToWorld(out.set(0.03, 0.1, -0.02));
    else this.group.localToWorld(out.set(0.15, -0.15, -0.4));
    return this.#onScreen(out);
  }

  #onScreen(out) {
    const camera = this.group.parent;
    if (!camera?.projectionMatrix) return out;
    // The view model has its own field of view: find the point that the camera shows in the same place.
    camera.worldToLocal(out);
    const k = VIEW_F / camera.projectionMatrix.elements[5];
    out.x *= k; out.y *= k;
    return camera.localToWorld(out);
  }
}

export const createViewModel = () => new ViewModel();
