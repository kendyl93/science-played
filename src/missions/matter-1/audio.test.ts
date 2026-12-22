import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { winCardSound } from '../../components/winSound'
import { SoundKit, sound as sharedKit, type KitEnv } from '../../lib/audio'
import { createSave } from '../../lib/save'
import { Matter1Game } from './game'
import { COL_X0, DOOR, A, EXIT_TOP } from './sim/level'
import { TM } from './sim/argon'
import type { SoundEvent } from './sim/host'

/** a kit with no speakers, a clock that moves 100 ms each time it is read (so no cue is dropped as a repeat) */
const quietKit = () => {
  let t = 0
  const env: KitEnv = { createContext: () => null, createAudio: () => null, fetchBytes: () => Promise.reject(new Error('no network')), storage: null, now: () => (t += 100) }
  return new SoundKit(env)
}

/** a seeded random source, so the shocks and the cracks of a scripted run come out the same every time */
const seeded = (seed = 7) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const games: Matter1Game[] = []
const start = () => {
  const kit = quietKit()
  const g = new Matter1Game({ kit, save: createSave(null) })
  games.push(g)
  // what Matter1.tsx does when the mission opens
  g.audio.start()
  kit.clearLog()
  return { g, kit }
}
const frame = (g: Matter1Game, rdt = 1 / 60) => {
  const { dt, x } = g.update(rdt)
  g.afterDraw(rdt, dt, x)
}
const run = (g: Matter1Game, secs: number, each?: () => void) => {
  for (let i = 0; i < Math.round(secs * 60); i++) {
    each?.()
    frame(g)
  }
}
/** play until the test's condition holds (at most `max` seconds) */
const until = (g: Matter1Game, cond: () => boolean, max = 90) => {
  for (let i = 0; i < max * 60 && !cond(); i++) frame(g)
  return cond()
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockImplementation(seeded())
})
afterEach(() => {
  games.splice(0).forEach((g) => g.dispose())
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('a scripted Matter 1 run plays a recorded sound for every event', () => {
  it('walking, hopping, curling, the levers and the lockout', () => {
    const { g, kit } = start()
    const s = g.sim
    // walk left and right on the start ledge
    for (const dir of ['left', 'right', 'left', 'right'] as const) {
      g.press(dir, true)
      run(g, 0.4)
      g.press(dir, false)
      run(g, 0.1)
    }
    expect(kit.heard().filter((i) => i === 'pitter1' || i === 'pitter2').length).toBeGreaterThanOrEqual(4)
    expect(kit.heard()).toContain('pitter1')
    expect(kit.heard()).toContain('pitter2')
    // jump
    kit.clearLog()
    g.press('up', true)
    frame(g)
    g.press('up', false)
    run(g, 1)
    expect(kit.heard()).toContain('hop')
    // curl up and uncurl
    kit.clearLog()
    g.press('down', true)
    run(g, 0.3)
    g.press('down', false)
    run(g, 0.3)
    expect(kit.heard()).toEqual(['tunCurl', 'tunUncurl'])
    // the burner lever: on, then the freezer's lockout switches it off, then off
    s.tardi.x = 0.9
    kit.clearLog()
    g.press('use', true)
    frame(g)
    expect(kit.heard()).toEqual(['leverHeat'])
    s.tardi.x = 3.3
    kit.clearLog()
    g.press('use', true)
    frame(g)
    const heard = kit.heard()
    expect(heard[0]).toBe('leverCool')
    expect(heard).toContain('locked')
    expect(heard.filter((i) => i === 'leverOff')).toHaveLength(1)
    expect(s.L.burner.on).toBe(false)
    expect(s.L.freezer.on).toBe(true)
    kit.clearLog()
    g.press('use', true)
    frame(g)
    expect(kit.heard()).toEqual(['leverOff'])
  })

  it('heating to plasma, the door, the win, and cooling back down', () => {
    const { g, kit } = start()
    const s = g.sim
    const all = () => kit.heard()
    s.tardi.x = 0.9
    g.press('use', true)
    frame(g)
    expect(s.L.burner.on).toBe(true)
    kit.clearLog()
    // melting: the first state change shows a card, with its sound and a chime; it cracks and drips meanwhile
    expect(until(g, () => g.moments.current.get()?.id === 'melting', 20)).toBe(true)
    expect(all()).toEqual(expect.arrayContaining(['cardOpen', 'chime', 'icecrack']))
    expect(s.T).toBeCloseTo(TM)
    run(g, 1)
    expect(all()).toContain('drip')
    // boiling: its card, and the bubbles loop comes up
    expect(until(g, () => g.moments.log.some((m) => m.id === 'boiling'))).toBe(true)
    expect(until(g, () => kit.cues.some((c) => c.note === 'bubbles on'))).toBe(true)
    expect(all()).toContain('bubble')
    // the gas hisses
    expect(until(g, () => kit.cues.some((c) => c.note === 'steam on'))).toBe(true)
    // plasma forms: the card, the zap under it and the crackle loop
    expect(until(g, () => g.moments.log.some((m) => m.id === 'ionizing'))).toBe(true)
    expect(all()).toContain('zap')
    expect(until(g, () => kit.cues.some((c) => c.note === 'crackle on'))).toBe(true)
    // the door opens once half the atoms are ionised
    expect(until(g, () => s.doorOpen)).toBe(true)
    expect(all()).toEqual(expect.arrayContaining(['unlock', 'exitOpen']))
    // an exposed Tardi gets shocked: a zap under a thud
    const events: SoundEvent[] = []
    const event = g.audio.event.bind(g.audio)
    vi.spyOn(g.audio, 'event').mockImplementation((e) => (events.push(e), event(e)))
    const before = kit.cues.length
    expect(until(g, () => events.some((e) => e.type === 'hit' && e.kind === 'shock'), 40)).toBe(true)
    expect(kit.cues.slice(before).map((c) => c.id)).toEqual(expect.arrayContaining(['zap', 'hit']))
    // card closes with its soft sound
    run(g, 6)
    expect(g.moments.current.get()).toBeNull()
    expect(all()).toContain('cardClose')
    // through the door
    kit.clearLog()
    s.tardi.x = DOOR.c * A - 0.3
    s.tardi.y = EXIT_TOP + 1
    s.tardi.hitCd = 99
    frame(g)
    expect(s.won).toBe(true)
    expect(kit.heard()).toContain('through')
    // cooling: master freezer; recombining (the reverse of plasma forming), condensing, freezing, each with its sound
    kit.clearLog()
    g.reset()
    s.T = 20000
    s.melt = 1
    s.boil = 1
    s.nGas = 340
    s.tardi.x = 25.6
    s.tardi.y = EXIT_TOP + 0.5
    s.L.master.on = true
    expect(until(g, () => g.moments.log.some((m) => m.id === 'recombining'), 60)).toBe(true)
    expect(until(g, () => g.moments.log.some((m) => m.id === 'condensing'), 60)).toBe(true)
    expect(until(g, () => g.moments.log.some((m) => m.id === 'freezing'), 60)).toBe(true)
    expect(kit.cues.some((c) => c.note === 'crackle off')).toBe(true)
    expect(kit.cues.some((c) => c.note === 'bubbles on')).toBe(true)
    expect(all()).toEqual(expect.arrayContaining(['tinkle', 'mapBack']))
    // a repeat shows a chip, with a soft chime: melt it again, then freeze it again (the second freezing of this run)
    s.L.master.on = false
    s.L.burner.on = true
    expect(until(g, () => g.moments.log.filter((m) => m.id === 'melting').length === 3, 60)).toBe(true)
    kit.clearLog()
    s.L.burner.on = false
    s.L.freezer.on = true
    expect(until(g, () => g.moments.log.filter((m) => m.id === 'freezing').length === 2, 60)).toBe(true)
    expect(all()).toContain('chimeSoft')
    expect(all()).not.toContain('cardOpen')
  })

  it('the rising air comes up while Tardi rides the hot column curled up', () => {
    const { g, kit } = start()
    const s = g.sim
    s.T = 400
    s.melt = 1
    s.boil = 1
    s.nGas = 340
    s.L.plate.on = true
    s.tardi.x = COL_X0 + 1.2
    s.tardi.y = 9
    g.press('down', true)
    run(g, 1)
    expect(kit.cues.some((c) => c.note === 'wind on')).toBe(true)
  })

  it('swimming in the liquid starts the swim loop', () => {
    const { g, kit } = start()
    const s = g.sim
    s.melt = 1
    s.tardi.inLiquid = true
    // the frame hook alone (the sim would recompute `inLiquid` from the atoms round Tardi)
    for (let i = 0; i < 30; i++) g.audio.frame(s, 1 / 60, 1 / 60, 0)
    expect(kit.cues.some((c) => c.note === 'swim on')).toBe(true)
    s.tardi.inLiquid = false
    for (let i = 0; i < 60; i++) g.audio.frame(s, 1 / 60, 1 / 60, 0)
    expect(kit.cues.some((c) => c.note === 'swim off')).toBe(true)
  })

  it('a restart silences the loops and starts the feet over', () => {
    const { g, kit } = start()
    g.sim.T = 5000
    g.sim.melt = 1
    g.sim.boil = 1
    g.sim.nGas = 340
    run(g, 1)
    expect(kit.cues.some((c) => c.note === 'steam on')).toBe(true)
    g.reset()
    run(g, 1)
    expect(kit.cues.filter((c) => c.note === 'steam off').length).toBeGreaterThan(0)
  })
})

describe('Matter 1 music, buttons, the win card and the shared toggle', () => {
  it('asks for "And Then We Rest" (never Penumbra) and its files when the mission opens, and stops them when it closes', () => {
    const { g, kit } = start()
    const play = vi.spyOn(kit.music, 'play')
    const stop = vi.spyOn(kit.music, 'stop')
    const want = vi.spyOn(kit, 'want')
    g.audio.start()
    expect(play).toHaveBeenCalledTimes(1)
    expect(play).toHaveBeenCalledWith('rest')
    expect(want).toHaveBeenCalledWith('matter1')
    g.audio.stop()
    expect(stop).toHaveBeenCalled()
  })

  it('has a sound for the Hint and Restart buttons', () => {
    const { g, kit } = start()
    g.hint()
    expect(kit.heard()).toEqual(['hint'])
    kit.clearLog()
    g.audio.button()
    expect(kit.heard()).toEqual(['button'])
  })

  it('the win card plays the shared win sound: the harp and chime, a glockenspiel note per star, a click for each button', () => {
    const play = vi.spyOn(sharedKit, 'play').mockImplementation(() => undefined)
    winCardSound.open(3)
    expect(play.mock.calls.map((c) => c[0])).toEqual(['win', 'winChime', 'star', 'star', 'star'])
    play.mockClear()
    winCardSound.button()
    expect(play.mock.calls.map((c) => c[0])).toEqual(['button'])
  })

  it('has no synthesised sound left in the folder: no oscillator, no noise buffer, no Web Audio of its own', async () => {
    const { readFileSync, readdirSync, statSync } = await import('node:fs')
    const dir = new URL('./', import.meta.url).pathname
    const files: string[] = []
    const walk = (d: string) => readdirSync(d).forEach((f) => (statSync(d + f).isDirectory() ? walk(d + f + '/') : /\.tsx?$/.test(f) && !/\.test\./.test(f) && files.push(d + f)))
    walk(dir)
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/createOscillator|createBuffer\(|AudioContext|createBiquadFilter/)
  })
})
