// The map on M: districts, roads, houses, the hunting ground, shop, truck, team mates and (for animals) the burrows.
// The background is painted once per map; the marks are redrawn a few times a second while the map is open.
import { MAPS } from '../../shared/defs.js';
import { el, setShown } from './dom.js';

const SIZE = 1024;                       // pixels of the painted background
const GROUND = { snow: '#dfe6ee', asphalt: '#5b6068', stone: '#b5b0a7', sand: '#d3c096', dirt: '#9c8262', grass: '#7f9c55', wood: '#9a754c', water: '#4c86a4', ice: '#b7dcec', metal: '#8b9098' };
const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

/** Seen from above: ground types with hill shading, water, and everything taller than a man. */
export function paintMap(map) {
  const c = document.createElement('canvas'), N = 512, S = map.half * 2, k = SIZE / S;
  c.width = c.height = SIZE;
  const g = c.getContext('2d'), small = document.createElement('canvas');
  small.width = small.height = N;
  const q = small.getContext('2d'), im = q.createImageData(N, N), step = S / N, water = hex(GROUND.water), other = hex(GROUND.stone);
  const colours = Object.fromEntries(Object.entries(GROUND).map(([t, v]) => [t, hex(v)])), above = new Float32Array(N);
  for (let j = 0, p = 0; j < N; j++) for (let i = 0, left = 0; i < N; i++, p += 4) {
    const x = (i + 0.5) * step - map.half, z = (j + 0.5) * step - map.half, h = map.heightAt(x, z);
    const wet = map.waterLevel != null && h < map.waterLevel - 0.05, rgb = wet ? water : colours[map.groundType(x, z)] ?? other;
    // Light from the north-west.
    const l = wet || !i || !j ? 1 : Math.max(0.62, Math.min(1.25, 1 + (h * 2 - left - above[i]) * 0.16 / step));
    left = above[i] = h;
    im.data[p] = rgb[0] * l; im.data[p + 1] = rgb[1] * l; im.data[p + 2] = rgb[2] * l; im.data[p + 3] = 255;
  }
  q.putImageData(im, 0, 0);
  g.imageSmoothingQuality = 'high';
  g.drawImage(small, 0, 0, SIZE, SIZE);
  const X = (v) => (v + map.half) * k;
  g.fillStyle = 'rgba(52,84,48,.75)';
  for (const p of map.props) if (p.type === 'tree' || p.type === 'plant' && p.s > 0.7) { g.beginPath(); g.arc(X(p.x), X(p.z), 1.7 * k, 0, 7); g.fill(); }
  g.fillStyle = '#6b4a3a';
  for (const b of map.colliders) {
    if (b.t === 'cyl' || Math.abs(b.min[0]) > map.half || Math.abs(b.min[2]) > map.half) continue;
    const w = b.max[0] - b.min[0], d = b.max[2] - b.min[2], x = (b.min[0] + b.max[0]) / 2, z = (b.min[2] + b.max[2]) / 2;
    if (w * d < 1.2 || w > S * 0.8 || d > S * 0.8 || b.max[1] - map.heightAt(x, z) < 1.9) continue;
    g.fillRect(X(b.min[0]), X(b.min[2]), Math.max(1.5, w * k), Math.max(1.5, d * k));
  }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.font = '800 25px "Trebuchet MS", sans-serif'; g.lineWidth = 6; g.strokeStyle = 'rgba(28,18,10,.85)'; g.fillStyle = '#fff4d8';
  for (const d of map.districts ?? []) {
    const half = g.measureText(d.name).width / 2 + 8, x = Math.max(half, Math.min(SIZE - half, X(d.x)));
    g.strokeText(d.name, x, X(d.z) - 34); g.fillText(d.name, x, X(d.z) - 34);
  }
  return c;
}

const LEGEND = [['zone', '◯ loviště'], ['shop', '🏪 výkup a obchod'], ['truck', '🛻 Kachnomobil'], ['mate', '▲ tvůj tým'], ['burrow', '● nora']];

/** state for draw(): {me: {x, z, yaw}, zone, shop, truck, mates: [{x, z, name, down}], burrows, things: [{kind: 'drop' | 'gold', x, z}]} */
export function createFullMap(root) {
  const canvas = el('canvas', 'fullmap-canvas'), title = el('b'), legend = el('div', 'fullmap-legend');
  const node = el('div', 'fullmap', el('div', 'fullmap-window', el('header', null, title, el('small', null, 'M – zavřít')), canvas, legend));
  canvas.width = canvas.height = SIZE;
  node.hidden = true;
  root.append(node);
  const g = canvas.getContext('2d');
  let ground = null, half = 80, at = 0, name = '';

  function label(text, x, y, colour) {
    g.font = '700 19px "Trebuchet MS", sans-serif'; g.lineWidth = 5; g.strokeStyle = 'rgba(20,14,9,.9)'; g.fillStyle = colour;
    g.strokeText(text, x, y); g.fillText(text, x, y);
  }
  const icon = (sign, x, y, size) => { g.font = `${size}px sans-serif`; g.lineWidth = 0; g.beginPath(); g.fillStyle = 'rgba(20,14,9,.82)'; g.arc(x, y, size * 0.72, 0, 7); g.fill(); g.strokeStyle = '#ffd86b'; g.lineWidth = 2.5; g.stroke(); g.fillStyle = '#fff'; g.fillText(sign, x, y + 2); };

  return {
    node,
    get open() { return !node.hidden; },
    setMap(map) { ground = paintMap(map); half = map.half; name = MAPS[map.id]?.name ?? ''; },
    show(on) { setShown(node, on && !!ground); at = 0; },
    draw(now, s) {
      if (node.hidden || now < at) return;
      at = now + 100;
      const k = SIZE / half / 2, X = (v) => (Math.max(-half, Math.min(half, v)) + half) * k;
      g.drawImage(ground, 0, 0);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      if (s.zone) {
        const { x, z, r } = s.zone;
        g.save(); g.beginPath(); g.rect(0, 0, SIZE, SIZE); g.moveTo(X(x) + r * k, X(z)); g.arc(X(x), X(z), r * k, 0, 7, true); g.fillStyle = 'rgba(20,16,12,.42)'; g.fill(); g.restore();
        g.beginPath(); g.arc(X(x), X(z), r * k, 0, 7); g.strokeStyle = '#ffb52e'; g.lineWidth = 6; g.setLineDash([22, 12]); g.stroke(); g.setLineDash([]);
      }
      for (const b of s.burrows ?? []) { g.beginPath(); g.arc(X(b.x), X(b.z), 9, 0, 7); g.fillStyle = '#5a3416'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#ffd9a0'; g.stroke(); if (!s.zone || Math.hypot(b.x - s.zone.x, b.z - s.zone.z) < s.zone.r + 15) label(b.name, X(b.x), X(b.z) + 22, '#ffd9a0'); }
      const arrow = (x, z, yaw, r, fill) => { g.save(); g.translate(X(x), X(z)); g.rotate(-yaw); g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.72, r * 0.8); g.lineTo(0, r * 0.4); g.lineTo(-r * 0.72, r * 0.8); g.closePath(); g.fillStyle = fill; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(20,14,9,.95)'; g.stroke(); g.restore(); };
      for (const m of s.mates) { arrow(m.x, m.z, m.yaw, 13, m.down ? '#ff6f61' : '#9fe07a'); label(m.name, X(m.x), X(m.z) - 24, m.down ? '#ff9d92' : '#c9f5b0'); }
      icon('🏪', X(s.shop.x), X(s.shop.z), 30);
      if (s.truck) icon('🛻', X(s.truck.x), X(s.truck.z), 26);
      for (const t of s.things ?? []) icon(t.kind === 'gold' ? '🦆' : '📦', X(t.x), X(t.z), 28);
      arrow(s.me.x, s.me.z, s.me.yaw, 19, '#ffffff');
      const head = [name, s.zone && `loviště: ${s.zone.name}`].filter(Boolean).join(' · ');
      if (title.textContent !== head) title.textContent = head;
      const shown = LEGEND.filter(([id]) => (id !== 'zone' || s.zone) && (id !== 'burrow' || s.burrows)).map(([, t]) => t).join('   ');
      if (legend.textContent !== shown) legend.textContent = shown;
    },
  };
}
