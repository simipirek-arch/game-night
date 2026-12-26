import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFramePacing } from '../client/game/framePacing.js';
import { LADDER, createQualityControl } from '../client/game/autoQuality.js';

/** A graphics card that needs `ms` per picture; Infinity = finish() by hand. */
function card(ms = Infinity) {
  const gl = {
    ALREADY_SIGNALED: 1, TIMEOUT_EXPIRED: 2, CONDITION_SATISFIED: 3, WAIT_FAILED: 4, SYNC_GPU_COMMANDS_COMPLETE: 5,
    t: 0, ms, busy: 0, alive: new Set(), flushed: 0, failing: false, none: false,
    fenceSync() {
      if (gl.none) return null;
      gl.busy = Math.max(gl.t, gl.busy) + gl.ms;
      const s = { at: gl.busy };
      gl.alive.add(s);
      return s;
    },
    clientWaitSync(s) {
      assert.ok(gl.alive.has(s), 'a deleted fence is asked');
      return gl.failing ? gl.WAIT_FAILED : s.at <= gl.t ? gl.CONDITION_SATISFIED : gl.TIMEOUT_EXPIRED;
    },
    deleteSync(s) { assert.ok(gl.alive.delete(s), 'deleted twice'); },
    flush() { gl.flushed++; },
    finish(n = 1) { for (const s of [...gl.alive].slice(0, n)) s.at = 0; },
  };
  const pacing = createFramePacing(gl, () => gl.t);
  /** One animation frame, true when it was drawn. */
  const frame = (dt = 0.007, must = false) => {
    gl.t += dt * 1000;
    const since = pacing.begin(dt, must);
    if (since >= 0) pacing.end();
    return since;
  };
  return { gl, pacing, frame };
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test('two pictures wait for the card, the third is left out until one is finished', () => {
  const { gl, frame } = card();
  assert.ok(frame() >= 0); assert.ok(frame() >= 0);
  assert.equal(frame(), -1); assert.equal(frame(), -1);
  assert.equal(gl.alive.size, 2);
  gl.finish();
  assert.ok(frame() >= 0);
  assert.equal(frame(), -1);
  gl.finish(2);
  assert.ok(frame() >= 0); assert.ok(frame() >= 0);
  assert.equal(frame(), -1);
  assert.equal(gl.flushed, 5);
});

test('a drawn picture gets the time of those that were left out', () => {
  const { gl, frame } = card();
  near(frame(0.01), 0.01); frame(0.01);
  assert.equal(frame(0.02), -1); assert.equal(frame(0.03), -1);
  gl.finish();
  near(frame(0.01), 0.06);
  gl.finish(2);
  near(frame(0.01), 0.01);
});

test('what has to be drawn is drawn, and the fences stay few', () => {
  const { gl, frame } = card();
  for (let i = 0; i < 8; i++) near(frame(0.001, true), 0.001);
  assert.equal(gl.alive.size, 2);
  assert.equal(frame(), -1);
  gl.finish();
  assert.ok(frame() >= 0);
});

test('never frozen: a card that does not answer still gets a picture every quarter of a second', () => {
  const { gl, frame } = card();
  frame(); frame();
  let drawn = 0;
  for (let i = 0; i < 100; i++) if (frame(0.01) >= 0) { drawn++; assert.equal(gl.alive.size, 1); frame(0.001); }
  assert.ok(drawn >= 3 && drawn <= 4, `${drawn} pictures in a second`);
});

test('a failed fence, a lost context and no fence at all count as finished', () => {
  const lost = card();
  lost.frame(); lost.frame();
  lost.gl.failing = true;
  for (let i = 0; i < 5; i++) assert.ok(lost.frame() >= 0);
  const none = card();
  none.gl.none = true;
  for (let i = 0; i < 5; i++) assert.ok(none.frame() >= 0);
  assert.equal(none.gl.alive.size, 0);
});

test('reset forgets the fences and the times', () => {
  const { gl, pacing, frame } = card();
  pacing.measure(0.01); frame(0.01); frame(0.01); frame(0.01);
  pacing.reset();
  assert.equal(gl.alive.size, 0);
  assert.equal(pacing.measure(0.01), 0);
  near(frame(0.01), 0.01);
});

test('the measurement sees the pictures of the card, not those of the screen', () => {
  for (const [ms, fps, lower] of [[3, 144, false], [10, 100, false], [33, 30, true]]) {
    const { gl, pacing } = card(ms), control = createQualityControl(LADDER, 0);
    let drawn = 0, sum = 0, change = null;
    for (let i = 0; i < 144 * 8; i++) {
      const dt = 1 / 144;
      gl.t += dt * 1000;
      const took = pacing.measure(dt);
      if (took) { sum += took; change ??= control.feed(took); }
      if (pacing.begin(dt) >= 0) { pacing.end(); drawn++; }
    }
    assert.ok(Math.abs(drawn / 8 - fps) < fps * 0.05, `${ms} ms: ${drawn / 8} drawn per second`);
    assert.ok(Math.abs(sum - 8) < 0.1, `${sum} of 8 seconds measured`);
    assert.ok(Math.abs(control.fps - fps) < fps * 0.07, `${ms} ms: ${control.fps} fps measured`);
    assert.equal(!!change, lower);
  }
});
