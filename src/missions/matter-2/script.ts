import type { Matter2Game } from './game'

/** What a scripted run saw, for a check to read. */
export interface Report {
  intro: { mode: string; stops: number[]; secs: number }
  /** the element changes in order, and the cards and chips that showed for them */
  moments: string[]
  cards: string[]
  chips: string[]
  /** seconds from the neon win to the exit opening, and from the flight to the win card */
  exitOpenSecs: number
  finishSecs: number
  result: { slips: number; stars: number; secs: number } | null
  reward: { mission: string; from: number; to: number } | null
}

/** called at each stage with its name, while the game is showing it: a script can take a screenshot there */
export type Pause = (stage: string) => Promise<void>

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** wait (in real time, so the stage keeps drawing) until `done`; throws after `ms` */
async function until(done: () => boolean, ms: number, what: string): Promise<number> {
  const t = performance.now()
  while (!done()) {
    if (performance.now() - t > ms) throw new Error('scripted run timed out waiting for ' + what)
    await sleep(40)
  }
  return (performance.now() - t) / 1000
}

/**
 * Plays Into the atom from the first frame to the win card, through the same doors a person uses: the dive (watched, not held), the
 * forge by the bot (the charge flip, the tun, tap to fly), every element's card or chip, the neon card, the exit, and the
 * win. It runs in real time (the cards, the glow and the exit have their own clocks); `pause` is called at each stage.
 * `window.__m2.playThrough()` with `?debug`. It stops at the win card; "Back to map" is the player's (or the script's) next click.
 */
export async function playThrough(g: Matter2Game, pause: Pause = async () => {}): Promise<Report> {
  const intro = g.drive.intro
  const report: Report = { intro: { mode: intro.mode, stops: [], secs: 0 }, moments: [], cards: [], chips: [], exitOpenSecs: 0, finishSecs: 0, result: null, reward: null }

  // the dive: one continuous move. Watch it run (the full intro), pausing where each beat is on screen; or let the 3 s version run
  const t0 = performance.now()
  if (intro.mode === 'full') {
    const beats: [number, string][] = [[1.6, 'intro-drop'], [4.8, 'intro-skin'], [8.6, 'intro-water'], [12.4, 'intro-hydrogen'], [14.6, 'intro-burst'], [18, 'fall-a'], [21.5, 'fall-b']]
    for (const [at, name] of beats) {
      await until(() => intro.done || (intro.phase === 'zoom' ? intro.t : 13.6 + intro.u * 9.5) >= at, 30000, 'the dive to reach ' + name)
      if (intro.done) break
      // the cards that were on screen: 0 the drop, 1 the molecule, 2 the atom
      const c = intro.card ? intro.card.index : null
      if (c !== null && report.intro.stops[report.intro.stops.length - 1] !== c) report.intro.stops.push(c)
      await pause(name)
    }
  } else await pause('intro-short')
  await until(() => intro.done, 30000, 'the intro to end')
  report.intro.secs = Math.round((performance.now() - t0) / 100) / 10
  await sleep(500)
  await pause('hydrogen')

  // every element change: a full card at He, C and Ne, a chip at Be and O
  for (const z of [2, 4, 6, 8]) {
    g.bot.forgeNeon((f) => f.protons >= z)
    if (z === 2 || z === 6) {
      await until(() => {
        const c = g.cards.current.get()
        return c?.type === 'moment' && c.moment.z === z
      }, 15000, 'the card for ' + z)
      await pause('card-' + g.momentLog[g.momentLog.length - 1].symbol)
      await sleep(400)
      g.dismissCard()
    } else {
      await until(() => g.chip.get().on && g.chip.get().text.startsWith(g.momentLog[g.momentLog.length - 1].symbol), 3000, 'the chip for ' + z)
      report.chips.push(g.chip.get().text)
      await pause('chip-' + g.momentLog[g.momentLog.length - 1].symbol)
      await sleep(2500)
    }
  }

  // neon: the Ne card, the glow, the neon card, the exit, the flight, the win
  g.bot.forgeNeon()
  await until(() => g.cards.current.get()?.type === 'moment', 3000, 'the Ne card')
  await pause('card-Ne')
  await sleep(2800)
  await until(() => g.cards.current.get()?.type === 'finale', 6000, 'the neon card')
  await pause('neon-card')
  await sleep(600)
  g.dismissCard()
  report.exitOpenSecs = await until(() => g.drive.finale.state === 'open' && g.drive.finale.open > 0.95, 10000, 'the exit to open')
  await pause('neon-exit')
  g.flyToExit()
  report.finishSecs = await until(() => g.result.get() !== null, 30000, 'the win card')
  await pause('win')

  report.moments = g.momentLog.map((m) => m.symbol)
  report.cards = g.cards.log.map((c) => (c.type === 'moment' ? 'moment:' + c.moment.symbol : c.type === 'bounce' ? 'bounce:' + c.kind : c.type))
  report.result = g.result.get()
  report.reward = g.reward
  return report
}
