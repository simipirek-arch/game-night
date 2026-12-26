// Shared materials. Every model uses vertex colours plus a `surf` attribute (what the surface is made of), so a few
// materials cover the whole game. Wood grain, brushed metal, cloth, fur and rust are drawn by the shader from noise.
import * as THREE from 'three';
import { TORCH_LIT, TORCH_PARS, torchUniforms } from '../torch.js';
import { decalTexture, surfaceTexture } from './weapons/skins.js';

/** Colour components above this value mark a glowing (unlit) face, see `glow()` in rig.js. */
export const GLOW_OFFSET = 2;

/** Vertical field of view of the first-person models, independent of the camera's zoom. */
export const VIEW_FOV = 50;
export const VIEW_F = 1 / Math.tan(THREE.MathUtils.degToRad(VIEW_FOV / 2));

/** Surfaces: [kind, roughness, metalness]. The kind selects the pattern in the shader below. */
export const M = {
  plastic: [0, 0.5, 0], polymer: [5, 0.55, 0.05], glossy: [0, 0.22, 0], wet: [0, 0.07, 0], ivory: [0, 0.3, 0],
  metal: [1, 0.4, 0.85], dark: [1, 0.48, 0.75], chrome: [1, 0.16, 1], gold: [1, 0.2, 1], blade: [1, 0.24, 0.95],
  wood: [2, 0.5, 0], fur: [3, 0.92, 0], cloth: [4, 0.95, 0], leather: [5, 0.58, 0], paint: [6, 0.3, 0.15], rubber: [7, 0.9, 0], skin: [8, 0.55, 0], feather: [9, 0.72, 0],
};

/** Weapons: surfaces from a texture (weapons/skins.js). Kinds 10-18, 20 sticker, 21 print, 22 coated glass; the grain runs along Z, with UPRIGHT along Y. */
export const G = {
  steel: [10, 0.36, 1], satin: [10, 0.44, 0.95], chrome: [10, 0.17, 1], brass: [10, 0.3, 1], cast: [11, 0.5, 0.9], blued: [11, 0.38, 0.92], black: [11, 0.5, 0.8],
  polymer: [12, 0.62, 0], gloss: [12, 0.24, 0], wood: [13, 0.4, 0], hide: [14, 0.62, 0], check: [15, 0.55, 0], cloth: [16, 0.9, 0], paint: [17, 0.4, 0.1], plaid: [18, 0.92, 0], rubber: [12, 0.86, 0], glass: [22, 0.04, 0],
};
export const UPRIGHT = 32, HOT = 64;
/** Glow of the barrel of the gun in the hands, 0..1 (surfaces with HOT). */
export const viewHeat = { value: 0 };

const VERTEX_HEAD = `
attribute vec4 surf;
varying vec4 vSurf;
varying vec3 vBind;
varying vec3 vBindN;
#ifdef FUR_SHELL
attribute vec2 shell;
varying vec2 vShell;
#endif
void main() {
  vSurf = vec4(surf.x, surf.yzw / 255.0);
  vBind = position; vBindN = normal;
`;

const FRAGMENT_HEAD = `
varying vec4 vSurf;
varying vec3 vBind;
varying vec3 vBindN;
uniform sampler2DArray tSurface;
uniform sampler2D tDecal;
uniform float uHeat;
#ifdef FUR_SHELL
varying vec2 vShell;
#endif
float hash31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash31(i), hash31(i + vec3(1, 0, 0)), f.x), mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x), mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
void main() {
`;

// Works out colour, roughness, metalness and a height for the bump, all fading out before they start to flicker.
const SURFACE = `
#ifdef USE_COLOR
  float glowing = step(${(GLOW_OFFSET - 0.1).toFixed(2)}, vColor.r);
  vec3 tint = vColor.rgb - ${GLOW_OFFSET.toFixed(1)} * glowing;
  diffuseColor.rgb *= tint * (1.0 - glowing);
  totalEmissiveRadiance += tint * glowing * 1.3;
#endif
  float sKind = floor(vSurf.x + 0.5), sRough = vSurf.y < 0.004 ? 0.75 : vSurf.y, sMetal = vSurf.z, sHeight = 0.0, sFuzz = 0.0;
  vec3 sp = vBind;
  vec2 sGrad = vec2(0.0);
  float px = max(length(dFdx(sp)), length(dFdy(sp)));
#define FADE(freq) (1.0 - smoothstep(0.22, 0.75, px * (freq)))
  float broad = vnoise(sp * 9.0);
  if (sKind == 1.0) { // brushed metal: streaks along the barrel, dull spots, bright worn edges
    float f = FADE(500.0), streak = vnoise(vec3(sp.x * 700.0, sp.y * 700.0, sp.z * 26.0)) - 0.5, spot = vnoise(sp * 48.0);
    sRough += (streak * 0.22 * f + (spot - 0.5) * 0.24 + (broad - 0.5) * 0.12);
    diffuseColor.rgb *= 0.9 + streak * 0.2 * f + (spot - 0.4) * 0.22;
    float wear = vSurf.w * smoothstep(0.32, 0.62, vnoise(sp * 85.0) * 0.6 + broad * 0.45);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + 0.11, wear * 0.75);
    sHeight = streak * 0.00004 * f;
  } else if (sKind == 2.0) { // wood
    float f = FADE(330.0), warp = vnoise(sp * vec3(34.0, 34.0, 7.0)) * 3.2 + broad * 2.0;
    float ring = sin((sp.y * 1.3 + sp.x) * 300.0 + warp * 4.5), pore = vnoise(vec3(sp.xy * 620.0, sp.z * 34.0));
    diffuseColor.rgb *= 0.86 + ring * 0.14 * FADE(110.0) + (pore - 0.5) * 0.36 * f + (broad - 0.5) * 0.3;
    sRough += (pore - 0.5) * 0.24 * f; sHeight = (ring * 0.00009 + pore * 0.0001) * f;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.45 + 0.03, vSurf.w * smoothstep(0.42, 0.7, vnoise(sp * 60.0)) * 0.6);
  } else if (sKind == 3.0) { // fur
    float f = FADE(230.0), lock_ = vnoise(vec3(sp.x * 62.0, sp.y * 40.0, sp.z * 24.0)), hair = vnoise(vec3(sp.x * 330.0, sp.y * 210.0, sp.z * 85.0));
    diffuseColor.rgb *= 0.74 + lock_ * 0.4 + (hair - 0.5) * 0.42 * f + (broad - 0.5) * 0.18;
    sHeight = (lock_ * 0.005 * FADE(60.0) + hair * 0.0011 * f); sFuzz = 1.0;
  } else if (sKind == 4.0) { // cloth: weave and creases
    float f = FADE(330.0), weave = sin(sp.x * 1500.0 + sp.z * 1500.0) * sin(sp.y * 1500.0), crease = vnoise(sp * vec3(21.0, 13.0, 21.0));
    diffuseColor.rgb *= 0.86 + (crease - 0.5) * 0.4 + weave * 0.09 * f + (broad - 0.5) * 0.16;
    sHeight = crease * 0.007 * FADE(20.0) + weave * 0.00007 * f; sFuzz = 0.45;
  } else if (sKind == 5.0) { // leather, polymer
    float f = FADE(400.0), grain = vnoise(sp * 420.0), blot = vnoise(sp * 32.0);
    diffuseColor.rgb *= 0.9 + (blot - 0.5) * 0.24 + (grain - 0.5) * 0.1 * f + vSurf.w * 0.35 * blot;
    sRough += (blot - 0.5) * 0.22; sHeight = grain * 0.00011 * f;
  } else if (sKind == 6.0) { // car paint with rust, chips and dust
    float big = vnoise(sp * vec3(2.3, 3.4, 2.3) + 7.0) * 0.62 + vnoise(sp * 11.0) * 0.27 + vnoise(sp * 47.0) * 0.14;
    float low = 1.0 - smoothstep(0.42, 1.0, sp.y), rust = smoothstep(0.66, 0.70, big + low * 0.13 + vSurf.w * 0.11);
    float dust = clamp(low * 0.55 + (vnoise(sp * 6.0) - 0.45) * 0.5, 0.0, 0.6);
    vec3 rusty = mix(vec3(0.20, 0.065, 0.022), vec3(0.42, 0.16, 0.045), vnoise(sp * 70.0));
    diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.24, 0.19, 0.13), dust), rusty, rust);
    sRough = mix(sRough + dust * 0.6, 0.92, rust); sMetal *= 1.0 - rust;
    sHeight = rust * 0.002 + vnoise(sp * 150.0) * rust * 0.001;
  } else if (sKind == 7.0) { diffuseColor.rgb *= 0.8 + vnoise(sp * 40.0) * 0.4; }
  else if (sKind == 8.0) { diffuseColor.rgb *= 0.92 + (vnoise(sp * 45.0) - 0.5) * 0.18; sHeight = vnoise(sp * 330.0) * 0.00012 * FADE(330.0); sFuzz = 0.3; }
  else if (sKind == 9.0) { // overlapping feathers
    vec2 q = vec2(abs(sp.x) + sp.y, sp.z - abs(sp.x) * 0.3) * vec2(30.0, 21.0); q.x += floor(q.y) * 0.5;
    vec2 c = fract(q) - vec2(0.5, 0.0); float r = length(c * vec2(1.25, 1.0)), f = FADE(60.0), barb = vnoise(vec3(sp.x * 420.0, sp.y * 420.0, sp.z * 80.0));
    float edge = smoothstep(0.62, 0.98, r) ;
    diffuseColor.rgb *= 0.95 - edge * 0.24 * f + (hash31(vec3(floor(q), 1.0)) - 0.5) * 0.08 * f + (barb - 0.5) * 0.22 * FADE(260.0) + (broad - 0.5) * 0.1;
    sHeight = (1.0 - smoothstep(0.1, 0.5, abs(c.x))) * c.y * (1.0 - c.y) * 0.011 * f + barb * 0.0005 * FADE(260.0); sFuzz = 0.7;
  }
#ifndef FUR_SHELL
  if (sKind >= 20.0 && sKind < 23.0) {
    if (sKind > 21.5) { // coated glass: dark, with a sheen that changes with the angle
      #ifdef FLAT_SHADED
        vec3 gN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
      #else
        vec3 gN = normalize(vNormal);
      #endif
      float facing = clamp(dot(gN, normalize(vViewPosition)), 0.0, 1.0);
      totalEmissiveRadiance += mix(vec3(0.34, 0.09, 0.42), vec3(0.02, 0.16, 0.20), smoothstep(0.35, 0.98, facing)) * (0.35 + 0.65 * smoothstep(-0.6, 0.8, gN.y - 0.15)) * 0.55;
      sRough = 0.04;
    } else {
      vec4 ink = texture2D(tDecal, vSurf.yz);
      if (ink.a < 0.45) discard;
      sRough = vSurf.w; sMetal = 0.0;
      if (sKind < 20.5) { float rub = vnoise(sp * 260.0) * 0.5 + vnoise(sp * 60.0) * 0.5; diffuseColor.rgb = ink.rgb * (0.78 + 0.3 * rub) * min(vec3(1.0), tint); }
    }
  } else if (sKind >= 10.0) {
    float code = sKind; bool hot = code >= 64.0; if (hot) code -= 64.0;
    bool upright = code >= 32.0; if (upright) code -= 32.0;
    vec3 q = upright ? sp.xzy : sp, an = abs(upright ? vBindN.xzy : vBindN), dqx = dFdx(q), dqy = dFdy(q);
    float layer = code - 10.0, tile = 9.0;
    if (code == 11.0) tile = 8.0; else if (code == 12.0) tile = 24.0; else if (code == 13.0) tile = 5.0; else if (code == 14.0) tile = 30.0; else if (code == 15.0) tile = 26.0; else if (code == 16.0 || code == 18.0) tile = 20.0;
    if (code == 17.0) layer = 1.0; else if (code == 18.0) layer = 6.0;
    vec2 uv, ux, uy; // projection from the side that the surface faces
    if (an.x >= an.y && an.x >= an.z) { uv = q.zy; ux = dqx.zy; uy = dqy.zy; } else if (an.y >= an.z) { uv = q.zx + 0.37; ux = dqx.zx; uy = dqy.zx; } else { uv = q.xy + 0.71; ux = dqx.xy; uy = dqy.xy; }
    vec4 d = textureGrad(tSurface, vec3(uv * tile, layer), ux * tile, uy * tile);
    float stain = textureGrad(tSurface, vec3(uv * 13.0 + 0.2, 7.0), ux * 13.0, uy * 13.0).r, tone = d.r - 0.5, edge = vSurf.w;
    vec2 slope = d.ba - vec2(0.502); float relief = 0.0;
    vec3 base = diffuseColor.rgb;
    if (code == 10.0) { // bare, brushed metal: dull in the hollows, polished on the edges
      base *= 0.98 + tone * 0.34 + (stain - 0.5) * 0.22; sRough += (d.g - 0.5) * 0.36 + (stain - 0.5) * 0.3; relief = 0.8;
      float bare = edge * smoothstep(0.35, 0.6, stain); base = mix(base, base * 1.35 + 0.06, bare * 0.6); sRough -= bare * 0.1;
    } else if (code == 11.0) { // blued steel worn to the bright metal on edges and scratches
      base *= 1.0 + tone * 0.35 + (stain - 0.5) * 0.4; sRough += (d.g - 0.5) * 0.34; relief = 0.7;
      float bare = max(edge * smoothstep(0.44, 0.68, stain + tone * 0.12), smoothstep(0.32, 0.5, tone) * 0.4);
      base = mix(base, vec3(0.46, 0.47, 0.48), bare * 0.72); sMetal = mix(sMetal, 1.0, bare); sRough = mix(sRough, 0.33, bare * 0.7);
    } else if (code == 12.0) { // moulded polymer and rubber
      base *= 1.0 + tone * 0.22 + (stain - 0.5) * 0.24; sRough += (d.g - 0.5) * 0.18 + (stain - 0.5) * 0.2; relief = 1.5 * smoothstep(0.3, 0.6, vSurf.y);
      base += edge * smoothstep(0.42, 0.7, stain) * (0.012 + base * 0.3);
    } else if (code == 13.0) { // oiled wood
      base = mix(base * vec3(0.44, 0.36, 0.30), base * vec3(1.28, 1.2, 1.1), clamp(d.r * 1.25 - 0.1, 0.0, 1.0)) * (0.86 + stain * 0.28); sRough += (d.g - 0.5) * 0.3 + (stain - 0.5) * 0.18; relief = 1.1;
      base = mix(base, base * 1.35 + vec3(0.05, 0.035, 0.02), edge * smoothstep(0.4, 0.66, stain) * 0.75);
    } else if (code == 14.0) { base *= 0.82 + d.r * 0.42 + (stain - 0.5) * 0.4; base += edge * stain * 0.05; sRough += (d.g - 0.5) * 0.3; relief = 1.3; sFuzz = 0.12; }
    else if (code == 15.0) { base *= 0.55 + d.r * 0.9; sRough += (d.g - 0.5) * 0.3 - smoothstep(0.7, 0.95, d.r) * 0.12; relief = 2.6; }
    else if (code == 16.0) { base *= 0.8 + d.r * 0.42 + (stain - 0.5) * 0.3; relief = 1.6; sFuzz = 0.35; }
    else if (code == 18.0) { // flannel in a tartan
      vec2 g = fract(uv * 15.0), wide = smoothstep(0.02, 0.05, g) - smoothstep(0.45, 0.48, g), fine_ = smoothstep(0.7, 0.715, g) - smoothstep(0.745, 0.76, g);
      base *= (1.0 - 0.52 * wide.x) * (1.0 - 0.52 * wide.y); base = mix(base, vec3(0.62, 0.55, 0.36), 0.4 * max(fine_.x, fine_.y));
      base *= 0.84 + d.r * 0.4 + (stain - 0.5) * 0.25; relief = 1.5; sFuzz = 0.4;
    } else { // paint on metal, chipped on the edges
      base *= 1.0 + tone * 0.16 + (stain - 0.5) * 0.3; sRough += (d.g - 0.5) * 0.24 + (stain - 0.5) * 0.2; relief = 0.5;
      float chip = max(smoothstep(0.52, 0.58, stain * 0.8 + edge * 0.27 + tone * 0.12 - 0.13), smoothstep(0.36, 0.48, tone) * 0.55);
      base = mix(base, vec3(0.40, 0.40, 0.41), chip * 0.85); sMetal = mix(sMetal, 0.95, chip); sRough = mix(sRough, 0.4, chip);
    }
    diffuseColor.rgb = base;
    float near_ = 1.0 - smoothstep(0.3, 1.2, px * tile * 60.0);
    sGrad = vec2(dot(slope, ux), dot(slope, uy)) * relief * near_;
    if (hot) { float heat = uHeat * smoothstep(0.25, 0.65, uHeat + (stain - 0.5) * 0.3); totalEmissiveRadiance += vec3(1.15, 0.17, 0.018) * heat * heat * (0.55 + 0.7 * stain); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.07, 0.05), heat * 0.6); }
  }
#endif
#ifdef FUR_SHELL
  float strand = smoothstep(0.12, 0.88, vnoise(sp * 215.0) * 0.72 + vnoise(sp * 71.0) * 0.28);
  if (vShell.y < 0.002 || strand < vShell.x * 0.92 + 0.12) discard;
  diffuseColor.rgb *= 0.72 + vShell.x * 0.5; sHeight = 0.0;
#endif
  sRough = clamp(sRough, 0.05, 1.0);
#ifndef USE_ENVMAP
  sMetal *= 0.75;
#endif
`;

const BUMP = `
if (sHeight != 0.0 || sGrad != vec2(0.0)) {
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1);
  normal = normalize(abs(det) * normal - sign(det) * ((dFdx(sHeight) + sGrad.x) * r1 + (dFdy(sHeight) + sGrad.y) * r2));
}
`;

// Without an environment map there is nothing to mirror, so metal would be black: a simple sky, horizon and ground instead.
const REFLECTION = `
#if !defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
{
  vec3 mirrored = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
  float up = mirrored.y, blur = 0.08 + material.roughness * 0.9;
  vec3 sky = mix(vec3(1.0, 0.97, 0.92), vec3(0.62, 0.8, 1.05), smoothstep(0.0, 0.8, up));
  float shine = mix(0.28, 1.35, smoothstep(-blur, blur, up)) + (1.0 - material.roughness) * 1.2 * smoothstep(0.55, 0.9, up) * smoothstep(0.1, 0.5, mirrored.x + 0.3);
  radiance += sky * shine * irradiance * RECIPROCAL_PI;
}
#endif
#if defined(RE_IndirectDiffuse)
{ // light caught in fur and cloth at grazing angles
  float facing_ = 1.0 - clamp(dot(geometryViewDir, geometryNormal), 0.0, 1.0), rim = pow(facing_, 3.0);
  #ifndef VIEW_MODEL // seen from outside: a bright edge from the sky and a floor of light set the body off against dark woods and doorways
    vec3 sky_ = irradiance * RECIPROCAL_PI;
    reflectedLight.indirectDiffuse += smoothstep(0.0, 0.3, sFuzz) * smoothstep(0.55, 0.95, facing_) * (0.55 + 0.45 * inverseTransformDirection(geometryNormal, viewMatrix).y) * (sky_ * 0.38 + 0.05) * (0.35 + material.diffuseColor);
    reflectedLight.indirectDiffuse += material.diffuseColor * max(0.0, 0.34 - dot(sky_, vec3(0.3333)));
  #endif
  #ifdef VIEW_MODEL // what the player holds stays readable with the sun in front of him
    reflectedLight.indirectDiffuse += material.diffuseColor * max(0.0, 0.5 - dot(irradiance, vec3(0.3333)) * RECIPROCAL_PI) * (0.62 + 0.3 * geometryNormal.y);
  #endif
  reflectedLight.indirectDiffuse += sFuzz * rim * material.diffuseColor * (irradiance * RECIPROCAL_PI + 0.12) * 1.1;
}
#endif
`;

// First-person models get their own projection (fixed field of view, 1 cm near plane) and are squeezed into the
// nearest 5 % of the depth range. They can never clip into walls and need no second render pass.
const VIEW_PROJECT = `
vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
float viewAspect = projectionMatrix[1][1] / projectionMatrix[0][0];
float viewZ = (-(5.0 + 0.01) * mvPosition.z - 2.0 * 5.0 * 0.01) / (5.0 - 0.01);
gl_Position = vec4(mvPosition.x * ${VIEW_F.toFixed(5)} / viewAspect, mvPosition.y * ${VIEW_F.toFixed(5)},
  viewZ * 0.05 + mvPosition.z * 0.95, -mvPosition.z);
`;

const SHELL_VERTEX = `
#include <begin_vertex>
vShell = shell;
transformed += normalize(normal + vec3(0.0, -0.35, 0.75) * shell.x * shell.x) * shell.x * shell.y;
`;

function patch(material, { view = false, shell = false } = {}) {
  if (view) material.defines = { ...material.defines, VIEW_MODEL: '' };
  if (shell) material.defines = { ...material.defines, FUR_SHELL: '' };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { tSurface: { value: surfaceTexture() }, tDecal: { value: decalTexture() }, uHeat: view ? viewHeat : { value: 0 } }, torchUniforms);
    shader.vertexShader = shader.vertexShader.replace('void main() {', VERTEX_HEAD);
    if (shell) shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', SHELL_VERTEX);
    if (view) shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', VIEW_PROJECT);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', TORCH_PARS + FRAGMENT_HEAD)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>${TORCH_LIT}`)
      .replace('#include <color_fragment>', SURFACE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sMetal;')
      .replace('#include <normal_fragment_maps>', BUMP)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>${REFLECTION}`);
  };
  material.customProgramCacheKey = () => `models${view ? '-view' : ''}${shell ? '-shell' : ''}`;
  return material;
}

const standard = (params, options) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, ...params }), options);

export const bodyMaterial = standard();
export const furMaterial = standard({}, { shell: true });
/** Swapped in for a few frames after a hit; same program as bodyMaterial. */
const FLASH = { emissive: 0xff5038, emissiveIntensity: 0.5 }; // the form stays visible under it
export const flashMaterial = standard(FLASH);
export const furFlashMaterial = standard(FLASH, { shell: true });
/** Boar with a thick skin: glowing bronze, seen from afar. The view version is for the boar itself. */
const TOUGH = { emissive: 0xff9a1a, emissiveIntensity: 0.55 };
export const toughMaterial = standard(TOUGH);
export const furToughMaterial = standard(TOUGH, { shell: true });
export const viewMaterial = standard({ fog: false }, { view: true });
export const viewFurMaterial = standard({ fog: false }, { view: true, shell: true });
export const toughViewMaterial = standard({ fog: false, ...TOUGH, emissiveIntensity: 0.4 }, { view: true });
export const toughViewFurMaterial = standard({ fog: false, ...TOUGH, emissiveIntensity: 0.4 }, { view: true, shell: true });
/** Silhouette of a hunter behind walls, seen by the animals after a howl. */
export const revealMaterial = new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0.6, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false });
/** The truck tints itself by damage, so it needs its own instance (still the same program). */
export const createTintMaterial = () => standard();

const GLOW_FRAGMENT = `
#ifdef USE_COLOR
  float glowing = step(${(GLOW_OFFSET - 0.1).toFixed(2)}, vColor.r);
  vec3 tint = vColor.rgb - ${GLOW_OFFSET.toFixed(1)} * glowing;
  diffuseColor.rgb *= tint * (1.0 - glowing);
  totalEmissiveRadiance += tint * glowing * 1.15;
#endif
`;
/** For instanced effects: the instance colour replaces the vertex colour. */
export function createInstanceMaterial(params) {
  const material = new THREE.MeshLambertMaterial(params);
  material.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', GLOW_FRAGMENT); };
  material.customProgramCacheKey = () => 'models-instance';
  return material;
}

/** Ribbon behind a swung weapon; its vertex colours carry the brightness. */
const trail = (view) => {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
  if (view) {
    material.onBeforeCompile = (shader) => { shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', VIEW_PROJECT); };
    material.customProgramCacheKey = () => 'models-trail-view';
  }
  return material;
};
export const trailMaterial = trail(false);
export const trailViewMaterial = trail(true);
/** The generated materials patched the same way for downloaded models with a texture. */
export function toViewMaterial(source) {
  const material = source.clone();
  material.fog = false;
  material.onBeforeCompile = (shader) => { shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', VIEW_PROJECT); };
  material.customProgramCacheKey = () => 'models-glb-view';
  return material;
}
