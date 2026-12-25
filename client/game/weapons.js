// The local hunter's guns: ammo, fire timing, spread, recoil, aiming, reloading. No DOM or three.js.
import { LOADOUT, UPGRADES, WEAPONS, WEAPON_IDS, isExplosive as explosive } from '../../shared/defs.js';
import { DEG, approach, clamp, damp } from './math.js';

const EQUIP_TIME = 0.28;
const FIRST_SHOT = 0.3;      // spread of a rested first shot from the hip, as a share of the weapon's spread
const HEAT_PER_SHOT = 0.17, HOT = 1.35;
const STEADY_SPEED = 2.2;    // slower than this counts as standing: stop, then shoot
const PATTERN = 32;

/**
 * Recoil of the n-th shot of a spray, as multiples of the weapon's recoil: always the same for a weapon, so it can be
 * learned. First straight up, then swinging from side to side; [up, side] pairs.
 */
function recoilPattern(id, auto) {
  let hash = 7;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) % 9973;
  const phase = (hash % 2 ? 0 : Math.PI) + hash % 7 * 0.09, pace = 0.42 + hash % 5 * 0.05, out = new Float32Array(PATTERN * 2);
  for (let i = 0; i < PATTERN; i++) {
    out[i * 2] = !auto ? 1 : i === 0 ? 0.75 : i < 5 ? 1.2 : i < 10 ? 0.95 : 0.5;
    out[i * 2 + 1] = !auto ? (i + hash) % 2 ? 0.35 : -0.35 : i < 4 ? Math.sin(phase) * 0.3 : Math.sin(phase + (i - 3) * pace) * 1.5;
  }
  return out;
}
const patterns = {};

/** hooks: fire(id, weapon, spreadDeg), reload(id, seconds), empty(), equip(id), detonate() */
export function createWeapons(hooks) {
  const ammo = {}; // id -> {mag, reserve}
  const slots = Array(LOADOUT.size).fill(null); // what the keys 1-6 select
  let guns = [];
  let cool = 0, burstLeft = 0, reloadLeft = 0, equipLeft = 0, heat = 0, idle = 0, queued = 0;
  let shots = 0, air = 0; // place in the recoil pattern; unsteadiness after a jump
  let kickP = 0, kickY = 0, recP = 0, recY = 0; // recoil target and the smoothed value in use
  const w = {
    fired: 0, // shots since the start, for whoever wants to react
    id: null, aim: 0, spin: 0, spread: 0, recoil: [0, 0], acc: 0, reloadLevel: 0,
    get def() { return w.id ? WEAPONS[w.id] : null; },
    get index() { return w.id ? WEAPON_IDS.indexOf(w.id) : 0; },
    get reloading() { return reloadLeft > 0; },
    get ammo() { return w.id ? ammo[w.id].mag : 0; },
    get reserve() { return w.id ? ammo[w.id].reserve : 0; },
    get scoped() { return !!w.def?.scope && w.aim > 0.85; },
    /** Field-of-view divisor right now. */
    get zoom() { return w.def ? 1 + (w.def.zoom - 1) * w.aim : 1; },

    slots,
    /** Shots left of any owned weapon, magazine and reserve. */
    left: (id) => (ammo[id] ? ammo[id].mag + ammo[id].reserve : 0),

    /** Follows the server's inventory, [id|null x6]. New guns come loaded; replaced ones lose their ammunition. */
    setSlots(list) {
      if (slots.every((g, i) => g === (list[i] ?? null))) return;
      const at = slots.indexOf(w.id);
      for (let i = 0; i < slots.length; i++) slots[i] = WEAPONS[list[i]] ? list[i] : null;
      guns = slots.filter(Boolean);
      for (const g of guns) if (!ammo[g]) fill(g);
      for (const g of Object.keys(ammo)) if (!guns.includes(g)) delete ammo[g];
      if (!guns.includes(w.id)) equip(slots[at] ?? guns[0] ?? null);
    },
    /** After a reconnect: the server's count of shots left per weapon, magazine and reserve together. */
    setLeft(left) {
      for (const g of guns) if (left[g] >= 0) { ammo[g].mag = Math.min(ammo[g].mag, left[g]); ammo[g].reserve = left[g] - ammo[g].mag; }
    },
    refill() { for (const g of guns) fill(g); reloadLeft = 0; },
    fill,
    equip,
    has: (id) => guns.includes(id),
    /** Returns false for an empty slot or a used-up explosive. */
    select(slot) {
      const id = slots[slot];
      if (!id || !usable(id)) return false;
      equip(id);
      return true;
    },
    cycle(step) {
      const list = guns.filter(usable);
      if (list.length > 1) equip(list[(Math.max(0, list.indexOf(w.id)) + step + list.length) % list.length]);
    },
    startReload,
    /** Pulling the mouse down uses up the recoil first, so the view does not sink after a spray. */
    absorb(dPitch) {
      if (dPitch >= 0 || recP <= 0) return dPitch;
      const used = Math.min(recP, -dPitch);
      recP -= used; kickP = Math.max(0, kickP - used);
      return dPitch + used;
    },
    update,
    /** Holstered (dead, driving): everything calms down. */
    rest(dt) {
      burstLeft = 0; queued = 0; w.aim = approach(w.aim, 0, dt * 7); w.spin = approach(w.spin, 0, dt);
      recover(dt);
    },
  };

  const usable = (g) => !explosive(g) || ammo[g].mag + ammo[g].reserve > 0 || WEAPONS[g].proj.remote;
  function fill(g) { ammo[g] = { mag: WEAPONS[g].mag, reserve: WEAPONS[g].reserve }; }

  function equip(id) {
    if (id === w.id) return;
    w.id = id;
    reloadLeft = 0; burstLeft = 0; queued = 0; heat = 0; shots = 0; w.aim = 0; w.spin = 0; equipLeft = EQUIP_TIME; cool = Math.max(0, Math.min(cool, 0.3));
    hooks.equip(id);
  }

  function startReload() {
    const a = ammo[w.id], def = w.def;
    if (!def || reloadLeft > 0 || a.mag >= def.mag || a.reserve <= 0) return;
    reloadLeft = def.reload * (1 - w.reloadLevel * UPGRADES.reload.step);
    burstLeft = 0;
    hooks.reload(w.id, reloadLeft);
  }

  function recover(dt) {
    idle += dt;
    const k = Math.exp(-(idle > 0.12 ? 7 : 1.6) * dt);
    kickP *= k; kickY *= k;
    const q = damp(38, dt);
    recP += (kickP - recP) * q; recY += (kickY - recY) * q;
    w.recoil[0] = recP; w.recoil[1] = recY;
    heat = Math.max(0, heat - dt * (idle > 0.15 ? 4 : 0.6));
    if (idle > 0.2) shots = Math.max(0, shots - dt * 28);
  }

  /** ctl = {fire, firePressed, aim, aimPressed, reload}; motion = {speed, ground, slide, crouch}. */
  function update(dt, ctl, motion) {
    const def = w.def;
    if (!def) { recover(dt); return; }
    const a = ammo[w.id];
    cool -= dt; equipLeft = Math.max(0, equipLeft - dt);

    if (reloadLeft > 0) {
      reloadLeft -= dt;
      if (reloadLeft <= 0) {
        const n = Math.min(def.mag - a.mag, a.reserve);
        a.mag += n; a.reserve -= n; reloadLeft = 0;
      }
    }
    if (ctl.aimPressed && def.proj?.remote) hooks.detonate();
    const aiming = ctl.aim && def.zoom > 1 && reloadLeft <= 0;
    w.aim = approach(w.aim, aiming ? 1 : 0, dt / (def.scope ? 0.2 : 0.13));
    if (def.spinup) w.spin = approach(w.spin, (ctl.fire || ctl.aim) && reloadLeft <= 0 && a.mag > 0 ? 1 : 0, dt / def.spinup);

    const accuracy = 1 - w.acc * UPGRADES.acc.step;
    const base = def.spread + (def.aimSpread - def.spread) * w.aim;
    const run = clamp((motion.speed - STEADY_SPEED) / 6, 0, 1.2);
    air = motion.ground ? approach(air, 0, dt * 6) : 1;
    // Shotguns keep their pattern and scoped rifles stay wild from the hip.
    const bloom = def.pellets > 1 || def.scope ? 1 + heat * 0.3 : FIRST_SHOT + (HOT - FIRST_SHOT) * Math.sqrt(heat);
    w.spread = explosive(w.id) ? 0 : (base * bloom * (motion.crouch && motion.ground && !motion.slide ? 0.75 : 1)
      + (run * 0.8 + air * 1.5) * (1 - w.aim * 0.6)) * accuracy;

    if (ctl.reload) startReload();
    if (ctl.firePressed) queued = 0.14; else queued = Math.max(0, queued - dt); // a click just before ready still counts
    const wants = def.auto ? ctl.fire : queued > 0;
    if (burstLeft <= 0 && wants && a.mag <= 0) {
      if (a.reserve > 0) startReload();
      else if (ctl.firePressed) { if (explosive(w.id) && !def.proj.remote) fallBack(); else hooks.empty(); }
      queued = 0;
    }
    if (equipLeft > 0 || reloadLeft > 0 || (def.spinup && w.spin < 1)) { recover(dt); return; }

    // More than one shot per frame is possible at a low frame rate.
    for (let i = 0; i < 6 && cool <= 0 && a.mag > 0 && (burstLeft > 0 || wants && (def.auto || queued > 0)); i++) {
      if (burstLeft > 0) burstLeft--; else { burstLeft = (def.burst ?? 1) - 1; queued = 0; }
      cool = Math.max(cool, -dt) + (burstLeft > 0 || !def.burst ? 60 / def.rpm : def.burstDelay);
      a.mag--;
      hooks.fire(w.id, def, w.spread);
      idle = 0; heat = Math.min(1, heat + HEAT_PER_SHOT); w.fired++;
      const pattern = patterns[w.id] ??= recoilPattern(w.id, def.auto || !!def.burst);
      const n = Math.round(shots), at = (n < PATTERN ? n : PATTERN - 16 + n % 16) * 2; // long sprays repeat the second half
      shots = n + 1;
      const soft = accuracy * (1 - w.aim * 0.2);
      kickP = Math.min(kickP + def.recoil[0] * pattern[at] * DEG * soft, 16 * DEG);
      kickY = clamp(kickY + (pattern[at + 1] + (Math.random() - 0.5) * 0.24) * def.recoil[1] * DEG * soft, -6 * DEG, 6 * DEG);
    }
    if (a.mag <= 0) {
      burstLeft = 0;
      if (a.reserve > 0 && cool < (def.mag === 1 ? 0.6 : 0.2)) startReload();
      else if (a.reserve <= 0 && explosive(w.id) && !def.proj.remote && cool <= 0) fallBack();
    }
    recover(dt);
  }

  /** Out of throwables: take the best gun that still has ammunition. */
  function fallBack() {
    const list = guns.filter((g) => !explosive(g) && ammo[g].mag + ammo[g].reserve > 0);
    if (list.length) equip(list.reduce((a, b) => (WEAPONS[b].price > WEAPONS[a].price ? b : a)));
  }
  return w;
}

/** Random direction inside a cone of half-angle deg around the unit vector d. */
export function spreadDir(d, deg) {
  if (deg <= 0) return [d[0], d[1], d[2]];
  const r = Math.tan(deg * DEG) * Math.sqrt(Math.random()), a = Math.random() * Math.PI * 2;
  const h = Math.hypot(d[0], d[2]) || 1e-6;
  const rx = -d[2] / h, rz = d[0] / h;                               // right
  const ux = -rz * d[1], uy = rz * d[0] - rx * d[2], uz = rx * d[1]; // up
  const c = Math.cos(a) * r, s = Math.sin(a) * r;
  const x = d[0] + rx * c + ux * s, y = d[1] + uy * s, z = d[2] + rz * c + uz * s, l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}
