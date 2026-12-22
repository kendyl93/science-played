import { afterEach, describe, expect, it } from 'vitest'
import { createSave } from '../../lib/save'
import { INTRO_SEEN, Matter2Game } from './game'

const games: Matter2Game[] = []
const make = (save = createSave(null), reduced = false) => {
  const g = new Matter2Game({ small: false, reduced, save })
  games.push(g)
  return { g, save }
}
afterEach(() => games.splice(0).forEach((g) => g.dispose()))

/** frames of 1/60 s until `done`, or `secs` pass */
const run = (g: Matter2Game, secs: number, done: () => boolean = () => false) => {
  for (let n = Math.round(secs * 60); n > 0 && !done(); n--) g.update(1 / 60)
}
/** past the intro, with the first run's welcome said */
const play = () => {
  const m = make()
  m.g.skipIntro()
  m.g.update(1 / 60)
  return m
}

describe('the intro: when it plays', () => {
  it('the first run is the full intro, and it waits for the player at each stop', () => {
    const { g } = make()
    expect(g.drive.intro.mode).toBe('full')
    run(g, 5)
    expect(g.drive.intro.phase).toBe('zoom')
    expect(g.drive.intro.stop).toBe(0)
    expect(g.introView.get()).toMatchObject({ mode: 'full', phase: 'zoom', stop: 0, skippable: true })
  })

  it('holding the zoom goes through the three stops, then Tardi falls, then play begins and the forge starts moving', () => {
    const { g } = make()
    const stops: number[] = []
    for (let n = 0; n < 60 * 60 && !g.drive.intro.done; n++) {
      // hold the zoom while it moves; let go at each stop and press again after a pause
      const i = g.drive.intro
      i.press(i.stop === null || (i.dwell > 1.2 && i.phase === 'zoom'))
      g.update(1 / 60)
      if (i.cardStop !== null && stops[stops.length - 1] !== i.cardStop) stops.push(i.cardStop)
    }
    expect(stops).toEqual([0, 1, 2])
    expect(g.drive.intro.phase).toBe('done')
    const t = g.forge.clock
    run(g, 1)
    expect(g.forge.clock).toBeGreaterThan(t)
  })

  it('the forge waits during the intro', () => {
    const { g } = make()
    run(g, 3)
    expect(g.forge.clock).toBe(0)
  })

  it('once seen it is remembered across games, and the next run is the 3 s version that a tap skips', () => {
    const { g, save } = make()
    expect(save.hasSeen(INTRO_SEEN)).toBe(false)
    g.skipIntro()
    g.update(1 / 60)
    expect(save.hasSeen(INTRO_SEEN)).toBe(true)
    const again = make(save).g
    expect(again.drive.intro.mode).toBe('short')
    run(again, 3.3)
    expect(again.drive.intro.done).toBe(true)
    const third = make(save).g
    run(third, 1)
    expect(third.drive.intro.done).toBe(false)
    third.tap(10, 10)
    expect(third.drive.intro.done).toBe(true)
  })

  it('reduced motion gets the short one on a first run', () => {
    expect(make(createSave(null), true).g.drive.intro.mode).toBe('short')
  })

  it('Restart skips the intro entirely, at any moment', () => {
    const { g } = make()
    run(g, 1)
    g.reset()
    expect(g.drive.intro.mode).toBe('none')
    expect(g.drive.intro.done).toBe(true)
    g.update(1 / 60)
    expect(g.introView.get().phase).toBe('done')
  })

  it('a restart in the middle of the first intro does not count it as seen', () => {
    const { g, save } = make()
    run(g, 1)
    g.reset()
    expect(save.hasSeen(INTRO_SEEN)).toBe(false)
  })
})

describe('the moment cards', () => {
  const stage = (g: Matter2Game, z: number) => {
    expect(g.bot.forgeNeon((f) => f.protons >= z)).toBe(false)
    expect(g.forge.protons).toBe(z)
  }

  it('full cards at helium, carbon and neon; chips at beryllium and oxygen', () => {
    const { g } = play()
    const cards = () => g.cards.log.map((c) => (c.type === 'moment' ? c.moment.symbol : c.type))
    stage(g, 2)
    expect(cards()).toEqual(['He'])
    stage(g, 4)
    expect(g.chip.get()).toMatchObject({ on: true })
    expect(g.chip.get().text).toMatch(/^Be · 4 protons · mass \d+ · 224 pm across$/)
    expect(cards()).toEqual(['He'])
    run(g, 3)
    stage(g, 6)
    run(g, 3)
    expect(cards()).toEqual(['He', 'C'])
    stage(g, 8)
    expect(g.chip.get().text).toMatch(/^O · 8 protons/)
    expect(cards()).toEqual(['He', 'C'])
    run(g, 3)
    stage(g, 10)
    run(g, 3)
    expect(g.momentLog.map((m) => m.symbol)).toEqual(['He', 'Be', 'C', 'O', 'Ne'])
    expect(cards()).toContain('Ne')
  })

  it('a card says the real numbers, the real size, and what the nucleus was before', () => {
    const { g } = play()
    stage(g, 2)
    stage(g, 4)
    stage(g, 6)
    const c = g.momentLog[2]
    expect(c).toMatchObject({ z: 6, symbol: 'C', name: 'Carbon', pm: 134 })
    expect(c.mass).toBe(c.to.protons + c.to.neutrons)
    // carbon is reached by an alpha particle: two protons and two neutrons more than beryllium
    expect(c.from).toEqual({ protons: 4, neutrons: c.to.neutrons - 2 })
    expect(c.why).toBe('6 protons make it carbon, whatever else changes.')
  })

  it('a card slows the game for a moment, and a key or the button closes it once it has been up a moment', () => {
    const { g } = play()
    stage(g, 2)
    g.update(1 / 60)
    run(g, 0.4)
    expect(g.ts).toBeLessThan(0.6)
    g.dismissCard()
    expect(g.cards.current.get()).toBeNull()
  })

  it('Restart clears the cards and the log', () => {
    const { g } = play()
    stage(g, 2)
    g.reset()
    expect(g.cards.current.get()).toBeNull()
    expect(g.momentLog).toEqual([])
  })
})

describe('the finale', () => {
  const forgeNeon = (g: Matter2Game) => {
    expect(g.bot.forgeNeon()).toBe(true)
    expect(g.forge.won).toBe(true)
  }

  it('neon opens the glow, then a card, then an exit, and no result yet', () => {
    const { g } = play()
    forgeNeon(g)
    const fin = g.drive.finale
    expect(fin.state).toBe('glow')
    expect(g.result.get()).toBeNull()
    // the neon card comes after the Ne moment card, which has the slot for its first 2.5 s
    run(g, 1.2)
    expect(g.cards.log.map((c) => c.type)).toEqual(['moment'])
    run(g, 1.6)
    expect(g.cards.log.map((c) => c.type)).toEqual(['moment', 'finale'])
    expect(fin.glow).toBeGreaterThan(0.9)
    run(g, 3, () => fin.state === 'open')
    expect(fin.state).toBe('open')
    expect(g.result.get()).toBeNull()
  })

  it('reaching the exit ends the mission: stars saved, reward queued, the win card shows', () => {
    const { g, save } = play()
    forgeNeon(g)
    run(g, 5, () => g.drive.finale.state === 'open')
    expect(g.flyToExit()).toBe(true)
    run(g, 20, () => g.result.get() !== null)
    expect(g.drive.finale.state).toBe('done')
    const r = g.result.get()!
    expect(r.stars).toBe(3)
    expect(save.bestStars('matter-2')).toBe(3)
    expect(g.reward).toEqual({ mission: 'matter-2', from: 0, to: 3 })
    // no card is left behind the win card
    expect(g.cards.current.get()).toBeNull()
  })

  it('a tap flies to the exit once it is open, and does nothing before', () => {
    const { g } = play()
    forgeNeon(g)
    g.tap(100, 100)
    expect(g.forge.tardi.fly).toBeNull()
    run(g, 5, () => g.drive.finale.state === 'open')
    g.tap(100, 100)
    expect(g.forge.tardi.fly).not.toBeNull()
  })

  it('a worse finish never lowers the best, and a repeat with no gain queues no reward', () => {
    const { g, save } = play()
    save.recordFinish('matter-2', 3)
    forgeNeon(g)
    run(g, 5, () => g.drive.finale.state === 'open')
    g.flyToExit()
    run(g, 20, () => g.result.get() !== null)
    expect(save.bestStars('matter-2')).toBe(3)
    expect(g.reward).toBeNull()
  })

  it('Play again starts over: hydrogen, no glow, no result, and no intro', () => {
    const { g } = play()
    forgeNeon(g)
    run(g, 5, () => g.drive.finale.state === 'open')
    g.reset()
    expect(g.forge.protons).toBe(1)
    expect(g.drive.finale.state).toBe('idle')
    expect(g.drive.finale.glow).toBe(0)
    expect(g.result.get()).toBeNull()
    expect(g.drive.intro.done).toBe(true)
  })
})
