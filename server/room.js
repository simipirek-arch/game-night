// A room: lobby, membership, chat and the running game. Knows sockets only as {send(string or bytes), readyState}.
import { randomBytes } from 'node:crypto';
import { BOT, EVENT_LEVELS, FFA_MODE, MAPS, MAX_PLAYERS, MODES, TEAM_MODE } from '../shared/defs.js';
import { has, int, isObj, takeToken, text } from './protocol.js';
import { Game, freshPlayerState } from './game.js';
import { MODE_IMPL } from './modes/index.js';
import { createParty } from './party.js';
import { randomHats } from '../shared/hats.js';

export const SLOT_TIME = 60_000;   // a dropped player can come back for this long
export const EMPTY_TIME = 120_000; // an empty room lives for this long
export const HOST_GRACE = 10_000;  // a host who dropped out stays the host for this long
const MAX_BUFFER = 12 * 1024;      // bytes waiting (about 3 s of traffic): skip snapshots for a client that cannot keep up
const DEAD_BUFFER = 1024 * 1024;   // give the connection up; the client comes back with its token
const MAX_ERRORS = 20;             // consecutive failed ticks before the match is stopped

export class Room {
  /** getWorld(mapId) returns a (cached) world, prepare(mapId) has it built before the match; now() is the server clock in ms. */
  constructor({ code, now, getWorld, prepare = () => {}, random = Math.random, log = console.error }) {
    Object.assign(this, { code, clock: now, getWorld, prepare, random, log });
    this.players = new Map(); // id -> player, also used by the game
    this.host = null;
    this.settings = { map: Object.keys(MAPS)[0], mode: 'teams', roundTime: TEAM_MODE.roundTime, roundsPerHalf: TEAM_MODE.roundsPerHalf, animalLives: TEAM_MODE.animalLives, ffaTime: FFA_MODE.time, botLevel: 'normal', events: 'some' };
    this.game = null;
    this.emptySince = now();
    this.errors = 0;
    this.match = 0; // number of the last match
    this.party = createParty(this); // hats, cards for the leaderboard, everybody's own numbers for his profile
  }

  // --- output ---
  send(p, obj) { if (p.sock?.readyState === 1) p.sock.send(JSON.stringify(obj)); }
  /** The TCP sockets of those who are here; sockets of the tests have none. */
  wires() { const l = []; for (const p of this.players.values()) if (p.sock?.readyState === 1 && p.sock._socket) l.push(p.sock._socket); return l; }
  /** msg = object or finished JSON text; encoded once for everybody. */
  broadcast(msg) {
    const data = Buffer.from(typeof msg === 'string' ? msg : JSON.stringify(msg));
    for (const p of this.players.values()) if (this.canSend(p)) p.sock.send(data, { binary: false });
  }
  canSend(p) {
    if (p.sock?.readyState !== 1) return false;
    if (p.sock.bufferedAmount <= DEAD_BUFFER) return true;
    p.sock.terminate();
    return false;
  }
  /** Snapshot {data, key()}: skipped for congested clients, which later need a keyframe, as new ones do. */
  sendSnapshot({ forClient }) {
    for (const p of this.players.values()) {
      if (!this.canSend(p)) continue;
      if (p.sock.bufferedAmount > MAX_BUFFER) { p.needsKey = p.missedCarcasses = true; continue; }
      // Carcasses are in snapshots only while they move, so a client that missed some needs the whole list.
      if (p.missedCarcasses) { p.missedCarcasses = false; this.game?.sendCarcasses(p); }
      p.sock.send(forClient(p, p.needsKey === true, this.game?.interest(p)), { binary: true });
      p.needsKey = false;
    }
  }
  /** Events that also exist outside a match (chat, quack, system text). */
  emit(ev) { if (this.game) this.game.emit(ev); else this.broadcast({ t: 'ev', l: [ev] }); }
  sendLobby() { this.broadcast(this.lobbyState()); }
  lobbyState() {
    return {
      t: 'lobby', room: this.code, host: this.host, settings: this.settings, state: this.game ? 'game' : 'lobby',
      players: [...this.players.values()].map(({ id, name, team, online, bot, hat }) => ({ id, name, team, online, bot: bot || undefined, hat })),
    };
  }

  // --- membership ---
  /** People who are here; bots are always `online` but do not count. */
  get online() { return [...this.players.values()].filter((p) => p.online && !p.bot); }

  /** Returns {player} or {error} (Czech). */
  join(sock, name, token, me = {}) {
    if (this.game && !this.online.length) this.game.resume(this.clock()); // it was paused
    const back = typeof token === 'string' && token ? [...this.players.values()].find((p) => p.token === token) : null;
    if (back) return { player: this.rejoin(back, sock, me) };
    if (this.players.size >= MAX_PLAYERS) {
      const gone = [...this.players.values()].filter((p) => !p.online).sort((a, b) => a.goneAt - b.goneAt)[0];
      const bot = gone ? null : this.spareBot();
      if (bot) return { player: this.takeOver(bot, sock, name, me) };
      if (!gone) return { error: `Místnost je plná (nejvýš ${MAX_PLAYERS} hráčů).` };
      this.remove(gone);
    }
    let id = 1;
    while (this.players.has(id)) id++;
    const count = (team) => [...this.players.values()].filter((p) => p.team === team).length;
    const p = {
      ...freshPlayerState(), id, name: this.uniqueName(name || `Hráč ${id}`), team: count('A') <= count('B') ? 'A' : 'B',
      token: randomBytes(16).toString('hex'), sock, online: true, goneAt: 0, ping: 0, chat: {}, quacks: {},
    };
    this.party.enter(p, me);
    this.players.set(id, p);
    this.passHost();
    this.game?.join(p);
    this.welcome(p);
    this.emit({ t: 'msg', m: `${p.name} je ve hře.` });
    return { player: p };
  }

  // --- bots ---
  /** `bot {team, add}`: only in the lobby. */
  onBot(team, add) {
    if (team !== 'A' && team !== 'B') return;
    if (add === true) {
      if (this.players.size >= MAX_PLAYERS) return;
      let id = 1;
      while (this.players.has(id)) id++;
      const used = new Set([...this.players.values()].map((p) => p.name)), names = BOT.names.map((n) => `Bot ${n}`).filter((n) => !used.has(n));
      const name = this.uniqueName(names[Math.floor(this.random() * names.length)] ?? 'Bot');
      this.players.set(id, { ...freshPlayerState(), id, name, team, bot: true, hat: randomHats(this.random), token: null, sock: null, online: true, goneAt: 0, ping: 0, chat: {}, quacks: {} });
    } else {
      const last = [...this.players.values()].findLast((p) => p.bot && p.team === team);
      if (last) this.players.delete(last.id);
    }
    this.sendLobby();
  }
  /** The bot a newcomer replaces: one of the bigger team. */
  spareBot() {
    const count = (team) => [...this.players.values()].filter((p) => p.team === team && !p.bot).length, few = count('A') <= count('B') ? 'A' : 'B';
    const bots = [...this.players.values()].filter((p) => p.bot);
    return bots.find((p) => p.team === few) ?? bots[0] ?? null;
  }
  /** A person takes the place of a bot, in a running match with everything it has. */
  takeOver(p, sock, name, me = {}) {
    const old = p.name;
    this.game?.release(p);
    Object.assign(p, { bot: false, brain: null, name: this.uniqueName(name || `Hráč ${p.id}`), token: randomBytes(16).toString('hex'), sock, goneAt: 0, chat: {}, quacks: {} });
    this.party.enter(p, me);
    this.passHost();
    if (this.game) this.game.dirtyR = true;
    this.welcome(p);
    this.emit({ t: 'msg', m: `${p.name} hraje místo hráče ${old}.` });
    return p;
  }

  uniqueName(name) {
    const taken = new Set([...this.players.values()].map((p) => p.name));
    let result = name;
    for (let i = 2; taken.has(result); i++) result = `${[...name].slice(0, 13).join('')} ${i}`;
    return result;
  }

  rejoin(p, sock, me = {}) {
    this.party.update(p, me);
    const old = p.sock;
    p.sock = sock;
    if (old && old !== sock) {
      // Fatal, so that a duplicated tab does not fight for the slot by reconnecting.
      if (old.readyState === 1) old.send(JSON.stringify({ t: 'err', m: 'Hra běží v jiném okně.', fatal: true }));
      old.close();
    }
    p.online = true;
    this.passHost();
    if (this.game) this.game.dirtyR = true;
    this.welcome(p);
    return p;
  }

  welcome(p) {
    this.emptySince = null;
    p.needsKey = true;
    p.missedCarcasses = false;
    this.send(p, { t: 'welcome', id: p.id, token: p.token, room: this.code, now: Math.round(this.clock()) });
    this.sendLobby();
    if (this.game) {
      this.send(p, this.gameState());
      this.game.sendAll(p);
    }
    this.party.welcome(p);
  }

  /** The socket closed; left = on purpose, not by a dropout. Ignored when the player already has a newer one. */
  disconnect(p, sock, left = false) {
    if (p.sock !== sock || !p.online) return;
    p.sock = null;
    p.online = false;
    p.goneAt = this.clock();
    this.game?.disconnect(p);
    this.passHost(left);
    if (!this.online.length) this.emptySince = p.goneAt;
    this.emit({ t: 'msg', m: left ? `${p.name} odešel.` : `${p.name} ztratil spojení.` });
    if (left) this.remove(p); // his client has forgotten the token, so the place would only wait for nobody
    else this.sendLobby();
  }

  remove(p) {
    this.players.delete(p.id);
    this.game?.leave(p);
    this.party.left();
    this.passHost();
    this.sendLobby();
  }

  /** Finds a new host when the old one is gone for good or for longer than the grace time. Returns whether it changed. */
  passHost(now = false) {
    const old = this.players.get(this.host);
    if (old?.online && !old.bot) return false; // the usual case, asked on every tick
    const next = this.online[0];
    if (!next || old && !now && this.clock() - old.goneAt < HOST_GRACE) return false;
    this.host = next.id;
    return true;
  }

  // --- messages ---
  message(p, m) {
    switch (m.t) {
      case 'ping': this.send(p, { t: 'pong', c: typeof m.c === 'number' ? m.c : 0, now: Math.round(this.clock() * 10) / 10 }); break;
      case 'team': this.onTeam(p, m.team); break;
      case 'settings': if (this.isHost(p) && !this.game) this.onSettings(m.settings ?? m); break;
      case 'bot': if (this.isHost(p) && !this.game) this.onBot(m.team, m.add); break;
      case 'start': if (this.isHost(p) && !this.game) this.start(p); break;
      case 'end': if (this.isHost(p)) this.endGame(); break;
      case 'chat': {
        const line = text(m.m, 160);
        if (line && takeToken(p.chat, this.clock(), 1, 5)) this.emit({ t: 'chat', id: p.id, name: p.name, m: line });
        break;
      }
      case 'look': this.party.look(p, m); break;
      case 'quack': if (takeToken(p.quacks, this.clock(), 2, 3)) { this.emit({ t: 'quack', id: p.id }); this.game?.honk(p); } break;
      default: this.game?.message(p, m);
    }
  }

  isHost(p) {
    if (p.id === this.host) return true;
    this.send(p, { t: 'err', m: 'Tohle může jen hostitel.' });
    return false;
  }

  onTeam(p, team) {
    if (team !== 'A' && team !== 'B') return;
    if (this.game) { this.send(p, { t: 'err', m: 'Tým se dá měnit jen v lobby.' }); return; }
    p.team = team;
    this.sendLobby();
  }

  onSettings(s) {
    if (!isObj(s)) return;
    const set = this.settings;
    if (has(MAPS, s.map)) { set.map = s.map; this.prepare(s.map); }
    if (has(MODES, s.mode) && has(MODE_IMPL, s.mode)) set.mode = s.mode;
    if (has(BOT.levels, s.botLevel)) set.botLevel = s.botLevel;
    if (has(EVENT_LEVELS, s.events)) set.events = s.events;
    set.roundTime = int(s.roundTime, 30, 600) || set.roundTime;
    set.roundsPerHalf = int(s.roundsPerHalf, 1, 10) || set.roundsPerHalf;
    set.animalLives = int(s.animalLives, 1, 20) || set.animalLives;
    set.ffaTime = int(s.ffaTime, 60, 1800) || set.ffaTime;
    this.sendLobby();
  }

  // --- game ---
  gameState() { return { t: 'game', match: this.match, map: this.settings.map, mode: this.settings.mode, settings: this.settings }; }

  start(p) {
    let world;
    try { world = this.getWorld(this.settings.map); } catch (e) {
      this.log(`[${this.code}] map ${this.settings.map} failed`, e);
      this.send(p, { t: 'err', m: 'Mapu se nepodařilo načíst, zkus jinou.' });
      return;
    }
    this.game = new Game({
      players: this.players, settings: { ...this.settings }, world, mode: MODE_IMPL[this.settings.mode], now: this.clock(), random: this.random,
      io: { send: (to, o) => this.send(to, o), broadcast: (o) => this.broadcast(o), snapshot: (s) => this.sendSnapshot(s), log: (m, e) => this.log(`[${this.code}] ${m}`, e) },
    });
    this.errors = 0;
    this.match++;
    this.sendLobby();
    this.broadcast(this.gameState());
    const all = [...this.players.values()].filter((q) => q.online), count = (team) => all.filter((q) => q.team === team).length;
    if (this.settings.mode === 'teams' && all.length > 1 && Math.abs(count('A') - count('B')) > 1) this.emit({ t: 'msg', m: `Pozor, týmy jsou nevyrovnané (${count('A')} proti ${count('B')}). Hostitel může hru ukončit a tým si změníte v lobby.` });
    this.game.flush(); // R, C, W and the spawns arrive right after `game`
  }

  endGame() {
    if (!this.game) return;
    this.party.report();
    this.game = null;
    this.sendLobby();
  }

  /** One server tick. Never throws. Returns false when the room should be deleted. */
  step() {
    const now = this.clock();
    if (this.emptySince !== null && now - this.emptySince >= EMPTY_TIME) return false;
    for (const p of this.players.values()) if (!p.online && now - p.goneAt >= SLOT_TIME) this.remove(p);
    if (this.passHost()) this.sendLobby();
    this.party.step(now);
    if (!this.game || !this.online.length) return true; // nobody is watching: paused
    const socks = this.wires();
    try {
      for (const s of socks) s.cork(); // everything of one tick leaves in one packet
      this.game.step(now);
      this.errors = 0;
      if (this.game.finished) this.endGame();
    } catch (e) {
      if (this.errors++ === 0) this.log(`[${this.code}] tick failed`, e);
      if (this.errors >= MAX_ERRORS) {
        this.endGame();
        this.emit({ t: 'msg', m: 'Hra narazila na chybu, vracíme se do lobby.' });
      }
    } finally { for (const s of socks) s.uncork(); }
    return true;
  }
}
