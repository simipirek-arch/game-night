// Terrain (one painted texture over the height grid) and water.
import * as THREE from 'three';
import { rng } from '../../../shared/rng.js';
import { canvas, css, texture, noiseTexture } from './textures.js';
import { patchHeightFog } from './fog.js';

const COLORS = {
  city: { snow: 0xe6ecf5, asphalt: 0x62656d, stone: 0xb0aca6, sand: 0xcbb894, dirt: 0x8f7a63 },
  jungle: { grass: 0x6d8f3c, dirt: 0x9c784c, stone: 0x8c8a6a, sand: 0xc2ab74, water: 0x6f7850 },
};
const canBlur = () => 'filter' in CanvasRenderingContext2D.prototype;

function paintGround(map, N) {
  const [cv, g] = canvas(N), S = map.half * 2, k = N / S, r = rng(3), col = COLORS[map.id];
  const X = (v) => (v + map.half) * k, blur = (m) => { if (canBlur()) g.filter = m ? `blur(${m * k}px)` : 'none'; };
  g.fillStyle = css(col[map.baseType]); g.fillRect(0, 0, N, N);
  const [bl, b] = canvas(96), id = b.createImageData(96, 96);
  for (let i = 0; i < 96 * 96; i++) { const v = r() < 0.5 ? 0 : 255; id.data.set([v, v, v, r() * (map.id === 'city' ? 22 : 62)], i * 4); }
  b.putImageData(id, 0, 0);
  const blotches = () => { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(bl, 0, 0, N, N); };
  if (map.id === 'jungle') blotches();

  const pattern = (tex) => {
    const [pc, p] = canvas(256), n = tex === 'cobble' ? 12 : 4, w = 256 / n;
    p.fillStyle = 'rgba(50,48,46,.5)'; p.fillRect(0, 0, 256, 256);
    for (let j = 0; j < n; j++) for (let i = -1; i < n; i++) { const v = 150 + r() * 80; p.fillStyle = `rgba(${v},${v * 0.98},${v * 0.95},.9)`; p.beginPath(); p.roundRect(i * w + (j % 2) * w / 2 + 1.5, j * w + 1.5, w - 3, w - 3, tex === 'cobble' ? 5 : 1); p.fill(); }
    const pt = g.createPattern(pc, 'repeat'); pt.setTransform(new DOMMatrix().scale((tex === 'cobble' ? 3 : 4) * k / 256)); return pt;
  };
  const trace = (pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(X(p[0]), X(p[1])) : g.moveTo(X(p[0]), X(p[1])))); };
  g.lineJoin = g.lineCap = 'round';
  for (const o of map.paint) {
    const c = css(o.c ?? col[o.type]);
    if (o.k === 'rect' || o.k === 'circle') {
      const shape = () => { g.beginPath(); if (o.k === 'rect') g.rect(X(o.x0), X(o.z0), (o.x1 - o.x0) * k, (o.z1 - o.z0) * k); else g.arc(X(o.x), X(o.z), o.r * k, 0, 7); g.fill(); };
      blur(o.soft); g.fillStyle = c; shape();
      if (o.tex) { g.globalAlpha = 0.5; g.fillStyle = pattern(o.tex); shape(); g.globalAlpha = 1; }
      blur(0);
      if (o.type === 'asphalt') { g.strokeStyle = 'rgba(232,238,248,.55)'; g.lineWidth = 0.35 * k; g.setLineDash([r() * 90 + 40, 14, 60, 30]); g.strokeRect(X(o.x0), X(o.z0), (o.x1 - o.x0) * k, (o.z1 - o.z0) * k); g.setLineDash([]); }
    } else if (o.k === 'path') {
      blur((o.soft || 0) * 0.5); g.strokeStyle = c; g.lineWidth = o.w * k; trace(o.pts); g.stroke();
      if (o.tracks) { blur(0.18); g.strokeStyle = 'rgba(70,46,24,.42)'; g.lineWidth = 2.5 * k; trace(o.pts); g.stroke(); g.strokeStyle = css(col.dirt, 0.9); g.lineWidth = 1.35 * k; g.stroke(); g.strokeStyle = css(col.grass, 0.32); g.lineWidth = 0.7 * k; g.stroke(); }
      blur(0);
    } else if (o.k === 'mark') { g.fillStyle = css(o.c, 0.88); g.fillRect(X(o.x0), X(o.z0), (o.x1 - o.x0) * k, (o.z1 - o.z0) * k); }
    else if (o.k === 'dash') { g.strokeStyle = css(o.c, 0.88); g.lineCap = 'butt'; g.lineWidth = o.w * k; g.setLineDash([2.2 * k, 2.2 * k]); trace([[o.x0, o.z0], [o.x1, o.z1]]); g.stroke(); g.setLineDash([]); g.lineCap = 'round'; }
    else if (o.k === 'raster') {
      const n = S * 2, [rc, q] = canvas(n), im = q.createImageData(n, n), rgb = o.types.map((t) => new THREE.Color(col[t]).getHex());
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const t = o.types.indexOf(map.groundType((i + 0.5) / 2 - map.half, (j + 0.5) / 2 - map.half)); if (t >= 0) im.data.set([rgb[t] >> 16, (rgb[t] >> 8) & 255, rgb[t] & 255, 235], (j * n + i) * 4); }
      q.putImageData(im, 0, 0); blur(0.35); g.drawImage(rc, 0, 0, N, N); blur(0);
    }
  }
  if (map.id === 'city') {
    // Slush and drifts on the paved parts, darker wheel tracks in the lanes
    // Collected in a small layer and blurred once: a blur per ellipse would block the graphics process for seconds.
    const L = 1024, [lc, l] = canvas(L), e = L / S, E = (v) => (v + map.half) * e;
    for (let i = 0; i < 420; i++) { const x = r() * S - map.half, z = r() * S - map.half, t = map.groundType(x, z); if (t === 'snow') continue; l.fillStyle = `rgba(230,237,247,${t === 'asphalt' ? 0.16 : 0.38})`; l.beginPath(); l.ellipse(E(x), E(z), (0.5 + r() * 2) * e, (0.3 + r() * 0.9) * e, r() * 3, 0, 7); l.fill(); }
    blur(0.5); g.drawImage(lc, 0, 0, N, N);
    blur(0.25); g.strokeStyle = 'rgba(30,32,38,.14)'; g.lineWidth = 0.5 * k;
    for (const v of [-60, 60]) for (const l of [-2.8, -1.3, 1.3, 2.8]) { trace([[-60, v + l], [60, v + l]]); g.stroke(); trace([[v + l, -60], [v + l, 60]]); g.stroke(); }
    blur(0);
  } else blotches();

  // Multi-radius baked contact AO blobs around colliders and foliage/props standing on the ground
  const M = 1024, [ac, a] = canvas(M), m = M / S, Y = (v) => (v + map.half) * m; a.fillStyle = '#000';
  for (const c of map.colliders) {
    const box = c.t !== 'cyl', x = box ? (c.min[0] + c.max[0]) / 2 : c.x, z = box ? (c.min[2] + c.max[2]) / 2 : c.z, y = map.heightAt(x, z);
    if ((box ? c.min[1] : c.y0) > y + 0.3 || (box ? c.max[1] : c.y1) < y + 0.3) continue;
    if (box) a.fillRect(Y(c.min[0]) - 1.5, Y(c.min[2]) - 1.5, (c.max[0] - c.min[0]) * m + 3, (c.max[2] - c.min[2]) * m + 3); else { a.beginPath(); a.arc(Y(x), Y(z), c.r * m + 2, 0, 7); a.fill(); }
  }
  for (const p of map.props) {
    if (p.type === 'tree' || p.type === 'bush') {
      const rad = p.type === 'tree' ? (p.kind === 'kapok' ? 3.2 : 1.7) * (p.s || 1) : 0.75 * (p.s || 1);
      a.beginPath(); a.arc(Y(p.x), Y(p.z), rad * m, 0, 7); a.fill();
    }
  }
  g.globalAlpha = 0.24; blur(1.4); g.drawImage(ac, 0, 0, N, N);
  g.globalAlpha = 0.36; blur(0.45); g.drawImage(ac, 0, 0, N, N);
  blur(0); g.globalAlpha = 1;
  return cv;
}

export function createGround(map, { size, aniso, fogUniforms = null }) {
  const n = map.half * 2, v = n + 1, pos = new Float32Array(v * v * 3), uv = new Float32Array(v * v * 2), idx = new Uint32Array(n * n * 6);
  for (let j = 0, p = 0, q = 0; j < v; j++) for (let i = 0; i < v; i++) { const x = i - map.half, z = j - map.half; pos[p++] = x; pos[p++] = map.heightAt(x, z); pos[p++] = z; uv[q++] = i / n; uv[q++] = 1 - j / n; }
  for (let j = 0, p = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * v + i, b = a + 1, c = a + v, d = c + 1; idx.set([a, c, b, b, c, d], p); p += 6; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeVertexNormals();
  const tex = texture(paintGround(map, size), { repeat: false, aniso }), noise = noiseTexture();
  const mat = new THREE.MeshLambertMaterial({ map: tex });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uNoise = { value: noise };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vG; uniform sampler2D uNoise;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat dn = texture2D(uNoise, vG * 0.45).r * 0.6 + texture2D(uNoise, vG.yx * 0.071).r * 0.4;\ndiffuseColor.rgb *= 0.62 + dn * 0.76;');
  };
  mat.customProgramCacheKey = () => 'ground';
  if (fogUniforms) patchHeightFog(mat, fogUniforms, 'ground-hf');
  const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true;
  return { mesh, dispose() { geo.dispose(); mat.dispose(); tex.dispose(); noise.dispose(); } };
}

const WATER_NOISE = `
  float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
  float wave(vec2 p){ return vn(p) * .6 + vn(p * 2.3 + 7.) * .3 + vn(p * 5.1) * .1; }`;

export function createWater(map, env, fogUniforms = null) {
  const n = 256, data = new Uint8Array(n * n), S = map.half * 2;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) data[j * n + i] = Math.max(0, Math.min(255, (map.waterLevel - map.heightAt(((i + 0.5) / n) * S - map.half, ((j + 0.5) / n) * S - map.half)) * 127 + 64));
  const depth = new THREE.DataTexture(data, n, n, THREE.RedFormat); depth.magFilter = depth.minFilter = THREE.LinearFilter; depth.needsUpdate = true;
  const color = (c) => new THREE.Color(c);
  const uniforms = {
    uTime: { value: 0 }, uDepth: { value: depth }, uHalf: { value: map.half }, uFall: { value: 0 }, uSun: { value: new THREE.Vector3(...env.sun).normalize() }, uSunC: { value: color(env.sunColor) },
    uSky: { value: color(env.sky[1]).lerp(color(env.sky[0]), 0.45) },
    uFogColor: fogUniforms ? fogUniforms.uFogColor : { value: color(env.fog[0]) },
    uFogSunColor: fogUniforms ? fogUniforms.uFogSunColor : { value: color(env.sunColor) },
    uFogNear: fogUniforms ? fogUniforms.uFogNear : { value: env.fog[1] },
    uFogFar: fogUniforms ? fogUniforms.uFogFar : { value: env.fog[2] },
    uFogBaseY: fogUniforms ? fogUniforms.uFogBaseY : { value: -0.8 },
    uFogFalloff: fogUniforms ? fogUniforms.uFogFalloff : { value: 0.075 },
    uFogHeightStr: fogUniforms ? fogUniforms.uFogHeightStr : { value: 0.5 },
    uFogSunStr: fogUniforms ? fogUniforms.uFogSunStr : { value: 0.45 },
    uFogEvent: fogUniforms ? fogUniforms.uFogEvent : { value: 0 },
  };
  const make = (fall) => new THREE.ShaderMaterial({
    transparent: true, side: fall ? THREE.DoubleSide : THREE.FrontSide, uniforms: { ...uniforms, uFall: { value: fall } },
    vertexShader: 'varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime, uHalf, uFall, uFogNear, uFogFar, uFogBaseY, uFogFalloff, uFogHeightStr, uFogSunStr, uFogEvent; uniform sampler2D uDepth; uniform vec3 uSun, uSunC, uSky, uFogColor, uFogSunColor; varying vec3 vW; varying vec2 vUv; ${WATER_NOISE}
      void main(){
        vec3 V = cameraPosition - vW; float dist = length(V); V /= max(dist, 0.0001); vec3 col; float a;
        if (uFall > .5) {
          float s = wave(vec2(vW.x * 2.2, vW.y * .55 + uTime * 3.2)); col = mix(vec3(.16,.42,.4), vec3(.85,.95,.93), smoothstep(.35,.7,s)); a = .92;
        } else {
          vec2 p = vW.xz * vec2(.9, .6) - vec2(0., uTime * .55); float e = .15;
          float c = wave(p), nx = wave(p + vec2(e, 0.)) - c, nz = wave(p + vec2(0., e)) - c; vec3 N = normalize(vec3(-nx * 1.1, 1., -nz * 1.1));
          float d = (texture2D(uDepth, vW.xz / (2. * uHalf) + .5).r * 255. - 64.) / 127.;
          float fr = .04 + .8 * pow(1. - max(dot(N, V), 0.), 4.);
          col = mix(vec3(.12,.36,.27), vec3(.02,.13,.13), smoothstep(.1, 1.1, d)); col = mix(col, uSky, clamp(fr, 0., .75));
          col += uSunC * pow(max(dot(reflect(-V, N), uSun), 0.), 160.) * 1.6;
          float foam = smoothstep(.66, .84, wave(p * vec2(3.4, 1.5)) * (.9 + .25 * vn(p * .35)) + (1. - smoothstep(0., .22, d)) * .34); col = mix(col, vec3(.86,.93,.86), foam * .55);
          a = mix(.5, .88, smoothstep(0., .6, d)) + foam * .2;
        }
        float hfLinear = smoothstep(uFogNear * 0.65, uFogFar, dist);
        float hfLow = exp(-max(0.0, vW.y - uFogBaseY) * uFogFalloff);
        float hfMist = (1.0 - exp(-dist * (0.0085 + uFogEvent * 0.032) * hfLow)) * uFogHeightStr;
        float hfFactor = clamp(max(hfLinear, hfMist), 0.0, 0.96);
        float hfSun = max(dot(-V, uSun), 0.0);
        vec3 hfCol = mix(uFogColor, uFogSunColor * 1.15, (pow(hfSun, 6.0) * 0.72 + pow(hfSun, 24.0) * 0.28) * uFogSunStr);
        col = mix(col, hfCol, hfFactor);
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mat = make(0), fallMat = make(1), geo = new THREE.PlaneGeometry(S, S).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat); mesh.position.y = map.waterLevel;
  const group = new THREE.Group(); group.add(mesh);
  const geos = [geo];
  for (const p of map.props) if (p.type === 'waterfall') { const g = new THREE.PlaneGeometry(p.w, p.h); geos.push(g); const f = new THREE.Mesh(g, fallMat); f.position.set(p.x, p.y + p.h / 2 - 0.2, p.z); group.add(f); }
  return { group, update(t) { uniforms.uTime.value = t; }, dispose() { geos.forEach((g) => g.dispose()); mat.dispose(); fallMat.dispose(); depth.dispose(); } };
}
