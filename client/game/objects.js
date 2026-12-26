// Carcasses and flying things.
import { ANIMALS, ANIMAL_WEAPONS, BOSS, WEAPONS } from '../../shared/defs.js';
import { damp, lerpAngle } from './math.js';
import { truckPoint } from './truck.js';
import { dressCarcass, idOf } from './hats.js';

const point = [0, 0, 0];

/** Dead animals: loose ones follow snapshots, those in the bed or on a shoulder follow their carrier. */
export function createCarcasses({ scene, models, vehicle, actors }) {
  const list = new Map();
  const api = {
    list,
    setList(items) {
      const seen = new Set();
      for (const c of items) {
        seen.add(c.id);
        let e = list.get(c.id);
        if (!e) {
          const mesh = models.createCarcass(c.s, { gold: !!c.gold });
          if (!c.wild) dressCarcass(models, mesh, c.s, idOf(c.name));
          if (c.boss) mesh.scale.setScalar(BOSS.scale);
          scene.add(mesh);
          mesh.rotation.order = 'YXZ';
          mesh.position.set(c.p[0], c.p[1], c.p[2]);
          const wait = c.where === 'ground' ? actors.tumbling(c.p) : 0; // its animal is still falling over
          list.set(c.id, e = { id: c.id, mesh, pos: [...c.p], target: [...c.p], ry: 0, targetRy: 0, wait });
        }
        if (e.where && e.where !== 'ground' && c.where === 'ground') { e.pos = e.mesh.getWorldPosition(e.mesh.position.clone()).toArray(); }
        if (c.where === 'ground') e.target = [...c.p];
        e.s = c.s; e.where = c.where; e.slot = c.slot; e.by = c.by; e.wild = c.wild; e.name = c.name;
      }
      for (const e of [...list.values()]) if (!seen.has(e.id)) { e.mesh.removeFromParent(); list.delete(e.id); }
    },
    snapshot(rows) {
      for (const [id, x, y, z, ry] of rows) {
        const e = list.get(id);
        if (e) { e.target[0] = x; e.target[1] = y; e.target[2] = z; e.targetRy = ry; }
      }
    },
    /** camera carries the local player's own load. */
    update(dt, myId, camera, firstPerson) {
      for (const e of list.values()) {
        const m = e.mesh;
        if (e.wait > 0) e.wait -= dt;
        m.visible = !(e.wait > 0) && (e.where !== 'carried' || firstPerson || e.by !== myId);
        // Back to the scene after hanging on a carrier, also when that carrier's model is gone.
        if (m.parent !== scene && (e.where !== 'carried' || !actors.get(e.by))) scene.add(m);
        if (e.where === 'bed') {
          const slot = vehicle.model.bedSlot(e.slot ?? 0);
          truckPoint(vehicle.view, slot.pos, point);
          m.position.set(point[0], point[1], point[2]);
          m.rotation.set(vehicle.view.pitch, vehicle.view.yaw + (slot.ry || 0), vehicle.view.roll);
        } else if (e.where === 'carried') {
          const a = actors.get(e.by);
          if (e.by === myId && firstPerson) {
            // Slung at the lower left edge of the view.
            m.position.set(-0.75, -0.95 - ANIMALS[e.s].radius * 0.3, -0.9).applyQuaternion(camera.quaternion).add(camera.position);
            m.rotation.set(0, camera.rotation.y + 1.3, 0);
          } else if (a && m.parent !== a.model.carrySlot) {
            a.model.carrySlot.add(m);
            m.position.set(0, 0, 0); m.rotation.set(0, 0, 0);
          }
        } else {
          const k = damp(14, dt);
          for (let i = 0; i < 3; i++) e.pos[i] += (e.target[i] - e.pos[i]) * k;
          e.ry = lerpAngle(e.ry, e.targetRy, k);
          m.position.set(e.pos[0], e.pos[1], e.pos[2]);
          m.rotation.set(0, e.ry, 0);
        }
      }
    },
    clear() { api.setList([]); },
  };
  return api;
}

const UP = [0, 1, 0];
const FORK = { gravity: ANIMAL_WEAPONS.pitchfork.thrown.gravity, bounce: 0, direct: true, model: 'pitchfork' };
const POOP = { gravity: 18, bounce: 0, model: 'poop' };
const MAX_AGE = 95;

/** Projectiles are simulated here for looks only; the server decides where they end. */
export function createProjectiles({ scene, models, world, fx }) {
  const list = new Map(), dir = [0, 0, 0];
  function add(id, spec, o, v) {
    remove(id);
    let mesh;
    try { mesh = models.createProjectile(spec.model); } catch { mesh = models.createProjectile('bolt'); mesh.scale.setScalar(3); } // no model of its own yet
    mesh.position.set(o[0], o[1], o[2]);
    scene.add(mesh);
    list.set(id, { mesh, spec, p: [...o], v: [...v], rest: false, age: 0 });
  }
  function remove(id) {
    const e = list.get(id);
    if (e) { scene.remove(e.mesh); list.delete(id); }
  }
  return {
    list, remove,
    launch: (id, w, o, v) => add(id, WEAPONS[w]?.proj ?? FORK, o, v),
    poop: (id, o, v) => add(id, POOP, o, v),
    stick(id, p) {
      const e = list.get(id);
      if (!e) return;
      e.rest = true; e.mesh.position.set(p[0], p[1], p[2]); e.mesh.rotation.set(0, e.mesh.rotation.y, 0);
    },
    update(dt) {
      for (const [id, e] of list) {
        e.age += dt;
        if (e.age > MAX_AGE) { remove(id); continue; }
        if (e.rest) continue;
        e.v[1] -= e.spec.gravity * dt;
        const speed = Math.hypot(e.v[0], e.v[1], e.v[2]);
        for (let i = 0; i < 3; i++) dir[i] = e.v[i] / (speed || 1);
        const hit = speed > 0.05 && world.raycast(e.p, dir, speed * dt + 0.05);
        if (hit) {
          for (let i = 0; i < 3; i++) e.p[i] = hit.point[i] + hit.normal[i] * 0.06;
          const into = e.v[0] * hit.normal[0] + e.v[1] * hit.normal[1] + e.v[2] * hit.normal[2];
          const b = e.spec.bounce;
          for (let i = 0; i < 3; i++) e.v[i] = b ? (e.v[i] - hit.normal[i] * into) * 0.75 - hit.normal[i] * into * b : 0; // same as the server
          if (!b || Math.hypot(e.v[0], e.v[1], e.v[2]) < 0.6) e.rest = true;
        } else for (let i = 0; i < 3; i++) e.p[i] += e.v[i] * dt;
        e.mesh.position.set(e.p[0], e.p[1], e.p[2]);
        if (speed > 9) fx.trail(id, e.p, e.spec.direct ? 0xdfe8ff : 0xffe2b0, e.spec.direct ? 0.05 : 0.1);
        if (e.spec.model === 'dynamite' && (e.fuse = (e.fuse ?? 0) - dt) < 0) { e.fuse = 0.07; fx.sparks(e.p, UP, 2, 2.5); }
        if (e.spec.direct) e.mesh.rotation.set(Math.asin(dir[1]), Math.atan2(-dir[0], -dir[2]), 0, 'YXZ');
        else if (!e.rest) { e.mesh.rotation.x += dt * 7; e.mesh.rotation.y += dt * 4; }
      }
    },
    clear() { for (const id of [...list.keys()]) remove(id); },
  };
}
