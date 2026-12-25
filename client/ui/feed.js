// Transient messages: kill feed, popups, toasts, banners and chat.
import { TEAM_COLORS } from '../../shared/defs.js';
import { el, replay } from './dom.js';
import { causeName } from './text.js';

const KILL_LIFE = 6000;
const TOAST_LIFE = 3500;
const CHAT_LIFE = 9000;

function addTransient(list, node, max, life) {
  list.append(node);
  while (list.children.length > max) list.firstElementChild.remove();
  setTimeout(() => {
    node.classList.add('fading');
    setTimeout(() => node.remove(), 400);
  }, life);
}

const teamName = (name, team) => {
  const node = el('b', 'kill-name', name);
  if (TEAM_COLORS[team]) node.style.color = TEAM_COLORS[team];
  return node;
};

export function createFeed(emit) {
  const kills = el('ul', 'killfeed');
  const popups = el('ul', 'popups');
  const toasts = el('ul', 'toasts');

  const bannerTitle = el('div', 'banner-title');
  const bannerSub = el('div', 'banner-sub');
  const banner = el('div', 'banner', bannerTitle, bannerSub);
  banner.hidden = true;
  let bannerTimer = 0;

  const log = el('ul', 'chat-log');
  const input = el('input', 'field chat-input');
  input.maxLength = 120;
  input.placeholder = 'Napiš něco klukům… (Enter odešle, Esc zavře)';
  input.autocomplete = 'off';
  input.hidden = true;
  const chat = el('div', 'chat', log, input);

  const closeChat = () => {
    input.value = '';
    input.hidden = true;
    input.blur();
    chat.classList.remove('open');
  };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.isComposing) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      const message = input.value.trim();
      if (message) emit('chat', { m: message });
      closeChat();
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      closeChat();
    }
  });
  input.addEventListener('blur', () => {
    if (!input.hidden) closeChat();
  });

  return {
    kills, popups, toasts, banner, chat,
    openChat() {
      input.hidden = false;
      chat.classList.add('open');
      input.focus();
    },
    closeChat,
    addChat({ name, m, team }) {
      addTransient(log, el('li', null, teamName(`${name}: `, team), el('span', null, m)), 6, CHAT_LIFE);
    },
    kill({ by, victim, weapon, byTeam, team }) {
      const cause = causeName(weapon);
      const row = el('li', null,
        by ? teamName(by, byTeam) : null,
        el('span', 'kill-cause', cause ? `[${cause}]` : '☠'),
        teamName(victim, team));
      addTransient(kills, row, 5, KILL_LIFE);
    },
    popup(text) {
      addTransient(popups, el('li', null, text), 4, 1600);
    },
    toast(text, kind = 'info') {
      addTransient(toasts, el('li', `toast-${kind}`, text), 3, TOAST_LIFE);
    },
    showBanner(title, sub = '', ms = 3000) {
      bannerTitle.textContent = title;
      bannerSub.textContent = sub;
      banner.hidden = false;
      replay(banner, 'show');
      clearTimeout(bannerTimer);
      bannerTimer = setTimeout(() => { banner.hidden = true; }, ms);
    },
    clear() {
      for (const list of [kills, popups, toasts, log]) list.replaceChildren();
      clearTimeout(bannerTimer);
      banner.hidden = true;
      closeChat();
    },
  };
}
