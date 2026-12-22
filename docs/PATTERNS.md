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
   - `sim/`: the rules and state as plain TypeScript, driven from `useFrame`, never from React state. This is what unit tests and scripted checks drive. Matter 2's has the rules (`forge.ts`), tap picking against a projector function (`pick.ts`) and a scripted player (`bot.ts`); give a 3D mission a `Projector` (world point → screen pixels) instead of ray casts, so picking tests need no camera.
   - `scene.ts` and `Stage.tsx`: the scene, built from `src/look/` with the mission's own theme. The scene drives the camera. A mission with a free-flying hero (Matter 2) keeps the camera in a plain-TypeScript `follow.ts` (`Follow`: a camera behind and above the hero, with a yaw and pitch the player turns by dragging, a follow distance the wheel changes, an assist that swings the view toward a destination while carrying, and a minimum distance from the nucleus) that the stage feeds look drags to. `viewFor(aspect)` gives the follow distance and field of view per screen shape.
   - `ui/`: React overlays only (HUD, state-change card, labels). The win card is shared: see below.
   - `game.ts`: ties them together; exposes `result` (stars, hits, seconds) and `reward`, and calls `save.recordFinish(id, stars)` on the win. Give it the save as an option so a test can pass `createSave(null)`.
   - `?debug` on the URL exposes the game as `window.__<short id>` (`window.__m1`, `window.__m2`). Matter 2's also carries `stats` (pixel ratio, draw calls, shader errors), `forge` (the rules: `setSetting`, `flyTo…`, `release`, `step`, the atom's counts), `bot` (a scripted player: `bot.forgeNeon()` plays a whole run through the same controls, `bot.forgeNeon(f => f.protons >= 6)` stops early), `drive` (the intro and the finale), `cards` and `momentLog`, and `playThrough()` (the whole run in real time, from the first frame to the win card; it takes a callback that is called at each stage, for screenshots). A mission whose rules are an object with a step function and a scripted player can be driven to any state this way for screenshots.
4. **Rules every mission keeps:**
   - Stars by hits: ★★★ for 0–2 hits, ★★ for up to 10, ★ for finishing. Knockback, never game over.
   - State-change moments: the game slows and shows a card with the real number, a before → after model and one sentence on why. A repeat shows only a chip.
   - Controls that would fight each other (heat and cool) lock each other out, visibly.
   - Keyboard on desktop and touch pads at phone width.
5. **Wire it** in two places (below): one line in the registry, and the shared win card.

### Intro, cards and finale (Matter 2)

A mission with an opening and an ending keeps them as plain-TypeScript classes in `sim/` that the scene reads and never changes: `Intro` (`sim/intro.ts`: mode `full`, `short` or `none` from `introMode`; a continuous dive with no stops, whose zoom position `pv`, view width and ripple come from monotone-cubic keyframes over time, then the fall `u`; the size cards are windows in time (`CARD_WINDOWS`) with a slide `slide` and a direction `out`), `Finale` (`sim/finale.ts`: `glow`, `open`, `through`, the exit's place) and `Cards` (`sim/cards.ts`). The game owns them in a `Drive` object and replaces `drive.intro` on a restart, so the scene reads `drive.intro` each frame instead of keeping a reference. Rules worth copying:
- **Guidance is sim state, not UI state.** `sim/guide.ts` turns the atom's state into one goal line (`goalFor`) and the nearest thing the atom needs (`pointerTarget`); `sim/edge.ts` places the soft pointer at the screen edge (`edgePointer`, with `insetsFor` keeping it clear of the HUD); `sim/hints.ts` (`Hints`) runs the first-run hints one at a time and remembers each seen one in the save (`matter-2:hint:<id>`). `ui/Guide.tsx` only draws them, writing the pointer's place straight to the DOM each frame (no React state per frame). `ui/Pad.tsx` is the touch layer: the joystick, the look-drag and the up/down buttons; a press that barely moves is a tap (tap to fly), never a look-drag.
- **One card slot** for every kind of card (`Cards`): a new card waits, the latest only, while the one up is younger than 2.5 s. Time is the caller's, in real seconds, so a test drives it without a clock.
- **A one-time thing is remembered in the save** (`save.hasSeen(key)`, `save.markSeen(key)`; `SaveData.seen`), never in a second `localStorage` key, so the reset control clears it with everything else.
- **The intro draws its own world** (`introScene.ts`), built last so the play scene's random draws stay where they were; layers scale about the origin where Tardi stays, and a full-screen haze quad hides each cut. The play scene is hidden (`root.visible`) while the intro's is drawn.
- **Point shapes** (`Look.pointsMat`, `SHAPE` in `src/look/points.ts`): shape 4 is the electron, a gold disc with a white minus, so a mission draws every electron the same way; the overlays use `ui/Electrons.tsx` (a round badge with a minus).
- **A mission can ripple the whole picture** with `Post.setRipple(strength, radius, width, lens)` (a ring that travels outward with a lens swell; all zeros is a no-op, which is what every other screen uses), read from `world.fx.ripple` by the stage each frame.
- **A mission can recolour all point sprites** with `look.u.uWash` (0 to 1) and `look.u.uWashCol`; a material that must keep its own colours gets a private `uWash` uniform (the exit gate). It can lift the bloom and the grade at run time with `Post.setBloom` and `Post.setGrade`, read from `world.fx` by the stage each frame.
- **Sound** is the shared kit: see "Sound" below. Matter 1 and Matter 2 both follow it.

### The mission registry

`src/missions/index.ts` maps a mission id (`matter-2`) to the code that loads its screen. `MissionScreen` looks the mission up from the route and renders it inside `Suspense`; each mission is its own chunk, fetched the first time it opens. The planet view preloads the built missions, so Play does not wait on the network. A mission that is in `chapters.ts` but not `built` can still be in the registry: the route works when typed in, which is how Matter 2 was built in the open (it is `built: true` now). `src/missions/index.test.ts` checks that every built mission has an entry and every entry is a real mission.

### The win card

`src/components/WinCard.tsx` is the card every mission shows: `<WinCard hero="Tardi" chapter="matter" stars={…} message="…" reward={() => game.reward} onPlayAgain={…} />`. `stars` is `null` while playing (the card is closed) and 1 to 3 on the win. The mission writes `message` (its score, its time, what the third star needs). "Back to map" queues the reward and goes to `#/<chapter>`. Its look is custom properties in `src/components/wincard.css` (`--wc-bg`, `--wc-ink`, `--wc-star`, and so on); the defaults are Matter 1's. The card declares them on itself, so a mission with another palette overrides them with a selector that beats `.wincard` (Matter 2: `.m2 .wincard{…}`); setting them on an ancestor does nothing. Matter 1's `ui/WinDialog.tsx` is a thin wrapper.

### Sound

Everything that makes a sound in Matter 2, the map, the planet view and the win card is a **recorded** file played by the shared kit in `src/lib/audio/`. Never synthesise a sound in code. Every mission, Matter 1 included, plugs in like this:

1. **Files.** Add the clip to `SFX` in `scripts/build-audio.py` (trim, a gentle low-pass, peak levelling; sources are never committed), run it, add the name to `FILES` in `src/lib/audio/catalog.ts`. Only CC0 files, or CC BY with the line in `CREDITS.md` and the Credits panel (`src/lib/credits.ts`). `catalog.test.ts` fails when a file is missing or has no `CREDITS.md` row.
2. **Cues.** Add a named cue to `SOUNDS` (file, level 0 to 1, optional `rate` for pitch). One recording serves many cues at different pitches (the element chime is one kalimba note). Long loops (swim, hum) go in `AMBIENT`; the screen sets their level each frame (`kit.ambient(id).set(level)`). A screen's files form a group in `GROUPS`; call `sound.want(group)` when it opens (small, so fetched at once; decoded after the first tap).
3. **Map events to cues in plain TypeScript.** Matter 2 keeps `soundMap.ts` (a rules event, an element, a dive frame → cues; swim and hum levels) and `audio.ts` (`Matter2Audio`: plays them, owns the music). Matter 1 does the same with a sim that has no sound code: the sim calls `host.emit(event)` with a typed `SoundEvent` (`sim/host.ts`), `soundMap.ts` turns it into cues (`cuesFor`), and state that has no event (footfalls, loop levels, the sparse cracks of a melt) is read from the sim each frame (`Feet`, `levelsFor`, `workCues`). The game calls it from its event handler and its frame; the sim never knows. Test the mapping, and test a scripted run with `new SoundKit(fakeEnv)` (no speakers; the kit logs every cue, so `kit.heard()` shows what played).
4. **Music** (`kit.music.play(track)`, `crossfadeTo`, `stop`): streamed, looped with a crossfade, quiet. A request made before the first tap waits for it. Never decode a track whole.
5. **The first tap.** `App.tsx` starts the audio inside the first pointer, touch or key event of any screen. Do not start audio anywhere else. Cues asked for in that same tap are queued and play once their file is decoded.
6. **Mute.** One toggle for everything (`kit.setMuted`, `useMuted`, `<SoundToggle />`), remembered in `localStorage`. Put the toggle where the player can reach it on the screen.
7. **Shared components stay silent unless given sound.** `WinCard` takes an optional `sound` (`open(stars)`, `button()`); `PlanetController` takes optional `step`, `tap`, `locked`. A mission gives its win card `winCardSound` (`src/components/winSound.ts`).
8. **Check.** `?debug` exposes `window.__sound` (`cues` with level, pitch and whether it was heard, `heard()`, `music.current`). The music must not be fetched before the first tap (network panel).

### Still to share

`toasts.ts` moved to `src/lib/toasts.ts` (Matter 1 and Matter 2 both use it). Matter 2 wrote its own card (`ui/Cards.tsx`: one slot for bounce, moment and neon cards, with SVG nuclei, not Matter 1's canvas models), chip and orbital labels. `MomentCard.tsx`, `bubble.ts` and `labels.ts` in `matter-1` stay Matter 1's: the two cards differ in what they draw, so only the slot's rules would be shared, and nothing else reuses them.

## Adding a chapter

1. **Hero:** an animal or object whose real traits fit the chapter's science. Build its model in code in `src/look/`, like `createTardi`.
2. **Planet on the map:** `src/map/planets.ts` already has a surface shader per chapter. The planet lights up on its own once the chapter has a built mission.
3. **Planet view:** `src/planet/scene.ts` and `surface.ts` are written for Matter (seabed teal, crystal facets, Tardi). Give each chapter its own surface matching its map planet and place its hero. The path, pads, framing, walker, controller, stop states and reward (`path.ts`, `pads.ts`, `frame.ts`, `walker.ts`, `controller.ts`, `stops.ts`, `reward.ts`) take any chapter from `data/chapters.ts` unchanged.

## Look and performance

- **Shared look:** `src/look/` (post chain, atmosphere, rocks, terrain, motes, light shafts, trails, lightning, Tardi). Builders draw from one seeded random source (`Look`, seed 7), so their call order is part of the scene: reorder them and the scenery moves. A thing that must not move with the device (Matter 2's nucleus) takes its own `makeRng`.
- **For an orbiting view** (Matter 2): `addSkyDome` (a sky fixed in the world, so the haze turns with the camera), `addBeams` (light ribbons that face the camera, so they read from every angle), `addCloud` (a point cloud from a sampler: dust, haze, motes, distant atoms) and point modes 3 to 5 (shimmering dust, motes in a wide volume, a distant layer). Matter 1 and the map use the side-view versions (`addAtmosphere`, `addLightShafts`, `addDust`).
- **Post chain:** `createPost` takes `grade`, `vignette`, `grain` and `bloom` options; leave them out for Matter 1's cool teal.
- **Theme per mission:** the palette, setting and mood change; the rendering approach (real 3D terrain or dust, depth layers, motes, light effects, fog, bloom, vignette, grain) stays.
- **Budgets:** pixel ratio capped at 1.5 on phones and 2 elsewhere (the `dpr` prop of the `Canvas`); bloom at half resolution on phones; about 20 draw calls on the map. Matter 2 draws about 60 things, and a phone gets 45% of the dust, each speck a little bigger and brighter. (Matter 1's and the map's `Canvas` still use `dpr={[1, 2]}` on phones; cap them when next touched.)
- **GLSL gotchas:**
  - `pow(negative, y)` is NaN, and bloom spreads one NaN pixel over the whole screen (black canvas). Clamp every base: `pow(max(x, 0.), y)`.
  - Several shaders use reversed `smoothstep` edges (edge0 > edge1). The GLSL spec leaves that undefined; desktop GPUs handle it, iPhone GPUs are unverified. New code writes `1. - smoothstep(lo, hi, x)` instead. (`createPost`'s vignette still uses the reversed form.)
  - `src/look/pow.test.ts` fails if a new shader file has a `pow` base without `max(x, 0.)`. Add a new shader file to its list.
- **three.js upgrades** change `UnrealBloomPass`. After a bump, re-match bloom by eye against `refs/`: 0.170 → 0.187 needed strength 0.75 → 0.55.

## Verifying

1. **Unit tests** for plain-TypeScript logic: controllers run against a fake world (`WorldPort` in `src/planet/controller.ts`), and framing is tested across window sizes (`src/map/layout.test.ts`, `src/planet/frame.test.ts`). `npm test`; the deploy runs it before every build.
2. **Screenshots** at 1440×900 and 390×844 into `refs/<area>/` (`refs/port/`, `refs/map/`, `refs/planet/`, `refs/matter-2/`). To test a phone for real, emulate it (390×844, device pixel ratio 3, touch) rather than only resizing the window: that is how the pixel-ratio cap shows up.
3. **Ports and regressions:** seeded randomness and a fixed virtual clock, the same key script in both builds, side-by-side images.
4. **Live check:** after the push, wait for the "Deploy to GitHub Pages" run, then load the site with a cache-busting query (`?v=<sha>`), because browsers keep the old `index.html`. Scripted checks use the `?debug` hooks (`window.__m1`, `window.__m2`, `window.__map`, `window.__planet`). Say plainly when a check was scripted rather than played by hand.
5. **Still owed:** a real iPhone or iOS Simulator run. iOS audio needs a first tap.

## Repo conventions

- `lab/matter-1-vanilla.html` is the frozen reference for Matter 1. Keep it unchanged.
- `lab/` and `refs/` are copied into the deployed site by `vite-plugin-static-copy`. The `refs/*` glob skips subfolders, so screenshot folders stay out of the deploy. Third-party images (`refs/book-*`, `refs/slopwater-*`) are gitignored and never published.
- Mission 1 is finished and approved: call it a mission, never a prototype.
