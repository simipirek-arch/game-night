// Statistics of the match, awards, the moment of the round, the clients' memory of the last seconds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './fixtures.js';
import { TEAM_MODE as T, REPLAY_PAUSE } from '../shared/defs.js';
import { AWARDS, CONSOLATION, MAX_CARDS, awardText, chooseAwards } from '../shared/awards.js';
import { FINAL_MS, freshStats, momentScore, pickMoment } from '../server/stats.js';
import { damageTruck } from '../server/truck.js';
import { damage } from '../server/combat.js';
import { createRecording, metaArm, metaBoss, metaGold, metaKind, metaSeat, metaState, packMeta, planReplay, replayClock } from '../client/game/recording.js';

const teams = (n = 4) => { // P1, P3 hunters, P2, P4 animals
  const h = setup(n);
  h.players.forEach((p, i) => { p.team = i % 2 ? 'B' : 'A'; });
  h.live();
  return h;
};
const of = (h, p) => h.g.stats.rows.get(p.id)?.s ?? freshStats();

test('stats: shots, hits, heads, damage, kills and the longest shot', () => {
  const h = teams(), [a, b] = h.players;
  h.put(a, 0, 40); h.put(b, 0, -10); b.hp = b.maxHp = 900;
  h.shoot(a, b);
  h.step(0.3);
  h.shoot(a, b, 'pistol', { hits: [{ id: b.id, part: 'head', n: 1 }] });
  h.step(0.3);
  h.shoot(a, b, 'pistol', { hits: [] });
  h.step(0.1);
  let s = of(h, a);
  assert.deepEqual([s.shots, s.hits, s.headshots], [3, 2, 1]);
  assert.ok(s.damage > 20 && s.byKind.pistol === s.damage && of(h, b).taken === s.damage);
  h.kill(b, a, 'awp');
  h.step(0.1);
  s = of(h, a);
  assert.deepEqual([s.kills, s.longest, s.killsBy.awp, of(h, b).deaths], [1, 50, 1, 1]);
});

test('stats: down and death of a hunter count once each, revives, own explosions, mates', () => {
  const h = teams(6), [a, b, c] = h.players;
  h.kill(a, b, 'machete');
  h.step(0.1);
  assert.deepEqual([of(h, a).downs, of(h, a).deaths, of(h, b).knocked, of(h, b).kills], [1, 0, 1, 0]);
  h.g.emit({ t: 'revive', id: a.id, by: c.id });
  assert.equal(of(h, c).revives, 1);
  a.st = 'alive'; a.hp = 100;
  damage(h.g, a, 5, { by: a, w: 'egg', blast: true });
  damage(h.g, c, 5, { by: a, w: 'egg', blast: true });
  assert.deepEqual([of(h, a).selfBlasts, of(h, a).damage > 0, of(h, a).mateDamage > 0], [2, false, true]);
});

test('stats: driver, passengers, a turned truck, thieves, horn, traps, money', () => {
  const h = teams(6), [a, b, c] = h.players, t = h.g.truck;
  a.money = 2000;
  for (const p of [a, c]) h.put(p, t.pos[0] + 2, t.pos[2]);
  h.g.message(a, { t: 'act', a: 'enter', seat: 0 }); h.g.message(c, { t: 'act', a: 'enter', seat: 1 });
  h.step(0.4);
  h.msg(a, { t: 'quack' }); h.msg(b, { t: 'quack' });
  for (let i = 1; i <= 20; i++) { h.msg(a, { t: 'tr', p: [12, 0, 45 - i * 0.5], v: [0, 0, -10], y: 0, x: 0, r: 0, st: 0, b: 0 }); h.step(0.05); }
  assert.ok(of(h, a).driveM > 5 && of(h, a).driveM < 14, String(of(h, a).driveM));
  assert.ok(of(h, c).rideM > 5);
  damageTruck(h.g, 1e6, b, [0, 0, 0]);
  h.step(0.1);
  assert.deepEqual([of(h, a).rolled, of(h, a).lostPassengers, of(h, b).flips, of(h, a).horns, of(h, b).quacks], [1, 1, 1, 1, 1]);
  h.g.emit({ t: 'stolen', by: b.id }); h.g.emit({ t: 'root', id: b.id, k: 'trap', time: 1 });
  h.put(a, 0, 45); h.msg(a, { t: 'buy', kind: 'weapon', id: 'uzi' });
  assert.deepEqual([of(h, b).stolen, of(h, b).traps, of(h, a).spent], [1, 1, 500]);
});

test('matchStats come with the end of the match, whole and plain; a newcomer starts from zero', () => {
  const h = teams(2), [a, b] = h.players;
  h.kill(b, a, 'ak');
  h.g.match.half = 2; h.g.match.round = h.g.settings.roundsPerHalf; h.g.match.endsAt = h.g.now;
  h.step(0.1);
  assert.equal(h.g.match.phase, 'roundEnd');
  assert.equal(a.sock.last('R').matchStats, undefined);
  h.step(T.roundEndTime + REPLAY_PAUSE + 0.2);
  const R = a.sock.last('R');
  assert.equal(R.phase, 'matchEnd');
  assert.deepEqual(Object.keys(R.matchStats), ['1', '2']);
  assert.equal(R.matchStats[1].kills, 1);
  assert.ok(Object.values(R.matchStats[2]).every((v) => typeof v === 'object' || Number.isInteger(v)));
  assert.ok(JSON.stringify(R.matchStats).length < 2200, String(JSON.stringify(R.matchStats).length));
  h.g.stats.join(a);
  assert.equal(h.g.stats.totals()[1].kills, 0);
});

test('moment: the kill that ends the round, the last seconds, else the best one, else nothing', () => {
  const last = { i: 5, k: 'kill', at: 10000 }, best = { i: 2, k: 'flip', at: 3000 };
  assert.deepEqual(pickMoment({ last, best, now: 10050, wiped: true }), { ...last, k: 'final' });
  assert.equal(pickMoment({ last, best, now: 10000 + FINAL_MS }).k, 'last');
  assert.equal(pickMoment({ last: { ...last, k: 'multi' }, best, now: 11000 }).k, 'multi');
  assert.equal(pickMoment({ last, best, now: 10001 + FINAL_MS }), best);
  assert.equal(pickMoment({ last: null, best: null, now: 5 }), null);
  const s = (k, o) => momentScore({ k, ...o });
  assert.ok(s('multi', { n: 3 }) > s('multi', { n: 2 }) && s('multi', { n: 2 }) > s('sale', { money: 9999 }));
  assert.ok(s('sale', { money: 600 }) > s('flip', {}) && s('flip', {}) > s('kill', { d: 10, head: true }));
  assert.ok(s('kill', { d: 100 }) > s('flip', {}) && s('kill', { d: 5, wild: true }) < s('kill', { d: 5 }));
  assert.equal(s('sale', { money: 90 }), 0);
});

test('moment on the wire: kept when it happens, shown in the pause, gone in the next round', () => {
  const h = teams(6), [a, b, c, d, e] = h.players;
  h.put(a, 0, 40); h.put(b, 0, -10); h.put(d, 0, -5);
  h.kill(b, a, 'awp');
  h.step(0.7);
  let news = a.sock.events('moment');
  assert.equal(news.length, 1);
  assert.deepEqual([news[0].k, news[0].d, news[0].byName, news[0].name, news[0].w], ['kill', 50, 'P1', 'P2', 'awp']);
  h.kill(d, a, 'awp');
  h.step(0.7);
  news = a.sock.events('moment');
  assert.deepEqual([news.length, news[1].k, news[1].n], [2, 'multi', 2]);
  h.step(6);
  for (const p of [a, c]) h.kill(p, b, 'bat');
  h.step(0.1);
  h.kill(e, b, 'bat');
  h.step(0.2);
  const R = a.sock.last('R');
  assert.equal(R.phase, 'roundEnd');
  assert.deepEqual([R.moment.k, R.moment.id, R.moment.byName, R.moment.w], ['final', e.id, 'P2', 'bat']);
  assert.ok(R.endsAt - h.g.now <= (T.roundEndTime + 2) * 1000, 'the pause grows by two seconds at most');
  h.step(T.roundEndTime + REPLAY_PAUSE + 0.2);
  assert.equal(a.sock.last('R').phase, 'prep');
  assert.ok(!a.sock.last('R').moment);
  h.step(T.prepTime); h.clearWild(); h.g.match.endsAt = h.g.now; h.step(0.2);
  assert.deepEqual([a.sock.last('R').phase, a.sock.last('R').moment ?? null], ['roundEnd', null], 'a round in which nothing happened');
  assert.deepEqual(h.errors, []);
});

// --- awards ---
const blank = () => ({ ...freshStats(), accuracy: 0, money: 0 });

test('awards: at least 25, own names, texts without holes', () => {
  assert.ok(AWARDS.length >= 25);
  const all = [...AWARDS, ...CONSOLATION];
  assert.equal(new Set(all.map((a) => a.id)).size, all.length);
  assert.equal(new Set(all.map((a) => a.name)).size, all.length);
  for (const a of AWARDS) for (const v of [a.min, a.usual, 1, 2, 5]) {
    const text = a.text(v, { ...blank(), kills: 2 });
    assert.ok(a.min > 0 && a.usual >= a.min && text.length > 8 && text.length < 80 && !/undefined|NaN|null/.test(text), `${a.id}: ${text}`);
  }
});

test('awards: everybody one, second ones for the free places, always the same', () => {
  const stats = { 1: { ...blank(), kills: 9, headshots: 20, longest: 120 }, 2: { ...blank(), rolled: 3, driveM: 900 }, 3: { ...blank(), stolen: 4, kills: 3 }, 4: blank(), 5: { ...blank(), kills: 4 } };
  const list = chooseAwards(stats, [1, 3, 5, 2, 4]);
  const by = (id) => list.filter((a) => a.id === id).map((a) => a.award);
  assert.deepEqual(by(2), ['driver'], 'a truck on its roof makes no taxi driver');
  assert.equal(by(3)[0], 'thief');
  assert.deepEqual(by(5), ['kills'], 'the best killer has something better');
  assert.deepEqual(by(4), ['moral']);
  assert.equal(by(1).length, 2);
  assert.equal(new Set(list.map((a) => a.award)).size, list.length);
  assert.deepEqual(chooseAwards(structuredClone(stats), [1, 3, 5, 2, 4]), list);
  for (const a of list) assert.ok(awardText(a, stats).text);
});

test('awards: eight idlers and eight busy ones', () => {
  const ids = [1, 2, 3, 4, 5, 6, 7, 8];
  const idle = chooseAwards(Object.fromEntries(ids.map((i) => [i, blank()])), ids);
  assert.equal(new Set(idle.map((a) => a.award)).size, 8);
  const busy = Object.fromEntries(ids.map((i) => [i, { ...blank(), kills: i, downs: i + 1, deaths: 9 - i, walkM: 1000 + i * 300, soldValue: i * 100, shots: 100, hits: 40, accuracy: 40 }]));
  const list = chooseAwards(busy, ids);
  assert.equal(list.length, MAX_CARDS);
  assert.deepEqual([...new Set(list.map((a) => a.id))].sort(), ids);
  assert.deepEqual(chooseAwards({}, ids), []);
});

// --- the clients' memory and the course of a replay ---
const row = (id, x, w = 0, flags = 1) => [id, x, 0, -x, 0.5, 0.1, flags, w, 100];
const filled = (n, step = 33, opts) => {
  const r = createRecording(opts);
  for (let i = 0; i < n; i++) { r.frame(1000 + i * step, [row(1, i), row(100, i * 2, 3)], [i, 0, 0, 0, 0, 0, 0, 5], i > n / 2, (q) => packMeta(q[0] === 1 ? 0 : 4, 0, q[0] === 1 ? 2 : null)); if (i % 10 === 0) r.event(1000 + i * step, { t: 'shot', n: i }); }
  return r;
};

test('recording: a ring of fixed size, eight seconds at 30 Hz, the oldest goes first', () => {
  const r = filled(600), { rows } = r.data, out = [];
  assert.equal(r.count, 256);
  assert.ok(r.to - r.from > 8000 && r.to === 1000 + 599 * 33);
  assert.deepEqual([r.size(0), r.row(0, 0, out)[1], r.row(255, 0, out)[1]], [2, 344, 599]);
  assert.deepEqual([metaKind(out[8]), metaSeat(out[8]), metaState(out[8])], [0, 2, 0]);
  assert.equal(metaKind(r.row(255, 1, out)[8]), 4);
  assert.equal(r.truck(255, out)[8], 2);
  assert.equal(r.data.rows, rows, 'nothing is allocated again');
  assert.ok(rows.byteLength < 400_000);
  r.frame(r.to - 5, [], null, false, () => 0);
  assert.equal(r.to, 1000 + 599 * 33, 'an old snapshot changes nothing');
  for (let i = 0; i < 300; i++) r.event(i, { i });
  assert.deepEqual([r.events, r.getEvent(0).i, r.getEvent(255).i], [256, 44, 299]);
  r.clear();
  assert.deepEqual([r.count, r.events, r.from, r.to], [0, 0, Infinity, -Infinity]);
});

test('recording: all numbers of an actor survive the packing, too many actors are cut', () => {
  const m = packMeta(5, 1, 3, 9, true, true);
  assert.deepEqual([metaKind(m), metaState(m), metaSeat(m), metaArm(m), metaBoss(m), metaGold(m)], [5, 1, 3, 9, true, true]);
  assert.equal(new Float32Array([packMeta(5, 2, null, 31, true, true)])[0], packMeta(5, 2, null, 31, true, true));
  const r = createRecording({ frames: 4, actors: 3 });
  r.frame(1, [row(1, 1, 0, 65535), row(2, 2), row(3, 3), row(4, 4)], null, false, () => 0);
  assert.deepEqual([r.size(0), r.row(0, 0, [])[6], r.truck(0, [])[8]], [3, 65535, 0]);
});

test('recording: a copy keeps a part, find gives the last known row', () => {
  const r = filled(400), c = createRecording();
  c.copy(r, r.to - 2000, r.to - 500);
  assert.ok(c.from >= r.to - 2000 && c.to <= r.to - 500 && c.count >= 45);
  assert.ok(c.events >= 4 && c.eventTime(0) >= c.from - 33);
  const x = c.find(1, c.from + 330, [])[1];
  assert.ok(Math.abs(x - c.row(10, 0, [])[1]) <= 1);
  assert.equal(c.find(7, c.to, []), null);
  assert.equal(c.gap(c.from + 100, c.to - 100), 33);
  assert.equal(c.gap(c.from - 1, c.to), Infinity);
  c.frame(c.to + 900, [], null, false, () => 0);
  assert.equal(c.gap(c.to - 1000, c.to - 100), 900, 'a lost connection leaves a hole');
  assert.equal(c.find(100, c.to + 9e9, [])[1], c.row(c.count - 2, 1, [])[1]);
  r.clear();
  assert.ok(c.count >= 45, 'independent of where it came from');
});

test('replay: 4 to 5.5 seconds, slow around the moment, nothing without data', () => {
  const at = 10000, clock = {};
  for (const k of ['final', 'last', 'kill', 'multi', 'sale', 'flip']) {
    const p = planReplay({ k, at }, 2000, 11000, k === 'multi' ? 5500 : at);
    assert.ok(p.real >= 4 && p.real <= 5.5, `${k} ${p.real}`);
    assert.ok(p.real + 0.75 < T.roundEndTime + REPLAY_PAUSE - 0.4, 'fits into the pause');
    let before = -1, slowest = 9;
    for (let s = 0; s <= p.real + 1; s += 0.05) {
      replayClock(p, s, clock);
      assert.ok(clock.t >= before && clock.t <= p.to);
      if (Math.abs(clock.t - at) < 100) slowest = Math.min(slowest, clock.speed);
      before = clock.t;
    }
    assert.ok(slowest < 0.5 && clock.speed === 0 && clock.t === p.to);
  }
  assert.equal(planReplay({ k: 'final', at }, 9800, 11000), null);
  assert.equal(planReplay({ k: 'final', at }, Infinity, -Infinity), null);
  assert.equal(planReplay({ k: 'final', at }, 2000, 9900), null);
  assert.ok(planReplay({ k: 'final', at }, 9000, 10000).real > 2, 'a short recording gives a short one');
});
