// Pictures for the weapons, both made at start: tiling surfaces (one texture with a layer per material) and a sheet with prints and stickers.
import * as THREE from 'three';

// ---- surfaces ----------------------------------------------------------------------------------------------------------
const N = 256, SEED = { v: 1 };
const rnd = () => { SEED.v = (Math.imul(SEED.v, 1664525) + 1013904223) >>> 0; return SEED.v / 4294967296; };
/** Smooth noise that repeats; fx, fy = how many bumps fit across. */
function noise(fx, fy) {
  const grid = Float32Array.from({ length: fx * fy }, rnd), out = new Float32Array(N * N), xi = new Uint16Array(N), xj = new Uint16Array(N), xt = new Float32Array(N);
  for (let x = 0; x < N; x++) { const u = (x / N) * fx, i = u | 0, t = u - i; xi[x] = i; xj[x] = (i + 1) % fx; xt[x] = t * t * (3 - 2 * t); }
  for (let y = 0; y < N; y++) {
    const v = (y / N) * fy, j = v | 0, t = v - j, w = t * t * (3 - 2 * t), a = j * fx, b = ((j + 1) % fy) * fx;
    for (let x = 0, o = y * N; x < N; x++) { const i = xi[x], k = xj[x], s = xt[x], p = grid[a + i] + (grid[a + k] - grid[a + i]) * s, q = grid[b + i] + (grid[b + k] - grid[b + i]) * s; out[o + x] = p + (q - p) * w; }
  }
  return out;
}
/** Thin scratches: angle around `along` (0 = across the picture), added to `into`. */
function scratch(into, count, length, spread, along, depth) {
  for (let i = 0; i < count; i++) {
    let x = rnd() * N, y = rnd() * N; const a = along + (rnd() - 0.5) * spread, dx = Math.cos(a), dy = Math.sin(a), l = length * (0.3 + rnd()), d = depth * (0.4 + rnd() * 0.6);
    for (let k = 0; k < l; k++) { const o = (y & 255) * N + (x & 255), f = d * Math.sin((k / l) * Math.PI); if (into[o] < f) into[o] = f; x += dx; y += dy; }
  }
}
const mix = (list) => { const out = new Float32Array(N * N); for (const [k, a] of list) for (let i = 0; i < out.length; i++) out[i] += a[i] * k; return out; };

/** Layers: 0 brushed metal, 1 blued metal, 2 polymer, 3 wood, 4 leather, 5 chequering, 6 tape and cloth, 7 stains and wear. Each gives [brightness, roughness, height, strength of the relief]. */
const LAYERS = [
  () => { const fine = noise(8, 256), mid = noise(5, 96), blot = noise(6, 6), s = new Float32Array(N * N); scratch(s, 60, 90, 0.25, 0, 1); scratch(s, 25, 50, 6, 0, 0.7); return [mix([[0.5, fine], [0.35, mid], [0.3, s], [0.12, blot]]), mix([[0.55, fine], [0.4, blot], [0.3, s]]), mix([[0.6, fine], [0.3, mid], [-0.7, s]]), 0.5]; },
  () => { const fine = noise(128, 128), blot = noise(9, 9), cloud = noise(4, 4), s = new Float32Array(N * N); scratch(s, 34, 70, 1.2, 0.2, 1); scratch(s, 40, 22, 6, 0, 0.8); return [mix([[0.22, fine], [0.3, blot], [0.2, cloud], [0.9, s]]), mix([[0.3, fine], [0.45, blot], [0.35, cloud], [-0.35, s]]), mix([[0.4, fine], [-0.6, s]]), 0.5]; },
  () => { const a = noise(64, 64), b = noise(110, 110), blot = noise(5, 5); const h = mix([[0.6, a], [0.5, b]]); for (let i = 0; i < h.length; i++) h[i] = Math.max(0.42, h[i]); return [mix([[0.5, h], [0.4, blot]]), mix([[0.5, blot], [0.4, b]]), h, 0.9]; },
  () => { const warp = noise(3, 5), warp2 = noise(7, 9), pore = noise(20, 230), fine = noise(10, 128), fig = noise(9, 4), ring = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = y * N + x, r = Math.sin((y / N) * Math.PI * 14 + warp[o] * 9 + warp2[o] * 2.4); ring[o] = 0.5 + 0.5 * r * Math.abs(r) ** 0.4; } const p = pore.map((v) => (v > 0.7 ? (v - 0.7) * 3.3 : 0)); return [mix([[0.42, ring], [0.32, fine], [0.26, fig], [-0.75, p]]), mix([[0.35, ring], [0.7, p], [0.3, fine]]), mix([[-0.9, p], [0.12, fine]]), 0.6]; },
  () => { const cells = new Float32Array(N * N), blot = noise(5, 5), fine = noise(90, 90), q = 20, px = Array.from({ length: q * q }, () => [rnd(), rnd()]); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = (x / N) * q, v = (y / N) * q, i = u | 0, j = v | 0; let d1 = 9, d2 = 9; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const c = px[((j + b + q) % q) * q + (i + a + q) % q], dx = i + a + c[0] - u, dy = j + b + c[1] - v, d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } cells[y * N + x] = Math.min(1, (Math.sqrt(d2) - Math.sqrt(d1)) * 2.6); } return [mix([[0.45, cells], [0.4, blot], [0.1, fine]]), mix([[-0.4, cells], [0.4, blot], [0.6, fine]]), cells, 1.1]; },
  () => { const h = new Float32Array(N * N), blot = noise(6, 6); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = Math.abs(((x + y) / 16) % 1 - 0.5) * 2, b = Math.abs(((x - y + N) / 16) % 1 - 0.5) * 2; h[y * N + x] = Math.min(1, Math.min(a, b) * 1.6); } return [mix([[0.75, h], [0.2, blot]]), mix([[-0.3, h], [0.4, blot], [0.4, h.map(() => 1)]]), h, 1.5]; },
  () => { const h = new Float32Array(N * N), blot = noise(6, 6), fuzz = noise(120, 120); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = 0.5 + 0.5 * Math.sin((x / N) * Math.PI * 64) * Math.sin((y / N) * Math.PI * 64); return [mix([[0.35, h], [0.35, blot], [0.25, fuzz]]), mix([[0.5, blot], [0.4, fuzz]]), mix([[0.7, h], [0.4, fuzz]]), 0.9]; },
  () => { const a = noise(7, 7), b = noise(23, 23), c = noise(70, 70), g = mix([[0.4, a], [0.38, b], [0.22, c]]), u = noise(9, 9), v = noise(9, 9), u2 = noise(31, 31), v2 = noise(31, 31), w = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = y * N + x; w[o] = g[((y + v[o] * 46 + v2[o] * 13) & 255) * N + ((x + u[o] * 46 + u2[o] * 13) & 255)]; } for (let k = 0; k < 2; k++) for (const d of [1, N]) { const o = w.slice(); for (let i = 0; i < N * N; i++) w[i] = (o[(i + N * N - d) % (N * N)] + 2 * o[i] + o[(i + d) % (N * N)]) / 4; } return [w, c, b, 0]; }, // pulled about, so that no grid shows
];

let surfaceMap = null;
export function surfaceTexture() {
  if (surfaceMap) return surfaceMap;
  const data = new Uint8Array(N * N * 4 * LAYERS.length), byte = (v) => (v < 0 ? 0 : v > 1 ? 255 : v * 255);
  LAYERS.forEach((make, l) => {
    const [tone, rough, height, strength] = make();
    let st = 0, sr = 0; for (let i = 0; i < tone.length; i++) { st += tone[i]; sr += rough[i]; } st = 0.5 - st / tone.length; sr = 0.5 - sr / tone.length;
    for (let y = 0, o = l * N * N * 4; y < N; y++) for (let x = 0; x < N; x++, o += 4) {
      const i = y * N + x, r = y * N + ((x + 1) & 255), d = ((y + 1) & 255) * N + x;
      data[o] = byte(tone[i] + st); data[o + 1] = byte(rough[i] + sr); data[o + 2] = byte(0.5 + (height[r] - height[i]) * strength); data[o + 3] = byte(0.5 + (height[d] - height[i]) * strength);
    }
  });
  surfaceMap = new THREE.DataArrayTexture(data, N, N, LAYERS.length);
  surfaceMap.wrapS = surfaceMap.wrapT = THREE.RepeatWrapping; surfaceMap.minFilter = THREE.LinearMipmapLinearFilter; surfaceMap.magFilter = THREE.LinearFilter;
  surfaceMap.generateMipmaps = true; surfaceMap.anisotropy = 4; surfaceMap.needsUpdate = true;
  return surfaceMap;
}

// ---- prints and stickers -------------------------------------------------------------------------------------------------
const GRID = 51, PX = 20; // 51 x 51 cells of 20 px: the corners are whole steps of a byte
const text = (label, style = '900') => (g, w, h) => { g.fillStyle = '#fff'; let size = h * 0.86; g.font = `${style} ${size}px Impact, "Arial Narrow", Arial, sans-serif`; const m = g.measureText(label).width; if (m > w - 6) { size *= (w - 6) / m; g.font = `${style} ${size}px Impact, "Arial Narrow", Arial, sans-serif`; } g.fillText(label, w / 2, h / 2 + size * 0.04); };
const lines = (bg, fg, rows, round = 8, frame = fg) => (g, w, h) => {
  g.fillStyle = bg; g.beginPath(); g.roundRect(1, 1, w - 2, h - 2, round); g.fill(); g.strokeStyle = frame; g.lineWidth = 3; g.beginPath(); g.roundRect(6, 6, w - 12, h - 12, round * 0.7); g.stroke();
  rows.forEach((row, i) => { const s = (h - 18) / rows.length; g.fillStyle = fg; let z = s * 0.86; g.font = `900 ${z}px Impact, "Arial Narrow", Arial, sans-serif`; const m = g.measureText(row).width; if (m > w - 24) { z *= (w - 24) / m; g.font = `900 ${z}px Impact, "Arial Narrow", Arial, sans-serif`; } g.fillText(row, w / 2, 9 + s * (i + 0.53)); });
};
const disc = (bg, ring, draw) => (g, w, h) => { const r = w / 2; g.fillStyle = bg; g.beginPath(); g.arc(r, r, r - 1, 0, 7); g.fill(); g.strokeStyle = ring; g.lineWidth = r * 0.12; g.beginPath(); g.arc(r, r, r * 0.86, 0, 7); g.stroke(); draw(g, w, h, r); };
const duck = (g, x, y, s, body = '#fff', bill = body) => { g.fillStyle = body; g.beginPath(); g.ellipse(x + s * 0.12, y + s * 0.26, s * 0.52, s * 0.3, -0.1, 0, 7); g.fill(); g.beginPath(); g.arc(x - s * 0.26, y - s * 0.2, s * 0.25, 0, 7); g.fill(); g.beginPath(); g.moveTo(x + s * 0.5, y + s * 0.2); g.lineTo(x + s * 0.82, y - s * 0.08); g.lineTo(x + s * 0.6, y + s * 0.36); g.fill(); g.fillStyle = bill; g.beginPath(); g.moveTo(x - s * 0.46, y - s * 0.26); g.lineTo(x - s * 0.84, y - s * 0.14); g.lineTo(x - s * 0.46, y - s * 0.06); g.fill(); };
const scroll = (g, w, h) => { g.strokeStyle = '#fff'; g.lineCap = 'round'; for (let k = 0; k < 7; k++) { const cx = w * (0.1 + k * 0.135), cy = h * (0.5 + (k % 2 ? 0.16 : -0.16)), d = k % 2 ? -1 : 1; g.lineWidth = 3.2; g.beginPath(); for (let i = 0; i <= 34; i++) { const a = i * 0.27, r = h * 0.32 * (1 - i / 36), x = cx + Math.cos(a * d) * r, y = cy + Math.sin(a * d) * r; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); g.lineWidth = 2; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(cx + h * 0.3 * Math.cos(i * 1.5 + 0.6), cy + h * 0.3 * Math.sin(i * 1.5 + 0.6), h * 0.1, h * 0.04, i * 1.5 + 0.9, 0, 7); g.stroke(); } } g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6); };
const tally = (n) => (g, w, h) => { g.strokeStyle = '#fff'; g.lineCap = 'round'; for (let i = 0; i < n; i++) { const five = i % 5 === 4, set = Math.floor(i / 5), x = 10 + set * 74 + (i % 5) * 14; g.lineWidth = 5; g.beginPath(); if (five) { g.moveTo(x - 62, h * 0.7); g.lineTo(x - 2, h * 0.26); } else { g.moveTo(x + (i * 7 % 3), h * 0.14); g.lineTo(x - (i * 5 % 4), h * 0.86); } g.stroke(); } };
const gauge = (g, w, h) => { const r = w / 2; g.fillStyle = '#f4efe0'; g.beginPath(); g.arc(r, r, r - 1, 0, 7); g.fill(); g.strokeStyle = '#d23a2a'; g.lineWidth = r * 0.16; g.beginPath(); g.arc(r, r, r * 0.72, -0.5, 0.75); g.stroke(); g.strokeStyle = '#3f9a47'; g.beginPath(); g.arc(r, r, r * 0.72, -2.6, -0.5); g.stroke(); g.strokeStyle = '#222'; g.lineWidth = 3; for (let i = 0; i < 11; i++) { const a = 2.4 + i * 0.47; g.beginPath(); g.moveTo(r + Math.cos(a) * r * 0.6, r + Math.sin(a) * r * 0.6); g.lineTo(r + Math.cos(a) * r * 0.86, r + Math.sin(a) * r * 0.86); g.stroke(); } g.strokeStyle = '#c1261a'; g.lineWidth = 5; g.beginPath(); g.moveTo(r - 10, r + 14); g.lineTo(r + r * 0.42, r - r * 0.5); g.stroke(); g.fillStyle = '#222'; g.beginPath(); g.arc(r, r, 7, 0, 7); g.fill(); };
const reticle = (g, w) => { const r = w / 2; g.strokeStyle = '#fff'; g.lineWidth = r * 0.07; g.beginPath(); g.arc(r, r, r * 0.92, 0, 7); g.stroke(); g.lineWidth = r * 0.035; g.beginPath(); g.moveTo(r, 0); g.lineTo(r, w); g.moveTo(0, r); g.lineTo(w, r); g.stroke(); g.lineWidth = r * 0.1; for (const [x, y] of [[1, 0], [-1, 0], [0, 1]]) { g.beginPath(); g.moveTo(r + x * r * 0.9, r + y * r * 0.9); g.lineTo(r + x * r * 0.45, r + y * r * 0.45); g.stroke(); } g.lineWidth = r * 0.03; for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(r - r * 0.07, r + i * r * 0.1); g.lineTo(r + r * 0.07, r + i * r * 0.1); g.stroke(); } };

/** name: [width, height, drawing, 1 = sticker with its own colours (0 = print in any colour)] */
const SHEET = {
  pistol: [11, 2, text('KAČENKA 9')], deagle: [14, 2, text('POUŠTNÍ KVÁKAL .50')], smg: [10, 2, text('HADICE 90')], pump: [11, 2, text('PUMPIČKA 8')], ak: [10, 2, text('VODKA 47')], m4: [12, 2, text('TICHOŠLÁPEK')],
  burst: [10, 2, text('TROJKVÁK')], minigun: [10, 2, text('ROTAČÁK')], railgun: [12, 2, text('BLESKOVOD')], ducknade: [12, 2, text('KACHNOMET')], uzi: [12, 2, text('MLÁTIČKA 10')], awp: [12, 2, text('SLONOBIJKA')],
  tommy: [12, 2, text('MAFIÁN 1928', 'italic 900')], lever: [10, 2, text('KOVBOJKA')], flamer: [8, 2, text('ROŽNIČ')], netgun: [9, 2, text('SÍŤOMET')], autopistol: [13, 2, text('KLOVÁK AUTO')], autoshot: [14, 2, text('SEKÁČEK NA ZELÍ')], lmg: [13, 2, text('PAN KULOMET')],
  revolver: [7, 2, text('ŠERIF')], dmr: [14, 2, text('KRÁTKOZRAKÝ OSTROSTŘELEC')], harpoon: [10, 2, text('NA VELRYBY')], double: [12, 2, text('DĚDA & SYN 1911')], hunting: [13, 2, text('LESNÍ ZÁVOD č. 7')],
  nailgun: [12, 2, text('HŘEBÍK EXPRES')], safety: [12, 2, text('SPÍ • KVÁKÁ • ŘVE')], serial: [10, 2, text('č. 000042')], away: [18, 2, text('TÍMTO KONCEM OD SEBE  ►')], bites: [14, 2, text('NEOTVÍRAT, KOUŠE')], volts: [14, 2, text('POZOR 14 000 000 V')], food: [14, 2, text('POUZE NA BUŘTY')], sorry: [12, 2, text('PROMIŇ, BAMBI')],
  tally: [11, 2, tally(13)], tally2: [8, 2, tally(8)], scroll: [16, 5, scroll], reticle: [6, 6, reticle],
  duckprint: [5, 5, (g, w, h) => duck(g, w * 0.5, h * 0.5, w * 0.55)],
  star: [5, 5, (g, w) => { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? w * 0.2 : w * 0.48; g.lineTo(w / 2 + Math.cos(a) * r, w / 2 + Math.sin(a) * r); } g.fill(); }],
  deer: [7, 6, (g, w, h) => { g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.ellipse(w * 0.5, h * 0.72, w * 0.09, h * 0.2, 0, 0, 7); g.fill(); for (const s of [-1, 1]) { g.beginPath(); g.ellipse(w * (0.5 + s * 0.13), h * 0.57, w * 0.07, h * 0.04, s * -0.4, 0, 7); g.fill(); g.beginPath(); g.moveTo(w * (0.5 + s * 0.05), h * 0.52); g.quadraticCurveTo(w * (0.5 + s * 0.4), h * 0.45, w * (0.5 + s * 0.36), h * 0.08); g.moveTo(w * (0.5 + s * 0.2), h * 0.44); g.lineTo(w * (0.5 + s * 0.16), h * 0.14); g.moveTo(w * (0.5 + s * 0.33), h * 0.32); g.lineTo(w * (0.5 + s * 0.46), h * 0.2); g.stroke(); } }],
  hazard: [16, 2, (g, w, h) => { g.fillStyle = '#f2c21b'; g.fillRect(0, 0, w, h); g.fillStyle = '#17181a'; for (let x = -h; x < w + h; x += h * 1.2) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h * 0.6, h); g.lineTo(x + h * 1.6, 0); g.lineTo(x + h, 0); g.fill(); } }, 1],
  bio: [7, 7, disc('#3f9c46', '#fff', (g, w, h, r) => { g.fillStyle = '#fff'; g.font = `900 ${r * 0.72}px Impact, Arial, sans-serif`; g.fillText('BIO', r, r * 0.85); g.font = `900 ${r * 0.36}px Impact, Arial, sans-serif`; g.fillText('100 %', r, r * 1.38); }), 1],
  goose: [7, 7, disc('#f4c51e', '#1b1b1d', (g, w, h, r) => { duck(g, r, r * 0.92, r * 0.85, '#1b1b1d'); g.fillStyle = '#1b1b1d'; g.font = `900 ${r * 0.3}px Impact, Arial, sans-serif`; g.fillText('POZOR', r, r * 1.62); }), 1],
  smile: [6, 6, disc('#ffd23d', '#e0a51c', (g, w, h, r) => { g.fillStyle = '#26210f'; g.beginPath(); g.arc(r * 0.66, r * 0.75, r * 0.13, 0, 7); g.arc(r * 1.34, r * 0.75, r * 0.13, 0, 7); g.fill(); g.strokeStyle = '#26210f'; g.lineWidth = r * 0.12; g.beginPath(); g.arc(r, r * 1.0, r * 0.5, 0.3, 2.84); g.stroke(); }), 1],
  gauge: [6, 6, gauge, 1],
  feed: [13, 5, lines('#c8352b', '#fff6e0', ['NEKRMIT', 'LOVCE']), 1], love: [14, 5, lines('#f3ead2', '#28517e', ['MILUJU ZVÍŘATA', '(S KNEDLÍKEM)']), 1], sale: [10, 5, lines('#ffd21f', '#c1261a', ['SLEVA', '−50 %']), 1], granny: [13, 4, lines('#e9e2f4', '#7a3f8f', ['POZDRAV OD BABI'], 14), 1],
  vodka: [9, 7, lines('#f5f1e6', '#b3211c', ['VODKA', '47 %', 'na zuby'], 3), 1], tnt: [10, 5, lines('#f3ead2', '#b3211c', ['TNT', 'hračka 3+'], 3), 1], cabbage: [11, 5, lines('#eef3d6', '#37772f', ['ZELÍ 1. JAKOST'], 5), 1], bang: [10, 5, lines('#17181a', '#ffd21f', ['BUM!'], 5), 1], warranty: [13, 4, lines('#d9dde0', '#26292d', ['ZÁRUKA: DO VÝSTŘELU'], 3), 1], school: [12, 5, lines('#fbfbf5', '#2b62b5', ['3.B  PEPÍK'], 10, '#d23a2a'), 1],
};
/** name: [column, row, width, height, sticker] in cells, packed in rows. */
export const DECALS = {};
{
  let x = 0, y = 0, tall = 0;
  for (const [name, [w, h, , sticker]] of Object.entries(SHEET).sort((a, b) => a[1][1] - b[1][1])) {
    if (x + w > GRID) { x = 0; y += tall; tall = 0; }
    DECALS[name] = [x, y, w, h, !!sticker]; x += w; tall = Math.max(tall, h);
  }
  if (y + tall > GRID) throw new Error('decals do not fit');
}

let decalMap = null;
export function decalTexture() {
  if (decalMap) return decalMap;
  if (typeof document === 'undefined') return (decalMap = new THREE.Texture());
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = GRID * PX;
  const g = canvas.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [name, [c, r]] of Object.entries(DECALS)) {
    const [w, h, draw] = SHEET[name];
    g.save(); g.translate(c * PX, r * PX); g.beginPath(); g.rect(0, 0, w * PX, h * PX); g.clip(); draw(g, w * PX, h * PX); g.restore();
  }
  decalMap = new THREE.CanvasTexture(canvas); decalMap.colorSpace = THREE.SRGBColorSpace; decalMap.anisotropy = 8;
  return decalMap;
}
