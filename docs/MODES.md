# Free-for-all and co-op

Data: `FFA_MODE`, `COOP_MODE`, `BRUMLA`, `MODES` in `shared/defs.js`. Server: `server/modes/{ffa,coop,brumla,common}.js`. Client: `client/game/modeUi.js`.
Both sides ask `MODES[R.mode]`: `solo` (everybody is an enemy), `pick` (hunter or animal is a choice), `leash` (hunters wait at the shop in prep),
`settings` (keys of the room settings that matter in the lobby). On the server who fights whom is `isFoe(g, a, b)`, on the client `game.isFoe(actor)`; never compare roles.

## New fields of `R`
- `mode`, `label` (Czech, for the clock), `objective {text, have, need}|null` (need 0 = no count), `wave {n, of, name, desc, left}|null`
- ffa: `scores [{id, pts}]` best first, `leader` id|null. coop: `boss {id, name, hp: 0..100, phase: 1..3, dazed}|null`
- `end {title, sub, won: true|false|null, winners: [ids], stats?: [[name, value]]}` in `matchEnd`. `winner` is 'A'|'B' in teams, a player id in ffa, 'hunters'|'wild' in coop, null for a draw
- `P.next` (ffa): 'hunter' or a species, what the player will be after the next respawn. `P.team` is `P<id>` in ffa (nobody shares it, `colorOf(team)` gives a colour) and 'A' for all in coop.
- `round` is the wave in coop, `half` stays 1. Phases used: `prep` (choice, break) `live` `matchEnd`.

## Messages and events
- `species {s}` also takes `'hunter'` in ffa. At once in prep, else at the next respawn. `settings {ffaTime}` seconds.
- `spot {id, time}`: everybody sees the leader through walls for `time` seconds. `W` rows have `arm` (weapon in the paws) and `name` for the final boss; wild ids appear in `swing`, `saw`, `shot`, `proj`.

- `moment` (event and field of `R`): `{i, k, at, by, id, byName, name, w, d, n, money, wild, boss, head}`. `k`: `final` (this kill ended the hunt) `last` (in the last 5 s) `multi` `kill` `flip` `sale`; `at` = server time, `d` metres, `n` kills in a row.
  The event comes 0.5 s after a new best moment, so that clients keep their recording of it. `R.moment` is what everybody sees again in the pause after the hunt (`roundEnd`, `matchEnd`, the break of the co-op), missing when nothing happened; that pause is `REPLAY_PAUSE` longer.

## Statistics (`server/stats.js`)
`R.matchStats` = `{playerId: {...}}` in every whole `R` of the phase `matchEnd`, in all modes; the server has the same in `game.match.stats` (made once) and `game.stats.totals()`. Whole numbers, 0 = never. A bot's numbers go to the person who takes its place; a new player in a slot starts from zero.
- fights: `kills` (players) `wildKills` `knocked` (hunters put down) `downs` (own) `deaths` `eventDeaths` (killed by nobody with a cause that is no weapon, trap, barrel or truck) `revives` `bestMulti` `shots` `hits` `accuracy` (%) `headshots` `longest` (m) `damage` `taken` `mateDamage` `byKind {weapon: damage}` `killsBy {weapon: kills}`
- business: `sold` `soldValue` ($) `stolen` `eaten` `spent` ($) `money` (left) `crates` `snacks`
- truck: `driveM` `rideM` (m) `rolled` (turned over while he drove) `flips` (turned over by him) `runovers` `lostPassengers` `lostCargo` `horns`
- the rest: `quacks` `chats` `barrels` `selfBlasts` (own explosions that hit him or his side) `traps` `nets` `burns` `airS` `burrowS` `crouchS` `stillS` (longest) `lifeS` (longest) `walkM`
Awards: `chooseAwards(matchStats, ids best first)` and `awardText` in `shared/awards.js`, pure; the clients call them.

## Replay and result on the client
- `client/game/recording.js`: ring of typed arrays with the last 256 snapshots (8.5 s, 370 KB, players first, at most 40 actors) and 256 events, filled in `onS`/`onEvents`; a second one keeps the clip of the best moment. `planReplay`/`replayClock` are the course (4-5.5 s, slow around the moment).
- `client/game/replay.js`: plays a clip with a second set of actors, truck and projectiles (`createActors`, `createVehicle`, `createShooting` fed with the recorded snapshots); the real ones are hidden (`actors.veil`), real sounds are muted (`quietWhen` in `game.js`), those of the replay get the option `through`. `Mezerník` skips, a shop, the map or the pause menu ends it, setting `replay` turns it off. No recording (late, reconnected, hidden tab) = no replay. An event that should be seen in it has to be in `KEPT` and `play`.
- `client/game/podium.js`: the best three on a podium at an open place near the shop, with the weapon that did the most damage. `client/ui/finale.js` puts names, award cards and the table of the mode around it; without a podium the old screen stays.

## Co-op waves
Numbers are base + perHunter * n. A failed goal does not end the match: less money and every next wave 20 % bigger. `endless` waves send a new animal for each killed one, at most `maxAlive` live at once.
Wildlife gets `orders` (`hunt`, `shop`, `truck`; see `ordered` in `server/ai.js`) and `arm`; the boss has its own `brain`.
A hunter without team-mates gets up by himself once per wave (`COOP_MODE.alone`).
In the break people may drive, sell and buy anywhere. Loose carcasses disappear when the wave starts.

## Load test
`node test/load.js <map> 60 0.1 8 - 0 ffa` and `... coop [wave]`. Coop is held in one wave (the last by default) with as many animals as allowed.
