// Half-res depth-only hemisphere SSAO with viewmodel depth protection (< 0.052) and separable bilateral blur.
import * as THREE from 'three';
import { FULLSCREEN_VERT, createPass } from './quad.js';

// First-person viewmodels squeeze their depth into [0, 0.05]; skip them completely so AO never darkens or halos weapons.
const VIEW_DEPTH_CUTOFF = '0.052';

const SSAO_FRAG = `
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform vec2 uProjScale;
uniform float uNear;
uniform float uFar;
uniform float uRadius;
uniform float uBias;
uniform float uStrength;
varying vec2 vUv;

float linearizeDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(uFar + uNear - z * (uFar - uNear), 0.0001);
}

vec3 viewPosAt(vec2 uv, float viewZ) {
  vec2 ndc = uv * 2.0 - 1.0;
  return vec3(ndc * uProjScale * viewZ, -viewZ);
}

// Interleaved gradient noise (Jimenez 2014) - zero banding without a noise texture
float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

void main() {
  float rawD = textureLod(tDepth, vUv, 0.0).r;
  if (rawD < ${VIEW_DEPTH_CUTOFF} || rawD >= 0.9999) {
    gl_FragColor = vec4(1.0);
    return;
  }

  float z0 = linearizeDepth(rawD);
  float distFade = 1.0 - smoothstep(32.0, 56.0, z0);
  if (distFade <= 0.001) {
    gl_FragColor = vec4(1.0);
    return;
  }

  vec3 P = viewPosAt(vUv, z0);

  // Reconstruct view-space normal using minimum-depth-difference cross neighbors to avoid silhouette halos
  float dL = textureLod(tDepth, vUv - vec2(uTexel.x, 0.0), 0.0).r;
  float dR = textureLod(tDepth, vUv + vec2(uTexel.x, 0.0), 0.0).r;
  float dB = textureLod(tDepth, vUv - vec2(0.0, uTexel.y), 0.0).r;
  float dT = textureLod(tDepth, vUv + vec2(0.0, uTexel.y), 0.0).r;

  float zL = dL < ${VIEW_DEPTH_CUTOFF} ? z0 : linearizeDepth(dL);
  float zR = dR < ${VIEW_DEPTH_CUTOFF} ? z0 : linearizeDepth(dR);
  float zB = dB < ${VIEW_DEPTH_CUTOFF} ? z0 : linearizeDepth(dB);
  float zT = dT < ${VIEW_DEPTH_CUTOFF} ? z0 : linearizeDepth(dT);

  vec3 pL = viewPosAt(vUv - vec2(uTexel.x, 0.0), zL);
  vec3 pR = viewPosAt(vUv + vec2(uTexel.x, 0.0), zR);
  vec3 pB = viewPosAt(vUv - vec2(0.0, uTexel.y), zB);
  vec3 pT = viewPosAt(vUv + vec2(0.0, uTexel.y), zT);

  vec3 dx = abs(zR - z0) < abs(z0 - zL) ? (pR - P) : (P - pL);
  vec3 dy = abs(zT - z0) < abs(z0 - zB) ? (pT - P) : (P - pB);
  vec3 N = normalize(cross(dx, dy) + vec3(0.0, 0.0, 1e-6));

  float angle = ign(gl_FragCoord.xy) * 6.2831853;
  float ca = cos(angle), sa = sin(angle);
  mat2 rot = mat2(ca, -sa, sa, ca);

  // Adaptive world-space radius (slightly larger at distance, clamped in screen space)
  float rad = uRadius * mix(0.75, 1.45, smoothstep(2.0, 20.0, z0));
  vec2 uvScale = rad / (z0 * uProjScale * 2.0);
  uvScale = min(uvScale, vec2(0.065));

  float occ = 0.0;
  float valid = 0.0;

  // 8 golden-angle spiral directions
  vec2 dirs[8];
  dirs[0] = vec2( 0.28,  0.14);
  dirs[1] = vec2(-0.34,  0.30);
  dirs[2] = vec2( 0.10, -0.52);
  dirs[3] = vec2( 0.56, -0.18);
  dirs[4] = vec2(-0.62, -0.28);
  dirs[5] = vec2(-0.14,  0.74);
  dirs[6] = vec2( 0.72,  0.48);
  dirs[7] = vec2(-0.46, -0.82);

  for (int i = 0; i < 8; i++) {
    vec2 suv = vUv + (rot * dirs[i]) * uvScale;
    if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;
    float sd = textureLod(tDepth, suv, 0.0).r;
    if (sd < ${VIEW_DEPTH_CUTOFF} || sd >= 0.9999) continue;
    float sz = linearizeDepth(sd);
    vec3 S = viewPosAt(suv, sz);
    vec3 v = S - P;
    float dist2 = dot(v, v);
    if (dist2 < 0.0001) continue;
    float invD = inversesqrt(dist2);
    float ndv = dot(N, v * invD) - uBias;
    float falloff = smoothstep(rad * rad, rad * rad * 0.04, dist2);
    occ += max(0.0, ndv) * falloff;
    valid += 1.0;
  }

  float ao = 1.0 - clamp((occ / max(valid, 1.0)) * uStrength * distFade, 0.0, 0.72);
  gl_FragColor = vec4(ao, ao, ao, 1.0);
}
`;

const BLUR_FRAG = `
uniform sampler2D tAO;
uniform sampler2D tDepth;
uniform vec2 uStep;
uniform float uNear;
uniform float uFar;
varying vec2 vUv;

float linearizeDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(uFar + uNear - z * (uFar - uNear), 0.0001);
}

void main() {
  float d0 = textureLod(tDepth, vUv, 0.0).r;
  if (d0 < ${VIEW_DEPTH_CUTOFF} || d0 >= 0.9999) {
    gl_FragColor = vec4(1.0);
    return;
  }
  float z0 = linearizeDepth(d0);
  float sum = textureLod(tAO, vUv, 0.0).r * 0.28;
  float wSum = 0.28;

  // 4 symmetric taps (total 5-tap separable bilateral blur)
  float weights[2];
  weights[0] = 0.23;
  weights[1] = 0.13;

  for (int i = 0; i < 2; i++) {
    float fi = float(i + 1);
    float bw = weights[i];
    vec2 off = uStep * fi;

    vec2 uvA = vUv + off;
    float dA = textureLod(tDepth, uvA, 0.0).r;
    if (dA >= ${VIEW_DEPTH_CUTOFF} && dA < 0.9999) {
      float zA = linearizeDepth(dA);
      float wA = bw * exp(-abs(zA - z0) * 2.2 / max(z0 * 0.12, 0.25));
      sum += textureLod(tAO, uvA, 0.0).r * wA;
      wSum += wA;
    }

    vec2 uvB = vUv - off;
    float dB = textureLod(tDepth, uvB, 0.0).r;
    if (dB >= ${VIEW_DEPTH_CUTOFF} && dB < 0.9999) {
      float zB = linearizeDepth(dB);
      float wB = bw * exp(-abs(zB - z0) * 2.2 / max(z0 * 0.12, 0.25));
      sum += textureLod(tAO, uvB, 0.0).r * wB;
      wSum += wB;
    }
  }

  float ao = sum / max(wSum, 0.0001);
  gl_FragColor = vec4(ao, ao, ao, 1.0);
}
`;

export function createSSAO() {
  const opts = {
    type: THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  };
  const rtA = new THREE.WebGLRenderTarget(2, 2, opts);
  const rtB = new THREE.WebGLRenderTarget(2, 2, opts);

  const ssaoPass = createPass(new THREE.ShaderMaterial({
    uniforms: {
      tDepth: { value: null },
      uTexel: { value: new THREE.Vector2(1, 1) },
      uProjScale: { value: new THREE.Vector2(1, 1) },
      uNear: { value: 0.05 },
      uFar: { value: 700 },
      uRadius: { value: 0.85 },
      uBias: { value: 0.08 },
      uStrength: { value: 1.55 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: SSAO_FRAG,
  }));

  const blurPass = createPass(new THREE.ShaderMaterial({
    uniforms: {
      tAO: { value: null },
      tDepth: { value: null },
      uStep: { value: new THREE.Vector2(1, 0) },
      uNear: { value: 0.05 },
      uFar: { value: 700 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: BLUR_FRAG,
  }));

  let halfW = 2, halfH = 2;

  return {
    get texture() { return rtA.texture; },
    passes: [ssaoPass, blurPass],
    setSize(width, height) {
      halfW = Math.max(2, width >> 1);
      halfH = Math.max(2, height >> 1);
      if (rtA.width !== halfW || rtA.height !== halfH) {
        rtA.setSize(halfW, halfH);
        rtB.setSize(halfW, halfH);
      }
    },
    render(gl, depthTexture, camera) {
      const prevAutoClear = gl.autoClear;
      gl.autoClear = false;

      const pe = camera.projectionMatrix.elements;
      const su = ssaoPass.material.uniforms;
      su.tDepth.value = depthTexture;
      su.uTexel.value.set(1 / halfW, 1 / halfH);
      su.uProjScale.value.set(1 / Math.max(Math.abs(pe[0]), 0.0001), 1 / Math.max(Math.abs(pe[5]), 0.0001));
      su.uNear.value = camera.near;
      su.uFar.value = camera.far;
      ssaoPass.render(gl, rtA);

      // Separable bilateral blur: H (rtA -> rtB), V (rtB -> rtA)
      const bu = blurPass.material.uniforms;
      bu.tDepth.value = depthTexture;
      bu.uNear.value = camera.near;
      bu.uFar.value = camera.far;

      bu.tAO.value = rtA.texture;
      bu.uStep.value.set(1.25 / halfW, 0);
      blurPass.render(gl, rtB);

      bu.tAO.value = rtB.texture;
      bu.uStep.value.set(0, 1.25 / halfH);
      blurPass.render(gl, rtA);

      gl.autoClear = prevAutoClear;
      return rtA.texture;
    },
    dispose() {
      rtA.dispose();
      rtB.dispose();
      ssaoPass.dispose();
      blurPass.dispose();
    },
  };
}
