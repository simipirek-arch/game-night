// Things on the map on this client: their pictures, bodies and bullets, trampolines, the ride on a zipline and what the server says about them.
// The server decides who broke or ate what (server/gadgets.js); jumps and rides are movement, so they happen here.
import { F, GADGETS } from '../../shared/defs.js';
import { isTarget, rayGadget } from '../../shared/maps/gadgets.js';
import { createGadgetView } from '../render/gadgets.js';
import { clamp } from './math.js';

const READY = 0, BURNING = 1, USED = 2;
const { zipline: ZIP, trampoline: PAD, barrel: BARREL } = GADGETS;
const STEP_ON = 0.3;             // metres below the top of a barrel from which feet still get onto it
const RIDE_START = 4, RIDE_ACCEL = 14, CATCH = 0.22; // m/s, m/s2, seconds until the hands are at the rope
const HOP = 3.2;                 // m/s upwards when letting go
const RETRY = 0.35;              // seconds after a ride before the rope can be caught again
const UP = [0, 1, 0];

export function createGadgets({ world, scene, fx, audio, sfx, ui, actors }) {
  const { map } = world, list = (map.gadgets ?? []).map((x) => ({ ...x, def: GADGETS[x.type], state: READY, at: 0, dip: 0, dipV: 0, over: false }));
  const of = (...types) => list.filter((x) => types.includes(x.type));
  const targets = list.filter((x) => isTarget(x.type)), solid = list.filter((x) => x.def.solid), pads = of('trampoline'), food = of('stand', 'feeder'), ropes = of('zipline'), barrels = of('barrel');
  for (const x of ropes) { x.d = x.to.map((v, i) => v - x.p[i]); x.len = Math.hypot(...x.d); for (let i = 0; i < 3; i++) x.d[i] /= x.len; }
  const view = createGadgetView(scene, list, map.heightAt);
  const ride = { x: null, s: 0, dir: 1, speed: 0, t: 0, from: [0, 0, 0] };
  const top = [0, 0, 0], hands = [0, 0, 0];
  let time = 0, truckAt = 0, letGoAt = -9;

  function setState(x, s) {
    if (x.state === s) return;
    x.state = s; x.at = time;
    view.set(x, s);
  }

  /** Nearest place on a rope that somebody with feet at p can reach. */
  function ropeAt(p) {
    let best = null, d = ZIP.reach;
    for (const x of ropes) {
      const a = x.p, s = clamp((p[0] - a[0]) * x.d[0] + (p[1] + 1.6 - a[1]) * x.d[1] + (p[2] - a[2]) * x.d[2], 0.3, x.len - 0.3);
      const l = Math.hypot(a[0] + x.d[0] * s - p[0], a[1] + x.d[1] * s - p[1] - 1.6, a[2] + x.d[2] * s - p[2]);
      if (l < d) { d = l; best = { x, s }; }
    }
    return best;
  }

  const api = {
    list, view,
    get riding() { return ride.x !== null; },
    /** First thing on the way of a bullet before `limit`: {x, dist} or null. */
    ray(o, d, limit) {
      let best = null, at = limit;
      for (const x of targets) {
        if (x.state !== READY) continue;
        const t = rayGadget(o, d, x, at);
        if (t < at) { at = t; best = x; }
      }
      return best && { x: best, dist: at };
    },
    /** What F does here, in the form of interact.js, or null. */
    find(me, p) {
      if (ride.x) return { prompt: 'Mezerník – pustit se lana', press: { a: 'letgo' }, hold: null };
      for (const x of food) {
        if (x.def.who !== me.role || Math.hypot(x.p[0] - p[0], x.p[2] - p[2]) > x.def.reach || Math.abs(x.p[1] - p[1]) > 2) continue;
        if (x.state === USED) return { prompt: `${x.def.name}: prázdno, doplní se za ${Math.max(1, Math.ceil(x.def.again - (time - x.at)))} s`, press: null, hold: null };
        if (me.hp >= me.maxHp) return null;
        return { prompt: `F – ${x.def.prompt}`, press: { a: 'use', id: x.i }, hold: null };
      }
      return time - letGoAt > RETRY && ropeAt(p) ? { prompt: `F – ${ZIP.prompt}`, press: { a: 'zip' }, hold: null } : null;
    },

    // --- zipline ---
    /** Takes hold of the rope; the way goes to the end the player looks at, from an end to the other one. */
    grab(body) {
      const at = ropeAt(body.p);
      if (!at) return false;
      const { x, s } = at, look = -Math.sin(body.yaw) * x.d[0] - Math.cos(body.yaw) * x.d[2];
      Object.assign(ride, { x, s, dir: s < 3 ? 1 : s > x.len - 3 ? -1 : look >= 0 ? 1 : -1, speed: RIDE_START, t: 0 });
      for (let i = 0; i < 3; i++) ride.from[i] = body.p[i];
      body.stepY = 0;
      sfx('hit_metal', { vol: 0.5 });
      audio.play('slide', { vol: 0.5 });
      return true;
    },
    letGo(body, jump) {
      const { x, dir, speed } = ride;
      if (!x) return;
      ride.x = null; letGoAt = time;
      for (let i = 0; i < 3; i++) body.v[i] = x.d[i] * dir * speed;
      if (jump) { body.v[1] += HOP; audio.play('jump', { vol: 0.45 }); }
      body.ground = false; body.flags = 0;
    },
    drop() { ride.x = null; },
    /** One step of the ride instead of the ordinary movement. hang = feet below the rope. */
    ride(body, dt, keys, height, radius) {
      const { x } = ride;
      for (let i = 0; i < 3; i++) body.prev[i] = body.p[i];
      body.prevEye = body.eye; body.prevRoll = body.roll;
      if ('prevLean' in body) body.prevLean = body.lean;
      ride.speed = Math.min(ZIP.speed, ride.speed + RIDE_ACCEL * dt);
      ride.s += ride.speed * ride.dir * dt; ride.t += dt;
      const hang = height + 0.25, k = Math.min(1, ride.t / CATCH);
      for (let i = 0; i < 3; i++) {
        const to = x.p[i] + x.d[i] * ride.s - (i === 1 ? hang : 0);
        body.p[i] = k < 1 ? ride.from[i] + (to - ride.from[i]) * k : to;
        body.v[i] = x.d[i] * ride.dir * ride.speed;
      }
      body.ground = false; body.flags = 0;
      const pressed = keys.jumpPressed;
      keys.jumpPressed = keys.crouchPressed = false;
      const end = ride.dir > 0 ? ride.s > x.len - 0.7 : ride.s < 0.7;
      if (pressed) api.letGo(body, true);
      else if (end || k === 1 && world.collideCircle(body.p[0], body.p[2], radius * 0.8, body.p[1] + 0.3, body.p[1] + height)[2]) {
        ride.speed *= 0.35;
        api.letGo(body, false);
      }
    },

    // --- bodies ---
    /** After a step on foot: barrels and crates stand in the way or carry whoever is on them, trampolines throw. */
    touch(body, radius, height, jump) {
      const p = body.p, v = body.v;
      for (const x of solid) {
        if (x.state === USED) continue;
        const dx = p[0] - x.p[0], dz = p[2] - x.p[2], reach = radius + x.def.r;
        if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
        const d = Math.hypot(dx, dz), y = x.p[1] + x.def.h;
        if (d > reach || p[1] > y + 0.02 || p[1] + height < x.p[1]) continue;
        if (p[1] > y - STEP_ON && v[1] <= 0.6) { if (d < x.def.r + radius * 0.4) { p[1] = y; v[1] = 0; body.ground = true; body.flags |= F.GROUND; } continue; }
        const nx = d > 0.01 ? dx / d : 1, nz = d > 0.01 ? dz / d : 0, into = v[0] * nx + v[2] * nz;
        p[0] += nx * (reach - d); p[2] += nz * (reach - d);
        if (into < 0) { v[0] -= nx * into; v[2] -= nz * into; }
      }
      for (const x of pads) {
        if (v[1] > 2 || Math.abs(p[0] - x.p[0]) > PAD.r || p[1] < x.p[1] - 0.3 || p[1] > x.p[1] + PAD.h + 0.05 || Math.hypot(p[0] - x.p[0], p[2] - x.p[2]) > PAD.r * 0.88) continue;
        p[1] = x.p[1] + PAD.h + 0.06; v[1] = PAD.up + (jump ? 2 : 0);
        body.ground = false; body.flags &= ~F.GROUND;
        boing(x, 1);
      }
    },
    /** The own truck hops over a trampoline. */
    truck(sim) {
      if (!sim.ground || time - truckAt < 1) return;
      for (const x of pads) {
        if (Math.hypot(sim.p[0] - x.p[0], sim.p[2] - x.p[2]) > PAD.r + 1.2 || Math.abs(sim.p[1] - x.p[1]) > 1) continue;
        truckAt = time;
        sim.v[1] = PAD.truckUp; sim.ground = false;
        boing(x, 1.4);
      }
    },

    // --- news from the server ---
    sync(s) { for (const x of list) if (x.i < s.length) setState(x, Number(s[x.i]) || 0); },
    change(e) {
      const x = list[e.i];
      if (!x) return;
      const was = x.state, at = { pos: x.p, vol: 0.9 };
      setState(x, e.s);
      top[0] = x.p[0]; top[1] = x.p[1] + x.def.h * 0.8; top[2] = x.p[2];
      if (e.s === READY) { if (was !== READY) fx.dust(x.p); return; }
      if (x.type === 'barrel' && e.s === BURNING) { sfx('hit_metal', at); fx.sparks(top, UP, 14); } else if (x.type === 'crate') {
        sfx('chop', at);
        for (let i = 0; i < 4; i++) fx.impact([x.p[0], x.p[1] + 0.25 + i * 0.15, x.p[2]], [Math.sin(i * 1.6) * 0.7, 0.7, Math.cos(i * 1.6) * 0.7], 'wood');
        fx.dust(top);
      } else if (x.type === 'trap') { audio.play('clang', at); fx.sparks(top, UP, 8); } else if (x.def.heal) audio.play('bite', at);
    },
    loot(e, mine) {
      if (!mine) return;
      if (e.k === 'money') { audio.play('cash', { vol: 0.8 }); ui.popup(`Bedna: +${e.n} $`); } else if (e.k === 'ammo') { audio.play('reload', { vol: 0.7 }); ui.popup('Bedna: +1 zásobník do všech zbraní'); } else if (e.k === 'heal') { audio.play('revive', { vol: 0.7 }); ui.popup(`+${e.n} zdraví`); } else { audio.play('revive', { vol: 0.6, rate: 1.4 }); ui.popup(`Rychlé nohy na ${e.n} s!`); }
    },

    update(dt, camera) {
      time += dt;
      for (const x of barrels) {
        if (x.state !== BURNING) continue;
        view.glow(x, 0.5 + 0.5 * Math.sin((time - x.at) * 38));
        if (Math.random() < dt * 30) { top[0] = x.p[0]; top[1] = x.p[1] + BARREL.h; top[2] = x.p[2]; fx.sparks(top, UP, 3); }
      }
      for (const x of pads) {
        if (Math.hypot(x.p[0] - camera.position.x, x.p[2] - camera.position.z) > 60) continue;
        let over = false;
        for (const a of actors.list.values()) if (a.visible && !a.self && Math.abs(a.pos[1] - x.p[1] - PAD.h) < 0.5 && Math.hypot(a.pos[0] - x.p[0], a.pos[2] - x.p[2]) < PAD.r) over = true;
        if (over && !x.over) boing(x, 0.8);
        x.over = over;
        if (Math.abs(x.dip) + Math.abs(x.dipV) < 0.002) continue;
        x.dipV += (-x.dip * 420 - x.dipV * 9) * Math.min(dt, 0.02); x.dip += x.dipV * Math.min(dt, 0.02);
        view.pad(x, clamp(x.dip, -0.25, 0.42));
      }
      if (ride.x && Math.random() < dt * 14) { // sparks of the pulley
        for (let i = 0; i < 3; i++) hands[i] = ride.x.p[i] + ride.x.d[i] * ride.s;
        fx.sparks(hands, UP, 2);
      }
    },
    dispose() { ride.x = null; view.dispose(); },
  };
  function boing(x, k) {
    x.dipV = 7 * k;
    audio.play('jump', { pos: x.p, vol: 0.9 * Math.min(1, k), rate: 0.6 });
    sfx('kick', { pos: x.p, vol: 0.35 });
  }
  return api;
}
