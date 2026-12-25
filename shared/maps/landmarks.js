// Large enterable landmarks placed in V3 districts (5 per map; batch 1 = city).
// Every solid piece gets its collider together with its prop via the kit, so visuals and physics stay in sync across all 4 quarter turns.
// Local frame: (0, 0) is the footprint centre, +x right, +z south, -z north (front), y is ground level under the landmark.

const Q = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // cos, sin for quarter turns q = 0..3
const DIRS = ['z+', 'x+', 'z-', 'x-'];
const PI = Math.PI;
const round = (v) => Math.round(v * 1000) / 1000;

/** Rotates a local (lx, lz) point around world (x, z) by q quarter turns. */
export function turnPoint(x, z, q, lx, lz) {
  const [c, s] = Q[q & 3];
  return [round(x + lx * c + lz * s), round(z - lx * s + lz * c)];
}

/** Rotates a ramp direction ('x+'|'x-'|'z+'|'z-') by q quarter turns. */
export function turnDir(dir, q) {
  return DIRS[(DIRS.indexOf(dir) + (q & 3)) & 3];
}

/**
 * Local-space builder wrapping a map kit k at world (x, z, y) turned by q quarter turns.
 * Never reads heightAt(x, z), so landmarks sit cleanly on any flat elevation y.
 */
export function landmarkFrame(k, x, z, q, y = 0) {
  const pt = (lx, lz) => turnPoint(x, z, q, lx, lz);
  const rect = (lx0, lz0, lx1, lz1) => {
    const [ax, az] = pt(lx0, lz0), [bx, bz] = pt(lx1, lz1);
    return [Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)];
  };

  const L = {
    pt, rect,
    box(lx0, ly0, lz0, lx1, ly1, lz1, mat, c, opt = {}) {
      const [wx0, wz0, wx1, wz1] = rect(lx0, lz0, lx1, lz1);
      k.box(wx0, y + ly0, wz0, wx1, y + ly1, wz1, mat, c, opt);
    },
    solid(lx0, ly0, lz0, lx1, ly1, lz1, tag = 'stone') {
      const [wx0, wz0, wx1, wz1] = rect(lx0, lz0, lx1, lz1);
      k.solid(wx0, y + ly0, wz0, wx1, y + ly1, wz1, tag);
    },
    cyl(lx, lz, ly0, ly1, r, tag = 'stone') {
      const [wx, wz] = pt(lx, lz);
      k.cylinder(wx, wz, y + ly0, y + ly1, r, tag);
    },
    ramp(lx0, ly0, lz0, lx1, ly1, lz1, dir, mat, c, opt = {}) {
      const [wx0, wz0, wx1, wz1] = rect(lx0, lz0, lx1, lz1);
      k.ramp(wx0, y + ly0, wz0, wx1, y + ly1, wz1, turnDir(dir, q), mat, c, opt);
    },
    /** Horizontal slab with one optional rectangular hole [hx0, hz0, hx1, hz1]. */
    slab(lx0, lz0, lx1, lz1, ly0, ly1, hole, mat, c, opt = {}) {
      if (!hole) { L.box(lx0, ly0, lz0, lx1, ly1, lz1, mat, c, opt); return; }
      const [a, b, d, e] = hole;
      const add = (p0, q0, p1, q1) => { if (p1 - p0 > 0.01 && q1 - q0 > 0.01) L.box(p0, ly0, q0, p1, ly1, q1, mat, c, opt); };
      add(lx0, lz0, lx1, b);
      add(lx0, e, lx1, lz1);
      add(lx0, b, a, e);
      add(d, b, lx1, e);
    },
    /** Wall running along local X centred at lz, thickness t, with sorted openings [[a, b, oy0, oy1], ...]. */
    wallX(lx0, lx1, lz, ly0, ly1, t, openings, mat, c, opt = {}) {
      let cur = lx0;
      const z0 = lz - t / 2, z1 = lz + t / 2;
      for (const [a, b, oy0, oy1] of openings) {
        if (a > cur + 0.01) L.box(cur, ly0, z0, a, ly1, z1, mat, c, opt);
        if (oy0 > ly0 + 0.01) L.box(a, ly0, z0, b, oy0, z1, mat, c, opt);
        if (ly1 > oy1 + 0.01) L.box(a, oy1, z0, b, ly1, z1, mat, c, opt);
        cur = b;
      }
      if (lx1 > cur + 0.01) L.box(cur, ly0, z0, lx1, ly1, z1, mat, c, opt);
    },
    /** Wall running along local Z centred at lx, thickness t, with sorted openings [[a, b, oy0, oy1], ...]. */
    wallZ(lx, lz0, lz1, ly0, ly1, t, openings, mat, c, opt = {}) {
      let cur = lz0;
      const x0 = lx - t / 2, x1 = lx + t / 2;
      for (const [a, b, oy0, oy1] of openings) {
        if (a > cur + 0.01) L.box(x0, ly0, cur, x1, ly1, a, mat, c, opt);
        if (oy0 > ly0 + 0.01) L.box(x0, ly0, a, x1, oy0, b, mat, c, opt);
        if (ly1 > oy1 + 0.01) L.box(x0, oy1, a, x1, ly1, b, mat, c, opt);
        cur = b;
      }
      if (lz1 > cur + 0.01) L.box(x0, ly0, cur, x1, ly1, lz1, mat, c, opt);
    },
    /** Places a visual prop at local (lx, ly, lz) turned by lq quarter turns (0=-z, 1=-x, 2=+z, 3=+x). */
    prop(type, lx, ly, lz, lq = 0, opt = {}) {
      const [wx, wz] = pt(lx, lz);
      return k.prop(type, wx, y + ly, wz, ((q + lq) & 3) * PI / 2, opt);
    },
    /** Prop together with a matching rotated box collider of local size [sx, sy, sz]. */
    thing(type, lx, ly, lz, lq, [sx, sy, sz], tag = 'wood', opt = {}) {
      const [wx, wz] = pt(lx, lz), wq = (q + lq) & 3;
      k.prop(type, wx, y + ly, wz, wq * PI / 2, opt);
      k.local(wx, wz, wq, -sx / 2, y + ly, -sz / 2, sx / 2, y + ly + sy, sz / 2, tag);
    },
    sign(lx, ly, lz, lq, w, h, text, bg = '#7c1f1f', fg = '#fff4d8', opt = {}) {
      const [wx, wz] = pt(lx, lz);
      k.sign(wx, y + ly, wz, (q + lq) & 3, w, h, text, bg, fg, opt);
    },
    garland(a, b, sag = 0.6) {
      const [ax, az] = pt(a[0], a[2]), [bx, bz] = pt(b[0], b[2]);
      k.garland([ax, y + a[1], az], [bx, y + b[1], bz], sag);
    },
    bench(lx, ly, lz, lq) { L.thing('bench', lx, ly, lz, lq, [1.8, 0.48, 0.5], 'wood'); },
    lamp(lx, ly, lz, lq = 0) { L.prop('lamp', lx, ly, lz, lq); L.cyl(lx, lz, ly, ly + 5.2, 0.12, 'metal'); },
    crate(lx, ly, lz, s = 0.9) { L.box(lx - s / 2, ly, lz - s / 2, lx + s / 2, ly + s, lz + s / 2, 'crate', 0xc9935a, { tag: 'wood' }); },
    barrel(lx, ly, lz, c = 0x7a4a2a) { L.prop('barrel', lx, ly, lz, 0, { c }); L.cyl(lx, lz, ly, ly + 0.95, 0.32, 'metal'); },
    dumpster(lx, ly, lz, lq, c = 0x2f7d4f) { L.thing('dumpster', lx, ly, lz, lq, [1.9, 1.25, 1.1], 'metal', { c }); },
  };
  return L;
}

const SNOW_TOP = { top: ['plain', 0xf4f8ff] };

// ---------------------------------------------------------------------------
// 1. CITY — Gothic Church with climbable belfry tower (w: 22, d: 34, h: 28)
// ---------------------------------------------------------------------------
function buildChurch(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const STONE = 0xd9cdb8, TRIM = 0xbfb29a, ROOF = 0x6b3e32, COPPER = 0x4e7c6d, OAK = 0x6f4a2d, FLOOR = 0x8f887d;

  // Nave tiled floor & red velvet aisle runner (visual only; ground sits at y=0)
  L.box(-7.0, 0.0, -12.6, 7.0, 0.03, 5.2, 'stone', FLOOR, { noCol: true });
  L.box(-1.1, 0.03, -9.6, 1.1, 0.045, 4.9, 'cloth', 0x7c1f24, { noCol: true });
  L.box(-3.4, 0.0, 5.2, 3.4, 0.03, 13.6, 'stone', FLOOR, { noCol: true });

  // Nave exterior walls: x in [-7.5, 7.5], z in [-13.0, 5.2], y = 0..8.6, t = 0.6
  L.wallX(-7.5, 7.5, -12.7, 0, 8.6, 0.6, [], 'stone', STONE); // North apse wall
  L.wallZ(-7.2, -12.4, 5.2, 0, 8.6, 0.6, [[-2.0, 0.2, 0, 3.0]], 'stone', STONE); // West wall + side portal
  L.wallZ(7.2, -12.4, 5.2, 0, 8.6, 0.6, [[-2.0, 0.2, 0, 3.0]], 'stone', STONE); // East wall + side portal
  // South nave walls flanking the tower (x = -7.5..-4.0 and 4.0..7.5)
  L.box(-7.5, 0, 4.9, -4.0, 8.6, 5.5, 'stone', STONE);
  L.box(4.0, 0, 4.9, 7.5, 8.6, 5.5, 'stone', STONE);

  // Steep gabled nave roof (ridge along Z) + dark plank underside & inner gables (visible from inside!)
  L.ramp(-7.8, 8.6, -13.2, 0, 13.2, 5.5, 'x+', 'roof', ROOF, { side: ['stone', STONE] });
  L.ramp(0, 8.6, -13.2, 7.8, 13.2, 5.5, 'x-', 'roof', ROOF, { side: ['stone', STONE] });
  L.prop('lm_roof_underside', 0, 8.54, -3.85, 0, { w: 14.8, l: 17.8, h: 4.58, ridge: 'z', c: 0x4b3220, gableC: 0xd4c6ae, beamC: 0x382315, trusses: 5 });

  // Choir / organ loft along south end of nave (y = 4.35..4.6), reached from tower NE landing at y = 4.6
  L.box(-6.9, 4.35, 1.8, 6.9, 4.6, 5.2, 'wood', OAK, { top: ['wood', 0x8a613c] });
  L.box(-6.9, 4.6, 1.8, 6.9, 5.55, 2.0, 'wood', 0x5c3c24); // choir balustrade
  L.thing('lm_furniture', -4.8, 4.6, 4.3, 2, [2.6, 3.2, 1.1], 'wood', { kind: 'organ', c: 0xd8a840 });

  // Raised sanctuary dais, altar, canopied pulpit, confessional & votive candle stands
  L.box(-4.4, 0, -12.4, 4.4, 0.32, -9.6, 'stone', 0xb6aa96);
  L.thing('lm_furniture', 0, 0.32, -11.2, 2, [2.8, 1.15, 1.0], 'wood', { kind: 'altar', c: 0x8f2424 });
  L.thing('lm_furniture', -5.2, 0, -9.4, 2, [1.2, 1.9, 1.2], 'wood', { kind: 'pulpit', c: OAK });
  L.thing('lm_furniture', -6.0, 0, 3.4, 3, [1.1, 2.3, 2.0], 'wood', { kind: 'confessional', c: 0x5c3c24 });
  L.thing('lm_candles', -3.8, 0, -9.05, 2, [0.9, 1.25, 0.5], 'metal', {});
  L.thing('lm_candles', 3.8, 0, -9.05, 2, [0.9, 1.25, 0.5], 'metal', {});

  // Nave octagonal columns & oak pews (waist-high cover leaving central & cross aisles wide open)
  for (const sx of [-3.2, 3.2]) for (const sz of [-8.4, -3.2]) {
    L.prop('lm_trim', sx, 0, sz, 0, { w: 0.9, h: 8.5, d: 0.9, c: TRIM, pillar: true });
    L.cyl(sx, sz, 0, 8.6, 0.44, 'stone');
  }
  for (const sz of [-7.8, -5.8, -3.8]) {
    L.thing('lm_furniture', -4.9, 0, sz, 0, [2.4, 0.95, 0.65], 'wood', { kind: 'pew', c: OAK });
    L.thing('lm_furniture', 4.9, 0, sz, 0, [2.4, 0.95, 0.65], 'wood', { kind: 'pew', c: OAK });
  }

  // Vaulted ribs, rose windows, exterior + interior stained-glass Gothic windows, paintings & hymn board
  L.prop('lm_church_vault', 0, 8.45, -3.6, 0, { w: 13.6, l: 17.2, h: 2.2, bays: 4, c: TRIM });
  L.prop('lm_rose_window', 0, 6.2, -13.02, 0, { r: 2.0 });
  L.prop('lm_rose_window', 0, 6.2, -12.38, 2, { r: 1.9 });
  for (const sz of [-10.0, -6.2, -3.4, 2.2]) {
    // Exterior stained-glass windows
    L.prop('lm_window', -7.52, 2.0, sz, 1, { w: 1.5, h: 4.2, d: 0.25, style: 'gothic', lit: true });
    L.prop('lm_window', 7.52, 2.0, sz, 3, { w: 1.5, h: 4.2, d: 0.25, style: 'gothic', lit: true });
    // Matching interior stained-glass windows so inner walls glow warmly!
    L.prop('lm_window', -6.88, 2.0, sz, 3, { w: 1.5, h: 4.2, d: 0.2, style: 'gothic', lit: true });
    L.prop('lm_window', 6.88, 2.0, sz, 1, { w: 1.5, h: 4.2, d: 0.2, style: 'gothic', lit: true });
  }
  // Ornate interior wall paintings & hymn number board with Czech joke
  L.prop('lm_painting', -6.86, 1.7, -8.1, 3, { w: 1.4, h: 2.0, c: 0x2c3c52, theme: 'saint' });
  L.prop('lm_painting', 6.86, 1.7, -8.1, 1, { w: 1.4, h: 2.0, c: 0x3b2c4a, theme: 'saint' });
  L.prop('lm_painting', -5.2, 1.8, -12.36, 2, { w: 1.5, h: 2.1, c: 0x2f4a3c, theme: 'saint' });
  L.prop('lm_painting', 5.2, 1.8, -12.36, 2, { w: 1.5, h: 2.1, c: 0x4a2f2c, theme: 'saint' });
  L.sign(3.2, 2.55, -7.88, 2, 1.65, 1.05, 'PÍSNĚ: 42, 69, KVAK 104', '#2a1d14', '#f5e2a8');
  // Pointed arches framing side portals
  L.prop('lm_gothic_arch', -7.52, 0, -0.9, 1, { w: 2.5, h: 3.6, d: 0.45, c: TRIM });
  L.prop('lm_gothic_arch', 7.52, 0, -0.9, 3, { w: 2.5, h: 3.6, d: 0.45, c: TRIM });
  // Interior warm wall lanterns
  for (const sz of [-10.5, -5.0, 1.0]) {
    L.prop('lm_lantern', -6.82, 2.6, sz, 3, { style: 'sconce' });
    L.prop('lm_lantern', 6.82, 2.6, sz, 1, { style: 'sconce' });
  }

  // Bell Tower: outer x in [-4.0, 4.0], z in [5.2, 14.0]; inner shaft x in [-3.4, 3.4], z in [5.8, 13.4]
  L.wallX(-4.0, 4.0, 5.5, 0, 4.6, 0.6, [[-1.4, 1.4, 0, 3.6]], 'stone', STONE);
  L.wallX(-4.0, 4.0, 5.5, 4.6, 13.2, 0.6, [[1.7, 3.3, 4.6, 7.4]], 'stone', STONE);
  L.wallX(-4.0, 4.0, 13.7, 0, 13.2, 0.6, [[-1.5, 1.5, 0, 3.6]], 'stone', STONE);
  L.box(-4.0, 0, 5.8, -3.4, 13.2, 13.4, 'stone', STONE);
  L.box(3.4, 0, 5.8, 4.0, 13.2, 13.4, 'stone', STONE);
  // Pointed portal surround on south facade + tower clocks + hollow perimeter cornice trim
  L.prop('lm_gothic_arch', 0, 0, 14.04, 2, { w: 3.6, h: 4.5, d: 0.55, c: TRIM });
  L.prop('lm_trim', 0, 12.8, 9.6, 0, { w: 8.5, h: 0.4, d: 9.3, c: TRIM, snow: true });
  L.prop('clock', 0, 10.8, 14.05, 2);
  L.prop('clock', 0, 10.8, 5.15, 0);
  L.prop('clock', -4.05, 10.8, 9.6, 1);
  L.prop('clock', 4.05, 10.8, 9.6, 3);

  // Perimeter wooden belfry staircase (6 flights around the 4 inner walls, each with a solid timber soffit underneath!)
  const ST = { steps: true, side: ['wood', 0x5c3c24] };
  L.ramp(-3.4, 0, 7.6, -1.6, 2.6, 12.0, 'z-', 'wood', OAK, ST);
  L.prop('lm_ramp_underside', -2.5, 0, 9.8, 0, { w: 1.8, l: 4.4, h: 2.6, elevated: false });
  L.box(-3.4, 2.4, 5.8, -1.6, 2.6, 7.6, 'wood', OAK);
  L.ramp(-1.6, 2.6, 5.8, 1.6, 4.6, 7.6, 'x+', 'wood', OAK, ST);
  L.prop('lm_ramp_underside', 0, 2.6, 6.7, 3, { w: 1.8, l: 3.2, h: 2.0, elevated: true });
  L.box(1.6, 4.4, 5.8, 3.4, 4.6, 7.6, 'wood', OAK);
  L.ramp(1.6, 4.6, 7.6, 3.4, 7.0, 11.6, 'z+', 'wood', OAK, ST);
  L.prop('lm_ramp_underside', 2.5, 4.6, 9.6, 2, { w: 1.8, l: 4.0, h: 2.4, elevated: true });
  L.box(1.6, 6.8, 11.6, 3.4, 7.0, 13.4, 'wood', OAK);
  L.ramp(-1.6, 7.0, 11.6, 1.6, 9.0, 13.4, 'x-', 'wood', OAK, ST);
  L.prop('lm_ramp_underside', 0, 7.0, 12.5, 1, { w: 1.8, l: 3.2, h: 2.0, elevated: true });
  L.box(-3.4, 8.8, 11.6, -1.6, 9.0, 13.4, 'wood', OAK);
  L.ramp(-3.4, 9.0, 7.6, -1.6, 11.4, 11.6, 'z-', 'wood', OAK, ST);
  L.prop('lm_ramp_underside', -2.5, 9.0, 9.6, 0, { w: 1.8, l: 4.0, h: 2.4, elevated: true });
  L.box(-3.4, 11.2, 5.8, -1.6, 11.4, 7.6, 'wood', OAK);
  L.ramp(-1.6, 11.4, 5.8, 1.6, 13.2, 7.6, 'x+', 'wood', OAK, ST);
  L.prop('lm_ramp_underside', 0, 11.4, 6.7, 3, { w: 1.8, l: 3.2, h: 1.8, elevated: true });
  // Warm tower shaft wall sconces + pillar-mounted belfry sconces (never floating!)
  L.prop('lm_lantern', -3.32, 4.2, 9.6, 3, { style: 'sconce' });
  L.prop('lm_lantern', 3.32, 8.4, 9.6, 1, { style: 'sconce' });
  L.prop('lm_lantern', 2.78, 15.5, 5.8, 1, { style: 'sconce' });
  L.prop('lm_lantern', -2.78, 15.5, 13.4, 3, { style: 'sconce' });

  // Belfry Floor at y = 13.2 (leaves opening over Flight 6 + upper part of Flight 5 for full headroom!)
  L.box(1.6, 12.95, 5.8, 3.4, 13.2, 13.4, 'wood', 0x8a613c);
  L.box(-1.6, 12.95, 7.6, 1.6, 13.2, 13.4, 'wood', 0x8a613c);
  L.box(-3.4, 12.95, 10.0, -1.6, 13.2, 13.4, 'wood', 0x8a613c);
  L.box(-1.6, 13.2, 7.6, 1.6, 14.15, 7.75, 'wood', 0x5c3c24);
  L.box(-3.4, 13.2, 10.0, -1.6, 14.15, 10.15, 'wood', 0x5c3c24);

  // Belfry arched sniper gallery (y = 13.2..17.6): 4 corner piers + 4 waist-high stone parapets
  for (const [px0, px1] of [[-4.0, -2.8], [2.8, 4.0]]) for (const [pz0, pz1] of [[5.2, 6.4], [12.8, 14.0]]) {
    L.box(px0, 13.2, pz0, px1, 17.6, pz1, 'stone', STONE);
  }
  L.box(-2.8, 13.2, 5.2, 2.8, 14.25, 5.8, 'stone', TRIM, SNOW_TOP);
  L.box(-2.8, 13.2, 13.4, 2.8, 14.25, 14.0, 'stone', TRIM, SNOW_TOP);
  L.box(-4.0, 13.2, 6.4, -3.4, 14.25, 12.8, 'stone', TRIM, SNOW_TOP);
  L.box(3.4, 13.2, 6.4, 4.0, 14.25, 12.8, 'stone', TRIM, SNOW_TOP);

  // Belfry ceiling cap + timber ceiling beams, hanging bronze bell & Gothic copper spire up to y=28
  L.box(-4.2, 17.6, 5.0, 4.2, 18.0, 14.2, 'stone', TRIM, SNOW_TOP);
  L.prop('lm_belfry_beams', 0, 17.6, 9.6, 0, { w: 6.8, d: 7.6 });
  L.prop('lm_bell', 0, 15.5, 9.6, 0, { r: 1.05, h: 1.9 });
  L.prop('lm_spire', 0, 18.0, 9.6, 0, { w: 7.6, h: 10.0, c: COPPER });

  // Exterior Gothic buttresses, churchyard cover & Czech signs
  for (const sz of [-11.5, -7.8, -4.6, 1.4]) {
    L.thing('lm_buttress', -7.85, 0, sz, 1, [0.7, 7.6, 0.7], 'stone', { w: 0.7, h: 7.6, d: 0.7, c: TRIM });
    L.thing('lm_buttress', 7.85, 0, sz, 3, [0.7, 7.6, 0.7], 'stone', { w: 0.7, h: 7.6, d: 0.7, c: TRIM });
  }
  for (const [gx, gz] of [[-9.6, -9.5], [-9.6, -6.5], [9.6, -9.5], [9.6, -6.5], [-9.5, 6.5], [9.5, 6.5]]) {
    L.thing('lm_gravestone', gx, 0, gz, 0, [0.7, 1.25, 0.3], 'stone', { v: Math.abs(Math.round(gx + gz)) % 3 });
  }
  L.lamp(-4.8, 0, 15.4, 2);
  L.lamp(4.8, 0, 15.4, 2);
  L.bench(-6.4, 0, 12.2, 3);
  L.bench(6.4, 0, 12.2, 1);
  L.sign(0, 4.75, 14.12, 2, 5.6, 0.75, 'KOSTEL SV. KVAKISLAVA', '#3b2a1e', '#f5dfa0');
  L.sign(-5.8, 2.2, 5.6, 2, 3.4, 0.7, 'MŠE V 10 – KACHNY ZDARMA', '#243d2c', '#fff4d8');
}

// ---------------------------------------------------------------------------
// 2. CITY — Shopping Centre with 2-floor inner gallery (w: 32, d: 26, h: 12)
// ---------------------------------------------------------------------------
function buildMall(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const WALL = 0xf2ede2, ACCENT = 0x3b4d63, FLOOR2 = 0xebe4d6, RAIL = 0x5c6e80;

  // Light warm terrazzo ground floor + decorative atrium tile inlay (visual)
  L.box(-14.0, 0.0, -11.0, 14.0, 0.03, 11.0, 'plain', 0xe6dfd1, { noCol: true });
  L.box(-7.5, 0.03, -5.5, 7.5, 0.045, 5.5, 'stone', 0xd8cdb8, { noCol: true });

  // Outer perimeter walls (x in [-14.5, 14.5], z in [-11.5, 11.5], y = 0..8.4, t = 0.5) with 4 wide entrances
  L.wallX(-14.5, 14.5, 11.25, 0, 8.4, 0.5, [[-2.6, 2.6, 0, 3.4]], 'plaster', WALL);
  L.wallX(-14.5, 14.5, -11.25, 0, 8.4, 0.5, [[-2.6, 2.6, 0, 3.4]], 'plaster', WALL);
  L.wallZ(-14.25, -11.0, 11.0, 0, 8.4, 0.5, [[-1.8, 1.8, 0, 3.2]], 'plaster', WALL);
  L.wallZ(14.25, -11.0, 11.0, 0, 8.4, 0.5, [[-1.8, 1.8, 0, 3.2]], 'plaster', WALL);

  // 2nd Floor wrap-around gallery slabs (clean warm terrazzo look instead of raw grey concrete!)
  const F2OPT = { top: ['plain', 0xeee8dc] };
  L.box(-14.0, 3.75, -11.0, 14.0, 4.0, -5.5, 'plaster', FLOOR2, F2OPT);
  L.box(-14.0, 3.75, 5.5, 14.0, 4.0, 11.0, 'plaster', FLOOR2, F2OPT);
  L.box(-14.0, 3.75, -5.5, -7.5, 4.0, 5.5, 'plaster', FLOOR2, F2OPT);
  L.box(7.5, 3.75, -5.5, 14.0, 4.0, 5.5, 'plaster', FLOOR2, F2OPT);

  // Roof deck slabs (y = 8.0..8.4) leaving atrium skylight opening x in [-7.5, 7.5], z in [-5.5, 5.5]
  L.box(-14.5, 8.0, -11.5, 14.5, 8.4, -5.5, 'plaster', 0xece7dc, SNOW_TOP);
  L.box(-14.5, 8.0, 5.5, 14.5, 8.4, 11.5, 'plaster', 0xece7dc, SNOW_TOP);
  L.box(-14.5, 8.0, -5.5, -7.5, 8.4, 5.5, 'plaster', 0xece7dc, SNOW_TOP);
  L.box(7.5, 8.0, -5.5, 14.5, 8.4, 5.5, 'plaster', 0xece7dc, SNOW_TOP);
  // Roof parapet, double-sided glass skylight vault & HVAC
  L.box(-14.5, 8.4, -11.5, 14.5, 9.2, -11.0, 'plaster', ACCENT, SNOW_TOP);
  L.box(-14.5, 8.4, 11.0, 14.5, 9.2, 11.5, 'plaster', ACCENT, SNOW_TOP);
  L.box(-14.5, 8.4, -11.0, -14.0, 9.2, 11.0, 'plaster', ACCENT, SNOW_TOP);
  L.box(14.0, 8.4, -11.0, 14.5, 9.2, 11.0, 'plaster', ACCENT, SNOW_TOP);
  L.prop('lm_mall_skylight', 0, 8.4, 0, 0, { w: 15.2, l: 11.2, h: 2.9 });
  L.thing('lm_hvac', -10.5, 8.4, -8.2, 0, [2.6, 1.5, 2.0], 'metal', { w: 2.6, h: 1.5, d: 2.0 });
  L.thing('lm_hvac', 10.5, 8.4, 8.2, 2, [2.6, 1.5, 2.0], 'metal', { w: 2.6, h: 1.5, d: 2.0 });

  // 4 Atrium structural columns + illuminated advert lightboxes facing walkways
  for (const sx of [-7.7, 7.7]) for (const sz of [-5.7, 5.7]) {
    L.box(sx - 0.35, 0, sz - 0.35, sx + 0.35, 8.0, sz + 0.35, 'plaster', ACCENT);
  }
  L.prop('lm_advert', -7.7, 1.1, 6.08, 2, { w: 0.72, h: 1.75, c: 0xb5172a, c2: 0xffd166 });
  L.prop('lm_advert', 7.7, 1.1, -6.08, 0, { w: 0.72, h: 1.75, c: 0x1d3557, c2: 0x7ae0ff });
  L.prop('lm_advert', -7.7, 5.1, -6.08, 0, { w: 0.72, h: 1.75, c: 0x2d6a4f, c2: 0xffe49e });
  L.prop('lm_advert', 7.7, 5.1, 6.08, 2, { w: 0.72, h: 1.75, c: 0xb8732a, c2: 0xfff4d8 });
  // Escalator-side Czech joke adverts
  L.sign(-6.74, 2.3, 1.8, 1, 3.8, 0.65, 'AKCE: 2 ROŽNĚ ZA CENU 3', '#b5172a', '#ffd166');
  L.sign(6.74, 2.3, -1.8, 3, 3.8, 0.65, 'POZOR – KLOUŽE PO PEŘÍ', '#1d3557', '#fff4d8');

  // Two opposing escalator ramps inside the open atrium + downward-facing soffits
  L.ramp(-6.6, 0, -1.7, -4.4, 4.0, 5.5, 'z+', 'metal', 0x7e8792, { steps: true });
  L.prop('lm_escalator', -5.5, 0, 1.9, 2, { w: 2.2, l: 7.2, h: 4.0 });
  L.prop('lm_ramp_underside', -5.5, 0, 1.9, 2, { w: 2.2, l: 7.2, h: 4.0, mat: 'metal', c: 0x5c646d, elevated: false });
  L.ramp(4.4, 0, -5.5, 6.6, 4.0, 1.7, 'z-', 'metal', 0x7e8792, { steps: true });
  L.prop('lm_escalator', 5.5, 0, -1.9, 0, { w: 2.2, l: 7.2, h: 4.0 });
  L.prop('lm_ramp_underside', 5.5, 0, -1.9, 0, { w: 2.2, l: 7.2, h: 4.0, mat: 'metal', c: 0x5c646d, elevated: false });

  // 2nd Floor atrium balustrades (leaving 2.2 m escalator exits completely open!)
  L.box(-7.5, 4.0, -5.65, 4.4, 5.05, -5.5, 'metal', RAIL);
  L.box(6.6, 4.0, -5.65, 7.5, 5.05, -5.5, 'metal', RAIL);
  L.box(-7.5, 4.0, 5.5, -6.6, 5.05, 5.65, 'metal', RAIL);
  L.box(-4.4, 4.0, 5.5, 7.5, 5.05, 5.65, 'metal', RAIL);
  L.box(-7.65, 4.0, -5.5, -7.5, 5.05, 5.5, 'metal', RAIL);
  L.box(7.5, 4.0, -5.5, 7.65, 5.05, 5.5, 'metal', RAIL);

  // Hanging festive vertical atrium banners (high overhead at y = 5.4..8.0)
  L.prop('lm_mall_banner', -7.35, 8.0, -2.6, 3, { w: 1.25, h: 2.5, c: 0xb5172a, c2: 0xffd166 });
  L.prop('lm_mall_banner', -7.35, 8.0, 2.6, 3, { w: 1.25, h: 2.5, c: 0x1d3557, c2: 0x7ae0ff });
  L.prop('lm_mall_banner', 7.35, 8.0, -2.6, 1, { w: 1.25, h: 2.5, c: 0x2d6a4f, c2: 0xffe49e });
  L.prop('lm_mall_banner', 7.35, 8.0, 2.6, 1, { w: 1.25, h: 2.5, c: 0xc87428, c2: 0xfff4d8 });

  // Ground floor central coffee & donut kiosk + South lobby directory info stand
  L.thing('lm_mall_kiosk', 0, 0, 0, 2, [3.6, 1.1, 2.8], 'wood', { w: 3.6, d: 2.8 });
  L.sign(0, 2.85, 1.45, 2, 3.2, 0.55, 'KÁVA & KOBLIHA', '#5a2a18', '#ffe49e');
  L.thing('lm_info_stand', -4.4, 0, 8.4, 2, [1.5, 2.1, 0.9], 'metal', { c: 0x1d3557 });
  L.sign(-4.4, 2.38, 8.5, 2, 2.6, 0.45, 'INFORMACE – JSTE TADY', '#1d3557', '#ffd166');

  // Ground floor shops: 4 N/S corners + 2 W/E flanks (fills all ground walls!)
  L.prop('lm_shopfront_in', -10.8, 0, -10.94, 2, { w: 5.6, h: 3.3, c: 0x26547c, theme: 'electro' });
  L.sign(-10.8, 3.35, -10.86, 2, 4.8, 0.55, 'ELEKTRO U BOBRA', '#1d3557', '#7ae0ff');
  L.thing('lm_furniture', -10.8, 0, -8.2, 2, [2.8, 1.05, 0.9], 'wood', { kind: 'display', c: 0x26547c });

  L.prop('lm_shopfront_in', 10.8, 0, -10.94, 2, { w: 5.6, h: 3.3, c: 0xa63a2a, theme: 'shoes' });
  L.sign(10.8, 3.35, -10.86, 2, 4.8, 0.55, 'OBUV PRO KACHNY', '#8c1d18', '#fff4d8');
  L.thing('lm_furniture', 10.8, 0, -8.2, 2, [2.8, 1.05, 0.9], 'wood', { kind: 'display', c: 0xa63a2a });

  L.prop('lm_shopfront_in', -10.8, 0, 10.94, 0, { w: 5.6, h: 3.3, c: 0xb8732a, theme: 'bakery' });
  L.sign(-10.8, 3.35, 10.86, 0, 4.8, 0.55, 'PEKÁRNA ROHLÍČEK', '#7a4818', '#fff0c4');
  L.thing('lm_furniture', -10.8, 0, 8.2, 0, [2.8, 1.05, 0.9], 'wood', { kind: 'bar', c: 0xb8732a, w: 2.75 });

  L.prop('lm_shopfront_in', 10.8, 0, 10.94, 0, { w: 5.6, h: 3.3, c: 0x2f7d4f, theme: 'toys' });
  L.sign(10.8, 3.35, 10.86, 0, 4.8, 0.55, 'HRAČKÁŘSTVÍ DĚDEK', '#255c3a', '#ffe87a');
  L.thing('lm_furniture', 10.8, 0, 8.2, 0, [2.8, 1.05, 0.9], 'wood', { kind: 'display', c: 0x2f7d4f });

  L.prop('lm_shopfront_in', -13.94, 0, -6.2, 3, { w: 5.4, h: 3.3, c: 0x22664a, theme: 'pharma' });
  L.sign(-13.86, 3.35, -6.2, 3, 4.6, 0.55, 'LÉKÁRNA U MEDVĚDA', '#1b5e3a', '#ffffff');
  L.prop('lm_shopfront_in', 13.94, 0, -6.2, 1, { w: 5.4, h: 3.3, c: 0x8a4b28, theme: 'pets' });
  L.sign(13.86, 3.35, -6.2, 1, 4.6, 0.55, 'ZVERIMEX – LOVCŮM ZÁKAZ', '#6b3418', '#ffe89e');

  // Ground floor planters & benches (clear of all 4 entrance lanes!)
  for (const [px, pz] of [[-10.6, -3.6], [-10.6, 3.6], [10.6, -3.6], [10.6, 3.6]]) {
    L.thing('lm_planter', px, 0, pz, 0, [1.5, 0.85, 1.5], 'stone', { w: 1.5, d: 1.5, h: 0.75 });
  }
  L.bench(-3.2, 0, -8.5, 2);
  L.bench(3.2, 0, 8.5, 0);

  // 2nd Floor Gallery: North Food Court, South Bookshop, plus 4 West/East glowing boutiques (zero empty walls!)
  L.prop('lm_shopfront_in', -9.2, 4.0, -10.94, 2, { w: 6.2, h: 3.4, c: 0xc84b2a, theme: 'food' });
  L.sign(-9.2, 7.35, -10.86, 2, 5.2, 0.55, 'GYROS & PEČENÁ KACHNA', '#9b2226', '#ffe49e');
  L.prop('lm_shopfront_in', 0, 4.0, -10.94, 2, { w: 6.2, h: 3.4, c: 0x2d6a4f, theme: 'food' });
  L.sign(0, 7.35, -10.86, 2, 5.2, 0.55, 'KÁVA SILNÁ JAKO KŘEN', '#1b4332', '#fff4d8');
  L.prop('lm_shopfront_in', 9.2, 4.0, -10.94, 2, { w: 6.2, h: 3.4, c: 0xd48a28, theme: 'food' });
  L.sign(9.2, 7.35, -10.86, 2, 5.2, 0.55, 'TRDELNÍK ZA 300 KČ', '#8c5218', '#fff4d8');
  L.thing('lm_furniture', -9.2, 4.0, -10.1, 2, [4.2, 1.05, 0.9], 'wood', { kind: 'bar', c: 0xc84b2a, w: 4.15 });
  L.thing('lm_furniture', 0, 4.0, -10.1, 2, [4.2, 1.05, 0.9], 'wood', { kind: 'bar', c: 0x2d6a4f, w: 4.15 });
  for (const fx of [-10.0, -2.5, 9.8]) {
    L.thing('lm_furniture', fx, 4.0, -8.2, 0, [1.5, 0.78, 1.5], 'wood', { kind: 'cafe_table', c: 0xd9a05b });
  }
  // South 2nd floor bookshop & lounge
  L.prop('lm_shopfront_in', 0, 4.0, 10.94, 0, { w: 8.0, h: 3.4, c: 0x455a75, theme: 'books' });
  L.sign(0, 7.35, 10.86, 0, 5.6, 0.55, 'KNIHY BEZ PÍSMEN', '#2b3a4a', '#ffe8a3');
  L.thing('lm_furniture', -8.8, 4.0, 8.6, 0, [2.6, 1.1, 0.9], 'wood', { kind: 'display', c: 0x6f4a2d });
  L.thing('lm_furniture', 8.8, 4.0, 8.6, 0, [2.6, 1.1, 0.9], 'wood', { kind: 'display', c: 0x6f4a2d });
  // West & East 2nd floor boutiques, vending machines, planters & benches
  L.prop('lm_shopfront_in', -13.94, 4.0, -6.2, 3, { w: 5.4, h: 3.4, c: 0x8a3a6b, theme: 'fashion' });
  L.sign(-13.86, 7.35, -6.2, 3, 4.6, 0.55, 'MÓDA PRO KACHNY', '#6b224f', '#ffd8ec');
  L.prop('lm_shopfront_in', -13.94, 4.0, 6.2, 3, { w: 5.4, h: 3.4, c: 0xb58a24, theme: 'gold' });
  L.sign(-13.86, 7.35, 6.2, 3, 4.6, 0.55, 'ZLATNICTVÍ LESK', '#6e4f12', '#fff4c4');
  L.prop('lm_shopfront_in', 13.94, 4.0, -6.2, 1, { w: 5.4, h: 3.4, c: 0x2a6f8a, theme: 'optics' });
  L.sign(13.86, 7.35, -6.2, 1, 4.6, 0.55, 'OPTIKA – VIDÍM TĚ Z DÁLKY', '#1b4b5e', '#d8f4ff');
  L.prop('lm_shopfront_in', 13.94, 4.0, 6.2, 1, { w: 5.4, h: 3.4, c: 0x5c3480, theme: 'arcade' });
  L.sign(13.86, 7.35, 6.2, 1, 4.6, 0.55, 'HERNA – POSLEDNÍ ŽETON', '#3b1c5c', '#ffd166');
  for (const sz of [-1.8, 1.8]) {
    L.thing('lm_furniture', -13.3, 4.0, sz, 3, [0.9, 2.0, 1.2], 'metal', { kind: 'vending', c: sz < 0 ? 0xc8372d : 0x2f6db0 });
    L.thing('lm_furniture', 13.3, 4.0, sz, 1, [0.9, 2.0, 1.2], 'metal', { kind: 'vending', c: sz < 0 ? 0x2f7d4f : 0xe0a526 });
  }
  for (const [px, pz] of [[-8.5, -3.4], [-8.5, 3.4], [8.5, -3.4], [8.5, 3.4]]) {
    L.thing('lm_planter', px, 4.0, pz, 0, [1.4, 0.85, 1.4], 'stone', { w: 1.4, d: 1.4, h: 0.72 });
  }
  L.bench(-9.2, 4.0, 0, 3);
  L.bench(9.2, 4.0, 0, 1);

  // Warm interior pendant lights attached directly to ceiling undersides (y = 3.75 and y = 8.0)
  for (const [lx, lz] of [[-10.8, -6.0], [10.8, -6.0], [-10.8, 6.0], [10.8, 6.0], [0, -7.8], [0, 7.8]]) {
    L.prop('lm_lantern', lx, 3.75, lz, 0, { style: 'pendant', drop: 0.45 });
    L.prop('lm_lantern', lx, 8.0, lz, 0, { style: 'pendant', drop: 0.6 });
  }

  // Exterior facade architecture: glass curtain windows, hollow cornice trims, entrance canopies & hero signs
  L.prop('lm_trim', 0, 3.88, 0, 0, { w: 29.4, h: 0.35, d: 23.4, c: ACCENT });
  L.prop('lm_trim', 0, 8.15, 0, 0, { w: 29.7, h: 0.4, d: 23.7, c: 0xcad0d8, snow: true });
  for (const wx of [-9.5, -5.5, 5.5, 9.5]) {
    L.prop('lm_window', wx, 4.7, 11.52, 2, { w: 3.0, h: 2.6, d: 0.22, style: 'shop', lit: true });
    L.prop('lm_window', wx, 4.7, -11.52, 0, { w: 3.0, h: 2.6, d: 0.22, style: 'shop', lit: true });
    L.prop('lm_window', wx, 0.8, 11.52, 2, { w: 3.0, h: 2.5, d: 0.22, style: 'shop', lit: true });
    L.prop('lm_window', wx, 0.8, -11.52, 0, { w: 3.0, h: 2.5, d: 0.22, style: 'shop', lit: true });
  }
  for (const wz of [-7.0, 7.0]) {
    L.prop('lm_window', -14.52, 4.7, wz, 1, { w: 3.4, h: 2.6, d: 0.22, style: 'shop', lit: true });
    L.prop('lm_window', 14.52, 4.7, wz, 3, { w: 3.4, h: 2.6, d: 0.22, style: 'shop', lit: true });
  }
  L.prop('lm_mall_canopy', 0, 3.6, 12.1, 2, { w: 7.4, d: 1.5 });
  L.prop('lm_mall_canopy', 0, 3.6, -12.1, 0, { w: 7.4, d: 1.5 });
  for (const sx of [-3.4, 3.4]) {
    L.cyl(sx, 12.6, 0, 3.6, 0.14, 'metal');
    L.cyl(sx, -12.6, 0, 3.6, 0.14, 'metal');
  }
  L.thing('lm_planter', -7.2, 0, 12.2, 0, [1.4, 0.8, 1.4], 'stone', { w: 1.4, d: 1.4, h: 0.7 });
  L.thing('lm_planter', 7.2, 0, 12.2, 0, [1.4, 0.8, 1.4], 'stone', { w: 1.4, d: 1.4, h: 0.7 });
  L.lamp(-11.8, 0, 12.2, 2);
  L.lamp(11.8, 0, -12.2, 0);
  L.sign(0, 6.9, 11.6, 2, 10.5, 1.45, 'OC KACHNA PLAZA', '#1d3557', '#ffd166');
  L.sign(0, 6.9, -11.6, 0, 9.6, 1.35, 'SLEVY AŽ 101 %', '#b5172a', '#ffffff');
}

// ---------------------------------------------------------------------------
// 3. CITY — Panel-house estate block with stairwell & roof (w: 24, d: 18, h: 19.5)
// ---------------------------------------------------------------------------
function buildPanelak(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const BODY = 0xe3cf9f, BASE = 0x8f8a82, MINT = 0x7fb0a2, TERRA = 0xc97458, SLAB = 0xbec0c2, STAIR = 0xa7a9ad;

  // Ground interior linoleum (visual)
  L.box(-10.1, 0.0, -6.1, 10.1, 0.03, 6.1, 'plain', 0x9e9a92, { noCol: true });

  // Outer perimeter walls (plaster — no baked-in panel ghost windows! Real recessed window grid + panel seams!)
  // South facade (z = 6.3): ground main door + Floor 1 & 2 open loggias for shooting + Floor 3 solid
  L.wallX(-10.5, 10.5, 6.3, 0, 3.0, 0.4, [[-1.2, 1.2, 0, 2.5]], 'concrete', BASE);
  L.wallX(-10.5, 10.5, 6.3, 3.0, 6.0, 0.4, [[-9.4, -4.0, 4.05, 5.75], [4.0, 9.4, 4.05, 5.75]], 'plaster', BODY);
  L.wallX(-10.5, 10.5, 6.3, 6.0, 9.0, 0.4, [[-9.4, -4.0, 7.05, 8.75], [4.0, 9.4, 7.05, 8.75]], 'plaster', BODY);
  L.box(-10.5, 9.0, 6.1, 10.5, 12.0, 6.5, 'plaster', BODY);
  // North facade (z = -6.3): ground courtyard door + Floors 1..3 clean plaster exterior
  L.wallX(-10.5, 10.5, -6.3, 0, 3.0, 0.4, [[-1.2, 1.2, 0, 2.5]], 'concrete', BASE);
  L.box(-10.5, 3.0, -6.5, 10.5, 12.0, -6.1, 'plaster', BODY);
  // West & East gable walls
  L.box(-10.5, 0, -6.1, -10.1, 12.0, 6.1, 'plaster', 0xd8c393);
  L.wallZ(10.3, -6.1, 6.1, 0, 3.0, 0.4, [[-1.0, 1.0, 0, 2.5]], 'concrete', BASE);
  L.box(10.1, 3.0, -6.1, 10.5, 12.0, 6.1, 'plaster', 0xd8c393);
  // Subtle prefab concrete panel joint lines on N & S facades
  L.prop('lm_panel_seam', 0, 0, -6.51, 0, { w: 20.9, h: 12.0, floors: 4, bays: 7, c: 0x9c927d });
  L.prop('lm_panel_seam', 0, 0, 6.51, 2, { w: 20.9, h: 12.0, floors: 4, bays: 7, c: 0x9c927d });

  // Stairwell internal divider walls at x = -2.9 and x = 2.9 (t = 0.3) with doors to Ground, F1 and F2 wings
  L.wallZ(-2.9, -6.1, 6.1, 0, 2.75, 0.3, [[3.6, 5.4, 0, 2.4]], 'plaster', 0xe5dfd0);
  L.wallZ(-2.9, -6.1, 6.1, 3.0, 5.75, 0.3, [[-5.4, -3.6, 3.0, 5.4]], 'plaster', 0xe5dfd0);
  L.wallZ(-2.9, -6.1, 6.1, 6.0, 8.75, 0.3, [[3.6, 5.4, 6.0, 8.4]], 'plaster', 0xe5dfd0);
  L.box(-3.05, 9.0, -6.1, -2.75, 11.75, 6.1, 'plaster', 0xe5dfd0);

  L.wallZ(2.9, -6.1, 6.1, 0, 2.75, 0.3, [[3.6, 5.4, 0, 2.4]], 'plaster', 0xe5dfd0);
  L.wallZ(2.9, -6.1, 6.1, 3.0, 5.75, 0.3, [[-5.4, -3.6, 3.0, 5.4]], 'plaster', 0xe5dfd0);
  L.wallZ(2.9, -6.1, 6.1, 6.0, 8.75, 0.3, [[3.6, 5.4, 6.0, 8.4]], 'plaster', 0xe5dfd0);
  L.box(2.75, 9.0, -6.1, 3.05, 11.75, 6.1, 'plaster', 0xe5dfd0);

  // Two-tone Czech panelák stairwell painted plaster lining inside -z, +z and landing walls
  L.prop('lm_stairwell_wall', -1.97, 0, -6.08, 2, { w: 1.54, h: 2.75, bandH: 1.25 });
  L.prop('lm_stairwell_wall', 1.97, 0, -6.08, 2, { w: 1.54, h: 2.75, bandH: 1.25 });
  for (const fy of [3.0, 6.0, 9.0]) {
    L.prop('lm_stairwell_wall', 0, fy, -6.08, 2, { w: 5.45, h: 2.75, bandH: 1.25 });
    L.prop('lm_stairwell_wall', 0, fy, 6.08, 0, { w: 5.45, h: 2.75, bandH: 1.25 });
  }
  L.prop('lm_stairwell_wall', -2.73, 9.0, -4.55, 3, { w: 3.0, h: 2.75, bandH: 1.25 });
  L.prop('lm_stairwell_wall', 2.73, 9.0, -4.55, 1, { w: 3.0, h: 2.75, bandH: 1.25 });
  L.prop('lm_stairwell_wall', 2.73, 0, -4.55, 1, { w: 3.0, h: 2.75, bandH: 1.25 });
  L.prop('lm_stairwell_wall', -2.73, 0, -4.55, 3, { w: 3.0, h: 2.75, bandH: 1.25 });

  // Floor slabs (thickness 0.25 m -> 2.75 m clear room height >= 2.6 m)
  L.box(-10.1, 2.75, -6.1, -3.05, 3.0, 6.1, 'concrete', SLAB);
  L.box(3.05, 2.75, -6.1, 10.1, 3.0, 6.1, 'concrete', SLAB);
  L.box(-2.75, 2.75, -6.1, 2.75, 3.0, -3.0, 'concrete', SLAB);
  L.box(-10.1, 5.75, -6.1, -3.05, 6.0, 6.1, 'concrete', SLAB);
  L.box(3.05, 5.75, -6.1, 10.1, 6.0, 6.1, 'concrete', SLAB);
  L.box(-2.75, 5.75, 3.0, 2.75, 6.0, 6.1, 'concrete', SLAB);
  L.box(-2.75, 8.75, -6.1, 2.75, 9.0, -3.0, 'concrete', SLAB);
  L.box(-10.5, 11.75, -6.5, -2.75, 12.0, 6.5, 'concrete', 0x7e8287, SNOW_TOP);
  L.box(2.75, 11.75, -6.5, 10.5, 12.0, 6.5, 'concrete', 0x7e8287, SNOW_TOP);
  L.box(-2.75, 11.75, 3.0, 2.75, 12.0, 6.5, 'concrete', 0x7e8287, SNOW_TOP);

  // Full-floor switchback concrete staircase + concrete undersides (each flight rises 3.0 m over 6.0 m -> slope 0.5)
  const ST = { steps: true, side: ['concrete', 0x8f9296] };
  L.ramp(-2.75, 0, -3.0, -0.55, 3.0, 3.0, 'z-', 'concrete', STAIR, ST);
  L.prop('lm_ramp_underside', -1.65, 0, 0, 0, { w: 2.2, l: 6.0, h: 3.0, mat: 'concrete', c: 0x8f9296, elevated: false });
  L.ramp(0.55, 3.0, -3.0, 2.75, 6.0, 3.0, 'z+', 'concrete', STAIR, ST);
  L.prop('lm_ramp_underside', 1.65, 3.0, 0, 2, { w: 2.2, l: 6.0, h: 3.0, mat: 'concrete', c: 0x8f9296, elevated: true });
  L.ramp(-2.75, 6.0, -3.0, -0.55, 9.0, 3.0, 'z-', 'concrete', STAIR, ST);
  L.prop('lm_ramp_underside', -1.65, 6.0, 0, 0, { w: 2.2, l: 6.0, h: 3.0, mat: 'concrete', c: 0x8f9296, elevated: true });
  L.ramp(0.55, 9.0, -3.0, 2.75, 12.0, 3.0, 'z+', 'concrete', STAIR, ST);
  L.prop('lm_ramp_underside', 1.65, 9.0, 0, 2, { w: 2.2, l: 6.0, h: 3.0, mat: 'concrete', c: 0x8f9296, elevated: true });

  // Rooftop Stairwell Penthouse & elevator machine housing (south doorway x = 0.45..2.75)
  L.box(-3.1, 12.0, -6.3, -2.75, 14.8, 3.1, 'plaster', 0xd4cfc4);
  L.box(2.75, 12.0, -6.3, 3.1, 14.8, 3.1, 'plaster', 0xd4cfc4);
  L.box(-3.1, 12.0, -6.3, 3.1, 14.8, -5.95, 'plaster', 0xd4cfc4);
  L.box(-3.1, 12.0, 2.8, 0.45, 14.8, 3.1, 'plaster', 0xd4cfc4);
  L.box(-3.25, 14.8, -6.45, 3.25, 15.15, 3.3, 'concrete', 0x7e8287, SNOW_TOP);

  // Rooftop perimeter parapet cover (y = 12.0..13.05) + vent stacks + TV aerial mast
  L.box(-10.5, 12.0, -6.5, 10.5, 13.05, -6.15, 'concrete', BASE, SNOW_TOP);
  L.box(-10.5, 12.0, 6.15, 10.5, 13.05, 6.5, 'concrete', BASE, SNOW_TOP);
  L.box(-10.5, 12.0, -6.15, -10.15, 13.05, 6.15, 'concrete', BASE, SNOW_TOP);
  L.box(10.15, 12.0, -6.15, 10.5, 13.05, 6.15, 'concrete', BASE, SNOW_TOP);
  L.thing('lm_hvac', -6.8, 12.0, -2.0, 0, [2.0, 1.35, 1.8], 'metal', { w: 2.0, h: 1.35, d: 1.8 });
  L.thing('lm_hvac', 6.8, 12.0, -2.0, 2, [2.0, 1.35, 1.8], 'metal', { w: 2.0, h: 1.35, d: 1.8 });
  L.prop('lm_antenna', -1.2, 15.15, -2.0, 0, { h: 4.2 });

  // Stairwell authentic Czech life: mailboxes, notice board, retro pram, flat doors & brass nameplates on every landing!
  L.prop('lm_mailboxes', -2.0, 1.15, 6.08, 0, { w: 1.35, h: 0.85 });
  L.prop('lm_notice_board', 2.0, 1.2, 6.08, 0, { w: 1.35, h: 0.95 });
  L.thing('lm_pram', -2.2, 0, -5.3, 2, [0.65, 1.1, 1.0], 'metal', { c: 0x2f5a8a });
  L.prop('lm_flat_door', 2.71, 0, -4.6, 1, { c: 0x6f4a2d }); // Ground caretaker / drying room door
  L.prop('lm_flat_door', -2.71, 9.0, -4.5, 3, { c: 0x8c3b30 });
  L.prop('lm_flat_door', 2.71, 9.0, -4.5, 1, { c: 0x2f6db0 });
  L.sign(-2.68, 4.65, -3.25, 3, 1.35, 0.36, 'BYT 1A – VOKURKA', '#3b2a1e', '#f5dfa0');
  L.sign(2.68, 4.65, -3.25, 1, 1.35, 0.36, 'BYT 1B – DVOŘÁK', '#3b2a1e', '#f5dfa0');
  L.sign(-2.68, 7.65, 3.25, 3, 1.35, 0.36, 'BYT 2A – PEŘINA', '#3b2a1e', '#f5dfa0');
  L.sign(2.68, 7.65, 3.25, 1, 1.35, 0.36, 'BYT 2B – KACHNÍK', '#3b2a1e', '#f5dfa0');
  L.sign(-2.68, 11.35, -4.5, 3, 1.5, 0.38, 'BYT 3A – NOVÁK', '#3b2a1e', '#f5dfa0');
  L.sign(2.68, 11.35, -4.5, 1, 1.5, 0.38, 'BYT 3B – KVAKOVI', '#3b2a1e', '#f5dfa0');

  // Interior Rooms & Furniture (Ground clubroom/bike room, Floor 1 & Floor 2 flats)
  L.thing('lm_furniture', -6.6, 0, -0.4, 0, [2.7, 0.78, 1.5], 'wood', { kind: 'pingpong', c: 0x22664a });
  L.thing('lm_furniture', -8.8, 0, 3.2, 3, [2.2, 0.88, 0.95], 'cloth', { kind: 'sofa', c: 0x8c3b30 });
  L.thing('lm_furniture', 6.4, 0, -4.2, 2, [3.0, 1.0, 1.1], 'metal', { kind: 'bike_rack', c: 0x454c56 });
  L.crate(5.2, 0, 2.0, 1.0);
  L.crate(8.2, 0, -3.5, 0.9);
  L.thing('lm_furniture', -6.6, 3.0, 0.2, 0, [2.2, 0.88, 0.95], 'cloth', { kind: 'sofa', c: 0x3b6e8c });
  L.thing('lm_furniture', -8.6, 3.0, -3.6, 2, [2.2, 0.95, 0.85], 'wood', { kind: 'desk', c: 0x8a613c });
  L.thing('lm_furniture', 6.6, 3.0, 0.2, 0, [2.2, 0.88, 0.95], 'cloth', { kind: 'sofa', c: 0x9c5a2d });
  L.thing('lm_furniture', 8.6, 3.0, -3.6, 2, [2.2, 0.95, 0.85], 'wood', { kind: 'desk', c: 0x8a613c });
  L.thing('lm_furniture', -6.6, 6.0, -0.6, 2, [2.2, 0.88, 0.95], 'cloth', { kind: 'sofa', c: 0x6b4c7a });
  L.thing('lm_furniture', -8.6, 6.0, 3.2, 0, [1.5, 0.78, 1.5], 'wood', { kind: 'cafe_table', c: 0xc2935b });
  L.thing('lm_furniture', 6.6, 6.0, -0.6, 2, [2.2, 0.88, 0.95], 'cloth', { kind: 'sofa', c: 0x4d7a4a });
  L.thing('lm_furniture', 8.6, 6.0, 3.2, 0, [1.5, 0.78, 1.5], 'wood', { kind: 'cafe_table', c: 0xc2935b });

  // Warm stairwell & room ceiling strips
  for (const [ly, lz] of [[2.75, 4.5], [2.75, -4.5], [5.75, -4.5], [8.75, 4.5], [11.75, -4.5], [14.8, 0]]) {
    L.prop('lm_lantern', 0, ly, lz, 0, { style: 'strip', len: 1.5 });
  }
  for (const fx of [-6.5, 6.5]) for (const fy of [2.75, 5.75, 8.75]) {
    L.prop('lm_lantern', fx, fy, 0, 0, { style: 'strip', len: 1.6 });
  }

  // Facade balconies & clean numerically-verified non-overlapping window grid!
  // Wing windows: x = -8.4, -5.2, 5.2, 8.4 (w=1.6 -> sill 1.9 m wide -> >= 1.15 m clean gap everywhere!)
  // Stairwell column: x = 0 (w=2.0 -> sill 2.3 m wide -> 1.85 m gap from stairwell walls at +-3.0!)
  for (const [bx, c] of [[-6.7, TERRA], [6.7, MINT]]) {
    L.prop('lm_panel_balcony', bx, 3.0, 6.55, 2, { w: 5.4, h: 1.12, c });
    L.prop('lm_panel_balcony', bx, 6.0, 6.55, 2, { w: 5.4, h: 1.12, c: c === TERRA ? MINT : TERRA });
    L.prop('lm_panel_balcony', bx, 9.0, 6.55, 2, { w: 5.4, h: 1.12, c });
    // Single wide window centred cleanly behind the solid F3 balcony wall (no overlap!)
    L.prop('lm_window', bx, 9.85, 6.52, 2, { w: 2.6, h: 1.75, d: 0.16, style: 'rect', lit: bx < 0 });
  }
  for (const fy of [3.55, 6.55, 9.55]) {
    // Exterior stairwell windows (S & N)
    L.prop('lm_window', 0, fy, 6.52, 2, { w: 2.0, h: 2.0, d: 0.18, style: 'rect', lit: true });
    L.prop('lm_window', 0, fy, -6.52, 0, { w: 2.0, h: 2.0, d: 0.18, style: 'rect', lit: true });
    // Matching interior stairwell windows (visible inside the stairwell!)
    L.prop('lm_window', 0, fy, 6.06, 0, { w: 2.0, h: 2.0, d: 0.14, style: 'rect', lit: true });
    L.prop('lm_window', 0, fy, -6.06, 2, { w: 2.0, h: 2.0, d: 0.14, style: 'rect', lit: true });
  }
  for (const wx of [-8.4, -5.2, 5.2, 8.4]) {
    L.prop('lm_window', wx, 0.85, 6.52, 2, { w: 1.6, h: 1.45, d: 0.16, style: 'rect', lit: wx < 0 });
    for (const fy of [0.85, 3.75, 6.75, 9.75]) {
      L.prop('lm_window', wx, fy, -6.52, 0, { w: 1.6, h: 1.45, d: 0.16, style: 'rect', lit: ((Math.round(wx) + Math.round(fy)) & 1) === 0 });
    }
  }

  // Concrete entrance awnings (visual overhead at y=2.65)
  L.box(-1.8, 2.62, 6.5, 1.8, 2.82, 7.5, 'concrete', BASE, { noCol: true, ...SNOW_TOP });
  L.box(-1.8, 2.62, -7.5, 1.8, 2.82, -6.5, 'concrete', BASE, { noCol: true, ...SNOW_TOP });
  // Exterior cover (clear of all 3 entrance paths!)
  L.dumpster(-8.2, 0, -7.6, 0, 0x2f7d4f);
  L.dumpster(-5.8, 0, -7.6, 0, 0xe0a526);
  L.thing('lm_klepac', 6.8, 0, -7.7, 0, [2.8, 2.1, 0.5], 'metal', {});
  L.bench(-5.4, 0, 7.8, 2);
  L.bench(5.4, 0, 7.8, 2);
  L.lamp(-9.4, 0, 7.8, 2);
  L.lamp(9.4, 0, -7.8, 0);

  // Czech panelák signs
  L.sign(0, 3.05, 6.62, 2, 4.6, 0.65, 'VCHOD 1984 – ZVONKY NEZVOŇTE', '#ebe6d8', '#23456b');
  L.sign(2.0, 2.38, 6.02, 0, 1.8, 0.42, 'ZÁKAZ KACHEN NA BALKÓNĚ', '#265336', '#fff4d8');
  L.sign(-1.3, 13.7, 3.15, 2, 3.1, 0.65, 'STŘECHA – VLASTNÍ RIZIKO', '#a8221e', '#fff4d8');
}

// ---------------------------------------------------------------------------
// 4. CITY — Railway station hall, platforms & standing train (w: 36, d: 24, h: 12)
// ---------------------------------------------------------------------------
function buildStation(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const CREAM = 0xefe1c0, BRICK = 0xa85842, ROOF = 0x6e3b30, PLAT = 0xb5b2ab, IRON = 0x3b444e;
  const RED = 0xb52b27, TCREAM = 0xf0e3c2;

  // Station concourse floor (visual)
  L.box(-13.6, 0.0, 3.8, 13.6, 0.03, 10.1, 'stone', 0xc9c0ae, { noCol: true });

  // Historic Station Building: Concourse x in [-7, 7], z in [3.5, 10.5], y = 0..6.2
  L.wallX(-7.0, 7.0, 10.3, 0, 6.2, 0.4, [[-2.2, 2.2, 0, 3.2]], 'plaster', CREAM);
  L.wallX(-7.0, 7.0, 3.7, 0, 6.2, 0.4, [[-2.4, 2.4, 0, 3.2]], 'plaster', CREAM);
  L.wallZ(-6.8, 3.9, 10.1, 0, 6.2, 0.4, [[6.0, 8.4, 0, 2.8]], 'plaster', CREAM);
  L.wallZ(6.8, 3.9, 10.1, 0, 6.2, 0.4, [[6.0, 8.4, 0, 2.8]], 'plaster', CREAM);
  // Concourse steep gable roof + plank underside, inner gables & exposed iron roof trusses!
  L.ramp(-7.3, 6.2, 3.3, 7.3, 9.4, 7.0, 'z+', 'roof', ROOF, { side: ['plaster', CREAM] });
  L.ramp(-7.3, 6.2, 7.0, 7.3, 9.4, 10.7, 'z-', 'roof', ROOF, { side: ['plaster', CREAM] });
  L.prop('lm_roof_underside', 0, 6.14, 7.0, 0, { w: 13.8, l: 6.8, h: 3.16, ridge: 'x', c: 0x4e3522, gableC: 0xe6d6b4, beamC: IRON, trusses: 4, ironTruss: true });

  // West Wing (Waiting room, x in [-14.0, -7.0], z in [4.2, 10.2], y = 0..4.6) + roof underside & timber trusses
  L.box(-14.0, 0, 9.8, -7.0, 4.6, 10.2, 'brick', BRICK);
  L.box(-14.0, 0, 4.2, -7.0, 4.6, 4.6, 'brick', BRICK);
  L.wallZ(-13.8, 4.6, 9.8, 0, 4.6, 0.4, [[6.2, 8.2, 0, 2.7]], 'brick', BRICK);
  L.ramp(-14.2, 4.6, 4.0, -7.0, 6.8, 7.2, 'z+', 'roof', ROOF, { side: ['brick', BRICK] });
  L.ramp(-14.2, 4.6, 7.2, -7.0, 6.8, 10.4, 'z-', 'roof', ROOF, { side: ['brick', BRICK] });
  L.prop('lm_roof_underside', -10.5, 4.54, 7.2, 0, { w: 7.0, l: 6.0, h: 2.16, ridge: 'x', c: 0x523824, gableC: 0xd9cdb8, beamC: 0x4b3220, trusses: 2 });

  // East Wing (Dispatcher & luggage, x in [7.0, 14.0], z in [4.2, 10.2], y = 0..4.6) + roof underside & timber trusses
  L.box(7.0, 0, 9.8, 14.0, 4.6, 10.2, 'brick', BRICK);
  L.box(7.0, 0, 4.2, 14.0, 4.6, 4.6, 'brick', BRICK);
  L.wallZ(13.8, 4.6, 9.8, 0, 4.6, 0.4, [[6.2, 8.2, 0, 2.7]], 'brick', BRICK);
  L.ramp(7.0, 4.6, 4.0, 14.2, 6.8, 7.2, 'z+', 'roof', ROOF, { side: ['brick', BRICK] });
  L.ramp(7.0, 4.6, 7.2, 14.2, 6.8, 10.4, 'z-', 'roof', ROOF, { side: ['brick', BRICK] });
  L.prop('lm_roof_underside', 10.5, 4.54, 7.2, 0, { w: 7.0, l: 6.0, h: 2.16, ridge: 'x', c: 0x523824, gableC: 0xd9cdb8, beamC: 0x4b3220, trusses: 2 });

  // Rich interior concourse & wings: ticket window, timetable, travel posters, radiator, potbelly stove, luggage, hanging lamps!
  L.prop('lm_ticket_window', -6.58, 0, 5.0, 3, { w: 2.1, h: 2.75 });
  L.sign(-6.54, 3.05, 5.0, 3, 2.2, 0.45, 'POKLADNA – LÍSTKY I ZPÁTEČNÍ', '#3b2a1e', '#f5dfa0');
  L.thing('lm_furniture', -5.4, 0, 5.2, 3, [2.1, 1.0, 0.85], 'wood', { kind: 'desk', c: 0x6f4a2d });
  L.thing('lm_furniture', 5.4, 0, 5.2, 1, [2.2, 1.08, 0.95], 'wood', { kind: 'bar', c: 0x8f3a2a, w: 2.15 });
  L.prop('lm_notice_board', -4.2, 1.35, 3.92, 2, { w: 1.7, h: 1.15, c: 0x5c3c24 });
  L.sign(-4.2, 2.8, 3.94, 2, 2.4, 0.45, 'JÍZDNÍ ŘÁD: PRAHA – KVAKOV', '#1d3557', '#ffe8a3');
  L.prop('lm_poster', 4.3, 1.45, 3.92, 2, { w: 1.1, h: 1.5, c: 0x26547c, c2: 0xf0b92e, v: 0 });
  L.prop('lm_poster', -5.5, 1.5, 10.08, 0, { w: 1.0, h: 1.4, c: 0x2f7d4f, c2: 0xffe49e, v: 1 });
  L.prop('lm_poster', 5.5, 1.5, 10.08, 0, { w: 1.0, h: 1.4, c: 0xa8322c, c2: 0xf0e3c2, v: 2 });
  L.prop('lm_poster', -10.5, 1.5, 4.62, 2, { w: 1.2, h: 1.5, c: 0x455a75, c2: 0xffd166, v: 3 });
  L.prop('lm_radiator', -3.6, 0, 10.08, 0, { w: 1.7, h: 0.78 });
  L.thing('lm_radiator', -12.6, 0, 5.15, 2, [0.85, 1.5, 0.85], 'metal', { stove: true });
  L.thing('lm_furniture', 5.4, 0, 9.3, 0, [2.1, 1.0, 0.92], 'wood', { kind: 'luggage', c: 0x8c5c34 });
  L.bench(-3.6, 0, 9.2, 0);
  L.bench(2.6, 0, 9.2, 0);
  L.bench(-10.5, 0, 5.4, 2);
  L.bench(-10.5, 0, 9.0, 0);
  L.thing('lm_furniture', 10.4, 0, 5.4, 2, [2.2, 1.0, 1.0], 'wood', { kind: 'luggage', c: 0x8c5c34 });
  L.thing('lm_furniture', 10.4, 0, 9.0, 0, [2.0, 0.95, 0.85], 'wood', { kind: 'desk', c: 0x5c3c24 });
  // Hanging station lamps attached straight to the roof trusses!
  for (const lx of [-3.45, 0, 3.45]) L.prop('lm_lantern', lx, 6.14, 7.0, 0, { style: 'pendant', drop: 1.3 });
  L.prop('lm_lantern', -10.5, 4.54, 7.2, 0, { style: 'pendant', drop: 0.9 });
  L.prop('lm_lantern', 10.5, 4.54, 7.2, 0, { style: 'pendant', drop: 0.9 });

  // Platforms (y = 0.36 <= 0.45 m, smoothly stepped from anywhere + doorway ramp!)
  L.box(-16.5, 0, -0.2, 16.5, 0.36, 3.5, 'concrete', PLAT, { top: ['stone', 0xc7c3bc] });
  L.ramp(-2.4, 0, 3.5, 2.4, 0.36, 4.1, 'z-', 'concrete', PLAT);
  L.box(-16.5, 0, -11.0, 16.5, 0.36, -7.2, 'concrete', PLAT, { top: ['stone', 0xc7c3bc] });
  // Platform 1 riveted canopy (covers x = -14.0..2.8, clear of bridge ramp starting at x = 3.2!)
  L.prop('lm_station_canopy', -5.6, 0.36, 1.6, 0, { w: 16.8, d: 3.4 });
  L.box(-14.0, 3.7, -0.1, 2.8, 3.92, 3.3, 'metal', IRON, SNOW_TOP);
  for (const cx of [-12.5, -6.5, -0.5, 2.4]) L.cyl(cx, 1.1, 0.36, 3.7, 0.14, 'metal');

  // Platform 2 waiting shelter & north boundary fence with 4.8 m open gate at x = -2.4..2.4
  L.box(-7.2, 0.36, -10.8, -3.6, 2.9, -10.6, 'wood', 0x6b4a2e);
  L.box(-7.3, 2.9, -10.9, -3.5, 3.12, -9.1, 'metal', IRON, SNOW_TOP);
  L.bench(-5.4, 0.36, -10.1, 2);
  L.box(-16.5, 0.36, -11.0, -2.4, 1.45, -10.82, 'metal', IRON);
  L.box(2.4, 0.36, -11.0, 16.5, 1.45, -10.82, 'metal', IRON);
  L.bench(-10.5, 0.36, -9.8, 2);
  L.lamp(-14.5, 0.36, -9.2, 2);
  L.lamp(14.5, 0.36, -9.2, 2);
  L.lamp(-15.0, 0.36, 1.8, 0);

  // Twin steel railway tracks along X
  L.prop('rails', 0, 0.02, -1.8, 0, { len: 34 });
  L.prop('rails', 0, 0.02, -5.6, 0, { len: 34 });

  // Standing Vintage Czech Regional Train (ČSD 810 Motorák) on Track 1 (z in [-3.1, -0.5])
  L.thing('lm_train_loco', -10.2, 0.36, -1.8, 1, [2.6, 3.25, 7.4], 'metal', { len: 7.4, c: RED, c2: TCREAM });
  L.thing('lm_train_loco', 10.2, 0.36, -1.8, 3, [2.6, 3.25, 7.4], 'metal', { len: 7.4, c: RED, c2: TCREAM });
  L.box(-6.0, 0.36, -3.1, 6.0, 0.68, -0.5, 'metal', 0x3b4048);
  L.box(-6.0, 3.45, -3.1, 6.0, 3.65, -0.5, 'metal', 0x8f949c, SNOW_TOP);
  L.box(-6.0, 0.68, -3.1, -5.82, 3.45, -0.5, 'metal', RED);
  L.box(5.82, 0.68, -3.1, 6.0, 3.45, -0.5, 'metal', RED);
  L.wallX(-5.82, 5.82, -0.58, 0.68, 3.45, 0.16, [[-4.0, -2.2, 0.68, 3.05], [2.2, 4.0, 0.68, 3.05]], 'metal', RED);
  L.wallX(-5.82, 5.82, -3.02, 0.68, 3.45, 0.16, [[-4.0, -2.2, 0.68, 3.05], [2.2, 4.0, 0.68, 3.05]], 'metal', RED);
  L.box(-4.0, 0, -3.55, -2.2, 0.34, -3.1, 'metal', 0x5c636c);
  L.box(2.2, 0, -3.55, 4.0, 0.34, -3.1, 'metal', 0x5c636c);
  L.prop('lm_train_coach', 0, 0.36, -1.8, 0, { len: 12.0, c: RED, c2: TCREAM });

  // Steel Pedestrian Overpass Footbridge (y = 4.6 m, spanning cleanly over the standing train roof!)
  const BST = { steps: true, side: ['metal', 0x4f5a66] };
  L.ramp(3.2, 0.36, 1.4, 10.6, 4.6, 3.2, 'x+', 'metal', 0x7a838d, BST);
  L.prop('lm_ramp_underside', 6.9, 0.36, 2.3, 3, { w: 1.8, l: 7.4, h: 4.24, mat: 'metal', c: 0x4f5a66, elevated: false });
  L.box(10.6, 4.35, 1.4, 13.0, 4.6, 3.2, 'metal', 0x7a838d);
  L.box(10.6, 4.35, -8.6, 13.0, 4.6, 1.4, 'metal', 0x7a838d);
  L.box(10.6, 4.35, -10.4, 13.0, 4.6, -8.6, 'metal', 0x7a838d);
  L.ramp(3.2, 0.36, -10.4, 10.6, 4.6, -8.6, 'x+', 'metal', 0x7a838d, BST);
  L.prop('lm_ramp_underside', 6.9, 0.36, -9.5, 3, { w: 1.8, l: 7.4, h: 4.24, mat: 'metal', c: 0x4f5a66, elevated: false });
  L.box(10.6, 4.6, -8.6, 10.74, 5.65, 1.4, 'metal', IRON);
  L.box(12.86, 4.6, -8.6, 13.0, 5.65, 1.4, 'metal', IRON);
  L.box(12.86, 4.6, 1.4, 13.0, 5.65, 3.2, 'metal', IRON);
  L.box(12.86, 4.6, -10.4, 13.0, 5.65, -8.6, 'metal', IRON);
  L.cyl(10.75, 1.2, 0.36, 4.35, 0.16, 'metal');
  L.cyl(12.85, 1.2, 0.36, 4.35, 0.16, 'metal');
  L.cyl(10.75, -8.4, 0.36, 4.35, 0.16, 'metal');
  L.cyl(12.85, -8.4, 0.36, 4.35, 0.16, 'metal');
  L.prop('lm_footbridge_truss', 11.8, 4.6, -3.6, 0, { w: 2.4, l: 10.0, h: 2.9, c: IRON });

  // Station exterior + matching interior arched windows, clocks & Czech railway signs
  L.prop('clock', 0, 7.5, 10.62, 2);
  L.prop('clock', 0, 7.5, 3.38, 0);
  for (const wx of [-10.5, 10.5]) {
    L.prop('lm_window', wx, 1.2, 10.22, 2, { w: 2.6, h: 2.1, d: 0.2, style: 'arch', lit: true });
    L.prop('lm_window', wx, 1.2, 9.78, 0, { w: 2.6, h: 2.1, d: 0.16, style: 'arch', lit: true });
    L.prop('lm_window', wx, 1.2, 4.18, 0, { w: 2.6, h: 2.1, d: 0.2, style: 'arch', lit: true });
  }
  for (const wx of [-4.0, 4.0]) {
    L.prop('lm_window', wx, 1.2, 10.52, 2, { w: 1.8, h: 2.5, d: 0.2, style: 'arch', lit: true });
    L.prop('lm_window', wx, 1.2, 10.08, 0, { w: 1.8, h: 2.5, d: 0.16, style: 'arch', lit: true });
  }
  L.sign(0, 5.1, 10.58, 2, 8.2, 1.0, 'NÁDRAŽÍ HORNÍ LHOTA', '#f4ebd0', '#2b3a4a');
  L.sign(0, 4.7, 3.45, 0, 6.2, 0.85, '1. NÁSTUPIŠTĚ – POZOR VLAK', '#1d3557', '#ffffff');
  L.sign(0, 4.5, 3.98, 2, 5.2, 0.9, 'ODJEZDY – VŠE ZPOŽDĚNO', '#161b22', '#ffb703');
  L.sign(5.2, 2.8, 5.0, 1, 2.8, 0.55, 'BUFET – PÁREK OD 1998', '#7c1f1f', '#fff4d8');
}

// ---------------------------------------------------------------------------
// 5. CITY — Football stadium stand with rooms below (w: 34, d: 20, h: 13.5)
// ---------------------------------------------------------------------------
function buildStadium(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const CONC = 0xb8b5ae, DARK = 0x454c56, CLUB1 = 0x1f6b3a, CLUB2 = 0xf0b92e;

  // Under-stand room tiled floor (visual)
  L.box(-13.3, 0.0, 0.3, 13.3, 0.03, 9.2, 'stone', 0x9c9890, { noCol: true });

  // Front Seating Tiers (z in [-5.8, 0.2], y = 0 -> 3.05, split around central pitch tunnel x in [-1.8, 1.8])
  const TIER = { steps: true, side: ['concrete', 0x9a9892] };
  L.ramp(-13.5, 0, -5.8, -1.8, 3.05, 0.2, 'z+', 'concrete', CONC, TIER);
  L.ramp(1.8, 0, -5.8, 13.5, 3.05, 0.2, 'z+', 'concrete', CONC, TIER);
  L.prop('lm_stadium_seats', -7.65, 0, -2.8, 0, { w: 11.4, d: 5.8, h: 3.05, rows: 6, c1: CLUB1, c2: CLUB2 });
  L.prop('lm_stadium_seats', 7.65, 0, -2.8, 0, { w: 11.4, d: 5.8, h: 3.05, rows: 6, c1: CLUB1, c2: CLUB2 });

  // Central Pitch Tunnel roof slab + Under-stand ceiling / Mid-Stand Cross-Walkway slab (y = 2.8..3.05)
  L.box(-1.8, 2.8, -5.8, 1.8, 3.05, 0.2, 'concrete', CONC);
  L.box(-13.5, 2.8, 0.2, 13.5, 3.05, 9.6, 'concrete', CONC);

  // Upper Seating Tiers sitting ON TOP of y = 3.05 slab (z in [1.8, 7.6], y = 3.05 -> 6.2)
  L.ramp(-13.5, 3.05, 1.8, -1.8, 6.2, 7.6, 'z+', 'concrete', CONC, TIER);
  L.ramp(-1.8, 3.05, 1.8, 1.8, 6.2, 7.6, 'z+', 'concrete', 0xa6a8ac, TIER);
  L.ramp(1.8, 3.05, 1.8, 13.5, 6.2, 7.6, 'z+', 'concrete', CONC, TIER);
  L.prop('lm_stadium_seats', -7.65, 3.05, 4.7, 0, { w: 11.4, d: 5.6, h: 3.15, rows: 6, c1: CLUB1, c2: CLUB2 });
  L.prop('lm_stadium_seats', 7.65, 3.05, 4.7, 0, { w: 11.4, d: 5.6, h: 3.15, rows: 6, c1: CLUB1, c2: CLUB2 });

  // Top Stand Promenade (y = 5.95..6.2, z in [7.6, 9.6], x in [-13.5, 13.5])
  L.box(-13.5, 5.95, 7.6, 13.5, 6.2, 9.6, 'concrete', CONC);

  // Exterior Side Staircases climbing from street y=0 up to Mid-Walkway y=3.05
  L.ramp(-15.6, 0, 1.8, -13.6, 3.05, 7.6, 'z-', 'concrete', 0xa6a8ac, TIER);
  L.box(-15.6, 2.8, 0.2, -13.5, 3.05, 1.8, 'concrete', CONC);
  L.ramp(13.6, 0, 1.8, 15.6, 3.05, 7.6, 'z-', 'concrete', 0xa6a8ac, TIER);
  L.box(13.5, 2.8, 0.2, 15.6, 3.05, 1.8, 'concrete', CONC);

  // Under-Stand Rooms Perimeter & Dividers (y = 0..2.8, flush south wall at z = 9.2..9.6!)
  L.wallX(-13.5, 13.5, 9.4, 0, 2.8, 0.4, [[-9.5, -7.5, 0, 2.5], [-2.0, 2.0, 0, 2.6], [7.5, 9.5, 0, 2.5]], 'plaster', 0xe5dfd0);
  L.box(-13.5, 0, 0.2, -1.8, 2.8, 0.6, 'concrete', CONC);
  L.box(1.8, 0, 0.2, 13.5, 2.8, 0.6, 'concrete', CONC);
  L.box(-13.5, 0, 0.6, -13.1, 2.8, 9.2, 'plaster', 0xe5dfd0);
  L.box(13.1, 0, 0.6, 13.5, 2.8, 9.2, 'plaster', 0xe5dfd0);
  L.wallZ(-3.5, 0.6, 9.2, 0, 2.8, 0.3, [[3.4, 5.4, 0, 2.4]], 'plaster', 0xdcd7cc);
  L.wallZ(3.5, 0.6, 9.2, 0, 2.8, 0.3, [[3.4, 5.4, 0, 2.4]], 'plaster', 0xdcd7cc);

  // Upper stand back windbreak wall (flush at z = 9.2..9.6, y = 3.05..9.6) + end side rails
  L.box(-13.5, 3.05, 9.2, 13.5, 9.6, 9.6, 'plaster', 0xd9d4c8);
  L.box(-13.5, 3.05, 1.8, -13.25, 7.2, 9.2, 'concrete', CONC);
  L.box(13.25, 3.05, 1.8, 13.5, 7.2, 9.2, 'concrete', CONC);

  // Exterior South Back Wall Architecture: pilasters, club paint bands, giant crest, matchday posters & sconces!
  for (const px of [-13.2, -10.6, -5.6, -2.4, 2.4, 5.6, 10.6, 13.2]) {
    L.prop('lm_pilaster', px, 0, 9.6, 2, { w: 0.56, h: 9.6, d: 0.28, c: 0xc8c2b6 });
  }
  L.box(-13.5, 2.85, 9.6, 13.5, 3.45, 9.66, 'plain', CLUB1, { noCol: true });
  L.box(-13.5, 3.45, 9.6, 13.5, 3.62, 9.66, 'plain', CLUB2, { noCol: true });
  L.box(-13.5, 9.22, 9.6, 13.5, 9.56, 9.66, 'plain', CLUB1, { noCol: true });
  L.prop('lm_club_crest', 0, 6.8, 9.64, 2, { s: 1.9, c1: CLUB1, c2: CLUB2 });
  for (const [px, c, c2, v] of [[-11.9, CLUB1, CLUB2, 0], [-4.0, 0x1d3557, CLUB2, 1], [4.0, 0x8c1d18, 0xffe49e, 2], [11.9, CLUB1, 0xf4f2eb, 3]]) {
    L.prop('lm_poster', px, 1.05, 9.62, 2, { w: 1.25, h: 1.55, c, c2, v });
  }
  for (const lx of [-8.5, 0, 8.5]) L.prop('lm_lantern', lx, 3.1, 9.66, 2, { style: 'sconce' });

  // Commentator / Press Box on Top-East Promenade (x in [5.5, 11.5], z in [7.4, 9.2])
  L.box(5.5, 6.2, 7.4, 11.5, 7.25, 7.6, 'plaster', CLUB1);
  L.box(5.5, 8.85, 7.3, 11.5, 9.15, 9.5, 'metal', DARK);
  L.thing('lm_furniture', 8.5, 6.2, 7.82, 0, [3.0, 0.9, 0.42], 'wood', { kind: 'desk', c: 0x6f4a2d, w: 2.95, d: 0.42 });

  // Cantilevered Steel-Truss Grandstand Roof Canopy (y = 9.6..10.0) + rear stanchions (flush in back wall)
  L.box(-14.0, 9.6, -5.6, 14.0, 10.0, 9.6, 'metal', 0x5c6874, SNOW_TOP);
  L.prop('lm_stadium_roof', 0, 9.6, 2.0, 0, { w: 28.0, d: 15.2, c: CLUB1, c2: CLUB2 });
  for (const rx of [-12.0, -6.0, 0, 6.0, 12.0]) L.cyl(rx, 9.35, 6.2, 9.6, 0.16, 'metal');

  // Rich Under-Stand Rooms Furniture & Storytelling
  // Central Concourse: Trophy showcases & framed club jerseys on divider walls
  L.thing('lm_furniture', -2.6, 0, 7.4, 3, [0.9, 1.8, 1.6], 'wood', { kind: 'trophy', c: CLUB2 });
  L.thing('lm_furniture', 2.6, 0, 7.4, 1, [0.9, 1.8, 1.6], 'wood', { kind: 'trophy', c: CLUB2 });
  L.prop('lm_painting', -3.32, 0.95, 2.0, 3, { w: 1.2, h: 1.45, c: 0x26323a, c2: CLUB1, theme: 'jersey' });
  L.prop('lm_painting', 3.32, 0.95, 2.0, 1, { w: 1.2, h: 1.45, c: 0x26323a, c2: 0xc8372d, theme: 'jersey' });
  // West Room — Šatna domácích (2 banks of lockers, team benches, tactics chalkboard, framed jerseys)
  L.thing('lm_furniture', -8.5, 0, 1.15, 2, [4.8, 1.9, 0.7], 'metal', { kind: 'lockers', c: CLUB1 });
  L.thing('lm_furniture', -12.6, 0, 4.8, 3, [4.8, 1.9, 0.7], 'metal', { kind: 'lockers', c: 0x23456b });
  L.bench(-9.8, 0, 4.6, 2);
  L.bench(-6.4, 0, 4.6, 2);
  L.prop('lm_tactics_board', -3.68, 1.0, 7.0, 1, { w: 2.2, h: 1.25 });
  L.prop('lm_painting', -5.4, 1.0, 9.16, 0, { w: 1.1, h: 1.35, c: 0x26323a, c2: CLUB1, theme: 'jersey' });
  // East Room — Klubový bufet (bar counter, glowing back-bar shelves, menu, beverage cooler, pub tables, barrels, posters)
  L.prop('lm_shopfront_in', 8.5, 0, 0.64, 2, { w: 5.2, h: 2.6, c: 0x7b4c28, theme: 'food' });
  L.thing('lm_furniture', 8.5, 0, 2.0, 2, [4.6, 1.1, 0.95], 'wood', { kind: 'bar', c: 0x7b4c28, w: 4.5 });
  L.thing('lm_furniture', 12.5, 0, 5.2, 1, [0.9, 2.0, 1.2], 'metal', { kind: 'vending', c: 0xb52b27 });
  L.thing('lm_furniture', 6.2, 0, 5.4, 0, [1.5, 0.78, 1.5], 'wood', { kind: 'cafe_table', c: 0xb5834a });
  L.thing('lm_furniture', 10.2, 0, 5.4, 0, [1.5, 0.78, 1.5], 'wood', { kind: 'cafe_table', c: 0xb5834a });
  L.barrel(12.2, 0, 1.5, 0x7a4a2a);
  L.prop('lm_poster', 3.68, 1.05, 7.0, 3, { w: 1.1, h: 1.4, c: 0x7c1f1f, c2: 0xffe49e, v: 0 });
  L.sign(8.5, 2.38, 0.74, 2, 4.4, 0.45, 'PÁREK 45 • PIVO 35 • KÁVA 30', '#3b2014', '#ffe49e');

  // Interior warm ceiling light strips
  for (const lx of [-8.5, 0, 8.5]) {
    L.prop('lm_lantern', lx, 2.8, 4.6, 0, { style: 'strip', len: 2.0 });
  }
  L.prop('lm_lantern', 0, 2.8, -2.5, 0, { style: 'strip', len: 1.8 });
  L.prop('lm_lantern', 8.5, 8.85, 8.3, 0, { style: 'strip', len: 1.8 });

  // Pitch Sideline: 2 Team Dugouts, Advertising Boards & Tall Floodlight Masts (h = 13.5 m)
  L.thing('lm_dugout', -8.0, 0, -7.8, 0, [4.6, 2.2, 1.4], 'metal', { w: 4.6, c: CLUB1 });
  L.thing('lm_dugout', 8.0, 0, -7.8, 0, [4.6, 2.2, 1.4], 'metal', { w: 4.6, c: 0x2f6db0 });
  L.box(-13.4, 0, -6.05, -2.1, 1.05, -5.85, 'plain', CLUB1);
  L.box(2.1, 0, -6.05, 13.4, 1.05, -5.85, 'plain', CLUB1);
  L.prop('lm_floodlight', -15.6, 0, -7.6, 0, { h: 13.5 });
  L.cyl(-15.6, -7.6, 0, 13.5, 0.24, 'metal');
  L.prop('lm_floodlight', 15.6, 0, -7.6, 0, { h: 13.5 });
  L.cyl(15.6, -7.6, 0, 13.5, 0.24, 'metal');

  // Original Czech stadium signs & scoreboard
  L.sign(0, 9.3, -5.7, 0, 8.8, 1.25, 'SK KVAK   3 : 0   LOVCI', '#14261c', '#ffe066');
  L.sign(0, 4.5, 9.94, 2, 9.0, 1.15, 'STADION SK KVAK – HLAVNÍ TRIBUNA', '#1f6b3a', '#ffe87a');
  L.sign(-8.5, 2.65, 9.66, 2, 3.0, 0.52, 'ŠATNA DOMÁCÍCH', '#23456b', '#fff4d8');
  L.sign(8.5, 2.65, 9.66, 2, 3.0, 0.52, 'KLUBOVÝ BUFET – PIVO & KLOBÁSA', '#7c1f1f', '#ffe49e');
  L.sign(-4.0, 2.8, 9.68, 2, 2.3, 0.45, 'DERBY: SK KVAK vs. FC ZAJÍC', '#1d3557', '#ffd166');
  L.sign(4.0, 2.8, 9.68, 2, 2.3, 0.45, 'VSTUPENKY – STÁNÍ 50 KČ', '#7c1f1f', '#fff4d8');
  L.sign(-3.7, 2.42, 7.0, 1, 2.4, 0.42, 'TAKTIKA: KOPNI TO DOPŘEDU', '#1d3b28', '#ffffff');
  L.sign(-7.8, 0.55, -6.12, 0, 6.2, 0.75, 'PIVO KVAK – SÍLA TÝMU', '#f0b92e', '#1a2e1f');
  L.sign(7.8, 0.55, -6.12, 0, 6.2, 0.75, 'KACHNA BET – KURZ 1 : 99', '#1d3557', '#ffd166');
}

// ---------------------------------------------------------------------------
// Landmark Registry
// ---------------------------------------------------------------------------
export const LANDMARKS = {
  church: {
    name: 'Gotický kostel sv. Kvakislava',
    w: 22, d: 34, h: 28,
    maps: ['city'],
    entrances: [
      { x: 0, z: 13.7, y: 0, dx: 0, dz: -1 },
      { x: -7.2, z: -0.9, y: 0, dx: 1, dz: 0 },
      { x: 7.2, z: -0.9, y: 0, dx: -1, dz: 0 },
    ],
    ways: [
      [
        [0, 0, 15.6],
        [0, 0, 12.5],
        [-2.5, 0, 12.5],
        [-2.5, 2.6, 6.7],
        [2.5, 4.6, 6.7],
        [2.5, 7.0, 12.5],
        [-2.5, 9.0, 12.5],
        [-2.5, 11.4, 6.7],
        [2.2, 13.2, 6.9],
        [2.2, 13.2, 11.2],
        [0, 13.2, 11.2],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Outside approach in front of south church portal (open sky)' },
    ],
    build: buildChurch,
  },

  mall: {
    name: 'Obchodní centrum Kachna Plaza',
    w: 32, d: 26, h: 12,
    maps: ['city'],
    entrances: [
      { x: 0, z: 11.25, y: 0, dx: 0, dz: -1 },
      { x: 0, z: -11.25, y: 0, dx: 0, dz: 1 },
      { x: -14.25, z: 0, y: 0, dx: 1, dz: 0 },
      { x: 14.25, z: 0, y: 0, dx: -1, dz: 0 },
    ],
    ways: [
      [
        [0, 0, 13.0],
        [0, 0, 7.5],
        [5.5, 0, 3.6],
        [5.5, 4.0, -6.55],
        [-11.2, 4.0, -6.55],
        [-11.2, 4.0, 6.8],
        [0, 4.0, 6.8],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Outside approach south of entrance canopy (open sky)' },
    ],
    build: buildMall,
  },

  panelak: {
    name: 'Panelový dům č.p. 1984',
    w: 24, d: 18, h: 19.5,
    maps: ['city'],
    entrances: [
      { x: 0, z: 6.3, y: 0, dx: 0, dz: -1 },
      { x: 0, z: -6.3, y: 0, dx: 0, dz: 1 },
      { x: 10.3, z: 0, y: 0, dx: -1, dz: 0 },
    ],
    ways: [
      [
        [0, 0, 8.2],
        [0, 0, 4.4],
        [-1.65, 0, 4.4],
        [-1.65, 3.0, -4.5],
        [1.65, 3.0, -4.5],
        [1.65, 6.0, 4.5],
        [-1.65, 6.0, 4.5],
        [-1.65, 9.0, -4.5],
        [1.65, 9.0, -4.5],
        [1.65, 12.0, 4.6],
        [-6.5, 12.0, 4.6],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Outside approach in front of south vestibule (open sky)' },
      { where: 'way', wi: 0, pi: 9, reason: 'Accessible flat roof south terrace (open sky)' },
      { where: 'way', wi: 0, pi: 10, reason: 'Accessible flat roof west overlook (open sky)' },
    ],
    build: buildPanelak,
  },

  station: {
    name: 'Železniční nádraží Horní Lhota',
    w: 36, d: 24, h: 12,
    maps: ['city'],
    entrances: [
      { x: 0, z: 10.3, y: 0, dx: 0, dz: -1 },
      { x: -13.8, z: 7.2, y: 0, dx: 1, dz: 0 },
      { x: 13.8, z: 7.2, y: 0, dx: -1, dz: 0 },
      { x: 0, z: -11.0, y: 0, dx: 0, dz: 1 },
    ],
    ways: [
      [
        [0, 0, 11.8],
        [0, 0, 7.0],
        [0, 0.36, 2.3],
        [2.6, 0.36, 2.3],
        [11.8, 4.6, 2.3],
        [11.8, 4.6, -3.5],
      ],
      [
        [0, 0, -11.8],
        [0, 0.36, -9.5],
        [2.6, 0.36, -9.5],
        [11.8, 4.6, -9.5],
        [11.8, 4.6, -3.5],
      ],
    ],
    skyExceptions: [
      { where: 'entrance', ei: 3, reason: 'North Platform 2 gate opens onto uncovered open-air platform' },
      { where: 'way', wi: 0, pi: 0, reason: 'Outside approach in front of south station hall (open sky)' },
      { where: 'way', wi: 0, pi: 4, reason: 'Uncovered steel footbridge SE landing (open sky)' },
      { where: 'way', wi: 0, pi: 5, reason: 'Open-air lattice-truss pedestrian overpass above standing train (open sky)' },
      { where: 'way', wi: 1, pi: 0, reason: 'Outside approach north of Platform 2 (open sky)' },
      { where: 'way', wi: 1, pi: 1, reason: 'Uncovered open-air Platform 2 (open sky)' },
      { where: 'way', wi: 1, pi: 2, reason: 'Uncovered Platform 2 foot of north bridge ramp (open sky)' },
      { where: 'way', wi: 1, pi: 3, reason: 'Uncovered steel footbridge NE landing (open sky)' },
      { where: 'way', wi: 1, pi: 4, reason: 'Open-air lattice-truss pedestrian overpass above standing train (open sky)' },
    ],
    build: buildStation,
  },

  stadium: {
    name: 'Fotbalová tribuna SK Kvak',
    w: 34, d: 20, h: 13.5,
    maps: ['city'],
    entrances: [
      { x: 0, z: 9.4, y: 0, dx: 0, dz: -1 },
      { x: -8.5, z: 9.4, y: 0, dx: 0, dz: -1 },
      { x: 8.5, z: 9.4, y: 0, dx: 0, dz: -1 },
      { x: 0, z: -5.8, y: 0, dx: 0, dz: 1 },
    ],
    ways: [
      [
        [-14.6, 0, 9.8],
        [-14.6, 0, 8.2],
        [-14.6, 3.05, 1.0],
        [0, 3.05, 1.0],
        [0, 6.2, 8.5],
        [8.5, 6.2, 8.5],
      ],
      [
        [14.6, 0, 9.8],
        [14.6, 0, 8.2],
        [14.6, 3.05, 1.0],
        [0, 3.05, 1.0],
        [0, 6.2, 8.5],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Outside approach south of uncovered exterior west side stair (open sky)' },
      { where: 'way', wi: 0, pi: 1, reason: 'Foot of uncovered exterior west side stair (open sky)' },
      { where: 'way', wi: 0, pi: 2, reason: 'Uncovered exterior west side stair mid-landing outside roof overhang (open sky)' },
      { where: 'way', wi: 1, pi: 0, reason: 'Outside approach south of uncovered exterior east side stair (open sky)' },
      { where: 'way', wi: 1, pi: 1, reason: 'Foot of uncovered exterior east side stair (open sky)' },
      { where: 'way', wi: 1, pi: 2, reason: 'Uncovered exterior east side stair mid-landing outside roof overhang (open sky)' },
    ],
    build: buildStadium,
  },
};
