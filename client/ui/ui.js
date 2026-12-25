// UI entry point. See docs/CONTRACT.md for the interface.
import { el, setShown } from './dom.js';
import { duckArt } from './art.js';
import { loadSettings } from './settings.js';
import { createHome } from './home.js';
import { createLobby } from './lobby.js';
import { createCrosshair } from './crosshair.js';
import { createHud } from './hud.js';
import { createFeed } from './feed.js';
import { createShop } from './shop.js';
import { createSpecies } from './species.js';
import { createScoreboard, createMatchEnd } from './scores.js';
import { createPause } from './pause.js';

const isTextField = (node) => node instanceof HTMLTextAreaElement
  || (node instanceof HTMLInputElement && !['range', 'checkbox', 'button'].includes(node.type));

export function createUI(root) {
  const handlers = new Map();
  const emit = (event, data = {}) => {
    for (const fn of handlers.get(event) ?? []) fn(data);
  };
  const settings = loadSettings();
  let serverOffset = 0; // server time minus performance.now(), learned from hud()
  let phaseKey = '';
  const serverNow = () => performance.now() + serverOffset;

  // Closing an overlay with the mouse or its button asks the core to grab the pointer again.
  const closeAndResume = (overlay) => () => {
    overlay().node.hidden = true;
    emit('resume');
  };

  const home = createHome(emit);
  const lobby = createLobby(emit);
  const crosshair = createCrosshair();
  const hud = createHud(crosshair);
  const feed = createFeed(emit);
  const shop = createShop(emit, closeAndResume(() => shop));
  const species = createSpecies(emit, closeAndResume(() => species));
  const scoreboard = createScoreboard();
  const matchEnd = createMatchEnd(emit);
  const pause = createPause(settings, emit, () => { pause.node.hidden = true; });
  const loading = el('section', 'screen loading', duckArt('loading-duck'), el('p', null, 'Nabíjíme brokovnice…'));

  const clickHint = el('div', 'click-hint', 'Klikni a hraj', el('small', null, 'Esc = menu'));
  clickHint.hidden = true;

  const game = el('section', 'screen game',
    hud.node, clickHint, feed.kills, feed.popups, feed.banner, feed.chat,
    shop.node, species.node, scoreboard.node, matchEnd.node, pause.node);
  const screens = { home: home.node, lobby: lobby.node, game, loading };
  root.append(...Object.values(screens), feed.toasts);

  function screen(name) {
    for (const [key, node] of Object.entries(screens)) node.hidden = key !== name;
    if (name !== 'game') {
      for (const overlay of [shop, species, scoreboard, matchEnd, pause]) overlay.node.hidden = true;
      feed.clear();
      phaseKey = '';
    }
  }
  screen('home');

  // Buttons never take focus on click, so Space or Enter cannot re-trigger them during the game.
  root.addEventListener('mousedown', (e) => {
    if (e.target.closest('button')) e.preventDefault();
  });
  root.addEventListener('contextmenu', (e) => e.preventDefault());

  // Text fields swallow key presses so the game does not react to typing.
  root.addEventListener('keydown', (e) => {
    if (isTextField(e.target)) e.stopPropagation();
  });
  // Shop and species picker use number and arrow keys; they take them before the game does.
  window.addEventListener('keydown', (e) => {
    if (game.hidden || isTextField(e.target) || !pause.node.hidden || !matchEnd.node.hidden) return;
    const overlay = !shop.node.hidden ? shop : !species.node.hidden ? species : null;
    if (overlay?.key(e)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  return {
    settings,
    on(event, fn) {
      if (!handlers.has(event)) handlers.set(event, []);
      handlers.get(event).push(fn);
    },
    screen,
    setHomeRoom: home.setRoom,
    lobby: lobby.update,
    hud(state) {
      serverOffset = state.now - performance.now();
      hud.update(state);
      const { R, me } = state;
      const key = `${R.phase}:${R.half}:${R.round}`;
      if (key !== phaseKey) {
        phaseKey = key;
        const text = hud.phaseBanner(R, me);
        if (text) feed.showBanner(text[0], text[1], 4000);
        if (R.phase !== 'matchEnd') matchEnd.node.hidden = true;
      }
      if (!species.node.hidden) species.tick(state.now);
      if (!matchEnd.node.hidden) matchEnd.tick(state.now);
    },
    hitmarker: crosshair.hitmarker,
    damageFrom: crosshair.damageFrom,
    kill: feed.kill,
    toast: feed.toast,
    popup: feed.popup,
    chat: feed.addChat,
    banner: feed.showBanner,
    shop(open, state) {
      if (open && shop.node.hidden) shop.opened();
      if (state) shop.refresh(state);
      shop.node.hidden = !open;
    },
    isShopOpen: () => !shop.node.hidden,
    species(open, info) {
      if (open) {
        species.refresh(info);
        species.tick(serverNow());
      }
      species.node.hidden = !open;
    },
    isSpeciesOpen: () => !species.node.hidden,
    scoreboard(open, R, myId) {
      if (open && R) scoreboard.render(R, myId);
      scoreboard.node.hidden = !open;
    },
    pause(open) {
      pause.node.hidden = !open;
    },
    matchEnd(R, myId) {
      if (!R) {
        matchEnd.node.hidden = true;
        return;
      }
      matchEnd.render(R, myId, lobby.host === myId);
      matchEnd.tick(serverNow());
      for (const overlay of [shop, species, scoreboard, pause]) overlay.node.hidden = true;
      feed.banner.hidden = true;
      matchEnd.node.hidden = false;
    },
    /** The mouse is free although the match runs. */
    clickHint: (on) => setShown(clickHint, on),
    isTyping: () => isTextField(document.activeElement),
    openChat: feed.openChat,
  };
}
