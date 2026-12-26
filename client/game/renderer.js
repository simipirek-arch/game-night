// WebGL renderer with HDR post-processing, quality levels ('low'|'medium'|'high'|'ultra'|'auto'),
// automatic quality and dynamic resolution (autoQuality.js decides, this file carries it out), and gameplay screen FX.
import * as THREE from 'three';
import { createPostPipeline } from '../render/post/index.js';
import { createFramePacing } from './framePacing.js';
import { LADDER, createQualityControl, describeGpu, fixedLadder } from './autoQuality.js';

const LEVELS = {
  low:    { ratio: 1.0,  shadows: false },
  medium: { ratio: 1.15, shadows: true },
  high:   { ratio: 1.25, shadows: true },
  ultra:  { ratio: 1.5,  shadows: true },
};
const SAVED = 'bgn.auto';       // where the automatic quality ended last time, with the name of the GPU
const READY_MS = 8000;          // a new level waits so long for its shaders

let activeRenderer = null;
let activeGL = null;

/** Returns the active WebGLRenderer (used by mapView to bake the PMREM environment map). */
export const getActiveGL = () => activeGL;
/** Returns the active renderer wrapper (used by mapView to sync with 'auto' quality updates). */
export const getActiveRenderer = () => activeRenderer;

/** What WebGL says about the graphics card, see describeGpu(). */
function readGpu(gl) {
  try {
    const ctx = gl.getContext(), ext = ctx.getExtension('WEBGL_debug_renderer_info');
    return describeGpu(ctx.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : ctx.RENDERER));
  } catch {
    return describeGpu('');
  }
}

export function createRenderer(canvas) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.shadowMap.type = THREE.PCFShadowMap;
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.0;
  gl.outputColorSpace = THREE.SRGBColorSpace;

  const post = createPostPipeline(gl);
  const qualityListeners = new Set();
  const pacing = createFramePacing(gl.getContext());
  let blank = true; // a new size empties the canvas: the next picture must not be left out

  const gpu = readGpu(gl);

  let requestedQuality = 'high', activeQuality = 'high', level = LEVELS.high, scale = 1;
  let control = createQualityControl(fixedLadder('high')), coming = null;

  function applyTier(q, share = 1) {
    const changed = q !== activeQuality;
    activeQuality = q;
    level = LEVELS[q];
    scale = share;
    gl.shadowMap.enabled = level.shadows;
    post.setQuality(q);
    resize();
    if (changed) {
      for (const fn of qualityListeners) fn(activeQuality);
      r.onQualityChange?.(activeQuality);
    }
  }

  /** Does the picture of this level go through the post-processing? Its shaders differ from those that draw to the screen. */
  const drawsDirect = (q) => q === 'low';

  /** Another level in the middle of the game: its shaders are compiled beside the running picture before it is shown. */
  function changeTo({ tier, share }) {
    if (tier === activeQuality) { scale = share; resize(); return; }
    const mine = coming = { tier }, last = drawn;
    const show = () => { if (coming === mine) { coming = null; control.hold(1.5); applyTier(tier, share); } };
    if (!last || drawsDirect(tier) === drawsDirect(activeQuality) && LEVELS[tier].shadows === level.shadows) { show(); return; }
    Promise.race([compileFor(tier, last.scene, last.camera, () => coming !== mine), new Promise((resolve) => setTimeout(resolve, READY_MS))])
      .catch((e) => console.warn('shaders:', e.message)).then(show);
  }

  let drawn = null; // {scene, camera} of the last frame
  const warmTarget = post.createWarmTarget();

  /** compile() for one level: the shaders depend on the target and on whether there are shadows. */
  function compileWith(tier, objects, camera, scene) {
    const target = gl.getRenderTarget(), shadows = gl.shadowMap.enabled, sun = scene.userData.sunLight, cast = sun?.castShadow;
    gl.setRenderTarget(drawsDirect(tier) ? null : warmTarget);
    gl.shadowMap.enabled = LEVELS[tier].shadows;
    if (sun) sun.castShadow = LEVELS[tier].shadows;
    try { return gl.compile(objects, camera, scene); } finally {
      gl.setRenderTarget(target); gl.shadowMap.enabled = shadows;
      if (sun) sun.castShadow = cast;
    }
  }

  /** A few materials per frame, so that nobody notices; then waits until the driver has finished. */
  async function compileFor(tier, scene, camera, stale) {
    const seen = new Set(), list = [], nextFrame = () => new Promise((resolve) => setTimeout(resolve, 16));
    scene.traverse((o) => {
      if (!o.material || !(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
      const key = [o.material].flat().map((m) => m.uuid).join() + (o.isSkinnedMesh ? 's' : o.isInstancedMesh ? 'i' : '');
      if (!seen.has(key)) { seen.add(key); list.push(o); }
    });
    for (let i = 0; i < list.length && !stale(); i++) {
      const o = list[i];
      compileWith(tier, { traverse: (fn) => fn(o), traverseVisible() {} }, camera, scene);
      if (i % 2) await nextFrame();
    }
    if (!gl.extensions.has('KHR_parallel_shader_compile')) return;
    while (!stale() && gl.info.programs.some((p) => !p.isReady())) await nextFrame();
  }

  function remember() {
    if (requestedQuality !== 'auto') return;
    try { localStorage.setItem(SAVED, JSON.stringify({ gpu: gpu.name, at: control.state.at })); } catch { /* storage may be blocked */ }
  }
  function recall() {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVED));
      if (saved?.gpu === gpu.name && LADDER[saved.at]) return saved.at;
    } catch { /* no or broken entry */ }
    return gpu.start;
  }

  const r = {
    gl, gpu,
    get fps() { return control.fps; },
    /** 'weak' when even the cheapest picture is not smooth. */
    get trouble() { return control.trouble; },
    get auto() { return control.state; },
    get pixelRatio() { return gl.getPixelRatio(); },
    get quality() { return activeQuality; },
    get requestedQuality() { return requestedQuality; },
    onResize: null,
    onQualityChange: null,

    addQualityListener(fn) { qualityListeners.add(fn); return () => qualityListeners.delete(fn); },

    setQuality(q) {
      requestedQuality = q === 'auto' ? 'auto' : (LEVELS[q] ? q : 'medium');
      coming = null;
      control = requestedQuality === 'auto' ? createQualityControl(LADDER, recall()) : createQualityControl(fixedLadder(requestedQuality));
      const next = control.state;
      if (drawn) changeTo(next); else applyTier(next.tier, next.share);
    },

    /** During loading: everything drawn or compiled until the returned function is called gets the shaders of the current level. */
    beginWarm() {
      const target = gl.getRenderTarget();
      gl.setRenderTarget(drawsDirect(activeQuality) ? null : warmTarget);
      return () => gl.setRenderTarget(target);
    },

    /** Drives merged final-pass screen effects (each field 0..1). */
    setFx(fx) {
      post.setFx(fx);
    },

    /** Precompiles all post-processing shader programs during loading. */
    precompile() {
      post.precompile();
    },

    /**
     * Renders the scene using the active quality level's post-processing pipeline. Leaves the picture out while the
     * graphics card is behind (framePacing.js), unless must is set; the last one stays on the screen then.
     */
    render(scene, camera, dt = 0, must = false) {
      const since = pacing.begin(dt, must || blank);
      if (since < 0) return;
      if (drawn?.scene !== scene) drawn = { scene, camera };
      blank = false;
      post.render(scene, camera, since);
      pacing.end();
    },

    /** Call once per animation frame before render(); only drawn frames count. pause = nobody is hunting. Makes the picture cheaper or better, see autoQuality.js. */
    measure(dt, pause = false) {
      const took = pacing.measure(dt);
      if (coming || !took) return;
      const next = control.feed(took, pause);
      if (!next) return;
      changeTo(next);
      remember();
    },
    /** The next seconds say nothing about the speed: the first frames of a match, a tab that comes back. */
    settle(seconds) { control.hold(seconds); },
    /** The match is gone: nothing of it is kept or compiled any more. */
    release() {
      drawn = null;
      pacing.reset();
      if (coming) { coming = null; const { tier, share } = control.state; applyTier(tier, share); }
    },

    dispose() {
      window.removeEventListener('resize', resize);
      qualityListeners.clear();
      pacing.reset();
      warmTarget.dispose();
      post.dispose();
      gl.dispose();
      if (activeRenderer === r) activeRenderer = null;
      if (activeGL === gl) activeGL = null;
    },
  };

  const baseRatio = () => Math.min(window.devicePixelRatio || 1, level.ratio);

  function resize() {
    if (!window.innerWidth || !window.innerHeight) return; // minimised
    const pr = baseRatio() * scale;
    gl.setPixelRatio(pr);
    gl.setSize(window.innerWidth, window.innerHeight, false);
    blank = true;
    post.setSize(Math.round(window.innerWidth * pr), Math.round(window.innerHeight * pr));
    r.onResize?.(window.innerWidth / window.innerHeight);
  }

  window.addEventListener('resize', resize);
  activeRenderer = r;
  activeGL = gl;
  resize();
  return r;
}
