// Deterministic interior furnishing for enterable houses (shell() in town.js).
// Pure shared module (no three.js): places grouped wall furniture with 1 box collider per group
// plus floor overlays and flat/wall/ceiling/low decorations, respecting door lanes, openings,
// stairs, existing colliders and bot grid cells.

const PI = Math.PI;
const WALL_GAP = 0.02;
const WALL_Q = { s: 0, e: 1, n: 2, w: 3 }; // local -Z faces into the room
const LANE_HALF = 0.88; // 1.76 m straight lane (> 1.6 m required)
const DOOR_CLEAR = 1.42;
const WIN_CLEAR = 1.42;

const WOODS = [0x6b4526, 0x855a34, 0x9c6d42, 0x5c3a20, 0x7c5330];
const FABRICS = [0x8f3c32, 0x3b647c, 0x3b6e52, 0x8c5a32, 0x6b3d6e, 0x2f5a7a];
const CARPETS = [
  [0x8f2e28, 0xd8a848], [0x2f5a4a, 0xe4cca0], [0x3b4f78, 0xe0b858],
  [0x7c3e2a, 0xe6cfa0], [0x5e344c, 0xdcb464], [0x4c6238, 0xe0cc96],
];
const CATS = [
  [0xd87a2e, 0x7c2d2a], [0x7a7e86, 0x2f5a4a], [0x2c2e34, 0x8f3c32], [0xd8b882, 0x3b5c78],
];

const FLOOR_BY_KIND = {
  living:     { style: 'planks',   c: 0x9c7248, ground: ['dirt',  0x9a7852] },
  pub:        { style: 'planks',   c: 0x7e5836, ground: ['dirt',  0x846240] },
  attic:      { style: 'planks',   c: 0x8a6846, ground: ['dirt',  0x8b6c4a] },
  cabin:      { style: 'planks',   c: 0x946a40, ground: ['dirt',  0x926e46] },
  shop:       { style: 'planks',   c: 0xa47c52, ground: ['dirt',  0x9e7c56] },
  classroom:  { style: 'planks',   c: 0xa88254, ground: ['dirt',  0xa28058] },
  office:     { style: 'planks',   c: 0x98744e, ground: ['dirt',  0x967652] },
  gallery:    { style: 'planks',   c: 0xa27a4e, ground: ['dirt',  0x9d7a54] },
  furniture:  { style: 'planks',   c: 0xa67e52, ground: ['dirt',  0xa07e56] },
  bakery:     { style: 'planks',   c: 0xa47c50, ground: ['dirt',  0x9e7c54] },
  toys:       { style: 'planks',   c: 0xab8458, ground: ['dirt',  0xa2825a] },
  tent:       { style: 'planks',   c: 0x8e724e, ground: ['dirt',  0x8c7250] },
  kitchen:    { style: 'tiles',    c: 0xd8d2c4, ground: ['stone', 0xc8c2b4] },
  pool:       { style: 'tiles',    c: 0xc2d8e2, ground: ['stone', 0xb4cad4] },
  washroom:   { style: 'tiles',    c: 0xcfdce0, ground: ['stone', 0xc0cdd2] },
  greenhouse: { style: 'tiles',    c: 0xcbc0ae, ground: ['stone', 0xbeb3a2] },
  workshop:   { style: 'concrete', c: 0x9c9c98, ground: ['stone', 0x949490] },
  garage:     { style: 'concrete', c: 0x929496, ground: ['stone', 0x8c8e90] },
  barn:       { style: 'barn',     c: 0x8a6d48, ground: ['dirt',  0x8a6d48] },
  cellar:     { style: 'stone',    c: 0x888278, ground: ['stone', 0x888278] },
};

/** Returns the floor overlay style, tint and ground rect settings for an interior kind. */
export const floorOf = (kind) => FLOOR_BY_KIND[kind] ?? FLOOR_BY_KIND.living;

/** Deterministic FNV-1a seed from room bounds, floor elevation and kind. */
function hashSeed(x0, z0, x1, z1, y, kind) {
  let h = 2166136261 >>> 0;
  const mix = (n) => {
    const v = Math.round(n * 100) | 0;
    h = Math.imul(h ^ (v & 0xff), 16777619) >>> 0;
    h = Math.imul(h ^ ((v >>> 8) & 0xff), 16777619) >>> 0;
    h = Math.imul(h ^ ((v >>> 16) & 0xff), 16777619) >>> 0;
    h = Math.imul(h ^ ((v >>> 24) & 0xff), 16777619) >>> 0;
  };
  mix(x0); mix(z0); mix(x1); mix(z1); mix(y);
  for (let i = 0; i < kind.length; i++) h = Math.imul(h ^ kind.charCodeAt(i), 16777619) >>> 0;
  return h || 1;
}

/** Local mulberry32 PRNG — never touches k.rand so map scatter stays identical. */
function makeRng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (list, rng) => list[Math.floor(rng() * list.length)];

/** Shuffles a copy of array[start..] using local rng. */
function shuffleTail(list, start, rng) {
  const out = list.slice();
  for (let i = out.length - 1; i > start; i--) {
    const j = start + Math.floor(rng() * (i - start + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Rotates local (lx, lz) by quarter turn q around (cx, cz), matching Mesher.world(). */
function turn(cx, cz, q, lx, lz) {
  const c = q === 0 ? 1 : q === 2 ? -1 : 0;
  const s = q === 1 ? 1 : q === 3 ? -1 : 0;
  return [cx + lx * c + lz * s, cz - lx * s + lz * c];
}

/** True if [a, b] contains an odd integer (bot nav cell middle). */
const hasOdd = (a, b) => Math.ceil((a - 1e-4 - 1) / 2) * 2 + 1 <= b + 1e-4;

/** 2D Euclidean distance from an AABB [ax, az, bx, bz] to point (px, pz). */
function distBoxPoint(ax, az, bx, bz, px, pz) {
  const dx = px < ax ? ax - px : px > bx ? px - bx : 0;
  const dz = pz < az ? az - pz : pz > bz ? pz - bz : 0;
  return Math.hypot(dx, dz);
}

/** 2D Euclidean distance from an AABB [ax, az, bx, bz] to an axis-aligned segment (sx0..sx1, sz0..sz1). */
function distBoxSeg(ax, az, bx, bz, sx0, sz0, sx1, sz1) {
  const x0 = sx0 < sx1 ? sx0 : sx1, x1 = sx0 < sx1 ? sx1 : sx0;
  const z0 = sz0 < sz1 ? sz0 : sz1, z1 = sz0 < sz1 ? sz1 : sz0;
  const dx = x1 < ax ? ax - x1 : x0 > bx ? x0 - bx : 0;
  const dz = z1 < az ? az - z1 : z0 > bz ? z0 - bz : 0;
  return Math.hypot(dx, dz);
}

/** Zero-allocation 2D slab test: does segment (x0, z0)-(x1, z1) intersect AABB [ax, az, bx, bz]? */
function segHitsBox(x0, z0, x1, z1, ax, az, bx, bz) {
  let t0 = 0, t1 = 1;
  const dx = x1 - x0, dz = z1 - z0;
  if (Math.abs(dx) < 1e-9) {
    if (x0 < ax || x0 > bx) return false;
  } else {
    let a = (ax - x0) / dx, b = (bx - x0) / dx;
    if (a > b) { const tmp = a; a = b; b = tmp; }
    if (a > t0) t0 = a;
    if (b < t1) t1 = b;
    if (t0 > t1) return false;
  }
  if (Math.abs(dz) < 1e-9) {
    if (z0 < az || z0 > bz) return false;
  } else {
    let a = (az - z0) / dz, b = (bz - z0) / dz;
    if (a > b) { const tmp = a; a = b; b = tmp; }
    if (a > t0) t0 = a;
    if (b < t1) t1 = b;
    if (t0 > t1) return false;
  }
  return t0 <= t1;
}

/** Subtracts forbidden [lo, hi] intervals from [a, b], returning spans >= minLen. */
function subtractIntervals(a, b, holes, minLen = 0.65) {
  const clipped = [];
  for (let i = 0; i < holes.length; i++) {
    const h = holes[i];
    const lo = h[0] > a ? h[0] : a;
    const hi = h[1] < b ? h[1] : b;
    if (hi > lo) clipped.push([lo, hi]);
  }
  if (clipped.length > 1) clipped.sort((p, q) => p[0] - q[0]);
  const out = [];
  let cur = a;
  for (let i = 0; i < clipped.length; i++) {
    const lo = clipped[i][0], hi = clipped[i][1];
    if (lo - cur >= minLen) out.push([cur, lo]);
    if (hi > cur) cur = hi;
  }
  if (b - cur >= minLen) out.push([cur, b]);
  return out;
}

/** Normalizes door or window entries (tuple [side, p, w?] or object { side, p|pos, w|width }). */
function normalizeOpening(o, x0, z0, x1, z1, defW) {
  let side, p, w;
  if (Array.isArray(o)) {
    [side, p, w = defW] = o;
  } else {
    side = o.side;
    p = o.p ?? o.pos ?? (side === 'n' || side === 's' ? o.x : o.z);
    w = o.w ?? o.width ?? defW;
  }
  if (!Object.prototype.hasOwnProperty.call(WALL_Q, side) || !Number.isFinite(p)) return null;
  const hw = Math.max(0.2, (Number.isFinite(w) ? w : defW) / 2);
  const v = side === 'e' || side === 'w';
  const wx = side === 'w' ? x0 : side === 'e' ? x1 : p;
  const wz = side === 'n' ? z0 : side === 's' ? z1 : p;
  const seg = v ? [wx, p - hw, wx, p + hw] : [p - hw, wz, p + hw, wz];
  return { side, p, hw, w: hw * 2, x: wx, z: wz, seg };
}

/** Normalizes stair entries to AABB [ax, az, bx, bz]. */
function normalizeStair(st) {
  if (!st) return null;
  if (Array.isArray(st) && st.length >= 2) return [st[0] - 0.5, st[1] - 0.5, st[0] + 0.5, st[1] + 0.5];
  if (st.min && st.max) return [st.min[0], st.min[2], st.max[0], st.max[2]];
  if (Number.isFinite(st.x) && Number.isFinite(st.z)) {
    const r = st.r ?? 0.5;
    return [st.x - r, st.z - r, st.x + r, st.z + r];
  }
  return null;
}

/** Extracts 2D footprints of pre-existing colliders inside the room volume (fallback when town.js does not pass them). */
function existingRoomColliders(colliders, x0, z0, x1, z1, y, h) {
  const out = [];
  if (!Array.isArray(colliders)) return out;
  const ix0 = x0 + 0.05, ix1 = x1 - 0.05, iz0 = z0 + 0.05, iz1 = z1 - 0.05;
  const yLo = y + 0.08, yHi = y + h - 0.08;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    let ax, az, bx, bz, cy0, cy1;
    if (c.t === 'cyl') {
      ax = c.x - c.r; bx = c.x + c.r; az = c.z - c.r; bz = c.z + c.r; cy0 = c.y0; cy1 = c.y1;
    } else if (c.min && c.max) {
      ax = c.min[0]; bx = c.max[0]; az = c.min[2]; bz = c.max[2]; cy0 = c.min[1]; cy1 = c.max[1];
    } else continue;
    if (cy1 <= yLo || cy0 >= yHi) continue;
    if (bx <= ix0 || ax >= ix1 || bz <= iz0 || az >= iz1) continue;
    out.push([ax, az, bx, bz]);
  }
  return out;
}

// --- Czech interior sign pools (natural Czech price lists & chalkboards, deduplicated by signAtlas) ---

const SIGNS = {
  pub: [
    ['U ŽÍZNIVÉHO KANCE|Pivo 12° ... 38 Kč|Guláš s pěti ... 125 Kč|Utopenec z láhve ... 55 Kč', '#243a2c', '#f5ebd0'],
    ['DNEŠNÍ NABÍDKA|Česnečka s krutony ... 49 Kč|Svíčková na smetaně ... 145 Kč|Na sekeru ... jen ve snu', '#2a221c', '#f5ebd0'],
    ['VÝČEPNÍ ŘÁD|Pivo 10° ... 32 Kč|Nakládaný hermelín ... 72 Kč|Střelba do pípy ... 500 Kč', '#4a1e1c', '#fff2d2'],
  ],
  kitchen: [
    ['KUCHYNĚ OD BABIČKY|Hovězí vývar ... 45 Kč|Kynuté knedlíky ... 89 Kč|Přídavek pro hladové ... zdarma', '#3b5240', '#fff6e0'],
    ['JÍDELNÍ LÍSTEK|Kulajda s koprem ... 52 Kč|Vepřo knedlo zelo ... 135 Kč|Jablečný závin ... 42 Kč', '#6b3a2c', '#fff4d8'],
    ['DOMÁCÍ PEČENÍ|Koláč s tvarohem ... 28 Kč|Bábovka jako obláček ... 24 Kč|Káva do hrnku ... 30 Kč', '#2f4b66', '#fff4d8'],
  ],
  living: [
    ['DOMOV SLADKÝ DOMOV|Bačkory u dveří ... zdarma|Čaj pro návštěvu ... ihned|Wi-Fi heslo ... ptejte se kočky', '#523824', '#fff2d8'],
    ['VEČER U KAMEN|Dřevo u krbu ... suché|Horký čaj s medem ... na stole|Televize ... jen o svátcích', '#2c4438', '#f5ebd0'],
    ['DOMÁCÍ ŘÁD|Zouvat boty ... povinně|Kočku nebudit ... přísně|Kniha na dobrou noc ... v polici', '#364a62', '#fff4dc'],
  ],
  shop: [
    ['SMÍŠENÉ ZBOŽÍ|Máslo čerstvé ... 54 Kč|Vejce domácí 10 ks ... 65 Kč|Úsměv obsluhy ... v ceně', '#7c2420', '#fff2cf'],
    ['AKCE TÝDNE|Mléko z farmy ... 26 Kč|Klobása uzená ... 79 Kč|Dva za cenu dvou ... jen dnes', '#23456b', '#fff4d8'],
    ['OBCHŮDEK U CESTY|Sýr zrající ... 89 Kč|Kompas kapesní ... 195 Kč|Taška igelitová ... 5 Kč', '#234a34', '#fff4d6'],
  ],
  classroom: [
    ['ROZVRH HODIN|Matematika ... 8:00|Český jazyk ... 8:55|Velká svačina ... 9:40', '#1e3c2e', '#f4f4ec'],
    ['ŠKOLNÍ ŘÁD|Běhání po lavicích ... za pět|Jedení křídy ... zakázáno|Taháky z lavice ... odevzdat', '#1e3c2e', '#f4f4ec'],
    ['VYJMENOVANÁ SLOVA|Zvěř, zbraň ... měkké i|Brzy, jazyk ... tvrdé y|Zkoušení u tabule ... hned', '#2a425c', '#fff4dc'],
  ],
  workshop: [
    ['CENÍK OPRAV|Broušení nožů ... 40 Kč|Svaření plotu ... 250 Kč|Oprava po kutilovi ... 600 Kč', '#78341e', '#fff2cf'],
    ['DÍLENSKÝ ŘÁD|Kladivo ... není šroubovák|Ztracená desítka klíč ... 100 Kč|Půjčení nářadí ... nikdy', '#2e3844', '#ffe88a'],
    ['OTEVÍRACÍ DOBA|Pondělí–pátek ... 7:00–15:30|Sobota ... podle nálady|Neděle ... zavřeno', '#244058', '#fff4d8'],
  ],
  barn: [
    ['STATEK A SENÍK|Balík sena ... 180 Kč|Pytel ovsa ... 220 Kč|Sirky u vchodu ... odevzdat', '#6e281c', '#fff2cf'],
    ['LETOŠNÍ SKLIZEŇ|Pšenice čistá ... 190 Kč|Brambory z pole ... 25 Kč/kg|Jehla v kupce ... nenalezena', '#4a3622', '#f7edd4'],
    ['POZOR VE STODOLE|Ostraha objektu ... kocour Macek|Otevřený oheň ... zakázán|Vidle ... opřené u zdi', '#344c2e', '#f7edd4'],
  ],
  office: [
    ['ÚŘEDNÍ HODINY|Pondělí a středa ... 8:00–16:00|Pátek ... jen do oběda|Razítko na počkání ... 20 Kč', '#23456b', '#fff4dc'],
    ['POŠTA A RECEPCE|Známka na pohled ... 27 Kč|Doporučený dopis ... 62 Kč|Fronta u okénka ... od 7:55', '#2a4a3c', '#fff4d8'],
    ['HLÁŠENÍ STANICE|Osobní vlak ... +10 min|Rychlík z města ... na čas|Ztráty a nálezy ... v šanonu', '#3a3448', '#ffe88a'],
  ],
  garage: [
    ['AUTODÍLNA A DEPO|Výměna kola ... 150 Kč|Huštění pneumatik ... 20 Kč|Poslech motoru ... zdarma', '#2e3844', '#ffe88a'],
    ['SERVISNÍ CENÍK|Výměna oleje ... 490 Kč|Vyklepání blatníku ... 350 Kč|Rady z publika ... +100 Kč', '#6e2c1e', '#fff2cf'],
    ['PROVOZNÍ ŘÁD DEPA|Klíč č. 13 ... nebrat domů|Kouření u sudů ... zákaz|Káva z automatu ... 15 Kč', '#243c52', '#fff4d8'],
  ],
  attic: [
    ['PŮDNÍ POKLADY|Stará truhla po dědovi ... neotvírat|Zavařeniny r. 1998 ... na památku|Pavučiny ... původní', '#4e3824', '#f7edd4'],
    ['INVENTÁŘ PŮDY|Kufry z dovolené ... 4 ks|Knihy bez konce ... plná police|Volné místo ... žádné', '#3b3240', '#f5ebd0'],
  ],
  cellar: [
    ['VINNÝ SKLEP|Sklenka bílého ... 45 Kč|Džbánek červeného ... 140 Kč|Degustace u sudu ... 250 Kč', '#4e1d30', '#ffe7a8'],
    ['DOMÁCÍ ZAVAŘENINY|Okurky kyselé ... 65 Kč|Meruňková marmeláda ... 85 Kč|Burčák čerstvý ... 50 Kč', '#3b2a1c', '#f7edd4'],
    ['SKLEPNÍ ŘÁD|Teplota stálá ... 11 °C|Ročník sudu ... tajný|Poslední sklenka ... vždycky další', '#4e1d30', '#fff2d2'],
  ],
  tent: [
    ['TÁBOROVÝ ŘÁD|Budíček v lese ... 6:30|Teplý čaj z ešusu ... 15 Kč|Komáři po setmění ... zdarma', '#2f4d34', '#f7edd4'],
    ['EXPEDIČNÍ DENÍK|Mapa okolí ... na stole|Zásoby jídla ... v pytlích|Baterka v noci ... nutná', '#523b24', '#fff4d8'],
  ],
  cabin: [
    ['LODĚNICE A CHATA|Půjčení pramice ... 120 Kč/h|Záchranná vesta ... v ceně|Náhradní pádlo ... 50 Kč', '#24465c', '#fff4d8'],
    ['KAPITÁNSKÝ DENÍK|Vítr ze zálivu ... mírný|Ryba dne ... ušla u břehu|Horký čaj v kajutě ... 30 Kč', '#2a3e4c', '#ffe8a0'],
    ['CHATA U VODY|Horní palanda ... volná|Kamna roztopená ... od 18:00|Sušení bot na kamnech ... zákaz', '#4a3020', '#f7edd4'],
  ],
  pool: [
    ['PLAVECKÁ HALA|ZÁKAZ SKÁKÁNÍ DO BAZÉNU|Vstupné dospělí ... 90 Kč|Půjčení ručníku ... 30 Kč', '#1d5478', '#fff8e0'],
    ['PROVOZNÍ ŘÁD BAZÉNU|ZÁKAZ SKÁKÁNÍ|Sprcha před vstupem ... povinná|Kachničky ... jen gumové', '#224a6a', '#fff6dc'],
  ],
  greenhouse: [
    ['ORANŽERIE A SKLENÍK|Sazenice rajčat ... 25 Kč|Kaktus pichlavý ... 85 Kč|Trhání květin ... 200 Kč', '#265238', '#fff4d8'],
    ['ZAHRADNICKÝ ŘÁD|Zalévání ... ráno a večer|Konev ... na stole|Mluvení ke kytkám ... vítáno', '#2f5e3e', '#f5f2dc'],
  ],
  washroom: [
    ['UMÝVÁRNA A SPRCHY|Teplá voda ... 20 Kč|Ručník čistý ... 30 Kč|Mýdlo v očích ... zdarma', '#23526b', '#fff6e0'],
    ['ŘÁD UMÝVÁRNY|Kohoutky ... utahovat|Zpěv ve sprše ... povolen|Kachna ve vaně ... bez příplatku', '#2a5a52', '#fff4dc'],
  ],
  gallery: [
    ['GALERIE A VÝSTAVA|Vstupné ... 80 Kč|Katalog výstavy ... 120 Kč|Sahat na obrazy ... zakázáno', '#3b2c3e', '#fff2d8'],
    ['STÁLÁ EXPOZICE|Zátiší s kachnou ... 1924|Portrét kocoura ... 1958|Ticho v sále ... prosíme', '#2c3648', '#f7edd4'],
  ],
  furniture: [
    ['NÁBYTEK PAŘEZ|Pohovka luxusní ... 8 900 Kč|Postel masiv ... 6 400 Kč|Křeslo ušák ... 3 200 Kč', '#5c3820', '#fff4d8'],
    ['VÝPRODEJ NÁBYTKU|Skříň dubová ... 7 500 Kč|Jídelní stůl ... 4 200 Kč|Odvoz na zádech ... zdarma', '#4a3222', '#ffe8a8'],
  ],
  bakery: [
    ['PEKÁRNA A CUKRÁRNA|Chléb kváskový ... 48 Kč|Větrník karamelový ... 55 Kč|Koláč tvarohový ... 29 Kč', '#6e3420', '#fff4d8'],
    ['ČERSTVĚ Z PECE|Loupák makový ... 18 Kč|Štrúdl jablečný ... 38 Kč|Vůně z pece ... zadarmo', '#522c1e', '#ffe8a8'],
  ],
  toys: [
    ['HRAČKÁŘSTVÍ|Dřevěný vláček ... 290 Kč|Gumová kachnička ... 65 Kč|Plyšový medvěd ... 340 Kč', '#7a2634', '#fff4d8'],
    ['SVĚT HRAČEK|Stavebnice kostky ... 220 Kč|Káča zpívající ... 95 Kč|Zkoušení na prodejně ... ano', '#244e78', '#ffe89a'],
  ],
};

// --- Furniture groups (each produces 1 combined wall-against collider <= 0.64 m deep) ---

const GROUPS = {
  // Pub
  pub_bar: {
    w: 2.40, d: 0.62, h: 1.50, tag: 'wood', tris: 311,
    build(put, _rng, pal) { put('in_bar', 0, 0.04, { w: 2.30, d: 0.52, wood: pal.wood }); },
  },
  pub_bar_back: {
    w: 2.10, d: 0.48, h: 2.04, tag: 'wood', tris: 280,
    build(put, _rng, pal) { put('in_bar_back', 0, 0, { w: 2.05, d: 0.44, wood: pal.wood }); },
  },
  pub_booth: {
    w: 1.58, d: 0.62, h: 0.90, tag: 'wood', tris: 232,
    build(put, _rng, pal) { put('in_table_pub', 0, 0, { w: 1.50, d: 0.62, wood: pal.wood }); },
  },
  pub_jukebox: {
    w: 0.90, d: 0.60, h: 1.56, tag: 'wood', tris: 158,
    build(put, _rng, pal) { put('in_jukebox', 0, 0.01, { w: 0.84, d: 0.56, wood: pal.wood }); },
  },
  pub_kegs: {
    w: 1.64, d: 0.60, h: 1.18, tag: 'wood', tris: 200,
    build(put, _rng, pal) { put('in_barrel_rack', 0, 0, { w: 1.60, d: 0.58, wood: pal.wood }); },
  },
  pub_stools: {
    w: 1.12, d: 0.44, h: 0.70, tag: 'wood', tris: 208,
    build(put, _rng, pal) { put('in_stool', -0.30, 0, { wood: pal.wood, c: pal.fab }); put('in_stool', 0.30, 0, { wood: pal.wood, c: pal.fab }); },
  },
  pub_stove: {
    w: 0.90, d: 0.64, h: 2.10, tag: 'stone', tris: 118,
    build(put, rng) { put('in_tiled_stove', 0, 0, { d: 0.54, c: rng() < 0.5 ? 0x3b6e52 : 0x8f5234 }); },
  },

  // Kitchen
  kit_line: {
    w: 2.38, d: 0.62, h: 2.06, tag: 'wood', tris: 241,
    build(put, rng) { put('in_kitchen_line', 0, 0, { w: 2.30, d: 0.60, c: pick([0xded4be, 0xc8d8c4, 0xd8d0c4, 0xc4d4dc], rng) }); },
  },
  kit_fridge_cupboard: {
    w: 2.16, d: 0.64, h: 1.98, tag: 'wood', tris: 331,
    build(put, rng) {
      put('in_fridge', -0.70, 0, { w: 0.72, d: 0.62, c: pick([0xe8ede8, 0xdce8ee, 0xf0e8d4], rng) });
      put('in_kitchen_cupboard', 0.36, 0.04, { w: 1.32, d: 0.52, c: pick([0x8fa88e, 0x9ab0bc, 0xc4aa86], rng) });
    },
  },
  kit_dining: {
    w: 1.54, d: 0.62, h: 0.92, tag: 'wood', tris: 218,
    build(put, _rng, pal) { put('in_table_dining', 0, 0, { w: 1.48, d: 0.62, wood: pal.wood, c: pal.fab }); },
  },
  kit_fridge: {
    w: 0.78, d: 0.62, h: 1.82, tag: 'metal', tris: 118,
    build(put, rng) { put('in_fridge', 0, 0, { w: 0.72, d: 0.62, c: rng() < 0.5 ? 0xe8ede8 : 0xdce8ee }); },
  },
  kit_cupboard: {
    w: 1.42, d: 0.56, h: 1.98, tag: 'wood', tris: 213,
    build(put, rng) { put('in_kitchen_cupboard', 0, 0, { w: 1.32, d: 0.52, c: pick([0x8fa88e, 0x9ab0bc, 0xc4aa86], rng) }); },
  },
  kit_stove: {
    w: 0.90, d: 0.64, h: 2.10, tag: 'stone', tris: 118,
    build(put, rng) { put('in_tiled_stove', 0, 0, { d: 0.54, c: rng() < 0.5 ? 0x9c623a : 0x3b6e52 }); },
  },
  kit_preserves: {
    w: 1.48, d: 0.48, h: 1.84, tag: 'wood', tris: 304,
    build(put, _rng, pal) { put('in_preserves_shelf', 0, 0, { w: 1.44, d: 0.44, wood: pal.wood }); },
  },

  // Living
  liv_sofa: {
    w: 1.90, d: 0.64, h: 0.88, tag: 'wood', tris: 142,
    build(put, _rng, pal) { put('in_sofa', 0, 0, { w: 1.84, d: 0.64, c: pal.fab }); },
  },
  liv_hearth: {
    w: 1.54, d: 0.64, h: 2.24, tag: 'stone', tris: 155,
    build(put, rng) { put('in_fireplace', 0, 0.04, { w: 1.36, d: 0.56, c: rng() < 0.5 ? 0xa65842 : 0x8f867a, mat: rng() < 0.5 ? 'brick' : 'stone' }); },
  },
  liv_tv: {
    w: 0.98, d: 0.54, h: 1.44, tag: 'wood', tris: 164,
    build(put, _rng, pal) { put('in_tv', 0, 0, { w: 0.92, d: 0.50, wood: pal.wood }); },
  },
  liv_bookcase: {
    w: 1.38, d: 0.44, h: 2.02, tag: 'wood', tris: 232,
    build(put, _rng, pal) { put('in_bookcase', 0, 0, { w: 1.32, d: 0.40, wood: pal.wood }); },
  },
  liv_bed: {
    w: 1.92, d: 0.64, h: 0.90, tag: 'wood', tris: 120,
    build(put, _rng, pal) { put('in_bed', 0, 0, { w: 1.88, d: 0.64, wood: pal.wood, c: pal.fab }); },
  },
  liv_wardrobe_coat: {
    w: 1.88, d: 0.60, h: 2.04, tag: 'wood', tris: 234,
    build(put, _rng, pal) {
      put('in_wardrobe', -0.28, 0, { w: 1.24, d: 0.56, wood: pal.wood });
      put('in_coat_rack', 0.66, 0, { wood: pal.wood });
    },
  },
  liv_reading: {
    w: 1.92, d: 0.64, h: 0.90, tag: 'wood', tris: 224,
    build(put, _rng, pal) {
      put('in_armchair', -0.54, 0, { w: 0.78, d: 0.64, c: pal.fab });
      put('in_table_coffee', 0.42, 0.04, { w: 1.02, d: 0.54, wood: pal.wood });
    },
  },
  liv_armchair: {
    w: 0.84, d: 0.64, h: 0.90, tag: 'wood', tris: 118,
    build(put, _rng, pal) { put('in_armchair', 0, 0, { w: 0.78, d: 0.64, c: pal.fab }); },
  },

  // Shop
  shop_counter: {
    w: 2.02, d: 0.64, h: 1.36, tag: 'wood', tris: 172,
    build(put, _rng, pal) { put('in_counter_shop', 0, 0, { w: 1.92, d: 0.62, wood: pal.wood, c: pal.fab }); },
  },
  shop_counter_s: {
    w: 1.12, d: 0.64, h: 1.36, tag: 'wood', tris: 172,
    build(put, _rng, pal) { put('in_counter_shop', 0, 0, { w: 1.06, d: 0.60, wood: pal.wood, c: pal.fab }); },
  },
  shop_shelf: {
    w: 1.78, d: 0.48, h: 1.94, tag: 'wood', tris: 258,
    build(put, rng, pal) {
      put('in_shelf_goods', 0, 0, { w: 1.72, d: 0.46, wood: pal.wood, theme: pick(['grocery', 'bakery', 'hardware'], rng) });
    },
  },
  shop_shelf_s: {
    w: 1.00, d: 0.48, h: 1.94, tag: 'wood', tris: 258,
    build(put, rng, pal) {
      put('in_shelf_goods', 0, 0, { w: 0.96, d: 0.46, wood: pal.wood, theme: pick(['grocery', 'hardware'], rng) });
    },
  },
  shop_fridge: {
    w: 0.92, d: 0.58, h: 1.96, tag: 'metal', tris: 217,
    build(put, rng) { put('in_fridge_display', 0, 0, { w: 0.86, d: 0.56, c: pick([0x2a5a8a, 0x8c2e28, 0x2f6a4a], rng) }); },
  },
  shop_shelf_fridge: {
    w: 2.66, d: 0.58, h: 1.96, tag: 'wood', tris: 475,
    build(put, rng, pal) {
      put('in_shelf_goods', -0.45, 0.04, { w: 1.72, d: 0.46, wood: pal.wood, theme: rng() < 0.5 ? 'grocery' : 'bakery' });
      put('in_fridge_display', 0.88, 0, { w: 0.86, d: 0.56, c: pick([0x2a5a8a, 0x8c2e28], rng) });
    },
  },
  shop_stock: {
    w: 1.22, d: 0.58, h: 0.90, tag: 'wood', tris: 168,
    build(put) { put('in_sacks', 0, 0); },
  },
  shop_trunk: {
    w: 0.98, d: 0.56, h: 0.82, tag: 'wood', tris: 88,
    build(put, _rng, pal) { put('in_trunk', 0, 0, { w: 0.94, d: 0.52, wood: pal.wood }); },
  },

  // Classroom
  cls_teacher: {
    w: 1.58, d: 0.64, h: 1.14, tag: 'wood', tris: 153,
    build(put, _rng, pal) { put('in_teacher_desk', 0, 0, { w: 1.52, d: 0.62, wood: pal.wood }); },
  },
  cls_teacher_s: {
    w: 1.10, d: 0.62, h: 1.14, tag: 'wood', tris: 153,
    build(put, _rng, pal) { put('in_teacher_desk', 0, 0, { w: 1.06, d: 0.60, wood: pal.wood }); },
  },
  cls_desks_2: {
    w: 2.54, d: 0.60, h: 0.82, tag: 'wood', tris: 270, desks: 2,
    build(put, rng) {
      const frame = rng() < 0.5 ? 0x4b5c6b : 0x3b6e52;
      put('in_school_desk', -0.63, 0, { w: 1.22, d: 0.58, frame });
      put('in_school_desk', 0.63, 0, { w: 1.22, d: 0.58, frame });
    },
  },
  cls_desks_2s: {
    w: 1.88, d: 0.60, h: 0.82, tag: 'wood', tris: 270, desks: 2,
    build(put, rng) {
      const frame = rng() < 0.5 ? 0x4b5c6b : 0x3b6e52;
      put('in_school_desk', -0.46, 0, { w: 0.90, d: 0.58, frame });
      put('in_school_desk', 0.46, 0, { w: 0.90, d: 0.58, frame });
    },
  },
  cls_desk_1: {
    w: 1.28, d: 0.60, h: 0.82, tag: 'wood', tris: 135, desks: 1,
    build(put) { put('in_school_desk', 0, 0, { w: 1.22, d: 0.58 }); },
  },
  cls_desk_s: {
    w: 0.94, d: 0.60, h: 0.82, tag: 'wood', tris: 135, desks: 1,
    build(put) { put('in_school_desk', 0, 0, { w: 0.90, d: 0.58 }); },
  },
  cls_books: {
    w: 1.38, d: 0.44, h: 2.02, tag: 'wood', tris: 232,
    build(put, _rng, pal) { put('in_bookcase', 0, 0, { w: 1.32, d: 0.40, wood: pal.wood }); },
  },
  cls_cart_coat: {
    w: 1.90, d: 0.54, h: 1.80, tag: 'wood', tris: 355,
    build(put, _rng, pal) {
      put('in_book_cart', -0.28, 0.02, { w: 1.28, d: 0.46, wood: pal.wood });
      put('in_coat_rack', 0.66, 0, { wood: pal.wood });
    },
  },
  cls_pc: {
    w: 1.50, d: 0.64, h: 1.24, tag: 'wood', tris: 221,
    build(put, _rng, pal) { put('in_desk_pc', 0, 0, { w: 1.44, d: 0.62, wood: pal.wood }); },
  },
  cls_filing: {
    w: 0.62, d: 0.58, h: 1.40, tag: 'metal', tris: 116,
    build(put, rng) { put('in_filing_cabinet', 0, 0, { c: rng() < 0.5 ? 0x7e8790 : 0x5c6e64 }); },
  },

  // Office
  off_pc: {
    w: 1.50, d: 0.64, h: 1.24, tag: 'wood', tris: 221,
    build(put, _rng, pal) { put('in_desk_pc', 0, 0, { w: 1.44, d: 0.62, wood: pal.wood }); },
  },
  off_pc_s: {
    w: 1.08, d: 0.62, h: 1.24, tag: 'wood', tris: 221,
    build(put, _rng, pal) { put('in_desk_pc', 0, 0, { w: 1.04, d: 0.60, wood: pal.wood }); },
  },
  off_map: {
    w: 1.54, d: 0.64, h: 1.02, tag: 'wood', tris: 166,
    build(put, _rng, pal) { put('in_map_table', 0, 0, { w: 1.48, d: 0.62, wood: pal.wood }); },
  },
  off_filing_2: {
    w: 1.18, d: 0.58, h: 1.40, tag: 'metal', tris: 232,
    build(put, rng) {
      const c = pick([0x7e8790, 0x5c6e64, 0x6b6a64], rng);
      put('in_filing_cabinet', -0.29, 0, { c });
      put('in_filing_cabinet', 0.29, 0, { c });
    },
  },
  off_armchair_coat: {
    w: 1.42, d: 0.64, h: 1.80, tag: 'wood', tris: 252,
    build(put, _rng, pal) {
      put('in_armchair', -0.28, 0, { w: 0.78, d: 0.64, c: pal.fab });
      put('in_coat_rack', 0.42, 0, { wood: pal.wood });
    },
  },
  off_wait: {
    w: 1.56, d: 0.58, h: 0.90, tag: 'wood', tris: 206,
    build(put, _rng, pal) {
      put('in_table_coffee', -0.24, 0.02, { w: 0.96, d: 0.52, wood: pal.wood });
      put('in_chair', 0.52, 0.04, { wood: pal.wood, c: pal.fab });
    },
  },

  // Workshop & Garage
  wrk_bench: {
    w: 2.10, d: 0.64, h: 1.84, tag: 'wood', tris: 197,
    build(put, _rng, pal) { put('in_workbench', 0, 0, { w: 2.04, d: 0.62, wood: pal.wood }); },
  },
  wrk_tools_comp: {
    w: 1.76, d: 0.58, h: 1.10, tag: 'metal', tris: 318,
    build(put, rng) {
      put('in_tool_cabinet', -0.44, 0.02, { w: 0.80, d: 0.50, c: rng() < 0.5 ? 0xc43228 : 0x2d6294 });
      put('in_compressor', 0.44, 0, { c: rng() < 0.5 ? 0x2d68a0 : 0xc44828 });
    },
  },
  wrk_hoist: {
    w: 1.18, d: 0.64, h: 1.98, tag: 'metal', tris: 187,
    build(put, rng) { put('in_engine_hoist', 0, 0.07, { c: rng() < 0.5 ? 0xc43228 : 0xd89624 }); },
  },
  wrk_tyres: {
    w: 0.98, d: 0.64, h: 0.72, tag: 'wood', tris: 168,
    build(put) { put('in_tyres', 0, 0.02); },
  },
  wrk_shelf: {
    w: 1.78, d: 0.48, h: 1.94, tag: 'metal', tris: 258,
    build(put, _rng, pal) { put('in_shelf_goods', 0, 0, { w: 1.72, d: 0.46, wood: pal.wood, theme: 'hardware' }); },
  },
  wrk_shelf_s: {
    w: 1.00, d: 0.48, h: 1.94, tag: 'metal', tris: 258,
    build(put, _rng, pal) { put('in_shelf_goods', 0, 0, { w: 0.96, d: 0.46, wood: pal.wood, theme: 'hardware' }); },
  },
  wrk_barrels: {
    w: 1.64, d: 0.60, h: 1.18, tag: 'wood', tris: 200,
    build(put, _rng, pal) { put('in_barrel_rack', 0, 0, { w: 1.60, d: 0.58, wood: pal.wood }); },
  },
  wrk_toolcab: {
    w: 0.86, d: 0.54, h: 1.10, tag: 'metal', tris: 188,
    build(put, rng) { put('in_tool_cabinet', 0, 0, { w: 0.80, d: 0.50, c: rng() < 0.5 ? 0xc43228 : 0x2d6294 }); },
  },

  // Barn
  brn_hay: {
    w: 1.66, d: 0.64, h: 1.48, tag: 'wood', tris: 127,
    build(put) { put('in_hay', 0, 0); },
  },
  brn_sacks: {
    w: 1.22, d: 0.58, h: 0.90, tag: 'wood', tris: 168,
    build(put) { put('in_sacks', 0, 0); },
  },
  brn_barrels: {
    w: 1.14, d: 0.58, h: 0.90, tag: 'wood', tris: 189,
    build(put) { put('in_barrels', 0, 0); },
  },
  brn_rack: {
    w: 1.64, d: 0.60, h: 1.18, tag: 'wood', tris: 200,
    build(put, _rng, pal) { put('in_barrel_rack', 0, 0, { w: 1.60, d: 0.58, wood: pal.wood }); },
  },
  brn_trunks: {
    w: 0.98, d: 0.56, h: 0.82, tag: 'wood', tris: 88,
    build(put, _rng, pal) { put('in_trunk', 0, 0, { w: 0.94, d: 0.52, wood: pal.wood }); },
  },
  brn_hay_sacks: {
    w: 2.86, d: 0.64, h: 1.48, tag: 'wood', tris: 295,
    build(put) {
      put('in_hay', -0.58, 0);
      put('in_sacks', 0.82, 0.02);
    },
  },

  // Cellar
  cel_wine: {
    w: 1.42, d: 0.48, h: 1.86, tag: 'wood', tris: 278,
    build(put, _rng, pal) { put('in_wine_rack', 0, 0, { w: 1.36, d: 0.44, wood: pal.wood }); },
  },
  cel_preserves: {
    w: 1.48, d: 0.48, h: 1.84, tag: 'wood', tris: 304,
    build(put, _rng, pal) { put('in_preserves_shelf', 0, 0, { w: 1.44, d: 0.44, wood: pal.wood }); },
  },
  cel_wine_barrels: {
    w: 2.58, d: 0.58, h: 1.86, tag: 'wood', tris: 467,
    build(put, _rng, pal) {
      put('in_wine_rack', -0.56, 0.04, { w: 1.36, d: 0.44, wood: pal.wood });
      put('in_barrels', 0.68, 0);
    },
  },

  // Attic
  att_trunks_2: {
    w: 2.04, d: 0.56, h: 0.84, tag: 'wood', tris: 176,
    build(put, _rng, pal) {
      put('in_trunk', -0.50, 0, { w: 0.96, d: 0.52, wood: pal.wood });
      put('in_trunk', 0.50, 0, { w: 0.96, d: 0.52, wood: 0x5c3a20 });
    },
  },
  att_wardrobe: {
    w: 1.34, d: 0.60, h: 2.04, tag: 'wood', tris: 100,
    build(put, _rng, pal) { put('in_wardrobe', 0, 0, { w: 1.24, d: 0.56, wood: pal.wood }); },
  },

  // Tent
  tnt_bed: {
    w: 1.88, d: 0.64, h: 0.62, tag: 'wood', tris: 138,
    build(put, rng) { put('in_camp_bed', 0, 0, { w: 1.82, d: 0.62, c: pick([0x5c6e46, 0x8a7a54, 0x4b6274], rng) }); },
  },
  tnt_stove: {
    w: 0.84, d: 0.52, h: 1.00, tag: 'metal', tris: 168,
    build(put) { put('in_camp_stove', 0, 0, { w: 0.76, d: 0.46 }); },
  },
  tnt_stove_trunk: {
    w: 1.86, d: 0.56, h: 1.00, tag: 'wood', tris: 256,
    build(put, _rng, pal) {
      put('in_camp_stove', -0.48, 0.02, { w: 0.76, d: 0.46 });
      put('in_trunk', 0.42, 0, { w: 0.94, d: 0.52, wood: pal.wood });
    },
  },

  // Cabin
  cab_bunk: {
    w: 1.94, d: 0.64, h: 1.84, tag: 'wood', tris: 216,
    build(put, _rng, pal) { put('in_bunk_bed', 0, 0, { w: 1.88, d: 0.64, wood: pal.wood, c: pal.fab }); },
  },
  cab_hammock: {
    w: 2.08, d: 0.60, h: 1.24, tag: 'wood', tris: 104,
    build(put, rng) { put('in_hammock', 0, 0, { w: 2.04, c: pick([0xe2d4b8, 0x9ec0d0, 0xd8c28c], rng) }); },
  },

  // Pool, Greenhouse, Washroom, Gallery, Bakery & Toys
  pool_lockers: {
    w: 1.38, d: 0.54, h: 2.02, tag: 'metal', tris: 158,
    build(put, rng) { put('in_locker', 0, 0, { w: 1.32, d: 0.50, c: pick([0x4b7496, 0x3b7a8c, 0x5c7e96], rng) }); },
  },
  pool_lockers_s: {
    w: 1.02, d: 0.54, h: 2.02, tag: 'metal', tris: 122,
    build(put, rng) { put('in_locker', 0, 0, { w: 0.96, d: 0.50, c: pick([0x4b7496, 0x3b7a8c], rng) }); },
  },
  pool_bench: {
    w: 1.50, d: 0.52, h: 0.60, tag: 'wood', tris: 152,
    build(put, _rng, pal) { put('in_pool_bench', 0, 0, { w: 1.46, d: 0.48, wood: pal.wood }); },
  },
  pool_bench_s: {
    w: 1.02, d: 0.52, h: 0.60, tag: 'wood', tris: 152,
    build(put, _rng, pal) { put('in_pool_bench', 0, 0, { w: 0.96, d: 0.48, wood: pal.wood }); },
  },
  grn_table: {
    w: 1.60, d: 0.60, h: 1.15, tag: 'wood', tris: 232,
    build(put, _rng, pal) { put('in_plant_table', 0, 0, { w: 1.54, d: 0.56, wood: pal.wood }); },
  },
  grn_table_s: {
    w: 1.00, d: 0.60, h: 1.15, tag: 'wood', tris: 232,
    build(put, _rng, pal) { put('in_plant_table', 0, 0, { w: 0.94, d: 0.56, wood: pal.wood }); },
  },
  wsh_sinks: {
    w: 1.54, d: 0.56, h: 1.98, tag: 'stone', tris: 200,
    build(put, rng) { put('in_sink_row', 0, 0, { w: 1.48, d: 0.52, c: rng() < 0.5 ? 0xd8e4e8 : 0xd4e4dc }); },
  },
  wsh_sinks_s: {
    w: 0.98, d: 0.56, h: 1.98, tag: 'stone', tris: 148,
    build(put, rng) { put('in_sink_row', 0, 0, { w: 0.92, d: 0.52, c: rng() < 0.5 ? 0xd8e4e8 : 0xd4e4dc }); },
  },
  gal_bench: {
    w: 1.56, d: 0.58, h: 0.62, tag: 'wood', tris: 128,
    build(put, _rng, pal) { put('in_gallery_bench', 0, 0, { w: 1.50, d: 0.54, wood: pal.wood, c: pal.fab }); },
  },
  gal_bench_s: {
    w: 1.02, d: 0.58, h: 0.62, tag: 'wood', tris: 128,
    build(put, _rng, pal) { put('in_gallery_bench', 0, 0, { w: 0.96, d: 0.54, wood: pal.wood, c: pal.fab }); },
  },
  bak_oven: {
    w: 1.44, d: 0.64, h: 2.15, tag: 'stone', tris: 185,
    build(put, rng) { put('in_bakery_oven', 0, 0, { w: 1.38, d: 0.60, c: rng() < 0.5 ? 0xa85842 : 0x944c38 }); },
  },
  bak_oven_s: {
    w: 1.02, d: 0.64, h: 2.15, tag: 'stone', tris: 185,
    build(put, rng) { put('in_bakery_oven', 0, 0, { w: 0.96, d: 0.60, c: rng() < 0.5 ? 0xa85842 : 0x944c38 }); },
  },
  bak_counter: {
    w: 1.82, d: 0.64, h: 1.34, tag: 'wood', tris: 222,
    build(put, _rng, pal) { put('in_bakery_counter', 0, 0, { w: 1.76, d: 0.62, wood: pal.wood, c: pal.fab }); },
  },
  bak_counter_s: {
    w: 1.10, d: 0.64, h: 1.34, tag: 'wood', tris: 222,
    build(put, _rng, pal) { put('in_bakery_counter', 0, 0, { w: 1.04, d: 0.60, wood: pal.wood, c: pal.fab }); },
  },
  bak_shelf: {
    w: 1.78, d: 0.48, h: 1.94, tag: 'wood', tris: 258,
    build(put, _rng, pal) { put('in_shelf_goods', 0, 0, { w: 1.72, d: 0.46, wood: pal.wood, theme: 'bakery' }); },
  },
  bak_shelf_s: {
    w: 1.00, d: 0.48, h: 1.94, tag: 'wood', tris: 258,
    build(put, _rng, pal) { put('in_shelf_goods', 0, 0, { w: 0.96, d: 0.46, wood: pal.wood, theme: 'bakery' }); },
  },
  toy_shelf: {
    w: 1.60, d: 0.48, h: 1.90, tag: 'wood', tris: 268,
    build(put, _rng, pal) { put('in_toy_shelf', 0, 0, { w: 1.54, d: 0.46, wood: pal.wood }); },
  },
  toy_shelf_s: {
    w: 1.00, d: 0.48, h: 1.90, tag: 'wood', tris: 268,
    build(put, _rng, pal) { put('in_toy_shelf', 0, 0, { w: 0.96, d: 0.46, wood: pal.wood }); },
  },
};

// --- Flat / high wall fillers (no collider, used so no wall piece > 3 m stays bare) ---

const WALL_FILLERS = {
  default: [
    { type: 'in_picture', w: 1.04, h: 0.82, cy: 1.86, tris: 69, opt: { theme: 'landscape' } },
    { type: 'in_wall_shelf', w: 1.16, h: 0.48, cy: 2.08, tris: 128 },
    { type: 'in_coat_hooks', w: 1.00, h: 0.72, cy: 1.96, tris: 146 },
    { type: 'in_joke_poster', w: 0.86, h: 1.12, cy: 1.88, tris: 90 },
    { type: 'in_lamp_wall', w: 0.42, h: 0.46, cy: 2.04, tris: 76 },
  ],
  wet: [
    { type: 'in_towel_rack', w: 0.90, h: 0.54, cy: 1.84, tris: 118 },
    { type: 'in_picture', w: 1.00, h: 0.82, cy: 1.86, tris: 50, opt: { theme: 'mirror' } },
    { type: 'in_lifebuoy', w: 0.88, h: 0.88, cy: 1.94, tris: 128 },
    { type: 'in_lamp_wall', w: 0.42, h: 0.46, cy: 2.04, tris: 76 },
  ],
  gallery: [
    { type: 'in_picture', w: 1.06, h: 0.84, cy: 1.84, tris: 78, opt: { theme: 'abstract' } },
    { type: 'in_picture', w: 1.06, h: 0.84, cy: 1.84, tris: 82, opt: { theme: 'portrait' } },
    { type: 'in_picture', w: 1.06, h: 0.84, cy: 1.84, tris: 69, opt: { theme: 'landscape' } },
    { type: 'in_picture', w: 1.06, h: 0.84, cy: 1.84, tris: 90, opt: { theme: 'duck' } },
    { type: 'in_lamp_wall', w: 0.42, h: 0.46, cy: 2.04, tris: 76 },
  ],
  util: [
    { type: 'in_wall_shelf', w: 1.16, h: 0.48, cy: 2.08, tris: 128 },
    { type: 'in_coat_hooks', w: 1.00, h: 0.72, cy: 1.96, tris: 146 },
    { type: 'in_joke_poster', w: 0.86, h: 1.12, cy: 1.88, tris: 90 },
    { type: 'in_lamp_wall', w: 0.42, h: 0.46, cy: 2.04, tris: 76 },
    { type: 'in_clock', w: 0.60, h: 0.84, cy: 2.04, tris: 100 },
  ],
};

// --- All 20 fully authored room kinds ---

export const INTERIORS = {
  pub: {
    mustHave: [['pub_bar', 'pub_booth'], ['pub_booth', 'pub_stools']],
    primary: ['pub_bar', 'pub_booth', 'pub_bar_back', 'pub_jukebox', 'pub_kegs', 'pub_booth', 'pub_stove', 'pub_stools'],
    small: ['pub_jukebox', 'pub_stove', 'pub_stools', 'pub_booth'],
    lamp: { type: 'in_lamp_hang', style: 'chandelier', c: 0x2f5a4a, tris: 199 },
    lampSmall: { type: 'in_lamp_hang', style: 'shade', c: 0x2f5a4a, tris: 86 },
    carpet: true,
    curtain: true,
    overhead: { beams: true, garland: true, banner: true },
    wall: [
      { type: 'in_dartboard', w: 0.95, h: 0.78, cy: 1.72, tris: 192 },
      { type: 'in_trophy', w: 0.90, h: 0.65, cy: 1.98, tris: 112, opt: { theme: 'antlers' } },
      { type: 'in_joke_poster', w: 0.88, h: 1.14, cy: 1.88, tris: 90 },
      { type: 'in_clock', w: 0.60, h: 0.84, cy: 2.02, tris: 100 },
      { type: 'in_trophy', w: 0.75, h: 0.55, cy: 1.92, tris: 92, opt: { theme: 'duck' } },
      { type: 'in_lamp_wall', w: 0.40, h: 0.45, cy: 2.04, tris: 76 },
    ],
    signs: SIGNS.pub,
    plant: true,
  },
  kitchen: {
    mustHave: [['kit_line', 'kit_cupboard', 'kit_fridge'], ['kit_dining', 'kit_stove']],
    primary: ['kit_line', 'kit_dining', 'kit_fridge_cupboard', 'kit_preserves', 'kit_stove', 'kit_cupboard', 'kit_fridge', 'brn_sacks'],
    small: ['kit_fridge', 'kit_stove', 'kit_cupboard', 'kit_dining'],
    lamp: { type: 'in_lamp_hang', style: 'shade', c: 0xd8a856, tris: 86 },
    lampSmall: { type: 'in_lamp_hang', style: 'shade', c: 0xd8a856, tris: 86 },
    carpet: true,
    curtain: true,
    overhead: { beams: true, garland: false, banner: false },
    wall: [
      { type: 'in_clock', w: 0.60, h: 0.84, cy: 2.00, tris: 100 },
      { type: 'in_wall_shelf', w: 1.16, h: 0.48, cy: 2.06, tris: 128 },
      { type: 'in_picture', w: 1.06, h: 0.84, cy: 1.82, tris: 90, opt: { theme: 'duck' } },
      { type: 'in_joke_poster', w: 0.88, h: 1.14, cy: 1.88, tris: 90 },
      { type: 'in_lamp_wall', w: 0.40, h: 0.45, cy: 2.04, tris: 76 },
    ],
    signs: SIGNS.kitchen,
    plant: true,
  },
  living: {
    mustHave: [['liv_sofa', 'liv_armchair'], ['liv_tv', 'liv_bookcase']],
    primary: ['liv_sofa', 'liv_hearth', 'liv_tv', 'liv_bookcase', 'liv_reading', 'liv_wardrobe_coat', 'liv_bed', 'kit_dining'],
    small: ['liv_armchair', 'liv_tv', 'liv_bookcase', 'liv_hearth'],
    lamp: { type: 'in_lamp_hang', style: 'shade', c: 0x9c4036, tris: 86 },
    lampSmall: { type: 'in_lamp_hang', style: 'shade', c: 0x9c4036, tris: 86 },
    carpet: true,
    curtain: true,
    overhead: { beams: true, garland: false, banner: false },
    wall: [
      { type: 'in_picture', w: 1.06, h: 0.84, cy: 1.84, tris: 69, opt: { theme: 'landscape' } },
      { type: 'in_clock', w: 0.60, h: 0.84, cy: 2.00, tris: 100 },
      { type: 'in_picture', w: 1.00, h: 0.84, cy: 1.82, tris: 50, opt: { theme: 'mirror' } },
      { type: 'in_wall_shelf', w: 1.16, h: 0.48, cy: 2.06, tris: 128 },
      { type: 'in_coat_hooks', w: 1.00, h: 0.72, cy: 1.96, tris: 146 },
      { type: 'in_picture', w: 1.06, h: 0.84, cy: 1.84, tris: 90, opt: { theme: 'duck' } },
    ],
    signs: SIGNS.living,
    plant: true,
  },
  shop: {
    mustHave: [['shop_counter', 'shop_counter_s'], ['shop_shelf', 'shop_shelf_s'], ['shop_shelf', 'shop_shelf_s']],
    primary: ['shop_counter', 'shop_shelf', 'shop_shelf_fridge', 'shop_shelf', 'shop_shelf_s', 'shop_fridge', 'shop_stock', 'shop_counter_s', 'shop_trunk'],
    small: ['shop_shelf_s', 'shop_counter_s', 'shop_fridge', 'shop_trunk'],
    lamp: { type: 'in_lamp_hang', style: 'strip', c: 0xd4dae0, tris: 68 },
    lampSmall: { type: 'in_lamp_hang', style: 'shade', c: 0x2f6a4a, tris: 86 },
    carpet: true,
    curtain: false,
    overhead: { beams: false, garland: true, banner: true },
    wall: [
      { type: 'in_clock', w: 0.60, h: 0.84, cy: 2.04, tris: 100 },
      { type: 'in_wall_shelf', w: 1.16, h: 0.48, cy: 2.06, tris: 128 },
      { type: 'in_joke_poster', w: 0.88, h: 1.14, cy: 1.88, tris: 90 },
      { type: 'in_picture', w: 1.00, h: 0.84, cy: 1.84, tris: 50, opt: { theme: 'mirror' } },
      { type: 'in_lamp_wall', w: 0.40, h: 0.45, cy: 2.04, tris: 76 },
    ],
    signs: SIGNS.shop,
    plant: true,
  },
  classroom: {
    mustHave: [['cls_teacher', 'cls_teacher_s']],
    minSchoolDesks: 4,
    blackboardFirst: true,
    primary: ['cls_desks_2', 'cls_desks_2s', 'cls_desk_1', 'cls_desk_s', 'cls_books', 'cls_cart_coat', 'cls_pc', 'cls_filing'],
    small: ['cls_desk_s', 'cls_teacher_s', 'cls_desk_1', 'cls_filing'],
    lamp: { type: 'in_lamp_hang', style: 'strip', c: 0xd4dae0, tris: 68 },
    lampSmall: { type: 'in_lamp_hang', style: 'strip', c: 0xd4dae0, tris: 68 },
    carpet: false,
    curtain: false,
    overhead: { beams: false, garland: false, banner: true },
    wall: [
      { type: 'in_picture', w: 1.12, h: 0.88, cy: 1.86, tris: 54, opt: { theme: 'map' } },
      { type: 'in_clock', w: 0.60, h: 0.84, cy: 2.08, tris: 100 },
      { type: 'in_coat_hooks', w: 1.00, h: 0.72, cy: 1.96, tris: 146 },
      { type: 'in_joke_poster', w: 0.88, h: 1.14, cy: 1.88, tris: 90 },
      { type: 'in_picture', w: 1.06, h: 0.84, cy: 1.86, tris: 69, opt: { theme: 'landscape' } },
    ],
    signs: SIGNS.classroom,
    plant: true,
  },
  office: {
    mustHave: [['off_pc', 'off_pc_s'], ['off_filing_2', 'cls_filing']],
    primary: ['off_pc', 'off_map', 'off_filing_2', 'cls_books', 'off_armchair_coat', 'off_wait', 'off_pc_s', 'cls_teacher', 'cls_filing'],
    small: ['off_pc_s', 'cls_filing', 'off_filing_2', 'liv_armchair'],
    lamp: { type: 'in_lamp_hang', style: 'strip', c: 0xd4dae0, tris: 68 },
    lampSmall: { type: 'in_lamp_hang', style: 'shade', c: 0x3b5c78, tris: 86 },
    carpet: true,
    curtain: true,
    overhead: { beams: false, garland: false, banner: true },
    wall: [
      { type: 'in_picture', w: 1.12, h: 0.88, cy: 1.86, tris: 54, opt: { theme: 'map' } },
      { type: 'in_clock', w: 0.60, h: 0.84, cy: 2.06, tris: 100 },
      { type: 'in_coat_hooks', w: 1.00, h: 0.72, cy: 1.96, tris: 146 },
      { type: 'in_joke_poster', w: 0.88, h: 1.14, cy: 1.88, tris: 90 },
      { type: 'in_lamp_wall', w: 0.40, h: 0.45, cy: 2.04, tris: 76 },
    ],
    signs: SIGNS.office,
    plant: true,
  },
  workshop: {
    mustHave: [['wrk_bench', 'wrk_toolcab'], ['wrk_shelf', 'wrk_shelf_s']],
    primary: ['wrk_bench', 'wrk_tools_comp', 'wrk_shelf', 'wrk_barrels', 'wrk_bench', 'wrk_toolcab', 'wrk_shelf_s', 'brn_sacks', 'brn_trunks'],
    small: ['wrk_toolcab', 'wrk_shelf_s', 'brn_barrels', 'brn_trunks'],
    lamp: { type: 'in_lamp_hang', style: 'cage', c: 0x454c56, tris: 118 },
    lampSmall: { type: 'in_lamp_hang', style: 'cage', c: 0x454c56, tris: 118 },
    carpet: false,
    curtain: false,
    fillerSet: 'util',
    overhead: { beams: true, garland: false, banner: false },
    wall: [
      { type: 'in_clock', w: 0.60, h: 0.84, cy: 2.04, tris: 100 },
      { type: 'in_wall_shelf', w: 1.16, h: 0.48, cy: 2.06, tris: 128 },
      { type: 'in_joke_poster', w: 0.88, h: 1.14, cy: 1.88, tris: 90 },
      { type: 'in_coat_hooks', w: 1.00, h: 0.72, cy: 1.96, tris: 146 },
      { type: 'in_lamp_wall', w: 0.40, h: 0.45, cy: 2.04, tris: 76 },
    ],
    signs: SIGNS.workshop,
    plant: false,
  },
  garage: {
    mustHave: [['wrk_hoist', 'wrk_tyres'], ['wrk_bench', 'wrk_toolcab']],
    primary: ['wrk_hoist', 'wrk_bench', 'wrk_tyres', 'wrk_tools_comp', 'wrk_barrels', 'wrk_shelf', 'wrk_tyres', 'wrk_toolcab'],
    small: ['wrk_toolcab', 'wrk_tyres', 'wrk_hoist', 'brn_barrels'],
    lamp: { type: 'in_lamp_hang', style: 'strip', c: 0xd4dae0, tris: 68 },
    lampSmall: { type: 'in_lamp_hang', style: 'cage', c: 0x454c56, tris: 118 },
    carpet: false,
    curtain: false,
    fillerSet: 'util',
    overhead: { beams: true, garland: false, banner: true },
    wall: [
      { type: 'in_clock', w: 0.60, h: 0.84, cy: 2.04, tris: 100 },
      { type: 'in_joke_poster', w: 0.88, h: 1.14, cy: 1.88, tris: 90 },
      { type: 'in_lamp_wall', w: 0.40, h: 0.45, cy: 2.04, tris: 76 },
      { type: 'in_trophy', w: 0.90, h: 0.65, cy: 1.98, tris: 136, opt: { theme: 'antlers_scarf' } },
      { type: 'in_wall_shelf', w: 1.16, h: 0.48, cy: 2.06, tris: 128 },
    ],
    signs: SIGNS.garage,
    plant: false,
  },
  barn: {
    mustHave: [['brn_hay', 'brn_sacks'], ['brn_barrels', 'brn_trunks']],
    primary: ['brn_hay', 'brn_sacks', 'brn_barrels', 'brn_hay_sacks', 'brn_rack', 'brn_trunks', 'wrk_bench', 'brn_hay'],
    small: ['brn_trunks', 'brn_barrels', 'brn_sacks', 'brn_hay'],
    lamp: { type: 'in_lamp_hang', style: 'cage', c: 0x454c56, tris: 118 },
    lampSmall: { type: 'in_lantern', tris: 116 },
    carpet: false,
    curtain: false,
    fillerSet: 'util',
    overhead: { beams: true, garland: true, banner: false },
    wall: [
      { type: 'in_tack', w: 1.18, h: 1.04, cy: 1.66, tris: 130 },
      { type: 'in_trophy', w: 0.90, h: 0.65, cy: 1.98, tris: 112, opt: { theme: 'antlers' } },
      { type: 'in_lamp_wall', w: 0.40, h: 0.45, cy: 2.04, tris: 76 },
      { type: 'in_joke_poster', w: 0.88, h: 1.14, cy: 1.88, tris: 90 },
      { type: 'in_trophy', w: 0.75, h: 0.55, cy: 1.94, tris: 76, opt: { theme: 'fish' } },
    ],
    signs: SIGNS.barn,
    plant: false,
  },
  cellar: {
    mustHave: [['cel_wine', 'brn_barrels'], ['brn_rack', 'brn_barrels']],
    primary: ['cel_wine', 'brn_rack', 'cel_preserves', 'cel_wine_barrels', 'brn_barrels', 'brn_sacks', 'pub_booth', 'cel_wine'],
    small: ['brn_barrels', 'brn_trunks', 'cel_wine', 'brn_sacks'],
    lamp: { type: 'in_lantern', tris: 116 },
    lampSmall: { type: 'in_lantern', tris: 116 },
    carpet: false,
    curtain: false,
    fillerSet: 'util',
    overhead: { beams: true, garland: false, banner: false },
    wall: [
      { type: 'in_lamp_wall', w: 0.40, h: 0.45, cy: 2.00, tris: 76 },
      { type: 'in_wall_shelf', w: 1.16, h: 0.48, cy: 2.04, tris: 128 },
      { type: 'in_trophy', w: 0.90, h: 0.65, cy: 1.96, tris: 136, opt: { theme: 'antlers_scarf' } },
      { type: 'in_clock', w: 0.60, h: 0.84, cy: 2.02, tris: 100 },
      { type: 'in_joke_poster', w: 0.88, h: 1.14, cy: 1.88, tris: 90 },
    ],
    signs: SIGNS.cellar,
    plant: false,
  },
  attic: {
    mustHave: [['att_trunks_2', 'brn_trunks'], ['att_wardrobe', 'liv_bookcase']],
    primary: ['att_trunks_2', 'cel_preserves', 'att_wardrobe', 'liv_bookcase', 'liv_reading', 'brn_trunks', 'brn_sacks', 'liv_bed'],
    small: ['brn_trunks', 'liv_armchair', 'att_wardrobe', 'liv_bookcase'],
    lamp: { type: 'in_lantern', tris: 116 },
    lampSmall: { type: 'in_lantern', tris: 116 },
    carpet: true,
    curtain: false,
    overhead: { beams: true, garland: false, banner: false },
    wall: [
      { type: 'in_picture', w: 1.00, h: 0.84, cy: 1.84, tris: 50, opt: { theme: 'mirror' } },
      { type: 'in_clock', w: 0.60, h: 0.84, cy: 2.00, tris: 100 },
      { type: 'in_picture', w: 1.06, h: 0.84, cy: 1.84, tris: 69, opt: { theme: 'landscape' } },
      { type: 'in_trophy', w: 0.90, h: 0.65, cy: 1.98, tris: 136, opt: { theme: 'antlers_scarf' } },
      { type: 'in_joke_poster', w: 0.88, h: 1.14, cy: 1.88, tris: 90 },
    ],
    signs: SIGNS.attic,
    plant: false,
  },
  tent: {
    mustHave: [['tnt_bed', 'brn_trunks'], ['tnt_stove', 'brn_sacks']],
    primary: ['tnt_bed', 'tnt_stove', 'off_map', 'tnt_stove_trunk', 'brn_sacks', 'cab_hammock', 'brn_trunks', 'tnt_bed'],
    small: ['tnt_stove', 'brn_trunks', 'brn_sacks', 'tnt_bed'],
    lamp: { type: 'in_lantern', tris: 116 },
    lampSmall: { type: 'in_lantern', tris: 116 },
    carpet: true,
    curtain: false,
    fillerSet: 'util',
    overhead: { beams: false, garland: true, banner: false },
    wall: [
      { type: 'in_picture', w: 1.12, h: 0.88, cy: 1.82, tris: 54, opt: { theme: 'map' } },
      { type: 'in_lamp_wall', w: 0.40, h: 0.45, cy: 1.98, tris: 76 },
      { type: 'in_trophy', w: 0.90, h: 0.65, cy: 1.94, tris: 136, opt: { theme: 'antlers_scarf' } },
      { type: 'in_joke_poster', w: 0.88, h: 1.14, cy: 1.86, tris: 90 },
    ],
    signs: SIGNS.tent,
    plant: false,
  },
  cabin: {
    mustHave: [['cab_bunk', 'brn_trunks'], ['pub_stove', 'brn_barrels']],
    primary: ['cab_bunk', 'cab_hammock', 'off_map', 'pub_stove', 'brn_trunks', 'brn_barrels', 'kit_dining', 'tnt_bed'],
    small: ['pub_stove', 'brn_trunks', 'brn_barrels', 'cab_bunk'],
    lamp: { type: 'in_lantern', tris: 116 },
    lampSmall: { type: 'in_lamp_hang', style: 'shade', c: 0x2f5a6a, tris: 86 },
    carpet: true,
    curtain: true,
    overhead: { beams: true, garland: true, banner: false },
    wall: [
      { type: 'in_ship_wheel', w: 1.16, h: 1.16, cy: 1.86, tris: 200 },
      { type: 'in_porthole', w: 0.80, h: 0.80, cy: 1.94, tris: 144 },
      { type: 'in_trophy', w: 0.75, h: 0.55, cy: 1.94, tris: 76, opt: { theme: 'fish' } },
      { type: 'in_clock', w: 0.60, h: 0.84, cy: 2.02, tris: 100 },
      { type: 'in_lamp_wall', w: 0.40, h: 0.45, cy: 2.02, tris: 76 },
    ],
    signs: SIGNS.cabin,
    plant: true,
  },
  pool: {
    mustHave: [['pool_lockers', 'pool_lockers_s'], ['pool_bench', 'pool_bench_s']],
    primary: ['pool_lockers', 'pool_bench', 'wsh_sinks', 'pool_lockers_s', 'pool_bench_s', 'pool_bench', 'pool_lockers'],
    small: ['pool_lockers_s', 'pool_bench_s', 'wsh_sinks_s'],
    lamp: { type: 'in_lamp_hang', style: 'strip', c: 0xd4dae0, tris: 68 },
    lampSmall: { type: 'in_lamp_hang', style: 'strip', c: 0xd4dae0, tris: 68 },
    carpet: false,
    curtain: false,
    fillerSet: 'wet',
    overhead: { beams: false, garland: false, banner: true },
    wall: [
      { type: 'in_lifebuoy', w: 0.88, h: 0.88, cy: 1.94, tris: 128 },
      { type: 'in_towel_rack', w: 0.90, h: 0.54, cy: 1.84, tris: 118 },
      { type: 'in_clock', w: 0.60, h: 0.84, cy: 2.06, tris: 100 },
      { type: 'in_picture', w: 1.00, h: 0.82, cy: 1.86, tris: 50, opt: { theme: 'mirror' } },
      { type: 'in_lifebuoy', w: 0.88, h: 0.88, cy: 1.94, tris: 128 },
    ],
    signs: SIGNS.pool,
    plant: false,
  },
  greenhouse: {
    mustHave: [['grn_table', 'grn_table_s'], ['grn_table', 'grn_table_s']],
    primary: ['grn_table', 'grn_table_s', 'brn_sacks', 'grn_table', 'kit_preserves', 'grn_table_s', 'grn_table'],
    small: ['grn_table_s', 'brn_sacks', 'wrk_toolcab'],
    lamp: { type: 'in_lamp_hang', style: 'shade', c: 0x3b6e52, tris: 86 },
    lampSmall: { type: 'in_lamp_hang', style: 'shade', c: 0x3b6e52, tris: 86 },
    carpet: false,
    curtain: false,
    overhead: { beams: true, garland: true, banner: false },
    wall: [
      { type: 'in_wall_shelf', w: 1.16, h: 0.48, cy: 2.06, tris: 128 },
      { type: 'in_picture', w: 1.06, h: 0.84, cy: 1.86, tris: 69, opt: { theme: 'landscape' } },
      { type: 'in_clock', w: 0.60, h: 0.84, cy: 2.04, tris: 100 },
      { type: 'in_lamp_wall', w: 0.40, h: 0.45, cy: 2.04, tris: 76 },
      { type: 'in_joke_poster', w: 0.88, h: 1.14, cy: 1.88, tris: 90 },
    ],
    signs: SIGNS.greenhouse,
    plant: true,
  },
  washroom: {
    mustHave: [['wsh_sinks', 'wsh_sinks_s'], ['pool_bench', 'pool_bench_s']],
    primary: ['wsh_sinks', 'pool_lockers', 'pool_bench', 'wsh_sinks_s', 'pool_lockers_s', 'pool_bench_s', 'wsh_sinks'],
    small: ['wsh_sinks_s', 'pool_bench_s', 'pool_lockers_s'],
    lamp: { type: 'in_lamp_hang', style: 'strip', c: 0xd4dae0, tris: 68 },
    lampSmall: { type: 'in_lamp_hang', style: 'strip', c: 0xd4dae0, tris: 68 },
    carpet: false,
    curtain: false,
    fillerSet: 'wet',
    overhead: { beams: false, garland: false, banner: false },
    wall: [
      { type: 'in_towel_rack', w: 0.90, h: 0.54, cy: 1.84, tris: 118 },
      { type: 'in_picture', w: 1.00, h: 0.82, cy: 1.86, tris: 50, opt: { theme: 'mirror' } },
      { type: 'in_towel_rack', w: 0.90, h: 0.54, cy: 1.84, tris: 118 },
      { type: 'in_clock', w: 0.60, h: 0.84, cy: 2.06, tris: 100 },
      { type: 'in_lamp_wall', w: 0.40, h: 0.45, cy: 2.04, tris: 76 },
    ],
    signs: SIGNS.washroom,
    plant: false,
  },
  gallery: {
    mustHave: [['gal_bench', 'gal_bench_s']],
    primary: ['gal_bench', 'gal_bench_s', 'gal_bench', 'cls_books', 'gal_bench_s', 'off_wait'],
    small: ['gal_bench_s', 'liv_armchair', 'cls_books'],
    lamp: { type: 'in_lamp_hang', style: 'chandelier', c: 0x3b4048, tris: 199 },
    lampSmall: { type: 'in_lamp_hang', style: 'shade', c: 0x3b4048, tris: 86 },
    carpet: true,
    curtain: false,
    fillerSet: 'gallery',
    overhead: { beams: false, garland: false, banner: true },
    wall: [
      { type: 'in_picture', w: 1.08, h: 0.84, cy: 1.84, tris: 78, opt: { theme: 'abstract' } },
      { type: 'in_picture', w: 1.08, h: 0.84, cy: 1.84, tris: 82, opt: { theme: 'portrait' } },
      { type: 'in_picture', w: 1.08, h: 0.84, cy: 1.84, tris: 69, opt: { theme: 'landscape' } },
      { type: 'in_picture', w: 1.08, h: 0.84, cy: 1.84, tris: 90, opt: { theme: 'duck' } },
      { type: 'in_picture', w: 1.08, h: 0.84, cy: 1.84, tris: 78, opt: { theme: 'abstract' } },
      { type: 'in_lamp_wall', w: 0.40, h: 0.45, cy: 2.04, tris: 76 },
    ],
    signs: SIGNS.gallery,
    plant: true,
  },
  furniture: {
    mustHave: [['liv_sofa', 'liv_armchair'], ['liv_bed', 'att_wardrobe', 'gal_bench_s']],
    primary: ['liv_sofa', 'liv_bed', 'att_wardrobe', 'liv_armchair', 'kit_dining', 'liv_bookcase', 'liv_reading', 'gal_bench_s'],
    small: ['liv_armchair', 'gal_bench_s', 'liv_tv', 'att_wardrobe'],
    lamp: { type: 'in_lamp_hang', style: 'shade', c: 0xb8763e, tris: 86 },
    lampSmall: { type: 'in_lamp_hang', style: 'shade', c: 0xb8763e, tris: 86 },
    carpet: true,
    curtain: true,
    overhead: { beams: true, garland: false, banner: true },
    wall: [
      { type: 'in_picture', w: 1.00, h: 0.84, cy: 1.84, tris: 50, opt: { theme: 'mirror' } },
      { type: 'in_clock', w: 0.60, h: 0.84, cy: 2.04, tris: 100 },
      { type: 'in_picture', w: 1.06, h: 0.84, cy: 1.84, tris: 69, opt: { theme: 'landscape' } },
      { type: 'in_wall_shelf', w: 1.16, h: 0.48, cy: 2.06, tris: 128 },
      { type: 'in_coat_hooks', w: 1.00, h: 0.72, cy: 1.96, tris: 146 },
    ],
    signs: SIGNS.furniture,
    plant: true,
  },
  bakery: {
    mustHave: [['bak_oven', 'bak_oven_s'], ['bak_counter', 'bak_counter_s']],
    primary: ['bak_oven', 'bak_counter', 'bak_shelf', 'bak_oven_s', 'bak_counter_s', 'brn_sacks', 'bak_shelf_s', 'kit_cupboard'],
    small: ['bak_oven_s', 'bak_counter_s', 'bak_shelf_s', 'brn_sacks'],
    lamp: { type: 'in_lamp_hang', style: 'shade', c: 0xd8a856, tris: 86 },
    lampSmall: { type: 'in_lamp_hang', style: 'shade', c: 0xd8a856, tris: 86 },
    carpet: true,
    curtain: true,
    overhead: { beams: true, garland: true, banner: false },
    wall: [
      { type: 'in_clock', w: 0.60, h: 0.84, cy: 2.02, tris: 100 },
      { type: 'in_wall_shelf', w: 1.16, h: 0.48, cy: 2.06, tris: 128 },
      { type: 'in_picture', w: 1.06, h: 0.84, cy: 1.84, tris: 90, opt: { theme: 'duck' } },
      { type: 'in_joke_poster', w: 0.88, h: 1.14, cy: 1.88, tris: 90 },
      { type: 'in_lamp_wall', w: 0.40, h: 0.45, cy: 2.04, tris: 76 },
    ],
    signs: SIGNS.bakery,
    plant: true,
  },
  toys: {
    mustHave: [['toy_shelf', 'toy_shelf_s'], ['shop_counter', 'shop_counter_s']],
    primary: ['toy_shelf', 'shop_counter', 'toy_shelf_s', 'toy_shelf', 'shop_counter_s', 'shop_trunk', 'toy_shelf_s'],
    small: ['toy_shelf_s', 'shop_counter_s', 'shop_trunk'],
    lamp: { type: 'in_lamp_hang', style: 'shade', c: 0xd84836, tris: 86 },
    lampSmall: { type: 'in_lamp_hang', style: 'shade', c: 0x2f6aa8, tris: 86 },
    carpet: true,
    curtain: false,
    overhead: { beams: false, garland: true, banner: true },
    wall: [
      { type: 'in_wall_shelf', w: 1.16, h: 0.48, cy: 2.06, tris: 128 },
      { type: 'in_picture', w: 1.06, h: 0.84, cy: 1.84, tris: 90, opt: { theme: 'duck' } },
      { type: 'in_clock', w: 0.60, h: 0.84, cy: 2.04, tris: 100 },
      { type: 'in_joke_poster', w: 0.88, h: 1.14, cy: 1.88, tris: 90 },
      { type: 'in_picture', w: 1.06, h: 0.84, cy: 1.84, tris: 78, opt: { theme: 'abstract' } },
    ],
    signs: SIGNS.toys,
    plant: true,
  },
};

/** Maps legacy town.js inside kinds ('shop','flat','store','pub','hall') or explicit kinds using sign, material and map cues. */
export function pickInteriorKind(inside, { sign = '', mat = '', mapId = '', x0 = 0, z0 = 0, x1 = 0, z1 = 0 } = {}) {
  const legacy = inside === 'shop' || inside === 'flat' || inside === 'store' || inside === 'pub' || inside === 'hall';
  if (!legacy && INTERIORS[inside]) return inside;
  const s = (sign || '').toUpperCase();
  if (s) {
    if (/ZÁKLADNÍ ŠKOL|^ŠKOLA$|TŘÍD|GYMNÁZ/.test(s)) return 'classroom';
    if (/PLAVECK/.test(s)) return 'pool';
    if (/ORANŽER|SKLENÍK/.test(s)) return 'greenhouse';
    if (/UMÝVÁRN|SAUNA|BAHENNÍ LÁZN|ČISTÍRN|SALON DRÁPEK|SPRCH/.test(s)) return 'washroom';
    if (/GALER|MUZEUM|FOTO ŠTĚN|VÝSTAVA|PALÁC/.test(s)) return 'gallery';
    if (/NÁBYTEK/.test(s)) return 'furniture';
    if (/PEKÁRN|CUKRÁRN|KAVÁRN/.test(s)) return 'bakery';
    if (/HRAČK|STŘELNIC/.test(s)) return 'toys';
    if (/VINNÝ SKLEP|SKLEP|LIS NA VÍNO|LISOVNA|MOŠTÁRN|SKLAD SUD|LEDÁRN|UDÍRN|VINAŘ|DYNAMIT/.test(s)) return 'cellar';
    if (/DEPO|AUTODÍL|GARÁŽ|SERVIS|\bLIS\b|STROJ|KOTELN|REMÍZ/.test(s)) return 'garage';
    if (/LODĚNIC|LODIČK|PŮJČOVNA LOD|PŮJČOVNA PÁD|VORAŘ|CHATRČ|PAŠERÁK|HÁJOVN|UBYTOVN|KASÁRN|PENZION|BIVAK|U MOKRÉ VYDR|KEMR JACHT|PEVNOST|U UHLÍŘE|MOLO|PŘÍSTAV/.test(s)) return 'cabin';
    if (/BUNKR|BATERIE|ŠAMAN/.test(s)) return 'tent';
    if (/HRAD HRŮZ|BABA KVAG/.test(s)) return 'attic';
    if (/POŠT|NÁDRAŽ|STANIC|RECEPCE|ÚŘAD|KANCELÁŘ|ÚSTAV|REGISTRAC|MÝTNIC|HORSKÁ SLUŽB|ARCHEOLOG|ZTRÁTY A NÁLEZ|CÁCHOVN|VELITELSTV/.test(s)) return 'office';
    if (/STODOL|SENÍK|STÁJ|FARMA|CHOV|OVČÍN|KLÁDOV|^SKLAD$/.test(s)) return 'barn';
    if (/STATEK/.test(s) && inside !== 'flat') return 'barn';
    if (/KUCHYŇ|JÍDELN|BUFET|BISTR|ČAJOVN/.test(s)) return 'kitchen';
    if (/HOSPOD|PIVOV|PIVNIC|VINÁRN|\bBAR\b|KRČM|ŠENK|HOSTIN|ČEP|RESTAURAC|KLUBOVN|BOUDA POD|U ZLATÉ|U OPIL|U PROMRZL|GRIL|RYBÁRN|HOTEL/.test(s)) return 'pub';
    if (/ÚTULEK/.test(s)) return 'living';
    if (/OBCHOD|KVÁKO|KAUF|SAMOOBSLUH|SMÍŠEN|MASNA|LÉKÁRN|DROGER|POTRAVIN|ŘEZN|ZELENIN|KVĚTIN|TRAFIK|PAPÍR|KNIHKUP|KNÍŽK|KNOFLÍK|KLOBOUČ|KRÁM|PRODEJ|RYBÁŘ|SUVENÝR|BENZÍN|TRŽNIC|ŠKOLA SURFU|MINIGOLF|KOMPAS|LODNÍ|SÝR|GRANUL|VODÍTK|OPTIK|UZENÉ RYB|PŮJČOVNA BRUSL/.test(s)) return 'shop';
    if (/DÍLN|KOVÁRN|ZÁMEČN|KOŠÍKÁŘ|KONZERVÁRN|ŠEVČÍK|OPRAV/.test(s)) return 'workshop';
  }
  const r = makeRng(hashSeed(x0, z0, x1, z1, 0, `${inside}:${mapId}`))();
  if (inside === 'pub') return 'pub';
  if (inside === 'shop') return 'shop';
  if (inside === 'flat') {
    if (mapId === 'jungle') return r < 0.45 ? 'tent' : r < 0.78 ? 'cabin' : 'living';
    if (mapId === 'mountains' || mat === 'logs') return r < 0.50 ? 'cabin' : r < 0.78 ? 'living' : 'kitchen';
    if (mapId === 'bay' && mat === 'wood') return r < 0.50 ? 'cabin' : r < 0.78 ? 'living' : 'kitchen';
    return r < 0.52 ? 'living' : r < 0.84 ? 'kitchen' : 'attic';
  }
  if (inside === 'store') {
    if (mat === 'stone' || mat === 'concrete') return 'cellar';
    if (mat === 'metal') return 'garage';
    if (mat === 'logs') return mapId === 'jungle' ? 'tent' : 'barn';
    if (mapId === 'bay' && mat === 'wood') return r < 0.55 ? 'cabin' : 'workshop';
    return r < 0.36 ? 'attic' : r < 0.68 ? 'workshop' : 'barn';
  }
  if (inside === 'hall') {
    if (mat === 'metal') return 'garage';
    if (mat === 'stone') return 'cellar';
    if (mat === 'logs' || mat === 'wood') return 'barn';
    return 'workshop';
  }
  return 'living';
}

/**
 * Furnishes a rectangular interior room (inner bounds [x0..x1] x [z0..z1], floor y, ceiling y + h).
 * Uses its own position-seeded PRNG (never k.rand).
 */
export function furnishRoom(k, {
  x0, z0, x1, z1, y = 0, h = 3.2, kind = 'living',
  doors = [], windows = [], seed, open = '', stairs = [], avoid = [], existingCols = null,
} = {}) {
  const W = x1 - x0, D = z1 - z0;
  if (!(W >= 4.2 && D >= 4.2 && h >= 2.2)) return;
  const spec = INTERIORS[kind] ?? INTERIORS.living;
  const rng = makeRng(seed ?? hashSeed(x0, z0, x1, z1, y, kind));
  const area = W * D;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;

  // Per-room visual palette & funny detail choice so neighbouring houses of the same kind look distinct
  const pal = {
    wood: pick(WOODS, rng),
    fab: pick(FABRICS, rng),
    carpet: pick(CARPETS, rng),
    curtain: pick(FABRICS, rng),
    banner: pick(CARPETS, rng),
  };
  const funnyKind = Math.floor(rng() * 3); // 0 = sleeping cat, 1 = duck portrait, 2 = antlers with scarf

  const doorList = [];
  for (let i = 0; i < doors.length; i++) {
    const d = normalizeOpening(doors[i], x0, z0, x1, z1, 1.7);
    if (d) doorList.push(d);
  }
  const winList = [];
  for (let i = 0; i < windows.length; i++) {
    const w = normalizeOpening(windows[i], x0, z0, x1, z1, 1.4);
    if (w) winList.push(w);
  }
  const stairBoxes = [];
  for (let i = 0; i < stairs.length; i++) {
    const st = normalizeStair(stairs[i]);
    if (st) stairBoxes.push(st);
  }
  const avoidPts = [];
  for (let i = 0; i < avoid.length; i++) {
    const p = avoid[i];
    const px = Array.isArray(p) ? p[0] : p.x;
    const pz = Array.isArray(p) ? p[1] : p.z;
    if (Number.isFinite(px) && Number.isFinite(pz)) avoidPts.push({ x: px, z: pz, r: Array.isArray(p) ? 1.25 : (p.r ?? 1.25) });
  }
  const preCols = existingCols ?? existingRoomColliders(k.colliders, x0, z0, x1, z1, y, h);

  // Protected straight lanes: every door -> room center, and every door -> every other door
  const lanes = [];
  for (let i = 0; i < doorList.length; i++) {
    lanes.push([doorList[i].x, doorList[i].z, cx, cz]);
    for (let j = i + 1; j < doorList.length; j++) {
      lanes.push([doorList[i].x, doorList[i].z, doorList[j].x, doorList[j].z]);
    }
  }

  // Budgets scaled by room area: <= 6 / 9 / 12 colliders, <= 2500 small / <= 5000 large tris
  const colLimit = area <= 65 ? 6 : area <= 190 ? 9 : 12;
  const triBudget = area <= 90 ? 2320 : area <= 220 ? 3600 : 4720;
  let colCount = 0, triUsed = 0;

  // --- 0. Interior floor overlay (planks/tiles/concrete/stone/barn; ~1 m grid when ground rises > 5 mm above floor) ---
  const fy = Math.round(y * 100) / 100;
  let maxOver = 0;
  if (typeof k.h === 'function') {
    const gnx = Math.max(2, Math.ceil(W)), gnz = Math.max(2, Math.ceil(D));
    for (let ix = 0; ix <= gnx; ix++) {
      const sx = x0 + (W * ix) / gnx;
      for (let iz = 0; iz <= gnz; iz++) {
        const over = k.h(sx, z0 + (D * iz) / gnz) - fy;
        if (over > maxOver) maxOver = over;
      }
    }
  }
  const floorGrid = maxOver > 0.005;
  const floorDy = floorGrid ? 0.028 : 0.024;
  const fl = floorOf(kind);
  const floorOpt = { w: W, d: D, style: fl.style, c: fl.c, dy: floorDy };
  if (floorGrid) floorOpt.grid = true;
  k.prop('in_floor', cx, y, cz, 0, floorOpt);
  triUsed += (floorGrid ? Math.ceil(W) * Math.ceil(D) * 2 : 2) + (fl.style === 'barn' ? 16 : 0);

  const placedCols = []; // [ax, az, bx, bz]
  const tallOnWall = { n: [], e: [], s: [], w: [] };  // [lo, hi] where furniture h > 1.32
  const furnOnWall = { n: [], e: [], s: [], w: [] };  // [lo, hi] for ALL placed wall furniture
  const decorOnWall = { n: [], e: [], s: [], w: [] }; // [lo, hi] occupied by wall decor & signs

  const wallBounds = (side) => (side === 'n' || side === 's' ? [x0, x1] : [z0, z1]);

  /** Computes the world AABB [ax, az, bx, bz] and center [px, pz] of a wall-against box. */
  function wallBox(side, pos, gw, gd) {
    const off = WALL_GAP + gd / 2;
    if (side === 'n') return { box: [pos - gw / 2, z0 + WALL_GAP, pos + gw / 2, z0 + WALL_GAP + gd], cx: pos, cz: z0 + off };
    if (side === 's') return { box: [pos - gw / 2, z1 - WALL_GAP - gd, pos + gw / 2, z1 - WALL_GAP], cx: pos, cz: z1 - off };
    if (side === 'w') return { box: [x0 + WALL_GAP, pos - gw / 2, x0 + WALL_GAP + gd, pos + gw / 2], cx: x0 + off, cz: pos };
    return { box: [x1 - WALL_GAP - gd, pos - gw / 2, x1 - WALL_GAP, pos + gw / 2], cx: x1 - off, cz: pos };
  }

  /** Hard-limit validator for any wall furniture collider. */
  function canPlaceBox(ax, az, bx, bz) {
    if (ax < x0 + WALL_GAP - 1e-4 || bx > x1 - WALL_GAP + 1e-4 || az < z0 + WALL_GAP - 1e-4 || bz > z1 - WALL_GAP + 1e-4) return false;
    // Never cover an odd-metre bot grid cell middle
    if (hasOdd(ax, bx) && hasOdd(az, bz)) return false;
    // Never overlap existing interior furniture colliders (leave 0.16 m elbow room)
    for (let i = 0; i < placedCols.length; i++) {
      const c = placedCols[i];
      if (ax < c[2] + 0.16 && bx > c[0] - 0.16 && az < c[3] + 0.16 && bz > c[1] - 0.16) return false;
    }
    // Never overlap pre-existing room obstacles (things maps put inside after shell())
    for (let i = 0; i < preCols.length; i++) {
      const c = preCols[i];
      if (ax < c[2] + 0.18 && bx > c[0] - 0.18 && az < c[3] + 0.18 && bz > c[1] - 0.18) return false;
    }
    // >= 1.4 m from every door opening segment
    for (let i = 0; i < doorList.length; i++) {
      const s = doorList[i].seg;
      if (distBoxSeg(ax, az, bx, bz, s[0], s[1], s[2], s[3]) < DOOR_CLEAR) return false;
    }
    // >= 1.4 m from every window opening center (and >= 0.72 m from window opening segment)
    for (let i = 0; i < winList.length; i++) {
      const w = winList[i];
      if (distBoxPoint(ax, az, bx, bz, w.x, w.z) < WIN_CLEAR) return false;
      if (distBoxSeg(ax, az, bx, bz, w.seg[0], w.seg[1], w.seg[2], w.seg[3]) < 0.72) return false;
    }
    // >= 1.4 m from every stair
    for (let i = 0; i < stairBoxes.length; i++) {
      const s = stairBoxes[i];
      if (distBoxSeg(ax, az, bx, bz, s[0], s[1], s[2], s[3]) < DOOR_CLEAR) return false;
    }
    // Never intrude into any straight 1.76 m door lane
    for (let i = 0; i < lanes.length; i++) {
      const l = lanes[i];
      if (segHitsBox(l[0], l[1], l[2], l[3], ax - LANE_HALF, az - LANE_HALF, bx + LANE_HALF, bz + LANE_HALF)) return false;
    }
    // Never crowd spawn / keep / gadget points
    for (let i = 0; i < avoidPts.length; i++) {
      const p = avoidPts[i];
      if (distBoxPoint(ax, az, bx, bz, p.x, p.z) < p.r) return false;
    }
    return true;
  }

  const furnTriCap = triBudget * 0.64;

  /** Tries placing furniture group g on wall `side` inside span [s0, s1]. */
  function tryPlaceGroup(side, s0, s1, g, allowOver = false) {
    if (colCount >= colLimit) return false;
    if (!allowOver && triUsed + g.tris > furnTriCap) return false;
    if (allowOver && triUsed + g.tris > triBudget * 0.76) return false;
    if (s1 - s0 < g.w) return false;
    const mid = (s0 + s1) / 2;
    const minP = s0 + g.w / 2, maxP = s1 - g.w / 2;
    const q = WALL_Q[side], ry = q * PI / 2;
    const ch = Math.min(g.h, h - 0.22);
    for (let ci = 0; ci < 5; ci++) {
      const pos = ci === 0 ? mid : ci === 1 ? minP : ci === 2 ? maxP : ci === 3 ? (mid + minP) / 2 : (mid + maxP) / 2;
      if (pos < minP - 1e-4 || pos > maxP + 1e-4) continue;
      const { box, cx: gx, cz: gz } = wallBox(side, pos, g.w, g.d);
      if (!canPlaceBox(box[0], box[1], box[2], box[3])) continue;
      k.solid(box[0], y, box[1], box[2], y + ch, box[3], g.tag);
      const put = (type, lx = 0, lz = 0, opt) => {
        const [px, pz] = turn(gx, gz, q, lx, lz);
        k.prop(type, px, y, pz, ry, opt);
      };
      g.build(put, rng, pal);
      placedCols.push(box);
      furnOnWall[side].push([pos - g.w / 2 - 0.08, pos + g.w / 2 + 0.08]);
      if (ch > 1.32) tallOnWall[side].push([pos - g.w / 2 - 0.14, pos + g.w / 2 + 0.14]);
      colCount++;
      triUsed += g.tris;
      return true;
    }
    return false;
  }

  // --- 1. Partition solid walls into usable zones (tight corner bounds + split piers > 4.4 m) ---
  const wallOrder = ['n', 'e', 's', 'w'];
  const rot = Math.floor(rng() * 4);
  const perWallZones = [[], [], [], []];
  for (let wi = 0; wi < 4; wi++) {
    const side = wallOrder[(wi + rot) & 3];
    if (open.includes(side)) continue;
    const [a, b] = wallBounds(side);
    const holes = [];
    for (let i = 0; i < doorList.length; i++) if (doorList[i].side === side) holes.push([doorList[i].p - doorList[i].hw - DOOR_CLEAR, doorList[i].p + doorList[i].hw + DOOR_CLEAR]);
    for (let i = 0; i < winList.length; i++) if (winList[i].side === side) holes.push([winList[i].p - WIN_CLEAR, winList[i].p + WIN_CLEAR]);
    const piers = subtractIntervals(a + 0.04, b - 0.04, holes, 0.72);
    for (let pi = 0; pi < piers.length; pi++) {
      const p0 = piers[pi][0], p1 = piers[pi][1], len = p1 - p0;
      if (len > 4.4) {
        const nZones = Math.max(2, Math.round(len / 3.2));
        const step = len / nZones;
        for (let z = 0; z < nZones; z++) perWallZones[wi].push({ side, s0: p0 + z * step + 0.04, s1: p0 + (z + 1) * step - 0.04, used: false });
      } else {
        perWallZones[wi].push({ side, s0: p0, s1: p1, used: false });
      }
    }
  }
  const zones = [];
  const maxZ = Math.max(perWallZones[0].length, perWallZones[1].length, perWallZones[2].length, perWallZones[3].length);
  for (let i = 0; i < maxZ; i++) for (let wi = 0; wi < 4; wi++) if (perWallZones[wi][i]) zones.push(perWallZones[wi][i]);

  /** Places the first fitting group from fallback chain `keys` into the best available zone. */
  function placeMust(keys, allowOver = false) {
    for (let ki = 0; ki < keys.length; ki++) {
      const g = GROUPS[keys[ki]];
      // Prefer unused zones first, then try remaining space in already-used wide zones
      for (let pass = 0; pass < 2; pass++) {
        for (let zi = 0; zi < zones.length; zi++) {
          const z = zones[zi];
          if (pass === 0 && z.used) continue;
          if (pass === 1 && !z.used) continue;
          if (tryPlaceGroup(z.side, z.s0, z.s1, g, allowOver)) {
            z.used = true;
            return g;
          }
        }
      }
    }
    return null;
  }

  // Mandatory iconic furniture first (e.g. teacher desk + >=4 school desks in classrooms, PC desk in offices, oven+counter in bakeries)
  if (spec.mustHave) {
    for (let i = 0; i < spec.mustHave.length && colCount < colLimit; i++) {
      placeMust(spec.mustHave[i], true);
    }
  }
  if (spec.minSchoolDesks) {
    let desksPlaced = 0;
    const deskChain = ['cls_desks_2', 'cls_desks_2s', 'cls_desk_1', 'cls_desk_s'];
    while (desksPlaced < spec.minSchoolDesks && colCount < colLimit) {
      const g = placeMust(deskChain, true);
      if (!g) break;
      desksPlaced += g.desks ?? 1;
    }
  }

  // Round-robin fill of remaining unused zones, then second pass on wide zones until colLimit
  const primaryList = shuffleTail(spec.primary, 1, rng);
  const smallList = shuffleTail(spec.small, 0, rng);
  let planIdx = 0;
  for (let pass = 0; pass < 2 && colCount < colLimit; pass++) {
    for (let zi = 0; zi < zones.length && colCount < colLimit; zi++) {
      const z = zones[zi];
      if (pass === 0 && z.used) continue;
      if (pass === 1 && (z.s1 - z.s0) < 2.2) continue;
      let placed = false;
      for (let tries = 0; tries < primaryList.length; tries++) {
        const key = primaryList[(planIdx + tries) % primaryList.length];
        if (tryPlaceGroup(z.side, z.s0, z.s1, GROUPS[key])) {
          planIdx = (planIdx + tries + 1) % primaryList.length;
          z.used = true;
          placed = true;
          break;
        }
      }
      if (!placed) {
        for (let si = 0; si < smallList.length; si++) {
          if (tryPlaceGroup(z.side, z.s0, z.s1, GROUPS[smallList[si]])) {
            z.used = true;
            break;
          }
        }
      }
    }
  }

  // --- 2. Ceiling lamps / lanterns (visible from below, clear of players and hall racks) ---
  const lampSpec = area > 70 ? spec.lamp : spec.lampSmall;
  const nx = W >= 14 ? 2 : 1;
  const nz = D >= 14 ? 2 : 1;
  const drop = Math.min(h >= 4.2 ? 0.72 : 0.52, Math.max(0.22, h - 2.65));
  for (let ix = 0; ix < nx; ix++) {
    for (let iz = 0; iz < nz; iz++) {
      if (triUsed + lampSpec.tris > triBudget) break;
      const lx = x0 + W * (ix + 0.5) / nx;
      const lz = z0 + D * (iz + 0.5) / nz;
      if (lampSpec.type === 'in_lantern') {
        k.prop('in_lantern', lx, y + h, lz, 0, { drop: Math.min(drop, 0.44) });
      } else {
        const lampOpt = { style: lampSpec.style, drop, c: lampSpec.c };
        if (lampSpec.style === 'strip') lampOpt.w = Math.min(1.4, Math.min(W, D) * 0.28);
        k.prop('in_lamp_hang', lx, y + h, lz, W < D ? PI / 2 : 0, lampOpt);
      }
      triUsed += lampSpec.tris;
    }
  }

  // --- 3. Large-room overhead & middle fill (> 12 m: ceiling beams, banners, garlands, extra rugs; zero middle colliders) ---
  const isLarge = Math.max(W, D) > 12;
  const longX = W >= D;
  const shortSpan = Math.min(W, D);
  const longSpan = Math.max(W, D);

  if (isLarge && h >= 3.2 && spec.overhead?.beams) {
    const beamCount = longSpan >= 28 ? 3 : 2;
    const bw = Math.min(18, shortSpan - 0.20);
    for (let i = 0; i < beamCount; i++) {
      if (triUsed + 96 > triBudget) break;
      const frac = (i + 1) / (beamCount + 1);
      const bx = longX ? x0 + W * frac : cx;
      const bz = longX ? cz : z0 + D * frac;
      k.prop('in_beam', bx, y + h, bz, longX ? PI / 2 : 0, { w: bw, wood: pal.wood });
      triUsed += 96;
    }
  }

  if (isLarge && h >= 3.8 && spec.overhead?.banner) {
    const bannerCount = longSpan >= 26 ? 3 : 2;
    for (let i = 0; i < bannerCount; i++) {
      if (triUsed + 81 > triBudget) break;
      const frac = (i + 1) / (bannerCount + 1);
      const bx = longX ? x0 + W * frac : cx;
      const bz = longX ? cz : z0 + D * frac;
      k.prop('in_banner_in', bx, y + h, bz, longX ? PI / 2 : 0, { c: pal.banner[0], c2: pal.banner[1] });
      triUsed += 81;
    }
  }

  if (isLarge && h >= 3.1 && spec.overhead?.garland) {
    const gCount = longSpan >= 24 ? 2 : 1;
    const gw = Math.min(7.4, shortSpan - 1.4);
    if (gw >= 3.0) {
      for (let i = 0; i < gCount; i++) {
        if (triUsed + 138 > triBudget) break;
        const frac = (i + 1) / (gCount + 1);
        const gx = longX ? x0 + W * frac : cx;
        const gz = longX ? cz : z0 + D * frac;
        k.prop('in_garland_in', gx, y + h, gz, longX ? PI / 2 : 0, { w: gw, sag: Math.min(0.38, Math.max(0.18, h - 2.8)) });
        triUsed += 138;
      }
    }
  }

  // --- 4. Flat floor carpets (no collider, strictly above in_floor & highest ground under carpet) ---
  const wantsCarpet = spec.carpet || isLarge;
  if (wantsCarpet && W >= 4.8 && D >= 4.8 && triUsed + 72 <= triBudget) {
    const rw = Math.min(3.8, Math.max(1.8, (W - 2.0) * 0.50));
    const rd = Math.min(2.6, Math.max(1.4, (D - 2.0) * 0.50));
    const nRugs = longSpan >= 26 ? 3 : longSpan > 12 ? 2 : 1;
    for (let i = 0; i < nRugs; i++) {
      if (triUsed + 72 > triBudget) break;
      const frac = (i + 1) / (nRugs + 1);
      const rx = nRugs === 1 ? cx : longX ? x0 + W * frac : cx;
      const rz = nRugs === 1 ? cz : longX ? cz : z0 + D * frac;
      let blocked = false;
      for (let j = 0; j < preCols.length; j++) {
        const c = preCols[j];
        if (rx > c[0] - 0.4 && rx < c[2] + 0.4 && rz > c[1] - 0.4 && rz < c[3] + 0.4) { blocked = true; break; }
      }
      if (blocked) continue;
      let rugBase = fy;
      if (floorGrid && typeof k.h === 'function') {
        const sx0 = Math.max(x0, rx - rw / 2 - 0.5), sx1 = Math.min(x1, rx + rw / 2 + 0.5);
        const sz0 = Math.max(z0, rz - rd / 2 - 0.5), sz1 = Math.min(z1, rz + rd / 2 + 0.5);
        const cnx = Math.max(2, Math.ceil((sx1 - sx0) * 2)), cnz = Math.max(2, Math.ceil((sz1 - sz0) * 2));
        for (let ix = 0; ix <= cnx; ix++) {
          const sx = sx0 + ((sx1 - sx0) * ix) / cnx;
          for (let iz = 0; iz <= cnz; iz++) {
            const gh = k.h(sx, sz0 + ((sz1 - sz0) * iz) / cnz);
            if (gh > rugBase) rugBase = gh;
          }
        }
      }
      k.prop('in_carpet', rx, rugBase + floorDy + 0.012, rz, 0, { w: rw, d: rd, c: pal.carpet[0], c2: pal.carpet[1] });
      triUsed += 72;
    }
  }

  // --- 5. Wall decorations (facing into room, never covering doors, windows or tall furniture) ---
  const winWallPad = spec.curtain ? 0.30 : 0.12;
  const wallOpenHoles = { n: [], e: [], s: [], w: [] };
  for (let i = 0; i < doorList.length; i++) {
    const d = doorList[i];
    wallOpenHoles[d.side].push([d.p - d.hw - 0.24, d.p + d.hw + 0.24]);
  }
  for (let i = 0; i < winList.length; i++) {
    const w = winList[i];
    wallOpenHoles[w.side].push([w.p - w.hw - winWallPad, w.p + w.hw + winWallPad]);
  }

  function placeWallItem(side, w, itemH, cy, emit, targetPos = null) {
    if (open.includes(side)) return false;
    if (cy + itemH / 2 > h - 0.12 || cy - itemH / 2 < 0.72) return false;
    const [a, b] = wallBounds(side);
    const blocked = wallOpenHoles[side].concat(tallOnWall[side], decorOnWall[side]);
    const spans = subtractIntervals(a + 0.20, b - 0.20, blocked, w);
    if (!spans.length) return false;
    let pos;
    if (targetPos != null) {
      let best = null, bestDist = Infinity;
      for (let i = 0; i < spans.length; i++) {
        const s0 = spans[i][0] + w / 2, s1 = spans[i][1] - w / 2;
        const clamped = targetPos < s0 ? s0 : targetPos > s1 ? s1 : targetPos;
        const d = Math.abs(clamped - targetPos);
        if (d < bestDist) { bestDist = d; best = clamped; }
      }
      if (best == null || bestDist > 1.2) return false;
      pos = best;
    } else {
      let bestIdx = 0, bestLen = spans[0][1] - spans[0][0];
      for (let i = 1; i < spans.length; i++) {
        const len = spans[i][1] - spans[i][0];
        if (len > bestLen) { bestLen = len; bestIdx = i; }
      }
      pos = (spans[bestIdx][0] + spans[bestIdx][1]) / 2;
    }
    const q = WALL_Q[side], off = 0.015;
    const wx = side === 'w' ? x0 + off : side === 'e' ? x1 - off : pos;
    const wz = side === 'n' ? z0 + off : side === 's' ? z1 - off : pos;
    emit(wx, y + cy, wz, q);
    decorOnWall[side].push([pos - w / 2 - 0.20, pos + w / 2 + 0.20]);
    return true;
  }

  // Classrooms always place a blackboard first (sizing down if walls have tight window piers)
  if (spec.blackboardFirst && triUsed + 107 <= triBudget) {
    let placedBoard = false;
    for (const bw of [2.24, 1.62, 1.12]) {
      for (let wi = 0; wi < 4; wi++) {
        const side = wallOrder[(wi + rot) & 3];
        if (placeWallItem(side, bw + 0.06, 1.18, Math.min(1.86, h - 0.72), (wx, wy, wz, q) => {
          k.prop('in_blackboard', wx, wy, wz, q * PI / 2, { w: bw, h: 1.12 });
        })) {
          triUsed += 107;
          placedBoard = true;
          break;
        }
      }
      if (placedBoard) break;
    }
  }

  // One natural Czech sign/price list per room (2 in huge rooms)
  const signCount = area > 220 ? 2 : 1;
  const signStart = Math.floor(rng() * spec.signs.length);
  for (let si = 0; si < signCount; si++) {
    if (triUsed + 16 > triBudget) break;
    const [text, bg, fg] = spec.signs[(signStart + si) % spec.signs.length];
    for (let wi = 0; wi < 4; wi++) {
      const side = wallOrder[(wi + rot + si * 2 + (spec.blackboardFirst ? 1 : 0)) & 3];
      if (placeWallItem(side, 1.38, 0.76, Math.min(1.92, h - 0.62), (wx, wy, wz, q) => {
        k.sign(wx, wy, wz, q, 1.30, 0.72, text, bg, fg);
      })) {
        triUsed += 16;
        break;
      }
    }
  }

  // Room-specific funny wall detail (duck portrait or antlers wearing a scarf)
  if (funnyKind === 1 && triUsed + 90 <= triBudget) {
    for (let wi = 0; wi < 4; wi++) {
      const side = wallOrder[(wi + rot + 1) & 3];
      if (placeWallItem(side, 1.06, 0.84, Math.min(1.86, h - 0.58), (wx, wy, wz, q) => {
        k.prop('in_picture', wx, wy, wz, q * PI / 2, { theme: 'duck' });
      })) {
        triUsed += 90;
        break;
      }
    }
  } else if (funnyKind === 2 && triUsed + 136 <= triBudget) {
    for (let wi = 0; wi < 4; wi++) {
      const side = wallOrder[(wi + rot + 1) & 3];
      if (placeWallItem(side, 0.92, 0.66, Math.min(1.96, h - 0.50), (wx, wy, wz, q) => {
        k.prop('in_trophy', wx, wy, wz, q * PI / 2, { theme: 'antlers_scarf' });
      })) {
        triUsed += 136;
        break;
      }
    }
  }

  // Themed wall decorations (keep first iconic piece first, shuffle rest for room variation)
  const wallPool = shuffleTail(spec.wall, 1, rng);
  const maxWallDecor = area <= 70 ? 4 : area <= 200 ? 6 : 9;
  let wallPlaced = 0;
  for (let i = 0; i < wallPool.length && wallPlaced < maxWallDecor; i++) {
    const item = wallPool[i];
    if (triUsed + item.tris > triBudget) continue;
    for (let wi = 0; wi < 4; wi++) {
      const side = wallOrder[(wi + rot + i) & 3];
      const cy = Math.min(item.cy, h - item.h / 2 - 0.14);
      if (placeWallItem(side, item.w, item.h, cy, (wx, wy, wz, q) => {
        const opt = item.type === 'in_joke_poster'
          ? { idx: Math.floor(rng() * 6) }
          : item.type === 'in_wall_shelf' || item.type === 'in_coat_hooks'
            ? { wood: pal.wood, c: pal.fab }
            : item.opt;
        k.prop(item.type, wx, wy, wz, q * PI / 2, opt);
      })) {
        triUsed += item.tris;
        wallPlaced++;
        break;
      }
    }
  }

  // Bare-wall filler pass: break up any bare solid wall piece > 3 m with flat/high pictures, shelves or coat hooks
  const fillers = WALL_FILLERS[spec.fillerSet ?? 'default'];
  let fillIdx = Math.floor(rng() * fillers.length);
  for (let wi = 0; wi < 4; wi++) {
    const side = wallOrder[(wi + rot) & 3];
    if (open.includes(side)) continue;
    const [a, b] = wallBounds(side);
    const occ = wallOpenHoles[side].concat(furnOnWall[side], decorOnWall[side]);
    const bare = subtractIntervals(a + 0.15, b - 0.15, occ, 2.75);
    for (let bi = 0; bi < bare.length; bi++) {
      const s0 = bare[bi][0], s1 = bare[bi][1];
      const count = Math.max(1, Math.ceil((s1 - s0 - 0.5) / 2.65));
      for (let j = 0; j < count; j++) {
        const target = s0 + ((s1 - s0) * (j + 0.5)) / count;
        let chosen = fillers[fillIdx % fillers.length];
        fillIdx++;
        if (triUsed + chosen.tris > triBudget) chosen = fillers[fillers.length - 1];
        if (triUsed + chosen.tris > triBudget) break;
        const cy = Math.min(chosen.cy, h - chosen.h / 2 - 0.14);
        if (placeWallItem(side, chosen.w, chosen.h, cy, (wx, wy, wz, q) => {
          const opt = chosen.type === 'in_joke_poster'
            ? { idx: Math.floor(rng() * 6) }
            : chosen.type === 'in_wall_shelf' || chosen.type === 'in_coat_hooks'
              ? { wood: pal.wood, c: pal.fab }
              : chosen.opt;
          k.prop(chosen.type, wx, wy, wz, q * PI / 2, opt);
        }, target)) {
          triUsed += chosen.tris;
        }
      }
    }
  }

  // --- 6. Curtains framing windows (drapes sit outside the opening so glass stays open) ---
  if (spec.curtain && winList.length && h >= 2.55) {
    let curtainsPlaced = 0;
    const maxCurtains = area > 200 ? 6 : 4;
    for (let i = 0; i < winList.length; i++) {
      const win = winList[i];
      if (curtainsPlaced >= maxCurtains || triUsed + 131 > triBudget) break;
      if (open.includes(win.side)) continue;
      const [a, b] = wallBounds(win.side);
      if (win.p - win.hw - 0.48 < a || win.p + win.hw + 0.48 > b) continue;
      const q = WALL_Q[win.side], off = 0.012;
      const wx = win.side === 'w' ? x0 + off : win.side === 'e' ? x1 - off : win.p;
      const wz = win.side === 'n' ? z0 + off : win.side === 's' ? z1 - off : win.p;
      k.prop('in_curtains', wx, y + 1.0, wz, q * PI / 2, { w: win.w, h: 1.25, c: pal.curtain });
      triUsed += 131;
      curtainsPlaced++;
    }
  }

  // --- 7. Low corner detail: sleeping cat or potted plant (both < 0.35 m, no collider) ---
  const corners = [
    [x0 + 0.30, z0 + 0.30, 'n', 'w'],
    [x1 - 0.30, z0 + 0.30, 'n', 'e'],
    [x0 + 0.30, z1 - 0.30, 's', 'w'],
    [x1 - 0.30, z1 - 0.30, 's', 'e'],
  ];
  const cornerClear = (px, pz, s1, s2) => {
    if (open.includes(s1) || open.includes(s2)) return false;
    for (let i = 0; i < placedCols.length; i++) if (distBoxPoint(placedCols[i][0], placedCols[i][1], placedCols[i][2], placedCols[i][3], px, pz) < 0.32) return false;
    for (let i = 0; i < preCols.length; i++) if (distBoxPoint(preCols[i][0], preCols[i][1], preCols[i][2], preCols[i][3], px, pz) < 0.35) return false;
    for (let i = 0; i < doorList.length; i++) if (Math.hypot(doorList[i].x - px, doorList[i].z - pz) < 1.25) return false;
    for (let i = 0; i < lanes.length; i++) if (segHitsBox(lanes[i][0], lanes[i][1], lanes[i][2], lanes[i][3], px - 0.45, pz - 0.45, px + 0.45, pz + 0.45)) return false;
    return true;
  };
  const cStart = Math.floor(rng() * 4);
  const lowAt = (px, pz) => (floorGrid && typeof k.h === 'function' ? Math.max(fy, k.h(px, pz)) : fy) + floorDy;
  if (funnyKind === 0 && triUsed + 140 <= triBudget) {
    const [catC, cushC] = pick(CATS, rng);
    for (let ci = 0; ci < 4; ci++) {
      const [px, pz, s1, s2] = corners[(cStart + ci) & 3];
      if (!cornerClear(px, pz, s1, s2)) continue;
      k.prop('in_cat', px, lowAt(px, pz), pz, rng() * PI * 2, { c: catC, c2: cushC });
      triUsed += 140;
      break;
    }
  } else if (spec.plant && triUsed + 160 <= triBudget) {
    for (let ci = 0; ci < 4; ci++) {
      const [px, pz, s1, s2] = corners[(cStart + ci) & 3];
      if (!cornerClear(px, pz, s1, s2)) continue;
      k.prop('in_plant', px, lowAt(px, pz), pz, rng() * PI * 2, { s: 0.92 });
      triUsed += 160;
      break;
    }
  }
}
