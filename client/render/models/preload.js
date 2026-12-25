import * as THREE from 'three';
import { ANIMAL_IDS, TEAM_COLORS, WEAPON_IDS } from '../../../shared/defs.js';
import { createCarcass, createAnimal } from './animalActor.js';
import { ARMS, armModel } from './arsenal.js';
import { createHunter } from './hunter.js';
import { bodyMaterial, flashMaterial, toughViewFurMaterial, toughViewMaterial, viewMaterial } from './materials.js';
import { createProjectile } from './projectiles.js';
import { createTruck } from './truck.js';
import { armsModel, bootModel } from './view/arms.js';
import { createViewModel } from './view/viewModel.js';
import { gunGeometry, gunModel } from './weapons/index.js';

const SLICE = 14; // ms of work before the page gets a chance to breathe
const channel = new MessageChannel(), waiting = [];
channel.port1.onmessage = () => waiting.shift()?.();
/** Lets the browser paint; unlike timers and frames it is not slowed down in a background tab. */
const breathe = () => new Promise((resolve) => { waiting.push(resolve); channel.port2.postMessage(0); });

/**
 * Builds all shared geometry in small steps. With a renderer it also compiles the shaders and uploads everything to the
 * GPU by drawing tiny frames, so nothing hitches on first use. Shader variants depend on the lights, the fog and the
 * shadow setup: pass the real scene and camera once the map is built. onProgress(0..1) follows the work.
 */
export async function preload(renderer, scene, camera, onProgress) {
  const target = scene ?? new THREE.Scene(), eye = camera ?? new THREE.PerspectiveCamera(), done = [], fresh = new THREE.Group();
  const show = (object) => fresh.add(object);
  const actor = (made) => { done.push(made); show(made.group); return made; };
  const jobs = [];
  for (const id of WEAPON_IDS) jobs.push(() => { show(gunModel(id).instance(viewMaterial).mesh); show(new THREE.Mesh(gunGeometry(id), bodyMaterial)); });
  for (const id of Object.keys(ARMS)) jobs.push(() => { show(armModel(id).instance(bodyMaterial).mesh); });
  jobs.push(() => { show(armsModel().instance(viewMaterial).mesh); show(bootModel().still(viewMaterial)); });
  for (const species of ANIMAL_IDS) {
    jobs.push(() => { // the first of its kind also swings, flashes and gets tough: that covers all materials
      const animal = actor(createAnimal(species, { color: TEAM_COLORS.A, name: 'x' }));
      if (species !== ANIMAL_IDS[0]) return;
      animal.setState({ dt: 0.016, arm: 'machete' }); animal.trigger('swing', { arm: 'machete', combo: 0, dur: 0.5 }); animal.setState({ dt: 0.2, arm: 'machete' });
    });
    jobs.push(() => { actor(createAnimal(species, { color: TEAM_COLORS.B, name: 'x' })); });
    jobs.push(() => { show(createCarcass(species)); actor(createAnimal(species, { color: '#8a6f4d' })); });
    jobs.push(() => { const view = createViewModel(); view.setAnimal(species); view.setArm?.('machete'); view.update({ dt: 0.016, speed: 0, aim: 0, grounded: true, sway: [0, 0] }); show(view.group); });
  }
  jobs.push(() => { actor(createAnimal('duck', { gold: true, name: 'x', color: '#ffc928' })); show(createCarcass('duck', { gold: true })); });
  jobs.push(() => { for (const type of ['duck', 'poop', 'bolt', 'mound', 'harpoon', 'net', 'pitchfork']) show(createProjectile(type)); });
  for (let i = 0; i < 6; i++) jobs.push(() => {
    const hunter = actor(createHunter({ color: TEAM_COLORS[i % 2 ? 'B' : 'A'], name: `x${i}` }));
    if (i === 0) hunter.mesh.material = flashMaterial;
    if (i === 1) hunter.setRevealed(true);
  });
  jobs.push(() => { actor(createTruck()); });
  jobs.push(() => { const tough = createAnimal('boar', {}); if (tough.fur) tough.fur.material = toughViewFurMaterial; tough.mesh.material = toughViewMaterial; actor(tough); });

  let since = performance.now();
  for (let i = 0; i < jobs.length; i++) {
    jobs[i]();
    if (performance.now() - since < SLICE && i < jobs.length - 1) continue;
    if (renderer) draw(renderer, target, eye, fresh);
    fresh.traverse((object) => object.isSkinnedMesh && object.skeleton.dispose());
    fresh.clear();
    onProgress?.((i + 1) / jobs.length);
    await breathe();
    since = performance.now();
  }
  for (const item of done) item.dispose();
}

function draw(renderer, target, eye, group) {
  group.traverse((object) => { object.frustumCulled = false; if (object.isMesh) { object.visible = true; object.receiveShadow = true; } });
  target.add(group);
  const viewport = renderer.getViewport(new THREE.Vector4());
  renderer.setViewport(0, 0, 1, 1);
  try { renderer.render(target, eye); } finally { renderer.setViewport(viewport); group.removeFromParent(); }
}
