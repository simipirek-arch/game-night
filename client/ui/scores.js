// Scoreboard (Tab) and the match end screen.
import { TEAM_COLORS } from '../../shared/defs.js';
import { el, button, setText, setShown } from './dom.js';
import { duckArt } from './art.js';
import { TEAM_NAMES, money, clock } from './text.js';

const COLUMNS = [
  ['Body', (p) => p.pts],
  ['Zabití', (p) => p.kills],
  ['Smrti', (p) => p.deaths],
  ['Prodáno', (p) => p.sold],
  ['Peníze', (p) => money(p.money)],
  ['Ping', (p) => p.ping],
];

const byPoints = (a, b) => b.pts - a.pts || b.kills - a.kills || a.deaths - b.deaths;

function teamTable(R, team, myId) {
  const players = R.players.filter((p) => p.team === team).sort(byPoints);
  const rows = players.map((p) => {
    const row = el('tr', p.id === myId ? 'me' : null,
      el('td', 'who', el('span', 'player-name', p.name)),
      ...COLUMNS.map(([, get]) => el('td', null, String(get(p) ?? 0))));
    if (p.st === 'dead' || p.st === 'down') row.classList.add('is-dead');
    return row;
  });
  const table = el('table', 'score-table',
    el('caption', null, el('div', 'team-caption',
      el('span', null, `${TEAM_NAMES[team]} ${R.hunters === team ? '· loví' : '· zvěř'}`),
      el('b', null, String(R.score?.[team] ?? 0)))),
    el('thead', null, el('tr', null, el('th', 'who', 'Hráč'), ...COLUMNS.map(([name]) => el('th', null, name)))),
    el('tbody', null, ...rows));
  table.style.setProperty('--team', TEAM_COLORS[team]);
  return table;
}

export function createScoreboard() {
  const body = el('div', 'board-body');
  const title = el('h2', null);
  const node = el('div', 'modal scoreboard', el('div', 'board', title, body));
  node.hidden = true;
  let signature = '';

  return {
    node,
    render(R, myId) {
      const next = JSON.stringify([R.score, R.round, R.half, R.hunters, R.players, myId]);
      if (next === signature) return;
      signature = next;
      setText(title, `Kolo ${R.round} · ${R.half}. poločas`);
      body.replaceChildren(teamTable(R, 'A', myId), teamTable(R, 'B', myId));
    },
  };
}

/** Funny awards; each goes to the single best player with a non-zero value. */
function awards(players) {
  const list = [
    ['🔫', 'Masový vrah', (p) => p.kills, (v) => `${v}× zabil`],
    ['🛒', 'Král tržnice', (p) => p.sold, (v) => `prodáno: ${v}`],
    ['🎯', 'Chodící terč', (p) => p.deaths, (v) => `${v}× umřel`],
    ['💰', 'Skrblík', (p) => p.money, (v) => `sedí na ${money(v)}`],
    ['🐌', 'Internet přes holuba', (p) => p.ping, (v) => `ping ${v} ms`],
  ];
  return list.flatMap(([icon, name, get, describe]) => {
    const best = players.reduce((a, b) => ((get(b) ?? 0) > (get(a) ?? 0) ? b : a), players[0]);
    const value = best && get(best);
    return value > 0 ? [{ icon, name, player: best.name, detail: describe(value) }] : [];
  });
}

export function createMatchEnd(emit) {
  const title = el('h2', 'winner');
  const score = el('div', 'final-score');
  const mvpName = el('div', 'mvp-name');
  const mvpDetail = el('div', 'mvp-detail');
  const mvp = el('div', 'mvp', duckArt('mvp-duck'), el('div', null, el('span', 'label', 'Nejlepší lovec večera'), mvpName, mvpDetail));
  const awardList = el('ul', 'awards');
  const tables = el('div', 'end-tables');
  const countdown = el('div', 'end-countdown');
  const back = button('btn-primary btn-huge', 'Zpět do lobby', () => emit('end'));
  const waiting = el('div', 'waiting', 'Čeká se na hostitele…');
  const node = el('div', 'modal matchend',
    el('div', 'end-head', title, score),
    el('div', 'end-body', el('div', 'end-left', mvp, awardList), tables),
    el('div', 'end-foot', back, waiting, countdown));
  node.hidden = true;
  let endsAt = 0;

  return {
    node,
    render(R, myId, isHost) {
      endsAt = R.endsAt ?? 0;
      const winner = TEAM_NAMES[R.winner] ? R.winner : null;
      const draw = R.score.A === R.score.B;
      const leader = winner ?? (draw ? null : R.score.A > R.score.B ? 'A' : 'B');
      setText(title, leader ? `Vyhráli ${TEAM_NAMES[leader]}!` : 'Remíza!');
      title.style.color = leader ? TEAM_COLORS[leader] : '';
      setText(score, `${R.score.A} : ${R.score.B}`);
      const players = [...R.players].sort(byPoints);
      const best = players[0];
      setShown(mvp, !!best);
      if (best) {
        setText(mvpName, best.name);
        setText(mvpDetail, `${best.pts} bodů · ${best.kills} zabití · ${best.deaths}× smrt`);
      }
      awardList.replaceChildren(...awards(players).map((a) =>
        el('li', null, el('span', 'award-icon', a.icon), el('div', null, el('b', null, a.name), el('span', null, `${a.player} – ${a.detail}`)))));
      tables.replaceChildren(teamTable(R, 'A', myId), teamTable(R, 'B', myId));
      setShown(back, isHost);
      setShown(waiting, !isHost);
    },
    tick(now) {
      const left = (endsAt - now) / 1000;
      setShown(countdown, left > 0);
      if (left > 0) setText(countdown, `Do lobby za ${clock(left)}`);
    },
  };
}
