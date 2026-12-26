// Thin floors of the landmarks (sand, paving, water, ice). A box would end in a ruler-straight edge, so their outline is ragged:
// it creeps up to a metre out over the ground, takes its colour there and is lined with stones. No colliders are involved.
import { rng } from '../../../shared/rng.js';
import { lin, mix, shade } from './mesh.js';
import { PALETTES } from './props-maps.js';

const UP = [0, 1, 0], blueish = (c) => (c & 255) > ((c >> 16) & 255) + 28 && (c & 255) > ((c >> 8) & 255); // mint green is a carpet, not water
const GROUND = { city: 0xe9eef8, mountains: 0xeaf1fa, jungle: 0x6b6a3c };

/** Water among them. */
export const isPond = (p) => p.type === 'box' && p.mat === 'plain' && isPlate(p) && blueish(p.c);

/** True when the box is such a floor. */
export const isPlate = (p) => p.sy < 0.05 && p.sx > 2.5 && p.sz > 2.5 && (p.mat === 'plain' || p.mat === 'stone' || p.mat === 'moss' || p.mat === 'concrete');

export function plate(m, p, ctx) {
  const water = p.mat === 'plain' && blueish(p.c), ice = water && (ctx.city || (p.c >> 16) > 0x90), H = (x, z) => ctx.heightAt(p.x + x, p.z + z) - p.y, r = rng((Math.round(p.x * 7 + p.z * 31 + p.sx * 3) >>> 0) + 5);
  const lum = ((p.c >> 16) & 255) - (p.c & 255), sand = p.mat === 'plain' && !water && lum > 45, pool = water && !ice && Math.max(p.sx, p.sz) < 12 && p.y - ctx.heightAt(p.x, p.z) > 0.035;
  const inner = p.y - ctx.heightAt(p.x, p.z) > 0.012;
  const mat = water ? (ice ? 'ice' : 'pond') : sand ? 'plain' : p.mat === 'plain' ? 'concrete' : p.mat, W = p.sx / 2, D = p.sz / 2, y = p.sy + (p.sx % 1) * 0.008; // crossing floors must not flicker
  if ((!water && !sand && p.mat === 'plain' && ctx.roofed(p.x, p.z)) || p.y - ctx.heightAt(p.x, p.z) > 0.2) { m.box(mat, 0, 0, 0, p.sx, y, p.sz, shade(p.c, 0.8)); return; }
  const gt = ctx.groundType(p.x + W + 1.5, p.z), soil = PALETTES[ctx.id]?.[gt] ?? GROUND[ctx.id] ?? 0x8a8060;
  const reach = pool ? 0 : ice ? 0.7 : water ? 1.3 : sand ? 1.7 : p.mat === 'moss' ? 1.1 : 0.55, ph = [r() * 6, r() * 6, r() * 6];

  // Outline, clockwise seen from above
  const line = [], step = 0.75, sides = [[-W, -D, 0, 1, p.sz], [-W, D, 1, 0, p.sx], [W, D, 0, -1, p.sz], [W, -D, -1, 0, p.sx]];
  let along = 0;
  for (const [x0, z0, dx, dz, len] of sides) {
    const n = Math.max(3, Math.round(len / step));
    for (let i = 0; i < n; i++) {
      const t = (i / n) * len, s = along + t, x = x0 + dx * t, z = z0 + dz * t, nx = i ? -dz : (-dz + (dx ? 0 : 0)), nz = i ? dx : dx;
      const wave = 0.5 + 0.28 * Math.sin(s * 0.55 + ph[0]) + 0.16 * Math.sin(s * 1.37 + ph[1]) + (r() - 0.5) * 0.3, corner = Math.min(1, Math.min(t, len - t) / 1.6);
      let o = reach * Math.max(0, wave) * (0.25 + 0.75 * corner) + 0.02;
      const ex = x + nx * (o + 0.25), ez = z + nz * (o + 0.25);
      if (!water && !sand && ctx.roofed(p.x + ex, p.z + ez)) o = 0.02;
      line.push([x + nx * o, z + nz * o, x, z, o]);
    }
    along += len;
  }
  const edge = water ? (ice ? mix(p.c, 0xffffff, 0.75) : pool || inner ? lin(p.c) : mix(p.c, soil, 0.5)) : mix(p.c, soil, 0.72), body = water ? lin(p.c) : sand ? lin(p.c) : p.mat === 'plain' ? shade(p.c, 0.8) : lin(p.c);
  const deep = water ? (ice ? mix(p.c, 0x7fb4d8, 0.45) : shade(p.c, 0.52)) : body, rings = [[1, edge], [0.93, body], [0.62, water ? deep : body], [0.3, deep]], uv = (q) => [(q[0] + p.x) / 2.4, (q[2] + p.z) / 2.4];
  const at = (l, k, c) => {
    const x = l[0] * k, z = l[1] * k, tone = k === 1 || pool ? 1 : 0.94 + 0.12 * (0.5 + 0.5 * Math.sin(x * 0.7 + ph[1]) * Math.cos(z * 0.6 + ph[2]));
    return [[x, k === 1 ? Math.max(-0.05, Math.min(y, H(x, z) + 0.006)) : y, z], c.map((v) => v * tone)];
  };
  const N = line.length, put = (...v) => m.poly(mat, v.map((q) => q[0]), v.map((q) => uv(q[0])), v.map((q) => q[1]), v.map(() => UP));
  for (let i = 0; i < N; i++) {
    const a = line[i], b = line[(i + 1) % N];
    for (let k = 0; k < rings.length - 1; k++) put(at(a, rings[k][0], rings[k][1]), at(b, rings[k][0], rings[k][1]), at(b, rings[k + 1][0], rings[k + 1][1]), at(a, rings[k + 1][0], rings[k + 1][1]));
    put(at(a, 0.3, deep), at(b, 0.3, deep), at([0, 0], 0, deep));
  }

  if (ice) { // scratches of skates and the lines of a rink
    const flat = (x, z, w, d, c) => m.poly('plain', [[x - w, y + 0.007, z - d], [x - w, y + 0.007, z + d], [x + w, y + 0.007, z + d], [x + w, y + 0.007, z - d]], null, lin(c), [UP, UP, UP, UP]);
    if (W > 8 && D > 6) {
      flat(0, 0, 0.09, D, 0xc8505a); for (const s of [-1, 1]) flat(s * W * 0.36, 0, 0.09, D, 0x4a78c0);
      for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2, b = ((i + 1) / 28) * Math.PI * 2, P = (t, k) => [Math.cos(t) * k, y + 0.008, Math.sin(t) * k]; m.poly('plain', [P(a, 2.6), P(b, 2.6), P(b, 2.48), P(a, 2.48)], null, lin(0x4a78c0), [UP, UP, UP, UP]); }
    }
    for (let i = 0; i < W * D * 0.5; i++) {
      const x = (r() - 0.5) * W * 1.7, z = (r() - 0.5) * D * 1.7, a = r() * 6.28, bend = (r() - 0.5) * 0.8, l = 0.8 + r() * 2.2; let px = x, pz = z, t = a;
      for (let k = 0; k < 4; k++) { const c = Math.cos(t), s = Math.sin(t), qx = Math.max(-W, Math.min(W, px + c * l / 4)), qz = Math.max(-D, Math.min(D, pz + s * l / 4)), w = 0.012; m.poly('plain', [[px + s * w, y + 0.006, pz - c * w], [px - s * w, y + 0.006, pz + c * w], [qx - s * w, y + 0.006, qz + c * w], [qx + s * w, y + 0.006, qz - c * w]], null, lin(0xf2f9ff), [UP, UP, UP, UP]); px = qx; pz = qz; t += bend / 4; }
    }
    return;
  }
  if (pool || ctx.city || (water && inner)) return;
  // Stones pressed into the edge: a loose row along water, a few along paving
  for (let i = 0; i < N; i++) {
    const l = line[i]; if (r() > (water ? 0.8 : sand ? 0.1 : 0.3) || l[4] < 0.04) continue;
    const s = (water ? 0.16 : 0.1) + r() * (water ? 0.2 : 0.12), k = 1 + 0.12 / Math.hypot(l[0], l[1]), x = l[0] * k + (r() - 0.5) * 0.3, z = l[1] * k + (r() - 0.5) * 0.3;
    if (!ctx.roofed(p.x + x, p.z + z) && !ctx.ponds.some((q) => q !== p && Math.abs(p.x + x - q.x) < q.sx / 2 + 0.3 && Math.abs(p.z + z - q.z) < q.sz / 2 + 0.3)) m.ball('stone', x, H(x, z) + s * 0.12, z, s, [0x9b9484, 0x857f74, 0xada696][Math.floor(r() * 3)], 0.5, 5);
  }
}
