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

## Co-op waves
Numbers are base + perHunter * n. A failed goal does not end the match: less money and every next wave 20 % bigger. `endless` waves send a new animal for each killed one, at most `maxAlive` live at once.
Wildlife gets `orders` (`hunt`, `shop`, `truck`; see `ordered` in `server/ai.js`) and `arm`; the boss has its own `brain`.
A hunter without team-mates gets up by himself once per wave (`COOP_MODE.alone`).
In the break people may drive, sell and buy anywhere. Loose carcasses disappear when the wave starts.

## Load test
`node test/load.js <map> 60 0.1 8 - 0 ffa` and `... coop [wave]`. Coop is held in one wave (the last by default) with as many animals as allowed.
