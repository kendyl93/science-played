# Science, Played

A browser puzzle game where the science is real. Each chapter is a planet on the map, and each mission is a puzzle built on real physics in a made-up setting. The concept is true and the numbers on screen are real. Time, scale and speed are compressed so it can be played.

The book *How Science Works* (DK, New Edition) inspired it and serves as its curriculum map. All art and text are original.

## Play
Live: https://kendyl93.github.io/science-played/ (deployed from `main` by a GitHub Action).

- `#/`: the universe map, the opening screen: five chapter planets in their book colours under the title. Matter is lit and shows its saved stars; the others are dim ("coming soon"). Tap Matter for its missions. A small corner control resets progress.
- `#/matter/1`: Matter, mission 1, **Into the states of matter**, playable. Heat and cool argon from 84 K to about 21,000 K to get Tardi the tardigrade to the exit door. Arrow keys, ↓ to curl into a tun, E for levers; touch pads on phones. Add `?debug` to the URL to expose the game as `window.__m1`.
- `#/matter/2`: Matter, mission 2, **Into the atom**, work in progress (session 1 of 3: the atom scene). Not on the planet view yet (it still says "coming soon"); type the address. A carbon atom as probability dust, with Tardi floating by a 2p lobe; the camera turns slowly, and a drag orbits it. Add `?debug` to expose `window.__m2`.
- [`lab/matter-1-vanilla.html`](https://kendyl93.github.io/science-played/lab/matter-1-vanilla.html): the original single-file Matter 1, kept unchanged as the reference the React port is checked against (it keeps its first title, "Tardi's crossing").
- `lab/look-glow.html`: the approved art direction (look test).
- `lab/argon-sandbox.html`: the first physics sandbox (a box of argon atoms).

Run it locally (Node 24):

```
npm install
npm run dev
```

Then open http://localhost:5173/science-played/. `npm run build` writes `dist/`. `lab/` and `refs/` are served as they are, and copied into `dist/` at build time.

## Design
All settled decisions are in [GAME_DESIGN.md](GAME_DESIGN.md). Terms are in [GLOSSARY.md](GLOSSARY.md). How the game is built and extended is in [docs/PATTERNS.md](docs/PATTERNS.md); how we work is in [docs/WORKFLOW.md](docs/WORKFLOW.md). Screenshots are in `refs/`; `refs/port/` holds the reference-vs-port comparisons and `refs/map/` the universe map.

## Code
- `src/missions/matter-1/`: the mission. `sim/` is the plain-TypeScript simulation, `game.ts` ties it to sound, toasts and state-change moments, `scene.ts` builds the 3D world, `ui/` holds the React overlays. `src/missions/matter-2/` is shaped the same way. `src/missions/index.ts` is the registry that maps a mission to its screen.
- `src/components/`: the shared win card and the veil.
- `src/data/chapters.ts`: the 5 chapters (book colours) and their missions. `src/lib/save.ts`: best stars and unlocks in localStorage; `npm test` runs its unit tests.
- `src/look/`: the shared look (post-processing, sky and fog, rocks, motes, Tardi). Read the header of `src/look/index.ts` first.
- `src/map/`: the universe map's 3D scene (`planets.ts`, `space.ts`, `layout.ts`) and its pieces. `?debug` exposes `window.__map`.
- `src/screens/`: the hash-routed screens. `src/lib/`: small shared helpers.
