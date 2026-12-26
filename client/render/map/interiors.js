// Client visual builders for interior props (in_*), drawn into the same Mesher buckets as props.js.
// Local frame: front faces -Z, +X right, +Y up. Floor props stand on y = 0; wall props mount with back at z = 0;
// ceiling lamps hang downward from y = 0. All interior props belong to the SMALL chunk class so they fade at distance.

import { SMALL } from './chunks.js';
import { lin, mix, shade } from './mesh.js';

const PI = Math.PI;
const DARK = 0x282b32, IRON = 0x454c56, BRASS = 0xd8ad42, WARM = 0xffd888, CREAM = 0xf2ead6;
const BOOKS = [0x9c2e28, 0x2d5885, 0x3b7245, 0xd4a438, 0x6b3d6e, 0xb8662c, 0x3a6f75];
const GOODS = [0xc83a2e, 0xe0a628, 0x357a4c, 0x2f6aa8, 0xf0e4c8, 0x9c4d7a, 0xd47632];

/** Flat rectangle facing -Z at depth z. */
const face = (m, mat, x, y, z, w, h, c, uv) =>
  m.poly(mat, [[x + w / 2, y, z], [x - w / 2, y, z], [x - w / 2, y + h, z], [x + w / 2, y + h, z]], uv ?? null, Array.isArray(c) ? c : lin(c));

/** Four corner legs standing on y0. */
const legs4 = (m, mat, hx, hz, h, t, c, y0 = 0) => {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(mat, sx * hx, y0, sz * hz, t, h, t, c);
};

/** Beer mug (krygl) with white foam head. */
const mug = (m, x, y, z, c = 0xd89c32) => {
  m.cyl('plain', x, y, z, 0.045, 0.12, c, 6);
  m.cyl('plain', x, y + 0.12, z, 0.047, 0.035, 0xf7f4eb, 6);
};

/** Double-sided conical lamp shade (outer cone + downward-facing inner reflector so it is visible from below). */
function shadeCone(m, x, yBot, yTop, z, rBot, rTop, cOut, cIn = 0xffe8b0, seg = 8) {
  m.cyl('plain', x, yBot, z, rBot, yTop - yBot, cOut, seg, rTop);
  const topIn = [x, yTop - 0.012, z], rim = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * PI * 2;
    rim.push([x + Math.cos(a) * (rBot - 0.004), yBot - 0.002, z + Math.sin(a) * (rBot - 0.004)]);
  }
  for (let i = 0; i < seg; i++) m.poly('plain', [rim[i], rim[(i + 1) % seg], topIn], null, lin(cIn));
}

/** Draws one poster tile from the 3x2 Czech poster atlas facing -Z. */
function posterFace(m, x, y, z, w, h, idx) {
  const i = ((idx | 0) % 6 + 6) % 6, col = i % 3, row = Math.floor(i / 3);
  const u0 = col / 3 + 0.01, u1 = (col + 1) / 3 - 0.01;
  const v1 = 1 - row / 2 - 0.01, v0 = 1 - (row + 1) / 2 + 0.01;
  face(m, 'poster', x, y, z, w, h, 0xffffff, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
}

/** Framed wall board helper (4 wooden bars around an inset face). */
function wallFrame(m, mat, w, h, t, d, frameC, fillMat, fillC) {
  const f = t;
  m.box(mat, 0, h / 2 - f, -d / 2, w, f, d, frameC, { bottom: true });
  m.box(mat, 0, -h / 2, -d / 2, w, f, d, frameC, { bottom: true });
  m.box(mat, -w / 2 + f / 2, -h / 2 + f, -d / 2, f, h - 2 * f, d, frameC);
  m.box(mat, w / 2 - f / 2, -h / 2 + f, -d / 2, f, h - 2 * f, d, frameC);
  if (fillMat) face(m, fillMat, 0, -h / 2 + f, -d * 0.45, w - 2 * f, h - 2 * f, fillC);
}

/** Compact tucked chair used beside tables (saves triangles in table sets). */
function miniChair(m, x, z, faceSign, woodC, seatC) {
  m.box('wood', x - 0.16, 0, z, 0.05, 0.42, 0.36, shade(woodC, 0.8));
  m.box('wood', x + 0.16, 0, z, 0.05, 0.42, 0.36, shade(woodC, 0.8));
  m.box('cloth', x, 0.42, z, 0.40, 0.06, 0.38, seatC, { bottom: true });
  m.box('wood', x + faceSign * 0.17, 0.46, z, 0.05, 0.40, 0.38, woodC);
}

const RAW_PROPS = {
  // --- SEATING & SLEEPING ---

  in_bed(m, p) {
    const w = p.w ?? 1.88, d = p.d ?? 0.64, wood = p.wood ?? 0x7c5330, c = p.c ?? 0x3b6894;
    legs4(m, 'wood', w / 2 - 0.05, d / 2 - 0.05, 0.22, 0.07, shade(wood, 0.8));
    m.box('wood', 0, 0.20, 0, w - 0.04, 0.14, d - 0.02, wood, { bottom: true });
    m.box('wood', -w / 2 + 0.04, 0.22, 0, 0.07, 0.68, d, wood); // headboard
    m.box('wood', w / 2 - 0.04, 0.22, 0, 0.06, 0.42, d, wood); // footboard
    m.box('cloth', 0, 0.34, 0, w - 0.16, 0.16, d - 0.08, 0xeae4d6); // mattress
    m.box('cloth', -w / 2 + 0.28, 0.50, 0, 0.34, 0.09, d - 0.14, 0xf7f4ec); // pillow
    m.box('cloth', 0.22, 0.50, 0, w * 0.62, 0.06, d - 0.05, c); // duvet
    m.box('cloth', -0.28, 0.50, 0, 0.22, 0.07, d - 0.04, mix(c, 0xffffff, 0.35)); // fold
  },

  in_bunk_bed(m, p) {
    const w = p.w ?? 1.88, d = p.d ?? 0.64, wood = p.wood ?? 0x855a34, c = p.c ?? 0x8c3a32;
    legs4(m, 'wood', w / 2 - 0.04, d / 2 - 0.04, 1.82, 0.07, shade(wood, 0.82));
    for (const [by, col] of [[0.28, c], [1.18, 0x3b6894]]) {
      m.box('wood', 0, by, 0, w - 0.06, 0.10, d - 0.04, wood, { bottom: true });
      m.box('cloth', 0, by + 0.10, 0, w - 0.14, 0.14, d - 0.08, 0xeae4d6);
      m.box('cloth', -w / 2 + 0.26, by + 0.24, 0, 0.30, 0.08, d - 0.14, 0xf7f4ec);
      m.box('cloth', 0.22, by + 0.24, 0, w * 0.58, 0.05, d - 0.06, col);
    }
    m.box('wood', -0.18, 1.48, -d / 2 + 0.03, w * 0.64, 0.06, 0.04, wood, { bottom: true }); // top rail
    for (const lx of [w / 2 - 0.42, w / 2 - 0.14]) m.box('wood', lx, 0, -d / 2 - 0.01, 0.04, 1.46, 0.04, shade(wood, 0.75));
    for (let i = 0; i < 4; i++) m.box('wood', w / 2 - 0.28, 0.30 + i * 0.30, -d / 2 - 0.01, 0.26, 0.04, 0.04, wood, { bottom: true });
  },

  in_sofa(m, p) {
    const w = p.w ?? 1.84, d = p.d ?? 0.64, c = p.c ?? 0x8f3c32, dark = shade(c, 0.78);
    legs4(m, 'wood', w / 2 - 0.08, d / 2 - 0.08, 0.14, 0.06, 0x4f3520);
    m.box('cloth', 0, 0.14, 0.02, w - 0.04, 0.18, d - 0.06, dark);
    for (let i = -1; i <= 1; i++) m.box('cloth', i * (w - 0.34) / 3, 0.32, -0.02, (w - 0.38) / 3, 0.14, d - 0.16, c);
    m.box('cloth', 0, 0.44, d / 2 - 0.10, w - 0.06, 0.42, 0.18, dark);
    for (const s of [-1, 1]) {
      m.box('cloth', s * (w / 2 - 0.09), 0.16, 0.01, 0.17, 0.48, d - 0.04, dark);
      m.box('cloth', s * (w / 2 - 0.28), 0.46, 0.08, 0.24, 0.22, 0.14, 0xe8c46a);
    }
  },

  in_armchair(m, p) {
    const w = p.w ?? 0.78, d = p.d ?? 0.64, c = p.c ?? 0x3b6e5c, dark = shade(c, 0.76);
    legs4(m, 'wood', w / 2 - 0.07, d / 2 - 0.07, 0.15, 0.06, 0x4f3520);
    m.box('cloth', 0, 0.15, 0.01, w - 0.04, 0.18, d - 0.06, dark);
    m.box('cloth', 0, 0.33, -0.02, w - 0.24, 0.14, d - 0.18, c);
    m.box('cloth', 0, 0.44, d / 2 - 0.09, w - 0.08, 0.46, 0.16, dark);
    for (const s of [-1, 1]) {
      m.box('cloth', s * (w / 2 - 0.07), 0.16, 0, 0.14, 0.44, d - 0.04, dark);
      m.box('cloth', s * (w / 2 - 0.08), 0.56, d / 2 - 0.16, 0.10, 0.30, 0.18, c);
    }
  },

  in_chair(m, p) {
    const wood = p.wood ?? 0x855934, c = p.c ?? 0x9c4036;
    legs4(m, 'wood', 0.18, 0.18, 0.44, 0.05, shade(wood, 0.82));
    m.box('cloth', 0, 0.44, 0, 0.42, 0.06, 0.42, c, { bottom: true });
    for (const s of [-1, 1]) m.box('wood', s * 0.18, 0.50, 0.18, 0.05, 0.38, 0.05, wood);
    m.box('wood', 0, 0.60, 0.18, 0.34, 0.08, 0.04, wood, { bottom: true });
    m.box('wood', 0, 0.78, 0.18, 0.38, 0.09, 0.05, wood, { bottom: true });
  },

  in_stool(m, p) {
    const wood = p.wood ?? 0x7a4f2c, c = p.c ?? 0x8f2e28, h = p.h ?? 0.68;
    legs4(m, 'wood', 0.14, 0.14, h - 0.06, 0.045, shade(wood, 0.78));
    m.cyl('cloth', 0, h - 0.06, 0, 0.19, 0.06, c, 8);
    m.box('metal', 0, 0.22, -0.14, 0.28, 0.03, 0.03, IRON);
    m.box('metal', 0, 0.22, 0.14, 0.28, 0.03, 0.03, IRON);
    m.box('metal', -0.14, 0.22, 0, 0.03, 0.03, 0.28, IRON);
    m.box('metal', 0.14, 0.22, 0, 0.03, 0.03, 0.28, IRON);
  },

  in_camp_bed(m, p) {
    const w = p.w ?? 1.82, d = p.d ?? 0.62, c = p.c ?? 0x5c6e46;
    for (const lx of [-w * 0.38, 0, w * 0.38]) {
      m.tube('metal', [lx, 0, -d / 2 + 0.04], [lx, 0.36, d / 2 - 0.04], 0.02, 0.02, 4, IRON);
      m.tube('metal', [lx, 0, d / 2 - 0.04], [lx, 0.36, -d / 2 + 0.04], 0.02, 0.02, 4, IRON);
    }
    for (const sz of [-1, 1]) m.box('wood', 0, 0.36, sz * (d / 2 - 0.03), w, 0.04, 0.04, 0x8a643c, { bottom: true });
    m.box('cloth', 0, 0.38, 0, w - 0.06, 0.04, d - 0.08, c, { bottom: true });
    m.tube('cloth', [w * 0.28, 0.50, -d * 0.36], [w * 0.28, 0.50, d * 0.36], 0.11, 0.11, 6, 0xc8642d); // sleeping bag roll
    m.box('cloth', -w * 0.36, 0.42, 0, 0.28, 0.08, d * 0.68, CREAM);
  },

  // --- TABLES & DESKS ---

  in_table_pub(m, p) {
    const w = p.w ?? 1.50, d = p.d ?? 0.62, wood = p.wood ?? 0x6b4526;
    for (const sx of [-w * 0.34, w * 0.34]) m.box('wood', sx, 0, 0, 0.10, 0.72, d - 0.12, shade(wood, 0.78));
    m.box('wood', 0, 0.20, 0, w * 0.68, 0.08, 0.08, shade(wood, 0.72));
    m.box('wood', 0, 0.72, 0, w, 0.07, d, wood, { bottom: true });
    miniChair(m, -w * 0.42, 0.02, -1, wood, 0x7c2d26);
    miniChair(m, w * 0.42, 0.02, 1, wood, 0x7c2d26);
    mug(m, -0.32, 0.79, -0.08);
    mug(m, 0.28, 0.79, 0.06, 0x4a2414); // dark beer
    m.cyl('plain', 0.02, 0.79, -0.02, 0.09, 0.05, 0xc8a468, 6); // pretzel bowl
    m.box('plain', -0.32, 0.79, -0.08, 0.11, 0.01, 0.11, CREAM); // coaster
  },

  in_table_dining(m, p) {
    const w = p.w ?? 1.48, d = p.d ?? 0.62, wood = p.wood ?? 0x9c6d42, cloth = p.c ?? 0xb83a32;
    legs4(m, 'wood', w / 2 - 0.08, d / 2 - 0.07, 0.72, 0.06, shade(wood, 0.8));
    m.box('wood', 0, 0.72, 0, w, 0.06, d, wood, { bottom: true });
    m.box('cloth', 0, 0.78, 0, w * 0.68, 0.015, d * 0.66, cloth);
    miniChair(m, -w * 0.40, 0.02, -1, wood, 0x6b8258);
    miniChair(m, w * 0.40, 0.02, 1, wood, 0x6b8258);
    for (const px of [-0.36, 0.36]) m.cyl('plain', px, 0.78, -0.05, 0.11, 0.02, 0xf4f2eb, 6);
    m.cyl('metal', 0.05, 0.795, 0.04, 0.085, 0.14, 0xc8402f, 6, 0.06); // teapot
    m.box('plain', -0.14, 0.795, 0.04, 0.22, 0.08, 0.12, 0xc48842); // bread loaf
  },

  in_table_coffee(m, p) {
    const w = p.w ?? 1.05, d = p.d ?? 0.54, wood = p.wood ?? 0x855a34;
    legs4(m, 'wood', w / 2 - 0.06, d / 2 - 0.06, 0.42, 0.05, shade(wood, 0.8));
    m.box('wood', 0, 0.14, 0, w - 0.14, 0.04, d - 0.14, shade(wood, 0.9), { bottom: true });
    m.box('wood', 0, 0.42, 0, w, 0.05, d, wood, { bottom: true });
    m.box('plain', -0.22, 0.47, 0.02, 0.30, 0.02, 0.22, CREAM); // newspaper
    m.cyl('plain', 0.24, 0.47, -0.04, 0.05, 0.07, 0xd84836, 6); // mug
    m.box('plain', 0.10, 0.47, 0.12, 0.16, 0.02, 0.05, DARK); // TV remote
  },

  in_desk_pc(m, p) {
    const w = p.w ?? 1.44, d = p.d ?? 0.62, wood = p.wood ?? 0x8f663e, sx = Math.min(1, w / 1.44);
    const dw = Math.min(0.36, w * 0.26);
    m.box('wood', -w / 2 + dw / 2 + 0.02, 0, 0, dw, 0.72, d - 0.06, shade(wood, 0.85));
    m.box('wood', w / 2 - 0.05, 0, 0, 0.06, 0.72, d - 0.06, shade(wood, 0.82));
    m.box('wood', 0, 0.24, d / 2 - 0.06, Math.max(0.24, w - dw - 0.10), 0.48, 0.04, shade(wood, 0.78));
    m.box('wood', 0, 0.72, 0, w, 0.06, d, wood, { bottom: true });
    // Monitor, keyboard, mouse, coffee mug & lamp
    m.box('plain', 0.05 * sx, 0.78, 0.12, 0.16, 0.08, 0.12, DARK);
    m.box('plain', 0.05 * sx, 0.86, 0.12, 0.48 * sx, 0.36, 0.10, 0x353a42);
    m.box('glow', 0.05 * sx, 0.90, 0.065, 0.40 * sx, 0.28, 0.02, 0x7cd8ff);
    m.box('plain', 0.05 * sx, 0.78, -0.10, 0.38 * sx, 0.03, 0.14, 0xd8d5cc);
    m.box('plain', 0.32 * sx, 0.78, -0.10, 0.06, 0.03, 0.10, 0xd8d5cc);
    m.cyl('plain', -0.36 * sx, 0.78, -0.06, 0.045, 0.09, 0xc83a2e, 5);
    m.cyl('metal', -0.44 * sx, 0.78, 0.14, 0.065, 0.26, IRON, 5, 0.02);
    m.ball('glow', -0.38 * sx, 1.08, 0.10, 0.075, WARM, 0.85, 5);
    // Tucked swivel chair
    m.cyl('metal', 0.08 * sx, 0, -0.14, 0.20, 0.05, DARK, 6);
    m.cyl('metal', 0.08 * sx, 0.05, -0.14, 0.04, 0.38, IRON, 5);
    m.box('cloth', 0.08 * sx, 0.43, -0.14, 0.38, 0.06, 0.38, 0x2c4a6b, { bottom: true });
    m.box('cloth', 0.08 * sx, 0.48, -0.31, 0.36, 0.38, 0.06, 0x243c58);
  },

  in_school_desk(m, p) {
    const w = p.w ?? 1.24, d = p.d ?? 0.58, wood = p.wood ?? 0xc49558, frame = p.frame ?? 0x4b5c6b, sx = Math.min(1, w / 1.24);
    legs4(m, 'metal', w / 2 - 0.06, d / 2 - 0.06, 0.72, 0.045, frame);
    m.box('wood', 0, 0.58, 0.04, w - 0.14, 0.12, d - 0.16, shade(wood, 0.85), { bottom: true });
    m.box('wood', 0, 0.72, 0, w, 0.05, d, wood, { bottom: true });
    // Tucked bench seat
    for (const bx of [-w * 0.34, w * 0.34]) m.box('metal', bx, 0, -d * 0.18, 0.045, 0.42, 0.26, frame);
    m.box('wood', 0, 0.42, -d * 0.18, w - 0.12, 0.05, 0.28, shade(wood, 0.92), { bottom: true });
    // Open notebook, red pencil box, inkwell
    m.box('plain', -0.24 * sx, 0.77, -0.02, 0.30 * sx, 0.02, 0.24, 0xf6f4ee);
    m.box('plain', 0.22 * sx, 0.77, 0.06, 0.18 * sx, 0.04, 0.08, 0xc83a2e);
    m.cyl('plain', 0.02, 0.77, 0.16, 0.035, 0.05, 0x1c284a, 5);
  },

  in_teacher_desk(m, p) {
    const w = p.w ?? 1.54, d = p.d ?? 0.62, wood = p.wood ?? 0x7c5330, sx = Math.min(1, w / 1.54);
    const dw = Math.min(0.40, w * 0.26);
    for (const s of [-1, 1]) m.box('wood', s * (w / 2 - dw / 2 - 0.02), 0, 0, dw, 0.72, d - 0.06, shade(wood, 0.84));
    m.box('wood', 0, 0.20, d / 2 - 0.06, Math.max(0.24, w - dw * 2 - 0.06), 0.52, 0.04, shade(wood, 0.76));
    m.box('wood', 0, 0.72, 0, w, 0.07, d, wood, { bottom: true });
    // Stack of notebooks, globe & brass bell
    for (let i = 0; i < 3; i++) m.box('plain', -0.40 * sx, 0.79 + i * 0.04, 0.02, 0.28 * sx, 0.035, 0.22, BOOKS[i]);
    m.cyl('wood', 0.42 * sx, 0.79, 0.08, 0.075, 0.06, 0x4f3520, 6);
    m.ball('plain', 0.42 * sx, 1.00, 0.08, 0.13, 0x3b86b8, 1, 6);
    m.cyl('metal', 0.05 * sx, 0.79, -0.10, 0.055, 0.09, BRASS, 6, 0.02);
    m.cyl('plain', -0.14 * sx, 0.79, 0.12, 0.04, 0.10, 0xb83a2e, 5); // pen cup
  },

  in_counter_shop(m, p) {
    const w = p.w ?? 1.92, d = p.d ?? 0.62, wood = p.wood ?? 0x8a5e36, acc = p.c ?? 0x2f6b4a, sx = Math.min(1, w / 1.92);
    m.box('wood', 0, 0, 0, w, 0.94, d - 0.04, wood);
    m.box('wood', 0, 0.94, -0.02, w + 0.04, 0.06, d, mix(wood, 0xffffff, 0.2), { bottom: true });
    for (let i = -1; i <= 1; i++) m.box('plain', i * (w * 0.3), 0.10, -d / 2 + 0.01, w * 0.25, 0.74, 0.03, acc);
    // Cash register
    m.box('metal', 0.50 * sx, 1.00, 0.02, 0.34 * sx, 0.20, 0.32, 0x3b4048);
    m.box('metal', 0.50 * sx, 1.20, 0.10, 0.30 * sx, 0.16, 0.10, 0x525862);
    m.box('glow', 0.50 * sx, 1.24, 0.04, 0.22 * sx, 0.08, 0.02, 0x8dff9a);
    // Glass candy case & scales
    m.box('plain', -0.44 * sx, 1.00, -0.02, 0.62 * sx, 0.28, 0.40, 0x9ec4d8);
    for (let i = 0; i < 3; i++) m.box('plain', (-0.62 + i * 0.18) * sx, 1.03, -0.02, 0.13 * sx, 0.12, 0.18, GOODS[i]);
    m.cyl('metal', 0.06 * sx, 1.00, 0.02, 0.08, 0.10, BRASS, 6, 0.04);
    m.cyl('metal', 0.06 * sx, 1.10, 0.02, 0.12, 0.03, 0xe8c45a, 6);
  },

  // --- KITCHEN & PUB ---

  in_kitchen_line(m, p) {
    const w = p.w ?? 2.30, d = p.d ?? 0.60, c = p.c ?? 0xded4be, top = 0x8a6440;
    // Lower cabinets & countertop
    m.box('wood', 0, 0, 0, w, 0.86, d - 0.04, c);
    m.box('wood', 0, 0.86, -0.01, w + 0.04, 0.05, d, top, { bottom: true });
    for (let i = -1; i <= 1; i++) m.box('plain', i * (w * 0.31), 0.10, -d / 2 + 0.01, w * 0.28, 0.68, 0.03, shade(c, 0.86));
    // Tiled backsplash & upper cupboards
    m.box('plaster', 0, 0.91, d / 2 - 0.03, w, 0.58, 0.04, 0xe8eff2);
    m.box('wood', 0, 1.48, d / 2 - 0.18, w, 0.58, 0.34, c, { bottom: true });
    for (const sx of [-w * 0.24, w * 0.24]) m.box('plain', sx, 1.54, d / 2 - 0.36, w * 0.44, 0.46, 0.03, shade(c, 0.9));
    // Stove burners & boiling pot on left
    m.box('metal', -w * 0.28, 0.91, 0, 0.56, 0.03, 0.46, DARK);
    for (const bx of [-0.14, 0.14]) for (const bz of [-0.11, 0.11]) m.cyl('metal', -w * 0.28 + bx, 0.94, bz, 0.075, 0.02, 0x1c1e22, 5);
    m.cyl('metal', -w * 0.28 - 0.12, 0.96, -0.08, 0.11, 0.14, 0xb8382c, 6);
    // Steel sink & faucet on right
    m.box('metal', w * 0.28, 0.91, 0, 0.54, 0.03, 0.42, 0xa8b2bc);
    m.cyl('metal', w * 0.28, 0.94, 0.18, 0.022, 0.22, 0xd4dae0, 5);
    m.box('metal', w * 0.28, 1.14, 0.10, 0.04, 0.04, 0.16, 0xd4dae0, { bottom: true });
    m.box('wood', 0, 0.91, -0.02, 0.32, 0.03, 0.22, 0xc49456); // cutting board
  },

  in_fridge(m, p) {
    const w = p.w ?? 0.72, d = p.d ?? 0.62, c = p.c ?? 0xe8ede8;
    m.box('metal', 0, 0, 0, w, 1.72, d, c);
    m.box('metal', 0, 1.72, 0, w - 0.06, 0.06, d - 0.06, mix(c, 0xffffff, 0.2));
    m.box('plain', 0, 1.24, -d / 2 - 0.01, w - 0.04, 0.025, 0.02, 0x9aa0a8); // freezer split
    m.box('metal', -w / 2 + 0.10, 1.34, -d / 2 - 0.03, 0.04, 0.24, 0.04, 0xc8cfd6);
    m.box('metal', -w / 2 + 0.10, 0.84, -d / 2 - 0.03, 0.04, 0.30, 0.04, 0xc8cfd6);
    for (let i = 0; i < 4; i++) m.box('plain', -0.14 + i * 0.11, 1.44 + (i % 2) * 0.10, -d / 2 - 0.01, 0.05, 0.05, 0.015, GOODS[i]);
    m.box('plain', 0.10, 1.78, 0, 0.26, 0.28, 0.12, 0xe0a628); // cereal box on top
  },

  in_kitchen_cupboard(m, p) {
    const w = p.w ?? 1.32, d = p.d ?? 0.52, c = p.c ?? 0x8fa88e, wood = 0x8a6038;
    m.box('wood', 0, 0, 0, w, 0.84, d, c);
    m.box('wood', 0, 0.84, -0.02, w + 0.06, 0.06, d + 0.02, wood, { bottom: true });
    for (const sx of [-w * 0.24, w * 0.24]) m.box('plain', sx, 0.10, -d / 2 - 0.01, w * 0.42, 0.66, 0.025, shade(c, 0.86));
    // Upper hutch
    m.box('wood', 0, 0.90, d / 2 - 0.03, w, 1.05, 0.05, shade(c, 0.82));
    for (const s of [-1, 1]) m.box('wood', s * (w / 2 - 0.03), 0.90, d / 2 - 0.16, 0.06, 1.05, 0.30, c);
    m.box('wood', 0, 1.92, d / 2 - 0.16, w + 0.08, 0.08, 0.34, wood, { bottom: true });
    for (const sy of [1.24, 1.58]) m.box('wood', 0, sy, d / 2 - 0.16, w - 0.10, 0.04, 0.28, wood, { bottom: true });
    for (let i = 0; i < 3; i++) m.tube('plain', [-0.36 + i * 0.36, 1.40, d / 2 - 0.10], [-0.36 + i * 0.36, 1.40, d / 2 - 0.14], 0.12, 0.12, 6, CREAM);
    for (let i = 0; i < 3; i++) m.cyl('plain', -0.34 + i * 0.34, 1.62, d / 2 - 0.14, 0.06, 0.16, GOODS[i], 5);
  },

  in_bar(m, p) {
    const w = p.w ?? 2.30, d = p.d ?? 0.62, wood = p.wood ?? 0x5c3a20, top = 0xa87644;
    m.box('wood', 0, 0, 0, w, 1.00, d - 0.06, wood);
    m.box('wood', 0, 1.00, -0.02, w + 0.10, 0.08, d + 0.02, top, { bottom: true });
    for (let i = 0; i < 4; i++) m.box('wood', -w * 0.36 + i * (w * 0.24), 0.14, -d / 2 + 0.02, w * 0.20, 0.76, 0.03, shade(wood, 1.25));
    // Brass footrail
    m.tube('metal', [-w / 2 + 0.12, 0.16, -d / 2 - 0.04], [w / 2 - 0.12, 0.16, -d / 2 - 0.04], 0.022, 0.022, 5, BRASS);
    // Beer tap tower (pípa!) with 3 glowing tap badges
    m.box('metal', -0.22, 1.08, 0.02, 0.56, 0.04, 0.24, 0x9aa3ad); // drip tray
    m.cyl('metal', -0.22, 1.12, 0.08, 0.065, 0.34, BRASS, 6);
    m.box('metal', -0.22, 1.40, 0.04, 0.44, 0.08, 0.10, BRASS, { bottom: true });
    for (let i = -1; i <= 1; i++) {
      m.box('metal', -0.22 + i * 0.15, 1.32, -0.04, 0.03, 0.12, 0.06, DARK);
      m.box('glow', -0.22 + i * 0.15, 1.48, 0.02, 0.06, 0.10, 0.03, [0xffe066, 0xff8a3a, 0x7ae0ff][i + 1]);
    }
    // Freshly poured beer mugs & napkin holder
    mug(m, 0.42, 1.08, -0.06);
    mug(m, 0.58, 1.08, 0.04);
    mug(m, -0.78, 1.08, -0.02, 0x4a2414);
    m.box('plain', 0.84, 1.08, 0, 0.12, 0.14, 0.06, CREAM);
  },

  in_bar_back(m, p) {
    const w = p.w ?? 2.05, d = p.d ?? 0.44, wood = p.wood ?? 0x54341c;
    m.box('wood', 0, 0, 0, w, 0.86, d, wood);
    m.box('wood', 0, 0.86, 0.16, w, 1.14, 0.06, shade(wood, 0.82));
    m.box('wood', 0, 1.98, 0.06, w + 0.08, 0.09, 0.30, wood, { bottom: true });
    m.box('glow', 0, 1.93, 0.06, w - 0.18, 0.04, 0.08, WARM, { bottom: true });
    for (const sy of [1.22, 1.58]) {
      m.box('wood', 0, sy, 0.04, w - 0.10, 0.04, 0.26, shade(wood, 1.2), { bottom: true });
      for (let i = 0; i < 5; i++) {
        const bx = -w * 0.38 + i * (w * 0.19), col = [0x2a6634, 0x7c2228, 0xc48828, 0x2f5e8a, 0xd8b24c][(i + (sy > 1.4 ? 2 : 0)) % 5];
        m.cyl('plain', bx, sy + 0.04, 0.04, 0.045, 0.24, col, 5, 0.02);
      }
    }
    for (let i = 0; i < 4; i++) m.cyl('plain', -0.60 + i * 0.40, 0.86, -0.02, 0.04, 0.12, 0xd8e8f0, 5);
  },

  in_jukebox(m, p) {
    const w = p.w ?? 0.84, d = p.d ?? 0.56, wood = p.wood ?? 0x6b3222;
    m.box('wood', 0, 0, 0, w, 0.86, d, wood);
    m.box('wood', 0, 0.86, 0.02, w - 0.06, 0.64, d - 0.04, shade(wood, 0.9));
    m.box('plain', 0, 0.12, -d / 2 - 0.01, w - 0.22, 0.56, 0.03, 0x352a22); // speaker grille
    for (let i = 0; i < 4; i++) m.box('metal', 0, 0.20 + i * 0.12, -d / 2 - 0.025, w - 0.26, 0.03, 0.02, BRASS);
    m.box('glow', 0, 0.94, -d / 2 + 0.01, w - 0.24, 0.42, 0.03, 0xffe4a0); // selector window
    // Glowing neon arch around the top
    const cols = [0xff4a5a, 0xffc840, 0x4ae0ff, 0x66ff88, 0xff70d8, 0xffa040];
    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * PI, a1 = ((i + 1) / 6) * PI, rx = w * 0.46, ry = 0.42;
      m.tube('glow', [Math.cos(a0) * rx, 1.12 + Math.sin(a0) * ry, -d / 2 - 0.02], [Math.cos(a1) * rx, 1.12 + Math.sin(a1) * ry, -d / 2 - 0.02], 0.04, 0.04, 4, cols[i], { caps: false });
    }
    for (const s of [-1, 1]) m.box('glow', s * (w * 0.45), 0.10, -d / 2 - 0.02, 0.06, 1.02, 0.06, s < 0 ? 0xff5a4a : 0x4ad8ff);
  },

  in_camp_stove(m, p) {
    const w = p.w ?? 0.76, d = p.d ?? 0.46;
    legs4(m, 'metal', w / 2 - 0.05, d / 2 - 0.05, 0.68, 0.035, IRON);
    m.box('metal', 0, 0.68, 0, w, 0.08, d, 0x2f6a4a, { bottom: true });
    m.box('metal', 0, 0.76, d / 2 - 0.02, w, 0.24, 0.025, 0x2f6a4a); // back windshield
    for (const s of [-1, 1]) {
      m.box('metal', s * (w / 2 - 0.02), 0.76, 0, 0.025, 0.20, d - 0.04, 0x2f6a4a);
      m.cyl('metal', s * 0.18, 0.76, 0, 0.08, 0.03, DARK, 6);
    }
    m.cyl('metal', -0.18, 0.79, 0, 0.09, 0.14, 0xc4ccd4, 6, 0.06); // camp kettle
    m.cyl('metal', w * 0.30, 0, 0.04, 0.11, 0.36, 0x2b6cb0, 6); // blue gas bottle
    m.tube('plain', [w * 0.30, 0.36, 0.04], [w * 0.36, 0.70, 0.04], 0.015, 0.015, 4, 0xe07a26, { caps: false });
  },

  // --- LIVING, STORAGE & SHOP SHELVES ---

  in_fireplace(m, p) {
    const w = p.w ?? 1.36, d = p.d ?? 0.56, mat = p.mat ?? 'brick', c = p.c ?? 0xa65842;
    m.box('stone', 0, 0, -0.04, w + 0.16, 0.10, d + 0.08, 0x7c766e);
    for (const s of [-1, 1]) m.box(mat, s * (w * 0.36), 0.10, 0, w * 0.28, 1.02, d, c);
    m.box(mat, 0, 0.10, d * 0.32, w * 0.48, 1.02, d * 0.36, 0x3b2a24); // firebox back
    m.box('wood', 0, 1.12, -0.04, w + 0.14, 0.12, d + 0.08, 0x5c3a20, { bottom: true }); // mantel
    m.box(mat, 0, 1.24, 0.06, w * 0.72, 1.05, d * 0.76, c); // chimney breast
    // Logs & glowing fire
    for (const [lx, lz] of [[-0.14, 0.02], [0.14, 0.02], [0, -0.04]]) m.tube('logs', [lx - 0.16, 0.18, lz], [lx + 0.16, 0.22, lz], 0.055, 0.05, 5, 0x4f321e);
    for (const [fx, fh, fc] of [[-0.10, 0.34, 0xff7a20], [0.02, 0.44, 0xffbe38], [0.12, 0.30, 0xff5a18]]) m.cyl('glow', fx, 0.20, -0.02, 0.09, fh, fc, 4, 0.01);
    m.box('metal', 0, 0.12, -0.18, 0.58, 0.06, 0.04, DARK); // grate
  },

  in_tiled_stove(m, p) {
    const w = p.w ?? 0.80, d = p.d ?? 0.58, c = p.c ?? 0x3b6e52;
    m.box('stone', 0, 0, 0, w + 0.06, 0.14, d + 0.06, 0x7c766e);
    m.box('plaster', 0, 0.14, 0, w, 0.96, d, c);
    m.box('plaster', 0, 1.10, 0, w + 0.08, 0.10, d + 0.08, shade(c, 0.84), { bottom: true });
    m.box('plaster', 0, 1.20, 0.03, w - 0.08, 0.78, d - 0.06, mix(c, 0xffffff, 0.1));
    m.box('plaster', 0, 1.98, 0.03, w, 0.10, d, shade(c, 0.82), { bottom: true });
    m.box('metal', 0, 0.34, -d / 2 - 0.01, 0.34, 0.34, 0.04, DARK);
    m.box('glow', 0, 0.40, -d / 2 - 0.025, 0.22, 0.20, 0.02, 0xff8228);
    for (const sx of [-w * 0.28, w * 0.28]) m.box('plaster', sx, 0.16, -d / 2 - 0.01, 0.04, 1.80, 0.02, shade(c, 0.75));
    m.cyl('metal', 0, 2.08, 0.08, 0.08, 0.65, 0x2c3038, 6); // stovepipe
  },

  in_tv(m, p) {
    const w = p.w ?? 0.92, d = p.d ?? 0.50, wood = p.wood ?? 0x6b4528;
    legs4(m, 'wood', w / 2 - 0.06, d / 2 - 0.06, 0.52, 0.05, shade(wood, 0.8));
    m.box('wood', 0, 0.18, 0, w - 0.10, 0.04, d - 0.08, shade(wood, 0.88), { bottom: true });
    m.box('wood', 0, 0.52, 0, w, 0.05, d, wood, { bottom: true });
    // Retro TV box & glowing test-pattern screen
    m.box('wood', 0, 0.57, 0.02, 0.74, 0.54, 0.40, 0x4a3020);
    m.box('glow', -0.06, 0.65, -0.185, 0.48, 0.38, 0.02, 0x78c8f0);
    for (let i = 0; i < 3; i++) m.box('glow', -0.22 + i * 0.16, 0.66, -0.195, 0.14, 0.36, 0.01, [0xf2d048, 0x5ad88a, 0xe85a50][i]);
    m.box('metal', 0.27, 0.88, -0.19, 0.07, 0.07, 0.03, 0xc8cfd6);
    m.box('metal', 0.27, 0.74, -0.19, 0.07, 0.07, 0.03, 0xc8cfd6);
    for (const s of [-1, 1]) m.tube('metal', [0, 1.11, 0.04], [s * 0.28, 1.44, -0.02], 0.012, 0.008, 4, 0xb8c0c8, { caps: false });
  },

  in_bookcase(m, p) {
    const w = p.w ?? 1.32, d = p.d ?? 0.40, h = p.h ?? 2.00, wood = p.wood ?? 0x7a502c;
    m.box('wood', 0, 0, d / 2 - 0.02, w, h, 0.04, shade(wood, 0.75));
    for (const s of [-1, 1]) m.box('wood', s * (w / 2 - 0.03), 0, 0, 0.06, h, d, wood);
    m.box('wood', 0, 0, 0, w, 0.08, d, shade(wood, 0.85));
    m.box('wood', 0, h - 0.06, 0, w + 0.06, 0.06, d + 0.04, wood, { bottom: true });
    for (let r = 0; r < 3; r++) {
      const sy = 0.50 + r * 0.46;
      m.box('wood', 0, sy, 0, w - 0.10, 0.04, d - 0.04, wood, { bottom: true });
      for (let i = 0; i < 4; i++) {
        const bx = -w * 0.34 + i * (w * 0.22), bh = 0.24 + ((r + i) % 3) * 0.05;
        m.box('plain', bx, sy + 0.04, -0.02, w * 0.17, bh, d * 0.62, BOOKS[(r * 4 + i) % BOOKS.length]);
      }
    }
  },

  in_wardrobe(m, p) {
    const w = p.w ?? 1.24, d = p.d ?? 0.56, h = p.h ?? 2.02, wood = p.wood ?? 0x7c5330;
    m.box('wood', 0, 0, 0, w, 0.10, d, shade(wood, 0.75));
    m.box('wood', 0, 0.10, 0, w, h - 0.18, d, wood);
    m.box('wood', 0, h - 0.08, -0.02, w + 0.08, 0.08, d + 0.04, shade(wood, 0.85), { bottom: true });
    for (const s of [-1, 1]) {
      m.box('wood', s * (w * 0.24), 0.16, -d / 2 - 0.015, w * 0.44, h - 0.30, 0.03, shade(wood, 1.12));
      m.box('metal', s * 0.06, 0.96, -d / 2 - 0.04, 0.035, 0.14, 0.03, BRASS);
    }
    m.cyl('cloth', -0.26, h, 0, 0.20, 0.20, 0xb85046, 8); // hatbox on top
  },

  in_shelf_goods(m, p) {
    const w = p.w ?? 1.72, d = p.d ?? 0.46, h = p.h ?? 1.92, wood = p.wood ?? 0x8f663c, theme = p.theme ?? 'grocery';
    const gw = Math.min(0.30, w * 0.24);
    legs4(m, 'wood', w / 2 - 0.04, d / 2 - 0.04, h, 0.06, shade(wood, 0.78));
    m.box('wood', 0, 0.06, d / 2 - 0.02, w - 0.08, h - 0.10, 0.03, shade(wood, 0.72));
    for (let r = 0; r < 4; r++) {
      const sy = 0.18 + r * 0.44;
      m.box('wood', 0, sy, 0, w - 0.06, 0.04, d - 0.04, wood, { bottom: true });
      for (let i = 0; i < 3; i++) {
        const gx = -w * 0.30 + i * (w * 0.30), idx = (r * 3 + i) % GOODS.length;
        if (theme === 'bakery' && r > 0) m.box('plain', gx, sy + 0.04, -0.02, gw, 0.14, 0.24, [0xc88438, 0xdfa85a, 0xb06a2a][i]);
        else if (theme === 'hardware' && i === 1) m.box('metal', gx, sy + 0.04, -0.02, gw, 0.20, 0.24, [0x6e7884, 0xb8382c, 0xd8a028][r % 3]);
        else if ((r + i) % 2 === 0) m.cyl('plain', gx, sy + 0.04, -0.02, Math.min(0.08, gw * 0.32), 0.24, GOODS[idx], 5);
        else m.box('plain', gx, sy + 0.04, -0.02, gw, 0.24, 0.24, GOODS[idx]);
      }
    }
  },

  in_fridge_display(m, p) {
    const w = p.w ?? 0.86, d = p.d ?? 0.56, h = p.h ?? 1.94, c = p.c ?? 0x2a5a8a;
    m.box('metal', 0, 0, 0, w, h, d, c);
    m.box('glow', 0, h - 0.24, -d / 2 - 0.01, w - 0.08, 0.18, 0.02, 0xffe48a);
    m.box('glow', 0, 0.32, -d / 2 + 0.04, w - 0.14, h - 0.62, 0.03, 0xdff6ff);
    for (let r = 0; r < 3; r++) {
      const sy = 0.42 + r * 0.40;
      m.box('metal', 0, sy, -d / 2 + 0.02, w - 0.16, 0.03, 0.20, 0xd8dde4, { bottom: true });
      for (let i = -1; i <= 1; i++) m.cyl('plain', i * 0.20, sy + 0.03, -d / 2 - 0.01, 0.045, 0.22, GOODS[(r * 3 + i + 1) % GOODS.length], 5, 0.022);
    }
    m.box('metal', -w / 2 + 0.06, 0.90, -d / 2 - 0.03, 0.035, 0.36, 0.04, 0xe0e4e8);
  },

  in_coat_rack(m, p) {
    const wood = p.wood ?? 0x5c3a20, h = p.h ?? 1.80;
    m.box('wood', 0, 0, 0, 0.52, 0.06, 0.08, shade(wood, 0.8));
    m.box('wood', 0, 0, 0, 0.08, 0.06, 0.52, shade(wood, 0.8));
    m.cyl('wood', 0, 0.06, 0, 0.04, h - 0.06, wood, 6, 0.028);
    for (let i = 0; i < 4; i++) {
      const a = i * PI / 2 + 0.4;
      m.tube('metal', [0, h - 0.22, 0], [Math.cos(a) * 0.20, h - 0.06, Math.sin(a) * 0.20], 0.015, 0.015, 4, BRASS);
    }
    // Hanging hat & scarf
    m.cyl('cloth', 0.16, h - 0.06, 0.08, 0.14, 0.03, 0x3b3530, 6);
    m.cyl('cloth', 0.16, h - 0.03, 0.08, 0.08, 0.10, 0x3b3530, 6);
    m.box('cloth', -0.14, h - 0.72, -0.08, 0.10, 0.58, 0.08, 0xc83a2e);
  },

  // --- SCHOOL & OFFICE ---

  in_blackboard(m, p) {
    const w = p.w ?? 2.30, h = p.h ?? 1.15;
    wallFrame(m, 'wood', w, h, 0.08, 0.06, 0x7c5330, 'plain', 0x204030);
    m.box('wood', 0, -h / 2 - 0.04, -0.07, w, 0.05, 0.12, 0x7c5330, { bottom: true }); // chalk tray
    for (let i = 0; i < 3; i++) m.box('plain', -0.45 + i * 0.16, -h / 2 + 0.01, -0.08, 0.09, 0.02, 0.02, i === 1 ? 0xffe488 : 0xf4f4f0);
    m.box('wood', 0.46, -h / 2 + 0.01, -0.08, 0.14, 0.04, 0.05, 0x4a3420); // eraser
    // Chalk lines & triangle diagram on board
    for (let i = 0; i < 4; i++) face(m, 'plain', -w * 0.22, 0.28 - i * 0.17, -0.035, w * (0.38 - (i % 2) * 0.08), 0.03, 0xe8eee8);
    m.poly('plain', [[w * 0.36, -0.24, -0.035], [w * 0.14, -0.24, -0.035], [w * 0.25, 0.22, -0.035]], null, lin(0xffe89e));
  },

  in_filing_cabinet(m, p) {
    const w = p.w ?? 0.54, d = p.d ?? 0.56, h = p.h ?? 1.34, c = p.c ?? 0x7e8790;
    m.box('metal', 0, 0, 0, w, h, d, c);
    for (let i = 0; i < 4; i++) {
      const y = 0.08 + i * 0.31;
      m.box('metal', 0, y, -d / 2 - 0.015, w - 0.06, 0.27, 0.025, mix(c, 0xffffff, 0.1));
      m.box('metal', 0, y + 0.12, -d / 2 - 0.04, 0.14, 0.03, 0.03, DARK);
      face(m, 'plain', 0, y + 0.20, -d / 2 - 0.03, 0.12, 0.05, CREAM);
    }
    m.box('plain', 0, h, 0, 0.34, 0.06, 0.26, 0xd8a840); // manila folder stack
  },

  in_book_cart(m, p) {
    const w = p.w ?? 1.28, d = p.d ?? 0.46, h = p.h ?? 1.24, wood = p.wood ?? 0x8a6038;
    for (const s of [-1, 1]) m.box('wood', s * (w / 2 - 0.03), 0.10, 0, 0.06, h - 0.10, d, wood);
    for (const sx of [-w * 0.42, w * 0.42]) for (const sz of [-d * 0.36, d * 0.36]) m.cyl('metal', sx, 0, sz, 0.045, 0.10, DARK, 5);
    for (const sy of [0.18, 0.62, 1.06]) m.box('wood', 0, sy, 0, w - 0.08, 0.04, d - 0.04, shade(wood, 1.1), { bottom: true });
    for (let i = 0; i < 4; i++) m.box('plain', -0.36 + i * 0.24, 0.66, 0, 0.16, 0.26, 0.24, BOOKS[i]);
    m.tube('plain', [-0.36, 1.18, 0], [0.22, 1.18, 0.04], 0.055, 0.055, 5, 0xe8d8a8); // rolled school map
    m.cyl('wood', 0.42, 1.10, 0, 0.07, 0.06, 0x4f3520, 6);
    m.ball('plain', 0.42, 1.30, 0, 0.14, 0x3b86b8, 1, 6);
  },

  // --- WORKSHOP, GARAGE & INDUSTRIAL ---

  in_workbench(m, p) {
    const w = p.w ?? 2.04, d = p.d ?? 0.62, wood = p.wood ?? 0x9c6e42;
    legs4(m, 'metal', w / 2 - 0.07, d / 2 - 0.06, 0.84, 0.06, IRON);
    m.box('wood', 0, 0.22, 0, w - 0.16, 0.04, d - 0.14, shade(wood, 0.78), { bottom: true });
    m.box('wood', 0, 0.84, 0, w, 0.07, d, wood, { bottom: true });
    // Pegboard & hanging tools
    m.box('wood', 0, 0.91, d / 2 - 0.03, w - 0.06, 0.92, 0.04, 0x5c422c);
    m.box('metal', -0.58, 1.24, d / 2 - 0.06, 0.42, 0.10, 0.025, 0xaab2bc); // hand saw blade
    m.box('wood', -0.82, 1.22, d / 2 - 0.06, 0.10, 0.14, 0.04, 0xb8382c); // saw handle
    m.box('wood', -0.05, 1.18, d / 2 - 0.06, 0.04, 0.30, 0.04, 0xb88648); // hammer handle
    m.box('metal', -0.05, 1.46, d / 2 - 0.06, 0.16, 0.06, 0.06, IRON); // hammer head
    for (let i = 0; i < 2; i++) m.box('metal', 0.34 + i * 0.20, 1.20, d / 2 - 0.06, 0.05, 0.28 + i * 0.06, 0.025, 0xc0c8d0); // wrenches
    // Red bench vise, toolbox & oil can
    m.box('metal', -w * 0.36, 0.91, -d * 0.26, 0.24, 0.16, 0.18, 0xb83228);
    m.box('metal', 0.56, 0.91, -0.02, 0.48, 0.22, 0.24, 0xc83a2e);
    m.cyl('metal', 0.14, 0.91, -0.08, 0.06, 0.16, 0xd8a028, 5, 0.02);
  },

  in_tyres(m, p) {
    const r = p.r ?? 0.30;
    for (let i = 0; i < 3; i++) {
      const y = i * 0.22;
      m.cyl('plain', -0.14 + (i % 2) * 0.04, y, 0, r, 0.21, 0x202226, 8);
      m.cyl('metal', -0.14 + (i % 2) * 0.04, y + 0.02, 0, r * 0.55, 0.19, 0x9aa3ad, 6);
    }
    // Leaning spare wheel on the right
    m.tube('plain', [0.22, r, -0.04], [0.42, r, -0.04], r, r, 8, 0x202226);
    m.tube('metal', [0.20, r, -0.04], [0.44, r, -0.04], r * 0.52, r * 0.52, 6, 0xb8c0c8);
  },

  in_engine_hoist(m, p) {
    const c = p.c ?? 0xc43228;
    // H-base & 4 casters
    m.box('metal', 0, 0.08, 0.18, 1.10, 0.08, 0.10, c, { bottom: true });
    for (const s of [-1, 1]) m.box('metal', s * 0.50, 0.08, -0.04, 0.10, 0.08, 0.54, c, { bottom: true });
    for (const sx of [-0.50, 0.50]) for (const sz of [-0.26, 0.18]) m.cyl('plain', sx, 0, sz, 0.045, 0.08, DARK, 5);
    // Vertical mast, hydraulic ram & angled jib boom
    m.box('metal', 0, 0.16, 0.18, 0.12, 1.45, 0.12, c);
    m.tube('metal', [0, 1.56, 0.18], [0, 1.98, -0.26], 0.055, 0.05, 4, c);
    m.cyl('metal', 0, 0.56, 0.02, 0.045, 1.10, 0xbcc4cc, 5);
    // Chain & hanging engine block
    m.cyl('metal', 0, 1.24, -0.22, 0.02, 0.72, DARK, 4);
    m.box('metal', 0, 0.72, -0.20, 0.48, 0.42, 0.36, 0x6f7680, { bottom: true });
    m.box('metal', 0, 1.14, -0.20, 0.42, 0.10, 0.28, 0x3b6ea8, { bottom: true }); // valve cover
    m.cyl('metal', -0.26, 0.84, -0.20, 0.09, 0.06, DARK, 6);
  },

  in_tool_cabinet(m, p) {
    const w = p.w ?? 0.80, d = p.d ?? 0.50, h = p.h ?? 1.08, c = p.c ?? 0xc43228;
    for (const sx of [-w * 0.40, w * 0.40]) for (const sz of [-d * 0.36, d * 0.36]) m.cyl('plain', sx, 0, sz, 0.05, 0.10, DARK, 5);
    m.box('metal', 0, 0.10, 0, w, h - 0.10, d, c, { bottom: true });
    for (let i = 0; i < 4; i++) {
      const y = 0.16 + i * 0.22;
      m.box('metal', 0, y, -d / 2 - 0.015, w - 0.08, 0.18, 0.02, shade(c, 0.88));
      m.box('metal', 0, y + 0.09, -d / 2 - 0.03, w - 0.24, 0.025, 0.02, 0xd8dde4);
    }
    m.box('metal', w / 2 + 0.05, h - 0.14, 0, 0.04, 0.04, d - 0.12, 0xd8dde4, { bottom: true });
    m.box('metal', -0.14, h, 0, 0.34, 0.03, 0.08, 0xb8c0c8); // wrench on top
  },

  in_compressor(m, p) {
    const c = p.c ?? 0x2d68a0;
    m.tube('metal', [-0.36, 0.28, 0], [0.36, 0.28, 0], 0.16, 0.16, 8, c);
    for (const sz of [-0.18, 0.18]) m.tube('plain', [0.22, 0.12, sz - 0.03], [0.22, 0.12, sz + 0.03], 0.12, 0.12, 6, DARK);
    m.box('metal', -0.26, 0, 0, 0.08, 0.14, 0.28, IRON);
    m.cyl('metal', -0.06, 0.44, 0, 0.11, 0.22, DARK, 6);
    m.cyl('plain', 0.18, 0.44, -0.04, 0.055, 0.04, CREAM, 6); // pressure gauge
    m.tube('plain', [0.22, 0.44, 0.06], [0.40, 0.54, 0.06], 0.02, 0.02, 4, 0xe0a526);
    m.box('metal', -0.40, 0.34, 0, 0.04, 0.28, 0.24, IRON);
  },

  in_barrel_rack(m, p) {
    const w = p.w ?? 1.60, d = p.d ?? 0.58, wood = p.wood ?? 0x6b4728;
    legs4(m, 'wood', w / 2 - 0.06, d / 2 - 0.06, 1.18, 0.07, shade(wood, 0.8));
    for (const sy of [0.36, 0.96]) m.box('wood', 0, sy, 0, w, 0.07, d - 0.08, wood, { bottom: true });
    for (const bx of [-w * 0.24, w * 0.24]) {
      m.tube('wood', [bx, 0.68, -d * 0.44], [bx, 0.68, d * 0.44], 0.25, 0.25, 8, 0x8a5a32);
      m.tube('metal', [bx, 0.68, -d * 0.24], [bx, 0.68, -d * 0.18], 0.26, 0.26, 8, IRON, { caps: false });
      m.tube('metal', [bx, 0.68, d * 0.18], [bx, 0.68, d * 0.24], 0.26, 0.26, 8, IRON, { caps: false });
      m.box('metal', bx, 0.64, -d * 0.48, 0.05, 0.05, 0.10, BRASS); // spigot
    }
  },

  // --- BARN, CELLAR, ATTIC, CABIN & NAUTICAL ---

  in_barrels(m, p) {
    const c = p.c ?? 0x855530;
    for (const [bx, bz, r, h] of [[-0.32, 0.02, 0.25, 0.88], [0.24, -0.02, 0.24, 0.84], [0.02, 0.06, 0.18, 0.56]]) {
      m.cyl('wood', bx, 0, bz, r, h, c, 7);
      m.cyl('metal', bx, h * 0.18, bz, r + 0.015, 0.04, IRON, 7);
      m.cyl('metal', bx, h * 0.76, bz, r + 0.015, 0.04, IRON, 7);
    }
  },

  in_sacks(m, p) {
    const c = p.c ?? 0xc8ae7c;
    for (const [sx, sy, sz, rx] of [[-0.34, 0.24, 0.04, 0.25], [0.02, 0.26, -0.02, 0.26], [0.36, 0.22, 0.04, 0.24], [-0.12, 0.62, 0.04, 0.23]]) {
      m.ball('cloth', sx, sy, sz, rx, shade(c, 0.92 + (sx > 0 ? 0.08 : 0)), 1.05, 6);
      m.cyl('cloth', sx, sy + rx * 0.85, sz, rx * 0.28, 0.10, shade(c, 0.8), 5, rx * 0.42);
    }
    m.box('wood', 0.34, 0.46, -0.10, 0.16, 0.04, 0.24, 0x8a5e36, { bottom: true }); // grain scoop
  },

  in_hay(m, p) {
    const c = p.c ?? 0xdcb858;
    m.box('crate', -0.40, 0, 0, 0.78, 0.52, 0.58, c);
    m.box('crate', 0.40, 0, 0, 0.78, 0.52, 0.58, shade(c, 0.94));
    m.box('crate', -0.02, 0.52, 0.02, 0.80, 0.50, 0.54, mix(c, 0xffe8a0, 0.18));
    // Twine bindings
    for (const bx of [-0.56, -0.24, 0.24, 0.56]) m.box('plain', bx, 0.01, 0, 0.025, 0.53, 0.60, 0x6b4a24);
    // Leaning pitchfork
    m.tube('wood', [0.68, 0.26, -0.18], [0.52, 1.48, 0.12], 0.022, 0.022, 5, 0x8a6038);
    m.box('metal', 0.70, 0.22, -0.20, 0.24, 0.04, 0.04, IRON);
    for (const tx of [-0.09, 0, 0.09]) m.box('metal', 0.70 + tx, 0, -0.22, 0.02, 0.24, 0.02, IRON);
  },

  in_tack(m, p) {
    const wood = p.wood ?? 0x6b4728, leather = p.c ?? 0x5c301c;
    m.box('wood', 0, -0.20, -0.03, 1.12, 0.96, 0.05, wood);
    m.box('wood', -0.22, 0.02, -0.22, 0.14, 0.10, 0.38, shade(wood, 0.8), { bottom: true }); // saddle rack arm
    // Leather saddle
    m.box('cloth', -0.22, 0.06, -0.22, 0.36, 0.16, 0.42, leather, { bottom: true });
    m.box('cloth', -0.22, 0.18, -0.06, 0.30, 0.12, 0.10, shade(leather, 0.85));
    m.box('cloth', -0.22, 0.16, -0.38, 0.24, 0.10, 0.08, shade(leather, 1.15));
    for (const s of [-1, 1]) m.box('metal', -0.22 + s * 0.18, -0.20, -0.22, 0.04, 0.28, 0.08, IRON);
    // Coiled lasso rope & lucky horseshoe
    for (let i = 0; i < 4; i++) {
      const a0 = i * PI / 2, a1 = a0 + PI / 2;
      m.tube('plain', [0.30 + Math.cos(a0) * 0.15, 0.06 + Math.sin(a0) * 0.15, -0.09], [0.30 + Math.cos(a1) * 0.15, 0.06 + Math.sin(a1) * 0.15, -0.09], 0.022, 0.022, 4, 0xc9b07a, { caps: false });
    }
    for (let i = 0; i < 3; i++) {
      const a0 = 0.2 + i * 0.9, a1 = a0 + 0.9;
      m.tube('metal', [0.30 + Math.cos(a0) * 0.08, 0.42 - Math.sin(a0) * 0.08, -0.07], [0.30 + Math.cos(a1) * 0.08, 0.42 - Math.sin(a1) * 0.08, -0.07], 0.015, 0.015, 4, IRON, { caps: false });
    }
  },

  in_trunk(m, p) {
    const w = p.w ?? 1.04, d = p.d ?? 0.54, wood = p.wood ?? 0x6b4528;
    m.box('wood', 0, 0, 0, w, 0.50, d, wood);
    m.box('wood', 0, 0.50, 0, w + 0.03, 0.12, d + 0.02, shade(wood, 0.9), { bottom: true });
    for (const bx of [-w * 0.36, 0, w * 0.36]) m.box('metal', bx, 0, 0, 0.06, 0.63, d + 0.04, DARK);
    m.box('metal', 0, 0.42, -d / 2 - 0.03, 0.12, 0.14, 0.03, BRASS); // lock clasp
    // Vintage leather suitcase stacked on top
    m.box('cloth', 0.14, 0.62, 0, 0.54, 0.20, 0.36, 0x8f4a2e);
    m.box('metal', 0.14, 0.68, -0.19, 0.16, 0.05, 0.04, BRASS);
  },

  in_hammock(m, p) {
    const w = p.w ?? 2.04, c = p.c ?? 0xe2d4b8;
    for (const s of [-1, 1]) m.box('wood', s * (w / 2 - 0.06), 0, 0, 0.10, 1.24, 0.10, 0x6b4728);
    // Spreader bars & suspension ropes
    for (const s of [-1, 1]) {
      m.box('wood', s * (w * 0.36), 0.92, 0, 0.05, 0.05, 0.54, 0x8a6038, { bottom: true });
      for (const sz of [-0.22, 0.22]) m.tube('plain', [s * (w / 2 - 0.06), 1.16, 0], [s * (w * 0.36), 0.94, sz], 0.015, 0.015, 4, 0xc9b07a, { caps: false });
    }
    // Curved double-sided canvas sling (4 segments)
    const segs = 4, span = w * 0.72, hw = 0.26;
    const at = (t) => [-span / 2 + t * span, 0.92 - 4 * 0.36 * t * (1 - t)];
    for (let i = 0; i < segs; i++) {
      const [x0, y0] = at(i / segs), [x1, y1] = at((i + 1) / segs);
      const col = i % 2 ? c : 0xc84a36;
      const pts = [[x0, y0, hw], [x1, y1, hw], [x1, y1, -hw], [x0, y0, -hw]];
      m.poly('cloth', pts, null, lin(col));
      m.poly('cloth', pts.slice().reverse(), null, shade(col, 0.75));
    }
    m.box('cloth', -w * 0.20, 0.64, 0, 0.28, 0.09, 0.34, 0xf7f2e6);
  },

  in_ship_wheel(m, p) {
    const r = p.r ?? 0.44, wood = p.wood ?? 0x7c4f28;
    m.tube('metal', [0, 0, 0], [0, 0, -0.10], 0.09, 0.08, 8, BRASS);
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * PI * 2, a1 = ((i + 1) / n) * PI * 2;
      m.tube('wood', [Math.cos(a0) * r, Math.sin(a0) * r, -0.08], [Math.cos(a1) * r, Math.sin(a1) * r, -0.08], 0.032, 0.032, 5, wood, { caps: false });
      m.tube('wood', [Math.cos(a0) * 0.07, Math.sin(a0) * 0.07, -0.08], [Math.cos(a0) * (r + 0.13), Math.sin(a0) * (r + 0.13), -0.08], 0.018, 0.014, 4, shade(wood, 1.15));
    }
  },

  // --- WALL, CEILING & FLOOR DECORATIONS (NO COLLIDER) ---

  in_porthole(m, p) {
    const r = p.r ?? 0.34, n = 8;
    m.tube('glow', [0, 0, -0.01], [0, 0, -0.04], r - 0.04, r - 0.04, n, 0x7ac6e8);
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * PI * 2, a1 = ((i + 1) / n) * PI * 2;
      m.tube('metal', [Math.cos(a0) * r, Math.sin(a0) * r, -0.06], [Math.cos(a1) * r, Math.sin(a1) * r, -0.06], 0.045, 0.045, 5, BRASS, { caps: false });
    }
    m.box('metal', 0, -r + 0.04, -0.06, 0.03, (r - 0.04) * 2, 0.03, BRASS);
    m.box('metal', 0, -0.015, -0.06, (r - 0.04) * 2, 0.03, 0.03, BRASS);
    for (const s of [-1, 1]) m.box('metal', s * (r + 0.04), -0.04, -0.06, 0.07, 0.08, 0.06, shade(BRASS, 0.85));
  },

  in_dartboard(m) {
    m.box('wood', 0, -0.36, -0.03, 0.66, 0.72, 0.05, 0x5c3a20);
    for (const s of [-1, 1]) m.box('wood', s * 0.44, -0.34, -0.04, 0.20, 0.68, 0.03, 0x4a2e18); // open cabinet doors
    const r = 0.27, n = 12;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * PI * 2, a1 = ((i + 1) / n) * PI * 2;
      const col = i % 2 ? 0x1e2024 : 0xf0e6cc;
      m.poly('plain', [[0, 0, -0.06], [Math.cos(a1) * r, Math.sin(a1) * r, -0.06], [Math.cos(a0) * r, Math.sin(a0) * r, -0.06]], null, lin(col));
      m.tube('plain', [Math.cos(a0) * r, Math.sin(a0) * r, -0.065], [Math.cos(a1) * r, Math.sin(a1) * r, -0.065], 0.02, 0.02, 4, i % 2 ? 0xc83228 : 0x2a7a3e, { caps: false });
    }
    m.tube('plain', [0, 0, -0.06], [0, 0, -0.075], 0.045, 0.045, 6, 0xc83228);
    // 3 stuck darts
    for (const [dx, dy, dc] of [[0.03, 0.02, 0xe8b838], [-0.09, 0.08, 0x3a82c4], [0.11, -0.07, 0xc83228]]) {
      m.tube('plain', [dx, dy, -0.065], [dx + 0.02, dy - 0.02, -0.22], 0.008, 0.018, 4, dc);
    }
  },

  in_lamp_hang(m, p) {
    const style = p.style ?? 'shade', drop = p.drop ?? 0.58, c = p.c ?? 0x2f5a4a;
    if (style === 'strip') {
      const w = p.w ?? 1.40;
      for (const sx of [-w * 0.36, w * 0.36]) m.box('metal', sx, -drop, 0, 0.03, drop, 0.03, IRON);
      m.box('metal', 0, -drop - 0.05, 0, w + 0.08, 0.06, 0.18, 0xd4dae0, { bottom: true });
      m.box('glow', 0, -drop - 0.09, 0, w, 0.04, 0.12, 0xfff2cc, { bottom: true });
      for (const sx of [-w / 2 - 0.03, w / 2 + 0.03]) m.box('metal', sx, -drop - 0.08, 0, 0.04, 0.09, 0.18, IRON, { bottom: true });
      return;
    }
    if (style === 'chandelier') {
      m.cyl('metal', 0, -drop, 0, 0.025, drop, IRON, 5);
      const r = 0.42, n = 6;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * PI * 2, a1 = ((i + 1) / n) * PI * 2;
        m.tube('metal', [Math.cos(a0) * r, -drop, Math.sin(a0) * r], [Math.cos(a1) * r, -drop, Math.sin(a1) * r], 0.028, 0.028, 4, DARK, { caps: false });
      }
      for (let i = 0; i < 4; i++) {
        const a = i * PI / 2;
        m.cyl('plain', Math.cos(a) * r, -drop + 0.02, Math.sin(a) * r, 0.028, 0.14, CREAM, 4);
        m.ball('glow', Math.cos(a) * r, -drop + 0.20, Math.sin(a) * r, 0.055, WARM, 1.2, 4);
      }
      // Downward-facing central reflector disc so rayUp hits front face
      shadeCone(m, 0, -drop - 0.04, -drop + 0.06, 0, 0.20, 0.06, DARK, 0xffe4a0, 6);
      return;
    }
    m.cyl('metal', 0, -0.05, 0, 0.09, 0.05, DARK, 6);
    m.cyl('metal', 0, -drop, 0, 0.018, drop, DARK, 4);
    shadeCone(m, 0, -drop - 0.14, -drop + 0.04, 0, 0.26, 0.06, style === 'cage' ? IRON : c, 0xffe8b0, 8);
    m.ball('glow', 0, -drop - 0.12, 0, 0.095, WARM, 0.9, 6);
    if (style === 'cage') {
      for (let i = 0; i < 4; i++) {
        const a = i * PI / 2;
        m.tube('metal', [Math.cos(a) * 0.18, -drop - 0.13, Math.sin(a) * 0.18], [0, -drop - 0.26, 0], 0.012, 0.012, 4, DARK, { caps: false });
      }
    }
  },

  in_lamp_wall(m, p) {
    const c = p.c ?? IRON;
    m.box('metal', 0, -0.14, -0.03, 0.12, 0.28, 0.05, c);
    m.tube('metal', [0, 0, -0.04], [0, 0.06, -0.22], 0.02, 0.02, 4, c);
    m.cyl('glow', 0, -0.12, -0.22, 0.075, 0.18, WARM, 6, 0.10);
    m.cyl('metal', 0, 0.06, -0.22, 0.13, 0.08, c, 6, 0.02);
    m.cyl('metal', 0, -0.18, -0.22, 0.04, 0.06, BRASS, 6, 0.07);
  },

  in_carpet(m, p) {
    const w = p.w ?? 2.6, d = p.d ?? 1.7, c = p.c ?? 0x8f2e28, acc = p.c2 ?? 0xd8a848;
    m.box('cloth', 0, 0, 0, w, 0.016, d, c);
    // Decorative border strips (4 boxes)
    const b = 0.14, y = 0.017;
    m.box('cloth', 0, y, -d / 2 + b, w - b * 2, 0.005, 0.08, acc);
    m.box('cloth', 0, y, d / 2 - b, w - b * 2, 0.005, 0.08, acc);
    m.box('cloth', -w / 2 + b, y, 0, 0.08, 0.005, d - b * 2, acc);
    m.box('cloth', w / 2 - b, y, 0, 0.08, 0.005, d - b * 2, acc);
    // Central diamond medallion (2 triangles) + fringe tassels on short ends
    const mw = Math.min(w * 0.26, 0.65), md = Math.min(d * 0.28, 0.45);
    m.poly('cloth', [[0, y + 0.004, -md], [-mw, y + 0.004, 0], [0, y + 0.004, md], [mw, y + 0.004, 0]], null, lin(mix(acc, 0xffffff, 0.2)));
    for (const sx of [-1, 1]) for (let i = -2; i <= 2; i++) {
      const z = i * (d * 0.18), x0 = sx * (w / 2), x1 = sx * (w / 2 + 0.09);
      const a = Math.min(x0, x1), e = Math.max(x0, x1);
      m.poly('cloth', [[a, 0.008, z + 0.03], [e, 0.008, z + 0.03], [e, 0.008, z - 0.03], [a, 0.008, z - 0.03]], null, lin(CREAM));
    }
  },

  in_curtains(m, p) {
    // Origin at window sill center on inner wall (y = 0..h); drapes flank the opening so the window stays clear!
    const w = p.w ?? 1.40, h = p.h ?? 1.25, c = p.c ?? 0x9c3832;
    m.tube('wood', [-w / 2 - 0.42, h + 0.12, -0.08], [w / 2 + 0.42, h + 0.12, -0.08], 0.022, 0.022, 5, 0x5c3a20);
    for (const s of [-1, 1]) {
      m.ball('metal', s * (w / 2 + 0.44), h + 0.12, -0.08, 0.04, BRASS, 1, 4);
      const base = s * (w / 2 + 0.16);
      for (let k = -1; k <= 1; k++) {
        m.box('cloth', base + k * 0.08, -0.18, -0.07 - (k === 0 ? 0.025 : 0), 0.085, h + 0.30, 0.05, shade(c, k === 0 ? 1.05 : 0.85));
      }
      m.box('plain', base, h * 0.36, -0.09, 0.28, 0.045, 0.07, 0xe8c46a); // tieback ribbon
    }
  },

  in_picture(m, p) {
    const w = p.w ?? 1.00, h = p.h ?? 0.78, theme = p.theme ?? 'landscape';
    const frameC = theme === 'mirror' ? BRASS : 0x5c3a20;
    wallFrame(m, 'wood', w, h, 0.06, 0.05, frameC, 'plain', theme === 'mirror' ? 0xb8d4e4 : 0x86b2d4);
    const iw = w - 0.14, ih = h - 0.14, z = -0.03;
    if (theme === 'duck') {
      face(m, 'plain', 0, -ih / 2, z, iw, ih * 0.42, 0x3b6e8c);
      m.ball('plain', 0, -0.06, z - 0.008, ih * 0.22, 0xf2c230, 0.8, 5);
      m.ball('plain', -ih * 0.18, 0.10, z - 0.008, ih * 0.13, 0xf2c230, 1, 5);
      face(m, 'plain', -ih * 0.30, 0.08, z - 0.01, ih * 0.12, ih * 0.05, 0xe07a26);
    } else if (theme === 'map') {
      face(m, 'plain', 0, -ih / 2, z, iw, ih, 0xe8d8b0);
      face(m, 'plain', -iw * 0.16, -ih * 0.12, z - 0.005, iw * 0.34, ih * 0.42, 0x6f9458);
      face(m, 'plain', iw * 0.20, -ih * 0.24, z - 0.005, iw * 0.26, ih * 0.32, 0x8aa86a);
      face(m, 'plain', 0, -ih * 0.38, z - 0.008, iw * 0.80, 0.02, 0xb8382c);
    } else if (theme === 'mirror') {
      face(m, 'plain', -iw * 0.14, -ih * 0.30, z - 0.006, iw * 0.12, ih * 0.62, 0xe8f6ff);
      face(m, 'plain', iw * 0.18, -ih * 0.10, z - 0.006, iw * 0.08, ih * 0.40, 0xdaf0fc);
    } else if (theme === 'abstract') {
      face(m, 'plain', 0, -ih / 2, z, iw, ih, 0xf2e6cc);
      face(m, 'plain', -iw * 0.20, -ih * 0.28, z - 0.005, iw * 0.44, ih * 0.56, 0xc83a2e);
      face(m, 'plain', iw * 0.18, -ih * 0.10, z - 0.008, iw * 0.36, ih * 0.46, 0x2b5e96);
      m.ball('plain', 0.04, -0.04, z - 0.010, ih * 0.20, 0xe8b832, 1, 5);
    } else if (theme === 'portrait') {
      face(m, 'plain', 0, -ih / 2, z, iw, ih, 0x3b4a42);
      face(m, 'plain', 0, -ih * 0.46, z - 0.005, iw * 0.48, ih * 0.38, 0x283244);
      m.ball('plain', 0, ih * 0.08, z - 0.008, ih * 0.18, 0xecc69c, 1.15, 5);
      face(m, 'plain', 0, ih * 0.24, z - 0.010, iw * 0.36, ih * 0.12, 0x2c221c);
      face(m, 'plain', 0, -ih * 0.12, z - 0.010, iw * 0.16, ih * 0.07, 0xb83228);
    } else {
      // Landscape hills + glowing sun
      face(m, 'plain', 0, -ih / 2, z, iw, ih * 0.44, 0x4b7440);
      m.poly('plain', [[iw * 0.15, -0.04, z - 0.004], [-iw / 2, -0.04, z - 0.004], [-iw * 0.16, ih * 0.28, z - 0.004]], null, lin(0x5a6e7c));
      m.ball('glow', iw * 0.26, ih * 0.24, z - 0.006, ih * 0.13, 0xffe070, 1, 5);
    }
  },

  in_joke_poster(m, p) {
    const w = p.w ?? 0.78, h = p.h ?? 1.06, idx = p.idx ?? 1;
    wallFrame(m, 'wood', w + 0.08, h + 0.08, 0.04, 0.035, 0x4a3420, null, 0);
    posterFace(m, 0, -h / 2, -0.038, w, h, idx);
    // 4 corner brass tacks
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      m.box('metal', sx * (w / 2 - 0.02), sy * (h / 2 - 0.02), -0.04, 0.025, 0.025, 0.015, BRASS);
    }
  },

  in_plant(m, p) {
    const s = p.s ?? 1, potC = p.potC ?? 0xb8623c, leafC = p.c ?? 0x3b783c;
    m.cyl('plaster', 0, 0, 0, 0.11 * s, 0.17 * s, potC, 7, 0.15 * s);
    m.cyl('plaster', 0, 0.15 * s, 0, 0.165 * s, 0.035 * s, shade(potC, 0.88), 7);
    m.cyl('plain', 0, 0.17 * s, 0, 0.14 * s, 0.015 * s, 0x4a3828, 6);
    for (let i = 0; i < 4; i++) {
      const a = i * PI / 2 + 0.35;
      m.ball('moss', Math.cos(a) * 0.075 * s, 0.22 * s, Math.sin(a) * 0.075 * s, 0.08 * s, shade(leafC, 0.9 + (i % 2) * 0.18), 0.7, 5);
    }
    m.ball('moss', 0, 0.26 * s, 0, 0.08 * s, mix(leafC, 0x80c048, 0.25), 0.7, 5);
  },

  in_clock(m, p) {
    const r = p.r ?? 0.27, c = p.c ?? 0x5c3a20;
    m.tube('wood', [0, 0, 0], [0, 0, -0.06], r, r, 10, c);
    m.tube('plain', [0, 0, -0.04], [0, 0, -0.068], r - 0.04, r - 0.04, 10, CREAM);
    for (let i = 0; i < 4; i++) {
      const a = i * PI / 2;
      face(m, 'plain', Math.cos(a) * (r - 0.07), Math.sin(a) * (r - 0.07) - 0.015, -0.072, 0.025, 0.03, DARK);
    }
    face(m, 'plain', 0, 0, -0.074, 0.02, r * 0.65, DARK);
    face(m, 'plain', r * 0.22, -0.01, -0.074, r * 0.45, 0.02, 0xb83228);
    // Brass pendulum hanging underneath
    m.box('metal', 0, -r - 0.22, -0.035, 0.02, 0.22, 0.02, BRASS);
    m.tube('metal', [0, -r - 0.25, -0.02], [0, -r - 0.25, -0.05], 0.055, 0.055, 6, BRASS);
  },

  in_trophy(m, p) {
    const theme = p.theme ?? 'antlers';
    m.box('wood', 0, -0.20, -0.025, 0.38, 0.44, 0.05, 0x5c381e);
    m.box('wood', 0, -0.15, -0.05, 0.28, 0.34, 0.03, 0x7a4e2c);
    if (theme === 'duck') {
      m.box('wood', 0, -0.18, -0.12, 0.30, 0.04, 0.20, 0x5c381e, { bottom: true });
      m.ball('metal', 0, -0.06, -0.13, 0.09, BRASS, 0.85, 6);
      m.ball('metal', 0, 0.06, -0.18, 0.055, BRASS, 1, 6);
      m.tube('metal', [0, 0.05, -0.22], [0, 0.04, -0.29], 0.025, 0.01, 4, 0xe07a26);
    } else if (theme === 'fish') {
      m.tube('plain', [-0.26, 0.02, -0.08], [0.04, 0.04, -0.09], 0.02, 0.085, 6, 0x6a9278);
      m.tube('plain', [0.04, 0.04, -0.09], [0.24, 0.02, -0.08], 0.085, 0.03, 6, 0x7ea68a);
      m.box('plain', -0.28, -0.04, -0.08, 0.08, 0.14, 0.02, 0x5a7d68);
      m.box('plain', 0.02, 0.10, -0.08, 0.18, 0.06, 0.02, 0x5a7d68);
    } else {
      // Mounted antlers (optionally wearing a knitted winter scarf!)
      m.ball('plain', 0, 0, -0.09, 0.075, 0xeae2cc, 1.15, 5);
      for (const s of [-1, 1]) {
        m.tube('plain', [s * 0.05, 0.04, -0.09], [s * 0.26, 0.22, -0.16], 0.022, 0.014, 4, 0xd8ccb0);
        m.tube('plain', [s * 0.26, 0.22, -0.16], [s * 0.40, 0.36, -0.14], 0.014, 0.008, 4, 0xd8ccb0);
        m.tube('plain', [s * 0.18, 0.15, -0.13], [s * 0.16, 0.32, -0.18], 0.012, 0.006, 4, 0xd8ccb0);
      }
      if (theme === 'antlers_scarf') {
        m.box('cloth', 0.22, 0.10, -0.16, 0.16, 0.10, 0.07, 0xc83228, { bottom: true });
        m.box('cloth', 0.27, -0.22, -0.17, 0.09, 0.34, 0.05, 0xc83228, { bottom: true });
        m.box('cloth', 0.27, -0.22, -0.18, 0.09, 0.05, 0.06, 0xf2d048, { bottom: true });
      }
    }
  },

  // --- PART 2 PROPS: CELLAR, OFFICE, CABIN, TENT, FUNNY DETAILS & LARGE-ROOM CEILINGS ---

  in_wine_rack(m, p) {
    const w = p.w ?? 1.36, d = p.d ?? 0.44, h = p.h ?? 1.84, wood = p.wood ?? 0x5c3a20;
    legs4(m, 'wood', w / 2 - 0.04, d / 2 - 0.04, h, 0.06, shade(wood, 0.78));
    m.box('wood', 0, 0.06, d / 2 - 0.02, w - 0.08, h - 0.10, 0.03, shade(wood, 0.72));
    for (let r = 0; r < 4; r++) {
      const sy = 0.22 + r * 0.44;
      m.box('wood', 0, sy, 0, w - 0.06, 0.04, d - 0.04, wood, { bottom: true });
      if (r < 3) {
        for (let i = 0; i < 4; i++) {
          const bx = -w * 0.34 + i * (w * 0.226);
          const col = [0x264d2c, 0x5e1e26, 0x2a5432, 0x6b2824][(r * 4 + i) % 4];
          m.tube('plain', [bx, sy + 0.10, d * 0.34], [bx, sy + 0.10, -d * 0.38], 0.048, 0.022, 5, col);
        }
      }
    }
  },

  in_preserves_shelf(m, p) {
    const w = p.w ?? 1.44, d = p.d ?? 0.44, h = p.h ?? 1.82, wood = p.wood ?? 0x8a5e36;
    legs4(m, 'wood', w / 2 - 0.04, d / 2 - 0.04, h, 0.055, shade(wood, 0.8));
    for (let r = 0; r < 4; r++) {
      const sy = 0.18 + r * 0.44;
      m.box('wood', 0, sy, 0, w - 0.06, 0.04, d - 0.04, wood, { bottom: true });
      if (r < 3) {
        for (let i = 0; i < 3; i++) {
          const jx = -w * 0.30 + i * (w * 0.30);
          const jarC = [0x588a38, 0xb8362a, 0xd8a028, 0x8e3a52, 0x6d9c44][(r * 3 + i) % 5];
          const lidC = i % 2 ? 0xc83a2e : 0xf4ead2;
          m.cyl('plain', jx, sy + 0.04, -0.02, 0.075, 0.18, jarC, 4);
          m.cyl('cloth', jx, sy + 0.22, -0.02, 0.082, 0.04, lidC, 4);
        }
      }
    }
  },

  in_map_table(m, p) {
    const w = p.w ?? 1.48, d = p.d ?? 0.62, wood = p.wood ?? 0x7c5330;
    legs4(m, 'wood', w / 2 - 0.07, d / 2 - 0.06, 0.78, 0.06, shade(wood, 0.8));
    m.box('wood', 0, 0.22, 0, w - 0.16, 0.04, d - 0.16, shade(wood, 0.86), { bottom: true });
    m.box('wood', 0, 0.78, 0, w, 0.06, d, wood, { bottom: true });
    // Unrolled map sheet + landmass & red route
    m.box('plain', -0.06, 0.84, 0, w * 0.64, 0.015, d * 0.76, 0xeadab4);
    m.box('plain', -0.22, 0.856, 0.04, 0.26, 0.006, 0.18, 0x6f9458);
    m.box('plain', 0.12, 0.856, -0.05, 0.22, 0.006, 0.16, 0x8aa86a);
    // Rolled scrolls & brass compass/candlestick
    m.tube('plain', [w * 0.36, 0.88, -d * 0.34], [w * 0.36, 0.88, d * 0.34], 0.042, 0.042, 5, 0xe8d8a8);
    m.tube('plain', [w * 0.43, 0.88, -d * 0.30], [w * 0.43, 0.88, d * 0.30], 0.038, 0.038, 5, 0xdcc89a);
    m.cyl('metal', -w * 0.38, 0.84, -0.10, 0.065, 0.04, BRASS, 6);
    m.cyl('glow', -w * 0.38, 0.88, -0.10, 0.032, 0.12, WARM, 6);
  },

  in_lantern(m, p) {
    const drop = p.drop ?? 0.44, c = p.c ?? IRON;
    m.cyl('metal', 0, -0.04, 0, 0.07, 0.04, c, 6);
    m.cyl('metal', 0, -drop, 0, 0.016, drop, c, 4);
    shadeCone(m, 0, -drop - 0.12, -drop + 0.02, 0, 0.18, 0.05, c, 0xffe4a0, 6);
    m.cyl('glow', 0, -drop - 0.30, 0, 0.085, 0.18, WARM, 6, 0.095);
    m.box('metal', 0, -drop - 0.35, 0, 0.20, 0.05, 0.20, BRASS, { bottom: true });
    for (let i = 0; i < 4; i++) {
      const a = i * PI / 2;
      m.tube('metal', [Math.cos(a) * 0.11, -drop - 0.31, Math.sin(a) * 0.11], [Math.cos(a) * 0.11, -drop - 0.11, Math.sin(a) * 0.11], 0.012, 0.012, 4, c, { caps: false });
    }
  },

  in_cat(m, p) {
    // Sleeping cat curled on a cushion — max Y ~0.27 m (< 0.35 m hard limit, no collider)
    const c = p.c ?? 0xd87a2e, cush = p.c2 ?? 0x7c2d2a;
    m.cyl('cloth', 0, 0, 0, 0.26, 0.07, cush, 8);
    m.ball('cloth', 0.02, 0.13, 0.02, 0.13, c, 0.72, 6);
    m.ball('cloth', -0.10, 0.15, -0.06, 0.08, shade(c, 1.08), 0.9, 6);
    for (const sx of [-0.045, 0.035]) m.cyl('cloth', -0.10 + sx, 0.20, -0.06, 0.024, 0.055, shade(c, 0.85), 4, 0.005);
    // Curled tail wrapping around front
    m.tube('cloth', [0.12, 0.10, 0.06], [0.14, 0.09, -0.08], 0.026, 0.024, 4, shade(c, 0.88), { caps: false });
    m.tube('cloth', [0.14, 0.09, -0.08], [0.02, 0.09, -0.15], 0.024, 0.020, 4, shade(c, 0.88), { caps: false });
    m.tube('cloth', [0.02, 0.09, -0.15], [-0.06, 0.09, -0.13], 0.020, 0.016, 4, CREAM, { caps: false });
    m.box('plain', -0.16, 0.13, -0.11, 0.025, 0.02, 0.02, 0xe88a8a); // pink nose
    m.box('cloth', -0.06, 0.07, -0.12, 0.05, 0.03, 0.06, CREAM); // tucked paw
  },

  in_beam(m, p) {
    // Ceiling timber beam with wall corbels, knee braces & iron straps (visible from below)
    const w = p.w ?? 6.0, wood = p.wood ?? 0x5c3c22;
    m.box('wood', 0, -0.24, 0, w, 0.24, 0.24, wood, { bottom: true });
    for (const s of [-1, 1]) {
      const ex = s * (w / 2 - 0.14);
      m.box('wood', ex, -0.76, 0, 0.22, 0.52, 0.22, shade(wood, 0.85), { bottom: true });
      m.tube('wood', [ex, -0.68, 0], [ex - s * 0.72, -0.20, 0], 0.085, 0.085, 4, shade(wood, 0.92));
    }
    for (const bx of [-w * 0.25, 0, w * 0.25]) m.box('metal', bx, -0.25, 0, 0.12, 0.26, 0.27, DARK, { bottom: true });
  },

  in_banner_in(m, p) {
    // Hanging indoor pennant suspended from ceiling y = 0 (double-sided)
    const w = p.w ?? 0.96, h = p.h ?? 0.92, c = p.c ?? 0x8f2e28, acc = p.c2 ?? 0xe8bf52;
    for (const sx of [-w * 0.42, w * 0.42]) m.cyl('metal', sx, -0.22, 0, 0.012, 0.22, IRON, 4);
    m.tube('wood', [-w / 2 - 0.12, -0.22, 0], [w / 2 + 0.12, -0.22, 0], 0.025, 0.025, 5, 0x5c3a20);
    for (const s of [-1, 1]) m.ball('metal', s * (w / 2 + 0.14), -0.22, 0, 0.04, BRASS, 1, 4);
    const y0 = -0.24, y1 = y0 - h, tip = y1 - 0.24;
    const pts = [[w / 2, y1, 0], [0, tip, 0], [-w / 2, y1, 0], [-w / 2, y0, 0], [w / 2, y0, 0]];
    m.poly('cloth', pts, null, lin(c));
    m.poly('cloth', pts.slice().reverse(), null, shade(c, 0.85));
    const em = [[0, y0 - h * 0.22, -0.01], [-w * 0.22, y0 - h * 0.50, -0.01], [0, y0 - h * 0.78, -0.01], [w * 0.22, y0 - h * 0.50, -0.01]];
    m.poly('plain', em, null, lin(acc));
    m.poly('plain', em.map(([x, y]) => [x, y, 0.01]).reverse(), null, lin(acc));
  },

  in_garland_in(m, p) {
    // Ceiling string of warm bulbs and festive paper pennants spanning -w/2 .. +w/2
    const w = p.w ?? 5.6, sag = p.sag ?? 0.32, segs = 6;
    const cols = [0xc8372d, 0xe0a526, 0x2f7d4f, 0x2f6db0, 0xd87a2e];
    const at = (t) => [-w / 2 + t * w, -0.06 - 4 * sag * t * (1 - t), 0];
    for (let i = 0; i < segs; i++) {
      const a = at(i / segs), b = at((i + 1) / segs);
      m.tube('plain', a, b, 0.014, 0.014, 4, DARK, { caps: false });
      if (i > 0) {
        const [gx, gy] = a;
        m.ball('glow', gx, gy - 0.07, 0, 0.055, WARM, 1, 4);
        const f = [[gx - 0.11, gy - 0.02, 0], [gx + 0.11, gy - 0.02, 0], [gx, gy - 0.28, 0]];
        m.poly('cloth', f, null, lin(cols[(i - 1) % cols.length]));
        m.poly('cloth', f.slice().reverse(), null, shade(cols[(i - 1) % cols.length], 0.85));
      }
    }
  },

  // --- FLOORS & SPECIALIZED ROOM PROPS (POOL, GREENHOUSE, WASHROOM, GALLERY, BAKERY, TOYS, BARE-WALL FILL) ---

  in_floor(m, p, ctx) {
    // Thin flat interior floor overlay (no collider, explicit world-scaled UVs so never black, sits below carpets)
    const w = p.w ?? 6, d = p.d ?? 6, style = p.style ?? 'planks', dy = p.dy ?? 0.024;
    const cfg = {
      planks:   ['wood', 2.0, 0x9c7248],
      tiles:    ['concrete', 1.2, 0xd8d2c4],
      concrete: ['concrete', 3.2, 0x9c9c98],
      stone:    ['stone', 2.6, 0x888278],
      barn:     ['plaster', 3.0, 0x8a6d48],
    }[style] ?? ['wood', 2.0, 0x9c7248];
    const mat = cfg[0], tile = cfg[1], col = lin(p.c ?? cfg[2]);
    const hw = w / 2, hd = d / 2;
    const hFn = p.grid && ctx?.heightAt ? ctx.heightAt : null;
    let nx = 1, nz = 1, cw = w, cd = d, cols = 2, ys = null;

    if (hFn) {
      // ~1 m cell grid following max(ground, floor) + dy so rising ground never pokes through
      nx = Math.max(1, Math.ceil(w));
      nz = Math.max(1, Math.ceil(d));
      cw = w / nx;
      cd = d / nz;
      const hcw = cw * 0.5, hcd = cd * 0.5;
      cols = nx + 1;
      ys = new Float32Array(cols * (nz + 1));
      for (let iz = 0; iz <= nz; iz++) {
        const lz = -hd + cd * iz, wz = p.z + lz;
        const zLo = Math.max(-hd, lz - hcd), zHi = Math.min(hd, lz + hcd);
        for (let ix = 0; ix <= nx; ix++) {
          const lx = -hw + cw * ix, wx = p.x + lx;
          const xLo = p.x + Math.max(-hw, lx - hcw), xHi = p.x + Math.min(hw, lx + hcw);
          const zLoW = p.z + zLo, zHiW = p.z + zHi;
          const top = Math.max(
            p.y, hFn(wx, wz),
            hFn(xLo, wz), hFn(xHi, wz), hFn(wx, zLoW), hFn(wx, zHiW),
            hFn(xLo, zLoW), hFn(xHi, zLoW), hFn(xLo, zHiW), hFn(xHi, zHiW),
          );
          ys[iz * cols + ix] = top - p.y + dy;
        }
      }
      for (let iz = 0; iz < nz; iz++) {
        const z0 = -hd + cd * iz, z1 = z0 + cd;
        const v0 = (z0 + hd) / tile, v1 = (z1 + hd) / tile;
        const r0 = iz * cols, r1 = (iz + 1) * cols;
        for (let ix = 0; ix < nx; ix++) {
          const x0 = -hw + cw * ix, x1 = x0 + cw;
          const u0 = (x0 + hw) / tile, u1 = (x1 + hw) / tile;
          m.poly(mat, [
            [x0, ys[r1 + ix], z1], [x1, ys[r1 + ix + 1], z1],
            [x1, ys[r0 + ix + 1], z0], [x0, ys[r0 + ix], z0],
          ], [[u0, v1], [u1, v1], [u1, v0], [u0, v0]], col);
        }
      }
    } else {
      m.poly(mat, [
        [-hw, dy, hd], [hw, dy, hd], [hw, dy, -hd], [-hw, dy, -hd],
      ], [[0, d / tile], [w / tile, d / tile], [w / tile, 0], [0, 0]], col);
    }
    if (style === 'barn') {
      // Scattered flat golden straw patches (explicit UVs, +5 mm above floor)
      const sw = Math.min(w * 0.72, 10), sd = Math.min(d * 0.72, 10);
      for (let i = 0; i < 8; i++) {
        const fx = ((i * 0.37) % 1) - 0.5, fz = ((i * 0.61 + 0.19) % 1) - 0.5;
        const sx = fx * sw, sz = fz * sd, ang = i * 1.17;
        const ca = Math.cos(ang), sa = Math.sin(ang), L = 0.42, B = 0.055;
        let base = dy;
        if (ys) {
          const ix = Math.min(nx - 1, Math.max(0, Math.floor((sx + hw) / cw)));
          const iz = Math.min(nz - 1, Math.max(0, Math.floor((sz + hd) / cd)));
          base = Math.max(ys[iz * cols + ix], ys[iz * cols + ix + 1], ys[(iz + 1) * cols + ix], ys[(iz + 1) * cols + ix + 1]);
        }
        const sy = base + 0.005;
        const px = ca * L, pz = sa * L, qx = -sa * B, qz = ca * B;
        m.poly('plain', [
          [sx - px + qx, sy, sz - pz + qz], [sx + px + qx, sy, sz + pz + qz],
          [sx + px - qx, sy, sz + pz - qz], [sx - px - qx, sy, sz - pz - qz],
        ], [[0, 0], [1, 0], [1, 1], [0, 1]], lin(i % 2 ? 0xdcb858 : 0xc9a244));
      }
    }
  },

  in_wall_shelf(m, p) {
    // High wall-mounted shelf (no collider, mounted at cy >= 1.95 m, back at z = 0)
    const w = p.w ?? 1.12, wood = p.wood ?? 0x7c5330;
    m.box('wood', 0, -0.08, -0.025, w, 0.16, 0.04, shade(wood, 0.82), { bottom: true });
    m.box('wood', 0, -0.02, -0.14, w + 0.04, 0.04, 0.24, wood, { bottom: true });
    for (const s of [-1, 1]) m.box('metal', s * (w * 0.36), -0.18, -0.11, 0.04, 0.16, 0.18, DARK, { bottom: true });
    // Row of books & colourful jars on shelf
    for (let i = 0; i < 4; i++) {
      const bx = -w * 0.36 + i * (w * 0.13);
      m.box('plain', bx, 0.02, -0.13, 0.08, 0.20 + (i % 2) * 0.05, 0.16, BOOKS[i], { bottom: true });
    }
    for (let i = 0; i < 2; i++) {
      m.cyl('plain', w * (0.16 + i * 0.18), 0.02, -0.13, 0.055, 0.16 + i * 0.04, GOODS[i + 2], 5);
    }
  },

  in_coat_hooks(m, p) {
    // Wall-mounted coat hook rail with hanging coat and cap (no collider, back at z = 0)
    const w = p.w ?? 0.96, wood = p.wood ?? 0x6b4528, coatC = p.c ?? 0x3b5c78;
    m.box('wood', 0, -0.06, -0.025, w, 0.14, 0.04, wood, { bottom: true });
    m.box('wood', 0, 0.08, -0.07, w + 0.04, 0.035, 0.13, shade(wood, 1.1), { bottom: true });
    for (let i = 0; i < 4; i++) {
      const hx = -w * 0.36 + i * (w * 0.24);
      m.box('metal', hx, -0.04, -0.06, 0.03, 0.06, 0.05, BRASS, { bottom: true });
    }
    // Hanging coat on left-middle hook & cap on right
    const cx = -w * 0.12;
    m.box('cloth', cx, -0.58, -0.08, 0.22, 0.54, 0.07, coatC, { bottom: true });
    m.box('cloth', cx - 0.13, -0.46, -0.08, 0.07, 0.38, 0.06, shade(coatC, 0.88), { bottom: true });
    m.box('cloth', cx + 0.13, -0.46, -0.08, 0.07, 0.38, 0.06, shade(coatC, 0.88), { bottom: true });
    m.cyl('cloth', w * 0.36, -0.04, -0.10, 0.11, 0.03, 0x8f3c32, 6);
    m.cyl('cloth', w * 0.36, -0.01, -0.10, 0.065, 0.08, 0x8f3c32, 6);
  },

  in_locker(m, p) {
    // Metal changing-room locker bank with folded towel on top
    const w = p.w ?? 1.32, d = p.d ?? 0.50, h = p.h ?? 1.92, c = p.c ?? 0x4b7496;
    const doors = w >= 1.20 ? 3 : 2, dw = (w - 0.08) / doors;
    m.box('metal', 0, 0, 0, w, h, d, c);
    m.box('metal', 0, h, -0.01, w + 0.04, 0.05, d + 0.02, shade(c, 0.82), { bottom: true });
    for (let i = 0; i < doors; i++) {
      const dx = -w / 2 + 0.04 + (i + 0.5) * dw;
      m.box('metal', dx, 0.08, -d / 2 - 0.015, dw - 0.04, h - 0.16, 0.025, mix(c, 0xffffff, 0.12));
      m.box('plain', dx, h - 0.34, -d / 2 - 0.03, dw * 0.58, 0.12, 0.015, DARK);
      m.box('metal', dx + dw * 0.32, h * 0.52, -d / 2 - 0.04, 0.03, 0.12, 0.03, 0xd8dde4);
    }
    // Folded pool towel on top
    m.box('cloth', -w * 0.22, h + 0.05, 0, 0.34, 0.06, 0.28, 0xe8c448);
    m.box('cloth', -w * 0.22, h + 0.11, 0, 0.32, 0.05, 0.26, 0x2d7ab8);
  },

  in_pool_bench(m, p) {
    // Slatted wooden changing bench with folded towels
    const w = p.w ?? 1.46, d = p.d ?? 0.48, wood = p.wood ?? 0xb88954;
    legs4(m, 'metal', w / 2 - 0.08, d / 2 - 0.06, 0.44, 0.05, 0x4b6a82);
    for (const sz of [-d * 0.32, d * 0.32]) m.box('metal', 0, 0.18, sz, w - 0.16, 0.035, 0.035, 0x4b6a82, { bottom: true });
    for (let i = -1; i <= 1; i++) m.box('wood', 0, 0.44, i * (d * 0.30), w, 0.045, d * 0.24, wood, { bottom: true });
    // Folded striped towels
    m.box('cloth', -w * 0.26, 0.485, 0, 0.32, 0.06, 0.26, 0x2b7cb8);
    m.box('cloth', -w * 0.26, 0.545, 0, 0.30, 0.035, 0.24, CREAM);
    m.box('cloth', w * 0.24, 0.485, 0, 0.30, 0.06, 0.24, 0xd84c3c);
    m.box('cloth', w * 0.24, 0.545, 0, 0.28, 0.035, 0.22, 0xf2d048);
  },

  in_lifebuoy(m, p) {
    // Red-and-white lifebuoy ring mounted on wall (no collider, back at z = 0)
    const r = p.r ?? 0.34, n = 8;
    m.box('metal', 0, r + 0.02, -0.04, 0.08, 0.10, 0.08, IRON, { bottom: true });
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * PI * 2, a1 = ((i + 1) / n) * PI * 2;
      const col = i % 2 ? 0xd83228 : 0xf4f2eb;
      m.tube('cloth', [Math.cos(a0) * r, Math.sin(a0) * r, -0.08], [Math.cos(a1) * r, Math.sin(a1) * r, -0.08], 0.075, 0.075, 5, col, { caps: false });
      if (i % 2 === 0) {
        const am = (a0 + a1) / 2;
        m.tube('plain', [Math.cos(a0) * (r + 0.08), Math.sin(a0) * (r + 0.08), -0.08], [Math.cos(am) * (r + 0.12), Math.sin(am) * (r + 0.12), -0.08], 0.015, 0.015, 4, CREAM, { caps: false });
      }
    }
  },

  in_plant_table(m, p) {
    // Greenhouse potting table with terracotta flowerpots & watering can
    const w = p.w ?? 1.56, d = p.d ?? 0.56, wood = p.wood ?? 0x9c7448;
    legs4(m, 'wood', w / 2 - 0.06, d / 2 - 0.06, 0.78, 0.055, shade(wood, 0.8));
    m.box('wood', 0, 0.22, 0, w - 0.14, 0.04, d - 0.12, shade(wood, 0.88), { bottom: true });
    m.box('wood', 0, 0.78, 0, w, 0.05, d, wood, { bottom: true });
    const leafCols = [0x3b7d3c, 0x4f9442, 0x2f6a3a];
    for (let i = 0; i < 3; i++) {
      const px = -w * 0.32 + i * (w * 0.26);
      m.cyl('plaster', px, 0.83, 0.02, 0.075, 0.14, 0xb8623c, 6, 0.105);
      m.ball('moss', px, 1.03, 0.02, 0.11, leafCols[i], 0.82, 5);
    }
    // Green metal watering can on right
    const wx = w * 0.34;
    m.cyl('metal', wx, 0.83, -0.02, 0.09, 0.18, 0x2f784a, 6);
    m.tube('metal', [wx - 0.06, 0.88, -0.02], [wx - 0.20, 1.04, -0.06], 0.022, 0.014, 4, 0x2f784a);
    // Extra clay pot on lower shelf
    m.cyl('plaster', -w * 0.20, 0.26, 0, 0.09, 0.16, 0xb8623c, 6, 0.12);
  },

  in_sink_row(m, p) {
    // Washroom tiled vanity with basins, faucets & wall mirror above
    const w = p.w ?? 1.48, d = p.d ?? 0.52, c = p.c ?? 0xd8e4e8;
    const n = w >= 1.24 ? 2 : 1;
    m.box('plaster', 0, 0, 0, w, 0.82, d - 0.04, c);
    m.box('stone', 0, 0.82, -0.01, w + 0.04, 0.05, d, 0xedf2f4, { bottom: true });
    m.box('plaster', 0, 0.87, d / 2 - 0.03, w, 0.34, 0.04, 0xc8dce4);
    for (let i = 0; i < n; i++) {
      const sx = n === 1 ? 0 : (i === 0 ? -w * 0.25 : w * 0.25);
      m.box('plain', sx, 0.87, -0.02, Math.min(0.52, w * 0.42), 0.05, 0.34, 0xf7f9fa);
      m.cyl('metal', sx, 0.92, 0.14, 0.022, 0.18, 0xcfd6dc, 5);
      m.box('metal', sx, 1.08, 0.07, 0.04, 0.04, 0.14, 0xcfd6dc, { bottom: true });
      m.cyl('plain', sx + 0.18, 0.87, 0.10, 0.035, 0.11, i ? 0x3b8ac4 : 0x5aa86e, 5); // soap bottle
    }
    // Framed mirror mounted above the basins
    const mw = w - 0.16, mh = 0.68, my = 1.60, mz = d / 2 - 0.05;
    m.box('metal', 0, my + mh / 2 - 0.04, mz, mw, 0.04, 0.04, 0xb8c2cc, { bottom: true });
    m.box('metal', 0, my - mh / 2, mz, mw, 0.04, 0.04, 0xb8c2cc, { bottom: true });
    face(m, 'plain', 0, my - mh / 2 + 0.04, mz - 0.02, mw - 0.06, mh - 0.08, 0xb8d8e8);
    face(m, 'plain', -mw * 0.18, my - mh * 0.24, mz - 0.026, mw * 0.12, mh * 0.48, 0xe8f6ff);
  },

  in_towel_rack(m, p) {
    // Wall-mounted chrome rail with 3 folded hanging towels (no collider, back at z = 0)
    const w = p.w ?? 0.86;
    for (const s of [-1, 1]) m.box('metal', s * (w / 2 - 0.04), 0.08, -0.05, 0.06, 0.08, 0.08, 0xc8cfd6, { bottom: true });
    m.tube('metal', [-w / 2 + 0.04, 0.12, -0.09], [w / 2 - 0.04, 0.12, -0.09], 0.018, 0.018, 6, 0xd8dfe6);
    const cols = [0x3b86b8, 0xf2ead6, 0xc8483c];
    for (let i = 0; i < 3; i++) {
      const tx = -w * 0.28 + i * (w * 0.28);
      m.box('cloth', tx, -0.34, -0.09, 0.19, 0.46, 0.045, cols[i], { bottom: true });
      m.box('cloth', tx, -0.26, -0.115, 0.19, 0.05, 0.015, i === 1 ? 0x3b86b8 : CREAM, { bottom: true });
    }
  },

  in_gallery_bench(m, p) {
    // Upholstered museum bench with bolster cushions & exhibition catalogue
    const w = p.w ?? 1.52, d = p.d ?? 0.54, wood = p.wood ?? 0x5c3a20, c = p.c ?? 0x6b2c2a;
    legs4(m, 'wood', w / 2 - 0.08, d / 2 - 0.07, 0.36, 0.06, shade(wood, 0.82));
    m.box('wood', 0, 0.34, 0, w, 0.07, d, wood, { bottom: true });
    m.box('cloth', 0, 0.41, 0, w - 0.04, 0.11, d - 0.04, c, { bottom: true });
    for (const s of [-1, 1]) {
      m.tube('cloth', [s * (w / 2 - 0.12), 0.54, -d * 0.34], [s * (w / 2 - 0.12), 0.54, d * 0.34], 0.065, 0.065, 6, shade(c, 1.15));
    }
    m.box('plain', 0.08, 0.52, -0.02, 0.28, 0.025, 0.22, CREAM); // gallery guide
    m.box('plain', 0.08, 0.545, -0.02, 0.18, 0.01, 0.14, 0x2f5e8a);
  },

  in_bakery_oven(m, p) {
    // Brick baker's deck oven with glowing chamber, bread peel & fresh loaves
    const w = p.w ?? 1.38, d = p.d ?? 0.60, brickC = p.c ?? 0xa85842;
    m.box('brick', 0, 0, 0, w, 0.82, d, brickC);
    m.box('stone', 0, 0.82, -0.02, w + 0.08, 0.08, d + 0.04, 0x8d867c, { bottom: true });
    m.box('brick', 0, 0.90, 0.02, w - 0.04, 0.86, d - 0.04, shade(brickC, 0.94));
    m.cyl('metal', 0, 1.76, 0.10, 0.11, 0.42, DARK, 6);
    // Glowing baking chamber & iron door frame
    const cw = Math.min(0.74, w * 0.58);
    m.box('metal', 0, 0.96, -d / 2 + 0.01, cw + 0.10, 0.48, 0.05, DARK);
    m.box('glow', 0, 1.00, -d / 2 - 0.01, cw, 0.38, 0.03, 0xff922e);
    for (const lx of [-cw * 0.22, cw * 0.22]) m.box('plain', lx, 0.90, -d / 2 - 0.06, 0.20, 0.09, 0.13, 0xc88438);
    // Firewood stored under deck
    for (const lx of [-w * 0.20, w * 0.18]) m.tube('logs', [lx, 0.16, -d * 0.38], [lx, 0.16, d * 0.34], 0.075, 0.075, 5, 0x5c3c22);
    // Wooden baker's peel leaning on side
    m.tube('wood', [w * 0.42, 0.10, -d * 0.42], [w * 0.38, 1.56, -d * 0.46], 0.02, 0.02, 4, 0xb88648);
    m.box('wood', w * 0.42, 0.04, -d * 0.44, 0.22, 0.26, 0.03, 0xc49456);
  },

  in_bakery_counter(m, p) {
    // Glass pastry display counter stocked with bread loaves & frosted cakes
    const w = p.w ?? 1.76, d = p.d ?? 0.62, wood = p.wood ?? 0x9c6d42, acc = p.c ?? 0xb84836;
    const sx = Math.min(1, w / 1.76);
    m.box('wood', 0, 0, 0, w, 0.90, d - 0.04, wood);
    m.box('wood', 0, 0.90, -0.02, w + 0.04, 0.06, d, CREAM, { bottom: true });
    for (const s of [-1, 1]) m.box('plain', s * (w * 0.25), 0.10, -d / 2 + 0.01, w * 0.42, 0.72, 0.03, acc);
    // Glass showcase top & metal rails
    m.box('metal', 0, 1.28, -d / 2 + 0.04, w - 0.06, 0.04, 0.04, BRASS, { bottom: true });
    for (const s of [-1, 1]) m.box('metal', s * (w / 2 - 0.05), 0.96, -d / 2 + 0.04, 0.04, 0.34, 0.04, BRASS);
    face(m, 'plain', 0, 0.96, -d / 2 + 0.02, w - 0.12, 0.32, 0xdff2fa);
    // Bread loaves on left tray & iced cakes on right tray
    m.box('metal', -0.40 * sx, 0.96, 0.02, 0.70 * sx, 0.025, 0.36, 0xc8cfd6);
    for (let i = 0; i < 3; i++) m.box('plain', (-0.60 + i * 0.20) * sx, 0.985, 0.02, 0.15 * sx, 0.11, 0.22, [0xc88438, 0xd89c4c, 0xb87230][i]);
    m.box('metal', 0.40 * sx, 0.96, 0.02, 0.70 * sx, 0.025, 0.36, 0xc8cfd6);
    for (const [cx, ic] of [[0.22 * sx, 0xf2a0b4], [0.56 * sx, 0x5c3622]]) {
      m.cyl('plain', cx, 0.985, 0.02, 0.11 * sx, 0.10, 0xf2d8a4, 6);
      m.cyl('plain', cx, 1.085, 0.02, 0.115 * sx, 0.04, ic, 6);
    }
  },

  in_toy_shelf(m, p) {
    // Bright wooden toy shop shelf stocked with wooden train, blocks, balls & rubber ducks
    const w = p.w ?? 1.56, d = p.d ?? 0.46, h = p.h ?? 1.88, wood = p.wood ?? 0xb8864c;
    const sx = Math.min(1, w / 1.56);
    legs4(m, 'wood', w / 2 - 0.04, d / 2 - 0.04, h, 0.055, shade(wood, 0.82));
    m.box('wood', 0, 0.06, d / 2 - 0.02, w - 0.08, h - 0.10, 0.03, 0xe8dcc2);
    for (let r = 0; r < 4; r++) {
      m.box('wood', 0, 0.18 + r * 0.44, 0, w - 0.06, 0.04, d - 0.04, wood, { bottom: true });
    }
    // Shelf 1 (0.22): stacking blocks
    for (let i = 0; i < 3; i++) m.box('plain', (-0.36 + i * 0.36) * sx, 0.22, -0.02, 0.22 * sx, 0.22, 0.22, [0xc83a2e, 0x2f6aa8, 0xe8b832][i]);
    // Shelf 2 (0.66): colourful wooden train engine + wagon
    m.box('plain', -0.26 * sx, 0.66, -0.02, 0.34 * sx, 0.18, 0.18, 0xc83a2e);
    m.box('plain', 0.24 * sx, 0.66, -0.02, 0.32 * sx, 0.16, 0.18, 0x357a4c);
    // Shelf 3 (1.10): plush balls & yellow rubber duck
    m.ball('cloth', -0.36 * sx, 1.24, -0.02, 0.11, 0x2f6aa8, 1, 5);
    m.ball('cloth', 0.36 * sx, 1.24, -0.02, 0.11, 0xd84836, 1, 5);
    m.ball('plain', 0, 1.21, -0.02, 0.10, 0xf2c230, 0.85, 5);
    m.ball('plain', -0.08, 1.31, -0.04, 0.06, 0xf2c230, 1, 5);
    // Top shelf (1.54): gift boxes
    for (let i = 0; i < 2; i++) m.box('cloth', (-0.28 + i * 0.56) * sx, 1.54, -0.02, 0.28 * sx, 0.22, 0.22, i ? 0x9c4d7a : 0x3b86b8);
  },
};

/** All interior builders wrapped so every polygon is filed into the SMALL distance chunk class. */
export const INTERIOR_PROPS = Object.fromEntries(
  Object.entries(RAW_PROPS).map(([name, fn]) => [
    name,
    (m, p, ctx) => {
      const hasCls = 'cls' in m;
      const prev = m.cls;
      if (hasCls) m.cls = SMALL;
      try {
        fn(m, p, ctx);
      } finally {
        if (hasCls) m.cls = prev;
      }
    },
  ]),
);
