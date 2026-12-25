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
  let level = LEVELS.high, scale = 1, frames = 0, time = 0, calm = 0;

  const r = {
    gl, fps: 60,
    get pixelRatio() { return gl.getPixelRatio(); },
    setQuality(q) {
      level = LEVELS[q] ?? LEVELS.medium;
      gl.shadowMap.enabled = level.shadows;
      scale = 1;
      resize();
    },
    /** Call once per frame. Lowers the resolution below 55 fps, raises it slowly above 100 fps. */
    measure(dt) {
      if (dt > 0.5) { frames = time = 0; return; } // returning from a background tab
      frames++; time += dt;
      if (time < WINDOW) return;
      r.fps = frames / time;
      frames = time = 0;
      if (r.fps < 55) { calm = 0; apply(scale * (r.fps < 35 ? 0.8 : 0.9)); }
      else if (r.fps > 100 && scale < 1) { if (++calm >= 2) { calm = 0; apply(scale * 1.08); } }
      else calm = 0;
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
    gl.setPixelRatio(baseRatio() * scale);
    gl.setSize(window.innerWidth, window.innerHeight, false);
    r.onResize?.(window.innerWidth / window.innerHeight);
  }
  window.addEventListener('resize', resize);
  return r;
}
