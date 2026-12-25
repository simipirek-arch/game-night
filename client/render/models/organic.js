// Smooth bodies: shapes are blended as a distance field, turned into a mesh once and skinned to the bones they came from.

/** Round cone from a to b. o: {k = blending radius, cut = carve instead of add}. */
export const limb = (bone, a, b, ra, rb = ra, o = {}) => ({ bone, a, b, ra, rb, k: 0.05, ...o });
/** Ellipsoid, turned around X by rx and around Z by rz. */
export const blob = (bone, c, r, o = {}) => ({ bone, c, r: typeof r === 'number' ? [r, r, r] : r, k: 0.06, ...o });

function prepare(p) {
  if (p.c) {
    p.cosX = Math.cos(p.rx ?? 0); p.sinX = Math.sin(p.rx ?? 0); p.cosZ = Math.cos(p.rz ?? 0); p.sinZ = Math.sin(p.rz ?? 0);
    const m = Math.max(...p.r);
    p.lo = p.c.map((v) => v - m); p.hi = p.c.map((v) => v + m);
  } else {
    p.d = p.b.map((v, i) => v - p.a[i]); p.len = Math.hypot(...p.d) || 1e-6; p.d = p.d.map((v) => v / p.len);
    p.slope = Math.max(-0.999, Math.min(0.999, (p.ra - p.rb) / p.len)); p.cos = Math.sqrt(1 - p.slope * p.slope);
    p.lo = p.a.map((v, i) => Math.min(v - p.ra, p.b[i] - p.rb)); p.hi = p.a.map((v, i) => Math.max(v + p.ra, p.b[i] + p.rb));
  }
}

function distance(p, x, y, z) {
  if (p.c) {
    x -= p.c[0]; y -= p.c[1]; z -= p.c[2];
    if (p.rz) { const t = x * p.cosZ + y * p.sinZ; y = y * p.cosZ - x * p.sinZ; x = t; }
    if (p.rx) { const t = y * p.cosX + z * p.sinX; z = z * p.cosX - y * p.sinX; y = t; }
    const [a, b, c] = p.r, k0 = Math.hypot(x / a, y / b, z / c), k1 = Math.hypot(x / (a * a), y / (b * b), z / (c * c));
    return k1 < 1e-6 ? -Math.min(a, b, c) : k0 * (k0 - 1) / k1;
  }
  x -= p.a[0]; y -= p.a[1]; z -= p.a[2];
  const h = x * p.d[0] + y * p.d[1] + z * p.d[2], q = Math.sqrt(Math.max(0, x * x + y * y + z * z - h * h)), k = h * p.cos - q * p.slope;
  if (k <= 0) return Math.hypot(q, h) - p.ra;
  if (k >= p.len * p.cos) return Math.hypot(q, h - p.len) - p.rb;
  return q * p.cos + h * p.slope - p.ra;
}

/**
 * Returns {position, normal, index, ao, skin:[4 bone names' ids], weight, near}: `near` = primitive closest to each vertex.
 * boneId(name) -> index. cell = size of the grid in metres; soft = how far the influence of neighbouring bones reaches.
 */
export function organic(prims, boneId, { cell, soft = cell * 2.2, ao = cell * 6 }) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  prims.forEach((p, i) => { p.order = i; p.id = boneId(p.bone); });
  for (const p of prims) {
    prepare(p);
    if (!p.cut) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p.lo[i]); hi[i] = Math.max(hi[i], p.hi[i]); }
  }
  let active = prims; // only the shapes near the block being worked on
  const field = (x, y, z) => {
    let d = 1e9;
    for (let i = 0; i < active.length; i++) {
      const p = active[i];
      const e = distance(p, x, y, z), k = p.k;
      if (p.cut) { const h = Math.max(k - Math.abs(-e - d), 0) / k; d = Math.max(d, -e) + h * h * k * 0.25; }
      else { const h = Math.max(k - Math.abs(e - d), 0) / k; d = Math.min(d, e) - h * h * k * 0.25; }
    }
    return d;
  };
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / cell) + 5), o = lo.map((v) => v - cell * 2), B = 4;
  const sx = 1, sy = n[0], sz = n[0] * n[1], grid = new Float32Array(sz * n[2]).fill(1);
  const reach = cell * B * 0.87 * 1.4 + cell;
  const margin = Math.max(reach * 2, reach + ao) + Math.max(...prims.map((p) => p.k)), bx1 = Math.ceil(n[0] / B), by1 = Math.ceil(n[1] / B), lists = [], cx = (v) => Math.floor(v / B);
  for (let bz = 0; bz < n[2]; bz += B) for (let by = 0; by < n[1]; by += B) for (let bx = 0; bx < n[0]; bx += B) {
    const mx = o[0] + (bx + B / 2) * cell, my = o[1] + (by + B / 2) * cell, mz = o[2] + (bz + B / 2) * cell;
    active = prims;
    const d = field(mx, my, mz), far = Math.abs(d) > reach;
    if (!far) { active = prims.filter((p) => distance(p, mx, my, mz) < Math.abs(d) + margin); lists[cx(bx) + (cx(by) + cx(bz) * by1) * bx1] = active; }
    for (let z = bz; z < Math.min(bz + B, n[2]); z++) for (let y = by; y < Math.min(by + B, n[1]); y++) for (let x = bx; x < Math.min(bx + B, n[0]); x++) {
      grid[x + y * sy + z * sz] = far ? d : field(o[0] + x * cell, o[1] + y * cell, o[2] + z * cell);
    }
  }
  // Surface nets: one vertex per cell that the surface crosses.
  const position = [], owner = [], index = [], cells = new Int32Array(grid.length).fill(-1);
  const corner = [0, sx, sy, sx + sy, sz, sz + sx, sz + sy, sz + sx + sy];
  const edges = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  for (let z = 0; z < n[2] - 1; z++) for (let y = 0; y < n[1] - 1; y++) for (let x = 0; x < n[0] - 1; x++) {
    const at = x + y * sy + z * sz;
    let mask = 0;
    for (let i = 0; i < 8; i++) if (grid[at + corner[i]] < 0) mask |= 1 << i;
    if (mask === 0 || mask === 255) continue;
    let px = 0, py = 0, pz = 0, count = 0;
    for (const [i, j] of edges) {
      if (((mask >> i) & 1) === ((mask >> j) & 1)) continue;
      const a = grid[at + corner[i]], t = a / (a - grid[at + corner[j]]);
      px += (i & 1) + ((j & 1) - (i & 1)) * t; py += ((i >> 1) & 1) + (((j >> 1) & 1) - ((i >> 1) & 1)) * t; pz += (i >> 2) + ((j >> 2) - (i >> 2)) * t;
      count++;
    }
    cells[at] = position.length / 3; owner.push(lists[cx(x) + (cx(y) + cx(z) * by1) * bx1] ?? prims);
    position.push(o[0] + (x + px / count) * cell, o[1] + (y + py / count) * cell, o[2] + (z + pz / count) * cell);
  }
  const quad = (a, b, c, d, flip) => { if (flip) index.push(a, c, b, a, d, c); else index.push(a, b, c, a, c, d); };
  for (let z = 1; z < n[2] - 1; z++) for (let y = 1; y < n[1] - 1; y++) for (let x = 1; x < n[0] - 1; x++) {
    const at = x + y * sy + z * sz, inside = grid[at] < 0;
    if (inside !== grid[at + sx] < 0) quad(cells[at - sy - sz], cells[at - sz], cells[at], cells[at - sy], !inside);
    if (inside !== grid[at + sy] < 0) quad(cells[at - sx - sz], cells[at - sx], cells[at], cells[at - sz], !inside);
    if (inside !== grid[at + sz] < 0) quad(cells[at - sx - sy], cells[at - sy], cells[at], cells[at - sx], !inside);
  }
  const count = position.length / 3, normal = new Float32Array(count * 3), shade = new Float32Array(count), near = new Uint16Array(count);
  const skin = new Uint8Array(count * 4), weight = new Float32Array(count * 4), e = cell * 0.35;
  for (let v = 0; v < count; v++) {
    active = owner[v];
    let x = position[v * 3], y = position[v * 3 + 1], z = position[v * 3 + 2], nx = 0, ny = 1, nz = 0;
    const f0 = field(x + e, y - e, z - e), f1 = field(x - e, y - e, z + e), f2 = field(x - e, y + e, z - e), f3 = field(x + e, y + e, z + e);
    nx = f0 - f1 - f2 + f3; ny = -f0 - f1 + f2 + f3; nz = -f0 + f1 - f2 + f3;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const off = Math.max(-cell, Math.min(cell, (f0 + f1 + f2 + f3) / 4)); x -= nx * off; y -= ny * off; z -= nz * off;
    position[v * 3] = x; position[v * 3 + 1] = y; position[v * 3 + 2] = z;
    normal[v * 3] = nx; normal[v * 3 + 1] = ny; normal[v * 3 + 2] = nz;
    let dark = 0;
    for (const [h, w] of [[ao * 0.35, 0.45], [ao, 0.4], [ao * 2.2, 0.3]]) dark += w * Math.max(0, 1 - field(x + nx * h, y + ny * h, z + nz * h) / h);
    shade[v] = Math.max(0.25, 1 - dark);
    const byBone = new Map(); let best = 1e9;
    for (let i = 0; i < active.length; i++) {
      if (active[i].cut) continue;
      const d = distance(active[i], x, y, z), id = active[i].id;
      if (d < best) { best = d; near[v] = active[i].order; }
      if (d < (byBone.get(id) ?? 1e9)) byBone.set(id, d);
    }
    const top = [...byBone].sort((a, b) => a[1] - b[1]).slice(0, 4);
    let sum = 0;
    top.forEach(([id, d], i) => { skin[v * 4 + i] = id; sum += weight[v * 4 + i] = Math.exp(-(d - best) / soft * 2); });
    for (let i = 0; i < 4; i++) weight[v * 4 + i] /= sum;
  }
  return { position, normal, index, ao: shade, skin, weight, near };
}
