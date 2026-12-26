// Ground floors of ordinary houses: shop windows, doors with steps, relief arcades, awnings, shutters, flower boxes, lamps, house numbers and signs.
// Only pictures: nothing here collides. Below 2.1 m nothing sticks out further than 0.3 m, which is less than a player keeps from a wall.
import { rng } from '../../../shared/rng.js';
import { lin, mix, shade } from './mesh.js';

const PI = Math.PI, SNOW = 0xf4f8ff, IRON = 0x39404a, CREAM = 0xf6eeda;
const FRONT = [0xa8483c, 0x3f8070, 0x43679c, 0x96683c, 0x7a4c80, 0x568048, 0xb57a30, 0x687080];
/** What suits a sign that hangs there already. */
const MATCH = [[/PEKA|CUKR|KAVÁR/, 'bread'], [/KNIH|NOVIN|ŠKOL|PAPÍR/, 'books'], [/ŘEZN|RYB|UZEN/, 'meat'], [/KVĚT|ZELEN|ZAHRAD/, 'plants'], [/HODIN|HRAČ|DÁR/, 'toys'], [/LÉK|HOSP|PIV|VIN|BAR|DROG/, 'bottles'], [/KLOB|BOT|OD[ĚE]V/, 'hats'], [/SÝR|POTRAV/, 'cheese'], [/ŽELEZ|OPRAV|DÍL/, 'tools']];
/** Name over the door, what lies in the window. */
const SHOPS = [
  ['PEKÁRNA U SPÁLENÉ KŮRKY', 'bread'], ['KLOBOUKY PRO KACHNY', 'hats'], ['ZÁMEČNICTVÍ – JSME ZAMČENÍ', 'tools'], ['ANTIKVARIÁT U ZTRACENÉ STRÁNKY', 'books'],
  ['VČEREJŠÍ NOVINY', 'books'], ['OPRAVNA DEŠTNÍKŮ. V DEŠTI ZAVŘENO', 'hats'], ['VINOTÉKA U POSLEDNÍ KAPKY', 'bottles'], ['SÝRY A DÍRY', 'cheese'],
  ['HRAČKY PRO DOSPĚLÉ TÁTY', 'toys'], ['PUNČ A JINÉ LÉKY', 'bottles'], ['KRÁM SE VŠÍM, CO NEMÁME', 'toys'], ['KADEŘNICTVÍ U PLEŠATÉHO', 'bottles'],
  ['ŽELEZÁŘSTVÍ U REZAVÉHO HŘEBU', 'tools'], ['CUKRÁRNA DIETA', 'bread'], ['MASO BEZ OTÁZEK', 'meat'], ['ZÁSTAVÁRNA U TŘÍ BROKŮ', 'tools'],
  ['BOTY LEVÉ. PRAVÉ VEDLE', 'hats'], ['KVĚTINY PRO ŽENU LOVCE', 'plants'], ['RYBÁRNA U KAPRA HUGA', 'meat'], ['CESTOVKA NIKAM', 'books'],
  ['ČAJOVNA U MLČÍCÍHO SOMA', 'bottles'], ['OPTIKA: TREFÍTE K NÁM?', 'toys'], ['ZELENINA, KTERÁ NEUTÍKÁ', 'plants'], ['HODINY SE ZPOŽDĚNÍM', 'toys'],
];
/** Small plates beside doors. */
const PLATES = [
  'ZVONEK NEFUNGUJE, KVÁKEJTE', 'POZOR, HODNÝ PES', 'PODOMNÍ LOVCI NE', 'KLÍČ JE POD ROHOŽKOU. NENÍ', 'BABIČKA MÁ BROKOVNICI', 'KACHNY VCHODEM ZE DVORA', 'HLEDÁ SE KOCOUR. NALEZEN MEDVĚD',
  'DVEŘE ZAVÍREJTE, I ZEVNITŘ', 'TICHO, SPÍ TU KANEC', 'NEPARKOVAT. ANI KACHNOMOBIL', 'ZDE BYDLEL NĚKDO SLAVNÝ, ASI', 'POŠTU DÁVEJTE KACHNĚ', 'PRONÁJEM POKOJŮ I NOR', 'VÝTAH NENÍ, ALE JEZDÍ',
];
const SIDES = [[0, -1], [-1, 0], [0, 1], [1, 0]]; // by quarter turns: the way out of the wall, local -z
const BUSY = new Set(['door', 'gate', 'shopfront', 'shopfront2', 'shopkit', 'shopfit', 'hole', 'stall', 'stairs', 'banner', 'dumpster', 'busStop', 'opening', 'window2']);

/** Which sides of which houses get what. signs = what signAtlas has to write, in the order in which `drawFronts` asks for it. */
export function planFronts(map) {
  const list = [], signs = [], done = new Set(), city = map.id === 'city';
  let n = 0;
  const say = (text, w, h, bg, fg) => signs.push({ text, w, h, bg, fg }) - 1;
  const hex = (c) => '#' + c.toString(16).padStart(6, '0');
  const halls = map.shops ?? [];
  for (const p of map.props) {
    if (p.type === 'opening' && p.kind === 'door') { p.number = say(String(1 + (Math.round(Math.abs(p.x * 7 + p.z * 13)) % 98)), 0.4, 0.28, '#1f3f77', '#ffffff'); if ((n++) % 2) p.plate = say(PLATES[(n >> 1) % PLATES.length], 0.95, 0.34, '#f2ead2', '#3a2a1c'); continue; }
    if (p.type !== 'box' || !p.trim || p.far || p.mat !== 'house' && p.mat !== 'plaster' || p.sy < 2.5 || p.y > map.heightAt(p.x, p.z) + 1.3) continue;
    if (p.mat === 'plaster' && halls.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 18)) continue;
    const R = 7, X0 = p.x - p.sx / 2, X1 = p.x + p.sx / 2, Z0 = p.z - p.sz / 2, Z1 = p.z + p.sz / 2;
    const near = map.colliders.filter((c) => (c.min ? c.min[0] < X1 + R && c.max[0] > X0 - R && c.min[2] < Z1 + R && c.max[2] > Z0 - R : Math.abs(c.x - p.x) < p.sx / 2 + R && Math.abs(c.z - p.z) < p.sz / 2 + R));
    const props = map.props.filter((q) => (q.type === 'sign' || BUSY.has(q.type) || q.type.startsWith('lm_')) && q.x > X0 - 1.2 && q.x < X1 + 1.2 && q.z > Z0 - 1.2 && q.z < Z1 + 1.2);
    for (let q = 0; q < 4; q++) {
      const [nx, nz] = SIDES[q], L = nx ? p.sz : p.sx, D = (nx ? p.sx : p.sz) / 2;
      if (L < 3.6) continue;
      const cx = p.x + nx * D, cz = p.z + nz * D, ax = -nz, az = nx; // (ax, az) = local +x
      const at = (x, o) => [cx + ax * x + nx * o, cz + az * x + nz * o];
      const solid = (x0, x1, o0, o1, y0, y1) => { const a = at(x0, o0), b = at(x1, o1), bx0 = Math.min(a[0], b[0]), bx1 = Math.max(a[0], b[0]), bz0 = Math.min(a[1], b[1]), bz1 = Math.max(a[1], b[1]); return near.some((c) => (c.min ? c.min[0] < bx1 && c.max[0] > bx0 && c.min[2] < bz1 && c.max[2] > bz0 && c.min[1] < y1 && c.max[1] > y0 : c.x - c.r < bx1 && c.x + c.r > bx0 && c.z - c.r < bz1 && c.z + c.r > bz0 && c.y0 < y1 && c.y1 > y0)); };
      const bays = Math.max(1, Math.round(L / 3)), w = L / bays, side = { p, q, x: cx, y: p.y, z: cz, L, w, bays: [], c: FRONT[n % FRONT.length] };
      let sign = null;
      const taken = [];
      for (const o of props) { const dx = o.x - cx, dz = o.z - cz, out = dx * nx + dz * nz, along = dx * ax + dz * az; if (out < -0.4 || out > 1.1 || Math.abs(along) > L / 2 + 0.3) continue; if (o.type === 'sign' && o.y - o.h / 2 > p.y + 2.35) sign = o.text; else taken.push([along, (o.w ?? 2.2) / 2]); }
      for (let i = 0; i < bays; i++) {
        const x = L / 2 - (i + 0.5) * w, [gx, gz] = at(x, 0.5), g = map.heightAt(gx, gz) - p.y;
        const free = g < 0.6 && !solid(x - w / 2 + 0.2, x + w / 2 - 0.2, 0.04, 0.4, p.y + Math.max(0.25, g + 0.25), p.y + 2.35) && taken.every(([a, h]) => Math.abs(a - x) > h + w * 0.42);
        const door = p.mat === 'house' ? ((p.seed || 0) + i) % 4 === 1 : i === bays >> 1;
        if (free && !(door && g < -1)) side.bays.push({ x, g, door, shade: !solid(x - w / 2 + 0.2, x + w / 2 - 0.2, 0.04, 0.95, p.y + 2.3, p.y + 3) });
      }
      if (!side.bays.length) continue;
      const open = [-0.3, 0, 0.3].filter((f) => !solid(f * L - 0.4, f * L + 0.4, 0.5, 6, p.y + 0.6, p.y + 2)).length, hasDoor = side.bays.some((b) => b.door);
      side.sign = sign !== null;
      side.style = open >= 2 && (sign !== null || hasDoor || L >= 8) ? (!sign && city && n % 4 === 3 && p.sy > 4 ? 'arcade' : sign || n % 3 !== 2 ? 'shop' : 'home') : 'home';
      const shop = SHOPS[(n * 7) % SHOPS.length]; side.goods = sign ? MATCH.find(([re]) => re.test(sign))?.[1] ?? 'toys' : shop[1];
      const all = side.bays.length === bays;
      if (side.style === 'shop' && !sign && all) { const sw = Math.min(L - 0.8, 5.6); side.title = say(shop[0], sw, 0.5, hex(side.c), '#ffe9b0'); side.titleW = sw; }
      for (const b of side.bays) if (b.door) { b.number = say(String(1 + (Math.round(Math.abs(cx * 7 + cz * 13)) % 98)), 0.4, 0.28, '#1f3f77', '#ffffff'); if (side.style !== 'shop' || n % 2) b.plate = say(PLATES[n % PLATES.length], 0.95, 0.34, '#f2ead2', '#3a2a1c'); }
      side.i = n++; done.add(p); list.push(side);
    }
  }
  return { list, signs, houses: done };
}

const face = (m, mat, x, y, z, w, h, c, uv) => m.poly(mat, [[x + w / 2, y, z], [x - w / 2, y, z], [x - w / 2, y + h, z], [x + w / 2, y + h, z]], uv || [[0, 0], [w / 2, 0], [w / 2, h / 2], [0, h / 2]], lin(c));
const text = (m, rect, x, y, z, w, h) => { const [u0, v0, u1, v1] = rect; m.box('plain', x, y - h / 2 - 0.03, z + 0.02, w + 0.06, h + 0.06, 0.05, IRON, { bottom: true }); face(m, 'sign', x, y - h / 2, z - 0.012, w, h, 0xffffff, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]); };
const both = (m, P, c, under = 0.68) => { m.poly('cloth', P, null, lin(c)); m.poly('cloth', [...P].reverse(), null, shade(c, under)); };

function awning(m, x, w, y, out, c, snow, r) {
  const n = Math.max(3, Math.round(w / 0.42)), y1 = y - 0.34;
  for (let k = 0; k < n; k++) {
    const x0 = x - w / 2 + (k * w) / n, x1 = x0 + w / n, xm = (x0 + x1) / 2, col = k % 2 ? CREAM : c;
    both(m, [[x1, y1, -out], [x0, y1, -out], [x0, y, -0.05], [x1, y, -0.05]], col);
    both(m, [[x1, y1, -out], [x1 - 0.02, y1 - 0.1, -out - 0.01], [xm, y1 - 0.17, -out - 0.01], [x0 + 0.02, y1 - 0.1, -out - 0.01]].concat([[x0, y1, -out]]).slice(0, 5).reverse(), shade(col, 0.92));
    if (snow && r() < 0.7) m.box('plain', xm, y - 0.12, -0.28, x1 - x0 + 0.01, 0.09, 0.4, SNOW);
  }
  for (const s of [-1, 1]) m.tube('plain', [x + s * w / 2, y - 0.5, -0.05], [x + s * w / 2, y1, -out + 0.03], 0.018, 0.018, 4, IRON, { caps: false });
}
/** Lamp on a bent arm. */
function lamp(m, x, y, c = IRON) {
  m.box('plain', x, y - 0.1, -0.03, 0.1, 0.2, 0.05, IRON); m.tube('plain', [x, y, -0.04], [x, y + 0.12, -0.24], 0.016, 0.016, 4, IRON, { caps: false });
  m.tube('plain', [x, y - 0.02, -0.26], [x, y + 0.12, -0.25], 0.13, 0.03, 8, c, { caps: false }); m.ball('glow', x, y - 0.03, -0.26, 0.065, 0xffdf9a, 1, 6);
}
function goods(m, kind, x, y, w, r) {
  const n = Math.floor(w / 0.24);
  for (let k = 0; k < n; k++) {
    const gx = x - w / 2 + (k + 0.5) * (w / n), z = -0.13 - r() * 0.03; if (r() < 0.12) continue;
    if (kind === 'bread') { if (k % 3) m.ball('plain', gx, y + 0.07, z, 0.1, [0xc9863c, 0xb06a2a, 0xe0b06a][k % 3], 0.7, 6); else { m.cyl('plain', gx, y, z, 0.1, 0.1, 0xf3d9c8, 8); m.ball('plain', gx, y + 0.13, z, 0.045, 0xc8322e, 1, 5); } }
    else if (kind === 'books') m.box('plain', gx, y, z, 0.05 + r() * 0.12, 0.2 + r() * 0.14, 0.15, [0x9a2f2a, 0x2f5a8a, 0x3f7a4a, 0xd9b45a, 0x5a3a6a][Math.floor(r() * 5)]);
    else if (kind === 'bottles') { const c = [0x2f6a3a, 0x7a2430, 0xb8863a, 0x39607a][Math.floor(r() * 4)]; m.cyl('plain', gx, y, z, 0.045, 0.2, c, 6); m.cyl('plain', gx, y + 0.2, z, 0.018, 0.09, c, 5); }
    else if (kind === 'cheese') m.cyl('plain', gx, y, z, 0.11, 0.09 + r() * 0.1, [0xf0c23a, 0xe8a92a, 0xf4e2a0][k % 3], 8);
    else if (kind === 'hats') { const c = [0x3a3a44, 0x7a2f3a, 0x2f5a4a, 0xb58a4a][Math.floor(r() * 4)]; m.cyl('plain', gx, y + 0.08, z, 0.11, 0.015, c, 9); m.cyl('plain', gx, y + 0.09, z, 0.065, 0.12, c, 8); m.cyl('plain', gx, y, z, 0.02, 0.08, 0x8a6a44, 5); }
    else if (kind === 'tools') { m.box('metal', gx, y, z, 0.12, 0.1 + r() * 0.16, 0.12, [0x8a929c, 0xb3322a, 0xd9a02a][Math.floor(r() * 3)]); if (k % 2) m.cyl('metal', gx, y + 0.18, z, 0.012, 0.22, 0xb9c0c8, 4); }
    else if (kind === 'meat') { m.tube('plain', [gx, y + 0.52, z], [gx, y + 0.24, z], 0.035, 0.05, 6, [0xa8402f, 0x8a2f28, 0xc8685a][k % 3]); if (k % 2) m.ball('plain', gx, y + 0.06, z, 0.09, 0xb84a3c, 0.7, 6); }
    else if (kind === 'plants') { m.cyl('plain', gx, y, z, 0.055, 0.11, 0xb5623c, 6, 0.075); m.ball('moss', gx, y + 0.17, z, 0.09, 0x5e8a3a, 1, 5); m.ball('plain', gx + 0.03, y + 0.25, z - 0.03, 0.045, [0xd9488a, 0xf2c83a, 0xd8442e, 0xf4f0ff][k % 4], 1, 4); }
    else { const c = [0xf6c92e, 0xd8442e, 0x3a6fa8, 0x4f9a5a][k % 4]; if (k % 2) { m.ball('plain', gx, y + 0.07, z, 0.075, c, 0.85, 6); m.ball('plain', gx, y + 0.17, z - 0.02, 0.045, c, 1, 6); } else m.box('plain', gx, y, z, 0.13, 0.13, 0.12, c); }
  }
}
function flowers(m, x, y, w, c, snow, r) {
  m.box('wood', x, y, -0.15, w, 0.16, 0.2, c, { bottom: true });
  const n = Math.round(w / 0.17);
  for (let k = 0; k < n; k++) { const gx = x - w / 2 + (k + 0.5) * (w / n); m.ball(snow && k % 3 ? 'plain' : 'moss', gx, y + 0.18, -0.15, 0.09 + r() * 0.03, snow && k % 3 ? SNOW : 0x557f38, 0.8, 5); m.ball('plain', gx + (r() - 0.5) * 0.08, y + 0.25 + r() * 0.04, -0.19, snow ? 0.028 : 0.045, snow ? 0xd8322a : [0xe0447a, 0xf2c83a, 0xf5f2ff, 0xe8552e][(k + (r() * 2 | 0)) % 4], 1, 4); }
}
/** Steps down to the ground: g = height of the ground against the sill. */
function steps(m, x, w, g, snow) {
  const down = Math.max(0.16, -g + 0.06), n = Math.max(1, Math.min(5, Math.round(down / 0.18)));
  for (let k = 0; k < n; k++) m.box('stone', x, Math.min(0, g) - 0.1, -0.17 - k * 0.13, w + k * 0.16, 0.1 + down - ((k + (n === 1 ? 0.2 : 0)) * down) / n - (g < 0 ? 0 : 0.02), 0.34 + k * 0.26, 0xb5aea4, snow && !k ? { top: ['plain', 0xe3e9f2] } : {});
}
function doorway(m, b, c, pale, wide, r, snow, shop) {
  const x = b.x, h = 2.3, w = wide ?? 1.1;
  steps(m, x, w + 0.5, b.g, snow);
  for (const s of [-1, 1]) m.box('plaster', x + s * (w / 2 + 0.09), 0.1, -0.06, 0.18, h, 0.13, pale);
  m.box('plaster', x, h + 0.1, -0.09, w + 0.5, 0.2, 0.2, pale, { bottom: true });
  face(m, 'wood', x, 0.12, -0.035, w, h - 0.02, c);
  if (shop) { face(m, 'glass', x, 0.95, -0.05, w - 0.3, 1.05, 0xffdf9c); m.box('metal', x, 1.0, -0.075, w - 0.24, 0.045, 0.03, 0xc9a03a); }
  else for (const s of [-1, 1]) { m.box('wood', x + s * w * 0.24, 0.3, -0.045, w * 0.38, 0.62, 0.03, shade(c, 1.25)); m.box('wood', x + s * w * 0.24, 1.05, -0.045, w * 0.38, 0.72, 0.03, shade(c, 1.25)); }
  face(m, 'glass', x, 2.02, -0.055, w - 0.16, 0.3, 0xffe2a4);
  m.ball('metal', x - w * 0.4, 1.1, -0.09, 0.04, 0xe0b94a, 1, 6); if (!shop) m.box('metal', x, 1.28, -0.07, 0.12, 0.1, 0.03, 0xc9a03a);
  m.box('cloth', x, 0.1 + 0.03, -0.3, w * 0.8, 0.02, 0.36, 0x6a4a34);
}
function shopWindow(m, x, w, c, kind, r) {
  const y0 = 0.72, y1 = 2.42, d = 0.26;
  m.box('wood', x, 0, -d / 2, w, y0, d, c); for (let k = 0; k < Math.max(2, Math.round(w / 0.7)); k++) { const n = Math.max(2, Math.round(w / 0.7)), pw = w / n; m.box('wood', x - w / 2 + (k + 0.5) * pw, 0.14, -d - 0.008, pw - 0.14, y0 - 0.28, 0.02, shade(c, 1.35)); }
  m.box('wood', x, y0, -d / 2 - 0.02, w + 0.06, 0.06, d + 0.04, shade(c, 1.5));
  face(m, 'glass', x, y0 + 0.06, -0.045, w - 0.1, y1 - y0 - 0.06, 0xd99a50);
  goods(m, kind, x, y0 + 0.06, w - 0.2, r); m.box('wood', x, 1.42, -0.12, w - 0.1, 0.025, 0.14, shade(c, 1.3), { bottom: true }); goods(m, kind === 'meat' ? 'cheese' : kind, x, 1.445, w - 0.2, r);
  for (const f of w > 2 ? [-0.5, 0, 0.5] : [-0.5, 0.5]) m.box('wood', x + f * (w - 0.08), y0, -d + 0.03, 0.08, y1 - y0, 0.08, shade(c, 1.2));
  for (const s of [-1, 1]) m.box('wood', x + s * (w / 2 - 0.02), y0, -d / 2, 0.04, y1 - y0, d, c);
  m.box('wood', x, y1, -d / 2, w + 0.04, 0.12, d + 0.02, c, { bottom: true });
}
function homeWindow(m, x, w, c, pale, i, snow, r, own) {
  const y0 = 0.83, h = 1.6, W = Math.min(w * 0.72, 2.2);
  if (own) face(m, 'glass', x, y0, -0.03, W, h, r() < 0.6 ? 0xffd894 : 0x8fa6b8);
  for (const s of [-1, 1]) m.box('plaster', x + s * (W / 2 + 0.05), y0, -0.05, 0.13, h, 0.1, pale);
  m.box('plaster', x, y0 + h, -0.07, W + 0.36, 0.16, 0.16, pale, { bottom: true, ...(snow ? { top: ['plain', SNOW] } : {}) }); m.box('plaster', x, y0 - 0.1, -0.09, W + 0.3, 0.1, 0.2, pale, { bottom: true });
  if (own) { m.box('wood', x, y0, -0.05, 0.07, h, 0.05, 0x4a3524); m.box('wood', x, y0 + h * 0.62, -0.05, W, 0.06, 0.05, 0x4a3524); }
  const sw = Math.min(0.42, (w - W) / 2 - 0.12);
  if (sw > 0.22) for (const s of [-1, 1]) { const sx = x + s * (W / 2 + 0.13 + sw / 2); m.box('wood', sx, y0, -0.035, sw, h, 0.05, c); for (let k = 0; k < 6; k++) m.box('wood', sx, y0 + 0.12 + k * 0.23, -0.07, sw - 0.1, 0.13, 0.025, shade(c, 1.4)); }
  if (i % 3 !== 1) flowers(m, x, y0 - 0.2, W, shade(c, 0.9), snow, r);
}
/** Blind arch on two pillars, 0.2 m deep. */
function arch(m, x, w, c, pale) {
  const ro = w / 2, ri = ro - 0.24, y = 2.72 - ri, N = 10, d = 0.24;
  for (const s of [-1, 1]) { m.box('stone', x + s * (ro - 0.12), 0, -d / 2, 0.24, 0.5, d + 0.06, shade(pale, 0.7)); m.box('plaster', x + s * (ro - 0.12), 0.5, -d / 2, 0.24, y - 0.5, d, c); m.box('plaster', x + s * (ro - 0.12), y - 0.12, -d / 2 - 0.01, 0.32, 0.12, d + 0.06, pale, { bottom: true }); }
  for (let k = 0; k < N; k++) {
    const a = (k / N) * PI, b = ((k + 1) / N) * PI, P = (t, r, z) => [x + Math.cos(t) * r, y + Math.sin(t) * r, z], col = k === 4 || k === 5 ? pale : c;
    m.poly('plaster', [P(b, ri, -d), P(a, ri, -d), P(a, ro, -d), P(b, ro, -d)].reverse(), null, lin(mix(col, pale, 0.35)));
    m.poly('plaster', [P(a, ri, -d), P(b, ri, -d), P(b, ri, 0), P(a, ri, 0)].reverse(), null, shade(c, 0.55));
    m.poly('plaster', [P(a, ro, -d), P(b, ro, -d), P(b, ro, 0), P(a, ro, 0)], null, lin(pale));
  }
}

export async function drawFronts(m, plan, rects, snow, breathe) {
  let since = performance.now();
  for (const s of plan.list) {
    if (breathe && performance.now() - since > 12) { await breathe(); since = performance.now(); }
    const { p, w, c, style } = s, r = rng(s.i * 71 + 3), pale = mix(p.c, 0xffffff, 0.6), own = p.mat !== 'house', bright = shade(c, 1.6);
    m.at(s.x, s.y, s.z, s.q * PI / 2, 1);
    if (style === 'shop') {
      for (const b of s.bays) if (b.door) doorway(m, b, c, bright, 1.15, r, snow, true); else shopWindow(m, b.x, w - 0.34, c, s.goods, r);
      const lit = s.bays.filter((b) => b.shade);
      for (const b of lit) if (!b.door || s.i % 2) awning(m, b.x, w - (b.door ? 1.2 : 0.2), 2.62 + 0.14 + (s.title === undefined ? 0 : -0.06), b.door ? 0.62 : 0.86, [0xb3322a, 0x2f6f5a, 0x2f5f94, 0xc07a1e, 0x7a4a86][s.i % 5], snow, r);
      if (s.title !== undefined) { text(m, rects[s.title], 0, 2.98, -0.17, s.titleW, 0.5); for (const f of [-0.36, 0.36]) lamp(m, f * s.titleW, 3.36, c); }
      for (const b of s.bays) if (b.door && b.g > -0.4) for (const e of [-1, 1]) { const y = Math.min(0, b.g); m.cyl('plain', b.x + e * 0.86, y, -0.17, 0.11, 0.3, 0xb5623c, 7, 0.15); m.ball('moss', b.x + e * 0.86, y + 0.44, -0.17, 0.17, 0x4f7a36, 1.15, 6); if (snow) m.ball('plain', b.x + e * 0.86, y + 0.55, -0.17, 0.12, SNOW, 0.6, 6); }
    } else {
      for (const b of s.bays) {
        if (b.door) {
          doorway(m, b, [0x5a3a22, 0x2f5a4a, 0x7a2f2a, 0x31507a][s.i % 4], pale, 1.15, r, snow, false);
          if (style !== 'arcade' && b.shade) { // little roof on brackets
            m.box('metal', b.x, 2.62, -0.34, 1.9, 0.07, 0.68, 0x5a626c, { bottom: true, ...(snow ? { top: ['plain', SNOW] } : {}) }); if (snow) m.box('plain', b.x, 2.69, -0.34, 1.8, 0.07, 0.6, SNOW);
            for (const e of [-0.8, 0.8]) m.tube('plain', [b.x + e, 2.3, -0.05], [b.x + e, 2.62, -0.55], 0.02, 0.02, 4, IRON, { caps: false });
          }
        } else homeWindow(m, b.x, style === 'arcade' ? w - 0.5 : w, [0x2f5a4a, 0x7a3a2a, 0x31507a, 0x6a5a34][s.i % 4], pale, s.i + (b.x > 0 ? 1 : 0), snow, r, own);
        if (style === 'arcade') arch(m, b.x, w - 0.02, shade(p.c, 1), pale);
      }
    }
    for (const b of s.bays) if (b.door) {
      const e = style === 'arcade' ? 0 : 1; if (e) { text(m, rects[b.number], b.x - 0.98, 2.2, -0.05, 0.4, 0.28); lamp(m, b.x + 0.98, 2.2); } else lamp(m, b.x, 2.95);
      if (b.plate !== undefined && e) text(m, rects[b.plate], b.x + (style === 'shop' ? 0 : 1.2), style === 'shop' ? 1.55 : 1.42, -0.08, style === 'shop' ? 0.75 : 0.62, style === 'shop' ? 0.27 : 0.4);
    }
  }
  m.at();
}

/** Frames of the holes in the walls of houses one can enter, see `shell` in shared/maps/town.js. Origin: middle of the hole on the outer face, on the floor. */
export const FRONT_PROPS = {
  opening(m, p, ctx) {
    const r = rng(Math.round(Math.abs(p.x * 31 + p.z * 17)) + 7), i = Math.floor(r() * 12), snow = ctx.city, log = p.mat === 'wood' || p.mat === 'logs', pale = log ? shade(p.c, 1.5) : mix(p.c, 0xffffff, 0.6), mat = log ? 'wood' : 'plaster', c = [0x2f5a4a, 0x8a3f2c, 0x31507a, 0x6a5a34][i % 4], { w, y0, y1 } = p, h = y1 - y0;
    if (p.kind === 'door') {
      for (const s of [-1, 1]) m.box(mat, s * (w / 2 + 0.08), 0, -0.02, 0.16, y1, 0.16, pale);
      m.box(mat, 0, y1, -0.04, w + 0.44, 0.17, 0.22, pale, { bottom: true });
      if (w > 2.5) return;
      if (i % 3) awning(m, 0, w + 0.5, y1 + 0.42, 0.8, c, snow, r); else { m.box('metal', 0, y1 + 0.24, -0.36, w + 0.5, 0.07, 0.72, 0x5a626c, { bottom: true, ...(snow ? { top: ['plain', SNOW] } : {}) }); for (const e of [-1, 1]) m.tube('plain', [e * (w / 2 + 0.2), y1 - 0.1, -0.05], [e * (w / 2 + 0.2), y1 + 0.24, -0.6], 0.02, 0.02, 4, IRON, { caps: false }); }
      lamp(m, w / 2 + 0.36, 2.1); const R = ctx.frontRects;
      if (R && p.number !== undefined) text(m, R[p.number], -w / 2 - 0.42, 2.05, -0.04, 0.4, 0.28);
      if (R && p.plate !== undefined) text(m, R[p.plate], -w / 2 - 0.62, 1.55, -0.04, 0.8, 0.4);
    } else {
      for (const s of [-1, 1]) m.box(mat, s * (w / 2 + 0.05), y0, -0.02, 0.12, h, 0.14, pale);
      m.box(mat, 0, y1, -0.04, w + 0.34, 0.13, 0.18, pale, { bottom: true, ...(snow ? { top: ['plain', SNOW] } : {}) }); m.box(mat, 0, y0 - 0.09, -0.04, w + 0.3, 0.09, 0.22, pale, { bottom: true });
      for (const s of [-1, 1]) { const sx = s * (w / 2 + 0.36); m.box('wood', sx, y0, -0.035, 0.46, h, 0.05, c); for (let k = 0; k < 5; k++) m.box('wood', sx, y0 + 0.1 + k * (h - 0.12) / 5, -0.07, 0.34, 0.13, 0.025, shade(c, 1.4)); }
      if (i % 3) flowers(m, 0, y0 - 0.27, w, shade(c, 0.9), snow, r);
    }
  },
};
