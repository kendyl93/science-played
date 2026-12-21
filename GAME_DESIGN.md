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
- **Tech:** Three.js (React Three Fiber in the real build), running in the browser, so it works on a MacBook and on an iPhone as a link.
- **Look:** a detailed, atmospheric micro-world (approved 2026-12-21; it replaced the toy diorama, which the user rejected). Reference build: `prototype-look-glow.html`. Slopwater (games.tslop.org/slopwater) is the quality bar.
  - **The rendering approach stays the same in every mission:**
    - Rocks and terrain that look truly 3D.
    - Depth layers with things moving far behind.
    - Floating motes and particles that make the space feel deep.
    - Light effects such as lightning, light shafts, glow and caustics.
    - Fog, bloom, vignette and grain.
  - **The theme changes per mission:** setting, palette and mood are picked to fit that mission's science. Matter level 1 is dark navy and teal, like a seabed. Other missions may look completely different. The user likes the details more than this particular palette.
  - Gameplay readability stays: the book's state colours, labels, zoom bubbles and sound.
- **Tardi's model:** translucent and segmented, with 8 clawed legs and glowing cells inside, built in code (in `prototype-look-glow.html`). A text-to-3D tool (Meshy or Tripo) stays an option.
- **Camera:** side view (2.5D cutaway), rendered in 3D.
- **Map:** a zoom map ordered by scale (galaxy → planet → human → molecule → atom → quark).
- **Heroes:** each chapter (Matter, Planet, Machines…) gets its own hero, chosen because its real traits fit that chapter's science. Matter = **Tardi the tardigrade** (survives extremes, curls into a "tun", tuns drift on wind).
- **Mission rule:** the hero has abilities that help it pass. Misusing them, or misreading the science, gets it hurt. Every mission is a puzzle that needs thinking, and fun comes first.
- **Scoring:** no game over. Knockback only, and stars by hits: ★★★ for 0–2 hits, ★★ for up to 10, ★ for finishing.
- **Matter level 1 puzzle:** melt the crystal wall → freeze the pool flat into a floor → boil it and ride the convection column as a tun → heat to plasma, which conducts electricity and opens the exit door → dodge the shocks or cool it down.

## Prototypes
- `prototype-transforming-matter.html`: heat a box of argon (engine and visual test).
- `prototype-tardi-level1.html`: Tardi puzzle room (artifact https://claude.ai/artifact/HeJfY7f2QYus1M8q8MK7yU). Glowing look applied 2026-12-21 (step 1 of 3). State-change moments and lever lockout added. Step 2: wet liquid, tighter camera on Tardi. Step 3: iPhone test.
- `prototype-look-glow.html`: the approved look test (artifact https://claude.ai/artifact/CaZKqntNGNqNbrCpAVjWi6). Weak spots: the liquid looks like beads, the start ledge is boxy, Tardi is small on desktop, and it has not been tested on a real iPhone.

## Later
Sound polish, a save system, the world map, the next chapters.
