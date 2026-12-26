// Everybody else on the map: interpolated players and wildlife with their models and footsteps.
import { ANIMALS, ANIMAL_IDS, ANIMAL_WEAPON_IDS, BOSS, F, HUNTER, TRUCK, WEAPON_IDS, colorOf } from '../../shared/defs.js';
import { angleDiff } from './math.js';
import { createHistory } from './history.js';
import { dress } from './hats.js';
import { toTruckLocal, truckPoint } from './truck.js';

const WILD_ID = 100;
const WILD_COLOR = '#8a6f4d', GOLD_COLOR = '#ffc928';
const WILD_DELAY = 50;       // ms; wildlife comes at half the rate, so it is drawn a bit further in the past
const FORGET = 700;          // ms without a sample before an actor disappears
const STEP_HEARING = 32;
const TUMBLE = 0.5;          // seconds a dead animal rolls before its carcass takes over
const LINGER = 120;          // ms an actor that left the map stays drawn, until the news of its death arrives

export function createActors({ scene, models, world, vehicle, audio, fx }) {
  const list = new Map();
  const dying = []; // {a, age, v, side, y}: models that fall over; no longer in the list
  const gold = new Set(); // wildlife with a price on its head: the golden duck
  const bosses = new Set();
  const armed = new Map(); // wildlife -> the weapon in its paws
  const spotted = { id: null, until: 0 };
  let roster = new Map(), myId = 0, newest = 0, revealed = false;
  const read = { p: [0, 0, 0], a: [0, 0], v: [0, 0, 0] }, local = [0, 0, 0], eye = [0, 0, 0];

  function describe(id, w) {
    const p = roster.get(id);
    if (p) return { kind: p.role, species: p.species, team: p.team, name: p.name };
    return { kind: 'animal', species: ANIMAL_IDS[w] ?? ANIMAL_IDS[0], team: null, name: null, gold: gold.has(id), boss: bosses.has(id) };
  }

  function create(id, info) {
    const color = info.team ? colorOf(info.team) : info.gold ? GOLD_COLOR : WILD_COLOR;
    const model = info.kind === 'hunter' ? models.createHunter({ color, name: info.name }) : models.createAnimal(info.species, { color, name: info.name, gold: info.gold });
    model.group.rotation.order = 'YXZ';
    if (info.boss) model.group.scale.setScalar(BOSS.scale);
    scene.add(model.group);
    if (id < WILD_ID) dress(models, model, id);
    return {
      id, ...info, model, spec: info.kind === 'hunter' ? HUNTER : info.boss ? BOSS : ANIMALS[info.species],
      history: createHistory(), pos: [0, 0, 0, 0], v: [0, 0, 0], pitch: 0, flags: 0, w: 0, hp: 1,
      seat: null, st: 'alive', visible: false, seen: performance.now(), stride: 0, speed: 0, placed: false, mound: null, digAt: 0, diving: false,
    };
  }

  function remove(a) {
    a.mound?.removeFromParent();
    scene.remove(a.model.group);
    a.model.dispose();
    if (list.get(a.id) === a) list.delete(a.id);
  }

  const same = (a, info) => a.kind === info.kind && a.species === info.species && a.team === info.team && a.name === info.name && !a.gold === !info.gold && !a.boss === !info.boss;
  const state = { speed: 0, vy: 0, flags: 0, pitch: 0, weapon: null, dt: 0, dead: false, down: false, time: 0, move: 0, seat: 0, steer: 0 };

  const api = {
    list,
    get: (id) => list.get(id),
    setRoster(players, me) {
      myId = me;
      roster = new Map(players.map((p) => [p.id, p]));
      for (const a of [...list.values()]) if (a.id < WILD_ID) { if (roster.has(a.id)) dress(models, a.model, a.id); else remove(a); }
    },
    /** Wildlife roster `W`. */
    setWild(rows) { gold.clear(); bosses.clear(); armed.clear(); for (const w of rows) { if (w.arm) armed.set(w.id, w.arm); if (w.gold) gold.add(w.id); if (w.boss) bosses.add(w.id); } },
    /** What the roster says about a wild animal. */
    wildInfo: { arm: (id) => armed.get(id), boss: (id) => bosses.has(id), gold: (id) => gold.has(id) },
    /** Nobody is drawn in this frame: a replay is running. */
    veil() { for (const a of list.values()) { a.model.group.visible = false; if (a.mound) a.mound.visible = false; } for (const d of dying) d.a.model.group.visible = false; },
    /** rows = everybody on the map (wildlife only in every other snapshot), gone = ids that left it. */
    snapshot(ts, rows, gone) {
      newest = Math.max(newest, ts);
      const now = performance.now();
      for (const r of rows) {
        const id = r[0];
        if (id === myId) continue;
        const info = describe(id, r[7]);
        let a = list.get(id);
        if (a && !same(a, info)) { remove(a); a = null; }
        if (!a) list.set(id, a = create(id, info));
        a.seen = now; a.hp = r[8]; a.leftAt = 0;
        a.history.push([ts, r[1], r[2], r[3], r[4], r[5], r[6], r[7]]);
      }
      for (const id of gone) { const a = list.get(id); if (a && !a.self) { if (a.visible) a.leftAt = now; else remove(a); } }
    },
    /**
     * The actor died: an animal tumbles for TUMBLE seconds. hit = {v: push of the blow, p: point}.
     * Returns true when something is shown.
     */
    die(id, hit) {
      const a = list.get(id);
      if (!a || a.self || !a.visible || a.kind !== 'animal' || a.flags & F.BURROW) return false;
      list.delete(id);
      const v = [a.v[0] * 0.7 + (hit?.v?.[0] ?? 0), Math.max(1.5, a.v[1] * 0.5 + (hit?.v?.[1] ?? 2)), a.v[2] * 0.7 + (hit?.v?.[2] ?? 0)];
      dying.push({ a, age: 0, v, side: Math.random() < 0.5 ? 1 : -1, own: !!a.model.ragdoll });
      a.model.setTagVisible(false);
      a.model.ragdoll?.({ v, hit: hit?.p ?? null });
      return true;
    },
    /** Seconds until a carcass at p may appear: the animal that turns into it is still falling. */
    tumbling(p) {
      for (const d of dying) if (Math.hypot(d.a.pos[0] - p[0], d.a.pos[2] - p[2]) < 4) return Math.max(0, TUMBLE - d.age);
      return 0;
    },
    teleport(id) { const a = list.get(id); if (a) { a.history.clear(); a.placed = false; } },
    trigger(id, name, options) { list.get(id)?.model.trigger(name, options); },
    flash(id) { list.get(id)?.model.flash(); },
    nameOf(id) { const p = roster.get(id); return p ? p.name : list.get(id)?.spec.name ?? 'Zvíře'; },
    /** After a howl the animals see hunters through walls. true or (actor) => boolean. */
    set revealed(on) { revealed = on; },
    /** Everybody sees where this one is, until `until` (time of the game). */
    spot(id, until) { spotted.id = id; spotted.until = until; },
    /** Eye position of an actor as drawn. */
    eye(a, out) {
      const h = a.kind === 'hunter' && a.flags & (F.CROUCH | F.SLIDE) ? HUNTER.crouchEye : a.st === 'down' ? 0.4 : a.spec.eye;
      out[0] = a.pos[0]; out[1] = a.pos[1] + h; out[2] = a.pos[2];
      return out;
    },
    /** A model for the local player, shown only by the outside truck camera. */
    updateSelf(show, me, pose, dt, time) {
      let a = list.get(myId);
      if (!show) { if (a) remove(a); return; }
      if (!a) list.set(myId, a = create(myId, describe(myId, 0)));
      a.self = true;
      a.pos[0] = pose.p[0]; a.pos[1] = pose.p[1]; a.pos[2] = pose.p[2]; a.pos[3] = pose.yaw;
      a.pitch = pose.pitch; a.flags = F.SEATED | F.GROUND; a.seat = me.seat; a.w = pose.w; a.speed = 0; a.visible = true;
      draw(a, dt, time);
    },
    update(dt, renderTime, time, camPos) {
      const now = performance.now();
      for (const a of list.values()) {
        if (a.self) continue;
        if (a.leftAt && now - a.leftAt > LINGER) { remove(a); continue; }
        if (now - a.seen > FORGET && newest - a.history.last?.[0] > FORGET || now - a.seen > 5000) { remove(a); continue; }
        const s = a.history.sample(a.id >= WILD_ID ? renderTime - WILD_DELAY : renderTime, 2, read);
        if (!s) { a.visible = a.model.group.visible = false; if (a.mound) a.mound.visible = false; continue; }
        const p = roster.get(a.id);
        a.st = p ? p.st : 'alive'; a.seat = p ? p.seat : null;
        a.flags = s[6]; a.w = s[7]; a.pitch = read.a[1];
        a.visible = a.st === 'alive' || a.st === 'down';
        for (let i = 0; i < 3; i++) { a.pos[i] = read.p[i]; a.v[i] = read.v[i]; }
        a.pos[3] = read.a[0];
        if (a.seat != null) vehicle.seat(a.seat, a.pos);
        else if (vehicle.own) followRide(a);
        a.speed = a.seat != null ? 0 : Math.hypot(a.v[0], a.v[2]);
        draw(a, dt, time);
        if (a.kind === 'animal') specials(a, dt);
        if (a.visible) footsteps(a, dt, camPos);
      }
      for (let i = dying.length - 1; i >= 0; i--) if (!tumble(dying[i], dt, time)) { remove(dying[i].a); dying.splice(i, 1); }
    },
    clear() { for (const d of dying) remove(d.a); dying.length = 0; for (const a of [...list.values()]) remove(a); },
  };

  /** The owner sees the truck in the present; people standing on it must move with that picture. */
  function followRide(a) {
    toTruckLocal(vehicle.snap, a.pos, local);
    if (Math.abs(local[0]) < TRUCK.width / 2 && Math.abs(local[2]) < TRUCK.length / 2 && local[1] > 0.8 && local[1] < TRUCK.height + 0.5) truckPoint(vehicle.view, local, a.pos);
  }

  /** Flies on with the blow and rolls onto its side. A model with its own ragdoll only gets moved. */
  function tumble(d, dt, time) {
    const { a, v } = d;
    d.age += dt;
    if (d.age >= TUMBLE) return false;
    v[1] -= 20 * dt;
    const x = a.pos[0] + v[0] * dt, z = a.pos[2] + v[2] * dt;
    if (world.collideCircle(x, z, a.spec.radius * 0.6, a.pos[1] + 0.6, a.pos[1] + 1)[2]) v[0] = v[2] = 0;
    else { a.pos[0] = x; a.pos[2] = z; }
    const floor = world.groundAt(a.pos[0], a.pos[2], a.pos[1] + 0.6);
    a.pos[1] += v[1] * dt;
    if (a.pos[1] < floor) { a.pos[1] = floor; v[1] = 0; const k = Math.exp(-7 * dt); v[0] *= k; v[2] *= k; }
    const g = a.model.group, k = Math.min(1, d.age / (TUMBLE * 0.8)), roll = k * k * (3 - 2 * k);
    g.position.set(a.pos[0], a.pos[1] + (d.own ? 0 : Math.sin(roll * Math.PI / 2) * a.spec.radius * 0.6), a.pos[2]);
    if (!d.own) g.rotation.set(Math.sin(k * Math.PI) * 0.35, a.pos[3], d.side * roll * Math.PI / 2);
    state.speed = 0; state.vy = v[1]; state.flags = 0; state.pitch = 0; state.weapon = null; state.dt = dt; state.time = time;
    state.down = false; state.dead = d.own; state.seat = 0; state.move = 0;
    a.model.setState(state);
    return true;
  }

  /** What everybody sees of a rabbit under the ground and of a diving duck. */
  function specials(a, dt) {
    const under = a.visible && (a.flags & F.BURROW) !== 0;
    if (under !== !!a.mound?.visible) {
      if (!a.mound) scene.add(a.mound = models.createProjectile('mound'));
      a.mound.visible = under;
      if (a.visible) { fx.dig(a.pos, 6); audio.play('dig', { pos: a.pos }); }
    }
    if (under) {
      a.mound.position.set(a.pos[0], a.pos[1], a.pos[2]);
      a.mound.rotation.y = a.pos[3];
      a.mound.scale.set(1, 1 + Math.sin(performance.now() * 0.03) * 0.14, 1);
      a.digAt -= dt;
      if (a.digAt <= 0) {
        a.digAt = a.speed > 1 ? 0.07 : 0.25;
        fx.dig(a.pos);
        if (Math.random() < 0.25) audio.play('dig', { pos: a.pos, vol: 0.6 });
      }
    }
    const diving = a.visible && a.spec.special.type === 'dive' && (a.flags & F.ABILITY) !== 0;
    if (a.diving && !diving && a.visible && a.flags & F.GROUND) { fx.slam(a.pos); audio.play('land', { pos: a.pos }); }
    a.diving = diving;
  }

  function draw(a, dt, time) {
    const g = a.model.group;
    g.visible = a.visible && !(a.flags & F.BURROW);
    if (!g.visible) return;
    g.position.set(a.pos[0], a.pos[1], a.pos[2]);
    g.rotation.y = a.pos[3];
    if (a.seat != null) { g.rotation.x = 0; g.rotation.z = 0; }
    state.speed = a.speed; state.vy = a.v[1]; state.flags = a.seat != null ? a.flags | F.SEATED : a.flags; state.pitch = a.pitch;
    state.weapon = a.kind === 'hunter' ? WEAPON_IDS[a.w] ?? null : null;
    const arm = a.kind !== 'animal' ? null : a.id >= WILD_ID ? armed.get(a.id) ?? null : a.w > 0 ? ANIMAL_WEAPON_IDS[a.w] ?? null : null;
    state.arm = arm; state.blocking = arm === 'pan' && (a.flags & F.AIM) !== 0; state.revving = arm === 'chainsaw' && (a.flags & F.RELOAD) !== 0;
    state.dt = dt; state.time = time; state.down = a.st === 'down'; state.dead = a.st === 'dead';
    state.seat = a.seat ?? 0; state.steer = a.seat === 0 ? -vehicle.view.steer : 0; // the model turns right for positive values
    state.move = a.speed > 0.5 ? angleDiff(a.pos[3], Math.atan2(-a.v[0], -a.v[2])) : 0;
    a.model.setTagVisible(!a.self && a.team !== null && a.team === roster.get(myId)?.team);
    const shown = a.id === spotted.id && time < spotted.until || (typeof revealed === 'function' ? revealed(a) : revealed && a.kind === 'hunter');
    if (shown || a.shown) { a.model.setRevealed(shown); a.shown = shown; }
    a.model.setState(state);
  }

  function footsteps(a, dt, camPos) {
    if (a.seat != null || !(a.flags & F.GROUND) || a.flags & (F.SLIDE | F.CROUCH | F.BURROW) || a.speed < 2.5) return;
    a.stride += a.speed * dt;
    if (a.stride < strideLength(a.spec)) return;
    a.stride = 0;
    if (Math.hypot(a.pos[0] - camPos.x, a.pos[2] - camPos.z) > STEP_HEARING) return;
    const ground = world.map.groundType(a.pos[0], a.pos[2]);
    audio.play(`step_${ground}`, { pos: a.pos, vol: a.id >= WILD_ID ? 0.35 : 0.8 });
    if (a.speed > 7) { eye[0] = a.pos[0]; eye[1] = a.pos[1] + 0.1; eye[2] = a.pos[2]; fx.spray(eye, a.v, ground, a.speed > 10 ? 0.5 : 0.25); }
  }
  return api;
}

export const strideLength = (spec) => (spec === HUNTER ? 2.5 : 1.3 + spec.radius * 1.6);
export const isWild = (id) => id >= WILD_ID;
