// Czech texts and small formatting helpers shared by the screens.
import { ANIMALS, weaponDef } from '../../shared/defs.js';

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
  lever: 'Cvak, bum, cvak. A klobouk do čela.',
  tommy: 'Nabídka, která se neodmítá.',
  musket: 'Rok 1620 volá. Chce zpátky tu kouli.',
  flamer: 'Kachna rovnou upečená.',
  harpoon: 'Na velrybu malá, na medvěda akorát.',
  netgun: 'Chyť si ho, dokud je teplý.',
};

export const UPGRADE_ICONS = { dmg: '💥', acc: '🎯', reload: '🧈', vest: '🦺', engine: '🏎️', armor: '🛡️', rails: '🚧', gun: '🔫', nitro: '🚀', spikes: '🦔' };

export const SEAT_NAMES = ['Řidič', 'Spolujezdec', 'Korba vlevo', 'Korba vpravo'];

export const CONTROLS = {
  common: [
    ['WASD', 'pohyb'], ['Myš', 'rozhlížení'], ['Mezerník', 'skok / kachna: let'], ['Shift', 'sprint'],
    ['C', 'přikrčení, v běhu skluz'], ['F', 'použít, nasednout, sebrat, oživit'], ['G', 'hodit úlovek nebo vidle'],
    ['T', 'kvák, v autě klakson'], ['M', 'mapa'], ['Tab', 'tabulka'], ['Enter', 'chat'], ['Esc', 'menu a nastavení'], ['F11', 'celá obrazovka'],
  ],
  hunter: [
    ['LMB', 'střelba (levé tlačítko)'], ['RMB', 'míření (pravé tlačítko)'], ['R', 'přebít'], ['1–4', 'zbraně, i kolečkem'], ['5–6', 'výbušniny'],
    ['B', 'obchod'], ['Q / E', 'náklon'], ['V', 'kopanec'],
    ['X', 'řidič: pohled zvenku'], ['Shift', 'řidič: nitro (koupené)'], ['Mezerník', 'řidič: ruční brzda'],
  ],
  animal: [
    ['LMB', 'útok (levé tlačítko)'], ['RMB', 'schopnost (pravé tlačítko)'], ['E', 'speciální schopnost'], ['N', 'vybrat zvíře'],
    ['B', 'Černý trh'], ['1–3', 'drápy / koupené zbraně'], ['R', 'kryt pánví, přebít'],
  ],
};

/** Shown at the start of the first round of each half. */
export const GOALS = {
  hunter: ['B: nakup zbraně', 'F: nasedni do auta a najdi zvěř', 'F: seber úlovek, G: hoď ho na korbu', 'Odvez ho do kruhu VÝKUP: body a peníze', 'Kámoš leží? Drž u něj F', 'M: mapa, zvěř je ve žlutém kruhu'],
  animal: ['N: vyber si zvíře, B: nakup na Černém trhu', '1–3: přepínej drápy a zbraně', 'LMB: útok, RMB: schopnost, E: speciální', 'Číhej na lovce: tým má body a ty peníze', 'Vlk, divočák a medvěd: F krade z korby', 'F u nory: rychle pryč, nory jsou na mapě (M)'],
};

/** Compact lobby how-to-play cards for both roles. */
export const HOW_TO_PLAY = {
  hunter: {
    title: 'Lovec',
    icon: '🎯',
    lead: '1 život na kolo · peníze a zbraně vydrží celý poločas.',
    steps: [
      'V přípravě nakup u obchodu (B) zbraně, výbušniny i tuning auta.',
      'Nasedni do Kachnomobilu (F), lov zvěř a házej úlovky na korbu (G).',
      'Dovez úlovky do kruhu VÝKUP — přinesou body týmu i peníze všem.',
      'Když parťák padne, doběhni k němu a drž F, než vykrvácí.',
    ],
  },
  animal: {
    title: 'Zvěř',
    icon: '🐾',
    lead: 'Víc životů na kolo · zbraně z Černého trhu přežijí smrt.',
    steps: [
      'Vyber si druh (N) a nakup na Černém trhu (B) pánev, sekeru či motorovku.',
      'Zabíjej lovce: tým za ně dostane body a ty peníze. Zbraně přepínáš 1–3.',
      'S pánví drž R pro kryt zepředu, baseballka odrazí i letící dynamit.',
      'Vlk, divočák a medvěd mohou krást úlovky z korby (F) a sežrat je pro život navíc.',
    ],
  },
};

/** Playful Czech tips rotated on the loading screen. */
export const LOADING_TIPS = [
  'Babiččina pánev při držení R blokuje 75 % poškození zepředu — a nádherně cinká.',
  'Baseballka umí odpálit nejen lovce, ale i letící dynamit zpátky na odesílatele.',
  'Motorovka má omezenou nádrž, ale benzín se dolévá sám, když zrovna neřežeš.',
  'Vlk při vytí (E) ukáže všem zvířatům lovce i přes zdi a blízké zrychlí.',
  'Králík pod zemí (E) je v bezpečí před kulkami — ale miny na něj pořád reagují.',
  'Když se Kachnomobil zasekne, řidič může po 3 sekundách podržet R a vyprostit ho.',
  'Vlk, divočák a medvěd mohou krást úlovky z korby (F) a za 5 s je sežrat pro život navíc.',
  'Lovci mají jen jeden život za kolo — vždycky se vyplatí zvednout ležícího parťáka (F).',
  'Zbraně nakoupené na Černém trhu zvěři vydrží celý poločas, i když tě uloví.',
  'Divočák při beranění (RMB) a medvěd při zemětřasu (E) dokážou převrátit i Kachnomobil.',
  'Prodej nepotřebnou zbraň v obchodě za 50 % ceny, nebo klávesou Q vyber, kterou nahradit.',
  'Tlačítko T spustí kvákání nebo klakson. Taktický přínos nula, morálka +100 %.',
];

const KILL_CAUSES = {
  kick: 'kopanec', runover: 'kola od auta', poop: 'bombička', truck: 'Kachnomobil', burn: 'oheň',
  fall: 'gravitace', dive: ANIMALS.duck.special.name, quake: ANIMALS.bear.special.name,
  pounce: ANIMALS.wolf.ability.name, charge: ANIMALS.boar.ability.name,
};

/** Readable name of whatever caused a kill (weapon id, animal weapon id, species id or special cause). */
export function causeName(id) {
  if (!id) return '';
  if (weaponDef(id)) return weaponDef(id).name;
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
