# Interior Furnishing Notes

## Architecture
- **`client/render/map/interiors.js`** exports `INTERIOR_PROPS` (77 `in_*` prop builders: 76 furniture/decor builders at 50–311 triangles each plus thin flat `in_floor`), registered in `REGISTRIES` in `client/render/map/props.js`.
  - Every `in_*` builder is wrapped so `m.cls = SMALL` (32 m chunks, 70 m draw reach in `chunks.js`) and restored in `finally`.
  - Local frame matches `LANDMARK_PROPS`: front faces `-Z`, floor props stand on `y = 0`, wall props mount with back at `z = 0`, overhead props (`in_lamp_hang`, `in_lantern`, `in_beam`, `in_banner_in`, `in_garland_in`) hang down from `y = 0` with downward-facing surfaces visible from below.
  - `in_floor` renders a thin flat floor overlay (2–18 triangles on flat rooms, no collider, explicit world-scaled UVs) in styles `planks` (`wood`), `tiles` (`concrete` tight tile grid), `concrete`, `stone`, and `barn` (packed dirt with golden straw wisps). Where terrain rises slightly (`0.01..0.10 m`) above the floor, `in_floor` switches to a ~1 m cell grid at `max(ground, floor) + dy` so terrain never pokes through, and carpets use the highest ground under their footprint plus clearance. `coverRaster()` in `client/render/map/instances.js` masks `in_floor` footprints so client grass never grows inside.
  - Floor decorations without colliders stay flat (`in_floor`, `in_carpet` < 0.04 m) or below 0.35 m (`in_plant`, `in_cat`). High/flat wall props (`in_wall_shelf`, `in_coat_hooks`, `in_towel_rack`, `in_lifebuoy`, `in_picture`, `in_joke_poster`, `in_lamp_wall`) have no collider.
- **`shared/maps/interiors.js`** (no three.js) exports `INTERIORS` (20 authored kinds), `floorOf()`, `furnishRoom()`, and `pickInteriorKind()`.
  - Uses its own FNV-1a + mulberry32 PRNG seeded from room bounds, elevation, and kind — never touches `k.rand`.
  - Tight corner insets (`0.04 m`), pier splitting above `4.4 m`, compact `~0.92–1.12 m` furniture variants for windowed piers, a `mustHave` pass for iconic pieces (classrooms always get a blackboard, teacher's desk, and >= 4 school desks), higher wall-group limits (`6 / 9 / 12` colliders for small / medium / large rooms), and a bare-wall filler pass so no solid wall span over `3 m` remains bare.
  - Accepts pre-bucketed `existingCols` from `town.js` and uses zero-allocation slab intersection tests (`segHitsBox`) to stay well within the 250 ms `createMap` budget.
- **`shared/maps/town.js`** keeps `hall` middle racks (and their `k.rand()` calls) immediate inside `shell()`, and runs a single-pass spatial-grid pipeline in `t.finish(id, core)`:
  1. Removes outdoor props (`tree`, `bush`, `plant`, `rock`, `log`, `stump`, `lamp`, `lamp2`) standing inside or poking into any shell (preserving roof props and intentional raised-bed bushes inside open empty orangeries), together with each removed prop's exact collider.
  2. Buckets surviving room-interior colliders and `PLACES[id]` avoid points in a single pass per map, and lays a single solid stone foundation box (`top = sh.y`, underside below terrain) under any shell where terrain dips below the floor so walkers never drop into pits (keeping `k.rand` and exterior geometry unchanged).
  3. Paints room floor rects (where `o.floor` was not specified) and calls `furnishRoom()`, plus adds a thin stone `in_floor` for closed empty shells on snowy maps so no snow appears inside.

## Kinds Status (All 20 Complete)
- Core 13: `pub`, `kitchen`, `living`, `shop`, `classroom`, `office`, `workshop` (no engine hoist/tyres), `garage`, `barn`, `cellar`, `attic`, `tent`, `cabin`.
- Specialized 7: `pool` (lockers, benches, towels, lifebuoy, `ZÁKAZ SKÁKÁNÍ` sign), `greenhouse` (potting tables, pots, watering can), `washroom` (vanity sinks, mirrors, towel racks, lockers), `gallery` (framed abstract/portrait/landscape/duck paintings, museum benches), `furniture` (sofas, beds, wardrobes, chairs with price lists), `bakery` (brick deck oven, glass pastry counter with bread & cakes), `toys` (toy shelves with trains/blocks/ducks, counter).
- `pickInteriorKind()` maps all audited sign texts across all 5 maps as well as material and `mapId` fallbacks.

## Map Fixes
- Levelled ground under all 17 enterable shells that previously had terrain protruding above their floors across `cityDistricts.js`, `jungleDistricts.js`, `dogpark.js`, and `bay.js` / `bayDistricts.js`, and fixed the two steep doors in `bay` (`BUNKR C` and `VINNÝ SKLEP`).
- Fixed the overlap between `VINNÝ SKLEP` (`-132,-218..-124,-204`) and `LISOVNA HROZNŮ` (`-142,-222..-132,-212`) in `shared/maps/bayDistricts.js`, moved `VINNÝ SKLEP`'s west door cleanly onto the lane at `z = -209`, and removed the stray lamp at `[-128, -213]`.

## Tests
- **`test/interiors.test.js`** verifies all 77 `in_*` props (triangle ranges, `in_floor` UVs & height, materials, `SMALL` chunk class, overhead undersides), all 20 kinds across 6 room sizes/door layouts (determinism, variation, `k.rand` untouched, `in_floor` + carpet height separation, classroom blackboard/desks guarantee, workshop no hoist/tyres, pool sign, budgets, `moveCapsule` door-lane walks), and all 5 V3 maps (no overlapping shells, no outdoor props inside shells, ground levelling & door steps, collider budget, builders, door-to-door passability).
