import { describe, expect, it } from 'vitest'
import { CHAPTERS } from '../data/chapters'
import { createSave } from '../lib/save'
import { PlanetController, type Sfx, type WorldPort } from './controller'
import type { StopState } from './pads'
import { buildPath } from './path'
import { rewardFor } from './reward'
import { createPlanetSfx } from './sfx'
import { SoundKit, type KitEnv } from '../lib/audio'
import { STEP_LEN } from './controller'

const matter = CHAPTERS.find((c) => c.id === 'matter')!

function fakeWorld() {
  const path = buildPath(matter.missions.length)
  const calls = { bursts: [] as string[], stops: [] as { state: StopState; lock: number; sel: boolean }[], hero: { s: 0, v: 0 }, lane: { done: 0, reach: 0, pulse: 0 }, snapped: 0 }
  const world: WorldPort = {
    path,
    placeHero: (s) => void (calls.hero.s = s),
    setHero: (s, v) => void (calls.hero = { s, v }),
    setStop: (i, state, lock, sel) => void (calls.stops[i] = { state, lock, sel }),
    snapStops: () => void calls.snapped++,
    setLane: (done, reach, pulse) => void (calls.lane = { done, reach, pulse }),
    burst: (i, kind) => void calls.bursts.push(`${kind}:${i}`),
  }
  return { world, calls, path }
}

const run = (c: PlanetController, seconds: number, dt = 1 / 60) => {
  for (let t = 0; t < seconds; t += dt) c.update(dt)
}

describe('planet controller', () => {
  it('opens with the hero on the first stop, ready to play, and no reward', () => {
    const { world, calls, path } = fakeWorld()
    const c = new PlanetController(matter, world, createSave(null), null)
    const ui = c.ui.get()
    expect(ui).toMatchObject({ selected: 'matter-1', arrived: true, rewarding: false })
    expect(ui.stops.map((s) => s.kind)).toEqual(['play', 'locked'])
    expect(calls.hero.s).toBe(path.stopS[0])
    expect(calls.snapped).toBe(1)
    expect(calls.stops.map((s) => s.state)).toEqual(['open', 'locked'])
  })

  it('a tap on a locked stop says what opens it and does not move the hero', () => {
    const { world, calls } = fakeWorld()
    const c = new PlanetController(matter, world, createSave(null), null)
    c.select('matter-2')
    run(c, 1)
    expect(c.ui.get().toast?.text).toContain('Into the states of matter')
    expect(c.ui.get().selected).toBe('matter-1')
    expect(calls.hero.v).toBe(0)
  })

  it('a tap on an open stop walks the hero there along the path, then reports arrival', () => {
    const save = createSave(null)
    save.recordFinish('matter-1', 2)
    // the hero stands where it was last played, at the first stop (it would wait at the open Matter 2 otherwise)
    save.setLastPlayed('matter-1')
    const { world, calls, path } = fakeWorld()
    const c = new PlanetController(matter, world, save, null)
    c.select('matter-2')
    expect(c.ui.get()).toMatchObject({ selected: 'matter-2', arrived: false })
    run(c, 0.5)
    expect(calls.hero.s).toBeGreaterThan(path.stopS[0])
    expect(calls.hero.s).toBeLessThan(path.stopS[1])
    expect(calls.hero.v).toBeGreaterThan(0)
    expect(c.ui.get().arrived).toBe(false)
    run(c, 8)
    expect(c.ui.get().arrived).toBe(true)
    expect(calls.hero.s).toBe(path.stopS[1])
    // and back again
    c.select('matter-1')
    run(c, 0.4)
    expect(calls.hero.v).toBeLessThan(0)
    run(c, 8)
    expect(c.ui.get()).toMatchObject({ selected: 'matter-1', arrived: true })
  })

  it('stands where the mission was last played', () => {
    const save = createSave(null)
    save.recordFinish('matter-1', 1)
    save.setLastPlayed('matter-1')
    const { world, calls, path } = fakeWorld()
    new PlanetController(matter, world, save, null)
    expect(calls.hero.s).toBe(path.stopS[0])
  })
})

describe('planet controller: the reward', () => {
  function afterRun(before: number, stars: number) {
    const save = createSave(null)
    save.recordFinish('matter-1', stars) // the mission wrote its result at the door
    save.setLastPlayed('matter-1')
    const { world, calls, path } = fakeWorld()
    const heard: string[] = []
    const sfx: Sfx = { star: (n) => void heard.push(`star${n}`), unlock: () => void heard.push('unlock') }
    const c = new PlanetController(matter, world, save, rewardFor('matter-1', before, stars), sfx)
    return { c, calls, path, heard }
  }

  it('starts from the state before the run: old stars, next stop still locked, cage shut', () => {
    const { c, calls } = afterRun(0, 3)
    const ui = c.ui.get()
    expect(ui.rewarding).toBe(true)
    expect(ui.stops.map((s) => [s.stars, s.kind])).toEqual([[0, 'play'], [0, 'locked']])
    expect(calls.stops[1]).toMatchObject({ state: 'locked', lock: 1 })
    expect(calls.stops[0].state).toBe('open')
  })

  it('lands the stars one by one, then breaks the next lock, then settles', () => {
    const { c, calls, heard } = afterRun(0, 3)
    const seen: number[] = []
    const landedSeq: number[] = []
    for (let t = 0; t < 12; t += 1 / 60) {
      c.update(1 / 60)
      const s = c.ui.get().stops[0].stars
      if (seen[seen.length - 1] !== s) seen.push(s)
      const l = c.ui.get().landed
      if (l && landedSeq[landedSeq.length - 1] !== l.seq) landedSeq.push(l.seq)
    }
    expect(seen).toEqual([0, 1, 2, 3])
    expect(landedSeq).toHaveLength(3)
    expect(heard).toEqual(['star1', 'star2', 'star3', 'unlock'])
    expect(calls.bursts).toEqual(['star:0', 'star:0', 'star:0', 'unlock:1'])
    const ui = c.ui.get()
    expect(ui.rewarding).toBe(false)
    expect(ui.breaking).toBeNull()
    expect(ui.stops.map((s) => s.kind)).toEqual(['stars', 'play'])
    expect(calls.stops[1]).toMatchObject({ state: 'open', lock: 0 })
    expect(calls.stops[0].state).toBe('done')
    expect(calls.lane.pulse).toBe(-100)
  })

  it('the lock stays shut while the stars land, and a pulse runs along the lane before it breaks', () => {
    const { c, calls, path } = afterRun(0, 1)
    let sawPulse = false, lockWhileStars = -1, lockAtPulseMiddle = -1
    for (let t = 0; t < 12; t += 1 / 60) {
      c.update(1 / 60)
      const mid = calls.lane.pulse > path.stopS[0] + 1 && calls.lane.pulse < path.stopS[1] - 1
      if (mid) {
        sawPulse = true
        lockAtPulseMiddle = calls.stops[1].lock
      }
      // the star has landed, and the pulse has not started
      if (c.ui.get().stops[0].stars === 1 && calls.lane.pulse < 0 && !sawPulse) lockWhileStars = calls.stops[1].lock
    }
    expect(sawPulse).toBe(true)
    expect(lockWhileStars).toBe(1)
    expect(lockAtPulseMiddle).toBe(1)
  })

  it('a replay that adds a star lands one star and does not touch the lock', () => {
    const { c, calls, heard } = afterRun(2, 3)
    expect(c.ui.get().stops[0].stars).toBe(2)
    run(c, 8)
    expect(c.ui.get().stops[0].stars).toBe(3)
    expect(heard).toEqual(['star3'])
    expect(calls.bursts).toEqual(['star:0'])
    expect(c.ui.get().rewarding).toBe(false)
  })

  it('a tap during the reward skips to the end state, then acts', () => {
    const { c, calls } = afterRun(0, 2)
    run(c, 0.3)
    expect(c.ui.get().rewarding).toBe(true)
    c.select('matter-2')
    const ui = c.ui.get()
    expect(ui.rewarding).toBe(false)
    expect(ui.stops[0].stars).toBe(2)
    expect(ui.stops[1].unlocked).toBe(true)
    expect(ui.selected).toBe('matter-2')
    expect(calls.stops[1]).toMatchObject({ state: 'open', lock: 0 })
  })

  it('without a reward nothing animates: the state is final from the first frame', () => {
    const save = createSave(null)
    save.recordFinish('matter-1', 3)
    const { world, calls } = fakeWorld()
    const c = new PlanetController(matter, world, save, null)
    expect(c.ui.get()).toMatchObject({ rewarding: false, landed: null, breaking: null })
    expect(c.ui.get().stops.map((s) => s.kind)).toEqual(['stars', 'play'])
    run(c, 3)
    expect(calls.bursts).toEqual([])
  })
})

describe('planet controller: the sounds of the walk and the taps', () => {
  const kit = () => {
    let t = 0
    const env: KitEnv = { createContext: () => null, createAudio: () => null, fetchBytes: () => Promise.reject(new Error('x')), storage: null, now: () => (t += 100) }
    return new SoundKit(env)
  }

  it('the hero\'s walk makes a footfall for each stretch of path, in turn, and none while standing', () => {
    const save = createSave(null)
    save.recordFinish('matter-1', 2)
    save.setLastPlayed('matter-1')
    const { world, path } = fakeWorld()
    const k = kit()
    const c = new PlanetController(matter, world, save, null, createPlanetSfx(k))
    run(c, 1)
    expect(k.heard()).toEqual([])
    c.select('matter-2')
    run(c, 8)
    const steps = k.heard().filter((i) => i.startsWith('step'))
    const walked = path.stopS[1] - path.stopS[0]
    expect(steps.length).toBe(Math.floor(walked / STEP_LEN))
    expect(steps[0]).not.toBe(steps[1])
    // the tap on the stop was heard once
    expect(k.heard().filter((i) => i === 'planetTap')).toHaveLength(1)
  })

  it('a tap on a locked stop has the soft no, not the tap', () => {
    const { world } = fakeWorld()
    const k = kit()
    const c = new PlanetController(matter, world, createSave(null), null, createPlanetSfx(k))
    c.select('matter-2')
    expect(k.heard()).toEqual(['locked'])
  })

  it('the star reward lands a climbing note per star and the lock breaks with a latch and a harp', () => {
    const save = createSave(null)
    save.recordFinish('matter-1', 3)
    save.setLastPlayed('matter-1')
    const { world } = fakeWorld()
    const k = kit()
    const c = new PlanetController(matter, world, save, rewardFor('matter-1', 0, 3), createPlanetSfx(k))
    run(c, 12)
    const stars = k.cues.filter((x) => x.id === 'star')
    expect(stars.map((x) => Number(x.rate.toFixed(2)))).toEqual([1, 1.26, 1.5])
    expect(k.heard().slice(-2)).toEqual(['unlock', 'unlockHarp'])
  })

  it('Play and the flight back to the map have their own sounds', () => {
    const k = kit()
    const sfx = createPlanetSfx(k)
    sfx.play()
    sfx.back()
    expect(k.heard()).toEqual(['play', 'mapBack'])
  })
})
