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

## Network: one WebSocket at `/ws`, JSON messages `{t: type, ...}`. perMessageDeflate off.
### Client -> server
- `hello {name, room|null, token|null}`: room null creates one. Token (kept in sessionStorage) rejoins the same player after a drop (server keeps the slot 60 s).
- `team {team:'A'|'B'}`, `settings {map?, mode?, roundTime?, roundsPerHalf?, animalLives?}` (host only), `start` (host only), `end` (host only, back to the lobby)
- `s {p:[x,y,z], v:[x,y,z], y:yaw, x:pitch, f:flags, w:weaponIndex}` at 20 Hz
- `shoot {w:weaponId, o, d:[dirs...], hits:[{id, part, n}]}` n = pellets on that target; `hits` may have `id:'truck'`. Projectile weapons: `{w,o,d:[dir]}`
- `detonate` explodes the sender's c4 charges (RMB with c4 in hand). Mines trigger on animals and wildlife only; sticky ones stay until used or the round ends, max 3 per kind per player
- `reload {w}` informs the others and refills on the server after the reload time (server keeps ammo loosely; the client is the source of ammo in the magazine)
- `atk {k:'primary'|'ability'|'kick', o, d}`; `atkhit {k:'pounce'|'charge', id}` when a moving ability touches someone (id may be 'truck')
- `act {a, id?, seat?}`: a = `pickup`(carcass id) `drop` `throw`(with d) `enter`(seat index) `exit` `steal`(carcass from the bed)
- `hold {k:'revive'|'right'|'unstick', id?, on:true|false}`: key held; the server tracks progress. `unstick` (hunter at the wheel or within 5 m, live phase, truck upright and moved less than 1.5 m for 3 s) takes TRUCK.rightTime and moves the truck with crew and cargo to the nearest road; `righted` follows
- `buy {kind:'weapon'|'upgrade'|'ammo', id}`; `species {s}` next/current species; `quack`; `chat {m}`; `ping {c:clientTime}`
- `tr {p, y:yaw, x:pitch, r:roll, v:[x,y,z], st:steer, b:bump}` 20 Hz from the truck owner; b = vertical speed change if there was a hard landing, else 0
### Server -> client
- `welcome {id, token, room, now}`; `err {m}` (Czech text, fatal ones have `fatal:true`); `pong {c, now}`
- `lobby {room, host, settings, state:'lobby'|'game', players:[{id,name,team,online}]}` on change
- `game {map, mode, settings}` start; client builds the world
- `R {phase:'prep'|'live'|'roundEnd'|'halftime'|'matchEnd', half:1|2, round, endsAt(server ms), hunters:'A'|'B', score:{A,B}, reason?, winner?, players:[P], truck:{hp,maxHp,flipped,seats:[id|null x4],owner,up:{engine,armor,rails}}}` on change, at most 10 Hz
  `P = {id,name,team,role:'hunter'|'animal',species,st:'alive'|'down'|'dead'|'spectate',lives,money,guns:[ids],up:{dmg,acc,reload,vest},hp,maxHp,kills,deaths,pts,sold,carry:carcassId|null,seat:index|null,downUntil,respawnAt,ping}`
- `S {ts, a:[[id,x,y,z,yaw,pitch,flags,w,hp]...], tr:[x,y,z,yaw,pitch,roll,steer,speed], c:[[id,x,y,z,ry]...]}` 20 Hz. `a` contains players in play (numeric ids 1..8) and wildlife (ids >= 100; w = species index). `c` = carcasses that moved since the last snapshot; positions are world positions, also for bed carcasses only when loose; carried and bed carcasses are drawn by the client from `C`.
- `C {list:[{id,s:species,where:'ground'|'bed'|'carried', slot?, by?, p:[x,y,z], wild:boolean, name?}]}` full carcass list on any change
- `W {list:[{id,s}]}` wildlife roster on change
- `ev {l:[event...]}` batched with snapshots. Events:
  `shot {id,w,o,d:[...]}` `reload {id,w}` `atk {id,k}` `dmg {id,by,amt,hp,part,p?}` `down {id,by,w}` `kill {id,by,w,name?,byName?}` (feed) `revive {id,by}`
  `proj {id,w,o,v,by}` `boom {id,p,r,w}` `stick {id,p}` (sticky projectile landed) `projend {id,p}` (bolt hit, no explosion) `poop {id,o,v}` (boom follows) `push {id,v:[x,y,z]}` (the target adds v to its velocity) `slow {id,time,k}` `roar {id}` `quack {id}`
  `spawn {id,p,yaw}` (teleport; own client must obey, also for respawn) `sold {by,money,pts,s}` `eject {id}` `stolen {by}` `eaten {by}` `truckhit {v:[..],amt,by}` (owner applies impulse) `flip {by}` `righted {}` `bought {id,kind,item}` `runover {id,by}`
  `hold {id,k,pct,target}` progress, pct 0 when cancelled `chat {id,name,m}` `msg {m}` (Czech system text)

Clients render remote actors about 100 ms in the past, interpolating snapshots by `ts` (server ms).

## Client modules
`client/main.js` (owned by the game-core agent) wires everything. Interfaces:
```
render/mapView.js   createMapView(map, scene, {quality:'low'|'medium'|'high'}) -> { update(dt, camera, time), setQuality(q), dispose() }   // terrain, props, water, sky, lights, shadow
render/models.js    createHunter({color, name}) / createAnimal(speciesId, {color}) -> Actor { group, setState({speed, vy, flags, pitch, weapon, dt, dead, down, time}), flash(), trigger(name /*'shoot','attack','ability','kick','reload','quack'*/), headY, dispose() }
                    createViewModel() -> { group (child of camera), setWeapon(id|null), setAnimal(speciesId|null), trigger('shoot'|'reload'|'attack'|'ability'|'kick'|'equip', duration?), update({dt, speed, aim:0..1, grounded, sway:[dx,dy], slide, sprint, spin}), muzzle(outVector3) }
                    createTruck() -> { group, setState({steer, speed, hpPct, flipped, up:{engine,armor,rails}, dt, driver:boolean}), bedSlot(i) -> {pos:[x,y,z] local, ry} , dispose() }
                    createCarcass(speciesId) -> Object3D (dead animal lying on its side, origin on the ground)
                    createProjectile('duck'|'dynamite'|'poop'|'bolt'|'egg'|'mine'|'c4') -> Object3D
                    preload(renderer?)  // builds shared geometry and materials once
render/fx.js        createFx(scene, camera) -> { update(dt), tracer(from,to), muzzle(pos,dir), impact(point,normal,groundType), blood(point) (feathers/fluff, comedic), explosion(pos,r), smoke(pos), dust(pos), feathers(pos), shake(amount), shakeOffset:{x,y,r} }   // pooled, no allocation in the loop
ui/ui.js            createUI(root) -> see below
ui/audio.js         createAudio() -> { unlock(), setListener(pos,yaw), play(name,{pos?,vol?,rate?}), engine(on,speed,pos), setAmbient(id|null), setVolume(0..1) }   // WebAudio synthesis
```
Sound names: `shot_<weaponId>` `reload` `empty` `hit` `headshot` `hurt` `kick` `jump` `land` `slide` `step_<groundType>` `boom` `quack` `bite` `growl` `roar` `howl` `oink` `squeak` `cash` `buy` `denied` `throw` `pickup` `truck_hit` `flip` `horn` `round_start` `round_end` `win` `lose` `down` `revive` `tick` `click`

### UI
`createUI(root)` returns:
```
on(event, fn)   // events: create{name} join{name,room} team{team} settings{...} start end leave buy{kind,id} species{s} chat{m} setting{key,value} (sens, volume, fov, quality, invertY) resume
screen(name)    // 'home' | 'lobby' | 'game' | 'loading'
setHomeRoom(code|null)  // came by link: show "Připojit se" as the main action
lobby(lobbyMsg, myId)   // copy-link button builds location.origin + '/?room=' + code
hud({me:P, R, now, weapon, ammo, reserve, reloading, spread, aim, scope, hp, maxHp, stamina, cooldowns:{atk,ability}, speed, prompt:string|null, hold:{label,pct}|null, truck, fps, ping, compass:[{kind:'shop'|'truck'|'mate'|'down', angle, dist, name?}]})  // called each frame; must touch the DOM only when values change
hitmarker(kind:'hit'|'head'|'kill'), damageFrom(angle), kill(text entries {by,victim,weapon,byTeam,team}), toast(text,kind), popup(text) (e.g. "+3 body"), chat({name,m,team}), banner(title, sub, ms)
shop(open:boolean, {me:P, truck, canBuy}) ; isShopOpen()
species(open, {current, lives, respawnAt}) ; isSpeciesOpen()
scoreboard(open, R, myId), pause(open), matchEnd(R, myId), settings -> current {sens, volume, fov, quality, invertY} persisted in localStorage
isTyping() -> boolean (chat input focused), openChat()
```

## Controls
WASD, mouse, Space jump/fly up, Shift sprint, C slide/crouch (Ctrl is NOT used: Ctrl+W closes the tab), Q/E lean,
F use (enter/exit truck, pick up, steal; hold: revive, right the truck), G throw carcass, V kick, LMB fire/attack, RMB aim/ability,
R reload, wheel switches weapon, 1-5 select a category (1 pistole, 2 samopaly/brokovnice, 3 pušky/odstřelovačky, 4 těžké/speciální, 5 výbušniny; repeated press cycles), B shop, T quack/horn, Tab scoreboard, Enter chat, Esc pause, N choose species (animal).

## Rules of the team mode
Data in `TEAM_MODE`. Two halves; team A hunts first, then swap. Each half: roundsPerHalf rounds. prep: hunters at the shop buy, frozen inside 14 m of the shop; animals choose a species and hide; nobody takes damage.
Hunters: one life per round. hp 0 -> `down` for bleedTime; a teammate holds F for reviveTime; otherwise dead until the next round. Animals: animalLives per round, respawn after respawnTime, choosing any species.
A dead animal (player or wildlife) leaves a carcass. Carcasses inside the sell zone (in the bed, on the ground or carried) are sold: sale money is split equally among the hunters, points go to the hunter team.
A round ends when time runs out, all hunters are down/dead, or all player animals are out of lives (wipeBonus). With no players on one side the round simply runs its time (solo practice must work with 1 player).
Money, guns and upgrades last for the half. Friendly fire is on for hunters at 50 %. Animals do not hurt each other. The truck resets to its spawn at each round. Seats can be taken in prep, but it has no owner (cannot be driven) until live. A truck inside a wall or under the ground is moved to the nearest road by the server.
A player who loses the connection counts as still playing for 10 s, so a short dropout does not end a round.
The truck at 0 hp flips: everybody and the cargo is thrown out; hunters hold F to right it.
Modes are `server/modes/<id>.js` objects with hooks, so free-for-all and co-op can be added later.
