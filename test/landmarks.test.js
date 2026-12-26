import test from 'node:test';
import assert from 'node:assert/strict';
import { createKit } from '../shared/maps/kit.js';
import { LANDMARKS, turnPoint } from '../shared/maps/landmarks.js';
import { createWorld } from '../shared/world.js';
import { HUNTER } from '../shared/defs.js';
import { Mesher } from '../client/render/map/mesh.js';
import { buildProps } from '../client/render/map/props.js';
import { LANDMARK_PROPS } from '../client/render/map/landmarks.js';

const MAX_COLLIDERS = 120;
const MAX_TRIANGLES = 12000;
const OX = 12, OZ = -8, OY = 2; // non-zero placement proves build() respects x, z, y
const HALF = 80;
const EPS = 0.05;
const CAP = { radius: HUNTER.radius, height: HUNTER.height, step: 0.45 };

// Material buckets provided by client/render/map/textures.js and client/render/mapView.js.
const VALID_MATS = new Set([
  'ballast', // crushed stone under rails
  'ice', // icicles on snowy maps
  'pond', // still water, made in mapView.js
  'plain', 'plaster', 'concrete', 'brick', 'stone', 'wood', 'logs',
  'metal', 'roof', 'moss', 'cloth', 'crate', 'fencePanel',
  'house', 'panel', 'church', 'sign', 'glow',
]);

/** Builds one landmark onto a flat kit at (OX, OZ, OY) turned by q quarter turns. */
function buildOne(lm, q) {
  const k = createKit({ half: HALF, seed: 4242, baseType: 'snow' });
  k.setHeight(() => OY);
  lm.build(k, OX, OZ, q, OY);
  const map = {
    id: 'city',
    half: HALF,
    heightAt: () => OY,
    groundType: k.groundType,
    waterLevel: null,
    colliders: k.colliders,
    props: k.props,
  };
  return { k, map, world: createWorld(map) };
}

/** Asserts that no number anywhere in a plain value tree is NaN or infinite. */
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

/** Counts triangles in a Mesher and verifies bucket names and finite vertices. */
function meshTriangles(mesher, label) {
  let tris = 0;
  for (const [mat, b] of mesher.buckets) {
    assert.ok(VALID_MATS.has(mat), `${label}: unknown material bucket "${mat}"`);
    assert.equal(b.pos.length % 9, 0, `${label}: bucket "${mat}" vertex count not multiple of 3`);
    for (let i = 0; i < b.pos.length; i++) {
      assert.ok(Number.isFinite(b.pos[i]), `${label}: non-finite vertex in "${mat}"`);
    }
    for (let i = 0; i < b.nor.length; i++) {
      assert.ok(Number.isFinite(b.nor[i]), `${label}: non-finite normal in "${mat}"`);
    }
    tris += b.pos.length / 9;
  }
  return tris;
}

/** Builds the merged client Mesher geometry for all props of a landmark. */
function buildLandmarkMesh(lm, k, tag) {
  const m = new Mesher();
  const signCount = k.props.filter((p) => p.type === 'sign').length;
  const ctx = {
    city: lm.maps.includes('city') || lm.maps.includes('mountains'),
    signs: Array.from({ length: signCount }, () => [0, 0, 1, 1]),
  };
  let prevTris = 0;

  for (const p of k.props) {
    const lmFn = LANDMARK_PROPS[p.type];
    if (lmFn) {
      m.at(p.x, p.y, p.z, p.ry, 1);
      lmFn(m, p, ctx);
      m.at();
    } else {
      buildProps(m, { props: [p] }, ctx);
    }
    const curTris = meshTriangles(m, `${tag}.${p.type}`);
    assert.ok(curTris > prevTris, `${tag}: prop type "${p.type}" emitted 0 triangles (not handled by LANDMARK_PROPS/PROPS/MAP_PROPS)`);
    prevTris = curTris;
  }
  return { mesher: m, tris: prevTris };
}

/**
 * Casts a vertical ray straight up (+Y) from (rx, ry, rz) against every triangle in mesher.
 * Returns lowest front-facing hit (ny < 0) and lowest back-facing hit (ny > 0) above ry + 0.1.
 */
function rayUpMesh(mesher, rx, ry, rz) {
  let frontY = Infinity, backY = Infinity;
  for (const b of mesher.buckets.values()) {
    const pos = b.pos;
    for (let i = 0; i < pos.length; i += 9) {
      const ax = pos[i], ay = pos[i + 1], az = pos[i + 2];
      const bx = pos[i + 3], by = pos[i + 4], bz = pos[i + 5];
      const cx = pos[i + 6], cy = pos[i + 7], cz = pos[i + 8];
      if (rx < Math.min(ax, bx, cx) - 1e-6 || rx > Math.max(ax, bx, cx) + 1e-6) continue;
      if (rz < Math.min(az, bz, cz) - 1e-6 || rz > Math.max(az, bz, cz) + 1e-6) continue;
      const v0x = bx - ax, v0z = bz - az;
      const v1x = cx - ax, v1z = cz - az;
      const det = v0x * v1z - v1x * v0z; // ny = (bz-az)*(cx-ax) - (bx-ax)*(cz-az) = -det
      if (Math.abs(det) < 1e-8) continue;
      const v2x = rx - ax, v2z = rz - az;
      const u = (v2x * v1z - v1x * v2z) / det;
      const v = (v0x * v2z - v2x * v0z) / det;
      const w = 1 - u - v;
      if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
      const hitY = w * ay + u * by + v * cy;
      if (hitY <= ry + 0.1) continue;
      if (det > 0) {
        if (hitY < frontY) frontY = hitY;
      } else {
        if (hitY < backY) backY = hitY;
      }
    }
  }
  return { frontY, backY };
}

/** Looks up an explicitly declared sky exception (e.g. open sky) on a landmark entry. */
function findSkyException(lm, query) {
  const list = lm.skyExceptions || [];
  for (const ex of list) {
    if (ex.where !== query.where) continue;
    if (ex.where === 'entrance' && ex.ei === query.ei) return ex;
    if (ex.where === 'way' && ex.wi === query.wi && ex.pi === query.pi) return ex;
  }
  return null;
}

/** Steers a hunter capsule directly towards target without jumping. Returns elapsed seconds or Infinity. */
function walkTo(world, pos, vel, target, maxTime) {
  const dt = 1 / 60;
  let t = 0;
  while (t < maxTime) {
    const dx = target[0] - pos[0], dz = target[2] - pos[2];
    const distXZ = Math.hypot(dx, dz), dy = Math.abs(pos[1] - target[1]);
    if (distXZ < 0.45 && dy < 0.55) return t;
    const spd = Math.min(HUNTER.walk, distXZ / dt);
    if (distXZ > 1e-4) {
      vel[0] = (dx / distXZ) * spd;
      vel[2] = (dz / distXZ) * spd;
    } else {
      vel[0] = 0;
      vel[2] = 0;
    }
    vel[1] -= HUNTER.gravity * dt;
    world.moveCapsule(pos, vel, dt, CAP);
    t += dt;
  }
  return Infinity;
}

test('LANDMARKS registry is non-empty and well-formed', () => {
  const ids = Object.keys(LANDMARKS);
  assert.ok(ids.length >= 5, `expected at least 5 landmarks, got ${ids.length}`);
  for (const id of ids) {
    const lm = LANDMARKS[id];
    assert.equal(typeof lm.name, 'string', `${id}: missing Czech name`);
    assert.ok(lm.name.length > 0, `${id}: empty name`);
    assert.ok(lm.w > 0 && lm.d > 0 && lm.h > 0, `${id}: invalid dimensions`);
    assert.ok(Array.isArray(lm.maps) && lm.maps.length > 0, `${id}: missing maps`);
    assert.equal(typeof lm.build, 'function', `${id}: missing build()`);
    assert.ok(Array.isArray(lm.entrances) && lm.entrances.length >= 2, `${id}: needs >= 2 entrances`);
    assert.ok(Array.isArray(lm.ways) && lm.ways.length >= 1, `${id}: needs >= 1 way`);
    for (const ex of lm.skyExceptions || []) {
      assert.equal(typeof ex.reason, 'string', `${id}: skyException missing reason`);
      assert.ok(ex.reason.trim().length > 0, `${id}: skyException empty reason`);
    }
    assertFiniteTree({ w: lm.w, d: lm.d, h: lm.h, entrances: lm.entrances, ways: lm.ways }, id);
  }
});

for (const [id, lm] of Object.entries(LANDMARKS)) {
  for (let q = 0; q < 4; q++) {
    const tag = `${id} (q=${q})`;
    const { k, world } = buildOne(lm, q);
    const hx = (q & 1) ? lm.d / 2 : lm.w / 2;
    const hz = (q & 1) ? lm.w / 2 : lm.d / 2;

    test(`${tag}: colliders within limit, valid, inside footprint and finite`, () => {
      assert.ok(k.colliders.length > 0, `${tag}: no colliders`);
      assert.ok(k.colliders.length <= MAX_COLLIDERS, `${tag}: ${k.colliders.length} colliders > ${MAX_COLLIDERS}`);
      assertFiniteTree(k.colliders, `${tag}.colliders`);
      assertFiniteTree(k.props, `${tag}.props`);

      for (const c of k.colliders) {
        if (c.t === 'cyl') {
          assert.ok(c.r > 0 && c.y1 > c.y0, `${tag}: invalid cyl ${JSON.stringify(c)}`);
          assert.ok(c.x - c.r >= OX - hx - EPS && c.x + c.r <= OX + hx + EPS, `${tag}: cyl X outside footprint ${JSON.stringify(c)}`);
          assert.ok(c.z - c.r >= OZ - hz - EPS && c.z + c.r <= OZ + hz + EPS, `${tag}: cyl Z outside footprint ${JSON.stringify(c)}`);
        } else {
          for (let i = 0; i < 3; i++) assert.ok(c.max[i] > c.min[i], `${tag}: degenerate collider ${JSON.stringify(c)}`);
          assert.ok(c.min[0] >= OX - hx - EPS && c.max[0] <= OX + hx + EPS, `${tag}: collider X outside footprint ${JSON.stringify(c)}`);
          assert.ok(c.min[2] >= OZ - hz - EPS && c.max[2] <= OZ + hz + EPS, `${tag}: collider Z outside footprint ${JSON.stringify(c)}`);
        }
      }

      for (const p of k.props) {
        assert.ok(p.x >= OX - hx - EPS && p.x <= OX + hx + EPS, `${tag}: prop X outside footprint ${JSON.stringify(p)}`);
        assert.ok(p.z >= OZ - hz - EPS && p.z <= OZ + hz + EPS, `${tag}: prop Z outside footprint ${JSON.stringify(p)}`);
        if (p.type === 'box' || p.type === 'ramp') {
          assert.ok(p.x - p.sx / 2 >= OX - hx - EPS && p.x + p.sx / 2 <= OX + hx + EPS, `${tag}: box/ramp prop X outside footprint ${JSON.stringify(p)}`);
          assert.ok(p.z - p.sz / 2 >= OZ - hz - EPS && p.z + p.sz / 2 <= OZ + hz + EPS, `${tag}: box/ramp prop Z outside footprint ${JSON.stringify(p)}`);
        }
        if (Array.isArray(p.b)) {
          assert.ok(p.b[0] >= OX - hx - EPS && p.b[0] <= OX + hx + EPS, `${tag}: garland end X outside footprint`);
          assert.ok(p.b[2] >= OZ - hz - EPS && p.b[2] <= OZ + hz + EPS, `${tag}: garland end Z outside footprint`);
        }
        if (Number.isFinite(p.x1) && Number.isFinite(p.z1)) {
          assert.ok(p.x1 >= OX - hx - EPS && p.x1 <= OX + hx + EPS, `${tag}: fence end X outside footprint`);
          assert.ok(p.z1 >= OZ - hz - EPS && p.z1 <= OZ + hz + EPS, `${tag}: fence end Z outside footprint`);
        }
      }
    });

    test(`${tag}: deterministic`, () => {
      const again = buildOne(lm, q);
      assert.deepEqual(again.k.colliders, k.colliders);
      assert.deepEqual(again.k.props, k.props);
    });

    test(`${tag}: all prop types drawn, triangle count <= ${MAX_TRIANGLES}, and ceilings visible from below`, () => {
      const { mesher, tris } = buildLandmarkMesh(lm, k, tag);
      assert.ok(tris > 0 && tris <= MAX_TRIANGLES, `${tag}: ${tris} triangles > ${MAX_TRIANGLES}`);

      // Verify every point under a roof (entrance interiors + way points) hits a front-facing triangle straight up,
      // never only a back-face (which is invisible in single-sided Three.js rendering).
      const checkUp = (wx, wy, wz, query, desc) => {
        const { frontY, backY } = rayUpMesh(mesher, wx, wy + 1.0, wz);
        const ex = findSkyException(lm, query);
        if (ex) {
          // Even on declared open-sky exceptions, hitting a back-face with no front-face below it is still a bug.
          assert.ok(
            backY === Infinity || frontY <= backY + 0.05,
            `${tag}: ${desc} declared open sky ("${ex.reason}") but ray up hit single-sided back-face at y=${backY.toFixed(2)} (front=${frontY})`
          );
          return;
        }
        assert.ok(
          Number.isFinite(frontY),
          `${tag}: ${desc} at (${wx.toFixed(2)}, ${wy.toFixed(2)}, ${wz.toFixed(2)}) has no front-facing roof/ceiling above (backY=${backY}); add an underside or declare a skyException with reason`
        );
        assert.ok(
          frontY <= backY + 0.05,
          `${tag}: ${desc} hit back-face at y=${backY.toFixed(2)} below front-face at y=${frontY.toFixed(2)} (single-sided underside missing)`
        );
      };

      for (let ei = 0; ei < lm.entrances.length; ei++) {
        const e = lm.entrances[ei];
        const [inX, inZ] = turnPoint(OX, OZ, q, e.x + e.dx * 1.6, e.z + e.dz * 1.6);
        const inY = world.groundAt(inX, inZ, OY + e.y + 0.5);
        checkUp(inX, inY, inZ, { where: 'entrance', ei }, `entrance[${ei}] inside`);
      }

      for (let wi = 0; wi < lm.ways.length; wi++) {
        const way = lm.ways[wi];
        for (let pi = 0; pi < way.length; pi++) {
          const [lx, ly, lz] = way[pi];
          const [wx, wz] = turnPoint(OX, OZ, q, lx, lz);
          checkUp(wx, OY + ly, wz, { where: 'way', wi, pi }, `way[${wi}][${pi}]`);
        }
      }
    });

    test(`${tag}: every entrance passable in both directions`, () => {
      assert.ok(lm.entrances.length >= 2, `${tag}: fewer than 2 entrances`);
      for (let ei = 0; ei < lm.entrances.length; ei++) {
        const e = lm.entrances[ei];
        assert.ok(Math.abs(Math.hypot(e.dx, e.dz) - 1) < 0.01, `${tag}: entrance[${ei}] direction not unit`);
        const [outX, outZ] = turnPoint(OX, OZ, q, e.x - e.dx * 1.6, e.z - e.dz * 1.6);
        const [inX, inZ] = turnPoint(OX, OZ, q, e.x + e.dx * 1.6, e.z + e.dz * 1.6);
        const outY = world.groundAt(outX, outZ, OY + e.y + 0.5);
        const inY = world.groundAt(inX, inZ, OY + e.y + 0.5);
        assert.ok(Math.abs(outY - (OY + e.y)) <= 0.45, `${tag}: entrance[${ei}] outside ground mismatch (${outY} vs ${OY + e.y})`);
        assert.ok(Math.abs(inY - (OY + e.y)) <= 0.45, `${tag}: entrance[${ei}] inside ground mismatch (${inY} vs ${OY + e.y})`);

        // Outside -> Inside
        const posIn = [outX, outY, outZ], velIn = [0, 0, 0];
        const tIn = walkTo(world, posIn, velIn, [inX, inY, inZ], 3.0);
        assert.ok(Number.isFinite(tIn), `${tag}: entrance[${ei}] blocked going in (stopped at ${posIn.map((v) => v.toFixed(2))}, target ${[inX, inY, inZ].map((v) => v.toFixed(2))})`);

        // Inside -> Outside
        const posOut = [inX, inY, inZ], velOut = [0, 0, 0];
        const tOut = walkTo(world, posOut, velOut, [outX, outY, outZ], 3.0);
        assert.ok(Number.isFinite(tOut), `${tag}: entrance[${ei}] blocked going out (stopped at ${posOut.map((v) => v.toFixed(2))}, target ${[outX, outY, outZ].map((v) => v.toFixed(2))})`);
      }
    });

    test(`${tag}: every way walkable without jumping within time limit`, () => {
      for (let wi = 0; wi < lm.ways.length; wi++) {
        const way = lm.ways[wi];
        assert.ok(way.length >= 2, `${tag}: way[${wi}] too short`);
        const wps = way.map(([lx, ly, lz]) => {
          const [wx, wz] = turnPoint(OX, OZ, q, lx, lz);
          return [wx, OY + ly, wz];
        });
        let totalLen = 0;
        for (let i = 1; i < wps.length; i++) {
          totalLen += Math.hypot(wps[i][0] - wps[i - 1][0], wps[i][1] - wps[i - 1][1], wps[i][2] - wps[i - 1][2]);
        }
        const limit = Math.max(12, totalLen / (HUNTER.walk * 0.45) + 4);
        const pos = wps[0].slice(), vel = [0, 0, 0];
        let elapsed = 0;
        for (let i = 1; i < wps.length; i++) {
          const dtSeg = walkTo(world, pos, vel, wps[i], Math.max(0.5, limit - elapsed));
          assert.ok(
            Number.isFinite(dtSeg),
            `${tag}: way[${wi}] failed reaching wp[${i}] ${wps[i].map((v) => v.toFixed(2))} from ${pos.map((v) => v.toFixed(2))} (elapsed ${elapsed.toFixed(2)}s / ${limit.toFixed(2)}s)`
          );
          elapsed += dtSeg;
        }
        const last = wps[wps.length - 1];
        assert.ok(elapsed <= limit, `${tag}: way[${wi}] took ${elapsed.toFixed(2)}s > ${limit.toFixed(2)}s`);
        assert.ok(
          Math.hypot(pos[0] - last[0], pos[2] - last[2]) < 0.5 && Math.abs(pos[1] - last[1]) < 0.55,
          `${tag}: way[${wi}] ended at ${pos.map((v) => v.toFixed(2))} instead of ${last.map((v) => v.toFixed(2))}`
        );
        assert.ok(last[1] > wps[0][1] + 2.0, `${tag}: way[${wi}] does not climb to an elevated spot`);
      }
    });
  }
}
