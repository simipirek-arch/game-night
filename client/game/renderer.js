// WebGL renderer with quality levels and dynamic resolution.
import * as THREE from 'three';

const LEVELS = {
  low:    { ratio: 1,    shadows: false },
  medium: { ratio: 1.25, shadows: true },
  high:   { ratio: 1.5,  shadows: true },
};
const MIN_SCALE = 0.6, WINDOW = 2;

export function createRenderer(canvas) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.shadowMap.type = THREE.PCFShadowMap;
  let level = LEVELS.high, scale = 1, time = 0, calm = 0, patience = 2, raised = false;
  const times = [];

  const r = {
    gl, fps: 60,
    get pixelRatio() { return gl.getPixelRatio(); },
    setQuality(q) {
      level = LEVELS[q] ?? LEVELS.medium;
      gl.shadowMap.enabled = level.shadows;
      scale = 1; calm = 0; patience = 2; raised = false; times.length = time = 0;
      resize();
    },
    /**
     * Call once per frame. Lowers the resolution below 55 fps and tries a higher one after some calm time.
     * The median frame decides, so a single hitch costs nothing. With vertical sync the spare power is unknown:
     * a rise that turns out too slow is taken back and the next try waits twice as long.
     */
    measure(dt) {
      if (dt > 0.5) { times.length = time = 0; return; } // returning from a background tab
      times.push(dt); time += dt;
      if (time < WINDOW) return;
      r.fps = times.length / time;
      const typical = 1 / times.sort((a, b) => a - b)[times.length >> 1];
      times.length = time = 0;
      if (typical < 55) {
        if (raised) patience = Math.min(64, patience * 2);
        calm = 0; raised = false;
        apply(scale * (typical < 35 ? 0.8 : 0.9));
      } else {
        raised = false;
        if (scale < 1 && ++calm >= patience) { calm = 0; raised = true; apply(scale * 1.12); }
      }
    },
  };
  function apply(next) {
    const lowest = MIN_SCALE / baseRatio();
    next = Math.min(1, Math.max(Math.min(1, lowest), next));
    if (Math.abs(next - scale) < 0.01) return;
    scale = next;
    resize();
  }
  const baseRatio = () => Math.min(window.devicePixelRatio || 1, level.ratio);
  function resize() {
    if (!window.innerWidth || !window.innerHeight) return; // minimised
    gl.setPixelRatio(baseRatio() * scale);
    gl.setSize(window.innerWidth, window.innerHeight, false);
    r.onResize?.(window.innerWidth / window.innerHeight);
  }
  window.addEventListener('resize', resize);
  return r;
}
