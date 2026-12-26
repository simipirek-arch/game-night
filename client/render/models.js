// Public interface of all 3D models. Implementation in ./models/.
export { createHunter } from './models/hunter.js';
export { attachCosmetic } from './models/cosmetics.js';
export { carcassBones, createAnimal, createCarcass } from './models/animalActor.js';
export { createViewModel } from './models/view/viewModel.js';
export { createTruck } from './models/truck.js';
export { createProjectile } from './models/projectiles.js';
export { preload, warm } from './models/preload.js';
