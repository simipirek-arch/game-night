# Environment Graphics & Post-Processing Notes (`neon/graphics`)

## What Was Done

### 1. Lighting & Atmosphere
- **HDR + Filmic Tone Mapping**: `WebGLRenderer` configured with `ACESFilmicToneMapping` (`exposure = 1.0`), `SRGBColorSpace`, and `PCFShadowMap`. Post-processing renders into a `HalfFloatType` MSAA `WebGLRenderTarget` and applies the matching Three.js ACES Filmic curve in one merged final pass so `low` (direct) and `medium`/`high`/`ultra` match consistently.
- **Procedural Sky & PMREM IBL (`mapView.env`)**: Upgraded procedural sky dome (Rayleigh/Mie scattering, rim-lit FBM clouds, HDR sun disc) in [sky.js](client/render/map/sky.js). `generateSkyEnv(gl, env)` bakes a PMREM cubemap with realistic ground bounce during loading, sets `scene.environment` + `scene.environmentIntensity`, and exposes `mapView.env`.
- **Balanced Sun, Fill & Shadows**: Rebalanced directional sun (`sunI * 1.12`), hemisphere fill, and subtle opposing sky fill light against PMREM IBL. Tight world-space texel-snapped directional shadow frustum eliminates shadow swimming (`1024` @ 30 m on `medium`, `2048` @ 34 m on `high`, `4096` @ 48 m on `ultra`).
- **Height Fog with Sun Scattering & `mapView.setEvent('fog' | null)`**: [fog.js](client/render/map/fog.js) applies linear height fog with Mie sun in-scattering right before tone mapping across terrain, props, foliage, backdrop, water, and sky. Calling `mapView.setEvent('fog')` transitions smoothly to thick fog (visibility ends at ~25–28 m and the sky dome disappears completely into fog); `mapView.setEvent(null)` restores normal visibility.
- **Lamp Halos, Wall-Safe Ground Pools & Warm City Dusk Windows**: [sky.js](client/render/map/sky.js) renders soft additive camera-facing halos around city lamps, Christmas star, crane beacon, jungle torches, campfires, and idols (1 draw call) plus wall-clearance-checked soft ground pools (1 draw call, clamped away from box colliders so they never bleed onto walls). City facade windows glow warmly with HDR emissive intensity and catch bloom.
- **Ambient Occlusion**: Multi-radius baked ground contact AO blobs ([ground.js](client/render/map/ground.js)), grounded vertex AO ([mesh.js](client/render/map/mesh.js)), and half-res depth-only hemisphere SSAO with separable bilateral blur at `high`/`ultra` ([ssao.js](client/render/post/ssao.js)).

### 2. Procedural PBR Materials
- Upgraded static map materials in [textures.js](client/render/map/textures.js) to `MeshStandardMaterial` with procedurally generated **albedo + height-derived normal + roughness** maps and world-space dual-scale anti-tiling + ground-level dampness weathering, generated **lazily only for materials actually used by the active map** (with `{ willReadFrequently: true }` readback canvases and single-pass `getImageData` normal baking for fast load times):
  - Fine-grained stucco **plaster** (no large blotches; subtle drip stains only below sills and ground splash at base).
  - Varied earthy **brick** with deep recessed sandy mortar normals and matte mortar roughness.
  - Corrugated weathered **metal** with rust streaks, grime, and lowered chroma saturation (fixes flat over-saturated containers).
  - **Wood**, **crate**, furrowed **logs/bark**, chiseled **stone** masonry (kept strictly for temple, ruins, columns, and city stone), natural stratified **cliffRock** (layered fissures & moss from above, zero masonry joints — shared by jungle perimeter cliffs, cave boulders, and instanced waterfall rock pillars), irregular darker earthy **moss** on temple tops, **concrete**, **fencePanel**, **roof** tiles, **cloth**, glossy **carPaint**, frosty **ice**, and **poster** atlas.
  - Reflective **glass with fake rooms** (`mats.glass`) using procedural 3D parallax interior rooms under Fresnel PMREM sky reflections, plus glossy low-roughness window panes on `house`/`panel`/`church` facades.
- Upgraded PBR terrain in [ground.js](client/render/map/ground.js) using a 2048×2048 macro texture (`1024` on `low`, with 512px offscreen blur passes for fast load), a ground-type RGBA mask, and map-specific procedural detail normal/roughness/albedo maps:
  - **City**: wet **asphalt** (mirror-smooth sky-reflecting puddles), flat-topped sharp-jointed **cobbles** (with distance and grazing-angle normal attenuation so squares never shimmer like waves), and **snow** (drift normals + sunlit crystal glints).
  - **Jungle**: granular **soil** with pebbles, compacted tyre tracks, and encroaching yard-edge grass; **cobbles** restricted strictly to temple and ruins paved circles; natural layered **bankRock** / mud on steep slopes and riverbanks (eliminating fish-scale patterns).

### 3. Environment Detail & Ambient Life
- **Better Trees, Foliage & Rocks ([foliage.js](client/render/map/foliage.js), [textures.js](client/render/map/textures.js))**: Fuller painterly leaf clusters, upward-biased spherical crown normals, backlit **sun subsurface translucency**, sunlit crown tips, layered grass (`grass` + `tallGrass`) with traveling wind gusts, denser ferns around the jungle yard/ruins, dense cliff-top rainforest canopy, and craggy 7-ring stepped instanced rocks using the shared `cliffRock` PBR material with instance-scale UV correction (so tall waterfall pillars stay sharp and non-stretched).
- **City & Street Detail ([props.js](client/render/map/props.js))**: Richer building facades (stepped cornices, metal eaves gutters & corner downspouts, projecting upper-floor balconies with iron railings), sculpted **snow caps**, gleaming **icicles**, Czech street **posters**, overhead catenary streetlamp **cables**, and upgraded **cars/vans** (glossy metallic paint, reflective glass cabins, mirrors, grilles, alloy rims, glowing headlights/taillights).
- **Natural Cliffs & Distant Backdrop ([props.js](client/render/map/props.js), [sky.js](client/render/map/sky.js))**: Rebuilt jungle perimeter cliffs with smooth averaged vertex normals and jointless stratified `cliffRock` (with moss creeping from above); added 360° smooth-shaded distant mountain ranges (snowy hills + pushed-back distant Czech skyline with pitched gable roofs, church spires, subtle twilight windows, and deeper haze blend in `city`; layered misty rainforest ridges in `jungle`, zero shadow cost).
- **Ambient Motion ([sky.js](client/render/map/sky.js))**: GPU-animated rising **smoke** from city chimneys, jungle campfires/grills, and waterfall plunge-pool mist (1 draw call); circling flapping **birds** (1 draw call); multi-size **snowfall** in `city` and HDR pulsing **fireflies** in `jungle` (1 draw call).

### 4. Water & Waterfall
- Upgraded river & waterfall shader in [ground.js](client/render/map/ground.js): 3-octave animated flow normals, Schlick Fresnel with procedural sky/canopy reflection and HDR sun glints, 256×256 bilinear depth map with shallow-to-deep turquoise/jade/teal absorption tint, animated shallow-water caustics, noise-broken variable-width feathered shore foam + plunge-pool whitewater foam, arched multi-layer frothy waterfall sheet, and unified height fog.

### 5. Post-Processing & Renderer API
- Pipeline under `client/render/post/` ([index.js](client/render/post/index.js), [quad.js](client/render/post/quad.js), [bloom.js](client/render/post/bloom.js), [ssao.js](client/render/post/ssao.js), [godrays.js](client/render/post/godrays.js), [final.js](client/render/post/final.js)):
  - `low`: direct render with ACES Filmic tone mapping.
  - `medium`: HDR 4x MSAA render target + 4-level Karis-averaged dual-filter bloom + ACES + gameplay FX.
  - `high`: + resolved depth texture + half-res hemisphere SSAO + separable bilateral blur + stylized color grade & light vignette.
  - `ultra`: + quarter-res screen-space god rays (auto-skipped when looking away from the sun) + 4096 larger shadows.
  - **One merged final pass**; all post loops use `textureLod(..., 0.0)` (zero D3D/ANGLE X3595 warnings).
  - **Viewmodel safety**: first-person viewmodels squeeze depth into `[0, 0.05]`; SSAO, bilateral blur, and underwater distance absorption skip `rawDepth < 0.052`, and `viewMaterial` has `fog: false`.
  - **Quality `'auto'`**: picks an initial tier from `UNMASKED_RENDERER_WEBGL` and refines over the first 1–2 measured frame windows before locking and handing off to dynamic resolution scaling.
  - **Stats accuracy**: `gl.info.autoReset` is paused across sub-passes so `window.__game.stats` reports full-frame draw calls and triangles.

---

## Required Wiring in `client/main.js` and `client/game/game.js`

Neither `client/main.js`, `client/game/game.js`, nor `client/ui/**` was modified by this branch. To activate post-processing, screen FX, quality `'auto'`/`'ultra'`, and weather fog in the main game loop:

### `client/game/game.js`
1. **Replace direct `gl.render` with `renderer.render`** (currently line 397):
   ```js
   // Before:
   if (draw) renderer.gl.render(scene, camera);

   // After:
   if (draw) renderer.render(scene, camera, dt);
   ```
2. **Drive screen FX each frame before `renderer.render(...)`**:
   ```js
   // Maintain a damped hurt flash (0..1) when local player takes damage, then each frame:
   renderer.setFx({
     hurt: hurtFlash,                                              // 0..1 damage pulse
     speed: clamp((hud.speed - 9) / 10, 0, 1),                     // 0..1 sprint / slide / fast dash / truck
     scope: me?.role === 'hunter' && weapons.scoped ? 1 : 0,       // 0..1 sniper scope vignette
     slow: time < slowUntil ? clamp((slowUntil - time) / 0.6, 0, 1) : 0, // 0..1 slowed frost tint
     down: me?.st === 'down' ? 1 : 0,                              // 0..1 downed tunnel vision
     underwater: map.waterLevel !== null && eye[1] < map.waterLevel ? 1 : 0, // 0..1 river underwater
   });
   ```
3. **Optional weather event hook**:
   ```js
   mapView.setEvent('fog'); // thick fog (~25-30 m visibility, sky hidden)
   mapView.setEvent(null);  // restore normal atmosphere
   ```
4. **Optional explicit renderer pass** (not required — `createMapView` already auto-discovers the active renderer and subscribes to `'auto'` quality updates):
   ```js
   const mapView = ctx.createMapView(map, scene, { quality: ui.settings.quality, renderer });
   ```
   `mapView.env` is set automatically on `scene.environment` and exposed on `mapView.env`.

### `client/main.js` & `client/ui/settings.js` / `client/ui/pause.js`
1. Allow `'auto'` and `'ultra'` in addition to `'low'`, `'medium'`, `'high'` in the settings validator (`client/ui/settings.js`) and pause menu selector (`client/ui/pause.js`), and pass the value straight to `renderer.setQuality(value)` and `game?.mapView.setQuality(value)` (already wired in `client/main.js` line 139).
2. `models.preload(renderer.gl, game.scene, game.camera)` in `client/main.js` requires no changes — `createMapView` already calls `renderer.precompile()` during map loading, and `scene.environment` / `scene.fog` / lights are active before `models.preload` runs.

---

## Measured Performance (1080p, RTX 2070 Max-Q)

### Milestone 1 Baseline (supervisor measurement)
| Map | Quality | Frame Time | FPS | Draw Calls | Triangles |
| --- | --- | ---: | ---: | ---: | ---: |
| Jungle (spawn) | `low` | 1.8 ms | ~555 | — | — |
| Jungle (spawn) | `medium` | 2.9 ms | ~345 | — | — |
| Jungle (spawn) | `high` | 3.7 ms | ~270 | 70 | 0.78M |
| Jungle (spawn) | `ultra` | 4.7 ms | ~213 | — | — |
| City (spawn) | `high` | — | — | 69 | 0.44M |

### Milestone 2 Final (supervisor measurement)
| Map | Quality | Frame Time | FPS | Draw Calls | Triangles | Load Time |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| City | `low` | 3.0 ms | ~333 | 42 | 0.27M | 2.6 s |
| City | `medium` | 4.2 ms | ~238 | 77 | 0.47M | 2.6 s |
| City | `high` | 4.5 ms | ~222 | 80 | 0.47M | 2.6 s |
| City | `ultra` | 4.9 ms | ~204 | 83 | 0.47M | 2.6 s |
| Jungle | `low` | 4.1 ms | ~244 | 43 | 0.50M | 3.8 s |
| Jungle | `medium` | 5.3 ms | ~189 | 77 | 0.94M | 3.8 s |
| Jungle | `high` | 6.4 ms | ~156 | 80 | 0.98M | 3.8 s |
| Jungle | `ultra` | 8.4 ms | ~119 | 82 | 0.98M | 3.8 s |

Render time only (renderer.render + forced GPU sync), 1920x1080, pixel ratio 1, average over 8 view directions at the hunter spawn, two passes.
Game logic, other players and effects are not included. One pass each of city `high` and jungle `low` had a one-off spike (12 ms and 11 ms in the worst direction) and is left out.

---

## Known Notes & Limitations
- Until `client/game/game.js` switches from `renderer.gl.render(scene, camera)` to `renderer.render(scene, camera, dt)`, post-processing (bloom, SSAO, god rays, screen FX) is only active when invoked via `renderer.render(...)`; direct `gl.render` still shows ACES tone mapping, PMREM IBL, shadows, height fog, PBR materials, water, and detail.
- Characters, truck, and pooled FX in `client/render/models/**` and `client/render/fx.js` use Three.js `scene.fog` (which `mapView.setEvent('fog')` updates in sync with height fog) rather than the map's custom height-fog patch, because those files are owned by another agent.
- On devices without WebGL2 MSAA or `EXT_color_buffer_float`/`EXT_color_buffer_half_float`, `createPostPipeline` falls back cleanly to non-MSAA and/or `UnsignedByteType` render targets.
