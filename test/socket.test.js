import test from 'node:test';
import assert from 'node:assert/strict';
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
  ws.on('message', (d) => msgs.push(JSON.parse(d)));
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

test('8 bots at 20 Hz for 5 s', async () => {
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
