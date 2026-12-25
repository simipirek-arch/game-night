// "Černý trh": the animals' weapon shop and the strip with their weapons, for a UI that has neither of its own.
// Reuses the look of the hunters' shop. Installed as ui.animalShop / ui.isAnimalShopOpen, which arms.js drives.
import {
  ANIMAL_LOADOUT, ANIMAL_WEAPONS, ANIMAL_WEAPON_IDS, LOADOUT, armSlotFor, priceOf,
} from '../../shared/defs.js';
import { el, button, setText, setClass, setShown } from '../ui/dom.js';

const money = (n) => `${n} $`;
const WARES = ANIMAL_WEAPON_IDS.filter((id) => id !== 'natural');
const refund = (id) => Math.round(ANIMAL_WEAPONS[id].price * LOADOUT.refund);

/** Fractions for the bars: damage, speed, reach. */
function stats(w) {
  const damage = w.type === 'chain' ? w.dps / 125 : w.type === 'ranged' ? w.dmg * w.pellets / 90 : w.dmg / 90;
  const speed = w.type === 'chain' ? 1 : w.type === 'ranged' ? w.rpm / 500 : 0.42 / w.cooldown;
  const reach = w.type === 'ranged' ? w.falloff[1] / 38 : w.range / 4;
  return [['Poškození', damage], ['Rychlost', speed], ['Dosah', reach]];
}
const statBar = ([label, value]) => {
  const fill = el('i');
  fill.style.transform = `scaleX(${Math.max(0.06, Math.min(1, value)).toFixed(3)})`;
  return el('div', 'stat', el('span', null, label), el('div', 'bar', fill));
};

/** emit(event, data) sends 'buy' and 'sell'; resume() is called after the player closed the shop. */
export function createMarket({ emit, resume, isTyping }) {
  let state = null, wanted = null, signature = '';

  const items = WARES.map((id, i) => {
    const w = ANIMAL_WEAPONS[id];
    const price = el('span', 'item-price'), swap = el('span', 'item-swap'), tag = el('span', 'item-tag');
    const node = button('item', '', () => buy(id));
    node.dataset.arm = id;
    node.append(
      el('div', 'item-head', el('strong', null, `${i + 1} · ${w.icon} ${w.name}`), price),
      el('p', 'item-blurb', w.desc),
      swap,
      el('div', 'stats', ...stats(w).map(statBar)),
      tag,
    );
    return { id, node, price, swap, tag, available: false };
  });

  const cells = Array.from({ length: ANIMAL_LOADOUT.carried + 1 }, (_, i) => {
    const name = el('strong'), note = el('small');
    const pick = button('loadout-pick', '', () => pickSlot(i - 1));
    pick.append(el('kbd', null, `slot ${i + 1}`), name, note);
    const sell = button('loadout-sell', '', () => emit('sell', { arm: true, slot: i - 1 }));
    return { node: el('div', 'loadout-cell', pick, sell), pick, sell, name, note };
  });
  const row = el('div', 'loadout-row', ...cells.map((c) => c.node));
  row.style.gridTemplateColumns = `repeat(${cells.length}, 1fr)`;
  const info = el('p', 'loadout-info');

  const moneyText = el('div', 'shop-money');
  const notice = el('div', 'shop-notice', 'Černý trh má otevřeno v přípravě, po smrti a u doupěte.');
  const grid = el('div', 'shop-grid', ...items.map((i) => i.node));
  grid.style.gridTemplateColumns = 'repeat(4, minmax(0, 1fr))';
  const node = el('div', 'modal shop market',
    el('div', 'shop-window',
      el('header', 'shop-head',
        el('h2', null, 'Černý trh', el('small', null, 'za kůlnou, bez účtenky')),
        moneyText,
        button('btn-close', '✕', close),
      ),
      notice,
      el('div', 'loadout', row, info),
      el('div', 'shop-body', grid),
      el('footer', 'shop-foot', `1–${WARES.length} koupit · Q slot k výměně · B / Esc zavřít`),
    ),
  );
  node.hidden = true;

  const carried = () => state.me.arms ?? [];
  const full = () => carried().length >= ANIMAL_LOADOUT.carried;
  /** Slot (in me.arms) that the next purchase replaces: the clicked one, the weapon in hand, else the cheapest. */
  function target() {
    const arms = carried(), held = arms.indexOf(state.inHand);
    return armSlotFor(arms, wanted !== null && wanted < arms.length ? wanted : held >= 0 ? held : null);
  }
  function pickSlot(i) {
    if (i < 0 || !carried()[i]) return;
    wanted = i;
    refresh(state);
  }
  function buy(id) {
    const item = items.find((x) => x.id === id);
    if (!item.available) return;
    emit('buy', { kind: 'arm', id, slot: full() ? target() : undefined });
    wanted = null;
  }

  /** next = {me, canBuy, inHand, event}; may be called repeatedly while open. */
  function refresh(next) {
    state = next;
    const { me, canBuy, event } = next, arms = carried();
    const key = JSON.stringify([me.money, arms, next.inHand, canBuy, event?.id, wanted]);
    if (key === signature) return;
    signature = key;
    setText(moneyText, money(me.money ?? 0));
    setShown(notice, !canBuy);
    const out = full() ? target() : -1;
    cells.forEach((cell, i) => {
      const id = i === 0 ? 'natural' : arms[i - 1];
      setText(cell.name, id ? `${ANIMAL_WEAPONS[id].icon} ${ANIMAL_WEAPONS[id].name}` : 'volno');
      setText(cell.note, i > 0 && i - 1 === out ? 'půjde pryč' : i === 0 ? 'nedá se prodat' : '');
      setClass(cell.node, 'free', !id);
      setClass(cell.node, 'target', i > 0 && i - 1 === out);
      cell.pick.disabled = i === 0 || !id;
      setShown(cell.sell, i > 0 && !!id);
      if (i === 0 || !id) return;
      cell.sell.disabled = !canBuy;
      setText(cell.sell, `Prodat za ${money(refund(id))}`);
    });
    const old = out >= 0 ? arms[out] : null;
    setText(info, old
      ? `Obě tlapy plné. Nákup nahradí: ${ANIMAL_WEAPONS[old].name} (vrátí se ${money(refund(old))}). Jiný slot vybereš kliknutím nebo klávesou Q.`
      : `Volné sloty: ${ANIMAL_LOADOUT.carried - arms.length}.`);
    setClass(info, 'warn', !!old);
    for (const item of items) {
      const list = priceOf(ANIMAL_WEAPONS[item.id].price, event), owned = arms.includes(item.id);
      const cost = list - (old ? refund(old) : 0), poor = !owned && (me.money ?? 0) < cost;
      item.available = canBuy && !owned && !poor;
      setClass(item.node, 'done', owned);
      setClass(item.node, 'poor', poor);
      setClass(item.node, 'locked', !canBuy);
      setText(item.price, owned ? '✔ MÁŠ' : list > 0 ? money(list) : 'zdarma');
      setText(item.swap, !old || owned ? '' : cost > 0 ? `po výměně doplatíš ${money(cost)}` : cost < 0 ? `po výměně dostaneš ${money(-cost)}` : 'výměna zdarma');
      setText(item.tag, poor ? `Chybí ${money(cost - (me.money ?? 0))}` : '');
    }
  }

  function show(open, next) {
    if (open && node.hidden) { wanted = null; signature = ''; }
    if (next) refresh(next);
    node.hidden = !open;
  }
  function close() {
    if (node.hidden) return;
    node.hidden = true;
    resume();
  }

  function key(code) {
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(code)?.[1];
    if (code === 'KeyB' || code === 'Escape') close();
    else if (n) { if (WARES[n - 1]) buy(WARES[n - 1]); } else if (code === 'KeyQ') {
      if (carried().length) pickSlot(full() ? (target() + 1) % carried().length : 0);
    } else return false;
    return true;
  }
  // Takes its keys before the game sees them.
  window.addEventListener('keydown', (e) => {
    if (node.hidden || isTyping()) return;
    if (e.code === 'KeyN') { node.hidden = true; return; } // the species picker takes over
    if (!key(e.code)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  return { node, show, close, get open() { return !node.hidden; } };
}

/** The weapon slots at the lower right, the chosen one marked, with chainsaw fuel and ammunition. */
export function createArmStrip() {
  const rows = Array.from({ length: ANIMAL_LOADOUT.carried + 1 }, (_, i) => {
    const name = el('span', 'slot-name'), count = el('span', 'slot-count');
    return { node: el('li', null, el('kbd', null, String(i + 1)), name, count), name, count };
  });
  const fill = el('i'), bar = el('div', 'bar', fill);
  bar.style.height = '0.6rem';
  const hint = el('small', null, 'B – černý trh');
  hint.style.textShadow = 'var(--outline)';
  const node = el('div', 'arm-strip', el('ul', 'slots', ...rows.map((r) => r.node)), bar, hint);
  node.style.cssText = 'position:absolute;right:1rem;bottom:7.6rem;display:flex;flex-direction:column;align-items:flex-end;gap:0.3rem;pointer-events:none';
  bar.style.width = '14rem';
  node.hidden = true;
  let level = -1;

  /** arms = hud.arms of arms.js, or null. */
  function update(arms) {
    setShown(node, !!arms);
    if (!arms) return;
    rows.forEach((row, i) => {
      const id = i === 0 ? 'natural' : arms.list[i - 1], chosen = arms.selected === i;
      setText(row.name, id ? `${ANIMAL_WEAPONS[id].name} ${ANIMAL_WEAPONS[id].icon}` : 'volno');
      let count = '';
      if (chosen && arms.ammo !== null) count = arms.reloading ? '…' : `${arms.ammo}/${arms.mag}`;
      else if (id === 'pitchfork' && arms.forkAway) count = 'letí';
      else if (chosen && arms.blocking) count = 'kryt';
      setText(row.count, count);
      setClass(row.node, 'selected', chosen);
      setClass(row.node, 'free', !id);
    });
    setShown(bar, arms.list.includes('chainsaw'));
    const fuel = Math.round(arms.fuel * 100) / 100;
    if (fuel !== level) { level = fuel; fill.style.transform = `scaleX(${fuel})`; }
    setShown(hint, arms.canBuy);
  }
  return { node, update };
}

/** Adds the shop and the strip to a UI that lacks them. root = the UI's element. */
export function installMarket(ui, root, options) {
  if (ui.animalShop) return null;
  const market = createMarket({ ...options, isTyping: () => ui.isTyping() });
  const strip = createArmStrip();
  const layer = el('div', null, strip.node, market.node);
  layer.style.cssText = 'position:absolute;inset:0;z-index:2;pointer-events:none';
  layer.hidden = true;
  root.append(layer);
  const hud = ui.hud, screen = ui.screen;
  ui.animalShop = market.show;
  ui.isAnimalShopOpen = () => market.open;
  ui.hud = (state) => {
    hud(state);
    // Hidden behind other windows of the match.
    strip.update(state.me.st === 'alive' && !market.open && !ui.isSpeciesOpen() && state.R.phase !== 'matchEnd' ? state.arms : null);
  };
  ui.screen = (name) => {
    screen(name);
    layer.hidden = name !== 'game';
    if (name !== 'game') { market.show(false); strip.update(null); }
  };
  return market;
}
