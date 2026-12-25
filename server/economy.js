// The shop: weapons, ammo and upgrades.
import { WEAPONS, WEAPON_IDS, UPGRADES, AMMO_PRICE, HUNTER, LOADOUT, canSell, refundOf, slotFor } from '../shared/defs.js';
import { has } from './protocol.js';
import { dist2d, isAlive, isHunter } from './actors.js';
import { refreshMaxHp } from './truck.js';

export const SHOP_RANGE = 14;
export const STARTER_GUNS = ['pistol'];

/** Back to the state at the start of a half. */
export function resetEconomy(p, money) {
  p.money = money;
  p.slots = Array.from({ length: LOADOUT.size }, (_, i) => STARTER_GUNS[i] ?? null);
  p.guns = p.slots.filter(Boolean);
  p.up = { dmg: 0, acc: 0, reload: 0, vest: 0 };
  refillAmmo(p);
}
/** Shots left per weapon, magazine and reserve together. The magazine itself is tracked by the client. */
export function refillAmmo(p) {
  p.ammo = Object.fromEntries(p.guns.map((id) => [id, WEAPONS[id].mag + WEAPONS[id].reserve]));
}
export const maxHpOf = (p) => HUNTER.hp + UPGRADES.vest.step * p.up.vest;

export function canBuy(g, p) {
  const s = g.map.shop;
  return isHunter(p) && isAlive(p) && (g.match.phase === 'prep' || (g.match.phase === 'live' && dist2d(p.pos, [s.x, 0, s.z]) <= SHOP_RANGE));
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
  if (!canBuy(g, p)) return 'Nakupovat můžeš jen u obchodu.';
  let price, apply, replaced;
  if (kind === 'ammo') {
    price = AMMO_PRICE;
    apply = () => refillAmmo(p);
  } else if (kind === 'weapon' && has(WEAPONS, item)) {
    if (p.guns.includes(item)) return 'Tuhle zbraň už máš.';
    const inHand = p.slots.indexOf(WEAPON_IDS[p.w]), to = slotFor(p.slots, item, Number.isInteger(slot) ? slot : inHand);
    replaced = p.slots[to] ?? undefined;
    price = WEAPONS[item].price - (replaced ? refundOf(replaced) : 0);
    apply = () => setSlot(p, to, item);
  } else if (kind === 'upgrade' && has(UPGRADES, item)) {
    const u = UPGRADES[item], levels = u.who === 'truck' ? g.truck.up : p.up;
    if (levels[item] >= u.prices.length) return 'Lepší už to nebude.';
    price = u.prices[levels[item]];
    apply = () => {
      levels[item]++;
      if (item === 'armor') refreshMaxHp(g.truck);
      if (item === 'vest') { p.maxHp = maxHpOf(p); p.hp += u.step; }
    };
  } else return 'To se tu neprodává.';
  if (p.money < price) return 'Nemáš dost peněz.';
  p.money -= price;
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
