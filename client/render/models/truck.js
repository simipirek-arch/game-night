import * as THREE from 'three';
import { TRUCK } from '../../../shared/defs.js';
import { createTintMaterial } from './materials.js';
import { clamp, damp, setShown } from './anim.js';
import { Rig, glow, memo } from './rig.js';

const PAINT = 0x4fa39a, PAINT_DARK = 0x3a7f78, CREAM = 0xe9dfc3, RUST = 0x9a4f26, RUST_DARK = 0x6f3518, CHROME = 0xb9c2c9, BLACK = 0x25272b, RUBBER = 0x2b2b2e, INSIDE = 0x6b5a48, LEATHER = 0x8a4b2c, WOOD = 0xa8763f;
const FRONT = -TRUCK.wheelBase / 2 - 0.05, REAR = TRUCK.wheelBase / 2 - 0.05, R = TRUCK.wheelRadius;
const FLOOR = TRUCK.bed.floor;

function wheel(b, name, x, z, steered) {
  const s = Math.sign(x);
  if (steered) b.bone(`steer${name}`, 'root', [x, R, z]).bone(name, `steer${name}`, [0, 0, 0]);
  else b.bone(name, 'root', [x, R, z]);
  b.axle(R, 0.27, RUBBER, [0, 0, 0], { seg: 16 });
  b.axle(R * 0.8, 0.29, 0x1e1e21, [0, 0, 0], { seg: 16 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; b.box([0.25, 0.06, 0.075], 0x37373b, [0, Math.cos(a) * R * 0.97, Math.sin(a) * R * 0.97], { r: [a, 0, 0], bevel: 0.01 }); }
  b.axle(R * 0.58, 0.3, CREAM, [0, 0, 0], { seg: 12 });
  b.axle(R * 0.24, 0.33, CHROME, [0, 0, 0], { seg: 8 });
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.box([0.02, 0.055, 0.055], RUST_DARK, [s * 0.15, Math.cos(a) * R * 0.41, Math.sin(a) * R * 0.41], { r: [a, 0, 0] }); }
}

/** Fender with a flat-topped arch over a wheel. */
function fender(b, s, z, color) {
  b.profile([[-0.62, 0.62], [-0.44, 1.0], [-0.3, 1.07], [0.34, 1.07], [0.5, 0.98], [0.66, 0.6], [0.52, 0.6], [0.4, 0.86], [0.28, 0.96], [-0.26, 0.96], [-0.38, 0.86], [-0.5, 0.62]], 0.34, color, [s * 0.94, 0, z], { bevel: 0.025 });
}

/** Irregular rusty patch on a side panel. */
function rust(b, x, y, z, w, h, seed = 0) {
  const points = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2, k = 0.65 + 0.35 * Math.sin(i * 2.7 + seed * 5);
    return [Math.cos(a) * w * k, Math.sin(a) * h * k];
  });
  b.profile(points, 0.012, seed % 2 ? RUST : RUST_DARK, [x, y, z], { bevel: 0 });
}

function buildNose(b) {
  b.box([1.36, 0.5, 1.5], PAINT, [0, 0.78, -1.8], { bevel: 0.06, taperZ: [0.94, 0.96] });
  b.both((s) => fender(b, s, FRONT, PAINT));
  b.box([1.3, 0.42, 0.08], BLACK, [0, 0.79, -2.52]);
  for (let i = 0; i < 7; i++) b.box([0.05, 0.36 - Math.abs(i - 3) * 0.02, 0.05], CREAM, [(i - 3) * 0.105, 0.79, -2.56]); // toothy grille
  b.both((s) => {
    b.tube(0.15, 0.15, 0.1, CHROME, [s * 0.55, 0.84, -2.54], { seg: 14 });
    b.tube(0.12, 0.12, 0.03, glow(0xffe9a8), [s * 0.55, 0.84, -2.59], { seg: 14 });
    b.box([0.34, 0.09, 0.12], PAINT_DARK, [s * 0.54, 1.0, -2.55], { r: [0, 0, s * 0.32] }); // angry brows
    b.box([0.12, 0.07, 0.03], glow(0xff8a1e), [s * 0.96, 0.86, -2.17]);
  });
  b.bone('bumper', 'body', [0.9, 0.5, -2.55]);
  b.box([2.06, 0.17, 0.13], CHROME, [-0.9, 0, 0], { bevel: 0.04 });
  b.box([0.42, 0.13, 0.02], CREAM, [-0.9, 0.01, -0.075]);
  b.box([0.3, 0.05, 0.02], 0x2d4f8a, [-0.9, 0.01, -0.08]);
  b.bone('hood', 'body', [0, 1.02, -1.08]);
  b.box([1.34, 0.09, 1.42], PAINT, [0, 0.035, -0.71], { bevel: 0.035, taperZ: [0.94, 1] });
  b.box([0.5, 0.05, 1.2], PAINT_DARK, [0, 0.085, -0.68], { bevel: 0.02 });
  b.box([0.3, 0.012, 0.3], RUST, [-0.45, 0.083, -1.1], { r: [0, 0.5, 0] });
  b.box([0.24, 0.012, 0.2], RUST_DARK, [0.48, 0.083, -0.4], { r: [0, 0.9, 0] });
  // rubber-duck ornament
  b.ball([0.055, 0.042, 0.075], 0xf4c430, [0, 0.145, -1.28]);
  b.ball(0.042, 0xf4c430, [0, 0.21, -1.32]);
  b.box([0.04, 0.014, 0.04], 0xff8a2b, [0, 0.205, -1.37]);
}

function buildCab(b) {
  b.on('body');
  b.box([1.7, 0.1, 1.5], INSIDE, [0, 0.46, -0.32]);
  b.both((s) => {
    b.box([0.1, 0.66, 1.42], PAINT, [s * 0.95, 0.82, -0.33], { bevel: 0.03 });
    b.box([0.012, 0.44, 1.02], PAINT_DARK, [s * 1.0, 0.8, -0.33]);
    b.box([0.018, 0.14, 1.36], CREAM, [s * 1.0, 1.05, -0.33]);
    b.box([0.03, 0.04, 0.16], CHROME, [s * 1.015, 0.96, 0.08]);
    b.box([0.02, 0.36, 0.9], INSIDE, [s * 0.892, 0.86, -0.32]);
    b.box([0.26, 0.05, 1.2], BLACK, [s * 0.98, 0.45, -0.3]); // running board
    // pillars: slim at the front so that the driver sees out
    b.box([0.036, 0.8, 0.045], PAINT, [s * 0.905, 1.48, -0.83], { r: [0.5, 0, s * 0.06], bevel: 0.012 });
    b.box([0.07, 0.7, 0.12], PAINT, [s * 0.9, 1.48, 0.33], { bevel: 0.02, r: [0, 0, s * 0.06] });
    // side mirrors
    b.box([0.12, 0.025, 0.025], BLACK, [s * 1.02, 1.24, -0.92]);
    b.box([0.13, 0.19, 0.05], BLACK, [s * 1.12, 1.29, -0.92], { bevel: 0.02 });
    b.box([0.1, 0.15, 0.01], 0xbcd3df, [s * 1.12, 1.29, -0.892]);
  });
  b.box([1.78, 0.07, 1.06], PAINT, [0, 1.855, -0.13], { bevel: 0.03, taperY: [0.95, 0.95] });
  b.box([1.68, 0.02, 0.98], INSIDE, [0, 1.815, -0.13]);
  b.box([1.84, 0.62, 0.07], PAINT, [0, 0.84, 0.37]);
  b.box([1.74, 0.07, 0.06], PAINT, [0, 1.78, 0.36]);
  // dashboard and instruments
  b.box([1.8, 0.24, 0.3], INSIDE, [0, 1.0, -0.94], { bevel: 0.05 });
  b.box([1.8, 0.05, 0.2], PAINT_DARK, [0, 1.12, -1.0], { bevel: 0.02 });
  for (const x of [-0.6, -0.4]) {
    b.tube(0.055, 0.055, 0.02, CHROME, [x, 1.055, -0.79], { seg: 12 });
    b.tube(0.045, 0.045, 0.022, CREAM, [x, 1.055, -0.788], { seg: 12 });
    b.box([0.008, 0.04, 0.006], 0xc8372d, [x + 0.01, 1.065, -0.774], { r: [0, 0, -0.6] });
  }
  b.box([0.28, 0.1, 0.02], BLACK, [0.02, 1.04, -0.79]);
  b.box([0.16, 0.03, 0.01], glow(0x86d96a), [0.02, 1.055, -0.778]);
  b.box([0.3, 0.12, 0.02], LEATHER, [0.52, 1.02, -0.79]);
  // bobbing duck on the dashboard
  b.ball([0.032, 0.026, 0.042], 0xf4c430, [0.12, 1.17, -0.95]);
  b.ball(0.025, 0xf4c430, [0.12, 1.212, -0.94]);
  b.box([0.022, 0.009, 0.026], 0xff8a2b, [0.12, 1.21, -0.91]);
  // bench
  b.box([1.66, 0.16, 0.56], LEATHER, [0, 0.66, -0.26], { bevel: 0.05 });
  b.box([1.66, 0.55, 0.13], LEATHER, [0, 1.0, 0.25], { bevel: 0.05, r: [0.12, 0, 0] });
  b.post(0.016, 0.02, 0.38, CHROME, [0.0, 0.78, -0.66], { r: [-0.25, 0, 0], seg: 6 });
  b.ball(0.036, 0xc8372d, [0.0, 0.97, -0.71]);
  // rear-view mirror high in the middle
  b.box([0.22, 0.06, 0.02], BLACK, [0, 1.75, -0.6]);
  // roof lamps
  b.box([1.2, 0.03, 0.06], BLACK, [0, 1.895, -0.42]);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.32;
    b.tube(0.075, 0.06, 0.08, BLACK, [x, 1.95, -0.42], { seg: 10 });
    b.tube(0.06, 0.06, 0.02, glow(0xfff0b8), [x, 1.95, -0.465], { seg: 10 });
  }
  b.bone('wheel', 'body', [-0.5, 1.2, -0.74]);
  b.ring(0.165, 0.017, BLACK, [0, 0, 0], { r: [-0.6, 0, 0], seg: 16, tubeSeg: 6 });
  b.box([0.3, 0.03, 0.02], BLACK, [0, 0, 0], { r: [-0.6, 0, 0] });
  b.box([0.03, 0.16, 0.02], BLACK, [0, -0.065, 0.045], { r: [-0.6, 0, 0] });
  b.tube(0.045, 0.05, 0.03, 0xf4c430, [0, 0.003, 0.004], { r: [-0.6, 0, 0], seg: 10 });
  b.on('body').tube(0.022, 0.022, 0.24, BLACK, [-0.5, 1.12, -0.84], { r: [-0.6, 0, 0], seg: 6 });
}

function buildBed(b) {
  const [x0, , z0] = TRUCK.bed.min, z1 = TRUCK.bed.max[2], mid = (z0 + z1) / 2, len = z1 - z0;
  b.on('body');
  b.box([1.9, 0.07, len + 0.04], 0x4a5450, [0, FLOOR - 0.035, mid + 0.02], { bevel: 0.01 });
  for (let i = 0; i < 6; i++) b.box([0.05, 0.012, len - 0.06], 0x3d4643, [(i - 2.5) * 0.3, FLOOR + 0.004, mid + 0.02], { bevel: 0.004 });
  b.both((s) => {
    b.box([0.09, 0.7, len + 0.06], PAINT, [s * (-x0 + 0.045), 0.94, mid + 0.02], { bevel: 0.025 });
    b.box([0.014, 0.13, len], CREAM, [s * (-x0 + 0.093), 1.05, mid + 0.02]);
    b.box([0.14, 0.05, len + 0.08], PAINT_DARK, [s * (-x0 + 0.045), 1.3, mid + 0.02], { bevel: 0.015 });
    fender(b, s, REAR, PAINT_DARK);
    b.box([0.1, 0.15, 0.03], glow(0xd92418), [s * 0.94, 0.86, z1 + 0.1]);
    for (let i = 0; i < 8; i++) { // Christmas lights along the bed
      const z = z0 + 0.12 + i * 0.28;
      b.ball(0.026, glow([0xff4a3a, 0xffc93a, 0x4ae06a, 0x4aa8ff][i % 4]), [s * (-x0 + 0.12), 1.27 - (i % 2) * 0.035, z], { detail: 0 });
      b.box([0.006, 0.006, 0.28], 0x1f3a24, [s * (-x0 + 0.118), 1.285, z + 0.14], { r: [(i % 2 ? -1 : 1) * 0.13, 0, 0], bevel: 0 });
    }
  });
  b.box([1.86, 0.4, 0.07], PAINT, [0, 1.1, z0 + 0.0], { bevel: 0.02 });
  b.box([2.0, 0.16, 0.12], CHROME, [0, 0.55, z1 + 0.05], { bevel: 0.04 });
  b.box([0.95, 0.24, 1.9], BLACK, [0, 0.55, 1.3]); // chassis and tank
  b.box([1.0, 0.24, 1.7], BLACK, [0, 0.45, -1.7]);
  b.axle(0.06, 1.8, BLACK, [0, R, FRONT], { seg: 6 });
  b.axle(0.07, 1.8, BLACK, [0, R, REAR], { seg: 6 });
  b.tube(0.045, 0.045, 0.5, RUST_DARK, [0.6, 0.38, 2.35], { seg: 8 });
  b.bone('gate', 'body', [0, 0.92, z1 + 0.03]);
  b.box([1.86, 0.4, 0.07], PAINT, [0, 0.2, 0], { bevel: 0.02 });
  b.box([1.2, 0.18, 0.02], CREAM, [0, 0.2, 0.036]);
  b.on('body');
  rust(b, 1.0, 0.72, -0.62, 0.2, 0.14, 1); rust(b, -1.0, 0.68, 0.05, 0.24, 0.12, 2); rust(b, 1.04, 0.82, 0.62, 0.17, 0.12, 3);
  rust(b, -1.04, 0.86, 0.6, 0.15, 0.17, 4); rust(b, 1.04, 1.18, 1.9, 0.26, 0.08, 5); rust(b, -1.04, 1.16, 1.2, 0.3, 0.09, 6);
  rust(b, 1.04, 0.72, 2.35, 0.14, 0.12, 7); rust(b, -1.04, 0.75, 2.3, 0.16, 0.14, 8);
}

function buildUpgrades(b) {
  b.bone('engine1', 'hood', [0, 0.11, -0.72]); // supercharger through the hood; low enough to see over
  b.box([0.42, 0.08, 0.5], CHROME, [0, 0.02, 0], { bevel: 0.02 });
  b.box([0.34, 0.1, 0.42], BLACK, [0, 0.1, 0], { bevel: 0.02 });
  b.box([0.4, 0.09, 0.24], 0xc8372d, [0, 0.19, -0.05], { bevel: 0.03, taperZ: [1, 1.2] });
  for (const x of [-0.12, 0, 0.12]) b.box([0.09, 0.05, 0.02], 0x111111, [x, 0.195, -0.17]);
  b.bone('engine2', 'body', [0, 0, 0]); // side exhausts
  b.both((s) => {
    for (let i = 0; i < 3; i++) b.tube(0.042, 0.042, 0.3, CHROME, [s * 0.76, 0.98 - i * 0.02, -1.2 - i * 0.1], { r: [0, -s * 1.1, 0], seg: 8 });
    b.post(0.06, 0.06, 1.15, CHROME, [s * 1.02, 1.45, 0.42], { seg: 9 });
    b.post(0.075, 0.075, 0.5, 0x8c949b, [s * 1.02, 1.35, 0.42], { seg: 9 });
    b.post(0.062, 0.05, 0.1, BLACK, [s * 1.02, 2.05, 0.44], { r: [0.5, 0, 0], seg: 9 });
  });
  b.bone('armor1', 'body', [0, 0, 0]);
  b.both((s) => {
    b.box([0.05, 0.62, 1.2], 0x6a7178, [s * 1.04, 0.86, -0.32], { bevel: 0.015 });
    for (const y of [0.62, 1.1]) for (const z of [-0.84, -0.32, 0.2]) b.axle(0.03, 0.03, CHROME, [s * 1.07, y, z], { seg: 6 });
    b.box([0.05, 0.42, 0.85], 0x7d6a55, [s * 1.09, 0.98, 1.1], { bevel: 0.015, r: [0.05, 0, 0] });
  });
  b.bone('armor2', 'body', [0, 0, 0]); // ram bar with spikes and a spare door on the nose
  for (const y of [0.5, 0.78]) b.axle(0.055, 1.9, 0x555c63, [0, y, -2.76], { seg: 8 });
  b.both((s) => {
    b.box([0.08, 0.6, 0.08], 0x555c63, [s * 0.38, 0.68, -2.74]);
    b.box([0.07, 0.07, 0.3], 0x555c63, [s * 0.38, 0.55, -2.62]);
    for (const x of [0.2, 0.62, 0.88]) b.tube(0.002, 0.045, 0.2, CHROME, [s * x, 0.64, -2.86], { seg: 5 });
    b.box([0.04, 0.24, 0.95], 0x6a7178, [s * 1.12, 1.2, 1.75], { bevel: 0.012 });
    b.box([0.05, 0.3, 0.7], 0x6a7178, [s * 1.13, 0.98, -1.62], { bevel: 0.015 });
  });
  b.bone('rails', 'body', [0, 0, 0]);
  const z0 = TRUCK.bed.min[2], z1 = TRUCK.bed.max[2];
  b.both((s) => {
    for (let i = 0; i < 4; i++) b.box([0.07, 0.72, 0.09], 0x7a5228, [s * 1.0, 1.64, z0 + 0.14 + i * 0.62]);
    for (let i = 0; i < 3; i++) b.box([0.045, 0.15, z1 - z0], i % 2 ? 0x94652f : WOOD, [s * 0.965, 1.46 + i * 0.21, (z0 + z1) / 2 + 0.02], { bevel: 0.012 });
  });
  for (let i = 0; i < 3; i++) b.box([1.9, 0.15, 0.045], i % 2 ? 0x94652f : WOOD, [0, 1.46 + i * 0.21, z1 + 0.04], { bevel: 0.012 });
  b.both((s) => b.box([0.09, 0.72, 0.05], 0x7a5228, [s * 0.55, 1.64, z1 + 0.08]));
}

const truckModel = memo(() => {
  const b = new Rig();
  b.bone('body', 'root', [0, 0, 0]);
  buildNose(b);
  buildCab(b);
  buildBed(b);
  buildUpgrades(b);
  wheel(b, 'wheelFR', 0.93, FRONT, true);
  wheel(b, 'wheelFL', -0.93, FRONT, true);
  wheel(b, 'wheelRR', 0.93, REAR, false);
  wheel(b, 'wheelRL', -0.93, REAR, false);
  return b.build();
});

// Pile of ten: four on the floor, three on top of them, then two and one.
const SLOTS = [
  [-0.46, 0, 2.0, 0.15], [0.46, 0, 2.0, -0.2], [-0.46, 0, 1.45, 2.9], [0.46, 0, 1.45, 3.3],
  [0, 0.34, 1.85, 1.4], [-0.36, 0.34, 1.6, 0.5], [0.4, 0.34, 1.7, 2.6],
  [-0.2, 0.66, 1.9, 0.9], [0.24, 0.66, 1.65, 4.0], [0, 0.95, 1.8, 2.0],
].map(([x, y, z, ry]) => ({ pos: [x, FLOOR + y, z], ry }));

const DAMAGED = new THREE.Color(0xa08c80), WHITE = new THREE.Color(0xffffff);

class Truck {
  #flip = 0; #steer = 0; #spin = 0; #speed = 0; #roll = 0; #time = 0;

  constructor() {
    this.group = new THREE.Group();
    this.material = createTintMaterial();
    const { mesh, bones } = truckModel().instance(this.material);
    mesh.castShadow = mesh.receiveShadow = true;
    this.mesh = mesh;
    this.bones = bones;
    this.group.add(mesh);
    for (const name of ['engine1', 'engine2', 'armor1', 'armor2', 'rails']) setShown(bones[name], false);
  }

  setState({ steer = 0, speed = 0, hpPct = 1, flipped = false, up = {}, dt, driver = false }) {
    const { bones, mesh } = this;
    this.#time += dt;
    this.#steer = damp(this.#steer, clamp(steer, -1, 1), 14, dt);
    this.#spin -= (speed * dt) / R;
    const accel = clamp((speed - this.#speed) / Math.max(dt, 0.004), -15, 15);
    this.#speed = speed;
    this.#roll = damp(this.#roll, clamp(this.#steer * speed * 0.0035, -0.04, 0.04), 6, dt);

    // Roll onto the roof; the model stays above the ground during the whole turn.
    this.#flip = damp(this.#flip, flipped ? 1 : 0, 5, dt);
    mesh.rotation.set(this.#flip * -0.22, 0, this.#flip * Math.PI); // resting on the roof and the nose
    mesh.position.y = this.#flip * (TRUCK.height + 0.18) + Math.sin(this.#flip * Math.PI) * 0.7;

    const shiver = driver && !flipped ? Math.sin(this.#time * 47) * 0.0025 : 0;
    bones.body.position.y = shiver;
    bones.body.rotation.set(damp(bones.body.rotation.x, accel * 0.0014, 7, dt), 0, this.#roll);
    for (const name of ['steerwheelFR', 'steerwheelFL']) bones[name].rotation.y = -this.#steer * 0.5;
    for (const name of ['wheelFR', 'wheelFL', 'wheelRR', 'wheelRL']) bones[name].rotation.x = this.#spin;
    bones.wheel.quaternion.setFromAxisAngle(STEERING_AXIS, -this.#steer * 2);

    setShown(bones.engine1, up.engine > 0);
    setShown(bones.engine2, up.engine > 1);
    setShown(bones.armor1, up.armor > 0);
    setShown(bones.armor2, up.armor > 1);
    setShown(bones.rails, up.rails > 0);

    this.material.color.lerpColors(DAMAGED, WHITE, clamp(hpPct * 1.25, 0, 1));
    bones.bumper.rotation.z = hpPct < 0.55 ? 0.16 + Math.sin(this.#time * 9) * 0.01 * Math.min(Math.abs(speed), 5) : 0;
    bones.hood.rotation.x = hpPct < 0.3 ? 0.07 + Math.abs(Math.sin(this.#time * 11)) * 0.02 : 0;
    bones.gate.rotation.x = hpPct < 0.4 ? 0.25 : 0;
  }

  /** Where carcass i lies, in the truck's local space. */
  bedSlot(i) { return SLOTS[i % SLOTS.length]; }

  dispose() { this.group.removeFromParent(); this.mesh.skeleton.dispose(); this.material.dispose(); }
}

const STEERING_AXIS = new THREE.Vector3(0, Math.sin(0.6), Math.cos(0.6));

export const createTruck = () => new Truck();
