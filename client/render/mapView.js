// Draws a map from shared/maps: merged static props, instanced foliage, painted terrain, water, sky, sun with shadows.
import * as THREE from 'three';
import { Mesher } from './map/mesh.js';
import { canvas, createMaterials, signAtlas, texture } from './map/textures.js';
import { buildProps } from './map/props.js';
import { createFoliage } from './map/foliage.js';
import { createMapPlants } from './map/plants-maps.js';
import { createGround, createWater } from './map/ground.js';
import { createAir, createSky, createSun } from './map/sky.js';

const NO_SHADOW = new Set(['sign', 'glow']);

export function createMapView(map, scene, { quality = 'high' } = {}) {
  const env = map.env, city = map.id === 'city', root = new THREE.Group(), parts = [], updates = [];
  root.name = `map:${map.id}`;
  const own = (part, ...objects) => { parts.push(part); objects.forEach((o) => root.add(o)); return part; };
  const previous = { fog: scene.fog, background: scene.background };
  scene.fog = new THREE.Fog(env.fog[0], env.fog[1], env.fog[2]);
  scene.background = new THREE.Color(env.fog[0]);

  const sky = own(createSky(env)); root.add(sky.mesh);
  const sun = own(createSun(env)); root.add(sun.light, sun.light.target);
  root.add(new THREE.HemisphereLight(env.hemi[0], env.hemi[1], env.hemi[2]));
  const ground = own(createGround(map, { size: quality === 'high' ? 4096 : 2048, aniso: quality === 'low' ? 2 : 8 })); root.add(ground.mesh);
  if (city) {
    // Snowfields beyond the fence, under the surrounding town
    const g = new THREE.RingGeometry(map.half * 1.0, 420, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2), mat = new THREE.MeshLambertMaterial({ color: 0xdfe6f0 }), mesh = new THREE.Mesh(g, mat);
    mesh.position.y = -0.06; own({ dispose() { g.dispose(); mat.dispose(); } }, mesh);
  }

  // Static props, one mesh per material
  const { mats, textures } = createMaterials(quality === 'low' ? 2 : 8), signs = signAtlas(map.props.filter((p) => p.type === 'sign'));
  mats.sign = new THREE.MeshLambertMaterial({ map: signs.texture, emissive: 0xffffff, emissiveMap: signs.texture, emissiveIntensity: 0.4, vertexColors: true });
  mats.glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  const twinkle = { value: 0 };
  mats.glow.onBeforeCompile = (s) => {
    s.uniforms.uT = twinkle;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT; varying float vTw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 cell = floor(position * 1.2); vTw = .9 + .1 * sin(uT * 2.2 + dot(cell, vec3(3.1, 7.7, 5.3)));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTw;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTw;');
  };
  const mesher = new Mesher(), geometries = [];
  buildProps(mesher, map, { city: city || !!env.snow, signs: signs.rects });
  for (const name of mesher.buckets.keys()) {
    const g = mesher.geometry(name), mesh = new THREE.Mesh(g, mats[name]);
    mesh.name = name; mesh.castShadow = !NO_SHADOW.has(name); mesh.receiveShadow = !NO_SHADOW.has(name); mesh.frustumCulled = false;
    geometries.push(g); root.add(mesh);
  }
  mesher.buckets.clear();
  own({ dispose() { geometries.forEach((g) => g.dispose()); Object.values(mats).forEach((m) => m.dispose()); textures.forEach((t) => t.dispose()); signs.texture.dispose(); } });

  const foliage = own(createFoliage(map)); root.add(foliage.group);
  const plants = own(createMapPlants(map)); root.add(plants.group);
  if (map.waterLevel !== null) { const water = own(createWater(map, env)); root.add(water.group); updates.push(water); }
  const air = own(createAir(env.air ?? map.id)); root.add(air.mesh);
  const zone = own(createSellZone(map)); root.add(zone.group);
  updates.push(sky, foliage, plants, air, zone);

  root.traverse((o) => { if (o.isMesh || o.isPoints) { o.updateMatrixWorld(); o.matrixAutoUpdate = false; } });
  zone.sprite.matrixAutoUpdate = true;
  scene.add(root);

  const view = {
    update(dt, camera, time) { twinkle.value = time; for (const u of updates) u.update(time); sun.update(camera); },
    setQuality(q) { sun.setQuality(q); foliage.setQuality(q); plants.setQuality(q); air.mesh.visible = q !== 'low'; },
    dispose() { scene.remove(root); parts.forEach((p) => p.dispose()); scene.fog = previous.fog; scene.background = previous.background; },
  };
  view.setQuality(quality);
  return view;
}

/** Painted ring, a wall of light and a tall beam with a floating sign, so the shop is visible from anywhere. */
function createSellZone(map) {
  const { x, z, r } = map.shop, y = map.heightAt(x, z), group = new THREE.Group(), trash = [];
  const [c, g] = canvas(1024), C = 512;
  g.translate(C, C);
  const R = 500, wedge = (a) => { for (let i = 0; i < 48; i++) { g.fillStyle = i % 2 ? '#1d1d20' : '#ffc22e'; g.beginPath(); g.arc(0, 0, R, (i * Math.PI) / 24, ((i + 1) * Math.PI) / 24); g.arc(0, 0, a, ((i + 1) * Math.PI) / 24, (i * Math.PI) / 24, true); g.fill(); } };
  g.fillStyle = 'rgba(255,190,40,.16)'; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); wedge(462);
  g.fillStyle = 'rgba(255,214,90,.92)'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 210px "Trebuchet MS", sans-serif'; g.fillText('VÝKUP', 0, -10);
  g.font = '700 74px "Trebuchet MS", sans-serif'; g.fillText('sem s úlovky', 0, 130);
  const decal = texture(c, { repeat: false }), dg = new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2).rotateY(map.shop.yaw + Math.PI);
  const dm = new THREE.MeshBasicMaterial({ map: decal, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), disc = new THREE.Mesh(dg, dm);
  disc.position.set(x, y + 0.03, z); disc.renderOrder = 1; group.add(disc);
  const uT = { value: 0 }, beamMat = (h, a) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT },
    vertexShader: 'varying float vY, vFar; void main(){ vY = position.y; vFar = smoothstep(4., 22., length((modelMatrix * vec4(position, 1.)).xz - cameraPosition.xz)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    // Faint from close by, so that it does not hide what happens at the shop.
    fragmentShader: `varying float vY, vFar; uniform float uT; void main(){ float k = 1. - vY / ${h.toFixed(1)}; gl_FragColor = vec4(1., .66, .16, k * k * ${a.toFixed(2)} * (.15 + .85 * vFar) * (.85 + .15 * sin(uT * 2. - vY * .8))); }`,
  });
  for (const [rad, h, a] of [[r, 1.6, 0.4], [0.9, 60, 0.42]]) { const cg = new THREE.CylinderGeometry(rad, rad, h, 40, 1, true).translate(0, h / 2, 0), cm = beamMat(h, a), m = new THREE.Mesh(cg, cm); m.position.set(x, y, z); m.renderOrder = 3; group.add(m); trash.push(cg, cm); }
  const [sc, s] = canvas(512, 192);
  s.fillStyle = 'rgba(28,20,12,.88)'; s.beginPath(); s.roundRect(6, 6, 500, 180, 34); s.fill(); s.strokeStyle = '#ffc22e'; s.lineWidth = 10; s.stroke();
  s.fillStyle = '#ffd86b'; s.textAlign = 'center'; s.textBaseline = 'middle'; s.font = '900 104px "Trebuchet MS", sans-serif'; s.fillText('VÝKUP', 256, 100);
  const st = texture(sc, { repeat: false }), sm = new THREE.SpriteMaterial({ map: st, fog: false, transparent: true }), sprite = new THREE.Sprite(sm);
  sprite.position.set(x, y + 13, z); sprite.scale.set(8, 3, 1); sprite.renderOrder = 4; group.add(sprite);
  trash.push(dg, dm, decal, st, sm);
  return { group, sprite, update(t) { uT.value = t; sprite.position.y = y + 13 + Math.sin(t * 1.3) * 0.3; }, dispose() { trash.forEach((d) => d.dispose()); } };
}
