// Entry point: HTTP for the built client, WebSocket at /ws for the game.
import { createServer } from 'node:http';
import { randomInt } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { MAPS, NET_HZ } from '../shared/defs.js';
import { createWorld } from '../shared/world.js';
import { isObj, takeToken, text } from './protocol.js';
import { openPacks } from './pack.js';
import { Room } from './room.js';
import { loadStatic } from './static.js';

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ'; // no I, L, O
const ROOM_CODE = new RegExp(`^[${LETTERS}]{5}$`), TOKEN = /^[0-9a-f]{32}$/;
const MAX_ROOMS = 40;
const MAX_SOCKETS = 200;
const HELLO_TIME = 10_000;
const HEARTBEAT = 5_000;
const STATE = 115, QUOTE = 34;         // s, "
const MAX_MISSED = 3;
const MSG_RATE = 150, MSG_BURST = 400; // messages per second and socket
const MAX_DROPPED = 3000;              // messages over the limit before a flooding socket is closed
const PREBUILD_PAUSE = 700;            // ms between two maps that have to be built
const LOAD_PAUSE = 200, LOAD_AFTER = 600; // the same for maps that are only loaded; before the first one whoever woke the server gets the page
const PREPARE_AFTER = 400;             // ms after a map was chosen in a lobby: somebody clicking through the list gets only the last one
const LEFT = 1000;                     // close code of a client whose player pressed "leave"; a reload or a dropout has another one
const PROXY_IDLE = 120_000;            // keep-alive longer than the hosting proxy's, or it answers 502 now and then

/**
 * Options: port, host, distDir, buildMap (id -> map data; tests inject their own), log,
 * prebuild (get all maps ready soon after listening, so that `start` does not stall a slow host: loaded from the packs of `npm run build`, or built).
 * Resolves to {port, rooms, close()}.
 */
export async function start({ port = 3000, host = '0.0.0.0', distDir = fileURLToPath(new URL('../dist', import.meta.url)), buildMap, log = console.error, prebuild = false } = {}) {
  const packs = buildMap ? null : openPacks(join(distDir, 'maps'), log);
  const builders = async () => { buildMap = (await import('../shared/maps/index.js')).buildMap; };
  if (packs && !packs.ready(Object.keys(MAPS))) await builders(); // they are a lot of code: with good packs they are not even loaded
  const worlds = new Map(); // maps never change, so all rooms share one world per map
  const getWorld = (id) => {
    if (!worlds.has(id)) {
      const map = packs?.load(id) ?? buildMap?.(id);
      if (!map) { builders().catch((e) => log('map builders failed', e)); throw new Error('damaged pack'); } // the next attempt builds it
      worlds.set(id, createWorld(map));
    }
    return worlds.get(id);
  };
  let prepare = () => {};
  const now = () => performance.now();
  const rooms = new Map();
  const serve = loadStatic(distDir);

  const http = createServer((req, res) => {
    if (req.url === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, rooms: rooms.size, clients: wss.clients.size }));
      return;
    }
    serve(req, res);
  });
  http.keepAliveTimeout = PROXY_IDLE;
  http.headersTimeout = PROXY_IDLE + 5000;
  const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 16 * 1024, perMessageDeflate: false, skipUTF8Validation: true });

  function newRoom(code = null) {
    while (code === null || rooms.has(code)) code = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
    const room = new Room({ code, now, getWorld, prepare: (id) => prepare(id), log });
    room.match = randomInt(1e9); // clients that come back after a restart must not take a new match for the one they still show
    rooms.set(code, room);
    return room;
  }

  function fatal(ws, m) {
    ws.send(JSON.stringify({ t: 'err', m, fatal: true }));
    ws.close(1000);
  }

  function hello(ws, m) {
    let room;
    if (m.room === null || m.room === undefined || m.room === '') {
      if (rooms.size >= MAX_ROOMS) { fatal(ws, 'Server je plný, zkus to za chvíli.'); return; }
      room = newRoom();
    } else {
      const code = typeof m.room === 'string' ? m.room.trim().toUpperCase() : '';
      room = rooms.get(code);
      // The server was restarted or everybody was away for too long: whoever was in the room (he has a token) opens it again under the same code,
      // so that the others and the link in the chat find it.
      if (!room && typeof m.token === 'string' && TOKEN.test(m.token) && ROOM_CODE.test(code) && rooms.size < MAX_ROOMS) room = newRoom(code);
      if (!room) { fatal(ws, 'Taková místnost neexistuje. Zkontroluj kód nebo založ novou.'); return; }
    }
    const { player, error } = room.join(ws, text(m.name, 16), m.token, m);
    if (error) { fatal(ws, error); return; }
    ws.room = room;
    ws.player = player;
  }

  wss.on('connection', (ws, req) => {
    req.socket.setNoDelay(true);
    ws.on('error', () => {}); // `close` always follows
    if (wss.clients.size > MAX_SOCKETS) { fatal(ws, 'Server je plný, zkus to za chvíli.'); return; }
    ws.room = ws.player = null;
    ws.missed = ws.dropped = 0;
    ws.bucket = {};
    const helloTimer = setTimeout(() => { if (!ws.room) ws.terminate(); }, HELLO_TIME);

    ws.on('message', (data, binary) => {
      if (!takeToken(ws.bucket, now(), MSG_RATE, MSG_BURST)) {
        if (++ws.dropped > MAX_DROPPED) ws.terminate();
        return;
      }
      if (binary) return;
      try {
        const m = JSON.parse(data[6] === STATE && data[7] === QUOTE ? data.latin1Slice() : data.toString()); // `{"t":"s"`, 30 a second from everybody, has only numbers in it
        if (!isObj(m)) return;
        if (ws.room) { if (ws.player.sock === ws) ws.room.message(ws.player, m); } else if (m.t === 'hello') hello(ws, m);
      } catch (e) {
        if (!(e instanceof SyntaxError)) log('message failed', e);
      }
    });
    ws.on('pong', () => {
      ws.missed = 0;
      if (ws.player) ws.player.ping = Math.round(now() - ws.pingedAt);
    });
    ws.on('close', (code) => {
      clearTimeout(helloTimer);
      try { ws.room?.disconnect(ws.player, ws, code === LEFT); } catch (e) { log('disconnect failed', e); }
    });
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.missed++ >= MAX_MISSED) { ws.terminate(); continue; }
      ws.pingedAt = now();
      ws.ping();
    }
    for (const room of rooms.values()) if (room.game) room.game.dirtyR = true; // carries fresh pings
  }, HEARTBEAT);
  const ticker = setInterval(() => {
    for (const [code, room] of rooms) {
      try { if (!room.step()) rooms.delete(code); } catch (e) { log(`[${code}] step failed`, e); }
    }
  }, 1000 / NET_HZ);

  await new Promise((resolve, reject) => {
    http.once('error', reject);
    http.listen(port, host, resolve);
  });
  // One map at a time with pauses. Loading a pack is quick; a build blocks a slow host for a second or two and the page has to be served meanwhile.
  // While somebody hunts, a map is only built when a lobby has chosen it.
  const pause = buildMap ? PREBUILD_PAUSE : LOAD_PAUSE, queue = prebuild ? Object.keys(MAPS) : [];
  let wanted = null, timer = null;
  const work = () => {
    const hunting = [...rooms.values()].some((r) => r.game?.match.phase === 'live');
    if (!hunting || wanted || !buildMap) {
      const id = wanted ?? queue[0];
      wanted = null;
      if (queue.includes(id)) queue.splice(queue.indexOf(id), 1);
      if (id && !worlds.has(id)) try { getWorld(id); } catch (e) { log(`map ${id} failed`, e); }
    }
    timer = queue.length || wanted ? setTimeout(work, pause).unref() : null;
  };
  prepare = (id) => { // chosen in a lobby: next in line
    if (worlds.has(id)) return;
    wanted = id;
    clearTimeout(timer);
    timer = setTimeout(work, buildMap ? PREPARE_AFTER : 0).unref();
  };
  if (prebuild) timer = setTimeout(work, buildMap ? pause : LOAD_AFTER).unref();

  return {
    port: http.address().port,
    rooms,
    close() {
      clearTimeout(timer);
      clearInterval(heartbeat);
      clearInterval(ticker);
      for (const ws of wss.clients) ws.terminate();
      wss.close();
      http.closeAllConnections();
      return new Promise((resolve) => { http.close(resolve); });
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // One process holds everybody's match: a stray error is logged, not fatal.
  process.on('uncaughtException', (e) => console.error('uncaught', e));
  process.on('unhandledRejection', (e) => console.error('unhandled', e));
  let server;
  try { server = await start({ port: Number(process.env.PORT) || 3000, prebuild: true }); } catch (e) { console.error('cannot start', e); process.exit(1); }
  console.log(`Listening on port ${server.port}`);
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      setTimeout(() => process.exit(0), 2000).unref();
      server.close().finally(() => process.exit(0));
    });
  }
}
