// A gun whose model does not exist (yet) borrows the one of a similar gun, everywhere: hands, other players, preloading, shop.
import { WEAPON_IDS } from '../../shared/defs.js';
import { GUNS } from '../render/models/weapons/index.js';

const LIKE = { lever: 'hunting', tommy: 'smg', musket: 'hunting', flamer: 'lmg', harpoon: 'crossbow', netgun: 'ducknade' };
for (const id of WEAPON_IDS) GUNS[id] ??= GUNS[LIKE[id]] ?? GUNS.pistol;
