// The eight districts around the core of the bay (bay.js has their terrain and roads).
// Clockwise from the north: mill, camp, fishing harbour, long beach, island with the fort, cape, dunes with bunkers, vineyards.

const PI = Math.PI;
const WOOD = 0xa9794a, DARK = 0x6e5236, STONE = 0xb0a48e, RED = 0xc8402f, BLUE = 0x2f6a9a, TEAL = 0x3f8a86, YEL = 0xe0a526, GREEN = 0x4d7a57, WHITE = 0xf3eee0, CONC = 0xa09c90;
const HOUSES = [0xe7a977, 0xf0dca6, 0x8fb7c4, 0xe08f7c, 0xf3e6cf, 0xc5d6a0, 0xe9b9a6, 0x9cc3b8];
const CLOTH = [RED, BLUE, YEL, 0x3f8a6a, 0xe07a3a];

export function around(c) {
  const { t } = c;
  t.district('mlyn', 'Starý mlýn', 0, -165, 98, { x: -80, z: -131, q: 2 });
  t.district('kemp', 'Kemp Pod borovicemi', 162, -162, 100, { x: 86, z: -131, q: 2 });
  t.district('pristav', 'Rybářský přístav', 165, 0, 98, { x: 132, z: -80, q: 1 });
  t.district('plaz', 'Dlouhá pláž', 165, 160, 100, { x: 168, z: 84, q: 3 });
  t.district('ostrov', 'Ostrov vraků', -14, 170, 96, { x: 60, z: 148, q: 0 });
  t.district('utes', 'Kvakův útes', -162, 162, 100, { x: -132, z: 80, q: 3 });
  t.district('duny', 'Duny s bunkry', -165, 0, 98, { x: -132, z: -71, q: 3 });
  t.district('vinice', 'Vinice', -165, -165, 98, { x: -168, z: -84, q: 1 });
  for (const [x, z, name, q] of [
    [-52, -20, 'U řeky', 0], [70, -182, 'Za stodolou', 0], [-78, -182, 'U vorařů', 0], [178, -152, 'Pod karavanem', 0], [116, -202, 'Borový pahorek', 0], [183, 9, 'U sušáků', 0], [118, 2, 'U loděnice', 0],
    [190, 124, 'Pod chatami', 0], [186, 170, 'V dunách', 0], [-36, 150, 'U rybářů', 0], [32, 192, 'Za pevností', 0], [-172, 150, 'Na útesu', 0], [-120, 143, 'Pašerácká pláž', 0], [-205, -24, 'Baterie', 0], [-128, 8, 'Zákop', 0], [-164, -200, 'Vinný sklep', 0],
  ]) t.burrow(x, z, name, q);
  bridges(c); mill(c); camp(c); harbour(c); beach(c); island(c); cape(c); dunes(c); vineyards(c);
  growth(c);
}

/** Things made of the bay's own props, all with their colliders. */
const crane = (k, x, y, z, c = RED, cabC = TEAL) => { k.prop('lm_harbour_crane', x, y, z, 0, { c, cabC }); k.solid(x - 1.5, y, z - 1.5, x + 1.5, y + 3.8, z + 1.5, 'metal'); };
const trawler = (k, x, z, q, c, y = -0.75) => { k.prop('trawler', x, y, z, q * PI / 2, { c }); const L = (a, b, d, e, f, g) => k.local(x, z, q, a, y + b, d, e, y + f, g, 'wood'); L(-1.8, 0, -3.4, 1.8, 1.75, 4.6); L(-1.1, 0, -5, 1.1, 2.05, -3.4); L(-1.2, 1.75, 0.4, 1.2, 4, 3); };
const boat = (p, x, z, q, c, y) => p.thing('rowboat', x, z, q, [1.7, 0.75, 4], 'wood', y === undefined ? { c, land: true } : { c }, y);
const pots = (p, k, x, z, n = 3, y = k.h(x, z)) => { for (let i = 0; i < n; i++) p.thing('lm_lobster_pot', x + (i % 2) * 1.15, z + (i >> 1) * 0.9, 0, [1.05, 0.65, 0.75], 'wood', { buoy: i % 2 ? 0xf2c144 : RED }, y); };
const fire = (k, x, z) => { const y = k.h(x, z); k.prop('lm_campfire', x, y, z, 0, {}); k.cylinder(x, z, y, y + 0.6, 0.7, 'stone'); };
const table = (p, k, x, z, c) => { const y = k.h(x, z); p.thing('table', x, z, 0, [1.9, 0.8, 1.5], 'wood', {}, y); if (c) { k.prop('parasol', x, y, z, 0, { c }); k.cylinder(x, z, y + 0.8, y + 2.9, 0.06, 'metal'); } };
/** Block of rock standing in the ground. */
const block = (k, p, x0, z0, x1, z1, y1, y0) => p.crag(x0, z0, x1, z1, y1, { y0: y0 ?? p.low(x0, z0, x1, z1) - 0.8, c: 0x9c8f7c });

function bridges({ k, s, p, riverX, CAUSE, G }) {
  // Over the river: stone for the ring, wood for the outer way; over the gaps of the causeways: stone, high enough for a boat
  for (const [z, y, mat, c] of [[-150, G + 0.9, 'stone', STONE], [-227.6, G + 0.8, 'wood', WOOD]]) s.bridge(riverX(z), z, 'x', 17, 9, y, { ramp: 6.5, mat, c, rail: mat === 'stone' ? 0xc4b8a0 : 0x8a6540, bed: -2.4, piers: 2 });
  for (const x of [-98, 96]) { s.bridge(x, 168, 'x', 13, 9, CAUSE + 0.8, { ramp: 5.5, mat: 'stone', c: STONE, rail: 0xc4b8a0, bed: -2.2, piers: 1 }); for (const a of [-13.4, 13.4]) for (const b of [-5.4, 5.4]) p.lamp(x + a, 168 + b); }
  // Riprap on the causeways
  for (const [x0, x1] of [[-118, -106], [-91, -84], [82, 89], [103, 110]]) for (let x = x0; x < x1; x += 2.6) for (const o of [-1, 1]) { const z = 168 + o * k.range(6.6, 8); if (k.free(x, z, 1)) k.rock(x, z, k.range(0.9, 1.4), k.range(0.5, 1.1)); }
  // Footbridge half way up the river, a ferry raft further down
  const z = -112, x = riverX(z); k.box(x - 10, 1.5, z - 1, x + 10, 1.7, z + 1, 'wood', WOOD); for (const [a, b, d] of [[-15, -10, 'x+'], [10, 15, 'x-']]) k.ramp(x + a, k.h(x + (a < 0 ? a : b), z) - 0.1, z - 1, x + b, 1.7, z + 1, d, 'wood', WOOD);
  for (const o of [-1, 1]) { k.box(x - 10, 2.45, z + o * 0.95 - 0.06, x + 10, 2.58, z + o * 0.95 + 0.06, 'wood', 0x8a6540); for (const a of [-9.8, -3.4, 3.4, 9.8]) k.box(x + a - 0.12, -1.8, z + o * 0.95 - 0.12, x + a + 0.12, 2.6, z + o * 0.95 + 0.12, 'wood', DARK); }
}

function mill({ k, p, t, s, riverX, G }) {
  s.landmark('bay', 'mill', 10, -192, 2, { ground: 'grass' });
  // Weir above the mill with a way along its crest
  { const z = -206, x = riverX(z); k.box(x - 10, -2, z - 0.8, x + 9, 0.42, z + 0.8, 'wood', 0x8a6540); for (let a = -9; a <= 8; a += 3.4) k.box(x + a - 0.18, -1.8, z + 0.8, x + a + 0.18, 1.1, z + 1.16, 'wood', DARK); }
  // Farm on the way to the camp: barn, stable, bakery, bales and carts
  k.rect(43, -221, 91, -157, 'dirt', { soft: 1.4, c: 0xb39a72 });
  t.shell(48, -218, 68, -204, { h: 4.6, c: 0xa65a3e, mat: 'wood', roof: 4, roofC: 0x6d5a4c, windows: false, doors: [['s', 58, 4.4], ['n', 57, 4.4], ['e', -211]], inside: 'hall', sign: ['s', 'STODOLA', '#5a3a22'] });
  t.shell(76, -216, 90, -204, { h: 3.2, c: 0xf0dca6, up: 3, roof: 3, doors: [['s', 83], ['w', -209], ['n', 83]], inside: 'pub', sign: ['s', 'HOSPODA U MLYNÁŘE', '#3b2a1a', '#ffd86b'] });
  t.shell(78, -178, 90, -166, { h: 3.2, c: 0x9cc3b8, roof: 2.8, doors: [['w', -171], ['n', 85], ['s', 83]], inside: 'store', sign: ['w', 'PEKÁRNA', '#b03a2e'] });
  s.lookout(66, -196, 2, 4.8, { roof: 0x7a4a3a });
  for (const [x, z] of [[46, -196], [48.6, -196], [47.2, -193.8], [74, -196], [62, -172], [64.4, -172], [48, -164], [70, -162]]) k.box(x - 1.1, k.h(x, z) - 0.1, z - 0.75, x + 1.1, k.h(x, z) + 1.25, z + 0.75, 'crate', 0xd8b765, { tag: 'wood' });
  k.car(74, -188, 1, 0x4d6b57, true); k.car(60, -164, 0, 0xd8b04a); table(p, k, 80, -200, RED); table(p, k, 86, -199, YEL); k.crate(71, -208, 1.4); k.crate(71.4, -206.4, 1.1); p.lamp(72, -200); p.lamp(44, -160);
  t.yard(42, -186, 60, -156, { style: 'fence', h: 1.1, gaps: [['e', -176, -168], ['n', 48, 56], ['w', -170, -164]] }); s.bed(46, -180, 52, -178.4); s.bed(46, -176, 52, -174.4, 'greenBush');
  // Village south of the ring, a square with a well
  t.row(42, -142, 'x', [10, 8, 10], 12, { front: 'n', colors: HOUSES, passage: 1, signs: [['POTRAVINY', '#1f6b45'], null, ['RYBÁŘSKÉ POTŘEBY', '#23456b']] });
  s.bed(46, -126, 52, -124.4); t.yard(42, -130, 70, -116, { style: 'fence', h: 1.1, c: WHITE, gaps: [['s', 50, 58], ['e', -126, -120], ['w', -126, -120]] });
  k.rect(-6, -145, 26, -115, 'stone', { tex: 'cobble', soft: 0.5 }); t.shell(-6, -132, 8, -118, { h: 3.4, c: 0xf3e6cf, up: 3, roof: 3, doors: [['n', 1], ['e', -125], ['s', 1]], inside: 'flat', sign: ['n', 'ŠKOLA', '#7a4a3a'] });
  k.prop('fountain2', 16, G, -131, 0, {}); k.cylinder(16, -131, G, G + 0.7, 2.6, 'stone'); k.cylinder(16, -131, G + 0.7, G + 2.6, 0.5, 'stone'); k.bench(16, -136, 2); k.bench(21, -131, 3); k.stall(14, -120, 0, RED); k.stall(20, -120, 0, BLUE); for (const [x, z] of [[-4, -143], [24, -116], [10, -143]]) p.lamp(x, z);
  // West bank: loggers' yard with a shed, drying racks of the fishermen
  k.rect(-57, -221, -41, -159, 'dirt', { soft: 1.2, c: 0xa8916c }); t.shell(-56, -216, -44, -202, { h: 3.6, c: 0x9a6f45, mat: 'wood', open: 'e', roof: 2.6, roofC: 0x6d5a4c, doors: [['s', -49], ['n', -49]], windows: false, inside: 'store', sign: ['s', 'VORAŘI', '#25522f'] });
  for (const [x, z, y] of [[-50, -196, 0], [-50, -191, 0], [-50, -184, 0], [-50, -196, 1.3], [-46, -176, 0]]) p.thing('lm_log_stack', x, z, 0, [6, 1.35, 2], 'wood', { w: 6, h: 1.35, d: 2 }, G + y);
  crane(k, -46, G, -168, 0x3b6e8c, YEL); k.box(-48.4, G, -170.4, -43.6, G + 0.3, -165.6, 'concrete', CONC); boat(p, -38, -174, 0, RED); boat(p, -14, -170, 1, BLUE); p.thing('netrack', -6, -166, 0, [4, 1.9, 0.4], 'wood'); p.thing('netrack', 0, -166, 0, [4, 1.9, 0.4], 'wood'); pots(p, k, 6, -168, 4); s.pier(-22, -172, -16, -169.6, 0.9); boat(p, -24, -166, 0, GREEN, -0.3);
  s.clutter([-90, -222, -64, -156], 9, ['log', 'rock', 'bush', 'crate']); s.clutter([-52, -112, 70, -94], 10, ['rock', 'log', 'bush', 'crate'], { clear: (x) => Math.abs(x - riverX(-103)) > 15 }); s.clutter([0, -176, 28, -156], 4, ['crate', 'log', 'bale']);
  t.field(38, -112, 74, -96, { bales: 5 });
}

function camp({ k, p, t, s, POND, G }) {
  s.arch(119, -152, 0, 9, 'KEMP POD BOROVICEMI', '#25522f');
  // Reception, showers, a pub under a roof
  t.shell(106, -140, 122, -130, { h: 3.2, c: 0x9cc3b8, mat: 'wood', roof: 2.8, roofC: 0x50606c, doors: [['n', 113], ['s', 115], ['e', -135]], inside: 'shop', sign: ['n', 'RECEPCE', '#25522f'] });
  t.shell(160, -172, 178, -160, { h: 3.2, c: 0xc5d6a0, doors: [['s', 165], ['s', 173], ['n', 169], ['w', -167]], inside: 'flat', stairs: 'e', sign: ['s', 'UMÝVÁRNA', '#2f6db0', '#ffffff'] });
  t.shell(190, -150, 208, -136, { h: 3.6, c: 0xa87a48, mat: 'wood', open: 'w', roof: 3, roofC: RED, doors: [['n', 199], ['s', 199], ['e', -143]], windows: false, inside: 'pub', sign: ['s', 'GRIL U MEDVĚDA', '#7c1f1f', '#ffe7a8'] });
  for (const [x, z, c] of [[184, -146, RED], [185, -140, YEL], [182, -134, 0]]) table(p, k, x, z, c); k.garland([190, G + 3.4, -150], [178, G + 3.8, -150], 0.7); p.lamp(178, -150); p.lamp(178, -132);
  // Meadow of tents
  [[144, -166, 0], [150, -160, 1], [142, -156, 1], [152, -152, 0], [142, -146, 0], [164, -150, 1], [172, -144, 0], [164, -138, 0], [186, -164, 1], [196, -162, 0], [206, -158, 0], [205, -167, 1]].forEach(([x, z, q], i) => { if (k.free(x, z, 2.2)) s.tent(x, z, q, CLOTH[i % 5], 3.4, 4.4, 2.2); });
  for (const [x, z] of [[157, -146], [196, -168.6], [122, -204]]) { if (k.free(x, z, 1)) fire(k, x, z); for (const [a, b, q] of [[-2.8, 0, 1], [2.8, 0, 3]]) if (k.free(x + a, z + b, 0.9)) k.bench(x + a, z + b, q); }
  // Caravans in two rows, one can climb over them
  for (let i = 0; i < 6; i++) { const x = 162 + i * 9, z = i % 2 ? -104 : -98; k.car(x, z, 1, [0xf3eee0, 0xf0dca6, 0xa8c4d4][i % 3], true); k.crate(x + 3.4, z + 1.8, 1); if (i % 2) table(p, k, x, z + 4.4, CLOTH[i % 5]); }
  k.car(172, -76, 0, 0x3f8a6a); k.car(177, -76, 0, 0xc8372d); k.car(182, -77, 2, 0xd8b04a); k.car(192, -76, 0, 0xf0ece0, true); k.rect(160, -84, 214, -66, 'dirt', { soft: 1, c: 0xb39a72 }); t.shell(200, -80, 212, -68, { h: 3, c: 0xe9b9a6, roof: 2.4, doors: [['w', -73], ['n', 205], ['s', 207]], inside: 'shop', stairs: 's', sign: ['w', 'PŮJČOVNA LODÍ', '#23456b'] });
  // Lake with a jetty and rowing boats
  const [px, pz] = POND; s.pier(px - 16, pz - 1.2, px - 3, pz + 1.2, 1.4); k.ramp(px - 21, k.h(px - 21, pz) - 0.1, pz - 1.2, px - 16, 1.4, pz + 1.2, 'x+', 'wood', WOOD); boat(p, px - 6, pz + 3, 1, RED, -0.3); boat(p, px + 5, pz - 5, 0, BLUE, -0.3); k.rock(px + 8, pz + 5, 1.6, 1.2); boat(p, px - 22, pz + 6, 0, GREEN);
  t.shell(162, -220, 176, -210, { h: 3, c: 0x9a6f45, mat: 'wood', roof: 2.6, roofC: GREEN, doors: [['n', 169], ['s', 167], ['e', -215]], inside: 'store', sign: ['n', 'LODĚNICE JEZERO', '#23456b'] }); p.house(184, -219, 190, -213, 2.8, 1.9, 'x', 0xc98d5a, { mat: 'wood', roofC: RED, over: 0.3 }); p.house(198, -219, 204, -213, 2.8, 1.9, 'z', 0x8fae7a, { mat: 'wood', roofC: 0x6d5a4c, over: 0.3 }); k.crate(182.6, -215, 1.3); k.crate(196.8, -216, 1.4);
  // Rope park: decks on masts with bridges between them
  { const Y = G, h = 3.6, D = [[112, -216], [124, -216], [136, -216], [136, -204]]; k.rect(106, -222, 144, -184, 'dirt', { soft: 2, c: 0x9a7f5a });
    for (const [x, z] of D) { k.box(x - 1.8, Y + h - 0.25, z - 1.8, x + 1.8, Y + h, z + 1.8, 'wood', WOOD); for (const a of [-1.6, 1.6]) for (const b of [-1.6, 1.6]) { k.prop('pole', x + a, Y - 0.2, z + b, 0, { h: h + 2.6, r: 0.14, c: DARK }); k.cylinder(x + a, z + b, Y - 0.2, Y + h + 2.4, 0.14, 'wood'); } }
    for (const [x0, x1] of [[113.8, 122.2], [125.8, 134.2]]) { k.box(x0, Y + h - 0.2, -216.7, x1, Y + h, -215.3, 'wood', 0xb98d55); for (const o of [-0.7, 0.7]) k.box(x0, Y + h + 0.8, -216 + o - 0.05, x1, Y + h + 0.9, -216 + o + 0.05, 'wood', 0xc9b183); }
    k.box(135.3, Y + h - 0.2, -214.2, 136.7, Y + h, -205.8, 'wood', 0xb98d55); k.ramp(104, Y, -217, 110.2, Y + h, -215, 'x+', 'wood', 0xb98d55, { steps: true }); k.ramp(135, Y, -202.2, 137, Y + h, -195, 'z-', 'wood', 0xb98d55, { steps: true }); k.sign(124, Y + h + 1.7, -217.9, 0, 5, 0.8, 'LANOVÝ PARK', '#25522f'); k.solid(121.5, Y + h + 1.3, -218, 126.5, Y + h + 2.1, -217.8, 'wood');
    k.crate(118, -212, 1.4); k.crate(130, -210, 1.2); p.thing('lm_map_board', 110, -190, 0, [2.4, 2.2, 0.4], 'wood', { w: 2.4, h: 1.45 }); table(p, k, 128, -192, 0); table(p, k, 134, -190, BLUE); }
  s.lookout(104, -118, 1, 7.2, { roof: RED });
  s.clutter([96, -186, 216, -90], 16, ['log', 'rock', 'log', 'bush', 'crate']); s.clutter([104, -128, 146, -98], 6, ['log', 'rock', 'bush']);
  s.grove([90, -224, 218, -90], 190, { kinds: ['pine', 'pine', 'pine', 'oak'], gap: 2.1, scale: [0.85, 1.4], undergrowth: 90 });
}

function harbour({ k, p, t, s, G }) {
  const y = G;
  s.landmark('bay', 'harbour', 114, 66, 0, { ground: 'sand' });
  k.rect(97, -55, 145, 10, 'asphalt', { soft: 0.5, c: 0x8a857d }); k.rect(94, 18, 145, 46, 'stone', { soft: 0.5, tex: 'cobble' });
  k.box(90, -3, 50.4, 95.4, y + 0.05, 52.4, 'concrete', CONC);
  for (const [x, z] of [[96, 48], [132, 48], [140, 20], [98, 20]]) p.lamp(x, z);
  // Cannery and cold store north of the harbour road
  t.shell(100, -54, 124, -40, { h: 4.4, c: 0xb87058, mat: 'brick', doors: [['s', 105], ['s', 119, 4], ['e', -47], ['w', -47], ['n', 111]], inside: 'hall', stairs: 'n', sign: ['s', 'KONZERVÁRNA KVAK', '#24465c', '#ffe7a8'] });
  k.prop('pole', 121, y + 4.7, -51, 0, { h: 9, r: 0.8, c: 0xa0523a }); k.cylinder(121, -51, y + 4.7, y + 13.7, 0.8, 'stone');
  t.shell(100, -26, 118, -12, { h: 4, c: 0x8fb7c4, mat: 'metal', windows: false, doors: [['n', 109, 4.2], ['s', 107], ['e', -19], ['w', -17]], inside: 'store', stairs: 'e', sign: ['n', 'LEDÁRNA', '#2f6db0', '#ffffff'] });
  for (const [x, z, q, n] of [[130, -48, 1, 2], [138, -48, 1, 1], [142, -26, 0, 2], [138, -22, 0, 1], [130, -10, 1, 2], [138, -8, 1, 1], [128, -26, 0, 1]]) for (let i = 0; i < n; i++) p.container(x, z, q, [RED, BLUE, YEL, 0x3f8a6a][(x + i) % 4], y + i * 2.6);
  k.ramp(131, y, -29, 133, y + 2.6, -23.5, 'z+', 'wood', WOOD); k.box(129.2, y + 2.4, -23.5, 133, y + 2.6, -22, 'wood', WOOD); k.crate(124, -8, 1.4); k.crate(125.6, -8.6, 1.1); k.barrel(122, -20, BLUE); k.barrel(122.7, -20.6, RED); k.car(134, -40, 0, 0xf0ece0, true);
  // Boatyard: hulls on stocks, a slip, a crane
  trawler(k, 106, 30, 0, RED, y + 0.75); trawler(k, 118, 30, 2, 0x3f8a6a, y + 0.75); for (const x of [106, 118]) for (const z of [26, 34]) k.box(x - 1.7, y - 0.1, z - 0.35, x + 1.7, y + 0.95, z + 0.35, 'wood', DARK);
  for (const [x, d] of [[108.6, 1], [115.4, -1]]) { k.ramp(x - 0.8, y, 24, x + 0.8, y + 2.5, 29, 'z+', 'wood', WOOD, { steps: true }); k.box(d > 0 ? 107.8 : 114.6, y + 2.3, 29, d > 0 ? 109.4 : 116.2, y + 2.5, 32, 'wood', WOOD); }
  crane(k, 112, y, 40, 0x3b6e8c, RED); t.shell(126, 22, 144, 40, { h: 5.2, c: 0xa9794a, mat: 'wood', roof: 3.6, roofC: 0x50606c, windows: false, doors: [['w', 31, 4.4], ['e', 31, 4.4], ['s', 135], ['n', 133]], inside: 'empty', sign: ['e', 'LODĚNICE', '#24465c', '#fff4d8'] });
  trawler(k, 135, 31, 1, YEL, y + 0.3); k.box(127, y, 23, 131, y + 1.1, 24.4, 'wood', DARK); k.crate(142, 38, 1.4); k.crate(128, 38, 1.2);
  for (const [x, z] of [[100, 40], [97.6, 26]]) boat(p, x, z, 0, x < 99 ? BLUE : WHITE); pots(p, k, 124, 44, 4); k.crate(98, 44, 1.3); p.thing('lm_log_stack', 122, 21.4, 0, [4, 1.35, 1.6], 'wood', { w: 4, h: 1.35, d: 1.6 }, y);
  // Fishermen's quarter east of the ring: two lanes of houses, back yards with nets
  t.row(160, -56, 'x', [8, 10, 8, 10, 8, 10], 10, { front: 's', colors: HOUSES, passage: 3, signs: [['U ZLATÉ PLOTICE', '#24465c'], null, ['KRČMA KORMIDLO', '#3b2a1a', '#ffd86b'], null, ['LODNÍ LANA', '#7a4a3a']] });
  t.row(158, -18, 'x', [10, 8, 8, 10, 10], 10, { front: 'n', colors: HOUSES.slice(3), passage: 2, signs: [['UZENÉ RYBY', '#7c1f1f'], null, null, null, ['KOMPASY', '#23456b']] });
  k.rect(156, -46, 216, -39, 'stone', { soft: 0.4, tex: 'cobble' }); for (const [x, z] of [[168, -42], [188, -42], [206, -42]]) p.lamp(x, z); k.bench(178, -40, 0); k.stall(196, -41, 0, TEAL); k.stall(162, -41.6, 0, YEL); k.crate(214.4, -48, 1.4);
  k.rect(157, -7, 216, 33, 'sand', { soft: 1.4 }); for (const [x, z, q] of [[164, 2, 0], [170, 2, 0], [176, 2, 0], [164, 8, 0], [176, 8, 0], [190, 4, 1], [194, 4, 1], [198, 4, 1], [190, 12, 1], [198, 12, 1]]) p.thing('netrack', x, z, q, [4, 1.9, 0.4], 'wood', {}, y);
  t.shell(204, 0, 216, 14, { h: 3.4, c: 0x7a4a3a, mat: 'wood', roof: 3, roofC: 0x39423f, windows: false, doors: [['w', 7], ['s', 209], ['n', 211]], inside: 'store', sign: ['w', 'UDÍRNA', '#7c1f1f'] }); k.box(212, y + 3.7, 9, 213.4, y + 8, 10.4, 'brick', 0xb5674f);
  // Oil tanks behind a low wall, stairs to the top of one of them
  for (const [x, z, h] of [[166, 24, 4.8], [178, 24, 4]]) { k.prop('pole', x, y, z, 0, { h, r: 4.2, c: x < 170 ? WHITE : 0xd9c9a4 }); k.cylinder(x, z, y, y + h, 4.15, 'metal'); } k.ramp(170.8, y, 27, 172.6, y + 4, 34, 'z-', 'metal', 0x7f8b97, { steps: true }); k.box(170, y + 3.8, 23, 174.4, y + 4, 27, 'metal', 0x7f8b97); k.sign(166, y + 3.2, 19.7, 0, 5, 0.9, 'NAFTA', '#e0a526', '#1c1c1c');
  t.yard(158, 17, 186, 36, { style: 'wall', h: 1, gaps: [['n', 168, 174], ['e', 24, 30], ['s', 168, 174]] }); s.lookout(200, 26, 0, 7.2, { roof: RED }); boat(p, 192, 24, 1, RED); boat(p, 210, 28, 0, BLUE); boat(p, 214, 24, 0, WHITE); k.car(190, 30, 0, 0x4d6b57);
  // Allotments and trees between the core and the road, the old signal mast
  k.prop('lm_radio_mast', 84, k.h(84, -12) - 0.2, -12, 0, { h: 15 }); { const b = k.h(84, -12); k.solid(82.6, b - 0.3, -13.4, 85.4, b + 3, -10.6, 'metal'); }
  s.clutter([94, -112, 114, -60], 6, ['rock', 'log', 'crate', 'bush']); s.clutter([158, 38, 216, 66], 8, ['rock', 'crate', 'bush', 'log']); s.grove([156, 50, 218, 66], 14, { kinds: ['pine', 'oak'] }); s.grove([92, -114, 116, -58], 14, { kinds: ['pine', 'oak'] });
}

function beach({ k, p, t, s, offshore }) {
  s.landmark('bay', 'beachbar', 124, 126, 0, { ground: 'sand' });
  const spot = (x, z, i) => { const y = k.h(x, z); if (y < 0.15 || !k.free(x, z, 1)) return; k.prop('parasol', x, y - 0.3, z, 0, { c: CLOTH[i % 5] }); k.cylinder(x, z, y, y + 1.9, 0.06, 'metal'); k.prop('towel', x + 1.4, y + 0.02, z + 0.6, 0.3, { c: CLOTH[(i + 2) % 5] }); if (i % 2) p.thing('lm_deck_chair', x - 1.6, z + 0.2, 2, [0.85, 0.78, 1.15], 'wood', { c: CLOTH[(i + 1) % 5] }); else k.prop('towel', x - 1.5, y + 0.02, z - 0.3, -0.2, { c: WHITE }); };
  for (let i = 0; i < 26; i++) spot(142 + (i % 13) * 7.4 + (i > 12 ? 3 : 0), i > 12 ? 233 - (i % 3) : 227 + (i % 2) * 2, i);
  for (let i = 0; i < 8; i++) spot(116 + (i % 2) * 5, 146 + i * 1.6 + (i % 2) * 5, i);
  // Lifeguard towers, a pier into the open sea with a hut at its end
  for (const [x, z] of [[150, 222], [204, 229], [134, 196]]) { const y = k.h(x, z); k.box(x - 1.6, y + 2.4, z - 1.6, x + 1.6, y + 2.6, z + 1.6, 'wood', WHITE); for (const a of [-1.4, 1.4]) for (const b of [-1.4, 1.4]) k.box(x + a - 0.12, y - 0.5, z + b - 0.12, x + a + 0.12, y + 4.8, z + b + 0.12, 'wood', WHITE); k.box(x - 1.8, y + 4.8, z - 1.8, x + 1.8, y + 5, z + 1.8, 'wood', RED); k.ramp(x - 0.7, y - 0.1, z - 6, x + 0.7, y + 2.6, z - 1.6, 'z+', 'wood', WOOD, { steps: true }); k.prop('lm_life_ring', x + 1.66, y + 3.2, z, 3, {}); k.prop('flag', x - 1.5, y + 5, z + 1.5, 0, { h: 2.6, c: YEL }); }
  s.pier(176, 236, 180, 252, 1.3); k.ramp(176, k.h(178, 229) - 0.1, 230, 180, 1.3, 236, 'z+', 'wood', WOOD); s.pier(170, 246, 186, 253.6, 1.3); p.house(171, 248, 176, 252.6, 2.6, 1.7, 'z', TEAL, { mat: 'wood', roofC: RED, y: 1.3, over: 0.2 }); k.crate(183, 251, 1.2, 1.3); boat(p, 190, 249, 0, BLUE, -0.3);
  // Boardwalk with stalls and changing cabins
  k.rect(160, 215, 226, 223, 'stone', { c: 0xb98d5c, soft: 0.2 }); for (const [x, c] of [[166, RED], [174, YEL], [190, BLUE], [198, RED], [214, TEAL]]) k.stall(x, 217, 2, c);
  for (let i = 0; i < 6; i++) { const x = 160 + i * 3, z = 209.6, y = k.h(x, z); if (k.free(x + 1.2, z + 1.2, 1)) { k.box(x, y - 0.3, z, x + 2.4, y + 2.4, z + 2.4, 'wood', CLOTH[i % 5], { top: ['plain', WHITE] }); k.prop('door', x + 1.2, y, z + 2.44, PI, { c: WHITE }); } }
  t.shell(200, 208, 212, 214, { y: 1.2, h: 3, c: 0xe8c878, mat: 'wood', open: 's', doors: [['e', 211], ['w', 211]], windows: false, inside: 'empty', sign: ['s', 'ZMRZLINA', '#c8406a', '#ffffff'] });
  // Holiday village with a surf school
  t.shell(160, 114, 174, 126, { h: 3.2, c: 0x9cc3b8, mat: 'wood', roof: 2.8, roofC: RED, doors: [['n', 167], ['w', 121], ['s', 169]], inside: 'shop', sign: ['n', 'ŠKOLA SURFU', '#2f6a6a', '#ffe7a8'] }); for (let i = 0; i < 6; i++) k.prop('lm_surfboard', 159.4, k.h(159, 120), 115.4 + i * 1, 1, { c: CLOTH[i % 5], c2: WHITE });
  [[182, 114, 0], [196, 114, 1], [208, 116, 2], [180, 130, 3], [204, 130, 4]].forEach(([x, z, i]) => { t.shell(x, z, x + 8, z + 8, { h: 2.9, c: HOUSES[i], mat: 'wood', roof: 2.4, roofC: i % 2 ? 0x50606c : RED, doors: [[i < 3 ? 'n' : 's', x + 3], [i % 2 ? 'e' : 'w', z + 5], [i < 3 ? 's' : 'n', x + 5]], inside: i % 2 ? 'flat' : 'store' }); });
  t.yard(178, 111, 215, 141, { style: 'fence', h: 1, c: WHITE, gaps: [['n', 184, 190], ['n', 199, 206], ['s', 190, 198], ['w', 122, 128], ['e', 124, 130]] }); table(p, k, 193, 130, RED); table(p, k, 176, 134, YEL); fire(k, 166, 136); k.bench(163, 136, 1); k.bench(169, 136, 3); k.car(159, 109.6, 1, 0xf0dca6, true); for (const x of [176, 194, 212]) p.lamp(x, 110);
  // Volleyball, sandcastles, boats, a wreck of a plane's worth of driftwood in the dunes
  p.thing('volley', 196, 160, 0, [6, 2.4, 0.2], 'cloth', {}); p.thing('volley', 142, 212, 1, [6, 2.4, 0.2], 'cloth', {}); for (const [x, z] of [[164, 231], [188, 230], [138, 226], [116, 152]]) k.prop('sandcastle', x, k.h(x, z), z, 0, {});
  for (const [x, z, q, c] of [[136, 178, 0, RED], [133, 184, 0, BLUE], [214, 232, 1, YEL], [156, 232, 1, TEAL]]) if (offshore(x, z) < -2) boat(p, x, z, q, c); trawler(k, 196, 182, 1, 0x7a4a38, k.h(196, 182) - 0.4); s.lookout(186, 156, 0, 4.8, { roof: 0xc9a45a, c: WHITE });
  t.shell(166, 174, 180, 186, { y: k.h(173, 180), h: 3.2, c: 0xf3e6cf, mat: 'wood', roof: 2.4, roofC: 0x50606c, doors: [['n', 173], ['s', 171], ['e', 181]], inside: 'pub', sign: ['n', 'KEMR JACHTAŘŮ', '#24465c'] });
  s.clutter([158, 144, 218, 200], 14, ['log', 'rock', 'bush', 'crate']); s.clutter([124, 186, 150, 232], 7, ['log', 'crate', 'rock']); s.clutter([184, 224, 226, 235], 4, ['log', 'crate']);
  k.scatter(60, [110, 100, 226, 226], (x, z) => k.h(x, z) > 0.7 && k.free(x, z, 2.4), (x, z) => k.tree('palm', x, z, k.range(0.8, 1.25)));
}

function island({ k, p, t, s }) {
  s.landmark('bay', 'shipwreck', -62, 200, 3, { ground: 'sand' });
  // Fort: walls to walk on, two gates, a keep, a yard with cannons' stands and powder barrels
  { const y = 1.6, x0 = -28, z0 = 174, x1 = 22, z1 = 204, h = 3.6, T = 2.4, c = 0xb7a98c; k.rect(x0, z0, x1, z1, 'dirt', { soft: 0.5, c: 0xc2ac84 });
    const w = (a, b, d, e, top = h) => { k.box(a, y - 1, b, d, y + top, e, 'stone', c); };
    w(x0, z0, -7, z0 + T); w(1, z0, x1, z0 + T); w(x0, z1 - T, -3, z1); w(5, z1 - T, x1, z1); w(x0, z0 + T, x0 + T, 185); w(x0, 191, x0 + T, z1 - T); w(x1 - T, z0 + T, x1, z1 - T);
    for (const [a, d, b, e] of [[-7, 1, z0, z0 + T], [-3, 5, z1 - T, z1]]) k.box(a, y + 3, b, d, y + h, e, 'stone', c, { bottom: true }); k.box(x0, y + 3, 185, x0 + T, y + h, 191, 'stone', c, { bottom: true });
    // Merlons on the outside
    for (let x = x0; x < x1 - 1; x += 2.6) for (const z of [z0, z1 - 0.5]) k.box(x, y + h, z, x + 1.4, y + h + 1, z + 0.5, 'stone', c); for (let z = z0 + 2; z < z1 - 2; z += 2.6) for (const x of [x0, x1 - 0.5]) k.box(x, y + h, z, x + 0.5, y + h + 1, z + 1.4, 'stone', c);
    for (const [a, b] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) { k.prop('pole', a, y - 1.4, b, 0, { h: h + 2.2, r: 3, c }); k.cylinder(a, b, y - 1.4, y + h + 0.8, 2.9, 'stone'); }
    k.ramp(-24, y, 176.4, -16, y + h, 178.4, 'x-', 'stone', c, { steps: true }); k.ramp(10, y, 199.6, 18, y + h, 201.6, 'x+', 'stone', c, { steps: true }); k.ramp(17.4, y, 180, 19.6, y + h, 188, 'z-', 'stone', c, { steps: true });
    k.box(-25.6, y, 176.4, -24, y + h, 178.4, 'stone', c); k.box(17.4, y, 176.4, 19.6, y + h, 180, 'stone', c); k.box(18, y, 199.6, 19.6, y + h, 201.6, 'stone', c); // landings on the walls
    t.shell(-14, 184, 6, 196, { y, h: 3.4, c, mat: 'stone', doors: [['n', -3, 2.4], ['s', 1], ['w', 189], ['e', 191]], inside: 'hall', rim: 'nesw', stairs: 'e', sign: ['n', 'PEVNOST KVAKOV', '#3b2a1a', '#ffd86b'] });
    k.prop('flag', -4, y + 3.7, 190, 0, { h: 6, c: RED }); k.cylinder(-4, 190, y + 3.7, y + 9.7, 0.08, 'metal');
    for (const [x, z] of [[-22, 198], [-20.8, 198.6], [-22.4, 196.8], [14, 178]]) k.barrel(x, z, 0x7a4a2a, y); k.crate(12, 194, 1.5, y); k.crate(13.6, 194.4, 1.1, y); k.crate(-22, 182, 1.4, y); p.thing('lm_fire_bowl', -10, 180, 0, [1, 1.1, 1], 'stone', { s: 0.95 }, y); p.thing('lm_fire_bowl', 4, 180, 0, [1, 1.1, 1], 'stone', { s: 0.95 }, y); p.thing('lm_treasure_chest', 0, 194.6, 0, [1.25, 1.05, 0.78], 'wood', {}, y);
    for (const [x, z] of [[-14, 175.2], [10, 175.2]]) { k.prop('log', x, y + h + 0.5, z, 0, { len: 2.6, r: 0.3, axis: 'z' }); k.solid(x - 0.3, y + h, z - 1.3, x + 0.3, y + h + 0.8, z + 1.3, 'metal'); } }
  // Fishermen's huts at the north-west shore, a chapel hill, palms with hammocks
  for (const [x, z, q, c] of [[-56, 142, 0, 0xc98d5a], [-44, 142, 1, 0x8fb7c4], [-54, 154, 2, 0xe0a184]]) t.shell(x, z, x + 8, z + 6, { h: 2.8, c, mat: 'wood', roof: 2.2, roofC: 0xc9a45a, windows: false, doors: [['s', x + 3], ['n', x + 5]], inside: q === 1 ? 'flat' : 'store' });
  fire(k, -40, 154); k.bench(-43, 154, 1); p.thing('netrack', -34, 142, 0, [4, 1.9, 0.4], 'wood'); boat(p, -30, 134, 0, RED); boat(p, -62, 146, 0, BLUE); pots(p, k, -38, 158, 4); p.thing('lm_hammock', -47, 158.6, 0, [2.5, 1.4, 0.72], 'cloth', { c: 0xdfd3ba });
  s.pier(-24, 112, -21, 128, 1.9); k.ramp(-24, k.h(-22, 133) - 0.1, 128, -21, 1.9, 133, 'z-', 'wood', WOOD); boat(p, -27, 118, 0, YEL, -0.3); trawler(k, -16, 112, 0, BLUE); s.lookout(-74, 158, 1, 4.8, { roof: 0xc9a45a });
  // Shipwrecked crew's camp in the east, treasure pits
  s.tent(18, 142, 0, WHITE, 3.6, 4.6, 2.3); s.tent(28, 146, 1, 0xd8c8a0, 3.4, 4.4, 2.2); fire(k, 24, 137); k.crate(16, 136, 1.3); k.crate(32, 140, 1.4); p.thing('lm_treasure_chest', 21, 146.6, 0, [1.25, 1.05, 0.78], 'wood', {}); t.shell(0, 138, 10, 148, { y: k.h(5, 143), h: 3, c: 0x8a6540, mat: 'wood', roof: 2.4, roofC: 0xc9a45a, windows: false, doors: [['s', 5], ['w', 143], ['e', 145]], inside: 'pub', sign: ['s', 'KRČMA U ZTROSKOTANCE', '#3b2a1a', '#ffd86b'] });
  for (const [x, z] of [[42, 180], [54, 186], [48, 196]]) { const y = k.h(x, z); for (const [a, b, r] of [[-1.8, 0, 1], [1.5, 1.2, 0.8], [0.4, -1.8, 0.9]]) k.rock(x + a, z + b, r, 0.7, y, 0xc9b183); k.crate(x + 3, z, 1); }
  k.box(56, k.h(60, 176) - 0.3, 172.8, 64, k.h(60, 176) + 2.6, 178.8, 'wood', 0x9a6f45, { top: ['plain', 0xc9a45a] }); k.ramp(50, k.h(50, 176) - 0.1, 173.4, 56, k.h(60, 176) + 2.6, 175.4, 'x+', 'wood', WOOD, { steps: true });
  for (const [x, z, r, h] of [[40, 226, 2, 2.4], [46, 224, 1.5, 1.6], [92, 120, 1.8, 1.8], [-84, 116, 2, 2.2], [-20, 219, 2.2, 2.6], [8, 222, 2.4, 3], [70, 206, 2, 2], [-90, 196, 2, 2.4]]) k.rock(x, z, r, h + Math.max(0, -k.h(x, z)));
  s.clutter([-84, 134, -30, 164], 6, ['log', 'rock', 'crate']); s.clutter([26, 172, 78, 206], 9, ['log', 'rock', 'crate', 'rock']); s.clutter([-18, 128, 44, 158], 6, ['log', 'rock', 'crate']);
  k.scatter(170, [-88, 124, 80, 212], (x, z) => k.h(x, z) > 0.7 && k.free(x, z, 2.2), (x, z) => k.tree('palm', x, z, k.range(0.8, 1.3)));
}

function cape({ k, p, t, s }) {
    s.landmark('bay', 'lighthouse', -196, 196, 0, { ground: 'grass' });
  // Smugglers' cave at the foot of the cliff: a hall in the rock with ways out to the beach, to the sea and up through the ceiling
  { const x0 = -147, x1 = -123, z0 = 189, z1 = 211, f = 0.8, r = 5.2, R = 7.3, W = 2.4, b = (...a) => block(k, p, ...a, -1.2);
    k.rect(x0, z0, x1, z1, 'dirt', { soft: 0.6, c: 0x8f7f68 });
    b(x0, z0, -137, z0 + W, r); b(-133, z0, x1, z0 + W, r); b(x0, z1 - W, -131, z1, r); b(-127, z1 - W, x1, z1, r); b(x0, z0 + W, x0 + W, z1 - W, r); b(x1 - W, z0 + W, x1, 197.6, r); b(x1 - W, 202.4, x1, z1 - W, r);
    b(-139, 196, -136.4, 199, r); b(-131, 203, -128.6, 205.6, r);
    for (const [a, c, d, e] of [[x0, z0, x1, 202], [x0, 206, x1, z1], [x0, 202, -142, 206], [-138, 202, x1, 206]]) p.crag(a, c, d, e, R, { y0: r - 0.4, c: 0x9c8f7c, under: true });
    // Crates under the hole in the ceiling
    k.box(-143.6, f, 206, -139, f + 1.1, 208.4, 'crate', 0xb98350); k.ramp(-139, f, 206.2, -134, f + 1.1, 208.2, 'x-', 'wood', WOOD);
    for (const [x, z] of [[-141, 193], [-139.6, 193], [-126.6, 208], [-126.6, 193]]) k.barrel(x, z, 0x7a4a2a, f); k.crate(-143, 196, 1.4, f); k.crate(-143, 197.6, 1.1, f); p.thing('lm_treasure_chest', -133, 207.6, 0, [1.25, 1.05, 0.78], 'wood', {}, f); p.thing('lm_treasure_chest', -143.6, 200, 3, [1.25, 1.05, 0.78], 'wood', {}, f); p.thing('lm_hammock', -134, 205, 0, [2.5, 1.4, 0.72], 'cloth', { c: 0xdfd3ba }, f); p.thing('lm_cave_crystals', -127, 196, 0, [1.2, 1.4, 1.2], 'stone', { s: 1.1, c: 0x6ad8f0 }, f); p.thing('lm_fire_bowl', -135, 201, 0, [1, 1.1, 1], 'stone', { s: 0.95 }, f); p.thing('lm_fire_bowl', -141, 194.8, 0, [1, 1.1, 1], 'stone', { s: 0.8 }, f);
    k.ramp(-131, f, 180, -124, f + 3.2, 182, 'x-', 'stone', STONE, { steps: true }); k.box(-134, 0, 180, -131, f + 3.2, 182, 'stone', STONE); k.ramp(-141, f + 3.2, 180, -134, R, 182, 'x-', 'stone', STONE, { steps: true }); k.box(-141, 0, 180, -134, f + 3.2, 182, 'stone', STONE); block(k, p, -147, 180, -141, 189, R, 0); // steps up to the cape
    // Boulders and ledges in front of the walls and on the roof, so that it looks like a rock and not like a house
    for (const [u, v, w, q, h] of [[-124.4, 190.4, -120.6, 194, 4.2], [-124, 194, -121.6, 196.6, 2.6], [-124.2, 204, -120.8, 207.4, 5.6], [-125, 207.4, -121.8, 212.4, 3.4], [-136.6, 210, -132, 213.6, 4.6], [-143, 210, -138, 212.8, 6], [-122.8, 188.2, -121, 190.4, 2.2]]) block(k, p, u, v, w, q, h, -1.4);
    for (const [u, v, w, q, h] of [[-130, 189.6, -124.6, 193, 8.4], [-134, 207, -127, 210.6, 8.8], [-146, 206.6, -141, 210.4, 9.4], [-126, 203, -123.6, 207, 8.2]]) block(k, p, u, v, w, q, h, R - 0.4);
    for (const [x, z, a] of [[-120.4, 192, 1.4], [-119.8, 208, 1.7], [-129.6, 213.4, 1.5], [-121, 213.6, 1.2]]) k.rock(x, z, a, a * 0.9 + Math.max(0, -k.h(x, z)), k.h(x, z), 0x9c8f7c);
    for (const [x, z] of [[-137.7, 191.5], [-132.3, 191.5], [-125.5, 197.3], [-140, 208.4], [-130, 206]]) k.prop('lm_lantern', x, f + 3.4, z, 0, { style: 'pendant', drop: 0.55 });
    s.pier(-122, 198.4, -112, 201.6, 0.8); boat(p, -114, 204, 0, 0x39423f, -0.3); boat(p, -118, 195.6, 1, DARK, -0.3); }
  // Village of the keepers on the cape: a pub, a signal station, a small chapel, stone walls along the edge
  t.shell(-216, 158, -200, 170, { y: k.h(-208, 164), h: 3.4, c: WHITE, roof: 3, roofC: RED, doors: [['s', -209], ['n', -207], ['e', 165]], inside: 'pub', sign: ['s', 'HOSPODA NA ÚTESU', '#24465c', '#ffe7a8'] });
  t.shell(-190, 160, -178, 170, { y: k.h(-184, 165), h: 3.2, c: 0x9fc0c8, doors: [['s', -185], ['w', 165], ['n', -183]], inside: 'flat', stairs: 'e', sign: ['s', 'SIGNÁLNÍ STANICE', '#23456b'] }); k.prop('lm_radio_mast', -196, k.h(-196, 164) - 0.1, 164, 0, { h: 15 }); { const b = k.h(-196, 164); k.solid(-197.4, b - 0.3, 162.6, -194.6, b + 3, 165.4, 'metal'); }
  for (const [x0, z0, x1, z1] of [[-214, 230, -204, 230], [-200, 230, -188, 230], [-184, 230, -172, 230], [-157, 214, -157, 224], [-157, 198, -157, 210], [-176, 178, -176, 186], [-214, 176, -206, 176]]) k.wall(x0, z0, x1, z1, 1.1, 'stone', STONE, 0.3);
  for (const [x, z, q] of [[-206, 232.4, 2], [-180, 232.2, 2], [-216.4, 196, 1]]) if (k.free(x, z, 1)) k.bench(x, z, q);
  for (const [x, z] of [[-165, 214], [-178, 218], [-214, 206], [-172, 192]]) { const b = k.h(x, z); if (k.free(x, z, 2.2)) k.rock(x, z, 1.8, 2, b); } for (const [x, z] of [[-150, 226], [-145, 222], [-160, 231]]) if (k.free(x, z, 1.6)) k.rock(x, z, 1.5, 1.6);
  // Cannons of an old battery looking over the bay
  for (const z of [192, 204]) { const b = k.h(-161.6, z); k.prop('log', -160.4, b + 0.9, z, 0, { len: 3, r: 0.32, axis: 'x' }); k.solid(-162, b, z - 0.4, -158.9, b + 1.2, z + 0.4, 'metal'); k.box(-162, b - 0.1, z - 0.7, -160.4, b + 0.6, z + 0.7, 'wood', DARK); }
  // Beach of the smugglers: boats, huts on the way to the shop
  t.shell(-144, 114, -132, 124, { y: 1.6, h: 3, c: 0xa87a48, mat: 'wood', roof: 2.4, roofC: 0xc9a45a, windows: false, doors: [['e', 119], ['w', 119], ['s', -137]], inside: 'store', sign: ['w', 'CHATRČ PAŠERÁKŮ', '#3b2a1a'] }); boat(p, -124, 116, 1, RED); boat(p, -122, 122, 1, BLUE); pots(p, k, -130, 112, 4); p.thing('netrack', -128, 130, 0, [4, 1.9, 0.4], 'wood'); fire(k, -126, 126.5); s.pier(-114, 128, -102, 131, 1.2); k.ramp(-119, k.h(-119, 129) - 0.1, 128, -114, 1.2, 131, 'x+', 'wood', WOOD); trawler(k, -104, 135, 1, 0x3f8a6a); s.lookout(-126, 152, 2, 4.8, { roof: 0xc9a45a });
  // Meadow with sheep pens north of the cape
  t.yard(-214, 104, -186, 132, { style: 'wall', h: 1, c: 0x9a948a, gaps: [['n', -204, -198], ['e', 114, 120], ['s', -204, -198], ['w', 116, 122]] }); s.clutter([-212, 106, -188, 130], 5, ['bale', 'rock', 'bale']); t.shell(-178, 112, -164, 124, { y: k.h(-171, 118), h: 3.2, c: STONE, mat: 'stone', roof: 2.8, roofC: 0x6d5a4c, doors: [['w', 117], ['e', 119], ['s', -171]], inside: 'store', sign: ['e', 'OVČÍN', '#25522f'] });
  s.clutter([-218, 134, -156, 222], 14, ['rock', 'rock', 'bush', 'log', 'crate']); s.grove([-220, 98, -156, 226], 56, { kinds: ['pine', 'oak', 'pine'], scale: [0.7, 1.1] });
}

/** Bunker of concrete, half in the sand: a hall with slits to shoot out of and a roof one can walk on. */
function bunker(k, t, x0, z0, x1, z1, y, doors, stairs, sign) {
  t.shell(x0, z0, x1, z1, { y, h: 3, c: CONC, mat: 'concrete', doors, inside: 'store', rim: '', stairs, sign });
  k.box(x0 - 0.6, y + 3.3, z0 - 0.6, x1 + 0.6, y + 3.7, z0 + 0.4, 'concrete', 0x8d8a80); k.box(x0 - 0.6, y + 3.3, z1 - 0.4, x1 + 0.6, y + 3.7, z1 + 0.6, 'concrete', 0x8d8a80);
}

function dunes({ k, p, t, s, LAGOON }) {
  bunker(k, t, -214, -10, -200, 4, 2, [['e', -3], ['s', -207], ['n', -205]], 'e', ['e', 'BUNKR A', '#39423f']);
  bunker(k, t, -214, -62, -196, -48, 2, [['s', -205], ['e', -55], ['w', -57]], 's', ['s', 'BATERIE SEVER', '#39423f']);
  bunker(k, t, -180, 60, -164, 74, 1.8, [['n', -171], ['e', 67], ['w', 69]], 'n', ['n', 'BUNKR C', '#39423f']);
  bunker(k, t, -138, -54, -124, -42, 1.8, [['w', -47], ['e', -49], ['s', -131]], 'e', ['w', 'VELITELSTVÍ', '#39423f']);
  // Guns in rings of sandbags
  for (const [x, z, d] of [[-186, -48, -1], [-174, -4, 1], [-114, 6, 1]]) { const y = k.h(x, z); k.cylinder(x, z, y, y + 0.7, 1.3, 'metal'); k.prop('pole', x, y, z, 0, { h: 0.7, r: 1.35, c: 0x4d5a4a }); k.box(x - 0.8, y + 0.7, z - 0.8, x + 0.8, y + 1.7, z + 0.8, 'metal', 0x4d5a4a); k.prop('log', x, y + 1.35, z + d * 2.4, 0, { len: 4.2, r: 0.2, axis: 'z' }); k.solid(x - 0.2, y + 1.15, z + Math.min(d * 0.8, d * 4.4), x + 0.2, y + 1.55, z + Math.max(d * 0.8, d * 4.4), 'metal'); for (let a = 0; a < 7; a++) { const u = a * 0.78 + 0.4, bx = x + Math.cos(u) * 4.4, bz = z + Math.sin(u) * 4.4; k.box(bx - 0.9, k.h(bx, bz) - 0.3, bz - 0.5, bx + 0.9, k.h(bx, bz) + 0.9, bz + 0.5, 'plain', 0xb9a67c, { tag: 'cloth' }); } }
  // Trenches between low walls, with bridges of planks
  const trench = (x0, z0, x1, z1) => { const X = z0 === z1; for (const o of [-1.4, 1.4]) for (let a = 0; a < Math.abs(X ? x1 - x0 : z1 - z0); a += 6.4) { const [u, v] = X ? [x0 + a, z0 + o] : [x0 + o, z0 + a], len = 4.6; if (X) k.box(u, Math.min(k.h(u, v), k.h(u + len, v)) - 0.5, v - 0.35, u + len, Math.max(k.h(u, v), k.h(u + len, v)) + 1, v + 0.35, 'wood', 0x8a7350, { top: ['plain', 0xc9b183] }); else k.box(u - 0.35, Math.min(k.h(u, v), k.h(u, v + len)) - 0.5, v, u + 0.35, Math.max(k.h(u, v), k.h(u, v + len)) + 1, v + len, 'wood', 0x8a7350, { top: ['plain', 0xc9b183] }); } };
  trench(-142, 12, -110, 12); trench(-142, -10, -120, -10); trench(-196, 16, -196, 38); trench(-184, -36, -160, -36);
  // Radar on a dune, barracks, trucks left behind, a stranded trawler
  k.prop('lm_radio_mast', -168, k.h(-168, 30) - 0.2, 30, 0, { h: 15 }); { const b = k.h(-168, 30); k.solid(-169.4, b - 0.3, 28.6, -166.6, b + 3, 31.4, 'metal'); }
  t.shell(-182, -58, -164, -46, { y: 1.8, h: 3, c: 0x7f8a6a, mat: 'wood', roof: 2.4, roofC: 0x4d5a4a, doors: [['n', -173], ['s', -171], ['e', -53], ['w', -51]], inside: 'flat', sign: ['s', 'KASÁRNA', '#39423f'] }); t.shell(-118, -10, -104, 0, { y: 1.6, h: 3, c: 0x7f8a6a, mat: 'wood', roof: 2.4, roofC: 0x4d5a4a, doors: [['n', -111], ['s', -109], ['w', -5]], inside: 'store', sign: ['n', 'SKLAD', '#39423f'] });
  k.car(-188, -14, 0, 0x5d6a4a, true); k.car(-159, 10, 1, 0x5d6a4a, true); k.container(-146 + 6, -30, 0, 0x5d6a4a); k.container(-190, 58, 1, 0x8a4b38); for (const [x, z] of [[-192, -8], [-190.6, -8.4], [-162, -40], [-122, 18], [-160, 78], [-142, -4]]) k.crate(x, z, 1.4); for (const [x, z] of [[-160.6, 62], [-160, 63], [-199, -30], [-120, -30], [-119.2, -30.6]]) k.barrel(x, z, 0x4d5a4a);
  trawler(k, -210, 92, 1, 0x7a4a38, k.h(-210, 92) - 0.5); trawler(k, -106, 50, 0, 0x7a4a38, k.h(-106, 50) - 0.5); boat(p, -118, 54, 1, WHITE); s.lookout(-208, 34, 2, 7.2, { roof: 0x4d5a4a, c: 0x8a7350 }); s.lookout(-126, 44, 1, 4.8, { roof: 0x4d5a4a, c: 0x8a7350 });
  // Barbed wire
  for (const [a, b, c, d] of [[-218, 20, -218, 40], [-160, -30, -156, -30], [-146, 24, -128, 24], [-186, 88, -166, 88], [-212, -72, -192, -72], [-110, -40, -98, -40]]) p.fence(a, b, c, d, 1.2, 0x5a5348, 'iron');
  // Lagoon with a jetty and reeds
  const [lx, lz] = LAGOON; s.pier(lx + 4, lz - 1.2, lx + 15, lz + 1.2, 1.75); k.ramp(lx + 15, k.h(lx + 20, lz) - 0.1, lz - 1.2, lx + 20, 1.75, lz + 1.2, 'x-', 'wood', WOOD); boat(p, lx - 3, lz + 4, 1, RED, -0.3); k.rock(lx - 8, lz - 4, 1.6, 1.4);
  s.clutter([-218, -72, -96, 98], 40, ['rock', 'log', 'log', 'crate', 'bush', 'rock']);
  k.scatter(620, [-236, -78, -94, 146], (x, z) => k.h(x, z) > 0.4 && k.groundType(x, z) === 'sand' && k.free(x, z, 0.5), (x, z) => p.plant('dune', x, z, k.range(0.7, 1.4)));
  k.scatter(46, [-220, -74, -96, 96], (x, z) => k.free(x, z, 2.4), (x, z) => p.tree('pine', x, z, k.range(0.6, 0.95)));
}

function vineyards({ k, p, t, s, TOP, field }) {
  // Retaining walls along the steps, broken by stairs, and rows of vines on the terraces
  const north = [-186, -118], westW = [-160, -112]; // the parts of the terraces along x and along z
  const free = (x, z, r) => field.dist(x, z) > r + 4;
  [4, 13, 22, 31].forEach((o, i) => {
    const z = -156 - o - 1, x = -156 - o - 1, y0 = 1.4 + i * 1.6, y1 = y0 + 1.6;
    for (let a = Math.max(north[0], -156 - o); a < north[1] - 4; a += 13) for (const [u, v] of [[a + 2.6, a + 13]]) if (v < north[1] + 1 && [u, (u + v) / 2, v].every((q) => free(q, z, 1))) k.box(u, y0 - 0.6, z - 0.4, v, y1 + 0.35, z + 0.4, 'stone', STONE);
    for (let b = Math.max(westW[0], -156 - o); b < westW[1] - 4; b += 13) for (const [u, v] of [[b + 2.6, b + 13]]) if (v < westW[1] + 1 && [u, (u + v) / 2, v].every((q) => free(x, q, 1))) k.box(x - 0.4, y0 - 0.6, u, x + 0.4, y1 + 0.35, v, 'stone', STONE);
  });
  const vine = (x0, z0, x1, z1) => { const X = z0 === z1, L = X ? x1 - x0 : z1 - z0; if (L < 4) return; for (let a = 0; a <= L; a += 4) { const [x, z] = X ? [x0 + a, z0] : [x0, z0 + a]; if (!free(x, z, 0.6)) return; } if (X) p.hedge(x0, z0 - 0.35, x1, z0 + 0.35, 1.25, 0x7da044); else p.hedge(x0 - 0.35, z0, x0 + 0.35, z1, 1.25, 0x7da044); for (let a = 0.6; a < L; a += 2.2) p.plant('greenBush', X ? x0 + a : x0, X ? z0 : z0 + a, k.range(0.55, 0.8), k.h(X ? x0 + a : x0, X ? z0 : z0 + a) + 0.55); for (const a of [0, L]) { const x = X ? x0 + a : x0, z = X ? z0 : z0 + a; k.prop('pole', x, k.h(x, z) - 0.2, z, 0, { h: 2.1, r: 0.08, c: DARK }); } };
  for (const o of [8.6, 11.2, 17.6, 20.2, 26.6, 29.2]) { for (let a = -182; a < -120; a += 13) if (a > -156 - o + 1) vine(a, -156 - o, a + 9.4, -156 - o); for (let b = -160; b < -112; b += 13) if (b > -156 - o + 1) vine(-156 - o, b, -156 - o, b + 9.4); }
  // Village on the top: lane between two rows, a chapel with a tower, wine cellar
  k.rect(-216, -223, -122, -193, 'stone', { soft: 1, tex: 'cobble', c: 0xb7a78c });
  t.row(-184, -204, 'x', [10, 8, 10, 10, 8], 8, { front: 'n', colors: HOUSES, passage: 1, signs: [['VINÁRNA U SOUDKU', '#5a1f3a', '#ffe7a8'], null, ['KOŠÍKÁŘ', '#7a4a3a'], null, ['SÝRY', '#8a5a1e']] });
  t.row(-180, -222, 'x', [10, 10, 8, 10, 10], 10, { front: 's', colors: HOUSES.slice(2), passage: 2, signs: [['OBECNÍ ÚŘAD', '#24465c'], null, null, null, ['LISOVNA HROZNŮ', '#5a1f3a']] });
  { const y = TOP, x0 = -214, z0 = -204, x1 = -202, z1 = -186; t.shell(x0, z0, x1, z1, { y, h: 4.6, c: WHITE, roof: 3.8, ridge: 'z', roofC: 0xa65a3e, doors: [['n', -207, 2.4], ['e', -193], ['s', -207]], inside: 'empty' });
    k.box(x0 + 4, y + 4.9, z0 - 0.2, x0 + 8, y + 12, z0 + 3.8, 'plaster', WHITE); k.prop('lm_spire', x0 + 6, y + 12, z0 + 1.8, 0, { w: 4.4, h: 6, c: 0x4f8a7a }); k.prop('lm_bell', x0 + 6, y + 10.4, z0 - 0.5, 0, { r: 0.7, h: 1.2 });
    for (const z of [-199, -196, -193]) for (const x of [-211.4, -204.6]) if (!(z === -193 && x > -206)) k.box(x - 1.2, y, z - 0.3, x + 1.2, y + 0.5, z + 0.3, 'wood', WOOD); p.thing('lm_furniture', -208, -188.4, 0, [2.8, 1.15, 1], 'wood', { kind: 'altar', c: 0x8f2424 }, y); }
  s.lookout(-208, -172, 1, 4.8, { roof: 0xa65a3e }); for (const [x, z] of [[-196, -204], [-160, -195.6], [-132, -204], [-150, -212.6], [-128, -213]]) if (k.free(x, z, 0.7)) p.lamp(x, z);
  // Wine cellar dug into the lowest step, barrels, press, carts
  t.shell(-134, -218, -124, -204, { y: TOP, h: 3.2, c: STONE, mat: 'stone', roof: 2.6, roofC: 0x6d5a4c, doors: [['e', -213], ['w', -211]], windows: false, inside: 'store', sign: ['e', 'VINNÝ SKLEP', '#5a1f3a', '#ffe7a8'] });
  for (const [x, z] of [[-194, -196], [-192.6, -196.6], [-194.4, -194.6], [-138, -200], [-137, -200.8], [-214, -178], [-212.8, -178.6]]) k.barrel(x, z, 0x7a4a2a); for (const [x, z] of [[-199, -218], [-200.4, -218], [-140, -198]]) k.crate(x, z, 1.3);
  k.car(-196, -214, 0, 0x4d6b57); k.car(-206, -216, 1, 0xf0dca6, true); k.bench(-200, -196, 1); table(p, k, -130, -198, RED); table(p, k, -124, -198, 0);
  // Below: press house, orchard, stone huts
  t.shell(-104, -200, -90, -186, { y: k.h(-97, -193), h: 3.6, c: 0xe7a977, roof: 3, doors: [['w', -193, 2.4], ['e', -191], ['s', -97]], inside: 'hall', sign: ['w', 'LIS NA VÍNO', '#5a1f3a', '#ffe7a8'] });
  for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) { const x = -100 + a * 9, z = -178 + b * 7; if (k.free(x, z, 1.8)) p.tree('oak', x, z, 0.62); }
  t.shell(-216, -112, -204, -102, { y: k.h(-210, -107), h: 3, c: STONE, mat: 'stone', roof: 2.4, roofC: 0xa65a3e, doors: [['e', -107], ['s', -209], ['n', -211]], windows: false, inside: 'store', sign: ['e', 'BOUDA VINAŘE', '#5a1f3a'] }); s.clutter([-218, -118, -156, -98], 6, ['rock', 'bale', 'bush', 'crate']); s.clutter([-146, -140, -92, -96], 9, ['rock', 'log', 'bush', 'crate']); s.clutter([-108, -224, -70, -156], 6, ['rock', 'log', 'bush']); s.lookout(-104, -112, 0, 4.8, { roof: 0xa65a3e });
  s.grove([-146, -144, -94, -92], 26, { kinds: ['oak', 'pine'], scale: [0.65, 1] }); s.grove([-108, -224, -68, -154], 14, { kinds: ['oak', 'pine'], scale: [0.65, 1] });
}

/** Woods at the edge, trees and grass in between, reeds at the water, flowers and lamps beside the roads. */
function growth({ k, p, s, field, riverX, offshore, WAYS, HALF, CORE, LAGOON, POND }) {
  const H = HALF - 2, off = (x, z) => field.dist(x, z) > 5.4 && (z > -80 || Math.abs(x - riverX(z)) > 12), out = (x, z) => Math.max(Math.abs(x), Math.abs(z)) > CORE - 2, dry = (x, z) => k.groundType(x, z) !== 'sand';
  const P = ['pine', 'pine', 'oak'];
  for (const r of [[-H, -H, H, -235], [-H, -235, -234, 206], [234, -235, H, 206]]) s.grove(r, 190, { kinds: P, gap: 1.6, scale: [0.9, 1.5], undergrowth: 80, clear: off });
  for (const r of [[-150, -226, 150, -86], [-226, -150, -86, 150], [86, -150, 226, 150]]) s.grove(r, 70, { kinds: ['oak', 'pine', 'pine'], gap: 2.4, scale: [0.7, 1.15], undergrowth: 90, clear: (x, z) => out(x, z) && off(x, z) && dry(x, z) });
  k.scatter(900, [-140, 44, 140, 236], (x, z) => { const s0 = offshore(x, z); return out(x, z) && s0 < -4 && s0 > -30 && k.h(x, z) > 0.45 && k.h(x, z) < 4 && k.free(x, z, 0.5) && field.dist(x, z) > 4.6; }, (x, z) => p.plant('dune', x, z, k.range(0.7, 1.3)));
  k.scatter(500, [130, 140, 232, 236], (x, z) => k.h(x, z) > 0.6 && k.free(x, z, 0.5), (x, z) => p.plant('dune', x, z, k.range(0.7, 1.3)));
  const reeds = (n, r, test = () => true) => k.scatter(n, r, (x, z) => { const y = k.h(x, z); return y > -0.5 && y < 0.35 && test(x, z) && k.free(x, z, 0.4); }, (x, z) => p.plant('reeds', x, z, k.range(0.6, 1.1)));
  k.scatter(1500, [0, -HALF, 14, -92], (d, z) => { const x = riverX(z) + (Math.floor(d * 50) % 2 ? 1 : -1) * (6 + d / 2), y = k.h(x, z); return y > -0.5 && y < 0.5 && k.free(x, z, 0.4) && Math.abs(z + 227) > 6 && Math.abs(z + 150) > 6; }, (d, z) => p.plant('reeds', riverX(z) + (Math.floor(d * 50) % 2 ? 1 : -1) * (6 + d / 2), z, k.range(0.7, 1.15)));
  k.scatter(120, [0, -HALF, 10, -92], (d, z) => { const x = riverX(z) + (Math.floor(d * 50) % 2 ? 1 : -1) * (9 + d / 3); return k.h(x, z) > -0.4 && k.free(x, z, 2.2) && Math.abs(z + 227) > 8 && Math.abs(z + 150) > 8 && Math.abs(z + 206) > 4; }, (d, z) => p.tree('mangrove', riverX(z) + (Math.floor(d * 50) % 2 ? 1 : -1) * (9 + d / 3), z, k.range(0.7, 1.1)));
  for (const [x, z, a, b] of [LAGOON, POND]) reeds(260, [x - a - 3, z - b - 3, x + a + 3, z + b + 3]);
  for (const [x0, z0, x1, z1] of [[-HALF, -HALF, HALF, -CORE], [-HALF, -CORE, -CORE, 40], [CORE, -CORE, HALF, 150]]) k.scatter(420, [x0, z0, x1, z1], (x, z) => { const d = field.dist(x, z); return d > 4.4 && d < 6.4 && dry(x, z) && k.free(x, z, 0.3); }, (x, z) => p.plant('flowers', x, z, k.range(0.8, 1.2)));
  for (const w of WAYS) s.lampsAlong(w, { every: 34, off: 5 });
}
