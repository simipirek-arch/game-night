# Task: environment graphics and post-processing (branch neon/graphics)

Read docs/CONTRACT.md, docs/V2.md, shared/maps/**, client/render/map/**, client/render/mapView.js, client/game/renderer.js first.
Other people work on the rest in parallel. Edit ONLY: client/game/renderer.js, client/render/mapView.js, client/render/map/**,
new client/render/post/**, shared/maps/** (visual props only, gameplay layout and colliders stay), test/maps.test.js.
Three.js 0.188, no new dependencies, no external assets: everything is generated in code.

Goal: the owner said v1 graphics are "a good base but only the minimum". Make both maps look like a polished stylised indie game.
1. Lighting: HDR render target + filmic tone mapping, PMREM environment map from the procedural sky set as scene.environment, balanced sun/ambient,
   sharp stable shadows near the player (2 cascades or a tight fitted frustum, texel-snapped), ambient occlusion (baked blobs/vertex AO; half-res SSAO at high),
   height fog with sun scattering, lamp halos, warm windows at dusk in the city.
2. Materials: procedural albedo + normal + roughness maps for plaster, brick, asphalt (wet), cobbles, snow, wood, mossy stone, bark, soil, metal, glass with fake rooms; no visible tiling.
3. Detail: better trees with leaf clusters and translucency, layered grass with wind, ferns, snow caps, icicles, posters, cables, better cars, richer facades
   (cornices, balconies, gutters, smoking chimneys), distant skyline/mountains, smoke, birds, snowfall/fireflies, waterfall.
4. Water: animated normals, fresnel, depth tint, shore foam.
5. Post by quality: low = direct render; medium = bloom + tone mapping + MSAA/SMAA; high = + AO + light vignette/grade; ultra = + god rays, larger shadows.
   One merged final pass. Dynamic resolution keeps working while the HTML HUD stays sharp. API: renderer.render(scene, camera, dt), renderer.setFx({hurt,speed,scope,slow,down,underwater}).
   The first-person viewmodel squeezes its depth into the nearest 5 % (client/render/models/view): AO, fog and shadows must not break it.
   mapView.setEvent('fog'|null) = thick fog. mapView.env = the PMREM texture. Quality 'auto' picks by GPU name and first measured frames.
   client/main.js still calls gl.render today: add nothing there, describe in docs/tasks/graphics-notes.md what it must call.
6. Budget: `high` at 1080p stays >= 60 fps on a GTX 1660 Ti Max-Q, so aim for >= 110 fps on this machine's RTX 2070 Max-Q; < 250 draw calls, < 2M triangles with shadows,
   no per-frame allocation, everything compiled during loading, load time < 6 s.

Verify: `npm install`, `npm run dev`, open http://localhost:3000/?autotest=1 , create a lobby, start, look at both maps from several places, measure fps (window.__game.stats).
`node --test test/maps.test.js` and `npm run build` must pass. Commit often on this branch only. Never push to any other branch, never force-push.
End with docs/tasks/graphics-notes.md: what was done, measured fps/draw calls/triangles per map and quality, known problems.
