// What the random events put on the map: the plane, crates on parachutes with a flare, warning rings and bolts of a storm, presents, eyes that glow
// and cones of torches in the night. Everything is in the scene from the start (hidden), so it is compiled while the match loads.
import * as THREE from 'three';
import { AIRDROP, EVENTS } from '../../shared/defs.js';
import { Pieces } from './gadgets.js';
import { patchTorch } from './torch.js';

const PI = Math.PI, _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _d = new THREE.Vector3(), FORWARD = new THREE.Vector3(0, 0, -1), UP = new THREE.Vector3(0, 1, 0);
const PLANE_SPEED = 48, PLANE_TIME = 9, CHUTE = 3.4, RINGS = 4, EYES = 32, CONES = 14, COLOURS = [0xd8322a, 0x2f7fd8, 0x35a34a, 0xe8a51d, 0xa047c4];

function plane() {
  const b = new Pieces(), O = 0xc9702a, W = 0xe9e4d6, D = 0x2a2c30;
  b.tube(0.95, 0.95, 5.2, W, [0, 0, -0.6], [PI / 2, 0, 0], 14).tube(0.95, 0.28, 5, W, [0, 0.12, 4.5], [PI / 2, 0, 0], 14).tube(0.5, 0.95, 1.1, O, [0, 0, -3.75], [-PI / 2, 0, 0], 14);
  b.box(15.5, 0.2, 2.1, O, [0, 0.95, -1]).box(15.5, 0.05, 0.5, W, [0, 1.06, -1.4]).box(5.4, 0.14, 1.2, O, [0, 0.35, 6.2]).box(0.16, 1.9, 1.4, O, [0, 1.15, 6.3]);
  b.box(1.5, 0.55, 1.3, D, [0, 0.72, -2.55]).box(0.14, 2.7, 0.2, D, [0, 0, -4.4]).box(2.7, 0.14, 0.2, D, [0, 0, -4.4]);
  for (const s of [-1, 1]) b.beam([s * 0.8, -0.4, -1], [s * 4.6, 0.9, -1], 0.07, D).tube(0.36, 0.36, 0.22, D, [s * 0.95, -1.45, -1.9], [0, 0, PI / 2], 12).beam([s * 0.5, -0.6, -1.9], [s * 0.95, -1.45, -1.9], 0.08, D);
  return b.build();
}
function crate() {
  const b = new Pieces(), G = 0x5d6b38, S = 0x3d4726;
  b.box(1.3, 0.95, 1.3, G, [0, 0.5, 0]);
  for (const x of [-0.6, 0.6]) for (const z of [-0.6, 0.6]) b.box(0.16, 1.05, 0.16, S, [x, 0.52, z]);
  for (const y of [0.1, 0.94]) for (const s of [-0.62, 0.62]) b.box(1.36, 0.13, 0.13, S, [0, y, s]).box(0.13, 0.13, 1.36, S, [s, y, 0]);
  b.box(1.4, 0.06, 0.24, 0xe6b422, [0, 1.0, 0]).box(0.24, 0.06, 1.4, 0xe6b422, [0, 1.005, 0]);
  for (const s of [-1, 1]) b.box(0.5, 0.3, 0.02, 0xf1ead2, [0, 0.55, s * 0.66]).box(0.07, 0.15, 0.03, 0xb3261b, [0, 0.59, s * 0.665]).box(0.07, 0.05, 0.03, 0xb3261b, [0, 0.46, s * 0.665]);
  b.tube(0.06, 0.06, 0.34, 0xd0281e, [0.5, 1.17, 0.5]);
  return b.build();
}
function chute() {
  const b = new Pieces(), n = 14, at = (i, j) => { const a = i / n * PI * 2, k = j / 5 * PI * 0.47; return [Math.cos(a) * Math.sin(k) * CHUTE, 5.2 + Math.cos(k) * CHUTE * 0.72, Math.sin(a) * Math.sin(k) * CHUTE]; };
  for (let i = 0; i < n; i++) {
    const pos = [];
    for (let j = 0; j < 5; j++) { const [a, c, d, e] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; pos.push(...a, ...c, ...d, ...a, ...d, ...e); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    b.add(g, i % 2 ? 0xe8432e : 0xf4efe2);
    if (i % 2) b.beam([0, 1.05, 0], at(i, 5), 0.018, 0xd8d2c0, 4);
  }
  return b.build();
}
function present() {
  const b = new Pieces(), P = 0x8c8c8c, R = 0xffffff;
  b.box(0.62, 0.5, 0.62, P, [0, 0.25, 0]).box(0.68, 0.14, 0.68, P, [0, 0.52, 0]).box(0.13, 0.61, 0.7, R, [0, 0.3, 0]).box(0.7, 0.605, 0.13, R, [0, 0.3, 0]);
  for (const s of [-1, 1]) b.ring(0.12, 0.035, R, [s * 0.12, 0.69, 0], [0, 0, s * 0.5], 12);
  return b.build();
}

/** Light without a source: an additive colour that fades along the geometry. */
const glowing = (fragment, vertex = 'vec4 w = modelMatrix * vec4(position, 1.);', uniforms = {}) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, ...uniforms },
  vertexShader: `uniform float uTime; varying vec2 vUv; varying vec3 vN, vV; varying float vK;
    void main() { vUv = uv; vK = 1.; ${vertex} vN = normalize(mat3(viewMatrix) * mat3(modelMatrix) * normal); vec4 mv = viewMatrix * w; vV = mv.xyz; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec3 vN, vV; varying float vK; void main() { ${fragment}
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
});

/** map for the ground, fx for smoke and sparks. */
export function createHappeningView(scene, map, fx) {
  const group = new THREE.Group(), trash = [], own = (x) => { trash.push(x); return x; };
  group.name = 'happenings';
  const solid = own(patchTorch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, metalness: 0.06, side: THREE.DoubleSide }), 'events'));
  const mesh = (geo, mat, order = 0) => { const m = new THREE.Mesh(own(geo), mat); m.visible = false; m.renderOrder = order; group.add(m); return m; };
  const planeMesh = mesh(plane(), solid), crateGeo = own(crate()), chuteGeo = own(chute());
  const beamMat = own(glowing('float rim = abs(dot(normalize(vN), normalize(vV))), far = smoothstep(4., 26., length(vV)); gl_FragColor = vec4(1., .2, .1, rim * rim * pow(1. - vUv.y, 1.6) * (.1 + .5 * far));'));
  const beamGeo = own(new THREE.CylinderGeometry(0.55, 0.55, 46, 16, 1, true).translate(0, 23, 0));

  const drops = [0, 1, 2].map(() => {
    const g = new THREE.Group(), box = new THREE.Mesh(crateGeo, solid), canopy = new THREE.Mesh(chuteGeo, solid), beam = new THREE.Mesh(beamGeo, beamMat);
    box.castShadow = canopy.castShadow = true; beam.renderOrder = 4; g.visible = false;
    g.add(box, canopy, beam); group.add(g);
    return { g, box, canopy, beam, d: null, smoke: 0, down: false };
  });

  // Rings on the ground where lightning is going to strike: a wall of light and a disc that fills up.
  const R = EVENTS.storm.radius, rings = Array.from({ length: RINGS }, () => {
    const k = { value: 0 }, wall = own(glowing('gl_FragColor = vec4(vec3(.45, .75, 1.) * 1.7, pow(1. - vUv.y, 2.) * (.35 + .65 * uK) * (.75 + .25 * sin(uTime * 40. + vUv.x * 80.)));', undefined, { uK: k }));
    const disc = own(glowing('float r = length(vUv - .5) * 2.; if (r > 1.) discard; gl_FragColor = vec4(vec3(.5, .78, 1.), smoothstep(.86, .97, r) * 1. + step(r, uK) * (.16 + .2 * r) + .06);', undefined, { uK: k }));
    for (const m of [wall, disc]) m.fragmentShader = `uniform float uK; ${m.fragmentShader}`;
    disc.polygonOffset = true; disc.polygonOffsetFactor = -3; disc.polygonOffsetUnits = -6;
    const g = new THREE.Group(), a = new THREE.Mesh(own(new THREE.CylinderGeometry(R, R, 2.2, 40, 1, true).translate(0, 1.1, 0)), wall), floor = own(new THREE.RingGeometry(0.01, R, 40, 5).rotateX(-PI / 2)), b = new THREE.Mesh(floor, disc);
    a.renderOrder = b.renderOrder = 4; g.visible = false; g.add(a, b); group.add(g);
    return { g, floor, k, id: null, from: 0, time: 1, mats: [wall, disc] };
  });
  /** The disc lies on the slope. */
  function lay(ring, p) {
    const a = ring.floor.attributes.position;
    for (let i = 0; i < a.count; i++) { const y = map.heightAt(p[0] + a.getX(i), p[2] + a.getZ(i)) - p[1]; a.setY(i, (Math.abs(y) < 1.6 ? y : 0) + 0.06); }
    a.needsUpdate = true; ring.floor.computeBoundingSphere();
  }

  const boltGeo = own(new THREE.BufferGeometry()), boltPos = new THREE.BufferAttribute(new Float32Array(60 * 18 * 3), 3);
  boltGeo.setAttribute('position', boltPos);
  const boltMat = own(new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.8, 5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  const boltMesh = new THREE.Mesh(boltGeo, boltMat); boltMesh.visible = false; boltMesh.frustumCulled = false; boltMesh.renderOrder = 7; group.add(boltMesh);
  let boltLeft = 0;

  const G = EVENTS.gifts.count, gifts = new THREE.InstancedMesh(own(present()), solid, G);
  gifts.castShadow = true; gifts.visible = false; gifts.frustumCulled = false;
  for (let i = 0; i < G; i++) gifts.setColorAt(i, new THREE.Color(COLOURS[i % COLOURS.length]).multiplyScalar(1.5));
  group.add(gifts);
  let giftKey = '';

  const eyeAt = new Float32Array(EYES * 3), eyeCol = new Float32Array(EYES * 4), eyeGeo = own(new THREE.BufferGeometry());
  eyeGeo.setAttribute('position', new THREE.BufferAttribute(eyeAt, 3).setUsage(THREE.DynamicDrawUsage)); eyeGeo.setAttribute('aCol', new THREE.BufferAttribute(eyeCol, 4).setUsage(THREE.DynamicDrawUsage));
  const eyeMat = own(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uH: { value: 700 } },
    vertexShader: 'attribute vec4 aCol; uniform float uH; varying vec3 vC; void main(){ vec4 mv = viewMatrix * vec4(position, 1.); float d = -mv.z; vC = aCol.rgb * smoothstep(95., 45., d); mv.z += .16; gl_Position = projectionMatrix * mv; gl_PointSize = clamp(aCol.a * uH / max(d, .3), 3.2, 90.); }',
    fragmentShader: `varying vec3 vC; void main(){ float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; gl_FragColor = vec4(vC * (smoothstep(.45, .25, r) * 2.2 + pow(1. - r, 2.) * 1.1), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  const eyes = new THREE.Points(eyeGeo, eyeMat); eyes.visible = false; eyes.frustumCulled = false; eyes.renderOrder = 5; group.add(eyes);
  let eyeCount = 0;

  const coneMat = own(glowing('float rim = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(1., .92, .72, .20 * rim * rim * pow(vUv.y, 2.2) * smoothstep(.5, 5., length(vV)) * vK);',
    'mat4 im = modelMatrix * instanceMatrix; vec4 w = im * vec4(position, 1.);'));
  coneMat.vertexShader = coneMat.vertexShader.replace('mat3(modelMatrix) * normal', 'mat3(modelMatrix * instanceMatrix) * normal');
  const cones = new THREE.InstancedMesh(own(new THREE.ConeGeometry(2.3, 9, 20, 1, true).translate(0, -4.5, 0).rotateX(PI / 2)), coneMat, CONES);
  cones.visible = false; cones.frustumCulled = false; cones.renderOrder = 5; group.add(cones);
  let coneCount = 0;

  group.traverse((o) => { if (o !== group && o.isMesh && o.material !== solid) o.castShadow = o.receiveShadow = false; });
  scene.add(group);
  // Until the match runs everything is shown, so that loading draws and thereby compiles it once.
  const parts = [...group.children]; let warm = true;
  group.traverse((o) => { o.visible = true; o.frustumCulled = false; });

  const near = (p, camera, r) => Math.hypot(p.x - camera.position.x, p.z - camera.position.z) < r;
  function smoke(p, hex, size, life, rise, alpha = 0.8) {
    const s = fx.sprites; if (!s) return;
    const o = s.spawn(p, 'smoke', life, size), d = s.data;
    s.matter(o, hex, alpha); s.velocity(o, 0.9 + Math.random() * 0.5, rise + Math.random() * 0.5, 0.35 + Math.random() * 0.4);
    d[o + 9] = 0.75; d[o + 10] = 0.35; d[o + 18] = 0.12;
  }
  function star(p, hot, warm, size, life, spread, rise) {
    const s = fx.sprites; if (!s) return;
    _d.set(p.x + (Math.random() - 0.5) * spread, p.y + (Math.random() - 0.3) * spread, p.z + (Math.random() - 0.5) * spread);
    const o = s.spawn(_d, 'star', life, size);
    s.light(o, hot, warm, 2.2); s.velocity(o, (Math.random() - 0.5) * 0.5, rise, (Math.random() - 0.5) * 0.5); s.data[o + 13] = (Math.random() - 0.5) * 5;
  }

  return {
    /** Before anything else is called in a match: hides what was shown for the compiler. */
    begin() { if (warm) { warm = false; for (const o of parts) o.visible = false; } },
    /** list = R.drops, now = clock of the server. */
    drops(list, now, dt, camera) {
      for (const s of drops) if (s.d && !list?.some((d) => d.id === s.d.id)) { s.d = null; s.g.visible = false; }
      planeMesh.visible = false;
      for (const d of list ?? []) {
        const s = drops.find((x) => x.d?.id === d.id) ?? drops.find((x) => !x.d);
        if (!s) continue;
        if (!s.d) { s.d = d; s.down = now >= d.land; s.smoke = 0; } else s.d = d;
        const [x, y, z] = d.p, out = d.at + AIRDROP.plane * 1000, t = (now - out) / 1000, dx = -Math.sin(d.yaw), dz = -Math.cos(d.yaw), top = y + AIRDROP.height;
        if (Math.abs(t) < PLANE_TIME) { planeMesh.visible = true; planeMesh.position.set(x + dx * t * PLANE_SPEED, top + 4 + t * t * 0.12, z + dz * t * PLANE_SPEED); planeMesh.rotation.set(0.02, d.yaw, Math.sin(now / 700) * 0.05, 'YXZ'); }
        const fall = Math.max(0.1, (d.land - out) / 1000), k = Math.min(1, Math.max(0, t / fall)), after = (now - d.land) / 1000;
        s.g.visible = t >= 0;
        if (!s.g.visible) continue;
        const h = (1 - k) * AIRDROP.height * (1 - 0.12 * Math.sin(k * PI)), swing = Math.sin(now / 620) * 0.13 * (1 - k * k);
        s.g.position.set(x + Math.sin(now / 900) * 2 * (1 - k), y + h - 0.08, z);
        s.g.rotation.set(swing, d.yaw, swing * 0.7);
        s.box.visible = !(d.by && after > 0) || now % 240 < 150;
        s.canopy.visible = after < 1.4; s.canopy.scale.set(Math.min(1, t * 1.4) * (1 + Math.max(0, after) * 0.35), Math.min(1, t * 1.4) * Math.max(0.03, 1 - Math.max(0, after) * 0.75), Math.min(1, t * 1.4) * (1 + Math.max(0, after) * 0.35));
        s.beam.visible = after > -1 && !d.by; s.beam.rotation.set(-swing, 0, -swing * 0.7);
        if (after >= 0 && !s.down) { s.down = true; fx.dustRing?.(s.g.position, 2); fx.dust?.(s.g.position); }
        if (!d.by && (s.smoke -= dt) < 0 && near(s.g.position, camera, 170)) { s.smoke = 0.13; smoke(_p.set(s.g.position.x, s.g.position.y + 1.3, s.g.position.z), 0xe0301f, 0.42, after < 0 ? 1.8 : 3.2, after < 0 ? 0.6 : 1.7); }
      }
    },
    /** A warning: seconds until the bolt. */
    ring(id, p, seconds, time) {
      const r = rings.find((x) => x.id === null) ?? rings[0];
      r.id = id; r.from = time; r.time = Math.max(0.1, seconds); r.g.position.set(p[0], p[1], p[2]); r.g.visible = true; lay(r, p);
    },
    unring(id) { for (const r of rings) if (r.id === id || id === undefined) { r.id = null; r.g.visible = false; } },
    /** Lightning down to p; far ones are only light. */
    bolt(p, width = 0.1) {
      let n = 0;
      const a = boltPos.array, quad = (x0, y0, z0, x1, y1, z1, w) => { if (n + 18 > a.length) return; for (const v of [[x0 - w, y0, z0], [x0 + w, y0, z0], [x1 + w, y1, z1], [x0 - w, y0, z0], [x1 + w, y1, z1], [x1 - w, y1, z1], [x0, y0, z0 - w], [x0, y0, z0 + w], [x1, y1, z1 + w], [x0, y0, z0 - w], [x1, y1, z1 + w], [x1, y1, z1 - w]]) { if (n + 3 > a.length) return; a[n++] = v[0]; a[n++] = v[1]; a[n++] = v[2]; } };
      const H = 95, S = 22; let x = p[0], y = p[1], z = p[2];
      for (let i = 1; i <= S; i++) {
        const j = width * 22 * (0.35 + i / S), nx = p[0] + (Math.random() - 0.5) * j + i * width * 3, ny = p[1] + H * i / S, nz = p[2] + (Math.random() - 0.5) * j;
        quad(x, y, z, nx, ny, nz, width * (0.6 + i / S));
        if (i > 6 && i % 5 === 3) { let [bx, by, bz] = [nx, ny, nz]; for (let b = 0; b < 4; b++) { const cx = bx + (Math.random() - 0.2) * 5, cy = by - 3 - Math.random() * 3, cz = bz + (Math.random() - 0.5) * 6; quad(bx, by, bz, cx, cy, cz, width * 0.4); [bx, by, bz] = [cx, cy, cz]; } }
        [x, y, z] = [nx, ny, nz];
      }
      a.fill(0, n); boltPos.needsUpdate = true; boltGeo.setDrawRange(0, n / 3); boltLeft = 0.3; boltMesh.visible = true;
    },
    /** Presents that nobody has opened yet. */
    gifts(list, open) {
      const key = list ? `${list.length}:${open}` : '';
      if (key === giftKey) return;
      giftKey = key; gifts.visible = !!list;
      if (!list) return;
      for (let i = 0; i < G; i++) { const p = list[i], gone = !p || open?.[i] === '1'; gifts.setMatrixAt(i, gone ? _m.makeScale(1e-4, 1e-4, 1e-4) : _m.compose(_p.set(p[0], p[1], p[2]), _q.setFromAxisAngle(UP, i * 2.4), _s.setScalar(1))); }
      gifts.count = G; gifts.instanceMatrix.needsUpdate = true;
    },
    glitter(p) { star(_p.set(p[0], p[1], p[2]), 0xfff6c8, 0xffa51e, 0.16 + Math.random() * 0.16, 0.8 + Math.random() * 0.7, 0.5, -0.35); },
    giftGlint(p) { star(_p.set(p[0], p[1] + 0.8, p[2]), 0xffffff, 0xffd46a, 0.2, 0.7, 0.8, 0.5); },
    beginNight() { eyeCount = coneCount = 0; },
    /** One glowing point in the world. */
    light(x, y, z, r, g, b, size) { if (eyeCount >= EYES) return; const i = eyeCount++; eyeAt[i * 3] = x; eyeAt[i * 3 + 1] = y; eyeAt[i * 3 + 2] = z; eyeCol[i * 4] = r; eyeCol[i * 4 + 1] = g; eyeCol[i * 4 + 2] = b; eyeCol[i * 4 + 3] = size; },
    cone(x, y, z, dir, scale = 1) { if (coneCount >= CONES) return; cones.setMatrixAt(coneCount++, _m.compose(_p.set(x, y, z), _q.setFromUnitVectors(FORWARD, _d.set(dir[0], dir[1], dir[2])), _s.setScalar(scale))); },
    endNight() {
      eyes.visible = eyeCount > 0; cones.visible = coneCount > 0; cones.count = coneCount;
      if (eyeCount) { eyeGeo.setDrawRange(0, eyeCount); eyeGeo.attributes.position.needsUpdate = eyeGeo.attributes.aCol.needsUpdate = true; eyeMat.uniforms.uH.value = window.innerHeight; }
      if (coneCount) cones.instanceMatrix.needsUpdate = true;
    },
    update(dt, time) {
      for (const r of rings) if (r.id !== null) { const k = (time - r.from) / r.time; r.k.value = Math.min(1, k); for (const m of r.mats) m.uniforms.uTime.value = time; if (k > 1.6) { r.id = null; r.g.visible = false; } }
      if (boltLeft > 0) { boltLeft -= dt; boltMat.opacity = boltLeft > 0.2 ? 1 : boltLeft > 0.15 ? 0.35 : Math.max(0, boltLeft * 6); if (boltLeft <= 0) boltMesh.visible = false; }
    },
    dispose() { scene.remove(group); gifts.dispose(); cones.dispose(); trash.forEach((t) => t.dispose()); },
  };
}
