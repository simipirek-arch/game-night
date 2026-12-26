import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createHeightFog } from '../client/render/map/fog.js';
import { createWeather } from '../client/render/map/weather.js';
import { createWorld } from '../shared/world.js';
import { buildMap } from '../shared/maps/index.js';
import { stepTruck, createTruckState, setTruckPose } from '../client/game/truck.js';

function setup(snow = false) {
  const map = { id: 'x', half: 20, env: { fog: [0x99aabb, 60, 300], sun: [1, 1, 0], sunColor: 0xffeedd }, colliders: [{ min: [0, 3, 0], max: [6, 3.4, 6] }] };
  const scene = new THREE.Scene(); scene.environmentIntensity = 0.7;
  const heightFog = createHeightFog(map, scene), sky = { uniforms: { uStorm: { value: 0 }, uNight: { value: 0 }, uFlash: { value: 0 } } };
  scene.userData.sunColor = new THREE.Color(0xffeedd);
  const sun = { light: new THREE.DirectionalLight(0xffeedd, 3) }, hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.9), fill = new THREE.DirectionalLight(0xffffff, 0.3), tints = [new THREE.Color(0x808080)];
  const weather = createWeather({ map, scene, look: { snow }, sky, sun, hemi, fill, heightFog, tints });
  const state = () => JSON.stringify([sun.light.intensity, sun.light.color, hemi.intensity, fill.intensity, scene.environmentIntensity, scene.fog.near, scene.fog.far, scene.fog.color, scene.background, tints, scene.userData.sunColor,
    ...Object.values(heightFog.uniforms).map((u) => (Array.isArray(u.value) ? 0 : u.value)), ...Object.values(sky.uniforms).map((u) => u.value), weather.mesh.visible]);
  const run = (seconds) => { for (let t = 0; t < seconds; t += 1 / 60) { heightFog.update(1 / 60); weather.update(1 / 60, t); } };
  return { weather, state, run, sun, hemi };
}

for (const kind of ['storm', 'night', 'fog']) test(`${kind} fades in and out within a few seconds and leaves nothing behind`, () => {
  const { weather, state, run } = setup();
  run(0.1);
  const before = state();
  weather.set({ kind });
  run(1.5);
  assert.ok(weather.amount(kind) > 0.3, 'on its way');
  if (kind !== 'fog') assert.ok(weather.amount(kind) < 0.7);
  run(3);
  assert.ok(weather.amount(kind) > 0.99);
  assert.notEqual(state(), before);
  weather.flash(1); run(0.05);
  weather.set({ kind: null }); run(6);
  assert.equal(state(), before);
});

test('who joins late finds the weather as it is; one kind replaces the other', () => {
  const { weather, run, sun, hemi } = setup(true), day = sun.light.intensity;
  weather.set({ kind: 'night', t: 1 }); run(0.02);
  assert.equal(weather.amount('night'), 1);
  assert.ok(sun.light.intensity < day * 0.3);
  const dark = hemi.intensity;
  weather.set({ kind: 'night', vision: 1 }); run(2);
  assert.ok(hemi.intensity > dark * 1.3, 'animals see better');
  weather.set({ kind: 'storm' }); run(4);
  assert.equal(weather.amount('night'), 0); assert.equal(weather.amount('storm'), 1);
  assert.equal(weather.mesh.visible, true);
});

test('drops know the roofs', () => {
  const { weather } = setup(), t = weather.mesh.material.uniforms.uRoofs.value, at = (x, z) => t.image.data[(z + 20) * 40 + x + 20];
  assert.ok(Math.abs(at(3, 3) - 3.4) < 1e-5); assert.equal(at(-3, 3), -100);
});

test('a wet road takes a part of the grip', () => {
  const map = buildMap('city'), world = createWorld(map), { x, z } = map.shop, noop = () => {};
  const slide = (grip) => {
    const s = createTruckState(), run = (n) => { for (let i = 0; i < n; i++) stepTruck(s, { throttle: 0, steer: 0, handbrake: false }, 1 / 120, world, { engine: 0, grip }, noop); };
    setTruckPose(s, { p: [x, map.heightAt(x, z) + 0.05, z], yaw: 0, pitch: 0, roll: 0 }); run(60);
    s.v[0] = 4; run(12);
    return Math.abs(s.slip);
  };
  assert.ok(slide(0.85) > slide(1) * 1.02);
});
