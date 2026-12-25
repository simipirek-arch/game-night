// Inline SVG artwork: the logo duck, the poster backdrop and the map previews.
import { svg } from './dom.js';

const path = (d, fill) => svg('path', { d, fill });

export function duckArt(cls) {
  return svg('svg', { viewBox: '0 0 64 56', class: cls, 'aria-hidden': 'true' },
    path('M6 33c3 17 36 21 46 4 3-6 5-11 10-14-7-1-11 3-16 5-2-2-2-4-3-6 7-3 6-19-7-19-10 0-15 11-9 19-6 4-16 5-21 11z', '#ffd23f'),
    path('M43 11l16 3c-3 5-10 6-15 3z', '#ff8a3d'),
    svg('circle', { cx: 38, cy: 10, r: 2.6, fill: '#1b130d' }),
    path('M20 36c6 7 17 7 23-1-7 2-15 2-23 1z', '#c99a17'),
  );
}

export function backdrop() {
  const flying = 'M0 8q9-12 18-2q4-7 11-6q-6 5-6 10q-9 9-23-2z';
  const duck = (x, y, s) => svg('path', { d: flying, fill: '#140d09', transform: `translate(${x} ${y}) scale(${s})` });
  const trees = [];
  for (let i = 0; i < 46; i++) {
    const x = i * 36 + ((i * 17) % 23);
    const h = 60 + ((i * 41) % 70);
    trees.push(`M${x - 24} 900L${x} ${860 - h}L${x + 24} 900z`);
  }
  return svg('svg', { viewBox: '0 0 1600 900', preserveAspectRatio: 'xMidYMid slice', class: 'backdrop', 'aria-hidden': 'true' },
    svg('rect', { width: 1600, height: 900, fill: '#2a1a10' }),
    svg('circle', { cx: 800, cy: 720, r: 520, fill: '#4a2a14' }),
    svg('circle', { cx: 800, cy: 720, r: 380, fill: '#6d3a17' }),
    svg('circle', { cx: 800, cy: 720, r: 250, fill: '#a1541c' }),
    path('M0 690Q250 560 520 680T1060 660T1600 640V900H0z', '#2f2414'),
    path('M0 780Q300 690 700 780T1600 750V900H0z', '#1f180d'),
    path(trees.join(''), '#140d09'),
    duck(170, 190, 2.6), duck(280, 250, 1.8), duck(120, 290, 1.4), duck(1350, 150, 2.2), duck(1440, 225, 1.5),
  );
}

const rect = (x, y, w, h, fill) => svg('rect', { x, y, width: w, height: h, fill });

const PREVIEWS = {
  city: () => [
    rect(0, 0, 160, 90, '#f0b56a'),
    svg('circle', { cx: 128, cy: 24, r: 11, fill: '#fff0c2' }),
    rect(6, 30, 26, 46, '#7a4a3a'), rect(36, 46, 30, 30, '#a65f3f'), rect(70, 20, 22, 56, '#4d4650'),
    rect(96, 40, 34, 36, '#8b6b52'), rect(134, 34, 22, 42, '#5e4038'),
    ...[[11, 36], [21, 36], [11, 48], [21, 60], [75, 28], [83, 40], [75, 52], [103, 48], [117, 58], [140, 42], [44, 54]]
      .map(([x, y]) => rect(x, y, 5, 6, '#ffe39a')),
    rect(0, 76, 160, 14, '#2e2a2c'),
    ...[8, 40, 72, 104, 136].map((x) => rect(x, 82, 16, 2, '#f3e6c8')),
  ],
  jungle: () => [
    rect(0, 0, 160, 90, '#9fc7a0'),
    path('M52 74V52h10V40h10V28h16v12h10v12h10v22z', '#8d8567'),
    path('M74 74V58q6-9 12 0v16z', '#2c2a1c'),
    path('M0 66q40-14 80 6t80-4v22H0z', '#2f6b3a'),
    path('M62 90q10-14 30-14t18-10l14 2q-2 12-20 14t-20 8z', '#4aa3b5'),
    path('M20 70V24q-12-4-20 6q2-16 22-12q6-14 24-6q-14 0-18 9q14-1 19 12q-12-9-22-3v40z', '#1d4a2a'),
    path('M138 72V30q-12-6-22 3q3-15 22-11q9-12 24-4q-13 0-17 8q11 2 15 13q-11-9-17-4v37z', '#1d4a2a'),
  ],
};

const fallbackPreview = () => [rect(0, 0, 160, 90, '#6b7f4c'), path('M0 90L50 30L85 68L110 44L160 90z', '#3b3a22')];

export function mapPreview(id) {
  return svg('svg', { viewBox: '0 0 160 90', preserveAspectRatio: 'xMidYMid slice', class: 'map-preview', 'aria-hidden': 'true' },
    ...(PREVIEWS[id] ?? fallbackPreview)());
}
