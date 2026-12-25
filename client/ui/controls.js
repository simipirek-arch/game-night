// Keyboard overview used in the lobby and in the pause menu.
import { el } from './dom.js';
import { CONTROLS } from './text.js';

const group = (title, rows) => el('div', 'keys-group',
  el('h4', null, title),
  el('dl', 'keys', ...rows.flatMap(([key, action]) => [el('dt', null, el('kbd', null, key)), el('dd', null, action)])),
);

export const controlsList = () => el('div', 'controls',
  group('Všichni', CONTROLS.common),
  el('div', 'keys-column', group('Lovec', CONTROLS.hunter), group('Zvěř', CONTROLS.animal)),
);
