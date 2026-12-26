// The hats and accessories as the server and the wardrobe know them: ids, who may wear them and what they are unlocked by.
// Their looks are in client/render/models/cosmetics.js (same ids, same `for`: test/profile.test.js).
// need = [number of the profile (totals() in profile.js), how much of it, text]; none = there from the start. The goals are reached in 1-15 matches.
import { ANIMALS } from './defs.js';

const nf = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ' ');
const hat = (id, who, icon, stat, goal, text) => ({ id, for: who, icon, need: stat ? [stat, goal, text.replace('#', nf(goal))] : null });
export const HATS = [
  hat('winter_hat', 'both', '🧶'),
  hat('party_hat', 'both', '🥳'),
  hat('sunglasses', 'both', '😎'),
  hat('scarf', 'both', '🧣'),
  hat('traffic_cone', 'both', '🚧', 'matches', 1, 'Dohraj první zápas'),
  hat('santa_hat', 'both', '🎅', 'won', 1, 'Vyhraj zápas'),
  hat('sleeping_cap', 'both', '😴', 'deaths', 12, 'Nech se dostat #×'),
  hat('head_duck', 'both', '🐥', 'quacks', 40, 'Zakvákej #×'),
  hat('chef_hat', 'both', '👨‍🍳', 'soldValue', 5000, 'Prodej úlovky za # $'),
  hat('beer_helmet', 'both', '🍺', 'matches', 5, 'Dohraj # zápasů'),
  hat('flower_crown', 'both', '🌼', 'way', 10000, 'Ujdi a ujeď 10 km'),
  hat('ski_goggles', 'both', '🥽', 'longest', 60, 'Tref se na # metrů'),
  hat('saucepan', 'both', '🍲', 'eaten', 4, 'Sněz jako zvíře # úlovky'),
  hat('pirate_hat', 'both', '🏴‍☠️', 'stolen', 4, 'Ukradni z korby # úlovky'),
  hat('viking_helmet', 'both', '🪓', 'kills', 25, 'Skol # soupeřů'),
  hat('antlers', 'both', '🦌', 'wildKills', 40, 'Ulov # kusů divoké zvěře'),
  hat('bow_tie', 'both', '🎀', 'headshots', 25, 'Zasaž hlavu #×'),
  hat('propeller_cap', 'both', '🚁', 'airS', 180, 'Buď 3 minuty ve vzduchu'),
  hat('christmas_jumper', 'hunter', '🎄', 'hunterS', 1800, 'Buď půl hodiny lovcem'),
  hat('bell_collar', 'animal', '🔔', 'animalS', 1800, 'Buď půl hodiny zvířetem'),
  hat('cape', 'both', '🦸', 'bestMulti', 3, 'Skol # soupeře v jedné sérii'),
  hat('halo', 'both', '😇', 'revives', 10, 'Postav na nohy # parťáků'),
  hat('monocle', 'both', '🧐', 'awards', 12, 'Posbírej # ocenění'),
  hat('crown', 'both', '🤴', 'won', 7, 'Vyhraj # zápasů'),
];
export const HAT = new Map(HATS.map((h) => [h.id, h]));
const wearable = (id, kind) => { const h = typeof id === 'string' ? HAT.get(id) : null; return !!h && (h.for === 'both' || h.for === kind); };
/** What a player wears, as it travels: [id for the hunter | null, id for the animal | null]. Anything else becomes null. */
export const cleanHats = (v) => (Array.isArray(v) ? [wearable(v[0], 'hunter') ? v[0] : null, wearable(v[1], 'animal') ? v[1] : null] : [null, null]);
export function randomHats(random = Math.random) {
  const one = (kind) => { const l = HATS.filter((h) => wearable(h.id, kind)); return l[Math.floor(random() * l.length)]?.id ?? null; };
  return [one('hunter'), one('animal')];
}
/** {have, goal, done} of a hat; t = totals() of a profile. */
export function progress(h, t) {
  if (!h.need) return { have: 1, goal: 1, done: true };
  const [stat, goal] = h.need, have = Math.min(goal, t[stat] ?? 0);
  return { have, goal, done: have >= goal };
}
export const unlockedHats = (t) => HATS.filter((h) => progress(h, t).done).map((h) => h.id);
export const KINDS = ['hunter', ...Object.keys(ANIMALS)];
