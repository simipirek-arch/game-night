import * as THREE from 'three';
import { ANIMAL_IDS, SOLO_COLORS, TEAM_COLORS, WEAPON_IDS } from '../../../shared/defs.js';
import { createCarcass, createAnimal } from './animalActor.js';
import { ARMS, armGeometry, armModel } from './arsenal.js';
import { animalModel } from './animals.js';
import { COSMETICS } from './cosmetics.js';
import { createHunter } from './hunter.js';
import { bodyMaterial, flashMaterial, toughViewFurMaterial, toughViewMaterial, viewMaterial } from './materials.js';
import { lodsReady } from './lod.js';
import { createProjectile } from './projectiles.js';
import { createTruck } from './truck.js';
import { animalViewModel } from './view/animalHands.js';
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
  const jobs = jobList((object) => fresh.add(object), done);

  await lodsReady;
  if (renderer) await compile(renderer, target, eye, target);
  let since = performance.now();
  for (let i = 0; i < jobs.length; i++) {
    jobs[i]();
    if (performance.now() - since < SLICE && i < jobs.length - 1) continue;
    if (renderer) await compile(renderer, fresh, eye, target);
    if (renderer) draw(renderer, target, eye, fresh);
    fresh.traverse((object) => object.isSkinnedMesh && object.skeleton.dispose());
    fresh.clear();
    onProgress?.((i + 1) / jobs.length);
    await breathe();
    since = performance.now();
  }
  for (const item of done) item.dispose();
}

/** Lets the driver compile the shaders beside the page instead of stopping it; the first draw would wait for them otherwise. */
async function compile(renderer, objects, eye, scene) {
  prepare(objects === scene ? null : objects);
  if (!renderer.extensions.has('KHR_parallel_shader_compile')) return;
  try { await Promise.race([renderer.compileAsync(objects, eye, scene), new Promise((resolve) => setTimeout(resolve, 6000))]); } catch (e) { console.warn('shaders:', e.message); }
}
function prepare(group) { group?.traverse((object) => { object.frustumCulled = false; if (object.isMesh) { object.visible = true; object.receiveShadow = true; } }); }

/** One of everything, in small steps. show(object) gets what was made; actors to dispose of later go to done. */
function jobList(show, done) {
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
  for (const item of COSMETICS) jobs.push(() => { show(item.build()); });
  jobs.push(() => { actor(createTruck()); });
  jobs.push(() => { const tough = createAnimal('boar', {}); if (tough.fur) tough.fur.material = toughViewFurMaterial; tough.mesh.material = toughViewMaterial; actor(tough); });
  return jobs;
}

/**
 * Builds the shared geometry while people wait in the lobby, so that the start of a match only has to draw it. One small
 * piece at a time, only when the browser has nothing better to do. Returns a function that stops it; calling warm() again
 * goes on where it stopped. solo = everybody will have a colour of his own.
 */
let warmJobs = null, soloDone = false;
export function warm(solo = false) {
  const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 80)), cancel = window.cancelIdleCallback ?? clearTimeout;
  const done = [];
  warmJobs ??= [
    ...WEAPON_IDS.flatMap((id) => [() => gunModel(id), () => gunGeometry(id)]), ...Object.keys(ARMS).flatMap((id) => [() => armModel(id), () => armGeometry(id)]),
    () => armsModel(), () => bootModel(), ...ANIMAL_IDS.flatMap((id) => [() => animalModel(`${id}||`), () => animalViewModel(id)]), ...jobList(() => {}, done),
  ];
  if (solo && !soloDone) {
    soloDone = true;
    for (const color of SOLO_COLORS) for (const kind of ['hunter', ...ANIMAL_IDS]) {
      warmJobs.push(() => { (kind === 'hunter' ? createHunter({ color, name: 'x' }) : createAnimal(kind, { color, name: 'x' })).dispose(); });
    }
  }
  let next = null, timer = 0;
  const step = () => {
    next = null;
    try { warmJobs.shift()?.(); } catch (e) { console.warn('warm:', e.message); }
    while (done.length) done.pop().dispose();
    if (warmJobs.length) timer = setTimeout(() => { next = idle(step, { timeout: 1000 }); }, 25); // room for clicks in between
  };
  if (warmJobs.length) next = idle(step, { timeout: 1000 });
  return () => { clearTimeout(timer); if (next !== null) cancel(next); next = null; };
}

function draw(renderer, target, eye, group) {
  prepare(group);
  target.add(group);
  const viewport = renderer.getViewport(new THREE.Vector4());
  renderer.setViewport(0, 0, 1, 1);
  try { renderer.render(target, eye); } finally { renderer.setViewport(viewport); group.removeFromParent(); }
}
