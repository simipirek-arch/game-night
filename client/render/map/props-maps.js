// Static props and ground colours of the later maps (mountains, dogpark, bay), drawn into the same merged buckets as props.js.
// Every builder works in the local frame of its prop: front at -Z, origin on the ground. ctx.city = snow lies on everything.
import { rng } from '../../../shared/rng.js';
import { lin, mix, shade } from './mesh.js';
import { crag as rock } from './rocks.js';

/** Colours of the ground types per map, merged into COLORS of ground.js. */
export const PALETTES = {
  mountains: { snow: 0xeaf1fa, dirt: 0xb9bfc9, stone: 0x8d929c, asphalt: 0x62656d, sand: 0xcbb894, grass: 0xc3cad4 },
  dogpark: { grass: 0x86903c, dirt: 0x9a7650, stone: 0xa79c88, sand: 0xcdb27c, asphalt: 0x6d6a68, water: 0x6d7a5a },
  bay: { grass: 0x7f9a48, dirt: 0xa58058, stone: 0x9b9484, sand: 0xe3c88e, asphalt: 0x77736e, water: 0xa99b6c },
};

const SNOW = 0xf4f8ff, IRON = 0x454c56, DARK = 0x2b2e35, PI = Math.PI;
const quad = (m, mat, a, b, c, d, col) => m.poly(mat, [a, b, c, d], null, Array.isArray(col) ? col : lin(col));
/** Quad visible from both sides. */
const sheet = (m, mat, a, b, c, d, col) => { quad(m, mat, a, b, c, d, col); quad(m, mat, d, c, b, a, shade(col, 0.8)); };
/** Rows of points (seen from outside: left to right, rows bottom to top) as one smooth, textured surface. col(j, i) = colour of a corner. */
export function skin(m, mat, P, col, closed = false) {
  const R = P.length, n = P[0].length, at = (j, i) => P[Math.min(R - 1, Math.max(0, j))][closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i))];
  const N = P.map((row, j) => row.map((_, i) => {
    const a = at(j, i - 1), b = at(j, i + 1), c = at(j - 1, i), d = at(j + 1, i), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
    const x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0], l = Math.hypot(x, y, z) || 1;
    return [(x * m.c + z * m.s) / l, y / l, (z * m.c - x * m.s) / l];
  }));
  for (let j = 0; j < R - 1; j++) for (let i = 0; i < (closed ? n : n - 1); i++) {
    const k = (i + 1) % n, q = [[j, i], [j, k], [j + 1, k], [j + 1, i]];
    m.poly(mat, q.map(([a, b]) => P[a][b]), null, q.map(([a, b]) => col(a, b)), q.map(([a, b]) => N[a][b]));
  }
}
const seedOf = (p) => rng((Math.round(p.x * 31 + p.z * 17 + p.y * 7) >>> 0) + 5);
const wheel = (m, x, y, z, r, w, c = 0x24262b) => { m.tube('plain', [x - w / 2, y, z], [x + w / 2, y, z], r, r, 12, c); m.tube('plain', [x + w / 2, y, z], [x - w / 2, y, z], r, r, 12, c); };
const legs = (m, x, z, h, t, c) => { for (const a of [-x, x]) for (const b of [-z, z]) m.box('plain', a, 0, b, t, h, t, c); };

export const MAP_PROPS = {
  crag(m, p, ctx) {
    if (!p.soft) { rock(m, p, ctx); return; }
    // Box with a cracked face: the corners stay on the collider, the rest moves by up to 0.2 m
    const r = rng(p.seed + 1), base = p.c ?? 0x858993, soft = p.soft, cell = soft ? 1.5 : 2.3, amp = soft ? 0.1 : 0.2, X = p.sx / 2 - 0.06, Z = p.sz / 2 - 0.06, H = p.sy - 0.06; // the leaves of foliage.js grow over it
    const nx = Math.max(1, Math.round(p.sx / cell)), nz = Math.max(1, Math.round(p.sz / cell)), ny = Math.max(1, Math.round(H / cell)), top = p.top ?? (ctx.city ? SNOW : 0x9aa35c);
    const face = (n, at) => {
      const P = Array.from({ length: ny + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => at(i / n, j / ny, i === 0 || i === n || j === 0 || j === ny ? 0 : (r() - 0.62) * 2 * amp)));
      const tone = P.map((row, j) => row.map(() => shade(base, (0.78 + 0.22 * (j / ny) + r() * 0.12) * (soft ? 1 : 1.5))));
      skin(m, soft ? 'moss' : 'cliffRock', P, (j, i) => tone[j][i]);
    };
    face(nx, (u, v, d) => [X * (2 * u - 1), H * v, Z + d]); face(nx, (u, v, d) => [X * (1 - 2 * u), H * v, -Z - d]);
    face(nz, (u, v, d) => [X + d, H * v, Z * (1 - 2 * u)]); face(nz, (u, v, d) => [-X - d, H * v, Z * (2 * u - 1)]);
    const T = Array.from({ length: nz + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => [X * (2 * i / nx - 1), H + (i % nx && j % nz ? r() * (soft ? 0.12 : 0.1) : 0), Z * (1 - 2 * j / nz)]));
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) quad(m, soft ? 'moss' : 'cliffRock', T[j][i], T[j][i + 1], T[j + 1][i + 1], T[j + 1][i], soft ? shade(top, 0.93 + r() * 0.1) : shade(base, 1.4));
    if (p.under) quad(m, 'plain', [-X, 0, -Z], [X, 0, -Z], [X, 0, Z], [-X, 0, Z], shade(base, 0.6));
  },
  tileroof(m, p) {
    m.ramp(p.mat || 'roof', 0, 0, 0, p.sx, p.sy, p.sz, p.dir, p.c, { side: ['plaster', p.side] });
    // Eaves board, or a thick rim of snow
    const x = p.dir[0] === 'x', s = p.dir[1] === '+' ? -1 : 1, e = s * ((x ? p.sx : p.sz) / 2), t = p.snow ? 0.2 : 0.12, o = p.snow ? 0.34 : 0.26, c = p.snow ? SNOW : shade(p.c, 0.6);
    m.box('plain', x ? e + s * o / 2 : 0, -t * 0.6, x ? 0 : e + s * o / 2, x ? o : p.sx, t, x ? p.sz : o, c, { bottom: true });
  },
  fence2(m, p, ctx) {
    const dx = p.x1 - p.x, dz = p.z1 - p.z, L = Math.hypot(dx, dz), x = Math.abs(dx) > 0.1, iron = p.style === 'iron', n = Math.max(2, Math.round(L / (iron ? 0.3 : 0.26)));
    for (let i = 0; i <= n; i++) { const t = i / n, w = iron ? 0.035 : 0.14; m.box('plain', dx * t, 0, dz * t, x ? w : 0.045, p.h - (i % 2 ? 0.08 : 0), x ? 0.045 : w, shade(p.c, i % 3 ? 1 : 0.86), ctx.city ? { top: ['plain', SNOW] } : {}); }
    for (const y of [0.3, p.h - 0.35]) m.box('plain', dx / 2, y, dz / 2, x ? L : 0.05, iron ? 0.05 : 0.1, x ? 0.05 : L, shade(p.c, 0.75));
    for (const t of [0, 1]) m.box('plain', dx * t, 0, dz * t, 0.14, p.h + 0.06, 0.14, shade(p.c, 0.8));
  },
  rim(m, p) {
    // Rock wall standing on the edge of the terrain and the land rising behind it
    const H = p.half, turn = { n: 0, w: 1, s: 2, e: 3 }[p.side], r = rng(turn + 31), alps = p.kind === 'alps';
    const C = { alps: [0xb2b8c6, SNOW, 0xe6edf7], park: [0x5b7434, 0x8f9a42, 0x7f8a3a], coast: [0xa2937a, 0x8aa04c, 0x7f9a48] }[p.kind];
    const n = p.ys.length - 1, rows = [-2, 0.18, 0.42, 0.7, 1], P = [];
    m.at(0, 0, 0, turn * PI / 2);
    for (let j = 0; j < rows.length; j++) P.push(p.ys.map((y, i) => { const ends = i === 0 || i === n, x = -H + Math.min(2 * H, i * p.step), h = p.h * (alps ? 0.75 + 0.5 * Math.abs(Math.sin(i * 0.7 + turn)) : 1); return [ends ? x : x + (j ? (r() - 0.5) * 1.3 : 0), y + (j ? rows[j] * h + (j < 4 ? (r() - 0.5) * 0.8 : r()) : -2), -H - (ends ? 0 : j > 1 ? r() * 0.7 + j * 0.12 : 0.02)]; }));
    const back = [0.5, 1].map((t) => P[4].map(([x, y]) => [x * (1 + 34 * t / H), y + (alps ? (13 + 9 * Math.sin(x * 0.09 + turn * 2) + r() * 5) * t ** 0.8 : 1.5 * t + r() * 0.5), -H - 34 * t]));
    const all = [...P, ...back], park = p.kind === 'park', tone = all.map((row, j) => row.map(() => (j < 5 ? shade(C[0], (0.85 + r() * 0.22) * (park ? 1 : 1.45)) : shade(alps || !park ? C[0] : C[2], alps || !park ? 1.45 : 0.9 + r() * 0.12))));
    m.rockTile = 17; // far away; small tiles would show as a pattern
    skin(m, park ? 'plain' : 'cliffRock', all, (j, i) => tone[j][i]);
    m.rockTile = undefined;
  },
  backdrop(m, p) {
    const H = p.half, r = rng(77), alps = p.kind === 'alps';
    if (p.kind === 'town') {
      // Houses and a tram line of a town looking over the edge
      for (let i = 0; i < 64; i++) { const a = (i / 64) * 6.283 + r() * 0.05, d = (H + 26 + r() * 40) * Math.min(1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), 1.4), w = 10 + r() * 12, h = 9 + r() * 15; m.at(Math.cos(a) * d, 0, Math.sin(a) * d, -a + PI / 2); m.box('house', 0, 0, 0, w, h, 10, [0xd9b98c, 0xc88f6c, 0xe0cfa8, 0xb8b59c, 0xcf9f86][Math.floor(r() * 5)], { seed: i % 4 }); m.ramp('roof', 0, h, -2.5, w + 0.6, 4, 5, 'z+', 0xa04e36); m.ramp('roof', 0, h, 2.5, w + 0.6, 4, 5, 'z-', 0xa04e36); }
      return;
    }
    const peak = (x, z, R, h, rock, cap) => {
      const n = 18, rings = [[1, 0], [0.8, 0.2], [0.62, 0.4], [0.44, 0.6], [0.27, 0.78], [0.12, 0.92], [0.01, 1]], ph = r() * 6.283;
      // Ridges run from the top down; between them it falls back
      const ridge = Array.from({ length: n }, (_, i) => 1 + 0.2 * Math.sin((i / n) * 6.283 * 3 + ph) + 0.13 * Math.sin((i / n) * 6.283 * 5 - ph) + (r() - 0.5) * 0.12);
      const P = rings.map(([q, y]) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283, f = R * q * (1 + (ridge[i] - 1) * Math.min(1, 1.6 - q)); return [x + Math.cos(a) * f, -4 + h * Math.min(1, y * (1 + (r() - 0.5) * 0.16)), z - Math.sin(a) * f]; }));
      const tone = P.map((row, j) => row.map((_, i) => mix(shade(rock, 0.85 + r() * 0.25), cap, Math.min(1, Math.max(0, (rings[j][1] - 0.25) * 1.5 + (ridge[i] - 1) * 1.6 + (r() - 0.5) * 0.35)))));
      skin(m, 'plain', P, (j, i) => tone[j][i], true);
    };
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * 6.283 + r() * 0.2, dz = Math.sin(a), d = H + (alps ? 110 + r() * 70 : 100 + r() * 60);
      if (p.kind === 'coast' && dz > 0.1) continue; // open sea in the south
      peak(Math.cos(a) * d, dz * d, alps ? 58 + r() * 30 : 60 + r() * 20, alps ? 75 + r() * 60 - dz * 20 : 18 + r() * 22, alps ? 0x7f8aa0 : 0x7d8c5a, alps ? 0xf2f6ff : 0x93a35f);
    }
    if (p.kind === 'coast') for (const [x, z, R, h] of [[-150, 120, 34, 20], [120, 160, 44, 26]]) peak(x, H + z, R, h, 0x9b8f7c, 0x84955a);
  },
  lampion(m, p) { m.box('plain', 0, 0, 0, 0.5, 0.1, 0.5, IRON); m.box('glow', 0, -0.12, 0, 0.4, 0.12, 0.4, p.c, { bottom: true }); },
  window2(m, p) { quad(m, 'plain', [0.65, -0.1, -0.03], [-0.65, -0.1, -0.03], [-0.65, 1.1, -0.03], [0.65, 1.1, -0.03], 0xf1ebdd); quad(m, 'glow', [0.5, 0, -0.05], [-0.5, 0, -0.05], [-0.5, 1, -0.05], [0.5, 1, -0.05], p.c ?? 0xf0b860); m.box('plain', 0, 0, -0.06, 0.06, 1, 0.03, 0xf1ebdd); for (const s of [-1, 1]) m.box('plain', s * 0.86, -0.05, -0.05, 0.34, 1.1, 0.05, 0x8f3b30); },
  flag(m, p) { m.cyl('plain', 0, 0, 0, 0.07, p.h, 0xd8dde4, 6); m.ball('plain', 0, p.h, 0, 0.12, 0xe0b040); const w = 1.9; for (let i = 0; i < 5; i++) { const z = (t) => Math.sin(t * 5) * 0.16 * t, a = i / 5, b = (i + 1) / 5; sheet(m, 'cloth', [a * w, p.h - 1.3, z(a)], [b * w, p.h - 1.3, z(b)], [b * w, p.h - 0.1, z(b)], [a * w, p.h - 0.1, z(a)], p.c); } },
  table(m, p) { m.box('wood', 0, 0.72, 0, 1.9, 0.07, 0.8, p.c ?? 0xa87a48, { bottom: true }); for (const z of [-0.62, 0.62]) m.box('wood', 0, 0.42, z, 1.9, 0.06, 0.28, p.c ?? 0xa87a48, { bottom: true }); for (const x of [-0.7, 0.7]) { m.box('wood', x, 0, 0, 0.1, 0.72, 0.5, 0x7b5230); m.box('wood', x, 0.36, 0, 0.1, 0.07, 1.4, 0x7b5230, { bottom: true }); } },
  lamp2(m, p, ctx) { m.cyl('plain', 0, 0, 0, 0.14, 0.6, p.c, 8); m.cyl('plain', 0, 0.6, 0, 0.06, 3.6, p.c, 7); m.cyl('glow', 0, 4.2, 0, 0.12, 0.44, 0xffe0a0, 6, 0.22); m.cyl('plain', 0, 4.64, 0, 0.32, 0.22, ctx.city ? SNOW : p.c, 6, 0.03); },

  // Mountains
  pylon(m, p) { m.cyl('metal', 0, 0, 0, 0.44, p.h, 0xb9c0c9, 10, 0.3); m.box('plain', 0, 0, 0, 1.3, 0.9, 1.3, 0x9aa0a8, { top: ['plain', SNOW] }); m.box('plain', 0, p.h - 0.35, 0, 5.8, 0.3, 0.45, 0xc8372d, { top: ['plain', SNOW], bottom: true }); for (const s of [-1, 1]) { m.box('plain', s * 2.4, p.h - 0.05, 0, 0.3, 0.22, 1.5, DARK, { bottom: true }); for (const z of [-0.5, 0, 0.5]) wheel(m, s * 2.4, p.h + 0.05, z, 0.16, 0.1, 0x8b939d); } },
  cable(m, p) { const d = [p.b[0] - p.x, p.b[1] - p.y, p.b[2] - p.z], n = 6, at = (t) => [d[0] * t, d[1] * t - 4 * p.sag * t * (1 - t), d[2] * t]; for (let i = 0; i < n; i++) m.tube('plain', at(i / n), at((i + 1) / n), 0.05, 0.05, 5, DARK, { caps: false }); },
  cabin(m, p) {
    m.box('plain', 0, 0, 0, 1.9, 0.75, 2.1, p.c, { bottom: true }); m.box('plain', 0, 0.75, 0, 1.8, 1.1, 2, 0x35506a); m.box('plain', 0, 1.85, 0, 1.96, 0.3, 2.16, p.c, { top: ['plain', SNOW], bottom: true });
    for (const x of [-0.92, 0.92]) for (const z of [-1.02, 0, 1.02]) m.box('plain', x, 0.7, z, 0.1, 1.2, 0.1, 0xf0f0ea); for (const z of [-1.03, 1.03]) m.box('plain', 0, 0.75, z, 0.1, 1.1, 0.06, 0xf0f0ea);
    m.box('plain', 0, 2.15, 0, 0.1, p.arm + 0.4, 0.14, IRON);
  },
  wheel2(m, p) { for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283, b = ((i + 1) / 20) * 6.283; m.tube('plain', [Math.cos(a) * p.r, 0, Math.sin(a) * p.r], [Math.cos(b) * p.r, 0, Math.sin(b) * p.r], 0.13, 0.13, 6, 0xe0a526, { caps: false }); } for (let i = 0; i < 5; i++) { const a = i * 1.257; m.tube('plain', [0, 0, 0], [Math.cos(a) * p.r, 0, Math.sin(a) * p.r], 0.07, 0.07, 5, 0xe0a526, { caps: false }); } m.cyl('plain', 0, -0.3, 0, 0.3, 0.8, IRON, 8); },
  ratrak(m, p) {
    for (const s of [-1, 1]) { m.box('plain', s * 1.1, 0.12, 0, 0.7, 0.62, 4.1, 0x26282d); for (const z of [-1.5, -0.5, 0.5, 1.5]) wheel(m, s * 1.1, 0.42, z, 0.34, 0.76, 0x7d848d); }
    m.box('metal', 0, 0.6, 0.3, 1.7, 0.7, 3.4, p.c); m.box('plain', 0, 1.3, -0.3, 1.8, 1, 1.5, 0x33485a); m.box('plain', 0, 2.3, -0.3, 1.9, 0.12, 1.6, p.c, { top: ['plain', SNOW], bottom: true });
    m.box('metal', 0, 0.1, -2.2, 2.9, 0.95, 0.12, 0xe0a526); for (const s of [-0.6, 0.6]) m.tube('plain', [s, 0.6, -1.3], [s, 0.5, -2.15], 0.08, 0.08, 6, IRON); for (const s of [-0.6, 0.6]) m.box('glow', s, 2.4, -1.0, 0.24, 0.14, 0.08, 0xfff0c8); m.box('plain', 0, 0.25, 2.2, 2.7, 0.4, 0.3, DARK);
  },
  steeple(m) { m.cyl('roof', 0, 0, 0, 1.55, 1.7, 0x6d7480, 4, 0.05); m.box('plain', 0, -0.1, 0, 2.3, 0.14, 2.3, SNOW, { bottom: true }); },
  crystal(m, p) { const r = seedOf(p), s = p.s; for (let i = 0; i < 6; i++) { const a = i * 1.05 + r(), t = i ? 0.35 + r() * 0.3 : 0.05, h = s * (i ? 0.7 + r() * 0.5 : 1.5), b = [Math.cos(a) * 0.18 * s, 0, Math.sin(a) * 0.18 * s], e = [b[0] + Math.cos(a) * t * h, h * 0.8, b[2] + Math.sin(a) * t * h]; m.tube('glow', b, e, 0.17 * s, 0.13 * s, 5, shade(p.c, 0.45), { caps: false, color2: p.c }); m.tube('glow', e, [e[0] + (e[0] - b[0]) * 0.25, h, e[2] + (e[2] - b[2]) * 0.25], 0.13 * s, 0.005, 5, p.c); } },
  icicle(m, p) { m.tube('plain', [0, -p.h, 0], [0, 0.04, 0], 0.005, p.r, 5, 0xcfe8f8); },
  ropebridge(m, p) {
    const L = p.x1 - p.x, n = Math.round(L / 0.42), w = p.w / 2, r = seedOf(p);
    for (let i = 0; i < n; i++) m.box('wood', (i + 0.5) * L / n, -0.14, 0, L / n - 0.07, 0.13, p.w - r() * 0.16, shade(0xa9794a, 0.8 + r() * 0.3), { bottom: true });
    const rope = (y, sag, z, rad) => { for (let i = 0; i < 12; i++) { const at = (t) => [L * t, y - 4 * sag * t * (1 - t), z]; m.tube('plain', at(i / 12), at((i + 1) / 12), rad, rad, 5, 0xc9b183, { caps: false }); } };
    for (const s of [-1, 1]) { rope(1.35, 0.5, s * (w + 0.12), 0.045); rope(0.75, 0.35, s * (w + 0.1), 0.03); rope(-0.08, 0, s * w, 0.05); for (let i = 1; i < 14; i++) { const t = i / 14; m.tube('plain', [L * t, 1.35 - 2 * t * (1 - t), s * (w + 0.12)], [L * t, -0.08, s * w], 0.018, 0.018, 3, 0xc9b183, { caps: false }); } for (const x of [-0.3, L + 0.3]) m.cyl('wood', x, 0, s * (w + 0.12), 0.12, 1.5, 0x6e4a2b, 7); }
  },
  avalanche(m, p) { const n = Math.round(p.len / 1.5); for (let i = 0; i <= n; i++) { const x = -p.len / 2 + (i * p.len) / n; m.box('plain', x, 0, 0, 0.16, p.h, 0.2, 0xb5452f, { top: ['plain', SNOW] }); if (i % 2 === 0) m.tube('plain', [x, p.h - 0.3, 0.1], [x, 0.4, 1.3], 0.06, 0.06, 5, IRON); } for (let y = 0.1; y < p.h - 0.1; y += 0.36) m.box('plain', 0, y, 0, p.len, 0.33, 0.08, 0x9a5a48, { top: ['plain', SNOW], bottom: true }); },
  piste(m, p) { m.cyl('plain', 0, 0, 0, 0.035, 1.7, 0xe0a526, 5); m.tube('plain', [0, 1.55, 0.02], [0, 1.55, -0.04], 0.2, 0.2, 12, p.c); m.tube('plain', [0, 1.55, -0.04], [0, 1.55, 0.02], 0.2, 0.2, 12, p.c); },
  snowgun(m) { m.box('plain', 0, 0, 0, 1.2, 0.1, 1.3, IRON); m.cyl('plain', 0, 0.1, 0.1, 0.12, 1, IRON, 7); m.tube('metal', [0, 1.35, 0.6], [0, 1.75, -0.7], 0.42, 0.5, 14, 0xe0a526); m.tube('plain', [0, 1.74, -0.66], [0, 1.76, -0.72], 0.42, 0.42, 14, 0x24303c); m.box('plain', 0, 0.4, 0.5, 0.6, 0.6, 0.3, 0x2f62a3); },
  skis(m) { m.box('wood', 0, 1, 0.05, 2.2, 0.08, 0.1, 0x7b5230); for (const x of [-1, 1]) m.box('wood', x, 0, 0.1, 0.1, 1.1, 0.12, 0x7b5230); for (let i = 0; i < 7; i++) m.box('plain', -0.9 + i * 0.3, 0, -0.05 - (i % 2) * 0.04, 0.09, 1.7, 0.03, [0xc8372d, 0x2f62a3, 0xe0a526, 0x2f7d4f][i >> 1]); },
  icehole(m) { m.tube('plain', [0, 0, 0], [0, 0.03, 0], 0.55, 0.5, 14, 0x16323f); m.box('plain', -0.7, 0, 0.3, 0.3, 0.24, 0.3, 0x3b6ea8); m.tube('plain', [1.1, 0.45, 0], [0.1, 1, 0], 0.03, 0.012, 4, 0x6e4a2b); },
  stool(m) { m.box('wood', 0, 0.42, 0, 0.44, 0.06, 0.44, 0xa87a48, { bottom: true }); legs(m, 0.17, 0.17, 0.42, 0.05, 0x7b5230); },
  goal(m) { for (const x of [-1.15, 1.15]) { m.box('plain', x, 0, -0.45, 0.08, 1.2, 0.08, 0xc8372d); m.tube('plain', [x, 1.18, -0.45], [x, 0.05, 0.45], 0.03, 0.03, 4, 0xc8372d); } m.box('plain', 0, 1.18, -0.45, 2.38, 0.08, 0.08, 0xc8372d); for (let i = 0; i < 9; i++) m.tube('plain', [-1.1 + i * 0.275, 1.18, -0.45], [-1.1 + i * 0.275, 0.03, 0.45], 0.012, 0.012, 3, 0xf0f2f5, { caps: false }); for (let i = 1; i < 5; i++) m.box('plain', 0, 1.18 - i * 0.25, -0.45 + i * 0.19, 2.2, 0.02, 0.02, 0xf0f2f5); },

  // Dog park
  dogstatue(m, p) {
    // Same boxes as the colliders, with bevelled edges
    const c = lin(0xe6cfa6), d = lin(p.c), l = lin(0xf6e8cc);
    bevel(m, 'plain', -8.6, 5, -3.6, 8.6, 9, 3.6, c, 0.9); bevel(m, 'plain', -8.2, 4.6, -2.6, 5, 5.02, 2.6, d, 0.5);
    for (const x of [-8, 5.2]) for (const z of [-3.4, 1.2]) { bevel(m, 'plain', x, 0, z, x + 2.8, 5.2, z + 2.2, x < 0 ? c : l, 0.45); bevel(m, 'plain', x - 0.3, 0, z - 0.2, x + 3.7, 0.9, z + 2.4, d, 0.4); for (const t of [0.5, 1.1, 1.7]) m.box('plain', x + 3.66, 0.1, z + t, 0.12, 0.5, 0.08, DARK); }
    bevel(m, 'plain', 6, 9, -2.4, 9.6, 10.9, 2.4, l, 0.5); m.box('plain', 7.8, 9.5, 0, 3.8, 0.7, 5, 0xb02a24); m.tube('plain', [9.5, 9.3, 0], [9.75, 9.3, 0], 0.62, 0.62, 14, 0xf0c040); m.box('plain', 9.8, 9.1, 0, 0.06, 0.24, 0.7, 0x8a5a1c);
    bevel(m, 'plain', 6.6, 10.9, -2.9, 12.4, 14, 2.9, c, 0.9); bevel(m, 'plain', 12, 10.9, -1.6, 15.6, 12.8, 1.6, l, 0.5); m.ball('plain', 15.3, 12.6, 0, 0.62, 0x2b2420, 0.8, 10);
    m.box('plain', 14, 11.25, 0, 3.24, 0.08, 3.24, 0x4a3420); m.box('cloth', 14.7, 10.2, 0.2, 0.9, 1.1, 1.1, 0xd9586a, { bottom: true });
    for (const s of [-1, 1]) { bevel(m, 'plain', 7.4, 10.2, s > 0 ? 2.9 : -3.7, 9.8, 13.8, s > 0 ? 3.7 : -2.9, d, 0.3); m.ball('plain', 12.35, 13, s * 1.35, 0.42, 0x1f1a18, 1, 10); m.ball('glow', 12.66, 13.16, s * 1.25, 0.12, 0xfff4d8, 1, 6); m.box('plain', 12.4, 13.5, s * 1.4, 0.24, 0.16, 1, 0x5a3a20); }
    for (const [x, z, r] of [[-3, 3.62, 1.5], [2.6, -3.62, 1.8], [-5.6, -3.62, 1.1]]) { const f = Math.sign(z), P = Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * 6.283 * f; return [x + Math.cos(a) * r, 7.1 + Math.sin(a) * r * 0.8, z]; }); for (let i = 1; i < 8; i++) m.poly('plain', [P[0], P[i], P[i + 1]], null, d); }
  },
  tailrail(m, p) { for (const s of [-1, 1]) { const z = s * 1.275, a = [0, 0.7, z], b = [p.len, p.h + 0.7, z]; for (const w of [-0.075, 0.075]) sheet(m, 'plain', [0, 0, z + w], [p.len, p.h, z + w], [p.len, p.h + 0.7, z + w], [0, 0.7, z + w], p.c); m.tube('plain', a, b, 0.13, 0.13, 7, shade(p.c, 1.15)); } },
  bowl(m, p) { m.cyl('plain', 0, 0, 0, p.r, 1.1, 0xc8372d, 22, p.r * 0.86); m.tube('plain', [0, 1.1, 0], [0, 1.12, 0], p.r * 0.74, p.r * 0.74, 20, 0x8a1f18); const r = seedOf(p); for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * p.r * 0.62; m.ball('plain', Math.cos(a) * d, 1.12, Math.sin(a) * d, 0.2, i % 2 ? 0x8a5a30 : 0xa8713c, 0.7, 5); } for (let i = 0; i < 6; i++) { const a = i * 1.047; m.box('plain', Math.cos(a) * p.r * 0.93, 0.4, Math.sin(a) * p.r * 0.93, 0.35, 0.35, 0.35, 0xf4ead0); } },
  bone(m, p) { const s = p.s, g = p.glow ? 'glow' : 'plain'; m.tube(g, [-0.95 * s, 0, 0], [0.95 * s, 0, 0], 0.24 * s, 0.24 * s, 9, p.c); for (const x of [-1, 1]) for (const z of [-0.23, 0.23]) m.ball(g, x * 1.03 * s, 0, z * s, 0.33 * s, p.c, 1, 8); },
  bonesign(m) { m.cyl('wood', 0, 0, 0, 0.13, 3.3, 0x7b5230, 7); MAP_PROPS.bone(m2(m, 0, 3.2, 0), { s: 0.9, c: 0xf4ead0 }); m2(m, 0, -3.2, 0); },
  fountain2(m) { m.tube('stone', [0, 0, 0], [0, 0.7, 0], 2.6, 2.6, 24, 0xb9b0a0); m.tube('plain', [0, 0.69, 0], [0, 0.72, 0], 2.25, 2.25, 24, 0x7fb4c4); m.cyl('stone', 0, 0.7, 0, 0.5, 0.9, 0xb9b0a0, 10, 0.36); m.cyl('stone', 0, 1.6, 0, 0.4, 0.2, 0xcac4b8, 12, 1.1); m.tube('plain', [0, 1.8, 0], [0, 1.82, 0], 1.0, 1.0, 14, 0x9fd0dc); m.cyl('stone', 0, 1.8, 0, 0.2, 0.8, 0xb9b0a0, 8); for (let i = 0; i < 10; i++) { const a = i * 0.628, x = Math.cos(a), z = Math.sin(a); m.tube('plain', [x * 1.02, 1.78, z * 1.02], [x * 1.4, 0.72, z * 1.4], 0.03, 0.06, 4, 0xd8f0f6, { caps: false }); } for (let i = 0; i < 5; i++) { const a = i * 1.257; m.cyl('plain', Math.cos(a) * 0.12, 2.5, Math.sin(a) * 0.12, 0.06, 0.5, 0xd8f0f6, 4, 0.01); } },
  bandstand(m) { m.cyl('stone', 0, 0, 0, 3.6, 0.9, 0xb9a890, 20); for (let i = 0; i < 6; i++) { const a = (i + 0.5) * PI / 3; m.cyl('plain', Math.cos(a) * 3.2, 0.9, -Math.sin(a) * 3.2, 0.11, 2.9, 0xf3efe4, 7); } m.tube('plain', [0, 4.2, 0], [0, 3.8, 0], 3.8, 3.8, 20, 0xe8e0cc); m.cyl('plain', 0, 3.8, 0, 3.8, 0.4, 0xf3efe4, 20); for (let i = 0; i < 12; i++) { const a = i * PI / 6, b = a + PI / 6, P = (t, r, y) => [Math.cos(t) * r, y, -Math.sin(t) * r]; m.poly('plain', [P(a, 3.8, 4.2), P(b, 3.8, 4.2), P(b, 0.5, 4.5), P(a, 0.5, 4.5)], null, lin(i % 2 ? 0xc8372d : 0xf3efe4)); } m.cyl('plain', 0, 4.2, 0, 0.5, 0.7, 0xc8372d, 8, 0.05); for (let i = 0; i < 24; i++) { const a = i * PI / 12; m.ball('glow', Math.cos(a) * 3.84, 3.86, Math.sin(a) * 3.84, 0.07, 0xffd890, 1, 4); } for (const x of [-1.2, 0, 1.2]) { m.box('plain', x, 0.9, -0.6, 0.08, 1.1, 0.08, IRON); m.box('plain', x, 1.9, -0.6, 0.5, 0.36, 0.05, DARK); } },
  tunnel(m, p) {
    // Ribbed cloth tube along z, flat at the bottom
    const n = Math.round(p.len / 0.8), S = 14, P = (z, a) => [Math.cos(a) * p.r, 1.4 + Math.sin(a) * p.r, z], a0 = -1.2, a1 = PI + 1.2;
    for (let j = 0; j < n; j++) for (let i = 0; i < S; i++) { const z0 = -p.len / 2 + j * p.len / n, z1 = z0 + p.len / n, t0 = a0 + (a1 - a0) * i / S, t1 = a0 + (a1 - a0) * (i + 1) / S, c = shade(j % 2 ? p.c : mix(p.c, 0xffffff, 0.45), 0.85 + 0.15 * Math.sin((t0 + t1) / 2)); quad(m, 'cloth', P(z0, t1), P(z1, t1), P(z1, t0), P(z0, t0), c); quad(m, 'cloth', P(z0, t0), P(z1, t0), P(z1, t1), P(z0, t1), shade(c, 0.7)); }
    for (const z of [-p.len / 2, p.len / 2]) for (let i = 0; i < S; i++) m.tube('plain', P(z, a0 + (a1 - a0) * i / S), P(z, a0 + (a1 - a0) * (i + 1) / S), 0.08, 0.08, 5, 0xf0b92e, { caps: false });
  },
  hoop(m, p) { for (let i = 0; i < 24; i++) { const a = i * PI / 12, b = a + PI / 12; m.tube('plain', [Math.cos(a) * 1.55, 2.25 + Math.sin(a) * 1.55, 0], [Math.cos(b) * 1.55, 2.25 + Math.sin(b) * 1.55, 0], 0.14, 0.14, 7, i % 4 < 2 ? p.c : 0xf4f0e4, { caps: false }); } for (const s of [-1, 1]) m.box('plain', s * 1.66, 0, 0, 0.2, 4.05, 0.24, 0xf4f0e4); m.box('plain', 0, 3.85, 0, 3.5, 0.2, 0.24, 0xf4f0e4, { bottom: true }); m.box('plain', 0, 0, 0, 3.5, 0.75, 0.2, p.c); },
  hurdle(m, p) { for (const x of [-1.2, 1.2]) m.box('plain', x, 0, 0, 0.16, p.h + 0.25, 0.3, 0xf4f0e4); for (let i = 0, y = p.h - 0.1; y > 0.1; i++, y -= 0.24) for (let j = 0; j < 6; j++) m.box('plain', -1 + j * 0.4, y - 0.05, 0, 0.4, 0.1, 0.1, (i + j) % 2 ? p.c : 0xf4f0e4, { bottom: true }); },
  hole(m, p) { const s = p.s, P = [[-0.7, 0], [0.7, 0], [0.7, 1.2]]; for (let i = 1; i < 6; i++) P.push([Math.cos(i * PI / 6) * 0.7, 1.2 + Math.sin(i * PI / 6) * 0.7]); P.push([-0.7, 1.2]); const Q = (z, k) => P.map(([x, y]) => [-x * s * k, y * s * k, z]); for (const [z, k, c] of [[-0.02, 1.16, 0xf4ead0], [-0.04, 1, 0x2a1c14]]) { const q = Q(z, k); for (let i = 1; i < q.length - 1; i++) m.poly('plain', [q[0], q[i], q[i + 1]], null, lin(c)); } },
  doghouse(m, p) { const c = p.c, w = mix(c, 0xffffff, 0.35); m.box('wood', 0, 0, 0.05, 1.8, 1.2, 1.9, w); for (const s of [1, -1]) { quad(m, 'roof', ...(s > 0 ? [[1.1, 1.1, 1.15], [1.1, 1.1, -1.15], [0, 2, -1.15], [0, 2, 1.15]] : [[-1.1, 1.1, -1.15], [-1.1, 1.1, 1.15], [0, 2, 1.15], [0, 2, -1.15]]), shade(c, 0.9)); } for (const z of [-0.92, 1.02]) { const t = [[0.9, 1.2, z], [-0.9, 1.2, z], [0, 1.95, z]]; m.poly('wood', z < 0 ? t : t.reverse(), null, lin(w)); } quad(m, 'plain', [1.1, 1.08, -1.15], [0, 1.98, -1.15], [0, 1.86, -1.15], [1, 1.04, -1.15], 0xf4ead0); MAP_PROPS.hole(m2(m, 0, 0, -0.9), { s: 0.5 }); m2(m, 0, 0, 0.9); m.box('plain', 0, 1.12, -0.96, 0.8, 0.2, 0.05, 0xf4ead0, { bottom: true }); },
  parasol(m, p) { m.cyl('plain', 0, 0.7, 0, 0.04, 2.2, 0xf4f0e4, 6); for (let i = 0; i < 10; i++) { const a = i * 0.628, b = a + 0.628, P = (t) => [Math.cos(t) * 1.7, 2.3, -Math.sin(t) * 1.7], c = lin(i % 2 ? p.c : 0xf4f0e4); m.poly('cloth', [P(a), P(b), [0, 2.95, 0]], null, c); m.poly('cloth', [P(b), P(a), [0, 2.9, 0]], null, shade(c, 0.7)); } },
  bin(m, p) { m.cyl('plain', 0, 0, 0, 0.3, 0.95, p.c, 10); m.tube('plain', [0, 0.95, 0], [0, 0.98, 0], 0.32, 0.26, 10, 0x1c1d20); },
  shopfront2(m, p) { quad(m, 'plain', [p.w / 2, 0, -0.03], [-p.w / 2, 0, -0.03], [-p.w / 2, p.h, -0.03], [p.w / 2, p.h, -0.03], 0xf4ead0); const n = Math.round(p.w / 1.6), w = p.w / n; for (let i = 0; i < n; i++) { const x = -p.w / 2 + (i + 0.5) * w, h = w / 2 - 0.08; quad(m, 'glow', [x + h, 0.12, -0.05], [x - h, 0.12, -0.05], [x - h, p.h - 0.12, -0.05], [x + h, p.h - 0.12, -0.05], i % 2 ? 0xe8b86a : 0xf2cf8c); for (let j = 0; j < 3; j++) m.box('plain', x - h * 0.6 + j * h * 0.6, 0.12, -0.08, 0.28, 0.3 + ((i + j) % 3) * 0.16, 0.05, [0xc8372d, 0x2f72b8, 0x3f9a5a][(i + j) % 3]); } },
  hotdog(m) { m.tube('plain', [-1, 0.5, 0.26], [1, 0.5, 0.26], 0.34, 0.34, 9, 0xe0a860); m.tube('plain', [-1, 0.5, -0.26], [1, 0.5, -0.26], 0.34, 0.34, 9, 0xe0a860); m.tube('plain', [-1.35, 0.72, 0], [1.35, 0.72, 0], 0.26, 0.26, 9, 0xb8432c); for (const x of [-1.35, 1.35]) m.ball('plain', x, 0.72, 0, 0.26, 0xb8432c, 1, 8); for (let i = 0; i < 9; i++) m.tube('plain', [-1.1 + i * 0.25, 0.97, i % 2 ? 0.12 : -0.12], [-0.85 + i * 0.25, 0.97, i % 2 ? -0.12 : 0.12], 0.05, 0.05, 4, 0xf0c23c); m.cyl('plain', 0, 0, 0, 0.1, 0.4, IRON, 6); },
  scissors(m) { m.cyl('plain', 0, 0, 0, 0.12, 1.2, IRON, 7); for (const s of [-1, 1]) { m.tube('plain', [-s * 0.55, 1.5, 0], [s * 0.7, 3.5, 0.05 * s], 0.13, 0.04, 6, 0xd3d8de); for (let i = 0; i < 12; i++) { const a = i * PI / 6, b = a + PI / 6; m.tube('plain', [-s * 0.6 + Math.cos(a) * 0.36, 1.2 + Math.sin(a) * 0.36, 0], [-s * 0.6 + Math.cos(b) * 0.36, 1.2 + Math.sin(b) * 0.36, 0], 0.08, 0.08, 5, 0xe0486a, { caps: false }); } } },
  ball2(m, p) { m.ball('plain', 0, 0, 0, p.r, p.c, 1, 16); for (const s of [-1, 1]) for (let i = 0; i < 14; i++) { const P = (t) => { const a = t * PI * 2 / 14, x = s * (0.45 + 0.35 * Math.cos(a * 1)), y = Math.sin(a), l = Math.hypot(x, y, Math.cos(a) * 0.9); return [x / l * p.r * 1.005, y / l * p.r * 1.005, Math.cos(a) * 0.9 / l * p.r * 1.005]; }; m.tube('plain', P(i), P(i + 1), 0.05, 0.05, 4, 0xf4f0e4, { caps: false }); } },
  hydrant(m) { const c = 0xd1352a; m.cyl('plain', 0, 0, 0, 0.8, 0.2, shade(c, 0.7), 14); m.cyl('plain', 0, 0.2, 0, 0.58, 1.7, c, 14); m.cyl('plain', 0, 1.8, 0, 0.74, 0.16, shade(c, 0.8), 14); m.ball('plain', 0, 1.98, 0, 0.58, c, 0.95, 12); m.cyl('plain', 0, 2.48, 0, 0.17, 0.22, 0xf0c040, 6); for (const s of [-1, 1]) { m.tube('plain', [s * 0.5, 1.25, 0], [s * 0.78, 1.25, 0], 0.26, 0.26, 10, 0xf0c040); } m.tube('plain', [0, 1.1, -0.5], [0, 1.1, -0.76], 0.33, 0.33, 10, 0xf0c040); },
  // Bay
  sea() {}, // the open sea is a part of the water in ground.js
  buoys(m, p) { const n = Math.round(p.half * 2 / 5); for (let i = 0; i <= n; i++) { const x = -p.half + (i * p.half * 2) / n; m.ball('plain', x, 0.12, 0, 0.42, i % 2 ? 0xd8402c : 0xf4f0e4, 1, 8); if (i % 6 === 3) { m.cyl('plain', x, 0.2, 0, 0.36, 1.7, 0xd8402c, 8, 0.1); m.ball('glow', x, 2, 0, 0.16, 0xffc040, 1, 5); } if (i < n) for (let j = 0; j < 3; j++) { const q = p.half * 2 / n, y = (t) => 0.1 - 0.5 * t * (1 - t); m.tube('plain', [x + q * j / 3, y(j / 3), 0], [x + q * (j + 1) / 3, y((j + 1) / 3), 0], 0.05, 0.05, 4, 0xc9b183, { caps: false }); } } },
  lighthouse(m, p) {
    const n = 8, h = p.h / n; for (let i = 0; i < n; i++) m.cyl('plaster', 0, i * h, 0, p.r + 0.02, h, i % 2 ? 0xc8402f : 0xf3eee0, 22, p.r + 0.02);
    for (let i = 1; i < n; i++) { const a = i * PI / 2 - 0.8; m.box('glow', Math.cos(a) * (p.r - 0.06), i * h + 0.6, Math.sin(a) * (p.r - 0.06), 0.42, 0.8, 0.42, 0xf2cf8c); }
    m.cyl('plain', 0, p.h, 0, 1.45, 0.5, 0x39423f, 14); m.cyl('glow', 0, p.h + 0.5, 0, 1.15, 1.7, 0xffe9a8, 12); for (let i = 0; i < 8; i++) { const a = i * PI / 4; m.box('plain', Math.cos(a) * 1.35, p.h + 0.4, Math.sin(a) * 1.35, 0.1, 1.9, 0.1, 0x39423f); } m.cyl('plain', 0, p.h + 2.2, 0, 1.7, 1.1, 0xc8402f, 14, 0.12); m.ball('plain', 0, p.h + 3.4, 0, 0.22, 0xf0c040);
  },
  trawler(m, p) {
    // Hull from cross sections: half width at the deck, at the keel, height of the deck
    const S = [[4.6, 1.5, 1, 1.75], [2.6, 1.8, 1.3, 1.6], [0, 1.85, 1.35, 1.6], [-2.4, 1.7, 1.1, 1.75], [-4, 1, 0.5, 1.95], [-5.1, 0.08, 0.04, 2.15]], c = p.c, w = 0xf3eee0;
    for (let i = 0; i < S.length - 1; i++) { const [z0, a0, b0, h0] = S[i], [z1, a1, b1, h1] = S[i + 1]; for (const s of [-1, 1]) { const f = (y, q) => { const P = [[s * a0 * (y ? 1 : 0) + s * b0 * (y ? 0 : 1), y ? h0 : 0, z0], [s * a1 * (y ? 1 : 0) + s * b1 * (y ? 0 : 1), y ? h1 : 0, z1]]; return q ? P[1] : P[0]; }; const P = [f(0, 0), f(0, 1), f(1, 1), f(1, 0)]; m.poly('wood', s > 0 ? P : P.slice().reverse(), null, s > 0 ? [shade(c, 0.6), shade(c, 0.6), lin(c), lin(c)] : [lin(c), lin(c), shade(c, 0.6), shade(c, 0.6)]); m.tube('plain', [s * a0, h0, z0], [s * a1, h1, z1], 0.09, 0.09, 5, w, { caps: false }); } quad(m, 'wood', [-a0, h0 - 0.06, z0], [a0, h0 - 0.06, z0], [a1, h1 - 0.06, z1], [-a1, h1 - 0.06, z1], 0xc29a63); }
    quad(m, 'wood', [-1, 0, 4.6], [1, 0, 4.6], [1.5, 1.75, 4.6], [-1.5, 1.75, 4.6], c);
    m.box('plain', 0, 1.55, 1.7, 2.3, 2.1, 2.5, w); m.box('plain', 0, 2.5, 0.42, 1.9, 0.75, 0.06, 0x2c4452); for (const s of [-1, 1]) m.box('plain', s * 1.16, 2.5, 1.4, 0.04, 0.75, 1.4, 0x2c4452); m.box('plain', 0, 3.65, 1.7, 2.7, 0.32, 2.9, c, { bottom: true });
    m.cyl('plain', 0, 1.6, -1.6, 0.09, 4.8, 0x7b5230, 6); m.tube('plain', [0, 2.3, -1.6], [0, 4.6, -4], 0.06, 0.05, 5, 0x7b5230); m.tube('plain', [0, 6.3, -1.6], [0, 2.2, -5], 0.02, 0.02, 3, DARK, { caps: false }); m.tube('plain', [0, 6.3, -1.6], [0, 3.9, 2.6], 0.02, 0.02, 3, DARK, { caps: false }); m.box('crate', 0.8, 1.55, -2.6, 0.8, 0.3, 0.6, 0xc9935a); for (const s of [-1, 1]) m.tube('plain', [s * 1.75, 1.1, 3.2], [s * 1.98, 1.1, 3.2], 0.36, 0.36, 10, DARK);
  },
  rowboat(m, p) {
    const S = [[2, 0.55, 0.4], [0.8, 0.85, 0.6], [-0.8, 0.8, 0.5], [-2.05, 0.05, 0.03]], H = 0.72, c = p.c;
    for (let i = 0; i < 3; i++) { const [z0, a0, b0] = S[i], [z1, a1, b1] = S[i + 1]; for (const s of [-1, 1]) { const P = [[s * b0, 0, z0], [s * b1, 0, z1], [s * a1, H, z1], [s * a0, H, z0]]; sheet(m, 'wood', ...(s > 0 ? P : P.slice().reverse()), c); m.tube('plain', P[3], P[2], 0.05, 0.05, 4, 0xf3eee0, { caps: false }); } quad(m, 'wood', [-a0, 0.42, z0], [a0, 0.42, z0], [a1, 0.42, z1], [-a1, 0.42, z1], 0xb58a58); }
    sheet(m, 'wood', [-0.4, 0, 2], [0.4, 0, 2], [0.55, H, 2], [-0.55, H, 2], c); for (const z of [-0.6, 0.9]) m.box('wood', 0, 0.6, z, 1.5, 0.07, 0.3, 0x8a6540, { bottom: true }); for (const s of [-0.35, 0.35]) m.tube('plain', [s, 0.72, 1.7], [s * 0.6, 0.76, -1.5], 0.035, 0.035, 5, 0xe8d8b0);
  },
  box2(m, p) { m.box('metal', 0, 0, 0, 2.36, 2.56, 5.94, p.c, { bottom: p.y > 1.5 }); for (const x of [-1.15, 1.15]) for (const z of [-2.95, 2.95]) m.box('plain', x, 0, z, 0.12, 2.6, 0.12, shade(p.c, 0.6)); for (const y of [0, 2.48]) { for (const x of [-1.15, 1.15]) m.box('plain', x, y, 0, 0.12, 0.12, 5.9, shade(p.c, 0.65)); for (const z of [-2.95, 2.95]) m.box('plain', 0, y, z, 2.3, 0.12, 0.12, shade(p.c, 0.65)); } for (const x of [-0.7, -0.25, 0.25, 0.7]) m.box('plain', x, 0.15, -2.99, 0.05, 2.3, 0.05, 0xc9ced4); for (const s of [-1, 1]) m.box('plain', s * 1.2, 1.5, 1.6, 0.02, 0.5, 1.6, 0xf3eee0); },
  hook(m, p) { for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) m.box('plain', x, -p.l, z, 0.05, p.l, 0.05, DARK); m.box('plain', 0, -p.l - 0.4, 0, 5.6, 0.45, 1.6, 0xe0a526, { bottom: true }); },
  netrack(m) { for (const x of [-1.9, 1.9]) m.box('wood', x, 0, 0, 0.14, 1.9, 0.14, 0x6e5236); m.box('wood', 0, 1.75, 0, 4, 0.1, 0.1, 0x6e5236, { bottom: true }); for (let i = 0; i < 16; i++) { const x = -1.8 + i * 0.24, d = 0.2 + 0.25 * Math.abs(Math.sin(i * 0.9)); m.tube('plain', [x, 1.78, 0], [x + 0.35, d, 0.05], 0.014, 0.014, 3, 0x3f7a6a, { caps: false }); m.tube('plain', [x + 0.35, 1.78, 0], [x, d, 0.05], 0.014, 0.014, 3, 0x3f7a6a, { caps: false }); } for (let i = 0; i < 6; i++) m.ball('plain', -1.6 + i * 0.64, 1.62, -0.1, 0.12, i % 2 ? 0xe0862c : 0xf3eee0, 1, 6); },
  wreck(m, p) {
    const c = p.c, r = seedOf(p), rust = () => mix(c, 0xb5672f, r() * 0.8);
    const hull = (x0, x1, z, h) => { const n = Math.max(1, Math.round((x1 - x0) / 1.6)); for (let i = 0; i < n; i++) { const a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n; for (const [y0, y1] of [[0, 1.2], [1.2, h - 0.5], [h - 0.5, h]]) { const k = y1 === h ? lin(0xd8ccb4) : rust(); quad(m, 'metal', [a, y0, z], [b, y0, z], [b, y1, z], [a, y1, z], k); quad(m, 'metal', [b, y0, -z], [a, y0, -z], [a, y1, -z], [b, y1, -z], k); } } quad(m, 'wood', [x0, h, z], [x1, h, z], [x1, h, -z], [x0, h, -z], 0x9a7a55); };
    hull(-11, -2.4, 2.8, 3.4); hull(1.4, 11, 2.8, 3);
    for (const [x, h, s] of [[-2.4, 3.4, 1], [1.4, 3, -1], [11, 3, 1], [-11, 3.4, -1]]) { const P = [[x, 0, 2.8], [x, 0, -2.8], [x, h, -2.8], [x, h, 2.8]]; quad(m, 'metal', ...(s > 0 ? P : P.reverse()), shade(c, x === 11 || x === -11 ? 1 : 0.45)); }
    // Torn plates and ribs around the break
    for (let i = 0; i < 9; i++) { const z = -2.4 + i * 0.6; m.box('plain', -2.3 + (i % 3) * 0.06, 0, z, 0.24, 2.4 + (i * 7 % 5) * 0.24, 0.1, 0x4a3228); m.box('plain', 1.28, 0, z, 0.24, 2 + (i * 5 % 4) * 0.25, 0.1, 0x4a3228); }
    // Bow
    const B = [[-11, 2.8, 3.4], [-12.6, 1.5, 4.1], [-14, 0.1, 4.5]]; for (let i = 0; i < 2; i++) { const [x0, a, h0] = B[i], [x1, b, h1] = B[i + 1]; for (const s of [-1, 1]) { const P = [[x1, 0, s * b], [x0, 0, s * a], [x0, h0, s * a], [x1, h1, s * b]]; quad(m, 'metal', ...(s > 0 ? P : P.reverse()), rust()); } quad(m, 'wood', [x1, h1, b], [x0, h0, a], [x0, h0, -a], [x1, h1, -b], 0x9a7a55); }
    m.box('plain', 7.8, 3, 0, 4.4, 2.4, 4.4, 0xd8ccb4); m.box('plain', 7.8, 5.4, 0, 3.2, 2.2, 3.6, 0xe6dcc6, { top: ['plain', 0x9a5a3a] }); for (const s of [-1, 1]) for (const x of [6.5, 7.8, 9.1]) m.tube('plain', [x, 4.2, s * 2.18], [x, 4.2, s * 2.24], 0.3, 0.3, 10, 0x22303a); m.box('plain', 6.18, 6.1, 0, 0.06, 0.9, 3, 0x22303a); for (const s of [-1, 1]) m.box('plain', 7.8, 6.1, s * 1.8, 2.4, 0.9, 0.06, 0x22303a);
    m.cyl('metal', 7.8, 7.6, 0, 0.55, 2.8, 0xb5452f, 12); m.cyl('plain', 7.8, 9.5, 0, 0.58, 0.5, DARK, 12); m.tube('plain', [-12.4, 2.4, 1.72], [-12.4, 1.2, 1.76], 0.1, 0.1, 6, DARK); m.tube('plain', [-12.9, 1.4, 1.6], [-11.9, 1.4, 2.2], 0.09, 0.09, 6, DARK);
  },
  towel(m, p) { for (let i = 0; i < 5; i++) m.box('cloth', 0, 0, -0.8 + i * 0.4, 0.85, 0.03, 0.4, i % 2 ? 0xf3eee0 : p.c); },
  volley(m) { for (const x of [-2.95, 2.95]) m.cyl('plain', x, 0, 0, 0.06, 2.4, 0x6e5236, 6); for (const y of [0.5, 2.3]) m.box('cloth', 0, y, 0, 5.9, 0.08, 0.04, 0xf3eee0, { bottom: true }); for (let i = 1; i < 30; i++) m.box('plain', -2.95 + i * 0.197, 0.5, 0, 0.02, 1.8, 0.02, 0xf3eee0); for (let i = 1; i < 9; i++) m.box('plain', 0, 0.5 + i * 0.2, 0, 5.9, 0.02, 0.02, 0xf3eee0); },
  sandcastle(m) { const c = 0xd9b878; m.box('plain', 0, 0, 0, 1, 0.3, 1, c); for (const x of [-0.45, 0.45]) for (const z of [-0.45, 0.45]) { m.cyl('plain', x, 0, z, 0.2, 0.5, c, 8, 0.16); m.cyl('plain', x, 0.5, z, 0.19, 0.2, c, 8, 0.01); } m.cyl('plain', 0, 0.3, 0, 0.22, 0.5, c, 8, 0.18); m.box('plain', 0.1, 0.8, 0, 0.02, 0.3, 0.02, DARK); m.box('cloth', 0.22, 0.98, 0, 0.22, 0.12, 0.01, 0xc8402f); },
};

/** Moves the local frame; call it again with the opposite values afterwards. */
function m2(m, x, y, z) { const w = m.world([x, y, z]); m.ox = w[0]; m.oy = w[1]; m.oz = w[2]; return m; }
/** Box whose upright edges and upper rim are cut off by b. */
function bevel(m, mat, x0, y0, z0, x1, y1, z1, c, b) {
  const ring = (i, y) => [[x0 + i + b, y, z1 - i], [x1 - i - b, y, z1 - i], [x1 - i, y, z1 - i - b], [x1 - i, y, z0 + i + b], [x1 - i - b, y, z0 + i], [x0 + i + b, y, z0 + i], [x0 + i, y, z0 + i + b], [x0 + i, y, z1 - i - b]], e = b * 0.35, A = ring(0, y0), B = ring(0, y1 - e), T = ring(e, y1), lo = shade(c, 0.82), hi = lin(c);
  for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, k = i % 2 ? 1.08 : 1; m.poly(mat, [A[i], A[j], B[j], B[i]], null, [shade(lo, k), shade(lo, k), shade(hi, k), shade(hi, k)]); m.poly(mat, [B[i], B[j], T[j], T[i]], null, shade(hi, 1.1)); }
  for (let i = 1; i < 7; i++) { m.poly(mat, [T[0], T[i], T[i + 1]], null, shade(hi, 1.05)); if (y0 > 0.3) m.poly(mat, [A[0], A[i + 1], A[i]], null, shade(c, 0.6)); }
}
