// What the people of a room show each other outside of the game: the hats they wear and the card with the sums of their lifetime profile.
// And everybody's own numbers of the running match, which his browser adds to that profile (shared/profile.js). The server keeps nothing.
import { randomBytes } from 'node:crypto';
import { chooseAwards, CONSOLATION } from '../shared/awards.js';
import { cleanHats } from '../shared/hats.js';
import { BESTS, SUMS, cleanCard } from '../shared/profile.js';
import { takeToken } from './protocol.js';

const REPORT_MS = 10_000;            // between two reports of the own numbers during a match
const CARDS_MS = 500;                // cards that change together (the end of a match) leave together
const FIELDS = [...SUMS, ...BESTS, 'walkM', 'driveM', 'rideM'], BEST = new Set(BESTS);
const PRIZES = new Set(CONSOLATION.map((c) => c.id));
const byPoints = (a, b) => b.pts - a.pts || b.kills - a.kills || a.deaths - b.deaths || a.id - b.id; // as on the screen of the clients

export function createParty(room) {
  let cardsAt = null, reportAt = 0, phase = null, failed = false;

  function setCard(p, v) {
    const card = cleanCard(v);
    if (!card || JSON.stringify(card) === JSON.stringify(p.card)) return;
    p.card = card;
    cardsAt ??= room.clock() + CARDS_MS;
  }
  function setHats(p, v) {
    const hat = cleanHats(v), next = hat[0] || hat[1] ? hat : undefined;
    if (JSON.stringify(next) === JSON.stringify(p.hat)) return false;
    p.hat = next;
    return true;
  }
  const cards = () => ({ t: 'cards', list: [...room.players.values()].filter((p) => p.card).map((p) => ({ name: p.name, ...p.card })) });

  /** The numbers of p since he came; those of the bot whose place he took are not his. */
  function own(p, stats) {
    const played = room.game.stats.played(p.id), all = stats[p.id], old = p.before?.match === room.match ? p.before : null, s = {}, guns = {}, as = {};
    for (const k of FIELDS) { const v = BEST.has(k) ? (all[k] === old?.s[k] ? 0 : all[k]) : all[k] - (old?.s[k] ?? 0); if (v > 0) s[k] = v; }
    for (const k in all.byKind) { const v = all.byKind[k] - (old?.s.byKind[k] ?? 0); if (v > 0) guns[k] = v; }
    for (const k in played.as) { const v = Math.round(played.as[k] - (old?.as[k] ?? 0)); if (v > 0) as[k] = v; }
    return { time: Math.round(played.time - (old?.time ?? 0)), s, guns, as };
  }
  function won(p) {
    const { match, mode } = room.game;
    return mode.id === 'teams' ? match.winner === p.team : match.end?.winners?.includes(p.id) === true;
  }

  function report(only) {
    const { game } = room, m = game?.match;
    if (!m) return;
    const end = m.phase === 'matchEnd', stats = end ? m.stats ??= game.stats.totals() : game.stats.totals();
    const prizes = end ? chooseAwards(stats, [...game.players.values()].sort(byPoints).map((p) => p.id)).filter((a) => !PRIZES.has(a.award)) : [];
    for (const p of game.players.values()) {
      if (p.bot || !p.sock || only && p !== only) continue;
      const mine = own(p, stats);
      if (end && mine.time < 1) continue; // came to see the result
      room.send(p, { t: 'mine', k: `${room.code}-${room.match}-${p.seat0}`, mode: game.mode.id, map: room.settings.map, end, won: end && won(p), awards: prizes.filter((a) => a.id === p.id).length, ...mine });
    }
  }

  const api = {
    /** Somebody new, also in the place of a bot. m = his `hello`. */
    enter(p, m) {
      p.seat0 = randomBytes(4).toString('hex'); // tells him from the one who had this number before
      const { game } = room, bot = game && room.players.get(p.id) === p; // the numbers of the bot are there already
      p.before = bot ? { match: room.match, ...structuredClone(game.stats.played(p.id)), s: game.stats.totals()[p.id] } : null;
      p.card = p.hat = undefined;
      p.looks = {};
      api.update(p, m);
    },
    update(p, m) {
      setCard(p, m.card);
      if (m.hat !== undefined) setHats(p, m.hat);
    },
    /** `look {hat, card}`: other clothes, or a new card after a match. */
    look(p, m) {
      if (!takeToken(p.looks, room.clock(), 3, 10)) return;
      setCard(p, m.card);
      if (m.hat !== undefined && setHats(p, m.hat)) room.sendLobby();
    },
    left() { cardsAt ??= room.clock() + CARDS_MS; },
    welcome(p) {
      room.send(p, cards());
      if (room.game?.match.phase === 'matchEnd') api.report(p); // he was away when it ended
    },
    /** Everybody's numbers (or only his) of the running match so far; at its end the last ones. Never throws. */
    report(only) { try { report(only); } catch (e) { if (!failed) room.log(`[${room.code}] report failed`, e); failed = true; } },
    step(now) {
      if (cardsAt !== null && now >= cardsAt) { cardsAt = null; room.broadcast(cards()); }
      const next = room.game?.match.phase ?? null;
      if (next && room.online.length && (next !== phase || next !== 'matchEnd' && now >= reportAt)) { reportAt = now + REPORT_MS; api.report(); }
      phase = next;
    },
  };
  return api;
}
