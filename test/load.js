// Load test with a throttled server process (Linux, root, cgroup v1 or v2 cpu controller).
// node test/load.js [map=city] [seconds=60] [cpu=0.1] [clients=8] [brawl|-] [bots=0] [mode=teams] [wave]     cpu=0 means no limit
// bots: players controlled by the server, on top of the clients, e.g. `node test/load.js jungle 60 0.1 2 - 6`
// brawl: animals are dropped next to a hunter every 4 s, so that blades, chainsaws and pitchforks never rest
// EVENTS=all: a random event in every round
// The server runs with a small harness that keeps hunters alive and the round going, so the fighting never stops,
// and reports its own event loop delay.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { fileURLToPath, pathToFileURL } from 'node:url';

const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
const pct = (list, p) => { const s = [...list].sort((a, b) => a - b); return Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? NaN); };
const spread = (list) => `p50 ${pct(list, 0.5)}  p95 ${pct(list, 0.95)}  p99 ${pct(list, 0.99)}  max ${pct(list, 1)} ms`;

/** A cgroup with a 100 ms period. Returns {dir, stat()} */
export function limit(cpu) {
  const v1 = existsSync('/sys/fs/cgroup/cpu'), dir = `${v1 ? '/sys/fs/cgroup/cpu' : '/sys/fs/cgroup'}/game-night-load-${process.pid}`;
  mkdirSync(dir);
  if (v1) { writeFileSync(`${dir}/cpu.cfs_period_us`, '100000'); writeFileSync(`${dir}/cpu.cfs_quota_us`, String(Math.round(cpu * 100000))); } else writeFileSync(`${dir}/cpu.max`, `${Math.round(cpu * 100000)} 100000`);
  return { dir, stat: () => readFileSync(`${dir}/cpu.stat`, 'utf8').trim().split('\n').join(', ') };
}

/** Co-op: stays in one wave (the last by default) with as many animals as there can be. */
function holdWave(game) {
  const m = game.match, want = Number(process.env.WAVE) || 6;
  if (m.round !== want) { Object.assign(m, { round: want, phase: 'prep', endsAt: game.now }); return; }
  const boss = game.wildlife.get(m.bossId);
  if (boss) boss.hp = Math.max(boss.hp, boss.maxHp * 0.3);
  if (m.queue.length < 5) for (const [species, arm] of [['wolf'], ['boar', 'nailgun'], ['bear', 'chainsaw'], ['duck'], ['wolf']]) m.queue.push({ species, arm, orders: 'hunt' });
  m.have = 0; m.need = 1000; m.shopHp = 100;
  for (const p of game.players.values()) if (p.st === 'down') p.downUntil = game.now + 15000;
}

/** Runs inside the limited process. */
async function serve() {
  const { start } = await import('../server/index.js');
  const { monitorEventLoopDelay } = await import('node:perf_hooks');
  const server = await start({ port: Number(process.env.PORT), prebuild: true });
  let brawlAt = 0;
  const loop = monitorEventLoopDelay({ resolution: 20 });
  setInterval(() => {
    for (const { game } of server.rooms.values()) {
      if (game?.match.phase !== 'live') continue;
      if (!loop.enabled) { loop.enabled = true; loop.enable(); }
      game.match.endsAt = game.now + 100_000;
      if (game.mode.id === 'coop') holdWave(game);
      if (process.env.BRAWL && game.now > brawlAt) {
        brawlAt = game.now + 4000;
        const prey = [...game.players.values()].filter((p) => p.role === 'hunter' && p.st === 'alive');
        for (const p of game.players.values()) {
          const h = prey[p.id % (prey.length || 1)];
          if (h && p.role === 'animal' && p.st === 'alive') game.place(p, [h.pos[0] + 1.5, h.pos[1] + 0.3, h.pos[2] + (p.id % 3)], p.yaw);
        }
      }
      for (const p of game.players.values()) {
        if (p.role === 'animal') { p.lives = 5; if (p.arms.length < 5) p.arms = ['machete', 'pitchfork', 'chainsaw', 'nailgun', 'bat'].slice(p.id % 3); }
        else if (p.st === 'alive') { p.hp = p.maxHp; p.money = 5000; for (const id of ['dynamite', 'c4', 'mine', 'egg']) p.ammo[id] = 3; if (p.guns.length < 7) p.guns.push('ak', 'dynamite', 'c4', 'mine', 'egg'); p.ammo.ak = 90; }
      }
    }
  }, 100);
  process.once('SIGTERM', async () => {
    const ms = (n) => (n / 1e6).toFixed(0);
    console.log(`event loop delay (20 ms timer): p50 ${ms(loop.percentile(50))}  p95 ${ms(loop.percentile(95))}  p99 ${ms(loop.percentile(99))}  max ${ms(loop.max)} ms`);
    await server.close();
    process.exit(0);
  });
}

async function main([map = 'city', seconds = '60', cpu = '0.1', count = '8', brawl = '', inner = '0', mode = 'teams', wave = '']) {
  const { Bot } = await import('./bot.js');
  const { buildMap } = await import('../shared/maps/index.js');
  const port = await new Promise((r) => { const s = createServer().listen(0, () => { const { port: p } = s.address(); s.close(() => r(p)); }); });
  const group = Number(cpu) > 0 ? limit(Number(cpu)) : null;
  const entry = fileURLToPath(new URL('./load.js', import.meta.url));
  const t0 = performance.now();
  const server = spawn('sh', ['-c', `${group ? `echo $$ > ${group.dir}/cgroup.procs; ` : ''}exec "$0" "$@"`, process.execPath, ...(process.env.NODE_FLAGS?.split(' ') ?? []), entry, 'serve'], { env: { ...process.env, PORT: String(port), BRAWL: brawl === '-' ? '' : brawl, WAVE: wave }, stdio: ['ignore', 'inherit', 'inherit'] });
  const url = `http://127.0.0.1:${port}`, bots = [];
  const usage = () => { const f = readFileSync(`/proc/${server.pid}/stat`, 'utf8').split(' '); return (Number(f[13]) + Number(f[14])) * 10; }; // ms of CPU
  const system = () => Number(readFileSync(`/proc/${server.pid}/stat`, 'utf8').split(' ')[14]) * 10;
  const rss = () => Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${server.pid}/status`, 'utf8'))[1]) / 1024;
  const peak = () => Number(/VmHWM:\s+(\d+)/.exec(readFileSync(`/proc/${server.pid}/status`, 'utf8'))[1]) / 1024;
  try {
    for (;;) { try { if ((await fetch(`${url}/healthz`)).ok) break; } catch { await sleep(10); } }
    console.log(`listening after ${Math.round(performance.now() - t0)} ms, ${usage()} ms CPU`);
    await sleep(12000); // the maps are being built
    bots.push(new Bot({ url, name: 'Bot 1', buildMap }));
    await bots[0].ready;
    for (let i = 2; i <= Number(count); i++) bots.push(new Bot({ url, room: bots[0].room, name: `Bot ${i}`, buildMap }));
    await Promise.all(bots.map((b) => b.ready));
    bots[0].send({ t: 'settings', map, mode, events: process.env.EVENTS });
    for (let i = 0; i < Number(inner); i++) bots[0].send({ t: 'bot', team: i % 2 ? 'A' : 'B', add: true });
    await sleep(300);
    const t1 = performance.now();
    bots[0].send({ t: 'start' });
    while (!bots[0].arrivals.length) await sleep(2);
    console.log(`map ${map}: first snapshot ${Math.round(performance.now() - t1)} ms after start`);
    while (bots[0].R?.phase !== 'live') await sleep(50);
    for (const b of bots) { b.arrivals.length = b.rtts.length = b.bytes = 0; b.types = {}; }
    const before = usage(), kernel = system(), lag = [], from = performance.now();
    const stat0 = group?.stat();
    const probe = setInterval(async () => { const t = performance.now(); try { await fetch(`${url}/healthz`); lag.push(performance.now() - t); } catch { /* closing */ } }, 250);
    await sleep(Number(seconds) * 1000);
    clearInterval(probe);
    const wall = (performance.now() - from) / 1000;
    const gaps = bots.flatMap((b) => b.arrivals.slice(1).map((a, i) => a[0] - b.arrivals[i][0]));
    const ticks = bots[0].arrivals.slice(1).map((a, i) => a[1] - bots[0].arrivals[i][1]);
    const late = bots.flatMap((b) => { const d = b.arrivals.map((a) => a[0] - a[1]), m = Math.min(...d); return d.map((x) => x - m); });
    console.log(`server CPU ${((usage() - before) / wall).toFixed(1)} ms/s (${((system() - kernel) / wall).toFixed(1)} of it in the kernel), RSS ${rss().toFixed(0)} MB, peak ${peak().toFixed(0)} MB, down ${(bots.reduce((n, b) => n + b.bytes, 0) / bots.length / wall / 1024).toFixed(1)} KB/s per client`);
    const types = {};
    for (const b of bots) for (const [k, n] of Object.entries(b.types)) types[k] = (types[k] ?? 0) + n / bots.length / wall;
    console.log(`bytes/s per client by type:  ${Object.entries(types).sort((a, b) => b[1] - a[1]).filter(([, n]) => n >= 1).map(([k, n]) => `${k} ${n.toFixed(0)}`).join('  ')}`);
    console.log(`snapshot interval at client: ${spread(gaps)}`);
    console.log(`server tick interval:        ${spread(ticks)}  (${(ticks.length / wall).toFixed(1)} Hz)`);
    console.log(`snapshot lateness:           ${spread(late)}`);
    console.log(`message round trip:          ${spread(bots.flatMap((b) => b.rtts))}`);
    console.log(`HTTP round trip:             ${spread(lag)}`);
    if (process.env.THREADS) { const { readdirSync } = await import('node:fs'); console.log('ms of CPU per thread since the start:', readdirSync(`/proc/${server.pid}/task`).map((t) => { const f = readFileSync(`/proc/${server.pid}/task/${t}/stat`, 'utf8'); const q = f.slice(f.lastIndexOf(')') + 2).split(' '); return `${f.slice(f.indexOf('(') + 1, f.lastIndexOf(')'))} ${(Number(q[11]) + Number(q[12])) * 10}`; }).join('  ')); }
    if (group) console.log(`cgroup before: ${stat0}\ncgroup after:  ${group.stat()}`);
    const sum = {};
    for (const b of bots) for (const k of ['shots', 'throws', 'poops', 'specials', 'drove', 'swings', 'nails', 'sawn', 'tosses']) sum[k] = (sum[k] ?? 0) + b.stats[k];
    const { sold, kills, downs, booms } = bots[0].stats, R = bots[0].R;
    console.log('activity', JSON.stringify({ ...sum, sold, kills, downs, booms, round: R.round, score: R.score }));
    console.log('errors', JSON.stringify([...new Set(bots.flatMap((b) => b.errors))]));
  } finally {
    for (const b of bots) b.close();
    const gone = new Promise((r) => { server.once('exit', r); });
    const t = performance.now();
    server.kill('SIGTERM');
    console.log('exit code', await gone, `${Math.round(performance.now() - t)} ms after SIGTERM`);
    if (group) { await sleep(200); rmdirSync(group.dir); }
  }
}

// `node --test` also loads this file: stay silent and succeed.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && !process.env.NODE_TEST_CONTEXT) await (process.argv[2] === 'serve' ? serve() : main(process.argv.slice(2)));
