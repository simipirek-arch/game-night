// Large maps in few draw calls: everything of one material lies in one geometry, cut into chunks (tile x class of size).
// Per camera only the chunks in view and near enough are drawn, all of them with one WebGL multi-draw.
import * as THREE from 'three';


/** Classes of size and how far they are drawn, in metres. */
/** FAR: stands in for medium things of the same tile where these are no longer drawn. */
export const SMALL = 0, MEDIUM = 1, BIG = 2, FAR = 3;
const REACH = [70, 150, Infinity, Infinity], SHADOW_REACH = [26, 60, 90, 0];
const FINE = 32, COARSE = 64; // tiles of small and medium things, of big ones
const BASE_FOV = Math.tan((60 * Math.PI) / 360);
/** How much nearer things look through a scope. */
export const zoomOf = (camera) => (camera.isPerspectiveCamera ? Math.min(4, Math.max(1, BASE_FOV / Math.tan((camera.fov * Math.PI) / 360))) : 1);

/** What of a map is in view: boxes [x0, y0, z0, x1, y1, z1] with a class, tested once per camera for all materials. */
export class ChunkSet {
  boxes = []; classes = []; scale = 1; views = [];
  add(box, cls) { this.boxes.push(box); this.classes.push(cls); return this.boxes.length - 1; }
  /** Uint8Array, 1 = draw this chunk. eye = the camera of the player, shadow = the camera of the light or null. */
  visible(eye, shadow) {
    const cam = shadow ?? eye, slot = shadow ? 1 : 0;
    const v = this.views[slot] ??= { on: null, m: new THREE.Matrix4(), key: new Float64Array(17), frustum: new THREE.Frustum(), box: new THREE.Box3() };
    v.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const e = v.m.elements, w = eye.matrixWorld.elements;
    let same = v.on?.length === this.boxes.length && v.key[16] === this.scale;
    for (let i = 0; i < 16; i++) if (v.key[i] !== e[i]) { same = false; v.key[i] = e[i]; }
    if (same) return v.on;
    v.key[16] = this.scale;
    if (v.on?.length !== this.boxes.length) v.on = new Uint8Array(this.boxes.length);
    v.frustum.setFromProjectionMatrix(v.m, cam.coordinateSystem ?? THREE.WebGLCoordinateSystem, cam.reversedDepth);
    const reach = shadow ? SHADOW_REACH : REACH, k = this.scale * (shadow ? 1 : zoomOf(eye)), x = w[12], y = w[13], z = w[14];
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i], far = this.classes[i] === FAR, r = reach[this.classes[i]] * k;
      const dx = Math.max(b[0] - x, 0, x - b[3]), dy = Math.max(b[1] - y, 0, y - b[4]), dz = Math.max(b[2] - z, 0, z - b[5]);
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > r * r || far && (shadow || d2 <= (REACH[MEDIUM] * k) ** 2)) { v.on[i] = 0; continue; }
      v.box.min.set(b[0], b[1], b[2]); v.box.max.set(b[3], b[4], b[5]);
      v.on[i] = v.frustum.intersectsBox(v.box) ? 1 : 0;
    }
    return v.on;
  }
}

let shared = null;
/** three.js knows multi-draws only as BatchedMesh, whose shader wants a matrix per draw: here all of them are the identity. */
function batchTextures() {
  if (shared) return shared;
  const matrices = new THREE.DataTexture(new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), 4, 1, THREE.RGBAFormat, THREE.FloatType);
  const ids = new THREE.DataTexture(new Uint32Array(64 * 64), 64, 64, THREE.RedIntegerFormat, THREE.UnsignedIntType);
  matrices.needsUpdate = ids.needsUpdate = true;
  shared = { matrices, ids, users: 0 };
  return shared;
}

/** Mesh drawn in pieces. select(camera, shadowCamera, push) calls push(start, count) in indices for each piece. */
export class ChunkMesh extends THREE.Mesh {
  isBatchedMesh = true; _multiDrawInstances = null; _colorsTexture = null; _multiDrawCount = 0;
  constructor(geometry, material, most, select) {
    super(geometry, material);
    const t = batchTextures(); t.users++;
    this._matricesTexture = t.matrices; this._indirectTexture = t.ids;
    this._multiDrawStarts = new Int32Array(most); this._multiDrawCounts = new Int32Array(most);
    this.frustumCulled = false;
    const bytes = geometry.index.array.BYTES_PER_ELEMENT;
    let end = -1;
    const push = (start, count) => {
      const n = this._multiDrawCount;
      if (start === end) this._multiDrawCounts[n - 1] += count; // neighbours in the buffer are one piece
      else { this._multiDrawStarts[n] = start * bytes; this._multiDrawCounts[n] = count; this._multiDrawCount++; }
      end = start + count;
    };
    this.pick = (camera, shadow) => { this._multiDrawCount = 0; end = -1; select(camera, shadow, push); };
  }
  onBeforeRender(renderer, scene, camera) { this.pick(camera, null); }
  onBeforeShadow(renderer, object, camera, shadowCamera) { this.pick(camera, shadowCamera); }
  dispose() {
    this.geometry.dispose();
    if (shared && --shared.users === 0) { shared.matrices.dispose(); shared.ids.dispose(); shared = null; }
  }
}

class Store {
  n = 0; polys = 0; f = new Float32Array(1 << 14); info = new Int32Array(1 << 10); // per vertex: position, normal, uv, colour (11); per polygon: chunk, corners
  room(v) { if ((this.n + v) * 11 > this.f.length) { const f = new Float32Array(this.f.length * 2); f.set(this.f); this.f = f; } if ((this.polys + 1) * 2 > this.info.length) { const i = new Int32Array(this.info.length * 2); i.set(this.info); this.info = i; } }
}
const LEAST = { glow: MEDIUM, sign: MEDIUM, ice: SMALL };

/** Takes the calls of Mesher.poly (mesh.js) and files every polygon by where it lies and how big it is. */
export function tileMesher(Mesher, half) {
  const fine = Math.ceil((half * 2) / FINE) + 2, coarse = Math.ceil((half * 2) / COARSE) + 2, set = new ChunkSet(), chunks = new Map(), stores = new Map();
  const cell = (v, size, n) => Math.min(n - 1, Math.max(0, Math.floor((v + half) / size) + 1));
  function chunkOf(x, z, cls) {
    const big = cls === BIG, size = big ? COARSE : FINE, n = big ? coarse : fine, key = (cell(z, size, n) * n + cell(x, size, n)) * 4 + cls;
    let i = chunks.get(key);
    if (i === undefined) chunks.set(key, i = set.add([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], cls));
    return i;
  }
  class Tiled extends Mesher {
    set = set;
    cls = null; anchor = null; covered = false; // set by a builder: the class of all it draws, and the point whose tile gets all of it
    get names() { return [...stores.keys()]; }
    poly(mat, pts, uvs, cols, normals) {
      let s = stores.get(mat);
      if (!s) stores.set(mat, s = new Store());
      const n = pts.length, { ox, oy, oz, c, k } = this, si = this.s, f = (s.room(n), s.f), many = Array.isArray(cols) && Array.isArray(cols[0]);
      const base = s.n * 11;
      let sx = 0, sz = 0;
      for (let i = 0, q = base; i < n; i++, q += 11) {
        const p = pts[i], x = ox + (p[0] * c + p[2] * si) * k, z = oz + (p[2] * c - p[0] * si) * k;
        f[q] = x; f[q + 1] = oy + p[1] * k; f[q + 2] = z; sx += x; sz += z;
      }
      const ax = f[base], ay = f[base + 1], az = f[base + 2], ux = f[base + 11] - ax, uy = f[base + 12] - ay, uz = f[base + 13] - az, vx = f[base + 22] - ax, vy = f[base + 23] - ay, vz = f[base + 24] - az;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const rock = !uvs && mat === 'cliffRock', t = this.rockTile ?? 5;
      let lx = nx, ly = ny, lz = nz, longest = 0;
      // Rock under a roof is lit as if it stood upright: its material puts snow or moss on whatever faces up
      if (this.covered && ny > 0.1) { const e = Math.hypot(nx, nz); lx = e > 0.02 ? nx / e : 1; ly = 0; lz = e > 0.02 ? nz / e : 0; }
      for (let i = 0, q = base; i < n; i++, q += 11) {
        const m = normals?.[i], uv = uvs?.[i], col = many ? cols[i] : cols, r = base + ((i + 1) % n) * 11;
        f[q + 3] = m ? m[0] : lx; f[q + 4] = m ? m[1] : ly; f[q + 5] = m ? m[2] : lz;
        if (uv) { f[q + 6] = uv[0]; f[q + 7] = uv[1]; } else if (rock) {
          // Natural rock is mapped from the side it faces, in world space, so that neighbours fit together.
          if (Math.abs(ny) > 0.7) { f[q + 6] = f[q] / t; f[q + 7] = f[q + 2] / t; } else { f[q + 6] = (Math.abs(nx) > Math.abs(nz) ? f[q + 2] : f[q]) / t; f[q + 7] = f[q + 1] / t; }
        } else f[q + 6] = f[q + 7] = 0;
        f[q + 8] = col[0]; f[q + 9] = col[1]; f[q + 10] = col[2];
        longest = Math.max(longest, (f[r] - f[q]) ** 2 + (f[r + 1] - f[q + 1]) ** 2 + (f[r + 2] - f[q + 2]) ** 2);
      }
      const area = n === 3 ? l / 2 : l; // near enough
      let cls = area > 2.4 || longest > 90 ? BIG : area > 0.32 || longest > 2.2 ? MEDIUM : SMALL;
      if (cls < BIG && LEAST[mat] !== undefined) cls = mat === 'ice' ? SMALL : Math.max(cls, LEAST[mat]);
      if (this.cls !== null) cls = this.cls;
      s.info[s.polys * 2] = this.anchor ? chunkOf(this.anchor[0], this.anchor[1], cls) : chunkOf(sx / n, sz / n, cls); s.info[s.polys * 2 + 1] = n;
      s.polys++; s.n += n;
    }
    /** The mesh of a material, or null. Frees what was collected for it. */
    mesh(mat, material) {
      const s = stores.get(mat), total = set.boxes.length;
      if (!s) return null;
      stores.delete(mat);
      const verts = new Int32Array(total + 1), index = new Int32Array(total + 1), start = new Int32Array(s.polys);
      for (let i = 0, v = 0; i < s.polys; i++) { const q = s.info[i * 2], n = s.info[i * 2 + 1]; start[i] = v; v += n; verts[q + 1] += n; index[q + 1] += (n - 2) * 3; }
      for (let i = 0; i < total; i++) { verts[i + 1] += verts[i]; index[i + 1] += index[i]; }
      const pos = new Float32Array(s.n * 3), nor = new Int8Array(s.n * 4), uv = new Float32Array(s.n * 2), col = new Uint16Array(s.n * 4), idx = new (s.n > 65535 ? Uint32Array : Uint16Array)(index[total]);
      const v = verts.slice(), d = index.slice(), f = s.f, used = [];
      for (let i = 0; i < s.polys; i++) {
        const q = s.info[i * 2], n = s.info[i * 2 + 1], first = v[q], b = set.boxes[q];
        for (let j = 0, r = start[i] * 11; j < n; j++, r += 11) {
          const w = first + j;
          for (let a = 0; a < 3; a++) {
            const p = f[r + a];
            pos[w * 3 + a] = p; if (p < b[a]) b[a] = p; if (p > b[a + 3]) b[a + 3] = p;
            nor[w * 4 + a] = Math.round(Math.max(-1, Math.min(1, f[r + 3 + a])) * 127);
            col[w * 4 + a] = Math.round(Math.max(0, Math.min(1, f[r + 8 + a])) * 65535);
          }
          col[w * 4 + 3] = 65535;
          uv[w * 2] = f[r + 6]; uv[w * 2 + 1] = f[r + 7];
        }
        v[q] += n;
        let o = d[q];
        for (let t = 2; t < n; t++) { idx[o++] = first; idx[o++] = first + t - 1; idx[o++] = first + t; }
        d[q] = o;
      }
      for (let i = 0; i < total; i++) if (index[i + 1] > index[i]) used.push(i);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      // The world never changes: nothing has to stay in memory once the GPU has it.
      const drop = function () { this.array = this.array.slice(0, 0); };
      for (const a of [g.attributes.normal, g.attributes.uv, g.attributes.color]) a.onUpload(drop);
      return new ChunkMesh(g, material, used.length, (camera, shadow, push) => {
        const on = set.visible(camera, shadow);
        for (const i of used) if (on[i]) push(index[i], index[i + 1] - index[i]);
      });
    }
  }
  return new Tiled();
}
