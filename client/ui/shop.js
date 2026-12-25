// The hunters' shop: weapons by category, hunter and truck upgrades, ammo refill.
import { AMMO_PRICE, LOADOUT, UPGRADES, WEAPONS, canSell, isExplosive, priceOf, refundOf, slotFor, slotRange } from '../../shared/defs.js';
import { el, button, setText, setClass, setShown } from './dom.js';
import { weaponSvg } from './weapons.js';
import { CATEGORY_NAMES, UPGRADE_ICONS, WEAPON_BLURBS, money } from './text.js';

const power = (w) => w.dmg * w.pellets * (w.burst ?? 1);
const sqrtScale = (value, max) => Math.max(0.05, Math.min(1, Math.sqrt(value / max)));

function weaponStats(w) {
  if (w.cat === 'výbušniny') {
    return [
      ['Poškození', sqrtScale(w.dmg, 210)],
      ['Výbuch', sqrtScale(w.proj.radius, 8)],
      ['Zásoba', sqrtScale(w.mag + w.reserve, 6)],
    ];
  }
  return [
    ['Poškození', sqrtScale(power(w), 190)],
    ['Kadence', sqrtScale(w.rpm, 1500)],
    ['Přesnost', Math.max(0.05, 1 - (w.aimSpread ?? 0) / 4.5)],
    ['Zásobník', sqrtScale(w.mag, 200)],
    ['Pohyb', Math.max(0.05, (w.move - 0.65) / 0.35)],
  ];
}

const statBar = ([label, fraction]) => {
  const fill = el('i');
  fill.style.transform = `scaleX(${fraction.toFixed(3)})`;
  return el('div', 'stat', el('span', null, label), el('div', 'bar', fill));
};

export function createShop(emit, close) {
  const tabs = [];
  const panes = [];
  let active = 0;
  let cursor = 0;
  let state = null;
  let signature = '';

  const addPane = (title, cls) => {
    const index = tabs.length;
    const tab = button('shop-tab', '', () => select(index));
    tab.append(el('kbd', null, String(index + 1)), el('span', null, title));
    const pane = { node: el('div', `shop-grid ${cls}`), items: [] };
    tabs.push(tab);
    panes.push(pane);
    return pane;
  };

  function createItem(pane, { title, blurb, art, extra, onBuy }) {
    const price = el('span', 'item-price');
    const tag = el('span', 'item-tag');
    const swap = el('span', 'item-swap');
    const node = button('item', '', onBuy);
    node.append(...[
      el('div', 'item-head', el('strong', null, title), price),
      art ? el('div', 'item-art', art) : null,
      el('p', 'item-blurb', blurb),
      swap,
      ...extra,
      tag,
    ].filter(Boolean)); // append() would write out a missing picture as "null"
    node.addEventListener('pointerenter', () => {
      cursor = pane.items.findIndex((i) => i.node === node);
      paintCursor();
    });
    const item = { node, price, tag, swap, available: false };
    pane.items.push(item);
    pane.node.append(node);
    return item;
  }

  // --- What the hunter carries. The marked slot of each kind is replaced when that kind is full. ---
  const GUN = 0, BOMB = LOADOUT.guns; // first slot of each kind
  let wanted = {};           // first slot of the kind -> slot clicked by the player
  let fresh = new Set();     // bought during this visit: not offered for replacing unless clicked
  const cells = Array.from({ length: LOADOUT.size }, (_, i) => {
    const art = el('div', 'loadout-art');
    const name = el('strong'), note = el('small');
    const pickButton = button('loadout-pick', '', () => pickSlot(i));
    pickButton.append(el('kbd', null, String(i + 1)), art, name, note);
    const sellButton = button('loadout-sell', '', () => emit('sell', { slot: i }));
    return { node: el('div', `loadout-cell${i === BOMB ? ' loadout-bomb' : ''}`, pickButton, sellButton), pickButton, sellButton, art, name, note, artId: '' };
  });
  const loadoutInfo = el('p', 'loadout-info');
  const loadout = el('div', 'loadout', el('div', 'loadout-row', ...cells.map((c) => c.node)), loadoutInfo);

  const kindOf = (i) => (i < BOMB ? GUN : BOMB);
  function pickSlot(i) {
    if (!state?.me.slots[i]) return;
    wanted[kindOf(i)] = i;
    signature = '';
    refresh(state);
  }
  const isFull = (kind) => state.me.slots.slice(kind, kind === GUN ? BOMB : LOADOUT.size).every(Boolean);
  /** Slot that the next purchase of this kind replaces: the clicked one, the weapon in hand, or the cheapest. */
  function target(kind) {
    const { slots } = state.me, to = kind === GUN ? BOMB : LOADOUT.size;
    if (slots[wanted[kind]]) return wanted[kind];
    const held = slots.indexOf(state.inHand);
    if (held >= kind && held < to && !fresh.has(slots[held])) return held;
    let best = -1;
    for (let i = kind; i < to; i++) if (slots[i] && !fresh.has(slots[i]) && (best < 0 || WEAPONS[slots[i]].price < WEAPONS[slots[best]].price)) best = i;
    return best >= 0 ? best : slotFor(slots, kind === GUN ? 'pistol' : 'dynamite');
  }
  const cost = (price) => priceOf(price, state.event); // a sale makes everything cheaper
  /** {slot, old, price} of buying a weapon now. */
  function offer(id) {
    const [kind] = slotRange(id), full = isFull(kind), slot = full ? target(kind) : undefined, old = full ? state.me.slots[slot] : null;
    return { slot, old, price: cost(WEAPONS[id].price) - (old ? refundOf(old) : 0) };
  }

  function refreshLoadout() {
    const { me, canBuy } = state, lines = [];
    const kind = panes[active].bombs ? BOMB : GUN;
    const upgrades = panes[active] === upgradePane; // upgrades never replace anything
    cells.forEach((cell, i) => {
      const id = me.slots[i], k = kindOf(i), out = !!id && k === kind && !upgrades && isFull(k) && target(k) === i;
      if (cell.artId !== (id ?? '')) {
        cell.artId = id ?? '';
        const icon = id ? weaponSvg(id, 'loadout-svg') : null;
        cell.art.replaceChildren(...(icon ? [icon] : []));
      }
      setText(cell.name, id ? WEAPONS[id].name : 'volno');
      setText(cell.note, out ? 'půjde pryč' : id ? '' : i < BOMB ? 'zbraň' : 'výbušnina');
      setClass(cell.node, 'free', !id);
      setClass(cell.node, 'target', out);
      cell.pickButton.disabled = !id;
      setShown(cell.sellButton, !!id);
      if (!id) return;
      const allowed = canSell(me.slots, i);
      cell.sellButton.disabled = !canBuy || !allowed;
      setText(cell.sellButton, allowed ? `Prodat za ${money(refundOf(id))}` : 'Poslední zbraň');
    });
    if (upgrades) lines.push('Vylepšení nezabírají žádný slot.');
    else if (isFull(kind)) {
      const old = me.slots[target(kind)];
      lines.push(`${kind === GUN ? 'Zbraně' : 'Výbušniny'} máš plné. Nákup nahradí: ${WEAPONS[old].name} (vrátí se ${money(refundOf(old))}). Jiný slot vybereš kliknutím nebo klávesou Q.`);
    } else lines.push(`Volné místo: ${me.slots.slice(GUN, BOMB).filter((x) => !x).length}× zbraň, ${me.slots.slice(BOMB).filter((x) => !x).length}× výbušnina.`);
    setText(loadoutInfo, lines[0]);
    setClass(loadoutInfo, 'warn', !upgrades && isFull(kind));
  }

  const buy = (kind, id, item) => () => {
    if (!item().available) return;
    if (kind !== 'weapon') { emit('buy', { kind, id }); return; }
    emit('buy', { kind, id, slot: offer(id).slot });
    fresh.add(id);
    wanted = {};
  };

  const weaponItems = {};
  const categories = [...new Set(Object.values(WEAPONS).map((w) => w.cat))];
  for (const cat of categories) {
    const pane = addPane(CATEGORY_NAMES[cat] ?? cat, 'weapons');
    pane.bombs = Object.entries(WEAPONS).some(([id, w]) => w.cat === cat && isExplosive(id));
    for (const [id, w] of Object.entries(WEAPONS)) {
      if (w.cat !== cat) continue;
      weaponItems[id] = createItem(pane, {
        title: w.name,
        art: weaponSvg(id, 'item-svg'),
        blurb: WEAPON_BLURBS[id] ?? '',
        extra: [el('div', 'stats', ...weaponStats(w).map(statBar))],
        onBuy: buy('weapon', id, () => weaponItems[id]),
      });
    }
  }

  const upgradeItems = {};
  const upgradePane = addPane('Vylepšení', 'upgrades');
  for (const [id, u] of Object.entries(UPGRADES)) {
    const pips = u.prices.map(() => el('i'));
    upgradeItems[id] = createItem(upgradePane, {
      title: `${UPGRADE_ICONS[id] ?? ''} ${u.name}`,
      blurb: u.desc,
      extra: [el('div', 'item-who', u.who === 'truck' ? 'Pro auto' : 'Pro tebe'), el('div', 'pips', ...pips)],
      onBuy: buy('upgrade', id, () => upgradeItems[id]),
    });
    upgradeItems[id].pips = pips;
  }

  const moneyText = el('div', 'shop-money');
  const notice = el('div', 'shop-notice', 'Nakupovat jde jen u obchodu během přípravy.');
  const ammoLabel = el('span', null, `Doplnit všechny náboje · ${money(AMMO_PRICE)}`);
  const ammoButton = button('btn-secondary shop-ammo', '', () => {
    if (!ammoButton.disabled) emit('buy', { kind: 'ammo', id: 'ammo' });
  });
  ammoButton.append(el('kbd', null, '0'), ammoLabel);

  const node = el('div', 'modal shop',
    el('div', 'shop-window',
      el('header', 'shop-head',
        el('h2', null, 'Lovecké potřeby', el('small', null, 'u Kachny')),
        moneyText, ammoButton,
        button('btn-close', '✕', close),
      ),
      notice,
      loadout,
      el('div', 'shop-body', el('nav', 'shop-tabs', ...tabs), ...panes.map((p) => p.node)),
      el('footer', 'shop-foot', '1–9 kategorie · šipky výběr · Enter koupit · Q slot k výměně · 0 náboje · B zavřít'),
    ),
  );
  node.hidden = true;

  function paintCursor() {
    panes[active].items.forEach((item, i) => setClass(item.node, 'cursor', i === cursor));
  }

  function select(index) {
    active = index;
    cursor = 0;
    tabs.forEach((tab, i) => setClass(tab, 'active', i === index));
    panes.forEach((pane, i) => setShown(pane.node, i === index));
    paintCursor();
    if (state) refreshLoadout();
  }
  select(0);

  function mark(item, cost, done, doneLabel) {
    const poor = !done && state.me.money < cost;
    item.available = state.canBuy && !done && !poor;
    setClass(item.node, 'done', done);
    setClass(item.node, 'poor', poor);
    setClass(item.node, 'locked', !state.canBuy);
    setText(item.price, done ? doneLabel : cost > 0 ? money(cost) : cost < 0 ? `+${money(-cost)}` : 'zdarma');
    setText(item.tag, done ? '' : poor ? `Chybí ${money(cost - state.me.money)}` : '');
  }

  /** Called with { me, truck, canBuy, inHand: weapon id, event: R.event }; may be called repeatedly while open. */
  function refresh(next) {
    state = next;
    const { me, truck, canBuy } = next;
    const snapshot = JSON.stringify([me.money, me.slots, next.inHand, me.up, truck?.up, canBuy, next.event?.id]);
    if (snapshot === signature) return;
    signature = snapshot;
    setText(moneyText, money(me.money));
    setShown(notice, !canBuy);
    const sale = next.event?.id === 'sale';
    setText(ammoLabel, `Doplnit všechny náboje · ${money(cost(AMMO_PRICE))}`);
    ammoButton.disabled = !canBuy || me.money < cost(AMMO_PRICE);
    for (const [id, item] of Object.entries(weaponItems)) {
      const { old, price } = offer(id), owned = me.slots.includes(id);
      mark(item, price, owned, '✔ MÁŠ');
      setText(item.swap, old && !owned ? `${money(cost(WEAPONS[id].price))} − ${money(refundOf(old))} za: ${WEAPONS[old].name}` : sale && !owned ? `VÝPRODEJ · dřív ${money(WEAPONS[id].price)}` : '');
    }
    refreshLoadout();
    for (const [id, item] of Object.entries(upgradeItems)) {
      const u = UPGRADES[id];
      const level = Number((u.who === 'truck' ? truck?.up?.[id] : me.up?.[id]) ?? 0);
      item.pips.forEach((pip, i) => setClass(pip, 'on', i < level));
      setText(item.swap, sale && level < u.prices.length ? `VÝPRODEJ · dřív ${money(u.prices[level])}` : '');
      mark(item, cost(u.prices[level] ?? 0), level >= u.prices.length, '✔ MAX');
    }
  }

  function key(e) {
    const items = panes[active].items;
    if (/^Digit[1-9]$/.test(e.code) && Number(e.code.slice(5)) <= tabs.length) select(Number(e.code.slice(5)) - 1);
    else if (e.code === 'Digit0') ammoButton.click();
    else if (e.code === 'ArrowRight' || e.code === 'ArrowDown') {
      cursor = (cursor + (e.code === 'ArrowDown' ? 2 : 1)) % items.length;
      paintCursor();
    } else if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') {
      cursor = (cursor - (e.code === 'ArrowUp' ? 2 : 1) + items.length * 2) % items.length;
      paintCursor();
    } else if (e.code === 'KeyQ') {
      const kind = panes[active].bombs ? BOMB : GUN, to = kind === GUN ? BOMB : LOADOUT.size;
      let i = isFull(kind) ? target(kind) : -1;
      if (i >= 0) { i = i + 1 < to ? i + 1 : kind; pickSlot(i); }
    } else if (e.code === 'Enter' || e.code === 'NumpadEnter') items[cursor]?.node.click();
    else return false;
    return true;
  }

  /** Each visit starts without marked slots. */
  function opened() { wanted = {}; fresh = new Set(); signature = ''; }

  return { node, refresh, opened, key };
}
