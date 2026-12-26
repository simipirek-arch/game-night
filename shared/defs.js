// All tunable game data. Used by both the server and the client.
// Units: metres, seconds, degrees where noted. In-game names are Czech.

export const NET_HZ = 30; // server ticks, snapshots and client states per second
export const MAX_PLAYERS = 8;

// Bit flags in actor state (see docs/CONTRACT.md)
export const F = {
  GROUND: 1, SLIDE: 2, WALLRUN: 4, CROUCH: 8, AIM: 16, SPRINT: 32,
  LEAN_L: 64, LEAN_R: 128, FLY: 256, CARRY: 512, SEATED: 1024, RELOAD: 2048,
  ABILITY: 4096, WALL_LEFT: 8192, // WALL_LEFT: wall is on the left during WALLRUN
  BURROW: 16384, TOUGH: 32768, // set by the server only: rabbit under the ground, boar with a thick skin
};

// kind: 'hitscan' | 'projectile'. dmg is per pellet. spread/aimSpread are cone half-angles in degrees.
// rpm = rounds per minute. auto = hold to fire. falloff = [start, end, minMultiplier].
// recoil = [up, side] degrees per shot. zoom = field-of-view divisor when aiming.
export const WEAPONS = {
  pistol:   { name: 'Kačenka 9',       cat: 'pistole',  price: 0,    kind: 'hitscan', dmg: 24, head: 2.5, rpm: 380, auto: false, mag: 12, reserve: 72,  reload: 1.4, pellets: 1, spread: 0.9, aimSpread: 0.2,  recoil: [0.9, 0.3], falloff: [25, 60, 0.6],  zoom: 1.25, move: 1.0 },
  deagle:   { name: 'Pouštní kvákal',  cat: 'pistole',  price: 350,  kind: 'hitscan', dmg: 58, head: 2.3, rpm: 170, auto: false, mag: 7,  reserve: 35,  reload: 1.8, pellets: 1, spread: 1.5, aimSpread: 0.25, recoil: [3.0, 0.8], falloff: [30, 80, 0.6],  zoom: 1.3,  move: 0.97 },
  smg:      { name: 'Hadice 90',       cat: 'samopaly', price: 600,  kind: 'hitscan', dmg: 17, head: 1.9, rpm: 850, auto: true,  mag: 50, reserve: 150, reload: 2.2, pellets: 1, spread: 2.2, aimSpread: 1.1,  recoil: [0.5, 0.35], falloff: [18, 50, 0.5], zoom: 1.2,  move: 0.98 },
  double:   { name: 'Dědova dvojka',   cat: 'brokovnice', price: 450, kind: 'hitscan', dmg: 13, head: 1.4, rpm: 280, auto: false, mag: 2, reserve: 40,  reload: 1.9, pellets: 12, spread: 5.0, aimSpread: 4.0, recoil: [5.5, 1.2], falloff: [9, 32, 0.2],  zoom: 1.1,  move: 0.97, shoveSelf: 5 },
  pump:     { name: 'Pumpička 8',      cat: 'brokovnice', price: 700, kind: 'hitscan', dmg: 12, head: 1.4, rpm: 75,  auto: false, mag: 7, reserve: 35,  reload: 2.8, pellets: 10, spread: 3.4, aimSpread: 2.6, recoil: [3.6, 0.8], falloff: [13, 42, 0.25], zoom: 1.15, move: 0.95 },
  ak:       { name: 'Vodka 47',        cat: 'pušky',    price: 1100, kind: 'hitscan', dmg: 33, head: 2.5, rpm: 600, auto: true,  mag: 30, reserve: 90,  reload: 2.3, pellets: 1, spread: 1.6, aimSpread: 0.45, recoil: [1.15, 0.5], falloff: [40, 100, 0.7], zoom: 1.35, move: 0.93 },
  m4:       { name: 'Tichošlápek',     cat: 'pušky',    price: 1100, kind: 'hitscan', dmg: 27, head: 2.5, rpm: 680, auto: true,  mag: 25, reserve: 100, reload: 2.1, pellets: 1, spread: 1.2, aimSpread: 0.3,  recoil: [0.8, 0.3], falloff: [40, 100, 0.7], zoom: 1.4,  move: 0.94, silent: true },
  hunting:  { name: 'Myslivecká kulovnice', cat: 'odstřelovačky', price: 800, kind: 'hitscan', dmg: 85, head: 2.2, rpm: 50, auto: false, mag: 5, reserve: 25, reload: 2.7, pellets: 1, spread: 3.0, aimSpread: 0.05, recoil: [3.4, 0.6], falloff: [100, 200, 0.8], zoom: 3.2, scope: true, move: 0.94 },
  awp:      { name: 'Slonobijka',      cat: 'odstřelovačky', price: 2000, kind: 'hitscan', dmg: 190, head: 2.5, rpm: 38, auto: false, mag: 5, reserve: 15, reload: 3.4, pellets: 1, spread: 5.5, aimSpread: 0.02, recoil: [6.0, 1.0], falloff: [200, 300, 0.9], zoom: 5.0, scope: true, move: 0.85 },
  minigun:  { name: 'Rotačák',         cat: 'těžké',    price: 2600, kind: 'hitscan', dmg: 15, head: 1.7, rpm: 1500, auto: true, mag: 200, reserve: 200, reload: 4.8, pellets: 1, spread: 2.8, aimSpread: 1.9, recoil: [0.3, 0.3], falloff: [25, 70, 0.5], zoom: 1.15, spinup: 0.7, move: 0.72 },
  ducknade: { name: 'Kachnomet',       cat: 'těžké',    price: 1500, kind: 'projectile', dmg: 105, head: 1, rpm: 70, auto: false, mag: 4, reserve: 16, reload: 3.0, pellets: 1, spread: 0.8, aimSpread: 0.3, recoil: [3.0, 0.5], falloff: [999, 999, 1], zoom: 1.2, move: 0.88, proj: { speed: 38, gravity: 14, radius: 5.5, fuse: 4, impact: true, bounce: 0, model: 'duck' } },
  dynamite: { name: 'Dynamit',         cat: 'výbušniny', price: 250, kind: 'projectile', dmg: 160, head: 1, rpm: 60, auto: false, mag: 1, reserve: 3, reload: 0.8, pellets: 1, spread: 0, aimSpread: 0, recoil: [0, 0], falloff: [999, 999, 1], zoom: 1, move: 1.0, proj: { speed: 17, gravity: 18, radius: 7.5, fuse: 2.6, impact: false, bounce: 0.35, model: 'dynamite' } },
  revolver: { name: 'Šerifův bubínek', cat: 'pistole',  price: 450,  kind: 'hitscan', dmg: 72, head: 2.2, rpm: 110, auto: false, mag: 6,  reserve: 30,  reload: 2.4, pellets: 1, spread: 1.3, aimSpread: 0.15, recoil: [4.0, 0.8], falloff: [35, 90, 0.7],  zoom: 1.4,  move: 0.97 },
  autopistol: { name: 'Klovák auto',   cat: 'pistole',  price: 400,  kind: 'hitscan', dmg: 16, head: 1.9, rpm: 950, auto: true,  mag: 20, reserve: 100, reload: 1.6, pellets: 1, spread: 2.8, aimSpread: 1.5,  recoil: [0.8, 0.6], falloff: [14, 40, 0.5],  zoom: 1.15, move: 1.0 },
  uzi:      { name: 'Mlátička 10',     cat: 'samopaly', price: 500,  kind: 'hitscan', dmg: 19, head: 1.9, rpm: 800, auto: true,  mag: 30, reserve: 120, reload: 1.9, pellets: 1, spread: 2.5, aimSpread: 1.3,  recoil: [0.7, 0.5], falloff: [16, 45, 0.5],  zoom: 1.2,  move: 0.99 },
  autoshot: { name: 'Sekáček na zelí', cat: 'brokovnice', price: 1400, kind: 'hitscan', dmg: 8, head: 1.4, rpm: 260, auto: true, mag: 8, reserve: 40,  reload: 2.9, pellets: 9, spread: 4.2, aimSpread: 3.4, recoil: [2.4, 0.9], falloff: [10, 34, 0.2],  zoom: 1.1,  move: 0.92 },
  burst:    { name: 'Trojkvák',        cat: 'pušky',    price: 900,  kind: 'hitscan', dmg: 30, head: 2.4, rpm: 900, auto: false, burst: 3, burstDelay: 0.32, mag: 24, reserve: 96, reload: 2.2, pellets: 1, spread: 1.4, aimSpread: 0.35, recoil: [0.8, 0.35], falloff: [40, 100, 0.7], zoom: 1.4, move: 0.94 },
  dmr:      { name: 'Krátkozraký ostrostřelec', cat: 'odstřelovačky', price: 1300, kind: 'hitscan', dmg: 52, head: 2.3, rpm: 220, auto: false, mag: 12, reserve: 48, reload: 2.5, pellets: 1, spread: 2.4, aimSpread: 0.1, recoil: [2.0, 0.5], falloff: [80, 160, 0.8], zoom: 2.6, scope: true, move: 0.92 },
  crossbow: { name: 'Tichá kuše',      cat: 'speciální', price: 650, kind: 'projectile', dmg: 120, head: 1.8, rpm: 60, auto: false, mag: 1, reserve: 18, reload: 1.5, pellets: 1, spread: 0.6, aimSpread: 0.05, recoil: [1.2, 0.2], falloff: [999, 999, 1], zoom: 1.8, move: 0.97, silent: true, proj: { speed: 75, gravity: 9, radius: 0, fuse: 5, impact: true, direct: true, bounce: 0, model: 'bolt' } },
  lmg:      { name: 'Pan Kulomet',     cat: 'těžké',    price: 1800, kind: 'hitscan', dmg: 28, head: 2.1, rpm: 700, auto: true,  mag: 100, reserve: 100, reload: 4.6, pellets: 1, spread: 3.0, aimSpread: 1.0, recoil: [0.9, 0.6], falloff: [40, 100, 0.65], zoom: 1.3, move: 0.8 },
  railgun:  { name: 'Bleskovod',       cat: 'speciální', price: 2300, kind: 'hitscan', dmg: 150, head: 1.6, rpm: 45, auto: false, mag: 3, reserve: 12, reload: 3.2, pellets: 1, spread: 0.3, aimSpread: 0.0, recoil: [4.5, 0.5], falloff: [300, 400, 1], zoom: 2.0, move: 0.88, pierce: true, beam: true }, // pierces actors
  lever:    { name: 'Kovbojka',        cat: 'pušky',    price: 750,  kind: 'hitscan', dmg: 62, head: 2.3, rpm: 130, auto: false, mag: 8, reserve: 40, reload: 2.8, pellets: 1, spread: 1.5, aimSpread: 0.2, recoil: [2.6, 0.5], falloff: [45, 110, 0.7], zoom: 1.5, move: 0.96 },
  tommy:    { name: 'Mafián 1928',     cat: 'samopaly', price: 850,  kind: 'hitscan', dmg: 22, head: 1.9, rpm: 720, auto: true, mag: 50, reserve: 150, reload: 2.7, pellets: 1, spread: 2.3, aimSpread: 1.2, recoil: [0.75, 0.45], falloff: [20, 55, 0.5], zoom: 1.2, move: 0.93 },
  musket:   { name: 'Mušketa po prapradědovi', cat: 'speciální', price: 550, kind: 'hitscan', dmg: 165, head: 1.6, rpm: 60, auto: false, mag: 1, reserve: 14, reload: 3.6, pellets: 1, spread: 2.0, aimSpread: 0.5, recoil: [6, 1], falloff: [35, 90, 0.5], zoom: 1.5, move: 0.95 },
  flamer:   { name: 'Rožnič',          cat: 'těžké',    price: 1700, kind: 'hitscan', dmg: 6, head: 1, rpm: 600, auto: true, mag: 80, reserve: 160, reload: 3.4, pellets: 1, spread: 5, aimSpread: 4, recoil: [0.1, 0.1], falloff: [8, 13, 0.3], range: 13, zoom: 1.05, move: 0.88, flame: true, burn: { dps: 12, time: 3 } }, // a cone of fire, sets animals alight; water puts it out
  harpoon:  { name: 'Harpuna na velryby', cat: 'speciální', price: 900, kind: 'projectile', dmg: 70, head: 1.4, rpm: 50, auto: false, mag: 1, reserve: 12, reload: 2.2, pellets: 1, spread: 0.5, aimSpread: 0.1, recoil: [2.5, 0.4], falloff: [999, 999, 1], zoom: 1.4, move: 0.94, proj: { speed: 55, gravity: 8, radius: 0, fuse: 1.2, impact: true, direct: true, pull: 16, bounce: 0, model: 'harpoon' } }, // drags the animal towards the shooter
  netgun:   { name: 'Síťomet',         cat: 'speciální', price: 700, kind: 'projectile', dmg: 5, head: 1, rpm: 45, auto: false, mag: 1, reserve: 8, reload: 2.6, pellets: 1, spread: 0.6, aimSpread: 0.3, recoil: [2, 0.4], falloff: [999, 999, 1], zoom: 1.2, move: 0.96, proj: { speed: 32, gravity: 9, radius: 0, fuse: 2, impact: true, direct: true, root: 2, bounce: 0, model: 'net' } }, // the animal cannot move for root seconds, ducks fall down
  // Explosives. mag 1 = thrown by hand. sticky = stays where it lands.
  egg:      { name: 'Výbušné vejce',   cat: 'výbušniny', price: 200, kind: 'projectile', dmg: 95, head: 1, rpm: 80, auto: false, mag: 1, reserve: 4, reload: 0.6, pellets: 1, spread: 0, aimSpread: 0, recoil: [0, 0], falloff: [999, 999, 1], zoom: 1, move: 1.0, proj: { speed: 22, gravity: 18, radius: 5, fuse: 5, impact: true, bounce: 0, model: 'egg' } },
  mine:     { name: 'Kravinec s překvapením', cat: 'výbušniny', price: 300, kind: 'projectile', dmg: 150, head: 1, rpm: 50, auto: false, mag: 1, reserve: 2, reload: 0.9, pellets: 1, spread: 0, aimSpread: 0, recoil: [0, 0], falloff: [999, 999, 1], zoom: 1, move: 1.0, proj: { speed: 6, gravity: 20, radius: 5.5, fuse: 90, impact: false, bounce: 0, sticky: true, arm: 1.2, trigger: 2.2, model: 'mine' } }, // explodes when an animal or wildlife comes within trigger metres
  c4:       { name: 'Dort na dálku',   cat: 'výbušniny', price: 400, kind: 'projectile', dmg: 210, head: 1, rpm: 60, auto: false, mag: 1, reserve: 2, reload: 0.8, pellets: 1, spread: 0, aimSpread: 0, recoil: [0, 0], falloff: [999, 999, 1], zoom: 1, move: 1.0, proj: { speed: 10, gravity: 20, radius: 8, fuse: 90, impact: false, bounce: 0, sticky: true, remote: true, model: 'c4' } }, // RMB detonates all of the owner's charges
};
export const WEAPON_IDS = Object.keys(WEAPONS); // index is sent over the network

export const HUNTER = {
  name: 'Lovec', hp: 100, radius: 0.38, height: 1.8, eye: 1.62, crouchHeight: 1.1, crouchEye: 0.95,
  walk: 5.6, sprint: 8.6, accel: 70, airAccel: 22, friction: 9, jump: 7.4, gravity: 21,
  slideBoost: 12.5, slideFriction: 1.15, slideCooldown: 0.6,
  wallrunTime: 1.5, wallrunSpeed: 9.5, wallrunGravity: 3.0, wallJump: [7.0, 6.8], // [away, up]
  leanAngle: 14, leanOffset: 0.45,
  kick: { range: 2.4, cone: 60, dmg: 15, force: 11, cooldown: 0.7 },
  bleedTime: 15, reviveTime: 3, reviveHp: 50, regenDelay: 7, regen: 6,
};

// atk = primary attack, ability = right mouse button, special = key E. Resolved on the server as a cone in front of the animal.
// cone is the half-angle in degrees. value = sale price in money. carry = can carry a carcass.
export const ANIMALS = {
  duck:   { name: 'Kachna',  icon: '🦆', hp: 45,  radius: 0.35, height: 0.8, eye: 0.7,  walk: 6,   sprint: 9,    jump: 6,   gravity: 20, value: 90,  carry: false, fly: { speed: 13, boost: 19, stamina: 7, recover: 2.2 },
            atk: { name: 'Klovnutí', dmg: 14, range: 2.0, cone: 50, cooldown: 0.4, force: 3 },
            ability: { name: 'Bombička', type: 'poop', dmg: 45, radius: 3.5, cooldown: 3.0 },
            special: { name: 'Střemhlavý útok', type: 'dive', dmg: 50, speed: 30, time: 1.4, force: 12, range: 2.0, cooldown: 8, desc: 'Ze vzduchu se vrhne tam, kam koukáš.' },
            desc: 'Létá a bombarduje shora. Nic nevydrží.' },
  rabbit: { name: 'Králík',  icon: '🐇', hp: 60,  radius: 0.35, height: 0.8, eye: 0.65, walk: 8.5, sprint: 13.5, jump: 9.5, gravity: 20, value: 70,  carry: false,
            atk: { name: 'Hryz', dmg: 20, range: 2.0, cone: 50, cooldown: 0.4, force: 4 },
            ability: { name: 'Superskok', type: 'leap', up: 13, forward: 13, dmg: 0, cooldown: 3.5 },
            special: { name: 'Nora', type: 'burrow', time: 3, speed: 9, blast: 0.5, cooldown: 12, desc: '3 s pod zemí, kulky tě netrefí. Dalším E vyskočíš.' },
            desc: 'Nejrychlejší. Vyskočí i na střechu.' },
  wolf:   { name: 'Vlk',     icon: '🐺', hp: 115, radius: 0.5,  height: 1.1, eye: 1.0,  walk: 7,   sprint: 11.5, jump: 7.5, gravity: 21, value: 150, carry: true,
            atk: { name: 'Kousnutí', dmg: 30, range: 2.4, cone: 50, cooldown: 0.65, force: 4 },
            ability: { name: 'Skok na kořist', type: 'pounce', up: 5, forward: 17, dmg: 40, range: 2.4, cooldown: 5 },
            special: { name: 'Vytí', type: 'howl', time: 5, radius: 20, haste: 1.2, cooldown: 14, desc: 'Zvěř 5 s vidí lovce i přes zdi a blízká běží rychleji.' },
            desc: 'Skočí na lovce a krade úlovky z korby.' },
  boar:   { name: 'Divočák', icon: '🐗', hp: 190, radius: 0.6,  height: 1.2, eye: 1.05, walk: 6,   sprint: 10,   jump: 6,   gravity: 22, value: 170, carry: true,
            atk: { name: 'Kly', dmg: 34, range: 2.5, cone: 55, cooldown: 0.8, force: 8 },
            ability: { name: 'Beranění', type: 'charge', speed: 19, time: 1.1, dmg: 60, force: 16, truckDmg: 180, range: 2.6, cooldown: 6 },
            special: { name: 'Tlustá kůže', type: 'tough', time: 4, reduce: 0.6, cooldown: 12, desc: '4 s dostáváš o 60 % menší poškození.' },
            desc: 'Rozběhne se a odhodí všechno v cestě, i auto.' },
  bear:   { name: 'Medvěd',  icon: '🐻', hp: 340, radius: 0.85, height: 2.0, eye: 1.8,  walk: 5,   sprint: 8.8,  jump: 6,   gravity: 22, value: 320, carry: true,
            atk: { name: 'Tlapa', dmg: 55, range: 3.1, cone: 60, cooldown: 1.0, force: 12, truckDmg: 130 },
            ability: { name: 'Řev', type: 'roar', radius: 12, dmg: 0, slow: 0.5, time: 3, cooldown: 9 },
            // windup = seconds from the key press to the slam; lift = upward speed of the tossed hunters
            special: { name: 'Zemětřas', type: 'quake', dmg: 35, radius: 7, windup: 0.35, lift: 9.5, force: 4, truckDmg: 120, truckLift: 7.5, cooldown: 11, desc: 'Úder do země vyhodí lovce i auto do vzduchu.' },
            desc: 'Pomalý tank. Převrátí auto a řevem zpomalí lovce.' },
};
export const ANIMAL_IDS = Object.keys(ANIMALS); // index is sent over the network

/** The rare boss of the wildlife: a huge bear. `scale` is for the picture; reward is shared by the hunters, points go to their team. */
export const BOSS = { ...ANIMALS.bear, name: 'Brumla, král lesa', hp: 900, scale: 1.35, radius: 1.1, height: 2.6, eye: 2.4, walk: 4.5, sprint: 8,
  atk: { ...ANIMALS.bear.atk, dmg: 75, range: 3.6 }, reward: 600, points: 4, value: 2, chance: 0.4 }; // value = factor of the sale price

/** What the computer-controlled animals do. Metres, seconds; dmg is what they really deal. */
export const WILD = {
  mix: [['duck', 3], ['rabbit', 2], ['wolf', 2], ['boar', 1]], // how many live at once; a missing one comes back after respawn
  respawn: 15, sight: 15, noise: 28, biteScale: 0.6, armScale: 0.45, howlRadius: 45, moods: ['alert', 'warn', 'flee', 'howl', 'charge', 'stun', 'steal', 'rage'],
  rabbit: { dig: 2.4, digEvery: 12, warn: 25, thiefEvery: 30, loot: 0.3 },
  duck: { alt: 9, bombEvery: 2.6, bombs: 4, bombDmg: 25, bombRadius: 3 },
  wolf: { stalk: 18, retreat: 0.35, pounce: { dmg: 22, forward: 13, up: 4, cooldown: 4.5 }, eat: 9 },
  boar: { guard: 11, warn: 1.3, speed: 16, time: 1.3, dmg: 34, force: 14, truckDmg: 90, stun: 2.6, rest: 2.2 },
  bear: { smell: 60, roarEvery: 13, truckDmg: 110, rip: 2 },
};

/** Players controlled by the server. barrels = chance to hit a barrel beside an enemy (none = never tries). react = seconds before the first shot, err = aiming error in degrees, turn = degrees per second. */
export const BOT = {
  names: ['Franta', 'Pepa', 'Mařka', 'Lojza', 'Božena', 'Venca', 'Jarda', 'Květa', 'Standa', 'Blažena', 'Vašek', 'Růža'],
  levels: {
    easy: { name: 'Lehcí', react: 0.85, err: 4.6, turn: 200, gap: 0.17, bold: 0.5 },
    normal: { name: 'Normální', react: 0.5, err: 2.7, turn: 320, gap: 0.12, bold: 0.75, barrels: 0.35 },
    hard: { name: 'Těžcí', react: 0.28, err: 1.5, turn: 480, gap: 0.08, bold: 1, barrels: 0.7 },
  },
};

export const TRUCK = {
  name: 'Kachnomobil', hp: 600, length: 5.2, width: 2.2, height: 1.9, wheelBase: 3.1, wheelRadius: 0.45,
  maxSpeed: 21, reverse: 8, accel: 10, brake: 24, steer: 2.1, grip: 6, gravity: 20,
  // Local seat offsets (x right, y up from the ground, z back; the truck faces -Z).
  seats: [
    { id: 'driver',    pos: [-0.5, 0.95, -0.35], shoot: false },
    { id: 'passenger', pos: [0.5, 0.95, -0.35],  shoot: true },
    { id: 'bed1',      pos: [-0.45, 1.15, 0.95],  shoot: true },
    { id: 'bed2',      pos: [0.45, 1.15, 0.95],   shoot: true },
  ],
  bed: { min: [-0.95, 0.9, 0.4], max: [0.95, 2.4, 2.5], floor: 0.95, slots: 10 }, // local box that catches carcasses
  enterRange: 3.2, rightTime: 3, rightHp: 0.6, runoverSpeed: 6, runoverDmg: 7, // damage per m/s above runoverSpeed
  bumpEject: 7, // vertical speed change (m/s) that throws a carcass out of the bed
};

// Bought once per half. level prices in order.
export const UPGRADES = {
  dmg:    { name: 'Větší ráže',      desc: '+15 % poškození',      who: 'hunter', prices: [400, 800, 1400], step: 0.15 },
  acc:    { name: 'Lepší muška',     desc: '-20 % rozptyl a zpětný ráz', who: 'hunter', prices: [300, 600, 1000], step: 0.2 },
  reload: { name: 'Mastné prsty',    desc: '-15 % doba nabíjení',  who: 'hunter', prices: [300, 600, 1000], step: 0.15 },
  vest:   { name: 'Myslivecká vesta', desc: '+25 zdraví',          who: 'hunter', prices: [500, 1000], step: 25 },
  engine: { name: 'Tuning motoru',   desc: 'Auto: +15 % rychlost', who: 'truck',  prices: [500, 900], step: 0.15 },
  armor:  { name: 'Pancéřování',     desc: 'Auto: +40 % výdrž',    who: 'truck',  prices: [500, 900], step: 0.4 },
  rails:  { name: 'Vyšší bočnice',   desc: 'Úlovky nevypadávají z korby', who: 'truck', prices: [600], step: 1 },
  gun:    { name: 'Kulomet na korbě', desc: 'Auto: střílí z něj ten, kdo sedí na korbě vlevo', who: 'truck', prices: [1200], step: 1 },
  nitro:  { name: 'Nitro',           desc: 'Auto: Shift = o 60 % rychlejší na 2,5 s', who: 'truck', prices: [800], step: 0.6, time: 2.5, recharge: 12 },
  spikes: { name: 'Ostny na nárazník', desc: 'Auto: přejetí +60 %, nárazy zvěře −50 %', who: 'truck', prices: [700], step: 0.6, guard: 0.5 },
};
/** Levels of the truck's upgrades at the start of a half. */
export const freshTruckUp = () => Object.fromEntries(Object.entries(UPGRADES).filter(([, u]) => u.who === 'truck').map(([id]) => [id, 0]));

/**
 * The machine gun on the bed (upgrade `gun`), fired from the seat `seat` instead of the gun in hand. It has no ammunition: every shot adds
 * `heat`, `cool` goes down per second after `rest` seconds without a shot; at 1 it is overheated and silent until it is down to `restart`.
 */
export const MOUNTED = {
  id: 'mounted', name: 'Kulomet na korbě', cat: 'těžké', sound: 'shot_lmg', seat: 2, kind: 'hitscan', dmg: 21, head: 1.8, rpm: 720, auto: true, pellets: 1, spread: 1.5, recoil: [0.25, 0.25],
  falloff: [35, 95, 0.55], heat: 0.021, cool: 0.36, rest: 0.35, restart: 0.35, pivot: [-0.45, 2.08, 0.95], eye: 1.35, // metres: middle of the ring at the height of the gun, eye of the gunner above the seat
};

/**
 * Things on the maps that people can use or break; where they are is in shared/maps/gadgets.js, the rules in server/gadgets.js.
 * again = seconds until it is back (none = next round; in a free-for-all after `soloAgain`). r and h = size for bullets and bodies.
 */
export const GADGETS = {
  barrel:     { name: 'Výbušný sud', r: 0.34, h: 1.0, solid: true, fuse: 0.4, chain: [0.12, 0.3], radius: 5.5, dmg: 115, soloAgain: 60 },
  crate:      { name: 'Bedna s kořistí', r: 0.5, h: 0.9, solid: true, soloAgain: 45, money: [80, 200], hp: 50, haste: { time: 6, k: 1.25 } },
  trap:       { name: 'Medvědí past', r: 0.4, h: 0.22, trigger: 0.62, hold: 1.5, dmg: 12, again: 25 },
  trampoline: { name: 'Trampolína', r: 1.45, h: 0.55, up: 14.5, truckUp: 6 },
  stand:      { name: 'Párky v rohlíku', who: 'hunter', prompt: 'dát si párek (+40 zdraví)', r: 0.9, h: 2.3, reach: 2.6, heal: 40, again: 30 },
  feeder:     { name: 'Krmelec', who: 'animal', prompt: 'nažrat se z krmelce (+40 zdraví)', r: 0.9, h: 1.9, reach: 2.6, heal: 40, again: 30 },
  zipline:    { name: 'Lanovka', prompt: 'chytit se lana', speed: 14, reach: 2.4, height: 2.9, hang: 2.05 }, // height of the rope above the ground at its ends, hang = feet below the rope
};
/** Animals on big maps travel between burrows (map.burrows). Metres, seconds. */
export const BURROW = { reach: 2.6, time: 1.5, cooldown: 12 };
/** Big maps: how much faster the truck is on a road. */
export const ROAD_SPEED = 1.25;
export const HORN = { radius: 20 }; // metres in which the horn of the truck scares ducks and rabbits
/** Causes of damage that are not weapons somebody owns. */
const HAZARDS = { barrel: GADGETS.barrel, trap: GADGETS.trap, mounted: MOUNTED, bolt: { name: 'Blesk' }, gift: { name: 'Dárek' } };
export const AMMO_PRICE = 60; // refills everything

/** What a hunter can carry. Slots 0-3 hold guns, slots 4-5 explosives. refund = share of the price for a replaced or sold weapon. */
export const LOADOUT = { guns: 4, explosives: 2, size: 6, refund: 0.5 };
export const isExplosive = (id) => WEAPONS[id].cat === 'výbušniny';
/** Slot numbers [from, to) that fit a weapon. */
export const slotRange = (id) => (isExplosive(id) ? [LOADOUT.guns, LOADOUT.size] : [0, LOADOUT.guns]);
export const refundOf = (id) => Math.round(WEAPONS[id].price * LOADOUT.refund);
/** Slot a new weapon goes to: a free one, else the wanted one, else the one with the cheapest weapon. slots = [id|null x6]. */
export function slotFor(slots, id, wanted = null) {
  const [from, to] = slotRange(id), fits = Number.isInteger(wanted) && wanted >= from && wanted < to;
  if (fits && !slots[wanted]) return wanted;
  let cheapest = from;
  for (let i = from; i < to; i++) {
    if (!slots[i]) return i;
    if (WEAPONS[slots[i]].price < WEAPONS[slots[cheapest]].price) cheapest = i;
  }
  return fits ? wanted : cheapest;
}
/** The last gun cannot be sold; explosives can. */
export const canSell = (slots, i) => !!slots[i] && (i >= LOADOUT.guns || slots.slice(0, LOADOUT.guns).filter(Boolean).length > 1);

/** Seconds added to the pause after a hunt when its last or best moment is shown again. */
export const REPLAY_PAUSE = 1.5;
export const TEAM_MODE = {
  id: 'teams', name: 'Lovci proti zvěři', roundsPerHalf: 3, roundTime: 120, prepTime: 15, roundEndTime: 6,
  halftime: 12, matchEndTime: 25, animalLives: 5, respawnTime: 6, startMoney: 500, roundMoney: 400,
  killMoney: 100, assistMoney: 50, assistTime: 10, wildKillMoney: 30, killPoints: 3, hunterKillPoints: 8, wildKillPoints: 0, salePoints: 2, wildSalePoints: 1, wipeBonus: 10, // hunterKillPoints go to the animals; wipeBonus to the side that wipes the other out
  wildlife: 8, eatTime: 5, // an animal carrying a carcass for eatTime seconds eats it and gains a life
};

// Everybody against everybody. Seconds, money, points.
export const FFA_MODE = {
  id: 'ffa', name: 'Všichni proti všem', time: 600, prepTime: 15, matchEndTime: 25, respawnTime: 4, shield: 2, shopTime: 10, // shield = unhurt after a respawn
  points: { animalKill: 2, hunterKill: 3, sale: 3, wildSale: 1, eaten: 2, wildEaten: 1, bounty: 1 }, // xKill: the victim was x
  startMoney: 600, killMoney: 200, wildKillMoney: 30, assistMoney: 60, bounty: 200, spotEvery: 20, spotTime: 4, zoneTime: 150, // zoneTime: big maps, the hunt moves to another district
  wildlife: 6, eatTime: 5,
};
// Hunters together against the computer. Everything that depends on the number of hunters n is base + perHunter * n, rounded.
export const COOP_MODE = {
  id: 'coop', name: 'Společný lov', firstBreak: 30, breakTime: 25, matchEndTime: 25, startMoney: 700, lateMoney: 350,
  waveMoney: 400, failMoney: 150, killMoney: 60, killPoints: 1, salePoints: 2, revivePoints: 2, bossPoints: 10,
  failGrowth: 0.2, maxAlive: 16, friendlyFire: 0.25, wildlife: 0, eatTime: 9, shopHp: 900,
  alone: { time: 3, push: 9, range: 7 }, // somebody without team-mates gets up by himself after `time` seconds, once per wave, and throws the animals around him back
  // goal: 'deliver' carcasses | 'kill' | 'shop' = kill all before the shop falls | 'cargo' = keep `keep` of `cargo` pieces | 'boss'
  // herd: [species, base, perHunter, {arm, orders}], orders 'hunt' | 'shop' | 'truck' | none = lives its own life. endless = the killed come back.
  waves: [
    { name: 'Rozcvička', desc: 'Králíci a kachny. Ulovte je a doneste k obchodu.', goal: 'deliver', need: [1, 1], time: 150, endless: true, herd: [['rabbit', 3, 0.6], ['duck', 3, 0.6]] },
    { name: 'Vlčí smečka', desc: 'Vlci chtějí sežrat náklad na korbě. Braňte auto!', goal: 'cargo', cargo: 6, keep: 3, time: 120, herd: [['wolf', 2, 0.8, { orders: 'truck' }], ['wolf', 1, 0.7, { orders: 'hunt' }]] },
    { name: 'Kachní letka', desc: 'Bombardují ze vzduchu. Sestřelte je!', goal: 'kill', time: 130, herd: [['duck', 5, 1.6, { orders: 'hunt' }], ['rabbit', 1, 0.2]] },
    { name: 'Stampeda', desc: 'Divočáci se valí na obchod. Zastavte je, než ho rozeberou!', goal: 'shop', time: 150, herd: [['boar', 2, 0.9, { orders: 'shop' }], ['boar', 1, 0.3, { orders: 'shop', arm: 'axe' }], ['rabbit', 2, 0.3, { orders: 'shop' }]] },
    { name: 'Noc v mlze', desc: 'Medvědi s motorovkou a vlci. Dovezte úlovky, než se zešeří úplně.', goal: 'deliver', need: [2, 0.5], time: 180, event: 'fog', endless: true, herd: [['wolf', 2, 0.6, { orders: 'hunt' }], ['bear', 0.6, 0.25, { orders: 'hunt', arm: 'chainsaw' }], ['boar', 0.6, 0.3, { orders: 'hunt', arm: 'nailgun' }]] },
    { name: 'Medvěd Brumla s motorovkou', desc: 'Nech ho narazit do zdi: omráčený dostává dvojnásob. Hlava je jeho slabina.', goal: 'boss', time: 300, herd: [] },
  ],
};
/** The final boss. hp = base + perHunter * n; phases by the share of hp left: 1, 2 below phase2, 3 below phase3. */
export const BRUMLA = {
  name: 'Medvěd Brumla', hp: [2200, 1200], phase2: 0.66, phase3: 0.33, arm: 'chainsaw', dps: 42, reach: 3.9, speed: [6.4, 6.8, 8],
  body: 0.7, head: 1.15, dazed: 2, stun: 3.5, // factors of the damage he takes
  charge: { speed: 17, time: 1.7, dmg: 38, force: 17, truckDmg: 160, stun: 3.5, rest: 1.5, every: [9, 8, 6] },
  dynamite: { every: 7, scale: 0.4 }, wolves: { every: 22, count: [1, 0.35], max: 5 }, roarEvery: 14, quakeEvery: 9, quakeScale: 0.8,
};

// solo = everybody is an enemy of everybody; pick = players choose hunter or animal themselves; leash = hunters wait at the shop in prep;
// settings = keys of the room settings that the mode uses, for the lobby.
export const MODES = {
  teams: { name: TEAM_MODE.name, desc: 'Dva poločasy, týmy si prohodí role.', leash: true, settings: ['roundTime', 'roundsPerHalf', 'animalLives', 'botLevel', 'events'] },
  ffa: { name: FFA_MODE.name, desc: 'Každý sám za sebe. Vyber si lovce nebo zvíře, vyhrává nejvíc bodů.', solo: true, pick: true, settings: ['ffaTime', 'botLevel', 'events'] },
  coop: { name: COOP_MODE.name, desc: 'Všichni lovci spolu proti šesti vlnám zvěře a medvědu Brumlovi.', settings: ['botLevel', 'events'] },
};
/** Choices of the lobby for FFA_MODE.time. */
export const FFA_TIMES = [180, 300, 420, 600, 900, 1200];
export const MAPS = {
  city:   { name: 'Město', desc: 'Ulice, střechy a parkoviště' },
  jungle: { name: 'Prales', desc: 'Chrám, řeka a husté stromy' },
  mountains: { name: 'Hory', desc: 'Sjezdovka, lanovka a jeskyně' },
  dogpark: { name: 'Psí park', desc: 'Obří pes, bludiště a agility' },
  bay: { name: 'Záliv', desc: 'Přístav, maják a vrak na mělčině' },
};
export const TEAM_COLORS = { A: '#ff8a3d', B: '#3da5ff' };
/** In a solo mode P.team is 'P<id>': nobody shares it, and it gives everybody a colour. */
export const SOLO_COLORS = ['#ff8a3d', '#3da5ff', '#7ed957', '#ff5c8a', '#ffd23d', '#b07cff', '#3de0d0', '#f2f2f2'];
export const colorOf = (team) => TEAM_COLORS[team] ?? (team ? SOLO_COLORS[(Number(team.slice(1)) - 1) % SOLO_COLORS.length] : undefined);

// Weapons that animals carry in their paws, beaks and hooves (see docs/V2.md). Index 0 is the species' own attack.
// type: 'natural' | 'melee' | 'chain' (held, damage per second) | 'ranged'. cone is the half-angle in degrees.
// dmg and force are multiplied by ANIMAL_GRIP[species]. combo = damage multiplier of consecutive swings.
// Seconds: cooldown, windup (key press to contact), stun, stunAgain (no second stun before), fuel (running time), refuel (empty to full),
// restart (fuel needed after running dry), thrown.recover (until a thrown weapon is back; within thrown.pickup metres it is picked up at once).
// block = share of frontal bullet damage taken away. stunMove = speed of a stunned hunter, who cannot shoot either.
export const ANIMAL_WEAPONS = {
  natural:   { name: 'Vlastní síly',     icon: '🐾', type: 'natural', price: 0, desc: 'Zuby, drápy a zobák. Vždycky po ruce.' },
  machete:   { name: 'Mačeta',           icon: '🔪', type: 'melee', price: 0,   dmg: 34, range: 2.6, cone: 55, cooldown: 0.42, windup: 0.09, force: 2.5, combo: [1, 1, 1.6], truckDmg: 25, move: 1.0, desc: 'Rychlé trojkombo, třetí sek bolí nejvíc.' },
  bat:       { name: 'Baseballka',       icon: '🏏', type: 'melee', price: 250, dmg: 30, range: 2.7, cone: 60, cooldown: 0.7, windup: 0.16, force: 17, truckDmg: 30, reflect: true, move: 0.98, desc: 'Odpálí lovce i letící výbušninu zpátky.' },
  pan:       { name: 'Babiččina pánev',  icon: '🍳', type: 'melee', price: 350, dmg: 38, range: 2.3, cone: 50, cooldown: 0.75, windup: 0.14, force: 7, stun: 0.8, stunMove: 0.35, stunAgain: 2.5, block: 0.75, blockCone: 65, truckDmg: 20, move: 0.95, desc: 'Omráčí. Podržením R kryje zepředu před střelami.' },
  pitchfork: { name: 'Vidle',            icon: '🔱', type: 'melee', price: 450, dmg: 48, range: 3.9, cone: 22, cooldown: 0.8, windup: 0.18, force: 6, truckDmg: 45, thrown: { dmg: 80, speed: 34, gravity: 12, recover: 4, pickup: 1.8 }, move: 0.96, desc: 'Dlouhý dosah. G je hodí a za chvíli se vrátí.' },
  axe:       { name: 'Dřevorubecká sekera', icon: '🪓', type: 'melee', price: 600, dmg: 88, range: 2.8, cone: 45, cooldown: 1.15, windup: 0.32, force: 10, truckDmg: 110, move: 0.92, desc: 'Pomalá, ale jedna rána rozhodne. Seká i auto.' },
  chainsaw:  { name: 'Motorovka',        icon: '🪚', type: 'chain', price: 900, dps: 125, range: 2.4, cone: 38, tick: 0.1, spinup: 0.35, fuel: 5, refuel: 9, restart: 1, force: 1.2, truckDps: 150, move: 0.9, desc: 'Drž LMB a řež. Pozor na benzín, dolévá se sama.' },
  nailgun:   { name: 'Hřebíkovačka',     icon: '🔩', type: 'ranged', price: 700, sound: 'nail', dmg: 11, head: 1.5, rpm: 480, auto: true, mag: 24, reload: 1.8, pellets: 1, spread: 2.4, recoil: [0.4, 0.4], falloff: [12, 38, 0.35], move: 0.97, desc: 'Konečně něco na dálku. Zblízka fakt štípe.' },
  sawnoff:   { name: 'Upilovaná dvojka', icon: '💥', type: 'ranged', price: 1200, sound: 'sawnoff', dmg: 8, head: 1.3, rpm: 170, auto: false, mag: 2, reload: 2.4, pellets: 11, spread: 6.5, recoil: [5, 1.2], falloff: [6, 22, 0.15], shoveSelf: 6, move: 0.95, desc: 'Sebraná lovci. Teď míří na něj.' },
};
export const ANIMAL_WEAPON_IDS = Object.keys(ANIMAL_WEAPONS); // index is sent over the network
export const ANIMAL_GRIP = { duck: 0.75, rabbit: 0.85, wolf: 1.0, boar: 1.1, bear: 1.3 };
// Slots: 1 natural, 2-3 weapons. The machete is given for free. Weapons survive death and last for the half.
// The shop is open in prep, while dead, within shopRange metres of an animal spawn and for shopTime seconds after a respawn.
export const ANIMAL_LOADOUT = { carried: 2, startWeapon: 'machete', shopRange: 14, shopTime: 8 };
// kill: also paid for a hunter who bled out. perDmg: per point of damage to hunters. bounty: on top for the hunter with P.bounty.
export const ANIMAL_MONEY = { start: 300, round: 300, kill: 250, assist: 80, truckFlip: 200, eaten: 150, perDmg: 1, bounty: 200 };
export const COMBO_TIME = 0.6; // seconds after the cooldown in which the next swing continues the combo

/** Any weapon, of a hunter or an animal. */
export const weaponDef = (id) => WEAPONS[id] ?? ANIMAL_WEAPONS[id] ?? HAZARDS[id];
/** Slot (index in P.arms) that a new animal weapon goes to: a free one, else the wanted one, else the one with the cheapest weapon. */
export function armSlotFor(arms, wanted = null) {
  if (arms.length < ANIMAL_LOADOUT.carried) return arms.length;
  if (Number.isInteger(wanted) && wanted >= 0 && wanted < arms.length) return wanted;
  return arms.reduce((best, id, i) => (ANIMAL_WEAPONS[id].price < ANIMAL_WEAPONS[arms[best]].price ? i : best), 0);
}
/** Chainsaw fuel (seconds of running) after dt seconds. Same on both sides. */
export function sawFuel(fuel, on, dt) {
  const w = ANIMAL_WEAPONS.chainsaw;
  return on ? Math.max(0, fuel - dt) : Math.min(w.fuel, fuel + dt * w.fuel / w.refuel);
}
/** May this animal buy? p = {st, pos}, spawns = map.spawns.animals, alive = seconds since the last respawn. */
export function canBuyArm(p, phase, spawns, alive) {
  if (phase === 'prep') return p.st === 'alive' || p.st === 'dead';
  if (phase !== 'live') return false;
  if (p.st === 'dead') return true;
  const r = ANIMAL_LOADOUT.shopRange;
  return p.st === 'alive' && (alive <= ANIMAL_LOADOUT.shopTime || spawns.some((s) => Math.hypot(s.x - p.pos[0], s.z - p.pos[2]) <= r));
}

/**
 * Random events (server/events.js). One is drawn for a round, a wave or a stage of the free-for-all and announced in its prep: R.event = {id, name, desc}.
 * weight = how often, modes = where it makes sense (none = everywhere), weather = look of the map view, see = metres the bots see, drops = shares of the
 * round at which a crate comes down. Metres, seconds.
 */
export const EVENTS = {
  goldduck: { name: 'Zlatá kachna', desc: 'Po mapě lítá zlatá kachna. Ve výkupu má trojnásobnou cenu.', weight: 3, modes: ['teams', 'ffa'], value: 3, showAfter: 30, speed: 8.5, rest: 5 },
  fog: { name: 'Mlha', desc: 'Padla hustá mlha. Poslouchej kroky.', weight: 2, weather: 'fog', see: 42, far: 55 }, // far = metres of sight
  sale: { name: 'Výprodej', desc: 'Obchod i černý trh mají všechno o 40 % levněji.', weight: 2, modes: ['teams', 'ffa'], discount: 0.4 },
  storm: { name: 'Bouřka', desc: 'Blesky bijí do svítících kruhů. Uteč z nich, nebo se schovej pod střechu!', weight: 3, weather: 'storm', see: 60, every: [12, 20], warn: 2.5, dmg: 60, radius: 3.5, near: [5, 12], grip: 0.85 }, // near = metres from somebody
  night: { name: 'Noční lov', desc: 'Lovci mají čelovku. Zvěř vidí ve tmě a lovce zblízka cítí.', weight: 3, weather: 'night', see: 48, scent: 25 }, // scent = metres in which animals see the outline of hunters
  drops: { name: 'Shoz zbraní', desc: 'Dvakrát za kolo přiletí letadlo s bednou plnou zbraní.', weight: 2, drops: [0.12, 0.55] },
  moon: { name: 'Měsíční jarmark', desc: 'Skoro žádná tíže a hlasy jako z héliového balonku.', weight: 2, gravity: 0.62, pitch: 1.55 },
  gifts: { name: 'Nebezpečná nadílka', desc: 'Všude leží dárky. V některých jsou peníze, jiné vybuchnou.', weight: 2, count: 14, reach: 1.3, bang: 0.4, dmg: 15, up: 9, money: 100, heal: 40 },
};
/** The setting `events` of a room: chance = share of the rounds with an event, first = also in the first round. */
export const EVENT_LEVELS = { off: { name: 'vypnuto', chance: 0 }, some: { name: 'občas', chance: 0.5 }, all: { name: 'pořád', chance: 1, first: true } };
/**
 * A plane drops a crate in the middle of a round: chance per round, at = seconds after its start, fall = from the announcement to the ground,
 * plane = until the crate leaves the plane, hold = seconds of F, left = the round has to go on for so long. The animals get a weapon or money and full health.
 */
export const AIRDROP = {
  name: 'Bedna ze shozu', chance: 0.6, at: [35, 60], fall: 12, plane: 4, height: 70, hold: 3, reach: 2.6, left: 25, money: 200,
  guns: ['awp', 'minigun', 'lmg', 'railgun', 'flamer', 'autoshot', 'ducknade', 'dmr'], arms: ['axe', 'chainsaw', 'nailgun', 'sawnoff', 'pitchfork'], beakArms: ['nailgun', 'sawnoff'], // beakArms: for ducks
};
/** Price during the round's event (R.event or null). Refunds are always counted from the full price. */
export const priceOf = (price, event) => (event?.id === 'sale' ? Math.round(price * (1 - EVENTS.sale.discount)) : price);
