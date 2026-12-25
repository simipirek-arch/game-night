// Interpolation of snapshot samples. A sample is any array whose first field is the server time.
import { angleDiff, lerp } from './math.js';

const KEEP = 24;
const MAX_EXTRAPOLATE = 150; // ms
const MAX_LATE = 265;        // ms; the largest delay is not exceeded anyway
const SNAP = 6;              // metres between samples that count as a teleport

export function createHistory() {
  const samples = [];
  return {
    samples,
    push(sample) {
      if (samples.length && sample[0] <= samples[samples.length - 1][0]) return;
      samples.push(sample);
      if (samples.length > KEEP) samples.shift();
    },
    clear() { samples.length = 0; },
    get last() { return samples[samples.length - 1]; },
    /**
     * Position (fields 1-3) and angles (from field 4, count of them) at time t. Writes out.p, out.a, out.v;
     * returns the sample that discrete fields should be read from, or null when there is no data.
     */
    sample(t, angles, out) {
      const n = samples.length;
      if (!n) return null;
      let i = n - 1;
      while (i > 0 && samples[i - 1][0] > t) i--;
      let a = samples[Math.max(0, i - 1)], b = samples[i];
      if (t > b[0] && n > 1) { a = samples[n - 2]; b = samples[n - 1]; } // extrapolate from the last two
      const span = b[0] - a[0];
      let k = span > 0 ? (Math.min(t, b[0] + MAX_EXTRAPOLATE) - a[0]) / span : 1;
      const jump = Math.abs(b[1] - a[1]) + Math.abs(b[2] - a[2]) + Math.abs(b[3] - a[3]) > SNAP;
      if (span <= 0 || jump || span > 400 && k > 1) k = Math.min(1, Math.max(0, k));
      const still = span <= 0 || jump || t > b[0] + MAX_EXTRAPOLATE;
      for (let j = 0; j < 3; j++) {
        out.p[j] = jump ? b[j + 1] : lerp(a[j + 1], b[j + 1], k);
        out.v[j] = still ? 0 : (b[j + 1] - a[j + 1]) / span * 1000;
      }
      const ka = Math.min(k, 1.5);
      for (let j = 0; j < angles; j++) out.a[j] = a[j + 4] + angleDiff(a[j + 4], b[j + 4]) * ka;
      return b;
    },
  };
}

/** Chooses how far in the past to render: 100 ms, more when snapshots arrive late or unevenly. */
export function createDelay() {
  let worst = 0, value = 100;
  return {
    get value() { return value; },
    /** late = local estimate of server time at arrival minus the snapshot's time, in ms. */
    arrived(late) {
      if (late > 1000 || late < -1000) return; // stalled tab or clock not settled
      worst = Math.min(MAX_LATE, Math.max(late, worst - 1.2)); // forgets a spike of 100 ms in about 4 s, the worst one in 10 s
    },
    update(dt) {
      const goal = Math.min(320, Math.max(100, worst + 55));
      // Time may run at most 10 % faster or slower, which is not visible.
      const step = dt * 1000 * 0.1;
      value += Math.min(step, Math.max(-step, goal - value));
      return value;
    },
  };
}
