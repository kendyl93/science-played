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
- **Genre and camera per mission (2026-12-21):** each mission may change genre and camera to fit its science. Matter 1 is a side view (2.5D cutaway) platformer rendered in 3D; Matter 2 is a puzzle in a 3/4 view that orbits the atom.
- **Chapters (provisional, can change once missions are built):** the book's 5 sections: Matter, Energy and Forces, Life, Space, Earth. Each mission packs several of the book's lessons, the way Into the states of matter packs Solids, Liquids, Gases, Strange states and Transforming matter. Which lessons go into which mission is decided one mission at a time, not up front. Terms are in [GLOSSARY.md](GLOSSARY.md).
- **Heroes:** each chapter gets its own hero, chosen because its real traits fit that chapter's science. Matter = **Tardi the tardigrade** (survives extremes, curls into a "tun", tuns drift on wind). The other 4 heroes are still open.
- **Menu = the map (replaces the scale-zoom map):**
  - The game opens straight onto a universe map of 5 chapter planets, with the game title over it until the first tap.
  - Built in Three.js with the mission look (glowing 3D planets, depth layers, motes, bloom, grain). Each planet is tinted in its book colour: Matter teal, Energy and Forces red, Life blue, Space orange, Earth purple.
  - Planets without missions yet show dim, with "coming soon".
  - Tapping a planet flies the camera down onto it. Missions are stops on a path across its surface, each showing its stars (★–★★★), a lock, or "play".
  - The chapter's hero walks along the path to the mission you pick (Tardi on Matter).
  - The win card has "Back to map". The planet view then plays the stars landing and the next mission unlocking.
- **Unlocks and saving:** finishing a mission with any number of stars unlocks the next one in its chapter. The first mission of each chapter is open. Best stars per mission are saved in localStorage, and a reset button sits on the map.
- **Mission names:** "Into the …", tied to the chapter. Matter 1 is **Into the states of matter** (renamed from "Tardi's crossing" on 2026-12-22). Matter 2 is **Into the atom**.
- **Matter's atom arc (2026-12-21):** the book's pp. 24–33 become three missions. Matter 2 *Into the atom* (pp. 24–25) is designed below. Quarks and the four forces (pp. 26–27), waves and particles and the quantum world (pp. 28–31) and the particle accelerator (pp. 32–33) go to Matter 3 and 4, each grilled in its own thread, along with what to cut from those pages.
- **Mission rule:** the hero has abilities that help it pass. Misusing them, or misreading the science, gets it hurt. Every mission is a puzzle that needs thinking, and fun comes first.
- **Scoring:** no game over. Knockback only, and stars by hits: ★★★ for 0–2 hits, ★★ for up to 10, ★ for finishing. Matter 2 counts **slips** (bounces + hits) against the same thresholds, because its hits are rare.
- **Matter 1 puzzle (Into the states of matter):** melt the crystal wall → freeze the pool flat into a floor → boil it and ride the convection column as a tun → heat to plasma, which conducts electricity and opens the exit door → dodge the shocks or cool it down.


## Matter 2: Into the atom (grilled 2026-12-21; all three build sessions done 2026-12-22, `built: true`)
- **Lessons:** Inside an atom (p. 24–25): protons, neutrons and electrons; the atom is 99% empty space; orbitals are regions where an electron is likely to be (s spheres, p dumbbells, 2 electrons each, filled from the nucleus out); the atomic number (protons) decides the element; atom sizes in picometres. The strong force gets one line ("it grips the nucleus"); no quarks.
- **Hero:** Tardi, shrunk. The shrink is the one fictional step; a scale bar shows the real sizes.
- **Zoom intro:** Tardi sits in a moss water drop. The player pinches or scrolls to zoom: drop (1 mm) → H₂O molecule (0.3 nm) → hydrogen atom (0.1 nm), a small card with the real size at each stop. Tardi lands in the electron cloud and drifts down through fog that thins to nothing (99% empty), then sees the tiny nucleus far away. Full on the first run; after that a 3 s version skippable with a tap; Restart skips it.
- **Genre:** atom forge, a puzzle. Start in hydrogen (1 p, 1 e) and forge to neon.
  - **Checkpoint He:** particle by particle: 1 proton, 2 neutrons, 1 electron.
  - **Then alpha particles** (2 p + 2 n stuck together) drift past; catching one adds two elements at once: He → Be → C → O → Ne (how stars really build carbon and neon).
  - Electrons go into orbitals: 1s, 2s, then the three 2p dumbbells.
  - **Finale:** neon fills every orbital, so it is stable; it glows its real red-orange, and the glow opens the exit. About 16 deliveries in all.
- **Tardi's abilities:**
  - **Charge flip (+ / – / off),** one at a time, the others visibly locked out. Tardi at – pulls protons and alphas; at + pulls electrons. Neutrons ignore charge, so Tardi shoves them by hand.
  - **Carry and release** one particle at a time, at the nucleus or into an orbital.
  - **Tun:** curl up to ride out a blast unhurt, but no moving while curled.
- **Controls:** tap to fly (tap a particle or orbital and Tardi flies there; click or WASD on desktop). Two big buttons for the charge flip and the tun. Drag to orbit the camera.
- **Camera:** a 3/4 view that slowly turns around the atom; drag to orbit. All three p-orbitals stay readable.
- **Mistakes (most don't hurt Tardi):**
  - **Bounces** (the atom reacts, Tardi is fine, time is lost): a proton onto protons with no neutron between pings away (like charges repel) and drifts off; a third electron into a full orbital spins off; an electron dropped into a higher orbital while a lower one has room falls down by itself and flashes out light. The first time each happens: a slow-down card with one sentence on why; after that a chip.
  - **Hits** (rare, Tardi misusing its power): holding a particle with Tardi's own charge throws Tardi away; a heavy stray alpha crossing Tardi when it is not curled in a tun.
  - Stars count slips: bounces + hits.
- **Moment cards** on every element change (H → He → Be → C → O → Ne): the real atomic number and mass number ("C · 6 protons · mass 12"), the real atom size in picometres, a before → after nucleus, and one sentence ("6 protons make it carbon, whatever else changes"). Neon gets a final card: "full orbitals = stable", glowing its real colour.
- **Look (picked 2026-12-21: mockup C's dust with B's colours):** orbitals as probability dust (speckled clouds dense in the middle, thin at the edges), coloured per orbital: gold s, blue and violet p. Dark warm amber and copper haze, light falling through like a cathedral, lots of empty void, nucleus with blue protons (a "+" on each) and red neutrons, faint distant atoms behind. Mockups: `lab/atom-look-a.html` (probability nebula), `lab/atom-look-b.html` (glass lobes, source of the colours), `lab/atom-look-c.html` (amber cathedral, source of the dust and the setting).
- **Build plan (2026-12-22):** one thread per session, run one after another on `main` (see [docs/WORKFLOW.md](docs/WORKFLOW.md)). Each ends playable, tested and pushed.
  1. **Done 2026-12-22. Groundwork and the atom scene** (visual): rename Matter 1 to Into the states of matter; close the gaps in [docs/PATTERNS.md](docs/PATTERNS.md) (mission registry, shared win card); `#/matter/2` shows the atom in the picked look with the 3/4 orbit camera, drag to orbit, Tardi floating. `matter-2` stays `built: false`.
  2. **Done 2026-12-22. The forge** (rules and play): `sim/` with unit tests (charge flip and lockout, tap to fly, carry and release, tun, nucleus and orbital rules, bounces, hits, slips, element changes, alpha particles from helium on, neon win), HUD, keyboard and touch. Playable from hydrogen without the intro. Settled while building: the charge flip (–, off, +) is one setting and the tun the other, so the two lock each other out; an electron falls only to a lower energy level (1s, 2s, then the 2p together), so the three 2p never push each other; a fourth bounce, "one electron for each proton", turns away an extra electron; and the supply only brings what the atom can still use (no third neutron, no alpha past neon), so no run can dead-end.
  3. **Done 2026-12-22. Intro, moments and finale** (visual): the zoom intro and its replay rules, the element moment cards, the neon glow opening the exit, the win card, the save and the reward; `built: true`. Settled while building:
     - **One card slot** for bounce cards, moment cards and the neon card (`sim/cards.ts`): a new card waits (the latest only) while the one up is younger than 2.5 s, then replaces it. A key, a tap or "Got it" closes a card once it has been up 0.35 s. Moment cards slow the game like bounce cards do. At the neon win the Ne card shows first and the "full orbitals = stable" card follows it.
     - **Moment card numbers:** the atomic number is the proton count and the mass number is protons plus neutrons of the nucleus as built at that moment, so a run can show He with mass 3 or Be with mass 8 (real nuclei; helium-3, beryllium-8). The before nucleus is the one the placed proton or alpha particle came from. Sizes in pm across are twice the Clementi, Raimondi and Reinhardt (1967) radii (H 106, He 62, Be 224, C 134, O 96, Ne 76), one source for every element; source named in `sim/moments.ts`.
     - **Intro replay:** the first run is the full intro (the zoom holds at each stop until a fresh gesture, after a 0.9 s dwell; Skip intro shown); it is remembered in the save (`SaveData.seen`, key `matter-2:intro`, cleared by the reset control) once it ends or is skipped. After that a 3 s version a tap or any key skips; reduced motion always gets the short one; Restart and Play again skip it. Restarting in the middle of a first intro does not count it as seen.
     - **Zoom:** a held button (or Space, Enter, W, up arrow, +), a scroll or a pinch, always forward. Real sizes at the stops: drop about 1 mm, H₂O about 0.3 nm, hydrogen about 0.1 nm (106 pm). A scale bar (1, 2 or 5 times a power of ten) shows the real size throughout the intro; in play it is hidden, because play's atoms are not drawn to scale. The nucleus is "about 60,000 times narrower than the atom" (hydrogen: 106 pm against a proton's 1.7 fm).
     - **Finale:** neon completes → the rules stop, the glow rises over 2.8 s (the whole atom washes to a red-orange, bloom lifts, light floods the haze), the neon card at 0.9 s, an exit gate (a ring of light, one of the eight diagonal gaps, chosen far from Tardi and clear of the nucleus on screen) opens from 3.2 s over 1.3 s; a tap or flying into it ends the mission, the win card follows, the stars are saved, and "Back to map" queues the one-time planet reward.
     - **Sound reused from Matter 1** (`Sound`): a chime at moment cards, a click at chips, a thud on hits, the door tones when the exit opens, the win chime, and a low hum while the neon glows (`Sound.drone`, a new method Matter 1 never calls). A Sound on/off button sits with Planet and Restart.
  4. **Review:** the user plays the live site; polish notes go into one thread.

## Builds
How the pieces are built, and how to add more, is in [docs/PATTERNS.md](docs/PATTERNS.md). Detail per step is in the git log.
- **The app** (Vite + React + TypeScript + React Three Fiber): live at https://kendyl93.github.io/science-played/.
  - `src/missions/matter-1/`: Matter mission 1, Into the states of matter, at `#/matter/1`.
  - `src/missions/index.ts`: the mission registry (mission id → lazy-loaded screen). `MissionScreen` reads it, so a new mission is one line there.
  - `src/components/WinCard.tsx`: the shared win card (hero's name, chapter, stars, a line from the mission). Matter 1 uses it.
  - `src/missions/matter-2/`: Matter mission 2, Into the atom, at `#/matter/2` (`built: true`: the planet view shows it playable once Matter 1 is finished, and the chapter count is out of 6 stars). Session 1 shows the carbon atom in the picked look (orbital dust, nucleus, electrons, amber haze and beams, distant atoms, Tardi) with a 3/4 camera that turns slowly and orbits on drag (`orbit.ts`). `?debug` exposes `window.__m2`.
  - Session 2 made it playable (`sim/forge.ts` the rules, `sim/pick.ts` tap picking, `sim/bot.ts` a scripted player, `texts.ts` the card and toast sentences, `ui/Hud.tsx`, `ui/Labels.tsx`): the win shows the shared win card. Orbital dust has a per-cloud `uGain` (dim empty, full with two electrons; s boosted).
  - Session 3 added the zoom intro (`sim/intro.ts` the stops and replay rules, `sim/scalebar.ts`, `introScene.ts` the drop, water and hydrogen drawn in their own world, `ui/Intro.tsx`), the element moment cards and the card slot (`sim/moments.ts`, `sim/cards.ts`, `ui/Cards.tsx`), the neon finale (`sim/finale.ts`, the glow and the gate in `scene.ts`), the save of the stars and the seen flag, and `script.ts` (`window.__m2.playThrough()`: the whole run from the first frame to the win card, in real time). Small additions outside the mission: `Forge.flyToExit` (the one flight a won run allows; the forge's rules are unchanged), `uWash` in the shared point shader, `Post.setBloom` and `Post.setGrade`, `Sound.drone`, `Save.hasSeen` and `markSeen`.
  - `src/look/` gained `addCloud` (a point cloud from a sampler), `addBeams` (camera-facing light beams), `addSkyDome` (a world-fixed sky), point modes 3 to 5, and `createPost` options for grade, vignette, grain and bloom.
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
- `refs/port/`, `refs/map/`, `refs/planet/`, `refs/matter-2/`: screenshots at desktop and phone width. `src/lib/toasts.ts` is the shared toast line (it came from Matter 1).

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
The user plays Matter 2 on the live site, then one polish thread takes the notes. Things to judge by eye: the moss reads a little like grass; the first seconds of the fall are mostly amber haze; on a phone the neon exit can sit close to the nucleus on screen; the neon glow washes the nucleus and Tardi a little. Still open from before: a test on a real iPhone.

## Later
Sound polish, the other 4 heroes, the next chapters.
