// Things in flight or lying armed on the ground. Single static meshes that share geometry between clones.
import * as THREE from 'three';
import { bodyMaterial } from './materials.js';
import { Rig, glow, memo } from './rig.js';
import { C, duckHead } from './weapons/parts.js';
import { gunGeometry } from './weapons/index.js';

const BUILDERS = {
  duck(b) { // a very determined duck, beak first
    duckHead(b, [0, 0.03, -0.17], 0.1, { open: 0.6 });
    b.ball([0.12, 0.11, 0.18], C.yellow, [0, 0, 0.03]);
    b.both((s) => b.box([0.15, 0.022, 0.14], 0xd9a014, [s * 0.15, 0.02, 0.08], { r: [0, -s * 0.5, s * 0.2] }));
    b.tube(0.07, 0.09, 0.06, C.black, [0, 0, 0.22]);
    b.tube(0.06, 0.004, 0.14, glow(0xff8a1e), [0, 0, 0.31], { seg: 7 });
  },
  poop(b) {
    b.ball([0.09, 0.1, 0.09], 0xf3f1e6, [0, 0.0, 0]);
    b.post(0.004, 0.07, 0.14, 0xf3f1e6, [0, 0.11, 0], { seg: 7 });
    b.ball([0.05, 0.035, 0.05], 0x6d7a3a, [0.03, -0.05, 0.04]);
  },
  bolt(b) {
    b.tube(0.008, 0.008, 0.46, C.woodLight, [0, 0, 0.1], { seg: 6 });
    b.tube(0.001, 0.02, 0.07, C.chrome, [0, 0, -0.16], { seg: 4 });
    b.box([0.055, 0.004, 0.08], C.red, [0, 0, 0.28]);
    b.box([0.004, 0.055, 0.08], C.yellow, [0, 0, 0.28]);
  },
};

const geometry = memo((type) => {
  if (!BUILDERS[type]) return gunGeometry(type); // dynamite, egg, mine and c4 look as they do in the hand
  const b = new Rig();
  BUILDERS[type](b);
  return b.build().geometry;
});

export function createProjectile(type) {
  const mesh = new THREE.Mesh(geometry(type), bodyMaterial);
  mesh.castShadow = true;
  if (type === 'egg' || type === 'dynamite') mesh.scale.setScalar(1.35); // easier to notice in the grass
  return mesh;
}
