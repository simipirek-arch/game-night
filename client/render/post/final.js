// One merged final post-processing pass:
// SSAO composite (viewmodel-safe) + HDR bloom + god rays + underwater + ACES Filmic tone mapping
// + stylized color grading & light vignette + gameplay FX (hurt, speed, scope, slow, down) + sRGB + dithering.
import * as THREE from 'three';
import { FULLSCREEN_VERT, createPass } from './quad.js';

const VIEW_DEPTH_CUTOFF = '0.052';

const FINAL_FRAG = `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform sampler2D tBloom;
uniform sampler2D tAO;
uniform sampler2D tRays;

uniform float uUseDepth;
uniform float uUseAO;
uniform float uUseGrade;
uniform float uUseRays;
uniform float uExposure;
uniform float uBloomStrength;
uniform float uRaysStrength;
uniform vec3 uSunColor;
uniform float uNear;
uniform float uFar;
uniform float uTime;

// Gameplay screen FX (0..1 each)
uniform float uHurt;
uniform float uSpeed;
uniform float uScope;
uniform float uSlow;
uniform float uDown;
uniform float uUnderwater;

varying vec2 vUv;

float linearizeDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(uFar + uNear - z * (uFar - uNear), 0.0001);
}

vec3 RRTAndODTFit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}

// Matches Three.js ACESFilmicToneMapping for consistent exposure across all quality tiers
vec3 ACESFilmic(vec3 color, float exposure) {
  const mat3 ACESInputMat = mat3(
    vec3(0.59719, 0.07600, 0.02840),
    vec3(0.35458, 0.90834, 0.13383),
    vec3(0.04823, 0.01566, 0.83777)
  );
  const mat3 ACESOutputMat = mat3(
    vec3( 1.60475, -0.10208, -0.00327),
    vec3(-0.53108,  1.10813, -0.07276),
    vec3(-0.07367, -0.00605,  1.07602)
  );
  color *= exposure / 0.6;
  color = ACESInputMat * color;
  color = RRTAndODTFit(color);
  color = ACESOutputMat * color;
  return clamp(color, 0.0, 1.0);
}

vec3 linearToSRGB(vec3 c) {
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}

float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

void main() {
  vec2 uv = vUv;
  vec2 centered = uv - 0.5;
  float r2 = dot(centered, centered);
  float r = sqrt(r2);

  // Subtle wavy refraction when underwater
  if (uUnderwater > 0.001) {
    vec2 wave = vec2(
      sin(uv.y * 26.0 + uTime * 3.4) * 0.0028,
      cos(uv.x * 22.0 + uTime * 2.9) * 0.0022
    ) * uUnderwater;
    uv = clamp(uv + wave, vec2(0.001), vec2(0.999));
  }

  // Subtle edge chromatic aberration for hurt, sprint/speed rush, or scope periphery
  float ca = (uHurt * 0.0065 + uSpeed * 0.0038 + uScope * 0.0024) * smoothstep(0.14, 0.68, r);
  vec3 color;
  if (ca > 0.0002) {
    vec2 dir = centered * ca;
    color.r = textureLod(tColor, clamp(uv + dir, vec2(0.001), vec2(0.999)), 0.0).r;
    color.g = textureLod(tColor, uv, 0.0).g;
    color.b = textureLod(tColor, clamp(uv - dir, vec2(0.001), vec2(0.999)), 0.0).b;
  } else {
    color = textureLod(tColor, uv, 0.0).rgb;
  }

  // Light radial speed-streak softening at the very edges during slides/sprints (keeps center crisp)
  if (uSpeed > 0.02 && r > 0.22) {
    float sm = uSpeed * smoothstep(0.22, 0.7, r);
    vec2 stepDir = centered * (0.011 * sm);
    vec3 blur = (
      textureLod(tColor, clamp(uv - stepDir, vec2(0.001), vec2(0.999)), 0.0).rgb +
      textureLod(tColor, clamp(uv - stepDir * 2.0, vec2(0.001), vec2(0.999)), 0.0).rgb
    ) * 0.5;
    color = mix(color, blur, sm * 0.45);
  }

  // Depth lookup (viewmodel is < 0.052, sky is >= 0.9999)
  float rawDepth = uUseDepth > 0.5 ? textureLod(tDepth, uv, 0.0).r : 0.5;
  bool isViewmodel = uUseDepth > 0.5 && rawDepth < ${VIEW_DEPTH_CUTOFF};
  bool isSky = uUseDepth > 0.5 && rawDepth >= 0.9999;

  // Apply half-res SSAO cleanly (never on viewmodel or sky, and gently reduced on bright emissives)
  if (uUseAO > 0.5 && !isViewmodel && !isSky) {
    float ao = textureLod(tAO, uv, 0.0).r;
    float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
    float aoWeight = 1.0 - smoothstep(0.75, 2.2, luma) * 0.75;
    color *= mix(1.0, ao, aoWeight);
  }

  // HDR Bloom
  color += textureLod(tBloom, uv, 0.0).rgb * uBloomStrength;

  // Quarter-res sun shafts (ultra)
  if (uUseRays > 0.5) {
    float rays = textureLod(tRays, uv, 0.0).r;
    color += uSunColor * rays * uRaysStrength;
  }

  // Underwater depth absorption & cool murky tint (gentle on viewmodel, deeper on world)
  if (uUnderwater > 0.001) {
    float uwFog = 0.28;
    if (uUseDepth > 0.5) {
      if (isViewmodel) {
        uwFog = 0.08;
      } else {
        float linZ = isSky ? 60.0 : linearizeDepth(rawDepth);
        uwFog = 1.0 - exp(-linZ * 0.095);
      }
    }
    vec3 waterTint = vec3(0.04, 0.24, 0.26);
    float caustic = sin(uv.x * 38.0 + uTime * 2.6) * sin(uv.y * 32.0 - uTime * 2.1) * 0.5 + 0.5;
    vec3 tintCol = waterTint + vec3(0.02, 0.09, 0.08) * caustic * smoothstep(0.15, 0.95, uv.y);
    color = mix(color, color * vec3(0.62, 0.95, 0.96), uUnderwater * 0.65);
    color = mix(color, tintCol, clamp(uwFog * uUnderwater * 0.85, 0.0, 0.88));
  }

  // Filmic tone mapping
  color = ACESFilmic(max(color, vec3(0.0)), uExposure);

  // Stylized indie color grading & light vignette (high / ultra)
  if (uUseGrade > 0.5) {
    float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
    // Subtle vibrance boost (lifts muted midtones without oversaturating already-vivid colors)
    float sat = max(color.r, max(color.g, color.b)) - min(color.r, min(color.g, color.b));
    color = mix(vec3(luma), color, 1.0 + (1.0 - sat) * 0.11);
    // Subtle warm highlights / cool shadows split tone
    vec3 coolShadows = vec3(0.96, 0.985, 1.035);
    vec3 warmHighs = vec3(1.025, 1.005, 0.975);
    color *= mix(coolShadows, warmHighs, smoothstep(0.18, 0.78, luma));
    // Light filmic vignette
    color *= 1.0 - r2 * 0.22;
  }

  // ---- Gameplay screen FX ----
  // Scope peripheral darkening
  if (uScope > 0.001) {
    float scopeVig = smoothstep(0.32, 0.62, r);
    color *= 1.0 - scopeVig * uScope * 0.55;
  }

  // Slow (icy/muted desaturation + cool edge frost)
  if (uSlow > 0.001) {
    float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
    float edge = smoothstep(0.18, 0.68, r);
    color = mix(color, vec3(luma) * vec3(0.76, 0.9, 1.08), uSlow * (0.28 + edge * 0.35));
    color = mix(color, vec3(0.45, 0.74, 0.95), edge * uSlow * 0.22);
  }

  // Speed rush edge darkening
  if (uSpeed > 0.001) {
    float edge = smoothstep(0.28, 0.75, r);
    color *= 1.0 - edge * uSpeed * 0.24;
  }

  // Underwater edge vignette
  if (uUnderwater > 0.001) {
    color *= 1.0 - smoothstep(0.2, 0.72, r) * uUnderwater * 0.36;
  }

  // Hurt crimson vignette pulse
  if (uHurt > 0.001) {
    float edge = smoothstep(0.16, 0.68, r);
    float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
    color = mix(color, vec3(luma), uHurt * 0.24);
    color = mix(color, vec3(0.72, 0.04, 0.03), edge * uHurt * 0.58);
  }

  // Downed state: heavy desaturation + pulsing dark red-grey tunnel vision
  if (uDown > 0.001) {
    float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
    float pulse = 0.85 + 0.15 * sin(uTime * 3.8);
    float edge = smoothstep(0.14, 0.62, r);
    color = mix(color, vec3(luma * 0.78), uDown * 0.72);
    color = mix(color, vec3(0.18, 0.02, 0.02), edge * uDown * 0.68 * pulse);
  }

  // Linear -> sRGB + sub-LSB triangular dithering to eliminate 8-bit sky/fog banding
  color = linearToSRGB(clamp(color, 0.0, 1.0));
  float dither = (ign(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(clamp(color + dither, 0.0, 1.0), 1.0);
}
`;

export function createFinalPass() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      tColor: { value: null },
      tDepth: { value: null },
      tBloom: { value: null },
      tAO: { value: null },
      tRays: { value: null },
      uUseDepth: { value: 0 },
      uUseAO: { value: 0 },
      uUseGrade: { value: 0 },
      uUseRays: { value: 0 },
      uExposure: { value: 1.0 },
      uBloomStrength: { value: 0.34 },
      uRaysStrength: { value: 0.42 },
      uSunColor: { value: new THREE.Color(0xffe0a8) },
      uNear: { value: 0.05 },
      uFar: { value: 700 },
      uTime: { value: 0 },
      uHurt: { value: 0 },
      uSpeed: { value: 0 },
      uScope: { value: 0 },
      uSlow: { value: 0 },
      uDown: { value: 0 },
      uUnderwater: { value: 0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: FINAL_FRAG,
  });
  return createPass(mat);
}
