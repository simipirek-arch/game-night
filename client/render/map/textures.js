// Procedural PBR textures (albedo + normal + roughness) and atlases for maps.
// Generated lazily for only the materials each map uses; readback canvases use willReadFrequently for fast load times.
import * as THREE from 'three';
import { rng } from '../../../shared/rng.js';

export function canvas(w, h = w, readback = false) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', readback ? { willReadFrequently: true } : undefined)];
}
export const css = (c, a = 1) => {
  const n = new THREE.Color(c).getHex();
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
const grey = (v, a = 1) => `rgba(${Math.round(v)},${Math.round(v)},${Math.round(v)},${a})`;

export function texture(c, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}

/** Converts a grayscale height RGBA buffer into a seamless tangent-space normal map DataTexture (single readback). */
export function heightDataToNormal(src, S, strength = 2.2, aniso = 8) {
  const out = new Uint8Array(S * S * 4);
  const mask = S - 1;
  const k = strength / 255;
  for (let y = 0; y < S; y++) {
    const yu = ((y - 1) & mask) * S;
    const yc = y * S;
    const yd = ((y + 1) & mask) * S;
    for (let x = 0; x < S; x++) {
      const xl = (x - 1) & mask;
      const xr = (x + 1) & mask;
      const hL = src[(yc + xl) * 4];
      const hR = src[(yc + xr) * 4];
      const hU = src[(yu + x) * 4];
      const hD = src[(yd + x) * 4];
      const nx = (hL - hR) * k;
      const ny = (hD - hU) * k;
      const nz = 1.0;
      const inv = 1.0 / Math.hypot(nx, ny, nz);
      const o = (yc + x) * 4;
      out[o] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      out[o + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      out[o + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      out[o + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(out, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.flipY = true;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

export function heightCanvasToNormal(hc, S, strength = 2.2, aniso = 8) {
  return heightDataToNormal(hc.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, S, S).data, S, strength, aniso);
}

/** Fine speckles that wrap seamlessly around tile edges. */
function speckle(g, n, size, r, { lo = 0, hi = 255, a = 0.06, min = 1, max = 4 } = {}) {
  for (let i = 0; i < n; i++) {
    const x = r() * size, y = r() * size, s = min + r() * (max - min);
    g.fillStyle = grey(r() < 0.5 ? lo : hi, a * r());
    for (const dx of [0, -size]) {
      for (const dy of [0, -size]) {
        if (s < 3) g.fillRect(x + dx, y + dy, s, s);
        else if (x + dx + s > 0 && y + dy + s > 0) {
          g.beginPath();
          g.ellipse(x + dx + s / 2, y + dy + s / 2, s / 2, s * 0.42, x, 0, 7);
          g.fill();
        }
      }
    }
  }
}

// Each PBR generator draws into: g (albedo), h (height), ro (roughness 0..255).
const PBR_DRAW = {
  /** Loose broken stone, as under rails. Tileable. */
  ballast(g, h, ro, S, r) {
    g.fillStyle = grey(70); g.fillRect(0, 0, S, S); h.fillStyle = grey(20); h.fillRect(0, 0, S, S); ro.fillStyle = grey(235); ro.fillRect(0, 0, S, S);
    for (let i = 0; i < 620; i++) {
      const x = r() * S, y = r() * S, q = 5 + r() * 8, n = 5 + Math.floor(r() * 3), a0 = r() * 6.28, v = 120 + r() * 120, e = 70 + (i / 620) * 150, rad = Array.from({ length: n }, () => q * (0.7 + r() * 0.5));
      for (const dx of [0, -S, S]) for (const dy of [0, -S, S]) { if (x + dx < -14 || x + dx > S + 14 || y + dy < -14 || y + dy > S + 14) continue; for (const [c, w] of [[g, v], [h, e]]) { const l = c.createLinearGradient(x + dx - q, y + dy - q, x + dx + q, y + dy + q); l.addColorStop(0, grey(Math.min(255, w * 1.15))); l.addColorStop(1, grey(w * 0.7)); c.fillStyle = l; c.beginPath(); rad.forEach((d, j) => { const a = a0 + (j / n) * 6.283; c.lineTo(x + dx + Math.cos(a) * d, y + dy + Math.sin(a) * d); }); c.fill(); } }
    }
  },
  plain(g, h, ro, S, r) {
    g.fillStyle = grey(248); g.fillRect(0, 0, S, S);
    speckle(g, 500, S, r, { lo: 222, hi: 255, a: 0.035, min: 1, max: 2.5 });
    h.fillStyle = grey(128); h.fillRect(0, 0, S, S);
    speckle(h, 500, S, r, { lo: 112, hi: 144, a: 0.14, min: 1, max: 2.5 });
    ro.fillStyle = grey(168); ro.fillRect(0, 0, S, S);
    speckle(ro, 250, S, r, { lo: 148, hi: 192, a: 0.18, min: 1.5, max: 4 });
  },
  // Subtle fine-grained stucco plaster with NO large blotches
  plaster(g, h, ro, S, r) {
    g.fillStyle = grey(244); g.fillRect(0, 0, S, S);
    speckle(g, 2800, S, r, { lo: 215, hi: 255, a: 0.055, min: 0.8, max: 2.0 });
    speckle(g, 600, S, r, { lo: 224, hi: 252, a: 0.03, min: 2.5, max: 5 });
    h.fillStyle = grey(128); h.fillRect(0, 0, S, S);
    speckle(h, 3000, S, r, { lo: 88, hi: 168, a: 0.25, min: 1, max: 2.2 });
    ro.fillStyle = grey(222); ro.fillRect(0, 0, S, S);
    speckle(ro, 800, S, r, { lo: 204, hi: 242, a: 0.22, min: 1, max: 3.5 });
  },
  concrete(g, h, ro, S, r) {
    g.fillStyle = grey(232); g.fillRect(0, 0, S, S);
    speckle(g, 2400, S, r, { lo: 180, hi: 252, a: 0.08, min: 1, max: 2.5 });
    h.fillStyle = grey(140); h.fillRect(0, 0, S, S);
    speckle(h, 2400, S, r, { lo: 80, hi: 175, a: 0.22, min: 1, max: 3 });
    ro.fillStyle = grey(224); ro.fillRect(0, 0, S, S);
    speckle(ro, 600, S, r, { lo: 196, hi: 246, a: 0.2, min: 2, max: 6 });
    for (const p of [0, S / 2]) {
      g.fillStyle = grey(120, 0.35); g.fillRect(p, 0, 2, S); g.fillRect(0, p, S, 2);
      h.fillStyle = grey(55); h.fillRect(p, 0, 2, S); h.fillRect(0, p, S, 2);
      ro.fillStyle = grey(248); ro.fillRect(p, 0, 2, S); ro.fillRect(0, p, S, 2);
    }
    for (const x of [S * 0.25, S * 0.75]) for (const y of [S * 0.25, S * 0.75]) {
      g.fillStyle = grey(100, 0.45); g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fill();
      h.fillStyle = grey(40); h.beginPath(); h.arc(x, y, 2.4, 0, 7); h.fill();
    }
  },
  brick(g, h, ro, S, r) {
    g.fillStyle = 'rgb(198,192,182)'; g.fillRect(0, 0, S, S);
    h.fillStyle = grey(36); h.fillRect(0, 0, S, S);
    ro.fillStyle = grey(244); ro.fillRect(0, 0, S, S);
    const rows = 12, rh = S / rows, rw = S / 5;
    for (let j = 0; j < rows; j++) {
      for (let i = -1; i <= 5; i++) {
        const bx = i * rw + (j % 2) * (rw * 0.5) + 2, by = j * rh + 2, bw = rw - 4, bh = rh - 4;
        const pick = r();
        let R, G, B;
        if (pick < 0.14) { R = 178 + r() * 24; G = 158 + r() * 22; B = 148 + r() * 20; }
        else if (pick < 0.34) { R = 224 + r() * 22; G = 202 + r() * 20; B = 178 + r() * 18; }
        else { R = 212 + r() * 34; G = 188 + r() * 28; B = 176 + r() * 24; }
        g.fillStyle = `rgb(${R | 0},${G | 0},${B | 0})`;
        g.beginPath(); g.roundRect(bx, by, bw, bh, 1.8); g.fill();
        const hi = 175 + r() * 55;
        h.fillStyle = grey(hi);
        h.beginPath(); h.roundRect(bx + 0.6, by + 0.6, bw - 1.2, bh - 1.2, 2); h.fill();
        h.strokeStyle = grey(hi * 0.65); h.lineWidth = 1.5; h.stroke();
        ro.fillStyle = grey(182 + r() * 36);
        ro.fillRect(bx, by, bw, bh);
      }
    }
    speckle(g, 1400, S, r, { lo: 120, hi: 248, a: 0.08, min: 1, max: 2.5 });
    speckle(h, 1400, S, r, { lo: 80, hi: 220, a: 0.16, min: 1, max: 2.5 });
  },
  // Cut masonry stone for temple, ruins, columns, city stone walls
  stone(g, h, ro, S, r) {
    g.fillStyle = grey(128); g.fillRect(0, 0, S, S);
    h.fillStyle = grey(30); h.fillRect(0, 0, S, S);
    ro.fillStyle = grey(244); ro.fillRect(0, 0, S, S);
    const rows = 5, rh = S / rows;
    for (let j = 0; j < rows; j++) {
      const n = 3 + (j % 2), rw = S / n, off = r() * rw;
      for (let i = -1; i <= n; i++) {
        const v = 192 + r() * 52, x = i * rw + off;
        const greenTint = r() < 0.25 ? 1.03 : 0.99;
        g.fillStyle = `rgb(${(v * 0.99) | 0},${Math.min(255, (v * greenTint) | 0)},${(v * 0.94) | 0})`;
        g.beginPath(); g.roundRect(x + 2.5, j * rh + 2.5, rw - 5, rh - 5, 6); g.fill();
        const hi = 168 + r() * 58;
        h.fillStyle = grey(hi);
        h.beginPath(); h.roundRect(x + 3.5, j * rh + 3.5, rw - 7, rh - 7, 6); h.fill();
        h.strokeStyle = grey(hi * 0.58); h.lineWidth = 3; h.stroke();
        ro.fillStyle = grey(188 + r() * 44);
        ro.fillRect(x + 2, j * rh + 2, rw - 4, rh - 4);
      }
    }
    speckle(g, 1600, S, r, { lo: 90, hi: 250, a: 0.11, min: 1, max: 3.2 });
    speckle(h, 1800, S, r, { lo: 60, hi: 230, a: 0.22, min: 1, max: 3.5 });
  },
  // Natural stratified cliff & boulder rock WITHOUT rectangular block joints: layered sedimentary cracks + rough grain
  cliffRock(g, h, ro, S, r) {
    PBR_DRAW.boulder(g, h, ro, S, r);
    // A few broad, uneven beds; many thin parallel lines would look like planks
    for (let j = 0; j < 4; j++) {
      const y0 = (j + r() * 0.6) * (S / 4), t = 10 + r() * 22, ph = r() * 6.283, v = r() < 0.5 ? 70 : 215;
      g.fillStyle = grey(v, 0.13); h.fillStyle = grey(v, 0.3);
      for (const dy of [0, -S, S]) for (const c of [g, h]) {
        const edge = (x, k) => Math.sin((x / S) * 6.283 + ph + k) * 9 + Math.sin((x / S) * 18.85 + ph * 2 + k) * 4 + Math.sin((x / S) * 44 - ph) * 2;
        c.beginPath();
        for (let x = 0; x <= S; x += 8) c.lineTo(x, y0 + dy + edge(x, 0));
        for (let x = S; x >= 0; x -= 8) c.lineTo(x, y0 + dy + t + edge(x, 1.5));
        c.fill();
      }
    }
  },
  // Broken stone: tilted facets in three sizes (the nearest random point owns a flat, slanted piece), so it looks chiselled
  boulder(g, h, ro, S, r) {
    ro.fillStyle = grey(225); ro.fillRect(0, 0, S, S);
    const octaves = [[4, 1], [9, 0.5], [21, 0.24]].map(([n, amp]) => ({ n, amp, p: Array.from({ length: n * n }, () => [r(), r(), r() - 0.5, (r() - 0.5) * 1.5, (r() - 0.5) * 1.5]) }));
    const gi = g.createImageData(S, S), hi = h.createImageData(S, S);
    for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i += 4) {
      let v = 0, tone = 0;
      // the borders between the pieces waver a little; whole waves keep the tile seamless
      const wx = x / S + 0.012 * Math.sin((y / S) * 25.13) + 0.006 * Math.sin((y / S) * 69.1), wy = y / S + 0.012 * Math.sin((x / S) * 25.13 + 2) + 0.006 * Math.sin((x / S) * 62.8);
      for (const { n, amp, p } of octaves) {
        const u = wx * n, w = wy * n, cx = Math.floor(u), cy = Math.floor(w);
        let best = 9, q = null, bx = 0, by = 0;
        for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
          const c = p[((cy + j + n) % n) * n + ((cx + k + n) % n)], dx = u - cx - k - c[0], dy = w - cy - j - c[1], d = dx * dx + dy * dy;
          if (d < best) { best = d; q = c; bx = dx; by = dy; }
        }
        v += amp * (q[2] + q[3] * bx + q[4] * by); tone += amp * q[2];
      }
      const c = 164 + tone * 46 + v * 26, e = 128 + v * 78;
      gi.data[i] = c + 2; gi.data[i + 1] = c; gi.data[i + 2] = c - 5; gi.data[i + 3] = 255;
      hi.data[i] = hi.data[i + 1] = hi.data[i + 2] = e; hi.data[i + 3] = 255;
    }
    g.putImageData(gi, 0, 0); h.putImageData(hi, 0, 0);
    speckle(g, 2600, S, r, { lo: 60, hi: 228, a: 0.16, min: 1, max: 2.4 });
    speckle(h, 2400, S, r, { lo: 60, hi: 215, a: 0.16, min: 1, max: 2.6 });
  },
  moss(g, h, ro, S, r) {
    // Weathered dark limestone base with uneven crevices
    g.fillStyle = 'rgb(138,134,116)'; g.fillRect(0, 0, S, S);
    h.fillStyle = grey(96); h.fillRect(0, 0, S, S);
    ro.fillStyle = grey(224); ro.fillRect(0, 0, S, S);
    // Faint irregular stone slabs underneath
    const rows = 4, rh = S / rows;
    for (let j = 0; j < rows; j++) {
      const n = 3 + (j % 2), rw = S / n, off = r() * rw;
      for (let i = -1; i <= n; i++) {
        const v = 138 + r() * 34, x = i * rw + off;
        g.fillStyle = `rgb(${v | 0},${(v * 0.99) | 0},${(v * 0.86) | 0})`;
        g.fillRect(x + 2, j * rh + 2, rw - 4, rh - 4);
        h.fillStyle = grey(118 + r() * 44);
        h.fillRect(x + 2, j * rh + 2, rw - 4, rh - 4);
      }
    }
    // Irregular dark earthy forest-moss clumps (low saturation, varied olive/peat/dark-green)
    for (let i = 0; i < 95; i++) {
      const x = r() * S, y = r() * S, rx = 5 + r() * 19, ry = 4 + r() * 15, a = r() * 3.14;
      const dark = r() < 0.45;
      const mr = (dark ? 62 : 84) + r() * 28;
      const mg = (dark ? 82 : 108) + r() * 30;
      const mb = (dark ? 48 : 62) + r() * 20;
      g.fillStyle = `rgba(${mr | 0},${mg | 0},${mb | 0},${0.38 + r() * 0.44})`;
      h.fillStyle = grey(165 + r() * 75, 0.55);
      ro.fillStyle = grey(248, 0.8);
      for (const dx of [0, -S, S]) for (const dy of [0, -S, S]) {
        if (x + dx + rx < 0 || x + dx - rx > S || y + dy + ry < 0 || y + dy - ry > S) continue;
        g.beginPath(); g.ellipse(x + dx, y + dy, rx, ry, a, 0, 7); g.fill();
        h.beginPath(); h.ellipse(x + dx, y + dy, rx * 0.85, ry * 0.85, a, 0, 7); h.fill();
        ro.beginPath(); ro.ellipse(x + dx, y + dy, rx, ry, a, 0, 7); ro.fill();
      }
    }
    // Fine mossy turf & soil granules for rich close-up tactile detail
    speckle(g, 2800, S, r, { lo: 38, hi: 162, a: 0.22, min: 1, max: 2.8 });
    speckle(h, 2800, S, r, { lo: 75, hi: 245, a: 0.32, min: 1, max: 3.2 });
  },
  wood(g, h, ro, S, r) {
    const n = 6, pw = S / n;
    ro.fillStyle = grey(196); ro.fillRect(0, 0, S, S);
    for (let i = 0; i < n; i++) {
      const v = 206 + r() * 42;
      g.fillStyle = `rgb(${v | 0},${(v * 0.96) | 0},${(v * 0.9) | 0})`;
      g.fillRect(0, i * pw, S, pw);
      h.fillStyle = grey(170 + r() * 30);
      h.fillRect(0, i * pw + 2, S, pw - 4);
      ro.fillStyle = grey(176 + r() * 36);
      ro.fillRect(0, i * pw, S, pw);
      for (let q = 0; q < 18; q++) {
        const y0 = i * pw + 3 + r() * (pw - 6);
        g.strokeStyle = grey(95, 0.06 + r() * 0.08); g.lineWidth = 1 + r() * 1.4;
        h.strokeStyle = grey(115, 0.22); h.lineWidth = 1;
        g.beginPath(); h.beginPath();
        g.moveTo(0, y0); h.moveTo(0, y0);
        const amp = (r() - 0.5) * 4;
        g.bezierCurveTo(S * 0.33, y0 + amp, S * 0.66, y0 - amp, S, y0);
        h.bezierCurveTo(S * 0.33, y0 + amp, S * 0.66, y0 - amp, S, y0);
        g.stroke(); h.stroke();
      }
      g.fillStyle = grey(48, 0.55); g.fillRect(0, i * pw, S, 2.5);
      h.fillStyle = grey(24); h.fillRect(0, i * pw, S, 3);
      ro.fillStyle = grey(246); ro.fillRect(0, i * pw, S, 3);
      const jx = r() * S;
      g.fillStyle = grey(55, 0.45); g.fillRect(jx, i * pw, 2.5, pw);
      h.fillStyle = grey(30); h.fillRect(jx, i * pw, 2.5, pw);
    }
  },
  logs(g, h, ro, S, r) {
    const n = 6, pw = S / n;
    ro.fillStyle = grey(228); ro.fillRect(0, 0, S, S);
    for (let i = 0; i < n; i++) {
      const q = g.createLinearGradient(0, i * pw, 0, (i + 1) * pw);
      q.addColorStop(0, grey(112)); q.addColorStop(0.32, grey(242)); q.addColorStop(0.72, grey(206)); q.addColorStop(1, grey(76));
      g.fillStyle = q; g.fillRect(0, i * pw, S, pw + 1);
      const hq = h.createLinearGradient(0, i * pw, 0, (i + 1) * pw);
      hq.addColorStop(0, grey(20)); hq.addColorStop(0.45, grey(225)); hq.addColorStop(1, grey(20));
      h.fillStyle = hq; h.fillRect(0, i * pw, S, pw + 1);
      for (let k = 0; k < 20; k++) {
        const x = r() * S, y = i * pw + 3 + r() * (pw - 6), len = 18 + r() * 55;
        g.fillStyle = grey(58, 0.18 + r() * 0.14); g.fillRect(x, y, len, 1.6);
        h.fillStyle = grey(35, 0.55); h.fillRect(x, y, len, 2);
      }
    }
    speckle(h, 900, S, r, { lo: 60, hi: 230, a: 0.18, min: 1, max: 3 });
  },
  metal(g, h, ro, S, r) {
    const ribs = 8, rw = S / ribs;
    for (let x = 0; x < S; x += rw) {
      const q = g.createLinearGradient(x, 0, x + rw, 0);
      q.addColorStop(0, grey(182)); q.addColorStop(0.25, grey(242)); q.addColorStop(0.55, grey(226)); q.addColorStop(1, grey(164));
      g.fillStyle = q; g.fillRect(x, 0, rw, S);
      const hq = h.createLinearGradient(x, 0, x + rw, 0);
      hq.addColorStop(0, grey(45)); hq.addColorStop(0.22, grey(220)); hq.addColorStop(0.65, grey(220)); hq.addColorStop(1, grey(45));
      h.fillStyle = hq; h.fillRect(x, 0, rw, S);
    }
    ro.fillStyle = grey(108); ro.fillRect(0, 0, S, S);
    speckle(ro, 500, S, r, { lo: 86, hi: 148, a: 0.24, min: 2, max: 8 });
    for (let i = 0; i < 40; i++) {
      const x = r() * S, y = r() * S, w = 3 + r() * 14, len = 12 + r() * 44;
      g.fillStyle = `rgba(135,96,74,${0.12 + r() * 0.16})`; g.fillRect(x, y, w, len);
      ro.fillStyle = grey(220, 0.45 + r() * 0.35); ro.fillRect(x, y, w, len);
      h.fillStyle = grey(118, 0.25); h.fillRect(x, y, w, len);
    }
    speckle(g, 700, S, r, { lo: 130, hi: 245, a: 0.08, min: 1, max: 3 });
  },
  roof(g, h, ro, S, r) {
    const rows = 8, rh = S / rows, rw = S / 8;
    h.fillStyle = grey(60); h.fillRect(0, 0, S, S);
    ro.fillStyle = grey(196); ro.fillRect(0, 0, S, S);
    for (let j = 0; j < rows; j++) {
      for (let i = -1; i < 9; i++) {
        const v = 194 + r() * 46, x = i * rw + (j % 2) * (rw * 0.5);
        g.fillStyle = `rgb(${v | 0},${(v * 0.96) | 0},${(v * 0.92) | 0})`;
        g.fillRect(x, j * rh, rw, rh);
        g.fillStyle = grey(36, 0.34); g.fillRect(x, j * rh, 1.5, rh); g.fillRect(x, j * rh + rh - 4, rw, 4);
        const hq = h.createLinearGradient(0, j * rh, 0, (j + 1) * rh);
        hq.addColorStop(0, grey(70)); hq.addColorStop(0.82, grey(220)); hq.addColorStop(1, grey(30));
        h.fillStyle = hq; h.fillRect(x + 1, j * rh, rw - 2, rh);
        ro.fillStyle = grey(180 + r() * 44); ro.fillRect(x, j * rh, rw, rh);
      }
    }
    speckle(g, 400, S, r, { lo: 120, hi: 240, a: 0.08, min: 1, max: 4 });
  },
  cloth(g, h, ro, S, r) {
    g.fillStyle = grey(242); g.fillRect(0, 0, S, S);
    h.fillStyle = grey(128); h.fillRect(0, 0, S, S);
    ro.fillStyle = grey(236); ro.fillRect(0, 0, S, S);
    for (let i = 0; i < S; i += 4) {
      g.fillStyle = grey(140, 0.1); g.fillRect(i, 0, 1.2, S); g.fillRect(0, i, S, 1.2);
      h.fillStyle = grey(168, 0.5); h.fillRect(i, 0, 1.5, S); h.fillRect(0, i, S, 1.5);
    }
    speckle(g, 200, S, r, { lo: 190, hi: 255, a: 0.05, min: 2, max: 6 });
  },
  crate(g, h, ro, S, r) {
    PBR_DRAW.wood(g, h, ro, S, r);
    const w = S * 0.13;
    g.fillStyle = grey(245); h.fillStyle = grey(228); ro.fillStyle = grey(188);
    for (const a of [[0, 0, S, w], [0, S - w, S, w], [0, 0, w, S], [S - w, 0, w, S]]) {
      g.fillRect(...a); h.fillRect(...a); ro.fillRect(...a);
    }
    g.strokeStyle = grey(240); g.lineWidth = w; g.beginPath(); g.moveTo(w, S - w); g.lineTo(S - w, w); g.stroke();
    h.strokeStyle = grey(212); h.lineWidth = w; h.beginPath(); h.moveTo(w, S - w); h.lineTo(S - w, w); h.stroke();
    g.strokeStyle = grey(50, 0.45); g.lineWidth = 2; g.strokeRect(w, w, S - 2 * w, S - 2 * w); g.strokeRect(1, 1, S - 2, S - 2);
    h.strokeStyle = grey(40); h.lineWidth = 2.5; h.strokeRect(w, w, S - 2 * w, S - 2 * w);
    for (const x of [w / 2, S - w / 2]) for (const y of [w / 2, S - w / 2]) {
      g.fillStyle = grey(60, 0.7); g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill();
      h.fillStyle = grey(252); h.beginPath(); h.arc(x, y, 3, 0, 7); h.fill();
    }
  },
  fencePanel(g, h, ro, S, r) {
    PBR_DRAW.plaster(g, h, ro, S, r);
    const n = 5, rh = S / n;
    for (let j = 0; j < n; j++) {
      g.fillStyle = grey(75, 0.38); g.fillRect(0, j * rh, S, 3);
      h.fillStyle = grey(42); h.fillRect(0, j * rh, S, 3);
      for (let i = 0; i < 6; i++) {
        g.fillStyle = grey(150, 0.14); g.fillRect(i * S / 6 + 10, j * rh + 10, S / 6 - 18, rh - 20);
        h.fillStyle = grey(88); h.fillRect(i * S / 6 + 10, j * rh + 10, S / 6 - 18, rh - 20);
      }
    }
    g.fillStyle = grey(222); g.fillRect(0, 0, S * 0.07, S);
    h.fillStyle = grey(210); h.fillRect(0, 0, S * 0.07, S);
  },
};

function drawWindowPane(g, e, h, ro, x, y, w, hgt, lit, r, frame = '#f4f1ea') {
  const stain = g.createLinearGradient(0, y + hgt + 4, 0, y + hgt + 22);
  stain.addColorStop(0, 'rgba(60,55,50,0.16)');
  stain.addColorStop(1, 'rgba(60,55,50,0)');
  g.fillStyle = stain;
  g.fillRect(x - 2, y + hgt + 4, w + 4, 18);

  g.fillStyle = frame; g.fillRect(x - 4, y - 4, w + 8, hgt + 8);
  h.fillStyle = grey(215); h.fillRect(x - 4, y - 4, w + 8, hgt + 8);
  ro.fillStyle = grey(210); ro.fillRect(x - 4, y - 4, w + 8, hgt + 8);

  h.fillStyle = grey(48); h.fillRect(x, y, w, hgt);
  ro.fillStyle = grey(22); ro.fillRect(x, y, w, hgt);

  const q = g.createLinearGradient(x, y, x, y + hgt);
  if (lit) { q.addColorStop(0, '#fff4cf'); q.addColorStop(0.55, '#ffd480'); q.addColorStop(1, '#dc8634'); }
  else { q.addColorStop(0, '#7c9eb8'); q.addColorStop(0.45, '#3d5670'); q.addColorStop(1, '#203042'); }
  g.fillStyle = q; g.fillRect(x, y, w, hgt);

  if (lit) {
    const topC = ['#ffe8ae', '#ffd789', '#ffedb8', '#ffc974'][Math.floor(r() * 4)];
    const botC = ['#e88f38', '#cf7528', '#e49f46', '#c66424'][Math.floor(r() * 4)];
    const eg = e.createLinearGradient(x, y, x, y + hgt);
    eg.addColorStop(0, topC); eg.addColorStop(1, botC);
    e.fillStyle = eg; e.fillRect(x, y, w, hgt);
    if (r() < 0.72) {
      const sh = hgt * (0.2 + r() * 0.16), sx = x + w * (0.15 + r() * 0.45), sw = w * (0.2 + r() * 0.25);
      g.fillStyle = 'rgba(72,38,20,0.42)'; g.fillRect(sx, y + hgt - sh, sw, sh);
      e.fillStyle = 'rgba(35,14,4,0.58)'; e.fillRect(sx, y + hgt - sh, sw, sh);
    }
    if (r() < 0.65) {
      g.fillStyle = 'rgba(145,68,42,0.48)'; g.fillRect(x, y, w * 0.2, hgt); g.fillRect(x + w * 0.8, y, w * 0.2, hgt);
      e.fillStyle = 'rgba(62,18,0,0.62)'; e.fillRect(x, y, w * 0.2, hgt); e.fillRect(x + w * 0.8, y, w * 0.2, hgt);
    }
  } else {
    g.fillStyle = 'rgba(14,22,34,0.45)'; g.fillRect(x + w * 0.14, y + hgt * 0.16, w * 0.72, hgt * 0.68);
    g.fillStyle = 'rgba(180,210,235,0.16)';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + w * 0.65, y); g.lineTo(x, y + hgt * 0.7); g.closePath(); g.fill();
  }

  g.fillStyle = frame; g.fillRect(x + w / 2 - 1.5, y, 3, hgt); g.fillRect(x, y + hgt * 0.35, w, 3);
  h.fillStyle = grey(196); h.fillRect(x + w / 2 - 1.5, y, 3, hgt); h.fillRect(x, y + hgt * 0.35, w, 3);
  ro.fillStyle = grey(200); ro.fillRect(x + w / 2 - 1.5, y, 3, hgt); ro.fillRect(x, y + hgt * 0.35, w, 3);
  e.fillStyle = '#000'; e.fillRect(x + w / 2 - 1.5, y, 3, hgt); e.fillRect(x, y + hgt * 0.35, w, 3);
}

const FACADE = {
  house(g, e, h, ro, S, r) {
    PBR_DRAW.plaster(g, h, ro, S, r);
    const c = S / 4;
    for (let f = 0; f < 4; f++) for (let b = 0; b < 4; b++) {
      const x = b * c, y = S - (f + 1) * c, lit = r() < 0.56;
      if (f === 0) {
        g.fillStyle = grey(185, 0.32); h.fillStyle = grey(75);
        for (let j = 0; j < 5; j++) { g.fillRect(x, y + c * 0.12 + j * c * 0.18, c, 2); h.fillRect(x, y + c * 0.12 + j * c * 0.18, c, 2.5); }
        if (b === 1) {
          g.fillStyle = '#5a3a22'; g.fillRect(x + c * 0.3, y + c * 0.22, c * 0.4, c * 0.78);
          h.fillStyle = grey(90); h.fillRect(x + c * 0.3, y + c * 0.22, c * 0.4, c * 0.78);
          g.fillStyle = '#7b5230'; g.fillRect(x + c * 0.34, y + c * 0.42, c * 0.14, c * 0.5); g.fillRect(x + c * 0.52, y + c * 0.42, c * 0.14, c * 0.5);
          h.fillStyle = grey(160); h.fillRect(x + c * 0.34, y + c * 0.42, c * 0.14, c * 0.5); h.fillRect(x + c * 0.52, y + c * 0.42, c * 0.14, c * 0.5);
          g.fillStyle = e.fillStyle = '#ffd890'; g.fillRect(x + c * 0.34, y + c * 0.26, c * 0.32, c * 0.11); e.fillRect(x + c * 0.34, y + c * 0.26, c * 0.32, c * 0.11);
          ro.fillStyle = grey(28); ro.fillRect(x + c * 0.34, y + c * 0.26, c * 0.32, c * 0.11);
        } else {
          drawWindowPane(g, e, h, ro, x + c * 0.14, y + c * 0.24, c * 0.72, c * 0.5, r() < 0.76, r, '#4a3524');
        }
      } else {
        g.fillStyle = grey(252, 0.85); g.fillRect(x + c * 0.18, y + c * 0.14, c * 0.64, c * 0.07); g.fillRect(x + c * 0.18, y + c * 0.78, c * 0.64, c * 0.06);
        h.fillStyle = grey(235); h.fillRect(x + c * 0.18, y + c * 0.14, c * 0.64, c * 0.07); h.fillRect(x + c * 0.18, y + c * 0.78, c * 0.64, c * 0.06);
        g.fillStyle = grey(40, 0.18); g.fillRect(x + c * 0.18, y + c * 0.84, c * 0.64, c * 0.03);
        drawWindowPane(g, e, h, ro, x + c * 0.28, y + c * 0.25, c * 0.44, c * 0.5, lit, r);
      }
    }
  },
  panel(g, e, h, ro, S, r) {
    PBR_DRAW.plaster(g, h, ro, S, r);
    const c = S / 4;
    for (let f = 0; f < 4; f++) for (let b = 0; b < 4; b++) {
      const x = b * c, y = S - (f + 1) * c;
      if (b % 2) { g.fillStyle = grey(125, 0.28); g.fillRect(x, y, c, c); h.fillStyle = grey(88); h.fillRect(x + 3, y + 3, c - 6, c - 6); }
      g.fillStyle = grey(82, 0.38); g.fillRect(x, y, 2, c); g.fillRect(x, y, c, 2);
      h.fillStyle = grey(40); h.fillRect(x, y, 2.5, c); h.fillRect(x, y, c, 2.5);
      drawWindowPane(g, e, h, ro, x + c * 0.16, y + c * 0.18, c * 0.68, c * 0.42, r() < 0.48, r);
      if (b % 2) {
        g.fillStyle = grey(232); g.fillRect(x + 4, y + c * 0.64, c - 8, c * 0.26);
        h.fillStyle = grey(220); h.fillRect(x + 4, y + c * 0.64, c - 8, c * 0.26);
        g.fillStyle = grey(60, 0.28);
        for (let i = 0; i < 8; i++) g.fillRect(x + 6 + i * (c - 12) / 8, y + c * 0.66, 1.8, c * 0.22);
      }
    }
  },
  church(g, e, h, ro, S, r) {
    PBR_DRAW.plaster(g, h, ro, S, r);
    const c = S / 4, m = S / 34;
    for (let b = 0; b < 4; b++) for (const [y0, hh] of [[1.8, 3.8], [12.5, 2.6]]) {
      const x = b * c + c * 0.32, w = c * 0.36, top = S - (y0 + hh) * m, H = hh * m;
      const arch = (q, o) => {
        q.beginPath(); q.moveTo(x - o, top + H + o); q.lineTo(x - o, top + w * 0.3);
        q.quadraticCurveTo(x - o, top - o, x + w / 2, top - w * 0.12 - o);
        q.quadraticCurveTo(x + w + o, top - o, x + w + o, top + w * 0.3);
        q.lineTo(x + w + o, top + H + o); q.fill();
      };
      g.fillStyle = grey(200); arch(g, 4); h.fillStyle = grey(215); arch(h, 4);
      g.fillStyle = '#d89a3e'; arch(g, 0); e.fillStyle = '#c8812c'; arch(e, 0);
      h.fillStyle = grey(55); arch(h, 0); ro.fillStyle = grey(36); arch(ro, 0);
      for (let i = 1; i < 4; i++) {
        g.fillStyle = 'rgba(60,40,60,.75)'; e.fillStyle = '#000'; h.fillStyle = grey(180);
        g.fillRect(x + (i * w) / 4 - 1, top - 6, 2, H + 6);
        e.fillRect(x + (i * w) / 4 - 1, top - 6, 2, H + 6);
        h.fillRect(x + (i * w) / 4 - 1, top - 6, 2, H + 6);
        g.fillRect(x, top + (i * H) / 4, w, 1.5);
      }
    }
  },
};

export const SNOWY = [0.76, 0.81, 0.9, 0.88, 0.92, 0.98]; // linear, two shades
const MAT_CONFIG = {
  plain:      { size: 128, roughness: 0.72, metalness: 0.04, normalScale: 0.25 },
  plaster:    { size: 256, roughness: 0.92, metalness: 0.0,  normalScale: 0.48, dampBase: true },
  concrete:   { size: 256, roughness: 0.92, metalness: 0.0,  normalScale: 0.65, dampBase: true },
  brick:      { size: 256, roughness: 0.88, metalness: 0.0,  normalScale: 1.2,  dampBase: true, desat: 0.22 },
  stone:      { size: 256, roughness: 0.88, metalness: 0.02, normalScale: 1.15, dampBase: true },
  cliffRock:  { size: 256, roughness: 0.90, metalness: 0.02, normalScale: 1.25, dampBase: true, mossTop: true },
  ballast:    { size: 256, roughness: 0.95, metalness: 0,    normalScale: 1.5 },
  boulder:    { size: 256, roughness: 0.92, metalness: 0, normalScale: 1.2 },
  moss:       { size: 256, roughness: 0.96, metalness: 0.0,  normalScale: 1.15, darkMoss: true },
  wood:       { size: 256, roughness: 0.84, metalness: 0.0,  normalScale: 0.9 },
  logs:       { size: 256, roughness: 0.92, metalness: 0.0,  normalScale: 1.3 },
  metal:      { size: 256, roughness: 0.78, metalness: 0.52, normalScale: 1.0,  dampBase: true, rust: true, desat: 0.26 },
  roof:       { size: 128, roughness: 0.84, metalness: 0.04, normalScale: 1.1 },
  cloth:      { size: 128, roughness: 0.95, metalness: 0.0,  normalScale: 0.45 },
  crate:      { size: 256, roughness: 0.86, metalness: 0.04, normalScale: 0.95 },
  fencePanel: { size: 128, roughness: 0.92, metalness: 0.0,  normalScale: 0.85, dampBase: true },
};

/**
 * Patches a MeshStandardMaterial with world-space anti-tiling macro variation, optional ground-level dampness,
 * subtle rust on metal, moss-from-above on natural cliffRock, and irregular dark mossy breakup on temple moss.
 */
function patchWorldWeathering(mat, macroNoise, cfg, name) {
  const prev = mat.onBeforeCompile;
  const desatBlock = cfg.desat ? `
        float lu = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lu), ${cfg.desat.toFixed(2)} * (0.75 + 0.5 * (1.0 - macro)));` : '';
  const rustBlock = cfg.rust ? `
        float lowMask = 1.0 - smoothstep(0.0, 1.8, vWPos.y);
        float rustMask = smoothstep(0.56, 0.82, mn1 * 0.65 + mn2 * 0.35 + lowMask * 0.25) * 0.32;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.11, 0.06), rustMask);` : '';
  const dampBlock = cfg.dampBase ? `
        float damp = (1.0 - smoothstep(0.0, 0.75, vWPos.y)) * (0.55 + 0.45 * mn1);
        diffuseColor.rgb *= 1.0 - damp * 0.20;` : '';
  const colorPatch = cfg.mossTop ? `
        {
          vec2 muv = abs(vWNrm.y) > 0.65 ? vWPos.xz : vec2(vWPos.x + vWPos.z, vWPos.y);
          float mA = texture2D(uMacroNoise, muv * 0.065).r;
          float mB = texture2D(uMacroNoise, muv.yx * 0.17 + 0.29).r;
          float upMask = smoothstep(0.30, 0.78, vWNrm.y + (mA - 0.5) * 0.48);
          float edgeMoss = ${cfg.edge ? 'smoothstep(5.4, 9.2, vWPos.y) * smoothstep(0.32, 0.74, mA * 0.65 + mB * 0.35)' : '0.0'};
          float mMask = clamp(max(upMask, edgeMoss * 0.85), 0.0, ${cfg.snow ? '0.97' : '0.90'});
          float det = clamp(dot(diffuseColor.rgb, vec3(0.35, 0.45, 0.20)) * 3.4, 0.52, 1.48);
          vec3 mossCol = mix(vec3(${cfg.growth.slice(0, 3)}), vec3(${cfg.growth.slice(3)}), mB) * ${cfg.snow ? 'mix(1.0, det, 0.15)' : 'det'};
          diffuseColor.rgb = mix(diffuseColor.rgb, mossCol, mMask);
        }` : cfg.darkMoss ? `
        {
          float p1 = texture2D(uMacroNoise, vWPos.xz * 0.21).r;
          float p2 = texture2D(uMacroNoise, vWPos.xz * 0.58 + 0.41).r;
          float p3 = texture2D(uMacroNoise, vWPos.xz * 0.075 + 0.13).r;
          float mPatch = smoothstep(0.34, 0.70, p1 * 0.50 + p2 * 0.32 + p3 * 0.18);
          float det = clamp(dot(diffuseColor.rgb, vec3(0.35, 0.45, 0.20)) * 4.4, 0.48, 1.55);
          vec3 bareStone = vec3(0.28, 0.265, 0.205) * det * (0.88 + 0.24 * p3);
          vec3 deepMoss = mix(vec3(0.085, 0.125, 0.048), vec3(0.145, 0.195, 0.072), p2) * det;
          diffuseColor.rgb = mix(bareStone, deepMoss, mPatch);
        }` : '';

  mat.onBeforeCompile = (s, renderer) => {
    if (prev) prev(s, renderer);
    s.uniforms.uMacroNoise = { value: macroNoise };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vec4 wv = modelMatrix * vec4(transformed, 1.0);
        vWPos = wv.xyz;
        vWNrm = normalize(mat3(modelMatrix) * objectNormal);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uMacroNoise;\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 wuv = abs(vWNrm.y) > 0.65 ? vWPos.xz : vec2(vWPos.x + vWPos.z, vWPos.y);
        float mn1 = texture2D(uMacroNoise, wuv * 0.057).r;
        float mn2 = texture2D(uMacroNoise, wuv.yx * 0.019 + 0.37).r;
        float macro = mn1 * 0.55 + mn2 * 0.45;
        diffuseColor.rgb *= mix(0.91, 1.08, macro);${desatBlock}${rustBlock}${dampBlock}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${colorPatch}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float rVar = texture2D(uMacroNoise, (abs(vWNrm.y) > 0.65 ? vWPos.xz : vec2(vWPos.x + vWPos.z, vWPos.y)) * 0.043).r;
        roughnessFactor = clamp(roughnessFactor + (rVar - 0.5) * 0.18, 0.08, 0.98);`);
  };
  mat.customProgramCacheKey = () => `pbr-${name}-${cfg.growth ?? ''}`;
  return mat;
}

/** Glass with procedural 3D parallax fake rooms behind the pane + crisp PMREM sky Fresnel reflections. */
function createFakeRoomGlassMaterial(macroNoise) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xd8e8f4,
    roughness: 0.08,
    metalness: 0.15,
    vertexColors: true,
  });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uMacroNoise = { value: macroNoise };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlassWPos;\nvarying vec3 vGlassWNrm;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vGlassWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vGlassWNrm = normalize(mat3(modelMatrix) * objectNormal);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uMacroNoise;\nvarying vec3 vGlassWPos;\nvarying vec3 vGlassWNrm;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 Vw = normalize(vGlassWPos - cameraPosition);
        vec3 Nw = normalize(vGlassWNrm);
        float ndv = clamp(abs(dot(-Vw, Nw)), 0.0, 1.0);
        float fresnel = 0.08 + 0.92 * pow(1.0 - ndv, 4.0);
        float vertical = 1.0 - abs(Nw.y);
        float cellHash = fract(sin(dot(floor(vGlassWPos * vec3(0.4, 0.35, 0.4)), vec3(12.7, 78.2, 45.1))) * 43758.5);
        vec3 cellUv = fract(vGlassWPos * vec3(0.35, 0.35, 0.35));
        vec3 stepV = Vw / max(abs(Vw.x) + abs(Vw.z), 0.15);
        vec3 hit = cellUv + stepV * 0.45;
        float ceiling = smoothstep(0.65, 0.95, hit.y);
        float backWall = 0.55 + 0.45 * sin(hit.x * 6.28) * cos(hit.z * 6.28);
        vec3 roomWarm = mix(vec3(0.55, 0.32, 0.14), vec3(1.15, 0.85, 0.45), ceiling * 0.7 + backWall * 0.3);
        vec3 roomCool = vec3(0.10, 0.16, 0.24) * (0.6 + 0.4 * ceiling);
        float isLit = step(0.32, cellHash) * step(0.5, vertical) * step(0.45, diffuseColor.r + diffuseColor.g);
        vec3 interior = mix(roomCool, roomWarm, isLit);
        totalEmissiveRadiance += interior * (1.0 - fresnel * 0.78) * 0.95;`);
  };
  mat.customProgramCacheKey = () => 'pbr-glass-rooms';
  return mat;
}

/** Same-sized RGBA images (S x S) as the layers of one texture; first row = v 0. Colours are plain numbers, not sRGB. */
export function layerTexture(images, S, { mips = false, aniso = 1 } = {}) {
  const t = new THREE.DataArrayTexture(joinLayers(images), S, S, images.length);
  t.format = THREE.RGBAFormat;
  t.generateMipmaps = mips; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}
export function joinLayers(images) {
  const out = new Uint8Array(images[0].length * images.length);
  images.forEach((d, i) => out.set(d, i * d.length));
  return out;
}
/** Array textures cannot be flipped while they are uploaded, so the rows of a drawn picture are turned round here. */
export function flipRows(d, S) {
  const w = S * 4, out = new Uint8Array(d.length);
  for (let y = 0; y < S; y++) out.set(d.subarray(y * w, y * w + w), (S - 1 - y) * w);
  return out;
}

/**
 * Builds only the procedural PBR materials needed by `used` (a Set of bucket names), cutting load time and VRAM.
 */
export function createMaterials(maxAniso, used = null, look = {}) {
  const mats = {}, textures = [], shared = {};
  const keep = (t) => { t.anisotropy = maxAniso; textures.push(t); return t; };
  const macroNoise = keep(noiseTexture());
  let seed = 1;

  for (const name of Object.keys(PBR_DRAW)) {
    const sIdx = name === 'ballast' ? 77 : seed++;
    if (used && !used.has(name)) continue;
    let cfg = MAT_CONFIG[name] ?? MAT_CONFIG.plain;
    if (cfg.mossTop) cfg = { ...cfg, snow: look.snow, edge: look.backdrop === 'jungle', growth: (look.rock ?? SNOWY).map((v) => v.toFixed(3)) };
    const S = cfg.size ?? 256;
    const [c, g] = canvas(S);
    const [hc, h] = canvas(S, S, true);
    const [rc, ro] = canvas(S);
    PBR_DRAW[name](g, h, ro, S, rng(sIdx * 31));
    const map = keep(texture(c, { srgb: true, aniso: maxAniso }));
    const normalMap = keep(heightCanvasToNormal(hc, S, 2.4, maxAniso));
    const roughnessMap = keep(texture(rc, { srgb: false, aniso: maxAniso }));
    if (name === 'boulder') shared.boulder = { map, normalMap, roughnessMap, macroNoise };
    const mat = new THREE.MeshStandardMaterial({
      map,
      normalMap,
      normalScale: new THREE.Vector2(cfg.normalScale, cfg.normalScale),
      roughnessMap,
      roughness: cfg.roughness,
      metalness: cfg.metalness,
      vertexColors: true,
    });
    mats[name] = patchWorldWeathering(mat, macroNoise, cfg, name);
  }

  for (const name of Object.keys(FACADE)) {
    const sIdx = seed++;
    if (used && !used.has(name)) continue;
    const S = 512;
    const [c, g] = canvas(S);
    const [d, e] = canvas(S);
    const [hc, h] = canvas(S, S, true);
    const [rc, ro] = canvas(S);
    e.fillStyle = '#000'; e.fillRect(0, 0, S, S);
    FACADE[name](g, e, h, ro, S, rng(sIdx * 31));
    const emissiveIntensity = name === 'church' ? 0.95 : 1.38;
    const mat = new THREE.MeshStandardMaterial({
      map: keep(texture(c, { srgb: true, aniso: maxAniso })),
      emissiveMap: keep(texture(d, { srgb: true, aniso: maxAniso })),
      emissive: 0xffe2b8,
      emissiveIntensity,
      normalMap: keep(heightCanvasToNormal(hc, S, 2.1, maxAniso)),
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: keep(texture(rc, { srgb: false, aniso: maxAniso })),
      roughness: 1.0,
      metalness: 0.04,
      vertexColors: true,
    });
    mats[name] = patchWorldWeathering(mat, macroNoise, { dampBase: true }, `facade-${name}`);
  }

  if (!used || used.has('carPaint')) {
    mats.carPaint = new THREE.MeshStandardMaterial({ roughness: 0.24, metalness: 0.36, vertexColors: true });
  }
  if (!used || used.has('glass')) {
    mats.glass = createFakeRoomGlassMaterial(macroNoise);
  }
  if (!used || used.has('ice')) {
    mats.ice = new THREE.MeshStandardMaterial({ color: 0xe6f6ff, roughness: 0.12, metalness: 0.06, vertexColors: true });
  }

  return { mats, textures, macroNoise, shared };
}

/**
 * Procedural PBR detail textures for terrain surfaces, one layer per surface (a, b, c and, where the map has it, d).
 * All normals share one array texture and all colours another: Direct3D offers a shader only 16 textures.
 * Uses willReadFrequently canvases and single getImageData readback per canvas for fast load times.
 */
export function createGroundDetailMaps(maxAniso, kind) {
  const S = 256;
  const r = rng(404);
  const pack = (drawFn, strength, tile = 0.45) => {
    const [ac, ag] = canvas(S, S, true);
    const [hc, hg] = canvas(S, S, true);
    const [rc, rg] = canvas(S, S, true);
    drawFn(ag, hg, rg, S, r);
    const aDat = ag.getImageData(0, 0, S, S).data;
    const hDat = hg.getImageData(0, 0, S, S).data;
    const rDat = rg.getImageData(0, 0, S, S).data;
    const normal = heightDataToNormal(hDat, S, strength, maxAniso).image.data; // never uploaded by itself
    const packed = new Uint8Array(S * S * 4);
    // Colour relative to the average (128 = as painted) and the roughness, like the photos that come later
    for (let i = 0; i < S * S; i++) {
      packed[i * 4] = packed[i * 4 + 1] = packed[i * 4 + 2] = 128 + (aDat[i * 4] - 128) * 0.52;
      packed[i * 4 + 3] = rDat[i * 4];
    }
    return { normal, info: packed, tile };
  };

  // Sharp-jointed flat-topped cobblestones (clear joints nearby, no wavy rounded domes at grazing angles!)
  const cobble = pack((g, h, ro, N, rr) => {
    g.fillStyle = grey(46); g.fillRect(0, 0, N, N);
    h.fillStyle = grey(18); h.fillRect(0, 0, N, N);
    ro.fillStyle = grey(246); ro.fillRect(0, 0, N, N);
    const n = 10, w = N / n;
    for (let j = 0; j < n; j++) for (let i = -1; i <= n; i++) {
      const x = i * w + (j % 2) * w * 0.5 + 2, y = j * w + 2, bw = w - 4, bh = w - 4;
      g.fillStyle = grey(132 + rr() * 44);
      g.beginPath(); g.roundRect(x, y, bw, bh, 3.5); g.fill();
      // Flat worn stone top with tight crisp bevel at joint edge (avoids wave reflection)
      h.fillStyle = grey(196 + rr() * 24);
      h.beginPath(); h.roundRect(x, y, bw, bh, 3.5); h.fill();
      ro.fillStyle = grey(148 + rr() * 44);
      ro.beginPath(); ro.roundRect(x, y, bw, bh, 3.5); ro.fill();
    }
    speckle(g, 900, N, rr, { lo: 90, hi: 205, a: 0.14, min: 1, max: 2 });
    speckle(h, 900, N, rr, { lo: 165, hi: 225, a: 0.14, min: 1, max: 2 });
  }, 1.9);

  const bundle = (...layers) => {
    const stack = (key) => { const t = layerTexture(layers.map((l) => flipRows(l[key], S)), S, { mips: true, aniso: maxAniso }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
    const normal = stack('normal'), info = stack('info');
    return { normal, info, tiles: ['a', 'b', 'c', 'd'].map((_, i) => ({ value: (layers[i] ?? layers[0]).tile })), dispose() { normal.dispose(); info.dispose(); } };
  };
  const snowMap = () => pack((g, h, ro, N, rr) => {
      g.fillStyle = grey(134); g.fillRect(0, 0, N, N);
      h.fillStyle = grey(128); h.fillRect(0, 0, N, N);
      ro.fillStyle = grey(164); ro.fillRect(0, 0, N, N);
      for (let i = 0; i < 36; i++) {
        const x = rr() * N, y = rr() * N, rx = 18 + rr() * 44, ry = 5 + rr() * 14;
        h.fillStyle = grey(rr() < 0.5 ? 92 : 168, 0.22);
        for (const dx of [0, -N, N]) for (const dy of [0, -N, N]) {
          h.beginPath(); h.ellipse(x + dx, y + dy, rx, ry, 0.22, 0, 7); h.fill();
        }
      }
      speckle(g, 1800, N, rr, { lo: 112, hi: 162, a: 0.22, min: 1, max: 2.2 });
      speckle(h, 2200, N, rr, { lo: 102, hi: 158, a: 0.24, min: 1, max: 2.0 });
      speckle(ro, 900, N, rr, { lo: 118, hi: 196, a: 0.25, min: 1, max: 3 });
    }, 1.6);

  if (kind === 'city') {
    const asphalt = pack((g, h, ro, N, rr) => {
      g.fillStyle = grey(128); g.fillRect(0, 0, N, N);
      h.fillStyle = grey(128); h.fillRect(0, 0, N, N);
      ro.fillStyle = grey(196); ro.fillRect(0, 0, N, N);
      speckle(g, 4200, N, rr, { lo: 75, hi: 185, a: 0.35, min: 0.8, max: 2.2 });
      speckle(h, 4500, N, rr, { lo: 60, hi: 205, a: 0.42, min: 0.8, max: 2.2 });
      speckle(ro, 1400, N, rr, { lo: 150, hi: 235, a: 0.3, min: 1.5, max: 4.5 });
      g.strokeStyle = grey(55, 0.45); h.strokeStyle = grey(30, 0.7); g.lineWidth = 1.2; h.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) {
        let x = rr() * N, y = rr() * N;
        g.beginPath(); h.beginPath(); g.moveTo(x, y); h.moveTo(x, y);
        for (let k = 0; k < 6; k++) { x += (rr() - 0.5) * 45; y += (rr() - 0.5) * 45; g.lineTo(x, y); h.lineTo(x, y); }
        g.stroke(); h.stroke();
      }
    }, 2.2);
    return bundle(asphalt, cobble, snowMap());
  }

  // Granular soil+pebbles (a), temple cobbles (b), natural muddy/layered riverbank rock (c)
  const soil = () => pack((g, h, ro, N, rr) => {
    g.fillStyle = grey(126); g.fillRect(0, 0, N, N);
    h.fillStyle = grey(118); h.fillRect(0, 0, N, N);
    ro.fillStyle = grey(224); ro.fillRect(0, 0, N, N);
    speckle(g, 3600, N, rr, { lo: 68, hi: 186, a: 0.34, min: 1, max: 3.0 });
    speckle(h, 3800, N, rr, { lo: 55, hi: 200, a: 0.36, min: 1, max: 3.2 });
    for (let i = 0; i < 80; i++) {
      const x = rr() * N, y = rr() * N, rad = 1.6 + rr() * 3.6;
      const pv = 148 + rr() * 64;
      g.fillStyle = grey(pv, 0.72);
      h.fillStyle = grey(215 + rr() * 35);
      ro.fillStyle = grey(145 + rr() * 45);
      for (const dx of [0, -N]) for (const dy of [0, -N]) {
        g.beginPath(); g.ellipse(x + dx, y + dy, rad, rad * 0.78, rr() * 3, 0, 7); g.fill();
        h.beginPath(); h.ellipse(x + dx, y + dy, rad, rad * 0.78, rr() * 3, 0, 7); h.fill();
        ro.beginPath(); ro.ellipse(x + dx, y + dy, rad, rad * 0.78, rr() * 3, 0, 7); ro.fill();
      }
    }
  }, 2.4);

  const bankRock = () => pack((g, h, ro, N, rr) => {
    g.fillStyle = grey(124); g.fillRect(0, 0, N, N);
    h.fillStyle = grey(124); h.fillRect(0, 0, N, N);
    ro.fillStyle = grey(214); ro.fillRect(0, 0, N, N);
    for (let i = 0; i < 24; i++) {
      const y = rr() * N, bh = 6 + rr() * 18;
      g.fillStyle = grey(96 + rr() * 56, 0.35); g.fillRect(0, y, N, bh);
      h.fillStyle = grey(75 + rr() * 115, 0.42); h.fillRect(0, y, N, bh);
    }
    speckle(g, 3200, N, rr, { lo: 65, hi: 185, a: 0.32, min: 1, max: 3.5 });
    speckle(h, 3400, N, rr, { lo: 50, hi: 215, a: 0.4, min: 1, max: 4 });
    speckle(ro, 1200, N, rr, { lo: 145, hi: 245, a: 0.3, min: 2, max: 6 });
  }, 2.2);

  return kind === 'snow' ? bundle(bankRock(), cobble, snowMap()) : bundle(soil(), cobble, bankRock(), soil());
}

/** Procedural Czech poster atlas (3x2 grid) for walls, hoardings and bus stops. */
export function posterAtlas(maxAniso = 8) {
  const W = 512, H = 512, cw = W / 3, ch = H / 2;
  const [c, g] = canvas(W, H);
  const items = [
    { bg: '#9e2620', acc: '#ffd966', title: 'VÁNOČNÍ', sub: 'TRHY', badge: 'SVAŘÁK' },
    { bg: '#e8dcc0', acc: '#2b3a4a', title: 'HLEDÁ SE', sub: 'KACHNA!', badge: 'ODMĚNA' },
    { bg: '#1e4a6b', acc: '#f4b942', title: 'CIRKUS', sub: 'MEDVĚD', badge: 'DNES' },
    { bg: '#264d2c', acc: '#f2e8c9', title: 'PIVO 12°', sub: 'U KACHNY', badge: 'ČEPOVANÉ' },
    { bg: '#c98828', acc: '#1c1d20', title: 'ZÁKAZ', sub: 'LOVU!', badge: 'LESY ČR' },
    { bg: '#4e2758', acc: '#ffcf70', title: 'KONCERT', sub: 'NÁMĚSTÍ', badge: '19:00' },
  ];
  items.forEach((it, idx) => {
    const x = (idx % 3) * cw, y = Math.floor(idx / 3) * ch;
    g.fillStyle = it.bg; g.fillRect(x, y, cw, ch);
    g.strokeStyle = it.acc; g.lineWidth = 5; g.strokeRect(x + 8, y + 8, cw - 16, ch - 16);
    g.fillStyle = it.acc; g.fillRect(x + 16, y + ch * 0.64, cw - 32, ch * 0.22);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = it.acc;
    g.font = '900 28px "Trebuchet MS", sans-serif'; g.fillText(it.title, x + cw / 2, y + ch * 0.26);
    g.font = '800 26px "Trebuchet MS", sans-serif'; g.fillText(it.sub, x + cw / 2, y + ch * 0.46);
    g.fillStyle = it.bg;
    g.font = '900 20px "Trebuchet MS", sans-serif'; g.fillText(it.badge, x + cw / 2, y + ch * 0.75);
    g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(x, y, cw, ch * 0.14);
  });
  return texture(c, { repeat: false, aniso: maxAniso });
}

/** Packs all sign texts into one canvas; returns the texture and a uv rectangle per sign. */
export function signAtlas(signs) {
  const W = 2048, cells = new Map(), key = (s) => [s.text, s.bg, s.fg, s.w, s.h].join('|');
  let H, x, y, row;
  // Equal signs share a cell; the canvas is as high as the rows need. Very many signs get fewer pixels each.
  for (let most = 120; ; most *= 0.8) {
    cells.clear(); x = y = row = 0;
    for (const s of [...signs].sort((a, b) => b.h * Math.min(most, 700 / b.w) - a.h * Math.min(most, 700 / a.w))) {
      if (cells.has(key(s))) continue;
      const ppm = Math.min(most, 700 / s.w), w = Math.ceil(s.w * ppm), h = Math.ceil(s.h * ppm);
      if (x + w + 4 > W) { x = 0; y += row + 4; row = 0; }
      cells.set(key(s), { s, x, y, w, h }); x += w + 4; row = Math.max(row, h);
    }
    H = 256; while (H < y + row + 2) H *= 2;
    if (H <= 4096) break;
  }
  const [c, g] = canvas(W, H);
  for (const cell of cells.values()) {
    const { s, x, y, w, h } = cell;
    g.fillStyle = s.bg; g.fillRect(x, y, w, h);
    const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, 'rgba(255,255,255,.16)'); q.addColorStop(1, 'rgba(0,0,0,.2)'); g.fillStyle = q; g.fillRect(x, y, w, h);
    g.strokeStyle = s.fg; g.lineWidth = Math.max(2, h * 0.035); const m = h * 0.08; g.strokeRect(x + m, y + m, w - 2 * m, h - 2 * m);
    g.fillStyle = s.fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (s.text.includes('|')) { priceBoard(g, s, x, y, w, h); cell.rect = [(x + 1) / W, 1 - (y + h - 1) / H, (x + w - 1) / W, 1 - (y + 1) / H]; continue; }
    const lines = s.h > 2 && s.text.includes(' ') ? split(s.text) : [s.text];
    let size = (h * 0.62) / lines.length;
    g.font = `800 ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
    const widest = Math.max(...lines.map((t) => g.measureText(t).width));
    if (widest > w * 0.88) { size *= (w * 0.88) / widest; g.font = `800 ${size}px "Trebuchet MS", "Segoe UI", sans-serif`; }
    lines.forEach((t, i) => g.fillText(t, x + w / 2, y + h / 2 + (i - (lines.length - 1) / 2) * size * 1.15 + size * 0.04));
    cell.rect = [(x + 1) / W, 1 - (y + h - 1) / H, (x + w - 1) / W, 1 - (y + 1) / H];
  }
  return { texture: texture(c, { repeat: false }), rects: signs.map((s) => cells.get(key(s)).rect) };
}
/** Board of several lines: 'HEAD|name ... price|...', written in chalk. */
function priceBoard(g, s, x, y, w, h) {
  const [head, ...rows] = s.text.split('|'), font = (px, bold) => { g.font = `${bold ? 800 : 600} ${px}px "Trebuchet MS", "Segoe UI", sans-serif`; }, m = h * 0.09 + w * 0.045, step = (h * 0.66) / rows.length;
  font(h * 0.15, true); const long = g.measureText(head).width; if (long > w - 2 * m) font((h * 0.15 * (w - 2 * m)) / long, true); g.fillStyle = '#ffd86b'; g.fillText(head, x + w / 2, y + h * 0.17); g.fillRect(x + w * 0.2, y + h * 0.235, w * 0.6, Math.max(1, h * 0.008));
  rows.forEach((row, i) => {
    const [name, price = ''] = row.split(' ... '), yy = y + h * 0.33 + step * i; let px = Math.min(step * 0.66, h * 0.11); font(px);
    const wide = g.measureText(name + price).width; if (wide > w - 2.35 * m) { px *= (w - 2.35 * m) / wide; font(px); }
    g.fillStyle = s.fg; g.textAlign = 'left'; g.fillText(name, x + m, yy); const a = x + m + g.measureText(name).width + 6;
    g.fillStyle = '#ffb765'; g.textAlign = 'right'; g.fillText(price, x + w - m, yy); const b = x + w - m - g.measureText(price).width - 6;
    g.fillStyle = 'rgba(255,255,255,.4)'; for (let q = a; q < b; q += px * 0.4) g.fillRect(q, yy + px * 0.28, 2, 2);
  });
  g.textAlign = 'center';
}
function split(t) { const w = t.split(' '); let i = Math.ceil(w.length / 2); return [w.slice(0, i).join(' '), w.slice(i).join(' ')]; }

/** Foliage atlas: 2x2 cells. (0,1) painterly leaf cluster, (1,1) twigs, (0,0) fern frond, (1,0) solid white. */
export function leafAtlas() {
  const S = 512, h = S / 2, [c, g] = canvas(S), r = rng(9);
  const leaf = (x, y, a, l, w, v) => {
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = grey(v);
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.38, -w, l, 0); g.quadraticCurveTo(l * 0.38, w, 0, 0); g.fill();
    g.strokeStyle = grey(Math.min(255, v * 1.08), 0.55); g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.86, 0); g.stroke();
    g.restore();
  };
  g.fillStyle = grey(208);
  for (let i = 0; i < 24; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * h * 0.24;
    g.beginPath(); g.arc(h / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, 18 + r() * 16, 0, 7); g.fill();
  }
  for (let i = 0; i < 95; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * h * 0.36;
    leaf(h / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, a + (r() - 0.5) * 1.1, 32 + r() * 18, 12 + r() * 7, 195 + r() * 60);
  }
  g.save(); g.beginPath(); g.rect(h, 0, h, h); g.clip();
  for (let i = 0; i < 55; i++) {
    const a = r() * 6.28, x = h * 1.5 + (r() - 0.5) * 58, y = h / 2 + (r() - 0.5) * 58, l = 48 + r() * 54;
    g.strokeStyle = grey(160 + r() * 70); g.lineWidth = 2.2 + r() * 2.2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    for (let q = 0; q < 4; q++) {
      leaf(x + Math.cos(a) * l * (0.28 + q * 0.2), y + Math.sin(a) * l * (0.28 + q * 0.2), a + (q % 2 ? 0.75 : -0.75), 22, 7.5, 200 + r() * 55);
    }
  }
  g.restore();
  g.fillStyle = grey(200); g.fillRect(h / 2 - 3.5, h + 4, 7, h - 8);
  for (let i = 0; i < 28; i++) {
    const y = S - 10 - i * (h - 22) / 28;
    const l = Math.sin(Math.min(1, (i + 3) / 14) * 1.57) * (1 - i / 29) * h * 0.52 + 10;
    leaf(h / 2, y, -0.42, l, 7.5, 210 + r() * 45);
    leaf(h / 2, y, Math.PI + 0.42, l, 7.5, 210 + r() * 45);
  }
  g.fillStyle = '#fff'; g.fillRect(h + 2, h + 2, h * 0.5, h - 4);
  // Fir bough: a stem with side twigs full of needles
  const x0 = h * 1.79, needles = (ax, ay, bx, by, n, l) => { for (let i = 0; i < n; i++) { const t = i / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, a = Math.atan2(by - ay, bx - ax); for (const s of [-1, 1]) { g.strokeStyle = grey(150 + r() * 105); g.lineWidth = 1.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a + s * (0.75 + r() * 0.3)) * l, y + Math.sin(a + s * (0.75 + r() * 0.3)) * l); g.stroke(); } } };
  g.save(); g.beginPath(); g.rect(h * 1.57, h + 2, h * 0.43, h - 2); g.clip();
  g.strokeStyle = grey(120); g.lineWidth = 4; g.beginPath(); g.moveTo(x0, S - 2); g.lineTo(x0, h + 20); g.stroke();
  for (let i = 0; i < 17; i++) { const t = i / 17, y = S - 12 - t * (h - 40), l = (0.36 + 0.64 * Math.sin(Math.min(1, (t + 0.12) * 1.7) * 1.57)) * (1 - t * 0.8) * h * 0.235; for (const s of [-1, 1]) { needles(x0, y, x0 + s * l, y - l * 0.62, Math.ceil(l / 2.6), 8.5); } }
  needles(x0, S - 10, x0, h + 14, 70, 10);
  g.restore();
  return texture(c, { repeat: false });
}
export const CELL = { leaf: [0.01, 0.51, 0.49, 0.99], twig: [0.51, 0.51, 0.99, 0.99], fern: [0.01, 0.01, 0.49, 0.49], solid: [0.63, 0.25, 0.63, 0.25], bough: [0.79, 0.01, 0.998, 0.49] };

/** Tileable grey noise used for world anti-tiling and ground detail. */
export function noiseTexture() {
  const S = 256, [c, g] = canvas(S), r = rng(5);
  g.fillStyle = grey(128); g.fillRect(0, 0, S, S);
  speckle(g, 500, S, r, { a: 0.14, min: 8, max: 38 });
  speckle(g, 3500, S, r, { a: 0.35, max: 4 });
  speckle(g, 4000, S, r, { a: 0.5, max: 1.6 });
  return texture(c, { srgb: false });
}
