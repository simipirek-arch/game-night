// Maps prepared by `npm run build` (dist/maps/<id>.bin): what the server needs of a map and the results of everything that is expensive to find out
// (heights, walking grids). A slow host loads a pack in milliseconds instead of building the map for seconds. A pack that is missing, damaged or made
// from other sources is not used; the map is then built as before.
//   version (16 characters), Uint32 length of the header, header (JSON), padding to 8 bytes, then the arrays named in header.arrays = {name: [type, length]},
//   each padded to 8 bytes
import { createHash } from 'node:crypto';
import { closeSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createWorld } from '../shared/world.js';
import { gridsOf } from './nav.js';

const CORES = [80, 84, 88, 90, 92, 96, 100, 104, 108, 110, 112, 116, 120, 128], STEP = 2; // samples of the terrain: every metre in the core (half sizes to try), every STEP metres outside
const TYPES = { Float64Array, Float32Array, Uint8Array };
const SHAPES = ['box', 'cyl', 'ramp'], DIRS = ['x+', 'x-', 'z+', 'z-'];
const VISUAL = new Set(['heightAt', 'groundType', 'colliders', 'props', 'paint', 'lots', 'env', 'baseType']); // what only the client draws, and what is stored as arrays
const VERSION = 16, HEAD = VERSION + 4; // bytes
const pad = (n) => Math.ceil(n / 8) * 8;

/** Changes with every source file that has a say in what is in a pack. */
export function sourcesVersion() {
  const root = fileURLToPath(new URL('..', import.meta.url)), hash = createHash('sha256');
  const files = readdirSync(join(root, 'shared'), { recursive: true }).filter((f) => f.endsWith('.js')).sort().map((f) => join('shared', f));
  for (const f of [...files, join('server', 'nav.js'), join('server', 'pack.js')]) hash.update(f.replaceAll('\\', '/')).update(readFileSync(join(root, f), 'utf8').replaceAll('\r\n', '\n'));
  return hash.digest('base64url').slice(0, VERSION);
}

/** Bilinear lookup in n x n samples; the same arithmetic as in shared/maps/kit.js, so that both give the same numbers to the last bit. */
function sampler(data, n, half, k) {
  const max = n - 1.0001;
  return (x, z) => {
    let u = (x + half) * k, v = (z + half) * k;
    u = u < 0 ? 0 : u > max ? max : u;
    v = v < 0 ? 0 : v > max ? max : v;
    const i = u | 0, j = v | 0, fu = u - i, fv = v - j, q = j * n + i;
    const a = data[q] + (data[q + 1] - data[q]) * fu;
    const b = data[q + n] + (data[q + n + 1] - data[q + n]) * fu;
    return a + (b - a) * fv;
  };
}
function terrain(half, core, near, far) {
  const outer = sampler(far, half * 2 / STEP + 1, half, 1 / STEP), inner = sampler(near, core * 2 + 1, core, 1);
  return (x, z) => (x > -core && x < core && z > -core && z < core ? inner(x, z) : outer(x, z));
}
/** The samples behind heightAt. Its last row and column can only be asked half a step before them, hence the extrapolation. */
function samples({ id, half, heightAt }) {
  const n = half * 2 / STEP + 1, far = new Float32Array(n * n), h = STEP / 2;
  const row = (x, z) => (x < half ? heightAt(x, z) : 2 * heightAt(x - h, z) - heightAt(x - STEP, z));
  const at = (x, z) => (z < half ? row(x, z) : 2 * row(x, z - h) - row(x, z - STEP));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) far[j * n + i] = at(i * STEP - half, j * STEP - half);
  for (const core of CORES) {
    const m = core * 2 + 1, near = new Float32Array(m * m), copy = terrain(half, core, near, far);
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) near[j * m + i] = heightAt(i - core, j - core);
    let same = true;
    for (let x = 0.4 - half; same && x < half; x += 0.9) for (let z = 0.3 - half; same && z < half; z += 0.9) same = copy(x, z) === heightAt(x, z);
    if (same) return { core, near, far };
  }
  throw new Error(`map ${id}: unknown layout of the terrain samples`);
}

export function packMap(map, version = sourcesVersion()) {
  const world = createWorld(map), { core, near, far } = samples(map), n = map.colliders.length, tags = [...new Set(map.colliders.map((c) => c.tag))];
  const arrays = { box: new Float64Array(n * 6), near, far, shape: new Uint8Array(n), tag: new Uint8Array(n) };
  if (tags.length > 255) throw new Error('too many tags');
  map.colliders.forEach((c, i) => {
    arrays.shape[i] = SHAPES.indexOf(c.t) + (c.t === 'ramp' ? DIRS.indexOf(c.dir) * 4 : 0);
    arrays.tag[i] = tags.indexOf(c.tag);
    arrays.box.set(c.t === 'cyl' ? [c.x, c.z, c.y0, c.y1, c.r, 0] : [...c.min, ...c.max], i * 6);
  });
  for (const [body, { bits, ys }] of Object.entries(gridsOf(world))) Object.assign(arrays, { [`${body}Ys`]: ys, [`${body}Bits`]: bits });
  const plain = Object.fromEntries(Object.entries(map).filter(([k, v]) => !VISUAL.has(k) && typeof v !== 'function'));
  const list = Object.entries(arrays);
  const head = Buffer.from(JSON.stringify({ core, tags: tags.map((t) => t ?? null), map: { ...plain, maxTerrain: world.maxTerrain }, arrays: Object.fromEntries(list.map(([k, a]) => [k, [a.constructor.name, a.length]])) }));
  const out = Buffer.alloc(list.reduce((s, [, a]) => s + pad(a.byteLength), pad(HEAD + head.length)));
  out.write(version.padEnd(VERSION).slice(0, VERSION), 0, 'latin1');
  out.writeUInt32LE(head.length, VERSION);
  head.copy(out, HEAD);
  let at = pad(HEAD + head.length);
  for (const [, a] of list) { Buffer.from(a.buffer, a.byteOffset, a.byteLength).copy(out, at); at += pad(a.byteLength); }
  return out;
}

/** Map data for createWorld; throws when the pack is of another version or damaged. */
export function unpackMap(buf, version) {
  if (buf.toString('latin1', 0, VERSION) !== version.padEnd(VERSION)) throw new Error('made from other sources');
  const size = buf.readUInt32LE(VERSION), head = JSON.parse(buf.toString('utf8', HEAD, HEAD + size));
  const bytes = buf.byteOffset % 8 ? new Uint8Array(buf) : buf, a = {}; // typed arrays need aligned memory
  let at = pad(HEAD + size);
  for (const [name, [type, length]] of Object.entries(head.arrays)) { a[name] = new TYPES[type](bytes.buffer, bytes.byteOffset + at, length); at += pad(a[name].byteLength); }
  if (at !== buf.length) throw new Error('wrong length');
  const { box } = a, colliders = Array.from(a.shape, (s, i) => {
    const q = i * 6, tag = head.tags[a.tag[i]] ?? undefined;
    if (s === 1) return { t: 'cyl', x: box[q], z: box[q + 1], y0: box[q + 2], y1: box[q + 3], r: box[q + 4], tag };
    const min = [box[q], box[q + 1], box[q + 2]], max = [box[q + 3], box[q + 4], box[q + 5]];
    return s === 0 ? { t: 'box', min, max, tag } : { t: 'ramp', min, max, dir: DIRS[s >> 2], tag };
  });
  const nav = { foot: { ys: a.footYs, bits: a.footBits }, truck: { ys: a.truckYs, bits: a.truckBits } };
  return { ...head.map, heightAt: terrain(head.map.half, head.core, a.near, a.far), colliders, nav };
}

export function writePacks(dir, ids, buildMap) {
  const version = sourcesVersion();
  mkdirSync(dir, { recursive: true });
  for (const id of ids) {
    try { writeFileSync(join(dir, `${id}.bin`), packMap(buildMap(id), version)); } catch (e) { console.warn(`map ${id} is not packed, the server will build it:`, e.message); }
  }
}
/** {load(id): map data from the pack or null, ready(ids): is there a usable pack for each? (only looks at the first bytes)} */
export function openPacks(dir, log = () => {}) {
  let version = null;
  const file = (id) => join(dir, `${id}.bin`);
  return {
    load(id) {
      try { return unpackMap(readFileSync(file(id)), version ??= sourcesVersion()); } catch (e) {
        if (e.code !== 'ENOENT') log(`map pack ${id} not used: ${e.message}`);
        return null;
      }
    },
    ready(ids) {
      const start = Buffer.alloc(VERSION);
      try {
        version ??= sourcesVersion();
        return ids.every((id) => { const f = openSync(file(id)); try { readSync(f, start, 0, VERSION, 0); } finally { closeSync(f); } return start.toString('latin1') === version; });
      } catch { return false; }
    },
  };
}
