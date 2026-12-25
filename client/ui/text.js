// Czech texts and small formatting helpers shared by the screens.
import { ANIMALS, ANIMAL_WEAPONS, WEAPONS } from '../../shared/defs.js';

export const TEAM_NAMES = { A: 'Oranžoví', B: 'Modří' };

export const CATEGORY_NAMES = {
  pistole: 'Pistole',
  samopaly: 'Samopaly',
  brokovnice: 'Brokovnice',
  'pušky': 'Pušky',
  'odstřelovačky': 'Odstřelovačky',
  'těžké': 'Těžké',
  'speciální': 'Speciální',
  'výbušniny': 'Výbušniny',
};

export const WEAPON_BLURBS = {
  pistol: 'Základní kvér. Lepší než mávat rukama.',
  deagle: 'Kopne skoro stejně jako ta kachna.',
  revolver: 'Šest ran a jeden klobouk navíc.',
  autopistol: 'Klove rychle, ale moc netrefí.',
  smg: 'Kropí jak zahradní hadice.',
  uzi: 'Drobek, co umí pořádně namlátit.',
  double: 'Dvě rány. Zpětný ráz tě odnese domů.',
  pump: 'Cvak-cvak. Divočák to zná.',
  autoshot: 'Nasekáno nadrobno a bez čekání.',
  ak: 'Spolehlivá jak strejda po třetím panáku.',
  m4: 'Tichá, přesná, trochu nóbl.',
  burst: 'Kvá, kvá, kvá. A dost.',
  hunting: 'Poctivá flinta po dědovi z hájovny.',
  awp: 'Jedna rána, jeden guláš.',
  dmr: 'Dívá se daleko, ale mžourá.',
  minigun: 'Než se roztočí, stihneš se pomodlit.',
  ducknade: 'Střílí kachny. Výbušné. Neptej se.',
  lmg: 'Sto nábojů a žádná lítost.',
  crossbow: 'Pssst. Šipka ani necinkne.',
  railgun: 'Projde třema zvířatama a jedním plotem.',
  dynamite: 'Hoď a zdrhej. Hlavně zdrhej.',
  egg: 'Velikonoce přišly dřív.',
  mine: 'Šlápne do toho jen zvěř. Většinou.',
  c4: 'Polož, odejdi, pravým tlačítkem popřej.',
};

export const UPGRADE_ICONS = { dmg: '💥', acc: '🎯', reload: '🧈', vest: '🦺', engine: '🏎️', armor: '🛡️', rails: '🚧' };

export const SEAT_NAMES = ['Řidič', 'Spolujezdec', 'Korba vlevo', 'Korba vpravo'];

export const CONTROLS = {
  common: [
    ['WASD', 'pohyb'], ['Myš', 'rozhlížení'], ['Mezerník', 'skok / vzlet'], ['Shift', 'sprint'],
    ['C', 'skluz / přikrčení'], ['V', 'kopanec'], ['F', 'použít, nasednout, oživit'],
    ['T', 'kvák / klakson'], ['Tab', 'tabulka'], ['Enter', 'chat'], ['Esc', 'menu'],
  ],
  hunter: [
    ['LMB', 'střelba'], ['RMB', 'míření'], ['R', 'přebít'], ['1–4', 'zbraně'], ['5–6', 'výbušniny'], ['kolečko', 'další zbraň'], ['Q / E', 'náklon'],
    ['B', 'obchod'], ['G', 'hodit úlovek'], ['X', 'auto: pohled zvenku'],
  ],
  animal: [
    ['LMB', 'útok / zbraň'], ['RMB', 'schopnost'], ['E', 'speciální schopnost'],
    ['1–3', 'vlastní / zbraně'], ['B', 'Černý trh'], ['R', 'kryt pánví / nabít'], ['N', 'vybrat zvíře'],
  ],
};

/** Shown at the start of the first round of each half. */
export const GOALS = {
  hunter: ['B: nakup zbraně', 'F: nasedni do auta a najdi zvěř', 'F: seber úlovek, G: hoď ho na korbu', 'Odvez ho do kruhu VÝKUP: body a peníze', 'Kámoš leží? Drž u něj F'],
  animal: ['N: vyber si zvíře, B: Černý trh', '1–3: přepínej drápy a nakoupené zbraně', 'LMB: útok, RMB: schopnost, E: speciální', 'Zabíjej lovce, máš víc životů', 'Vlk, divočák a medvěd: F krade z korby'],
};

const KILL_CAUSES = {
  kick: 'kopanec', runover: 'kola od auta', poop: 'bombička', truck: 'Kachnomobil',
  fall: 'gravitace', dive: ANIMALS.duck.special.name, quake: ANIMALS.bear.special.name,
  pounce: ANIMALS.wolf.ability.name, charge: ANIMALS.boar.ability.name,
};

/** Readable name of whatever caused a kill (weapon id, animal weapon id, species id or special cause). */
export function causeName(id) {
  if (!id) return '';
  if (WEAPONS[id]) return WEAPONS[id].name;
  if (ANIMAL_WEAPONS[id]) return ANIMAL_WEAPONS[id].name;
  if (ANIMALS[id]) return ANIMALS[id].atk.name;
  return KILL_CAUSES[id] ?? id;
}

/** Czech callouts for multi-kill streaks. */
export function streakCallout(count) {
  if (count === 2) return ['DVOJZÁŘEZ!', 'Dva kousky po sobě'];
  if (count === 3) return ['TROJZÁŘEZ!', 'Tři v řadě · Jedeš jak pila'];
  if (count === 4) return ['ČTYŘKA!', 'Nezastavitelný lovec'];
  if (count === 5) return ['MASAKR!', 'Král revíru · 5 v řadě'];
  if (count >= 6) return [`LEGENDÁRNÍ SÉRIE!`, `${count} zabití bez jediné smrti`];
  return null;
}

/** Czech plural: plural(2, 'život', 'životy', 'životů'). */
export function plural(n, one, few, many) {
  if (n === 1) return one;
  return n >= 2 && n <= 4 ? few : many;
}

export const money = (n) => `${Math.round(n)} $`;

export function clock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
