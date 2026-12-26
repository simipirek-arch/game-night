// Weather and time of day of the events: fog, storm (a snow storm on the winter maps) and night. Only uniforms, colours and intensities change, never a
// light or a material, so nothing is compiled in the match. `none` puts back exactly what was there.
import * as THREE from 'three';

const FADE = 3;      // seconds
const BOX = 26;      // metres around the camera in which it rains
const COUNT = { low: 1000, medium: 1700, high: 2600, ultra: 3200 };
const KINDS = ['storm', 'night'];
// Factors of what the map has by day: sun, sky light, reflections, lamps; far = visibility; tint of the colours painted by shaders.
const LOOK = {
  storm: { sun: 0.16, sky: 0.8, env: 0.62, lamps: 1.7, far: 0.62, near: 0.35, fog: [0x59626f, 0.86], tint: [0.34, 0.38, 0.46] },
  night: { sun: 0.2, sky: 0.5, env: 0.3, lamps: 2.6, far: 0.72, near: 0.6, fog: [0x0e1830, 0.96], tint: [0.07, 0.1, 0.2] },
};
const MOON = new THREE.Color(0x8fb0ff), STORM_LIGHT = new THREE.Color(0xaab8cc);

/** Highest solid thing at every metre, so that no drop falls through a roof. */
function roofTexture(map) {
  const n = map.half * 2, top = new Float32Array(n * n).fill(-100), at = (v) => Math.max(0, Math.min(n - 1, Math.floor(v + map.half)));
  for (const c of map.colliders) {
    if (!c.min || c.max[0] - c.min[0] < 1.2 || c.max[2] - c.min[2] < 1.2) continue;
    for (let j = at(c.min[2]), J = at(c.max[2] - 0.01); j <= J; j++) for (let i = j * n + at(c.min[0]), I = j * n + at(c.max[0] - 0.01); i <= I; i++) if (top[i] < c.max[1]) top[i] = c.max[1];
  }
  const t = new THREE.DataTexture(top, n, n, THREE.RedFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
}

function createRain(map, snow) {
  const most = COUNT.ultra * 1.5, geo = new THREE.InstancedBufferGeometry(), at = new Float32Array(most * 4);
  for (let i = 0; i < at.length; i++) at[i] = Math.random();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4));
  const roofs = roofTexture(map), mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uAmount: { value: 0 }, uRoofs: { value: roofs }, uHalf: { value: map.half }, uV: { value: new THREE.Vector3(...(snow ? [7.5, -5, 3] : [3.2, -21, 1.4])) }, uC: { value: new THREE.Color(snow ? 0xe8eefa : 0xaebdd2) }, uFlash: { value: 0 } },
    vertexShader: `
      attribute vec4 aAt; uniform float uTime, uHalf, uAmount; uniform vec3 uV; uniform sampler2D uRoofs; varying float vA; varying vec2 vC;
      void main() {
        const float B = ${BOX.toFixed(1)};
        vec3 v = uV * (0.8 + aAt.w * 0.4), p = aAt.xyz * B + v * uTime;
        ${snow ? 'p += vec3(sin(uTime * 2.1 + aAt.w * 40.), sin(uTime * 1.7 + aAt.x * 30.) * .5, cos(uTime * 1.9 + aAt.z * 40.)) * .5;' : ''}
        p = mod(p - cameraPosition, B) - B * 0.5;
        float d = length(p);
        vec3 w = p + cameraPosition, dir = normalize(v), side = normalize(cross(dir, p));
        float open = step(texture2D(uRoofs, w.xz / (2. * uHalf) + .5).r, w.y) * step(aAt.w * .96, uAmount);
        vA = open * smoothstep(.7, 2.4, d) * smoothstep(B * .5, B * .3, d) * uAmount;
        vC = vec2(position.x, position.y);
        w += side * position.x * ${snow ? '(.022 + .026 * aAt.x)' : '.0055 * (1. + d * .09)'} - dir * position.y * ${snow ? '(.07 + .06 * aAt.y)' : '(.55 + .35 * aAt.y)'};
        gl_Position = vA > 0. ? projectionMatrix * viewMatrix * vec4(w, 1.) : vec4(0., 0., 9., 1.);
      }`,
    fragmentShader: `
      uniform vec3 uC; uniform float uFlash; varying float vA; varying vec2 vC;
      void main() {
        gl_FragColor = vec4(uC * (.62 + uFlash * 1.5), vA * (1. - vC.x * vC.x) * ${snow ? 'sin(vC.y * 3.14159) * .85' : 'vC.y * .42'});
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'rain'; mesh.frustumCulled = false; mesh.renderOrder = 6; // shown until the first update, so that loading compiles it
  return { mesh, u: mat.uniforms, setQuality(q) { geo.instanceCount = Math.round((COUNT[q] ?? COUNT.high) * (snow ? 1.5 : 1)); }, dispose() { roofs.dispose(); geo.dispose(); mat.dispose(); } };
}

/** tints = colours of shaders that paint with the light of the day by themselves (leaves, water, far hills). */
export function createWeather({ map, scene, look, sky, sun, hemi, fill, heightFog, tints }) {
  const rain = createRain(map, !!look.snow), share = { storm: 0, night: 0 }, target = { storm: 0, night: 0 }, U = sky.uniforms, H = heightFog.uniforms;
  const base = { sun: sun.light.intensity, sunColor: sun.light.color.clone(), hemi: hemi.intensity, fill: fill.intensity, env: scene.environmentIntensity, lamps: H.uLitGain.value, tints: tints.map((c) => c.clone()), godColor: scene.userData.sunColor.clone() };
  const fogs = { storm: new THREE.Color(LOOK.storm.fog[0]), night: new THREE.Color(LOOK.night.fog[0]) };
  if (look.snow) fogs.storm.set(0x8d97a6);
  let kind = null, vision = 0, seen = 0, flash = 0, settled = false;

  function apply() {
    const { storm: s, night: n } = share, mix = (key) => (1 + (LOOK.storm[key] - 1) * s) * (1 + (LOOK.night[key] - 1) * n), glare = flash * flash, see = 1 + seen * n * 1.4;
    sun.light.intensity = base.sun * mix('sun');
    sun.light.color.copy(base.sunColor).lerp(STORM_LIGHT, s).lerp(MOON, n);
    hemi.intensity = base.hemi * mix('sky') * see + glare * 1.3;
    fill.intensity = base.fill * mix('sky') * see;
    scene.environmentIntensity = base.env * mix('env') * see;
    H.uLitGain.value = base.lamps * mix('lamps');
    tints.forEach((c, i) => { const b = base.tints[i]; c.setRGB(...['r', 'g', 'b'].map((k, j) => b[k] * (1 + (LOOK.storm.tint[j] - 1) * s) * (1 + (LOOK.night.tint[j] - 1) * n))); });
    scene.userData.sunColor.copy(base.godColor).multiplyScalar((1 - 0.85 * s) * (1 - 0.8 * n));
    heightFog.setMood([[fogs.storm, LOOK.storm.fog[1] * s], [fogs.night, LOOK.night.fog[1] * n]], mix('near'), mix('far'), (1 - s) * (1 - 0.8 * n), glare * 0.3);
    U.uStorm.value = s; U.uNight.value = n; U.uFlash.value = glare;
    rain.u.uAmount.value = s; rain.u.uFlash.value = glare; rain.mesh.visible = s > 0;
  }

  return {
    mesh: rain.mesh,
    get kind() { return kind; },
    /** How much of it is there: 0..1. */
    amount: (k) => (k === 'fog' ? heightFog.amount : share[k] ?? 0),
    /** kind = 'fog' | 'storm' | 'night' | null. t = 0..1: at once this much of it (who joins late sees no change), else it fades in. vision = 1: the eyes of an animal. */
    set({ kind: next = null, t = null, vision: eyes = 0 } = {}) {
      kind = next; vision = eyes;
      heightFog.setEvent(kind === 'fog' ? 'fog' : null);
      for (const k of KINDS) { target[k] = k === kind ? t ?? 1 : 0; if (t !== null) share[k] = target[k]; }
      if (t !== null) { seen = eyes; heightFog.jump(kind === 'fog' ? t : 0); }
      settled = false;
    },
    /** Lightning: the whole sky for a moment. */
    flash(k = 1) { flash = Math.max(flash, k); settled = false; },
    update(dt, time) {
      if (share.storm > 0) rain.u.uTime.value = time;
      if (settled) return;
      settled = true;
      for (const k of KINDS) { const d = target[k] - share[k]; if (d) { share[k] = Math.abs(d) <= dt / FADE ? target[k] : share[k] + Math.sign(d) * dt / FADE; settled = false; } }
      if (seen !== vision) { const d = vision - seen; seen = Math.abs(d) < dt ? vision : seen + Math.sign(d) * dt; settled = false; }
      if (flash > 0) { flash = flash < 0.02 ? 0 : flash * Math.exp(-dt * 7) * (Math.random() < 0.12 ? 0.6 : 1); settled = false; }
      apply();
    },
    setQuality: rain.setQuality,
    dispose() { rain.dispose(); },
  };
}
