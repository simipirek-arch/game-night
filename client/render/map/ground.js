// PBR Terrain (fast 2048 macro paint + per-surface procedural normal/roughness/albedo with distance/grazing fade)
// and upgraded Water (animated flow normals, Fresnel, depth tint, caustics, organic broken shore foam, waterfall).
import * as THREE from 'three';
import { rng } from '../../../shared/rng.js';
import { canvas, css, texture, noiseTexture, layerTexture, createGroundDetailMaps } from './textures.js';
import { patchHeightFog } from './fog.js';
import { lookOf } from './looks.js';
import { createTerrain } from './terrain.js';
import { PALETTES } from './props-maps.js';

const COLORS = {
  city:   { snow: 0xe4eaf3, asphalt: 0x52565e, stone: 0xa6a19a, sand: 0xc2b08d, dirt: 0x86725c },
  jungle: { grass: 0x628536, dirt: 0x8a6a44, stone: 0x848264, sand: 0xbaa26e, water: 0x5a6846 },
  ...PALETTES,
};
const shadeHex = (c, k) => (Math.round((c >> 16) * k) << 16) | (Math.round((c >> 8 & 255) * k) << 8) | Math.round((c & 255) * k);
/** A soft edge in three steps: how far beyond the shape, and how strong. */
const SOFT = [[1, 0.22], [0.6, 0.3], [0.25, 0.42]];
const canBlur = () => 'filter' in CanvasRenderingContext2D.prototype;

/** Long asphalt rects. The pavement of a road drawn later must not run across them. */
const roadsOf = (map) => map.paint.map((o, i) => ({ o, i })).filter(({ o }) => o.k === 'rect' && o.type === 'asphalt' && Math.min(o.x1 - o.x0, o.z1 - o.z0) < 15 && Math.max(o.x1 - o.x0, o.z1 - o.z0) > 30);
/** Where a pavement (slabs) crosses an older road: rects that stay asphalt. */
function crossings(map) {
  const out = [], roads = map.districts ? roadsOf(map) : [];
  if (roads.length) map.paint.forEach((o, i) => {
    if (o.k !== 'rect' || o.tex !== 'slabs') return;
    for (const { o: q, i: j } of roads) {
      const x0 = Math.max(o.x0, q.x0), x1 = Math.min(o.x1, q.x1), z0 = Math.max(o.z0, q.z0), z1 = Math.min(o.z1, q.z1);
      if (j < i && x1 - x0 > 0.5 && z1 - z0 > 0.5) out.push({ i, x0, x1, z0, z1, c: q.c });
    }
  });
  return out;
}
/** Snow along the edges of the asphalt (not across crossings) and the lines on the road, which want more pixels than the rest. */
function paintLines(map, g, N) {
  const S = map.half * 2, k = N / S, X = (v) => (v + map.half) * k, r = rng(5), roads = map.paint.filter((o) => o.k === 'rect' && o.type === 'asphalt');
  const inside = (x, z, own) => roads.some((o) => o !== own && x > o.x0 + 0.3 && x < o.x1 - 0.3 && z > o.z0 + 0.3 && z < o.z1 - 0.3);
  g.strokeStyle = 'rgba(228,236,246,.52)'; g.lineWidth = 0.35 * k; g.lineCap = 'butt';
  for (const o of roads) for (const [x0, z0, x1, z1] of [[o.x0, o.z0, o.x1, o.z0], [o.x0, o.z1, o.x1, o.z1], [o.x0, o.z0, o.x0, o.z1], [o.x1, o.z0, o.x1, o.z1]]) {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 2)), at = (i) => [x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n];
    g.beginPath();
    for (let i = 0; i < n; i++) {
      if (r() < 0.12 || inside(...at(i + 0.5), o)) continue;
      const [a, b] = at(i), [c, d] = at(i + 1);
      g.moveTo(X(a), X(b)); g.lineTo(X(c), X(d));
    }
    g.stroke();
  }
  paintWear(map, g, k, X);
  for (const o of map.paint) {
    if (o.k === 'mark') { g.fillStyle = css(o.c, 0.88); g.fillRect(X(o.x0), X(o.z0), (o.x1 - o.x0) * k, (o.z1 - o.z0) * k); }
    if (o.k !== 'dash') continue;
    g.strokeStyle = css(o.c, 0.88); g.lineWidth = o.w * k; g.setLineDash([2.2 * k, 2.2 * k]);
    g.beginPath(); g.moveTo(X(o.x0), X(o.z0)); g.lineTo(X(o.x1), X(o.z1)); g.stroke(); g.setLineDash([]);
  }
}

/** What years leave on hard ground: lanes, repairs, tar, oil, covers and kerbs; seeded, so that everyone sees the same. */
function paintWear(map, g, k, X) {
  const r = rng(77), snowy = !!lookOf(map).snow;
  for (const o of map.paint) {
    if (o.k !== 'rect') continue;
    const w = o.x1 - o.x0, d = o.z1 - o.z0, along = w > d, W = Math.min(w, d), L = Math.max(w, d), P = (a, b) => (along ? [o.x0 + a, o.z0 + b] : [o.x0 + b, o.z0 + a]);
    const line = (a0, b0, a1, b1) => { g.beginPath(); g.moveTo(...P(a0, b0).map(X)); g.lineTo(...P(a1, b1).map(X)); g.stroke(); };
    const slab = (a, b, u, v) => { const [x, z] = P(a, b), [q, e] = along ? [u, v] : [v, u]; g.fillRect(X(x), X(z), q * k, e * k); g.strokeRect(X(x), X(z), q * k, e * k); };
    if (o.type === 'asphalt') {
      if (W > 5 && W < 14 && L > 24) for (const t of [0.19, 0.36, 0.64, 0.81]) { g.strokeStyle = 'rgba(16,17,21,.13)'; g.lineWidth = 0.62 * k; line(0, W * t, L, W * t); g.lineWidth = 0.3 * k; line(0, W * t, L, W * t); }
      const n = Math.min(60, Math.ceil(w * d / 130));
      for (let i = 0; i < n; i++) { // cut out and filled again
        const u = 1 + r() * 4, v = 0.7 + r() * 1.8, a = r() * (L - u), b = r() * Math.max(0.1, W - v), t = r();
        if (u > L || v > W) continue;
        g.fillStyle = t < 0.65 ? `rgba(22,23,27,${0.16 + r() * 0.2})` : `rgba(150,146,140,${0.1 + r() * 0.12})`; g.strokeStyle = 'rgba(10,10,12,.42)'; g.lineWidth = 0.05 * k; slab(a, b, u, v);
      }
      g.strokeStyle = 'rgba(9,9,11,.5)'; // tar in the cracks
      for (let i = 0; i < n; i++) { let a = r() * L, b = r() * W; const dir = r() < 0.6 ? 1.57 : 0; g.lineWidth = (0.05 + r() * 0.06) * k; g.beginPath(); g.moveTo(...P(a, b).map(X)); for (let j = 0; j < 7; j++) { a += Math.cos(dir) * 0.8 + (r() - 0.5) * 0.7; b += Math.sin(dir) * 0.8 + (r() - 0.5) * 0.7; if (a < 0 || a > L || b < 0 || b > W) break; g.lineTo(...P(a, b).map(X)); } g.stroke(); }
      for (let i = 0; i < n * 0.7; i++) { const [x, z] = P(r() * L, r() * W), q = 0.2 + r() * 0.7; for (const e of [1, 0.6]) { g.fillStyle = `rgba(12,11,14,${0.1 + r() * 0.12})`; g.beginPath(); g.ellipse(X(x), X(z), q * e * k, q * e * 0.7 * k, r() * 3, 0, 7); g.fill(); } }
      for (let i = 0; i < n / 7; i++) { const [x, z] = P(2 + r() * (L - 4), W * (0.3 + r() * 0.4)); g.fillStyle = 'rgba(58,56,56,.95)'; g.beginPath(); g.arc(X(x), X(z), 0.36 * k, 0, 7); g.fill(); g.strokeStyle = 'rgba(18,18,20,.8)'; g.lineWidth = 0.08 * k; g.stroke(); g.lineWidth = 0.05 * k; for (const e of [-0.15, 0, 0.15]) { g.beginPath(); g.moveTo(X(x - 0.24), X(z + e)); g.lineTo(X(x + 0.24), X(z + e)); g.stroke(); } }
      if (W > 14) for (let i = 0; i < n / 5; i++) { const [x, z] = P(4 + r() * (L - 8), 4 + r() * (W - 8)), q = 2.5 + r() * 3, a = r() * 6.28, b = a + 1 + r() * 3; g.strokeStyle = 'rgba(14,14,17,.22)'; g.lineWidth = 0.22 * k; for (const e of [0, 1.5]) { g.beginPath(); g.arc(X(x), X(z), (q + e) * k, a, b); g.stroke(); } } // somebody turned here
    } else if (o.tex === 'slabs' && W > 1.2 && W < 5 && L > 10) { // kerbs of a pavement
      for (const b of [0.1, W - 0.1]) { g.strokeStyle = snowy ? 'rgba(196,200,208,.85)' : 'rgba(190,184,172,.8)'; g.lineWidth = 0.24 * k; line(0, b, L, b); g.strokeStyle = 'rgba(30,30,34,.4)'; g.lineWidth = 0.05 * k; line(0, b < 1 ? 0.24 : W - 0.24, L, b < 1 ? 0.24 : W - 0.24); }
    }
  }
}

function paintGround(map, N) {
  if (N > 2048) { // blurs take too long on such a canvas: only the lines are drawn in full
    const [cv, g] = canvas(N);
    g.imageSmoothingQuality = 'high'; g.drawImage(paintGround(map, 0), 0, 0, N, N); paintLines(map, g, N);
    return cv;
  }
  const lines = N > 0; N ||= 2048;
  const [cv, g] = canvas(N), S = map.half * 2, k = N / S, r = rng(3), col = COLORS[map.id];
  const X = (v) => (v + map.half) * k;
  g.fillStyle = css(col[map.baseType]); g.fillRect(0, 0, N, N);

  const [bl, b] = canvas(128, 128, true), id = b.createImageData(128, 128);
  for (let i = 0; i < 128 * 128; i++) {
    const v = r() < 0.5 ? 24 : 236;
    id.data.set([v, v, v, r() * (map.env.snow || map.id === 'city' ? 18 : 54)], i * 4);
  }
  b.putImageData(id, 0, 0);
  const blotches = () => { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(bl, 0, 0, N, N); };
  if (!lookOf(map).snow) blotches();

  const pattern = (tex) => {
    const [pc, p] = canvas(256), n = tex === 'cobble' ? 12 : 4, w = 256 / n;
    p.fillStyle = 'rgba(42,40,38,.58)'; p.fillRect(0, 0, 256, 256);
    for (let j = 0; j < n; j++) for (let i = -1; i < n; i++) {
      const v = 148 + r() * 76;
      p.fillStyle = `rgba(${v | 0},${(v * 0.98) | 0},${(v * 0.94) | 0},.92)`;
      p.beginPath();
      p.roundRect(i * w + (j % 2) * w / 2 + 1.8, j * w + 1.8, w - 3.6, w - 3.6, tex === 'cobble' ? 4 : 1);
      p.fill();
    }
    const pt = g.createPattern(pc, 'repeat');
    pt.setTransform(new DOMMatrix().scale((tex === 'cobble' ? 3 : 4) * k / 256));
    return pt;
  };
  const trace = (pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(X(p[0]), X(p[1])) : g.moveTo(X(p[0]), X(p[1])))); };
  g.lineJoin = g.lineCap = 'round';

  const over = crossings(map);
  map.paint.forEach((o, at) => {
    const c = css(o.c ?? col[o.type]);
    if (o.k === 'rect' || o.k === 'circle') {
      const shape = () => {
        g.beginPath();
        if (o.k === 'rect') g.rect(X(o.x0), X(o.z0), (o.x1 - o.x0) * k, (o.z1 - o.z0) * k);
        else g.arc(X(o.x), X(o.z), o.r * k, 0, 7);
        g.fill();
      };
      g.fillStyle = g.strokeStyle = c;
      if (o.soft) for (const [q, a] of SOFT) { g.globalAlpha = a; g.lineWidth = o.soft * 2 * q * k; shape(); g.stroke(); }
      g.globalAlpha = 1; shape();
      if (o.tex) { g.globalAlpha = 0.52; g.fillStyle = pattern(o.tex); shape(); g.globalAlpha = 1; }
      for (const q of over) if (q.i === at) { g.fillStyle = css(q.c ?? col.asphalt); g.fillRect(X(q.x0), X(q.z0), (q.x1 - q.x0) * k, (q.z1 - q.z0) * k); }
    } else if (o.k === 'path') {
      g.strokeStyle = c; trace(o.pts);
      if (o.soft) for (const [q, a] of SOFT) { g.globalAlpha = a; g.lineWidth = (o.w + o.soft * q) * k; g.stroke(); }
      g.globalAlpha = 1; g.lineWidth = o.w * k; g.stroke();
      if (o.tracks) {
        const cold = map.env.snow; // trodden snow instead of mud and grass
        g.strokeStyle = cold ? 'rgba(126,136,154,.5)' : 'rgba(58,38,20,.52)'; g.lineWidth = 3.1 * k; trace(o.pts); g.stroke();
        g.strokeStyle = css(col.dirt, 0.92); g.lineWidth = 1.45 * k; trace(o.pts); g.stroke();
        g.strokeStyle = cold ? 'rgba(236,242,250,.7)' : 'rgba(72,102,40,.45)'; g.lineWidth = 0.85 * k; trace(o.pts); g.stroke();
      }
    } else if (o.k === 'raster') {
      const n = S * 2, [rc, q] = canvas(n, n, true), im = q.createImageData(n, n), rgb = o.types.map((t) => new THREE.Color(col[t]).getHex());
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const t = o.types.indexOf(map.groundType((i + 0.5) / 2 - map.half, (j + 0.5) / 2 - map.half));
        if (t >= 0) im.data.set([rgb[t] >> 16, (rgb[t] >> 8) & 255, rgb[t] & 255, 235], (j * n + i) * 4);
      }
      q.putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(rc, 0, 0, N, N);
    }
  });

  if (lines) paintLines(map, g, N);

  // Paint soft overlays on a smaller 512px layer & blur there (much faster than blurring at full canvas resolution!)
  if (map.id === 'city') {
    const L = S > 220 ? 1024 : 512, [lc, l] = canvas(L), e = L / S, E = (v) => (v + map.half) * e;
    for (let i = 0; i < 400; i++) {
      const x = r() * S - map.half, z = r() * S - map.half, t = map.groundType(x, z);
      if (t === 'snow') continue;
      l.fillStyle = `rgba(228,236,247,${t === 'asphalt' ? 0.14 : 0.34})`;
      l.beginPath(); l.ellipse(E(x), E(z), (0.5 + r() * 2) * e, (0.3 + r() * 0.9) * e, r() * 3, 0, 7); l.fill();
    }
    const [lbc, lb] = canvas(L);
    if (canBlur()) lb.filter = `blur(${0.45 * e}px)`;
    lb.drawImage(lc, 0, 0);
    g.drawImage(lbc, 0, 0, N, N);

    g.strokeStyle = 'rgba(24,26,32,.16)'; g.lineWidth = 0.7 * k;
    for (const v of [-60, 60]) for (const lane of [-2.8, -1.3, 1.3, 2.8]) {
      trace([[-60, v + lane], [60, v + lane]]); g.stroke();
      trace([[v + lane, -60], [v + lane, 60]]); g.stroke();
    }
  } else if (!map.env.snow) {
    const { x: sx, z: sz } = map.shop;
    const L = S > 220 ? 1024 : 512, [lc, l] = canvas(L), e = L / S, E = (v) => (v + map.half) * e;
    for (let i = 0; i < 480; i++) {
      const x = r() * S - map.half, z = r() * S - map.half;
      const t = map.groundType(x, z);
      if (t !== 'dirt' && t !== 'grass') continue;
      l.fillStyle = t === 'dirt'
        ? (r() < 0.5 ? `rgba(68,46,24,${0.12 + r() * 0.18})` : `rgba(148,118,74,${0.12 + r() * 0.16})`)
        : css(shadeHex(col.grass, 0.72), 0.14 + r() * 0.16);
      l.beginPath(); l.ellipse(E(x), E(z), (0.6 + r() * 2.4) * e, (0.4 + r() * 1.4) * e, r() * 3.14, 0, 7); l.fill();
    }
    for (let i = 0; i < 95; i++) {
      const a = r() * 6.283, dist = 11.5 + r() * 4.2;
      l.fillStyle = css(shadeHex(col.grass, 0.94), 0.32 + r() * 0.35);
      l.beginPath(); l.ellipse(E(sx + Math.cos(a) * dist), E(sz + Math.sin(a) * dist), (0.7 + r() * 1.5) * e, (0.5 + r() * 1.1) * e, r() * 3, 0, 7); l.fill();
    }
    const [lbc, lb] = canvas(L);
    if (canBlur()) lb.filter = `blur(${0.38 * e}px)`;
    lb.drawImage(lc, 0, 0);
    g.drawImage(lbc, 0, 0, N, N);

    // Truck tyre tracks curving through the camp yard
    g.strokeStyle = 'rgba(54,34,16,0.4)';
    g.lineWidth = 0.55 * k;
    for (const off of [-0.95, 0.95]) {
      trace([[sx - 15 + off, sz + 11], [sx - 6 + off, sz + 5], [sx - 1 + off, sz + 2], [sx + 3 + off, sz - 4], [sx + 6 + off, sz - 9]]); g.stroke();
      trace([[sx - 11, sz + 15 + off], [sx - 4, sz + 9 + off], [sx + 4, sz + 6 + off], [sx + 9, sz + 1 + off]]); g.stroke();
    }

    // Crisp unblurred pebbles scattered over dirt roads and the camp yard
    for (let i = 0; i < 1200; i++) {
      const px = r() * S - map.half, pz = r() * S - map.half;
      if (map.groundType(px, pz) !== 'dirt') continue;
      const v = 128 + r() * 72;
      g.fillStyle = `rgba(${v | 0},${(v * 0.94) | 0},${(v * 0.82) | 0},${0.45 + r() * 0.38})`;
      const pr = (0.06 + r() * 0.14) * k;
      g.beginPath(); g.ellipse(X(px), X(pz), pr, pr * 0.72, r() * 3.14, 0, 7); g.fill();
    }
    blotches();
  }

  // Contact AO blobs: rasterized & blurred on a fast 512px offscreen canvas before compositing onto N x N
  const M = S > 220 ? 1024 : 512, [ac, a] = canvas(M), m = M / S, Y = (v) => (v + map.half) * m;
  a.fillStyle = '#000';
  for (const c of map.colliders) {
    const box = c.t !== 'cyl', x = box ? (c.min[0] + c.max[0]) / 2 : c.x, z = box ? (c.min[2] + c.max[2]) / 2 : c.z, y = map.heightAt(x, z);
    if ((box ? c.min[1] : c.y0) > y + 0.3 || (box ? c.max[1] : c.y1) < y + 0.3) continue;
    if (box) a.fillRect(Y(c.min[0]) - 0.8, Y(c.min[2]) - 0.8, (c.max[0] - c.min[0]) * m + 1.6, (c.max[2] - c.min[2]) * m + 1.6);
    else { a.beginPath(); a.arc(Y(x), Y(z), c.r * m + 1, 0, 7); a.fill(); }
  }
  for (const p of map.props) {
    if (p.type === 'tree' || p.type === 'bush') {
      const rad = p.type === 'tree' ? (p.kind === 'kapok' ? 3.2 : 1.7) * (p.s || 1) : 0.75 * (p.s || 1);
      a.beginPath(); a.arc(Y(p.x), Y(p.z), rad * m, 0, 7); a.fill();
    }
  }
  const [abc, ab] = canvas(M);
  if (canBlur()) ab.filter = `blur(${1.4 * m}px)`;
  ab.globalAlpha = 0.24; ab.drawImage(ac, 0, 0);
  if (canBlur()) ab.filter = `blur(${0.45 * m}px)`;
  ab.globalAlpha = 0.36; ab.drawImage(ac, 0, 0);
  g.drawImage(abc, 0, 0, N, N);
  return cv;
}

/**
 * Encodes groundType(x, z) into a smooth RGBA mask texture (two layers) for per-surface PBR detail.
 * In jungle, cobbles (G) are restricted strictly to paved temple/ruins circles; steep 'stone' banks use natural rock (A)!
 */
function buildGroundTypeMask(map) {
  const n = map.half > 110 ? 1024 : 256, S = map.half * 2, city = map.id === 'city', snowy = map.env.snow;
  const cobbleAreas = !city ? map.paint.filter((o) => o.tex === 'cobble') : [];
  const inCobble = (x, z) => {
    for (const o of cobbleAreas) {
      if (o.k === 'circle' && Math.hypot(x - o.x, z - o.z) <= o.r) return true;
      if (o.k === 'rect' && x >= o.x0 && x <= o.x1 && z >= o.z0 && z <= o.z1) return true;
    }
    return false;
  };

  const data = new Uint8Array(n * n * 4), more = new Uint8Array(n * n * 4), hard = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    const z = ((j + 0.5) / n) * S - map.half;
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * S - map.half;
      const t = map.groundType(x, z);
      const o = ((n - 1 - j) * n + i) * 4;
      if (t === 'asphalt') more[o] = 255; else if (t === 'sand') more[o + 1] = 255; else if (t === 'dirt') more[o + 2] = 255;
      hard[o >> 2] = t === 'asphalt' || t === 'stone' ? 1 : 0;
      if (city) {
        data[o] = t === 'asphalt' ? 255 : 0;      // R: wet asphalt
        data[o + 1] = t === 'stone' ? 255 : 0;    // G: cobbles / stone slabs
        data[o + 2] = t === 'snow' ? 255 : 0;     // B: snow
        data[o + 3] = (t === 'dirt' || t === 'sand') ? 255 : 0; // A: dirt / sand
      } else if (snowy) {
        const isCob = t === 'stone' && inCobble(x, z);
        data[o] = t === 'stone' && !isCob ? 255 : 0;              // R: bare rock
        data[o + 1] = isCob ? 255 : 0;                            // G: cobbles
        data[o + 2] = t !== 'stone' ? 255 : 0;                    // B: snow, also the trodden one
      } else {
        const isCob = t === 'stone' && inCobble(x, z);
        const isBankRock = (t === 'stone' && !isCob) || (t === 'sand' && map.id === 'jungle') || t === 'water';
        data[o] = t === 'dirt' || t === 'asphalt' || (t === 'sand' && map.id !== 'jungle') ? 255 : 0; // R: soil / pebbles
        data[o + 1] = isCob ? 255 : 0;            // G: temple & ruins cobbles ONLY
        data[o + 2] = t === 'grass' ? 255 : 0;    // B: grass / forest floor
        data[o + 3] = isBankRock ? 255 : 0;       // A: natural steep rock / muddy riverbank (zero fish-scales!)
      }
    }
  }
  const cell = (v) => Math.max(0, Math.min(n, Math.round(((v + map.half) / S) * n)));
  if (city) for (const o of crossings(map)) for (let j = cell(o.z0); j < cell(o.z1); j++) for (let i = cell(o.x0); i < cell(o.x1); i++) { const q = ((n - 1 - j) * n + i) * 4; if (data[q + 1]) { data[q] = 255; data[q + 1] = 0; more[q] = 255; } }
  // A of the second mask: how much hard ground there is within some metres (1 = in the middle of it), for what gathers along its edges
  for (const step of [1, n]) for (let pass = 0; pass < 2; pass++) {
    const src = hard.slice(), R = n > 512 ? 3 : 2;
    for (let i = 0; i < n * n; i++) { let v = 0; for (let e = -R; e <= R; e++) v += src[Math.min(n * n - 1, Math.max(0, i + e * step))]; hard[i] = v / (2 * R + 1); }
  }
  for (let i = 0; i < n * n; i++) more[i * 4 + 3] = hard[i] * 255;
  return layerTexture([data, more], n);
}

/** Wear, tileable: R = cracks, G = grain, B = height of ripples in sand or drifts, A = blots. */
function wearTexture(aniso) {
  const S = 512, r = rng(909), out = new Uint8Array(S * S * 4), layer = (draw) => { const [c, g] = canvas(S, S, true); g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); draw(g); return g.getImageData(0, 0, S, S).data; };
  const tiled = (x, y, q, f) => { for (const dx of [0, -S, S]) for (const dy of [0, -S, S]) if (x + dx > -q && x + dx < S + q && y + dy > -q && y + dy < S + q) f(x + dx, y + dy); };
  const cracks = layer((g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.lineJoin = 'round';
    const run = (x, y, a, n, w) => { const pts = [[0, 0]]; for (let i = 0; i < n; i++) { a += (r() - 0.5) * 1.1; const [px, py] = pts[i]; pts.push([px + Math.cos(a) * 14, py + Math.sin(a) * 14]); if (n > 6 && r() < 0.22) run(x + px, y + py, a + (r() < 0.5 ? 1 : -1) * (0.6 + r()), Math.floor(n / 2), w * 0.7); } tiled(x, y, n * 14, (X, Y) => { g.strokeStyle = `rgba(255,255,255,${0.5 + w * 0.2})`; g.lineWidth = w; g.beginPath(); pts.forEach(([a1, b1]) => g.lineTo(X + a1, Y + b1)); g.stroke(); }); };
    for (let i = 0; i < 11; i++) run(r() * S, r() * S, r() * 6.28, 10 + Math.floor(r() * 12), 1.5 + r() * 1.2);
  });
  const blots = layer((g) => { for (let i = 0; i < 260; i++) { const q = 8 + r() * 46, v = r() < 0.5 ? 0 : 255, x = r() * S, y = r() * S; tiled(x, y, q, (X, Y) => { const l = g.createRadialGradient(X, Y, 0, X, Y, q); l.addColorStop(0, `rgba(${v},${v},${v},.34)`); l.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = l; g.fillRect(X - q, Y - q, q * 2, q * 2); }); } });
  const T = 6.28318 / S;
  for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i += 4) {
    const warp = Math.sin(x * T * 2 + Math.sin(y * T * 3) * 1.3) * 1.5 + Math.sin(x * T * 5 + y * T * 2) * 0.6 + (blots[i] - 128) / 60, w = Math.sin(y * T * 26 + warp * 1.7);
    out[i] = cracks[i]; out[i + 1] = 128 + (r() - 0.5) * 190 * (0.4 + 0.6 * r()); out[i + 2] = 128 + 100 * (w > 0 ? w ** 0.7 : -((-w) ** 1.4)) * (0.55 + 0.45 * Math.sin(x * T * 3 + y * T + 1)); out[i + 3] = blots[i];
  }
  const t = new THREE.DataTexture(out, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}
export function createGround(map, { size, aniso, fogUniforms = null }) {
  const city = map.id === 'city', snowy = !city && !!map.env.snow, winter = city || snowy; // the shader of the winter maps
  const tex = texture(paintGround(map, size), { repeat: false, aniso });
  const typeMask = buildGroundTypeMask(map), wear = wearTexture(aniso), look = lookOf(map), warm = COLORS[map.id];
  const details = createGroundDetailMaps(aniso, city ? 'city' : snowy ? 'snow' : 'green');
  const noise = noiseTexture();

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.85,
    metalness: 0.02,
  });

  const waterY = map.waterLevel ?? -999;

  mat.onBeforeCompile = (s) => {
    s.uniforms.uTypeMask = { value: typeMask };
    s.uniforms.uNoise = { value: noise };
    s.uniforms.uWear = { value: wear };
    s.uniforms.uDrift = { value: new THREE.Color(look.snow ? 0xe6edf6 : warm[look.litter ?? 'dirt']) };
    s.uniforms.uNrm = { value: details.normal }; s.uniforms.uInf = { value: details.info };
    details.tiles.forEach((tile, i) => { s.uniforms[`uTile${'ABCD'[i]}`] = tile; });
    s.uniforms.uIsCity = { value: winter ? 1.0 : 0.0 };
    s.uniforms.uWet = { value: look.wet ?? 0 };
    s.uniforms.uWaterY = { value: waterY }; s.uniforms.uMud = { value: look.mud ?? 0 }; s.uniforms.uGather = { value: look.gather ?? 0.8 }; s.uniforms.uWobble = { value: 1.7 / (map.half * 2) };

    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGPos;\nvarying vec2 vGUv;\nvarying vec3 vTanX;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vGPos = position;
        vGUv = uv;
        vTanX = normalize(mat3(viewMatrix) * vec3(1.0, 0.0, 0.0));`);

    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vGPos;
        varying vec2 vGUv;
        varying vec3 vTanX;
        // Direct3D allows 16 textures per shader and three.js takes some of them (test/shaders.test.js counts): put more layers
        // into these arrays instead of adding samplers. uTypeMask: 0 = kind of ground, 1 = asphalt, sand, soil, edges.
        uniform sampler2DArray uTypeMask, uNrm, uInf;
        uniform sampler2D uWear;
        uniform vec3 uDrift;
        uniform sampler2D uNoise;
        uniform float uTileA, uTileB, uTileC, uTileD;
        uniform float uIsCity, uWet, uWobble, uGather, uMud;
        uniform float uWaterY;`)
      .replace('#include <map_fragment>', `
        // Borders between two kinds of ground waver, except inside the hard ones with their lines
        vec4 gMore = texture(uTypeMask, vec3(vGUv, 1.0));
        vec2 gWob = vec2(texture2D(uNoise, vGPos.xz * 0.19).r - 0.5, texture2D(uNoise, vGPos.zx * 0.19 + 0.4).r - 0.5) + 0.5 * vec2(texture2D(uNoise, vGPos.xz * 0.61).r - 0.5, texture2D(uNoise, vGPos.zx * 0.61).r - 0.5);
        vec2 gUv = vGUv + gWob * uWobble * (1.0 - smoothstep(0.55, 0.95, gMore.a));
        diffuseColor *= texture2D(map, gUv);
        gMore = texture(uTypeMask, vec3(gUv, 1.0));
        vec4 gMask = texture(uTypeMask, vec3(gUv, 0.0));
        float wSum = max(gMask.r + gMask.g + gMask.b + gMask.a, 0.001);
        gMask /= wSum;

        // Dual-scale anti-tiled UVs for organic surfaces; single crisp scale for cobblestones (no moire waves!)
        float antiMix = texture2D(uNoise, vGPos.xz * 0.023).r;
        vec2 uv1 = vGPos.xz;
        vec2 uv2 = vec2(vGPos.x * 0.38 - vGPos.z * 0.21, vGPos.x * 0.21 + vGPos.z * 0.38);
        vec2 cobUv = vGPos.xz * uTileB;
        vec3 gToCam = cameraPosition - vGPos;
        float gCamDist = length(gToCam);

        // rgb = colour relative to the painted one (0.5 = the same), a = roughness
        vec4 infA = mix(texture(uInf, vec3(uv1 * uTileA, 0.0)), texture(uInf, vec3(uv2 * uTileA, 0.0)), antiMix * 0.5);
        vec4 infB = texture(uInf, vec3(cobUv, 1.0));
        vec4 infC = mix(texture(uInf, vec3(uv1 * uTileC, 2.0)), texture(uInf, vec3(uv2 * uTileC, 2.0)), antiMix * 0.5);
        vec4 infD = mix(texture(uInf, vec3(uv1 * uTileD, 3.0)), texture(uInf, vec3(uv2 * uTileD, 3.0)), antiMix * 0.5);
        float dn = texture2D(uNoise, vGPos.xz * 0.073).r * 0.55 + texture2D(uNoise, vGPos.zx * 0.018).r * 0.45;
        // Winter: rock or asphalt, cobbles, snow, dirt. Else: soil, cobbles, grass, banks.
        vec4 gInf = uIsCity > 0.5
          ? infA * (gMask.r + gMask.a) + infB * gMask.g + infC * gMask.b
          : infA * gMask.r + infB * gMask.g + infD * gMask.b + infC * gMask.a;
        gInf = mix(vec4(0.5, 0.5, 0.5, 0.9), gInf, step(0.5, dot(gMask, vec4(1.0))));
        // What the photos do not know: old asphalt and sand (outside of the city they share a layer with the soil)
        vec4 wA = texture2D(uWear, vGPos.xz * 0.155), wB = texture2D(uWear, vec2(vGPos.x * 0.047 - vGPos.z * 0.021, vGPos.x * 0.021 + vGPos.z * 0.047));
        float gFine = 1.0 - smoothstep(10.0, 46.0, gCamDist), asp = gMore.r, snd = gMore.g, grain = texture2D(uWear, vGPos.xz * 0.61).g - 0.5;
        vec3 oldAsp = vec3(0.5 + grain * 0.24 * gFine), dune = vec3(0.5 + grain * 0.12 * gFine + (wA.b - 0.5) * 0.09 * smoothstep(0.35, 0.62, wB.a * 0.7 + 0.15) * (0.35 + 0.65 * gFine));
        float own = uIsCity > 0.5 ? 0.0 : asp;
        gInf = mix(gInf, vec4(oldAsp, 0.86), own * 0.85); gInf = mix(gInf, vec4(dune, 0.93), snd * 0.9);
        diffuseColor.rgb *= gInf.rgb * 2.0 * mix(0.84, 1.14, dn);
        float blot = wB.a, blot2 = wA.a, big = texture2D(uWear, vGPos.zx * 0.0117 + 0.3).a;
        // Cracks, thicker ones towards the edges, and lighter, worn and stained parts
        float crack = asp * smoothstep(0.15, 0.75, max(wA.r * smoothstep(0.42, 0.6, blot + (1.0 - gMore.a) * 0.3), wB.r * 0.8 * gFine));
        diffuseColor.rgb *= 1.0 - crack * 0.6;
        diffuseColor.rgb *= 1.0 + asp * ((blot - 0.5) * 0.5 + (big - 0.5) * 0.5);
        // Sand: dark damp hollows and pale crests, shell grit
        diffuseColor.rgb *= 1.0 + snd * ((blot - 0.5) * 0.3 + (big - 0.5) * 0.34);
        float grit = step(0.93, texture2D(uWear, vGPos.xz * 0.37 + 0.21).g) * gFine; diffuseColor.rgb += snd * grit * vec3(0.16, 0.14, 0.11);
        // Soil and meadow: patches of other tones
        float soil = gMore.b, meadow = uIsCity > 0.5 ? 0.0 : gMask.b;
        diffuseColor.rgb *= 1.0 + soil * ((blot - 0.5) * 0.44 + (big - 0.5) * 0.3) * (uIsCity > 0.5 ? 0.45 : 1.0);
        diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.76, 0.88, 0.72), vec3(1.26, 1.12, 0.86), smoothstep(0.32, 0.68, big * 0.6 + blot * 0.4)), meadow);
        // Snow: blue hollows between wind-packed drifts, ice where it is trodden
        float snowK = uIsCity * gMask.b, packed = snowK * soil;
        float driftH = texture2D(uWear, vec2(vGPos.x * 0.034 + vGPos.z * 0.012, vGPos.z * 0.055)).b;
        diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.80, 0.87, 0.97), vec3(1.0, 0.995, 0.98), smoothstep(0.25, 0.75, driftH * 0.45 + big * 0.35 + blot * 0.2)), snowK);
        // Ridges that the wind has cut across its way (sastrugi) with blue lee sides, and a crust in other whites
        vec2 sw = vec2(vGPos.x * 0.92 + vGPos.z * 0.39, vGPos.z * 0.92 - vGPos.x * 0.39); sw.x += (blot - 0.5) * 2.4 + (big - 0.5) * 5.0;
        float windy = snowK * (1.0 - soil) * smoothstep(0.28, 0.5, big * 0.55 + driftH * 0.45), sastr = texture2D(uWear, vec2(sw.x * 0.155, sw.y * 0.026)).b, sFade = 1.0 - smoothstep(16.0, 60.0, gCamDist);
        diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.60, 0.72, 0.92), vec3(1.06, 1.045, 1.01), smoothstep(0.36, 0.58, sastr)), windy * (0.4 + 0.6 * sFade));
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 0.775, 0.86), snowK * (0.5 + 0.5 * smoothstep(0.4, 0.62, blot2 * 0.6 + big * 0.4)));
        diffuseColor.rgb *= 1.0 - packed * (0.10 + 0.16 * smoothstep(0.5, 0.62, blot2));
        // Sand, leaves' dust or snow gathers along the edges of hard ground and in its blots
        float rim = (asp + gMask.g * 0.6) * (1.0 - smoothstep(0.62, 0.98, gMore.a + (blot2 - 0.5) * 0.5));
        float drifted = clamp(rim * 0.85 + (asp + gMask.g * 0.5) * smoothstep(0.62, 0.74, blot * 0.6 + big * 0.5) * 0.4, 0.0, 0.92) * uGather;
        diffuseColor.rgb = mix(diffuseColor.rgb, uDrift * (0.8 + 0.4 * blot2) * mix(0.84, 1.14, dn), drifted);

        // City wet asphalt puddles
        float puddleN = texture2D(uNoise, vGPos.xz * 0.068).r * 0.6 + texture2D(uNoise, vGPos.zx * 0.14).r * 0.4;
        float gPuddle = uWet * (uIsCity > 0.5 ? gMask.r : clamp(asp * 1.3 + soil * 0.9 * uMud, 0.0, 1.0)) * smoothstep(0.50, 0.66, puddleN) * (1.0 - drifted);
        float gShore = uWet * (uIsCity > 0.5 ? gMask.r : asp + soil * uMud) * smoothstep(0.40, 0.52, puddleN) * 0.22; diffuseColor.rgb *= 1.0 - gShore; // wet around it
        diffuseColor.rgb *= 1.0 - gPuddle * 0.34;

        // Jungle wet riverbank darkening near water level
        float gWetBank = (1.0 - uIsCity) * (1.0 - smoothstep(uWaterY - 0.05, uWaterY + 0.52, vGPos.y));
        diffuseColor.rgb *= 1.0 - gWetBank * 0.32;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(gInf.a, 0.08, 0.98);
        roughnessFactor = mix(roughnessFactor, 0.09, gPuddle); roughnessFactor = mix(roughnessFactor, 0.42, packed * smoothstep(0.52, 0.66, blot2) * 0.8);
        roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.78, uWet * gMask.g * smoothstep(0.50, 0.78, puddleN));
        roughnessFactor = mix(roughnessFactor, 0.18, gWetBank);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 nA = mix(texture(uNrm, vec3(uv1 * uTileA, 0.0)).xyz, texture(uNrm, vec3(uv2 * uTileA, 0.0)).xyz, antiMix * 0.5) * 2.0 - 1.0;
        vec3 nB = texture(uNrm, vec3(cobUv, 1.0)).xyz * 2.0 - 1.0;
        vec3 nC = mix(texture(uNrm, vec3(uv1 * uTileC, 2.0)).xyz, texture(uNrm, vec3(uv2 * uTileC, 2.0)).xyz, antiMix * 0.5) * 2.0 - 1.0;
        vec3 nD = mix(texture(uNrm, vec3(uv1 * uTileD, 3.0)).xyz, texture(uNrm, vec3(uv2 * uTileD, 3.0)).xyz, antiMix * 0.5) * 2.0 - 1.0;

        // Weaken cobble normal with distance & grazing angle so squares never shimmer like waves
        float nDistFade = 1.0 - smoothstep(7.0, 30.0, gCamDist);
        float gElev = abs(gToCam.y) / max(gCamDist, 0.001);
        float cobbleStr = 0.68 * nDistFade * (0.28 + 0.72 * smoothstep(0.06, 0.36, gElev));

        vec3 gMapN = uIsCity > 0.5
          ? (nA * (gMask.r * 0.78 + gMask.a * 0.55) + nB * (gMask.g * cobbleStr) + nC * (gMask.b * 0.50 * (0.35 + 0.65 * nDistFade)))
          : (nA * (gMask.r * 0.78) + nD * (gMask.b * 0.75) + nB * (gMask.g * cobbleStr) + nC * (gMask.a * 0.82 * (0.4 + 0.6 * nDistFade)));
        vec2 e2 = vec2(0.004, 0.0); // relief of ripples in the sand and drifts in the snow
        vec2 rip = vec2(texture2D(uWear, vGPos.xz * 0.155 + e2.xy).b - texture2D(uWear, vGPos.xz * 0.155 - e2.xy).b, texture2D(uWear, vGPos.xz * 0.155 + e2.yx).b - texture2D(uWear, vGPos.xz * 0.155 - e2.yx).b);
        gMapN.xy = mix(gMapN.xy, vec2(-rip.x, rip.y) * 1.15 * smoothstep(0.38, 0.62, blot * 0.7 + big * 0.3) * nDistFade + grain * 0.12 * gFine, snd * 0.85);
        gMapN.xy = mix(gMapN.xy, vec2(grain * 0.35 * gFine) + vec2(-crack, crack) * 0.2, own * 0.85);
        vec2 dUv = vec2(vGPos.x * 0.034 + vGPos.z * 0.012, vGPos.z * 0.055);
        gMapN.xy += snowK * (1.0 - soil) * vec2(texture2D(uWear, dUv - e2.xy).b - texture2D(uWear, dUv + e2.xy).b, texture2D(uWear, dUv + e2.yx).b - texture2D(uWear, dUv - e2.yx).b) * 0.3;
        vec2 sUv = vec2(sw.x * 0.155, sw.y * 0.026), sg = vec2(texture2D(uWear, sUv - e2.xy).b - texture2D(uWear, sUv + e2.xy).b, texture2D(uWear, sUv + e2.yx).b - texture2D(uWear, sUv - e2.yx).b);
        gMapN.xy += windy * sFade * 2.2 * vec2(sg.x * 0.92 - sg.y * 0.07, sg.y * 0.17 - sg.x * 0.39);
        gMapN.xy *= 1.0 - gPuddle * 0.92;
        vec3 gT = normalize(vTanX - normal * dot(normal, vTanX));
        vec3 gB = cross(gT, normal); // +z, where the texture's v grows
        normal = normalize(gT * gMapN.x + gB * gMapN.y + normal * max(gMapN.z + 0.42, 0.3));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uIsCity > 0.5 && gMask.b > 0.2) {
          vec3 vw = gToCam / max(gCamDist, 0.001);
          float hSpark = fract(sin(dot(floor(vGPos.xz * 26.0), vec2(127.1, 311.7))) * 43758.5453);
          float vSpark = fract(sin(dot(floor(vGPos.xz * 26.0) + floor(vw.xz * 9.0), vec2(269.5, 183.3))) * 43758.5453);
          vec2 fSpark = fract(vGPos.xz * 26.0) - 0.5; // a grain in its cell, not the whole cell
          float glint = smoothstep(0.93, 0.99, hSpark * vSpark) * gMask.b * smoothstep(20.0, 2.0, gCamDist) * smoothstep(0.24, 0.06, length(fSpark));
          totalEmissiveRadiance += vec3(1.1, 1.15, 1.3) * glint * 1.6;
        }`);
  };
  mat.customProgramCacheKey = () => 'ground-pbr';
  if (fogUniforms) patchHeightFog(mat, fogUniforms, 'ground-hf');

  const { mesh, setQuality } = createTerrain(map, mat);
  return {
    mesh, setQuality, details, kind: city ? 'city' : snowy ? 'snow' : 'green',
    dispose() {
      mesh.dispose();
      mat.dispose();
      tex.dispose();
      typeMask.dispose(); wear.dispose();
      details.dispose();
      noise.dispose();
    },
  };
}

// ---- Upgraded Water (Point 4) ---------------------------------------------------------------------------------

export const WATER_NOISE = `
  float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1.,0.)), f.x), mix(h2(i+vec2(0.,1.)), h2(i+vec2(1.,1.)), f.x), f.y); }
  float fbmW(vec2 p){ return vn(p) * 0.55 + vn(p * 2.13 + 7.1) * 0.30 + vn(p * 4.47 - 3.3) * 0.15; }
  float waveH(vec2 p, float t){
    vec2 flow1 = p * vec2(0.85, 0.52) - vec2(0.0, t * 0.62);
    vec2 flow2 = p * vec2(1.45, 1.05) + vec2(t * 0.24, -t * 0.42);
    vec2 ripple = p * vec2(3.1, 2.7) + vec2(-t * 0.38, -t * 0.85);
    return fbmW(flow1) * 0.52 + vn(flow2) * 0.31 + vn(ripple) * 0.17;
  }`;

export function createWater(map, env, fogUniforms = null) {
  // 256x256 bilinear depth map matches the 1m height grid smoothly while cutting load-time heightAt calls by 4x
  const n = map.half > 110 ? 512 : 256, data = new Uint8Array(n * n), S = map.half * 2;
  for (let j = 0; j < n; j++) {
    const z = ((j + 0.5) / n) * S - map.half;
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * S - map.half;
      data[j * n + i] = Math.max(0, Math.min(255, Math.round((map.waterLevel - map.heightAt(x, z)) * 127 + 64)));
    }
  }
  const depth = new THREE.DataTexture(data, n, n, THREE.RedFormat);
  depth.magFilter = depth.minFilter = THREE.LinearFilter;
  depth.needsUpdate = true;

  const wf = map.props.find((p) => p.type === 'waterfall');
  const wfPos = wf ? new THREE.Vector2(wf.x, wf.z + 1.4) : new THREE.Vector2(9999, 9999);

  const color = (c) => new THREE.Color(c);
  const uniforms = {
    uTime: { value: 0 },
    uDepth: { value: depth },
    uHalf: { value: map.half },
    uFall: { value: 0 },
    uSun: { value: new THREE.Vector3(...env.sun).normalize() },
    uSunC: { value: color(env.sunColor) },
    uSkyTop: { value: color(env.sky[0]) },
    uSkyHor: { value: color(env.sky[1]) },
    uWaterfallXZ: { value: wfPos },
    uFogColor: fogUniforms ? fogUniforms.uFogColor : { value: color(env.fog[0]) },
    uFogSunColor: fogUniforms ? fogUniforms.uFogSunColor : { value: color(env.sunColor) },
    uFogNear: fogUniforms ? fogUniforms.uFogNear : { value: env.fog[1] },
    uFogFar: fogUniforms ? fogUniforms.uFogFar : { value: env.fog[2] },
    uFogBaseY: fogUniforms ? fogUniforms.uFogBaseY : { value: -0.8 },
    uFogFalloff: fogUniforms ? fogUniforms.uFogFalloff : { value: 0.075 },
    uFogHeightStr: fogUniforms ? fogUniforms.uFogHeightStr : { value: 0.5 },
    uFogSunStr: fogUniforms ? fogUniforms.uFogSunStr : { value: 0.45 },
    uFogEvent: fogUniforms ? fogUniforms.uFogEvent : { value: 0 },
  };

  const make = (fall) => new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: fall ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: { ...uniforms, uFall: { value: fall } },
    vertexShader: `
      uniform float uTime, uFall;
      varying vec3 vW;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        if (uFall > 0.5) {
          float arch = sin(uv.y * 3.14159) * 0.45 + (1.0 - uv.y) * 0.85;
          p.z += arch + sin(uv.x * 16.0 + uTime * 4.5) * 0.06;
        }
        vec4 w = modelMatrix * vec4(p, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: `
      uniform float uTime, uHalf, uFall, uFogNear, uFogFar, uFogBaseY, uFogFalloff, uFogHeightStr, uFogSunStr, uFogEvent;
      uniform sampler2D uDepth;
      uniform vec3 uSun, uSunC, uSkyTop, uSkyHor, uFogColor, uFogSunColor;
      uniform vec2 uWaterfallXZ;
      varying vec3 vW;
      varying vec2 vUv;
      ${WATER_NOISE}
      void main() {
        vec3 V = cameraPosition - vW;
        float dist = length(V);
        V /= max(dist, 0.0001);
        vec3 col;
        float a;

        if (uFall > 0.5) {
          float flowA = fbmW(vec2(vW.x * 1.9, vW.y * 0.42 + uTime * 3.6));
          float flowB = vn(vec2(vW.x * 4.2 + 3.0, vW.y * 0.85 + uTime * 5.2));
          float streaks = smoothstep(0.32, 0.74, flowA * 0.65 + flowB * 0.35);
          float crestFoam = smoothstep(0.75, 1.0, vUv.y) * 0.65;
          float baseSpray = smoothstep(0.28, 0.0, vUv.y) * 0.85;
          float edgeMask = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
          vec3 waterBody = mix(vec3(0.08, 0.32, 0.31), vec3(0.24, 0.56, 0.52), flowA);
          vec3 foamCol = mix(vec3(0.84, 0.94, 0.94), uSunC * 1.1, 0.18);
          float foam = clamp(streaks * 0.8 + crestFoam + baseSpray, 0.0, 1.0);
          col = mix(waterBody, foamCol, foam);
          a = clamp((0.68 + foam * 0.28) * edgeMask, 0.0, 0.96);
        } else {
          float eps = 0.09;
          float hc = waveH(vW.xz, uTime);
          float hx = waveH(vW.xz + vec2(eps, 0.0), uTime) - hc;
          float hz = waveH(vW.xz + vec2(0.0, eps), uTime) - hc;
          vec3 N = normalize(vec3(-hx * 2.2, 1.0, -hz * 2.2));

          float d = (texture2D(uDepth, vW.xz / (2.0 * uHalf) + 0.5).r * 255.0 - 64.0) / 127.0;
          float depth01 = clamp(d / 1.15, 0.0, 1.0);

          vec3 shallowCol = vec3(0.18, 0.44, 0.34);
          vec3 midCol = vec3(0.05, 0.25, 0.23);
          vec3 deepCol = vec3(0.015, 0.09, 0.11);
          vec3 bodyCol = mix(shallowCol, midCol, smoothstep(0.02, 0.45, depth01));
          bodyCol = mix(bodyCol, deepCol, smoothstep(0.45, 1.0, depth01));

          // Subtle animated shallow-water sun caustics
          float caust = pow(vn(vW.xz * 2.6 - vec2(0.0, uTime * 0.7) + N.xz * 1.5), 3.0);
          bodyCol += uSunC * caust * (1.0 - smoothstep(0.0, 0.65, d)) * 0.28;

          // Schlick Fresnel + sky/canopy reflection
          float ndv = max(dot(N, V), 0.0);
          float fresnel = 0.03 + 0.92 * pow(1.0 - ndv, 4.5);
          vec3 R = reflect(-V, N);
          vec3 skyRefl = mix(uSkyHor, uSkyTop, pow(clamp(R.y, 0.0, 1.0), 0.65));
          vec3 canopyRefl = vec3(0.10, 0.20, 0.09);
          skyRefl = mix(canopyRefl, skyRefl, smoothstep(0.02, 0.38, R.y));
          skyRefl = mix(skyRefl, uFogColor, uFogEvent * 0.85);

          col = mix(bodyCol, skyRefl, clamp(fresnel * 0.88, 0.0, 0.86));

          // Crisp sparkling HDR sun glints
          float specDot = max(dot(R, uSun), 0.0);
          col += uSunC * (pow(specDot, 220.0) * 2.8 + pow(specDot, 28.0) * 0.22) * (1.0 - uFogEvent * 0.85);

          // Organic broken shore foam: varying width along the bank, lacy noise breakup, soft feathered fade
          float bankVar = fbmW(vW.xz * 0.26 + vec2(3.1, -1.7));
          float bandWidth = 0.06 + bankVar * 0.34;
          float shoreDist = clamp(1.0 - d / max(bandWidth, 0.05), 0.0, 1.0) * smoothstep(-0.04, 0.03, d);
          float rippleWave = sin(d * 18.0 - uTime * 2.2 + bankVar * 7.0) * 0.5 + 0.5;
          float lacy = fbmW(vW.xz * 1.45 - vec2(0.0, uTime * 0.42)) * 0.62 + vn(vW.xz * 3.8 + vec2(uTime * 0.25, -uTime * 0.35)) * 0.38;
          // Break the line into patchy wisps that fade gently outward
          float patchPresence = smoothstep(0.30, 0.72, bankVar);
          float shoreFoam = pow(shoreDist, 1.35) * smoothstep(0.38, 0.76, lacy + shoreDist * 0.32 + rippleWave * 0.14) * (0.28 + 0.72 * patchPresence);

          // Plunge pool foam beneath waterfall + subtle mid-stream whitewater wisps
          float wfDist = length(vW.xz - uWaterfallXZ);
          float plungeFoam = smoothstep(7.5, 1.2, wfDist) * smoothstep(0.30, 0.70, fbmW(vW.xz * 1.4 - vec2(0.0, uTime * 1.8)));
          float streamFoam = smoothstep(0.76, 0.90, fbmW(vW.xz * vec2(2.4, 1.1) - vec2(0.0, uTime * 0.9))) * 0.28;

          float foam = clamp(shoreFoam * 0.72 + plungeFoam * 0.88 + streamFoam, 0.0, 1.0);
          vec3 foamCol = mix(vec3(0.78, 0.88, 0.84), vec3(0.95, 0.97, 0.94), lacy);
          col = mix(col, foamCol, foam * 0.68);

          // Feather shoreline alpha smoothly into the wet sand bank
          float edgeAlpha = smoothstep(-0.02, 0.08, d);
          a = clamp(mix(0.32, 0.92, smoothstep(0.0, 0.55, d)) * edgeAlpha + foam * 0.22, 0.0, 0.96);
        }

        // Unified height fog + Mie sun scattering + dense 'fog' event
        float hfLinear = smoothstep(uFogNear * mix(0.65, 0.25, uFogEvent), uFogFar, dist);
        float hfLow = exp(-max(0.0, vW.y - uFogBaseY) * mix(uFogFalloff, 0.015, uFogEvent));
        float hfMist = (1.0 - exp(-dist * (0.008 + uFogEvent * 0.045) * hfLow)) * uFogHeightStr;
        float hfDense = (1.0 - exp(-dist * dist * 0.001)) * uFogEvent;
        float hfFactor = clamp(max(max(hfLinear, hfMist), hfDense), 0.0, mix(0.96, 1.0, uFogEvent));
        float hfSun = max(dot(-V, uSun), 0.0);
        vec3 hfCol = mix(uFogColor, uFogSunColor * 1.15, (pow(hfSun, 6.0) * 0.72 + pow(hfSun, 24.0) * 0.28) * uFogSunStr);
        col = mix(col, hfCol, hfFactor);

        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const outer = [], geos = [];
  const mat = make(0), fallMat = make(1);
  const geo = new THREE.PlaneGeometry(S, S).rotateX(-Math.PI / 2);
  if (map.props.some((p) => p.type === 'sea')) {
    // The open sea south of the map; beyond the edge the depth of the last metre goes on
    const far = 900, sea = new THREE.PlaneGeometry(far * 2 + S, far).rotateX(-Math.PI / 2).translate(0, 0, map.half + far / 2), sides = new THREE.Mesh(sea, mat);
    sides.position.y = map.waterLevel; sides.renderOrder = 2; outer.push(sides); geos.push(sea);
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = map.waterLevel;
  mesh.renderOrder = 2;

  const group = new THREE.Group();
  group.add(mesh, ...outer);
  geos.push(geo);

  for (const p of map.props) {
    if (p.type === 'waterfall') {
      const g = new THREE.PlaneGeometry(p.w, p.h, 8, 10);
      geos.push(g);
      const f = new THREE.Mesh(g, fallMat);
      f.position.set(p.x, p.y + p.h / 2 - 0.15, p.z);
      f.renderOrder = 3;
      group.add(f);
    }
  }
  return {
    tints: ['uSunC', 'uSkyTop', 'uSkyHor'].map((k) => uniforms[k].value),
    group,
    update(t) { uniforms.uTime.value = t; },
    dispose() { geos.forEach((g) => g.dispose()); mat.dispose(); fallMat.dispose(); depth.dispose(); },
  };
}
