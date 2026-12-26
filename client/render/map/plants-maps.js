// Trees and bushes of the later maps: props of type 'plant'. Self-contained (own leaf atlas and material), so it does not depend on foliage.js.
import * as THREE from 'three';
import { rng } from '../../../shared/rng.js';
import { lin, mix } from './mesh.js';
import { patchHeightFog } from './fog.js';
import { createInstances, plantLods } from './instances.js';

const BROAD = [0.02, 0.02, 0.48, 0.98], FINE = [0.52, 0.52, 0.98, 0.98], SOLID = [0.63, 0.25, 0.63, 0.25];

/** Left half: a clump of round leaves; upper right: needles and twigs; lower right: opaque white for trunks. */
function atlas() {
  const c = document.createElement('canvas'), S = 512, g = c.getContext('2d'), r = rng(9);
  c.width = c.height = S;
  const leaf = (x, y, l, w, a, v) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -w, l, 0); g.quadraticCurveTo(0, w, -l, 0); g.fill(); g.restore(); };
  for (let i = 0; i < 150; i++) { const a = r() * 6.28, d = Math.sqrt(r()); leaf(S / 4 + Math.cos(a) * d * S * 0.2, S / 2 + Math.sin(a) * d * S * 0.42, 20 + r() * 9, 20, r() * 6.28, 165 + r() * 90); }
  for (let i = 0; i < 190; i++) { const a = r() * 6.28, d = Math.sqrt(r()); leaf(S * 0.75 + Math.cos(a) * d * S * 0.2, S / 4 + Math.sin(a) * d * S * 0.2, 17, 4, a + (r() - 0.5), 160 + r() * 95); }
  g.fillStyle = '#fff'; g.fillRect(S / 2, S / 2, S / 2, S / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const uvOf = (c) => [[c[0], c[1]], [c[2], c[1]], [c[2], c[3]], [c[0], c[3]]];
/** Ball of leaf cards with normals that point away from its middle. */
function crown(m, r, [x, y, z], R, sy, n, size, cell, low, high) {
  for (let i = 0; i < n; i++) {
    const t = Math.acos(1 - 2 * (i + 0.5) / n), a = i * 2.39996 + r() * 0.5, d = R * (0.66 + r() * 0.4), N = new THREE.Vector3(Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a));
    const p = [x + N.x * d, y + N.y * d * sy, z + N.z * d], f = N.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.2)).normalize();
    const u = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).cross(f).normalize(), v = f.clone().cross(u), h = size * (0.8 + r() * 0.45) / 2, nn = [N.x, N.y * 0.8 + 0.3, N.z];
    const at = (b, c) => [p[0] + (u.x * b + v.x * c) * h, p[1] + (u.y * b + v.y * c) * h, p[2] + (u.z * b + v.z * c) * h];
    m.poly('leaf', [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], uvOf(cell), mix(low, high, Math.min(1, Math.max(0, 0.45 + Math.cos(t) * 0.5 + (r() - 0.5) * 0.5))), [nn, nn, nn, nn]);
  }
}
const limb = (m, a, b, r0, r1, c, seg = 6) => m.tube('leaf', a, b, r0, r1, seg, c, { caps: false });
/** Dark flecks in the white bark of the birch: thin slivers that lie on the trunk made by `broad` (h 5, rad 0.17). */
function birch(m, r) {
  if (m.lean) return;
  for (let i = 0; i < 26; i++) {
    const y = 0.15 + r() * 4, low = y < 2.75, t = low ? y / 2.75 : (y - 2.75) / 2.25, q = (low ? 0.196 - 0.06 * t : 0.136 - 0.068 * t) + 0.003, ox = low ? 0 : 0.1 * t, oz = low ? 0 : 0.05 * t, a = r() * 6.283, w = 0.35 + r() * 0.75, h = 0.012 + r() * 0.03;
    const P = (e, d) => [ox + Math.cos(e) * q, y + d, oz - Math.sin(e) * q], N = [Math.cos(a), 0.2, -Math.sin(a)];
    m.poly('leaf', [P(a - w, 0), P(a, -h), P(a + w, 0), P(a, h)], null, [0.045, 0.038, 0.032], [N, N, N, N]);
  }
}
/** Broadleaved tree: trunk, boughs and a crown at the end of each. */
function broad(m, r, { h, rad, bark, boughs, R, low, high, cards, size = 1.9, cell = BROAD, sy = 0.72, spread = 1.9 }) {
  limb(m, [0, 0, 0], [0, h * 0.55, 0], rad * 1.15, rad * 0.8, bark, 8); limb(m, [0, h * 0.55, 0], [0.1, h, 0.05], rad * 0.8, rad * 0.4, bark, 7);
  const tops = [[0.1, h + R * 0.55, 0.05, R]];
  for (let i = 0; i < boughs; i++) { const a = (i / boughs) * 6.283 + r() * 0.6, d = spread * (0.8 + r() * 0.4), y = h * 0.82 + r() * R * 0.5; tops.push([Math.cos(a) * d, y + 0.3, Math.sin(a) * d, R * (0.68 + r() * 0.2)]); limb(m, [0, h * (0.5 + r() * 0.15), 0], [Math.cos(a) * d, y, Math.sin(a) * d], rad * 0.42, rad * 0.18, bark, 5); }
  for (const [x, y, z, q] of tops) crown(m, r, [x, y, z], q, sy, cards, size, cell, low, high);
}
function blades(m, r, n, h, w, lean, c0, c1, spread = 0.32) {
  if (m.lean) { n = Math.ceil(n / (m.lean + 1.4)); w *= 1 + m.lean * 0.75; }
  for (let i = 0; i < n; i++) { const a = r() * 6.28, d = r() * spread, x = Math.cos(a) * d, z = Math.sin(a) * d, b = r() * 6.28, H = h * (0.6 + r() * 0.5), l = lean * (0.4 + r()), px = Math.cos(b) * w, pz = Math.sin(b) * w; m.poly('leaf', [[x - px, 0, z - pz], [x + px, 0, z + pz], [x + Math.cos(a) * l, H, z + Math.sin(a) * l]], [SOLID, SOLID, SOLID], [lin(c0), lin(c0), lin(c1)], [[0, 1, 0], [0, 1, 0], [0, 1, 0]]); }
}

const BUILD = {
  autumn: (m, r) => broad(m, r, { h: 4.2, rad: 0.28, bark: 0x5c4636, boughs: 4, R: 1.85, low: 0x9c3a16, high: 0xf0982e, cards: 30 }),
  gold: (m, r) => { broad(m, r, { h: 5, rad: 0.17, bark: 0xd8d2c4, boughs: 3, R: 1.5, low: 0xb58a1c, high: 0xf7d650, cards: 30, size: 1.5, sy: 1.15, spread: 1.1 }); birch(m, r); },
  oak: (m, r) => broad(m, r, { h: 4.4, rad: 0.42, bark: 0x4f4032, boughs: 5, R: 2.15, low: 0x55601f, high: 0xb9a53c, cards: 28, size: 2.1, spread: 2.5 }),
  pine(m, r) { limb(m, [0, 0, 0], [0.5, 4, 0.1], 0.28, 0.2, 0x7a5a44, 7); limb(m, [0.5, 4, 0.1], [0.3, 7.6, 0], 0.2, 0.09, 0x96694a, 6); for (const [x, y, z, R] of [[0.3, 8, 0, 1.6], [1.7, 6.9, 0.5, 1.2], [-1.2, 7.2, -0.5, 1.2], [0.2, 6.6, -1.4, 1]]) { limb(m, [0.4, 5.6, 0], [x, y - 0.2, z], 0.09, 0.05, 0x96694a, 4); crown(m, r, [x, y, z], R, 0.45, 26, 1.5, FINE, 0x2c4a2c, 0x86a457); } },
  mangrove(m, r) {
    for (let i = 0; i < 8; i++) { const a = i * 0.785 + r() * 0.4, d = 0.75 + r() * 0.4, x = Math.cos(a), z = Math.sin(a); limb(m, [x * d, -0.9, z * d], [x * d * 0.72, 0.7, z * d * 0.72], 0.05, 0.06, 0x6a5340, 4); limb(m, [x * d * 0.72, 0.7, z * d * 0.72], [0, 1.55, 0], 0.06, 0.08, 0x6a5340, 4); }
    limb(m, [0, 1.4, 0], [0.2, 3, 0.1], 0.19, 0.12, 0x6a5340, 7);
    for (const [x, y, z, R] of [[0.2, 3.5, 0, 1.5], [1.4, 2.9, 0.6, 1.1], [-1.1, 3, -0.7, 1.2], [-0.2, 2.8, 1.3, 1]]) { limb(m, [0.1, 2.2, 0], [x, y - 0.3, z], 0.09, 0.05, 0x6a5340, 4); crown(m, r, [x, y, z], R, 0.62, 24, 1.3, BROAD, 0x2f5427, 0x9fb547); }
  },
  autumnBush(m, r) { for (const [x, z, s] of [[0, 0, 0.8], [0.6, 0.3, 0.55], [-0.5, 0.35, 0.5]]) crown(m, r, [x, s * 0.8, z], s, 0.85, 16, 0.95, BROAD, 0x8a3a1c, 0xe0a03a); },
  greenBush(m, r) { for (const [x, z, s] of [[0, 0, 0.8], [0.6, 0.3, 0.55], [-0.5, 0.35, 0.5]]) crown(m, r, [x, s * 0.8, z], s, 0.85, 16, 0.95, BROAD, 0x3b5a26, 0xa3b04a); },
  leaves(m, r) {
    for (let i = 0; i < 30; i++) { // each leaf is two halves folded along the midrib, with a pointed tip
      const a = r() * 6.28, d = Math.sqrt(r()) * 1.25, x = Math.cos(a) * d, z = Math.sin(a) * d, y = 0.05 + 0.24 * (1 - d / 1.25) * r(), s = 0.075 + r() * 0.045, q = r() * 6.28, c = Math.cos(q), k = Math.sin(q), fold = s * (0.15 + r() * 0.35), curl = s * r() * 0.6, w = 0.5 + r() * 0.25;
      const P = (l, e, h) => [x + (c * l - k * e) * s, y + h, z + (k * l + c * e) * s], A = [0xd8702a, 0xe8b03a, 0xa8421c, 0xc9902c][i % 4], up = [0, 1, 0], stalk = P(-1.2, 0, 0), tip = P(1.3, 0, curl);
      for (const e of [-w, w]) { const p = [stalk, P(-0.15, e, fold), P(0.55, e * 0.72, fold * 0.8 + curl * 0.4), tip]; m.poly('leaf', e < 0 ? p.reverse() : p, [SOLID, SOLID, SOLID, SOLID], mix(A, 0x5a2c14, e < 0 ? 0.05 : 0.22), [up, up, up, up]); }
    }
  },
  flowers(m, r) { blades(m, r, 12, 0.4, 0.03, 0.14, 0x4d6a2c, 0x8aa24a, 0.7); for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = r() * 0.7; m.ball('leaf', Math.cos(a) * d, 0.36 + r() * 0.14, Math.sin(a) * d, 0.075, [0xf2c83a, 0xd9488a, 0xf4f0e4, 0x8a5ac8][i % 4], 0.7, 5); } },
  dune(m, r) { blades(m, r, 16, 0.85, 0.022, 0.42, 0x8f8a50, 0xe0d08a, 0.4); },
  reeds(m, r) { blades(m, r, 18, 2, 0.035, 0.34, 0x5d7436, 0xc9b968, 0.6); if (!m.lean) for (let i = 0; i < 4; i++) { const x = (r() - 0.5) * 0.9, z = (r() - 0.5) * 0.9; limb(m, [x, 0, z], [x, 1.9, z], 0.015, 0.015, 0x7a8a45, 3); m.tube('leaf', [x, 1.65, z], [x, 2, z], 0.05, 0.05, 5, 0x6b452a); } },
};
const FLAT = new Set(['leaves', 'flowers', 'dune', 'reeds']); // no shadow

export function createMapPlants(map, fogUniforms = null) {
  const sunColor = new THREE.Color(map.env.sunColor), group = new THREE.Group(), groups = new Map(), trash = [], wind = { value: 0 }, instances = createInstances(map.half);
  for (const p of map.props) if (p.type === 'plant') { const key = `${p.kind}:${p.v || 0}`; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(p); }
  if (groups.size) {
    const tex = atlas(), mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.45, vertexColors: true, side: THREE.DoubleSide, roughness: 0.78 });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uWind = wind;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;').replace('#include <begin_vertex>', `#include <begin_vertex>
        vec2 wp = instanceMatrix[3].xz; float wh = clamp(position.y, 0., 12.), amp = wh * (wh < 2.5 ? .03 : .012);
        transformed.x += sin(uWind * 1.3 + wp.x * .35 + position.y * .6) * amp; transformed.z += cos(uWind * 1.1 + wp.y * .3 + position.y * .5) * amp;`);
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('#include <common>', '#include <common>\nuniform vec3 uSunDir, uSunCol; varying vec3 vLeafPos;')
        // Light shines through the leaves, and a crown is never black inside
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          float through = pow(clamp(dot(normalize(vLeafPos - cameraPosition), uSunDir), 0., 1.), 3.);
          reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol * (through * .5 + .13);
          reflectedLight.indirectDiffuse *= 1.45;`);
      s.uniforms.uSunDir = { value: new THREE.Vector3(...map.env.sun).normalize() }; s.uniforms.uSunCol = { value: sunColor };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLeafPos;').replace('#include <project_vertex>', '#include <project_vertex>\nvLeafPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;');
    };
    mat.customProgramCacheKey = () => 'map-plants';
    if (fogUniforms) patchHeightFog(mat, fogUniforms, 'plants-hf');
    trash.push(tex, mat);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), r = rng(23);
    for (const [key, list] of groups) {
      const [kind, v] = key.split(':'), lods = plantLods(BUILD[kind], () => rng(300 + +v * 19 + kind.length)), flat = FLAT.has(kind);
      lods[0].computeBoundingBox();
      const height = lods[0].boundingBox.max.y;
      instances.add({
        lods, material: mat, shadow: !flat, thin: flat, height, far: height < 3 ? [24, 60] : [36, 100], reach: flat ? 90 : height < 3 ? 170 : Infinity,
        items: list.map((p) => {
          const b = 0.86 + r() * 0.28, color = [b * (0.92 + r() * 0.16), b, b * (0.9 + r() * 0.12)];
          return { matrix: M.compose(P.set(p.x, p.y, p.z), Q.setFromAxisAngle(Y, p.ry), S.setScalar(p.s)).toArray(), color, x: p.x, z: p.z };
        }),
      });
    }
    group.add(instances.group);
  }
  return {
    tints: [sunColor],
    group, update(t, camera) { wind.value = t; if (camera) instances.update(camera); },
    setQuality: instances.setQuality,
    dispose() { instances.dispose(); trash.forEach((d) => d.dispose()); },
  };
}
