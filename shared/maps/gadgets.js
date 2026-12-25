// Where the things from GADGETS in shared/defs.js stand on each map: [x, z, y], a zipline [x, z, y of the upper post, x, z, y of the lower one].
// The places were chosen by a seeded search and by hand; test/gadgets.test.js checks them against the ground, the roads and the colliders.
import { GADGETS } from '../defs.js';
import { PLACES as OUTER } from './places.js';

const PLACES = {
  city: {
    barrel: [[-32.15, -7.36, 0], [5.84, -68.48, 0], [-54.51, 38.19, 0], [67.44, 5.6, 0], [23.12, -8.76, 0], [-4.22, 66.22, 0], [-57.78, -69.82, 0], [-32.49, -4.78, 0], [3.27, -68.07, 0], [-54.55, 35.59, 0]],
    crate: [[-69.67, -15.7, 0], [66.94, -33.69, 0], [-50.51, 69.07, 0], [40.48, 68.16, 0], [72.8, 36.17, 0], [-15.7, -24.81, 0], [41.37, -72.54, 0]],
    trap: [[-70.59, 11.58, 0], [66.57, 63.56, 0], [21.3, -49.39, 0], [67.1, -56.68, 0], [-45.69, -31.91, 0]],
    trampoline: [[-24.98, 40.03, 0]],
    stand: [[-1.49, -2.99, 0], [28.36, 30.39, 0]],
    feeder: [[5.68, -32.64, 0], [-34.94, -52.81, 0]],
    zipline: [[13, 33, 9.05, -3, -40, 0], [-42, -39, 7.05, -74, 10, 0]],
  },
  jungle: {
    barrel: [[43.66, 24.4, 0.4], [-21.9, -20.57, 0.4], [-16.48, 59.93, 0.88], [-64.85, 9.96, 0.9], [8.29, -52.62, 0.76], [62.78, -34.82, 0.42], [-32.62, -72.77, 1.41], [44.87, 22.1, 0.4], [-21.95, -17.97, 0.4], [-18.56, 61.49, 0.79]],
    crate: [[-50.9, 57.99, 2.27], [-62, -37.96, 0.63], [35.71, -71.41, 2.68], [54.52, -3.06, 0.26], [35.21, 71.68, 1.18], [-2.04, 30.6, 0.34], [-16.33, -43.9, 0.62]],
    trap: [[53.17, 50.79, 0.77], [-48.35, -11.7, 0.51], [9.52, 72.82, 4.99], [64.08, -71.09, 1.03], [-6.04, -73.6, 4.49]],
    stand: [[0.68, -1.67, 0.4], [18.39, 42.26, 0.44]],
    feeder: [[29.58, -18.07, 2.45], [-20.15, 19.13, 0.41]],
    zipline: [[-16, -13, 9, 62, 17, 0.4], [40, -67, 5.2, -38, -52, 0.4]],
  },
  mountains: {
    barrel: [[27.23, 41.63, 2.06], [-37.58, 40.38, 2.19], [-19.91, -54.09, 26.65], [53.92, -18.15, 16.92], [-69.05, -32.29, 18.1], [56.43, -65.87, 29.36], [-79.65, 67.49, 2.21], [28.19, 39.21, 2.33], [-39.71, 38.89, 2.09], [-19, -51.66, 26.05]],
    crate: [[-4.38, 68.59, 1.47], [56.05, 67.07, 2.05], [-7.16, -24.06, 17.65], [36.39, -38.05, 22.02], [-74.33, 21.69, 3], [1.54, -72.68, 30], [68.53, 30.64, 2.29]],
    trap: [[-47.49, 72.06, 2.03], [-71.58, -71.67, 30.11], [-13.41, 4.01, 6.11], [24.19, 69.06, 2.56], [-66.04, -7.62, 12.8]],
    stand: [[11.65, 1.2, 10.69], [-41.63, 0.61, 8.07]],
    feeder: [[-7.06, 31.67, 2.02], [37.58, 15.61, 3.88]],
    zipline: [[64, -41, 25.81, 46, 37, 2], [-67, -11, 12.99, -43, 62, 2.01]],
  },
  dogpark: {
    barrel: [[50.6, 5.06, 0.61], [-15.99, -47.13, 1.25], [37.19, -52.81, 0.61], [46.67, 53.81, 0.61], [-52.6, -24.03, 0.6], [-50.13, 63.31, 1], [3.29, 70.89, 1.09], [51.71, 2.71, 0.6], [-16.79, -44.66, 1.49], [36.61, -50.27, 0.6]],
    crate: [[-69.26, 9.41, 1.62], [-28.81, -72.79, 0.68], [15.97, -72.12, 0.66], [-71.01, 51.73, 1.31], [71.87, -18.42, 3.52], [23.52, 24.09, 1.23], [72.26, 71.11, 5.13]],
    trap: [[68.82, 33.85, 1.06], [-54.43, -52.83, 0.63], [-56.79, 28.67, 0.6], [65.39, -71.83, 1.01], [28.74, 71.16, 3.24]],
    trampoline: [[-18.53, 52.09, 0.96], [20.53, -0.61, 0.6], [-10.13, -9.88, 0.6]],
    stand: [[0.47, 19.95, 0.6], [8.98, -34.59, 0.5]],
    feeder: [[-37.48, 4.82, 0.6], [16.82, 45.84, 0.5]],
    zipline: [[-5, 1, 9.6, 59, 55, 0.6]],
  },
  bay: {
    barrel: [[10.93, 26.62, 1.4], [-16.34, -19.36, 2.8], [-4.41, -72.04, 3.82], [-78.66, -9.55, 4.48], [-59.26, 31.45, 1.4], [81.71, -31.61, 4.54], [-55.17, -72.47, 2.56], [9.65, 28.88, 1.4], [-18.03, -21.34, 2.62], [-2.01, -73.05, 3.9]],
    crate: [[50.89, 2.87, 2.09], [8.99, -44.56, 1.45], [-51.55, -24.73, 4.95], [-75.91, -54.23, 4.09], [-61.83, 57.08, 4.2], [50.04, -68.27, 1.41], [4.44, -19.42, 1.64]],
    trap: [[81.12, 10.53, 6], [23.3, -71.4, 2.85], [-13.36, -43.4, 1.35], [72.68, -80.41, 6.02], [-34.69, -78.61, 3.48]],
    trampoline: [[-32.21, 39.46, 0.53], [-19.01, 62.9, 0.36]],
    stand: [[17.22, -5.52, 1.4], [-49.67, 6.11, 1.12]],
    feeder: [[-10.57, 8.32, 2.85], [37.35, -28.96, 1.4]],
    zipline: [[-79, 64, 4.61, -56, -16, 1.4]],
  },
};
const POST = 0.13;

/** [{i, type, p: [x, y, z], yaw, r?, to? (other end of a zipline)}] in an order both sides agree on. */
export function gadgetsOf(id, heightAt) {
  const list = [];
  for (const [type, spots] of [...Object.entries(PLACES[id] ?? {}), ...Object.entries(OUTER[id]?.gadgets ?? {})]) {
    for (const [x, z, y = heightAt(x, z), x2, z2, y2] of spots) {
      const e = { i: list.length, type, p: [x, y, z], yaw: (list.length * 2.399) % (Math.PI * 2) };
      if (type === 'zipline') { const h = GADGETS.zipline.height; e.p[1] += h; e.to = [x2, y2 + h, z2]; e.yaw = Math.atan2(x - x2, z - z2); }
      list.push(e);
    }
  }
  return list;
}

/** Colliders of the things that never move: posts, stands and feeders. Barrels and crates come and go, so they are not in the world. */
export function gadgetColliders(list) {
  const out = [];
  for (const { type, p, to } of list) {
    if (type === 'zipline') for (const [x, y, z] of [p, to]) out.push({ t: 'cyl', x, z, y0: y - GADGETS.zipline.height - 0.3, y1: y + 0.15, r: POST, tag: 'wood' });
    else if (type === 'stand' || type === 'feeder') out.push({ t: 'cyl', x: p[0], z: p[2], y0: p[1] - 0.3, y1: p[1] + GADGETS[type].h, r: GADGETS[type].r, tag: 'wood' });
  }
  return out;
}

/** Entry distance of a ray into an upright cylinder at p, at most `limit`, else Infinity. o may be inside. */
export function rayGadget(o, d, g, limit) {
  const { r, h } = GADGETS[g.type], x = o[0] - g.p[0], y = o[1] - g.p[1], z = o[2] - g.p[2];
  const a = d[0] * d[0] + d[2] * d[2], b = x * d[0] + z * d[2], c = x * x + z * z - r * r;
  let t0 = 0, t1 = limit;
  if (a < 1e-9) { if (c > 0) return Infinity; } else {
    const q = b * b - a * c;
    if (q <= 0) return Infinity;
    const s = Math.sqrt(q);
    t0 = Math.max(t0, (-b - s) / a); t1 = Math.min(t1, (-b + s) / a);
  }
  if (Math.abs(d[1]) < 1e-9) { if (y < 0 || y > h) return Infinity; } else {
    const u = -y / d[1], v = (h - y) / d[1];
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
  }
  return t0 <= t1 ? t0 : Infinity;
}
/** Can bullets and blows hit it? */
export const isTarget = (type) => type === 'barrel' || type === 'crate' || type === 'trap';
