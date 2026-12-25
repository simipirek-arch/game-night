import * as THREE from 'three';
import { ANIMAL_IDS, TEAM_COLORS, WEAPON_IDS } from '../../../shared/defs.js';
import { createCarcass, createAnimal } from './animalActor.js';
import { createHunter } from './hunter.js';
import { bodyMaterial, flashMaterial, viewMaterial } from './materials.js';
import { createProjectile } from './projectiles.js';
import { createTruck } from './truck.js';
import { animalViewModel } from './view/animalHands.js';
import { armsModel, bootModel } from './view/arms.js';
import { gunGeometry, gunModel } from './weapons/index.js';

/**
 * Builds all shared geometry. With a renderer it also compiles the shaders and uploads everything to the GPU by
 * drawing one tiny frame, so nothing hitches on first use. Shader variants depend on the lights, the fog and the shadow
 * setup: pass the real scene and camera once the map is built.
 */
export function preload(renderer, scene, camera) {
  const temp = new THREE.Group(), disposables = [];
  const still = (model) => { temp.add(model.instance(viewMaterial).mesh); };
  for (const id of WEAPON_IDS) { still(gunModel(id)); temp.add(new THREE.Mesh(gunGeometry(id), bodyMaterial)); }
  for (const species of ANIMAL_IDS) {
    still(animalViewModel(species));
    temp.add(createCarcass(species));
    for (const color of [null, ...Object.values(TEAM_COLORS)]) disposables.push(createAnimal(species, { color }));
  }
  still(armsModel());
  temp.add(bootModel().still(viewMaterial));
  for (const type of ['duck', 'poop', 'bolt', 'mound']) temp.add(createProjectile(type));
  for (const color of Object.values(TEAM_COLORS)) disposables.push(createHunter({ color, name: 'x' }));
  disposables.push(createTruck());
  const flashed = createHunter(); // the flash material needs a skinned mesh
  flashed.mesh.material = flashMaterial;
  disposables.push(flashed);
  const revealed = createHunter();
  revealed.setRevealed(true);
  disposables.push(revealed);
  for (const { group } of disposables) temp.add(group);

  if (renderer) {
    const target = scene ?? new THREE.Scene(), eye = camera ?? new THREE.PerspectiveCamera();
    temp.traverse((object) => { object.frustumCulled = false; if (object.isMesh) object.receiveShadow = true; });
    target.add(temp);
    const viewport = renderer.getViewport(new THREE.Vector4());
    renderer.setViewport(0, 0, 1, 1);
    renderer.render(target, eye);
    renderer.setViewport(viewport);
    temp.removeFromParent();
  }
  for (const item of disposables) item.dispose();
  temp.traverse((object) => object.skeleton?.dispose());
}
