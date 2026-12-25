// Scoreboard (Tab) and match end screen (podium with MVP, awards and counted-up stats).
import { TEAM_COLORS } from '../../shared/defs.js';
import { el, button, setText, setShown } from './dom.js';
import { avatarArt, duckArt } from './art.js';
import { TEAM_NAMES, money, clock } from './text.js';

const COLUMNS = [
  ['Body', (p) => p.pts, true],
  ['Zabití', (p) => p.kills, true],
  ['Smrti', (p) => p.deaths, false],
  ['Prodáno', (p) => p.sold, true],
  ['Peníze', (p) => money(p.money), false],
  ['Ping', (p) => (p.bot ? 'bot' : p.ping), false],
];

const byPoints = (a, b) => b.pts - a.pts || b.kills - a.kills || a.deaths - b.deaths;

function teamTable(R, team, myId, counters = null) {
  const players = R.players.filter((p) => p.team === team).sort(byPoints);
  const rows = players.map((p) => {
    const nameNode = el('span', 'player-name');
    nameNode.textContent = String(p.name ?? '');
    const cells = COLUMNS.map(([, get, countUp]) => {
      const val = get(p) ?? 0;
      const td = el('td', null, String(val));
      if (counters && countUp && typeof val === 'number' && val > 0) {
        counters.push({ node: td, target: val, format: (v) => String(v) });
      }
      return td;
    });
    const row = el('tr', p.id === myId ? 'me' : null,
      el('td', 'who', el('div', 'who-wrap', avatarArt(p.name, 'table-avatar'), nameNode)),
      ...cells);
    if (p.st === 'dead' || p.st === 'down') row.classList.add('is-dead');
    return row;
  });
  const scoreVal = R.score?.[team] ?? 0;
  const teamScore = el('b', null, String(scoreVal));
  if (counters && scoreVal > 0) counters.push({ node: teamScore, target: scoreVal, format: (v) => String(v) });
  const table = el('table', 'score-table',
    el('caption', null, el('div', 'team-caption',
      el('span', null, `${TEAM_NAMES[team]} ${R.hunters === team ? '· loví' : '· zvěř'}`),
      teamScore)),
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

function podiumSlot(player, place, counters) {
  const fullName = String(player.name ?? '');
  const name = el('div', 'podium-name');
  name.textContent = fullName;
  name.title = fullName;
  const pts = el('div', 'podium-pts', `${player.pts ?? 0} b.`);
  const sub = el('div', 'podium-sub', `${player.kills ?? 0} zabití · ${player.sold ?? 0} prodáno`);
  if ((player.pts ?? 0) > 0) counters.push({ node: pts, target: player.pts, format: (v) => `${v} b.` });
  const badge = place === 1 ? el('div', 'podium-mvp-tag', '👑 MVP') : el('div', 'podium-rank-tag', `${place}. místo`);
  const card = el('div', `podium-slot podium-${place}`,
    badge,
    avatarArt(player.name, 'podium-avatar'),
    name,
    el('div', 'podium-block',
      el('div', 'podium-place', String(place)),
      pts,
      sub,
    ),
  );
  if (TEAM_COLORS[player.team]) card.style.setProperty('--team', TEAM_COLORS[player.team]);
  return card;
}

export function createMatchEnd(emit) {
  const title = el('h2', 'winner');
  const scoreA = el('span', 'final-score-num');
  const scoreB = el('span', 'final-score-num');
  const score = el('div', 'final-score', scoreA, el('span', 'final-score-sep', ' : '), scoreB);
  const podium = el('div', 'podium');
  const mvpName = el('div', 'mvp-name');
  const mvpDetail = el('div', 'mvp-detail');
  const mvp = el('div', 'mvp', duckArt('mvp-duck'), el('div', null, el('span', 'label', 'Nejlepší hráč večera'), mvpName, mvpDetail));
  const awardList = el('ul', 'awards');
  const tables = el('div', 'end-tables');
  const countdown = el('div', 'end-countdown');
  const back = button('btn-primary btn-huge', 'Zpět do lobby', () => emit('end'));
  const waiting = el('div', 'waiting', 'Čeká se na hostitele…');
  const node = el('div', 'modal matchend',
    el('div', 'end-head', title, score),
    el('div', 'end-body',
      el('div', 'end-left', podium, mvp, awardList),
      tables,
    ),
    el('div', 'end-foot', back, waiting, countdown));
  node.hidden = true;
  let endsAt = 0;
  let rafId = 0;

  function stopAnim() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function runCountUp(counters) {
    stopAnim();
    if (!counters.length) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      for (const c of counters) c.node.textContent = c.format(c.target);
      return;
    }
    const start = performance.now();
    const duration = 900;
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) ** 3;
      for (const c of counters) c.node.textContent = c.format(Math.round(c.target * eased));
      if (t < 1) rafId = requestAnimationFrame(step);
      else rafId = 0;
    };
    for (const c of counters) c.node.textContent = c.format(0);
    rafId = requestAnimationFrame(step);
  }

  return {
    node,
    stopAnim,
    render(R, myId, isHost) {
      endsAt = R.endsAt ?? 0;
      const counters = [];
      const winner = TEAM_NAMES[R.winner] ? R.winner : null;
      const draw = R.score.A === R.score.B;
      const leader = winner ?? (draw ? null : R.score.A > R.score.B ? 'A' : 'B');
      const mine = R.players.find((p) => p.id === myId)?.team;
      setText(title, !leader ? 'Remíza!' : `Vyhráli ${TEAM_NAMES[leader]}${mine === leader ? ' – to jste vy!' : ', příště to vyjde.'}`);
      title.style.color = leader ? TEAM_COLORS[leader] : '';

      scoreA.textContent = String(R.score.A ?? 0);
      scoreB.textContent = String(R.score.B ?? 0);
      scoreA.style.color = TEAM_COLORS.A;
      scoreB.style.color = TEAM_COLORS.B;
      if ((R.score.A ?? 0) > 0) counters.push({ node: scoreA, target: R.score.A, format: (v) => String(v) });
      if ((R.score.B ?? 0) > 0) counters.push({ node: scoreB, target: R.score.B, format: (v) => String(v) });

      const players = [...R.players].sort(byPoints);
      // Display podium in classic 2nd - 1st - 3rd order when 2+ players exist.
      const top = players.slice(0, 3);
      const order = top.length >= 3 ? [[top[1], 2], [top[0], 1], [top[2], 3]]
        : top.length === 2 ? [[top[1], 2], [top[0], 1]]
        : top.length === 1 ? [[top[0], 1]] : [];
      podium.replaceChildren(...order.map(([p, place]) => podiumSlot(p, place, counters)));
      setShown(podium, order.length > 0);

      const best = players[0];
      setShown(mvp, !!best);
      if (best) {
        const bestName = String(best.name ?? '');
        setText(mvpName, bestName);
        mvpName.title = bestName;
        setText(mvpDetail, `${best.pts} bodů · ${best.kills} zabití · ${best.deaths}× smrt`);
      }

      awardList.replaceChildren(...awards(players).map((a) => {
        const who = el('span');
        who.textContent = `${a.player} – ${a.detail}`;
        return el('li', null, el('span', 'award-icon', a.icon), el('div', null, el('b', null, a.name), who));
      }));
      tables.replaceChildren(teamTable(R, 'A', myId, counters), teamTable(R, 'B', myId, counters));
      setShown(back, isHost);
      setShown(waiting, !isHost);
      runCountUp(counters);
    },
    tick(now) {
      const left = (endsAt - now) / 1000;
      setShown(countdown, left > 0);
      if (left > 0) setText(countdown, `Do lobby za ${clock(left)}`);
    },
  };
}
