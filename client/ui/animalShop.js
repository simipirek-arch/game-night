// Animal shop ("Černý trh"): all ANIMAL_WEAPONS with SVG silhouettes, stat bars, slot strip (1 natural + 2 carried), refunds and keyboard navigation.
import { priceOf, ANIMALS, ANIMAL_GRIP, ANIMAL_LOADOUT, ANIMAL_WEAPONS, ANIMAL_WEAPON_IDS, LOADOUT } from '../../shared/defs.js';
import { el, button, setText, setClass, setShown } from './dom.js';
import { weaponSvg } from './weapons.js';
import { money } from './text.js';

const CARRIED = ANIMAL_LOADOUT.carried; // 2 carried slots (keys 2 and 3)
const COLS = 3;
const clamp01 = (v) => Math.max(0.06, Math.min(1, v));
const refundOfArm = (id) => Math.round((ANIMAL_WEAPONS[id]?.price ?? 0) * LOADOUT.refund);

function perkText(w) {
  if (w.type === 'natural') return 'Vždy po ruce';
  const tags = [];
  if (w.combo) tags.push('3× kombo');
  if (w.reflect) tags.push('Odráží výbušniny');
  if (w.stun) tags.push('Omráčení');
  if (w.block) tags.push('R: kryt');
  if (w.thrown) tags.push('G: hod');
  if (w.type === 'chain') tags.push('Drž LMB');
  if (w.type === 'ranged') tags.push(w.auto ? 'Automat' : 'Dvojstřel');
  if (w.truckDmg >= 100 || w.truckDps >= 100) tags.push('Ničí auto');
  return tags.join(' · ');
}

/** Computes 3 compact stat rows for an animal weapon, accounting for the species' grip strength. */
function armStats(id, species) {
  const w = ANIMAL_WEAPONS[id];
  const grip = ANIMAL_GRIP[species] ?? 1;
  if (w.type === 'natural') {
    const atk = ANIMALS[species]?.atk ?? { dmg: 25, cooldown: 0.6, range: 2.2 };
    return [
      ['Síla', clamp01(atk.dmg / 115), String(atk.dmg)],
      ['Rychlost', clamp01((1 / atk.cooldown) / 2.6), `${(1 / atk.cooldown).toFixed(1)}/s`],
      ['Dosah', clamp01(atk.range / 4.0), `${atk.range.toFixed(1)} m`],
    ];
  }
  if (w.type === 'chain') {
    const dps = Math.round(w.dps * grip);
    return [
      ['Síla/s', clamp01(dps / 165), String(dps)],
      ['Dosah', clamp01(w.range / 4.0), `${w.range.toFixed(1)} m`],
      ['Nádrž', clamp01(w.fuel / 6), `${w.fuel} s`],
    ];
  }
  if (w.type === 'ranged') {
    const dmg = w.dmg * (w.pellets ?? 1);
    return [
      ['Síla', clamp01(dmg / 115), String(dmg)],
      ['Kadence', clamp01(w.rpm / 520), `${w.rpm}`],
      ['Zásobník', clamp01(w.mag / 24), `${w.mag}`],
    ];
  }
  const dmg = Math.round(w.dmg * grip);
  return [
    ['Síla', clamp01(dmg / 115), w.combo ? `${dmg}×` : String(dmg)],
    ['Rychlost', clamp01((1 / w.cooldown) / 2.6), `${(1 / w.cooldown).toFixed(1)}/s`],
    ['Dosah', clamp01(w.range / 4.0), `${w.range.toFixed(1)} m`],
  ];
}

function createStatRow() {
  const label = el('span');
  const fill = el('i');
  const val = el('b');
  return { node: el('div', 'stat', label, el('div', 'bar', fill), val), label, fill, val };
}

function normalizeArms(me) {
  const raw = Array.isArray(me?.arms) ? me.arms : [];
  const filtered = raw[0] === 'natural' ? raw.slice(1) : raw;
  return Array.from({ length: CARRIED }, (_, i) => filtered[i] || null);
}

export function createAnimalShop(emit, close) {
  let state = null;
  let cursor = 0;
  let wanted = null; // 0 or 1 (index into carried arms)
  let fresh = new Set();
  let signature = '';

  // --- Slot strip: slot 1 (natural) + slots 2-3 (carried) ---
  const naturalArt = el('div', 'ashop-slot-art', weaponSvg('natural', 'loadout-svg'));
  const naturalName = el('strong', null, ANIMAL_WEAPONS.natural.name);
  const naturalNote = el('small', null, 'vlastní síly');
  const naturalCell = el('div', 'loadout-cell ashop-slot-natural',
    el('div', 'loadout-pick ashop-pick-static', el('kbd', null, '1'), naturalArt, el('div', 'ashop-slot-text', naturalName, naturalNote)),
    el('div', 'ashop-slot-perm', 'Vždy připraveno'),
  );

  const carriedCells = Array.from({ length: CARRIED }, (_, i) => {
    const art = el('div', 'ashop-slot-art');
    const name = el('strong');
    const note = el('small');
    const pickButton = button('loadout-pick', '', () => pickSlot(i));
    pickButton.append(el('kbd', null, String(i + 2)), art, el('div', 'ashop-slot-text', name, note));
    const sellButton = button('loadout-sell', '', () => {
      if (!state?.canBuy) return;
      emit('sell', { arm: true, slot: i });
    });
    return {
      node: el('div', 'loadout-cell', pickButton, sellButton),
      art, name, note, pickButton, sellButton, artId: '',
    };
  });

  const loadoutInfo = el('p', 'loadout-info');
  const loadout = el('div', 'loadout ashop-loadout',
    el('div', 'ashop-slot-row', naturalCell, ...carriedCells.map((c) => c.node)),
    loadoutInfo,
  );

  function pickSlot(i) {
    const arms = normalizeArms(state?.me);
    if (!arms[i]) return;
    wanted = i;
    signature = '';
    refresh(state);
  }

  function targetSlot(arms) {
    if (wanted !== null && arms[wanted]) return wanted;
    // Prefer the cheapest carried weapon that was not just bought during this visit.
    let best = -1;
    for (let i = 0; i < CARRIED; i++) {
      if (arms[i] && !fresh.has(arms[i]) && (best < 0 || (ANIMAL_WEAPONS[arms[i]]?.price ?? 0) < (ANIMAL_WEAPONS[arms[best]]?.price ?? 0))) {
        best = i;
      }
    }
    if (best >= 0) return best;
    return arms[0] && (ANIMAL_WEAPONS[arms[0]]?.price ?? 0) <= (ANIMAL_WEAPONS[arms[1]]?.price ?? 0) ? 0 : 1;
  }

  const cost = (id) => priceOf(ANIMAL_WEAPONS[id].price ?? 0, state?.event);
  function offer(id, arms) {
    const w = ANIMAL_WEAPONS[id];
    const full = arms.every(Boolean);
    const slot = full ? targetSlot(arms) : undefined;
    const old = full ? arms[slot] : null;
    const refund = old ? refundOfArm(old) : 0;
    return { slot, old, refund, price: cost(id) - refund };
  }

  // --- 3x3 grid of all 9 ANIMAL_WEAPONS ---
  const items = ANIMAL_WEAPON_IDS.map((id, idx) => {
    const w = ANIMAL_WEAPONS[id];
    const price = el('span', 'item-price');
    const swap = el('span', 'item-swap');
    const tag = el('span', 'item-tag');
    const perk = perkText(w);
    const statRows = [createStatRow(), createStatRow(), createStatRow()];
    const art = el('div', 'ashop-card-art', weaponSvg(id, 'ashop-svg'));

    const node = button('item ashop-item', '', () => buyItem(idx));
    const meta = el('div', 'ashop-meta',
      perk ? el('span', 'ashop-perk', perk) : null,
      swap,
    );
    node.append(
      el('div', 'item-head',
        el('div', 'ashop-title', el('kbd', null, String(idx + 1)), el('strong', null, w.name)),
        price,
      ),
      art,
      el('p', 'item-blurb', w.desc),
      meta,
      el('div', 'stats', ...statRows.map((r) => r.node)),
      tag,
    );
    node.addEventListener('pointerenter', () => {
      cursor = idx;
      paintCursor();
    });
    return { id, node, price, swap, tag, statRows, available: false };
  });

  function buyItem(idx) {
    const item = items[idx];
    if (!item || !item.available || !state) return;
    const arms = normalizeArms(state.me);
    const { slot } = offer(item.id, arms);
    emit('buy', { kind: 'arm', id: item.id, slot });
    fresh.add(item.id);
    wanted = null;
  }

  const gripBadge = el('span', 'ashop-grip');
  const moneyText = el('div', 'shop-money');
  const notice = el('div', 'shop-notice', 'Nakupovat jde jen v přípravě, po smrti nebo u spawnu zvěře.');

  const node = el('div', 'modal animal-shop',
    el('div', 'shop-window ashop-window',
      el('header', 'shop-head',
        el('h2', null, 'Černý trh', el('small', null, 'výbava pro naštvanou zvěř')),
        gripBadge,
        moneyText,
        button('btn-close', '✕', close),
      ),
      notice,
      loadout,
      el('div', 'ashop-grid', ...items.map((it) => it.node)),
      el('footer', 'shop-foot', '1–9 vybrat/koupit · šipky výběr · Enter koupit · Q slot k výměně · B zavřít'),
    ),
  );
  node.hidden = true;

  function paintCursor() {
    items.forEach((item, i) => setClass(item.node, 'cursor', i === cursor));
  }
  paintCursor();

  function refreshLoadout(arms, species, canBuy) {
    const animal = ANIMALS[species];
    setText(naturalName, animal ? animal.atk.name : ANIMAL_WEAPONS.natural.name);
    setText(naturalNote, animal ? `${animal.icon} ${animal.name}` : 'vlastní síly');

    const full = arms.every(Boolean);
    const outIdx = full ? targetSlot(arms) : -1;

    carriedCells.forEach((cell, i) => {
      const id = arms[i];
      const out = !!id && outIdx === i;
      if (cell.artId !== (id ?? '')) {
        cell.artId = id ?? '';
        cell.art.replaceChildren(...(id ? [weaponSvg(id, 'loadout-svg')] : []));
      }
      setText(cell.name, id ? (ANIMAL_WEAPONS[id]?.name ?? id) : 'volno');
      setText(cell.note, out ? 'půjde pryč' : id ? 'nesená zbraň' : 'slot na zbraň');
      setClass(cell.node, 'free', !id);
      setClass(cell.node, 'target', out);
      cell.pickButton.disabled = !id;
      setShown(cell.sellButton, !!id);
      if (!id) return;
      const refund = refundOfArm(id);
      cell.sellButton.disabled = !canBuy;
      setText(cell.sellButton, refund > 0 ? `Prodat za ${money(refund)}` : 'Zahodit (0 $)');
    });

    if (full) {
      const oldId = arms[outIdx];
      const refund = refundOfArm(oldId);
      const refundNote = refund > 0 ? ` (vrátí se ${money(refund)})` : ' (zdarma)';
      setText(loadoutInfo, `Oba sloty máš plné. Nákup nahradí: ${ANIMAL_WEAPONS[oldId]?.name ?? oldId}${refundNote}. Jiný slot vybereš kliknutím nebo klávesou Q.`);
    } else {
      const free = arms.filter((a) => !a).length;
      setText(loadoutInfo, `Volné sloty na zbraně: ${free} ze ${CARRIED}. Zbraně přežijí smrt a vydrží celý poločas.`);
    }
    setClass(loadoutInfo, 'warn', full);
  }

  function refresh(next) {
    state = next;
    const { me, canBuy } = next;
    const arms = normalizeArms(me);
    const species = me?.species ?? 'wolf';
    const snapshot = JSON.stringify([me?.money ?? 0, arms, species, canBuy, wanted, state?.event?.id]);
    if (snapshot === signature) return;
    signature = snapshot;

    const animal = ANIMALS[species];
    const grip = ANIMAL_GRIP[species] ?? 1;
    setText(gripBadge, animal ? `${animal.icon} ${animal.name} · síla ×${grip.toFixed(2).replace(/0$/, '')}` : '');
    setText(moneyText, money(me?.money ?? 0));
    setShown(notice, !canBuy);
    refreshLoadout(arms, species, canBuy);

    for (const item of items) {
      const w = ANIMAL_WEAPONS[item.id];
      const rows = armStats(item.id, species);
      rows.forEach(([label, frac, text], i) => {
        setText(item.statRows[i].label, label);
        item.statRows[i].fill.style.transform = `scaleX(${frac.toFixed(3)})`;
        setText(item.statRows[i].val, text);
      });

      if (w.type === 'natural') {
        item.available = false;
        setClass(item.node, 'done', true);
        setClass(item.node, 'poor', false);
        setClass(item.node, 'locked', false);
        setText(item.price, '✔ VŽDY');
        setText(item.swap, '');
        setText(item.tag, 'Slot 1');
        continue;
      }

      const owned = arms.includes(item.id);
      const { old, refund, price } = offer(item.id, arms);
      const poor = !owned && (me?.money ?? 0) < price;
      item.available = !!canBuy && !owned && !poor;

      setClass(item.node, 'done', owned);
      setClass(item.node, 'poor', poor);
      setClass(item.node, 'locked', !canBuy);
      setText(item.price, owned ? '✔ MÁŠ' : price > 0 ? money(price) : price < 0 ? `+${money(-price)}` : 'zdarma');
      setText(item.swap, old && !owned
        ? (refund > 0 ? `${money(cost(item.id))} − ${money(refund)} za: ${ANIMAL_WEAPONS[old]?.name ?? old}` : `Nahradí: ${ANIMAL_WEAPONS[old]?.name ?? old}`)
        : state?.event?.id === 'sale' && !owned ? `VÝPRODEJ · dřív ${money(w.price)}` : '');
      setText(item.tag, owned ? '' : poor ? `Chybí ${money(price - (me?.money ?? 0))}` : '');
    }
  }

  function key(e) {
    if (e.code === 'KeyB' || e.code === 'Escape') {
      close();
      return true;
    }
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (digit) {
      const idx = Number(digit[1]) - 1;
      if (idx < items.length) {
        cursor = idx;
        paintCursor();
        if (items[idx].available) buyItem(idx);
      }
      return true;
    }
    if (e.code === 'ArrowRight') {
      cursor = (cursor + 1) % items.length;
      paintCursor();
      return true;
    }
    if (e.code === 'ArrowLeft') {
      cursor = (cursor - 1 + items.length) % items.length;
      paintCursor();
      return true;
    }
    if (e.code === 'ArrowDown') {
      cursor = (cursor + COLS) % items.length;
      paintCursor();
      return true;
    }
    if (e.code === 'ArrowUp') {
      cursor = (cursor - COLS + items.length) % items.length;
      paintCursor();
      return true;
    }
    if (e.code === 'KeyQ') {
      const arms = normalizeArms(state?.me);
      if (arms.every(Boolean)) {
        const cur = targetSlot(arms);
        pickSlot((cur + 1) % CARRIED);
      }
      return true;
    }
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      buyItem(cursor);
      return true;
    }
    return false;
  }

  function opened() {
    wanted = null;
    fresh = new Set();
    signature = '';
    cursor = 1; // focus first buyable weapon (machete/bat) by default
    paintCursor();
  }

  return { node, refresh, opened, key };
}
