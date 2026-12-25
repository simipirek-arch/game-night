// Registry of game modes. A mode is an object with these hooks (g = Game, p = player):
//   rules                      numbers: wildlife, eatTime, ...
//   start(g)                   new match; fills g.match {phase, half, round, endsAt, hunters, score, reason, winner}
//   tick(g)                    every tick after the simulation: phases, respawns, win conditions
//   join(g, p) / leave(g, p)   player enters a running match / drops out for good
//   damageScale(g, by, to)     0 = no damage; team rules and friendly fire
//   onDefeat(g, actor, by, w)  hp reached 0
//   onDamage(g, actor, by, amt) after every hit, onFlip(g, by) somebody turned the truck over
//   bountyOf(g, p)             reward on this player's head, 0 = none
//   onSale(g, carcass, by), onEaten(g, p, carcass)
import teams from './teams.js';

export const MODE_IMPL = { teams };
