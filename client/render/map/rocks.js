// Living rock (props of type 'crag' that are not hedges): a box collider dressed as strata with ledges, cracks and broken corners,
// a cap of snow or moss, and the rubble at its foot. Up to 2.3 m above the ground the face stays within 0.25 m of the collider.
import { rng } from '../../../shared/rng.js';
import { lin, mix, shade } from './mesh.js';
import { FAR, MEDIUM } from './chunks.js';

const SNOW = 0xf4f8ff, clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Points around a box of half sizes X, Z, counter-clockwise from above, with cut corners: [x, z, outward x, outward z, corner?]. */
function outline(X, Z, cell, r) {
  const out = [], cut = Math.min(0.75, X * 0.45, Z * 0.45), D = Math.SQRT1_2;
  const side = (ax, az, bx, bz, nx, nz) => {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / cell)), c = [cut * (0.5 + r() * 0.5) / L, 1 - cut * (0.5 + r() * 0.5) / L];
    for (let i = 0; i <= n; i++) {
      const t = c[0] + (c[1] - c[0]) * clamp((i + (i && i < n ? (r() - 0.5) * 0.6 : 0)) / n, 0, 1), end = i === 0 ? -1 : i === n ? 1 : 0;
      out.push([ax + (bx - ax) * t, az + (bz - az) * t, end ? (nx + (end > 0 ? nz : -nz)) * D : nx, end ? (nz + (end > 0 ? -nx : nx)) * D : nz, !!end]);
    }
  };
  side(-X, Z, X, Z, 0, 1); side(X, Z, X, -Z, 1, 0); side(X, -Z, -X, -Z, 0, -1); side(-X, -Z, -X, Z, -1, 0);
  return out;
}

/** Walls of a cave: something covers the middle or one of the sides. */
const indoors = (p, ctx) => {
  if (!ctx.roofed || p.y > ctx.heightAt(p.x, p.z) + 1.5) return false;
  const c = Math.cos(p.ry), s = Math.sin(p.ry), X = p.sx / 2 + 0.9, Z = p.sz / 2 + 0.9, at = (x, z) => ctx.roofed(p.x + x * c + z * s, p.z + z * c - x * s);
  return at(0, 0) || at(X, 0) + at(-X, 0) + at(0, Z) + at(0, -Z) > 0;
};

export function crag(m, p, ctx) {
  const r = rng(p.seed + 1), base = p.c ?? 0x858993, X = p.sx / 2, Z = p.sz / 2, H = p.sy, small = Math.min(X, Z), snow = ctx.city && !indoors(p, ctx);
  const ground = ctx.heightAt ? ctx.heightAt(p.x, p.z) - p.y : 0.6, K = clamp(small / 1.2, 0.25, 1);
  m.anchor = [p.x, p.z]; m.cls = MEDIUM; m.rockTile = 3.4; m.covered = indoors(p, ctx);
  const P = outline(X, Z, small < 1 ? 1.1 : 1.45 * clamp(Math.max(X, Z) / 4.5, 1, 1.7), r), n = P.length;
  // Strata: borders lean one way, the top stays level
  const S = Math.max(1, Math.round(H / ((0.85 + r() * 0.5) * clamp(H / 3.6, 1, 2.3)))), Y = [0];
  for (let k = 1; k < S; k++) Y.push(H * (k + (r() - 0.5) * 0.5) / S);
  Y.push(H);
  const dip = r() * 6.283, dx = Math.cos(dip) / (X + Z), dz = Math.sin(dip) / (X + Z), lean = Math.min(0.7, H * 0.13, H / S * 0.45) * 2 * K;
  const yAt = (y, q) => (y <= 0 || y >= H ? y : y + (q[0] * dx + q[1] * dz) * lean * Math.sin(Math.PI * y / H));
  // Pillars: neighbouring columns belong together, stand forward or back and break off at different heights; between them runs a crack
  const pillar = []; { let id = -1, left = 0; for (const q of P) { if (--left <= 0 || q[4] && r() < 0.6) { left = 1 + Math.floor(r() * 3); pillar.push(id = { d: r(), drop: r() ** 2, tone: 0.86 + r() * 0.28, seed: r() * 6.283 }); } else pillar.push(id); } }
  const crack = P.map((q, i) => (pillar[i] !== pillar[(i + n - 1) % n] ? 0.45 + r() * 0.55 : r() * 0.15)); // 1 = deep
  const rows = [], tones = [];
  let steps, next = P.map(() => 0);
  for (let k = 0; k < S; k++) {
    const mid = (Y[k] + Y[k + 1]) / 2 - ground, high = clamp((mid - 1.6) / 1.4, 0, 1), top = k === S - 1;
    steps = next; next = P.map((q, i) => (top ? 0 : (pillar[i].drop - 0.35 + (r() - 0.5) * 0.35) * Math.min(0.6, H / S * 0.3) * K));
    const o = (r() - 0.5) * (0.2 + 0.4 * high) * K, tone = (0.82 + r() * 0.36) * 1.45, warm = r() * 0.12;
    const inset = P.map((q, i) => clamp(o * (0.5 + 0.5 * Math.sin(pillar[i].seed + k * 2.1)) + (0.06 - pillar[i].d * (0.26 + 0.6 * high) - crack[i] * (0.12 + 0.3 * high) + (r() - 0.5) * 0.1) * K, -0.24 - 0.75 * high, 0.16 + 0.12 * high));
    for (const e of [0, 1]) {
      const y = e ? Y[k + 1] : Y[k];
      rows.push(P.map((q, i) => { const d = inset[i] + (e ? -0.05 : 0.04) * K - (top && e ? 0.16 * K : 0), h = yAt(y, q) + (e ? next[i] : steps[i]) - (e ? 0.05 + (top ? 0.1 + (0.15 + 0.5 * high) * pillar[i].drop : 0) : -0.05) * K; return [q[0] + q[2] * d, k || e ? h : 0, q[1] + q[3] * d]; }));
      tones.push(P.map((q, i) => mix(shade(base, tone * (0.7 + 0.3 * clamp((y - ground + 0.3) / 1.4, 0, 1)) * (1 - crack[i] * 0.42) * pillar[i].tone * (0.92 + r() * 0.16)), 0x9a7a58, warm)));
    }
  }
  // The broken upper edge and the top
  const deep = P.map((q, i) => (0.3 + 0.4 * pillar[i].d * clamp((H - ground - 2.3) / 2, 0, 1)) * K);
  const ring = (t, y, wob) => P.map((q, i) => [q[0] * (1 - t) - q[2] * deep[i], y + r() * wob, q[1] * (1 - t) - q[3] * deep[i]]);
  rows.push(ring(0, H - 0.02, 0.05)); tones.push(P.map(() => shade(base, 1.45 + r() * 0.2)));
  const quads = (mat, A, B, ca, cb, normals) => {
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; m.poly(mat, [A[i], A[j], B[j], B[i]], null, [ca[i], ca[j], cb[j], cb[i]], normals && [normals[0][i], normals[0][j], normals[1][j], normals[1][i]]); }
  };
  for (let k = 0; k < rows.length - 1; k++) quads('cliffRock', rows[k], rows[k + 1], tones[k], tones[k + 1]);
  const fan = (mat, A, c, col) => { for (let i = 0; i < n; i++) m.poly(mat, [A[i], A[(i + 1) % n], c], null, col); };
  const last = rows[rows.length - 1];
  if (!snow || small < 0.5) { const inner = ring(0.5, H, 0.1), t = shade(base, 1.5), T = P.map(() => t); quads('cliffRock', last, inner, T, T); fan('cliffRock', inner, [0, H + 0.05, 0], t); }
  else {
    // Snow lies on it like a cushion and hangs over the edge here and there
    const hang = P.map(() => r()), up = [0, 1, 0], N0 = P.map((q) => [q[2] * 0.75, 0.66, q[3] * 0.75]), N1 = P.map((q) => [q[2] * 0.3, 0.95, q[3] * 0.3]), N2 = P.map(() => up);
    const A = P.map((q, i) => { const d = 0.1 * K - deep[i] + hang[i] * 0.2 * K; return [q[0] + q[2] * d, H - (0.1 + hang[i] * hang[i] * 0.45 + pillar[i].drop * 0.3) * K, q[1] + q[3] * d]; });
    const B = P.map((q, i) => { const d = -deep[i] - 0.05 * K; return [q[0] + q[2] * d, H + 0.07 * K, q[1] + q[3] * d]; }), C = ring(0.4, H + 0.09 * K, 0.06), w = lin(SNOW), W = P.map(() => w), cool = P.map(() => mix(SNOW, 0xb8cbe6, 0.45));
    quads('plain', A, B, cool, W, [N0, N1]); quads('plain', B, C, W, W, [N1, N2]);
    for (let i = 0; i < n; i++) m.poly('plain', [C[i], C[(i + 1) % n], [0, H + 0.13 * K, 0]], null, w, [up, up, up]);
  }
  if (p.under) m.poly('cliffRock', [[-X, 0, -Z], [X, 0, -Z], [X, 0, Z], [-X, 0, Z]], null, shade(base, 0.8));
  // What is left of it in the distance: a block with a bevelled top
  m.cls = FAR;
  const I = 0.12, b = Math.min(0.7, H * 0.2, small * 0.4), t = shade(base, 1.35), cap = snow ? lin(SNOW) : t, x = X - I, z = Z - I, lo = [[-x, z], [x, z], [x, -z], [-x, -z]];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = lo[i], [bx, bz] = lo[(i + 1) % 4], s = (v) => v - Math.sign(v) * b;
    m.poly('cliffRock', [[ax, 0, az], [bx, 0, bz], [bx, H - b * 0.6, bz], [ax, H - b * 0.6, az]], null, t);
    m.poly(snow ? 'plain' : 'cliffRock', [[ax, H - b * 0.6, az], [bx, H - b * 0.6, bz], [s(bx), H, s(bz)], [s(ax), H, s(az)]], null, cap);
  }
  m.poly(snow ? 'plain' : 'cliffRock', lo.map(([a, c]) => [a - Math.sign(a) * b, H, c - Math.sign(c) * b]), null, cap);
  m.cls = m.anchor = null; m.rockTile = undefined; m.covered = false;
}

/** Stones without a collider: rubble at the foot of the rocks, a few boulders on the edge of high ones. Same fields as the prop 'rock'. */
export function rubble(map) {
  const out = [], solid = map.props.filter((p) => p.type === 'crag' && !p.soft);
  for (const p of solid) {
    const r = rng(p.seed + 77), X = p.sx / 2, Z = p.sz / 2, L = (X + Z) * 4, top = p.y + p.sy, c = mix(p.c ?? 0x858993, 0xffffff, 0.12);
    if (Math.min(X, Z) < 0.8) continue;
    const at = (q, d) => { const s = q * L; return s < p.sx ? [-X + s, Z + d] : s < p.sx + p.sz ? [X + d, Z - (s - p.sx)] : s < 2 * p.sx + p.sz ? [X - (s - p.sx - p.sz), -Z - d] : [-X - d, -Z + (s - 2 * p.sx - p.sz)]; };
    const n = Math.round(L * 0.55);
    for (let i = 0; i < n; i++) {
      const s = r() * r(), size = 0.1 + s * 0.42, [x, z] = at(r(), 0.02 + r() * r() * 1.3), wx = p.x + x, wz = p.z + z;
      if (Math.abs(wx) > map.half - 1 || Math.abs(wz) > map.half - 1) continue;
      const y = map.heightAt(wx, wz);
      if (y > top - 0.3 || y < p.y + 0.02) continue;
      out.push({ x: wx, y: y - 0.05, z: wz, ry: r() * 6.283, r: size, h: Math.min(0.42, size * (0.6 + r() * 0.5)), v: i % 3, c });
    }
    if (top - map.heightAt(p.x, p.z) > 3 && Math.min(X, Z) > 1.6) for (let i = 0; i < 3; i++) if (r() < 0.75) {
      const [x, z] = at((Math.floor(r() * 4) + 0.03 + r() * 0.12) / 4, -1.05 - r() * 0.3), size = 0.3 + r() * 0.35;
      out.push({ x: p.x + x, y: top - 0.15, z: p.z + z, ry: r() * 6.283, r: size, h: 0.35 + r() * 0.3, v: i, c });
    }
  }
  return out;
}
