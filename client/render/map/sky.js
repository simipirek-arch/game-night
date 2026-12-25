// Procedural atmospheric sky dome, PMREM environment bake, texel-snapped sun shadows, lamp halos, drifting snow/pollen.
import * as THREE from 'three';
import { rng } from '../../../shared/rng.js';

const SKY_NOISE = `
  float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1.,0.)), f.x), mix(h2(i+vec2(0.,1.)), h2(i+vec2(1.,1.)), f.x), f.y); }
  float fbm(vec2 p){ return vn(p)*.5 + vn(p*2.1+3.)*.25 + vn(p*4.3+9.)*.15 + vn(p*9.1)*.1; }
`;

function skyFragment(forEnv) {
  return `
    uniform vec3 uTop, uHor, uGround, uFog, uSun, uSunC;
    uniform float uTime, uFogEvent;
    varying vec3 vD;
    ${SKY_NOISE}
    void main(){
      vec3 d = normalize(vD);
      float y = max(d.y, 0.0);
      float s = max(dot(d, uSun), 0.0);

      // Zenith-to-horizon atmospheric gradient with warm horizon band
      vec3 sky = mix(uHor, uTop, pow(smoothstep(0.0, 0.78, y), 0.68));
      // Warm Mie scattering halo around the sun
      vec3 mie = uSunC * (pow(s, 5.0) * 0.24 + pow(s, 36.0) * 0.42);
      sky += mie * (1.0 - uFogEvent * 0.72);

      // Soft horizon haze blend
      vec3 col = mix(uFog, sky, smoothstep(-0.02, 0.14 + uFogEvent * 0.35, d.y));
      ${forEnv ? `
      // Below the horizon, blend smoothly into ground bounce so downward-facing normals get realistic IBL
      col = mix(uGround, col, smoothstep(-0.35, 0.04, d.y));
      ` : ''}

      // Layered stylized clouds with sunlit silver lining
      if (d.y > 0.01) {
        vec2 p = d.xz / (y + 0.16);
        float n = fbm(p * 0.85 + uTime * 0.006);
        float n2 = fbm(p * 0.85 + uSun.xz * 0.22 + uTime * 0.006);
        float cl = smoothstep(0.45, 0.74, n) * smoothstep(0.02, 0.22, d.y);
        float lit = clamp((n - n2) * 1.6 + 0.55, 0.18, 1.0);
        vec3 cloudDark = mix(uHor * 0.72, uTop * 0.78, 0.45);
        vec3 cloudBright = mix(vec3(1.05), uSunC * 1.15, 0.35) + uSunC * pow(s, 4.0) * 0.35;
        vec3 cc = mix(cloudDark, cloudBright, lit);
        col = mix(col, cc, cl * 0.82 * (1.0 - uFogEvent * 0.65));
      }

      // Crisp HDR sun disc (clamped modestly in env bake to avoid specular fireflies)
      float sunDisc = smoothstep(0.9992, 0.9997, s) * ${forEnv ? '2.2' : '4.5'} * (1.0 - uFogEvent * 0.88);
      col += uSunC * sunDisc;

      // Thick fog event wraps the dome in soft mist
      col = mix(col, uFog, uFogEvent * 0.78);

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
    uTime: { value: 0 },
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
// Tight frustum at medium/high keeps shadows razor-sharp near the player; ultra widens coverage AND jumps to 4096.
const SHADOW_PRESETS = {
  low:    { cast: false, size: 1024, range: 32, bias: -0.00035, normalBias: 0.04, radius: 1.5 },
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

  // Orthonormal light-space basis for exact world-space texel snapping (eliminates shadow swimming)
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
      // Bias shadow frustum forward along view direction while keeping generous margin behind the player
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

/**
 * Soft warm halos around streetlamps, festive stars, torches, and campfires + warm ground light pools.
 * Rendered in at most 2 draw calls total (1 for aerial halos, 1 for ground pools), zero per-frame allocation.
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
    tmpColor.setHex(hex);
    const y = map.heightAt(x, z) + 0.035;
    pools.push({ x, y, z, radius, r: tmpColor.r * intensity, g: tmpColor.g * intensity, b: tmpColor.b * intensity });
  };

  let idx = 0;
  for (const p of map.props) {
    const phase = (idx++ * 1.618) % 6.283;
    if (p.type === 'lamp') {
      addHalo(p.x, p.y + 5.12, p.z, 3.8, 0xffd280, 1.35, 0.04, phase);
      addPool(p.x, p.z, 5.2, 0xffc46b, 0.24);
    } else if (p.type === 'xmasTree') {
      addHalo(p.x, p.y + (p.h || 15) + 0.4, p.z, 5.2, 0xffe48a, 1.6, 0.08, phase);
      addPool(p.x, p.z, 8.0, 0xffcc70, 0.22);
    } else if (p.type === 'crane') {
      addHalo(p.x, p.y + (p.h || 24) + 2.3, p.z, 2.4, 0xff3b28, 1.4, 0.35, phase);
    } else if (p.type === 'torch') {
      addHalo(p.x, p.y + 1.98, p.z, 2.1, 0xffa642, 1.35, 0.16, phase);
      addPool(p.x, p.z, 3.0, 0xff9a38, 0.22);
    } else if (p.type === 'campfire') {
      addHalo(p.x, p.y + 0.55, p.z, 2.8, 0xff9430, 1.4, 0.2, phase);
      addPool(p.x, p.z, 4.2, 0xff8c28, 0.28);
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
    const meta = new Float32Array(n * 4 * 3); // size, flicker, phase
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
          float size = aMeta.x * (1.0 + uFogEvent * 0.45);
          // Gently pull halo toward camera by 0.25m so lamp poles do not clip the center glow
          mvCenter.z += min(0.25, dist * 0.15);
          mvCenter.xy += aOffset * size * 0.5;
          gl_Position = projectionMatrix * mvCenter;
          vUv = aOffset;
          float pulse = 1.0 + sin(uTime * 5.2 + aMeta.z) * aMeta.y + sin(uTime * 11.7 + aMeta.z * 2.1) * aMeta.y * 0.4;
          vColor = aColor * pulse;
          float nearFade = smoothstep(0.8, 3.2, dist);
          float farFade = 1.0 - smoothstep(75.0 - uFogEvent * 38.0, 145.0 - uFogEvent * 75.0, dist);
          vFade = nearFade * farFade * (1.0 + uFogEvent * 0.25);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vColor;
        varying float vFade;
        void main() {
          float r2 = dot(vUv, vUv);
          if (r2 > 1.0) discard;
          float core = exp(-r2 * 16.0) * 0.52;
          float halo = exp(-r2 * 3.8) * 0.36;
          // Subtle soft cross-star flare
          float flare = exp(-abs(vUv.x) * 14.0 - abs(vUv.y) * 2.5) * 0.08 + exp(-abs(vUv.y) * 14.0 - abs(vUv.x) * 2.5) * 0.08;
          float edge = smoothstep(1.0, 0.35, r2);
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
          float falloff = exp(-r2 * 3.2) * smoothstep(1.0, 0.2, r2);
          float farFade = 1.0 - smoothstep(55.0 - uFogEvent * 25.0, 115.0 - uFogEvent * 55.0, vDist);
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

/** Particles in a box that wraps around the camera. */
export function createAir(kind) {
  const n = kind === 'city' ? 900 : 260, B = 28, pos = new Float32Array(n * 3), r = rng(17);
  for (let i = 0; i < n * 3; i++) pos[i] = r() * B;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const snow = kind === 'city';
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uB: { value: B },
      uC: { value: new THREE.Color(snow ? 0xffffff : 0xffeaa0) },
      uV: { value: new THREE.Vector3(snow ? 0.5 : 0.25, snow ? -1.1 : 0.12, 0.3) },
    },
    vertexShader: `uniform float uTime, uB; uniform vec3 uV; varying float vA; void main(){ vec3 p = position + uV * uTime; p.x += sin(uTime * .8 + position.y * 3.) * .4;
      p = mod(p - cameraPosition, uB) - uB * .5; vec4 v = viewMatrix * vec4(p + cameraPosition, 1.); vA = smoothstep(uB * .5, uB * .25, length(p)) * smoothstep(.6, 2., length(p)); gl_Position = projectionMatrix * v; gl_PointSize = ${snow ? '24.' : '22.'} / max(-v.z, .5) + 1.; }`,
    fragmentShader: `uniform vec3 uC; varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(uC, smoothstep(.5, .15, d) * vA * ${snow ? '.8' : '.55'});
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new THREE.Points(geo, mat); mesh.frustumCulled = false;
  return { mesh, update(t) { mat.uniforms.uTime.value = t; }, dispose() { geo.dispose(); mat.dispose(); } };
}
