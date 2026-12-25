// The hunters' shop: weapons by category, hunter and truck upgrades, ammo refill.
import { AMMO_PRICE, UPGRADES, WEAPONS } from '../../shared/defs.js';
import { el, button, setText, setClass, setShown } from './dom.js';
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

  function createItem(pane, { title, blurb, extra, onBuy }) {
    const price = el('span', 'item-price');
    const tag = el('span', 'item-tag');
    const node = button('item', '', onBuy);
    node.append(
      el('div', 'item-head', el('strong', null, title), price),
      el('p', 'item-blurb', blurb),
      ...extra,
      tag,
    );
    node.addEventListener('pointerenter', () => {
      cursor = pane.items.findIndex((i) => i.node === node);
      paintCursor();
    });
    const item = { node, price, tag, available: false };
    pane.items.push(item);
    pane.node.append(node);
    return item;
  }

  const buy = (kind, id, item) => () => {
    if (item().available) emit('buy', { kind, id });
  };

  const weaponItems = {};
  const categories = [...new Set(Object.values(WEAPONS).map((w) => w.cat))];
  for (const cat of categories) {
    const pane = addPane(CATEGORY_NAMES[cat] ?? cat, 'weapons');
    for (const [id, w] of Object.entries(WEAPONS)) {
      if (w.cat !== cat) continue;
      weaponItems[id] = createItem(pane, {
        title: w.name,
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
      el('div', 'shop-body', el('nav', 'shop-tabs', ...tabs), ...panes.map((p) => p.node)),
      el('footer', 'shop-foot', '1–9 kategorie · šipky výběr · Enter koupit · 0 náboje · B zavřít'),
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
  }
  select(0);

  function mark(item, cost, done, doneLabel) {
    const poor = !done && state.me.money < cost;
    item.available = state.canBuy && !done && !poor;
    setClass(item.node, 'done', done);
    setClass(item.node, 'poor', poor);
    setClass(item.node, 'locked', !state.canBuy);
    setText(item.price, done ? doneLabel : cost ? money(cost) : 'zdarma');
    setText(item.tag, done ? '' : poor ? `Chybí ${money(cost - state.me.money)}` : '');
  }

  /** Called with { me, truck, canBuy }; may be called repeatedly while open. */
  function refresh(next) {
    state = next;
    const { me, truck, canBuy } = next;
    const snapshot = JSON.stringify([me.money, me.guns, me.up, truck?.up, canBuy]);
    if (snapshot === signature) return;
    signature = snapshot;
    setText(moneyText, money(me.money));
    setShown(notice, !canBuy);
    ammoButton.disabled = !canBuy || me.money < AMMO_PRICE;
    for (const [id, item] of Object.entries(weaponItems)) {
      mark(item, WEAPONS[id].price, me.guns.includes(id), '✔ MÁŠ');
    }
    for (const [id, item] of Object.entries(upgradeItems)) {
      const u = UPGRADES[id];
      const level = Number((u.who === 'truck' ? truck?.up?.[id] : me.up?.[id]) ?? 0);
      item.pips.forEach((pip, i) => setClass(pip, 'on', i < level));
      mark(item, u.prices[level] ?? 0, level >= u.prices.length, '✔ MAX');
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
    } else if (e.code === 'Enter' || e.code === 'NumpadEnter') items[cursor]?.node.click();
    else return false;
    return true;
  }

  return { node, refresh, key };
}
