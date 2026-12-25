// Helpers and light shared by the effect layers.
import * as THREE from 'three';

export const random = (a, b) => a + Math.random() * (b - a);
export const pick = (list) => list[(Math.random() * list.length) | 0];
/** Accepts THREE.Vector3 as well as [x, y, z]. */
export const read = (out, p) => (p.isVector3 ? out.copy(p) : out.set(p[0], p[1], p[2]));

/** Uniforms of the unlit shaders that imitate the light of the scene. */
export function createLight(scene) {
  const uniforms = {
    uSun: { value: new THREE.Vector3(0.4, 0.8, 0.3) }, uSunColor: { value: new THREE.Color(1, 0.95, 0.85) },
    uSky: { value: new THREE.Color(0.6, 0.7, 0.85) }, uGround: { value: new THREE.Color(0.35, 0.33, 0.3) },
    fogColor: { value: new THREE.Color(1, 1, 1) }, fogNear: { value: 1e6 }, fogFar: { value: 2e6 },
  };
  let wait = 0, fixed = false;
  const world = new THREE.Vector3(), target = new THREE.Vector3();
  function scan() {
    let sun = null, sky = null;
    scene.traverse((o) => { if (o.isDirectionalLight && (!sun || o.intensity > sun.intensity)) sun = o; else if (o.isHemisphereLight) sky = o; });
    if (sun) {
      uniforms.uSun.value.copy(sun.getWorldPosition(world)).sub(sun.target.getWorldPosition(target)).normalize();
      uniforms.uSunColor.value.copy(sun.color).multiplyScalar(sun.intensity / Math.PI);
    }
    if (sky) {
      uniforms.uSky.value.copy(sky.color).multiplyScalar(sky.intensity / Math.PI);
      uniforms.uGround.value.copy(sky.groundColor).multiplyScalar(sky.intensity / Math.PI);
    }
    // Maps lit mostly by an environment texture would leave the smoke black.
    const c = uniforms.uSky.value, least = Math.max(c.r, c.g, c.b);
    if (least < 0.35) { const add = 0.35 - least; c.r += add; c.g += add; c.b += add; }
  }
  return {
    uniforms,
    /** Overrides the values found in the scene; all are THREE.Color of light reaching a white surface, sun = direction to it. */
    set({ sun, sunColor, sky, ground }) {
      fixed = true;
      if (sun) read(uniforms.uSun.value, sun).normalize();
      if (sunColor) uniforms.uSunColor.value.copy(sunColor);
      if (sky) uniforms.uSky.value.copy(sky);
      if (ground) uniforms.uGround.value.copy(ground);
    },
    update(dt) {
      const fog = scene.fog;
      if (fog) {
        uniforms.fogColor.value.copy(fog.color);
        uniforms.fogNear.value = fog.isFog ? fog.near : 0; uniforms.fogFar.value = fog.isFog ? fog.far : 2.2 / Math.max(fog.density, 1e-5);
      }
      if (!fixed && (wait -= dt) <= 0) { wait = 3; scan(); }
    },
  };
}
