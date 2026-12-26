// Title screen: player name with live name-hash avatar preview, create a lobby or join by code / invite link.
import { el, button, setShown, setText } from './dom.js';
import { avatarArt, backdrop, duckArt } from './art.js';
import { loadName, saveName } from './settings.js';

const NICKNAMES = ['Kačer', 'Lesník', 'Šiška', 'Brok', 'Pytlák', 'Bažant', 'Jezevec'];

export function createHome(emit, wardrobeButton) {
  const nameInput = el('input', 'field');
  nameInput.maxLength = 16;
  nameInput.placeholder = 'Třeba Franta';
  nameInput.value = loadName();
  nameInput.autocomplete = 'off';
  nameInput.spellcheck = false;

  const avatarWrap = el('div', 'home-avatar');
  const updateAvatar = () => {
    const sample = nameInput.value.trim() || 'Franta';
    avatarWrap.replaceChildren(avatarArt(sample, 'home-avatar-svg'));
  };
  updateAvatar();
  nameInput.addEventListener('input', updateAvatar);

  const playerName = () => {
    let name = nameInput.value.trim().slice(0, 16);
    if (!name) {
      name = `${NICKNAMES[Math.floor(Math.random() * NICKNAMES.length)]} ${Math.floor(Math.random() * 90) + 10}`;
      nameInput.value = name;
      updateAvatar();
    }
    saveName(name);
    return name;
  };

  const codeInput = el('input', 'field code-field');
  codeInput.maxLength = 12;
  codeInput.placeholder = 'KÓD';
  codeInput.autocomplete = 'off';
  codeInput.spellcheck = false;

  let linkRoom = null;
  let busy = false;
  const create = () => { if (!busy) emit('create', { name: playerName() }); };
  const join = () => {
    if (busy) return;
    const room = linkRoom ?? codeInput.value.trim().toUpperCase();
    if (room) emit('join', { name: playerName(), room });
    else codeInput.focus();
  };

  const invite = el('div', 'invite');
  const joinLinkButton = button('btn-primary btn-huge', 'Připojit se', join);
  const inviteBox = el('div', 'invite-box', invite, joinLinkButton);
  const createButton = button('btn-primary btn-huge', 'Založit lobby', create);
  const joinRow = el('div', 'join-row', codeInput, button('btn-secondary', 'Připojit se', join));
  const joinBox = el('div', 'join-box', el('div', 'label', 'Máš kód od kámoše?'), joinRow);
  const ownButton = button('btn-ghost', 'Radši založit vlastní lobby', create);

  nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') (linkRoom ? join : create)();
  });
  codeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') join();
  });

  const status = el('p', 'home-status');
  status.setAttribute('role', 'status');
  status.hidden = true;

  const node = el('section', 'screen home',
    backdrop(),
    el('div', 'home-card',
      el('div', 'home-badge', 'LOVECKÁ SEZÓNA · 2–8 HRÁČŮ'),
      duckArt('logo-duck'),
      el('h1', 'logo', el('span', null, 'Boyzzz'), el('span', null, 'Game Night')),
      el('p', 'tagline', 'Lovci, pickup a hodně naštvaná zvěř.'),
      el('label', 'name-row',
        el('span', 'label', 'Tvoje přezdívka'),
        el('div', 'name-input-wrap', avatarWrap, nameInput),
      ),
      status,
      inviteBox,
      createButton,
      joinBox,
      ownButton,
    ),
    wardrobeButton,
  );

  function setRoom(code) {
    linkRoom = code ? String(code).toUpperCase() : null;
    setShown(inviteBox, !!linkRoom);
    setShown(createButton, !linkRoom);
    setShown(joinBox, !linkRoom);
    setShown(ownButton, !!linkRoom);
    if (linkRoom) setText(invite, `Kámoši tě zvou do lobby ${linkRoom}`);
  }
  setRoom(null);

  /** text = null: nothing to say. kind 'busy' = connecting (the buttons rest), 'error' = why it did not work. */
  function setStatus(text, kind = 'busy') {
    busy = !!text && kind === 'busy';
    setText(status, text ?? '');
    setShown(status, !!text);
    status.classList.toggle('error', kind === 'error');
    for (const b of node.querySelectorAll('button')) b.disabled = busy;
  }

  return { node, setRoom, setStatus };
}
