# Science game: design decisions (from the grilling session, 2026-12-21)

Working name: **Science, Played** (repo github.com/kendyl93/science-played, public). Inspired by DK's *How Science Works* (New Edition). Hobby, family and portfolio project. Not for sale. Own art and text only; the book is the curriculum map.

## Settled
- **Audience:** teens and adults.
- **Fidelity rule:** the concept must be true and the numbers shown are real. Time, scale and speed may be compressed for play.
- **Teaching:** state-change moments, not an end card. The "What was real?" card was dropped on 2026-12-21. When something important happens (melting, boiling, plasma forming, and the reverse of each), the game briefly slows down and shows a card with:
  - the real temperature
  - a before → after model
  - one sentence on why it happens.
  After the first time, a repeat only shows a small chip. The thermometer marks the thresholds.
- **Controls:** heating and cooling never run at the same time. Turning one on switches the other off, visibly.
- **Tech (2026-12-21):** one React app in TypeScript, using React Three Fiber and Vite. The map, the planet view and the missions are screens of that one app, so the camera can fly between them without a reload. Mission code lives in `src/missions/`. Hash routes such as `#/matter/1`, because GitHub Pages cannot serve clean app links. It runs in the browser on a MacBook and on an iPhone.
- **Hosting:** GitHub Pages, deployed by a GitHub Action on every push to `main`. URL: kendyl93.github.io/science-played.
- **Look:** a detailed, atmospheric micro-world (approved 2026-12-21; it replaced the toy diorama, which the user rejected). Reference build: `lab/look-glow.html`. Slopwater (games.tslop.org/slopwater) is the quality bar.
  - **The rendering approach stays the same in every mission:**
    - Rocks and terrain that look truly 3D.
    - Depth layers with things moving far behind.
    - Floating motes and particles that make the space feel deep.
    - Light effects such as lightning, light shafts, glow and caustics.
    - Fog, bloom, vignette and grain.
  - **The theme changes per mission:** setting, palette and mood are picked to fit that mission's science. Matter level 1 is dark navy and teal, like a seabed. Other missions may look completely different. The user likes the details more than this particular palette.
  - Gameplay readability stays: the book's state colours, labels, zoom bubbles and sound.
- **Tardi's model:** translucent and segmented, with 8 clawed legs and glowing cells inside, built in code (in `lab/look-glow.html`). A text-to-3D tool (Meshy or Tripo) stays an option.
- **Camera:** side view (2.5D cutaway), rendered in 3D.
- **Chapters (provisional, can change once missions are built):** the book's 5 sections: Matter, Energy and Forces, Life, Space, Earth. Each mission packs several of the book's lessons, the way Tardi's crossing packs Solids, Liquids, Gases, Strange states and Transforming matter. Which lessons go into which mission is decided one mission at a time, not up front. Terms are in [GLOSSARY.md](GLOSSARY.md).
- **Heroes:** each chapter gets its own hero, chosen because its real traits fit that chapter's science. Matter = **Tardi the tardigrade** (survives extremes, curls into a "tun", tuns drift on wind). The other 4 heroes are still open.
- **Menu = the map (replaces the scale-zoom map):**
  - The game opens straight onto a universe map of 5 chapter planets, with the game title over it until the first tap.
  - Built in Three.js with the mission look (glowing 3D planets, depth layers, motes, bloom, grain). Each planet is tinted in its book colour: Matter teal, Energy and Forces red, Life blue, Space orange, Earth purple.
  - Planets without missions yet show dim, with "coming soon".
  - Tapping a planet flies the camera down onto it. Missions are stops on a path across its surface, each showing its stars (★–★★★), a lock, or "play".
  - The chapter's hero walks along the path to the mission you pick (Tardi on Matter).
  - The win card has "Back to map". The planet view then plays the stars landing and the next mission unlocking.
- **Unlocks and saving:** finishing a mission with any number of stars unlocks the next one in its chapter. The first mission of each chapter is open. Best stars per mission are saved in localStorage, and a reset button sits on the map.
- **Matter mission 2:** atoms and the subatomic world, with Tardi. Its name and puzzle are grilled in their own thread.
- **Mission rule:** the hero has abilities that help it pass. Misusing them, or misreading the science, gets it hurt. Every mission is a puzzle that needs thinking, and fun comes first.
- **Scoring:** no game over. Knockback only, and stars by hits: ★★★ for 0–2 hits, ★★ for up to 10, ★ for finishing.
- **Matter level 1 puzzle:** melt the crystal wall → freeze the pool flat into a floor → boil it and ride the convection column as a tun → heat to plasma, which conducts electricity and opens the exit door → dodge the shocks or cool it down.

## Builds
- `lab/argon-sandbox.html`: heat a box of argon (engine and visual test).
- `lab/matter-1-vanilla.html` (moved from `matter-1.html` in build step 1, 2026-12-21): Matter mission 1, Tardi's crossing (artifact https://claude.ai/artifact/HeJfY7f2QYus1M8q8MK7yU). Glowing look applied 2026-12-21 (step 1 of 3). State-change moments and lever lockout added. Step 2: wet liquid, tighter camera on Tardi. Step 3: iPhone test.
- `src/missions/matter-1/` (build step 2, 2026-12-21): Matter mission 1, Tardi's crossing, ported 1:1 into the React app at `#/matter/1`. The simulation and gameplay rules are plain TypeScript in `sim/` (argon temperature and states, collisions, Tardi, levers and their lockout, state-change moments, stars by hits) and are driven from `useFrame`, never from React state. React only draws the HUD, the state-change cards, the labels and the win card. `?debug` on the URL exposes the game as `window.__m1` for scripted checks.
- `src/look/` (build step 2): the shared look. `createPost` (bloom, tone map, chromatic fringe, vignette, grain), `addAtmosphere` (sky, fog, sun), the rock, seabed and crystal builders, floating motes, light shafts, trails and lightning, and `createTardi`. Every builder takes a seeded `Look` (seed 7) and must run in the same order as in the reference, or the scenery moves. Mission 2 reuses it.
- `src/data/chapters.ts` and `src/lib/save.ts` (build step 3, 2026-12-21): `chapters.ts` is the one data file for the 5 chapters (book colours) and their missions (`matter-1` built, `matter-2` not built yet); the map and planet view read it. `save.ts` keeps best stars per mission id in localStorage under `science-played:v1`. Corrupt, missing or blocked storage gives an empty save and never breaks the game. API: `bestStars(id)`, `isUnlocked(id)` (first mission of a chapter always, the others once the one before has stars), `recordFinish(id, stars)` (keeps the best, which unlocks the next), `resetProgress()`, plus `useSave()` for React. Matter 1 records its stars when the door is reached; the win card has "Back to map" (`#/`). Step 4 replaced the map placeholder; its list of Matter's missions (stars, lock or play) now lives in a stand-in panel and the two-step reset is a corner control. Unit tests: `npm test` (Vitest); the deploy runs them before the build. Restart now clears `wasMelted`, so "It froze flat!" no longer shows right after a restart.
- `src/map/` (build step 4, 2026-12-21): the universe map at `#/`, the opening screen. `layout.ts` places the 5 planets (a wide zigzag for landscape, a tall one for portrait phones) and backs the camera off until every planet and its label fits; it is unit tested at ten window shapes from 360 x 640 to 2560 x 1080. `planets.ts` has one surface shader per chapter, each with a hint of its science: Matter is a crystal world (facets, glowing seams that turn amber where a solid starts to melt, a lattice of atoms), Energy and Forces is charred rock crossed by crawling electric arcs, Life is ocean and cloud with plankton and cell-shaped patterns, Space is a banded gas giant with a storm, a ring (it casts the planet's shadow) and a moon, Earth is strata of purple rock with tectonic cracks full of magma. `space.ts` has the nebula (two parallax depths, tinted around each planet in its book colour), far stars, sparks orbiting each planet, and the dotted route in book order. The look supplies the sky, fog, bloom, vignette, grain, dust, bokeh and foreground motes. A chapter with no built mission is drawn dim and labelled "coming soon"; Matter is lit and shows its saved stars as "★ n / m" (m counts built missions only, so it grows when Matter 2 is built). Taps and hover are resolved against the planets' screen positions (never less than 30 px around a planet, for fingers); the labels are real buttons that follow the planets, so a keyboard reaches every planet. The title ("Science, Played", over the map until the first tap, click or key) is remembered in `sessionStorage` only. A tap on Matter opens `MissionPanel.tsx`, which step 5 deletes; a tap on a dim planet shows a toast. About 20 scene draws; the pixel ratio is capped at 1.5 on phones and 2 elsewhere; bloom is half resolution on phones. `?debug` exposes `window.__map` (the world and the renderer's `info`). Screenshots are in `refs/map/`.
- `refs/map/`: the map at 1440 x 900 and 390 x 844: the title, the map, the Matter panel and the coming-soon toast.
- `refs/port/`: side-by-side checks, reference on the left and the port on the right (start, melting card, frozen pool, riding the column, plasma with the door open, win card, and the 390 px phone start).
- `lab/look-glow.html`: the approved look test (artifact https://claude.ai/artifact/CaZKqntNGNqNbrCpAVjWi6). Weak spots: the liquid looks like beads, the start ledge is boxy, Tardi is small on desktop, and it has not been tested on a real iPhone.

## Build plan (menu + port)
One session each, in order. Each session ends playable and pushed.
1. **Scaffold and deploy (done 2026-12-21):** Vite + React + TypeScript + React Three Fiber, a hash router, and a GitHub Action that deploys to Pages. Move `matter-1.html` to `lab/matter-1-vanilla.html` as the reference; `lab/` stays playable on Pages.
2. **Port mission 1, 1:1 (done 2026-12-21):** Tardi's crossing is rebuilt in `src/missions/matter-1/` and the shared look lives in `src/look/`. Checked side by side against `lab/matter-1-vanilla.html` at 1200x800 and 390x844 (`refs/port/`). The same key script wins in both, and T, melt, boil, the door and the clock match to a tenth. Two things to know. (1) The port runs three 0.187 and the reference three 0.170. The bloom pass changed between them, so the port uses strength 0.55 instead of 0.75 to match; the wall highlights are within about 1%. (2) The reference never clears `wasMelted` on Restart, so after a restart the toast "It froze flat!" can show at once. The port kept that until step 3, which clears it on Restart.
3. **Save system (done 2026-12-21):** a versioned localStorage save for best stars and unlocks, plus "Back to map" on the win card. See Builds.
4. **Universe map (done 2026-12-21):** the 5 tinted planets, "coming soon", the title overlay and the reset button. See Builds. Matter opens a stand-in panel until step 5.
5. **Planet view:** fly down to the Matter planet, the mission path with stars and locks, Tardi walking to the picked stop, and the unlock animation. Then test on a real iPhone.

Mission 2 is built after its own grilling thread, on top of step 5.

## Later
Sound polish, the other 4 heroes, the next chapters.
