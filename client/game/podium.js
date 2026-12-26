// The three best ones on a podium in the middle of the map, seen behind the result. Uses the light of the match and the material of
// the models, so no shader has to be compiled for it.
import * as THREE from 'three';
import { M, bodyMaterial } from '../render/models/materials.js';
import { ANIMAL_WEAPONS, F, WEAPONS, colorOf } from '../../shared/defs.js';
import { damp } from './math.js';
import { dress } from './hats.js';

const BACK = 9.6;            // metres from the camera to the podium
const PLACES = [{ x: 0, h: 1.05 }, { x: -1.62, h: 0.72 }, { x: 1.62, h: 0.48 }]; // first, second (left in the picture), third
const WIDTH = 1.5, DEPTH = 1.5;
const FOV = 60, ASIDE = 0.262, DROP = 0.074; // degrees; radians by which the podium stands left of and above the middle
const SKY = 60;              // metres above the shop when there is no room on the ground
// Segments of the digits: [x, y, width, height] in units of the digit.
const H = (y) => [0, y, 1, 0.24], V = (x, y) => [x, y, 0.24, 0.55];
const DIGITS = [[V(0, 0.28), V(0, -0.28)], [H(0.55), V(0.38, 0.28), H(0), V(-0.38, -0.28), H(-0.55)], [H(0.55), V(0.38, 0.28), H(0), V(0.38, -0.28), H(-0.55)]];

function blocks() {
  const boxes = [], add = (x, y, z, w, h, d, color, surface = M.plastic) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); boxes.push([g, new THREE.Color(color), surface]); };
  const tops = ['#ffd23f', '#dfe4ea', '#d9854a'];
  PLACES.forEach(({ x, h }, i) => {
    add(x, h / 2, 0, WIDTH, h, DEPTH, i ? '#5b3b20' : '#6d4724');
    add(x, h + 0.04, 0, WIDTH + 0.1, 0.08, DEPTH + 0.1, tops[i], M.glossy);
    for (const [dx, dy, w, hh] of DIGITS[i]) add(x + dx * 0.26, h - 0.27 + dy * 0.26, DEPTH / 2 + 0.03, w * 0.26, hh * 0.27, 0.06, tops[i]);
  });
  add(0, 0.03, 0.1, 6.2, 0.06, 3.2, '#2b1e13');
  const pos = [], norm = [], col = [], surf = [], index = [];
  for (const [g, c, [kind, rough, metal]] of boxes) {
    const base = pos.length / 3;
    pos.push(...g.attributes.position.array); norm.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) { col.push(c.r, c.g, c.b); surf.push(kind, Math.max(0.35, rough) * 255, metal * 0.6 * 255, 255); }
    for (const i of g.index.array) index.push(base + i);
    g.dispose();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geometry.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geometry.setAttribute('surf', new THREE.Float32BufferAttribute(surf, 4));
  geometry.setIndex(index);
  return geometry;
}

/** A level place near the shop with a free view. Returns {x, y, z, yaw}: yaw is where the podium looks. */
export function findStage({ world, map, avoid = [] }) {
  const ring = [[0, 0], [2.6, 0], [-2.6, 0], [0, 2.4], [0, -1.6], [1.8, 1.8], [-1.8, 1.8]], from = [0, 0, 0], d = [0, 0, 0];
  let best = null, score = -Infinity;
  for (let i = 0; i < 90; i++) {
    const a = i * 2.4, r = 6 + i * 0.55, x = map.shop.x + Math.cos(a) * r, z = map.shop.z + Math.sin(a) * r, y = map.heightAt(x, z);
    if (Math.abs(x) > map.half - 12 || Math.abs(z) > map.half - 12 || map.waterLevel != null && y < map.waterLevel + 0.3) continue;
    if (avoid.some((p) => Math.hypot(p[0] - x, p[2] - z) < 7) || ring.some(([dx, dz]) => Math.abs(world.groundAt(x + dx, z + dz, y + 3) - y) > 0.35) || world.collideCircle(x, z, 3.2, y + 0.4, y + 3)[2]) continue;
    from[0] = x; from[1] = y + 1.7; from[2] = z;
    for (let k = 0; k < 8; k++) {
      const yaw = k * Math.PI / 4;
      let room = 99, behind = 0;
      for (const side of [-0.32, 0, 0.32]) {
        d[0] = Math.sin(yaw + side); d[1] = 0.02; d[2] = Math.cos(yaw + side);
        room = Math.min(room, world.raycast(from, d, 12)?.dist ?? 12);
        d[0] = -d[0]; d[2] = -d[2]; d[1] = 0;
        behind += Math.min(30, world.raycast(from, d, 40)?.dist ?? 40) / 3;
      }
      if (room < BACK + 1.2 || Math.abs(map.heightAt(x + Math.sin(yaw) * BACK, z + Math.cos(yaw) * BACK) - y) > 1.1) continue;
      const s = behind - r * 0.15; // something to see behind them, but not far away
      if (s > score) { score = s; best = { x, y, z, yaw }; }
    }
  }
  return best ?? { x: map.shop.x, y: map.heightAt(map.shop.x, map.shop.z) + SKY, z: map.shop.z, yaw: 0 };
}

const most = (byKind, ids) => ids.reduce((best, id) => ((byKind?.[id] ?? 0) > (byKind?.[best] ?? 0) ? id : best), null);
const HUNTER_MOVES = ['shoot', 'reload', 'kick'], ANIMAL_MOVES = ['quack', 'attack', 'special'];

export function createPodium({ scene, models, world, map, camera, rig, fx }) {
  let on = false, stage = null, mesh = null, time = 0, feathers = 0.4;
  const people = [], labels = [], v = new THREE.Vector3(), eye = [0, 0, 0], NO_SHAKE = { x: 0, y: 0, r: 0 };

  return {
    get active() { return on; },
    /** players = the best three (rows of `R`), stats = matchStats. */
    show(players, stats, avoid) {
      this.hide();
      stage = findStage({ world, map, avoid });
      mesh ??= new THREE.Mesh(blocks(), bodyMaterial);
      mesh.position.set(stage.x, stage.y, stage.z); mesh.rotation.y = stage.yaw;
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
      mesh.updateMatrixWorld();
      players.forEach((p, i) => {
        const hunter = p.role === 'hunter', color = colorOf(p.team), kinds = stats?.[p.id]?.byKind;
        const model = hunter ? models.createHunter({ color, name: String(p.name) }) : models.createAnimal(p.species, { color, name: null });
        model.group.rotation.order = 'YXZ';
        dress(models, model, p.id);
        model.setTagVisible?.(false);
        scene.add(model.group);
        const place = PLACES[i];
        people.push({ model, hunter, place, wait: 0.8 + i * 0.9, hop: 0, at: 0,
          weapon: hunter ? most(kinds, Object.keys(WEAPONS)) ?? 'pistol' : null, arm: hunter ? null : most(kinds, Object.keys(ANIMAL_WEAPONS)) });
        labels.push({ x: 0, y: 0, size: 0 });
      });
      time = 0; on = true;
    },
    /** Places the camera. */
    update(dt) {
      if (!on) return false;
      time += dt;
      const c = Math.cos(stage.yaw), s = Math.sin(stage.yaw);
      for (const p of people) {
        const g = p.model.group, { x, h } = p.place;
        // The winner hops for joy, the others show what they have.
        p.wait -= dt;
        if (p.wait <= 0) {
          p.wait = 1.6 + Math.random() * 2.2;
          if (p.place.x === 0 || Math.random() < 0.4) p.hop = 0.5;
          else { const list = p.hunter ? HUNTER_MOVES : ANIMAL_MOVES; p.model.trigger(p.arm && p.arm !== 'natural' ? 'swing' : list[Math.floor(Math.random() * list.length)], p.arm ? { arm: p.arm, combo: 0, dur: 0.7 } : undefined); }
        }
        p.hop = Math.max(0, p.hop - dt);
        const up = p.hop > 0 ? Math.sin(p.hop / 0.5 * Math.PI) * 0.42 : 0;
        const drop = Math.max(0, 0.55 - time) * 9; // they fall onto their places
        g.position.set(stage.x + c * x, stage.y + h + 0.08 + up + drop, stage.z - s * x);
        g.rotation.y = stage.yaw + Math.PI + x * 0.14 + Math.sin(time * 0.7 + x) * 0.12; // models look towards -z
        g.visible = true;
        p.model.setState({ speed: 0, vy: up || drop ? 2 : 0, flags: up || drop ? 0 : F.GROUND, pitch: 0, weapon: p.weapon, arm: p.arm, blocking: false, revving: false, dt, time, down: false, dead: false, seat: 0, steer: 0, move: 0 });
      }
      if ((feathers -= dt) < 0) { feathers = 1.3 + Math.random(); fx.feathers([stage.x + (Math.random() - 0.5) * 4, stage.y + 3.6, stage.z + (Math.random() - 0.5) * 2]); }
      const yaw = stage.yaw + Math.sin(time * 0.21) * 0.07, back = BACK + 2.2 * (1 - damp(1.6, time)); // comes closer at first
      eye[0] = stage.x + Math.sin(yaw) * back; eye[1] = Math.max(stage.y + 1.75, map.heightAt(stage.x + Math.sin(yaw) * back, stage.z + Math.cos(yaw) * back) + 0.6); eye[2] = stage.z + Math.cos(yaw) * back;
      rig.setFov(FOV, 1, 0);
      rig.firstPerson(eye, yaw - ASIDE, Math.atan2(stage.y + 1.45 - eye[1], back) - DROP, 0, NO_SHAKE);
      camera.updateMatrixWorld();
      return true;
    },
    /** Where the names belong, 0..1 of the picture: on the ground before each block. */
    labels() {
      people.forEach((p, i) => {
        v.set(p.place.x, 0, DEPTH / 2 + 0.3).applyMatrix4(mesh.matrixWorld).project(camera);
        labels[i].x = v.x / 2 + 0.5; labels[i].y = 0.5 - v.y / 2;
      });
      return labels;
    },
    hide() {
      on = false;
      for (const p of people) { p.model.group.removeFromParent(); p.model.dispose(); }
      people.length = labels.length = 0;
      mesh?.removeFromParent();
    },
    dispose() { this.hide(); mesh?.geometry.dispose(); mesh = null; },
  };
}
