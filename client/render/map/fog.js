// Shared atmospheric height fog with Mie sun scattering and dynamic 'fog' weather event.
import * as THREE from 'three';

import { lookOf } from './looks.js';
import { TORCH_LIT, TORCH_PARS, torchUniforms } from '../torch.js';

/**
 * Manages scene.fog, scene.background and shared shader uniforms for height fog with sun scattering.
 * Call setEvent('fog' | null) to transition smoothly between normal visibility and thick fog (visibility ~25-30m).
 */
export function createHeightFog(map, scene) {
  const env = map.env;
  const cfg = lookOf(map).fog;
  const baseColor = new THREE.Color(env.fog[0]);
  const thickColor = new THREE.Color(cfg.thickColor);
  const sunColor = new THREE.Color(env.sunColor).lerp(new THREE.Color(0xfff1d6), 0.25);
  const sunDir = new THREE.Vector3(...env.sun).normalize();

  const baseNear = env.fog[1];
  const baseFar = env.fog[2];

  const uniforms = {
    uFogColor: { value: baseColor.clone() },
    uFogSunColor: { value: sunColor.clone() },
    uFogSunDir: { value: sunDir.clone() },
    uFogNear: { value: baseNear },
    uFogFar: { value: baseFar },
    uFogBaseY: { value: cfg.baseY },
    uFogFalloff: { value: cfg.falloff },
    uFogHeightStr: { value: cfg.heightStr },
    uFogSunStr: { value: cfg.sunStr },
    uFogEvent: { value: 0 },
    uLitGain: { value: 1.5 }, // how much the lamps of the light map matter
    ...torchUniforms,
  };
  const baseSun = sunColor.clone(), mood = { colors: [], near: 1, far: 1, sun: 1, flash: 0 };

  scene.fog = new THREE.Fog(baseColor.clone(), baseNear, baseFar);
  scene.background = baseColor.clone();
  scene.userData.fogEvent = 0;

  let targetEvent = 0;
  let currentEvent = 0;

  function apply(k) {
    currentEvent = k;
    const near = baseNear * mood.near + (cfg.thickNear - baseNear * mood.near) * k;
    const far = baseFar * mood.far + (cfg.thickFar - baseFar * mood.far) * k;
    uniforms.uFogNear.value = near;
    uniforms.uFogFar.value = far;
    uniforms.uFogColor.value.copy(baseColor);
    for (const [c, share] of mood.colors) if (share) uniforms.uFogColor.value.lerp(c, share);
    if (mood.flash) uniforms.uFogColor.value.addScalar(mood.flash * 0.5);
    uniforms.uFogColor.value.lerp(thickColor, k);
    uniforms.uFogSunColor.value.copy(baseSun).multiplyScalar(mood.sun);
    uniforms.uFogHeightStr.value = cfg.heightStr + (0.95 - cfg.heightStr) * k;
    uniforms.uFogSunStr.value = cfg.sunStr * (1 - k * 0.92) * mood.sun;
    uniforms.uFogEvent.value = k;

    // The characters know only this one; it has to swallow them about as fast as the height fog does the map.
    scene.fog.near = near;
    scene.fog.far = far * (1 - 0.2 * k);
    scene.fog.color.copy(uniforms.uFogColor.value);
    if (scene.background?.isColor) scene.background.copy(uniforms.uFogColor.value);
    scene.userData.fogEvent = k;
  }

  return {
    uniforms,
    get event() { return targetEvent > 0.5 ? 'fog' : null; },
    get amount() { return currentEvent; },
    /** Storm and night change the ordinary air (weather.js): colors = [[colour, share]], factors of the distances and of the sun. */
    setMood(colors, near, far, sun, flash) { Object.assign(mood, { colors, near, far, sun, flash }); apply(currentEvent); },
    jump(k) { apply(k); },
    setEvent(ev) {
      targetEvent = ev === 'fog' ? 1 : 0;
    },
    update(dt) {
      if (Math.abs(targetEvent - currentEvent) < 0.0005) {
        if (currentEvent !== targetEvent) apply(targetEvent);
        return;
      }
      const step = dt > 0 ? 1 - Math.exp(-dt * 2.4) : 1;
      apply(currentEvent + (targetEvent - currentEvent) * step);
    },
    dispose() {},
  };
}

const VERT_PARS = `
varying vec3 vHfWorldPos;
`;

const VERT_BODY = `
vec4 hfWp = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  hfWp = batchingMatrix * hfWp;
#endif
#ifdef USE_INSTANCING
  hfWp = instanceMatrix * hfWp;
#endif
hfWp = modelMatrix * hfWp;
vHfWorldPos = hfWp.xyz;
`;

const FRAG_PARS = `
varying vec3 vHfWorldPos;
uniform vec3 uFogColor;
uniform vec3 uFogSunColor;
uniform vec3 uFogSunDir;
uniform float uFogNear;
uniform float uFogFar;
uniform float uFogBaseY;
uniform float uFogFalloff;
uniform float uFogHeightStr;
uniform float uFogSunStr;
uniform float uFogEvent;
uniform sampler2D uLit;
uniform float uLitHalf;
uniform float uLitGain;
${TORCH_PARS}`;

const FRAG_LIT = `
#ifdef STANDARD
{
  vec4 lit = texture2D( uLit, vHfWorldPos.xz / ( 2.0 * uLitHalf ) + 0.5 );
  float litD = ( vHfWorldPos.y - ( lit.a * 63.75 - 8.0 ) ) / 3.4;
  gl_FragColor.rgb += diffuseColor.rgb * lit.rgb * lit.rgb * uLitGain * smoothstep( 1.9, 0.35, abs( litD ) );
}
#endif
`;

const FRAG_APPLY = `
{
  vec3 hfDelta = vHfWorldPos - cameraPosition;
  float hfDist = length( hfDelta );
  vec3 hfDir = hfDelta / max( hfDist, 0.0001 );
  float hfLinear = smoothstep( uFogNear * mix( 0.65, 0.25, uFogEvent ), uFogFar, hfDist );
  float hfLow = exp( -max( 0.0, vHfWorldPos.y - uFogBaseY ) * mix( uFogFalloff, 0.015, uFogEvent ) );
  float hfMist = ( 1.0 - exp( -hfDist * ( 0.008 + uFogEvent * 0.045 ) * hfLow ) ) * uFogHeightStr;
  float hfDense = ( 1.0 - exp( -hfDist * hfDist * 0.001 ) ) * uFogEvent;
  float hfFactor = clamp( max( max( hfLinear, hfMist ), hfDense ), 0.0, mix( 0.96, 1.0, uFogEvent ) );
  float hfSun = max( dot( hfDir, uFogSunDir ), 0.0 );
  vec3 hfCol = mix( uFogColor, uFogSunColor * 1.15, ( pow( hfSun, 6.0 ) * 0.72 + pow( hfSun, 24.0 ) * 0.28 ) * uFogSunStr );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, hfCol, hfFactor );
}
`;

/**
 * Patches any standard/lambert/basic Three.js material to apply linear height fog + Mie sun scattering
 * right before tone mapping, replacing Three.js's built-in linear distance fog.
 */
export function patchHeightFog(material, fogUniforms, tag = 'hf') {
  const prevCompile = material.onBeforeCompile;
  const baseKey = material.customProgramCacheKey ? material.customProgramCacheKey() : 'base';
  const cacheKey = `${baseKey}:${tag}`;
  material.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);
    Object.assign(shader.uniforms, fogUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>\n${VERT_BODY}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <tonemapping_fragment>', `${FRAG_LIT}${TORCH_LIT}${FRAG_APPLY}\n#include <tonemapping_fragment>`)
      .replace('#include <fog_fragment>', '');
  };
  material.customProgramCacheKey = () => cacheKey;
  return material;
}
