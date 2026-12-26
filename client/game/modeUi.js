// What the HUD, the scoreboard, the end screen and the lobby need for modes other than hunters against animals. Wraps the UI
// like market.js does, so the UI itself knows two teams only. A UI that draws R.objective, R.wave, R.boss, R.scores and R.end
// by itself sets `ui.modes = true` and this file does nothing.
import { ANIMALS, COOP_MODE, FFA_MODE, FFA_TIMES, MODES, colorOf } from '../../shared/defs.js';
import { el, setShown, setText } from '../ui/dom.js';

const CSS = `
.gm { position: absolute; inset: 0; pointer-events: none; z-index: 2; }
#ui.gm-on :is(.topbar, .round-event, .objective, .goals, .lives, .team-role), #ui.gm-on .game > .matchend, #ui.gm-on .game > .scoreboard { display: none !important; }
#ui.gm-on .settings-rows > :not(.gm-keep) { display: none !important; }
#ui.gm-on .compass { top: 6.2rem !important; }
.gm-top { position: absolute; top: 0.5rem; left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; background: rgb(27 19 13 / 0.86); border: 0.16rem solid var(--line); border-bottom-color: var(--blaze); border-radius: 0.3rem; padding: 0.15rem 1.4rem 0.35rem; min-width: 18rem; text-align: center; }
.gm-time { font: 2.2rem/1.1 var(--display); } .gm-time.urgent { color: var(--rust); }
.gm-label { font-size: 0.85rem; color: var(--muted); }
.gm-goal { position: absolute; top: 9.4rem; left: 50%; transform: translateX(-50%); max-width: 44rem; padding: 0.3rem 1rem; background: rgb(27 19 13 / 0.8); border-left: 0.3rem solid var(--sun); border-radius: 0.2rem; font-size: 1.1rem; text-align: center; }
.gm-goal b { color: var(--sun); margin-left: 0.6rem; font-size: 1.25rem; }
.gm-boss { position: absolute; top: 12.6rem; left: 50%; transform: translateX(-50%); width: 34rem; text-align: center; text-shadow: var(--outline); }
.gm-bar { height: 1rem; margin-top: 0.2rem; background: rgb(0 0 0 / 0.65); border: 0.14rem solid var(--line); border-radius: 0.2rem; overflow: hidden; }
.gm-bar i { display: block; height: 100%; background: var(--rust); transform-origin: left; transition: transform 0.2s; } .gm-boss.dazed .gm-bar i { background: var(--sun); }
.gm-rank { position: absolute; left: 1rem; top: 1.9rem; width: 15rem; list-style: none; background: rgb(27 19 13 / 0.72); border-radius: 0.3rem; padding: 0.4rem 0.6rem; font-size: 0.95rem; }
.gm-rank li { display: flex; gap: 0.4rem; } .gm-rank li span { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .gm-rank .me { color: var(--sun); }
.gm-board { position: absolute; inset: 0; display: grid; place-items: center; background: rgb(15 10 6 / 0.55); } .gm-board.end { background: rgb(15 10 6 / 0.85); pointer-events: auto; }
.gm-card { background: var(--wood); border: 0.2rem solid var(--cream); border-radius: 0.4rem; padding: 1.2rem 1.8rem; min-width: 46rem; max-height: 92vh; display: flex; flex-direction: column; gap: 0.8rem; }
.gm-board h2 { font-size: 2.4rem; } .gm-board p { color: var(--muted); font-size: 1.15rem; }
.gm-card table { border-collapse: collapse; width: 100%; font-size: 1.1rem; } .gm-card :is(th, td) { padding: 0.3rem 0.7rem; text-align: right; border-bottom: 0.08rem solid var(--wood-2); }
.gm-card :is(th, td):nth-child(-n+2) { text-align: left; } .gm-card th { color: var(--muted); font-size: 0.85rem; text-transform: uppercase; } .gm-card tr.me { background: rgb(255 210 63 / 0.16); } .gm-card tr.dead { opacity: 0.55; }
.gm-stats { display: flex; flex-wrap: wrap; gap: 0.6rem; } .gm-stats div { background: var(--wood-2); border-radius: 0.3rem; padding: 0.35rem 0.9rem; } .gm-stats b { display: block; font: 1.6rem/1.1 var(--display); color: var(--sun); }
.gm-foot { display: flex; align-items: center; gap: 1rem; justify-content: space-between; }
.gm-pick { position: absolute; left: 50%; top: 19%; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 0.3rem; z-index: 5; text-shadow: var(--outline); } .gm-pick .btn.on { background: var(--sun); color: var(--ink); }
.gm-label b { color: var(--sun); }
/* The banner under whatever is at the top just now. */
#ui.gm-on:has(.gm-goal:not([hidden])) .banner { top: max(22%, 12.6rem); } #ui.gm-on:has(.gm-boss:not([hidden])) .banner { top: max(22%, 15.8rem); } #ui.gm-on:has(.gm-pick:not([hidden])) .banner { top: max(22%, 14.4rem); }
#ui.gm-on:has(.gm-pick:not([hidden])):has(.banner:not([hidden])) .species h2 { visibility: hidden; }
`;
const clock = (s) => { const n = Math.max(0, Math.ceil(s)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
const own = (mode) => mode === 'ffa' || mode === 'coop';

/** ui = the interface from createUI, root = its element, options = {emit(type, data) -> server, myId(), host() -> id}. */
export function installModes(ui, root, { emit, myId, host }) {
  if (ui.modes) return;
  document.head.append(el('style', null, CSS));
  const time = el('div', 'gm-time'), label = el('div', 'gm-label'), top = el('div', 'gm-top', time, label);
  const goalText = el('span'), goalCount = el('b'), goal = el('div', 'gm-goal', goalText, goalCount);
  const bossName = el('div'), bossFill = el('i'), boss = el('div', 'gm-boss', bossName, el('div', 'gm-bar', bossFill));
  const rank = el('ol', 'gm-rank');
  const board = el('div', 'gm-board'), end = el('div', 'gm-board end');
  const hunter = el('button', 'btn', '🎯 Hrát za lovce (6)'), pickHint = el('div', null, 'Klávesy 1–5 zvíře, 6 lovec. Za běhu platí volba od dalšího oživení.'), pick = el('div', 'gm-pick', hunter, pickHint);
  const layer = el('div', 'gm', top, goal, boss, rank, board, end, pick);
  for (const part of [top, goal, boss, rank, board, end, pick]) setShown(part, false);
  layer.hidden = true;
  root.append(layer);

  const { hud, scoreboard, matchEnd, species, lobby, screen } = ui;
  let labelKey = '', phaseKey = '', rankKey = '', boardKey = '', endsAt = 0, mode = 'teams', last = null, countdown = null;
  function setMode(next) {
    mode = next;
    root.classList.toggle('gm-on', own(next));
    last = null;
    if (!own(next)) for (const part of [top, goal, boss, rank, board]) setShown(part, false);
  }

  // --- choice of hunter or animal ---
  const choose = () => { emit('species', { s: 'hunter' }); hunter.classList.add('on'); };
  hunter.addEventListener('click', choose);
  window.addEventListener('keydown', (e) => {
    if (pick.hidden || layer.hidden || ui.isTyping() || (e.code !== 'Digit6' && e.code !== 'Numpad6')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    choose();
  }, true);
  ui.species = (open, info) => {
    const picking = open && !!MODES[mode].pick;
    // The cards know animals only, and lives mean nothing here.
    species(open, picking ? { current: info.current, respawnAt: info.respawnAt } : info);
    setShown(pick, picking);
    if (picking) hunter.classList.toggle('on', info.current === 'hunter');
  };

  // --- tables ---
  function table(R) {
    const ffa = R.mode === 'ffa', cols = ffa
      ? [['Body', (p) => p.pts], ['Zabití', (p) => p.kills], ['Asistence', (p) => p.assists], ['Smrti', (p) => p.deaths], ['Prodáno', (p) => p.sold], ['Peníze', (p) => `${Math.round(p.money)} $`], ['Ping', (p) => (p.bot ? 'bot' : p.ping)]]
      : [['Body', (p) => p.pts], ['Úlovky', (p) => p.kills], ['Prodáno', (p) => p.sold], ['Smrti', (p) => p.deaths], ['Peníze', (p) => `${Math.round(p.money)} $`], ['Ping', (p) => (p.bot ? 'bot' : p.ping)]];
    const players = [...R.players].sort((a, b) => b.pts - a.pts || b.kills - a.kills || a.deaths - b.deaths);
    return el('table', null,
      el('thead', null, el('tr', null, el('th', null, '#'), el('th', null, 'Hráč'), ...cols.map(([name]) => el('th', null, name)))),
      el('tbody', null, ...players.map((p, i) => {
        const name = el('td', null, `${p.role === 'hunter' ? '🎯' : ANIMALS[p.species].icon} ${p.name}${ffa && p.bounty ? ' 👑' : ''}`);
        if (ffa) name.style.color = colorOf(p.team);
        const cls = [p.id === myId() ? 'me' : '', p.st === 'dead' || p.st === 'down' ? 'dead' : ''].join(' ').trim();
        return el('tr', cls || null, el('td', null, `${i + 1}.`), name, ...cols.map(([, get]) => el('td', null, String(get(p) ?? 0))));
      })));
  }
  ui.scoreboard = (open, R, id) => {
    if (!own(R?.mode ?? mode)) { scoreboard(open, R, id); return; }
    if (open && R) {
      const key = JSON.stringify([R.players, R.round, R.phase]);
      if (key !== boardKey) { boardKey = key; board.replaceChildren(el('div', 'gm-card', el('h2', null, MODES[R.mode].name), el('p', null, R.label ?? ''), table(R))); }
    }
    setShown(board, open);
  };
  ui.matchEnd = (R, id) => {
    if (R && own(R.mode)) {
      const e = R.end ?? {}, back = el('button', 'btn btn-primary', 'Zpět do lobby');
      back.addEventListener('click', () => emit('end', {}));
      countdown = el('span');
      const mine = e.won ?? (e.winners?.length ? e.winners.includes(id) : null), title = el('h2', null, e.title ?? 'Konec zápasu');
      title.style.color = mine === false && R.mode === 'coop' ? 'var(--rust)' : '';
      end.replaceChildren(el('div', 'gm-card', title, el('p', null, e.sub ?? R.reason ?? ''),
        e.stats ? el('div', 'gm-stats', ...e.stats.map(([name, value]) => el('div', null, el('b', null, String(value)), name))) : '',
        table(R), el('div', 'gm-foot', host() === id ? back : el('span', null, 'Čeká se na hostitele…'), countdown)));
      endsAt = R.endsAt;
      ui.shop(false); ui.species(false); ui.animalShop?.(false); setShown(board, false);
      setShown(end, true);
      return;
    }
    setShown(end, false);
    matchEnd(R, id);
  };

  // --- during the game ---
  /** [title, text] for the middle of the screen when a phase starts. */
  function news(R, me) {
    if (R.mode === 'coop') {
      if (R.phase === 'prep') return [`Vlna ${R.wave.n} z ${R.wave.of}: ${R.wave.name}`, `${R.reason ? `${R.reason} ` : ''}${R.zone ? `Loví se: ${R.zone.name}. ` : ''}Nakup (B) a připrav se.`];
      return R.phase === 'live' ? [R.wave.name, R.wave.desc] : null;
    }
    if (R.phase === 'prep') return ['Všichni proti všem', `Vyber si, za koho budeš (N). Lovec za ${FFA_MODE.points.hunterKill}, zvíře za ${FFA_MODE.points.animalKill} body.${R.zone ? ` Loví se: ${R.zone.name}, mapa je na M.` : ''}`];
    if (R.phase === 'live' && R.event) return [`Boj začal: ${R.event.name}!`, R.event.desc];
    return R.phase === 'live' ? ['Boj začal!', me.role === 'hunter' ? 'Střílej všechno, co se hýbe. Úlovky nos do výkupu.' : 'Zabíjej lovce i zvěř a žer úlovky.'] : null;
  }
  ui.hud = (state) => {
    const { R, me, now } = state;
    if (R.mode && R.mode !== mode) setMode(R.mode);
    hud(state);
    if (!own(R.mode)) return;
    if (last !== R) { last = R; paint(R, me); }
    const left = (R.endsAt - now) / 1000;
    setText(time, clock(left));
    time.classList.toggle('urgent', R.phase === 'live' && left <= 15);
    if (countdown && !end.hidden) setText(countdown, `Do lobby za ${clock((endsAt - now) / 1000)}`);
  };
  function paint(R, me) {
    setShown(top, R.phase !== 'matchEnd');
    const next = `${R.label ?? ''}|${R.event?.name ?? ''}`; // the event of the round has no pill of its own here
    if (next !== labelKey) { labelKey = next; label.replaceChildren(R.label ?? '', ...(R.event?.name ? [' · ', el('b', null, R.event.name)] : [])); }
    const o = R.objective;
    setShown(goal, !!o && R.phase !== 'matchEnd');
    if (o) { setText(goalText, o.text); setText(goalCount, o.need ? `${o.have} / ${o.need}` : ''); }
    setShown(boss, !!R.boss && R.phase === 'live');
    if (R.boss) {
      setText(bossName, R.boss.dazed ? `${R.boss.name} je omráčený, pal!` : `${R.boss.name} · fáze ${R.boss.phase} ze 3`);
      bossFill.style.transform = `scaleX(${R.boss.hp / 100})`;
      boss.classList.toggle('dazed', !!R.boss.dazed);
    }
    setShown(rank, R.mode === 'ffa' && R.phase !== 'matchEnd');
    const key = R.mode === 'ffa' ? JSON.stringify([R.scores, R.leader]) : '';
    if (key && key !== rankKey) {
      rankKey = key;
      rank.replaceChildren(...R.scores.map(({ id, pts }) => {
        const p = R.players.find((q) => q.id === id);
        return el('li', id === me.id ? 'me' : null, el('span', null, `${p?.name ?? '?'}${id === R.leader ? ' 👑' : ''}`), el('b', null, String(pts)));
      }));
    }
    const phase = `${R.phase}:${R.round}`;
    if (phase === phaseKey) return;
    phaseKey = phase;
    const text = news(R, me);
    if (text) ui.banner(text[0], text[1], 5000);
    if (R.phase !== 'matchEnd') setShown(end, false);
  }
  ui.screen = (name) => {
    screen(name);
    layer.hidden = name !== 'game';
    if (name !== 'game') { phaseKey = rankKey = boardKey = ''; last = null; setShown(board, false); setShown(end, false); setShown(pick, false); }
  };

  // --- lobby ---
  const value = el('output', 'step-value'), minus = el('button', 'btn btn-step', '−'), plus = el('button', 'btn btn-step', '+');
  const row = el('div', 'setting-row gm-keep', el('span', null, 'Délka zápasu'), minus, value, plus);
  let ffaTime = FFA_MODE.time;
  const step = (dir) => () => { const next = FFA_TIMES[FFA_TIMES.indexOf(ffaTime) + dir]; if (next) emit('settings', { ffaTime: next }); };
  minus.addEventListener('click', step(-1)); plus.addEventListener('click', step(1));
  const hint = el('p', 'tip gm-keep');
  ui.lobby = (msg, id) => {
    lobby(msg, id);
    setMode(msg.settings.mode);
    const rows = root.querySelector('.settings-rows');
    if (!rows) return;
    if (!row.parentNode) {
      // Keeps the rows of the bots and of the events, which matter in every mode.
      for (const r of rows.children) if (/bot|událost/i.test(r.textContent)) r.classList.add('gm-keep');
      rows.append(row, hint);
    }
    ffaTime = msg.settings.ffaTime ?? FFA_MODE.time;
    setText(value, clock(ffaTime));
    setShown(row, mode === 'ffa'); setShown(hint, own(mode));
    setShown(minus, msg.host === id); setShown(plus, msg.host === id);
    setText(hint, mode === 'ffa' ? 'Oranžoví začnou jako lovci, Modří jako zvěř. Změnit se to dá klávesou N.' : `Všichni jste lovci, na týmu nezáleží. ${COOP_MODE.waves.length} vln, čím víc vás je, tím víc zvěře. Volná místa doplň boty.`);
  };
}
