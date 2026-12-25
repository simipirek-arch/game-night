// Finds places for spawns and gadgets in the districts around the core and writes them to shared/maps/places.js.
// node test/places.js <map> [--dry]     The search is seeded: the same map gives the same places.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { GADGETS } from '../shared/defs.js';
import { rng } from '../shared/rng.js';
import { createWorld } from '../shared/world.js';

const PER_DISTRICT = { animals: 14, wildlife: 18, barrel: 4, crate: 3, trap: 2, stand: 1, feeder: 1 };
const ROADS = new Set(['asphalt', 'dirt', 'water']);
const r2 = (v) => Math.round(v * 100) / 100;

/** Cells of a 2 m grid that a walker reaches from (x, z) over the ground, as a function (x, z, y?) -> boolean. A cell can be reached on up to four levels: the ground, a roof over it ... */
export function reachable(map, world, x, z, { radius = 0.55, head = 1.7, climb = 0.55, slope = 1.4 } = {}) {
  const n = map.half, L = 4, seen = new Uint8Array(n * n), ys = new Float32Array(n * n * L), known = (m, y) => { for (let l = 0; l < seen[m]; l++) if (Math.abs(ys[m * L + l] - y) < 0.7) return true; return seen[m] === L; }, at = (i) => i * 2 + 1 - n, cell = (v) => Math.max(0, Math.min(n - 1, Math.floor((v + n) / 2)));
  const start = cell(x) * n + cell(z), queue = [start, map.heightAt(x, z)];
  seen[start] = 1; ys[start * L] = queue[1];
  while (queue.length) {
    const y = queue.pop(), k = queue.pop(), i = k / n | 0, j = k % n;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj, m = a * n + b;
      if (a < 1 || b < 1 || a >= n - 1 || b >= n - 1 || seen[m] === L) continue;
      const px = at(a), pz = at(b), h = map.heightAt(px, pz);
      let ny = world.groundAt(px, pz, Math.max(h, y) + climb);
      const wild = Math.abs(ny - h) < 0.02 && Math.abs(y - map.heightAt(at(i), at(j))) < 0.02;
      // Stairs and ramps rise more than a step from cell to cell: followed foot by foot
      let stairs = false;
      if (!wild && (Math.abs(ny - y) > climb || ny < y + 0.02)) { let f = y; stairs = true; for (let q = 1; q <= 5; q++) { const g = world.groundAt(at(i) + di * q * 0.4, at(j) + dj * q * 0.4, f + climb); if (Math.abs(g - f) > climb) { stairs = false; break; } f = g; } if (stairs) ny = f; }
      if (Math.abs(ny - y) > (wild ? slope : stairs ? 2.5 : climb) || world.collideCircle(px, pz, radius, ny + 0.57, ny + head)[2]) continue;
      if (world.blocked([at(i), Math.max(y, ny) + 0.8, at(j)], [px, Math.max(y, ny) + 0.8, pz])) continue;
      if (known(m, ny)) continue;
      ys[m * L + seen[m]++] = ny; queue.push(m, ny);
    }
  }
  const f = (px, pz, y) => { const m = cell(px) * n + cell(pz); return y === undefined ? seen[m] > 0 : ys.subarray(m * L, m * L + seen[m]).some((v) => Math.abs(v - y) < 1.5); };
  f.count = seen.reduce((s, v) => s + (v > 0), 0);
  return f;
}

export function findPlaces(map, world = createWorld(map), seed = 77) {
  const rand = rng(seed), found = { animals: [], wildlife: [], gadgets: { barrel: [], crate: [], trap: [], stand: [], feeder: [] } };
  const reach = reachable(map, world, map.shops[0].hunters[0].x, map.shops[0].hunters[0].z), all = []; // [x, z, room]
  const apart = (x, z, d, list = all) => list.every((q) => Math.hypot(q[0] - x, q[1] - z) > d + (q[2] ?? 0));
  const lots = map.lots ?? [], core = map.districts[0];
  for (const g of map.gadgets) { all.push([g.p[0], g.p[2], 1.5]); if (g.to) all.push([g.to[0], g.to[2], 1.5]); }
  for (const s of [...map.spawns.animals, ...map.spawns.hunters, ...map.shops.flatMap((s) => [...s.hunters, s.truck])]) all.push([s.x, s.z, 1]);
  const ok = (x, z, room) => {
    const y = map.heightAt(x, z);
    if (Math.abs(x) > map.half - 12 || Math.abs(z) > map.half - 12 || Math.max(Math.abs(x), Math.abs(z)) < 82 || !reach(x, z, y) || (map.waterLevel !== null && y < map.waterLevel + 0.3)) return false;
    if (Math.abs(world.groundAt(x, z, y + 2.6) - y) > 0.02 || world.collideCircle(x, z, room, y + 0.15, y + 2.2)[2]) return false;
    return !lots.some((l) => { const w = l.q & 1 ? l.d : l.w, d = l.q & 1 ? l.w : l.d; return Math.abs(x - l.x) < w / 2 + 2 && Math.abs(z - l.z) < d / 2 + 2; });
  };
  map.districts.forEach((d, i) => {
    if (d === core) return;
    const shop = map.shops[i], put = (n, list, test, room, tries = 6000) => {
      for (let k = 0, got = 0; got < n && k < tries; k++) {
        const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * (d.r - 4), x = d.x + Math.cos(a) * r, z = d.z + Math.sin(a) * r;
        if (map.districts.some((o) => o !== d && Math.hypot(o.x - x, o.z - z) < Math.hypot(d.x - x, d.z - z)) || !ok(x, z, room) || !test(x, z, k / tries)) continue;
        list.push([r2(x), r2(z)]); got++;
      }
    };
    const open = (x, z) => Math.hypot(x - shop.x, z - shop.z);
    put(PER_DISTRICT.animals, found.animals, (x, z, t) => [...shop.hunters, ...map.shops[0].hunters].every((h) => Math.hypot(h.x - x, h.z - z) > 48) && apart(x, z, 16 * (1 - t * 0.7), found.animals), 1);
    put(PER_DISTRICT.wildlife, found.wildlife, (x, z, t) => open(x, z) > 38 && apart(x, z, 13 * (1 - t * 0.7), found.wildlife), 0.8);
    for (const type of ['barrel', 'crate', 'trap', 'stand', 'feeder']) {
      const g = GADGETS[type], list = found.gadgets[type];
      put(PER_DISTRICT[type], list, (x, z, t) => !ROADS.has(map.groundType(x, z)) && open(x, z) > 16 && map.shops.every((s) => Math.hypot(s.truck.x - x, s.truck.z - z) > 7)
        && apart(x, z, g.r + 2.6) && [...found.animals, ...found.wildlife].every((s) => Math.hypot(s[0] - x, s[1] - z) > 3.4) && apart(x, z, 24 * (1 - t), list) && (map.burrows ?? []).every((b) => Math.hypot(b.x - x, b.z - z) > 5) && (all.push([x, z, g.r]), true), g.r + 1);
    }
  });
  return found;
}

/** One group of places per line keeps the diffs small. */
function print(places) {
  const row = (list) => `[${list.map((p) => `[${p.join(', ')}]`).join(', ')}]`;
  const body = Object.entries(places).map(([id, p]) => `  ${id}: {\n    animals: ${row(p.animals)},\n    wildlife: ${row(p.wildlife)},\n    gadgets: {\n${Object.entries(p.gadgets).map(([t, l]) => `      ${t}: ${row(l)},`).join('\n')}\n    },\n  },`).join('\n');
  return `// Written by \`node test/places.js <map>\`: spawns and gadgets of the districts around the core, found by a seeded search on the finished map. Run it again after a change of the map.\nexport const PLACES = {\n${body}\n};\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && !process.env.NODE_TEST_CONTEXT) {
  const id = process.argv[2], file = fileURLToPath(new URL('../shared/maps/places.js', import.meta.url)), { PLACES } = await import('../shared/maps/places.js');
  delete PLACES[id]; // the search starts from the map without them
  const { buildMap } = await import('../shared/maps/index.js'), map = buildMap(id);
  if (!map.districts) throw new Error(`${id} has no districts`);
  const places = findPlaces(map), n = map.districts.length - 1;
  console.log(id, n, 'districts:', Object.entries({ animals: places.animals, wildlife: places.wildlife, ...places.gadgets }).map(([k, l]) => `${k} ${l.length}/${(PER_DISTRICT[k] ?? 0) * n}`).join(', '));
  if (!process.argv.includes('--dry')) { const old = readFileSync(file, 'utf8'); writeFileSync(file, print({ ...PLACES, [id]: places })); if (old) console.log('written', file); }
}
