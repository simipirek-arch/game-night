// The in-game overlay. update() runs every frame and only writes to the DOM when a value changes.
import { ANIMALS, HUNTER, LOADOUT, TEAM_COLORS, TEAM_MODE, TRUCK, WEAPONS } from '../../shared/defs.js';
import { el, setText, setShown, setClass, setTransform } from './dom.js';
import { GOALS, TEAM_NAMES, SEAT_NAMES, clock, money, plural } from './text.js';

const COMPASS_ICONS = { shop: '🏪', truck: '🛻', mate: '▲', down: '✚', hunter: '🎯' };
const GOALS_TIME = 30; // seconds of the first hunt with the list of goals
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

/** One line per slot: key, name, and for explosives how many are left. */
function createSlots() {
  const rows = Array.from({ length: LOADOUT.size }, (_, i) => {
    const name = el('span', 'slot-name'), count = el('b', 'slot-count');
    return { node: el('li', i === LOADOUT.guns ? 'slot-first-explosive' : null, name, count, el('kbd', null, String(i + 1))), name, count };
  });
  return {
    node: el('ol', 'slots', ...rows.map((r) => r.node)),
    update(slots, selected, left) {
      rows.forEach((row, i) => {
        const id = slots[i], shots = id ? left(id) : 0;
        setText(row.name, id ? WEAPONS[id].name : i < LOADOUT.guns ? 'volno' : 'volno · výbušnina');
        setText(row.count, id && i >= LOADOUT.guns ? `×${shots}` : '');
        setClass(row.node, 'free', !id);
        setClass(row.node, 'spent', !!id && shots === 0);
        setClass(row.node, 'selected', !!id && id === selected);
      });
    },
  };
}

function createAbility(key) {
  const shade = el('i', 'ability-shade');
  const name = el('span', 'ability-name');
  const left = el('b', 'ability-left');
  return { node: el('div', 'ability', shade, el('kbd', null, key), name, left), shade, name, left };
}

export function createHud(crosshair) {
  const scores = { A: createScoreBox('A'), B: createScoreBox('B') };
  const timer = el('div', 'timer');
  const roundInfo = el('div', 'round-info');
  const topbar = el('div', 'topbar', scores.A.node, el('div', 'clock', timer, roundInfo), scores.B.node);

  const marks = new Map();
  const compass = el('div', 'compass');

  const net = el('div', 'net');

  const roleName = el('div', 'role-name');
  const lives = el('div', 'lives');
  const hpText = el('div', 'hp-value');
  const hpBar = createBar('hp-bar');
  const vitals = el('div', 'vitals', el('div', 'role-row', roleName, lives), el('div', 'hp-row', hpText, hpBar.node));

  const moneyText = el('div', 'money');
  const weaponName = el('div', 'weapon-name');
  const ammo = el('span', 'ammo-now');
  const reserve = el('span', 'ammo-reserve');
  const ammoRow = el('div', 'ammo-row', ammo, reserve);
  const reloading = el('div', 'reloading', 'Přebíjím…');
  const arsenal = el('div', 'arsenal', moneyText, weaponName, ammoRow, reloading);

  const slots = createSlots();
  const armoury = el('div', 'armoury', slots.node, arsenal);

  const abilities = { atk: createAbility('LMB'), ability: createAbility('RMB'), special: createAbility('E') };
  const abilityRow = el('div', 'abilities', ...Object.values(abilities).map((a) => a.node));

  const statusText = el('span'), statusBar = createBar('status-bar');
  const status = el('div', 'status', statusText, statusBar.node);

  const stamina = createBar('stamina-bar');
  const staminaBox = el('div', 'stamina', el('span', null, 'Křídla'), stamina.node);

  const seat = el('div', 'truck-seat');
  const speed = el('div', 'truck-speed');
  const truckHp = createBar('truck-bar');
  const flipped = el('div', 'truck-flipped', 'PŘEVRÁCENÝ! Vystup a drž F.');
  const truckPanel = el('div', 'truck-panel', el('div', 'truck-head', el('span', null, TRUCK.name), seat, speed), truckHp.node, flipped);

  const carry = el('div', 'carry');

  const stateTitle = el('div', 'state-title');
  const stateSub = el('div', 'state-sub');
  const bleed = createBar('bleed-bar');
  const stateBox = el('div', 'state-box', stateTitle, stateSub, bleed.node);

  const goalLists = Object.entries(GOALS).map(([role, lines]) => [role, el('ol', null, ...lines.map((line) => el('li', null, line)))]);
  const goals = el('div', 'goals', el('b', null, 'Co dělat'), ...goalLists.map(([, list]) => list));
  let huntSince = null;
  function updateGoals(R, me, now) {
    if (R.phase !== 'live') huntSince = null; else huntSince ??= now;
    const shown = R.round === 1 && (R.phase === 'prep' || R.phase === 'live' && now - huntSince < GOALS_TIME * 1000);
    setShown(goals, shown);
    if (shown) for (const [role, list] of goalLists) setShown(list, role === me.role);
  }

  const node = el('div', 'hud', crosshair.node, topbar, compass, net, goals, vitals, armoury, abilityRow, status, staminaBox, truckPanel, carry, stateBox);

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
  }

  function updateCompass(items) {
    const seen = new Set(), labelled = [];
    for (const item of items) {
      const key = `${item.kind}:${item.name ?? ''}`;
      seen.add(key);
      let mark = marks.get(key);
      if (!mark) {
        const dist = el('small');
        const root = el('div', `mark mark-${item.kind}`,
          el('b', null, COMPASS_ICONS[item.kind] ?? '•'),
          item.name ? el('span', null, item.name) : null,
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
      // Labels would lie on top of each other: the first one wins, the others keep only their icon.
      const bare = labelled.some((other) => Math.abs(other - x) < LABEL_WIDTH);
      setClass(mark.root, 'bare', bare);
      if (!bare) labelled.push(x);
      setText(mark.dist, `${Math.round(item.dist)} m`);
    }
    for (const [key, mark] of marks) {
      if (!seen.has(key)) {
        mark.root.remove();
        marks.delete(key);
      }
    }
  }

  function updateState(me, R, now) {
    const seconds = (until) => Math.max(0, Math.ceil((until - now) / 1000));
    let title = '';
    let sub = '';
    let bleeding = null;
    if (me.st === 'down') {
      title = 'Ležíš na zemi!';
      sub = `Vykrvácíš za ${seconds(me.downUntil)} s. Ať tě někdo oživí.`;
      bleeding = (me.downUntil - now) / 1000 / HUNTER.bleedTime;
    } else if (me.st === 'dead' && me.respawnAt > now && R.phase === 'live') {
      title = `Oživneš za ${seconds(me.respawnAt)}`;
      sub = 'N = vybrat jiné zvíře';
    } else if (me.st === 'dead') {
      title = me.role !== 'animal' ? 'Ulovili tě' : me.lives > 0 ? 'Kolo skončilo' : 'Došly ti životy';
      sub = 'Sleduj ostatní, vrátíš se v příštím kole.';
    } else if (me.st === 'spectate') {
      title = 'Sleduješ';
      sub = 'Do hry naskočíš v příštím kole.';
    }
    setShown(stateBox, !!title && R.phase !== 'matchEnd');
    setText(stateTitle, title);
    setText(stateSub, sub);
    setShown(bleed.node, bleeding !== null);
    if (bleeding !== null) scaleX(bleed.fill, bleeding);
  }

  function updateAbility(box, def, remaining) {
    setText(box.name, def.name);
    const left = Math.max(0, remaining || 0);
    setTransform(box.shade, `scaleY(${Math.round(clamp01(left / def.cooldown) * 50) / 50})`);
    setText(box.left, left > 0.95 ? Math.ceil(left) : '');
    setClass(box.node, 'ready', left <= 0);
  }

  let staminaFull = 1;

  function update(s) {
    const { me, R, now } = s;
    updateTop(R, me, now);
    updateGoals(R, me, now);

    const animal = me.role === 'animal' ? ANIMALS[me.species] : null;
    const alive = me.st === 'alive';

    setText(roleName, animal ? `${animal.icon} ${animal.name}` : '🎯 Lovec');
    const livesText = animal ? `${'❤'.repeat(Math.min(me.lives, 10))} ${me.lives} ${plural(me.lives, 'život', 'životy', 'životů')}` : '';
    setText(lives, livesText);
    const hp = Math.max(0, Math.ceil(s.hp ?? me.hp));
    const maxHp = s.maxHp ?? me.maxHp;
    setText(hpText, hp);
    scaleX(hpBar.fill, hp / maxHp);
    setClass(vitals, 'low', alive && hp <= maxHp * 0.3);

    const weaponId = typeof s.weapon === 'string' ? s.weapon : s.weapon?.id;
    const weapon = animal ? null : WEAPONS[weaponId] ?? s.weapon;
    setShown(armoury, !animal);
    setShown(slots.node, alive);
    if (s.slots) slots.update(s.slots, weaponId, s.left);
    setText(moneyText, money(me.money ?? 0));
    setShown(weaponName, !!weapon?.name);
    setShown(ammoRow, !!weapon?.name);
    if (weapon?.name) {
      setText(weaponName, weapon.name);
      setText(ammo, s.ammo ?? 0);
      setText(reserve, `/ ${s.reserve ?? 0}`);
      setClass(ammoRow, 'empty', (s.ammo ?? 0) === 0);
    }
    setShown(reloading, !animal && !!s.reloading);

    setShown(abilityRow, !!animal && alive);
    if (animal) {
      updateAbility(abilities.atk, animal.atk, s.cooldowns?.atk);
      updateAbility(abilities.ability, animal.ability, s.cooldowns?.ability);
      updateAbility(abilities.special, animal.special, s.cooldowns?.special);
    }
    setShown(status, !!s.status);
    if (s.status) { setText(statusText, s.status.label); scaleX(statusBar.fill, s.status.left / s.status.total); }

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

    setShown(carry, alive && me.carry !== null && me.carry !== undefined);
    setText(carry, animal ? 'Neseš mrtvolu – vydrž a sežereš ji' : 'Neseš úlovek – G = hodit, odnes ho do obchodu');

    crosshair.update({
      spread: s.spread,
      scoped: alive && !!s.scope,
      visible: alive && (!!animal || !seated || TRUCK.seats[me.seat]?.shoot !== false),
      simple: !!animal,
      prompt: s.prompt,
      hold: s.hold,
    });

    updateCompass(s.compass ?? []);
    updateState(me, R, now);
    setText(net, `${Math.round(s.fps ?? 0)} fps · ${Math.round(s.ping ?? 0)} ms`);
  }

  /** One-line explanation of the current role, shown when the phase changes. */
  function phaseBanner(R, me) {
    if (R.phase === 'halftime') return ['Poločas!', 'Prohazujeme role. Kdo lovil, bude lovený.'];
    if (R.phase === 'roundEnd') {
      const title = R.winner ? `Kolo pro tým ${TEAM_NAMES[R.winner] ?? R.winner}` : 'Konec kola';
      return [title, R.reason ?? `${TEAM_NAMES.A} ${R.score.A} : ${R.score.B} ${TEAM_NAMES.B}`];
    }
    const hunter = R.hunters === me.team && me.role !== 'animal';
    if (R.phase === 'prep') {
      return hunter
        ? ['Jsi lovec', 'Nakup u obchodu (B) a nasedni do pickupu.']
        : ['Jsi zvěř', `Vyber si zvíře (1–5) a schovej se. Loví tým ${TEAM_NAMES[R.hunters] ?? TEAM_NAMES[otherTeam(me.team)]}.`];
    }
    if (R.phase === 'live') {
      return hunter
        ? ['Lov začal!', 'Střílej zvěř a vozej ji do obchodu. Máš jen jeden život.']
        : ['Utíkej, nebo kousej!', `Zabíjej lovce a kraď úlovky. Životů na kolo: ${me.lives || TEAM_MODE.animalLives}.`];
    }
    return null;
  }

  return { node, update, phaseBanner };
}
