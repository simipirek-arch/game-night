# Cosmetics Notes (`client/render/models/cosmetics.js`)

## Public API

```js
import { COSMETICS, attachCosmetic, cosmeticsFor } from './client/render/models/cosmetics.js';
```

- **`COSMETICS`**: ordered array of 24 descriptors:
  ```js
  { id: string, name: string /* Czech */, for: 'hunter' | 'animal' | 'both', slot: 'head' | 'eyes' | 'neck' | 'back' | 'body', build(materials?) -> THREE.Group }
  ```
  - `build(materials)` returns a `THREE.Group` (`name = "cosmetic:<id>"`) containing 1 (or 2 for `monocle`) `THREE.Mesh` children.
  - Geometry is built once per `id` via `memo` and shared across all actors. `materials` may be omitted, the `materials.js` module object (`{ bodyMaterial }`), `{ body }`, or a `THREE.Material`; by default it uses `bodyMaterial` from `materials.js` (plus one shared translucent `lensMaterial` for the monocle pane).
- **`attachCosmetic(actor, id)` -> `{ group, dispose() } | null`**:
  - Attaches cosmetic `id` to the right bone of a hunter or playable animal (`head`, `neck`, or `chest`; hunter uses `chest` for `neck` since hunters have no separate `neck` bone) using the per-species fit table (`position`, `rotation`, `scale`).
  - Enforces **one item per slot**: attaching a second item in the same slot disposes and removes the first.
  - `attachCosmetic(actor, null)` clears and disposes all attached cosmetics on `actor` and returns `null`.
  - Unknown `id` or mismatched `for` (e.g. `christmas_jumper` on an animal, `bell_collar` on a hunter) returns `null` and leaves existing cosmetics untouched.
  - **Lifecycle without editing `actor.js`**: attachment state lives in a `WeakMap` and the first attachment lazily wraps `actor.dispose()` (tracked in a `WeakSet`) so disposing an actor automatically detaches all cosmetic groups without leaking GPU resources or bone children.
- **`cosmeticsFor(kind)` -> `COSMETIC[]`**:
  - Filters `COSMETICS` for `'hunter'`, `'animal'`, or any playable species key of `ANIMALS` (`'duck'`, `'rabbit'`, `'wolf'`, `'boar'`, `'bear'`). Returns `[]` for unknown kinds.

## Item Table (24 Items)

| # | `id` | Czech `name` | `for` | `slot` | Bone (hunter / animal) | Draw calls | Triangles | Notes |
|---|---|---|---|---|---|---:|---:|---|
| 1 | `santa_hat` | Santova čapka z výprodeje | `both` | `head` | `head` / `head` | 1 | 582 | Scalloped fur cuff, folded crimson cone, gold cord, fur pompom |
| 2 | `christmas_jumper` | Svetr od babičky | `hunter` | `body` | `chest` / — | 1 | 676 | Nordic red/green/white knit over vest, ribbed collar & hem, gold buttons |
| 3 | `sunglasses` | Sluneční brýle pro drsňáky | `both` | `eyes` | `head` / `head` | 1 | 432 | Wraparound dark frame, `G.glass` mirror lenses, temples, gold rivets |
| 4 | `antlers` | Parohy po dědovi | `both` | `head` | `head` / `head` | 1 | 512 | Leather headband, burrs, branching multi-tine ivory antlers |
| 5 | `chef_hat` | Čepice šéfkuchaře | `both` | `head` | `head` / `head` | 1 | 612 | Pleated band with red trim and 6-lobe billowy toque |
| 6 | `beer_helmet` | Pivní helma na žízeň | `both` | `head` | `head` / `head` | 1 | 792 | Glossy hard hat, two pilsner cans in cages, striped drinking straws |
| 7 | `crown` | Koruna krále lesa | `both` | `head` | `head` / `head` | 1 | 818 | Crimson velvet cap, flared gold circlet, 6 pearled spires, cabochon gems |
| 8 | `head_duck` | Kachnička na hlavě | `both` | `head` | `head` / `head` | 1 | 602 | Plump yellow duck perched on crown with wings, tail, orange bill & glints |
| 9 | `scarf` | Šála proti průvanu | `both` | `neck` | `chest` / `neck` | 1 | 564 | Double ribbed knit coil in red/cream stripes, draped fringed tail |
| 10 | `pirate_hat` | Klobouk kapitána Kváka | `both` | `head` | `head` / `head` | 1 | 458 | Weathered leather dome, gold-trimmed upturned brim, red plume, skull badge |
| 11 | `propeller_cap` | Kšiltovka s vrtulkou | `both` | `head` | `head` / `head` | 1 | 462 | 6-panel rainbow beanie, curved visor, brass hub, pitched 2-blade propeller |
| 12 | `traffic_cone` | Kužel ze stavby | `both` | `head` | `head` / `head` | 1 | 448 | Tilted bright-orange safety cone, rounded square rubber base, glowing bands |
| 13 | `saucepan` | Rendlík z kuchyně | `both` | `head` | `head` / `head` | 1 | 370 | Upside-down steel/copper pot, rolled lip, wooden handle, rivets, wire loop |
| 14 | `party_hat` | Narozeninový kornout | `both` | `head` | `head` / `head` | 1 | 480 | Glossy polka-striped cone, ruffled puff trim, yellow fur pompom |
| 15 | `halo` | Svatozář skoro svatého | `both` | `head` | `head` / `head` | 1 | 372 | Floating glowing gold torus with 4 orbiting 4-point sparkles |
| 16 | `bow_tie` | Motýlek do lesa | `both` | `neck` | `chest` / `neck` | 1 | 452 | Satin neckband, pleated crimson polka-dot wings, central knot |
| 17 | `winter_hat` | Kulich s bambulí | `both` | `head` | `head` / `head` | 1 | 364 | Folded vertically ribbed cuff, Nordic-striped slouch dome, red fur pompom |
| 18 | `viking_helmet` | Vikinská přilba na kachny | `both` | `head` | `head` / `head` | 1 | 712 | Riveted iron dome, bronze bands, collared sweeping curved ivory horns |
| 19 | `flower_crown` | Věneček z louky | `both` | `head` | `head` / `head` | 1 | 604 | Braided vine circlet, 8 leaves, 6 colorful 5-petal meadow blossoms |
| 20 | `sleeping_cap` | Noční čepice pro spáče | `both` | `head` | `head` / `head` | 1 | 404 | Ribbed white cuff, drooping blue/white striped tail, fluffy tassel |
| 21 | `ski_goggles` | Lyžařské brýle do vánice | `both` | `eyes` | `head` / `head` | 1 | 488 | Wraparound foam-padded frame, `G.glass` curved visor, striped head strap |
| 22 | `bell_collar` | Rolnička proti tichému lovu | `animal` | `neck` | — / `neck` | 1 | 362 | Stitched red leather collar, brass buckle, D-ring, chunky gold bell |
| 23 | `cape` | Plášť superhrdiny z lesa | `both` | `back` | `chest` / `chest` | 1 | 356 | Billowing lined crimson cape with gold hem, upturned collar & neck cord |
| 24 | `monocle` | Monokl s knírem džentlmena | `both` | `eyes` | `head` / `head` | 2 | 394 | Right-eye gold rim & chain, translucent glass pane, curled handlebar moustache |

All 24 items stay under the 900-triangle budget (356–818 tris) and use 1 draw call except `monocle` (2 draw calls: shared `bodyMaterial` + shared translucent `lensMaterial`).

## Distance Culling & Shadows

Every cosmetic mesh installs `onBeforeRender`, `onAfterRender`, `onBeforeShadow`, and `onAfterShadow` hooks using `BODY_LODS` (`far: [8, 30]`) and `distanceTo(mesh, camera)` from `client/render/models/lod.js` (including perspective FOV scaling so sniper scopes bring far cosmetics back into view):

- **Near (`d < 8 m`)**: full geometry drawn, shadows enabled (`castShadow = true`, shadow draw range full).
- **Mid (`8 m <= d < 30 m`)**: full geometry drawn, shadows disabled (`castShadow = false` and shadow `drawRange` set to `0`).
- **Far (`d >= 30 m`)**: hidden (`drawRange` set to `0`), shadows disabled.
- Both `onAfterRender` and `onAfterShadow` restore the full `drawRange` so shared geometries are never left truncated for other actors. Zero per-frame heap allocations.

## Fit, Baked Hunter Looks & Known Clashes

- **Measurements**: per-species offsets and scales in `FIT` are derived directly from the head blobs, eye positions (`face()`), ear bone bases (`earR`/`earL`), neck bandanas (`bandana()`), and torso/rucksack bounds in `hunterLook.js` and `animals.js`.
  - Animals' ears (`rabbit`, `wolf`, `boar`, `bear`) sit behind/outside the hat placement so ears poke out cleanly.
  - `monocle` sits on the **right eye (`+X`)**, intentionally avoiding both the bear's and hunter's baked left-eye eyepatch (`-X`).
  - `cape` arches behind the hunter's rucksack/bedroll (`z = +0.34..+0.48`) and pitches by `~ -0.9 rad` on quadrupeds/ducks so it flows horizontally along the back.
  - `christmas_jumper` wraps outside the hunter's quilted vest (`chest` space `y = 0.065..0.48`) while leaving the rucksack visible on the back.
  - Because items are children of animated `THREE.Bone`s, they follow head pitch/nods, recoils, animal abilities, ragdoll tumbles, and dead lying poses automatically.
- **Clashes with baked-in hunter `LOOKS` (12 variants in `hunterLook.js`)**:
  - Hunter `head` cosmetics are sized slightly generously (`scale 1.14`, rim at `y = 0.305`) so enclosing hats cover `cap`, `beanie`, and `ushanka` crowns cleanly, and resting items (`head_duck`, `crown`, `flower_crown`, `halo`) sit slightly higher (`ITEM_TWEAK`).
  - **Known unavoidable overlaps** (because hunter hats/glasses/scarves are baked into the single merged hunter mesh):
    - `antlers` look (`seed % 6 === 5`, looks 5 & 11): baked antlers rise to `y = 0.63` and poke through wide/tall hats.
    - `cowboy` look (`seed % 6 === 3`, looks 3 & 9): the wide brim (`r ≈ 0.28 m`) peeks out below narrower hats (`winter_hat`, `party_hat`, `crown`, `flower_crown`, `sleeping_cap`).
    - `santa` look (`seed % 6 === 0`, looks 0 & 6): the drooping red tip extends to `x = +0.19` and peeks out beneath narrower hats (while doubling up humorously with `santa_hat`).
    - `cap` look (`seed % 6 === 2`, looks 2 & 8): the front visor (`z = -0.262`) protrudes slightly below brimless hats (`chef_hat`, `winter_hat`, `saucepan`).
    - `beanie` look (`seed % 6 === 4`, looks 4 & 10): the top pompom (`y = 0.43..0.48`) sits inside hollow tall hats or just under `crown`/`head_duck`.
    - `GLASSES` looks (`shades` on looks 1, 7; `round` on looks 3, 9): baked frames sit at `z = -0.176`, slightly overlapping `sunglasses` / `ski_goggles` / `monocle` (which sit just in front at `z = -0.178`).
    - Baked hunter scarf (`y = 0.495..0.528`): `scarf` and `bow_tie` sit slightly wider/forward to cover it, though the baked hanging scarf tail (`x = -0.09, y = 0.27..0.49`) remains visible on the left chest.
    - Future improvement: if hunter cosmetics become selectable in the lobby, `hunterModel` could accept a `bareHead` / `noHat` key flag to omit baked `HATS` (and `GLASSES` / baked scarf) whenever a cosmetic occupies that slot.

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
   - Because players switch roles between halves (`hunter` ↔ `animal`), keeping separate hunter/animal selections or filtering on the client via `attachCosmetic` (which safely ignores wrong-`for` items!) lets players keep e.g. `christmas_jumper` for hunter rounds and `bell_collar` for animal rounds without losing either choice.
4. **Client actor wiring (`client/game/actors.js`)**:
   - When `create(id, info)` builds a player's `Actor` (and in `updateSelf()` for the third-person truck camera), apply each chosen cosmetic with `attachCosmetic(model, cosId)`.
   - No cleanup code is needed in `remove(a)` because `actor.dispose()` already detaches all cosmetics cleanly.
   - Optionally call `item.build()` during `warm()` / `preload()` in `client/render/models/preload.js` so all 24 memoized geometries are already warm before match start.
