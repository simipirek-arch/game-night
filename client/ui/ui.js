// UI entry point. See docs/CONTRACT.md and docs/V2.md for the interface.
import { button, el, setShown, setText, setTransform } from './dom.js';
import { backdrop, duckArt } from './art.js';
import { loadSettings } from './settings.js';
import { createHome } from './home.js';
import { createLobby } from './lobby.js';
import { createCrosshair } from './crosshair.js';
import { createHud } from './hud.js';
import { createFullMap } from './fullMap.js';
import { createFeed } from './feed.js';
import { createShop } from './shop.js';
import { createAnimalShop } from './animalShop.js';
import { createSpecies } from './species.js';
import { createScoreboard, createMatchEnd } from './scores.js';
import { createPause } from './pause.js';
import { createGpuHint } from './gpuHint.js';
import { createProfileStore } from './profileStore.js';
import { createParty } from './party.js';
import { createWardrobe, hatName } from './wardrobe.js';
import { HAT } from '../../shared/hats.js';
import { LOADING_TIPS } from './text.js';

const isTextField = (node) => node instanceof HTMLTextAreaElement
  || (node instanceof HTMLInputElement && !['range', 'checkbox', 'button'].includes(node.type));

function createLoadingScreen() {
  const status = el('p', 'loading-text', 'Nabíjíme brokovnice…');
  const barFill = el('i');
  const pctLabel = el('span', 'loading-pct', '0 %');
  const barWrap = el('div', 'loading-progress', el('div', 'bar loading-bar', barFill), pctLabel);
  const tipText = el('span', 'loading-tip-text');
  const tipBox = el('div', 'loading-tip', el('b', null, 'TIP'), tipText);
  const node = el('section', 'screen loading',
    backdrop(),
    el('div', 'loading-card',
      duckArt('loading-duck'),
      status,
      barWrap,
      tipBox,
    ),
  );

  let tipIndex = Math.floor(Math.random() * LOADING_TIPS.length);
  let tipTimer = 0;

  const paintTip = () => {
    setText(tipText, LOADING_TIPS[tipIndex % LOADING_TIPS.length]);
  };
  paintTip();

  function startTips() {
    stopTips();
    tipIndex = (tipIndex + 1) % LOADING_TIPS.length;
    paintTip();
    tipTimer = setInterval(() => {
      tipIndex = (tipIndex + 1) % LOADING_TIPS.length;
      paintTip();
    }, 4500);
  }

  function stopTips() {
    if (tipTimer) {
      clearInterval(tipTimer);
      tipTimer = 0;
    }
  }

  /** pct: 0..1 or 0..100, text: optional Czech progress label. */
  function update(pct = 0, text) {
    const raw = Number(pct);
    const ratio = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw > 1 ? raw / 100 : raw)) : 0;
    setTransform(barFill, `scaleX(${ratio.toFixed(3)})`);
    setText(pctLabel, `${Math.round(ratio * 100)} %`);
    if (typeof text === 'string' && text.length > 0) setText(status, text);
  }

  update(0, 'Nabíjíme brokovnice…');
  return { node, update, startTips, stopTips };
}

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

  const profile = createProfileStore(), party = createParty(profile), badges = [];
  const wardrobeButton = (cls) => {
    const badge = el('i', 'wd-badge'), b = button(`btn-secondary wd-open ${cls}`, '🎩 Šatník a statistiky', () => wardrobe.open());
    b.append(badge); badges.push(badge);
    return b;
  };
  const home = createHome(emit, wardrobeButton('at-home'));
  const lobby = createLobby(emit, wardrobeButton('at-lobby'), party);
  const crosshair = createCrosshair();
  crosshair.applySettings(settings);
  const feed = createFeed(emit);
  const hud = createHud(crosshair, { onStreak: (count) => feed.showStreak(count) });
  const shop = createShop(emit, closeAndResume(() => shop));
  const animalShop = createAnimalShop(emit, closeAndResume(() => animalShop));
  const species = createSpecies(emit, closeAndResume(() => species));
  const scoreboard = createScoreboard();
  const matchEnd = createMatchEnd(emit);
  const loadingScreen = createLoadingScreen();
  const fullMap = createFullMap(hud.node);

  // Keep UI-owned settings (crosshair colour/size, damage numbers) applied immediately.
  const pause = createPause(settings, (ev, data) => {
    if (ev === 'setting') crosshair.applySettings(settings);
    emit(ev, data);
  }, () => { pause.node.hidden = true; });

  const clickHint = el('div', 'click-hint', 'Klikni a hraj', el('small', null, 'Esc = menu'));
  clickHint.hidden = true;

  const game = el('section', 'screen game',
    hud.node, clickHint, feed.kills, feed.popups, feed.streak, feed.banner, feed.chat,
    shop.node, animalShop.node, species.node, scoreboard.node, matchEnd.node, pause.node);
  const screens = { home: home.node, lobby: lobby.node, game, loading: loadingScreen.node };
  const connection = el('div', 'connection');
  connection.setAttribute('role', 'alert');
  connection.hidden = true;
  const hatNews = el('div', 'hat-news');
  hatNews.setAttribute('role', 'status');
  root.append(...Object.values(screens), hatNews, feed.toasts, connection);
  const wardrobe = createWardrobe(root, profile);
  const paintBadges = () => { const n = profile.unseen().length; for (const b of badges) { setText(b, n); setShown(b, n > 0); } };
  profile.onChange(paintBadges); paintBadges();
  /** "Nová čepice!" for everything unlocked since the last time. */
  function announceHats() {
    const ids = profile.news();
    if (!ids.length) return ids;
    const names = ids.slice(0, 3).map(hatName).join(', ') + (ids.length > 3 ? ` a ještě ${ids.length - 3}` : '');
    const card = el('div', 'hat-card', el('span', 'hat-card-icon', ids.slice(0, 3).map((id) => HAT.get(id).icon).join('')), el('div', null, el('b', null, ids.length > 1 ? 'Nové čepice!' : 'Nová čepice!'), el('span', null, names), el('small', null, ids.length > 1 ? 'Čekají na tebe v šatníku.' : 'Čeká na tebe v šatníku.')));
    card.addEventListener('animationend', (e) => { if (e.animationName === 'hat-out') card.remove(); });
    hatNews.replaceChildren(card);
    return ids;
  }

  const overlays = [shop, animalShop, species, scoreboard, matchEnd, pause];

  function screen(name) {
    for (const [key, node] of Object.entries(screens)) node.hidden = key !== name;
    if (name === 'loading' || name === 'game') wardrobe.release();
    if (name === 'loading') { feed.toasts.replaceChildren(); loadingScreen.startTips(); }
    else loadingScreen.stopTips();
    if (name !== 'game') {
      for (const overlay of overlays) overlay.node.hidden = true;
      matchEnd.stopAnim();
      feed.clear();
      crosshair.clear();
      hud.clear();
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
  // Shop, animal shop and species picker use number, arrow and Q/B keys; they take them before the game does.
  window.addEventListener('keydown', (e) => {
    if (game.hidden || isTextField(e.target) || !pause.node.hidden || !matchEnd.node.hidden) return;
    const overlay = !shop.node.hidden ? shop
      : !animalShop.node.hidden ? animalShop
      : !species.node.hidden ? species
      : null;
    if (overlay?.key(e)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  return {
    settings,
    /** The lifetime profile (profileStore.js), the board of the party and the wardrobe. */
    profile, announceHats, wardrobe,
    cards: party.cards,
    on(event, fn) {
      if (!handlers.has(event)) handlers.set(event, []);
      handlers.get(event).push(fn);
    },
    screen,
    loading(pct, text) {
      loadingScreen.update(pct, text);
    },
    setHomeRoom: home.setRoom,
    /** (text | null, 'busy' | 'error'): connecting, or why it did not work. */
    homeStatus: home.setStatus,
    /** Bar over lobby and game while the server cannot be reached; null = all right. */
    connection(text) { setText(connection, text ?? ''); setShown(connection, !!text); },
    /** Once, over the title screen: how to give the browser the strong graphics card. */
    gpuHint(gpu) {
      const hint = createGpuHint(gpu);
      if (hint) root.append(hint);
    },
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
        if (R.phase !== 'matchEnd') {
          matchEnd.node.hidden = true;
          matchEnd.stopAnim();
        }
      }
      if (!species.node.hidden) species.tick(state.now);
      if (!matchEnd.node.hidden) matchEnd.tick(state.now);
    },
    hitmarker: crosshair.hitmarker,
    dmgNumber: crosshair.dmgNumber,
    damageFrom: crosshair.damageFrom,
    kill: feed.kill,
    streak: feed.showStreak,
    killcam: hud.killcam,
    toast: feed.toast,
    popup: feed.popup,
    chat: feed.addChat,
    banner: feed.showBanner,
    /** Name of a district under the compass; hunted = it is the hunting ground. */
    place: hud.showPlace,
    /** The whole map (M): setMap, show, open, draw. */
    map: fullMap,
    shop(open, state) {
      if (open && shop.node.hidden) shop.opened();
      if (open) animalShop.node.hidden = true;
      if (state) shop.refresh(state);
      shop.node.hidden = !open;
    },
    isShopOpen: () => !shop.node.hidden,
    animalShop(open, state) {
      if (open && animalShop.node.hidden) animalShop.opened();
      if (open) {
        shop.node.hidden = true;
        species.node.hidden = true;
      }
      if (state) animalShop.refresh(state);
      animalShop.node.hidden = !open;
    },
    isAnimalShopOpen: () => !animalShop.node.hidden,
    species(open, info) {
      if (open) {
        animalShop.node.hidden = true;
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
        matchEnd.stopAnim();
        return;
      }
      matchEnd.render(R, myId, lobby.host === myId);
      matchEnd.tick(serverNow());
      for (const overlay of [shop, animalShop, species, scoreboard, pause]) overlay.node.hidden = true;
      hud.killcam(null);
      feed.banner.hidden = true;
      feed.streak.hidden = true;
      matchEnd.node.hidden = false;
    },
    /** The mouse is free although the match runs. */
    clickHint: (on) => setShown(clickHint, on),
    isTyping: () => isTextField(document.activeElement),
    openChat: feed.openChat,
  };
}
