# Patterns

Every chapter and mission reuses these. Follow them when you build a new mission or chapter. When you change a pattern, update this file in the same commit. Design decisions (the why) live in [GAME_DESIGN.md](../GAME_DESIGN.md); terms in [GLOSSARY.md](../GLOSSARY.md).

## Player flow

The same loop runs for every chapter. Nothing reloads the page: it is one React app with hash routes (`#/`, `#/:chapter`, `#/:chapter/:mission`).

1. **Universe map `#/`.** The title sits over the map until the first tap (remembered for the session only). A planet whose chapter has at least one built mission is lit and shows `★ n / m` (m counts built missions only). The other planets are dim, labelled "coming soon", and a tap on one shows a toast.
2. **Dive.** Tapping a lit planet flies the camera down onto it (2.1 s, `world.dive(chapterId)` in `src/map/scene.ts`). The app-level veil (`src/lib/veil.ts`, drawn above the router) rises to a haze, the planet view mounts underneath, its camera comes down from above, and the veil clears. "← Map" or Esc plays it in reverse.
3. **Planet view `#/<chapter>`.** Missions are hex pads on a winding path, one per entry in `src/data/chapters.ts`, in order. Each card shows the best stars (★ to ★★★), a padlock, "ready" (open, never played) or "coming soon" (open but `built: false`).
4. **Hero walks.** The chapter's hero stands on the last mission played. Tapping an open stop walks the hero along the path to it, then a Play button starts the mission (the veil goes dark for 350 ms, then `#/<chapter>/<n>`). Tapping a locked stop shows a toast naming the mission to finish.
5. **Win and reward.** The win card offers "Play again" and "Back to map". "Back to map" queues a one-time reward (`src/planet/reward.ts`) only when the run beat the best, then goes to `#/<chapter>`. There the stars land one by one (0.7 s apart), a pulse runs along the lane, and the next stop's lock breaks open. A tap skips it. A reload or a plain revisit never replays it.

## Adding a mission

1. **Design first.** Grill it in its own thread (see [WORKFLOW.md](WORKFLOW.md)) and record the puzzle, the hero's abilities, the book lessons it packs and its visual theme in GAME_DESIGN.md.
2. **Data.** Add or update its entry in `src/data/chapters.ts`: id `<chapter>-<n>`, route `#/<chapter>/<n>`. Keep `built: false` until it is playable, then flip it. The map, the planet view and the save all follow that flag.
3. **Code** in `src/missions/<chapter>-<n>/`, shaped like `matter-1`:
   - `sim/`: the rules and state as plain TypeScript, driven from `useFrame`, never from React state. This is what unit tests and scripted checks drive.
   - `scene.ts` and `Stage.tsx`: the scene, built from `src/look/` with the mission's own theme.
   - `ui/`: React overlays only (HUD, state-change card, labels, win card).
   - `game.ts`: ties them together; exposes `result` (stars, hits, seconds) and `reward`, and calls `save.recordFinish(id, stars)` on the win.
   - `?debug` on the URL exposes the game as `window.__<short id>` (Matter 1 uses `window.__m1`).
4. **Rules every mission keeps:**
   - Stars by hits: ★★★ for 0–2 hits, ★★ for up to 10, ★ for finishing. Knockback, never game over.
   - State-change moments: the game slows and shows a card with the real number, a before → after model and one sentence on why. A repeat shows only a chip.
   - Controls that would fight each other (heat and cool) lock each other out, visibly.
   - Keyboard on desktop and touch pads at phone width.
5. **Wire it** into the mission route and the win card. Close the gaps below the first time.

### Gaps to close with mission 2

Matter 1 was the only mission, so three things are hard-coded:
- `src/screens/MissionScreen.tsx` picks the mission with `if (chapter === 'matter' && mission === '1')`. Replace it with a registry (`src/missions/index.ts`, mission id → lazy-loaded component).
- `src/missions/matter-1/ui/WinDialog.tsx` hard-codes "Tardi made it!" and `navigate('/matter')`. Lift it into a shared win card that takes the hero's name and the chapter.
- `audio.ts`, `toasts.ts`, `bubble.ts`, `labels.ts` and `ui/MomentCard.tsx` in `matter-1` are generic. Move each to shared code when mission 2 needs it, not before.

## Adding a chapter

1. **Hero:** an animal or object whose real traits fit the chapter's science. Build its model in code in `src/look/`, like `createTardi`.
2. **Planet on the map:** `src/map/planets.ts` already has a surface shader per chapter. The planet lights up on its own once the chapter has a built mission.
3. **Planet view:** `src/planet/scene.ts` and `surface.ts` are written for Matter (seabed teal, crystal facets, Tardi). Give each chapter its own surface matching its map planet and place its hero. The path, pads, framing, walker, controller, stop states and reward (`path.ts`, `pads.ts`, `frame.ts`, `walker.ts`, `controller.ts`, `stops.ts`, `reward.ts`) take any chapter from `data/chapters.ts` unchanged.

## Look and performance

- **Shared look:** `src/look/` (post chain, atmosphere, rocks, terrain, motes, light shafts, trails, lightning, Tardi). Builders draw from one seeded random source (`Look`, seed 7), so their call order is part of the scene: reorder them and the scenery moves.
- **Theme per mission:** the palette, setting and mood change; the rendering approach (real 3D terrain, depth layers, motes, light effects, fog, bloom, vignette, grain) stays.
- **Budgets:** pixel ratio capped at 1.5 on phones and 2 elsewhere; bloom at half resolution on phones; about 20 draw calls on the map.
- **GLSL gotchas:**
  - `pow(negative, y)` is NaN, and bloom spreads one NaN pixel over the whole screen (black canvas). Clamp every base: `pow(max(x, 0.), y)`.
  - Several shaders use reversed `smoothstep` edges (edge0 > edge1). The GLSL spec leaves that undefined; desktop GPUs handle it, iPhone GPUs are unverified.
- **three.js upgrades** change `UnrealBloomPass`. After a bump, re-match bloom by eye against `refs/`: 0.170 → 0.187 needed strength 0.75 → 0.55.

## Verifying

1. **Unit tests** for plain-TypeScript logic: controllers run against a fake world (`WorldPort` in `src/planet/controller.ts`), and framing is tested across window sizes (`src/map/layout.test.ts`, `src/planet/frame.test.ts`). `npm test`; the deploy runs it before every build.
2. **Screenshots** at 1440×900 and 390×844 into `refs/<area>/` (`refs/port/`, `refs/map/`, `refs/planet/`).
3. **Ports and regressions:** seeded randomness and a fixed virtual clock, the same key script in both builds, side-by-side images.
4. **Live check:** after the push, wait for the "Deploy to GitHub Pages" run, then load the site with a cache-busting query (`?v=<sha>`), because browsers keep the old `index.html`. Scripted checks use the `?debug` hooks (`window.__m1`, `window.__map`, `window.__planet`). Say plainly when a check was scripted rather than played by hand.
5. **Still owed:** a real iPhone or iOS Simulator run. iOS audio needs a first tap.

## Repo conventions

- `lab/matter-1-vanilla.html` is the frozen reference for Matter 1. Keep it unchanged.
- `lab/` and `refs/` are copied into the deployed site by `vite-plugin-static-copy`. The `refs/*` glob skips subfolders, so screenshot folders stay out of the deploy. Third-party images (`refs/book-*`, `refs/slopwater-*`) are gitignored and never published.
- Mission 1 is finished and approved: call it a mission, never a prototype.
