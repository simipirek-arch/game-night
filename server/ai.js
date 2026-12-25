// Wildlife. Thinking is staggered (about 2-3 times a second per animal); movement runs every tick.
// Ducks and rabbits run from hunters and shots. Wolves, boars and bears fight when provoked or approached.
import { ANIMALS, ANIMAL_IDS, F } from '../shared/defs.js';
import { r2 } from './protocol.js';
import { centre, dist, dist2d, eyeOf, isAlive, isCrouched, isHunter } from './actors.js';
import { damage, push } from './combat.js';

const POOL = ['duck', 'duck', 'duck', 'rabbit', 'rabbit', 'rabbit', 'boar', 'boar', 'wolf', 'bear']; // spawn odds
const SHY = new Set(['duck', 'rabbit']);
const SIGHT = 15;            // shy animals run from a hunter this close
const AGGRO = 7;             // predators attack a hunter this close
const GIVE_UP = 40;
const ANGER_TIME = 14000;
const BITE_SCALE = 0.6;      // wildlife is weaker than players
const RESPAWN = 15000;

export function populate(g) {
  g.wildlife.clear();
  g.wildQueue = [];
  for (let i = 0; i < g.mode.rules.wildlife; i++) spawnWild(g, i === 0 && g.match.event?.id === 'goldduck');
}

function spawnWild(g, gold = false) {
  const spots = g.map.spawns.wildlife;
  let best = spots[0], score = -1;
  for (let i = 0; i < 4; i++) { // random spot, preferring one away from hunters
    const s = spots[Math.floor(g.random() * spots.length)];
    let d = 60;
    for (const p of g.players.values()) if (isHunter(p) && isAlive(p)) d = Math.min(d, Math.hypot(p.pos[0] - s.x, p.pos[2] - s.z));
    if (d > score) { score = d; best = s; }
  }
  const species = gold ? 'duck' : POOL[Math.floor(g.random() * POOL.length)];
  const w = {
    id: g.nextWild++, wild: true, gold, role: 'animal', online: true, st: 'alive', species, hp: ANIMALS[species].hp,
    pos: [best.x, g.world.groundAt(best.x, best.z), best.z], vel: [0, 0, 0], yaw: g.random() * 6.28, flags: F.GROUND,
    mood: 'idle', heading: 0, speed: 0, thinkAt: g.now + g.random() * 500, moodUntil: 0, target: null,
    biteAt: 0, stunUntil: 0, hurtAt: 0, stuck: 0, grounded: true,
  };
  g.wildlife.set(w.id, w);
  g.dirtyW = true;
}

export function removeWild(g, w) {
  g.wildlife.delete(w.id);
  g.wildQueue.push(g.now + RESPAWN);
  g.dirtyW = true;
}

export function provoke(g, w, by) {
  if (!isHunter(by)) return;
  if (SHY.has(w.species)) flee(g, w, by.pos);
  else { w.mood = 'attack'; w.target = by; w.moodUntil = g.now + ANGER_TIME; }
}

export function hearNoise(g, src, radius) {
  for (const w of g.wildlife.values()) if (SHY.has(w.species) && dist2d(w.pos, src.pos) < radius) flee(g, w, src.pos);
}

function flee(g, w, from) {
  w.mood = 'flee';
  w.heading = Math.atan2(from[0] - w.pos[0], from[2] - w.pos[2]) + (g.random() - 0.5) * 0.9; // yaw facing away
  w.moodUntil = g.now + 2500 + g.random() * 2000;
}

function think(g, w) {
  w.thinkAt = g.now + 330 + g.random() * 170;
  let near = null, d = Infinity;
  for (const p of g.players.values()) {
    if (!isHunter(p) || !isAlive(p)) continue;
    const l = dist(p.pos, w.pos);
    if (l < d) { d = l; near = p; }
  }
  const shy = SHY.has(w.species), spec = ANIMALS[w.species];
  if (shy) {
    if (near && d < (isCrouched(near) ? SIGHT / 2 : SIGHT)) flee(g, w, near.pos);
  } else if (w.mood !== 'attack' && near && d < AGGRO && !g.world.blocked(eyeOf(w), centre(near))) provoke(g, w, near);

  if (w.mood === 'attack') {
    const t = w.target;
    if (!isAlive(t) || !isHunter(t) || g.now > w.moodUntil || dist(t.pos, w.pos) > GIVE_UP) { w.mood = 'idle'; w.moodUntil = 0; } else {
      w.heading = Math.atan2(w.pos[0] - t.pos[0], w.pos[2] - t.pos[2]);
      w.speed = dist2d(t.pos, w.pos) > spec.atk.range * 0.6 ? spec.sprint * 0.75 : 0;
    }
  } else if (w.mood === 'flee') {
    w.speed = spec.sprint * 0.8;
    if (g.now > w.moodUntil) { w.mood = 'idle'; w.moodUntil = 0; }
  }
  if (w.mood === 'idle' && g.now > w.moodUntil) {
    w.moodUntil = g.now + 1500 + g.random() * 4000;
    w.speed = g.random() < 0.45 ? 0 : spec.walk * 0.35;
    w.heading = w.yaw + (g.random() - 0.5) * 2.5;
  }
  // Keep out of deep water and away from the map edge.
  if (w.speed > 0) {
    const x = w.pos[0] - Math.sin(w.heading) * 4, z = w.pos[2] - Math.cos(w.heading) * 4, { half, waterLevel } = g.map;
    const wet = waterLevel !== null && w.species !== 'duck' && g.map.heightAt(x, z) < waterLevel - 0.5;
    if (wet || Math.abs(x) > half - 3 || Math.abs(z) > half - 3) w.heading += 1.6 + g.random();
  }
}

function step(g, w) {
  const spec = ANIMALS[w.species], dt = g.dt;
  const flying = w.species === 'duck' && w.mood === 'flee';
  const stunned = g.now < w.stunUntil;
  if (w.speed === 0 && w.grounded && !stunned && w.mood === 'idle') return; // standing still costs nothing

  let turn = (w.heading - w.yaw) % (Math.PI * 2);
  if (turn > Math.PI) turn -= Math.PI * 2; else if (turn < -Math.PI) turn += Math.PI * 2;
  w.yaw += Math.max(-7 * dt, Math.min(7 * dt, turn));
  if (!stunned) {
    const k = Math.min(1, 9 * dt), sp = flying ? spec.fly.speed * 0.75 : w.speed;
    w.vel[0] += (-Math.sin(w.yaw) * sp - w.vel[0]) * k;
    w.vel[2] += (-Math.cos(w.yaw) * sp - w.vel[2]) * k;
  }
  if (flying) {
    const alt = w.pos[1] - g.world.groundAt(w.pos[0], w.pos[2], w.pos[1] + 0.5);
    w.vel[1] += ((alt < 6 ? 4 : -1) - w.vel[1]) * Math.min(1, 5 * dt);
  } else if (w.species === 'duck' && !w.grounded) w.vel[1] = Math.max(-4, w.vel[1] - 8 * dt); // glides down
  else w.vel[1] -= spec.gravity * dt;

  const res = g.world.moveCapsule(w.pos, w.vel, dt, spec);
  w.grounded = res.ground;
  if (res.wall) {
    if (flying) w.vel[1] = 5; // over the obstacle
    else {
      w.stuck += dt;
      if (w.mood !== 'attack') w.heading += (w.id % 2 ? 1 : -1) * 3 * dt;
      else if (w.stuck > 0.3 && w.grounded) w.vel[1] = spec.jump;
      if (w.stuck > 4) { w.stuck = 0; w.mood = 'idle'; w.moodUntil = 0; } // cannot get there
    }
  } else w.stuck = Math.max(0, w.stuck - dt * 0.5);
  w.flags = (w.grounded ? F.GROUND : 0) | (flying || (w.species === 'duck' && !w.grounded) ? F.FLY : 0) | (w.speed > spec.walk ? F.SPRINT : 0);
}

function bite(g, w) {
  const t = w.target, atk = ANIMALS[w.species].atk;
  if (g.now < w.biteAt || g.now < w.stunUntil || !isAlive(t) || dist(centre(t), centre(w)) > atk.range + 0.4) return;
  if (g.world.blocked(eyeOf(w), centre(t))) return;
  w.biteAt = g.now + atk.cooldown * 1600;
  const d = [-Math.sin(w.heading), -Math.cos(w.heading)];
  g.emit({ t: 'atk', id: w.id, k: 'primary' });
  push(g, t, [d[0] * atk.force * 0.6, 2, d[1] * atk.force * 0.6]);
  damage(g, t, atk.dmg * BITE_SCALE, { by: w, w: w.species, p: centre(t) });
}

export function stepWildlife(g) {
  while (g.wildQueue.length && g.wildQueue[0] <= g.now && g.match.phase === 'live') { g.wildQueue.shift(); spawnWild(g); }
  for (const w of g.wildlife.values()) {
    if (g.now >= w.thinkAt) think(g, w);
    step(g, w);
    if (w.mood === 'attack' && g.match.phase === 'live') bite(g, w);
  }
}

export const wildRow = (w) => [w.id, r2(w.pos[0]), r2(w.pos[1]), r2(w.pos[2]), r2(w.yaw), 0, w.flags, ANIMAL_IDS.indexOf(w.species), w.hp];
export const wildList = (g) => [...g.wildlife.values()].map((w) => (w.gold ? { id: w.id, s: w.species, gold: true } : { id: w.id, s: w.species }));
