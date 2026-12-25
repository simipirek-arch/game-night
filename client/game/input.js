// Keyboard and mouse state, pointer lock. Edge-triggered presses are queued until the game reads them.
const GAME_KEYS = new Set(['Tab', 'Space', 'Slash', 'Quote', 'AltLeft']);
const LOOK = 0.0022; // radians per mouse count at sensitivity 1
const MAX_JUMP = 400; // larger movements are browser glitches after a lock change

export function createInput(canvas, { isTyping, wantsLock, onLockLost, autotest }) {
  const down = new Set(), pressed = new Set();
  const input = {
    lookX: 0, lookY: 0, wheel: 0, locked: false, autotest,
    held: (code) => down.has(code),
    /** True once per press. */
    take: (code) => pressed.delete(code),
    clearPresses() { pressed.clear(); input.lookX = input.lookY = input.wheel = 0; },
    releaseAll() { down.clear(); input.clearPresses(); },
    active: () => input.locked || autotest,
    /** Browsers refuse a new lock for about a second after Esc, so a refusal is retried once. */
    lock(retry = true) {
      if (autotest || input.locked) return;
      clearTimeout(retryTimer);
      const failed = () => { if (retry) retryTimer = setTimeout(() => { if (wantsLock()) input.lock(false); }, 1100); };
      try {
        // Raw input avoids the acceleration of the system pointer; some systems do not support it.
        const p = canvas.requestPointerLock({ unadjustedMovement: true });
        p?.catch?.((e) => { if (e.name === 'NotSupportedError') canvas.requestPointerLock()?.catch?.(failed); else failed(); });
      } catch { failed(); }
    },
    unlock() {
      clearTimeout(retryTimer);
      if (!input.locked) return;
      expected = true;
      document.exitPointerLock();
    },
  };
  let expected = false, retryTimer = 0;

  window.addEventListener('keydown', (e) => {
    if (isTyping()) return;
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    down.add(e.code); pressed.add(e.code);
  });
  window.addEventListener('keyup', (e) => down.delete(e.code));
  window.addEventListener('blur', () => input.releaseAll());
  window.addEventListener('mousedown', (e) => {
    if (!input.active()) return;
    down.add(`Mouse${e.button}`); pressed.add(`Mouse${e.button}`);
  });
  window.addEventListener('mouseup', (e) => down.delete(`Mouse${e.button}`));
  window.addEventListener('mousemove', (e) => {
    if (!input.active()) return;
    if (Math.abs(e.movementX) > MAX_JUMP || Math.abs(e.movementY) > MAX_JUMP) return;
    input.lookX += e.movementX * LOOK; input.lookY += e.movementY * LOOK;
  });
  window.addEventListener('wheel', (e) => { if (input.active()) input.wheel += Math.sign(e.deltaY); }, { passive: true });
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('pointerlockchange', () => {
    input.locked = document.pointerLockElement === canvas;
    if (input.locked) { expected = false; input.clearPresses(); return; }
    input.releaseAll();
    if (!expected) onLockLost();
    expected = false;
  });
  return input;
}
