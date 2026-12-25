// Client entry: screens, connection and the main loop. The match itself lives in game/game.js.
import { buildMap } from '../shared/maps/index.js';
import { createUI } from './ui/ui.js';
import { createAudio } from './ui/audio.js';
import { createFx } from './render/fx.js';
import { createMapView } from './render/mapView.js';
import * as models from './render/models.js';
import { createGame } from './game/game.js';
import { createInput } from './game/input.js';
import { createNet } from './game/net.js';
import { createRenderer } from './game/renderer.js';

const params = new URLSearchParams(location.search);
const autotest = params.has('autotest');
const canvas = document.getElementById('game');
const ui = createUI(document.getElementById('ui'));
const audio = createAudio();
const renderer = createRenderer(canvas);
renderer.setQuality(ui.settings.quality);
audio.setVolume(ui.settings.volume);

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

function endGame() {
  pendingGame = null;
  if (!game) return;
  input.unlock();
  game.dispose();
  game = null; gameMatch = null;
}

function goHome() {
  endGame();
  lobby = null;
  ui.setHomeRoom(null);
  setRoomInUrl(null);
  ui.screen('home');
}

const net = createNet({
  welcome(msg, again) {
    setRoomInUrl(msg.room);
    if (again || notified) ui.toast('Jsi zase ve hře.', 'info');
    notified = false;
  },
  lobby(msg) {
    lobby = msg;
    ui.lobby(msg, net.id);
    if (msg.state === 'lobby') { endGame(); ui.screen('lobby'); }
  },
  game(msg) {
    if (game && gameMatch === msg.match) return; // reconnected to the running match
    endGame();
    ui.screen('loading');
    // Let the loading screen appear before the map build blocks the page.
    pendingGame = { queue: [] };
    const mine = pendingGame;
    setTimeout(() => {
      if (pendingGame !== mine) return;
      gameMatch = msg.match;
      game = createGame({ map: buildMap(msg.map), renderer, ui, audio, net, input, models, createFx, createMapView });
      models.preload(renderer.gl, game.scene, game.camera); // compiles the shaders for this map's light and fog
      pendingGame = null;
      for (const m of mine.queue) route(m);
      ui.screen('game');
      input.clearPresses(); // mouse movement from the lobby must not turn the view
      if (!game.menuOpen) input.lock();
    }, 30);
  },
  R: route, C: route, W: route, S: route, ev: route,
  err(msg) {
    ui.toast(msg.m, 'error');
    audio.play('denied');
    if (msg.fatal) goHome();
  },
  lost(was, tries) {
    if (was || tries === 0) ui.toast('Spojení vypadlo, připojuji znovu…', 'error');
    else if (tries % 4 === 0) ui.toast('Server neodpovídá, zkouším to dál…', 'error');
    notified = true;
  },
});

function route(m) {
  if (!game) {
    if (pendingGame) pendingGame.queue.push(m);
    else if (m.t === 'ev') lobbyEvents(m.l);
    return;
  }
  if (m.t === 'S') { game.onS(m); if (m.shots.length && !document.hidden) game.onEvents(m.shots); }
  else if (m.t === 'R') game.onR(m);
  else if (m.t === 'C') game.carcasses.setList(m.list);
  else if (m.t === 'ev') game.onEvents(document.hidden ? m.l.filter(isLasting) : m.l);
}

/** While the tab is hidden only events with a lasting result are handled, so nothing piles up. */
const LASTING = new Set(['spawn', 'push', 'boom', 'projend', 'stick', 'dmg', 'hold', 'bought', 'chat', 'msg', 'truckhit', 'specialend', 'howl']);
const isLasting = (e) => LASTING.has(e.t);

function lobbyEvents(list) {
  for (const e of list) {
    if (e.t === 'chat') ui.chat({ name: e.name, m: e.m, team: lobby?.players.find((p) => p.id === e.id)?.team });
    else if (e.t === 'msg') ui.toast(e.m, 'info');
    else if (e.t === 'quack') audio.play('quack');
  }
}

const connect = (name, room) => { notified = false; net.connect(name, room); };
ui.on('create', ({ name }) => { net.forget(); connect(name, null); });
ui.on('join', ({ name, room }) => connect(name, room.trim().toUpperCase()));
ui.on('team', ({ team }) => net.send({ t: 'team', team }));
ui.on('settings', (s) => net.send({ t: 'settings', ...s }));
ui.on('start', () => net.send({ t: 'start' }));
ui.on('end', () => net.send({ t: 'end' }));
ui.on('leave', () => { net.leave(); net.forget(); goHome(); });
ui.on('buy', ({ kind, id, slot }) => net.send({ t: 'buy', kind, id, slot }));
ui.on('sell', ({ slot }) => net.send({ t: 'sell', slot }));
ui.on('species', ({ s }) => net.send({ t: 'species', s }));
ui.on('chat', ({ m }) => net.send({ t: 'chat', m }));
ui.on('resume', () => { if (!game) return; game.setPaused(false); if (!game.menuOpen) input.lock(); });
ui.on('setting', ({ key, value }) => {
  if (key === 'volume') audio.setVolume(value);
  if (key === 'quality') { renderer.setQuality(value); game?.mapView.setQuality(value); }
});

const room = params.get('room');
if (room) ui.setHomeRoom(room.toUpperCase());

window.addEventListener('pointerdown', () => audio.unlock());
window.addEventListener('keydown', (e) => {
  audio.unlock();
  // Without a pointer lock (menus, headless tests) Escape has to toggle the pause itself.
  if (e.code === 'Escape' && game && !input.locked && !ui.isTyping()) {
    if (ui.isShopOpen()) game.toggleShop();
    else if (ui.isSpeciesOpen()) game.toggleSpecies();
    // Some browsers also deliver the Escape that ended the lock; it must not close the menu it has just opened.
    else if (game.R?.phase !== 'matchEnd' && performance.now() - input.lostAt > 300) { game.setPaused(!game.paused); if (!game.paused) input.lock(); }
  }
});
window.addEventListener('click', () => { if (game && !game.menuOpen) input.lock(); });

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.max(0, (now - lastFrame) / 1000);
  lastFrame = now;
  if (!game) return;
  renderer.measure(dt);
  game.frame(dt, true);
}
requestAnimationFrame(loop);
// Animation frames stop in a background tab; this keeps the player in the room.
setInterval(() => { net.tick(); game?.heartbeat(); }, 250);

window.__game = {
  net, renderer, input, ui,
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
