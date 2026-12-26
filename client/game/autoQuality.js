// Decides from the GPU's name and the real frame times how much the picture may cost. No three.js and no DOM in here,
// so that test/quality.test.js can feed it with simulated frames.

/** Steps from the best picture to the cheapest one: [quality level, share of the full resolution]. */
export const LADDER = [
  ['high', 1], ['high', 0.9], ['high', 0.8], ['high', 0.7],
  ['medium', 0.85], ['medium', 0.75], ['medium', 0.65],
  ['low', 0.8], ['low', 0.67], ['low', 0.55],
];
/** A level the player has chosen stays, only its resolution moves. */
export const fixedLadder = (tier) => [1, 0.9, 0.8, 0.7, 0.6].map((share) => [tier, share]);

const TARGET = 57;        // frames per second that count as 60
const WINDOW = 1;         // seconds per measurement
const SETTLE = 1.2;       // seconds without measuring after a change: new buffers, new shadow map
const HITCH = 0.05, HITCHES = 3; // so many single long frames per window are a hitch (shader, garbage), not a slow GPU
const PROOF = 20;         // good seconds of play before the picture may get better
const GAIN = 1.04;        // a step down that brings less than this did not help

/** {kind: 'software' | 'integrated' | 'discrete' | 'unknown', name, start (index into LADDER)} from the name WebGL reports. */
export function describeGpu(raw) {
  const s = String(raw ?? '').toLowerCase();
  // "ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00003EA0) Direct3D11 vs_5_0 ps_5_0, D3D11)" -> "Intel UHD Graphics 620"
  const name = String(raw ?? '').replace(/^ANGLE \([^,]*, (?:ANGLE [^:]*: )?/, '').replace(/\s*(\(0x[0-9a-f]+\)|Direct3D|OpenGL|, D3D|, or similar|\/PCIe|Metal).*$/i, '')
    .replace(/\((R|TM)\)/gi, '').replace(/\s+/g, ' ').trim();
  const is = (kind, tier) => ({ kind, name, start: LADDER.findIndex(([t]) => t === tier) });
  if (!s) return is('unknown', 'medium');
  if (/swiftshader|llvmpipe|lavapipe|softpipe|software|basic render|mesa offscreen/.test(s)) return { kind: 'software', name, start: LADDER.length - 1 };
  if (/nvidia|geforce|quadro/.test(s)) {
    if (/rtx|gtx\s*(1660|1650 ti|10[678]0|9[78]0)|titan/.test(s)) return is('discrete', 'high');
    return is('discrete', 'medium'); // GTX 1050, 1650, MX
  }
  if (/\barc\b.*\b[ab]\d{3}/.test(s)) return is('discrete', 'high');
  if (/intel/.test(s)) return is('integrated', 'low');
  if (/radeon|amd|\bati\b/.test(s)) {
    if (/\brx\s*(vega\s*)?(5[67]00|6[6-9]\d\d|7[6-9]\d\d|9\d\d\d|56|64)/.test(s)) return is('discrete', 'high');
    if (/\brx\s*\d{3,4}|radeon pro|firepro/.test(s) && !/vega\s*\d+ graphics/.test(s)) return is('discrete', 'medium');
    return is('integrated', /[678]\d0m/.test(s) ? 'medium' : 'low');
  }
  if (/apple/.test(s)) return is('unknown', 'high');
  if (/adreno|mali|powervr/.test(s)) return is('integrated', 'low');
  return is('unknown', 'medium');
}

/**
 * feed(dt, pause) once per drawn frame; pause = nobody is hunting (preparation, end of a round). It returns null or
 * {tier, share} when the picture has to change. Down as soon as the frames are too slow, resolution first; up only when
 * a pause begins, one step after PROOF good seconds, and a step that failed is left alone for longer and longer.
 */
export function createQualityControl(ladder, start = 0) {
  let at = Math.min(ladder.length - 1, Math.max(0, start)), hold = 3, target = TARGET;
  let frames = [], span = 0, bad = 0, proof = 0, slowest = Infinity, paused = true, breaks = 0;
  let trial = 0;                        // good seconds that a step up still has to prove itself
  let before = null, useless = 0, origin = 0; // the last step down: did it help?
  const wait = new Map();               // step -> {until (number of breaks), size}
  const out = () => ({ tier: ladder[at][0], share: ladder[at][1] });

  function move(to) {
    at = to; hold = SETTLE; bad = 0; proof = 0; slowest = Infinity; frames = []; span = 0;
    return out();
  }

  function down(fps) {
    if (trial > 0) {
      const w = wait.get(at) ?? { size: 1 };
      wait.set(at, { until: breaks + 1 + w.size, size: w.size * 2 });
      trial = 0;
    }
    if (before) {
      useless = fps < before.fps * GAIN ? useless + 1 : 0;
      if (!useless) origin = at;
      if (useless >= 2) {
        // Fewer pixels do not help: the processor or a limit (battery saving, a 50 Hz screen) holds the frames back.
        const next = ladder.findIndex(([t], i) => i > at && t !== ladder[at][0]);
        if (next < 0 || useless >= 3) { // not even a cheaper level helps: back to the picture from before and live with it
          target = fps * 0.93; before = null; useless = 0;
          return move(origin);
        }
        before = { fps };
        return move(next);
      }
    } else { origin = at; useless = 0; }
    if (at === ladder.length - 1) { before = null; return null; }
    before = { fps };
    return move(Math.min(ladder.length - 1, at + (fps < target * 0.5 ? 3 : fps < target * 0.75 ? 2 : 1)));
  }

  function up() {
    let to = at;
    const free = (i) => i >= 0 && !(wait.get(i)?.until > breaks);
    if (at > 0 && proof >= PROOF && free(at - 1)) to = slowest > 85 && at > 1 && free(at - 2) ? at - 2 : at - 1;
    if (to === at) return null;
    trial = PROOF; before = null;
    return move(to);
  }

  return {
    get state() { return { ...out(), at, target, fps: this.fps }; },
    fps: 60,
    /** At the end of the ladder and still not smooth: 'weak' for the hint, else ''. */
    get trouble() { return bad >= 5 && (at === ladder.length - 1 || target < 45) ? 'weak' : ''; },
    /** Do not judge the next seconds: loading, shaders, a tab that comes back. */
    hold(seconds) { hold = Math.max(hold, seconds); frames = []; span = 0; },
    feed(dt, pause = false) {
      if (pause !== paused) {
        paused = pause;
        if (pause) {
          breaks++;
          const better = up();
          if (better) return better;
        }
        proof = 0; slowest = Infinity;
      }
      if (!(dt > 0) || dt > 0.5) { frames = []; span = 0; hold = Math.max(hold, 0.5); return null; }
      if (hold > 0) { hold -= dt; return null; }
      frames.push(dt);
      span += dt;
      if (span < WINDOW) return null;

      frames.sort((a, b) => a - b);
      const limit = Math.max(HITCH, frames[frames.length >> 1] * 2.5);
      let n = frames.length, time = span;
      for (let i = 0; i < HITCHES && n > 4 && frames[n - 1] > limit; i++) time -= frames[--n];
      const fps = this.fps = n / time;
      frames = []; span = 0;

      if (target < TARGET && fps > target * 1.2) target = Math.min(TARGET, fps * 0.93); // the limit is gone (charger plugged in)
      if (fps < target) {
        bad++; proof = 0;
        if (bad >= (fps < target * 0.6 ? 1 : fps < target * 0.85 ? 2 : 3)) return down(fps);
        return null;
      }
      bad = 0; before = null;
      if (trial > 0) trial -= WINDOW;
      if (!paused) { proof += WINDOW; slowest = Math.min(slowest, fps); }
      return null;
    },
  };
}

/**
 * Every how many frames of the screen one is drawn, so that at most about `limit` frames per second remain (0 = 165).
 * Whole frames only: 144 Hz with a limit of 60 gives an even 72, not a mix of 48 and 72.
 */
export function frameSkip(refresh, limit = 0) {
  return Math.max(1, limit ? Math.floor(refresh / limit + 0.1) : Math.ceil(refresh / 170));
}

/** Give it the time stamp of every animation frame (ms), it returns the frames per second the screen asks for. */
export function createRefresh() {
  let last = 0, refresh = 60, list = [];
  return (now) => {
    const ms = now - last;
    last = now;
    if (ms > 1 && ms < 100) list.push(ms);
    if (list.length >= 120) {
      list.sort((a, b) => a - b);
      refresh = 1000 / list[40]; // some frames are late, hardly any early
      list = [];
    }
    return refresh;
  };
}
