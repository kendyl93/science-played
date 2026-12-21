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
How the pieces are built, and how to add more, is in [docs/PATTERNS.md](docs/PATTERNS.md). Detail per step is in the git log.
- **The app** (Vite + React + TypeScript + React Three Fiber): live at https://kendyl93.github.io/science-played/.
  - `src/missions/matter-1/`: Matter mission 1, Tardi's crossing, at `#/matter/1`.
  - `src/map/`: the universe map at `#/`.
  - `src/planet/`: the planet view at `#/matter`.
  - `src/look/`: the shared look.
  - `src/data/chapters.ts` and `src/lib/save.ts`: the chapters and the save.
- **Planet themes on the map:**
  - Matter: a crystal world with facets, seams that glow amber where a solid starts to melt, and a lattice of atoms.
  - Energy and Forces: charred rock crossed by electric arcs.
  - Life: ocean and cloud with plankton and cell patterns.
  - Space: a banded gas giant with a storm, a ring and a moon.
  - Earth: purple strata with magma cracks.
- `lab/matter-1-vanilla.html`: the original plain Three.js Matter 1 (artifact https://claude.ai/artifact/HeJfY7f2QYus1M8q8MK7yU), kept frozen as the reference the port was checked against.
- `lab/look-glow.html`: the approved look test (artifact https://claude.ai/artifact/CaZKqntNGNqNbrCpAVjWi6).
- `lab/argon-sandbox.html`: heat a box of argon (the first engine and visual test).
- `refs/port/`, `refs/map/`, `refs/planet/`: screenshots at desktop and phone width.

## Menu build plan: done 2026-12-21
The 5 sessions were: scaffold and deploy, port Matter 1 1:1, saving, the universe map, and the planet view. Still open:
1. A test on a real iPhone (or the iOS Simulator).
2. Look notes to judge after playing:
   - The "coming soon" planets aren't very dim.
   - Glare on Matter's facets.
   - Space's moon passes close to Life's label on phones.
   - On the planet view, Tardi reads as an opaque pink grub instead of the approved translucent look.
   - The planet ground is busy, with no horizon.
   - About 2 s pass between the last star landing and the lock breaking.

## Next
Matter mission 2 (atoms and the subatomic world): grill it in its own thread, then build it following [docs/PATTERNS.md](docs/PATTERNS.md), closing the gaps listed there.

## Later
Sound polish, the other 4 heroes, the next chapters.
