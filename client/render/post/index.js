// Post-processing pipeline orchestrator:
// low = direct render; medium = HDR MSAA + bloom + ACES + fx; high = + half-res SSAO + grade/vignette; ultra = + quarter-res god rays.
import * as THREE from 'three';
import { createBloom } from './bloom.js';
import { createSSAO } from './ssao.js';
import { createGodRays } from './godrays.js';
import { createFinalPass } from './final.js';

const QUALITY_FLAGS = {
  low:    { post: false, depth: false, ao: false, grade: false, rays: false, bloomStr: 0.0 },
  medium: { post: true,  depth: false, ao: false, grade: false, rays: false, bloomStr: 0.30 },
  high:   { post: true,  depth: true,  ao: true,  grade: true,  rays: false, bloomStr: 0.34 },
  ultra:  { post: true,  depth: true,  ao: true,  grade: true,  rays: true,  bloomStr: 0.38 },
};

const _bufSize = new THREE.Vector2();
const _defaultSunColor = new THREE.Color(0xffe0a8);

export function createPostPipeline(gl) {
  const isWebGL2 = gl.capabilities.isWebGL2;
  const hasHalfFloat = isWebGL2
    ? (gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float'))
    : gl.extensions.has('EXT_color_buffer_half_float');
  const hdrType = hasHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const maxSamples = isWebGL2 ? Math.min(4, gl.capabilities.maxSamples || 0) : 0;

  // Dummy 1x1 white/black textures so unused samplers always have valid bindings
  const whiteTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  whiteTex.needsUpdate = true;
  const blackTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blackTex.needsUpdate = true;

  let quality = 'high';
  let cfg = QUALITY_FLAGS.high;
  let width = 2, height = 2;
  let sceneRT = null;
  let sceneHasDepth = false;
  let time = 0;

  const bloom = createBloom(hdrType);
  const ssao = createSSAO();
  const godrays = createGodRays();
  const finalPass = createFinalPass();

  const fx = { hurt: 0, speed: 0, scope: 0, slow: 0, down: 0, underwater: 0 };

  function ensureSceneRT(needDepth) {
    if (sceneRT && sceneHasDepth === needDepth) return;
    if (sceneRT) {
      sceneRT.depthTexture?.dispose();
      sceneRT.dispose();
    }
    const depthTexture = needDepth ? new THREE.DepthTexture(width, height, THREE.UnsignedIntType) : null;
    sceneRT = new THREE.WebGLRenderTarget(width, height, {
      type: hdrType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
      depthTexture,
      samples: maxSamples,
      resolveDepthBuffer: needDepth,
      storeMultisampledColorBuffer: false,
      storeMultisampledDepthBuffer: false,
    });
    sceneHasDepth = needDepth;
  }

  /** A tiny target like the one of the scene. What is compiled for it fits the scene of every level with post-processing. */
  const createWarmTarget = () => new THREE.WebGLRenderTarget(4, 4, { type: hdrType, depthBuffer: true, samples: maxSamples });

  function resize(w, h) {
    w = Math.max(2, Math.round(w));
    h = Math.max(2, Math.round(h));
    if (w === width && h === height && sceneRT) return;
    width = w;
    height = h;
    if (sceneRT) sceneRT.setSize(w, h);
    bloom.setSize(w, h);
    ssao.setSize(w, h);
    godrays.setSize(w, h);
  }

  function setQuality(q) {
    quality = QUALITY_FLAGS[q] ? q : 'medium';
    cfg = QUALITY_FLAGS[quality];
    if (cfg.post) {
      ensureSceneRT(cfg.depth);
      if (sceneRT.width !== width || sceneRT.height !== height) sceneRT.setSize(width, height);
    }
  }

  function setFx(next) {
    if (!next) return;
    for (const k in fx) {
      if (next[k] !== undefined) fx[k] = THREE.MathUtils.clamp(next[k], 0, 1);
    }
  }

  /** Compiles all post-processing shader programs once during loading to prevent mid-game hitches. */
  function precompile() {
    ensureSceneRT(true);
    const prevTarget = gl.getRenderTarget();
    const prevAutoClear = gl.autoClear;
    gl.autoClear = false;

    // Initialize sceneRT and its depthTexture on the GPU before sampling it in precompile passes
    gl.setRenderTarget(sceneRT);
    gl.clear(true, true, false);

    const dummyRT = new THREE.WebGLRenderTarget(2, 2, { type: hdrType, depthBuffer: false });

    const fu = finalPass.material.uniforms;
    fu.tColor.value = blackTex;
    fu.tDepth.value = sceneRT.depthTexture;
    fu.tBloom.value = blackTex;
    fu.tAO.value = whiteTex;
    fu.tRays.value = blackTex;

    for (const p of [...bloom.passes, ...ssao.passes, ...godrays.passes, finalPass]) {
      if (p.material.uniforms.tInput && !p.material.uniforms.tInput.value) p.material.uniforms.tInput.value = blackTex;
      if (p.material.uniforms.tDepth && !p.material.uniforms.tDepth.value) p.material.uniforms.tDepth.value = sceneRT.depthTexture;
      if (p.material.uniforms.tAO && !p.material.uniforms.tAO.value) p.material.uniforms.tAO.value = whiteTex;
      p.render(gl, dummyRT);
    }

    dummyRT.dispose();
    gl.setRenderTarget(prevTarget);
    gl.autoClear = prevAutoClear;
    if (!cfg.depth && cfg.post) ensureSceneRT(false);
  }

  function render(scene, camera, dt = 0) {
    time += Math.min(Math.max(dt, 0), 0.1);

    if (!cfg.post) {
      gl.setRenderTarget(null);
      gl.render(scene, camera);
      return;
    }

    gl.getDrawingBufferSize(_bufSize);
    if (_bufSize.x !== width || _bufSize.y !== height) resize(_bufSize.x, _bufSize.y);
    ensureSceneRT(cfg.depth);

    // Keep gl.info.render accumulating across all passes so window.__game.stats reports true frame totals
    const prevAutoReset = gl.info.autoReset;
    if (prevAutoReset) {
      gl.info.autoReset = false;
      gl.info.reset();
    }

    // 1. Render scene into HDR MSAA render target (linear HDR, auto-resolved on unbind)
    gl.setRenderTarget(sceneRT);
    gl.clear(true, true, false);
    gl.render(scene, camera);

    // 2. Progressive HDR Bloom
    const bloomTex = bloom.render(gl, sceneRT.texture);

    // 3. Half-res SSAO (high & ultra)
    let aoTex = whiteTex;
    if (cfg.ao && sceneRT.depthTexture) {
      aoTex = ssao.render(gl, sceneRT.depthTexture, camera);
    }

    // 4. Quarter-res God Rays (ultra only, auto-skipped when facing away from sun)
    let raysTex = blackTex;
    let useRays = 0;
    if (cfg.rays && sceneRT.depthTexture) {
      const res = godrays.render(gl, sceneRT.depthTexture, scene, camera);
      if (res) {
        raysTex = res;
        useRays = 1;
      }
    }

    // 5. One merged final pass -> default framebuffer (screen)
    const fu = finalPass.material.uniforms;
    fu.tColor.value = sceneRT.texture;
    fu.tDepth.value = sceneRT.depthTexture ?? whiteTex;
    fu.tBloom.value = bloomTex;
    fu.tAO.value = aoTex;
    fu.tRays.value = raysTex;
    fu.uUseDepth.value = cfg.depth && sceneRT.depthTexture ? 1 : 0;
    fu.uUseAO.value = cfg.ao && sceneRT.depthTexture ? 1 : 0;
    fu.uUseGrade.value = cfg.grade ? 1 : 0;
    fu.uUseRays.value = useRays;
    fu.uExposure.value = gl.toneMappingExposure;
    fu.uBloomStrength.value = cfg.bloomStr;
    fu.uSunColor.value.copy(scene.userData?.sunColor ?? _defaultSunColor);
    fu.uNear.value = camera.near;
    fu.uFar.value = camera.far;
    fu.uTime.value = time;
    fu.uHurt.value = fx.hurt;
    fu.uSpeed.value = fx.speed;
    fu.uScope.value = fx.scope;
    fu.uSlow.value = fx.slow;
    fu.uDown.value = fx.down;
    fu.uUnderwater.value = fx.underwater;

    finalPass.render(gl, null);

    if (prevAutoReset) gl.info.autoReset = true;
  }

  function dispose() {
    if (sceneRT) {
      sceneRT.depthTexture?.dispose();
      sceneRT.dispose();
      sceneRT = null;
    }
    bloom.dispose();
    ssao.dispose();
    godrays.dispose();
    finalPass.dispose();
    whiteTex.dispose();
    blackTex.dispose();
  }

  setQuality(quality);

  return {
    setQuality,
    setSize: resize,
    setFx,
    precompile,
    createWarmTarget,
    render,
    dispose,
  };
}
