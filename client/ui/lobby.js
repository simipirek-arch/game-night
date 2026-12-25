// Lobby: invite link, teams, map and match settings.
import { BOT, MAPS, MODES, TEAM_MODE, TEAM_COLORS, MAX_PLAYERS } from '../../shared/defs.js';
import { el, button, setText, setShown, setClass } from './dom.js';
import { backdrop, mapPreview } from './art.js';
import { controlsList } from './controls.js';
import { TEAM_NAMES, clock } from './text.js';

const SETTINGS = [
  { key: 'roundTime', label: 'Délka kola', values: [60, 90, 120, 150, 180, 240], format: clock },
  { key: 'roundsPerHalf', label: 'Kol za poločas', values: [1, 2, 3, 4, 5], format: String },
  { key: 'botLevel', label: 'Obtížnost botů', values: Object.keys(BOT.levels), format: (id) => BOT.levels[id].name },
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

export function createLobby(emit) {
  let data = null;
  let isHost = false;

  const roomCode = el('div', 'room-code');
  const linkInput = el('input', 'field link-fallback');
  linkInput.readOnly = true;
  linkInput.hidden = true;
  const copyStatus = el('div', 'copy-status');
  copyStatus.setAttribute('role', 'status');
  let statusTimer = 0;

  const copyButton = button('btn-primary btn-copy', '🔗 Zkopírovat odkaz pro kámoše', async () => {
    const url = `${location.origin}/?room=${data.room}`;
    linkInput.value = url;
    const ok = await copyText(url, linkInput);
    if (ok) linkInput.hidden = true;
    setText(copyStatus, ok ? '✔ Zkopírováno! Pošli to do skupiny.' : 'Nešlo to samo, zkopíruj odkaz ručně (Ctrl+C).');
    clearTimeout(statusTimer);
    if (ok) statusTimer = setTimeout(() => setText(copyStatus, ''), 3500);
  });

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
    node.append(mapPreview(id), el('strong', null, map.name), el('small', null, map.desc));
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
      const current = def.values.indexOf(data?.settings?.[def.key] ?? TEAM_MODE[def.key] ?? 'normal');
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

  const node = el('section', 'screen lobby',
    backdrop(),
    el('header', 'lobby-head',
      el('div', 'room', el('span', 'label', 'Kód lobby'), roomCode),
      el('div', 'share', copyButton, linkInput, copyStatus),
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
        el('h2', null, 'Ovládání'),
        controlsList(),
        el('p', 'tip', el('b', null, 'Seká se ti to? '),
          'Nastav prohlížeč na vysoký výkon: Nastavení > Systém > Obrazovka > Grafika.'),
      ),
    ),
  );

  function playerRow(player, myId) {
    const name = el('span', 'player-name', player.name);
    const tags = el('span', 'player-tags');
    if (player.id === data.host) {
      const crown = el('span', 'crown', '👑');
      crown.title = 'Hostitel';
      tags.append(crown);
    }
    if (player.id === myId) tags.append(el('span', 'you', 'ty'));
    if (!player.online) tags.append(el('span', 'offline', 'odpojen'));
    const row = el('li', player.id === myId ? 'me' : null, name, tags);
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
      ui.list.classList.toggle('crowded', items.length > 5);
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
      const value = settings[row.def.key] ?? TEAM_MODE[row.def.key] ?? 'normal';
      setText(row.value, row.def.format(value));
      setShown(row.minus, isHost);
      setShown(row.plus, isHost);
    }
    setShown(startButton, isHost);
    setShown(waiting, !isHost);
  }

  return { node, update, get host() { return data?.host; } };
}
