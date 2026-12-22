import { describe, expect, it } from 'vitest'
import { CHAPTERS } from '../data/chapters'
import { createSave } from '../lib/save'
import { reward, rewardFor } from './reward'
import { heroSpot, rewardBeats, rewardLength, stopViews } from './stops'

const matter = CHAPTERS.find((c) => c.id === 'matter')!
const fresh = () => createSave(null)

describe('stop views', () => {
  it('a fresh save: Matter 1 is "play", Matter 2 is locked', () => {
    const v = stopViews(matter, fresh())
    expect(v.map((s) => s.kind)).toEqual(['play', 'locked'])
    expect(v[0]).toMatchObject({ id: 'matter-1', number: 1, stars: 0, unlocked: true })
  })

  it('after a finish: Matter 1 shows its stars and Matter 2, now unlocked, is playable', () => {
    const s = fresh()
    s.recordFinish('matter-1', 2)
    const v = stopViews(matter, s)
    expect(v.map((x) => x.kind)).toEqual(['stars', 'play'])
    expect(v[0].stars).toBe(2)
    expect(v[1]).toMatchObject({ id: 'matter-2', built: true, unlocked: true, stars: 0 })
  })

  it('an unlocked mission that is not built yet says coming soon', () => {
    const s = fresh()
    s.recordFinish('matter-1', 1)
    const unbuilt = { ...matter, missions: matter.missions.map((m) => (m.id === 'matter-2' ? { ...m, built: false } : m)) }
    expect(stopViews(unbuilt, s).map((x) => x.kind)).toEqual(['stars', 'soon'])
  })

  it('finishing Matter 2 shows both missions with their stars', () => {
    const s = fresh()
    s.recordFinish('matter-1', 3)
    s.recordFinish('matter-2', 2)
    expect(stopViews(matter, s).map((x) => [x.kind, x.stars])).toEqual([['stars', 3], ['stars', 2]])
  })

  it('a reward rewinds the view: old stars, and the next stop locked again on a first finish', () => {
    const s = fresh()
    s.recordFinish('matter-1', 3) // the mission has already written its result
    const r = rewardFor('matter-1', 0, 3)!
    const v = stopViews(matter, s, r)
    expect(v[0]).toMatchObject({ stars: 0, kind: 'play' })
    expect(v[1]).toMatchObject({ unlocked: false, kind: 'locked' })
  })

  it('a better score on a replay keeps the next stop open', () => {
    const s = fresh()
    s.recordFinish('matter-1', 3)
    const r = rewardFor('matter-1', 2, 3)!
    const v = stopViews(matter, s, r)
    expect(v[0].stars).toBe(2)
    expect(v[1].unlocked).toBe(true)
  })
})

describe('reward', () => {
  it('only a better result is a reward', () => {
    expect(rewardFor('matter-1', 0, 1)).toEqual({ mission: 'matter-1', from: 0, to: 1 })
    expect(rewardFor('matter-1', 2, 2)).toBeNull()
    expect(rewardFor('matter-1', 3, 1)).toBeNull()
  })

  it('is handed over once: peek keeps it, take clears it', () => {
    reward.queue(rewardFor('matter-1', 0, 2))
    expect(reward.peek()).not.toBeNull()
    expect(reward.peek()).not.toBeNull()
    expect(reward.take()).toMatchObject({ to: 2 })
    expect(reward.take()).toBeNull()
    expect(reward.peek()).toBeNull()
  })

  it('plays the stars one by one, then the unlock, in order', () => {
    const beats = rewardBeats(matter, rewardFor('matter-1', 0, 3)!)
    expect(beats.map((b) => b.kind)).toEqual(['star', 'star', 'star', 'unlock'])
    expect(beats.filter((b) => b.kind === 'star').map((b) => (b.kind === 'star' ? b.stars : 0))).toEqual([1, 2, 3])
    for (let i = 1; i < beats.length; i++) expect(beats[i].at).toBeGreaterThan(beats[i - 1].at)
    expect(beats[3]).toMatchObject({ kind: 'unlock', mission: 'matter-2' })
  })

  it('a replay that adds a star lands only the new star and unlocks nothing', () => {
    const beats = rewardBeats(matter, rewardFor('matter-1', 2, 3)!)
    expect(beats).toHaveLength(1)
    expect(beats[0]).toMatchObject({ kind: 'star', stars: 3 })
    expect(rewardLength(beats)).toBeGreaterThan(beats[0].at)
    expect(rewardLength([])).toBe(0)
  })
})

describe('where the hero stands', () => {
  it('a fresh save: at the first mission', () => {
    expect(heroSpot(matter, fresh())).toBe('matter-1')
  })

  it('at the mission last played', () => {
    const s = fresh()
    s.recordFinish('matter-1', 1)
    s.setLastPlayed('matter-1')
    expect(heroSpot(matter, s)).toBe('matter-1')
  })

  it('never on a locked stop (a reset or a stale save)', () => {
    const s = fresh()
    s.setLastPlayed('matter-2') // matter-2 is locked
    expect(heroSpot(matter, s)).toBe('matter-1')
  })

  it('without a last played mission: at the first built one not finished yet', () => {
    const s = fresh()
    s.recordFinish('matter-1', 3)
    // matter-2 is unlocked, built and not finished: the hero waits there
    expect(heroSpot(matter, s)).toBe('matter-2')
  })

  it('with the next mission not built, the hero stays at the first stop', () => {
    const s = fresh()
    s.recordFinish('matter-1', 3)
    const unbuilt = { ...matter, missions: matter.missions.map((m) => (m.id === 'matter-2' ? { ...m, built: false } : m)) }
    expect(heroSpot(unbuilt, s)).toBe('matter-1')
  })
})
