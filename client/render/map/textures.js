// Procedural PBR textures (albedo + normal + roughness) and atlases for maps.
// All textures are generated in code with zero external assets and anti-tiling world variation.
import * as THREE from 'three';
import { rng } from '../../../shared/rng.js';

export function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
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

/** Converts a grayscale height canvas into a seamless tangent-space normal map DataTexture. */
export function heightCanvasToNormal(hc, S, strength = 2.2, aniso = 8) {
  const src = hc.getContext('2d').getImageData(0, 0, S, S).data;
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

// Each PBR generator draws into: g (albedo, near-white tinted by vertex colors), h (height), ro (roughness 0..255).
const PBR_DRAW = {
  plain(g, h, ro, S, r) {
    g.fillStyle = grey(248); g.fillRect(0, 0, S, S);
    speckle(g, 1200, S, r, { lo: 220, hi: 255, a: 0.035, min: 1, max: 3 });
    h.fillStyle = grey(128); h.fillRect(0, 0, S, S);
    speckle(h, 1200, S, r, { lo: 112, hi: 144, a: 0.14, min: 1, max: 3 });
    ro.fillStyle = grey(168); ro.fillRect(0, 0, S, S);
    speckle(ro, 600, S, r, { lo: 148, hi: 192, a: 0.18, min: 2, max: 6 });
  },
  // Subtle fine-grained stucco plaster with NO large blotches
  plaster(g, h, ro, S, r) {
    g.fillStyle = grey(244); g.fillRect(0, 0, S, S);
    speckle(g, 3800, S, r, { lo: 215, hi: 255, a: 0.055, min: 0.8, max: 2.2 });
    speckle(g, 900, S, r, { lo: 224, hi: 252, a: 0.03, min: 3, max: 6 });
    h.fillStyle = grey(128); h.fillRect(0, 0, S, S);
    speckle(h, 4200, S, r, { lo: 88, hi: 168, a: 0.25, min: 1, max: 2.4 });
    speckle(h, 600, S, r, { lo: 105, hi: 150, a: 0.14, min: 3, max: 7 });
    ro.fillStyle = grey(222); ro.fillRect(0, 0, S, S);
    speckle(ro, 1200, S, r, { lo: 204, hi: 242, a: 0.22, min: 1, max: 4 });
  },
  concrete(g, h, ro, S, r) {
    g.fillStyle = grey(232); g.fillRect(0, 0, S, S);
    speckle(g, 3200, S, r, { lo: 180, hi: 252, a: 0.08, min: 1, max: 2.5 });
    speckle(g, 300, S, r, { lo: 170, hi: 245, a: 0.04, min: 6, max: 14 });
    h.fillStyle = grey(140); h.fillRect(0, 0, S, S);
    speckle(h, 3000, S, r, { lo: 80, hi: 175, a: 0.22, min: 1, max: 3 });
    ro.fillStyle = grey(224); ro.fillRect(0, 0, S, S);
    speckle(ro, 800, S, r, { lo: 196, hi: 246, a: 0.2, min: 2, max: 7 });
    // Formwork seams and tie-rod holes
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
  // Rich varied earthy masonry bricks with deep recessed sandy mortar joints
  brick(g, h, ro, S, r) {
    // Sandy mortar base
    g.fillStyle = 'rgb(198,192,182)'; g.fillRect(0, 0, S, S);
    h.fillStyle = grey(36); h.fillRect(0, 0, S, S);
    ro.fillStyle = grey(244); ro.fillRect(0, 0, S, S);
    const rows = 12, rh = S / rows, rw = S / 5;
    for (let j = 0; j < rows; j++) {
      for (let i = -1; i <= 5; i++) {
        const bx = i * rw + (j % 2) * (rw * 0.5) + 2;
        const by = j * rh + 2;
        const bw = rw - 4, bh = rh - 4;
        // Varied earthy clay hues (muted terracotta, umber, warm sand, dark kiln-fired bricks)
        const pick = r();
        let R, G, B;
        if (pick < 0.14) { R = 178 + r() * 24; G = 158 + r() * 22; B = 148 + r() * 20; } // kiln dark
        else if (pick < 0.34) { R = 224 + r() * 22; G = 202 + r() * 20; B = 178 + r() * 18; } // warm ochre clay
        else { R = 212 + r() * 34; G = 188 + r() * 28; B = 176 + r() * 24; } // muted terracotta
        g.fillStyle = `rgb(${R | 0},${G | 0},${B | 0})`;
        g.beginPath(); g.roundRect(bx, by, bw, bh, 1.8); g.fill();
        // Subtle inner clay shading & bevel in height
        const hi = 175 + r() * 55;
        h.fillStyle = grey(hi);
        h.beginPath(); h.roundRect(bx + 0.6, by + 0.6, bw - 1.2, bh - 1.2, 2); h.fill();
        h.strokeStyle = grey(hi * 0.65); h.lineWidth = 1.5; h.stroke();
        ro.fillStyle = grey(182 + r() * 36);
        ro.fillRect(bx, by, bw, bh);
      }
    }
    speckle(g, 1600, S, r, { lo: 120, hi: 248, a: 0.08, min: 1, max: 2.6 });
    speckle(h, 1800, S, r, { lo: 80, hi: 220, a: 0.16, min: 1, max: 2.5 });
  },
  stone(g, h, ro, S, r) {
    g.fillStyle = grey(128); g.fillRect(0, 0, S, S);
    h.fillStyle = grey(30); h.fillRect(0, 0, S, S);
    ro.fillStyle = grey(244); ro.fillRect(0, 0, S, S);
    const rows = 5, rh = S / rows;
    for (let j = 0; j < rows; j++) {
      const n = 3 + (j % 2), rw = S / n, off = r() * rw;
      for (let i = -1; i <= n; i++) {
        const v = 192 + r() * 52, x = i * rw + off;
        const greenTint = r() < 0.28 ? 1.04 : 0.99;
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
    speckle(g, 2000, S, r, { lo: 90, hi: 250, a: 0.11, min: 1, max: 3.5 });
    speckle(h, 2400, S, r, { lo: 60, hi: 230, a: 0.22, min: 1, max: 4 });
  },
  // Mossy stone: stone blocks overgrown with velvety moss cushions in crevices and top ledges
  moss(g, h, ro, S, r) {
    PBR_DRAW.stone(g, h, ro, S, r);
    // Soft mossy patches in crevices and edges
    for (let i = 0; i < 65; i++) {
      const x = r() * S, y = r() * S, rx = 8 + r() * 24, ry = 6 + r() * 18, a = r() * 3.14;
      const mr = 148 + r() * 36, mg = 190 + r() * 44, mb = 112 + r() * 28;
      g.fillStyle = `rgba(${mr | 0},${mg | 0},${mb | 0},${0.32 + r() * 0.35})`;
      h.fillStyle = grey(200 + r() * 40, 0.45);
      ro.fillStyle = grey(248, 0.7);
      for (const dx of [0, -S, S]) for (const dy of [0, -S, S]) {
        if (x + dx + rx < 0 || x + dx - rx > S || y + dy + ry < 0 || y + dy - ry > S) continue;
        g.beginPath(); g.ellipse(x + dx, y + dy, rx, ry, a, 0, 7); g.fill();
        h.beginPath(); h.ellipse(x + dx, y + dy, rx * 0.9, ry * 0.9, a, 0, 7); h.fill();
        ro.beginPath(); ro.ellipse(x + dx, y + dy, rx, ry, a, 0, 7); ro.fill();
      }
    }
    speckle(g, 1800, S, r, { lo: 120, hi: 245, a: 0.14, min: 1, max: 2.5 });
    speckle(h, 1600, S, r, { lo: 130, hi: 250, a: 0.24, min: 1, max: 3 });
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
      // Organic wood grain lines
      for (let q = 0; q < 22; q++) {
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
      // Plank seams
      g.fillStyle = grey(48, 0.55); g.fillRect(0, i * pw, S, 2.5);
      h.fillStyle = grey(24); h.fillRect(0, i * pw, S, 3);
      ro.fillStyle = grey(246); ro.fillRect(0, i * pw, S, 3);
      const jx = r() * S;
      g.fillStyle = grey(55, 0.45); g.fillRect(jx, i * pw, 2.5, pw);
      h.fillStyle = grey(30); h.fillRect(jx, i * pw, 2.5, pw);
    }
  },
  // Deeply furrowed bark / logs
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
      // Bark fissures along log length
      for (let k = 0; k < 24; k++) {
        const x = r() * S, y = i * pw + 3 + r() * (pw - 6), len = 18 + r() * 55;
        g.fillStyle = grey(58, 0.18 + r() * 0.14); g.fillRect(x, y, len, 1.6);
        h.fillStyle = grey(35, 0.55); h.fillRect(x, y, len, 2);
      }
    }
    speckle(h, 1200, S, r, { lo: 60, hi: 230, a: 0.18, min: 1, max: 3 });
  },
  // Corrugated industrial metal with rust streaks, seams and grime (fixes flat over-saturated containers)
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
    // Clean painted metal base roughness (~0.42)
    ro.fillStyle = grey(108); ro.fillRect(0, 0, S, S);
    speckle(ro, 600, S, r, { lo: 86, hi: 148, a: 0.24, min: 2, max: 8 });
    // Subtle weathering scratches & rust/grime streaks
    for (let i = 0; i < 42; i++) {
      const x = r() * S, y = r() * S, w = 3 + r() * 14, len = 12 + r() * 44;
      g.fillStyle = `rgba(135,96,74,${0.12 + r() * 0.16})`;
      g.fillRect(x, y, w, len);
      ro.fillStyle = grey(220, 0.45 + r() * 0.35);
      ro.fillRect(x, y, w, len);
      h.fillStyle = grey(118, 0.25);
      h.fillRect(x, y, w, len);
    }
    // Subtle brushed grain
    speckle(g, 900, S, r, { lo: 130, hi: 245, a: 0.08, min: 1, max: 3 });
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
    speckle(g, 500, S, r, { lo: 120, hi: 240, a: 0.08, min: 1, max: 4 });
  },
  cloth(g, h, ro, S, r) {
    g.fillStyle = grey(242); g.fillRect(0, 0, S, S);
    h.fillStyle = grey(128); h.fillRect(0, 0, S, S);
    ro.fillStyle = grey(236); ro.fillRect(0, 0, S, S);
    for (let i = 0; i < S; i += 4) {
      g.fillStyle = grey(140, 0.1); g.fillRect(i, 0, 1.2, S); g.fillRect(0, i, S, 1.2);
      h.fillStyle = grey(168, 0.5); h.fillRect(i, 0, 1.5, S); h.fillRect(0, i, S, 1.5);
    }
    speckle(g, 400, S, r, { lo: 190, hi: 255, a: 0.05, min: 2, max: 8 });
  },
  crate(g, h, ro, S, r) {
    PBR_DRAW.wood(g, h, ro, S, r);
    const w = S * 0.13;
    g.fillStyle = grey(245);
    h.fillStyle = grey(228);
    ro.fillStyle = grey(188);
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
        g.fillStyle = grey(150, 0.14); g.fillRect(i * S / 6 + 14, j * rh + 14, S / 6 - 24, rh - 26);
        h.fillStyle = grey(88); h.fillRect(i * S / 6 + 14, j * rh + 14, S / 6 - 24, rh - 26);
      }
    }
    g.fillStyle = grey(222); g.fillRect(0, 0, S * 0.07, S);
    h.fillStyle = grey(210); h.fillRect(0, 0, S * 0.07, S);
  },
};

function drawWindowPane(g, e, h, ro, x, y, w, hgt, lit, r, frame = '#f4f1ea') {
  // Subtle rainwater stain ONLY directly beneath the sill
  const stain = g.createLinearGradient(0, y + hgt + 5, 0, y + hgt + 28);
  stain.addColorStop(0, 'rgba(60,55,50,0.16)');
  stain.addColorStop(1, 'rgba(60,55,50,0)');
  g.fillStyle = stain;
  g.fillRect(x - 2, y + hgt + 5, w + 4, 24);

  // Raised window surround frame
  g.fillStyle = frame; g.fillRect(x - 5, y - 5, w + 10, hgt + 10);
  h.fillStyle = grey(215); h.fillRect(x - 5, y - 5, w + 10, hgt + 10);
  ro.fillStyle = grey(210); ro.fillRect(x - 5, y - 5, w + 10, hgt + 10);

  // Recessed glass pane (glossy low roughness = reflects dusk sky PMREM!)
  h.fillStyle = grey(48); h.fillRect(x, y, w, hgt);
  ro.fillStyle = grey(22); ro.fillRect(x, y, w, hgt);

  const q = g.createLinearGradient(x, y, x, y + hgt);
  if (lit) {
    q.addColorStop(0, '#fff4cf'); q.addColorStop(0.55, '#ffd480'); q.addColorStop(1, '#dc8634');
  } else {
    // Cool dusk interior reflection gradient with subtle fake room back-wall tint
    q.addColorStop(0, '#7c9eb8'); q.addColorStop(0.45, '#3d5670'); q.addColorStop(1, '#203042');
  }
  g.fillStyle = q; g.fillRect(x, y, w, hgt);

  if (lit) {
    // Warm fake room interior (ceiling light brightest at top, warm wall, furniture silhouette at bottom)
    const topC = ['#ffe8ae', '#ffd789', '#ffedb8', '#ffc974'][Math.floor(r() * 4)];
    const botC = ['#e88f38', '#cf7528', '#e49f46', '#c66424'][Math.floor(r() * 4)];
    const eg = e.createLinearGradient(x, y, x, y + hgt);
    eg.addColorStop(0, topC); eg.addColorStop(1, botC);
    e.fillStyle = eg; e.fillRect(x, y, w, hgt);

    // Subtle interior furniture/bookshelf silhouette along bottom 28%
    if (r() < 0.72) {
      const sh = hgt * (0.2 + r() * 0.16);
      const sx = x + w * (0.15 + r() * 0.45);
      const sw = w * (0.2 + r() * 0.25);
      g.fillStyle = 'rgba(72,38,20,0.42)'; g.fillRect(sx, y + hgt - sh, sw, sh);
      e.fillStyle = 'rgba(35,14,4,0.58)'; e.fillRect(sx, y + hgt - sh, sw, sh);
    }
    // Curtains on sides
    if (r() < 0.65) {
      g.fillStyle = 'rgba(145,68,42,0.48)'; g.fillRect(x, y, w * 0.2, hgt); g.fillRect(x + w * 0.8, y, w * 0.2, hgt);
      e.fillStyle = 'rgba(62,18,0,0.62)'; e.fillRect(x, y, w * 0.2, hgt); e.fillRect(x + w * 0.8, y, w * 0.2, hgt);
    }
  } else {
    // Subtle dark unlit room backwall & ceiling beam hint
    g.fillStyle = 'rgba(14,22,34,0.45)';
    g.fillRect(x + w * 0.14, y + hgt * 0.16, w * 0.72, hgt * 0.68);
    g.fillStyle = 'rgba(180,210,235,0.16)';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + w * 0.65, y); g.lineTo(x, y + hgt * 0.7); g.closePath(); g.fill();
  }

  // Mullions & raised stone sill
  g.fillStyle = frame; g.fillRect(x + w / 2 - 2, y, 4, hgt); g.fillRect(x, y + hgt * 0.35, w, 4);
  h.fillStyle = grey(196); h.fillRect(x + w / 2 - 2, y, 4, hgt); h.fillRect(x, y + hgt * 0.35, w, 4);
  ro.fillStyle = grey(200); ro.fillRect(x + w / 2 - 2, y, 4, hgt); ro.fillRect(x, y + hgt * 0.35, w, 4);
  e.fillStyle = '#000'; e.fillRect(x + w / 2 - 2, y, 4, hgt); e.fillRect(x, y + hgt * 0.35, w, 4);
}

// Facades: 4 bays x 4 floors; lowest row is ground floor. Draws albedo, emissive, height, roughness.
const FACADE = {
  house(g, e, h, ro, S, r) {
    PBR_DRAW.plaster(g, h, ro, S, r);
    const c = S / 4;
    for (let f = 0; f < 4; f++) for (let b = 0; b < 4; b++) {
      const x = b * c, y = S - (f + 1) * c, lit = r() < 0.56;
      if (f === 0) {
        // Rusticated stone plinth grooves on ground floor
        g.fillStyle = grey(185, 0.32); h.fillStyle = grey(75);
        for (let j = 0; j < 5; j++) { g.fillRect(x, y + c * 0.12 + j * c * 0.18, c, 2.5); h.fillRect(x, y + c * 0.12 + j * c * 0.18, c, 3); }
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
        // Decorative lintel & sill moldings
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
      if (b % 2) {
        g.fillStyle = grey(125, 0.28); g.fillRect(x, y, c, c);
        h.fillStyle = grey(88); h.fillRect(x + 4, y + 4, c - 8, c - 8);
      }
      // Panel joints
      g.fillStyle = grey(82, 0.38); g.fillRect(x, y, 2.5, c); g.fillRect(x, y, c, 2.5);
      h.fillStyle = grey(40); h.fillRect(x, y, 3, c); h.fillRect(x, y, c, 3);
      drawWindowPane(g, e, h, ro, x + c * 0.16, y + c * 0.18, c * 0.68, c * 0.42, r() < 0.48, r);
      if (b % 2) {
        g.fillStyle = grey(232); g.fillRect(x + 4, y + c * 0.64, c - 8, c * 0.26);
        h.fillStyle = grey(220); h.fillRect(x + 4, y + c * 0.64, c - 8, c * 0.26);
        g.fillStyle = grey(60, 0.28);
        for (let i = 0; i < 8; i++) g.fillRect(x + 8 + i * (c - 16) / 8, y + c * 0.66, 2, c * 0.22);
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

const MAT_CONFIG = {
  plain:      { roughness: 0.72, metalness: 0.04, normalScale: 0.25 },
  plaster:    { roughness: 0.92, metalness: 0.0,  normalScale: 0.48, dampBase: true },
  concrete:   { roughness: 0.92, metalness: 0.0,  normalScale: 0.65, dampBase: true },
  brick:      { roughness: 0.88, metalness: 0.0,  normalScale: 1.2,  dampBase: true, desat: 0.22 },
  stone:      { roughness: 0.88, metalness: 0.02, normalScale: 1.15, dampBase: true },
  moss:       { roughness: 0.94, metalness: 0.0,  normalScale: 1.1,  dampBase: true },
  wood:       { roughness: 0.84, metalness: 0.0,  normalScale: 0.9 },
  logs:       { roughness: 0.92, metalness: 0.0,  normalScale: 1.3 },
  metal:      { roughness: 0.78, metalness: 0.52, normalScale: 1.0,  dampBase: true, rust: true, desat: 0.26 },
  roof:       { roughness: 0.84, metalness: 0.04, normalScale: 1.15 },
  cloth:      { roughness: 0.95, metalness: 0.0,  normalScale: 0.45 },
  crate:      { roughness: 0.86, metalness: 0.04, normalScale: 0.95 },
  fencePanel: { roughness: 0.92, metalness: 0.0,  normalScale: 0.9,  dampBase: true },
};

/**
 * Patches a MeshStandardMaterial with world-space anti-tiling macro variation, optional ground-level dampness,
 * subtle rust/weathering on metal, and mild desaturation for natural painterly tones.
 */
function patchWorldWeathering(mat, macroNoise, cfg, name) {
  const prev = mat.onBeforeCompile;
  const dampStr = cfg.dampBase ? '0.20' : '0.0';
  const desatStr = (cfg.desat ?? 0).toFixed(2);
  const rustStr = cfg.rust ? '0.32' : '0.0';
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
        // Subtle anti-tiling luminance & warmth shift
        diffuseColor.rgb *= mix(0.91, 1.08, macro);
        // Optional subtle saturation pullback for brick/containers
        if (${desatStr} > 0.01) {
          float lu = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lu), ${desatStr} * (0.75 + 0.5 * (1.0 - macro)));
        }
        // Subtle rust & grime patches on metal near bottom edges
        if (${rustStr} > 0.01) {
          float lowMask = 1.0 - smoothstep(0.0, 1.8, vWPos.y);
          float rustMask = smoothstep(0.56, 0.82, mn1 * 0.65 + mn2 * 0.35 + lowMask * 0.25) * ${rustStr};
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.11, 0.06), rustMask);
        }
        // Subtle dampness / splash stain only right at ground level on exterior walls
        if (${dampStr} > 0.01) {
          float damp = (1.0 - smoothstep(0.0, 0.75, vWPos.y)) * (0.55 + 0.45 * mn1);
          diffuseColor.rgb *= 1.0 - damp * ${dampStr};
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float rVar = texture2D(uMacroNoise, (abs(vWNrm.y) > 0.65 ? vWPos.xz : vec2(vWPos.x + vWPos.z, vWPos.y)) * 0.043).r;
        roughnessFactor = clamp(roughnessFactor + (rVar - 0.5) * 0.18, 0.08, 0.98);`);
  };
  mat.customProgramCacheKey = () => `pbr-${name}`;
  return mat;
}

/**
 * Glass with procedural 3D parallax fake rooms behind the pane + crisp PMREM sky Fresnel reflections.
 */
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
        // Interior fake room ray-box intersection in world cell space
        vec3 Vw = normalize(vGlassWPos - cameraPosition);
        vec3 Nw = normalize(vGlassWNrm);
        float ndv = clamp(abs(dot(-Vw, Nw)), 0.0, 1.0);
        float fresnel = 0.08 + 0.92 * pow(1.0 - ndv, 4.0);
        // Only show warm interior rooms on vertical architectural glass (shopfronts / windows); car windows stay sleek dark tinted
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

export function createMaterials(maxAniso) {
  const mats = {}, textures = [];
  const keep = (t) => { t.anisotropy = maxAniso; textures.push(t); return t; };
  const macroNoise = keep(noiseTexture());
  let seed = 1;

  for (const name of Object.keys(PBR_DRAW)) {
    const S = 256;
    const [c, g] = canvas(S);
    const [hc, h] = canvas(S);
    const [rc, ro] = canvas(S);
    PBR_DRAW[name](g, h, ro, S, rng(seed++ * 31));
    const cfg = MAT_CONFIG[name] ?? MAT_CONFIG.plain;
    const map = keep(texture(c, { srgb: true, aniso: maxAniso }));
    const normalMap = keep(heightCanvasToNormal(hc, S, 2.4, maxAniso));
    const roughnessMap = keep(texture(rc, { srgb: false, aniso: maxAniso }));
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
    const S = name === 'church' ? 512 : 768;
    const [c, g] = canvas(S);
    const [d, e] = canvas(S);
    const [hc, h] = canvas(S);
    const [rc, ro] = canvas(S);
    e.fillStyle = '#000'; e.fillRect(0, 0, S, S);
    FACADE[name](g, e, h, ro, S, rng(seed++ * 31));
    const emissiveIntensity = name === 'church' ? 0.95 : 1.38;
    const mat = new THREE.MeshStandardMaterial({
      map: keep(texture(c, { srgb: true, aniso: maxAniso })),
      emissiveMap: keep(texture(d, { srgb: true, aniso: maxAniso })),
      emissive: 0xffe2b8,
      emissiveIntensity,
      normalMap: keep(heightCanvasToNormal(hc, S, 2.2, maxAniso)),
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: keep(texture(rc, { srgb: false, aniso: maxAniso })),
      roughness: 1.0,
      metalness: 0.04,
      vertexColors: true,
    });
    mats[name] = patchWorldWeathering(mat, macroNoise, { dampBase: true }, `facade-${name}`);
  }

  // Glossy metallic car paint (reflects PMREM sky nicely)
  mats.carPaint = new THREE.MeshStandardMaterial({
    roughness: 0.24,
    metalness: 0.36,
    vertexColors: true,
  });

  // Reflective glass with procedural fake interior rooms
  mats.glass = createFakeRoomGlassMaterial(macroNoise);

  // Gleaming frosty ice for icicles and frozen fountain
  mats.ice = new THREE.MeshStandardMaterial({
    color: 0xe6f6ff,
    roughness: 0.12,
    metalness: 0.06,
    vertexColors: true,
  });

  return { mats, textures, macroNoise };
}

/** Procedural PBR detail textures for terrain surfaces (asphalt, cobble, snow, soil). */
export function createGroundDetailMaps(maxAniso) {
  const S = 256;
  const r = rng(404);
  const pack = (drawFn, strength) => {
    const [ac, ag] = canvas(S);
    const [hc, hg] = canvas(S);
    const [rc, rg] = canvas(S);
    drawFn(ag, hg, rg, S, r);
    const normal = heightCanvasToNormal(hc, S, strength, maxAniso);
    // Combine albedo-detail (R) + roughness (G) + puddle/sparkle (B) into one compact texture per surface
    const aDat = ag.getImageData(0, 0, S, S).data;
    const rDat = rg.getImageData(0, 0, S, S).data;
    const hDat = hg.getImageData(0, 0, S, S).data;
    const packed = new Uint8Array(S * S * 4);
    for (let i = 0; i < S * S; i++) {
      packed[i * 4] = aDat[i * 4];
      packed[i * 4 + 1] = rDat[i * 4];
      packed[i * 4 + 2] = hDat[i * 4];
      packed[i * 4 + 3] = 255;
    }
    const info = new THREE.DataTexture(packed, S, S, THREE.RGBAFormat);
    info.wrapS = info.wrapT = THREE.RepeatWrapping;
    info.flipY = true;
    info.generateMipmaps = true;
    info.minFilter = THREE.LinearMipmapLinearFilter;
    info.magFilter = THREE.LinearFilter;
    info.anisotropy = maxAniso;
    info.needsUpdate = true;
    return { normal, info };
  };

  // Asphalt aggregate + subtle cracks
  const asphalt = pack((g, h, ro, N, rr) => {
    g.fillStyle = grey(128); g.fillRect(0, 0, N, N);
    h.fillStyle = grey(128); h.fillRect(0, 0, N, N);
    ro.fillStyle = grey(196); ro.fillRect(0, 0, N, N);
    speckle(g, 5500, N, rr, { lo: 75, hi: 185, a: 0.35, min: 0.8, max: 2.2 });
    speckle(h, 6000, N, rr, { lo: 60, hi: 205, a: 0.45, min: 0.8, max: 2.4 });
    speckle(ro, 1800, N, rr, { lo: 150, hi: 235, a: 0.3, min: 1.5, max: 5 });
    // Subtle hairline tarmac cracks
    g.strokeStyle = grey(55, 0.45); h.strokeStyle = grey(30, 0.7); g.lineWidth = 1.2; h.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) {
      let x = rr() * N, y = rr() * N;
      g.beginPath(); h.beginPath(); g.moveTo(x, y); h.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (rr() - 0.5) * 45; y += (rr() - 0.5) * 45; g.lineTo(x, y); h.lineTo(x, y); }
      g.stroke(); h.stroke();
    }
  }, 2.4);

  // Interlocking cobblestones
  const cobble = pack((g, h, ro, N, rr) => {
    g.fillStyle = grey(78); g.fillRect(0, 0, N, N);
    h.fillStyle = grey(24); h.fillRect(0, 0, N, N);
    ro.fillStyle = grey(240); ro.fillRect(0, 0, N, N);
    const n = 10, w = N / n;
    for (let j = 0; j < n; j++) for (let i = -1; i <= n; i++) {
      const x = i * w + (j % 2) * w * 0.5 + 1.5, y = j * w + 1.5;
      g.fillStyle = grey(118 + rr() * 48);
      g.beginPath(); g.roundRect(x, y, w - 3, w - 3, 5); g.fill();
      h.fillStyle = grey(175 + rr() * 55);
      h.beginPath(); h.roundRect(x + 1, y + 1, w - 5, w - 5, 5); h.fill();
      ro.fillStyle = grey(135 + rr() * 50);
      ro.beginPath(); ro.roundRect(x, y, w - 3, w - 3, 5); ro.fill();
    }
    speckle(h, 1500, N, rr, { lo: 100, hi: 220, a: 0.2, min: 1, max: 2 });
  }, 3.0);

  // Wind-sculpted snow + micro-sparkle crystals
  const snow = pack((g, h, ro, N, rr) => {
    g.fillStyle = grey(134); g.fillRect(0, 0, N, N);
    h.fillStyle = grey(128); h.fillRect(0, 0, N, N);
    ro.fillStyle = grey(164); ro.fillRect(0, 0, N, N);
    for (let i = 0; i < 45; i++) {
      const x = rr() * N, y = rr() * N, rx = 18 + rr() * 44, ry = 5 + rr() * 14;
      h.fillStyle = grey(rr() < 0.5 ? 92 : 168, 0.22);
      for (const dx of [0, -N, N]) for (const dy of [0, -N, N]) {
        h.beginPath(); h.ellipse(x + dx, y + dy, rx, ry, 0.22, 0, 7); h.fill();
      }
    }
    speckle(g, 2400, N, rr, { lo: 112, hi: 162, a: 0.22, min: 1, max: 2.4 });
    speckle(h, 3000, N, rr, { lo: 102, hi: 158, a: 0.26, min: 1, max: 2.2 });
    speckle(ro, 1200, N, rr, { lo: 118, hi: 196, a: 0.25, min: 1, max: 3 });
  }, 1.8);

  // Granular jungle soil with scattered pebbles and organic humus
  const soil = pack((g, h, ro, N, rr) => {
    g.fillStyle = grey(126); g.fillRect(0, 0, N, N);
    h.fillStyle = grey(118); h.fillRect(0, 0, N, N);
    ro.fillStyle = grey(224); ro.fillRect(0, 0, N, N);
    speckle(g, 4500, N, rr, { lo: 68, hi: 186, a: 0.34, min: 1, max: 3.2 });
    speckle(h, 4800, N, rr, { lo: 55, hi: 200, a: 0.36, min: 1, max: 3.5 });
    // Scattered rounded pebbles
    for (let i = 0; i < 95; i++) {
      const x = rr() * N, y = rr() * N, rad = 1.6 + rr() * 3.8;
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
  }, 2.8);

  return {
    asphalt, cobble, snow, soil,
    dispose() {
      for (const k of [asphalt, cobble, snow, soil]) { k.normal.dispose(); k.info.dispose(); }
    },
  };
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
    // Slight paper wear
    g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(x, y, cw, ch * 0.14);
  });
  return texture(c, { repeat: false, aniso: maxAniso });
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

/**
 * Foliage atlas: 2x2 cells.
 * (0,1) fuller painterly leaf cluster, (1,1) frosted winter twigs & pine needles, (0,0) lush fern frond, (1,0) solid white.
 */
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
  // (0,1): Rich, cohesive painterly leaf cluster (brighter, fuller overlapping leaves reduce noisy dark crown holes)
  g.fillStyle = grey(208);
  for (let i = 0; i < 24; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * h * 0.24;
    g.beginPath(); g.arc(h / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, 18 + r() * 16, 0, 7); g.fill();
  }
  for (let i = 0; i < 95; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * h * 0.36;
    leaf(h / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, a + (r() - 0.5) * 1.1, 32 + r() * 18, 12 + r() * 7, 195 + r() * 60);
  }
  // (1,1): Frosted winter twigs & pine shoots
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
  // (0,0): Lush fern frond with dense overlapping leaflets
  g.fillStyle = grey(200); g.fillRect(h / 2 - 3.5, h + 4, 7, h - 8);
  for (let i = 0; i < 28; i++) {
    const y = S - 10 - i * (h - 22) / 28;
    const l = Math.sin(Math.min(1, (i + 3) / 14) * 1.57) * (1 - i / 29) * h * 0.52 + 10;
    leaf(h / 2, y, -0.42, l, 7.5, 210 + r() * 45);
    leaf(h / 2, y, Math.PI + 0.42, l, 7.5, 210 + r() * 45);
  }
  // (1,0): Solid white cell
  g.fillStyle = '#fff'; g.fillRect(h + 2, h + 2, h - 4, h - 4);
  return texture(c, { repeat: false });
}
export const CELL = { leaf: [0.01, 0.51, 0.49, 0.99], twig: [0.51, 0.51, 0.99, 0.99], fern: [0.01, 0.01, 0.49, 0.49], solid: [0.75, 0.25, 0.75, 0.25] };

/** Tileable grey noise used for world anti-tiling and ground detail. */
export function noiseTexture() {
  const S = 256, [c, g] = canvas(S), r = rng(5);
  g.fillStyle = grey(128); g.fillRect(0, 0, S, S);
  speckle(g, 700, S, r, { a: 0.14, min: 8, max: 40 });
  speckle(g, 5000, S, r, { a: 0.35, max: 4 });
  speckle(g, 6000, S, r, { a: 0.5, max: 1.6 });
  return texture(c, { srgb: false });
}
