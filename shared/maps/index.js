import { build as city } from './city.js';
import { build as jungle } from './jungle.js';
import { build as mountains } from './mountains.js';
import { build as dogpark } from './dogpark.js';
import { build as bay } from './bay.js';
import { gadgetColliders, gadgetsOf } from './gadgets.js';

const BUILDERS = { city, jungle, mountains, dogpark, bay };

/** Builds the plain map data for a map id from MAPS in shared/defs.js. */
export function buildMap(id) {
  const build = BUILDERS[id];
  if (!build) throw new Error(`Unknown map: ${id}`);
  const map = build();
  map.gadgets = gadgetsOf(id, map.heightAt);
  map.colliders.push(...gadgetColliders(map.gadgets));
  return map;
}
