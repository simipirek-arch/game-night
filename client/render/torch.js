// Head torch of the own player and headlights of the truck. They are no lights of three.js: one more SpotLight would be part of every shader, day and night,
// and switching it on would compile all of them again. Two cones in view space are uniforms that all materials share, and cost next to nothing while off.
import * as THREE from 'three';

export const HEAD = 0, TRUCK_LIGHT = 1;
const cones = [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)], dirs = [new THREE.Vector4(0, 0, -1, 0.9), new THREE.Vector4(0, 0, -1, 0.9)];
export const torchUniforms = { uTorch: { value: cones }, uTorchDir: { value: dirs } }; // xyz + strength, direction + cosine of the edge

export const TORCH_PARS = `
uniform vec4 uTorch[2];
uniform vec4 uTorchDir[2];
`;
/** Needs `normal`, `vViewPosition` and `diffuseColor`; adds to the finished colour before tone mapping. */
export const TORCH_LIT = `
#ifdef STANDARD
for (int ti = 0; ti < 2; ti++) if (uTorch[ti].w > 0.0) {
  vec3 tv = -vViewPosition - uTorch[ti].xyz; float td = length(tv); tv /= max(td, 0.001);
  float tc = dot(tv, uTorchDir[ti].xyz), edge = uTorchDir[ti].w, spot = smoothstep(edge, mix(edge, 1.0, 0.45), tc);
  if (spot > 0.0) gl_FragColor.rgb += (diffuseColor.rgb + 0.015) * vec3(1.0, 0.93, 0.78) * uTorch[ti].w * (0.45 * spot + 0.55 * spot * spot)
    * (0.22 + 0.78 * max(dot(normal, -tv), 0.0)) * smoothstep(0.2, 1.4, td) * smoothstep(75.0, 22.0, td) / (1.0 + td * td * 0.006);
}
#endif
`;

/** For materials that have no other changes of their own (or did them before). */
export function patchTorch(material, key = 'plain') {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, gl) => {
    before?.call(material, shader, gl);
    Object.assign(shader.uniforms, torchUniforms);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>${TORCH_PARS}`).replace('#include <opaque_fragment>', `#include <opaque_fragment>${TORCH_LIT}`);
  };
  material.customProgramCacheKey = () => `torch-${key}`;
  return material;
}

const _p = new THREE.Vector3(), _d = new THREE.Vector3();
/** strength 0 = off. pos and dir in the world, null = at the camera and where it looks. cone = half-angle in degrees. */
export function setTorch(i, camera, strength, pos = null, dir = null, cone = 24) {
  if (!(strength > 0)) { cones[i].w = 0; return; }
  if (pos) { _p.set(pos[0], pos[1], pos[2]).applyMatrix4(camera.matrixWorldInverse); _d.set(dir[0], dir[1], dir[2]).transformDirection(camera.matrixWorldInverse); } else { _p.set(0, 0.12, 0); _d.set(0, -0.03, -1).normalize(); }
  cones[i].set(_p.x, _p.y, _p.z, strength);
  dirs[i].set(_d.x, _d.y, _d.z, Math.cos(cone * Math.PI / 180));
}
export function torchesOff() { cones[0].w = cones[1].w = 0; }
