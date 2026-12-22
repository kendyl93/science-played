# Science, Played

A browser puzzle game where the science is real. Each chapter is a planet on the map, and each mission is a puzzle built on real physics in a made-up setting. The concept is true and the numbers on screen are real. Time, scale and speed are compressed so it can be played.

The book *How Science Works* (DK, New Edition) inspired it and serves as its curriculum map. All art and text are original.

## Play
Live: https://kendyl93.github.io/science-played/ (deployed from `main` by a GitHub Action).

- `#/`: the universe map, the opening screen: five chapter planets in their book colours under the title. Matter is lit and shows its saved stars; the others are dim ("coming soon"). Tap Matter for its missions. Corner controls: a sound toggle, Credits and reset progress.
- `#/matter/1`: Matter, mission 1, **Into the states of matter**, playable. Heat and cool argon from 84 K to about 21,000 K to get Tardi the tardigrade to the exit door. Arrow keys, ↓ to curl into a tun, E for levers; touch pads on phones. Add `?debug` to the URL to expose the game as `window.__m1`.
- `#/matter/2`: Matter, mission 2, **Into the atom**, on the planet view once Matter 1 is finished. One continuous dive from a moss water drop, through its skin and tumbling water molecules, to a hydrogen atom (real sizes, a scale counter), a fall through its electron cloud, then forge neon: fly out, find and carry protons, neutrons, alpha particles and electrons into the nucleus and the orbitals. A goal line and a soft pointer say what is next. A card shows at every new element, and the neon glow opens the exit. Keys: W/S or ↑/↓ fly forward and back, A/D or ←/→ strafe, Space up, Shift down, drag to look, wheel to zoom, Q/E flip the charge, T tun, R let go; on a phone, a joystick under the left thumb, drag on the right to look, ▲▼ for up and down; tap to fly also works. Add `?debug` to expose `window.__m2` (`window.__m2.playThrough()` plays the whole run).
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
- `src/components/`: the shared win card, the veil, the sound toggle and the credits panel.
- `src/lib/audio/`: the shared sound kit (recorded music and effects, one remembered mute). `public/audio/` holds the built files; `scripts/build-audio.py` makes them from sources that are not in the repo. Matter 1 plays "And Then We Rest", Matter 2 "Penumbra" and "Unraveling"; every effect is recorded, none is generated. Music and effects are credited in [CREDITS.md](CREDITS.md). `?debug` exposes `window.__sound`.
- `src/data/chapters.ts`: the 5 chapters (book colours) and their missions. `src/lib/save.ts`: best stars and unlocks in localStorage; `npm test` runs its unit tests.
- `src/look/`: the shared look (post-processing, sky and fog, rocks, motes, Tardi). Read the header of `src/look/index.ts` first.
- `src/map/`: the universe map's 3D scene (`planets.ts`, `space.ts`, `layout.ts`) and its pieces. `?debug` exposes `window.__map`.
- `src/screens/`: the hash-routed screens. `src/lib/`: small shared helpers.
