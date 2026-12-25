// Inline SVG artwork: logo duck, animated layered poster backdrop, name-hash avatars and map previews.
import { svg } from './dom.js';

const path = (d, fill, extra = {}) => svg('path', { d, fill, ...extra });
const rect = (x, y, w, h, fill, extra = {}) => svg('rect', { x, y, width: w, height: h, fill, ...extra });
const circle = (cx, cy, r, fill, extra = {}) => svg('circle', { cx, cy, r, fill, ...extra });

export function duckArt(cls) {
  return svg('svg', { viewBox: '0 0 64 56', class: cls, 'aria-hidden': 'true' },
    path('M6 33c3 17 36 21 46 4 3-6 5-11 10-14-7-1-11 3-16 5-2-2-2-4-3-6 7-3 6-19-7-19-10 0-15 11-9 19-6 4-16 5-21 11z', '#ffd23f'),
    path('M43 11l16 3c-3 5-10 6-15 3z', '#ff8a3d'),
    circle(38, 10, 2.6, '#1b130d'),
    path('M20 36c6 7 17 7 23-1-7 2-15 2-23 1z', '#c99a17'),
  );
}

/** Multi-layered hunting-lodge poster backdrop with cheap GPU-friendly CSS animations. */
export function backdrop() {
  const flying = 'M0 8q9-12 18-2q4-7 11-6q-6 5-6 10q-9 9-23-2z';
  const duck = (x, y, s) => svg('path', { d: flying, fill: '#140d09', transform: `translate(${x} ${y}) scale(${s})` });

  const backTrees = [];
  for (let i = 0; i < 38; i++) {
    const x = i * 44 + ((i * 29) % 19);
    const h = 48 + ((i * 31) % 58);
    backTrees.push(`M${x - 20} 900L${x} ${790 - h}L${x + 20} 900z`);
  }
  const frontTrees = [];
  for (let i = 0; i < 46; i++) {
    const x = i * 36 + ((i * 17) % 23);
    const h = 65 + ((i * 41) % 78);
    frontTrees.push(`M${x - 26} 900L${x} ${858 - h}L${x + 26} 900z`);
  }

  const embers = [
    [220, 810, 3.2], [440, 840, 2.4], [690, 825, 3.6], [960, 835, 2.8],
    [1180, 805, 3.2], [1390, 830, 2.6], [560, 860, 2.2], [1070, 855, 2.4],
  ].map(([cx, cy, r], i) => circle(cx, cy, r, i % 2 ? '#ffd23f' : '#ff8a3d', { class: `bg-ember bg-ember-${i % 4}` }));

  return svg('svg', { viewBox: '0 0 1600 900', preserveAspectRatio: 'xMidYMid slice', class: 'backdrop', 'aria-hidden': 'true' },
    rect(0, 0, 1600, 900, '#24150d'),
    // Warm sunset halo (subtle breathing pulse via CSS)
    svg('g', { class: 'bg-sun' },
      circle(800, 720, 560, '#442512'),
      circle(800, 720, 415, '#683616'),
      circle(800, 720, 285, '#9d4f1a'),
      circle(800, 720, 175, '#d17524', { opacity: '0.55' }),
    ),
    // Distant ridge + soft haze bands
    path('M0 610L190 520L390 590L620 490L860 580L1110 500L1360 565L1600 510V900H0z', '#382113'),
    rect(0, 560, 1600, 140, '#683616', { opacity: '0.18' }),
    // Animated flying duck flocks
    svg('g', { class: 'bg-flock bg-flock-a' },
      duck(140, 185, 2.5), duck(250, 238, 1.85), duck(95, 272, 1.45), duck(315, 295, 1.3),
    ),
    svg('g', { class: 'bg-flock bg-flock-b' },
      duck(1270, 145, 2.2), duck(1365, 210, 1.65), duck(1195, 225, 1.35),
    ),
    // Midground hills and misty back forest
    path('M0 685Q250 565 520 675T1060 655T1600 635V900H0z', '#2e2213'),
    path(backTrees.join(''), '#21180d'),
    path('M0 780Q300 695 700 775T1600 745V900H0z', '#1b140b'),
    // Floating campfire embers
    svg('g', { class: 'bg-embers' }, ...embers),
    // Foreground pine silhouette
    path(frontTrees.join(''), '#110b07'),
  );
}

/** Deterministic FNV-1a hash for player-name avatars. */
function hashName(name) {
  let h = 2166136261;
  const s = String(name ?? '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const AVATAR_BG = ['#8c3c22', '#2f6544', '#2e587d', '#8e5f1e', '#6f2e42', '#3f6868', '#6a4c2a', '#4f4674'];
const AVATAR_ACCENT = ['#ffd23f', '#ff8a3d', '#8fbf4f', '#f6e7c4', '#72c8ff', '#ff7c7c'];

const AVATAR_FACES = [
  // 0: Angry duck
  (acc) => [
    circle(20, 22, 11, '#ffd23f'),
    path('M17 22l15 2c-2 4-8 5-14 3z', '#ff8a3d'),
    circle(16, 18, 2.1, '#1b130d'),
    path('M12 14l7 2', 'none', { stroke: '#1b130d', 'stroke-width': 2.2, 'stroke-linecap': 'round' }),
    path('M11 12c4-5 14-5 18 0z', acc),
  ],
  // 1: Bear
  (acc) => [
    circle(11, 13, 4.5, '#6b4428'), circle(29, 13, 4.5, '#6b4428'),
    circle(11, 13, 2.2, '#a3714d'), circle(29, 13, 2.2, '#a3714d'),
    circle(20, 22, 11, '#6b4428'),
    circle(20, 25, 5.2, '#c89b72'),
    circle(15.5, 19, 1.8, '#1b130d'), circle(24.5, 19, 1.8, '#1b130d'),
    path('M17.5 23.5h5l-2.5 2.8z', '#1b130d'),
    rect(11, 11, 18, 3, acc, { rx: 1.5 }),
  ],
  // 2: Wolf
  (acc) => [
    path('M10 19L12 8l7 7zM30 19L28 8l-7 7z', '#6d7782'),
    circle(20, 23, 10.5, '#7e8894'),
    path('M13 24c2 6 12 6 14 0-3-2-11-2-14 0z', '#d8dee4'),
    circle(15.5, 20, 1.9, acc), circle(24.5, 20, 1.9, acc),
    path('M18 24.5h4l-2 2.4z', '#1b130d'),
  ],
  // 3: Boar with tusks
  (acc) => [
    circle(11, 15, 3.8, '#5a3d2b'), circle(29, 15, 3.8, '#5a3d2b'),
    circle(20, 22, 11, '#5a3d2b'),
    rect(14, 21, 12, 7.5, '#c48675', { rx: 3.5 }),
    circle(17.5, 24.5, 1.3, '#1b130d'), circle(22.5, 24.5, 1.3, '#1b130d'),
    path('M11 26l4-2-1 5zM29 26l-4-2 1 5z', '#f6e7c4'),
    circle(15.5, 17.5, 1.8, acc), circle(24.5, 17.5, 1.8, acc),
  ],
  // 4: Wild rabbit
  (acc) => [
    rect(12, 5, 5, 14, '#e6d8be', { rx: 2.5 }), rect(23, 5, 5, 14, '#e6d8be', { rx: 2.5 }),
    rect(13.5, 7, 2, 10, '#e09a9a', { rx: 1 }), rect(24.5, 7, 2, 10, '#e09a9a', { rx: 1 }),
    circle(20, 24, 10, '#e6d8be'),
    circle(16, 22, 2, '#1b130d'), circle(24, 22, 2, '#1b130d'),
    circle(20, 25.5, 1.8, acc),
  ],
  // 5: Hunting-lodge trapper
  (acc) => [
    circle(20, 23, 9.5, '#f0c49a'),
    path('M9 17h22l-3-8H12z', acc),
    rect(7, 16, 26, 3.2, '#2b1e13', { rx: 1.5 }),
    circle(16, 22, 1.8, '#1b130d'), circle(24, 22, 1.8, '#1b130d'),
    path('M14 27c2 3 10 3 12 0', 'none', { stroke: '#4c2c16', 'stroke-width': 2.6, 'stroke-linecap': 'round' }),
  ],
];

/** Deterministic cartoon hunting-lodge avatar generated solely from the player name hash. */
export function avatarArt(name, cls = 'player-avatar') {
  const h = hashName(name);
  const bg = AVATAR_BG[h % AVATAR_BG.length];
  const acc = AVATAR_ACCENT[(h >>> 4) % AVATAR_ACCENT.length];
  const face = AVATAR_FACES[(h >>> 8) % AVATAR_FACES.length];
  return svg('svg', { viewBox: '0 0 40 40', class: cls, 'aria-hidden': 'true' },
    rect(1, 1, 38, 38, bg, { rx: 8, stroke: '#0d0906', 'stroke-width': 2 }),
    circle(20, 20, 15, '#ffffff', { opacity: '0.08' }),
    ...face(acc),
  );
}

const PREVIEWS = {
  city: () => [
    rect(0, 0, 160, 90, '#e39850'),
    rect(0, 0, 160, 46, '#c96f36', { opacity: '0.55' }),
    circle(126, 24, 13, '#ffe7a6'),
    circle(126, 24, 22, '#ffd23f', { opacity: '0.2' }),
    // Far skyline
    rect(18, 36, 22, 40, '#5a3a35'), rect(54, 28, 20, 48, '#4a3642'), rect(114, 30, 26, 46, '#5c3c36'),
    // Foreground buildings
    rect(4, 30, 27, 46, '#7b4938'), rect(35, 45, 31, 31, '#a95f3c'), rect(70, 18, 24, 58, '#443e4a'),
    rect(98, 40, 34, 36, '#8c694f'), rect(135, 34, 22, 42, '#5e4038'),
    // Rooftop antenna
    rect(81, 8, 1.5, 10, '#2a242b'), circle(81.8, 8, 1.5, '#e5484d'),
    // Warm glowing windows
    ...[[9, 36], [19, 36], [9, 48], [19, 60], [75, 25], [84, 25], [75, 38], [84, 50], [104, 47], [118, 47], [118, 58], [140, 42], [44, 53], [54, 53]]
      .map(([x, y]) => rect(x, y, 5, 6, '#ffe59c')),
    // Road and tiny Kachnomobil pickup silhouette
    rect(0, 75, 160, 15, '#2b272a'),
    ...[8, 38, 68, 98, 128].map((x) => rect(x, 82, 16, 2, '#f6e7c4')),
    path('M28 77h18l3-5h9l4 5h6v4H28z', '#ff8a3d'),
    circle(35, 81, 2.5, '#140d09'), circle(60, 81, 2.5, '#140d09'),
  ],
  jungle: () => [
    rect(0, 0, 160, 90, '#7eb78c'),
    rect(0, 0, 160, 38, '#b5d69c', { opacity: '0.55' }),
    circle(36, 20, 11, '#fff2c2', { opacity: '0.75' }),
    // Distant hills
    path('M0 58Q40 36 82 52T160 44V90H0z', '#4a7d52'),
    // Stepped stone temple
    path('M50 74V52h10V40h10V27h20v13h10v12h10v22z', '#8d8364'),
    path('M60 52h40v2H60zM70 40h20v2H70z', '#625a43'),
    path('M74 74V57q6-9 12 0v17z', '#262317'),
    // Lush bank and winding river
    path('M0 66q40-13 80 6t80-4v22H0z', '#296334'),
    path('M56 90q12-15 32-15t20-11l16 2q-3 13-22 15t-22 9z', '#41a2b5'),
    path('M72 82q10-4 20-5', 'none', { stroke: '#a8e6f0', 'stroke-width': 1.5, opacity: '0.65' }),
    // Framing palm trees
    path('M20 74V24q-12-4-20 6q2-16 22-12q6-14 24-6q-14 0-18 9q14-1 19 12q-12-9-22-3v44z', '#173e22'),
    path('M140 76V28q-12-6-22 3q3-15 22-11q9-12 24-4q-13 0-17 8q11 2 15 13q-11-9-17-4v43z', '#173e22'),
  ],
  snow: () => [
    rect(0, 0, 160, 90, '#96bdd4'),
    rect(0, 0, 160, 42, '#c5dfee', { opacity: '0.55' }),
    path('M0 70L38 22L72 56L108 16L160 66V90H0z', '#dceaf2'),
    path('M38 22L52 56L72 56zM108 16L134 66L160 66z', '#adc9dc'),
    path('M0 68Q55 58 105 70T160 64V90H0z', '#eef6fa'),
    // Hunting cabin
    rect(68, 56, 26, 16, '#5c3b24'),
    path('M64 57L81 45L98 57z', '#332014'),
    rect(78, 62, 6, 6, '#ffd23f'),
    // Pines
    path('M16 78L24 44L32 78zM34 80L40 54L46 80zM122 80L132 42L142 80z', '#1f4438'),
  ],
  mountains: () => [
    rect(0, 0, 160, 90, '#a9d3ec'), path('M-10 90L46 14L84 58L112 26L170 90z', '#6f8aa3'),
    path('M46 14L30 36L40 33L47 42L55 32L64 35z', '#fff'), path('M112 26L98 42L107 40L114 47L126 41z', '#fff'),
    path('M0 74Q60 58 160 72V90H0z', '#f4f8fb'), path('M14 78l8-22l8 22zM132 80l8-24l8 24zM118 76l6-16l6 16z', '#27543f'),
    path('M70 60h22v14H70z', '#7a4a2a'), path('M66 61l15-11l15 11z', '#b5402f'),
  ],
  dogpark: () => [
    rect(0, 0, 160, 90, '#f3c98a'), path('M0 60Q80 46 160 60V90H0z', '#8a9a3e'),
    path('M54 78V46q-12-2-12-16l10 4q4-12 18-10l8-6l2 10q8 6 2 12l28 4q10 4 10 14l8-10q2 14-8 18v12h-8V64H64v14z', '#c98d4e'),
    path('M112 80l14-22l14 22z', '#d9482f'), svg('circle', { cx: 20, cy: 56, r: 13, fill: '#d9772c' }), rect(18, 64, 4, 14, '#5e4038'),
  ],
  bay: () => [
    rect(0, 0, 160, 90, '#ffb27a'), svg('circle', { cx: 52, cy: 40, r: 12, fill: '#fff0c2' }), rect(0, 46, 160, 44, '#2f7f95'),
    path('M160 90V58Q120 54 100 90z', '#e6c98e'), path('M126 62l3-42h10l3 42z', '#f6f0e2'), rect(127.5, 34, 13, 8, '#d9482f'), rect(127, 14, 14, 7, '#ffd23f'),
    path('M20 62h40l-7 12H28z', '#7a3b28'), path('M38 60V30l18 28z', '#fff'),
  ],
};

const fallbackPreview = () => [
  rect(0, 0, 160, 90, '#6b7f4c'),
  path('M0 90L50 30L85 68L110 44L160 90z', '#3b3a22'),
];

export function mapPreview(id) {
  const builder = PREVIEWS[id] ?? (/snow|winter|alp|ice/i.test(id) ? PREVIEWS.snow : fallbackPreview);
  return svg('svg', { viewBox: '0 0 160 90', preserveAspectRatio: 'xMidYMid slice', class: 'map-preview', 'aria-hidden': 'true' },
    ...builder());
}
