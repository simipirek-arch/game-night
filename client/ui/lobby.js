// Lobby: obvious invite CTA, player cards with name-hash avatars, poster map cards, match settings and two-role how-to-play panel.
import { BOT, EVENT_LEVELS, MAPS, MODES, TEAM_MODE, TEAM_COLORS, MAX_PLAYERS } from '../../shared/defs.js';
import { el, button, setText, setShown, setClass } from './dom.js';
import { avatarArt, backdrop, mapPreview } from './art.js';
import { controlsList } from './controls.js';
import { HOW_TO_PLAY, TEAM_NAMES, clock } from './text.js';
import { HAT } from '../../shared/hats.js';
import { hatName } from './wardrobe.js';

const SETTINGS = [
  { key: 'roundTime', label: 'Délka kola', values: [60, 90, 120, 150, 180, 240], format: clock },
  { key: 'roundsPerHalf', label: 'Kol za poločas', values: [1, 2, 3, 4, 5], format: String },
  { key: 'botLevel', label: 'Obtížnost botů', values: Object.keys(BOT.levels), format: (id) => BOT.levels[id].name },
  { key: 'events', label: 'Náhodné události', values: Object.keys(EVENT_LEVELS), format: (id) => EVENT_LEVELS[id].name, usual: 'some' },
  { key: 'animalLives', label: 'Životy zvěře', values: [1, 2, 3, 4, 5, 6, 8, 10], format: String },
];

async function copyText(text, input) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    input.hidden = false;
    input.focus();
    input.select();
    return document.execCommand('copy');
  }
}

function roleGuideCard(roleKey) {
  const def = HOW_TO_PLAY[roleKey];
  return el('div', `guide-card guide-${roleKey}`,
    el('div', 'guide-head', el('span', 'guide-icon', def.icon), el('h4', null, def.title)),
    el('p', 'guide-lead', def.lead),
    el('ul', 'guide-steps', ...def.steps.map((step) => el('li', null, step))),
  );
}

export function createLobby(emit, wardrobeButton, party) {
  let data = null;
  let isHost = false;

  const roomCode = el('div', 'room-code');
  const linkInput = el('input', 'field link-fallback');
  linkInput.readOnly = true;
  linkInput.hidden = true;
  const copyStatus = el('div', 'copy-status');
  copyStatus.setAttribute('role', 'status');
  let statusTimer = 0;

  const copyLabel = el('span', null, '🔗 Pozvat kámoše — zkopírovat odkaz');
  const copyButton = button('btn-primary btn-copy', '', async () => {
    if (!data?.room) return;
    const url = `${location.origin}/?room=${data.room}`;
    linkInput.value = url;
    const ok = await copyText(url, linkInput);
    if (ok) linkInput.hidden = true;
    setClass(copyButton, 'copied', ok);
    setText(copyLabel, ok ? '✔ Odkaz zkopírován!' : '🔗 Pozvat kámoše — zkopírovat odkaz');
    setText(copyStatus, ok ? 'Pošli odkaz do chatu — připojí se jedním klikem.' : 'Nešlo to samo, zkopíruj odkaz ručně (Ctrl+C).');
    clearTimeout(statusTimer);
    if (ok) {
      statusTimer = setTimeout(() => {
        setClass(copyButton, 'copied', false);
        setText(copyLabel, '🔗 Pozvat kámoše — zkopírovat odkaz');
        setText(copyStatus, '');
      }, 3200);
    }
  });
  copyButton.append(copyLabel);

  const teams = {};
  for (const team of ['A', 'B']) {
    const list = el('ul', 'team-list');
    const join = button('btn-team', `Přejít k ${team === 'A' ? 'Oranžovým' : 'Modrým'}`, () => emit('team', { team }));
    const count = el('span', 'team-count');
    // The `settings` event passes the message on as it is, so it can carry `bot` too.
    const bot = (add) => () => emit('settings', { t: 'bot', team, add });
    const bots = el('div', 'setting-row', el('span', null, 'Boti'), button('btn-step', '−', bot(false)), button('btn-step', '+', bot(true)));
    bots.lastChild.title = 'Přidat hráče řízeného počítačem'; bots.children[1].title = 'Odebrat bota';
    const box = el('div', 'team-box',
      el('h3', null, el('span', null, TEAM_NAMES[team]), count),
      el('div', 'team-role', team === 'A' ? '1. poločas loví' : '1. poločas za zvěř'),
      list, bots, join);
    box.style.setProperty('--team', TEAM_COLORS[team]);
    teams[team] = { box, list, join, count, bots };
  }
  const playerCount = el('div', 'player-count');

  const mapButtons = Object.entries(MAPS).map(([id, map]) => {
    const node = button('map-card', '', () => emit('settings', { map: id }));
    node.append(
      el('div', 'map-thumb', mapPreview(id), el('span', 'map-selected-tag', 'VYBRÁNO')),
      el('div', 'map-meta', el('strong', null, map.name), el('small', null, map.desc)),
    );
    return [id, node];
  });

  const modeName = el('strong', null);
  const modeDesc = el('small', null);
  const modeSelect = el('select', 'field mode-select');
  for (const [id, mode] of Object.entries(MODES)) modeSelect.add(new Option(mode.name, id));
  modeSelect.addEventListener('change', () => emit('settings', { mode: modeSelect.value }));
  const hasModeChoice = Object.keys(MODES).length > 1;

  const rows = SETTINGS.map((def) => {
    const value = el('output', 'step-value');
    const step = (dir) => () => {
      const current = def.values.indexOf(data?.settings?.[def.key] ?? TEAM_MODE[def.key] ?? def.usual ?? 'normal');
      const next = dir > 0
        ? def.values[current + 1]
        : def.values[current - 1];
      if (next !== undefined) emit('settings', { [def.key]: next });
    };
    const minus = button('btn-step', '−', step(-1));
    const plus = button('btn-step', '+', step(1));
    return { def, value, minus, plus, node: el('div', 'setting-row', el('span', null, def.label), minus, value, plus) };
  });

  const startButton = button('btn-primary btn-huge btn-start', 'Spustit lov!', () => emit('start'));
  const waiting = el('div', 'waiting', 'Čeká se na hostitele…');

  // Right panel: tabs for "Jak se hraje" (both roles!) and "Ovládání"
  const guidePane = el('div', 'help-pane guide-pane', roleGuideCard('hunter'), roleGuideCard('animal'));
  const controlsPane = el('div', 'help-pane controls-pane', controlsList());
  let helpTab = 'guide';
  const tabGuide = button('help-tab active', 'Jak se hraje', () => setHelpTab('guide'));
  const tabControls = button('help-tab', 'Ovládání', () => setHelpTab('controls'));
  const tabParty = button('help-tab', 'Žebříček party', () => setHelpTab('party'));
  function setHelpTab(next) {
    helpTab = next;
    setClass(tabParty, 'active', helpTab === 'party');
    party.show(helpTab === 'party'); setShown(party.node, helpTab === 'party');
    setClass(tabGuide, 'active', helpTab === 'guide');
    setClass(tabControls, 'active', helpTab === 'controls');
    setShown(guidePane, helpTab === 'guide');
    setShown(controlsPane, helpTab === 'controls');
  }
  setHelpTab('guide');

  const node = el('section', 'screen lobby',
    backdrop(),
    el('header', 'lobby-head',
      el('div', 'room', el('span', 'label', 'Kód lobby'), roomCode),
      el('div', 'share', copyButton, linkInput, copyStatus),
      wardrobeButton,
      button('btn-ghost', 'Odejít', () => emit('leave')),
    ),
    el('div', 'lobby-body',
      el('div', 'panel teams-panel',
        el('div', 'panel-title', el('h2', null, 'Týmy'), playerCount),
        el('div', 'teams', teams.A.box, teams.B.box),
      ),
      el('div', 'panel match-panel',
        el('h2', null, 'Zápas'),
        el('div', 'maps', ...mapButtons.map(([, b]) => b)),
        el('div', 'mode-row', hasModeChoice ? modeSelect : modeName, modeDesc),
        el('div', 'settings-rows', ...rows.map((r) => r.node)),
        startButton,
        waiting,
      ),
      el('div', 'panel help-panel',
        el('div', 'help-tabs', tabGuide, tabControls, tabParty),
        guidePane,
        party.node,
        controlsPane,
        el('p', 'tip', el('b', null, 'Seká se ti to? '),
          'Nastav prohlížeč na vysoký výkon: Nastavení > Systém > Obrazovka > Grafika.'),
      ),
    ),
  );

  function playerRow(player, myId) {
    const name = el('span', 'player-name');
    name.textContent = String(player.name ?? '');
    const tags = el('span', 'player-tags');
    if (player.id === data.host) {
      const crown = el('span', 'crown', '👑');
      crown.title = 'Hostitel';
      tags.append(crown);
    }
    for (const id of new Set(player.hat ?? [])) if (HAT.has(id)) { const h = el('span', 'hat-tag', HAT.get(id).icon); h.title = hatName(id); tags.append(h); }
    if (player.id === myId) tags.append(el('span', 'you', 'ty'));
    if (!player.online) tags.append(el('span', 'offline', 'odpojen'));
    const row = el('li', player.id === myId ? 'player-card me' : 'player-card',
      avatarArt(player.name, 'player-avatar'),
      name,
      tags,
    );
    if (!player.online) row.classList.add('is-offline');
    return row;
  }

  function update(message, myId) {
    data = message;
    isHost = message.host === myId;
    setText(roomCode, message.room);
    setText(playerCount, `${message.players.length} / ${MAX_PLAYERS} hráčů`);
    const mine = message.players.find((p) => p.id === myId)?.team;
    for (const [team, ui] of Object.entries(teams)) {
      const members = message.players.filter((p) => p.team === team);
      const items = members.map((p) => playerRow(p, myId));
      for (let i = members.length; i < MAX_PLAYERS / 2; i++) items.push(el('li', 'empty', 'volné místo'));
      ui.list.replaceChildren(...items);
      ui.list.classList.toggle('crowded', items.length > 4);
      setText(ui.count, members.length);
      setShown(ui.join, mine !== team);
      setShown(ui.bots, isHost);
      ui.bots.children[1].disabled = !members.some((p) => p.bot);
      ui.bots.lastChild.disabled = message.players.length >= MAX_PLAYERS;
    }
    const settings = message.settings ?? {};
    for (const [id, card] of mapButtons) {
      setClass(card, 'selected', id === settings.map);
      card.disabled = !isHost;
    }
    const mode = MODES[settings.mode] ?? Object.values(MODES)[0];
    setText(modeName, mode.name);
    setText(modeDesc, mode.desc);
    modeSelect.value = settings.mode ?? Object.keys(MODES)[0];
    modeSelect.disabled = !isHost;
    for (const row of rows) {
      const value = settings[row.def.key] ?? TEAM_MODE[row.def.key] ?? row.def.usual ?? 'normal';
      setText(row.value, row.def.format(value));
      setShown(row.minus, isHost);
      setShown(row.plus, isHost);
    }
    setShown(startButton, isHost);
    setShown(waiting, !isHost);
  }

  return { node, update, get host() { return data?.host; } };
}
