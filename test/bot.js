// Headless bot client. CLI: node test/bot.js <url> <room> <count>   e.g. node test/bot.js http://localhost:3000 ABCDE 5
// Bots walk around, shoot or bite the nearest enemy, buy guns and explosives, fly, drive the truck, haul carcasses
// to the shop and measure the connection: a realistic load, not good players.
import { pathToFileURL } from 'node:url';
import WebSocket from 'ws';
import { ANIMALS, ANIMAL_IDS, ANIMAL_WEAPONS, ANIMAL_WEAPON_IDS, F, HUNTER, NET_HZ, WEAPONS, WEAPON_IDS } from '../shared/defs.js';
import { createDecoder } from '../shared/snapshot.js';
import { createWorld } from '../shared/world.js';
import { createTruckState, setTruckPose, stepTruck } from '../client/game/truck.js';

const worlds = new Map(); // bots of one process share the maps
const worldOf = (id, buildMap) => { if (!worlds.has(id)) worlds.set(id, createWorld(buildMap(id))); return worlds.get(id); };
const DRIVE_STEPS = Math.round(120 / NET_HZ); // of 1/120 s per tick, like the client

const pick = (list) => list[Math.floor(Math.random() * list.length)];

export class Bot {
  /** url: http(s) or ws(s) address of the server; room: code or null for a new one; buildMap: id -> map data */
  constructor({ url, room = null, name = 'Bot', buildMap }) {
    Object.assign(this, { name, buildMap, room });
    this.pos = [0, 0, 0]; this.vel = [0, 0, 0]; this.yaw = 0; this.grounded = true;
    this.placed = false; this.others = []; this.bytes = 0; this.types = {}; this.nextFire = 0; this.nextTurn = 0; this.errors = [];
    this.truck = createTruckState(); this.driving = false; this.nextAct = 0; this.nextAbility = 0; this.nextSpecial = 0; this.nextPing = 0; this.reverseUntil = 0; this.sawing = false; this.combo = 0; this.arm = 0;
    this.carcasses = []; this.arrivals = []; this.rtts = []; this.stats = { shots: 0, throws: 0, poops: 0, swings: 0, nails: 0, sawn: 0, tosses: 0, specials: 0, drove: 0, sold: 0, kills: 0, downs: 0, booms: 0 };
    const decoder = createDecoder();
    this.ws = new WebSocket(url.replace(/^http/, 'ws').replace(/\/$/, '') + '/ws');
    this.ws.on('open', () => this.send({ t: 'hello', name, room, token: null }));
    this.ws.on('message', (d, binary) => { const m = decoder.decode(binary ? d : String(d)); if (m) { this.count(m, d.length); this.receive(m); } });
    this.ws.on('error', (e) => this.errors.push(e.message));
    this.ready = new Promise((resolve, reject) => { this.onReady = resolve; this.ws.on('close', () => reject(new Error(this.errors.at(-1) ?? 'closed'))); });
    this.ready.catch(() => {}); // callers that care await it themselves
    this.timer = setInterval(() => this.tick(1 / NET_HZ), 1000 / NET_HZ);
  }

  send(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  /** Bytes on the wire per message type, and per event type inside `ev`. */
  count(m, size) {
    const n = size + (size < 126 ? 2 : 4); // with the WebSocket frame header
    this.bytes += n;
    const add = (k, x) => { this.types[k] = (this.types[k] ?? 0) + x; };
    add(m.t, n);
    if (m.t === 'ev') for (const e of m.l) add(`ev.${e.t}`, JSON.stringify(e).length + 1);
  }
  close() { clearInterval(this.timer); this.ws.close(); }

  receive(m) {
    if (m.t === 'welcome') { this.id = m.id; this.room = m.room; this.onReady(this); }
    else if (m.t === 'err') this.errors.push(m.m);
    else if (m.t === 'game') { this.world = worldOf(m.map, this.buildMap); this.arrivals.length = 0; }
    else if (m.t === 'lobby' && m.state === 'lobby') { this.world = null; this.placed = false; }
    else if (m.t === 'R') this.onRound(m);
    else if (m.t === 'S') { this.others = m.wild ? m.a : [...m.a, ...this.others.filter((r) => r[0] >= 100)]; this.tr = m.tr; this.arrivals.push([performance.now(), m.ts]); }
    else if (m.t === 'C') this.carcasses = m.list;
    else if (m.t === 'pong') this.rtts.push(performance.now() - m.c);
    else if (m.t === 'ev') for (const e of m.l) this.onEvent(e);
  }

  onRound(R) {
    const before = this.R, was = this.me;
    this.R = R;
    this.me = R.players.find((p) => p.id === this.id);
    if (this.me && R.truck.owner === this.id !== this.driving) {
      this.driving = !this.driving;
      if (this.driving && this.tr) setTruckPose(this.truck, { p: this.tr.slice(0, 3), yaw: this.tr[3], pitch: this.tr[4], roll: this.tr[5], steer: 0 });
    }
    if (was?.st === 'alive' && this.me.st === 'dead') this.choose(Math.random() < 0.4 ? 'duck' : pick(ANIMAL_IDS));
    if (R.phase !== 'prep' || before?.phase === 'prep') return;
    this.choose(pick(ANIMAL_IDS));
    if (this.me.role === 'animal') {
      const arms = ANIMAL_WEAPON_IDS.slice(1).filter((id) => ANIMAL_WEAPONS[id].price <= this.me.money && !this.me.arms.includes(id));
      if (arms.length) this.send({ t: 'buy', kind: 'arm', id: pick(arms) });
      if (Math.random() < 0.05 && this.me.arms.length > 1) this.send({ t: 'sell', arm: true, slot: 0 });
    } else if (this.me.role === 'hunter') {
      const affordable = WEAPON_IDS.filter((id) => WEAPONS[id].price <= this.me.money && !this.me.guns.includes(id));
      if (affordable.length) this.send({ t: 'buy', kind: 'weapon', id: pick(affordable) }); // full slots: the server replaces one
      const full = this.me.slots.flatMap((id, i) => (id ? [i] : []));
      if (Math.random() < 0.15 && full.length > 1) this.send({ t: 'sell', slot: pick(full) }); // never an empty slot: errors fail the test
    }
  }

  /** In a free-for-all every other one stays a hunter. */
  choose(s) { this.send({ t: 'species', s: this.R.mode === 'ffa' && this.id % 2 ? 'hunter' : s }); }

  onEvent(e) {
    if (e.t === 'sold') this.stats.sold++;
    else if (e.t === 'kill') this.stats.kills++;
    else if (e.t === 'down') this.stats.downs++;
    else if (e.t === 'boom') this.stats.booms++;
    if (e.id !== this.id) return;
    if (e.t === 'spawn') { this.pos = [...e.p]; this.vel = [0, 0, 0]; this.yaw = e.yaw; this.placed = true; }
    else if (e.t === 'saw') this.sawing = e.on;
    else if (e.t === 'push') for (let i = 0; i < 3; i++) this.vel[i] += e.v[i];
  }

  /** Nearest actor of the other side; wildlife counts as prey. */
  enemy() {
    const hunter = this.me.role === 'hunter', solo = this.R.mode === 'ffa';
    let best = null, dist = Infinity;
    for (const a of this.others) {
      const p = this.R.players.find((q) => q.id === a[0]);
      if (a[0] === this.id || (p ? p.role === this.me.role && !solo || p.st !== 'alive' : !hunter)) continue;
      const d = Math.hypot(a[1] - this.pos[0], a[3] - this.pos[2]);
      if (d < dist) { dist = d; best = a; }
    }
    return best && { id: best[0], pos: [best[1], best[2], best[3]], dist };
  }

  /** Hunters with work to do near the truck and the carcasses. Returns a place to walk to or null. */
  errand(now) {
    const act = (m) => { if (now > this.nextAct) { this.nextAct = now + 1000; this.send({ t: 'act', ...m }); } };
    const { map } = this.world, shop = map.shops?.[this.R.zone?.i] ?? map.shop, t = this.tr;
    if (this.me.carry != null) return [shop.x, 0, shop.z];
    const near = (p) => Math.hypot(p[0] - this.pos[0], p[2] - this.pos[2]);
    const c = this.carcasses.filter((x) => x.where === 'ground' && near(x.p) < 25).sort((a, b) => near(a.p) - near(b.p))[0];
    if (c) { if (near(c.p) < 2.5) act({ a: 'pickup', id: c.id }); return c.p; }
    if (t && !this.R.truck.flipped && this.id % 2 && this.R.truck.seats.includes(null) && near(t) < 30) {
      if (near(t) < 4) act({ a: 'enter', seat: this.R.truck.seats.indexOf(null) });
      return t;
    }
    return null;
  }

  drive(now) {
    const s = this.truck, { shop } = this.world.map, target = this.enemy();
    const to = this.carcasses.some((c) => c.where === 'bed') || !target ? [shop.x, 0, shop.z] : target.pos;
    let turn = Math.atan2(s.p[0] - to[0], s.p[2] - to[2]) - s.yaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    if (Math.abs(s.speed) < 0.5 && now > this.reverseUntil + 1500) this.reverseUntil = now + 900;
    const back = now < this.reverseUntil;
    const input = this.me.seat === 0 ? { throttle: back ? -1 : 1, steer: Math.max(-1, Math.min(1, turn * 2)) * (back ? -1 : 1), handbrake: false } : null;
    for (let i = 0; i < DRIVE_STEPS; i++) stepTruck(s, input, 1 / 120, this.world, { engine: this.R.truck.up.engine, flipped: this.R.truck.flipped }, () => {});
    this.send({ t: 'tr', p: s.p, y: s.yaw, x: s.pitch, r: s.roll, v: s.v, st: s.steer, b: s.bump });
    s.bump = 0;
    this.stats.drove++;
  }

  tick(dt) {
    if (performance.now() > this.nextPing) { this.nextPing = performance.now() + 500; this.send({ t: 'ping', c: performance.now() }); }
    if (this.world && this.driving) this.drive(performance.now());
    if (!this.world || !this.placed || !this.me || (this.me.st !== 'alive' && this.me.st !== 'down')) return;
    const hunter = this.me.role === 'hunter', spec = hunter ? HUNTER : ANIMALS[this.me.species];
    const now = performance.now(), target = this.enemy();
    const frozen = this.me.st === 'down' || (hunter && this.R.phase === 'prep');
    const goal = hunter && this.R.phase === 'live' && this.me.seat == null ? this.errand(now) : null;
    if (goal) this.yaw = Math.atan2(this.pos[0] - goal[0], this.pos[2] - goal[2]);
    else if (target && target.dist < 60) this.yaw = Math.atan2(this.pos[0] - target.pos[0], this.pos[2] - target.pos[2]) + (target.dist < 12 && hunter ? 1.2 : 0);
    else if (now > this.nextTurn) { this.yaw += (Math.random() - 0.5) * 2; this.nextTurn = now + 1500; }

    const speed = frozen ? 0 : spec.walk, k = this.grounded ? 0.4 : 0.05;
    this.vel[0] += (-Math.sin(this.yaw) * speed - this.vel[0]) * k;
    this.vel[2] += (-Math.cos(this.yaw) * speed - this.vel[2]) * k;
    this.vel[1] -= spec.gravity * dt;
    const flying = !hunter && spec.fly && this.R.phase === 'live';
    if (flying) {
      this.vel[1] = Math.max(-4, Math.min(4, 7 - (this.pos[1] - this.world.groundAt(this.pos[0], this.pos[2], this.pos[1]))));
      if (target && target.dist < 10 && now > this.nextAbility) this.ability(now);
    } else if (!hunter && target && target.dist < 14 && target.dist > 3 && now > this.nextAbility && this.R.phase === 'live') this.ability(now);
    if (!hunter && this.R.phase === 'live' && this.me.st === 'alive' && target && target.dist < 16 && now > this.nextSpecial) this.special(now, target);
    if (this.me.seat != null) {
      this.pos = this.tr.slice(0, 3); this.pos[1] += 1;
      if (now > this.nextAct && Math.random() < 0.002) { this.nextAct = now + 1000; this.send({ t: 'act', a: 'exit' }); }
    }
    const res = this.me.seat != null ? { ground: true, wall: null } : this.world.moveCapsule(this.pos, this.vel, dt, spec);
    this.grounded = res.ground;
    if (res.wall && res.ground) { this.vel[1] = spec.jump; if (Math.random() < 0.1) this.yaw += 1.5; }

    let w = hunter ? 0 : this.arm;
    if (this.sawing && !(target?.dist < 5)) this.send({ t: 'saw', on: false });
    if (this.R.phase === 'live' && this.me.st === 'alive' && target && now > this.nextFire) w = this.attack(target, hunter, now);
    this.send({ t: 's', p: this.pos, v: this.vel, y: this.yaw, x: 0, f: this.grounded ? F.GROUND : flying ? F.FLY : 0, w });
  }

  ability(now) {
    const { ability } = ANIMALS[this.me.species];
    this.nextAbility = now + ability.cooldown * 1000;
    this.send({ t: 'atk', k: 'ability', o: this.pos, d: [-Math.sin(this.yaw), 0, -Math.cos(this.yaw)] });
    if (ability.type === 'poop') this.stats.poops++;
    if (ability.forward) { this.vel[0] = -Math.sin(this.yaw) * ability.forward; this.vel[2] = -Math.cos(this.yaw) * ability.forward; this.vel[1] = ability.up; this.grounded = false; }
    const t = this.enemy();
    if (ability.dmg && ability.type !== 'poop' && t) setTimeout(() => this.send({ t: 'atkhit', k: ability.type, id: this.R.truck.seats.includes(t.id) ? 'truck' : t.id }), 300);
  }

  special(now, target) {
    const { special } = ANIMALS[this.me.species];
    if (special.type === 'dive' && this.grounded || special.type === 'burrow' && !this.grounded) return;
    this.nextSpecial = now + (special.cooldown + 1 + Math.random() * 4) * 1000;
    this.send({ t: 'atk', k: 'special', o: this.pos, d: [-Math.sin(this.yaw), 0, -Math.cos(this.yaw)] });
    this.stats.specials++;
    if (special.type !== 'dive') return;
    for (let i = 0; i < 3; i++) this.vel[i] = (target.pos[i] - this.pos[i]) / (target.dist || 1) * special.speed * 0.8;
    setTimeout(() => this.send({ t: 'atkhit', k: 'dive', id: target.id }), 400);
  }

  /** Picks a carried weapon for the distance. Returns its index. */
  useArm(target, o, d, now) {
    const near = target.dist < 3.4, fits = this.me.arms.filter((id) => (ANIMAL_WEAPONS[id].type === 'ranged' ? !near : near));
    const id = Math.random() < 0.15 || !fits.length ? 'natural' : pick(fits), w = ANIMAL_WEAPONS[id];
    this.nextFire = now + 700;
    if (this.sawing && id !== 'chainsaw') this.send({ t: 'saw', on: false });
    if (id === 'natural') { if (near) this.send({ t: 'atk', k: 'primary', o, d }); }
    else if (id === 'chainsaw') { if (!this.sawing) { this.send({ t: 'saw', on: true }); this.stats.sawn++; } }
    else if (w.type === 'ranged') {
      if (target.dist > 40) return 0;
      const hits = Math.random() < 0.15 ? [{ id: target.id, part: 'body', n: Math.ceil(w.pellets / 2) }] : [];
      this.send({ t: 'shoot', w: id, o, d: Array.from({ length: w.pellets }, () => d.map((x) => x + (Math.random() - 0.5) * 0.08)), hits });
      this.nextFire = now + 60000 / w.rpm * (w.auto ? 1.2 : 3); this.stats.nails++;
    } else if (w.thrown && Math.random() < 0.3) { this.send({ t: 'toss', o, d }); this.stats.tosses++; }
    else {
      const c = w.combo ? this.combo++ % w.combo.length : 0;
      this.send({ t: 'wind', w: id, c });
      setTimeout(() => this.send({ t: 'swing', w: id, o, d, c }), w.windup * 1000);
      this.nextFire = now + w.cooldown * 1000; this.stats.swings++;
    }
    return ANIMAL_WEAPON_IDS.indexOf(id);
  }

  attack(target, hunter, now) {
    const o = [this.pos[0], this.pos[1] + 1.5, this.pos[2]];
    const v = [target.pos[0] - o[0], target.pos[1] + 0.6 - o[1], target.pos[2] - o[2]], l = Math.hypot(...v) || 1;
    const d = v.map((x) => x / l);
    if (!hunter) {
      return this.arm = this.useArm(target, o, d, now);
    }
    if (this.me.seat === 0) return 0;
    const boom = Math.random() < 0.05;
    const guns = this.me.guns.filter((g) => (WEAPONS[g].cat === 'výbušniny') === boom), id = guns.at(-1) ?? this.me.guns.at(-1), w = WEAPONS[id];
    if (w.kind === 'projectile') {
      this.send({ t: 'shoot', w: id, o, d: [[d[0], d[1] + 0.25, d[2]]] });
      if (w.proj.remote) setTimeout(() => this.send({ t: 'detonate' }), 3000);
      this.nextFire = now + 1500; this.stats.throws++;
      return WEAPON_IDS.indexOf(id);
    }
    if (target.dist > 60) return WEAPON_IDS.indexOf(id); // sprays at walls too: load, not skill
    const hits = Math.random() < 0.15 && !this.world.blocked(o, [target.pos[0], target.pos[1] + 0.6, target.pos[2]]) ? [{ id: target.id, part: 'body', n: Math.ceil(w.pellets / 2) }] : [];
    this.stats.shots++;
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
