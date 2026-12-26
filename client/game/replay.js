// The last or best moment of a round once more, in slow motion: a second set of actors plays what the recording remembers, while
// the real ones wait unseen. Everything here is only a picture; without data nothing happens.
import { ANIMAL_IDS, ANIMAL_WEAPON_IDS, BOSS, weaponDef } from '../../shared/defs.js';
import { createActors, isWild } from './actors.js';
import { dressCarcass } from './hats.js';
import { createProjectiles } from './objects.js';
import { createShooting } from './shooting.js';
import { createVehicle } from './vehicle.js';
import { createRecording, metaArm, metaBoss, metaGold, metaKind, metaSeat, metaState, packMeta, planReplay, replayClock } from './recording.js';
import { clamp } from './math.js';

const KEEP_AFTER = 800;      // ms after the moment that belong to its picture
const WAIT = 0.75;           // seconds of the real picture before the replay starts
const NO_SKIP = 0.7;         // seconds in which a jump of the last fight does not skip it; twice as long for clicks
const NEAR = 55;             // metres around the moment in which others are shown
const ASIDE = 0.1;           // radians: a bit to the right of the text
const PITCH = 0.62;          // of all sounds
const KEPT = new Set(['shot', 'proj', 'poop', 'boom', 'projend', 'stick', 'kill', 'down', 'atk', 'swing', 'reload', 'quack', 'roar', 'howl', 'quake', 'flip', 'sold', 'spawn', 'dmg']);
const STATES = ['alive', 'down', 'dead'];
const MAX_GAP = 450;         // ms without a snapshot that a replay can bridge
const GOOD = 0.4;            // seconds of the plan that must be left before the phase ends

export function createReplay({ scene, models, world, fx, audio, rig, camera, viewModel, net, ui, getR, enabled, wildInfo, map }) {
  const ring = createRecording(), clip = createRecording();
  const slow = Object.assign(Object.create(audio), { play: (name, o) => audio.play(name, { ...o, rate: PITCH, through: true }), engine() {}, saw() {}, heartbeat() {} });
  let kept = null, saving = null;      // the moment in `clip`, the one that waits for its last frames
  let next = null, plan = null, m = null, done = null; // waiting {m, at, end}, running plan and moment, what to do afterwards
  let stage = null, time = 0, frame = 0, event = 0, cut = 0, spin = 0, info = null, endsAt = 0, rides = false;
  const clock = { t: 0, speed: 1 }, row = new Array(9).fill(0), tr = new Array(9).fill(0);
  const killer = [0, 0, 0], victim = [0, 0, 0], eye = [0, 0, 0], look = [0, 0, 0], d = [0, 0, 0];
  const NO_SPEED = [0, 0, 0], NO_SHAKE = { x: 0, y: 0, r: 0 }, NOBODY = [];

  // --- recording ---
  const meta = (r) => {
    const id = r[0], R = getR();
    if (isWild(id)) return packMeta(1 + r[7], 0, null, ANIMAL_WEAPON_IDS.indexOf(wildInfo.arm(id)) + 1, wildInfo.boss(id), wildInfo.gold(id));
    for (const p of R.players) if (p.id === id) return packMeta(p.role === 'hunter' ? 0 : 1 + ANIMAL_IDS.indexOf(p.species), p.st === 'alive' ? 0 : p.st === 'down' ? 1 : 2, p.seat);
    return packMeta(1, 2, null);
  };
  function save() {
    const x = saving;
    saving = null;
    if (ring.to < x.at) return;
    clip.copy(ring, x.at - 6200, x.at + KEEP_AFTER);
    kept = x;
  }

  // --- stage ---
  /** The second set of things. Made at the first replay of a match and kept. */
  function build() {
    const vehicle = createVehicle({ scene, models, world, fx, audio: slow });
    vehicle.silent = true;
    const actors = createActors({ scene, models, world, vehicle, audio: slow, fx });
    const projectiles = createProjectiles({ scene, models, world, fx });
    const shooting = createShooting({ world, actors, vehicle, fx, audio: slow, viewModel, net, camera });
    return { vehicle, actors, projectiles, shooting, fallen: [], roster: new Map(), wild: new Map(), seats: [null, null, null, null], info: { hp: 1, maxHp: 1, seats: [null, null, null, null] } };
  }
  const players = [];
  /** Feeds the snapshots up to time t of the match to the stage. */
  function feed(t) {
    const { actors, vehicle, roster, wild } = stage;
    while (frame < clip.count && clip.time(frame) <= t + 120) { // a bit ahead, so that there is always something to draw between
      const ts = clip.time(frame), rows = [], n = clip.size(frame);
      let changed = false, wilds = false;
      stage.info.seats.fill(null);
      for (let j = 0; j < n; j++) {
        const r = clip.row(frame, j, new Array(9)), id = r[0], x = r[8];
        if (Math.hypot(r[1] - victim[0], r[3] - victim[2]) > NEAR && Math.hypot(r[1] - killer[0], r[3] - killer[2]) > NEAR) continue;
        if (isWild(id)) { if (!wild.has(id)) { wild.set(id, { id, arm: ANIMAL_WEAPON_IDS[metaArm(x) - 1], boss: metaBoss(x), gold: metaGold(x) }); wilds = true; } } else {
          const kind = metaKind(x), st = STATES[metaState(x)], seat = metaSeat(x), known = getR().players.find((p) => p.id === id);
          let p = roster.get(id);
          if (!p) { roster.set(id, p = { id, name: known?.name ?? ' ', team: known?.team ?? 'A' }); players.push(p); changed = true; }
          p.role = kind ? 'animal' : 'hunter'; p.species = ANIMAL_IDS[kind - 1] ?? p.species ?? ANIMAL_IDS[0]; p.st = st === 'dead' && !kind ? 'down' : st; p.seat = seat; p.row = r;
          if (seat != null) stage.info.seats[seat] = id;
        }
        rows.push(r);
      }
      // Whoever was beaten for good is no longer in the snapshots; a hunter stays lying there.
      for (const p of players) if (p.role === 'hunter' && p.row && !rows.includes(p.row)) { p.st = 'down'; p.seat = null; p.row = p.row.slice(); p.row[7] = 0; rows.push(p.row); }
      if (changed) actors.setRoster(players, -1);
      if (wilds) actors.setWild([...wild.values()]);
      actors.snapshot(ts, rows, NOBODY);
      clip.truck(frame, tr);
      if (tr[8]) { vehicle.flipped = tr[8] === 2; vehicle.snapshot(ts, tr); }
      frame++;
    }
  }
  function play(t) {
    const { actors, projectiles, shooting } = stage;
    for (; event < clip.events && clip.eventTime(event) <= t; event++) {
      const e = clip.getEvent(event), a = actors.get(e.id ?? e.by), at = a && actors.eye(a, d);
      switch (e.t) {
        case 'shot': shooting.remote(e, weaponDef(e.w)); break;
        case 'proj': projectiles.launch(e.id, e.w, e.o, e.v); actors.trigger(e.by, 'shoot'); slow.play('throw', { pos: e.o }); break;
        case 'poop': projectiles.poop(e.id, e.o, e.v); break;
        case 'boom': projectiles.remove(e.id); fx.explosion(e.p, e.r, world.groundAt(e.p[0], e.p[2], e.p[1] + 0.3)); slow.play('boom', { pos: e.p }); break;
        case 'projend': projectiles.remove(e.id); fx.dust(e.p); break;
        case 'stick': projectiles.stick(e.id, e.p); break;
        case 'atk': actors.trigger(e.id, e.k === 'primary' ? 'attack' : e.k); if (at) slow.play(e.k === 'kick' ? 'kick' : e.k === 'primary' ? 'bite' : 'growl', { pos: at }); break;
        case 'swing': actors.trigger(e.id, 'swing', { arm: e.w, combo: e.c }); break;
        case 'reload': actors.trigger(e.id, 'reload'); break;
        case 'quack': actors.trigger(e.id, 'quack'); if (at) slow.play(a.seat === 0 ? 'horn' : 'quack', { pos: at }); break;
        case 'roar': case 'howl': if (at) slow.play(e.t, { pos: at }); break;
        case 'quake': fx.quake(e.p, e.r); slow.play('quake', { pos: e.p }); break;
        case 'dmg': actors.flash(e.id); if (e.p) fx.blood(e.p); break;
        case 'down': if (at) slow.play('down', { pos: at }); break;
        case 'kill': {
          const by = actors.get(e.by), v = [0, 3.5, 0];
          if (a && by) { const x = a.pos[0] - by.pos[0], z = a.pos[2] - by.pos[2], l = Math.hypot(x, z) || 1; v[0] = x / l * 5; v[2] = z / l * 5; }
          if (actors.die(e.id, { v })) { // what is left of it, as in the real match
            const mesh = models.createCarcass(a.species, { gold: !!a.gold });
            if (!isWild(e.id)) dressCarcass(models, mesh, a.species, e.id);
            mesh.scale.multiplyScalar(a.boss ? BOSS.scale : 1); mesh.visible = false; mesh.rotation.y = a.pos[3];
            scene.add(mesh); stage.fallen.push({ mesh, pos: a.pos, left: 0.5 });
          }
          break;
        }
        case 'flip': fx.explosion(stage.vehicle.view.p, 2.5); slow.play('flip', { pos: stage.vehicle.view.p }); break;
        case 'sold': slow.play('cash'); break;
        case 'spawn': actors.teleport(e.id); break;
      }
    }
  }
  function strike() {
    if (!stage) return;
    const { actors, vehicle, projectiles } = stage;
    for (const f of stage.fallen) f.mesh.removeFromParent();
    stage.fallen.length = 0;
    actors.clear(); projectiles.clear(); vehicle.history.clear(); vehicle.model.group.visible = false;
    stage.roster.clear(); stage.wild.clear(); players.length = 0;
  }

  // --- course ---
  function begin() {
    const x = next;
    next = null;
    if (kept?.i !== x.m.i) {
      if (ring.from > x.m.at - 500 || ring.to < x.m.at) return finish();
      clip.copy(ring, x.m.at - 6200, Math.min(x.end, x.m.at + KEEP_AFTER));
      kept = x.m;
    }
    if (clip.gap(x.m.at - 500, x.m.at) > MAX_GAP) return finish(); // the connection was away just then
    m = x.m;
    let first = m.at;
    if (m.k === 'multi' || m.n > 1) for (let i = 0; i < clip.events; i++) { const e = clip.getEvent(i); if ((e.t === 'kill' || e.t === 'down') && e.by === m.by) { first = Math.min(first, clip.eventTime(i)); } }
    plan = planReplay(m.n > 1 ? { ...m, k: 'multi' } : m, clip.from, Math.max(clip.to, m.at), first);
    const left = (getR().endsAt - net.now()) / 1000;
    if (!plan || plan.real + GOOD > left) { plan = null; return finish(); }
    stage ??= build();
    frame = event = 0; time = 0; cut = 0; endsAt = getR().endsAt;
    while (event < clip.events && clip.eventTime(event) < plan.from) event++;
    while (frame < clip.count - 2 && clip.time(frame + 1) < plan.from - 150) frame++;
    where(m.at, true);
    info = { ...m, title: undefined };
    ui.replay(info);
    return true;
  }
  /** Where both are at time t: from the actors on the stage, else from the recording. */
  function where(t, exact = false) {
    const of = (id, out) => {
      if (id == null) return false;
      const a = exact ? null : stage.actors.get(id);
      if (a?.visible) { stage.actors.eye(a, out); return true; }
      const r = exact && clip.find(id, t, row);
      if (r) { out[0] = r[1]; out[1] = r[2] + (metaKind(r[8]) ? 0.7 : 1.4); out[2] = r[3]; }
      return !!r;
    };
    const known = of(m.by, killer);
    if (exact) rides = known && metaSeat(row[8]) != null;
    if (m.k === 'flip' || m.k === 'sale') { // the truck, or the shop, is what matters
      if (exact) { let i = 0; while (i < clip.count - 1 && clip.time(i) < t) i++; clip.truck(i, tr); }
      const p = exact ? tr : stage.vehicle.view.p, near = !known || m.k === 'flip' || rides;
      for (let i = 0; i < 3; i++) victim[i] = near ? p[i] + (i === 1 ? 1.2 : 0) : killer[i];
      if (!known) for (let i = 0; i < 3; i++) killer[i] = victim[i];
      return;
    }
    const hit = of(m.id, victim);
    if (exact && !hit) for (let i = 0; i < 3; i++) victim[i] = killer[i];
    if (exact && !known) for (let i = 0; i < 3; i++) killer[i] = victim[i];
  }

  /** How far a camera can stand from a point in direction (yaw, up). */
  function reach(from, yaw, up, want) {
    const c = Math.cos(up);
    d[0] = Math.sin(yaw) * c; d[1] = Math.sin(up); d[2] = Math.cos(yaw) * c;
    const hit = world.raycast(from, d, want + 0.4);
    return hit ? Math.max(0.6, hit.dist - 0.4) : want;
  }
  /** The first of the angles with enough room, else the roomiest one. */
  function choose(from, base, angles, up, want) {
    let best = base, most = 0;
    for (const a of angles) { const l = reach(from, base + a, up, want); if (l > most + 0.3) { most = l; best = base + a; } }
    return best;
  }
  const middle = [0, 0, 0];
  const smooth = { p: [0, 0, 0], y: 0 };
  function shoot(dt) {
    const apart = Math.hypot(victim[0] - killer[0], victim[2] - killer[2]), wide = m.k === 'flip' || m.k === 'sale';
    const close = apart < 8, part = clock.t < m.at - 420 && !wide ? 1 : clock.t < m.at - 420 ? 3 : 2;
    for (let i = 0; i < 3; i++) middle[i] = (killer[i] + victim[i]) / 2;
    const subject = part === 1 ? close ? middle : killer : victim;
    const back = Math.atan2(killer[0] - victim[0], killer[2] - victim[2]); // from the victim to the killer
    const size = wide ? 8.5 : 4.8, far = part !== 1 ? size : close ? 3.4 + apart * 0.7 : 3.6, up = part === 1 ? 0.3 : part === 3 ? 0.42 : 0.3;
    if (cut !== part) {
      cut = part;
      spin = part === 1 ? choose(subject, back, close ? [-1.4, 1.4, -0.9, 0.9, 2.2] : [-0.42, 0.42, -0.75, 0.75, 0], up, far)
        : choose(victim, back, apart < 1 ? [0, 1.5, 3, -1.5] : [2.3, -2.3, 1.7, -1.7, 1.1, -1.1, 2.9], up, size);
      for (let i = 0; i < 3; i++) smooth.p[i] = subject[i];
    }
    spin += dt * (part === 1 ? 0.07 : 0.16);
    const k = 1 - Math.exp(-(part === 1 ? 14 : 9) * dt);
    for (let i = 0; i < 3; i++) smooth.p[i] += (subject[i] - smooth.p[i]) * k;
    const l = reach(smooth.p, spin, up, far);
    for (let i = 0; i < 3; i++) eye[i] = smooth.p[i] + d[i] * l;
    eye[1] = Math.max(eye[1], map.heightAt(eye[0], eye[2]) + 0.8);
    // Over the shoulder towards the victim; the victim with a glance at where it came from.
    const lean = part === 1 ? close ? 0 : Math.min(0.75, 7 / (apart + 1)) : wide ? 0 : Math.min(0.22, 1.2 / (apart + 1)), other = part === 1 ? victim : killer;
    for (let i = 0; i < 3; i++) look[i] = smooth.p[i] + (other[i] - smooth.p[i]) * lean;
    const x = look[0] - eye[0], y = look[1] - 0.45 - eye[1], z = look[2] - eye[2];
    rig.setFov(part === 1 ? 78 : 68, 1, 0);
    rig.firstPerson(eye, Math.atan2(-x, -z) + (part === 1 ? 0.18 : ASIDE), clamp(Math.atan2(y, Math.hypot(x, z) || 0.01), -1.3, 1.3), 0, NO_SHAKE);
  }

  function finish() {
    const after = done;
    plan = null; next = null; done = null;
    if (m) { m = null; strike(); ui.replay(null); }
    api.speed = 1;
    after?.();
    return false;
  }

  const onKey = (e) => {
    if (!plan || e.code !== 'Space' || ui.isTyping()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!e.repeat && time > NO_SKIP) finish();
  };
  const onClick = () => { if (plan && time > NO_SKIP * 2 && getR()?.phase === 'matchEnd') finish(); };
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('mousedown', onClick);

  const api = {
    ring, speed: 1,
    get active() { return plan !== null; },
    /** Something will be shown, or is just now. */
    get coming() { return plan !== null || next !== null; },
    frame(ts, list, truck) { const R = getR(); if (R) ring.frame(ts, list, truck, R.truck.flipped, meta); },
    event(ts, e) { if (e.t === 'moment') { const { t, ...x } = e; saving = x; } else if (KEPT.has(e.t)) ring.event(ts, e); },
    /** The hunt is over: shows its moment after a short while. after() runs when it is over, at once when there is nothing to show. */
    start(moment, lastTs, after = null) {
      finish();
      const old = moment && ring.to - moment.at > 7000 && kept?.i !== moment.i && saving?.i !== moment.i;
      if (!moment || !enabled() || old || document.hidden) { after?.(); return; }
      // In the break of the co-op everybody is somewhere else at once.
      next = { m: moment, wait: WAIT, end: getR().phase === 'prep' ? lastTs : Infinity };
      done = after;
    },
    stop() { if (plan || next) finish(); },
    /** Once per frame, before the camera is placed. Returns true when it has placed the camera. */
    update(dt, busy) {
      if (saving && ring.to > saving.at + KEEP_AFTER) save();
      if (next && !plan) {
        if (busy) { finish(); return false; }
        if ((next.wait -= dt) > 0) return false;
        if (saving?.i === next.m.i) save();
        try { if (!begin()) return false; } catch (e) { console.warn('replay:', e.message); finish(); return false; }
      }
      if (!plan) return false;
      time += dt;
      if (busy || time >= plan.real || getR().endsAt < net.now() + 150 || getR().endsAt !== endsAt) { finish(); return false; }
      try {
        replayClock(plan, time, clock);
        api.speed = clock.speed;
        const step = dt * clock.speed, { actors, vehicle, projectiles, shooting } = stage;
        feed(clock.t);
        vehicle.interpolate(clock.t);
        vehicle.update(step, 1, stage.info, camera.position);
        actors.update(step, clock.t, time, camera.position);
        play(clock.t);
        for (const f of stage.fallen) if ((f.left -= step) <= 0 && !f.mesh.visible) { f.mesh.visible = true; f.mesh.position.set(f.pos[0], f.pos[1], f.pos[2]); }
        projectiles.update(step);
        shooting.update(step, NO_SPEED);
        vehicle.model.group.visible = tr[8] > 0;
        where(clock.t);
        shoot(dt);
      } catch (e) { console.warn('replay:', e.message); finish(); return false; }
      return true;
    },
    dispose() {
      window.removeEventListener('keydown', onKey, true); window.removeEventListener('mousedown', onClick);
      done = null; next = null; plan = null; ui.replay(null);
      if (!stage) return;
      strike(); stage.vehicle.dispose(); stage = null;
    },
  };
  return api;
}
