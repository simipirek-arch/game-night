// Palette and parts shared by several guns.
// Gun space: origin = centre of the right hand's grip, barrel towards -Z, metres.
import { glow, registerSurface } from '../rig.js';
import { G } from '../materials.js';
import { finish } from './gunRig.js';

export const C = {
  black: 0x25282d, dark: 0x3a4049, steel: 0x7d858e, light: 0xaab3bb, chrome: 0xd3dade, gun: 0x4b5159,
  wood: 0x9a5f31, woodDark: 0x6b3d1f, woodLight: 0xc08a4e, brass: 0xc99a45, gold: 0xe6b437, copper: 0xb87048,
  sand: 0xb99c68, olive: 0x5f6f3a, oliveDark: 0x46522c, green: 0x4f9d45, red: 0xb52f26, redDark: 0x7e2019,
  orange: 0xf07a22, yellow: 0xeab52a, white: 0xe9e4d6, blue: 0x376fae, pink: 0xf29bb3, leather: 0x7a4526, leatherDark: 0x4a2a18, rubber: 0x1d1f22, hole: 0x07080a, rope: 0xcdb98c,
  lens: 0x05070c, dotRed: glow(0xff3b30), dotGreen: glow(0x7dff6a), coil: glow(0x37d6ff),
};
for (const [name, surface] of Object.entries({
  black: G.polymer, dark: G.blued, steel: G.steel, light: G.steel, chrome: G.chrome, gun: G.blued, wood: G.wood, woodDark: G.wood, woodLight: G.wood, brass: G.brass, gold: G.brass, copper: G.brass,
  leather: G.hide, leatherDark: G.hide, rubber: G.rubber, hole: [12, 0.95, 0], rope: G.cloth, lens: G.glass, white: G.gloss, pink: G.gloss,
  sand: G.paint, olive: G.paint, oliveDark: G.paint, green: G.paint, red: G.paint, redDark: G.paint, orange: G.paint, yellow: G.paint, blue: G.paint,
})) { finish(C[name], surface); registerSurface(C[name], surface); }

/** Something attached to a bone, without changing the current one. */
const within = (b, name, parent, pos, fn) => { const back = b.current; b.bone(name, parent, pos); fn(); b.current = back; };

/** Hexagon socket or slotted screws on both sides of a gun: x = half width, points = [z, y]. */
export function screws(b, x, points, r = 0.0042, color = C.light, slot = false) {
  const both = () => b.both((s) => points.forEach(([z, y], i) => {
    b.axle(r, 0.003, color, [s * (x + 0.0004), y, z], { c: r * 0.3 });
    if (slot) b.box([0.0012, r * 0.36, r * 1.7], C.hole, [s * (x + 0.0016), y, z], { r: [i * 1.1 + 0.4, 0, 0], bevel: 0 }); else b.axle(r * 0.5, 0.0012, C.hole, [s * (x + 0.0015), y, z], { seg: 6, c: 0 });
  }));
  if (b.fine) b.fine(both); else both(); // the truck uses this with the plain builder
}
/** Pins that hold the gun together. */
export const pins = (b, x, points, r = 0.0028) => b.fine(() => b.both((s) => { for (const [z, y] of points) b.axle(r, 0.002, C.light, [s * x, y, z], { c: 0.0006 }); }));

/** Picatinny rail between two z on the height y; up = -1 turns it over. */
export function rail(b, y, from, to, w = 0.02, color = C.dark, up = 1) {
  const m = [11, 0.46, 0.85];
  b.box([w * 0.62, 0.006, to - from], color, [0, y, (from + to) / 2], { bevel: 0.001, m });
  if (b.low) { b.box([w, 0.004, to - from], color, [0, y + up * 0.004, (from + to) / 2], { m }); return; }
  for (let z = from + 0.004; z < to - 0.002; z += 0.0105) b.box([w, 0.0048, 0.0062], color, [0, y + up * 0.0042, z], { bevel: 0.0014, taperY: up > 0 ? [0.82, 1] : [1.2, 1], m });
}
/** Ejection port on the right side with the bolt behind it. */
export function port(b, x, y, z, w = 0.05, h = 0.018) {
  b.box([0.005, h, w], C.hole, [x - 0.0012, y, z], { bevel: 0.0008 });
  b.fine(() => {
    b.both((k) => { b.box([0.0036, 0.0022, w + 0.004], C.gun, [x + 0.0006, y + k * (h / 2 + 0.0006), z], { bevel: 0.0008 }); b.box([0.0036, h, 0.0022], C.gun, [x + 0.0006, y, z + k * (w / 2 + 0.0006)], { bevel: 0.0008 }); });
    b.box([0.006, h * 0.7, w * 0.62], C.chrome, [x - 0.0008, y, z + w * 0.16], { bevel: 0.002 });
    b.tube(h * 0.27, h * 0.3, w * 0.28, C.brass, [x - 0.002, y - h * 0.04, z - w * 0.31]);
  });
}
/** Raised ribs on both sides, for fingers to hold on to. */
export function grooves(b, x, y, z, n, { step = 0.007, h = 0.024, w = 0.0036, color = C.dark, tilt = 0, m } = {}) {
  b.fine(() => { for (let i = 0; i < n; i++) b.both((s) => b.box([0.0032, h, w], color, [s * x, y, z + i * step], { r: [tilt, 0, 0], bevel: 0.0012, m })); });
}
/** Slots cut through both sides. */
export const vents = (b, x, y, z, n, { step = 0.026, h = 0.009, w = 0.016, tilt = 0 } = {}) => b.fine(() => { for (let i = 0; i < n; i++) b.both((s) => b.box([0.004, h, w], C.hole, [s * (x - 0.0014), y, z - i * step], { r: [tilt, 0, 0], bevel: h * 0.2 })); });

/** Moulded pistol grip around the origin: swells for the fingers, chequered panels. */
export function grip(b, color, { h = 0.115, w = 0.034, d = 0.048, slant = 0.22, y = 0, z = 0, panel, m } = {}) {
  const c = Math.cos(slant), s = Math.sin(slant), at = (u, v) => [z - u * s + v * c, y + u * c + v * s], H = h / 2, D = d / 2, wood = [C.wood, C.woodDark, C.woodLight].includes(color), low = b.low;
  const line = low ? [[H, -D], [-H, -D], [-H, D], [H, D]] : [[H, -D + 0.004], [H * 0.62, -D + 0.002], [H * 0.36, -D - 0.002], [H * 0.08, -D + 0.0016], [-H * 0.2, -D - 0.002], [-H * 0.46, -D + 0.0014], [-H * 0.74, -D - 0.0018], [-H, -D - 0.003], [-H * 1.02, D + 0.004], [-H * 0.4, D + 0.0035], [H * 0.2, D], [H * 0.7, D - 0.003], [H * 0.98, D + 0.006]];
  b.profile(line.map(([u, v]) => [...at(u, v), 0.006]), w, color, [0, 0, 0], { bevel: 0.009, y: true, m: m ?? (wood ? G.wood : G.polymer) });
  b.fine(() => b.both((k) => {
    b.profile([[H * 0.6, -D * 0.6], [-H * 0.78, -D * 0.68], [-H * 0.8, D * 0.66], [H * 0.62, D * 0.5]].map(([u, v]) => [...at(u, v), 0.006]), 0.003, panel ?? color, [k * (w / 2 + 0.0002), 0, 0], { bevel: 0.001, y: true, m: wood && !panel ? [15, 0.45, 0] : G.check });
    const [sz, sy] = at(-H * 0.05, 0); b.axle(0.0044, 0.0036, C.light, [k * (w / 2 + 0.0014), sy, sz]); b.box([0.0012, 0.0014, 0.007], C.hole, [k * (w / 2 + 0.0031), sy, sz], { r: [0.8, 0, 0], bevel: 0 });
  }));
}

/** Trigger guard and a trigger that moves (bone `trigger`), just in front of the grip. */
export function trigger(b, y = 0.032, z = -0.047, color = C.dark, { r = 0.023, blade = C.light } = {}) {
  const h = r * 1.02;
  b.path([[0, y + h * 0.95, z + r * 1.05], [0, y + h * 0.1, z + r * 0.98], [0, y - h * 0.86, z + r * 0.62], [0, y - h, z], [0, y - h * 0.8, z - r * 0.78], [0, y + h * 0.05, z - r * 1.16], [0, y + h * 0.95, z - r * 1.2]], [0.009, 0.0034], color, [0, 0, 0], { steps: 3 });
  within(b, 'trigger', 'root', [0, y + h * 0.75, z + 0.004], () => b.path([[0, 0.004, 0], [0, -0.008, -0.0005], [0, -0.018, -0.003], [0, -0.0265, -0.009]], [0.0065, 0.0042], blade, [0, 0, 0], { steps: 3, width: (t) => 1 - t * 0.25 }));
}

/** Iron sights with luminous dots: rear notch and front post, both reaching `y`. */
export function irons(b, y, zRear, zFront, base, dot = C.dotGreen, h = 0.02, { hood = false, color = C.gun } = {}) {
  b.both((s) => b.box([0.0066, h, 0.009], color, [s * 0.0092, y - h / 2, zRear], { bevel: 0.0014, taperY: [0.8, 0.8] }));
  b.box([0.025, h * 0.5, 0.013], color, [0, y - h * 0.8, zRear], { bevel: 0.0014 });
  b.box([0.0048, h, 0.009], color, [0, y - h / 2, zFront], { bevel: 0.001, taperY: [0.75, 0.7] });
  b.box([0.013, h * 0.36, 0.02], color, [0, y - h * 0.86, zFront], { bevel: 0.0016 });
  b.fine(() => { b.both((s) => b.box([0.0024, 0.0024, 0.001], dot, [s * 0.0092, y - 0.0044, zRear + 0.0048], { bevel: 0 })); });
  b.box([0.0034, 0.0036, 0.0016], dot, [0, y - 0.003, zFront + 0.0046], { bevel: 0 });
  if (hood) b.both((s) => b.path([[s * 0.009, y - h, zFront], [s * 0.0115, y - h * 0.4, zFront], [s * 0.0085, y + 0.004, zFront]], [0.012, 0.0024], color, [0, 0, 0], { across: [0, 0, 1], steps: 2 }));
  if (base) b.box([0.017, base, 0.02], color, [0, y - h - base / 2, zFront], { bevel: 0.002 });
}

/** Telescopic sight along Z, centre at y: turrets, rings, coated glass and a reticle in the eyepiece. */
export function scope(b, y, z, { len = 0.24, r = 0.0165, bell = 0.03, color = C.black, mount = 0.03, m = [11, 0.42, 0.85], eye = bell * 0.86, accent = C.gold } = {}) {
  const f = z - len * 0.8, e = z + len * 0.7;
  if (b.low) { b.lathe([[f, 0], [f, bell], [f + len * 0.2, bell], [f + len * 0.36, r], [e - len * 0.36, r], [e - len * 0.24, eye], [e, eye], [e, 0]], color, [0, y, 0], { m }); b.box([0.015, mount + 0.006, len * 0.4], C.gun, [0, y - r - mount / 2, z]); return; }
  b.lathe([[f + 0.012, 0], [f + 0.012, bell * 0.86], [f, bell * 0.92, 1], [f, bell, 1], [f + len * 0.05, bell * 1.02, 1], [f + len * 0.2, bell], [f + len * 0.36, r], [e - len * 0.36, r], [e - len * 0.26, eye * 0.95], [e - len * 0.22, eye * 1.0, 1], [e - len * 0.05, eye * 1.02, 1], [e - len * 0.03, eye * 0.96, 1], [e, eye * 0.96, 1], [e, eye * 0.82, 1], [e - 0.007, eye * 0.8], [e - 0.007, 0]], color, [0, y, 0], { m });
  b.fine(() => {
    b.lathe([[f + 0.009, 0], [f + 0.0065, bell * 0.4], [f + 0.0085, bell * 0.87]], C.lens, [0, y, 0]); b.lathe([[e - 0.0066, eye * 0.81], [e - 0.0055, eye * 0.5], [e - 0.005, 0]], C.lens, [0, y, 0]);
    b.decal('reticle', [0, y, e - 0.0042], eye * 1.52, { tint: 0x9fd8c8, on: [0, 0, 0] });
    b.lathe([[f + len * 0.075, bell * 1.045, 1], [f + len * 0.095, bell * 1.045, 1]], accent, [0, y, 0], { m: G.brass });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; b.box([0.003, 0.002, len * 0.07], color, [Math.cos(a) * eye * 1.02, y + Math.sin(a) * eye * 1.02, e - len * 0.13], { r: [0, 0, a + Math.PI / 2], bevel: 0.0006, m }); }
  });
  const turret = (p, rot, k) => { const at = (d) => p.map((v, i) => v + (i === k ? d : 0)); b.post(r * 0.62, r * 0.7, r * 0.6, color, at(r * 1.05), { r: rot, m }); b.post(r * 0.72, r * 0.72, r * 0.62, C.gun, at(r * 1.62), { r: rot, m: [15, 0.42, 0.9] }); b.fine(() => b.post(r * 0.4, r * 0.4, 0.0015, accent, at(r * 1.96), { r: rot, m: G.brass })); };
  turret([0, y, z], [0, 0, 0], 1); turret([0, y, z], [0, 0, -Math.PI / 2], 0);
  for (const dz of [-0.2, 0.2]) {
    const at = z + dz * len; b.tube(r * 1.24, r * 1.24, 0.017, C.gun, [0, y, at]); b.box([0.015, mount + r * 0.4, 0.02], C.gun, [0, y - r - mount / 2, at], { taperY: [1.3, 1] });
    b.fine(() => { b.both((s) => b.box([0.007, 0.007, 0.014], C.gun, [s * (r * 1.24 + 0.001), y, at])); for (const k of [-1, 1]) b.axle(0.0024, r * 2.6 + 0.01, C.light, [0, y, at + k * 0.0045]); });
  }
}

/** Barrel with a crown and a real hole. */
export function barrel(b, r0, r1, front, back, y, { bore = r0 * 0.6, color = C.dark, hot = true, x = 0, m, seg, flat } = {}) {
  if (b.low) { b.tube(r0, r1, back - front, color, [x, y, (front + back) / 2]); return; }
  b.lathe([[front + 0.035, 0], [front + 0.035, bore], [front + 0.0015, bore], [front, bore * 1.12, 1], [front, r0 * 0.8, 1], [front + r0 * 0.25, r0, 1], [back, r1], [back, 0]], color, [x, y, 0], { hot, m, seg, flat });
}
/** Muzzle brake: a slotted, bored can. */
export function brake(b, r, front, back, y, { bore = r * 0.5, color = C.gun, slots = 3, hot = true, side = true } = {}) {
  const l = back - front; if (b.low) { b.tube(r, r, l, color, [0, y, (front + back) / 2]); return; }
  b.lathe([[front + 0.03, 0], [front + 0.03, bore], [front, bore], [front, r * 0.82, 1], [front + r * 0.2, r, 1], [back - r * 0.2, r, 1], [back, r * 0.8, 1], [back, 0]], color, [0, y, 0], { hot });
  b.fine(() => { for (let i = 0; i < slots; i++) { const z = front + l * (0.24 + (i / Math.max(slots, 1)) * 0.62), w = (l * 0.62 / slots) * 0.5; if (side) b.both((s) => b.box([r * 0.7, r * 0.8, w], C.hole, [s * r * 0.72, y, z], { r: [0, s * 0.35, 0], bevel: 0.0012 })); b.box([r * 0.8, r * 0.7, w], C.hole, [0, y + r * 0.72, z], { bevel: 0.0012 }); } });
}
/**
 * Curved box magazine hanging from [z, y]: h = length, d = depth, lean = angle of the start, bend = how much it turns forward.
 * holes = witness holes with cartridges behind them. Returns the place and angle of its foot.
 */
export function magazine(b, { z = 0, y = 0, w = 0.026, h = 0.13, d = 0.05, lean = 0, bend = 0, color = C.dark, foot = C.black, holes = 5, ribs = 2, m, footH = 0.012 } = {}) {
  const n = b.low ? 2 : bend ? 8 : 2, mid = [], front = [], back = [];
  let pz = z, py = y; for (let i = 0; i <= n; i++) { const a = lean + bend * (i / n), c = Math.cos(a), s = Math.sin(a); mid.push([pz, py, a]); front.push([pz - c * d / 2, py + s * d / 2]); back.push([pz + c * d / 2, py - s * d / 2]); pz -= Math.sin(a) * h / n; py -= Math.cos(a) * h / n; }
  b.profile([...back, ...front.reverse()], w, color, [0, 0, 0], { bevel: 0.0035, m, y: true });
  b.fine(() => {
    for (let k = 0; k < ribs; k++) for (let i = 1; i < n; i++) { const [mz, my, a] = mid[i], v = d * (ribs === 1 ? 0 : -0.27 + k * 0.54), l = h / n * 1.04; b.both((s) => b.box([0.0022, l, d * 0.09], color, [s * (w / 2 + 0.0004), my - Math.sin(a) * v, mz + Math.cos(a) * v], { r: [a, 0, 0], bevel: 0.0008, m, y: true })); }
    for (let i = 0; i < holes; i++) { const t = 0.3 + (i / holes) * 0.58, a = lean + bend * t, j = Math.min(n - 1, Math.floor(t * n)), u = t * n - j, mz = mid[j][0] + (mid[j + 1][0] - mid[j][0]) * u, my = mid[j][1] + (mid[j + 1][1] - mid[j][1]) * u; b.axle(0.0042, w + 0.0006, C.hole, [0, my, mz], { c: 0.0004 }); b.axle(0.003, w + 0.0014, C.brass, [0, my, mz], { c: 0.0008 }); void a; }
  });
  const [fz, fy, fa] = mid[n]; b.box([w + 0.005, footH, d + 0.007], foot, [0, fy - Math.cos(fa) * footH * 0.4, fz - Math.sin(fa) * footH * 0.4], { r: [fa, 0, 0], bevel: 0.0035 });
  return [fz, fy, fa];
}
/** Leather or webbing strap between two swivels, sagging under its weight, with a buckle. */
export function sling(b, from, to, sag, { color = C.leather, w = 0.016, m = G.hide, side = 0.01 } = {}) {
  const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8, d = 4 * t * (1 - t); pts.push([(from[0] + (to[0] - from[0]) * t) + side * d, from[1] + (to[1] - from[1]) * t - sag * d, from[2] + (to[2] - from[2]) * t]); }
  b.path(pts, [w, 0.0032], color, [0, 0, 0], { m, steps: 2 });
  for (const p of [from, to]) { b.ring(0.009, 0.0018, C.steel, [p[0], p[1] + 0.004, p[2]], { r: [0, 0, 0] }); }
  b.fine(() => { const p = pts[2]; b.box([w + 0.007, 0.006, 0.014], C.brass, p, { r: [-(pts[3][1] - pts[1][1]) / (pts[3][2] - pts[1][2]), 0, 0], bevel: 0.002 }); });
}
/** Rubber pad, ribs and screws at the end of a stock. */
export function pad(b, z, bottom, top, w, { color = C.rubber, t = 0.016, r = 0 } = {}) {
  b.box([w, top - bottom, t], color, [0, (top + bottom) / 2, z], { bevel: 0.0055, r: [r, 0, 0] });
  b.fine(() => { for (let i = 0; i < 6; i++) b.box([w * 1.015, (top - bottom) * 0.07, 0.003], C.hole, [0, bottom + (top - bottom) * (0.16 + i * 0.135), z], { bevel: 0.0008, r: [r, 0, 0] }); });
}
/** Turns of tape around something along Z. */
export function wrap(b, r, y, z, n, { step = 0.011, color = 0x2b2d31, ry = r, x = 0 } = {}) {
  b.fine(() => { for (let i = 0; i < n; i++) b.tube(1, 1, 0.0125, color, [x, y, z + i * step], { s: [r + (i % 2) * 0.0005, ry + (i % 2) * 0.0005, 1], m: G.cloth, seg: 20, r: [0.05 * (i % 2 ? 1 : -1), 0, 0], c: 0.002 }); });
}
/** Cartridge pointing to -Z. */
export const round = (b, pos, { r = 0.005, l = 0.05, tip = C.copper, opts = {} } = {}) => b.lathe([[-l / 2, 0], [-l * 0.44, r * 0.25], [-l * 0.26, r * 0.62], [-l * 0.16, r * 0.68], [-l * 0.1, r], [l * 0.4, r], [l * 0.42, r * 0.8], [l * 0.45, r * 0.8], [l * 0.46, r * 1.06, 1], [l / 2, r * 1.06, 1], [l / 2, 0]], tip === C.copper ? C.brass : tip, pos, opts);
/** Shotgun shell, brass towards +Z. */
export const shotshell = (b, pos, { r = 0.0105, l = 0.056, color = C.red, opts = {} } = {}) => {
  b.lathe([[-l / 2, 0], [-l / 2 + 0.002, r * 0.5], [-l / 2, r * 0.7], [-l / 2 + 0.002, r, 1], [l * 0.24, r]], color, pos, { m: [12, 0.35, 0], ...opts }); b.lathe([[l * 0.2, r * 1.03, 1], [l * 0.45, r * 1.03], [l * 0.45, r * 1.13, 1], [l / 2, r * 1.13, 1], [l / 2, 0]], C.brass, pos, opts);
};
/** Pressure gauge on the left side. */
export const dial = (b, pos, r) => { b.axle(r, 0.012, C.brass, pos, { c: 0.002 }); b.fine(() => b.decal('gauge', [pos[0] - 0.0066, pos[1], pos[2]], r * 1.72, { side: -1, rough: 0.2 })); };

/** Angry little duck face, the brand of the arms factory. `size` is the head radius; it looks towards -Z. */
export function duckHead(b, pos, size, { color = C.yellow, open = 0 } = {}) {
  const at = (x, y, z) => [pos[0] + x * size, pos[1] + y * size, pos[2] + z * size], skin = [12, 0.36, 0];
  b.ball([size, size * 0.98, size], color, pos, { m: skin });
  b.box([size * 1.15, size * 0.26, size * 0.95], C.orange, at(0, -0.1 + open * 0.15, -1.25), { taperZ: [0.75, 0.7], bevel: size * 0.11, m: skin });
  b.box([size * 1.0, size * 0.2, size * 0.8], 0xd2621a, at(0, -0.36 - open * 0.3, -1.12), { taperZ: [0.75, 0.7], r: [-open * 0.5, 0, 0], bevel: size * 0.08, m: skin });
  b.both((s) => {
    b.ball(size * 0.27, 0xf6f3ea, at(s * 0.5, 0.36, -0.72), { m: G.gloss });
    b.ball(size * 0.14, 0x0b0b0c, at(s * 0.5, 0.36, -0.96), { m: G.gloss });
    b.box([size * 0.62, size * 0.15, size * 0.16], 0x3a2a12, at(s * 0.48, 0.66, -0.86), { r: [0, 0, s * 0.45], m: skin });
  });
}
