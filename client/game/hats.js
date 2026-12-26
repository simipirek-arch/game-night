// Who wears what: from the state of the lobby, which also comes during a match, so that nothing of it is in the snapshots.
let wears = new Map(), names = new Map();   // player id -> [for the hunter, for the animal]; name -> id
const worn = new WeakMap();                 // model -> id of what it wears

/** players of the message `lobby`. */
export function setHats(players) {
  wears = new Map(players.map((p) => [p.id, Array.isArray(p.hat) ? p.hat : []]));
  names = new Map(players.map((p) => [p.name, p.id]));
}
export const idOf = (name) => names.get(name) ?? null;
export const hatOf = (id, kind) => wears.get(id)?.[kind === 'hunter' ? 0 : 1] ?? null;

/** Puts on a model of a player what he wears; cheap when it already does. */
export function dress(models, model, id) {
  const next = hatOf(id, model.species ? 'animal' : 'hunter');
  if (!models.attachCosmetic || (worn.get(model) ?? null) === next) return;
  worn.set(model, next);
  models.attachCosmetic(model, null);
  if (next) models.attachCosmetic(model, next);
}
export function dressCarcass(models, mesh, species, id) {
  const next = hatOf(id, 'animal');
  if (next && models.carcassBones) models.attachCosmetic(models.carcassBones(mesh, species), next);
}
