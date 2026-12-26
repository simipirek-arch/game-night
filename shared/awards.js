// Awards at the end of a match, chosen from `matchStats` (server/stats.js). Pure and deterministic: every client comes to the same result.
import { WEAPONS } from './defs.js';

const sum = (o, keys) => keys.reduce((n, k) => n + (o?.[k] ?? 0), 0);
const BLASTS = Object.keys(WEAPONS).filter((id) => WEAPONS[id].cat === 'výbušniny').concat('barrel', 'ducknade');
const km = (m) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);
/** 1 rána, 2 rány, 5 ran */
export const count = (n, one, few, many) => `${n} ${n === 1 ? one : n >= 2 && n <= 4 ? few : many}`;
const times = (n) => `${n}×`;

/** get(s) = how much of it the player did, min = the least that is worth an award, usual = a good result; text(value, s). */
export const AWARDS = [
  { id: 'driver', icon: '🚧', name: 'Nejhorší řidič', get: (s) => s.rolled * 2 + s.lostPassengers, min: 2, usual: 4, text: (v, s) => (s.rolled ? `Kachnomobil na střeše ${times(s.rolled)}, ztracení spolujezdci: ${s.lostPassengers}` : `Cestou poztrácel ${count(s.lostPassengers, 'spolujezdce', 'spolujezdce', 'spolujezdců')}`) },
  { id: 'taxi', icon: '🚕', name: 'Taxikář roku', get: (s) => (s.rolled ? 0 : s.driveM), min: 400, usual: 1800, text: (v) => `Najezdil ${km(v)} a auto zůstalo na kolech` },
  { id: 'rider', icon: '🧳', name: 'Černý pasažér', get: (s) => (s.rideM > s.driveM ? s.rideM : 0), min: 300, usual: 1500, text: (v) => `Svezl se ${km(v)}, na benzín nepřispěl` },
  { id: 'steamroller', icon: '🛞', name: 'Parní válec', get: (s) => s.runovers, min: 2, usual: 4, text: (v) => `Zebra ani semafor ho nezastaví, přejel ${times(v)}` },
  { id: 'cargo', icon: '📦', name: 'Balík nedoručen', get: (s) => s.lostCargo, min: 3, usual: 7, text: (v) => `Z korby mu vypadlo ${count(v, 'úlovek', 'úlovky', 'úlovků')}` },
  { id: 'horn', icon: '📯', name: 'Klakson je taky zbraň', get: (s) => s.horns, min: 4, usual: 12, text: (v) => `Zatroubil ${times(v)}, sousedi děkují` },
  { id: 'quack', icon: '🦆', name: 'Hlavní kvákal', get: (s) => s.quacks, min: 5, usual: 16, text: (v) => `Zakvákal ${times(v)} a pokaždé to bylo důležité` },
  { id: 'flip', icon: '🙃', name: 'Pohotovostní autoservis', get: (s) => s.flips, min: 1, usual: 1.5, text: (v) => `Obrátil Kachnomobil na střechu ${times(v)}, podvozek zdarma` },
  { id: 'thief', icon: '🧤', name: 'Kleptoman', get: (s) => s.stolen, min: 1, usual: 3, text: (v) => `Vzal si z korby ${count(v, 'věc, která', 'věci, které', 'věcí, které')} mu nepatřily` },
  { id: 'eater', icon: '🍽️', name: 'Král hodovní síně', get: (s) => s.eaten, min: 1, usual: 3, text: (v) => `Snědl ${count(v, 'úlovek', 'úlovky', 'úlovků')} i s příborem` },
  { id: 'trap', icon: '🦔', name: 'Ježek v kleci', get: (s) => s.traps * 2 + s.nets, min: 2, usual: 4, text: (v, s) => `Past ${times(s.traps)}, síť ${times(s.nets)}. Hlavolam řeší dodnes` },
  { id: 'self', icon: '🧨', name: 'Pyrotechnik samouk', get: (s) => s.selfBlasts, min: 2, usual: 4, text: (v) => `Vlastní ránu schytal on nebo jeho parta ${times(v)}` },
  { id: 'barrel', icon: '🛢️', name: 'Sudový ohňostrůjce', get: (s) => s.barrels, min: 2, usual: 5, text: (v) => `Odpálil ${count(v, 'sud', 'sudy', 'sudů')}, silvestr může začít` },
  { id: 'blast', icon: '💥', name: 'Demoliční četa', get: (s) => sum(s.byKind, BLASTS), min: 150, usual: 600, text: (v) => `Výbuchy rozdal ${v} bodů poškození` },
  { id: 'sniper', icon: '🔭', name: 'Vidí až do Rakouska', get: (s) => s.longest, min: 45, usual: 90, text: (v) => `Nejdelší zásah na ${v} m` },
  { id: 'head', icon: '🎩', name: 'Kloboučník', get: (s) => s.headshots, min: 4, usual: 14, text: (v) => `${count(v, 'zásah', 'zásahy', 'zásahů')} přesně tam, kde se nosí klobouk` },
  { id: 'aim', icon: '🎯', name: 'Jistá ruka', get: (s) => (s.shots >= 25 ? s.accuracy : 0), min: 40, usual: 65, text: (v) => `Trefil ${v} % ran a zbytek byl varovný` },
  { id: 'spray', icon: '🌾', name: 'Zalévač zahrádky', get: (s) => (s.shots >= 60 && s.accuracy < 30 ? s.shots : 0), min: 60, usual: 260, text: (v, s) => `${count(v, 'výstřel', 'výstřely', 'výstřelů')}, přesnost ${s.accuracy} %. Tráva poroste` },
  { id: 'multi', icon: '🎳', name: 'Všech devět', get: (s) => s.bestMulti, min: 2, usual: 3, text: (v) => `${count(v, 'soupeř', 'soupeři', 'soupeřů')} v jedné sérii` },
  { id: 'kills', icon: '🏹', name: 'Metla revíru', get: (s) => s.kills + s.knocked * 0.1, min: 3, usual: 9, text: (v, s) => `Na kontě má ${count(s.kills, 'zářez', 'zářezy', 'zářezů')}` },
  { id: 'wild', icon: '🌲', name: 'Vrchní lesní', get: (s) => s.wildKills, min: 3, usual: 12, text: (v) => `Postaral se o ${count(v, 'kus', 'kusy', 'kusů')} volně žijící zvěře` },
  { id: 'kick', icon: '🥾', name: 'Fotbalový přestup', get: (s) => s.byKind.kick ?? 0, min: 30, usual: 90, text: (v) => `Kopanci rozdal ${v} bodů poškození, volá Sparta` },
  { id: 'pan', icon: '🍳', name: 'Šéfkuchař', get: (s) => s.byKind.pan ?? 0, min: 60, usual: 250, text: (v) => `Pánví naservíroval ${v} bodů poškození` },
  { id: 'saw', icon: '🪚', name: 'Prořezávka lesa', get: (s) => sum(s.byKind, ['chainsaw', 'axe']), min: 120, usual: 500, text: (v) => `Dřevorubeckým náčiním uřízl ${v} bodů zdraví` },
  { id: 'fire', icon: '🔥', name: 'Mistr grilu', get: (s) => s.byKind.flamer ?? 0, min: 80, usual: 400, text: (v) => `Rožničem ugriloval ${v} bodů zdraví, medium rare` },
  { id: 'medic', icon: '🚑', name: 'Vesnický doktor', get: (s) => s.revives, min: 1, usual: 3, text: (v) => `Postavil na nohy ${count(v, 'parťáka', 'parťáky', 'parťáků')} a nechtěl kartičku pojištěnce` },
  { id: 'floor', icon: '🛏️', name: 'Zkoušeč podlah', get: (s) => s.downs, min: 2, usual: 5, text: (v) => `Lehl si ${times(v)}, tráva je prý měkká` },
  { id: 'target', icon: '🧽', name: 'Houba na kulky', get: (s) => s.taken, min: 300, usual: 1200, text: (v) => `Nasál ${v} bodů poškození` },
  { id: 'ghost', icon: '🐈', name: 'Devět životů', get: (s) => s.deaths, min: 4, usual: 10, text: (v) => `Vyčerpal jich ${v}, reklamace podána` },
  { id: 'money', icon: '💰', name: 'Král tržnice', get: (s) => s.soldValue, min: 200, usual: 1400, text: (v) => `Prodal zboží za ${v} $ bez účtenky` },
  { id: 'spender', icon: '🛒', name: 'Nakupovací horečka', get: (s) => s.spent, min: 1200, usual: 5000, text: (v) => `Utratil ${v} $, výprodej to nebyl` },
  { id: 'miser', icon: '🐷', name: 'Prasátko pokladnička', get: (s) => s.money, min: 1500, usual: 5000, text: (v) => `Odchází s ${v} $, které si nestihl užít` },
  { id: 'air', icon: '🎈', name: 'Letecký den', get: (s) => s.airS, min: 40, usual: 200, text: (v) => `Ve vzduchu strávil ${v} s, letiště Letňany zdraví` },
  { id: 'mole', icon: '🕳️', name: 'Metrostav', get: (s) => s.burrowS, min: 6, usual: 25, text: (v) => `Pod zemí odpracoval ${v} s, trasa D bude dřív` },
  { id: 'statue', icon: '🗿', name: 'Pomník v parku', get: (s) => s.stillS, min: 20, usual: 50, text: (v) => `${v} s se ani nehnul, holubi si zvykli` },
  { id: 'crouch', icon: '🍄', name: 'Houbař', get: (s) => s.crouchS, min: 25, usual: 100, text: (v) => `V podřepu byl ${v} s, košík pořád prázdný` },
  { id: 'runner', icon: '👟', name: 'Pochod Praha–Prčice', get: (s) => s.walkM, min: 1200, usual: 4000, text: (v) => `Ušel ${km(v)} po svých` },
  { id: 'snack', icon: '🌭', name: 'Štamgast u okýnka', get: (s) => s.snacks, min: 1, usual: 4, text: (v) => `Svačil ${times(v)}, hořčici chtěl zvlášť` },
  { id: 'crates', icon: '🎁', name: 'Ježíšek přišel dřív', get: (s) => s.crates, min: 2, usual: 5, text: (v) => `Rozbalil ${count(v, 'bednu', 'bedny', 'beden')} a papír neuklidil` },
  { id: 'fever', icon: '🧯', name: 'Horká hlava', get: (s) => s.burns, min: 2, usual: 5, text: (v) => `Hořel ${times(v)}, hasiči už ho znají jménem` },
  { id: 'fate', icon: '🌩️', name: 'Smolař na baterky', get: (s) => s.eventDeaths, min: 1, usual: 2, text: (v) => `Příroda ho dostala ${times(v)}, soupeř nebyl potřeba` },
  { id: 'chat', icon: '💬', name: 'Moderátor přenosu', get: (s) => s.chats, min: 4, usual: 12, text: (v) => `${count(v, 'zpráva', 'zprávy', 'zpráv')} do chatu, hra až na druhém místě` },
  { id: 'survivor', icon: '🐢', name: 'Trvanlivé zboží', get: (s) => s.lifeS, min: 70, usual: 200, text: (v) => `Vydržel naživu ${v} s v kuse` },
];
/** For those who did nothing the others did not do better: something nice for everybody, in this order. */
export const CONSOLATION = [
  { id: 'moral', icon: '📣', name: 'Morální podpora', text: () => 'Bez něj by to nebylo ono' },
  { id: 'nature', icon: '🌼', name: 'Milovník přírody', text: () => 'Přišel hlavně na čerstvý vzduch' },
  { id: 'secret', icon: '🕶️', name: 'Tajný agent', text: () => 'Co přesně dělal, zůstává utajeno' },
  { id: 'tourist', icon: '📷', name: 'Turista s mapou', text: () => 'Viděl všechny památky, soupeře míň' },
  { id: 'peace', icon: '🕊️', name: 'Nobelova cena míru', text: () => 'Nikomu výrazně neublížil' },
  { id: 'training', icon: '🥤', name: 'Držitel občerstvení', text: () => 'Hlídal brambůrky a uhlídal je' },
  { id: 'future', icon: '🌱', name: 'Příslib do budoucna', text: () => 'Příště to bude úplně jiné kafe' },
  { id: 'luck', icon: '🍀', name: 'Čestný host revíru', text: () => 'Dostane razítko do průkazu' },
];
const BY_ID = new Map([...AWARDS, ...CONSOLATION].map((a) => [a.id, a]));
export const MAX_CARDS = 8;

/**
 * stats = {id: numbers}, order = ids from the best player to the worst. Everybody gets one award; free places on the screen go to the
 * strongest second ones, at most two per player and each award once. Returns [{id, award, value, second}] in `order`, the second ones behind.
 */
export function chooseAwards(stats, order, max = MAX_CARDS) {
  const ids = order.filter((id) => stats[id]), pairs = [];
  for (const [n, a] of AWARDS.entries()) {
    const list = ids.map((id) => ({ id, n, a, value: a.get(stats[id]) })).filter((x) => x.value >= a.min).sort((x, y) => y.value - x.value || ids.indexOf(x.id) - ids.indexOf(y.id));
    list.forEach((x, rank) => pairs.push({ ...x, rank, score: Math.min(2.5, x.value / a.usual) / (rank + 1) }));
  }
  pairs.sort((x, y) => y.score - x.score || x.n - y.n || ids.indexOf(x.id) - ids.indexOf(y.id));
  const used = new Set(), has = new Map(ids.map((id) => [id, 0])), first = [], second = [];
  const give = (x, to) => { used.add(x.a.id); has.set(x.id, has.get(x.id) + 1); to.push({ id: x.id, award: x.a.id, value: Math.round(x.value), second: to === second }); };
  // The one who did the most of something comes first; who leads in nothing gets what he was second or third in.
  for (const best of [true, false]) for (const x of pairs) if ((x.rank === 0) === best && !used.has(x.a.id) && !has.get(x.id)) give(x, first);
  let spare = 0;
  for (const id of ids) if (!has.get(id)) { const a = CONSOLATION[spare++ % CONSOLATION.length]; has.set(id, 1); first.push({ id, award: a.id, value: 0, second: false }); }
  for (const x of pairs) if (first.length + second.length < max && x.rank === 0 && !used.has(x.a.id) && has.get(x.id) === 1) give(x, second);
  return [...first.sort((x, y) => ids.indexOf(x.id) - ids.indexOf(y.id)), ...second];
}
/** {icon, name, text} of an entry of chooseAwards. */
export function awardText({ award, value, id }, stats) {
  const a = BY_ID.get(award);
  return { icon: a.icon, name: a.name, text: a.text(value, stats[id]) };
}
