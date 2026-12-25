// Interpolation of snapshot samples. A sample is any array whose first field is the server time.
import { angleDiff, clamp } from './math.js';

const KEEP = 24;
const MAX_EXTRAPOLATE = 180; // ms; the speed fades out on the way
const SNAP = 6;              // metres between samples that count as a teleport
const RUNNING = 0.003;       // metres per ms
const HEAL = 11;             // how fast a wrong guess is corrected, per second
const MAX_ERROR = 2.5;       // metres; a bigger correction jumps

/** Slope at a sample from the segments on both sides; never overshoots (0 at a turning point). */
function slope(a, b) {
  if (a * b <= 0) return 0;
  const m = (a + b) / 2, lim = 3 * Math.min(Math.abs(a), Math.abs(b));
  return clamp(m, -lim, lim);
}

export function createHistory() {
  const samples = [];
  const error = [0, 0, 0], old = [0, 0, 0], fresh = [0, 0, 0], speed = [0, 0, 0];
  const wrong = [0, 0, 0], was = [0, 0, 0], is = [0, 0, 0]; // the same for angles
  let lastT = -Infinity, turns = 0, waiting = false;

  const far = (a, b) => Math.abs(b[1] - a[1]) + Math.abs(b[2] - a[2]) + Math.abs(b[3] - a[3]) > SNAP;
  const rate = (a, b, j) => (b[j] - a[j]) / (b[0] - a[0]); // per ms

  /** Position at time t on a curve through the samples; after the newest one it runs on with a fading speed. */
  function place(t, p, v) {
    const n = samples.length;
    let i = n - 1;
    while (i > 0 && samples[i - 1][0] > t) i--;
    const b = samples[i], a = samples[i - 1];
    if (!a || far(a, b) || t <= a[0]) {
      for (let j = 0; j < 3; j++) { p[j] = (a && t < b[0] && t <= a[0] ? a : b)[j + 1]; v[j] = 0; }
      return b;
    }
    if (t > b[0]) {
      const over = Math.min(t - b[0], MAX_EXTRAPOLATE), run = over - over * over / (2 * MAX_EXTRAPOLATE), left = 1 - over / MAX_EXTRAPOLATE;
      const stale = b[0] - a[0] > 400;
      for (let j = 0; j < 3; j++) {
        const m = stale ? 0 : rate(a, b, j + 1);
        // Falling does not go on below the last known height for long: the ground is not known here.
        p[j] = b[j + 1] + m * (j === 1 ? Math.min(run, 60) : run);
        v[j] = m * left * 1000;
      }
      return b;
    }
    const before = samples[i - 2], after = samples[i + 1], span = b[0] - a[0], k = (t - a[0]) / span, k2 = k * k, k3 = k2 * k;
    const useBefore = before && !far(before, a), useAfter = after && !far(b, after);
    for (let j = 1; j <= 3; j++) {
      const m = rate(a, b, j), ma = (useBefore ? slope(rate(before, a, j), m) : m) * span, mb = (useAfter ? slope(m, rate(b, after, j)) : m) * span;
      p[j - 1] = a[j] * (2 * k3 - 3 * k2 + 1) + ma * (k3 - 2 * k2 + k) + b[j] * (3 * k2 - 2 * k3) + mb * (k3 - k2);
      v[j - 1] = ((a[j] - b[j]) * (6 * k2 - 6 * k) + ma * (3 * k2 - 4 * k + 1) + mb * (3 * k2 - 2 * k)) / span * 1000;
    }
    return b;
  }

  /** Angles are linear between samples; a turn is continued for a short time only. */
  function turnAt(t, count, a) {
    let i = samples.length - 1;
    while (i > 0 && samples[i - 1][0] > t) i--;
    const q = samples[i], p = samples[Math.max(0, i - 1)], span = q[0] - p[0];
    const k = span > 0 ? clamp((t - p[0]) / span, 0, span > 400 ? 1 : 1.6) : 1;
    for (let j = 0; j < count; j++) a[j] = p[j + 4] + angleDiff(p[j + 4], q[j + 4]) * k;
  }

  return {
    samples,
    push(sample) {
      const last = samples[samples.length - 1];
      if (last && sample[0] <= last[0]) return;
      // The same place again in the middle of a run: the state of that player only missed the server's tick. Two in a row are a stop.
      const n = samples.length;
      if (!waiting && n > 1 && sample[1] === last[1] && sample[2] === last[2] && sample[3] === last[3] && sample[6] === last[6]
        && Math.hypot(rate(samples[n - 2], last, 1), rate(samples[n - 2], last, 3)) > RUNNING) { waiting = true; return; }
      waiting = false;
      // The new sample changes the curve where it is being drawn right now: the difference fades out instead of jumping.
      const live = last && samples.length > 1 && lastT > samples[samples.length - 2][0];
      if (live) { place(lastT, old, speed); turnAt(lastT, turns, was); }
      samples.push(sample);
      if (samples.length > KEEP) samples.shift();
      if (last && far(last, sample)) { error.fill(0); wrong.fill(0); return; }
      if (!live) return;
      place(lastT, fresh, speed);
      for (let j = 0; j < 3; j++) error[j] += old[j] - fresh[j];
      turnAt(lastT, turns, is);
      for (let j = 0; j < turns; j++) wrong[j] = angleDiff(0, wrong[j] + angleDiff(is[j], was[j]));
      if (Math.hypot(error[0], error[1], error[2]) > MAX_ERROR) error.fill(0);
    },
    clear() { samples.length = 0; error.fill(0); wrong.fill(0); lastT = -Infinity; waiting = false; },
    get last() { return samples[samples.length - 1]; },
    /**
     * Position (fields 1-3) and angles (from field 4, count of them) at time t. Writes out.p, out.a, out.v;
     * returns the sample that discrete fields should be read from, or null when there is no data.
     */
    sample(t, angles, out) {
      const n = samples.length;
      if (!n) return null;
      const dt = clamp((t - lastT) / 1000, 0, 0.1);
      lastT = t;
      const b = place(t, out.p, out.v), heal = Math.exp(-HEAL * dt);
      for (let j = 0; j < 3; j++) { error[j] *= heal; out.p[j] += error[j]; }

      turnAt(t, angles, out.a);
      for (let j = 0; j < angles; j++) { wrong[j] *= heal; out.a[j] += wrong[j]; }
      turns = angles;
      return b;
    },
  };
}

const WINDOW = 48;           // snapshots that decide about the delay, about 1.6 s
const MIN_DELAY = 60, MAX_DELAY = 320;
const COVER = 0.92;          // share of snapshots that must arrive in time; the rest is bridged by extrapolation
const MARGIN = 5;

/** Chooses how far in the past to render: just enough for the measured latency, its jitter and the snapshot rate. */
export function createDelay() {
  const late = new Float64Array(WINDOW), sorted = new Float64Array(WINDOW);
  let count = 0, at = 0, lastTs = 0, interval = 34, value = 90, goal = 90;
  return {
    get value() { return value; },
    /** behind = local estimate of the server time at arrival minus the snapshot's time in ms; ts = that time. */
    arrived(behind, ts) {
      const gap = ts - lastTs;
      lastTs = ts;
      if (gap > 5 && gap < 150) interval += (gap - interval) * 0.05;
      if (behind > 1000 || behind < -1000) return; // stalled tab or clock not settled
      late[at++ % WINDOW] = behind;
      count = Math.min(WINDOW, count + 1);
      sorted.set(late);
      const list = sorted.subarray(0, count).sort();
      const high = list[Math.min(count - 1, Math.floor(count * COVER))];
      // While waiting for the next snapshot the newest one gets one interval older.
      goal = clamp(high + interval + MARGIN, MIN_DELAY, MAX_DELAY);
    },
    update(dt) {
      // Time runs up to 12 % slower when more delay is needed and 4 % faster to win it back; neither is visible.
      const d = goal - value;
      value += d > 0 ? Math.min(d, dt * 120) : Math.max(d, -dt * 40);
      return value;
    },
  };
}
