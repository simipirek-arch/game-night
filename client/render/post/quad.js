// Shared fullscreen triangle geometry and orthographic camera for zero-allocation post-processing passes.
import * as THREE from 'three';

const FULLSCREEN_GEO = new THREE.BufferGeometry();
FULLSCREEN_GEO.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
FULLSCREEN_GEO.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));

export const FULLSCREEN_CAMERA = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

export const FULLSCREEN_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export function createPass(material) {
  material.depthTest = false;
  material.depthWrite = false;
  material.toneMapped = false;
  const scene = new THREE.Scene();
  const mesh = new THREE.Mesh(FULLSCREEN_GEO, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return {
    scene,
    mesh,
    material,
    render(gl, target = null) {
      gl.setRenderTarget(target);
      gl.render(scene, FULLSCREEN_CAMERA);
    },
    dispose() {
      material.dispose();
    },
  };
}
