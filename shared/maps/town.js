// Building blocks of districts on big maps: roads with junctions, houses one can enter, rows, courtyards, woods, natural edges, shops, burrows and lots.
// How to use it: docs/V3.md, "How to build a district". Two rules keep bots and the truck moving, because their grid has 2 m cells:
// outer walls stand on even metres and the middle of a door on an odd metre (`shell` moves doors there by itself).

import { lerp } from './kit.js';
import { fitShop } from './shopkit.js';
import { createParts } from './parts.js';
import { PLACES } from './places.js';
import { LANDMARKS } from './lots.js';
import { INTERIORS, floorOf, furnishRoom, pickInteriorKind } from './interiors.js';

const PI = Math.PI;
const SNOW = ['plain', 0xf4f8ff];
const odd = (v) => Math.floor(v / 2) * 2 + 1;
const DOOR = 1.7, DOOR_H = 2.4, WALL = 0.3;
const FURNITURE = new Set(['shop', 'flat', 'store', 'pub', 'hall', 'empty', ...Object.keys(INTERIORS)]);
const OUTDOOR_PROPS = new Set(['tree', 'bush', 'plant', 'rock', 'log', 'stump', 'lamp', 'lamp2']);
const PLANT_TREES = new Set(['oak', 'gold', 'autumn', 'pine', 'mangrove']);
const SHELL_CELL = 32;

/** opt.top = what lies on roofs and walls: snow by default, null for bare. */
export function createTown(k, { top = SNOW } = {}) {
  const parts = createParts(k), roads = [], shells = [], pendingRooms = [], lit = top ? { top } : {};
  const map = { districts: [], shops: [], burrows: [], lots: [] };
  const turn = (x, z, q, lx, lz) => { const c = [1, 0, -1, 0][q & 3], s = [0, 1, 0, -1][q & 3]; return [x + lx * c + lz * s, z - lx * s + lz * c]; };
  const area = (x, z, q, lx0, lz0, lx1, lz1) => { const a = turn(x, z, q, lx0, lz0), b = turn(x, z, q, lx1, lz1); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; };
  const overlap = (a, b, m = 0) => a[0] < b[2] + m && a[2] > b[0] - m && a[1] < b[3] + m && a[3] > b[1] - m;

  const t = {
    ...parts, map,

    // --- what the server and the HUD need ---

    /** Hunting ground. The first one is the core. shop = {x, z, q}: builds the shop at the edge of the district, q = quarter turns, 0 = the hall stands north of the sell zone. */
    district(id, name, x, z, r, shop) {
      const i = map.districts.length;
      map.districts.push({ id, name, x, z, r });
      if (shop) t.shop(shop.x, shop.z, shop.q ?? 0, shop);
      return i;
    },
    /** Place of an existing shop, for the core: {x, z, r, yaw, truck: {x, z, yaw}, hunters: [{x, z, yaw}]}. */
    ownShop(shop) { map.shops.push(shop); },
    /** Sell zone of 9 m, a hall behind it, places for the hunters and the truck. Needs 26 x 29 m of level ground; its front (local +z) has to touch a road. */
    shop(x, z, q = 0, { c = 0xf0e6da, ground = 'asphalt' } = {}) {
      const y = k.h(x, z), yaw = q * PI / 2, r = area(x, z, q, -12, -15, 12, 14);
      k.rect(...r, ground, { c: 0x6b6a6c });
      const hall = area(x, z, q, -6, -15, 6, -10.5);
      k.house(...hall, 3.8, 0, 'x', c, { y, mat: 'plaster' });
      const at = turn(x, z, q, 0, -10.42), side = (2 + q) & 3;
      k.sign(at[0], y + 3.1, at[1], side, 9, 1.1, 'VÝKUPNA ZVĚŘINY', '#8c1d18', '#fff2cf');
      for (const lx of [-3.4, 3.4]) { const g = turn(x, z, q, lx, -10.44); k.prop('gate', g[0], y, g[1], side * PI / 2, { w: 3.4, h: 2.4 }); }
      for (const [lx, lz, s] of [[-9.6, -11.4, 1.3], [-8.2, -11.6, 0.9], [9.4, -11.4, 1.2]]) { const g = turn(x, z, q, lx, lz); k.crate(g[0], g[1], s); }
      for (const lx of [-11.4, 11.4]) { const g = turn(x, z, q, lx, 9.5); k.lamp(g[0], g[1], q); }
      fitShop(k, x, z, q, map.shops.length, { front: -10.5, half: 6, back: -15, eaves: 3.8, roof: [4.1, -11.3], gates: true });
      k.areas.push(r);
      const truck = turn(x, z, q, 6, 0);
      map.shops.push({
        x, z, r: 9, yaw: yaw + PI, truck: { x: truck[0], z: truck[1], yaw: yaw - PI / 2 },
        hunters: [[-6, 9.6], [-2, 9.8], [2, 9.8], [6, 9.6], [-8, 11.2], [-4, 11.4], [0, 11.4], [4, 11.4]].map(([lx, lz]) => { const p = turn(x, z, q, lx, lz); return { x: p[0], z: p[1], yaw: yaw + Math.atan2(lx, lz) }; }),
      });
    },
    /** Entrance of the network of burrows: a hole in a mound that opens to local +z. */
    burrow(x, z, name, q = 0) {
      const [mx, mz] = turn(x, z, q, 0, -1.8), y = k.h(x, z), h = turn(x, z, q, 0, -0.65);
      k.rock(mx, mz, 1.1, 1.25, y, 0x8f7a63);
      k.prop('hole', h[0], y - 0.35, h[1], (q + 2) * PI / 2, { s: 0.75 });
      map.burrows.push({ x, z, name });
      k.keep.push({ x, z });
    },
    /** Levelled place for a landmark of w x d metres (before turning by q). Stays free for whoever builds it. */
    lot(id, x, z, q, w, d) {
      const r = area(x, z, q, -w / 2, -d / 2, w / 2, d / 2);
      const lot = { id, i: map.lots.length, x, z, q, w, d, y: k.h(x, z) };
      map.lots.push(lot);
      k.areas.push(r);
      return lot;
    },

    /** Puts the landmarks meant for this map on its lots, in the order of the list; simple(lot) builds something where none fits. */
    landmarks(id, simple, list = LANDMARKS) {
      const names = Object.keys(list).filter((n) => list[n].maps.includes(id));
      for (const lot of map.lots) {
        const i = names.findIndex((n) => list[n].w <= lot.w && list[n].d <= lot.d);
        if (i < 0) { simple(lot); continue; }
        [lot.landmark] = names.splice(i, 1);
        list[lot.landmark].build(k, lot.x, lot.z, lot.q, lot.y);
      }
    },

    // --- roads ---

    /** Straight roads [[x0, z0, x1, z1, width], ...] along the axes, all at once: kerbs first, then asphalt, then lines that stop at the junctions. opt: walk = width of the pavement (0 = none), type, c, line */
    roads(list, { walk = 2.5, type = 'asphalt', c, line = true, lamps = 34, paveC = 0xb9b6b2 } = {}) {
      const rects = list.map(([x0, z0, x1, z1, w = 8]) => { const v = x0 === x1, h = w / 2; return { v, w, r: v ? [x0 - h, Math.min(z0, z1), x0 + h, Math.max(z0, z1)] : [Math.min(x0, x1), z0 - h, Math.max(x0, x1), z0 + h] }; });
      if (walk) for (const { v, r } of rects) k.rect(...(v ? [r[0] - walk, r[1], r[2] + walk, r[3]] : [r[0], r[1] - walk, r[2], r[3] + walk]), 'stone', { c: paveC, tex: 'slabs' });
      for (const { r } of rects) k.rect(...r, type, c ? { c } : undefined);
      const all = [...roads, ...rects];
      for (const R of rects) {
        const { v, r, w } = R, mid = v ? (r[0] + r[2]) / 2 : (r[1] + r[3]) / 2, a = v ? r[1] : r[0], b = v ? r[3] : r[2];
        // Pieces between the junctions
        const cuts = all.filter((o) => o !== R && o.v !== v && overlap(o.r, r)).map((o) => (v ? [o.r[1], o.r[3]] : [o.r[0], o.r[2]])).sort((p, q) => p[0] - q[0]);
        let from = a;
        for (const [c0, c1] of [...cuts, [b, b]]) {
          if (line && c0 - from > 6) { if (v) k.dash(mid, from + 1.5, mid, c0 - 1.5); else k.dash(from + 1.5, mid, c0 - 1.5, mid); }
          for (let s = from + lamps / 2; lamps && s < c0 - 6; s += lamps) for (const o of [-1, 1]) {
            if ((Math.round(s / lamps) + (o > 0 ? 1 : 0)) % 2) continue;
            const px = v ? mid + o * (w / 2 + 0.9) : s, pz = v ? s : mid + o * (w / 2 + 0.9);
            t.lamps.push([px, pz, v ? (o > 0 ? 3 : 1) : o > 0 ? 2 : 0]);
          }
          from = Math.max(from, c1);
        }
      }
      roads.push(...rects);
      for (const { r } of rects) k.areas.push(r);
    },
    lamps: [],
    /** Call it when everything stands: lamps only where there is room for them. */
    light() { for (const [x, z, q] of t.lamps) if (roads.every(({ r }) => x < r[0] - 0.4 || x > r[2] + 0.4 || z < r[1] - 0.4 || z > r[3] + 0.4) && clearOf(x, z, 1.2)) k.lamp(x, z, q); t.lamps.length = 0; },
    /** Winding road or path [[x, z], ...]; keep = no trees on it. */
    lane(pts, w = 5, type = 'dirt', opt = {}) { k.path(pts, w, type, opt); return pts; },

    // --- houses ---

    /**
     * House with a ground floor to walk through. o: h height of the ground floor, c colour, up = metres of solid floors above (0 = none), roof = 0 flat with a parapet | height of
     * the gable, ridge 'x'|'z', roofC, doors [[side n|e|s|w, position along the wall, width?]], windows false|true, inside 'shop'|'flat'|'store'|'pub'|'hall'|'empty', floor [type, colour],
     * open: sides without a wall (arcade), rim: sides of a flat roof with a parapet, all by default, stairs: side of an outside staircase to a flat roof, mat
     */
    shell(x0, z0, x1, z1, o = {}) {
      const { h = 3.2, c = 0xe8dcc0, up = 0, roof = 0, ridge = x1 - x0 > z1 - z0 ? 'x' : 'z', doors = [], windows = true, inside = 'empty', open = '', mat = 'plaster' } = o;
      const y = o.y ?? k.h((x0 + x1) / 2, (z0 + z1) / 2), deck = 0.3, wallTop = y + h, w = WALL;
      if (!FURNITURE.has(inside)) throw new Error(`Unknown interior ${inside}`);
      k.rect(x0, z0, x1, z1, (o.floor ?? ['stone'])[0], { c: (o.floor ?? [0, 0xa58f78])[1] });
      const placedDoors = [], placedWindows = [];
      for (const side of 'nesw') {
        const v = side === 'e' || side === 'w', a = v ? z0 : x0, b = v ? z1 : x1;
        const at = side === 'n' ? z0 : side === 's' ? z1 - w : side === 'w' ? x0 : x1 - w;
        const piece = (p, q, ya, yb) => { if (q - p > 0.02 && yb - ya > 0.02) { if (v) k.box(at, ya, p, at + w, yb, q, mat, c); else k.box(p, ya, at, q, yb, at + w, mat, c); } };
        if (open.includes(side)) { // pillars instead of a wall
          const n = Math.max(1, Math.round((b - a) / 4));
          for (let i = 0; i <= n; i++) { const p = Math.min(b - 0.5, Math.max(a, lerp(a, b, i / n) - 0.25)); piece(p, p + 0.5, y, wallTop); }
          continue;
        }
        const holes = doors.filter((d) => d[0] === side).map(([, p, width = DOOR]) => ({ p: width > 2.5 ? p : odd(p), hw: width / 2, y0: y, y1: y + (width > 2.5 ? Math.min(h - 0.3, 2.9) : DOOR_H) }));
        if (windows && b - a > 5) {
          const n = Math.floor((b - a - 2) / 3.6);
          for (let i = 0; i < n; i++) { const p = a + (b - a) * (i + 0.5) / n; if (holes.every((g) => Math.abs(g.p - p) > g.hw + 1.1)) holes.push({ p, hw: 0.7, y0: y + 1, y1: y + 2.25 }); }
        }
        holes.sort((p, q) => p.p - q.p);
        let from = v ? a + w : a; // corners belong to the walls along x
        const end = v ? b - w : b;
        for (const g of holes) {
          if (g.p - g.hw < from || g.p + g.hw > end) continue;
          const q = { n: 0, w: 1, s: 2, e: 3 }[side], out = side === 'n' ? z0 : side === 's' ? z1 : side === 'w' ? x0 : x1;
          k.prop('opening', v ? out : g.p, y, v ? g.p : out, q * PI / 2, { kind: g.y0 > y ? 'window' : 'door', w: g.hw * 2, y0: g.y0 - y, y1: g.y1 - y, c, mat }); // its frame, only to look at
          (g.y0 > y ? placedWindows : placedDoors).push({ side, p: g.p, w: g.hw * 2 });
          piece(from, g.p - g.hw, y, wallTop);
          piece(g.p - g.hw, g.p + g.hw, g.y1, wallTop);
          piece(g.p - g.hw, g.p + g.hw, y, g.y0);
          from = g.p + g.hw;
        }
        piece(from, end, y, wallTop);
      }
      const flatTop = roof || up ? {} : lit;
      k.box(x0, wallTop, z0, x1, wallTop + deck, z1, mat === 'house' ? 'plaster' : mat, c, flatTop);
      let a = wallTop + deck;
      if (up) { house(x0, z0, x1, z1, up, roof, ridge, o.upC ?? c, { y: a, mat: o.upMat, roofC: o.roofC }); a += up; } else if (roof) gable(x0, z0, x1, z1, a, roof, ridge, c, o.roofC);
      else parapet(x0, z0, x1, z1, a, c, o.rim);
      shells.push({ x0, z0, x1, z1, y, h, open, empty: inside === 'empty', hasFloor: !!o.floor });
      if (inside !== 'empty') furnish(x0 + w, z0 + w, x1 - w, z1 - w, y, inside, h, { doors: placedDoors, windows: placedWindows, open, sign: o.sign?.[1], mat, hasFloor: !!o.floor });
      if (o.sign) { const [side, text, bg, fg] = o.sign, m = { n: [(x0 + x1) / 2, z0 - 0.06, 0], s: [(x0 + x1) / 2, z1 + 0.06, 2], w: [x0 - 0.06, (z0 + z1) / 2, 1], e: [x1 + 0.06, (z0 + z1) / 2, 3] }[side]; k.sign(m[0], y + h - 0.1, m[1], m[2], Math.min(8, (side === 'n' || side === 's' ? x1 - x0 : z1 - z0) * 0.7), 0.75, text, bg ?? '#23456b', fg ?? '#fff4d8'); }
      if (o.stairs) t.stairs(x0, z0, x1, z1, o.stairs, a - y, y);
      return a;
    },
    /** Outside staircase to a roof `h` metres up, along the side n|e|s|w of the house. */
    stairs(x0, z0, x1, z1, side, h, y = 0, mat = 'metal', c = 0x7f8b97) {
      const levels = Math.max(1, Math.round(h / 2.4)), rise = h / levels, run = Math.max(4.4, rise * 1.8), w = 1.5, up = levels % 2;
      // Local frame of the zigzag: lanes side by side along local x, going up along local +z
      if (side === 'e') { k.zigzag(x1 + 0.02, z0 + 3, 0, levels, rise, run, w, mat, c, y); landing(x1, z0 + 3 + (up ? run : -w), x1 + 0.4, z0 + 3 + (up ? run + w : 0)); }
      else if (side === 'w') { k.zigzag(x0 - 0.02, z0 + 3 + run, 2, levels, rise, run, w, mat, c, y); landing(x0 - 0.4, z0 + 3 + (up ? -w : run), x0, z0 + 3 + (up ? 0 : run + w)); }
      else if (side === 's') { k.zigzag(x0 + 3 + run, z1 + 0.02, 3, levels, rise, run, w, mat, c, y); landing(x0 + 3 + (up ? -w : run), z1, x0 + 3 + (up ? 0 : run + w), z1 + 0.4); }
      else { k.zigzag(x0 + 3, z0 - 0.02, 1, levels, rise, run, w, mat, c, y); landing(x0 + 3 + (up ? run : -w), z0 - 0.4, x0 + 3 + (up ? run + w : 0), z0); }
      function landing(ax, az, bx, bz) { k.box(ax, y + h - 0.2, az, bx, y + h, bz, mat, c, { top: ['plain', 0xb9bec6] }); }
    },
    /** Row of narrow houses along x or z: sizes = widths of the houses in metres (even), depth from the front. Every second one can be entered, one has a passage. */
    row(x0, z0, axis, sizes, depth, { front = axis === 'x' ? 's' : 'e', colors, signs = [], passage = -1, up = [3, 6.2], gable = 3 } = {}) {
      let a = axis === 'x' ? x0 : z0;
      const back = { n: 's', s: 'n', e: 'w', w: 'e' }[front];
      sizes.forEach((w, i) => {
        const r = axis === 'x' ? [a, z0, a + w, z0 + depth] : [x0, a, x0 + depth, a + w], c = colors[i % colors.length], m = a + w / 2, u = up[i % up.length], ridge = axis, y = k.h((r[0] + r[2]) / 2, (r[1] + r[3]) / 2);
        if (i === passage) { // a way through under the first floor
          k.rect(...r, 'stone', { c: 0x9c938b, tex: 'cobble' });
          const deck = y + 3.4; // solid floors on two thin side walls
          if (axis === 'x') { k.box(r[0], y, r[1], r[0] + 0.5, deck, r[3], 'plaster', c); k.box(r[2] - 0.5, y, r[1], r[2], deck, r[3], 'plaster', c); } else { k.box(r[0], y, r[1], r[2], deck, r[1] + 0.5, 'plaster', c); k.box(r[0], y, r[3] - 0.5, r[2], deck, r[3], 'plaster', c); }
          house(...r, u, gable, ridge, c, { y: deck, roofC: 0x9b4a35 });
        } else if (i % 2 === 0) t.shell(...r, { c, up: u, roof: gable, ridge, roofC: i % 4 ? 0x9b4a35 : 0xb0583c, doors: [[front, m], [back, m]], inside: ['shop', 'pub', 'flat', 'store'][(i >> 1) % 4], sign: signs[i] && [front, ...signs[i]] });
        else house(...r, 3.5 + u, gable, ridge, c, { y, roofC: i % 4 === 1 ? 0xa14e38 : 0x8f4632 });
        a += w;
      });
      return a;
    },
    /** Low wall or fence around a yard with gaps: gaps [[side, from, to]]. style 'wall'|'fence'|'hedge'|'iron' */
    yard(x0, z0, x1, z1, { h = 1.6, style = 'wall', c, gaps = [] } = {}) {
      for (const side of 'nesw') {
        const v = side === 'e' || side === 'w', a = v ? z0 : x0, b = v ? z1 : x1, at = { n: z0, s: z1, w: x0, e: x1 }[side];
        let from = a;
        for (const [g0, g1] of [...gaps.filter((g) => g[0] === side).map((g) => [g[1], g[2]]).sort((p, q) => p[0] - q[0]), [b, b]]) {
          if (g0 - from > 0.6) line(v ? at : from, v ? from : at, v ? at : g0, v ? g0 : at);
          from = g1;
        }
      }
      function line(ax, az, bx, bz) {
        if (style === 'wall') k.wall(ax, az, bx, bz, h, 'brick', c ?? 0xb87058, 0.18, lit);
        else if (style === 'hedge') parts.hedge(ax === bx ? ax - 0.5 : ax, az === bz ? az - 0.5 : az, ax === bx ? bx + 0.5 : bx, az === bz ? bz + 0.5 : bz, h, c);
        else parts.fence(ax, az, bx, bz, h, c ?? (style === 'iron' ? 0x39423f : 0x8a6a48), style === 'iron' ? 'iron' : 'planks');
      }
    },

    // --- nature and edges ---

    /** Trees and undergrowth in a rectangle. n trees, kinds of k.tree or, with a leading *, of parts.tree. clear = extra test (x, z). */
    wood(rect, n, { kinds = ['fir', 'fir', 'bare'], gap = 1.7, scale = [0.85, 1.4], under = ['snowBush'], undergrowth = n, clear = () => true } = {}) {
      const ok = (r) => (x, z) => clear(x, z) && k.groundType(x, z) !== 'asphalt' && k.free(x, z, r);
      k.scatter(n, rect, ok(gap), (x, z) => { const kind = k.pick(kinds), s = k.range(...scale); if (kind[0] === '*') parts.tree(kind.slice(1), x, z, s); else k.tree(kind, x, z, s); });
      if (under.length) k.scatter(undergrowth, rect, ok(0.6), (x, z) => k.bush(x, z, k.range(0.8, 1.35), k.pick(under)));
    },
    /** Ploughed field with rows of cover: hay bales and a hedge now and then. */
    field(x0, z0, x1, z1, { type = 'dirt', c = 0xb9a58c, bales = 6 } = {}) {
      k.rect(x0, z0, x1, z1, type, { c, soft: 0.6 });
      k.scatter(bales, [x0 + 2, z0 + 2, x1 - 2, z1 - 2], (x, z) => k.free(x, z, 1.6), (x, z) => k.box(x - 1.1, k.h(x, z) - 0.1, z - 0.75, x + 1.1, k.h(x, z) + 1.25, z + 0.75, 'crate', 0xd8b765, { ...lit, tag: 'wood' }));
    },
    /** Edge of the map: the invisible wall and what one sees of it, per side 'forest'|'cliff'|'rail'|'houses'|'none'. */
    edge(sides, { h = 9, kind = 'alps', inset = 9 } = {}) {
      const H = k.half, r = 'nesw'.split('').filter((s) => sides[s] !== 'none' && sides[s] !== 'houses' && sides[s] !== 'rail').join('');
      parts.rim({ kind, h, sides: r });
      const strip = { n: [-H + 1, -H + 1, H - 1, -H + inset], s: [-H + 1, H - inset, H - 1, H - 1], w: [-H + 1, -H + 1, -H + inset, H - 1], e: [H - inset, -H + 1, H - 1, H - 1] };
      for (const s of 'nesw') {
        if (sides[s] === 'forest') t.wood(strip[s], 200, { gap: 1.3, scale: [1, 1.6], undergrowth: 60 });
        else if (sides[s] === 'rail') rail(s); else if (sides[s] === 'houses') houses(s);
      }
    },
    /** Blocks of flats behind the edge, only to look at. */
    skyline(sides = 'nesw', { colors = [0xe7cf9d, 0x9fc3cf, 0xd9a58c, 0xb8c79a, 0xd8d4cc, 0xe0b8b0], off = 12 } = {}) {
      const H = k.half;
      for (const s of sides) for (let a = -H + k.range(0, 20); a < H - 20; a += k.range(34, 58)) {
        const w = k.range(18, 30), d = 11, o = H + off + k.range(0, 14), r = s === 'n' ? [a, -o - d, a + w, -o] : s === 's' ? [a, o, a + w, o + d] : s === 'w' ? [-o - d, a, -o, a + w] : [o, a, o + d, a + w];
        k.box(r[0], 0, r[1], r[2], 2.8 * Math.floor(k.range(4, 10)), r[3], 'panel', k.pick(colors), { noCol: true, top: SNOW, far: true });
      }
    },

    /** Everything that depends on the finished map: spread it into the result of build(). core = {hunters, animals, wildlife} of the middle. */
    finish(id, core) {
      const more = PLACES[id] ?? {};
      const rooms = pendingRooms.splice(0);
      if (shells.length) {
        const cellKey = (gx, gz) => ((gx + 2048) << 12) | (gz + 2048);
        const addRect = (grid, item, x0, z0, x1, z1) => {
          const gx0 = Math.floor(x0 / SHELL_CELL), gx1 = Math.floor(x1 / SHELL_CELL);
          const gz0 = Math.floor(z0 / SHELL_CELL), gz1 = Math.floor(z1 / SHELL_CELL);
          for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
            const key = cellKey(gx, gz);
            let list = grid.get(key);
            if (!list) grid.set(key, list = []);
            list.push(item);
          }
        };
        const shellGrid = new Map();
        for (let i = 0; i < shells.length; i++) {
          const sh = shells[i];
          addRect(shellGrid, sh, sh.x0, sh.z0, sh.x1, sh.z1);
        }
        const roomGrid = new Map();
        for (let i = 0; i < rooms.length; i++) {
          const r = rooms[i];
          r.existingCols = [];
          r.avoid = [];
          r._stamp = 0;
          addRect(roomGrid, r, r.x0 - 2, r.z0 - 2, r.x1 + 2, r.z1 + 2);
        }

        // 1. Single pass over k.props: remove outdoor nature/lamps inside shells (floor..ceiling, incl. trunks from below)
        const removedCols = [];
        let wp = 0;
        for (let i = 0; i < k.props.length; i++) {
          const p = k.props[i];
          let drop = false;
          if (OUTDOOR_PROPS.has(p.type)) {
            const list = shellGrid.get(cellKey(Math.floor(p.x / SHELL_CELL), Math.floor(p.z / SHELL_CELL)));
            if (list) {
              const topH = p.type === 'tree' ? 10 * (p.s ?? 1)
                : p.type === 'plant' ? (PLANT_TREES.has(p.kind) ? 9 : 2.2) * (p.s ?? 1)
                : p.type === 'bush' ? 2.0 * (p.s ?? 1)
                : p.type === 'rock' ? (p.h ?? 1.8)
                : p.type === 'log' ? (p.r ?? 0.45) * 2.2
                : p.type === 'stump' ? (p.h ?? 1.0)
                : p.type === 'lamp' ? 5.4 : 4.8;
              for (let j = 0; j < list.length; j++) {
                const sh = list[j];
                if (p.x < sh.x0 || p.x > sh.x1 || p.z < sh.z0 || p.z > sh.z1) continue;
                // Keep intentional raised planter beds inside open empty orangeries (e.g. dogpark ORANŽERIE)
                if (p.type === 'plant' && sh.open && sh.empty && p.y >= sh.y + 0.22) continue;
                if (p.y < sh.y + sh.h - 0.05 && p.y + topH > sh.y + 0.02) { drop = true; break; }
              }
            }
          }
          if (drop) {
            if (p.type === 'tree' || (p.type === 'plant' && PLANT_TREES.has(p.kind))) {
              removedCols.push({ t: 'cyl', tag: 'wood', x: p.x, z: p.z, y0: p.y, epsY: 0.25, used: false });
            } else if (p.type === 'rock') {
              removedCols.push({ t: 'cyl', tag: 'stone', x: p.x, z: p.z, y0: p.y, r: p.r, epsY: 0.25, used: false });
            } else if (p.type === 'lamp' || p.type === 'lamp2') {
              removedCols.push({ t: 'cyl', tag: 'metal', x: p.x, z: p.z, y0: p.y, maxR: 0.18, epsY: 0.25, used: false });
            } else if (p.type === 'log') {
              removedCols.push({ t: 'box', tag: 'wood', x: p.x, z: p.z, y0: p.y, epsY: 0.50, used: false });
            } else if (p.type === 'stump') {
              removedCols.push({ t: 'any', tag: 'wood', x: p.x, z: p.z, y0: p.y, epsY: 0.35, used: false });
            }
          } else {
            k.props[wp++] = p;
          }
        }
        k.props.length = wp;

        // 2. Single pass over k.colliders: drop exact colliders of removed outdoor props & bucket surviving room colliders
        let wc = 0, stamp = 1;
        for (let i = 0; i < k.colliders.length; i++) {
          const c = k.colliders[i];
          const isCyl = c.t === 'cyl';
          const ax = isCyl ? c.x - c.r : c.min ? c.min[0] : 0;
          const bx = isCyl ? c.x + c.r : c.max ? c.max[0] : 0;
          const az = isCyl ? c.z - c.r : c.min ? c.min[2] : 0;
          const bz = isCyl ? c.z + c.r : c.max ? c.max[2] : 0;
          const cy0 = isCyl ? c.y0 : c.min ? c.min[1] : 0;
          const cy1 = isCyl ? c.y1 : c.max ? c.max[1] : 0;
          let dropCol = false;
          if (removedCols.length) {
            const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
            for (let j = 0; j < removedCols.length; j++) {
              const m = removedCols[j];
              if (m.used || c.tag !== m.tag) continue;
              if (m.t === 'cyl') {
                if (isCyl && Math.abs(c.x - m.x) < 0.08 && Math.abs(c.z - m.z) < 0.08 && Math.abs(cy0 - m.y0) <= m.epsY
                  && (m.r == null || Math.abs(c.r - m.r) < 0.08) && (m.maxR == null || c.r <= m.maxR)) {
                  m.used = true; dropCol = true; break;
                }
              } else if (m.t === 'box') {
                if (!isCyl && c.min && Math.abs(mx - m.x) < 0.12 && Math.abs(mz - m.z) < 0.12 && Math.abs(cy0 - m.y0) <= m.epsY) {
                  m.used = true; dropCol = true; break;
                }
              } else if (Math.abs(mx - m.x) < 0.15 && Math.abs(mz - m.z) < 0.15 && Math.abs(cy0 - m.y0) <= m.epsY) {
                m.used = true; dropCol = true; break;
              }
            }
          }
          if (dropCol) continue;
          k.colliders[wc++] = c;
          if (rooms.length && (isCyl || (c.min && c.max))) {
            const gx0 = Math.floor(ax / SHELL_CELL), gx1 = Math.floor(bx / SHELL_CELL);
            const gz0 = Math.floor(az / SHELL_CELL), gz1 = Math.floor(bz / SHELL_CELL);
            stamp++;
            for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
              const list = roomGrid.get(cellKey(gx, gz));
              if (!list) continue;
              for (let j = 0; j < list.length; j++) {
                const r = list[j];
                if (r._stamp === stamp) continue;
                r._stamp = stamp;
                if (cy1 <= r.y + 0.08 || cy0 >= r.y + r.h - 0.08) continue;
                if (bx <= r.x0 + 0.05 || ax >= r.x1 - 0.05 || bz <= r.z0 + 0.05 || az >= r.z1 - 0.05) continue;
                r.existingCols.push([ax, az, bx, bz]);
              }
            }
          }
        }
        k.colliders.length = wc;

        // 2b. Lay a single solid foundation box under shells where terrain dips below floor (after scatter, before furnishing)
        for (let i = 0; i < shells.length; i++) {
          const sh = shells[i];
          const ix0 = sh.x0 + WALL, ix1 = sh.x1 - WALL, iz0 = sh.z0 + WALL, iz1 = sh.z1 - WALL;
          if (ix1 <= ix0 || iz1 <= iz0) continue;
          const fy = Math.round(sh.y * 100) / 100;
          const nx = Math.max(2, Math.ceil(ix1 - ix0)), nz = Math.max(2, Math.ceil(iz1 - iz0));
          let minIn = Infinity, maxIn = -Infinity;
          for (let ix = 0; ix <= nx; ix++) {
            const sx = ix0 + ((ix1 - ix0) * ix) / nx;
            for (let iz = 0; iz <= nz; iz++) {
              const gh = k.h(sx, iz0 + ((iz1 - iz0) * iz) / nz);
              if (gh < minIn) minIn = gh;
              if (gh > maxIn) maxIn = gh;
            }
          }
          sh.maxOver = Math.max(0, maxIn - fy);
          const hasInFloor = !sh.empty || (!sh.open && !!top);
          const dipLimit = hasInFloor ? 0.015 : 0.20;
          if (minIn < fy - dipLimit) {
            const minOut = Math.min(k.h(sh.x0, sh.z0), k.h(sh.x1, sh.z0), k.h(sh.x0, sh.z1), k.h(sh.x1, sh.z1));
            const baseY = Math.min(minIn, minOut, sh.y) - 0.6;
            k.box(sh.x0, baseY, sh.z0, sh.x1, sh.y, sh.z1, 'stone', 0x8d867c);
          }
        }

        // 3. Bucket avoid points (spawns, keeps, gadgets) into rooms in a single pass
        if (rooms.length) {
          const addAvoid = (px, pz, rad) => {
            const list = roomGrid.get(cellKey(Math.floor(px / SHELL_CELL), Math.floor(pz / SHELL_CELL)));
            if (!list) return;
            for (let j = 0; j < list.length; j++) {
              const r = list[j];
              if (px >= r.x0 - 2 && px <= r.x1 + 2 && pz >= r.z0 - 2 && pz <= r.z1 + 2) r.avoid.push({ x: px, z: pz, r: rad });
            }
          };
          for (let i = 0; i < k.keep.length; i++) addAvoid(k.keep[i].x, k.keep[i].z, 1.25);
          for (const [px, pz] of [...(more.animals ?? []), ...(more.wildlife ?? [])]) addAvoid(px, pz, 1.25);
          for (const pts of Object.values(more.gadgets ?? {})) for (const [px, pz] of pts) addAvoid(px, pz, 1.65);

          for (let i = 0; i < rooms.length; i++) {
            const room = rooms[i];
            const kind = pickInteriorKind(room.kind, { sign: room.sign, mat: room.mat, mapId: id, x0: room.x0, z0: room.z0, x1: room.x1, z1: room.z1 });
            if (!room.hasFloor) {
              const fl = floorOf(kind);
              k.rect(room.x0 - WALL, room.z0 - WALL, room.x1 + WALL, room.z1 + WALL, fl.ground[0], { c: fl.ground[1] });
            }
            furnishRoom(k, { ...room, kind, existingCols: room.existingCols, avoid: room.avoid });
          }
        }

        // Closed empty shells on snowy maps also get a thin stone floor overlay so no snow shows inside
        if (top) {
          for (let i = 0; i < shells.length; i++) {
            const sh = shells[i];
            if (!sh.empty || sh.open) continue;
            const W = sh.x1 - sh.x0 - WALL * 2, D = sh.z1 - sh.z0 - WALL * 2;
            if (W > 2 && D > 2) {
              const opt = { w: W, d: D, style: 'stone', c: 0x9b958b, dy: sh.maxOver > 0.005 ? 0.028 : 0.024 };
              if (sh.maxOver > 0.005) opt.grid = true;
              k.prop('in_floor', (sh.x0 + sh.x1) / 2, sh.y, (sh.z0 + sh.z1) / 2, 0, opt);
            }
          }
        }
      }
      const spots = (list = [], yaw) => list.map(([x, z], i) => (yaw ? { x, z, yaw: Math.atan2(x - near(x, z).x, z - near(x, z).z) + (i % 3 - 1) * 0.4 } : { x, z }));
      return { ...map, spawns: { hunters: core.hunters, animals: [...core.animals, ...spots(more.animals, true)], wildlife: [...core.wildlife, ...spots(more.wildlife)] } };
    },
  };
  const near = (x, z) => map.districts.reduce((b, d) => (Math.hypot(d.x - x, d.z - z) < Math.hypot(b.x - x, b.z - z) ? d : b));
  /** Like k.free, but pavements and lots do not matter: nothing solid within r. */
  function clearOf(x, z, r) { const a = k.areas.splice(0); const ok = k.free(x, z, r, 5); k.areas.push(...a); return ok && !map.lots.some((l) => overlap(area(l.x, l.z, l.q, -l.w / 2, -l.d / 2, l.w / 2, l.d / 2), [x, z, x, z], 1)); }

  /** k.house, on maps without snow with a tiled roof. */
  function house(x0, z0, x1, z1, eaves, roof, ridge, c, o) {
    if (top || !roof) { k.house(x0, z0, x1, z1, eaves, roof, ridge, c, o); return; }
    k.box(x0, o.y ?? 0, z0, x1, (o.y ?? 0) + eaves, z1, o.mat || 'house', c, { seed: Math.floor(k.rand() * 4), top: ['plain', 0x8d8478], trim: true });
    gable(x0, z0, x1, z1, (o.y ?? 0) + eaves, roof, ridge, c, o.roofC);
  }
  function parapet(x0, z0, x1, z1, a, c, sides = 'nesw') {
    const p = 0.4, w = 0.25, put = (side, ...r) => { if (sides.includes(side)) k.box(r[0], a, r[1], r[2], a + p, r[3], 'plaster', c, lit); };
    put('n', x0, z0, x1, z0 + w); put('s', x0, z1 - w, x1, z1);
    put('w', x0, z0 + w, x0 + w, z1 - w); put('e', x1 - w, z0 + w, x1, z1 - w);
  }
  function gable(x0, z0, x1, z1, a, roof, ridge, c, rc = 0xb0583c) {
    if (!top) { // k.ramp puts snow on its roofs
      const wedge = (ax, az, bx, bz, dir) => { k.prop('tileroof', (ax + bx) / 2, a, (az + bz) / 2, 0, { sx: bx - ax, sy: roof, sz: bz - az, dir, c: rc, side: c }); k.colliders.push({ t: 'ramp', min: [ax, a, az], max: [bx, a + roof, bz], dir, tag: 'stone' }); };
      if (ridge === 'x') { const m = (z0 + z1) / 2; wedge(x0, z0, x1, m, 'z+'); wedge(x0, m, x1, z1, 'z-'); } else { const m = (x0 + x1) / 2; wedge(x0, z0, m, z1, 'x+'); wedge(m, z0, x1, z1, 'x-'); }
      return;
    }
    const b = a + roof, o = { side: ['plaster', c], tag: 'stone' };
    if (ridge === 'x') { const m = (z0 + z1) / 2; k.ramp(x0, a, z0, x1, b, m, 'z+', 'roof', rc, o); k.ramp(x0, a, m, x1, b, z1, 'z-', 'roof', rc, o); }
    else { const m = (x0 + x1) / 2; k.ramp(x0, a, z0, m, b, z1, 'x+', 'roof', rc, o); k.ramp(m, a, z0, x1, b, z1, 'x-', 'roof', rc, o); }
  }
  /** Cover inside: hall middle racks stay immediate (preserving k.rand); wall interiors run in finish() once the whole map stands. */
  function furnish(x0, z0, x1, z1, y, kind, h, meta = {}) {
    const W = x1 - x0, D = z1 - z0, cz = (z0 + z1) / 2, b = (ax, az, bx, bz, hh, mat, c, opt) => k.box(ax, y, az, bx, y + hh, bz, mat, c, opt);
    if (kind === 'hall' && W >= 5 && D >= 5) { // keep existing middle cover and its exact k.rand() sequence
      for (let x = x0 + 5; x < x1 - 4; x += 6) for (const [az, bz] of [[z0 + 3, cz - 2], [cz + 2, z1 - 3]]) if (bz - az > 2) b(Math.floor(x) - 0.6, az, Math.floor(x) + 0.6, bz, Math.min(2.6, h - 1), k.rand() < 0.5 ? 'crate' : 'metal', k.rand() < 0.5 ? 0xc9935a : 0x5a7d9a);
    }
    if (W < 4.2 || D < 4.2) return;
    pendingRooms.push({
      x0, z0, x1, z1, y, h, kind,
      doors: meta.doors ?? [],
      windows: meta.windows ?? [],
      open: meta.open ?? '',
      sign: meta.sign,
      mat: meta.mat,
      hasFloor: !!meta.hasFloor,
    });
  }
  /** Railway embankment with goods wagons that never leave: a wall of earth 3 m high and a train on it. */
  function rail(s) {
    const H = k.half, v = s === 'w' || s === 'e', a = s === 'n' || s === 'w' ? -H : H - 7, b = a + 7, r = v ? [a, -H, b, H] : [-H, a, H, b], C = [0x8a4b38, 0x4d6b57, 0x5c6670, 0x9c7a3a];
    k.box(r[0], -1, r[1], r[2], 2.6, r[3], 'stone', 0x8d877c, lit);
    if (!v) k.prop('rails', 0, 2.6, (a + b) / 2, 0, { len: H * 2 }); else k.prop('rails', (a + b) / 2, 2.6, 0, PI / 2, { len: H * 2 });
    for (let p = -H + 7, i = 0; p < H - 6; p += i % 5 === 4 ? 15 : 11.6, i++) {
      const x = v ? (a + b) / 2 : p, z = v ? p : (a + b) / 2, q = v ? 0 : 1;
      k.prop('wagon', x, 2.6, z, q * PI / 2, { c: C[i % 4] }); k.local(x, z, q, -1.4, 2.6, -5.5, 1.4, 6.2, 5.5, 'metal');
    }
  }
  /** A closed row of houses. */
  function houses(s) {
    const H = k.half, C = [0xe8b04a, 0x86b7a4, 0xd9775a, 0xf1dca7, 0x9cc0d8, 0xe9c46a, 0xc96f6f];
    for (let a = -H, i = 0; a < H; i++) { const w = Math.min(H - a, 2 * Math.round(k.range(5, 9))), d = 8, r = { n: [a, -H, a + w, -H + d], s: [a, H - d, a + w, H], w: [-H, a, -H + d, a + w], e: [H - d, a, H, a + w] }[s]; k.house(...r, 6.4 + 3.2 * Math.floor(k.range(0, 2.99)), 3.2, s === 'n' || s === 's' ? 'x' : 'z', C[i % 7], { roofC: i % 2 ? 0x9b4a35 : 0xb0583c }); a += w; }
  }
  return t;
}
