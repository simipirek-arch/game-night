// Shared materials. Every model uses vertex colours, so a few materials cover the whole game.
import * as THREE from 'three';

/** Colour components above this value mark a glowing (unlit) face, see `glow()` in rig.js. */
export const GLOW_OFFSET = 2;

/** Vertical field of view of the first-person models, independent of the camera's zoom. */
export const VIEW_FOV = 50;
export const VIEW_F = 1 / Math.tan(THREE.MathUtils.degToRad(VIEW_FOV / 2));

const GLOW_FRAGMENT = `
#ifdef USE_COLOR
  float glowing = step(${(GLOW_OFFSET - 0.1).toFixed(2)}, vColor.r);
  vec3 tint = vColor.rgb - ${GLOW_OFFSET.toFixed(1)} * glowing;
  diffuseColor.rgb *= tint * (1.0 - glowing);
  totalEmissiveRadiance += tint * glowing * 1.15;
#endif
`;

// First-person models get their own projection (fixed field of view, 1 cm near plane) and are squeezed into the
// nearest 5 % of the depth range. They can never clip into walls and need no second render pass.
const VIEW_PROJECT = `
vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
float viewAspect = projectionMatrix[1][1] / projectionMatrix[0][0];
float viewZ = (-(5.0 + 0.01) * mvPosition.z - 2.0 * 5.0 * 0.01) / (5.0 - 0.01);
gl_Position = vec4(mvPosition.x * ${VIEW_F.toFixed(5)} / viewAspect, mvPosition.y * ${VIEW_F.toFixed(5)},
  viewZ * 0.05 + mvPosition.z * 0.95, -mvPosition.z);
`;

function patch(material, { view = false } = {}) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', GLOW_FRAGMENT);
    if (view) shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', VIEW_PROJECT);
  };
  material.customProgramCacheKey = () => (view ? 'models-view' : 'models');
  return material;
}

export const bodyMaterial = patch(new THREE.MeshLambertMaterial({ vertexColors: true }));
/** Swapped in for a few frames after a hit; same program as bodyMaterial. */
export const flashMaterial = patch(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xff5a4a, emissiveIntensity: 0.9 }));
/** Boar with a thick skin: glowing bronze, seen from afar. The view version is for the boar itself. */
const TOUGH = { emissive: 0xff9a1a, emissiveIntensity: 0.75 };
export const toughMaterial = patch(new THREE.MeshLambertMaterial({ vertexColors: true, ...TOUGH }));
export const toughViewMaterial = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.3, fog: false, ...TOUGH, emissiveIntensity: 0.45 }), { view: true });
/** Silhouette of a hunter behind walls, seen by the animals after a howl. */
export const revealMaterial = new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0.6, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false });
export const viewMaterial = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.12, fog: false }), { view: true });
/** The truck tints itself by damage, so it needs its own instance (still the same program). */
export const createTintMaterial = () => patch(new THREE.MeshLambertMaterial({ vertexColors: true }));
/** For instanced effects: the instance colour replaces the vertex colour. */
export const createInstanceMaterial = (params) => patch(new THREE.MeshLambertMaterial(params));
