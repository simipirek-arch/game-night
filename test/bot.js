// Headless bot client. CLI: node test/bot.js <url> <room> <count>   e.g. node test/bot.js http://localhost:3000 ABCDE 5
// Bots walk around, shoot or bite the nearest enemy, buy guns and pick a random species.
import { pathToFileURL } from 'node:url';
import WebSocket from 'ws';
import { ANIMALS, ANIMAL_IDS, F, HUNTER, NET_HZ, WEAPONS, WEAPON_IDS } from '../shared/defs.js';
import { createWorld } from '../shared/world.js';

const pick = (list) => list[Math.floor(Math.random() * list.length)];

export class Bot {
  /** url: http(s) or ws(s) address of the server; room: code or null for a new one; buildMap: id -> map data */
  constructor({ url, room = null, name = 'Bot', buildMap }) {
    Object.assign(this, { name, buildMap, room });
    this.pos = [0, 0, 0]; this.vel = [0, 0, 0]; this.yaw = 0; this.grounded = true;
    this.placed = false; this.others = []; this.bytes = 0; this.nextFire = 0; this.nextTurn = 0; this.errors = [];
    this.ws = new WebSocket(url.replace(/^http/, 'ws').replace(/\/$/, '') + '/ws');
    this.ws.on('open', () => this.send({ t: 'hello', name, room, token: null }));
    this.ws.on('message', (d) => { this.bytes += d.length; this.receive(JSON.parse(d)); });
    this.ws.on('error', (e) => this.errors.push(e.message));
    this.ready = new Promise((resolve, reject) => { this.onReady = resolve; this.ws.on('close', () => reject(new Error(this.errors.at(-1) ?? 'closed'))); });
    this.ready.catch(() => {}); // callers that care await it themselves
    this.timer = setInterval(() => this.tick(1 / NET_HZ), 1000 / NET_HZ);
  }

  send(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  close() { clearInterval(this.timer); this.ws.close(); }

  receive(m) {
    if (m.t === 'welcome') { this.id = m.id; this.room = m.room; this.onReady(this); }
    else if (m.t === 'err') this.errors.push(m.m);
    else if (m.t === 'game') this.world = createWorld(this.buildMap(m.map));
    else if (m.t === 'lobby' && m.state === 'lobby') { this.world = null; this.placed = false; }
    else if (m.t === 'R') this.onRound(m);
    else if (m.t === 'S') this.others = m.a;
    else if (m.t === 'ev') for (const e of m.l) this.onEvent(e);
  }

  onRound(R) {
    const before = this.R;
    this.R = R;
    this.me = R.players.find((p) => p.id === this.id);
    if (R.phase !== 'prep' || before?.phase === 'prep') return;
    this.send({ t: 'species', s: pick(ANIMAL_IDS) });
    if (this.me.role === 'hunter') {
      const affordable = WEAPON_IDS.filter((id) => WEAPONS[id].price <= this.me.money && WEAPONS[id].kind === 'hitscan' && !this.me.guns.includes(id));
      if (affordable.length) this.send({ t: 'buy', kind: 'weapon', id: pick(affordable) });
    }
  }

  onEvent(e) {
    if (e.id !== this.id) return;
    if (e.t === 'spawn') { this.pos = [...e.p]; this.vel = [0, 0, 0]; this.yaw = e.yaw; this.placed = true; }
    else if (e.t === 'push') for (let i = 0; i < 3; i++) this.vel[i] += e.v[i];
  }

  /** Nearest actor of the other side; wildlife counts as prey. */
  enemy() {
    const hunter = this.me.role === 'hunter';
    let best = null, dist = Infinity;
    for (const a of this.others) {
      const p = this.R.players.find((q) => q.id === a[0]);
      if (a[0] === this.id || (p ? p.role === this.me.role || p.st !== 'alive' : !hunter)) continue;
      const d = Math.hypot(a[1] - this.pos[0], a[3] - this.pos[2]);
      if (d < dist) { dist = d; best = a; }
    }
    return best && { id: best[0], pos: [best[1], best[2], best[3]], dist };
  }

  tick(dt) {
    if (!this.world || !this.placed || !this.me || (this.me.st !== 'alive' && this.me.st !== 'down')) return;
    const hunter = this.me.role === 'hunter', spec = hunter ? HUNTER : ANIMALS[this.me.species];
    const now = performance.now(), target = this.enemy();
    const frozen = this.me.st === 'down' || (hunter && this.R.phase === 'prep');
    if (target && target.dist < 60) this.yaw = Math.atan2(this.pos[0] - target.pos[0], this.pos[2] - target.pos[2]) + (target.dist < 12 && hunter ? 1.2 : 0);
    else if (now > this.nextTurn) { this.yaw += (Math.random() - 0.5) * 2; this.nextTurn = now + 1500; }

    const speed = frozen ? 0 : spec.walk, k = this.grounded ? 0.4 : 0.05;
    this.vel[0] += (-Math.sin(this.yaw) * speed - this.vel[0]) * k;
    this.vel[2] += (-Math.cos(this.yaw) * speed - this.vel[2]) * k;
    this.vel[1] -= spec.gravity * dt;
    const res = this.world.moveCapsule(this.pos, this.vel, dt, spec);
    this.grounded = res.ground;
    if (res.wall && res.ground) { this.vel[1] = spec.jump; if (Math.random() < 0.1) this.yaw += 1.5; }

    let w = 0;
    if (this.R.phase === 'live' && this.me.st === 'alive' && target && now > this.nextFire) w = this.attack(target, hunter, now);
    this.send({ t: 's', p: this.pos, v: this.vel, y: this.yaw, x: 0, f: this.grounded ? F.GROUND : 0, w });
  }

  attack(target, hunter, now) {
    const o = [this.pos[0], this.pos[1] + 1.5, this.pos[2]];
    const v = [target.pos[0] - o[0], target.pos[1] + 0.6 - o[1], target.pos[2] - o[2]], l = Math.hypot(...v) || 1;
    const d = v.map((x) => x / l);
    if (!hunter) {
      if (target.dist < 3) this.send({ t: 'atk', k: 'primary', o, d });
      this.nextFire = now + 700;
      return 0;
    }
    const id = this.me.guns.at(-1), w = WEAPONS[id];
    if (target.dist > 45 || this.world.blocked(o, [target.pos[0], target.pos[1] + 0.6, target.pos[2]])) return WEAPON_IDS.indexOf(id);
    const hits = Math.random() < 0.25 ? [{ id: target.id, part: 'body', n: Math.ceil(w.pellets / 2) }] : [];
    this.send({ t: 'shoot', w: id, o, d: Array.from({ length: w.pellets }, () => d.map((x) => x + (Math.random() - 0.5) * 0.05)), hits });
    this.nextFire = now + Math.max(60000 / w.rpm, 60) * (w.auto ? 1.2 : 2);
    return WEAPON_IDS.indexOf(id);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [url, room, count = '1'] = process.argv.slice(2);
  if (!url || !room) {
    // `node --test test/` also loads this file: stay silent and succeed.
    if (!process.env.NODE_TEST_CONTEXT) console.log('Usage: node test/bot.js <url> <room> <count>');
  } else {
    const { buildMap } = await import('../shared/maps/index.js');
    for (let i = 1; i <= Number(count); i++) {
      const bot = new Bot({ url, room, name: `Bot ${i}`, buildMap });
      bot.ready.then(() => console.log(`${bot.name} joined ${bot.room}`), () => { console.error(`${bot.name}: ${bot.errors.at(-1) ?? 'disconnected'}`); bot.close(); });
    }
  }
}
