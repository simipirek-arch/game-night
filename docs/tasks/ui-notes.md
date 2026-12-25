# UI & Audio v2 Notes (branch `neon/ui`)

## Interface additions

### `createUI(root)` (`client/ui/ui.js`)
- `ui.animalShop(open, { me, canBuy })` / `ui.isAnimalShopOpen()`
  - Opens/refreshes the animal black-market shop ("Černý trh") with all `ANIMAL_WEAPONS`, SVG silhouettes, species-grip stat bars, 1 natural + 2 carried slot strip, 50 % refunds and full keyboard control (`B`/`Esc` close, `1–9` select/buy, arrows, `Enter`, `Q` cycles replaced slot).
  - Emits `buy { kind: 'arm', id, slot }` (`slot` is `0` or `1` into `P.arms`, or `undefined` when a carried slot is free) and `sell { arm: true, slot }`.
- `ui.dmgNumber({ x, y, amt, kind })`
  - Pooled 24-node floating damage numbers at normalised screen coordinates `x, y` in `0..1`, `kind`: `'hit' | 'head' | 'kill' | 'block'`. Uses inline SVG skull/shield icons and obeys `settings.dmgNumbers`.
- `ui.killcam({ name, weapon, hp, maxHp? } | null)`
  - Bottom-center killcam overlay showing killer name (`textContent`), weapon SVG silhouette + Czech name, and remaining HP bar. Auto-hides when the player becomes `alive` or when called with `null`.
- `ui.streak(count, label?)`
  - Displays Czech multi-kill streak callouts above screen centre. Also auto-detects alive streaks from `me.streak` or `me.kills` increments inside `hud()` if the core does not call `ui.streak` directly.
- `ui.loading(pct, text)`
  - Updates the loading screen progress bar (`pct` accepts `0..1` or `0..100`) and status text while rotating Czech gameplay tips.
- `ui.hud(state)` additions (fully backwards-compatible with v1 calls):
  - `state.arms`: `{ list, selected, fuel, ammo, reloading?, blocking?, revving? }` for animal HUD slots, chainsaw fuel bar, ranged animal ammo, pan block state, and dynamic `LMB` label.
  - `state.R.event`: `{ id, name, desc } | null` displayed below the topbar.
  - `state.me.bounty`: numeric bounty (or `{ amount }`) displayed as a Wanted badge above vitals.
  - `state.spectating`: optional player object or player `id` displayed in the bottom-center spectator bar.
  - `state.flags`: optional actor flags (`F.AIM` = pan block, `F.RELOAD` = chainsaw revving / reloading).

### Weapon silhouettes (`client/ui/weapons.js`)
- `weaponSvg(id, cls)` returns an inline `currentColor` `<svg viewBox="0 0 96 36">` for all 24 hunter weapons, all 9 animal weapons, and special kill causes (`kick`, `truck`, `runover`, `poop`, `dive`, `quake`).
- Exports `HUNTER_SILHOUETTE_IDS`, `ANIMAL_SILHOUETTE_IDS`, `hasWeaponSvg(id)`.

### Settings (`client/ui/settings.js`, `client/ui/pause.js`)
- Persisted under `bgn.settings`, emitted via `setting { key, value }`.
- Old v1 keys (`quality`, `fov`, `sens`, `volume`, `invertY`) remain 100 % compatible.
- Full v2 key set and defaults:
  - `quality`: `'auto'` (`'auto' | 'low' | 'medium' | 'high' | 'ultra'`)
  - `fov`: `90` (`70..110`)
  - `sens`: `1` (`0.2..3`)
  - `aimSens`: `0.8` (`0.2..2`)
  - `volume`: `0.7` (`0..1`)
  - `music`: `0.35` (`0..1`)
  - `invertY`: `false`
  - `toggleAim`: `false`
  - `toggleCrouch`: `false`
  - `reduceShake`: `false`
  - `dmgNumbers`: `true`
  - `crosshairColor`: `'#f6e7c4'`
  - `crosshairSize`: `1` (`0.6..2`)
- `dmgNumbers`, `crosshairColor`, and `crosshairSize` take effect inside the UI layer immediately; the rest are emitted to `main.js` / `game.js`.

### `createAudio()` (`client/ui/audio.js`, `client/ui/sounds.js`, `client/ui/synth.js`)
- All V2.md sounds synthesized and listed in `SOUND_NAMES`:
  `swing_light`, `swing_heavy`, `hit_flesh`, `hit_metal`, `clang` (frying pan), `bat_hit`, `saw_start`, `saw_stop`, `nail`, `sawnoff`, `stab`, `chop`, `reflect`, `stun`, `kill_confirm`, `low_hp`, `whoosh`, `shell`, `ricochet`, `splash`, `music_prep`, `music_live`, `music_last30` (plus `shot_nailgun` and `shot_sawnoff` aliases).
- Richer gunshots: transient crack + low body + mechanical click + fast O(N) multi-tap reverb tail; positional playback applies distance-based lowpass filtering beyond 14 m.
- New audio methods:
  - `audio.saw(id, on, load = 0, pos)` — per-actor continuous 2-stroke chainsaw loop with idle / rev / cutting-load modulation.
  - `audio.heartbeat(intensity)` — low-HP lub-dub loop (`0..1`, `<= 0.05` stops cleanly).
  - `audio.setMusic(id)` — seamless looping playback of `'music_prep' | 'music_live' | 'music_last30' | null` (also triggered if passed to `audio.play('music_*')`).
  - `audio.setMusicVolume(0..1)` — independent music volume control (defaults to `0.35`).
- Ducking bus dips ambience, music, and quieter SFX under nearby `boom`/`quake` explosions; 32-voice cap + master compressor prevent clipping; offline buffers synthesize at 24 kHz for fast `unlock()` (< 1 s).

## Known notes / integration points for core
- `client/main.js` (owned by game-core) currently forwards `sell { slot }` without `arm`, handles only `volume`/`quality` in `setting` events, and does not yet call `audio.setMusicVolume(ui.settings.music)`, `ui.loading(pct, text)`, `ui.animalShop`, `ui.dmgNumber`, `ui.killcam`, `audio.saw`, `audio.heartbeat`, or `audio.setMusic`. All UI/audio endpoints are backwards-compatible with v1 `main.js`/`game.js` and ready for v2 core wiring.
- All player names and chat messages go strictly through `textContent` (avatars use only a numeric hash of the name).
- Verified by manual code inspection (no terminal available in this session); supervisor runs `npm run build`, `node --test`, and 1280×720 / 1920×1080 browser checks.
