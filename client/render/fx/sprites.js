// All soft and glowing particles in one draw call: camera-facing puffs, stretched sparks and tracers, flat rings.
// Premultiplied alpha lets lit smoke and additive fire share the same mesh; everything is sorted by depth.
import * as THREE from 'three';
import { CELLS, COLUMNS, ROWS } from './atlas.js';
import { random } from './shared.js';

const CAPACITY = 1024;
export const STREAK = 1, FLAT = 2, BOLT = 3; // STREAK follows the velocity, BOLT has a fixed direction and length

const VERTEX = `
attribute vec4 iPos; attribute vec4 iDir; attribute vec4 iTex; attribute vec4 iCol;
varying vec2 vUv; varying vec2 vC; varying vec4 vCol; varying vec3 vInfo; varying float vDepth;
void main() {
  vec2 c = position.xy;
  float s = sin(iTex.y), k = cos(iTex.y);
  vec2 q = vec2(c.x * k - c.y * s, c.x * s + c.y * k);
  vec4 mv;
  if (iDir.w > 0.0) {
    mv = viewMatrix * vec4(iPos.xyz, 1.0);
    vec3 d = mat3(viewMatrix) * iDir.xyz;
    vec3 side = cross(d, mv.xyz + d * iDir.w * 0.5);
    mv.xyz += d * iDir.w * (c.y + 0.5) + side / max(length(side), 1e-4) * c.x * iPos.w;
  } else if (iDir.w < 0.0) {
    vec3 n = iDir.xyz, t = normalize(abs(n.y) > 0.9 ? cross(n, vec3(1.0, 0.0, 0.0)) : cross(n, vec3(0.0, 1.0, 0.0)));
    mv = viewMatrix * vec4(iPos.xyz + (t * q.x + cross(n, t) * q.y) * iPos.w, 1.0);
  } else {
    mv = viewMatrix * vec4(iPos.xyz, 1.0);
    mv.xy += q * iPos.w;
  }
  vDepth = -mv.z;
  vec2 cell = vec2(mod(iTex.x, ${COLUMNS}.0), floor(iTex.x / ${COLUMNS}.0));
  vUv = (cell + (c + 0.5) * 0.96 + 0.02) / vec2(${COLUMNS}.0, ${ROWS}.0);
  vC = iDir.w == 0.0 ? q * 2.0 : c * 0.5;
  // Clouds right in front of the eyes fade instead of filling the screen.
  float close = iCol.w > 0.0 && iDir.w == 0.0 ? smoothstep(0.25, 0.4 + iPos.w * 0.7, vDepth) : 1.0;
  vCol = iCol; vInfo = vec3(iTex.z * close, iTex.w, iCol.w);
  gl_Position = projectionMatrix * mv;
}`;
const FRAGMENT = `
uniform sampler2D atlas; uniform vec3 uSun, uSunColor, uSky, uGround, fogColor; uniform float fogNear, fogFar;
varying vec2 vUv; varying vec2 vC; varying vec4 vCol; varying vec3 vInfo; varying float vDepth;
void main() {
  vec4 tex = texture2D(atlas, vUv);
  float alpha = tex.a * vInfo.x;
  if (alpha < 0.004) discard;
  float detail = tex.r * 1.8;
  vec3 n = normalize(vec3(vC + (detail - 0.8) * 0.5, sqrt(max(0.05, 1.0 - dot(vC, vC)))));
  vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, sun = (viewMatrix * vec4(uSun, 0.0)).xyz;
  float wrap = max(0.0, dot(n, sun) * 0.6 + 0.4), back = max(0.0, -sun.z) * (1.0 - alpha) * 0.5;
  vec3 light = mix(uGround, uSky, dot(n, up) * 0.5 + 0.5) + uSunColor * (wrap + back);
  vec3 color = vCol.rgb * mix(vec3(0.55 + detail * 0.75), light * (0.6 + detail * 0.5), vInfo.z);
  float fog = smoothstep(fogNear, fogFar, vDepth);
  color = mix(color, fogColor, fog * (1.0 - vInfo.y));
  gl_FragColor = vec4(color, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * alpha * (1.0 - fog * vInfo.y), alpha * (1.0 - vInfo.y));
}`;

// Particle record
export const PX = 0, PY = 1, PZ = 2, VX = 3, VY = 4, VZ = 5, AGE = 6, LIFE = 7, SIZE = 8, GROW = 9, DRAG = 10, GRAVITY = 11, ROT = 12, SPIN = 13,
  CELL = 14, MODE = 15, LENGTH = 16, ALPHA = 17, FADE_IN = 18, C0 = 19, C1 = 22, HEAT = 25, ADD = 26, LIT = 27, DX = 28, DY = 29, DZ = 30, FLOOR = 31;
const STRIDE = 32;

export class Sprites {
  constructor(scene, texture, light) {
    this.data = new Float32Array(CAPACITY * STRIDE);
    this.count = 0; this.cursor = 0;
    this.order = new Uint32Array(CAPACITY);
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute('position', q.attributes.position);
    this.attributes = ['iPos', 'iDir', 'iTex', 'iCol'].map((name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    });
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { atlas: { value: texture }, ...light.uniforms },
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendEquation: THREE.AddEquation, side: THREE.DoubleSide,
    }));
    this.mesh.name = 'fx-sprites'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 20;
    scene.add(this.mesh);
  }

  /** Starts a particle and returns its offset in `data`; when full, the existing ones are recycled in turn. */
  spawn(p, cell, life, size) {
    const index = this.count < CAPACITY ? this.count++ : this.cursor++ % CAPACITY, o = index * STRIDE, d = this.data;
    d.fill(0, o, o + STRIDE);
    d[o + PX] = p.x; d[o + PY] = p.y; d[o + PZ] = p.z; d[o + LIFE] = life; d[o + SIZE] = size;
    const list = CELLS[cell];
    d[o + CELL] = list[(Math.random() * list.length) | 0]; d[o + ROT] = random(0, 6.283); d[o + ALPHA] = 1; d[o + FLOOR] = -1e9;
    return o;
  }
  velocity(o, x, y, z) { const d = this.data; d[o + VX] = x; d[o + VY] = y; d[o + VZ] = z; }
  /** Matter lit by the scene. */
  matter(o, hex, alpha = 1) { const d = this.data; COLOR.setHex(hex).toArray(d, o + C1); d.copyWithin(o + C0, o + C1, o + C1 + 3); d[o + LIT] = 1; d[o + ALPHA] = alpha; }
  /** Light: additive colour times `power` (> 1 blooms) that turns from hot to warm. */
  light(o, hot, warm, power = 1) { const d = this.data; COLOR.setHex(hot).multiplyScalar(power).toArray(d, o + C0); COLOR.setHex(warm).multiplyScalar(power).toArray(d, o + C1); d[o + ADD] = 1; }
  /** Fire that burns out to smoke: `part` = share of the life during which it glows. */
  burning(o, hot, soot, power, part) {
    const d = this.data;
    COLOR.setHex(hot).multiplyScalar(power).toArray(d, o + C0); COLOR.setHex(soot).toArray(d, o + C1);
    d[o + HEAT] = part; d[o + ADD] = 0.85; d[o + LIT] = 1;
  }
  direct(o, mode, dir, length = 0) { const d = this.data; d[o + MODE] = mode; d[o + DX] = dir.x; d[o + DY] = dir.y; d[o + DZ] = dir.z; d[o + LENGTH] = length; }

  update(dt, camera) {
    const d = this.data, e = camera.matrixWorld.elements, cx = e[12], cy = e[13], cz = e[14], fx = -e[8], fy = -e[9], fz = -e[10], order = this.order;
    for (let i = 0; i < this.count; i++) {
      const o = i * STRIDE;
      d[o + AGE] += dt;
      while (d[o + AGE] >= d[o + LIFE]) { // replace by the last living one
        this.count--;
        if (i >= this.count) break;
        d.copyWithin(o, this.count * STRIDE, (this.count + 1) * STRIDE);
        d[o + AGE] += dt;
      }
      if (i >= this.count) break;
      const slow = Math.exp(-d[o + DRAG] * dt);
      d[o + VX] *= slow; d[o + VZ] *= slow; d[o + VY] = d[o + VY] * slow - d[o + GRAVITY] * dt;
      d[o + PX] += d[o + VX] * dt; d[o + PY] += d[o + VY] * dt; d[o + PZ] += d[o + VZ] * dt;
      if (d[o + PY] < d[o + FLOOR]) { d[o + PY] = d[o + FLOOR]; d[o + VY] = Math.abs(d[o + VY]) * 0.4; d[o + VX] *= 0.7; d[o + VZ] *= 0.7; }
      d[o + ROT] += d[o + SPIN] * dt;
      const depth = (d[o + PX] - cx) * fx + (d[o + PY] - cy) * fy + (d[o + PZ] - cz) * fz;
      order[i] = ((65535 - Math.min(65535, Math.max(0, depth * 100))) << 16 | i) >>> 0;
    }
    const n = this.count;
    order.fill(0xffffffff, n);
    order.sort();
    const pos = this.attributes[0].array, dir = this.attributes[1].array, tex = this.attributes[2].array, col = this.attributes[3].array;
    for (let i = 0; i < n; i++) {
      const o = (order[i] & 0xffff) * STRIDE, w = i * 4, t = d[o + AGE] / d[o + LIFE], mode = d[o + MODE], grow = 1 - (1 - t) * (1 - t);
      pos[w] = d[o + PX]; pos[w + 1] = d[o + PY]; pos[w + 2] = d[o + PZ];
      pos[w + 3] = d[o + SIZE] * (1 + d[o + GROW] * grow) * (mode === STREAK || mode === BOLT ? 1 - t * t : 1);
      if (mode === STREAK) {
        const x = d[o + VX], y = d[o + VY], z = d[o + VZ], l = Math.hypot(x, y, z) || 1;
        dir[w] = x / l; dir[w + 1] = y / l; dir[w + 2] = z / l; dir[w + 3] = Math.max(d[o + SIZE], d[o + LENGTH] * l);
      } else { dir[w] = d[o + DX]; dir[w + 1] = d[o + DY]; dir[w + 2] = d[o + DZ]; dir[w + 3] = mode === BOLT ? d[o + LENGTH] : mode === FLAT ? -1 : 0; }
      const heat = d[o + HEAT], cool = heat > 0 ? Math.min(1, t / heat) : t, glow = heat > 0 ? 1 - cool : 1, fadeIn = d[o + FADE_IN];
      tex[w] = d[o + CELL]; tex[w + 1] = d[o + ROT];
      tex[w + 2] = d[o + ALPHA] * Math.min(1, (1 - t) * (d[o + LIT] ? 1.6 : 2.5)) * (fadeIn > 0 ? Math.min(1, t / fadeIn) : 1);
      tex[w + 3] = d[o + ADD] * glow;
      const k = heat > 0 ? Math.sqrt(cool) : cool;
      for (let c = 0; c < 3; c++) col[w + c] = d[o + C0 + c] + (d[o + C1 + c] - d[o + C0 + c]) * k;
      col[w + 3] = d[o + LIT] * (heat > 0 ? cool : 1);
    }
    this.mesh.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    for (const a of this.attributes) { a.clearUpdateRanges(); if (n > 0) { a.addUpdateRange(0, n * 4); a.needsUpdate = true; } }
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
const COLOR = new THREE.Color();
