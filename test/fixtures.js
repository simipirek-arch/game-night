// Small map in the shared/maps format plus helpers for driving a room without sockets or real time.
import { Room } from '../server/room.js';
import { damage } from '../server/combat.js';
import { TEAM_MODE } from '../shared/defs.js';
import { rng } from '../shared/rng.js';
import { createDecoder } from '../shared/snapshot.js';
import { createWorld } from '../shared/world.js';

/** Flat 60 m half-size arena: thin wall, step, kerb, ramp to a roof, low bridge, tree, gentle hill in the east. */
export function testMap(id = 'test') {
  const hill = (x, z) => 4 * Math.exp(-((x - 45) ** 2 + z ** 2) / 120);
  const ring = (n, r, cx = 0, cz = 0) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, yaw: a };
  });
  return {
    id, half: 60,
    heightAt: hill,
    groundType: () => 'grass',
    waterLevel: null,
    colliders: [
      { t: 'box', min: [10, 0, -10], max: [10.2, 5, 10], tag: 'wall' },
      { t: 'box', min: [-12, 0, -3], max: [-8, 0.5, 3], tag: 'step' },
      { t: 'ramp', min: [-20, 0, 10], max: [-14, 3, 14], dir: 'x-' },
      { t: 'box', min: [-28, 0, 10], max: [-20, 3, 14], tag: 'roof' },
      { t: 'box', min: [0, 1.4, 20], max: [6, 1.8, 26], tag: 'bridge' },
      { t: 'cyl', x: 0, z: -20, y0: 0, y1: 6, r: 0.5, tag: 'tree' },
    ],
    props: [],
    spawns: { hunters: ring(8, 4, 0, 45), animals: ring(16, 14, 0, -35), wildlife: ring(20, 22, 0, -25) },
    truck: { x: 12, z: 45, yaw: 0 },
    shop: { x: 0, z: 45, r: 9, yaw: 0 },
    env: {},
  };
}
let world;
/** The world is immutable, so tests share one. */
export const testWorld = () => (world ??= createWorld(testMap()));

/** Fake socket: collects decoded messages. raw = [binary, bytes] of each. */
export class FakeSocket {
  constructor() { this.msgs = []; this.raw = []; this.decoder = createDecoder(); this.readyState = 1; this.bufferedAmount = 0; }
  terminate() { this.readyState = 3; }
  send(s, { binary = false } = {}) {
    this.raw.push([binary, s]);
    const m = this.decoder.decode(binary ? s : String(s));
    if (m) this.msgs.push(m);
  }
  close() { this.readyState = 3; }
  last(t) { return this.msgs.findLast((m) => m.t === t); }
  events(t) { return this.msgs.flatMap((m) => (m.t === 'ev' ? m.l : m.t === 'S' ? m.shots : [])).filter((e) => e.t === t); }
}

/** Room with n joined players, a manual clock and seeded randomness. */
export function setup(n = 2, settings = {}, getWorld = testWorld) {
  const clock = { ms: 1000 };
  const errors = [];
  const room = new Room({ code: 'TESTX', now: () => clock.ms, getWorld, random: rng(7), log: (...a) => errors.push(a) });
  const players = Array.from({ length: n }, (_, i) => room.join(new FakeSocket(), `P${i + 1}`, null).player);
  room.message(players[0], { t: 'settings', ...settings });
  const h = {
    room, clock, errors, players,
    get g() { return room.game; },
    step(seconds) { for (let i = Math.round(seconds * 20); i > 0; i--) { clock.ms += 50; room.step(); } },
    start() { room.message(players[0], { t: 'start' }); },
    /** Start and skip to the live phase, without wildlife getting in the way. */
    live() {
      h.start();
      h.step(TEAM_MODE.prepTime + 0.1);
      h.clearWild();
    },
    clearWild() { h.g.wildlife.clear(); h.g.wildQueue = []; },
    /** Put a player somewhere as if they had walked there. */
    put(p, x, z, y = 0, yaw = 0) { Object.assign(p, { pos: [x, y, z], vel: [0, 0, 0], yaw, placedUntil: 0 }); },
    msg(p, m) { room.message(p, m); },
    shoot(p, target, w = 'pistol', extra = {}) {
      room.message(p, { t: 'shoot', w, o: [p.pos[0], p.pos[1] + 1.6, p.pos[2]], d: [[0, 0, -1]], hits: [{ id: target.id ?? target, part: 'body', n: 1 }], ...extra });
    },
    /** Deal lethal damage through the normal path. */
    kill(target, by = null, w = 'test') { damage(h.g, target, 1e6, { by, w }); },
  };
  return h;
}
