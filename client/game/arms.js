// The local animal's weapons and what is seen and heard of everybody's: selection, windup and combo, chainsaw, guns, pan, pitchfork, market.
// The server decides about damage; this side shows the result of an action in the frame it happens.
import {
  ANIMAL_GRIP, ANIMAL_LOADOUT, ANIMAL_WEAPONS, ANIMAL_WEAPON_IDS, COMBO_TIME, F, canBuyArm, sawFuel,
} from '../../shared/defs.js';
import { clamp, lookDir, roundVec } from './math.js';

const EQUIP_TIME = 0.22;
const EARLY = 0.18;         // seconds a click before the weapon is ready still counts
const COMBO_SLACK = 0.1;    // the server measures the combo time with its own clock
const BLOCK_SPEED = 0.7;    // walking behind the pan
const SAW_SHOW = 0.2;       // seconds between damage numbers of the chainsaw
const SAW_RETRY = 0.3;
const UP = [0, 1, 0];
const SWING_TIME = 1.15;    // share of the cooldown that the swing animation takes, windup included
const HEAVY = new Set(['axe', 'bat']);
const HIT_SOUND = { machete: 'hit_flesh', bat: 'bat_hit', pan: 'clang', pitchfork: 'stab', axe: 'chop' };

/** game = the object of game.js; ctx = {net, audio, ui, viewModel, input, map}. */
export function createArms(game, { net, audio, ui, viewModel, input, map, relock }) {
  const { actors, fx, projectiles, shooting, feel, sfx } = game;
  const guns = {};              // id -> {mag, reload, def with the grip of the species}
  const running = new Set();    // others with a running chainsaw
  const aim = [0, 0, 0], point = [0, 0, 0];
  let list = [], slot = 1, now = 0, cool = 0, equip = 0, queued = 0;
  let swing = null, combo = 0, lastContact = -9;            // swing = {id, w, c, left} during the windup
  let fuel = ANIMAL_WEAPONS.chainsaw.fuel, sawOn = false, sawAt = 0, sawDry = false, sawShow = 0, sawAsk = 0, blocking = false;
  let forkBack = 0, stunnedUntil = 0, spawnAt = -99, wanted = null, shown = null, trigger = false;

  const me = () => game.me;
  const selected = () => (slot > 0 ? list[slot - 1] : null) ?? 'natural';
  const forkAway = () => now < forkBack;
  /** What the paws hold now; a thrown pitchfork leaves them empty. */
  const inHand = () => { const id = selected(); return id === 'pitchfork' && forkAway() ? 'natural' : id; };
  const grip = () => ANIMAL_GRIP[me().species] ?? 1;
  const isHunter = (a) => a.kind === 'hunter';
  const stunned = () => now < stunnedUntil;
  const canUse = () => game.alive && me().role === 'animal' && me().seat == null && game.R.phase !== 'matchEnd';

  function show() {
    const id = me()?.role === 'animal' ? inHand() : null;
    if (id === shown) return;
    shown = id;
    viewModel.setArm?.(id === 'natural' ? null : id);
  }
  /** Lets go of everything that is held down. */
  function release() {
    setSaw(false); setBlock(false);
    swing = null; queued = 0; trigger = false;
  }
  function select(i) {
    if (i < 0 || i > list.length) return false;
    if (i === slot) return true;
    release();
    slot = i; equip = EQUIP_TIME; combo = 0; cool = Math.min(cool, EQUIP_TIME);
    const g = guns[inHand()];
    if (g) g.reload = 0;
    show();
    return true;
  }
  function gun(id) {
    const w = ANIMAL_WEAPONS[id], k = grip();
    const g = guns[id] ??= { mag: w.mag, reload: 0, k: 0, def: w };
    if (g.k !== k) { g.k = k; g.def = { ...w, dmg: w.dmg * k }; }
    return g;
  }

  // --- melee ---
  function startSwing(id, w) {
    const late = now - lastContact > w.cooldown + COMBO_TIME - COMBO_SLACK;
    if (!w.combo || late) combo = 0;
    setBlock(false);
    cool = w.cooldown;
    swing = { id, w, c: combo, left: w.windup };
    net.send({ t: 'wind', w: id, c: combo });
    if (viewModel.setArm) viewModel.trigger('swing', w.cooldown * SWING_TIME, { arm: id, combo }); else viewModel.trigger('attack');
    sfx(HEAVY.has(id) ? 'swing_heavy' : 'swing_light', { vol: 0.6 });
  }
  function contact() {
    const { id, w, c } = swing, touched = game.blow(w.range, w.cone, isHunter);
    swing = null;
    lookDir(game.body.yaw, game.body.pitch, aim);
    net.send({ t: 'swing', w: id, o: roundVec(game.eye), d: roundVec(aim, 3), c });
    lastContact = now;
    combo = w.combo ? (c + 1) % w.combo.length : 0;
    game.landed(touched, w.dmg * grip() * (w.combo?.[c] ?? 1), 0, HIT_SOUND[id]);
  }

  // --- chainsaw ---
  function setSaw(on) {
    if (on === sawOn) return;
    const w = ANIMAL_WEAPONS.chainsaw;
    if (on && (now < sawAsk || fuel < (sawDry ? w.restart : 0.1))) return;
    sawOn = on; sawAt = now + w.spinup; sawShow = 0;
    if (on) sawDry = false; else sawAsk = now + 0.1;
    net.send({ t: 'saw', on });
    sfx(on ? 'saw_start' : 'saw_stop', { vol: 0.7 });
    if (!on) audio.saw?.('me', false, 0);
  }
  function runSaw(dt) {
    const w = ANIMAL_WEAPONS.chainsaw;
    fuel = sawFuel(fuel, sawOn, dt);
    if (!sawOn) return;
    if (fuel <= 0) { sawDry = true; setSaw(false); return; }
    let load = 0;
    if (now >= sawAt) {
      const c = game.blow(w.range, w.cone, isHunter)[0];
      load = c ? 1 : 0;
      if (c && (sawShow -= dt) <= 0) {
        sawShow = SAW_SHOW;
        if (c.kind === 'hunter') {
          fx.blood(c.p); c.a.model.flash();
          game.foresee(c.id, w.dps * grip() * SAW_SHOW, 'body', c.p);
          if (game.R.phase === 'live') ui.hitmarker('hit');
        } else { fx.sparks?.(c.p, c.normal ?? UP, 8); sfx('hit_metal', { vol: 0.3 }); }
      }
      fx.shake(load ? 0.07 : 0.025);
    }
    audio.saw?.('me', true, load);
  }

  // --- guns ---
  function shoot(id, g, pressed, held, dt) {
    const w = g.def;
    if (g.reload > 0) { if ((g.reload -= dt) <= 0) g.mag = w.mag; return; }
    if (g.mag <= 0) { reload(id, g); return; }
    if (equip > 0 || cool > 0 || !(w.auto ? held : pressed)) return;
    queued = 0; cool = 60 / w.rpm; g.mag--;
    lookDir(game.body.yaw, game.body.pitch, aim);
    viewModel.trigger('shoot');
    sfx(w.sound, { vol: 0.8 });
    const hit = shooting.hitscan(id, w, game.eye, aim, w.spread, false, game.foresee, 0);
    if (hit && game.R.phase === 'live') { ui.hitmarker(hit); audio.play(hit === 'head' ? 'headshot' : 'hit', { vol: 0.7 }); }
    if (w.shoveSelf) for (let i = 0; i < 3; i++) game.body.v[i] -= aim[i] * w.shoveSelf;
    fx.shake(Math.min(0.4, w.recoil[0] * 0.04));
    feel?.kick(w.recoil[0] * 0.12, (Math.random() - 0.5) * w.recoil[1] * 0.12, 0);
  }
  function reload(id, g) {
    if (g.reload > 0 || g.mag >= g.def.mag) return;
    g.reload = g.def.reload;
    net.send({ t: 'reload', w: id });
    viewModel.trigger('reload', g.reload); audio.play('reload', { vol: 0.6 });
  }

  // --- pan and pitchfork ---
  function setBlock(on) {
    if (on === blocking) return;
    blocking = on;
    net.send({ t: 'block', on });
  }
  function toss() {
    if (forkAway() || !list.includes('pitchfork') || !canUse() || stunned()) return;
    select(list.indexOf('pitchfork') + 1);
    release();
    lookDir(game.body.yaw, game.body.pitch, aim);
    net.send({ t: 'toss', o: roundVec(game.eye), d: roundVec(aim, 3) });
    forkBack = now + ANIMAL_WEAPONS.pitchfork.thrown.recover + 0.5; // the server says when it is back; this is for a lost message
    viewModel.trigger('attack'); audio.play('throw', { vol: 0.8 });
    show();
  }

  // --- market ---
  const canBuy = () => me()?.role === 'animal' && canBuyArm({ st: me().st, pos: game.body.p }, game.R.phase, map.spawns.animals, now - spawnAt);
  const shopState = () => ({ me: me(), canBuy: canBuy(), inHand: selected(), event: game.R.event ?? null });

  const arms = {
    /** Empty paws: the species' own attack is used. */
    get natural() { return inHand() === 'natural'; },
    get id() { return inHand(); },
    get index() { return ANIMAL_WEAPON_IDS.indexOf(inHand()); },
    /** Hit on the head with a pan: also for hunters. */
    get stunned() { return stunned(); },
    /** Speed on foot. */
    get move() { return (ANIMAL_WEAPONS[inHand()].move ?? 1) * (blocking ? BLOCK_SPEED : 1); },
    get flags() { return (blocking ? F.AIM : 0) | (sawOn || guns[inHand()]?.reload > 0 ? F.RELOAD : 0); },
    get shopOpen() { return !!ui.isAnimalShopOpen?.(); },
    select,

    /** Inventory from `R`. A weapon that was just bought is taken in hand. */
    sync() {
      const p = me();
      if (p?.role !== 'animal') { list = []; slot = 1; if (arms.shopOpen) ui.animalShop(false); running.delete(net.id); show(); return; }
      const next = p.arms ?? [];
      if (next.join() !== list.join()) {
        const old = selected(), at = next.indexOf(old), bought = wanted ? next.indexOf(wanted) : -1;
        const to = bought >= 0 ? bought + 1 : slot === 0 ? 0 : at >= 0 ? at + 1 : Math.min(slot, next.length);
        for (const id of Object.keys(guns)) if (!next.includes(id)) delete guns[id];
        if (bought >= 0 || at < 0) release();
        if (bought >= 0) wanted = null;
        list = [...next]; slot = to;
      }
      show();
      if (arms.shopOpen) ui.animalShop(true, shopState());
    },
    /** Own actor was placed by the server: a new life. */
    reset() {
      release();
      fuel = ANIMAL_WEAPONS.chainsaw.fuel; sawDry = false; forkBack = 0; stunnedUntil = 0; cool = 0; combo = 0; spawnAt = now;
      for (const g of Object.values(guns)) { g.mag = g.def.mag; g.reload = 0; }
      show();
    },
    release,
    toggleShop() {
      if (!ui.animalShop || me()?.role !== 'animal') return;
      const open = !arms.shopOpen;
      if (open && !canBuy()) { ui.toast('Černý trh má otevřeno v přípravě, po smrti a u doupěte.', 'error'); audio.play('denied'); return; }
      if (open && ui.isSpeciesOpen()) ui.species(false);
      ui.animalShop(open, open ? shopState() : undefined);
      if (open) input.unlock(); else relock();
    },

    /** Key presses of this frame; called only while the animal is alive, above the ground and no menu is open. */
    keys(take) {
      for (let i = 0; i <= ANIMAL_LOADOUT.carried; i++) if (take(`Digit${i + 1}`) && !select(i)) audio.play('denied', { vol: 0.4 });
      if (input.wheel) { const n = list.length + 1; select((slot + Math.sign(input.wheel) + n) % n); input.wheel = 0; }
      const id = inHand(), g = ANIMAL_WEAPONS[id].type === 'ranged' ? gun(id) : null;
      if (take('KeyR') && g) reload(id, g);
      if (me().carry == null && take('KeyG')) toss();
      if (id !== 'natural' && take('Mouse0')) queued = EARLY;
      trigger = id !== 'natural' && input.held('Mouse0');
      setBlock(id === 'pan' && input.held('KeyR') && !swing && cool <= 0 && canUse());
    },

    /** Every frame. free = the animal can act: alive, no menu, not burrowed. */
    update(dt, free) {
      now += dt;
      cool = Math.max(0, cool - dt); equip = Math.max(0, equip - dt); queued = Math.max(0, queued - dt);
      for (const id of running) {
        const a = actors.get(id), on = !!a?.visible && a.st === 'alive';
        if (!on) running.delete(id);
        audio.saw?.(id, on, 0.4, a?.pos);
      }
      if (me()?.role !== 'animal') return;
      if (forkBack && !forkAway()) { forkBack = 0; show(); }
      if (!free || !canUse() || stunned()) release();
      const id = inHand(), w = ANIMAL_WEAPONS[id];
      if (swing && (swing.left -= dt) <= 0) contact();
      if (!swing && w.type === 'melee' && equip <= 0 && cool <= 0 && (trigger || queued > 0)) { queued = 0; startSwing(id, w); }
      if (w.type === 'chain') setSaw(trigger && equip <= 0); else setSaw(false);
      runSaw(dt);
      if (w.type === 'ranged') shoot(id, gun(id), queued > 0, trigger, dt);
      if (arms.shopOpen && !canBuy()) { ui.animalShop(false); relock(); }
    },

    /** Fields for viewModel.update. */
    view(state) {
      state.revving = sawOn; state.blocking = blocking; state.fuel = fuel / ANIMAL_WEAPONS.chainsaw.fuel;
      return state;
    },
    hud: {
      get list() { return list; }, get selected() { return slot; }, get fuel() { return clamp(fuel / ANIMAL_WEAPONS.chainsaw.fuel, 0, 1); },
      get ammo() { const id = inHand(); return ANIMAL_WEAPONS[id].type === 'ranged' ? gun(id).mag : null; },
      get mag() { return ANIMAL_WEAPONS[inHand()].mag ?? null; },
      get reloading() { return guns[inHand()]?.reload > 0; }, get blocking() { return blocking; }, get forkAway() { return forkAway(); },
      get canBuy() { return !!game.R && canBuy(); },
    },
    clear() { release(); for (const id of running) audio.saw?.(id, false, 0); running.clear(); },

    /** Handlers of server events, merged into those of events.js. */
    events: {
      swing(e) {
        if (e.id === net.id) return;
        const a = actors.get(e.id), w = ANIMAL_WEAPONS[e.w];
        a?.model.trigger(viewModel.setArm ? 'swing' : 'attack', viewModel.setArm ? { arm: e.w, combo: e.c, dur: w.cooldown * SWING_TIME } : undefined);
        if (a) sfx(HEAVY.has(e.w) ? 'swing_heavy' : 'swing_light', { pos: a.pos });
      },
      saw(e) {
        if (e.id === net.id) { if (!e.on && sawOn && now > sawAt - ANIMAL_WEAPONS.chainsaw.spinup + SAW_RETRY) setSaw(false); return; }
        const a = actors.get(e.id);
        if (e.on) running.add(e.id); else if (running.delete(e.id)) audio.saw?.(e.id, false, 0);
        if (a) sfx(e.on ? 'saw_start' : 'saw_stop', { pos: a.pos });
      },
      clash(e) { if (e.id === net.id) return; fx.sparks?.(e.p, UP, 6); sfx('hit_metal', { pos: e.p, vol: 0.6 }); },
      blocked(e) {
        fx.sparks?.(e.p, UP, 10); sfx('clang', { pos: e.p });
        if (e.id === net.id) { fx.shake(0.12); feel?.kick(-0.3, 0, 0); }
      },
      stun(e) {
        if (e.id === net.id) {
          stunnedUntil = now + e.time;
          game.slow(e.time, ANIMAL_WEAPONS.pan.stunMove); fx.shake(0.6); feel?.kick(-2, 1, 2);
          sfx('stun', {}); ui.toast('Dostal jsi pánví! Točí se ti hlava.', 'error');
          return;
        }
        const a = actors.get(e.id);
        if (a) { sfx('stun', { pos: a.pos }); fx.ring?.(actors.eye(a, point), 0.5); }
      },
      reflect(e) {
        const p = projectiles.list.get(e.id);
        if (p) { p.p = [...e.p]; p.v = [...e.v]; p.rest = false; p.age = 0; p.spec = { ...p.spec, bounce: 0 }; }
        fx.sparks?.(e.p, UP, 14); sfx('reflect', { pos: e.p });
        if (e.by === net.id) { ui.popup('Odpal!'); fx.shake(0.25); }
      },
      fork(e) { if (e.id === net.id) { forkBack = 0; show(); audio.play('pickup', { vol: 0.5 }); } },
    },
    /** `bought` with kind 'arm': take it in hand as soon as it is in the inventory. */
    bought(id) { const i = list.indexOf(id); if (i >= 0) select(i + 1); else wanted = id; },
  };
  return arms;
}
