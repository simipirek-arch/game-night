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
    /** Invisible ramp collider (pairs with custom organic/rope-bridge/wing meshes). */
    rampCol(lx0, ly0, lz0, lx1, ly1, lz1, dir, tag = 'wood') {
      const [wx0, wz0, wx1, wz1] = rect(lx0, lz0, lx1, lz1);
      k.colliders.push({ t: 'ramp', min: [wx0, round(y + ly0), wz0], max: [wx1, round(y + ly1), wz1], dir: turnDir(dir, q), tag });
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

// ===========================================================================
// BATCH 2 — MOUNTAINS (maps: ['mountains'])
// ===========================================================================

// ---------------------------------------------------------------------------
// 6. MOUNTAINS — Ski-lift station with pylons (w: 24, d: 36, h: 15)
// ---------------------------------------------------------------------------
function buildSkiLift(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const WOOD = 0x8f6038, RED = 0xc8372d, STONE = 0x7e838c, DECK = 0xb58a58, IRON = 0x454c56;

  // Concrete station foundation & boarding platform (y = 0..0.32 <= 0.45 m) + smooth perimeter ramps
  L.box(-9.0, 0, -2.5, 9.0, 0.32, 13.0, 'concrete', 0x9aa0a8, { top: ['wood', DECK] });
  L.ramp(-2.2, 0, 13.0, 2.2, 0.32, 14.2, 'z-', 'concrete', 0x9aa0a8);
  L.ramp(-10.2, 0, 6.2, -9.0, 0.32, 8.4, 'x+', 'concrete', 0x9aa0a8);
  L.ramp(9.0, 0, 9.0, 11.0, 0.32, 10.2, 'z-', 'concrete', 0x9aa0a8);
  L.ramp(-4.4, 0, -3.8, 4.4, 0.32, -2.5, 'z+', 'concrete', 0x9aa0a8);
  // Boarding queue yellow floor line (visual)
  L.box(-4.2, 0.32, -0.6, 4.2, 0.34, -0.35, 'plain', 0xf0b92e, { noCol: true });

  // Machine Hall Walls (x in [-9.0, 9.0], z in [2.0, 13.0], y = 0.32..4.35, t = 0.4)
  L.wallX(-9.0, 9.0, 12.8, 0.32, 4.35, 0.4, [[-1.8, 1.8, 0.32, 3.1]], 'wood', WOOD);   // South main door
  L.wallZ(-8.8, 2.4, 12.6, 0.32, 4.35, 0.4, [[6.2, 8.4, 0.32, 3.0]], 'wood', WOOD);    // West ski-boot door
  L.box(8.6, 0.32, 2.4, 9.0, 4.35, 12.6, 'wood', WOOD);                                // East hall wall
  L.wallX(-9.0, 9.0, 2.2, 0.32, 4.35, 0.4, [[-4.4, 4.4, 0.32, 3.6]], 'wood', WOOD);    // North boarding portal
  // Clean painted inner plaster wainscot on ALL machine hall walls (not bare outside facade!)
  L.prop('lm_stairwell_wall', -5.4, 0.32, 12.58, 0, { w: 6.4, h: 4.0, bandH: 1.3, lowC: 0x5c6874, hiC: 0xe8e2d5, stripeC: RED });
  L.prop('lm_stairwell_wall', 5.4, 0.32, 12.58, 0, { w: 6.4, h: 4.0, bandH: 1.3, lowC: 0x5c6874, hiC: 0xe8e2d5, stripeC: RED });
  L.prop('lm_stairwell_wall', 8.58, 0.32, 7.5, 1, { w: 10.0, h: 4.0, bandH: 1.3, lowC: 0x5c6874, hiC: 0xe8e2d5, stripeC: RED });
  L.prop('lm_stairwell_wall', -8.58, 0.32, 4.3, 3, { w: 3.8, h: 4.0, bandH: 1.3, lowC: 0x5c6874, hiC: 0xe8e2d5, stripeC: RED });
  L.prop('lm_stairwell_wall', -8.58, 0.32, 10.5, 3, { w: 4.2, h: 4.0, bandH: 1.3, lowC: 0x5c6874, hiC: 0xe8e2d5, stripeC: RED });
  L.prop('lm_stairwell_wall', -6.5, 0.32, 2.42, 2, { w: 4.2, h: 4.0, bandH: 1.3, lowC: 0x5c6874, hiC: 0xe8e2d5, stripeC: RED });
  // Exterior stone plinth & upper deck cornice trim + glowing ticket window on South front
  L.prop('lm_trim', 0, 0.32, 7.5, 0, { w: 18.24, h: 0.55, d: 11.2, c: STONE });
  L.prop('lm_trim', 0, 4.25, 5.25, 0, { w: 18.3, h: 0.34, d: 15.8, c: 0x6e4a2b, snow: true });
  L.prop('lm_ticket_window', -3.4, 0.32, 13.02, 2, { w: 1.8, h: 2.55 });
  // Matching exterior & interior windows (checked numerically: zero overlap with doors, ticket window, or stairs!)
  for (const wx of [-6.0, 5.6]) {
    L.prop('lm_window', wx, 1.45, 13.02, 2, { w: 2.2, h: 1.85, d: 0.2, style: 'rect', lit: true });
    L.prop('lm_window', wx, 1.45, 12.56, 0, { w: 2.2, h: 1.85, d: 0.16, style: 'rect', lit: true });
  }
  for (const wz of [4.1, 10.5]) {
    L.prop('lm_window', -9.02, 1.45, wz, 1, { w: 1.8, h: 1.85, d: 0.2, style: 'rect', lit: true });
    L.prop('lm_window', -8.56, 1.45, wz, 3, { w: 1.8, h: 1.85, d: 0.16, style: 'rect', lit: true });
  }
  L.prop('lm_window', 9.02, 1.45, 10.8, 3, { w: 2.0, h: 1.85, d: 0.2, style: 'rect', lit: true });
  L.prop('lm_window', 8.56, 1.45, 10.8, 1, { w: 2.0, h: 1.85, d: 0.16, style: 'rect', lit: true });
  L.prop('lm_window', 6.5, 1.45, 1.98, 0, { w: 2.6, h: 1.85, d: 0.2, style: 'shop', lit: true });
  L.prop('lm_window', 6.5, 1.45, 2.42, 2, { w: 2.6, h: 1.85, d: 0.16, style: 'shop', lit: true });
  // Warm exterior sconces flanking main portal & boarding arch
  for (const sx of [-2.2, 2.2]) L.prop('lm_lantern', sx, 2.8, 13.02, 2, { style: 'sconce' });
  for (const sx of [-4.8, 4.8]) L.prop('lm_lantern', sx, 3.0, 1.98, 0, { style: 'sconce' });

  // Machine Hall Hero Machinery: Giant Yellow Bull Wheel & Gearbox Pedestal (central cover!)
  L.thing('lm_bullwheel', 0, 0.32, 7.8, 0, [2.6, 1.9, 1.7], 'metal', { r: 2.4 });

  // Operator Cabin (NE inside hall: x in [4.4, 8.6], z in [2.4, 6.2])
  L.box(4.4, 0.32, 2.4, 4.65, 1.35, 6.2, 'metal', 0x3b4856); // Waist-high glazed partition sill
  L.wallX(4.4, 8.6, 6.1, 0.32, 4.35, 0.24, [[5.5, 7.3, 0.32, 2.8]], 'plaster', 0xe5dfd0);
  L.thing('lm_control_desk', 6.5, 0.32, 3.25, 0, [2.2, 1.05, 0.85], 'metal', { w: 2.2, c: 0x3b4856 });
  L.prop('lm_lantern', 6.5, 4.35, 4.3, 0, { style: 'strip', len: 1.6 });

  // Machine Hall Gear, Ski Racks, Hot-Drink Vending, Barrels, Posters & Ceiling Lights (clear of all entrances!)
  L.thing('lm_ski_rack', -7.8, 0.32, 4.0, 3, [2.4, 1.7, 0.55], 'wood', { w: 2.4 });
  L.thing('lm_ski_rack', -7.8, 0.32, 10.6, 3, [2.4, 1.7, 0.55], 'wood', { w: 2.4 });
  L.thing('lm_furniture', 7.8, 0.32, 8.4, 1, [0.9, 2.0, 1.2], 'metal', { kind: 'vending', c: RED });
  L.barrel(7.8, 0.32, 11.4, 0x3b6ea8);
  L.barrel(7.0, 0.32, 11.6, RED);
  L.crate(-5.6, 0.32, 11.2, 1.0);
  L.prop('lm_poster', -5.6, 1.5, 2.44, 2, { w: 1.1, h: 1.45, c: RED, c2: 0xffd166, v: 0 });
  L.prop('lm_poster', 3.4, 1.5, 12.54, 0, { w: 1.1, h: 1.45, c: 0x26547c, c2: 0xffe49e, v: 2 });
  L.prop('lm_notice_board', -3.1, 1.45, 12.54, 0, { w: 1.4, h: 1.0, c: 0x5c3c24 });
  for (const [lx, lz] of [[-4.5, 7.4], [0, 4.4], [0, 10.8], [4.5, 9.6]]) {
    L.prop('lm_lantern', lx, 4.35, lz, 0, { style: 'strip', len: 1.8 });
  }

  // Boarding Platform Front Columns, Queue Gates, Ski Rack & Under-Canopy Lights
  for (const sx of [-8.5, 8.5]) L.box(sx - 0.3, 0.32, -2.3, sx + 0.3, 4.35, -1.7, 'metal', RED);
  L.box(-7.2, 0.32, -1.2, -4.4, 1.25, -1.02, 'wood', 0x7a5230);
  L.box(4.4, 0.32, -1.2, 7.2, 1.25, -1.02, 'wood', 0x7a5230);
  L.bench(-6.4, 0.32, 0.8, 2);
  L.thing('lm_ski_rack', 6.4, 0.32, 0.8, 0, [2.4, 1.7, 0.55], 'wood', { w: 2.4 });
  L.prop('lm_lantern', 0, 4.35, 0.0, 0, { style: 'strip', len: 2.4 });

  // Upper Observation Deck Slab (y = 4.35..4.6, covers entire machine hall & boarding platform!)
  L.box(-9.0, 4.35, -2.5, 9.0, 4.6, 13.0, 'wood', DECK, { top: ['wood', 0xc29864] });
  // East Exterior Steel Staircase climbing from y = 0.32 -> 4.6 + underside soffit
  L.ramp(9.0, 0.32, 1.0, 11.0, 4.6, 9.0, 'z-', 'metal', 0x7a838d, { steps: true });
  L.prop('lm_ramp_underside', 10.0, 0.32, 5.0, 0, { w: 2.0, l: 8.0, h: 4.28, mat: 'metal', c: 0x4f5a66, elevated: false });
  L.box(9.0, 4.35, -1.4, 11.0, 4.6, 1.0, 'metal', 0x7a838d);
  // Upper Deck Perimeter Railings (leaving East stair entry z in [-1.4, 1.0] wide open!)
  L.box(-9.0, 4.6, -2.5, 9.0, 5.65, -2.32, 'wood', 0x5c3c24, SNOW_TOP);
  L.box(-9.0, 4.6, 12.82, 9.0, 5.65, 13.0, 'wood', 0x5c3c24, SNOW_TOP);
  L.box(-9.0, 4.6, -2.32, -8.82, 5.65, 12.82, 'wood', 0x5c3c24, SNOW_TOP);
  L.box(8.82, 4.6, 1.0, 9.0, 5.65, 12.82, 'wood', 0x5c3c24, SNOW_TOP);
  L.box(8.82, 4.6, -2.32, 9.0, 5.65, -1.4, 'wood', 0x5c3c24, SNOW_TOP);
  // Upper Deck Panorama Pavilion Columns, Snow Roof, Plank Underside & Icicles
  for (const sx of [-8.6, 8.6]) for (const sz of [-2.1, 5.2, 12.6]) L.box(sx - 0.22, 4.6, sz - 0.22, sx + 0.22, 7.8, sz + 0.22, 'metal', RED);
  L.ramp(-9.4, 7.8, -2.9, 0, 10.4, 13.4, 'x+', 'roof', 0x4b5563, { side: ['wood', WOOD] });
  L.ramp(0, 7.8, -2.9, 9.4, 10.4, 13.4, 'x-', 'roof', 0x4b5563, { side: ['wood', WOOD] });
  L.prop('lm_roof_underside', 0, 7.74, 5.25, 0, { w: 18.2, l: 15.8, h: 2.54, ridge: 'z', c: 0x543824, gableC: 0x8f6038, beamC: 0x3b2618, trusses: 5 });
  L.prop('lm_icicle_row', -9.35, 7.78, 5.25, 1, { w: 15.6, n: 18 });
  L.prop('lm_icicle_row', 9.35, 7.78, 5.25, 3, { w: 15.6, n: 18 });
  for (const lz of [1.3, 5.25, 9.2]) L.prop('lm_lantern', 0, 7.74, lz, 0, { style: 'pendant', drop: 0.9 });
  // Upper Deck Refreshment Bar Booth (solid back wall so sign & shelves never float!), Tables, Planters & Benches
  L.box(-3.1, 4.6, 12.55, 3.1, 7.8, 12.82, 'wood', 0x6e4a2b);
  L.prop('lm_shopfront_in', 0, 4.6, 12.53, 0, { w: 5.4, h: 2.45, c: 0x6e4a2b, theme: 'food' });
  L.thing('lm_furniture', 0, 4.6, 11.2, 0, [4.2, 1.08, 0.95], 'wood', { kind: 'bar', c: 0x6e4a2b, w: 4.1 });
  L.thing('lm_furniture', -5.6, 4.6, 8.2, 0, [1.5, 0.78, 1.5], 'wood', { kind: 'cafe_table', c: 0xb5834a });
  L.thing('lm_furniture', 5.6, 4.6, 8.2, 0, [1.5, 0.78, 1.5], 'wood', { kind: 'cafe_table', c: 0xb5834a });
  L.thing('lm_planter', -7.6, 4.6, -1.2, 0, [1.2, 0.8, 1.2], 'stone', { w: 1.2, d: 1.2 });
  L.thing('lm_planter', 7.6, 4.6, 11.6, 0, [1.2, 0.8, 1.2], 'stone', { w: 1.2, d: 1.2 });
  L.bench(-6.2, 4.6, 2.4, 0);
  L.bench(6.2, 4.6, 2.4, 0);

  // Two Tall Alpine Steel Lift Pylons, Continuous Haul Cables & 6 Hanging Chairs!
  L.prop('lm_lift_pylon', 0, 0, -6.5, 0, { h: 8.4, w: 4.8 });
  L.solid(-0.8, 0, -7.3, 0.8, 1.15, -5.7, 'stone');
  L.cyl(0, -6.5, 1.15, 8.4, 0.42, 'metal');
  L.prop('lm_lift_pylon', 0, 0, -15.5, 0, { h: 10.6, w: 4.8 });
  L.solid(-0.8, 0, -16.3, 0.8, 1.15, -14.7, 'stone');
  L.cyl(0, -15.5, 1.15, 10.6, 0.42, 'metal');
  for (const cx of [-2.4, 2.4]) {
    L.prop('lm_lift_cable', cx, 3.67, 7.8, 0, { dx: 0, dy: 0.18, dz: -10.0, sag: 0.04 });
    L.prop('lm_lift_cable', cx, 3.85, -2.2, 0, { dx: 0, dy: 3.75, dz: -4.3, sag: 0.08 });
    L.prop('lm_lift_cable', cx, 7.6, -6.5, 0, { dx: 0, dy: 2.2, dz: -9.0, sag: 0.25 });
    const dir = cx < 0 ? 0 : 2;
    L.prop('lm_chair', cx, 5.645, -4.35, dir, { c: cx < 0 ? RED : 0x26547c });
    L.prop('lm_chair', cx, 8.45, -11.0, dir, { c: cx < 0 ? 0xe8b228 : RED });
    L.prop('lm_chair', cx, 9.062, -13.25, dir, { c: cx < 0 ? 0x26547c : 0xe8b228 });
  }
  L.lamp(-7.2, 0, 15.2, 2);
  L.lamp(7.2, 0, 15.2, 2);

  // Original Czech alpine signs (all solidly mounted on walls/gable/beams, zero overlap!)
  L.sign(0, 8.4, 13.46, 2, 7.4, 0.96, 'LANOVKA NA SNĚŽNÝ KVÁK', '#c8372d', '#ffffff');
  L.sign(0, 4.0, -2.56, 0, 7.6, 0.72, 'NÁSTUP – LYŽE DOLŮ, ZOBÁK NAHORU', '#1d3557', '#ffd166');
  L.sign(0, 3.8, 13.06, 2, 5.8, 0.65, 'POKLADNA – SKIPAS ZA PŮL KACHNY', '#24465c', '#ffe49e');
  L.sign(0, 7.25, 12.5, 0, 5.0, 0.6, 'VRCHOLOVÝ ČAJ – 90 % RUMU', '#5a2a18', '#ffe49e');
  L.sign(-6.4, 3.65, 2.46, 2, 4.0, 0.54, 'POZOR KOLO – NEKRMTE KLADKY', '#f0b92e', '#1c1d20');
}

// ---------------------------------------------------------------------------
// 7. MOUNTAINS — Alpine Mountain Hut (w: 24, d: 22, h: 11.5)
// ---------------------------------------------------------------------------
function buildHut(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const LOG = 0x8f5f36, DARK = 0x5c3c24, STONE = 0x88847c, ROOF = 0xdbe6f2;

  // Ground wooden plank floor (visual, bright warm honey pine) & sunny south terrace deck (y = 0..0.28 <= 0.45 m)
  L.box(-7.8, 0.0, -6.6, 7.8, 0.03, 5.1, 'wood', 0xb07f4c, { noCol: true });
  L.box(-8.2, 0, 5.5, 8.2, 0.28, 9.6, 'wood', 0x9c6e42);
  L.ramp(-2.2, 0, 9.6, 2.2, 0.28, 10.4, 'z-', 'wood', 0x8a5e38);
  // Terrace railings leaving central 4.4 m approach open
  L.box(-8.2, 0.28, 9.42, -2.2, 1.28, 9.6, 'wood', DARK, SNOW_TOP);
  L.box(2.2, 0.28, 9.42, 8.2, 1.28, 9.6, 'wood', DARK, SNOW_TOP);
  L.box(-8.2, 0.28, 5.5, -8.02, 1.28, 9.42, 'wood', DARK, SNOW_TOP);
  L.box(8.02, 0.28, 5.5, 8.2, 1.28, 9.42, 'wood', DARK, SNOW_TOP);

  // Ground-Floor Walls (x in [-8.2, 8.2], z in [-7.0, 5.5], y = 0..3.4, t = 0.4)
  L.wallX(-8.2, 8.2, 5.3, 0, 3.4, 0.4, [[-1.2, 1.2, 0, 2.45]], 'logs', LOG);    // South terrace entrance
  L.wallX(-8.2, 8.2, -6.8, 0, 3.4, 0.4, [[-1.2, 1.2, 0, 2.45]], 'logs', LOG);   // North back entrance
  L.box(-8.2, 0, -6.6, -7.8, 3.4, 5.1, 'logs', LOG);                             // West wall (backed by woodpile)
  L.wallZ(8.0, -6.6, 5.1, 0, 3.4, 0.4, [[2.2, 4.2, 0, 2.45]], 'logs', LOG);     // East boot-room entrance

  // 2nd-Floor Walls (y = 3.4..6.4, t = 0.4): bunk room + south upper balcony doorway
  L.wallX(-8.2, 8.2, 5.3, 3.4, 6.4, 0.4, [[-1.2, 1.2, 3.4, 5.85]], 'logs', 0x9c6b3f);
  L.box(-8.2, 3.4, -7.0, 8.2, 6.4, -6.6, 'logs', 0x9c6b3f);
  L.box(-8.2, 3.4, -6.6, -7.8, 6.4, 5.1, 'logs', 0x9c6b3f);
  L.box(7.8, 3.4, -6.6, 8.2, 6.4, 5.1, 'logs', 0x9c6b3f);

  // Bright warm honey-pine wood wainscot & light spruce log cladding on ALL tap room & bunk room walls!
  const logWall = { bandH: 1.15, lowMat: 'wood', hiMat: 'logs', lowC: 0xc4935e, hiC: 0xdcae74, stripeC: 0x8a5b32 };
  L.prop('lm_stairwell_wall', -4.5, 0, 5.08, 0, { w: 6.4, h: 3.15, ...logWall });
  L.prop('lm_stairwell_wall', 4.5, 0, 5.08, 0, { w: 6.4, h: 3.15, ...logWall });
  L.prop('lm_stairwell_wall', -4.5, 0, -6.58, 2, { w: 6.4, h: 3.15, ...logWall });
  L.prop('lm_stairwell_wall', 4.5, 0, -6.58, 2, { w: 6.4, h: 3.15, ...logWall });
  L.prop('lm_stairwell_wall', -7.78, 0, -0.75, 3, { w: 11.4, h: 3.15, ...logWall });
  L.prop('lm_stairwell_wall', 7.78, 0, -2.2, 1, { w: 8.6, h: 3.15, ...logWall });
  L.prop('lm_stairwell_wall', 0, 3.4, -6.58, 2, { w: 15.4, h: 3.0, ...logWall });
  L.prop('lm_stairwell_wall', -7.78, 3.4, -0.75, 3, { w: 11.4, h: 3.0, ...logWall });
  L.prop('lm_stairwell_wall', 7.78, 3.4, -0.75, 1, { w: 11.4, h: 3.0, ...logWall });
  // Cabin wall gear: crossed snowshoes, mountain trail map & rustic axe rack
  L.prop('lm_wall_gear', -2.6, 1.55, -6.54, 2, { kind: 'snowshoes' });
  L.prop('lm_wall_gear', 2.4, 1.45, -6.54, 2, { kind: 'map' });
  L.prop('lm_wall_gear', 7.74, 4.75, -4.6, 1, { kind: 'snowshoes' });
  L.prop('lm_wall_gear', -7.74, 1.65, 2.6, 3, { kind: 'tools' });
  // Stone foundation plinth trim & warm sconces flanking front & back doors
  L.prop('lm_trim', 0, 0, -0.75, 0, { w: 16.65, h: 0.52, d: 12.75, c: STONE });
  for (const sx of [-1.75, 1.75]) {
    L.prop('lm_lantern', sx, 2.25, 5.52, 2, { style: 'sconce' });
    L.prop('lm_lantern', sx, 2.25, -7.02, 0, { style: 'sconce' });
  }

  // Matching exterior & interior alpine windows (numerically verified: zero overlap with doors, bunks, or stairs!)
  for (const wx of [-4.6, 4.6]) {
    L.prop('lm_window', wx, 1.0, 5.52, 2, { w: 2.0, h: 1.5, d: 0.18, style: 'rect', lit: true });
    L.prop('lm_window', wx, 1.0, 5.06, 0, { w: 2.0, h: 1.5, d: 0.14, style: 'rect', lit: true });
    L.prop('lm_window', wx, 1.0, -7.02, 0, { w: 2.0, h: 1.5, d: 0.18, style: 'rect', lit: true });
    L.prop('lm_window', wx, 1.0, -6.56, 2, { w: 2.0, h: 1.5, d: 0.14, style: 'rect', lit: true });
    L.prop('lm_window', wx, 4.25, 5.52, 2, { w: 2.0, h: 1.45, d: 0.18, style: 'rect', lit: true });
    L.prop('lm_window', wx, 4.25, 5.06, 0, { w: 2.0, h: 1.45, d: 0.14, style: 'rect', lit: true });
  }
  for (const wx of [-4.6, 0, 4.6]) {
    L.prop('lm_window', wx, 4.25, -7.02, 0, { w: 1.8, h: 1.45, d: 0.18, style: 'rect', lit: wx !== 0 });
    L.prop('lm_window', wx, 4.25, -6.56, 2, { w: 1.8, h: 1.45, d: 0.14, style: 'rect', lit: wx !== 0 });
  }
  // East ground window placed strictly north of the staircase (z = -5.6, stair ends at z = -4.6!)
  L.prop('lm_window', 8.22, 1.0, -5.6, 3, { w: 1.4, h: 1.5, d: 0.18, style: 'rect', lit: true });
  L.prop('lm_window', 7.76, 1.0, -5.6, 1, { w: 1.4, h: 1.5, d: 0.14, style: 'rect', lit: true });
  // 2F side windows cleanly spaced between West bunks (z = -5.2, -1.1, 3.2)!
  for (const wz of [-2.8, 0.6]) {
    L.prop('lm_window', -8.22, 4.25, wz, 1, { w: 1.7, h: 1.45, d: 0.18, style: 'rect', lit: true });
    L.prop('lm_window', -7.76, 4.25, wz, 3, { w: 1.7, h: 1.45, d: 0.14, style: 'rect', lit: true });
    L.prop('lm_window', 8.22, 4.25, wz, 3, { w: 1.7, h: 1.45, d: 0.18, style: 'rect', lit: true });
    L.prop('lm_window', 7.76, 4.25, wz, 1, { w: 1.7, h: 1.45, d: 0.14, style: 'rect', lit: true });
  }

  // Floor 2 Timber Slab with open stair well [5.4, -4.6, 7.8, 1.6] + Wooden Staircase + Upper Balcony
  L.slab(-7.8, -6.6, 7.8, 5.1, 3.15, 3.4, [5.4, -4.6, 7.8, 1.6], 'wood', 0x7d5432);
  L.ramp(5.6, 0, -4.6, 7.6, 3.4, 1.6, 'z-', 'wood', 0x8a5e38, { steps: true });
  L.prop('lm_ramp_underside', 6.6, 0, -1.5, 0, { w: 2.0, l: 6.2, h: 3.4, mat: 'wood', c: 0x5c3c24, elevated: false });
  L.box(5.32, 3.4, -4.6, 5.5, 4.4, 1.6, 'wood', DARK); // F2 stair-hole safety rail
  // Upper South Gable Balcony (covered by the deep overhanging chalet roof!)
  L.box(-6.4, 3.15, 5.5, 6.4, 3.4, 7.8, 'wood', 0x7d5432);
  L.box(-6.4, 3.4, 7.62, 6.4, 4.42, 7.8, 'wood', DARK, SNOW_TOP);
  L.box(-6.4, 3.4, 5.5, -6.22, 4.42, 7.62, 'wood', DARK, SNOW_TOP);
  L.box(6.22, 3.4, 5.5, 6.4, 4.42, 7.62, 'wood', DARK, SNOW_TOP);

  // Steep Snow-Laden Overhanging Chalet Roof (z = -7.6..8.2) + Full Plank Underside + Trusses + Icicles!
  L.ramp(-9.0, 6.4, -7.6, 0, 10.2, 8.2, 'x+', 'roof', ROOF, { side: ['logs', LOG] });
  L.ramp(0, 6.4, -7.6, 9.0, 10.2, 8.2, 'x-', 'roof', ROOF, { side: ['logs', LOG] });
  L.prop('lm_roof_underside', 0, 6.34, 0.3, 0, { w: 17.4, l: 15.6, h: 3.74, ridge: 'z', c: 0x4a301e, gableC: 0x9c6b3f, beamC: 0x3b2618, trusses: 5 });
  L.prop('lm_icicle_row', -8.95, 6.36, 0.3, 1, { w: 15.4, n: 18 });
  L.prop('lm_icicle_row', 8.95, 6.36, 0.3, 3, { w: 15.4, n: 18 });
  // Brick chimney stack rising from tiled stove through 2nd floor & snow roof to y = 11.4
  L.box(-3.2, 3.4, -2.3, -2.4, 11.4, -1.5, 'brick', 0xa85842, SNOW_TOP);

  // Ground Floor Tap Room (*Výčep*): Tiled Stove, Tap Bar, Back-Bar, Beer Barrels, Tables, Antlers & Chandelier!
  L.thing('lm_tiled_stove', -2.8, 0, -1.9, 2, [1.55, 2.5, 1.45], 'stone', { c: 0x2f6b4b, flueH: 3.2 });
  L.prop('lm_shopfront_in', -7.76, 0, -1.4, 3, { w: 4.8, h: 2.55, c: 0x6e4a2b, theme: 'food' });
  L.thing('lm_furniture', -6.3, 0, -1.4, 3, [4.6, 1.08, 0.95], 'wood', { kind: 'bar', c: 0x6e4a2b, w: 4.5 });
  L.barrel(-7.1, 0, 2.4, 0x7a4a2a);
  L.barrel(-7.1, 0, 3.3, 0x6b3e24);
  L.thing('lm_furniture', -3.6, 0, 2.2, 0, [1.5, 0.78, 1.5], 'wood', { kind: 'cafe_table', c: 0xa87747 });
  L.thing('lm_furniture', 2.4, 0, 2.2, 0, [1.5, 0.78, 1.5], 'wood', { kind: 'cafe_table', c: 0xa87747 });
  L.thing('lm_furniture', 2.4, 0, -3.0, 0, [1.5, 0.78, 1.5], 'wood', { kind: 'cafe_table', c: 0xa87747 });
  L.thing('lm_ski_rack', 3.4, 0, -5.9, 2, [2.2, 1.7, 0.55], 'wood', { w: 2.2 });
  L.prop('lm_antlers', -2.6, 1.9, 5.04, 0, {});
  L.prop('lm_painting', 2.6, 1.45, 5.04, 0, { w: 1.3, h: 1.05, c: 0x3b5870, theme: 'landscape' });
  L.prop('lm_chandelier', -0.4, 3.15, -0.4, 0, { r: 0.95, drop: 0.75 });
  L.prop('lm_lantern', 3.4, 3.15, 2.2, 0, { style: 'pendant', drop: 0.5 });
  // Extra warm interior wall sconces brightening the ground tap room (clear of windows & doors!)
  L.prop('lm_lantern', -1.85, 2.2, 5.04, 0, { style: 'sconce' });
  L.prop('lm_lantern', 1.85, 2.2, 5.04, 0, { style: 'sconce' });
  L.prop('lm_lantern', -1.85, 2.2, -6.54, 2, { style: 'sconce' });
  L.prop('lm_lantern', 1.85, 2.2, -6.54, 2, { style: 'sconce' });
  L.prop('lm_lantern', -7.72, 2.2, 3.4, 3, { style: 'sconce' });

  // 2nd Floor Bunk Room (*Noclehárna*): 4 Bunk Beds (clear of all windows!), Reading Desk, Bookshelf & Truss Lamps!
  L.thing('lm_bunk_bed', -6.2, 3.4, -5.2, 2, [2.0, 2.05, 1.0], 'wood', { c: 0x9c2c28 });
  L.thing('lm_bunk_bed', -6.2, 3.4, -1.1, 2, [2.0, 2.05, 1.0], 'wood', { c: 0x2f6b4b });
  L.thing('lm_bunk_bed', -6.2, 3.4, 3.2, 2, [2.0, 2.05, 1.0], 'wood', { c: 0x9c2c28 });
  L.thing('lm_bunk_bed', 2.8, 3.4, -1.2, 1, [2.0, 2.05, 1.0], 'wood', { c: 0x2f5a8a });
  L.thing('lm_furniture', 2.8, 3.4, 3.2, 0, [2.1, 0.95, 0.8], 'wood', { kind: 'desk', c: 0x7a5230 });
  L.thing('lm_bookshelf', -3.0, 3.4, 4.65, 0, [2.0, 2.1, 0.48], 'wood', { w: 2.0, h: 2.1 });
  L.prop('lm_poster', -2.2, 4.4, -6.54, 2, { w: 1.15, h: 1.45, c: 0x26547c, c2: 0xffd166, v: 0 });
  L.prop('lm_notice_board', 2.2, 4.5, -6.54, 2, { w: 1.4, h: 1.0, c: 0x5c3c24 });
  L.prop('lm_lantern', -1.2, 6.34, -2.8, 0, { style: 'pendant', drop: 1.0 });
  L.prop('lm_lantern', -1.2, 6.34, 2.2, 0, { style: 'pendant', drop: 1.0 });
  L.prop('lm_lantern', 0, 6.34, 6.6, 0, { style: 'pendant', drop: 0.9 });

  // Exterior Terrace Tables, Planters, Covered Firewood Pile, Ski Rack & Lamps
  L.thing('table', -5.0, 0.28, 7.6, 0, [1.9, 0.78, 1.6], 'wood', { c: 0xa87747 });
  L.thing('table', 5.0, 0.28, 7.6, 0, [1.9, 0.78, 1.6], 'wood', { c: 0xa87747 });
  L.thing('lm_planter', -7.2, 0.28, 8.6, 0, [1.2, 0.8, 1.2], 'stone', { w: 1.2, d: 1.2 });
  L.thing('lm_planter', 7.2, 0.28, 8.6, 0, [1.2, 0.8, 1.2], 'stone', { w: 1.2, d: 1.2 });
  L.thing('lm_woodpile', -9.6, 0, -0.8, 0, [2.1, 1.85, 6.8], 'wood', { w: 2.1, h: 1.75, d: 6.8 });
  L.thing('lm_ski_rack', 8.75, 0, -0.4, 3, [2.2, 1.7, 0.55], 'wood', { w: 2.2 });
  L.lamp(-9.4, 0, 9.2, 2);
  L.lamp(9.4, 0, 9.2, 2);

  // Original Czech mountain-hut signs (zero overlap!)
  L.sign(0, 7.45, 8.26, 2, 7.4, 0.95, 'CHATA U ZMRZLÉ KACHNY', '#4a2818', '#ffe49e');
  L.sign(0, 2.95, 5.56, 2, 5.2, 0.55, 'SVAŘÁK – ROZMRAZÍ I MEDVĚDA', '#7c1f1f', '#fff4d8');
  L.sign(-7.7, 2.86, -1.4, 3, 4.0, 0.44, 'NA DLUH JEN SNĚHULÁKŮM', '#243d2c', '#ffe8a3');
  L.sign(0, 6.12, 5.02, 0, 4.6, 0.46, 'NOCLEHÁRNA – CHRÁPÁNÍ POVOLENO', '#2b3a4a', '#fff4d8');
}

// ---------------------------------------------------------------------------
// 8. MOUNTAINS — Alpine Observatory with Dome & Telescope (w: 24, d: 24, h: 17.5)
// ---------------------------------------------------------------------------
function buildObservatory(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const STONE = 0x8d8982, CREAM = 0xebe3d2, NAVY = 0x24344a, IRON = 0x3b444e;

  // Tiled octagonal ground floor (visual)
  L.box(-5.9, 0.0, -5.9, 5.9, 0.03, 5.9, 'stone', 0xaca69c, { noCol: true });

  // Round-Looking Octagonal Rotunda Cardinal Walls (|x|, |z| = 6.4, width 6.8 m, t = 0.45)
  // Ground Floor (y = 0..4.0)
  L.wallX(-3.4, 3.4, 6.175, 0, 4.0, 0.45, [[-1.4, 1.4, 0, 2.8]], 'stone', STONE);   // South main door
  L.wallX(-3.4, 3.4, -6.175, 0, 4.0, 0.45, [[-1.4, 1.4, 0, 2.8]], 'stone', STONE);  // North rear door
  L.box(-6.4, 0, -3.4, -5.95, 4.0, 3.4, 'stone', STONE);
  L.box(5.95, 0, -3.4, 6.4, 4.0, 3.4, 'stone', STONE);
  // Upper Drum (y = 4.0..8.0) with South & West doors onto 360° Outer Balcony!
  L.wallX(-3.4, 3.4, 6.175, 4.0, 8.0, 0.45, [[-1.2, 1.2, 4.0, 6.6]], 'plaster', CREAM);
  L.wallZ(-6.175, -3.4, 3.4, 4.0, 8.0, 0.45, [[-1.2, 1.2, 4.0, 6.6]], 'plaster', CREAM);
  L.box(-3.4, 4.0, -6.4, 3.4, 8.0, -5.95, 'plaster', CREAM);
  L.box(5.95, 4.0, -3.4, 6.4, 8.0, 3.4, 'plaster', CREAM);

  // 4 Diagonal Chamfer Walls (stone lower, cream upper, navy/cream interior + 8 matching arched windows + stone cornice ring!)
  L.prop('lm_oct_drum', 0, 0, 0, 0, { stone: STONE, cream: CREAM, navy: NAVY });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    for (const [cx, cz] of [[5.65, 4.15], [4.9, 4.9], [4.15, 5.65]]) {
      L.solid(sx * cx - 0.55, 0, sz * cz - 0.55, sx * cx + 0.55, 8.0, sz * cz + 0.55, 'stone');
    }
  }

  // Clean dark-navy & cream interior wall linings on cardinal walls + matching cardinal arched windows!
  L.prop('lm_stairwell_wall', -5.93, 0, 0, 3, { w: 6.7, h: 3.75, bandH: 1.25, lowC: NAVY, hiC: 0xebe4d4, stripeC: 0xd8a840 });
  L.prop('lm_stairwell_wall', 5.93, 0, 0, 1, { w: 6.7, h: 3.75, bandH: 1.25, lowC: NAVY, hiC: 0xebe4d4, stripeC: 0xd8a840 });
  L.prop('lm_stairwell_wall', 0, 4.0, -5.93, 2, { w: 6.7, h: 3.9, bandH: 1.2, lowC: NAVY, hiC: 0xe6decb, stripeC: 0xd8a840 });
  L.prop('lm_stairwell_wall', 5.93, 4.0, 0, 1, { w: 6.7, h: 3.9, bandH: 1.2, lowC: NAVY, hiC: 0xe6decb, stripeC: 0xd8a840 });
  for (const wz of [-1.8, 1.8]) {
    L.prop('lm_window', -6.42, 1.1, wz, 1, { w: 1.5, h: 1.8, d: 0.18, style: 'arch', lit: true });
    L.prop('lm_window', -5.91, 1.1, wz, 3, { w: 1.5, h: 1.8, d: 0.14, style: 'arch', lit: true });
    L.prop('lm_window', 6.42, 4.9, wz, 3, { w: 1.5, h: 1.8, d: 0.18, style: 'arch', lit: true });
    L.prop('lm_window', 5.91, 4.9, wz, 1, { w: 1.5, h: 1.8, d: 0.14, style: 'arch', lit: true });
  }
  for (const wx of [-1.8, 1.8]) {
    L.prop('lm_window', wx, 4.9, -6.42, 0, { w: 1.5, h: 1.8, d: 0.18, style: 'arch', lit: true });
    L.prop('lm_window', wx, 4.9, -5.91, 2, { w: 1.5, h: 1.8, d: 0.14, style: 'arch', lit: true });
  }
  // Warm sconces flanking Ground South & North portals
  for (const sx of [-1.95, 1.95]) {
    L.prop('lm_lantern', sx, 2.35, 6.42, 2, { style: 'sconce' });
    L.prop('lm_lantern', sx, 2.35, -6.42, 0, { style: 'sconce' });
  }

  // Central Telescope Pier + Giant Refracting Telescope + 16-Ribbed Double-Sided Dome (r = 7.55 -> 100% covers octagon!)
  L.prop('lm_trim', 0, 0, 0, 0, { w: 2.6, h: 6.2, d: 2.6, c: 0xa49f96, pillar: true });
  L.cyl(0, 0, 0, 6.2, 1.32, 'stone');
  L.prop('lm_telescope', 0, 6.2, 0, 0, {});
  L.prop('lm_dome', 0, 8.0, 0, 0, { r: 7.55, h: 7.55, c: 0x8ea4b5 });

  // Inner Staircase (East side: x in [3.65, 5.45], z in [-3.0, 3.2], y = 0 -> 4.0) + 2nd-Floor Gallery Slab
  L.ramp(3.65, 0, -3.0, 5.45, 4.0, 3.2, 'z-', 'wood', 0x7a5230, { steps: true });
  L.prop('lm_ramp_underside', 4.55, 0, 0.1, 0, { w: 1.8, l: 6.2, h: 4.0, mat: 'wood', c: 0x543620, elevated: false });
  L.slab(-5.95, -5.95, 5.95, 5.95, 3.75, 4.0, [3.6, -3.0, 5.95, 3.2], 'wood', 0x7a5230);
  L.box(3.46, 4.0, -3.0, 3.62, 5.02, 3.2, 'metal', IRON); // gallery stair-hole rail

  // Accessible 360° Outer Viewing Balcony (y = 3.75..4.0, wraps outside octagon to +-9.2; corner wedges sealed in lm_oct_drum)
  L.box(-9.2, 3.75, -9.2, 9.2, 4.0, -6.4, 'stone', 0xb2ada4, SNOW_TOP);
  L.box(-9.2, 3.75, 6.4, 9.2, 4.0, 9.2, 'stone', 0xb2ada4, SNOW_TOP);
  L.box(-9.2, 3.75, -6.4, -6.4, 4.0, 6.4, 'stone', 0xb2ada4, SNOW_TOP);
  L.box(6.4, 3.75, -6.4, 9.2, 4.0, 6.4, 'stone', 0xb2ada4, SNOW_TOP);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) L.solid(sx > 0 ? 5.2 : -6.4, 3.75, sz > 0 ? 5.2 : -6.4, sx > 0 ? 6.4 : -5.2, 4.0, sz > 0 ? 6.4 : -5.2, 'stone');
  for (const sx of [-8.8, 8.8]) for (const sz of [-8.8, 8.8]) L.cyl(sx, sz, 0, 3.75, 0.24, 'stone');
  L.box(-9.2, 4.0, -9.2, 9.2, 5.02, -9.02, 'metal', IRON, SNOW_TOP);
  L.box(-9.2, 4.0, 9.02, 9.2, 5.02, 9.2, 'metal', IRON, SNOW_TOP);
  L.box(-9.2, 4.0, -9.02, -9.02, 5.02, 9.02, 'metal', IRON, SNOW_TOP);
  L.box(9.02, 4.0, -9.02, 9.2, 5.02, 9.02, 'metal', IRON, SNOW_TOP);
  L.prop('lm_icicle_row', 0, 3.75, 9.15, 2, { w: 17.6, n: 18 });
  L.prop('lm_icicle_row', 0, 3.75, -9.15, 0, { w: 17.6, n: 18 });

  // Ground Floor Astronomical Library & Exhibit Furniture (purposeful rooms, wide clear aisles!)
  L.thing('lm_bookshelf', -5.5, 0, 0, 3, [1.6, 2.3, 0.48], 'wood', { w: 1.6, h: 2.3 });
  L.thing('lm_furniture', -2.6, 0, -3.4, 2, [2.1, 0.95, 0.8], 'wood', { kind: 'desk', c: 0x6e4a2b });
  L.thing('lm_orrery', -3.0, 0, 2.2, 0, [1.15, 1.8, 1.15], 'wood', {});
  L.thing('lm_furniture', 2.2, 0, -4.6, 2, [1.5, 0.78, 1.5], 'wood', { kind: 'cafe_table', c: 0x8a5e38 });
  L.prop('lm_radiator', -2.4, 0, 5.88, 0, { w: 1.4, h: 0.75 });
  for (const [lx, lz] of [[-2.8, -2.2], [-2.8, 2.2], [2.0, -2.2], [2.0, 2.2]]) {
    L.prop('lm_lantern', lx, 3.75, lz, 0, { style: 'pendant', drop: 0.55 });
  }

  // 2nd Floor Telescope Control Gallery Furniture + Outer Balcony Benches & Sconces
  L.thing('lm_control_desk', 0, 4.0, 3.2, 0, [2.4, 1.05, 0.85], 'metal', { w: 2.4, c: NAVY });
  L.thing('lm_bookshelf', 0, 4.0, -5.55, 2, [1.7, 2.3, 0.48], 'wood', { w: 1.7, h: 2.3 });
  L.thing('lm_furniture', -3.0, 4.0, 3.0, 0, [1.5, 0.78, 1.5], 'wood', { kind: 'cafe_table', c: 0x8a5e38 });
  L.prop('lm_poster', 5.88, 4.6, 0, 1, { w: 1.0, h: 1.25, c: NAVY, c2: 0xffd166, v: 0 });
  L.prop('lm_lantern', -5.88, 6.2, -2.0, 3, { style: 'sconce' });
  L.prop('lm_lantern', -5.88, 6.2, 2.0, 3, { style: 'sconce' });
  L.prop('lm_lantern', 5.88, 6.45, 0, 1, { style: 'sconce' });
  L.bench(0, 4.0, -8.1, 0);
  L.bench(8.1, 4.0, 0, 3);
  L.thing('lm_planter', -7.8, 4.0, 7.8, 0, [1.2, 0.8, 1.2], 'stone', { w: 1.2, d: 1.2 });
  L.thing('lm_planter', 7.8, 4.0, 7.8, 0, [1.2, 0.8, 1.2], 'stone', { w: 1.2, d: 1.2 });
  L.lamp(-10.2, 0, 9.6, 2);
  L.lamp(10.2, 0, 9.6, 2);

  // Original Czech observatory signs (all strictly inside [-3.4, 3.4] cardinal walls!)
  L.sign(0, 3.35, 6.46, 2, 5.6, 0.65, 'HVĚZDÁRNA KVAKOVA VYHLÍDKA', '#1d2d44', '#ffd166');
  L.sign(0, 7.25, 6.46, 2, 5.4, 0.58, 'POZOROVATELNA – NEKRMTE MARŤANY', '#24465c', '#fff4d8');
  L.sign(0, 6.85, -5.9, 2, 4.8, 0.54, 'TELESKOP – LOVCE VIDÍ AŽ NA MĚSÍC', '#162238', '#8be0ff');
}

// ---------------------------------------------------------------------------
// 9. MOUNTAINS — Alpine Sawmill with Loft & Waterwheel (w: 32, d: 24, h: 13)
// ---------------------------------------------------------------------------
function buildSawmill(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const WOOD = 0x8c5e36, DARK = 0x5c3c24, ROOF = 0xdbe6f2, BRICK = 0xa85842;

  // Heavy plank sawmill floor (visual)
  L.box(-11.2, 0.0, -7.2, 11.2, 0.03, 6.2, 'wood', 0x734e2e, { noCol: true });

  // Open-Sided Timber Sawmill Hall (x in [-11.5, 11.5], z in [-7.5, 6.5], y = 0..7.4)
  L.box(-11.5, 0, -7.5, 11.5, 7.4, -7.1, 'wood', WOOD); // North back timber wall
  L.wallZ(-11.3, -7.1, 6.1, 0, 7.4, 0.4, [[1.8, 4.0, 0, 2.7]], 'wood', WOOD); // West wall + service door
  // South open hall front: 4 heavy timber columns + top lintel beam + low SW cover half-wall
  for (const px of [-11.25, -3.6, 3.6, 11.25]) L.box(px - 0.25, 0, 6.05, px + 0.25, 7.4, 6.5, 'wood', DARK);
  L.box(-11.5, 5.6, 6.05, 11.5, 7.4, 6.5, 'wood', WOOD);
  L.box(-11.0, 0, 6.1, -3.85, 1.18, 6.45, 'wood', 0x7a5230, SNOW_TOP);
  // East open log-infeed end: boiler/waterwheel back wall (z = -7.1..-3.2) + SE post + top beam
  L.box(11.1, 0, -7.1, 11.5, 7.4, -3.2, 'wood', WOOD);
  L.box(11.1, 0, 2.2, 11.5, 7.4, 2.65, 'wood', DARK);
  L.box(11.1, 5.6, -3.2, 11.5, 7.4, 6.1, 'wood', WOOD);

  // Warm dark-timber & horizontal plank/log cladding on ALL sawmill interior walls + wall tools & maps!
  const millWall = { bandH: 1.15, lowMat: 'wood', hiMat: 'logs', lowC: 0x624024, hiC: 0x9c6e42, stripeC: 0x452d1a };
  L.prop('lm_stairwell_wall', 0, 0, -7.08, 2, { w: 22.0, h: 3.5, ...millWall });
  L.prop('lm_stairwell_wall', -11.08, 0, -2.6, 3, { w: 8.6, h: 3.5, ...millWall });
  L.prop('lm_stairwell_wall', -11.08, 3.8, -0.5, 3, { w: 12.6, h: 3.5, ...millWall });
  L.prop('lm_stairwell_wall', 11.08, 0, -5.15, 1, { w: 3.8, h: 3.5, ...millWall });
  L.prop('lm_wall_gear', 11.04, 1.55, -5.2, 1, { kind: 'saw' });
  L.prop('lm_wall_gear', -3.6, 1.55, -7.04, 2, { kind: 'tools' });
  L.prop('lm_wall_gear', -11.04, 1.55, -0.6, 3, { kind: 'map' });
  L.prop('lm_trim', 0, 0, -0.5, 0, { w: 23.25, h: 0.45, d: 14.25, c: 0x7e838c });
  for (const wx of [-7.0, 7.0]) {
    L.prop('lm_window', wx, 1.5, -7.52, 0, { w: 2.2, h: 1.65, d: 0.18, style: 'rect', lit: true });
    L.prop('lm_window', wx, 1.5, -7.06, 2, { w: 2.2, h: 1.65, d: 0.14, style: 'rect', lit: true });
  }
  for (const wx of [-7.0, 0, 7.0]) {
    L.prop('lm_window', wx, 4.7, -7.52, 0, { w: 2.2, h: 1.65, d: 0.18, style: 'rect', lit: true });
    L.prop('lm_window', wx, 4.7, -7.06, 2, { w: 2.2, h: 1.65, d: 0.14, style: 'rect', lit: true });
  }
  L.prop('lm_window', -11.52, 1.5, -3.8, 1, { w: 2.0, h: 1.65, d: 0.18, style: 'rect', lit: true });
  L.prop('lm_window', -11.06, 1.5, -3.8, 3, { w: 2.0, h: 1.65, d: 0.14, style: 'rect', lit: true });
  L.prop('lm_window', -11.52, 4.7, -3.8, 1, { w: 2.0, h: 1.65, d: 0.18, style: 'rect', lit: true });
  L.prop('lm_window', -11.06, 4.7, -3.8, 3, { w: 2.0, h: 1.65, d: 0.14, style: 'rect', lit: true });
  L.prop('lm_window', -11.52, 4.7, 2.4, 1, { w: 2.0, h: 1.65, d: 0.18, style: 'rect', lit: true });
  L.prop('lm_window', -11.06, 4.7, 2.4, 3, { w: 2.0, h: 1.65, d: 0.14, style: 'rect', lit: true });
  // Exterior sconces on main open bay columns & West service door
  for (const sx of [-3.6, 3.6]) L.prop('lm_lantern', sx, 3.6, 6.52, 2, { style: 'sconce' });
  L.prop('lm_lantern', -11.52, 2.5, 4.4, 1, { style: 'sconce' });

  // Snow-Laden Gabled Sawmill Roof (ridge along X at z = -0.5) + Full Plank Underside + Trusses + Icicles!
  L.ramp(-12.2, 7.4, -8.2, 12.2, 11.2, -0.5, 'z+', 'roof', ROOF, { side: ['wood', WOOD] });
  L.ramp(-12.2, 7.4, -0.5, 12.2, 11.2, 7.2, 'z-', 'roof', ROOF, { side: ['wood', WOOD] });
  L.prop('lm_roof_underside', 0, 7.34, -0.5, 0, { w: 23.8, l: 14.8, h: 3.74, ridge: 'x', c: 0x4b3220, gableC: 0x8c5e36, beamC: 0x3b2618, trusses: 5 });
  L.prop('lm_icicle_row', 0, 7.38, -8.15, 0, { w: 23.6, n: 22 });
  L.prop('lm_icicle_row', 0, 7.38, 7.15, 2, { w: 23.6, n: 22 });
  // Hanging industrial lamps attached directly to the 4 interior roof trusses (x = -7.14, -2.38, 2.38, 7.14)!
  for (const lx of [-7.14, -2.38, 2.38, 7.14]) L.prop('lm_lantern', lx, 7.34, -0.5, 0, { style: 'pendant', drop: 1.2 });

  // Upper Timber Loft (x in [-11.1, -2.5], z in [-7.1, 6.1], y = 3.55..3.8) + North Wall Staircase
  L.box(-11.1, 3.55, -7.1, -2.5, 3.8, 6.1, 'wood', 0x7d5432);
  L.ramp(-2.5, 0, -7.1, 4.5, 3.8, -5.1, 'x-', 'wood', 0x8a5e38, { steps: true });
  L.prop('lm_ramp_underside', 1.0, 0, -6.1, 1, { w: 2.0, l: 7.0, h: 3.8, mat: 'wood', c: 0x5c3c24, elevated: false });
  L.box(-2.68, 3.8, -5.1, -2.5, 4.85, 6.1, 'wood', DARK); // East loft overlook railing
  L.box(-11.1, 3.8, 5.92, -2.5, 4.85, 6.1, 'wood', DARK); // South loft railing
  // Upper Loft Foreman's Quarters: desk, bookshelf, bedroll, break table, supply crates, tools & wall decor!
  L.thing('lm_furniture', -9.4, 3.8, -0.4, 3, [2.1, 0.95, 0.85], 'wood', { kind: 'desk', c: 0x6e4a2b });
  L.thing('lm_bookshelf', -9.6, 3.8, -6.75, 2, [1.8, 2.2, 0.48], 'wood', { w: 1.8, h: 2.2 });
  L.thing('lm_bedroll', -7.2, 3.8, -5.6, 2, [1.9, 0.36, 0.9], 'cloth', { c: 0x8f2d24 });
  L.thing('lm_furniture', -8.2, 3.8, 1.9, 0, [1.5, 0.78, 1.5], 'wood', { kind: 'cafe_table', c: 0xa87747 });
  L.thing('lm_log_stack', -6.6, 3.8, 4.4, 0, [3.2, 1.1, 1.3], 'wood', { w: 3.2, h: 1.1, d: 1.3 });
  L.crate(-9.8, 3.8, -4.4, 1.0);
  L.crate(-9.8, 3.8, -3.2, 0.85);
  L.crate(-3.6, 3.8, 4.5, 0.95);
  L.crate(-3.6, 3.8, 2.6, 0.85);
  L.prop('lm_notice_board', -11.04, 4.9, -0.4, 3, { w: 1.4, h: 1.0, c: 0x5c3c24 });
  L.prop('lm_wall_gear', -11.04, 5.1, -5.6, 3, { kind: 'tools' });
  L.prop('lm_wall_gear', -4.2, 5.0, -7.04, 2, { kind: 'saw' });
  L.prop('lm_poster', -11.04, 4.8, 4.4, 3, { w: 1.1, h: 1.4, c: 0x243d2c, c2: 0xffd166, v: 2 });

  // Ground Floor Hero Saw Machinery, Grounded Conveyor, Sawdust Mound & Log Stacks!
  L.thing('lm_saw_carriage', 0.5, 0, -0.5, 0, [7.6, 1.4, 1.8], 'metal', {});
  L.thing('lm_conveyor', -7.0, 0, -4.8, 1, [1.0, 2.6, 5.2], 'wood', { l: 5.2, h: 2.6 });
  L.thing('lm_sawdust', -9.9, 0, -4.8, 0, [2.0, 0.9, 2.0], 'wood', { r: 1.4, h: 0.95 });
  L.thing('lm_log_stack', 8.4, 0, 4.2, 0, [3.2, 1.35, 1.5], 'wood', { w: 3.2, h: 1.35, d: 1.5 });
  L.thing('lm_furniture', 7.6, 0, -6.2, 2, [2.1, 0.95, 0.8], 'wood', { kind: 'desk', c: 0x6e4a2b });
  L.barrel(-9.6, 0, -0.8, 0x3b6ea8);
  L.barrel(-9.6, 0, -1.7, 0xc8372d);
  L.bench(-5.8, 0, 5.2, 0);
  L.prop('lm_lantern', -6.8, 3.55, 0.5, 0, { style: 'strip', len: 1.8 });
  L.prop('lm_lantern', -6.8, 3.55, 4.0, 0, { style: 'strip', len: 1.8 });

  // Exterior Hero Silhouette: Red-Brick Furnace Chimney (13 m!), Waterwheel in Icy Stone Millrace & Yard Log Stacks!
  L.box(-14.6, 0, -5.6, -11.5, 3.4, -2.8, 'brick', BRICK, SNOW_TOP); // Brick boiler furnace
  L.box(-14.1, 3.4, -4.9, -12.7, 13.0, -3.5, 'brick', BRICK, SNOW_TOP); // Tall smoking chimney
  L.box(-14.3, 12.6, -5.1, -12.5, 13.05, -3.3, 'stone', 0x6e6a64, SNOW_TOP);
  // East-North Wooden Undershot Waterwheel & Icy Stone Millrace
  L.box(11.5, 0, -7.8, 13.5, 0.85, -2.6, 'stone', 0x7e838c, { top: ['plain', 0x8ac2dc] });
  L.prop('lm_waterwheel', 12.1, 2.4, -5.2, 3, { r: 2.35, w: 0.95 });
  L.solid(11.5, 0.85, -7.5, 12.8, 4.6, -2.9, 'wood');
  // Exterior Yard Log Stacks & Covered Firewood Shed as Multi-Height Cover (strictly inside footprint & clear of doors!)
  L.thing('lm_log_stack', -8.0, 0, 9.4, 0, [4.2, 1.55, 1.7], 'wood', { w: 4.2, h: 1.55, d: 1.7 });
  L.thing('lm_log_stack', 7.8, 0, 9.4, 0, [4.2, 1.4, 1.7], 'wood', { w: 4.2, h: 1.4, d: 1.7 });
  L.thing('lm_log_stack', 9.6, 0, -9.8, 0, [4.2, 1.45, 1.7], 'wood', { w: 4.2, h: 1.45, d: 1.7 });
  L.thing('lm_woodpile', -6.8, 0, -9.8, 1, [2.0, 1.75, 5.4], 'wood', { w: 2.0, h: 1.75, d: 5.4 });
  L.lamp(-4.2, 0, 10.6, 2);
  L.lamp(4.2, 0, 10.6, 2);

  // Original Czech sawmill signs (all solidly mounted, zero floating!)
  L.sign(0, 6.5, 6.56, 2, 7.6, 0.95, 'HORSKÁ PILA U TŘÍSEK', '#5a341c', '#ffe49e');
  L.sign(0, 6.5, 6.02, 0, 6.2, 0.65, 'POZOR PILA – PRSTY SE NEVRACÍ', '#c8372d', '#ffffff');
  L.sign(-2.44, 4.45, 0.5, 3, 4.4, 0.52, 'MISTR PILAŘ – KDO NEŘEŽE, NEJÍ', '#243d2c', '#ffe8a3');
  L.sign(-7.4, 0.68, 6.48, 2, 4.2, 0.5, 'PALIVOVÉ DŘEVO – NAŠTÍPEJ SI SÁM', '#4a3520', '#f5e2a8');
}

// ---------------------------------------------------------------------------
// 10. MOUNTAINS — Fortified Stone Bridge over a Gorge (w: 36, d: 20, h: 14.6)
// ---------------------------------------------------------------------------
function buildBridge(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const STONE = 0x928e85, DARK = 0x6f6c66, ROAD = 0x8a857c, ROOF = 0xdbe6f2;

  // Frozen blue alpine stream running North-South through the gorge passage under the central arch (visual)
  L.box(-3.2, 0.0, -9.6, 3.2, 0.035, 9.6, 'plain', 0x9ec6dc, { noCol: true });
  // Cobblestone floors inside West Guardroom & East Smuggler Vault (visual)
  L.box(-9.0, 0.0, -3.2, -3.6, 0.03, 3.2, 'stone', 0x7e7a72, { noCol: true });
  L.box(3.6, 0.0, -3.2, 9.0, 0.03, 3.2, 'stone', 0x7e7a72, { noCol: true });

  // Bridge Approaches (West & East stone ramps rising smoothly from y = 0 -> 4.6 over 8.2 m, slope 0.561)
  L.ramp(-17.4, 0, -3.4, -9.2, 4.6, 3.4, 'x+', 'stone', ROAD, { side: ['stone', STONE] });
  L.ramp(9.2, 0, -3.4, 17.4, 4.6, 3.4, 'x-', 'stone', ROAD, { side: ['stone', STONE] });
  // Sloped stone side parapets flanking both approaches
  for (const [z0, z1] of [[-3.4, -2.95], [2.95, 3.4]]) {
    L.ramp(-17.4, 0, z0, -9.2, 5.65, z1, 'x+', 'stone', DARK);
    L.ramp(9.2, 0, z0, 17.4, 5.65, z1, 'x-', 'stone', DARK);
  }

  // Elevated Flat Bridge Deck Slabs (y = 4.35..4.6, 4.35 m clear height above gorge & pier rooms!)
  L.box(-9.2, 4.35, -3.4, -3.4, 4.6, 3.4, 'stone', ROAD);   // West Gatehouse deck
  L.box(-3.4, 4.35, -3.4, 3.4, 4.6, 3.4, 'stone', ROAD);    // Central Gorge Arch span
  L.box(3.4, 4.35, -3.4, 9.2, 4.6, 3.4, 'stone', ROAD);     // East Span deck
  // Stone voussoir central bridge arch + downward-facing barrel-vault intrados + icicles!
  L.prop('lm_bridge_arch', 0, 2.2, 0, 0, { span: 6.8, h: 2.1, d: 6.8, c: STONE });
  L.prop('lm_icicle_row', 0, 4.34, -3.38, 0, { w: 6.0, n: 9 });
  L.prop('lm_icicle_row', 0, 4.34, 3.38, 2, { w: 6.0, n: 9 });

  // Flat Span Stone Parapets (leaving North Overlook entry x in [3.4, 5.4] at z = -3.4 open!) + Crenels & Lantern Piers
  L.box(-3.4, 4.6, -3.4, 3.4, 5.65, -2.95, 'stone', DARK, SNOW_TOP);
  L.box(5.4, 4.6, -3.4, 9.2, 5.65, -2.95, 'stone', DARK, SNOW_TOP);
  L.box(-3.8, 4.6, 2.95, 9.2, 5.65, 3.4, 'stone', DARK, SNOW_TOP);
  L.prop('lm_stone_crenels', 0, 5.65, -3.18, 0, { w: 6.4, n: 4, c: DARK });
  L.prop('lm_stone_crenels', -2.0, 5.65, 3.18, 0, { w: 3.0, n: 2, c: DARK });
  L.prop('lm_stone_crenels', 4.8, 5.65, 3.18, 0, { w: 8.2, n: 5, c: DARK });
  // Solid mid-span stone lantern piers (y = 4.6..6.25) so parapet sconces never float!
  L.box(-0.36, 4.6, -3.45, 0.36, 6.25, -2.9, 'stone', STONE, SNOW_TOP);
  L.box(-0.36, 4.6, 2.9, 0.36, 6.25, 3.45, 'stone', STONE, SNOW_TOP);
  L.prop('lm_lantern', 0, 5.85, -2.88, 2, { style: 'sconce' });
  L.prop('lm_lantern', 0, 5.85, 2.88, 0, { style: 'sconce' });
  // Stone masonry buttress pilasters along bridge piers & 4 roadside lamps at approach portals
  for (const px of [-9.0, -3.6, 3.6, 9.0]) {
    L.prop('lm_pilaster', px, 0, 3.42, 2, { w: 0.62, h: 4.6, d: 0.3, c: 0x7e7a72 });
    L.prop('lm_pilaster', px, 0, -3.42, 0, { w: 0.62, h: 4.6, d: 0.3, c: 0x7e7a72 });
  }
  L.lamp(-16.6, 0, 4.0, 2);
  L.lamp(-16.6, 0, -4.0, 0);
  L.lamp(16.6, 0, 4.0, 2);
  L.lamp(16.6, 0, -4.0, 0);

  // Ground-Level West Pier Guardroom (x in [-9.2, -3.4], z in [-3.4, 3.4], y = 0..4.35)
  L.wallZ(-3.6, -3.4, 3.4, 0, 4.35, 0.4, [[-1.4, 1.4, 0, 3.0]], 'stone', STONE); // East arch into gorge
  L.wallX(-9.2, -3.8, 3.2, 0, 4.35, 0.4, [[-7.2, -5.2, 0, 2.8]], 'stone', STONE); // South gorge door
  L.box(-9.2, 0, -3.4, -3.8, 4.35, -3.0, 'stone', STONE);                         // North pier wall
  L.box(-9.2, 0, -3.0, -8.8, 4.35, 3.0, 'stone', STONE);                          // West abutment wall
  // Guardroom warm interior plaster lining, matching exterior/interior arched windows & purposeful furniture!
  L.prop('lm_stairwell_wall', -6.3, 0, -2.98, 2, { w: 4.8, h: 4.1, bandH: 1.25, lowC: 0x5c5349, hiC: 0xe2d8c5, stripeC: 0x3b3530 });
  L.prop('lm_stairwell_wall', -8.78, 0, 0, 3, { w: 5.8, h: 4.1, bandH: 1.25, lowC: 0x5c5349, hiC: 0xe2d8c5, stripeC: 0x3b3530 });
  L.prop('lm_window', -6.3, 1.3, -3.42, 0, { w: 1.6, h: 1.75, d: 0.18, style: 'arch', lit: true });
  L.prop('lm_window', -6.3, 1.3, -2.96, 2, { w: 1.6, h: 1.75, d: 0.14, style: 'arch', lit: true });
  L.thing('lm_furniture', -6.8, 0, -1.6, 2, [2.1, 0.95, 0.8], 'wood', { kind: 'desk', c: 0x6e4a2b });
  L.thing('lm_brazier', -4.8, 0, -2.2, 0, [0.85, 1.3, 0.85], 'metal', {});
  L.thing('lm_bookshelf', -8.35, 0, -1.2, 3, [2.0, 2.2, 0.48], 'wood', { w: 2.0, h: 2.2 });
  L.crate(-8.1, 0, 1.6, 1.0);
  L.bench(-7.4, 0, 0.4, 3);
  L.prop('lm_notice_board', -8.74, 1.45, 1.4, 3, { w: 1.3, h: 0.95, c: 0x5c3c24 });
  L.prop('lm_lantern', -6.3, 4.35, 0, 0, { style: 'pendant', drop: 0.7 });

  // Ground-Level East Pier Smuggler's Vault (x in [3.4, 9.2], z in [-3.4, 3.4], y = 0..4.35)
  L.wallZ(3.6, -3.4, 3.4, 0, 4.35, 0.4, [[-1.4, 1.4, 0, 3.0]], 'stone', STONE);  // West arch into gorge
  L.wallX(3.8, 9.2, 3.2, 0, 4.35, 0.4, [[5.4, 7.4, 0, 2.8]], 'stone', STONE);     // South door
  L.box(3.8, 0, -3.4, 9.2, 4.35, -3.0, 'stone', STONE);
  L.box(8.8, 0, -3.0, 9.2, 4.35, 3.0, 'stone', STONE);
  // Smuggler's Vault interior plaster lining, arched window & contraband storytelling!
  L.prop('lm_stairwell_wall', 6.3, 0, -2.98, 2, { w: 4.8, h: 4.1, bandH: 1.25, lowC: 0x5c5349, hiC: 0xe2d8c5, stripeC: 0x3b3530 });
  L.prop('lm_stairwell_wall', 8.78, 0, 0, 1, { w: 5.8, h: 4.1, bandH: 1.25, lowC: 0x5c5349, hiC: 0xe2d8c5, stripeC: 0x3b3530 });
  L.prop('lm_window', 6.3, 1.3, -3.42, 0, { w: 1.6, h: 1.75, d: 0.18, style: 'arch', lit: true });
  L.prop('lm_window', 6.3, 1.3, -2.96, 2, { w: 1.6, h: 1.75, d: 0.14, style: 'arch', lit: true });
  L.thing('lm_brazier', 4.9, 0, -2.1, 0, [0.85, 1.3, 0.85], 'metal', {});
  L.thing('lm_furniture', 6.2, 0, -1.6, 2, [1.5, 0.78, 1.5], 'wood', { kind: 'cafe_table', c: 0x8a5e38 });
  L.thing('lm_furniture', 8.15, 0, -0.3, 1, [2.1, 0.95, 0.95], 'metal', { kind: 'luggage' });
  L.barrel(8.1, 0, 1.6, 0x7a4a2a);
  L.barrel(8.1, 0, 2.4, 0x5c3c24);
  L.crate(4.7, 0, 2.2, 0.9);
  L.prop('lm_poster', 8.74, 1.5, -1.5, 1, { w: 1.0, h: 1.35, c: 0x7c1f1f, c2: 0xffd166, v: 0 });
  L.prop('lm_lantern', 6.3, 4.35, 0, 0, { style: 'pendant', drop: 0.7 });

  // Craggy Alpine Rock Gorge Cliff Flanks framing the gorge (keeps x in [-3.4, 3.4] & south doors 100% open!)
  for (const [rx, rz, rw, rh, rd] of [
    [-12.6, -6.2, 6.8, 4.4, 5.2], [-12.6, 6.2, 6.8, 4.2, 5.2],
    [12.6, -6.2, 6.8, 4.4, 5.2], [12.6, 6.2, 6.8, 4.2, 5.2],
    [-6.6, -6.6, 4.8, 4.2, 3.6], [6.6, -7.8, 4.8, 3.8, 2.8],
  ]) {
    L.thing('lm_rock_pier', rx, 0, rz, 0, [rw, rh, rd], 'stone', { w: rw, h: rh, d: rd });
  }
  // Gorge pathway warm lanterns attached solidly to arch pier walls
  L.prop('lm_lantern', -3.38, 2.5, -2.2, 3, { style: 'sconce' });
  L.prop('lm_lantern', 3.38, 2.5, 2.2, 1, { style: 'sconce' });

  // North Overlook Landing & Stone Staircase up to the Fortified Gatehouse Watchdeck (y = 4.6 -> 8.8!)
  L.box(3.4, 4.35, -5.8, 5.4, 4.6, -3.4, 'stone', ROAD);
  L.cyl(5.2, -5.6, 0, 4.35, 0.25, 'stone');
  L.box(5.22, 4.6, -5.8, 5.4, 5.65, -3.4, 'stone', DARK, SNOW_TOP);
  L.box(3.4, 4.6, -5.98, 5.4, 5.65, -5.8, 'stone', DARK, SNOW_TOP);
  L.ramp(-3.8, 4.6, -5.8, 3.4, 8.8, -3.8, 'x-', 'stone', 0x9b968d, { steps: true });
  L.prop('lm_ramp_underside', -0.2, 4.6, -4.8, 1, { w: 2.0, l: 7.2, h: 4.2, mat: 'stone', c: DARK, elevated: true });
  L.cyl(-3.6, -5.6, 0, 8.55, 0.3, 'stone');

  // Fortified Stone Gatehouse Tower straddling the West roadway (x in [-8.8, -3.8], z in [-6.2, 4.2])
  // Roadway passes cleanly through West & East archways (z in [-2.6, 2.6], y = 4.6..8.2!) + raised iron portcullises!
  L.wallZ(-8.6, -3.6, 3.8, 4.6, 8.55, 0.4, [[-2.6, 2.6, 4.6, 8.2]], 'stone', STONE);
  L.wallZ(-4.0, -3.6, 3.8, 4.6, 8.55, 0.4, [[-2.6, 2.6, 4.6, 8.2]], 'stone', STONE);
  L.box(-8.8, 4.6, 3.4, -3.8, 8.55, 3.8, 'stone', STONE);
  L.box(-8.8, 4.6, -3.8, -3.8, 8.55, -3.4, 'stone', STONE);
  L.prop('lm_portcullis', -8.6, 8.2, 0, 1, { w: 5.0, drop: 0.78 });
  L.prop('lm_portcullis', -4.0, 8.2, 0, 1, { w: 5.0, drop: 0.78 });
  // Matching exterior & interior arched gatehouse windows on South & North walls + archway pendant lamp
  L.prop('lm_window', -6.3, 5.6, 3.82, 2, { w: 1.6, h: 1.8, d: 0.18, style: 'arch', lit: true });
  L.prop('lm_window', -6.3, 5.6, 3.38, 0, { w: 1.6, h: 1.8, d: 0.14, style: 'arch', lit: true });
  L.prop('lm_window', -6.3, 5.6, -3.82, 0, { w: 1.6, h: 1.8, d: 0.18, style: 'arch', lit: true });
  L.prop('lm_window', -6.3, 5.6, -3.38, 2, { w: 1.6, h: 1.8, d: 0.14, style: 'arch', lit: true });
  L.prop('lm_lantern', -6.3, 8.55, 0, 0, { style: 'pendant', drop: 0.65 });

  // Gatehouse Upper Watchdeck (y = 8.55..8.8, x in [-8.8, -3.8], z in [-6.2, 4.2]) + Battlements + Roof!
  L.box(-8.8, 8.55, -6.2, -3.8, 8.8, 4.2, 'stone', ROAD);
  // Battlement parapets (North wall at z in [-6.2, -5.8] leaves East stair arrival z in [-5.8, -3.8] 2.0 m wide open!)
  L.box(-8.8, 8.8, -6.2, -8.4, 9.85, 4.2, 'stone', DARK, SNOW_TOP);
  L.box(-4.2, 8.8, -3.8, -3.8, 9.85, 4.2, 'stone', DARK, SNOW_TOP);
  L.box(-8.4, 8.8, -6.2, -3.8, 9.85, -5.8, 'stone', DARK, SNOW_TOP);
  L.box(-8.4, 8.8, 3.8, -3.8, 9.85, 4.2, 'stone', DARK, SNOW_TOP);
  // 4 Corner Stone Tower Piers (NE pier strictly in z = [-6.2, -5.8], zero encroachment on stair arrival!)
  L.box(-8.8, 8.8, -6.2, -8.1, 12.2, -5.6, 'stone', STONE);
  L.box(-4.5, 8.8, -6.2, -3.8, 12.2, -5.8, 'stone', STONE);
  L.box(-8.8, 8.8, 3.5, -8.1, 12.2, 4.2, 'stone', STONE);
  L.box(-4.5, 8.8, 3.5, -3.8, 12.2, 4.2, 'stone', STONE);
  L.thing('lm_brazier', -7.4, 8.8, 2.4, 0, [0.85, 1.3, 0.85], 'metal', {});
  L.thing('lm_furniture', -7.4, 8.8, -2.4, 3, [2.1, 0.95, 0.8], 'wood', { kind: 'desk', c: 0x6e4a2b });
  L.crate(-5.0, 8.8, 2.6, 0.9);
  L.prop('lm_lantern', -8.08, 10.6, -5.9, 3, { style: 'sconce' });
  L.prop('lm_lantern', -4.52, 10.6, 3.85, 1, { style: 'sconce' });
  // Steep Snow-Capped Watchtower Roof (y = 12.2..14.6, ridge along Z) + Full Plank Underside + Icicles!
  L.ramp(-9.2, 12.2, -6.6, -6.3, 14.6, 4.6, 'x+', 'roof', ROOF, { side: ['stone', STONE] });
  L.ramp(-6.3, 12.2, -6.6, -3.4, 14.6, 4.6, 'x-', 'roof', ROOF, { side: ['stone', STONE] });
  L.prop('lm_roof_underside', -6.3, 12.14, -1.0, 0, { w: 5.4, l: 10.8, h: 2.34, ridge: 'z', c: 0x4b3220, gableC: STONE, beamC: 0x3b2618, trusses: 3 });
  L.prop('lm_icicle_row', -9.15, 12.18, -1.0, 1, { w: 10.6, n: 12 });
  L.prop('lm_icicle_row', -3.45, 12.18, -1.0, 3, { w: 10.6, n: 12 });

  // Original Czech alpine bridge signs (all mounted above archways & doors, zero overlap!)
  L.sign(-8.86, 8.6, 0, 1, 5.0, 0.62, 'VLČÍ MOST – MÝTNÉ 1 KACHNA', '#3b2a1e', '#f5dfa0');
  L.sign(-3.74, 8.6, 0, 3, 4.6, 0.62, 'POZOR STRŽ – NEPADAT', '#7c1f1f', '#fff4d8');
  L.sign(-6.2, 3.15, 3.46, 2, 3.6, 0.52, 'CELNICE – PAŠERÁCI VPRAVO', '#243d2c', '#ffe8a3');
  L.sign(6.4, 3.15, 3.46, 2, 3.8, 0.52, 'MÝTO PRO MEDVĚDY: 2 RYBY', '#5a2a18', '#ffe49e');
}

// ===========================================================================
// BATCH 3 — JUNGLE (maps: ['jungle']) — Zero snow/icicles, organic shapes!
// ===========================================================================

// ---------------------------------------------------------------------------
// 11. JUNGLE — Stepped Mesoamerican Temple Pyramid (w: 32, d: 32, h: 16)
// ---------------------------------------------------------------------------
function buildTemple(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const STONE = 0x8f8872, DARK = 0x6f6a58, MOSS_TOP = { top: ['moss', 0x567d38] };

  // Flagstone inner sanctuary floor (visual)
  L.box(-13.4, 0.0, -13.4, 13.4, 0.03, 10.5, 'stone', 0x7c7664, { noCol: true });

  // TIER 1 (x in [-14.0, 14.0], z in [-14.0, 11.0], y = 0..3.0, t = 0.5) — Enterable Ground Sanctum!
  L.wallX(-14.0, 14.0, -13.75, 0, 3.0, 0.5, [[-1.5, 1.5, 0, 2.7]], 'stone', STONE); // North portal
  L.wallZ(-13.75, -13.5, 10.5, 0, 3.0, 0.5, [[-1.5, 1.5, 0, 2.7]], 'stone', STONE); // West portal
  L.wallZ(13.75, -13.5, 10.5, 0, 3.0, 0.5, [[-1.5, 1.5, 0, 2.7]], 'stone', STONE);  // East portal
  L.box(-14.0, 0, 10.5, 14.0, 3.0, 11.0, 'stone', STONE);                           // South wall behind grand stair
  // Tier 1 Roof / Terrace 1 Slab (y = 2.75..3.0) with open East interior stair well [9.6, -8.2, 11.8, -2.0] (leaves x = 11.8..14.0 walkway!)
  L.slab(-14.0, -14.0, 14.0, 11.0, 2.75, 3.0, [9.6, -8.2, 11.8, -2.0], 'stone', STONE, MOSS_TOP);
  // Second Way Up Inside — Interior Stair 1 (East aisle: x in [9.8, 11.6], z = -2.0 -> -8.2, y = 0..3.0, slope 0.484)
  L.ramp(9.8, 0, -8.2, 11.6, 3.0, -2.0, 'z-', 'stone', 0x9c947d, { steps: true });
  L.prop('lm_ramp_underside', 10.7, 0, -5.1, 0, { w: 1.8, l: 6.2, h: 3.0, mat: 'stone', c: DARK, elevated: false });

  // Inner Sanctuary (Ground Floor): Golden Duck Altar, 2 Guardian Statues, 4 Columns, Broken Columns/Rubble, Offerings, Fire Bowls & Glyph Walls!
  L.thing('lm_temple_altar', 0, 0, -1.5, 2, [2.8, 1.3, 1.8], 'stone', {});
  L.thing('lm_temple_ruin', -4.2, 0, -1.5, 2, [1.25, 2.4, 1.25], 'stone', { kind: 'statue' });
  L.thing('lm_temple_ruin', 4.2, 0, -1.5, 2, [1.25, 2.4, 1.25], 'stone', { kind: 'statue' });
  for (const sx of [-5.2, 5.2]) for (const sz of [-7.2, 4.4]) {
    L.prop('lm_trim', sx, 0, sz, 0, { w: 0.95, h: 2.75, d: 0.95, c: 0xa49c84, pillar: true });
    L.cyl(sx, sz, 0, 2.75, 0.48, 'stone');
  }
  for (const [fx, fz] of [[-3.4, -4.6], [3.4, -4.6], [-3.4, 2.0], [3.4, 2.0]]) {
    L.thing('lm_fire_bowl', fx, 0, fz, 0, [1.0, 1.1, 1.0], 'stone', { s: 0.95 });
  }
  // Broken columns, mossy stone rubble cover & ritual offering pedestals filling the grand sanctum (clear of all 3 doors & East stair!)
  L.thing('lm_temple_ruin', -8.8, 0, -8.2, 0, [2.4, 1.4, 1.2], 'stone', { kind: 'broken_col' });
  L.thing('lm_temple_ruin', 6.4, 0, -10.2, 1, [2.4, 1.4, 1.2], 'stone', { kind: 'broken_col' });
  L.thing('lm_temple_ruin', -9.2, 0, 3.8, 0, [2.0, 1.1, 1.2], 'stone', { kind: 'rubble' });
  L.thing('lm_temple_ruin', 4.2, 0, 7.6, 2, [2.0, 1.1, 1.2], 'stone', { kind: 'rubble' });
  L.thing('lm_temple_ruin', -7.8, 0, -3.4, 3, [1.4, 1.2, 0.9], 'stone', { kind: 'offering' });
  L.thing('lm_temple_ruin', 7.4, 0, 3.4, 1, [1.4, 1.2, 0.9], 'stone', { kind: 'offering' });
  L.thing('lm_temple_ruin', -3.0, 0, 8.2, 0, [1.4, 1.2, 0.9], 'stone', { kind: 'offering' });
  L.thing('lm_temple_ruin', 2.6, 0, -9.2, 2, [1.4, 1.2, 0.9], 'stone', { kind: 'offering' });
  L.bench(-9.2, 0, 6.8, 0);
  L.bench(7.4, 0, 6.8, 0);
  // Carved interior & exterior glyph relief walls (no bare stone surfaces!)
  for (const gx of [-6.8, 6.8]) {
    L.prop('lm_glyph_wall', gx, 0.25, 10.48, 0, { w: 5.2, h: 2.35 });
    L.prop('lm_glyph_wall', gx, 0.25, -13.48, 2, { w: 5.2, h: 2.35 });
    L.prop('lm_glyph_wall', gx, 0.25, -14.02, 0, { w: 5.2, h: 2.35 });
    L.prop('lm_glyph_wall', gx, 0.25, 11.02, 2, { w: 5.2, h: 2.35 });
  }
  for (const gz of [-6.8, 5.4]) {
    L.prop('lm_glyph_wall', -13.48, 0.25, gz, 3, { w: 4.8, h: 2.35 });
    L.prop('lm_glyph_wall', -14.02, 0.25, gz, 1, { w: 4.8, h: 2.35 });
    L.prop('lm_glyph_wall', 14.02, 0.25, gz, 3, { w: 4.8, h: 2.35 });
  }
  L.prop('lm_glyph_wall', 13.48, 0.25, 5.4, 1, { w: 4.8, h: 2.35 });
  for (const [tx, tz, tq] of [[-2.4, -13.48, 2], [2.4, -13.48, 2], [-13.48, -2.4, 3], [-13.48, 2.4, 3], [13.48, 2.4, 1], [-2.8, 10.48, 0], [2.8, 10.48, 0]]) {
    L.prop('lm_torch', tx, 1.65, tz, tq);
  }
  // Intruding jungle roots piercing the sanctuary corners
  L.prop('lm_roots', -12.8, 0, -12.6, 2, { s: 1.05 });
  L.prop('lm_roots', 9.2, 0, 9.6, 0, { s: 1.0 });

  // TIER 2 (x in [-9.6, 9.6], z in [-10.0, 6.0], y = 3.0..6.0, t = 0.5) — Hollow Upper Mural Hall!
  L.wallZ(9.35, -9.5, 5.5, 3.0, 6.0, 0.5, [[-3.0, -0.2, 3.0, 5.7]], 'stone', STONE);  // East Terrace 1 door
  L.wallZ(-9.35, -9.5, 5.5, 3.0, 6.0, 0.5, [[-3.0, -0.2, 3.0, 5.7]], 'stone', STONE); // West Terrace 1 door
  L.box(-9.6, 3.0, -10.0, 9.6, 6.0, -9.5, 'stone', STONE);
  L.box(-9.6, 3.0, 5.5, 9.6, 6.0, 6.0, 'stone', STONE);
  // Tier 2 Roof / Terrace 2 Slab (y = 5.75..6.0) with West interior stair well [-8.4, -7.6, -6.0, -1.6] (leaves z = -10.0..-7.6 solid!)
  L.slab(-9.6, -10.0, 9.6, 6.0, 5.75, 6.0, [-8.4, -7.6, -6.0, -1.6], 'stone', STONE, MOSS_TOP);
  // Interior Stair 2 (West aisle: x in [-8.2, -6.2], z = -1.6 -> -7.6, y = 3.0..6.0, slope 0.50)
  L.ramp(-8.2, 3.0, -7.6, -6.2, 6.0, -1.6, 'z-', 'stone', 0x9c947d, { steps: true });
  L.prop('lm_ramp_underside', -7.2, 3.0, -4.6, 0, { w: 2.0, l: 6.0, h: 3.0, mat: 'stone', c: DARK, elevated: false });
  // Tier 2 Hall Furnishing: Glowing Jade Crystal Shrine, 2 Guardian Statues, Broken Columns, Rubble, Offerings & Glyph Walls (z = -1.2 aisle clear!)
  L.thing('lm_cave_crystals', 0, 3.0, -5.8, 0, [1.3, 1.5, 1.3], 'stone', { s: 1.15, c: 0x4ef0a8 });
  L.thing('lm_temple_ruin', -3.2, 3.0, -5.8, 2, [1.25, 2.4, 1.25], 'stone', { kind: 'statue' });
  L.thing('lm_temple_ruin', 3.2, 3.0, -5.8, 2, [1.25, 2.4, 1.25], 'stone', { kind: 'statue' });
  L.thing('lm_temple_ruin', 5.6, 3.0, 2.6, 0, [2.4, 1.4, 1.2], 'stone', { kind: 'broken_col' });
  L.thing('lm_temple_ruin', -5.6, 3.0, 2.6, 2, [2.0, 1.1, 1.2], 'stone', { kind: 'rubble' });
  L.thing('lm_temple_ruin', 6.4, 3.0, -5.8, 2, [1.4, 1.2, 0.9], 'stone', { kind: 'offering' });
  L.thing('lm_temple_ruin', 0, 3.0, 3.2, 0, [1.4, 1.2, 0.9], 'stone', { kind: 'offering' });
  L.thing('lm_fire_bowl', -2.8, 3.0, 2.2, 0, [1.0, 1.1, 1.0], 'stone', { s: 0.9 });
  L.thing('lm_fire_bowl', 2.8, 3.0, 2.2, 0, [1.0, 1.1, 1.0], 'stone', { s: 0.9 });
  L.prop('lm_glyph_wall', 0, 3.25, -9.48, 2, { w: 6.0, h: 2.3 });
  L.prop('lm_glyph_wall', 0, 3.25, 5.48, 0, { w: 6.0, h: 2.3 });
  L.prop('lm_glyph_wall', 0, 3.25, -10.02, 0, { w: 6.0, h: 2.3 });
  L.prop('lm_glyph_wall', -9.08, 3.25, 2.6, 3, { w: 4.4, h: 2.3 });
  L.prop('lm_glyph_wall', 9.08, 3.25, 2.6, 1, { w: 4.4, h: 2.3 });
  L.prop('lm_torch', -3.6, 4.65, -9.48, 2);
  L.prop('lm_torch', 3.6, 4.65, -9.48, 2);
  L.prop('lm_torch', -3.6, 4.65, 5.48, 0);
  L.prop('lm_torch', 3.6, 4.65, 5.48, 0);

  // TIER 3 (x in [-5.8, 5.8], z in [-6.0, 1.0], y = 6.0..9.0) + North Rear Side Stair (strictly clear of landing above!)
  L.box(-5.8, 6.0, -6.0, 5.8, 9.0, 1.0, 'stone', STONE, MOSS_TOP);
  L.ramp(-5.6, 6.0, -9.8, 0.4, 9.0, -7.8, 'x+', 'stone', 0x9c947d, { steps: true });
  L.box(0.4, 8.75, -9.8, 2.4, 9.0, -5.4, 'stone', STONE, MOSS_TOP);  // East top landing strictly x >= 0.4 (zero overlap over stair!)
  L.box(-1.6, 8.75, -7.8, 0.4, 9.0, -5.4, 'stone', STONE, MOSS_TOP); // South bridge into Summit Shrine North door (strictly z >= -7.8!)
  L.prop('lm_glyph_wall', -5.82, 6.25, -2.5, 1, { w: 5.0, h: 2.3 });
  L.prop('lm_glyph_wall', 5.82, 6.25, -2.5, 3, { w: 5.0, h: 2.3 });

  // GRAND CEREMONIAL SOUTH OUTER STAIRCASE (x in [-2.6, 2.6], z = 15.6 -> 1.0, y = 0 -> 9.0, slope 0.616!)
  L.ramp(-2.6, 0, 10.8, 2.6, 3.0, 15.6, 'z-', 'stone', 0x9c947d, { steps: true });
  L.ramp(-2.6, 3.0, 5.9, 2.6, 6.0, 10.8, 'z-', 'stone', 0x9c947d, { steps: true });
  L.ramp(-2.6, 6.0, 1.0, 2.6, 9.0, 5.9, 'z-', 'stone', 0x9c947d, { steps: true });
  // Sloped monumental stone balustrades & ceremonial fire bowls flanking every tier!
  for (const s of [-1, 1]) {
    const bx0 = s > 0 ? 2.6 : -3.2, bx1 = s > 0 ? 3.2 : -2.6;
    L.ramp(bx0, 0, 10.8, bx1, 3.85, 15.6, 'z-', 'stone', DARK);
    L.ramp(bx0, 3.0, 5.9, bx1, 6.85, 10.8, 'z-', 'stone', DARK);
    L.ramp(bx0, 6.0, 1.0, bx1, 9.85, 5.9, 'z-', 'stone', DARK);
    L.thing('lm_fire_bowl', s * 3.8, 0, 14.8, 0, [1.1, 1.2, 1.1], 'stone', { s: 1.05 });
    L.thing('lm_fire_bowl', s * 4.8, 3.0, 9.6, 0, [1.0, 1.1, 1.0], 'stone', { s: 0.95 });
    L.thing('lm_fire_bowl', s * 4.8, 6.0, 4.8, 0, [1.0, 1.1, 1.0], 'stone', { s: 0.95 });
  }

  // SUMMIT SHRINE (x in [-4.4, 4.4], z in [-5.4, 0.4], y = 9.0..12.6) + Double-Sided Corbel Roof to y = 15.4 m!
  L.wallX(-4.4, 4.4, 0.15, 9.0, 12.6, 0.5, [[-1.5, 1.5, 9.0, 11.8]], 'stone', STONE);  // South grand entrance
  L.wallX(-4.4, 4.4, -5.15, 9.0, 12.6, 0.5, [[-1.4, 1.4, 9.0, 11.8]], 'stone', STONE); // North inner-stair entrance
  L.box(-4.4, 9.0, -4.9, -3.9, 12.6, -0.1, 'stone', STONE);
  L.box(3.9, 9.0, -4.9, 4.4, 12.6, -0.1, 'stone', STONE);
  L.prop('lm_corbel_roof', 0, 12.6, -2.5, 0, { w: 9.4, d: 6.4, h: 2.5, c: STONE });
  L.solid(-4.6, 12.6, -5.6, 4.6, 15.2, 0.6, 'stone');
  // Matching arched windows on West & East Summit Shrine walls + Summit Altar & Torches
  for (const s of [-1, 1]) {
    L.prop('lm_window', s * 4.42, 10.1, -2.5, s > 0 ? 3 : 1, { w: 1.6, h: 1.6, d: 0.18, style: 'arch', lit: true, c: 0xa49c84 });
    L.prop('lm_window', s * 3.88, 10.1, -2.5, s > 0 ? 1 : 3, { w: 1.6, h: 1.6, d: 0.14, style: 'arch', lit: true, c: 0xa49c84 });
  }
  L.thing('lm_temple_altar', -2.6, 9.0, -2.5, 3, [1.8, 1.3, 2.6], 'stone', {});
  L.prop('lm_torch', 3.86, 10.8, -1.0, 1);
  L.prop('lm_torch', 3.86, 10.8, -4.0, 1);

  // Rich Jungle Dress: hanging vines, encroaching roots & lush ferns around all 3 terraces (zero snow!)
  L.prop('lm_vine_curtain', -8.2, 2.95, 11.05, 2, { w: 5.0, h: 2.4, n: 7 });
  L.prop('lm_vine_curtain', 8.2, 2.95, 11.05, 2, { w: 5.0, h: 2.4, n: 7 });
  L.prop('lm_vine_curtain', 0, 5.95, -10.05, 0, { w: 6.4, h: 2.6, n: 8 });
  L.prop('lm_vine_curtain', 0, 12.6, 0.45, 2, { w: 5.6, h: 1.6, n: 7 });
  L.prop('lm_roots', -13.8, 0, 8.2, 1, { s: 1.25 });
  L.prop('lm_roots', 13.8, 0, -8.5, 3, { s: 1.25 });
  for (const [fx, fz, fs] of [[-14.8, 12.2, 1.2], [14.8, 12.2, 1.15], [-14.8, -12.8, 1.1], [14.8, -12.8, 1.2], [-6.8, 14.5, 1.1], [6.8, 14.5, 1.1]]) {
    L.prop('lm_fern', fx, 0, fz, 0, { s: fs, n: 7 });
  }

  // Original Czech jungle-temple joke signs
  L.sign(0, 12.25, 0.46, 2, 5.8, 0.62, 'CHRÁM ZLATÉHO KVÁKU – NEŠLAPAT NA HADY', '#3b2e1c', '#ffd24a');
  L.sign(0, 2.8, -14.06, 0, 5.4, 0.56, 'VSTUP DO SVATYNĚ – POZOR NA KLETBU', '#2b4228', '#ffe49e');
  L.sign(-14.06, 2.8, 0, 1, 5.0, 0.54, 'OBĚTIŠTĚ – BEREME I KARTY', '#4a2b18', '#ffd24a');
  L.sign(14.06, 2.8, 0, 3, 5.0, 0.54, 'TAJNÉ SCHODY – ZÁKAZ VÝTAHU', '#2b4228', '#ffe49e');
}

// ---------------------------------------------------------------------------
// 12. JUNGLE — Crashed Cargo Plane (w: 36, d: 28, h: 10.5)
// ---------------------------------------------------------------------------
function buildPlane(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const OLIVE = 0x6f7c62, DARK = 0x3b4248;

  // FRONT FUSELAGE + WALK-IN COCKPIT (x in [-12.0, -1.8], tapered rounded nose cone to x = -15.8!)
  L.prop('lm_plane_fuselage', -6.9, 0, 0, 0, { len: 10.2, r: 2.25, c: OLIVE, tornSide: 'right', nose: true });
  L.box(-12.0, 0, -1.95, -1.8, 0.35, 1.95, 'metal', 0x5c646c);                                // cabin deck
  L.ramp(-1.8, 0, -1.85, -0.7, 0.35, 1.85, 'x-', 'metal', 0x5c646c);                          // torn-break entry ramp
  L.solid(-12.0, 0.35, -2.25, -1.8, 3.25, -1.95, 'metal');                                     // North hull curve
  L.solid(-12.0, 0.35, 1.95, -1.8, 3.25, 2.25, 'metal');                                       // South hull curve
  L.solid(-15.5, 0, -1.9, -12.0, 3.2, 1.9, 'metal');                                           // nose cone bulkhead
  L.solid(-11.8, 3.45, -1.95, -1.8, 3.65, 1.95, 'metal');                                      // walkable fuselage spine (flush with wing!)
  // Cockpit Console & Dual Pilot Seats + Interior Cargo Crates & Emergency Cabin Lights
  L.thing('lm_cockpit_dash', -10.8, 0.35, 0, 0, [2.1, 1.3, 2.3], 'metal', {});
  L.crate(-7.8, 0.35, -1.3, 0.85);
  L.crate(-4.6, 0.35, 1.35, 0.85);
  L.barrel(-6.2, 0.35, 1.45, 0xc8372d);
  for (const lx of [-8.8, -5.0]) L.prop('lm_lantern', lx, 3.68, 0, 0, { style: 'strip', len: 1.4 });

  // REAR TAIL FUSELAGE + LOWERED CARGO RAMP + 10 m TALL VERTICAL TAIL FIN (x in [1.8, 11.4], tail to +15.6!)
  L.prop('lm_plane_fuselage', 6.6, 0, 0, 0, { len: 9.6, r: 2.25, c: OLIVE, tornSide: 'left', tail: true });
  L.box(1.8, 0, -1.95, 11.4, 0.35, 1.95, 'metal', 0x5c646c);                                  // rear cargo deck
  L.ramp(0.7, 0, -1.85, 1.8, 0.35, 1.85, 'x+', 'metal', 0x5c646c);                            // torn-break ramp
  L.ramp(11.4, 0, -1.85, 13.8, 0.35, 1.85, 'x-', 'metal', 0x5c646c);                          // lowered rear loading ramp
  L.solid(1.8, 0.35, -2.25, 11.4, 3.25, -1.95, 'metal');                                      // North hull curve
  L.solid(1.8, 0.35, 1.95, 11.4, 3.25, 2.25, 'metal');                                        // South hull curve
  L.solid(1.8, 3.45, -1.95, 11.4, 3.65, 1.95, 'metal');                                       // rear spine collider
  L.solid(11.4, 3.0, -0.35, 15.6, 9.8, 0.35, 'metal');                                        // vertical tail fin collider
  // Rear Cabin Cargo: strapped crates, fuel drums, luggage cart & emergency ceiling strips
  L.crate(4.2, 0.35, -1.35, 0.85);
  L.crate(7.8, 0.35, 1.35, 0.85);
  L.barrel(5.8, 0.35, 1.45, 0x3b6ea8);
  L.barrel(9.2, 0.35, -1.45, 0xd9a126);
  for (const lx of [4.6, 8.6]) L.prop('lm_lantern', lx, 3.68, 0, 0, { style: 'strip', len: 1.4 });

  // BENT SOUTH WING AS WALKABLE RAMP TO TOP OF FUSELAGE (x in [-7.2, -3.0], z = 11.6 -> 1.9, y = 0 -> 3.65!)
  L.prop('lm_plane_wing', -5.1, 0, 2.0, 0, { l: 9.6, y0: 3.65, y1: 0.05, w0: 4.6, w1: 2.4, c: 0x7c876e, tipC: 0x5eff78 });
  L.rampCol(-6.4, 0, 1.9, -3.8, 3.65, 11.6, 'z-', 'metal');
  // Starboard Engine Nacelle mounted west of the walking lane (clear of wing ramp!)
  L.prop('lm_plane_engine', -7.6, 2.0, 5.6, 0, {});
  L.solid(-9.2, 1.0, 4.9, -6.5, 2.9, 6.3, 'metal');

  // BROKEN PORT / NORTH WING TILTED DRAMATICALLY UPWARD + 2ND PROPELLER ENGINE!
  L.prop('lm_plane_wing', -5.1, 0, -2.0, 2, { l: 9.4, y0: 2.4, y1: 5.0, w0: 4.4, w1: 2.2, c: 0x7c876e, tipC: 0xff453a });
  L.prop('lm_plane_engine', -7.5, 3.5, -5.8, 0, {});
  L.solid(-7.2, 2.2, -11.4, -3.2, 5.2, -2.2, 'metal');

  // Scattered Cargo Crates, Draped Parachute, Survival Gear & Jungle Overgrowth Cover around Crash Site!
  for (const [cx, cz, cs] of [
    [-12.2, 6.8, 1.2], [-10.8, 7.2, 0.95], [3.6, 7.8, 1.2], [5.0, 7.4, 0.9],
    [10.2, 6.4, 1.15], [4.5, -7.8, 1.25], [6.0, -7.4, 0.95], [-12.5, -7.2, 1.15],
  ]) L.crate(cx, 0, cz, cs);
  L.prop('lm_parachute', 4.3, 0.3, 7.6, 0, { r: 2.6, h: 2.3 });
  L.prop('lm_parachute', -11.5, 0.2, 7.0, 1, { r: 2.2, h: 2.0 });
  L.thing('lm_furniture', -12.6, 0, -5.0, 3, [2.1, 0.95, 0.8], 'wood', { kind: 'desk', c: 0x6e4a2b });
  L.barrel(2.2, 0, 7.2, 0xc8372d);
  L.barrel(2.2, 0, 8.2, 0x3b6ea8);
  L.barrel(3.2, 0, -7.2, 0xd9a126);
  L.thing('lm_furniture', 10.6, 0, -6.4, 1, [2.1, 0.95, 0.95], 'metal', { kind: 'luggage' });
  // Creeping jungle vines, roots & tropical ferns reclaiming the wreck (zero snow!)
  L.prop('lm_vine_curtain', -6.8, 3.85, 2.28, 2, { w: 4.4, h: 2.2, n: 6 });
  L.prop('lm_vine_curtain', 6.4, 3.85, -2.28, 0, { w: 4.8, h: 2.4, n: 7 });
  L.prop('lm_vine_curtain', -5.1, 4.6, -9.8, 0, { w: 3.0, h: 3.4, n: 5 });
  L.prop('lm_roots', -9.8, 0, 2.35, 2, { s: 1.0 });
  L.prop('lm_roots', 8.4, 0, -2.35, 0, { s: 1.05 });
  for (const [fx, fz, fs] of [[-14.5, 4.5, 1.2], [-14.5, -4.5, 1.1], [14.5, 5.2, 1.2], [14.5, -5.2, 1.15], [-0.4, 8.8, 1.2], [0.2, -8.5, 1.2], [-9.2, 11.2, 1.1]]) {
    L.prop('lm_fern', fx, 0, fz, 0, { s: fs, n: 7 });
  }

  // Original Czech crash-site joke signs (all mounted flush on hull!)
  L.sign(-9.2, 2.55, 2.32, 2, 5.0, 0.56, 'KVAK AIR 04 – PŘISTÁNÍ NA PRVNÍ DOBROU', '#1d3557', '#ffd166');
  L.sign(6.6, 2.55, 2.32, 2, 5.2, 0.56, 'NOUZOVÝ VÝCHOD – KDYŽ SE TRUP ROZPADNE', '#c8372d', '#ffffff');
  L.sign(6.6, 2.55, -2.32, 0, 4.6, 0.54, 'ČERNÁ SKŘÍŇKA – UŽ JE ZELENÁ', '#243d2c', '#ffe8a3');
  L.sign(-6.8, 2.55, -2.32, 0, 4.8, 0.54, 'NÁKLAD: BANÁNY A NÁHRADNÍ KŘÍDLO', '#5a341c', '#ffe49e');
}

// ---------------------------------------------------------------------------
// 13. JUNGLE — Rope-Bridge Tree Village (w: 34, d: 30, h: 17.5)
// ---------------------------------------------------------------------------
function buildTreeVillage(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const WOOD = 0x8f6038, DARK = 0x5c3c24, THATCH = 0x7d8a4a, BAMBOO = 0xa8824c;

  // THREE COLOSSAL ORGANIC KAPOK / BANYAN TREE TRUNKS WITH BUTTRESS ROOTS & CANOPY CROWNS!
  const trees = [
    [-10.2, 8.2, 1.2, 15.2],  // Tree 1 (SW — Platform 1 at y = 3.6 m, clear of Flight 2 & Hut 1!)
    [10.4, 7.6, 1.4, 15.8],   // Tree 2 (SE — Platform 2 at y = 5.4 m)
    [0, -10.8, 1.6, 17.0],    // Tree 3 (North Mother Tree — Platform 3 at y = 7.2 m)
  ];
  for (const [tx, tz, tr, th] of trees) {
    L.prop('lm_giant_trunk', tx, 0, tz, 0, { r: tr, h: th });
    L.cyl(tx, tz, 0, th, tr * 0.96, 'wood');
  }

  // GROUND-LEVEL VILLAGE TRADING LODGE (x in [-3.4, 3.4], z in [4.8, 10.6], y = 0..3.1) — 3 Roofed Ground Entrances!
  L.box(-3.2, 0.0, 5.0, 3.2, 0.03, 10.4, 'wood', 0x7a5230, { noCol: true });
  L.wallX(-3.4, 3.4, 10.45, 0, 3.1, 0.3, [[-1.2, 1.2, 0, 2.4]], 'wood', WOOD); // South entrance
  L.wallX(-3.4, 3.4, 4.95, 0, 3.1, 0.3, [[-1.2, 1.2, 0, 2.4]], 'wood', WOOD);  // North clearing entrance
  L.wallZ(-3.25, 5.1, 10.3, 0, 3.1, 0.3, [[6.8, 8.8, 0, 2.4]], 'wood', WOOD);  // West stair-side door
  L.box(3.1, 0, 5.1, 3.4, 3.1, 10.3, 'wood', WOOD);
  L.box(-3.8, 2.95, 4.4, 3.8, 3.22, 11.0, 'wood', THATCH, { top: ['moss', 0x567d38] }); // double-sided overhanging roof!
  L.prop('lm_window', 3.42, 1.1, 7.7, 3, { w: 1.8, h: 1.3, d: 0.16, style: 'rect', lit: true });
  L.prop('lm_window', 3.08, 1.1, 7.7, 1, { w: 1.8, h: 1.3, d: 0.14, style: 'rect', lit: true });
  L.thing('lm_furniture', 2.2, 0, 7.7, 1, [3.2, 1.05, 0.9], 'wood', { kind: 'bar', c: 0x6e4a2b, w: 3.1 });
  L.crate(-2.2, 0, 5.8, 0.85);
  L.prop('lm_lantern', 0, 2.95, 7.7, 0, { style: 'pendant', drop: 0.55 });
  // Ground Village Campfire Clearing (centre z = -1.5)
  L.thing('lm_campfire', 0, 0, -1.5, 0, [1.4, 1.2, 1.4], 'stone', {});
  L.bench(-2.6, 0, -1.5, 3);
  L.bench(2.6, 0, -1.5, 1);

  // PLATFORM 1 (Tree 1 SW: main deck x in [-11.8, -4.2], z in [2.0, 10.2] + Flight 2 arrival deck x in [-13.8, -11.8], z in [2.0, 4.4] — zero slab over Flight 2!)
  L.box(-11.8, 3.35, 2.0, -4.2, 3.6, 10.2, 'wood', WOOD);
  L.box(-13.8, 3.35, 2.0, -11.8, 3.6, 4.4, 'wood', WOOD);
  // 2-Flight L-Shaped Timber Staircase up to Platform 1 (Flight 1: x = -4.2 -> -11.8, z = 10.4..12.4; Flight 2: x = -13.8..-11.8, z = 10.4 -> 4.4!)
  L.ramp(-11.8, 0, 10.4, -4.2, 1.8, 12.4, 'x-', 'wood', BAMBOO, { steps: true });
  L.prop('lm_ramp_underside', -8.0, 0, 11.4, 1, { w: 2.0, l: 7.6, h: 1.8, mat: 'wood', c: DARK, elevated: false });
  L.box(-13.8, 1.6, 10.4, -11.8, 1.8, 12.4, 'wood', WOOD);
  L.ramp(-13.8, 1.8, 4.4, -11.8, 3.6, 10.4, 'z-', 'wood', BAMBOO, { steps: true });
  L.prop('lm_ramp_underside', -12.8, 1.8, 7.4, 0, { w: 2.0, l: 6.0, h: 1.8, mat: 'wood', c: DARK, elevated: true });
  // Platform 1 Perimeter Railings (Flight 2 arrival at z = 2.0..4.4, Bridge 1 at z = 3.2..5.2, Bridge 3 at x = -6.8..-4.8 wide open!)
  L.box(-11.8, 3.6, 10.02, -4.2, 4.65, 10.2, 'wood', DARK);
  L.box(-11.8, 3.6, 4.4, -11.62, 4.65, 10.02, 'wood', DARK);
  L.box(-13.8, 3.6, 2.0, -13.62, 4.65, 4.4, 'wood', DARK);
  L.box(-13.8, 3.6, 2.0, -6.8, 4.65, 2.18, 'wood', DARK);
  L.box(-4.38, 3.6, 5.2, -4.2, 4.65, 10.02, 'wood', DARK);
  // Hut 1 on Platform 1 (x in [-8.4, -4.6], z in [5.8, 9.6], y = 3.6..6.6)
  L.wallX(-8.4, -4.6, 5.95, 3.6, 6.6, 0.3, [[-7.4, -5.6, 3.6, 5.9]], 'wood', WOOD); // North door
  L.box(-8.4, 3.6, 6.1, -8.1, 6.6, 9.6, 'wood', WOOD);
  L.box(-4.9, 3.6, 6.1, -4.6, 6.6, 9.6, 'wood', WOOD);
  L.box(-8.1, 3.6, 9.3, -4.9, 6.6, 9.6, 'wood', WOOD);
  L.box(-8.8, 6.5, 5.4, -4.2, 6.82, 10.0, 'wood', THATCH, { top: ['moss', 0x567d38] });
  L.prop('lm_window', -6.5, 4.6, 9.62, 2, { w: 1.5, h: 1.2, d: 0.16, style: 'rect', lit: true });
  L.prop('lm_window', -6.5, 4.6, 9.28, 0, { w: 1.5, h: 1.2, d: 0.14, style: 'rect', lit: true });
  L.thing('lm_bedroll', -6.5, 3.6, 8.2, 0, [1.85, 0.36, 0.85], 'cloth', { c: 0xc8372d });
  L.prop('lm_lantern', -6.5, 6.5, 7.6, 0, { style: 'pendant', drop: 0.55 });

  // ROPE BRIDGE 1 (Platform 1 East y = 3.6 -> Platform 2 West y = 5.4: x = -4.2..4.2, z in [3.2, 5.2], slope 0.214!)
  L.prop('lm_rope_bridge', -4.2, 3.6, 4.2, 3, { l: 8.4, h: 1.8, w: 2.0 });
  L.rampCol(-4.2, 3.6, 3.2, 4.2, 5.4, 5.2, 'x+', 'wood');

  // PLATFORM 2 (Tree 2 SE: x in [4.2, 13.2], z in [2.0, 10.2], y = 5.15..5.4) + Guard Hut 2!
  L.box(4.2, 5.15, 2.0, 13.2, 5.4, 10.2, 'wood', WOOD);
  // Platform 2 Perimeter Railings (leaving Bridge 1 West z = 3.2..5.2 & Bridge 2 North x = 5.8..7.8 open!)
  L.box(4.2, 5.4, 10.02, 13.2, 6.45, 10.2, 'wood', DARK);
  L.box(13.02, 5.4, 2.0, 13.2, 6.45, 10.02, 'wood', DARK);
  L.box(4.2, 5.4, 5.2, 4.38, 6.45, 10.02, 'wood', DARK);
  L.box(4.2, 5.4, 2.0, 5.8, 6.45, 2.18, 'wood', DARK);
  L.box(7.8, 5.4, 2.0, 13.02, 6.45, 2.18, 'wood', DARK);
  // Hut 2 on Platform 2 (x in [4.8, 8.8], z in [5.8, 9.6], y = 5.4..8.4)
  L.wallX(4.8, 8.8, 5.95, 5.4, 8.4, 0.3, [[5.9, 7.7, 5.4, 7.7]], 'wood', WOOD);
  L.box(4.8, 5.4, 6.1, 5.1, 8.4, 9.6, 'wood', WOOD);
  L.box(8.5, 5.4, 6.1, 8.8, 8.4, 9.6, 'wood', WOOD);
  L.box(5.1, 5.4, 9.3, 8.5, 8.4, 9.6, 'wood', WOOD);
  L.box(4.4, 8.3, 5.4, 9.2, 8.62, 10.0, 'wood', THATCH, { top: ['moss', 0x567d38] });
  L.prop('lm_window', 6.8, 6.4, 9.62, 2, { w: 1.5, h: 1.2, d: 0.16, style: 'rect', lit: true });
  L.prop('lm_window', 6.8, 6.4, 9.28, 0, { w: 1.5, h: 1.2, d: 0.14, style: 'rect', lit: true });
  L.thing('lm_furniture', 6.8, 5.4, 8.2, 0, [2.0, 0.95, 0.8], 'wood', { kind: 'desk', c: 0x6e4a2b });
  L.prop('lm_lantern', 6.8, 8.3, 7.6, 0, { style: 'pendant', drop: 0.55 });

  // ROPE BRIDGE 2 (Platform 2 North y = 5.4 -> Platform 3 South y = 7.2: x in [5.8, 7.8], z = 2.0 -> -5.2, slope 0.25!)
  L.prop('lm_rope_bridge', 6.8, 5.4, 2.0, 0, { l: 7.2, h: 1.8, w: 2.0 });
  L.rampCol(5.8, 5.4, -5.2, 7.8, 7.2, 2.0, 'z-', 'wood');

  // ROPE BRIDGE 3 (Platform 1 North y = 3.6 -> Platform 3 West y = 7.2: x in [-6.8, -4.8], z = 2.0 -> -5.2, slope 0.50!)
  L.prop('lm_rope_bridge', -5.8, 3.6, 2.0, 0, { l: 7.2, h: 3.6, w: 2.0 });
  L.rampCol(-6.8, 3.6, -5.2, -4.8, 7.2, 2.0, 'z-', 'wood');

  // PLATFORM 3 — HIGHEST CHIEF'S TREEHOUSE (Tree 3 North: x in [-7.6, 8.4], z in [-11.6, -5.2], y = 6.95..7.2)
  L.box(-7.6, 6.95, -11.6, 8.4, 7.2, -5.2, 'wood', WOOD);
  // Perimeter Railings (leaving Bridge 2 x = 5.8..7.8 & Bridge 3 x = -6.8..-4.8 open!)
  L.box(-7.6, 7.2, -11.6, 8.4, 8.25, -11.42, 'wood', DARK);
  L.box(-7.6, 7.2, -11.42, -7.42, 8.25, -5.2, 'wood', DARK);
  L.box(8.22, 7.2, -11.42, 8.4, 8.25, -5.2, 'wood', DARK);
  L.box(-4.8, 7.2, -5.38, 5.8, 8.25, -5.2, 'wood', DARK);
  // Chief's Longhouse Hut 3 (x in [-4.0, 4.4], z in [-9.2, -5.6], y = 7.2..10.4) — East & West Portals + Totem Throne!
  L.wallZ(-3.85, -9.0, -5.8, 7.2, 10.4, 0.3, [[-8.2, -6.4, 7.2, 9.6]], 'wood', WOOD); // West portal
  L.wallZ(4.25, -9.0, -5.8, 7.2, 10.4, 0.3, [[-8.2, -6.4, 7.2, 9.6]], 'wood', WOOD);  // East portal
  L.box(-4.0, 7.2, -9.2, 4.4, 10.4, -8.9, 'wood', WOOD);
  L.box(-4.0, 7.2, -5.9, 4.4, 10.4, -5.6, 'wood', WOOD);
  // Double-sided pitched palm thatch roof on Chief's Longhouse (using mat: 'wood', ZERO snow!)
  L.ramp(-4.6, 10.4, -9.6, 4.8, 12.6, -7.4, 'z+', 'wood', THATCH, { side: ['wood', WOOD] });
  L.ramp(-4.6, 10.4, -7.4, 4.8, 12.6, -5.2, 'z-', 'wood', THATCH, { side: ['wood', WOOD] });
  L.prop('lm_roof_underside', 0.1, 10.34, -7.4, 0, { w: 9.0, l: 4.2, h: 2.15, ridge: 'x', c: 0x5c4228, gableC: WOOD, beamC: DARK, trusses: 3 });
  L.prop('lm_window', 0.2, 8.2, -5.58, 2, { w: 2.2, h: 1.3, d: 0.16, style: 'rect', lit: true });
  L.prop('lm_window', 0.2, 8.2, -5.92, 0, { w: 2.2, h: 1.3, d: 0.14, style: 'rect', lit: true });
  L.thing('lm_totem_throne', 0.2, 7.2, -8.25, 2, [1.4, 2.2, 0.95], 'wood', {});
  L.prop('lm_wall_gear', -2.4, 8.4, -8.88, 2, { kind: 'map' });
  L.prop('lm_lantern', 0.2, 10.34, -7.4, 0, { style: 'pendant', drop: 0.7 });

  // Jungle Vines & Ground Ferns (zero snow!)
  L.prop('lm_vine_curtain', -8.8, 3.35, 10.22, 2, { w: 5.2, h: 2.4, n: 7 });
  L.prop('lm_vine_curtain', 8.8, 5.15, 10.22, 2, { w: 5.2, h: 2.8, n: 7 });
  L.prop('lm_vine_curtain', 0.2, 6.95, -5.18, 2, { w: 6.4, h: 3.0, n: 8 });
  for (const [fx, fz, fs] of [[-14.5, 4.2, 1.2], [14.5, 4.2, 1.2], [-6.5, -6.8, 1.2], [6.5, -6.8, 1.15], [-4.8, 13.2, 1.1], [5.8, 12.2, 1.2], [0, -6.2, 1.1]]) {
    L.prop('lm_fern', fx, 0, fz, 0, { s: fs, n: 7 });
  }

  // Original Czech tree-village joke signs
  L.sign(0, 2.75, 10.65, 2, 5.4, 0.56, 'VĚTVOV – NADMOŘSKÁ VÝŠKA 7 METRŮ', '#4a2e18', '#ffe49e');
  L.sign(0, 2.75, 4.75, 0, 5.2, 0.54, 'OBCHOD S BANÁNY – ČERSTVÉ Z VĚTVE', '#243d2c', '#ffd166');
  L.sign(0.2, 10.05, -5.54, 2, 5.2, 0.54, 'NÁČELNÍKOVA CHÝŠE – BOTY DOLŮ', '#5a2818', '#ffe49e');
  L.sign(6.8, 7.95, 5.75, 0, 4.2, 0.5, 'MOST – MAX 3 LOVCI NEBO 1 MEDVĚD', '#3b2e1c', '#ffd166');
}

// ---------------------------------------------------------------------------
// 14. JUNGLE — Jungle Research Camp (w: 32, d: 26, h: 15)
// ---------------------------------------------------------------------------
function buildCamp(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const OLIVE = 0x5c6e4b, CANVAS = 0xc9bc98, LAB = 0x3f6b6e, WOOD = 0x7a5230, DARK = 0x4b3220;

  // 1. CORRUGATED STEEL CONTAINER FIELD LAB (NW: x in [-12.6, -2.6], z in [-8.6, -2.6], y = 0..3.4, ZERO snow!)
  L.box(-12.4, 0.0, -8.4, -2.8, 0.03, -2.8, 'concrete', 0xc2c6ca, { noCol: true });
  L.wallX(-12.6, -2.6, -2.75, 0, 3.4, 0.3, [[-8.6, -6.6, 0, 2.5]], 'metal', LAB);  // South lab door
  L.wallZ(-2.75, -8.4, -2.8, 0, 3.4, 0.3, [[-6.6, -4.6, 0, 2.5]], 'metal', LAB);   // East lab door
  L.box(-12.6, 0, -8.6, -2.6, 3.4, -8.3, 'metal', LAB);
  L.box(-12.6, 0, -8.3, -12.3, 3.4, -2.9, 'metal', LAB);
  L.box(-12.8, 3.2, -8.8, -2.4, 3.5, -2.4, 'metal', 0x35585b, { top: ['moss', 0x4c7432] }); // double-sided mossy roof!
  // Clean white lab interior wall panels + matching exterior & interior windows!
  L.prop('lm_stairwell_wall', -7.6, 0, -8.28, 2, { w: 9.4, h: 3.15, bandH: 1.0, lowC: 0x4e6c70, hiC: 0xebeef0, stripeC: 0xd9a126 });
  L.prop('lm_stairwell_wall', -12.28, 0, -5.6, 3, { w: 5.4, h: 3.15, bandH: 1.0, lowC: 0x4e6c70, hiC: 0xebeef0, stripeC: 0xd9a126 });
  for (const wx of [-10.4, -4.8]) {
    L.prop('lm_window', wx, 1.2, -2.58, 2, { w: 1.8, h: 1.35, d: 0.16, style: 'rect', lit: true });
    L.prop('lm_window', wx, 1.2, -2.92, 0, { w: 1.8, h: 1.35, d: 0.14, style: 'rect', lit: true });
    L.prop('lm_window', wx, 1.2, -8.62, 0, { w: 1.8, h: 1.35, d: 0.16, style: 'rect', lit: true });
    L.prop('lm_window', wx, 1.2, -8.26, 2, { w: 1.8, h: 1.35, d: 0.14, style: 'rect', lit: true });
  }
  // Lab Interior: Glowing Bio-Specimen Tables, Control Console, Bookshelf & Strip Lights!
  L.thing('lm_specimen_table', -9.6, 0, -7.5, 2, [2.3, 1.2, 0.85], 'metal', { w: 2.3 });
  L.thing('lm_specimen_table', -5.4, 0, -7.5, 2, [2.3, 1.2, 0.85], 'metal', { w: 2.3 });
  L.thing('lm_control_desk', -11.5, 0, -5.6, 3, [2.2, 1.05, 0.85], 'metal', { w: 2.2, c: 0x3b4856 });
  L.prop('lm_lantern', -9.6, 3.2, -5.6, 0, { style: 'strip', len: 1.8 });
  L.prop('lm_lantern', -5.6, 3.2, -5.6, 0, { style: 'strip', len: 1.8 });

  // 2. LARGE COMMAND CANVAS TENT (SW: x in [-12.6, -3.4], z in [2.6, 9.6], y = 0..4.5) — Authentic Canvas Tent with Guy Ropes & Rolled Flaps!
  L.box(-12.3, 0.0, 2.9, -3.7, 0.03, 9.3, 'wood', 0x7d684c, { noCol: true });
  L.prop('lm_expedition_tent', -8.0, 0, 6.1, 0, {
    w: 9.2, d: 7.0, eave: 2.55, peak: 4.45, canvas: CANVAS, roofC: OLIVE,
    doors: [{ side: 'n', pos: 0, w: 2.4 }, { side: 'e', pos: 0, w: 2.2 }],
  });
  // Thin canvas wall & roof colliders matching lm_expedition_tent openings (North door x = -9.2..-6.8, East door z = 5.0..7.2)
  L.solid(-12.6, 0, 2.52, -9.2, 2.55, 2.72, 'wood');
  L.solid(-6.8, 0, 2.52, -3.4, 2.55, 2.72, 'wood');
  L.solid(-3.52, 0, 2.72, -3.32, 2.55, 5.0, 'wood');
  L.solid(-3.52, 0, 7.2, -3.32, 2.55, 9.6, 'wood');
  L.solid(-12.6, 0, 9.48, -3.4, 2.55, 9.68, 'wood');
  L.solid(-12.68, 0, 2.72, -12.48, 2.55, 9.48, 'wood');
  L.solid(-12.6, 2.55, 2.6, -3.4, 4.45, 9.6, 'wood');
  // Command Tent Interior: Giant Jungle Map Board, Specimen Table, Radio Desk, Crates & Hanging Lanterns!
  L.thing('lm_map_board', -8.0, 0, 8.7, 0, [2.4, 2.2, 0.4], 'wood', { w: 2.4, h: 1.45 });
  L.thing('lm_specimen_table', -11.5, 0, 6.1, 3, [2.3, 1.2, 0.85], 'metal', { w: 2.3 });
  L.thing('lm_furniture', -5.4, 0, 8.4, 0, [2.1, 0.95, 0.8], 'wood', { kind: 'desk', c: 0x6e4a2b });
  L.crate(-11.4, 0, 8.4, 0.95);
  L.prop('lm_lantern', -9.8, 4.2, 6.1, 0, { style: 'pendant', drop: 0.8 });
  L.prop('lm_lantern', -6.2, 4.2, 6.1, 0, { style: 'pendant', drop: 0.8 });

  // 3. LARGE EXPEDITION BUNK & MESS TENT (SE: x in [3.4, 12.0], z in [3.0, 9.6], y = 0..4.5) — Authentic Canvas Tent!
  L.box(3.7, 0.0, 3.3, 11.7, 0.03, 9.3, 'wood', 0x7d684c, { noCol: true });
  L.prop('lm_expedition_tent', 7.7, 0, 6.3, 0, {
    w: 8.6, d: 6.6, eave: 2.55, peak: 4.45, canvas: CANVAS, roofC: OLIVE,
    doors: [{ side: 'w', pos: 0, w: 2.2 }, { side: 'n', pos: -0.1, w: 2.4 }],
  });
  // Thin canvas wall & roof colliders matching openings (West door z = 5.2..7.4, North door x = 6.4..8.8)
  L.solid(3.32, 0, 3.0, 3.52, 2.55, 5.2, 'wood');
  L.solid(3.32, 0, 7.4, 3.52, 2.55, 9.6, 'wood');
  L.solid(3.52, 0, 2.92, 6.4, 2.55, 3.12, 'wood');
  L.solid(8.8, 0, 2.92, 12.0, 2.55, 3.12, 'wood');
  L.solid(3.52, 0, 9.48, 12.0, 2.55, 9.68, 'wood');
  L.solid(11.88, 0, 3.12, 12.08, 2.55, 9.48, 'wood');
  L.solid(3.4, 2.55, 3.0, 12.0, 4.45, 9.6, 'wood');
  // Bunk & Mess Tent Interior: 2 Camp Bedrolls, Mess Table, Bookshelf, Supply Crates & Hanging Lanterns
  L.thing('lm_bedroll', 10.4, 0, 4.8, 1, [1.9, 0.36, 0.9], 'cloth', { c: 0x8f2d24 });
  L.thing('lm_bedroll', 10.4, 0, 7.8, 1, [1.9, 0.36, 0.9], 'cloth', { c: 0x2f6b4b });
  L.thing('lm_furniture', 6.8, 0, 7.6, 0, [1.5, 0.78, 1.5], 'wood', { kind: 'cafe_table', c: 0xa87747 });
  L.crate(4.6, 0, 8.4, 0.95);
  L.prop('lm_lantern', 6.2, 4.2, 6.3, 0, { style: 'pendant', drop: 0.8 });
  L.prop('lm_lantern', 9.2, 4.2, 6.3, 0, { style: 'pendant', drop: 0.8 });

  // 4. EXPEDITION TIMBER WATCHTOWER (NE: x in [5.2, 10.6], z in [-9.2, -3.8], platform y = 6.0 m!)
  for (const sx of [5.4, 10.4]) for (const sz of [-9.0, -4.0]) L.box(sx - 0.22, 0, sz - 0.22, sx + 0.22, 9.2, sz + 0.22, 'wood', DARK);
  L.box(5.2, 5.75, -9.2, 10.6, 6.0, -3.8, 'wood', WOOD); // 6.0 m watchtower deck
  // 2-Flight Switchback Timber Staircase (South-East of Watchtower: Flight 1 y = 0 -> 3.0; Flight 2 y = 3.0 -> 6.0!)
  L.ramp(10.6, 0, -9.4, 12.6, 3.0, -3.4, 'z-', 'wood', 0x9c6e42, { steps: true });
  L.prop('lm_ramp_underside', 11.6, 0, -6.4, 0, { w: 2.0, l: 6.0, h: 3.0, mat: 'wood', c: DARK, elevated: false });
  L.box(10.6, 2.8, -11.4, 14.6, 3.0, -9.4, 'wood', WOOD); // 3.0 m mid-landing
  L.ramp(12.6, 3.0, -9.4, 14.6, 6.0, -3.4, 'z+', 'wood', 0x9c6e42, { steps: true });
  L.prop('lm_ramp_underside', 13.6, 3.0, -6.4, 2, { w: 2.0, l: 6.0, h: 3.0, mat: 'wood', c: DARK, elevated: true });
  L.box(10.6, 5.75, -3.4, 14.6, 6.0, -1.6, 'wood', WOOD); // 6.0 m upper arrival landing
  // Watchtower Perimeter Railings (leaving East arrival x = 10.6, z = -3.8..-1.6 open? Wait: deck ends at z = -3.8 -> connect landing to deck at x = 8.4..10.6, z = -3.8..-1.6!)
  L.box(8.4, 5.75, -3.8, 10.6, 6.0, -1.6, 'wood', WOOD); // bridge from upper landing onto watchtower South-East!
  L.box(5.2, 6.0, -9.2, 10.6, 7.05, -9.02, 'wood', DARK);
  L.box(5.2, 6.0, -9.02, 5.38, 7.05, -3.8, 'wood', DARK);
  L.box(5.2, 6.0, -3.98, 8.4, 7.05, -3.8, 'wood', DARK);
  L.box(10.42, 6.0, -9.02, 10.6, 7.05, -3.8, 'wood', DARK);
  // Double-sided corrugated metal watchtower roof (mat: 'metal', ZERO snow!) + lookout desk & lantern
  L.ramp(4.8, 9.2, -9.6, 11.0, 10.8, -6.5, 'z+', 'metal', 0x5c6872, { side: ['wood', WOOD] });
  L.ramp(4.8, 9.2, -6.5, 11.0, 10.8, -3.4, 'z-', 'metal', 0x5c6872, { side: ['wood', WOOD] });
  L.prop('lm_roof_underside', 7.9, 9.14, -6.5, 0, { w: 5.8, l: 5.8, h: 1.54, ridge: 'x', mat: 'metal', gableMat: 'wood', c: 0x3b444e, gableC: WOOD, beamC: DARK, trusses: 3 });
  L.thing('lm_furniture', 6.4, 6.0, -7.6, 2, [2.1, 0.95, 0.8], 'wood', { kind: 'desk', c: 0x6e4a2b });
  L.prop('lm_lantern', 7.9, 9.14, -6.5, 0, { style: 'pendant', drop: 0.7 });

  // 5. DIESEL GENERATOR, 15 m RADIO MAST (clear of watchtower stair!), CAMPFIRE & EXPEDITION YARD COVER!
  L.thing('lm_generator', 1.4, 0, -7.8, 2, [2.5, 1.5, 1.45], 'metal', {});
  L.barrel(3.4, 0, -8.0, 0xc8372d);
  L.barrel(3.4, 0, -7.1, 0x3b6ea8);
  L.prop('lm_radio_mast', 1.4, 0, -10.8, 0, { h: 15.0 });
  L.solid(0.4, 0, -11.8, 2.4, 14.5, -9.8, 'metal');
  L.thing('lm_bookshelf', 8.6, 0, 8.95, 0, [1.8, 2.1, 0.48], 'wood', { w: 1.8, h: 2.1 });
  L.prop('lm_wall_gear', -12.24, 1.55, -7.0, 3, { kind: 'map' });
  L.prop('lm_wall_gear', -12.24, 1.55, -4.2, 3, { kind: 'tools' });
  L.thing('lm_campfire', 0, 0, 5.8, 0, [1.4, 1.2, 1.4], 'stone', {});
  L.bench(0, 0, 3.6, 2);
  L.crate(-1.2, 0, 1.2, 1.0);
  L.crate(1.8, 0, -1.2, 0.95);
  L.crate(2.6, 0, -3.4, 0.9); // strictly clear (>5 m) of Lab East door (-2.75, -5.6)!
  L.garland([-3.5, 3.2, 2.8], [3.5, 3.2, 3.2], 0.45);
  L.garland([-2.6, 3.3, -2.8], [5.4, 6.1, -4.0], 0.65);

  // Jungle Dress: overhanging lab vines & perimeter ferns (zero snow!)
  L.prop('lm_vine_curtain', -7.6, 3.45, -2.38, 2, { w: 5.4, h: 1.6, n: 7 });
  L.prop('lm_vine_curtain', -7.6, 3.45, -8.82, 0, { w: 6.0, h: 2.2, n: 8 });
  for (const [fx, fz, fs] of [[-14.5, -9.5, 1.25], [-14.5, 10.5, 1.2], [14.5, 10.5, 1.2], [14.5, -1.0, 1.15], [0, 11.2, 1.2], [-2.5, -11.0, 1.15], [8.5, -11.2, 1.2], [-14.2, 0.5, 1.15]]) {
    L.prop('lm_fern', fx, 0, fz, 0, { s: fs, n: 7 });
  }

  // Original Czech expedition camp joke signs (all solidly mounted, zero floating!)
  L.sign(-7.6, 3.15, -2.56, 2, 5.4, 0.56, 'LABORATOŘ – NEOLIZUJTE ŽÁBY', '#1f4d4f', '#ffe49e');
  L.sign(-8.0, 2.55, 2.16, 0, 5.0, 0.48, 'VÝZKUMNÝ TÁBOR DŽUNGLE-7', '#3b4a2b', '#ffd166');
  L.sign(7.9, 6.75, -3.74, 2, 4.6, 0.52, 'HLÍDKA – SLEDUJEME KOMÁRY', '#5a341c', '#ffe49e');
  L.sign(1.4, 0.92, -7.16, 2, 2.1, 0.42, 'GENERÁTOR – UTÍKEJ!', '#d9a126', '#1c1d20');
}

// ---------------------------------------------------------------------------
// 15. JUNGLE — Giant Sculpted Idol Head with Cave & Crown (w: 28, d: 30, h: 17.5)
// ---------------------------------------------------------------------------
function buildIdol(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const STONE = 0x8b8676, DARK = 0x625e52, MOSS_TOP = { top: ['moss', 0x4d7a34] };

  // MONUMENTAL ORGANIC SCULPTED STONE IDOL HEAD SHELL (faces +Z south, readable from 60 m!)
  L.prop('lm_idol_head', 0, 0, 0, 0, { c: STONE });

  // Rough stone cave floor (visual)
  L.box(-6.6, 0.0, -7.4, 6.6, 0.03, 7.2, 'stone', DARK, { noCol: true });

  // GROUND & UPPER CAVE SHELL (flush x in [-7.2, 7.2], z in [-7.8, 7.5] from y = 0..10.8 — ZERO temple/jaw slits!)
  // Open Fanged Stone Mouth Entrance on South (z = 7.25, x in [-2.2, 2.2], y = 0..3.4!)
  L.wallX(-7.2, 7.2, 7.25, 0, 3.6, 0.5, [[-2.2, 2.2, 0, 3.4]], 'stone', STONE);
  // Back Cave Exit on North (z = -7.55, x in [-1.6, 1.6], y = 0..3.0!)
  L.wallX(-7.2, 7.2, -7.55, 0, 3.6, 0.5, [[-1.6, 1.6, 0, 3.0]], 'stone', STONE);
  // West Cave Wall with Secret Fissure Exit (x = -6.95, z in [-5.2, -3.0], y = 0..2.9!)
  L.wallZ(-6.95, -7.3, 7.0, 0, 3.6, 0.5, [[-5.2, -3.0, 0, 2.9]], 'stone', STONE);
  // East Cave Wall
  L.box(6.7, 0, -7.3, 7.2, 3.6, 7.0, 'stone', STONE);
  // Interior Stone Cave Divider Arch separating Mouth Vestibule (z > -1.0) & Back Sanctum (z < -1.0)
  L.wallX(-6.7, 4.0, -1.0, 0, 3.35, 0.5, [[-2.4, 2.4, 0, 3.0]], 'stone', DARK);

  // MID & UPPER HEAD SHELL WALLS (y = 3.6..10.8, flush with ground shell so zero gaps show at y = 4.8 m!)
  L.box(-7.2, 3.6, 7.0, 7.2, 10.8, 7.5, 'stone', STONE);    // Front face backing nose & eyes
  L.box(-7.2, 3.6, -7.8, 7.2, 10.8, -7.3, 'stone', STONE);  // Back of head
  L.box(-7.2, 3.6, -7.3, -6.7, 10.8, 7.0, 'stone', STONE);  // West temple wall
  L.box(6.7, 3.6, -7.3, 7.2, 10.8, 7.0, 'stone', STONE);    // East temple wall
  // Interior glowing eye-socket viewing windows on the Eye Chamber (y = 7.2..10.8) so glowing eyes exist INSIDE too!
  for (const s of [-1, 1]) {
    L.prop('lm_window', s * 3.2, 8.1, 6.98, 0, { w: 2.0, h: 1.4, d: 0.16, style: 'rect', lit: true, c: 0x4ef0a8 });
  }

  // THREE ACCESSIBLE CAVE FLOORS & WINDING INTERIOR CAVE STAIRWAY UP TO THE CROWN (y = 0 -> 3.6 -> 7.2 -> 10.8 m!)
  // Floor 1 Ceiling / Mid-Cave Deck (y = 3.35..3.6) with East stair hole [4.0, -1.4, 6.7, 5.4]
  L.slab(-6.7, -7.3, 6.7, 7.0, 3.35, 3.6, [4.0, -1.4, 6.7, 5.4], 'stone', DARK);
  // Flight 1 (East cave wall: x in [4.2, 6.4], z = 5.2 -> -1.4, y = 0..3.6, slope 0.545!)
  L.ramp(4.2, 0, -1.4, 6.4, 3.6, 5.2, 'z-', 'stone', 0x7d7868, { steps: true });
  L.prop('lm_ramp_underside', 5.3, 0, 1.9, 0, { w: 2.2, l: 6.6, h: 3.6, mat: 'stone', c: DARK, elevated: false });

  // Floor 2 Ceiling / Eye-Level Chamber Deck (y = 6.95..7.2) with North stair hole [-3.4, -6.8, 3.4, -4.4]
  L.slab(-6.7, -7.3, 6.7, 7.0, 6.95, 7.2, [-3.4, -6.8, 3.4, -4.4], 'stone', DARK);
  // Flight 2 (North wall: x = 3.4 -> -3.2, z in [-6.7, -4.5], y = 3.6..7.2, slope 0.545!)
  L.ramp(-3.2, 3.6, -6.7, 3.4, 7.2, -4.5, 'x-', 'stone', 0x7d7868, { steps: true });
  L.prop('lm_ramp_underside', 0.1, 3.6, -5.6, 1, { w: 2.2, l: 6.6, h: 3.6, mat: 'stone', c: DARK, elevated: true });
  L.box(3.82, 3.6, -1.4, 4.0, 4.65, 5.4, 'stone', DARK); // Floor 2 stair-hole rail

  // Floor 3 Ceiling / ACCESSIBLE CROWN TERRACE (y = 10.55..10.8) with West stair hatch [-6.2, -4.2, -3.8, 2.4]
  L.slab(-6.7, -7.3, 6.7, 7.0, 10.55, 10.8, [-6.2, -4.2, -3.8, 2.4], 'stone', STONE, MOSS_TOP);
  // Flight 3 (West wall: x in [-6.1, -3.9], z = -4.2 -> 2.4, y = 7.2..10.8, slope 0.545!)
  L.ramp(-6.1, 7.2, -4.2, -3.9, 10.8, 2.4, 'z+', 'stone', 0x7d7868, { steps: true });
  L.prop('lm_ramp_underside', -5.0, 7.2, -0.9, 2, { w: 2.2, l: 6.6, h: 3.6, mat: 'stone', c: DARK, elevated: true });
  L.box(-3.4, 7.2, -4.4, 3.4, 8.25, -4.22, 'stone', DARK); // Eye-Chamber stair-hole rail

  // CROWN TERRACE CARVED STONE HEADDRESS BATTLEMENTS & FIRE BOWLS (y = 10.8..12.1)
  L.box(-7.2, 10.8, -7.8, 7.2, 12.1, -7.2, 'stone', STONE, MOSS_TOP);
  L.box(-7.2, 10.8, 6.9, 7.2, 12.1, 7.5, 'stone', STONE, MOSS_TOP);
  L.box(-7.2, 10.8, -7.2, -6.6, 12.1, 6.9, 'stone', STONE, MOSS_TOP);
  L.box(6.6, 10.8, -7.2, 7.2, 12.1, 6.9, 'stone', STONE, MOSS_TOP);
  L.box(-3.8, 10.8, -4.2, -3.62, 11.85, 2.4, 'stone', DARK); // Crown stair-hatch rail
  for (const [fx, fz] of [[-5.2, 5.2], [4.8, 4.8], [-4.8, -5.2], [4.8, -5.2]]) {
    L.thing('lm_fire_bowl', fx, 10.8, fz, 0, [1.0, 1.1, 1.0], 'stone', { s: 0.95 });
  }
  L.thing('lm_temple_altar', 0, 10.8, -3.2, 2, [2.8, 1.3, 1.8], 'stone', {});

  // CAVE INTERIOR STORYTELLING & LIGHTING ON ALL 3 LEVELS (zero empty rooms!)
  // Ground Mouth Vestibule & Back Sanctum
  L.thing('lm_cave_crystals', -5.6, 0, 5.2, 0, [1.2, 1.4, 1.2], 'stone', { s: 1.1, c: 0x4ef0a8 });
  L.thing('lm_cave_crystals', 5.4, 0, -6.2, 0, [1.2, 1.4, 1.2], 'stone', { s: 1.1, c: 0x52d6ff });
  L.thing('lm_cave_crystals', -5.6, 0, -6.4, 0, [1.2, 1.4, 1.2], 'stone', { s: 1.0, c: 0x4ef0a8 });
  L.thing('lm_fire_bowl', -3.6, 0, 2.2, 0, [1.0, 1.1, 1.0], 'stone', { s: 0.95 });
  L.thing('lm_fire_bowl', 3.4, 0, -4.4, 0, [1.0, 1.1, 1.0], 'stone', { s: 0.95 });
  L.crate(-5.8, 0, 1.6, 0.95);
  L.crate(-5.8, 0, 0.5, 0.85);
  L.prop('lm_glyph_wall', -6.68, 0.3, 3.2, 3, { w: 4.4, h: 2.4 });
  L.prop('lm_glyph_wall', 6.68, 0.3, -4.2, 1, { w: 4.4, h: 2.4 });
  L.prop('lm_glyph_wall', -4.2, 0.3, -7.28, 2, { w: 4.2, h: 2.4 });
  L.prop('lm_glyph_wall', 4.2, 0.3, -7.28, 2, { w: 4.2, h: 2.4 });
  for (const [tx, tz, tq] of [[-3.2, 6.98, 0], [3.2, 6.98, 0], [-3.2, -7.28, 2], [3.2, -7.28, 2], [-3.6, -1.28, 0], [3.6, -0.72, 2]]) {
    L.prop('lm_torch', tx, 1.8, tz, tq);
  }
  // Mid Cave Chamber (y = 3.6)
  L.thing('lm_temple_altar', -4.2, 3.6, 2.2, 3, [1.8, 1.3, 2.6], 'stone', {});
  L.thing('lm_cave_crystals', -4.8, 3.6, -5.2, 0, [1.2, 1.4, 1.2], 'stone', { s: 1.05, c: 0x4ef0a8 });
  L.thing('lm_fire_bowl', 1.6, 3.6, 2.8, 0, [1.0, 1.1, 1.0], 'stone', { s: 0.9 });
  L.prop('lm_glyph_wall', 0, 3.85, 6.98, 0, { w: 5.6, h: 2.4 });
  L.prop('lm_glyph_wall', -6.68, 3.85, -1.8, 3, { w: 4.4, h: 2.4 });
  L.prop('lm_torch', -3.8, 5.3, 6.98, 0);
  L.prop('lm_torch', 3.2, 5.3, 6.98, 0);
  // Eye-Level Chamber (y = 7.2)
  L.thing('lm_cave_crystals', 4.6, 7.2, 3.8, 0, [1.2, 1.4, 1.2], 'stone', { s: 1.05, c: 0x6bffa8 });
  L.thing('lm_furniture', 4.6, 7.2, -1.2, 1, [2.1, 0.95, 0.8], 'wood', { kind: 'desk', c: 0x6e4a2b });
  L.thing('lm_bookshelf', 0, 7.2, 6.62, 0, [1.8, 1.5, 0.48], 'wood', { w: 1.8, h: 1.5 });
  L.prop('lm_glyph_wall', 6.68, 7.45, 0.8, 1, { w: 4.6, h: 2.4 });
  L.prop('lm_glyph_wall', 0, 7.45, -7.28, 2, { w: 5.2, h: 2.4 });
  L.prop('lm_torch', 0, 9.15, 6.98, 0);
  L.prop('lm_torch', 0, 8.9, -7.28, 2);

  // Exterior Jungle Dress: giant vines over brow, sides & back, roots clutching stone cheeks, ferns & exterior fire bowls!
  L.prop('lm_vine_curtain', -4.4, 11.2, 7.75, 2, { w: 3.4, h: 3.2, n: 5 });
  L.prop('lm_vine_curtain', 4.4, 11.2, 7.75, 2, { w: 3.4, h: 3.2, n: 5 });
  L.prop('lm_vine_curtain', 0, 10.8, -8.35, 0, { w: 6.4, h: 3.8, n: 8 });
  L.prop('lm_vine_curtain', -7.85, 10.6, -0.5, 1, { w: 5.2, h: 3.4, n: 6 });
  L.prop('lm_vine_curtain', 7.85, 10.6, -0.5, 3, { w: 5.2, h: 3.4, n: 6 });
  L.prop('lm_roots', -7.6, 0, 5.4, 1, { s: 1.3 });
  L.prop('lm_roots', 7.6, 0, 5.4, 3, { s: 1.3 });
  L.prop('lm_roots', 7.6, 0, -4.5, 3, { s: 1.25 });
  L.prop('lm_roots', 5.2, 0, -8.2, 0, { s: 1.2 });
  L.thing('lm_fire_bowl', -3.4, 0, 9.6, 0, [1.1, 1.2, 1.1], 'stone', { s: 1.05 });
  L.thing('lm_fire_bowl', 3.4, 0, 9.6, 0, [1.1, 1.2, 1.1], 'stone', { s: 1.05 });
  for (const [fx, fz, fs] of [[-9.8, 8.4, 1.25], [9.8, 8.4, 1.25], [-9.6, -8.8, 1.2], [9.6, -8.8, 1.2], [-6.2, 11.8, 1.15], [6.2, 11.8, 1.15]]) {
    L.prop('lm_fern', fx, 0, fz, 0, { s: fs, n: 7 });
  }

  // Original Czech idol-head joke signs (correct grammar, sign clear in front of upper lip!)
  L.sign(0, 4.5, 8.95, 2, 5.6, 0.58, 'BŮH KVAKOTL – VSTUP ÚSTY', '#3b2e1c', '#6bffa8');
  L.sign(0, 3.7, -8.62, 0, 5.4, 0.56, 'ZADNÍ VÝCHOD – KDYBY SE ZAVŘELA PUSA', '#2b4228', '#ffe49e');
  L.sign(0, 11.5, 7.56, 2, 5.2, 0.54, 'KORUNA VLÁDCE – VÝHLED BEZ POPLATKU', '#4a2b18', '#ffd24a');
  L.sign(-3.8, 2.7, 6.94, 0, 4.4, 0.48, 'NEKRMTE HLAVU – UŽ JEDLA TURISTY', '#5a2818', '#ffe49e');
}

// ===========================================================================
// BATCH 4 — DOG PARK (maps: ['dogpark']) — Friendly, colourful, ZERO snow!
// ===========================================================================

// ---------------------------------------------------------------------------
// 16. DOG PARK — Agility Arena with Stands & Commentator Box (w: 36, d: 28, h: 10.5)
// ---------------------------------------------------------------------------
function buildAgility(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const WOOD = 0xc98a4b, DARK = 0x7c4e28, CREAM = 0xf3ecdc, BLUE = 0x3b7bc4, RED = 0xd84c3e, YELLOW = 0xf2c144, TEAL = 0x3e9e8c;

  // Bright park grass arena floor pad + clubhouse timber floor (visual only)
  L.box(-14.6, 0.0, -3.4, 14.6, 0.025, 9.4, 'moss', 0x5ca344, { noCol: true });
  L.box(-11.4, 0.0, -12.0, 11.4, 0.03, -6.2, 'wood', 0xb6824d, { noCol: true });
  L.prop('lm_paw_print', 0, 0.03, -0.4, 0, { flat: true, s: 1.5, c: YELLOW });
  L.prop('lm_paw_print', 0, 0.03, -9.0, 0, { flat: true, s: 1.15, c: TEAL });

  // NORTH GRANDSTAND UNDER-STAND CLUBHOUSE (x in [-11.6, 11.6], z in [-12.4, -6.0], y = 0..3.2, t = 0.4)
  L.wallX(-11.6, 11.6, -12.2, 0, 3.2, 0.4, [[-1.4, 1.4, 0, 2.5]], 'plaster', CREAM);  // North entrance 0
  L.wallX(-11.6, 11.6, -6.2, 0, 3.2, 0.4, [[-1.5, 1.5, 0, 2.5]], 'plaster', CREAM);   // South arena portal 3
  L.wallZ(-11.4, -12.0, -6.4, 0, 3.2, 0.4, [[-9.8, -7.2, 0, 2.5]], 'plaster', CREAM); // West entrance 1 (z = -8.5)
  L.wallZ(11.4, -12.0, -6.4, 0, 3.2, 0.4, [[-9.8, -7.2, 0, 2.5]], 'plaster', CREAM);  // East entrance 2 (z = -8.5)
  // Clubhouse Ceiling / North Stand Upper Deck (y = 2.95..3.20, bottom: true automatically because y > 0.4!)
  L.box(-11.8, 2.95, -12.4, 11.8, 3.2, -5.8, 'wood', WOOD);

  // Two-tone interior wall wainscoting + matching exterior & interior windows on North wall (x = -8.4, -4.6, 4.6, 8.4)
  for (const sx of [-1, 1]) {
    L.prop('lm_stairwell_wall', sx * 6.5, 0.03, -11.98, 2, { w: 9.6, h: 2.9, bandH: 1.15, lowC: TEAL, hiC: CREAM, stripeC: YELLOW, lowMat: 'wood' });
    L.prop('lm_stairwell_wall', sx * 6.5, 0.03, -6.42, 0, { w: 9.6, h: 2.9, bandH: 1.15, lowC: TEAL, hiC: CREAM, stripeC: YELLOW, lowMat: 'wood' });
  }
  for (const wx of [-8.4, -4.6, 4.6, 8.4]) {
    L.prop('lm_window', wx, 1.15, -12.42, 0, { w: 1.7, h: 1.3, d: 0.16, lit: true, c: 0xf7f2e4 });
    L.prop('lm_window', wx, 1.15, -11.98, 2, { w: 1.7, h: 1.3, d: 0.12, lit: true, c: 0xf7f2e4 });
  }
  // North exterior striped awnings & paw emblems (lively back facade, clear of North door x in [-1.4, 1.4]!)
  for (const ax of [-6.5, 6.5]) {
    L.prop('lm_awning', ax, 2.85, -12.4, 0, { w: 6.2, d: 1.2, c: BLUE, c2: CREAM });
    L.prop('lm_paw_print', ax, 1.55, -12.42, 0, { s: 0.9, c: RED });
  }
  // Clubhouse Interior Furnishing (strictly clear of central N-S lane x in [-2.2, 2.2] & E-W aisle z in [-10.0, -7.0]!)
  L.thing('lm_furniture', -6.4, 0, -11.35, 3, [0.86, 1.8, 1.56], 'wood', { kind: 'trophy' });
  L.thing('lm_furniture', 6.4, 0, -11.35, 3, [0.86, 1.8, 1.56], 'wood', { kind: 'trophy' });
  L.thing('lm_furniture', -8.2, 0, -6.95, 0, [2.8, 1.05, 0.88], 'wood', { kind: 'bar', w: 2.8, c: WOOD });
  L.thing('lm_furniture', 8.2, 0, -6.95, 0, [2.8, 1.05, 0.88], 'wood', { kind: 'bar', w: 2.8, c: WOOD });
  L.bench(-4.4, 0, -6.95, 0);
  L.bench(4.4, 0, -6.95, 0);
  L.prop('lm_pet_bowl', -3.6, 0.03, -11.2, 2);
  L.prop('lm_pet_bowl', 3.6, 0.03, -11.2, 2);
  L.prop('lm_notice_board', -3.0, 1.35, -6.44, 0, { w: 1.6, h: 1.05, c: DARK });
  L.prop('lm_poster', 3.0, 1.25, -6.44, 0, { w: 1.1, h: 1.3, c: BLUE, c2: YELLOW, v: 0 });
  for (const lx of [-7.5, -2.6, 2.6, 7.5]) L.prop('lm_lantern', lx, 2.95, -9.1, 0, { style: 'pendant', drop: 0.36 });

  // North Stand Front Bleacher Tiers (split left & right of central arena doorway x in [-2.4, 2.4]!)
  for (const [x0, x1] of [[-11.6, -2.4], [2.4, 11.6]]) {
    L.box(x0, 0, -4.2, x1, 0.55, -3.4, 'wood', BLUE);
    L.box(x0, 0, -5.0, x1, 1.1, -4.2, 'wood', YELLOW);
    L.box(x0, 0, -5.8, x1, 1.65, -5.0, 'wood', BLUE);
  }

  // Twin Outer Stairs up to North Stand Top Deck (y = 0 -> 3.2, slope 3.2/6.6 = 0.485, 2.6 m clear of W/E doors!)
  for (const s of [-1, 1]) {
    const sx0 = s < 0 ? -16.0 : 14.0, sx1 = s < 0 ? -14.0 : 16.0;
    L.ramp(sx0, 0, -10.2, sx1, 3.2, -3.6, 'z-', 'wood', WOOD, { steps: true });
    L.prop('lm_ramp_underside', s * 15.0, 0, -6.9, 0, { w: 2.0, l: 6.6, h: 3.2, mat: 'wood', c: DARK, elevated: false });
    // Top Landing connecting cleanly onto North Stand Deck (z in [-12.4, -10.2], 2.2 m wide!)
    L.box(s < 0 ? -16.0 : 11.8, 2.95, -12.4, s < 0 ? -11.8 : 16.0, 3.2, -10.2, 'wood', WOOD);
    // Landing guardrails (North & outer side, leaving stair foot & deck entry wide open!)
    L.box(s < 0 ? -16.0 : 11.8, 3.2, -12.4, s < 0 ? -11.8 : 16.0, 4.25, -12.22, 'wood', RED);
    L.box(s < 0 ? -16.0 : 15.82, 3.2, -12.22, s < 0 ? -15.82 : 16.0, 4.25, -10.2, 'wood', RED);
  }

  // North Stand Upper Deck Safety Railings (around x = [-11.8, -5.4] & [5.4, 11.8], open at W/E stair landings z = [-12.4, -10.2]!)
  for (const [x0, x1] of [[-11.8, -5.4], [5.4, 11.8]]) {
    L.box(x0, 3.2, -12.4, x1, 4.25, -12.22, 'wood', CREAM);
    L.box(x0, 3.2, -5.98, x1, 4.25, -5.8, 'wood', RED);
  }
  L.box(-11.8, 3.2, -10.2, -11.62, 4.25, -5.8, 'wood', CREAM);
  L.box(11.62, 3.2, -10.2, 11.8, 4.25, -5.8, 'wood', CREAM);
  L.bench(-8.6, 3.2, -7.2, 2);
  L.bench(8.6, 3.2, -7.2, 2);

  // COMMENTATOR BOX ON TOP OF NORTH STAND (x in [-5.4, 5.4], z in [-12.0, -7.2], y = 3.2..6.5)
  L.box(-5.4, 3.2, -12.0, 5.4, 6.5, -11.65, 'wood', TEAL);                                // North wall
  L.wallZ(-5.22, -11.65, -7.2, 3.2, 6.5, 0.35, [[-10.4, -8.4, 3.2, 5.7]], 'wood', TEAL);  // West door
  L.wallZ(5.22, -11.65, -7.2, 3.2, 6.5, 0.35, [[-10.4, -8.4, 3.2, 5.7]], 'wood', TEAL);   // East door
  L.box(-5.4, 3.2, -7.55, 5.4, 4.25, -7.2, 'wood', CREAM);                                // Panoramic South press parapet
  L.box(-5.4, 5.95, -7.55, 5.4, 6.5, -7.2, 'wood', TEAL);                                 // Upper front fascia beam
  for (const px of [-2.4, 2.4]) L.box(px - 0.14, 4.25, -7.52, px + 0.14, 5.95, -7.24, 'wood', CREAM);
  // Commentator Box Interior: Twin Press Desks, Radios, Warm Pendants & Posters
  L.thing('lm_furniture', -2.6, 3.2, -8.1, 2, [2.1, 0.95, 0.78], 'wood', { kind: 'desk', c: WOOD });
  L.thing('lm_furniture', 2.6, 3.2, -8.1, 2, [2.1, 0.95, 0.78], 'wood', { kind: 'desk', c: WOOD });
  L.prop('lm_poster', -2.4, 4.5, -11.62, 2, { w: 1.2, h: 1.3, c: RED, c2: YELLOW, v: 1 });
  L.prop('lm_poster', 2.4, 4.5, -11.62, 2, { w: 1.2, h: 1.3, c: BLUE, c2: YELLOW, v: 0 });
  L.prop('lm_lantern', -2.2, 6.42, -9.5, 0, { style: 'pendant', drop: 0.42 });
  L.prop('lm_lantern', 2.2, 6.42, -9.5, 0, { style: 'pendant', drop: 0.42 });
  // Double-Sided Pitched Commentator Roof (mat: 'wood' -> ZERO snow! + lm_roof_underside!)
  L.ramp(-6.0, 6.45, -12.4, 6.0, 7.85, -9.6, 'z+', 'wood', RED, { side: ['wood', CREAM] });
  L.ramp(-6.0, 6.45, -9.6, 6.0, 7.85, -6.8, 'z-', 'wood', RED, { side: ['wood', CREAM] });
  L.prop('lm_roof_underside', 0, 6.4, -9.6, 0, { w: 11.6, l: 5.4, h: 1.36, ridge: 'x', c: DARK, gableC: CREAM, beamC: 0x54341c, trusses: 3 });

  // GIANT ARENA SCOREBOARD ABOVE COMMENTATOR BOX (y = 7.85..9.95, iconic 60 m silhouette!)
  L.box(-4.8, 7.75, -7.5, 4.8, 9.85, -7.15, 'metal', 0x2a323c);
  L.box(-4.95, 9.85, -7.6, 4.95, 10.1, -7.05, 'wood', YELLOW);
  L.prop('lm_paw_print', -4.2, 8.8, -7.12, 2, { s: 0.72, c: YELLOW });
  L.prop('lm_paw_print', 4.2, 8.8, -7.12, 2, { s: 0.72, c: YELLOW });
  L.sign(0, 8.85, -7.1, 2, 7.2, 1.05, 'PACKA CUP – REKORD: 14,2 s (BEZ KOČKY)', '#1f364d', '#ffe268');

  // CENTRAL AGILITY OBSTACLE COURSE (walkable tunnel, climbable A-frame, seesaw, 2 hoops, weave poles!)
  // 1. Walk-Through Striped Agility Tunnel (x in [-10.2, -4.2], centered at z = 2.4, inner bore z in [1.1, 3.7], height 2.68 m!)
  L.prop('lm_agility_tunnel', -7.2, 0, 2.4, 0, { l: 6.0, c: YELLOW, c2: BLUE });
  L.solid(-10.2, 0, 0.85, -4.2, 2.45, 1.22, 'cloth');
  L.solid(-10.2, 0, 3.58, -4.2, 2.45, 3.95, 'cloth');
  L.solid(-10.2, 2.55, 1.15, -4.2, 2.86, 3.65, 'cloth');
  // 2. Climbable Agility A-Frame (x in [-3.4, 3.4], z in [1.6, 4.0], peak y = 1.65, slope 0.532!)
  L.ramp(-3.4, 0, 1.6, -0.3, 1.65, 4.0, 'x+', 'wood', BLUE, { top: ['wood', YELLOW] });
  L.ramp(0.3, 0, 1.6, 3.4, 1.65, 4.0, 'x-', 'wood', BLUE, { top: ['wood', YELLOW] });
  L.box(-0.3, 0, 1.6, 0.3, 1.65, 4.0, 'wood', RED);
  // 3. Agility Seesaw (x in [5.1, 9.7], z = 2.4, tactical low cover!)
  L.thing('lm_seesaw', 7.4, 0, 2.4, 0, [4.6, 0.85, 0.72], 'wood', { l: 4.6 });
  // 4. Two Jumping Hoops (frames solid at edges, open center!)
  for (const hx of [-6.0, 6.0]) {
    L.prop('lm_agility_hoop', hx, 0, 6.2, 0);
    L.solid(hx - 1.42, 0, 5.75, hx - 1.18, 2.55, 6.65, 'wood');
    L.solid(hx + 1.18, 0, 5.75, hx + 1.42, 2.55, 6.65, 'wood');
  }
  // 5. Row of 6 Weave Slalom Poles (x in [-2.2, 2.2], z = 6.8)
  L.thing('lm_weave_poles', 0, 0, 6.8, 0, [4.6, 1.15, 0.52], 'metal', { n: 6 });

  // SOUTH SPECTATOR STAND & DOG-TREATS BOOTH (x in [-11.4, 11.4], z in [9.8, 13.4])
  for (const [x0, x1] of [[-11.4, -3.6], [3.6, 11.4]]) {
    L.box(x0, 0, 10.0, x1, 0.55, 10.8, 'wood', BLUE);
    L.box(x0, 0, 10.8, x1, 1.1, 11.6, 'wood', YELLOW);
    L.box(x0, 0, 11.6, x1, 1.65, 12.4, 'wood', BLUE);
    L.box(x0, 0, 12.4, x1, 2.55, 12.75, 'wood', CREAM);
  }
  // South Central Treats Kiosk (x in [-3.2, 3.2], z in [10.4, 13.2])
  L.box(-3.2, 0, 12.6, 3.2, 3.0, 13.0, 'wood', TEAL);
  L.thing('lm_furniture', 0, 0, 11.2, 0, [3.2, 1.05, 0.88], 'wood', { kind: 'bar', w: 3.2, c: WOOD });
  L.prop('lm_pet_bowl', -2.4, 0, 10.7, 0);
  L.prop('lm_pet_bowl', 2.4, 0, 10.7, 0);
  L.prop('lm_awning', 0, 2.95, 12.6, 0, { w: 6.4, d: 2.1, drop: 0.45, c: RED, c2: CREAM });
  L.prop('lm_lantern', 0, 2.75, 11.6, 0, { style: 'pendant', drop: 0.32 });
  L.sign(0, 3.35, 12.56, 0, 5.4, 0.56, 'PAMLSEK BAR – GRANULE BEZ LEPKU', '#2f6d5e', '#ffe49e');

  // Low Painted White Arena Boundary Rails, Hedges, Flowerbeds & Festive Pennant Garlands!
  for (const sx of [-16.6, 16.6]) {
    L.box(sx - 0.12, 0, -2.0, sx + 0.12, 0.92, 9.6, 'wood', CREAM);
    L.thing('lm_flowerbed', sx > 0 ? sx - 0.9 : sx + 0.9, 0, 8.6, 0, [1.0, 0.55, 2.4], 'wood', { w: 1.0, d: 2.4 });
  }
  L.thing('lm_hedge', -13.6, 0, 11.6, 0, [3.2, 1.15, 0.9], 'moss', { w: 3.2 });
  L.thing('lm_hedge', 13.6, 0, 11.6, 0, [3.2, 1.15, 0.9], 'moss', { w: 3.2 });
  L.thing('lm_flowerbed', -6.8, 0, -13.1, 0, [3.2, 0.55, 0.9], 'wood', { w: 3.2, d: 0.9 });
  L.thing('lm_flowerbed', 6.8, 0, -13.1, 0, [3.2, 0.55, 0.9], 'wood', { w: 3.2, d: 0.9 });
  L.garland([-11.4, 4.4, -5.8], [-11.2, 2.8, 12.4], 0.9);
  L.garland([11.4, 4.4, -5.8], [11.2, 2.8, 12.4], 0.9);

  // Additional Czech joke signs (clear of pilasters & windows!)
  L.sign(0, 2.8, -5.76, 2, 5.4, 0.56, 'AGILITY ARÉNA – VEVERKY ZAKÁZÁNY', '#b8382c', '#fff4d8');
  L.sign(0, 2.8, -12.44, 0, 5.0, 0.54, 'KLUBOVNA PSOVODŮ – KÁVA A PIŠKOTY', '#2a588a', '#ffe49e');
}

// ---------------------------------------------------------------------------
// 17. DOG PARK — Boutique Kennel Hotel (2 floors + Roof Run) (w: 28, d: 24, h: 11.5)
// ---------------------------------------------------------------------------
function buildKennel(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const CREAM = 0xf4eddc, MINT = 0x5bb09a, CORAL = 0xd85a4a, WOOD = 0xc5894b, DARK = 0x6f4624, YELLOW = 0xf2c144;

  // Ground Lobby & Corridor Floor (visual)
  L.box(-10.6, 0.0, -7.6, 10.6, 0.03, 7.6, 'wood', 0xd6b07c, { noCol: true });
  L.prop('lm_paw_print', 0, 0.035, 4.2, 0, { flat: true, s: 1.25, c: CORAL });

  // GROUND FLOOR SHELL (x in [-11.0, 11.0], z in [-8.0, 8.0], y = 0..3.4, t = 0.4)
  L.wallX(-11.0, 11.0, 7.8, 0, 3.4, 0.4, [[-1.6, 1.6, 0, 2.6]], 'plaster', CREAM);  // South main entrance 0
  L.wallX(-11.0, 11.0, -7.8, 0, 3.4, 0.4, [[-1.4, 1.4, 0, 2.6]], 'plaster', CREAM); // North garden exit 1
  L.wallZ(10.8, -7.6, 7.6, 0, 3.4, 0.4, [[-1.3, 1.3, 0, 2.6]], 'plaster', CREAM);   // East salon door 2
  L.box(-11.0, 0, -7.6, -10.6, 3.4, 7.6, 'plaster', CREAM);                         // West wall

  // Matching Exterior & Interior Ground Windows (all 4 facades, numerically clear of doors & partitions!)
  for (const wx of [-7.2, -3.8, 3.8, 7.2]) {
    L.prop('lm_window', wx, 1.1, 8.02, 2, { w: 1.7, h: 1.5, d: 0.16, lit: true, c: 0xf7f2e4 });
    L.prop('lm_window', wx, 1.1, 7.58, 0, { w: 1.7, h: 1.5, d: 0.12, lit: true, c: 0xf7f2e4 });
    L.prop('lm_window', wx, 1.1, -8.02, 0, { w: 1.7, h: 1.5, d: 0.16, lit: true, c: 0xf7f2e4 });
    L.prop('lm_window', wx, 1.1, -7.58, 2, { w: 1.7, h: 1.5, d: 0.12, lit: true, c: 0xf7f2e4 });
  }
  for (const wz of [-5.0, 0, 5.0]) {
    L.prop('lm_window', -11.02, 1.1, wz, 1, { w: 1.7, h: 1.5, d: 0.16, lit: true, c: 0xf7f2e4 });
    L.prop('lm_window', -10.58, 1.1, wz, 3, { w: 1.7, h: 1.5, d: 0.12, lit: true, c: 0xf7f2e4 });
  }
  for (const wz of [-4.6, 4.6]) {
    L.prop('lm_window', 11.02, 1.1, wz, 3, { w: 1.7, h: 1.5, d: 0.16, lit: true, c: 0xf7f2e4 });
    L.prop('lm_window', 10.58, 1.1, wz, 1, { w: 1.7, h: 1.5, d: 0.12, lit: true, c: 0xf7f2e4 });
  }
  // Cheerful Striped Entrance Awnings & Decorative Wainscot Trim Band
  L.prop('lm_awning', 0, 3.25, 8.0, 2, { w: 5.2, d: 1.5, c: CORAL, c2: CREAM });
  L.prop('lm_awning', 11.0, 3.25, 0, 3, { w: 4.2, d: 1.25, c: MINT, c2: CREAM });
  L.prop('lm_trim', 0, 3.28, 0, 0, { w: 22.3, h: 0.24, d: 16.3, c: MINT });

  // GROUND FLOOR PARTITIONS: West 3 Named Kennel Suites + East Grooming Salon (central x in [-3.4, 3.6] wide open!)
  L.wallZ(-3.6, -7.6, 7.6, 0, 3.15, 0.25, [[-5.8, -4.2, 0, 2.45], [-0.8, 0.8, 0, 2.45], [4.2, 5.8, 0, 2.45]], 'plaster', 0xf6f0e2);
  L.box(-10.6, 0, -2.6, -3.72, 3.15, -2.38, 'plaster', 0xf6f0e2);
  L.box(-10.6, 0, 2.38, -3.72, 3.15, 2.6, 'plaster', 0xf6f0e2);
  L.wallZ(3.8, -3.4, 7.6, 0, 3.15, 0.25, [[-1.0, 1.0, 0, 2.45]], 'plaster', 0xf6f0e2);
  L.box(3.8, 0, -3.62, 10.6, 3.15, -3.4, 'plaster', 0xf6f0e2); // separates Grooming Salon from NE Stairwell!

  // Furnish 3 Named Ground Kennel Rooms (funny Czech room names over each doorway!)
  for (const [rz, col, name] of [[-5.0, CORAL, 'APARTMÁN ŠTĚKOT'], [0, 0x3b7bc4, 'VIP BOUDA REX'], [5.0, MINT, 'KOMNATA GAUČ']]) {
    L.thing('lm_dog_bed', -8.2, 0, rz, 3, [1.5, 0.45, 1.15], 'cloth', { c: col });
    L.prop('lm_pet_bowl', -5.8, 0.03, rz + 1.35, 0);
    L.prop('lm_lantern', -7.2, 3.15, rz, 0, { style: 'pendant', drop: 0.35 });
    L.sign(-3.44, 2.74, rz, 3, 2.6, 0.38, name, '#4a3525', '#ffe8a3');
  }
  // Reception Lobby (clear of x in [-1.8, 1.8] central corridor!) & East Grooming Salon (clear of z in [-1.2, 1.2] East door!)
  L.thing('lm_furniture', 2.6, 0, 4.6, 1, [2.4, 1.05, 0.88], 'wood', { kind: 'bar', w: 2.4, c: WOOD });
  L.thing('lm_furniture', -2.6, 0, 4.8, 3, [2.1, 0.85, 0.85], 'cloth', { kind: 'sofa', c: CORAL });
  L.prop('lm_notice_board', -3.44, 1.4, -2.5, 3, { w: 1.4, h: 1.0, c: DARK });
  L.prop('lm_poster', 3.64, 1.35, 4.6, 1, { w: 1.1, h: 1.3, c: MINT, c2: YELLOW, v: 0 });
  L.thing('lm_grooming_table', 7.2, 0, 4.4, 0, [1.4, 1.8, 0.88], 'metal', {});
  L.thing('lm_grooming_table', 7.2, 0, -2.2, 2, [1.4, 1.8, 0.88], 'metal', {});
  L.thing('lm_furniture', 9.9, 0, 4.6, 1, [2.6, 1.05, 0.85], 'wood', { kind: 'display', c: MINT });
  L.bench(5.2, 0, 6.8, 0);
  L.sign(3.64, 2.74, 0, 1, 3.4, 0.42, 'PSÍ SALON – STŘÍHÁME I JEŽKY', '#2f6d5e', '#ffe49e');
  L.sign(3.64, 2.74, 4.6, 1, 3.4, 0.42, 'RECEPCE – ŠTĚKÁNÍ ZA PŘÍPLATEK', '#6b3228', '#fff4d8');
  for (const [lx, lz] of [[0, 4.5], [0, -1.5], [0, -4.6], [7.2, 0.5], [7.2, 4.8]]) {
    L.prop('lm_lantern', lx, 3.15, lz, 0, { style: 'pendant', drop: 0.35 });
  }

  // FLOOR 2 SLAB (y = 3.15..3.40) WITH FULL STAIR 1 HOLE [2.0, -7.6, 8.4, -5.2] (x = 8.4..10.6 solid landing!)
  L.slab(-11.0, -8.0, 11.0, 8.0, 3.15, 3.4, [2.0, -7.6, 8.4, -5.2], 'wood', WOOD);
  // Stair 1: Ground -> 2F (NE corner along X: x = 2.2 -> 8.4, z in [-7.4, -5.4], y = 0..3.4, slope 0.548)
  L.ramp(2.2, 0, -7.4, 8.4, 3.4, -5.4, 'x+', 'wood', 0xb67a42, { steps: true });
  L.prop('lm_ramp_underside', 5.3, 0, -6.4, 3, { w: 2.0, l: 6.2, h: 3.4, mat: 'wood', c: DARK, elevated: false });

  // SECOND FLOOR SHELL (y = 3.4..6.8, colourful painted timber upper story + matching exterior/interior windows!)
  L.box(-11.0, 3.4, 7.6, 11.0, 6.8, 8.0, 'wood', MINT);
  L.box(-11.0, 3.4, -8.0, 11.0, 6.8, -7.6, 'wood', MINT);
  L.box(-11.0, 3.4, -7.6, -10.6, 6.8, 7.6, 'wood', MINT);
  L.box(10.6, 3.4, -7.6, 11.0, 6.8, 7.6, 'wood', MINT);
  for (const wx of [-7.2, -2.4, 2.4, 7.2]) {
    L.prop('lm_window', wx, 4.5, 8.02, 2, { w: 1.7, h: 1.5, d: 0.16, lit: true, c: CREAM });
    L.prop('lm_window', wx, 4.5, 7.58, 0, { w: 1.7, h: 1.5, d: 0.12, lit: true, c: CREAM });
    L.prop('lm_window', wx, 4.5, -8.02, 0, { w: 1.7, h: 1.5, d: 0.16, lit: true, c: CREAM });
    L.prop('lm_window', wx, 4.5, -7.58, 2, { w: 1.7, h: 1.5, d: 0.12, lit: true, c: CREAM });
  }
  for (const wz of [-4.6, 0, 4.6]) {
    L.prop('lm_window', -11.02, 4.5, wz, 1, { w: 1.7, h: 1.5, d: 0.16, lit: true, c: CREAM });
    L.prop('lm_window', -10.58, 4.5, wz, 3, { w: 1.7, h: 1.5, d: 0.12, lit: true, c: CREAM });
    L.prop('lm_window', 11.02, 4.5, wz, 3, { w: 1.7, h: 1.5, d: 0.16, lit: true, c: CREAM });
    L.prop('lm_window', 10.58, 4.5, wz, 1, { w: 1.7, h: 1.5, d: 0.12, lit: true, c: CREAM });
  }
  // 2F Guardrail beside Stair 1 stairwell + Two West VIP Suites + Richly Furnished Dog Lounge, TV, Ball Pool & Bed Row!
  L.box(2.0, 3.4, -5.2, 8.4, 4.45, -5.0, 'wood', DARK);
  L.wallZ(-4.2, -7.6, 7.6, 3.4, 6.55, 0.25, [[-4.8, -2.8, 3.4, 5.9], [2.8, 4.8, 3.4, 5.9]], 'plaster', CREAM);
  L.box(-10.6, 3.4, -0.12, -4.32, 6.55, 0.12, 'plaster', CREAM);
  // Warm interior two-tone wainscoting + colourful area rugs on 2F floor (noCol: true)
  L.prop('lm_stairwell_wall', -4.06, 3.4, 0, 3, { w: 5.5, h: 3.1, bandH: 1.15, lowC: 0x9cd2c2, hiC: CREAM, stripeC: YELLOW, lowMat: 'plain', hiMat: 'plain' });
  L.prop('lm_stairwell_wall', 0, 3.4, 7.56, 0, { w: 3.0, h: 3.1, bandH: 1.15, lowC: 0x9cd2c2, hiC: CREAM, stripeC: YELLOW, lowMat: 'plain', hiMat: 'plain' });
  L.box(-3.2, 3.4, 1.4, 2.2, 3.425, 6.8, 'cloth', 0xe27c68, { noCol: true }); // warm coral TV lounge rug
  L.box(2.8, 3.4, -2.4, 6.6, 3.425, 1.4, 'cloth', 0x76c0ac, { noCol: true }); // mint play-zone rug
  // West VIP Suites
  L.thing('lm_dog_bed', -8.0, 3.4, -3.8, 3, [1.8, 0.45, 1.3], 'cloth', { w: 1.8, d: 1.3, c: YELLOW });
  L.thing('lm_dog_bed', -8.0, 3.4, 3.8, 3, [1.8, 0.45, 1.3], 'cloth', { w: 1.8, d: 1.3, c: CORAL });
  L.prop('lm_pet_bowl', -5.8, 3.42, -6.2, 2);
  L.prop('lm_pet_bowl', -5.8, 3.42, 6.2, 0);
  L.sign(-4.04, 6.1, -3.8, 3, 3.2, 0.4, 'PREZIDENTSKÁ BOUDA', '#5c3c24', '#ffd24a');
  L.sign(-4.04, 6.1, 3.8, 3, 3.0, 0.4, 'APARTMÁN POHOVKA', '#2f6d5e', '#ffe49e');
  // Dog Lounge with TV ("Veverka HD"), Sofas, Coffee Table & Toy Basket (all strictly x <= 6.8 -> >= 2.6 m clear of way[0]!)
  L.thing('lm_dog_tv', -3.72, 3.4, 0, 3, [2.0, 1.65, 0.56], 'wood', {});
  L.thing('lm_furniture', -0.4, 3.4, 0, 1, [2.1, 0.85, 0.85], 'cloth', { kind: 'sofa', c: 0x3b7bc4 });
  L.thing('lm_furniture', -1.0, 3.4, 4.4, 0, [1.5, 0.82, 1.5], 'wood', { kind: 'cafe_table' });
  L.thing('lm_furniture', -1.0, 3.4, 6.7, 0, [2.1, 0.85, 0.85], 'cloth', { kind: 'sofa', c: CORAL });
  // Colourful Doggy Ball Pool (low cover, x in [3.65, 5.95], z in [-1.55, 0.75]!)
  L.thing('lm_ball_pool', 4.8, 3.4, -0.4, 0, [2.3, 0.62, 2.3], 'cloth', { w: 2.3, d: 2.3 });
  // Row of 3 Named Dog Beds along North 2F Wall (strictly west of Stair 1 stairwell x = 2.0!)
  for (const [bx, col, bname] of [[-2.9, CORAL, 'ALÍK'], [-0.9, 0x3b7bc4, 'PUNŤA'], [1.0, YELLOW, 'BÁRA']]) {
    L.thing('lm_dog_bed', bx, 3.4, -6.7, 2, [1.3, 0.42, 1.0], 'cloth', { w: 1.3, d: 1.0, c: col });
    L.sign(bx, 4.22, -7.54, 2, 1.25, 0.3, bname, '#4a3525', '#ffe8a3');
  }
  // Treats & Bowls Bar on SE 2F Lounge + Two Dividing Cover Screens + Wall Pictures & Paw Art
  L.thing('lm_furniture', 5.0, 3.4, 6.4, 0, [2.8, 1.05, 0.88], 'wood', { kind: 'bar', w: 2.8, c: WOOD });
  L.prop('lm_pet_bowl', 3.1, 3.42, 6.6, 0);
  L.prop('lm_pet_bowl', 6.8, 3.42, 6.6, 0);
  L.sign(5.0, 6.18, 7.54, 0, 3.6, 0.4, 'GRANULE BAR – ŠVÉDSKÝ STŮL', '#2f6d5e', '#ffe49e');
  L.thing('lm_room_screen', 1.4, 3.4, -3.2, 0, [2.2, 1.42, 0.32], 'wood', { w: 2.2, c: MINT });
  L.thing('lm_room_screen', 2.4, 3.4, 2.8, 1, [2.2, 1.42, 0.32], 'wood', { w: 2.2, c: YELLOW });
  L.prop('lm_poster', -4.02, 4.9, -1.6, 3, { w: 1.05, h: 1.25, c: CORAL, c2: YELLOW, v: 0 });
  L.prop('lm_poster', -4.02, 4.9, 1.6, 3, { w: 1.05, h: 1.25, c: 0x3b7bc4, c2: CREAM, v: 1 });
  L.prop('lm_poster', 0, 4.8, 7.52, 0, { w: 1.2, h: 1.3, c: MINT, c2: YELLOW, v: 0 });
  L.prop('lm_paw_print', 0, 4.95, -7.54, 2, { s: 0.72, c: CORAL });
  for (const [lx, lz] of [[-7.4, -3.8], [-7.4, 3.8], [-0.4, 2.0], [4.8, -0.4], [5.0, 4.6]]) {
    L.prop('lm_lantern', lx, 6.55, lz, 0, { style: 'pendant', drop: 0.35 });
  }

  // ROOF SLAB (y = 6.55..6.80) WITH FULL STAIR 2 HOLE [8.2, -2.4, 10.6, 4.4] (z = 4.4..7.6 solid landing!)
  L.slab(-11.0, -8.0, 11.0, 8.0, 6.55, 6.8, [8.2, -2.4, 10.6, 4.4], 'wood', WOOD);
  // Stair 2: 2F -> Roof Dog-Run (East wall along Z: x in [8.4, 10.4], z = -2.2 -> 4.4, y = 3.4..6.8, slope 0.515)
  L.ramp(8.4, 3.4, -2.2, 10.4, 6.8, 4.4, 'z+', 'wood', 0xb67a42, { steps: true });
  L.prop('lm_ramp_underside', 9.4, 3.4, 1.1, 2, { w: 2.0, l: 6.6, h: 3.4, mat: 'wood', c: DARK, elevated: false });

  // ACCESSIBLE ROOF DOG-RUN TERRACE (y = 6.8) + SHADED ROOF PERGOLA PAVILION!
  L.box(-10.4, 6.8, -7.4, 7.8, 6.83, 7.4, 'moss', 0x5ca344, { noCol: true }); // green turf dog run
  // Perimeter parapets + Stair 2 stairwell safety railing
  L.box(-11.0, 6.8, -8.0, 11.0, 7.9, -7.65, 'wood', CREAM);
  L.box(-11.0, 6.8, 7.65, 11.0, 7.9, 8.0, 'wood', CREAM);
  L.box(-11.0, 6.8, -7.65, -10.65, 7.9, 7.65, 'wood', CREAM);
  L.box(10.65, 6.8, -7.65, 11.0, 7.9, 7.65, 'wood', CREAM);
  L.box(8.0, 6.8, -2.4, 8.2, 7.85, 4.4, 'wood', CORAL);
  L.box(8.0, 6.8, -2.4, 10.65, 7.85, -2.2, 'wood', CORAL);
  // Covered Roof Pergola (x in [-5.6, 3.6], z in [-5.0, 3.4], y = 6.8..11.2) — double-sided pitched wood roof!
  for (const px of [-5.2, 3.2]) for (const pz of [-4.6, 3.0]) {
    L.box(px - 0.18, 6.8, pz - 0.18, px + 0.18, 9.65, pz + 0.18, 'wood', DARK);
  }
  L.ramp(-5.8, 9.65, -5.2, -1.0, 11.15, 3.6, 'x+', 'wood', CORAL, { side: ['wood', CREAM] });
  L.ramp(-1.0, 9.65, -5.2, 3.8, 11.15, 3.6, 'x-', 'wood', CORAL, { side: ['wood', CREAM] });
  L.prop('lm_roof_underside', -1.0, 9.6, -0.8, 0, { w: 9.2, l: 8.6, h: 1.45, ridge: 'z', c: DARK, gableC: CREAM, beamC: 0x4b2f1c, trusses: 3 });
  L.prop('lm_lantern', -1.0, 9.55, -0.8, 0, { style: 'pendant', drop: 0.45 });
  // Roof Run furnishings (clear of central pergola walk & south landing z in [4.6, 7.2]!)
  L.thing('lm_dog_bed', -3.4, 6.8, -2.8, 2, [1.5, 0.45, 1.15], 'cloth', { c: YELLOW });
  L.prop('lm_pet_bowl', 1.4, 6.83, -2.8, 2);
  L.bench(-8.6, 6.8, 0, 3);
  L.thing('lm_flowerbed', -8.6, 6.8, -5.4, 0, [2.6, 0.55, 1.0], 'wood', { w: 2.6, d: 1.0 });
  L.thing('lm_flowerbed', -8.6, 6.8, 5.4, 0, [2.6, 0.55, 1.0], 'wood', { w: 2.6, d: 1.0 });

  // Friendly Yard Dress Outside (strictly >= 2.5 m clear of all 3 doors!)
  L.thing('lm_flowerbed', -6.0, 0, 9.6, 0, [3.4, 0.55, 1.0], 'wood', { w: 3.4, d: 1.0 });
  L.thing('lm_flowerbed', 6.0, 0, 9.6, 0, [3.4, 0.55, 1.0], 'wood', { w: 3.4, d: 1.0 });
  L.thing('lm_hedge', -6.2, 0, -9.8, 0, [3.6, 1.1, 0.9], 'moss', { w: 3.6 });
  L.thing('lm_hedge', 6.2, 0, -9.8, 0, [3.6, 1.1, 0.9], 'moss', { w: 3.6 });
  L.bench(-9.8, 0, 9.8, 2);
  L.bench(9.8, 0, 9.8, 2);
  L.prop('lm_paw_print', -4.8, 5.1, 8.04, 2, { s: 0.9, c: YELLOW });
  L.prop('lm_paw_print', 4.8, 5.1, 8.04, 2, { s: 0.9, c: YELLOW });

  // Original Czech Kennel Hotel Signs (mounted cleanly on roof parapet fascia, zero overlap with 2F windows!)
  L.sign(0, 7.35, 8.06, 2, 7.0, 0.72, 'PSÍ HOTEL U ZLATÉ MISKY – 5 TLAPEK', '#b83c32', '#fff4d8');
  L.sign(0, 7.35, -8.06, 0, 6.0, 0.62, 'ZAHRADA – VÝBĚH BEZ VODÍTKA', '#2f6d5e', '#ffe49e');
  L.sign(-1.0, 9.7, 3.66, 2, 5.8, 0.58, 'STŘEŠNÍ VÝBĚH – POZOR NA HOLUBY', '#4a3525', '#ffd24a');
}

// ---------------------------------------------------------------------------
// 18. DOG PARK — Giant Bone Sculpture & Climbing Frame (w: 32, d: 24, h: 10.5)
// ---------------------------------------------------------------------------
function buildBonePark(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const WOOD = 0xc98a4b, DARK = 0x734926, CREAM = 0xf8f4ea, RED = 0xd84c3e, BLUE = 0x3b7bc4, YELLOW = 0xf2c144, TEAL = 0x3e9e8c;

  // Playground soft mulch & paving pad under the giant bone (visual)
  L.box(-14.8, 0.0, -9.6, 14.8, 0.025, 9.6, 'stone', 0xd8cab0, { noCol: true });
  L.box(-3.4, 0.0, -2.4, 3.4, 0.03, 2.4, 'wood', 0xb6824d, { noCol: true });
  L.prop('lm_paw_print', 0, 0.035, 0, 0, { flat: true, s: 1.15, c: RED });

  // HERO 19 m SCULPTED GIANT DOG BONE (shaft y = 2.75..4.35, 4 giant 2.96 m knuckles rising to y = 5.70 m!)
  L.prop('lm_giant_bone', 0, 0, 0, 0, { c: CREAM });
  // Fitted colliders following the bone spine & 4 giant proud round knuckles (walkable central lane z in [-0.92, 0.92]!)
  L.solid(-8.2, 2.8, -0.92, 8.2, 4.3, 0.92, 'wood');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    L.solid(sx > 0 ? 6.2 : -9.1, 2.85, sz > 0 ? 1.02 : -3.85, sx > 0 ? 9.1 : -6.2, 5.65, sz > 0 ? 3.85 : -1.02, 'stone');
    // Outer A-frame trestle leg colliders strictly at x = +-6.0, z = +-2.55 (completely clear of compact ground hut!)
    L.cyl(sx * 5.9, sz * 2.5, 0, 3.1, 0.28, 'wood');
  }
  // Narrow bone boardwalk side rope-rail colliders (z = +-0.92..+-1.08, y = 4.3..5.3, x in [-6.0, 6.0])
  L.solid(-6.0, 4.3, -1.08, 6.0, 5.3, -0.92, 'wood');
  L.solid(-6.0, 4.3, 0.92, 6.0, 5.3, 1.08, 'wood');

  // COMPACT LOWER DOGGY BISTRO HUT TUCKED UNDER MIDDLE OF BONE (7.2 x 5.2 x 2.75 m — leaves 12 m of bone & all 4 knuckles exposed!)
  L.wallX(-3.6, 3.6, -2.42, 0, 2.75, 0.35, [[-1.1, 1.1, 0, 2.35]], 'wood', TEAL);   // North entrance 0
  L.wallX(-3.6, 3.6, 2.42, 0, 2.75, 0.35, [[-1.1, 1.1, 0, 2.35]], 'wood', TEAL);    // South entrance 1
  L.wallZ(-3.42, -2.25, 2.25, 0, 2.75, 0.35, [[-1.1, 1.1, 0, 2.35]], 'wood', TEAL); // West entrance 2
  L.box(3.25, 0, -2.25, 3.6, 2.75, 2.25, 'wood', TEAL);                             // East café back wall
  // Flat painted timber Hut Ceiling (y = 2.60..2.75, bottom: true -> clean 2.60 m room height below bone belly!)
  L.box(-3.65, 2.6, -2.62, 3.65, 2.75, 2.62, 'wood', WOOD);
  // Matching exterior & interior café windows flanking North & South doors
  for (const wx of [-2.25, 2.25]) {
    L.prop('lm_window', wx, 0.95, -2.62, 0, { w: 1.1, h: 1.1, d: 0.14, lit: true, c: CREAM });
    L.prop('lm_window', wx, 0.95, -2.22, 2, { w: 1.1, h: 1.1, d: 0.12, lit: true, c: CREAM });
    L.prop('lm_window', wx, 0.95, 2.62, 2, { w: 1.1, h: 1.1, d: 0.14, lit: true, c: CREAM });
    L.prop('lm_window', wx, 0.95, 2.22, 0, { w: 1.1, h: 1.1, d: 0.12, lit: true, c: CREAM });
  }
  // Compact Doggy Bistro Interior (clear of N/S x in [-1.2, 1.2] & W z in [-1.2, 1.2] aisles!)
  L.thing('lm_furniture', 2.7, 0, 0, 1, [2.2, 1.0, 0.78], 'wood', { kind: 'bar', w: 2.2, c: WOOD });
  L.bench(-2.1, 0, -1.7, 2);
  L.bench(-2.1, 0, 1.7, 0);
  L.prop('lm_pet_bowl', 1.7, 0.03, -1.8, 2);
  L.prop('lm_pet_bowl', 1.7, 0.03, 1.8, 0);
  L.prop('lm_notice_board', 3.22, 1.35, -1.4, 1, { w: 1.0, h: 0.85, c: DARK });
  L.prop('lm_poster', 3.22, 1.2, 1.4, 1, { w: 0.85, h: 1.1, c: RED, c2: YELLOW, v: 0 });
  L.prop('lm_lantern', -1.5, 2.6, 0, 0, { style: 'pendant', drop: 0.25 });
  L.prop('lm_lantern', 1.4, 2.6, 0, 0, { style: 'pendant', drop: 0.25 });

  // COMPACT LIGHTWEIGHT SUN-SHADE CANOPY OVER BONE CENTER (3.4 x 2.2 m — leaves 15.6 m of hero bone completely open!)
  for (const px of [-1.6, 1.6]) for (const pz of [-1.02, 1.02]) {
    L.box(px - 0.1, 4.3, pz - 0.1, px + 0.1, 6.9, pz + 0.1, 'wood', DARK);
  }
  L.ramp(-1.85, 6.9, -1.25, 1.85, 7.65, 0, 'z+', 'wood', RED, { side: ['wood', CREAM] });
  L.ramp(-1.85, 6.9, 0, 1.85, 7.65, 1.25, 'z-', 'wood', RED, { side: ['wood', CREAM] });
  L.prop('lm_roof_underside', 0, 6.86, 0, 0, { w: 3.6, l: 2.4, h: 0.72, ridge: 'x', c: DARK, gableC: CREAM, beamC: 0x4b2f1c, trusses: 2 });
  L.prop('lm_lantern', 0, 6.82, 0, 0, { style: 'pendant', drop: 0.34 });

  // WEST TWO-STAGE CLIMBING FRAME (RAMP + ROPE NET: y = 0 -> 2.15 -> 4.30, enters cleanly between twin West giant knuckles!)
  L.rampCol(-15.2, 0, 2.8, -13.2, 2.15, 7.4, 'z-', 'wood');
  L.prop('lm_climb_net', -14.2, 0, 5.1, 0, { w: 2.0, l: 4.6, h: 2.15 });
  // Mid-Platform Deck (x in [-15.2, -13.0], z in [-1.2, 2.8], y = 1.95..2.15)
  L.box(-15.2, 1.95, -1.2, -13.0, 2.15, 2.8, 'wood', WOOD);
  for (const sx of [-15.0, -13.2]) for (const sz of [-1.0, 2.6]) {
    L.box(sx - 0.14, 0, sz - 0.14, sx + 0.14, 1.95, sz + 0.14, 'wood', DARK);
  }
  L.box(-15.2, 2.15, -1.2, -15.0, 3.15, 2.8, 'wood', BLUE);  // West rail
  L.box(-15.2, 2.15, -1.2, -13.0, 3.15, -1.0, 'wood', BLUE); // North rail
  // Stage 2: Rope-Net Bridge Ramp onto West Bone Spine (x = -13.0 -> -8.2, z in [-0.9, 0.9], y = 2.15 -> 4.30, slope 0.448!)
  L.rampCol(-13.0, 2.15, -0.9, -8.2, 4.3, 0.9, 'x+', 'wood');
  L.prop('lm_climb_net', -10.6, 2.15, 0, 3, { w: 1.8, l: 4.8, h: 2.15 });

  // EAST CURVED RED-AND-YELLOW PARK SLIDE (x = 8.2 -> 15.4, z in [-0.9, 0.9], y = 4.30 -> 0, slope 0.597!)
  L.rampCol(8.2, 0, -0.9, 15.4, 4.3, 0.9, 'x-', 'metal');
  L.prop('lm_park_slide', 11.8, 0, 0, 0, { l: 7.2, w: 1.8, h: 4.3 });

  // Playful Park Cover & Dress Around the Playground (strictly clear of doors, Stage 1 foot & East slide exit!)
  L.thing('lm_hedge', -8.8, 0, -8.4, 0, [4.2, 1.15, 0.9], 'moss', { w: 4.2 });
  L.thing('lm_hedge', 8.8, 0, -8.4, 0, [4.2, 1.15, 0.9], 'moss', { w: 4.2 });
  L.thing('lm_hedge', 8.8, 0, 8.4, 0, [4.2, 1.15, 0.9], 'moss', { w: 4.2 });
  L.thing('lm_flowerbed', -4.2, 0, 7.6, 0, [3.0, 0.55, 1.0], 'wood', { w: 3.0, d: 1.0 });
  L.thing('lm_flowerbed', 4.2, 0, 7.6, 0, [3.0, 0.55, 1.0], 'wood', { w: 3.0, d: 1.0 });
  L.thing('lm_flowerbed', -4.2, 0, -7.6, 0, [3.0, 0.55, 1.0], 'wood', { w: 3.0, d: 1.0 });
  L.thing('lm_flowerbed', 4.2, 0, -7.6, 0, [3.0, 0.55, 1.0], 'wood', { w: 3.0, d: 1.0 });
  L.bench(-9.4, 0, -6.2, 0);
  L.bench(9.4, 0, -6.2, 0);
  L.bench(9.4, 0, 6.2, 2);
  L.crate(-11.2, 0, -5.2, 0.9);
  L.crate(11.4, 0, 5.2, 0.9);

  // Original Czech Playground Bone Signs (mounted cleanly on canopy eaves & compact bistro fascia!)
  L.sign(0, 7.18, 1.32, 2, 3.8, 0.48, 'OBŘÍ KOST – NEOKUSOVAT!', '#b8382c', '#fff4d8');
  L.sign(0, 7.18, -1.32, 0, 3.8, 0.48, 'VÁHA KOSTI: 420 GRANULÍ', '#2a588a', '#ffe49e');
  L.sign(0, 2.54, 2.66, 2, 4.0, 0.42, 'BISTRO POD KOSTÍ – VÝVAR Z CHRUPAVEK', '#2f6d5e', '#ffe49e');
  L.sign(0, 2.54, -2.66, 0, 3.8, 0.42, 'STÍN PRO ČUMÁKY – VSTUP VOLNÝ', '#4a3525', '#ffe8a3');
}

// ---------------------------------------------------------------------------
// 19. DOG PARK — Lakeside Pond Pavilion on Stilts (w: 32, d: 28, h: 11.5)
// ---------------------------------------------------------------------------
function buildPond(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const WOOD = 0xb87e45, DARK = 0x6b4324, SAGE = 0x4ea08b, CREAM = 0xf4eddc, WATER = 0x3b96ac, RIPPLE = 0x52b0c6, RED = 0xd84c3e;

  // FLAT SHALLOW POND WATER PLATE AT GROUND LEVEL (noCol: true — zero terrain digging, walkable/wadeable everywhere!)
  L.box(-12.8, 0.0, -9.2, 12.8, 0.025, 9.2, 'plain', WATER, { noCol: true });
  L.box(-9.6, 0.0, -11.2, 9.6, 0.025, 11.2, 'plain', WATER, { noCol: true });
  L.box(-8.6, 0.025, -7.2, 8.6, 0.035, 7.2, 'plain', RIPPLE, { noCol: true });

  // PAVILION TIMBER STILTS IN THE SHALLOW POND (y = 0..1.4, well spaced so players can wade through without getting stuck!)
  for (const [px, pz] of [[-5.8, -5.8], [5.8, -5.8], [-5.8, 5.8], [5.8, 5.8], [-5.8, -2.4], [-5.8, 2.4], [5.8, -2.4], [5.8, 2.4], [-2.4, -5.8], [2.4, -5.8], [-2.4, 5.8], [2.4, 5.8]]) {
    L.cyl(px, pz, 0, 1.2, 0.24, 'wood');
    L.box(px - 0.22, 0, pz - 0.22, px + 0.22, 1.2, pz + 0.22, 'wood', DARK, { noCol: true });
  }

  // THREE WOODEN PIERS RISING FROM DRY SHORE TO PAVILION DECK (y = 0 -> 1.4, slope 0.368, flat pier heads outside doors!)
  // 1. South Main Pier (x in [-1.8, 1.8], ramp z = 12.6 -> 8.8, flat pier head z = 6.2..8.8!)
  L.ramp(-1.8, 0, 8.8, 1.8, 1.4, 12.6, 'z-', 'wood', WOOD);
  L.prop('lm_ramp_underside', 0, 0, 10.7, 0, { w: 3.6, l: 3.8, h: 1.4, mat: 'wood', c: DARK, elevated: false });
  L.box(-2.4, 1.15, 6.2, 2.4, 1.4, 8.8, 'wood', WOOD);
  for (const sx of [-2.2, 2.2]) L.box(sx - 0.16, 0, 8.44, sx + 0.16, 2.25, 8.76, 'wood', DARK);
  // 2. West Pier (z in [-1.8, 1.8], ramp x = -14.2 -> -10.4, flat pier head x = -10.4..-6.2!)
  L.ramp(-14.2, 0, -1.8, -10.4, 1.4, 1.8, 'x+', 'wood', WOOD);
  L.prop('lm_ramp_underside', -12.3, 0, 0, 3, { w: 3.6, l: 3.8, h: 1.4, mat: 'wood', c: DARK, elevated: false });
  L.box(-10.4, 1.15, -2.4, -6.2, 1.4, 2.4, 'wood', WOOD);
  for (const sz of [-2.2, 2.2]) L.box(-10.36, 0, sz - 0.16, -10.04, 2.25, sz + 0.16, 'wood', DARK);
  // 3. East Fishing Pier (z in [-1.8, 1.8], ramp x = 10.4 -> 14.2, flat pier head x = 6.2..10.4!)
  L.ramp(10.4, 0, -1.8, 14.2, 1.4, 1.8, 'x-', 'wood', WOOD);
  L.prop('lm_ramp_underside', 12.3, 0, 0, 1, { w: 3.6, l: 3.8, h: 1.4, mat: 'wood', c: DARK, elevated: false });
  L.box(6.2, 1.15, -2.4, 10.4, 1.4, 2.4, 'wood', WOOD);
  for (const sz of [-2.2, 2.2]) L.box(10.04, 0, sz - 0.16, 10.36, 2.25, sz + 0.16, 'wood', DARK);

  // MAIN PAVILION DECK & OCTAGONAL-CORNERED LOWER BOATHOUSE (x in [-6.4, 6.4], z in [-6.4, 6.4], y = 1.4..4.8)
  L.box(-6.4, 1.15, -6.4, 6.4, 1.4, 6.4, 'wood', WOOD);
  L.prop('lm_paw_print', 0, 1.41, 0, 0, { flat: true, s: 1.2, c: SAGE });
  // Lower Pavilion Walls (t = 0.35, painted sage-wood with cream chamfer pilasters & 3 wide pier entrances!)
  L.wallX(-6.4, 6.4, 6.22, 1.4, 4.8, 0.35, [[-1.5, 1.5, 1.4, 4.0]], 'wood', SAGE);  // South pier entrance 0
  L.wallZ(-6.22, -6.05, 6.05, 1.4, 4.8, 0.35, [[-1.5, 1.5, 1.4, 4.0]], 'wood', SAGE); // West pier entrance 1
  L.wallZ(6.22, -6.05, 6.05, 1.4, 4.8, 0.35, [[-1.5, 1.5, 1.4, 4.0]], 'wood', SAGE);  // East pier entrance 2
  L.box(-6.4, 1.4, -6.4, 6.4, 4.8, -6.05, 'wood', SAGE);                              // North lake-view wall
  // Octagonal Corner Timber Pilasters (gives a crisp rounded-pavilion silhouette!)
  for (const sx of [-6.2, 6.2]) for (const sz of [-6.2, 6.2]) {
    L.prop('lm_trim', sx, 1.4, sz, 0, { w: 0.72, h: 3.4, d: 0.72, c: CREAM, pillar: true });
  }
  // Matching Exterior & Interior Arched Lake Windows on all 4 Pavilion walls!
  for (const wx of [-3.8, 3.8]) {
    L.prop('lm_window', wx, 2.45, 6.42, 2, { w: 1.6, h: 1.5, d: 0.14, style: 'arch', lit: true, c: CREAM });
    L.prop('lm_window', wx, 2.45, 6.02, 0, { w: 1.6, h: 1.5, d: 0.12, style: 'arch', lit: true, c: CREAM });
  }
  for (const wx of [-3.6, 0, 3.6]) {
    L.prop('lm_window', wx, 2.45, -6.42, 0, { w: 1.6, h: 1.5, d: 0.14, style: 'arch', lit: true, c: CREAM });
    L.prop('lm_window', wx, 2.45, -6.02, 2, { w: 1.6, h: 1.5, d: 0.12, style: 'arch', lit: true, c: CREAM });
  }
  for (const wz of [-3.8, 3.8]) {
    L.prop('lm_window', -6.42, 2.45, wz, 1, { w: 1.5, h: 1.5, d: 0.14, style: 'arch', lit: true, c: CREAM });
    L.prop('lm_window', -6.02, 2.45, wz, 3, { w: 1.5, h: 1.5, d: 0.12, style: 'arch', lit: true, c: CREAM });
    L.prop('lm_window', 6.42, 2.45, wz, 3, { w: 1.5, h: 1.5, d: 0.14, style: 'arch', lit: true, c: CREAM });
    L.prop('lm_window', 6.02, 2.45, wz, 1, { w: 1.5, h: 1.5, d: 0.12, style: 'arch', lit: true, c: CREAM });
  }
  // Boathouse Tea-Room Interior Furnishing (strictly clear of cross-aisles x in [-1.8, 1.8], z in [-1.8, 1.8] & North stair!)
  L.box(-5.6, 1.4, 2.2, -2.2, 1.425, 5.6, 'cloth', 0x5ca692, { noCol: true }); // SW tea rug
  L.box(2.2, 1.4, -5.4, 5.6, 1.425, -2.0, 'cloth', 0xd8a85c, { noCol: true }); // NE fishing lounge rug
  L.thing('lm_furniture', 3.8, 1.4, 4.8, 0, [2.8, 1.05, 0.88], 'wood', { kind: 'bar', w: 2.8, c: WOOD });
  L.thing('lm_furniture', 5.35, 1.4, 3.0, 1, [1.8, 1.05, 0.88], 'wood', { kind: 'bar', w: 1.8, c: SAGE });
  L.thing('lm_duck_feeder', 2.2, 1.4, 5.45, 0, [0.76, 1.78, 0.6], 'metal', {});
  L.thing('lm_furniture', -3.7, 1.4, 4.0, 0, [1.5, 0.82, 1.5], 'wood', { kind: 'cafe_table' });
  L.thing('lm_furniture', 4.1, 1.4, -2.9, 0, [1.5, 0.82, 1.5], 'wood', { kind: 'cafe_table' });
  L.thing('lm_fishing_rack', 5.65, 1.4, -4.6, 1, [1.35, 2.2, 0.45], 'wood', {});
  L.thing('lm_fishing_rack', -5.65, 1.4, 4.3, 3, [1.35, 2.2, 0.45], 'wood', {});
  L.thing('lm_room_screen', 2.9, 1.4, 2.25, 0, [1.8, 1.32, 0.3], 'wood', { w: 1.8, h: 1.32, c: SAGE });
  L.thing('lm_room_screen', -2.9, 1.4, 2.25, 0, [1.8, 1.32, 0.3], 'wood', { w: 1.8, h: 1.32, c: 0xf2c144 });
  L.thing('lm_flowerbed', -3.7, 1.4, 5.55, 0, [2.2, 0.52, 0.68], 'wood', { w: 2.2, d: 0.68 });
  L.thing('lm_dog_bed', 4.0, 1.4, -5.2, 2, [1.4, 0.42, 1.0], 'cloth', { w: 1.4, d: 1.0, c: RED }); // cosy lounge cushion
  L.prop('lm_pet_bowl', -2.3, 1.42, 5.45, 0);
  // Nautical Life Rings on interior & exterior walls (strictly clear of arched windows at +-3.8!)
  for (const [rx, rz, rq] of [[-2.15, 6.44, 2], [2.15, 6.44, 2], [-2.15, 5.98, 0], [2.15, -5.98, 2]]) {
    L.prop('lm_life_ring', rx, 2.75, rz, rq);
  }
  L.prop('lm_notice_board', 4.6, 2.75, 5.98, 0, { w: 1.4, h: 0.95, c: DARK });
  L.prop('lm_poster', -4.6, 2.65, 5.98, 0, { w: 1.0, h: 1.25, c: 0x3b7bc4, c2: 0xf2c144, v: 1 });
  L.sign(3.8, 4.18, 5.96, 0, 3.4, 0.38, 'ČAJOVNA NA MOLE – ČAJ Z LEKNÍNU', '#2f6d5e', '#ffe49e');
  L.sign(2.2, 3.65, 5.96, 0, 2.4, 0.32, 'AUTOMAT NA KACHNY – 5 Kč', '#5c3c24', '#ffd24a');
  for (const [lx, lz] of [[0, 0], [-3.4, 3.4], [3.4, 3.4], [3.4, -3.4]]) {
    L.prop('lm_lantern', lx, 4.55, lz, 0, { style: 'pendant', drop: 0.36 });
  }

  // UPPER LOOKOUT DECK SLAB (y = 4.55..4.80) WITH FULL NORTH STAIR HOLE [-4.4, -6.0, 2.4, -3.6]
  L.slab(-6.4, -6.4, 6.4, 6.4, 4.55, 4.8, [-4.4, -6.0, 2.4, -3.6], 'wood', WOOD);
  // Interior Stair up to Upper Lookout (North wall: x = -4.2 -> 2.4, z in [-5.8, -3.8], y = 1.4..4.8, slope 0.515!)
  L.ramp(-4.2, 1.4, -5.8, 2.4, 4.8, -3.8, 'x+', 'wood', 0xc98a4b, { steps: true });
  L.prop('lm_ramp_underside', -0.9, 1.4, -4.8, 3, { w: 2.0, l: 6.6, h: 3.4, mat: 'wood', c: DARK, elevated: false });

  // UPPER PANORAMIC LOOKOUT GALLERY (y = 4.8..8.0) & DOUBLE-SIDED OCTAGONAL PAGODA ROOF (lm_oct_roof!)
  L.box(-6.4, 4.8, -6.4, 6.4, 5.85, -6.18, 'wood', CREAM);
  L.box(-6.4, 4.8, 6.18, 6.4, 5.85, 6.4, 'wood', CREAM);
  L.box(-6.4, 4.8, -6.18, -6.18, 5.85, 6.18, 'wood', CREAM);
  L.box(6.18, 4.8, -6.18, 6.4, 5.85, 6.18, 'wood', CREAM);
  // Stairwell safety railing on Upper Deck (strictly y = 4.8..5.85 -> 3.4 m above ground at x = -4.4!)
  L.box(-4.4, 4.8, -3.6, 2.4, 5.85, -3.4, 'wood', RED);
  L.box(-4.4, 4.8, -6.18, -4.2, 5.85, -3.4, 'wood', RED);
  // 8 Painted Pavilion Columns supporting the Octagonal Roof (y = 4.8..8.05)
  for (const [cx, cz] of [[-5.8, -2.5], [-5.8, 2.5], [5.8, -2.5], [5.8, 2.5], [-2.5, -5.8], [2.5, -5.8], [-2.5, 5.8], [2.5, 5.8]]) {
    L.box(cx - 0.16, 4.8, cz - 0.16, cx + 0.16, 8.05, cz + 0.16, 'wood', CREAM);
  }
  L.prop('lm_oct_roof', 0, 8.0, 0, 0, { r: 8.2, h: 3.4, c: 0x2f7d6e, under: 0x7d502d });
  L.solid(-6.2, 8.0, -6.2, 6.2, 10.8, 6.2, 'wood');
  // Rich Upper Lookout Furnishing (telescopes, tables, cushions, flower boxes, duck feeder & low cover screens — clear of way[0]!)
  L.box(-4.8, 4.8, 1.8, 4.8, 4.825, 5.4, 'cloth', 0x5ca692, { noCol: true }); // lakeside lookout rug
  L.thing('lm_pond_telescope', 0, 4.8, 5.35, 2, [0.55, 1.5, 0.65], 'metal', {});
  L.thing('lm_pond_telescope', -5.35, 4.8, 0, 1, [0.55, 1.5, 0.65], 'metal', {});
  L.thing('lm_furniture', -3.3, 4.8, 3.6, 0, [1.5, 0.82, 1.5], 'wood', { kind: 'cafe_table' });
  L.thing('lm_furniture', 3.3, 4.8, 3.6, 0, [1.5, 0.82, 1.5], 'wood', { kind: 'cafe_table' });
  L.thing('lm_duck_feeder', -5.35, 4.8, 4.4, 3, [0.76, 1.78, 0.6], 'metal', {});
  L.bench(-5.2, 4.8, -1.8, 3);
  L.bench(5.2, 4.8, -1.6, 1);
  L.thing('lm_dog_bed', -3.2, 4.8, -1.8, 2, [1.4, 0.42, 1.0], 'cloth', { w: 1.4, d: 1.0, c: 0xf2c144 }); // floor cushion
  L.thing('lm_dog_bed', -1.5, 4.8, 4.3, 0, [1.4, 0.42, 1.0], 'cloth', { w: 1.4, d: 1.0, c: RED });       // floor cushion
  L.thing('lm_room_screen', -1.8, 4.8, 1.85, 0, [1.8, 1.32, 0.3], 'wood', { w: 1.8, h: 1.32, c: SAGE });
  L.thing('lm_room_screen', 2.2, 4.8, 1.85, 0, [1.8, 1.32, 0.3], 'wood', { w: 1.8, h: 1.32, c: 0x3b7bc4 });
  L.thing('lm_flowerbed', -3.3, 4.8, 5.65, 0, [2.2, 0.52, 0.65], 'wood', { w: 2.2, d: 0.65 });
  L.thing('lm_flowerbed', 3.3, 4.8, 5.65, 0, [2.2, 0.52, 0.65], 'wood', { w: 2.2, d: 0.65 });
  L.thing('lm_flowerbed', 5.6, 4.8, 2.4, 1, [2.2, 0.52, 0.65], 'wood', { w: 2.2, d: 0.65 });
  L.thing('lm_flowerbed', -5.6, 4.8, 2.4, 1, [2.2, 0.52, 0.65], 'wood', { w: 2.2, d: 0.65 });
  L.prop('lm_pet_bowl', 1.4, 4.82, 5.3, 0);
  L.prop('lm_life_ring', -5.75, 6.2, 2.5, 3);
  L.prop('lm_life_ring', 5.75, 6.2, 2.5, 1);
  for (const [lx, lz] of [[0, 0], [-3.6, 3.6], [3.6, 3.6], [-3.6, -2.0], [3.6, -2.0]]) {
    L.prop('lm_lantern', lx, 7.9, lz, 0, { style: 'pendant', drop: 0.55 });
  }

  // TWO COLOURFUL WOODEN ROWING BOATS ON THE SHALLOW POND (tactical cover!) + CATTAIL REEDS + SHORE DRESS!
  L.thing('lm_park_boat', -8.8, 0.03, 6.6, 0, [3.2, 0.65, 1.3], 'wood', { c: 0x3b7bc4 });
  L.thing('lm_park_boat', 9.2, 0.03, -6.4, 2, [3.2, 0.65, 1.3], 'wood', { c: RED });
  for (const [rx, rz, rs] of [[-11.8, -8.2, 1.15], [-6.8, -10.2, 1.05], [4.8, -10.4, 1.1], [12.0, 7.6, 1.2], [5.8, 10.0, 1.05], [-5.6, 10.2, 1.1], [-12.2, 4.4, 1.0], [11.8, -3.8, 1.05]]) {
    L.prop('lm_reeds', rx, 0.02, rz, 0, { s: rs });
  }
  for (const [fx, fz] of [[-13.4, -11.4], [13.4, -11.4], [-13.4, 11.4], [13.4, 11.4]]) {
    L.thing('lm_flowerbed', fx, 0, fz, 0, [2.8, 0.55, 1.0], 'wood', { w: 2.8, d: 1.0 });
  }
  L.bench(-9.4, 0, 12.2, 0);
  L.bench(9.4, 0, 12.2, 0);
  L.garland([-2.2, 2.2, 8.6], [-5.8, 4.7, 5.8], 0.45);
  L.garland([2.2, 2.2, 8.6], [5.8, 4.7, 5.8], 0.45);

  // Original Czech Lakeside Pavilion Signs (Upper Lookout sign backed by solid fascia beam between front columns!)
  L.box(-2.6, 7.32, 5.66, 2.6, 7.98, 5.94, 'wood', CREAM);
  L.sign(0, 4.45, 6.46, 2, 5.8, 0.58, 'KACHNÍ MOLO – PEČIVO NEHÁZET (MÁME GRANULE)', '#2f6d5e', '#ffe49e');
  L.sign(0, 7.65, 5.98, 2, 5.2, 0.54, 'VYHLÍDKA U RÁKOSÍ – KACHNY MAJÍ PŘEDNOST', '#4a3525', '#ffd24a');
  L.sign(-6.46, 4.45, 0, 1, 4.8, 0.52, 'PŮJČOVNA LODĚK – PLOVACÍ VESTY PRO PSY', '#2a588a', '#fff4d8');
  L.sign(6.46, 4.45, 0, 3, 4.6, 0.52, 'RYBÁŘSKÉ MOLO – ZÁKAZ APORTOVÁNÍ KAPRA', '#8c3528', '#ffe49e');
}

// ---------------------------------------------------------------------------
// 20. DOG PARK — Veterinary Clinic with Surgery, X-Ray & Ambulance (w: 32, d: 24, h: 10.5)
// ---------------------------------------------------------------------------
function buildVet(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const WHITE = 0xf4f2eb, TEAL = 0x3b9b89, DARK = 0x4b5862, WOOD = 0xc5894b, RED = 0xd84c3e, YELLOW = 0xf2c144;

  // Clean Light Clinic Floor, Mint Corridor Runner & East Ambulance Parking Pad (visual only)
  L.box(-9.6, 0.0, -7.2, 9.6, 0.03, 7.2, 'plain', 0xf0f4f2, { noCol: true });
  L.box(-1.3, 0.03, -7.0, 1.3, 0.04, 7.0, 'plain', 0x9ed6c6, { noCol: true });
  L.box(1.3, 0.03, -1.1, 9.4, 0.04, 1.1, 'plain', 0x9ed6c6, { noCol: true });
  L.box(11.6, 0.0, 0.8, 15.6, 0.025, 8.2, 'concrete', 0x9aa4aa, { noCol: true });
  L.prop('lm_paw_print', 0, 0.045, 4.8, 0, { flat: true, s: 1.15, c: TEAL });
  L.prop('lm_paw_print', 0, 0.045, -4.6, 0, { flat: true, s: 1.0, c: TEAL });

  // MAIN CLINIC SHELL (x in [-10.0, 10.0], z in [-7.6, 7.6], y = 0..4.0, t = 0.4)
  L.wallX(-10.0, 10.0, 7.4, 0, 4.0, 0.4, [[-1.6, 1.6, 0, 2.6]], 'plaster', WHITE);  // South waiting-room entrance 0
  L.wallX(-10.0, 10.0, -7.4, 0, 4.0, 0.4, [[-1.5, 1.5, 0, 2.6]], 'plaster', WHITE); // North rear entrance 1
  L.wallZ(9.8, -7.2, 7.2, 0, 4.0, 0.4, [[-1.4, 1.4, 0, 2.6]], 'plaster', WHITE);    // East emergency ambulance entrance 2
  L.box(-10.0, 0, -7.2, -9.6, 4.0, 7.2, 'plaster', WHITE);                          // West wall (behind exterior stair)
  // Roof Recovery Terrace Slab (y = 3.75..4.00, clean clinic ceiling underside!)
  L.box(-10.2, 3.75, -7.8, 10.2, 4.0, 7.8, 'plain', 0xebeae2);
  L.prop('lm_trim', 0, 3.82, 0, 0, { w: 20.6, h: 0.28, d: 15.8, c: TEAL });

  // Matching Exterior & Interior Large Clinic Windows + Striped Entrance Awnings
  for (const wx of [-6.4, -3.4, 3.4, 6.4]) {
    L.prop('lm_window', wx, 1.15, 7.62, 2, { w: 1.75, h: 1.6, d: 0.16, lit: true, c: TEAL });
    L.prop('lm_window', wx, 1.15, 7.16, 0, { w: 1.75, h: 1.6, d: 0.12, lit: true, c: TEAL });
    L.prop('lm_window', wx, 1.15, -7.62, 0, { w: 1.75, h: 1.6, d: 0.16, lit: true, c: TEAL });
    L.prop('lm_window', wx, 1.15, -7.16, 2, { w: 1.75, h: 1.6, d: 0.12, lit: true, c: TEAL });
  }
  for (const wz of [-4.4, 4.4]) {
    L.prop('lm_window', 10.02, 1.15, wz, 3, { w: 1.75, h: 1.6, d: 0.16, lit: true, c: TEAL });
    L.prop('lm_window', 9.56, 1.15, wz, 1, { w: 1.75, h: 1.6, d: 0.12, lit: true, c: TEAL });
  }
  L.prop('lm_window', -10.02, 1.15, 4.4, 1, { w: 1.75, h: 1.6, d: 0.16, lit: true, c: TEAL });
  L.prop('lm_window', -9.56, 1.15, 4.4, 3, { w: 1.75, h: 1.6, d: 0.12, lit: true, c: TEAL });
  L.prop('lm_awning', 0, 3.45, 7.6, 2, { w: 5.0, d: 1.45, c: TEAL, c2: WHITE });
  L.prop('lm_awning', 10.0, 3.45, 0, 3, { w: 4.2, d: 1.3, c: RED, c2: WHITE });

  // INTERIOR CLINIC PARTITIONS (clean 'plain' clinic white, Pharmacy West wall at x=3.6 creating Reception Alcove by +Z door!)
  L.wallZ(-2.2, -7.2, 7.2, 0, 3.75, 0.24, [[-4.6, -2.6, 0, 2.55], [2.6, 5.8, 0, 2.6]], 'plain', 0xf6f8f7);
  L.box(-9.6, 0, 0.2, -2.32, 3.75, 0.44, 'plain', 0xf6f8f7);
  L.wallX(3.6, 9.6, 1.9, 0, 3.75, 0.24, [[4.0, 6.0, 0, 2.55]], 'plain', 0xf6f8f7);
  L.wallX(2.2, 9.6, -1.9, 0, 3.75, 0.24, [[3.8, 5.8, 0, 2.55]], 'plain', 0xf6f8f7);
  L.box(3.48, 0, 2.02, 3.72, 3.75, 7.2, 'plain', 0xf6f8f7); // Pharmacy West wall (leaves x in [1.8, 3.48] Reception Alcove!)
  L.box(2.08, 0, -7.2, 2.32, 3.75, -2.02, 'plain', 0xf6f8f7);

  // CLEAN TWO-COLOUR CLINIC WALL LINING (spotless white + mint wainscot + teal stripe on EVERY wall > 3 m, zero blotchy walls!)
  const wOpt = { h: 3.7, bandH: 1.18, lowC: 0x90d2c0, hiC: 0xf7f9f8, stripeC: TEAL, lowMat: 'plain', hiMat: 'plain' };
  // Corridor West wall (solid center z in [-2.6, 2.6] + ends) & Corridor East walls
  L.prop('lm_stairwell_wall', -2.06, 0.03, 0, 3, { ...wOpt, w: 5.1 });
  L.prop('lm_stairwell_wall', -2.34, 0.03, 0, 1, { ...wOpt, w: 5.1 });
  L.prop('lm_stairwell_wall', 3.46, 0.03, 4.6, 1, { ...wOpt, w: 5.1 });  // Reception backdrop
  L.prop('lm_stairwell_wall', 3.74, 0.03, 4.6, 3, { ...wOpt, w: 5.1 });  // Pharmacy West wall
  L.prop('lm_stairwell_wall', 2.06, 0.03, -4.6, 1, { ...wOpt, w: 5.1 }); // North corridor East wall
  L.prop('lm_stairwell_wall', 2.34, 0.03, -4.6, 3, { ...wOpt, w: 5.1 }); // Ward West wall
  // Interior room divider walls & outer inner walls (clean white/mint behind every room!)
  L.prop('lm_stairwell_wall', -5.95, 0.03, 0.46, 2, { ...wOpt, w: 7.2 });  // Waiting Room North wall
  L.prop('lm_stairwell_wall', -5.95, 0.03, 0.18, 0, { ...wOpt, w: 7.2 });  // Surgery South wall
  L.prop('lm_stairwell_wall', -9.6, 0.03, -3.5, 3, { ...wOpt, w: 7.3 });   // Surgery West wall
  L.prop('lm_stairwell_wall', -9.6, 0.03, 3.8, 3, { ...wOpt, w: 6.7 });    // Waiting Room West wall (behind window!)
  L.prop('lm_stairwell_wall', 7.8, 0.03, 1.76, 0, { ...wOpt, w: 3.5 });    // East corridor South wall
  L.prop('lm_stairwell_wall', 7.8, 0.03, 2.04, 2, { ...wOpt, w: 3.5 });    // Pharmacy North wall
  L.prop('lm_stairwell_wall', 7.7, 0.03, -1.76, 2, { ...wOpt, w: 3.7 });   // East corridor North wall
  L.prop('lm_stairwell_wall', 7.7, 0.03, -2.04, 0, { ...wOpt, w: 3.7 });   // Ward South wall
  L.prop('lm_stairwell_wall', -5.95, 0.03, 7.2, 0, { ...wOpt, w: 7.2 });   // Waiting Room South inner wall (behind windows)
  L.prop('lm_stairwell_wall', -5.95, 0.03, -7.2, 2, { ...wOpt, w: 7.2 });  // Surgery North inner wall
  L.prop('lm_stairwell_wall', 6.0, 0.03, -7.2, 2, { ...wOpt, w: 7.2 });    // Ward North inner wall
  L.prop('lm_stairwell_wall', 6.6, 0.03, 7.2, 0, { ...wOpt, w: 5.9 });     // Pharmacy South inner wall
  L.prop('lm_stairwell_wall', 9.6, 0.03, 4.5, 1, { ...wOpt, w: 5.0 });     // Pharmacy East inner wall
  L.prop('lm_stairwell_wall', 9.6, 0.03, -4.5, 1, { ...wOpt, w: 5.0 });    // Ward East inner wall

  // CORRIDOR FURNISHINGS: Reception Desk by +Z Door, Dog Weighing Scales, Paw Prints, Posters & Corridor-Side Joke Signs!
  L.thing('lm_furniture', 2.85, 0, 5.0, 1, [2.2, 1.05, 0.82], 'wood', { kind: 'bar', w: 2.2, c: TEAL });
  L.sign(3.42, 2.95, 5.0, 1, 3.6, 0.42, 'RECEPCE – OČKOVACÍ PRŮKAZY SEM', '#2f6d5e', '#ffe49e');
  L.thing('lm_vet_scale', -1.55, 0, 0.2, 3, [0.95, 1.38, 0.72], 'metal', {});
  L.prop('lm_poster', -2.02, 1.45, -1.2, 3, { w: 1.05, h: 1.35, c: 0x3b7bc4, c2: YELLOW, v: 0 }); // Dog breeds chart
  L.prop('lm_poster', 2.02, 1.45, -4.6, 1, { w: 1.05, h: 1.35, c: RED, c2: WHITE, v: 1 });        // Vaccination chart
  L.prop('lm_paw_print', -2.02, 2.15, 1.4, 3, { s: 0.62, c: TEAL });
  L.prop('lm_paw_print', 2.02, 2.15, -3.2, 1, { s: 0.62, c: TEAL });
  L.prop('lm_paw_print', 7.8, 2.15, 1.72, 0, { s: 0.62, c: RED });
  L.prop('lm_poster', 7.8, 1.4, -1.72, 2, { w: 1.1, h: 1.3, c: TEAL, c2: YELLOW, v: 0 });
  // Corridor-Side Funny Czech Room Door Signs above ALL 4 Clinic Room Doorways!
  L.sign(-2.04, 2.96, 4.2, 3, 3.6, 0.42, 'ČEKÁRNA – KOČKY VLEVO, PSI NEVIDÍ', '#2f6d5e', '#fff4d8');
  L.sign(-2.04, 2.96, -3.6, 3, 3.4, 0.42, 'SÁL – ZÁKAZ OLIZOVÁNÍ SKALPELU', '#b8382c', '#fff4d8');
  L.sign(5.0, 2.96, 1.74, 0, 3.4, 0.42, 'LÉKÁRNA – PIŠKOTY NA PŘEDPIS', '#2a588a', '#ffe49e');
  L.sign(4.8, 2.96, -1.74, 2, 3.4, 0.42, 'STACIONÁŘ – KLID A HLADĚNÍ', '#4a3525', '#ffd24a');

  // 1. WAITING ROOM (SW: x in [-9.6, -2.2], z in [0.44, 7.2]) — Benches + Cone-Collared Dog Figure + Cat-Brushing Poster!
  L.bench(-8.8, 0, 4.2, 3);
  L.thing('lm_vet_dog', -8.05, 0, 3.85, 3, [0.5, 0.9, 0.65], 'plain', { c: 0xc88846 }); // cute dog in cone collar!
  L.bench(-5.8, 0, 6.4, 0);
  L.thing('lm_furniture', -5.8, 0, 3.6, 0, [1.5, 0.82, 1.5], 'wood', { kind: 'cafe_table' });
  L.prop('lm_pet_bowl', -8.6, 0.03, 1.4, 2);
  L.prop('lm_notice_board', -7.2, 1.5, 0.5, 2, { w: 1.55, h: 1.05, c: TEAL });
  L.prop('lm_poster', -4.2, 1.4, 0.5, 2, { w: 1.1, h: 1.35, c: RED, c2: YELLOW, v: 0 });
  L.sign(-5.6, 3.05, 0.5, 2, 4.8, 0.44, 'JAK VYČESAT KOČKU (BEZ ZTRÁTY PRSTŮ)', '#6b3228', '#ffe8a3');

  // 2. OPERATING SURGERY (NW: x in [-9.6, -2.2], z in [-7.2, 0.2]) — Surgery Table, X-Ray Wall, Sink & Privacy Curtain!
  L.thing('lm_surgery_table', -5.8, 0, -3.6, 0, [1.85, 1.05, 0.92], 'metal', { ceilH: 3.75 });
  L.prop('lm_xray_wall', -9.52, 1.45, -3.6, 3, { w: 2.3, h: 1.25 }); // mounted cleanly on solid West Surgery wall!
  L.thing('lm_vet_sink', -5.8, 0, -0.18, 0, [1.3, 1.0, 0.66], 'metal', {});
  L.prop('lm_vet_curtain', -3.6, 0, -1.5, 0, { w: 2.0, ceilH: 3.75 }); // soft ceiling privacy curtain (clear of door!)
  L.thing('lm_furniture', -8.8, 0, -1.3, 3, [2.76, 1.05, 0.88], 'metal', { kind: 'display', c: TEAL });
  L.thing('lm_furniture', -3.4, 0, -6.5, 2, [2.0, 0.95, 0.78], 'wood', { kind: 'desk', c: 0xd8e0e4 });
  L.sign(-5.8, 3.08, 0.14, 0, 4.8, 0.44, 'OPERAČNÍ SÁL – ZÁKAZ OLIZOVÁNÍ PŘÍSTROJŮ', '#b8382c', '#fff4d8');

  // 3. PHARMACY (SE: x in [3.72, 9.6], z in [2.02, 7.2]) — Tall Pharmacy Bottle Shelves & Counter!
  L.thing('lm_furniture', 6.8, 0, 3.8, 0, [2.8, 1.05, 0.88], 'wood', { kind: 'bar', w: 2.8, c: TEAL });
  L.thing('lm_pharmacy_shelf', 9.15, 0, 5.2, 1, [2.0, 1.95, 0.48], 'wood', { w: 2.0 });
  L.thing('lm_pharmacy_shelf', 4.1, 0, 4.8, 3, [2.0, 1.95, 0.48], 'wood', { w: 2.0 });
  L.prop('lm_poster', 7.8, 1.45, 2.08, 2, { w: 1.05, h: 1.3, c: TEAL, c2: YELLOW, v: 1 });
  L.sign(6.8, 3.08, 2.08, 2, 4.2, 0.44, 'LÉKÁRNA – VITAMÍNY S PŘÍCHUTÍ BAČKORY', '#2f6d5e', '#ffe49e');

  // 4. RECOVERY & EXAM WARD (NE: x in [2.32, 9.6], z in [-7.2, -2.02]) — Stacked Stainless Cages, Sink, Curtain & Beds!
  L.thing('lm_vet_ward_cages', 2.8, 0, -4.8, 3, [2.1, 1.85, 0.82], 'metal', { w: 2.1 });
  L.thing('lm_vet_ward_cages', 7.8, 0, -2.52, 0, [2.1, 1.85, 0.82], 'metal', { w: 2.1 });
  L.thing('lm_vet_sink', 9.15, 0, -5.8, 1, [1.3, 1.0, 0.66], 'metal', {});
  L.prop('lm_vet_curtain', 5.4, 0, -4.6, 1, { w: 2.0, ceilH: 3.75 });
  L.thing('lm_grooming_table', 6.4, 0, -5.7, 2, [1.4, 1.8, 0.88], 'metal', {});
  L.thing('lm_dog_bed', 4.4, 0, -6.2, 2, [1.4, 0.45, 1.05], 'cloth', { w: 1.4, d: 1.05, c: YELLOW });
  L.prop('lm_pet_bowl', 4.4, 0.03, -4.8, 3);
  L.prop('lm_poster', 7.6, 1.45, -2.08, 0, { w: 1.05, h: 1.3, c: 0x3b7bc4, c2: YELLOW, v: 1 });
  // Crisp Clinic Ceiling Strip Lights across all 4 rooms & corridors
  for (const [lx, lz] of [[0, 4.2], [0, 0], [0, -4.2], [5.8, 0], [-5.8, 4.0], [6.6, 4.8], [5.8, -4.8]]) {
    L.prop('lm_lantern', lx, 3.74, lz, 0, { style: 'strip', len: 1.7 });
  }

  // WEST EXTERIOR STAIR UP TO ROOF RECOVERY TERRACE (x in [-13.6, -11.4], z = 6.2 -> -1.4, y = 0..4.0, slope 0.526!)
  L.ramp(-13.6, 0, -1.4, -11.4, 4.0, 6.2, 'z-', 'wood', WOOD, { steps: true });
  L.prop('lm_ramp_underside', -12.5, 0, 2.4, 0, { w: 2.2, l: 7.6, h: 4.0, mat: 'wood', c: DARK, elevated: false });
  // Top Landing connecting straight onto Roof Terrace (x in [-13.6, -10.0], z in [-4.0, -1.4], y = 3.75..4.00, 2.6 m wide!)
  L.box(-13.6, 3.75, -4.0, -10.0, 4.0, -1.4, 'wood', WOOD);
  L.box(-13.6, 4.0, -4.0, -10.0, 5.05, -3.82, 'wood', TEAL); // North rail
  L.box(-13.6, 4.0, -3.82, -13.42, 5.05, -1.4, 'wood', TEAL); // West rail

  // ROOF RECOVERY TERRACE (y = 4.0, x in [-10.0, 10.0], z in [-7.6, 7.6]) + GAZEBO + GIANT GLOWING VET CROSS!
  L.box(-9.4, 4.0, -7.0, 9.4, 4.03, 7.0, 'moss', 0x62a84a, { noCol: true });
  // Perimeter Terrace Parapets (open at West stair arrival z in [-3.8, -1.4]!)
  L.box(-10.0, 4.0, -7.6, 10.0, 5.05, -7.35, 'plaster', WHITE);
  L.box(-10.0, 4.0, 7.35, 10.0, 5.05, 7.6, 'plaster', WHITE);
  L.box(9.75, 4.0, -7.35, 10.0, 5.05, 7.35, 'plaster', WHITE);
  L.box(-10.0, 4.0, -7.35, -9.75, 5.05, -3.85, 'plaster', WHITE);
  L.box(-10.0, 4.0, -1.35, -9.75, 5.05, 7.35, 'plaster', WHITE);
  // Shaded Rooftop Solarium Gazebo (x in [-4.4, 4.4], z in [-3.8, 3.8], y = 4.0..8.2) — double-sided wood roof!
  for (const px of [-4.1, 4.1]) for (const pz of [-3.5, 3.5]) {
    L.box(px - 0.16, 4.0, pz - 0.16, px + 0.16, 7.05, pz + 0.16, 'wood', WHITE);
  }
  L.ramp(-4.6, 7.05, -4.0, 4.6, 8.25, 0, 'z+', 'wood', TEAL, { side: ['wood', WHITE] });
  L.ramp(-4.6, 7.05, 0, 4.6, 8.25, 4.0, 'z-', 'wood', TEAL, { side: ['wood', WHITE] });
  L.prop('lm_roof_underside', 0, 7.0, 0, 0, { w: 8.8, l: 7.8, h: 1.18, ridge: 'x', c: 0x6b4324, gableC: WHITE, beamC: 0x4b2f1c, trusses: 3 });
  L.prop('lm_lantern', -2.0, 6.95, 0, 0, { style: 'pendant', drop: 0.42 });
  L.prop('lm_lantern', 2.0, 6.95, 0, 0, { style: 'pendant', drop: 0.42 });
  // GIANT ROOFTOP GLOWING EMERALD VET CROSS BEACON (y = 8.22..10.4, readable from 60 m!)
  L.prop('lm_vet_cross', 0, 8.22, 0, 0, { s: 0.85 });
  // Terrace Lounge Furnishings (clear of West entry path [-7.0, -2.6] -> [0, 0]!)
  L.bench(7.4, 4.0, 0, 1);
  L.thing('lm_dog_bed', 2.2, 4.0, -2.2, 0, [1.5, 0.45, 1.15], 'cloth', { c: YELLOW });
  L.prop('lm_pet_bowl', 2.2, 4.03, 2.2, 0);
  L.thing('lm_flowerbed', -6.4, 4.0, 5.4, 0, [3.0, 0.55, 1.0], 'wood', { w: 3.0, d: 1.0 });
  L.thing('lm_flowerbed', 6.4, 4.0, 5.4, 0, [3.0, 0.55, 1.0], 'wood', { w: 3.0, d: 1.0 });
  L.thing('lm_flowerbed', 6.4, 4.0, -5.4, 0, [3.0, 0.55, 1.0], 'wood', { w: 3.0, d: 1.0 });

  // PARKED SNOW-FREE PET AMBULANCE OUTSIDE ON EAST FORECOURT (tactical cover, strictly clear of East door!)
  L.thing('lm_ambulance', 13.8, 0, 4.4, 0, [2.3, 2.45, 5.5], 'metal', {});

  // Friendly Exterior Park Dress (strictly >= 2.5 m clear of all 3 doors & West stair foot!)
  L.thing('lm_flowerbed', -6.2, 0, 9.6, 0, [3.4, 0.55, 1.0], 'wood', { w: 3.4, d: 1.0 });
  L.thing('lm_flowerbed', 6.2, 0, 9.6, 0, [3.4, 0.55, 1.0], 'wood', { w: 3.4, d: 1.0 });
  L.thing('lm_hedge', -6.2, 0, -9.6, 0, [3.6, 1.1, 0.9], 'moss', { w: 3.6 });
  L.thing('lm_hedge', 6.2, 0, -9.6, 0, [3.6, 1.1, 0.9], 'moss', { w: 3.6 });
  L.bench(-9.6, 0, 9.8, 2);
  L.bench(9.6, 0, 9.8, 2);
  L.prop('lm_paw_print', -4.8, 3.25, 7.64, 2, { s: 0.72, c: TEAL });
  L.prop('lm_paw_print', 4.8, 3.25, 7.64, 2, { s: 0.72, c: TEAL });

  // Original Czech Veterinary Clinic Signs
  L.sign(0, 4.6, 7.66, 2, 7.4, 0.72, 'VETERINA PACKA & ČUMÁK – OČKUJEME BEZ ÚPLATKU', '#2f6d5e', '#fff4d8');
  L.sign(10.06, 4.55, 0, 3, 5.4, 0.58, 'POHOTOVOST 24/7 – SVAČINU NECHTE V AUTĚ', '#b8382c', '#fff4d8');
  L.sign(0, 4.55, -7.66, 0, 5.4, 0.56, 'ZADNÍ PŘÍJEM – KOČKY V PŘEPRAVCE', '#2a588a', '#ffe49e');
  L.sign(0, 7.35, 4.06, 2, 5.6, 0.56, 'STŘEŠNÍ REKONVALESCENCE – SLUNĚNÍ NA PŘEDPIS', '#4a3525', '#ffd24a');
}

// ===========================================================================
// BATCH 5 — THE BAY (maps: ['bay']) — Seaside wood, ropes, rust, sand, ZERO snow!
// ===========================================================================

// ---------------------------------------------------------------------------
// 21. BAY — Coastal Red-and-White Round Lighthouse & Keeper's House (w: 26, d: 28, h: 24)
// ---------------------------------------------------------------------------
function buildLighthouse(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const CREAM = 0xf4efe3, RED = 0xc9382e, BLUE = 0x3b6e8c, WOOD = 0xb8844c, DARK = 0x5c3c24, STONE = 0x8f8a7e;

  // Sandy coastal cobble apron & interior floors (visual)
  L.box(-11.4, 0.0, -7.4, 9.6, 0.025, 8.8, 'stone', 0xc9bea6, { noCol: true });
  L.box(-10.0, 0.0, -5.2, -2.4, 0.03, 5.2, 'wood', 0xb6824d, { noCol: true });
  L.box(0.1, 0.0, -3.1, 6.3, 0.03, 3.1, 'stone', 0x9b968a, { noCol: true });

  // TALL TAPERED ROUND RED/WHITE LIGHTHOUSE TOWER (center at x = 3.2, z = 0, h = 22.8 m!)
  L.prop('lm_lighthouse_tower', 3.2, 0, 0, 0);
  // Fitted invisible inner tower shell walls around the 6.2 x 6.2 m spiral stairwell (x in [0.1, 6.3], z in [-3.1, 3.1])
  // Leaves South portico opening (x in [2.0, 4.4], y = 0..2.55) & West breezeway opening (z in [-1.1, 1.1], y = 0..2.55)
  L.solid(6.3, 0, -3.5, 6.8, 10.8, 3.5, 'stone');                                   // East inner wall
  L.solid(-0.3, 0, -3.5, 6.8, 10.8, -3.1, 'stone');                                 // North inner wall
  L.solid(-0.3, 0, 3.1, 2.0, 10.8, 3.5, 'stone');                                   // South-West wall
  L.solid(4.4, 0, 3.1, 6.8, 10.8, 3.5, 'stone');                                    // South-East wall
  L.solid(2.0, 2.55, 3.1, 4.4, 10.8, 3.5, 'stone');                                 // Above South portal
  L.solid(-0.3, 0, -3.1, 0.1, 10.8, -1.1, 'stone');                                 // West-North wall
  L.solid(-0.3, 0, 1.1, 0.1, 10.8, 3.1, 'stone');                                   // West-South wall
  L.solid(-0.3, 2.55, -1.1, 0.1, 10.8, 1.1, 'stone');                               // Above West breezeway
  // Covered Masonry South Tower Entrance Portico (strictly z >= 3.5 -> zero poke into tower stairwell!)
  L.box(1.4, 0, 3.5, 1.85, 3.3, 6.2, 'plaster', CREAM);
  L.box(4.55, 0, 3.5, 5.0, 3.3, 6.2, 'plaster', CREAM);
  L.box(1.35, 3.05, 3.5, 5.05, 3.35, 6.28, 'wood', RED);
  L.prop('lm_lantern', 3.2, 3.04, 4.7, 0, { style: 'pendant', drop: 0.3 });

  // 6-FLIGHT COUNTER-CLOCKWISE SPIRAL INNER STAIR ALL THE WAY UP TO GALLERY (y = 0 -> 10.8 m, slope 0.5625!)
  // Flight 1 (East: z 1.6 -> -1.6, y 0 -> 1.8) + NE Landing 1
  L.ramp(4.8, 0, -1.6, 6.3, 1.8, 1.6, 'z-', 'wood', WOOD, { steps: true });
  L.prop('lm_ramp_underside', 5.55, 0, 0, 0, { w: 1.5, l: 3.2, h: 1.8, mat: 'wood', c: DARK, elevated: false });
  L.box(4.8, 1.55, -3.1, 6.3, 1.8, -1.6, 'wood', WOOD);
  // Flight 2 (North: x 4.8 -> 1.6, y 1.8 -> 3.6) + NW Landing 2
  L.ramp(1.6, 1.8, -3.1, 4.8, 3.6, -1.6, 'x-', 'wood', WOOD, { steps: true });
  L.prop('lm_ramp_underside', 3.2, 1.8, -2.35, 1, { w: 1.5, l: 3.2, h: 1.8, mat: 'wood', c: DARK, elevated: true });
  L.box(0.1, 3.35, -3.1, 1.6, 3.6, -1.6, 'wood', WOOD);
  // Flight 3 (West: z -1.6 -> 1.6, y 3.6 -> 5.4) + SW Landing 3 (3.6 m clear above West breezeway!)
  L.ramp(0.1, 3.6, -1.6, 1.6, 5.4, 1.6, 'z+', 'wood', WOOD, { steps: true });
  L.prop('lm_ramp_underside', 0.85, 3.6, 0, 2, { w: 1.5, l: 3.2, h: 1.8, mat: 'wood', c: DARK, elevated: true });
  L.box(0.1, 5.15, 1.6, 1.6, 5.4, 3.1, 'wood', WOOD);
  // Flight 4 (South: x 1.6 -> 4.8, y 5.4 -> 7.2) + SE Landing 4 (5.4 m clear above South door!)
  L.ramp(1.6, 5.4, 1.6, 4.8, 7.2, 3.1, 'x+', 'wood', WOOD, { steps: true });
  L.prop('lm_ramp_underside', 3.2, 5.4, 2.35, 3, { w: 1.5, l: 3.2, h: 1.8, mat: 'wood', c: DARK, elevated: true });
  L.box(4.8, 6.95, 1.6, 6.3, 7.2, 3.1, 'wood', WOOD);
  // Flight 5 (East: z 1.6 -> -1.6, y 7.2 -> 9.0) + NE Landing 5
  L.ramp(4.8, 7.2, -1.6, 6.3, 9.0, 1.6, 'z-', 'wood', WOOD, { steps: true });
  L.prop('lm_ramp_underside', 5.55, 7.2, 0, 0, { w: 1.5, l: 3.2, h: 1.8, mat: 'wood', c: DARK, elevated: true });
  L.box(4.8, 8.75, -3.1, 6.3, 9.0, -1.6, 'wood', WOOD);
  // Flight 6 (North: x 4.8 -> 1.6, y 9.0 -> 10.8) -> emerges directly onto Gallery & Lantern Room Deck!
  L.ramp(1.6, 9.0, -3.1, 4.8, 10.8, -1.6, 'x-', 'wood', WOOD, { steps: true });
  L.prop('lm_ramp_underside', 3.2, 9.0, -2.35, 1, { w: 1.5, l: 3.2, h: 1.8, mat: 'wood', c: DARK, elevated: true });

  // Tower Ground Floor Furnishing (strictly clear of S door x in [2.0, 4.4], W door z in [-1.1, 1.1] & Flight 1 East!)
  L.barrel(1.0, 0, -2.2, 0x8c3b28);
  L.barrel(2.0, 0, -2.2, 0x2f6d84);
  L.crate(3.4, 0, -2.2, 0.9);
  L.prop('lm_life_ring', 3.2, 1.75, -3.05, 2);
  L.prop('lm_lantern', 0.2, 2.2, -2.0, 3, { style: 'sconce' });
  L.prop('lm_lantern', 6.2, 5.2, 0, 1, { style: 'sconce' });
  L.prop('lm_lantern', 0.2, 8.2, 0, 3, { style: 'sconce' });

  // UPPER GALLERY & GLOWING LANTERN ROOM DECK (y = 10.8 m) WITH L-SHAPED STAIR HOLE (full >= 2.56 m headroom on Flight 5 & 6!)
  L.box(0.1, 10.55, -3.1, 1.6, 10.8, 3.1, 'wood', WOOD);   // West Lantern deck (Flight 6 arrival -> South door!)
  L.box(1.6, 10.55, -1.5, 4.7, 10.8, 3.1, 'wood', WOOD);   // Central Lantern deck supporting Fresnel Lens!
  L.box(4.7, 10.55, 0.2, 6.3, 10.8, 3.1, 'wood', WOOD);    // SE Lantern deck (strictly z >= 0.2 -> 2.56 m above Flight 5!)
  // Stairwell safety guardrail on Lantern Deck (strictly clear of West arrival x <= 1.6!)
  L.box(1.6, 10.8, -1.5, 4.7, 11.8, -1.32, 'metal', 0x383e46);
  L.box(4.52, 10.8, -1.32, 4.7, 11.8, 0.2, 'metal', 0x383e46);
  // Glowing Fresnel Lighthouse Beacon Lens in center of Lantern Room (radius 0.7 m -> walkable all around!)
  L.thing('lm_fresnel_lens', 3.2, 10.8, 0.5, 0, [1.2, 2.8, 1.2], 'metal', {});
  // Walkable 360-degree Cantilevered Gallery Balcony collider ring (around r = 3.2..5.45 m, y = 10.8) + perimeter railings!
  L.solid(-2.0, 10.55, 3.1, 8.4, 10.8, 5.2, 'stone');      // South balcony deck (outside South Lantern door!)
  L.solid(-2.0, 10.55, -5.2, 8.4, 10.8, -3.1, 'stone');    // North balcony deck
  L.solid(-2.0, 10.55, -3.1, 0.1, 10.8, 3.1, 'stone');     // West balcony deck
  L.solid(6.3, 10.55, -3.1, 8.4, 10.8, 3.1, 'stone');      // East balcony deck
  L.solid(-2.0, 10.8, 5.05, 8.4, 11.85, 5.25, 'metal');    // South balcony rail
  L.solid(-2.0, 10.8, -5.25, 8.4, 11.85, -5.05, 'metal');  // North balcony rail
  L.solid(-2.05, 10.8, -5.2, -1.85, 11.85, 5.2, 'metal');  // West balcony rail
  L.solid(8.25, 10.8, -5.2, 8.45, 11.85, 5.2, 'metal');    // East balcony rail
  // Lantern Room low sill colliders (y = 10.8..11.82 -> 1.0 m sill, FREE 360-degree view & line of fire at eye height!)
  L.solid(0.0, 10.8, 3.1, 2.0, 11.82, 3.4, 'metal');
  L.solid(4.4, 10.8, 3.1, 6.4, 11.82, 3.4, 'metal');
  L.solid(0.0, 10.8, -3.4, 6.4, 11.82, -3.1, 'metal');
  L.solid(-0.2, 10.8, -3.1, 0.1, 11.82, 3.1, 'metal');
  L.solid(6.3, 10.8, -3.1, 6.6, 11.82, 3.1, 'metal');

  // ATTACHED KEEPER'S COTTAGE (x in [-10.2, -2.2], z in [-5.4, 5.4], y = 0..4.0) + COVERED BREEZEWAY TO TOWER!
  L.wallX(-10.2, -2.2, 5.2, 0, 4.0, 0.4, [[-7.5, -4.9, 0, 2.55]], 'plaster', CREAM);  // South Cottage entrance 0
  L.wallX(-10.2, -2.2, -5.2, 0, 4.0, 0.4, [[-7.5, -4.9, 0, 2.55]], 'plaster', CREAM); // North Cottage entrance 1
  L.box(-10.2, 0, -5.0, -9.8, 4.0, 5.0, 'plaster', CREAM);                            // West Cottage wall
  L.wallZ(-2.4, -5.0, 5.0, 0, 4.0, 0.4, [[-1.1, 1.1, 0, 2.55]], 'plaster', CREAM);    // East wall -> Tower breezeway!
  // Covered Breezeway strictly x in [-2.2, -0.15] (cleanly flush outside BOTH Cottage & Tower walls — zero poke inside!)
  L.box(-2.2, 0, -1.65, -0.15, 3.25, -1.25, 'plaster', CREAM);
  L.box(-2.2, 0, 1.25, -0.15, 3.25, 1.65, 'plaster', CREAM);
  L.box(-2.2, 3.0, -1.65, -0.15, 3.3, 1.65, 'wood', RED);
  // Steep Double-Sided Weathered Coastal Roof over Keeper's Cottage (mat: 'wood' -> ZERO snow!)
  L.ramp(-10.6, 4.0, -5.8, -6.2, 6.4, 5.8, 'x+', 'wood', BLUE, { side: ['plaster', CREAM] });
  L.ramp(-6.2, 4.0, -5.8, -1.8, 6.4, 5.8, 'x-', 'wood', BLUE, { side: ['plaster', CREAM] });
  L.prop('lm_roof_underside', -6.2, 3.94, 0, 0, { w: 8.4, l: 11.2, h: 2.34, ridge: 'z', c: DARK, gableC: CREAM, beamC: 0x4b2f1c, trusses: 3 });
  // Clean Coastal Two-Tone Wainscoting + Matching Interior & Exterior Windows on Cottage!
  const cWall = { bandH: 1.15, lowC: 0x5c8ea8, hiC: CREAM, stripeC: BLUE, lowMat: 'wood', hiMat: 'plain' };
  L.prop('lm_stairwell_wall', -9.78, 0.03, 0, 3, { w: 9.8, h: 3.9, ...cWall });
  L.prop('lm_stairwell_wall', -2.62, 0.03, -3.1, 1, { w: 3.7, h: 3.9, ...cWall });
  L.prop('lm_stairwell_wall', -2.62, 0.03, 3.1, 1, { w: 3.7, h: 3.9, ...cWall });
  for (const wz of [-2.8, 2.8]) {
    L.prop('lm_window', -10.22, 1.2, wz, 1, { w: 1.6, h: 1.45, d: 0.16, lit: true, c: BLUE });
    L.prop('lm_window', -9.74, 1.2, wz, 3, { w: 1.6, h: 1.45, d: 0.12, lit: true, c: BLUE });
  }
  for (const wx of [-8.8, -3.6]) {
    L.prop('lm_window', wx, 1.2, 5.42, 2, { w: 1.5, h: 1.45, d: 0.16, lit: true, c: BLUE });
    L.prop('lm_window', wx, 1.2, 4.98, 0, { w: 1.5, h: 1.45, d: 0.12, lit: true, c: BLUE });
    L.prop('lm_window', wx, 1.2, -5.42, 0, { w: 1.5, h: 1.45, d: 0.16, lit: true, c: BLUE });
    L.prop('lm_window', wx, 1.2, -4.98, 2, { w: 1.5, h: 1.45, d: 0.12, lit: true, c: BLUE });
  }
  // Keeper's Cottage Interior (strictly clear of N/S x in [-7.5, -4.9] & East z in [-1.1, 1.1] breezeway!)
  L.thing('lm_furniture', -8.8, 0, 0, 3, [2.1, 0.95, 0.78], 'wood', { kind: 'desk', c: WOOD });
  L.thing('lm_bunk_bed', -8.6, 0, -3.6, 2, [2.0, 2.05, 1.0], 'wood', { c: BLUE });
  L.thing('lm_furniture', -8.6, 0, 3.4, 0, [1.5, 0.82, 1.5], 'wood', { kind: 'cafe_table' });
  L.thing('lm_bookshelf', -3.0, 0, -3.2, 1, [1.8, 1.6, 0.48], 'wood', { w: 1.8, h: 1.6 });
  L.thing('lm_radiator', -3.2, 0, 3.4, 0, [0.9, 1.4, 0.9], 'metal', { stove: true });
  L.prop('lm_poster', -9.74, 1.5, 0, 3, { w: 1.1, h: 1.35, c: BLUE, c2: 0xf2c144, v: 0 });
  L.prop('lm_life_ring', -2.66, 1.9, 2.2, 1);
  L.prop('lm_lantern', -6.2, 3.92, 2.4, 0, { style: 'pendant', drop: 0.55 });
  L.prop('lm_lantern', -6.2, 3.92, -2.4, 0, { style: 'pendant', drop: 0.55 });

  // Seaside Exterior Dress (clear of all 3 doors!)
  L.thing('lm_lobster_pot', -11.4, 0, 3.2, 0, [1.05, 0.65, 0.75], 'wood', { buoy: RED });
  L.thing('lm_lobster_pot', -11.4, 0, -3.2, 1, [1.05, 0.65, 0.75], 'wood', { buoy: 0xf2c144 });
  L.prop('lm_fish_net', 8.8, 0, 5.4, 1, { w: 3.4, h: 1.8 });
  L.prop('lm_reeds', 9.6, 0, -4.8, 0, { s: 1.15 });
  L.prop('lm_reeds', -11.2, 0, -6.4, 0, { s: 1.1 });
  L.bench(-2.6, 0, 7.6, 2);
  L.barrel(7.4, 0, 5.6, 0x8c3b28);
  L.crate(8.2, 0, 4.4, 0.9);
  L.prop('lm_life_ring', 1.4, 1.75, 6.24, 2);

  // Original Czech Lighthouse Joke Signs
  L.sign(3.2, 3.15, 6.34, 2, 4.8, 0.52, 'MAJÁK KVAKŮV ÚTES – SVÍTÍME I ZA MLHY', '#a82e26', '#fff4d8');
  L.sign(-6.2, 3.65, 5.46, 2, 5.2, 0.54, 'STRÁŽCE MAJÁKU – NERUŠIT, LEŠTÍM ČOČKU', '#244b66', '#ffe49e');
  L.sign(-6.2, 3.65, -5.46, 0, 4.8, 0.52, 'POZOR SCHODY – VÝTAH SEKL NEPTUN', '#4a3525', '#ffd24a');
}

// ---------------------------------------------------------------------------
// 22. BAY — Fishing Harbour with Pier, Two Cranes & Fish Hall (w: 36, d: 28, h: 12.5)
// ---------------------------------------------------------------------------
function buildHarbour(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const WOOD = 0x9b744b, DARK = 0x5c422a, TEAL = 0x2f7d84, RED = 0xb84232, CREAM = 0xf0e9d8, WATER = 0x2b6e82;

  // Flat Shallow Harbour Basin Water Plate (noCol: true — wadeable, zero stuck spots!) & North Stone Quay Apron
  L.box(-17.0, 0.0, -3.6, 17.0, 0.025, 13.4, 'plain', WATER, { noCol: true });
  L.box(-17.0, 0.0, -13.6, 17.0, 0.03, -3.6, 'stone', 0xb8ad98, { noCol: true });

  // TIMBER PIER ON PILES (y = 1.15..1.40) — Wide Quay Deck + South Finger Pier!
  L.box(-15.4, 1.15, -10.0, 15.4, 1.4, 0.2, 'wood', WOOD);
  L.box(-4.4, 1.15, 0.2, 4.4, 1.4, 11.4, 'wood', WOOD);
  // Visible Pier Pilings underneath & Bollards along edges
  for (const [px, pz] of [[-14.8, -0.4], [-9.6, -0.4], [-4.0, -0.4], [4.0, -0.4], [9.6, -0.4], [14.8, -0.4], [-4.0, 5.6], [4.0, 5.6], [-4.0, 10.8], [4.0, 10.8]]) {
    L.box(px - 0.2, 0, pz - 0.2, px + 0.2, 1.15, pz + 0.2, 'wood', DARK);
  }
  for (const [bx, bz] of [[-4.1, 2.4], [4.1, 2.4], [-4.1, 7.6], [4.1, 7.6], [-13.6, -0.1], [13.6, -0.1]]) {
    L.box(bx - 0.16, 1.4, bz - 0.16, bx + 0.16, 2.05, bz + 0.16, 'metal', 0x3b424a);
  }
  // Two Wide North Quay Access Ramps (y = 0 -> 1.4, slope = 0.389; East ramp aligns cleanly with Steel Crane Stair foot!)
  L.ramp(-11.4, 0, -13.6, -7.8, 1.4, -10.0, 'z+', 'wood', WOOD);
  L.prop('lm_ramp_underside', -9.6, 0, -11.8, 2, { w: 3.6, l: 3.6, h: 1.4, mat: 'wood', c: DARK, elevated: false });
  L.ramp(-0.8, 0, -13.6, 2.8, 1.4, -10.0, 'z+', 'wood', WOOD);
  L.prop('lm_ramp_underside', 1.0, 0, -11.8, 2, { w: 3.6, l: 3.6, h: 1.4, mat: 'wood', c: DARK, elevated: false });

  // GABLED FISH HALL (*RYBÍ HALA*, x in [-13.0, -1.6], z in [-9.0, -2.4], y = 1.4..5.0, 3 pier doors!)
  L.wallX(-13.0, -1.6, -2.58, 1.4, 5.0, 0.35, [[-8.7, -5.9, 1.4, 4.0]], 'wood', TEAL);   // South pier door 0
  L.wallZ(-1.78, -8.82, -2.75, 1.4, 5.0, 0.35, [[-7.0, -4.4, 1.4, 4.0]], 'wood', TEAL);  // East pier door 1
  L.wallZ(-12.82, -8.82, -2.75, 1.4, 5.0, 0.35, [[-7.0, -4.4, 1.4, 4.0]], 'wood', TEAL); // West pier door 2
  L.box(-13.0, 1.4, -9.0, -1.6, 5.0, -8.65, 'wood', TEAL);                               // North hall wall
  // Double-Sided Pitched Weathered-Wood Roof over Fish Hall (mat: 'wood' -> ZERO snow!)
  L.ramp(-13.4, 5.0, -9.4, -1.2, 7.2, -5.7, 'z+', 'wood', RED, { side: ['wood', CREAM] });
  L.ramp(-13.4, 5.0, -5.7, -1.2, 7.2, -2.0, 'z-', 'wood', RED, { side: ['wood', CREAM] });
  L.prop('lm_roof_underside', -7.3, 4.94, -5.7, 0, { w: 11.8, l: 7.0, h: 2.15, ridge: 'x', c: DARK, gableC: CREAM, beamC: 0x422d1c, trusses: 3 });
  // Clean Interior Coastal Wall Lining + Matching Exterior & Interior Windows on Fish Hall!
  L.prop('lm_stairwell_wall', -7.3, 1.42, -8.62, 2, { w: 10.9, h: 3.5, bandH: 1.15, lowC: 0x6ea6ac, hiC: CREAM, stripeC: TEAL, lowMat: 'plain', hiMat: 'plain' });
  for (const wx of [-10.6, -4.0]) {
    L.prop('lm_window', wx, 2.55, -2.38, 2, { w: 1.7, h: 1.4, d: 0.14, lit: true, c: CREAM });
    L.prop('lm_window', wx, 2.55, -2.78, 0, { w: 1.7, h: 1.4, d: 0.12, lit: true, c: CREAM });
    L.prop('lm_window', wx, 2.55, -9.02, 0, { w: 1.7, h: 1.4, d: 0.14, lit: true, c: CREAM });
    L.prop('lm_window', wx, 2.55, -8.58, 2, { w: 1.7, h: 1.4, d: 0.12, lit: true, c: CREAM });
  }
  // Fish Hall Interior Furnishing (strictly clear of S door x in [-8.7, -5.9] & E/W aisle z in [-7.0, -4.4]!)
  L.thing('lm_fish_stall', -10.2, 1.4, -7.8, 2, [3.2, 2.4, 1.05], 'wood', { w: 3.2 });
  L.thing('lm_fish_stall', -4.4, 1.4, -7.8, 2, [3.2, 2.4, 1.05], 'wood', { w: 3.2 });
  L.thing('lm_vet_scale', -7.3, 1.4, -8.0, 2, [0.95, 1.38, 0.72], 'metal', {}); // fish weighing scale
  L.thing('lm_lobster_pot', -10.8, 1.4, -3.4, 0, [1.05, 0.65, 0.75], 'wood', { buoy: RED });
  L.thing('lm_lobster_pot', -3.8, 1.4, -3.4, 0, [1.05, 0.65, 0.75], 'wood', { buoy: 0xf2c144 });
  L.barrel(-9.6, 1.4, -3.4, 0x3b6e8c);
  L.barrel(-5.0, 1.4, -3.4, 0x8c3b28);
  L.prop('lm_life_ring', -7.3, 3.0, -8.56, 2);
  L.prop('lm_lantern', -10.0, 4.92, -5.7, 0, { style: 'pendant', drop: 0.55 });
  L.prop('lm_lantern', -4.6, 4.92, -5.7, 0, { style: 'pendant', drop: 0.55 });

  // TWO TALL HARBOUR CRANES + UPPER CRANE DECK & COVERED CONTROL SHELTER (y = 4.8 m!)
  L.prop('lm_harbour_crane', 12.2, 1.4, -1.6, 0, { c: RED, cabC: TEAL });
  L.solid(10.7, 1.4, -3.1, 13.7, 5.2, -0.1, 'metal');
  L.prop('lm_harbour_crane', 0, 1.4, 8.6, 0, { c: 0x3b6e8c, cabC: RED });
  L.solid(-1.5, 1.4, 7.1, 1.5, 5.2, 10.1, 'metal');
  // Steel Stair climbing from Quay Deck (y = 1.4) up to Upper Crane Deck (y = 4.8, run = 6.2 m, slope = 0.548!)
  L.ramp(1.6, 1.4, -9.4, 7.8, 4.8, -7.4, 'x+', 'metal', 0x626c76, { steps: true });
  L.prop('lm_ramp_underside', 4.7, 1.4, -8.4, 3, { w: 2.0, l: 6.2, h: 3.4, mat: 'metal', c: 0x454c56, elevated: false });
  // Upper Crane Deck (x in [7.8, 14.4], z in [-9.4, -3.4], y = 4.55..4.80) + Steel Support Columns + Guardrails
  L.box(7.8, 4.55, -9.4, 14.4, 4.8, -3.4, 'metal', 0x5c6670);
  for (const sx of [8.1, 14.1]) for (const sz of [-9.1, -3.7]) L.box(sx - 0.16, 1.4, sz - 0.16, sx + 0.16, 4.55, sz + 0.16, 'metal', 0x454c56);
  L.box(7.8, 4.8, -9.4, 14.4, 5.85, -9.22, 'metal', RED);
  L.box(14.22, 4.8, -9.22, 14.4, 5.85, -3.4, 'metal', RED);
  L.box(7.8, 4.8, -3.58, 14.22, 5.85, -3.4, 'metal', RED);
  // Covered Crane Operator / Harbourmaster Shelter on Upper Deck (x in [9.2, 14.0], z in [-7.2, -3.6], y = 4.8..7.8)
  L.box(9.2, 4.8, -3.95, 14.0, 7.8, -3.6, 'wood', CREAM);
  L.box(13.65, 4.8, -7.2, 14.0, 7.8, -3.95, 'wood', CREAM);
  L.wallX(9.2, 14.0, -7.02, 4.8, 7.8, 0.35, [[9.6, 11.8, 4.8, 7.3]], 'wood', CREAM); // North arrival door!
  L.box(9.2, 4.8, -6.85, 9.55, 5.85, -3.95, 'wood', CREAM);                          // Panoramic West viewing counter
  L.ramp(8.8, 7.8, -7.6, 14.4, 9.0, -5.4, 'z+', 'wood', TEAL, { side: ['wood', CREAM] });
  L.ramp(8.8, 7.8, -5.4, 14.4, 9.0, -3.2, 'z-', 'wood', TEAL, { side: ['wood', CREAM] });
  L.prop('lm_roof_underside', 11.6, 7.74, -5.4, 0, { w: 5.2, l: 4.2, h: 1.18, ridge: 'x', c: DARK, gableC: CREAM, beamC: 0x422d1c, trusses: 2 });
  L.thing('lm_furniture', 12.4, 4.8, -4.6, 0, [2.1, 0.95, 0.78], 'wood', { kind: 'desk', c: WOOD });
  L.prop('lm_lantern', 11.6, 7.7, -5.4, 0, { style: 'pendant', drop: 0.36 });
  L.prop('lm_poster', 13.6, 5.9, -5.4, 1, { w: 1.0, h: 1.25, c: TEAL, c2: 0xf2c144, v: 0 });

  // MOORED FISHING BOATS, STACKS OF CRATES, NETS, LOBSTER POTS & HARBOUR LANTERNS!
  L.thing('lm_park_boat', -9.2, 0.03, 5.6, 1, [3.2, 0.65, 1.3], 'wood', { c: RED });
  L.thing('lm_park_boat', 9.2, 0.03, 5.6, 3, [3.2, 0.65, 1.3], 'wood', { c: TEAL });
  // Pier Cargo Stacks & Nets (strictly clear of NE/NW ramps, Fish Hall doors & Steel Stair foot!)
  L.crate(-2.6, 1.4, 3.6, 1.0);
  L.crate(-2.6, 2.4, 3.6, 0.85);
  L.crate(2.6, 1.4, 4.4, 1.0);
  L.thing('lm_lobster_pot', 2.6, 1.4, 2.8, 1, [1.05, 0.65, 0.75], 'wood', { buoy: 0xf2c144 });
  L.thing('lm_lobster_pot', 5.6, 1.4, -2.4, 0, [1.05, 0.65, 0.75], 'wood', { buoy: RED });
  L.thing('lm_lobster_pot', 5.6, 2.0, -2.4, 2, [1.05, 0.65, 0.75], 'wood', { buoy: TEAL });
  L.prop('lm_fish_net', -2.8, 1.4, 10.6, 0, { w: 3.2, h: 1.8 });
  L.prop('lm_fish_net', 6.2, 1.4, -0.4, 0, { w: 3.4, h: 1.8 });
  L.barrel(3.6, 1.4, -4.6, 0x8c3b28);
  L.barrel(4.6, 1.4, -4.6, 0x2f6d84);
  L.prop('lm_fishing_rack', 13.6, 1.4, -5.8, 1);
  L.garland([-4.0, 3.4, 0.2], [-4.0, 3.4, 10.8], 0.55);
  L.garland([4.0, 3.4, 0.2], [4.0, 3.4, 10.8], 0.55);

  // Original Czech Harbour Joke Signs
  L.sign(-7.3, 4.6, -2.32, 2, 6.2, 0.62, 'RYBÍ HALA U SLANÉ TRESKY – ČERSTVÉ OD VČERA', '#1f4e5c', '#ffe49e');
  L.sign(-7.3, 4.6, -9.06, 0, 5.4, 0.56, 'VÝKUP KAPRŮ – ŽRALOKY NEBEREME', '#8c3528', '#fff4d8');
  L.sign(11.6, 7.6, -3.54, 2, 4.4, 0.52, 'VELÍN JEŘÁBU – POZOR NA RACKY', '#4a3525', '#ffd24a');
}

// ---------------------------------------------------------------------------
// 23. BAY — Stranded Coastal Cargo Ship on Sand (w: 36, d: 24, h: 12.5)
// ---------------------------------------------------------------------------
function buildShipwreck(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const DECK = 0x8f6b46, RUST = 0x7c3a28, NAVY = 0x2f4b66, CREAM = 0xece6d6, DARK = 0x3b4248;

  // Golden Beach Sand & Lapping Shallow Surf on East Bow (visual only, noCol: true)
  L.box(-17.0, 0.0, -11.2, 17.0, 0.025, 11.2, 'plain', 0xe6d2a2, { noCol: true });
  L.box(9.6, 0.025, -11.2, 17.0, 0.04, 11.2, 'plain', 0x4ca6ba, { noCol: true });
  L.box(-11.4, 0.0, -4.1, 9.4, 0.03, 4.1, 'plain', 0x8a9298, { noCol: true });

  // 30 m ORGANIC STRANDED TRAWLER HULL (sharp pointed bow +X, rusted bottom, torn hull breaches & 12.4 m mast!)
  L.prop('lm_ship_hull', 0, 0, 0, 0);
  // Fitted invisible hull colliders following the Cargo Hold (leaving N & S torn hull breaches x in [0.4, 3.6] & Stern hatch open!)
  L.solid(-11.8, 0, 4.05, 0.4, 4.3, 4.55, 'metal');    // South aft hull
  L.solid(3.6, 0, 4.05, 10.6, 4.3, 4.55, 'metal');     // South fwd hull
  L.solid(-11.8, 0, -4.55, 0.4, 4.3, -4.05, 'metal');  // North aft hull
  L.solid(3.6, 0, -4.55, 10.6, 4.3, -4.05, 'metal');   // North fwd hull
  L.solid(-11.8, 0, -4.1, -11.3, 4.3, -1.4, 'metal');  // Stern transom North
  L.solid(-11.8, 0, 1.4, -11.3, 4.3, 4.1, 'metal');    // Stern transom South
  L.solid(-11.8, 2.75, -1.4, -11.3, 4.3, 1.4, 'metal');// Above stern cargo hatch
  L.solid(9.6, 0, -3.8, 12.6, 4.6, 3.8, 'metal');      // Forward tapered bow bulkhead
  L.solid(12.6, 0, -1.8, 15.6, 5.2, 1.8, 'metal');     // Pointed bow prow nose
  L.cyl(5.4, 0, 3.6, 12.4, 0.28, 'metal');             // Towering steel mast collider

  // MAIN WEATHER DECK SLAB (y = 3.35..3.60) WITH OPEN AFT-NORTH CARGO HATCH [-8.2, -3.6, -1.2, -1.6] (strictly clear of N breach!)
  L.slab(-11.8, -4.4, 10.6, 4.4, 3.35, 3.6, [-8.2, -3.6, -1.2, -1.6], 'wood', DECK);
  // Hold Companionway Stair up to Main Deck (x = -1.4 -> -8.0, z in [-3.4, -1.8], y = 0..3.6, slope = 0.545!)
  L.ramp(-8.0, 0, -3.4, -1.4, 3.6, -1.8, 'x-', 'metal', 0x5c646c, { steps: true });
  L.prop('lm_ramp_underside', -4.7, 0, -2.6, 1, { w: 1.6, l: 6.6, h: 3.6, mat: 'metal', c: DARK, elevated: false });
  // Cargo Hold Interior Furnishing (richly lit & stocked — strictly clear of N/S breaches, Stern hatch & Hold stair!)
  L.crate(-5.8, 0, 2.6, 1.1);
  L.crate(-4.5, 0, 2.6, 0.95);
  L.crate(-5.8, 1.1, 2.6, 0.9);
  L.crate(-3.1, 0, 2.8, 1.0);
  L.crate(4.9, 0, 2.5, 1.0);
  L.crate(7.4, 0, 2.2, 1.1);
  L.crate(7.4, 0, -2.4, 1.0);
  L.barrel(-8.6, 0, 2.8, RUST);
  L.barrel(-7.6, 0, 2.8, 0x9c6b3f);
  L.barrel(5.2, 0, -2.8, NAVY);
  L.barrel(8.4, 0, 1.1, RUST);
  // Sailor Canvas Hammocks, Smuggler Treasure Chest Joke, Fishing Nets, Lobster Pots & 6 Warm Hold Lamps!
  L.thing('lm_hammock', 6.4, 0, 3.45, 0, [2.5, 1.4, 0.72], 'cloth', { c: 0xdfd3ba });
  L.thing('lm_hammock', 6.4, 0, -3.45, 0, [2.5, 1.4, 0.72], 'cloth', { c: 0xd4c29e });
  L.thing('lm_treasure_chest', 8.5, 0, -0.7, 1, [1.25, 1.05, 0.78], 'wood', {});
  L.thing('lm_lobster_pot', 5.8, 0, 1.6, 0, [1.05, 0.65, 0.75], 'wood', { buoy: 0xf2c144 });
  L.thing('lm_lobster_pot', -8.8, 0, -2.8, 0, [1.05, 0.65, 0.75], 'wood', { buoy: 0xd84c3e });
  L.prop('lm_fish_net', -2.4, 0, 3.92, 0, { w: 3.4, h: 1.8 });
  L.prop('lm_fish_net', -8.4, 0, 3.92, 0, { w: 3.2, h: 1.8 });
  L.prop('lm_fish_net', 6.2, 0, -3.92, 2, { w: 3.0, h: 1.8 });
  L.prop('lm_life_ring', -6.8, 1.8, -3.96, 2);
  L.prop('lm_life_ring', -2.2, 1.9, 3.96, 0);
  // Cargo Manifest & Treasure Joke Signs inside the Hold
  L.sign(-11.2, 2.1, 2.6, 3, 2.8, 0.56, 'SEZNAM NÁKLADU: 40× SLEĎ, 12× RUM, 1× KLÍČ', '#3b2e1c', '#ffe49e');
  L.sign(9.45, 2.15, -0.7, 1, 3.6, 0.5, 'POKLAD KAPITÁNA KVAKA – KOČIČÍ ZLATO', '#5a2a18', '#ffd24a');
  for (const [lx, lz] of [[-9.2, 0], [-5.2, 1.4], [-1.2, 1.4], [2.0, 0.4], [5.4, 0], [8.0, -0.4]]) {
    L.prop('lm_lantern', lx, 3.34, lz, 0, { style: 'pendant', drop: 0.34 });
  }

  // MAIN DECK COVER & STERN BRIDGE COMPANIONWAY STAIR (y = 3.6 -> 6.4, slope = 0.519!)
  L.box(-8.2, 3.6, -1.6, -1.2, 4.55, -1.42, 'metal', RUST); // Cargo hatch south coaming rail
  // Sturdy steel bridge support stanchions on Main Deck (leaves z in [-3.0, 1.4] wide open!)
  L.box(-5.5, 3.6, -3.35, -5.2, 6.15, -3.05, 'metal', DARK);
  L.box(-5.5, 3.6, 1.45, -5.2, 6.15, 1.75, 'metal', DARK);
  L.ramp(-9.4, 3.6, 1.8, -4.0, 6.4, 3.6, 'x-', 'metal', 0x5c646c, { steps: true });
  L.prop('lm_ramp_underside', -6.7, 3.6, 2.7, 1, { w: 1.8, l: 5.4, h: 2.8, mat: 'metal', c: DARK, elevated: false });
  // Main Deck Cover Props (clear of Hold hatch exit x = -3.4 & Bridge stair foot (-3.4, 2.7)!)
  L.crate(2.2, 3.6, 2.4, 1.0);
  L.crate(7.8, 3.6, -2.2, 1.0);
  L.barrel(7.8, 3.6, 2.4, RUST);
  L.thing('lm_lobster_pot', -0.4, 3.6, 2.6, 0, [1.05, 0.65, 0.75], 'wood', { buoy: 0xd84c3e });

  // CAPTAIN'S WHEELHOUSE / BRIDGE ON TOP (x in [-11.4, -5.2], z in [-3.4, 1.8], y = 6.4..9.4, double-sided roof!)
  L.box(-11.4, 6.15, 1.8, -9.4, 6.4, 3.8, 'wood', DECK); // Bridge stair top arrival landing!
  L.box(-11.4, 6.4, 3.62, -9.4, 7.45, 3.8, 'metal', RUST);
  L.box(-11.4, 6.4, 1.8, -11.22, 7.45, 3.62, 'metal', RUST);
  L.box(-11.4, 6.15, -3.4, -5.2, 6.4, 1.8, 'wood', DECK); // Bridge floor deck (bottom: true!)
  // Bridge Walls (leaving South arrival door x in [-11.1, -9.3] open straight from stair landing!)
  L.wallX(-11.4, -5.2, 1.62, 6.4, 9.2, 0.35, [[-11.1, -9.3, 6.4, 8.8]], 'metal', CREAM);
  L.box(-11.4, 6.4, -3.4, -5.2, 9.2, -3.05, 'metal', CREAM);
  L.box(-11.4, 6.4, -3.05, -11.05, 9.2, 1.45, 'metal', CREAM);
  L.box(-5.55, 6.4, -3.05, -5.2, 9.2, 1.45, 'metal', CREAM);
  // Double-Sided Flat Bridge Roof Slab (y = 9.15..9.45 -> bottom: true guarantees front-facing ceiling!)
  L.box(-11.6, 9.15, -3.6, -5.0, 9.45, 2.0, 'metal', RUST);
  // Matching Exterior & Interior Panoramic Bridge Windows on East, North & South!
  for (const wz of [-1.8, 0.2]) {
    L.prop('lm_window', -5.18, 7.45, wz, 3, { w: 1.5, h: 1.25, d: 0.14, lit: true, c: NAVY });
    L.prop('lm_window', -5.58, 7.45, wz, 1, { w: 1.5, h: 1.25, d: 0.12, lit: true, c: NAVY });
  }
  L.prop('lm_window', -8.2, 7.45, -3.42, 0, { w: 2.2, h: 1.25, d: 0.14, lit: true, c: NAVY });
  L.prop('lm_window', -8.2, 7.45, -3.02, 2, { w: 2.2, h: 1.25, d: 0.12, lit: true, c: NAVY });
  // Wheelhouse Interior: Ship's Wooden Helm Wheel, Navigation Chart Desk, Life Ring & Warm Pendants!
  L.thing('lm_ship_helm', -6.4, 6.4, -0.8, 3, [0.72, 1.4, 0.96], 'wood', {});
  L.thing('lm_furniture', -8.2, 6.4, -2.5, 2, [2.1, 0.95, 0.78], 'wood', { kind: 'desk', c: DECK });
  L.prop('lm_poster', -11.0, 7.5, -0.8, 3, { w: 1.1, h: 1.25, c: NAVY, c2: 0xf2c144, v: 0 });
  L.prop('lm_life_ring', -7.2, 7.8, 1.42, 0);
  L.prop('lm_lantern', -8.2, 9.14, -0.8, 0, { style: 'pendant', drop: 0.36 });

  // Beach Sand Cover Outside Hull (strictly clear of N & S breaches x in [0.4, 3.6] & Stern hatch x = -11.4!)
  L.crate(-5.6, 0, 7.6, 1.0);
  L.crate(7.8, 0, 7.2, 1.0);
  L.barrel(-4.4, 0, 7.8, RUST);
  L.barrel(7.4, 0, -7.2, NAVY);
  L.thing('lm_lobster_pot', -5.8, 0, -7.4, 0, [1.05, 0.65, 0.75], 'wood', { buoy: 0xd84c3e });
  L.prop('lm_reeds', -14.2, 0, 8.2, 0, { s: 1.2 });
  L.prop('lm_reeds', -14.2, 0, -8.2, 0, { s: 1.15 });

  // Original Czech Shipwreck Joke Signs + Ship Name "MS KVAK" on BOTH Exterior Bow Sides!
  L.sign(-8.2, 8.85, 1.86, 2, 4.8, 0.52, 'MS KVAK – KAPITÁN ŠEL PRO PIVO', '#1f364d', '#ffe49e');
  L.sign(2.0, 3.85, 4.62, 2, 5.2, 0.54, 'VSTUP DÍROU – ZÁKAZ PARKOVÁNÍ NA PÍSKU', '#8c3528', '#fff4d8');
  L.sign(2.0, 3.85, -4.62, 0, 4.8, 0.52, 'NÁKLADOVÝ PROSTOR – POSLEDNÍ RYBA 1998', '#2f4b66', '#ffd24a');
  L.sign(8.2, 3.1, 4.35, 2, 2.8, 0.58, 'MS KVAK', '#1f364d', '#fff4d8');
  L.sign(8.2, 3.1, -4.35, 0, 2.8, 0.58, 'MS KVAK', '#1f364d', '#fff4d8');
}

// ---------------------------------------------------------------------------
// 24. BAY — Coastal River Mill with Giant Water Wheel & Bridge (w: 30, d: 24, h: 12.5)
// ---------------------------------------------------------------------------
function buildMill(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const STONE = 0x9b9484, CREAM = 0xf2ead8, WOOD = 0x9c6b3f, DARK = 0x5c3c24, ROOF = 0x7c3e2c, WATER = 0x3b8ea6;

  // Shimmering Millrace Stream on East (noCol: true — zero digging, wadeable!) & Stone Mill Floor
  L.box(6.4, 0.0, -11.4, 13.8, 0.025, 11.4, 'plain', WATER, { noCol: true });
  L.box(6.4, 0.0, -5.1, 13.8, 0.22, -4.5, 'stone', 0x7c7668, { noCol: true }); // visual low stone weir ripple bar
  L.box(-7.2, 0.0, -5.8, 6.0, 0.03, 5.8, 'stone', 0xaca494, { noCol: true });

  // MILL GROUND FLOOR STONE SHELL (x in [-7.6, 6.4], z in [-6.2, 6.2], y = 0..3.6, t = 0.4, 3 entrances!)
  L.wallX(-7.6, 6.4, 6.0, 0, 3.6, 0.4, [[2.6, 5.4, 0, 2.55]], 'stone', STONE);    // South door 0 (x = 4.0)
  L.wallX(-7.6, 6.4, -6.0, 0, 3.6, 0.4, [[2.7, 5.3, 0, 2.55]], 'stone', STONE);   // North door 2 (x = 4.0)
  L.wallZ(-7.4, -5.8, 5.8, 0, 3.6, 0.4, [[-1.1, 1.5, 0, 2.55]], 'stone', STONE);  // West cart door 1 (z = 0.2)
  L.box(6.0, 0, -5.8, 6.4, 3.6, 5.8, 'stone', STONE);                             // East millrace wall (holds water wheel!)

  // UPPER GRAIN LOFT HALF-TIMBERED SHELL (y = 3.6..7.0) + STEEP DOUBLE-SIDED WOOD ROOF (y = 7.0..11.2!)
  L.box(-7.6, 3.6, 5.8, 6.4, 7.0, 6.2, 'plaster', CREAM);
  L.box(-7.6, 3.6, -6.2, 6.4, 7.0, -5.8, 'plaster', CREAM);
  L.box(-7.6, 3.6, -5.8, -7.2, 7.0, 5.8, 'plaster', CREAM);
  L.box(6.0, 3.6, -5.8, 6.4, 7.0, 5.8, 'plaster', CREAM);
  L.prop('lm_trim', -0.6, 3.48, 0, 0, { w: 14.3, h: 0.24, d: 12.7, c: DARK });
  L.ramp(-8.0, 7.0, -6.6, -0.6, 11.2, 6.6, 'x+', 'wood', ROOF, { side: ['plaster', CREAM] });
  L.ramp(-0.6, 7.0, -6.6, 6.8, 11.2, 6.6, 'x-', 'wood', ROOF, { side: ['plaster', CREAM] });
  L.prop('lm_roof_underside', -0.6, 6.94, 0, 0, { w: 14.4, l: 12.8, h: 4.15, ridge: 'z', c: DARK, gableC: CREAM, beamC: 0x3f2818, trusses: 4 });

  // Clean Warm Interior Wall Cladding + Matching Exterior & Interior Windows on BOTH Floors!
  const mWall = { bandH: 1.15, lowC: 0xc2935e, hiC: CREAM, stripeC: DARK, lowMat: 'wood', hiMat: 'plain' };
  L.prop('lm_stairwell_wall', 5.98, 0.03, 0, 1, { w: 11.4, h: 3.3, ...mWall });
  L.prop('lm_stairwell_wall', -2.5, 0.03, 5.78, 0, { w: 9.2, h: 3.3, ...mWall });
  L.prop('lm_stairwell_wall', -0.6, 3.62, 5.78, 0, { w: 13.0, h: 3.3, ...mWall });
  L.prop('lm_stairwell_wall', -0.6, 3.62, -5.78, 2, { w: 13.0, h: 3.3, ...mWall });
  L.prop('lm_stairwell_wall', -7.18, 3.62, 0, 3, { w: 11.4, h: 3.3, ...mWall });
  L.prop('lm_stairwell_wall', 5.98, 3.62, 0, 1, { w: 11.4, h: 3.3, ...mWall });
  for (const wx of [-4.6, -0.4]) {
    L.prop('lm_window', wx, 1.15, 6.22, 2, { w: 1.6, h: 1.45, d: 0.16, lit: true, c: DARK });
    L.prop('lm_window', wx, 1.15, 5.74, 0, { w: 1.6, h: 1.45, d: 0.12, lit: true, c: DARK });
    L.prop('lm_window', wx, 1.15, -6.22, 0, { w: 1.6, h: 1.45, d: 0.16, lit: true, c: DARK });
    L.prop('lm_window', wx, 1.15, -5.74, 2, { w: 1.6, h: 1.45, d: 0.12, lit: true, c: DARK });
  }
  for (const wx of [-4.6, -0.6, 3.4]) {
    L.prop('lm_window', wx, 4.65, 6.22, 2, { w: 1.6, h: 1.45, d: 0.16, lit: true, c: DARK });
    L.prop('lm_window', wx, 4.65, 5.74, 0, { w: 1.6, h: 1.45, d: 0.12, lit: true, c: DARK });
    L.prop('lm_window', wx, 4.65, -6.22, 0, { w: 1.6, h: 1.45, d: 0.16, lit: true, c: DARK });
    L.prop('lm_window', wx, 4.65, -5.74, 2, { w: 1.6, h: 1.45, d: 0.12, lit: true, c: DARK });
  }
  for (const wz of [-3.4, 3.4]) {
    L.prop('lm_window', -7.62, 1.15, wz, 1, { w: 1.5, h: 1.45, d: 0.16, lit: true, c: DARK });
    L.prop('lm_window', -7.14, 1.15, wz, 3, { w: 1.5, h: 1.45, d: 0.12, lit: true, c: DARK });
    L.prop('lm_window', -7.62, 4.65, wz, 1, { w: 1.5, h: 1.45, d: 0.16, lit: true, c: DARK });
    L.prop('lm_window', -7.14, 4.65, wz, 3, { w: 1.5, h: 1.45, d: 0.12, lit: true, c: DARK });
  }

  // GRAIN LOFT SLAB (y = 3.35..3.60) WITH FULL STAIR HOLE [-4.8, -5.8, 2.0, -3.4] + INTERIOR TIMBER STAIR!
  L.slab(-7.6, -6.2, 6.4, 6.2, 3.35, 3.6, [-4.8, -5.8, 2.0, -3.4], 'wood', WOOD);
  L.ramp(-4.6, 0, -5.6, 2.0, 3.6, -3.6, 'x+', 'wood', 0xb6824d, { steps: true });
  L.prop('lm_ramp_underside', -1.3, 0, -4.6, 3, { w: 2.0, l: 6.6, h: 3.6, mat: 'wood', c: DARK, elevated: false });
  L.box(-4.8, 3.6, -3.4, 2.0, 4.65, -3.22, 'wood', DARK); // Grain loft stair safety rail

  // GROUND GRINDING ROOM: Working Millstones, Flour Sacks, Miller's Desk & Barrels (clear of way[0] & all 3 doors!)
  L.thing('lm_millstone', 2.4, 0, -0.6, 0, [2.6, 2.5, 2.6], 'stone', {});
  L.thing('lm_flour_sacks', -1.6, 0, 4.8, 0, [1.5, 0.9, 1.2], 'cloth', {});
  L.thing('lm_flour_sacks', -3.6, 0, 4.8, 2, [1.5, 0.9, 1.2], 'cloth', {});
  L.thing('lm_flour_sacks', 4.8, 0, 1.2, 1, [1.5, 0.9, 1.2], 'cloth', {});
  L.thing('lm_furniture', -1.4, 0, 0.2, 0, [2.1, 0.95, 0.78], 'wood', { kind: 'desk', c: WOOD });
  L.barrel(-6.6, 0, 5.2, 0x7a4a2a);
  L.barrel(-5.6, 0, 5.2, 0x6b3e24);
  L.prop('lm_notice_board', 5.92, 1.55, 2.6, 1, { w: 1.5, h: 1.0, c: DARK });
  L.prop('lm_poster', 5.92, 1.4, -3.0, 1, { w: 1.05, h: 1.3, c: ROOF, c2: 0xf2c144, v: 0 });
  for (const [lx, lz] of [[0, 2.2], [-4.2, 1.2], [4.0, -3.6]]) L.prop('lm_lantern', lx, 3.34, lz, 0, { style: 'pendant', drop: 0.36 });

  // UPPER GRAIN LOFT (y = 3.6): Flour Sack Stacks, Grain Crates, Bunk, Desk & Warm Pendants (clear of way[0]!)
  L.thing('lm_flour_sacks', -4.8, 3.6, 4.4, 0, [1.5, 0.9, 1.2], 'cloth', {});
  L.thing('lm_flour_sacks', -2.6, 3.6, 4.4, 2, [1.5, 0.9, 1.2], 'cloth', {});
  L.thing('lm_flour_sacks', 4.6, 3.6, 4.4, 1, [1.5, 0.9, 1.2], 'cloth', {});
  L.thing('lm_bunk_bed', -5.6, 3.6, -0.4, 3, [2.0, 2.05, 1.0], 'wood', { c: ROOF });
  L.thing('lm_furniture', 1.4, 3.6, 4.8, 0, [2.1, 0.95, 0.78], 'wood', { kind: 'desk', c: WOOD });
  L.crate(-2.4, 3.6, -1.6, 1.0);
  L.crate(-2.4, 4.6, -1.6, 0.85);
  L.barrel(4.8, 3.6, 2.2, 0x7a4a2a);
  L.prop('lm_poster', 5.92, 5.0, -0.4, 1, { w: 1.1, h: 1.3, c: 0x3b6e8c, c2: 0xf2c144, v: 1 });
  L.prop('lm_lantern', -2.8, 6.9, 1.6, 0, { style: 'pendant', drop: 0.75 });
  L.prop('lm_lantern', 2.4, 6.9, 1.6, 0, { style: 'pendant', drop: 0.75 });

  // GIANT 6.2 m WOODEN WATER WHEEL ON EAST WALL + WALKABLE TIMBER ARCH FOOTBRIDGE OVER MILLRACE!
  L.prop('lm_water_wheel', 7.35, 0, -0.6, 0, { r: 3.1 });
  L.solid(6.6, 0, -3.7, 8.1, 6.3, 2.5, 'wood'); // water wheel collider strictly clear of bridge at z = 3.2..5.8!
  // Walkable Timber Arch Footbridge crossing the Millrace Stream (x = 6.2..13.8, z in [3.2, 5.8], y = 0 -> 0.95 -> 0!)
  L.ramp(6.2, 0, 3.2, 9.0, 0.95, 5.8, 'x+', 'wood', WOOD);
  L.box(9.0, 0.75, 3.2, 11.0, 0.95, 5.8, 'wood', WOOD);
  L.ramp(11.0, 0, 3.2, 13.8, 0.95, 5.8, 'x-', 'wood', WOOD);
  for (const sz of [3.2, 5.65]) L.box(9.0, 0.95, sz, 11.0, 1.9, sz + 0.15, 'wood', DARK);

  // Exterior Mill Yard Dress (flour cart cover, reeds along stream, benches — strictly clear of all 3 doors!)
  L.thing('lm_flour_sacks', -9.4, 0, 4.4, 0, [1.5, 0.9, 1.2], 'cloth', {});
  L.crate(-9.4, 0, -4.4, 1.0);
  L.bench(-4.2, 0, 8.4, 2);
  for (const [rx, rz] of [[13.2, -9.2], [13.2, -1.8], [13.2, 9.2], [7.2, -9.6], [7.2, 9.6]]) {
    L.prop('lm_reeds', rx, 0.02, rz, 0, { s: 1.15 });
  }

  // Original Czech Water-Mill Joke Signs
  L.sign(-0.6, 6.6, 6.26, 2, 6.2, 0.64, 'VODNÍ MLÝN U KLAPAČKY – MOUKA BEZ PÍSKU', '#5c3c24', '#ffe49e');
  L.sign(-0.6, 6.6, -6.26, 0, 5.4, 0.58, 'POZOR KOLO – VODNÍK MÁ PŘEDNOST', '#244b66', '#fff4d8');
  L.sign(-7.66, 3.25, 0.2, 1, 4.6, 0.52, 'PŘÍJEM OBILÍ – KACHNY ZDARMA', '#7c3e2c', '#ffd24a');
}

// ---------------------------------------------------------------------------
// 25. BAY — Straw-Roofed Beach Bar with Big Water Slide & Pool (w: 34, d: 28, h: 10.5)
// ---------------------------------------------------------------------------
function buildBeachBar(k, x, z, q, y) {
  const L = landmarkFrame(k, x, z, q, y);
  const WOOD = 0xc58a4b, DARK = 0x734a26, STRAW = 0xd6ab52, CORAL = 0xe85a4a, CYAN = 0x3ec4d6, CREAM = 0xf6f0de;

  // Golden Beach Sand + Flat Shallow Turquoise Splash Pool (noCol: true — zero digging, nobody ever gets stuck!)
  L.box(-16.2, 0.0, -13.2, 16.2, 0.025, 13.2, 'plain', 0xebd7a6, { noCol: true });
  L.box(5.0, 0.025, -7.2, 15.6, 0.045, 4.4, 'plain', 0xf4f0e4, { noCol: true }); // bright pool tile rim (flat, walkable!)
  L.box(5.4, 0.045, -6.8, 15.2, 0.06, 4.0, 'plain', CYAN, { noCol: true });      // shimmering shallow splash pool!
  L.box(-10.8, 0.0, -5.2, 0.4, 0.035, 5.2, 'wood', 0xb6824d, { noCol: true });   // timber bar deck floor

  // GROUND TIKI BEACH BAR PAVILION (x in [-11.0, 0.6], z in [-5.4, 5.4], y = 0..3.6, 3 wide beach entrances!)
  L.wallX(-11.0, 0.6, 5.22, 0, 3.6, 0.35, [[-6.8, -3.6, 0, 2.7]], 'wood', WOOD);   // South beach entrance 0 (x = -5.2)
  L.wallX(-11.0, 0.6, -5.22, 0, 3.6, 0.35, [[-6.8, -3.6, 0, 2.7]], 'wood', WOOD);  // North road entrance 1 (x = -5.2)
  L.wallZ(0.42, -5.05, 5.05, 0, 3.6, 0.35, [[0.8, 3.6, 0, 2.7]], 'wood', WOOD);    // East poolside door 2 (z = 2.2)
  L.box(-11.0, 0, -5.05, -10.65, 3.6, 5.05, 'wood', WOOD);                         // West bar back wall
  // Upper Cocktail Terrace Deck Slab (y = 3.35..3.60, bottom: true -> crisp 3.35 m bar ceiling!)
  L.box(-11.2, 3.35, -5.6, 0.8, 3.6, 5.6, 'wood', WOOD);
  // Matching Exterior & Interior Tropical Bar Windows + Striped Sun Awnings
  for (const wx of [-9.0, -1.6]) {
    L.prop('lm_window', wx, 1.15, 5.42, 2, { w: 1.6, h: 1.4, d: 0.14, lit: true, c: CREAM });
    L.prop('lm_window', wx, 1.15, 5.02, 0, { w: 1.6, h: 1.4, d: 0.12, lit: true, c: CREAM });
    L.prop('lm_window', wx, 1.15, -5.42, 0, { w: 1.6, h: 1.4, d: 0.14, lit: true, c: CREAM });
    L.prop('lm_window', wx, 1.15, -5.02, 2, { w: 1.6, h: 1.4, d: 0.12, lit: true, c: CREAM });
  }
  L.prop('lm_awning', -5.2, 3.25, 5.42, 2, { w: 4.8, d: 1.35, c: CORAL, c2: CREAM });
  L.prop('lm_awning', 0.62, 3.25, 2.2, 3, { w: 4.0, d: 1.25, c: CYAN, c2: CREAM });
  // Ground Tiki Bar Interior Furnishing: Backlit Bottle Shelves, Blender, Fruit, Tiki Masks, Menu Sign & Surfboards!
  L.prop('lm_tiki_backbar', -10.58, 0, 0, 3); // backlit shelves, bottles, smoothie blender, tropical fruit & 2 Tiki masks!
  L.sign(-10.52, 2.82, 0, 3, 4.5, 0.48, 'NÁPOJOVÝ LÍSTEK – KOKOS S RUMEM (KOKOS DOŠEL)', '#4a2b18', '#ffe49e');
  L.thing('lm_furniture', -9.2, 0, 0, 3, [4.0, 1.05, 0.88], 'wood', { kind: 'bar', w: 4.0, c: DARK });
  L.thing('lm_furniture', -1.8, 0, -3.4, 0, [1.5, 0.82, 1.5], 'wood', { kind: 'cafe_table' });
  L.thing('lm_furniture', -1.8, 0, -0.6, 0, [1.5, 0.82, 1.5], 'wood', { kind: 'cafe_table' });
  L.thing('lm_furniture', -8.8, 0, 4.1, 0, [2.1, 0.85, 0.85], 'cloth', { kind: 'sofa', c: CORAL });
  L.barrel(-9.8, 0, -4.1, 0x8c5930);
  L.barrel(-8.8, 0, -4.1, 0x3b8cc4);
  L.prop('lm_life_ring', -10.58, 2.05, -3.6, 3);
  L.prop('lm_poster', -10.58, 1.55, 3.8, 3, { w: 1.1, h: 1.35, c: CYAN, c2: 0xf2c144, v: 0 });
  L.prop('lm_surfboard', 0.16, 0, -3.8, 1, { c: CORAL, c2: 0xf2c144 });
  L.prop('lm_surfboard', 0.16, 0, -1.2, 1, { c: CYAN, c2: CREAM });
  L.prop('lm_surfboard', -10.3, 0, 4.5, 3, { c: 0xf2c144, c2: CORAL });
  for (const [lx, lz] of [[-5.2, 2.2], [-5.2, -2.2], [-2.0, 2.2], [-8.4, 0]]) {
    L.prop('lm_lantern', lx, 3.34, lz, 0, { style: 'pendant', drop: 0.34 });
  }

  // WEST EXTERIOR TIMBER STAIR UP TO UPPER COCKTAIL TERRACE (x in [-14.2, -12.0], z = 5.0 -> -2.2, y = 0..3.6, slope = 0.50!)
  L.ramp(-14.2, 0, -2.2, -12.0, 3.6, 5.0, 'z-', 'wood', WOOD, { steps: true });
  L.prop('lm_ramp_underside', -13.1, 0, 1.4, 0, { w: 2.2, l: 7.2, h: 3.6, mat: 'wood', c: DARK, elevated: false });
  // Top Landing connecting straight onto Upper Terrace (x in [-14.2, -11.0], z in [-4.8, -2.2], y = 3.35..3.60)
  L.box(-14.2, 3.35, -4.8, -11.0, 3.6, -2.2, 'wood', WOOD);
  L.box(-14.2, 3.6, -4.8, -11.0, 4.65, -4.62, 'wood', CORAL);
  L.box(-14.2, 3.6, -4.62, -14.02, 4.65, -2.2, 'wood', CORAL);

  // UPPER COCKTAIL TERRACE (y = 3.6) & DOUBLE-SIDED GOLDEN STRAW THATCHED ROOF (y = 6.6..9.4!)
  L.box(-11.2, 3.6, -5.6, 0.8, 4.65, -5.4, 'wood', DARK); // North rail
  L.box(-11.2, 3.6, 5.4, 0.8, 4.65, 5.6, 'wood', DARK);   // South rail
  L.box(-11.2, 3.6, -2.2, -11.0, 4.65, 5.4, 'wood', DARK); // West rail (open at stair landing z in [-4.8, -2.2]!)
  L.box(0.6, 3.6, -2.1, 0.8, 4.65, 5.4, 'wood', DARK);    // East rail (open at Water Slide entry z in [-4.4, -2.1]!)
  // 6 Timber Terrace Posts + Double-Sided Straw Thatched Roof (mat: 'wood' -> ZERO snow!)
  for (const px of [-10.8, -5.2, 0.4]) for (const pz of [-5.2, 5.2]) {
    L.box(px - 0.16, 3.6, pz - 0.16, px + 0.16, 6.65, pz + 0.16, 'wood', DARK);
  }
  L.ramp(-11.8, 6.65, -6.2, 1.4, 9.4, 0, 'z+', 'wood', STRAW, { side: ['wood', 0xc99c4a] });
  L.ramp(-11.8, 6.65, 0, 1.4, 9.4, 6.2, 'z-', 'wood', STRAW, { side: ['wood', 0xc99c4a] });
  L.prop('lm_roof_underside', -5.2, 6.6, 0, 0, { w: 12.8, l: 12.0, h: 2.72, ridge: 'x', c: 0x8f6b32, gableC: 0xc99c4a, beamC: DARK, trusses: 4 });
  // Upper Cocktail Terrace Furnishing (extra tables, colourful beach cushions & potted plants — strictly clear of way[0] & way[1]!)
  L.thing('lm_furniture', -9.4, 3.6, 2.2, 3, [3.2, 1.05, 0.88], 'wood', { kind: 'bar', w: 3.2, c: CORAL });
  L.thing('lm_furniture', -1.8, 3.6, 3.2, 0, [1.5, 0.82, 1.5], 'wood', { kind: 'cafe_table' });
  L.thing('lm_furniture', -1.8, 3.6, 0.4, 0, [1.5, 0.82, 1.5], 'wood', { kind: 'cafe_table' });
  L.thing('lm_furniture', -5.2, 3.6, 2.8, 0, [1.5, 0.82, 1.5], 'wood', { kind: 'cafe_table' });
  L.thing('lm_furniture', -3.6, 3.6, 4.5, 0, [1.5, 0.82, 1.5], 'wood', { kind: 'cafe_table' });
  L.thing('lm_furniture', -7.4, 3.6, 4.4, 0, [2.1, 0.85, 0.85], 'cloth', { kind: 'sofa', c: CYAN });
  L.thing('lm_room_screen', -8.2, 3.6, -1.2, 0, [2.0, 1.32, 0.3], 'wood', { w: 2.0, h: 1.32, c: 0xf2c144 });
  L.prop('lm_beach_cushion', -7.2, 3.6, 1.4, 0, { c: CORAL });
  L.prop('lm_beach_cushion', -3.5, 3.6, -0.8, 0, { c: 0xf2c144 });
  L.prop('lm_beach_cushion', -3.5, 3.6, 1.8, 0, { c: CYAN });
  L.thing('lm_flowerbed', -10.1, 3.6, 4.55, 0, [1.4, 0.55, 1.0], 'wood', { w: 1.4, d: 1.0 });
  L.thing('lm_flowerbed', -0.2, 3.6, 4.65, 0, [1.4, 0.55, 1.0], 'wood', { w: 1.4, d: 1.0 });
  L.thing('lm_flowerbed', -5.2, 3.6, -4.9, 0, [2.6, 0.55, 0.72], 'wood', { w: 2.6, d: 0.72 });
  for (const [lx, lz] of [[-8.0, 2.0], [-2.2, 2.0], [-8.0, -2.6], [-2.2, -2.6]]) {
    L.prop('lm_lantern', lx, 6.55, lz, 0, { style: 'pendant', drop: 0.45 });
  }

  // GIANT CURVED WATER SLIDE FROM UPPER TERRACE DOWN TO SHALLOW SPLASH POOL (x = 0.6 -> 8.2, z in [-4.4, -2.2], slope = 0.474!)
  L.rampCol(0.6, 0, -4.4, 8.2, 3.6, -2.2, 'x-', 'metal');
  L.prop('lm_water_slide', 4.4, 0, -3.3, 0, { l: 7.6, w: 2.0, h: 3.6 });

  // BEACH DRESS: SURFBOARDS, STRIPED PARASOLS, DECK CHAIRS & FULL VOLLEYBALL NET (strictly clear of doors & pool slide!)
  for (const [px, pz, pc] of [[12.6, 6.8, CORAL], [4.2, 7.6, CYAN], [-1.2, 9.6, 0xf2c144], [-9.6, 9.6, CORAL]]) {
    L.prop('lm_parasol', px, 0, pz, 0, { r: 1.55, h: 2.35, c: pc, c2: CREAM });
    L.cyl(px, pz, 0, 2.3, 0.09, 'wood');
    L.thing('lm_deck_chair', px + 1.15, 0, pz + 0.6, 0, [0.85, 0.78, 1.15], 'wood', { c: pc });
  }
  for (const [sx, sz, sq, sc] of [[2.8, -8.4, 0, CORAL], [3.8, -8.6, 0, CYAN], [-12.4, 9.2, 2, 0xf2c144], [-13.4, 9.0, 2, CYAN]]) {
    L.thing('lm_surfboard', sx, 0, sz, sq, [0.58, 2.05, 0.16], 'wood', { c: sc, c2: CREAM });
  }
  // Beach Volleyball Net on SE Sand Court (x in [5.4, 13.0], z = 10.6 -> posts solid at ends!)
  L.prop('lm_volleyball_net', 9.2, 0, 10.6, 0, { w: 7.4 });
  L.cyl(5.5, 10.6, 0, 2.35, 0.12, 'wood');
  L.cyl(12.9, 10.6, 0, 2.35, 0.12, 'wood');
  L.thing('lm_flowerbed', -10.0, 0, -8.6, 0, [3.0, 0.55, 1.0], 'wood', { w: 3.0, d: 1.0 });
  L.garland([0.4, 6.4, 5.2], [5.5, 2.3, 10.6], 0.6);
  L.garland([-10.8, 6.4, 5.2], [-9.6, 2.3, 9.6], 0.5);

  // Original Czech Beach-Bar Joke Signs
  L.sign(-5.2, 6.85, 6.26, 2, 6.6, 0.68, 'PLÁŽOVÝ BAR U KOKOSU – RUM V CENĚ PÍSKU', '#b83c32', '#ffe49e');
  L.sign(-5.2, 6.85, -6.26, 0, 5.8, 0.62, 'TOBOGÁN PRO KACHNY – JÍZDA NA VLASTNÍ PEŘÍ', '#1f5e6e', '#fff4d8');
  L.sign(0.84, 3.9, 2.2, 3, 4.4, 0.48, 'ZÁKAZ POTÁPĚNÍ DO KOKTEJLŮ', '#4a3525', '#ffd24a');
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

  // --- Batch 2: Mountains ---
  ski_lift: {
    name: 'Lanovka na Sněžný kvák',
    w: 24, d: 36, h: 15,
    maps: ['mountains'],
    entrances: [
      { x: 0, z: 12.8, y: 0, dx: 0, dz: -1 },
      { x: -8.8, z: 7.3, y: 0, dx: 1, dz: 0 },
      { x: 0, z: 2.2, y: 0.32, dx: 0, dz: 1 },
    ],
    ways: [
      [
        [10.0, 0, 11.6],
        [10.0, 0.32, 9.0],
        [10.0, 4.6, -0.2],
        [5.5, 4.6, -0.2],
        [0, 4.6, 4.5],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Outside approach south of exterior ski-lift staircase (open sky)' },
      { where: 'way', wi: 0, pi: 1, reason: 'Foot of uncovered exterior steel staircase (open sky)' },
      { where: 'way', wi: 0, pi: 2, reason: 'Uncovered east exterior upper stair landing outside pavilion eaves (open sky)' },
    ],
    build: buildSkiLift,
  },

  hut: {
    name: 'Horská chata U Zmrzlé kachny',
    w: 24, d: 22, h: 11.5,
    maps: ['mountains'],
    entrances: [
      { x: 0, z: 5.3, y: 0, dx: 0, dz: -1 },
      { x: 0, z: -6.8, y: 0, dx: 0, dz: 1 },
      { x: 8.0, z: 3.2, y: 0, dx: -1, dz: 0 },
    ],
    ways: [
      [
        [9.8, 0, 3.2],
        [6.6, 0, 3.2],
        [6.6, 3.4, -5.5],
        [0, 3.4, -5.5],
        [0, 3.4, 2.5],
        [0, 3.4, 6.6],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Outside approach east of chalet boot-room entrance (open sky)' },
    ],
    build: buildHut,
  },

  observatory: {
    name: 'Hvězdárna Kvakova vyhlídka',
    w: 24, d: 24, h: 17.5,
    maps: ['mountains'],
    entrances: [
      { x: 0, z: 6.18, y: 0, dx: 0, dz: -1 },
      { x: 0, z: -6.18, y: 0, dx: 0, dz: 1 },
    ],
    ways: [
      [
        [0, 0, 10.4],
        [0, 0, 4.0],
        [4.55, 0, 3.6],
        [4.55, 4.0, -3.7],
        [-3.6, 4.0, -2.8],
        [-3.6, 4.0, 0],
        [-8.0, 4.0, 0],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Outside approach south of observatory balcony overhang (open sky)' },
      { where: 'way', wi: 0, pi: 6, reason: 'Open-air 360-degree outer stargazing balcony (open sky)' },
    ],
    build: buildObservatory,
  },

  sawmill: {
    name: 'Horská pila U Třísek',
    w: 32, d: 24, h: 13,
    maps: ['mountains'],
    entrances: [
      { x: 0, z: 6.3, y: 0, dx: 0, dz: -1 },
      { x: 11.3, z: -0.5, y: 0, dx: -1, dz: 0 },
      { x: -11.3, z: 2.9, y: 0, dx: 1, dz: 0 },
    ],
    ways: [
      [
        [0, 0, 8.8],
        [0, 0, 3.6],
        [5.4, 0, 3.6],
        [5.4, 0, -6.1],
        [-4.0, 3.8, -6.1],
        [-6.0, 3.8, 0],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Outside log-yard approach south of sawmill eaves (open sky)' },
    ],
    build: buildSawmill,
  },

  bridge: {
    name: 'Kamenný most přes Vlčí strž',
    w: 36, d: 20, h: 14.6,
    maps: ['mountains'],
    entrances: [
      { x: 0, z: -3.4, y: 0, dx: 0, dz: 1 },
      { x: 0, z: 3.4, y: 0, dx: 0, dz: -1 },
      { x: -6.2, z: 3.2, y: 0, dx: 0, dz: -1 },
      { x: 6.4, z: 3.2, y: 0, dx: 0, dz: -1 },
    ],
    ways: [
      [
        [-17.8, 0, 0],
        [-6.3, 4.6, 0],
        [4.4, 4.6, 0],
        [4.4, 4.6, -4.8],
        [-5.6, 8.8, -4.8],
        [-6.3, 8.8, 0],
      ],
      [
        [17.8, 0, 0],
        [4.4, 4.6, 0],
        [4.4, 4.6, -4.8],
        [-5.6, 8.8, -4.8],
        [-6.3, 8.8, 0],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Outside west bridge approach road (open sky)' },
      { where: 'way', wi: 0, pi: 2, reason: 'Open-air stone bridge roadway over east span (open sky)' },
      { where: 'way', wi: 0, pi: 3, reason: 'Open-air north overlook stair landing (open sky)' },
      { where: 'way', wi: 1, pi: 0, reason: 'Outside east bridge approach road (open sky)' },
      { where: 'way', wi: 1, pi: 1, reason: 'Open-air stone bridge roadway over east span (open sky)' },
      { where: 'way', wi: 1, pi: 2, reason: 'Open-air north overlook stair landing (open sky)' },
    ],
    build: buildBridge,
  },

  // --- Batch 3: Jungle ---
  temple: {
    name: 'Chrámová pyramida boha Kvaka',
    w: 32, d: 32, h: 16,
    maps: ['jungle'],
    entrances: [
      { x: 0, z: -13.75, y: 0, dx: 0, dz: 1 },
      { x: -13.75, z: 0, y: 0, dx: 1, dz: 0 },
      { x: 13.75, z: 0, y: 0, dx: -1, dz: 0 },
    ],
    ways: [
      [
        [0, 0, 15.8],
        [0, 3.0, 10.8],
        [0, 6.0, 5.9],
        [0, 9.0, 0.8],
        [0, 9.0, -1.5],
      ],
      [
        [15.2, 0, 0],
        [10.7, 0, 0],
        [10.7, 3.0, -9.2],
        [12.9, 3.0, -9.2],
        [12.9, 3.0, -1.2],
        [4.0, 3.0, -1.2],
        [-7.2, 3.0, -1.2],
        [-7.2, 6.0, -8.8],
        [1.4, 9.0, -8.8],
        [1.4, 9.0, -6.6],
        [0, 9.0, -6.6],
        [0, 9.0, -1.5],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Foot of open-air grand ceremonial south temple stair (open sky)' },
      { where: 'way', wi: 0, pi: 1, reason: 'Open-air Terrace 1 landing on grand south stair (open sky)' },
      { where: 'way', wi: 0, pi: 2, reason: 'Open-air Terrace 2 landing on grand south stair (open sky)' },
      { where: 'way', wi: 0, pi: 3, reason: 'Open-air summit forecourt outside temple shrine portal (open sky)' },
      { where: 'way', wi: 1, pi: 0, reason: 'Outside approach east of temple ground portal (open sky)' },
      { where: 'way', wi: 1, pi: 2, reason: 'Open-air East Terrace 1 at top of interior stair 1 (open sky)' },
      { where: 'way', wi: 1, pi: 3, reason: 'Open-air East Terrace 1 outer walkway bypassing stair hole (open sky)' },
      { where: 'way', wi: 1, pi: 4, reason: 'Open-air East Terrace 1 outside Tier 2 door (open sky)' },
      { where: 'way', wi: 1, pi: 7, reason: 'Open-air West Terrace 2 at top of interior stair 2 (open sky)' },
      { where: 'way', wi: 1, pi: 8, reason: 'Open-air north summit landing at top of rear stair (open sky)' },
      { where: 'way', wi: 1, pi: 9, reason: 'Open-air north summit landing turning toward shrine (open sky)' },
      { where: 'way', wi: 1, pi: 10, reason: 'Open-air north summit bridge outside shrine door (open sky)' },
    ],
    build: buildTemple,
  },

  plane: {
    name: 'Vrak letadla Kvak Air 04',
    w: 36, d: 28, h: 10.5,
    maps: ['jungle'],
    entrances: [
      { x: 11.4, z: 0, y: 0.35, dx: -1, dz: 0 },
      { x: -1.8, z: 0, y: 0.35, dx: -1, dz: 0 },
      { x: 1.8, z: 0, y: 0.35, dx: 1, dz: 0 },
    ],
    ways: [
      [
        [-5.1, 0, 12.6],
        [-5.1, 3.65, 2.0],
        [-5.1, 3.65, 0],
        [-9.0, 3.65, 0],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Jungle clearing approach at tip of bent south wing ramp (open sky)' },
      { where: 'way', wi: 0, pi: 1, reason: 'Top of bent south wing meeting open-air fuselage roof (open sky)' },
      { where: 'way', wi: 0, pi: 2, reason: 'Open-air crashed fuselage spine vantage (open sky)' },
      { where: 'way', wi: 0, pi: 3, reason: 'Open-air front fuselage spine above cockpit (open sky)' },
    ],
    build: buildPlane,
  },

  treevillage: {
    name: 'Stromová vesnice Větvov',
    w: 34, d: 30, h: 17.5,
    maps: ['jungle'],
    entrances: [
      { x: 0, z: 10.45, y: 0, dx: 0, dz: -1 },
      { x: 0, z: 4.95, y: 0, dx: 0, dz: 1 },
      { x: -3.25, z: 7.8, y: 0, dx: 1, dz: 0 },
    ],
    ways: [
      [
        [-3.4, 0, 11.4],
        [-12.8, 1.8, 11.4],
        [-12.8, 3.6, 3.3],
        [-5.2, 3.6, 4.2],
        [5.2, 5.4, 4.2],
        [6.8, 5.4, 2.8],
        [6.8, 7.2, -7.0],
        [0.2, 7.2, -7.0],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Open-air jungle clearing foot of SW tree stair (open sky)' },
      { where: 'way', wi: 0, pi: 1, reason: 'Open-air SW tree stair mid-landing (open sky)' },
      { where: 'way', wi: 0, pi: 2, reason: 'Open-air Tree 1 timber platform deck (open sky)' },
      { where: 'way', wi: 0, pi: 3, reason: 'Open-air Tree 1 deck entering rope bridge 1 (open sky)' },
      { where: 'way', wi: 0, pi: 4, reason: 'Open-air Tree 2 timber platform deck (open sky)' },
      { where: 'way', wi: 0, pi: 5, reason: 'Open-air Tree 2 deck entering rope bridge 2 (open sky)' },
      { where: 'way', wi: 0, pi: 6, reason: 'Open-air Tree 3 Chief deck outside longhouse door (open sky)' },
    ],
    build: buildTreeVillage,
  },

  camp: {
    name: 'Výzkumný tábor Džungle-7',
    w: 32, d: 26, h: 15,
    maps: ['jungle'],
    entrances: [
      { x: -7.6, z: -2.75, y: 0, dx: 0, dz: -1 },
      { x: -2.75, z: -5.6, y: 0, dx: -1, dz: 0 },
      { x: -8.0, z: 2.75, y: 0, dx: 0, dz: 1 },
      { x: 3.55, z: 6.3, y: 0, dx: 1, dz: 0 },
    ],
    ways: [
      [
        [11.6, 0, -2.4],
        [11.6, 3.0, -10.4],
        [13.6, 3.0, -10.4],
        [13.6, 6.0, -2.5],
        [9.3, 6.0, -2.5],
        [9.3, 6.0, -6.5],
        [7.9, 6.0, -6.5],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Open-air camp clearing at foot of watchtower stair (open sky)' },
      { where: 'way', wi: 0, pi: 1, reason: 'Open-air watchtower mid-landing at 3 m (open sky)' },
      { where: 'way', wi: 0, pi: 2, reason: 'Open-air watchtower mid-landing turn (open sky)' },
      { where: 'way', wi: 0, pi: 3, reason: 'Open-air watchtower upper arrival landing (open sky)' },
      { where: 'way', wi: 0, pi: 4, reason: 'Open-air watchtower entry catwalk outside roof eaves (open sky)' },
    ],
    build: buildCamp,
  },

  idol: {
    name: 'Hlava kamenného boha Kvakotl',
    w: 28, d: 30, h: 17.5,
    maps: ['jungle'],
    entrances: [
      { x: 0, z: 7.25, y: 0, dx: 0, dz: -1 },
      { x: 0, z: -7.55, y: 0, dx: 0, dz: 1 },
      { x: -6.95, z: -4.1, y: 0, dx: 1, dz: 0 },
    ],
    ways: [
      [
        [0, 0, 10.6],
        [0, 0, 5.4],
        [5.3, 0, 5.4],
        [5.3, 3.6, -2.6],
        [5.3, 3.6, -5.6],
        [-4.6, 7.2, -5.6],
        [-5.0, 10.8, 3.3],
        [0, 10.8, 3.3],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Open-air jungle clearing in front of idol mouth entrance (open sky)' },
      { where: 'way', wi: 0, pi: 6, reason: 'Open-air idol crown terrace emerging from cave stair hatch (open sky)' },
      { where: 'way', wi: 0, pi: 7, reason: 'Open-air idol crown terrace panoramic summit (open sky)' },
    ],
    build: buildIdol,
  },

  // --- Batch 4: Dog Park ---
  agility: {
    name: 'Agility aréna Packa Cup',
    w: 36, d: 28, h: 10.5,
    maps: ['dogpark'],
    entrances: [
      { x: 0, z: -12.2, y: 0, dx: 0, dz: 1 },
      { x: -11.4, z: -8.5, y: 0, dx: 1, dz: 0 },
      { x: 11.4, z: -8.5, y: 0, dx: -1, dz: 0 },
      { x: 0, z: -6.2, y: 0, dx: 0, dz: -1 },
    ],
    ways: [
      [
        [-12.0, 0, 2.4],
        [-7.2, 0, 2.4],
        [-3.8, 0, 2.8],
        [0, 1.65, 2.8],
        [4.0, 0, 2.8],
        [4.0, 0, -1.4],
        [15.0, 0, -1.4],
        [15.0, 3.2, -11.3],
        [9.0, 3.2, -11.3],
        [6.2, 3.2, -9.4],
        [0, 3.2, -9.4],
      ],
      [
        [-15.0, 0, -1.4],
        [-15.0, 3.2, -11.3],
        [-9.0, 3.2, -11.3],
        [-6.2, 3.2, -9.4],
        [0, 3.2, -9.4],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Open-air agility lawn approaching west mouth of tunnel (open sky)' },
      { where: 'way', wi: 0, pi: 2, reason: 'Open-air agility arena between tunnel and A-frame (open sky)' },
      { where: 'way', wi: 0, pi: 3, reason: 'Open-air summit of climbable agility A-frame (open sky)' },
      { where: 'way', wi: 0, pi: 4, reason: 'Open-air agility arena east of A-frame (open sky)' },
      { where: 'way', wi: 0, pi: 5, reason: 'Open-air agility lawn north aisle (open sky)' },
      { where: 'way', wi: 0, pi: 6, reason: 'Open-air foot of east grandstand stair (open sky)' },
      { where: 'way', wi: 0, pi: 7, reason: 'Open-air east grandstand stair top landing (open sky)' },
      { where: 'way', wi: 0, pi: 8, reason: 'Open-air east promenade of north grandstand deck (open sky)' },
      { where: 'way', wi: 0, pi: 9, reason: 'Open-air deck just outside east commentator box eaves (open sky)' },
      { where: 'way', wi: 1, pi: 0, reason: 'Open-air foot of west grandstand stair (open sky)' },
      { where: 'way', wi: 1, pi: 1, reason: 'Open-air west grandstand stair top landing (open sky)' },
      { where: 'way', wi: 1, pi: 2, reason: 'Open-air west promenade of north grandstand deck (open sky)' },
      { where: 'way', wi: 1, pi: 3, reason: 'Open-air deck just outside west commentator box eaves (open sky)' },
    ],
    build: buildAgility,
  },

  kennel: {
    name: 'Psí hotel U Zlaté misky',
    w: 28, d: 24, h: 11.5,
    maps: ['dogpark'],
    entrances: [
      { x: 0, z: 7.8, y: 0, dx: 0, dz: -1 },
      { x: 0, z: -7.8, y: 0, dx: 0, dz: 1 },
      { x: 10.8, z: 0, y: 0, dx: -1, dz: 0 },
    ],
    ways: [
      [
        [0, 0, 10.0],
        [0, 0, 5.0],
        [0, 0, -6.4],
        [9.4, 3.4, -6.4],
        [9.4, 3.4, -3.2],
        [9.4, 6.8, 6.0],
        [-1.0, 6.8, 6.0],
        [-1.0, 6.8, -0.8],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Outside approach south of kennel hotel entrance awning (open sky)' },
      { where: 'way', wi: 0, pi: 5, reason: 'Open-air roof dog-run stair arrival deck (open sky)' },
      { where: 'way', wi: 0, pi: 6, reason: 'Open-air roof dog-run south turf walkway (open sky)' },
    ],
    build: buildKennel,
  },

  bonepark: {
    name: 'Obří kost – psí prolézačka',
    w: 32, d: 24, h: 10.5,
    maps: ['dogpark'],
    entrances: [
      { x: 0, z: -2.42, y: 0, dx: 0, dz: 1 },
      { x: 0, z: 2.42, y: 0, dx: 0, dz: -1 },
      { x: -3.42, z: 0, y: 0, dx: 1, dz: 0 },
    ],
    ways: [
      [
        [-14.2, 0, 9.0],
        [-14.2, 2.15, 0.2],
        [-7.4, 4.3, 0],
        [0, 4.3, 0],
      ],
      [
        [15.6, 0, 0],
        [7.4, 4.3, 0],
        [0, 4.3, 0],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Open-air playground path at foot of west climb net (open sky)' },
      { where: 'way', wi: 0, pi: 1, reason: 'Open-air west timber mid-platform deck (open sky)' },
      { where: 'way', wi: 0, pi: 2, reason: 'Open-air west knuckle boardwalk on top of giant bone (open sky)' },
      { where: 'way', wi: 1, pi: 0, reason: 'Open-air playground landing at foot of east slide (open sky)' },
      { where: 'way', wi: 1, pi: 1, reason: 'Open-air east knuckle boardwalk on top of giant bone (open sky)' },
    ],
    build: buildBonePark,
  },

  pond: {
    name: 'Rybniční pavilon U Kachního mola',
    w: 32, d: 28, h: 11.5,
    maps: ['dogpark'],
    entrances: [
      { x: 0, z: 6.22, y: 1.4, dx: 0, dz: -1 },
      { x: -6.22, z: 0, y: 1.4, dx: 1, dz: 0 },
      { x: 6.22, z: 0, y: 1.4, dx: -1, dz: 0 },
    ],
    ways: [
      [
        [0, 0, 13.4],
        [0, 1.4, 7.6],
        [0, 1.4, 0],
        [-4.8, 1.4, 0],
        [-4.8, 1.4, -4.8],
        [3.6, 4.8, -4.8],
        [3.6, 4.8, 0],
        [0.2, 4.8, 0.2],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Open-air south pond shore approaching wooden pier (open sky)' },
      { where: 'way', wi: 0, pi: 1, reason: 'Open-air wooden south pier landing outside pavilion door (open sky)' },
    ],
    build: buildPond,
  },

  vet: {
    name: 'Veterinární klinika Packa & Čumák',
    w: 32, d: 24, h: 10.5,
    maps: ['dogpark'],
    entrances: [
      { x: 0, z: 7.4, y: 0, dx: 0, dz: -1 },
      { x: 0, z: -7.4, y: 0, dx: 0, dz: 1 },
      { x: 9.8, z: 0, y: 0, dx: -1, dz: 0 },
    ],
    ways: [
      [
        [-12.5, 0, 8.0],
        [-12.5, 4.0, -2.6],
        [-7.0, 4.0, -2.6],
        [0, 4.0, 0],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Open-air clinic path at foot of west exterior stair (open sky)' },
      { where: 'way', wi: 0, pi: 1, reason: 'Open-air west exterior stair top landing (open sky)' },
      { where: 'way', wi: 0, pi: 2, reason: 'Open-air roof recovery terrace west lawn (open sky)' },
    ],
    build: buildVet,
  },

  // --- Batch 5: The Bay ---
  lighthouse: {
    name: 'Maják Kvakův útes',
    w: 26, d: 28, h: 24,
    maps: ['bay'],
    entrances: [
      { x: -6.2, z: 5.2, y: 0, dx: 0, dz: -1 },
      { x: -6.2, z: -5.2, y: 0, dx: 0, dz: 1 },
      { x: 3.2, z: 6.0, y: 0, dx: 0, dz: -1 },
    ],
    ways: [
      [
        [3.2, 0, 7.6],
        [3.2, 0, 2.3],
        [5.55, 0, 2.3],
        [5.55, 1.8, -2.35],
        [0.85, 3.6, -2.35],
        [0.85, 5.4, 2.35],
        [5.55, 7.2, 2.35],
        [5.55, 9.0, -2.35],
        [0.85, 10.8, -2.35],
        [0.85, 10.8, 2.1],
        [3.2, 10.8, 2.1],
        [3.2, 10.8, 4.2],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Open-air coastal path south of lighthouse portico (open sky)' },
      { where: 'way', wi: 0, pi: 11, reason: 'Open-air 360-degree cantilevered lighthouse gallery balcony (open sky)' },
    ],
    build: buildLighthouse,
  },

  harbour: {
    name: 'Rybářský přístav U Slané tresky',
    w: 36, d: 28, h: 12.5,
    maps: ['bay'],
    entrances: [
      { x: -7.3, z: -2.58, y: 1.4, dx: 0, dz: -1 },
      { x: -1.78, z: -5.7, y: 1.4, dx: -1, dz: 0 },
      { x: -12.82, z: -5.7, y: 1.4, dx: 1, dz: 0 },
    ],
    ways: [
      [
        [0.4, 0, -13.8],
        [0.4, 1.4, -8.4],
        [8.8, 4.8, -8.4],
        [10.4, 4.8, -8.4],
        [10.4, 4.8, -5.4],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Open-air coastal road at foot of quay ramp (open sky)' },
      { where: 'way', wi: 0, pi: 1, reason: 'Open-air quay deck at foot of steel crane stair (open sky)' },
      { where: 'way', wi: 0, pi: 2, reason: 'Open-air upper steel crane walkway arrival landing (open sky)' },
      { where: 'way', wi: 0, pi: 3, reason: 'Open-air crane deck outside operator shelter door (open sky)' },
    ],
    build: buildHarbour,
  },

  shipwreck: {
    name: 'Ztroskotaná loď MS Kvak',
    w: 36, d: 24, h: 12.5,
    maps: ['bay'],
    entrances: [
      { x: 2.0, z: 4.2, y: 0, dx: 0, dz: -1 },
      { x: 2.0, z: -4.2, y: 0, dx: 0, dz: 1 },
      { x: -11.4, z: 0, y: 0, dx: 1, dz: 0 },
    ],
    ways: [
      [
        [2.0, 0, 6.4],
        [2.0, 0, 0],
        [-0.4, 0, -2.6],
        [-9.2, 3.6, -2.6],
        [-9.2, 3.6, 0.2],
        [-3.0, 3.6, 0.2],
        [-3.0, 3.6, 2.7],
        [-10.3, 6.4, 2.7],
        [-10.3, 6.4, 0.2],
        [-8.2, 6.4, -0.6],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Open-air sandy beach south of torn hull breach (open sky)' },
      { where: 'way', wi: 0, pi: 5, reason: 'Open-air main weather deck east of bridge overhang (open sky)' },
      { where: 'way', wi: 0, pi: 6, reason: 'Open-air main deck at foot of bridge stair (open sky)' },
      { where: 'way', wi: 0, pi: 7, reason: 'Open-air stern bridge stair landing outside wheelhouse door (open sky)' },
    ],
    build: buildShipwreck,
  },

  mill: {
    name: 'Vodní mlýn U Klapačky',
    w: 30, d: 24, h: 12.5,
    maps: ['bay'],
    entrances: [
      { x: 4.0, z: 6.0, y: 0, dx: 0, dz: -1 },
      { x: -7.4, z: 0.2, y: 0, dx: 1, dz: 0 },
      { x: 4.0, z: -6.0, y: 0, dx: 0, dz: 1 },
    ],
    ways: [
      [
        [4.0, 0, 8.2],
        [4.0, 0, 3.2],
        [-5.5, 0, 3.2],
        [-5.5, 0, -4.6],
        [3.4, 3.6, -4.6],
        [3.4, 3.6, 0.4],
        [0, 3.6, 0.4],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Open-air mill courtyard south of main entrance (open sky)' },
    ],
    build: buildMill,
  },

  beachbar: {
    name: 'Plážový bar U Kokosu & Tobogán',
    w: 34, d: 28, h: 10.5,
    maps: ['bay'],
    entrances: [
      { x: -5.2, z: 5.22, y: 0, dx: 0, dz: -1 },
      { x: -5.2, z: -5.22, y: 0, dx: 0, dz: 1 },
      { x: 0.42, z: 2.2, y: 0, dx: -1, dz: 0 },
    ],
    ways: [
      [
        [-13.1, 0, 7.0],
        [-13.1, 3.6, -3.4],
        [-5.2, 3.6, -3.4],
        [-5.2, 3.6, 0.6],
      ],
      [
        [10.4, 0, -3.3],
        [-0.2, 3.6, -3.3],
        [-5.2, 3.6, -3.3],
      ],
    ],
    skyExceptions: [
      { where: 'way', wi: 0, pi: 0, reason: 'Open-air beach sand at foot of west terrace stair (open sky)' },
      { where: 'way', wi: 0, pi: 1, reason: 'Open-air west stair landing outside thatched roof eaves (open sky)' },
      { where: 'way', wi: 1, pi: 0, reason: 'Open-air shallow splash pool at foot of water slide (open sky)' },
    ],
    build: buildBeachBar,
  },
};
