// One texture with every effect sprite, computed at the start: red = brightness detail, alpha = shape.
import * as THREE from 'three';

export const COLUMNS = 8, ROWS = 4;
const CELL = 128;

export const CELLS = {
  smoke: [0, 1, 2, 3], fire: [4, 5], dust: [6], snow: [7],
  leaf: [8], glow: [9], fluff: [10], splash: [11], ring: [12], star: [13], slash: [14], streak: [15],
  holeStone: [16], holeMetal: [17], holeWood: [18], holeSoft: [19], scorch: [20], skid: [21], cut: [22], drop: [23], arc: [24], boot: [25], paw: [26], plus: [27],
};

const { abs, atan2, cos, exp, floor, hypot, max, min, sin, sqrt, PI } = Math;
const step = (a, b, x) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, y) {
  const i = floor(x), j = floor(y), u = step(0, 1, x - i), v = step(0, 1, y - j);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}
const cloud = (x, y) => noise(x, y) * 0.52 + noise(x * 2.1 + 9, y * 2.1) * 0.27 + noise(x * 4.3, y * 4.3 + 5) * 0.14 + noise(x * 8.7 + 3, y * 8.7) * 0.07;

/** name -> (x, y in -1..1, variant) => [brightness, alpha] */
const DRAW = {
  smoke(x, y, n) {
    const c = cloud(x * 2 + n * 17 + 40, y * 2 + n * 7 + 40), edge = 1 - step(0.3, 0.98, hypot(x, y) + (c - 0.5) * 1.1);
    return [0.25 + cloud(x * 3.4 + 60 + n * 5, y * 3.4 + 20) * 1.1, edge * (0.4 + c * 0.9)];
  },
  fire(x, y, n) {
    const c = cloud(x * 2.4 + n * 31 + 80, y * 2.4 + 80), ridge = 1 - abs(2 * cloud(x * 3 + n * 11 + 20, y * 3 + 50) - 1), r = hypot(x, y);
    const edge = 1 - step(0.25, 0.95, r + (c - 0.5) * 1.3);
    return [ridge ** 3 * 1.1 * (1.1 - r * 0.6), edge * (0.5 + ridge * 0.6)];
  },
  dust(x, y) { const c = cloud(x * 3 + 5, y * 3 + 90); return [0.45 + c * 0.6, (1 - step(0.05, 0.95, hypot(x, y) + (c - 0.5) * 0.7)) * (0.35 + c * 0.6)]; },
  snow(x, y) {
    const c = cloud(x * 5 + 33, y * 5 + 12), speck = hash(floor(x * 15 + 40), floor(y * 15 + 40)) > 0.8 ? 1 : 0, r = hypot(x, y);
    return [0.7 + c * 0.4, max(1 - step(0.1, 0.75, r + (c - 0.5) * 1.2), speck * (1 - step(0.5, 0.95, r)) * 0.9)];
  },
  leaf(x, y) { const w = 0.5 * sqrt(max(0, 1 - y * y)) * (1 - y * 0.35), d = abs(x) / (w + 1e-6); return [0.55 + 0.35 * step(0, 0.12, abs(x)) + 0.15 * sin((y + abs(x)) * 22), abs(y) < 0.95 ? 1 - step(0.8, 1, d) : 0]; },
  glow(x, y) { const r = hypot(x, y); return [1, exp(-r * r * 6) * (1 - step(0.7, 1, r))]; },
  fluff(x, y) { const r = hypot(x, y), a = atan2(y, x), hair = noise(a * 9 + 40, 3) * 0.55 + noise(a * 23 + 90, 8) * 0.45; return [0.75 + 0.3 * (1 - r), (1 - step(0.15, 0.35 + hair * 0.65, r)) * 0.95]; },
  splash(x, y) {
    const a = atan2(y, x), r = hypot(x, y), jets = noise(a * 5 + 30, 1), body = 1 - step(0.2, 0.25 + jets * 0.75, r);
    const drops = hash(floor(x * 11 + 30), floor(y * 11 + 60)) > 0.86 ? 1 - step(0.55, 0.95, r) : 0;
    return [0.7 + jets * 0.4, max(body * 0.85, drops)];
  },
  ring(x, y) { const r = hypot(x, y), n = cloud(atan2(y, x) * 3 + 20, 4); return [1, exp(-(((r - 0.84) / (0.04 + n * 0.09)) ** 2)) * (r < 0.99 ? 1 : 0) + (r < 0.84 ? r ** 6 * 0.35 : 0)]; },
  star(x, y) { const r = hypot(x, y), a = atan2(y, x), ray = abs(cos(a * 2.5 + 0.4)) ** 9 * 0.9 + abs(cos(a * 3.5 + 1.1)) ** 14 * 0.6; return [1, max(exp(-r * r * 22), ray * max(0, 1 - r) ** 1.4)]; },
  slash(x, y) { const c = 0.55 - y * y * 0.7 - 0.2, w = 0.26 * max(0, 1 - y * y), d = (x - c) / (w + 1e-3); return [1, d > 0 ? max(0, 1 - d) : max(0, 1 + d * 0.35) ** 2 * 0.7]; },
  streak(x, y) { return [exp(-x * x * 30), exp(-x * x * 9) * step(-1, 0.7, y) * (1 - step(0.86, 1, y))]; },
  holeStone(x, y) { const r = hypot(x, y) + (cloud(x * 5 + 9, y * 5) - 0.5) * 0.5; return [r < 0.26 ? 0.06 : 0.55 + step(0.3, 0.5, r) * 0.6, 1 - step(0.5, 0.72, r)]; },
  holeMetal(x, y) { const r = hypot(x, y); return [r < 0.3 ? 0.02 : r < 0.46 ? 1.7 : 0.35, r < 0.46 ? 1 : (1 - step(0.46, 0.85, r)) * 0.55]; },
  holeWood(x, y) { const r = hypot(x * 1.5, y * 0.8) + (noise(x * 12 + 7, y * 2) - 0.5) * 0.55; return [r < 0.24 ? 0.05 : 1.25, 1 - step(0.42, 0.6, r)]; },
  holeSoft(x, y) { const r = hypot(x, y) + (cloud(x * 4 + 70, y * 4) - 0.5) * 0.5; return [0.25 + step(0.1, 0.8, r) * 0.7, (1 - step(0.35, 0.95, r)) * 0.85]; },
  scorch(x, y) { const a = atan2(y, x), r = hypot(x, y) + (noise(a * 6 + 50, 2) - 0.5) * 0.45 + (cloud(x * 4, y * 4 + 31) - 0.5) * 0.5; return [0.3 + cloud(x * 7 + 3, y * 7) * 0.9, (1 - step(0.15, 0.95, r)) * 0.9]; },
  skid(x, y) { const tread = 0.65 + 0.35 * step(-0.2, 0.2, sin(y * 25 + abs(x) * 5)); return [1, (1 - step(0.72, 0.98, abs(x))) * tread * (0.75 + noise(x * 9 + 20, y * 9 + 20) * 0.35)]; },
  cut(x, y) { const w = 0.16 * max(0, 1 - y * y), d = abs(x + y * 0.1) / (w + 1e-3); return [d < 0.6 ? 0.05 : 1.4, 1 - step(0.8, 1.4, d)]; },
  // Sunk into the ground: dark in the middle, a bright rim where the snow or sand has been pushed up
  boot(x, y) {
    const w = 0.34 + 0.09 * cos(y * 3.4 + 0.5), sole = max(abs(x) / w, abs(y + 0.32) / 0.62), heel = max(abs(x) / 0.3, abs(y - 0.68) / 0.24), r = min(sole ** 3, heel ** 3), tread = 0.8 + 0.3 * sin(y * 30);
    return [r < 0.8 ? 0.5 * tread : 1.5, r < 0.8 ? 0.95 : (1 - step(0.8, 2.4, r)) * 0.6];
  },
  paw(x, y) {
    let r = hypot(x * 1.25, (y - 0.28) * 1.6) / 0.52;
    for (const [px, py] of [[-0.52, -0.2], [-0.19, -0.52], [0.19, -0.52], [0.52, -0.2]]) r = min(r, hypot((x - px) * 1.15, (y - py) * 0.85) / 0.19);
    return [r < 0.9 ? 0.45 : 1.45, r < 0.9 ? 0.95 : (1 - step(0.9, 1.5, r)) * 0.55];
  },
  plus(x, y) { const a = min(max(abs(x) / 0.2, abs(y) / 0.72), max(abs(y) / 0.2, abs(x) / 0.72)); return [1, 1 - step(0.85, 1.15, a)]; },
  drop(x, y) { const r = hypot(x, y); return [0.7 + 0.5 * step(0.4, 0, hypot(x + 0.25, y - 0.25)), 1 - step(0.65, 0.9, r)]; },
  arc(x, y) { const r = hypot(x, (y + 1) * 0.5); return [1, exp(-(((r - 0.82) / 0.1) ** 2)) * step(-1, -0.4, y)]; },
};

export function createAtlas() {
  const w = COLUMNS * CELL, h = ROWS * CELL, data = new Uint8Array(w * h * 4);
  for (const [name, cells] of Object.entries(CELLS)) cells.forEach((cell, n) => {
    const x0 = (cell % COLUMNS) * CELL, y0 = floor(cell / COLUMNS) * CELL;
    for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) {
      const x = (i + 0.5) / CELL * 2.08 - 1.04, y = (j + 0.5) / CELL * 2.08 - 1.04;
      const [light, alpha] = DRAW[name](x, y, n), o = ((y0 + j) * w + x0 + i) * 4;
      const rim = min(i, j, CELL - 1 - i, CELL - 1 - j) < 2 ? 0 : 1; // neighbours must not bleed in
      data[o] = data[o + 1] = data[o + 2] = max(0, min(1, light / 1.8)) * 255;
      data[o + 3] = max(0, min(1, alpha)) * rim * 255;
    }
  });
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
