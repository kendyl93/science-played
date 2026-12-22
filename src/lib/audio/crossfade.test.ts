import { describe, expect, it } from 'vitest'
import { copyStart, crossStart, CrossfadeLoop, equalPower, fadeCurve } from './crossfade'

describe('equal-power fades', () => {
  it('start with all of one and end with all of the other, and keep the power steady between', () => {
    expect(equalPower(0)).toEqual({ out: 1, inn: 0 })
    const end = equalPower(1)
    expect(end.out).toBeCloseTo(0)
    expect(end.inn).toBeCloseTo(1)
    for (const k of [0.1, 0.3, 0.5, 0.8]) {
      const e = equalPower(k)
      expect(e.out ** 2 + e.inn ** 2).toBeCloseTo(1)
    }
  })

  it('a curve for the audio runs smoothly from one end to the other, scaled by the level', () => {
    const up = fadeCurve(9, 'in', 0.5), down = fadeCurve(9, 'out', 0.5)
    expect(up[0]).toBe(0)
    expect(up[8]).toBeCloseTo(0.5)
    expect(down[0]).toBeCloseTo(0.5)
    expect(down[8]).toBeCloseTo(0)
    for (let i = 1; i < 9; i++) expect(up[i]).toBeGreaterThanOrEqual(up[i - 1])
  })
})

describe('where a loop starts its next copy', () => {
  it('the crossfade starts one fade before the end', () => {
    expect(crossStart(450, 5)).toBe(445)
  })
  it('each copy overlaps the one before by the fade', () => {
    expect(copyStart(0, 8, 0.9)).toBe(0)
    expect(copyStart(1, 8, 0.9)).toBeCloseTo(7.1)
    expect(copyStart(3, 8, 0.9)).toBeCloseTo(21.3)
  })
})

describe('the music loop', () => {
  it('plays on until the last 5 s, then starts the other copy and fades between them over 5 s', () => {
    const loop = new CrossfadeLoop(450, 5)
    expect(loop.tick(100, 100).start).toBe(false)
    expect(loop.tick(444.9, 444.9).start).toBe(false)
    const begin = loop.tick(445.1, 445.1)
    expect(begin.start).toBe(true)
    expect(loop.fading).toBe(true)
    // halfway through the fade the two are level, and neither is silent
    const mid = loop.tick(447.6, 447.6)
    expect(mid.start).toBe(false)
    expect(mid.main).toBeCloseTo(Math.SQRT1_2, 1)
    expect(mid.other).toBeCloseTo(Math.SQRT1_2, 1)
    // done: the other copy is the main one now, and the next loop point is a whole track away
    const done = loop.tick(450, 450.2)
    expect(done.swapped).toBe(true)
    expect(loop.main).toBe(1)
    expect(loop.tick(5, 450.4).start).toBe(false)
    expect(loop.tick(445.2, 890).start).toBe(true)
  })

  it('does nothing while the length is not known yet, or for a clip too short to fade', () => {
    expect(new CrossfadeLoop(0, 5).tick(1000, 1).start).toBe(false)
    expect(new CrossfadeLoop(Number.NaN, 5).tick(1000, 1).start).toBe(false)
    expect(new CrossfadeLoop(8, 5).tick(7, 1).start).toBe(false)
  })

  it('never starts twice for one seam, however often it is ticked', () => {
    const loop = new CrossfadeLoop(100, 5)
    let starts = 0
    for (let t = 94; t < 99.9; t += 0.2) if (loop.tick(t, t).start) starts++
    expect(starts).toBe(1)
  })
})
