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
      const drop = p.drop ?? 0.45;
      m.cyl('plain', 0, -drop, 0, 0.025, drop, IRON, 5);
      m.cyl('plain', 0, -drop - 0.07, 0, 0.22, 0.1, DARK, 8, 0.06);
      m.ball('glow', 0, -drop - 0.17, 0, 0.18, WARM, 0.9, 6);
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

  /** Clean two-tone painted Czech panelák stairwell plaster wall lining (front faces -Z). */
  lm_stairwell_wall(m, p) {
    const w = p.w ?? 5.4, h = p.h ?? 2.8, bandH = p.bandH ?? 1.25;
    const lowC = p.lowC ?? 0x7da393, hiC = p.hiC ?? 0xebe4d4, stripeC = p.stripeC ?? 0x4f7062;
    face(m, 'plaster', 0, 0, -0.02, w, bandH, lowC);
    face(m, 'plain', 0, bandH, -0.024, w, 0.07, stripeC);
    face(m, 'plaster', 0, bandH + 0.07, -0.02, w, Math.max(0.1, h - bandH - 0.07), hiC);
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
};
