// Small things on the ground around the player: flowers, mushrooms, twigs, leaves, stones, shells, litter and tracks.
// Without colliders; made per patch like the grass (createGrass in instances.js), drawn with the material of the leaves.
import { lin, mix, shade } from './mesh.js';

const WHITE = 0xf4f8ff, UP = [0, 1, 0], PI2 = 6.283;
const tube = (m, a, b, r0, r1, seg, c, c2) => m.tube('leaf', a, b, r0, r1, seg, c, { caps: false, color2: c2 ?? c });
const flat = (m, pts, c) => m.poly('leaf', pts, null, lin(c), pts.map(() => UP));
const disc = (m, x, y, z, r, n, c, c2 = c, tilt = 0) => { for (let i = 0; i < n; i++) { const a = (i / n) * PI2, b = ((i + 1) / n) * PI2, P = (t) => [x + Math.cos(t) * r, y + Math.cos(t) * tilt * r, z - Math.sin(t) * r]; m.poly('leaf', [P(a), P(b), [x, y + 0.01, z]], null, [lin(c), lin(c), lin(c2)], [UP, UP, UP]); } };

const seenFar = (f) => Object.assign(f, { far: true });
const flower = (heads, centre, stem, h) => seenFar((m, r) => {
  for (let i = 0; i < 9; i++) {
    const a = r() * PI2, d = r() * 0.42, x = Math.cos(a) * d, z = Math.sin(a) * d, H = h * (0.6 + r() * 0.6), lx = (r() - 0.5) * 0.12, lz = (r() - 0.5) * 0.12, c = heads[i % heads.length], q = 0.045 + r() * 0.03;
    tube(m, [x, 0, z], [x + lx, H, z + lz], 0.008, 0.006, 3, stem);
    for (let k = 0; k < 5; k++) { const b = (k / 5) * PI2 + i, w = 0.62, P = (t, e) => [x + lx + Math.cos(t) * q * e, H + 0.012 * e, z + lz - Math.sin(t) * q * e]; m.poly('leaf', [P(b, 0.2), P(b - w, 1.1), P(b, 1.7), P(b + w, 1.1)], null, [shade(c, 0.7), lin(c), lin(c), lin(c)], [UP, UP, UP, UP]); }
    disc(m, x + lx, H + 0.014, z + lz, q * 0.5, 5, centre);
    if (i % 2) flat(m, [[x, 0.03, z], [x + 0.07, 0.07, z + 0.02], [x + 0.14, 0.05, z], [x + 0.07, 0.07, z - 0.03]], stem);
  }
});
const mushrooms = (cap, dots) => (m, r) => {
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3 + r(), d = i ? 0.1 + r() * 0.16 : 0, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.07 + r() * 0.12, q = 0.05 + r() * 0.05;
    tube(m, [x, 0, z], [x, h, z], q * 0.36, q * 0.28, 5, 0xe9dfc8);
    for (const [r0, r1, y0, y1] of [[1, 0.72, 0, 0.42], [0.72, 0, 0.42, 0.66]]) for (let k = 0; k < 7; k++) { const P = (t, R, y) => [x + Math.cos(t) * q * R, h + q * y, z - Math.sin(t) * q * R], t0 = (k / 7) * PI2, t1 = ((k + 1) / 7) * PI2, c = lin(cap), N = (t) => [Math.cos(t) * 0.6, 0.8, -Math.sin(t) * 0.6]; m.poly('leaf', r1 ? [P(t0, r0, y0), P(t1, r0, y0), P(t1, r1, y1), P(t0, r1, y1)] : [P(t0, r0, y0), P(t1, r0, y0), [x, h + q * y1, z]], null, c, r1 ? [N(t0), N(t1), N(t1), N(t0)] : [N(t0), N(t1), UP]); }
    if (dots) for (let k = 0; k < 4; k++) { const t = k * 1.6 + i, R = 0.55; disc(m, x + Math.cos(t) * q * R, h + q * 0.55, z - Math.sin(t) * q * R, q * 0.13, 4, dots); }
  }
};
const leaves = (colours, n = 20, size = 0.075) => seenFar((m, r) => {
  for (let i = 0; i < n; i++) { // two halves folded along the midrib, pointed at the tip, narrow at the stalk
    const a = r() * PI2, d = Math.sqrt(r()) * 0.95, x = Math.cos(a) * d, z = Math.sin(a) * d, y = 0.045 + r() * 0.05 * (1.2 - d), s = size * (0.7 + r() * 0.7), q = r() * PI2, c = Math.cos(q), n_ = Math.sin(q), fold = s * (0.15 + r() * 0.35), curl = s * r() * 0.5, w = 0.55 + r() * 0.25;
    const P = (l, e, h) => [x + (c * l - n_ * e) * s, y + h, z + (n_ * l + c * e) * s], A = shade(colours[i % colours.length], 0.8 + r() * 0.35), B = shade(A, 0.62), stalk = P(-1.25, 0, 0), tip = P(1.35, 0, curl);
    for (const e of [-w, w]) { const p = [stalk, P(-0.15, e, fold), P(0.55, e * 0.72, fold * 0.8 + curl * 0.4), tip]; m.poly('leaf', e < 0 ? p.reverse() : p, null, e < 0 ? [A, A, A, B] : [B, A, A, A], [UP, UP, UP, UP]); }
  }
});
const twigs = (c, k = 1) => (m, r) => { for (let i = 0; i < 4; i++) { const a = r() * PI2, x = (r() - 0.5) * 0.7, z = (r() - 0.5) * 0.7, L = (0.25 + r() * 0.45) * k, dx = Math.cos(a), dz = Math.sin(a), e = [x + dx * L, 0.05 + r() * 0.05, z + dz * L]; tube(m, [x, 0.055, z], e, 0.017 * k, 0.009 * k, 4, c, mix(c, WHITE, 0.2)); tube(m, [x + dx * L * 0.5, 0.06, z + dz * L * 0.5], [x + dx * L * 0.7 + dz * 0.14 * k, 0.09, z + dz * L * 0.7 - dx * 0.14 * k], 0.01 * k, 0.005 * k, 3, c); } };
const pebbles = (colours, k = 1) => (m, r) => { for (let i = 0; i < 7; i++) { const a = r() * PI2, d = Math.sqrt(r()) * 0.6; m.ball('leaf', Math.cos(a) * d, 0.045, Math.sin(a) * d, (0.025 + r() * r() * 0.09) * k, shade(colours[i % colours.length], 0.8 + r() * 0.35), 0.6, 5); } };
const shells = (m, r) => {
  for (let i = 0; i < 5; i++) { // scallops
    const a = r() * PI2, d = r() * 0.7, x = Math.cos(a) * d, z = Math.sin(a) * d, q = 0.035 + r() * 0.045, b = r() * PI2, c = [0xf6e6d2, 0xf0b9a0, 0xe9d3e6, 0xfffaf0][i % 4];
    for (let k = 0; k < 6; k++) { const P = (t, y) => [x + Math.cos(b + t) * q, y, z - Math.sin(b + t) * q], t = -1.1 + k * 0.37; m.poly('leaf', [[x - Math.cos(b) * q * 0.5, 0.07, z + Math.sin(b) * q * 0.5], P(t, 0.055 + (k % 2) * 0.012), P(t + 0.37, 0.055 + ((k + 1) % 2) * 0.012)], null, [shade(c, 0.7), lin(c), lin(c)], [UP, UP, UP]); }
  }
};
const starfish = (m, r) => { const c = 0xe2683a, q = 0.13 + r() * 0.03; for (let k = 0; k < 5; k++) { const a = k * PI2 / 5, P = (t, e, y) => [Math.cos(t) * q * e, y, -Math.sin(t) * q * e]; m.poly('leaf', [[0, 0.085, 0], P(a - 0.62, 0.42, 0.06), P(a, 1, 0.052), P(a + 0.62, 0.42, 0.06)], null, [mix(c, WHITE, 0.25), shade(c, 0.85), lin(c), shade(c, 0.85)], [UP, UP, UP, UP]); } };
const litter = (m, r) => {
  flat(m, [[-0.3, 0.055, -0.1], [-0.27, 0.06, 0.12], [0.02, 0.052, 0.1], [0, 0.07, -0.13]], 0xdedace); flat(m, [[-0.24, 0.07, -0.05], [-0.23, 0.072, 0.02], [-0.06, 0.068, 0.01], [-0.06, 0.075, -0.06]], 0x6b6f76); // a page of the newspaper
  tube(m, [0.3, 0.075, 0.2], [0.42, 0.075, 0.26], 0.033, 0.033, 7, 0xc8372d, 0xd9dde2); disc(m, 0.1, 0.055, 0.38, 0.03, 6, 0xd9a93a); // a can and a cap
  m.ball('leaf', -0.12, 0.075, 0.42, 0.045, 0xf0ece0, 0.8, 5); tube(m, [0.44, 0.06, -0.3], [0.49, 0.06, -0.23], 0.008, 0.008, 4, 0xf2f0e8, 0xe0963a);
  for (let i = 0; i < 3; i++) flat(m, [[-0.4 + i * 0.05, 0.055, -0.4], [-0.38 + i * 0.05, 0.057, -0.34], [-0.34 + i * 0.05, 0.055, -0.33], [-0.35 + i * 0.05, 0.057, -0.4]], [0xe8b03a, 0xa8421c, 0x6a7a3a][i]);
};
/** Tracks: a row of prints of a duck, a hare or a dog, pressed a little darker into the ground. */
const tracks = (kind, c) => (m) => {
  for (let i = 0; i < 6; i++) {
    const z = -1.5 + i * 0.56, x = (i % 2 ? 1 : -1) * (kind === 'duck' ? 0.07 : 0.11) + Math.sin(i * 0.7) * 0.08, y = 0.062;
    if (kind === 'duck') for (const a of [-0.55, 0, 0.55]) { const s = Math.sin(a), k = Math.cos(a); flat(m, [[x, y, z + 0.05], [x + s * 0.13 + k * 0.022, y, z - k * 0.13 - s * 0.022], [x + s * 0.13 - k * 0.022, y, z - k * 0.13 + s * 0.022]], c); }
    else if (kind === 'hare') { for (const s of [-0.06, 0.06]) flat(m, [[s - 0.025, y, z], [s - 0.02, y, z + 0.15], [s + 0.02, y, z + 0.15], [s + 0.025, y, z]], c); disc(m, 0, y, z + 0.24, 0.025, 5, c); disc(m, 0.01, y, z + 0.33, 0.025, 5, c); }
    else { disc(m, x, y, z, 0.045, 6, c); for (const a of [-0.8, -0.27, 0.27, 0.8]) disc(m, x + Math.sin(a) * 0.075, y, z - Math.cos(a) * 0.075, 0.018, 5, c); }
  }
};
const lumps = (m, r) => { for (let i = 0; i < 4; i++) { const a = r() * PI2, d = r() * 0.6, q = 0.05 + r() * 0.12; m.ball('leaf', Math.cos(a) * d, 0.04, Math.sin(a) * d, q, mix(0xd6e2f4, WHITE, r()), 0.55, 6); } };
const sprout = (m, r) => { for (let i = 0; i < 6; i++) { const a = i * 1.047 + r() * 0.5, L = 0.2 + r() * 0.16, dx = Math.cos(a), dz = Math.sin(a), h = 0.12 + r() * 0.12; m.poly('leaf', [[0, 0.03, 0], [dx * L * 0.5 - dz * 0.06, h, dz * L * 0.5 + dx * 0.06], [dx * L, h * 0.7, dz * L], [dx * L * 0.5 + dz * 0.06, h, dz * L * 0.5 - dx * 0.06]], null, [shade(0x3b7a34, 0.7), lin(0x5f9c3e), lin(0x9ccc58), lin(0x5f9c3e)], [UP, UP, UP, UP]); } };
const orchid = (m, r) => { sprout(m, r); for (let i = 0; i < 4; i++) { const a = r() * PI2, x = Math.cos(a) * 0.08, z = Math.sin(a) * 0.08, h = 0.25 + r() * 0.25; tube(m, [0, 0, 0], [x, h, z], 0.01, 0.007, 3, 0x4d7a32); for (let k = 0; k < 5; k++) { const b = k * PI2 / 5; m.poly('leaf', [[x, h, z], [x + Math.cos(b - 0.4) * 0.06, h + 0.05, z - Math.sin(b - 0.4) * 0.06], [x + Math.cos(b) * 0.1, h + 0.03, z - Math.sin(b) * 0.1], [x + Math.cos(b + 0.4) * 0.06, h + 0.05, z - Math.sin(b + 0.4) * 0.06]], null, [lin(0xf6e05a), lin(0xe0408a), lin(0xf08ac0), lin(0xe0408a)], [UP, UP, UP, UP]); } } };

const AUTUMN = [0xb8622a, 0xc9982f, 0x9a4420, 0xa97a2a, 0x7a5226], JUNGLE = [0x8a6a34, 0x6f7a34, 0xa8843c, 0x5c4a28], GREY = [0x9a968c, 0x7d7a74, 0xb5ada0, 0x8a7c6c];

/** Layers for createGrass: [build, density per m2, grows(x, z), scale]. lods(build) makes the geometries. */
export function groundCover(map, snowy, lods) {
  const at = (x, z) => map.groundType(x, z), is = (...t) => (x, z) => t.includes(at(x, z)), wl = map.waterLevel ?? -99, h = map.heightAt;
  // Clouds of places, so that things come in groups; n shifts them against each other
  const some = (n, k, more = 1) => (x, z) => Math.sin(x * 0.17 * more + n * 1.7 + Math.sin(z * 0.11 * more + n) * 1.9) + Math.sin(z * 0.19 * more + n * 2.3 + Math.sin(x * 0.07 * more) * 1.6) > k;
  const and = (...f) => (x, z) => f.every((q) => q(x, z)), dry = (x, z) => h(x, z) > wl + 0.08, shore = (a, b) => (x, z) => { const y = h(x, z) - wl; return y > a && y < b; };
  const nearSoil = (x, z) => at(x, z) === 'dirt', L = [];
  const add = (build, density, grows, scale = [0.7, 1.3], tint = [1, 1, 1]) => L.push({ lods: lods(build, build.far ? 2 : 1), density, grows, scale, tint });
  if (snowy) {
    const snow = is('snow');
    add(lumps, 0.09, and(snow, some(1, 0.2)), [0.7, 1.9]); add(pebbles(GREY), 0.05, is('stone', 'dirt'), [0.7, 1.4]);
    add(twigs(0x5a4636), 0.05, and(snow, some(2, 0.7)), [0.7, 1.5]);
    add(tracks('duck', 0x9fb4d6), 0.012, and(snow, some(3, 0.4)), [1, 1.5]); add(tracks('hare', 0x9fb4d6), 0.01, and(snow, some(4, 0.3)), [1, 1.4]);
    if (map.id === 'city') { add(litter, 0.045, and(is('asphalt', 'stone', 'dirt'), some(5, 0.3)), [0.9, 1.3]); add(leaves([0x7a5a3a, 0x9a7244, 0x5e4a34], 14, 0.06), 0.03, and(is('stone', 'asphalt'), some(6, 0.6)), [0.7, 1.2]); }
    else add(pebbles([0x8d929c, 0x6d727c]), 0.04, and(snow, some(7, 1)), [1.2, 2.6]);
    return L;
  }
  const grass = and(is('grass'), dry);
  if (map.id === 'jungle') {
    add(leaves(JUNGLE), 0.16, is('grass', 'dirt'), [0.8, 1.6]); add(twigs(0x5e4630, 1.4), 0.08, is('grass', 'dirt'), [0.8, 1.7]);
    add(mushrooms(0xc8402a, WHITE), 0.05, and(grass, some(1, 0.5)), [1, 2.4]); add(mushrooms(0x8a5ac0, 0xbdf4ff), 0.03, and(grass, some(2, 0.8)), [1, 2.6]);
    add(sprout, 0.4, and(is('grass'), some(3, -0.2)), [0.9, 2.3]); add(orchid, 0.07, and(grass, some(4, 0.4)), [0.9, 1.7]);
    add(pebbles(GREY, 1.3), 0.12, is('dirt', 'stone', 'sand', 'water'), [0.8, 1.9]); add(tracks('duck', 0x4d3722), 0.012, nearSoil, [1, 1.6]);
    return L;
  }
  const park = map.id === 'dogpark';
  add(flower([0xfdfaf0, 0xfdfaf0, 0xf6d94a], 0xf2b92a, 0x5e7f34, 0.3), park ? 0.13 : 0.16, and(grass, some(1, 0.35)), [0.8, 1.4]);
  add(flower(park ? [0xe0502e, 0xf08a2a] : [0xd8342a, 0xe84a34], 0x2a1a16, 0x5e7f34, 0.42), 0.1, and(grass, some(2, 0.75)), [0.8, 1.4]);
  add(flower([0x6a6fe0, 0x9a5ad0, 0x5a8af0], 0xf4e6b0, 0x5e7f34, 0.36), 0.09, and(grass, some(3, 0.7)), [0.8, 1.4]);
  add(leaves(AUTUMN), park ? 0.3 : 0.06, and(is('grass', 'dirt', 'asphalt', 'stone'), some(4, park ? 0 : 0.6)), [0.7, 1.5]);
  add(twigs(0x6a5038), 0.05, and(is('grass', 'dirt'), some(5, 0.2)), [0.8, 1.5]); add(pebbles(GREY), 0.12, and(is('dirt', 'stone', 'asphalt'), some(6, -0.2)), [0.7, 1.6]);
  add(mushrooms(0xb8743a), 0.03, and(grass, some(7, 0.9)), [1, 2]); add(litter, 0.03, and(is('asphalt', 'stone'), some(8, 0.4)), [0.9, 1.3]);
  if (park) add(tracks('dog', 0x5a4028), 0.016, is('dirt', 'sand'), [1, 1.6]);
  if (!park || wl > -50) {
    const beach = is('sand');
    add(shells, park ? 0.06 : 0.14, and(beach, some(9, -0.1)), [0.8, 1.8]); add(starfish, park ? 0.01 : 0.022, and(beach, shore(-0.1, 1.2)), [0.8, 1.5]);
    add(twigs(0xb9ab98, 2.2), 0.03, and(beach, some(10, 0.3)), [0.9, 1.9]); add(pebbles([0xd8c8a8, 0xa89a88, 0xf0e4cc, 0x8a8078]), 0.14, beach, [0.7, 1.7]);
    if (!park) add(tracks('duck', 0x9a7c4e), 0.014, and(beach, dry), [1, 1.7]);
  }
  return L;
}
