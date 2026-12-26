// Draws a map from shared/maps: merged PBR static props, instanced foliage with translucency, PBR terrain,
// upgraded water & waterfall, procedural sky + PMREM environment map, texel-snapped sun shadows,
// height fog with 'fog' event, wall-safe lamp halos, distant mountains/skyline, chimney/campfire smoke, and birds.
import * as THREE from 'three';
import { getActiveGL, getActiveRenderer } from '../game/renderer.js';
import { Mesher } from './map/mesh.js';
import { tileMesher } from './map/chunks.js';
import { canvas, createMaterials, posterAtlas, signAtlas, texture } from './map/textures.js';
import { buildProps } from './map/props.js';
import { planFronts } from './map/fronts.js';
import { createFoliage } from './map/foliage.js';
import { createMapPlants } from './map/plants-maps.js';
import { PLATES } from './map/cars.js';
import { WATER_NOISE, createGround, createWater } from './map/ground.js';
import { lookOf } from './map/looks.js';
import { photoGround, photoWalls } from './map/photos.js';
import { createAir, createBackdrop, createBirds, createHorizon, createLampHalos, createSky, createSmoke, createSun, generateSkyEnv } from './map/sky.js';
import { createHeightFog, patchHeightFog } from './map/fog.js';
import { createLightmap } from './map/lightmap.js';
import { createWeather } from './map/weather.js';
import { torchesOff } from './torch.js';
import { createPlainFallback } from './map/plain.js';

const NO_SHADOW = new Set(['sign', 'glow', 'poster', 'ice', 'pond']);

/** Lets the browser draw and answer between two steps, so that loading never freezes the page. */
const breathe = () => new Promise((resolve) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); resolve(); }; c.port2.postMessage(0); });

export async function createMapView(map, scene, { quality = 'high', renderer = null, gl = null } = {}) {
  const env = map.env, look = lookOf(map), root = new THREE.Group(), parts = [], updates = [];
  root.name = `map:${map.id}`;
  const own = (part, ...objects) => { parts.push(part); objects.forEach((o) => root.add(o)); return part; };

  const activeRenderer = renderer ?? getActiveRenderer();
  const activeGL = gl ?? activeRenderer?.gl ?? getActiveGL();
  const resolveQuality = (q) => (q === 'auto' ? (activeRenderer?.quality ?? 'high') : q);
  let resolvedQuality = resolveQuality(quality);
  updates.push(own(createPlainFallback(activeGL, root)));

  const previous = {
    fog: scene.fog,
    background: scene.background,
    environment: scene.environment,
    environmentIntensity: scene.environmentIntensity,
    sunDir: scene.userData.sunDir,
    sunColor: scene.userData.sunColor,
    fogEvent: scene.userData.fogEvent,
    ground: scene.userData.ground,
  };
  scene.userData.ground = { heightAt: map.heightAt, typeAt: map.groundType, snow: !!look.snow }; // for dust and footprints

  // Atmospheric height fog with Mie sun scattering + dense 'fog' weather event
  const heightFog = own(createHeightFog(map, scene));
  Object.assign(heightFog.uniforms, own(createLightmap(map)).uniforms); // every material of the map gets both
  await breathe();

  // Procedural sky + PMREM environment map set as scene.environment
  const sky = own(createSky(env, heightFog.uniforms));
  root.add(sky.mesh);

  const envRT = generateSkyEnv(activeGL, env);
  const envTexture = envRT ? envRT.texture : null;
  if (envRT) {
    own({ dispose() { envRT.dispose(); } });
    scene.environment = envTexture;
    scene.environmentIntensity = look.env;
  }

  // Precompile post-processing shaders during map loading so gameplay has zero first-frame hitch
  activeRenderer?.precompile?.();

  // Balanced sun + hemisphere + subtle cool sky fill light (harmonised with PMREM IBL & ACES tone mapping)
  const sun = own(createSun(env));
  root.add(sun.light, sun.light.target);

  const [hemiSky, hemiGround] = look.hemi;
  const hemi = new THREE.HemisphereLight(hemiSky, hemiGround, env.hemi[2] * 0.28);
  root.add(hemi);

  const fill = new THREE.DirectionalLight(hemiSky, look.fill);
  fill.position.copy(sun.dir).multiplyScalar(-80);
  fill.position.y = Math.max(25, Math.abs(fill.position.y));
  root.add(fill);
  own({ dispose() { hemi.dispose(); fill.dispose(); } });

  // Share sun direction and colour with post-processing (god rays, final pass)
  scene.userData.sunDir = sun.dir.clone();
  scene.userData.sunLight = sun.light;
  scene.userData.sunColor = new THREE.Color(env.sunColor);

  const aniso = resolvedQuality === 'low' ? 2 : 8;
  await breathe();
  const ground = own(createGround(map, {
    // A large map needs more points, or the lines on its roads are only a blur.
    size: (map.half > 110 ? { low: 2048, medium: 2048 }[resolvedQuality] : resolvedQuality === 'low' && 1024) || (map.half > 110 && (activeGL?.capabilities.maxTextureSize ?? 0) >= 4096 ? 4096 : 2048),
    aniso,
    fogUniforms: heightFog.uniforms,
  }));
  root.add(ground.mesh);

  if (look.skirt) {
    // Snowfields beyond the fence, under the surrounding town
    const g = new THREE.RingGeometry(map.half * Math.SQRT2, map.half * Math.SQRT2 + 460, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2);
    const mat = patchHeightFog(new THREE.MeshStandardMaterial({ color: look.skirt, roughness: 0.78, metalness: 0.0 }), heightFog.uniforms, 'skirt-hf');
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.y = -0.06;
    own({ dispose() { g.dispose(); mat.dispose(); } }, mesh);
  }

  // Build static prop buckets first so we only synthesize procedural PBR materials actually used by this map
  const signProps = map.props.filter((p) => p.type === 'sign');
  const cars = map.props.some((p) => p.type === 'car' || p.type === 'van') ? PLATES.map((text) => ({ text, bg: '#f4f3ec', fg: '#1b1d22', w: 1.35, h: 0.36 })) : [];
  const fronts = planFronts(map);
  await breathe();
  const signs = signProps.length ? signAtlas([...signProps, ...fronts.signs, ...cars]) : null;
  await breathe();
  const mesher = tileMesher(Mesher, map.half);
  await buildProps(mesher, map, { city: look.snow, heightAt: map.heightAt, groundType: map.groundType, id: map.id, signs: signs ? signs.rects.slice(0, signProps.length) : [], fronts: signs && fronts, frontRects: signs?.rects.slice(signProps.length, signProps.length + fronts.signs.length), plates: signs?.rects.slice(signProps.length + fronts.signs.length) }, breathe);
  await breathe();

  const used = new Set(mesher.names);
  used.add('boulder'); // drawn by the instanced rocks of foliage.js

  const { mats, textures, shared } = createMaterials(aniso, used, look);
  const posters = used.has('poster') ? posterAtlas(aniso) : null;
  if (signs && used.has('sign')) {
    mats.sign = new THREE.MeshStandardMaterial({
      map: signs.texture,
      emissive: 0xffffff,
      emissiveMap: signs.texture,
      emissiveIntensity: 0.55,
      roughness: 0.45,
      metalness: 0.08,
      vertexColors: true,
    });
  }
  if (posters) {
    mats.poster = new THREE.MeshStandardMaterial({
      map: posters,
      roughness: 0.78,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
      vertexColors: true,
    });
  }
  const twinkle = { value: 0 };
  if (used.has('glow')) {
    mats.glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    mats.glow.onBeforeCompile = (s) => {
      s.uniforms.uT = twinkle;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uT; varying float vTw;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 cell = floor(position * 1.2); vTw = 1.32 + 0.16 * sin(uT * 2.2 + dot(cell, vec3(3.1, 7.7, 5.3)));');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vTw;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTw;');
    };
    mats.glow.customProgramCacheKey = () => 'map-glow';
  }

  if (used.has('pond')) { // still water of the ponds: rings and ripples that wander over it, the sky in them
    mats.pond = new THREE.MeshStandardMaterial({ roughness: 0.07, metalness: 0.02, vertexColors: true, envMapIntensity: 1.35 });
    mats.pond.onBeforeCompile = (s) => {
      s.uniforms.uT = twinkle;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPW = position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform float uT; varying vec3 vPW;\n${WATER_NOISE}
          float pondH(vec2 p) {
            float h = waveH(p * 1.25, uT * 0.55) * 0.9;
            vec2 c = floor(p / 5.0); float r = h2(c + 3.7), t = fract(uT * 0.13 + r * 7.0), d = length(p - (c + 0.25 + 0.5 * vec2(r, h2(c + 9.1))) * 5.0); // where a fish has come up
            return h + sin((d - t * 2.2) * 16.0) * 0.12 * smoothstep(0.45, 0.0, abs(d - t * 2.0)) * (1.0 - t) * step(0.45, r);
          }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float pd = length(cameraPosition - vPW), pk = 1.0 / (1.0 + pd * pd * 0.004), pc = pondH(vPW.xz);
          diffuseColor.rgb *= 0.72 + 0.55 * pc; diffuseColor.rgb += vec3(0.05, 0.075, 0.08) * smoothstep(0.62, 0.8, pc) * pk;`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec2 pe = vec2(0.05, 0.0); vec3 pn = normalize(vec3((pc - pondH(vPW.xz + pe.xy)) * 2.6 * pk, 1.0, (pc - pondH(vPW.xz + pe.yx)) * 2.6 * pk));
          normal = normalize((viewMatrix * vec4(pn, 0.0)).xyz);`);
    };
    mats.pond.customProgramCacheKey = () => 'map-pond';
  }

  for (const [name, mat] of Object.entries(mats)) {
    patchHeightFog(mat, heightFog.uniforms, `mat-${name}-hf`);
  }

  const world = [];
  for (const name of mesher.names) {
    const mesh = mesher.mesh(name, mats[name]);
    mesh.name = name;
    mesh.castShadow = !NO_SHADOW.has(name);
    mesh.receiveShadow = !NO_SHADOW.has(name);
    world.push(mesh);
    root.add(mesh);
    await breathe();
  }
  own({
    dispose() {
      world.forEach((m) => m.dispose());
      Object.values(mats).forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      signs?.texture.dispose();
      posters?.dispose();
    },
  });

  await breathe();
  const foliage = own(createFoliage(map, heightFog.uniforms, shared.boulder));
  root.add(foliage.group);

  await breathe();
  const plants = own(createMapPlants(map, heightFog.uniforms));
  root.add(plants.group);

  let water = null;
  if (map.waterLevel !== null) {
    water = own(createWater(map, env, heightFog.uniforms));
    root.add(water.group);
    updates.push(water);
  }

  const backdrop = own(createBackdrop(map, heightFog.uniforms));
  root.add(backdrop.group);
  const horizon = own(createHorizon(map, heightFog.uniforms));
  root.add(horizon.mesh);

  await breathe();
  const halos = own(createLampHalos(map, heightFog.uniforms));
  root.add(halos.group);

  const smoke = own(createSmoke(map, heightFog.uniforms));
  root.add(smoke.group);

  const birds = own(createBirds(map, heightFog.uniforms));
  root.add(birds.mesh);

  const air = own(createAir(look.air));
  root.add(air.mesh);

  const zone = own(createSellZone(map));
  root.add(zone.group);

  // Events: storm, night, fog. After everything whose colours it changes.
  const weather = own(createWeather({ map, scene, look, sky, sun, hemi, fill, heightFog, tints: [...horizon.tints, ...foliage.tints, ...plants.tints, ...(water?.tints ?? [])] }));
  root.add(weather.mesh);

  updates.push(sky, foliage, plants, halos, smoke, birds, air, zone);

  root.traverse((o) => { if (o.isMesh || o.isPoints) { o.updateMatrixWorld(); o.matrixAutoUpdate = false; } });
  zone.group.traverse((o) => { o.matrixAutoUpdate = true; });
  scene.add(root);

  function applyQuality(q) {
    resolvedQuality = q;
    sun.setQuality(q);
    ground.setQuality(q);
    mesher.set.scale = q === 'low' ? 0.55 : q === 'medium' ? 0.75 : q === 'ultra' ? 1.5 : 1.2;
    foliage.setQuality(q);
    weather.setQuality(q);
    plants.setQuality(q);
    air.mesh.visible = q !== 'low';
    smoke.group.visible = q !== 'low';
    birds.mesh.visible = q !== 'low';
  }

  // The renderer says when its level changes: chosen in the menu or by itself.
  const unsubQuality = activeRenderer?.addQualityListener?.(applyQuality);

  const roofs = map.colliders.filter((c) => c.min && c.max[0] - c.min[0] > 1.8 && c.max[2] - c.min[2] > 1.8);
  const under = ({ x, y, z }) => roofs.some((c) => x > c.min[0] && x < c.max[0] && z > c.min[2] && z < c.max[2] && c.min[1] > y && c.min[1] < y + 7);
  let airCheck = 0;
  let gone = false;
  const left = () => gone, late = (e) => { if (!gone) console.warn('photos:', e.message); };
  const ready = Promise.all([photoWalls(mats, left).catch(late), photoGround(ground.details, ground.kind, left).catch(late)]);

  const view = {
    env: envTexture,
    /** Resolves when the photographed surfaces are in place; the map can be shown before that. */
    ready,
    /** The shop has moved (map.shop changed in place): the ring, the beam and the sign follow. */
    moveShop() { zone.move(); },
    get event() { return weather.kind; },
    setEvent(kind) { weather.set({ kind }); },
    /** { kind: 'fog' | 'storm' | 'night' | null, t: 0..1 = at once (left out: fades), vision: 1 = the eyes of an animal at night } */
    setWeather: weather.set,
    weatherAmount: weather.amount,
    flash: weather.flash,
    update(dt, camera, time) {
      twinkle.value = time;
      heightFog.update(dt);
      weather.update(dt, time);
      for (const u of updates) u.update(time, camera);
      sun.update(camera);
      if ((airCheck -= dt) < 0) { airCheck = 0.25; air.mesh.visible = resolvedQuality !== 'low' && !under(camera.position); } // no snow falls in a house
    },
    setQuality(q) {
      applyQuality(resolveQuality(q));
    },
    dispose() {
      gone = true;
      torchesOff();
      unsubQuality?.();
      scene.remove(root);
      parts.forEach((p) => p.dispose());
      scene.fog = previous.fog;
      scene.background = previous.background;
      scene.environment = previous.environment;
      scene.environmentIntensity = previous.environmentIntensity;
      scene.userData.sunDir = previous.sunDir;
      scene.userData.sunLight = null;
      scene.userData.sunColor = previous.sunColor;
      scene.userData.fogEvent = previous.fogEvent;
      scene.userData.ground = previous.ground;
    },
  };
  view.setQuality(quality);
  return view;
}

/** Painted ring, a wall of light and a tall beam with a floating sign, so the shop is visible from anywhere. */
function createSellZone(map) {
  const { r } = map.shop, group = new THREE.Group(), trash = [];
  const [c, g] = canvas(1024), C = 512;
  g.translate(C, C);
  const R = 500, wedge = (a) => { for (let i = 0; i < 48; i++) { g.fillStyle = i % 2 ? '#1d1d20' : '#ffc22e'; g.beginPath(); g.arc(0, 0, R, (i * Math.PI) / 24, ((i + 1) * Math.PI) / 24); g.arc(0, 0, a, ((i + 1) * Math.PI) / 24, (i * Math.PI) / 24, true); g.fill(); } };
  g.fillStyle = 'rgba(255,190,40,.16)'; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); wedge(462);
  g.fillStyle = 'rgba(255,214,90,.92)'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 210px "Trebuchet MS", sans-serif'; g.fillText('VÝKUP', 0, -10);
  g.font = '700 74px "Trebuchet MS", sans-serif'; g.fillText('sem s úlovky', 0, 130);
  const decal = texture(c, { repeat: false }), dg = new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2);
  const dm = new THREE.MeshBasicMaterial({ map: decal, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), disc = new THREE.Mesh(dg, dm);
  disc.position.y = 0.03; disc.renderOrder = 1; group.add(disc);
  const uT = { value: 0 }, beamMat = (h, a, soft) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT },
    vertexShader: 'varying float vY, vFar, vRim; void main(){ vec3 n = normalize(normalMatrix * vec3(normal.x, 0., normal.z)), v = (modelViewMatrix * vec4(position, 1.)).xyz; vRim = abs(dot(n, normalize(v))); vY = position.y; vFar = smoothstep(4., 22., length((modelMatrix * vec4(position, 1.)).xz - cameraPosition.xz)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    // Faint from close by, so that it does not hide what happens at the shop.
    fragmentShader: `varying float vY, vFar, vRim; uniform float uT; void main(){ float k = 1. - vY / ${h.toFixed(1)}; gl_FragColor = vec4(1., .66, .16, k * k * vRim * ${soft ? 'vRim * vRim * ' : ''}${a.toFixed(2)} * (.15 + .85 * vFar) * (.85 + .15 * sin(uT * 2. - vY * .8))); }`,
  });
  for (const [rad, h, a] of [[r, 1.6, 0.4], [0.9, 60, 0.42]]) { const cg = new THREE.CylinderGeometry(rad, rad, h, 40, 1, true).translate(0, h / 2, 0), cm = beamMat(h, a, rad < 2), m = new THREE.Mesh(cg, cm); m.renderOrder = 3; group.add(m); trash.push(cg, cm); }
  const [sc, s] = canvas(512, 192);
  s.fillStyle = 'rgba(28,20,12,.88)'; s.beginPath(); s.roundRect(6, 6, 500, 180, 34); s.fill(); s.strokeStyle = '#ffc22e'; s.lineWidth = 10; s.stroke();
  s.fillStyle = '#ffd86b'; s.textAlign = 'center'; s.textBaseline = 'middle'; s.font = '900 104px "Trebuchet MS", sans-serif'; s.fillText('VÝKUP', 256, 100);
  const st = texture(sc, { repeat: false }), sm = new THREE.SpriteMaterial({ map: st, fog: false, transparent: true }), sprite = new THREE.Sprite(sm);
  sprite.position.y = 13; sprite.scale.set(8, 3, 1); sprite.renderOrder = 4; group.add(sprite);
  trash.push(dg, dm, decal, st, sm);
  const move = () => { const { x, z, yaw } = map.shop; group.position.set(x, map.heightAt(x, z), z); disc.rotation.y = yaw + Math.PI; };
  move();
  return { group, move, update(t) { uT.value = t; sprite.position.y = 13 + Math.sin(t * 1.3) * 0.3; }, dispose() { trash.forEach((d) => d.dispose()); } };
}
