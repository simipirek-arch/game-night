// Static collision world used by the server and the client. Works on the plain map data from shared/maps.
// Actors are upright cylinders. Colliders sit in a uniform grid; queries stamp them to visit each once.

import { HUNTER } from './defs.js';

const CELL = 8;
const EPS = 1e-4;
const GROUND_EPS = 0.03;

/** Height of a ramp's top surface at (x, z); the point is clamped into the ramp. */
function rampY(c, x, z) {
  const u = c.axis === 0
    ? (x - c.x0) / (c.x1 - c.x0)
    : (z - c.z0) / (c.z1 - c.z0);
  const k = u < 0 ? 0 : u > 1 ? 1 : u;
  return c.y0 + (c.y1 - c.y0) * (c.sign > 0 ? k : 1 - k);
}

function prepare(c) {
  if (c.t === 'cyl') {
    return { t: 1, x: c.x, z: c.z, r: c.r, y0: c.y0, y1: c.y1, x0: c.x - c.r, x1: c.x + c.r, z0: c.z - c.r, z1: c.z + c.r, tag: c.tag, stamp: 0 };
  }
  const o = { t: 0, x0: c.min[0], y0: c.min[1], z0: c.min[2], x1: c.max[0], y1: c.max[1], z1: c.max[2], tag: c.tag, stamp: 0 };
  if (c.t === 'ramp') {
    o.t = 2;
    o.axis = c.dir[0] === 'x' ? 0 : 1;
    o.sign = c.dir[1] === '+' ? 1 : -1;
    // Plane of the top surface: nx*x + ny*y + nz*z = pd, normal pointing up.
    const run = o.axis === 0 ? o.x1 - o.x0 : o.z1 - o.z0;
    const slope = (o.y1 - o.y0) / run * o.sign;
    const len = Math.hypot(1, slope);
    o.nx = o.axis === 0 ? -slope / len : 0;
    o.nz = o.axis === 1 ? -slope / len : 0;
    o.ny = 1 / len;
    o.pd = o.nx * o.x0 + o.nz * o.z0 + o.ny * rampY(o, o.x0, o.z0);
  }
  return o;
}

export function createWorld(map) {
  const { half } = map;
  const heightAt = map.heightAt;
  const cols = map.colliders.map(prepare);

  // Grid over the playable area plus whatever the colliders cover just outside it.
  const ext = half + 24;
  const n = Math.ceil((ext * 2) / CELL);
  const grid = Array.from({ length: n * n }, () => []);
  const cell = (v) => { const i = Math.floor((v + ext) / CELL); return i < 0 ? 0 : i >= n ? n - 1 : i; };
  for (const c of cols) {
    for (let i = cell(c.x0); i <= cell(c.x1); i++) {
      for (let j = cell(c.z0); j <= cell(c.z1); j++) grid[i * n + j].push(c);
    }
  }
  let { maxTerrain } = map; // lets upward rays stop early; packed maps know it
  if (maxTerrain === undefined) {
    maxTerrain = -Infinity;
    for (let x = -half; x <= half; x += 2) for (let z = -half; z <= half; z += 2) maxTerrain = Math.max(maxTerrain, heightAt(x, z));
    maxTerrain += 1;
  }

  let stamp = 0;
  const near = []; // scratch list filled by gather()
  function gather(x, z, r) {
    stamp++;
    near.length = 0;
    const i1 = cell(x + r), j0 = cell(z - r), j1 = cell(z + r);
    for (let i = cell(x - r); i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const list = grid[i * n + j];
        for (let k = 0; k < list.length; k++) {
          const c = list[k];
          if (c.stamp === stamp) continue;
          c.stamp = stamp;
          if (c.x0 <= x + r && c.x1 >= x - r && c.z0 <= z + r && c.z1 >= z - r) near.push(c);
        }
      }
    }
  }

  /** Top of collider c under a disc of radius r at (x, z), or -Infinity when the disc is off it. */
  function topUnder(c, x, z, r) {
    if (c.t === 1) {
      const dx = x - c.x, dz = z - c.z, rr = c.r + r;
      return dx * dx + dz * dz <= rr * rr ? c.y1 : -Infinity;
    }
    const cx = x < c.x0 ? c.x0 : x > c.x1 ? c.x1 : x;
    const cz = z < c.z0 ? c.z0 : z > c.z1 ? c.z1 : z;
    const dx = x - cx, dz = z - cz;
    if (dx * dx + dz * dz > r * r) return -Infinity;
    return c.t === 2 ? rampY(c, cx, cz) : c.y1;
  }

  /** Highest support under a disc, not higher than yMax. Uses `near`. */
  function support(x, z, r, yMax) {
    let best = heightAt(x, z);
    for (let k = 0; k < near.length; k++) {
      const c = near[k];
      if (c.y0 > yMax) continue;
      const top = topUnder(c, x, z, r);
      if (top <= yMax && top > best) best = top;
    }
    return best;
  }

  /** The terrain or a ramp exactly under (x, z), not higher than yMax. Uses `near`. */
  function slopeUnder(x, z, yMax) {
    let best = heightAt(x, z);
    for (let k = 0; k < near.length; k++) {
      const c = near[k];
      if (c.t !== 2 || x < c.x0 || x > c.x1 || z < c.z0 || z > c.z1 || c.y0 > yMax) continue;
      const top = rampY(c, x, z);
      if (top <= yMax && top > best) best = top;
    }
    return best;
  }

  function groundAt(x, z, yMax = Infinity) {
    gather(x, z, 0);
    return support(x, z, 0, yMax + EPS);
  }

  // Result of the last pushOut().
  let px = 0, pz = 0, nx = 0, nz = 0;
  /** Push a disc out of everything solid between y0 and y1. Returns true when something was touched. */
  function pushOut(x, z, r, y0, y1) {
    px = x; pz = z;
    let hit = false;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (let k = 0; k < near.length; k++) {
        const c = near[k];
        if (c.y0 >= y1 - EPS || c.y1 <= y0) continue; // a head that touches a ceiling is not inside it
        let ox, oz; // push vector direction
        let depth;
        if (c.t === 1) {
          ox = px - c.x; oz = pz - c.z;
          const rr = c.r + r, d2 = ox * ox + oz * oz;
          if (d2 >= rr * rr - EPS) continue;
          const d = Math.sqrt(d2);
          if (d > EPS) { ox /= d; oz /= d; } else { ox = 1; oz = 0; }
          depth = rr - d;
        } else {
          const cx = px < c.x0 ? c.x0 : px > c.x1 ? c.x1 : px;
          const cz = pz < c.z0 ? c.z0 : pz > c.z1 ? c.z1 : pz;
          if (c.t === 2 && rampY(c, cx, cz) <= y0) continue;
          ox = px - cx; oz = pz - cz;
          const d2 = ox * ox + oz * oz;
          if (d2 >= r * r - EPS) continue;
          if (d2 > EPS * EPS) {
            const d = Math.sqrt(d2);
            ox /= d; oz /= d; depth = r - d;
          } else {
            // Centre is inside: leave through the nearest side.
            const l = px - c.x0, rgt = c.x1 - px, b = pz - c.z0, f = c.z1 - pz;
            const m = Math.min(l, rgt, b, f);
            ox = 0; oz = 0;
            if (m === l) ox = -1; else if (m === rgt) ox = 1; else if (m === b) oz = -1; else oz = 1;
            depth = m + r;
          }
        }
        px += ox * depth; pz += oz * depth;
        nx = ox; nz = oz;
        hit = moved = true;
      }
      if (!moved) break;
    }
    const lim = half - r;
    if (px > lim) { px = lim; nx = -1; nz = 0; hit = true; } else if (px < -lim) { px = -lim; nx = 1; nz = 0; hit = true; }
    if (pz > lim) { pz = lim; nx = 0; nz = -1; hit = true; } else if (pz < -lim) { pz = -lim; nx = 0; nz = 1; hit = true; }
    return hit;
  }

  /** Lowest ceiling above fromHead that a head at toHead would hit, else Infinity. Uses `near`. */
  function ceilingAt(x, z, r, fromHead, toHead) {
    let low = Infinity;
    for (let k = 0; k < near.length; k++) {
      const c = near[k];
      if (c.y0 < fromHead - EPS || c.y0 >= toHead || c.y0 >= low) continue;
      if (topUnder(c, x, z, r) > -Infinity) low = c.y0;
    }
    return low;
  }

  /**
   * Moves an actor by vel*dt. Mutates pos and vel. Fast moves are cut into substeps shorter than half the radius.
   * Obstacles lower than `step` are climbed; a grounded actor also sticks to the ground going down.
   */
  function moveCapsule(pos, vel, dt, { radius, height, step = 0.55 }) {
    const res = { ground: false, wall: null, ceiling: false };
    const climb = Math.max(step, radius * 0.9); // wide animals must be able to leave a ramp onto a roof
    const dist = Math.max(Math.hypot(vel[0], vel[2]) * dt / (radius * 0.45), Math.abs(vel[1]) * dt / 0.8);
    const steps = Math.min(64, Math.max(1, Math.ceil(dist)));
    const h = dt / steps;
    const foot = radius * 0.6;
    gather(pos[0], pos[2], radius + Math.hypot(vel[0], vel[2]) * dt + 0.1);
    let grounded = vel[1] <= 0 && pos[1] - support(pos[0], pos[2], foot, pos[1] + climb) <= GROUND_EPS;

    for (let s = 0; s < steps; s++) {
      const ox = pos[0], oz = pos[2], oy = pos[1];
      // Horizontal
      if (pushOut(ox + vel[0] * h, oz + vel[2] * h, radius, oy + climb, oy + height)) {
        res.wall = [nx, 0, nz];
        const into = vel[0] * nx + vel[2] * nz;
        if (into < 0) { vel[0] -= into * nx; vel[2] -= into * nz; }
      }
      let floor = support(px, pz, foot, oy + climb);
      // Climbing needs room for the head; without it the ledge is a wall.
      if (floor > oy + EPS && vel[1] <= 0 && ceilingAt(px, pz, radius - 0.02, oy + height, floor + height) < Infinity) {
        const bx = px - ox, bz = pz - oz, bl = Math.hypot(bx, bz);
        if (bl > EPS) {
          res.wall = [-bx / bl, 0, -bz / bl];
          vel[0] = 0; vel[2] = 0;
        }
        px = ox; pz = oz;
        floor = support(px, pz, foot, oy + EPS); // not a bit higher, or a slope would lift the head into the ceiling
      }
      pos[0] = px; pos[2] = pz;

      // Vertical
      let y = oy + vel[1] * h;
      if (vel[1] > 0) {
        const c = ceilingAt(px, pz, radius - 0.02, oy + height, y + height);
        if (c < Infinity) { y = Math.max(oy, c - height); vel[1] = 0; res.ceiling = true; }
        // A rising actor is not caught by ledges, but it can never be under the terrain or sink into a slope it runs up.
        const t = slopeUnder(px, pz, oy + climb);
        if (y < t) y = t;
        grounded = false;
      } else if (y <= floor || (grounded && y - floor <= step)) {
        y = floor;
        vel[1] = 0;
        grounded = true;
      } else {
        grounded = false;
      }
      pos[1] = y;
    }
    res.ground = grounded;
    return res;
  }

  // Result of rayCollider(): entry distance and normal.
  let rt = 0, rnx = 0, rny = 0, rnz = 0;
  /** Ray against one collider; false when it misses, starts inside or is farther than max. */
  function rayCollider(c, ox, oy, oz, dx, dy, dz, max) {
    let t0 = -Infinity, t1 = max, ax = 0, ay = 0, az = 0;
    if (c.t === 1) {
      const fx = ox - c.x, fz = oz - c.z;
      const a = dx * dx + dz * dz, b = fx * dx + fz * dz, q = fx * fx + fz * fz - c.r * c.r;
      if (a < 1e-12) { if (q > 0) return false; } else {
        const disc = b * b - a * q;
        if (disc <= 0) return false;
        const sq = Math.sqrt(disc);
        t0 = (-b - sq) / a; t1 = Math.min(t1, (-b + sq) / a);
        ax = (fx + dx * t0) / c.r; az = (fz + dz * t0) / c.r;
      }
    } else {
      if (Math.abs(dx) < 1e-12) { if (ox < c.x0 || ox > c.x1) return false; } else {
        const i = 1 / dx, a = ((dx > 0 ? c.x0 : c.x1) - ox) * i, b = ((dx > 0 ? c.x1 : c.x0) - ox) * i;
        if (a > t0) { t0 = a; ax = dx > 0 ? -1 : 1; ay = az = 0; }
        if (b < t1) t1 = b;
      }
      if (Math.abs(dz) < 1e-12) { if (oz < c.z0 || oz > c.z1) return false; } else {
        const i = 1 / dz, a = ((dz > 0 ? c.z0 : c.z1) - oz) * i, b = ((dz > 0 ? c.z1 : c.z0) - oz) * i;
        if (a > t0) { t0 = a; az = dz > 0 ? -1 : 1; ax = ay = 0; }
        if (b < t1) t1 = b;
      }
    }
    if (Math.abs(dy) < 1e-12) { if (oy < c.y0 || oy > c.y1) return false; } else {
      const i = 1 / dy, a = ((dy > 0 ? c.y0 : c.y1) - oy) * i, b = ((dy > 0 ? c.y1 : c.y0) - oy) * i;
      if (a > t0) { t0 = a; ay = dy > 0 ? -1 : 1; ax = az = 0; }
      if (b < t1) t1 = b;
    }
    if (c.t === 2) {
      const dn = c.nx * dx + c.ny * dy + c.nz * dz;
      const over = c.nx * ox + c.ny * oy + c.nz * oz - c.pd;
      if (Math.abs(dn) < 1e-12) { if (over > 0) return false; } else {
        const t = -over / dn;
        if (dn < 0) { if (t > t0) { t0 = t; ax = c.nx; ay = c.ny; az = c.nz; } } else if (t < t1) t1 = t;
      }
    }
    if (t0 > t1 || t0 < 0) return false;
    rt = t0; rnx = ax; rny = ay; rnz = az;
    return true;
  }

  /** Distance to the terrain along the ray, or Infinity. */
  function rayTerrain(ox, oy, oz, dx, dy, dz, max) {
    let prev = 0;
    if (oy < heightAt(ox, oz) - 0.05) return Infinity; // started below ground
    for (let t = 0; t < max;) {
      // Bigger steps while the ray is far above the ground.
      const y = oy + dy * t;
      if (dy >= 0 && y > maxTerrain) return Infinity;
      t = Math.min(max, t + Math.min(4, Math.max(0.5, (y - heightAt(ox + dx * t, oz + dz * t)) * 0.5)));
      if (oy + dy * t < heightAt(ox + dx * t, oz + dz * t)) {
        let a = prev, b = t;
        for (let i = 0; i < 10; i++) {
          const m = (a + b) / 2;
          if (oy + dy * m < heightAt(ox + dx * m, oz + dz * m)) b = m; else a = m;
        }
        return a;
      }
      prev = t;
    }
    return Infinity;
  }

  function raycast(o, d, maxDist) {
    const ox = o[0], oy = o[1], oz = o[2], dx = d[0], dy = d[1], dz = d[2];
    let best = maxDist, col = null, bx = 0, by = 0, bz = 0;
    stamp++;
    // Walk the grid cells along the ray (2D DDA).
    let i = Math.floor((ox + ext) / CELL), j = Math.floor((oz + ext) / CELL);
    const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
    const ti = dx !== 0 ? CELL / Math.abs(dx) : Infinity, tj = dz !== 0 ? CELL / Math.abs(dz) : Infinity;
    let mi = dx !== 0 ? ((i + (dx > 0 ? 1 : 0)) * CELL - ext - ox) / dx : Infinity;
    let mj = dz !== 0 ? ((j + (dz > 0 ? 1 : 0)) * CELL - ext - oz) / dz : Infinity;
    for (let t = 0; t <= best;) {
      if (i >= 0 && j >= 0 && i < n && j < n) {
        const list = grid[i * n + j];
        for (let k = 0; k < list.length; k++) {
          const c = list[k];
          if (c.stamp === stamp) continue;
          c.stamp = stamp;
          if (rayCollider(c, ox, oy, oz, dx, dy, dz, best)) { best = rt; col = c; bx = rnx; by = rny; bz = rnz; }
        }
      } else if ((i < 0 && si < 0) || (i >= n && si > 0) || (j < 0 && sj < 0) || (j >= n && sj > 0)) break;
      if (mi < mj) { t = mi; mi += ti; i += si; } else { t = mj; mj += tj; j += sj; }
    }
    const g = rayTerrain(ox, oy, oz, dx, dy, dz, best);
    if (g < best) {
      const x = ox + dx * g, z = oz + dz * g, e = 0.25;
      const gx = (heightAt(x - e, z) - heightAt(x + e, z)) / (2 * e), gz = (heightAt(x, z - e) - heightAt(x, z + e)) / (2 * e);
      const l = Math.hypot(gx, 1, gz);
      return { dist: g, point: [x, oy + dy * g, z], normal: [gx / l, 1 / l, gz / l], tag: 'ground' };
    }
    if (!col) return null;
    return { dist: best, point: [ox + dx * best, oy + dy * best, oz + dz * best], normal: [bx, by, bz], tag: col.tag };
  }

  const dir = [0, 0, 0];
  function blocked(a, b) {
    dir[0] = b[0] - a[0]; dir[1] = b[1] - a[1]; dir[2] = b[2] - a[2];
    const l = Math.hypot(dir[0], dir[1], dir[2]);
    if (l < 0.01) return false;
    dir[0] /= l; dir[1] /= l; dir[2] /= l;
    return raycast(a, dir, l - 0.01) !== null;
  }

  function collideCircle(x, z, r, y0, y1) {
    gather(x, z, r);
    const hit = pushOut(x, z, r, y0, y1);
    return [px - x, pz - z, hit];
  }

  return { map, maxTerrain, groundAt, moveCapsule, raycast, blocked, collideCircle };
}

/** Entry distance of a ray into an upright cylinder, or Infinity. Starting inside counts as 0. */
function rayUpright(o, d, x, z, y0, y1, r) {
  const fx = o[0] - x, fz = o[2] - z;
  const a = d[0] * d[0] + d[2] * d[2], b = fx * d[0] + fz * d[2], q = fx * fx + fz * fz - r * r;
  let t0 = 0, t1 = Infinity;
  if (a < 1e-12) { if (q > 0) return Infinity; } else {
    const disc = b * b - a * q;
    if (disc <= 0) return Infinity;
    const s = Math.sqrt(disc);
    t0 = Math.max(0, (-b - s) / a); t1 = (-b + s) / a;
  }
  if (Math.abs(d[1]) < 1e-12) { if (o[1] < y0 || o[1] > y1) return Infinity; } else {
    const u = (y0 - o[1]) / d[1], v = (y1 - o[1]) / d[1];
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
  }
  return t0 <= t1 ? t0 : Infinity;
}

function raySphere(o, d, x, y, z, r) {
  const fx = o[0] - x, fy = o[1] - y, fz = o[2] - z;
  const b = fx * d[0] + fy * d[1] + fz * d[2], q = fx * fx + fy * fy + fz * fz - r * r;
  const disc = b * b - q;
  if (disc <= 0) return Infinity;
  const s = Math.sqrt(disc);
  return -b + s < 0 ? Infinity : Math.max(0, -b - s);
}

/**
 * Ray against an actor. pos = [x, y, z, yaw] at the feet, spec = HUNTER or ANIMALS[...].
 * Hunter: the head is the top 0.3 m. Animal: two overlapping cylinders along its body and a head sphere in front.
 */
export function rayActor(o, d, pos, spec, crouch) {
  const [x, y, z] = pos;
  let body, head;
  if (spec === HUNTER) {
    const h = crouch ? spec.crouchHeight : spec.height;
    body = rayUpright(o, d, x, z, y, y + h - 0.3, spec.radius);
    head = rayUpright(o, d, x, z, y + h - 0.3, y + h, 0.26);
  } else {
    const yaw = pos[3] || 0, fx = -Math.sin(yaw), fz = -Math.cos(yaw), k = spec.radius * 0.5;
    body = Math.min(
      rayUpright(o, d, x + fx * k, z + fz * k, y, y + spec.height, spec.radius * 0.85),
      rayUpright(o, d, x - fx * k, z - fz * k, y, y + spec.height, spec.radius * 0.85),
    );
    const f = spec.radius * 1.3;
    head = raySphere(o, d, x + fx * f, y + spec.eye, z + fz * f, Math.max(0.2, spec.radius * 0.45));
  }
  if (body === Infinity && head === Infinity) return null;
  // The head wins when both are hit within its own depth, so shots through the muzzle still count.
  return head <= body + 0.15 ? { dist: head, part: 'head' } : { dist: body, part: 'body' };
}
