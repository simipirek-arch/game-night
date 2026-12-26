import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LADDER, createQualityControl, createRefresh, describeGpu, fixedLadder, frameSkip } from '../client/game/autoQuality.js';

const COST = { high: 1.35, medium: 1, low: 0.5 };
/** A machine: gpu = ms per frame at medium and full resolution, cpu = ms per frame; hz = the screen. */
function machine({ gpu, cpu = 3, hz = 60, noise = 0.1, seed = 1 }) {
  let s = seed, over = 0;
  const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return ({ tier, share }, load = 1) => {
    const ms = Math.max(cpu * load, gpu * load * COST[tier] * (0.2 + 0.8 * share * share)) * (1 - noise + 2 * noise * random());
    // Screen refreshes: late frames wait for the next one, the average rate is right.
    const slots = Math.max(1, Math.ceil(ms * hz / 1000 - over));
    over = Math.max(0, Math.min(1, slots + over - ms * hz / 1000)) % 1;
    return slots / hz;
  };
}
/** Plays rounds of preparation (15 s), hunt (90 s) and end (6 s). Returns the changes and the frame rate of the last hunt. */
function play(frame, { ladder = LADDER, start = 0, rounds = 4, load = () => 1, spike = () => 0 } = {}) {
  const control = createQualityControl(ladder, start), changes = [];
  let now = { ...control.state }, t = 0, last = 0, frames = 0;
  for (let r = 0; r < rounds; r++) for (const [phase, seconds] of [['prep', 15], ['live', 90], ['end', 6]]) {
    const until = t + seconds;
    while (t < until) {
      const dt = frame(now, load(t, phase)) + spike(t);
      t += dt;
      const next = control.feed(dt, phase !== 'live');
      if (next) { changes.push({ t, phase, up: control.state.at < now.at, ...next }); now = { ...next, at: control.state.at }; }
      if (r === rounds - 1 && phase === 'live') { last += dt; frames++; }
    }
  }
  return { changes, now, fps: frames / last, control };
}
const ups = (r) => r.changes.filter((c) => c.up);

test('a fast machine keeps the best picture', () => {
  for (const hz of [60, 144]) {
    const r = play(machine({ gpu: 5, hz }));
    assert.equal(r.changes.length, 0);
  }
});

test('single hitches, a hidden tab and one slow second change nothing', () => {
  let n = 0;
  const r = play(machine({ gpu: 6 }), { spike: () => (++n % 200 === 0 ? 0.12 : n % 3001 === 0 ? 4 : 0) });
  assert.equal(r.changes.length, 0);
  const s = play(machine({ gpu: 9 }), { load: (t) => (t > 40 && t < 41 ? 2 : 1) });
  assert.equal(s.changes.length, 0);
});

test('slower machines reach 60 fps by themselves, resolution first, and stay calm', () => {
  for (const hz of [60, 120, 144]) for (const gpu of [12, 15, 19, 24, 30, 36]) {
    const r = play(machine({ gpu, hz }));
    assert.ok(r.fps > 57, `gpu ${gpu} at ${hz} Hz: ${r.fps.toFixed(1)} fps ${JSON.stringify(r.now)}`);
    if (!r.changes.length) continue; // just fast enough
    assert.ok(r.changes[0].tier === 'high' && r.changes[0].share < 1, 'the resolution goes first');
    assert.ok(gpu < 15 || r.changes[0].t < 8, 'soon');
    assert.ok(r.changes.filter((c) => c.t > 25 && c.t < 100).length <= 1, 'settled within the first seconds');
    assert.ok(ups(r).every((c) => c.phase !== 'live'), 'better only in a pause');
    assert.ok(r.changes.length <= 9, `${gpu}/${hz}: ${r.changes.length} changes`);
  }
});

test('a step up that fails is tried less and less often', () => {
  const r = play(machine({ gpu: 15 }), { rounds: 16 });
  const tries = ups(r).length;
  assert.ok(tries >= 1 && tries <= 6, `${tries} tries in 16 rounds`);
});

test('gets better again after a heavy start', () => {
  const r = play(machine({ gpu: 9 }), { rounds: 6, load: (t) => (t < 60 ? 1.6 : 1) });
  assert.ok(r.changes.some((c) => !c.up));
  assert.deepEqual([r.now.tier, r.now.share], ['high', 1]);
});

test('a limit that no setting changes (battery at 30, a 50 Hz screen, a slow processor) does not ruin the picture', () => {
  for (const [name, m] of [['30 Hz', { gpu: 5, hz: 30 }], ['50 Hz', { gpu: 5, hz: 50 }], ['processor', { gpu: 5, cpu: 24, hz: 60 }]]) {
    const r = play(machine(m));
    assert.equal(r.now.tier, 'high', name);
    assert.ok(r.now.share >= 0.9, `${name}: ${r.now.share}`);
    assert.ok(r.changes.length <= 6, `${name}: ${r.changes.length} changes`);
  }
});

test('the weakest machine ends at the cheapest picture and says so', () => {
  const r = play(machine({ gpu: 90 }));
  assert.equal(r.now.at, LADDER.length - 1);
  assert.ok(r.fps > 20);
  assert.equal(r.control.trouble, 'weak');
  assert.ok(r.changes.length <= 8);
});

test('a chosen level stays, only its resolution moves', () => {
  const r = play(machine({ gpu: 17 }), { ladder: fixedLadder('high') });
  assert.ok(r.changes.length > 0 && r.changes.every((c) => c.tier === 'high'));
});

test('names of graphics cards', () => {
  const start = (name) => { const g = describeGpu(name); return [g.kind, LADDER[g.start][0], g.name]; };
  assert.deepEqual(start('ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti with Max-Q Design (0x00002191) Direct3D11 vs_5_0 ps_5_0, D3D11)'), ['discrete', 'high', 'NVIDIA GeForce GTX 1660 Ti with Max-Q Design']);
  assert.deepEqual(start('ANGLE (Intel, Intel(R) UHD Graphics 630 (0x00003E9B) Direct3D11 vs_5_0 ps_5_0, D3D11)'), ['integrated', 'low', 'Intel UHD Graphics 630']);
  assert.deepEqual(start('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x000046A6) Direct3D11 vs_5_0 ps_5_0, D3D11)').slice(0, 2), ['integrated', 'low']);
  assert.deepEqual(start('ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)').slice(0, 2), ['integrated', 'low']);
  assert.deepEqual(start('ANGLE (AMD, AMD Radeon(TM) 780M (0x000015BF) Direct3D11 vs_5_0 ps_5_0, D3D11)').slice(0, 2), ['integrated', 'medium']);
  assert.deepEqual(start('ANGLE (AMD, AMD Radeon(TM) RX Vega 10 Graphics (0x000015D8) Direct3D11 vs_5_0 ps_5_0, D3D11)').slice(0, 2), ['integrated', 'low']);
  assert.deepEqual(start('ANGLE (AMD, AMD Radeon RX 6600M (0x000073FF) Direct3D11 vs_5_0 ps_5_0, D3D11)').slice(0, 2), ['discrete', 'high']);
  assert.deepEqual(start('ANGLE (NVIDIA, NVIDIA GeForce RTX 3050 Laptop GPU (0x000025A2) Direct3D11 vs_5_0 ps_5_0, D3D11)').slice(0, 2), ['discrete', 'high']);
  assert.deepEqual(start('ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 (0x00001F91) Direct3D11 vs_5_0 ps_5_0, D3D11)').slice(0, 2), ['discrete', 'medium']);
  assert.deepEqual(start('NVIDIA GeForce GTX 980, or similar').slice(0, 2), ['discrete', 'high']);
  assert.equal(describeGpu('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)').kind, 'software');
  assert.equal(describeGpu('ANGLE (Microsoft, Microsoft Basic Render Driver (0x0000008C) Direct3D11 vs_5_0 ps_5_0, D3D11)').kind, 'software');
  assert.equal(describeGpu('').kind, 'unknown');
});

test('the rate of the screen comes from the time stamps of the frames', () => {
  const rate = createRefresh();
  let t = 0;
  for (let i = 0; i < 400; i++) rate(t += 1000 / 144 + (i % 3 - 1) * 0.3 + (i % 9 ? 0 : 20));
  assert.ok(Math.abs(rate(t += 7) - 144) < 8, String(rate(t)));
});

test('the frame limit skips whole frames of the screen', () => {
  const rate = (hz, limit) => hz / frameSkip(hz, limit);
  assert.deepEqual([60, 75, 120, 144, 165].map((hz) => rate(hz, 60)), [60, 75, 60, 72, 82.5]);
  assert.deepEqual([60, 144, 165, 240, 360].map((hz) => rate(hz, 0)), [60, 144, 165, 120, 120]);
});
if (process.env.SHOW) for (const hz of [60, 144]) for (const gpu of [12, 13, 15, 17, 19, 24, 30, 36, 45]) { const r = play(machine({ gpu, hz }), { rounds: 6 }); console.log(hz, gpu, r.fps.toFixed(1), r.changes.map((c) => `${c.t.toFixed(0)}${c.up ? '+' : '-'}${c.tier[0]}${c.share}`).join(' ')); }
