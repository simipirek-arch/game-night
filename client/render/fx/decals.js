// Marks on the world: bullet holes, scorches, cuts tyre tracks and footprints. Three ring buffers in one instanced draw call.
import * as THREE from 'three';
import { CELLS, COLUMNS, ROWS } from './atlas.js';

const HOLES = 200, TRACKS = 260, PRINTS = 160, TOTAL = HOLES + TRACKS + PRINTS;
const STAY = 40, FADE = 6; // seconds

const VERTEX = `
attribute vec4 iPos, iNor, iTan; attribute vec2 iSize; attribute vec3 iCol; uniform float uTime;
varying vec2 vUv; varying vec4 vCol; varying float vDepth;
void main() {
  vec3 b = cross(iNor.xyz, iTan.xyz);
  float age = uTime - iPos.w, alive = iSize.x > 0.0 && age < ${STAY + FADE}.0 ? 1.0 : 0.0;
  vec4 mv = viewMatrix * vec4(iPos.xyz + iNor.xyz * 0.012 + (b * position.x * iSize.x + iTan.xyz * position.y * iSize.y) * alive, 1.0);
  vDepth = -mv.z;
  vUv = (vec2(mod(iNor.w, ${COLUMNS}.0), floor(iNor.w / ${COLUMNS}.0)) + (position.xy + 0.5) * 0.94 + 0.03) / vec2(${COLUMNS}.0, ${ROWS}.0);
  vCol = vec4(iCol, iTan.w * (1.0 - smoothstep(${STAY}.0, ${STAY + FADE}.0, age)));
  gl_Position = projectionMatrix * mv;
}`;
const FRAGMENT = `
uniform sampler2D atlas; uniform vec3 uSunColor, uSky, uGround, fogColor; uniform float fogNear, fogFar;
varying vec2 vUv; varying vec4 vCol; varying float vDepth;
void main() {
  vec4 tex = texture2D(atlas, vUv);
  float alpha = tex.a * vCol.a;
  if (alpha < 0.01) discard;
  vec3 color = vCol.rgb * tex.r * 1.8 * (uSky * 0.6 + uGround * 0.4 + uSunColor * 0.45);
  gl_FragColor = vec4(mix(color, fogColor, smoothstep(fogNear, fogFar, vDepth)), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** kind -> [cell, colour, size] */
const KINDS = {
  stone: ['holeStone', 0x8a8780, 0.17], metal: ['holeMetal', 0x9aa0a6, 0.12], wood: ['holeWood', 0xc79a62, 0.16],
  dirt: ['holeSoft', 0x4d3822, 0.22], snow: ['holeSoft', 0x9fb2c8, 0.26], sand: ['holeSoft', 0xa08858, 0.22], grass: ['holeSoft', 0x4a4326, 0.2],
  asphalt: ['holeStone', 0x5a5c60, 0.15], scorch: ['scorch', 0x2b2520, 1], cut: ['cut', 0xb0a494, 0.7],
};

export class Decals {
  constructor(scene, texture, light) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute('position', q.attributes.position);
    const add = (name, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(TOTAL * size), size).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.pos = add('iPos', 4); this.nor = add('iNor', 4); this.tan = add('iTan', 4); this.size = add('iSize', 2); this.col = add('iCol', 3);
    this.all = [this.pos, this.nor, this.tan, this.size, this.col];
    g.instanceCount = TOTAL;
    this.time = { value: 0 };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { atlas: { value: texture }, uTime: this.time, ...light.uniforms },
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide,
    }));
    this.mesh.name = 'fx-decals'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
    scene.add(this.mesh);
    this.hole = 0; this.track = 0; this.print = 0; this.dirty = true; this.until = 0;
  }

  /** p, n, t: Vector3 point, normal and long axis (perpendicular to n). */
  #put(i, p, n, t, cell, w, l, hex, alpha) {
    this.pos.setXYZW(i, p.x, p.y, p.z, this.time.value);
    this.nor.setXYZW(i, n.x, n.y, n.z, CELLS[cell][0]);
    this.tan.setXYZW(i, t.x, t.y, t.z, alpha);
    this.size.setXY(i, w, l);
    _color.setHex(hex); this.col.setXYZ(i, _color.r, _color.g, _color.b);
    this.dirty = true; this.until = this.time.value + STAY + FADE;
  }
  mark(p, n, kind, scale = 1) {
    const [cell, hex, size] = KINDS[kind] ?? KINDS.stone, s = size * scale * (0.85 + Math.random() * 0.3), a = Math.random() * 6.283;
    _t.set(Math.cos(a), Math.sin(a), 0.3); _t.addScaledVector(n, -_t.dot(n));
    if (_t.lengthSq() < 0.05) _t.set(0, 0.3, 1).addScaledVector(n, -(n.y * 0.3 + n.z));
    this.#put(this.hole++ % HOLES, p, n, _t.normalize(), cell, s, s, hex, 1);
  }
  /** A piece of a tyre track from a to b. */
  skid(a, b, n, width, hex, alpha) {
    _t.subVectors(b, a);
    const l = _t.length();
    if (l < 0.02) return;
    _t.divideScalar(l); _p.addVectors(a, b).multiplyScalar(0.5);
    this.#put(HOLES + this.track++ % TRACKS, _p, n, _t, 'skid', width, l * 1.06, hex, alpha);
  }
  /** Footprint at (x, y, z), toes towards (dx, dz). cell 'boot' | 'paw' */
  step(x, y, z, n, dx, dz, cell, size, hex, alpha) {
    _p.set(x, y, z); _t.set(-dx, 0, -dz).addScaledVector(n, dx * n.x + dz * n.z);
    if (_t.lengthSq() > 0.01) this.#put(HOLES + TRACKS + this.print++ % PRINTS, _p, n, _t.normalize(), cell, size, size * (cell === 'boot' ? 1.25 : 1), hex, alpha);
  }
  update(dt) {
    this.time.value += dt;
    this.mesh.visible = this.time.value < this.until;
    if (this.dirty) { this.dirty = false; for (const a of this.all) a.needsUpdate = true; }
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
const _t = new THREE.Vector3(), _p = new THREE.Vector3(), _color = new THREE.Color();
