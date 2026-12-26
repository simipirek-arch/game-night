# Cosmetics Notes (`client/render/models/cosmetics.js`)

## Public API

```js
import { COSMETICS, attachCosmetic, cosmeticsFor } from './client/render/models/cosmetics.js';
```

- **`COSMETICS`**: ordered array of 24 descriptors:
  ```js
  { id: string, name: string /* Czech */, for: 'hunter' | 'animal' | 'both', slot: 'head' | 'eyes' | 'neck' | 'back' | 'body', build(materials?) -> THREE.Group }
  ```
  - `build(materials)` returns a `THREE.Group` (`name = "cosmetic:<id>"`) containing 1–2 `THREE.Mesh` children (3 for `monocle`, where rim+chain and moustache share `bodyMaterial` and the glass pane uses shared `lensMaterial`).
  - Geometry is built once per `id` via `memo` and shared across all actors. `materials` may be omitted, the `materials.js` module object (`{ bodyMaterial }`), `{ body }`, or a `THREE.Material`; by default it uses `bodyMaterial` from `materials.js` (plus one shared translucent `lensMaterial` for the monocle pane).
- **`attachCosmetic(actor, id)` -> `{ group, dispose() } | null`**:
  - Attaches cosmetic `id` to the right bone of a hunter or playable animal (`head`, `neck`, or `chest`; hunter uses `chest` for `neck` since hunters have no separate `neck` bone) using the per-species fit table (`position`, `rotation`, `scale`).
  - Enforces **one item per slot**: attaching a second item in the same slot disposes and removes the first.
  - On hunters, hides baked `hat` (for all `'head'` items except `halo`), `glasses` (slot `'eyes'`), and `neckwear` (slot `'neck'`) via `setShown()`, and restores them automatically on replace, dispose, clear, or `actor.dispose()`.
  - `attachCosmetic(actor, null)` clears and disposes all attached cosmetics on `actor`, restores all baked hunter bones, and returns `null`.
  - Unknown `id` or mismatched `for` (e.g. `christmas_jumper` on an animal, `bell_collar` on a hunter) returns `null` and leaves existing cosmetics untouched.
  - **Lifecycle without editing `actor.js`**: attachment state lives in a `WeakMap` and the first attachment lazily wraps `actor.dispose()` (tracked in a `WeakSet`) so disposing an actor automatically detaches all cosmetic groups and restores baked bones without leaking GPU resources or bone children.
- **`cosmeticsFor(kind)` -> `COSMETIC[]`**:
  - Filters `COSMETICS` for `'hunter'`, `'animal'`, or any playable species key of `ANIMALS` (`'duck'`, `'rabbit'`, `'wolf'`, `'boar'`, `'bear'`). Returns `[]` for unknown kinds.

## Item Table (24 Items)

| # | `id` | Czech `name` | `for` | `slot` | Bone (hunter / animal) | Draw calls | Triangles | Notes |
|---|---|---|---|---|---|---:|---:|---|
| 1 | `santa_hat` | Santova čapka z výprodeje | `both` | `head` | `head` / `head` | 1 | 582 | Scalloped fur cuff, folded crimson cone, gold cord, fur pompom |
| 2 | `christmas_jumper` | Svetr od babičky | `hunter` | `body` | `chest` / — | 1 | 678 | Full front/side cover over vest, crisp two rows of fir trees & central Christmas duck |
| 3 | `sunglasses` | Sluneční brýle pro drsňáky | `both` | `eyes` | `head` / `head` | 1 | 432 | Wraparound dark frame, `G.glass` mirror lenses, temples, gold rivets |
| 4 | `antlers` | Parohy po dědovi | `both` | `head` | `head` / `head` | 1 | 588 | Forehead leather band, burrs, branching multi-tine ivory antlers |
| 5 | `chef_hat` | Čepice šéfkuchaře | `both` | `head` | `head` / `head` | 1 | 580 | Crisp red-trimmed pleated band and 6-lobe billowy toque |
| 6 | `beer_helmet` | Pivní helma na žízeň | `both` | `head` | `head` / `head` | 2 | 776 | Glossy hard hat, two crisp-banded cans, straws routed outside eyes to mouth corners |
| 7 | `crown` | Koruna krále lesa | `both` | `head` | `head` / `head` | 1 | 818 | Crimson velvet cap, flared gold circlet, 6 pearled spires, cabochon gems |
| 8 | `head_duck` | Kachnička na hlavě | `both` | `head` | `head` / `head` | 1 | 602 | Plump yellow duck perched on crown with wings, tail, orange bill & glints |
| 9 | `scarf` | Šála proti průvanu | `both` | `neck` | `chest` / `neck` | 2 | 580 | Crisp red/cream striped knit coils + gravity-vertical fringed tail |
| 10 | `pirate_hat` | Klobouk kapitána Kváka | `both` | `head` | `head` / `head` | 1 | 606 | Real tricorne: tall dome above 3-pointed folded brim, thin gold piping, skull & feather |
| 11 | `propeller_cap` | Kšiltovka s vrtulkou | `both` | `head` | `head` / `head` | 1 | 462 | Crisp 6-panel rainbow beanie, curved visor, brass hub, pitched 2-blade propeller |
| 12 | `traffic_cone` | Kužel ze stavby | `both` | `head` | `head` / `head` | 1 | 320 | Tilted bright-orange safety cone, rounded square rubber base, crisp glowing bands |
| 13 | `saucepan` | Rendlík z kuchyně | `both` | `head` | `head` / `head` | 1 | 370 | Upside-down steel/copper pot, rolled lip, wooden handle, rivets, wire loop |
| 14 | `party_hat` | Narozeninový kornout | `both` | `head` | `head` / `head` | 1 | 520 | Crisp hard-edged stripes + raised confetti dots, ruffled rim puffs, yellow pompom |
| 15 | `halo` | Svatozář skoro svatého | `both` | `head` | `head` / `head` | 1 | 400 | Thin warm-gold metallic ring closer to the head with 4 tiny warm-gold sparkles |
| 16 | `bow_tie` | Motýlek do lesa | `both` | `neck` | `chest` / `neck` | 2 | 452 | Satin neckband + upright crimson polka-dot bow tucked close under the chin |
| 17 | `winter_hat` | Kulich s bambulí | `both` | `head` | `head` / `head` | 1 | 364 | Folded ribbed cuff, crisp Nordic-striped slouch dome, red fur pompom |
| 18 | `viking_helmet` | Vikinská přilba na kachny | `both` | `head` | `head` / `head` | 1 | 712 | Riveted iron dome, bronze bands, collared sweeping curved ivory horns |
| 19 | `flower_crown` | Věneček z louky | `both` | `head` | `head` / `head` | 1 | 604 | Braided vine circlet, 8 leaves, 6 colorful 5-petal meadow blossoms |
| 20 | `sleeping_cap` | Noční čepice pro spáče | `both` | `head` | `head` / `head` | 1 | 428 | Ribbed white cuff, royal-blue drooping tail with crisp white stripes & pompom |
| 21 | `ski_goggles` | Lyžařské brýle do vánice | `both` | `eyes` | `head` / `head` | 1 | 488 | Wraparound foam-padded frame, `G.glass` curved visor, crisp striped head strap |
| 22 | `bell_collar` | Rolnička proti tichému lovu | `animal` | `neck` | — / `neck` | 2 | 362 | Stitched red leather collar + gravity-vertical brass D-ring and gold cowbell |
| 23 | `cape` | Plášť superhrdiny z lesa | `both` | `back` | `chest` / `chest` | 1 | 356 | Billowing lined crimson cape with crisp gold hem, upturned collar & neck cord |
| 24 | `monocle` | Monokl s knírem džentlmena | `both` | `eyes` | `head` / `head` | 3 | 394 | Right-eye gold rim & chain, glass pane, per-species moustache under nose/bill |

All 24 items stay well below the 900-triangle budget (320–818 tris) and use 1–2 draw calls (3 for `monocle`). Stripes and patterns duplicate vertices along colour seams (`hardColor: true` / crisp `poly` relief) so borders stay sharp while normals remain smooth.

## Distance Culling & Shadows

Every cosmetic mesh installs `onBeforeRender`, `onAfterRender`, `onBeforeShadow`, and `onAfterShadow` hooks using `BODY_LODS` (`far: [8, 30]`) and `distanceTo(mesh, camera)` from `client/render/models/lod.js` (including perspective FOV scaling so sniper scopes bring far cosmetics back into view):

- **Near (`d < 8 m`)**: full geometry drawn, shadows enabled (`castShadow = true`, shadow draw range full).
- **Mid (`8 m <= d < 30 m`)**: full geometry drawn, shadows disabled (`castShadow = false` and shadow `drawRange` set to `0`).
- **Far (`d >= 30 m`)**: hidden (`drawRange` set to `0`), shadows disabled.
- Both `onAfterRender` and `onAfterShadow` restore the full `drawRange` so shared geometries are never left truncated for other actors. Zero per-frame heap allocations.

## Hunter Baked Parts & Per-Species Fit

- **Baked hunter bones (`hunterLook.js`)**:
  - Added three rigid child bones at `[0, 0, 0]`: `hat` (child of `head`, holds all `HATS[...]` including `ushanka` ear flaps and baked `antlers`), `glasses` (child of `head`, holds `GLASSES[...]`), and `neckwear` (child of `chest`, holds the baked scarf rings and hanging tail).
  - The underlying organic cranium in `face()` is a closed surface-net ellipsoid with hair across the back/crown and skin on the forehead, so hiding `hat` exposes a clean head with no holes.
  - Because `lod.js` simplifies rigid bone parts separately (`partsOf()`), hiding any of `hat`, `glasses`, or `neckwear` via `setShown()` works cleanly at all LOD levels without altering body geometry, colours, or `test/lod.test.js`.
  - Hunter `head` cosmetics now sit directly on the forehead just above the eyebrows (`y = 0.245, scale = 1.04`); only `head_duck` (perching atop the taller human skull crown), `halo` (which intentionally keeps the baked hat visible and hovers ~7 cm above it), and `ski_goggles` (deeper skull strap) keep small `ITEM_TWEAK` entries.
  - Known remaining overlaps: baked hunter moustache/beard on looks with `beard !== 3 && beard !== 4` can overlap `monocle`'s moustache; `halo` sits close to the tallest baked `beanie` pompom (`0.48 m`) and baked `antlers` (`0.63 m`).
- **Animal fit highlights**:
  - `monocle` places its right-eye rim/lens (`+X`, clearing left-eye eyepatches) with `FIT.eyes` and places its separate `moustache` mesh directly under the nose/over the mouth in `head`-bone local space (as one continuous piece resting on top of the duck's bill right under the nostrils, and at the front of the muzzle on rabbit, wolf, boar, and bear).
  - `beer_helmet` routes straws wide around the cheeks outside the eyes and scales drop height (`STRAW_SCALE_Y`) per species to meet the mouth corners.
  - Animal neck items derive their placement directly from each species' baked `bandana(...)` reference in `animals.js`: `scarf` (plush thicker wool coils) and `bell_collar` place the tube middle line at the bandana's outer radius `r + 0.3 * h` (inner half sunk snugly into the fur, outer half showing) at the same tilt, directly touching the bandana's head-side edge (`+0.62 * h`) with no gap; `bow_tie` hides its strap on animals and places only the upright bow touching the front of the bandana. Bell, bow, and scarf tail sit upright in front of the chest, outside the fur and bandana, and clear of the ground.
  - `christmas_jumper` extends out to `rx = 0.284`, front `z = -0.252`, `power = 2.4` to cover the hunter's vest, pockets, shells, and straps completely while sitting behind the rucksack on the back.
  - Because items are children of animated `THREE.Bone`s, they follow head pitch/nods, recoils, animal abilities, ragdoll tumbles, and dead lying poses automatically.

## First-Person View Visibility

Checked in `client/game/actors.js` and `client/game/game.js`:

- `actors.snapshot()` explicitly skips `if (id === myId) continue;` — the local player has **no** third-person `Actor` model in the scene during first-person play (only the camera-attached `viewModel` hands/weapon is rendered).
- `actors.updateSelf(show, ...)` only creates and renders the local player's `Actor` when `show` is true, which in `game.js` is `chase && me.seat === 0 && game.alive` (third-person outside chase camera while driving the truck). As soon as `show` is false, `updateSelf` removes and disposes the self actor.
- Therefore, cosmetics attached to `actor.bones` **cannot block the first-person camera**, and automatically appear in the third-person truck chase camera if wired into `actors.js`.

## Future Lobby & Network Integration (Not Wired Yet)

Keep changes minimal and completely out of the 30 Hz binary `S` snapshot:

1. **Data shape per player**: a small map or fixed 5-slot tuple `cosmetics: { head?, eyes?, neck?, back?, body? }` (or array of cosmetic IDs / indices into `COSMETICS`). Validate on the server against allowed IDs and slots (ignoring invalid IDs, keeping at most 1 per slot).
2. **Persistence & Lobby UI**:
   - Store the player's chosen cosmetic IDs in `localStorage` (alongside player name / settings).
   - Add a compact wardrobe picker in the lobby UI using `cosmeticsFor('hunter')` and `cosmeticsFor('animal')` grouped by `slot` (plus "Nic" / `null` to clear a slot).
   - Send `{ t: 'cosmetics', items: { head, eyes, neck, back, body } }` (or include in `hello`) whenever the player changes a slot in the lobby.
3. **Server broadcast**:
   - Store `p.cosmetics` on the room player object and include it in `lobby.players[i]` and `R.players[i]` (sent only on change, <= 10 Hz, ~20–40 bytes total — zero impact on the 30 Hz `S` snapshot budget).
   - Because players switch roles between halves (`hunter` ↔ `animal`), keeping separate hunter/animal selections or filtering on the client via `attachCosmetic` (which safely ignores wrong-`for` items) lets players keep e.g. `christmas_jumper` for hunter rounds and `bell_collar` for animal rounds without losing either choice.
4. **Client actor wiring (`client/game/actors.js`)**:
   - When `create(id, info)` builds a player's `Actor` (and in `updateSelf()` for the third-person truck camera), apply each chosen cosmetic with `attachCosmetic(model, cosId)`.
   - No cleanup code is needed in `remove(a)` because `actor.dispose()` already detaches all cosmetics and restores baked bones cleanly.
   - Optionally call `item.build()` during `warm()` / `preload()` in `client/render/models/preload.js` so all 24 memoized geometries are already warm before match start.
