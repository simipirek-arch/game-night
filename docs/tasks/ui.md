# Task: UI polish, animal shop and audio (branch neon/ui)

Read docs/CONTRACT.md, docs/V2.md, shared/defs.js, client/ui/**, client/style.css, client/index.html first.
Other people work on the rest in parallel. Edit ONLY: client/index.html, client/style.css, client/ui/**. No new dependencies or external assets.
Visible text is natural informal Czech with correct diacritics.

Goal: keep the hunting-lodge poster style (dark wood, cream, orange, yellow), but raise the craft far above v1.
1. Animal shop "Černý trh" (`ui.animalShop`, keys: B close, 1-9 select/buy, arrows, Enter, Q changes the replaced slot): all ANIMAL_WEAPONS with drawn SVG silhouettes,
   stat bars, jokes from `desc`, slot strip (1 natural + 2 carried), refunds, money. Animal HUD: slots, chainsaw fuel, ammo, block state, attack/ability/special with cooldown sweeps.
2. Recognisable SVG silhouettes for all 24 hunter weapons (one module), used in the shop, HUD slots and kill feed.
3. HUD: pooled damage numbers (`dmgNumber`), distinct hit/head/kill markers, animated hp/ammo, low-hp and low-ammo warnings, round event (`R.event = {id,name,desc}|null`) and `P.bounty`,
   streak callouts, kill cam overlay (`ui.killcam({name,weapon,hp}|null)`), spectator bar, clearer objective line. Screen centre stays clear; readable over snow and jungle.
4. Home and lobby: animated layered backdrop (cheap CSS/SVG), player cards with avatars drawn from the name hash, better map cards, how-to-play panel for both roles, obvious invite button,
   loading screen `ui.loading(pct, text)` with tips, match end podium with MVP, awards and counted-up stats.
5. Settings: quality auto/low/medium/high/ultra, FOV, sensitivity, aim sensitivity, volume, music, invert Y, toggle aim, toggle crouch, reduce camera shake, damage numbers, crosshair colour/size;
   emitted as `setting` events, persisted; defaults quality 'auto', music 0.35; old keys stay compatible.
6. Audio v2: all new sounds in V2.md, richer guns (transient + body + click + small generated reverb tail, distance lowpass), chainsaw loop idle/rev/load, heartbeat, impacts, whooshes,
   quiet playful music loops, ducking under explosions, voice limit, no clipping, unlock < 1 s.
hud() is called every frame and must write to the DOM only when values change. User names and chat go through textContent only.

Verify at 1280x720 and 1920x1080 with `npm run dev`. `node --test` and `npm run build` must pass. Commit often on this branch only. Never push to any other branch, never force-push.
End with docs/tasks/ui-notes.md: interface additions, known problems.
