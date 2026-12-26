// The result over the podium: cards of the awards, names of the best three, the table of the mode beside them. Wraps ui.matchEnd.
import { colorOf } from '../../shared/defs.js';
import { awardText, chooseAwards } from '../../shared/awards.js';
import { el, setShown } from './dom.js';

const CSS = `
.fin { position: absolute; inset: 0; pointer-events: none; z-index: 4; }
#ui.fin-on::before { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, transparent 38%, rgb(22 15 10 / 0.72) 62%), linear-gradient(0deg, rgb(22 15 10 / 0.9) 8%, transparent 36%), linear-gradient(180deg, rgb(22 15 10 / 0.75), transparent 18%); }
.fin-cards { position: absolute; left: 1.2rem; right: 1.2rem; bottom: 1rem; display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.6rem; }
.fin-card { display: flex; align-items: center; gap: 0.7rem; min-width: 0; height: 5.35rem; padding: 0.35rem 0.8rem 0.35rem 0.6rem; background: var(--wood); border: 0.14rem solid var(--line); border-left: 0.35rem solid var(--who, var(--sun)); border-radius: 0.35rem; box-shadow: var(--drop); animation: fin-fly 0.6s cubic-bezier(0.2, 1.25, 0.35, 1) both; }
.fin-card.me { background: #4d351d; }
@keyframes fin-fly { from { opacity: 0; transform: translate(var(--from, -40vw), 30vh) rotate(var(--turn, -18deg)) scale(1.3); } }
.fin-icon { font-size: 2.5rem; line-height: 1; flex: none; width: 3rem; text-align: center; }
.fin-text { min-width: 0; display: flex; flex-direction: column; gap: 0.08rem; }
.fin-text b { font: 400 1.3rem/1.1 var(--display); color: var(--sun); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fin-text i { font: 400 1.05rem/1.15 var(--display); color: var(--who); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fin-text span { font-size: 0.92rem; line-height: 1.18; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.fin-name { position: absolute; left: 0; top: 0; width: 13rem; margin-left: -6.5rem; text-align: center; text-shadow: var(--outline); will-change: transform; }
.fin-name b { display: block; font: 400 1.45rem/1.1 var(--display); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .fin-name span { font: 400 1.1rem/1.1 var(--display); color: var(--cream); }
#ui.fin-on .matchend { background: none; padding: 1rem 1.2rem; display: block; }
#ui.fin-on .end-left { display: none; } #ui.fin-on .end-body { display: block; }
#ui.fin-on .end-head { position: absolute; left: 1.2rem; top: 0.9rem; width: 50vw; text-align: left; display: flex; align-items: baseline; gap: 1.4rem; flex-wrap: wrap; }
#ui.fin-on .winner { font-size: 2.6rem; } #ui.fin-on .end-tables { position: absolute; right: 1.2rem; top: 1rem; width: 41rem; box-shadow: var(--drop); }
#ui.fin-on .end-foot { position: absolute; right: 1.2rem; width: 41rem; bottom: 13.4rem; min-height: 0; flex-direction: row; justify-content: space-between; gap: 1rem; }
#ui.fin-on .end-foot .btn-huge { font-size: 1.5rem; padding: 0.4rem 1.4rem; } #ui.fin-on .end-countdown { font-size: 1rem; }
#ui.fin-on .gm-board.end { background: none; display: block; }
#ui.fin-on .gm-board.end .gm-card { position: absolute; right: 1.2rem; top: 1rem; width: 44rem; min-width: 0; max-height: calc(100vh - 14.6rem); padding: 0.7rem 1rem; gap: 0.45rem; overflow: hidden; }
#ui.fin-on .gm-card h2 { font-size: 1.9rem; line-height: 1.05; } #ui.fin-on .gm-card p { font-size: 1rem; } #ui.fin-on .gm-card table { font-size: 1rem; } #ui.fin-on .gm-card :is(th, td) { padding: 0.2rem 0.45rem; }
#ui.fin-on .gm-stats { gap: 0.4rem; flex-wrap: nowrap; } #ui.fin-on .gm-stats div { padding: 0.2rem 0.6rem; font-size: 0.8rem; white-space: nowrap; } #ui.fin-on .gm-stats b { font-size: 1.25rem; }
#ui.fin-on :is(.gm-pick, .hud, .killfeed, .popups, .streak-callout, .chat, .banner, .click-hint) { visibility: hidden; }
@media (prefers-reduced-motion: reduce) { .fin-card { animation-duration: 0.01s; } }
`;
const byPoints = (a, b) => b.pts - a.pts || b.kills - a.kills || a.deaths - b.deaths || a.id - b.id;
/** The three for the podium: in a team match, too, the best of all. */
export const bestOf = (R) => [...R.players].sort(byPoints);

/** podium() = {active, labels()} of the running game or null. */
export function installFinale(ui, root, podium) {
  document.head.append(el('style', null, CSS));
  const cards = el('div', 'fin-cards'), names = [0, 1, 2].map(() => el('div', 'fin-name')), node = el('div', 'fin', ...names, cards);
  node.hidden = true;
  root.append(node);
  const { matchEnd, screen, hud } = ui;
  let shown = false, key = null;
  const show = (on) => { shown = on; root.classList.toggle('fin-on', on); node.hidden = !on; if (!on) key = null; };

  ui.matchEnd = (R, id) => {
    matchEnd(R, id);
    if (!R || !podium()?.active) { show(false); return; }
    const best = bestOf(R), stats = R.matchStats ?? {};
    show(true);
    names.forEach((n, i) => {
      const p = best[i];
      n.hidden = !p;
      if (!p) return;
      const name = el('b', null, String(p.name));
      name.style.color = colorOf(p.team);
      n.replaceChildren(name, el('span', null, `${p.pts} b.`));
    });
    const list = chooseAwards(stats, best.map((p) => p.id)), next = JSON.stringify(list);
    if (next === key) return;
    key = next;
    cards.replaceChildren(...list.map((a, i) => {
      const { icon, name, text } = awardText(a, stats), p = R.players.find((q) => q.id === a.id);
      const card = el('div', p.id === id ? 'fin-card me' : 'fin-card', el('div', 'fin-icon', icon), el('div', 'fin-text', el('b', null, name), el('i', null, String(p.name)), el('span', null, text)));
      card.style.setProperty('--who', colorOf(p.team));
      card.style.setProperty('--from', `${(i % 2 ? 1 : -1) * (30 + i * 3)}vw`); card.style.setProperty('--turn', `${i % 2 ? 22 : -22}deg`);
      card.style.animationDelay = `${0.5 + i * 0.22}s`;
      return card;
    }));
  };
  ui.hud = (state) => {
    hud(state);
    if (!shown) return;
    if (state.R.phase !== 'matchEnd') { show(false); return; }
    const at = podium()?.active ? podium().labels() : [];
    names.forEach((n, i) => { const l = at[i]; if (l) n.style.transform = `translate(${(l.x * window.innerWidth).toFixed(1)}px, ${(l.y * window.innerHeight).toFixed(1)}px)`; });
  };
  ui.screen = (name) => { if (name !== 'game') show(false); screen(name); };
}
