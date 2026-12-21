# Science, Played

A browser puzzle game where the science is real. Each chapter is a planet on the map, and each mission is a puzzle built on real physics in a made-up setting. The concept is true and the numbers on screen are real. Time, scale and speed are compressed so it can be played.

The book *How Science Works* (DK, New Edition) inspired it and serves as its curriculum map. All art and text are original.

## Play
Live: https://kendyl93.github.io/science-played/ (deployed from `main` by a GitHub Action).

- `#/`: the map (placeholder for now).
- `#/matter/1`: Matter, mission 1, **Tardi's crossing** (placeholder that links to the playable build below until the port lands).
- [`lab/matter-1-vanilla.html`](https://kendyl93.github.io/science-played/lab/matter-1-vanilla.html): the playable Tardi's crossing. Heat and cool argon from 84 K to about 21,000 K to get Tardi the tardigrade to the exit. Arrow keys, ↓ to curl into a tun, E for levers.
- `lab/look-glow.html`: the approved art direction (look test).
- `lab/argon-sandbox.html`: the first physics sandbox (a box of argon atoms).

Run it locally (Node 24):

```
npm install
npm run dev
```

Then open http://localhost:5173/science-played/. `npm run build` writes `dist/`. `lab/` and `refs/` are served as they are, and copied into `dist/` at build time.

## Design
All settled decisions and the build plan are in [GAME_DESIGN.md](GAME_DESIGN.md). Terms are in [GLOSSARY.md](GLOSSARY.md). Screenshots are in `refs/`.
