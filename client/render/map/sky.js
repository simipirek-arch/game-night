// Procedural atmospheric sky dome, PMREM environment bake, texel-snapped sun shadows,
// wall-safe lamp halos & ground pools, distant skyline/mountains, animated chimney/campfire/waterfall smoke,
// circling flapping birds, and snowfall/fireflies.
import * as THREE from 'three';
import { rng } from '../../../shared/rng.js';
import { patchHeightFog } from './fog.js';
import { lookOf } from './looks.js';

const SKY_NOISE = `
  float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1.,0.)), f.x), mix(h2(i+vec2(0.,1.)), h2(i+vec2(1.,1.)), f.x), f.y); }
  float fbm(vec2 p){ return vn(p)*.5 + vn(p*2.1+3.)*.25 + vn(p*4.3+9.)*.15 + vn(p*9.1)*.1; }
`;

function skyFragment(forEnv) {
  return `
    uniform vec3 uTop, uHor, uGround, uFog, uSun, uSunC;
    uniform float uTime, uFogEvent, uStorm, uNight, uFlash;
    varying vec3 vD;
    ${SKY_NOISE}
    void main(){
      vec3 d = normalize(vD);
      float y = max(d.y, 0.0);
      float s = max(dot(d, uSun), 0.0);
      float fogCover = smoothstep(0.0, 0.85, uFogEvent);

      // Zenith-to-horizon atmospheric gradient with warm horizon band
      vec3 sky = mix(uHor, uTop, pow(smoothstep(0.0, 0.78, y), 0.68));
      // Warm Mie scattering halo around the sun
      vec3 mie = uSunC * (pow(s, 5.0) * 0.24 + pow(s, 36.0) * 0.42);
      sky += mie * (1.0 - fogCover);

      // Soft horizon haze blend
      vec3 col = mix(uFog, sky, smoothstep(-0.02, 0.14 + fogCover * 0.6, d.y));
      ${forEnv ? `
      // Below the horizon, blend smoothly into ground bounce so downward-facing normals get realistic IBL
      col = mix(uGround, col, smoothstep(-0.35, 0.04, d.y));
      ` : ''}

      // A glowing band above the horizon, warmest under the sun, and the cool sky across from it
      float az = max(dot(normalize(d.xz + 1e-5), normalize(uSun.xz + 1e-5)), -1.0) * 0.5 + 0.5;
      float band = exp(-abs(d.y - 0.07) * 9.0) * (1.0 - fogCover);
      col = mix(col, mix(col * vec3(0.88, 0.93, 1.06), col * vec3(1.05, 0.96, 0.86) + uSunC * 0.10, az * az), band * 0.75);

      // High streaks of ice clouds
      if (d.y > 0.03) {
        vec2 q = d.xz / (y + 0.3); q = vec2(q.x * 0.8 + q.y * 0.6, q.y * 0.8 - q.x * 0.6);
        float ci = smoothstep(0.52, 0.9, fbm(vec2(q.x * 0.9, q.y * 5.0) + uTime * 0.003)) * smoothstep(0.03, 0.3, d.y);
        col = mix(col, mix(vec3(1.0), uSunC, 0.3), ci * 0.32 * (1.0 - fogCover));
      }

      // Layered stylized clouds with sunlit silver lining
      if (d.y > 0.01 && fogCover < 0.99) {
        vec2 p = d.xz / (y + 0.16);
        float n = fbm(p * 0.85 + uTime * 0.006);
        float n2 = fbm(p * 0.85 + uSun.xz * 0.22 + uTime * 0.006);
        float cl = smoothstep(0.45, 0.74, n) * smoothstep(0.02, 0.22, d.y);
        float lit = clamp((n - n2) * 1.6 + 0.55, 0.18, 1.0);
        vec3 cloudDark = mix(uHor * 0.66, uTop * 0.72, 0.5);
        vec3 cloudBright = mix(vec3(1.05), uSunC * 1.15, 0.35) + uSunC * pow(s, 4.0) * 0.35;
        vec3 cc = mix(cloudDark, cloudBright, lit);
        col = mix(col, cc, cl * 0.82 * (1.0 - fogCover));
      }

      // Crisp HDR sun disc (disappears completely in thick fog event)
      float sunDisc = smoothstep(0.9992, 0.9997, s) * ${forEnv ? '2.2' : '4.5'} * (1.0 - fogCover);
      col += uSunC * sunDisc;

      ${forEnv ? '' : `// Events: a clear night with a moon where the sun was, and the clouds of a storm
      float open = smoothstep(-0.02, 0.14, d.y);
      if (uNight > 0.0) {
        vec3 night = mix(vec3(0.030, 0.050, 0.105), vec3(0.006, 0.012, 0.036), smoothstep(0.0, 0.7, y));
        vec2 sp = d.xz / (y + 0.35) * 70.0, cell = floor(sp); float star = h2(cell);
        night += vec3(0.9, 0.95, 1.1) * step(0.965, star) * smoothstep(0.30, 0.0, length(fract(sp) - 0.5 + (h2(cell + 7.0) - 0.5) * 0.5)) * (0.55 + 0.45 * sin(uTime * 2.2 + star * 900.0)) * smoothstep(0.02, 0.25, d.y);
        float veil = smoothstep(0.5, 0.8, fbm(d.xz / (y + 0.16) * 0.85 + uTime * 0.006)); night = mix(night, vec3(0.045, 0.06, 0.10), veil * 0.7);
        vec3 mt = normalize(cross(uSun, vec3(0.0, 1.0, 0.0))), mb = cross(mt, uSun); float disc = smoothstep(0.99905, 0.99925, s);
        night += vec3(0.75, 0.85, 1.1) * (pow(s, 900.0) * 0.35 + pow(s, 40.0) * 0.06) + disc * vec3(1.15, 1.18, 1.25) * (0.72 + 0.5 * vn(vec2(dot(d, mt), dot(d, mb)) * 95.0));
        col = mix(col, mix(uFog, night, open), uNight);
      }
      if (uStorm > 0.0) {
        vec2 p = d.xz / (y + 0.22); float a = fbm(p * 0.7 + vec2(uTime * 0.045, uTime * 0.02)), b = fbm(p * 1.9 - vec2(uTime * 0.03, 0.0) + a);
        vec3 dark = mix(vec3(0.075, 0.085, 0.105), vec3(0.27, 0.30, 0.35), smoothstep(0.3, 0.75, a * 0.65 + b * 0.35));
        dark += uFlash * vec3(0.8, 0.88, 1.1) * (0.35 + b);
        col = mix(col, mix(uFog, dark, open), uStorm);
      }`}

      // Thick fog event completely swallows the sky dome in uniform mist
      col = mix(col, uFog, fogCover);

      gl_FragColor = vec4(col, 1.0);
      ${forEnv ? '' : '#include <tonemapping_fragment>\n#include <colorspace_fragment>'}
    }
  `;
}

export function createSky(env, fogUniforms) {
  const geo = new THREE.SphereGeometry(100, 28, 18);
  const uniforms = {
    uTop: { value: new THREE.Color(env.sky[0]) },
    uHor: { value: new THREE.Color(env.sky[1]) },
    uGround: { value: new THREE.Color(env.hemi[1]) },
    uFog: fogUniforms ? fogUniforms.uFogColor : { value: new THREE.Color(env.fog[0]) },
    uSun: { value: new THREE.Vector3(...env.sun).normalize() },
    uSunC: { value: new THREE.Color(env.sunColor) },
    uTime: { value: 0 }, uStorm: { value: 0 }, uNight: { value: 0 }, uFlash: { value: 0 },
    uFogEvent: fogUniforms ? fogUniforms.uFogEvent : { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
    uniforms,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: skyFragment(false),
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return {
    mesh,
    uniforms,
    update(t) { uniforms.uTime.value = t; },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

/** Bakes a PMREM cubemap texture from the procedural sky + ground bounce for scene.environment IBL. */
export function generateSkyEnv(gl, env) {
  if (!gl) return null;
  const envScene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(50, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      uTop: { value: new THREE.Color(env.sky[0]) },
      uHor: { value: new THREE.Color(env.sky[1]) },
      uGround: { value: new THREE.Color(env.hemi[1]).multiplyScalar(0.85) },
      uFog: { value: new THREE.Color(env.fog[0]) },
      uSun: { value: new THREE.Vector3(...env.sun).normalize() },
      uSunC: { value: new THREE.Color(env.sunColor) },
      uTime: { value: 0 },
      uFogEvent: { value: 0 },
    },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: skyFragment(true),
  });
  envScene.add(new THREE.Mesh(geo, mat));

  const pmrem = new THREE.PMREMGenerator(gl);
  const rt = pmrem.fromScene(envScene, 0.02, 0.1, 200);
  pmrem.dispose();
  geo.dispose();
  mat.dispose();
  return rt;
}

// Quality presets for the texel-snapped directional shadow frustum:
const SHADOW_PRESETS = {
  low:    { cast: false, size: 1024, range: 32, bias: -0.00035, normalBias: 0.04,  radius: 1.5 },
  medium: { cast: true,  size: 1024, range: 30, bias: -0.0004,  normalBias: 0.045, radius: 1.8 },
  high:   { cast: true,  size: 2048, range: 34, bias: -0.0003,  normalBias: 0.035, radius: 2.0 },
  ultra:  { cast: true,  size: 4096, range: 48, bias: -0.00022, normalBias: 0.03,  radius: 2.2 },
};

export function createSun(env) {
  const light = new THREE.DirectionalLight(env.sunColor, env.sunI * 1.12);
  const dir = new THREE.Vector3(...env.sun).normalize();
  light.position.copy(dir).multiplyScalar(120);
  const cam = light.shadow.camera;
  let range = SHADOW_PRESETS.high.range;

  cam.left = cam.bottom = -range;
  cam.right = cam.top = range;
  cam.near = 1;
  cam.far = 260;
  light.shadow.bias = SHADOW_PRESETS.high.bias;
  light.shadow.normalBias = SHADOW_PRESETS.high.normalBias;
  light.shadow.radius = SHADOW_PRESETS.high.radius;

  const worldUp = Math.abs(dir.y) > 0.99 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(worldUp, dir).normalize();
  const up = new THREE.Vector3().crossVectors(dir, right).normalize();
  const p = new THREE.Vector3();
  const look = new THREE.Vector3();

  return {
    light,
    dir,
    setQuality(q) {
      const cfg = SHADOW_PRESETS[q] ?? SHADOW_PRESETS.high;
      light.castShadow = cfg.cast;
      range = cfg.range;
      cam.left = cam.bottom = -range;
      cam.right = cam.top = range;
      cam.updateProjectionMatrix();
      light.shadow.bias = cfg.bias;
      light.shadow.normalBias = cfg.normalBias;
      light.shadow.radius = cfg.radius;
      if (light.shadow.mapSize.x !== cfg.size) {
        light.shadow.mapSize.set(cfg.size, cfg.size);
        light.shadow.map?.dispose();
        light.shadow.map = null;
      }
    },
    update(camera) {
      if (!light.castShadow) return;
      camera.getWorldPosition(p);
      camera.getWorldDirection(look);
      look.y = 0;
      if (look.lengthSq() > 0.001) p.addScaledVector(look.normalize(), range * 0.5);
      const texel = (range * 2) / light.shadow.mapSize.x;
      const a = Math.round(p.dot(right) / texel) * texel;
      const b = Math.round(p.dot(up) / texel) * texel;
      const c = Math.round(p.dot(dir) / texel) * texel;
      light.target.position.set(0, 0, 0)
        .addScaledVector(right, a)
        .addScaledVector(up, b)
        .addScaledVector(dir, c);
      light.position.copy(light.target.position).addScaledVector(dir, 120);
      light.updateMatrixWorld();
      light.target.updateMatrixWorld();
    },
    dispose() { light.shadow.map?.dispose(); light.dispose(); },
  };
}

/** Minimum horizontal distance from (x, z) to any ground-level wall/box collider (prevents light pools bleeding onto walls). */
function distToNearestWall(map, x, z, y) {
  let best = 999;
  for (const c of map.colliders) {
    if (c.t === 'cyl') continue;
    if (c.min[1] > y + 1.8 || c.max[1] < y - 0.5) continue;
    const dx = Math.max(c.min[0] - x, 0, x - c.max[0]);
    const dz = Math.max(c.min[2] - z, 0, z - c.max[2]);
    const d = Math.hypot(dx, dz);
    if (d < best) best = d;
  }
  return best;
}

/**
 * Soft warm halos around streetlamps, festive stars, torches, and campfires + wall-safe ground light pools.
 * Rendered in at most 2 draw calls total, zero per-frame allocation.
 */
export function createLampHalos(map, fogUniforms) {
  const halos = [];
  const pools = [];
  const tmpColor = new THREE.Color();

  const addHalo = (x, y, z, size, hex, intensity, flicker = 0, phase = 0) => {
    tmpColor.setHex(hex);
    halos.push({ x, y, z, size, r: tmpColor.r * intensity, g: tmpColor.g * intensity, b: tmpColor.b * intensity, flicker, phase });
  };
  const addPool = (x, z, radius, hex, intensity) => {
    const y = map.heightAt(x, z);
    const clearance = distToNearestWall(map, x, z, y) - 0.25;
    const effR = Math.min(radius, clearance);
    if (effR < 0.85) return; // too close to a wall: skip pool so it never creates a hard clipped line
    tmpColor.setHex(hex);
    pools.push({ x, y: y + 0.035, z, radius: effR, r: tmpColor.r * intensity, g: tmpColor.g * intensity, b: tmpColor.b * intensity });
  };

  let idx = 0;
  for (const p of map.props) {
    const phase = (idx++ * 1.618) % 6.283;
    if (p.type === 'lamp') {
      addHalo(p.x, p.y + 5.12, p.z, 3.6, 0xffd280, 1.3, 0.04, phase);
      addPool(p.x, p.z, 4.0, 0xffc46b, 0.14);
    } else if (p.type === 'xmasTree') {
      addHalo(p.x, p.y + (p.h || 15) + 0.4, p.z, 5.2, 0xffe48a, 1.55, 0.08, phase);
      addPool(p.x, p.z, 7.0, 0xffcc70, 0.16);
    } else if (p.type === 'crane') {
      addHalo(p.x, p.y + (p.h || 24) + 2.3, p.z, 2.4, 0xff3b28, 1.4, 0.35, phase);
    } else if (p.type === 'torch') {
      addHalo(p.x, p.y + 1.98, p.z, 2.1, 0xffa642, 1.35, 0.16, phase);
      addPool(p.x, p.z, 2.6, 0xff9a38, 0.16);
    } else if (p.type === 'campfire') {
      addHalo(p.x, p.y + 0.55, p.z, 2.8, 0xff9430, 1.4, 0.2, phase);
      addPool(p.x, p.z, 3.8, 0xff8c28, 0.22);
    } else if (p.type === 'idol') {
      const s = p.s || 1;
      addHalo(p.x, p.y + 1.25 * s, p.z, 1.5 * s, 0x7affb8, 0.95, 0.1, phase);
    }
  }

  const group = new THREE.Group();
  const disposables = [];
  const uTime = { value: 0 };

  if (halos.length > 0) {
    const n = halos.length;
    const pos = new Float32Array(n * 4 * 3);
    const off = new Float32Array(n * 4 * 2);
    const col = new Float32Array(n * 4 * 3);
    const meta = new Float32Array(n * 4 * 3);
    const indices = new Uint16Array(n * 6);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

    for (let i = 0; i < n; i++) {
      const h = halos[i];
      for (let c = 0; c < 4; c++) {
        const v = i * 4 + c;
        pos[v * 3] = h.x; pos[v * 3 + 1] = h.y; pos[v * 3 + 2] = h.z;
        off[v * 2] = corners[c][0]; off[v * 2 + 1] = corners[c][1];
        col[v * 3] = h.r; col[v * 3 + 1] = h.g; col[v * 3 + 2] = h.b;
        meta[v * 3] = h.size; meta[v * 3 + 1] = h.flicker; meta[v * 3 + 2] = h.phase;
      }
      const b = i * 4;
      indices.set([b, b + 1, b + 2, b, b + 2, b + 3], i * 6);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aOffset', new THREE.BufferAttribute(off, 2));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aMeta', new THREE.BufferAttribute(meta, 3));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime,
        uFogEvent: fogUniforms ? fogUniforms.uFogEvent : { value: 0 },
      },
      vertexShader: `
        attribute vec2 aOffset;
        attribute vec3 aColor;
        attribute vec3 aMeta;
        uniform float uTime;
        uniform float uFogEvent;
        varying vec2 vUv;
        varying vec3 vColor;
        varying float vFade;
        void main() {
          vec4 mvCenter = modelViewMatrix * vec4(position, 1.0);
          float dist = -mvCenter.z;
          float size = aMeta.x * (1.0 + uFogEvent * 0.35);
          mvCenter.z += min(0.25, dist * 0.15);
          mvCenter.xy += aOffset * size * 0.5;
          gl_Position = projectionMatrix * mvCenter;
          vUv = aOffset;
          float pulse = 1.0 + sin(uTime * 5.2 + aMeta.z) * aMeta.y + sin(uTime * 11.7 + aMeta.z * 2.1) * aMeta.y * 0.4;
          vColor = aColor * pulse;
          float nearFade = smoothstep(0.8, 3.2, dist);
          float farFade = 1.0 - smoothstep(mix(75.0, 10.0, uFogEvent), mix(145.0, 28.0, uFogEvent), dist);
          vFade = nearFade * farFade;
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vColor;
        varying float vFade;
        void main() {
          float r2 = dot(vUv, vUv);
          if (r2 > 1.0) discard;
          float core = exp(-r2 * 16.0) * 0.50;
          float halo = exp(-r2 * 4.2) * 0.34;
          float flare = exp(-abs(vUv.x) * 14.0 - abs(vUv.y) * 2.5) * 0.08 + exp(-abs(vUv.y) * 14.0 - abs(vUv.x) * 2.5) * 0.08;
          float edge = pow(max(0.0, 1.0 - r2), 2.0);
          vec3 c = vColor * (core + halo + flare) * edge * vFade;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    group.add(mesh);
    disposables.push(geo, mat);
  }

  if (pools.length > 0) {
    const n = pools.length;
    const pos = new Float32Array(n * 4 * 3);
    const uv = new Float32Array(n * 4 * 2);
    const col = new Float32Array(n * 4 * 3);
    const indices = new Uint16Array(n * 6);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

    for (let i = 0; i < n; i++) {
      const p = pools[i];
      for (let c = 0; c < 4; c++) {
        const v = i * 4 + c;
        const cx = p.x + corners[c][0] * p.radius;
        const cz = p.z + corners[c][1] * p.radius;
        pos[v * 3] = cx;
        pos[v * 3 + 1] = Math.max(p.y, map.heightAt(cx, cz) + 0.04);
        pos[v * 3 + 2] = cz;
        uv[v * 2] = corners[c][0];
        uv[v * 2 + 1] = corners[c][1];
        col[v * 3] = p.r; col[v * 3 + 1] = p.g; col[v * 3 + 2] = p.b;
      }
      const b = i * 4;
      indices.set([b, b + 2, b + 1, b, b + 3, b + 2], i * 6);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aUv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uFogEvent: fogUniforms ? fogUniforms.uFogEvent : { value: 0 },
      },
      vertexShader: `
        attribute vec2 aUv;
        attribute vec3 aColor;
        varying vec2 vUv;
        varying vec3 vColor;
        varying float vDist;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vDist = -mv.z;
          vUv = aUv;
          vColor = aColor;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uFogEvent;
        varying vec2 vUv;
        varying vec3 vColor;
        varying float vDist;
        void main() {
          float r2 = dot(vUv, vUv);
          if (r2 > 1.0) discard;
          // Ultra-soft cubic radial falloff fades smoothly to 0 well before the edge
          float falloff = pow(max(0.0, 1.0 - r2), 3.0) * exp(-r2 * 2.2);
          float farFade = 1.0 - smoothstep(mix(50.0, 8.0, uFogEvent), mix(105.0, 24.0, uFogEvent), vDist);
          gl_FragColor = vec4(vColor * falloff * farFade, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    group.add(mesh);
    disposables.push(geo, mat);
  }

  return {
    group,
    update(t) { uTime.value = t; },
    dispose() { disposables.forEach((d) => d.dispose()); },
  };
}

/**
 * 360-degree distant mountain ridges (smooth-shaded, zero shadow cost) + distant city winter skyline silhouettes.
 */
export function createBackdrop(map, fogUniforms) {
  const kind = lookOf(map).backdrop, city = kind === 'town', out = map.half - 80; // laid out around a map of 160 x 160 m
  const group = new THREE.Group();
  const disposables = [];
  if (!kind) return { group, dispose() {} }; // these maps bring their own mountains, town or sea as props
  const r = rng(city ? 901 : 707);

  // Build 2 concentric smooth-shaded mountain rings around the horizon
  const rings = city
    ? [{ r0: 155, r1: 245, baseY: -4, amp: 24, segs: 96, lo: 0x8ea0b8, hi: 0xeaf0f8 },
       { r0: 250, r1: 380, baseY: -6, amp: 52, segs: 112, lo: 0x7c90ad, hi: 0xeef3fa }]
    : [{ r0: 138, r1: 225, baseY: 5,  amp: 28, segs: 96, lo: 0x3b632d, hi: 0x5c803b },
       { r0: 220, r1: 365, baseY: 2,  amp: 68, segs: 112, lo: 0x2f5438, hi: 0x628058 }];

  const pos = [], nor = [], col = [], idx = [];
  const cLo = new THREE.Color(), cHi = new THREE.Color(), cTmp = new THREE.Color();
  let vOff = 0;

  for (const ring of rings) {
    cLo.setHex(ring.lo); cHi.setHex(ring.hi);
    const s = ring.segs;
    const rows = 4; // base inner, ridge crest, upper slope, outer skirt
    const grid = [];
    for (let j = 0; j < rows; j++) {
      const row = [];
      for (let i = 0; i <= s; i++) {
        const a = (i / s) * Math.PI * 2;
        const hNoise = Math.sin(a * 3 + 0.7) * 0.42 + Math.sin(a * 7 - 1.2) * 0.3 + Math.sin(a * 13 + 2.3) * 0.18 + Math.sin(a * 23 + 0.4) * 0.1;
        const peakH = ring.baseY + Math.max(0.15, hNoise * 0.5 + 0.5) * ring.amp;
        let rad, y, tCol;
        if (j === 0) { rad = ring.r0 + out; y = ring.baseY; tCol = 0.0; }
        else if (j === 1) { rad = out + ring.r0 + (ring.r1 - ring.r0) * 0.36; y = ring.baseY + (peakH - ring.baseY) * 0.65; tCol = 0.48; }
        else if (j === 2) { rad = out + ring.r0 + (ring.r1 - ring.r0) * 0.68; y = peakH; tCol = 1.0; }
        else { rad = out + ring.r1; y = ring.baseY - 8; tCol = 0.2; }
        row.push([Math.cos(a) * rad, y, Math.sin(a) * rad, tCol]);
      }
      grid.push(row);
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i <= s; i++) {
        const pt = grid[j][i];
        pos.push(pt[0], pt[1], pt[2]);
        // Smooth radial-upward normal (eliminates faceted mountain look)
        const left = grid[j][(i + s - 1) % s], right = grid[j][(i + 1) % s];
        const down = grid[Math.max(0, j - 1)][i], up = grid[Math.min(rows - 1, j + 1)][i];
        const tx = right[0] - left[0], ty = right[1] - left[1], tz = right[2] - left[2];
        const bx = up[0] - down[0], by = up[1] - down[1], bz = up[2] - down[2];
        let nx = ty * bz - tz * by, ny = tz * bx - tx * bz, nz = tx * by - ty * bx;
        if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const l = Math.hypot(nx, ny, nz) || 1;
        nor.push(nx / l, ny / l, nz / l);
        cTmp.copy(cLo).lerp(cHi, pt[3]);
        col.push(cTmp.r, cTmp.g, cTmp.b);
      }
    }
    for (let j = 0; j < rows - 1; j++) {
      for (let i = 0; i < s; i++) {
        const a = vOff + j * (s + 1) + i;
        const b = a + 1, c = a + (s + 1), d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
    vOff += rows * (s + 1);
  }

  // City distant skyline silhouettes (pushed behind foreground panel houses, with pitched roofs, spires & faint twilight windows)
  if (city) {
    const pushQuad = (a, b, c, d, nx, ny, nz, cr, cg, cb) => {
      const base = vOff;
      for (const pt of [a, b, c, d]) {
        pos.push(pt[0], pt[1], pt[2]);
        nor.push(nx, ny, nz);
        col.push(cr, cg, cb);
        vOff++;
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    const pushTri = (a, b, c, nx, ny, nz, cr, cg, cb) => {
      const base = vOff;
      for (const pt of [a, b, c]) {
        pos.push(pt[0], pt[1], pt[2]);
        nor.push(nx, ny, nz);
        col.push(cr, cg, cb);
        vOff++;
      }
      idx.push(base, base + 1, base + 2);
    };
    const cRoof = new THREE.Color();
    const addBuilding = (cx, cz, w, h, d, ry, wallHex, roofStyle) => {
      cTmp.setHex(wallHex);
      const co = Math.cos(ry), si = Math.sin(ry);
      const toW = ([x, y, z]) => [cx + x * co + z * si, y - 1, cz + z * co - x * si];
      const toN = ([x, y, z]) => {
        const rx = x * co + z * si, rz = z * co - x * si;
        const l = Math.hypot(rx, y, rz) || 1;
        return [rx / l, y / l, rz / l];
      };
      const pts = [
        [-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2],
        [-w / 2, h, -d / 2], [w / 2, h, -d / 2], [w / 2, h, d / 2], [-w / 2, h, d / 2],
      ].map(toW);
      const sideSpecs = [
        [[4, 5, 1, 0], [0, 0, -1]],
        [[5, 6, 2, 1], [1, 0, 0]],
        [[6, 7, 3, 2], [0, 0, 1]],
        [[7, 4, 0, 3], [-1, 0, 0]],
      ];
      for (const [f, ln] of sideSpecs) {
        const [nx, ny, nz] = toN(ln);
        pushQuad(pts[f[0]], pts[f[1]], pts[f[2]], pts[f[3]], nx, ny, nz, cTmp.r, cTmp.g, cTmp.b);
      }

      if (roofStyle === 'gable') {
        const rh = 2.6 + r() * 3.4;
        const r0 = toW([-w / 2, h + rh, 0]), r1 = toW([w / 2, h + rh, 0]);
        cRoof.setHex(r() < 0.5 ? 0x7c747e : 0x6f7a8c);
        // Snowy frosted pitched slopes
        const [n0x, n0y, n0z] = toN([0, d / 2, -rh]);
        const [n1x, n1y, n1z] = toN([0, d / 2, rh]);
        pushQuad(r0, r1, pts[5], pts[4], n0x, n0y, n0z, cRoof.r * 0.7 + 0.28, cRoof.g * 0.7 + 0.30, cRoof.b * 0.7 + 0.32);
        pushQuad(r1, r0, pts[7], pts[6], n1x, n1y, n1z, cRoof.r * 0.7 + 0.28, cRoof.g * 0.7 + 0.30, cRoof.b * 0.7 + 0.32);
        // Gable end triangles
        const [glx, gly, glz] = toN([-1, 0, 0]);
        const [grx, gry, grz] = toN([1, 0, 0]);
        pushTri(r0, pts[4], pts[7], glx, gly, glz, cTmp.r * 0.92, cTmp.g * 0.92, cTmp.b * 0.94);
        pushTri(r1, pts[6], pts[5], grx, gry, grz, cTmp.r * 0.92, cTmp.g * 0.92, cTmp.b * 0.94);
      } else if (roofStyle === 'spire') {
        const sh = 9.5 + r() * 6.0;
        const ap = toW([0, h + sh, 0]);
        cRoof.setHex(0x5f6b78);
        const sFaces = [
          [[ap, pts[5], pts[4]], [0, d / 2, -sh]],
          [[ap, pts[6], pts[5]], [sh, w / 2, 0]],
          [[ap, pts[7], pts[6]], [0, d / 2, sh]],
          [[ap, pts[4], pts[7]], [-sh, w / 2, 0]],
        ];
        for (const [tri, ln] of sFaces) {
          const [nx, ny, nz] = toN(ln);
          pushTri(tri[0], tri[1], tri[2], nx, ny, nz, cRoof.r, cRoof.g, cRoof.b);
        }
      } else {
        // Snowy flat roof + small rooftop stair penthouse silhouette
        pushQuad(pts[7], pts[6], pts[5], pts[4], 0, 1, 0, 0.86, 0.90, 0.95);
      }
    };

    const palette = [0x768092, 0x838b9c, 0x6f788a, 0x8a868d];
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2 + (r() - 0.5) * 0.08;
      const dist = out + 158 + r() * 62;
      const w = 11 + r() * 14, d = 8 + r() * 9, h = 9 + r() * 17;
      const style = i % 3 === 0 ? 'flat' : 'gable';
      addBuilding(Math.cos(a) * dist, Math.sin(a) * dist, w, h, d, a + Math.PI * 0.5, palette[i % palette.length], style);
      if (i % 7 === 0) {
        addBuilding(Math.cos(a) * (dist + 4), Math.sin(a) * (dist + 4), 3.6, h + 9, 3.6, a, 0x6e7788, 'spire');
      } else if (style === 'flat' && r() < 0.6) {
        addBuilding(Math.cos(a) * dist, Math.sin(a) * dist, w * 0.34, h + 2.6, d * 0.42, a + Math.PI * 0.5, 0x6d7585, 'flat');
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.0 });
  if (city) {
    const hazeCol = fogUniforms ? fogUniforms.uFogColor : { value: new THREE.Color(map.env.fog[0]) };
    mat.onBeforeCompile = (s) => {
      s.uniforms.uBdHazeCol = hazeCol;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBdPos;\nvarying vec3 vBdNrm;')
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
          vBdPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vBdNrm = normalize(mat3(modelMatrix) * objectNormal);`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uBdHazeCol;\nvarying vec3 vBdPos;\nvarying vec3 vBdNrm;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          {
            float isWall = step(abs(vBdNrm.y), 0.25) * step(1.5, vBdPos.y) * step(length(vBdPos.xz), ${(out + 235).toFixed(1)});
            vec2 wg = vec2(dot(vBdPos.xz, normalize(vec2(-vBdNrm.z, vBdNrm.x) + 1e-5)) * 0.44, vBdPos.y * 0.38);
            vec2 wc = floor(wg), wf = fract(wg);
            float winBox = step(0.24, wf.x) * step(wf.x, 0.76) * step(0.22, wf.y) * step(wf.y, 0.78);
            float h = fract(sin(dot(wc, vec2(127.1, 311.7))) * 43758.5453);
            // Subtle dark window recesses break up flat wall silhouettes
            diffuseColor.rgb *= 1.0 - isWall * winBox * step(0.30, h) * 0.26;
            // Blend skyline gently into the cool twilight winter haze
            float hazeAmt = mix(0.24, 0.42, isWall);
            diffuseColor.rgb = mix(diffuseColor.rgb, uBdHazeCol, hazeAmt);
          }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          {
            float isWall = step(abs(vBdNrm.y), 0.25) * step(2.2, vBdPos.y) * step(length(vBdPos.xz), ${(out + 235).toFixed(1)});
            vec2 wg = vec2(dot(vBdPos.xz, normalize(vec2(-vBdNrm.z, vBdNrm.x) + 1e-5)) * 0.44, vBdPos.y * 0.38);
            vec2 wc = floor(wg), wf = fract(wg);
            float winBox = step(0.26, wf.x) * step(wf.x, 0.74) * step(0.24, wf.y) * step(wf.y, 0.76);
            float h = fract(sin(dot(wc, vec2(127.1, 311.7))) * 43758.5453);
            float lit = isWall * winBox * step(0.76, h);
            vec3 winCol = mix(vec3(0.95, 0.72, 0.36), vec3(0.78, 0.86, 0.98), step(0.93, h));
            totalEmissiveRadiance += winCol * lit * 0.32;
          }`);
    };
    mat.customProgramCacheKey = () => 'backdrop-city-skyline';
  }
  if (fogUniforms) patchHeightFog(mat, fogUniforms, 'backdrop-hf');
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  group.add(mesh);
  disposables.push(geo, mat);

  return {
    group,
    dispose() { disposables.forEach((d) => d.dispose()); },
  };
}

/**
 * GPU-animated rising smoke plumes (city chimneys, jungle campfires & grills) and waterfall spray mist.
 * Single draw call, zero per-frame JS work.
 */
export function createSmoke(map, fogUniforms) {
  const emitters = [];
  const { chimneys } = lookOf(map);
  for (const p of map.props) {
    if (chimneys && p.type === 'box' && p.mat === 'brick' && p.sx <= 0.95 && p.sz <= 0.95 && p.y >= 6.5) {
      // Smoking rooftop chimney
      emitters.push({ x: p.x, y: p.y + p.sy + 0.1, z: p.z, count: 14, rise: 7.5, spread: 1.6, size: 1.6, col: [0.85, 0.87, 0.92], speed: 0.16, alpha: 0.34 });
    } else if (p.type === 'campfire') {
      emitters.push({ x: p.x, y: p.y + 0.65, z: p.z, count: 14, rise: 6.2, spread: 1.1, size: 1.4, col: [0.78, 0.78, 0.76], speed: 0.22, alpha: 0.36 });
    } else if (p.type === 'grill') {
      emitters.push({ x: p.x, y: p.y + 1.05, z: p.z, count: 8, rise: 3.4, spread: 0.7, size: 0.9, col: [0.86, 0.86, 0.84], speed: 0.28, alpha: 0.3 });
    } else if (p.type === 'waterfall') {
      // Billowing mist spray at the plunge pool base of the waterfall
      for (let k = -1; k <= 1; k++) {
        emitters.push({ x: p.x + k * 2.4, y: p.y + 0.5, z: p.z + 1.6, count: 12, rise: 4.5, spread: 2.8, size: 3.8, col: [0.90, 0.96, 0.96], speed: 0.24, alpha: 0.34 });
      }
    }
  }
  const group = new THREE.Group();
  if (!emitters.length) return { group, update() {}, dispose() {} };

  const total = emitters.reduce((s, e) => s + e.count, 0);
  const pos = new Float32Array(total * 4 * 3);
  const off = new Float32Array(total * 4 * 2);
  const col = new Float32Array(total * 4 * 3);
  const params = new Float32Array(total * 4 * 4); // phase, rise, spread, size
  const extra = new Float32Array(total * 4 * 2);  // speed, alpha
  const indices = new Uint16Array(total * 6);
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const r = rng(303);

  let q = 0;
  for (const em of emitters) {
    for (let i = 0; i < em.count; i++) {
      const phase = i / em.count + r() * 0.08;
      const sx = em.x + (r() - 0.5) * 0.35;
      const sz = em.z + (r() - 0.5) * 0.35;
      for (let c = 0; c < 4; c++) {
        const v = q * 4 + c;
        pos[v * 3] = sx; pos[v * 3 + 1] = em.y; pos[v * 3 + 2] = sz;
        off[v * 2] = corners[c][0]; off[v * 2 + 1] = corners[c][1];
        col[v * 3] = em.col[0]; col[v * 3 + 1] = em.col[1]; col[v * 3 + 2] = em.col[2];
        params[v * 4] = phase; params[v * 4 + 1] = em.rise; params[v * 4 + 2] = em.spread; params[v * 4 + 3] = em.size * (0.8 + r() * 0.4);
        extra[v * 2] = em.speed; extra[v * 2 + 1] = em.alpha;
      }
      const b = q * 4;
      indices.set([b, b + 1, b + 2, b, b + 2, b + 3], q * 6);
      q++;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aOffset', new THREE.BufferAttribute(off, 2));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aParam', new THREE.BufferAttribute(params, 4));
  geo.setAttribute('aExtra', new THREE.BufferAttribute(extra, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));

  const uTime = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime,
      uFogColor: fogUniforms ? fogUniforms.uFogColor : { value: new THREE.Color(map.env.fog[0]) },
      uFogFar: fogUniforms ? fogUniforms.uFogFar : { value: map.env.fog[2] },
      uFogEvent: fogUniforms ? fogUniforms.uFogEvent : { value: 0 },
    },
    vertexShader: `
      attribute vec2 aOffset;
      attribute vec3 aColor;
      attribute vec4 aParam;
      attribute vec2 aExtra;
      uniform float uTime;
      uniform float uFogFar;
      uniform float uFogEvent;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vFog;
      void main() {
        float life = fract(aParam.x + uTime * aExtra.x);
        vec3 wp = position;
        // Drift upward and curl gently with wind
        wp.y += life * aParam.y;
        wp.x += (life * life * aParam.z) + sin(uTime * 0.9 + aParam.x * 12.0 + life * 4.0) * 0.45 * life;
        wp.z += (life * aParam.z * 0.5) + cos(uTime * 0.7 + aParam.x * 9.0 + life * 3.0) * 0.35 * life;
        float size = aParam.w * (0.45 + life * 1.45);
        vec4 mv = modelViewMatrix * vec4(wp, 1.0);
        float ang = aParam.x * 6.28 + life * 1.6;
        float ca = cos(ang), sa = sin(ang);
        vec2 rotOff = vec2(aOffset.x * ca - aOffset.y * sa, aOffset.x * sa + aOffset.y * ca);
        mv.xy += rotOff * size * 0.5;
        gl_Position = projectionMatrix * mv;
        vUv = aOffset;
        vColor = aColor;
        float env = smoothstep(0.0, 0.18, life) * (1.0 - smoothstep(0.55, 1.0, life));
        float dist = max(-mv.z, 0.0);
        vFog = clamp(smoothstep(uFogFar * 0.25, uFogFar, dist) + uFogEvent * smoothstep(8.0, 26.0, dist), 0.0, 1.0);
        vAlpha = env * aExtra.y * smoothstep(1.2, 3.5, dist) * (1.0 - vFog * 0.85);
      }
    `,
    fragmentShader: `
      uniform vec3 uFogColor;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vFog;
      void main() {
        float r2 = dot(vUv, vUv);
        if (r2 > 1.0) discard;
        float puff = pow(1.0 - r2, 2.2);
        vec3 c = mix(vColor, uFogColor, vFog * 0.7);
        gl_FragColor = vec4(c, puff * vAlpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  group.add(mesh);

  return {
    group,
    update(t) { uTime.value = t; },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

/**
 * Flock of stylized flapping birds gliding overhead in smooth circular orbits.
 * Single draw call, animated entirely in vertex shader (zero per-frame JS work).
 */
export function createBirds(map, fogUniforms) {
  const count = 22, r = rng(512);
  // One bird = 2 triangular wings (6 vertices)
  const pos = new Float32Array(count * 6 * 3);
  const wing = new Float32Array(count * 6);
  const orbit = new Float32Array(count * 6 * 4); // radius, height, speed, phase
  const center = new Float32Array(count * 6 * 2);

  // Local bird vertices: left wing & right wing facing +Z
  const local = [
    [0, 0, 0.28, 0], [-0.58, 0.04, -0.08, 1], [0, 0, -0.22, 0],
    [0, 0, 0.28, 0], [0, 0, -0.22, 0], [0.58, 0.04, -0.08, 1],
  ];

  for (let i = 0; i < count; i++) {
    const rad = 18 + r() * 44;
    const h = 25 + r() * 18;
    const spd = (0.14 + r() * 0.14) * (i % 2 ? 1 : -1);
    const ph = r() * 6.283;
    const cx = (r() - 0.5) * 45, cz = (r() - 0.5) * 45;
    const sc = 0.75 + r() * 0.55;
    for (let k = 0; k < 6; k++) {
      const v = i * 6 + k;
      pos[v * 3] = local[k][0] * sc;
      pos[v * 3 + 1] = local[k][1] * sc;
      pos[v * 3 + 2] = local[k][2] * sc;
      wing[v] = local[k][3];
      orbit[v * 4] = rad; orbit[v * 4 + 1] = h; orbit[v * 4 + 2] = spd; orbit[v * 4 + 3] = ph;
      center[v * 2] = cx; center[v * 2 + 1] = cz;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aWing', new THREE.BufferAttribute(wing, 1));
  geo.setAttribute('aOrbit', new THREE.BufferAttribute(orbit, 4));
  geo.setAttribute('aCenter', new THREE.BufferAttribute(center, 2));

  const uTime = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime,
      uColor: { value: new THREE.Color(lookOf(map).birds) },
      uFogColor: fogUniforms ? fogUniforms.uFogColor : { value: new THREE.Color(map.env.fog[0]) },
      uFogFar: fogUniforms ? fogUniforms.uFogFar : { value: map.env.fog[2] },
      uFogEvent: fogUniforms ? fogUniforms.uFogEvent : { value: 0 },
    },
    vertexShader: `
      attribute float aWing;
      attribute vec4 aOrbit;
      attribute vec2 aCenter;
      uniform float uTime;
      uniform float uFogFar;
      uniform float uFogEvent;
      varying float vFog;
      varying float vWing;
      void main() {
        float ang = aOrbit.w + uTime * aOrbit.z;
        float ca = cos(ang), sa = sin(ang);
        float dirSign = aOrbit.z >= 0.0 ? 1.0 : -1.0;
        // Tangent heading along circular orbit
        vec2 fwd = vec2(-sa * dirSign, ca * dirSign);
        vec2 right = vec2(fwd.y, -fwd.x);
        // Periodic flap + glide cycle
        float glide = smoothstep(-0.2, 0.5, sin(uTime * 0.7 + aOrbit.w * 2.0));
        float flap = sin(uTime * 9.5 + aOrbit.w * 5.0) * (0.28 * glide + 0.06);
        vec3 lp = position;
        lp.y += aWing * flap;
        vec3 wp = vec3(
          aCenter.x + ca * aOrbit.x + right.x * lp.x + fwd.x * lp.z,
          aOrbit.y + sin(uTime * 0.6 + aOrbit.w) * 1.4 + lp.y,
          aCenter.y + sa * aOrbit.x + right.y * lp.x + fwd.y * lp.z
        );
        vec4 mv = modelViewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mv;
        float dist = max(-mv.z, 0.0);
        vFog = clamp(max(smoothstep(uFogFar * 0.35, uFogFar, dist), smoothstep(10.0, 28.0, dist) * uFogEvent), 0.0, 1.0);
        vWing = aWing;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec3 uFogColor;
      varying float vFog;
      varying float vWing;
      void main() {
        vec3 c = mix(uColor * (0.85 + 0.3 * vWing), uFogColor, vFog);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;

  return {
    mesh,
    update(t) { uTime.value = t; },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

/**
 * Wrapping ambient particles around the camera:
 * 'snow' = gentle multi-size snowfall; 'fireflies' and 'pollen' = pulsing HDR golden-lime fireflies + sunlit pollen!
 */
export function createAir(kind) {
  const snow = kind === 'snow', pollen = kind === 'pollen';
  const n = snow ? 1100 : 340, B = 30, pos = new Float32Array(n * 3), seed = new Float32Array(n), r = rng(17);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = r() * B;
    pos[i * 3 + 1] = r() * B;
    pos[i * 3 + 2] = r() * B;
    seed[i] = r();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: snow ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uB: { value: B },
      uC: { value: new THREE.Color(snow ? 0xf6f9ff : pollen ? 0xffe9c0 : 0xffe478) },
      uV: { value: new THREE.Vector3(snow ? 0.65 : 0.22, snow ? -1.15 : 0.14, snow ? 0.35 : 0.18) },
    },
    vertexShader: `
      attribute float aSeed;
      uniform float uTime, uB;
      uniform vec3 uV;
      varying float vA;
      varying float vGlow;
      void main() {
        vec3 p = position + uV * uTime * (0.7 + aSeed * 0.6);
        p.x += sin(uTime * (0.75 + aSeed * 0.6) + position.y * 2.5 + aSeed * 6.28) * ${snow ? '0.55' : '0.85'};
        p.z += cos(uTime * (0.65 + aSeed * 0.5) + position.x * 2.1 + aSeed * 6.28) * ${snow ? '0.40' : '0.75'};
        ${snow ? '' : 'p.y += sin(uTime * 1.4 + aSeed * 12.0) * 0.45;'}
        p = mod(p - cameraPosition, uB) - uB * 0.5;
        vec4 v = viewMatrix * vec4(p + cameraPosition, 1.0);
        float dist = length(p);
        vA = smoothstep(uB * 0.5, uB * 0.22, dist) * smoothstep(0.6, 2.2, dist);
        // Fireflies gently pulse in HDR brightness so they catch bloom
        vGlow = ${snow ? '1.0' : pollen ? '0.32' : '0.45 + 1.45 * pow(0.5 + 0.5 * sin(uTime * (1.8 + aSeed * 2.6) + aSeed * 25.0), 3.0)'};
        gl_Position = projectionMatrix * v;
        gl_PointSize = (${snow ? '20.0 + aSeed * 16.0' : '16.0 + aSeed * 22.0'}) / max(-v.z, 0.5) + 1.0;
      }
    `,
    fragmentShader: `
      uniform vec3 uC;
      varying float vA;
      varying float vGlow;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float shape = ${snow ? 'smoothstep(0.5, 0.14, d)' : 'exp(-d * d * 18.0)'};
        gl_FragColor = vec4(uC * vGlow, shape * vA * ${snow ? '0.82' : '0.85'});
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Points(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, update(t) { mat.uniforms.uTime.value = t; }, dispose() { geo.dispose(); mat.dispose(); } };
}


/** Silhouettes behind everything: three ranges that get paler and bluer with the distance, their feet in the mist. One draw call. */
export function createHorizon(map, fogUniforms) {
  const kind = lookOf(map).horizon ?? 'hills', r = rng(4242), pos = [], tone = [], idx = [], out = map.half - 80, tau = Math.PI * 2;
  const wave = (a, list) => list.reduce((s, [n, ph, k]) => s + Math.sin(a * n + ph) * k, 0), peak = (a, n, ph, sharp) => (1 - Math.abs(((a * n / tau + ph) % 1 + 1) % 1 * 2 - 1)) ** sharp;
  const shapes = {
    alps: (a, l) => 46 + l * 34 + 60 * (peak(a, 7 + l, l * 0.37, 1.5) * 0.8 + peak(a, 17 - l, 0.2 + l, 1.2) * 0.45) + wave(a, [[41, 1, 3], [73, l, 2]]),
    town: (a, l) => 16 + l * 24 + (18 + l * 14) * (0.5 + 0.5 * wave(a, [[3, 0.7 + l, 0.5], [7, l * 2, 0.35], [13, 2, 0.2]])) + wave(a, [[61, l, 1], [97, 1, 0.8]]),
    jungle: (a, l) => 22 + l * 26 + (22 + l * 16) * (0.5 + 0.5 * wave(a, [[4, l, 0.5], [9, 1 + l, 0.4]])) + Math.abs(wave(a, [[90, l, 3], [143, 2, 2.4]])) + (l === 2 ? 95 * Math.max(0, 1 - Math.abs(a - 3.9) * 5.5) ** 0.8 * (Math.abs(a - 3.9) < 0.028 ? 0.86 : 1) : 0),
    hills: (a, l) => 12 + l * 20 + (16 + l * 13) * (0.5 + 0.5 * wave(a, [[3, l + 0.5, 0.55], [8, l * 3, 0.35]])) + (l < 1 ? Math.abs(wave(a, [[110, l, 2], [167, 2, 1.7]])) : 0),
    // Open sea in the south (+z): only islands far out
    coast: (a, l) => { const south = Math.sin(a) > 0.1 ? Math.min(1, (Math.sin(a) - 0.1) * 5) : 0; return (12 + l * 18 + (16 + l * 12) * (0.5 + 0.5 * wave(a, [[3, l, 0.5], [8, l * 2, 0.4]])) + Math.abs(wave(a, [[120, l, 1.6]]))) * (1 - south) + south * (l === 1 ? 26 * peak(a, 5, 0.35, 5) + 15 * peak(a, 9, 0.1, 7) - 2 : -2); },
  };
  const put = (x, y, z, up, l) => { pos.push(x, y, z); tone.push(up, l); return pos.length / 3 - 1; };
  for (let l = 0; l < 3; l++) {
    const R = out + 380 + l * 130, n = 420;
    let last = null;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * tau, h = shapes[kind](a === tau ? 0 : a, l), x = Math.cos(a) * R, z = Math.sin(a) * R, q = [put(x, -14, z, 0, l), put(x, h, z, 1, l)];
      if (last) idx.push(last[0], q[0], q[1], last[0], q[1], last[1]);
      last = q;
    }
    if (kind === 'town' || (kind === 'hills' && l < 2)) for (let i = 0; i < (kind === 'town' ? 46 : 14); i++) { // roofs, towers and chimneys on the first range
      const a = r() * tau, w = 5 + r() * 14, base = shapes[kind](a, l) - 3, h = base + (r() < 0.16 ? 26 + r() * 16 : 6 + r() * 13), slim = h - base > 24, d = slim ? 3 : w, c = Math.cos(a), s = Math.sin(a), P = (e, y) => put(c * (R - 1) - s * e, y, s * (R - 1) + c * e, 0.95, l);
      const A = P(-d, base - 8), B = P(d, base - 8), C = P(d, h), D = P(-d, h); idx.push(A, B, C, A, C, D);
      if (slim || r() < 0.5) { const T = P(0, h + (slim ? 12 : d * 0.5)); idx.push(D, C, T); }
    }
    if (kind === 'coast' && l === 1) for (const a of [0.9, 1.35, 1.9, 2.3]) { const c = Math.cos(a), s = Math.sin(a), k = 0.8 + r() * 0.6, P = (e, y) => put(c * (R - 60) - s * e * k, y * k, s * (R - 60) + c * e * k, 1.6, 0); for (const t of [[[-9, 1], [9, 1], [7, -2], [-7, -2]], [[-1, 2], [8, 2], [-1, 22]], [[-2, 3], [-8, 3], [-2, 18]]]) { const v = t.map(([e, y]) => P(e, y)); idx.push(v[0], v[1], v[2]); if (v[3]) idx.push(v[0], v[2], v[3]); } }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('tone', new THREE.Float32BufferAttribute(tone, 2)); geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uFogC: fogUniforms.uFogColor, uFogEvent: fogUniforms.uFogEvent, uSun: { value: new THREE.Vector3(...map.env.sun).normalize() }, uSunC: { value: new THREE.Color(map.env.sunColor) }, uTop: { value: new THREE.Color(map.env.sky[0]) }, uTint: { value: new THREE.Color(lookOf(map).far ?? 0x5b6f86) } },
    vertexShader: 'attribute vec2 tone; varying vec2 vT; varying vec3 vD; void main(){ vT = tone; vec4 w = modelMatrix * vec4(position, 1.); vD = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 uFogC, uSun, uSunC, uTop, uTint; uniform float uFogEvent; varying vec2 vT; varying vec3 vD;
      void main(){
        vec3 d = normalize(vD); float l = vT.y;
        vec3 body = mix(uTint, mix(uTop, uFogC, .45), .22 + l * .24); // the farther, the more of the sky
        float air = clamp(.42 + l * .15 - smoothstep(0., 1., vT.x) * .30, 0., .95), s = max(dot(d, uSun), 0.);
        vec3 col = mix(body, uFogC, air) + uSunC * pow(s, 8.) * .22;
        gl_FragColor = vec4(mix(col, uFogC, clamp(uFogEvent * 1.2, 0., 1.)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = -9;
  return { mesh, tints: ['uSunC', 'uTop', 'uTint'].map((k) => mat.uniforms[k].value), dispose() { geo.dispose(); mat.dispose(); } };
}
