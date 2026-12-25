# Landmarks Notes — All 25 V3 Landmarks (Batches 1–5) & Integration Guide

## Files Maintained
- `shared/maps/landmarks.js` — Shared local-coordinate frame helper (`landmarkFrame`, `turnPoint`, `turnDir`) and the complete `LANDMARKS` registry with all 25 landmarks across all 5 maps (`city`, `mountains`, `jungle`, `dogpark`, `bay`), including `entrances`, `ways`, and explicit `skyExceptions`.
- `client/render/map/landmarks.js` — `LANDMARK_PROPS` visual builders (`lm_*`) targeting the same `Mesher` buckets and materials as `props.js` and `props-maps.js`.
- `test/landmarks.test.js` — Automated Node test suite verifying all 25 landmarks across all 4 quarter turns (`q = 0..3`): collider/triangle budgets, footprint bounds, determinism, entrance passability in both directions, non-jumping way walkability, and upward front-facing roof/ceiling raycasts.
- `docs/tasks/landmarks-notes.md` — Complete 25-landmark reference table, design invariants, and integration checklist.

## Integration Steps (For Map & Render Branches — Do Not Edit Here)
1. **Register `LANDMARK_PROPS` in `client/render/map/props.js`:**
   - Import `{ LANDMARK_PROPS } from './landmarks.js';`
   - In `buildProps(m, map, ctx)`, resolve prop builders via:
     ```js
     const f = PROPS[p.type] ?? MAP_PROPS[p.type] ?? LANDMARK_PROPS[p.type];
     ```
2. **Place landmarks in V3 map builders (`shared/maps/city.js`, `mountains.js`, `jungle.js`, `dogpark.js`, `bay.js`):**
   - Import `{ LANDMARKS, turnPoint } from './landmarks.js';`
   - Choose a district center `(x, z)` and quarter turn `q` (`0..3`).
   - Flatten the terrain to a constant elevation `y` over at least the rotated footprint (`(q & 1) ? lm.d : lm.w` in X by `(q & 1) ? lm.w : lm.d` in Z, plus a `2–3 m` approach apron around entrances).
   - Call `LANDMARKS[id].build(k, x, z, q, y)`.
   - Use `LANDMARKS[id].entrances` (transformed with `turnPoint(x, z, q, e.x, e.z)`) to connect district roads and keep random trees, rocks, lamps, and spawn points at least `2.5 m` clear of every doorway.
3. **Skip grass/foliage scatter inside landmark footprints:**
   - Record every placed landmark's rotated bounding rectangle (`[x - hx, z - hz, x + hx, z + hz]`) in the map builder / ground scatter pass and **skip procedural grass blades, wildflowers, bushes, and ground clutter inside all landmark footprints** so grass never pokes through interior floors, piers, ship holds, pools, or paved courts.
4. **Environment snow flag (`ctx.city`):**
   - Pass `ctx.city = true` only on snowy maps (`city`, `mountains`). On `jungle`, `dogpark`, and `bay`, `ctx.city` is `false` so no landmarks or `lm_*` props emit snow caps or icicles.

## Shared Helpers & Rendering Invariants
- `turnPoint(x, z, q, lx, lz)` and `turnDir(dir, q)` match `kit.js` (`Q = [[1,0],[0,1],[-1,0],[0,-1]]`, `DIRS = ['z+','x+','z-','x-']`) and `mesh.js` (`ry = q * PI/2`).
- `landmarkFrame(k, x, z, q, y)` wraps `k.box`, `k.solid`, `k.cylinder`, `k.ramp`, `k.prop`, `k.local`, `k.sign`, `k.garland` and adds `rampCol`, `wallX`, `wallZ`, `slab`, `thing`, and elevation-safe `bench`/`lamp`/`crate`/`barrel`/`dumpster` helpers using `y + ly` rather than `heightAt(x, z)`.
- **Double-sided roofs, ceilings, stairs & lamps:** `PROPS.ramp` never emits a bottom face (`y0 = 0`), so every pitched roof pairs with `lm_roof_underside` (downward-facing plank slopes, inward gables, trusses), every walked-under ramp pairs with `lm_ramp_underside`, octagonal/conical roofs (`lm_oct_roof`, `lm_lighthouse_tower`, `lm_parasol`) emit inner `ny < 0` ceilings, and `lm_lantern` (`style: 'pendant'`) includes a downward-facing inner reflector cap.
- **No snow leaks on warm maps:** `jungle`, `dogpark`, and `bay` never use `SNOW_TOP`, `L.ramp(..., 'roof', ...)` above `y = 3`, `L.lamp`, `L.dumpster`, or `PROPS.van`/`car`/`container`/`fence`/`wagon`.
- **Physics & headroom:** All steps `<= 0.45 m`, all stair/ramp slopes `<= 0.60`, all doorways `>= 1.2 × 2.2 m` with `>= 2 m` clear outside, and all stair openings provide `>= 2.2 m` vertical headroom along the full flight.

## Complete Registry of All 25 Landmarks

| # | ID | Map | Czech Name | Footprint (`w × d × h`) | Entrances | Highest Walkable `y` |
|---|---|---|---|---|---|---|
| 1 | `church` | `city` | Gotický kostel sv. Kvakislava | `22 × 34 × 28 m` | 3 | `13.2 m` (belfry) |
| 2 | `mall` | `city` | Obchodní centrum Kachna Plaza | `32 × 26 × 12 m` | 4 | `4.0 m` (2F gallery) |
| 3 | `panelak` | `city` | Panelový dům č.p. 1984 | `24 × 18 × 19.5 m` | 3 | `12.0 m` (flat roof) |
| 4 | `station` | `city` | Železniční nádraží Horní Lhota | `36 × 24 × 12 m` | 4 | `4.6 m` (overpass) |
| 5 | `stadium` | `city` | Fotbalová tribuna SK Kvak | `34 × 20 × 13.5 m` | 4 | `6.2 m` (press box) |
| 6 | `ski_lift` | `mountains` | Lanovka na Sněžný kvák | `24 × 36 × 15 m` | 3 | `4.6 m` (upper deck) |
| 7 | `hut` | `mountains` | Horská chata U Zmrzlé kachny | `24 × 22 × 11.5 m` | 3 | `3.4 m` (bunk room & balcony) |
| 8 | `observatory` | `mountains` | Hvězdárna Kvakova vyhlídka | `24 × 24 × 17.5 m` | 2 | `4.0 m` (dome gallery & balcony) |
| 9 | `sawmill` | `mountains` | Horská pila U Třísek | `32 × 24 × 13 m` | 3 | `3.8 m` (foreman's loft) |
| 10 | `bridge` | `mountains` | Kamenný most přes Vlčí strž | `36 × 20 × 14.6 m` | 4 | `8.8 m` (gatehouse deck) |
| 11 | `temple` | `jungle` | Chrámová pyramida boha Kvaka | `32 × 32 × 16 m` | 3 | `9.0 m` (summit shrine) |
| 12 | `plane` | `jungle` | Vrak letadla Kvak Air 04 | `36 × 28 × 10.5 m` | 3 | `3.65 m` (fuselage spine) |
| 13 | `treevillage` | `jungle` | Stromová vesnice Větvov | `34 × 30 × 17.5 m` | 3 | `7.2 m` (chief's longhouse) |
| 14 | `camp` | `jungle` | Výzkumný tábor Džungle-7 | `32 × 26 × 15 m` | 4 | `6.0 m` (watchtower) |
| 15 | `idol` | `jungle` | Hlava kamenného boha Kvakotl | `28 × 30 × 17.5 m` | 3 | `10.8 m` (crown terrace) |
| 16 | `agility` | `dogpark` | Agility aréna Packa Cup | `36 × 28 × 10.5 m` | 4 | `3.2 m` (commentator box) |
| 17 | `kennel` | `dogpark` | Psí hotel U Zlaté misky | `28 × 24 × 11.5 m` | 3 | `6.8 m` (roof dog-run) |
| 18 | `bonepark` | `dogpark` | Obří kost – psí prolézačka | `32 × 24 × 10.5 m` | 3 | `4.3 m` (giant bone spine) |
| 19 | `pond` | `dogpark` | Rybniční pavilon U Kachního mola | `32 × 28 × 11.5 m` | 3 | `4.8 m` (octagonal lookout) |
| 20 | `vet` | `dogpark` | Veterinární klinika Packa & Čumák | `32 × 24 × 10.5 m` | 3 | `4.0 m` (roof recovery terrace) |
| 21 | `lighthouse` | `bay` | Maják Kvakův útes | `26 × 28 × 24 m` | 3 | `10.8 m` (lantern room & gallery) |
| 22 | `harbour` | `bay` | Rybářský přístav U Slané tresky | `36 × 28 × 12.5 m` | 3 | `4.8 m` (crane deck & control box) |
| 23 | `shipwreck` | `bay` | Ztroskotaná loď MS Kvak | `36 × 24 × 12.5 m` | 3 | `6.4 m` (captain's wheelhouse) |
| 24 | `mill` | `bay` | Vodní mlýn U Klapačky | `30 × 24 × 12.5 m` | 3 | `3.6 m` (grain loft) |
| 25 | `beachbar` | `bay` | Plážový bar U Kokosu & Tobogán | `34 × 28 × 10.5 m` | 3 | `3.6 m` (cocktail terrace & slide) |

## Batch 5 — The Bay Design Notes (`maps: ['bay']`)
- **`lighthouse` (~76 colliders, ~8,850 tris):** Genuinely round 12-sided tapered red-and-white striped tower (`lm_lighthouse_tower`, `22.8 m` tall) with a 6-flight counter-clockwise spiral inner stair (`0 → 10.8 m`, L-shaped top stairwell hole keeping `>= 2.56 m` headroom on Flight 5), open-sightline Lantern Room (`0.98 m` knee-wall sill, unobstructed 360° view and line of fire at eye height `1.6–1.8 m`, narrow glowing amber upper transom, glowing central `lm_fresnel_lens`, double-sided red conical cupola dome), 360° cantilevered iron gallery balcony, and attached coastal Keeper's Cottage linked by a flush-trimmed covered breezeway (`x in [-2.2, -0.15]`).
- **`harbour` (~84 colliders, ~9,400 tris):** Timber fishing pier on pilings (`y = 1.4 m`) over a flat shallow harbour basin (`noCol: true`), two tall rusted-red/teal cargo cranes (`lm_harbour_crane`), gabled Fish Hall (`lm_fish_stall`, lobster pots, weighing scale, barrels), steel stair to an elevated Crane Deck & covered control cabin (`y = 4.8 m`), moored rowing boats, crate stacks, and draped fishing nets (`lm_fish_net`).
- **`shipwreck` (~81 colliders, ~9,150 tris):** 30 m organic stranded steel coastal cargo trawler (`lm_ship_hull`) with curved tapered pointed bow (`+X`), weathered navy/rust exterior with vertical rust streaks, 10 glowing brass portholes, twin hanging anchors, and `'MS KVAK'` name boards on both bow sides; lighter warm-rusty ribbed interior Cargo Hold (`y = 0`) lit by 6 warm pendant lamps and stocked with crates, barrels, draped nets, sailor hammocks (`lm_hammock`), open smuggler treasure chest (`lm_treasure_chest`), and cargo manifest sign; aft-north companionway to Main Weather Deck (`y = 3.6 m`) and stern stair to covered Captain's Wheelhouse (`y = 6.4 m`) with wooden ship's wheel (`lm_ship_helm`).
- **`mill` (~78 colliders, ~9,100 tris):** Stone-and-timber water mill with a `6.2 m` exterior wooden water wheel (`lm_water_wheel`) over a flat wadeable millrace stream (`noCol: true`) crossed by a walkable timber arch footbridge, grinding room with working millstones (`lm_millstone`), flour sack stacks (`lm_flour_sacks`), and a furnished Grain Loft (`y = 3.6 m`) under a steep double-sided wood roof.
- **`beachbar` (~70 colliders, ~10,100 tris):** Straw-roofed Tiki beach bar (`y = 0..3.6 m`) with backlit back-bar bottle shelves, smoothie blender, tropical fruit basket, carved Tiki masks (`lm_tiki_backbar`), joke cocktail menu sign, and surfboards inside; covered Upper Cocktail Terrace (`y = 3.6 m`, double-sided thatched roof) with 4 cocktail tables, lounge sofa, beach pouf cushions (`lm_beach_cushion`), and terrace planters; curved turquoise-and-coral Water Slide (`lm_water_slide`, `slope = 0.474`) sweeping into a flat shallow splash pool (`noCol: true`), surfboards, double-sided striped parasols, deck chairs, and beach volleyball net.
- **Global pendant lamp & idol polish:** `lm_lantern` (`style: 'pendant'`) now uses a true 8-sided round double-sided cone shade (warm downward-facing inner cone, zero flat square plate), and `lm_idol_head`'s upper rear/side stone boulders use light weathered sandstone masonry shades of varied sizes topped with lush moss caps.

## Test Suite Notes (`test/landmarks.test.js`)
- Runs natively in Node (`node --test test/landmarks.test.js`) for all **25 landmarks × 4 quarter turns = 501 tests**.
- Checks collider budget (`<= 120`), footprint bounds, finite coordinates, determinism, `Mesher` triangle budget (`<= 12,000`), upward front-face roof/ceiling raycasts at all `ways` points and entrance interiors, bidirectional entrance passability, and non-jumping `way` walkability within the speed budget.
