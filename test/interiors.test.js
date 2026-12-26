// Tests for interior props (client/render/map/interiors.js), room furnishing (shared/maps/interiors.js),
// and ground levelling + door-to-door passability of every shell across all five V3 maps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createKit } from '../shared/maps/kit.js';
import { createTown } from '../shared/maps/town.js';
import { INTERIORS, furnishRoom, pickInteriorKind } from '../shared/maps/interiors.js';
import { buildMap } from '../shared/maps/index.js';
import { createWorld } from '../shared/world.js';
import { HUNTER, MAPS } from '../shared/defs.js';
import { navOf } from '../server/nav.js';
import { Mesher } from '../client/render/map/mesh.js';
import { SMALL, tileMesher } from '../client/render/map/chunks.js';
import { buildProps } from '../client/render/map/props.js';
import { INTERIOR_PROPS } from '../client/render/map/interiors.js';

const CAP = { radius: HUNTER.radius, height: HUNTER.height, step: 0.45 };
const EXPECTED_KINDS = [
  'pub', 'kitchen', 'living', 'workshop', 'office', 'classroom',
  'shop', 'garage', 'attic', 'cellar', 'barn', 'tent', 'cabin',
  'pool', 'greenhouse', 'washroom', 'gallery', 'furniture', 'bakery', 'toys',
];
const OUTDOOR_PROPS = new Set(['tree', 'bush', 'plant', 'rock', 'log', 'stump', 'lamp', 'lamp2']);
const PLANT_TREES = new Set(['oak', 'gold', 'autumn', 'pine', 'mangrove']);

const VALID_MATS = new Set([
  'ballast', 'ice', 'pond', 'poster',
  'plain', 'plaster', 'concrete', 'brick', 'stone', 'wood', 'logs',
  'metal', 'roof', 'moss', 'cloth', 'crate', 'fencePanel',
  'house', 'panel', 'church', 'sign', 'glow',
]);

/** Asserts every number in a plain value tree is finite. */
function assertFiniteTree(val, label) {
  if (typeof val === 'number') {
    assert.ok(Number.isFinite(val), `non-finite number at ${label}: ${val}`);
    return;
  }
  if (!val || typeof val !== 'object') return;
  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i++) assertFiniteTree(val[i], `${label}[${i}]`);
    return;
  }
  for (const [k, v] of Object.entries(val)) assertFiniteTree(v, `${label}.${k}`);
}

/** Counts triangles and verifies materials, vertex counts and finite coords/normals. */
function inspectMesher(m, label) {
  let tris = 0, minY = Infinity, maxY = -Infinity;
  for (const [mat, b] of m.buckets) {
    assert.ok(VALID_MATS.has(mat), `${label}: unknown material "${mat}"`);
    assert.equal(b.pos.length % 9, 0, `${label}: "${mat}" vertex array not a multiple of 3`);
    for (let i = 0; i < b.pos.length; i += 3) {
      const x = b.pos[i], y = b.pos[i + 1], z = b.pos[i + 2];
      assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z), `${label}: non-finite vertex in "${mat}"`);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    for (let i = 0; i < b.nor.length; i++) assert.ok(Number.isFinite(b.nor[i]), `${label}: non-finite normal in "${mat}"`);
    tris += b.pos.length / 9;
  }
  return { tris, minY, maxY };
}

/** Casts a ray straight up (+Y) from (rx, ry, rz) to verify downward-facing front triangles exist. */
function rayUpMesh(m, rx, ry, rz) {
  let frontY = Infinity, backY = Infinity;
  for (const b of m.buckets.values()) {
    const pos = b.pos;
    for (let i = 0; i < pos.length; i += 9) {
      const ax = pos[i], ay = pos[i + 1], az = pos[i + 2];
      const bx = pos[i + 3], by = pos[i + 4], bz = pos[i + 5];
      const cx = pos[i + 6], cy = pos[i + 7], cz = pos[i + 8];
      if (rx < Math.min(ax, bx, cx) - 1e-6 || rx > Math.max(ax, bx, cx) + 1e-6) continue;
      if (rz < Math.min(az, bz, cz) - 1e-6 || rz > Math.max(az, bz, cz) + 1e-6) continue;
      const v0x = bx - ax, v0z = bz - az, v1x = cx - ax, v1z = cz - az;
      const det = v0x * v1z - v1x * v0z;
      if (Math.abs(det) < 1e-8) continue;
      const v2x = rx - ax, v2z = rz - az;
      const u = (v2x * v1z - v1x * v2z) / det;
      const v = (v0x * v2z - v2x * v0z) / det;
      const w = 1 - u - v;
      if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
      const hitY = w * ay + u * by + v * cy;
      if (hitY <= ry + 0.05) continue;
      if (det > 0) { if (hitY < frontY) frontY = hitY; }
      else { if (hitY < backY) backY = hitY; }
    }
  }
  return { frontY, backY };
}

/** Steers a hunter capsule directly towards target without jumping (same style as landmarks.test.js). */
function walkTo(world, pos, vel, target, maxTime) {
  const dt = 1 / 60;
  let t = 0;
  while (t < maxTime) {
    const dx = target[0] - pos[0], dz = target[2] - pos[2];
    const distXZ = Math.hypot(dx, dz), dy = Math.abs(pos[1] - target[1]);
    if (distXZ < 0.45 && dy < 0.65) return t;
    const spd = Math.min(HUNTER.walk, distXZ / dt);
    if (distXZ > 1e-4) { vel[0] = (dx / distXZ) * spd; vel[2] = (dz / distXZ) * spd; }
    else { vel[0] = 0; vel[2] = 0; }
    vel[1] -= HUNTER.gravity * dt;
    world.moveCapsule(pos, vel, dt, CAP);
    t += dt;
  }
  return Infinity;
}

/** Walks a sequence of 2D waypoints with moveCapsule, returning true if every target is reached. */
function walkWaypoints(world, startY, pts) {
  const pos = [pts[0][0], world.groundAt(pts[0][0], pts[0][1], startY + 1), pts[0][1]];
  const vel = [0, 0, 0];
  for (let i = 1; i < pts.length; i++) {
    const [tx, tz] = pts[i];
    const ty = world.groundAt(tx, tz, pos[1] + 1);
    const maxTime = Math.max(4, Math.hypot(tx - pos[0], tz - pos[2]) / 2.2 + 2.5);
    if (!Number.isFinite(walkTo(world, pos, vel, [tx, ty, tz], maxTime))) return false;
  }
  return true;
}

const hasOdd = (a, b) => Math.ceil((a - 1e-4 - 1) / 2) * 2 + 1 <= b + 1e-4;

function distBoxPoint(ax, az, bx, bz, px, pz) {
  const dx = px < ax ? ax - px : px > bx ? px - bx : 0;
  const dz = pz < az ? az - pz : pz > bz ? pz - bz : 0;
  return Math.hypot(dx, dz);
}

function distBoxSeg(ax, az, bx, bz, sx0, sz0, sx1, sz1) {
  const x0 = Math.min(sx0, sx1), x1 = Math.max(sx0, sx1);
  const z0 = Math.min(sz0, sz1), z1 = Math.max(sz0, sz1);
  const dx = x1 < ax ? ax - x1 : x0 > bx ? x0 - bx : 0;
  const dz = z1 < az ? az - z1 : z0 > bz ? z0 - bz : 0;
  return Math.hypot(dx, dz);
}

// --- 1. Client prop registry, triangle counts, SMALL chunk class & undersides ---

test('INTERIOR_PROPS: builders in range, 40-350 tris each (in_floor flat with UVs), SMALL chunk class, valid materials', async () => {
  const names = Object.keys(INTERIOR_PROPS);
  assert.ok(names.length >= 45 && names.length <= 85, `expected 45-85 interior props, got ${names.length}`);
  for (const name of names) {
    assert.ok(name.startsWith('in_'), `${name}: must start with in_`);
    assert.equal(typeof INTERIOR_PROPS[name], 'function', `${name}: not a function`);

    const prop = { type: name, x: 0, y: 0, z: 0, ry: 0 };
    const m = new Mesher();
    await buildProps(m, { id: 'city', props: [prop] }, { city: true, signs: [] });
    const { tris, maxY } = inspectMesher(m, name);
    if (name === 'in_floor') {
      assert.ok(tris >= 2 && tris <= 40, `in_floor: ${tris} triangles (expected 2-40)`);
      assert.ok(maxY < 0.05, `in_floor maxY=${maxY} >= 0.05`);
      for (const style of ['planks', 'tiles', 'concrete', 'stone', 'barn']) {
        const mf = new Mesher();
        await buildProps(mf, { id: 'city', props: [{ type: 'in_floor', x: 0, y: 0, z: 0, ry: 0, w: 8, d: 6, style }] }, { city: true, signs: [] });
        const { tris: ft } = inspectMesher(mf, `in_floor:${style}`);
        assert.ok(ft >= 2 && ft <= 40, `in_floor:${style} tris=${ft}`);
        let hasNonZeroUv = false;
        for (const b of mf.buckets.values()) {
          for (let i = 0; i < b.uv.length; i++) if (b.uv[i] !== 0) { hasNonZeroUv = true; break; }
        }
        assert.ok(hasNonZeroUv, `in_floor:${style} must emit non-zero UVs`);
      }
    } else {
      assert.ok(tris >= 40 && tris <= 350, `${name}: ${tris} triangles (expected 40-350)`);
    }

    // Must be registered in SMALL chunk class in tileMesher and restore m.cls afterwards
    const tm = tileMesher(Mesher, 64);
    await buildProps(tm, { id: 'city', props: [prop] }, { city: true, signs: [] });
    assert.ok(tm.set.classes.length > 0, `${name}: emitted no chunks`);
    assert.ok(tm.set.classes.every((c) => c === SMALL), `${name}: expected SMALL class (${SMALL}), got ${tm.set.classes}`);
    assert.equal(tm.cls, null, `${name}: left m.cls dirty`);

    // Collider-less floor props must obey height bounds
    if (name === 'in_plant') assert.ok(maxY < 0.35, `in_plant maxY=${maxY} >= 0.35`);
    if (name === 'in_cat') assert.ok(maxY < 0.35, `in_cat maxY=${maxY} >= 0.35`);
    if (name === 'in_carpet') assert.ok(maxY < 0.05, `in_carpet maxY=${maxY} >= 0.05`);
  }
});

test('overhead lamps, lanterns and ceiling beams are visible from below', async () => {
  const cases = [
    ...['shade', 'chandelier', 'cage', 'strip'].map((style) => ({ label: `in_lamp_hang:${style}`, prop: { type: 'in_lamp_hang', x: 0, y: 3.2, z: 0, ry: 0, style } })),
    { label: 'in_lantern', prop: { type: 'in_lantern', x: 0, y: 3.2, z: 0, ry: 0 } },
    { label: 'in_beam', prop: { type: 'in_beam', x: 0, y: 3.2, z: 0, ry: 0, w: 6 } },
  ];
  for (const { label, prop } of cases) {
    const m = new Mesher();
    await buildProps(m, { id: 'city', props: [prop] }, { city: true, signs: [] });
    const { tris } = inspectMesher(m, label);
    assert.ok(tris >= 40 && tris <= 350, `${label}: ${tris} tris`);
    const hit = rayUpMesh(m, 0.03, 1.5, 0.03);
    assert.ok(Number.isFinite(hit.frontY), `${label}: no front-facing downward surface visible from below`);
    assert.ok(hit.frontY <= hit.backY + 0.05, `${label}: back face (${hit.backY}) below front face (${hit.frontY})`);
  }
});

// --- 2. INTERIORS kinds, pickInteriorKind mapping & room variation ---

test('INTERIORS exports all 20 authored kinds and pickInteriorKind maps legacy/sign/material/map cues', () => {
  for (const k of EXPECTED_KINDS) {
    assert.ok(INTERIORS[k], `missing interior kind "${k}"`);
    assert.equal(INTERIORS[k].aliasOf, undefined, `kind "${k}" should be authored, not an alias`);
  }
  assert.equal(pickInteriorKind('hall', { sign: 'ZÁKLADNÍ ŠKOLA' }), 'classroom');
  assert.equal(pickInteriorKind('hall', { sign: 'ŠKOLA' }), 'classroom');
  assert.equal(pickInteriorKind('shop', { sign: 'ŠKOLA SURFU' }), 'shop');
  assert.equal(pickInteriorKind('hall', { sign: 'PLAVECKÁ HALA' }), 'pool');
  assert.equal(pickInteriorKind('hall', { sign: 'ORANŽERIE' }), 'greenhouse');
  assert.equal(pickInteriorKind('store', { sign: 'UMÝVÁRNA' }), 'washroom');
  assert.equal(pickInteriorKind('shop', { sign: 'GALERIE' }), 'gallery');
  assert.equal(pickInteriorKind('hall', { sign: 'VÝSTAVA PSŮ' }), 'gallery');
  assert.equal(pickInteriorKind('shop', { sign: 'NÁBYTEK PAŘEZ' }), 'furniture');
  assert.equal(pickInteriorKind('shop', { sign: 'PEKÁRNA' }), 'bakery');
  assert.equal(pickInteriorKind('shop', { sign: 'CUKRÁRNA' }), 'bakery');
  assert.equal(pickInteriorKind('shop', { sign: 'HRAČKÁŘSTVÍ' }), 'toys');
  assert.equal(pickInteriorKind('flat', { sign: 'SÝRY' }), 'shop');
  assert.equal(pickInteriorKind('shop', { sign: 'KOMPASY' }), 'shop');
  assert.equal(pickInteriorKind('hall', { sign: 'KONZERVÁRNA KVAK' }), 'workshop');
  assert.equal(pickInteriorKind('flat', { sign: 'KOŠÍKÁŘ' }), 'workshop');
  assert.equal(pickInteriorKind('hall', { sign: 'VELITELSTVÍ' }), 'office');
  assert.equal(pickInteriorKind('hall', { sign: 'STODOLA' }), 'barn');
  assert.equal(pickInteriorKind('store', { sign: 'LODĚNICE JEZERO' }), 'cabin');
  assert.equal(pickInteriorKind('store', { sign: 'VINNÝ SKLEP' }), 'cellar');
  assert.equal(pickInteriorKind('store', { sign: 'LISOVNA HROZNŮ' }), 'cellar');
  assert.equal(pickInteriorKind('hall', { sign: 'LIS NA VÍNO' }), 'cellar');
  assert.equal(pickInteriorKind('hall', { sign: 'MOŠTÁRNA' }), 'cellar');
  assert.equal(pickInteriorKind('store', { sign: 'DEPO' }), 'garage');
  assert.equal(pickInteriorKind('hall', { sign: 'AUTODÍLY A PSÍ BOUDY' }), 'garage');
  assert.equal(pickInteriorKind('shop', { sign: 'RECEPCE' }), 'office');
  assert.equal(pickInteriorKind('hall', { sign: 'HLAVNÍ NÁDRAŽÍ' }), 'office');
  assert.equal(pickInteriorKind('store', { mat: 'logs', mapId: 'mountains' }), 'barn');
  assert.equal(pickInteriorKind('store', { mat: 'logs', mapId: 'jungle' }), 'tent');
  assert.equal(pickInteriorKind('store', { mat: 'metal' }), 'garage');
  assert.equal(pickInteriorKind('hall', { mat: 'plaster' }), 'workshop');
  assert.equal(pickInteriorKind('pub'), 'pub');
  for (const k of EXPECTED_KINDS) assert.equal(pickInteriorKind(k), k);
});

test('neighbouring rooms of the same kind vary visually (colours, order or details)', () => {
  const k1 = createKit({ half: 64, seed: 1, baseType: 'grass' });
  const k2 = createKit({ half: 64, seed: 1, baseType: 'grass' });
  k1.setHeight(() => 0); k2.setHeight(() => 0);
  furnishRoom(k1, { x0: 0.3, z0: 0.3, x1: 11.7, z1: 9.7, y: 0, h: 3.2, kind: 'living', doors: [['s', 5]], windows: [['n', 5]] });
  furnishRoom(k2, { x0: 14.3, z0: 0.3, x1: 25.7, z1: 9.7, y: 0, h: 3.2, kind: 'living', doors: [['s', 19]], windows: [['n', 19]] });
  const sig = (k) => k.props.map((p) => `${p.type}:${p.c ?? ''}:${p.wood ?? ''}:${p.theme ?? ''}:${p.text ?? ''}`).join('|');
  assert.notEqual(sig(k1), sig(k2), 'neighbouring houses of the same kind should not be identical');
});

// --- 3. Every kind across multiple room sizes and door layouts ---

const ROOM_CASES = [
  { name: 'small 5x5 opposite doors', x0: 10, z0: -20, x1: 15, z1: -15, h: 3.2, doors: [['n', 13], ['s', 13]], windows: false },
  { name: 'small 6x6 adjacent doors', x0: 20, z0: -20, x1: 26, z1: -14, h: 3.2, doors: [['n', 23], ['e', -17]], windows: true },
  { name: 'medium 12x10 three doors', x0: 0, z0: 0, x1: 12, z1: 10, h: 3.4, doors: [['n', 5], ['s', 7], ['w', 5]], windows: true },
  { name: 'wide 20x12 three doors', x0: -30, z0: 10, x1: -10, z1: 22, h: 3.8, doors: [['w', 15], ['e', 17], ['n', -21]], windows: true },
  { name: 'large 36x24 four doors', x0: 40, z0: -60, x1: 76, z1: -36, h: 4.6, doors: [['n', 57, 3.4], ['s', 59], ['w', -49], ['e', -47]], windows: true },
  { name: 'huge 46x34 four doors', x0: -80, z0: -80, x1: -34, z1: -46, h: 5.0, doors: [['n', -57, 3.4], ['s', -55, 3.4], ['w', -63], ['e', -61]], windows: true },
];

/** Builds a single shell with the given room config and runs finish() to flush queued furnishing. */
function buildRoomShell(cfg, kind) {
  const k = createKit({ half: 128, seed: 777, baseType: 'grass' });
  k.setHeight(() => 0);
  const t = createTown(k, { top: null });

  const kEmpty = createKit({ half: 128, seed: 777, baseType: 'grass' });
  kEmpty.setHeight(() => 0);
  const tEmpty = createTown(kEmpty, { top: null });
  tEmpty.shell(cfg.x0, cfg.z0, cfg.x1, cfg.z1, {
    h: cfg.h, doors: cfg.doors, windows: cfg.windows, inside: 'empty', open: cfg.open ?? '',
  });
  tEmpty.finish('test', { hunters: [], animals: [], wildlife: [] });

  t.shell(cfg.x0, cfg.z0, cfg.x1, cfg.z1, {
    h: cfg.h, doors: cfg.doors, windows: cfg.windows, inside: kind, open: cfg.open ?? '',
  });
  t.finish('test', { hunters: [], animals: [], wildlife: [] });

  const map = { id: 'city', half: 128, heightAt: () => 0, groundType: k.groundType, waterLevel: null, colliders: k.colliders, props: k.props };
  return {
    k,
    world: createWorld(map),
    newCols: k.colliders.slice(kEmpty.colliders.length),
    newProps: k.props.slice(kEmpty.props.length),
    openings: kEmpty.props.filter((p) => p.type === 'opening'),
  };
}

for (const kind of EXPECTED_KINDS) {
  test(`kind "${kind}": all room sizes/layouts valid, deterministic, within budgets, lanes walkable`, async () => {
    for (const cfg of ROOM_CASES) {
      const tag = `${kind} / ${cfg.name}`;
      const r1 = buildRoomShell(cfg, kind);
      const r2 = buildRoomShell(cfg, kind);

      // Deterministic
      assert.deepEqual(r1.newCols, r2.newCols, `${tag}: non-deterministic colliders`);
      assert.deepEqual(r1.newProps, r2.newProps, `${tag}: non-deterministic props`);

      // No NaN / Infinity
      assertFiniteTree(r1.newCols, `${tag}.cols`);
      assertFiniteTree(r1.newProps, `${tag}.props`);

      const ix0 = cfg.x0 + 0.3, iz0 = cfg.z0 + 0.3, ix1 = cfg.x1 - 0.3, iz1 = cfg.z1 - 0.3;
      const area = (ix1 - ix0) * (iz1 - iz0);
      const maxCols = area <= 65 ? 6 : area <= 190 ? 9 : 12;
      assert.ok(r1.newCols.length <= maxCols, `${tag}: ${r1.newCols.length} colliders > ${maxCols}`);

      // Extract door & window segments in inner-wall coordinates
      const doorSegs = [], winCenters = [];
      for (const op of r1.openings) {
        const hw = op.w / 2;
        const onN = Math.abs(op.z - cfg.z0) < 0.05, onS = Math.abs(op.z - cfg.z1) < 0.05;
        const onW = Math.abs(op.x - cfg.x0) < 0.05;
        const wx = onW ? ix0 : (!onN && !onS) ? ix1 : op.x;
        const wz = onN ? iz0 : onS ? iz1 : op.z;
        const seg = (onN || onS) ? [wx - hw, wz, wx + hw, wz] : [wx, wz - hw, wx, wz + hw];
        if (op.kind === 'door') doorSegs.push({ x: wx, z: wz, seg, onN, onS, onW });
        else winCenters.push({ x: wx, z: wz, seg });
      }

      // Every collider strictly inside room, against a wall, >= 1.4 m from openings, no odd cell middle
      for (const c of r1.newCols) {
        assert.ok(c.min[0] >= ix0 - 0.01 && c.max[0] <= ix1 + 0.01, `${tag}: collider X outside room ${JSON.stringify(c)}`);
        assert.ok(c.min[2] >= iz0 - 0.01 && c.max[2] <= iz1 + 0.01, `${tag}: collider Z outside room ${JSON.stringify(c)}`);
        assert.ok(c.min[1] >= -0.01 && c.max[1] <= cfg.h + 0.01, `${tag}: collider Y outside room ${JSON.stringify(c)}`);
        const wallDist = Math.min(c.min[0] - ix0, ix1 - c.max[0], c.min[2] - iz0, iz1 - c.max[2]);
        assert.ok(wallDist <= 0.05, `${tag}: collider not against wall (dist=${wallDist.toFixed(3)})`);
        assert.ok(!(hasOdd(c.min[0], c.max[0]) && hasOdd(c.min[2], c.max[2])), `${tag}: collider covers odd cell middle ${JSON.stringify(c)}`);
        for (const d of doorSegs) {
          assert.ok(distBoxSeg(c.min[0], c.min[2], c.max[0], c.max[2], ...d.seg) >= 1.39, `${tag}: collider too close to door`);
        }
        for (const w of winCenters) {
          assert.ok(distBoxPoint(c.min[0], c.min[2], c.max[0], c.max[2], w.x, w.z) >= 1.39, `${tag}: collider too close to window`);
        }
      }

      // Every prop inside room, every in_ prop has a builder, triangle budgets obeyed
      assert.ok(r1.newProps.length > 0, `${tag}: emitted 0 interior props`);
      for (const p of r1.newProps) {
        assert.ok(p.x >= ix0 - 0.02 && p.x <= ix1 + 0.02, `${tag}: prop ${p.type} X outside room (${p.x})`);
        assert.ok(p.z >= iz0 - 0.02 && p.z <= iz1 + 0.02, `${tag}: prop ${p.type} Z outside room (${p.z})`);
        assert.ok(p.y >= -0.02 && p.y <= cfg.h + 0.02, `${tag}: prop ${p.type} Y outside room (${p.y})`);
        if (p.type.startsWith('in_')) assert.ok(INTERIOR_PROPS[p.type], `${tag}: missing builder for ${p.type}`);
      }

      // Every room gets an in_floor overlay and carpets sit strictly above it (no Z-fighting)
      const floorProp = r1.newProps.find((p) => p.type === 'in_floor');
      assert.ok(floorProp, `${tag}: expected an in_floor prop`);
      for (const carp of r1.newProps.filter((p) => p.type === 'in_carpet')) {
        assert.ok(carp.y > floorProp.y + (floorProp.dy ?? 0.024) + 0.005, `${tag}: carpet (${carp.y}) not strictly above floor`);
      }

      // Thematic invariants
      if (kind === 'workshop') {
        assert.ok(!r1.newProps.some((p) => p.type === 'in_engine_hoist' || p.type === 'in_tyres'), `${tag}: workshop should not have garage hoist/tyres`);
      }
      if (kind === 'pool') {
        const poolSign = r1.newProps.find((p) => p.type === 'sign');
        assert.ok(poolSign && poolSign.text.includes('ZÁKAZ SKÁKÁNÍ'), `${tag}: pool sign must contain ZÁKAZ SKÁKÁNÍ`);
      }
      if (kind === 'classroom' && area >= 90) {
        assert.ok(r1.newProps.some((p) => p.type === 'in_blackboard'), `${tag}: classroom missing in_blackboard`);
        assert.ok(r1.newProps.some((p) => p.type === 'in_teacher_desk'), `${tag}: classroom missing in_teacher_desk`);
        const desks = r1.newProps.filter((p) => p.type === 'in_school_desk').length;
        assert.ok(desks >= 4, `${tag}: classroom has only ${desks} school desks (expected >= 4)`);
      }

      // Large rooms (> 12 m) get floor/overhead visual fill without middle colliders
      if (Math.max(ix1 - ix0, iz1 - iz0) > 12) {
        const hasMiddleFill = r1.newProps.some((p) => ['in_carpet', 'in_beam', 'in_banner_in', 'in_garland_in'].includes(p.type));
        assert.ok(hasMiddleFill, `${tag}: large room should have middle/overhead visual fill`);
      }

      const signCount = r1.newProps.filter((p) => p.type === 'sign').length;
      const m = new Mesher();
      await buildProps(m, { id: 'city', props: r1.newProps }, { city: true, signs: Array.from({ length: signCount }, () => [0, 0, 1, 1]) });
      const { tris } = inspectMesher(m, tag);
      const triCap = area <= 90 ? 2500 : 5000;
      assert.ok(tris > 200 && tris <= triCap, `${tag}: ${tris} tris (expected 201..${triCap})`);

      // Walk door lanes with moveCapsule: every door -> room center, and every door -> every other door
      const cx = (cfg.x0 + cfg.x1) / 2, cz = (cfg.z0 + cfg.z1) / 2;
      const outPt = (d) => [d.onW ? cfg.x0 - 1.0 : (!d.onN && !d.onS) ? cfg.x1 + 1.0 : d.x, d.onN ? cfg.z0 - 1.0 : d.onS ? cfg.z1 + 1.0 : d.z];
      const inPt = (d) => [d.onW ? cfg.x0 + 1.0 : (!d.onN && !d.onS) ? cfg.x1 - 1.0 : d.x, d.onN ? cfg.z0 + 1.0 : d.onS ? cfg.z1 - 1.0 : d.z];
      for (let i = 0; i < doorSegs.length; i++) {
        const dA = doorSegs[i];
        assert.ok(walkWaypoints(r1.world, 0, [outPt(dA), inPt(dA), [cx, cz]]), `${tag}: blocked door ${i} -> center`);
        for (let j = i + 1; j < doorSegs.length; j++) {
          const dB = doorSegs[j];
          assert.ok(walkWaypoints(r1.world, 0, [outPt(dA), inPt(dA), inPt(dB), outPt(dB)]), `${tag}: blocked door ${i} -> door ${j}`);
        }
      }
    }
  });
}

test('furnishRoom never touches k.rand, skips existing room colliders, and respects stairs + open walls', () => {
  const k1 = createKit({ half: 64, seed: 12345, baseType: 'grass' });
  const k2 = createKit({ half: 64, seed: 12345, baseType: 'grass' });
  k1.setHeight(() => 0);
  k2.setHeight(() => 0);

  // Pre-existing obstacle standing against the north wall (e.g. a map prop added after shell())
  k1.solid(7.0, 0, 0.4, 10.5, 2.0, 1.8, 'metal');
  const existing = k1.colliders[0];

  furnishRoom(k1, {
    x0: 0.3, z0: 0.3, x1: 11.7, z1: 9.7, y: 0, h: 3.2, kind: 'living',
    doors: [['n', 5]], windows: [['e', 5]], open: 's', stairs: [[2.5, 5.0]],
  });
  assert.equal(k1.rand(), k2.rand(), 'furnishRoom must never call k.rand');

  for (const c of k1.colliders.slice(1)) {
    assert.ok(c.max[2] < 9.5, 'no wall furniture on open south arcade side');
    assert.ok(distBoxSeg(c.min[0], c.min[2], c.max[0], c.max[2], 2.0, 4.5, 3.0, 5.5) >= 1.39, 'collider too close to stair');
    const overlapsExisting = c.min[0] < existing.max[0] && c.max[0] > existing.min[0] && c.min[2] < existing.max[2] && c.max[2] > existing.min[2];
    assert.ok(!overlapsExisting, `furniture collider overlapped pre-existing room collider ${JSON.stringify(c)}`);
  }
});

// --- 4. All five V3 maps: collider budget, builders, ground levelling & shell door-to-door ways ---

/** Discovers all town.js shells on a built map via their 0.3 m roof deck box and perimeter door openings. */
function findShells(map) {
  const doors = map.props.filter((p) => p.type === 'opening' && p.kind === 'door');
  const roofs = map.props.filter((p) => p.type === 'box' && Math.abs(p.sy - 0.3) < 1e-4 && p.sx >= 4 && p.sz >= 4);
  const shells = [];
  for (const r of roofs) {
    const x0 = r.x - r.sx / 2, x1 = r.x + r.sx / 2, z0 = r.z - r.sz / 2, z1 = r.z + r.sz / 2;
    const mine = [];
    for (const d of doors) {
      if (d.y >= r.y - 0.5 || r.y - d.y > 12) continue;
      const q = ((Math.round(d.ry / (Math.PI / 2)) % 4) + 4) % 4;
      const onN = q === 0 && Math.abs(d.z - z0) < 0.15 && d.x > x0 && d.x < x1;
      const onW = q === 1 && Math.abs(d.x - x0) < 0.15 && d.z > z0 && d.z < z1;
      const onS = q === 2 && Math.abs(d.z - z1) < 0.15 && d.x > x0 && d.x < x1;
      const onE = q === 3 && Math.abs(d.x - x1) < 0.15 && d.z > z0 && d.z < z1;
      if (onN || onS || onW || onE) {
        const ix = onW ? x0 + 1.05 : onE ? x1 - 1.05 : d.x;
        const iz = onN ? z0 + 1.05 : onS ? z1 - 1.05 : d.z;
        const ox = onW ? x0 - 1.0 : onE ? x1 + 1.0 : d.x;
        const oz = onN ? z0 - 1.0 : onS ? z1 + 1.0 : d.z;
        mine.push({ x: d.x, y: d.y, z: d.z, ix, iz, ox, oz });
      }
    }
    if (mine.length >= 1) shells.push({ x0, z0, x1, z1, y: mine[0].y, h: r.y - mine[0].y, doors: mine });
  }
  return shells;
}

for (const id of Object.keys(MAPS)) {
  const map = buildMap(id);
  if (!map.districts) continue;

  test(`map "${id}": no two shells overlap and no outdoor nature/lamps stand inside any shell`, () => {
    const shells = findShells(map);
    assert.ok(shells.length > 0, `${id}: found 0 shells`);

    // 1. No two shells may overlap (shared walls are fine)
    const overlaps = [];
    for (let i = 0; i < shells.length; i++) {
      const a = shells[i];
      for (let j = i + 1; j < shells.length; j++) {
        const b = shells[j];
        if (a.x0 < b.x1 - 0.01 && a.x1 > b.x0 + 0.01 && a.z0 < b.z1 - 0.01 && a.z1 > b.z0 + 0.01) {
          overlaps.push(`[${a.x0},${a.z0}..${a.x1},${a.z1}] overlaps [${b.x0},${b.z0}..${b.x1},${b.z1}]`);
        }
      }
    }
    assert.deepEqual(overlaps, [], `${id}: overlapping shells:\n${overlaps.join('\n')}`);

    // 2. No outdoor trees, bushes, plants, rocks, logs, stumps, reeds, dune grass or lamps inside any shell
    const intruders = [];
    for (const sh of shells) {
      const hasFloor = map.props.some((p) => p.type === 'in_floor' && p.x > sh.x0 && p.x < sh.x1 && p.z > sh.z0 && p.z < sh.z1);
      for (const p of map.props) {
        if (!OUTDOOR_PROPS.has(p.type)) continue;
        if (p.x < sh.x0 || p.x > sh.x1 || p.z < sh.z0 || p.z > sh.z1) continue;
        // Intentional raised planter beds inside open empty orangeries (e.g. dogpark ORANŽERIE)
        if (!hasFloor && p.type === 'plant' && p.kind === 'greenBush' && p.y >= sh.y + 0.22) continue;
        const topH = p.type === 'tree' ? 10 * (p.s ?? 1)
          : p.type === 'plant' ? (PLANT_TREES.has(p.kind) ? 9 : 2.2) * (p.s ?? 1)
          : p.type === 'bush' ? 2.0 * (p.s ?? 1)
          : p.type === 'rock' ? (p.h ?? 1.8)
          : p.type === 'log' ? (p.r ?? 0.45) * 2.2
          : p.type === 'stump' ? (p.h ?? 1.0)
          : p.type === 'lamp' ? 5.4 : 4.8;
        if (p.y < sh.y + sh.h - 0.05 && p.y + topH > sh.y + 0.02) {
          intruders.push(`${p.type}:${p.kind ?? ''}@(${p.x},${p.y},${p.z}) in [${sh.x0},${sh.z0}..${sh.x1},${sh.z1}] y=${sh.y.toFixed(2)}..${(sh.y + sh.h).toFixed(2)}`);
        }
      }
    }
    assert.deepEqual(intruders, [], `${id}: outdoor props inside shells:\n${intruders.join('\n')}`);
  });

  test(`map "${id}": ground inside every shell <= 0.1 m above floor and <= 0.45 m from floor at doors`, () => {
    const shells = findShells(map);
    assert.ok(shells.length > 0, `${id}: found 0 shells`);
    const bad = [];
    for (const sh of shells) {
      let maxOver = -Infinity;
      for (let x = sh.x0 + 0.3; x <= sh.x1 - 0.3 + 1e-4; x = Math.min(sh.x1 - 0.3, x + 0.5)) {
        for (let z = sh.z0 + 0.3; z <= sh.z1 - 0.3 + 1e-4; z = Math.min(sh.z1 - 0.3, z + 0.5)) {
          const over = map.heightAt(x, z) - sh.y;
          if (over > maxOver) maxOver = over;
          if (z >= sh.z1 - 0.3 - 1e-4) break;
        }
        if (x >= sh.x1 - 0.3 - 1e-4) break;
      }
      if (maxOver > 0.105) {
        bad.push(`shell [${sh.x0.toFixed()},${sh.z0.toFixed()}..${sh.x1.toFixed()},${sh.z1.toFixed()}] floor ${sh.y.toFixed(2)}: ground +${maxOver.toFixed(2)} m above floor`);
      }
      for (const d of sh.doors) {
        const diffAt = Math.abs(map.heightAt(d.x, d.z) - sh.y);
        const diffOut = Math.abs(map.heightAt(d.ox, d.oz) - sh.y);
        if (diffAt > 0.455 || diffOut > 0.455) {
          bad.push(`shell [${sh.x0.toFixed()},${sh.z0.toFixed()}..${sh.x1.toFixed()},${sh.z1.toFixed()}] door (${d.x.toFixed(1)},${d.z.toFixed(1)}): step at=${diffAt.toFixed(2)} out=${diffOut.toFixed(2)}`);
        }
      }
    }
    assert.deepEqual(bad, [], `${id}: terrain issues in shells:\n${bad.join('\n')}`);
  });

  test(`map "${id}": every in_floor has walkable ground in [-0.02, +0.12] and drawn floor never dips below terrain`, () => {
    const floors = map.props.filter((p) => p.type === 'in_floor');
    assert.ok(floors.length > 0, `${id}: expected in_floor props`);
    const world = createWorld(map);
    const badWalk = [], badMesh = [];

    const meshYAt = (m, qx, qz) => {
      let best = -Infinity;
      for (const b of m.buckets.values()) {
        const pos = b.pos;
        for (let i = 0; i < pos.length; i += 9) {
          const ax = pos[i], ay = pos[i + 1], az = pos[i + 2];
          const bx = pos[i + 3], by = pos[i + 4], bz = pos[i + 5];
          const cx = pos[i + 6], cy = pos[i + 7], cz = pos[i + 8];
          if (qx < Math.min(ax, bx, cx) - 1e-5 || qx > Math.max(ax, bx, cx) + 1e-5) continue;
          if (qz < Math.min(az, bz, cz) - 1e-5 || qz > Math.max(az, bz, cz) + 1e-5) continue;
          const v0x = bx - ax, v0z = bz - az, v1x = cx - ax, v1z = cz - az;
          const det = v0x * v1z - v1x * v0z;
          if (Math.abs(det) < 1e-8) continue;
          const v2x = qx - ax, v2z = qz - az;
          const u = (v2x * v1z - v1x * v2z) / det;
          const v = (v0x * v2z - v2x * v0z) / det;
          const w = 1 - u - v;
          if (u < -1e-5 || v < -1e-5 || w < -1e-5) continue;
          const y = w * ay + u * by + v * cy;
          if (y > best) best = y;
        }
      }
      return best;
    };

    for (const p of floors) {
      const x0 = p.x - p.w / 2, z0 = p.z - p.d / 2;
      const m = new Mesher();
      m.at(p.x, p.y, p.z, p.ry, 1);
      INTERIOR_PROPS.in_floor(m, p, { heightAt: map.heightAt });

      for (const b of m.buckets.values()) {
        const pos = b.pos;
        for (let i = 0; i < pos.length; i += 9) {
          for (let k = 0; k < 9; k += 3) {
            const vx = pos[i + k], vy = pos[i + k + 1], vz = pos[i + k + 2];
            const gh = map.heightAt(vx, vz);
            if (vy < gh - 1e-4) badMesh.push(`floor@(${p.x},${p.z}) vtx (${vx.toFixed(2)},${vz.toFixed(2)}): mesh=${vy.toFixed(3)} < ground=${gh.toFixed(3)}`);
          }
          const mx = (pos[i] + pos[i + 3] + pos[i + 6]) / 3;
          const my = (pos[i + 1] + pos[i + 4] + pos[i + 7]) / 3;
          const mz = (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3;
          const gh = map.heightAt(mx, mz);
          if (my < gh - 1e-4) badMesh.push(`floor@(${p.x},${p.z}) tri (${mx.toFixed(2)},${mz.toFixed(2)}): mesh=${my.toFixed(3)} < ground=${gh.toFixed(3)}`);
        }
      }

      const nx = Math.max(1, Math.ceil(p.w - 0.3)), nz = Math.max(1, Math.ceil(p.d - 0.3));
      for (let ix = 0; ix <= nx; ix++) {
        const x = x0 + 0.15 + ((p.w - 0.3) * ix) / nx;
        for (let iz = 0; iz <= nz; iz++) {
          const z = z0 + 0.15 + ((p.d - 0.3) * iz) / nz;
          const gh = map.heightAt(x, z);
          const my = meshYAt(m, x, z);
          if (!Number.isFinite(my) || my < gh - 1e-4) {
            badMesh.push(`floor@(${p.x},${p.z}) pt (${x.toFixed(2)},${z.toFixed(2)}): mesh=${my.toFixed(3)} < ground=${gh.toFixed(3)}`);
          }
          if (world.collideCircle(x, z, 0.05, p.y + 0.12, p.y + 1.8)[2]) continue;
          const gy = world.groundAt(x, z, p.y + 1);
          const diff = gy - p.y;
          if (diff < -0.02 - 1e-4 || diff > 0.12 + 1e-4) {
            badWalk.push(`floor@(${p.x},${p.z}) y=${p.y.toFixed(2)} at (${x.toFixed(2)},${z.toFixed(2)}): groundAt=${gy.toFixed(3)} (diff=${diff.toFixed(3)})`);
          }
        }
      }
    }
    assert.deepEqual(badWalk, [], `${id}: bad walker ground height on in_floor:\n${badWalk.slice(0, 20).join('\n')}`);
    assert.deepEqual(badMesh, [], `${id}: drawn in_floor below ground:\n${badMesh.slice(0, 20).join('\n')}`);
  });

  test(`map "${id}": interior props valid, colliders <= 12000, every shell keeps door-to-door ways`, () => {
    assert.ok(map.colliders.length <= 12000, `${id}: ${map.colliders.length} colliders > 12000`);
    const inProps = map.props.filter((p) => p.type.startsWith('in_'));
    assert.ok(inProps.length > 0, `${id}: expected interior props on map`);
    for (const p of inProps) {
      assert.ok(INTERIOR_PROPS[p.type], `${id}: missing builder for ${p.type}`);
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z), `${id}: non-finite ${p.type}`);
    }

    const world = createWorld(map);
    const nav = navOf(world);
    const shells = findShells(map).filter((s) => s.doors.length >= 2);
    assert.ok(shells.length > 0, `${id}: found 0 multi-door shells`);

    const blocked = [];
    for (const sh of shells) {
      for (let i = 0; i < sh.doors.length; i++) {
        for (let j = i + 1; j < sh.doors.length; j++) {
          const a = sh.doors[i], b = sh.doors[j];
          // Fast path: try walking straight from door A inside to door B inside
          if (walkWaypoints(world, sh.y, [[a.ix, a.iz], [b.ix, b.iz]])) continue;
          // Shells with existing middle obstacles (hall racks, vats, mazes): follow nav path with moveCapsule
          const way = nav.path(a.ix, a.iz, b.ix, b.iz);
          const end = way.at(-1);
          const navOk = end && Math.hypot(end[0] - b.ix, end[1] - b.iz) < 2.2;
          if (!navOk || !walkWaypoints(world, sh.y, [[a.ix, a.iz], ...way])) {
            blocked.push(`shell [${sh.x0.toFixed()},${sh.z0.toFixed()}..${sh.x1.toFixed()},${sh.z1.toFixed()}] door (${a.x.toFixed(1)},${a.z.toFixed(1)}) -> (${b.x.toFixed(1)},${b.z.toFixed(1)})`);
          }
        }
      }
    }
    assert.deepEqual(blocked, [], `${id}: blocked shell door-to-door ways:\n${blocked.join('\n')}`);
  });
}

test('floors: tiles and concrete are not as bright as snow, wherever the map lies', async () => {
  const { floorOf } = await import('../shared/maps/interiors.js');
  for (const kind of EXPECTED_KINDS) {
    const { style, c } = floorOf(kind);
    if (style === 'planks') continue;
    assert.ok(Math.max(c >> 16, c >> 8 & 255, c & 255) <= 0xa4, `${kind}: ${style} ${c.toString(16)}`);
  }
});
