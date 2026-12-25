import { build as city } from './city.js';
import { build as jungle } from './jungle.js';

const BUILDERS = { city, jungle };

/** Builds the plain map data for a map id from MAPS in shared/defs.js. */
export function buildMap(id) {
  const build = BUILDERS[id];
  if (!build) throw new Error(`Unknown map: ${id}`);
  return build();
}
