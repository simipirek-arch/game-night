// Static props drawn into the merged buckets. Each builder works in the local frame of its prop: front at -Z, origin on the ground.
import { rng } from '../../../shared/rng.js';
import { lin, mix, shade } from './mesh.js';
import { MAP_PROPS } from './props-maps.js';
import { LANDMARK_PROPS } from './landmarks.js';
import { INTERIOR_PROPS } from './interiors.js';
import { CAR_PROPS } from './cars.js';
import { SHOP_PROPS } from './shopkit.js';
import { FRONT_PROPS, drawFronts } from './fronts.js';
import { isPlate, isPond, plate } from './plates.js';

let snowy = true; // set by buildProps: snow lies on everything
const SNOW = 0xf4f8ff, DARK = 0x262930, IRON = 0x454c56, ICE = 0xd8f2ff;
const BULBS = [0xffd36a, 0xff5a4a, 0x5ad36a, 0x5aa8ff, 0xffa03c];
const PI = Math.PI;
const white = () => (snowy ? { top: ['plain', SNOW] } : {});

/** Flat rectangle facing -Z at depth z. */
const front = (m, mat, x, y, z, w, h, c, uv) => m.poly(mat, [[x + w / 2, y, z], [x - w / 2, y, z], [x - w / 2, y + h, z], [x + w / 2, y + h, z]], uv || [[0, 0], [w / 2, 0], [w / 2, h / 2], [0, h / 2]], lin(c));
const bulb = (m, x, y, z, r, c) => m.ball('glow', x, y, z, r, c, 1, 4);

/** Tire with dark rubber tread and metallic rim. */
const wheel = (m, x, z, r = 0.34, w = 0.22) => {
  m.tube('plain', [x - w / 2, r, z], [x + w / 2, r, z], r, r, 12, 0x1e2024);
  m.tube('plain', [x + w / 2, r, z], [x - w / 2, r, z], r, r, 12, 0x1e2024);
  const s = Math.sign(x), o = x + s * (w / 2 + 0.014);
  m.tube('metal', [x, r, z], [o, r, z], r * 0.56, r * 0.5, 8, 0xc4cad2);
  m.tube('plain', [x, r, z], [o + s * 0.008, r, z], r * 0.2, r * 0.16, 6, 0x353940);
};

/** Closed shape extruded along x from a side profile [[z, y], ...] going counter-clockwise seen from +x. */
function profile(m, mat, pts, w, c, w2 = w) {
  const n = pts.length, X = (p, s) => s * (p[1] > (pts.mid ?? 1e9) ? w2 : w) / 2;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    m.poly(mat, [[X(a, 1), a[1], a[0]], [X(a, -1), a[1], a[0]], [X(b, -1), b[1], b[0]], [X(b, 1), b[1], b[0]]].reverse(), null, lin(c));
  }
  m.poly(mat, pts.map((p) => [X(p, 1), p[1], p[0]]).reverse(), null, lin(c));
  m.poly(mat, pts.map((p) => [X(p, -1), p[1], p[0]]), null, lin(c));
}

/** Row of gleaming icicles hanging down from a horizontal edge (x0..x1, y, z). */
function icicles(m, x0, z0, x1, z1, y, seed) {
  const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz);
  if (L < 1.2) return;
  const r = rng(seed);
  const count = Math.min(18, Math.max(3, Math.floor(L / 1.15)));
  for (let i = 0; i < count; i++) {
    if (r() < 0.35) continue;
    const t = (i + 0.2 + r() * 0.6) / count;
    const len = 0.24 + r() * 0.44;
    const rad = 0.025 + r() * 0.028;
    const ix = x0 + dx * t, iz = z0 + dz * t;
    m.tube('ice', [ix, y, iz], [ix, y - len, iz], rad, 0.002, 4, ICE, { caps: false });
  }
}

/** Adds one procedural Czech poster from the 3x2 poster atlas onto a vertical face. */
function poster(m, x, y, z, w, h, faceDir, idx) {
  const col = idx % 3, row = Math.floor(idx / 3);
  const u0 = col / 3 + 0.01, u1 = (col + 1) / 3 - 0.01;
  const v1 = 1 - row / 2 - 0.01, v0 = 1 - (row + 1) / 2 + 0.01;
  const uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  if (faceDir === 'z-') {
    m.poly('poster', [[x + w / 2, y, z], [x - w / 2, y, z], [x - w / 2, y + h, z], [x + w / 2, y + h, z]], uv, lin(0xffffff));
  } else if (faceDir === 'z+') {
    m.poly('poster', [[x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z]], uv, lin(0xffffff));
  } else if (faceDir === 'x+') {
    m.poly('poster', [[x, y, z + w / 2], [x, y, z - w / 2], [x, y + h, z - w / 2], [x, y + h, z + w / 2]], uv, lin(0xffffff));
  } else {
    m.poly('poster', [[x, y, z - w / 2], [x, y, z + w / 2], [x, y + h, z + w / 2], [x, y + h, z - w / 2]], uv, lin(0xffffff));
  }
}

const WALLS = new Set(['plaster', 'brick', 'concrete', 'metal', 'wood']);
/** Thin outer and inner walls are plain boxes in the maps: gives them a foot, a cornice, pillars, high windows and posters on both sides. */
function dressWall(m, p, ctx, r) {
  const x = p.sx >= p.sz, L = x ? p.sx : p.sz, T = x ? p.sz : p.sx;
  if (T > 0.6 || L < 0.8 || p.sy < 0.3 || !WALLS.has(p.mat)) return;
  const wood = p.mat === 'wood', base = shade(p.c, 0.6), edge = p.mat === 'plaster' ? mix(p.c, 0xffffff, 0.45) : shade(p.c, 0.78), top = p.y + p.sy, full = p.y < 0.5 && p.sy > 2.6;
  const strip = (at, y, w, h, o, c, mat = 'plaster') => (x ? m.box(mat, at, y, 0, w, h, T + o * 2, c, { bottom: y > 0.4 }) : m.box(mat, 0, y, at, T + o * 2, h, w, c, { bottom: y > 0.4 }));
  if (p.y < 0.5 && p.sy >= 0.8) strip(0, 0, L, 0.32, 0.035, base, wood ? 'wood' : 'plaster');
  if (p.sy > 3.2 || p.y > 1.5 && p.sy < 3) strip(0, p.sy - 0.16, L, 0.16, 0.05, edge, wood ? 'wood' : 'plaster');
  if (!full || top < 3) return;
  const n = L >= 6.5 ? Math.round(L / 4.2) : 0, w = n && L / n;
  for (let i = 1; i < n; i++) strip(-L / 2 + i * w, 0.32, 0.3, p.sy - 0.48, 0.07, edge, wood ? 'wood' : 'plaster');
  if (n && p.sy >= 4.4 && p.mat !== 'metal') for (let i = 0; i < n; i++) {
    const at = -L / 2 + (i + 0.5) * w, y = p.sy - 1.55;
    strip(at, y - 0.08, 1.96, 1.06, 0.03, shade(p.c, 0.5), 'metal'); strip(at, y, 1.8, 0.9, 0.05, 0xf0cd8a, 'glass'); strip(at, y, 0.07, 0.9, 0.07, 0x3a4048, 'metal');
  }
  if (!ctx.posters || L < 2.6 || p.mat === 'metal') return;
  for (const s of [-1, 1]) if (r() < 0.4) {
    const free = (n ? w : L) - 1.5, at = (n ? -L / 2 + (Math.floor(r() * n) + 0.5) * w : 0) + (r() - 0.5) * free * 0.8, d = s * (T / 2 + 0.02), k = Math.floor(r() * 6);
    if (x) poster(m, at, 1.0, d, 0.72, 1.02, s > 0 ? 'z+' : 'z-', k); else poster(m, d, 1.0, at, 0.72, 1.02, s > 0 ? 'x+' : 'x-', k);
  }
}

/** Snow blown against the foot of a wall on the side that faces (nx, nz), in the frame of the prop. */
function drift(m, p, ctx, r, side) {
  const x = side % 2 === 0, L = x ? p.sx : p.sz, d = (x ? p.sz : p.sx) / 2, f = side < 2 ? 1 : -1, n = Math.max(2, Math.round(L / 1.1)), ph = r() * 6.28, gy = (a, e) => ctx.heightAt(p.x + (x ? a : e), p.z + (x ? e : a)) - p.y;
  const at = Array.from({ length: n + 1 }, (_, i) => { const a = -L / 2 + (i * L) / n, k = Math.max(0, 0.5 + 0.5 * Math.sin(a * 0.55 + ph) + (r() - 0.5) * 0.5) * (i % n ? 1 : 0.3), e = Math.max(0, k - 0.22); return { a, h: e * 0.5, o: e ? 0.1 + e * 0.95 : 0.02 }; });
  const P = (a, y, e) => (x ? [a * f, y, e * f] : [e * f, y, -a * f]);
  for (let i = 0; i < n; i++) {
    const q = at[i], w = at[i + 1], mid = x ? [p.x + ((q.a + w.a) / 2) * f, p.z + f * (d + 0.4)] : [p.x + f * (d + 0.4), p.z - ((q.a + w.a) / 2) * f];
    if (ctx.roofed(mid[0], mid[1]) || Math.max(q.h, w.h) < 0.04) continue;
    const g0 = gy(x ? q.a * f : f * (d + q.o), x ? f * (d + q.o) : -q.a * f), y = (v) => Math.max(g0, 0) + v;
    if (Math.abs(g0) > 0.5) continue;
    const lo = mix(SNOW, 0xb4c8e6, 0.35), N = [x ? 0 : f * 0.4, 0.9, x ? f * 0.4 : 0];
    m.poly('plain', [P(q.a, y(-0.04), d + q.o), P(w.a, y(-0.04), d + w.o), P(w.a, y(w.h * 0.62), d + w.o * 0.42), P(q.a, y(q.h * 0.62), d + q.o * 0.42)], null, [lo, lo, lin(SNOW), lin(SNOW)], [N, N, N, N]);
    m.poly('plain', [P(q.a, y(q.h * 0.62), d + q.o * 0.42), P(w.a, y(w.h * 0.62), d + w.o * 0.42), P(w.a, y(w.h), d - 0.02), P(q.a, y(q.h), d - 0.02)], null, lin(SNOW), [N, N, N, N]);
  }
}

const PROPS = {
  box(m, p, ctx) {
    if (isPlate(p)) { plate(m, p, ctx); return; }
    m.box(p.mat, 0, 0, 0, p.sx, p.sy, p.sz, p.c, { top: p.top, seed: p.seed, bottom: p.y > 0.4, floor: p.trim && p.mat === 'house' && p.y > ctx.heightAt(p.x, p.z) + 2 });
    const r = rng((Math.round(p.x * 13 + p.z * 29 + p.sx * 7) >>> 0) + 1);

    if (!p.trim && !p.far) dressWall(m, p, ctx, r);
    if (ctx.city && !p.far && p.y < 0.6 + ctx.heightAt(p.x, p.z) && p.sy > 1.1 && !p.ry) for (let s = 0; s < 4; s++) if ((s % 2 ? p.sz : p.sx) > 1.6) drift(m, p, ctx, r, s);
    if (p.trim) {
      const base = shade(p.c, 0.58), pale = mix(p.c, 0xffffff, 0.52), logs = p.mat === 'logs' || p.mat === 'wood';
      const band = (y, h, o, c, topSnow = false) => {
        const opt = topSnow && ctx.city ? { ...white(), bottom: true } : { bottom: y > 1 };
        m.box('plaster', 0, y, p.sz / 2 + o / 2, p.sx + o * 2, h, o, c, opt);
        m.box('plaster', 0, y, -p.sz / 2 - o / 2, p.sx + o * 2, h, o, c, opt);
        m.box('plaster', p.sx / 2 + o / 2, y, 0, o, h, p.sz, c, opt);
        m.box('plaster', -p.sx / 2 - o / 2, y, 0, o, h, p.sz, c, opt);
      };
      if (!logs) {
        // Ground plinth, stepped roof cornice, mid-story stringcourse
        band(0, 0.48, 0.07, base);
        band(p.sy - 0.34, 0.14, 0.10, shade(pale, 0.92));
        band(p.sy - 0.20, 0.20, 0.22, pale, true);
        if (p.mat === 'house' && p.sy > 6.3) band(3.02, 0.14, 0.10, pale, true);
        if (p.mat === 'house' && p.sy > 8.5) band(6.22, 0.12, 0.08, pale);

        // Metal eaves gutters & corner downspouts (skip distant perimeter blocks to save tris)
        if (!p.far && p.sy >= 4.5) {
          const gx = p.sx / 2 + 0.24, gz = p.sz / 2 + 0.24;
          const gc = 0x5c646d;
          // Horizontal eaves gutter along both long sides
          if (p.sx >= p.sz) {
            for (const s of [-1, 1]) m.box('metal', 0, p.sy - 0.16, s * gz, p.sx + 0.42, 0.09, 0.09, gc);
          } else {
            for (const s of [-1, 1]) m.box('metal', s * gx, p.sy - 0.16, 0, 0.09, 0.09, p.sz + 0.42, gc);
          }
          // Vertical downspouts on two opposite corners
          for (const [sx, sz] of [[1, 1], [-1, -1]]) {
            const dx = sx * (p.sx / 2 + 0.09), dz = sz * (p.sz / 2 + 0.09);
            m.cyl('metal', dx, 0.22, dz, 0.048, p.sy - 0.38, gc, 6);
            m.tube('metal', [dx, 0.25, dz], [dx + sx * 0.14, 0.14, dz + sz * 0.14], 0.048, 0.048, 5, gc);
          }
          // Icicles hanging off city cornices
          if (ctx.city) {
            const seed = (Math.round(p.x * 17 + p.z * 31) >>> 0) + 5;
            icicles(m, -p.sx / 2, p.sz / 2 + 0.22, p.sx / 2, p.sz / 2 + 0.22, p.sy - 0.20, seed);
            icicles(m, -p.sx / 2, -p.sz / 2 - 0.22, p.sx / 2, -p.sz / 2 - 0.22, p.sy - 0.20, seed + 1);
          }
        }

        // Projecting balconies on upper floors of city houses & panel blocks (high off ground, no collider conflict)
        if (!p.far && ctx.city && (p.mat === 'house' || p.mat === 'panel') && p.sy >= 6.2) {
          const floorH = p.mat === 'panel' ? 2.8 : 3.2;
          const floors = Math.min(3, Math.floor((p.sy - 1.5) / floorH));
          const longX = p.sx >= p.sz;
          const span = longX ? p.sx : p.sz;
          const depth = longX ? p.sz : p.sx;
          const count = Math.max(1, Math.min(3, Math.floor(span / 6.5)));
          const bw = 2.4, bd = 0.58;
          for (let f = 1; f < floors; f++) {
            const by = f * floorH + 0.12;
            for (const side of [-1, 1]) {
              if (r() < 0.38) continue;
              for (let i = 0; i < count; i++) {
                if (count > 1 && (i + f) % 2 === 1 && p.mat === 'house') continue;
                const along = -span * 0.32 + (count > 1 ? (i / (count - 1)) * span * 0.64 : 0);
                const bx = longX ? along : side * (depth / 2 + bd / 2);
                const bz = longX ? side * (depth / 2 + bd / 2) : along;
                const sx = longX ? bw : bd, sz = longX ? bd : bw;
                // Concrete slab + snow cap on top rail
                m.box('concrete', bx, by, bz, sx, 0.14, sz, 0xd4d0c8, { bottom: true });
                // Iron top rail + vertical balusters
                const ry = by + 0.92;
                if (longX) {
                  const fz = side * (depth / 2 + bd - 0.04);
                  m.box('plain', bx, ry, fz, bw, 0.05, 0.05, IRON, white());
                  for (const ex of [-bw / 2 + 0.04, bw / 2 - 0.04]) m.box('plain', bx + ex, ry, bz, 0.05, 0.05, bd, IRON);
                  for (let k = -3; k <= 3; k++) m.box('plain', bx + k * (bw / 7), by + 0.14, fz, 0.03, 0.78, 0.03, IRON);
                } else {
                  const fx = side * (depth / 2 + bd - 0.04);
                  m.box('plain', fx, ry, bz, 0.05, 0.05, bw, IRON, white());
                  for (const ez of [-bw / 2 + 0.04, bw / 2 - 0.04]) m.box('plain', bx, ry, bz + ez, bd, 0.05, 0.05, IRON);
                  for (let k = -3; k <= 3; k++) m.box('plain', fx, by + 0.14, bz + k * (bw / 7), 0.03, 0.78, 0.03, IRON);
                }
              }
            }
          }
        }

        // Street-level Czech posters on select city facades
        if (!p.far && ctx.city && !ctx.fronts?.houses.has(p) && (p.mat === 'house' || p.mat === 'plaster') && p.y < 0.2 && p.sx >= 6 && r() < 0.55) {
          const pIdx = Math.floor(r() * 6);
          const ox = (r() - 0.5) * (p.sx - 2.6);
          poster(m, ox, 1.05, p.sz / 2 + 0.035, 0.72, 1.02, 'z+', pIdx);
          if (r() < 0.5) poster(m, ox + 0.84, 1.08, p.sz / 2 + 0.035, 0.66, 0.94, 'z+', (pIdx + 2) % 6);
        }
      } else {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('wood', sx * p.sx / 2, 0, sz * p.sz / 2, 0.24, p.sy, 0.24, shade(p.c, 0.7));
      }
    }

    // Construction hoarding posters in city
    if (ctx.city && p.mat === 'wood' && p.c === 0x4f86b8 && p.sy > 1.8) {
      const longX = p.sx >= p.sz;
      const len = longX ? p.sx : p.sz;
      const count = Math.min(4, Math.floor(len / 4.5));
      for (let i = 0; i < count; i++) {
        const off = -len * 0.36 + (count > 1 ? (i / (count - 1)) * len * 0.72 : 0);
        if (longX) {
          poster(m, off, 0.78, -p.sz / 2 - 0.03, 0.78, 1.1, 'z-', i % 6);
          poster(m, off + 0.9, 0.82, p.sz / 2 + 0.03, 0.72, 1.02, 'z+', (i + 3) % 6);
        } else {
          poster(m, -p.sx / 2 - 0.03, 0.78, off, 0.78, 1.1, 'x-', (i + 1) % 6);
          poster(m, p.sx / 2 + 0.03, 0.82, off + 0.9, 0.72, 1.02, 'x+', (i + 4) % 6);
        }
      }
    }
  },
  ramp(m, p, ctx) {
    m.ramp(p.mat, 0, 0, 0, p.sx, p.sy, p.sz, p.dir, p.c, { side: p.side, steps: p.steps });
    if (p.mat === 'roof') { // thicker sculpted snow ridge cap & icicles on city gabled roofs
      const x = p.dir[0] === 'x', s = p.dir[1] === '+' ? 1 : -1, run = x ? p.sx : p.sz, L = x ? p.sz : p.sx, k = 0.32, e = 0.05;
      if (snowy && p.y > 3) {
        const a = s * (run / 2 - run * k), b = s * run / 2, yb = p.sy + e + 0.08, n = 10;
        for (let i = 0; i < n; i++) {
          const q0 = -L / 2 + (i * L) / n, q1 = q0 + L / n;
          const w = (j) => (Math.sin(j * 2.4 + p.x) * 0.5 + 0.5) * 0.15 * run;
          const A0 = a - s * w(i), A1 = a - s * w(i + 1), Y = (v) => p.sy * (0.5 + (s * v) / run) + e;
          const pts = x ? [[A0, Y(A0), q0], [A1, Y(A1), q1], [b, yb, q1], [b, yb, q0]] : [[q0, Y(A0), A0], [q1, Y(A1), A1], [q1, yb, b], [q0, yb, b]];
          m.poly('plain', (x ? s > 0 : s < 0) ? pts : pts.reverse(), null, lin(SNOW));
        }
        if (ctx.city) {
          const eave = -s * run / 2;
          const seed = (Math.round(p.x * 23 + p.z * 11) >>> 0) + 9;
          if (x) icicles(m, eave, -L / 2, eave, L / 2, 0.04, seed);
          else icicles(m, -L / 2, eave, L / 2, eave, 0.04, seed);
        }
      }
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
    for (let i = 0; i < n; i++) {
      const a = at(i / n), b = at((i + 1) / n);
      m.tube('plain', a, b, 0.018, 0.018, 3, 0x2c332c, { caps: false });
      if (i) bulb(m, a[0], a[1] - 0.09, a[2], 0.085, BULBS[i % 5]);
    }
  },
  pole(m, p) { m.cyl('metal', 0, 0, 0, p.r, p.h, p.c ?? IRON, 7); },
  fence(m, p) {
    const dx = p.x1 - p.x, dz = p.z1 - p.z, L = Math.hypot(dx, dz), n = Math.round(L / 0.24), x = Math.abs(dx) > 0.1;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      m.box('wood', dx * t, 0, dz * t, x ? 0.13 : 0.05, p.h - (i % 2 ? 0.08 : 0), x ? 0.05 : 0.13, shade(p.c, i % 3 ? 1 : 0.86), white());
    }
    for (const y of [0.25, p.h - 0.35]) m.box('wood', dx / 2, y, dz / 2, x ? L : 0.05, 0.09, x ? 0.05 : L, shade(p.c, 0.75));
  },
  dumpster(m, p) {
    m.box('metal', 0, 0.18, 0, 1.76, 0.86, 0.98, p.c);
    m.box('metal', 0, 1.04, 0, 1.88, 0.1, 1.08, shade(p.c, 0.7));
    if (snowy) m.box('plain', 0, 1.14, 0, 1.76, 0.11, 0.96, SNOW);
    for (const x of [-0.7, 0.7]) for (const z of [-0.35, 0.35]) m.cyl('plain', x, 0, z, 0.09, 0.18, DARK, 6);
    for (const s of [-1, 1]) m.box('metal', s * 0.92, 0.7, 0, 0.06, 0.1, 0.6, IRON);
  },
  container(m, p) {
    m.box('metal', 0, 0, 0, 2.36, 2.56, 5.94, p.c, { ...white(), bottom: p.y > 1 });
    if (snowy) m.box('plain', 0, 2.56, 0, 2.2, 0.09, 5.7, SNOW);
    for (const x of [-1.15, 1.15]) for (const z of [-2.95, 2.95]) m.box('metal', x, 0, z, 0.12, 2.6, 0.12, shade(p.c, 0.58));
    for (const y of [0, 2.48]) {
      for (const x of [-1.15, 1.15]) m.box('metal', x, y, 0, 0.12, 0.12, 5.9, shade(p.c, 0.62));
      for (const z of [-2.95, 2.95]) m.box('metal', 0, y, z, 2.3, 0.12, 0.12, shade(p.c, 0.62));
    }
    for (const x of [-0.7, -0.25, 0.25, 0.7]) m.box('metal', x, 0.15, -2.99, 0.05, 2.3, 0.05, 0xc2c7ce);
  },
  wagon(m, p) {
    m.box('metal', 0, 0.35, 0, 2.5, 0.6, 10.9, DARK);
    m.box('wood', 0, 0.95, 0, 2.74, 2.4, 10.96, p.c, white());
    m.box('metal', 0, 3.35, 0, 2.8, 0.2, 11, 0x6a6f76, { ...white(), bottom: true });
    for (const s of [-1, 1]) {
      m.box('metal', s * 1.38, 1.1, 0, 0.05, 2.1, 2.4, shade(p.c, 0.72));
      m.box('metal', s * 1.4, 1.1, -1.25, 0.04, 2.15, 0.1, IRON);
      m.box('metal', s * 1.4, 1.1, 1.25, 0.04, 2.15, 0.1, IRON);
      for (const z of [-3, 3, -5.2, 5.2]) m.box('metal', s * 1.38, 0.95, z, 0.05, 2.4, 0.12, IRON);
      for (const z of [-4, -2.7, 2.7, 4]) wheel(m, s * 1.1, z, 0.46, 0.16);
    }
  },
  lamp(m) {
    m.cyl('metal', 0, 0, 0, 0.13, 0.7, 0x2f3a3a, 8);
    m.cyl('metal', 0, 0.7, 0, 0.065, 4.2, 0x2f3a3a, 7);
    m.box('metal', 0, 4.82, 0, 0.5, 0.08, 0.5, 0x2f3a3a, { bottom: true });
    m.cyl('glow', 0, 4.9, 0, 0.13, 0.42, 0xffdf9a, 6, 0.21);
    m.cyl('metal', 0, 5.32, 0, 0.32, 0.26, 0x2f3a3a, 6, 0.02);
    m.box('metal', 0, 4.4, 0, 0.9, 0.05, 0.05, 0x2f3a3a);
    // Festive star under the lantern
    for (let i = 0; i < 6; i++) {
      const a = (i * PI) / 3;
      m.tube('glow', [0, 3.8, -0.1], [Math.cos(a) * 0.34, 3.8 + Math.sin(a) * 0.34, -0.1], 0.03, 0.008, 3, 0xfff0b8, { caps: false });
    }
  },
  bench(m) {
    for (const x of [-0.7, 0.7]) m.box('metal', x, 0, 0, 0.08, 0.42, 0.44, IRON);
    for (const z of [-0.17, 0, 0.17]) m.box('wood', 0, 0.42, z, 1.8, 0.05, 0.14, 0xa87a48);
    for (const y of [0.62, 0.8]) m.box('wood', 0, y, 0.24, 1.8, 0.12, 0.04, 0xa87a48, { bottom: true });
    for (const x of [-0.7, 0.7]) m.box('metal', x, 0.4, 0.27, 0.06, 0.5, 0.04, IRON);
  },
  barrel(m, p) {
    m.cyl('metal', 0, 0, 0, 0.3, 0.92, p.c, 12);
    for (const y of [0.02, 0.3, 0.6, 0.86]) m.cyl('metal', 0, y, 0, 0.325, 0.05, shade(p.c, 0.7), 12);
  },
  stall(m, p, ctx) {
    m.box('wood', 0, 0, 0, 3, 1, 1.96, 0x9b6a3c);
    m.box('wood', 0, 1, 0, 3.08, 0.06, 2.06, 0xc9935a);
    for (const x of [-1.44, 1.44]) for (const z of [-0.94, 0.94]) m.box('wood', x, 1, z, 0.1, 1.36, 0.1, 0x7b5230);
    m.box('wood', 0, 1.06, 0.94, 2.8, 1.3, 0.05, 0x8a5c33);
    m.box('plain', 0, 2.35, 0, 3.4, 0.25, 2.4, p.c, { top: ['plain', ctx.city ? SNOW : p.c], bottom: true });
    if (ctx.city) {
      m.box('plain', 0, 2.6, 0, 3.2, 0.08, 2.2, SNOW);
      icicles(m, -1.6, -1.16, 1.6, -1.16, 2.34, (Math.round(p.x * 11 + p.z * 7) >>> 0) + 2);
    }
    for (let i = 0; i < 8; i++) m.box('cloth', -1.49 + i * 0.425, 2.08, -1.17, 0.425, 0.3, 0.04, i % 2 ? 0xf3efe4 : p.c, { bottom: true });
    const r = rng(Math.round(p.x * 7 + p.z * 13) >>> 0), G = [0xd8442e, 0xe0a526, 0x6a9b3f, 0xb5713a, 0xf0e2c0];
    for (let i = 0; i < 11; i++) {
      const x = -1.3 + i * 0.26, z = -0.55 + r() * 0.5, c = G[Math.floor(r() * 5)];
      if (i % 3 === 2) m.box('crate', x, 1.06, z, 0.24, 0.2, 0.3, 0xc9935a); else m.ball('plain', x, 1.17, z, 0.12, c, 1, 6);
    }
    for (let i = 0; i < 7; i++) bulb(m, -1.5 + i * 0.5, 2.05, -1.22, 0.06, BULBS[i % 5]);
  },
  gate(m, p) {
    front(m, 'plaster', 0, 0, -0.03, p.w + 0.24, p.h + 0.12, 0xe9e6de);
    for (let i = 0; i < 6; i++) front(m, 'metal', 0, (i * p.h) / 6 + 0.02, -0.05, p.w, p.h / 6 - 0.04, shade(p.c ?? 0x8f3b30, i % 2 ? 1 : 0.92));
    m.box('metal', 0, p.h * 0.42, -0.07, 0.4, 0.07, 0.05, 0xd0d4d8);
  },
  door(m, p, ctx) {
    front(m, 'plaster', 0, 0, -0.03, 1.5, 2.35, 0xe9e6de);
    front(m, 'wood', 0, 0, -0.05, 1.2, 2.15, p.c);
    front(m, 'glass', 0, 1.2, -0.06, 0.8, 0.7, 0xf0c878);
    m.box('metal', 0.45, 1, -0.08, 0.06, 0.2, 0.06, 0xd0d4d8);
    if (ctx.city) {
      m.box('metal', 0, 2.5, -0.4, 1.9, 0.1, 0.8, 0x6b7078, { ...white(), bottom: true });
      m.box('plain', 0, 2.6, -0.4, 1.78, 0.06, 0.72, SNOW);
    }
  },
  // Shopfront with reflective fake-room glass panes!
  shopfront(m, p) {
    front(m, 'metal', 0, 0, -0.03, p.w, p.h, 0x3a4048);
    const n = 5, w = p.w / n;
    for (let i = 0; i < n; i++) {
      front(m, 'glass', -p.w / 2 + (i + 0.5) * w, i === 2 ? 0.05 : 0.45, -0.055, w - 0.16, i === 2 ? p.h - 0.2 : p.h - 0.6, i % 2 ? 0xf0c278 : 0xffe0a0);
    }
    for (let i = 0; i < 12; i++) if (Math.abs(i - 5.5) > 1.2) {
      m.box('plain', -p.w / 2 + 0.6 + i * (p.w - 1.2) / 11, 0.45, -0.08, 0.5, 0.35 + (i % 3) * 0.2, 0.04, [0xb03a2e, 0x2f7d4f, 0x2f62a3][i % 3]);
    }
  },
  clock(m) {
    m.tube('metal', [0, 0, 0], [0, 0, -0.08], 1.3, 1.3, 24, 0x3a3026);
    m.tube('glow', [0, 0, -0.05], [0, 0, -0.1], 1.12, 1.12, 24, 0xf3e6c0);
    for (let i = 0; i < 12; i++) {
      const a = i * PI / 6;
      m.box('plain', Math.sin(a) * 0.95, Math.cos(a) * 0.95 - 0.07, -0.12, 0.07, 0.14, 0.02, DARK);
    }
    m.box('plain', 0, 0, -0.13, 0.07, 0.8, 0.02, DARK);
    m.box('plain', -0.26, -0.03, -0.13, 0.55, 0.08, 0.02, DARK);
  },
  cross(m) {
    m.box('metal', 0, 0, 0, 0.12, 1.6, 0.12, 0xd9a93a);
    m.box('metal', 0, 0.95, 0, 0.8, 0.12, 0.12, 0xd9a93a);
    m.ball('metal', 0, 0.1, 0, 0.22, 0xd9a93a);
  },
  shredder(m, p, ctx) {
    const Y = 0xd89e28, top = ctx.city ? SNOW : 0xe5b344;
    m.box('metal', 0, 0, 0.35, 3.3, 1.05, 2.05, Y); m.box('metal', 0, 1.05, 0.3, 3.5, 0.12, 2.15, shade(Y, 0.6));
    for (const s of [-1, 1]) m.box('metal', s * 1.68, 1.1, 0.3, 0.14, 1.2, 2.2, Y, { top: ['plain', top] });
    m.box('metal', 0, 1.1, 1.33, 3.5, 1.2, 0.14, Y, { top: ['plain', top] }); m.box('metal', 0, 1.1, -0.73, 3.5, 0.75, 0.14, Y);
    m.box('plain', 0, 1.17, 0.3, 3.2, 0.03, 1.9, 0x1c1d20);
    for (const z of [-0.1, 0.65]) {
      m.tube('metal', [-1.6, 1.5, z], [1.6, 1.5, z], 0.24, 0.24, 8, 0x8b939d);
      for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) {
        const a = j * 1.57 + i * 0.5;
        m.box('metal', -1.45 + i * 0.36, 1.43 + Math.sin(a) * 0.3, z + Math.cos(a) * 0.3, 0.1, 0.14, 0.14, 0xd3d8de, { bottom: true });
      }
    }
    for (let i = 0; i < 9; i++) m.box('plain', -1.6 + i * 0.4, 0.86, -0.7, 0.2, 0.18, 0.05, i % 2 ? 0x1c1d20 : 0xf0c23c);
    m.box('metal', 0, 0.2, -0.95, 1.2, 0.1, 0.8, 0x8b939d, { bottom: true }); m.box('crate', 0, 0, -1.05, 1.1, 0.2, 0.6, 0xc9935a);
    m.box('metal', 1.3, 0.35, -0.72, 0.4, 0.5, 0.08, 0x3a4048); bulb(m, 1.3, 0.95, -0.72, 0.09, 0xff4030); bulb(m, 1.68, 2.32, 0.3, 0.12, 0xff9a30);
    m.cyl('metal', -1.4, 1.1, 1.25, 0.08, 1.2, 0x5a6068, 6);
  },
  xmasTree(m, p) {
    m.cyl('logs', 0, 0, 0, 0.45, 3, 0x6b4a30, 10);
    // The boughs are two firs of foliage.js, one inside the other; here come the lights, the balls and the star, along their outline
    const k = p.h / 7.25, r = rng(77), out = (t) => { const R = 2.15 * (1 - t) ** 0.86 + 0.2; return [R * k, (1.15 + 5.35 * t ** 0.94 - 0.42 * R) * k]; };
    let was = null;
    for (let i = 0; i <= 230; i++) { // a string of lights that winds up the tree
      const t = i / 236, a = i * 0.27, [R, y] = out(t), q = R * 1.0 + 0.05, at = [Math.cos(a) * q, y + Math.abs(Math.sin(i * 1.05)) * -0.1, -Math.sin(a) * q];
      if (was) m.tube('plain', was, at, 0.018, 0.018, 3, 0x1d3a2a, { caps: false });
      if (i % 2) bulb(m, at[0], at[1] - 0.09, at[2], 0.095, BULBS[(i >> 1) % 5]);
      was = at;
    }
    for (let i = 0; i < 64; i++) {
      const t = (i + 0.5) / 66, a = i * 2.4, [R, y] = out(t), q = R * (0.86 + r() * 0.12), x = Math.cos(a) * q, z = -Math.sin(a) * q, s = 0.17 + r() * 0.09 - t * 0.06, c = [0xd2322a, 0xe8b83c, 0x3f7fd0, 0xf0ece2][i % 4];
      m.cyl('metal', x, y - 0.22 + s * 0.9, z, 0.035, 0.07, 0xd9b04a, 5); m.ball('carPaint', x, y - 0.22, z, s, c, 1, 10);
      if (i % 8 === 3) m.box('carPaint', x * 0.97, y - 0.85, z * 0.97, 0.3, 0.3, 0.3, [0x2f7f4a, 0xb8322c][(i >> 3) % 2], { bottom: true });
    }
    for (let i = 0; i < 9; i++) { // presents around the trunk
      const a = i * 0.7 + r() * 0.3, d = 0.95 + r() * 0.55, w = 0.35 + r() * 0.35, h = 0.25 + r() * 0.35, x = Math.cos(a) * d, z = Math.sin(a) * d, c = [0xb8322c, 0x2f6fae, 0xd9a52e, 0x2f7f4a, 0x8a4aa0][i % 5], b = [0xf6e3a0, 0xf4f4f0, 0xb8322c][i % 3];
      m.box('plain', x, 0, z, w, h, w, c); m.box('plain', x, 0, z, 0.06, h + 0.012, w + 0.015, b); m.box('plain', x, 0, z, w + 0.015, h + 0.012, 0.06, b); for (const e of [-1, 1]) m.ball('plain', x + e * 0.06, h + 0.05, z, 0.06, b, 0.7, 5);
    }
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + PI / 2, s = [Math.cos(a) * 0.95, p.h + 0.4 + Math.sin(a) * 0.95, 0]; m.tube('glow', [0, p.h + 0.4, 0], s, 0.28, 0.02, 5, 0xffe27a); }
  },
  fountain(m) {
    m.tube('stone', [0, 0, 0], [0, 0.7, 0], 3, 3, 24, 0xb9b3a8);
    m.tube('plain', [0, 0.6, 0], [0, 0.72, 0], 2.9, 2.9, 24, SNOW);
    m.tube('ice', [0, 0.7, 0], [0, 0.74, 0], 2.5, 2.5, 24, 0xb8dcf0);
    m.cyl('stone', 0, 0.7, 0, 0.6, 0.9, 0xb9b3a8, 8, 0.42);
    m.cyl('stone', 0, 1.55, 0, 0.55, 0.14, 0xcac4b8, 8);
    duck(m, 0, 1.68, 0, 0.42, 0xc09a4a);
    for (let i = 0; i < 8; i++) { const a = i * PI / 4; m.cyl('ice', Math.cos(a) * 1.0, 0.72, Math.sin(a) * 1.0, 0.07, 0.35 + (i % 3) * 0.12, 0xd8eef8, 5, 0.01); }
  },
  gazebo(m, p, ctx) {
    m.cyl('stone', 0, 0, 0, 3.2, 0.85, 0xb9b3a8, 18);
    for (let i = 0; i < 6; i++) { const a = i * PI / 3; m.cyl('plaster', Math.cos(a) * 2.8, 0.85, Math.sin(a) * 2.8, 0.11, 2.65, 0xf3efe4, 7); }
    m.cyl('metal', 0, 3.5, 0, 3.4, 0.35, 0x3f6f5a, 18);
    if (snowy) m.tube('plain', [0, 3.82, 0], [0, 3.92, 0], 3.3, 3.2, 18, SNOW);
    m.box('plain', 0, 3.49, 0, 1, 0.01, 1, 0x3f6f5a);
    m.poly('plain', Array.from({ length: 4 }, (_, i) => [Math.cos(i * 1.57) * 3.3, 3.495, Math.sin(i * 1.57) * 3.3]), null, lin(0x2f5545));
    duck(m, 0, 3.88, 0, 0.85, 0xf0c040);
    for (let i = 0; i < 24; i++) {
      const a = i * PI / 12;
      bulb(m, Math.cos(a) * 3.42, 3.5, Math.sin(a) * 3.42, 0.07, BULBS[i % 5]);
      if (ctx.city && i % 2 === 0) m.tube('ice', [Math.cos(a) * 3.35, 3.49, Math.sin(a) * 3.35], [Math.cos(a) * 3.35, 3.12 - (i % 3) * 0.1, Math.sin(a) * 3.35], 0.03, 0.002, 4, ICE, { caps: false });
    }
  },
  busStop(m, p, ctx) {
    m.box('metal', 0, 2.4, -0.05, 5.2, 0.15, 1.7, 0x3f5a6b, { ...white(), bottom: true });
    if (ctx.city) {
      m.box('plain', 0, 2.55, -0.05, 5.0, 0.08, 1.55, SNOW);
      icicles(m, -2.5, -0.88, 2.5, -0.88, 2.39, 77);
    }
    m.box('glass', 0, 0.2, 0.7, 5, 2.1, 0.04, 0x55758a);
    m.box('metal', 0, 0, 0.7, 5, 0.2, 0.1, IRON);
    m.box('glass', 2.45, 0.2, 0.08, 0.04, 2.1, 1.1, 0x55758a);
    for (const x of [-2.45, 0, 2.45]) m.box('metal', x, 0, 0.7, 0.1, 2.4, 0.1, IRON);
    m.box('wood', 0, 0.42, 0.37, 3.2, 0.06, 0.45, 0xa87a48);
    for (const x of [-1.4, 1.4]) m.box('metal', x, 0, 0.37, 0.08, 0.42, 0.4, IRON);
    poster(m, 1.6, 0.72, 0.65, 1.05, 1.4, 'z-', 0);
  },
  slide(m) { for (const s of [-1, 1]) m.box('metal', s * 0.8, 1.5, -0.75, 0.08, 0.7, 1.4, 0xe0a526); for (let i = 0; i < 4; i++) m.box('metal', 0, 0.3 + i * 0.32, -1.55, 0.7, 0.06, 0.1, 0xe0a526); },
  swing(m) { for (const x of [-2, 2]) { m.cyl('metal', x, 0, 0, 0.07, 2.3, 0xc8372d, 6); } m.box('metal', 0, 2.24, 0, 4.1, 0.1, 0.1, 0xc8372d); for (const x of [-0.9, 0.9]) { for (const s of [-0.22, 0.22]) m.box('metal', x + s, 0.55, 0, 0.02, 1.7, 0.02, 0x8b939d); m.box('wood', x, 0.5, 0, 0.5, 0.05, 0.22, 0xa87a48); } },
  snowman(m) {
    m.ball('plain', 0, 0.42, 0, 0.52, SNOW); m.ball('plain', 0, 1.02, 0, 0.36, SNOW); m.ball('plain', 0, 1.48, 0, 0.25, SNOW);
    m.tube('plain', [0, 1.48, -0.2], [0, 1.46, -0.5], 0.05, 0.005, 5, 0xf08030);
    for (const s of [-1, 1]) { m.ball('plain', s * 0.09, 1.55, -0.22, 0.03, DARK); m.tube('wood', [s * 0.3, 1.1, 0], [s * 0.8, 1.35, 0], 0.03, 0.015, 4, 0x5a4030); }
    m.cyl('cloth', 0, 1.68, 0, 0.3, 0.04, DARK, 10); m.cyl('cloth', 0, 1.7, 0, 0.18, 0.26, DARK, 10); m.cyl('cloth', 0, 1.28, 0, 0.3, 0.08, 0xc8372d, 8);
  },
  mixer(m) { m.tube('metal', [0, 0.55, 0.3], [0, 1.15, -0.45], 0.5, 0.26, 10, 0xe07a26); for (const s of [-1, 1]) { m.tube('metal', [s * 0.45, 0, 0.3], [s * 0.45, 0.9, 0], 0.05, 0.05, 5, IRON); wheel(m, s * 0.5, 0.35, 0.2, 0.1); } },
  crane(m, p) {
    const c = 0xdca41c, n = Math.round(p.h / 2);
    for (const x of [-0.45, 0.45]) for (const z of [-0.45, 0.45]) m.box('metal', x, 0, z, 0.12, p.h, 0.12, c);
    for (let i = 0; i < n; i++) { const y = (i * p.h) / n, y2 = y + p.h / n, s = i % 2 ? 1 : -1; for (const q of [-0.45, 0.45]) { m.tube('metal', [-0.45 * s, y, q], [0.45 * s, y2, q], 0.035, 0.035, 3, c, { caps: false }); m.tube('metal', [q, y, 0.45 * s], [q, y2, -0.45 * s], 0.035, 0.035, 3, c, { caps: false }); } }
    m.box('metal', 0, p.h, 0, 1.5, 1.8, 1.5, 0xf3f0e6, { ...white(), bottom: true }); front(m, 'glass', 0, p.h + 0.6, -0.77, 1.1, 0.8, 0x2c3b4b);
    m.box('metal', -10, p.h + 1.9, 0, 30, 0.14, 0.14, c, { bottom: true }); m.box('metal', -10, p.h + 1.2, 0.35, 30, 0.1, 0.1, c, { bottom: true }); m.box('metal', -10, p.h + 1.2, -0.35, 30, 0.1, 0.1, c, { bottom: true });
    for (let i = 0; i < 20; i++) m.tube('metal', [4 - i * 1.45, p.h + 1.25, i % 2 ? 0.35 : -0.35], [3.3 - i * 1.45, p.h + 1.95, 0], 0.03, 0.03, 3, c, { caps: false });
    m.box('concrete', 4, p.h + 0.4, 0, 2, 1.1, 1.1, 0x9a9a9a, { bottom: true }); m.box('metal', -14, p.h - 6, 0, 0.04, 7.2, 0.04, DARK); m.box('wood', -14, p.h - 6.6, 0, 1.6, 0.6, 0.8, 0xb98d55, { bottom: true });
    bulb(m, 0, p.h + 2.3, 0, 0.18, 0xff3a30);
  },
rails(m, p, ctx) {
    // Ballast: a low bank of broken stone, then sleepers and the rails with their chairs
    const L = p.len / 2, r = rng(Math.round(p.len * 7 + p.x + p.z * 3) >>> 0), n = Math.round(p.len / 1.1), at = (i) => -L + (i * p.len) / n, row = [[-1.95, -0.02], [-1.45, 0.055], [-0.5, 0.05], [0.5, 0.05], [1.45, 0.055], [1.95, -0.02]];
    const P = Array.from({ length: n + 1 }, (_, i) => row.map(([z, y], j) => [at(i), y + (r() - 0.5) * 0.02, z + (j % 5 ? 0 : (r() - 0.5) * 0.35)])), tone = P.map((q) => q.map((_, j) => shade(j % 5 ? 0x8a8178 : 0x6e665c, 0.75 + r() * 0.5)));
    for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) m.poly('ballast', [P[i][j + 1], P[i + 1][j + 1], P[i + 1][j], P[i][j]], [[i, j + 1], [i + 1, j + 1], [i + 1, j], [i, j]].map(([a, b]) => [a * 0.55, b * 0.45]), [tone[i][j + 1], tone[i + 1][j + 1], tone[i + 1][j], tone[i][j]]);
    for (const s of [-0.75, 0.75]) { m.box('metal', 0, 0.13, s, p.len, 0.03, 0.13, 0x5d4a40); m.box('metal', 0, 0.16, s, p.len, 0.045, 0.03, 0x6a564a); m.box('metal', 0, 0.2, s, p.len, 0.025, 0.07, 0xc4c9d0); }
    for (let x = -L + 0.4; x < L; x += 0.7) { m.box('wood', x, 0.02, 0, 0.24, 0.1, 2.4 + r() * 0.1, shade(0x5b4a3c, 0.8 + r() * 0.4)); for (const s of [-0.75, 0.75]) m.box('metal', x, 0.12, s, 0.16, 0.025, 0.28, 0x4a3a32); }
  },

  // Jungle
  idol(m, p, ctx, s = p.s) { m.at(p.x, p.y, p.z, p.ry, s); m.box('stone', 0, 0, 0, 1, 0.5, 0.9, 0xa8a17c); duck(m, 0, 0.45, 0, 0.62, 0xd8b04a); for (const e of [-1, 1]) bulb(m, e * 0.13, 1.33, -0.62, 0.05, 0x8affc0); for (const e of [-1, 1]) bulb(m, e * 0.42, 0.55, -0.36, 0.08, 0xffb040); },
  vine(m, p) {
    const r = rng(Math.round(p.x * 31 + p.z * 17) >>> 0), n = Math.round(p.w / 0.13);
    for (let i = 0; i < n; i++) {
      const x = -p.w / 2 + (i + 0.5) * p.w / n, h = p.h * (0.4 + 0.6 * r()) * (1 - Math.abs(x / p.w) * 0.8), k = Math.max(2, Math.round(h / 0.22));
      for (let j = 0; j < k; j++) {
        const y = -j * h / k + 0.06, w = 0.11 + r() * 0.05, dx = (r() - 0.5) * 0.12, z = -0.03 - r() * 0.09;
        m.poly('plain', [[x + dx, y - 0.24, z - 0.05], [x + dx - w, y - 0.1, z], [x + dx, y + 0.05, z], [x + dx + w, y - 0.1, z]], null, mix(0x2f5a26, 0x9dbc48, r() * 0.8 + (j ? 0 : 0.2)));
      }
    }
  },
  torch(m) {
    m.cyl('logs', 0, 0, 0, 0.08, 1.7, 0x6b4a2c, 6, 0.1);
    m.cyl('metal', 0, 1.65, 0, 0.12, 0.2, IRON, 7, 0.2);
    for (let i = 0; i < 5; i++) { const a = i * 1.257; m.cyl('glow', Math.cos(a) * 0.08, 1.82, Math.sin(a) * 0.08, 0.1, 0.35 + (i % 2) * 0.2, i % 2 ? 0xffc040 : 0xff8a24, 5, 0.01); }
  },
  banner(m, p) {
    const w = p.w, h = p.h; m.box('wood', 0, 0.02, -0.08, w + 0.4, 0.1, 0.1, 0x6b4a2c);
    m.poly('cloth', [[w / 2, -h, -0.07], [0, -h - 0.45, -0.07], [-w / 2, -h, -0.07], [-w / 2, 0.02, -0.07], [w / 2, 0.02, -0.07]], [[0, 0], [w / 4, -0.2], [w / 2, 0], [w / 2, h / 2], [0, h / 2]], lin(p.c));
    for (const y of [-0.35, -h + 0.1]) front(m, 'plain', 0, y, -0.08, w, 0.12, 0xe8bf52);
    m.poly('plain', [[0.32, -h * 0.5, -0.085], [0, -h * 0.5 - 0.42, -0.085], [-0.32, -h * 0.5, -0.085], [0, -h * 0.5 + 0.42, -0.085]], null, lin(0xe8bf52));
  },
  column(m, p) { m.box('stone', 0, 0, 0, 0.98, 0.8, 0.98, 0xa8a17c); m.cyl('stone', 0, 0.6, 0, 0.47, p.h - 0.95, 0xb8b08c, 10, 0.43); m.cyl('moss', 0, p.h - 0.35, 0, 0.53, 0.35, 0xa9b27a, 10); },
  log(m, p) {
    const e = p.len / 2, a = p.axis === 'x' ? [-e, 0, 0] : [0, 0, -e], b = a.map((v) => -v), C = 0x7a5a3a;
    m.tube('logs', a, b, p.r, p.r * 0.94, 10, C, { uvk: 2.4 }); m.tube('logs', b, a.map((v) => v * 1.001), p.r * 0.94, p.r, 10, C, { uvk: 2.4 });
    for (const [q, s] of [[a, 1], [b, 0.94]]) { const t = q.map((v) => v * 1.004), i = q.map((v) => v * 0.99); m.tube('wood', i, t, p.r * 0.86 * s, p.r * 0.84 * s, 10, 0xd3ab72); m.tube('wood', i, q.map((v) => v * 1.006), p.r * 0.5 * s, p.r * 0.48 * s, 10, 0xb98a52); }
    if (p.len > 4) for (let i = 0; i < p.len * 1.4; i++) { const t = -e + 0.5 + (i / (p.len * 1.4)) * (p.len - 1), w = 0.24 + (i % 3) * 0.08; m.ball('moss', p.axis === 'x' ? t : ((i % 5) - 2) * 0.09, p.r * 0.88, p.axis === 'x' ? ((i % 5) - 2) * 0.09 : t, w, i % 2 ? 0x7f9d3f : 0x698a35, 0.35, 6); }
  },
  grill(m) { m.box('metal', 0, 0.42, 0, 2.1, 0.4, 0.84, 0x34373d); for (const x of [-0.9, 0.9]) for (const z of [-0.32, 0.32]) m.box('metal', x, 0, z, 0.08, 0.42, 0.08, IRON); m.box('glow', 0, 0.825, 0, 1.9, 0.02, 0.66, 0xf06a20); for (let i = 0; i < 12; i++) m.box('metal', -0.95 + i * 0.173, 0.9, 0, 0.035, 0.03, 0.8, 0x9aa0a8); for (let i = 0; i < 5; i++) m.ball('plain', -0.7 + i * 0.35, 0.98, (i % 2) * 0.2 - 0.1, 0.13, 0xa3552e, 0.5, 6); },
  campfire(m) { for (let i = 0; i < 9; i++) { const a = i * 0.698; m.ball('stone', Math.cos(a) * 0.62, 0.05, Math.sin(a) * 0.62, 0.17, i % 2 ? 0x8a877c : 0x75736a, 0.8, 6); } for (let i = 0; i < 5; i++) { const a = i * 1.257; m.tube('logs', [Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.5], [-Math.cos(a) * 0.05, 0.42, -Math.sin(a) * 0.05], 0.07, 0.05, 5, 0x5a3c24); } for (let i = 0; i < 6; i++) { const a = i * 1.047; m.cyl('glow', Math.cos(a) * 0.16, 0.1, Math.sin(a) * 0.16, 0.15, 0.5 + (i % 3) * 0.2, i % 2 ? 0xffb030 : 0xff7a20, 5, 0.01); } },
  cave(m, p) { const n = 9; for (let i = 0; i < n; i++) { const a = PI * (i / n), b = PI * ((i + 1) / n), P = (t, k) => [Math.cos(t) * p.w / 2 * k, Math.sin(t) * p.h * k, 0]; m.poly('glow', [[0, 0, -0.1], [P(b, 1)[0], P(b, 1)[1], -0.1], [P(a, 1)[0], P(a, 1)[1], -0.1]], null, lin(0x0a120e)); const c = P((a + b) / 2, 1.08); m.ball('cliffRock', c[0], c[1], 0, 0.78, i % 2 ? 0x949080 : 0x807d6e, 0.82, 7); } },
  // Natural stratified mossy cliffs around the jungle perimeter (no masonry block joints!)
  cliff(m, p) {
    const H = p.half, step = 3.2, rows = [-3.2, 0.8, 3.0, 5.2, 7.2, 9.2], r = rng(21), n = Math.ceil((H * 2) / step);
    const R = rows.length;
    for (let side = 0; side < 4; side++) {
      const ry = side * PI / 2;
      const co = Math.cos(ry), si = Math.sin(ry);
      m.at(0, 0, 0, ry);
      const P = rows.map((y, j) => Array.from({ length: n + 1 }, (_, i) => {
        const x = H - (i / n) * 2 * H, ends = i === 0 || i === n;
        const jitterX = ends ? 0 : (r() - 0.5) * 1.1;
        const jitterY = (j && j < 5 ? (r() - 0.5) * 0.9 : 0) + (j === 5 ? r() * 1.2 : 0);
        const z = -H + (ends ? 0 : 0.14) - (j > 0 ? r() * 0.45 + j * 0.08 : 0);
        return [x + jitterX, y + jitterY, z];
      }));
      // Compute smooth averaged vertex normals in world space to eliminate faceted triangles
      const N = Array.from({ length: R }, () => Array.from({ length: n + 1 }, () => [0, 0, 0]));
      for (let j = 0; j < R; j++) {
        for (let i = 0; i <= n; i++) {
          const left = P[j][Math.max(0, i - 1)], right = P[j][Math.min(n, i + 1)];
          const down = P[Math.max(0, j - 1)][i], up = P[Math.min(R - 1, j + 1)][i];
          const tx = right[0] - left[0], ty = right[1] - left[1], tz = right[2] - left[2];
          const bx = up[0] - down[0], by = up[1] - down[1], bz = up[2] - down[2];
          // Outward cliff normal points toward +Z in local frame
          let nx = by * tz - bz * ty, ny = bz * tx - bx * tz, nz = bx * ty - by * tx;
          const l = Math.hypot(nx, ny, nz) || 1;
          nx /= l; ny /= l; nz /= l;
          N[j][i] = [nx * co + nz * si, ny, nz * co - nx * si];
        }
      }
      for (let j = 0; j < R - 1; j++) {
        for (let i = 0; i < n; i++) {
          const a = P[j][i], b = P[j][i + 1], c = P[j + 1][i + 1], d = P[j + 1][i];
          const na = N[j][i], nb = N[j][i + 1], nc = N[j + 1][i + 1], nd = N[j + 1][i];
          const u0 = i * 0.64, u1 = (i + 1) * 0.64, v0 = j * 0.52, v1 = (j + 1) * 0.52;
          const v = 0.86 + r() * 0.22;
          const loC = shade(j < 1 ? 0x7a7868 : 0x9b9684, v);
          const hiC = shade(j >= 4 ? 0x8f8e76 : 0xa39e8c, v);
          m.poly('cliffRock', [b, a, d], [[u1, v0], [u0, v0], [u0, v1]], [loC, loC, hiC], [nb, na, nd]);
          m.poly('cliffRock', [b, d, c], [[u1, v0], [u0, v1], [u1, v1]], [loC, hiC, hiC], [nb, nd, nc]);
        }
      }
      // Mossy cliff rim shelf (shares cliffRock material whose shader blends natural dark moss from above)
      for (let i = 0; i < n; i++) {
        const a = P[5][i], b = P[5][i + 1];
        const backA = [a[0] * (1 + 28 / H), 10.8 + Math.sin(i * 0.45 + side) * 1.4, -H - 28];
        const backB = [b[0] * (1 + 28 / H), 10.8 + Math.sin((i + 1) * 0.45 + side) * 1.4, -H - 28];
        const u0 = i * 0.7, u1 = (i + 1) * 0.7;
        const upN = [0, 1, 0];
        m.poly('cliffRock', [b, a, backA, backB], [[u1, 0], [u0, 0], [u0, 5], [u1, 5]], [lin(0x8a8c72), lin(0x8a8c72), lin(0x6e7658), lin(0x6e7658)], [upN, upN, upN, upN]);
      }
    }
  },
};

/** Stylised duck statue looking to -Z; s = body radius. */
function duck(m, x, y, z, s, c) {
  m.ball('metal', x, y + s * 0.75, z, s, c, 0.78, 10);
  m.ball('metal', x, y + s * 1.75, z - s * 0.55, s * 0.55, c, 1, 10);
  m.tube('metal', [x, y + s * 1.68, z - s * 0.95], [x, y + s * 1.62, z - s * 1.5], s * 0.26, s * 0.14, 7, shade(0xe07a26, 1));
  m.tube('metal', [x, y + s * 0.95, z + s * 0.7], [x, y + s * 1.45, z + s * 1.35], s * 0.4, s * 0.04, 6, c);
  for (const e of [-1, 1]) {
    m.ball('metal', x + e * s * 0.85, y + s * 0.85, z + s * 0.1, s * 0.5, shade(c, 0.86), 0.6, 8);
    m.ball('plain', x + e * s * 0.4, y + s * 1.9, z - s * 0.86, s * 0.09, 0x1c1d20, 1, 5);
  }
}

/** Strings overhead catenary cables between adjacent streetlamps in the city. */
function buildCables(m, map) {
  const lamps = map.props.filter((p) => p.type === 'lamp');
  if (lamps.length < 2) return;
  const paired = new Set();
  m.at();
  for (let i = 0; i < lamps.length; i++) {
    const a = lamps[i];
    for (let j = i + 1; j < lamps.length; j++) {
      const b = lamps[j];
      const dx = b.x - a.x, dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      // Connect lamps along the same street (roughly axis-aligned or nearby corners)
      if (dist < 10 || dist > 38) continue;
      if (Math.min(Math.abs(dx), Math.abs(dz)) > 8.5) continue;
      const key = `${i}:${j}`;
      if (paired.has(key)) continue;
      paired.add(key);
      const y0 = a.y + 4.45, y1 = b.y + 4.45;
      const sag = Math.min(1.5, dist * 0.045);
      const segs = Math.max(5, Math.round(dist / 4));
      let prev = [a.x, y0, a.z];
      for (let s = 1; s <= segs; s++) {
        const t = s / segs;
        const cur = [a.x + dx * t, y0 + (y1 - y0) * t - 4 * sag * t * (1 - t), a.z + dz * t];
        m.tube('plain', prev, cur, 0.016, 0.016, 3, 0x1e2228, { caps: false });
        prev = cur;
      }
    }
  }
}

/** Every file with props registers here; f(mesher, prop, ctx) by the type of the prop, the first one that knows it wins. */
const REGISTRIES = [CAR_PROPS, PROPS, MAP_PROPS, LANDMARK_PROPS, SHOP_PROPS, FRONT_PROPS, INTERIOR_PROPS];
const builderOf = (type) => { for (const set of REGISTRIES) if (set[type]) return set[type]; return null; };

/** (x, z) => does something hang over this place, at most 9 m above the ground? In whole metres. */
export function roofRaster(map) {
  const n = map.half * 2, bits = new Uint8Array(n * n), at = (v) => Math.max(0, Math.min(n - 1, Math.floor(v + map.half)));
  for (const c of map.colliders) {
    if (!c.min || c.max[0] - c.min[0] < 1.5 || c.max[2] - c.min[2] < 1.5) continue;
    const y = map.heightAt((c.min[0] + c.max[0]) / 2, (c.min[2] + c.max[2]) / 2);
    if (c.min[1] < y + 1.9 || c.min[1] > y + 9) continue;
    for (let j = at(c.min[2]), J = at(c.max[2] - 0.01); j <= J; j++) bits.fill(1, j * n + at(c.min[0]), j * n + at(c.max[0] - 0.01) + 1);
  }
  return (x, z) => bits[at(z) * n + at(x)] === 1;
}

/** breathe = optional, returns a promise; awaited every few milliseconds, so that a big map does not block the page. */
export async function buildProps(m, map, ctx, breathe = null) {
  // A landmark alone, as in its test, has neither ground nor colliders
  snowy = !!ctx.city; ctx.posters = map.id !== 'jungle'; ctx.roofed = map.colliders ? roofRaster(map) : () => false; ctx.groundType ??= () => null; ctx.heightAt ??= () => 0; ctx.ponds = map.props.filter(isPond);
  let since = performance.now();
  for (const p of map.props) {
    const f = builderOf(p.type);
    if (!f) continue; // instanced types and the waterfall are drawn elsewhere
    m.at(p.x, p.y, p.z, p.ry, 1);
    f(m, p, ctx);
    if (breathe && performance.now() - since > 12) { await breathe(); since = performance.now(); }
  }
  if (ctx.fronts) await drawFronts(m, ctx.fronts, ctx.frontRects, snowy, breathe);
  if (ctx.city) buildCables(m, map);
  m.at();
}
