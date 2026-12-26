// One running match on this client: local player, camera, weapons, sending state and drawing the rest.
import * as THREE from 'three';
import { createWorld } from '../../shared/world.js';
import { ANIMALS, F, FFA_MODE, GADGETS, HUNTER, LOADOUT, MODES, MOUNTED, NET_HZ, TRUCK, UPGRADES, WEAPONS } from '../../shared/defs.js';
import { createActors, strideLength } from './actors.js';
import { createArms } from './arms.js';
import { createAnimalState, endBurrow, resetAnimal, startAbility, startSpecial, stepAnimal, stopDash } from './animal.js';
import { createCameraRig, createFreeCam } from './camera.js';
import { createCarcasses, createProjectiles } from './objects.js';
import { createDelay } from './history.js';
import { createEvents } from './events.js';
import { createGadgets } from './gadgets.js';
import { createHappenings } from './happenings.js';
import { createTruckGear } from './truckGear.js';
import { createHunterState, leanOffset, resetHunter, stepHunter } from './player.js';
import { createInteract } from './interact.js';
import { createShooting } from './shooting.js';
import { createFeel } from './feel.js';
import { createMoods } from './moods.js';
import './looks.js';
import { createKillcam } from './killcam.js';
import { createMelee } from './melee.js';
import { createPace } from './pace.js';
import { createPodium } from './podium.js';
import { createReplay } from './replay.js';
import { createSfx } from './sfx.js';
import { createVehicle, copyPose } from './vehicle.js';
import { createWeapons } from './weapons.js';
import { createZone } from './zone.js';
import { resolveOnTruck, toTruckLocal, truckPoint } from './truck.js';
import { resetState } from './movement.js';
import { DEG, angleDiff, clamp, damp, lerp, lookDir, round, roundVec } from './math.js';

const STEP = 1 / 120;
const MAX_FRAME = 0.1;           // longer frames slow the game down instead of jumping
const SEND_MS = 1000 / NET_HZ;
const PREP_LEASH = 14, SHOP_RANGE = 14;
const SEAT_EYE = [0.6, 0.6, 1.0, 1.0]; // eye above the seat: cabin, cabin, bed, bed
const CARRY_SPEED = 0.75;
const UP = [0, 1, 0], NO_KICK = [0, 0], NO_SHAKE = { x: 0, y: 0, r: 0 }, NO_FX = { hurt: 0, speed: 0, scope: 0, slow: 0, down: 0, underwater: 0 };
const EXIT_HINT = 5;             // seconds for which the way out of the truck is shown
const PITCH_LIMIT = 88 * DEG;
const STUCK_AFTER = 3.2, STUCK_MOVE = 1.5; // the server offers the rescue after 3 s within the same distance
const HOLD_RETRY = 0.5;
const HASTE = ANIMALS.wolf.special.haste;
const DIVE_BOUNCE = 6;
const BUFFER = 0.25;             // seconds an ability pressed too early is remembered
const HIT_STOP = 0.065;          // seconds the hands stand still when a blow lands
const CHOOSE_AFTER = 1.6;        // seconds from the death to the choice of a new animal, so that the kill cam is seen
const LOW_HP = 0.4;
const NITRO_FOV = 12;            // degrees
/** Events of others that belong to a moment of the picture: they wait until the delayed picture is there. */
const WITH_PICTURE = new Set(['shot', 'atk', 'swing', 'saw', 'reload', 'quack']);

/** The sound without what happens while on() is true, except for `through`: during a replay only the replay is heard. */
function quietWhen(audio, on) {
  return Object.assign(Object.create(audio), { play(name, options) { if (options?.through || !on()) audio.play(name, options); } });
}

/** ctx = {map, world?, scene?, mapView? (built by the caller during loading), renderer, ui, audio, net, input, models, createFx, createMapView} */
export function createGame(ctx) {
  ctx = { ...ctx, audio: quietWhen(ctx.audio, () => replay.active) };
  const { map, ui, audio, net, input, models, renderer } = ctx;
  const world = ctx.world ?? createWorld(map), zone = createZone(map);
  const scene = ctx.scene ?? new THREE.Scene();
  const rig = createCameraRig(world), camera = rig.camera;
  scene.add(camera);
  rig.setAspect(window.innerWidth / window.innerHeight);
  renderer.onResize = rig.setAspect;
  const mapView = ctx.mapView ?? ctx.createMapView(map, scene, { quality: ui.settings.quality });
  const fx = ctx.createFx(scene, camera);
  const viewModel = models.createViewModel();
  camera.add(viewModel.group);
  const vehicle = createVehicle({ scene, models, world, fx, audio });
  const actors = createActors({ scene, models, world, vehicle, audio, fx });
  const carcasses = createCarcasses({ scene, models, vehicle, actors });
  const projectiles = createProjectiles({ scene, models, world, fx });
  const gadgets = createGadgets({ world, scene, fx, audio, sfx: createSfx(audio), ui, actors });
  const shooting = createShooting({ things: gadgets, world, actors, vehicle, fx, audio, viewModel, net, camera, isFoe: (a) => isFoe(a) });
  const melee = createMelee({ world, actors, vehicle }), feel = createFeel(), sfx = createSfx(audio), pace = createPace(net, SEND_MS);
  const gear = createTruckGear({ vehicle, shooting, actors, audio, sfx, fx, net, feel, hitmarker: (kind) => ui.hitmarker(kind) });
  const moods = createMoods({ scene, actors, fx, camera });
  const killcam = createKillcam({ ui, rig, actors, vehicle, world });
  const interact = createInteract({ vehicle, carcasses, actors, zone });
  const freeCam = createFreeCam(map);
  ui.map?.setMap(map);
  const replay = createReplay({ scene, models, world, fx, audio, rig, camera, viewModel, net, ui, map, getR: () => R, enabled: () => ui.settings.replay !== false, wildInfo: actors.wildInfo });
  const podium = createPodium({ scene, models, world, map, camera, rig, fx });
  const delay = createDelay();
  vehicle.onContact = (kind, speed) => {
    if (me?.seat == null) return;
    fx.shake(Math.min(0.7, speed * 0.05));
    if (kind === 'crash') feel.kick(-Math.min(2.4, speed * 0.16), 0, (Math.random() - 0.5) * speed * 0.1); else feel.kick(-speed * 0.07, 0, 0);
  };
  audio.setAmbient(map.env.ambientSound ?? map.id);

  const hunter = createHunterState(), animal = createAnimalState();
  const keys = { forward: 0, right: 0, jump: false, jumpPressed: false, sprint: false, crouch: false, crouchPressed: false, lean: 0 };
  const idle = { ...keys }, driver = { throttle: 0, steer: 0, handbrake: false };
  const mods = { speed: 1, leash: null, frozen: false, aim: false };
  const leash = { x: map.shop.x, z: map.shop.z, r: PREP_LEASH };
  const ctl = { fire: false, firePressed: false, aim: false, aimPressed: false, reload: false };
  const motion = { speed: 0, ground: true, slide: false, crouch: false };
  const cooldowns = { atk: 0, ability: 0, special: 0, kick: 0 };
  const stuck = { p: [0, 0, 0], time: 0 }; // how long the driver has been trying in vain
  const status = { label: '', left: 0, total: 1 };
  const eye = [0, 0, 0], aimDir = [0, 0, 0], feet = [0, 0, 0], target = [0, 0, 0];
  const rideNow = [0, 0, 0], ridePrev = [0, 0, 0];
  const selfPose = { p: feet, yaw: 0, pitch: 0, w: 0 };
  const viewState = { dt: 0, speed: 0, aim: 0, grounded: true, sway: [0, 0], slide: false, sprint: false, spin: 0 };
  const predicted = new Map(); // target id -> time of a hit already shown

  const want = { ability: 0, special: 0 }; // time until which an early press still counts
  const later = [];                        // {ts, e}: events waiting for the picture
  const screenFx = { hurt: 0, speed: 0, scope: 0, slow: 0, down: 0, underwater: 0 };
  const spot = new THREE.Vector3(), listener = [0, 0, 0];
  const setting = (key, fallback) => ui.settings[key] ?? fallback;
  let crouchOn = false, aimOn = false, stopIn = 0, hitStop = 0, hurt = 0, lastTs = 0, killer = null, killcamSeen = false, chooseAt = 0;

  const rules = () => MODES[R?.mode] ?? MODES.teams;
  /** May I hurt this actor? In a solo mode everybody but me is an enemy. */
  const isFoe = (a) => (rules().solo ? a.id !== net.id : a.kind !== me?.role);
  /** May I choose what I am, or at least which animal? */
  const canPick = () => rules().pick || me?.role === 'animal';
  let placedAt = -99, placeAt = 0;
  let R = null, me = null, body = hunter, spec = HUNTER;
  let accumulator = 0, time = 0, lastSend = 0, lastTruck = 0, prevYaw = 0, stride = 0, riding = false;
  let rootUntil = 0, rootKind, rootTime = 1, boostUntil = 0, boostTime = 1;
  let slowUntil = 0, slowFactor = 1, chase = false, holding = null, prompt = null, dashHits = new Set();
  let toughUntil = 0, hasteUntil = 0, revealUntil = 0, howlTime = 1, hintAt = -9;
  let seatedAt = 0, leftSeatAt = -9, holdAgain = 0, unlockedFor = 0, atLeash = -9, seatExit = null, wanted = null, spectated = null, deathAt = 0, deathPos = null, paused = false, disposed = false, lastTick = 0, scoreShown = false, scoreAt = 0;

  const weapons = createWeapons({
    fire(id, def, spread) {
      lookDir(body.yaw + weapons.recoil[1], clamp(body.pitch + weapons.recoil[0], -PITCH_LIMIT, PITCH_LIMIT), aimDir);
      const seated = me.seat != null;
      viewModel.trigger('shoot');
      audio.play(def.cat === 'výbušniny' ? 'throw' : `shot_${id}`, { vol: def.silent ? 0.5 : 0.8 });
      if (def.kind === 'hitscan') {
        const hit = shooting.hitscan(id, def, eye, aimDir, spread, seated, foresee, me.up?.dmg ?? 0);
        if (hit && R.phase === 'live') { ui.hitmarker(hit); audio.play(hit === 'head' ? 'headshot' : hit === 'tough' ? 'clang' : 'hit', { vol: 0.7 }); }
      } else shooting.projectile(id, def, eye, aimDir, spread);
      if (def.shoveSelf && !seated) for (let i = 0; i < 3; i++) body.v[i] -= aimDir[i] * def.shoveSelf;
      fx.shake(Math.min(0.4, def.recoil[0] * 0.035));
      if (def.recoil[0] > 2) feel.kick(def.recoil[0] * 0.05, 0, (Math.random() - 0.5) * def.recoil[0] * 0.12);
    },
    reload(id, seconds) { net.send({ t: 'reload', w: id }); viewModel.trigger('reload', seconds); audio.play('reload', { vol: 0.6, weapon: id }); },
    empty() { audio.play('empty', { vol: 0.6 }); },
    equip(id) { aimOn = false; viewModel.setWeapon(id, weapons.ammo > 0); },
    detonate() { net.send({ t: 'detonate' }); viewModel.trigger('attack'); audio.play('click'); },
  });

  const game = {
    zone, gadgets, gear, replay, podium, world, scene, camera, fx, vehicle, actors, carcasses, projectiles, weapons, shooting, mapView, delay, predicted, feel, melee, sfx, moods,
    isFoe, get solo() { return !!rules().solo; },
    /** For blows of any weapon: contacts(range, cone) in view direction, feedback for them in this frame. */
    blow, landed, foresee, damageNumber, stopHands: (after = 0) => { stopIn = after; hitStop = HIT_STOP; },
    onShots, killedBy,
    get R() { return R; }, get me() { return me; }, get body() { return body; }, get eye() { return eye; },
    get alive() { return me?.st === 'alive'; },
    /** Own actor was moved by the server. */
    place(p, yaw) {
      if (me?.seat != null) seatExit = { p, yaw, at: time }; // the matching `R` is still on its way
      // Stepping out of the truck keeps the view; a respawn turns it.
      const v = vehicle.view.p, stepsOut = (me?.seat != null || time - leftSeatAt < 0.6) && Math.hypot(p[0] - v[0], p[2] - v[2]) < 6;
      const pitch = body.pitch;
      resetState(body, p, stepsOut ? body.yaw : yaw);
      if (stepsOut) body.pitch = pitch;
      if (me?.role === 'animal') resetAnimal(animal, spec); else resetHunter(hunter);
      arms.reset();
      toughUntil = hasteUntil = boostUntil = rootUntil = slowUntil = 0; moods.burn(net.id, 0);
      body.onTruck = riding = false;
      prevYaw = vehicle.view.yaw;
      if (!stepsOut) placedAt = time;
      accumulator = 0; deathPos = null; crouchOn = aimOn = false; chooseAt = 0;
      feel.reset(); killcam.stop(); gadgets.drop();
      if (Array.isArray(p)) copyVec(feet, p);
    },
    push(v) {
      if (me?.seat != null) return;
      gadgets.letGo(body, false); // knocked off the rope
      for (let i = 0; i < 3; i++) body.v[i] += v[i];
      if (v[1] > 0.5) body.ground = false;
      if (body.mantle > 0) body.mantle = 0;
    },
    /** The purchase may be confirmed before or after the inventory in `R`. */
    equipWhenOwned(id) { if (weapons.has(id)) { weapons.fill(id); weapons.equip(id); } else wanted = id; },
    /** The server ended or refused the own special ability. */
    endSpecial() { if (animal.burrow > 0) endBurrow(animal, emit); toughUntil = 0; },
    howl(seconds, fast) { howlTime = seconds; revealUntil = time + seconds; if (fast) hasteUntil = time + seconds; },
    /** Damage taken: red screen and a jolt away from the attacker. from = position or null. */
    hurt(amount, from) {
      hurt = Math.min(1, hurt + 0.25 + amount / 60);
      if (from) feel.blast(camera.position.x - from[0], camera.position.z - from[2], body.yaw, Math.min(1, 0.25 + amount / 70));
    },
    /** A net: no steps, no flying, no charging. */
    root(seconds, k) { rootKind = k; rootTime = seconds; gadgets.drop(); rootUntil = time + seconds; body.v[0] = body.v[2] = 0; },
    /** Quick feet out of a crate. */
    haste(seconds) { boostTime = seconds; boostUntil = time + seconds; },
    slow(seconds, factor) { slowUntil = time + seconds; slowFactor = factor; },
    look(yaw, pitch) { body.yaw = yaw; body.pitch = clamp(pitch, -PITCH_LIMIT, PITCH_LIMIT); },
    onR, onS, frame, heartbeat, toggleShop, toggleSpecies,
    setPaused(on) { paused = on; ui.pause(on); if (on) input.unlock(); },
    get paused() { return paused; },
    get menuOpen() { return menuOpen(); },
    refreshShop() { if (ui.isShopOpen()) ui.shop(true, shopState()); },
    dispose,
  };
  const arms = game.arms = createArms(game, { ...ctx, viewModel, relock });
  const happen = game.happen = createHappenings({ map, scene, camera, mapView, fx, actors, vehicle, audio, ui, net, mods, state: game });
  const events = Object.assign(createEvents(game, ctx), arms.events, happen.events);
  const run = (e) => events[e.t]?.(e);
  game.onEvents = (list) => { for (const e of list) replay.event(lastTs, e); for (const e of list) if (WITH_PICTURE.has(e.t) && e.id !== net.id) wait(lastTs, e); else run(e); };
  function onShots(ts, list) { for (const e of list) replay.event(ts, e); for (const e of list) if (e.id !== net.id) wait(ts, e); }
  function wait(ts, e) { if (later.length > 200) later.shift(); later.push({ ts, e }); }
  function runLater(renderTime) {
    let n = 0;
    while (n < later.length && later[n].ts <= renderTime) { const { e } = later[n++]; if (!replay.active) run(e); }
    if (n) later.splice(0, n);
  }

  const menuOpen = () => paused || arms.shopOpen || ui.isShopOpen() || ui.isSpeciesOpen() || ui.isTyping() || R?.phase === 'matchEnd';
  function copyVec(to, a) { to[0] = a[0]; to[1] = a[1]; to[2] = a[2]; }

  // ---- Server state -------------------------------------------------------------------------------------------

  function onR(next) {
    const before = R, was = me;
    R = next;
    me = R.players.find((p) => p.id === net.id) ?? null;
    actors.setRoster(R.players, net.id);
    vehicle.flipped = R.truck.flipped;
    vehicle.setOwner(R.truck.owner === net.id);
    const ground = zone.sync(R);
    if (ground) moveZone(ground, before);
    happen.sync(R, me);
    if (!me) return;

    if (!was || was.role !== me.role || was.species !== me.species) changeBody(was);
    if (me.role === 'hunter') {
      weapons.acc = me.up?.acc ?? 0; weapons.reloadLevel = me.up?.reload ?? 0;
      weapons.setSlots(me.slots);
      if (wanted && weapons.has(wanted)) { weapons.equip(wanted); wanted = null; }
    }
    const newRound = !before || before.round !== R.round || before.half !== R.half;
    if (newRound) { gear.reset(); leftSeatAt = -9; weapons.refill(); projectiles.clear(); slowUntil = revealUntil = 0; holding = null; }
    if (was && was.seat !== me.seat) changeSeat(was.seat);
    if (was?.st === 'alive' && me.st !== 'alive') {
      deathAt = time; deathPos = [...body.p]; spectated = null; freeCam.startAt(body.p);
      stopHold(); weapons.aim = 0; gadgets.drop();
      animal.burrow = toughUntil = hasteUntil = 0; stopDash(animal);
      if (ui.isShopOpen()) { ui.shop(false); relock(); }
      if (me.role === 'animal' && me.lives > 0 && !rules().pick) chooseAt = time + CHOOSE_AFTER;
      killcamSeen = false;
    }
    if (was && was.st !== 'dead' && me.st === 'dead') showKiller();
    if (me.st === 'alive' && was && was.st !== 'alive') { spectated = null; if (R.phase !== 'prep') openSpecies(false); }
    arms.sync();
    if (before?.phase !== R.phase) changePhase(before);
    // Overlays of the other role could not be closed with their own key.
    if (!canPick()) openSpecies(false);
    if (me.role === 'animal' && ui.isShopOpen()) { ui.shop(false); relock(); }
    if (ui.isShopOpen()) ui.shop(true, shopState());
    if (ui.isSpeciesOpen()) ui.species(true, speciesState());
  }

  function changeBody(was) {
    const old = body;
    spec = me.role === 'hunter' ? HUNTER : ANIMALS[me.species];
    body = me.role === 'hunter' ? hunter : animal;
    if (body !== old || !was) resetState(body, old.p, old.yaw);
    if (me.role === 'hunter') { resetHunter(hunter); viewModel.setAnimal(null); viewModel.setWeapon(weapons.id); }
    else { resetAnimal(animal, spec); viewModel.setWeapon(null); viewModel.setAnimal(me.species); }
    cooldowns.atk = cooldowns.ability = cooldowns.special = cooldowns.kick = 0;
    toughUntil = hasteUntil = 0;
  }

  function changeSeat(oldSeat) {
    stopHold();
    if (me.seat != null) {
      gadgets.drop();
      seatedAt = time;
      if (oldSeat == null) { prevYaw = vehicle.view.yaw; audio.play('pickup', { vol: 0.5 }); }
      if (me.seat === 0) body.yaw = vehicle.view.yaw;
      body.onTruck = riding = false;
      body.v.fill(0);
    } else {
      // A `spawn` event comes just before or after this; without it stand where the seat was.
      const known = seatExit && time - seatExit.at < 0.6, pitch = body.pitch;
      resetState(body, known ? seatExit.p : vehicle.seat(oldSeat, [0, 0, 0]), body.yaw); resetHunter(hunter);
      body.pitch = pitch;
      leftSeatAt = time; seatExit = null;
      chase = false;
    }
  }

  function changePhase(before) {
    // Whoever has just come has no recording, and what is shown must not cover a new hunt.
    if (before?.phase === 'live' && R.phase !== 'live') replay.start(R.moment, lastTs, R.phase === 'matchEnd' ? showEnd : null);
    else if (R.phase === 'live' || R.phase === 'halftime') replay.stop();
    else if (R.phase === 'matchEnd') { replay.stop(); showEnd(); }
    if (R.phase === 'prep') {
      if (canPick()) openSpecies(true);
      ui.matchEnd(null);
    } else if (R.phase === 'live') { placedAt = time; openSpecies(false); audio.play('round_start'); relock(); }
    else if (R.phase === 'roundEnd' || R.phase === 'halftime') { if (before) audio.play('round_end'); }
    else if (R.phase === 'matchEnd') { input.unlock(); arms.clear(); }
  }
  /** The result, after the replay when there is one. */
  function showEnd() {
    if (disposed || R?.phase !== 'matchEnd') return;
    try { podium.show([...R.players].sort((a, b) => b.pts - a.pts || b.kills - a.kills || a.deaths - b.deaths || a.id - b.id).slice(0, 3), R.matchStats, [vehicle.view.p, ...(map.gadgets ?? []).filter((x) => x.p).map((x) => x.p)]); } catch (e) { console.warn('podium:', e.message); podium.hide(); }
    ui.matchEnd(R, net.id);
    if (me) {
      audio.play((R.end ? R.end.won === false || R.end.winners.length > 0 && !R.end.winners.includes(net.id) : R.winner && R.winner !== me.team) ? 'lose' : 'win');
    }
  }

  /** Another hunting ground: the shop, the truck and the spawns are somewhere else. */
  function moveZone(z, before) {
    leash.x = map.shop.x; leash.z = map.shop.z;
    mapView.moveShop?.();
    // With a new round or wave the banner of the phase says it.
    if (before && before.phase === R.phase && before.round === R.round) ui.banner(`Loviště se stěhuje: ${z.name}`, 'Výkup s obchodem je teď tam. Ukáže ti ho kompas i mapa (M).', 5000);
  }

  /** The news of the own death and the new state may come in either order. */
  function killedBy(id, w) { killer = { id, w, at: time }; if (me && me.st !== 'alive' && me.st !== 'down') showKiller(); }
  function showKiller() {
    if (!killer || killcamSeen || time - killer.at > 1.5 || killer.id == null || killer.id === net.id) return;
    const p = R.players.find((q) => q.id === killer.id);
    killcamSeen = killcam.start(killer.id, { name: p?.name ?? actors.nameOf(killer.id), weapon: killer.w, hp: p?.hp ?? null }, { eye, yaw: body.yaw, pitch: body.pitch });
    killer = null;
  }

  function onS(m) {
    lastTs = m.ts; pace.snapshot(m.ts);
    replay.frame(m.ts, m.a, m.tr);
    delay.arrived(net.now() - m.ts, m.ts);
    actors.snapshot(m.ts, m.a, m.gone);
    if (me) for (const row of m.a) if (row[0] === net.id) { me.hp = row[8]; break; }
    if (m.tr) vehicle.snapshot(m.ts, m.tr);
    if (m.c?.length) carcasses.snapshot(m.c);
  }

  // ---- Menus --------------------------------------------------------------------------------------------------

  const shopDistance = () => Math.hypot(body.p[0] - map.shop.x, body.p[2] - map.shop.z);
  const canBuy = () => me.role === 'hunter' && me.st === 'alive' && (R.phase === 'prep' || R.phase === 'live' && (shopDistance() <= SHOP_RANGE || rules().solo && time - placedAt < FFA_MODE.shopTime - 0.5));
  const shopState = () => ({ me, truck: R.truck, canBuy: canBuy(), inHand: weapons.id, event: R.event ?? null });
  const speciesState = () => ({ current: me.next ?? me.species, lives: me.lives, respawnAt: me.respawnAt });
  function relock() { if (!menuOpen()) input.lock(); }

  function toggleShop() {
    if (me?.role === 'animal') { arms.toggleShop(); return; }
    if (me?.role !== 'hunter') return;
    const open = !ui.isShopOpen();
    if (open && !canBuy()) { ui.toast('Obchod je moc daleko.', 'error'); audio.play('denied'); return; }
    if (open) openSpecies(false);
    ui.shop(open, open ? shopState() : undefined);
    if (open) input.unlock(); else relock();
  }
  function openSpecies(open) {
    if (open === ui.isSpeciesOpen()) return;
    ui.species(open, open ? speciesState() : undefined);
    if (open) input.unlock(); else relock();
  }
  function toggleSpecies() { if (me && canPick()) openSpecies(!ui.isSpeciesOpen()); }

  // ---- Input --------------------------------------------------------------------------------------------------

  function readKeys(active) {
    const h = active ? input.held : () => false;
    keys.forward = (h('KeyW') || h('ArrowUp') ? 1 : 0) - (h('KeyS') || h('ArrowDown') ? 1 : 0);
    keys.right = (h('KeyD') || h('ArrowRight') ? 1 : 0) - (h('KeyA') || h('ArrowLeft') ? 1 : 0);
    keys.jump = h('Space'); keys.sprint = h('ShiftLeft') || h('ShiftRight'); keys.crouch = h('KeyC');
    keys.lean = (h('KeyE') ? 1 : 0) - (h('KeyQ') ? 1 : 0);
    // Presses wait until a movement step has seen them.
    keys.jumpPressed ||= active && input.take('Space');
    const press = active && input.take('KeyC');
    keys.crouchPressed ||= press;
    if (setting('toggleCrouch', false)) {
      if (press) crouchOn = !crouchOn;
      else if (keys.jumpPressed || keys.sprint && keys.forward > 0 && !body.slide && body.ground && body.crouch) crouchOn = false;
      keys.crouch = active && crouchOn;
    }
  }

  function readLook() {
    // Divided by the zoom, so the picture moves equally far; aimSens is the player's own correction while aiming.
    const aiming = weapons.def && me?.role === 'hunter' ? weapons.aim : 0;
    const s = ui.settings.sens / (aiming ? weapons.zoom : 1) * (1 + (setting('aimSens', 1) - 1) * aiming);
    const dx = input.lookX * s;
    let dy = -input.lookY * s * (ui.settings.invertY ? -1 : 1);
    viewState.sway[0] = dx; viewState.sway[1] = dy;
    input.lookX = input.lookY = 0;
    if (me?.role === 'hunter') dy = weapons.absorb(dy);
    body.yaw = angleDiff(0, body.yaw - dx);
    body.pitch = clamp(body.pitch + dy, -PITCH_LIMIT, PITCH_LIMIT);
  }

  /** Single key presses. Runs once per frame. */
  function readActions(active) {
    const take = input.take;
    if (ui.isTyping()) { input.clearPresses(); return; }
    if (take('Enter')) { if (!paused) { ui.openChat(); input.releaseAll(); } return; }
    if (take('KeyB') && !paused) toggleShop();
    if (take('KeyN') && !paused) toggleSpecies();
    if (take('KeyM') && !paused) ui.map.show(!ui.map.open);
    const tab = input.held('Tab') && !paused && R.phase !== 'matchEnd';
    if (tab !== scoreShown || tab && time > scoreAt) { scoreShown = tab; scoreAt = time + 0.5; ui.scoreboard(tab, R, net.id); }
    if (!active) { input.clearPresses(); stopHold(); return; }

    if (take('KeyT')) { if (me.seat === 0) audio.play('horn'); net.send({ t: 'quack' }); }
    if (!game.alive) { if (take('Mouse0')) nextSpectated(1); if (take('Mouse2')) nextSpectated(-1); input.clearPresses(); return; }

    let use = interact.find(me, R, feet, body.yaw);
    if (gadgets.riding || me.seat == null && !use.hold && (!use.press || use.press.a === 'drop')) use = gadgets.find(me, feet) ?? use;
    if (!gadgets.riding) use = happen.find(me, feet) ?? use;
    prompt = me.seat != null && time - seatedAt > EXIT_HINT ? null : use.prompt;
    if (take('KeyF') && use.press) { if (use.press.a === 'zip') grabRope(); else if (use.press.a === 'letgo') gadgets.letGo(body, true); else net.send({ t: 'act', ...use.press }); if (use.press.a === 'pickup' || use.press.a === 'steal') audio.play('pickup'); }
    if (use.hold && input.held('KeyF')) startHold(use.hold);
    else if (isStuck()) {
      prompt = 'Podrž R – vyprostit auto';
      if (input.held('KeyR')) startHold(UNSTICK); else stopHold();
    } else stopHold();
    if (me.carry != null && take('KeyG')) { lookDir(body.yaw, body.pitch, aimDir); net.send({ t: 'act', a: 'throw', d: roundVec(aimDir, 3) }); audio.play('throw'); }
    if (me.role === 'hunter') hunterActions(take); else animalActions(take);
    if (me.seat === 0 && take('KeyX')) chase = !chase;
    if (me.seat === 0 && (take('ShiftLeft') || take('ShiftRight'))) gear.tryNitro(R);
  }

  function grabRope() {
    if (time < rootUntil || animal.burrow > 0 && me.role === 'animal' || !gadgets.grab(body)) return;
    if (me.role === 'hunter') resetHunter(hunter); else { stopDash(animal); animal.fly = false; }
    body.onTruck = riding = false;
  }

  const UNSTICK = { k: 'unstick', id: undefined, label: 'Vyprošťuješ auto' };
  /** At the wheel of a truck that goes nowhere although the driver steps on it. */
  const isStuck = () => me.seat === 0 && R.phase === 'live' && !vehicle.flipped && stuck.time >= STUCK_AFTER;
  function watchStuck(dt) {
    const p = vehicle.view.p;
    if (me?.seat !== 0 || R.phase !== 'live' || vehicle.flipped || Math.hypot(p[0] - stuck.p[0], p[1] - stuck.p[1], p[2] - stuck.p[2]) > STUCK_MOVE) { copyVec(stuck.p, p); stuck.time = 0; }
    else if (keys.forward) stuck.time += dt;
  }

  function hunterActions(take) {
    for (let i = 0; i < LOADOUT.size; i++) if (take(`Digit${i + 1}`) && !weapons.select(i)) audio.play('denied', { vol: 0.4 });
    if (input.wheel) { weapons.cycle(Math.sign(input.wheel)); input.wheel = 0; }
    if (take('KeyV') && cooldowns.kick <= 0 && me.seat == null) {
      cooldowns.kick = HUNTER.kick.cooldown;
      attack('kick'); audio.play('kick', { vol: 0.8 });
      landed(blow(HUNTER.kick.range, HUNTER.kick.cone), HUNTER.kick.dmg, 0.1);
    }
  }

  function animalActions(take) {
    if (animal.burrow <= 0) arms.keys(take);
    if (take('KeyE')) want.special = time + BUFFER;
    if (want.special > time && (cooldowns.special <= 0 || animal.burrow > 0)) { want.special = 0; useSpecial(); }
    if (take('Mouse2')) want.ability = time + BUFFER;
    if (animal.burrow > 0) return;
    if (arms.natural && (take('Mouse0') || input.held('Mouse0')) && cooldowns.atk <= 0) {
      cooldowns.atk = spec.atk.cooldown;
      attack('primary'); audio.play('bite', { vol: 0.7 });
      landed(blow(spec.atk.range, spec.atk.cone, isFoe), spec.atk.dmg, 0.09);
    }
    if (want.ability > time && cooldowns.ability <= 0 && R.phase !== 'roundEnd') {
      cooldowns.ability = spec.ability.cooldown; want.ability = 0;
      attack('ability');
      dashHits = new Set();
      if (startAbility(animal, spec)) audio.play(spec.ability.type === 'leap' ? 'jump' : 'growl', { species: me.species });
    }
  }

  const SPECIAL_SOUNDS = { dive: 'dive', burrow: 'dig', tough: 'tough', quake: 'growl' }; // the howl comes with its event
  function useSpecial() {
    const sp = spec.special;
    if (animal.burrow > 0) { attack('special'); endBurrow(animal, emit); return; }
    if (cooldowns.special > 0 || (R.phase !== 'prep' && R.phase !== 'live')) return;
    if (animal.dash || !startSpecial(animal, spec)) {
      if (animal.dash || time - hintAt < 1.5) return;
      hintAt = time;
      ui.toast(sp.type === 'dive' ? 'Střemhlavý útok jde jen ve vzduchu.' : 'Tady se zahrabat nedá.', 'error'); audio.play('denied');
      return;
    }
    cooldowns.special = sp.cooldown;
    dashHits = new Set();
    sendState(); // the server checks whether we are in the air
    attack('special');
    if (sp.type === 'tough') toughUntil = time + sp.time;
    if (sp.type === 'burrow') fx.dig(body.p, 5, true);
    if (SPECIAL_SOUNDS[sp.type]) audio.play(SPECIAL_SOUNDS[sp.type], { vol: 0.8, species: me.species });
  }

  const TRIGGERS = { primary: 'attack', ability: 'ability', special: 'special', kick: 'kick' };
  function attack(k) {
    lookDir(body.yaw, body.pitch, aimDir);
    net.send({ t: 'atk', k, o: roundVec(eye), d: roundVec(aimDir, 3) });
    viewModel.trigger(TRIGGERS[k]);
  }

  // ---- Feedback in the frame of the action --------------------------------------------------------------------

  /** A hit that this client has just seen; the server's `dmg` for it then only corrects the state. */
  function foresee(target, amount, part, p) {
    if (R.phase !== 'live') return;
    predicted.set(target, performance.now());
    if (amount && p) damageNumber(p, amount, part === 'head' ? 'head' : 'hit');
  }

  /** A number at a point of the world, if it is on the screen. kind 'hit'|'head'|'kill'|'block'. */
  function damageNumber(p, amt, kind) {
    if (!ui.dmgNumber || !setting('dmgNumbers', true)) return;
    spot.set(p[0], p[1] + 0.25, p[2]).project(camera);
    if (spot.z > 1 || Math.abs(spot.x) > 1 || Math.abs(spot.y) > 1) return;
    ui.dmgNumber({ x: spot.x / 2 + 0.5, y: 0.5 - spot.y / 2, amt: Math.max(1, Math.round(amt)), kind });
  }

  /** What a blow in the view direction touches now; see melee.js. */
  function blow(range, cone, who) { lookDir(body.yaw, body.pitch, aimDir); return melee.contacts(eye, aimDir, range, cone, who); }
  /** Shows the contacts of a blow at once. delay = seconds until the hands reach the target in their animation. */
  function landed(contacts, dmg, delay = 0, sound = 'hit_flesh') {
    let hit = false;
    for (const c of contacts) {
      if (c.kind === 'hunter' || c.kind === 'animal') {
        hit = true;
        fx.blood(c.p); c.a.model.flash();
        const hurts = isFoe(c.a); // a mate only flies away
        foresee(c.id, hurts ? dmg : 0, 'body', c.p);
        if (hurts && R.phase === 'live') ui.hitmarker('hit');
      } else if (c.kind === 'truck') { fx.sparks(c.p, UP, 10); sfx('hit_metal', { vol: 0.6 }); hit = true; } else if (c.normal) fx.impact(c.p, c.normal, c.tag === 'ground' ? map.groundType(c.p[0], c.p[2]) : c.tag ?? 'stone');
    }
    if (!hit) return false;
    if (contacts[0].kind !== 'truck') sfx(sound, { vol: 0.8 });
    stopIn = delay; hitStop = HIT_STOP;
    feel.kick(-0.5, 0, 0.35); fx.shake(0.18);
    return true;
  }

  function startHold(h) {
    if (holding && holding.k === h.k && holding.id === h.id) return;
    if (time < holdAgain) return;
    stopHold();
    holding = { ...h, pct: 0, asked: time };
    net.send({ t: 'hold', k: h.k, id: h.id, on: true });
  }
  /** The server may have refused because its clock was not there yet: ask again while the key is held. */
  function retryHold() {
    if (!holding || holding.pct > 0 || time - holding.asked < HOLD_RETRY) return;
    holding.asked = time;
    net.send({ t: 'hold', k: holding.k, id: holding.id, on: true });
  }
  function stopHold() {
    if (!holding) return;
    net.send({ t: 'hold', k: holding.k, id: holding.id, on: false });
    holding = null;
  }

  // ---- Simulation ---------------------------------------------------------------------------------------------

  function emit(name, value) {
    if (name === 'jump' || name === 'flap') audio.play('jump', { vol: 0.45 });
    else if (name === 'land') audio.play('land', { vol: Math.min(0.9, value / 16) });
    else if (name === 'slam') { audio.play('land'); fx.slam(body.p, true); fx.shake(0.55); body.dipV -= 3; }
    else if (name === 'unburrow') { audio.play('dig'); fx.dig(body.p, 6, true); }
    else if (name === 'slide') audio.play('slide', { vol: 0.6 });
    else if (name === 'mantle') { sfx('mantle', { vol: 0.5 }); viewModel.trigger('mantle', body.mantleTime); }
    else if (name === 'crash') { audio.play('truck_hit', { vol: 0.5 }); fx.shake(0.4); feel.kick(-1.2, 0, 0.6); }
  }

  function step(active) {
    const last = vehicle.tickPose;
    const seated = me?.seat != null;
    if (vehicle.own) {
      let drive = null;
      if (me && me.seat === 0 && game.alive) {
        driver.throttle = active ? keys.forward : 0; driver.steer = active ? -keys.right : 0; driver.handbrake = active && keys.jump;
        drive = driver;
      }
      vehicle.step(drive, STEP, R.truck.up.engine, gear.nitro, happen.grip);
      gadgets.truck(vehicle.sim);
    }
    const pose = vehicle.own ? vehicle.sim : vehicle.view;
    if (me && !seated && (me.st === 'alive' || me.st === 'down')) {
      const live = me.st === 'alive';
      mods.frozen = !live || R.phase === 'matchEnd';
      mods.leash = live && me.role === 'hunter' && R.phase === 'prep' && rules().leash ? leash : null;
      mods.speed = (me.role === 'hunter' && weapons.def ? weapons.def.move : 1) * (me.carry != null ? CARRY_SPEED : 1) * (time < slowUntil ? slowFactor : 1) * (me.role === 'animal' ? arms.move * (time < hasteUntil ? HASTE : 1) * (time < boostUntil ? GADGETS.crate.haste.k : 1) : 1);
      mods.aim = me.role === 'hunter' && weapons.aim > 0.5;
      const rooted = time < rootUntil, k = active && live && !rooted ? keys : idle;
      if (rooted) { stopDash(animal); animal.fly = false; body.v[0] = body.v[2] = 0; }
      const tall = body.crouch && spec === HUNTER ? HUNTER.crouchHeight : spec.height;
      if (gadgets.riding) gadgets.ride(body, STEP, k, tall, spec.radius);
      else if (me.role === 'hunter') { stepHunter(hunter, k, STEP, world, mods, emit); if (hunter.leashed) atLeash = time; }
      else { stepAnimal(animal, spec, k, STEP, world, mods, emit); if (animal.dash) dashContacts(); }
      if (!gadgets.riding && !mods.frozen && !(me.role === 'animal' && animal.burrow > 0)) gadgets.touch(body, spec.radius, tall, k.jump);
      if (vehicle.ready && !vehicle.flipped) {
        const on = resolveOnTruck(body, spec.radius, body.crouch && spec === HUNTER ? HUNTER.crouchHeight : spec.height, pose, last, vehicle.own ? vehicle.sim.v : vehicle.v) === 'stand';
        if (on) {
          toTruckLocal(pose, body.p, target);
          copyVec(ridePrev, riding ? rideNow : target); copyVec(rideNow, target);
        }
        riding = on;
      }
    }
    copyPose(vehicle.tickPose, pose);
    keys.jumpPressed = keys.crouchPressed = false;
  }

  /** Reports targets touched by a pounce or charge. The server allows only small distances. */
  function dashContacts() {
    const ab = animal.dash === 'dive' ? spec.special : spec.ability;
    if (ab.type === 'leap') return;
    const reach = ab.type === 'charge' ? ab.range * 0.75 : ab.range * 0.85;
    for (const a of actors.list.values()) {
      if (!isFoe(a) || a.st !== 'alive' || dashHits.has(a.id)) continue;
      const dx = a.pos[0] - body.p[0], dz = a.pos[2] - body.p[2];
      if (Math.hypot(dx, dz) > reach || Math.abs(a.pos[1] - body.p[1]) > 2) continue;
      if (ab.type !== 'dive' && dx * body.v[0] + dz * body.v[2] < 0) continue;
      touch(a.id, ab.type);
      if (ab.type === 'dive') { stopDash(animal); fx.slam(body.p, true); for (let i = 0; i < 3; i += 2) body.v[i] *= -0.2; body.v[1] = DIVE_BOUNCE; body.ground = false; return; }
      if (ab.type === 'pounce') { body.v[0] *= 0.25; body.v[2] *= 0.25; stopDash(animal); return; }
    }
    if (dashHits.has('truck') || !vehicle.ready || vehicle.flipped) return;
    toTruckLocal(vehicle.view, body.p, target);
    const pad = spec.radius + 0.25;
    if (Math.abs(target[0]) < TRUCK.width / 2 + pad && Math.abs(target[2]) < TRUCK.length / 2 + pad && target[1] < TRUCK.bed.floor) {
      touch('truck', ab.type);
      body.v[0] *= -0.4; body.v[2] *= -0.4; stopDash(animal);
    }
  }
  function touch(id, k) {
    dashHits.add(id);
    net.send({ t: 'atkhit', k, id });
    audio.play(id === 'truck' ? 'truck_hit' : 'kick'); fx.shake(0.5);
  }

  // ---- Frame --------------------------------------------------------------------------------------------------

  /** must = draw even if the graphics card is behind, see renderer.render(). */
  function frame(rawDt, draw, must = false) {
    const dt = Math.min(rawDt, MAX_FRAME);
    time += dt;
    const active = !menuOpen() && input.active();
    prompt = null;
    readLook();
    readKeys(active);
    if (me) { watchStuck(dt); readActions(active); retryHold(); }

    if (chooseAt && time > chooseAt) { chooseAt = 0; if (!game.alive && me?.lives > 0 && R.phase === 'live') openSpecies(true); }
    vehicle.interpolate(net.now() - delay.update(dt));
    accumulator += dt;
    while (accumulator >= STEP) { step(active); accumulator -= STEP; }
    const alpha = accumulator / STEP;
    vehicle.silent = R?.phase === 'matchEnd' || replay.active; // no engine under the result
    vehicle.update(dt, alpha, R?.truck, camera.position);
    actors.revealed = me?.role === 'animal' && time < revealUntil && (rules().solo ? isFoe : true) || happen.smells && happen.scent;
    const renderTime = net.now() - delay.value;
    actors.update(dt, renderTime, time, camera.position);
    runLater(renderTime);
    moods.update(dt, net.id, body.p);
    if (animal.burrow > 0 && me?.role === 'animal') digging(dt);
    projectiles.update(dt);
    gadgets.update(dt, camera); gear.update(dt, me, R, body);
    for (const k in cooldowns) cooldowns[k] = Math.max(0, cooldowns[k] - dt);

    fx.shakeScale = setting('reduceShake', false) ? 0.25 : 1; feel.amount = setting('reduceShake', false) ? 0.25 : 1;
    placeCamera(dt, alpha, active);
    arms.update(dt, active && animal.burrow <= 0);
    updateWeapons(dt, active);
    if (viewModel.group.visible && me.role === 'hunter' && me.seat == null) aimCamera(); // the recoil of this frame's shot is seen in this frame
    shooting.update(dt, body.v);
    carcasses.update(dt, net.id, camera, game.alive && !(chase && me.seat === 0));
    if (replay.active || podium.active) { actors.veil(); for (const e of carcasses.list.values()) e.mesh.visible = false; }
    vehicle.model.group.visible = !replay.active && !podium.active;
    fx.update(dt * replay.speed); happen.update(dt, time);
    mapView.update(dt, camera, time);
    listener[0] = camera.position.x; listener[1] = camera.position.y; listener[2] = camera.position.z;
    audio.setListener(listener, camera.rotation.y);
    if (time > placeAt) { placeAt = time + 0.25; const name = zone.entered(listener); if (name) ui.place(name, zone.zone?.name === name); }
    ownSteps(dt);
    countdown();
    if (me) updateHud();
    // Without the pointer lock the mouse does nothing; browsers sometimes grant it only after a click.
    unlockedFor = input.active() || menuOpen() ? 0 : unlockedFor + dt;
    ui.clickHint(unlockedFor > 0.35);
    if (pace.due(dt)) sendState();
    updateScreenFx(dt);
    if (!draw) return;
    if (renderer.render) renderer.render(scene, camera, dt, must); else renderer.gl.render(scene, camera);
  }

  function updateScreenFx(dt) {
    if (replay.active || podium.active) { renderer.setFx?.(NO_FX); audio.heartbeat?.(0); return; }
    hurt = Math.max(0, hurt - dt * 1.6);
    const pct = game.alive ? me.hp / (me.maxHp || 1) : 1, low = clamp((LOW_HP - pct) / LOW_HP, 0, 1), k = damp(8, dt);
    screenFx.hurt = Math.max(hurt, low * 0.75);
    screenFx.speed = feel.speed;
    screenFx.scope = game.alive && me.role === 'hunter' && weapons.scoped ? 1 : 0;
    screenFx.slow += ((game.alive && time < slowUntil ? 1 : 0) - screenFx.slow) * k;
    screenFx.down += ((me?.st === 'down' || rootKind === 'burrow' && time < rootUntil ? 1 : 0) - screenFx.down) * k;
    screenFx.underwater = map.waterLevel != null && camera.position.y < map.waterLevel ? 1 : 0;
    renderer.setFx?.(screenFx);
    audio.heartbeat?.(low);
    // Music while shopping, between rounds and for the last half minute; during the hunt you have to hear the others.
    const left = R ? (R.endsAt - net.now()) / 1000 : 99;
    audio.setMusic?.(!R ? null : R.phase === 'live' ? (left < 30 && !(R.mode === 'coop') ? 'music_last30' : null) : 'music_prep');
  }

  function placeCamera(dt, alpha) {
    const shake = fx.shakeOffset;
    const scale = me?.role === 'hunter' && game.alive ? weapons.zoom : 1;
    const rush = !me || me.seat != null ? 0 : body.dash ? 5 : body.slide ? 3 : body.sprinting ? 2 : 0;
    feel.update(dt, body, spec.walk, rush, !!me && me.seat == null && game.alive);
    rig.setFov(ui.settings.fov, scale, feel.fov * (scale > 1 ? 0.3 : 1) + (me?.seat != null ? gear.rush * NITRO_FOV : 0));
    viewModel.group.visible = false;
    if (replay.update(dt, paused || arms.shopOpen || ui.isShopOpen() || ui.isSpeciesOpen() || !!ui.map?.open)) { killcam.stop(); return; }
    if (podium.active) { podium.update(dt); return; }
    if (!me) { rig.orbit([map.shop.x, 6, map.shop.z], time * 0.1, -0.3, dt, rig.CHASE, shake); return; }

    if (me.seat != null && game.alive) {
      // The view turns with the truck.
      body.yaw = angleDiff(0, body.yaw + angleDiff(prevYaw, vehicle.view.yaw));
      prevYaw = vehicle.view.yaw;
      vehicle.seat(me.seat, feet);
      copyVec(body.p, feet); copyVec(body.prev, feet);
      const v = vehicle.view;
      const seat = TRUCK.seats[me.seat].pos;
      target[0] = seat[0]; target[1] = seat[1] + (gear.manned(me, R) ? MOUNTED.eye : SEAT_EYE[me.seat]); target[2] = seat[2];
      truckPoint(v, target, eye);
      if (chase && me.seat === 0) {
        target[0] = v.p[0]; target[1] = v.p[1] + 1; target[2] = v.p[2];
        rig.orbit(target, body.yaw, body.pitch - 0.2, dt, rig.CHASE, shake);
      } else {
        const rel = angleDiff(v.yaw, body.yaw);
        const tilt = v.roll * Math.cos(rel) + v.pitch * Math.sin(rel), nod = v.pitch * Math.cos(rel) - v.roll * Math.sin(rel);
        const lead = me.seat === 0 ? 0.7 : 0; // gunners keep a level aim
        rig.firstPerson(eye, body.yaw + weapons.recoil[1] + feel.yaw, body.pitch + weapons.recoil[0] + nod * lead + feel.pitch, tilt * 0.6 + feel.roll, shake);
        viewModel.group.visible = TRUCK.seats[me.seat].shoot && !weapons.scoped && !gear.manned(me, R);
      }
      return;
    }

    if (me.st === 'alive' || me.st === 'down') {
      if (riding) {
        for (let i = 0; i < 3; i++) target[i] = lerp(ridePrev[i], rideNow[i], alpha);
        truckPoint(vehicle.view, target, feet);
      } else for (let i = 0; i < 3; i++) feet[i] = lerp(body.prev[i], body.p[i], alpha);
      const down = me.st === 'down';
      eye[0] = feet[0]; eye[2] = feet[2];
      eye[1] = feet[1] + (down ? 0.35 : lerp(body.prevEye, body.eye, alpha) + body.stepY + body.dip * (0.4 + 0.6 * feel.amount));
      if (me.role === 'hunter' && !down) {
        const off = leanOffset(lerp(hunter.prevLean, hunter.lean, alpha), body.yaw, eye, world);
        eye[0] += Math.cos(body.yaw) * off; eye[2] -= Math.sin(body.yaw) * off;
      }
      const roll = down ? 0.45 : lerp(body.prevRoll, body.roll, alpha);
      rig.firstPerson(eye, 0, 0, roll + feel.roll, NO_SHAKE);
      aimCamera();
      camera.translateX(shake.x); camera.translateY(shake.y); camera.rotation.z += shake.r;
      camera.updateMatrixWorld();
      viewModel.group.visible = !down && !(me.role === 'hunter' ? weapons.scoped : animal.burrow > 0);
      return;
    }
    spectate(dt, shake);
  }

  /** View direction with recoil and jolts; the aim itself knows nothing of the jolts. */
  function aimCamera() {
    const kick = me.role === 'hunter' ? weapons.recoil : NO_KICK;
    rig.turn(body.yaw + kick[1] + feel.yaw, clamp(body.pitch + kick[0] + feel.pitch, -PITCH_LIMIT, PITCH_LIMIT));
  }

  function spectate(dt, shake) {
    if (killcam.update(dt, shake)) return;
    if (deathPos && !killcamSeen && time - deathAt < 2) { rig.orbit(deathPos, body.yaw, Math.min(body.pitch, -0.35), dt, rig.FOLLOW, shake); return; }
    let a = actors.get(spectated);
    if (!a || !a.visible || a.st !== 'alive') { nextSpectated(1); a = actors.get(spectated); }
    if (a) rig.orbit(actors.eye(a, target), body.yaw, body.pitch, dt, rig.FOLLOW, shake);
    else {
      freeCam.update(keys, body.yaw, body.pitch, dt);
      rig.firstPerson(freeCam.p, body.yaw, body.pitch, 0, shake);
    }
  }

  function nextSpectated(dir) {
    const mates = R.players.filter((p) => p.id !== net.id && (p.team === me.team || rules().solo) && p.st === 'alive' && actors.get(p.id)?.visible);
    if (!mates.length) { spectated = null; return; }
    const i = mates.findIndex((p) => p.id === spectated);
    spectated = mates[(i + dir + mates.length) % mates.length].id;
  }

  function updateWeapons(dt, active) {
    const gunner = gear.manned(me, R) && !arms.stunned && R.phase !== 'matchEnd';
    if (gunner) gear.fire(active && input.held('Mouse0'), body, eye, me.up?.dmg ?? 0, R.phase === 'live', foresee);
    const armed = !gunner && game.alive && !arms.stunned && me.role === 'hunter' && (me.seat == null || TRUCK.seats[me.seat].shoot) && R.phase !== 'matchEnd';
    if (armed) {
      ctl.fire = active && input.held('Mouse0'); ctl.firePressed = active && input.take('Mouse0');
      ctl.aimPressed = active && input.take('Mouse2');
      if (setting('toggleAim', false)) { if (ctl.aimPressed) aimOn = !aimOn; ctl.aim = active && aimOn; } else ctl.aim = active && input.held('Mouse2');
      ctl.reload = active && input.take('KeyR');
      motion.speed = me.seat != null ? Math.min(6, Math.abs(vehicle.speed) * 0.25) : Math.hypot(body.v[0], body.v[2]);
      motion.ground = me.seat != null || body.ground; motion.slide = body.slide; motion.crouch = body.crouch;
      weapons.update(dt, ctl, motion);
    } else weapons.rest(dt);
    if (stopIn > 0) stopIn -= dt; else if (hitStop > 0) hitStop -= dt;
    viewState.dt = hitStop > 0 && stopIn <= 0 ? dt * 0.04 : dt; viewState.speed = me && me.seat == null ? Math.hypot(body.v[0], body.v[2]) : 0;
    viewState.aim = weapons.aim; viewState.grounded = body.ground || me?.seat != null; viewState.slide = !!body.slide;
    viewState.sprint = !!body.sprinting; viewState.spin = weapons.spin;
    viewModel.setTough(time < toughUntil);
    viewModel.update(arms.view(viewState));
    selfPose.yaw = me?.seat === 0 ? vehicle.view.yaw : body.yaw; selfPose.pitch = 0; selfPose.w = weapons.index;
    if (me) actors.updateSelf(chase && me.seat === 0 && game.alive, me, selfPose, dt, time);
    input.clearPresses();
  }

  /** Clods fly past the rabbit's own eyes too. */
  let digAt = 0;
  function digging(dt) {
    digAt -= dt;
    if (digAt > 0) return;
    digAt = 0.09;
    lookDir(body.yaw, 0, target);
    for (let i = 0; i < 3; i += 2) target[i] = body.p[i] + target[i] * 1.2;
    target[1] = body.p[1];
    fx.dig(target, 1, true);
    if (Math.random() < 0.3) audio.play('dig', { vol: 0.45 });
  }

  function ownSteps(dt) {
    if (!game.alive || me.seat != null || animal.burrow > 0 && me.role === 'animal' || !(body.ground || body.wall) || body.slide || body.crouch) return;
    const speed = Math.hypot(body.v[0], body.v[2]);
    if (speed < 2) return;
    stride += speed * dt;
    if (stride < strideLength(spec)) return;
    stride = 0;
    audio.play(`step_${riding || body.wall ? 'stone' : map.groundType(body.p[0], body.p[2])}`, { vol: 0.35 });
  }

  function countdown() {
    if (!R || (R.phase !== 'prep' && R.phase !== 'live')) return;
    const left = Math.ceil((R.endsAt - net.now()) / 1000);
    if (left !== lastTick && left <= 5 && left > 0) audio.play('tick', { vol: 0.6 });
    lastTick = left;
  }

  // ---- HUD ----------------------------------------------------------------------------------------------------

  const compass = [], compassPool = [];
  function mark(kind, x, z, name) {
    const c = compassPool[compass.length] ??= {};
    const dx = x - camera.position.x, dz = z - camera.position.z;
    c.kind = kind; c.name = name; c.dist = Math.hypot(dx, dz);
    c.angle = angleDiff(Math.atan2(-dx, -dz), camera.rotation.y);
    compass.push(c);
  }

  const hud = { cooldowns, compass };
  /** The leader of a free-for-all is shown to everybody for a while. */
  const wantedOne = { id: null, until: 0 };
  game.spot = (id, seconds) => { wantedOne.id = id; wantedOne.until = time + seconds; actors.spot(id, wantedOne.until); };
  const hold = { label: '', pct: 0 };
  /** What is going on with the animal right now, with its remaining time. */
  function ownStatus() {
    const show = (label, left, total) => { status.label = label; status.left = left; status.total = total; return status; };
    if (!game.alive) return null;
    if (time < rootUntil) return show(rootKind === 'burrow' ? 'Jsi v noře…' : rootKind === 'trap' ? 'Jsi v pasti!' : 'Jsi v síti!', rootUntil - time, rootTime);
    if (moods.burns(net.id) > 0) return show('Hoříš! Voda tě uhasí', moods.burns(net.id), WEAPONS.flamer.burn.time);
    if (me.role === 'hunter') return null;
    if (animal.burrow > 0) return show('Jsi pod zemí · E = vylézt', animal.burrow, ANIMALS.rabbit.special.time);
    if (time < toughUntil) return show('Tlustá kůže · −60 % poškození', toughUntil - time, ANIMALS.boar.special.time);
    if (time < boostUntil) return show('Rychlé nohy · +25 % rychlost', boostUntil - time, boostTime);
    if (time < revealUntil) return show(time < hasteUntil ? 'Vytí · vidíš lovce, +20 % rychlost' : 'Vytí · vidíš lovce', revealUntil - time, howlTime);
    return null;
  }
  function updateHud() {
    const isHunter = me.role === 'hunter';
    compass.length = 0;
    mark('shop', map.shop.x, map.shop.z);
    const hunt = zone.zone;
    if (hunt) {
      mark('zone', hunt.x, hunt.z, hunt.name);
      const c = compass[compass.length - 1];
      c.dist = Math.max(0, c.dist - hunt.r); // to the edge; 0 = inside
    }
    if (!isHunter && game.alive) for (const b of zone.burrows(feet)) mark('burrow', b.x, b.z, b.name);
    if (vehicle.ready && me.seat == null) mark('truck', vehicle.view.p[0], vehicle.view.p[2]);
    happen.marks(mark);
    const reveal = !isHunter && time < revealUntil;
    for (const a of actors.list.values()) {
      if (a.visible && !a.self && (a.id === wantedOne.id && time < wantedOne.until || reveal && (rules().solo ? a.id < 100 : a.kind === 'hunter'))) { mark('hunter', a.pos[0], a.pos[2], a.name); continue; }
      if (a.team !== me.team || !a.visible || a.self) continue;
      mark(a.st === 'down' ? 'down' : 'mate', a.pos[0], a.pos[2], a.name);
    }
    hud.me = me; hud.R = R; hud.now = net.now();
    hud.weapon = isHunter ? weapons.id : null; hud.ammo = weapons.ammo; hud.reserve = weapons.reserve; hud.reloading = weapons.reloading;
    hud.spread = isHunter ? weapons.spread : 0; hud.aim = weapons.aim; hud.scope = isHunter && weapons.scoped;
    hud.slots = isHunter ? weapons.slots : null; hud.left = weapons.left; hud.status = ownStatus();
    hud.hp = me.hp; hud.maxHp = me.maxHp;
    hud.stamina = spec.fly ? animal.stamina / spec.fly.stamina : 1;
    hud.speed = me.seat != null ? vehicle.speed : Math.hypot(body.v[0], body.v[2]);
    hud.prompt = prompt; hud.arms = isHunter ? null : arms.hud;
    hud.spectating = me.st === 'dead' || me.st === 'spectate' ? spectated ?? null : null;
    if (isHunter && !rules().leash && game.alive && !ui.isShopOpen() && me.seat == null && canBuy() && (R.phase === 'prep' || shopDistance() > SHOP_RANGE)) hud.prompt ??= 'B – obchod';
    else if (isHunter && rules().leash && R.phase === 'prep' && game.alive && !ui.isShopOpen()) {
      if (me.seat === 0 && keys.forward) atLeash = time; // the server holds the truck until the hunt starts
      if (time - atLeash < 0.5) hud.prompt = `Počkej u obchodu, lov začne za ${Math.max(1, Math.ceil((R.endsAt - hud.now) / 1000))} s`;
      else if (me.seat == null) hud.prompt ??= 'B – obchod';
    }
    hud.hold = null;
    if (holding) { hold.label = holding.label; hold.pct = holding.pct; hud.hold = hold; }
    else if (game.eating > 0) { hold.label = 'Žereš úlovek'; hold.pct = game.eating; hud.hold = hold; }
    hud.truck = R.truck; hud.fps = renderer.fps; hud.ping = net.ping;
    ui.hud(hud);
    if (ui.map?.open) drawMap(isHunter);
  }

  const mapState = { me: { x: 0, z: 0, yaw: 0 }, zone: null, shop: map.shop, truck: { x: 0, z: 0 }, mates: [], burrows: null, things: [] };
  function drawMap(isHunter) {
    const s = mapState;
    s.me.x = camera.position.x; s.me.z = camera.position.z; s.me.yaw = camera.rotation.y;
    s.zone = zone.zone; s.burrows = isHunter ? null : map.burrows ?? null;
    s.truck.x = vehicle.view.p[0]; s.truck.z = vehicle.view.p[2];
    s.mates.length = 0;
    for (const a of actors.list.values()) if (a.team === me.team && a.visible && !a.self && a.id < 100) s.mates.push({ x: a.pos[0], z: a.pos[2], yaw: a.pos[3] ?? 0, name: a.name, down: a.st === 'down' });
    s.things.length = 0; happen.marks((kind, x, z) => s.things.push({ kind, x, z }));
    ui.map.draw(performance.now(), s);
  }
  /** Progress of a held action from the server. */
  game.holdProgress = (e) => {
    if (e.k === 'eat') { if (e.id === net.id) game.eating = e.pct; } else if (holding && e.id === net.id && e.k === holding.k) {
      holding.pct = e.pct;
      if (!e.pct) { holding = null; holdAgain = time + 0.4; } // cancelled by the server: F still held starts it again
    }
  };
  game.eating = 0;

  // ---- Network ------------------------------------------------------------------------------------------------

  function sendState() {
    lastSend = performance.now(); pace.sent();
    if (net.congested() || !me) return;
    if (me.st === 'alive' || me.st === 'down') {
      let flags = me.seat != null ? F.SEATED | F.GROUND : body.flags;
      if (me.role === 'hunter') { if (weapons.aim > 0.5) flags |= F.AIM; if (weapons.reloading) flags |= F.RELOAD; }
      else flags |= arms.flags;
      if (me.carry != null) flags |= F.CARRY;
      // Riders on foot report themselves on the newest truck, not on the delayed picture of it.
      const p = riding && !vehicle.own ? truckPoint(vehicle.latest, rideNow, target) : body.p;
      const v = me.seat != null || riding ? vehicle.v : body.v;
      net.send({ t: 's', p: roundVec(p), v: roundVec(v), y: round(body.yaw, 3), x: round(body.pitch, 3), f: flags, w: me.role === 'hunter' ? weapons.index : arms.index });
    }
    if (vehicle.own && lastTruck !== lastSend) { lastTruck = lastSend; net.send(vehicle.message()); }
  }

  /** Runs on a timer: keeps the connection alive while the tab is in the background. */
  function heartbeat() {
    const late = performance.now() - lastSend;
    if (late <= 200) return;
    // A hidden tab draws no frames: let the player fall to the ground and the truck roll to a stop.
    if (document.hidden && R) { readKeys(false); for (let t = Math.min(late / 1000, 1); t > 0; t -= STEP) step(false); }
    sendState();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    stopHold();
    renderer.onResize = null;
    replay.dispose(); podium.dispose(); killcam.stop(); later.length = 0; ui.map?.show(false); arms.clear();
    renderer.setFx?.(NO_FX); audio.heartbeat?.(0); audio.setMusic?.(null);
    gadgets.dispose(); gear.dispose(); happen.dispose();
    moods.clear(); actors.clear(); carcasses.clear(); projectiles.clear(); vehicle.dispose(); mapView.dispose();
    audio.setAmbient(null);
    fx.dispose();
    // Model geometry is shared by all matches; the bone textures belong to this one.
    scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); else if (o.isSkinnedMesh) o.skeleton.dispose(); });
    scene.clear();
  }
  return game;
}
