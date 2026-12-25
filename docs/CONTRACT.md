# Architecture and contracts

Browser FPS for up to 8 players. Node server (`server/`), three.js client (`client/`), code used by both (`shared/`).
All UI text is Czech with correct diacritics. Code, comments and docs are English. No external assets: models,
textures and sounds are generated in code. Must run at 1080p/80+ fps on an RTX 2070 Max-Q.
The server must be cheap: it targets a host with a small CPU share (assume 0.1 CPU) and 512 MB RAM.

## Who owns what
- Each client simulates its OWN actor's movement and reports it. No server reconciliation (friends game, no anti-cheat).
- The driver's client simulates the truck. With no driver, the last driver's client continues until it stops; else the server holds it still.
- The server owns: rooms, rounds, scores, health, money, inventory, damage, projectiles, explosions, carcasses, wildlife AI, seats.
- Hitscan hits are detected by the shooter's client against what they see; the server computes damage and checks alive/owned/rate loosely (reject > 1.5x rpm).
- Melee, kicks, abilities: the client sends origin and direction, the server resolves the targets.

## Conventions
- three.js axes: Y up, metres. yaw = rotation.y; forward = (-sin(yaw), 0, -cos(yaw)). All models face -Z, origin at the feet/ground centre.
- pitch > 0 looks up. Actor position is at the feet. Truck position is at the ground under its centre.
- Deterministic: `shared/` never uses Math.random for map building; use the seeded RNG in `shared/rng.js` (`export function rng(seed) -> () => number 0..1`).

## Map format (`shared/maps/<id>.js`, registry in `shared/maps/index.js` exporting `buildMap(id)`)
`build()` returns plain data, no three.js:
```
{ id, half: 110,                      // playable square is [-half, half] in x and z; world.js clamps
  heightAt(x,z) -> y,                 // cheap, smooth; roads and spawn areas are flat
  groundType(x,z) -> 'grass'|'asphalt'|'dirt'|'sand'|'stone'|'water'...,  // used for colour and footsteps
  waterLevel: number|null,            // y of water; actors below it move at 60 % speed
  colliders: [ {t:'box', min:[x,y,z], max:[x,y,z], tag?},       // axis-aligned
               {t:'ramp', min, max, dir:'x+'|'x-'|'z+'|'z-'},  // top surface rises from min.y to max.y towards dir
               {t:'cyl', x, z, y0, y1, r, tag?} ],              // trees, poles, round rocks
  props: [ {type, x,y,z, ry, s, ...any} ],   // visuals only; client/render/mapView.js draws each type instanced
  spawns: { hunters:[{x,z,yaw}] (>=8), animals:[{x,z,yaw}] (>=16, spread, far from the hunters), wildlife:[{x,z}] (>=20) },
  truck: {x,z,yaw}, shop: {x,z,r:9, yaw},   // the shop has a sell zone: circle radius r, truck can drive in; hunters spawn near it
  env: { sky:[top,horizon] hex, fog:[hex,near,far], sun:[x,y,z] direction, sunColor, sunI, hemi:[sky,ground,intensity], ambientSound:'city'|'jungle' } }
```
Every visible solid thing has a collider, and every collider is visible (map edges have a visible boundary).

## `shared/world.js`
```
createWorld(map) -> {
  map,
  groundAt(x, z, yMax=Infinity) -> y,       // highest walkable surface at or below yMax (terrain, box tops, ramps)
  moveCapsule(pos, vel, dt, {radius, height, step=0.55}) -> {ground:boolean, wall:[nx,0,nz]|null, ceiling:boolean}, // mutates pos ([x,y,z]) and vel, slides along walls, steps up, substeps when fast
  raycast(o, d, maxDist) -> {dist, point, normal, tag}|null,  // d normalised; colliders and terrain
  blocked(a, b) -> boolean,                 // line of sight
  collideCircle(x, z, r, y0, y1) -> [dx,dz,hit] // push-out for the truck and carcasses
}
```
Uses a spatial hash grid. Hot path: no allocation where avoidable. Fast objects must not tunnel.
`rayActor(o, d, pos, spec, crouch) -> {dist, part:'head'|'body'}|null`: exported; ray vs an actor's capsule; the head is the top 0.3 m for a hunter and a front sphere for animals (needs yaw: `pos=[x,y,z,yaw]`).

## Network: one WebSocket at `/ws`, JSON messages `{t: type, ...}`, snapshots binary. perMessageDeflate off.
Outbound traffic is the scarce resource of the free host (5 GB a month): about 3.5 KB/s per client in busy play. `node test/load.js` prints bytes per message type.
Clients never parse messages themselves: `createDecoder()` in `shared/snapshot.js` (used by `net.js`, the bots and the tests) turns every message into the objects below.
### Client -> server
- `hello {name, room|null, token|null}`: room null creates one. Token (kept in sessionStorage) rejoins the same player after a drop (server keeps the slot 60 s; the host stays the host for 10 s, then the role passes on; it passes at once when the host leaves with close code 1000).
- `team {team:'A'|'B'}`, `settings {map?, mode?, roundTime?, roundsPerHalf?, animalLives?, botLevel?}` (host only), `bot {team, add}` (host only, lobby; see V2.md), `start` (host only), `end` (host only, back to the lobby)
- `s {p:[x,y,z], v:[x,y,z], y:yaw, x:pitch, f:flags, w:weaponIndex}` at 30 Hz (NET_HZ); animals send the index in ANIMAL_WEAPON_IDS
- `shoot {w:weaponId, o, d:[dirs...], hits:[{id, part, n}]}` n = pellets on that target; `hits` may have `id:'truck'`. Projectile weapons: `{w,o,d:[dir]}`
- `detonate` explodes the sender's c4 charges (RMB with c4 in hand). Mines trigger on animals and wildlife only; sticky ones stay until used or the round ends, max 3 per kind per player
- `reload {w}` informs the others and refills on the server after the reload time (server keeps ammo loosely; the client is the source of ammo in the magazine)
- `atk {k:'primary'|'ability'|'special'|'kick', o, d}`; `atkhit {k:'pounce'|'charge'|'dive', id}` when a moving ability touches someone (id may be 'truck')
- `act {a, id?, seat?}`: a = `pickup`(carcass id) `drop` `throw`(with d) `enter`(seat index) `exit` `steal`(carcass from the bed)
- `hold {k:'revive'|'right'|'unstick', id?, on:true|false}`: key held; the server tracks progress. `unstick` (hunter at the wheel or within 5 m, live phase, truck upright and moved less than 1.5 m for 3 s) takes TRUCK.rightTime and moves the truck with crew and cargo to the nearest road; `righted` follows
- `buy {kind:'weapon'|'upgrade'|'ammo', id, slot?}`: slot 0-5 = what to replace when all slots of that kind are full (see Loadout); `sell {slot}`; `species {s}` next/current species; `quack`; `chat {m}`; `ping {c:clientTime}`
- `tr {p, y:yaw, x:pitch, r:roll, v:[x,y,z], st:steer, b:bump}` 30 Hz from the truck owner; b = vertical speed change if there was a hard landing, else 0
### Server -> client
- `welcome {id, token, room, now}`; `err {m}` (Czech text, fatal ones have `fatal:true`); `pong {c, now}`
- `lobby {room, host, settings, state:'lobby'|'game', players:[{id,name,team,online}]}` on change
- `game {match, map, mode, settings}` start; client builds the world. `match` differs for every match of a room: a client that comes back to another one than it left builds its game anew
- `R {phase:'prep'|'live'|'roundEnd'|'halftime'|'matchEnd', half:1|2, round, endsAt(server ms), hunters:'A'|'B', score:{A,B}, reason?, winner?, players:[P], truck:{hp,maxHp,flipped,seats:[id|null x4],owner,up:{engine,armor,rails,gun,nitro,spikes}}}` on change, at most 10 Hz. Sent whole to a new client, after a rejoin and when the phase, the round or the list of players changes; else as `r {changed fields, truck?:{changed}, players?:[{id, changed}]}`, which the decoder merges, so the game only ever sees a whole `R`
  `P = {id,name,team,role:'hunter'|'animal',species,st:'alive'|'down'|'dead'|'spectate',lives,money,guns:[ids],slots:[id|null x6],up:{dmg,acc,reload,vest},hp,maxHp,kills,deaths,pts,sold,carry:carcassId|null,seat:index|null,downUntil,respawnAt,ping}`
- `S {ts, a:[[id,x,y,z,yaw,pitch,flags,w,hp]...], wild, gone:[id...], tr:[x,y,z,yaw,pitch,roll,steer,speed], c:[[id,x,y,z,ry]...], shots:[shot...]}` 30 Hz, binary (layout at the top of `shared/snapshot.js`). `a` contains players in play (numeric ids 1..8) and wildlife (ids >= 100; w = species index). `c` = carcasses that moved since the last snapshot; positions are world positions, also for bed carcasses only when loose; carried and bed carcasses are drawn by the client from `C`.
  - Encoded once per tick for everybody as a delta: an actor or a truck missing in the bytes has not changed, and the decoder fills it in again. Actors who left the map are listed in `gone` and disappear at once.
  - Wildlife is sent at 10 Hz: `a` has it only when `wild` is true. It is drawn 50 ms further in the past than players.
  - A keyframe with everything goes to all once a second, and to a client that is new, reconnected or had snapshots skipped because of a full send buffer (`needsKey`). A delta before the first keyframe is ignored.
  - Positions are in cm (+-327 m), yaw 16 bits, pitch 8 bits, flags 16 bits (all are in use: widen the field before adding one), w 8 bits.
- `C {list:[{id,s:species,where:'ground'|'bed'|'carried', slot?, by?, p:[x,y,z], wild:boolean, name?}]}` full carcass list on any change
- `W {list:[{id,s}]}` wildlife roster on change
- `ev {l:[event...]}` batched with snapshots. Events (`shot` travels in `S.shots` and is lost with a skipped snapshot, it is only decoration):
  `shot {id,w,o,d:[...]}` `reload {id,w}` `atk {id,k}` `dmg {id,by,amt,hp,part,p?}` `down {id,by,w}` `kill {id,by,w,name?,byName?}` (feed) `revive {id,by}`
  `proj {id,w,o,v,by}` `boom {id,p,r,w}` `stick {id,p}` (sticky projectile landed) `projend {id,p}` (bolt hit, no explosion) `poop {id,o,v}` (boom follows) `push {id,v:[x,y,z]}` (the target adds v to its velocity) `slow {id,time,k}` `roar {id}` `quack {id}`
  `spawn {id,p,yaw}` (teleport; own client must obey, also for respawn) `sold {by,money,pts,s}` `eject {id}` `stolen {by}` `eaten {by}` `truckhit {v:[..],amt,by}` (owner applies impulse) `flip {by}` `righted {}` `bought {id,kind,item,replaced?}` (kind also `sell`) `ammo {id,left:{weapon: shots}}` (after a rejoin: shots left, magazine and reserve together) `specialend {id}` (own special over or refused; a refusal goes only to the sender) `howl {id,fast:[ids],time}` `quake {id,p,r}` `runover {id,by}`
  `hold {id,k,pct,target}` progress, pct 0 when cancelled `chat {id,name,m}` `msg {m}` (Czech system text)

Clients render remote actors about 100 ms in the past, interpolating snapshots by `ts` (server ms).

## Animal specials (key E, `atk {k:'special'}`, data in `ANIMALS[x].special`, server part in `server/specials.js`)
`dive` (duck): only without F.GROUND; the client flies, touches are reported with `atkhit {k:'dive'}`. `burrow` (rabbit): only on the ground; the server sets F.BURROW: bullets, kicks, bolts and wheels miss, explosions do half (mines still go off), no attacks; the client moves an ordinary capsule at 9 m/s, so it can never end inside a collider; E again ends it.
`howl` (wolf): event only; animals show hunters through walls for `time`, those in `fast` run faster. `tough` (boar): F.TOUGH, damage x0.4. `quake` (bear): `windup` seconds after the key the server emits `quake` and resolves it; the crew of the truck is shielded.
Allowed in prep (without effect on hunters) and live. The server keeps the cooldown in `p.fire.special` and the running one in `p.special`; `endSpecial` clears it on death, respawn, species change, round end and lost connection. F.BURROW and F.TOUGH are set by the server only.

## Loadout
`LOADOUT`: slots 0-3 guns (the starting pistol takes one), 4-5 explosives. `P.slots` is the truth, `P.guns` the same without gaps. A purchase goes to `slot` when that is free, else to the first free slot of the kind; when the kind is full it replaces `slot`, by default the gun in hand, else the cheapest. The price is reduced by `refundOf(old)` = 50 %; it can be negative. Selling returns the same, the last gun stays. Helpers shared by both sides: `slotFor`, `slotRange`, `canSell`, `refundOf`.

## Things on the maps and the equipment of the truck
Data: `GADGETS`, `MOUNTED`, `HORN` and the new `UPGRADES` (`gun`, `nitro`, `spikes`) in shared/defs.js. Places: `shared/maps/gadgets.js`; `buildMap` adds `map.gadgets = [{i, type, p, yaw, to?}]`
and the colliders of what never moves (posts, stands, feeders). Barrels and crates come and go, so they are not in the world: `client/game/gadgets.js` keeps people out of them and tests bullets, bots walk around their cells (`nav.js`).
The places are plain data found by a seeded search over ground, colliders, roads and spawns; after a change of a map `test/gadgets.test.js` tells which ones no longer fit.
- State per thing: 0 ready, 1 burning (barrel), 2 used. `gads {s:'0020...'}` one digit per thing in the order of `map.gadgets`, sent at the start of a round or break and to whoever joins; `gad {i, s, by?, id?}` on a change. Nothing else is sent.
- Client -> server: `shoot.hits` may have `id:'g<i>'`; `act {a:'use', id:i}` eats; melee, kicks, bites and explosions are resolved by the server alone. `loot {id, k:'money'|'ammo'|'heal'|'haste', n}` tells what somebody got (`ammo` comes with an `ammo` event).
- A trap uses `root` with `k:'trap'`. Damage causes: `barrel` (credited to who lit it), `trap` (nobody), `mounted`.
- Ziplines and the jumps of people and of the truck are movement: they run on the client and the server learns nothing of them. Wildlife and bots are thrown by the server.
- Truck: `nitro` (driver) -> event `nitro {by}`, the cooldown is kept in `truck.nitroReady`; the driving itself is `stepTruck(..., {nitro})`. The gun is `shoot {w:'mounted'}` from seat `MOUNTED.seat`; heat is counted by the client only.
  `client/game/truckGear.js` has both and their overlay (its own element, not part of the HUD). `createTruck()` has optional `aimGun(yaw, pitch)`, `gunShot()` and `gunMuzzle(out)`.
- `quack` from the wheel during the hunt calls `Game.honk`: ducks and rabbits within `HORN.radius` flee.

## Client modules
`client/main.js` (owned by the game-core agent) wires everything. Interfaces:
```
render/mapView.js   createMapView(map, scene, {quality:'low'|'medium'|'high'}) -> { update(dt, camera, time), setQuality(q), dispose() }   // terrain, props, water, sky, lights, shadow
render/models.js    createHunter({color, name}) / createAnimal(speciesId, {color}) -> Actor { group, setRevealed(on), setState({speed, vy, flags, pitch, weapon, dt, dead, down, time}), flash(), trigger(name /*'shoot','attack','ability','special','kick','reload','quack'*/), headY, dispose() }
                    createViewModel() -> { group (child of camera), setWeapon(id|null), setAnimal(speciesId|null), trigger('shoot'|'reload'|'attack'|'ability'|'special'|'kick'|'equip', duration?), setTough(on), update({dt, speed, aim:0..1, grounded, sway:[dx,dy], slide, sprint, spin}), muzzle(outVector3) }
                    createTruck() -> { group, setState({steer, speed, hpPct, flipped, up:{engine,armor,rails}, dt, driver:boolean}), bedSlot(i) -> {pos:[x,y,z] local, ry} , dispose() }
                    createCarcass(speciesId) -> Object3D (dead animal lying on its side, origin on the ground)
                    createProjectile('duck'|'dynamite'|'poop'|'bolt'|'egg'|'mine'|'c4'|'mound') -> Object3D
                    preload(renderer?)  // builds shared geometry and materials once
                    warm(solo?) -> stop()  // the same geometry in idle time, called by main.js in the lobby
render/fx.js        createFx(scene, camera) -> { update(dt), tracer(from,to), muzzle(pos,dir), impact(point,normal,groundType), blood(point) (feathers/fluff, comedic), explosion(pos,r), smoke(pos), dust(pos), feathers(pos), dig(pos, amount), slam(pos), quake(pos,r), shake(amount), shakeOffset:{x,y,r} }   // pooled, no allocation in the loop
ui/ui.js            createUI(root) -> see below
ui/audio.js         createAudio() -> { unlock(), setListener(pos,yaw), play(name,{pos?,vol?,rate?}), engine(on,speed,pos), setAmbient(id|null), setVolume(0..1) }   // WebAudio synthesis
```
Sound names: `shot_<weaponId>` `reload` `empty` `hit` `headshot` `hurt` `kick` `jump` `land` `slide` `step_<groundType>` `boom` `quack` `bite` `growl` `roar` `howl` `dig` `dive` `tough` `clang` `quake` `oink` `squeak` `cash` `buy` `denied` `throw` `pickup` `truck_hit` `flip` `horn` `round_start` `round_end` `win` `lose` `down` `revive` `tick` `click`

### UI
`createUI(root)` returns:
```
on(event, fn)   // events: create{name} join{name,room} team{team} settings{...} start end leave buy{kind,id,slot?} sell{slot} species{s} chat{m} setting{key,value} (sens, volume, fov, quality, invertY) resume
screen(name)    // 'home' | 'lobby' | 'game' | 'loading'
setHomeRoom(code|null)  // came by link: show "Připojit se" as the main action
lobby(lobbyMsg, myId)   // copy-link button builds location.origin + '/?room=' + code
hud({me:P, R, now, weapon, ammo, reserve, reloading, spread, aim, scope, hp, maxHp, stamina, cooldowns:{atk,ability,special}, slots:[id|null x6]|null, left:(id)=>shots, status:{label,left,total}|null, speed, prompt:string|null, hold:{label,pct}|null, truck, fps, ping, compass:[{kind:'shop'|'truck'|'mate'|'down'|'hunter', angle, dist, name?}]})  // called each frame; must touch the DOM only when values change
hitmarker(kind:'hit'|'head'|'tough'|'kill'), damageFrom(angle), kill(text entries {by,victim,weapon,byTeam,team}), toast(text,kind), popup(text) (e.g. "+3 body"), chat({name,m,team}), banner(title, sub, ms)
shop(open:boolean, {me:P, truck, canBuy, inHand: weapon id}) ; isShopOpen()
species(open, {current, lives, respawnAt}) ; isSpeciesOpen()
scoreboard(open, R, myId), pause(open), matchEnd(R, myId), settings -> current {sens, volume, fov, quality, invertY} persisted in localStorage
isTyping() -> boolean (chat input focused), openChat()
```

## Controls
WASD, mouse, Space jump/fly up, Shift sprint, C slide/crouch (Ctrl is NOT used: Ctrl+W closes the tab), Q/E lean (hunter), E special (animal),
F use (enter/exit truck, pick up, steal; hold: revive, right the truck), G throw carcass, V kick, LMB fire/attack, RMB aim/ability,
R reload (at the wheel of a truck that has been stuck for 3 s: hold = pull it out), wheel cycles owned weapons, 1-4 gun slots, 5-6 explosive slots, B shop, T quack/horn, Tab scoreboard, Enter chat, Esc pause, N choose species (animal).

## Rules of the team mode
Data in `TEAM_MODE`. Two halves; team A hunts first, then swap. Each half: roundsPerHalf rounds. prep: hunters at the shop buy, frozen inside 14 m of the shop; animals choose a species and hide; nobody takes damage.
Hunters: one life per round. hp 0 -> `down` for bleedTime; a teammate holds F for reviveTime; otherwise dead until the next round. Animals: animalLives per round, respawn after respawnTime, choosing any species.
A dead animal (player or wildlife) leaves a carcass. Carcasses inside the sell zone (in the bed, on the ground or carried) are sold: sale money is split equally among the hunters, points go to the hunter team.
The animals' team scores too: `hunterKillPoints` for a hunter who bleeds out, `wipeBonus` for all of them.
A round ends when time runs out, all hunters are down/dead, or all player animals are out of lives (wipeBonus). With no players on one side the round simply runs its time (solo practice must work with 1 player).
Money, guns and upgrades last for the half. Friendly fire is on for hunters at 50 %. Animals do not hurt each other. The truck resets to its spawn at each round. Seats can be taken in prep, but it has no owner (cannot be driven) until live. A truck inside a wall or under the ground is moved to the nearest road by the server.
A player who loses the connection counts as still playing for 10 s, so a short dropout does not end a round.
The truck at 0 hp flips: everybody and the cargo is thrown out; hunters hold F to right it.
Modes are `server/modes/<id>.js` objects with hooks (listed in `server/modes/index.js`); `ffa` and `coop` are described in `docs/MODES.md`.
