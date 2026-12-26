import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import { start } from '../server/index.js';
import { Bot } from './bot.js';
import { testMap } from './fixtures.js';

const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
const open = (distDir) => start({ port: 0, host: '127.0.0.1', buildMap: testMap, distDir: distDir ?? '/nonexistent', log: () => {} });

/** Raw client with a promise per awaited message type. */
async function connect(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), msgs = [];
  ws.on('message', (d, binary) => { if (!binary) msgs.push(JSON.parse(d)); });
  ws.on('error', () => {});
  await new Promise((r) => { ws.on('open', r); });
  return {
    ws, msgs,
    send: (m) => ws.send(typeof m === 'string' || Buffer.isBuffer(m) ? m : JSON.stringify(m)),
    async wait(t) {
      for (let i = 0; i < 300; i++) { const m = msgs.find((x) => x.t === t); if (m) return m; await sleep(10); }
      throw new Error(`no ${t}`);
    },
  };
}

test('http: static files, gzip, etag, healthz', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dist-'));
  writeFileSync(join(dir, 'index.html'), `<!doctype html>${'x'.repeat(2000)}`);
  writeFileSync(join(dir, 'main.js'), 'let a = 1;');
  const s = await open(dir);
  try {
    const url = `http://127.0.0.1:${s.port}`;
    const res = await fetch(`${url}/?room=ABCDE`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /text\/html/);
    assert.equal(res.headers.get('content-encoding'), 'gzip');
    assert.match(await res.text(), /doctype/);
    const again = await fetch(url, { headers: { 'if-none-match': res.headers.get('etag') } });
    assert.equal(again.status, 304);
    assert.match((await fetch(`${url}/main.js`)).headers.get('content-type'), /javascript/);
    assert.equal((await fetch(`${url}/../package.json`)).status, 404);
    assert.equal((await (await fetch(`${url}/healthz`)).json()).ok, true);
  } finally { await s.close(); rmSync(dir, { recursive: true }); }
});

test('sockets: junk, unknown room, room code, rejoin, oversized message', async () => {
  const s = await open();
  try {
    const a = await connect(s.port);
    for (const junk of ['', '{', 'null', '[]', '5', '{"t":"start"}', Buffer.from([1, 2, 3])]) a.send(junk);
    a.send({ t: 'hello', name: '  Karel \u0000 with a very long name ', room: null, token: 5 });
    const w = await a.wait('welcome');
    assert.match(w.room, /^[A-HJ-KMNP-Z]{5}$/);
    const { name } = (await a.wait('lobby')).players[0];
    assert.ok(name.startsWith('Karel') && name.length <= 16);

    const lost = await connect(s.port);
    lost.send({ t: 'hello', name: 'x', room: 'QQQQQ', token: null });
    assert.equal((await lost.wait('err')).fatal, true);

    const b = await connect(s.port);
    b.send({ t: 'hello', name: 'Pepa', room: w.room.toLowerCase(), token: null });
    const wb = await b.wait('welcome');
    b.send('x'.repeat(20000));
    await new Promise((r) => { b.ws.on('close', r); });
    const c = await connect(s.port);
    c.send({ t: 'hello', name: 'Pepa', room: w.room, token: wb.token });
    assert.equal((await c.wait('welcome')).id, wb.id);
  } finally { await s.close(); }
});

test('8 bots at full rate for 5 s', async () => {
  const s = await open();
  const bots = [];
  try {
    const url = `http://127.0.0.1:${s.port}`;
    bots.push(new Bot({ url, name: 'Bot 1', buildMap: testMap }));
    await bots[0].ready;
    for (let i = 2; i <= 8; i++) bots.push(new Bot({ url, room: bots[0].room, name: `Bot ${i}`, buildMap: testMap }));
    await Promise.all(bots.map((b) => b.ready));
    const room = s.rooms.get(bots[0].room);
    bots[0].send({ t: 'start' });
    while (!room.game) await sleep(10);
    room.game.match.endsAt = room.clock(); // skip prep
    await sleep(300);

    // Bots share the process, so time the server's own entry points.
    let cpu = 0;
    for (const name of ['step', 'message']) {
      const fn = room[name].bind(room);
      room[name] = (...args) => { const t = performance.now(); const r = fn(...args); cpu += performance.now() - t; return r; };
    }
    for (const b of bots) b.bytes = 0;
    const t0 = performance.now();
    await sleep(5000);
    const seconds = (performance.now() - t0) / 1000;
    const perClient = bots.reduce((n, b) => n + b.bytes, 0) / 8 / seconds;
    console.log(`server room CPU: ${(cpu / seconds).toFixed(1)} ms/s, down per client: ${(perClient / 1024).toFixed(1)} KB/s`);
    assert.ok(cpu / seconds < 100, 'room CPU stays far below one core');
    assert.ok(perClient > 1000);
    assert.ok(room.game, 'still running');
    assert.deepEqual(bots.flatMap((b) => b.errors), []);
  } finally {
    for (const b of bots) b.close();
    await s.close();
  }
});

test('fuzzed messages, a flooding socket and a client that stops reading do not disturb the others', async () => {
  const errors = [];
  const s = await start({ port: 0, host: '127.0.0.1', buildMap: testMap, distDir: '/nonexistent', log: (...a) => errors.push(a) });
  const bots = [];
  try {
    const url = `http://127.0.0.1:${s.port}`;
    bots.push(new Bot({ url, name: 'Bot 1', buildMap: testMap }));
    await bots[0].ready;
    bots.push(new Bot({ url, room: bots[0].room, name: 'Bot 2', buildMap: testMap }));
    const join = async (name) => { const c = await connect(s.port); c.send({ t: 'hello', name, room: bots[0].room, token: null }); await c.wait('welcome'); return c; };
    const [f1, f2, stalled, flood] = [await join('F1'), await join('F2'), await join('Slow'), await join('Flood')];
    const room = s.rooms.get(bots[0].room);
    bots[0].send({ t: 'start' });
    while (!room.game) await sleep(10);
    room.game.match.endsAt = room.clock();
    stalled.ws.pause();

    const r = (list) => list[Math.floor(Math.random() * list.length)];
    const n = () => r([0, 1, -1, 5, 100, 1e9, 0.5, null, 'x', -0, Math.random() * 60]);
    const v = () => r([[n(), n(), n()], [Math.random() * 40, 0, Math.random() * 40], [0, 0, -1], [], null, {}]);
    const value = () => r([n(), v(), [v(), v()], r(['ak', 'c4', 'bear', 'primary', 'ability', 'kick', 'truck', 'pounce', 'right', 'unstick', 'revive', 'enter', 'exit', 'pickup', 'throw', 'steal', 'weapon', 'upgrade', 'vest', 'A', '__proto__']), [{ id: 1, part: 'head', n: 1 }], true]);
    const types = ['s', 'tr', 'shoot', 'detonate', 'reload', 'atk', 'atkhit', 'act', 'hold', 'buy', 'species', 'quack', 'chat', 'ping', 'team', 'settings', 'hello', 'start', 'end'];
    const until = performance.now() + 2500;
    while (performance.now() < until) {
      for (const c of [f1, f2]) for (let i = 0; i < 5; i++) c.send({ t: r(types), ...Object.fromEntries(['p', 'v', 'y', 'x', 'r', 'f', 'w', 'o', 'd', 'hits', 'k', 'id', 'a', 'seat', 'on', 'kind', 's', 'st', 'b', 'm', 'c'].map((k) => [k, value()])) });
      if (flood.ws.readyState === 1) for (let i = 0; i < 80; i++) flood.send('{"t":"quack"}');
      await sleep(20);
    }
    const last = bots[1].arrivals.length;
    await sleep(500);
    assert.ok(bots[1].arrivals.length - last >= 7, 'snapshots go on');
    assert.notEqual(flood.ws.readyState, 1, 'the flood was cut off');
    assert.ok(room.game);
    assert.deepEqual(errors, []);
  } finally {
    for (const b of bots) b.close();
    await s.close();
  }
});

test('the real entry point starts, answers behind a proxy and leaves on SIGTERM', async () => {
  const child = spawn(process.execPath, [fileURLToPath(new URL('../server/index.js', import.meta.url))], { env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    const port = await new Promise((resolve, reject) => {
      child.stdout.on('data', (d) => { const m = /port (\d+)/.exec(d); if (m) resolve(m[1]); });
      child.once('exit', () => reject(new Error('exited')));
    });
    const headers = { 'x-forwarded-for': '1.2.3.4', 'x-forwarded-proto': 'https' };
    assert.equal((await fetch(`http://127.0.0.1:${port}/healthz`, { headers })).status, 200);
    for (const path of ['/..%2fpackage.json', '/%2e%2e/server/index.js', '//etc/passwd', '/constructor']) assert.notEqual((await fetch(`http://127.0.0.1:${port}${path}`)).status, 200, path);
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers });
    await new Promise((r) => { ws.on('open', r); });
    ws.on('error', () => {});
    const gone = new Promise((r) => { child.once('exit', r); });
    child.kill('SIGTERM');
    assert.equal(await gone, 0);
  } finally { child.kill('SIGKILL'); }
});

test('maps: the one chosen in the lobby is built before the match starts, the last of several clicks only', async () => {
  const built = [], s = await start({ port: 0, host: '127.0.0.1', buildMap: (id) => { built.push(id); return testMap(id); }, distDir: '/nonexistent', log: () => {} });
  try {
    const a = await connect(s.port);
    a.send({ t: 'hello', name: 'A' });
    await a.wait('welcome');
    for (const map of ['jungle', 'bay', 'mountains']) a.send({ t: 'settings', map });
    await sleep(700);
    assert.deepEqual(built, ['mountains']);
    a.send({ t: 'start' });
    await a.wait('game');
    assert.deepEqual(built, ['mountains']);
    a.ws.terminate();
  } finally { await s.close(); }
});

test('sockets: after a restart of the server everybody finds the old room again, strangers only then', async () => {
  let s = await open();
  const hello = async (m) => { const c = await connect(s.port); c.send({ t: 'hello', ...m }); return c; };
  try {
    const old = await (await hello({ name: 'A', room: null })).wait('welcome'), second = await (await hello({ name: 'B', room: old.room })).wait('welcome');
    await s.close();
    s = await open();
    assert.equal((await (await hello({ name: 'C', room: old.room })).wait('err')).fatal, true); // the link alone opens nothing
    for (const [room, token] of [['12', old.token], [old.room, 'abc'], [{ x: 1 }, old.token], [null, 'x'.repeat(9999)]]) await (await hello({ name: 'X', room, token })).wait(room === null ? 'welcome' : 'err');
    const b = await (await hello({ name: 'B', room: old.room, token: second.token })).wait('welcome');
    const a = await hello({ name: 'A', room: old.room.toLowerCase(), token: old.token }), c = await hello({ name: 'C', room: old.room });
    assert.deepEqual([b.room, (await a.wait('welcome')).room, (await c.wait('welcome')).room], [old.room, old.room, old.room]);
    assert.equal((await c.wait('lobby')).players.length, 3);
  } finally { await s.close(); }
});
