// One running match: world state, the simulation step and handlers of in-game messages.
// Team rules, phases and scoring live in the mode (server/modes).
import { F, HORN, MODES, NET_HZ, WEAPON_IDS, ANIMALS } from '../shared/defs.js';
import { armFlags, endArms, freshArmState, holdArm, onBlock, onSaw, onSwing, onToss, onWind, stepArms } from './arms.js';
import { createSnapshotEncoder, diffRound } from '../shared/snapshot.js';
import { dirVec, has, int, num, r2, rv, vec } from './protocol.js';
import { dist2d, inPlay, isAlive, isHunter } from './actors.js';
import { createTruck, detachPlayer, enterTruck, exitTruck, onNitro, onTruckState, seatPos, stepTruck, truckRow } from './truck.js';
import { carcassList, dropCarried, pickup, steal, stepCarcasses, throwCarried } from './carcasses.js';
import { detonate, stepProjectiles } from './projectiles.js';
import { onAttack, onAttackHit, onShoot, regenerate } from './combat.js';
import { scare, stepWildlife, wildList, wildRow } from './ai.js';
import { cancelHold, onHold, stepHolds } from './holds.js';
import { buy, sell, sellArm } from './economy.js';
import { freshEffects, stepEffects } from './effects.js';
import { stepBots } from './bots.js';
import { createGadgets, gadgetNews, shiftGadgets, stepGadgets, useGadget } from './gadgets.js';
import { initZones, warmGrids } from './zones.js';
import { eventNews, eventState, shiftEvents, stepEvents } from './events.js';
import { onBurrow, stepBurrows } from './burrows.js';
import { createStats } from './stats.js';
import { endSpecial, specialFlags, stepSpecials } from './specials.js';

const CLIENT_FLAGS = 0x3fff & ~(F.CARRY | F.SEATED); // the server knows these two itself
const SEEN = 180; // metres in which a client gets the wildlife of a big map
const SPAWN_GRACE = 2000; // ms; states sent before the client obeyed a teleport are ignored

/** Fields of a player that only matter inside a match. */
export function freshPlayerState() {
  return {
    role: 'animal', species: 'rabbit', nextSpecies: 'rabbit', nextRole: 'animal', st: 'spectate', lives: 0, hp: 0, maxHp: 1,
    money: 0, guns: [], slots: [], ammo: {}, up: { dmg: 0, acc: 0, reload: 0, vest: 0 }, kills: 0, deaths: 0, pts: 0, sold: 0,
    carry: null, carrySince: 0, eating: false, seat: null, exitAt: -1e9, downUntil: null, downedBy: null, respawnAt: null,
    pos: [0, 0, 0], vel: [0, 0, 0], yaw: 0, pitch: 0, flags: 0, w: 0,
    hurtAt: 0, fire: {}, hold: null, moveHit: null, special: null, placedUntil: 0,
    arms: [], fork: null, sawDry: false, travel: null, burrowAt: -1e9, ...freshArmState(), ...freshEffects(), assists: 0, sales: 0, hurtBy: new Map(), spawnedAt: -1e9,
  };
}

export class Game {
  /** io = {send(p, obj), broadcast(obj), snapshot(encoded), log(text, error)} */
  constructor({ players, settings, world, mode, now, random, io }) {
    Object.assign(this, { players, settings, world, map: world.map, mode, now, random, io });
    this.dt = 1 / NET_HZ;
    this.dirtyMoney = false; // small changes that can wait for the next second
    this.tick = 0;
    this.wildlife = new Map();
    this.wildQueue = [];
    this.carcasses = new Map();
    this.projectiles = new Map();
    this.nextWild = 100;
    this.nextCarcass = this.nextProjectile = 1;
    this.events = [];
    this.shots = [];
    this.encoder = createSnapshotEncoder();
    this.lastR = null; // the `R` that clients have, a private copy
    this.dirtyR = this.dirtyC = this.dirtyW = true;
    this.sentR = -Infinity;
    this.finished = false;
    this.failures = 0;
    this.cold = 0; this.warm = null;
    initZones(this);
    this.truck = createTruck(this.map, world);
    this.gadgets = createGadgets(this.map);
    this.stats = createStats(this);
    for (const p of players.values()) Object.assign(p, freshPlayerState());
    mode.start(this);
  }

  // --- helpers used by the subsystems ---
  /** Shots are frequent and only decoration, so they travel in the binary snapshot. */
  emit(ev) { this.stats.event(ev); (ev.t === 'shot' ? this.shots : this.events).push(ev); }
  actor(id) { return this.players.get(id) ?? this.wildlife.get(id); }
  eachActor(fn) {
    for (const p of this.players.values()) fn(p);
    for (const w of this.wildlife.values()) fn(w);
  }
  /** Something went wrong with one of the computer's creatures. Only the first few are written down: it could happen in every tick. */
  fail(who, e) { if (this.failures++ < 5) this.io.log?.(`${who} failed`, e); }
  defeat(a, by, w) { this.mode.onDefeat(this, a, by, w); }

  /** Teleport a player; their client has to follow. */
  place(p, pos, yaw) {
    p.pos = [...pos];
    p.vel = [0, 0, 0];
    p.yaw = yaw;
    p.placedUntil = this.now + SPAWN_GRACE;
    this.emit({ t: 'spawn', id: p.id, p: rv(pos), yaw: r2(yaw) });
  }
  /** On the ground floor, not on the roof of the house that stands there. */
  placeAt(p, { x, z, yaw }) { this.place(p, [x, this.world.groundAt(x, z, this.map.heightAt(x, z) + 1.8), z], yaw); }

  // --- membership ---
  join(p) {
    Object.assign(p, freshPlayerState());
    this.stats.join(p);
    this.mode.join(this, p);
  }
  /** Connection lost: off the map until they return, their things stay in the world. */
  disconnect(p) {
    cancelHold(this, p);
    endSpecial(this, p);
    endArms(this, p);
    if (p.seat !== null) exitTruck(this, p);
    detachPlayer(this, p);
    this.dirtyR = true;
  }
  /** A person takes a bot over: whatever it was in the middle of ends. */
  release(p) {
    cancelHold(this, p);
    endSpecial(this, p);
    endArms(this, p);
    p.w = 0;
    p.moveHit = null;
  }
  /** Everybody was away and the clock went on: move the deadlines, or the round would end at once. */
  resume(now) {
    const away = now - this.now;
    this.now = now;
    this.match.endsAt += away;
    this.mode.resume?.(this, away);
    this.truck.movedAt += away;
    this.truck.nitroReady += away;
    shiftGadgets(this, away);
    shiftEvents(this, away);
    this.wildQueue = this.wildQueue.map((t) => t + away);
    for (const p of this.players.values()) {
      p.spawnedAt += away;
      if (p.downUntil !== null) p.downUntil += away;
      if (p.respawnAt !== null) p.respawnAt += away;
      if (p.travel) p.travel.until += away;
      p.burrowAt += away;
    }
    this.dirtyR = true;
  }
  /** The slot is gone for good. The room has already removed the player. */
  leave(p) {
    this.disconnect(p);
    this.mode.leave(this, p);
  }
  sendCarcasses(p) { this.io.send(p, { t: 'C', list: carcassList(this) }); }
  /** Everything a (re)joining client needs. */
  sendAll(p) {
    this.io.send(p, this.stateR());
    this.lastR = null; // this client is now ahead of the others: the next `R` is a whole one
    this.dirtyR = true;
    this.sendCarcasses(p);
    this.io.send(p, { t: 'W', list: wildList(this) });
    const l = [...this.projectiles.values()].filter((x) => x.stuck)
      .flatMap((x) => [{ t: 'proj', id: x.id, w: x.w, o: rv(x.pos), v: [0, 0, 0], by: x.by.id }, { t: 'stick', id: x.id, p: rv(x.pos) }]);
    if (inPlay(p)) {
      p.placedUntil = this.now + SPAWN_GRACE;
      l.push({ t: 'spawn', id: p.id, p: rv(p.pos), yaw: r2(p.yaw) });
    }
    const things = gadgetNews(this);
    if (things) l.push(things);
    l.push(...eventNews(this));
    if (isHunter(p)) l.push({ t: 'ammo', id: p.id, left: p.ammo });
    if (l.length) this.io.send(p, { t: 'ev', l });
  }

  // --- messages ---
  message(p, m) {
    switch (m.t) {
      case 's': this.onState(p, m); break;
      case 'tr': onTruckState(this, p, m); break;
      case 'nitro': onNitro(this, p); break;
      case 'shoot': onShoot(this, p, m); break;
      case 'detonate': detonate(this, p); break;
      case 'reload': if (isAlive(p) && p.guns.includes(m.w)) this.emit({ t: 'reload', id: p.id, w: m.w }); break;
      case 'wind': onWind(this, p, m); break;
      case 'swing': onSwing(this, p, m); break;
      case 'saw': onSaw(this, p, m); break;
      case 'block': onBlock(this, p, m); break;
      case 'toss': onToss(this, p, m); break;
      case 'atk': onAttack(this, p, m); break;
      case 'atkhit': onAttackHit(this, p, m); break;
      case 'act': this.onAct(p, m); break;
      case 'hold': onHold(this, p, m); break;
      case 'species': this.onSpecies(p, m.s); break;
      case 'buy': {
        const error = buy(this, p, m.kind, m.id, m.slot);
        if (error) this.io.send(p, { t: 'err', m: error });
        break;
      }
      case 'sell': {
        const error = m.arm === true ? sellArm(this, p, m.slot) : sell(this, p, m.slot);
        if (error) this.io.send(p, { t: 'err', m: error });
        break;
      }
    }
  }

  onState(p, m) {
    const pos = vec(m.p, 1000), vel = vec(m.v, 100), yaw = num(m.y, -1e4, 1e4), pitch = num(m.x, -1.6, 1.6);
    if (!pos || !vel || yaw !== yaw || pitch !== pitch || !inPlay(p)) return;
    if (this.now < p.placedUntil) {
      if (dist2d(pos, p.pos) > 5) return;
      p.placedUntil = 0;
    }
    p.yaw = yaw;
    p.pitch = pitch;
    p.flags = (int(m.f, 0, 0x3fff) || 0) & CLIENT_FLAGS;
    if (isHunter(p)) p.w = int(m.w, 0, WEAPON_IDS.length - 1) || 0;
    else { p.flags &= ~F.AIM; holdArm(this, p, m.w); }
    if (p.seat !== null || p.travel) return; // riders move with the truck
    const lim = this.map.half + 1;
    p.pos = [num(pos[0], -lim, lim), num(pos[1], -60, 200), num(pos[2], -lim, lim)];
    p.vel = vel;
  }

  onAct(p, m) {
    if (!isAlive(p)) return;
    switch (m.a) {
      case 'pickup': pickup(this, p, m.id); break;
      case 'steal': steal(this, p, m.id); break;
      case 'drop': dropCarried(this, p); break;
      case 'throw': { const d = dirVec(m.d); if (d) throwCarried(this, p, d); break; }
      case 'enter': enterTruck(this, p, m.seat); break;
      case 'exit': exitTruck(this, p); break;
      case 'use': useGadget(this, p, m.id); break;
      case 'burrow': onBurrow(this, p, m.to); break;
    }
  }

  /** T at the wheel: ducks and rabbits run from the horn. */
  honk(p) { if (p.seat === 0 && this.match.phase === 'live') scare(this, this.truck.pos, HORN.radius); }

  onSpecies(p, s) {
    if (MODES[this.mode.id].pick) { // also `hunter`
      if (s !== 'hunter' && !has(ANIMALS, s)) return;
      p.nextRole = s === 'hunter' ? 'hunter' : 'animal';
      if (s !== 'hunter') p.nextSpecies = s;
      this.dirtyR = true;
      this.mode.onPick(this, p);
      return;
    }
    if (!has(ANIMALS, s)) return;
    p.nextSpecies = s;
    if (isHunter(p) || p.st !== 'alive' || this.match.phase !== 'prep') return;
    p.species = s; // still hiding: change right away
    p.hp = p.maxHp = ANIMALS[s].hp;
    p.fire = {};
    p.moveHit = null;
    endSpecial(this, p);
    endArms(this, p);
    this.dirtyR = true;
  }

  // --- simulation ---
  step(now) {
    this.dt = Math.min(0.25, Math.max(0, (now - this.now) / 1000));
    this.now = now;
    this.tick++;
    stepBots(this);
    stepTruck(this);
    for (const p of this.players.values()) {
      if (p.seat !== null) { p.pos = seatPos(this.truck, p.seat); p.vel = [...this.truck.vel]; }
    }
    stepWildlife(this);
    stepArms(this);
    stepProjectiles(this);
    stepGadgets(this);
    stepCarcasses(this);
    stepEvents(this);
    stepHolds(this);
    stepSpecials(this);
    stepBurrows(this);
    warmGrids(this);
    stepEffects(this);
    regenerate(this);
    this.stats.step();
    this.mode.tick(this);
    this.flush();
  }

  flush() {
    if (this.dirtyW) { this.dirtyW = false; this.io.broadcast({ t: 'W', list: wildList(this) }); }
    if (this.dirtyC) { this.dirtyC = false; this.io.broadcast({ t: 'C', list: carcassList(this) }); }
    if (this.dirtyMoney && this.tick % NET_HZ === 0) { this.dirtyMoney = false; this.dirtyR = true; }
    if (this.dirtyR && this.now - this.sentR >= 95) {
      this.dirtyR = false;
      this.sentR = this.now;
      const text = JSON.stringify(this.stateR()), next = JSON.parse(text), m = diffRound(this.lastR, next);
      this.lastR = next;
      if (m) this.io.broadcast(m === next ? text : JSON.stringify(m));
    }
    if (this.events.length) { this.io.broadcast({ t: 'ev', l: this.events }); this.events = []; }
    this.io.snapshot(this.encoder.encode(this.snapshot()));
    this.shots = [];
  }

  /** Big maps: which of the wildlife does this client need? Null = everything, also for those who watch somebody else. */
  interest(p) {
    if (!this.zone || p.st !== 'alive') return null;
    const x = p.pos[0] * 100, z = p.pos[2] * 100;
    return (a, known) => Math.hypot(a[1] - x, a[2] - z) < (known ? SEEN + 15 : SEEN) * 100;
  }

  snapshot() {
    const a = [], c = [];
    for (const p of this.players.values()) {
      if (!inPlay(p)) continue;
      const flags = p.flags | specialFlags(p) | armFlags(p) | (p.seat !== null ? F.SEATED : 0) | (p.carry !== null ? F.CARRY : 0);
      a.push([p.id, r2(p.pos[0]), r2(p.pos[1]), r2(p.pos[2]), r2(p.yaw), r2(p.pitch), flags, p.w, Math.ceil(p.hp)]);
    }
    for (const w of this.wildlife.values()) a.push(wildRow(w));
    for (const b of this.carcasses.values()) {
      if (b.where !== 'ground' || !b.moved) continue;
      c.push([b.id, r2(b.pos[0]), r2(b.pos[1]), r2(b.pos[2]), r2(b.ry)]);
      b.moved = false;
    }
    return { ts: Math.round(this.now), a, tr: truckRow(this.truck), c, shots: this.shots };
  }

  stateR() {
    const m = this.match, t = this.truck, { mode } = this, pick = MODES[mode.id].pick;
    return {
      t: 'R', mode: mode.id, label: mode.label(this), objective: null, wave: null, ...mode.state?.(this), phase: m.phase, half: m.half, round: m.round, endsAt: Math.round(m.endsAt), hunters: m.hunters, score: m.score,
      reason: m.reason, winner: m.winner, event: m.event, ...eventState(this), moment: m.moment, matchStats: m.phase === 'matchEnd' ? (m.stats ??= this.stats.totals()) : undefined, zone: this.zone ?? undefined,
      players: [...this.players.values()].map((p) => ({
        id: p.id, name: p.name, bot: p.bot || undefined, team: mode.teamOf?.(p) ?? p.team, next: pick ? (p.nextRole === 'hunter' ? 'hunter' : p.nextSpecies) : undefined, role: p.role, species: p.species, st: p.st, lives: p.lives, money: p.money,
        guns: p.guns, slots: p.slots, arms: p.arms, up: p.up, hp: Math.ceil(p.hp), maxHp: p.maxHp, kills: p.kills, deaths: p.deaths, assists: p.assists, bounty: this.mode.bountyOf(this, p), pts: p.pts, sold: p.sold,
        carry: p.carry, seat: p.seat, downUntil: p.downUntil && Math.round(p.downUntil), respawnAt: p.respawnAt && Math.round(p.respawnAt), ping: p.ping,
      })),
      truck: { hp: Math.ceil(t.hp), maxHp: t.maxHp, flipped: t.flipped, seats: t.seats, owner: t.owner, up: t.up },
    };
  }
}
