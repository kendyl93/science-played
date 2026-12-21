# How we build

The loop that built the menu (2026-12-21) and that each new mission follows: grill, plan, build in threads, review.

## 1. Grill

A new mission or feature starts in its own grilling thread.
- Work in rounds. Each question is numbered, with lettered options and a recommended answer. The user replies compactly: `q1. a, q2. c`.
- Show visual choices (map styles, layouts, looks) as rendered mockups, never as prose.
- Challenge a plan when a better one exists, before settling it.
- Write the decisions into GAME_DESIGN.md, removing whatever they replace. New terms go into GLOSSARY.md.

## 2. Plan

Split the work into sessions. Each one ends playable, tested and pushed. Write the plan into GAME_DESIGN.md.

## 3. Build in threads

- One T3 thread per session, in the T3 project "Science, Played". Title: `Science Played · <job> · <detail>`, where the job is grill, implement, review or polish.
- Run sessions one after another: every thread works in the same checkout on `main`, and each push deploys.
- Model: Sonnet 5.5 at high effort; xhigh for visual work (porting a mission, the map, a planet view, a new mission's look). Not the most expensive models.
- The parent thread keeps the status board. It launches a session, reads its result, looks at the screenshots, tells the user what to judge, then launches the next.

### Brief template

Each thread starts with no history, so the brief carries everything:
1. **Context:** the repo path, the live URL, and that a push to `main` deploys.
2. **Read first:** GAME_DESIGN.md (name the sections), GLOSSARY.md, [PATTERNS.md](PATTERNS.md), and the exact `src/` paths it builds on.
3. **Goal:** numbered, each item an observable behaviour, ending with "update GAME_DESIGN.md, commit, push, wait for the deploy, check live".
4. **Rules:** what is out of scope; finished missions are never called prototypes; the commit trailer `Co-Authored-By: <model> <noreply@anthropic.com>`.
5. **Final reply:** what works, how it was checked (scripted or by hand), screenshot paths, anything unsure visually, and the commit.

## 4. Review

The user plays the live site (on the iPhone where possible) and replies with notes. Polish notes are batched into one thread rather than one thread per note.
