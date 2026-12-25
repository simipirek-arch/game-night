import * as THREE from 'three';
import { F, HUNTER, WEAPON_IDS } from '../../../shared/defs.js';
import { Actor } from './actor.js';
import { bodyMaterial } from './materials.js';
import { clamp, damp, lerp, pulse, solveLimb } from './anim.js';
import { Rig, memo } from './rig.js';
import { GUNS, gunGeometry } from './weapons/index.js';

const COAT = 0x6b5136, COAT_DARK = 0x4f3b27, PANTS = 0x4b5538, SKIN = 0xf0b48c, BOOT = 0x33281f, GLOVE = 0xb5442f, WHITE = 0xf1ede2;
const HAIR = [0x6d4424, 0x2d2420, 0xb8702d, 0x8d8d8d, 0xc9a25a];
const HIP = 0.84, THIGH = 0.38, SHIN = 0.365, UPPER = 0.29, FORE = 0.28;
const SHOULDER = [0.265, 0.46]; // side and height in torso space
const SEAT_ABOVE_BED = 0.2; // the bed seats are defined above the bed floor
const AIM_Y = 0.46; // the gun turns around the shoulders

// Grip position relative to the aim pivot, and how far the chest turns towards the gun.
const HOLD = {
  pistol: { pos: [0.05, 0.03, -0.5], twist: -0.15 },
  rifle: { pos: [0.15, -0.055, -0.33], twist: -0.62 },
  heavy: { pos: [0.24, -0.4, -0.2], twist: -0.45 },
  throw: { pos: [0.3, 0.02, -0.36], twist: 0.1 },
};

function santaHat(b) {
  b.tube(0.185, 0.185, 0.075, WHITE, [0, 0.265, 0.0], { r: [Math.PI / 2, 0, 0], seg: 10 });
  b.post(0.12, 0.17, 0.13, 0xc8292d, [0.0, 0.345, 0.012], { seg: 9 });
  b.post(0.065, 0.12, 0.11, 0xc8292d, [0.035, 0.44, 0.045], { seg: 8, r: [0.35, 0, -0.5] });
  b.post(0.02, 0.066, 0.13, 0xb3242a, [0.12, 0.455, 0.1], { seg: 7, r: [0.4, 0, -1.6] });
  b.ball(0.05, WHITE, [0.19, 0.42, 0.13]);
}

function furHat(b) {
  b.box([0.34, 0.13, 0.35], 0x5f4a35, [0, 0.31, 0.01], { bevel: 0.05, taperY: [0.85, 0.85] });
  b.box([0.3, 0.115, 0.06], 0xb79468, [0, 0.31, -0.165], { bevel: 0.022, r: [0.12, 0, 0] });
  b.box([0.05, 0.03, 0.012], 0xe6b437, [0, 0.315, -0.2]);
  b.both((s) => {
    b.box([0.055, 0.24, 0.16], 0xb79468, [s * 0.18, 0.17, 0.02], { bevel: 0.022, r: [0, 0, s * 0.22] });
    b.box([0.03, 0.22, 0.13], 0x5f4a35, [s * 0.205, 0.175, 0.02], { bevel: 0.012, r: [0, 0, s * 0.22] });
  });
}

const hunterModel = memo((key) => {
  const [teamHex, look] = key.split('|');
  const team = new THREE.Color(teamHex), vest = team.getHex(), vestDark = team.clone().multiplyScalar(0.55).getHex();
  const variant = Number(look), hair = HAIR[variant % HAIR.length];
  const b = new Rig();
  b.bone('hips', 'root', [0, HIP, 0]);
  b.box([0.4, 0.2, 0.28], PANTS, [0, 0.0, 0], { bevel: 0.05 });

  b.bone('torso', 'hips', [0, 0.06, 0]);
  b.bone('chest', 'torso', [0, 0, 0]);
  b.box([0.47, 0.18, 0.34], COAT, [0, 0.06, 0], { bevel: 0.05, taperY: [0.94, 0.94] }); // coat skirt
  b.box([0.455, 0.05, 0.33], 0x2a211a, [0, 0.14, 0]);
  b.box([0.06, 0.055, 0.02], 0xe6b437, [0, 0.14, -0.168]);
  b.box([0.46, 0.36, 0.32], COAT, [0, 0.33, 0], { bevel: 0.06, taperY: [0.95, 0.88] });
  b.box([0.48, 0.31, 0.35], vest, [0, 0.325, 0], { bevel: 0.05, taperY: [0.8, 0.88] });
  b.box([0.022, 0.29, 0.01], WHITE, [0, 0.32, -0.176], { r: [0.05, 0, 0] });
  b.both((s) => {
    b.box([0.13, 0.1, 0.03], vestDark, [s * 0.13, 0.24, -0.178]);
    b.box([0.134, 0.03, 0.036], vestDark, [s * 0.13, 0.3, -0.176]);
    for (let i = 0; i < 3; i++) b.post(0.013, 0.013, 0.05, 0xc8372d, [s * 0.13 + (i - 1) * 0.036, 0.395, -0.163], { seg: 6 });
    b.box([0.07, 0.04, 0.2], vestDark, [s * 0.15, 0.49, 0], { r: [0, 0, -s * 0.25] });
  });
  b.box([0.485, 0.045, 0.355], 0xf6f3d0, [0, 0.215, 0], { bevel: 0.012 }); // reflective strip
  b.box([0.3, 0.3, 0.13], 0x7b6a45, [0, 0.33, 0.22], { bevel: 0.04 }); // rucksack
  b.box([0.2, 0.12, 0.05], 0x64552f, [0, 0.27, 0.3], { bevel: 0.02 });
  b.axle(0.055, 0.36, 0x8a9a5a, [0, 0.52, 0.23], { seg: 9 });
  b.tube(0.105, 0.125, 0.09, 0xc8372d, [0, 0.525, -0.005], { r: [Math.PI / 2, 0, 0], seg: 9 }); // scarf
  b.box([0.07, 0.16, 0.03], 0xc8372d, [-0.09, 0.44, -0.185], { r: [0.05, 0, -0.15] });
  b.bone('carry', 'chest', [0, 0.68, 0.18]);

  b.bone('head', 'torso', [0, 0.55, 0]);
  b.box([0.3, 0.31, 0.3], SKIN, [0, 0.155, 0], { bevel: 0.07 });
  b.ball([0.045, 0.042, 0.05], 0xe58a6a, [0, 0.125, -0.17]);
  b.both((s) => {
    b.ball([0.034, 0.04, 0.02], 0xffffff, [s * 0.068, 0.185, -0.148]);
    b.ball([0.015, 0.018, 0.012], 0x1a1410, [s * 0.062, 0.182, -0.166], { detail: 0 });
    b.box([0.085, 0.024, 0.025], hair, [s * 0.072, 0.24, -0.155], { r: [0, 0, s * (variant % 2 ? 0.25 : -0.12)] });
    b.box([0.09, 0.04, 0.045], hair, [s * 0.045, 0.078, -0.158], { r: [0, 0, -s * 0.28], taperY: [0.7, 1] });
    b.ball([0.03, 0.02, 0.01], 0xea9478, [s * 0.1, 0.12, -0.14], { detail: 0 });
  });
  if (variant % 3 === 0) b.box([0.27, 0.13, 0.17], hair, [0, 0.03, -0.08], { bevel: 0.05, taperY: [1.05, 1.0] }); // beard
  (variant % 2 ? furHat : santaHat)(b);

  b.bone('aim', 'torso', [0, AIM_Y, 0]);
  b.bone('gun', 'aim', [0, 0, 0]);

  b.both((s) => {
    const side = s > 0 ? 'R' : 'L';
    b.bone(`arm${side}`, 'torso', [s * SHOULDER[0], SHOULDER[1], 0]);
    b.ball([0.1, 0.095, 0.1], COAT, [0, -0.02, 0]);
    b.post(0.082, 0.07, UPPER, COAT, [0, -UPPER / 2, 0], { seg: 8 });
    b.bone(`fore${side}`, `arm${side}`, [0, -UPPER, 0]);
    b.ball(0.07, COAT_DARK, [0, 0, 0]);
    b.post(0.068, 0.076, FORE * 0.75, COAT, [0, -FORE * 0.38, 0], { seg: 8 });
    b.post(0.085, 0.085, 0.05, WHITE, [0, -FORE * 0.72, 0], { seg: 8 });
    b.box([0.095, 0.12, 0.1], GLOVE, [0, -FORE - 0.005, 0], { bevel: 0.032 });
    b.box([0.036, 0.075, 0.04], GLOVE, [-s * 0.055, -FORE + 0.015, -0.03], { bevel: 0.014 });

    b.bone(`thigh${side}`, 'hips', [s * 0.11, -0.03, 0]);
    b.post(0.12, 0.1, THIGH, PANTS, [0, -THIGH / 2, 0], { seg: 8 });
    b.bone(`shin${side}`, `thigh${side}`, [0, -THIGH, 0]);
    b.ball(0.1, 0x3f4830, [0, 0, -0.008]);
    b.post(0.098, 0.086, SHIN * 0.7, PANTS, [0, -SHIN * 0.3, 0], { seg: 8 });
    b.post(0.105, 0.095, 0.16, BOOT, [0, -SHIN + 0.09, 0.0], { seg: 8 });
    b.post(0.112, 0.112, 0.045, 0xb79468, [0, -SHIN + 0.17, 0.0], { seg: 8 });
    b.bone(`foot${side}`, `shin${side}`, [0, -SHIN, 0]);
    b.box([0.155, 0.11, 0.3], BOOT, [0, -0.005, -0.05], { bevel: 0.032, taperY: [0.9, 0.75] });
    b.box([0.165, 0.03, 0.32], 0x1b1511, [0, -0.045, -0.052], { bevel: 0.01 });
  });
  return b.build();
});

const HEADS = 10;
const hash = (text) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);


const _target = new THREE.Vector3(), _pole = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _toTorso = new THREE.Matrix4();
const FEET = [['R', 1], ['L', -1]];

class Hunter extends Actor {
  // Smoothed pose; every field eases towards the target of the current state.
  #pose = { hipY: 0, pitch: 0, roll: 0, lean: 0, shift: 0, twist: 0, sit: 0, kneel: 0, lie: 0, slide: 0, air: 0, wall: 0, run: 0, aimX: 0, crouch: 0, reload: 0, sprint: 0, lying: 0 };
  #phase = 0; #time = Math.random() * 10; #recoil = 0;
  #weapon = null;

  constructor({ color = '#ff8a3d', name = '' } = {}) {
    super(hunterModel(`${color}|${hash(name) % HEADS}`), { name, color, headY: HUNTER.eye, tagY: 2.3, times: { shoot: 0.12, kick: 0.45, reload: 2, quack: 0.5, attack: 0.4, ability: 0.5 } });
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
  animate({ dt, speed = 0, vy = 0, flags = F.GROUND, pitch = 0, weapon = null, dead = false, down = false, move = 0, seat = 0 }) {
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
    this.gun.visible = !!this.#weapon && !dead && !down;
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
      const trip = p.reload * (0.5 + 0.5 * Math.sin(this.#time * 7));
      _target.applyMatrix4(_toTorso);
      _target.x = lerp(_target.x, -0.12, trip); _target.y = lerp(_target.y, 0.12, trip); _target.z = lerp(_target.z, -0.24, trip);
      _pole.set(-0.8, -1, 0.2);
    } else this.#freeHand(-1, p, down);
    solveLimb(armL, foreL, UPPER, FORE, _target, _pole);
  }

  #freeHand(s, p, down) {
    const swing = Math.cos(this.#phase + (s > 0 ? Math.PI : 0)) * 0.24 * Math.min(p.run, 1);
    _target.set(s * 0.34, 0.02 + Math.abs(swing) * 0.4, -0.05 - swing);
    _pole.set(s * 0.4, -0.2, 1);
    if (p.lie < 0.01) return;
    const wave = down && s > 0 ? Math.sin(this.#time * 9) * 0.2 : 0;
    if (down && s > 0) _target.lerp(_pole.set(0.3 + wave, 0.62, -0.42), p.lie);
    else _target.lerp(_pole.set(s * 0.62, down ? 0.2 : 0.62, 0.1), p.lie);
    _pole.set(s, -0.5, 0.2);
  }
}

export const createHunter = (options) => new Hunter(options);
