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
- **Dive intro (rewritten 2026-12-22, after the first play-test):** one continuous "powers of ten" dive with no stops and no input. Tardi sits in a moss water drop; the camera pushes through the drop's skin (a ripple and a refraction), past tumbling, jiggling water molecules (the real heat motion; some stream past the camera), into a hydrogen atom, and bursts into its electron cloud with a whoosh. A big scale counter (width of the view) spins down 1 mm → 1 µm → 1 nm → 100 pm without ever holding still; the size cards (drop about 1 mm, H₂O about 0.3 nm, hydrogen about 0.1 nm) slide in over the moving dive. After the burst Tardi drifts down through the cloud toward the tiny nucleus. About 23 s on the first run (Skip intro always shown); after that a 3 s version skippable with a tap; Restart skips it.
- **Genre:** atom forge, a puzzle. Start in hydrogen (1 p, 1 e) and forge to neon.
  - **Checkpoint He:** particle by particle: 1 proton, 2 neutrons, 1 electron.
  - **Then alpha particles** (2 p + 2 n stuck together) drift past; catching one adds two elements at once: He → Be → C → O → Ne (how stars really build carbon and neon).
  - Electrons go into orbitals: 1s, 2s, then the three 2p dumbbells.
  - **Finale:** neon fills every orbital, so it is stable; it glows its real red-orange, and the glow opens the exit. About 16 deliveries in all.
- **Tardi's abilities:**
  - **Charge flip (+ / – / off),** one at a time, the others visibly locked out. Tardi at – pulls protons and alphas; at + pulls electrons. Neutrons ignore charge, so Tardi shoves them by hand.
  - **Carry and release** one particle at a time, at the nucleus or into an orbital.
  - **Tun:** curl up to ride out a blast unhurt, but no moving while curled.
- **Controls (rewritten 2026-12-22):** a swimming feel in 3D. W/S (or up/down arrow) fly forward and back along the way the view looks (pitch included), A/D (or left/right arrow) strafe left and right (not turn), Space goes up, Shift goes down, drag with the mouse turns the view (right looks right, up looks up), the wheel moves the camera closer or back. Q and E flip the charge to – and +, T curls into the tun, **R lets go** (it was Space). Tap to fly stays as an extra, and a tap is never confused with a look-drag: a press that barely moves is a tap. On a phone: a virtual joystick under the left thumb (it appears wherever the thumb lands on the left half), drag on the right half to look, ▲ ▼ buttons for up and down, and the two big buttons. The on-screen key hints show the keys on a keyboard and the gestures on a touch screen.
- **Camera (rewritten 2026-12-22):** a follow camera behind and a little above Tardi that trails it smoothly (`follow.ts`); the old orbit camera is gone. Near the nucleus or an orbital it pulls back and takes the thing in, so the player sees what they drop into; while carrying something near where it goes, or flying to a place, the view swings to face it (paused for 1.4 s after the player turns the view). It never sits closer than 2.7 to the nucleus.
- **No camping (2026-12-22):** the charge reaches only 2.5 Tardi-lengths (3.5 units), and free particles no longer drift in to the nucleus. They wander slowly in the outer electron cloud and the void beyond (radius 9.2 to 14), so the player has to fly out and find them. Supply rules hold: never more than the atom needs of what cannot be undone, and always something needed in reach (a needed particle is in play within a second, never a dead end).
- **Guidance (2026-12-22):** one goal line at the top, from the state of the atom ("Next: find a neutron (touch it)", "Next: find a proton (charge –)", "Bring it to the nucleus", "Drop the electron into 2s", "A lone proton bounces: let it go and find a neutron first", "Neon is made. Fly into the exit"), plus a soft pointer: a ring on the nearest particle the atom needs (or the nucleus, the orbital to drop into, the exit) when it is in sight, and an arrow at the edge of the screen toward it when it is not. First run only, four short hints, one at a time as the player reaches each step: fly, flip the charge to catch, bring it to the nucleus, drop an electron into an orbital. A hint ends when its step is done, when closed with "Got it", or after 30 s; seen hints are remembered in the save (`matter-2:hint:<id>`) and cleared by Reset progress. A Restart in the middle does not count one as seen.
- **Electron sign (2026-12-22):** an electron shows a "–" everywhere it is drawn (free, carried, in an orbital, on the HUD, labels and cards), as a proton has its "+": a gold disc with a white minus in the scene (`SHAPE==4` in the point shader), a round badge in the overlays.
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
     - **Intro replay:** the first run is the full dive (about 23 s, no stops; Skip intro and Escape always end it); it is remembered in the save (`SaveData.seen`, key `matter-2:intro`, cleared by the reset control) once it ends or is skipped. After that a 3 s version a tap or any key skips; reduced motion always gets the short one; Restart and Play again skip it.
     - **Dive and sizes:** real sizes at the cards: drop about 1 mm, H₂O about 0.3 nm, hydrogen about 0.1 nm (106 pm). The counter reads the width of the view from the first frame to the atom (monotone keyframes in `sim/intro.ts`, so it never stops); a scale bar (1, 2 or 5 times a power of ten) shows the real size throughout the intro; in play it is hidden, because play's atoms are not drawn to scale. The nucleus is "about 60,000 times narrower than the atom" (hydrogen: 106 pm against a proton's 1.7 fm).
     - **Finale:** neon completes → the rules stop, the glow rises over 2.8 s (the whole atom washes to a red-orange, bloom lifts, light floods the haze), the neon card at 0.9 s, an exit gate (a ring of light, one of the eight diagonal gaps, chosen far from Tardi and clear of the nucleus on screen) opens from 3.2 s over 1.3 s; a tap or flying into it ends the mission, the win card follows, the stars are saved, and "Back to map" queues the one-time planet reward.
     - **Sound (replaced 2026-12-22): recorded, never generated.** The user finds code-made sound artificial, so Matter 2, the map, the planet view and the shared win card play recorded music and effects through one shared kit (`src/lib/audio/`); Matter 2 no longer uses Matter 1's `Sound`. Matter 1 keeps its own synthesised `Sound` until its own audio pass.
       - **Music:** "Penumbra" by Scott Buckley (CC BY 4.0) during play; when neon is made it crossfades (4.5 s) into "Unraveling" by Scott Buckley (CC BY 4.0). 128 kbps AAC, streamed, never decoded whole, looped with a 5 s crossfade (two copies, equal-power), loaded only after the first tap, and quiet (well under the effects). A restart goes back to Penumbra.
       - **Effects:** Kenney's CC0 Interface Sounds, Sci-fi Sounds and RPG Audio packs, and CC0 Freesound clips (kalimba and glockenspiel notes, a singing bowl, a harp glissando, a muffled thud, a boing, a soft whoosh, an underwater recording). Soft and warm, played at their own pitch: the element chime is one kalimba note climbing a pentatonic ladder from helium to neon, carbon adds a singing-bowl swell, the neon win a deeper swell and a harp.
       - **Every interaction has a sound:** the swim (speed-driven loop), catching (a different sound for proton, neutron, electron, alpha), releasing, the charge flip (rises for +, falls for –, a muted tock for off), a nucleon sticking, an electron settling, a bounce (a boing, its pitch says why), a hit (a dull thud), the tun curling and uncurling, the locked flip (a soft no), the dive (whoosh, a ripple at the drop's skin, a touch for each size card, the burst), the goal line and each hint appearing, cards opening and closing, the buttons, the exit opening, the win card and a climbing note per star, and a soft hum that grows near the nucleus and lifts with the neon glow.
       - **Mute:** one toggle for music and effects, remembered in `localStorage` (`science-played:sound`; a progress reset leaves it alone). On the map (corner), on the planet view (top right) and in Matter 2's HUD. Matter 1's own Sound button is separate.
       - **Credits:** `CREDITS.md` has the exact CC BY lines and the source of every file; the map's Credits button shows the music lines and the effect sources.
  4. **Review:** the user plays the live site; polish notes go into one thread.

## Builds
How the pieces are built, and how to add more, is in [docs/PATTERNS.md](docs/PATTERNS.md). Detail per step is in the git log.
- **The app** (Vite + React + TypeScript + React Three Fiber): live at https://kendyl93.github.io/science-played/.
  - `src/missions/matter-1/`: Matter mission 1, Into the states of matter, at `#/matter/1`.
  - `src/missions/index.ts`: the mission registry (mission id → lazy-loaded screen). `MissionScreen` reads it, so a new mission is one line there.
  - `src/components/WinCard.tsx`: the shared win card (hero's name, chapter, stars, a line from the mission). Matter 1 uses it.
  - `src/missions/matter-2/`: Matter mission 2, Into the atom, at `#/matter/2` (`built: true`: the planet view shows it playable once Matter 1 is finished, and the chapter count is out of 6 stars). Session 1 shows the carbon atom in the picked look (orbital dust, nucleus, electrons, amber haze and beams, distant atoms, Tardi). `?debug` exposes `window.__m2`.
  - Session 2 made it playable (`sim/forge.ts` the rules, `sim/pick.ts` tap picking, `sim/bot.ts` a scripted player, `texts.ts` the card and toast sentences, `ui/Hud.tsx`, `ui/Labels.tsx`): the win shows the shared win card. Orbital dust has a per-cloud `uGain` (dim empty, full with two electrons; s boosted).
  - Session 3 added the zoom intro (`sim/intro.ts` the stops and replay rules, `sim/scalebar.ts`, `introScene.ts` the drop, water and hydrogen drawn in their own world, `ui/Intro.tsx`), the element moment cards and the card slot (`sim/moments.ts`, `sim/cards.ts`, `ui/Cards.tsx`), the neon finale (`sim/finale.ts`, the glow and the gate in `scene.ts`), the save of the stars and the seen flag, and `script.ts` (`window.__m2.playThrough()`: the whole run from the first frame to the win card, in real time). Small additions outside the mission: `Forge.flyToExit` (the one flight a won run allows; the forge's rules are unchanged), `uWash` in the shared point shader, `Post.setBloom` and `Post.setGrade`, `Sound.drone`, `Save.hasSeen` and `markSeen`.
  - Polish thread 1 (2026-12-22, after the first play-test): the follow camera (`follow.ts`, replacing `orbit.ts`), keyboard and touch controls (`Matter2.tsx`, `Stage.tsx`, `ui/Pad.tsx`), the goal line, hints and soft pointer (`sim/guide.ts`, `sim/hints.ts`, `sim/edge.ts`, `ui/Guide.tsx`), wandering supply and the short charge pull (`sim/forge.ts`), ray-picking of orbitals (`sim/pick.ts`), the electron minus (`ui/Electrons.tsx`, point shape 4), and the continuous dive (`sim/intro.ts`, `introScene.ts`: real moss as leafy shoots, a rippling skin, tumbling water, the burst with streaks; `ui/Intro.tsx`: the counter and sliding cards). Small additions outside the mission: `Post.setRipple` (off by default), point shape 4, `Sound.whoosh`.
  - Audio thread (2026-12-22): recorded sound replaces the synthesised kind in Matter 2, the map, the planet view and the shared win card. `src/lib/audio/` is the kit (`catalog.ts` the cues and files, `kit.ts` the playing, loops and log, `music.ts` the streamed music, `crossfade.ts` the loop maths, `prefs.ts` the mute); `src/missions/matter-2/soundMap.ts` and `audio.ts` map the rules' events to cues; `src/planet/sfx.ts` the planet view's; `scripts/build-audio.py` builds `public/audio/` (31 effects, 416 KB, and two 7 MB tracks) from sources that are not committed; `CREDITS.md`, `components/Credits.tsx`, `components/SoundToggle.tsx`. `?debug` exposes `window.__sound` (`cues`, `heard()`, `music.current`). Outside the mission: `WinCard` takes an optional `sound`, `PlanetController` takes optional `step`, `tap` and `locked` sounds. Matter 1's `audio.ts` is unchanged.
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
The user listens to the live site (nothing in the new sound could be heard while building it): the balance of music against effects, and which effects feel off (the whoosh, the boing, the footsteps on the planet view, the swim loop, the hum, which sits very low and may vanish on a phone speaker). A second audio pass for Matter 1 comes after. The user also plays the polished Matter 2 on the live site. Things to judge by eye: how the follow camera feels (the aim assist while carrying, the pull-back near the nucleus, the strafe on A/D); whether finding particles in the void is fun or a chore on a phone; the burst and the sound of the whoosh; the neon exit can sit close to the nucleus on screen on a phone; the neon glow washes the nucleus and Tardi a little. Still open from before: a test on a real iPhone.

## Later
Matter 1's audio pass on the shared kit, sound polish, the other 4 heroes, the next chapters.
