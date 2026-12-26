// Transient messages: kill feed (with weapon SVG silhouettes), popups, streak callouts, toasts, banners and chat.
import { ANIMALS, TEAM_COLORS } from '../../shared/defs.js';
import { el, replay } from './dom.js';
import { weaponSvg } from './weapons.js';
import { causeName, streakCallout } from './text.js';

const KILL_LIFE = 6500;
const TOAST_LIFE = 3500;
const CHAT_LIFE = 9000;
const STREAK_LIFE = 2600;

function addTransient(list, node, max, life) {
  list.append(node);
  while (list.children.length > max) list.firstElementChild.remove();
  setTimeout(() => {
    node.classList.add('fading');
    setTimeout(() => node.remove(), 400);
  }, life);
}

const teamName = (name, team) => {
  const node = el('b', 'kill-name');
  node.textContent = String(name ?? '');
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

  const streakCount = el('span', 'streak-num');
  const streakTitle = el('b', 'streak-title');
  const streakSub = el('small', 'streak-sub');
  const streak = el('div', 'streak-callout', streakCount, el('div', 'streak-text', streakTitle, streakSub));
  streak.hidden = true;
  let streakTimer = 0;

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
    kills, popups, toasts, banner, streak, chat,
    openChat() {
      input.hidden = false;
      chat.classList.add('open');
      input.focus();
    },
    closeChat,
    addChat({ name, m, team }) {
      const msg = el('span');
      msg.textContent = String(m ?? '');
      addTransient(log, el('li', null, teamName(`${name}: `, team), msg), 6, CHAT_LIFE);
    },
    kill({ by, victim, weapon, byTeam, team, head, headshot }) {
      const cause = causeName(weapon);
      const isHead = !!(head || headshot);
      const iconId = ANIMALS[weapon] ? 'natural' : weapon;
      const svgIcon = iconId ? weaponSvg(iconId, 'kill-svg') : null;
      const causeNode = svgIcon
        ? el('span', `kill-cause kill-cause-svg${isHead ? ' is-head' : ''}`, svgIcon, isHead ? el('span', 'kill-head', '◎') : null)
        : el('span', 'kill-cause', cause ? `[${cause}]` : '☠');
      if (cause) causeNode.title = cause;
      const row = el('li', isHead ? 'kill-headshot' : null,
        by ? teamName(by, byTeam) : null,
        causeNode,
        teamName(victim, team));
      addTransient(kills, row, 5, KILL_LIFE);
    },
    popup(text) {
      const li = el('li');
      li.textContent = String(text ?? '');
      addTransient(popups, li, 4, 1600);
    },
    toast(text, kind = 'info') {
      const li = el('li', `toast-${kind}`);
      li.textContent = String(text ?? '');
      addTransient(toasts, li, 3, TOAST_LIFE);
    },
    showBanner(title, sub = '', ms = 3000) {
      bannerTitle.textContent = title;
      bannerSub.textContent = sub;
      banner.hidden = false;
      replay(banner, 'show');
      clearTimeout(bannerTimer);
      bannerTimer = setTimeout(() => { banner.hidden = true; }, ms);
    },
    showStreak(count, customLabel) {
      const copy = streakCallout(count);
      if (!copy && !customLabel) return;
      streakCount.textContent = `${count}×`;
      streakTitle.textContent = customLabel ?? copy[0];
      streakSub.textContent = customLabel ? '' : copy[1];
      streak.dataset.tier = count >= 5 ? '5' : String(Math.min(4, count));
      streak.hidden = false;
      replay(streak, 'show');
      clearTimeout(streakTimer);
      streakTimer = setTimeout(() => { streak.hidden = true; }, STREAK_LIFE);
    },
    clear() {
      for (const list of [kills, popups, log]) list.replaceChildren(); // toasts stay: they often say why the screen changes
      clearTimeout(bannerTimer);
      clearTimeout(streakTimer);
      banner.hidden = true;
      streak.hidden = true;
      closeChat();
    },
  };
}
