// The lifetime profile, the hats that are worn and the friends' cards in localStorage. Every change reads the newest state first, so two
// tabs do not overwrite each other. Without storage (private windows) everything lasts as long as the page.
import { cleanCard, closeStale, exportCode, freshProfile, importCode, lastMatches, makeCard, mergeProfile, parseProfile, record, totals } from '../../shared/profile.js';
import { HATS, cleanHats, unlockedHats } from '../../shared/hats.js';

const PROFILE = 'bgn.profile', WARDROBE = 'bgn.hats', FRIENDS = 'bgn.friends';
const MAX_FRIENDS = 30;

const memory = new Map();
function read(key) {
  try { return localStorage.getItem(key) ?? memory.get(key) ?? null; } catch { return memory.get(key) ?? null; }
}
function write(key, value) {
  const text = JSON.stringify(value);
  try { localStorage.setItem(key, text); memory.delete(key); } catch { memory.set(key, text); }
}
function parse(text) { try { return JSON.parse(text); } catch { return null; } }
const cleanName = (v) => [...(typeof v === 'string' ? v : '')].slice(0, 20).join('');
const ids = (v) => (Array.isArray(v) ? HATS.map((h) => h.id).filter((id) => v.includes(id)) : []);

export function createProfileStore() {
  const listeners = [];
  const tell = () => { for (const fn of listeners) fn(); };
  window.addEventListener?.('storage', (e) => { if (e.key === null || [PROFILE, WARDROBE, FRIENDS].includes(e.key)) tell(); });

  function load() {
    const text = read(PROFILE), p = text === null ? freshProfile() : parseProfile(text);
    if (text === null || closeStale(p, Date.now()) || !text.includes(p.id)) write(PROFILE, p); // a new id has to stay the same from now on
    return p;
  }
  const wardrobe = () => { const w = parse(read(WARDROBE)) ?? {}; return { on: cleanHats(w.on), told: ids(w.told), seen: ids(w.seen) }; };
  const friends = () => {
    const list = parse(read(FRIENDS)), out = new Map();
    if (Array.isArray(list)) for (const f of list) { const card = cleanCard(f), at = Number(f?.at); if (card) out.set(card.id, { ...card, name: cleanName(f.name) || '?', at: at > 0 && at < 8e15 ? at : 0 }); }
    return [...out.values()].sort((a, b) => b.at - a.at).slice(0, MAX_FRIENDS);
  };

  // Two tabs that write in the same millisecond can lose one of the two changes. A finished match is therefore looked up again a moment
  // later (at another moment in each tab) and added if it is missing.
  let sure = [], sureTimer = 0;
  function makeSure(msg) {
    sure.push(msg);
    clearTimeout(sureTimer);
    sureTimer = setTimeout(() => { const l = sure, p = load(); sure = []; if (l.filter((m) => record(p, m, Date.now())).length) { write(PROFILE, p); tell(); } }, 300 + Math.random() * 1200);
  }

  const store = {
    /** fn() after every change, also one of another tab. */
    onChange(fn) { listeners.push(fn); },
    get id() { return load().id; },
    totals: () => totals(load()),
    last: () => lastMatches(load()),
    card: () => makeCard(load()),
    /** The message `mine`. Returns true when that match is over and has just been added. */
    record(msg) {
      const p = load();
      if (!record(p, msg, Date.now())) return false;
      write(PROFILE, p);
      tell();
      if (msg.end === true) makeSure(msg);
      return msg.end === true;
    },
    export: () => exportCode(load()),
    /** false = the code is damaged. */
    import(code) {
      const other = importCode(code);
      if (!other) return false;
      write(PROFILE, mergeProfile(load(), other));
      const w = wardrobe();
      write(WARDROBE, { ...w, told: unlockedHats(store.totals()) }); // earned long ago
      tell();
      return true;
    },

    // --- hats ---
    wearing: () => wardrobe().on,
    /** kind 'hunter' | 'animal', id or null. */
    wear(kind, id) {
      const w = wardrobe(), on = [...w.on];
      on[kind === 'hunter' ? 0 : 1] = id;
      write(WARDROBE, { ...w, on: cleanHats(on) });
      tell();
    },
    /** Hats unlocked since it was asked last: each is told once. */
    news() {
      const w = wardrobe(), t = totals(load()), all = unlockedHats(t), fresh = all.filter((id) => !w.told.includes(id) && HATS.find((h) => h.id === id).need);
      if (fresh.length) write(WARDROBE, { ...w, told: all });
      return fresh;
    },
    /** Unlocked, but not looked at in the wardrobe yet. */
    unseen() { const { seen } = wardrobe(); return unlockedHats(totals(load())).filter((id) => !seen.includes(id) && HATS.find((h) => h.id === id).need); },
    see() { const w = wardrobe(), seen = unlockedHats(totals(load())); if (seen.some((id) => !w.seen.includes(id))) { write(WARDROBE, { ...w, seen }); tell(); } },

    // --- the party ---
    friends,
    /** The message `cards`: who is here now. Returns their ids. */
    meet(list) {
      const me = store.id, known = new Map(friends().map((f) => [f.id, f])), here = new Set(), at = Date.now();
      for (const f of Array.isArray(list) ? list.slice(0, 16) : []) {
        const card = cleanCard(f);
        if (!card || card.id === me) continue;
        here.add(card.id);
        known.set(card.id, { ...card, name: cleanName(f.name) || '?', at });
      }
      write(FRIENDS, [...known.values()].sort((a, b) => b.at - a.at).slice(0, MAX_FRIENDS));
      tell();
      return here;
    },
  };
  return store;
}
