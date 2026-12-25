// Animal picker, keys 1-5.
import { ANIMALS } from '../../shared/defs.js';
import { el, button, setText, setClass, setShown } from './dom.js';
import { money } from './text.js';

const MAX = { hp: 340, speed: 13.5, dmg: 55 };

const statBar = (label, value, max, text) => {
  const fill = el('i');
  fill.style.transform = `scaleX(${Math.min(1, value / max).toFixed(3)})`;
  return el('div', 'stat', el('span', null, label), el('div', 'bar', fill), el('b', null, String(text ?? value)));
};

export function createSpecies(emit, close) {
  let current = null;
  const cards = Object.entries(ANIMALS).map(([id, a], i) => {
    const node = button('species-card', '', () => choose(id));
    const traits = [a.fly ? 'Létá' : null, a.carry ? 'Unese úlovek' : null].filter(Boolean);
    node.append(
      el('kbd', null, String(i + 1)),
      el('div', 'species-icon', a.icon),
      el('h3', null, a.name),
      el('p', 'species-desc', a.desc),
      el('div', 'stats',
        statBar('Zdraví', a.hp, MAX.hp),
        statBar('Rychlost', a.sprint, MAX.speed),
        statBar('Útok', a.atk.dmg, MAX.dmg)),
      el('div', 'species-moves',
        el('div', null, el('em', null, 'LMB'), a.atk.name),
        el('div', null, el('em', null, 'RMB'), a.ability.name),
        el('div', null, el('em', null, 'E'), a.special.name)),
      el('p', 'species-special', a.special.desc),
      el('div', 'species-traits', traits.join(' · ')),
      el('div', 'species-value', `Cena pro lovce ${money(a.value)}`),
    );
    return { id, node };
  });

  const status = el('div', 'species-status');
  const node = el('div', 'modal species',
    el('h2', null, 'Za koho dneska budeš?'),
    status,
    el('div', 'species-row', ...cards.map((c) => c.node)),
    button('btn-secondary species-ok', 'Beru to (N)', close),
  );
  node.hidden = true;

  let info = {};

  function paint() {
    for (const card of cards) setClass(card.node, 'selected', card.id === current);
  }

  function choose(id) {
    current = id;
    paint();
    emit('species', { s: id });
  }

  return {
    node,
    refresh(next = {}) {
      info = next;
      if (next.current) current = next.current;
      paint();
    },
    /** now: server time, used for the respawn countdown. */
    tick(now) {
      const wait = Math.ceil(((info.respawnAt ?? 0) - now) / 1000);
      const parts = [];
      if (wait > 0) parts.push(`Oživneš za ${wait} s`);
      if (info.lives !== undefined) parts.push(`Zbývající životy: ${info.lives}`);
      setShown(status, parts.length > 0);
      setText(status, parts.join(' · '));
    },
    key(e) {
      const match = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      const card = match && cards[Number(match[1]) - 1];
      if (card) choose(card.id);
      return !!card;
    },
  };
}
