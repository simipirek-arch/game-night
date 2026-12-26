# Interior Furnishing Notes

## Architecture
- **`client/render/map/interiors.js`** exports `INTERIOR_PROPS` (64 `in_*` prop builders, 50–311 triangles each), registered in `REGISTRIES` in `client/render/map/props.js`.
  - Every `in_*` builder is wrapped so `m.cls = SMALL` (32 m chunks, 70 m draw reach in `chunks.js`) and restored in `finally`.
  - Local frame matches `LANDMARK_PROPS`: front faces `-Z`, floor props stand on `y = 0`, wall props mount with back at `z = 0`, overhead props (`in_lamp_hang`, `in_lantern`, `in_beam`, `in_banner_in`, `in_garland_in`) hang down from `y = 0` with downward-facing surfaces visible from below.
  - Floor decorations without colliders stay flat (`in_carpet` < 0.03 m) or below 0.35 m (`in_plant` <= 0.32 m, `in_cat` <= 0.26 m).
- **`shared/maps/interiors.js`** (no three.js) exports `INTERIORS` (all 13 kinds authored in full), `furnishRoom()`, and `pickInteriorKind()`.
  - Uses its own FNV-1a + mulberry32 PRNG seeded from room bounds, elevation, and kind — never touches `k.rand`.
  - Divides long wall piers (> 7.6 m) into ~6.4 m zones interleaved around all four walls so rooms from 5×5 m to 46×34 m stay balanced without stretching.
  - Varies neighbouring rooms of the same kind via per-room wood/fabric/carpet/curtain palettes, shuffled group/wall ordering, and one funny detail per room (sleeping cat `in_cat`, duck portrait `in_picture`, or scarfed antlers `in_trophy`).
  - Fills large rooms (> 12 m) visually without middle colliders using multiple carpets, ceiling beams (`in_beam`), hanging banners (`in_banner_in`), and warm garlands (`in_garland_in`) under the ceiling.
  - Places wall-against furniture groups with 1 combined `k.solid` box collider per group (`<= 0.64 m` deep, `<= 4/6/8` colliders and `<= 2200/3450/4600` estimated triangles for small/medium/large rooms), enforcing >= 1.4 m from door segments, window centers, and stairs; 1.76 m straight door lanes; no odd-metre cell middle covered; clearance from `avoid` (`k.keep` and `PLACES[id]` spawns + gadgets) and any pre-existing colliders inside the room.
- **`shared/maps/town.js`** keeps `hall` middle racks (and their `k.rand()` calls) immediate inside `shell()`, and queues wall furnishing to run in `t.finish(id, core)` after the rest of the map stands — preserving identical exterior `k.free()` / `k.rand()` placement and letting `furnishRoom()` see final room colliders and `PLACES[id]` (spawns + gadgets).

## Kinds Status (All 13 Complete)
- `pub`, `kitchen`, `living`, `shop`, `classroom`, `office`, `workshop`, `garage`, `barn`, `cellar`, `attic`, `tent`, `cabin`.
- `pickInteriorKind()` maps legacy kinds (`shop`, `flat`, `store`, `pub`, `hall`) using sign text, wall material, and `mapId` (e.g. boathouses/piers -> `cabin`, wine cellars/press houses -> `cellar`, depots/auto repair -> `garage`, post/station/reception -> `office`, schools -> `classroom`, barns -> `barn`).

## Terrain Levelling
- Levelled ground under all 17 enterable shells that previously had terrain protruding above their floors across `cityDistricts.js`, `jungleDistricts.js`, `dogpark.js`, and `bay.js` / `bayDistricts.js` (footprint + ~1.5 m outside doors with soft slopes, matching nearby roads where applicable).

## Tests
- **`test/interiors.test.js`** verifies all 64 `in_*` props (triangle range, materials, `SMALL` chunk class, lamp/lantern/beam undersides, floor decor height), all 13 kinds across 6 room sizes/door layouts (determinism, variation, `k.rand` untouched, existing-collider avoidance, bounds, clearances, budgets, large-room fill, `moveCapsule` door-lane walks), and all 5 V3 maps (ground inside every shell <= 0.1 m above floor and <= 0.45 m at doors, collider budget, builders, every multi-door shell keeps door-to-door ways).
