// Client entry: screens, connection and the main loop. The match itself lives in game/game.js.
import { buildMap } from '../shared/maps/index.js';
import * as THREE from 'three';
import { MAPS, MODES, colorOf } from '../shared/defs.js';
import { createWorld } from '../shared/world.js';
import { createUI } from './ui/ui.js';
import { createAudio } from './ui/audio.js';
import { createFx } from './render/fx.js';
import { createMapView } from './render/mapView.js';
import * as models from './render/models.js';
import { createGame } from './game/game.js';
import { createInput } from './game/input.js';
import { addEnvLight } from './game/envLight.js';
import { prefetchPhotos } from './render/map/photos.js';
import { installMarket } from './game/market.js';
import { installReplay } from './ui/replayCard.js';
import { installFinale } from './ui/finale.js';
import { installModes } from './game/modeUi.js';
import { withSamples } from './game/sfx.js';
import { createNet } from './game/net.js';
import { createRenderer } from './game/renderer.js';
import { dress, setHats } from './game/hats.js';
import { createRefresh, frameSkip } from './game/autoQuality.js';

const params = new URLSearchParams(location.search);
const autotest = params.has('autotest');
const canvas = document.getElementById('game');
const ui = createUI(document.getElementById('ui'));
const audio = withSamples(createAudio());
const renderer = createRenderer(canvas);
renderer.setQuality(ui.settings.quality);
audio.setVolume(ui.settings.volume);
if (ui.settings.music !== undefined) audio.setMusicVolume?.(ui.settings.music);

/** Set while a map is loading: {queue} of match messages that arrived in the meantime. */
let pendingGame = null;
let game = null, gameMatch = null, lobby = null, lastFrame = performance.now(), notified = false;

const input = createInput(canvas, {
  autotest,
  isTyping: () => ui.isTyping(),
  wantsLock: () => game !== null && !game.menuOpen && !document.hidden,
  onLockLost: () => { if (game && !game.menuOpen) game.setPaused(true); },
});

function setRoomInUrl(code) {
  const url = new URL(location.href);
  if (code) url.searchParams.set('room', code); else url.searchParams.delete('room');
  history.replaceState(null, '', url);
}

/**
 * What can be done while people wait in the lobby: models, the chosen map and its sky. ready = {id, map, world}.
 * It waits a moment, so that a host who clicks through the maps does not build all of them.
 */
let ready = null, stopWarm = null, mapTimer = 0, chosen = null;
function getReady({ map: mapId, mode }) {
  stopWarm?.();
  stopWarm = models.warm(!!MODES[mode]?.solo);
  if (mapId === chosen) return;
  chosen = mapId;
  clearTimeout(mapTimer);
  mapTimer = setTimeout(() => {
    if (chosen !== mapId || !Object.hasOwn(MAPS, mapId)) return;
    prefetchPhotos();
    const map = buildMap(mapId);
    mapTimer = setTimeout(() => { ready = { id: mapId, map, world: createWorld(map) }; }, 50);
  }, 1500);
}
function stopReady() { stopWarm?.(); stopWarm = null; clearTimeout(mapTimer); chosen = null; }

function endGame() {
  pendingGame = null;
  if (!game) return;
  input.unlock();
  game.dispose();
  renderer.release();
  game = null; gameMatch = null;
}

function goHome(room = null) {
  endGame();
  stopReady();
  lobby = null;
  ui.setHomeRoom(room);
  sleepy(null);
  ui.connection(null);
  setRoomInUrl(null);
  ui.screen('home');
  ui.announceHats(); // whoever left keeps what he has earned
}

/** Text on the title screen while connecting. A server that nobody has used for a while needs up to a minute to start. */
const AWAKE = 'Server se probouzí, vydrž. Může to trvat i minutu…';
let sleepTimer = 0;
function sleepy(text) {
  clearTimeout(sleepTimer);
  ui.homeStatus(text);
  if (text) sleepTimer = setTimeout(() => ui.homeStatus(AWAKE), 3500);
}

/** Other clothes or new sums for the others, a moment later: somebody trying hats on sends only the last one. */
let lookTimer = 0, sentLook = '', hatsDue = false, resultShown = false;
function tellHats() { if (hatsDue && resultShown) { hatsDue = false; setTimeout(() => ui.announceHats(), 1800); } }
function sendLook() {
  clearTimeout(lookTimer);
  lookTimer = setTimeout(() => {
    const hunting = game && game.R?.phase !== 'matchEnd'; // the sums change all the time then; the others see them at the end
    const look = { hat: ui.profile.wearing(), card: hunting ? undefined : ui.profile.card() }, text = JSON.stringify(look);
    if (!net.connected || text === sentLook) return;
    sentLook = text;
    net.send({ t: 'look', ...look });
  }, 400);
}
ui.profile.onChange(sendLook);

const net = createNet({
  welcome(msg, again) {
    sleepy(null);
    ui.connection(null);
    setRoomInUrl(msg.room);
    if (again || notified) ui.toast('Jsi zase ve hře.', 'info');
    notified = false;
  },
  hello: () => ({ hat: ui.profile.wearing(), card: ui.profile.card() }),
  cards(msg) { ui.cards(msg.list); },
  /** The own numbers of the running match; the last ones come with its end. */
  mine(msg) { if (ui.profile.record(msg)) { hatsDue = true; sendLook(); tellHats(); } },
  lobby(msg) {
    lobby = msg;
    setHats(msg.players);
    ui.lobby(msg, net.id);
    if (msg.state === 'lobby') { const was = game; endGame(); ui.screen('lobby'); if (was) ui.announceHats(); getReady(msg.settings); }
  },
  game(msg) {
    if (game && gameMatch === msg.match) return; // reconnected to the running match
    endGame();
    stopReady();
    ui.screen('loading');
    load(msg).catch((e) => {
      console.error(e);
      ui.toast('Mapu se nepodařilo načíst. Zkus stránku obnovit.', 'error');
    });
  },
  R: route, C: route, W: route, S: route, ev: route,
  err(msg) {
    audio.play('denied');
    if (!msg.fatal) { ui.toast(msg.m, 'error'); return; }
    goHome(/pln[ýá]/.test(msg.m) ? wantedRoom : null); // somebody may leave: keep the invitation
    ui.homeStatus(msg.m, 'error');
  },
  lost(was, tries) {
    if (!lobby && !game && !pendingGame) { sleepy(AWAKE); return; }
    ui.connection(!was && tries >= 4 ? 'Server neodpovídá, zkouším to dál… Zkontroluj internet.' : 'Spojení vypadlo, připojuji znovu…');
    notified = true;
  },
});

/** Shows the progress and lets the browser draw it before the next step blocks the page. */
function progress(pct, text) {
  ui.loading?.(pct, text);
  return new Promise((resolve) => {
    // Frames stop in a hidden tab, so a timer goes on without them.
    const timer = setTimeout(resolve, 60);
    requestAnimationFrame(() => setTimeout(() => { clearTimeout(timer); resolve(); }, 0));
  });
}

/** Builds the match step by step. Gives up quietly when another match or the lobby came in between. */
async function load(msg) {
  const mine = pendingGame = { queue: [] }, stale = () => pendingGame !== mine;
  let mapView = null, next = null;
  const discard = () => { if (next) next.dispose(); else mapView?.dispose(); };
  try {
    await progress(0.05, 'Rozkládám mapu…');
    if (stale()) return;
    const made = ready?.id === msg.map ? ready : null; // used once: a match may change its own map
    ready = null;
    const map = made?.map ?? buildMap(msg.map);
    await progress(0.2, 'Stavím svět…');
    if (stale()) return;
    const world = made?.world ?? createWorld(map), scene = new THREE.Scene();
    await progress(0.3, 'Sázím stromy a sypu sníh…');
    if (stale()) return;
    mapView = await createMapView(map, scene, { quality: ui.settings.quality });
    await progress(0.65, 'Krmím zvířata…');
    if (stale()) { discard(); return; }
    next = createGame({ map, world, scene, mapView, renderer, ui, audio, net, input, models, createFx, createMapView });
    await progress(0.75, 'Mažu zbraně…');
    if (stale()) { discard(); return; }
    // The sky for reflections and the photographed surfaces; a slow connection does not hold up the match, it arrives later.
    const sky = addEnvLight(renderer.gl, next.scene, mapView, msg.map).catch((e) => console.warn('sky:', e.message));
    await Promise.race([Promise.all([sky, mapView.ready]), new Promise((resolve) => setTimeout(resolve, 4000))]);
    if (stale()) { discard(); return; }
    // Compiles the shaders for this map's light and fog.
    const endWarm = renderer.beginWarm();
    try { await models.preload(renderer.gl, next.scene, next.camera, (pct) => ui.loading?.(0.75 + pct * 0.2, 'Mažu zbraně…')); } finally { endWarm(); }
    // Everybody's own clothes, the player's too: a replay and the podium show them, and that is no time to build them.
    for (const p of mine.queue.findLast((x) => x.t === 'R')?.players ?? []) {
      const model = models.createHunter({ color: colorOf(p.team), name: String(p.name) });
      dress(models, model, p.id);
      model.dispose();
      await progress(0.96, 'Oblékám lovce…');
      if (stale()) { discard(); return; }
    }
    await progress(0.97, 'Startuju kachnomobil…');
    if (stale()) { discard(); return; }
  } catch (e) {
    if (!stale()) pendingGame = null;
    discard();
    throw e;
  }
  game = next; gameMatch = msg.match;
  pendingGame = null;
  for (const m of mine.queue) route(m);
  lookRound(game);
  ui.loading?.(1, '');
  ui.screen('game');
  renderer.settle(4);
  input.clearPresses(); // mouse movement from the lobby must not turn the view
  if (!game.menuOpen) input.lock();
}

/**
 * A few whole pictures in all directions behind the loading screen: whatever the graphics driver leaves for the first real use happens here and not when
 * somebody first turns his head. A slow machine draws fewer of them.
 */
const ROUND = 8, ROUND_MS = 500;
function lookRound(g) {
  if (document.hidden) return;
  const { yaw, pitch } = g.body, from = performance.now();
  for (let i = 1; i <= ROUND && performance.now() - from < ROUND_MS; i++) { g.look(yaw + i * Math.PI * 2 / ROUND, 0); g.frame(1 / 60, true, true); }
  g.look(yaw, pitch);
}

function route(m) {
  if (!game) {
    if (pendingGame) pendingGame.queue.push(m);
    else if (m.t === 'ev') lobbyEvents(m.l);
    return;
  }
  if (m.t === 'S') { game.onS(m); if (m.shots.length && !document.hidden) game.onShots(m.ts, m.shots); }
  else if (m.t === 'R') game.onR(m);
  else if (m.t === 'C') game.carcasses.setList(m.list);
  else if (m.t === 'W') game.actors.setWild(m.list);
  else if (m.t === 'ev') game.onEvents(document.hidden ? m.l.filter(isLasting) : m.l);
}

/** While the tab is hidden only events with a lasting result are handled, so nothing piles up. */
const LASTING = new Set(['spawn', 'push', 'boom', 'projend', 'stick', 'dmg', 'hold', 'bought', 'chat', 'msg', 'truckhit', 'specialend', 'howl', 'spot', 'gads', 'gad']);
const isLasting = (e) => LASTING.has(e.t);

function lobbyEvents(list) {
  for (const e of list) {
    if (e.t === 'chat') ui.chat({ name: e.name, m: e.m, team: lobby?.players.find((p) => p.id === e.id)?.team });
    else if (e.t === 'msg') ui.toast(e.m, 'info');
    else if (e.t === 'quack') audio.play('quack');
  }
}

let wantedRoom = null;
const connect = (name, room) => { notified = false; wantedRoom = room; sleepy('Připojuji se…'); net.connect(name, room); };
ui.on('create', ({ name }) => { net.forget(); connect(name, null); });
ui.on('join', ({ name, room }) => connect(name, room.trim().toUpperCase()));
ui.on('team', ({ team }) => net.send({ t: 'team', team }));
ui.on('settings', (s) => net.send({ t: 'settings', ...s }));
ui.on('start', () => net.send({ t: 'start' }));
ui.on('end', () => net.send({ t: 'end' }));
ui.on('leave', () => { net.leave(); net.forget(); goHome(); });
ui.on('buy', ({ kind, id, slot }) => net.send({ t: 'buy', kind, id, slot }));
ui.on('sell', ({ slot, arm }) => net.send({ t: 'sell', slot, arm }));
ui.on('species', ({ s }) => net.send({ t: 'species', s }));
ui.on('chat', ({ m }) => net.send({ t: 'chat', m }));
ui.on('resume', () => { if (!game) return; game.setPaused(false); if (!game.menuOpen) input.lock(); });
ui.on('setting', ({ key, value }) => {
  if (key === 'volume') audio.setVolume(value);
  if (key === 'music') audio.setMusicVolume?.(value);
  if (key === 'quality') renderer.setQuality(value); // the map view follows it
});

// The animals' weapon shop, unless the UI brings its own.
installMarket(ui, document.getElementById('ui'), {
  emit: (event, data) => net.send({ t: event, ...data }),
  resume: () => { if (game && !game.menuOpen) input.lock(); },
});

// Free-for-all and co-op on top of a UI that knows two teams.
installModes(ui, document.getElementById('ui'), { emit: (event, data) => net.send({ t: event, ...data }), myId: () => net.id, host: () => lobby?.host });

installReplay(ui, document.getElementById('ui'), () => game?.R?.players ?? []);
installFinale(ui, document.getElementById('ui'), () => game?.podium);
// New hats are told with the result, which comes after the replay.
const { matchEnd } = ui;
ui.matchEnd = (R, id) => { matchEnd(R, id); resultShown = !!R; tellHats(); };

// Laptops often give the browser the weak one of their two graphics cards.
ui.gpuHint(renderer.gpu);

const room = params.get('room');
if (room) ui.setHomeRoom(room.toUpperCase());

window.addEventListener('pointerdown', () => audio.unlock());
window.addEventListener('keydown', (e) => {
  audio.unlock();
  // Without a pointer lock (menus, headless tests) Escape has to toggle the pause itself.
  if (e.code === 'Escape' && game && !input.locked && !ui.isTyping()) {
    if (ui.isShopOpen() || ui.isAnimalShopOpen?.()) game.toggleShop();
    else if (ui.isSpeciesOpen()) game.toggleSpecies();
    // Some browsers also deliver the Escape that ended the lock; it must not close the menu it has just opened.
    else if (game.R?.phase !== 'matchEnd' && performance.now() - input.lostAt > 300) { game.setPaused(!game.paused); if (!game.paused) input.lock(); }
  }
});
window.addEventListener('click', () => { if (game && !game.menuOpen) input.lock(); });
// Ctrl+W, F5 and the back button would throw the player out of the match: the browser asks first.
window.addEventListener('beforeunload', (e) => { if (game && !autotest) { e.preventDefault(); e.returnValue = true; } });
let ctrlTold = false;
window.addEventListener('keydown', (e) => {
  if (ctrlTold || e.code !== 'ControlLeft' || !game || game.menuOpen) return;
  ctrlTold = true;
  ui.toast('Krčí se klávesou C. Pozor, Ctrl+W by hru zavřelo!', 'info');
});

const refreshRate = createRefresh();
let skipped = 0, warned = false;
function loop(now) {
  requestAnimationFrame(loop);
  const every = frameSkip(refreshRate(now), ui.settings.limitFps ? 60 : 0);
  if (++skipped < every) return;
  skipped = 0;
  const dt = Math.max(0, (now - lastFrame) / 1000);
  lastFrame = now;
  if (!game) return;
  renderer.measure(dt, game.R?.phase !== 'live');
  if (!warned && renderer.trouble && renderer.gpu.kind !== 'software') {
    warned = true;
    ui.toast('Notebook nestíhá. Zapoj nabíječku a zavři ostatní programy a karty.', 'info');
  }
  game.frame(dt, true);
}
requestAnimationFrame(loop);
// Animation frames stop in a background tab; this keeps the player in the room.
setInterval(() => { net.tick(); game?.heartbeat(); }, 250);

window.__game = {
  net, renderer, input, ui, audio,
  get game() { return game; },
  get me() { return game?.me ?? null; },
  get world() { return game?.world ?? null; },
  get body() { return game?.body ?? null; },
  get stats() {
    const { render, memory } = renderer.gl.info;
    return { fps: renderer.fps, pixelRatio: renderer.pixelRatio, calls: render.calls, triangles: render.triangles, geometries: memory.geometries, textures: memory.textures };
  },
  look: (yaw, pitch) => game?.look(yaw, pitch),
};
