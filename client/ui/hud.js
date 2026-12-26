// The in-game overlay. update() runs every frame and only writes to the DOM when a value changes.
import { ANIMALS, ANIMAL_LOADOUT, ANIMAL_WEAPONS, F, HUNTER, LOADOUT, TEAM_COLORS, TEAM_MODE, TRUCK, WEAPONS } from '../../shared/defs.js';
import { el, setText, setShown, setClass, setTransform, setVar, replay } from './dom.js';
import { weaponSvg } from './weapons.js';
import { GOALS, TEAM_NAMES, SEAT_NAMES, causeName, clock, money, plural } from './text.js';

const COMPASS_ICONS = { shop: '🏪', truck: '🛻', mate: '▲', down: '✚', hunter: '🎯', zone: '◎', burrow: '●', bounty: '★', drop: '📦', gold: '🦆' };
const GOALS_TIME = 25; // seconds of the first hunt with the quick-start checklist
const COMPASS_RANGE = Math.PI / 2; // bearing shown at the ends of the strip
const LABEL_WIDTH = 3.4; // rem
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const scaleX = (node, fraction) => setTransform(node, `scaleX(${Math.round(clamp01(fraction) * 200) / 200})`);
const otherTeam = (team) => (team === 'A' ? 'B' : 'A');

function createScoreBox(team) {
  const score = el('div', 'score');
  const role = el('div', 'score-role');
  const node = el('div', `score-box score-${team}`, el('div', 'score-team', TEAM_NAMES[team]), score, role);
  node.style.setProperty('--team', TEAM_COLORS[team]);
  return { node, score, role };
}

const createBar = (cls) => {
  const fill = el('i');
  return { node: el('div', `bar ${cls}`, fill), fill };
};

/** One line per hunter slot: weapon silhouette, name, count for explosives, and key badge. */
function createSlots() {
  const rows = Array.from({ length: LOADOUT.size }, (_, i) => {
    const icon = el('span', 'slot-icon');
    const name = el('span', 'slot-name');
    const count = el('b', 'slot-count');
    return {
      node: el('li', i === LOADOUT.guns ? 'slot-first-explosive' : null, icon, name, count, el('kbd', null, String(i + 1))),
      icon, name, count, id: null,
    };
  });
  return {
    node: el('ol', 'slots', ...rows.map((r) => r.node)),
    update(slots, selected, left) {
      rows.forEach((row, i) => {
        const id = slots[i] ?? null;
        const shots = id && left ? left(id) : 0;
        if (row.id !== id) {
          row.id = id;
          const svgIcon = id ? weaponSvg(id, 'slot-svg') : null;
          row.icon.replaceChildren(...(svgIcon ? [svgIcon] : []));
        }
        setText(row.name, id ? WEAPONS[id].name : i < LOADOUT.guns ? 'volno' : 'volno · výbušnina');
        setText(row.count, id && i >= LOADOUT.guns ? `×${shots}` : '');
        setClass(row.node, 'free', !id);
        setClass(row.node, 'spent', !!id && shots === 0);
        setClass(row.node, 'selected', !!id && id === selected);
      });
    },
  };
}

/** 3-slot strip for animals: slot 1 natural, slots 2-3 carried weapons from Černý trh. */
function createAnimalSlots() {
  const count = 1 + ANIMAL_LOADOUT.carried;
  const rows = Array.from({ length: count }, (_, i) => {
    const icon = el('span', 'slot-icon');
    const name = el('span', 'slot-name');
    return {
      node: el('li', i === 0 ? 'slot-natural' : null, icon, name, el('kbd', null, String(i + 1))),
      icon, name, id: null,
    };
  });
  return {
    node: el('ol', 'slots animal-slots', ...rows.map((r) => r.node)),
    update(list, selectedId, species) {
      rows.forEach((row, i) => {
        const id = list[i] ?? null;
        if (row.id !== id) {
          row.id = id;
          const svgIcon = id ? weaponSvg(id, 'slot-svg') : null;
          row.icon.replaceChildren(...(svgIcon ? [svgIcon] : []));
        }
        const label = i === 0
          ? (ANIMALS[species]?.atk.name ?? ANIMAL_WEAPONS.natural.name)
          : (id ? (ANIMAL_WEAPONS[id]?.name ?? id) : 'volno');
        setText(row.name, label);
        setClass(row.node, 'free', !id && i > 0);
        setClass(row.node, 'selected', !!id && id === selectedId);
      });
    },
  };
}

/** Ability tile with conic cooldown sweep, ready flash and countdown digits. */
function createAbility(key) {
  const sweep = el('i', 'ability-sweep');
  const name = el('span', 'ability-name');
  const left = el('b', 'ability-left');
  return {
    node: el('div', 'ability', sweep, el('kbd', null, key), name, left),
    sweep, name, left, wasReady: true,
  };
}

function resolveAnimalArms(arms, me) {
  const raw = Array.isArray(arms?.list) ? arms.list : (Array.isArray(me?.arms) ? me.arms : []);
  const slots = raw[0] === 'natural'
    ? ['natural', raw[1] ?? null, raw[2] ?? null]
    : ['natural', raw[0] ?? null, raw[1] ?? null];
  let selectedId = 'natural';
  if (typeof arms?.selected === 'number') selectedId = slots[arms.selected] ?? 'natural';
  else if (typeof arms?.selected === 'string' && ANIMAL_WEAPONS[arms.selected]) selectedId = arms.selected;
  return { slots, selectedId };
}

export function createHud(crosshair, { onStreak } = {}) {
  const scores = { A: createScoreBox('A'), B: createScoreBox('B') };
  const timer = el('div', 'timer');
  const roundInfo = el('div', 'round-info');
  const topbar = el('div', 'topbar', scores.A.node, el('div', 'clock', timer, roundInfo), scores.B.node);

  // Round event pill (R.event = { id, name, desc } | null)
  const eventName = el('b', 'event-name');
  const eventDesc = el('span', 'event-desc');
  const roundEvent = el('div', 'round-event', el('span', 'event-badge', 'UDÁLOST'), eventName, eventDesc);
  roundEvent.hidden = true;
  let lastEventId = null;

  // Clear single-line objective strip
  const objective = el('div', 'objective');
  objective.hidden = true;

  const marks = new Map();
  const compass = el('div', 'compass');

  const net = el('div', 'net');

  // Name of the district the player has just entered
  const place = el('div', 'place');
  place.hidden = true;
  let placeTimer = 0;
  function showPlace(name, hunted) {
    place.replaceChildren(name, el('small', null, hunted ? 'loviště' : ''));
    replay(place, 'show');
    setShown(place, true);
    clearTimeout(placeTimer);
    placeTimer = setTimeout(() => setShown(place, false), 3200);
  }

  // Low-HP peripheral red vignette (keeps screen centre completely clear)
  const lowHpVignette = el('div', 'low-hp-vignette');
  lowHpVignette.hidden = true;

  // Vitals + bounty badge + trailing animated HP bar
  const bountyBadge = el('div', 'bounty-badge');
  bountyBadge.hidden = true;
  const roleName = el('div', 'role-name');
  const lives = el('div', 'lives');
  const hpText = el('div', 'hp-value');
  const hpWarn = el('span', 'hp-warn', 'KRITICKÉ');
  const hpTrail = el('i', 'hp-trail');
  const hpFill = el('i', 'hp-fill');
  const hpBarNode = el('div', 'bar hp-bar', hpTrail, hpFill);
  const vitals = el('div', 'vitals',
    bountyBadge,
    el('div', 'role-row', roleName, lives),
    el('div', 'hp-row', hpText, el('div', 'hp-stack', hpBarNode, hpWarn)),
  );
  let lastHp = null;

  // Hunter armoury: slots with SVGs + weapon silhouette + animated ammo + low-ammo warning
  const moneyText = el('div', 'money');
  const weaponArt = el('div', 'weapon-art');
  const weaponName = el('div', 'weapon-name');
  const ammo = el('span', 'ammo-now');
  const reserve = el('span', 'ammo-reserve');
  const ammoRow = el('div', 'ammo-row', ammo, reserve);
  const ammoBar = createBar('ammo-bar');
  const ammoWarn = el('div', 'ammo-warn');
  const reloading = el('div', 'reloading', 'Přebíjím…');
  const arsenal = el('div', 'arsenal',
    moneyText,
    el('div', 'weapon-head', weaponArt, weaponName),
    ammoRow,
    ammoBar.node,
    ammoWarn,
    reloading,
  );
  let lastWeaponArtId = '';
  let lastAmmo = null;
  let lastAmmoWeapon = '';

  const slots = createSlots();
  const armoury = el('div', 'armoury', slots.node, arsenal);

  // Animal HUD: money, 3-slot strip, chainsaw fuel, ranged ammo, pan block state, cooldown-sweep abilities
  const animalMoney = el('div', 'animal-money');
  const animalSlots = createAnimalSlots();

  const fuelFill = el('i');
  const fuelLabel = el('span', 'fuel-label');
  const fuelBox = el('div', 'animal-meter fuel-meter',
    el('div', 'meter-head', el('span', null, '⛽ Benzín'), fuelLabel),
    el('div', 'bar fuel-bar', fuelFill),
  );
  fuelBox.hidden = true;

  const armAmmoNow = el('span', 'arm-ammo-now');
  const armAmmoMax = el('span', 'arm-ammo-max');
  const armAmmoWarn = el('span', 'arm-ammo-warn');
  const armAmmoBar = createBar('arm-ammo-bar');
  const armAmmoBox = el('div', 'animal-meter arm-ammo-meter',
    el('div', 'meter-head', el('div', 'arm-ammo-nums', armAmmoNow, armAmmoMax), armAmmoWarn),
    armAmmoBar.node,
  );
  armAmmoBox.hidden = true;

  const blockState = el('div', 'block-badge');
  blockState.hidden = true;

  const abilities = { atk: createAbility('LMB'), ability: createAbility('RMB'), special: createAbility('E') };
  const abilityRow = el('div', 'abilities', ...Object.values(abilities).map((a) => a.node));

  const animalHud = el('div', 'animal-hud',
    animalMoney,
    animalSlots.node,
    fuelBox,
    armAmmoBox,
    blockState,
    abilityRow,
  );

  const statusText = el('span');
  const statusBar = createBar('status-bar');
  const status = el('div', 'status', statusText, statusBar.node);

  const stamina = createBar('stamina-bar');
  const staminaBox = el('div', 'stamina', el('span', null, 'Křídla'), stamina.node);

  const seat = el('div', 'truck-seat');
  const speed = el('div', 'truck-speed');
  const truckHp = createBar('truck-bar');
  const flipped = el('div', 'truck-flipped', 'PŘEVRÁCENÝ! Vystup a drž F.');
  const truckPanel = el('div', 'truck-panel', el('div', 'truck-head', el('span', null, TRUCK.name), seat, speed), truckHp.node, flipped);

  const carry = el('div', 'carry');

  // Downed state box (pushed below centre)
  const stateTitle = el('div', 'state-title');
  const stateSub = el('div', 'state-sub');
  const bleed = createBar('bleed-bar');
  const stateBox = el('div', 'state-box', stateTitle, stateSub, bleed.node);

  // Spectator bar (bottom-center when dead / spectating)
  const specTag = el('span', 'spec-tag');
  const specName = el('strong', 'spec-name');
  const specHpFill = el('i');
  const specHpText = el('span', 'spec-hp-text');
  const specHpBox = el('div', 'spec-hp', el('div', 'bar spec-hp-bar', specHpFill), specHpText);
  const specSub = el('div', 'spec-sub');
  const specHint = el('div', 'spec-hint', el('kbd', null, 'LMB'), ' / ', el('kbd', null, 'RMB'), ' přepnout hráče');
  const spectatorBar = el('div', 'spectator-bar',
    el('div', 'spec-main', specTag, specName, specHpBox),
    el('div', 'spec-foot', specSub, specHint),
  );
  spectatorBar.hidden = true;

  // Killcam overlay (ui.killcam({name, weapon, hp} | null))
  const kcName = el('strong', 'killcam-name');
  const kcWeaponArt = el('span', 'killcam-art');
  const kcWeaponName = el('span', 'killcam-weapon');
  const kcHpFill = el('i');
  const kcHpText = el('span', 'killcam-hp-text');
  const killcamNode = el('div', 'killcam',
    el('div', 'killcam-bar-top'),
    el('div', 'killcam-card',
      el('div', 'killcam-label', 'ZABIL TĚ'),
      kcName,
      el('div', 'killcam-by', kcWeaponArt, kcWeaponName),
      el('div', 'killcam-hp', el('div', 'bar killcam-hp-bar', kcHpFill), kcHpText),
    ),
    el('div', 'killcam-bar-bottom'),
  );
  killcamNode.hidden = true;

  const goalLists = Object.entries(GOALS).map(([role, lines]) => [role, el('ol', null, ...lines.map((line) => el('li', null, line)))]);
  const goals = el('div', 'goals', el('b', null, 'Co dělat'), ...goalLists.map(([, list]) => list));
  let huntSince = null;
  function updateGoals(R, me, now) {
    if (R.phase !== 'live') huntSince = null; else huntSince ??= now;
    const shown = R.round === 1 && (R.phase === 'prep' || R.phase === 'live' && now - huntSince < GOALS_TIME * 1000);
    setShown(goals, shown);
    if (shown) for (const [role, list] of goalLists) setShown(list, role === me.role);
  }

  const node = el('div', 'hud',
    lowHpVignette, crosshair.node, topbar, roundEvent, objective, compass, place, net, goals,
    vitals, armoury, animalHud, status, staminaBox, truckPanel, carry, stateBox, spectatorBar, killcamNode,
  );

  // Track alive streak when server does not emit explicit streak events
  let streakRound = '';
  let lastKills = null;
  let aliveStreak = 0;
  let lastServerStreak = 0;

  function checkStreak(R, me) {
    const rk = `${R.half}:${R.round}`;
    if (rk !== streakRound) {
      streakRound = rk;
      aliveStreak = 0;
      lastServerStreak = 0;
      lastKills = me.kills ?? 0;
      return;
    }
    if (me.st !== 'alive') {
      aliveStreak = 0;
      lastServerStreak = 0;
      lastKills = me.kills ?? 0;
      return;
    }
    if (typeof me.streak === 'number') {
      if (me.streak > lastServerStreak && me.streak >= 2) onStreak?.(me.streak);
      lastServerStreak = me.streak;
      lastKills = me.kills ?? 0;
      return;
    }
    const kills = me.kills ?? 0;
    if (lastKills !== null && kills > lastKills) {
      aliveStreak += kills - lastKills;
      if (aliveStreak >= 2) onStreak?.(aliveStreak);
    }
    lastKills = kills;
  }

  function updateTop(R, me, now) {
    for (const team of ['A', 'B']) {
      const box = scores[team];
      setText(box.score, R.score?.[team] ?? 0);
      setText(box.role, R.hunters === team ? '🎯 LOVÍ' : '🐾 ZVĚŘ');
      setClass(box.node, 'mine', me.team === team);
    }
    const left = (R.endsAt - now) / 1000;
    setText(timer, clock(left));
    setClass(timer, 'urgent', R.phase === 'live' && left <= 10);
    const phase = { prep: 'Příprava', roundEnd: 'Konec kola', halftime: 'Přestávka', matchEnd: 'Konec zápasu' }[R.phase];
    setText(roundInfo, phase ?? `Kolo ${R.round} · ${R.half}. poločas`);

    // Round event (R.event = { id, name, desc } | null)
    const ev = R.event && R.event.name ? R.event : null;
    setShown(roundEvent, !!ev && R.phase !== 'matchEnd');
    if (ev) {
      setText(eventName, ev.name);
      setText(eventDesc, ev.desc ?? '');
      const evKey = ev.id ?? ev.name;
      if (evKey !== lastEventId) {
        lastEventId = evKey;
        replay(roundEvent, 'show');
      }
    } else {
      lastEventId = null;
    }
  }

  function updateObjective(R, me, truck, marketOpen) {
    if (R.phase === 'roundEnd' || R.phase === 'halftime' || R.phase === 'matchEnd' || me.st !== 'alive') {
      setShown(objective, false);
      return;
    }
    let text = '';
    let urgent = false;
    const isHunter = me.role === 'hunter';
    if (R.phase === 'prep') {
      text = isHunter
        ? 'Příprava: Nakup výbavu (B) a nasedni do Kachnomobilu (F)'
        : 'Příprava: Vyber zvíře (N), mrkni na Černý trh (B) a schovej se';
    } else if (R.phase === 'live') {
      if (isHunter) {
        const downMate = R.players?.find((p) => p.id !== me.id && p.team === me.team && p.st === 'down');
        if (downMate) {
          text = `Spoluhráč ${downMate.name} leží! Doběhni k němu a drž F`;
          urgent = true;
        } else if (me.carry != null) {
          text = 'Odnes úlovek do kruhu VÝKUP nebo ho hoď na korbu (G)';
        } else if (truck?.flipped) {
          text = 'Kachnomobil je na střeše — běž k němu a drž F';
          urgent = true;
        } else {
          text = 'Ulovi zvěř a dovez úlovky do VÝKUPU · máš jen 1 život';
        }
      } else {
        if (me.carry != null) {
          text = 'Neseš úlovek — vydrž a sežer ho pro život navíc!';
        } else {
          text = `${ANIMALS[me.species]?.carry ? 'Zabij lovce nebo jim ukradni úlovek z korby (F)' : 'Zabij lovce. Oni mají jeden život, ty jich máš víc'}${marketOpen ? ' · B = Černý trh' : ''}`;
        }
      }
    }
    setShown(objective, !!text);
    if (text) {
      setText(objective, text);
      setClass(objective, 'urgent', urgent);
    }
  }

  function updateCompass(items) {
    const seen = new Set(), labelled = [];
    for (const item of items) {
      const key = `${item.kind}:${item.name ?? ''}`;
      seen.add(key);
      let mark = marks.get(key);
      if (!mark) {
        const dist = el('small');
        const label = item.name ? el('span') : null;
        if (label) label.textContent = item.name;
        const root = el('div', `mark mark-${item.kind}`,
          el('b', null, COMPASS_ICONS[item.kind] ?? '•'),
          label,
          dist);
        compass.append(root);
        mark = { root, dist };
        marks.set(key, mark);
      }
      // Normalise to -PI..PI, then pin marks behind the player to the ends of the strip.
      const angle = Math.atan2(Math.sin(item.angle), Math.cos(item.angle));
      const x = Math.round(Math.max(-1, Math.min(1, angle / COMPASS_RANGE)) * 190) / 10;
      setTransform(mark.root, `translateX(${x}rem) translateX(-50%)`);
      setClass(mark.root, 'edge', Math.abs(angle) > COMPASS_RANGE);
      const bare = labelled.some((other) => Math.abs(other - x) < LABEL_WIDTH);
      setClass(mark.root, 'bare', bare);
      if (!bare) labelled.push(x);
      setText(mark.dist, item.kind === 'zone' && item.dist < 1 ? 'jsi uvnitř' : `${Math.round(item.dist)} m`);
    }
    for (const [key, mark] of marks) {
      if (!seen.has(key)) {
        mark.root.remove();
        marks.delete(key);
      }
    }
  }

  function updateState(me, R, now, spectatingInfo) {
    const seconds = (until) => Math.max(0, Math.ceil((until - now) / 1000));
    const matchOver = R.phase === 'matchEnd';

    // Downed hunter: clear bleed-out bar below centre
    const isDown = me.st === 'down' && !matchOver;
    setShown(stateBox, isDown);
    if (isDown) {
      setText(stateTitle, 'Ležíš na zemi!');
      setText(stateSub, `Vykrvácíš za ${seconds(me.downUntil)} s. Ať tě někdo oživí (F).`);
      setShown(bleed.node, true);
      scaleX(bleed.fill, (me.downUntil - now) / 1000 / HUNTER.bleedTime);
    }

    // Dead or spectating: compact spectator bar at the bottom (keeps centre clear)
    const isSpec = (me.st === 'dead' || me.st === 'spectate') && !matchOver && killcamNode.hidden;
    setShown(spectatorBar, isSpec);
    if (isSpec) {
      let target = null;
      if (spectatingInfo && typeof spectatingInfo === 'object') target = spectatingInfo;
      else if (spectatingInfo != null) target = R.players?.find((p) => p.id === spectatingInfo) ?? null;

      if (target) {
        const tAnimal = target.role === 'animal' ? ANIMALS[target.species] : null;
        setText(specTag, tAnimal ? `${tAnimal.icon} SLEDUJEŠ` : '🎯 SLEDUJEŠ');
        setText(specName, target.name ?? '');
        const max = target.maxHp ?? (tAnimal?.hp ?? HUNTER.hp);
        const cur = Math.max(0, Math.ceil(target.hp ?? max));
        setShown(specHpBox, true);
        scaleX(specHpFill, cur / max);
        setText(specHpText, `${cur} HP`);
      } else {
        setText(specTag, 'SLEDUJEŠ');
        setText(specName, me.st === 'spectate' ? 'Volný pohled' : (me.role === 'animal' ? 'Čekáš na návrat' : 'Spoluhráči'));
        setShown(specHpBox, false);
      }

      let sub = '';
      if (me.st === 'dead' && me.respawnAt > now && R.phase === 'live') {
        sub = `Oživneš za ${seconds(me.respawnAt)} s · N = zvíře · B = Černý trh`;
      } else if (me.st === 'dead') {
        sub = me.role !== 'animal'
          ? 'Ulovili tě — vrátíš se v příštím kole'
          : me.lives > 0 ? 'Kolo skončilo' : 'Došly ti životy — vrátíš se v příštím kole';
      } else {
        sub = 'Do hry naskočíš v příštím kole';
      }
      setText(specSub, sub);
      const aliveMates = R.players?.some((p) => p.id !== me.id && p.team === me.team && p.st === 'alive');
      setShown(specHint, !!aliveMates);
    }
  }

  function updateAbility(box, label, cooldown, remaining) {
    setText(box.name, label);
    const left = Math.max(0, remaining || 0);
    const frac = cooldown > 0 ? clamp01(left / cooldown) : 0;
    const deg = Math.round(frac * 360);
    setVar(box.sweep, '--cd-deg', `${deg}deg`);
    setShown(box.sweep, deg > 0);
    setText(box.left, left > 0.95 ? Math.ceil(left) : left > 0.05 ? left.toFixed(1) : '');
    const ready = left <= 0;
    if (ready && !box.wasReady) replay(box.node, 'just-ready');
    box.wasReady = ready;
    setClass(box.node, 'ready', ready);
  }

  function killcam(info) {
    if (!info) {
      setShown(killcamNode, false);
      return;
    }
    setShown(spectatorBar, false);
    setText(kcName, info.name ?? 'Neznámý');
    const cause = causeName(info.weapon);
    const iconId = ANIMALS[info.weapon] ? 'natural' : info.weapon;
    const svgIcon = iconId ? weaponSvg(iconId, 'killcam-svg') : null;
    kcWeaponArt.replaceChildren(...(svgIcon ? [svgIcon] : []));
    setShown(kcWeaponArt, !!svgIcon);
    setText(kcWeaponName, cause || 'Neznámá zbraň');
    const hp = Math.max(0, Math.ceil(info.hp ?? 0));
    const maxHp = Math.max(hp || 1, info.maxHp ?? 100);
    scaleX(kcHpFill, hp / maxHp);
    setText(kcHpText, hp > 0 ? `Zbývá ${hp} HP` : 'Taky padl!');
    setClass(killcamNode, 'dead-killer', hp <= 0);
    setShown(killcamNode, true);
    replay(killcamNode, 'show');
  }

  let staminaFull = 1;

  function update(s) {
    const { me, R, now } = s;
    updateTop(R, me, now);
    updateGoals(R, me, now);
    checkStreak(R, me);

    const animal = me.role === 'animal' ? ANIMALS[me.species] : null;
    const alive = me.st === 'alive';
    if (alive && !killcamNode.hidden) setShown(killcamNode, false);

    // Bounty badge (P.bounty)
    const bountyAmt = typeof me.bounty === 'number' ? me.bounty : (me.bounty?.amount ?? 0);
    setShown(bountyBadge, alive && bountyAmt > 0);
    if (bountyAmt > 0) setText(bountyBadge, `★ HLEDANÝ · Odměna ${money(bountyAmt)}`);

    // Vitals + animated HP + low-HP warning
    setText(roleName, animal ? `${animal.icon} ${animal.name}` : '🎯 Lovec');
    const livesText = animal ? `${'❤'.repeat(Math.min(me.lives, 10))} ${me.lives} ${plural(me.lives, 'život', 'životy', 'životů')}` : '';
    setText(lives, livesText);

    const hp = Math.max(0, Math.ceil(s.hp ?? me.hp ?? 0));
    const maxHp = Math.max(1, s.maxHp ?? me.maxHp ?? (animal?.hp ?? HUNTER.hp));
    if (lastHp !== null && hp !== lastHp && alive) {
      replay(vitals, hp < lastHp ? 'hp-hurt' : 'hp-heal');
      replay(hpText, 'hp-bump');
    }
    lastHp = alive ? hp : null;

    setText(hpText, hp);
    const hpRatio = clamp01(hp / maxHp);
    scaleX(hpFill, hpRatio);
    scaleX(hpTrail, hpRatio);
    const lowHp = alive && hpRatio <= 0.3;
    const critHp = alive && hpRatio <= 0.16;
    setClass(vitals, 'low', lowHp);
    setClass(vitals, 'critical', critHp);
    setShown(hpWarn, lowHp);
    setShown(lowHpVignette, lowHp && R.phase !== 'matchEnd');
    setClass(lowHpVignette, 'critical', critHp);

    // Hunter armoury + animated ammo + low-ammo warning
    const weaponId = typeof s.weapon === 'string' ? s.weapon : s.weapon?.id;
    const weapon = animal ? null : (WEAPONS[weaponId] ?? s.weapon);
    setShown(armoury, !animal);
    setShown(slots.node, alive);
    if (s.slots) slots.update(s.slots, weaponId, s.left);
    setText(moneyText, money(me.money ?? 0));
    setShown(weaponName, !!weapon?.name);
    setShown(weaponArt, !!weapon?.name);
    setShown(ammoRow, !!weapon?.name);
    setShown(ammoBar.node, !!weapon?.name);

    if (weapon?.name) {
      if (lastWeaponArtId !== (weaponId ?? '')) {
        lastWeaponArtId = weaponId ?? '';
        const icon = weaponId ? weaponSvg(weaponId, 'arsenal-svg') : null;
        weaponArt.replaceChildren(...(icon ? [icon] : []));
      }
      const curAmmo = s.ammo ?? 0;
      const curRes = s.reserve ?? 0;
      const mag = Math.max(1, weapon.mag ?? 1);
      if (lastAmmoWeapon === weaponId && lastAmmo !== null && curAmmo !== lastAmmo) {
        replay(ammo, curAmmo < lastAmmo ? 'ammo-fired' : 'ammo-refilled');
      }
      lastAmmo = curAmmo;
      lastAmmoWeapon = weaponId ?? '';

      setText(weaponName, weapon.name);
      setText(ammo, curAmmo);
      setText(reserve, `/ ${curRes}`);
      scaleX(ammoBar.fill, curAmmo / mag);

      const isEmpty = curAmmo === 0;
      const isLowAmmo = !isEmpty && mag > 1 && curAmmo <= Math.max(1, Math.ceil(mag * 0.25));
      setClass(ammoRow, 'empty', isEmpty);
      setClass(ammoRow, 'low', isLowAmmo);
      setClass(ammoBar.node, 'low', isEmpty || isLowAmmo);

      const showAmmoWarn = alive && !s.reloading && (isEmpty || isLowAmmo);
      setShown(ammoWarn, showAmmoWarn);
      if (showAmmoWarn) {
        setText(ammoWarn, isEmpty ? (curRes > 0 ? 'PRÁZDNÝ ZÁSOBNÍK · R' : 'DOŠLY NÁBOJE') : 'MÁLO NÁBOJŮ · R');
        setClass(ammoWarn, 'empty', isEmpty);
      }
    } else {
      setShown(ammoWarn, false);
    }
    setShown(reloading, !animal && !!s.reloading);

    // Animal HUD: money, slots, chainsaw fuel, ranged ammo, block state, cooldown-sweep abilities
    let selectedAnimalArm = 'natural';
    setShown(animalHud, !!animal && alive);
    if (animal && alive) {
      const { slots: armSlots, selectedId } = resolveAnimalArms(s.arms, me);
      selectedAnimalArm = selectedId;
      const armDef = ANIMAL_WEAPONS[selectedId] ?? ANIMAL_WEAPONS.natural;
      setText(animalMoney, `${money(me.money ?? 0)}${s.arms?.canBuy ? ' · Černý trh (B)' : ''}`);
      animalSlots.update(armSlots, selectedId, me.species);

      // Chainsaw fuel meter
      const fuel = s.arms?.fuel;
      const hasSaw = selectedId === 'chainsaw' || (armSlots.includes('chainsaw') && typeof fuel === 'number' && fuel < 0.99);
      const showFuel = hasSaw && typeof fuel === 'number';
      setShown(fuelBox, showFuel);
      if (showFuel) {
        const f = clamp01(fuel);
        const revving = !!(s.arms?.revving ?? (((s.flags ?? me.flags ?? 0) & F.RELOAD) !== 0 && selectedId === 'chainsaw'));
        scaleX(fuelFill, f);
        setClass(fuelBox, 'low', f <= 0.25);
        setClass(fuelBox, 'revving', revving);
        setText(fuelLabel, f <= 0.02 ? 'DOŠEL!' : revving ? 'ŘEŽE!' : `${Math.round(f * 100)} %`);
      }

      // Ranged animal weapon ammo (nailgun, sawnoff)
      const isRangedArm = armDef.type === 'ranged';
      setShown(armAmmoBox, isRangedArm);
      if (isRangedArm) {
        const cur = s.arms?.ammo ?? s.ammo ?? armDef.mag;
        const mag = armDef.mag ?? 1;
        const armReloading = !!(s.arms?.reloading ?? s.reloading ?? (((s.flags ?? me.flags ?? 0) & F.RELOAD) !== 0));
        setText(armAmmoNow, cur);
        setText(armAmmoMax, `/ ${mag}`);
        scaleX(armAmmoBar.fill, cur / mag);
        const low = cur <= Math.max(1, Math.ceil(mag * 0.25));
        setClass(armAmmoBox, 'low', low);
        setClass(armAmmoBox, 'empty', cur === 0);
        setText(armAmmoWarn, armReloading ? 'Přebíjím…' : cur === 0 ? 'Prázdné · R' : low ? 'Málo · R' : '');
      }

      // Pan block state (AIM flag or explicit blocking boolean)
      const isPan = selectedId === 'pan';
      const blocking = !!(s.arms?.blocking ?? s.blocking ?? (isPan && (((s.flags ?? me.flags ?? 0) & F.AIM) !== 0 || (s.aim ?? 0) > 0.5)));
      setShown(blockState, isPan || blocking);
      if (isPan || blocking) {
        setClass(blockState, 'active', blocking);
        setText(blockState, blocking ? '🍳 KRYT PÁNVÍ (−75 %)' : '🍳 Podrž R · kryt pánví');
      }

      // Attack / Ability / Special cooldown sweeps
      const atkName = selectedId === 'natural' ? animal.atk.name : armDef.name;
      const atkCd = selectedId === 'natural'
        ? animal.atk.cooldown
        : (armDef.cooldown ?? (armDef.rpm ? 60 / armDef.rpm : 0.4));
      updateAbility(abilities.atk, atkName, atkCd, s.cooldowns?.atk);
      updateAbility(abilities.ability, animal.ability.name, animal.ability.cooldown, s.cooldowns?.ability);
      updateAbility(abilities.special, animal.special.name, animal.special.cooldown, s.cooldowns?.special);
    }

    setShown(status, !!s.status);
    if (s.status) {
      setText(statusText, s.status.label);
      scaleX(statusBar.fill, s.status.left / s.status.total);
    }

    // Accepts a 0..1 fraction or seconds of flight left; a value above 1 can only mean seconds.
    if (s.stamina > 1) staminaFull = ANIMALS.duck.fly.stamina;
    const left = s.stamina / staminaFull;
    const flying = !!animal?.fly && alive && left < 0.995;
    setShown(staminaBox, flying);
    if (flying) scaleX(stamina.fill, left);

    const truck = s.truck ?? R.truck;
    const seated = me.seat !== null && me.seat !== undefined && alive;
    setShown(truckPanel, seated && !!truck);
    if (seated && truck) {
      setText(seat, SEAT_NAMES[me.seat] ?? '');
      setText(speed, `${Math.round(Math.abs(s.speed ?? 0) * 3.6)} km/h`);
      scaleX(truckHp.fill, truck.hp / truck.maxHp);
      setShown(flipped, !!truck.flipped);
    }

    updateObjective(R, me, truck, !!s.arms?.canBuy);

    setShown(carry, alive && me.carry !== null && me.carry !== undefined);
    setText(carry, animal ? 'Neseš mrtvolu – vydrž a sežereš ji' : 'Neseš úlovek – G = hodit, odnes ho do obchodu');

    crosshair.update({
      spread: s.spread,
      scoped: alive && !!s.scope,
      visible: alive && (!!animal || !seated || TRUCK.seats[me.seat]?.shoot !== false),
      simple: !!animal && selectedAnimalArm !== 'nailgun' && selectedAnimalArm !== 'sawnoff',
      prompt: s.prompt,
      hold: s.hold,
    });

    updateCompass(s.compass ?? []);
    updateState(me, R, now, s.spectating);
    setText(net, `${Math.round(s.fps ?? 0)} fps · ${Math.round(s.ping ?? 0)} ms`);
  }

  /** One-line explanation of the current role, shown when the phase changes. */
  function phaseBanner(R, me) {
    if (R.phase === 'halftime') return ['Poločas!', 'Prohazujeme role. Kdo lovil, bude lovený. Peníze i zbraně začínají znova.'];
    if (R.phase === 'roundEnd') {
      const title = R.winner ? `Kolo pro tým ${TEAM_NAMES[R.winner] ?? R.winner}` : 'Konec kola';
      return [title, R.reason ?? `${TEAM_NAMES.A} ${R.score.A} : ${R.score.B} ${TEAM_NAMES.B}`];
    }
    const hunter = R.hunters === me.team && me.role !== 'animal';
    if (R.phase === 'prep') {
      return hunter
        ? [R.zone ? `Loví se: ${R.zone.name}` : 'Jsi lovec', `${R.zone ? 'Jsi lovec. ' : ''}Nakup u obchodu (B) a nasedni do auta (F).${R.zone ? ' Mapa je na M.' : ''}`]
        : [R.zone ? `Loví se: ${R.zone.name}` : 'Jsi zvěř', `${R.zone ? 'Jsi zvěř. ' : ''}Vyber zvíře (1–5), nakup na Černém trhu (B) a schovej se. Loví tým ${TEAM_NAMES[R.hunters] ?? TEAM_NAMES[otherTeam(me.team)]}.`];
    }
    if (R.phase === 'live') {
      return hunter
        ? ['Lov začal!', 'Střílej zvěř a vozej ji do obchodu. Máš jen jeden život.']
        : ['Utíkej, nebo sekej!', `Zabíjej lovce, ${ANIMALS[me.species]?.carry ? 'kraď jim úlovky' : 'schovávej se'}. Životů na kolo: ${me.lives || TEAM_MODE.animalLives}.`];
    }
    return null;
  }

  function clear() {
    setShown(killcamNode, false);
    setShown(place, false);
    setShown(lowHpVignette, false);
    lastHp = null;
    lastAmmo = null;
    lastEventId = null;
    streakRound = '';
    aliveStreak = 0;
    lastServerStreak = 0;
    lastKills = null;
  }

  return { node, update, phaseBanner, killcam, showPlace, clear };
}
