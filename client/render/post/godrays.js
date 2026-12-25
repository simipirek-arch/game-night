// Quarter-res screen-space sun shafts (crepuscular god rays) for ultra quality.
// Skipped automatically with zero GPU work when the camera faces away from the sun.
import * as THREE from 'three';
import { FULLSCREEN_VERT, createPass } from './quad.js';

const RAYS_FRAG = `
uniform sampler2D tDepth;
uniform vec2 uSunUV;
uniform float uAspect;
uniform float uWeight;
varying vec2 vUv;

float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

void main() {
  vec2 delta = (vUv - uSunUV);
  vec2 aspectDelta = vec2(delta.x * uAspect, delta.y);
  float distToSun = length(aspectDelta);
  float radialGlow = exp(-distToSun * 1.9);
  if (radialGlow < 0.01) {
    gl_FragColor = vec4(0.0);
    return;
  }

  const int SAMPLES = 24;
  vec2 stepUv = delta * (0.86 / float(SAMPLES));
  vec2 uv = vUv - stepUv * ign(gl_FragCoord.xy);
  float decay = 1.0;
  float accum = 0.0;

  for (int i = 0; i < SAMPLES; i++) {
    uv -= stepUv;
    if (uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0) {
      float d = textureLod(tDepth, uv, 0.0).r;
      // Only sky pixels (depth >= 0.9998) transmit sunlight; world geometry and viewmodel occlude it
      float sky = step(0.99975, d);
      accum += sky * decay;
    }
    decay *= 0.935;
  }

  float rays = (accum / float(SAMPLES)) * radialGlow * uWeight;
  gl_FragColor = vec4(rays, rays, rays, 1.0);
}
`;

const SMOOTH_FRAG = `
uniform sampler2D tInput;
uniform vec2 uTexel;
varying vec2 vUv;

void main() {
  vec2 d = uTexel * 1.25;
  float c = textureLod(tInput, vUv, 0.0).r * 0.25;
  c += textureLod(tInput, vUv + vec2(-d.x, -d.y), 0.0).r * 0.1875;
  c += textureLod(tInput, vUv + vec2( d.x, -d.y), 0.0).r * 0.1875;
  c += textureLod(tInput, vUv + vec2(-d.x,  d.y), 0.0).r * 0.1875;
  c += textureLod(tInput, vUv + vec2( d.x,  d.y), 0.0).r * 0.1875;
  gl_FragColor = vec4(c, c, c, 1.0);
}
`;

const _sunWorld = new THREE.Vector3();
const _sunView = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _defaultSun = new THREE.Vector3(-0.5, 0.6, 0.5).normalize();

export function createGodRays() {
  const opts = {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  };
  const rtA = new THREE.WebGLRenderTarget(2, 2, opts);
  const rtB = new THREE.WebGLRenderTarget(2, 2, opts);

  const raysPass = createPass(new THREE.ShaderMaterial({
    uniforms: {
      tDepth: { value: null },
      uSunUV: { value: new THREE.Vector2(0.5, 0.5) },
      uAspect: { value: 16 / 9 },
      uWeight: { value: 0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: RAYS_FRAG,
  }));

  const smoothPass = createPass(new THREE.ShaderMaterial({
    uniforms: {
      tInput: { value: null },
      uTexel: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: SMOOTH_FRAG,
  }));

  let qw = 2, qh = 2, active = false;

  return {
    get texture() { return rtB.texture; },
    get active() { return active; },
    passes: [raysPass, smoothPass],
    setSize(width, height) {
      qw = Math.max(2, width >> 2);
      qh = Math.max(2, height >> 2);
      if (rtA.width !== qw || rtA.height !== qh) {
        rtA.setSize(qw, qh);
        rtB.setSize(qw, qh);
      }
    },
    render(gl, depthTexture, scene, camera) {
      const sunDir = scene.userData?.sunDir ?? _defaultSun;
      const fogEvent = scene.userData?.fogEvent ?? 0;

      // Transform sun direction into view space to check if camera looks roughly toward the sun
      _sunView.copy(sunDir).transformDirection(camera.matrixWorldInverse);
      const facing = -_sunView.z;
      if (facing <= 0.08) {
        active = false;
        return null;
      }

      // Project far point along sunDir to screen UV
      camera.getWorldPosition(_camPos);
      _sunWorld.copy(_camPos).addScaledVector(sunDir, 500).project(camera);
      const sunU = _sunWorld.x * 0.5 + 0.5;
      const sunV = _sunWorld.y * 0.5 + 0.5;
      if (sunU < -0.6 || sunU > 1.6 || sunV < -0.6 || sunV > 1.6) {
        active = false;
        return null;
      }

      active = true;
      const prevAutoClear = gl.autoClear;
      gl.autoClear = false;

      const ru = raysPass.material.uniforms;
      ru.tDepth.value = depthTexture;
      ru.uSunUV.value.set(sunU, sunV);
      ru.uAspect.value = qw / Math.max(qh, 1);
      const faceFade = THREE.MathUtils.smoothstep(facing, 0.08, 0.52);
      ru.uWeight.value = faceFade * (1 - fogEvent * 0.65) * 0.9;
      raysPass.render(gl, rtA);

      smoothPass.material.uniforms.tInput.value = rtA.texture;
      smoothPass.material.uniforms.uTexel.value.set(1 / qw, 1 / qh);
      smoothPass.render(gl, rtB);

      gl.autoClear = prevAutoClear;
      return rtB.texture;
    },
    dispose() {
      rtA.dispose();
      rtB.dispose();
      raysPass.dispose();
      smoothPass.dispose();
    },
  };
}
