// The hunting ground of a round on a big map: what of the map belongs to district number i. Used by the server and the client, so both agree where the shop is.
const NEXT_TO = 10;          // metres beyond the circle that still count as inside
const ANIMALS_AWAY = 45, WILDLIFE_AWAY = 38; // from where the hunters start

/** {shop, truck, spawns} of the district; the map itself has those of the first one. Null when the map has no districts. */
export function zoneView(map, i) {
  const d = map.districts?.[i], shop = map.shops?.[i];
  if (!d || !shop) return null;
  const from = (s) => shop.hunters.reduce((m, h) => Math.min(m, Math.hypot(h.x - s.x, h.z - s.z)), Infinity);
  const inside = (list, away) => {
    const all = map.districts === undefined ? list : list.filter((s) => from(s) > away), near = all.filter((s) => Math.hypot(s.x - d.x, s.z - d.z) < d.r + NEXT_TO);
    return near.length >= 8 ? near : all.sort((a, b) => Math.hypot(a.x - d.x, a.z - d.z) - Math.hypot(b.x - d.x, b.z - d.z)).slice(0, 16);
  };
  return { shop: { x: shop.x, z: shop.z, r: shop.r, yaw: shop.yaw }, truck: shop.truck, spawns: { hunters: shop.hunters, animals: inside(map.spawns.animals, ANIMALS_AWAY), wildlife: inside(map.spawns.wildlife, WILDLIFE_AWAY) } };
}
export const inZone = (zone, x, z) => !zone || Math.hypot(x - zone.x, z - zone.z) <= zone.r + NEXT_TO;
/** Name of the district at (x, z), or null between two of them. */
export function districtAt(map, x, z) {
  let best = null, d = Infinity;
  for (const q of map.districts ?? []) { const l = Math.hypot(q.x - x, q.z - z); if (l < q.r && l < d) { d = l; best = q; } }
  return best;
}
