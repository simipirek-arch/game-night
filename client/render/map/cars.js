// Cars and vans (props 'car' and 'van'): rounded bodies lofted along z, glass between painted pillars, lights, bumpers and plates.
// Front at -z. Close by they have every detail, beyond 150 m two boxes stand in for them.
import { rng } from '../../../shared/rng.js';
import { lin, mix, shade } from './mesh.js';
import { FAR, MEDIUM } from './chunks.js';
import { skin } from './props-maps.js';

const SNOW = 0xf4f8ff, DARK = 0x23262b, GLASS = 0x1d2b38;
export const PLATES = ['KVA 0001', 'KAC HNA', '5K4 KVAK', 'LOV EC 13', 'BUM 4242', 'PES 007', 'BEZ BRZD', 'HON 1945', 'MIMO 1', 'KUR 4567', 'UPIR 666', 'NAV RAT'];

/** st = [z, half width, height of the edge, height of the middle]; ring from the right sill over the top to the left one. */
function loft(m, mat, st, sill, belly, c) {
  const ring = ([, w, e, h], z) => [[w * 0.93, sill], [w * 0.995, sill + 0.1], [w, belly], [w * 0.985, e - 0.07], [w * 0.93, e], [w * 0.55, (e + h) / 2 + 0.01], [0, h]].map(([x, y]) => [x, y, z]);
  const R = st.map((s) => ring(s, s[0])).reverse(), n = R[0].length, P = [];
  for (let j = 0; j < n; j++) P.push(R.map((q) => q[j]));
  for (let j = n - 2; j >= 0; j--) P.push(R.map((q) => [-q[j][0], q[j][1], q[j][2]]));
  const lo = shade(c, 0.62), hi = lin(c);
  skin(m, mat, P, (j) => (j === 0 || j === P.length - 1 ? lo : hi));
  for (const [s, f] of [[st[0], 1], [st[st.length - 1], -1]]) { const q = ring(s, s[0]), a = [...q, ...q.slice(0, -1).reverse().map((v) => [-v[0], v[1], v[2]])]; for (let i = 0; i < a.length; i++) { const u = a[i], v = a[(i + 1) % a.length], o = [0, (sill + s[2]) / 2, s[0] - f * 0.05]; m.poly(mat, f > 0 ? [v, u, o] : [u, v, o], null, [hi, hi, shade(c, 0.9)]); } }
}
function wheel(m, x, z, r, w) {
  const s = Math.sign(x), o = x + s * w / 2;
  m.tube('plain', [x - s * w / 2, r, z], [o, r, z], r, r, 14, 0x1b1d20);
  m.tube('metal', [o - s * 0.02, r, z], [o + s * 0.012, r, z], r * 0.66, r * 0.6, 12, 0xb9c0c9);
  for (let i = 0; i < 5; i++) { const a = i * 1.257; m.tube('plain', [o + s * 0.014, r + Math.sin(a) * r * 0.36, z + Math.cos(a) * r * 0.36], [o + s * 0.018, r + Math.sin(a) * r * 0.36, z + Math.cos(a) * r * 0.36], r * 0.13, r * 0.13, 6, 0x2a2d32); }
  m.tube('metal', [o, r, z], [o + s * 0.03, r, z], r * 0.16, r * 0.12, 7, 0xdfe4ea);
}
/** Dark wheel house and a rounded lip around it. */
function arch(m, x, z, r, c) {
  const s = Math.sign(x), P = (a, k, d = 0) => [x + s * d, r + Math.sin(a) * r * k, z + Math.cos(a) * r * k], n = 9;
  for (let i = 0; i < n; i++) {
    const a = -0.25 + (i / n) * 3.64, b = -0.25 + ((i + 1) / n) * 3.64, f = (q) => (s > 0 ? q.reverse() : q);
    m.poly('plain', f([P(a, 0), P(a, 1.24), P(b, 1.24)]), null, lin(0x101114));
    m.poly('carPaint', f([P(a, 1.2, 0.012), P(a, 1.36, 0.035), P(b, 1.36, 0.035), P(b, 1.2, 0.012)]), null, lin(c));
  }
}
function plate(m, ctx, z, y, idx, f) {
  const r = ctx.plates?.[idx % ctx.plates.length]; if (!r) return;
  const w = 0.27, h = 0.075, [u0, v0, u1, v1] = r, x = f * w;
  m.box('plain', 0, y - h - 0.012, z - f * 0.018, w * 2 + 0.05, h * 2 + 0.024, 0.02, DARK, { bottom: true });
  m.poly('sign', [[x, y - h, z], [-x, y - h, z], [-x, y + h, z], [x, y + h, z]].map(([a, b, d]) => [a, b, d + f * 0.004]), [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], lin(0xffffff));
}
const lump = (m, x, y, z, w, h, l) => { m.box('plain', x, y, z, w, h * 0.6, l, SNOW); m.box('plain', x, y + h * 0.6, z, w * 0.86, h * 0.4, l * 0.88, SNOW); };

function car(m, p, ctx) {
  const c = p.c, r = rng((Math.round(p.x * 31 + p.z * 17) >>> 0) + 3), combi = r() < 0.4, snow = ctx.city, dark = shade(c, 0.55), old = r() < 0.3;
  m.anchor = [p.x, p.z]; m.cls = MEDIUM;
  loft(m, 'carPaint', [[-2.06, 0.7, 0.62, 0.66], [-1.98, 0.8, 0.71, 0.76], [-1.7, 0.86, 0.79, 0.85], [-1.0, 0.885, 0.87, 0.93], [-0.2, 0.89, 0.9, 0.94], [0.9, 0.89, 0.91, 0.95], [1.6, 0.875, 0.92, 0.97], [1.95, 0.83, 0.86, 0.92], [2.06, 0.75, 0.76, 0.8]], 0.3, 0.6, c);
  // Cabin: glass all around, a roof on six pillars
  const back = combi ? 1.86 : 1.5, B = [[-1.02, 0.89, 0.74], [back, 0.91, 0.76]], T = [[-0.3, 1.37, 0.58], [combi ? 1.62 : 0.98, 1.39, 0.59]]; // [z, y, half width] at the belt and at the roof
  const [f0, r0] = B, [f1, r1] = T, g = lin(GLASS);
  m.poly('glass', [[f0[2], f0[1], f0[0]], [-f0[2], f0[1], f0[0]], [-f1[2], f1[1], f1[0]], [f1[2], f1[1], f1[0]]], null, g);
  m.poly('glass', [[-r0[2], r0[1], r0[0]], [r0[2], r0[1], r0[0]], [r1[2], r1[1], r1[0]], [-r1[2], r1[1], r1[0]]], null, g);
  for (const s of [1, -1]) {
    const q = [[s * r0[2], r0[1], r0[0]], [s * f0[2], f0[1], f0[0]], [s * f1[2], f1[1], f1[0]], [s * r1[2], r1[1], r1[0]]]; m.poly('glass', s > 0 ? q : q.reverse(), null, g);
    for (const t of [0, 0.44, combi ? 0.74 : 1, 1]) { const a = [s * (f0[2] + (r0[2] - f0[2]) * t + 0.005), f0[1], f0[0] + (r0[0] - f0[0]) * t], b = [s * (f1[2] + (r1[2] - f1[2]) * t + 0.005), f1[1] + 0.01, f1[0] + (r1[0] - f1[0]) * t]; m.tube('carPaint', a, b, t === 0.44 ? 0.032 : 0.042, 0.034, 5, t === 0.44 ? DARK : c, { caps: false }); }
  }
  const Z = [f1[0] - 0.03, f1[0] + 0.14, (f1[0] + r1[0]) / 2, r1[0] - 0.12, r1[0] + 0.05].reverse(), rows = [[1, 0], [0.93, 0.045], [0.6, 0.075], [0, 0.085], [-0.6, 0.075], [-0.93, 0.045], [-1, 0]];
  skin(m, 'carPaint', rows.map(([x, y]) => Z.map((z, i) => [x * 0.615, 1.365 + y * (i === 0 || i === 4 ? 0.3 : 1), z])), () => lin(shade(c, 0.97)));
  m.box('plain', 0, 0.2, 0, 1.5, 0.16, 3.7, 0x16181b, { bottom: true });
  for (const x of [-0.87, 0.87]) for (const z of [-1.3, 1.3]) arch(m, x, z, 0.33, c);
  for (const x of [-0.78, 0.78]) for (const z of [-1.3, 1.3]) wheel(m, x, z, 0.33, 0.2);
  // Bumpers
  for (const f of [-1, 1]) { const col = old ? 0xc9ced6 : DARK; m.box(old ? 'metal' : 'plain', 0, 0.3, f * 2.07, 1.5, 0.17, 0.14, col, { bottom: true }); for (const s of [-1, 1]) m.tube(old ? 'metal' : 'plain', [s * 0.74, 0.385, f * 2.07], [s * 0.88, 0.385, f * 1.76], 0.085, 0.07, 6, col); }
  m.cls = m.anchor = null;
  for (const s of [-1, 1]) {
    m.tube('metal', [s * 0.57, 0.63, -1.98], [s * 0.57, 0.63, -2.075], 0.13, 0.125, 12, 0xdfe4ea); m.tube('glow', [s * 0.57, 0.63, -2.05], [s * 0.57, 0.63, -2.085], 0.1, 0.1, 10, 0xfff0c8); m.box('glow', s * 0.76, 0.55, -1.99, 0.08, 0.1, 0.08, 0xff9a30);
    m.box('glow', s * 0.65, 0.6, 2.045, 0.22, 0.13, 0.04, 0xd8281e); m.box('plain', s * 0.65, 0.74, 2.03, 0.22, 0.05, 0.04, 0xf08a30);
    m.box('carPaint', s * 0.92, 0.94, -0.72, 0.17, 0.12, 0.1, c, { bottom: true }); m.box('glass', s * 0.92, 0.955, -0.665, 0.13, 0.09, 0.01, 0x6a7f92);
    for (const z of [0.0, 0.88]) m.box('metal', s * 0.895, 0.76, z, 0.025, 0.03, 0.17, 0xc9ced6, { bottom: true });
    for (const z of [-0.78, 0.2, 1.02]) m.box('plain', s * 0.888, 0.42, z, 0.006, 0.46, 0.012, dark); // gaps of the doors
    m.box('plain', s * 0.889, 0.5, 0.1, 0.02, 0.05, 1.7, dark);
    m.tube('plain', [s * 0.1, 0.92, -1.0], [s * 0.55, 0.985, -0.86], 0.012, 0.01, 3, 0x15171a, { caps: false }); // wipers
  }
  for (let i = 0; i < 4; i++) m.box('metal', 0, 0.5 + i * 0.055, -2.055, 0.72, 0.025, 0.05, i % 2 ? 0x2a2d32 : 0xc9ced6);
  m.ball('metal', 0, 0.71, -2.0, 0.05, 0xf0c040, 1, 6);
  plate(m, ctx, -2.142, 0.39, Math.floor(r() * 12), -1); plate(m, ctx, 2.142, 0.39, Math.floor(r() * 12), 1);
  if (snow) { lump(m, 0, 1.43, (f1[0] + r1[0]) / 2, 1.1, 0.13, r1[0] - f1[0] - 0.02); lump(m, 0, 0.88, -1.45, 1.35, 0.09, 0.72); if (!combi) lump(m, 0, 0.94, 1.78, 1.3, 0.08, 0.34); }
  else if (r() < 0.35) { for (const z of [0, 0.75]) m.box('metal', 0, 1.46, z, 1.24, 0.03, 0.04, DARK); for (let i = 0; i < 3; i++) m.box(i % 2 ? 'wood' : 'plain', -0.3 + i * 0.3, 1.49, 0.38, 0.28, 0.16 + r() * 0.16, 0.6 + r() * 0.4, [0x8a5a34, 0x3a5a48, 0x9a3a2c][i], { bottom: true }); }
  far(m, p, 1.72, 4.0, 0.9, c, [1.3, 0.48, combi ? 2.5 : 1.9, combi ? 0.5 : 0.3], snow);
}
function far(m, p, w, l, h, c, [cw, ch, cl, cz], snow) {
  m.anchor = [p.x, p.z]; m.cls = FAR;
  m.box('plain', 0, 0.2, 0, w, h - 0.2, l, shade(c, 0.95)); m.box('plain', 0, h, cz, cw, ch * 0.8, cl, 0x35424f); m.box('plain', 0, h + ch * 0.8, cz, cw, ch * 0.2, cl, snow ? SNOW : c);
  m.cls = m.anchor = null;
}

function van(m, p, ctx) {
  const c = p.c, r = rng((Math.round(p.x * 31 + p.z * 17) >>> 0) + 3), snow = ctx.city, stripe = [0xa8382c, 0x2f62a3, 0x2f7d4f, 0xe0a526][Math.floor(r() * 4)];
  m.anchor = [p.x, p.z]; m.cls = MEDIUM;
  const W = 0.92, side = [[2.4, 0.36], [2.42, 1.2], [2.36, 1.93], [2.2, 2.03], [-1.05, 2.05], [-1.3, 1.98], [-1.86, 1.2], [-2.34, 1.02], [-2.44, 0.82], [-2.42, 0.36]]; // profile, from the rear sill over the roof to the front
  for (const s of [1, -1]) { const q = side.map(([z, y]) => [s * (W - Math.max(0, y - 1.1) * 0.09), y, z]), mid = [s * W * 0.99, 1.0, 0]; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; m.poly('carPaint', s > 0 ? [b, a, mid] : [a, b, mid], null, [lin(c), lin(c), lin(c)]); } }
  for (let i = 0; i < side.length - 1; i++) { const [z0, y0] = side[i], [z1, y1] = side[i + 1], x = (y) => W - Math.max(0, y - 1.1) * 0.09; m.poly(i === 5 ? 'glass' : 'carPaint', [[-x(y0), y0, z0], [x(y0), y0, z0], [x(y1), y1, z1], [-x(y1), y1, z1]], null, i === 5 ? lin(GLASS) : lin(c)); }
  for (const s of [-1, 1]) {
    const e = s * 0.012, x = (y) => s * (W - Math.max(0, y - 1.1) * 0.09) + e, q = [[-0.35, 1.24], [-1.66, 1.24], [-1.2, 1.84], [-0.35, 1.84]].map(([z, y]) => [x(y), y, z]); m.poly('glass', s > 0 ? q : q.reverse(), null, lin(GLASS));
    m.tube('carPaint', [s * 0.9, 1.2, -1.87], [s * 0.85, 1.98, -1.29], 0.045, 0.04, 5, c, { caps: false });
    m.box('plain', s * 0.922, 0.98, 0.95, 0.012, 0.16, 2.8, stripe); m.box('plain', s * 0.926, 0.44, 0.1, 0.03, 0.1, 3.4, DARK);
  }
  m.box('plain', 0, 0.2, 0, 1.6, 0.2, 4.5, 0x16181b, { bottom: true });
  for (const x of [-0.9, 0.9]) for (const z of [-1.5, 1.5]) arch(m, x, z, 0.37, c);
  for (const x of [-0.8, 0.8]) for (const z of [-1.5, 1.5]) wheel(m, x, z, 0.37, 0.22);
  for (const f of [-1, 1]) m.box('plain', 0, 0.3, f * 2.45, 1.82, 0.2, 0.14, DARK, { bottom: true });
  m.cls = m.anchor = null;
  for (const s of [-1, 1]) {
    m.box('glow', s * 0.68, 0.68, -2.42, 0.28, 0.2, 0.08, 0xfff0c8); m.box('glow', s * 0.86, 0.62, -2.4, 0.08, 0.2, 0.1, 0xff9a30); m.box('glow', s * 0.83, 0.75, 2.41, 0.13, 0.42, 0.04, 0xd8281e);
    m.box('plain', s * 1.0, 1.26, -1.6, 0.14, 0.28, 0.08, DARK, { bottom: true }); m.box('metal', s * 0.94, 1.02, -0.45, 0.02, 0.035, 0.2, 0xc9ced6, { bottom: true });
    for (const z of [-0.28, 0.75]) m.box('plain', s * 0.918, 0.46, z, 0.008, 1.5, 0.014, shade(c, 0.5));
    m.box('glass', s * 0.42, 1.3, 2.415, 0.62, 0.5, 0.02, GLASS); m.box('metal', s * 0.1, 1.05, 2.43, 0.04, 0.16, 0.03, 0xc9ced6);
  }
  for (let i = 0; i < 4; i++) m.box('metal', 0, 0.6 + i * 0.07, -2.44, 0.86, 0.03, 0.05, i % 2 ? 0x2a2d32 : 0xc9ced6);
  m.box('plain', 0, 0.46, 2.41, 0.014, 1.5, 0.02, shade(c, 0.5));
  plate(m, ctx, -2.53, 0.4, Math.floor(r() * 12), -1); plate(m, ctx, 2.53, 0.4, Math.floor(r() * 12), 1);
  if (snow) lump(m, 0, 2.03, 0.55, 1.62, 0.15, 3.2);
  else { for (const s of [-1, 1]) m.box('metal', s * 0.68, 2.05, 0.6, 0.04, 0.09, 2.8, DARK); for (const z of [-0.4, 0.6, 1.6]) m.box('metal', 0, 2.12, z, 1.4, 0.03, 0.05, DARK); if (r() < 0.6) { m.tube('wood', [-0.3, 2.2, -0.6], [-0.3, 2.2, 2.0], 0.06, 0.06, 6, 0xb98a52); m.tube('wood', [-0.14, 2.2, -0.5], [-0.14, 2.2, 1.9], 0.05, 0.05, 6, 0xa87a48); m.box('plain', 0.3, 2.15, 0.7, 0.7, 0.22, 1.1, 0x4a5d3a); } }
  m.anchor = [p.x, p.z]; m.cls = FAR; m.box('plain', 0, 0.25, 0.4, 1.8, 1.75, 4.0, c, snow ? { top: ['plain', SNOW] } : {}); m.box('plain', 0, 0.25, -2.0, 1.75, 0.8, 0.85, mix(c, 0x35424f, 0.3)); m.cls = m.anchor = null;
}
export const CAR_PROPS = { car, van };
