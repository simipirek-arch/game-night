// Sends the own state just before the server's next tick: it waits less there and its age stays the same from tick to tick.

/** interval in ms. */
export function createPace(net, interval) {
  let tick = 0, heard = -1e9, last = 0, slot = 0, frame = 16;
  return {
    /** A snapshot was made at server time ts. */
    snapshot(ts) { tick = ts; heard = performance.now(); },
    /** Call once per frame; true when it is time to send. */
    due(dt) {
      const now = performance.now(), since = now - last;
      frame += (Math.min(dt * 1000, 40) - frame) * 0.05;
      if (now - heard > 500) return since >= interval - 4;
      // Which tick a message sent now would just reach.
      const next = Math.floor((net.now() + net.ping / 2 + 5 + Math.min(frame, 20) - tick) / interval) + tick / interval;
      if (since < interval * 0.55 || Math.abs(next - slot) < 0.5 && since < interval * 1.5) return false;
      slot = next;
      return true;
    },
    sent() { last = performance.now(); },
  };
}
