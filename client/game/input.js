// Keyboard and mouse state, pointer lock. Edge-triggered presses are queued until the game reads them.
const GAME_KEYS = new Set(['Tab', 'Space', 'Slash', 'Quote', 'AltLeft']);
const LOOK = 0.0022; // radians per mouse count at sensitivity 1
const MAX_JUMP = 800;       // with the system's pointer larger movements are glitches of the browser
const MAX_JUMP_RAW = 5000;  // raw counts: a quick flick with a mouse of 1600 or 3200 dpi easily exceeds 800 in one frame
const FRESH_MS = 80;        // movements right after a lock may still belong to the free pointer
const BROWSER_KEYS = new Set(['Escape', 'F5', 'F11', 'F12']); // the rest, such as Ctrl+S, Ctrl+F, F7 or Alt+left, must not disturb the game
const BUTTONS = ['Mouse0', 'Mouse1', 'Mouse2'], BUTTON_BITS = [1, 4, 2];
const RELOCK_MS = 1400; // browsers refuse a new lock for about 1.3 s after Esc

export function createInput(canvas, { isTyping, wantsLock, onLockLost, autotest }) {
  const down = new Set(), pressed = new Set();
  const input = {
    lookX: 0, lookY: 0, wheel: 0, locked: false, lostAt: -1e9, autotest, raw: false,
    held: (code) => down.has(code),
    /** True once per press. */
    take: (code) => pressed.delete(code),
    clearPresses() { pressed.clear(); input.lookX = input.lookY = input.wheel = 0; },
    releaseAll() { down.clear(); input.clearPresses(); },
    active: () => input.locked || autotest,
    /** Browsers refuse a new lock shortly after Esc, so a refusal is retried once. After that a click is needed. */
    lock(retry = true) {
      if (autotest || input.locked) return;
      clearTimeout(retryTimer);
      const failed = () => { if (retry) retryTimer = setTimeout(() => { if (wantsLock()) input.lock(false); }, RELOCK_MS); };
      const system = () => { // for systems without raw input
        const q = canvas.requestPointerLock();
        if (q?.then) q.then(() => { input.raw = false; }, failed); else input.raw = false;
      };
      try {
        // Raw input avoids the acceleration of the system pointer; some systems do not support it.
        const p = canvas.requestPointerLock({ unadjustedMovement: true });
        p?.then?.(() => { input.raw = true; }, (e) => { if (e.name === 'NotSupportedError') try { system(); } catch { failed(); } else failed(); });
      } catch { failed(); }
    },
    unlock() {
      clearTimeout(retryTimer);
      if (!input.locked) return;
      expected = true;
      document.exitPointerLock();
    },
  };
  let expected = false, retryTimer = 0, lockedAt = -1e9;

  /**
   * Releases what is no longer held although its keyup never arrived (system shortcuts, two Shift keys at once,
   * a button let go outside the window). Scripted events carry no such state.
   */
  function sync(e) {
    if (!e.isTrusted) return;
    if (e.buttons !== undefined) for (let i = 0; i < 3; i++) if (!(e.buttons & BUTTON_BITS[i])) down.delete(BUTTONS[i]);
    if (!e.getModifierState('Shift')) { down.delete('ShiftLeft'); down.delete('ShiftRight'); }
  }

  window.addEventListener('keydown', (e) => {
    sync(e);
    if (isTyping()) return;
    if (GAME_KEYS.has(e.code) || !BROWSER_KEYS.has(e.code) && input.active() && wantsLock()) e.preventDefault();
    if (e.repeat) return;
    down.add(e.code); pressed.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    down.delete(e.code);
    sync(e);
    if (e.code.startsWith('Meta')) down.clear(); // while Meta is held some systems report no keyup at all
  });
  window.addEventListener('blur', () => input.releaseAll());
  document.addEventListener('visibilitychange', () => { if (document.hidden) input.releaseAll(); });
  // Side buttons must not go back in the browser history and leave the match.
  for (const type of ['mousedown', 'mouseup', 'auxclick']) window.addEventListener(type, (e) => { if (e.button > 2) e.preventDefault(); });
  window.addEventListener('mousedown', (e) => {
    if (!input.active()) return;
    down.add(`Mouse${e.button}`); pressed.add(`Mouse${e.button}`);
  });
  window.addEventListener('mouseup', (e) => { down.delete(`Mouse${e.button}`); sync(e); });
  window.addEventListener('mousemove', (e) => {
    sync(e);
    if (!input.active()) return;
    const most = input.raw ? MAX_JUMP_RAW : MAX_JUMP;
    if (Math.abs(e.movementX) > most || Math.abs(e.movementY) > most || e.isTrusted && performance.now() - lockedAt < FRESH_MS) return;
    input.lookX += e.movementX * LOOK; input.lookY += e.movementY * LOOK;
  });
  window.addEventListener('wheel', (e) => { if (input.active()) input.wheel += Math.sign(e.deltaY); }, { passive: true });
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('pointerlockchange', () => {
    input.locked = document.pointerLockElement === canvas;
    if (input.locked) {
      expected = false; lockedAt = performance.now(); input.clearPresses();
      if (!wantsLock()) input.unlock(); // a menu opened while the request was on its way
      return;
    }
    input.lostAt = performance.now();
    input.releaseAll();
    if (!expected) onLockLost();
    expected = false;
  });
  return input;
}
