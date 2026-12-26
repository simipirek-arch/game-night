// The shop: weapons, ammo and upgrades.
import { ANIMAL_LOADOUT, ANIMAL_WEAPONS, WEAPONS, WEAPON_IDS, UPGRADES, AMMO_PRICE, HUNTER, LOADOUT, armSlotFor, canBuyArm, canSell, priceOf, refundOf, slotFor } from '../shared/defs.js';
import { has } from './protocol.js';
import { dist2d, isAlive, isHunter } from './actors.js';
import { refreshMaxHp } from './truck.js';
import { armOf, endArms, resetArms } from './arms.js';

export const SHOP_RANGE = 14;
export const STARTER_GUNS = ['pistol'];

/** Back to the state at the start of a half. */
export function resetEconomy(p, money) {
  p.money = money;
  p.slots = Array.from({ length: LOADOUT.size }, (_, i) => STARTER_GUNS[i] ?? null);
  p.guns = p.slots.filter(Boolean);
  p.up = { dmg: 0, acc: 0, reload: 0, vest: 0 };
  refillAmmo(p);
  resetArms(p);
}
/** Shots left per weapon, magazine and reserve together. The magazine itself is tracked by the client. */
export function refillAmmo(p) {
  p.ammo = Object.fromEntries(p.guns.map((id) => [id, WEAPONS[id].mag + WEAPONS[id].reserve]));
}
export const maxHpOf = (p) => HUNTER.hp + UPGRADES.vest.step * p.up.vest;

export function canBuy(g, p) {
  const s = g.map.shop;
  return isHunter(p) && isAlive(p) && (g.match.phase === 'prep' || (g.match.phase === 'live' && (dist2d(p.pos, [s.x, 0, s.z]) <= SHOP_RANGE || g.now - p.spawnedAt < (g.mode.rules.buyAnywhere ?? 0) * 1000)));
}

/** Puts a weapon (or nothing) into a slot; what was there is gone with its ammunition. */
function setSlot(p, slot, id) {
  const old = p.slots[slot];
  if (old) delete p.ammo[old];
  p.slots = p.slots.with(slot, id);
  p.guns = p.slots.filter(Boolean);
  if (id) p.ammo[id] = WEAPONS[id].mag + WEAPONS[id].reserve;
}

/**
 * `buy` message. Returns a Czech error text or null. slot = the one to replace when all slots of that kind are taken;
 * without it the gun in hand goes, else the cheapest one. Half the price of the replaced weapon is taken off.
 */
export function buy(g, p, kind, item, slot) {
  if (kind === 'arm') return buyArm(g, p, item, slot);
  if (!canBuy(g, p)) return 'Nakupovat můžeš jen u obchodu.';
  let price, apply, replaced;
  if (kind === 'ammo') {
    price = priceOf(AMMO_PRICE, g.match.event);
    apply = () => refillAmmo(p);
  } else if (kind === 'weapon' && has(WEAPONS, item)) {
    if (p.guns.includes(item)) return 'Tuhle zbraň už máš.';
    const inHand = p.slots.indexOf(WEAPON_IDS[p.w]), to = slotFor(p.slots, item, Number.isInteger(slot) ? slot : inHand);
    replaced = p.slots[to] ?? undefined;
    price = priceOf(WEAPONS[item].price, g.match.event) - (replaced ? refundOf(replaced) : 0);
    apply = () => setSlot(p, to, item);
  } else if (kind === 'upgrade' && has(UPGRADES, item)) {
    const u = UPGRADES[item], levels = u.who === 'truck' ? g.truck.up : p.up;
    if (levels[item] >= u.prices.length) return 'Lepší už to nebude.';
    price = priceOf(u.prices[levels[item]], g.match.event);
    apply = () => {
      levels[item]++;
      if (item === 'armor') refreshMaxHp(g.truck);
      if (item === 'vest') { p.maxHp = maxHpOf(p); p.hp += u.step; }
    };
  } else return 'To se tu neprodává.';
  if (p.money < price) return 'Nemáš dost peněz.';
  p.money -= price;
  g.stats?.spend(p, price);
  apply();
  g.dirtyR = true;
  g.emit({ t: 'bought', id: p.id, kind, item: kind === 'ammo' ? null : item, replaced });
  return null;
}

/** `sell` message: half the price back, but a hunter always keeps one gun. */
export function sell(g, p, slot) {
  if (!canBuy(g, p)) return 'Prodávat můžeš jen u obchodu.';
  if (!Number.isInteger(slot) || slot < 0 || slot >= LOADOUT.size || !p.slots[slot]) return 'V tomhle slotu nic nemáš.';
  if (!canSell(p.slots, slot)) return 'Poslední zbraň si musíš nechat.';
  const item = p.slots[slot];
  p.money += refundOf(item);
  setSlot(p, slot, null);
  g.dirtyR = true;
  g.emit({ t: 'bought', id: p.id, kind: 'sell', item });
  return null;
}

/** A gun for nothing: into a free slot, else instead of the cheapest one, for which there is the usual half of its price. */
export function giveGun(g, p, id) {
  const to = slotFor(p.slots, id), replaced = p.slots[to] ?? undefined;
  if (replaced) p.money += refundOf(replaced);
  setSlot(p, to, id);
  g.dirtyR = true;
  g.emit({ t: 'bought', id: p.id, kind: 'weapon', item: id, replaced });
  g.emit({ t: 'ammo', id: p.id, left: { ...p.ammo } });
}

// --- the animals' black market ---

const armRefund = (id) => Math.round(ANIMAL_WEAPONS[id].price * LOADOUT.refund);
const canTrade = (g, p) => !isHunter(p) && p.online && canBuyArm(p, g.match.phase, g.map.spawns.animals, (g.now - p.spawnedAt) / 1000);

function setArms(g, p, arms) {
  if (p.fork && !arms.includes('pitchfork')) endArms(g, p);
  p.arms = arms;
  if (!arms.includes(armOf(p))) p.w = 0;
  g.dirtyR = true;
}
/** The same for the paws. */
export function giveArm(g, p, id) {
  const to = armSlotFor(p.arms), replaced = p.arms[to];
  if (replaced) p.money += armRefund(replaced);
  setArms(g, p, replaced ? p.arms.with(to, id) : [...p.arms, id]);
  g.emit({ t: 'bought', id: p.id, kind: 'arm', item: id, replaced });
}
/** `buy {kind:'arm'}`. slot = index in P.arms to replace when both are taken; without it the weapon in hand goes, else the cheapest. */
function buyArm(g, p, id, slot) {
  if (!canTrade(g, p)) return 'Černý trh má otevřeno jen v přípravě, po smrti a u doupěte.';
  if (!has(ANIMAL_WEAPONS, id) || id === 'natural') return 'To se tu neprodává.';
  if (p.arms.includes(id)) return 'Tuhle zbraň už máš.';
  const inHand = p.arms.indexOf(armOf(p)), to = armSlotFor(p.arms, Number.isInteger(slot) ? slot : inHand >= 0 ? inHand : null);
  const replaced = p.arms[to], price = priceOf(ANIMAL_WEAPONS[id].price, g.match.event) - (replaced ? armRefund(replaced) : 0);
  if (p.money < price) return 'Nemáš dost peněz.';
  p.money -= price;
  g.stats?.spend(p, price);
  setArms(g, p, replaced ? p.arms.with(to, id) : [...p.arms, id]);
  g.emit({ t: 'bought', id: p.id, kind: 'arm', item: id, replaced });
  return null;
}
/** `sell {arm:true, slot}`: half the price back. The teeth cannot be sold. */
export function sellArm(g, p, slot) {
  if (!canTrade(g, p)) return 'Černý trh má otevřeno jen v přípravě, po smrti a u doupěte.';
  if (!Number.isInteger(slot) || slot < 0 || slot >= ANIMAL_LOADOUT.carried || !p.arms[slot]) return 'V tomhle slotu nic nemáš.';
  const item = p.arms[slot];
  p.money += armRefund(item);
  setArms(g, p, p.arms.filter((_, i) => i !== slot));
  g.emit({ t: 'bought', id: p.id, kind: 'sellarm', item });
  return null;
}
