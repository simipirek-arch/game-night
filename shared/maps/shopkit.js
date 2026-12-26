// What makes a buying post out of the hall or lodge of a district: counter, price board, jokes on the walls and the neon duck on the roof.
// Local frame of the shop: the sell zone in the middle, the hall north of it, its front wall at z = front, looking to +z.
import { landmarkFrame } from './landmarks.js';

const JOKES = [
  ['VÁŽÍME SI VÁS. I KACHNY.', 'ŽIVÉ NEBEREME, UTEČOU', 'TADY JE ZÁDA. PENÍZE JSOU VPŘEDU.'],
  ['ZA BROKY V PEČENI NERUČÍME', 'PES NENÍ ÚLOVEK. ANI TEN SOUSEDŮV.', 'ZADNÍ VCHOD JE VPŘEDU'],
  ['KACHNA VLEVO, KANEC VPRAVO, VY VE FRONTĚ', 'KVÁKÁNÍM CENU NEZVEDNETE', 'SEM SE TAKY NIKDO NEPODÍVÁ'],
  ['ÚLOVEK S CENOVKOU Z OBCHODU NEBEREME', 'MEDVĚDA ODLOŽTE TIŠE, SPÍ', 'KDO TOHLE ČTE, NELOVÍ'],
  ['VÁHA NELŽE. VEDOUCÍ OBČAS.', 'KACHNA NA DLUH AŽ ZÍTRA', 'ROHY SI PROSÍM ODNESTE S SEBOU'],
  ['PEŘÍ ÚČTUJEME ZVLÁŠŤ', 'VYPRÁVĚT, JAK TO BYLO, MAX. 3 MINUTY', 'KANCELÁŘ KACHNY: ZA ROHEM'],
  ['TREFILI JSTE DVEŘE? 50 Kč', 'NA UTEKLÉ SE CENÍK NEVZTAHUJE', 'STĚNA SLOUŽÍ JAKO STĚNA'],
  ['PŘINESTE COKOLI, CO NEUTEKLO', 'SMLOUVAT MŮŽETE S KACHNOU', 'STŘÍLET DO KACHNY NA STŘEŠE JE ZBYTEČNÉ'],
];
const PRICES = [
  'CENÍK DNE|kachna ... dle kvákání|zajíc ... za obě uši|kanec ... dvě cesty|medvěd ... než se vzbudí|výmluvy ... zdarma',
  'VÝKUP PO KUSE|kachna mokrá ... méně|kachna suchá ... více|vlk ... jen bez babičky|kanec ... s autem|historky ... neplatíme',
];
const PAINT = [0xb3322a, 0x2f6f5a, 0x2f5f94, 0xc07a1e];

/** Dresses the shop number i. front = z of the front wall, half = half its width, back = z of the back wall, eaves = height of the walls, roof = [y, z] where the duck stands, gates = big doors instead of small ones. */
export function fitShop(k, x, z, q, i, { front, half, back, eaves, roof, gates = false, snow = false }) {
  const L = landmarkFrame(k, x, z, q, k.h(x, z)), jokes = JOKES[i % JOKES.length], c = PAINT[i % PAINT.length], bg = '#' + c.toString(16).padStart(6, '0');
  L.solid(-1.55, 0, front, 1.55, 1.05, front + 0.72, 'wood');
  L.prop('shopkit', 0, 0, front, 0, { half, depth: front - back, eaves, roofY: roof[0], roofZ: roof[1] - front, c, gates, snow, i });
  for (const s of [-1, 1]) L.sign(s * (half + 0.06), 1.75, (front + back) / 2, s < 0 ? 1 : 3, 3.1, 2.1, PRICES[(i + (s > 0)) % 2], '#20302a', '#f3efe0', { border: true });
  L.sign(0, 2.35, back - 0.06, 0, Math.min(9, half * 1.5), 0.9, jokes[2], bg, '#fff4d8', { border: true });
  L.sign(-half - 1.5, 1.02, front + 0.9, 2, 1.7, 1.1, jokes[0], '#f0d9a0', '#4a2a14', { border: true });
  L.sign(half + 1.5, 1.02, front + 0.9, 2, 1.7, 1.1, jokes[1], '#f0d9a0', '#4a2a14', { border: true });
  L.sign(0, roof[0] + 1.0, roof[1], 2, 5.4, 1.25, 'VÝKUP', bg, '#ffe27a', { thick: 0.3 });
}

/** The buying post in the middle of a map keeps its house: hatches with awnings, price boards, a joke and the duck on the roof. Nothing collides.
 *  (x, y, z) = foot of the front wall in its middle, facing +z; duck = [height, z] from there; hatches and boards = positions along the wall. */
export function fitCore(k, x, y, z, i, { duck, hatches = [-2.7, 2.7], boards = [-5, 5], joke, size = [1.6, 1.75] }) {
  const c = PAINT[i % PAINT.length], bg = '#' + c.toString(16).padStart(6, '0'), L = landmarkFrame(k, x, z, 0, y);
  L.prop('shopfit', 0, 0, 0, 0, { c, i, duck, hatches });
  boards.forEach((bx, n) => L.sign(bx, 0.85, 0.06, 2, ...size, PRICES[(i + n) % 2], '#20302a', '#f3efe0', { border: true }));
  L.sign(0, duck[0] - 0.02, duck[1] + 0.16, 2, 5.2, 0.6, joke, bg, '#fff4d8', { border: true });
}
