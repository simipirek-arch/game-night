// The lifetime profile, the hats it unlocks, the cards of the party and what the server does with them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FakeSocket, setup } from './fixtures.js';
import { HATS, cleanHats, progress, randomHats, unlockedHats } from '../shared/hats.js';
import { CARD, STALE, cleanCard, closeStale, exportCode, freshProfile, importCode, lastMatches, makeCard, mergeProfile, parseProfile, record, totals } from '../shared/profile.js';

const T0 = 1.7e12;
const mine = (k, o = {}) => ({ t: 'mine', k, mode: 'teams', map: 'city', end: true, won: true, awards: 1, time: 300, s: { kills: 4, soldValue: 900, longest: 50, walkM: 700, driveM: 300 }, guns: { ak: 120, pistol: 30, constructor: 5 }, as: { hunter: 150, duck: 100, bear: 40 }, ...o });

test('profile: a match counts once, whatever comes how often', () => {
  const p = freshProfile();
  record(p, mine('A-1', { end: false, won: false, time: 20, s: { kills: 1 } }), T0);
  record(p, mine('A-1', { end: false, won: false, time: 60, s: { kills: 3 } }), T0 + 1000);
  assert.deepEqual([totals(p).kills, totals(p).matches], [3, 0], 'the newest numbers replace the older ones');
  assert.equal(record(p, mine('A-1'), T0 + 2000), true);
  assert.equal(record(p, mine('A-1'), T0 + 3000), false);
  const again = parseProfile(JSON.stringify(p)); // reload
  assert.equal(record(again, mine('A-1'), T0 + 4000), false);
  assert.equal(record(again, mine('A-1', { end: false }), T0 + 4000), false);
  const t = totals(again);
  assert.deepEqual([t.kills, t.matches, t.won, t.awards, t.way, t.time, t.gun, t.animal, t.animalS], [4, 1, 1, 1, 1000, 300, 'ak', 'duck', 140]);
  assert.deepEqual(t.wins, { teams: 1 });
  record(again, mine('A-2', { won: false, s: { kills: 2, longest: 40 } }), T0 + 5000);
  assert.deepEqual([totals(again).kills, totals(again).longest, totals(again).matches, totals(again).won], [6, 50, 2, 1]);
  assert.equal(lastMatches(again).length, 2);
});

test('profile: whoever leaves keeps what he did, and it becomes final after a while', () => {
  const p = freshProfile();
  record(p, mine('A-1', { end: false, time: 90 }), T0);
  record(p, mine('A-9', { end: false, time: 200 }), T0);
  assert.deepEqual([totals(p).kills, totals(p).matches, totals(p).won], [8, 1, 0], 'three minutes are a match, a minute is not');
  assert.equal(closeStale(p, T0 + STALE - 1), false);
  assert.equal(closeStale(p, T0 + STALE + 1), true);
  assert.deepEqual([totals(p).kills, Object.keys(p.open).length, p.done.length], [8, 0, 2]);
  assert.equal(record(p, mine('A-1'), T0 + STALE + 2), false);
  for (let i = 0; i < 200; i++) record(p, mine(`B-${i}`, { end: i % 2 === 0 }), T0 + STALE + i);
  assert.equal(totals(p).kills, 8 + 800);
  assert.ok(JSON.stringify(p).length < 9000, `${JSON.stringify(p).length} bytes`);
  assert.equal(lastMatches(p).length, 20);
});

test('profile: damaged data gives a fresh or a cleaned one, never an exception', () => {
  for (const text of [null, undefined, '', '{', '[]', 'null', '7', '"x"', '{"v":2}', '{"v":1,"id":7,"dev":"x"}']) {
    const p = parseProfile(text);
    assert.match(p.id, /^[0-9a-f]{12}$/);
    assert.equal(totals(p).kills, 0);
  }
  const good = freshProfile();
  const p = parseProfile(JSON.stringify({ ...good, parts: { [good.dev]: { kills: 'x', deaths: -4, revives: 1e99, sold: 7.4, guns: { ak: null, nope: 5 }, wins: [], as: 3 }, __proto__: {}, zz: {} }, open: { a: 5, 'b-1': { row: null }, '<x>': { row: {} } }, done: 'x', last: [null, 5, { map: '<img>', mode: 'constructor', at: 'x' }] }));
  assert.equal(p.id, good.id);
  assert.deepEqual([totals(p).kills, totals(p).deaths, totals(p).revives, totals(p).sold, totals(p).gun], [0, 0, 1e9, 7, null]);
  assert.deepEqual([p.last.length, p.last[0].map, p.last[0].mode], [1, '', 'teams']);
  for (const m of [null, 5, {}, { k: 5 }, { k: '__proto__' }, { k: 'x', s: null, guns: 5, as: [] }]) assert.doesNotThrow(() => record(p, m, T0));
  assert.doesNotThrow(() => { totals(p); lastMatches(p); makeCard(p); });
});

test('profile: the code moves it to another computer; loading it twice counts nothing twice', () => {
  const a = freshProfile(), b = freshProfile();
  for (let i = 0; i < 12; i++) record(a, mine(`A-${i}`), T0);
  record(a, mine('A-99', { end: false }), T0); // still running
  record(b, mine('B-1', { s: { kills: 1, longest: 80 } }), T0);
  const code = exportCode(a);
  assert.ok(code.length < 700, `${code.length} characters`);
  assert.match(code, /^[\w.+/-]+$/);
  for (let i = 0; i < 3; i++) mergeProfile(b, importCode(` ${code.slice(0, 40)}\n${code.slice(40)} `));
  assert.deepEqual([totals(b).kills, totals(b).longest, totals(b).won, totals(b).guns.ak], [4 * 13 + 1, 80, 13, 120 * 14]);
  assert.equal(b.id, a.id, 'the friends still know him');
  // On with both, and back again.
  record(b, mine('B-2'), T0);
  record(a, mine('A-100'), T0);
  mergeProfile(a, importCode(exportCode(b)));
  assert.equal(totals(a).kills, 4 * 13 + 1 + 4 + 4);
  for (const bad of ['', 'x', null, code.slice(0, -1), code.replace('BOYZ1', 'BOYZ2'), code.slice(5), `BOYZ1.${btoa('[1,2]')}.0`]) assert.equal(importCode(bad), null);
});

test('hats: the list fits the models, four are there from the start, the rest is reached in at most 15 good matches', async () => {
  const src = readFileSync(new URL('../client/render/models/cosmetics.js', import.meta.url), 'utf8');
  const spec = [...src.slice(src.indexOf('const SPEC'), src.indexOf('export const COSMETICS')).matchAll(/\['(\w+)',\s*'[^']+',\s*'(\w+)'/g)].map((m) => `${m[1]}:${m[2]}`);
  assert.equal(spec.length, 24);
  assert.deepEqual(HATS.map((h) => `${h.id}:${h.for}`).sort(), spec.sort());
  const p = freshProfile();
  assert.equal(unlockedHats(totals(p)).length, 4);
  // An ordinary evening of somebody who tries everything.
  const usual = { kills: 5, wildKills: 6, deaths: 4, soldValue: 700, longest: 62, quacks: 12, eaten: 1, stolen: 1, headshots: 4, airS: 40, bestMulti: 3, revives: 1, walkM: 1500, driveM: 600 };
  for (let i = 0; i < 15; i++) record(p, mine(`A-${i}`, { won: i % 2 === 0, s: usual, as: { hunter: 240, wolf: 240 } }), T0);
  assert.deepEqual(HATS.filter((h) => !progress(h, totals(p)).done).map((h) => h.id), []);
  for (const h of HATS) if (h.need) { assert.ok(h.need[0] in totals(p), h.id); assert.match(h.need[2], /^[A-ZŽŠČŘ]/); assert.ok(!h.need[2].includes('#')); }
});

test('hats: only known ones for the right body travel', () => {
  assert.deepEqual(cleanHats(['christmas_jumper', 'bell_collar']), ['christmas_jumper', 'bell_collar']);
  assert.deepEqual(cleanHats(['bell_collar', 'christmas_jumper']), [null, null]);
  for (const v of [null, 5, 'crown', {}, ['constructor', '__proto__'], [{}, []]]) assert.deepEqual(cleanHats(v), [null, null]);
  for (let i = 0; i < 50; i++) { const r = randomHats(); assert.deepEqual(cleanHats(r), r); assert.ok(r[0] && r[1]); }
});

test('card: small, only known numbers, clamped', () => {
  const p = freshProfile();
  for (let i = 0; i < 100; i++) record(p, mine(`A-${i}`), T0);
  assert.ok(JSON.stringify(makeCard(p)).length < 1024);
  assert.deepEqual(cleanCard(makeCard(p)), makeCard(p));
  const c = cleanCard({ id: 'aaaaaaaaaaaa', kills: 1e30, won: -1, stolen: '<b>', longest: NaN, html: '<img>', name: 'x' });
  assert.deepEqual(c, { id: 'aaaaaaaaaaaa', kills: CARD.kills });
  for (const v of [null, 5, [], {}, { id: '<img>' }, { id: ['aaaaaaaaaaaa'] }]) assert.equal(cleanCard(v), null);
});

const card = (n, o = {}) => ({ id: String(n).repeat(12), matches: 3, ...o });
test('room: hats and cards of everybody reach the others, on change only and not through the state of the round', () => {
  const h = setup(1), [a] = h.players;
  const b = h.room.join(new FakeSocket(), 'Bětka', null, { hat: ['crown', 'nope'], card: card(2, { kills: 5, evil: '<b>' }) }).player;
  assert.deepEqual(a.sock.last('lobby').players[1].hat, ['crown', null]);
  h.step(1);
  assert.deepEqual(a.sock.last('cards').list, [{ name: 'Bětka', id: '222222222222', matches: 3, kills: 5 }]);
  const n = () => a.sock.msgs.filter((m) => m.t === 'lobby').length, before = n();
  h.msg(b, { t: 'look', hat: ['crown', null] });
  assert.equal(n(), before, 'nothing new');
  h.msg(b, { t: 'look', hat: ['halo', 'halo'], card: card(2, { kills: 6 }) });
  assert.equal(n(), before + 1);
  h.step(1);
  assert.equal(a.sock.last('cards').list[0].kills, 6);
  for (const m of [{ hat: 5 }, { hat: [[]] }, { card: 'x' }, {}, { card: { id: 5 } }]) h.msg(b, { t: 'look', ...m });
  for (let i = 0; i < 100; i++) h.msg(b, { t: 'look', hat: [i % 2 ? 'halo' : 'crown', null] });
  assert.ok(n() < before + 15, 'somebody clicking wildly does not flood the others');
  h.msg(a, { t: 'bot', team: 'A', add: true });
  assert.ok(a.sock.last('lobby').players[2].hat.every(Boolean), 'bots wear something');
  h.live();
  assert.ok(!JSON.stringify(a.sock.last('R')).includes('"hat"'));
  assert.deepEqual(h.errors, []);
});

const last = (p) => p.sock.last('mine');
test('room: everybody gets his own numbers during the match and at its end', () => {
  const h = setup(2, { roundsPerHalf: 1, roundTime: 60 }), [a, b] = h.players;
  h.live();
  const hunter = [a, b].find((p) => p.role === 'hunter'), animal = hunter === a ? b : a;
  h.kill(animal, hunter, 'pistol');
  h.step(11);
  assert.equal(last(hunter).s.kills, 1);
  assert.equal(last(animal).s.deaths, 1);
  assert.equal(last(hunter).end, false);
  assert.ok(last(hunter).as.hunter >= 9, JSON.stringify(last(hunter)));
  const reports = hunter.sock.msgs.filter((m) => m.t === 'mine').length;
  assert.ok(reports <= 5, `${reports} reports in ${h.clock.ms / 1000} s`);
  assert.ok(JSON.stringify(last(hunter)).length < 600);
  const { k } = last(hunter), p = freshProfile();
  for (let i = 0; i < 400 && h.g?.match.phase !== 'matchEnd'; i++) h.step(1);
  h.step(1);
  assert.equal(last(hunter).end, true);
  assert.equal(last(hunter).k, k);
  assert.equal([a, b].filter((q) => last(q).won).length <= 1, true);
  assert.equal(last(a).won, h.g.match.winner === a.team);
  for (const q of [hunter]) for (const m of q.sock.msgs.filter((x) => x.t === 'mine')) record(p, m, T0);
  assert.deepEqual([totals(p).matches, totals(p).kills], [1, h.g.match.stats[hunter.id].kills]);
  assert.deepEqual(h.errors, []);
});

test('room: numbers of a bot do not go to the person who takes its place, a new one in an old place has another key', () => {
  const h = setup(2, {}), [a, b] = h.players;
  for (let i = 0; i < 6; i++) h.msg(a, { t: 'bot', team: i % 2 ? 'A' : 'B', add: true });
  h.live();
  for (const p of h.room.players.values()) if (p.bot) { h.g.stats.event({ t: 'sold', by: p.id, money: 500 }); h.g.stats.event({ t: 'quack', id: p.id }); }
  const c = h.room.join(new FakeSocket(), 'Cyril', null).player;
  h.g.stats.event({ t: 'sold', by: c.id, money: 70 });
  h.step(11);
  assert.equal(last(c).s.soldValue, 70);
  assert.equal(last(c).s.quacks, undefined);
  assert.ok(last(c).time <= 12);
  // Left on purpose and back again: the first part and the second part are two entries.
  const first = last(b).k, sock = b.sock;
  h.room.disconnect(b, sock, true);
  const again = h.room.join(new FakeSocket(), 'P2', null).player;
  h.step(11);
  assert.equal(again.id, b.id);
  assert.notEqual(last(again).k, first);
  // A dropout with the token goes on with the same one.
  const key = last(a).k, { token } = a;
  h.room.disconnect(a, a.sock);
  h.step(1);
  const back = h.room.join(new FakeSocket(), 'P1', token, { hat: ['halo', null] }).player;
  h.step(11);
  assert.equal(last(back).k, key);
  assert.deepEqual(back.hat, ['halo', null]);
  h.room.endGame(); // stopped by the host: the numbers are told before
  assert.equal(last(c).end, false);
  assert.deepEqual(h.errors, []);
});
