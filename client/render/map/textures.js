// Procedural canvas textures. Most are near white and get their colour from vertex colours.
import * as THREE from 'three';
import { rng } from '../../../shared/rng.js';

export function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
export const css = (c, a = 1) => { const n = new THREE.Color(c).getHex(); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const grey = (v, a = 1) => `rgba(${v},${v},${v},${a})`;

export function texture(c, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}

/** Soft speckles that wrap around the edges. */
function speckle(g, n, size, r, { lo = 0, hi = 255, a = 0.06, min = 1, max = 4 } = {}) {
  for (let i = 0; i < n; i++) {
    const x = r() * size, y = r() * size, s = min + r() * (max - min);
    g.fillStyle = grey(r() < 0.5 ? lo : hi, a * r());
    for (const dx of [0, -size]) for (const dy of [0, -size]) { if (s < 3) g.fillRect(x + dx, y + dy, s, s); else if (x + dx + s > 0 && y + dy + s > 0) { g.beginPath(); g.ellipse(x + dx + s / 2, y + dy + s / 2, s / 2, s * 0.36, x, 0, 7); g.fill(); } }
  }
}

const DRAW = {
  plain(g, S, r) { g.fillStyle = grey(250); g.fillRect(0, 0, S, S); speckle(g, 500, S, r, { a: 0.05, max: 20 }); },
  plaster(g, S, r) { g.fillStyle = grey(244); g.fillRect(0, 0, S, S); speckle(g, 900, S, r, { a: 0.06, max: 26 }); speckle(g, 2000, S, r, { a: 0.09, max: 2 }); },
  concrete(g, S, r) {
    g.fillStyle = grey(236); g.fillRect(0, 0, S, S); speckle(g, 900, S, r, { a: 0.08, max: 24 }); speckle(g, 3000, S, r, { a: 0.12, max: 2 });
    g.fillStyle = grey(90, 0.5); for (const p of [0, S / 2]) { g.fillRect(p, 0, 2, S); g.fillRect(0, p, S, 2); }
  },
  brick(g, S, r) {
    g.fillStyle = grey(205); g.fillRect(0, 0, S, S);
    const rows = 14, h = S / rows, w = S / 6;
    for (let j = 0; j < rows; j++) for (let i = -1; i < 7; i++) { const v = 215 + r() * 40; g.fillStyle = `rgb(${v},${v * (0.9 + r() * 0.08)},${v * (0.86 + r() * 0.08)})`; g.fillRect(i * w + (j % 2) * w / 2 + 1.5, j * h + 1.5, w - 3, h - 3); }
    speckle(g, 900, S, r, { a: 0.1, max: 3 });
  },
  stone(g, S, r) {
    g.fillStyle = grey(120); g.fillRect(0, 0, S, S);
    const rows = 5, h = S / rows;
    for (let j = 0; j < rows; j++) {
      const n = 3 + (j % 2), w = S / n, off = r() * w;
      for (let i = -1; i <= n; i++) {
        const v = 205 + r() * 45, x = i * w + off, G = 1 + (r() < 0.25 ? r() * 0.05 : 0);
        for (const dx of [0]) { g.fillStyle = `rgb(${v},${Math.min(255, v * G)},${v * 0.96})`; g.beginPath(); g.roundRect(x + dx + 2, j * h + 2, w - 4, h - 4, 7); g.fill(); g.fillStyle = grey(255, 0.22); g.fillRect(x + dx + 6, j * h + 3, w - 12, 3); g.fillStyle = grey(40, 0.16); g.fillRect(x + dx + 6, j * h + h - 7, w - 12, 4); }
      }
    }
    speckle(g, 1600, S, r, { a: 0.14, max: 5 });
  },
  wood(g, S, r) {
    const n = 6, w = S / n;
    for (let i = 0; i < n; i++) {
      const v = 212 + r() * 40; g.fillStyle = `rgb(${v},${v * 0.97},${v * 0.93})`; g.fillRect(0, i * w, S, w);
      for (let q = 0; q < 14; q++) { g.fillStyle = grey(90, 0.05 + r() * 0.08); g.fillRect(0, i * w + r() * w, S, 1 + r() * 2); }
      g.fillStyle = grey(45, 0.55); g.fillRect(0, i * w, S, 2.5); g.fillRect(r() * S, i * w, 2.5, w);
    }
  },
  logs(g, S, r) {
    const n = 6, w = S / n;
    for (let i = 0; i < n; i++) { const q = g.createLinearGradient(0, i * w, 0, (i + 1) * w); q.addColorStop(0, grey(110)); q.addColorStop(0.35, grey(250)); q.addColorStop(0.75, grey(210)); q.addColorStop(1, grey(70)); g.fillStyle = q; g.fillRect(0, i * w, S, w + 1); for (let k = 0; k < 8; k++) { g.fillStyle = grey(60, 0.1); g.fillRect(r() * S, i * w + r() * w, 30 + r() * 60, 1.5); } }
  },
  metal(g, S, r) {
    for (let x = 0; x < S; x += S / 8) { const q = g.createLinearGradient(x, 0, x + S / 8, 0); q.addColorStop(0, grey(190)); q.addColorStop(0.3, grey(252)); q.addColorStop(0.6, grey(236)); q.addColorStop(1, grey(170)); g.fillStyle = q; g.fillRect(x, 0, S / 8, S); }
    speckle(g, 400, S, r, { a: 0.1, max: 8 });
  },
  roof(g, S, r) {
    const rows = 8, h = S / rows, w = S / 8;
    for (let j = 0; j < rows; j++) for (let i = -1; i < 9; i++) {
      const v = 200 + r() * 50; g.fillStyle = `rgb(${v},${v * 0.95},${v * 0.92})`; const x = i * w + (j % 2) * w / 2;
      g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, j * h, w, h); g.fillStyle = grey(30, 0.35); g.fillRect(x, j * h, 1.5, h); g.fillRect(x, j * h + h - 4, w, 4); g.fillStyle = grey(255, 0.2); g.fillRect(x + 2, j * h, w - 3, 4);
    }
    speckle(g, 300, S, r, { a: 0.1, max: 8 });
  },
  moss(g, S, r) { g.fillStyle = grey(232); g.fillRect(0, 0, S, S); speckle(g, 1500, S, r, { a: 0.16, max: 14 }); speckle(g, 2500, S, r, { a: 0.2, max: 3 }); g.fillStyle = grey(60, 0.3); for (const p of [0, S / 2]) { g.fillRect(p, 0, 3, S); g.fillRect(0, p, S, 3); } },
  cloth(g, S, r) { g.fillStyle = grey(244); g.fillRect(0, 0, S, S); for (let i = 0; i < S; i += 4) { g.fillStyle = grey(120, 0.12); g.fillRect(i, 0, 1, S); g.fillRect(0, i, S, 1); } speckle(g, 200, S, r, { a: 0.06, max: 20 }); },
  crate(g, S, r) {
    DRAW.wood(g, S, r); const w = S * 0.13;
    g.fillStyle = grey(250); for (const a of [[0, 0, S, w], [0, S - w, S, w], [0, 0, w, S], [S - w, 0, w, S]]) g.fillRect(...a);
    g.strokeStyle = grey(245); g.lineWidth = w; g.beginPath(); g.moveTo(w, S - w); g.lineTo(S - w, w); g.stroke();
    g.strokeStyle = grey(50, 0.45); g.lineWidth = 2; g.strokeRect(w, w, S - 2 * w, S - 2 * w); g.strokeRect(1, 1, S - 2, S - 2);
    g.fillStyle = grey(60, 0.7); for (const x of [w / 2, S - w / 2]) for (const y of [w / 2, S - w / 2]) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
  },
  fencePanel(g, S, r) {
    DRAW.plaster(g, S, r); const n = 5, h = S / n;
    for (let j = 0; j < n; j++) { g.fillStyle = grey(70, 0.4); g.fillRect(0, j * h, S, 3); g.fillStyle = grey(255, 0.4); g.fillRect(0, j * h + 3, S, 3); g.fillStyle = grey(120, 0.12); for (let i = 0; i < 6; i++) g.fillRect(i * S / 6 + 14, j * h + 14, S / 6 - 24, h - 26); }
    g.fillStyle = grey(225); g.fillRect(0, 0, S * 0.07, S); g.fillStyle = grey(60, 0.4); g.fillRect(S * 0.07, 0, 3, S);
  },
};

function windowPane(g, e, x, y, w, h, lit, r, frame = '#f4f1ea') {
  g.fillStyle = frame; g.fillRect(x - 5, y - 5, w + 10, h + 10);
  const q = g.createLinearGradient(x, y, x + w, y + h);
  if (lit) { q.addColorStop(0, '#fff0c4'); q.addColorStop(0.55, '#ffd07a'); q.addColorStop(1, '#e89542'); } else { q.addColorStop(0, '#9fbfd8'); q.addColorStop(0.5, '#54708c'); q.addColorStop(1, '#2b3d52'); }
  g.fillStyle = q; g.fillRect(x, y, w, h);
  if (lit) {
    const topC = ['#ffe6a8', '#ffd485', '#ffebba', '#ffc670'][Math.floor(r() * 4)];
    const botC = ['#f09b3e', '#d97f30', '#eba94d', '#cf6e28'][Math.floor(r() * 4)];
    const eg = e.createLinearGradient(x, y, x, y + h);
    eg.addColorStop(0, topC); eg.addColorStop(1, botC);
    e.fillStyle = eg; e.fillRect(x, y, w, h);
    if (r() < 0.6) { g.fillStyle = 'rgba(150,70,40,.45)'; g.fillRect(x, y, w * 0.2, h); g.fillRect(x + w * 0.8, y, w * 0.2, h); e.fillStyle = 'rgba(65,18,0,.62)'; e.fillRect(x, y, w * 0.2, h); e.fillRect(x + w * 0.8, y, w * 0.2, h); }
  }
  g.fillStyle = e.fillStyle = frame; g.fillRect(x + w / 2 - 2, y, 4, h); g.fillRect(x, y + h * 0.35, w, 4);
  e.fillStyle = '#000'; e.fillRect(x + w / 2 - 2, y, 4, h); e.fillRect(x, y + h * 0.35, w, 4);
}

// Facades: 4 bays x 4 floors; the lowest row is the ground floor. Returns [colour, emissive].
const FACADE = {
  house(g, e, S, r) {
    DRAW.plaster(g, S, r); const c = S / 4;
    for (let f = 0; f < 4; f++) for (let b = 0; b < 4; b++) {
      const x = b * c, y = S - (f + 1) * c, lit = r() < 0.56;
      if (f === 0) {
        g.fillStyle = grey(200, 0.35); for (let j = 0; j < 5; j++) g.fillRect(x, y + c * 0.12 + j * c * 0.18, c, 2);
        if (b === 1) { g.fillStyle = '#5a3a22'; g.fillRect(x + c * 0.3, y + c * 0.22, c * 0.4, c * 0.78); g.fillStyle = '#7b5230'; g.fillRect(x + c * 0.34, y + c * 0.42, c * 0.14, c * 0.5); g.fillRect(x + c * 0.52, y + c * 0.42, c * 0.14, c * 0.5); g.fillStyle = e.fillStyle = '#ffd890'; g.fillRect(x + c * 0.34, y + c * 0.26, c * 0.32, c * 0.11); e.fillRect(x + c * 0.34, y + c * 0.26, c * 0.32, c * 0.11); }
        else windowPane(g, e, x + c * 0.14, y + c * 0.24, c * 0.72, c * 0.5, r() < 0.78, r, '#4a3524');
      } else {
        g.fillStyle = grey(255, 0.8); g.fillRect(x + c * 0.2, y + c * 0.14, c * 0.6, c * 0.07); g.fillRect(x + c * 0.2, y + c * 0.78, c * 0.6, c * 0.06); g.fillStyle = grey(40, 0.22); g.fillRect(x + c * 0.2, y + c * 0.84, c * 0.6, c * 0.03);
        windowPane(g, e, x + c * 0.28, y + c * 0.25, c * 0.44, c * 0.5, lit, r);
      }
    }
  },
  panel(g, e, S, r) {
    DRAW.plaster(g, S, r); const c = S / 4;
    for (let f = 0; f < 4; f++) for (let b = 0; b < 4; b++) {
      const x = b * c, y = S - (f + 1) * c;
      if (b % 2) { g.fillStyle = grey(110, 0.35); g.fillRect(x, y, c, c); g.fillStyle = grey(255, 0.5); g.fillRect(x + 6, y + c * 0.62, c - 12, c * 0.3); }
      g.fillStyle = grey(70, 0.4); g.fillRect(x, y, 2, c); g.fillRect(x, y, c, 2.5);
      windowPane(g, e, x + c * 0.16, y + c * 0.18, c * 0.68, c * 0.42, r() < 0.48, r);
      if (b % 2) { g.fillStyle = grey(235); g.fillRect(x + 4, y + c * 0.64, c - 8, c * 0.26); g.fillStyle = grey(60, 0.3); for (let i = 0; i < 8; i++) g.fillRect(x + 8 + i * (c - 16) / 8, y + c * 0.66, 2, c * 0.22); }
    }
  },
  church(g, e, S, r) {
    DRAW.plaster(g, S, r); const c = S / 4, m = S / 34; // pixels per metre vertically
    for (let b = 0; b < 4; b++) for (const [y0, h] of [[1.8, 3.8], [12.5, 2.6]]) {
      const x = b * c + c * 0.32, w = c * 0.36, top = S - (y0 + h) * m, H = h * m;
      const arch = (q, o) => { q.beginPath(); q.moveTo(x - o, top + H + o); q.lineTo(x - o, top + w * 0.3); q.quadraticCurveTo(x - o, top - o, x + w / 2, top - w * 0.12 - o); q.quadraticCurveTo(x + w + o, top - o, x + w + o, top + w * 0.3); q.lineTo(x + w + o, top + H + o); q.fill(); };
      g.fillStyle = grey(200); arch(g, 4); g.fillStyle = '#d89a3e'; arch(g, 0); e.fillStyle = '#c8812c'; arch(e, 0);
      for (let i = 1; i < 4; i++) { g.fillStyle = 'rgba(60,40,60,.75)'; e.fillStyle = '#000'; g.fillRect(x + (i * w) / 4 - 1, top - 6, 2, H + 6); e.fillRect(x + (i * w) / 4 - 1, top - 6, 2, H + 6); g.fillRect(x, top + (i * H) / 4, w, 1.5); }
    }
  },
};

export function createMaterials(maxAniso) {
  const mats = {}, textures = [];
  const keep = (t) => { t.anisotropy = maxAniso; textures.push(t); return t; };
  let seed = 1;
  for (const name of Object.keys(DRAW)) {
    const S = 256, [c, g] = canvas(S);
    DRAW[name](g, S, rng(seed++ * 31));
    mats[name] = new THREE.MeshLambertMaterial({ map: keep(texture(c)), vertexColors: true });
  }
  for (const name of Object.keys(FACADE)) {
    const S = name === 'church' ? 512 : 768, [c, g] = canvas(S), [d, e] = canvas(S);
    e.fillStyle = '#000'; e.fillRect(0, 0, S, S);
    FACADE[name](g, e, S, rng(seed++ * 31));
    const emissiveIntensity = name === 'church' ? 0.95 : 1.35;
    mats[name] = new THREE.MeshLambertMaterial({ map: keep(texture(c)), emissiveMap: keep(texture(d)), emissive: 0xffe2b8, emissiveIntensity, vertexColors: true });
  }
  return { mats, textures };
}

/** Packs all sign texts into one canvas; returns the texture and a uv rectangle per sign. */
export function signAtlas(signs) {
  const W = 2048, H = 1024, [c, g] = canvas(W, H), rects = [];
  let x = 0, y = 0, row = 0;
  for (const s of signs) {
    const ppm = Math.min(120, 700 / s.w), w = Math.ceil(s.w * ppm), h = Math.ceil(s.h * ppm);
    if (x + w + 4 > W) { x = 0; y += row + 4; row = 0; }
    g.fillStyle = s.bg; g.fillRect(x, y, w, h);
    const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, 'rgba(255,255,255,.16)'); q.addColorStop(1, 'rgba(0,0,0,.2)'); g.fillStyle = q; g.fillRect(x, y, w, h);
    g.strokeStyle = s.fg; g.lineWidth = Math.max(2, h * 0.035); const m = h * 0.08; g.strokeRect(x + m, y + m, w - 2 * m, h - 2 * m);
    g.fillStyle = s.fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const lines = s.h > 2 && s.text.includes(' ') ? split(s.text) : [s.text];
    let size = (h * 0.62) / lines.length;
    g.font = `800 ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
    const widest = Math.max(...lines.map((t) => g.measureText(t).width));
    if (widest > w * 0.88) { size *= (w * 0.88) / widest; g.font = `800 ${size}px "Trebuchet MS", "Segoe UI", sans-serif`; }
    lines.forEach((t, i) => g.fillText(t, x + w / 2, y + h / 2 + (i - (lines.length - 1) / 2) * size * 1.15 + size * 0.04));
    rects.push([(x + 1) / W, 1 - (y + h - 1) / H, (x + w - 1) / W, 1 - (y + 1) / H]);
    x += w + 4; row = Math.max(row, h);
  }
  return { texture: texture(c, { repeat: false }), rects };
}
function split(t) { const w = t.split(' '); let i = Math.ceil(w.length / 2); return [w.slice(0, i).join(' '), w.slice(i).join(' ')]; }

/** Foliage atlas: 2x2 cells. (0,1) leaf cluster, (1,1) twigs, (0,0) fern frond, (1,0) solid white. */
export function leafAtlas() {
  const S = 512, h = S / 2, [c, g] = canvas(S), r = rng(9);
  const leaf = (x, y, a, l, w, v) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = grey(v); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.4, -w, l, 0); g.quadraticCurveTo(l * 0.4, w, 0, 0); g.fill(); g.strokeStyle = grey(v * 0.75); g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.9, 0); g.stroke(); g.restore(); };
  for (let i = 0; i < 120; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * h * 0.34; leaf(h / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, a + (r() - 0.5) * 1.4, 26 + r() * 16, 8 + r() * 5, 165 + r() * 90); }
  g.save(); g.beginPath(); g.rect(h, 0, h, h); g.clip();
  for (let i = 0; i < 60; i++) { const a = r() * 6.28, x = h * 1.5 + (r() - 0.5) * 60, y = h / 2 + (r() - 0.5) * 60, l = 50 + r() * 55; g.strokeStyle = grey(140 + r() * 80); g.lineWidth = 2 + r() * 2.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); for (let q = 0; q < 3; q++) leaf(x + Math.cos(a) * l * (0.4 + q * 0.2), y + Math.sin(a) * l * (0.4 + q * 0.2), a + (q % 2 ? 0.8 : -0.8), 20, 6, 180 + r() * 70); }
  g.restore();
  g.fillStyle = grey(190); g.fillRect(h / 2 - 3, h + 4, 6, h - 8);
  for (let i = 0; i < 24; i++) { const y = S - 12 - i * (h - 26) / 24, l = Math.sin(Math.min(1, (i + 3) / 14) * 1.57) * (1 - i / 26) * h * 0.5 + 8; leaf(h / 2, y, -0.45, l, 6, 200 + r() * 50); leaf(h / 2, y, Math.PI + 0.45, l, 6, 200 + r() * 50); }
  g.fillStyle = '#fff'; g.fillRect(h + 2, h + 2, h - 4, h - 4);
  return texture(c, { repeat: false });
}
export const CELL = { leaf: [0.01, 0.51, 0.49, 0.99], twig: [0.51, 0.51, 0.99, 0.99], fern: [0.01, 0.01, 0.49, 0.49], solid: [0.75, 0.25, 0.75, 0.25] };

/** Tileable grey noise used for ground detail. */
export function noiseTexture() {
  const S = 256, [c, g] = canvas(S), r = rng(5);
  g.fillStyle = grey(128); g.fillRect(0, 0, S, S);
  speckle(g, 700, S, r, { a: 0.14, min: 8, max: 40 }); speckle(g, 5000, S, r, { a: 0.35, max: 4 }); speckle(g, 6000, S, r, { a: 0.5, max: 1.6 });
  return texture(c, { srgb: false });
}
