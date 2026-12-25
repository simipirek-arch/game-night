// Client visual builders for landmark-specific props (lm_*), drawn into the same Mesher buckets as props.js.
// Local frame: origin at ground/base of the prop, front faces -Z, +X right, +Y up.
// Only uses materials provided by textures.js + mapView.js: plain, plaster, concrete, brick, stone, wood, logs,
// metal, roof, moss, cloth, crate, fencePanel, house, panel, church, sign, glow.

import { lin, mix, shade } from './mesh.js';

const SNOW = 0xf4f8ff, DARK = 0x2b2e35, IRON = 0x454c56, WARM = 0xffd584, GLASS = 0x3b5870, GOLD = 0xe0b23c;
const PI = Math.PI;

/** Flat rectangle facing -Z at depth z. */
const face = (m, mat, x, y, z, w, h, c) => m.poly(mat, [[x + w / 2, y, z], [x - w / 2, y, z], [x - w / 2, y + h, z], [x + w / 2, y + h, z]], null, Array.isArray(c) ? c : lin(c));
const quad = (m, mat, a, b, c, d, col) => m.poly(mat, [a, b, c, d], null, Array.isArray(col) ? col : lin(col));

/**
 * Shared furniture builder (kind: pew, altar, pulpit, confessional, organ, display, bar,
 * cafe_table, vending, pingpong, sofa, bike_rack, desk, luggage, trophy, lockers).
 */
function drawFurniture(m, p) {
  const c = p.c ?? 0x7a5230, d = shade(c, 0.72), l = mix(c, 0xffffff, 0.25);
  switch (p.kind) {
    case 'pew': {
      m.box('wood', 0, 0.44, 0.04, 2.35, 0.07, 0.44, c, { bottom: true });
      m.box('wood', 0, 0.48, 0.26, 2.35, 0.46, 0.07, d, { bottom: true });
      m.box('wood', 0, 0.91, 0.26, 2.4, 0.05, 0.1, l);
      for (const x of [-1.14, 0, 1.14]) m.box('wood', x, 0, 0.05, 0.09, 0.92, 0.56, d);
      m.box('wood', 0, 0.14, -0.22, 2.25, 0.06, 0.16, shade(c, 0.85)); // kneeler bar
      return;
    }
    case 'altar': {
      m.box('stone', 0, 0, 0, 2.75, 0.96, 0.96, 0xd8ceb8);
      m.box('stone', 0, 0.96, 0, 2.9, 0.1, 1.08, 0xeae2d0);
      m.box('cloth', 0, 0.2, -0.49, 2.4, 0.78, 0.04, c); // altar cloth frontal
      m.box('plain', 0, 0.56, -0.52, 0.12, 0.44, 0.03, GOLD);
      m.box('plain', 0, 0.74, -0.52, 0.34, 0.1, 0.03, GOLD);
      // Golden candlesticks & altar cross
      for (const x of [-1.05, -0.65, 0.65, 1.05]) {
        m.cyl('plain', x, 1.06, -0.1, 0.05, 0.34, GOLD, 6);
        m.cyl('plain', x, 1.4, -0.1, 0.025, 0.22, 0xf7f2e4, 6);
        m.ball('glow', x, 1.66, -0.1, 0.055, 0xffd268, 1.3, 4);
      }
      m.box('plain', 0, 1.06, 0.15, 0.1, 0.95, 0.1, GOLD);
      m.box('plain', 0, 1.68, 0.15, 0.54, 0.1, 0.1, GOLD);
      return;
    }
    case 'pulpit': {
      m.cyl('stone', 0, 0, 0, 0.42, 0.78, 0xbeb39e, 8, 0.56);
      m.cyl('wood', 0, 0.78, 0, 0.64, 1.02, c, 8);
      m.cyl('wood', 0, 1.78, 0, 0.72, 0.09, l, 8);
      m.box('cloth', 0, 1.85, -0.46, 0.48, 0.1, 0.28, 0x8f2424);
      m.box('plain', 0, 1.95, -0.46, 0.36, 0.04, 0.22, 0xf2ebd8); // open hymnal
      // Carved oak backpost & overhead sounding-board canopy
      m.box('wood', 0, 1.78, 0.54, 0.18, 1.65, 0.12, d);
      m.cyl('wood', 0, 3.35, 0.05, 0.82, 0.14, d, 8);
      m.cyl('wood', 0, 3.49, 0.05, 0.78, 0.42, c, 8, 0.08);
      m.ball('plain', 0, 3.96, 0.05, 0.12, GOLD, 1, 6);
      return;
    }
    case 'confessional': {
      m.box('wood', 0, 0, 0, 1.05, 2.25, 1.95, c);
      m.box('wood', 0, 2.25, 0, 1.16, 0.14, 2.08, d);
      m.box('cloth', -0.53, 0.05, -0.48, 0.04, 1.95, 0.78, 0x6b2024);
      m.box('cloth', -0.53, 0.05, 0.48, 0.04, 1.95, 0.78, 0x6b2024);
      m.box('plain', -0.54, 1.15, 0, 0.04, 0.45, 0.36, 0x2b241c); // lattice grille
      return;
    }
    case 'organ': {
      m.box('wood', 0, 0, 0, 2.55, 1.25, 1.0, 0x5c3c24);
      m.box('wood', 0, 1.25, 0.1, 2.62, 0.12, 1.1, 0x7a5230);
      m.box('plain', 0, 0.92, -0.52, 1.5, 0.12, 0.24, 0xf2eee4); // keyboard manual
      for (let i = 0; i < 11; i++) {
        const x = -1.1 + i * 0.22, h = 1.25 + (1 - Math.abs(i - 5) / 5) * 0.95;
        m.cyl('metal', x, 1.37, -0.1, 0.07, h, i % 2 ? GOLD : 0xcfc4a0, 6);
      }
      return;
    }
    case 'display': {
      m.box('wood', 0, 0, 0, 2.74, 0.56, 0.86, c);
      m.box('plain', 0, 0.56, 0, 2.76, 0.46, 0.84, 0x8db2c7);
      m.box('plain', 0, 1.0, 0, 2.8, 0.05, 0.88, 0xebe6dc);
      const G = [0xd8442e, 0xe0a526, 0x2f7d4f, 0x2f6db0, 0xf0e2c0];
      for (let i = 0; i < 6; i++) m.box('plain', -1.05 + i * 0.42, 0.62, 0, 0.26, 0.22 + (i % 2) * 0.1, 0.38, G[i % 5]);
      return;
    }
    case 'bar': {
      const w = p.w ?? 3.0;
      m.box('wood', 0, 0, 0, w, 1.0, 0.88, c);
      m.box('stone', 0, 1.0, -0.05, w + 0.12, 0.08, 1.0, 0xe6dfd0);
      m.box('plain', 0, 0.12, -0.45, w - 0.16, 0.08, 0.06, IRON); // footrest
      for (let i = 0; i < 3; i++) m.cyl('metal', -w * 0.3 + i * w * 0.3, 1.08, 0.1, 0.07, 0.34, 0xd0d5dc, 6);
      m.box('glow', -w * 0.22, 1.08, -0.12, 0.6, 0.32, 0.4, 0xffe49e); // illuminated pastry/food warmer
      return;
    }
    case 'cafe_table': {
      m.cyl('plain', 0, 0, 0, 0.32, 0.06, IRON, 8);
      m.cyl('plain', 0, 0.06, 0, 0.06, 0.68, IRON, 6);
      m.box('wood', 0, 0.72, 0, 1.15, 0.06, 1.15, c, { bottom: true });
      for (const [sx, sz] of [[-0.58, 0], [0.58, 0], [0, -0.58], [0, 0.58]]) {
        m.box('wood', sx, 0.42, sz, 0.38, 0.05, 0.38, d, { bottom: true });
        m.box('plain', sx, 0, sz, 0.06, 0.42, 0.06, IRON);
      }
      return;
    }
    case 'vending': {
      m.box('metal', 0, 0, 0, 0.86, 1.98, 1.16, c);
      m.box('glow', 0, 0.62, -0.59, 0.66, 1.12, 0.03, 0xffe9b5);
      for (let r = 0; r < 4; r++) {
        face(m, 'plain', 0, 0.72 + r * 0.27, -0.612, 0.62, 0.03, DARK);
        for (let i = 0; i < 4; i++) face(m, 'plain', -0.22 + i * 0.145, 0.76 + r * 0.27, -0.615, 0.09, 0.16, [0xc8372d, 0x2f7d4f, 0xe0a526, 0x2f6db0][(r + i) % 4]);
      }
      m.box('plain', 0, 0.2, -0.59, 0.62, 0.28, 0.04, DARK); // dispenser slot
      return;
    }
    case 'pingpong': {
      m.box('wood', 0, 0.72, 0, 2.68, 0.06, 1.48, c, { bottom: true });
      m.box('plain', 0, 0.785, 0, 2.64, 0.01, 0.03, 0xf4f4f0);
      m.box('cloth', 0, 0.78, 0, 0.03, 0.16, 1.54, 0xf2f2ec); // net
      for (const x of [-1.1, 1.1]) for (const z of [-0.55, 0.55]) m.box('plain', x, 0, z, 0.07, 0.72, 0.07, IRON);
      return;
    }
    case 'sofa': {
      m.box('cloth', 0, 0.14, 0.04, 2.15, 0.34, 0.86, c);
      m.box('cloth', 0, 0.44, 0.34, 2.15, 0.44, 0.24, d);
      for (const x of [-0.98, 0.98]) m.box('cloth', x, 0.14, 0.04, 0.2, 0.52, 0.88, d);
      for (const x of [-0.95, 0.95]) for (const z of [-0.32, 0.38]) m.box('wood', x, 0, z, 0.07, 0.14, 0.07, 0x4f3520);
      return;
    }
    case 'bike_rack': {
      m.box('metal', 0, 0, 0, 2.95, 0.08, 0.9, IRON);
      for (let i = 0; i < 5; i++) {
        const x = -1.2 + i * 0.6;
        m.box('metal', x, 0.08, -0.35, 0.05, 0.68, 0.05, 0x9aa3ad);
        m.box('metal', x, 0.08, 0.35, 0.05, 0.68, 0.05, 0x9aa3ad);
        m.box('metal', x, 0.72, 0, 0.05, 0.05, 0.75, 0x9aa3ad);
        if (i % 2 === 0) {
          // Parked bicycle silhouette
          const bc = [0xc8372d, 0x2f6db0, 0x2f7d4f][i >> 1];
          m.cyl('plain', x + 0.14, 0.32, -0.32, 0.3, 0.06, DARK, 8);
          m.cyl('plain', x + 0.14, 0.32, 0.38, 0.3, 0.06, DARK, 8);
          m.tube('plain', [x + 0.14, 0.34, -0.32], [x + 0.14, 0.76, 0.05], 0.025, 0.025, 4, bc);
          m.tube('plain', [x + 0.14, 0.34, 0.38], [x + 0.14, 0.76, 0.05], 0.025, 0.025, 4, bc);
        }
      }
      return;
    }
    case 'desk': {
      const w = p.w ?? 2.1, dd = p.d ?? 0.78;
      m.box('wood', 0, 0.72, 0, w, 0.07, dd, c, { bottom: true });
      for (const x of [-w * 0.45, w * 0.45]) m.box('wood', x, 0, 0, 0.12, 0.72, dd - 0.06, d);
      m.box('wood', 0, 0.12, dd * 0.42, w - 0.25, 0.6, 0.06, d);
      // Warm desk lamp + vintage monitor/radio
      m.box('plain', -w * 0.22, 0.79, 0.02, 0.44, 0.34, Math.min(0.3, dd * 0.7), 0x3b4048);
      m.box('glow', -w * 0.22, 0.84, -Math.min(0.16, dd * 0.36), 0.34, 0.22, 0.02, 0x8ce8ff);
      m.cyl('plain', w * 0.28, 0.79, 0, 0.08, 0.28, IRON, 6);
      m.ball('glow', w * 0.28, 1.12, 0, 0.1, WARM, 0.8, 5);
      return;
    }
    case 'luggage': {
      m.box('metal', 0, 0.14, 0, 2.1, 0.08, 0.92, IRON);
      for (const x of [-0.85, 0.85]) for (const z of [-0.34, 0.34]) m.cyl('plain', x, 0, z, 0.08, 0.14, DARK, 6);
      m.box('metal', -0.98, 0.22, 0, 0.06, 0.85, 0.9, IRON);
      m.box('cloth', -0.35, 0.22, 0, 0.75, 0.52, 0.56, 0x7c3b2a);
      m.box('cloth', 0.45, 0.22, 0.06, 0.62, 0.42, 0.46, 0x2f5a7a);
      m.box('crate', 0.15, 0.64, -0.05, 0.58, 0.36, 0.44, 0xc2935b);
      return;
    }
    case 'trophy': {
      m.box('wood', 0, 0, 0, 0.86, 0.65, 1.56, 0x5c3c24);
      m.box('plain', 0, 0.65, 0, 0.82, 1.05, 1.5, 0x8bb0c2);
      m.box('wood', 0, 1.7, 0, 0.92, 0.1, 1.62, 0x4a2f1c);
      for (const z of [-0.45, 0, 0.45]) {
        m.cyl('plain', 0, 0.7, z, 0.1, 0.16, DARK, 6);
        m.cyl('glow', 0, 0.86, z, 0.05, 0.28, GOLD, 8, 0.15);
      }
      return;
    }
    case 'lockers': {
      m.box('metal', 0, 0, 0, 4.75, 1.88, 0.66, c);
      for (let i = 0; i < 8; i++) {
        const x = -2.08 + i * 0.59;
        m.box('metal', x, 0.06, -0.34, 0.52, 1.76, 0.03, i % 2 ? c : l);
        m.box('plain', x, 1.56, -0.36, 0.34, 0.12, 0.02, DARK); // vents
        m.box('plain', x + 0.18, 1.0, -0.36, 0.04, 0.14, 0.03, 0xd8dde4);
      }
      return;
    }
    default: {
      m.box('wood', 0, 0, 0, 1.2, 0.8, 0.8, c);
    }
  }
}

export const LANDMARK_PROPS = {
  /** Hollow perimeter architectural trim band / cornice, or octagonal column. */
  lm_trim(m, p, ctx) {
    const c = p.c ?? 0xc4b79f;
    if (p.pillar) {
      m.box('stone', 0, 0, 0, p.w + 0.18, 0.55, p.d + 0.18, shade(c, 0.85));
      m.cyl('stone', 0, 0.55, 0, p.w * 0.48, p.h - 1.05, c, 8, p.w * 0.45);
      m.box('stone', 0, p.h - 0.5, 0, p.w + 0.22, 0.5, p.d + 0.22, mix(c, 0xffffff, 0.18), { bottom: true });
      return;
    }
    const top = p.snow && ctx.city ? { top: ['plain', SNOW], bottom: true } : { bottom: true };
    const t = 0.22, hw = p.w / 2, hd = p.d / 2;
    // Draw 4 thin perimeter strips so interior rooms/atria stay visually unobstructed
    m.box('stone', 0, 0, -hd + t / 2, p.w, p.h, t, c, top);
    m.box('stone', 0, 0, hd - t / 2, p.w, p.h, t, c, top);
    m.box('stone', -hw + t / 2, 0, 0, t, p.h, Math.max(0.1, p.d - t * 2), c, top);
    m.box('stone', hw - t / 2, 0, 0, t, p.h, Math.max(0.1, p.d - t * 2), c, top);
  },

  /** Recessed architectural window with sill, deep jambs, mullions and glowing/sky glass. */
  lm_window(m, p, ctx) {
    const w = p.w ?? 1.8, h = p.h ?? 2.2, d = p.d ?? 0.22, frame = p.c ?? 0xe8e0cf;
    const glassMat = p.lit ? 'glow' : 'plain';
    const glassCol = p.lit ? (p.style === 'gothic' ? 0xf2b955 : 0xffe09c) : GLASS;
    // Outer stone sill & lintel projecting towards -Z
    m.box('stone', 0, -0.12, -d * 0.55, w + 0.3, 0.14, d + 0.12, shade(frame, 0.88), ctx.city ? { top: ['plain', SNOW], bottom: true } : { bottom: true });
    m.box('stone', 0, h, -d * 0.5, w + 0.26, 0.16, d + 0.08, frame, { bottom: true });
    // Deep side jambs
    for (const s of [-1, 1]) m.box('stone', s * (w / 2 + 0.07), 0, -d * 0.45, 0.14, h, d, shade(frame, 0.92));
    // Recessed pane
    face(m, glassMat, 0, 0.02, -d * 0.15, w - 0.04, h - 0.04, glassCol);
    // Mullions / tracery
    const cols = p.style === 'shop' ? 3 : 2;
    for (let i = 1; i < cols; i++) {
      const mx = -w / 2 + (i * w) / cols;
      m.box('plain', mx, 0, -d * 0.24, 0.07, h, 0.07, p.style === 'shop' ? IRON : frame);
    }
    const rows = p.style === 'gothic' ? 3 : 2;
    for (let j = 1; j < rows; j++) {
      const my = (j * h) / rows;
      m.box('plain', 0, my, -d * 0.24, w, 0.06, 0.06, p.style === 'shop' ? IRON : frame);
    }
    // Pointed or rounded arch cap
    if (p.style === 'gothic' || p.style === 'arch') {
      const peak = p.style === 'gothic' ? w * 0.52 : w * 0.34;
      m.poly(glassMat, [[w / 2, h, -d * 0.15], [-w / 2, h, -d * 0.15], [0, h + peak, -d * 0.15]], null, lin(p.style === 'gothic' ? 0xd96b38 : glassCol));
      m.tube('stone', [-w / 2 - 0.08, h + 0.04, -d * 0.45], [0, h + peak + 0.14, -d * 0.45], 0.11, 0.11, 5, frame);
      m.tube('stone', [w / 2 + 0.08, h + 0.04, -d * 0.45], [0, h + peak + 0.14, -d * 0.45], 0.11, 0.11, 5, frame);
    }
  },

  /** Warm interior/exterior sconce, hanging pendant globe, or ceiling fluorescent strip. */
  lm_lantern(m, p) {
    if (p.style === 'strip') {
      const len = p.len ?? 1.6;
      m.box('plain', 0, -0.04, 0, len + 0.1, 0.05, 0.2, IRON, { bottom: true });
      m.box('glow', 0, -0.09, 0, len, 0.05, 0.14, 0xfff0c8, { bottom: true });
      return;
    }
    if (p.style === 'pendant') {
      const drop = p.drop ?? 0.45, yBot = -drop - 0.08, yTop = -drop + 0.06, r = 0.24;
      m.cyl('plain', 0, -drop, 0, 0.024, drop, IRON, 5);
      // Outer dark round 8-sided cone shade + matching warm downward-facing inner cone (ny < 0, zero flat diamond plate!)
      m.cyl('plain', 0, yBot, 0, r, yTop - yBot, DARK, 8, 0.055);
      const topIn = [0, yTop - 0.015, 0], rim = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * PI * 2;
        rim.push([Math.cos(a) * (r + 0.004), yBot - 0.002, Math.sin(a) * (r + 0.004)]);
      }
      for (let i = 0; i < 8; i++) m.poly('plain', [rim[i], rim[(i + 1) % 8], topIn], null, lin(0xffe6ad));
      m.ball('glow', 0, yBot - 0.05, 0, 0.13, WARM, 0.9, 6);
      return;
    }
    // Wall sconce projecting toward -Z
    m.box('plain', 0, -0.15, -0.04, 0.16, 0.36, 0.08, IRON);
    m.box('plain', 0, 0.04, -0.18, 0.06, 0.06, 0.28, IRON);
    m.cyl('glow', 0, -0.18, -0.28, 0.09, 0.24, WARM, 6, 0.13);
    m.cyl('plain', 0, 0.06, -0.28, 0.16, 0.1, DARK, 6, 0.02);
  },

  /** Stone planter box with winter evergreen foliage tufts. */
  lm_planter(m, p, ctx) {
    const w = p.w ?? 1.4, d = p.d ?? 1.4, h = p.h ?? 0.72;
    m.box('stone', 0, 0, 0, w, h, d, 0xbab4a8);
    m.box('stone', 0, h - 0.1, 0, w + 0.12, 0.12, d + 0.12, 0xd4cec2);
    m.box('plain', 0, h - 0.02, 0, w - 0.16, 0.04, d - 0.16, 0x4f3d2c);
    m.ball('moss', 0, h + 0.28, 0, Math.min(w, d) * 0.36, 0x2f5a38, 0.85, 7);
    if (ctx.city) m.ball('plain', 0, h + 0.45, 0, Math.min(w, d) * 0.26, SNOW, 0.45, 6);
  },

  lm_furniture: drawFurniture,

  /** Gothic pointed-arch stone portal frame (front faces -Z). */
  lm_gothic_arch(m, p) {
    const w = p.w ?? 3.2, h = p.h ?? 4.2, d = p.d ?? 0.5, c = p.c ?? 0xc4b79f;
    const hw = w / 2, spring = h * 0.68;
    for (const s of [-1, 1]) {
      m.box('stone', s * (hw + 0.22), 0, 0, 0.44, spring, d, c);
      m.box('stone', s * (hw + 0.28), 0, 0, 0.56, 0.5, d + 0.14, shade(c, 0.82));
      m.tube('stone', [s * (hw + 0.16), spring, 0], [0, h + 0.15, 0], 0.26, 0.22, 6, c);
      m.tube('stone', [s * (hw + 0.35), spring + 0.1, -d * 0.25], [0, h + 0.45, -d * 0.25], 0.15, 0.12, 5, mix(c, 0xffffff, 0.2));
    }
    m.box('stone', 0, h + 0.35, -d * 0.25, 0.22, 0.48, 0.22, GOLD); // finial cross base
  },

  /** Circular Gothic stained-glass rose window facing -Z. */
  lm_rose_window(m, p) {
    const r = p.r ?? 1.9, seg = 12;
    const cols = [0xd9483b, 0xf2b944, 0x3b78b8, 0xe87b35];
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * PI * 2, a1 = ((i + 1) / seg) * PI * 2;
      const p0 = [Math.cos(a0) * r, Math.sin(a0) * r, -0.06], p1 = [Math.cos(a1) * r, Math.sin(a1) * r, -0.06];
      m.poly('glow', [[0, 0, -0.06], p1, p0], null, lin(cols[i % cols.length]));
      m.tube('stone', [Math.cos(a0) * r, Math.sin(a0) * r, -0.12], [Math.cos(a1) * r, Math.sin(a1) * r, -0.12], 0.14, 0.14, 5, 0xbfb29a, { caps: false });
      m.tube('stone', [0, 0, -0.1], [Math.cos(a0) * r, Math.sin(a0) * r, -0.1], 0.05, 0.05, 4, 0x3b3530, { caps: false });
    }
    m.tube('glow', [0, 0, -0.08], [0, 0, -0.14], r * 0.24, r * 0.24, 10, 0xffe48a);
  },

  /** Overhead Gothic stone vaulting ribs & timber nave trusses (visual overhead). */
  lm_church_vault(m, p) {
    const w = p.w ?? 13.6, l = p.l ?? 17.0, h = p.h ?? 2.2, bays = p.bays ?? 4, c = p.c ?? 0xbfb29a;
    for (let i = 0; i <= bays; i++) {
      const z = -l / 2 + (i * l) / bays;
      m.tube('stone', [-w / 2, 0, z], [0, h, z], 0.2, 0.18, 5, c);
      m.tube('stone', [w / 2, 0, z], [0, h, z], 0.2, 0.18, 5, c);
      m.box('wood', 0, 0.25, z, w, 0.24, 0.22, 0x5c3c24, { bottom: true });
    }
    m.tube('stone', [0, h, -l / 2], [0, h, l / 2], 0.18, 0.18, 5, c);
  },

  /** Steep copper-green Gothic church spire with 4 corner pinnacles & golden cross. */
  lm_spire(m, p, ctx) {
    const w = p.w ?? 7.6, h = p.h ?? 10.0, c = p.c ?? 0x4e7c6d;
    // Octagonal main spire tapering to peak
    m.cyl('roof', 0, 0, 0, w * 0.52, h * 0.84, c, 8, 0.18);
    if (ctx.city) m.cyl('plain', 0, h * 0.56, 0, w * 0.2, h * 0.28, SNOW, 8, 0.12);
    // 4 Corner Gothic stone pinnacles
    const off = w * 0.44;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      m.box('stone', sx * off, 0, sz * off, 0.72, 1.8, 0.72, 0xc8bca6);
      m.cyl('roof', sx * off, 1.8, sz * off, 0.44, 1.8, shade(c, 0.9), 4, 0.04);
    }
    // Finial orb & golden cross at the summit
    const top = h * 0.84;
    m.ball('plain', 0, top + 0.15, 0, 0.3, GOLD, 1, 7);
    m.box('plain', 0, top + 0.25, 0, 0.14, h * 0.16, 0.14, GOLD);
    m.box('plain', 0, top + h * 0.11, 0, 0.95, 0.14, 0.14, GOLD);
  },

  /** Hanging bronze belfry bell suspended from an oak yoke beam. */
  lm_bell(m, p) {
    const r = p.r ?? 1.0, h = p.h ?? 1.8;
    m.box('wood', 0, h - 0.12, 0, 3.6, 0.28, 0.28, 0x5c3c24, { bottom: true });
    m.cyl('metal', 0, h * 0.55, 0, r * 0.55, h * 0.4, 0x9c7b38, 12, r * 0.42);
    m.cyl('metal', 0, h * 0.12, 0, r * 0.88, h * 0.45, 0x8a6c2f, 12, r * 0.55);
    m.cyl('metal', 0, 0, 0, r, h * 0.14, 0xb59142, 12, r * 0.88);
    // Clapper hung on the central bell axis, mostly inside the rim, with a visible iron rod
    m.cyl('metal', 0, 0.08, 0, 0.055, h * 0.82, 0x3b352e, 6);
    m.ball('plain', 0, 0.08, 0, 0.17, 0x3b352e, 1, 6);
  },

  /** Stepped Gothic stone buttress (projects outward toward -Z). */
  lm_buttress(m, p, ctx) {
    const w = p.w ?? 0.7, h = p.h ?? 7.6, d = p.d ?? 0.7, c = p.c ?? 0xbfb29a;
    const snow = ctx.city ? { top: ['plain', SNOW] } : {};
    m.box('stone', 0, 0, 0, w, h * 0.42, d, shade(c, 0.92), snow);
    m.box('stone', 0, h * 0.42, d * 0.14, w * 0.88, h * 0.34, d * 0.72, c, snow);
    m.box('stone', 0, h * 0.76, d * 0.26, w * 0.74, h * 0.24, d * 0.48, mix(c, 0xffffff, 0.12), snow);
  },

  /** Weathered churchyard gravestone. */
  lm_gravestone(m, p, ctx) {
    const c = [0x8f8c84, 0x7d7a73, 0x9e988e][(p.v || 0) % 3];
    m.box('stone', 0, 0, 0, 0.72, 0.22, 0.32, shade(c, 0.8));
    m.box('stone', 0, 0.22, 0, 0.58, 0.86, 0.18, c, ctx.city ? { top: ['plain', SNOW] } : {});
    if ((p.v || 0) === 1) {
      m.box('plain', 0, 1.08, 0, 0.08, 0.38, 0.08, IRON);
      m.box('plain', 0, 1.28, 0, 0.28, 0.07, 0.07, IRON);
    }
  },

  /** Vaulted glass-and-steel shopping mall atrium skylight dome. */
  lm_mall_skylight(m, p) {
    const w = p.w ?? 15.0, l = p.l ?? 11.0, h = p.h ?? 2.8, seg = 6;
    const hw = w / 2, hl = l / 2;
    const archY = (t) => Math.sin(t * PI) * h;
    const archZ = (t) => -hl + t * l;
    for (let i = 0; i < seg; i++) {
      const t0 = i / seg, t1 = (i + 1) / seg;
      const y0 = archY(t0), y1 = archY(t1), z0 = archZ(t0), z1 = archZ(t1);
      const col = i % 2 ? 0xa9cde0 : 0xbad9e8;
      quad(m, 'plain', [-hw, y0, z0], [hw, y0, z0], [hw, y1, z1], [-hw, y1, z1], col);
      quad(m, 'plain', [hw, y0, z0], [-hw, y0, z0], [-hw, y1, z1], [hw, y1, z1], shade(col, 0.85));
      for (let b = 0; b <= 4; b++) {
        const bx = -hw + (b * w) / 4;
        m.tube('metal', [bx, y0, z0], [bx, y1, z1], 0.09, 0.09, 4, IRON, { caps: false });
      }
    }
    // End glazing gables (double-sided so visible from inside atrium and outside)
    for (const sx of [-hw, hw]) {
      for (let i = 0; i < seg; i++) {
        const t0 = i / seg, t1 = (i + 1) / seg;
        const pts = [[sx, 0, archZ(t0)], [sx, 0, archZ(t1)], [sx, archY(t1), archZ(t1)], [sx, archY(t0), archZ(t0)]];
        m.poly('plain', pts, null, lin(0x8cb3c7));
        m.poly('plain', pts.slice().reverse(), null, lin(0x7aa2b8));
      }
    }
  },

  /** Modern cantilevered glass-and-steel mall entrance canopy (projects toward -Z). */
  lm_mall_canopy(m, p, ctx) {
    const w = p.w ?? 7.4, d = p.d ?? 1.5;
    m.box('metal', 0, 0, 0, w, 0.16, d, IRON, ctx.city ? { top: ['plain', SNOW], bottom: true } : { bottom: true });
    m.box('plain', 0, 0.04, 0, w - 0.3, 0.1, d - 0.25, 0x8bb8cf, { bottom: true });
    for (const x of [-w * 0.32, 0, w * 0.32]) m.box('glow', x, -0.03, 0, 0.7, 0.04, 0.24, WARM, { bottom: true });
  },

  /** Escalator side balustrades, rubber handrails and glowing step-edge lights (rises toward -Z). */
  lm_escalator(m, p) {
    const w = p.w ?? 2.2, l = p.l ?? 7.2, h = p.h ?? 4.0, hw = w / 2, hl = l / 2;
    for (const s of [-1, 1]) {
      const x = s * (hw + 0.06);
      // Side balustrade glass & steel skirting
      quad(m, 'metal', [x, 0, hl], [x, h, -hl], [x, h + 0.95, -hl], [x, 0.95, hl], 0x7b98ad);
      quad(m, 'metal', [x, 0.95, hl], [x, h + 0.95, -hl], [x, h, -hl], [x, 0, hl], 0x5c7485);
      // Black moving rubber handrail tube
      m.tube('plain', [x, 0.98, hl + 0.2], [x, h + 0.98, -hl - 0.2], 0.065, 0.065, 6, DARK);
      // Warm LED accent strip along skirt
      m.tube('glow', [s * (hw - 0.02), 0.14, hl], [s * (hw - 0.02), h + 0.14, -hl], 0.03, 0.03, 4, 0xffd275, { caps: false });
    }
  },

  /** Central mall atrium coffee & donut kiosk. */
  lm_mall_kiosk(m, p) {
    const w = p.w ?? 3.6, d = p.d ?? 2.8;
    m.box('wood', 0, 0, 0, w, 0.98, d, 0x7a4e2c);
    m.box('stone', 0, 0.98, 0, w + 0.14, 0.08, d + 0.14, 0xeee6d6);
    for (const sx of [-w / 2 + 0.12, w / 2 - 0.12]) for (const sz of [-d / 2 + 0.12, d / 2 - 0.12]) {
      m.box('metal', sx, 1.06, sz, 0.1, 1.55, 0.1, IRON);
    }
    m.box('wood', 0, 2.55, 0, w + 0.24, 0.22, d + 0.24, 0x5a341c, { bottom: true });
    // Pastry case & espresso machine on counter
    m.box('glow', -0.75, 1.06, -0.7, 1.1, 0.42, 0.65, 0xffe49e);
    m.box('metal', 0.85, 1.06, 0.2, 0.72, 0.48, 0.56, 0xb5bcc4);
    for (const x of [-1.1, 0, 1.1]) m.ball('glow', x, 2.48, -d / 2, 0.09, WARM, 1, 5);
  },

  /** Illuminated interior shopping centre storefront alcove (back at z=0, projects toward -Z). */
  lm_shopfront_in(m, p) {
    const w = p.w ?? 5.4, h = p.h ?? 3.3, c = p.c ?? 0x26547c;
    m.box('plain', 0, h - 0.42, -0.18, w, 0.42, 0.36, c, { bottom: true });
    for (const s of [-1, 1]) m.box('plain', s * (w / 2 - 0.14), 0, -0.16, 0.28, h, 0.32, shade(c, 0.8));
    face(m, 'glow', 0, 0.1, -0.06, w - 0.6, h - 0.56, 0xffe4ab);
    // Shelving & colourful merchandise silhouettes inside window
    const G = [0xd8442e, 0xe0a526, 0x2f7d4f, 0x2f6db0, 0xf2f0e6];
    for (let r = 0; r < 3; r++) {
      const y = 0.65 + r * 0.72;
      m.box('wood', 0, y, -0.16, w - 0.7, 0.06, 0.24, 0x5c3c24);
      for (let i = 0; i < 5; i++) {
        m.box('plain', -w * 0.35 + i * (w * 0.7 / 4), y + 0.06, -0.18, 0.38, 0.28 + ((i + r) % 3) * 0.09, 0.18, G[(i + r) % 5]);
      }
    }
  },

  /** Prefab panelák loggia balustrade & flower box (front faces -Z). */
  lm_panel_balcony(m, p, ctx) {
    const w = p.w ?? 5.5, h = p.h ?? 1.1, c = p.c ?? 0xc97458;
    m.box('concrete', 0, -0.14, -0.45, w + 0.1, 0.14, 0.9, 0xb8b5ae, { bottom: true });
    m.box('metal', 0, 0.06, -0.82, w, h - 0.12, 0.08, c);
    m.box('plain', 0, h - 0.04, -0.82, w + 0.08, 0.07, 0.12, 0xe6e4de, ctx.city ? { top: ['plain', SNOW] } : {});
    for (const s of [-1, 1]) m.box('concrete', s * (w / 2), 0, -0.45, 0.14, h, 0.9, 0xb8b5ae);
    // Geranium / winter planter box on rail
    m.box('plain', -0.9, h - 0.18, -0.92, 0.9, 0.18, 0.2, 0x7c3b2a);
    m.ball('moss', -0.9, h + 0.04, -0.92, 0.16, 0x3b6334, 0.6, 5);
  },

  /** Iconic Czech courtyard steel carpet-beating frame (klepač na koberce) with hanging rug. */
  lm_klepac(m) {
    for (const s of [-1, 1]) m.cyl('metal', s * 1.32, 0, 0, 0.055, 2.05, 0x627380, 7);
    m.tube('metal', [-1.35, 2.04, 0], [1.35, 2.04, 0], 0.055, 0.055, 7, 0x627380);
    m.tube('metal', [-1.32, 1.32, 0], [1.32, 1.32, 0], 0.035, 0.035, 6, 0x627380);
    // Hanging patterned Czech rug draped over the crossbar
    m.box('cloth', 0.2, 0.85, -0.07, 1.35, 1.16, 0.04, 0xa8322c);
    m.box('cloth', 0.2, 0.85, 0.07, 1.35, 1.16, 0.04, 0x8a2824);
    m.box('cloth', 0.2, 1.25, -0.095, 0.95, 0.45, 0.02, 0xe0b248);
  },

  /** Rooftop steel TV aerial mast with Yagi antennas & red warning beacon. */
  lm_antenna(m, p) {
    const h = p.h ?? 4.2;
    m.cyl('metal', 0, 0, 0, 0.07, h, 0x9aa3ad, 7, 0.035);
    for (const y of [h * 0.52, h * 0.76]) {
      m.tube('metal', [-1.1, y, 0], [1.1, y, 0], 0.025, 0.025, 4, 0xd0d5dc);
      for (const x of [-0.9, -0.45, 0.45, 0.9]) m.tube('metal', [x, y, -0.35], [x, y, 0.35], 0.018, 0.018, 4, 0xd0d5dc);
    }
    m.ball('glow', 0, h + 0.1, 0, 0.12, 0xff3b30, 1, 5);
  },

  /** Rooftop HVAC / ventilation box with fan grille & insulated ducting. */
  lm_hvac(m, p, ctx) {
    const w = p.w ?? 2.2, h = p.h ?? 1.4, d = p.d ?? 1.8;
    m.box('metal', 0, 0, 0, w, h, d, 0x9ca4ad, ctx.city ? { top: ['plain', SNOW] } : {});
    m.box('plain', 0, 0.25, -d / 2 - 0.02, w * 0.72, h * 0.56, 0.04, 0x3b424a);
    for (let i = 0; i < 4; i++) m.box('metal', 0, 0.34 + i * (h * 0.14), -d / 2 - 0.04, w * 0.66, 0.04, 0.04, 0x7b838c);
    m.cyl('metal', w * 0.25, h, 0, 0.36, 0.22, 0x5c646d, 10);
  },

  /** Vintage Czech ČSD 810 crimson-and-cream motorák locomotive/cab (front faces -Z). */
  lm_train_loco(m, p, ctx) {
    const len = p.len ?? 7.4, c = p.c ?? 0xb52b27, c2 = p.c2 ?? 0xf0e3c2, hl = len / 2;
    // Undercarriage, bogies & buffers
    m.box('plain', 0, 0.1, 0, 2.3, 0.52, len - 0.4, DARK);
    for (const s of [-1, 1]) {
      for (const z of [-hl + 1.4, hl - 1.4]) m.tube('plain', [s * 0.92, 0.04, z], [s * 1.14, 0.04, z], 0.34, 0.34, 10, IRON);
      m.tube('plain', [s * 0.72, 0.45, -hl], [s * 0.72, 0.45, -hl - 0.34], 0.14, 0.16, 6, IRON);
    }
    // Iconic red lower body, cream window band, red upper frieze & corrugated silver roof
    m.box('metal', 0, 0.62, 0, 2.56, 1.05, len, c);
    m.box('metal', 0, 1.67, 0, 2.58, 1.05, len, c2);
    m.box('metal', 0, 2.72, 0, 2.56, 0.32, len, c);
    m.box('metal', 0, 3.04, 0, 2.48, 0.22, len - 0.1, 0x8f949c, ctx.city ? { top: ['plain', SNOW] } : {});
    // Front cab windscreens, warm headlights & yellow warning stripe
    face(m, 'plain', -0.58, 1.78, -hl - 0.02, 0.92, 0.82, 0x263848);
    face(m, 'plain', 0.58, 1.78, -hl - 0.02, 0.92, 0.82, 0x263848);
    m.box('plain', 0, 0.82, -hl - 0.02, 2.46, 0.22, 0.04, 0xf2c230);
    for (const sx of [-0.82, 0.82]) m.ball('glow', sx, 1.24, -hl - 0.04, 0.16, 0xfff0b5, 1, 6);
    m.ball('glow', 0, 2.84, -hl - 0.04, 0.13, 0xfff0b5, 1, 6);
    // Side windows along both flanks
    for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) {
      m.box('glow', s * 1.3, 1.78, i * 1.25, 0.04, 0.78, 0.88, 0xffdf9a);
    }
  },

  /** Walkable passenger coach exterior livery bands, windows, bogies & interior ceiling lamps (length along X). */
  lm_train_coach(m, p) {
    const c2 = p.c2 ?? 0xf0e3c2;
    // Bogie wheels under floor
    for (const s of [-1, 1]) for (const x of [-4.6, -3.2, 3.2, 4.6]) {
      m.tube('plain', [x, 0.04, s * 0.92], [x, 0.04, s * 1.14], 0.34, 0.34, 8, IRON);
    }
    // Cream window bands on solid wall segments (respecting open doors at x in [-4.0,-2.2] and [2.2,4.0]!)
    const segs = [[-5.8, -4.05], [-2.15, 2.15], [4.05, 5.8]];
    for (const [x0, x1] of segs) {
      const cx = (x0 + x1) / 2, sw = x1 - x0;
      for (const sz of [-1.32, 1.32]) {
        m.box('plain', cx, 1.48, sz, sw, 0.95, 0.04, c2);
        m.box('glow', cx, 1.62, sz + Math.sign(sz) * 0.02, sw - 0.28, 0.65, 0.03, 0xffe29e);
      }
    }
    // Interior overhead ceiling lamps & luggage racks (high at y = 2.6..3.05, clear of players!)
    for (const lx of [-4.6, 0, 4.6]) m.box('glow', lx, 3.04, 0, 1.2, 0.05, 0.18, WARM, { bottom: true });
    for (const sz of [-1.04, 1.04]) m.box('metal', 0, 2.58, sz, 4.0, 0.05, 0.32, 0x9aa3ad, { bottom: true });
  },

  /** Riveted cast-iron railway platform canopy brackets & hanging station lanterns. */
  lm_station_canopy(m, p) {
    const w = p.w ?? 16.8, d = p.d ?? 3.4;
    for (const x of [-6.9, -0.9, 5.1, 8.0]) {
      m.cyl('metal', x, 0, -0.5, 0.13, 3.35, IRON, 8);
      m.tube('metal', [x, 2.5, -0.5], [x, 3.3, -d / 2 + 0.1], 0.06, 0.06, 5, IRON);
      m.tube('metal', [x, 2.5, -0.5], [x, 3.3, d / 2 - 0.1], 0.06, 0.06, 5, IRON);
    }
    for (const x of [-4.0, 2.0]) {
      m.box('plain', x, 3.05, 0, 0.18, 0.28, 0.18, IRON);
      m.ball('glow', x, 2.95, 0, 0.16, WARM, 0.9, 6);
    }
  },

  /** Overhead steel lattice-truss pedestrian overpass frame (clear 2.8 m inside). */
  lm_footbridge_truss(m, p) {
    const w = p.w ?? 2.4, l = p.l ?? 10.0, h = p.h ?? 2.9, c = p.c ?? IRON;
    const hw = w / 2 - 0.06, hl = l / 2, bays = 5;
    for (const s of [-1, 1]) {
      m.box('metal', s * hw, h, 0, 0.12, 0.12, l, c, { bottom: true });
      for (let i = 0; i <= bays; i++) {
        const z = -hl + (i * l) / bays;
        m.box('metal', s * hw, 0, z, 0.12, h, 0.12, c);
        if (i < bays) {
          const z2 = -hl + ((i + 1) * l) / bays;
          m.tube('metal', [s * hw, 0.9, z], [s * hw, h, z2], 0.05, 0.05, 4, shade(c, 1.15), { caps: false });
          m.tube('metal', [s * hw, h, z], [s * hw, 0.9, z2], 0.05, 0.05, 4, shade(c, 1.15), { caps: false });
        }
      }
    }
    for (let i = 0; i <= bays; i++) {
      const z = -hl + (i * l) / bays;
      m.box('metal', 0, h, z, w, 0.12, 0.12, c, { bottom: true });
      if (i % 2 === 1) m.ball('glow', 0, h - 0.12, z, 0.11, WARM, 0.8, 5);
    }
  },

  /** Stepped colourful spectator seating rows over stadium tiers (rises toward +Z, faces -Z). */
  lm_stadium_seats(m, p) {
    const w = p.w ?? 11.4, d = p.d ?? 5.6, h = p.h ?? 3.05, rows = p.rows ?? 6;
    const c1 = p.c1 ?? 0x1f6b3a, c2 = p.c2 ?? 0xf0b92e;
    const segs = 4, sw = (w - 0.6) / segs;
    for (let r = 0; r < rows; r++) {
      const t = (r + 0.5) / rows, y = t * h + 0.04, z = -d / 2 + t * d;
      for (let i = 0; i < segs; i++) {
        const x = -w / 2 + 0.3 + (i + 0.5) * sw, col = (r + i) % 2 === 0 ? c1 : c2;
        m.box('plain', x, y, z, sw - 0.2, 0.14, 0.36, col);
        m.box('plain', x, y + 0.14, z + 0.14, sw - 0.2, 0.26, 0.08, shade(col, 0.85));
      }
    }
  },

  /** Cantilevered grandstand steel-truss roof canopy underside, rafters & club fascia. */
  lm_stadium_roof(m, p) {
    const w = p.w ?? 28.0, d = p.d ?? 15.2, c = p.c ?? 0x1f6b3a, c2 = p.c2 ?? 0xf0b92e;
    // Front club-coloured fascia & gold trim
    m.box('metal', 0, -0.42, -d / 2 + 0.12, w, 0.5, 0.24, c, { bottom: true });
    m.box('plain', 0, -0.46, -d / 2 - 0.01, w, 0.1, 0.06, c2);
    // Exposed steel truss rafters under the canopy
    for (const x of [-12.0, -6.0, 0, 6.0, 12.0]) {
      m.box('metal', x, -0.35, 0, 0.22, 0.35, d - 0.4, IRON, { bottom: true });
      m.tube('metal', [x, -1.6, d / 2 - 0.8], [x, -0.3, -d / 2 + 2.4], 0.1, 0.1, 5, IRON, { caps: false });
    }
    // Warm stadium canopy strip lights
    for (const x of [-9.0, -3.0, 3.0, 9.0]) m.box('glow', x, -0.06, -2.0, 2.2, 0.06, 0.22, WARM, { bottom: true });
  },

  /** Pitch-side team dugout shelter (open toward -Z). */
  lm_dugout(m, p, ctx) {
    const w = p.w ?? 4.6, c = p.c ?? 0x1f6b3a;
    m.box('metal', 0, 0, 0.58, w, 2.05, 0.12, c);
    m.box('metal', 0, 2.05, 0, w + 0.16, 0.14, 1.38, IRON, ctx.city ? { top: ['plain', SNOW], bottom: true } : { bottom: true });
    for (const s of [-1, 1]) m.box('plain', s * (w / 2 - 0.05), 0, 0, 0.08, 2.05, 1.24, 0x8db2c7);
    m.box('wood', 0, 0.44, 0.25, w - 0.36, 0.08, 0.44, 0xb8864c, { bottom: true });
    for (const x of [-w * 0.36, 0, w * 0.36]) m.box('metal', x, 0, 0.25, 0.08, 0.44, 0.36, IRON);
  },

  /** Tall steel stadium floodlight tower with glowing 6-lamp light bank (faces +Z into the stand / -Z). */
  lm_floodlight(m, p) {
    const h = p.h ?? 13.5;
    m.box('concrete', 0, 0, 0, 0.9, 0.7, 0.9, 0x8f9296);
    m.cyl('metal', 0, 0.7, 0, 0.24, h - 1.5, IRON, 8, 0.14);
    // Service platform & head frame
    m.box('metal', 0, h - 1.4, 0, 2.4, 0.12, 0.8, 0x626c76, { bottom: true });
    m.box('metal', 0, h - 1.3, 0.2, 2.5, 1.4, 0.18, DARK);
    // 2x3 glowing stadium floodlamps (facing both ways so dramatic from all angles)
    for (const ly of [h - 1.0, h - 0.35]) for (const lx of [-0.78, 0, 0.78]) {
      m.box('glow', lx, ly, 0.08, 0.52, 0.4, 0.12, 0xfff3cc);
      m.box('glow', lx, ly, 0.32, 0.52, 0.4, 0.12, 0xfff3cc);
    }
  },

  /**
   * Downward-facing pitched roof plank underside, inward-facing gable triangles, and exposed trusses.
   * Local origin sits at the centre of the roof eaves plane (y = 0 at eaves, y = h at ridge).
   */
  lm_roof_underside(m, p) {
    const w = p.w ?? 14.0, l = p.l ?? 18.0, h = p.h ?? 4.2, hw = w / 2, hl = l / 2;
    const c = p.c ?? 0x4b3220, gableC = p.gableC ?? 0xd4c6ae, beamC = p.beamC ?? 0x3b2618;
    const trusses = p.trusses ?? 4, mat = p.mat ?? 'wood', gmat = p.gableMat ?? 'plaster';
    if ((p.ridge ?? 'z') === 'z') {
      // Both slopes face DOWN and INWARD (ny < 0)
      quad(m, mat, [-hw, 0, -hl], [0, h, -hl], [0, h, hl], [-hw, 0, hl], c);
      quad(m, mat, [0, h, -hl], [hw, 0, -hl], [hw, 0, hl], [0, h, hl], shade(c, 0.92));
      // North & South inner gables facing INWARD
      m.poly(gmat, [[-hw, 0, -hl], [hw, 0, -hl], [0, h, -hl]], null, lin(gableC));
      m.poly(gmat, [[hw, 0, hl], [-hw, 0, hl], [0, h, hl]], null, lin(gableC));
      // Timber roof trusses & ridge purlin
      m.box('wood', 0, h - 0.28, 0, 0.24, 0.26, l, beamC, { bottom: true });
      for (let i = 1; i < trusses; i++) {
        const z = -hl + (i * l) / trusses;
        m.box('wood', 0, 0.02, z, w - 0.1, 0.24, 0.22, beamC, { bottom: true });
        m.box('wood', 0, h * 0.48, z, w * 0.5, 0.18, 0.18, beamC, { bottom: true });
        m.box('wood', 0, 0.26, z, 0.18, h - 0.5, 0.18, beamC); // king post
      }
    } else {
      // Ridge along X: North & South slopes face DOWN and INWARD (ny < 0)
      quad(m, mat, [-hw, 0, -hl], [hw, 0, -hl], [hw, h, 0], [-hw, h, 0], c);
      quad(m, mat, [-hw, h, 0], [hw, h, 0], [hw, 0, hl], [-hw, 0, hl], shade(c, 0.92));
      // West & East inner gables facing INWARD
      m.poly(gmat, [[-hw, 0, hl], [-hw, 0, -hl], [-hw, h, 0]], null, lin(gableC));
      m.poly(gmat, [[hw, 0, -hl], [hw, 0, hl], [hw, h, 0]], null, lin(gableC));
      // Exposed roof trusses & ridge beam
      const tmat = p.ironTruss ? 'metal' : 'wood';
      m.box(tmat, 0, h - 0.22, 0, w, 0.22, 0.2, beamC, { bottom: true });
      for (let i = 1; i < trusses; i++) {
        const x = -hw + (i * w) / trusses;
        m.box(tmat, x, 0.02, 0, 0.2, 0.22, l - 0.1, beamC, { bottom: true });
        m.box(tmat, x, 0.24, 0, 0.16, h - 0.44, 0.16, beamC);
        m.tube(tmat, [x, 0.15, -hl * 0.48], [x, h * 0.55, 0], 0.07, 0.07, 4, beamC, { caps: false });
        m.tube(tmat, [x, 0.15, hl * 0.48], [x, h * 0.55, 0], 0.07, 0.07, 4, beamC, { caps: false });
      }
    }
  },

  /** Downward-facing sloped soffit under a stair or bridge ramp (rises toward local -Z). */
  lm_ramp_underside(m, p) {
    const w = p.w ?? 1.8, l = p.l ?? 4.0, h = p.h ?? 2.4, hw = w / 2, hl = l / 2;
    const mat = p.mat ?? 'wood', c = p.c ?? 0x5c3c24;
    const y0 = p.elevated ? -0.18 : 0.02, y1 = h - 0.22;
    // Normal = (P1-P0)x(P2-P0) = (0, -w*l, -w*(y1-y0)) -> ny < 0 (front-facing from below!)
    quad(m, mat, [-hw, y1, -hl], [hw, y1, -hl], [hw, y0, hl], [-hw, y0, hl], c);
  },

  /** Dark oak beams directly under the church belfry ceiling. */
  lm_belfry_beams(m, p) {
    const w = p.w ?? 6.8, d = p.d ?? 7.6;
    for (const z of [-d * 0.3, 0, d * 0.3]) m.box('wood', 0, -0.26, z, w, 0.26, 0.24, 0x4b3220, { bottom: true });
    for (const x of [-w * 0.28, w * 0.28]) m.box('wood', x, -0.24, 0, 0.22, 0.24, d, 0x5c3c24, { bottom: true });
  },

  /** Ornate framed wall painting or framed club jersey (front faces -Z). */
  lm_painting(m, p) {
    const w = p.w ?? 1.5, h = p.h ?? 2.0, c = p.c ?? 0x3b4d63;
    m.box('wood', 0, 0, -0.04, w + 0.18, h + 0.18, 0.08, p.theme === 'jersey' ? 0x3b352e : GOLD);
    face(m, 'cloth', 0, 0.09, -0.085, w, h, c);
    if (p.theme === 'saint') {
      // Golden halo & stylised robed figure
      m.ball('glow', 0, h * 0.72, -0.09, w * 0.18, 0xffdc78, 1, 8);
      face(m, 'plain', 0, h * 0.16, -0.092, w * 0.42, h * 0.48, 0x8f2424);
      face(m, 'plain', 0, h * 0.64, -0.094, w * 0.2, h * 0.15, 0xf0d6b0);
    } else if (p.theme === 'jersey') {
      const c2 = p.c2 ?? 0x1f6b3a;
      face(m, 'cloth', 0, h * 0.22, -0.092, w * 0.56, h * 0.58, c2);
      face(m, 'cloth', -w * 0.34, h * 0.54, -0.092, w * 0.22, h * 0.24, c2);
      face(m, 'cloth', w * 0.34, h * 0.54, -0.092, w * 0.22, h * 0.24, c2);
      face(m, 'plain', 0, h * 0.36, -0.096, w * 0.16, h * 0.28, 0xf0b92e);
    } else {
      face(m, 'plain', 0, h * 0.14, -0.092, w * 0.86, h * 0.34, 0x3d5c38);
      face(m, 'plain', 0, h * 0.48, -0.092, w * 0.86, h * 0.38, 0x88b0d4);
      m.ball('glow', w * 0.22, h * 0.72, -0.094, w * 0.11, 0xffe488, 1, 6);
    }
  },

  /** Wrought-iron church votive candle stand with warm glowing flames. */
  lm_candles(m) {
    m.cyl('metal', 0, 0, 0, 0.34, 0.08, DARK, 8);
    m.cyl('metal', 0, 0.08, 0, 0.06, 0.92, IRON, 6);
    m.box('metal', 0, 0.98, 0, 0.86, 0.08, 0.44, DARK, { bottom: true });
    for (let i = 0; i < 5; i++) {
      const x = -0.32 + i * 0.16, z = (i % 2 ? 0.08 : -0.08), ch = 0.16 + (i % 3) * 0.05;
      m.cyl('plain', x, 1.06, z, 0.025, ch, 0xf7f1e0, 5);
      m.ball('glow', x, 1.08 + ch, z, 0.045, 0xffc852, 1.4, 4);
    }
  },

  /** Historic railway station wooden ticket window with brass grille & warm glow (front faces -Z). */
  lm_ticket_window(m, p) {
    const w = p.w ?? 2.6, h = p.h ?? 2.8;
    m.box('wood', 0, 0, -0.06, w, 1.05, 0.12, 0x5c3c24);
    m.box('stone', 0, 1.05, -0.14, w + 0.16, 0.08, 0.34, 0xdcd4c4);
    for (const s of [-1, 1]) m.box('wood', s * (w / 2 - 0.12), 1.13, -0.06, 0.24, h - 1.13, 0.12, 0x5c3c24);
    m.box('wood', 0, h - 0.26, -0.06, w + 0.12, 0.26, 0.16, 0x4b2f1c, { bottom: true });
    face(m, 'glow', 0, 1.13, -0.04, w - 0.48, h - 1.39, 0xffe2a0);
    // Brass vertical speaking bars & ticket tray
    for (let i = -3; i <= 3; i++) m.box('plain', i * 0.26, 1.13, -0.08, 0.03, h - 1.42, 0.03, GOLD);
    m.box('plain', 0, 1.36, -0.08, w - 0.5, 0.04, 0.04, GOLD);
  },

  /** Framed vintage poster (front faces -Z). */
  lm_poster(m, p) {
    const w = p.w ?? 1.0, h = p.h ?? 1.4, c = p.c ?? 0x26547c, c2 = p.c2 ?? 0xf0b92e;
    m.box('plain', 0, 0, -0.025, w + 0.1, h + 0.1, 0.05, 0x3b3530);
    face(m, 'plain', 0, 0.05, -0.055, w, h, c);
    face(m, 'plain', 0, 0.05 + h * 0.68, -0.06, w * 0.88, h * 0.22, c2);
    face(m, 'plain', 0, 0.05 + h * 0.12, -0.06, w * 0.72, h * 0.42, mix(c, 0xffffff, 0.35));
    if ((p.v || 0) % 2 === 0) m.ball('plain', 0, 0.05 + h * 0.42, -0.062, w * 0.18, 0xc8372d, 1, 6);
  },

  /** Cast-iron ribbed wall radiator or potbelly station stove (front faces -Z). */
  lm_radiator(m, p) {
    if (p.stove) {
      m.box('stone', 0, 0, 0, 0.85, 0.1, 0.85, 0x6b6a68);
      m.cyl('metal', 0, 0.1, 0, 0.34, 1.35, 0x26292e, 10, 0.28);
      m.cyl('metal', 0, 1.45, 0, 0.1, 2.8, 0x34383f, 7); // stovepipe rising cleanly into roof/wall
      m.box('glow', 0, 0.52, -0.32, 0.22, 0.22, 0.06, 0xff7b29); // glowing stove firebox grate
      return;
    }
    const w = p.w ?? 1.6, h = p.h ?? 0.75, fins = 8;
    m.box('metal', 0, 0.18, -0.08, w, 0.06, 0.06, 0xc8ccd0);
    m.box('metal', 0, h, -0.08, w, 0.06, 0.06, 0xc8ccd0);
    for (let i = 0; i < fins; i++) {
      const x = -w / 2 + 0.1 + (i * (w - 0.2)) / (fins - 1);
      m.box('metal', x, 0.14, -0.1, 0.08, h - 0.06, 0.16, 0xd8dce0);
    }
  },

  /** Clean two-tone interior wall lining (plaster by default, or wood/log cladding via lowMat/hiMat; front faces -Z). */
  lm_stairwell_wall(m, p) {
    const w = p.w ?? 5.4, h = p.h ?? 2.8, bandH = p.bandH ?? 1.25;
    const lowC = p.lowC ?? 0x7da393, hiC = p.hiC ?? 0xebe4d4, stripeC = p.stripeC ?? 0x4f7062;
    const lowMat = p.lowMat ?? 'plaster', hiMat = p.hiMat ?? 'plaster';
    face(m, lowMat, 0, 0, -0.02, w, bandH, lowC);
    face(m, 'plain', 0, bandH, -0.024, w, 0.07, stripeC);
    face(m, hiMat, 0, bandH + 0.07, -0.02, w, Math.max(0.1, h - bandH - 0.07), hiC);
  },

  /** Steel apartment mailbox bank (front faces -Z). */
  lm_mailboxes(m, p) {
    const w = p.w ?? 1.5, h = p.h ?? 0.9;
    m.box('metal', 0, 0, -0.09, w, h, 0.18, 0x8a929a);
    const cols = 4, rows = 3, cw = (w - 0.1) / cols, ch = (h - 0.1) / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = -w / 2 + 0.05 + (c + 0.5) * cw, y = 0.05 + r * ch;
      m.box('plain', x, y + ch * 0.68, -0.185, cw * 0.72, 0.035, 0.02, DARK);
      m.box('plain', x, y + ch * 0.34, -0.185, cw * 0.5, 0.06, 0.02, 0xf2ebd8); // name tag
    }
  },

  /** Glass-fronted wooden house or station notice board (front faces -Z). */
  lm_notice_board(m, p) {
    const w = p.w ?? 1.5, h = p.h ?? 1.05, c = p.c ?? 0x6b4a2e;
    m.box('wood', 0, 0, -0.05, w + 0.14, h + 0.14, 0.1, c);
    face(m, 'cloth', 0, 0.07, -0.105, w, h, 0x2a543c);
    for (let i = 0; i < 4; i++) {
      const px = -w * 0.32 + i * (w * 0.21), py = 0.18 + (i % 2) * 0.36;
      face(m, 'plain', px, py, -0.11, 0.26, 0.34, i === 2 ? 0xffe49e : 0xf4f2eb);
    }
  },

  /** Panelák interior apartment door with frame, brass nameplate, handle & welcome mat (front faces -Z). */
  lm_flat_door(m, p) {
    const c = p.c ?? 0x8a5232;
    m.box('metal', 0, 0, -0.03, 1.18, 2.16, 0.06, 0x686e75);
    m.box('wood', 0, 0.02, -0.05, 1.0, 2.04, 0.05, c);
    m.box('plain', 0, 1.48, -0.085, 0.36, 0.11, 0.02, GOLD); // brass nameplate
    m.box('plain', 0.36, 1.0, -0.09, 0.14, 0.04, 0.06, 0xd8dde4); // handle
    m.box('cloth', 0, 0, -0.34, 0.82, 0.03, 0.46, 0x7c482c); // welcome mat
  },

  /** Retro Czech baby pram (kočárek) parked in the vestibule alcove. */
  lm_pram(m, p) {
    const c = p.c ?? 0x2f5a8a;
    for (const x of [-0.28, 0.28]) for (const z of [-0.34, 0.34]) m.cyl('plain', x, 0.18, z, 0.18, 0.04, DARK, 8);
    m.box('cloth', 0, 0.44, 0, 0.56, 0.34, 0.92, c);
    m.box('cloth', 0, 0.78, 0.18, 0.58, 0.36, 0.5, shade(c, 0.85)); // hood
    m.tube('metal', [-0.26, 0.7, 0.44], [-0.26, 0.96, 0.68], 0.02, 0.02, 4, 0xd0d5dc);
    m.tube('metal', [0.26, 0.7, 0.44], [0.26, 0.96, 0.68], 0.02, 0.02, 4, 0xd0d5dc);
    m.tube('metal', [-0.28, 0.96, 0.68], [0.28, 0.96, 0.68], 0.025, 0.025, 4, DARK);
  },

  /** Subtle prefab concrete facade panel joint lines & horizontal floor seams (front faces -Z). */
  lm_panel_seam(m, p) {
    const w = p.w ?? 21.0, h = p.h ?? 12.0, floors = p.floors ?? 4, bays = p.bays ?? 7, c = p.c ?? 0x8f887a;
    for (let f = 1; f < floors; f++) m.box('plain', 0, (f * h) / floors, -0.015, w, 0.06, 0.03, c);
    for (let b = 1; b < bays; b++) {
      const x = -w / 2 + (b * w) / bays;
      m.box('plain', x, 0, -0.015, 0.05, h, 0.03, c);
    }
  },

  /** Double-sided vertical cloth mall atrium hanging banner (hangs down from y = 0). */
  lm_mall_banner(m, p) {
    const w = p.w ?? 1.2, h = p.h ?? 2.6, c = p.c ?? 0xb5172a, c2 = p.c2 ?? 0xffd166;
    m.box('metal', 0, -0.04, 0, w + 0.24, 0.06, 0.06, IRON, { bottom: true });
    m.box('cloth', 0, -h, 0, w, h - 0.05, 0.03, c, { bottom: true });
    m.box('plain', 0, -h * 0.62, 0, w * 0.76, 0.28, 0.04, c2);
    m.box('metal', 0, -h - 0.04, 0, w + 0.14, 0.05, 0.05, IRON, { bottom: true });
  },

  /** Illuminated mall advert lightbox panel (front faces -Z). */
  lm_advert(m, p) {
    const w = p.w ?? 1.6, h = p.h ?? 2.1, c = p.c ?? 0x1d3557, c2 = p.c2 ?? 0xffd166;
    m.box('metal', 0, 0, -0.06, w + 0.14, h + 0.14, 0.12, IRON);
    face(m, 'glow', 0, 0.07, -0.125, w, h, c);
    face(m, 'glow', 0, 0.07 + h * 0.56, -0.13, w * 0.82, h * 0.28, c2);
    m.ball('glow', 0, 0.07 + h * 0.28, -0.132, w * 0.18, 0xfff4d8, 1, 6);
  },

  /** Shopping centre directory / information stand with glowing touch map. */
  lm_info_stand(m, p) {
    const c = p.c ?? 0x1d3557;
    m.box('metal', 0, 0, 0, 1.5, 0.12, 0.9, IRON);
    m.box('metal', 0, 0.12, 0, 1.32, 0.96, 0.62, c);
    m.box('glow', 0, 1.08, -0.04, 1.24, 0.92, 0.12, 0x8be0ff);
    m.box('metal', 0, 2.0, -0.04, 1.38, 0.18, 0.22, 0xffd166, { bottom: true });
    m.box('plain', 0, 1.28, -0.11, 0.92, 0.48, 0.02, 0x1d3557);
  },

  /** Vertical architectural concrete pilaster with base plinth and capital (front faces -Z). */
  lm_pilaster(m, p) {
    const w = p.w ?? 0.55, h = p.h ?? 9.6, d = p.d ?? 0.3, c = p.c ?? 0xc4bfb4;
    m.box('concrete', 0, 0, -d / 2, w + 0.14, 0.65, d + 0.08, shade(c, 0.85));
    m.box('concrete', 0, 0.65, -d / 2, w, h - 1.15, d, c);
    m.box('concrete', 0, h - 0.5, -d / 2, w + 0.16, 0.5, d + 0.1, mix(c, 0xffffff, 0.15), { bottom: true });
  },

  /** Giant heraldic football club shield crest (front faces -Z). */
  lm_club_crest(m, p) {
    const s = p.s ?? 1.8, c1 = p.c1 ?? 0x1f6b3a, c2 = p.c2 ?? 0xf0b92e;
    m.box('metal', 0, -s * 0.45, -0.06, s * 1.12, s * 1.1, 0.12, c2);
    m.poly('metal', [[-s * 0.56, -s * 0.45, -0.12], [0, -s * 0.92, -0.12], [s * 0.56, -s * 0.45, -0.12]].reverse(), null, lin(c2));
    face(m, 'plain', -s * 0.24, -s * 0.4, -0.13, s * 0.46, s * 0.96, c1);
    face(m, 'plain', s * 0.24, -s * 0.4, -0.13, s * 0.46, s * 0.96, shade(c1, 0.78));
    m.ball('plain', 0, s * 0.12, -0.15, s * 0.26, 0xf4f2eb, 1, 8); // football emblem
    m.ball('glow', 0, s * 0.48, -0.15, s * 0.12, c2, 1, 6);        // crown/star
  },

  /** Green locker-room tactics chalkboard with chalk pitch diagram & X/O markers (front faces -Z). */
  lm_tactics_board(m, p) {
    const w = p.w ?? 2.2, h = p.h ?? 1.25;
    m.box('wood', 0, 0, -0.04, w + 0.14, h + 0.14, 0.08, 0x6b4a2e);
    face(m, 'plain', 0, 0.07, -0.085, w, h, 0x1e4d30);
    // White chalk pitch lines
    face(m, 'plain', 0, 0.14, -0.09, 0.04, h * 0.86, 0xf2f2ec);
    face(m, 'plain', 0, 0.14, -0.09, w * 0.88, 0.03, 0xf2f2ec);
    face(m, 'plain', 0, h - 0.04, -0.09, w * 0.88, 0.03, 0xf2f2ec);
    for (const [bx, by, col] of [[-0.6, 0.45, 0xffe066], [-0.35, 0.78, 0xffe066], [0.2, 0.55, 0xff6b5a], [0.55, 0.82, 0xff6b5a], [0.6, 0.35, 0xffe066]]) {
      m.ball('plain', bx, by, -0.095, 0.06, col, 1, 5);
    }
  },

  // -------------------------------------------------------------------------
  // Batch 2 (Mountains) Landmark Props
  // -------------------------------------------------------------------------

  /** Row of crystalline icicles hanging down from y = 0 along local X. */
  lm_icicle_row(m, p) {
    const w = p.w ?? 6.0, n = p.n ?? Math.max(4, Math.round(w * 1.4));
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      const h = 0.28 + ((i * 7) % 5) * 0.11;
      m.tube('plain', [x, -h, 0], [x, 0.03, 0], 0.008, 0.042 + (i % 3) * 0.012, 4, 0xd4eefc, { caps: false });
    }
  },

  /** Ski-lift machine-hall gearbox pedestal & giant spoked yellow bull wheel (overhead at y = 3.25). */
  lm_bullwheel(m, p) {
    const r = p.r ?? 2.3;
    // Heavy steel gearbox & electric drive motor housing on the floor
    m.box('metal', 0, 0, 0, 2.6, 1.55, 1.65, 0x3b4856);
    m.cyl('metal', -0.95, 1.1, 0, 0.42, 0.9, 0x26547c, 10);
    m.box('metal', 0.9, 1.55, 0, 0.65, 0.45, 0.75, 0xc8372d);
    m.box('glow', 0.9, 1.72, -0.39, 0.35, 0.16, 0.03, 0x7eff9a); // run indicator panel
    // Vertical steel drive shaft rising from gearbox up to overhead ceiling bearing
    m.cyl('metal', 0, 1.55, 0, 0.24, 2.5, IRON, 10);
    // Giant horizontal yellow spoked bull wheel at y = 3.35
    const wy = 3.35, seg = 16;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * PI * 2, a1 = ((i + 1) / seg) * PI * 2;
      m.tube('metal', [Math.cos(a0) * r, wy, Math.sin(a0) * r], [Math.cos(a1) * r, wy, Math.sin(a1) * r], 0.14, 0.14, 5, 0xe8b228, { caps: false });
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2;
      m.tube('metal', [0, wy, 0], [Math.cos(a) * r, wy, Math.sin(a) * r], 0.075, 0.075, 5, 0xe8b228, { caps: false });
    }
    m.cyl('metal', 0, wy - 0.16, 0, 0.42, 0.34, 0xc8372d, 10);
  },

  /** Alpine tubular steel ski-lift pylon with concrete plinth, ladder, crossbar & roller sheaves. */
  lm_lift_pylon(m, p, ctx) {
    const h = p.h ?? 9.0, w = p.w ?? 5.4;
    m.box('concrete', 0, 0, 0, 1.55, 1.15, 1.55, 0x8f949c, ctx.city ? { top: ['plain', SNOW] } : {});
    m.cyl('metal', 0, 1.15, 0, 0.44, h - 1.15, 0xaab2bc, 10, 0.28);
    // Climbing ladder along +Z side of shaft
    for (let y = 1.4; y < h - 1.2; y += 0.65) m.box('plain', 0, y, 0.42, 0.42, 0.04, 0.04, DARK);
    // Red steel crossbar & twin roller sheave batteries at x = +-w/2
    const cy = h - 0.75;
    m.box('metal', 0, cy, 0, w + 0.6, 0.32, 0.42, 0xc8372d, ctx.city ? { top: ['plain', SNOW], bottom: true } : { bottom: true });
    for (const s of [-1, 1]) {
      const sx = s * (w / 2);
      m.box('metal', sx, cy - 0.15, 0, 0.26, 0.24, 1.65, DARK, { bottom: true });
      for (const z of [-0.55, 0, 0.55]) m.tube('plain', [sx - 0.12, cy - 0.05, z], [sx + 0.12, cy - 0.05, z], 0.17, 0.17, 8, 0xd8dde4);
    }
  },

  /** Taut steel haul cable from local [0, 0, 0] to local [dx, dy, dz]. */
  lm_lift_cable(m, p) {
    const dx = p.dx ?? 0, dy = p.dy ?? 0, dz = p.dz ?? -8, segs = 4;
    const sag = p.sag ?? 0.2;
    const at = (t) => [dx * t, dy * t - 4 * sag * t * (1 - t), dz * t];
    for (let i = 0; i < segs; i++) {
      m.tube('plain', at(i / segs), at((i + 1) / segs), 0.045, 0.045, 5, DARK, { caps: false });
    }
  },

  /** Suspended 2-seater ski-lift chair clamped directly onto the cable at y = 0. */
  lm_chair(m, p) {
    const c = p.c ?? 0xc8372d;
    m.box('metal', 0, -0.06, 0, 0.22, 0.18, 0.28, DARK, { bottom: true }); // cable clamp
    m.tube('metal', [0, -0.05, 0], [0, -1.35, 0.28], 0.045, 0.045, 5, IRON);
    m.tube('metal', [0, -1.35, 0.28], [0, -2.05, 0.28], 0.045, 0.045, 5, IRON);
    // Double seat & padded backrest
    m.box('wood', 0, -2.12, 0.05, 1.35, 0.1, 0.54, c, { bottom: true });
    m.box('wood', 0, -2.02, 0.3, 1.35, 0.56, 0.09, shade(c, 0.88), { bottom: true });
    for (const s of [-1, 1]) m.box('metal', s * 0.66, -2.04, 0.06, 0.05, 0.34, 0.52, IRON);
    m.tube('metal', [-0.66, -1.78, -0.2], [0.66, -1.78, -0.2], 0.025, 0.025, 4, 0xe8b228); // safety bar
    m.tube('metal', [-0.5, -2.52, -0.18], [0.5, -2.52, -0.18], 0.025, 0.025, 4, IRON);    // footrest
    m.tube('metal', [0, -2.12, 0.02], [0, -2.52, -0.18], 0.03, 0.03, 4, IRON);
  },

  /** Operator or observatory control console desk with glowing screens & levers (front faces -Z). */
  lm_control_desk(m, p) {
    const w = p.w ?? 2.2, c = p.c ?? 0x3b4856;
    m.box('metal', 0, 0, 0, w, 0.92, 0.78, c);
    m.box('plain', 0, 0.92, -0.05, w + 0.08, 0.08, 0.86, DARK);
    // Illuminated status display panels & emergency stop button
    m.box('plain', -w * 0.22, 1.0, 0.14, 0.72, 0.48, 0.26, DARK);
    face(m, 'glow', -w * 0.22, 1.06, 0.0, 0.62, 0.34, 0x7ae8ff);
    m.box('plain', w * 0.24, 1.0, 0.14, 0.56, 0.38, 0.24, DARK);
    face(m, 'glow', w * 0.24, 1.05, 0.01, 0.46, 0.26, 0x8cff9a);
    for (const lx of [-0.15, 0.02]) m.tube('metal', [lx, 0.98, -0.18], [lx, 1.24, -0.28], 0.022, 0.022, 4, 0xd8dde4);
    m.ball('glow', 0.45, 1.05, -0.26, 0.06, 0xff3b30, 0.7, 5); // red emergency stop
  },

  /** Alpine wooden ski rack loaded with colourful skis & poles. */
  lm_ski_rack(m, p) {
    const w = p.w ?? 2.4;
    m.box('wood', 0, 0, 0, w, 0.1, 0.52, 0x6e4a2b);
    for (const s of [-1, 1]) m.box('wood', s * (w / 2 - 0.08), 0.1, 0.12, 0.1, 1.18, 0.12, 0x6e4a2b);
    m.box('wood', 0, 1.15, 0.12, w, 0.09, 0.1, 0x8a5e38);
    const cols = [0xc8372d, 0x2f6db0, 0xe8b228, 0x2f7d4f, 0xd96b28, 0x6b4c9a];
    for (let i = 0; i < 6; i++) {
      const x = -w * 0.4 + i * ((w * 0.8) / 5);
      m.box('plain', x, 0.1, -0.04, 0.1, 1.72, 0.035, cols[i % 6]);
      m.box('plain', x + 0.12, 0.1, -0.02, 0.1, 1.68, 0.035, cols[i % 6]);
    }
  },

  /** Traditional Czech green glazed tiled mountain stove (kachlová kamna) with flue to ceiling. */
  lm_tiled_stove(m, p) {
    const c = p.c ?? 0x2f6b4b, fh = p.flueH ?? 3.2;
    m.box('stone', 0, 0, 0, 1.55, 0.18, 1.45, 0x6e6a64);
    m.box('plaster', 0, 0.18, 0, 1.38, 1.12, 1.28, c);
    m.box('plaster', 0, 1.3, 0, 1.46, 0.12, 1.36, mix(c, 0xffffff, 0.25)); // ceramic cornice
    m.box('plaster', 0, 1.42, 0.04, 1.18, 0.92, 1.08, shade(c, 0.92));
    m.box('plaster', 0, 2.34, 0.04, 1.26, 0.1, 1.16, mix(c, 0xffffff, 0.25));
    // Glowing brass-framed firebox & warming oven niche
    m.box('metal', 0, 0.36, -0.65, 0.56, 0.48, 0.06, DARK);
    face(m, 'glow', 0, 0.44, -0.685, 0.4, 0.3, 0xff8224);
    m.box('plain', 0, 1.62, -0.51, 0.5, 0.36, 0.06, 0x26292e);
    // Brick chimney flue connecting cleanly straight up into ceiling
    m.box('brick', 0, 2.44, 0.15, 0.58, Math.max(0.5, fh - 2.44), 0.58, 0xa85842);
  },

  /** Sturdy alpine wooden double bunk bed with pillows, blankets & climbing ladder. */
  lm_bunk_bed(m, p) {
    const c = p.c ?? 0x9c2c28;
    for (const x of [-0.95, 0.95]) for (const z of [-0.46, 0.46]) m.box('wood', x, 0, z, 0.11, 2.05, 0.11, 0x6e4a2b);
    for (const y of [0.42, 1.38]) {
      m.box('wood', 0, y, 0, 1.98, 0.1, 0.98, 0x8a5e38, { bottom: true });
      m.box('cloth', 0, y + 0.1, 0, 1.84, 0.16, 0.86, 0xebe4d4);           // mattress
      m.box('cloth', 0.22, y + 0.26, 0, 1.32, 0.08, 0.84, y > 1 ? 0x2f5a8a : c); // checkered duvet
      m.box('cloth', -0.68, y + 0.26, 0, 0.38, 0.12, 0.66, 0xf7f4ec);     // pillow
    }
    m.box('wood', 0, 1.62, -0.47, 1.86, 0.18, 0.05, 0x7a5230); // top safety rail
    // Climbing ladder on front right
    for (const x of [0.45, 0.82]) m.box('wood', x, 0, -0.5, 0.05, 1.95, 0.05, 0x7a5230);
    for (let y = 0.35; y <= 1.65; y += 0.32) m.box('wood', 0.635, y, -0.5, 0.38, 0.04, 0.04, 0x9c6b3f);
  },

  /** Stacked alpine split firewood pile under a snow-capped lean-to roof + chopping block. */
  lm_woodpile(m, p, ctx) {
    const w = p.w ?? 2.0, h = p.h ?? 1.75, d = p.d ?? 6.8;
    // Timber shelter posts & snow-capped shed roof
    for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) for (const z of [-d / 2 + 0.12, 0, d / 2 - 0.12]) {
      m.box('wood', x, 0, z, 0.12, h, 0.12, 0x5c3c24);
    }
    m.box('wood', 0, h, 0, w + 0.28, 0.14, d + 0.24, 0x6e4a2b, ctx.city ? { top: ['plain', SNOW], bottom: true } : { bottom: true });
    // Stacked firewood log bays with horizontal cut end-grain discs facing +-X
    m.box('logs', 0, 0, 0, w - 0.28, h - 0.18, d - 0.34, 0x8a5e38);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const z = -d * 0.4 + i * ((d * 0.8) / 5), y = 0.3 + (i % 3) * 0.42;
        m.tube('plain', [s * (w / 2 - 0.16), y, z], [s * (w / 2 - 0.08), y, z], 0.13, 0.13, 6, 0xd8b47c);
      }
    }
  },

  /** Wrought-iron alpine wagon-wheel chandelier attached to ceiling at y = 0. */
  lm_chandelier(m, p) {
    const r = p.r ?? 0.9, drop = p.drop ?? 0.75, seg = 10;
    m.cyl('metal', 0, -drop, 0, 0.035, drop, DARK, 5);
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * PI * 2, a1 = ((i + 1) / seg) * PI * 2;
      m.tube('wood', [Math.cos(a0) * r, -drop, Math.sin(a0) * r], [Math.cos(a1) * r, -drop, Math.sin(a1) * r], 0.065, 0.065, 5, 0x5c3c24, { caps: false });
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2, cx = Math.cos(a) * r, cz = Math.sin(a) * r;
      m.tube('metal', [0, -drop, 0], [cx, -drop, cz], 0.022, 0.022, 4, IRON, { caps: false });
      m.ball('glow', cx, -drop + 0.14, cz, 0.085, WARM, 1.3, 5);
    }
  },

  /** Wall-mounted wooden alpine stag antler trophy plaque (front faces -Z). */
  lm_antlers(m) {
    m.box('wood', 0, 0, -0.04, 0.46, 0.56, 0.08, 0x5c3c24);
    m.ball('plain', 0, 0.32, -0.1, 0.11, 0xebe4d4, 1.1, 5);
    for (const s of [-1, 1]) {
      m.tube('plain', [s * 0.06, 0.38, -0.1], [s * 0.52, 0.68, -0.26], 0.03, 0.018, 4, 0xd8ccb0);
      m.tube('plain', [s * 0.28, 0.52, -0.18], [s * 0.36, 0.82, -0.16], 0.022, 0.01, 4, 0xd8ccb0);
      m.tube('plain', [s * 0.52, 0.68, -0.26], [s * 0.72, 0.92, -0.2], 0.02, 0.01, 4, 0xd8ccb0);
    }
  },

  /**
   * Double-sided 16-ribbed astronomical observatory dome with an open north (-Z) observation slit.
   * Outer shell faces outward/up (ny > 0), offset inner shell faces inward/down (ny < 0) so ceilings pass from below!
   */
  lm_dome(m, p, ctx) {
    const r = p.r ?? 7.55, h = p.h ?? 7.55, ri = r - 0.1, hi = h - 0.1, seg = 16, rows = 4;
    const outerC = p.c ?? 0x8ea4b5, innerC = 0x263448;
    const pt = (rad, ht, phi, th) => [Math.cos(phi) * Math.sin(th) * rad, Math.sin(phi) * ht, -Math.cos(phi) * Math.cos(th) * rad];
    for (let j = 0; j < rows; j++) {
      const p0 = (j / rows) * (PI / 2), p1 = ((j + 1) / rows) * (PI / 2);
      for (let i = 0; i < seg; i++) {
        // Leave narrow front-upper observation slit open at i === 0 (centred on -Z) on rows 1..2
        if (i === 0 && (j === 1 || j === 2)) continue;
        const t0 = ((i - 0.5) / seg) * PI * 2, t1 = ((i + 0.5) / seg) * PI * 2;
        const Ai = pt(ri, hi, p0, t0), Bi = pt(ri, hi, p0, t1), Ci = pt(ri, hi, p1, t1), Di = pt(ri, hi, p1, t0);
        const Ao = pt(r, h, p0, t0), Bo = pt(r, h, p0, t1), Co = pt(r, h, p1, t1), Do = pt(r, h, p1, t0);
        const oc = ctx.city && j >= 2 ? mix(outerC, SNOW, 0.55) : shade(outerC, 0.92 + (i % 2) * 0.08);
        const ic = shade(innerC, 0.88 + (j % 2) * 0.14);
        // Inner downward-facing shell (ny < 0) and outer upward-facing shell (ny > 0)
        if (j === rows - 1) {
          m.poly('metal', [Ai, Bi, Ci], null, lin(ic));
          m.poly('metal', [Co, Bo, Ao], null, lin(oc));
        } else {
          quad(m, 'metal', Ai, Bi, Ci, Di, ic);
          quad(m, 'metal', Do, Co, Bo, Ao, oc);
        }
      }
    }
    // Two bold steel shutter arch ribs framing the open -Z slit + bottom steel ring skirt
    for (const s of [-1, 1]) {
      const th = (s * 0.5 / seg) * PI * 2;
      for (let j = 0; j < rows; j++) {
        m.tube('metal', pt(r, h, (j / rows) * PI / 2, th), pt(r, h, ((j + 1) / rows) * PI / 2, th), 0.14, 0.14, 5, 0x454c56, { caps: false });
      }
    }
  },

  /**
   * Octagonal observatory diagonal chamfer walls (stone lower, cream plaster upper, navy/cream interior),
   * matching exterior & interior arched windows on all 4 diagonals, and 16-sided stone dome cornice ring.
   */
  lm_oct_drum(m, p, ctx) {
    const stone = p.stone ?? 0x8d8982, cream = p.cream ?? 0xebe3d2, navy = p.navy ?? 0x24344a, trim = 0xb5b0a6;
    const saved = [m.ox, m.oy, m.oz, m.c, m.s, m.k];
    const [ox, oy, oz] = saved;
    const baseRy = Math.atan2(m.s, m.c);
    // 4 diagonal chamfer walls connecting (+-6.4, +-3.4) to (+-3.4, +-6.4): length 4.24 m, centre R = 6.93 m
    const diagLen = 4.35, t = 0.45, rMid = 6.72;
    for (let k = 0; k < 4; k++) {
      const a = (k * PI) / 2 + PI / 4; // 45, 135, 225, 315 deg
      const lx = Math.sin(a) * rMid, lz = -Math.cos(a) * rMid;
      const [wx, wy, wz] = m.world([lx, 0, lz]);
      m.at(wx, wy, wz, baseRy - a, 1);
      // Lower stone wall & upper cream plaster wall
      m.box('stone', 0, 0, 0, diagLen, 4.0, t, stone);
      m.box('plaster', 0, 4.0, 0, diagLen, 4.0, t, cream);
      // Interior navy/cream plaster wainscot facing +Z (inward)
      m.box('plaster', 0, 0, t / 2 + 0.01, diagLen - 0.2, 1.25, 0.02, navy);
      m.box('plaster', 0, 1.25, t / 2 + 0.01, diagLen - 0.2, 2.5, 0.02, 0xebe4d4);
      m.box('plaster', 0, 4.0, t / 2 + 0.01, diagLen - 0.2, 1.2, 0.02, navy);
      m.box('plaster', 0, 5.2, t / 2 + 0.01, diagLen - 0.2, 2.7, 0.02, 0xe6decb);
      // Matching exterior (-Z) & interior (+Z) arched windows on both floors!
      for (const wy0 of [1.1, 4.9]) {
        // Exterior arched window frame + glowing pane
        m.box('stone', 0, wy0 - 0.1, -t / 2 - 0.1, 1.75, 0.14, 0.22, shade(trim, 0.88), ctx.city ? { top: ['plain', SNOW], bottom: true } : { bottom: true });
        m.box('stone', 0, wy0 + 1.7, -t / 2 - 0.09, 1.7, 0.14, 0.2, trim, { bottom: true });
        for (const sx of [-0.78, 0.78]) m.box('stone', sx, wy0, -t / 2 - 0.08, 0.14, 1.7, 0.18, trim);
        face(m, 'glow', 0, wy0 + 0.02, -t / 2 - 0.03, 1.42, 1.66, 0xffe09c);
        m.box('plain', 0, wy0, -t / 2 - 0.06, 0.06, 1.7, 0.06, trim);
        m.box('plain', 0, wy0 + 0.85, -t / 2 - 0.06, 1.44, 0.06, 0.06, trim);
        // Interior arched window frame + glowing pane facing +Z (into room)
        m.box('stone', 0, wy0 - 0.08, t / 2 + 0.07, 1.7, 0.12, 0.14, trim);
        m.box('stone', 0, wy0 + 1.7, t / 2 + 0.07, 1.66, 0.12, 0.14, trim, { bottom: true });
        for (const sx of [-0.78, 0.78]) m.box('stone', sx, wy0, t / 2 + 0.06, 0.12, 1.7, 0.12, trim);
        m.poly('glow', [[-0.71, wy0 + 0.02, t / 2 + 0.04], [0.71, wy0 + 0.02, t / 2 + 0.04], [0.71, wy0 + 1.68, t / 2 + 0.04], [-0.71, wy0 + 1.68, t / 2 + 0.04]], null, lin(0xffe09c));
        m.box('plain', 0, wy0, t / 2 + 0.06, 0.06, 1.7, 0.05, trim);
      }
      // Corner pilaster ribs at all 8 octagon vertices
      for (const s of [-1, 1]) m.box('stone', s * (diagLen / 2), 0, -0.05, 0.42, 8.0, 0.52, trim);
      [m.ox, m.oy, m.oz, m.c, m.s, m.k] = saved;
    }
    // 16-sided circular stone dome cornice ring (y = 7.75..8.05, r = 7.65) bridging drum cleanly to dome!
    const seg = 16, rOut = 7.65;
    for (let i = 0; i < seg; i++) {
      const a0 = ((i - 0.5) / seg) * PI * 2, a1 = ((i + 0.5) / seg) * PI * 2;
      const p0 = [Math.sin(a0) * rOut, 7.9, -Math.cos(a0) * rOut], p1 = [Math.sin(a1) * rOut, 7.9, -Math.cos(a1) * rOut];
      m.tube('stone', p0, p1, 0.24, 0.24, 6, trim, { caps: false });
    }
    // Fill the 4 diagonal corner triangles of the outer balcony (y = 3.735..4.015) from above & below so no inner wood shows!
    const topMat = ctx.city ? 'plain' : 'stone', topCol = lin(ctx.city ? SNOW : 0xb2ada4), botCol = shade(0xb2ada4, 0.7);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const topA = [sx * 6.42, 4.015, sz * 6.42], topB = [sx * 6.42, 4.015, sz * 3.35], topC = [sx * 3.35, 4.015, sz * 6.42];
      const botA = [sx * 6.42, 3.735, sz * 6.42], botB = [sx * 6.42, 3.735, sz * 3.35], botC = [sx * 3.35, 3.735, sz * 6.42];
      if (sx * sz > 0) {
        m.poly(topMat, [topA, topB, topC], null, topCol);
        m.poly('stone', [botA, botC, botB], null, botCol);
      } else {
        m.poly(topMat, [topA, topC, topB], null, topCol);
        m.poly('stone', [botA, botB, botC], null, botCol);
      }
    }
  },

  /** Giant brass-and-steel refractor telescope on equatorial fork mount angled up through the -Z dome slit. */
  lm_telescope(m) {
    // Equatorial fork mount sitting solidly on top of central pier at y = 0
    m.cyl('metal', 0, 0, 0, 1.1, 0.45, IRON, 10);
    m.box('metal', 0, 0.45, 0, 1.75, 0.28, 0.72, 0x3b4856);
    for (const s of [-1, 1]) m.box('metal', s * 0.76, 0.73, 0, 0.22, 1.55, 0.46, IRON);
    m.tube('metal', [-0.85, 2.0, 0], [0.85, 2.0, 0], 0.14, 0.14, 8, GOLD); // declination axle
    // Main refractor optical tube angled 42° up toward -Z (from eyepiece at +Z to objective lens outside slit!)
    const rear = [0, 0.65, 1.65], mid = [0, 3.1, -1.2], tip = [0, 7.6, -6.4];
    m.tube('metal', rear, mid, 0.58, 0.54, 12, 0xebe4d4);
    m.tube('metal', mid, tip, 0.54, 0.46, 12, 0xd4dde6);
    m.tube('plain', [0, 7.45, -6.22], [0, 7.82, -6.65], 0.5, 0.52, 12, GOLD); // brass dew shield
    // Brass eyepiece & counterweight shaft
    m.tube('plain', [0, 0.15, 2.22], rear, 0.14, 0.22, 8, GOLD);
    m.tube('metal', [0.7, 2.0, 0], [1.55, 1.35, 0.6], 0.06, 0.06, 5, DARK);
    m.cyl('metal', 1.55, 1.15, 0.6, 0.28, 0.32, IRON, 8);
    // Parallel brass finder scope
    m.tube('plain', [0.46, 2.2, 0.4], [0.46, 4.9, -2.7], 0.1, 0.1, 6, GOLD);
  },

  /** Illuminated brass planetary orrery model on an oak display pedestal. */
  lm_orrery(m) {
    m.box('wood', 0, 0, 0, 1.1, 0.95, 1.1, 0x5c3c24);
    m.cyl('metal', 0, 0.95, 0, 0.05, 0.62, GOLD, 6);
    m.ball('glow', 0, 1.62, 0, 0.22, 0xffd258, 1, 7); // golden sun
    for (const [a, rad, pr, col] of [[0.5, 0.45, 0.08, 0x4a82b8], [2.4, 0.68, 0.11, 0xc8643b], [4.4, 0.85, 0.09, 0x7ab87a]]) {
      const px = Math.cos(a) * rad, pz = Math.sin(a) * rad;
      m.tube('metal', [0, 1.38, 0], [px, 1.52, pz], 0.02, 0.02, 4, GOLD, { caps: false });
      m.ball('plain', px, 1.58, pz, pr, col, 1, 5);
    }
  },

  /** Tall wooden bookshelf filled with colourful books (front faces -Z). */
  lm_bookshelf(m, p) {
    const w = p.w ?? 2.2, h = p.h ?? 2.3, c = p.c ?? 0x6e4a2b;
    m.box('wood', 0, 0, 0, w, h, 0.42, c);
    const cols = [0x8f2424, 0x26547c, 0x2f6b4b, 0xd49a38, 0x5c3c75];
    for (let r = 0; r < 4; r++) {
      const y = 0.22 + r * 0.5;
      m.box('wood', 0, y, -0.04, w - 0.14, 0.05, 0.36, shade(c, 0.8));
      for (let i = 0; i < 6; i++) {
        face(m, 'plain', -w * 0.39 + i * ((w * 0.78) / 5), y + 0.05, -0.22, w * 0.13, 0.28 + ((i + r) % 3) * 0.05, cols[(i + r) % 5]);
      }
    }
  },

  /** Giant sawmill circular saw hood, gleaming toothed blade, iron track & log carriage (length along X). */
  lm_saw_carriage(m) {
    // Steel track rails & timber sleepers along X
    for (const z of [-0.62, 0.62]) m.box('metal', 0, 0.06, z, 7.6, 0.08, 0.1, IRON);
    for (let x = -3.4; x <= 3.4; x += 0.85) m.box('wood', x, 0, 0, 0.22, 0.06, 1.65, 0x5c3c24);
    // Heavy wheeled log carriage & massive pine log being sawn
    m.box('metal', 0.4, 0.16, 0, 4.4, 0.36, 1.36, 0xc8372d);
    m.tube('logs', [-2.2, 0.9, 0.06], [2.8, 0.9, 0.06], 0.42, 0.38, 10, 0x7d5836);
    m.box('wood', 0.8, 0.56, -0.46, 3.6, 0.34, 0.24, 0xd8b074); // fresh sawn timber plank beside log
    // Stationary upright saw frame, protective red hood & gleaming circular steel blade
    m.box('metal', -1.8, 0.12, -0.56, 1.5, 1.25, 0.56, 0x3b4856);
    m.tube('metal', [-1.8, 1.05, -0.26], [-1.8, 1.05, -0.2], 0.72, 0.72, 14, 0xd8dfe6); // circular saw disc!
    m.box('metal', -1.8, 1.38, -0.23, 1.56, 0.42, 0.24, 0xc8372d, { bottom: true });     // upper blade guard
    m.tube('metal', [-2.4, 0.9, -0.78], [-2.4, 1.65, -0.95], 0.035, 0.035, 4, 0xe8b228); // control lever
  },

  /** Sloped timber-and-steel sawdust conveyor chute rising toward -Z with trestle legs. */
  lm_conveyor(m, p) {
    const l = p.l ?? 6.2, h = p.h ?? 2.3, hl = l / 2;
    for (const s of [-1, 1]) m.tube('wood', [s * 0.44, 0.22, hl], [s * 0.44, h + 0.22, -hl], 0.08, 0.08, 5, 0x6e4a2b);
    quad(m, 'metal', [-0.42, h, -hl], [0.42, h, -hl], [0.42, 0, hl], [-0.42, 0, hl], 0x454c56);
    quad(m, 'wood', [-0.42, 0, hl], [0.42, 0, hl], [0.42, h, -hl], [-0.42, h, -hl], 0xd9b36c); // sawdust bed
    for (const t of [0.25, 0.65, 0.95]) {
      const z = hl - t * l, y = t * h;
      for (const s of [-0.36, 0.36]) m.box('wood', s, 0, z, 0.1, y, 0.1, 0x5c3c24);
    }
  },

  /** Conical golden sawdust mound. */
  lm_sawdust(m, p) {
    const r = p.r ?? 1.5, h = p.h ?? 0.95;
    m.cyl('plain', 0, 0, 0, r, h, 0xe2be74, 10, 0.16);
    m.ball('plain', 0, h * 0.82, 0, 0.28, 0xebd08c, 0.6, 5);
  },

  /** Stacked alpine timber log pile with lighter cut end-grain and snow dusting. */
  lm_log_stack(m, p, ctx) {
    const w = p.w ?? 3.8, h = p.h ?? 1.45, d = p.d ?? 1.6;
    const rows = Math.max(2, Math.round(h / 0.44)), r = 0.22;
    const endC = lin(0xd8b47c);
    for (let j = 0; j < rows; j++) {
      const cols = Math.max(2, Math.round(d / 0.45) - (j % 2));
      for (let i = 0; i < cols; i++) {
        const z = -((cols - 1) * 0.44) / 2 + i * 0.44, y = r + j * 0.38;
        m.tube('logs', [-w / 2, y, z], [w / 2, y, z], r, r * 0.96, 6, j % 2 ? 0x7d5836 : 0x6e4a2b, { caps: false });
        // Flat octagonal cut end-grain caps on both -X and +X ends
        const re = r * 0.92;
        const ptsL = [], ptsR = [];
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * PI * 2, py = y + Math.sin(a) * re, pz = z + Math.cos(a) * re;
          ptsL.push([-w / 2, py, pz]);
          ptsR.unshift([w / 2, py, pz]);
        }
        m.poly('plain', ptsL, null, endC);
        m.poly('plain', ptsR, null, endC);
      }
    }
    if (ctx.city) m.box('plain', 0, rows * 0.38 + 0.02, 0, w - 0.15, 0.08, d * 0.72, SNOW);
  },

  /** Alpine wooden undershot sawmill waterwheel (axle along local Z, wheel turns in X-Y plane). */
  lm_waterwheel(m, p) {
    const r = p.r ?? 2.4, w = p.w ?? 0.95, seg = 12;
    // Heavy horizontal oak axle protruding from mill wall
    m.tube('wood', [0, 0, -w * 0.85], [0, 0, w * 0.85], 0.24, 0.24, 8, 0x4f3420);
    for (const s of [-1, 1]) {
      const z = s * (w / 2 - 0.08);
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * PI * 2, a1 = ((i + 1) / seg) * PI * 2;
        m.tube('wood', [Math.cos(a0) * r, Math.sin(a0) * r, z], [Math.cos(a1) * r, Math.sin(a1) * r, z], 0.1, 0.1, 5, 0x5c3c24, { caps: false });
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * PI * 2;
        m.tube('wood', [0, 0, z], [Math.cos(a) * r, Math.sin(a) * r, z], 0.07, 0.07, 4, 0x6e4a2b, { caps: false });
      }
    }
    // 12 timber mill paddles around the circumference
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * PI * 2;
      m.box('wood', Math.cos(a) * (r - 0.12), Math.sin(a) * (r - 0.12) - 0.08, 0, 0.32, 0.16, w, 0x7d5836, { bottom: true });
    }
  },

  /** Stone bridge arch ring & downward-facing barrel-vault intrados spanning along X. */
  lm_bridge_arch(m, p) {
    const span = p.span ?? 6.8, h = p.h ?? 2.2, d = p.d ?? 6.8, c = p.c ?? 0x8f8a82;
    const hr = span / 2, hd = d / 2, seg = 10;
    const at = (i) => { const a = (i / seg) * PI; return [-Math.cos(a) * hr, Math.sin(a) * h]; };
    for (let i = 0; i < seg; i++) {
      const [x0, y0] = at(i), [x1, y1] = at(i + 1);
      // Downward-facing vaulted ceiling intrados (ny < 0 -> front-facing from below!)
      quad(m, 'stone', [x0, y0, -hd], [x1, y1, -hd], [x1, y1, hd], [x0, y0, hd], shade(c, 0.8));
      // Stone voussoir spandrel faces on both North (-hd) and South (+hd) sides of the bridge
      quad(m, 'stone', [x0, y0, hd], [x1, y1, hd], [x1, h + 0.22, hd], [x0, h + 0.22, hd], c);
      quad(m, 'stone', [x1, y1, -hd], [x0, y0, -hd], [x0, h + 0.22, -hd], [x1, h + 0.22, -hd], c);
      // Protruding keystone / arch-ring voussoir trim
      for (const sz of [-hd - 0.06, hd + 0.06]) {
        m.tube('stone', [x0, y0, sz], [x1, y1, sz], 0.18, 0.18, 5, shade(c, i === 4 || i === 5 ? 1.15 : 0.92), { caps: false });
      }
    }
  },

  /** Raised wrought-iron medieval portcullis teeth under a gatehouse archway (spans local X, hangs down from y = 0). */
  lm_portcullis(m, p) {
    const w = p.w ?? 5.0, drop = p.drop ?? 0.9;
    m.box('metal', 0, -0.14, 0, w, 0.14, 0.14, DARK, { bottom: true });
    m.box('metal', 0, -drop + 0.24, 0, w, 0.1, 0.1, DARK, { bottom: true });
    const n = 9;
    for (let i = 0; i < n; i++) {
      const x = -w * 0.44 + (i * w * 0.88) / (n - 1);
      m.box('metal', x, -drop + 0.16, 0, 0.07, drop - 0.16, 0.08, IRON);
      m.tube('metal', [x, -drop + 0.18, 0], [x, -drop - 0.06, 0], 0.045, 0.008, 4, DARK, { caps: false }); // iron spike
    }
  },

  /** Row of snow-capped stone battlements / merlons sitting on top of a bridge parapet along local X. */
  lm_stone_crenels(m, p, ctx) {
    const w = p.w ?? 8.0, n = p.n ?? 5, c = p.c ?? 0x7e7a72;
    const top = ctx.city ? { top: ['plain', SNOW] } : {};
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      m.box('stone', x, 0, 0, (w / n) * 0.52, 0.42, 0.46, c, top);
    }
  },

  /** Craggy alpine gorge cliff abutment rock formation with snow cap. */
  lm_rock_pier(m, p, ctx) {
    const w = p.w ?? 6.0, h = p.h ?? 4.2, d = p.d ?? 3.0, c = p.c ?? 0x7c828c;
    const snow = ctx.city ? { top: ['plain', SNOW] } : {};
    m.box('stone', 0, 0, 0, w, h * 0.55, d, shade(c, 0.84), snow);
    m.box('stone', -w * 0.12, h * 0.48, 0.1, w * 0.72, h * 0.42, d * 0.82, c, snow);
    m.box('stone', w * 0.18, 0, -d * 0.12, w * 0.52, h * 0.78, d * 0.74, shade(c, 0.94), snow);
  },

  /** Wrought-iron glowing medieval fire brazier. */
  lm_brazier(m) {
    m.cyl('metal', 0, 0, 0, 0.32, 0.12, DARK, 7);
    m.cyl('metal', 0, 0.12, 0, 0.1, 0.68, IRON, 6);
    m.cyl('metal', 0, 0.78, 0, 0.24, 0.28, DARK, 8, 0.42);
    m.ball('glow', 0, 1.08, 0, 0.26, 0xff7b24, 0.8, 6);
    m.cyl('glow', 0, 1.12, 0, 0.16, 0.38, 0xffd252, 5, 0.02);
  },

  /** Mounted cabin/camp wall gear (kind: 'tools' | 'snowshoes' | 'map' | 'saw'; front faces -Z). */
  lm_wall_gear(m, p) {
    const kind = p.kind ?? 'tools';
    if (kind === 'snowshoes') {
      for (const s of [-1, 1]) {
        m.tube('wood', [s * 0.24, -0.45, -0.05], [-s * 0.24, 0.52, -0.05], 0.04, 0.04, 5, 0x8a5e38);
        m.tube('wood', [s * 0.34, -0.25, -0.06], [-s * 0.14, 0.45, -0.06], 0.028, 0.028, 4, 0x6e4a2b);
        m.tube('wood', [s * 0.12, -0.35, -0.06], [-s * 0.34, 0.35, -0.06], 0.028, 0.028, 4, 0x6e4a2b);
        m.box('cloth', s * 0.04, 0.04, -0.08, 0.22, 0.14, 0.04, 0x5c341c);
      }
      return;
    }
    if (kind === 'map') {
      m.box('wood', 0, 0, -0.03, 1.38, 1.02, 0.06, 0x5c3c24);
      face(m, 'plain', 0, 0.06, -0.065, 1.24, 0.9, 0xe8d9b5);
      face(m, 'plain', -0.18, 0.2, -0.07, 0.5, 0.38, 0x7da362);
      face(m, 'plain', 0.24, 0.38, -0.07, 0.42, 0.42, 0x8db2c7);
      m.tube('plain', [-0.45, 0.18, -0.075], [0.42, 0.78, -0.075], 0.018, 0.018, 4, 0xc8372d, { caps: false });
      m.ball('glow', 0.22, 0.62, -0.08, 0.05, 0xff453a, 1, 5);
      return;
    }
    if (kind === 'saw') {
      m.box('wood', 0, 0.18, -0.03, 1.85, 0.12, 0.06, 0x5c3c24);
      m.box('metal', 0, 0.1, -0.07, 1.68, 0.22, 0.03, 0xb8c0c8);
      for (const s of [-1, 1]) m.cyl('wood', s * 0.86, 0.02, -0.1, 0.045, 0.36, 0x8a5e38, 6);
      return;
    }
    // Tool rack: wooden rail + axe, mallet & hand saw
    m.box('wood', 0, 0.48, -0.04, 1.45, 0.14, 0.08, 0x5c3c24);
    m.cyl('wood', -0.45, -0.12, -0.08, 0.035, 0.72, 0x9c6e42, 5);
    m.box('metal', -0.36, 0.44, -0.08, 0.24, 0.16, 0.05, 0xa8b0b8);
    m.cyl('wood', 0.0, 0.0, -0.08, 0.035, 0.6, 0x9c6e42, 5);
    m.box('metal', 0.0, 0.46, -0.08, 0.28, 0.12, 0.1, IRON);
    m.box('metal', 0.46, 0.0, -0.08, 0.16, 0.56, 0.03, 0xc0c8d0);
    m.box('wood', 0.46, 0.46, -0.08, 0.2, 0.14, 0.06, 0x7a4a2a);
  },

  /** Unrolled fabric sleeping mat / camp bedroll with bolster & blanket. */
  lm_bedroll(m, p) {
    const c = p.c ?? 0x8f2d24;
    m.box('cloth', 0, 0, 0, 1.86, 0.09, 0.86, 0x4b5c42);
    m.box('cloth', 0.18, 0.09, 0, 1.38, 0.09, 0.8, c);
    m.tube('cloth', [-0.72, 0.18, -0.38], [-0.72, 0.18, 0.38], 0.14, 0.14, 7, 0xd8cdb2);
  },

  // -------------------------------------------------------------------------
  // Batch 3 (Jungle) Landmark Props — Zero snow/icicles, organic shapes!
  // -------------------------------------------------------------------------

  /** Hanging twisted jungle liana vine curtain dangling from y = 0 along local X. */
  lm_vine_curtain(m, p) {
    const w = p.w ?? 4.8, h = p.h ?? 2.6, n = p.n ?? Math.max(4, Math.round(w * 1.4));
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      const len = h * (0.55 + ((i * 11) % 7) * 0.07);
      const sw = ((i % 2) * 2 - 1) * 0.14;
      m.tube('moss', [x, 0.05, 0], [x + sw, -len * 0.5, -0.06], 0.045, 0.032, 4, 0x3b6e2e, { caps: false });
      m.tube('moss', [x + sw, -len * 0.5, -0.06], [x - sw * 0.6, -len, -0.02], 0.032, 0.015, 4, 0x4e8538, { caps: false });
      if (i % 2 === 0) m.ball('moss', x + sw * 0.8, -len * 0.45, -0.08, 0.16, 0x487d32, 1.2, 5);
    }
  },

  /** Sprawling organic jungle tree roots piercing/climbing over stone walls or floors. */
  lm_roots(m, p) {
    const s = p.s ?? 1.0, c = 0x5c422a;
    const branches = [
      [[0, 0, 0], [0.5 * s, 0.8 * s, -0.15 * s], [0.9 * s, 1.9 * s, -0.08 * s], [0.4 * s, 2.9 * s, 0.04 * s]],
      [[0, 0, 0], [-0.45 * s, 0.9 * s, -0.18 * s], [-1.05 * s, 1.75 * s, -0.1 * s], [-1.45 * s, 2.6 * s, 0.02 * s]],
      [[0.2 * s, 0.1 * s, -0.05 * s], [1.1 * s, 0.35 * s, -0.45 * s], [1.9 * s, 0.1 * s, -0.95 * s]],
      [[-0.2 * s, 0.1 * s, -0.05 * s], [-1.05 * s, 0.3 * s, -0.4 * s], [-1.8 * s, 0.08 * s, -0.85 * s]],
    ];
    for (const pts of branches) {
      for (let i = 0; i < pts.length - 1; i++) {
        const r0 = (0.16 - i * 0.035) * s, r1 = Math.max(0.03, r0 - 0.035 * s);
        m.tube('logs', pts[i], pts[i + 1], r0, r1, 5, i % 2 ? 0x4a3520 : c);
      }
    }
    m.ball('moss', 0, 0.45 * s, -0.18 * s, 0.32 * s, 0x3f7030, 0.7, 5);
  },

  /** Lush tropical jungle fern clump with arching radiating fronds. */
  lm_fern(m, p) {
    const s = p.s ?? 1.0, n = p.n ?? 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2 + (i % 2) * 0.2;
      const dx = Math.cos(a), dz = Math.sin(a), len = (0.85 + (i % 3) * 0.22) * s;
      const p0 = [0, 0.05, 0], p1 = [dx * len * 0.55, 0.52 * s, dz * len * 0.55], p2 = [dx * len, 0.24 * s, dz * len];
      const wx = -dz * 0.18 * s, wz = dx * 0.18 * s, col = i % 2 ? 0x3b7a2e : 0x529438;
      // Double-sided frond blades
      m.poly('moss', [p0, [p1[0] + wx, p1[1], p1[2] + wz], p2, [p1[0] - wx, p1[1], p1[2] - wz]], null, lin(col));
      m.poly('moss', [p0, [p1[0] - wx, p1[1], p1[2] - wz], p2, [p1[0] + wx, p1[1], p1[2] + wz]], null, shade(col, 0.8));
    }
  },

  /** Carved ancient Mesoamerican stone fire bowl with glowing embers & flame tongues. */
  lm_fire_bowl(m, p) {
    const s = p.s ?? 1.0;
    m.cyl('stone', 0, 0, 0, 0.46 * s, 0.28 * s, 0x7d7a6c, 6, 0.36 * s);
    m.cyl('stone', 0, 0.28 * s, 0, 0.24 * s, 0.42 * s, 0x8f8a78, 6, 0.52 * s);
    m.cyl('stone', 0, 0.7 * s, 0, 0.54 * s, 0.22 * s, 0x6b685c, 6, 0.58 * s);
    m.ball('glow', 0, 0.94 * s, 0, 0.34 * s, 0xff7824, 0.72, 5);
    m.cyl('glow', 0, 0.98 * s, 0, 0.22 * s, 0.48 * s, 0xffd24a, 5, 0.02);
  },

  /** Flaming jungle temple/cave wall torch sconce (front faces -Z). */
  lm_torch(m) {
    m.box('metal', 0, -0.1, -0.05, 0.14, 0.32, 0.1, IRON);
    m.tube('wood', [0, -0.05, -0.08], [0, 0.42, -0.34], 0.045, 0.07, 5, 0x5c3c24);
    m.ball('glow', 0, 0.5, -0.37, 0.12, 0xff8224, 1.35, 5);
    m.cyl('glow', 0, 0.56, -0.37, 0.07, 0.22, 0xffe066, 4, 0.01);
  },

  /** Ancient carved Mesoamerican glyph stone relief wall panel (front faces -Z; lean front-face reliefs). */
  lm_glyph_wall(m, p) {
    const w = p.w ?? 4.2, h = p.h ?? 2.4, c = p.c ?? 0x8f8872;
    m.box('stone', 0, 0, -0.05, w, h, 0.1, shade(c, 0.82));
    face(m, 'stone', 0, 0.12, -0.11, w - 0.26, h - 0.24, c);
    // Crisp stepped glyph squares & golden duck-sun relief emblem (front quads save ~130 tris/panel!)
    const cols = Math.max(3, Math.round(w / 0.85));
    for (let i = 0; i < cols; i++) {
      const x = -w * 0.36 + (i * w * 0.72) / (cols - 1);
      face(m, 'stone', x, 0.28, -0.125, 0.42, 0.42, shade(c, 1.14));
      face(m, 'stone', x, h - 0.72, -0.125, 0.42, 0.42, shade(c, 1.14));
    }
    m.cyl('plain', 0, h * 0.5, -0.12, 0.38, 0.05, GOLD, 6);
    m.box('moss', -w * 0.32, h - 0.32, -0.12, 0.85, 0.24, 0.06, 0x4a7534);
  },

  /** Ceremonial Mesoamerican stepped stone altar with golden duck-god idol & jade bowls. */
  lm_temple_altar(m) {
    m.box('stone', 0, 0, 0, 2.8, 0.42, 1.8, 0x7d7868);
    m.box('stone', 0, 0.42, 0, 2.2, 0.68, 1.35, 0x948d78);
    m.box('stone', 0, 1.1, 0, 2.35, 0.1, 1.48, 0xaba48e);
    // Golden duck-god idol statuette & twin glowing jade crystals
    m.cyl('plain', 0, 1.2, 0, 0.24, 0.55, GOLD, 8, 0.18);
    m.ball('plain', 0, 1.82, 0, 0.22, GOLD, 1, 7);
    m.box('plain', 0, 1.78, -0.22, 0.14, 0.08, 0.18, 0xd88224); // golden beak!
    for (const sx of [-0.78, 0.78]) {
      m.cyl('glow', sx, 1.2, -0.1, 0.14, 0.42, 0x4ef0a8, 5, 0.02);
      m.cyl('stone', sx, 1.2, 0.25, 0.16, 0.18, 0x6b685c, 6);
    }
  },

  /** Carved Mesoamerican temple ruins & relics (kind: 'statue' | 'broken_col' | 'rubble' | 'offering'). */
  lm_temple_ruin(m, p) {
    const kind = p.kind ?? 'statue', st = 0x8a836e, dk = 0x6b6654, moss = 0x4c7834;
    if (kind === 'broken_col') {
      // Stump of fluted stone column + fallen broken drum lying beside it with moss
      m.box('stone', -0.45, 0, 0, 1.1, 0.28, 1.1, dk);
      m.cyl('stone', -0.45, 0.28, 0, 0.44, 1.15, st, 8, 0.42);
      m.tube('stone', [0.15, 0.42, 0.2], [1.45, 0.42, -0.35], 0.42, 0.4, 8, shade(st, 0.94));
      m.ball('moss', -0.45, 1.44, 0, 0.34, moss, 0.45, 5);
      m.ball('stone', 0.4, 0.18, 0.55, 0.26, dk, 0.65, 5);
      return;
    }
    if (kind === 'rubble') {
      // Mossy fallen stone blocks & carved lintel rubble providing waist-high cover
      m.box('stone', -0.35, 0, 0.1, 1.15, 0.72, 0.95, st, { top: ['moss', moss] });
      m.box('stone', 0.55, 0, -0.15, 0.88, 0.52, 0.82, dk);
      m.box('stone', -0.05, 0.68, -0.05, 0.76, 0.44, 0.68, shade(st, 1.06), { top: ['moss', moss] });
      m.ball('stone', 0.85, 0.2, 0.42, 0.28, st, 0.65, 5);
      return;
    }
    if (kind === 'offering') {
      // Low carved offering plinth with golden goblets, jade bowls & ritual urn
      m.box('stone', 0, 0, 0, 1.35, 0.82, 0.85, st);
      m.box('stone', 0, 0.82, 0, 1.48, 0.1, 0.96, shade(st, 1.1));
      m.cyl('plain', -0.38, 0.92, 0, 0.14, 0.36, GOLD, 7, 0.18);
      m.cyl('glow', 0.02, 0.92, -0.08, 0.12, 0.28, 0x4ef0a8, 6, 0.04);
      m.ball('stone', 0.42, 1.1, 0.04, 0.2, 0x9c623c, 1.15, 6); // terracotta urn
      return;
    }
    // Seated carved stone duck-warrior guardian statue (front faces -Z)
    m.box('stone', 0, 0, 0, 1.25, 0.45, 1.25, dk);
    m.box('stone', 0, 0.45, 0.08, 0.92, 1.15, 0.86, st);
    m.ball('stone', 0, 1.88, 0.02, 0.42, shade(st, 1.05), 1.05, 7);
    m.box('stone', 0, 1.82, -0.44, 0.24, 0.14, 0.3, 0xb89c5c); // carved stone beak
    for (const s of [-1, 1]) {
      m.ball('glow', s * 0.18, 1.98, -0.34, 0.06, 0x6bffa8, 1, 5);
      m.box('stone', s * 0.56, 0.72, -0.1, 0.22, 0.72, 0.42, shade(st, 0.92));
    }
    m.box('plain', 0, 2.28, 0.02, 0.95, 0.24, 0.26, GOLD); // feathered warrior crest
  },

  /**
   * Authentic canvas jungle expedition tent: sagging double-sided canvas roof (ny < 0 inside!),
   * protruding wooden ridge & corner poles, guy ropes with wooden pegs, rolled-up canvas door flaps,
   * and stitched olive canvas patches! Local origin at centre of floor; openings via p.doors.
   */
  lm_expedition_tent(m, p) {
    const w = p.w ?? 9.2, d = p.d ?? 7.0, eave = p.eave ?? 2.55, peak = p.peak ?? 4.45;
    const hw = w / 2, hd = d / 2, canvas = p.canvas ?? 0xc9bc98, roofC = p.roofC ?? 0x5c6e4b, inC = 0xb0a37e;
    const patchC = shade(canvas, 0.84), poleC = 0x6e4a2b, ropeC = 0xd4be8e;
    const doors = p.doors ?? []; // [{ side: 'n'|'s'|'e'|'w', pos, w }]

    // 1. Sagging double-sided pitched canvas roof along X (4 bays, 0.22 m natural sag between ridge poles!)
    const segs = 4, ov = 0.45, sagAt = (t) => Math.sin(t * PI * 2) ** 2 * 0.2;
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const x0 = -hw - ov + t0 * (w + ov * 2), x1 = -hw - ov + t1 * (w + ov * 2);
      const yR0 = peak - sagAt(t0), yR1 = peak - sagAt(t1);
      const yE0 = eave - sagAt(t0) * 0.35, yE1 = eave - sagAt(t1) * 0.35;
      const cOut = shade(roofC, 0.94 + (i % 2) * 0.08);
      // North slope (-Z): outer UP (ny > 0) & inner DOWN (ny < 0)
      quad(m, 'cloth', [x0, yE0, -hd - ov], [x0, yR0, 0], [x1, yR1, 0], [x1, yE1, -hd - ov], cOut);
      quad(m, 'cloth', [x1, yE1 - 0.05, -hd - ov], [x1, yR1 - 0.05, 0], [x0, yR0 - 0.05, 0], [x0, yE0 - 0.05, -hd - ov], inC);
      // South slope (+Z): outer UP (ny > 0) & inner DOWN (ny < 0)
      quad(m, 'cloth', [x0, yR0, 0], [x0, yE0, hd + ov], [x1, yE1, hd + ov], [x1, yR1, 0], shade(cOut, 0.96));
      quad(m, 'cloth', [x1, yR1 - 0.05, 0], [x1, yE1 - 0.05, hd + ov], [x0, yE0 - 0.05, hd + ov], [x0, yR0 - 0.05, 0], shade(inC, 0.94));
    }
    // Double-sided canvas gable triangles on West (-hw) and East (+hw)
    for (const s of [-1, 1]) {
      const gx = s * hw;
      const out = s < 0 ? [[gx, eave, hd], [gx, eave, -hd], [gx, peak, 0]] : [[gx, eave, -hd], [gx, eave, hd], [gx, peak, 0]];
      m.poly('cloth', out, null, lin(canvas));
      m.poly('cloth', out.slice().reverse(), null, lin(inC));
    }
    // Protruding wooden ridge pole, 3 upright interior/gable poles & corner eave poles
    m.tube('wood', [-hw - 0.8, peak - 0.08, 0], [hw + 0.8, peak - 0.08, 0], 0.075, 0.075, 6, poleC);
    for (const sx of [-hw, hw]) {
      m.cyl('wood', sx, 0, 0, 0.08, peak + 0.32, poleC, 6);
      for (const sz of [-hd, hd]) m.cyl('wood', sx, 0, sz, 0.065, eave + 0.25, poleC, 6);
    }
    // Stitched canvas fabric walls with door openings, rolled-up door flaps & sewn repair patches!
    const drawWall = (side, len, fixed, isX) => {
      const door = doors.find((o) => o.side === side);
      const a0 = -len / 2, a1 = len / 2;
      const spans = door ? [[a0, door.pos - door.w / 2], [door.pos + door.w / 2, a1]] : [[a0, a1]];
      for (const [s0, s1] of spans) {
        if (s1 - s0 < 0.08) continue;
        const mid = (s0 + s1) / 2, sw = s1 - s0;
        if (isX) {
          m.box('cloth', mid, 0, fixed, sw, eave, 0.08, canvas);
          m.box('cloth', mid, 0.9, fixed + (side === 's' ? 0.045 : -0.045), Math.min(1.1, sw * 0.45), 0.72, 0.02, patchC);
        } else {
          m.box('cloth', fixed, 0, mid, 0.08, eave, sw, canvas);
          m.box('cloth', fixed + (side === 'e' ? 0.045 : -0.045), 0.9, mid, 0.02, 0.72, Math.min(1.1, sw * 0.45), patchC);
        }
      }
      if (door) {
        // Rolled-up canvas door flap tied above & two vertical tied-back side rolls!
        const dw = door.w, dp = door.pos;
        if (isX) {
          m.tube('cloth', [dp - dw / 2, eave - 0.16, fixed], [dp + dw / 2, eave - 0.16, fixed], 0.16, 0.16, 7, shade(canvas, 0.9));
          for (const sx of [-1, 1]) {
            m.tube('cloth', [dp + sx * (dw / 2 + 0.06), 0.08, fixed], [dp + sx * (dw / 2 + 0.06), eave - 0.12, fixed], 0.15, 0.14, 7, shade(canvas, 0.88));
            m.cyl('plain', dp + sx * (dw / 2 + 0.06), 1.15, fixed, 0.165, 0.06, ropeC, 6);
          }
        } else {
          m.tube('cloth', [fixed, eave - 0.16, dp - dw / 2], [fixed, eave - 0.16, dp + dw / 2], 0.16, 0.16, 7, shade(canvas, 0.9));
          for (const sz of [-1, 1]) {
            m.tube('cloth', [fixed, 0.08, dp + sz * (dw / 2 + 0.06)], [fixed, eave - 0.12, dp + sz * (dw / 2 + 0.06)], 0.15, 0.14, 7, shade(canvas, 0.88));
            m.cyl('plain', fixed, 1.15, dp + sz * (dw / 2 + 0.06), 0.165, 0.06, ropeC, 6);
          }
        }
      }
    };
    drawWall('n', w, -hd, true);
    drawWall('s', w, hd, true);
    drawWall('w', d, -hw, false);
    drawWall('e', d, hw, false);
    // Taut canvas guy-ropes sloping from corner & mid-eave poles down to wooden ground pegs!
    for (const sx of [-hw, 0, hw]) {
      for (const sz of [-1, 1]) {
        const zTop = sz * (hd + ov * 0.85), zPeg = sz * (hd + 1.45);
        // Skip guy rope if it would cross a North/South doorway
        const blocked = doors.some((o) => o.side === (sz < 0 ? 'n' : 's') && Math.abs(sx - o.pos) < o.w * 0.65);
        if (blocked) continue;
        m.tube('plain', [sx, eave - 0.05, zTop], [sx, 0.06, zPeg], 0.018, 0.018, 3, ropeC, { caps: false });
        m.tube('wood', [sx, 0, zPeg], [sx, 0.28, zPeg + sz * 0.12], 0.04, 0.03, 4, poleC);
      }
    }
  },
  /** Double-sided stepped Mesoamerican temple corbel roof + carved roof comb (ny < 0 inside!). */
  lm_corbel_roof(m, p) {
    const w = p.w ?? 9.2, d = p.d ?? 6.4, h = p.h ?? 2.4, hw = w / 2, hd = d / 2, c = p.c ?? 0x8f8872;
    // Downward-facing solid vaulted ceiling slab (ny < 0 -> front-facing from below!)
    quad(m, 'stone', [-hw + 0.2, 0.02, -hd + 0.2], [hw - 0.2, 0.02, -hd + 0.2], [hw - 0.2, 0.02, hd - 0.2], [-hw + 0.2, 0.02, hd - 0.2], shade(c, 0.62));
    // 3 stepped limestone corbel tiers + ornate mossy crest comb
    for (let i = 0; i < 3; i++) {
      const tw = w - i * 1.4, td = d - i * 1.1, y = i * (h * 0.26);
      m.box('stone', 0, y, 0, tw, h * 0.28, td, shade(c, 0.92 + i * 0.06), { top: ['moss', 0x567d3a], bottom: i === 0 });
    }
    m.box('stone', 0, h * 0.78, 0, w * 0.56, h * 0.42, 0.52, shade(c, 1.05));
    for (let i = -2; i <= 2; i++) m.box('stone', i * 0.9, h * 1.16, 0, 0.48, 0.35, 0.56, GOLD);
  },

  /**
   * Organic curved 12-sided ribbed aluminum cargo-plane fuselage section along local X.
   * Outer weathered skin faces outward/up (ny > 0), inner structural skin faces inward/down (ny < 0)!
   * Supports nose cone + cockpit windshield (p.nose) or tapered tail cone + tall vertical tail fin (p.tail).
   */
  lm_plane_fuselage(m, p) {
    const len = p.len ?? 10.0, r = p.r ?? 2.25, ri = r - 0.16, hl = len / 2;
    const cOut = p.c ?? 0x6f7c62, cIn = 0x4c545c, seg = 10, aMin = -0.62, aMax = PI + 0.62;
    const cy = 1.65;
    const pt = (x, rad, a) => [x, cy + Math.sin(a) * rad, Math.cos(a) * rad];
    const bays = Math.max(3, Math.round(len / 2.2));
    for (let b = 0; b < bays; b++) {
      const x0 = -hl + (b * len) / bays, x1 = -hl + ((b + 1) * len) / bays;
      for (let i = 0; i < seg; i++) {
        const a0 = aMin + ((aMax - aMin) * i) / seg, a1 = aMin + ((aMax - aMin) * (i + 1)) / seg;
        const Ao = pt(x0, r, a0), Bo = pt(x1, r, a0), Co = pt(x1, r, a1), Do = pt(x0, r, a1);
        const Ai = pt(x0, ri, a0), Bi = pt(x1, ri, a0), Ci = pt(x1, ri, a1), Di = pt(x0, ri, a1);
        const band = i === 2 || i === seg - 3 ? 0xc8372d : (i >= 3 && i <= seg - 4 ? mix(cOut, 0xdcd6c2, 0.55) : cOut);
        quad(m, 'metal', Ao, Bo, Co, Do, shade(band, 0.9 + (b % 2) * 0.08));
        quad(m, 'metal', Di, Ci, Bi, Ai, shade(cIn, 0.85 + (i % 2) * 0.12));
      }
      // Interior curved structural aluminum rib ring at bay boundary
      if (b > 0) {
        for (let i = 0; i < seg; i++) {
          const a0 = aMin + ((aMax - aMin) * i) / seg, a1 = aMin + ((aMax - aMin) * (i + 1)) / seg;
          m.tube('metal', pt(x0, ri - 0.05, a0), pt(x0, ri - 0.05, a1), 0.07, 0.07, 4, 0x363d44, { caps: false });
        }
      }
      // Round cabin porthole windows on BOTH outer & inner sides of each bay!
      const xm = (x0 + x1) * 0.5;
      for (const s of [-1, 1]) {
        m.tube('plain', [xm, 1.9, s * (r - 0.02)], [xm, 1.9, s * (r + 0.05)], 0.34, 0.34, 8, IRON);
        m.tube('glow', [xm, 1.9, s * (r + 0.02)], [xm, 1.9, s * (r + 0.06)], 0.25, 0.25, 8, 0x88b4cc);
        m.tube('glow', [xm, 1.9, s * (ri - 0.04)], [xm, 1.9, s * (ri + 0.01)], 0.25, 0.25, 8, 0x88b4cc);
      }
    }
    // Torn jagged aluminum break edge plates
    if (p.tornSide) {
      const tx = p.tornSide === 'right' ? hl : -hl;
      const dir = p.tornSide === 'right' ? 1 : -1;
      for (let i = 0; i < seg; i++) {
        const a0 = aMin + ((aMax - aMin) * i) / seg, a1 = aMin + ((aMax - aMin) * (i + 1)) / seg;
        const j0 = 0.2 + ((i * 5) % 4) * 0.22;
        const p0 = pt(tx, r, a0), p1 = pt(tx, r, a1), p2 = pt(tx + dir * j0, r - 0.08, (a0 + a1) * 0.5);
        m.poly('metal', [p0, p1, p2], null, shade(cOut, 0.72));
        m.poly('metal', [p2, p1, p0], null, shade(cIn, 0.75));
      }
    }
    // Tapered aerodynamic Nose Cone + slanted wrap-around cockpit windshield at -X end
    if (p.nose) {
      const xStart = -hl, xMid = -hl - 2.2, xTip = -hl - 3.8;
      for (let i = 0; i < seg; i++) {
        const a0 = aMin + ((aMax - aMin) * i) / seg, a1 = aMin + ((aMax - aMin) * (i + 1)) / seg;
        const A = pt(xStart, r, a0), B = pt(xMid, r * 0.62, a0), C = pt(xMid, r * 0.62, a1), D = pt(xStart, r, a1);
        const col = i >= 2 && i <= seg - 3 ? 0x263b4d : cOut; // wrap-around cockpit windshield glass!
        quad(m, 'metal', D, C, B, A, col);
        quad(m, 'metal', A, B, C, D, shade(col, 0.72));
        const E = pt(xTip, 0.28, a0), F = pt(xTip, 0.28, a1);
        quad(m, 'metal', C, F, E, B, 0x3b444e);
      }
      m.ball('metal', xTip, cy - 0.15, 0, 0.42, DARK, 0.9, 8);
    }
    // Tapered Tail Cone + dramatic 10 m tall swept Vertical Tail Fin + Horizontal Stabilizers at +X end
    if (p.tail) {
      const xStart = hl, xEnd = hl + 4.2;
      for (let i = 0; i < seg; i++) {
        const a0 = aMin + ((aMax - aMin) * i) / seg, a1 = aMin + ((aMax - aMin) * (i + 1)) / seg;
        const A = pt(xStart, r, a0), B = pt(xEnd, r * 0.34, a0), C = pt(xEnd, r * 0.34, a1), D = pt(xStart, r, a1);
        quad(m, 'metal', A, B, C, D, shade(cOut, 0.94));
        quad(m, 'metal', D, C, B, A, shade(cIn, 0.8));
      }
      // Tall swept vertical tail fin rising to y = 9.8 m with red Kvak Air tail stripe!
      for (const s of [-1, 1]) {
        const z = s * 0.18;
        const P = [[hl - 0.6, 3.6, z], [xEnd - 0.2, 2.3, z], [xEnd + 0.4, 9.8, z], [hl + 2.2, 9.8, z]];
        quad(m, 'metal', ...(s > 0 ? P : P.slice().reverse()), 0xdcd6c2);
        const S = [[hl + 0.8, 7.2, z + s * 0.02], [xEnd + 0.1, 7.2, z + s * 0.02], [xEnd + 0.3, 8.6, z + s * 0.02], [hl + 1.6, 8.6, z + s * 0.02]];
        quad(m, 'plain', ...(s > 0 ? S : S.slice().reverse()), 0xc8372d);
      }
      m.tube('metal', [hl - 0.6, 3.6, 0], [hl + 2.2, 9.8, 0], 0.2, 0.16, 6, IRON);
      m.tube('metal', [xEnd + 0.4, 9.8, 0], [hl + 2.2, 9.8, 0], 0.16, 0.16, 5, 0xc8372d);
      // Twin horizontal tailplanes (double-sided)
      for (const s of [-1, 1]) {
        const P = [[hl + 1.0, 2.6, s * 0.5], [xEnd - 0.3, 2.5, s * 0.4], [xEnd + 0.2, 2.8, s * 4.4], [hl + 2.4, 2.8, s * 4.4]];
        quad(m, 'metal', ...(s > 0 ? P : P.slice().reverse()), shade(cOut, 0.92));
        quad(m, 'metal', ...(s > 0 ? P.slice().reverse() : P), shade(cOut, 0.7));
      }
    }
  },

  /** Tapered aerodynamic airplane wing (walkable downward ramp or broken tilted wing, double-sided). */
  lm_plane_wing(m, p) {
    const l = p.l ?? 9.6, y0 = p.y0 ?? 3.65, y1 = p.y1 ?? 0.05, c = p.c ?? 0x7c876e;
    const w0 = p.w0 ?? 4.6, w1 = p.w1 ?? 2.3, t = 0.26;
    // Upper surface (ny > 0!), lower surface (ny < 0!), leading & trailing edges
    quad(m, 'metal', [-w1 / 2, y1, l], [w1 / 2, y1, l], [w0 / 2, y0, 0], [-w0 / 2, y0, 0], c);
    quad(m, 'metal', [-w0 / 2, y0 - t, 0], [w0 / 2, y0 - t, 0], [w1 / 2, y1 - t, l], [-w1 / 2, y1 - t, l], shade(c, 0.72));
    quad(m, 'metal', [-w0 / 2, y0 - t, 0], [-w0 / 2, y0, 0], [-w1 / 2, y1, l], [-w1 / 2, y1 - t, l], shade(c, 0.85));
    quad(m, 'metal', [w1 / 2, y1 - t, l], [w1 / 2, y1, l], [w0 / 2, y0, 0], [w0 / 2, y0 - t, 0], shade(c, 0.85));
    // Red aircraft wing stripe (ny > 0!) & navigation tip light
    quad(m, 'plain', [-w1 * 0.26, y1 + 0.02, l * 0.8], [w1 * 0.26, y1 + 0.02, l * 0.8], [w0 * 0.22, y0 + 0.02, l * 0.25], [-w0 * 0.22, y0 + 0.02, l * 0.25], 0xc8372d);
    m.ball('glow', 0, y1 + 0.08, l - 0.1, 0.14, p.tipC ?? 0x5eff78, 1, 5);
  },

  /** Draped orange-and-white cargo parachute canopy tangled over a jungle crash-site crate stack. */
  lm_parachute(m, p) {
    const r = p.r ?? 2.6, h = p.h ?? 2.2, seg = 10;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * PI * 2, a1 = ((i + 1) / seg) * PI * 2;
      const p0 = [Math.cos(a0) * r, 0.25 + (i % 2) * 0.2, Math.sin(a0) * r];
      const p1 = [Math.cos(a1) * r, 0.25 + ((i + 1) % 2) * 0.2, Math.sin(a1) * r];
      const top = [0, h, 0], col = i % 2 ? 0xe06b24 : 0xf2ece0;
      m.poly('cloth', [p0, p1, top], null, lin(col));
      m.poly('cloth', [p1, p0, top], null, shade(col, 0.72));
      if (i % 2 === 0) m.tube('plain', p0, [Math.cos(a0) * 0.5, 0.05, Math.sin(a0) * 0.5], 0.015, 0.015, 3, 0xd8d0be, { caps: false });
    }
  },

  /** Radial piston wing engine nacelle with nose spinner & 3 bent propeller blades (faces -X). */
  lm_plane_engine(m) {
    m.tube('metal', [1.4, 0, 0], [-1.3, 0, 0], 0.62, 0.72, 10, 0x4c545c);
    m.tube('plain', [-1.3, 0, 0], [-1.75, 0, 0], 0.34, 0.06, 8, 0xc8372d); // red spinner
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * PI * 2 + 0.4;
      const dy = Math.sin(a) * 1.45, dz = Math.cos(a) * 1.45;
      m.tube('metal', [-1.52, 0, 0], [-1.58, dy * 0.7, dz * 0.7], 0.11, 0.09, 4, DARK);
      m.tube('plain', [-1.58, dy * 0.7, dz * 0.7], [-1.32, dy, dz], 0.09, 0.04, 4, 0xe8b228); // bent yellow tip
    }
  },

  /** Aircraft cockpit instrument console, dual yokes & twin pilot seats (faces -X forward). */
  lm_cockpit_dash(m) {
    m.box('metal', -0.4, 0, 0, 0.75, 1.05, 2.35, 0x2f363d);
    m.box('glow', -0.02, 0.68, -0.58, 0.05, 0.3, 0.65, 0x7eff9a); // green radar display
    m.box('glow', -0.02, 0.68, 0.58, 0.05, 0.3, 0.65, 0xffb84d);  // amber altimeter dials
    for (const z of [-0.62, 0.62]) {
      m.tube('metal', [-0.04, 0.68, z], [0.28, 0.78, z], 0.035, 0.035, 4, DARK);
      m.box('plain', 0.3, 0.72, z, 0.06, 0.24, 0.42, DARK); // control yoke
      // Pilot seat
      m.box('cloth', 0.85, 0.36, z, 0.58, 0.12, 0.56, 0x5c4a38, { bottom: true });
      m.box('cloth', 1.12, 0.46, z, 0.12, 0.78, 0.54, 0x4a3b2c, { bottom: true });
      m.cyl('metal', 0.85, 0, z, 0.08, 0.36, IRON, 6);
    }
  },

  /**
   * Colossal organic jungle kapok/banyan tree trunk with vertical wood-grain bark (no hose stripes!),
   * fluted twisting bark ridges, knots, moss patches, 6 sweeping buttress roots, and a broken-up
   * two-tone tropical foliage canopy made of 16 smaller leaf clumps!
   */
  lm_giant_trunk(m, p) {
    const r = p.r ?? 1.55, h = p.h ?? 15.5, bark = 0x5c4028, bark2 = 0x4b3320, bark3 = 0x694a2e;
    // 3 stacked organic tapering wood-grain trunk segments (vertical grain, no horizontal log rings!)
    m.tube('wood', [0, 0, 0], [0.22, h * 0.38, -0.12], r * 1.14, r * 0.9, 10, bark, { caps: false });
    m.tube('wood', [0.22, h * 0.38, -0.12], [-0.18, h * 0.74, 0.18], r * 0.9, r * 0.72, 10, bark2, { caps: false });
    m.tube('wood', [-0.18, h * 0.74, 0.18], [0, h, 0], r * 0.72, r * 0.45, 9, bark3);
    // 6 irregular vertical bark ridges & sweeping fluted buttress roots + mossy bark knots
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2 + 0.25, dx = Math.cos(a), dz = Math.sin(a);
      const rIn = r * 0.78, rOut = r * 2.05, ridgeH = h * (0.35 + (i % 3) * 0.18);
      // Vertical plank-like bark ridge twisting gently up the trunk
      m.tube('wood', [dx * r * 0.98, 0.2, dz * r * 0.98], [Math.cos(a + 0.18) * r * 0.76, ridgeH, Math.sin(a + 0.18) * r * 0.76], 0.28, 0.1, 5, i % 2 ? bark2 : bark3);
      // Sweeping ground buttress root
      m.tube('wood', [dx * rIn, 2.3, dz * rIn], [dx * (rOut * 0.72), 0.72, dz * (rOut * 0.72)], 0.34, 0.26, 5, bark2);
      m.tube('wood', [dx * (rOut * 0.72), 0.72, dz * (rOut * 0.72)], [dx * rOut, 0.0, dz * rOut], 0.26, 0.11, 5, bark);
      // Bark knot or climbing moss cushion
      const ky = 2.6 + i * 1.85;
      if (ky < h * 0.78) {
        m.ball(i % 2 ? 'moss' : 'wood', dx * r * 0.86, ky, dz * r * 0.86, 0.32 + (i % 2) * 0.14, i % 2 ? 0x457530 : bark2, 1.35, 5);
      }
    }
    // 6 spreading boughs + broken-up canopy of 16 smaller foliage clumps in 2 rich jungle green tones!
    const darkG = [0x265c22, 0x2f6e29], lightG = [0x4f9434, 0x62a83e];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2 + 0.4, br = r * (2.6 + (i % 2) * 0.9), by = h - 1.5 + (i % 3) * 0.95;
      const ex = Math.cos(a) * br, ez = Math.sin(a) * br;
      m.tube('wood', [0, h * 0.76, 0], [ex * 0.82, by, ez * 0.82], 0.3, 0.14, 5, bark2);
      // Outer dark shade clump + sunlit upper-side clump for broken silhouette
      m.ball('moss', ex, by + 0.45, ez, r * (1.25 + (i % 2) * 0.2), darkG[i % 2], 0.62, 6);
      m.ball('moss', ex * 0.72 + Math.sin(a) * 0.9, by + 1.25, ez * 0.72 - Math.cos(a) * 0.9, r * 1.0, lightG[i % 2], 0.58, 6);
    }
    // 4 irregular upper crown tufts breaking up the treetop
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * PI * 2 + 0.8;
      m.ball('moss', Math.cos(a) * r * 1.35, h + 0.85 + (i % 2) * 0.55, Math.sin(a) * r * 1.35, r * 1.25, i % 2 ? lightG[0] : darkG[1], 0.6, 6);
    }
  },

  /** Sloped wooden plank jungle rope bridge rising toward local -Z (origin at centre of lower end). */
  lm_rope_bridge(m, p) {
    const l = p.l ?? 8.0, h = p.h ?? 1.8, w = p.w ?? 2.0, hw = w / 2;
    const n = Math.max(8, Math.round(l / 0.55));
    // Weathered plank deck (bottom: true so visible from below!)
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, z = -t * l, y = t * h - 0.08;
      m.box('wood', 0, y, z, w - (i % 3) * 0.06, 0.11, (l / n) * 0.82, shade(0x9a6d3e, 0.84 + (i % 3) * 0.08), { bottom: true });
    }
    // Timber end posts + twin sagging rope handrails + vertical rope lashings
    const ropeSegs = 8;
    for (const s of [-1, 1]) {
      const x = s * (hw + 0.08);
      m.cyl('wood', x, 0, -0.08, 0.1, 1.38, 0x5c3c24, 6);
      m.cyl('wood', x, h, -l + 0.08, 0.1, 1.38, 0x5c3c24, 6);
      const at = (t, yOff, sag) => [x, t * h + yOff - 4 * sag * t * (1 - t), -t * l];
      for (let i = 0; i < ropeSegs; i++) {
        m.tube('plain', at(i / ropeSegs, 1.18, 0.28), at((i + 1) / ropeSegs, 1.18, 0.28), 0.04, 0.04, 4, 0xcab082, { caps: false });
        m.tube('plain', at(i / ropeSegs, 0.62, 0.18), at((i + 1) / ropeSegs, 0.62, 0.18), 0.025, 0.025, 4, 0xb89c6e, { caps: false });
      }
      for (let i = 1; i < ropeSegs; i++) {
        const t = i / ropeSegs;
        m.tube('plain', at(t, 1.18, 0.28), [x, t * h - 0.04, -t * l], 0.018, 0.018, 3, 0xcab082, { caps: false });
      }
      // Warm hanging rope-bridge lantern on mid-post
      m.ball('glow', x, h * 0.5 + 1.0, -l * 0.5, 0.12, WARM, 1.2, 5);
    }
  },

  /** Carved wooden jungle village chief's totem throne with glowing spirit eyes (front faces -Z). */
  lm_totem_throne(m) {
    m.box('wood', 0, 0, 0, 1.35, 0.52, 0.9, 0x6e4a2b);
    m.box('cloth', 0, 0.52, -0.04, 1.1, 0.08, 0.72, 0xb52b27);
    m.box('wood', 0, 0.52, 0.36, 1.25, 1.65, 0.16, 0x5c3c24);
    for (const s of [-1, 1]) {
      m.box('wood', s * 0.62, 0.52, 0, 0.14, 0.42, 0.85, 0x7a5230);
      m.ball('glow', s * 0.22, 1.68, 0.27, 0.08, 0x5effa8, 1, 5); // glowing spirit eyes
    }
    m.box('plain', 0, 2.15, 0.36, 1.55, 0.28, 0.14, GOLD); // feathered crown crest
  },

  /** Jungle village stone-ringed campfire with hanging iron stew cauldron. */
  lm_campfire(m) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2;
      m.ball('stone', Math.cos(a) * 0.68, 0.12, Math.sin(a) * 0.68, 0.18, 0x7d7a72, 0.7, 5);
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * PI * 2;
      m.tube('wood', [Math.cos(a) * 0.75, 0, Math.sin(a) * 0.75], [0, 1.42, 0], 0.045, 0.035, 4, 0x5c3c24);
    }
    m.ball('glow', 0, 0.22, 0, 0.32, 0xff7b24, 0.8, 6);
    m.cyl('glow', 0, 0.24, 0, 0.2, 0.45, 0xffd24a, 5, 0.02);
    m.ball('metal', 0, 0.82, 0, 0.28, DARK, 0.85, 7); // stew pot
  },

  /** Jungle research laboratory specimen table with glowing bio-jars & brass microscope. */
  lm_specimen_table(m, p) {
    const w = p.w ?? 2.3;
    m.box('metal', 0, 0.82, 0, w, 0.07, 0.82, 0x9aa4ae, { bottom: true });
    for (const x of [-w * 0.44, w * 0.44]) for (const z of [-0.34, 0.34]) m.box('metal', x, 0, z, 0.07, 0.82, 0.07, IRON);
    // 3 glowing glass specimen jars (green jungle moss, amber frog, cyan spores!)
    const jars = [[-w * 0.32, 0x5eff9a], [-w * 0.08, 0x62e8ff], [w * 0.14, 0xffcc4d]];
    for (const [jx, col] of jars) {
      m.cyl('glow', jx, 0.89, -0.05, 0.13, 0.36, col, 7);
      m.cyl('metal', jx, 1.25, -0.05, 0.14, 0.06, DARK, 7);
    }
    // Brass field microscope on right end
    m.box('metal', w * 0.34, 0.89, 0.02, 0.24, 0.06, 0.26, DARK);
    m.tube('plain', [w * 0.34, 0.95, 0.06], [w * 0.34, 1.38, -0.08], 0.045, 0.04, 6, GOLD);
  },

  /** Large expedition jungle map easel board with pinned route markers (front faces -Z). */
  lm_map_board(m, p) {
    const w = p.w ?? 2.4, h = p.h ?? 1.45;
    for (const x of [-w * 0.42, w * 0.42]) m.box('wood', x, 0, 0, 0.09, h + 0.85, 0.09, 0x5c3c24);
    m.box('wood', 0, 0.72, -0.04, w + 0.16, h + 0.16, 0.1, 0x6e4a2b);
    face(m, 'plain', 0, 0.8, -0.095, w, h, 0xeadab5);
    face(m, 'plain', -w * 0.22, 1.0, -0.1, w * 0.38, h * 0.55, 0x6d9954);
    face(m, 'plain', w * 0.22, 1.12, -0.1, w * 0.36, h * 0.46, 0x7ab0c4);
    m.tube('plain', [-w * 0.36, 1.05, -0.105], [w * 0.34, 1.9, -0.105], 0.025, 0.025, 4, 0xc8372d, { caps: false });
    for (const [px, py, col] of [[-0.55, 1.35, 0xff453a], [0.1, 1.65, 0xffd24a], [0.65, 1.85, 0x5eff9a]]) {
      m.ball('glow', px, py, -0.11, 0.07, col, 1, 5);
    }
  },

  /** Yellow-and-black industrial diesel field generator with exhaust stack & gauge. */
  lm_generator(m) {
    m.box('concrete', 0, 0, 0, 2.5, 0.14, 1.45, 0x8a8e94);
    m.box('metal', 0, 0.14, 0, 2.25, 1.28, 1.18, 0xd9a126);
    m.box('plain', 0, 0.14, -0.6, 1.9, 0.22, 0.04, DARK);
    m.box('metal', -0.78, 0.32, -0.61, 0.58, 0.82, 0.06, 0x262a30); // radiator grille
    m.box('glow', 0.65, 0.92, -0.61, 0.42, 0.26, 0.04, 0x8cff9a);   // volt gauge
    m.cyl('metal', 0.85, 1.42, 0.2, 0.1, 1.25, DARK, 7);           // exhaust stack
    m.cyl('metal', 0.85, 2.1, 0.2, 0.18, 0.42, 0x454c56, 7);       // muffler drum
  },

  /** 15 m tapered 4-leg steel lattice communications radio mast with dish & glowing red beacon. */
  lm_radio_mast(m, p) {
    const h = p.h ?? 15.0;
    m.box('concrete', 0, 0, 0, 1.9, 0.45, 1.9, 0x8a8e94);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      m.tube('metal', [sx * 0.72, 0.45, sz * 0.72], [sx * 0.22, h - 1.2, sz * 0.22], 0.07, 0.045, 4, 0xc8372d);
    }
    const tiers = 7;
    for (let i = 1; i < tiers; i++) {
      const t = i / tiers, y = 0.45 + t * (h - 1.65), r = 0.72 * (1 - t) + 0.22 * t;
      m.box('metal', 0, y, -r, r * 2, 0.06, 0.06, i % 2 ? 0xebe6dc : 0xc8372d);
      m.box('metal', 0, y, r, r * 2, 0.06, 0.06, i % 2 ? 0xebe6dc : 0xc8372d);
      m.box('metal', -r, y, 0, 0.06, 0.06, r * 2, i % 2 ? 0xebe6dc : 0xc8372d);
      m.box('metal', r, y, 0, 0.06, 0.06, r * 2, i % 2 ? 0xebe6dc : 0xc8372d);
    }
    // Parabolic microwave dish + antenna spike + glowing red beacon
    m.cyl('metal', 0, h - 1.2, 0, 0.08, 1.2, IRON, 6, 0.03);
    m.tube('plain', [0, h * 0.68, -0.35], [0, h * 0.68, -0.82], 0.16, 0.92, 10, 0xe8e4d8);
    m.ball('glow', 0, h + 0.05, 0, 0.22, 0xff3b30, 1, 6);
  },

  /**
   * 360-degree sculpted organic giant Mesoamerican Stone Idol Head (faces +Z south, readable from 60 m!).
   * All outer sculpting sits strictly outside the inner cave shell ([-7.2, 7.2] x [-7.8, 7.5]) so nothing
   * ever pokes into cave rooms, while rounding all 4 sides with jaw line, carved bands, big ear ornaments,
   * rear carved feather/hair relief, glowing jade eyes, flared nose, fanged mouth & feathered crown!
   */
  lm_idol_head(m, p) {
    const stone = p.c ?? 0x8b8676, dark = shade(stone, 0.72), hi = shade(stone, 1.08), moss = 0x4b7834;
    // 1. Front sculpted cheeks, jaw & temples (y = 0..11.2, framing open mouth x in [-2.2, 2.2], y = 0..3.4)
    for (const s of [-1, 1]) {
      // Overlapping lower & upper corner jaw/temple stone columns + rounded joint boss (zero slit at y = 4.8 m!)
      m.tube('stone', [s * 7.25, 0, 7.25], [s * 7.1, 5.2, 7.35], 1.5, 1.62, 6, stone);
      m.tube('stone', [s * 7.1, 4.1, 7.35], [s * 6.75, 11.2, 7.0], 1.62, 1.28, 6, shade(stone, 0.96));
      m.ball('stone', s * 7.1, 4.75, 7.35, 1.62, stone, 0.92, 7);
      // Sculpted jaw line & rounded cheek bulges framing mouth & face
      m.tube('stone', [s * 2.9, 0.5, 7.85], [s * 6.8, 1.35, 7.55], 0.82, 0.95, 6, shade(stone, 0.92));
      m.ball('stone', s * 4.7, 5.9, 8.05, 1.95, hi, 0.72, 7);
      // Curved side temple & rounded cheek-to-ear stone relief (strictly |x| >= 7.25 -> never inside cave!)
      m.tube('stone', [s * 7.5, 0.3, 4.2], [s * 7.2, 8.6, 3.8], 1.2, 1.05, 6, shade(stone, 0.94));
      m.tube('stone', [s * 7.5, 0.3, -0.4], [s * 7.2, 8.6, -0.4], 1.28, 1.1, 6, stone);
      m.tube('stone', [s * 7.35, 0.3, -7.45], [s * 7.0, 8.6, -7.25], 1.35, 1.15, 6, shade(stone, 0.9));
      // Sloped upper-third skull taper along +-X sides (y = 8.0..12.2, curving inward toward the crown!)
      m.tube('stone', [s * 7.25, 7.8, 4.0], [s * 6.45, 12.15, 3.4], 1.08, 0.72, 6, shade(stone, 0.98));
      m.tube('stone', [s * 7.25, 7.8, -0.4], [s * 6.45, 12.15, -0.4], 1.15, 0.78, 6, hi);
      m.tube('stone', [s * 7.05, 7.8, -7.25], [s * 6.3, 12.15, -6.55], 1.18, 0.76, 6, shade(stone, 0.92));
      // Stacked carved horizontal temple & jaw bands along +-X sides (skipping West fissure z in [-5.2, -3.0] below y = 3.2!)
      for (const [by, bw, out] of [[0.6, 0.85, 0.55], [3.6, 0.78, 0.62], [7.2, 0.72, 0.52]]) {
        if (s < 0 && by < 3.2) {
          m.box('stone', s * (7.25 + out * 0.5), by, 1.9, out, bw, 9.8, hi);
          m.box('stone', s * (7.25 + out * 0.5), by, -6.5, out, bw, 2.2, hi);
        } else {
          m.box('stone', s * (7.25 + out * 0.5), by, -0.2, out, bw, 14.0, hi);
        }
      }
      // Big Mesoamerican Ear Ornaments on +-X sides: giant ear-spool disc + jade plug + dangling carved pendant!
      m.tube('stone', [s * 7.4, 5.9, 1.6], [s * 9.0, 5.9, 1.6], 1.75, 1.5, 10, shade(stone, 0.92));
      m.tube('plain', [s * 8.85, 5.9, 1.6], [s * 9.15, 5.9, 1.6], 0.82, 0.82, 8, GOLD);
      m.tube('glow', [s * 9.08, 5.9, 1.6], [s * 9.22, 5.9, 1.6], 0.38, 0.38, 8, 0x4ef0a8);
      m.box('stone', s * 8.2, 3.6, 1.6, 0.95, 1.1, 1.25, hi); // dangling ear-lobe ornament
      m.box('plain', s * 8.68, 3.85, 1.6, 0.14, 0.62, 0.65, GOLD);
      // Deeply recessed eye socket + softly glowing jade-amber eye!
      m.box('stone', s * 3.2, 8.1, 7.85, 2.4, 1.5, 0.9, dark);
      m.ball('glow', s * 3.2, 8.85, 8.1, 0.78, 0x6bffa8, 0.65, 8);
      m.ball('glow', s * 3.2, 8.85, 8.46, 0.34, 0xdcff9a, 0.7, 6);
      // Heavy slanted stone brow ridge over each eye
      m.tube('stone', [s * 1.0, 9.75, 8.4], [s * 5.9, 10.35, 7.9], 0.72, 0.58, 6, hi);
      // Curved stone mouth fangs flanking the open mouth doorway!
      m.tube('stone', [s * 1.85, 3.55, 7.85], [s * 1.72, 2.45, 7.95], 0.36, 0.08, 5, 0xd8d0ba);
      m.tube('stone', [s * 0.95, 3.55, 7.95], [s * 0.9, 2.85, 8.02], 0.28, 0.07, 5, 0xd8d0ba);
      // Moss cushions on temples & crown shoulders
      m.ball('moss', s * 5.0, 10.8, 6.6, 1.4, moss, 0.5, 6);
      m.ball('moss', s * 7.4, 7.6, -2.6, 1.25, moss, 0.55, 6);
    }
    // 2. Bold tapered stone nose bridge, flared nostrils & upper lip
    m.tube('stone', [0, 9.5, 8.15], [0, 5.4, 9.2], 0.85, 1.28, 6, hi);
    for (const s of [-1, 1]) m.ball('stone', s * 0.95, 5.55, 8.88, 0.7, stone, 0.75, 6);
    m.tube('stone', [-3.6, 4.0, 8.15], [3.6, 4.0, 8.15], 0.65, 0.65, 6, shade(stone, 0.96));
    // 3. Sculpted Back-of-Head (-Z): rounded lower hair braids + INWARD-SLOPED upper skull cap so it reads as a head from behind!
    for (const [by, bw, out] of [[3.6, 0.8, 0.65], [7.2, 0.78, 0.72]]) {
      m.box('stone', 0, by, -7.85 - out * 0.45, 13.6, bw, out, shade(stone, 0.94));
    }
    for (let i = -3; i <= 3; i++) {
      const bx = i * 1.9, yBot = Math.abs(i) <= 1 ? 3.55 : 0.35; // leaves North back exit x in [-1.6, 1.6], y = 0..3.0 open!
      // Lower vertical locks (yBot -> 8.2), then curving INWARD strictly outside z = -7.80 so zero dark cave wall pokes through!
      m.tube('stone', [bx, yBot, -8.55], [bx * 0.96, 8.2, -9.0], 0.74, 0.7, 6, i % 2 ? hi : shade(stone, 0.9));
      m.tube('stone', [bx * 0.96, 7.9, -9.0], [bx * 0.80, 12.25, -7.96], 0.7, 0.46, 6, i % 2 ? shade(stone, 0.96) : hi);
      m.box('plain', bx, 5.6 + (i % 2) * 0.6, -8.98, 0.68, 0.32, 0.14, GOLD); // carved hair-clasp relief
    }
    // Upper-back & side light masonry cranial boulders of varied sizes + lush moss caps on top (strictly outside inner cave!)
    const lt1 = mix(stone, 0xd8d0ba, 0.5), lt2 = mix(stone, 0xe4dcc8, 0.62);
    for (const [bx, by, bz, br, bsy, mTop] of [
      [-5.2, 9.4, -8.85, 1.35, 0.78, true], [-2.5, 9.9, -9.05, 1.62, 0.82, false], [0.2, 9.5, -9.1, 1.48, 0.8, true],
      [2.8, 9.8, -8.98, 1.55, 0.84, false], [5.3, 9.3, -8.82, 1.28, 0.76, true],
      [-4.1, 11.4, -8.55, 1.05, 0.72, true], [-1.5, 11.6, -8.65, 1.24, 0.76, true],
      [1.6, 11.5, -8.62, 1.18, 0.74, true], [4.2, 11.3, -8.52, 0.96, 0.7, true],
    ]) {
      m.ball('plain', bx, by, bz, br, br > 1.4 ? lt1 : lt2, bsy, 6);
      if (mTop) m.ball('moss', bx, by + br * bsy * 0.62, bz, br * 0.82, moss, 0.42, 6);
    }
    for (const s of [-1, 1]) {
      m.ball('plain', s * 8.25, 9.6, 2.0, 1.32, lt1, 0.8, 6);
      m.ball('moss', s * 8.2, 10.45, 2.0, 1.05, moss, 0.42, 6);
      m.ball('plain', s * 8.32, 10.1, -3.2, 1.48, lt2, 0.82, 6);
      m.ball('moss', s * 8.25, 11.0, -3.2, 1.12, moss, 0.42, 6);
    }
    m.ball('moss', 0, 11.55, -8.55, 1.85, moss, 0.48, 6);
    m.ball('moss', 0, 10.9, 7.6, 1.55, moss, 0.45, 6);
    // 4. Ornate feathered Mesoamerican stone headdress crown crest (y = 11.4..17.2) wrapping front & rear crown!
    m.tube('stone', [-6.6, 11.4, 6.4], [6.6, 11.4, 6.4], 0.74, 0.74, 6, hi);
    for (let i = -3; i <= 3; i++) {
      const hPlume = 4.8 - Math.abs(i) * 0.65;
      m.tube('stone', [i * 1.7, 11.6, 6.3], [i * 2.0, 11.6 + hPlume, 6.7], 0.58, 0.24, 5, i % 2 ? hi : moss);
      if (Math.abs(i) <= 1) m.ball('glow', i * 1.7, 11.9, 6.95, 0.28, GOLD, 1, 6);
    }
    for (let i = -2; i <= 2; i++) {
      const hBack = 2.6 - Math.abs(i) * 0.4;
      m.tube('stone', [i * 1.8, 12.1, -6.95], [i * 1.5, 12.1 + hBack, -6.6], 0.48, 0.2, 5, i % 2 ? moss : hi);
    }
  },

  /** Glowing jungle cave jade-cyan crystal cluster growing out of mossy rock. */
  lm_cave_crystals(m, p) {
    const s = p.s ?? 1.0, c = p.c ?? 0x4ef0a8;
    m.ball('stone', 0, 0.15 * s, 0, 0.55 * s, 0x62665c, 0.55, 6);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2 + 0.3, lean = i ? 0.35 : 0.05, ch = (i ? 0.75 + (i % 3) * 0.25 : 1.35) * s;
      m.tube('glow', [0, 0.15 * s, 0], [Math.cos(a) * lean * ch, ch, Math.sin(a) * lean * ch], 0.15 * s, 0.02, 5, c);
    }
  },

  // =========================================================================
  // BATCH 4 — DOG PARK PROPS (friendly, colourful, zero snow, double-sided)
  // =========================================================================

  /** Colourful wooden-bordered park flowerbed with lush leaves & blooms. */
  lm_flowerbed(m, p) {
    const w = p.w ?? 2.8, d = p.d ?? 1.0, c = p.c ?? 0xb87a42;
    m.box('wood', 0, 0, 0, w, 0.28, d, c);
    m.box('moss', 0, 0.24, 0, w - 0.18, 0.08, d - 0.18, 0x4c6e34);
    const cols = [0xf2c144, 0xe85a6b, 0xf7f2e4, 0x8b6be8, 0xff8c42];
    const n = Math.max(3, Math.round(w * 1.9));
    for (let i = 0; i < n; i++) {
      const fx = -w / 2 + 0.35 + (i * (w - 0.7)) / Math.max(1, n - 1);
      const fz = ((i % 2) ? 0.18 : -0.18) * Math.min(1, d);
      m.box('moss', fx, 0.3, fz, 0.32, 0.16, 0.32, i % 2 ? 0x4f913c : 0x64a846);
      m.box('plain', fx, 0.45, fz, 0.18, 0.14, 0.18, cols[i % cols.length]);
    }
  },

  /** Trimmed rounded dog-park ornamental hedge (two fresh greens, zero snow). */
  lm_hedge(m, p) {
    const w = p.w ?? 3.4, h = p.h ?? 1.15, d = p.d ?? 0.9;
    m.box('moss', 0, 0, 0, w, h * 0.82, d, 0x488736);
    m.box('moss', 0, h * 0.78, 0, w - 0.16, h * 0.22, d - 0.16, 0x5ea144);
    const n = Math.max(2, Math.round(w / 1.15));
    for (let i = 0; i < n; i++) {
      const hx = -w / 2 + (i + 0.5) * (w / n);
      m.ball('moss', hx, h * 0.78, 0, d * 0.48, i % 2 ? 0x64aa48 : 0x4f913c, 0.65, 5);
    }
  },

  /** Cheerful striped double-sided sun awning projecting toward local -Z (origin at wall mount height). */
  lm_awning(m, p) {
    const w = p.w ?? 3.6, d = p.d ?? 1.35, drop = p.drop ?? 0.42;
    const c1 = p.c ?? 0xd84c3e, c2 = p.c2 ?? 0xf7f2e4;
    const stripes = Math.max(4, Math.round(w / 0.52)), sw = w / stripes;
    for (let i = 0; i < stripes; i++) {
      const x0 = -w / 2 + i * sw, x1 = x0 + sw, col = i % 2 ? c2 : c1;
      // Top slope (+Y) and bottom underside (-Y) so double-sided when standing under awning!
      quad(m, 'cloth', [x0, 0, 0], [x1, 0, 0], [x1, -drop, -d], [x0, -drop, -d], col);
      quad(m, 'cloth', [x0, -drop - 0.03, -d], [x1, -drop - 0.03, -d], [x1, -0.03, 0], [x0, -0.03, 0], shade(col, 0.82));
      m.box('cloth', (x0 + x1) / 2, -drop - 0.22, -d, sw - 0.01, 0.22, 0.05, col, { bottom: true });
    }
    // Painted steel support arms bolted back to wall (nothing floats)
    for (const s of [-1, 1]) {
      const ax = s * (w / 2 - 0.12);
      m.tube('metal', [ax, -drop - 0.02, -d + 0.06], [ax, -drop - 0.35, 0], 0.035, 0.035, 4, IRON);
    }
  },

  /** Colourful dog paw-print emblem (one large round pad + four round toes; flat floor medallion if flat: true). */
  lm_paw_print(m, p) {
    const s = p.s ?? 1.0, c = p.c ?? 0xd84c3e;
    if (p.flat) {
      m.cyl('plain', 0, 0, 0.14 * s, 0.30 * s, 0.025, c, 8);
      for (const sx of [-0.14, 0.14]) m.cyl('plain', sx * s, 0, 0.24 * s, 0.16 * s, 0.025, c, 7);
      for (const [tx, tz] of [[-0.36, -0.14], [-0.13, -0.38], [0.13, -0.38], [0.36, -0.14]]) {
        m.cyl('plain', tx * s, 0, tz * s, 0.13 * s, 0.025, c, 7);
      }
      return;
    }
    // Wall paw print facing -Z: one big round palm pad (with rounded lower lobes) + four distinct round circular toes!
    m.tube('plain', [0, -0.14 * s, 0.01], [0, -0.14 * s, -0.045], 0.25 * s, 0.25 * s, 8, c);
    for (const sx of [-0.14, 0.14]) {
      m.tube('plain', [sx * s, -0.24 * s, 0.01], [sx * s, -0.24 * s, -0.045], 0.15 * s, 0.15 * s, 7, c);
    }
    for (const [tx, ty] of [[-0.35, 0.12], [-0.13, 0.33], [0.13, 0.33], [0.35, 0.12]]) {
      m.tube('plain', [tx * s, ty * s, 0.01], [tx * s, ty * s, -0.045], 0.115 * s, 0.115 * s, 7, c);
    }
  },

  /**
   * Walk-through striped agility canvas tunnel along local X (origin at ground center).
   * Double-sided arch (outer +Y/outward, inner -Y/inward) with headroom 2.68 m inside!
   */
  lm_agility_tunnel(m, p) {
    const len = p.l ?? 6.0, bands = 6, seg = 8, ro = 1.48, ri = 1.32, cy = 1.36;
    const c1 = p.c ?? 0xf2c144, c2 = p.c2 ?? 0x3b7bc4, strap = 0xd84c3e;
    const a0 = -0.10 * PI, a1 = 1.10 * PI;
    const pt = (r, a) => [Math.max(0.02, cy + r * Math.sin(a)), r * Math.cos(a)];
    const dx = len / bands;
    for (let b = 0; b < bands; b++) {
      const xA = -len / 2 + b * dx, xB = xA + dx, col = b % 2 ? c2 : c1, inner = shade(col, 0.84);
      for (let i = 0; i < seg; i++) {
        const aa = a0 + (i / seg) * (a1 - a0), ab = a0 + ((i + 1) / seg) * (a1 - a0);
        const [yAo, zAo] = pt(ro, aa), [yBo, zBo] = pt(ro, ab);
        const [yAi, zAi] = pt(ri, aa), [yBi, zBi] = pt(ri, ab);
        // Outer shell (faces OUTWARD / +Y at top)
        quad(m, 'cloth', [xA, yAo, zAo], [xB, yAo, zAo], [xB, yBo, zBo], [xA, yBo, zBo], col);
        // Inner ceiling & wall (faces INWARD / -Y at top -> passes upward ceiling raycast!)
        quad(m, 'cloth', [xA, yAi, zAi], [xA, yBi, zBi], [xB, yBi, zBi], [xB, yAi, zAi], inner);
      }
    }
    // Crisp ring end-caps at both tunnel mouths + weighted anchor sandbags outside tunnel
    for (const sx of [-1, 1]) {
      const x = sx * (len / 2);
      for (let i = 0; i < seg; i++) {
        const aa = a0 + (i / seg) * (a1 - a0), ab = a0 + ((i + 1) / seg) * (a1 - a0);
        const [yAo, zAo] = pt(ro, aa), [yBo, zBo] = pt(ro, ab);
        const [yAi, zAi] = pt(ri, aa), [yBi, zBi] = pt(ri, ab);
        if (sx < 0) quad(m, 'cloth', [x, yAo, zAo], [x, yBo, zBo], [x, yBi, zBi], [x, yAi, zAi], strap);
        else quad(m, 'cloth', [x, yAi, zAi], [x, yBi, zBi], [x, yBo, zBo], [x, yAo, zAo], strap);
      }
    }
    for (const bx of [-len * 0.3, len * 0.3]) for (const sz of [-1, 1]) {
      m.box('cloth', bx, 0, sz * 1.56, 0.72, 0.34, 0.36, strap);
    }
  },

  /** Colourful agility seesaw (teeter-totter) along local X on painted steel A-frame fulcrum. */
  lm_seesaw(m, p) {
    const len = p.l ?? 4.6, w = 0.62, tilt = 0.56;
    // Red painted steel fulcrum stand
    m.box('metal', 0, 0, 0, 0.9, 0.1, 0.96, 0xd84c3e);
    for (const sz of [-0.36, 0.36]) {
      m.tube('metal', [-0.36, 0.08, sz], [0, 0.68, sz], 0.055, 0.055, 5, 0xd84c3e);
      m.tube('metal', [0.36, 0.08, sz], [0, 0.68, sz], 0.055, 0.055, 5, 0xd84c3e);
    }
    m.tube('metal', [0, 0.68, -0.44], [0, 0.68, 0.44], 0.06, 0.06, 6, IRON);
    // Tilted plank (blue center + sunny yellow contact zones at both ends, double-sided top & bottom)
    const segs = [[-0.5, -0.26, 0xf2c144], [-0.26, 0.26, 0x3b7bc4], [0.26, 0.5, 0xf2c144]];
    const yAt = (t) => 0.74 + t * 2 * tilt, hw = w / 2, th = 0.08;
    for (const [t0, t1, col] of segs) {
      const x0 = t0 * len, x1 = t1 * len, y0 = yAt(t0), y1 = yAt(t1);
      quad(m, 'wood', [x0, y0, hw], [x1, y1, hw], [x1, y1, -hw], [x0, y0, -hw], col);
      quad(m, 'wood', [x0, y0 - th, -hw], [x1, y1 - th, -hw], [x1, y1 - th, hw], [x0, y0 - th, hw], shade(col, 0.75));
      quad(m, 'wood', [x0, y0 - th, hw], [x1, y1 - th, hw], [x1, y1, hw], [x0, y0, hw], shade(col, 0.88));
      quad(m, 'wood', [x1, y1 - th, -hw], [x0, y0 - th, -hw], [x0, y0, -hw], [x1, y1, -hw], shade(col, 0.88));
    }
  },

  /** Agility jumping tyre hoop in painted wooden frame (walkable opening facing -Z/+Z). */
  lm_agility_hoop(m, p) {
    const w = 2.6, h = 2.55, hw = w / 2;
    for (const s of [-1, 1]) {
      m.box('wood', s * hw, 0, 0, 0.18, h, 0.18, 0xf5f2ea);
      m.box('wood', s * hw, 0, 0, 0.22, 0.16, 1.0, 0x3b7bc4); // wide stabilizing foot
    }
    m.box('wood', 0, h, 0, w + 0.3, 0.18, 0.22, 0xd84c3e, { bottom: true });
    // Striped octagonal suspended jumping ring
    const r = 0.76, cy = 1.38, n = 8;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * PI * 2, a1 = ((i + 1) / n) * PI * 2;
      m.tube('cloth', [Math.cos(a0) * r, cy + Math.sin(a0) * r, 0], [Math.cos(a1) * r, cy + Math.sin(a1) * r, 0], 0.11, 0.11, 5, i % 2 ? 0xf7f2e4 : 0xd84c3e);
    }
    // Support chains holding the hoop to the timber frame
    for (const [ax, ay, bx, by] of [[-hw, cy, -r, cy], [hw, cy, r, cy], [0, h, 0, cy + r]]) {
      m.tube('metal', [ax, ay, 0], [bx, by, 0], 0.025, 0.025, 4, IRON);
    }
  },

  /** Row of 6 alternating red/white agility weave slalom poles along local X. */
  lm_weave_poles(m, p) {
    const n = p.n ?? 6, sp = 0.86, len = (n - 1) * sp;
    m.box('metal', 0, 0, 0, len + 0.5, 0.06, 0.18, 0x454c56);
    for (let i = 0; i < n; i++) {
      const px = -len / 2 + i * sp;
      m.box('metal', px, 0, 0, 0.14, 0.07, 0.52, 0x626c76);
      m.cyl('plain', px, 0.06, 0, 0.04, 1.18, i % 2 ? 0xf5f2ea : 0xd84c3e, 5);
      m.cyl('plain', px, 0.65, 0, 0.044, 0.18, i % 2 ? 0xd84c3e : 0xf2c144, 5);
    }
  },

  /** Cosy cushioned dog hotel bed with bolster walls and a miniature chew bone toy. */
  lm_dog_bed(m, p) {
    const w = p.w ?? 1.5, d = p.d ?? 1.15, c = p.c ?? 0xd84c3e, pad = p.pad ?? 0xf3e7cc;
    m.box('cloth', 0, 0, 0, w, 0.18, d, pad);
    m.box('cloth', 0, 0.16, d / 2 - 0.11, w, 0.24, 0.22, c);
    m.box('cloth', -w / 2 + 0.11, 0.16, 0, 0.22, 0.24, d, c);
    m.box('cloth', w / 2 - 0.11, 0.16, 0, 0.22, 0.24, d, c);
    m.box('cloth', -w * 0.28, 0.16, -d / 2 + 0.11, w * 0.44, 0.18, 0.2, c);
    // Tiny chew bone resting on the pillow
    m.box('plain', 0.15, 0.18, -0.05, 0.34, 0.08, 0.1, 0xf7f1e1);
    for (const s of [-1, 1]) m.ball('plain', 0.15 + s * 0.18, 0.22, -0.05, 0.07, 0xf7f1e1, 1, 5);
  },

  /** Raised timber twin dog food & water bowl stand on paw mat. */
  lm_pet_bowl(m, p) {
    const c = p.c ?? 0xb87a42;
    m.box('cloth', 0, 0, 0, 1.15, 0.025, 0.65, 0x4ea894);
    m.box('wood', 0, 0.025, 0, 0.88, 0.24, 0.44, c);
    m.cyl('metal', -0.22, 0.24, 0, 0.16, 0.1, 0xd84c3e, 7);
    m.cyl('plain', -0.22, 0.31, 0, 0.13, 0.04, 0x704828, 6); // kibble
    m.cyl('metal', 0.22, 0.24, 0, 0.16, 0.1, 0x3b7bc4, 7);
    m.cyl('plain', 0.22, 0.31, 0, 0.13, 0.03, 0x6ec6de, 6); // fresh water
  },

  /** Hydraulic veterinary/salon dog grooming table with overhead leash arm & tools. */
  lm_grooming_table(m, p) {
    m.box('metal', 0, 0, 0, 1.0, 0.08, 0.72, 0x626c76);
    m.cyl('metal', 0, 0.08, 0, 0.11, 0.76, 0xc8d0d8, 6);
    m.box('metal', 0, 0.84, 0, 1.38, 0.08, 0.84, 0xe8edf0, { bottom: true });
    m.box('cloth', 0, 0.92, 0, 1.3, 0.04, 0.76, 0x3e9e8c); // non-slip grooming mat
    // Chrome overhead grooming arm & loop
    m.cyl('metal', -0.62, 0.92, 0, 0.03, 0.92, 0xd4dce4, 5);
    m.box('metal', -0.22, 1.8, 0, 0.86, 0.04, 0.04, 0xd4dce4);
    m.cyl('cloth', 0.15, 1.42, 0, 0.02, 0.38, 0xd84c3e, 4);
    // Side caddy with colourful dog shampoo bottles
    m.box('wood', 0.54, 0.96, -0.28, 0.22, 0.22, 0.16, 0xf2c144);
    m.cyl('plain', 0.42, 0.96, -0.26, 0.05, 0.24, 0xe85a6b, 5);
  },

  /**
   * 19 m HERO sculpted Giant Dog Bone resting prominently at y = 2.75..5.70 m!
   * Thick gleaming ivory hourglass shaft (1.60 m tall, cleanly visible above & beyond the compact hut below),
   * four massive 2.96 m-diameter round knuckles towering proudly 1.4 m ABOVE the narrow boardwalk at both ends,
   * and smooth downward-facing underside (ny < 0) — unmistakable dog-bone silhouette from 60 m!
   */
  lm_giant_bone(m, p) {
    const bone = p.c ?? 0xf8f4ea, hi = mix(bone, 0xffffff, 0.35), sh = shade(bone, 0.88);
    const wood = 0xa86e3b, dark = 0x6b4324;
    // 1. Thick sculpted 6-station gleaming ivory bone shaft (x in [-7.2, 7.2], y = 2.75..4.35, 1.60 m thick!)
    // CCW profile in (z, y) so every quad faces cleanly OUTWARD (+Y top, -Y bottom, +-Z sides!)
    const xs = [-7.2, -5.2, -2.2, 2.2, 5.2, 7.2];
    const ws = [1.34, 1.12, 0.92, 0.92, 1.12, 1.34];
    const prof = [
      [1.12, 4.30], [-1.12, 4.30], [-1.52, 3.92], [-1.54, 3.32],
      [-1.02, 2.76], [1.02, 2.76], [1.54, 3.32], [1.52, 3.92],
    ];
    for (let k = 0; k < xs.length - 1; k++) {
      const xA = xs[k], xB = xs[k + 1], wA = ws[k], wB = ws[k + 1];
      for (let j = 0; j < prof.length; j++) {
        const j1 = (j + 1) % prof.length;
        const [z0, y0] = prof[j], [z1, y1] = prof[j1];
        const col = j === 0 ? hi : (j === 4 ? sh : bone);
        quad(m, 'plain',
          [xA, y0, z0 * wA], [xB, y0, z0 * wB],
          [xB, y1, z1 * wB], [xA, y1, z1 * wA], col);
      }
    }
    // 2. FOUR MASSIVE 2.96 m-DIAMETER ROUND BONE KNUCKLES towering proudly ABOVE & BEYOND both ends!
    for (const sx of [-1, 1]) {
      // Ivory bridge saddle between the twin giant knuckles (walkable central lane z in [-0.92, 0.92], bottom: true!)
      m.box('plain', sx * 7.6, 2.86, 0, 2.2, 1.44, 2.6, bone, { bottom: true });
      for (const sz of [-1, 1]) {
        // Thick tapered neck flaring seamlessly from shaft into each huge round knuckle (strictly below y = 4.30 boardwalk!)
        m.tube('plain', [sx * 5.6, 3.42, sz * 1.25], [sx * 7.55, 4.18, sz * 2.38], 0.88, 1.24, 7, bone);
        // Giant proud spherical bone knuckle (r = 1.48 m -> 2.96 m diameter, rises to y = 5.70 m = 1.4 m above deck!)
        m.ball('plain', sx * 7.65, 4.25, sz * 2.42, 1.48, hi, 0.96, 8);
        m.ball('plain', sx * 8.25, 4.05, sz * 2.15, 1.16, bone, 0.92, 7);
      }
    }
    // 3. Narrow sleek timber boardwalk slats down the bone spine (1.56 m wide — leaves curved white bone shoulders exposed!)
    m.box('wood', 0, 4.30, 0, 16.4, 0.05, 1.56, 0xc88a4b);
    for (let px = -5.6; px <= 5.61; px += 2.8) {
      for (const sz of [-1, 1]) m.box('wood', px, 4.32, sz * 0.92, 0.1, 0.96, 0.1, dark);
      if (px < 5.5) for (const sz of [-1, 1]) {
        m.tube('cloth', [px, 5.18, sz * 0.92], [px + 2.8, 5.18, sz * 0.92], 0.04, 0.04, 4, 0xd84c3e);
        m.tube('cloth', [px, 4.78, sz * 0.92], [px + 2.8, 4.78, sz * 0.92], 0.03, 0.03, 4, 0xf2c144);
      }
    }
    // 4. Stout angled painted-wood A-frame trestles supporting both outer ends (strictly outside compact ground hut!)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        m.tube('wood', [sx * 6.0, 0, sz * 2.65], [sx * 5.6, 3.1, sz * 1.15], 0.22, 0.18, 6, wood);
      }
      m.tube('wood', [sx * 5.8, 1.65, -2.1], [sx * 5.8, 1.65, 2.1], 0.11, 0.11, 5, dark);
    }
    // Playful red collar strap & golden bone tag centered on both exposed shaft sides!
    for (const sz of [-1, 1]) {
      m.box('cloth', 0, 2.74, sz * 1.44, 0.72, 1.56, 0.12, 0xd84c3e);
      m.box('plain', 0, 3.16, sz * 1.52, 0.56, 0.56, 0.06, GOLD);
    }
  },

  /** Angled timber climbing ramp with crossed hemp rope net & double-sided underside (rises toward local -Z). */
  lm_climb_net(m, p) {
    const w = p.w ?? 2.2, l = p.l ?? 4.6, h = p.h ?? 2.1, hw = w / 2, hl = l / 2;
    const wood = 0xa86e3b, rope = 0xd6b576, rail = 0xd84c3e;
    // Solid sloped timber backing plank (top +Y and bottom -Y so walkable and double-sided!)
    quad(m, 'wood', [-hw, 0, hl], [hw, 0, hl], [hw, h, -hl], [-hw, h, -hl], wood);
    quad(m, 'wood', [-hw, h - 0.18, -hl], [hw, h - 0.18, -hl], [hw, -0.18, hl], [-hw, -0.18, hl], shade(wood, 0.72));
    // Side timber stringers & colourful handrails
    for (const s of [-1, 1]) {
      m.tube('wood', [s * hw, 0, hl], [s * hw, h, -hl], 0.1, 0.1, 5, shade(wood, 0.8));
      m.tube('wood', [s * hw, 0.95, hl], [s * hw, h + 0.95, -hl], 0.065, 0.065, 5, rail);
      for (const t of [0.15, 0.5, 0.85]) {
        const z = hl - t * l, y = t * h;
        m.box('wood', s * hw, y, z, 0.1, 0.96, 0.1, shade(wood, 0.75));
      }
    }
    // Crossed hemp climbing net rungs on top surface
    const rungs = 7;
    for (let i = 1; i < rungs; i++) {
      const t = i / rungs, z = hl - t * l, y = t * h + 0.04;
      m.tube('cloth', [-hw + 0.12, y, z], [hw - 0.12, y, z], 0.045, 0.045, 4, rope);
    }
    for (const rx of [-hw * 0.48, 0, hw * 0.48]) {
      m.tube('cloth', [rx, 0.05, hl - 0.15], [rx, h + 0.05, -hl + 0.15], 0.04, 0.04, 4, rope);
    }
  },

  /** Cheerful curved red-and-yellow dog-park chute slide descending toward local +X (double-sided underside!). */
  lm_park_slide(m, p) {
    const len = p.l ?? 7.4, w = p.w ?? 2.2, h = p.h ?? 4.2, hw = w / 2, seg = 6;
    const chute = 0xf2c144, rail = 0xd84c3e, post = 0x3b7bc4;
    // Slight smooth curve flattening out nicely near ground exit
    const yAt = (t) => h * Math.pow(1 - t, 1.18);
    for (let i = 0; i < seg; i++) {
      const t0 = i / seg, t1 = (i + 1) / seg;
      const x0 = -len / 2 + t0 * len, x1 = -len / 2 + t1 * len;
      const y0 = yAt(t0), y1 = yAt(t1);
      // Top chute (+Y) and bottom underside (-Y -> passes upward raycasts!)
      quad(m, 'metal', [x0, y0, hw], [x1, y1, hw], [x1, y1, -hw], [x0, y0, -hw], chute);
      quad(m, 'metal', [x0, y0 - 0.18, -hw], [x1, y1 - 0.18, -hw], [x1, y1 - 0.18, hw], [x0, y0 - 0.18, hw], shade(rail, 0.82));
      for (const s of [-1, 1]) {
        const z = s * (hw + 0.06);
        m.tube('metal', [x0, y0 + 0.28, z], [x1, y1 + 0.28, z], 0.12, 0.12, 5, rail);
        m.tube('metal', [x0, y0 + 0.02, z], [x1, y1 + 0.02, z], 0.1, 0.1, 5, shade(rail, 0.88));
      }
    }
    // Support legs under upper & mid slide + cheerful entry arch bar at top
    for (const frac of [0.22, 0.56]) {
      const sx = -len / 2 + frac * len, sy = yAt(frac) - 0.12;
      for (const sz of [-hw * 0.8, hw * 0.8]) m.cyl('metal', sx, 0, sz, 0.09, sy, post, 6);
      m.box('metal', sx, sy - 0.18, 0, 0.16, 0.16, w * 0.85, post, { bottom: true });
    }
    for (const sz of [-hw, hw]) m.cyl('metal', -len / 2, h, sz, 0.06, 1.25, post, 5);
    m.tube('metal', [-len / 2, h + 1.2, -hw], [-len / 2, h + 1.2, hw], 0.065, 0.065, 5, rail);
  },

  /**
   * Double-sided octagonal wooden pagoda pavilion roof with exposed rafters & finial spire.
   * Origin at eaves center (y = 0 at eaves, y = h at peak). Every underside face points DOWN (ny < 0)!
   */
  lm_oct_roof(m, p) {
    const r = p.r ?? 8.2, h = p.h ?? 3.4, c = p.c ?? 0x2f7d6e, under = p.under ?? 0x7d502d, beam = 0x54341c;
    const peak = [0, h, 0], inPeak = [0, h - 0.24, 0];
    const outer = [], inner = [];
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) * (PI / 4);
      outer.push([Math.cos(a) * r, 0, Math.sin(a) * r]);
      inner.push([Math.cos(a) * (r - 0.28), -0.06, Math.sin(a) * (r - 0.28)]);
    }
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      // Outer shingled slope (+Y)
      m.poly('wood', [outer[i], peak, outer[j]], null, lin(i % 2 ? c : shade(c, 0.92)));
      // Inner timber plank ceiling (-Y -> visible from below, passes upward raycast!)
      m.poly('wood', [inner[i], inner[j], inPeak], null, lin(i % 2 ? under : shade(under, 0.9)));
      // Fascia eaves beam & exposed diagonal hip rafter
      m.tube('wood', outer[i], outer[j], 0.11, 0.11, 4, 0xf2eadc);
      m.tube('wood', inner[i], inPeak, 0.09, 0.07, 4, beam);
    }
    // Octagonal cupola cap + warm golden pagoda finial lantern
    m.cyl('wood', 0, h - 0.12, 0, 0.85, 0.32, 0xf2eadc, 8, 0.55);
    m.cyl('metal', 0, h + 0.18, 0, 0.08, 0.95, GOLD, 6, 0.03);
    m.ball('glow', 0, h + 1.15, 0, 0.22, WARM, 1.1, 6);
  },

  /** Pond shoreline cattail reed clump with floating green lily pads & pink water-lily bloom. */
  lm_reeds(m, p) {
    const s = p.s ?? 1.0;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * PI * 2 + 0.2, rad = (0.14 + (i % 3) * 0.16) * s;
      const rx = Math.cos(a) * rad, rz = Math.sin(a) * rad, rh = (1.1 + (i % 3) * 0.32) * s;
      m.tube('moss', [rx, 0, rz], [rx * 1.4, rh, rz * 1.4], 0.032 * s, 0.018 * s, 4, i % 2 ? 0x4f913c : 0x62a846);
      if (i % 2 === 0) m.cyl('wood', rx * 1.32, rh * 0.72, rz * 1.32, 0.055 * s, 0.26 * s, 0x5c3720, 5);
    }
    // Floating lily pads & blossom
    m.cyl('moss', 0.65 * s, 0.02, 0.35 * s, 0.34 * s, 0.025, 0x489140, 7);
    m.cyl('moss', -0.58 * s, 0.02, 0.42 * s, 0.28 * s, 0.025, 0x5aa34c, 7);
    m.ball('plain', 0.65 * s, 0.09, 0.35 * s, 0.1 * s, 0xf28ba8, 0.7, 5);
  },

  /** Snow-free cheerful wooden park rowing boat with benches & crossed oars (length along local X). */
  lm_park_boat(m, p) {
    const c = p.c ?? 0x3b7bc4, trim = 0xf5f0e2, wood = 0xb57b42;
    // Tapered boat hull (bow & stern points + flat bottom + gunwales)
    m.box('wood', 0, 0.02, 0, 2.4, 0.12, 1.18, wood);
    for (const sz of [-0.58, 0.58]) {
      m.box('wood', 0, 0.08, sz, 2.35, 0.46, 0.09, c);
      m.box('wood', 0, 0.52, sz, 2.45, 0.07, 0.13, trim);
    }
    for (const sx of [-1, 1]) {
      m.tube('wood', [sx * 1.15, 0.26, -0.55], [sx * 1.72, 0.36, 0], 0.22, 0.12, 5, c);
      m.tube('wood', [sx * 1.15, 0.26, 0.55], [sx * 1.72, 0.36, 0], 0.22, 0.12, 5, c);
      m.box('wood', sx * 1.2, 0.44, 0, 0.42, 0.08, 0.85, wood);
    }
    // Two timber rowing thwarts & pair of resting wooden oars
    for (const bx of [-0.48, 0.48]) m.box('wood', bx, 0.36, 0, 0.32, 0.06, 1.12, wood, { bottom: true });
    m.tube('wood', [-1.05, 0.48, -0.32], [0.95, 0.52, 0.32], 0.035, 0.035, 4, 0xd4a464);
    m.box('wood', 1.05, 0.46, 0.34, 0.44, 0.04, 0.14, 0xd84c3e);
    m.tube('wood', [-1.05, 0.48, 0.32], [0.95, 0.52, -0.32], 0.035, 0.035, 4, 0xd4a464);
    m.box('wood', 1.05, 0.46, -0.34, 0.44, 0.04, 0.14, 0xd84c3e);
  },

  /** Snow-free white-and-teal Veterinary Pet Ambulance van (front faces local -Z, length 5.6 m). */
  lm_ambulance(m, p) {
    const white = 0xf4f4ee, teal = 0x2f9482, red = 0xd83f35, dark = 0x2b3036;
    // Lower chassis & 4 chunky tyres
    m.box('metal', 0, 0.28, 0.1, 2.18, 0.34, 5.2, dark);
    for (const sx of [-1.04, 1.04]) for (const sz of [-1.62, 1.58]) {
      m.tube('plain', [sx - 0.14, 0.42, sz], [sx + 0.14, 0.42, sz], 0.42, 0.42, 8, 0x24262b);
      m.tube('metal', [sx - 0.16, 0.42, sz], [sx + 0.16, 0.42, sz], 0.2, 0.2, 6, 0xc8d0d8);
    }
    // Rear medical box body (z in [-0.7, 2.7], y = 0.55..2.38)
    m.box('metal', 0, 0.55, 1.0, 2.24, 1.82, 3.4, white);
    m.box('plain', 0, 1.08, 1.0, 2.28, 0.36, 3.44, teal); // crisp teal stripe
    // Bold emerald/red vet cross emblems on both sides & rear door
    for (const sx of [-1.14, 1.14]) {
      m.box('plain', sx, 1.42, 1.0, 0.04, 0.66, 0.22, red);
      m.box('plain', sx, 1.64, 1.0, 0.04, 0.22, 0.66, red);
      m.box('plain', sx, 1.56, 2.05, 0.04, 0.46, 0.68, GLASS); // side clinic window
    }
    // Rear double doors, bumper & glowing red brake lights
    m.box('metal', 0, 0.58, 2.71, 1.85, 1.55, 0.05, 0xe8ece8);
    m.box('plain', 0, 1.55, 2.74, 0.06, 0.55, 0.03, dark);
    for (const sx of [-0.78, 0.78]) m.box('glow', sx, 0.72, 2.72, 0.3, 0.22, 0.06, 0xff3b30);
    // Rounded front cab (z in [-2.65, -0.68]) with angled windshield & glowing headlights
    m.box('metal', 0, 0.55, -1.66, 2.12, 0.92, 1.98, white);
    m.box('metal', 0, 1.46, -1.32, 2.04, 0.76, 1.32, white);
    m.box('plain', 0, 1.52, -2.0, 1.84, 0.62, 0.14, GLASS); // windshield
    m.box('plain', 0, 0.82, -2.66, 1.32, 0.36, 0.06, dark); // front grille
    for (const sx of [-0.78, 0.78]) m.box('glow', sx, 0.88, -2.66, 0.32, 0.22, 0.06, 0xfff0b8);
    // Glowing red-and-blue emergency roof lightbar!
    m.box('metal', 0, 2.22, -1.35, 1.32, 0.1, 0.34, dark);
    m.box('glow', -0.4, 2.32, -1.35, 0.44, 0.18, 0.28, 0x2c8dff);
    m.box('glow', 0.4, 2.32, -1.35, 0.44, 0.18, 0.28, 0xff3b30);
    m.box('glow', 0, 2.32, -1.35, 0.28, 0.16, 0.26, 0xffffff);
  },

  /** Stainless-steel vet operating table + IV stand + ceiling-mounted glowing surgical lamp. */
  lm_surgery_table(m, p) {
    const ceilH = p.ceilH ?? 3.75;
    m.box('metal', 0, 0, 0, 0.95, 0.1, 0.72, 0x76828e);
    m.cyl('metal', 0, 0.1, 0, 0.14, 0.78, 0xc8d2dc, 7);
    m.box('metal', 0, 0.88, 0, 1.85, 0.1, 0.92, 0xdde4ec, { bottom: true });
    m.box('cloth', 0, 0.98, 0, 1.42, 0.04, 0.72, 0x3ba88f); // sterile teal drape
    // IV drip stand beside table
    m.cyl('metal', -1.08, 0, -0.25, 0.03, 1.92, 0xc8d2dc, 5);
    m.box('metal', -1.08, 0, -0.25, 0.42, 0.06, 0.42, 0x76828e);
    m.box('plain', -0.95, 1.62, -0.25, 0.14, 0.24, 0.08, 0xd8f0ff); // IV bag
    // Ceiling-mounted articulated surgical lamp (physically attached to ceiling y = ceilH!)
    m.cyl('metal', 0, ceilH - 1.15, 0, 0.055, 1.15, 0xbec8d2, 6);
    m.cyl('metal', 0, ceilH - 1.24, 0, 0.46, 0.14, 0xeef2f5, 8, 0.3);
    m.cyl('glow', 0, ceilH - 1.28, 0, 0.36, 0.05, 0xe8fcff, 8);
  },

  /** Glowing blue veterinary X-ray lightbox wall panel showing a dog skeleton with a swallowed ball! */
  lm_xray_wall(m, p) {
    const w = p.w ?? 2.2, h = p.h ?? 1.2;
    m.box('metal', 0, 0, 0, w + 0.16, h + 0.16, 0.12, 0xd8e0e6);
    m.box('glow', 0, 0.08, -0.05, w, h, 0.05, 0x62b8e8);
    // Stylised glowing dog skeleton silhouette (spine, 4 ribs, skull, tail, legs)
    m.box('glow', 0, 0.68, -0.085, 1.05, 0.08, 0.02, 0xf2fbff); // spine
    for (const rx of [-0.32, -0.14, 0.04, 0.22]) m.box('glow', rx, 0.44, -0.085, 0.06, 0.36, 0.02, 0xe8f6ff);
    m.box('glow', -0.66, 0.78, -0.085, 0.32, 0.24, 0.02, 0xf2fbff); // skull
    m.box('glow', -0.82, 0.74, -0.085, 0.18, 0.14, 0.02, 0xf2fbff); // snout
    m.box('glow', 0.66, 0.82, -0.085, 0.26, 0.07, 0.02, 0xf2fbff); // happy wagging tail
    for (const lx of [-0.36, 0.38]) m.box('glow', lx, 0.18, -0.085, 0.08, 0.42, 0.02, 0xe8f6ff);
    // Comedic bright yellow rubber ball lodged inside the dog's tummy!
    m.ball('glow', 0.02, 0.48, -0.09, 0.13, 0xffd23f, 1.0, 6);
  },

  /** Tall rooftop glowing emerald veterinary cross & paw beacon (readable from 60 m!). */
  lm_vet_cross(m, p) {
    const s = p.s ?? 1.0;
    for (const sx of [-0.55 * s, 0.55 * s]) m.cyl('metal', sx, 0, 0, 0.08 * s, 1.3 * s, IRON, 6);
    m.box('metal', 0, 0.45 * s, 0, 1.25 * s, 0.12 * s, 0.14 * s, IRON);
    // Glowing green medical cross frame + glowing faces
    m.box('metal', 0, 0.72 * s, 0, 0.74 * s, 2.2 * s, 0.24 * s, 0xf2f4f0);
    m.box('metal', 0, 1.45 * s, 0, 2.2 * s, 0.74 * s, 0.24 * s, 0xf2f4f0);
    m.box('glow', 0, 0.82 * s, 0, 0.56 * s, 2.0 * s, 0.3 * s, 0x2fd68a);
    m.box('glow', 0, 1.54 * s, 0, 2.0 * s, 0.56 * s, 0.3 * s, 0x2fd68a);
    // Central white paw dot on both front & back
    for (const sz of [-0.16 * s, 0.16 * s]) m.box('plain', 0, 1.68 * s, sz, 0.32 * s, 0.28 * s, 0.04, 0xffffff);
  },

  /** Seated stylised dog figure wearing a white veterinary Elizabethan cone collar (faces -Z). */
  lm_vet_dog(m, p) {
    const fur = p.c ?? 0xc88846, ear = shade(fur, 0.72), nose = 0x262422;
    // Seated torso, hind haunches & front paws
    m.box('plain', 0, 0.18, 0.08, 0.38, 0.42, 0.52, fur);
    for (const sx of [-0.12, 0.12]) {
      m.cyl('plain', sx, 0, -0.1, 0.06, 0.34, fur, 5);
      m.box('plain', sx, 0, -0.14, 0.12, 0.08, 0.16, mix(fur, 0xffffff, 0.25));
    }
    m.tube('plain', [0, 0.24, 0.32], [0.1, 0.46, 0.54], 0.055, 0.03, 4, fur); // wagging tail
    // Cute head, floppy ears, snout & black nose
    m.box('plain', 0, 0.58, -0.1, 0.32, 0.3, 0.32, fur);
    m.box('plain', 0, 0.62, -0.3, 0.18, 0.14, 0.18, mix(fur, 0xffffff, 0.2));
    m.box('plain', 0, 0.7, -0.39, 0.08, 0.06, 0.05, nose);
    for (const sx of [-0.17, 0.17]) m.box('plain', sx, 0.58, -0.06, 0.08, 0.24, 0.14, ear);
    // Iconic flared white plastic veterinary "cone of shame" collar around the neck!
    m.tube('plain', [0, 0.56, -0.04], [0, 0.74, -0.36], 0.16, 0.34, 8, 0xf2f7fa);
    m.tube('cloth', [0, 0.54, -0.02], [0, 0.58, -0.08], 0.17, 0.17, 6, 0xd84c3e); // red collar band
  },

  /** Veterinary walk-on digital dog weighing scales (front faces -Z). */
  lm_vet_scale(m) {
    m.box('metal', 0, 0, 0, 0.95, 0.09, 0.72, 0xc8d2dc);
    m.box('plain', 0, 0.09, 0, 0.85, 0.02, 0.62, 0x3b444c); // rubber anti-slip mat
    m.cyl('metal', 0, 0.09, 0.32, 0.04, 1.15, 0xb8c4d0, 6);
    m.box('metal', 0, 1.18, 0.28, 0.42, 0.24, 0.12, 0xf0f4f5);
    m.box('glow', 0, 1.23, 0.21, 0.32, 0.14, 0.03, 0x62f0a8); // glowing digital kg display
  },

  /** Two-tier stainless-steel veterinary recovery ward kennel cages (front faces -Z). */
  lm_vet_ward_cages(m, p) {
    const w = p.w ?? 2.1, h = 1.85, d = 0.82;
    m.box('metal', 0, 0, 0, w, h, d, 0xcfd7de);
    // Recessed cosy interiors (2 tiers x 2 bays) with pastel blankets & vertical cage bars
    for (let r = 0; r < 2; r++) {
      const y0 = 0.08 + r * 0.9;
      for (const sx of [-w * 0.24, w * 0.24]) {
        m.box('plain', sx, y0, -d / 2 + 0.04, w * 0.44, 0.78, 0.08, 0x455059);
        m.box('cloth', sx, y0 + 0.02, -d / 2 + 0.01, w * 0.36, 0.1, 0.14, (r + (sx > 0 ? 1 : 0)) % 2 ? 0xf2c144 : 0x5bb09a);
        for (let b = -2; b <= 2; b++) m.box('metal', sx + b * 0.17, y0, -d / 2 - 0.02, 0.025, 0.78, 0.025, 0xe8edf0);
        m.box('plain', sx + 0.24, y0 + 0.44, -d / 2 - 0.04, 0.18, 0.22, 0.02, 0xf7f2e4); // patient clipboard card
      }
    }
  },

  /** Stainless-steel clinic washbasin sink, chrome faucet & overhead cabinet (front faces -Z). */
  lm_vet_sink(m) {
    m.box('metal', 0, 0, 0, 1.25, 0.88, 0.62, 0xf2f5f4);
    m.box('metal', 0, 0.88, 0, 1.3, 0.06, 0.66, 0xc8d2dc);
    m.box('plain', 0, 0.92, -0.02, 0.72, 0.04, 0.42, 0x7b8b98); // recessed sink basin
    m.cyl('metal', 0, 0.94, 0.22, 0.025, 0.28, 0xd8e0e6, 5);
    m.box('metal', 0, 1.2, 0.12, 0.04, 0.04, 0.22, 0xd8e0e6); // gooseneck spout
    m.box('plain', 0.44, 0.94, 0.18, 0.1, 0.18, 0.1, 0x3b9b89); // soap pump
    // Wall cabinet & towel box above sink
    m.box('metal', 0, 1.55, 0.16, 1.15, 0.72, 0.28, 0xf4f7f6, { bottom: true });
    m.box('plain', 0, 1.62, 0.01, 0.56, 0.54, 0.03, 0x9ec8d8); // mirror panel
  },

  /** Ceiling-hung pale-mint hospital privacy curtain (hangs from y = ceilH down to y = 0.35). */
  lm_vet_curtain(m, p) {
    const w = p.w ?? 2.1, h = p.ceilH ?? 3.75;
    m.box('metal', 0, h - 0.06, 0, w + 0.1, 0.05, 0.06, 0xc8d2dc, { bottom: true });
    const folds = 5, fw = w / folds;
    for (let i = 0; i < folds; i++) {
      const fx = -w / 2 + (i + 0.5) * fw;
      m.box('cloth', fx, 0.35, (i % 2 ? 0.05 : -0.05), fw * 0.96, h - 0.42, 0.06, i % 2 ? 0x9cd8c8 : 0x86c8b6, { bottom: true });
    }
  },

  /** Tall white veterinary pharmacy shelf packed with colourful medicine bottles & boxes (front faces -Z). */
  lm_pharmacy_shelf(m, p) {
    const w = p.w ?? 2.0, h = 1.95, d = 0.46;
    m.box('wood', 0, 0, 0, w, h, d, 0xf2f5f4);
    m.box('plain', 0, h - 0.18, -d / 2 - 0.02, w, 0.18, 0.04, 0x3b9b89); // teal header
    const cols = [0xd84c3e, 0xf2c144, 0x3b7bc4, 0x4ea894, 0xe87c3e, 0xf7f2e4];
    for (let r = 0; r < 4; r++) {
      const sy = 0.24 + r * 0.38;
      m.box('metal', 0, sy, -0.04, w - 0.14, 0.04, d - 0.06, 0xd8e0e4);
      for (let i = 0; i < 6; i++) {
        const bx = -w * 0.4 + i * (w * 0.16);
        m.cyl('plain', bx, sy + 0.04, -0.06, 0.055, 0.18 + ((i + r) % 2) * 0.06, cols[(i + r) % cols.length], 5);
      }
    }
  },

  /** Dog-hotel lounge wooden TV media cabinet with glowing "Squirrel HD" screen & dog toy basket (front faces -Z). */
  lm_dog_tv(m) {
    m.box('wood', 0, 0, 0, 2.0, 0.62, 0.56, 0x8c5930);
    m.box('wood', 0, 0.62, 0, 2.08, 0.06, 0.62, 0xb87a42);
    m.box('metal', 0, 0.72, 0.04, 1.56, 0.96, 0.1, 0x262a30);
    m.box('glow', 0, 0.78, -0.02, 1.42, 0.82, 0.03, 0x6cd88a); // glowing green park screen
    m.ball('glow', 0.24, 1.18, -0.04, 0.11, 0xffe04a, 1, 5);   // bouncing tennis ball on TV!
    m.box('wood', 1.32, 0, 0, 0.52, 0.36, 0.44, 0xc88a4b);     // dog toy basket
    m.ball('plain', 1.24, 0.42, -0.06, 0.1, 0xd84c3e, 1, 5);
    m.ball('plain', 1.42, 0.4, 0.06, 0.09, 0xf2c144, 1, 5);
  },

  /** Colourful padded doggy ball pool filled with multi-coloured play balls (low cover). */
  lm_ball_pool(m, p) {
    const w = p.w ?? 2.3, d = p.d ?? 2.3, h = 0.56, t = 0.22;
    m.box('cloth', 0, 0, 0, w, 0.08, d, 0x4ea894);
    m.box('cloth', 0, 0.08, -d / 2 + t / 2, w, h, t, 0x3b7bc4);
    m.box('cloth', 0, 0.08, d / 2 - t / 2, w, h, t, 0x3b7bc4);
    m.box('cloth', -w / 2 + t / 2, 0.08, 0, t, h, d - t * 2, 0xf2c144);
    m.box('cloth', w / 2 - t / 2, 0.08, 0, t, h, d - t * 2, 0xf2c144);
    const cols = [0xd84c3e, 0xf2c144, 0x4ec8e8, 0x62b846, 0xf07aa8, 0xff8c42];
    let idx = 0;
    for (let ix = -1; ix <= 1; ix++) for (let iz = -1; iz <= 1; iz++) {
      m.ball('plain', ix * 0.56, 0.26 + ((idx % 2) * 0.12), iz * 0.56, 0.22, cols[idx++ % cols.length], 0.9, 5);
      m.ball('plain', ix * 0.34 + 0.18, 0.42, iz * 0.34 - 0.14, 0.18, cols[idx++ % cols.length], 0.9, 5);
    }
  },

  /** Chest-high slatted painted-wood & fabric room divider screen for tactical cover. */
  lm_room_screen(m, p) {
    const w = p.w ?? 2.2, h = p.h ?? 1.42, c = p.c ?? 0x4ea894;
    m.box('wood', 0, 0, 0, w, 0.12, 0.32, 0x7c4e28);
    for (const sx of [-w / 2 + 0.08, 0, w / 2 - 0.08]) m.box('wood', sx, 0.12, 0, 0.1, h - 0.12, 0.12, 0x9b6434);
    m.box('wood', 0, h - 0.08, 0, w, 0.08, 0.12, 0x9b6434);
    m.box('cloth', 0, 0.22, 0, w - 0.24, h - 0.36, 0.06, c);
    for (let i = -2; i <= 2; i++) m.box('wood', i * (w * 0.18), 0.22, 0, 0.06, h - 0.36, 0.09, 0xf4eddc);
  },

  /** Red-and-white striped nautical lifebuoy ring hung on a wall bracket (front faces -Z). */
  lm_life_ring(m) {
    const r = 0.42, n = 8;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * PI * 2, a1 = ((i + 1) / n) * PI * 2;
      m.tube('cloth', [Math.cos(a0) * r, Math.sin(a0) * r, -0.08], [Math.cos(a1) * r, Math.sin(a1) * r, -0.08], 0.1, 0.1, 5, i % 2 ? 0xf7f2e4 : 0xd84c3e);
    }
  },

  /** Lakeside wooden fishing rod rack with 3 bamboo rods, landing net & red tackle box (front faces -Z). */
  lm_fishing_rack(m) {
    m.box('wood', 0, 0, 0, 1.35, 0.14, 0.42, 0x7c4e28);
    m.box('wood', 0, 0.85, 0.12, 1.35, 0.1, 0.18, 0x7c4e28);
    for (const rx of [-0.42, 0, 0.42]) {
      m.tube('wood', [rx, 0.14, 0.04], [rx + 0.08, 2.25, -0.06], 0.025, 0.012, 4, 0xc89a54);
      m.cyl('metal', rx, 0.62, -0.04, 0.06, 0.08, 0x454c56, 5); // reel
    }
    m.box('metal', -0.45, 0.14, -0.14, 0.42, 0.24, 0.24, 0xd84c3e); // tackle box
  },

  /** Playful coin-operated yellow-and-teal duck feeding dispenser machine (front faces -Z). */
  lm_duck_feeder(m) {
    m.box('metal', 0, 0, 0, 0.72, 1.02, 0.56, 0x2f8c7a);
    m.box('metal', 0, 1.02, 0, 0.78, 0.08, 0.62, 0xf2c144);
    // Transparent-look glass kibble hopper filled with golden duck pellets
    m.box('plain', 0, 1.1, 0, 0.56, 0.58, 0.44, 0xa8d4e4);
    m.box('plain', 0, 1.12, 0, 0.48, 0.36, 0.36, 0xe8b43c); // golden duck feed
    m.box('metal', 0, 1.68, 0, 0.66, 0.14, 0.54, 0xd84c3e);
    m.cyl('metal', 0, 0.76, -0.32, 0.08, 0.08, 0xd4dce4, 6); // coin turn-crank
    m.box('metal', 0, 0.38, -0.3, 0.32, 0.22, 0.12, 0x2b3036); // feed chute tray
  },

  /** Classic park brass coin-operated lakeside spotting telescope on painted iron pedestal (aimed toward -Z). */
  lm_pond_telescope(m) {
    m.cyl('metal', 0, 0, 0, 0.24, 0.1, IRON, 7);
    m.cyl('metal', 0, 0.1, 0, 0.065, 1.22, 0x2f6d5e, 6);
    m.tube('metal', [0, 1.38, 0.24], [0, 1.44, -0.42], 0.075, 0.11, 7, GOLD);
    m.cyl('metal', 0, 1.28, 0.06, 0.08, 0.12, IRON, 6); // swivel yoke
  },

  // =========================================================================
  // BATCH 5 — THE BAY PROPS (weathered coastal wood, ropes, rust, sand, zero snow)
  // =========================================================================

  /**
   * Tall genuinely round 12-sided tapered red-and-white striped Lighthouse Tower (y = 0..22.8 m)!
   * Double-sided masonry drum (leaves S & W doorways open at y = 0..2.6), cantilevered iron gallery at y = 10.8,
   * glazed glowing Lantern Room (y = 10.8..15.2) with open South gallery portal, and double-sided red cupola dome!
   */
  lm_lighthouse_tower(m) {
    const seg = 12, bands = 5, hDrum = 10.8, rBot = 5.65, rTop = 4.55, wallT = 0.55;
    const red = 0xc9382e, white = 0xf4efe3, stone = 0x8a877e, iron = 0x383e46, domeC = 0xa82e26;
    const ringPt = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
    // 1. Stone coastal plinth base ring (skipping South a~PI/2 & West a~PI doors!)
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * PI * 2, a1 = ((i + 1) / seg) * PI * 2, am = (a0 + a1) * 0.5;
      if (Math.abs(am - PI * 0.5) < 0.36 || Math.abs(am - PI) < 0.36) continue;
      const [x0, z0] = ringPt(rBot + 0.18, a0), [x1, z1] = ringPt(rBot + 0.18, a1);
      m.tube('stone', [x0, 0.35, z0], [x1, 0.35, z1], 0.42, 0.42, 5, stone);
    }
    // 2. Five bold red-and-white tapered round bands (band 0 reaches y = 2.55 m for full-height S & W doorways!)
    const ys = [0, 2.55, 4.65, 6.7, 8.75, hDrum];
    for (let b = 0; b < bands; b++) {
      const y0 = ys[b], y1 = ys[b + 1], t0 = y0 / hDrum, t1 = y1 / hDrum;
      const ro0 = rBot + (rTop - rBot) * t0, ro1 = rBot + (rTop - rBot) * t1;
      const ri0 = ro0 - wallT, ri1 = ro1 - wallT;
      const col = b % 2 ? red : white, inCol = 0xece6d8;
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * PI * 2, a1 = ((i + 1) / seg) * PI * 2, am = (a0 + a1) * 0.5;
        // Skip lower band segments covering South (+Z, a=PI/2) & West (-X, a=PI) doorways (y = 0..2.55)!
        if (b === 0 && (Math.abs(am - PI * 0.5) < 0.36 || Math.abs(am - PI) < 0.36)) continue;
        const [xo0, zo0] = ringPt(ro0, a0), [xo1, zo1] = ringPt(ro0, a1);
        const [xo2, zo2] = ringPt(ro1, a0), [xo3, zo3] = ringPt(ro1, a1);
        const [xi0, zi0] = ringPt(ri0, a0), [xi1, zi1] = ringPt(ri0, a1);
        const [xi2, zi2] = ringPt(ri1, a0), [xi3, zi3] = ringPt(ri1, a1);
        quad(m, 'plain', [xo0, y0, zo0], [xo2, y1, zo2], [xo3, y1, zo3], [xo1, y0, zo1], col);
        quad(m, 'plain', [xi0, y0, zi0], [xi1, y0, zi1], [xi3, y1, zi3], [xi2, y1, zi2], inCol);
      }
    }
    // 3. Cantilevered Circular Gallery Balcony Cornice & Iron Railing (y = 10.8, r = 5.45 m!)
    const rGal = 5.45;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * PI * 2, a1 = ((i + 1) / seg) * PI * 2;
      const [x0, z0] = ringPt(rGal, a0), [x1, z1] = ringPt(rGal, a1);
      const [xi0, zi0] = ringPt(rTop - 0.1, a0), [xi1, zi1] = ringPt(rTop - 0.1, a1);
      // Gallery slab top (+Y), underside (-Y), outer rim, and iron handrail!
      quad(m, 'stone', [xi0, hDrum, zi0], [xi1, hDrum, zi1], [x1, hDrum, z1], [x0, hDrum, z0], 0xd2cdc2);
      quad(m, 'stone', [x0, hDrum - 0.28, z0], [x1, hDrum - 0.28, z1], [xi1, hDrum - 0.28, zi1], [xi0, hDrum - 0.28, zi0], 0x7c7a74);
      quad(m, 'stone', [x0, hDrum - 0.28, z0], [x0, hDrum, z0], [x1, hDrum, z1], [x1, hDrum - 0.28, z1], 0x9c988f);
      // Decorative corbel bracket + iron railing post & top/mid bars
      m.tube('stone', [xi0 * 0.98, hDrum - 0.85, zi0 * 0.98], [x0 * 0.97, hDrum - 0.28, z0 * 0.97], 0.14, 0.14, 4, stone);
      m.cyl('metal', x0 * 0.96, hDrum, z0 * 0.96, 0.055, 1.08, iron, 4);
      m.tube('metal', [x0 * 0.96, hDrum + 1.05, z0 * 0.96], [x1 * 0.96, hDrum + 1.05, z1 * 0.96], 0.05, 0.05, 4, iron);
      m.tube('metal', [x0 * 0.96, hDrum + 0.55, z0 * 0.96], [x1 * 0.96, hDrum + 0.55, z1 * 0.96], 0.035, 0.035, 4, iron);
    }
    // 4. Glazed Lantern Room Drum (y = 10.8..15.2, r = 3.65 m -> cupola inner ceiling covers all 4 spiral corners!)
    const rLan = 3.65, hLan = 4.4, yRoof = hDrum + hLan;
    const lPts = [], liPts = [];
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) * (PI / 4);
      lPts.push([Math.cos(a) * (rLan + 0.55), yRoof, Math.sin(a) * (rLan + 0.55)]);
      liPts.push([Math.cos(a) * (rLan + 0.35), yRoof - 0.08, Math.sin(a) * (rLan + 0.35)]);
      const mx = Math.cos(a) * rLan, mz = Math.sin(a) * rLan;
      m.cyl('metal', mx, hDrum, mz, 0.09, hLan, iron, 5);
    }
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8, a0 = (i + 0.5) * (PI / 4), a1 = (j + 0.5) * (PI / 4);
      const x0 = Math.cos(a0) * rLan, z0 = Math.sin(a0) * rLan, x1 = Math.cos(a1) * rLan, z1 = Math.sin(a1) * rLan;
      // Leave South sector (i === 1 -> am = PI/2) open as gallery doorway; ALL other sectors open at eye height (1.0..3.65 m)!
      const isSouth = (i === 1);
      if (!isSouth) {
        // Low red-iron knee-wall sill up to 0.98 m ONLY (free 360-degree view & line of fire at eye height 1.6-1.8 m!)
        quad(m, 'plain', [x0, hDrum, z0], [x0, hDrum + 0.98, z0], [x1, hDrum + 0.98, z1], [x1, hDrum, z1], red);
        quad(m, 'plain', [x0, hDrum, z0], [x1, hDrum, z1], [x1, hDrum + 0.98, z1], [x0, hDrum + 0.98, z0], 0xece6d8);
        m.tube('metal', [x0, hDrum + 1.0, z0], [x1, hDrum + 1.0, z1], 0.06, 0.06, 4, iron); // crisp sill rail
      }
      // Narrow glowing amber upper transom strip right under cupola eaves (y = hDrum + 3.65 .. yRoof - 0.1) + iron frame bar
      m.tube('metal', [x0, hDrum + 3.62, z0], [x1, hDrum + 3.62, z1], 0.055, 0.055, 4, iron);
      quad(m, 'glow', [x0, hDrum + 3.65, z0], [x0, yRoof - 0.1, z0], [x1, yRoof - 0.1, z1], [x1, hDrum + 3.65, z1], 0xffe8a6);
      quad(m, 'glow', [x0, hDrum + 3.65, z0], [x1, hDrum + 3.65, z1], [x1, yRoof - 0.1, z1], [x0, yRoof - 0.1, z0], 0xffdf88);
      // 5. Double-Sided Red Conical Cupola Dome (y = 15.2..19.6 -> outer +Y, inner -Y!)
      const peak = [0, yRoof + 4.4, 0], inPeak = [0, yRoof + 4.1, 0];
      m.poly('metal', [lPts[i], peak, lPts[j]], null, lin(i % 2 ? domeC : shade(domeC, 0.9)));
      m.poly('metal', [liPts[i], liPts[j], inPeak], null, lin(0x5a483a));
    }
    // Golden cupola ball & lightning spire (reaches y = 22.8 m!)
    m.ball('plain', 0, yRoof + 4.55, 0, 0.42, GOLD, 1, 7);
    m.cyl('metal', 0, yRoof + 4.9, 0, 0.06, 2.5, iron, 5, 0.02);
  },

  /** Rotating brass-and-glass glowing Fresnel Lighthouse Lamp Lens on iron pedestal. */
  lm_fresnel_lens(m) {
    m.cyl('metal', 0, 0, 0, 0.68, 1.05, 0x3c444c, 8, 0.56);
    m.cyl('plain', 0, 1.05, 0, 0.62, 0.16, GOLD, 8);
    // Multi-ring glowing Fresnel crystal beacon drum
    m.cyl('glow', 0, 1.21, 0, 0.56, 1.28, 0xfff4c2, 10);
    for (const ry of [1.42, 1.85, 2.28]) m.cyl('plain', 0, ry, 0, 0.61, 0.07, GOLD, 10);
    m.cyl('plain', 0, 2.49, 0, 0.56, 0.35, GOLD, 8, 0.12);
  },

  /** Tall weathered coastal Harbour Cargo Crane with braced gantry, operator cab & hanging hook (faces +Z). */
  lm_harbour_crane(m, p) {
    const c = p.c ?? 0xb84232, rust = 0x7c3824, cabC = p.cabC ?? 0x2f7d84;
    // Four sturdy braced steel gantry legs straddling a 3.0 x 3.0 m base (height 3.8 m)
    for (const sx of [-1.45, 1.45]) for (const sz of [-1.45, 1.45]) {
      m.tube('metal', [sx, 0, sz], [sx * 0.58, 3.8, sz * 0.58], 0.16, 0.13, 5, c);
    }
    for (const y of [1.6, 3.6]) {
      m.box('metal', 0, y, -1.0, 2.2, 0.14, 0.14, rust);
      m.box('metal', 0, y, 1.0, 2.2, 0.14, 0.14, rust);
    }
    // Turntable deck + weathered teal crane operator cabin + glowing front window
    m.cyl('metal', 0, 3.7, 0, 1.15, 0.38, IRON, 8);
    m.box('metal', 0, 4.08, -0.35, 1.85, 2.1, 2.2, cabC, { bottom: true });
    m.box('glow', 0, 4.75, 0.78, 1.45, 0.95, 0.08, WARM); // warm cab glass facing +Z
    m.box('metal', 0, 4.2, -1.65, 1.65, 1.1, 0.8, rust, { bottom: true }); // counterweight block
    // Long lattice steel crane boom reaching 7.4 m forward (+Z) and up to y = 10.4 m!
    for (const sx of [-0.36, 0.36]) {
      m.tube('metal', [sx, 4.6, 0.55], [sx * 0.5, 10.2, 7.2], 0.1, 0.075, 5, c);
      m.tube('metal', [sx, 6.1, -0.8], [sx * 0.5, 10.2, 7.2], 0.045, 0.045, 4, IRON); // hoist stay cable
    }
    for (let i = 1; i <= 4; i++) {
      const t = i / 5, by = 4.6 + t * 5.6, bz = 0.55 + t * 6.65;
      m.box('metal', 0, by, bz, 0.64, 0.08, 0.08, rust);
    }
    // Hanging hoist cable + yellow-and-black crane hook block!
    m.cyl('metal', 0, 5.2, 7.1, 0.03, 5.0, DARK, 4);
    m.box('metal', 0, 4.65, 7.1, 0.42, 0.55, 0.24, 0xf2c144, { bottom: true });
    m.tube('metal', [0, 4.65, 7.1], [0.22, 4.25, 7.1], 0.05, 0.04, 4, IRON);
  },

  /** Fish-market wooden ice stall packed with silver fish, orange crabs & double-sided striped canopy. */
  lm_fish_stall(m, p) {
    const w = p.w ?? 3.2;
    m.box('wood', 0, 0, 0, w, 0.96, 1.05, 0x7c5c3e);
    m.box('plain', 0, 0.96, 0, w - 0.16, 0.12, 0.92, 0xd8eef8); // crushed ice bed
    for (let i = 0; i < 6; i++) {
      const fx = -w * 0.38 + i * (w * 0.15);
      m.box('plain', fx, 1.08, (i % 2 ? 0.16 : -0.14), 0.36, 0.08, 0.15, i % 3 === 0 ? 0xe06838 : 0x8eaac0);
    }
    for (const sx of [-w / 2 + 0.1, w / 2 - 0.1]) m.box('wood', sx, 0.96, 0.44, 0.1, 1.45, 0.1, 0x5c3c24);
    m.box('cloth', 0, 2.38, 0, w + 0.2, 0.12, 1.25, 0x2f7d84, { bottom: true });
  },

  /** Slatted wooden coastal lobster/crab trap pot with coiled rope & coloured float buoy. */
  lm_lobster_pot(m, p) {
    const c = p.c ?? 0x8f6b44, buoy = p.buoy ?? 0xd84c3e;
    m.box('wood', 0, 0, 0, 1.05, 0.58, 0.72, c);
    for (const sx of [-0.42, 0, 0.42]) m.box('wood', sx, 0.02, 0, 0.07, 0.62, 0.76, shade(c, 0.78));
    m.box('cloth', 0, 0.06, 0, 0.94, 0.46, 0.62, 0x3b4844); // inner net funnel
    m.ball('plain', 0.35, 0.68, -0.15, 0.14, buoy, 1.2, 5); // coloured lobster buoy
  },

  /** Draped weathered harbour fishing net on timber drying posts with cork floats (front faces -Z). */
  lm_fish_net(m, p) {
    const w = p.w ?? 3.6, h = p.h ?? 1.85;
    for (const s of [-1, 1]) m.cyl('wood', s * (w / 2), 0, 0, 0.08, h + 0.25, 0x6e4e32, 5);
    m.tube('cloth', [-w / 2, h, 0], [w / 2, h, 0], 0.04, 0.04, 4, 0xd4b67c);
    for (let i = 0; i < 6; i++) {
      const t0 = i / 6, t1 = (i + 1) / 6;
      const x0 = -w / 2 + t0 * w, x1 = -w / 2 + t1 * w;
      const sag0 = Math.sin(t0 * PI) * 0.45, sag1 = Math.sin(t1 * PI) * 0.45;
      quad(m, 'cloth', [x0, 0.25, 0.04], [x1, 0.25, 0.04], [x1, h - sag1, -0.02], [x0, h - sag0, -0.02], 0x4c6862);
      quad(m, 'cloth', [x1, 0.25, -0.04], [x0, 0.25, -0.04], [x0, h - sag0, 0.02], [x1, h - sag1, 0.02], 0x3d5450);
      m.ball('wood', (x0 + x1) * 0.5, h - (sag0 + sag1) * 0.5, 0, 0.07, 0xc98a4b, 1, 5); // cork float
    }
  },

  /**
   * 30 m organic stranded coastal cargo/trawler ship hull on beach sand (bow points +X, stern -X)!
   * Tapered curved steel hull with sharp pointed bow, weathered navy/rust exterior with rust streaks,
   * brass portholes & heavy hanging anchor, lighter warm-rusty ribbed interior hold plates, and 12.4 m mast!
   */
  lm_ship_hull(m) {
    const navy = 0x3b5b7a, rust = 0xa64b30, red = 0xb84232, stripe = 0xf0eadc;
    const inRust = 0x9c6448, inSteel = 0x8d9aa4, inPlate = 0x7b8892;
    const st = [
      [-12.6, 3.4, 4.0, 4.45],
      [-7.2, 4.2, 4.75, 4.35],
      [-0.2, 4.3, 4.85, 4.3],
      [4.2, 4.2, 4.75, 4.35],
      [9.0, 3.1, 3.8, 4.65],
      [12.8, 1.4, 2.2, 5.1],
      [15.8, 0.14, 0.2, 5.65],
    ];
    for (let k = 0; k < st.length - 1; k++) {
      const [x0, b0, t0, g0] = st[k], [x1, b1, t1, g1] = st[k + 1];
      const isBreach = (k === 2);
      const yMid0 = 1.65, yMid1 = 1.65;
      for (const sz of [-1, 1]) {
        const list = sz > 0 ? -0.28 : 0.28;
        const yT0 = g0 + list, yT1 = g1 + list;
        if (!isBreach) {
          const p00 = [x0, 0, sz * b0], p10 = [x1, 0, sz * b1];
          const p01 = [x0, yMid0, sz * (b0 + t0) * 0.5], p11 = [x1, yMid1, sz * (b1 + t1) * 0.5];
          const p02 = [x0, yT0, sz * t0], p12 = [x1, yT1, sz * t1];
          // Outer weathered hull ('plain' avoids dark metal-corner UV artifact!) + lighter warm-rusty interior hold plating!
          if (sz > 0) {
            quad(m, 'plain', p00, p10, p11, p01, k % 2 ? red : rust);
            quad(m, 'plain', p01, p11, p12, p02, navy);
            quad(m, 'plain', p10, p00, p01, p11, k % 2 ? inRust : shade(inRust, 0.92));
            quad(m, 'plain', p11, p01, p02, p12, k % 2 ? inSteel : inPlate);
          } else {
            quad(m, 'plain', p10, p00, p01, p11, k % 2 ? red : rust);
            quad(m, 'plain', p11, p01, p02, p12, navy);
            quad(m, 'plain', p00, p10, p11, p01, k % 2 ? inRust : shade(inRust, 0.92));
            quad(m, 'plain', p01, p11, p12, p02, k % 2 ? inSteel : inPlate);
          }
          m.tube('plain', [x0, yMid0 + 0.15, sz * ((b0 + t0) * 0.5 + 0.06)], [x1, yMid1 + 0.15, sz * ((b1 + t1) * 0.5 + 0.06)], 0.1, 0.1, 4, stripe);
        } else {
          const p01 = [x0, 3.15, sz * t0], p11 = [x1, 3.15, sz * t1], p02 = [x0, yT0, sz * t0], p12 = [x1, yT1, sz * t1];
          if (sz > 0) {
            quad(m, 'plain', p01, p11, p12, p02, navy);
            quad(m, 'plain', p11, p01, p02, p12, inSteel);
          } else {
            quad(m, 'plain', p11, p01, p02, p12, navy);
            quad(m, 'plain', p01, p11, p12, p02, inSteel);
          }
          m.tube('metal', [0.0, 0.1, sz * 4.5], [0.55, 2.9, sz * 4.8], 0.28, 0.12, 4, rust);
          m.tube('metal', [4.0, 0.1, sz * 4.5], [3.55, 2.9, sz * 4.8], 0.28, 0.12, 4, rust);
        }
      }
    }
    // Exterior Rust Streaks dripping from gunwales & 6 Brass-Rimmed Glowing Portholes on both sides!
    for (const sz of [-1, 1]) {
      for (const [px, pz] of [[-9.6, 4.3], [-6.2, 4.68], [-2.8, 4.76], [5.8, 4.46], [8.0, 3.92]]) {
        // Brass porthole bezel + warm glowing cabin glass
        m.tube('plain', [px, 2.55, sz * (pz - 0.05)], [px, 2.55, sz * (pz + 0.12)], 0.36, 0.36, 8, GOLD);
        m.tube('glow', [px, 2.55, sz * (pz - 0.02)], [px, 2.55, sz * (pz + 0.14)], 0.24, 0.24, 7, 0xffdf94);
        // Weathered vertical rust streak weeping down from porthole/scupper!
        m.box('plain', px + 0.4, 1.35, sz * (pz - 0.06), 0.32, 1.85, 0.06, 0x9c4628);
      }
      // Interior riveted steel hull ribs, horizontal stringer beams & welded wall plates inside the Cargo Hold!
      for (const rx of [-10.2, -7.8, -5.4, -2.8, 5.2, 7.6]) {
        const rz = rx > 6.5 ? 3.95 : 4.22;
        m.box('metal', rx, 0, sz * rz, 0.22, 3.35, 0.26, 0xb46242);
      }
      m.box('metal', -5.4, 1.65, sz * 4.28, 10.6, 0.16, 0.18, 0x7d8a94);
      m.box('metal', 6.4, 1.65, sz * 4.12, 4.2, 0.16, 0.18, 0x7d8a94);
    }
    // Rounded pointed bow stempost, bow deck cap & heavy rusted iron anchor + chain hanging onto sand!
    m.tube('metal', [15.5, 0, 0], [15.85, 5.75, 0], 0.28, 0.2, 6, rust);
    quad(m, 'wood', [11.2, 3.62, 3.0], [15.6, 5.1, 0.18], [15.6, 5.1, -0.18], [11.2, 3.62, -3.0], 0x9b764e);
    for (const sz of [-1, 1]) {
      m.tube('metal', [12.4, 3.5, sz * 2.1], [13.2, 0.18, sz * 3.1], 0.09, 0.09, 5, 0x6b3e28);
      m.box('metal', 13.2, 0.1, sz * 3.1, 0.24, 1.48, 0.24, rust);
      m.tube('metal', [13.2, 0.32, sz * 2.45], [13.2, 0.32, sz * 3.75], 0.15, 0.15, 5, rust);
      m.box('metal', 13.2, 1.25, sz * 3.1, 0.14, 0.16, 0.85, rust); // anchor stock crossbar
    }
    // Towering Rusted Steel Mast (x = 5.4, y = 3.6..12.4 m), Yardarm, Crow's Nest & Red Smokestack!
    m.cyl('metal', 5.4, 3.6, 0, 0.24, 8.8, 0xd8d2c4, 7, 0.12);
    m.tube('metal', [5.4, 9.6, -3.2], [5.4, 9.6, 3.2], 0.09, 0.09, 5, rust);
    m.cyl('metal', 5.4, 8.2, 0, 0.72, 0.85, rust, 8);
    m.ball('glow', 5.4, 12.45, 0, 0.18, WARM, 1, 5);
    m.cyl('metal', -7.2, 9.2, -1.6, 0.65, 2.6, red, 8, 0.58);
    m.cyl('metal', -7.2, 11.4, -1.6, 0.62, 0.45, DARK, 8);
  },

  /** Captain's mahogany-and-brass spoked ship's steering wheel & compass binnacle (faces -Z). */
  lm_ship_helm(m) {
    m.box('wood', 0, 0, 0.12, 0.52, 1.05, 0.42, 0x6b4324);
    m.cyl('plain', 0, 1.05, 0.12, 0.22, 0.28, GOLD, 7);
    m.ball('glow', 0, 1.32, 0.12, 0.14, WARM, 0.8, 6); // glowing brass compass binnacle
    // 8-spoke wooden steering wheel on front shaft
    const r = 0.48, cy = 1.02, z = -0.18;
    for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * PI * 2, a1 = ((i + 1) / 8) * PI * 2;
      m.tube('wood', [Math.cos(a0) * r, cy + Math.sin(a0) * r, z], [Math.cos(a1) * r, cy + Math.sin(a1) * r, z], 0.045, 0.045, 4, 0x7c4a26);
      m.tube('wood', [0, cy, z], [Math.cos(a0) * (r + 0.14), cy + Math.sin(a0) * (r + 0.14), z], 0.025, 0.02, 4, 0xa86e3b);
    }
    m.cyl('plain', 0, cy, z + 0.12, 0.09, 0.06, GOLD, 6);
  },

  /** Giant 6.2 m-diameter wooden River Mill Water Wheel with 12 paddles & foaming water spray (turns in YZ plane). */
  lm_water_wheel(m, p) {
    const r = p.r ?? 3.1, cy = r + 0.15, w = 1.15, wood = 0x7a4e2b, dark = 0x4b2f1c;
    // Heavy horizontal oak axle shaft connecting straight into the mill stone wall (-X)
    m.tube('wood', [-1.8, cy, 0], [w * 0.65, cy, 0], 0.28, 0.26, 7, dark);
    for (const sx of [-w / 2, w / 2]) {
      for (let i = 0; i < 12; i++) {
        const a0 = (i / 12) * PI * 2, a1 = ((i + 1) / 12) * PI * 2;
        m.tube('wood', [sx, cy + Math.cos(a0) * r, Math.sin(a0) * r], [sx, cy + Math.cos(a1) * r, Math.sin(a1) * r], 0.12, 0.12, 4, wood);
        if (i % 2 === 0) m.tube('wood', [sx, cy, 0], [sx, cy + Math.cos(a0) * r, Math.sin(a0) * r], 0.09, 0.09, 4, dark);
      }
    }
    // 12 wide water-catching wooden paddles around the rim
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2, py = cy + Math.cos(a) * (r - 0.1), pz = Math.sin(a) * (r - 0.1);
      m.box('wood', 0, py - 0.08, pz, w + 0.12, 0.16, 0.42, i % 2 ? wood : 0x8f5f36);
    }
    // Foaming white millrace water spray at base of wheel
    for (const fz of [-1.2, 0, 1.2]) m.ball('plain', 0, 0.16, fz, 0.42, 0xe8f6fa, 0.4, 5);
  },

  /** Working Millstone Grinding Assembly (stone runner, timber vat, overhead grain hopper & flour chute). */
  lm_millstone(m) {
    m.cyl('stone', 0, 0, 0, 1.25, 0.92, 0x8a867e, 10);
    m.cyl('wood', 0, 0.92, 0, 1.3, 0.56, 0x8c5b32, 10);
    m.cyl('stone', 0, 1.02, 0, 1.05, 0.52, 0xa8a49a, 10);
    // Overhead inverted wooden grain hopper funnel & iron spindle shaft
    m.cyl('wood', 0, 1.75, 0, 0.24, 0.78, 0xb8844c, 4, 0.68);
    m.cyl('metal', 0, 1.5, 0, 0.09, 1.85, IRON, 6);
    m.box('wood', 0, 0.55, -1.28, 0.42, 0.22, 0.58, 0xa87442); // flour discharge chute
    m.box('plain', 0, 0, -1.55, 0.65, 0.45, 0.55, 0xf2eee2);   // flour catch bin
  },

  /** Plump stacked burlap flour sacks tied with twine. */
  lm_flour_sacks(m) {
    const sack = 0xdfd3ba, sh = 0xc9bc9f;
    m.ball('cloth', -0.35, 0.24, 0, 0.44, sack, 0.62, 6);
    m.ball('cloth', 0.35, 0.24, 0.08, 0.44, sh, 0.62, 6);
    m.ball('cloth', 0, 0.62, 0.02, 0.42, sack, 0.62, 6);
    m.cyl('cloth', 0.52, 0, -0.45, 0.26, 0.74, sack, 6, 0.18); // upright tied sack
    m.cyl('cloth', 0.52, 0.72, -0.45, 0.12, 0.14, 0xb8382c, 5);
  },

  /** Curved turquoise-and-coral Beach Water Slide descending toward +X (double-sided underside!). */
  lm_water_slide(m, p) {
    const len = p.l ?? 7.6, w = p.w ?? 2.0, h = p.h ?? 3.6, hw = w / 2, seg = 6;
    const chute = 0x3ec4d6, rail = 0xe85a4a, post = 0xf2c144;
    const yAt = (t) => h * Math.pow(1 - t, 1.15);
    for (let i = 0; i < seg; i++) {
      const t0 = i / seg, t1 = (i + 1) / seg;
      const x0 = -len / 2 + t0 * len, x1 = -len / 2 + t1 * len;
      const y0 = yAt(t0), y1 = yAt(t1);
      // Wet glossy cyan chute top (+Y) and coral underside (-Y -> passes upward raycasts!)
      quad(m, 'plain', [x0, y0, hw], [x1, y1, hw], [x1, y1, -hw], [x0, y0, -hw], chute);
      quad(m, 'metal', [x0, y0 - 0.18, -hw], [x1, y1 - 0.18, -hw], [x1, y1 - 0.18, hw], [x0, y0 - 0.18, hw], shade(rail, 0.85));
      for (const s of [-1, 1]) {
        const z = s * (hw + 0.07);
        m.tube('metal', [x0, y0 + 0.34, z], [x1, y1 + 0.34, z], 0.13, 0.13, 5, rail);
        m.tube('metal', [x0, y0 + 0.06, z], [x1, y1 + 0.06, z], 0.11, 0.11, 5, 0x2ea0b5);
      }
    }
    // Support posts + tropical overhead water-spray arch at slide start!
    for (const frac of [0.24, 0.58]) {
      const sx = -len / 2 + frac * len, sy = yAt(frac) - 0.14;
      for (const sz of [-hw * 0.8, hw * 0.8]) m.cyl('metal', sx, 0, sz, 0.09, sy, post, 6);
    }
    for (const sz of [-hw, hw]) m.cyl('wood', -len / 2, h, sz, 0.07, 1.35, 0x8f6038, 5);
    m.tube('metal', [-len / 2, h + 1.3, -hw], [-len / 2, h + 1.3, hw], 0.065, 0.065, 5, chute);
  },

  /** Colourful striped beach surfboard planted upright in golden sand. */
  lm_surfboard(m, p) {
    const c1 = p.c ?? 0xe85a4a, c2 = p.c2 ?? 0xf2c144;
    m.box('plain', 0, 0, 0, 0.56, 1.55, 0.09, c1);
    m.box('plain', 0, 0.12, -0.052, 0.18, 1.45, 0.02, c2);
    m.box('plain', 0, 0.12, 0.052, 0.18, 1.45, 0.02, c2);
    m.tube('plain', [0, 1.52, 0], [0, 2.08, 0], 0.27, 0.05, 6, c1); // tapered surfboard nose
    m.box('plain', 0, 0.35, 0.14, 0.04, 0.24, 0.18, 0xf7f2e4);       // tail fin
  },

  /** Cheerful striped double-sided 8-sided beach sun parasol on timber pole. */
  lm_parasol(m, p) {
    const r = p.r ?? 1.55, h = p.h ?? 2.35, c1 = p.c ?? 0xe85a4a, c2 = p.c2 ?? 0xf7f2e4;
    m.cyl('wood', 0, 0, 0, 0.055, h, 0x9b6b3c, 6);
    const peak = [0, h + 0.45, 0], inPeak = [0, h + 0.39, 0], out = [], inn = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2;
      out.push([Math.cos(a) * r, h - 0.1, Math.sin(a) * r]);
      inn.push([Math.cos(a) * (r - 0.04), h - 0.14, Math.sin(a) * (r - 0.04)]);
    }
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8, col = i % 2 ? c2 : c1;
      m.poly('cloth', [out[i], peak, out[j]], null, lin(col));
      m.poly('cloth', [inn[i], inn[j], inPeak], null, lin(shade(col, 0.85)));
    }
  },

  /** Wooden beach sun lounger / striped canvas deck chair (faces -Z). */
  lm_deck_chair(m, p) {
    const c = p.c ?? 0x3b8cc4;
    for (const sx of [-0.36, 0.36]) {
      m.tube('wood', [sx, 0.08, 0.55], [sx, 0.82, -0.52], 0.04, 0.04, 4, 0xa87442);
      m.tube('wood', [sx, 0.08, -0.45], [sx, 0.45, 0.35], 0.04, 0.04, 4, 0x8c5e34);
    }
    quad(m, 'cloth', [-0.32, 0.24, 0.48], [0.32, 0.24, 0.48], [0.32, 0.78, -0.46], [-0.32, 0.78, -0.46], c);
    quad(m, 'cloth', [-0.32, 0.76, -0.46], [0.32, 0.76, -0.46], [0.32, 0.22, 0.48], [-0.32, 0.22, 0.48], shade(c, 0.82));
  },

  /** Beach volleyball net strung between two weathered timber posts with volleyball on sand (along local X). */
  lm_volleyball_net(m, p) {
    const w = p.w ?? 7.4, hw = w / 2;
    for (const s of [-1, 1]) m.cyl('wood', s * hw, 0, 0, 0.085, 2.35, 0x8c623a, 6);
    m.box('cloth', 0, 2.15, 0, w, 0.1, 0.06, 0xf7f2e4);
    m.box('cloth', 0, 1.35, 0, w, 0.06, 0.05, 0xf7f2e4);
    for (let i = -5; i <= 5; i++) m.box('cloth', i * (w / 11), 1.38, 0, 0.04, 0.8, 0.03, 0xe8e2d2);
    for (const ny of [1.62, 1.9]) m.box('cloth', 0, ny, 0, w, 0.035, 0.03, 0xe8e2d2);
    m.ball('plain', 0.8, 0.14, 0.65, 0.14, 0xf2c144, 1, 6); // bright beach volleyball!
  },

  /** Slung sailor canvas hammock strung with ropes between two timber posts (along local X). */
  lm_hammock(m, p) {
    const c = p.c ?? 0xdfd3ba;
    for (const sx of [-1.25, 1.25]) m.cyl('wood', sx, 0, 0, 0.06, 1.45, 0x7a4e2b, 5);
    for (let i = 0; i < 4; i++) {
      const t0 = i / 4, t1 = (i + 1) / 4, x0 = -1.0 + t0 * 2.0, x1 = -1.0 + t1 * 2.0;
      const y0 = 1.28 - Math.sin(t0 * PI) * 0.46, y1 = 1.28 - Math.sin(t1 * PI) * 0.46;
      quad(m, 'cloth', [x0, y0, 0.34], [x1, y1, 0.34], [x1, y1, -0.34], [x0, y0, -0.34], c);
      quad(m, 'cloth', [x0, y0 - 0.03, -0.34], [x1, y1 - 0.03, -0.34], [x1, y1 - 0.03, 0.34], [x0, y0 - 0.03, 0.34], shade(c, 0.82));
    }
    for (const sx of [-1, 1]) m.tube('cloth', [sx * 1.0, 1.28, 0], [sx * 1.25, 1.38, 0], 0.03, 0.03, 4, 0xc8a464);
  },

  /** Open wooden pirate/smuggler treasure chest brimming with gold coins & a rubber ducky (front faces -Z). */
  lm_treasure_chest(m) {
    m.box('wood', 0, 0, 0, 1.25, 0.62, 0.76, 0x6b4324);
    for (const sx of [-0.45, 0.45]) m.box('metal', sx, 0.02, 0, 0.1, 0.62, 0.8, 0x383e46);
    m.box('wood', 0, 0.62, 0.34, 1.25, 0.52, 0.12, 0x7c4e2a); // propped-open lid
    m.box('glow', 0, 0.58, -0.02, 1.06, 0.14, 0.58, GOLD);     // gleaming pile of gold coins!
    m.ball('plain', 0.18, 0.82, -0.04, 0.14, 0xffd83b, 0.9, 6); // golden rubber ducky treasure!
    m.box('plain', 0.18, 0.8, -0.18, 0.08, 0.05, 0.08, 0xe86c2c);
  },

  /**
   * Backlit beach-bar back-wall shelving packed with colourful tropical bottles, bar blender,
   * tropical fruit bowl & two carved colourful Tiki masks flanking the shelves (front faces -Z).
   */
  lm_tiki_backbar(m) {
    const wood = 0x7c4e28, dark = 0x4f3018;
    // Wide backlit timber liquor display cabinet (w = 4.4 m, h = 2.4 m)
    m.box('wood', 0, 0, 0.24, 4.4, 2.38, 0.36, wood);
    m.box('glow', 0, 1.05, 0.08, 4.1, 1.18, 0.04, 0xffd98a); // warm backlit shelf panel!
    const bCols = [0x3ec4d6, 0xe85a4a, 0xf2c144, 0x5cb846, 0xf5f0e2, 0xff8c42];
    for (const sy of [1.08, 1.62]) {
      m.box('wood', 0, sy, 0.0, 4.2, 0.06, 0.32, dark, { bottom: true });
      for (let i = 0; i < 10; i++) {
        const bx = -1.8 + i * 0.4;
        m.cyl('plain', bx, sy + 0.06, -0.02, 0.055, 0.28 + (i % 2) * 0.08, bCols[i % bCols.length], 5);
      }
    }
    // Countertop Blender (glowing cyan smoothie) + Tropical Fruit Basket (pineapple, melon, oranges!)
    m.box('metal', -0.9, 1.05, -0.1, 0.24, 0.18, 0.24, 0xe85a4a);
    m.cyl('glow', -0.9, 1.23, -0.1, 0.11, 0.32, 0x7cf0e4, 6); // smoothie blender jar
    m.box('wood', 0.85, 1.05, -0.08, 0.72, 0.12, 0.38, 0xb87a42);
    m.ball('plain', 0.68, 1.26, -0.08, 0.13, 0xf2c144, 1.35, 5); // pineapple
    m.ball('moss', 0.68, 1.44, -0.08, 0.1, 0x4f913c, 0.6, 5);
    m.ball('plain', 0.96, 1.22, -0.06, 0.12, 0x5cb846, 1, 5);    // melon
    m.ball('plain', 1.12, 1.2, -0.12, 0.09, 0xff8c42, 1, 5);     // orange
    // Two carved colourful Tiki Masks flanking the backlit bar shelves (x = +-2.65)!
    for (const s of [-1, 1]) {
      const mx = s * 2.65;
      m.box('wood', mx, 1.15, 0.16, 0.62, 1.18, 0.16, 0x8c562c);
      m.box('plain', mx, 2.02, 0.06, 0.56, 0.24, 0.06, s > 0 ? 0x3ec4d6 : 0xe85a4a); // headdress
      for (const ex of [-0.14, 0.14]) m.ball('glow', mx + ex, 1.82, 0.06, 0.08, 0xffe468, 0.8, 5);
      m.box('plain', mx, 1.34, 0.06, 0.38, 0.22, 0.06, 0xf6f0de); // big toothy tiki grin
    }
  },

  /** Cheerful round striped beach pouf floor cushion. */
  lm_beach_cushion(m, p) {
    const c = p.c ?? 0xe85a4a;
    m.cyl('cloth', 0, 0, 0, 0.54, 0.28, c, 8, 0.5);
    m.cyl('cloth', 0, 0.28, 0, 0.44, 0.06, 0xf6f0de, 8);
  },
};
