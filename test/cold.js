// Cold start with a throttled server process (Linux, root, cgroup v1 or v2 cpu controller), as after the host woke it up.
// node test/cold.js [cpu=0.1] [map=bay] [runs=1]
// Times in ms since the process start: listening, page served, in the lobby, the click on start (as soon as the lobby is there), first snapshot; the longest
// silence of a server that is asked all the time, until 25 s after the start.
import { spawn } from 'node:child_process';
import { readFileSync, rmdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { fileURLToPath, pathToFileURL } from 'node:url';
import WebSocket from 'ws';
import { limit } from './load.js';

const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

async function run(cpu, map) {
  const port = await new Promise((r) => { const s = createServer().listen(0, () => { const { port: p } = s.address(); s.close(() => r(p)); }); });
  const group = cpu > 0 ? limit(cpu) : null, entry = fileURLToPath(new URL('../server/index.js', import.meta.url));
  const t0 = performance.now(), at = () => Math.round(performance.now() - t0);
  const server = spawn('sh', ['-c', `${group ? `echo $$ > ${group.dir}/cgroup.procs; ` : ''}exec "$0" "$@"`, process.execPath, entry], { env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'ignore', 'inherit'] });
  const url = `http://127.0.0.1:${port}`, out = {};
  const used = () => { const f = readFileSync(`/proc/${server.pid}/stat`, 'utf8').split(' '); return (Number(f[13]) + Number(f[14])) * 10; };
  try {
    for (;;) { try { if ((await fetch(`${url}/healthz`)).ok) break; } catch { await sleep(5); } }
    out.listening = at(); out.cpuThen = used();
    await (await fetch(`${url}/`)).text();
    out.page = at();
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), pongs = [];
    await new Promise((r, j) => { ws.once('open', r); ws.once('error', j); });
    let clicked = 0;
    const playing = new Promise((r) => {
      ws.on('message', (d, bin) => {
        if (bin) { if (clicked) r(); return; }
        const m = JSON.parse(d);
        if (m.t === 'pong') pongs.push(performance.now());
        if (m.t === 'lobby' && !out.lobby) out.lobby = at();
      });
    });
    ws.send(JSON.stringify({ t: 'hello', name: 'A' }));
    while (!out.lobby) await sleep(2);
    const ask = setInterval(() => ws.send('{"t":"ping","c":1}'), 20);
    ws.send(JSON.stringify({ t: 'settings', settings: { map } }));
    clicked = performance.now();
    ws.send(JSON.stringify({ t: 'start' }));
    await playing;
    out.firstMatch = Math.round(performance.now() - clicked);
    await sleep(Math.max(1000, 25000 - at()));
    clearInterval(ask);
    const gaps = pongs.slice(1).map((p, i) => [Math.round(p - pongs[i]), Math.round(pongs[i] - t0)]).sort((a, b) => b[0] - a[0]);
    out.pauses = gaps.slice(0, 4).map(([g, t]) => `${g} (at ${t})`).join(', ');
    out.cpu = used();
    out.rss = Math.round(Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${server.pid}/status`, 'utf8'))[1]) / 1024);
    ws.close();
  } finally {
    const gone = new Promise((r) => { server.once('exit', r); });
    server.kill('SIGKILL');
    await gone;
    if (group) { await sleep(200); rmdirSync(group.dir); }
  }
  console.log(map, JSON.stringify(out));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && !process.env.NODE_TEST_CONTEXT) {
  const [cpu = '0.1', map = 'bay', runs = '1'] = process.argv.slice(2);
  for (let i = 0; i < Number(runs); i++) await run(Number(cpu), map);
}
