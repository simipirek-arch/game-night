// Keeps the graphics card from falling behind. On a fast screen (144 Hz) the browser asks for more pictures than the card
// can draw; they pile up and Chrome then stops the page for 250-400 ms. So a picture is left out while two are still
// waiting for the card. Only the drawing: the game itself goes on. No three.js and no DOM, see test/framepacing.test.js.

const IN_FLIGHT = 2;     // pictures the card may still be working on
const STUCK_MS = 250;    // after so long without a picture one is drawn whatever the card says

/** ctx = the WebGL2 context, now = a clock in ms. */
export function createFramePacing(ctx, now = () => performance.now()) {
  const fences = new Array(IN_FLIGHT).fill(null); // oldest first
  let count = 0, drawnAt = -Infinity;
  let owed = 0;               // seconds since the last drawn picture
  let lap = 0, took = 0;      // the same for the measurement: still running, and of the last drawn picture

  function dropOldest() {
    ctx.deleteSync(fences[0]);
    for (let i = 1; i < count; i++) fences[i - 1] = fences[i];
    fences[--count] = null;
  }
  function drop() { while (count) dropOldest(); }

  return {
    /** May this picture be drawn? Then the seconds since the last drawn one, else -1. must = draw in any case. */
    begin(dt, must = false) {
      owed += dt;
      // They finish in order. An error or a lost context counts as finished, or nothing would ever be drawn again.
      while (count && ctx.clientWaitSync(fences[0], 0, 0) !== ctx.TIMEOUT_EXPIRED) dropOldest();
      if (count >= IN_FLIGHT && !must) {
        if (now() - drawnAt < STUCK_MS) return -1;
        drop();
      }
      const sum = owed;
      owed = 0;
      return sum;
    },
    /** The picture has been handed over. */
    end() {
      drawnAt = now();
      took = lap; lap = 0;
      if (count >= IN_FLIGHT) dropOldest(); // drawn because it had to be: the newest ones say enough
      const fence = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (fence) fences[count++] = fence;
      ctx.flush(); // or the card may never hear of the fence
    },
    /** Once per animation frame, before the drawing. Seconds the last drawn picture took, each only once, else 0. */
    measure(dt) {
      const done = took;
      took = 0; lap += dt;
      return done;
    },
    /** Nothing before this counts any more. */
    reset() { drop(); owed = lap = took = 0; },
  };
}
