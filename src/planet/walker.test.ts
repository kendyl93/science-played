import { describe, expect, it } from 'vitest'
import { Walker, WALK_SPEED } from './walker'

const run = (w: Walker, seconds: number, dt = 1 / 60) => {
  let arrivedAt = -1
  for (let t = 0; t < seconds; t += dt) if (w.update(dt) && arrivedAt < 0) arrivedAt = t
  return arrivedAt
}

describe('walker', () => {
  it('stands still until told to walk', () => {
    const w = new Walker(4)
    run(w, 2)
    expect(w.s).toBe(4)
    expect(w.walking).toBe(false)
  })

  it('walks forward, stops exactly on the goal, and reports arriving once', () => {
    const w = new Walker(0)
    w.walkTo(17)
    let arrivals = 0
    for (let t = 0; t < 10; t += 1 / 60) if (w.update(1 / 60)) arrivals++
    expect(arrivals).toBe(1)
    expect(w.s).toBe(17)
    expect(w.v).toBe(0)
    expect(w.walking).toBe(false)
  })

  it('never goes faster than the top speed and takes a believable time', () => {
    const w = new Walker(0)
    w.walkTo(17)
    let peak = 0
    let t = 0
    while (w.walking && t < 20) {
      w.update(1 / 60)
      peak = Math.max(peak, Math.abs(w.v))
      t += 1 / 60
    }
    expect(peak).toBeLessThanOrEqual(WALK_SPEED + 1e-6)
    expect(t).toBeGreaterThan(17 / WALK_SPEED)
    expect(t).toBeLessThan(17 / WALK_SPEED + 2.5)
  })

  it('walks back toward smaller s', () => {
    const w = new Walker(20)
    w.walkTo(3)
    run(w, 1)
    expect(w.v).toBeLessThan(0)
    run(w, 10)
    expect(w.s).toBe(3)
  })

  it('can be re-aimed mid-walk without stopping first', () => {
    const w = new Walker(0)
    w.walkTo(30)
    run(w, 1.5)
    const mid = w.s
    expect(mid).toBeGreaterThan(2)
    w.walkTo(mid + 12)
    expect(run(w, 8)).toBeGreaterThan(0)
    expect(w.s).toBe(mid + 12)
  })

  it('does not overshoot even with a long frame', () => {
    const w = new Walker(0)
    w.walkTo(2)
    run(w, 3, 0.5)
    expect(w.s).toBe(2)
  })

  it('stand() cancels a walk', () => {
    const w = new Walker(0)
    w.walkTo(9)
    run(w, 0.5)
    w.stand(5)
    expect(w.walking).toBe(false)
    expect(w.s).toBe(5)
    expect(w.v).toBe(0)
  })
})
