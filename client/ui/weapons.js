// Recognisable inline SVG silhouettes for all 30 hunter weapons, 9 animal weapons, and special kill causes.
// All shapes use currentColor so they adapt to dark wood, cream highlights and kill-feed backgrounds.
import { svg } from './dom.js';

const p = (d, attrs = {}) => svg('path', { d, fill: 'currentColor', ...attrs });
const r = (x, y, width, height, attrs = {}) => svg('rect', { x, y, width, height, fill: 'currentColor', ...attrs });
const c = (cx, cy, radius, attrs = {}) => svg('circle', { cx, cy, r: radius, fill: 'currentColor', ...attrs });
const line = (x1, y1, x2, y2, attrs = {}) => svg('line', { x1, y1, x2, y2, stroke: 'currentColor', 'stroke-linecap': 'round', ...attrs });
const hi = { opacity: '0.45' };
const strokeOnly = (d, w = 2.2, attrs = {}) => svg('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...attrs });

/** viewBox is 0 0 96 36 for every icon; weapons face right. */
const HUNTER_SHAPES = {
  // 1. Compact semi-auto pistol
  pistol: () => [
    p('M26 11h38l2 2v5H45l-3 3H34l-3 11h-9l3-13-2-3v-3z'),
    r(64, 12, 4, 3, hi),
    strokeOnly('M38 19c1 4 5 5 8 1', 1.8),
  ],

  // 2. Heavy Desert Eagle hand cannon
  deagle: () => [
    p('M21 9h49l4 3v5l-2 2H46l-4 3H34l-4 11H19l4-14-3-2v-6z'),
    r(47, 11, 22, 2.2, hi),
    strokeOnly('M38 19c1 5 6 6 9 1', 2),
  ],

  // 3. Six-shooter revolver
  revolver: () => [
    p('M22 14l4-4 5 2h12v-1h31v5H48v3h-9l-3 4-5 10h-9l3-10c-2-2-3-5-3-9z'),
    c(41, 15, 5.2),
    r(37, 13.5, 8, 1.4, { fill: 'var(--ink, #1b130d)', opacity: '0.45' }),
    strokeOnly('M37 21c1 4 5 4 7 0', 1.8),
  ],

  // 4. Machine pistol with extended magazine
  autopistol: () => [
    p('M23 9h41l1 2v5h6v3h-7v1H42l-4 3H31l-4 12h-8l4-15-2-3V9z'),
    p('M28 24l-3 10h6l3-10z', hi),
    r(65, 11, 8, 3),
    strokeOnly('M36 18c1 4 4 5 7 1', 1.7),
  ],

  // 5. P90-style bullpup SMG with top magazine
  smg: () => [
    p('M10 13h58l4 3h8v4h-8l-3 4H53l-3 6h-8l3-7H30l-4 7H11l-2-5 1-12z'),
    r(22, 9.5, 36, 3.2, hi),
    p('M24 18h14l-2 6H22z', { fill: 'var(--ink, #1b130d)', opacity: '0.55' }),
    p('M44 18h11l-2 5H42z', { fill: 'var(--ink, #1b130d)', opacity: '0.55' }),
  ],

  // 6. Uzi / MAC-10 compact boxy SMG
  uzi: () => [
    p('M20 10h42v10H46v13h-8V20H20z'),
    r(62, 13, 14, 3.4),
    r(39, 24, 6, 10, hi),
    strokeOnly('M20 13H10v9l10-3', 2),
    r(26, 7.5, 5, 2.5),
  ],

  // 7. Break-action double-barrel shotgun
  double: () => [
    p('M5 24l17-9 13-1h54v3H42l-2 3H28l-18 11-5-3z'),
    r(40, 17, 47, 2.6, hi),
    r(36, 14, 15, 5.5),
    strokeOnly('M30 20c1 3 5 3 7 0', 1.7),
  ],

  // 8. Pump-action shotgun with tube magazine and forend
  pump: () => [
    p('M4 22l18-8h18v-1h50v3.5H42l-3 3.5H27L9 29l-5-3z'),
    r(44, 17, 36, 2.4, hi),
    r(51, 16, 17, 5),
    strokeOnly('M32 20c1 3 5 3 7 0', 1.7),
  ],

  // 9. Automatic drum-mag shotgun
  autoshot: () => [
    p('M6 12h62v4h18v4H68v3H42l-4 8h-8l2-8H24l-2 4H6z'),
    c(52, 26, 7.5),
    c(52, 26, 3, { fill: 'var(--ink, #1b130d)', opacity: '0.45' }),
    r(22, 9, 22, 3, hi),
  ],

  // 10. AK-47 with curved banana magazine and gas tube
  ak: () => [
    p('M5 22l17-8h10v-1h28l4 1h25v3H63v3H47l-3 3H35l-4 9h-7l3-9h-6L9 28l-4-2z'),
    p('M49 20h7l3 12-7 1-3-13z'),
    p('M57 10.5h18l2 3H57z', hi),
    r(83, 9.5, 2.4, 5),
  ],

  // 11. Silenced M4 rifle
  m4: () => [
    p('M4 15h14v-2h42v2h10v5H58v2H45l-3 3h-8l-3 8h-7l3-9h-9v2H4z'),
    r(70, 14, 22, 5.5),
    r(71, 15.5, 19, 1.5, hi),
    p('M46 21h7l2 11h-7z'),
    p('M29 9.5h20v3.5H29z', hi),
  ],

  // 12. FAMAS-style bullpup burst rifle
  burst: () => [
    p('M10 15h62v3h14v3H72v2H54l-3 9h-7l2-9H29l-2 10h-7l1-10H10z'),
    p('M16 15l4-7h38l4 7h-5l-3-4H24l-3 4z'),
    r(36, 10, 8, 2.5, hi),
  ],

  // 13. Classic scoped hunting rifle
  hunting: () => [
    p('M4 23l19-8h15l4-1h48v3H46l-5 4H28L9 29l-5-3z'),
    r(32, 8.5, 28, 3.8),
    r(30, 8, 4, 4.8),
    r(58, 7.5, 6, 5.8),
    line(39, 12, 39, 14.5, { 'stroke-width': 2 }),
    line(52, 12, 52, 14.5, { 'stroke-width': 2 }),
    line(39, 16, 42, 20, { 'stroke-width': 2 }),
  ],

  // 14. Heavy AWP sniper with big scope and bipod
  awp: () => [
    p('M4 16h19l4-2h34v2h29v3.5H61v3.5H41l-4 3H25l-4 4H4z'),
    r(87, 14.5, 6, 6.5),
    r(30, 7.5, 32, 4.5),
    r(28, 7, 5, 5.5),
    r(59, 6.5, 7, 6.5),
    line(40, 12, 40, 14.5, { 'stroke-width': 2 }),
    line(53, 12, 53, 14.5, { 'stroke-width': 2 }),
    p('M9 19h10v6H9z', { fill: 'var(--ink, #1b130d)', opacity: '0.55' }),
    r(43, 22, 8, 7, hi),
    strokeOnly('M66 22l7 9M66 22l-4 9', 2),
  ],

  // 15. DMR marksman rifle
  dmr: () => [
    p('M6 16h16l3-2h45v2h18v3H70v3H47l-4 3h-9l-3 8h-7l3-9H19v3H6z'),
    r(33, 8.5, 23, 4),
    r(53, 7.8, 5, 5.4),
    line(40, 12.5, 40, 14.5, { 'stroke-width': 2 }),
    line(49, 12.5, 49, 14.5, { 'stroke-width': 2 }),
    p('M47 21h7l1 10h-7z'),
  ],

  // 16. Rotary minigun
  minigun: () => [
    r(18, 12, 27, 15, { rx: 3 }),
    r(45, 13.5, 43, 2.3),
    r(45, 17.5, 45, 2.3),
    r(45, 21.5, 43, 2.3),
    r(58, 12.5, 4, 12.5),
    r(78, 12.5, 4, 12.5),
    strokeOnly('M22 12V7h19v5', 2.6),
    strokeOnly('M18 16h-7v8h7', 2.4),
    r(26, 26, 15, 7, { rx: 2, ...hi }),
  ],

  // 17. Duck grenade launcher with revolving drum
  ducknade: () => [
    p('M7 18l16-4h16v-2h22v2h18v7H61v3H37l-4 7h-7l2-7H18l-11 4z'),
    c(49, 20, 7.5),
    c(46.5, 18.5, 1.8, { fill: 'var(--ink, #1b130d)', opacity: '0.55' }),
    c(51.5, 18.5, 1.8, { fill: 'var(--ink, #1b130d)', opacity: '0.55' }),
    c(49, 22.8, 1.8, { fill: 'var(--ink, #1b130d)', opacity: '0.55' }),
    r(77, 13, 5, 9, hi),
  ],

  // 18. Heavy LMG with box mag and bipod
  lmg: () => [
    p('M5 14h16l3-2h44v3h19v4H68v3H38l-3 8h-7l2-8H19v3H5z'),
    r(45, 21, 15, 11, { rx: 1.5 }),
    r(48, 23, 9, 2, { fill: 'var(--ink, #1b130d)', opacity: '0.45' }),
    strokeOnly('M32 12V8h14v4', 2.2),
    strokeOnly('M71 21l6 10M71 21l-3 10', 2),
  ],

  // 19. Tactical crossbow with limbs and loaded bolt
  crossbow: () => [
    p('M10 18l16-3h46v4H44l-5 8h-7l3-8H18l-8 4z'),
    strokeOnly('M58 5c9 6 12 10 12 12s-3 6-12 12', 3),
    strokeOnly('M58 5L34 17l24 12', 1.4, hi),
    line(46, 17, 87, 17, { 'stroke-width': 2.2 }),
    p('M82 14l9 3-9 3z'),
  ],

  // 20. Twin-rail electromagnetic railgun
  railgun: () => [
    p('M6 14h24l4-3h18v15H33l-5 6h-7l3-7H16l-10 3z'),
    r(52, 11.5, 38, 4),
    r(52, 20, 38, 4),
    r(56, 16.5, 7, 2.5, hi),
    r(67, 16.5, 7, 2.5, hi),
    r(78, 16.5, 7, 2.5, hi),
    r(33, 14, 14, 5, { fill: 'var(--ink, #1b130d)', opacity: '0.45' }),
  ],

  // 21. Bundle of dynamite sticks with sizzling fuse
  dynamite: () => [
    r(29, 10, 32, 5.5, { rx: 2 }),
    r(27, 16, 36, 5.5, { rx: 2 }),
    r(29, 22, 32, 5.5, { rx: 2 }),
    r(36, 9, 4, 19.5, hi),
    r(51, 9, 4, 19.5, hi),
    strokeOnly('M63 18c6-1 8-7 13-8', 2),
    p('M77 6l1.5 3.2L82 9l-2.6 2.2 0.8 3.3-3.2-1.8-3.1 1.8 0.8-3.3L72 9l3.5 0.2z'),
  ],

  // 22. Explosive egg grenade with pin
  egg: () => [
    p('M48 7c8 0 13 9 13 17 0 6-5 10-13 10s-13-4-13-10c0-8 5-17 13-17z'),
    r(44, 4, 8, 4, { rx: 1 }),
    strokeOnly('M52 6h5a3.5 3.5 0 1 1 0 7h-2', 1.8),
    strokeOnly('M38 20l4-3 4 3 4-3 4 3 4-3', 1.8, { stroke: 'var(--ink, #1b130d)', opacity: '0.55' }),
  ],

  // 23. Cow-pie landmine ("Kravinec s překvapením")
  mine: () => [
    p('M22 28c0-6 7-8 12-9 2-5 8-7 14-7s12 2 14 7c5 1 12 3 12 9H22z'),
    r(41, 8, 14, 4, { rx: 1.5, ...hi }),
    c(48, 7, 2.4),
    r(18, 28, 60, 3.5, { rx: 1.5 }),
  ],

  // 24. Remote C4 satchel ("Dort na dálku")
  c4: () => [
    r(26, 11, 44, 21, { rx: 2.5 }),
    r(32, 14, 14, 10, { rx: 1, fill: 'var(--ink, #1b130d)', opacity: '0.5' }),
    r(50, 15, 14, 12, { rx: 1, ...hi }),
    line(57, 11, 57, 4, { 'stroke-width': 2.2 }),
    c(57, 4, 2.2),
    r(35, 16, 8, 3, hi),
  ],

  // Lever-action rifle with a looped lever
  lever: () => [
    p('M4 24l18-10h16v-1h50v3H44l-3 5H28L9 30l-5-3z'),
    r(44, 17, 34, 2.2, hi),
    strokeOnly('M30 21c0 9 13 9 14 1', 2.2),
    r(80, 10.5, 2.4, 3),
  ],
  // Tommy gun: drum, foregrip, wooden stock
  tommy: () => [
    p('M3 22l15-7h42v5H42l-3 11h-7l2-10H22L8 28l-5-2z'),
    r(60, 15.5, 24, 3), r(84, 14.5, 5, 5),
    c(51, 26, 7.5), c(51, 26, 3, { fill: 'var(--ink, #1b130d)', opacity: '0.45' }),
    p('M62 20h5l1 9h-5z', hi),
  ],
  // Flintlock musket with a wide muzzle
  musket: () => [
    p('M3 25l15-9h20l50-2v4L42 20l-4 3H24L9 31l-6-3z'),
    p('M87 11l6-2v14l-6-2z'),
    strokeOnly('M34 16l4-7 5 2', 2.2),
    strokeOnly('M34 22c1 4 5 4 7 0', 1.7),
  ],
  // Flamethrower: tank, hose, nozzle with a flame
  flamer: () => [
    r(8, 10, 24, 9, { rx: 4 }), r(8, 21, 24, 9, { rx: 4 }),
    strokeOnly('M32 25c8 6 10-2 14-6', 2.4),
    p('M44 14h32v5H58l-2 9h-6l1-9h-7z'),
    p('M77 16c4-6 9-4 16-9-2 8-1 14-8 15-4 1-7-2-8-6z', hi),
  ],
  // Harpoon gun
  harpoon: () => [
    p('M4 21l16-6h40v6H44l-3 10h-7l2-10H20L8 26z'),
    r(60, 17, 24, 2), p('M82 11l12 7-12 7 3-7z'),
    c(30, 25, 5, hi),
    strokeOnly('M24 12h30', 2),
  ],
  // Net gun: four barrels and a net
  netgun: () => [
    p('M10 15h36v8H34l-3 9h-7l2-9H10z'),
    p('M46 11h10l5-4v24l-5-4H46z'),
    strokeOnly('M66 8l24-2v26l-24-2zM74 7v24M82 7v25M66 15h24M66 23h24', 1.4),
  ],
};

const ANIMAL_SHAPES = {
  // 1. Natural claws / paw
  natural: () => [
    p('M48 16c6 0 11 5 11 10 0 4-4 6-11 6s-11-2-11-6c0-5 5-10 11-10z'),
    c(33, 14, 4),
    c(42, 9, 4.2),
    c(54, 9, 4.2),
    c(63, 14, 4),
    strokeOnly('M24 27l8-11M72 27l-8-11', 2, hi),
  ],

  // 2. Heavy curved machete
  machete: () => [
    p('M14 21l14-2 3 3-1 3-14 2c-2 0-3-1-3-3s0-3 1-3z'),
    p('M29 19l49-9c4 0 8 3 9 7-11 6-30 9-57 7z'),
    r(19, 21, 2, 2, { fill: 'var(--ink, #1b130d)', opacity: '0.5' }),
    r(24, 20.5, 2, 2, { fill: 'var(--ink, #1b130d)', opacity: '0.5' }),
  ],

  // 3. Wooden baseball bat
  bat: () => [
    p('M10 22l4-4 3 1 56-10c6-1 11 2 12 6s-2 9-9 10L19 23l-3 2-6-3z'),
    strokeOnly('M20 20l1 3M25 19l1 3.5M30 18l1 4', 1.6, { stroke: 'var(--ink, #1b130d)', opacity: '0.45' }),
  ],

  // 4. Cast-iron frying pan
  pan: () => [
    p('M12 17h32l2 4H12c-2 0-3-1-3-2s1-2 3-2z'),
    c(15, 19, 1.3, { fill: 'var(--ink, #1b130d)', opacity: '0.6' }),
    p('M42 15c5-6 36-6 41 0 3 4 2 10-4 13-8 4-25 4-33 0-6-3-7-9-4-13z'),
    p('M48 16c6-3 24-3 30 0 2 2 1 5-3 6-7 2-17 2-24 0-4-1-5-4-3-6z', { fill: 'var(--ink, #1b130d)', opacity: '0.4' }),
  ],

  // 5. Three-tine pitchfork
  pitchfork: () => [
    r(8, 16.5, 52, 3.2, { rx: 1.5 }),
    strokeOnly('M59 18h10M67 8c-4 1-7 4-7 10s3 9 7 10M67 8h19M69 18h19M67 28h19', 2.6),
    p('M84 6.2l6 1.8-6 1.8zM86 16.2l6 1.8-6 1.8zM84 26.2l6 1.8-6 1.8z'),
  ],

  // 6. Lumberjack axe
  axe: () => [
    p('M10 22c14-1 36-3 56-6l1 4c-20 3-42 5-56 7l-3-2z'),
    p('M58 14l14-8c8 5 11 13 8 23l-15-5c1-4 0-7-7-10z'),
    p('M73 7c6 5 8 11 6 19', { fill: 'none', stroke: 'var(--ink, #1b130d)', 'stroke-width': 1.6, opacity: '0.4' }),
  ],

  // 7. Chainsaw with guide bar and teeth
  chainsaw: () => [
    p('M12 16h26l4 4v8H16l-4-4z'),
    strokeOnly('M16 16v-5h14l4 5', 2.6),
    strokeOnly('M12 20H7v7h7', 2.4),
    p('M42 15h39c5 0 7 3 7 6s-2 6-7 6H42z'),
    r(46, 18.5, 34, 4.5, { rx: 2, fill: 'var(--ink, #1b130d)', opacity: '0.45' }),
    strokeOnly('M45 13.5l3 1.5 3-1.5 3 1.5 3-1.5 3 1.5 3-1.5 3 1.5 3-1.5 3 1.5 3-1.5 3 1.5', 1.6),
    strokeOnly('M45 28.5l3-1.5 3 1.5 3-1.5 3 1.5 3-1.5 3 1.5 3-1.5 3 1.5 3-1.5 3 1.5 3-1.5', 1.6),
  ],

  // 8. Pneumatic framing nailgun
  nailgun: () => [
    p('M19 10h42c3 0 5 2 5 5v3h12v4H66v2H40l-4 10h-9l4-12H23c-3 0-5-2-5-5v-2c0-3 1-5 1-5z'),
    p('M41 25l24-3v5l-27 4z', hi),
    r(76, 18, 6, 3.5),
  ],

  // 9. Sawed-off double-barrel shotgun
  sawnoff: () => [
    p('M14 25l12-10h14v-2h36v3.5H43l-3 3.5H31l-11 9-6-4z'),
    r(43, 17, 32, 3.2, hi),
    r(36, 13, 12, 6),
    strokeOnly('M31 20c1 3 4 3 6 0', 1.8),
  ],
};

/** Bonus silhouettes for special kill causes so kill feed rows stay crisp. */
const EXTRA_SHAPES = {
  burn: () => [
    p('M48 4c2 7 12 10 12 19 0 6-5 10-12 10s-12-4-12-10c0-5 4-7 4-12 3 2 4 4 4 6 3-3 5-7 4-13z'),
    p('M48 18c3 4 5 5 5 8s-2 5-5 5-5-2-5-5 3-4 5-8z', { fill: 'var(--ink, #1b130d)', opacity: '0.45' }),
  ],
  barrel: () => [
    r(34, 5, 28, 27, { rx: 4 }),
    ...[11, 24].map((y) => r(32, y, 32, 2.4, hi)),
    p('M48 13l3 5h-2v4h-2v-4h-2z', { fill: 'var(--ink, #1b130d)', opacity: '0.55' }),
  ],
  trap: () => [
    strokeOnly('M22 27c4-22 48-22 52 0', 3), line(16, 29, 80, 29, { 'stroke-width': 3 }),
    p('M28 27l4-9 4 9zM40 27l4-10 4 10zM50 27l4-10 4 10zM62 27l4-9 4 9z', hi),
  ],
  mounted: () => [
    p('M18 12h30v8H18zM48 14h34v3H48z'), r(12, 10, 6, 12, hi), r(28, 20, 9, 8),
    strokeOnly('M34 28l-8 6M34 28l8 6M34 26v6', 2.4),
  ],
  kick: () => [
    p('M26 11h14l3 11 16 2c5 1 7 4 7 7H32l-8-7 2-13z'),
    strokeOnly('M68 17h10M66 23h12', 2.2, hi),
  ],
  truck: () => [
    p('M12 20h18l5-8h24l7 8h16v8H12z'),
    c(28, 28, 5),
    c(68, 28, 5),
    r(39, 14, 15, 5, { fill: 'var(--ink, #1b130d)', opacity: '0.5' }),
  ],
  poop: () => [
    p('M48 7c4 4 8 6 8 10 3 1 5 4 5 7 0 4-6 7-13 7s-13-3-13-7c0-3 2-6 5-7 0-4 4-6 8-10z'),
    strokeOnly('M34 10l-4-3M62 10l4-3', 1.8, hi),
  ],
  dive: () => [
    p('M24 9l34 11-11 3 16 7-26-4 7-4-20-13z'),
    strokeOnly('M64 24l12 6', 2.4, hi),
  ],
  quake: () => [
    strokeOnly('M14 27l12-12 10 9 12-16 11 14 10-8 13 13', 3),
    line(10, 31, 86, 31, { 'stroke-width': 2.5, ...hi }),
  ],
};
EXTRA_SHAPES.runover = EXTRA_SHAPES.truck;

const ALL_SHAPES = { ...HUNTER_SHAPES, ...ANIMAL_SHAPES, ...EXTRA_SHAPES };

export const HUNTER_SILHOUETTE_IDS = Object.keys(HUNTER_SHAPES);
export const ANIMAL_SILHOUETTE_IDS = Object.keys(ANIMAL_SHAPES);
export const hasWeaponSvg = (id) => Object.prototype.hasOwnProperty.call(ALL_SHAPES, id);

/** Returns a fresh inline SVG element for a hunter weapon, animal weapon, or special cause (or null if unknown). */
export function weaponSvg(id, cls = '') {
  const build = ALL_SHAPES[id];
  if (!build) return null;
  const className = cls ? `weapon-svg ${cls}` : 'weapon-svg';
  return svg('svg', { viewBox: '0 0 96 36', class: className, 'aria-hidden': 'true' }, ...build());
}
