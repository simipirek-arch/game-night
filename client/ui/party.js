// The leaderboard of the party (a tab of the lobby): everybody's sums, also of friends who are not here today. The cards come from other
// players, so names are only ever set as text and numbers are checked in shared/profile.js.
import { HATS } from '../../shared/hats.js';
import { el, button, setClass } from './dom.js';
import { avatarArt } from './art.js';
import { loadName } from './settings.js';

export const num = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ' ');
export const km = (m) => (m < 1000 ? `${m} m` : `${(m / 1000).toFixed(m < 100000 ? 1 : 0).replace('.', ',')} km`);
export const hours = (s) => (s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round(s % 3600 / 60)} min`);

/** [key of the card, icon, title, value as text, unit of the sum of all or null] */
const CATEGORIES = [
  ['won', '🏆', 'Věčný vítěz', (v) => `${num(v)}×`, 'výher'],
  ['soldValue', '💰', 'Král tržnice', (v) => `${num(v)} $`, 'utrženo'],
  ['kills', '🏹', 'Metla revíru', num, 'zářezů'],
  ['deaths', '🪦', 'Hrobníkův kámoš', (v) => `${num(v)}×`, 'pohřbů'],
  ['stolen', '🧤', 'Kleptoman', num, 'krádeží'],
  ['eaten', '🍽️', 'Bezedný žaludek', num, 'snědeno'],
  ['quacks', '🦆', 'Hlavní kvákal', (v) => `${num(v)}×`, 'zakvákání'],
  ['way', '👟', 'Toulavé boty', km, 'cesty'],
  ['longest', '🔭', 'Vidí do Rakouska', (v) => `${v} m`, null],
  ['revives', '🚑', 'Vesnický doktor', num, 'zachráněných'],
  ['awards', '🎖️', 'Generál', num, 'ocenění'],
  ['time', '🛋️', 'Nemá co dělat', hours, 'života'],
  ['hats', '🎩', 'Parádník', (v) => `${v} z ${HATS.length}`, null],
];
const day = (at) => { const d = new Date(at); return at ? `naposledy ${d.getDate()}. ${d.getMonth() + 1}.` : ''; };

export function createParty(store) {
  let here = new Set(), key = 'won', shown = false;
  const chips = el('div', 'party-chips'), title = el('div', 'party-title'), list = el('ol', 'party-list'), foot = el('div', 'party-foot');
  const node = el('div', 'help-pane party-pane', chips, title, list, foot);
  const buttons = CATEGORIES.map(([id, icon, name]) => { const b = button('party-chip', icon, () => { key = id; paint(); }); b.title = name; b.setAttribute('aria-label', name); chips.append(b); return [id, b]; });

  function paint() {
    if (!shown) return;
    const [, icon, name, text, unit] = CATEGORIES.find(([id]) => id === key);
    for (const [id, b] of buttons) setClass(b, 'active', id === key);
    title.replaceChildren(el('b', null, `${icon} ${name}`));
    const people = [{ ...store.card(), name: loadName() || 'Já', me: true }, ...store.friends().map((f) => ({ ...f, away: !here.has(f.id) }))];
    people.sort((a, b) => (b[key] ?? 0) - (a[key] ?? 0) || (b.matches ?? 0) - (a.matches ?? 0));
    list.replaceChildren(...people.map((p, i) => el('li', `party-row${p.me ? ' me' : ''}${p.away ? ' away' : ''}`,
      el('span', 'party-rank', i === 0 && p[key] ? '🥇' : i === 1 && p[key] ? '🥈' : i === 2 && p[key] ? '🥉' : `${i + 1}.`),
      avatarArt(p.name, 'player-avatar'),
      el('span', 'party-who', el('b', null, p.name), el('small', null, `zápasy: ${num(p.matches ?? 0)}${p.away ? ` · ${day(p.at)}` : ''}`)),
      el('b', 'party-value', text(p[key] ?? 0)))));
    const sum = people.reduce((n, p) => n + (p[key] ?? 0), 0);
    foot.replaceChildren(people.length === 1 ? 'Zatím jsi tu sám. Kámoši se přidají, jakmile přijdou do lobby.' : unit ? `Celá parta dohromady: ${text(sum)} ${unit}` : 'Zapamatuje si i ty, kdo tu dnes nejsou.');
  }
  store.onChange(paint);
  return { node, show(on) { shown = on; paint(); }, cards(list) { here = store.meet(list); paint(); } };
}
