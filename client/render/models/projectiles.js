// Things in flight or lying armed on the ground. Single static meshes that share geometry between clones.
import * as THREE from 'three';
import { G, bodyMaterial } from './materials.js';
import { glow, memo } from './rig.js';
import { GunRig } from './weapons/gunRig.js';
import { C, duckHead } from './weapons/parts.js';
import { gunGeometry } from './weapons/index.js';
import { harpoonShape, netBundle } from './weapons/newguns.js';
import { armGeometry } from './arsenal.js';

const BUILDERS = {
  harpoon(b) {
    harpoonShape(b, 0);
    for (let i = 0; i < 16; i++) b.ball([0.0055, 0.0055, 0.02], i % 2 ? 0xd9c49a : 0xb9a273, [Math.sin(i * 0.9) * 0.018, Math.cos(i * 0.7) * 0.012 - 0.006, 0.38 + i * 0.032], { r: [Math.cos(i * 0.9) * 0.4, Math.sin(i) * 0.4, 0] }); // trailing rope
  },
  net(b) { // spread out in flight, weights on the rim
    const R = 0.62, sag = (r) => 0.24 * (r / R) ** 2, put = (r, a) => [Math.cos(a) * r, Math.sin(a) * r, sag(r)], rope = 0xd8c594;
    const line = (p, q, w) => { const d = q.map((v, i) => v - p[i]), l = Math.hypot(...d), g = new THREE.CylinderGeometry(w, w, l, 5); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d).normalize())); b.add(g, rope, p.map((v, i) => (v + q[i]) / 2), { m: G.cloth }); };
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, e = ((i + 1) / n) * Math.PI * 2;
      for (let k = 0; k < 4; k++) { const r0 = (k / 4) * R, r1 = ((k + 1) / 4) * R; line(put(r0, a), put(r1, a), 0.0055); line(put(r1, a), put(r1, e), k === 3 ? 0.011 : 0.005); }
      if (i % 2 === 0) b.ball(0.036, C.steel, put(R + 0.02, a), { m: G.steel });
    }
  },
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
  mound(b) { // earth pushed up by a burrowing rabbit
    const dark = 0x54391f, light = 0x80603c;
    b.ball([0.58, 0.36, 0.66], 0x6b4a2c, [0, 0.0, 0], { m: G.hide });
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7 + 0.2, r = 0.42 + (i % 3) * 0.1, s = 0.13 + (i % 4) * 0.035;
      b.ball([s, s * 0.8, s], i % 2 ? dark : light, [Math.cos(a) * r, 0.05 + (i % 3) * 0.05, Math.sin(a) * r], { m: G.hide, noise: 0.12 });
    }
    b.ball([0.2, 0.17, 0.2], dark, [0.05, 0.33, -0.12], { m: G.hide, noise: 0.12 });
    b.ball([0.13, 0.12, 0.14], light, [-0.16, 0.31, 0.1], { m: G.hide, noise: 0.12 });
  },
  bolt(b) {
    b.tube(0.008, 0.008, 0.46, C.woodLight, [0, 0, 0.1]);
    b.lathe([[-0.2, 0.0005], [-0.14, 0.018, 1], [-0.13, 0.011]], C.chrome, [0, 0, 0], { seg: 4 });
    b.box([0.055, 0.003, 0.08], C.red, [0, 0, 0.28], { taperZ: [0.6, 1], m: G.cloth }); b.box([0.003, 0.055, 0.08], C.yellow, [0, 0, 0.28], { taperZ: [1, 0.6], m: G.cloth });
  },
};

const geometry = memo((type) => {
  if (type === 'pitchfork') return armGeometry(type).clone().translate(0, -0.55, 0).rotateX(-Math.PI / 2); // flies tines first
  if (!BUILDERS[type]) return gunGeometry(type); // dynamite, egg, mine and c4 look as they do in the hand
  const b = new GunRig();
  BUILDERS[type](b);
  return b.build().geometry;
});

export function createProjectile(type) {
  const mesh = new THREE.Mesh(geometry(type), bodyMaterial);
  mesh.castShadow = true;
  if (type === 'egg' || type === 'dynamite') mesh.scale.setScalar(1.35); // easier to notice in the grass
  return mesh;
}
