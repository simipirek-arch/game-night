// The frame around the replay of the decisive moment: letterbox, what it was, who, with what and how far.
import { colorOf } from '../../shared/defs.js';
import { el, setText } from './dom.js';
import { causeName, money } from './text.js';
import { hasWeaponSvg, weaponSvg } from './weapons.js';

const CSS = `
.rp { position: absolute; inset: 0; z-index: 3; pointer-events: none; overflow: hidden; }
.rp::before, .rp::after { content: ''; position: absolute; left: 0; right: 0; height: 11vh; background: #000; animation: rp-top 0.35s ease-out both; }
.rp::before { top: 0; } .rp::after { bottom: 0; animation-name: rp-bottom; }
@keyframes rp-top { from { transform: translateY(-100%); } } @keyframes rp-bottom { from { transform: translateY(100%); } }
.rp-tag { position: absolute; z-index: 1; top: 3.2vh; left: 3rem; font: 1.5rem/1.2 var(--display); letter-spacing: 0.08em; color: var(--cream); display: flex; align-items: center; gap: 0.7rem; }
.rp-tag i { width: 0.9rem; height: 0.9rem; border-radius: 50%; background: var(--rust); animation: rp-blink 1s steps(2) infinite; } @keyframes rp-blink { 50% { opacity: 0.15; } }
.rp-skip { position: absolute; z-index: 1; top: 3.4vh; right: 3rem; color: var(--muted); font-size: 1.1rem; }
.rp-skip kbd { font: inherit; color: var(--cream); border: 0.1rem solid var(--muted); border-radius: 0.25rem; padding: 0.05rem 0.5rem; margin-right: 0.4rem; }
.rp-card { position: absolute; left: 3rem; bottom: 13.5vh; display: flex; flex-direction: column; align-items: flex-start; gap: 0.35rem; animation: rp-in 0.45s 0.15s cubic-bezier(0.2, 1.3, 0.4, 1) both; text-shadow: var(--outline); }
@keyframes rp-in { from { opacity: 0; transform: translateX(-3rem); } }
.rp-title { font: 3.4rem/1 var(--display); color: var(--ink); background: var(--sun); padding: 0.3rem 1rem 0.35rem; transform: rotate(-1.2deg); text-shadow: none; box-shadow: var(--drop); }
.rp-who { font: 2.3rem/1.15 var(--display); display: flex; align-items: center; gap: 0.9rem; } .rp-who span { max-width: 22rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rp-who svg { height: 1.9rem; width: 5.6rem; color: var(--cream); } .rp-who em { font-style: normal; color: var(--muted); }
.rp-what { font-size: 1.35rem; font-weight: 700; } .rp-what b { color: var(--sun); }
#ui.rp-on :is(.hud, .killfeed, .popups, .streak-callout, .click-hint, .banner, .gm > *) { visibility: hidden !important; }
`;
const TITLES = { final: 'ROZHODUJÍCÍ TREFA', last: 'POSLEDNÍ TREFA', kill: 'TREFA KOLA', multi: 'JEDNOU RANOU VÍC', flip: 'KOTRMELEC KOLA', sale: 'KŠEFT KOLA' };
export const replayTitle = (m) => (m.k === 'multi' ? { 2: 'DVOJITÝ ZÁSAH', 3: 'TROJITÝ ZÁSAH', 4: 'ČTYŘNÁSOBNÝ ZÁSAH' }[m.n] ?? `SÉRIE: ${m.n} ZÁSAHŮ` : (m.k === 'final' || m.k === 'last' || m.k === 'kill') && (m.by == null || m.by === m.id) ? m.k === 'final' ? 'ROZHODUJÍCÍ KIKS' : 'KIKS KOLA' : TITLES[m.k] ?? TITLES.kill);
/** [text, bold?] pieces of the second line. */
export function replayWhat(m) {
  if (m.k === 'sale') return [['Výkup zaplatil '], [money(m.money), true]];
  if (m.k === 'flip') return [['Kachnomobil jde na střechu']];
  const list = [], cause = m.w ? causeName(m.w) : null;
  if (cause) list.push([cause]);
  if (m.d >= 8) list.push([`${list.length ? ' · ' : ''}`], [`${m.d} m`, true]);
  if (m.head) list.push([`${list.length ? ' · ' : ''}do hlavy`]);
  return list;
}

/** Adds ui.replay(moment | null). players() = the list of `R`, for the colours. */
export function installReplay(ui, root, players) {
  document.head.append(el('style', null, CSS));
  const title = el('div', 'rp-title'), who = el('div', 'rp-who'), what = el('div', 'rp-what');
  const node = el('div', 'rp', el('div', 'rp-tag', el('i'), 'ZPOMALENÝ ZÁZNAM'), el('div', 'rp-skip', el('kbd', null, 'Mezerník'), 'přeskočit'), el('div', 'rp-card', title, who, what));
  const name = (id, text) => {
    const s = el('span', null, String(text ?? ''));
    s.style.color = colorOf(players().find((p) => p.id === id)?.team) ?? 'var(--cream)';
    return s;
  };
  ui.replay = (m) => {
    root.classList.toggle('rp-on', !!m);
    if (!m) { node.remove(); return; }
    setText(title, replayTitle(m));
    const alone = m.by == null || m.by === m.id, art = m.w && hasWeaponSvg(m.w) ? weaponSvg(m.w) : m.w || m.k === 'flip' ? el('em', null, '▸') : '';
    const list = [];
    if (!alone) list.push(name(m.by, m.byName));
    if (m.id != null && (m.name || m.k !== 'flip')) { if (!alone) list.push(art); list.push(name(m.id, m.name)); }
    who.replaceChildren(...list);
    what.replaceChildren(...replayWhat(m).map(([text, bold]) => el(bold ? 'b' : 'span', null, text)));
    root.append(node); // starts the animations again
  };
}
