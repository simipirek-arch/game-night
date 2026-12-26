// Walking routes for wildlife and bots: A* over a coarse grid of the map. What a cell is like is found out when somebody
// first asks for it, so building the grid costs nothing. All rooms on a map share its grid.
import { GADGETS } from '../shared/defs.js';

const CELL = 2, RADIUS = 0.55, HEAD = 1.7, STEP = 0.55;
const SLOPE = 2.2;          // metres of height between two cells of open terrain
const MAX_OPEN = 1500;      // cells looked at per search; after that the way leads as near as it got
const FREE = 1, WET = 2, SOLID = 3;
const GREED = 1.25;         // weight of the distance to the goal: slightly longer ways for far fewer cells

// Long ways on big maps: first over regions of 16 m, then cell by cell to a place a few regions ahead. The rest is searched on the way there.
const REGION = 8;           // cells
const FAR = 60;             // metres from which the regions are asked
const AHEAD = 5;            // regions
const MAX_NEW = 60;         // regions looked at for the first time in one search

const FOOT = { name: 'foot', radius: RADIUS, head: HEAD, step: STEP, slope: SLOPE };
const WHEELS = { name: 'truck', radius: 1.75, head: 2, step: 0.45, slope: 1.3 }; // the truck is wide and climbs less
const grids = new WeakMap(), wide = new WeakMap();
const cached = (map, world, body) => { if (!map.has(world)) map.set(world, createNav(world, body)); return map.get(world); };
export const navOf = (world) => cached(grids, world, FOOT);
export const truckNavOf = (world) => cached(wide, world, WHEELS);
/** What a map pack stores of both grids. */
export const gridsOf = (world) => ({ foot: navOf(world).grid(), truck: truckNavOf(world).grid() });

function createNav(world, body) {
  const { map } = world, { half } = map, n = Math.floor(half * 2 / CELL);
  const kind = new Uint8Array(n * n), ys = new Float32Array(n * n), natural = new Uint8Array(n * n);
  const edges = [new Uint8Array(n * n), new Uint8Array(n * n)]; // to the next cell in x and in z: 0 unknown, 1 open, 2 closed
  const cost = new Float32Array(n * n), parent = new Int32Array(n * n), seen = new Uint32Array(n * n), closed = new Uint32Array(n * n);
  const things = (map.gadgets ?? []).filter((x) => GADGETS[x.type].solid || x.type === 'trap').map((x) => [x.p[0], x.p[2], body.radius + GADGETS[x.type].r + 0.15]); // walked around
  const heap = [], keys = [];
  let run = 0;
  const known = map.nav?.[body.name]; // found out when the game was built, see server/pack.js
  if (known) {
    ys.set(known.ys);
    for (let k = 0; k < n * n; k++) { const b = known.bits[k]; kind[k] = b & 3; natural[k] = b >> 2 & 1; edges[0][k] = b >> 3 & 3; edges[1][k] = b >> 5 & 3; }
  }
  const m = Math.ceil(n / REGION), big = !!map.districts, corridor = big ? new Uint32Array(m * m) : null;
  const label = big ? new Uint8Array(n * n) : null, regions = big ? Array(m * m).fill(null) : null; // region -> {nodes: [{r, c, cell, links}], linked: [x, z]}; label = number of the node in it + 1
  const warmth = big ? { list: null, i: 0 } : null;
  let fresh = 0;
  const at = (v) => (v + 0.5) * CELL - half;
  const cell = (v) => Math.max(0, Math.min(n - 1, Math.floor((v + half) / CELL)));

  function look(k) {
    if (kind[k]) return kind[k];
    const x = at(k / n | 0), z = at(k % n), h = map.heightAt(x, z), y = world.groundAt(x, z, h + body.step + 0.05);
    ys[k] = y; natural[k] = y - h < 0.02 ? 1 : 0;
    const solid = things.some(([a, b, r]) => (a - x) ** 2 + (b - z) ** 2 < r * r) || world.collideCircle(x, z, body.radius, y + STEP + 0.02, y + body.head)[2];
    return kind[k] = solid ? SOLID : map.waterLevel !== null && y < map.waterLevel - 0.5 ? WET : FREE;
  }
  /** Between a and the next cell in direction axis (0 = x, 1 = z). */
  function open(a, axis) {
    const e = edges[axis];
    if (e[a]) return e[a] === 1;
    const b = a + (axis ? 1 : n);
    let ok = look(a) !== SOLID && look(b) !== SOLID && Math.abs(ys[a] - ys[b]) <= (natural[a] && natural[b] ? body.slope : body.step);
    if (ok) {
      const p = [at(a / n | 0), Math.max(ys[a], ys[b]) + 0.8, at(a % n)], q = [at(b / n | 0), p[1], at(b % n)];
      ok = !world.blocked(p, q);
    }
    e[a] = ok ? 1 : 2;
    return ok;
  }
  /** One step of the grid; a diagonal needs both ways around the corner. */
  function passable(i, j, di, dj) {
    if (i + di < 0 || j + dj < 0 || i + di >= n || j + dj >= n) return false;
    const a = i * n + j, ei = di && (di > 0 ? a : a - n), ej = dj && (dj > 0 ? a : a - 1);
    if (!dj) return open(ei, 0);
    if (!di) return open(ej, 1);
    return open(ei, 0) && open(ej, 1) && open(ei + dj, 0) && open(ej + di * n, 1);
  }
  function push(k, key) {
    let i = heap.length;
    heap.push(k); keys.push(key);
    while (i > 0) { const p = (i - 1) >> 1; if (keys[p] <= key) break; heap[i] = heap[p]; keys[i] = keys[p]; i = p; }
    heap[i] = k; keys[i] = key;
  }
  function pop() {
    const top = heap[0], k = heap.pop(), key = keys.pop(), l = heap.length;
    if (l) {
      let i = 0;
      for (;;) { let c = i * 2 + 1; if (c >= l) break; if (c + 1 < l && keys[c + 1] < keys[c]) c++; if (keys[c] >= key) break; heap[i] = heap[c]; keys[i] = keys[c]; i = c; }
      heap[i] = k; keys[i] = key;
    }
    return top;
  }
  /** The nearest cell to (x, z) one can stand in, or -1. */
  function standable(x, z) {
    const i = cell(x), j = cell(z);
    for (let r = 0; r <= 4; r++) {
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== r || i + a < 0 || j + b < 0 || i + a >= n || j + b >= n) continue;
        const k = (i + a) * n + j + b;
        if (look(k) !== SOLID) return k;
      }
    }
    return -1;
  }

  /** Can one walk straight from a to b? Only the grid is asked. */
  function clear(x0, z0, x1, z1) {
    let i = cell(x0), j = cell(z0);
    if (look(i * n + j) === SOLID) return false;
    const l = Math.hypot(x1 - x0, z1 - z0), steps = Math.ceil(l / (CELL * 0.45));
    for (let s = 1; s <= steps; s++) {
      const a = cell(x0 + (x1 - x0) * s / steps), b = cell(z0 + (z1 - z0) * s / steps);
      if (a === i && b === j) continue;
      if (!passable(i, j, a - i, b - j) || look(a * n + b) === WET) return false;
      i = a; j = b;
    }
    return true;
  }

  const regionOf = (k) => ((k / n | 0) / REGION | 0) * m + (k % n / REGION | 0);
  /** Finds the connected pieces of a region. Pieces smaller than three cells are nooks nobody walks through. */
  function survey(r) {
    if (regions[r]) return regions[r];
    fresh++;
    const i0 = (r / m | 0) * REGION, j0 = r % m * REGION, i1 = Math.min(n, i0 + REGION), j1 = Math.min(n, j0 + REGION), nodes = [], stack = [];
    for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) {
      const s = i * n + j;
      if (label[s] || look(s) === SOLID || nodes.length > 200) continue;
      const cells = [s], c = nodes.length + 1;
      label[s] = c; stack.push(s);
      let sx = 0, sz = 0, wet = 0;
      while (stack.length) {
        const k = stack.pop(), a = k / n | 0, b = k % n;
        sx += a; sz += b; if (kind[k] === WET) wet++;
        if (a + 1 < i1 && !label[k + n] && open(k, 0)) { label[k + n] = c; cells.push(k + n); stack.push(k + n); }
        if (a > i0 && !label[k - n] && open(k - n, 0)) { label[k - n] = c; cells.push(k - n); stack.push(k - n); }
        if (b + 1 < j1 && !label[k + 1] && open(k, 1)) { label[k + 1] = c; cells.push(k + 1); stack.push(k + 1); }
        if (b > j0 && !label[k - 1] && open(k - 1, 1)) { label[k - 1] = c; cells.push(k - 1); stack.push(k - 1); }
      }
      sx /= cells.length; sz /= cells.length;
      let best = s, d = Infinity;
      for (const k of cells) { const e = ((k / n | 0) - sx) ** 2 + (k % n - sz) ** 2; if (e < d) { d = e; best = k; } }
      nodes.push({ r, cell: best, size: cells.length, wet: wet / cells.length, links: [], run: 0, cost: 0, from: null, done: 0 });
    }
    return regions[r] = { nodes, linked: 0 };
  }
  /** Links of a region to the next one in x (axis 0) or in z (axis 1). */
  function link(r, axis) {
    const i = r / m | 0, j = r % m, o = axis ? r + 1 : r + m;
    if (axis ? j + 1 >= m : i + 1 >= m) return;
    const A = survey(r), B = survey(o);
    if (A.linked & (1 << axis)) return;
    A.linked |= 1 << axis;
    const seenPairs = new Set();
    for (let q = 0; q < REGION; q++) {
      const a = axis ? (i * REGION + q) * n + j * REGION + REGION - 1 : (i * REGION + REGION - 1) * n + j * REGION + q, b = axis ? a + 1 : a + n;
      if (a >= n * n || b >= n * n || !label[a] || !label[b] || !open(a, axis)) continue;
      const key = label[a] * 256 + label[b];
      if (seenPairs.has(key)) continue;
      seenPairs.add(key);
      const p = A.nodes[label[a] - 1], q2 = B.nodes[label[b] - 1], w = Math.hypot((p.cell / n | 0) - (q2.cell / n | 0), p.cell % n - q2.cell % n) * (1 + 2 * (p.wet + q2.wet));
      p.links.push([q2, w]); q2.links.push([p, w]);
    }
  }
  function linkAll(r) { link(r, 0); link(r, 1); if (r >= m) link(r - m, 0); if (r % m) link(r - 1, 1); }
  /** Nodes from one cell to the other or as near as one gets. */
  function route(from, to) {
    fresh = 0;
    const node = (k) => survey(regionOf(k)).nodes[label[k] - 1], start = node(from), goal = node(to);
    const ti = to / n | 0, tj = to % n, far = (q) => Math.hypot((q.cell / n | 0) - ti, q.cell % n - tj);
    run++;
    heap.length = keys.length = 0;
    const list = [start]; // the heap holds indices into it
    start.run = run; start.cost = 0; start.from = null;
    push(0, 0);
    let best = start, bestFar = far(start);
    while (heap.length) {
      const q = list[pop()];
      if (q.done === run) continue;
      q.done = run;
      const f = far(q);
      if (f < bestFar) { bestFar = f; best = q; }
      if (q === goal) { best = q; break; }
      if (fresh > MAX_NEW) continue; // the others wait for the next time
      linkAll(q.r);
      for (const [o, w] of q.links) {
        const c = q.cost + w;
        if (o.done === run || o.run === run && o.cost <= c) continue;
        o.run = run; o.cost = c; o.from = q;
        list.push(o); push(list.length - 1, c + far(o));
      }
    }
    const nodes = [];
    for (let q = best; q; q = q.from) nodes.push(q);
    return nodes.reverse();
  }

  /** Corner points [[x, z]...] of a way, the last one is the goal or the reachable place nearest to it. `part` on the list: it ends on the way to the goal. */
  function path(x0, z0, x1, z1) {
    const from = standable(x0, z0), to = standable(x1, z1);
    if (from < 0 || to < 0) return [[x1, z1]];
    if (!big || Math.hypot(x1 - x0, z1 - z0) < FAR) return walkPath(from, to, x1, z1, false);
    const nodes = route(from, to), part = nodes.length > AHEAD + 1, stop = part ? nodes[AHEAD].cell : nodes.at(-1).r === regionOf(to) && nodes.at(-1).cell !== from ? to : nodes.at(-1).cell;
    const mark = run + 1; // walkPath starts this run
    for (let i = 0; i <= Math.min(AHEAD, nodes.length - 1); i++) {
      const { r } = nodes[i], a = r / m | 0, b = r % m;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if (a + di >= 0 && b + dj >= 0 && a + di < m && b + dj < m) corridor[(a + di) * m + b + dj] = mark;
    }
    const way = stop === to ? walkPath(from, to, x1, z1, true) : walkPath(from, stop, at(stop / n | 0), at(stop % n), true);
    way.part = stop !== to;
    return way;
  }
  function walkPath(from, to, x1, z1, inside) {
    const ti = to / n | 0, tj = to % n;
    const far = (k) => { const a = Math.abs((k / n | 0) - ti), b = Math.abs(k % n - tj); return Math.max(a, b) + 0.41 * Math.min(a, b); };
    run++; heap.length = keys.length = 0;
    cost[from] = 0; parent[from] = -1; seen[from] = run;
    push(from, far(from) * GREED);
    let best = from, bestFar = far(from), left = MAX_OPEN;
    while (heap.length && left > 0) {
      const k = pop();
      if (closed[k] === run) continue;
      closed[k] = run; left--;
      const f = far(k);
      if (f < bestFar) { bestFar = f; best = k; }
      if (k === to) break;
      const i = k / n | 0, j = k % n;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj || !passable(i, j, di, dj)) continue;
        const o = k + di * n + dj;
        if (closed[o] === run || inside && corridor[regionOf(o)] !== run) continue;
        const c = cost[k] + (di && dj ? 1.41 : 1) * (kind[o] === WET ? 5 : 1);
        if (seen[o] === run && cost[o] <= c) continue;
        seen[o] = run; cost[o] = c; parent[o] = k;
        push(o, c + far(o) * GREED);
      }
    }
    const cells = [];
    for (let k = best; k >= 0; k = parent[k]) cells.push([at(k / n | 0), at(k % n)]);
    cells.reverse();
    if (best === to) cells.push([x1, z1]);
    // Pull the string: leave out corners that can be cut.
    const way = [];
    for (let i = 0; i < cells.length - 1;) {
      let j = Math.min(cells.length - 1, i + 14);
      while (j > i + 1 && !clear(cells[i][0], cells[i][1], cells[j][0], cells[j][1])) j--;
      way.push(cells[j]);
      i = j;
    }
    return way.length ? way : [[x1, z1]];
  }
  /** Looks at one more region of a big map within reach of (x, z), the near ones first; false when all of them are known. */
  function warm(x, z, reach) {
    if (!big) return false;
    const key = `${x},${z}`;
    if (warmth.key !== key) {
      const far = (r) => Math.hypot(at((r / m | 0) * REGION + 4) - x, at(r % m * REGION + 4) - z);
      Object.assign(warmth, { key, i: 0, list: regions.map((_, r) => r).filter((r) => far(r) < reach && regions[r]?.linked !== 3).sort((a, b) => far(a) - far(b)) });
    }
    if (warmth.i >= warmth.list.length) return false;
    const r = warmth.list[warmth.i++];
    link(r, 0); link(r, 1);
    if (r % m === m - 1 || r >= m * (m - 1)) survey(r).linked = 3;
    return true;
  }
  /** Everything about all cells at once. */
  function grid() {
    const bits = new Uint8Array(n * n);
    for (let k = 0; k < n * n; k++) { look(k); if (k < n * (n - 1)) open(k, 0); if (k % n < n - 1) open(k, 1); }
    for (let k = 0; k < n * n; k++) bits[k] = kind[k] | natural[k] << 2 | edges[0][k] << 3 | edges[1][k] << 5;
    return { bits, ys };
  }
  return { grid, clear, path, warm, standable: (x, z) => { const k = standable(x, z); return k < 0 ? null : [at(k / n | 0), at(k % n)]; } };
}

const REACHED = 1.3, REPLAN = 5000;
/**
 * Sends an actor to (x, z). It has `way` (points still ahead) and `wayTo`. Straight when nothing is in between, else a search;
 * at most one search per tick for the whole match, the others keep their old way and ask again.
 */
export function routeTo(g, a, x, z, nav = navOf(g.world)) {
  const [px, , pz] = a.pos;
  if (nav.clear(px, pz, x, z)) { a.way = [[x, z]]; a.wayTo = null; return; }
  const t = a.wayTo, l = Math.hypot(px - x, pz - z);
  const rest = t?.part && a.way?.length === 1 && Math.hypot(a.way[0][0] - px, a.way[0][1] - pz) < (a === g.truck ? 28 : 10); // time to look for the next piece
  if (a.way?.length && t && !rest && g.now - t.at < REPLAN * (t.part ? 3 : 1) && Math.hypot(t.x - x, t.z - z) < Math.max(2.5, l * 0.2)) return;
  if (g.searchedAt === g.tick) return;
  g.searchedAt = g.tick;
  a.way = nav.path(px, pz, x, z);
  a.wayTo = { x, z, at: g.now, part: a.way.part === true };
}
const WEDGED = 5000; // ms within a metre and a half on the way to somewhere
/** Call it while the actor walks its way: one that is wedged somewhere is put on the next point of it. */
export function unwedge(g, a) {
  const at = a.wedge;
  if (!at || Math.hypot(a.pos[0] - at.x, a.pos[2] - at.z) > 1.5 || g.now - at.seen > 1000) { a.wedge = { x: a.pos[0], z: a.pos[2], since: g.now, seen: g.now }; return; }
  at.seen = g.now;
  if (g.now - at.since < WEDGED || !a.way?.length) return;
  const [x, z] = a.way[0], l = Math.hypot(x - a.pos[0], z - a.pos[2]) || 1, k = Math.min(1, 4 / l);
  const spot = navOf(g.world).standable(a.pos[0] + (x - a.pos[0]) * k, a.pos[2] + (z - a.pos[2]) * k);
  a.wedge = a.way = a.wayTo = null;
  if (spot) { a.pos[0] = spot[0]; a.pos[2] = spot[1]; a.pos[1] = g.map.heightAt(spot[0], spot[1]) + 0.1; a.vel.fill(0); }
}
/** Next point of the way, or null at its end. */
export function nextPoint(a, reached = REACHED) {
  while (a.way?.length && Math.hypot(a.way[0][0] - a.pos[0], a.way[0][1] - a.pos[2]) < reached) a.way.shift();
  return a.way?.length ? a.way[0] : null;
}
export const stopWay = (a) => { a.way = a.wayTo = null; };
