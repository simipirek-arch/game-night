// Hunting grounds, burrows and the network filter of big maps, on a map made for the test: three districts, a few houses, flat ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './fixtures.js';
import { createKit, heightGrid } from '../shared/maps/kit.js';
import { createTown } from '../shared/maps/town.js';
import { inZone } from '../shared/maps/zone.js';
import { createWorld } from '../shared/world.js';
import { BURROW, FFA_MODE, F, TEAM_MODE as T } from '../shared/defs.js';
import { createDecoder, createSnapshotEncoder, WILD_EVERY } from '../shared/snapshot.js';
import { navOf } from '../server/nav.js';
import { hiddenSpot, seenBy } from '../server/zones.js';

let world;
function bigWorld() {
  if (world) return world;
  const k = createKit({ half: 256, seed: 9, baseType: 'snow' }), heightAt = heightGrid(256, () => 0, { core: 80, step: 2 });
  k.setHeight(heightAt);
  const t = createTown(k), grid = (cx, cz, n, step) => Array.from({ length: n * n }, (_, i) => ({ x: cx + (i % n - (n - 1) / 2) * step + 1, z: cz + (Math.floor(i / n) - (n - 1) / 2) * step + 1, yaw: 0 }));
  for (const [id, name, x, z] of [['core', 'Střed', 0, 0], ['n', 'Sever', 0, -168], ['e', 'Východ', 168, 0]]) t.district(id, name, x, z, 90, { x: x - 60, z: z + 40, q: 0 });
  for (const [x, z] of [[-40, -40], [40, 30], [-30, -190], [40, -150], [140, -40], [200, 30]]) t.burrow(x, z, `Nora ${x}`);
  for (const [x, z] of [[0, 0], [30, -30], [-20, -160], [30, -190], [150, 0], [190, -30], [-30, 20]]) k.box(x - 8, 0, z - 8, x + 8, 6, z + 8, 'plaster', 0xffffff);
  k.box(-100, 0, -84, 60, 6, -82, 'brick', 0xffffff); // a long wall between the core and the north
  const all = [[0, 0], [0, -168], [168, 0]].flatMap(([x, z]) => grid(x, z, 7, 22)).filter((s) => k.free(s.x, s.z, 1.5));
  const map = { id: 'x', half: 256, heightAt, groundType: k.groundType, waterLevel: null, colliders: k.colliders, props: k.props, env: {}, ...t.finish('x', { hunters: [], animals: all, wildlife: all }) };
  Object.assign(map, { shop: map.shops[0], truck: map.shops[0].truck });
  return (world = createWorld(map));
}
const big = (n, settings) => setup(n, settings, bigWorld);
const dist = (a, b) => Math.hypot(a[0] - (b.x ?? b[0]), a[2] - (b.z ?? b[2]));
const side = (h, role) => h.players.filter((p) => p.role === role);

test('small maps have no zone and no burrows', () => {
  const h = setup(2);
  h.live();
  assert.equal(h.g.zone, null);
  assert.equal(h.g.map, h.g.world.map);
  assert.equal('zone' in JSON.parse(JSON.stringify(h.players[0].sock.last('R'))), false);
});

test('teams: a district for every round, the core first, the same ones in both halves', () => {
  const h = big(4, { roundTime: 30, roundsPerHalf: 2 }), seen = [];
  h.start();
  for (let i = 0; i < 4; i++) {
    const { zone } = h.players[0].sock.last('R');
    seen.push(zone.id);
    assert.deepEqual(Object.keys(zone), ['i', 'id', 'name', 'x', 'z', 'r']);
    const { shop } = h.g.map;
    assert.equal(shop.x, h.g.world.map.shops[zone.i].x);
    for (const p of side(h, 'hunter')) assert.ok(dist(p.pos, shop) < 20, 'hunters start at the shop');
    for (const p of side(h, 'animal')) { assert.ok(inZone(zone, p.pos[0], p.pos[2])); assert.ok(dist(p.pos, shop) > 40); }
    const away = side(h, 'animal').map((p) => Math.min(...side(h, 'hunter').map((q) => dist(p.pos, q.pos))));
    assert.ok(Math.min(...away) > 80, `the hunt begins with a search, in both halves: ${away.map(Math.round)} m`);
    assert.ok(Math.hypot(h.g.truck.pos[0] - shop.x, h.g.truck.pos[2] - shop.z) < 12);
    h.step(T.prepTime + 30 + T.roundEndTime + (i === 1 ? T.halftime : 0) + 0.3);
  }
  assert.equal(seen[0], 'core');
  assert.notEqual(seen[1], 'core');
  assert.deepEqual(seen.slice(2), seen.slice(0, 2));
  assert.equal(h.g.world.map.shop, h.g.world.map.shops[0], 'the shared map stays as it is');
  assert.deepEqual(h.errors, []);
});

test('outside of the zone everything counts for half, two halves make a whole', () => {
  const h = big(2);
  h.live();
  const [hunter] = side(h, 'hunter'), [animal] = side(h, 'animal'), score = () => h.g.match.score[hunter.team], money = () => hunter.money;
  let s = score(), m = money();
  h.put(animal, 20, 20); h.kill(animal, hunter);
  assert.equal(score() - s, T.killPoints);
  assert.equal(money() - m, T.killMoney);
  s = score(); m = money();
  for (let i = 1; i <= 2; i++) {
    h.step(T.respawnTime + 0.5);
    assert.equal(animal.st, 'alive');
    h.put(animal, 170, 100); h.kill(animal, hunter);
    assert.equal(score() - s, Math.floor(i * T.killPoints / 2));
  }
  assert.equal(money() - m, T.killMoney);
});

test('animals come back 45-100 m from the hunters and out of their sight', () => {
  const h = big(4);
  h.live();
  const hunters = side(h, 'hunter');
  let good = 0;
  for (let i = 0; i < 40; i++) {
    hunters.forEach((p, j) => h.put(p, 40 - i + j * 6, -36 + i));
    const s = hiddenSpot(h.g, hunters), d = Math.min(...hunters.map((p) => dist(p.pos, s)));
    assert.ok(d >= 44.9 && d < 125, `${d} m`);
    if (d <= 100 && !seenBy(h.g, hunters, s.x, s.z)) good++;
  }
  assert.ok(good >= 36, `${good}/40`);
});

test('burrows: in at one end, out at the other, not touchable between them', () => {
  const h = big(2);
  h.live();
  const [hunter] = side(h, 'hunter'), [animal] = side(h, 'animal'), { burrows } = h.g.map, at = (i) => dist(animal.pos, burrows[i]);
  const dig = (p, to) => h.msg(p, { t: 'act', a: 'burrow', to });
  h.put(animal, burrows[0].x + 12, burrows[0].z); dig(animal, 1);
  assert.equal(animal.travel, null, 'too far from the hole');
  h.put(hunter, burrows[0].x, burrows[0].z); dig(hunter, 1);
  assert.equal(hunter.travel, null, 'not for hunters');
  h.put(animal, burrows[0].x + 1, burrows[0].z);
  for (const to of [0, 99, -1, 1.5, '1', undefined]) dig(animal, to);
  assert.equal(animal.travel, null);
  dig(animal, 1);
  h.step(0.05);
  assert.deepEqual(hunter.sock.events('burrow').at(-1), { t: 'burrow', id: animal.id, from: 0, to: 1, time: BURROW.time });
  h.step(0.1);
  assert.ok(hunter.sock.last('S').a.find((a) => a[0] === animal.id)[6] & F.BURROW);
  const { hp } = animal;
  h.kill(animal, hunter);
  assert.equal(animal.hp, hp);
  h.step(BURROW.time);
  assert.ok(at(1) < 3, 'out at the other end');
  assert.equal(hunter.sock.events('unburrow').at(-1).at, 1);
  dig(animal, 0);
  assert.equal(animal.travel, null, 'cooldown');
  h.step(BURROW.cooldown);
  h.put(animal, burrows[1].x, burrows[1].z); dig(animal, 2);
  assert.ok(animal.travel);
  assert.deepEqual(h.errors, []);
});

test('wildlife lives near the hunters only', () => {
  const h = big(2);
  h.start();
  h.step(T.prepTime + 5);
  const [hunter] = side(h, 'hunter');
  h.put(hunter, 160, -160);
  h.step(25);
  assert.ok(h.g.wildlife.size > 5, `${h.g.wildlife.size}`);
  for (const w of h.g.wildlife.values()) assert.ok(dist(w.pos, hunter.pos) < 185, `${dist(w.pos, hunter.pos)}`);
  const s = hunter.sock.last('S'); // it is told only about what is within 180 m
  assert.ok(s.a.filter((a) => a[0] >= 100).every((a) => Math.hypot(a[1] - hunter.pos[0], a[3] - hunter.pos[2]) < 197));
});

test('free-for-all: the hunt moves to another district', () => {
  const h = big(3, { mode: 'ffa' });
  h.start();
  h.step(FFA_MODE.prepTime + 1);
  const first = h.g.zone.i;
  h.step(FFA_MODE.zoneTime);
  assert.notEqual(h.g.zone.i, first);
  assert.equal(h.players[0].sock.last('R').zone.i, h.g.zone.i);
  assert.equal(h.g.map.shop.x, h.g.world.map.shops[h.g.zone.i].x);
  assert.deepEqual(h.errors, []);
});

test('co-op: two waves in a district, then the camp moves with the truck and everybody', () => {
  const h = big(2, { mode: 'coop' });
  h.start();
  const zones = [];
  for (let i = 0; i < 4000 && h.g.match.phase !== 'matchEnd' && (h.g.match.round < 3 || h.g.match.phase !== 'live'); i++) {
    h.step(0.5);
    const m = h.g.match;
    zones[m.round] = h.g.zone.i;
    if (m.phase === 'live') { m.queue.length = 0; m.have = m.need; for (const w of [...h.g.wildlife.values()]) h.kill(w, h.players[0]); }
    for (const p of h.players) p.hp = p.maxHp;
  }
  assert.equal(h.g.match.round, 3);
  assert.equal(zones[1], zones[2]);
  assert.notEqual(zones[2], zones[3]);
  for (const p of h.players) assert.ok(dist(p.pos, h.g.map.shop) < 25);
  assert.ok(dist(h.g.truck.pos, h.g.map.shop) < 14);
  assert.deepEqual(h.errors, []);
});

test('long ways: a search per part, no gaps, across the whole map', () => {
  const nav = navOf(bigWorld());
  let p = [-60, 60], parts = 0;
  for (; parts < 12; parts++) {
    const way = nav.path(...p, 200, -30);
    assert.ok(way?.length, `part ${parts}`);
    p = way.at(-1);
    if (Math.hypot(p[0] - 200, p[1] + 30) < 3) break;
  }
  assert.ok(Math.hypot(p[0] - 200, p[1] + 30) < 3, `${p}`);
  assert.ok(parts > 0, 'more than one part');
});

test('snapshot: every client knows the wildlife around it, also after a loss', () => {
  const enc = createSnapshotEncoder(), clients = [[0, 0], [120, 0], [200, 220]].map(([x, z]) => ({ x, z, dec: createDecoder(), who: {} }));
  const wild = Array.from({ length: 24 }, (_, i) => ({ id: 100 + i, x: Math.cos(i) * 10 * i, z: Math.sin(i * 1.3) * 10 * i }));
  for (let n = 0; n < 200; n++) {
    for (const w of wild) { w.x += Math.sin(n / 9 + w.id) * 2; w.z += Math.cos(n / 7 + w.id) * 2; }
    if (n === 90) wild.splice(3, 6);
    const s = { ts: 1000 + n, a: [[1, n, 0, n, 0, 0, 0, 0, 5], ...wild.map((w) => [w.id, w.x, 0, w.z, 0, 0, 0, 0, 9])].map((a) => a.slice(0, 9)), tr: [0, 0, 0, 0, 0, 0, 0, 0], c: [], shots: [] };
    const out = enc.encode(s);
    clients.forEach((c, i) => {
      if (i === 1 && n >= 40 && n < 44) return; // lost
      const known = new Set();
      const m = c.dec.decode(out.forClient(c.who, n === 0 || i === 1 && n === 44, (a, k) => Math.hypot(a[1] / 100 - c.x, a[2] / 100 - c.z) < (k ? 195 : 180)));
      if (!m.wild || n % WILD_EVERY) return; // a keyframe between them has the places of the last time
      for (const a of m.a) if (a[0] >= 100) known.add(a[0]);
      for (const w of wild) {
        const d = Math.hypot(w.x - c.x, w.z - c.z);
        if (d < 179) assert.ok(known.has(w.id), `${n}: ${w.id} at ${d}`);
        if (d > 196) assert.ok(!known.has(w.id), `${n}: ${w.id} at ${d}`);
        if (known.has(w.id)) { const a = m.a.find((r) => r[0] === w.id); assert.ok(Math.abs(a[1] - w.x) < 0.02 && Math.abs(a[3] - w.z) < 0.02); }
      }
      for (const id of known) assert.ok(wild.some((w) => w.id === id), 'gone');
    });
  }
});
