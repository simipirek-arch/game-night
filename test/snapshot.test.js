import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeSocket, setup } from './fixtures.js';
import { NET_HZ, TEAM_MODE as T, WEAPONS } from '../shared/defs.js';
import { rng } from '../shared/rng.js';
import { createDecoder, createSnapshotEncoder, diffRound, WILD_EVERY } from '../shared/snapshot.js';
import { createWeapons } from '../client/game/weapons.js';

const TAU = Math.PI * 2;
const near = (a, b, e, what) => assert.ok(Math.abs(a - b) <= e, `${what}: ${a} is not close to ${b}`);
const nearAngle = (a, b, e, what) => near(Math.abs(((a - b) % TAU + TAU * 1.5) % TAU - Math.PI), 0, e, what);
const snap = (ts, a, more) => ({ ts, a, tr: [0, 0, 0, 0, 0, 0, 0, 0], c: [], shots: [], ...more });
const ids = (s) => s.a.map((r) => r[0]).sort((a, b) => a - b);

function sameActor(got, want) {
  for (const i of [1, 2, 3]) near(got[i], want[i], 0.0051, `position ${i}`);
  nearAngle(got[4], want[4], 0.0001, 'yaw');
  near(got[5], want[5], 0.0064, 'pitch');
  assert.deepEqual(got.slice(6), want.slice(6));
}

test('snapshot round trip: a random crowd, late joiner included', () => {
  const r = rng(3), encoder = createSnapshotEncoder(), decoder = createDecoder(), late = createDecoder();
  const row = (id) => [id, r() * 220 - 110, r() * 260 - 60, r() * 220 - 110, r() * 2000 - 1000, r() * 3.2 - 1.6, Math.floor(r() * 65536), Math.floor(r() * 30), Math.floor(r() * 400)];
  let list = [];
  const known = new Map(); // wildlife as of the last snapshot that carried it
  for (let n = 0; n < 400; n++) {
    list = list.filter(() => r() > 0.03).map((a) => (r() < 0.5 ? a : r() < 0.5 ? row(a[0]) : [...a.slice(0, 4), a[4] + 0.1, ...a.slice(5)]));
    for (const id of [1 + Math.floor(r() * 8), 100 + Math.floor(r() * 400)]) if (list.length < 20 && !list.some((a) => a[0] === id)) list.push(row(id));
    const s = snap(4_000_000_000 + n, list, {
      tr: [r() * 200 - 100, r() * 9, -r() * 100, r() * 90 - 45, r() - 0.5, r() - 0.5, r() * 2 - 1, r() * 40 - 20],
      c: r() < 0.3 ? [[300, 1.5, 0, -99.99, 7]] : [],
      shots: r() < 0.3 ? [{ t: 'shot', id: 3, w: 'pump', o: [1.25, 2, -3], d: [[0, 0, -1], [0.6, 0, 0.8], [0, 1, 0]] }] : [],
    });
    const e = encoder.encode(s), m = decoder.decode(e.data);
    const l = late.decode(n < 7 ? new Uint8Array(0) : n === 7 ? e.key() : e.data);
    assert.equal(m.ts, s.ts);
    assert.equal(m.wild, n % WILD_EVERY === 0);
    if (m.wild) { known.clear(); for (const a of list) known.set(a[0], a); }
    const want = list.filter((a) => a[0] < 100 || m.wild);
    assert.deepEqual(ids(m), ids({ a: want }));
    for (const a of want) sameActor(m.a.find((x) => x[0] === a[0]), a);
    for (const i of [0, 1, 2, 7]) near(m.tr[i], s.tr[i], 0.0051, `truck ${i}`);
    for (const i of [3, 4, 5]) nearAngle(m.tr[i], s.tr[i], 0.0001, `truck ${i}`);
    near(m.tr[6], s.tr[6], 0.0051, 'steer');
    assert.equal(m.c.length, s.c.length);
    if (m.c.length) { near(m.c[0][3], -99.99, 1e-9, 'carcass'); nearAngle(m.c[0][4], 7, 0.0001, 'carcass'); assert.equal(m.c[0][0], 300); }
    assert.equal(m.shots.length, s.shots.length);
    if (m.shots.length) {
      assert.deepEqual([m.shots[0].t, m.shots[0].id, m.shots[0].w, m.shots[0].o], ['shot', 3, 'pump', [1.25, 2, -3]]);
      s.shots[0].d.forEach((d, i) => d.forEach((v, k) => near(m.shots[0].d[i][k], v, 0.0002, 'direction')));
    }
    if (n > 8) { assert.deepEqual(ids(l), ids(m)); for (const a of l.a) assert.deepEqual(a, m.a.find((x) => x[0] === a[0])); }
  }
  assert.ok(known.size > 0);
});

test('deltas are small, unchanged actors stay, keyframes come every second', () => {
  const encoder = createSnapshotEncoder(), decoder = createDecoder();
  const rows = [1, 2, 3, 4, 5, 6, 7, 8, 100, 101].map((id) => [id, id, 0, 0, 0, 0, 1, 0, 100]);
  for (let n = 0; n < 3 * NET_HZ; n++) {
    rows[2][1] += 0.1;
    const { data } = encoder.encode(snap(n * 50, rows));
    if (n % NET_HZ) assert.ok(data.length < 25, `${data.length} bytes`); else assert.ok(data.length > 100);
    const m = decoder.decode(data);
    assert.equal(m.a.length, n % WILD_EVERY ? 8 : 10);
    near(m.a.find((a) => a[0] === 3)[1], rows[2][1], 0.0051, 'moving');
    assert.equal(m.a.find((a) => a[0] === 5)[1], 5);
  }
});

test('removal: at once, also of wildlife between its turns, and through a keyframe or a reconnect', () => {
  const encoder = createSnapshotEncoder(), a = createDecoder(), b = createDecoder();
  const row = (id) => [id, 1, 0, 1, 0, 0, 1, 0, 50];
  let e = encoder.encode(snap(0, [row(1), row(2), row(100), row(101)]));
  a.decode(e.data); b.decode(e.data);
  e = encoder.encode(snap(50, [row(1), row(101)]));
  assert.deepEqual(a.decode(e.data).gone, [2, 100]);
  for (let i = 2; i <= WILD_EVERY; i++) e = encoder.encode(snap(50 * i, [row(1), row(101)]));
  assert.deepEqual(ids(a.decode(e.data)), [1, 101]);
  // b lost its connection and needs a keyframe now
  b.reset();
  e = encoder.encode(snap(150, [row(1), row(101)]));
  assert.equal(b.decode(e.data), null, 'a delta is useless without a keyframe');
  const m = b.decode(e.key());
  assert.deepEqual(ids(m), [1, 101]);
  assert.deepEqual(m.gone.sort(), [100, 2]);
  assert.equal(b.decode(new Uint8Array([99, 1, 2])), null, 'unknown version');
});

test('round state: small changes merge into the same whole, others are sent whole', () => {
  const base = { t: 'R', phase: 'live', half: 1, round: 1, endsAt: 5, score: { A: 0, B: 0 }, players: [{ id: 1, hp: 5, guns: ['ak'], up: { dmg: 0 }, seat: null }, { id: 2, hp: 7, guns: [], up: { dmg: 0 }, seat: 3 }], truck: { hp: 9, seats: [null, 2], up: { rails: 0 } } };
  const decoder = createDecoder();
  assert.equal(decoder.decode('{"t":"r","endsAt":1}'), null, 'no state to change yet');
  const first = decoder.decode(JSON.stringify(base)), next = structuredClone(base);
  assert.equal(diffRound(base, structuredClone(base)), null);
  next.score.A = 3; next.players[1].seat = null; next.players[1].guns.push('awp'); next.truck.hp = 0; next.truck.seats[1] = null;
  const d = diffRound(base, next), merged = decoder.decode(JSON.stringify(d));
  assert.equal(d.t, 'r');
  assert.deepEqual(d.players, [{ id: 2, seat: null, guns: ['awp'] }]);
  assert.deepEqual(merged, next);
  assert.equal(first.players[1].seat, 3, 'the state before is untouched');
  for (const change of [(x) => { x.phase = 'roundEnd'; }, (x) => { x.round++; }, (x) => x.players.pop(), (x) => { x.players[1].id = 4; }]) {
    const other = structuredClone(next);
    change(other);
    assert.equal(diffRound(next, other), other);
  }
  assert.equal(diffRound(null, next), next);
});

test('every client ends up with the state of the server, also after skipped snapshots and a reconnect', () => {
  const h = setup(4, { roundTime: 60, roundsPerHalf: 1 });
  const [a, b, c, d] = h.players, r = rng(5);
  h.start();
  h.step(T.prepTime + 0.2);
  for (let n = 0; n < 600; n++) {
    for (const p of h.players) if (r() < 0.4 && p.sock) h.msg(p, { t: 's', p: [p.pos[0] + r() - 0.5, 0, p.pos[2] + r() - 0.5], v: [0, 0, 0], y: r() * 6, x: r() - 0.5, f: 1, w: 0 });
    if (n % 50 === 20) b.sock.bufferedAmount = 50_000;
    if (n % 50 === 33) b.sock.bufferedAmount = 0;
    if (n === 200) h.room.disconnect(d, d.sock);
    if (n === 300) h.room.join(new FakeSocket(), 'x', d.token);
    if (n % 40 === 0) { a.money += 5; h.g.dirtyR = true; }
    h.step(0.05);
    if (n % 50 < 33 && n % 50 >= 20) continue;
    const S = a.sock.last('S');
    for (const p of [b, c, d]) {
      if (!p.sock) continue;
      const s = p.sock.last('S');
      const rows = (m) => m.a.filter((x) => x[0] < 100 || s.wild && S.wild).toSorted((x, y) => x[0] - y[0]); // a keyframe has wildlife out of turn
      assert.deepEqual([s.ts, ...rows(s)], [S.ts, ...rows(S)]);
      assert.deepEqual(p.sock.last('r') ?? p.sock.last('R'), p.sock.last('R'));
    }
    if (n > 5 && !h.g.dirtyR) assert.deepEqual(b.sock.last('R'), JSON.parse(JSON.stringify(h.g.stateR())));
  }
  assert.ok(b.sock.raw.filter(([binary]) => binary).length < a.sock.raw.filter(([binary]) => binary).length, 'some were skipped');
  assert.deepEqual(h.errors, []);
});

test('the host role waits 10 s for a dropout, a player who leaves gives it up at once', () => {
  const h = setup(3), [a, b, c] = h.players;
  const drop = (p, left) => { const { sock } = p; sock.close(); h.room.disconnect(p, sock, left); };
  drop(a);
  h.step(9);
  assert.equal(h.room.host, a.id);
  h.room.join(new FakeSocket(), 'x', a.token);
  h.step(20);
  assert.equal(h.room.host, a.id, 'came back in time');
  h.msg(a, { t: 'start' });
  assert.ok(h.g);
  drop(a);
  h.step(10.1);
  assert.equal(h.room.host, b.id);
  assert.equal(c.sock.last('lobby').host, b.id, 'everybody knows');
  h.room.join(new FakeSocket(), 'x', a.token);
  h.step(1);
  assert.equal(h.room.host, b.id, 'and it stays there');
  drop(b, true);
  assert.equal(h.room.host, a.id);
  drop(a); drop(c);
  h.step(30);
  h.room.join(new FakeSocket(), 'x', c.token);
  assert.equal(h.room.host, c.id, 'the first one back takes over an orphaned room');
  assert.equal(c.sock.last('lobby').host, c.id);
  assert.deepEqual(h.errors, []);
});

test('every match has its own id', () => {
  const h = setup(2), [a, b] = h.players;
  h.start();
  const first = b.sock.last('game').match;
  h.msg(a, { t: 'end' });
  h.start();
  assert.notEqual(b.sock.last('game').match, first);
  const sock = new FakeSocket();
  h.room.join(sock, 'x', b.token);
  assert.equal(sock.last('game').match, b.sock.last('game').match);
});

test('ammo: a rejoining hunter gets the count and the client applies it', () => {
  const h = setup(2), [a, b] = h.players;
  h.live();
  h.put(a, 0, 45);
  for (let i = 0; i < 20; i++) { h.shoot(a, b, 'pistol', { hits: [] }); h.step(0.2); }
  const { mag, reserve } = WEAPONS.pistol, left = mag + reserve - 20;
  assert.equal(a.sock.events('shot').length, 20);
  const sock = new FakeSocket();
  h.room.join(sock, 'x', a.token);
  const [e] = sock.events('ammo');
  assert.equal(e.id, a.id);
  assert.equal(e.left.pistol, left);

  const hooks = Object.fromEntries(['fire', 'reload', 'empty', 'equip', 'detonate'].map((k) => [k, () => {}]));
  const w = createWeapons(hooks), me = sock.last('R').players.find((p) => p.id === a.id);
  w.setSlots(me.slots);
  w.setLeft(e.left);
  assert.deepEqual([w.ammo, w.reserve], [mag, left - mag]);
  w.setLeft({ pistol: 5 });
  assert.deepEqual([w.ammo, w.reserve], [5, 0]);
  w.setLeft({ pistol: 30 });
  assert.deepEqual([w.ammo, w.reserve], [5, 25], 'the magazine is what the client knows');
  const other = new FakeSocket();
  h.room.join(other, 'x', b.token);
  assert.equal(other.events('ammo').length, 0, 'animals have none');
});
