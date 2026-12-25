// Static props drawn into the merged buckets. Each builder works in the local frame of its prop: front at -Z, origin on the ground.
import { rng } from '../../../shared/rng.js';
import { lin, mix, shade } from './mesh.js';
import { MAP_PROPS } from './props-maps.js';

const SNOW = 0xf4f8ff, DARK = 0x2b2e35, IRON = 0x454c56;
const BULBS = [0xffd36a, 0xff5a4a, 0x5ad36a, 0x5aa8ff, 0xffa03c];
const PI = Math.PI;

/** Flat rectangle facing -Z at depth z. */
const front = (m, mat, x, y, z, w, h, c, uv) => m.poly(mat, [[x + w / 2, y, z], [x - w / 2, y, z], [x - w / 2, y + h, z], [x + w / 2, y + h, z]], uv || [[0, 0], [w / 2, 0], [w / 2, h / 2], [0, h / 2]], lin(c));
const bulb = (m, x, y, z, r, c) => m.ball('glow', x, y, z, r, c, 1, 4);

const wheel = (m, x, z, r = 0.34, w = 0.22) => { m.tube('plain', [x - w / 2, r, z], [x + w / 2, r, z], r, r, 12, 0x24262b); m.tube('plain', [x + w / 2, r, z], [x - w / 2, r, z], r, r, 12, 0x24262b); const s = Math.sign(x), o = x + s * (w / 2 + 0.01); m.tube('plain', [x, r, z], [o, r, z], r * 0.55, r * 0.5, 8, 0xb8bec6); };

/** Closed shape extruded along x from a side profile [[z, y], ...] going counter-clockwise seen from +x. */
function profile(m, mat, pts, w, c, w2 = w) {
  const n = pts.length, X = (p, s) => s * (p[1] > (pts.mid ?? 1e9) ? w2 : w) / 2;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; m.poly(mat, [[X(a, 1), a[1], a[0]], [X(a, -1), a[1], a[0]], [X(b, -1), b[1], b[0]], [X(b, 1), b[1], b[0]]].reverse(), null, lin(c)); }
  m.poly(mat, pts.map((p) => [X(p, 1), p[1], p[0]]).reverse(), null, lin(c)); m.poly(mat, pts.map((p) => [X(p, -1), p[1], p[0]]), null, lin(c));
}

const PROPS = {
  box(m, p) {
    m.box(p.mat, 0, 0, 0, p.sx, p.sy, p.sz, p.c, { top: p.top, seed: p.seed, bottom: p.y > 0.4 });
    if (p.trim) {
      const base = shade(p.c, 0.62), pale = mix(p.c, 0xffffff, 0.55), logs = p.mat === 'logs' || p.mat === 'wood';
      const band = (y, h, o, c) => { m.box('plaster', 0, y, p.sz / 2 + o / 2, p.sx + o * 2, h, o, c); m.box('plaster', 0, y, -p.sz / 2 - o / 2, p.sx + o * 2, h, o, c); m.box('plaster', p.sx / 2 + o / 2, y, 0, o, h, p.sz, c); m.box('plaster', -p.sx / 2 - o / 2, y, 0, o, h, p.sz, c); };
      if (!logs) { band(0, 0.45, 0.06, base); band(p.sy - 0.22, 0.22, 0.12, pale); if (p.mat === 'house' && p.sy > 5) band(3.02, 0.12, 0.08, pale); }
      else for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('wood', sx * p.sx / 2, 0, sz * p.sz / 2, 0.24, p.sy, 0.24, shade(p.c, 0.7));
    }
  },
  ramp(m, p) {
    m.ramp(p.mat, 0, 0, 0, p.sx, p.sy, p.sz, p.dir, p.c, { side: p.side, steps: p.steps });
    if (p.mat === 'roof') { // snow along the ridge
      const x = p.dir[0] === 'x', s = p.dir[1] === '+' ? 1 : -1, run = x ? p.sx : p.sz, L = x ? p.sz : p.sx, k = 0.26, e = 0.03;
      if (p.y > 3 && p.c !== 0x7d8a4a) { const a = s * (run / 2 - run * k), b = s * run / 2, ya = p.sy * (1 - k) + e, yb = p.sy + e, n = 10;
        for (let i = 0; i < n; i++) { const q0 = -L / 2 + (i * L) / n, q1 = q0 + L / n, w = (j) => (Math.sin(j * 2.4 + p.x) * 0.5 + 0.5) * 0.12 * run, A0 = a - s * w(i), A1 = a - s * w(i + 1), Y = (v) => p.sy * (0.5 + (s * v) / run) + e;
          const pts = x ? [[A0, Y(A0), q0], [A1, Y(A1), q1], [b, yb, q1], [b, yb, q0]] : [[q0, Y(A0), A0], [q1, Y(A1), A1], [q1, yb, b], [q0, yb, b]];
          m.poly('plain', (x ? s > 0 : s < 0) ? pts : pts.reverse(), null, lin(SNOW)); } void ya; }
    }
  },
  sign(m, p, ctx) {
    const [u0, v0, u1, v1] = ctx.signs.shift(), w = p.w, h = p.h, t = p.thick || 0.08, uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    m.box('plain', 0, -h / 2 - 0.05, p.thick ? 0 : 0.02, w + 0.1, h + 0.1, t, p.border ? 0x5a4632 : shade(p.bg, 0.5), { top: ['plain', ctx.city ? SNOW : 0x6a5232], bottom: true });
    front(m, 'sign', 0, -h / 2, -t / 2 - (p.thick ? 0.02 : 0.03), w, h, 0xffffff, uv);
    if (p.thick) m.poly('sign', [[-w / 2, -h / 2, t / 2 + 0.02], [w / 2, -h / 2, t / 2 + 0.02], [w / 2, h / 2, t / 2 + 0.02], [-w / 2, h / 2, t / 2 + 0.02]], uv, lin(0xffffff));
  },
  garland(m, p) {
    const d = [p.b[0] - p.x, p.b[1] - p.y, p.b[2] - p.z], L = Math.hypot(...d), n = Math.max(4, Math.round(L / 1.1));
    const at = (t) => [d[0] * t, d[1] * t - 4 * p.sag * t * (1 - t), d[2] * t];
    for (let i = 0; i < n; i++) { const a = at(i / n), b = at((i + 1) / n); m.tube('plain', a, b, 0.018, 0.018, 3, 0x2c332c, { caps: false }); if (i) bulb(m, a[0], a[1] - 0.09, a[2], 0.085, BULBS[i % 5]); }
  },
  pole(m, p) { m.cyl('plain', 0, 0, 0, p.r, p.h, p.c ?? IRON, 7); },
  fence(m, p) {
    const dx = p.x1 - p.x, dz = p.z1 - p.z, L = Math.hypot(dx, dz), n = Math.round(L / 0.24), x = Math.abs(dx) > 0.1;
    for (let i = 0; i <= n; i++) { const t = i / n; m.box('plain', dx * t, 0, dz * t, x ? 0.13 : 0.05, p.h - (i % 2 ? 0.08 : 0), x ? 0.05 : 0.13, shade(p.c, i % 3 ? 1 : 0.86), { top: ['plain', SNOW] }); }
    for (const y of [0.25, p.h - 0.35]) m.box('plain', dx / 2, y, dz / 2, x ? L : 0.05, 0.09, x ? 0.05 : L, shade(p.c, 0.75));
  },
  car(m, p) {
    const body = [[-2.05, 0.34], [2.05, 0.34], [2.05, 0.78], [1.85, 0.86], [-1.0, 0.86], [-1.95, 0.72], [-2.05, 0.62]], cab = [[-0.95, 0.85], [1.65, 0.85], [1.28, 1.36], [-0.35, 1.36]], glass = [[-0.86, 0.88], [1.56, 0.88], [1.22, 1.32], [-0.34, 1.32]];
    cab.mid = glass.mid = 1;
    profile(m, 'plain', body, 1.74, p.c); profile(m, 'plain', cab, 1.58, shade(p.c, 0.92), 1.3); profile(m, 'plain', glass, 1.61, 0x2c3b4b, 1.33);
    m.box('plain', 0, 1.35, 0.46, 1.32, 0.07, 1.7, SNOW); m.box('plain', 0, 0.86, -1.35, 1.3, 0.05, 0.7, SNOW);
    for (const s of [-1, 1]) { wheel(m, s * 0.78, -1.3); wheel(m, s * 0.78, 1.3); m.box('glow', s * 0.6, 0.58, -2.05, 0.3, 0.13, 0.05, 0xfff0c8); m.box('plain', s * 0.62, 0.58, 2.05, 0.28, 0.14, 0.05, 0xb0201c); }
    for (const z of [-2.06, 2.06]) { m.box('plain', 0, 0.3, z, 1.66, 0.16, 0.1, DARK); m.box('plain', 0, 0.48, z, 0.48, 0.11, 0.06, 0xf0f0f0); }
  },
  van(m, p) {
    const b = [[-2.4, 0.4], [2.4, 0.4], [2.4, 1.98], [-1.3, 1.98], [-1.95, 1.2], [-2.4, 1.05]];
    profile(m, 'plain', b, 1.84, p.c); m.box('plain', 0, 1.98, 0.55, 1.8, 0.07, 3.6, SNOW);
    m.poly('plain', [[0.8, 1.24, -1.97], [-0.8, 1.24, -1.97], [-0.8, 1.9, -1.42], [0.8, 1.9, -1.42]], null, lin(0x2c3b4b));
    for (const s of [-1, 1]) { wheel(m, s * 0.84, -1.5, 0.38); wheel(m, s * 0.84, 1.5, 0.38); m.box('plain', s * 0.925, 1.2, -1.0, 0.02, 0.6, 0.9, 0x2c3b4b); m.box('plain', s * 0.925, 0.95, 0.9, 0.02, 0.14, 2.6, 0xb03a2e); m.box('glow', s * 0.65, 0.7, -2.41, 0.3, 0.16, 0.04, 0xfff0c8); m.box('plain', s * 0.75, 0.8, 2.41, 0.16, 0.36, 0.04, 0xb0201c); }
    m.box('plain', 0, 0.34, 0, 1.6, 0.12, 4.86, DARK);
  },
  dumpster(m, p) {
    m.box('metal', 0, 0.18, 0, 1.76, 0.86, 0.98, p.c); m.box('plain', 0, 1.04, 0, 1.88, 0.1, 1.08, shade(p.c, 0.7)); m.box('plain', 0, 1.14, 0, 1.8, 0.09, 1.0, SNOW);
    for (const x of [-0.7, 0.7]) for (const z of [-0.35, 0.35]) m.cyl('plain', x, 0, z, 0.09, 0.18, DARK, 6);
    for (const s of [-1, 1]) m.box('plain', s * 0.92, 0.7, 0, 0.06, 0.1, 0.6, IRON);
  },
  container(m, p) {
    m.box('metal', 0, 0, 0, 2.36, 2.56, 5.94, p.c, { top: ['plain', SNOW], bottom: p.y > 1 });
    for (const x of [-1.15, 1.15]) for (const z of [-2.95, 2.95]) m.box('plain', x, 0, z, 0.12, 2.6, 0.12, shade(p.c, 0.6));
    for (const y of [0, 2.48]) { for (const x of [-1.15, 1.15]) m.box('plain', x, y, 0, 0.12, 0.12, 5.9, shade(p.c, 0.65)); for (const z of [-2.95, 2.95]) m.box('plain', 0, y, z, 2.3, 0.12, 0.12, shade(p.c, 0.65)); }
    for (const x of [-0.7, -0.25, 0.25, 0.7]) m.box('plain', x, 0.15, -2.99, 0.05, 2.3, 0.05, 0xc9ced4);
  },
  wagon(m, p) {
    m.box('plain', 0, 0.35, 0, 2.5, 0.6, 10.9, DARK); m.box('wood', 0, 0.95, 0, 2.74, 2.4, 10.96, p.c, { top: ['plain', SNOW] }); m.box('plain', 0, 3.35, 0, 2.8, 0.2, 11, 0x6a6f76, { top: ['plain', SNOW], bottom: true });
    for (const s of [-1, 1]) { m.box('plain', s * 1.38, 1.1, 0, 0.05, 2.1, 2.4, shade(p.c, 0.72)); m.box('plain', s * 1.4, 1.1, -1.25, 0.04, 2.15, 0.1, IRON); m.box('plain', s * 1.4, 1.1, 1.25, 0.04, 2.15, 0.1, IRON); for (const z of [-3, 3, -5.2, 5.2]) m.box('plain', s * 1.38, 0.95, z, 0.05, 2.4, 0.12, IRON); for (const z of [-4, -2.7, 2.7, 4]) wheel(m, s * 1.1, z, 0.46, 0.16); }
  },
  lamp(m) {
    m.cyl('plain', 0, 0, 0, 0.13, 0.7, 0x2f3a3a, 8); m.cyl('plain', 0, 0.7, 0, 0.065, 4.2, 0x2f3a3a, 7); m.box('plain', 0, 4.82, 0, 0.5, 0.08, 0.5, 0x2f3a3a, { bottom: true });
    m.cyl('glow', 0, 4.9, 0, 0.13, 0.42, 0xffdf9a, 6, 0.21); m.cyl('plain', 0, 5.32, 0, 0.32, 0.26, 0x2f3a3a, 6, 0.02); m.box('plain', 0, 4.4, 0, 0.9, 0.05, 0.05, 0x2f3a3a);
    // Festive star under the lantern
    for (let i = 0; i < 6; i++) { const a = (i * PI) / 3; m.tube('glow', [0, 3.8, -0.1], [Math.cos(a) * 0.34, 3.8 + Math.sin(a) * 0.34, -0.1], 0.03, 0.008, 3, 0xfff0b8, { caps: false }); }
  },
  bench(m) { for (const x of [-0.7, 0.7]) m.box('plain', x, 0, 0, 0.08, 0.42, 0.44, IRON); for (const z of [-0.17, 0, 0.17]) m.box('wood', 0, 0.42, z, 1.8, 0.05, 0.14, 0xa87a48); for (const y of [0.62, 0.8]) m.box('wood', 0, y, 0.24, 1.8, 0.12, 0.04, 0xa87a48, { bottom: true }); for (const x of [-0.7, 0.7]) m.box('plain', x, 0.4, 0.27, 0.06, 0.5, 0.04, IRON); },
  barrel(m, p) { m.cyl('plain', 0, 0, 0, 0.3, 0.92, p.c, 12); for (const y of [0.02, 0.3, 0.6, 0.86]) m.cyl('plain', 0, y, 0, 0.325, 0.05, shade(p.c, 0.7), 12); },
  stall(m, p, ctx) {
    m.box('wood', 0, 0, 0, 3, 1, 1.96, 0x9b6a3c); m.box('wood', 0, 1, 0, 3.08, 0.06, 2.06, 0xc9935a);
    for (const x of [-1.44, 1.44]) for (const z of [-0.94, 0.94]) m.box('wood', x, 1, z, 0.1, 1.36, 0.1, 0x7b5230);
    m.box('wood', 0, 1.06, 0.94, 2.8, 1.3, 0.05, 0x8a5c33); m.box('plain', 0, 2.35, 0, 3.4, 0.25, 2.4, p.c, { top: ['plain', ctx.city ? SNOW : p.c], bottom: true });
    for (let i = 0; i < 8; i++) m.box('cloth', -1.49 + i * 0.425, 2.08, -1.17, 0.425, 0.3, 0.04, i % 2 ? 0xf3efe4 : p.c, { bottom: true });
    const r = rng(Math.round(p.x * 7 + p.z * 13) >>> 0), G = [0xd8442e, 0xe0a526, 0x6a9b3f, 0xb5713a, 0xf0e2c0];
    for (let i = 0; i < 11; i++) { const x = -1.3 + i * 0.26, z = -0.55 + r() * 0.5, c = G[Math.floor(r() * 5)]; if (i % 3 === 2) m.box('crate', x, 1.06, z, 0.24, 0.2, 0.3, 0xc9935a); else m.ball('plain', x, 1.17, z, 0.12, c, 1, 6); }
    for (let i = 0; i < 7; i++) bulb(m, -1.5 + i * 0.5, 2.05, -1.22, 0.06, BULBS[i % 5]);
  },
  gate(m, p) {
    front(m, 'plain', 0, 0, -0.03, p.w + 0.24, p.h + 0.12, 0xe9e6de);
    for (let i = 0; i < 6; i++) front(m, 'plain', 0, (i * p.h) / 6 + 0.02, -0.05, p.w, p.h / 6 - 0.04, shade(p.c ?? 0x8f3b30, i % 2 ? 1 : 0.92));
    m.box('plain', 0, p.h * 0.42, -0.07, 0.4, 0.07, 0.05, 0xd0d4d8);
  },
  door(m, p, ctx) { front(m, 'plain', 0, 0, -0.03, 1.5, 2.35, 0xe9e6de); front(m, 'plain', 0, 0, -0.05, 1.2, 2.15, p.c); front(m, 'glow', 0, 1.2, -0.06, 0.8, 0.7, 0xf0b860); m.box('plain', 0.45, 1, -0.08, 0.06, 0.2, 0.06, 0xd0d4d8); if (ctx.city) m.box('plain', 0, 2.5, -0.4, 1.9, 0.1, 0.8, 0x6b7078, { top: ['plain', SNOW], bottom: true }); },
  shopfront(m, p) { front(m, 'plain', 0, 0, -0.03, p.w, p.h, 0x3a4048); const n = 5, w = p.w / n; for (let i = 0; i < n; i++) { front(m, 'glow', -p.w / 2 + (i + 0.5) * w, i === 2 ? 0.05 : 0.45, -0.05, w - 0.16, i === 2 ? p.h - 0.2 : p.h - 0.6, i % 2 ? 0xe8b86a : 0xf2cf8c); } for (let i = 0; i < 12; i++) if (Math.abs(i - 5.5) > 1.2) m.box('plain', -p.w / 2 + 0.6 + i * (p.w - 1.2) / 11, 0.45, -0.07, 0.5, 0.35 + (i % 3) * 0.2, 0.04, [0xb03a2e, 0x2f7d4f, 0x2f62a3][i % 3]); },
  clock(m) { m.tube('plain', [0, 0, 0], [0, 0, -0.08], 1.3, 1.3, 24, 0x3a3026); m.tube('glow', [0, 0, -0.05], [0, 0, -0.1], 1.12, 1.12, 24, 0xf3e6c0); for (let i = 0; i < 12; i++) { const a = i * PI / 6; m.box('plain', Math.sin(a) * 0.95, Math.cos(a) * 0.95 - 0.07, -0.12, 0.07, 0.14, 0.02, DARK); } m.box('plain', 0, 0, -0.13, 0.07, 0.8, 0.02, DARK); m.box('plain', -0.26, -0.03, -0.13, 0.55, 0.08, 0.02, DARK); },
  cross(m) { m.box('plain', 0, 0, 0, 0.12, 1.6, 0.12, 0xd9a93a); m.box('plain', 0, 0.95, 0, 0.8, 0.12, 0.12, 0xd9a93a); m.ball('plain', 0, 0.1, 0, 0.22, 0xd9a93a); },
  shredder(m, p, ctx) {
    // Hopper with a toothed roller and an outlet towards the front
    const Y = 0xe0a526, top = ctx.city ? SNOW : 0xf0bd4a;
    m.box('metal', 0, 0, 0.35, 3.3, 1.05, 2.05, Y); m.box('plain', 0, 1.05, 0.3, 3.5, 0.12, 2.15, shade(Y, 0.6));
    for (const s of [-1, 1]) m.box('metal', s * 1.68, 1.1, 0.3, 0.14, 1.2, 2.2, Y, { top: ['plain', top] });
    m.box('metal', 0, 1.1, 1.33, 3.5, 1.2, 0.14, Y, { top: ['plain', top] }); m.box('metal', 0, 1.1, -0.73, 3.5, 0.75, 0.14, Y);
    m.box('plain', 0, 1.17, 0.3, 3.2, 0.03, 1.9, 0x1c1d20);
    for (const z of [-0.1, 0.65]) { m.tube('plain', [-1.6, 1.5, z], [1.6, 1.5, z], 0.24, 0.24, 8, 0x8b939d); for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) { const a = j * 1.57 + i * 0.5; m.box('plain', -1.45 + i * 0.36, 1.43 + Math.sin(a) * 0.3, z + Math.cos(a) * 0.3, 0.1, 0.14, 0.14, 0xd3d8de, { bottom: true }); } }
    for (let i = 0; i < 9; i++) m.box('plain', -1.6 + i * 0.4, 0.86, -0.7, 0.2, 0.18, 0.05, i % 2 ? 0x1c1d20 : 0xf0c23c);
    m.box('plain', 0, 0.2, -0.95, 1.2, 0.1, 0.8, 0x8b939d, { bottom: true }); m.box('crate', 0, 0, -1.05, 1.1, 0.2, 0.6, 0xc9935a);
    m.box('plain', 1.3, 0.35, -0.72, 0.4, 0.5, 0.08, 0x3a4048); bulb(m, 1.3, 0.95, -0.72, 0.09, 0xff4030); bulb(m, 1.68, 2.32, 0.3, 0.12, 0xff9a30);
    m.cyl('plain', -1.4, 1.1, 1.25, 0.08, 1.2, 0x5a6068, 6);
  },
  xmasTree(m, p) {
    m.cyl('wood', 0, 0, 0, 0.45, 3, 0x6b4a30, 10);
    let y = 2.1, R = 4.2; const n = 18;
    for (let i = 0; i < 7; i++) {
      const h = 3.6 - i * 0.3, ring = Array.from({ length: n * 2 }, (_, j) => { const a = i + j * PI / n, q = j % 2 ? R * 0.8 : R; return [Math.cos(a) * q, y - (j % 2 ? 0 : 0.35), -Math.sin(a) * q]; }), tip = [0, y + h, 0], g = shade(0x2c6144, 0.85 + i * 0.05);
      for (let j = 0; j < n * 2; j++) { const a = ring[j], b = ring[(j + 1) % (n * 2)]; m.poly('plain', [a, b, tip], null, [j % 2 ? shade(0x1f4632, 0.9) : mix(g, SNOW, 0.35), j % 2 ? mix(g, SNOW, 0.35) : shade(0x1f4632, 0.9), g]); m.poly('plain', [b, a, [0, y + 0.5, 0]], null, shade(0x1c3a2a, 0.7));
        if (j % 4 === i % 4) { bulb(m, a[0], a[1] - 0.12, a[2], 0.16, BULBS[(j >> 2) % 5]); m.ball('plain', (a[0] + b[0]) * 0.34, y + h * 0.32 - 0.1, (a[2] + b[2]) * 0.34, 0.2, [0xc8302a, 0xe0b040][i % 2], 1, 6); } }
      y += h * 0.5; R *= 0.81;
    }
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + PI / 2, s = [Math.cos(a) * 0.95, p.h + 0.4 + Math.sin(a) * 0.95, 0]; m.tube('glow', [0, p.h + 0.4, 0], s, 0.28, 0.02, 5, 0xffe27a); }
  },
  fountain(m) {
    m.tube('stone', [0, 0, 0], [0, 0.7, 0], 3, 3, 24, 0xb9b3a8); m.tube('plain', [0, 0.6, 0], [0, 0.72, 0], 2.9, 2.9, 24, SNOW); m.tube('plain', [0, 0.7, 0], [0, 0.735, 0], 2.5, 2.5, 24, 0xa8cfe0);
    m.cyl('stone', 0, 0.7, 0, 0.6, 0.9, 0xb9b3a8, 8, 0.42); m.cyl('stone', 0, 1.55, 0, 0.55, 0.14, 0xcac4b8, 8); duck(m, 0, 1.68, 0, 0.42, 0xc09a4a);
    for (let i = 0; i < 8; i++) { const a = i * PI / 4; m.cyl('plain', Math.cos(a) * 1.0, 0.72, Math.sin(a) * 1.0, 0.07, 0.35 + (i % 3) * 0.12, 0xd8eef8, 5, 0.01); }
  },
  gazebo(m) {
    m.cyl('stone', 0, 0, 0, 3.2, 0.85, 0xb9b3a8, 18); for (let i = 0; i < 6; i++) { const a = i * PI / 3; m.cyl('plain', Math.cos(a) * 2.8, 0.85, Math.sin(a) * 2.8, 0.11, 2.65, 0xf3efe4, 7); }
    m.cyl('plain', 0, 3.5, 0, 3.4, 0.35, 0x3f6f5a, 18); m.tube('plain', [0, 3.82, 0], [0, 3.88, 0], 3.3, 3.3, 18, SNOW); m.box('plain', 0, 3.49, 0, 1, 0.01, 1, 0x3f6f5a);
    m.poly('plain', Array.from({ length: 4 }, (_, i) => [Math.cos(i * 1.57) * 3.3, 3.495, Math.sin(i * 1.57) * 3.3]), null, lin(0x2f5545)); duck(m, 0, 3.86, 0, 0.85, 0xf0c040);
    for (let i = 0; i < 24; i++) { const a = i * PI / 12; bulb(m, Math.cos(a) * 3.42, 3.5, Math.sin(a) * 3.42, 0.07, BULBS[i % 5]); }
  },
  busStop(m) { m.box('plain', 0, 2.4, -0.05, 5.2, 0.15, 1.7, 0x3f5a6b, { top: ['plain', SNOW], bottom: true }); m.box('plain', 0, 0.2, 0.7, 5, 2.1, 0.04, 0x9cc0d0); m.box('plain', 0, 0, 0.7, 5, 0.2, 0.1, IRON); m.box('plain', 2.45, 0.2, 0.08, 0.04, 2.1, 1.1, 0x9cc0d0); for (const x of [-2.45, 0, 2.45]) m.box('plain', x, 0, 0.7, 0.1, 2.4, 0.1, IRON); m.box('wood', 0, 0.42, 0.37, 3.2, 0.06, 0.45, 0xa87a48); for (const x of [-1.4, 1.4]) m.box('plain', x, 0, 0.37, 0.08, 0.42, 0.4, IRON); front(m, 'glow', 1.6, 0.9, 0.66, 1.2, 1.2, 0xe8d8b0); },
  slide(m) { for (const s of [-1, 1]) m.box('plain', s * 0.8, 1.5, -0.75, 0.08, 0.7, 1.4, 0xe0a526); for (let i = 0; i < 4; i++) m.box('plain', 0, 0.3 + i * 0.32, -1.55, 0.7, 0.06, 0.1, 0xe0a526); },
  swing(m) { for (const x of [-2, 2]) { m.cyl('plain', x, 0, 0, 0.07, 2.3, 0xc8372d, 6); } m.box('plain', 0, 2.24, 0, 4.1, 0.1, 0.1, 0xc8372d); for (const x of [-0.9, 0.9]) { for (const s of [-0.22, 0.22]) m.box('plain', x + s, 0.55, 0, 0.02, 1.7, 0.02, 0x8b939d); m.box('wood', x, 0.5, 0, 0.5, 0.05, 0.22, 0xa87a48); } },
  snowman(m) { m.ball('plain', 0, 0.42, 0, 0.52, SNOW); m.ball('plain', 0, 1.02, 0, 0.36, SNOW); m.ball('plain', 0, 1.48, 0, 0.25, SNOW); m.tube('plain', [0, 1.48, -0.2], [0, 1.46, -0.5], 0.05, 0.005, 5, 0xf08030); for (const s of [-1, 1]) { m.ball('plain', s * 0.09, 1.55, -0.22, 0.03, DARK); m.tube('plain', [s * 0.3, 1.1, 0], [s * 0.8, 1.35, 0], 0.03, 0.015, 4, 0x5a4030); } m.cyl('plain', 0, 1.68, 0, 0.3, 0.04, DARK, 10); m.cyl('plain', 0, 1.7, 0, 0.18, 0.26, DARK, 10); m.cyl('plain', 0, 1.28, 0, 0.3, 0.08, 0xc8372d, 8); },
  mixer(m) { m.tube('plain', [0, 0.55, 0.3], [0, 1.15, -0.45], 0.5, 0.26, 10, 0xe07a26); for (const s of [-1, 1]) { m.tube('plain', [s * 0.45, 0, 0.3], [s * 0.45, 0.9, 0], 0.05, 0.05, 5, IRON); wheel(m, s * 0.5, 0.35, 0.2, 0.1); } },
  crane(m, p) {
    const c = 0xe8b01e, n = Math.round(p.h / 2);
    for (const x of [-0.45, 0.45]) for (const z of [-0.45, 0.45]) m.box('plain', x, 0, z, 0.12, p.h, 0.12, c);
    for (let i = 0; i < n; i++) { const y = (i * p.h) / n, y2 = y + p.h / n, s = i % 2 ? 1 : -1; for (const q of [-0.45, 0.45]) { m.tube('plain', [-0.45 * s, y, q], [0.45 * s, y2, q], 0.035, 0.035, 3, c, { caps: false }); m.tube('plain', [q, y, 0.45 * s], [q, y2, -0.45 * s], 0.035, 0.035, 3, c, { caps: false }); } }
    m.box('plain', 0, p.h, 0, 1.5, 1.8, 1.5, 0xf3f0e6, { top: ['plain', SNOW], bottom: true }); front(m, 'plain', 0, p.h + 0.6, -0.77, 1.1, 0.8, 0x2c3b4b);
    m.box('plain', -10, p.h + 1.9, 0, 30, 0.14, 0.14, c, { bottom: true }); m.box('plain', -10, p.h + 1.2, 0.35, 30, 0.1, 0.1, c, { bottom: true }); m.box('plain', -10, p.h + 1.2, -0.35, 30, 0.1, 0.1, c, { bottom: true });
    for (let i = 0; i < 20; i++) m.tube('plain', [4 - i * 1.45, p.h + 1.25, i % 2 ? 0.35 : -0.35], [3.3 - i * 1.45, p.h + 1.95, 0], 0.03, 0.03, 3, c, { caps: false });
    m.box('concrete', 4, p.h + 0.4, 0, 2, 1.1, 1.1, 0x9a9a9a, { bottom: true }); m.box('plain', -14, p.h - 6, 0, 0.04, 7.2, 0.04, DARK); m.box('wood', -14, p.h - 6.6, 0, 1.6, 0.6, 0.8, 0xb98d55, { bottom: true });
    bulb(m, 0, p.h + 2.3, 0, 0.18, 0xff3a30);
  },
  rails(m, p) { for (const s of [-0.75, 0.75]) m.box('plain', 0, 0.08, s, p.len, 0.1, 0.09, 0x8d8078); for (let x = -p.len / 2 + 0.4; x < p.len / 2; x += 0.9) m.box('plain', x, 0, 0, 0.26, 0.08, 2.5, 0x5b4a3c); },

  // Jungle
  idol(m, p, ctx, s = p.s) { m.at(p.x, p.y, p.z, p.ry, s); m.box('stone', 0, 0, 0, 1, 0.5, 0.9, 0xa8a17c); duck(m, 0, 0.45, 0, 0.62, 0xd8b04a); for (const e of [-1, 1]) bulb(m, e * 0.13, 1.33, -0.62, 0.05, 0x8affc0); for (const e of [-1, 1]) bulb(m, e * 0.42, 0.55, -0.36, 0.08, 0xffb040); },
  vine(m, p) {
    const r = rng(Math.round(p.x * 31 + p.z * 17) >>> 0), n = Math.round(p.w / 0.13);
    for (let i = 0; i < n; i++) { const x = -p.w / 2 + (i + 0.5) * p.w / n, h = p.h * (0.4 + 0.6 * r()) * (1 - Math.abs(x / p.w) * 0.8), k = Math.max(2, Math.round(h / 0.22)); for (let j = 0; j < k; j++) { const y = -j * h / k + 0.06, w = 0.11 + r() * 0.05, dx = (r() - 0.5) * 0.12, z = -0.03 - r() * 0.09; m.poly('plain', [[x + dx, y - 0.24, z - 0.05], [x + dx - w, y - 0.1, z], [x + dx, y + 0.05, z], [x + dx + w, y - 0.1, z]], null, mix(0x2f5a26, 0x9dbc48, r() * 0.8 + (j ? 0 : 0.2))); } }
  },
  torch(m) { m.cyl('wood', 0, 0, 0, 0.08, 1.7, 0x6b4a2c, 6, 0.1); m.cyl('plain', 0, 1.65, 0, 0.12, 0.2, IRON, 7, 0.2); for (let i = 0; i < 5; i++) { const a = i * 1.257; m.cyl('glow', Math.cos(a) * 0.08, 1.82, Math.sin(a) * 0.08, 0.1, 0.35 + (i % 2) * 0.2, i % 2 ? 0xffc040 : 0xff8a24, 5, 0.01); } },
  banner(m, p) {
    const w = p.w, h = p.h; m.box('wood', 0, 0.02, -0.08, w + 0.4, 0.1, 0.1, 0x6b4a2c);
    m.poly('cloth', [[w / 2, -h, -0.07], [0, -h - 0.45, -0.07], [-w / 2, -h, -0.07], [-w / 2, 0.02, -0.07], [w / 2, 0.02, -0.07]], [[0, 0], [w / 4, -0.2], [w / 2, 0], [w / 2, h / 2], [0, h / 2]], lin(p.c));
    for (const y of [-0.35, -h + 0.1]) front(m, 'plain', 0, y, -0.08, w, 0.12, 0xe8bf52);
    m.poly('plain', [[0.32, -h * 0.5, -0.085], [0, -h * 0.5 - 0.42, -0.085], [-0.32, -h * 0.5, -0.085], [0, -h * 0.5 + 0.42, -0.085]], null, lin(0xe8bf52));
  },
  column(m, p) { m.box('stone', 0, 0, 0, 0.98, 0.4 + 0.4, 0.98, 0xa8a17c); m.cyl('stone', 0, 0.6, 0, 0.47, p.h - 0.95, 0xb8b08c, 10, 0.43); m.cyl('moss', 0, p.h - 0.35, 0, 0.53, 0.35, 0xa9b27a, 10); },
  log(m, p) {
    const e = p.len / 2, a = p.axis === 'x' ? [-e, 0, 0] : [0, 0, -e], b = a.map((v) => -v), C = 0x7a5a3a;
    m.tube('logs', a, b, p.r, p.r * 0.94, 10, C, { uvk: 2.4 }); m.tube('logs', b, a.map((v) => v * 1.001), p.r * 0.94, p.r, 10, C, { uvk: 2.4 });
    for (const [q, s] of [[a, 1], [b, 0.94]]) { const t = q.map((v) => v * 1.004), i = q.map((v) => v * 0.99); m.tube('plain', i, t, p.r * 0.86 * s, p.r * 0.84 * s, 10, 0xd3ab72); m.tube('plain', i, q.map((v) => v * 1.006), p.r * 0.5 * s, p.r * 0.48 * s, 10, 0xb98a52); }
    if (p.len > 4) for (let i = 0; i < p.len * 1.4; i++) { const t = -e + 0.5 + (i / (p.len * 1.4)) * (p.len - 1), w = 0.24 + (i % 3) * 0.08; m.ball('plain', p.axis === 'x' ? t : ((i % 5) - 2) * 0.09, p.r * 0.88, p.axis === 'x' ? ((i % 5) - 2) * 0.09 : t, w, i % 2 ? 0x7f9d3f : 0x698a35, 0.35, 6); }
  },
  grill(m) { m.box('metal', 0, 0.42, 0, 2.1, 0.4, 0.84, 0x34373d); for (const x of [-0.9, 0.9]) for (const z of [-0.32, 0.32]) m.box('plain', x, 0, z, 0.08, 0.42, 0.08, IRON); m.box('glow', 0, 0.825, 0, 1.9, 0.02, 0.66, 0xf06a20); for (let i = 0; i < 12; i++) m.box('plain', -0.95 + i * 0.173, 0.9, 0, 0.035, 0.03, 0.8, 0x9aa0a8); for (let i = 0; i < 5; i++) m.ball('plain', -0.7 + i * 0.35, 0.98, (i % 2) * 0.2 - 0.1, 0.13, 0xa3552e, 0.5, 6); },
  campfire(m) { for (let i = 0; i < 9; i++) { const a = i * 0.698; m.ball('plain', Math.cos(a) * 0.62, 0.05, Math.sin(a) * 0.62, 0.17, i % 2 ? 0x8a877c : 0x75736a, 0.8, 6); } for (let i = 0; i < 5; i++) { const a = i * 1.257; m.tube('wood', [Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.5], [-Math.cos(a) * 0.05, 0.42, -Math.sin(a) * 0.05], 0.07, 0.05, 5, 0x5a3c24); } for (let i = 0; i < 6; i++) { const a = i * 1.047; m.cyl('glow', Math.cos(a) * 0.16, 0.1, Math.sin(a) * 0.16, 0.15, 0.5 + (i % 3) * 0.2, i % 2 ? 0xffb030 : 0xff7a20, 5, 0.01); } },
  cave(m, p) { const n = 9; for (let i = 0; i < n; i++) { const a = PI * (i / n), b = PI * ((i + 1) / n), P = (t, k) => [Math.cos(t) * p.w / 2 * k, Math.sin(t) * p.h * k, 0]; m.poly('glow', [[0, 0, -0.1], [P(b, 1)[0], P(b, 1)[1], -0.1], [P(a, 1)[0], P(a, 1)[1], -0.1]], null, lin(0x0a120e)); const c = P((a + b) / 2, 1.08); m.ball('stone', c[0], c[1], 0, 0.75, i % 2 ? 0x8c8a6a : 0x7d7b5e, 0.8, 6); } },
  cliff(m, p) {
    // Rock faces along the edge with a mossy rim and a strip of ground behind
    const H = p.half, step = 3.2, rows = [-3.2, 0.8, 3, 5.2, 7.2, 9], r = rng(21), n = Math.ceil((H * 2) / step);
    for (let side = 0; side < 4; side++) {
      m.at(0, 0, 0, side * PI / 2);
      const P = rows.map((y, j) => Array.from({ length: n + 1 }, (_, i) => { const x = H - (i / n) * 2 * H, ends = i === 0 || i === n; return [ends ? x : x + (r() - 0.5) * 1.4, y + (j && j < 5 ? (r() - 0.5) * 1.1 : 0) + (j === 5 ? r() * 1.2 : 0), -H + (ends ? 0 : 0.12) - (j > 0 ? r() * 0.5 + j * 0.05 : 0)]; }));
      for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) {
        const [a, b, c, d] = [P[j][i], P[j][i + 1], P[j + 1][i + 1], P[j + 1][i]], v = 0.78 + r() * 0.34, k = shade(j < 1 ? 0x77785a : 0x98926f, v), g = mix(k, 0x7f9a45, j === 4 ? 0.65 : r() < 0.22 ? 0.4 : 0.06);
        m.poly('plain', [a, d, b].reverse().length ? [b, a, d] : [], null, k); m.poly('plain', [b, d, c], null, g);
      }
      for (let i = 0; i < n; i++) { const a = P[5][i], b = P[5][i + 1]; m.poly('plain', [b, a, [a[0] * (1 + 24 / H), 9, -H - 24], [b[0] * (1 + 24 / H), 9, -H - 24]], null, lin(0x64863a)); }
    }
  },
};

/** Stylised duck statue looking to -Z; s = body radius. */
function duck(m, x, y, z, s, c) {
  m.ball('plain', x, y + s * 0.75, z, s, c, 0.78, 10); m.ball('plain', x, y + s * 1.75, z - s * 0.55, s * 0.55, c, 1, 10);
  m.tube('plain', [x, y + s * 1.68, z - s * 0.95], [x, y + s * 1.62, z - s * 1.5], s * 0.26, s * 0.14, 7, shade(0xe07a26, 1)); m.tube('plain', [x, y + s * 0.95, z + s * 0.7], [x, y + s * 1.45, z + s * 1.35], s * 0.4, s * 0.04, 6, c);
  for (const e of [-1, 1]) { m.ball('plain', x + e * s * 0.85, y + s * 0.85, z + s * 0.1, s * 0.5, shade(c, 0.86), 0.6, 8); m.ball('plain', x + e * s * 0.4, y + s * 1.9, z - s * 0.86, s * 0.09, 0x1c1d20, 1, 5); }
}

export function buildProps(m, map, ctx) {
  for (const p of map.props) {
    const f = PROPS[p.type] ?? MAP_PROPS[p.type];
    if (!f) continue; // instanced types and the waterfall are drawn elsewhere
    m.at(p.x, p.y, p.z, p.ry, 1);
    f(m, p, ctx);
  }
  m.at();
}
