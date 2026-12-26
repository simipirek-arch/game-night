import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOUND_NAMES, renderAll } from '../client/ui/sounds.js';
import { RECIPES, hearing, loudness, stepLevel } from '../client/game/samples.js';

test('every synthesized sound is there, audible and below full scale', () => {
  const bank = renderAll(24000);
  for (const name of SOUND_NAMES) {
    const variants = bank.get(name);
    assert.ok(variants?.length, `${name} is missing`);
    for (const data of variants) {
      let peak = 0;
      for (const v of data) { if (!(Math.abs(v) <= 1)) assert.fail(`${name}: ${v}`); peak = Math.max(peak, Math.abs(v)); }
      assert.ok(peak > 0.1 && peak < 0.98, `${name}: peak ${peak}`);
      assert.ok(loudness(data, 24000) > 0.02, `${name} is almost silent`);
    }
  }
});

test('guns are within a sensible range of each other, steps and reloading under them', () => {
  const level = (test) => Object.entries(RECIPES).filter(([name]) => test.test(name)).map(([, r]) => r.loudness);
  const guns = level(/^shot_/), quiet = level(/^(step_|reload|empty|shell|click)/);
  assert.ok(Math.max(...guns) / Math.min(...guns) < 6);
  assert.ok(Math.max(...quiet) < 0.09);
});

test('shots carry across the map, steps to about 20 metres', () => {
  const gain = (name, d) => { const { ref, roll = 1, limit } = hearing(name); return d > limit ? 0 : stepLevel(name, d, true) * ref / (ref + roll * (Math.max(d, ref) - ref)); };
  assert.ok(gain('shot_ak', 200) > 0.12 && gain('shot_ak', 400) > 0.05);
  assert.ok(gain('step_snow', 5) > 0.9 && gain('step_snow', 20) > 0.25 && gain('step_snow', 30) === 0);
  assert.equal(stepLevel('step_snow', 0, false), 1);
});
