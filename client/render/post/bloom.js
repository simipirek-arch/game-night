// Progressive dual-filter HDR bloom (Karis-averaged prefilter + 13-tap downsample + 9-tap tent additive upsample).
import * as THREE from 'three';
import { FULLSCREEN_VERT, createPass } from './quad.js';

const LEVELS = 4;

const PREFILTER_FRAG = `
uniform sampler2D tInput;
uniform vec2 uTexel;
uniform float uThreshold;
uniform float uKnee;
varying vec2 vUv;

vec3 softThreshold(vec3 c) {
  float br = max(c.r, max(c.g, c.b));
  float soft = br - uThreshold + uKnee;
  soft = clamp(soft, 0.0, 2.0 * uKnee);
  soft = soft * soft / max(4.0 * uKnee, 0.0001);
  float contrib = max(soft, br - uThreshold) / max(br, 0.0001);
  return min(c * contrib, vec3(12.0));
}

float karisWeight(vec3 c) {
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return 1.0 / (1.0 + luma);
}

void main() {
  vec2 d = uTexel;
  vec3 a = texture2D(tInput, vUv + vec2(-2.0,  2.0) * d).rgb;
  vec3 b = texture2D(tInput, vUv + vec2( 0.0,  2.0) * d).rgb;
  vec3 c = texture2D(tInput, vUv + vec2( 2.0,  2.0) * d).rgb;
  vec3 d1 = texture2D(tInput, vUv + vec2(-2.0,  0.0) * d).rgb;
  vec3 e = texture2D(tInput, vUv).rgb;
  vec3 f = texture2D(tInput, vUv + vec2( 2.0,  0.0) * d).rgb;
  vec3 g = texture2D(tInput, vUv + vec2(-2.0, -2.0) * d).rgb;
  vec3 h = texture2D(tInput, vUv + vec2( 0.0, -2.0) * d).rgb;
  vec3 i = texture2D(tInput, vUv + vec2( 2.0, -2.0) * d).rgb;

  vec3 j = texture2D(tInput, vUv + vec2(-1.0,  1.0) * d).rgb;
  vec3 k = texture2D(tInput, vUv + vec2( 1.0,  1.0) * d).rgb;
  vec3 l = texture2D(tInput, vUv + vec2(-1.0, -1.0) * d).rgb;
  vec3 m = texture2D(tInput, vUv + vec2( 1.0, -1.0) * d).rgb;

  // Karis average over 5 sub-groups suppresses specular fireflies
  vec3 g0 = softThreshold((j + k + l + m) * 0.25);
  vec3 g1 = softThreshold((a + b + d1 + e) * 0.25);
  vec3 g2 = softThreshold((b + c + e + f) * 0.25);
  vec3 g3 = softThreshold((d1 + e + g + h) * 0.25);
  vec3 g4 = softThreshold((e + f + h + i) * 0.25);

  float w0 = karisWeight(g0) * 0.5;
  float w1 = karisWeight(g1) * 0.125;
  float w2 = karisWeight(g2) * 0.125;
  float w3 = karisWeight(g3) * 0.125;
  float w4 = karisWeight(g4) * 0.125;

  vec3 col = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / max(w0 + w1 + w2 + w3 + w4, 0.0001);
  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
}
`;

const DOWN_FRAG = `
uniform sampler2D tInput;
uniform vec2 uTexel;
varying vec2 vUv;

void main() {
  vec2 d = uTexel;
  vec3 a = texture2D(tInput, vUv + vec2(-2.0,  2.0) * d).rgb;
  vec3 b = texture2D(tInput, vUv + vec2( 0.0,  2.0) * d).rgb;
  vec3 c = texture2D(tInput, vUv + vec2( 2.0,  2.0) * d).rgb;
  vec3 d1 = texture2D(tInput, vUv + vec2(-2.0,  0.0) * d).rgb;
  vec3 e = texture2D(tInput, vUv).rgb;
  vec3 f = texture2D(tInput, vUv + vec2( 2.0,  0.0) * d).rgb;
  vec3 g = texture2D(tInput, vUv + vec2(-2.0, -2.0) * d).rgb;
  vec3 h = texture2D(tInput, vUv + vec2( 0.0, -2.0) * d).rgb;
  vec3 i = texture2D(tInput, vUv + vec2( 2.0, -2.0) * d).rgb;

  vec3 j = texture2D(tInput, vUv + vec2(-1.0,  1.0) * d).rgb;
  vec3 k = texture2D(tInput, vUv + vec2( 1.0,  1.0) * d).rgb;
  vec3 l = texture2D(tInput, vUv + vec2(-1.0, -1.0) * d).rgb;
  vec3 m = texture2D(tInput, vUv + vec2( 1.0, -1.0) * d).rgb;

  vec3 col = e * 0.125;
  col += (a + c + g + i) * 0.03125;
  col += (b + d1 + f + h) * 0.0625;
  col += (j + k + l + m) * 0.125;
  gl_FragColor = vec4(col, 1.0);
}
`;

const UP_FRAG = `
uniform sampler2D tInput;
uniform vec2 uTexel;
uniform float uRadius;
varying vec2 vUv;

void main() {
  vec2 d = uTexel * uRadius;
  vec3 col = texture2D(tInput, vUv + vec2(-d.x,  d.y)).rgb * 1.0;
  col += texture2D(tInput, vUv + vec2( 0.0,  d.y)).rgb * 2.0;
  col += texture2D(tInput, vUv + vec2( d.x,  d.y)).rgb * 1.0;
  col += texture2D(tInput, vUv + vec2(-d.x,  0.0)).rgb * 2.0;
  col += texture2D(tInput, vUv).rgb * 4.0;
  col += texture2D(tInput, vUv + vec2( d.x,  0.0)).rgb * 2.0;
  col += texture2D(tInput, vUv + vec2(-d.x, -d.y)).rgb * 1.0;
  col += texture2D(tInput, vUv + vec2( 0.0, -d.y)).rgb * 2.0;
  col += texture2D(tInput, vUv + vec2( d.x, -d.y)).rgb * 1.0;
  gl_FragColor = vec4(col * (1.0 / 16.0), 1.0);
}
`;

export function createBloom(type = THREE.HalfFloatType) {
  const mips = [];
  for (let i = 0; i < LEVELS; i++) {
    mips.push(new THREE.WebGLRenderTarget(2, 2, {
      type,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    }));
  }

  const prefilter = createPass(new THREE.ShaderMaterial({
    uniforms: {
      tInput: { value: null },
      uTexel: { value: new THREE.Vector2(1, 1) },
      uThreshold: { value: 1.02 },
      uKnee: { value: 0.45 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: PREFILTER_FRAG,
  }));

  const down = createPass(new THREE.ShaderMaterial({
    uniforms: {
      tInput: { value: null },
      uTexel: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: DOWN_FRAG,
  }));

  const up = createPass(new THREE.ShaderMaterial({
    uniforms: {
      tInput: { value: null },
      uTexel: { value: new THREE.Vector2(1, 1) },
      uRadius: { value: 1.15 },
    },
    blending: THREE.AdditiveBlending,
    transparent: true,
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: UP_FRAG,
  }));

  let srcW = 2, srcH = 2;

  return {
    get texture() { return mips[0].texture; },
    passes: [prefilter, down, up],
    setSize(width, height) {
      srcW = Math.max(2, width);
      srcH = Math.max(2, height);
      let w = srcW, h = srcH;
      for (let i = 0; i < LEVELS; i++) {
        w = Math.max(2, w >> 1);
        h = Math.max(2, h >> 1);
        if (mips[i].width !== w || mips[i].height !== h) mips[i].setSize(w, h);
      }
    },
    render(gl, inputTexture) {
      const prevAutoClear = gl.autoClear;
      gl.autoClear = false;

      // Prefilter full-res HDR -> mip[0]
      prefilter.material.uniforms.tInput.value = inputTexture;
      prefilter.material.uniforms.uTexel.value.set(1 / srcW, 1 / srcH);
      prefilter.render(gl, mips[0]);

      // Progressive downsample
      for (let i = 1; i < LEVELS; i++) {
        const prev = mips[i - 1];
        down.material.uniforms.tInput.value = prev.texture;
        down.material.uniforms.uTexel.value.set(1 / prev.width, 1 / prev.height);
        down.render(gl, mips[i]);
      }

      // Additive tent upsample back up to mip[0]
      for (let i = LEVELS - 1; i > 0; i--) {
        const cur = mips[i];
        up.material.uniforms.tInput.value = cur.texture;
        up.material.uniforms.uTexel.value.set(1 / cur.width, 1 / cur.height);
        up.render(gl, mips[i - 1]);
      }

      gl.autoClear = prevAutoClear;
      return mips[0].texture;
    },
    dispose() {
      mips.forEach((m) => m.dispose());
      prefilter.dispose();
      down.dispose();
      up.dispose();
    },
  };
}
