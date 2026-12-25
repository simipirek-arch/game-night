// WebGL renderer with HDR post-processing, quality levels ('low'|'medium'|'high'|'ultra'|'auto'),
// GPU + frame-time auto-quality selection, dynamic resolution, and gameplay screen FX.
import * as THREE from 'three';
import { createPostPipeline } from '../render/post/index.js';

const LEVELS = {
  low:    { ratio: 1.0,  shadows: false },
  medium: { ratio: 1.15, shadows: true },
  high:   { ratio: 1.25, shadows: true },
  ultra:  { ratio: 1.5,  shadows: true },
};
const TIERS = ['low', 'medium', 'high', 'ultra'];
const MIN_SCALE = 0.6;
const WINDOW = 2;
const AUTO_WINDOW = 1.5;

let activeRenderer = null;
let activeGL = null;

/** Returns the active WebGLRenderer (used by mapView to bake the PMREM environment map). */
export const getActiveGL = () => activeGL;
/** Returns the active renderer wrapper (used by mapView to sync with 'auto' quality updates). */
export const getActiveRenderer = () => activeRenderer;

/** Estimates an initial quality tier from the GPU renderer string when quality === 'auto'. */
function detectGpuQuality(gl) {
  let name = '';
  try {
    const ctx = gl.getContext();
    const ext = ctx.getExtension('WEBGL_debug_renderer_info');
    name = (ext ? ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ctx.getParameter(ctx.RENDERER)) || '';
  } catch {
    name = '';
  }
  const s = String(name).toLowerCase();
  if (!s) return 'medium';
  if (/swiftshader|llvmpipe|software|microsoft basic|mesa offscreen|lavapipe/.test(s)) return 'low';
  if (/rtx\s*(30[89]0|40[789]0|50[789]0)|rx\s*(6[89]00|7[89]00|9070)|apple m[34]\s*(pro|max|ultra)/.test(s)) return 'high';
  if (/rtx|gtx\s*(10[678]0|1660|9[78]0)|rx\s*(5[67]00|6[6789]00|7[6789]00)|arc\s*a[57]|apple m[1234]/.test(s)) return 'high';
  if (/gtx|mx\s*[12345]50|rx\s*5[5678]0|iris|vega|radeon\(tm\)|adreno\s*[67]|mali-g7/.test(s)) return 'medium';
  if (/intel.*(uhd|hd)\s*graphics|adreno|mali|powervr/.test(s)) return 'low';
  return 'medium';
}

export function createRenderer(canvas) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.shadowMap.type = THREE.PCFShadowMap;
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.0;
  gl.outputColorSpace = THREE.SRGBColorSpace;

  const post = createPostPipeline(gl);
  const qualityListeners = new Set();

  let requestedQuality = 'high';
  let activeQuality = 'high';
  let level = LEVELS.high;
  let scale = 1, time = 0, calm = 0, patience = 2, raised = false;
  let autoState = 'locked'; // 'calibrating' | 'probeUp' | 'locked'
  let autoSteps = 0;
  const times = [];

  function applyTier(q, resetDyn = true) {
    const resolved = LEVELS[q] ? q : 'medium';
    const changed = resolved !== activeQuality;
    activeQuality = resolved;
    level = LEVELS[resolved];
    gl.shadowMap.enabled = level.shadows;
    post.setQuality(resolved);
    if (resetDyn) {
      scale = 1; calm = 0; patience = 2; raised = false; times.length = time = 0;
    }
    resize();
    if (changed) {
      for (const fn of qualityListeners) fn(activeQuality);
      r.onQualityChange?.(activeQuality);
    }
  }

  const r = {
    gl,
    fps: 60,
    get pixelRatio() { return gl.getPixelRatio(); },
    get quality() { return activeQuality; },
    get requestedQuality() { return requestedQuality; },
    onResize: null,
    onQualityChange: null,

    addQualityListener(fn) { qualityListeners.add(fn); return () => qualityListeners.delete(fn); },

    setQuality(q) {
      requestedQuality = q === 'auto' ? 'auto' : (LEVELS[q] ? q : 'medium');
      if (requestedQuality === 'auto') {
        autoState = 'calibrating';
        autoSteps = 0;
        applyTier(detectGpuQuality(gl), true);
      } else {
        autoState = 'locked';
        applyTier(requestedQuality, true);
      }
    },

    /** Drives merged final-pass screen effects (each field 0..1). */
    setFx(fx) {
      post.setFx(fx);
    },

    /** Precompiles all post-processing shader programs during loading. */
    precompile() {
      post.precompile();
    },

    /** Renders the scene using the active quality level's post-processing pipeline. */
    render(scene, camera, dt = 0) {
      post.render(scene, camera, dt);
    },

    /**
     * Call once per frame. Handles initial 'auto' quality calibration over the first measured frames,
     * then lowers dynamic resolution below 55 fps and raises it back after calm windows.
     */
    measure(dt) {
      if (dt > 0.5 || dt <= 0) { times.length = time = 0; return; } // returning from a background tab
      times.push(dt);
      time += dt;
      const win = autoState !== 'locked' ? AUTO_WINDOW : WINDOW;
      if (time < win) return;

      r.fps = times.length / time;
      times.sort((a, b) => a - b);
      const typical = 1 / times[times.length >> 1];
      times.length = time = 0;

      // Auto-quality calibration over the first 1-2 windows
      if (autoState !== 'locked') {
        const idx = TIERS.indexOf(activeQuality);
        if (autoState === 'probeUp') {
          if (typical < 55 && idx > 0) applyTier(TIERS[idx - 1], true);
          autoState = 'locked';
          return;
        }
        if (typical < 50 && idx > 0) {
          applyTier(TIERS[idx - 1], true);
          if (++autoSteps >= 2) autoState = 'locked';
          return;
        }
        if (typical > 95 && activeQuality === 'medium') {
          autoState = 'probeUp';
          applyTier('high', true);
          return;
        }
        autoState = 'locked';
        return;
      }

      // Dynamic resolution scaling (keeps HTML HUD sharp at native resolution)
      if (typical < 55) {
        if (raised) patience = Math.min(64, patience * 2);
        calm = 0; raised = false;
        applyScale(scale * (typical < 35 ? 0.8 : 0.9));
      } else {
        raised = false;
        if (scale < 1 && ++calm >= patience) {
          calm = 0; raised = true;
          applyScale(scale * 1.12);
        }
      }
    },

    dispose() {
      window.removeEventListener('resize', resize);
      qualityListeners.clear();
      post.dispose();
      gl.dispose();
      if (activeRenderer === r) activeRenderer = null;
      if (activeGL === gl) activeGL = null;
    },
  };

  function applyScale(next) {
    const lowest = MIN_SCALE / baseRatio();
    next = Math.min(1, Math.max(Math.min(1, lowest), next));
    if (Math.abs(next - scale) < 0.01) return;
    scale = next;
    resize();
  }

  const baseRatio = () => Math.min(window.devicePixelRatio || 1, level.ratio);

  function resize() {
    if (!window.innerWidth || !window.innerHeight) return; // minimised
    const pr = baseRatio() * scale;
    gl.setPixelRatio(pr);
    gl.setSize(window.innerWidth, window.innerHeight, false);
    post.setSize(Math.round(window.innerWidth * pr), Math.round(window.innerHeight * pr));
    r.onResize?.(window.innerWidth / window.innerHeight);
  }

  window.addEventListener('resize', resize);
  activeRenderer = r;
  activeGL = gl;
  resize();
  return r;
}
