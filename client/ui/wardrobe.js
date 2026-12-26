// The wardrobe: hats with what unlocks them and a figure that turns, the own statistics, and the code for another computer.
// A window over the title screen and the lobby.
import { ANIMALS, MAPS, MODES, WEAPONS, ANIMAL_WEAPONS } from '../../shared/defs.js';
import { HATS, progress } from '../../shared/hats.js';
import { COSMETICS } from '../render/models/cosmetics.js';
import { el, button, setClass, setShown, setText } from './dom.js';
import { hours, km, num } from './party.js';
import { loadName } from './settings.js';
import { createPreview } from './wardrobePreview.js';

const NAMES = new Map(COSMETICS.map((c) => [c.id, c.name]));
export const hatName = (id) => NAMES.get(id) ?? id;
const amount = (stat, n) => (stat === 'way' ? km(n) : stat.endsWith('S') && stat !== 'airS' ? hours(n) : stat === 'airS' ? `${n} s` : num(n));

export function createWardrobe(root, store) {
  let kind = 'hunter', species = 'duck', tried = null, preview = null, broken = false, tab = 'hats';
  const canvas = () => { const c = document.createElement('canvas'); c.className = 'wd-canvas'; return c; };
  let view = canvas();

  const kinds = [['hunter', '🎯 Lovec'], ['animal', '🐾 Zvíře']].map(([id, text]) => [id, button('help-tab', text, () => { kind = id; tried = null; paint(); })]);
  const animals = Object.entries(ANIMALS).map(([id, a]) => { const b = button('party-chip', a.icon, () => { species = id; paint(); }); b.title = a.name; return [id, b]; });
  const animalRow = el('div', 'wd-animals', ...animals.map(([, b]) => b));
  const stage = el('div', 'wd-stage', view), hatTitle = el('b'), hatNote = el('span');
  const caption = el('div', 'wd-caption', hatTitle, hatNote);
  const grid = el('div', 'wd-grid');
  const hatsPane = el('div', 'wd-hats', el('div', 'wd-left', el('div', 'help-tabs', ...kinds.map(([, b]) => b)), stage, animalRow, caption), grid);

  const statsPane = el('div', 'wd-stats'), numbers = el('dl', 'wd-numbers'), rows = el('ul', 'wd-last');
  const code = el('textarea', 'field wd-code'), said = el('span', 'wd-said');
  code.spellcheck = false; code.placeholder = 'Sem vlož kód z jiného počítače'; code.setAttribute('aria-label', 'Kód profilu');
  const say = (text, bad) => { setText(said, text); setClass(said, 'bad', !!bad); };
  const move = el('div', 'wd-move', el('h3', null, 'Měníš počítač?'), el('p', null, 'Na starém ulož kód (pošli si ho třeba do zpráv), na novém ho vlož a načti.'), code,
    el('div', 'wd-buttons',
      button('btn-secondary', 'Uložit kód', async () => { code.value = store.export(); code.select(); try { await navigator.clipboard.writeText(code.value); say('Kód je ve schránce.'); } catch { say('Označeno, zkopíruj Ctrl+C.'); } }),
      button('btn-primary', 'Načíst kód', () => { if (!code.value.trim()) { say('Nejdřív sem vlož kód.', true); return; } if (store.import(code.value)) { say('Hotovo, profil je tady.'); code.value = ''; } else say('Tenhle kód je neúplný nebo poškozený.', true); })), said);
  statsPane.append(el('div', 'wd-col', el('h3', null, 'Celkem'), numbers), el('div', 'wd-col', el('h3', null, 'Poslední zápasy'), rows), el('div', 'wd-col', move));

  const tabs = [['hats', '🎩 Šatník'], ['stats', '📊 Moje statistiky']].map(([id, text]) => [id, button('help-tab', text, () => { tab = id; paint(); })]);
  const node = el('div', 'wd', el('div', 'wd-box', el('div', 'wd-head', ...tabs.map(([, b]) => b), button('btn-ghost', 'Zavřít ✕', () => api.close())), hatsPane, statsPane));
  node.hidden = true;
  node.addEventListener('mousedown', (e) => { if (e.target === node) api.close(); });
  window.addEventListener('keydown', (e) => { if (!node.hidden && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); api.close(); } }, true);
  root.append(node);

  const current = () => store.wearing()[kind === 'hunter' ? 0 : 1];
  function figure() {
    if (broken) return;
    try {
      preview ??= createPreview(view);
      preview.show(kind === 'hunter' ? 'hunter' : species, loadName() || 'Franta', tried ?? current());
      preview.start();
    } catch (e) { broken = true; console.warn('wardrobe:', e.message); stage.replaceChildren(el('p', 'wd-nogl', 'Náhled se nepodařilo zobrazit, vybírat můžeš i bez něj.')); }
  }

  function card(h, t, on, fresh) {
    const p = progress(h, t), b = button(`wd-card${on === h.id ? ' on' : ''}${p.done ? '' : ' locked'}${tried === h.id ? ' tried' : ''}`, '', () => {
      if (p.done) { tried = null; store.wear(kind, on === h.id ? null : h.id); } else { tried = tried === h.id ? null : h.id; paint(); }
    });
    b.dataset.hat = h.id;
    const fill = el('i');
    fill.style.transform = `scaleX(${(p.have / p.goal).toFixed(3)})`;
    b.append(...[el('span', 'wd-icon', h.icon), el('span', 'wd-text', el('b', null, hatName(h.id)),
      p.done ? el('small', null, on === h.id ? '✔ Máš na sobě' : h.need ? 'Odemčeno' : 'Od začátku') : el('small', null, h.need[2]),
      p.done ? null : el('span', 'wd-bar', fill, el('em', null, `${amount(h.need[0], p.have)} / ${amount(h.need[0], p.goal)}`))),
    fresh.has(h.id) ? el('span', 'wd-new', 'NOVÉ') : p.done ? null : el('span', 'wd-lock', '🔒')].filter(Boolean));
    return b;
  }

  let fresh = new Set();
  function paint() {
    if (node.hidden) return;
    for (const [id, b] of tabs) setClass(b, 'active', id === tab);
    setShown(hatsPane, tab === 'hats'); setShown(statsPane, tab === 'stats');
    const t = store.totals();
    if (tab === 'hats') {
      for (const [id, b] of kinds) setClass(b, 'active', id === kind);
      for (const [id, b] of animals) setClass(b, 'active', id === species);
      setShown(animalRow, kind === 'animal');
      const on = current(), shown = tried ?? on, top = grid.scrollTop, list = HATS.filter((h) => h.for === 'both' || h.for === kind);
      grid.replaceChildren(...[...list.filter((h) => progress(h, t).done), ...list.filter((h) => !progress(h, t).done)].map((h) => card(h, t, on, fresh)));
      grid.scrollTop = top;
      setText(hatTitle, shown ? hatName(shown) : 'Bez čepice');
      setText(hatNote, tried ? 'Jen na zkoušku, ještě zamčeno' : on ? 'Klikni na ni znovu a sundáš ji' : 'Vyber si něco na hlavu');
      figure();
    } else { preview?.stop(); stats(t); }
  }
  function stats(t) {
    const list = [['Dohrané zápasy', num(t.matches)], ['Výhry', `${num(t.won)}${t.won ? ` (${Object.entries(t.wins).map(([m, n]) => `${MODES[m].name} ${n}`).join(', ')})` : ''}`], ['Čas ve hře', hours(t.time)], ['Skolení soupeři', num(t.kills)], ['Divoká zvěř', num(t.wildKills)],
      ['Smrti', num(t.deaths)], ['Na zemi', `${num(t.downs)}×`], ['Zvednutí parťáci', num(t.revives)], ['Prodáno za', `${num(t.soldValue)} $`], ['Ukradeno z korby', num(t.stolen)], ['Cesta', km(t.way)], ['Nejdelší zásah', `${t.longest} m`], ['Ocenění', num(t.awards)],
      ['Oblíbená zbraň', t.gun ? (WEAPONS[t.gun] ?? ANIMAL_WEAPONS[t.gun])?.name ?? 'Kopanec' : '–'], ['Oblíbené zvíře', t.animal ? `${ANIMALS[t.animal].icon} ${ANIMALS[t.animal].name}` : '–']];
    numbers.replaceChildren(...list.flatMap(([name, value]) => [el('dt', null, name), el('dd', null, value)]));
    const last = store.last();
    rows.replaceChildren(...(last.length ? last.map((r) => { const d = new Date(r.at); return el('li', r.won ? 'won' : null, el('b', null, r.won ? '🏆' : r.end ? '·' : '🚪'), el('span', null, `${d.getDate()}. ${d.getMonth() + 1}. · ${MODES[r.mode].name} · ${MAPS[r.map]?.name ?? '?'}`), el('small', null, `${num(r.kills)} zářezů, ${num(r.money)} $, ${hours(r.time)}`)); }) : [el('li', 'none', 'Zatím nic. Tak honem do lesa!')]));
  }
  store.onChange(paint);

  const api = {
    node,
    open(which = 'hats') { tab = which; tried = null; fresh = new Set(store.unseen()); node.hidden = false; say(''); paint(); store.see(); },
    close() { node.hidden = true; preview?.stop(); },
    /** Before a match: gives the graphics memory and the context back. */
    release() {
      api.close();
      if (!preview) return;
      preview.dispose(); preview = null;
      const old = view; view = canvas(); old.replaceWith(view); // a lost context does not come back on the same canvas
    },
  };
  return api;
}
