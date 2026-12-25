// Shared atmospheric height fog with Mie sun scattering and dynamic 'fog' weather event.
import * as THREE from 'three';

const NORMAL_CONFIG = {
  city:   { baseY: -0.5, falloff: 0.045, heightStr: 0.36, sunStr: 0.55, thickColor: 0xc8d2de, thickNear: 6, thickFar: 48 },
  jungle: { baseY: -0.8, falloff: 0.075, heightStr: 0.52, sunStr: 0.48, thickColor: 0xb9c7a8, thickNear: 5, thickFar: 44 },
};

/**
 * Manages scene.fog, scene.background and shared shader uniforms for height fog with sun scattering.
 * Call setEvent('fog' | null) to transition smoothly between normal visibility and thick fog.
 */
export function createHeightFog(map, scene) {
  const env = map.env;
  const cfg = NORMAL_CONFIG[map.id] ?? NORMAL_CONFIG.city;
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
  };

  scene.fog = new THREE.Fog(baseColor.clone(), baseNear, baseFar);
  scene.background = baseColor.clone();
  scene.userData.fogEvent = 0;

  let targetEvent = 0;
  let currentEvent = 0;

  function apply(k) {
    currentEvent = k;
    const near = baseNear + (cfg.thickNear - baseNear) * k;
    const far = baseFar + (cfg.thickFar - baseFar) * k;
    uniforms.uFogNear.value = near;
    uniforms.uFogFar.value = far;
    uniforms.uFogColor.value.copy(baseColor).lerp(thickColor, k);
    uniforms.uFogHeightStr.value = cfg.heightStr + (0.68 - cfg.heightStr) * k;
    uniforms.uFogSunStr.value = cfg.sunStr * (1 - k * 0.65);
    uniforms.uFogEvent.value = k;

    scene.fog.near = near;
    scene.fog.far = far;
    scene.fog.color.copy(uniforms.uFogColor.value);
    if (scene.background?.isColor) scene.background.copy(uniforms.uFogColor.value);
    scene.userData.fogEvent = k;
  }

  return {
    uniforms,
    get event() { return targetEvent > 0.5 ? 'fog' : null; },
    setEvent(ev) {
      targetEvent = ev === 'fog' ? 1 : 0;
    },
    update(dt) {
      if (Math.abs(targetEvent - currentEvent) < 0.0005) {
        if (currentEvent !== targetEvent) apply(targetEvent);
        return;
      }
      const step = dt > 0 ? 1 - Math.exp(-dt * 2.2) : 1;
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
`;

const FRAG_APPLY = `
{
  vec3 hfDelta = vHfWorldPos - cameraPosition;
  float hfDist = length( hfDelta );
  vec3 hfDir = hfDelta / max( hfDist, 0.0001 );
  float hfLinear = smoothstep( uFogNear * 0.65, uFogFar, hfDist );
  float hfLow = exp( -max( 0.0, vHfWorldPos.y - uFogBaseY ) * uFogFalloff );
  float hfMist = ( 1.0 - exp( -hfDist * ( 0.0085 + uFogEvent * 0.032 ) * hfLow ) ) * uFogHeightStr;
  float hfFactor = clamp( max( hfLinear, hfMist ), 0.0, 0.96 );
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
      .replace('#include <tonemapping_fragment>', `${FRAG_APPLY}\n#include <tonemapping_fragment>`)
      .replace('#include <fog_fragment>', '');
  };
  material.customProgramCacheKey = () => cacheKey;
  return material;
}
