// Every map with districts (docs/V3.md): budget, ways on foot and by truck, places for everybody, closed edges.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './fixtures.js';
import { reachable } from './places.js';
import { buildMap } from '../shared/maps/index.js';
import { inZone, zoneView } from '../shared/maps/zone.js';
import { createWorld } from '../shared/world.js';
import { HUNTER, MAPS } from '../shared/defs.js';
import { navOf, truckNavOf } from '../server/nav.js';

// Ways up that are not made by the building blocks: [[x, z], ..., height at the end]
const CLIMBS = {
  city: [
    [[-103, -30], [-103, -59], [-114, -59], [-128, -58], 5.7], // ramp to the car park on the roof
    [[65.3, 112], [65.3, 123.8], [63.2, 123.8], [63.2, 148.2], [61.1, 148.2], [61.1, 159], 0], // footbridge over the tracks
    [[28.4, -141], [28.4, -133.4], [30, -133.4], [30, -139.8], [17.2, -139.8], [17.2, -129.2], 5], // gallery of the clock tower
    [[-198, 226], [-198, 201.5], 8.75], // the sledging hill
    [[133, 153], [138, 154.6], [142.6, 154.6], 0], // loading ramp of the brewery
  ],
};
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const names = (list) => (list.length ? list.join('\n') : 'none');
for (const id of Object.keys(MAPS)) {
  let ms = Infinity, map;
  for (let i = 0; i < 4; i++) { const from = process.cpuUsage(); map = buildMap(id); const { user, system } = process.cpuUsage(from); ms = Math.min(ms, (user + system) / 1000); } // CPU time: other tests run at the same time
  if (!map.districts) continue;
  const world = createWorld(map), { shops, districts, burrows } = map, [core] = districts;
  const free = (x, z, r, y = map.heightAt(x, z)) => !world.collideCircle(x, z, r, y + 0.4, y + 2)[2];
  const walk = reachable(map, world, shops[0].hunters[0].x, shops[0].hunters[0].z);
  const stands = (x, z) => [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]].some(([a, b]) => walk(x + a, z + b)); // between two cells
  const follow = (nav, from, to) => { // the ways of a bot, part after part
    let [x, z] = from, len = 0;
    for (let i = 0; i < 20; i++) {
      const way = nav.path(x, z, ...to);
      if (!way?.length) return null;
      for (const [a, b] of way) { len += Math.hypot(a - x, b - z); x = a; z = b; }
      if (Math.hypot(x - to[0], z - to[1]) < 3.5) return len;
    }
    return null;
  };

  test(`${id}: size and budget`, () => {
    assert.equal(map.half, 256);
    const limit = process.env.CI ? 600 : 250; // the shared machines of GitHub are about half as fast; the game loads packed maps anyway (server/pack.js)
    assert.ok(ms <= limit, `${ms} ms, limit ${limit}`);
    assert.ok(map.colliders.length <= 12000, `${map.colliders.length} colliders`);
    for (const c of map.colliders) for (const v of c.t === 'cyl' ? [c.x, c.z, c.y0, c.y1, c.r] : [...c.min, ...c.max]) assert.ok(Number.isFinite(v));
    for (const p of map.props) assert.ok(Number.isFinite(p.x + p.y + p.z), p.type);
    assert.ok(districts.length >= 7 && districts.length <= 9);
    assert.equal(shops.length, districts.length);
    assert.equal(new Set(districts.map((d) => d.id)).size, districts.length);
    assert.ok(burrows.length >= 12 && burrows.length <= 16, `${burrows.length} burrows`);
    assert.deepEqual(map.shop, zoneView(map, 0).shop);
  });

  test(`${id}: every district has a free shop, a truck and starts`, () => {
    districts.forEach((d, i) => {
      const s = shops[i], view = zoneView(map, i), y = map.heightAt(s.x, s.z), away = dist(d, s);
      assert.ok(d.r >= 90 && d.r <= 110 && away < d.r, `${d.id}: shop ${away.toFixed()} m from the middle`);
      for (let a = 0; a < 6.28; a += 0.3) assert.ok(Math.abs(map.heightAt(s.x + Math.cos(a) * 8, s.z + Math.sin(a) * 8) - y) < 0.35, `${d.id}: level`);
      assert.ok(free(s.x, s.z, 7), `${d.id}: shop`);
      assert.ok(free(s.truck.x, s.truck.z, 2), `${d.id}: truck`);
      assert.equal(s.hunters.length, 8);
      for (const h of s.hunters) { assert.ok(free(h.x, h.z, 0.6), `${d.id}: hunter`); assert.ok(dist(h, s) < 18); assert.ok(walk(h.x, h.z)); }
      assert.ok(view.spawns.animals.length >= 12, `${d.id}: ${view.spawns.animals.length} animals`);
      assert.ok(view.spawns.wildlife.length >= 14, `${d.id}: ${view.spawns.wildlife.length} wildlife`);
      for (const a of view.spawns.animals) { assert.ok(inZone(d, a.x, a.z)); for (const h of s.hunters) assert.ok(dist(a, h) > 45); }
    });
  });

  test(`${id}: spawns, burrows and gadgets are free and can be reached`, () => {
    const bad = [];
    for (const [kind, list] of [['animal', map.spawns.animals], ['wildlife', map.spawns.wildlife], ['burrow', burrows]]) for (const p of list) {
      const y = map.heightAt(p.x, p.z);
      if (!free(p.x, p.z, HUNTER.radius) || !stands(p.x, p.z) || Math.abs(world.groundAt(p.x, p.z, y + 2) - y) > 0.05 || map.waterLevel !== null && y < map.waterLevel) bad.push(`${kind} ${p.name ?? ''} ${p.x}, ${p.z}`);
    }
    for (const g of map.gadgets) if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => walk(g.p[0] + a * 2.4, g.p[2] + b * 2.4))) bad.push(`${g.type} ${g.p}`);
    assert.equal(names(bad), 'none');
    for (const a of burrows) { assert.ok(burrows.every((b) => a === b || dist(a, b) > 30), a.name); assert.ok(shops.every((s) => dist(a, s) > 20), a.name); }
    districts.forEach((d) => assert.ok(burrows.some((b) => inZone(d, b.x, b.z)), `${d.id}: a burrow`));
  });

  test(`${id}: the roads, the shops and the lots are empty`, () => {
    const bad = [], y1 = (c) => c.y1 ?? c.max[1], y0 = (c) => c.y0 ?? c.min[1];
    const hit = (c, [x0, z0, x1, z1]) => (c.t === 'cyl' ? c.x + c.r > x0 && c.x - c.r < x1 && c.z + c.r > z0 && c.z - c.r < z1 : c.max[0] > x0 && c.min[0] < x1 && c.max[2] > z0 && c.min[2] < z1);
    for (const l of map.lots) { const v = l.q & 1, w = (v ? l.d : l.w) / 2, d = (v ? l.w : l.d) / 2, r = [l.x - w, l.z - d, l.x + w, l.z + d]; for (const p of [...map.spawns.animals, ...burrows, ...shops]) assert.ok(!hit({ t: 'cyl', x: p.x, z: p.z, r: 2 }, r), `lot ${l.i}`); for (const [a, b] of [[-w, -d], [w, -d], [-w, d], [w, d]]) assert.ok(Math.abs(map.heightAt(l.x + a, l.z + b) - l.y) < 0.3, `lot ${l.i}: level`); }
    for (const s of shops) for (const c of map.colliders) { if (y0(c) < map.heightAt(s.x, s.z) + 2.5 && y1(c) > map.heightAt(s.x, s.z) + 0.1 && hit(c, [s.x - 7.5, s.z - 7.5, s.x + 7.5, s.z + 7.5])) bad.push(`shop ${s.x}, ${s.z}: ${JSON.stringify(c)}`); }
    assert.equal(names(bad), 'none');
  });

  test(`${id}: from the core to every district and back, on foot and by truck`, () => {
    const foot = navOf(world), truck = truckNavOf(world), at = (s) => [s.x, s.z], long = [];
    for (let i = 1; i < shops.length; i++) for (const [name, nav, a, b] of [['foot', foot, shops[0].hunters[0], shops[i].hunters[3]], ['truck', truck, shops[0].truck, shops[i].truck], ['truck', truck, shops[i].truck, shops[0].truck]]) {
      const len = follow(nav, at(a), at(b)), air = dist(a, b);
      if (!len || len > air * 1.8 + 40) long.push(`${name} ${districts[i].id}: ${len} for ${air}`);
    }
    for (const b of burrows) if (!follow(foot, at(shops[0].hunters[0]), at(b))) long.push(`foot ${b.name}`);
    assert.equal(names(long), 'none');
  });

  test(`${id}: the ways up lead up`, () => {
    for (const way of CLIMBS[id] ?? []) {
      const [[x0, z0]] = way, top = way.at(-1), p = [x0, world.groundAt(x0, z0, map.heightAt(x0, z0) + 1), z0], v = [0, 0, 0];
      for (const [x, z] of way.slice(1, -1)) for (let i = 0; i < 600; i++) {
        const dx = x - p[0], dz = z - p[2], l = Math.hypot(dx, dz);
        if (l < 0.25) break;
        v[0] = dx / l * 5; v[2] = dz / l * 5; v[1] -= HUNTER.gravity / 30;
        world.moveCapsule(p, v, 1 / 30, HUNTER);
      }
      assert.ok(Math.hypot(p[0] - way.at(-2)[0], p[2] - way.at(-2)[1]) < 0.5 && Math.abs(p[1] - top) < 0.6, `${way[0]}: ended at ${p.map((n) => n.toFixed(1))}`);
    }
  });

  test(`${id}: nobody gets out`, () => {
    const H = map.half, out = [];
    for (const y of [0.5, 3, 12]) for (let a = -H + 1; a < H; a += 1.5) for (const [x, z, dx, dz] of [[a, -H + 1, 0, -1], [a, H - 1, 0, 1], [-H + 1, a, -1, 0], [H - 1, a, 1, 0]]) {
      const h = Math.max(map.heightAt(x, z), world.groundAt(x, z, 30)) + y, p = [x, h, z], v = [dx * 40, 0, dz * 40];
      for (let i = 0; i < 12; i++) { v[0] = dx * 40; v[2] = dz * 40; world.moveCapsule(p, v, 1 / 60, HUNTER); }
      if (Math.max(Math.abs(p[0]), Math.abs(p[2])) > H + 0.5) out.push(`${x}, ${h}, ${z}`);
    }
    assert.equal(names(out), 'none');
  });
  test(`${id}: the core lies in the middle`, () => assert.ok(Math.hypot(core.x, core.z) < 10));

  for (const mode of ['teams', 'ffa', 'coop']) test(`${id}: seven bots play a whole match, ${mode}`, () => {
    const h = setup(1, { mode, map: id, roundTime: 60, roundsPerHalf: 2 }, () => world), still = new Map(), stuck = [], zones = new Set();
    for (let i = 0; i < 7; i++) h.msg(h.players[0], { t: 'bot', team: i % 2 ? 'A' : 'B', add: true });
    h.start();
    let kills = 0;
    for (let s = 0; s < 1000 && h.g.match.phase !== 'matchEnd'; s++) {
      h.step(1);
      zones.add(h.g.zone.id);
      const [me] = h.players;
      kills += me.sock.events('kill').length;
      me.sock.msgs.length = me.sock.raw.length = 0;
      for (const p of h.g.players.values()) {
        assert.ok(p.pos.every(Number.isFinite) && p.pos[1] > -5 && Math.max(Math.abs(p.pos[0]), Math.abs(p.pos[2])) < map.half, `${p.name} at ${p.pos}`);
        const q = still.get(p.id);
        if (!q || !p.bot || p.st !== 'alive' || h.g.match.phase !== 'live' || Math.hypot(q.x - p.pos[0], q.z - p.pos[2]) > 2) still.set(p.id, { x: p.pos[0], z: p.pos[2], n: 0 });
        else if (++q.n === 40) stuck.push(`${p.name}, ${p.role}, ${p.brain.job} at ${p.pos.map((v) => v.toFixed(1))}`);
      }
    }
    assert.equal(h.g.match.phase, 'matchEnd');
    assert.ok(zones.size >= 2 && kills > 15, `${zones.size} zones, ${kills} kills`);
    assert.equal(names(stuck), 'none');
    assert.deepEqual(h.errors, []);
  });
}
