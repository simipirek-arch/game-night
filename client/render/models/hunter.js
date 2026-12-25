import * as THREE from 'three';
import { F, HUNTER, WEAPON_IDS } from '../../../shared/defs.js';
import { Actor } from './actor.js';
import { bodyMaterial } from './materials.js';
import { clamp, damp, lerp, pulse, setShown, solveLimb } from './anim.js';
import { FORE, HIP, LOOKS, SHIN, SHOULDER, THIGH, UPPER, hunterModel } from './hunterLook.js';
import { GUNS, gunGeometry } from './weapons/index.js';

const SEAT_ABOVE_BED = 0.2; // the bed seats are defined above the bed floor
const AIM_Y = 0.46; // the gun turns around the shoulders

// Grip position relative to the aim pivot, and how far the chest turns towards the gun.
const HOLD = {
  pistol: { pos: [0.05, 0.03, -0.5], twist: -0.15 },
  rifle: { pos: [0.15, -0.055, -0.33], twist: -0.62 },
  heavy: { pos: [0.24, -0.4, -0.2], twist: -0.45 },
  throw: { pos: [0.3, 0.02, -0.36], twist: 0.1 },
};

const hash = (text) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);


const _target = new THREE.Vector3(), _pole = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _toTorso = new THREE.Matrix4();
const _grab = new THREE.Vector3(), SINGLE = new Set(['shells', 'break', 'drum', 'bolt', 'ramrod']);
const FEET = [['R', 1], ['L', -1]];

class Hunter extends Actor {
  // Smoothed pose; every field eases towards the target of the current state.
  #pose = { hipY: 0, pitch: 0, roll: 0, lean: 0, shift: 0, twist: 0, sit: 0, kneel: 0, lie: 0, slide: 0, air: 0, wall: 0, run: 0, aimX: 0, crouch: 0, reload: 0, sprint: 0, lying: 0, drive: 0 };
  #phase = 0; #time = Math.random() * 10; #recoil = 0;
  #weapon = null;

  constructor({ color = '#ff8a3d', name = '' } = {}) {
    super(hunterModel(`${color}|${hash(name) % LOOKS}`), { name, color, headY: HUNTER.eye, tagY: 2.3, times: { shoot: 0.12, kick: 0.45, reload: 2, quack: 0.5, attack: 0.4, ability: 0.5 } });
    this.gun = new THREE.Mesh(undefined, bodyMaterial);
    this.gun.castShadow = true;
    this.gun.visible = false;
    this.bones.gun.add(this.gun);
  }

  #setWeapon(weapon) {
    const id = typeof weapon === 'number' ? WEAPON_IDS[weapon] : weapon;
    if (id === this.#weapon) return;
    this.#weapon = id ?? null;
    this.gun.visible = !!id;
    if (!id) return;
    this.gun.geometry = gunGeometry(id);
    this.def = GUNS[id];
    const hold = HOLD[this.def.hold], item = this.def.inHand;
    this.bones.gun.position.fromArray(hold.pos);
    this.gun.position.fromArray(item ? [0, 0.03, -0.09] : [0, 0, 0]);
  }

  trigger(name, duration) {
    super.trigger(name, duration);
    if (name === 'shoot') this.#recoil = 1;
  }

  /**
   * Optional extras: `move` = movement direction relative to the view (radians, 0 forward, PI backwards);
   * `seat` = truck seat index, passengers in the bed (2, 3) kneel instead of sitting.
   */
  animate({ dt, speed = 0, vy = 0, flags = F.GROUND, pitch = 0, weapon = null, dead = false, down = false, move = 0, seat = 0, steer = 0 }) {
    this.#setWeapon(weapon);
    this.#time += dt;
    this.#recoil = damp(this.#recoil, 0, 14, dt);
    const p = this.#pose, has = (flag) => (flags & flag) !== 0;
    const lying = dead || down, inTruck = !lying && has(F.SEATED), kneeling = inTruck && seat >= 2, seated = inTruck && !kneeling, slide = !lying && has(F.SLIDE), wallrun = !lying && has(F.WALLRUN);
    const crouch = kneeling || !lying && !slide && has(F.CROUCH), air = !lying && !inTruck && !wallrun && !has(F.GROUND);
    const wallSide = has(F.WALL_LEFT) ? -1 : 1;
    const ease = (key, value, rate = 13) => { p[key] = damp(p[key], value, rate, dt); };
    ease('lie', lying ? 1 : 0, 7);
    ease('lying', dead ? 1 : 0, 6);
    ease('sit', seated ? 1 : 0, 16);
    ease('kneel', kneeling ? 1 : 0, 16);
    ease('drive', seated && seat === 0 ? 1 : 0, 12);
    this.steer = damp(this.steer ?? 0, seated ? steer : 0, 10, dt);
    ease('slide', slide ? 1 : 0, 16);
    ease('crouch', crouch ? 1 : 0);
    ease('air', air ? 1 : 0, 11);
    ease('wall', wallrun ? wallSide : 0);
    ease('run', lying || seated || slide ? 0 : clamp(speed / HUNTER.walk, 0, 1.5));
    ease('sprint', has(F.SPRINT) && speed > 6 && !lying && this.timers.get('shoot') === 0 ? 1 : 0, 10);
    ease('lean', lying ? 0 : (has(F.LEAN_R) ? 1 : 0) - (has(F.LEAN_L) ? 1 : 0));
    ease('aimX', lying ? 0.2 : pitch, 22);
    ease('reload', has(F.RELOAD) || this.timers.get('reload') > 0 ? 1 : 0, 9);
    ease('twist', this.#weapon ? HOLD[this.def.hold].twist : 0, 12);
    this.#phase += dt * (speed > 0.3 ? 3.4 + speed * 1.05 : 0);

    this.#poseBody(p, vy);
    this.#poseLegs(p, vy, move, dead);
    this.#poseArms(p, down, dead);
  }

  #poseBody(p, vy) {
    const { root, hips, torso, chest, head, aim } = this.bones;
    const bounce = Math.abs(Math.sin(this.#phase)) * 0.055 * p.run * (1 - p.air);
    head.scale.setScalar(1.1); // cartoonish proportions
    const breathe = Math.sin(this.#time * 2) * 0.006;
    const lean = p.lean * THREE.MathUtils.degToRad(HUNTER.leanAngle);
    const nod = pulse(this.timers.get('quack'), 0.4);

    // Lying: the whole body falls on its back around the feet, then rests on the rucksack.
    root.rotation.set(p.lie * 1.5, 0, -p.wall * 0.28);
    root.position.set(-p.wall * 0.1, p.lie * 0.36 - p.kneel * SEAT_ABOVE_BED, -p.lie * 0.75);

    hips.position.set(p.lean * 0.12, HIP - 0.01 + bounce - p.crouch * 0.36 - p.slide * 0.55 - p.sit * (HIP + 0.07) + breathe * 0.4, p.slide * 0.1);
    hips.rotation.set(0, 0, Math.cos(this.#phase) * 0.05 * p.run);
    const forward = -p.run * 0.12 - p.sprint * 0.16 - p.crouch * 0.32 + p.slide * 0.42 - p.air * clamp(vy, -4, 6) * 0.02 + p.sit * 0.06;
    torso.rotation.set(forward, 0, -lean * 1.25 + p.wall * 0.1 - Math.cos(this.#phase) * 0.04 * p.run);
    chest.rotation.set(this.#recoil * 0.05, p.twist * (1 - p.lie), 0);
    head.rotation.set(clamp(p.aimX * 0.75 - forward * 0.9, -0.8, 0.8) - nod * 0.35, p.lying * 0.5, lean * 0.9);
    aim.rotation.set(p.aimX - forward - p.reload * 0.25 - p.sprint * 0.4, p.sprint * 0.55 + p.reload * 0.2, p.reload * -0.25);
    this.bones.gun.position.z = (this.def ? HOLD[this.def.hold].pos[2] : 0) + this.#recoil * 0.07;
    this.bones.gun.rotation.x = this.#recoil * 0.1;
  }

  #poseLegs(p, vy, move, dead) {
    const { hips } = this.bones;
    const stride = Math.min(0.17 + p.run * 0.26, 0.5) * Math.min(p.run * 1.6, 1);
    const kick = pulse(this.timers.get('kick'), 0.4);
    const sin = Math.sin(move), cos = Math.cos(move);
    for (const [side, s] of FEET) {
      const phase = this.#phase + (s > 0 ? 0 : Math.PI);
      const swing = Math.cos(phase) * stride, lift = Math.max(0, Math.sin(phase)) * (0.1 + 0.16 * p.run) * Math.min(p.run * 2, 1);
      // Foot target relative to the ground under the actor.
      let x = s * 0.12 - sin * swing, y = 0.085 + lift, z = -cos * swing, toe = -lift * 1.6;
      const blend = (k, tx, ty, tz, tToe) => { x = lerp(x, tx, k); y = lerp(y, ty, k); z = lerp(z, tz, k); toe = lerp(toe, tToe, k); };
      blend(p.crouch * 0.7, s * 0.15, y, z + (s > 0 ? 0.16 : -0.16), toe);
      blend(p.air, s * 0.14, vy > 0 ? (s > 0 ? 0.42 : 0.16) : 0.2, s > 0 ? -0.24 : 0.2, -0.35);
      blend(p.slide, s * 0.13, s > 0 ? 0.13 : 0.24, s > 0 ? -0.82 : -0.62, 0.6);
      blend(p.sit, s * 0.15, -0.42, -0.44, 0);
      if (p.lie > 0.01) {
        const paddle = dead ? 0 : Math.sin(this.#time * 6 + s) * 0.08;
        blend(p.lie, s * (dead ? 0.26 : 0.17), dead ? 0.12 : 0.38 + paddle, dead ? 0.27 : 0.2 + paddle * 0.5, 0.3);
      }
      if (s > 0 && kick > 0) blend(kick, 0.06, 0.95, -0.78, 1.1);
      const thigh = this.bones[`thigh${side}`], shin = this.bones[`shin${side}`], foot = this.bones[`foot${side}`];
      _target.set(x, y, z).sub(hips.position);
      _pole.set(s * (0.12 + p.sit * 0.2 + p.crouch * 0.25), 0.15 + p.sit, -1);
      solveLimb(thigh, shin, THIGH, SHIN, _target, _pole);
      _q.copy(thigh.quaternion).multiply(shin.quaternion).invert();
      foot.quaternion.copy(_q).multiply(_q2.setFromAxisAngle(_pole.set(1, 0, 0), toe));
    }
  }

  #poseArms(p, down, dead) {
    const { aim, gun, armR, armL, foreR, foreL } = this.bones;
    const cos = Math.cos(p.twist * (1 - p.lie)), sin = Math.sin(p.twist * (1 - p.lie));
    armR.position.set(SHOULDER[0] * cos, SHOULDER[1], -SHOULDER[0] * sin);
    armL.position.set(-SHOULDER[0] * cos, SHOULDER[1], SHOULDER[0] * sin);
    this.gun.visible = !!this.#weapon && !dead && !down && p.drive < 0.5;
    aim.updateMatrix(); gun.updateMatrix();
    _toTorso.multiplyMatrices(aim.matrix, gun.matrix);

    const throwing = this.#weapon && this.def.hold === 'throw', armed = this.gun.visible;
    // Right hand
    if (armed) {
      const t = throwing ? pulse(this.timers.get('shoot'), 0.5) : 0;
      _target.set(0, 0.02 + t * 0.12, 0.03 - t * 0.3).applyMatrix4(_toTorso);
      _pole.set(1, -0.9, 0.5);
    } else this.#freeHand(1, p, down);
    solveLimb(armR, foreR, UPPER, FORE, _target, _pole);

    // Left hand; while reloading it travels between the belt and the gun
    if (armed && !throwing) {
      _target.fromArray(this.def.fore);
      _target.y -= 0.02;
      const beat = this.#time * 7, trip = p.reload * (0.5 + 0.5 * Math.sin(beat)), bringing = p.reload > 0.4 && Math.cos(beat) < 0.25;
      const single = SINGLE.has(this.def.reload);
      setShown(this.bones.mag, bringing && !single); setShown(this.bones.shell, bringing && single);
      _target.applyMatrix4(_toTorso);
      _target.x = lerp(_target.x, -0.12, trip); _target.y = lerp(_target.y, 0.12, trip); _target.z = lerp(_target.z, -0.24, trip);
      _pole.set(-0.8, -1, 0.2);
    } else { this.#freeHand(-1, p, down); setShown(this.bones.mag, false); setShown(this.bones.shell, false); }
    solveLimb(armL, foreL, UPPER, FORE, _target, _pole);
  }

  #freeHand(s, p, down) {
    const swing = Math.cos(this.#phase + (s > 0 ? Math.PI : 0)) * 0.24 * Math.min(p.run, 1);
    _target.set(s * 0.34, 0.02 + Math.abs(swing) * 0.4, -0.05 - swing);
    _pole.set(s * 0.4, -0.2, 1);
    if (p.drive > 0.01) { // both hands on the wheel
      const a = -this.steer * 0.7 + (s > 0 ? 0 : Math.PI);
      _target.lerp(_grab.set(Math.cos(a) * 0.17, 0.3 + Math.sin(a) * 0.14, -0.36 - Math.sin(a) * 0.08), p.drive); _pole.set(s, -0.7, 0.4);
    }
    if (p.lie < 0.01) return;
    const wave = down && s > 0 ? Math.sin(this.#time * 9) * 0.2 : 0;
    if (down && s > 0) _target.lerp(_pole.set(0.3 + wave, 0.62, -0.42), p.lie);
    else _target.lerp(_pole.set(s * 0.62, down ? 0.2 : 0.62, 0.1), p.lie);
    _pole.set(s, -0.5, 0.2);
  }
}

export const createHunter = (options) => new Hunter(options);
