# Landmarks Notes — Batch 1 (City) & Shared Architecture

## Files Created / Maintained
- `shared/maps/landmarks.js` — Shared local-coordinate frame helper (`landmarkFrame`, `turnPoint`, `turnDir`) and the `LANDMARKS` registry with Batch 1 (5 City landmarks) plus explicit `skyExceptions`.
- `client/render/map/landmarks.js` — `LANDMARK_PROPS` visual builders (`lm_*`) targeting the same `Mesher` buckets and materials as `props.js` and `props-maps.js`.
- `test/landmarks.test.js` — Automated test suite verifying all landmarks across all 4 quarter turns (`q = 0..3`), including upward front-facing roof/ceiling verification.
- `docs/tasks/landmarks-notes.md` — These integration & design notes.

## Integration Hooks Needed (Do Not Edit Here — Supervisor / Map Branch)
To render landmarks in the live client and place them in V3 maps:
1. **`client/render/map/props.js`**:
   - Import `{ LANDMARK_PROPS } from './landmarks.js';`
   - In `buildProps(m, map, ctx)`, resolve the builder as:
     ```js
     const f = PROPS[p.type] ?? MAP_PROPS[p.type] ?? LANDMARK_PROPS[p.type];
     ```
2. **`shared/maps/city.js` (or V3 map builders)**:
   - Import `{ LANDMARKS } from './landmarks.js';`
   - Flatten a pad of at least `lm.w x lm.d` (swapped when `q` is odd) at ground level `y`, then call `LANDMARKS[id].build(k, x, z, q, y)`.
   - Use `LANDMARKS[id].entrances` (rotated with `turnPoint`) to keep roads, spawns, and random trees/bushes clear of doorways.

## Shared Helpers & Rendering Invariants
- `turnPoint(x, z, q, lx, lz)` and `turnDir(dir, q)` match `kit.js` (`Q = [[1,0],[0,1],[-1,0],[0,-1]]`, `DIRS = ['z+','x+','z-','x-']`) and `mesh.js` (`ry = q * PI/2`).
- `landmarkFrame(k, x, z, q, y)` wraps `k.box`, `k.solid`, `k.cylinder`, `k.ramp`, `k.prop`, `k.local`, `k.sign`, `k.garland` and adds `wallX`, `wallZ`, `slab`, `thing`, and elevation-safe `bench`/`lamp`/`crate`/`barrel`/`dumpster` helpers using `y + ly` rather than `heightAt(x, z)`.
- **Single-sided roof/ramp rule:** `props.js` calls `m.ramp(p.mat, 0, 0, 0, ...)` (so `y0` is always `0` and `Mesher.ramp` never emits a bottom face, while roof slope faces point upward). Therefore, every pitched roof over an enterable space MUST pair with `lm_roof_underside` (downward-facing plank slopes, inward-facing gable triangles, and trusses), and every stair/bridge ramp players walk under pairs with `lm_ramp_underside`.
- **No baked-in facade window clash:** Never place 3D `lm_window` props on walls using `mat: 'panel'` or `mat: 'house'` (which bake painted windows into their textures). Use clean `'plaster'`/`'concrete'` walls + `lm_panel_seam` + a numerically spaced `lm_window` grid.

## Physics & Headroom Design Notes
- In `shared/world.js`, `ramp` colliders are solid wedges down to `min[1]` and `ceilingAt` checks `c.y0` across the whole ramp footprint.
  - Stacked switchback stairs (`panelak`) climb a full `3.0 m` floor per lane (`run = 6.0 m`, slope `0.50`), giving `3.0 m` vertical clearance below the next overlapping flight (`>> 1.8 m` hunter height).
  - The church belfry stair spirals around all 4 inner walls (`6` flights, `>= 2.6 m` headroom over ground archways, open stair hole in the belfry deck above the upper half of Flight 5 and all of Flight 6).
  - The football stadium stand separates solid front tiers (`y = 0..3.05`) from under-stand rooms (`y = 0..2.8`), placing upper tiers (`y = 3.05..6.2`) cleanly on top of the `y = 2.8..3.05` ceiling slab.
- All steps are `<= 0.36 m` (below the `0.45 m` test cap) and all stairs use `k.ramp(..., { steps: true })`.

## Batch 1 — City Landmarks Summary (Post Visual Review Pass)

| ID | Czech Name | Footprint (`w x d x h`) | Entrances | Highest Playable Vantage | Colliders |
|---|---|---|---|---|---|
| `church` | Gotický kostel sv. Kvakislava | `22 x 34 x 28 m` | 3 (S portal, W/E nave doors) | Open-arched Belfry (`y = 13.2 m`) + Choir Loft (`y = 4.6 m`) | 84 |
| `mall` | Obchodní centrum Kachna Plaza | `32 x 26 x 12 m` | 4 (N, S, W, E portals) | Wrap-around 2nd-floor Gallery & Food Court (`y = 4.0 m`) | 75 |
| `panelak` | Panelový dům č.p. 1984 | `24 x 18 x 19.5 m` | 3 (S main, N courtyard, E bike room) | Accessible Flat Roof with parapet & penthouse (`y = 12.0 m`) | 93 |
| `station` | Železniční nádraží Horní Lhota | `36 x 24 x 12 m` | 4 (S concourse, W/E wings, N platform gate) | Steel Pedestrian Overpass above standing train (`y = 4.6 m`) | 86 |
| `stadium` | Fotbalová tribuna SK Kvak | `34 x 20 x 13.5 m` | 4 (3 S room doors + N pitch tunnel) | Top Promenade & Commentator/Press Box (`y = 6.2 m`) | 59 |

## Batch 2 — Mountains Landmarks Summary (`maps: ['mountains']`)

| ID | Czech Name | Footprint (`w x d x h`) | Entrances | Highest Playable Vantage | Colliders | Est. Triangles |
|---|---|---|---|---|---|---|
| `ski_lift` | Lanovka na Sněžný kvák | `24 x 36 x 15 m` | 3 (S main, W ski door, N boarding portal) | Covered Upper Observation Deck & Bar (`y = 4.6 m`) | 63 | ~7,500 |
| `hut` | Horská chata U Zmrzlé kachny | `24 x 22 x 11.5 m` | 3 (S terrace, N back, E boot room) | Bunk Room & Covered Upper Gable Balcony (`y = 3.4 m`) | 56 | ~8,000 |
| `observatory` | Hvězdárna Kvakova vyhlídka | `24 x 24 x 17.5 m` | 2 (S main, N rear) | Octagonal Telescope Gallery & 360° Outer Balcony (`y = 4.0 m`) | 61 | ~7,900 |
| `sawmill` | Horská pila U Třísek | `32 x 24 x 13 m` | 3 (S main bay, E log-infeed, W service door) | Upper Timber Foreman's Loft (`y = 3.8 m`) | 43 | ~7,400 |
| `bridge` | Kamenný most přes Vlčí strž | `36 x 20 x 14.6 m` | 4 (N/S gorge arch, S guardroom, S smuggler vault) | Covered Fortified Gatehouse Watchdeck (`y = 8.8 m`) | 78 | ~7,600 |

### Batch 2 Mountains Design Notes
- `test/landmarks.test.js` sets `ctx.city = lm.maps.includes('city') || lm.maps.includes('mountains')` so snow caps and icicles are counted in Node tests consistently with `mountains` (`env.snow: true`), while jungle landmarks have `ctx.city = false` (no snow/icicles).
- `hut` and `sawmill` use wood/log interior cladding (`lowMat: 'wood', hiMat: 'logs'`) plus mounted cabin gear (`lm_wall_gear`: snowshoes, trail maps, crosscut saws, tool racks) and a fully furnished sawmill loft (`lm_bedroll`, table, extra crates, tools).
- `observatory` seals the 4 diagonal outer-balcony corners in `lm_oct_drum` (both top snow/stone face at `y = 4.015` and underside at `y = 3.735`, plus 4 corner `L.solid` footings) so no brown interior floor shows through.
- `ski_lift` mounts `"POZOR KOLO – NEKRMTE KLADKY"` off-axis at `x = -6.4` so the bull wheel shaft never hides the text from the main door.

## Batch 3 — Jungle Landmarks Summary (`maps: ['jungle']`)

| ID | Czech Name | Footprint (`w x d x h`) | Entrances | Highest Playable Vantage | Colliders | Est. Triangles |
|---|---|---|---|---|---|---|
| `temple` | Chrámová pyramida boha Kvaka | `32 x 32 x 16 m` | 3 (N, W, E ground portals) | Covered Summit Shrine (`y = 9.0 m`) via both outer grand stair & inner stairs | 81 | ~9,400 |
| `plane` | Vrak letadla Kvak Air 04 | `36 x 28 x 10.5 m` | 3 (rear cargo ramp + both halves of torn break) | Walkable Fuselage Spine (`y = 3.65 m`) via bent South wing ramp | 38 | ~7,400 |
| `treevillage` | Stromová vesnice Větvov | `34 x 30 x 17.5 m` | 3 (S, N, W ground lodge doors) | Chief's Longhouse on Mother Tree 3 (`y = 7.2 m`) via zigzag stair & rope bridges | 69 | ~9,200 |
| `camp` | Výzkumný tábor Džungle-7 | `32 x 26 x 15 m` | 4 (Lab S/E, Command Tent N, Bunk Tent W) | Covered Timber Watchtower (`y = 6.0 m`) + 15 m Radio Mast | 68 | ~7,800 |
| `idol` | Hlava kamenného boha Kvakotl | `28 x 30 x 17.5 m` | 3 (open fanged mouth, back exit, W fissure) | Panoramic Feathered Crown Terrace (`y = 10.8 m`) via 3-flight cave stair | 60 | ~9,100 |

### Batch 3 Jungle Design Notes
- Zero snow or icicles: none of the jungle landmarks use `SNOW_TOP`, `PROPS.container`, `PROPS.dumpster`, `PROPS.fence`, or `L.ramp(..., 'roof', ...)` (which add snow in `props.js`). Instead they use moss tops, vines (`lm_vine_curtain`), roots (`lm_roots`), ferns (`lm_fern`), fire bowls (`lm_fire_bowl`), torches (`lm_torch`), and jade crystals (`lm_cave_crystals`).
- Organic silhouettes with fitted colliders:
  - `plane` builds two curved 10-segment double-sided ribbed aluminum fuselage sections (`lm_plane_fuselage`) with aerodynamic nose cone, cockpit console (`lm_cockpit_dash`), torn break plates, 9.8 m tail fin, radial engines (`lm_plane_engine`), and tapered double-sided wings (`lm_plane_wing`) paired with `L.rampCol` on the walkable South wing.
  - `treevillage` builds 3 vertical-grain wood kapok trunks (`lm_giant_trunk`) with fluted twisting bark ridges, knots, moss patches, 6 buttress roots, and 16-clump two-tone canopies, linked by 3 suspended plank rope bridges (`lm_rope_bridge` + elevated `L.rampCol`). Platform 1 clears the entire Flight 2 stairwell (`x in [-13.8, -11.8], z in [4.4, 10.4]`).
  - `camp` builds authentic canvas expedition tents (`lm_expedition_tent`: sagging double-sided canvas roof, protruding poles, guy ropes with wooden pegs, rolled-up tied door flaps, repair patches) alongside the mossy container lab, 6 m watchtower, generator, and 15 m radio mast.
  - `temple` populates both inner sanctum levels with guardian statues, broken columns, mossy rubble cover, offering pedestals (`lm_temple_ruin`), and glyph wall reliefs, with the north summit landing split strictly clear of the north rear stair (`x >= 0.4` and `z >= -7.8`).
  - `idol` wraps a 360° sculpted stone head (`lm_idol_head` — rounded temples/jawline with overlapped cheek columns & joint bosses eliminating temple slits, stacked carved bands, ornate ear spools with jade plugs & pendants, sloped upper-third skull taper + inward-curving rear braids + faceted skull-cap bevels + rear crown plumes so it reads as a head from behind, front sign moved clear of the upper lip to `z = 8.95`) strictly outside the watertight `[-7.2, 7.2] x [-7.8, 7.5]` inner cave shell (`y = 0..10.8`).
  - `temple` keeps triangles under `11,500` (~9,400) via front-quad `lm_glyph_wall` reliefs and 6-sided `lm_fire_bowl` cylinders.

## Batch 4 — Dog Park Landmarks Summary (`maps: ['dogpark']`)

| ID | Czech Name | Footprint (`w x d x h`) | Entrances | Highest Playable Vantage | Colliders | Est. Triangles |
|---|---|---|---|---|---|---|
| `agility` | Agility aréna Packa Cup | `36 x 28 x 10.5 m` | 4 (N, W, E clubhouse + S arena portal) | Covered Commentator Box & Giant Scoreboard (`y = 3.2 m`) | ~66 | ~8,400 |
| `kennel` | Psí hotel U Zlaté misky | `28 x 24 x 11.5 m` | 3 (S lobby, N garden, E salon) | Accessible Turf Roof Dog-Run & Covered Pergola (`y = 6.8 m`) | ~83 | ~10,100 |
| `bonepark` | Obří kost – psí prolézačka | `32 x 24 x 10.5 m` | 3 (N, S, W compact café under bone) | Walkable 19 m Hero Bone Spine & Shade Canopy (`y = 4.3 m`) | ~60 | ~8,100 |
| `pond` | Rybniční pavilon U Kachního mola | `32 x 28 x 11.5 m` | 3 (S, W, E wooden pier heads at `y = 1.4`) | Covered Upper Octagonal Pagoda Lookout (`y = 4.8 m`) | ~95 | ~9,800 |
| `vet` | Veterinární klinika Packa & Čumák | `32 x 24 x 10.5 m` | 3 (S waiting room, N back, E emergency) | Roof Recovery Terrace, Gazebo & Glowing Vet Cross (`y = 4.0 m`) | ~84 | ~8,600 |

### Batch 4 Dog Park Design Notes
- **Friendly colourful park look, ZERO snow/icicles/jungle ruins:** `ctx.city` is `false` for `dogpark`, and none of the 5 landmarks use `SNOW_TOP`, `L.ramp(..., 'roof', ...)`, `PROPS.van`, `PROPS.container`, `PROPS.dumpster`, `PROPS.fence`, or `L.lamp`. All roofs use painted `'wood'` with `lm_roof_underside` or double-sided `lm_oct_roof`, and `lm_lantern` pendants include a downward-facing inner reflector cap (`ny < 0`) so pendant lamp shades never trigger single-sided back-face raycast faults.
- **Double-sided roofs & play structures:**
  - `agility` includes a walk-through double-sided striped canvas tunnel (`lm_agility_tunnel`, `2.68 m` inner ceiling height), climbable A-frame, seesaw (`lm_seesaw`), 2 jumping hoops (`lm_agility_hoop`), weave poles (`lm_weave_poles`), North Grandstand with furnished under-stand clubhouse, twin outer stairs, covered Commentator Box + Scoreboard, and South Treats Kiosk.
  - `kennel` features 3 named ground kennel rooms (`APARTMÁN ŠTĚKOT`, `VIP BOUDA REX`, `KOMNATA GAUČ`), reception, East grooming salon (`lm_grooming_table`), a richly furnished 2F dog lounge (`lm_dog_tv`, `lm_ball_pool`, row of 3 named beds `ALÍK`/`PUNŤA`/`BÁRA`, treats & bowls bar, rugs, wall pictures, and `lm_room_screen` cover screens), two non-overlapping interior stairs with full slab openings, and a green-turf Roof Dog-Run with covered pergola.
  - `bonepark` makes the **19 m gleaming ivory dog bone** (`lm_giant_bone`) the unmistakable 60 m hero: `1.60 m`-thick shaft (`y = 2.75..4.35`) fully visible above & past the compact `7.2 x 5.2 x 2.75 m` ground Doggy Bistro hut, four massive `2.96 m`-diameter round knuckles rising `1.4 m` above the narrow `1.56 m` boardwalk to `y = 5.70 m`, climbed via a 2-stage West timber/rope-net frame (`lm_climb_net`, `0 -> 2.15 -> 4.30 m`) and descended via an East double-sided curved slide (`lm_park_slide`).
  - `pond` sits on a flat ground-height shallow pond water plate (`noCol: true` — zero terrain digging, walkable/wadeable everywhere without getting stuck) with 3 ramped wooden piers rising to `y = 1.4 m` flat pier heads, a richly furnished boathouse tea-room & upper octagonal pagoda lookout (`lm_oct_roof`) stocked with tea-room counter, café tables, fishing racks (`lm_fishing_rack`), life rings (`lm_life_ring`), duck feeding machines (`lm_duck_feeder`), brass spotting telescopes (`lm_pond_telescope`), flower boxes, cushions, and low cover screens (`lm_room_screen`), plus 2 rowing boats (`lm_park_boat`) and shoreline reeds (`lm_reeds`).
  - `vet` lines every corridor and room wall with clean two-colour clinic walls (spotless white + mint wainscot + teal stripe + paw prints, zero blotchy plaster/concrete), corridor-side funny room signs above all 4 doorways, reception desk beside the `+Z` entrance, corridor dog weighing scales (`lm_vet_scale`), waiting benches with a cone-collared dog figure (`lm_vet_dog`), Operating Surgery (`lm_surgery_table`, glowing `lm_xray_wall`, `lm_vet_sink`, `lm_vet_curtain`), Pharmacy (`lm_pharmacy_shelf`s packed with bottles), Recovery Ward (two stacked stainless `lm_vet_ward_cages` banks, sink, curtain), parked snow-free Pet Ambulance (`lm_ambulance`), and West stair to the Roof Recovery Terrace topped by `lm_vet_cross`.

## Test Suite Notes (`test/landmarks.test.js`)
- Runs natively in Node (`node --test test/landmarks.test.js`) including full `Mesher` triangle counting and vertical upward raycasts against the built geometry.
- Verifies all landmarks (Batches 1–4 = 20 landmarks) across all 4 quarter turns (`q = 0..3`) at non-zero world placement `(12, -8, 2)`:
  - Collider count `<= 120`, valid bounds, inside rotated footprint, finite values.
  - Deterministic rebuilds (`deepEqual` colliders & props).
  - Every prop type emits `> 0` triangles via `LANDMARK_PROPS`, `PROPS`, or `MAP_PROPS`, uses only valid material buckets, emits finite vertices/normals, and stays `<= 12,000` triangles total.
  - Upward front-face roof/ceiling check: from every `ways` point and one point `1.6 m` inside every entrance (unless explicitly declared in `skyExceptions` with a non-empty `reason`), a vertical ray straight up hits a front-facing triangle (`ny < 0`) at or below any back-facing triangle (`frontY <= backY + 0.05`). Even on declared `skyExceptions`, hitting a single-sided back-face without a front-face below it fails.
  - At least 2 entrances per landmark, every entrance passable both inward and outward by a `HUNTER` capsule (`step: 0.45`) using `createWorld` + `moveCapsule`.
  - Every `way` walkable from start to finish by simple steering without jumping within a strict time limit.
