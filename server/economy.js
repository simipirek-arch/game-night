// The shop: weapons, ammo and upgrades.
import { WEAPONS, UPGRADES, AMMO_PRICE, HUNTER } from '../shared/defs.js';
import { has } from './protocol.js';
import { dist2d, isAlive, isHunter } from './actors.js';
import { refreshMaxHp } from './truck.js';

export const SHOP_RANGE = 14;
export const STARTER_GUNS = ['pistol'];

/** Back to the state at the start of a half. */
export function resetEconomy(p, money) {
  p.money = money;
  p.guns = [...STARTER_GUNS];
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

/** `buy` message. Returns a Czech error text or null. */
export function buy(g, p, kind, item) {
  if (!canBuy(g, p)) return 'Nakupovat můžeš jen u obchodu.';
  let price, apply;
  if (kind === 'ammo') {
    price = AMMO_PRICE;
    apply = () => refillAmmo(p);
  } else if (kind === 'weapon' && has(WEAPONS, item)) {
    if (p.guns.includes(item)) return 'Tuhle zbraň už máš.';
    price = WEAPONS[item].price;
    apply = () => { p.guns.push(item); p.ammo[item] = WEAPONS[item].mag + WEAPONS[item].reserve; };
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
  g.emit({ t: 'bought', id: p.id, kind, item: kind === 'ammo' ? null : item });
  return null;
}
