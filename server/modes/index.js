// Registry of game modes. A mode is an object with these hooks (g = Game, p = player):
//   rules                      numbers: wildlife, eatTime, ...
//   start(g)                   new match; fills g.match {phase, half, round, endsAt, hunters, score, reason, winner}
//   tick(g)                    every tick after the simulation: phases, respawns, win conditions
//   join(g, p) / leave(g, p)   player enters a running match / drops out for good
//   damageScale(g, by, to)     0 = no damage; team rules and friendly fire
//   onDefeat(g, actor, by, w)  hp reached 0
//   onDamage(g, actor, by, amt) after every hit, onFlip(g, by) somebody turned the truck over
//   bountyOf(g, p)             reward on this player's head, 0 = none
//   label(g)                   short text for the clock: what is going on
// Optional:
//   foes(a, b)                 who fights whom; without it the roles do
//   teamOf(p)                  P.team for the clients when it is not the team of the lobby
//   state(g)                   more fields of `R`: objective, wave, scores, leader, boss, end
//   onPick(g, p)               a player chose another species or role (p.nextRole, p.nextSpecies)
//   onSiege(g, w, amt)         a wild animal damages the shop,  onRevive(g, p, by)
//   resume(g, away)            the match was paused for `away` ms: move the own deadlines
// rules flags: wildHuntsAll, boss, buyAnywhere (seconds after a respawn), busyBreak (drive and sell in prep)
//   onSale(g, carcass, by), onEaten(g, p, carcass)
import coop from './coop.js';
import ffa from './ffa.js';
import teams from './teams.js';

export const MODE_IMPL = { teams, ffa, coop };
