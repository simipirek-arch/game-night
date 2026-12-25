// Turns trigger pulls into rays: what was hit, tracers, impacts and the message for the server.
import { Vector3 } from 'three';
import { ANIMALS, F, MOUNTED, UPGRADES } from '../../shared/defs.js';
import { rayActor } from '../../shared/world.js';
import { rayTruck } from './truck.js';
import { spreadDir } from './weapons.js';
import { createSfx } from './sfx.js';
import { roundVec } from './math.js';
import { flame } from './moods.js';

const RANGE = 350;
const SHELL_KIND = { pistole: 'pistol', samopaly: 'pistol', brokovnice: 'shotgun', pušky: 'rifle', odstřelovačky: 'heavy', těžké: 'heavy' };
const NO_SHELL = new Set(['revolver', 'double', 'ducknade', 'railgun', 'crossbow', 'musket', 'flamer', 'harpoon', 'netgun', 'lever']);
const LATE_SHELL = { pump: 0.32, hunting: 0.42, awp: 0.42 }; // seconds until the action is worked
const TRACERS = 5; // per shot; pellets beyond this only leave impacts

export function createShooting({ world, actors, vehicle, fx, audio, viewModel, net, camera, things = null, isFoe = (a) => a.kind === 'hunter' }) {
  const end = [0, 0, 0], from = [0, 0, 0], muzzle = new Vector3();
  const near = [], port = [0, 0, 0], velocity = [0, 0, 0], sfx = createSfx(audio);
  let carrier = [0, 0, 0]; // velocity of the shooter

  /** First solid thing along the ray: world or truck. */
  function wallDistance(o, d, skipTruck, range = RANGE) {
    const hit = world.raycast(o, d, range);
    const dist = hit ? hit.dist : range;
    const truck = skipTruck || vehicle.flipped ? Infinity : rayTruck(vehicle.view, o, d, dist);
    const thing = things?.ray(o, d, Math.min(dist, truck)); // a barrel, a crate or a trap
    if (thing) return { dist: thing.dist, hit: null, truck: false, thing: thing.x };
    return { dist: Math.min(dist, truck), hit: truck < dist ? null : hit, truck: truck < dist };
  }

  /** Actors along the ray before the wall, nearest first. */
  function actorsAlong(o, d, limit) {
    near.length = 0;
    for (const a of actors.list.values()) {
      if (!a.visible || a.self || a.st !== 'alive' || a.flags & F.BURROW) continue;
      const dx = a.pos[0] - o[0], dy = a.pos[1] - o[1], dz = a.pos[2] - o[2];
      const along = dx * d[0] + dy * d[1] + dz * d[2];
      const off = dx * dx + dy * dy + dz * dz - along * along;
      if (off > 9 || along < -3) continue;
      const hit = rayActor(o, d, a.pos, a.spec, (a.flags & (F.CROUCH | F.SLIDE)) !== 0);
      if (hit && hit.dist < limit) near.push({ a, dist: hit.dist, part: hit.part });
    }
    return near.sort((x, y) => x.dist - y.dist);
  }

  function impact(o, d, wall) {
    for (let i = 0; i < 3; i++) end[i] = o[i] + d[i] * wall.dist;
    if (wall.hit) {
      const kind = wall.hit.tag === 'ground' ? world.map.groundType(end[0], end[2]) : wall.hit.tag ?? 'stone';
      const bounced = fx.impact(end, wall.hit.normal, kind, d);
      if (performance.now() - heard < 70) return; // one of a volley is enough
      heard = performance.now();
      const at = { pos: [end[0], end[1], end[2]], vol: 0.5 };
      if (bounced) sfx('ricochet', at); else if (kind === 'metal') sfx('hit_metal', at); else if (kind === 'water') sfx('splash', at);
    } else if (wall.truck) metal(d);
    else if (wall.thing) { from[0] = -d[0]; from[1] = -d[1]; from[2] = -d[2]; fx.impact(end, from, wall.thing.type === 'crate' ? 'wood' : 'metal'); }
  }
  /** Sparks on something that moves, so there is no mark. Point in end. */
  function metal(d) { from[0] = -d[0]; from[1] = -d[1]; from[2] = -d[2]; fx.sparks(end, from, 9); }

  /** A burst of fire from the nozzle to where it ends. */
  function jet(a, b) {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], l = Math.hypot(x, y, z) || 1, speed = 24, life = Math.min(0.6, l / speed);
    for (let i = 0; i < 3; i++) {
      const k = i * 0.03, wild = () => (Math.random() - 0.5) * 2.2;
      flame(fx, a[0] + x * k, a[1] + y * k, a[2] + z * k, x / l * speed + wild(), y / l * speed + wild(), z / l * speed + wild(), life * (0.75 + Math.random() * 0.35), 0.24 + Math.random() * 0.32);
    }
    if (Math.random() < 0.25) fx.smoke(b);
  }

  /** Damage of a hit as the server counts it, for the number shown at once. */
  function estimate(def, part, dist, level) {
    const [a, b, min] = def.falloff ?? [999, 999, 1];
    const far = dist <= a ? 1 : dist >= b ? min : 1 - (1 - min) * (dist - a) / (b - a);
    return def.dmg * far * (part === 'head' ? def.head ?? 1 : 1) * (1 + level * UPGRADES.dmg.step);
  }

  // Cartridge cases of guns that are worked by hand leave later, and every case is heard when it lands.
  const cases = Array.from({ length: 12 }, () => ({ eject: 0, land: 0, kind: '' }));
  let nextCase = 0, heard = 0;
  function eject(id, def) {
    const kind = SHELL_KIND[def.cat];
    if (!kind || NO_SHELL.has(id)) return;
    const c = cases[nextCase++ % cases.length];
    c.kind = kind; c.eject = LATE_SHELL[id] ?? 0; c.land = c.eject + 0.55;
    if (!c.eject) throwCase(c);
  }
  function throwCase(c) {
    c.eject = -1;
    if (viewModel.shellPort) viewModel.shellPort(muzzle);
    else camera.localToWorld(muzzle.set(0.1, -0.085, -0.42));
    port[0] = muzzle.x; port[1] = muzzle.y; port[2] = muzzle.z;
    const e = camera.matrixWorld.elements, side = 1.5 + Math.random() * 0.9, up = 1.3 + Math.random() * 0.8, back = Math.random() * 0.6;
    for (let i = 0; i < 3; i++) velocity[i] = e[i] * side + e[4 + i] * up + e[8 + i] * back + carrier[i];
    fx.shell(port, velocity, c.kind, world.groundAt(port[0], port[2], port[1]));
  }

  return {
    /** Once per frame; v = velocity of the local player. */
    update(dt, v) {
      carrier = v;
      for (const c of cases) {
        if (c.eject > 0 && (c.eject -= dt) <= 0) throwCase(c);
        if (c.land > 0 && (c.land -= dt) <= 0) sfx('shell', { vol: 0.35 });
      }
    },
    /**
     * Fires a hitscan weapon. Returns 'head', 'hit', 'tough' or null for the hit marker. onHit(target, amount, part, point) is
     * called once per actor hit, with the damage estimated for the attacker's upgrade level.
     */
    hitscan(id, def, o, aim, spreadDeg, seated, onHit, level = 0) {
      const dirs = [], hits = new Map(), totals = new Map();
      let best = null;
      if (def === MOUNTED) vehicle.gunMuzzle(muzzle); else viewModel.muzzle(muzzle);
      from[0] = muzzle.x; from[1] = muzzle.y; from[2] = muzzle.z;
      const start = [from[0], from[1], from[2]];
      for (let i = 0; i < def.pellets; i++) {
        const d = spreadDir(aim, spreadDeg);
        dirs.push(roundVec(d, 4));
        const wall = wallDistance(o, d, seated, def.range);
        const found = def.type === 'ranged' ? actorsAlong(o, d, wall.dist).filter((h) => isFoe(h.a)) : seated ? actorsAlong(o, d, wall.dist).filter((h) => h.a.seat == null) : actorsAlong(o, d, wall.dist); // guns of animals; riders do not hit each other
        let stop = wall.dist, blocked = false;
        for (const h of found) {
          const key = `${h.a.id}:${h.part}`;
          const entry = hits.get(key) ?? { id: h.a.id, part: h.part, n: 0 };
          entry.n++; hits.set(key, entry);
          const amount = estimate(def, h.part, h.dist, level) * (h.a.flags & F.TOUGH ? 1 - ANIMALS.boar.special.reduce : 1);
          const sum = totals.get(h.a) ?? { amount: 0, part: 'body', p: null };
          sum.amount += amount; if (h.part === 'head') sum.part = 'head';
          totals.set(h.a, sum);
          for (let j = 0; j < 3; j++) end[j] = o[j] + d[j] * h.dist;
          sum.p ??= [end[0], end[1], end[2]];
          if (h.a.flags & F.TOUGH) metal(d); else if (i < TRACERS) fx.blood(end);
          h.a.model.flash();
          if (h.a.kind === 'animal' && ANIMALS[h.a.species].fly) fx.feathers(end);
          if (h.a.flags & F.TOUGH) best ??= 'tough'; else if (h.part === 'head') best = 'head'; else if (best !== 'head') best = 'hit';
          if (!def.pierce) { stop = h.dist; blocked = true; break; }
        }
        if (!blocked) {
          if (!def.flame) impact(o, d, wall);
          if (wall.truck) { const e = hits.get('truck') ?? { id: 'truck', part: 'body', n: 0 }; e.n++; hits.set('truck', e); }
          if (wall.thing) { const id = `g${wall.thing.i}`, e = hits.get(id) ?? { id, part: 'body', n: 0 }; e.n++; hits.set(id, e); }
        }
        if (i < TRACERS) for (let j = 0; j < 3; j++) end[j] = o[j] + d[j] * stop;
        if (def.flame) jet(start, end); else if (i < TRACERS) fx.tracer(start, end, def.beam);
      }
      for (const [a, sum] of totals) onHit(a.id, sum.amount, sum.part, sum.p);
      if (!def.silent && !def.flame) fx.muzzle(start, aim, Math.min(1.8, 0.7 + def.recoil[0] * 0.18));
      eject(id, def);
      net.send({ t: 'shoot', w: id, o: roundVec(o, 3), d: dirs, hits: [...hits.values()] });
      return best;
    },

    projectile(id, def, o, aim, spreadDeg) {
      viewModel.muzzle(muzzle);
      if (def.cat !== 'výbušniny') fx.muzzle([muzzle.x, muzzle.y, muzzle.z], aim);
      net.send({ t: 'shoot', w: id, o: roundVec(o, 3), d: [roundVec(spreadDir(aim, spreadDeg), 4)] });
    },

    /** Somebody else's shot: tracers from the drawn gun, impacts, sound. */
    remote(e, def) {
      const a = actors.get(e.id);
      for (let j = 0; j < 3; j++) from[j] = e.o[j];
      if (a?.visible) {
        const d = e.d[0];
        if (def === MOUNTED) { vehicle.gunMuzzle(muzzle); from[0] = muzzle.x; from[1] = muzzle.y; from[2] = muzzle.z; } else if (a.model.muzzle) { a.model.muzzle(muzzle); from[0] = muzzle.x; from[1] = muzzle.y; from[2] = muzzle.z; } else {
          actors.eye(a, from);
          for (let j = 0; j < 3; j++) from[j] += d[j] * 0.8;
          from[1] -= 0.18;
        }
      }
      const start = [from[0], from[1], from[2]];
      for (let i = 0; i < e.d.length; i++) {
        const d = e.d[i], wall = wallDistance(e.o, d, a?.seat != null, def.range);
        const found = actorsAlong(e.o, d, wall.dist).find((h) => h.a.id !== e.id && (a?.seat == null || h.a.seat == null));
        const dist = found && !def.pierce ? found.dist : wall.dist;
        if (dist === wall.dist && !def.flame) impact(e.o, d, wall);
        for (let j = 0; j < 3; j++) end[j] = e.o[j] + d[j] * dist;
        if (def.flame) jet(start, end); else if (i < TRACERS) fx.tracer(start, end, def.beam);
      }
      if (!def.silent && !def.flame) fx.muzzle(start, e.d[0], Math.min(1.8, 0.7 + (def.recoil?.[0] ?? 1) * 0.18));
      const kind = SHELL_KIND[def.cat];
      if (a?.visible && kind && !NO_SHELL.has(e.w) && Math.hypot(start[0] - camera.position.x, start[2] - camera.position.z) < 14) {
        const d = e.d[0];
        for (let j = 0; j < 3; j++) port[j] = start[j] - d[j] * 0.5;
        velocity[0] = -d[2] * 1.8 + a.v[0]; velocity[1] = 1.8; velocity[2] = d[0] * 1.8 + a.v[2];
        fx.shell(port, velocity, kind, a.pos[1]);
      }
      actors.trigger(e.id, 'shoot');
      if (def.sound) sfx(def.sound, { pos: start }); else audio.play(`shot_${e.w}`, { pos: start, vol: def.silent ? 0.35 : 1 });
    },
  };
}
