import { describe, expect, it } from 'vitest'
import type { Vec3 } from './atom'
import { chooseExit, Finale, FINALE } from './finale'

const len = (v: Vec3) => Math.hypot(...v)
const run = (f: Finale, secs: number, tardi: Vec3, out: string[] = []) => {
  for (let n = Math.round(secs * 60); n > 0; n--) {
    const e = f.update(1 / 60, tardi)
    if (e) out.push(e)
  }
  return out
}

describe('the exit', () => {
  it('opens in a gap between the lobes, inside the view of every angle, on the side away from Tardi', () => {
    const e = chooseExit([7.2, 2.6, 3])
    expect(len(e)).toBeCloseTo(FINALE.RADIUS, 6)
    for (const c of e) expect(Math.abs(c)).toBeCloseTo(FINALE.RADIUS / Math.sqrt(3), 6)
    expect(e[0]).toBeLessThan(0)
    // farther from Tardi than any other diagonal
    expect(Math.hypot(e[0] - 7.2, e[1] - 2.6, e[2] - 3)).toBeGreaterThan(10)
  })

  it('prefers a gap that stands out on screen over one that is a little farther from Tardi', () => {
    const tardi: Vec3 = [7.2, 2.6, 3]
    const plain = chooseExit(tardi)
    // the farthest gap is hidden behind the nucleus; every other one shows clearly
    const e = chooseExit(tardi, (g) => (g.every((c, i) => c === plain[i]) ? 0 : 1))
    expect(e).not.toEqual(plain)
    // with nothing to tell them apart, the farthest wins as before
    expect(chooseExit(tardi, () => 0.5)).toEqual(plain)
  })
})

describe('the finale', () => {
  it('does nothing until the win', () => {
    const f = new Finale()
    expect(run(f, 5, [0, 0, 0])).toEqual([])
    expect(f.glow).toBe(0)
    expect(f.state).toBe('idle')
  })

  it('glows up, shows the neon card, then opens the exit, in that order', () => {
    const f = new Finale()
    f.start([7.2, 2.6, 3])
    const events = run(f, FINALE.EXIT_AT + FINALE.OPEN_S + 0.5, [7.2, 2.6, 3])
    expect(events).toEqual(['card', 'open'])
    expect(f.glow).toBe(1)
    expect(f.open).toBe(1)
    expect(f.state).toBe('open')
  })

  it('the glow is smooth and rises from nothing', () => {
    const f = new Finale()
    f.start([0, 0, 0])
    let last = 0
    for (let n = 0; n < 200; n++) {
      f.update(1 / 60, [0, 0, 0])
      expect(f.glow).toBeGreaterThanOrEqual(last)
      last = f.glow
    }
  })

  it('the exit is not reachable before it is open', () => {
    const f = new Finale()
    f.start([7.2, 2.6, 3])
    // Tardi sits on the exit while the glow is still rising, and for a moment after it starts to open
    run(f, FINALE.EXIT_AT + 0.2, f.exit!)
    expect(f.state).toBe('open')
    expect(f.open).toBeLessThan(0.55)
    // once it is open enough, it takes Tardi
    run(f, 0.6, f.exit!)
    expect(f.state).toBe('through')
  })

  it('reaching the open exit ends the mission once, after Tardi has gone in', () => {
    const f = new Finale()
    f.start([7.2, 2.6, 3])
    const events = run(f, FINALE.EXIT_AT + FINALE.OPEN_S + 0.2, [7.2, 2.6, 3])
    expect(events).toEqual(['card', 'open'])
    const near = f.exit!.map((c) => c * 0.9) as Vec3
    expect(Math.hypot(near[0] - f.exit![0], near[1] - f.exit![1], near[2] - f.exit![2])).toBeLessThan(FINALE.REACH)
    const more = run(f, FINALE.THROUGH_S + 0.3, near)
    expect(more).toEqual(['done'])
    expect(f.state).toBe('done')
    expect(run(f, 1, near)).toEqual([])
  })

  it('a reset starts over', () => {
    const f = new Finale()
    f.start([0, 0, 0])
    run(f, 2, [0, 0, 0])
    f.reset()
    expect(f.state).toBe('idle')
    expect(f.glow).toBe(0)
    expect(f.exit).toBeNull()
  })
})
