// Entry point: HTTP for the built client, WebSocket at /ws for the game.
import { createServer } from 'node:http';
import { randomInt } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { NET_HZ } from '../shared/defs.js';
import { createWorld } from '../shared/world.js';
import { isObj, takeToken, text } from './protocol.js';
import { Room } from './room.js';
import { loadStatic } from './static.js';

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ'; // no I, L, O
const MAX_ROOMS = 40;
const MAX_SOCKETS = 200;
const HELLO_TIME = 10_000;
const HEARTBEAT = 5_000;
const MAX_MISSED = 3;
const MSG_RATE = 150, MSG_BURST = 400; // messages per second and socket

/**
 * Options: port, host, distDir, buildMap (id -> map data; tests inject their own), log.
 * Resolves to {port, rooms, close()}.
 */
export async function start({ port = 3000, host = '0.0.0.0', distDir = fileURLToPath(new URL('../dist', import.meta.url)), buildMap, log = console.error } = {}) {
  buildMap ??= (await import('../shared/maps/index.js')).buildMap;
  const worlds = new Map(); // maps never change, so all rooms share one world per map
  const getWorld = (id) => {
    if (!worlds.has(id)) worlds.set(id, createWorld(buildMap(id)));
    return worlds.get(id);
  };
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
  const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 16 * 1024, perMessageDeflate: false });

  function newRoom() {
    let code;
    do { code = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); } while (rooms.has(code));
    const room = new Room({ code, now, getWorld, log });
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
      room = typeof m.room === 'string' ? rooms.get(m.room.trim().toUpperCase()) : null;
      if (!room) { fatal(ws, 'Taková místnost neexistuje. Zkontroluj kód nebo založ novou.'); return; }
    }
    const { player, error } = room.join(ws, text(m.name, 16), m.token);
    if (error) { fatal(ws, error); return; }
    ws.room = room;
    ws.player = player;
  }

  wss.on('connection', (ws, req) => {
    req.socket.setNoDelay(true);
    ws.on('error', () => {}); // `close` always follows
    if (wss.clients.size > MAX_SOCKETS) { fatal(ws, 'Server je plný, zkus to za chvíli.'); return; }
    ws.room = ws.player = null;
    ws.missed = 0;
    ws.bucket = {};
    const helloTimer = setTimeout(() => { if (!ws.room) ws.terminate(); }, HELLO_TIME);

    ws.on('message', (data, binary) => {
      if (binary || !takeToken(ws.bucket, now(), MSG_RATE, MSG_BURST)) return;
      try {
        const m = JSON.parse(data);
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
    ws.on('close', () => {
      clearTimeout(helloTimer);
      try { ws.room?.disconnect(ws.player, ws); } catch (e) { log('disconnect failed', e); }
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

  return {
    port: http.address().port,
    rooms,
    close() {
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
  const server = await start({ port: Number(process.env.PORT) || 3000 });
  console.log(`Listening on port ${server.port}`);
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => { await server.close(); process.exit(0); });
}
