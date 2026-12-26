// Client side of shared/maps/shopkit.js: awning, counter with scales, hanging lamps, crates of goods and the neon duck.
import { rng } from '../../../shared/rng.js';
import { lin, shade } from './mesh.js';

const SNOW = 0xf4f8ff, IRON = 0x3a4048, CREAM = 0xf6eeda, PI = Math.PI;
const both = (m, mat, P, c, under = 0.7) => { m.poly(mat, P, null, lin(c)); m.poly(mat, [...P].reverse(), null, shade(c, under)); };

/** Outline of a duck looking to -x, about 1 high and 1.3 long. */
const DUCK = [[-0.62, 0.7], [-0.46, 0.75], [-0.42, 0.9], [-0.28, 1], [-0.12, 0.94], [-0.06, 0.78], [-0.12, 0.6], [0.05, 0.5], [0.3, 0.5], [0.5, 0.58], [0.68, 0.68], [0.62, 0.42], [0.46, 0.18], [0.2, 0.05], [-0.12, 0.05], [-0.36, 0.18], [-0.42, 0.38], [-0.3, 0.56], [-0.42, 0.66], [-0.6, 0.6]];
const WING = [[-0.1, 0.36], [0.1, 0.42], [0.34, 0.38], [0.46, 0.34], [0.3, 0.2], [0.08, 0.17], [-0.1, 0.36]];
export function neonDuck(m, x, y, z, s) {
  const line = (pts, col, r, off, close) => { for (let i = 0; i < pts.length - (close ? 0 : 1); i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; m.tube('glow', [x + a[0] * s, y + a[1] * s, z + off], [x + b[0] * s, y + b[1] * s, z + off], r, r, 5, col, { caps: false }); } };
  // Dark board of the same shape behind the tubes, seen from both sides
  for (let i = 0; i < DUCK.length; i++) { const a = DUCK[i], b = DUCK[(i + 1) % DUCK.length]; both(m, 'plain', [[x + a[0] * s * 1.08, y + (a[1] - 0.02) * s * 1.05, z], [x + b[0] * s * 1.08, y + (b[1] - 0.02) * s * 1.05, z], [x + 0.02 * s, y + 0.34 * s, z]], 0xe8a81c, 1); }
  for (const off of [-0.09, 0.09]) {
    line(DUCK, 0xfff0a0, 0.055, off, true); line(WING, 0xff7a2a, 0.04, off);
    line([[-0.62, 0.7], [-0.86, 0.64], [-0.6, 0.6]], 0xff6a1e, 0.055, off);
    m.ball('glow', x - 0.27 * s, y + 0.82 * s, z + off, 0.09, 0x1c2a60, 1, 6);
    for (let k = 0; k < 3; k++) line([[-0.5 + k * 0.4, -0.06], [-0.4 + k * 0.4, -0.01], [-0.3 + k * 0.4, -0.06], [-0.2 + k * 0.4, -0.01], [-0.1 + k * 0.4, -0.06]], 0x39b8ff, 0.035, off);
  }
}

/** Lamp with an enamelled shade on a rod. */
const hang = (m, x, y, z, drop, c) => { m.cyl('plain', x, y - drop, z, 0.018, drop, IRON, 4); m.tube('plain', [x, y - drop - 0.16, z], [x, y - drop + 0.06, z], 0.26, 0.05, 10, c); m.ball('glow', x, y - drop - 0.14, z, 0.11, 0xffe2a0, 1, 6); };

/** Origin at the middle of the front wall on the ground, +z towards the customers. */
export function shopkit(m, p, ctx) {
  const { half, c, i } = p, r = rng(i * 77 + 5), W = half - 0.1, ay = p.gates ? 2.5 : 2.58, out = 1.7, n = Math.round(W * 2 / 0.75), snow = ctx.city;
  const back = -p.depth;
  // Striped awning with a scalloped edge on iron arms
  for (let k = 0; k < n; k++) {
    const x0 = -W + (k * 2 * W) / n, x1 = x0 + (2 * W) / n, col = k % 2 ? CREAM : c, y1 = ay - 0.42, xm = (x0 + x1) / 2;
    both(m, 'cloth', [[x0, y1, out], [x1, y1, out], [x1, ay, 0.03], [x0, ay, 0.03]], col);
    both(m, 'cloth', [[xm, y1 - 0.3, out + 0.01], [x1 - 0.04, y1 - 0.2, out + 0.01], [x1, y1, out], [x0, y1, out]], shade(col, 0.94)); both(m, 'cloth', [[x0 + 0.04, y1 - 0.2, out + 0.01], [xm, y1 - 0.3, out + 0.01], [x0, y1, out]], shade(col, 0.94));
    if (snow && r() < 0.8) m.box('plain', xm, ay - 0.12 - r() * 0.05, 0.45, x1 - x0 + 0.02, 0.1, 0.8, SNOW);
  }
  for (const x of [-W, -W / 3, W / 3, W]) m.tube('plain', [x, ay - 0.75, 0.04], [x, ay - 0.45, out - 0.05], 0.025, 0.025, 4, IRON, { caps: false });
  for (const x of [-half + 1, -1.25, 1.25, half - 1]) hang(m, x, ay - 0.3, 1.05, 0.12, c);

  // Counter with a plank front, a wooden top, the scales, a till, a bell and a rubber duck
  m.box('wood', 0, 0, 0.33, 3.0, 0.98, 0.6, 0x9a6a3e); m.box('wood', 0, 0.98, 0.35, 3.2, 0.07, 0.74, 0xd3a064, { bottom: true });
  for (let k = 0; k < 7; k++) m.box('plain', -1.32 + k * 0.44, 0.08, 0.645, 0.38, 0.8, 0.03, k % 2 ? CREAM : c);
  for (const s of [-1, 1]) { m.cyl('metal', s * 0.42 - 0.6, 1.18, 0.35, 0.05, 0.06, 0xd9a93a, 10, 0.2); m.tube('metal', [s * 0.42 - 0.6, 1.24, 0.35], [s * 0.42 - 0.6, 1.26, 0.35], 0.22, 0.22, 12, 0xe8c25a); m.box('metal', s * 0.3 - 0.6, 1.14, 0.35, 0.34, 0.03, 0.04, 0xb98a2a); }
  m.cyl('metal', -0.6, 1.05, 0.35, 0.14, 0.12, 0xb98a2a, 8, 0.05); duck(m, -1.02, 1.27, 0.35, 0.11); m.box('metal', -0.2, 1.27, 0.35, 0.12, 0.13, 0.12, 0x7c838c);
  m.box('metal', 0.55, 1.05, 0.28, 0.42, 0.26, 0.36, 0x8a2f26); m.box('metal', 0.55, 1.31, 0.2, 0.38, 0.2, 0.1, 0xd9a93a); m.box('glow', 0.55, 1.37, 0.255, 0.26, 0.09, 0.02, 0x8dff9a);
  m.ball('metal', 1.1, 1.08, 0.42, 0.09, 0xe8c25a, 0.8, 8); duck(m, 1.36, 1.05, 0.36, 0.12);
  // Hatch in the wall behind it: light, shelves with jars and tins
  m.box('plain', 0, 1.12, 0.03, 2.5, 1.12, 0.06, 0x5b3a1c); m.box('glow', 0, 1.2, 0.05, 2.3, 0.95, 0.05, 0xc98a44);
  for (const y of [1.2, 1.66]) { m.box('wood', 0, y, 0.1, 2.3, 0.03, 0.12, 0x7b5230, { bottom: true }); for (let k = 0; k < 11; k++) if (r() < 0.85) { const h = 0.16 + r() * 0.16, x = -1.04 + k * 0.208; if (r() < 0.6) m.cyl('plain', x, y + 0.03, 0.11, 0.065, h, [0xb23a2c, 0x3f8f5a, 0xe0b040, 0x3a6fa8, 0xe8e0cc][Math.floor(r() * 5)], 7); else m.box('plain', x, y + 0.03, 0.11, 0.13, h, 0.08, [0xd8c49a, 0x8a4a2c, 0x5a7a9a][Math.floor(r() * 3)]); } }

  // Dial scale and hooks under the awning
  m.cyl('metal', 2.05, ay - 0.62, 0.95, 0.02, 0.25, IRON, 4); m.tube('plain', [2.05, 1.72, 0.9], [2.05, 1.72, 1.0], 0.27, 0.27, 16, 0xf4f1e6); m.tube('metal', [2.05, 1.72, 0.88], [2.05, 1.72, 0.97], 0.31, 0.31, 16, c); m.tube('plain', [2.05, 1.72, 1.01], [2.2, 1.88, 1.01], 0.014, 0.008, 4, 0xc8372d);
  for (let k = 0; k < 10; k++) { const a = k * 0.628; m.box('plain', 2.05 + Math.cos(a) * 0.22, 1.71 + Math.sin(a) * 0.22, 1.005, 0.02, 0.03, 0.01, 0x22252a); }
  m.tube('metal', [2.05, 1.42, 0.95], [2.05, 1.2, 0.95], 0.015, 0.015, 4, IRON); for (let k = 0; k < 6; k++) { const a = k * 0.9, b = a + 0.9; m.tube('metal', [2.05 + Math.cos(a) * 0.07, 1.12 + Math.sin(a) * 0.07, 0.95], [2.05 + Math.cos(b) * 0.07, 1.12 + Math.sin(b) * 0.07, 0.95], 0.014, 0.014, 4, 0x9aa0a8, { caps: false }); if (k > 3) break; }

  // Baskets, sacks and feathers along the wall
  for (const [x, z] of [[-half + 0.55, 0.32], [half - 0.55, 0.34], [-1.95, 0.28]]) {
    m.cyl('wood', x, 0, z, 0.22, 0.34, 0xb98a52, 10, 0.29); for (let k = 0; k < 7; k++) m.ball('plain', x + (r() - 0.5) * 0.36, 0.36 + r() * 0.05, z + (r() - 0.5) * 0.36, 0.085, [0xd8442e, 0x8a9a3a, 0xe0a526][(k + i) % 3], 1, 5);
  }
  for (const [x, z, h] of [[half - 1.1, 0.28, 0.5], [-half + 1.15, 0.26, 0.42]]) { m.ball('cloth', x, h * 0.5, z, 0.25, 0xc9ae7c, h / 0.5, 8); m.cyl('cloth', x, h * 0.92, z, 0.07, 0.12, 0xb89a66, 6, 0.12); }

  // Side walls: a lamp above each price board, a downpipe, tools; the back: lamp, meter, crate shelf and two windows
  for (const s of [-1, 1]) {
    const x = s * half, z = back / 2;
    m.tube('plain', [x, 3.02, z], [x + s * 0.5, 3.12, z], 0.025, 0.025, 4, IRON); m.tube('plain', [x + s * 0.5, 2.98, z], [x + s * 0.5, 3.14, z], 0.24, 0.05, 9, c); m.ball('glow', x + s * 0.5, 2.98, z, 0.1, 0xffe2a0, 1, 6);
    m.box('crate', x + s * 0.32, 0, back + 0.6, 0.55, 0.5, 0.6, 0xc9935a); m.box('crate', x + s * 0.3, 0.5, back + 0.55, 0.42, 0.4, 0.44, 0xb9824a);
    // A-boards that carry the jokes
    const bx = s * (half + 1.5); for (const e of [-0.78, 0.78]) { m.box('wood', bx + e, 0, 0.98, 0.07, 1.75, 0.07, 0x6e4a2b); m.tube('wood', [bx + e, 1.6, 0.94], [bx + e, 0, 0.45], 0.03, 0.03, 4, 0x6e4a2b); }
    m.box('wood', bx, 1.68, 0.96, 1.9, 0.09, 0.2, snow ? SNOW : 0x7b5230, { bottom: true });
  }
  for (const s of [-1, 1]) {
    const x = s * half * 0.58; m.box('plain', x, 0.95, back - 0.03, 1.5, 1.0, 0.06, CREAM); m.box('glow', x, 1.02, back - 0.05, 1.3, 0.86, 0.05, 0xd99a50); m.box('plain', x, 1.02, back - 0.07, 0.06, 0.86, 0.05, CREAM); m.box('plain', x, 1.42, back - 0.07, 1.3, 0.06, 0.05, CREAM); m.box('wood', x, 0.72, back - 0.18, 1.5, 0.2, 0.28, c, { bottom: true });
    for (let k = 0; k < 8; k++) m.ball(snow ? 'plain' : 'moss', x - 0.6 + k * 0.17, 0.95, back - 0.18, 0.12, snow ? SNOW : [0x5e8a3a, 0xd9488a, 0xf2c83a][k % 3], 0.9, 5);
  }
  m.box('metal', 0.2, 0.8, back - 0.08, 0.5, 0.7, 0.16, 0x7c838c); m.tube('plain', [0.2, 1.5, back - 0.06], [0.2, 1.9, back - 0.06], 0.03, 0.03, 5, IRON); m.box('crate', -0.55, 0, back - 0.32, 0.7, 0.55, 0.5, 0xb9824a);

  // Roof: a frame for the letters and the neon duck above them
  const y = p.roofY, z = p.roofZ;
  for (const x of [-2.3, 2.3]) { m.box('plain', x, y - 1.2, z, 0.12, 2.9, 0.12, IRON); m.tube('plain', [x, y + 1.4, z], [x, y - 0.9, z - 1.3], 0.04, 0.04, 4, IRON); }
  m.box('plain', 0, y + 1.66, z, 5.6, 0.08, 0.16, IRON, { bottom: true });
  for (let k = 0; k < 14; k++) for (const e of [-0.2, 0.2]) m.ball('glow', -2.6 + k * 0.4, y + 1.74, z + e, 0.055, k % 2 ? 0xffe27a : 0xff6a3a, 1, 4);
  neonDuck(m, 0.15, y + 2.0, z, 2.5);
}
function duck(m, x, y, z, s) { m.ball('plain', x, y + s * 0.7, z, s, 0xf6c92e, 0.8, 7); m.ball('plain', x, y + s * 1.65, z + s * 0.35, s * 0.58, 0xf6c92e, 1, 7); m.tube('plain', [x, y + s * 1.6, z + s * 0.8], [x, y + s * 1.55, z + s * 1.25], s * 0.24, s * 0.12, 5, 0xe8701e); }

/** What dresses the buying post in the middle of a map, see fitCore. Origin at the foot of the front wall, +z towards the customers. */
function shopfit(m, p, ctx) {
  const r = rng(p.i * 31 + 9), c = p.c, snow = ctx.city, ay = 2.42, out = 1.05, W = 1.35;
  for (const h of p.hatches) {
    m.box('plain', h, 0.98, 0.03, 2.5, 1.2, 0.07, 0x5b3a1c); m.box('glow', h, 1.06, 0.055, 2.3, 1.0, 0.05, 0xc98a44); m.box('wood', h, 0.9, 0.17, 2.7, 0.07, 0.34, 0xd3a064, { bottom: true });
    for (const y of [1.06, 1.55]) { m.box('wood', h, y, 0.12, 2.3, 0.03, 0.12, 0x7b5230, { bottom: true }); for (let k = 0; k < 11; k++) if (r() < 0.85) { const t = 0.16 + r() * 0.18, x = h - 1.04 + k * 0.208, col = [0xd8442e, 0x5e8a3a, 0xe0a526, 0xf4ead0, 0x39789a][Math.floor(r() * 5)]; if (r() < 0.6) m.cyl('plain', x, y + 0.03, 0.13, 0.065, t, col, 7); else m.box('plain', x, y + 0.03, 0.13, 0.15, t, 0.1, col); } }
    duck(m, h + (h < 0 ? -0.95 : 0.95), 0.97, 0.22, 0.13); m.cyl('metal', h + 0.2, 0.97, 0.22, 0.12, 0.1, 0xb98a2a, 8, 0.05); m.tube('metal', [h + 0.2, 1.07, 0.22], [h + 0.2, 1.1, 0.22], 0.17, 0.17, 12, 0xe8c25a);
    for (let k = 0; k < 6; k++) {
      const x0 = h - W + (k * W) / 3, x1 = x0 + W / 3, xm = (x0 + x1) / 2, col = k % 2 ? CREAM : c, y1 = ay - 0.3;
      both(m, 'cloth', [[x0, y1, out], [x1, y1, out], [x1, ay, 0.03], [x0, ay, 0.03]], col);
      both(m, 'cloth', [[x0 + 0.03, y1 - 0.12, out + 0.01], [xm, y1 - 0.2, out + 0.01], [x1 - 0.03, y1 - 0.12, out + 0.01], [x1, y1, out], [x0, y1, out]], shade(col, 0.94));
      if (snow && r() < 0.75) m.box('plain', xm, ay - 0.1, 0.3, x1 - x0 + 0.02, 0.09, 0.5, SNOW);
    }
    for (const s of [-1, 1]) m.tube('plain', [h + s * W, ay - 0.62, 0.04], [h + s * W, ay - 0.32, out - 0.04], 0.022, 0.022, 4, IRON, { caps: false });
    hang(m, h - 0.6, ay - 0.16, 0.6, 0.1, c); hang(m, h + 0.6, ay - 0.16, 0.6, 0.1, c);
    for (let k = 0; k < 3; k++) { const x = h - 0.8 + k * 0.8; m.cyl('wood', x, 0, 0.27, 0.2, 0.32, 0xb98a52, 9, 0.25); for (let e = 0; e < 6; e++) m.ball('plain', x + (r() - 0.5) * 0.3, 0.34 + r() * 0.05, 0.27 + (r() - 0.5) * 0.3, 0.08, [0xd8442e, 0x8a9a3a, 0xe0a526][k], 1, 5); }
  }
  const [y, z] = p.duck;
  for (const s of [-1.7, 1.7]) m.box('metal', s, y - 0.5, z, 0.1, 1.2, 0.1, IRON);
  neonDuck(m, 0, y + 0.75, z, 1.9);
}

export const SHOP_PROPS = { shopkit, shopfit };
