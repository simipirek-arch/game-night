// Procedural atmospheric sky dome, PMREM environment bake, texel-snapped sun shadows,
// wall-safe lamp halos & ground pools, distant skyline/mountains, animated chimney/campfire/waterfall smoke,
// circling flapping birds, and snowfall/fireflies.
import * as THREE from 'three';
import { rng } from '../../../shared/rng.js';
import { patchHeightFog } from './fog.js';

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

      // Layered stylized clouds with sunlit silver lining
      if (d.y > 0.01 && fogCover < 0.99) {
        vec2 p = d.xz / (y + 0.16);
        float n = fbm(p * 0.85 + uTime * 0.006);
        float n2 = fbm(p * 0.85 + uSun.xz * 0.22 + uTime * 0.006);
        float cl = smoothstep(0.45, 0.74, n) * smoothstep(0.02, 0.22, d.y);
        float lit = clamp((n - n2) * 1.6 + 0.55, 0.18, 1.0);
        vec3 cloudDark = mix(uHor * 0.72, uTop * 0.78, 0.45);
        vec3 cloudBright = mix(vec3(1.05), uSunC * 1.15, 0.35) + uSunC * pow(s, 4.0) * 0.35;
        vec3 cc = mix(cloudDark, cloudBright, lit);
        col = mix(col, cc, cl * 0.82 * (1.0 - fogCover));
      }

      // Crisp HDR sun disc (disappears completely in thick fog event)
      float sunDisc = smoothstep(0.9992, 0.9997, s) * ${forEnv ? '2.2' : '4.5'} * (1.0 - fogCover);
      col += uSunC * sunDisc;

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
  const city = map.id === 'city';
  const group = new THREE.Group();
  const disposables = [];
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
        if (j === 0) { rad = ring.r0; y = ring.baseY; tCol = 0.0; }
        else if (j === 1) { rad = ring.r0 + (ring.r1 - ring.r0) * 0.36; y = ring.baseY + (peakH - ring.baseY) * 0.65; tCol = 0.48; }
        else if (j === 2) { rad = ring.r0 + (ring.r1 - ring.r0) * 0.68; y = peakH; tCol = 1.0; }
        else { rad = ring.r1; y = ring.baseY - 8; tCol = 0.2; }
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

  // City distant skyline silhouettes (tower blocks, church spires, factory chimneys) merged into the same geometry
  if (city) {
    const addBox = (cx, cz, w, h, d, ry, hex) => {
      cTmp.setHex(hex);
      const co = Math.cos(ry), si = Math.sin(ry);
      const pts = [
        [-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2],
        [-w / 2, h, -d / 2], [w / 2, h, -d / 2], [w / 2, h, d / 2], [-w / 2, h, d / 2],
      ].map(([x, y, z]) => [cx + x * co + z * si, y - 1, cz + z * co - x * si]);
      const faces = [[4, 5, 1, 0], [5, 6, 2, 1], [6, 7, 3, 2], [7, 4, 0, 3], [7, 6, 5, 4]];
      for (const f of faces) {
        const b = vOff;
        const isTop = f[0] === 7 && f[1] === 6;
        for (const k of f) {
          pos.push(pts[k][0], pts[k][1], pts[k][2]);
          nor.push(0, isTop ? 1 : 0.4, 0);
          col.push(isTop ? 0.9 : cTmp.r, isTop ? 0.93 : cTmp.g, isTop ? 0.97 : cTmp.b);
          vOff++;
        }
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    };
    const palette = [0x8b95a6, 0x9aa0ad, 0x868c9a, 0xa29d9c];
    for (let i = 0; i < 42; i++) {
      const a = (i / 42) * Math.PI * 2 + (r() - 0.5) * 0.08;
      const dist = 132 + r() * 48;
      const w = 10 + r() * 14, d = 8 + r() * 10, h = 10 + r() * 20;
      addBox(Math.cos(a) * dist, Math.sin(a) * dist, w, h, d, a, palette[i % palette.length]);
      if (i % 7 === 0) addBox(Math.cos(a) * dist, Math.sin(a) * dist, 2.2, h + 16, 2.2, a, 0x7c8492); // spire / chimney
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.0 });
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
  const city = map.id === 'city';
  for (const p of map.props) {
    if (city && p.type === 'box' && p.mat === 'brick' && p.sx <= 0.95 && p.sz <= 0.95 && p.y >= 6.5) {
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
  const count = 22, city = map.id === 'city', r = rng(512);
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
    const h = (city ? 26 : 24) + r() * 18;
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
      uColor: { value: new THREE.Color(city ? 0x242832 : 0x2c3624) },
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
 * city = gentle multi-size snowfall; jungle = pulsing HDR golden-lime fireflies + sunlit pollen!
 */
export function createAir(kind) {
  const snow = kind === 'city';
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
      uC: { value: new THREE.Color(snow ? 0xf6f9ff : 0xffe478) },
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
        vGlow = ${snow ? '1.0' : '0.45 + 1.45 * pow(0.5 + 0.5 * sin(uTime * (1.8 + aSeed * 2.6) + aSeed * 25.0), 3.0)'};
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
